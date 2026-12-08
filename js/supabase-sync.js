/**
 * ═══════════════════════════════════════════════════════════
 * SUPABASE CLOUD SYNC ENGINE – SS INFOTECH
 * Cloud Backup, Multi-device Data Sync & Storage Hub
 * ═══════════════════════════════════════════════════════════
 */

const SupabaseSync = (() => {
  const CONFIG_KEY = 'ssinfotech_supabase_config';
  const DEFAULT_TABLE = 'ssinfotech_backups';

  // Boot defaults come from js/config.js so a brand-new device needs no
  // manual setup. Anything saved in the Admin panel (localStorage) still
  // takes precedence, so existing installations keep their own settings.
  const _BOOT = (typeof window !== 'undefined' && window.SS_CONFIG) ? window.SS_CONFIG : {};

  const DEFAULT_CONFIG = {
    url: _BOOT.SUPABASE_URL || '',
    anonKey: _BOOT.SUPABASE_ANON_KEY || '',
    tableName: _BOOT.SUPABASE_TABLE || DEFAULT_TABLE,
    workspaceId: _BOOT.WORKSPACE_ID || 'public',
    autoSync: true,
    realtimeSync: true,
    lastSyncAt: null,
    lastCloudSnapshotId: null,
    lastCloudCreatedAt: 0,
    deviceId: _getOrCreateDeviceId(),
  };

  let _client = null;
  let _autoSyncTimer = null;
  let _isSyncing = false;
  let _pendingAutoSync = false;
  let _suppressAutoBackup = false;
  let _activePushPromise = null;
  let _realtimeChannel = null;
  let _realtimeChannelKey = null;
  let _realtimeStatus = 'idle'; // 'idle' | 'connecting' | 'connected' | 'error' | 'closed'
  let _incomingSyncTimer = null;
  let _workspaceColumnMissing = false;
  let _broadcastChannel = null;
  const TAB_ID = 'tab_' + Math.random().toString(36).slice(2, 9);

  function _getOrCreateDeviceId() {
    let id = localStorage.getItem('ssinfotech_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2, 9);
      localStorage.setItem('ssinfotech_device_id', id);
    }
    return id;
  }

  // ── storage indirection (IndexedDB-aware) ──────────────────
  function _readKey(key) {
    if (typeof DB !== 'undefined' && DB && typeof DB.readKey === 'function') {
      return DB.readKey(key);
    }
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function _writeKey(key, value) {
    if (typeof DB !== 'undefined' && DB && typeof DB.writeKey === 'function') {
      DB.writeKey(key, value, false);
      return;
    }
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
  }

  function _removeKey(key) {
    if (typeof DB !== 'undefined' && DB && typeof DB.importAll === 'function') {
      // Remove via IDBStore/localStorage cleanly when possible
      if (typeof IDBStore !== 'undefined' && IDBStore && IDBStore.available && IDBStore.available()) {
        IDBStore.remove(key);
        return;
      }
    }
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }

  function _readJSON(key) {
    const raw = _readKey(key);
    if (raw == null) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }

  /** Compare a cloud snapshot against last synced server metadata (immune to local clock skew) */
  function _isCloudSnapshotNewer(snapshot, cfg) {
    if (!snapshot || !snapshot.id) return false;
    if (cfg.lastCloudSnapshotId && snapshot.id === cfg.lastCloudSnapshotId) return false;
    if (snapshot.device_id && snapshot.device_id === cfg.deviceId) return false;
    const cloudTime = snapshot.created_at ? new Date(snapshot.created_at).getTime() : 0;
    if (cfg.lastCloudCreatedAt) {
      return cloudTime > cfg.lastCloudCreatedAt;
    }
    // Legacy migration fallback with 5-minute clock-skew tolerance
    const lastLocal = cfg.lastSyncAt ? new Date(cfg.lastSyncAt).getTime() : 0;
    return cloudTime > Math.max(0, lastLocal - 5 * 60 * 1000);
  }

  function notifySiblingTabs(type = 'synced', detail = null) {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        if (!_broadcastChannel) {
          _broadcastChannel = new BroadcastChannel('ssinfotech_sync');
          if (typeof _broadcastChannel.unref === 'function') _broadcastChannel.unref();
        }
        _broadcastChannel.postMessage({ type, tabId: TAB_ID, at: Date.now(), ...(detail || {}) });
      }
    } catch { /* ignore */ }
  }

  function _notifySiblingTabs(type = 'synced', detail = null) {
    notifySiblingTabs(type, detail);
  }

  function getTabId() {
    return TAB_ID;
  }

  function getWorkspaceId() {
    return getConfig().workspaceId || 'public';
  }

  function isAutoSyncEnabled() {
    const cfg = getConfig();
    // Auto-sync only makes sense when credentials are configured;
    // otherwise every mutation would queue a doomed push attempt.
    return !!(cfg.autoSync && cfg.url && cfg.anonKey);
  }

  function isRealtimeEnabled() {
    const cfg = getConfig();
    return !!(cfg.realtimeSync !== false && cfg.url && cfg.anonKey);
  }

  function getRealtimeStatus() {
    return _realtimeStatus;
  }

  /**
   * Start Supabase Realtime subscription for instant multi-device synchronization
   */
  function startRealtimeSync() {
    if (!isRealtimeEnabled()) {
      stopRealtimeSync();
      return;
    }

    const client = getClient();
    if (!client || typeof client.channel !== 'function') {
      console.warn('⚡ Realtime sync cannot start: Supabase client library or channel API unavailable.');
      return;
    }

    const cfg = getConfig();
    const table = cfg.tableName || DEFAULT_TABLE;
    const channelName = `realtime_${table}`;
    const targetKey = `${table}:${cfg.workspaceId || 'public'}`;

    // Avoid tearing down a healthy or mid-handshake subscription for the same target
    if (_realtimeChannel && _realtimeChannelKey === targetKey &&
        (_realtimeStatus === 'connected' || _realtimeStatus === 'connecting')) {
      return;
    }

    stopRealtimeSync();

    _realtimeChannelKey = targetKey;
    _realtimeStatus = 'connecting';
    _dispatchRealtimeStatus('connecting');

    try {
      _realtimeChannel = client
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: table,
          },
          (payload) => {
            _handleIncomingRealtimeRecord(payload.new);
          }
        )
        .subscribe((status, err) => {
          console.log(`⚡ Supabase Realtime [${table}]:`, status, err || '');
          if (status === 'SUBSCRIBED') {
            _realtimeStatus = 'connected';
            _dispatchRealtimeStatus('connected');
          } else if (status === 'CLOSED') {
            _realtimeStatus = 'closed';
            _dispatchRealtimeStatus('closed');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            _realtimeStatus = 'error';
            _dispatchRealtimeStatus('error', err);
          }
        });
    } catch (err) {
      console.error('Failed to subscribe to Realtime channel:', err);
      _realtimeStatus = 'error';
      _dispatchRealtimeStatus('error', err);
    }
  }

  /**
   * Stop Realtime subscription and clean up active channels
   */
  function stopRealtimeSync() {
    if (_realtimeChannel && _client && typeof _client.removeChannel === 'function') {
      try {
        _client.removeChannel(_realtimeChannel);
      } catch (e) {
        console.warn('Error removing Realtime channel:', e);
      }
    }
    _realtimeChannel = null;
    _realtimeChannelKey = null;
    _realtimeStatus = 'idle';
    _dispatchRealtimeStatus('idle');
  }

  function _dispatchRealtimeStatus(status, error = null) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('supabase:realtime-status', {
        detail: { status, error }
      }));
    }
  }

  /**
   * Handle incoming Realtime record broadcast from peer workstation
   */
  function _handleIncomingRealtimeRecord(record) {
    if (!record || !record.id) return;
    const cfg = getConfig();

    // Ignore events belonging to a different workspace
    if (record.workspace_id && cfg.workspaceId && record.workspace_id !== cfg.workspaceId) {
      return;
    }

    // Ignore self-published snapshots from this exact device to avoid echo
    if (record.device_id && record.device_id === cfg.deviceId) {
      return;
    }

    // Ignore already-applied snapshot
    if (cfg.lastCloudSnapshotId && record.id === cfg.lastCloudSnapshotId) {
      return;
    }

    // Debounce incoming remote snapshot merge by 600ms to coalesce bursts
    if (_incomingSyncTimer) clearTimeout(_incomingSyncTimer);

    _incomingSyncTimer = setTimeout(async () => {
      try {
        console.log(`⚡ Realtime Live Sync: Received snapshot "${record.label || 'Snapshot'}" from device ${record.device_id}`);
        const lastMutation = (typeof DB !== 'undefined' && DB.getLastMutationTime) ? DB.getLastMutationTime() : 0;
        const hasUnpushedLocal = lastMutation > 0;

        const restoreRes = await restoreBackup(record.id, { merge: hasUnpushedLocal });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('supabase:realtime-merged', {
            detail: {
              backup: restoreRes,
              record: record
            }
          }));
        }
      } catch (err) {
        console.warn('⚡ Realtime peer merge failed:', err);
      }
    }, 600);
  }

  /**
   * Debounced Auto-Backup Trigger (runs 2s after last data modification)
   */
  function triggerAutoBackup(reason = 'Auto Sync') {
    if (_suppressAutoBackup || !isAutoSyncEnabled()) return;

    // Safety guard: do not queue auto-sync if local storage has no user records and no deletion tombstones
    const hasTombstones = _hasAnyTombstones();
    if (typeof DB !== 'undefined' && typeof DB.isEmpty === 'function' && DB.isEmpty() && !hasTombstones) {
      return;
    }

    if (_autoSyncTimer) clearTimeout(_autoSyncTimer);

    _autoSyncTimer = setTimeout(async () => {
      _autoSyncTimer = null;
      if (_isSyncing) {
        // Queue a follow-up push so edits made while another sync is in flight are never dropped
        _pendingAutoSync = true;
        return;
      }
      try {
        _isSyncing = true;
        const res = await pushBackup(`${reason} (${new Date().toLocaleTimeString('en-IN')})`, true);
        if (res && !res.skipped && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('supabase:synced', { detail: res }));
        }
      } catch (err) {
        console.warn('Silent auto-sync skipped/failed:', err.message);
      } finally {
        _isSyncing = false;
        if (_pendingAutoSync) {
          _pendingAutoSync = false;
          setTimeout(() => triggerAutoBackup(reason), 400);
        }
      }
    }, 2000);
  }

  function _hasAnyTombstones() {
    if (typeof DB === 'undefined' || typeof DB.getTombstones !== 'function') return false;
    const t = DB.getTombstones();
    return Object.keys(t.clients || {}).length > 0 ||
           Object.keys(t.statements || {}).length > 0 ||
           Object.keys(t.slips || {}).length > 0 ||
           Object.keys(t.companies || {}).length > 0;
  }

  /** Get configuration with fallback to boot defaults */
  function getConfig() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') || {}; } catch { saved = {}; }
    const merged = { ...DEFAULT_CONFIG, ...saved };

    // Empty strings saved by an unconfigured install must not mask the
    // baked-in boot defaults.
    if (!merged.url) merged.url = DEFAULT_CONFIG.url;
    if (!merged.anonKey) merged.anonKey = DEFAULT_CONFIG.anonKey;
    if (!merged.tableName) merged.tableName = DEFAULT_CONFIG.tableName;
    if (!merged.workspaceId) merged.workspaceId = DEFAULT_CONFIG.workspaceId;
    return merged;
  }

  /** Update transient sync tracking metadata without tearing down Realtime */
  function _saveSyncMeta(meta) {
    const current = getConfig();
    const updated = { ...current, ...meta };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(updated));
    return updated;
  }

  /** Save updated configuration (only resets client/Realtime if connection settings changed) */
  function saveConfig(cfg) {
    const current = getConfig();
    const updated = { ...current, ...cfg };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(updated));
    const connectionChanged =
      updated.url !== current.url ||
      updated.anonKey !== current.anonKey ||
      updated.tableName !== current.tableName ||
      updated.workspaceId !== current.workspaceId ||
      updated.realtimeSync !== current.realtimeSync;

    if (connectionChanged) {
      stopRealtimeSync();
      _client = null;
      _workspaceColumnMissing = false;
      if (updated.realtimeSync !== false && updated.url && updated.anonKey) {
        setTimeout(() => startRealtimeSync(), 300);
      }
    }
    return updated;
  }

  /** Get or initialize the Supabase client */
  function getClient() {
    if (_client) return _client;
    const cfg = getConfig();
    if (!cfg.url || !cfg.anonKey) return null;
    if (typeof supabase === 'undefined' || !supabase.createClient) {
      console.warn('Supabase client library not loaded yet');
      return null;
    }
    try {
      _client = supabase.createClient(cfg.url, cfg.anonKey, {
        auth: { persistSession: false },
      });
      return _client;
    } catch (e) {
      console.error('Failed to initialize Supabase client:', e);
      return null;
    }
  }

  /**
   * Test connection to Supabase and check if table exists
   */
  async function testConnection() {
    const client = getClient();
    if (!client) {
      return { success: false, message: 'Supabase credentials or client library missing.' };
    }
    const cfg = getConfig();
    try {
      const { data, error } = await client
        .from(cfg.tableName || DEFAULT_TABLE)
        .select('id, created_at')
        .limit(1);

      if (error) {
        if (error.code === '42P01' || error.message?.includes('does not exist') || error.message?.includes('relation')) {
          return {
            success: false,
            tableMissing: true,
            message: `Connected to Supabase project, but the table "${cfg.tableName || DEFAULT_TABLE}" is not created yet. Click "Copy SQL Setup" and run it in Supabase SQL Editor.`,
          };
        }
        return { success: false, message: error.message || 'Supabase API Error' };
      }

      return {
        success: true,
        message: 'Successfully connected to Supabase cloud storage!',
        recordsFound: data ? data.length : 0,
      };
    } catch (err) {
      return { success: false, message: err.message || 'Network error connecting to Supabase.' };
    }
  }

  const SYNC_DATA_KEYS = [
    'ssinfotech_clients',
    'ssinfotech_admin',
    'ssinfotech_slip_companies',
    'ssinfotech_slip_records',
    'ssinfotech_statement_records',
    'ssinfotech_deleted_tombstones',
    'ssinfotech_workspace_draft',
  ];

  /**
   * Compact cloud payload before uploading to Supabase so Postgres never hits statement timeout:
   * - Strips built-in BankLogos SVG data URLs (already embedded locally in js/bank-logos.js)
   * - Deduplicates repeated companyLogo blobs across individual slip records
   * - Caps bulky transaction previews in cloud workspace draft
   */
  function _compactPayloadForCloud(rawPayload) {
    if (!rawPayload || typeof rawPayload !== 'object') return rawPayload;
    let payload;
    try { payload = JSON.parse(JSON.stringify(rawPayload)); } catch { return rawPayload; }

    const hasBankLogos = (typeof BankLogos !== 'undefined' && typeof BankLogos.getLogo === 'function');
    const isBuiltInBankLogo = (bankName, logoData) => {
      if (!hasBankLogos || !bankName || !logoData) return false;
      const builtIn = BankLogos.getLogo(bankName);
      return !!(builtIn && builtIn === logoData);
    };

    // 1. Strip built-in SVG logos from Admin bankConfigs
    if (payload.ssinfotech_admin && Array.isArray(payload.ssinfotech_admin.bankConfigs)) {
      payload.ssinfotech_admin.bankConfigs = payload.ssinfotech_admin.bankConfigs.map(b => {
        if (b && typeof b === 'object' && b.logoData && isBuiltInBankLogo(b.name, b.logoData)) {
          const copy = { ...b };
          delete copy.logoData;
          return copy;
        }
        return b;
      });
    }

    // 2. Strip built-in SVG logos from saved bank statements
    if (Array.isArray(payload.ssinfotech_statement_records)) {
      payload.ssinfotech_statement_records = payload.ssinfotech_statement_records.map(r => {
        if (r && r.bankLogo && isBuiltInBankLogo(r.bankName, r.bankLogo)) {
          const copy = { ...r };
          delete copy.bankLogo;
          return copy;
        }
        return r;
      });
    }

    // 3. Deduplicate companyLogo across salary slip records (stored once in ssinfotech_slip_companies)
    if (Array.isArray(payload.ssinfotech_slip_records) && Array.isArray(payload.ssinfotech_slip_companies)) {
      const logoById = new Map();
      const logoByName = new Map();
      payload.ssinfotech_slip_companies.forEach(c => {
        if (c && c.logoData) {
          if (c.id) logoById.set(c.id, c.logoData);
          if (c.name) logoByName.set(String(c.name).trim().toUpperCase(), c.logoData);
        }
      });
      payload.ssinfotech_slip_records = payload.ssinfotech_slip_records.map(r => {
        if (!r || !r.companyLogo) return r;
        const compLogo = (r.companyId && logoById.get(r.companyId)) ||
          (r.companyName && logoByName.get(String(r.companyName).trim().toUpperCase()));
        if (compLogo && compLogo === r.companyLogo) {
          const copy = { ...r };
          delete copy.companyLogo;
          return copy;
        }
        return r;
      });
    }

    // 4. Trim bulky logos / oversized transaction rows inside cloud workspace draft
    if (payload.ssinfotech_workspace_draft && typeof payload.ssinfotech_workspace_draft === 'object') {
      const d = payload.ssinfotech_workspace_draft;
      if (d.bankStatement && typeof d.bankStatement === 'object') {
        const st = d.bankStatement;
        const bizName = st.fields?.['bs-bank'] || '';
        const salName = st.fields?.['bss-bank'] || '';
        if (st.bizLogoData && isBuiltInBankLogo(bizName, st.bizLogoData)) delete st.bizLogoData;
        if (st.salLogoData && isBuiltInBankLogo(salName, st.salLogoData)) delete st.salLogoData;
        try {
          if (JSON.stringify(d).length > 48 * 1024) {
            delete st.bizTx;
            delete st.salTx;
          }
        } catch { /* ignore */ }
      }
    }

    return payload;
  }

  /**
   * Re-hydrate stripped logos when restoring/merging a compact cloud snapshot
   */
  function _hydrateRestoredPayload(rawPayload) {
    if (!rawPayload || typeof rawPayload !== 'object') return rawPayload;
    let payload;
    try { payload = JSON.parse(JSON.stringify(rawPayload)); } catch { return rawPayload; }

    const hasBankLogos = (typeof BankLogos !== 'undefined' && typeof BankLogos.getLogo === 'function');

    if (hasBankLogos && Array.isArray(payload.ssinfotech_statement_records)) {
      payload.ssinfotech_statement_records.forEach(r => {
        if (r && !r.bankLogo && r.bankName) {
          const builtIn = BankLogos.getLogo(r.bankName);
          if (builtIn) r.bankLogo = builtIn;
        }
      });
    }

    if (Array.isArray(payload.ssinfotech_slip_records) && Array.isArray(payload.ssinfotech_slip_companies)) {
      const logoById = new Map();
      const logoByName = new Map();
      payload.ssinfotech_slip_companies.forEach(c => {
        if (c && c.logoData) {
          if (c.id) logoById.set(c.id, c.logoData);
          if (c.name) logoByName.set(String(c.name).trim().toUpperCase(), c.logoData);
        }
      });
      payload.ssinfotech_slip_records.forEach(r => {
        if (r && !r.companyLogo) {
          const compLogo = (r.companyId && logoById.get(r.companyId)) ||
            (r.companyName && logoByName.get(String(r.companyName).trim().toUpperCase()));
          if (compLogo) r.companyLogo = compLogo;
        }
      });
    }

    return payload;
  }

  function _isStatementTimeoutError(error) {
    if (!error) return false;
    const msg = (error.message || '').toLowerCase();
    return error.code === '57014' || msg.includes('statement timeout') || msg.includes('canceling statement');
  }

  /**
   * Collect all application data keys for cloud backup
   */
  function collectAllData() {
    const payload = {};
    SYNC_DATA_KEYS.forEach(k => {
      const raw = _readKey(k);
      if (raw == null || raw === '') return;
      try {
        payload[k] = JSON.parse(raw);
      } catch {
        payload[k] = raw;
      }
    });

    const stats = {
      clients: (payload.ssinfotech_clients || []).length,
      slipCompanies: (payload.ssinfotech_slip_companies || []).length,
      slipRecords: (payload.ssinfotech_slip_records || []).length,
      statementRecords: (payload.ssinfotech_statement_records || []).length,
    };

    return {
      payload,
      stats,
      version: 1,
      createdAt: new Date().toISOString(),
      timestamp: Date.now(),
    };
  }

  /**
   * Push current local data as a cloud snapshot into Supabase (serialized to avoid race conditions)
   */
  async function pushBackup(customLabel = '', isAuto = false, opts = {}) {
    if (_activePushPromise) {
      await _activePushPromise.catch(() => {});
    }
    const run = _executePushBackup(customLabel, isAuto, opts);
    _activePushPromise = run;
    try {
      return await run;
    } finally {
      if (_activePushPromise === run) _activePushPromise = null;
    }
  }

  async function _executePushBackup(customLabel = '', isAuto = false, opts = {}) {
    if (_autoSyncTimer) {
      clearTimeout(_autoSyncTimer);
      _autoSyncTimer = null;
    }
    const client = getClient();
    if (!client) {
      throw new Error('Supabase is not configured. Please check your Project URL and Key.');
    }
    const cfg = getConfig();
    const pushStartTime = Date.now();
    let mergedFromCloud = false;

    // Merge-before-push: fold in any peer snapshot newer than our last
    // sync so two workstations can never overwrite each other's work.
    if (opts.mergeFirst !== false) {
      try {
        const merged = await _mergeNewerCloudIntoLocal();
        if (merged) mergedFromCloud = true;
      } catch (e) { /* non-fatal */ }
    }

    const bundle = collectAllData();
    const label = customLabel || `Snapshot (${new Date().toLocaleString('en-IN')})`;

    // Protection: NEVER push an empty backup during automatic sync unless explicit deletions exist
    const isAutoSync = isAuto || label.startsWith('Auto Sync');
    const totalUserRecords = (bundle.stats.clients || 0) + (bundle.stats.statementRecords || 0) + (bundle.stats.slipRecords || 0);
    const hasTombstones = _hasAnyTombstones();

    if (isAutoSync && totalUserRecords === 0 && !hasTombstones) {
      console.log('ℹ️ Auto-backup skipped: local workspace has no user records (protecting cloud backups).');
      return { skipped: true, reason: 'Empty workspace on auto-sync', mergedFromCloud };
    }

    const compactPayload = _compactPayloadForCloud(bundle.payload);

    const record = {
      label: label,
      device_id: cfg.deviceId,
      workspace_id: cfg.workspaceId || 'public',
      client_count: bundle.stats.clients,
      statement_count: bundle.stats.statementRecords,
      slip_count: bundle.stats.slipRecords,
      company_count: bundle.stats.slipCompanies,
      data: compactPayload,
      created_at: new Date().toISOString(),
    };

    const table = cfg.tableName || DEFAULT_TABLE;
    const insertRecord = async (rec) => {
      let attempt = await client
        .from(table)
        .insert([rec])
        .select('id, label, created_at')
        .single();
      if (attempt.error && _isMissingWorkspaceColumn(attempt.error)) {
        _workspaceColumnMissing = true;
        const fallback = { ...rec };
        delete fallback.workspace_id;
        attempt = await client
          .from(table)
          .insert([fallback])
          .select('id, label, created_at')
          .single();
      }
      return attempt;
    };

    let res = await insertRecord(record);

    // Resilience: if Postgres timed out on a large payload with draft included, retry once without draft
    if (res.error && _isStatementTimeoutError(res.error) && compactPayload && compactPayload.ssinfotech_workspace_draft) {
      const slimData = { ...compactPayload };
      delete slimData.ssinfotech_workspace_draft;
      res = await insertRecord({ ...record, data: slimData });
    }

    const { data, error } = res;

    if (error) {
      if (error.code === '42P01' || error.message?.includes('does not exist')) {
        throw new Error(`Table "${table}" does not exist. Please run the SQL Setup Script in Supabase.`);
      }
      if (_isStatementTimeoutError(error)) {
        throw new Error(
          'Supabase timed out saving snapshot (statement timeout). Open Admin -> Supabase Cloud -> "SQL Setup", copy the updated script, and run it in Supabase SQL Editor to optimize the table trigger & replica identity.'
        );
      }
      throw new Error(error.message || 'Failed to upload backup to Supabase.');
    }

    _saveSyncMeta({
      lastSyncAt: Date.now(),
      lastCloudSnapshotId: data?.id || null,
      lastCloudCreatedAt: data?.created_at ? new Date(data.created_at).getTime() : 0,
    });
    if (typeof DB !== 'undefined' && DB && typeof DB.markSynced === 'function') {
      DB.markSynced(pushStartTime);
    }
    _notifySiblingTabs('pushed');
    return { success: true, backup: data, stats: bundle.stats, mergedFromCloud };
  }

  /** Detect a pre-workspace table so sync can degrade instead of failing */
  function _isMissingWorkspaceColumn(error) {
    if (!error) return false;
    const msg = (error.message || '').toLowerCase();
    return error.code === '42703' || error.code === 'PGRST204' ||
      (msg.includes('workspace_id') && (msg.includes('column') || msg.includes('schema cache')));
  }

  /**
   * Pull the newest peer snapshot and merge it locally.
   * Only merges when the cloud copy is newer than our last successful
   * sync and was produced by another device — this keeps merges cheap
   * and avoids resurrecting records we just deleted locally.
   */
  async function _mergeNewerCloudIntoLocal() {
    const client = getClient();
    if (!client) return null;
    const cfg = getConfig();
    const table = cfg.tableName || DEFAULT_TABLE;

    const { data, error } = await _querySnapshots(
      'id, label, device_id, client_count, statement_count, slip_count, company_count, created_at',
      10
    );
    if (error || !data || !data.length) return null;

    const newest = data[0];
    if (!_isCloudSnapshotNewer(newest, cfg)) return null;

    const { data: full, error: fetchErr } = await client
      .from(table)
      .select('*')
      .eq('id', newest.id)
      .single();

    if (fetchErr || !full || !full.data) return null;

    _suppressAutoBackup = true;
    try {
      _mergePayloadIntoLocalStorage(_hydrateRestoredPayload(full.data));
      if (typeof DB !== 'undefined' && DB && typeof DB.flush === 'function') {
        try { await DB.flush(); } catch { /* ignore */ }
      }
      _saveSyncMeta({
        lastSyncAt: Date.now(),
        lastCloudSnapshotId: full.id || newest.id,
        lastCloudCreatedAt: full.created_at ? new Date(full.created_at).getTime() : 0,
      });
    } finally {
      _suppressAutoBackup = false;
    }
    return full;
  }

  /**
   * Fetch list of saved cloud backups from Supabase
   */
  async function listBackups(limit = 20) {
    const client = getClient();
    if (!client) throw new Error('Supabase client not initialized.');

    const { data, error } = await _querySnapshots(
      'id, label, device_id, client_count, statement_count, slip_count, company_count, created_at',
      limit
    );

    if (error) throw new Error(error.message || 'Failed to fetch cloud backups.');
    return data || [];
  }

  /**
   * Query recent snapshots, scoped to this workspace when the table
   * supports the workspace_id column (older tables degrade gracefully).
   */
  async function _querySnapshots(select, limit = 10) {
    const client = getClient();
    if (!client) return { data: null, error: new Error('Supabase client not initialized.') };
    const cfg = getConfig();
    const table = cfg.tableName || DEFAULT_TABLE;

    const build = (withWorkspace) => {
      let q = client
        .from(table)
        .select(select)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (withWorkspace && !_workspaceColumnMissing && cfg.workspaceId) {
        q = q.eq('workspace_id', cfg.workspaceId);
      }
      return q;
    };

    let { data, error } = await build(true);
    if (error && _isMissingWorkspaceColumn(error)) {
      _workspaceColumnMissing = true;
      ({ data, error } = await build(false));
    }
    return { data, error };
  }

  /**
   * Fetch the latest valid cloud backup (prefers snapshots that have actual records)
   */
  async function getLatestValidBackup() {
    const client = getClient();
    if (!client) return null;

    try {
      const { data, error } = await _querySnapshots(
        'id, label, device_id, client_count, statement_count, slip_count, company_count, created_at',
        10
      );

      if (error || !data || !data.length) return null;

      // Find the first backup with data > 0
      const bestWithData = data.find(b =>
        (b.client_count > 0) || (b.statement_count > 0) || (b.slip_count > 0)
      );

      // Return the best backup with data, or the latest if none have data
      return bestWithData || data[0];
    } catch (e) {
      console.warn('Failed to find latest valid backup:', e);
      return null;
    }
  }

  /**
   * Restore application data from a specific cloud snapshot ID or latest valid
   * @param {string|null} backupId
   * @param {Object} options { merge: boolean }
   */
  async function restoreBackup(backupId = null, options = { merge: false }) {
    const client = getClient();
    if (!client) throw new Error('Supabase client not initialized.');
    const cfg = getConfig();

    let targetId = backupId;
    if (!targetId) {
      const best = await getLatestValidBackup();
      if (!best) throw new Error('No cloud backups found on Supabase.');
      targetId = best.id;
    }

    const { data, error } = await client
      .from(cfg.tableName || DEFAULT_TABLE)
      .select('*')
      .eq('id', targetId)
      .single();

    if (error) throw new Error(error.message || 'Failed to download cloud backup.');
    if (!data || !data.data) throw new Error('Backup data payload is empty or invalid.');

    const payload = _hydrateRestoredPayload(data.data);
    const restoredKeys = [];

    // Cancel any queued debounce backup so restoring doesn't immediately overwrite cloud
    if (_autoSyncTimer) {
      clearTimeout(_autoSyncTimer);
      _autoSyncTimer = null;
    }

    _suppressAutoBackup = true;
    try {
      if (options && options.merge) {
        // MERGE MODE: Combine local records with cloud snapshot without overwriting newer items
        _mergePayloadIntoLocalStorage(payload);
      } else {
        // REPLACE MODE: Clear missing sync keys and write back through the storage layer (IndexedDB-aware)
        SYNC_DATA_KEYS.forEach(k => {
          if (!(k in payload)) _removeKey(k);
        });
        Object.keys(payload).forEach(key => {
          if (key.startsWith('ssinfotech_')) {
            const val = typeof payload[key] === 'object' ? JSON.stringify(payload[key]) : payload[key];
            _writeKey(key, val);
            restoredKeys.push(key);
          }
        });
        if (typeof DB !== 'undefined' && DB && typeof DB.markSynced === 'function') {
          DB.markSynced();
        }
      }

      if (typeof DB !== 'undefined' && DB && typeof DB.flush === 'function') {
        try { await DB.flush(); } catch { /* ignore */ }
      }

      _saveSyncMeta({
        lastSyncAt: Date.now(),
        lastCloudSnapshotId: data.id || null,
        lastCloudCreatedAt: data.created_at ? new Date(data.created_at).getTime() : 0,
      });
      _notifySiblingTabs('restored');
    } finally {
      _suppressAutoBackup = false;
    }

    return {
      success: true,
      backupId: data.id,
      label: data.label,
      createdAt: data.created_at,
      merged: !!(options && options.merge),
      restoredKeys,
      stats: {
        clients: data.client_count || 0,
        statements: data.statement_count || 0,
        slips: data.slip_count || 0,
        companies: data.company_count || 0,
      }
    };
  }

  /**
   * Smart merge helper for combining cloud records with local records
   * Respects deletion tombstones and updatedAt timestamps so deleted items stay deleted
   * and newer edits from either PC win cleanly.
   */
  function _mergePayloadIntoLocalStorage(payload) {
    const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;

    // 0. Merge Deletion Tombstones first
    const localTombs = (_readJSON('ssinfotech_deleted_tombstones') || {});
    const cloudTombs = (payload.ssinfotech_deleted_tombstones && typeof payload.ssinfotech_deleted_tombstones === 'object')
      ? payload.ssinfotech_deleted_tombstones
      : {};
    const mergedTombs = { clients: {}, statements: {}, slips: {}, companies: {} };

    ['clients', 'statements', 'slips', 'companies'].forEach(bucket => {
      const lMap = localTombs[bucket] || {};
      const cMap = cloudTombs[bucket] || {};
      const allIds = new Set([...Object.keys(lMap), ...Object.keys(cMap)]);
      allIds.forEach(id => {
        const ts = Math.max(lMap[id] || 0, cMap[id] || 0);
        if (ts >= cutoff) mergedTombs[bucket][id] = ts;
      });
    });

    const mergeCollection = (storageKey, tombBucket, getKey) => {
      const cloudArr = payload[storageKey];
      if (!Array.isArray(cloudArr)) return;
      const localArr = (_readJSON(storageKey) || []);
      const tombMap = mergedTombs[tombBucket] || {};
      const itemMap = new Map();

      const applyItem = (item) => {
        if (!item) return;
        const k = getKey(item);
        if (!k) return;
        const itemTime = item.updatedAt || item.createdAt || 0;
        const tombTime = item.id ? (tombMap[String(item.id)] || 0) : 0;
        // If deleted more recently than last edit, skip this record
        if (tombTime && tombTime >= itemTime) return;

        if (!itemMap.has(k)) {
          itemMap.set(k, item);
        } else {
          const existing = itemMap.get(k);
          const existingTime = existing.updatedAt || existing.createdAt || 0;
          if (itemTime > existingTime) {
            itemMap.set(k, { ...existing, ...item });
          }
        }
      };

      localArr.forEach(applyItem);
      cloudArr.forEach(applyItem);
      _writeKey(storageKey, JSON.stringify(Array.from(itemMap.values())));
    };

    // 1. Clients
    mergeCollection('ssinfotech_clients', 'clients', c => c.id || (c.pan ? `${c.pan}_${c.ay}` : null));

    // 2. Statements
    mergeCollection('ssinfotech_statement_records', 'statements', s => s.id || s.accountNo);

    // 3. Salary Slip records
    mergeCollection('ssinfotech_slip_records', 'slips', s => s.id || `${s.employeeId}_${s.month}_${s.year}`);

    // 4. Companies
    mergeCollection('ssinfotech_slip_companies', 'companies', c => c.id || c.name);

    // Save merged tombstones
    _writeKey('ssinfotech_deleted_tombstones', JSON.stringify(mergedTombs));

    // 5. Admin Masters (Deductors, Banks, Nature Codes, AYs, Company Info)
    if (payload.ssinfotech_admin && typeof payload.ssinfotech_admin === 'object') {
      const localAdmin = (_readJSON('ssinfotech_admin') || {});
      const pAdmin = payload.ssinfotech_admin;
      const cloudNewer = (pAdmin.updatedAt || 0) > (localAdmin.updatedAt || 0);

      // Merge deductors
      if (Array.isArray(pAdmin.deductors)) {
        const curDeds = localAdmin.deductors || [];
        const tanMap = new Map();
        curDeds.forEach(d => tanMap.set(d.tan || d.name, d));
        pAdmin.deductors.forEach(d => {
          const k = d.tan || d.name;
          if (!tanMap.has(k) || cloudNewer) tanMap.set(k, d);
        });
        localAdmin.deductors = Array.from(tanMap.values());
      }

      // Merge bank configs
      if (Array.isArray(pAdmin.bankConfigs)) {
        const curBanks = localAdmin.bankConfigs || [];
        const bankMap = new Map();
        curBanks.forEach(b => bankMap.set((typeof b === 'string' ? b : b.name || '').toUpperCase(), b));
        pAdmin.bankConfigs.forEach(b => {
          const name = (typeof b === 'string' ? b : b.name || '').toUpperCase();
          if (name && (!bankMap.has(name) || cloudNewer)) bankMap.set(name, b);
        });
        localAdmin.bankConfigs = Array.from(bankMap.values());
      }

      // Merge nature codes
      if (Array.isArray(pAdmin.natureCodes)) {
        const curCodes = localAdmin.natureCodes || [];
        const codeMap = new Map();
        curCodes.forEach(c => {
          if (c) {
            const k = (c.nature || '') + '|' + (c.code || '');
            codeMap.set(k, c);
          }
        });
        pAdmin.natureCodes.forEach(c => {
          if (c) {
            const k = (c.nature || '') + '|' + (c.code || '');
            if (!codeMap.has(k) || cloudNewer) codeMap.set(k, c);
          }
        });
        localAdmin.natureCodes = Array.from(codeMap.values());
      }

      // Merge custom AYs
      if (Array.isArray(pAdmin.customAYs)) {
        const curAYs = new Set(localAdmin.customAYs || []);
        pAdmin.customAYs.forEach(ay => curAYs.add(ay));
        localAdmin.customAYs = Array.from(curAYs);
      }

      // Scalar Admin settings: adopt cloud if cloud is newer or local is missing
      const scalarKeys = ['company', 'footer', 'signatory', 'profitPct', 'intMin', 'intMax', 'rate194H', 'rate194C', 'rate194NF'];
      scalarKeys.forEach(sk => {
        if (pAdmin[sk] !== undefined && pAdmin[sk] !== '' && (localAdmin[sk] === undefined || localAdmin[sk] === '' || cloudNewer)) {
          localAdmin[sk] = pAdmin[sk];
        }
      });
      localAdmin.updatedAt = Math.max(localAdmin.updatedAt || 0, pAdmin.updatedAt || 0);

      _writeKey('ssinfotech_admin', JSON.stringify(localAdmin));
    }

    // 6. Live Workspace Draft (keep whichever draft is newer by updatedAt)
    if (payload.ssinfotech_workspace_draft && typeof payload.ssinfotech_workspace_draft === 'object') {
      const localDraft = _readJSON('ssinfotech_workspace_draft');
      const cloudDraft = payload.ssinfotech_workspace_draft;
      if (!localDraft || (cloudDraft.updatedAt || 0) > (localDraft.updatedAt || 0)) {
        _writeKey('ssinfotech_workspace_draft', JSON.stringify(cloudDraft));
      }
    }
  }

  /**
   * Automatic startup check for new devices or cloud updates.
   * - Fresh device: automatically restores the latest valid cloud backup.
   * - Existing device with newer peer snapshot: replaces if clean, or merges + pushes if both edited.
   * - Existing device with pending local edits (offline/pre-close): pushes pending edits automatically.
   */
  async function checkStartupSync() {
    const client = getClient();
    if (!client) return { status: 'unconfigured' };

    const isLocalEmpty = typeof DB !== 'undefined' && typeof DB.isEmpty === 'function'
      ? DB.isEmpty()
      : (((DB && DB.readKey && DB.readKey('ssinfotech_clients')) || localStorage.getItem('ssinfotech_clients') || '[]').length <= 2);

    try {
      const { data: snapshots, error } = await _querySnapshots(
        'id, label, device_id, client_count, statement_count, slip_count, company_count, created_at',
        10
      );
      if (error) throw new Error(error.message || 'Failed to query cloud snapshots.');

      if (!snapshots || !snapshots.length) {
        // Fresh cloud with local unpushed records? Push them if auto-sync enabled
        const hasPending = (typeof DB !== 'undefined' && DB.getLastMutationTime) ? DB.getLastMutationTime() > 0 : false;
        if (!isLocalEmpty && hasPending && isAutoSyncEnabled()) {
          await pushBackup('Startup Sync', true, { mergeFirst: false });
        }
        if (isRealtimeEnabled()) startRealtimeSync();
        return { status: 'no_backups' };
      }

      // Case 1: Fresh device / empty workspace -> find latest non-empty backup and restore cleanly
      if (isLocalEmpty) {
        const latestValid = snapshots.find(b =>
          (b.client_count > 0) || (b.statement_count > 0) || (b.slip_count > 0) || (b.company_count > 2)
        ) || snapshots[0];
        const totalCloudRecords = (latestValid.client_count || 0) + (latestValid.statement_count || 0) + (latestValid.slip_count || 0);
        if (totalCloudRecords > 0 || (latestValid.company_count || 0) > 2) {
          console.log('🔄 Fresh device detected with empty storage. Auto-restoring cloud snapshot:', latestValid.id);
          const restoreRes = await restoreBackup(latestValid.id, { merge: false });
          if (isRealtimeEnabled()) startRealtimeSync();
          return {
            status: 'auto_restored',
            backup: latestValid,
            stats: restoreRes.stats,
          };
        }
        if (isRealtimeEnabled()) startRealtimeSync();
        return { status: 'no_backups' };
      }

      // Case 2: Device already has data. Check newest snapshot from peer (immune to clock skew)
      const cfg = getConfig();
      const newest = snapshots[0];
      const lastMutation = (typeof DB !== 'undefined' && DB.getLastMutationTime) ? DB.getLastMutationTime() : 0;
      const hasUnpushedLocal = lastMutation > 0;

      if (_isCloudSnapshotNewer(newest, cfg)) {
        console.log(`🔄 Newer peer snapshot found (unpushed local changes: ${hasUnpushedLocal}). Syncing:`, newest.id);
        const restoreRes = await restoreBackup(newest.id, { merge: hasUnpushedLocal });

        // If both devices edited offline, publish the merged copy so PC1 gets PC2's edits too
        if (hasUnpushedLocal && isAutoSyncEnabled()) {
          try {
            await pushBackup('Auto Sync (Merged)', true, { mergeFirst: false });
          } catch (e) { /* non-fatal */ }
        }

        if (isRealtimeEnabled()) startRealtimeSync();
        return {
          status: hasUnpushedLocal ? 'auto_merged' : 'auto_restored',
          backup: newest,
          stats: restoreRes.stats,
        };
      }

      // Case 3: No newer peer snapshot, but this device has unpushed local edits (e.g. offline or closed before 2s debounce)
      if (hasUnpushedLocal && isAutoSyncEnabled()) {
        try {
          const pushRes = await pushBackup('Startup Pending Sync', true, { mergeFirst: false });
          if (isRealtimeEnabled()) startRealtimeSync();
          return { status: 'synced', backup: pushRes?.backup || newest, pushedPending: true };
        } catch (e) {
          console.warn('Pending startup push deferred:', e.message);
        }
      }

      if (isRealtimeEnabled()) startRealtimeSync();
      return { status: 'synced', backup: newest };
    } catch (e) {
      console.warn('Startup cloud check error:', e);
      return { status: 'error', message: e.message };
    }
  }

  /**
   * Delete a cloud backup by ID
   */
  async function deleteBackup(backupId) {
    const client = getClient();
    if (!client) throw new Error('Supabase client not initialized.');
    const cfg = getConfig();

    const { error } = await client
      .from(cfg.tableName || DEFAULT_TABLE)
      .delete()
      .eq('id', backupId);

    if (error) throw new Error(error.message || 'Failed to delete backup.');
    return { success: true };
  }

  /**
   * Generate 1-click SQL setup script for Supabase SQL editor
   */
  function getSqlSchema() {
    const cfg = getConfig();
    const tbl = cfg.tableName || DEFAULT_TABLE;
    return `-- ═══════════════════════════════════════════════════════════
-- SS INFOTECH - SUPABASE CLOUD BACKUP & SYNC TABLE SETUP
-- Run this in your Supabase SQL Editor (1-Click Setup)
-- Safe to re-run: every statement is idempotent.
-- ═══════════════════════════════════════════════════════════
-- SECURITY NOTE: The app authenticates with the public
-- publishable (anon) key, so the policy below permits
-- read/write to anyone who obtains that key. Use a DEDICATED
-- Supabase project that contains ONLY these backup snapshots
-- (no other tables), and rotate the key if it leaks.

-- 1. Create the master backup table
CREATE TABLE IF NOT EXISTS public.${tbl} (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    label TEXT NOT NULL DEFAULT 'Manual Backup',
    device_id TEXT,
    workspace_id TEXT NOT NULL DEFAULT 'public',
    client_count INT DEFAULT 0,
    statement_count INT DEFAULT 0,
    slip_count INT DEFAULT 0,
    company_count INT DEFAULT 0,
    data JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 1b. Upgrade tables created before the workspace column existed
ALTER TABLE public.${tbl} ADD COLUMN IF NOT EXISTS workspace_id TEXT NOT NULL DEFAULT 'public';

-- 2. Indexes
CREATE INDEX IF NOT EXISTS idx_${tbl}_created_at ON public.${tbl}(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_${tbl}_workspace ON public.${tbl}(workspace_id, created_at DESC);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;

-- 4. Policy for the public publishable key
DROP POLICY IF EXISTS "Allow anon all on ${tbl}" ON public.${tbl};
CREATE POLICY "Allow anon all on ${tbl}" 
ON public.${tbl} 
FOR ALL 
TO anon 
USING (true) 
WITH CHECK (true);

-- 5. Retention: keep the newest 50 snapshots per workspace (pruned in small batches)
CREATE OR REPLACE FUNCTION public.${tbl}_prune()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET statement_timeout = '15s'
AS $$
BEGIN
  DELETE FROM public.${tbl}
  WHERE id IN (
    SELECT id FROM public.${tbl}
    WHERE workspace_id = NEW.workspace_id
    ORDER BY created_at DESC
    OFFSET 50
    LIMIT 10
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_${tbl}_prune ON public.${tbl};
CREATE TRIGGER trg_${tbl}_prune
AFTER INSERT ON public.${tbl}
FOR EACH ROW EXECUTE FUNCTION public.${tbl}_prune();

-- 6. Enable Realtime Replication (use DEFAULT identity so deletes never WAL-log large JSONB)
ALTER TABLE public.${tbl} REPLICA IDENTITY DEFAULT;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = '${tbl}'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.${tbl};
  END IF;
END $$;
DO $$
BEGIN
  EXECUTE 'ALTER ROLE anon SET statement_timeout = ''30s''';
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
`;
  }

  let _lastVisibilitySyncCheck = 0;
  function _bindVisibilitySync() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const triggerIfStale = (force = false) => {
      if (!isAutoSyncEnabled() && !isRealtimeEnabled()) return;
      const now = Date.now();
      if (!force && now - _lastVisibilitySyncCheck < 20000) return; // at most once per 20 seconds
      _lastVisibilitySyncCheck = now;
      checkStartupSync().then(res => {
        if (res && (res.status === 'auto_restored' || res.status === 'auto_merged' || res.pushedPending)) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('supabase:visibility-synced', { detail: res }));
          }
        }
      }).catch(() => {});
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') triggerIfStale(false);
    });
    window.addEventListener('focus', () => triggerIfStale(false));

    // Reconnect Realtime & sync pending offline edits when network returns
    window.addEventListener('online', () => {
      if (isRealtimeEnabled() && (_realtimeStatus === 'error' || _realtimeStatus === 'closed' || _realtimeStatus === 'idle')) {
        startRealtimeSync();
      }
      triggerIfStale(true);
    });

    // Multi-tab sync on the same PC (reload IndexedDB cache when sibling tab updates DB or Draft)
    let _lastCrossTabHandle = 0;
    const handleSiblingMessage = async (msg) => {
      if (!msg || (msg.tabId && msg.tabId === TAB_ID)) return;
      const now = Date.now();
      if (msg.at && msg.at <= _lastCrossTabHandle) return;
      _lastCrossTabHandle = msg.at || now;

      if (typeof IDBStore !== 'undefined' && typeof IDBStore.reload === 'function') {
        await IDBStore.reload();
      }
      if (msg.type === 'draft_updated') {
        window.dispatchEvent(new CustomEvent('supabase:draft-synced', { detail: msg }));
      } else {
        window.dispatchEvent(new CustomEvent('supabase:visibility-synced', { detail: { status: 'tab_synced', type: msg.type } }));
      }
    };

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        if (!_broadcastChannel) _broadcastChannel = new BroadcastChannel('ssinfotech_sync');
        if (typeof _broadcastChannel.unref === 'function') _broadcastChannel.unref();
        _broadcastChannel.onmessage = (ev) => handleSiblingMessage(ev?.data);
      }
    } catch { /* ignore */ }

    window.addEventListener('storage', (ev) => {
      if (!ev || !ev.newValue) return;
      if (ev.key === 'ssinfotech_sync_pulse' || ev.key === 'ssinfotech_draft_pulse') {
        try {
          const parsed = JSON.parse(ev.newValue);
          handleSiblingMessage(parsed);
        } catch {
          handleSiblingMessage({ type: ev.key === 'ssinfotech_draft_pulse' ? 'draft_updated' : 'local_db_updated', at: Date.now() });
        }
      }
    });
  }

  // Bind visibility & focus auto-refresh on startup
  try { _bindVisibilitySync(); } catch {}

  function isConfigured() {
    const cfg = getConfig();
    return !!(cfg && cfg.url && cfg.anonKey);
  }

  return {
    getConfig,
    saveConfig,
    getClient,
    isConfigured,
    getWorkspaceId,
    testConnection,
    pushBackup,
    triggerAutoBackup,
    isAutoSyncEnabled,
    isRealtimeEnabled,
    startRealtimeSync,
    stopRealtimeSync,
    getRealtimeStatus,
    listBackups,
    getLatestValidBackup,
    restoreBackup,
    deleteBackup,
    getSqlSchema,
    collectAllData,
    checkStartupSync,
    notifySiblingTabs,
    getTabId,
    DEFAULT_CONFIG,
  };
})();
