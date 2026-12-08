/**
 * Test Suite: Supabase Multi-Device Sync Engine Logic
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

// Mock browser globals
const store = {};
global.localStorage = {
  getItem: (k) => store[k] ?? null,
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { Object.keys(store).forEach(k => delete store[k]); },
  get length() { return Object.keys(store).length; },
  key: (i) => Object.keys(store)[i] ?? null,
};

global.window = {
  SS_CONFIG: {
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_ANON_KEY: 'test-key',
    SUPABASE_TABLE: 'ssinfotech_backups',
    WORKSPACE_ID: 'public',
  },
  addEventListener: () => {},
  dispatchEvent: () => {},
};
global.document = {
  visibilityState: 'visible',
  addEventListener: () => {},
};
global.CustomEvent = class CustomEvent {
  constructor(type, init) {
    this.type = type;
    this.detail = init?.detail;
  }
};

// Mock Supabase client with in-memory cloud table and Realtime channel tracking
let cloudRows = [];
let channelCreateCount = 0;
let channelRemoveCount = 0;
let forceNextInsertTimeout = false;

global.BankLogos = {
  getLogo: (name) => name === 'ICICI BANK' ? 'data:image/svg+xml;base64,' + 'A'.repeat(2000) : null,
};

global.supabase = {
  createClient: () => ({
    channel: (name) => {
      channelCreateCount++;
      const ch = {
        name,
        on: () => ch,
        subscribe: (cb) => {
          if (cb) cb('SUBSCRIBED');
          return ch;
        }
      };
      return ch;
    },
    removeChannel: () => { channelRemoveCount++; },
    from: () => ({
      select: () => {
        const filters = {};
        let lim = 100;
        const q = {
          eq: (col, val) => { filters[col] = val; return q; },
          order: () => q,
          limit: (n) => { lim = n; return q; },
          single: async () => {
            const match = cloudRows.find(r =>
              Object.entries(filters).every(([k, v]) => r[k] === v)
            );
            return match ? { data: match, error: null } : { data: null, error: { message: 'Not found' } };
          },
          then: (resolve) => {
            let res = [...cloudRows];
            Object.entries(filters).forEach(([k, v]) => {
              res = res.filter(r => r[k] === v);
            });
            res.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            resolve({ data: res.slice(0, lim), error: null });
          }
        };
        return q;
      },
      insert: (rows) => ({
        select: () => ({
          single: async () => {
            if (forceNextInsertTimeout) {
              forceNextInsertTimeout = false;
              return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
            }
            const rec = {
              ...rows[0],
              id: 'snap_' + (cloudRows.length + 1) + '_' + Math.random().toString(36).slice(2, 6),
              created_at: rows[0].created_at || new Date().toISOString(),
            };
            cloudRows.unshift(rec);
            return { data: { id: rec.id, label: rec.label, created_at: rec.created_at }, error: null };
          }
        })
      }),
      delete: () => ({
        eq: async (col, val) => {
          cloudRows = cloudRows.filter(r => r[col] !== val);
          return { error: null };
        }
      })
    })
  })
};

const DB = require('../js/db.js');
global.DB = DB;

// Load SupabaseSync IIFE into global scope
const syncCode = fs.readFileSync(path.join(__dirname, '../js/supabase-sync.js'), 'utf8');
// eslint-disable-next-line no-eval
eval(`${syncCode}\n;globalThis.SupabaseSync = SupabaseSync;`);

console.log('═══════════════════════════════════════════════════════════');
console.log('  TEST SUITE: SUPABASE 2-PC SYNC & MUTATION TRACKING     ');
console.log('═══════════════════════════════════════════════════════════\n');

(async () => {
  // 1. Initial State
  assert.strictEqual(DB.getLastMutationTime(), 0, 'Initial mutation time should be 0');
  console.log('✓ Initial mutation time is 0');

  // 2. Client Save updates mutation time
  const c1 = DB.save({ name: 'TEST USER 1', pan: 'ABCDE1234F', ay: '2026-27' });
  const mut1 = DB.getLastMutationTime();
  assert.ok(mut1 > 0, 'Saving client should set positive mutation timestamp');
  console.log('✓ DB.save sets lastMutationTime');

  // 3. Mark Synced resets mutation time, but preserves newer concurrent edits
  DB.markSynced();
  assert.strictEqual(DB.getLastMutationTime(), 0, 'DB.markSynced() resets mutation timestamp to 0');
  const cConcurrent = DB.save({ name: 'CONCURRENT', pan: 'CONCU1234F', ay: '2026-27' });
  const mutConcurrent = DB.getLastMutationTime();
  DB.markSynced(mutConcurrent - 500);
  assert.strictEqual(DB.getLastMutationTime(), mutConcurrent, 'DB.markSynced(earlierTs) preserves newer concurrent mutation');
  DB.markSynced(mutConcurrent);
  assert.strictEqual(DB.getLastMutationTime(), 0, 'DB.markSynced(currentTs) clears handled mutation');
  console.log('✓ DB.markSynced protects newer concurrent mutations');

  // 4. Soft Delete keeps DB.isEmpty() false so deleted clients are synced & not restored
  DB.permanentRemove(cConcurrent.id);
  const beforeRemove = c1.updatedAt;
  DB.remove(c1.id);
  assert.strictEqual(DB.isEmpty(), false, 'DB.isEmpty() must stay false when clients are in Recycle Bin');
  const inTrash = DB.trash().find(c => c.id === c1.id);
  assert.ok(inTrash && inTrash.deletedAt && inTrash.updatedAt >= beforeRemove);
  console.log('✓ Soft delete keeps DB.isEmpty() false & bumps updatedAt');

  // 5. Restore from trash bumps updatedAt and mutation time
  DB.markSynced();
  DB.restore(c1.id);
  assert.ok(DB.getLastMutationTime() > 0, 'DB.restore sets mutation timestamp');
  assert.ok(DB.findById(c1.id) && DB.findById(c1.id).deletedAt === undefined);
  console.log('✓ DB.restore bumps updatedAt & sets lastMutationTime');

  // 6. Slip Record & Company updatedAt + Tombstone tracking
  DB.markSynced();
  const comp = DB.saveSlipCompany({ name: 'ACME CORP', phone: '9999999999' });
  assert.ok(comp.updatedAt > 0, 'saveSlipCompany sets updatedAt');
  const s1 = DB.saveSlipRecord({ empName: 'EMP A', netPay: 50000 });
  assert.ok(DB.getLastMutationTime() > 0, 'saveSlipRecord sets mutation timestamp');
  DB.markSynced();
  DB.removeSlipRecord(s1.id);
  assert.ok(DB.getTombstones().slips[s1.id] > 0, 'removeSlipRecord records deletion tombstone');
  console.log('✓ DB.saveSlipCompany updatedAt & deletion tombstones work');

  // 7. Statement Record tombstone tracking
  DB.markSynced();
  const stmt1 = DB.saveStatementRecord({ accountNo: '12345678', holderName: 'MUKUL' });
  DB.removeStatementRecord(stmt1.id);
  assert.ok(DB.getTombstones().statements[stmt1.id] > 0, 'removeStatementRecord records deletion tombstone');
  console.log('✓ Statement deletion records tombstone');

  // 8. Realtime channel stability across pushBackup / restoreBackup
  localStorage.clear();
  cloudRows = [];
  channelCreateCount = 0;
  channelRemoveCount = 0;

  SupabaseSync.startRealtimeSync();
  assert.strictEqual(channelCreateCount, 1, 'Realtime channel created once');

  const clientA = DB.save({ name: 'CLIENT A', pan: 'AAAAA1111A', ay: '2026-27' });
  const pushRes = await SupabaseSync.pushBackup('PC1 Push', false);
  assert.strictEqual(pushRes.success, true, 'pushBackup succeeds');
  assert.strictEqual(channelRemoveCount, 0, 'pushBackup must NOT tear down active Realtime channel');
  assert.strictEqual(channelCreateCount, 1, 'pushBackup must NOT recreate Realtime channel');
  console.log('✓ pushBackup preserves Realtime channel without disconnect/reconnect churn');

  // 9. Clock Skew Immunity: PC2 local clock is 1 hour ahead of server created_at
  const cfg = SupabaseSync.getConfig();
  // Simulate PC1's earlier snapshot having server created_at 40 mins ago,
  // and peer's newer snapshot having server created_at 30 mins ago (still behind PC2's local clock!)
  const oldServerTime = Date.now() - 40 * 60 * 1000;
  const peerSnapshotTime = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  cloudRows.find(r => r.id === pushRes.backup.id).created_at = new Date(oldServerTime).toISOString();
  cloudRows.unshift({
    id: 'snap_peer_newer',
    label: 'PC2 Edit',
    device_id: 'dev_other_pc',
    workspace_id: 'public',
    client_count: 2,
    statement_count: 0,
    slip_count: 0,
    company_count: 2,
    created_at: peerSnapshotTime,
    data: {
      ssinfotech_clients: [
        clientA,
        { id: 'client_b', name: 'CLIENT B', pan: 'BBBBB2222B', ay: '2026-27', createdAt: Date.now(), updatedAt: Date.now() }
      ],
      ssinfotech_deleted_tombstones: { clients: {}, statements: {}, slips: {}, companies: {} }
    }
  });
  // Make local lastSyncAt artificially in the future (simulating PC1 clock 1 hour fast),
  // while lastCloudCreatedAt reflects the previous server timestamp (oldServerTime)
  localStorage.setItem('ssinfotech_supabase_config', JSON.stringify({
    ...cfg,
    lastSyncAt: Date.now() + 3600 * 1000,
    lastCloudSnapshotId: pushRes.backup.id,
    lastCloudCreatedAt: oldServerTime,
  }));

  const startupRes = await SupabaseSync.checkStartupSync();
  assert.strictEqual(startupRes.status, 'auto_restored', 'Must pull newer peer snapshot despite local clock being ahead');
  assert.strictEqual(DB.all().length, 2, 'Local DB now has both CLIENT A and CLIENT B');
  console.log('✓ Clock skew immunity verified (peer snapshot pulled despite ahead local clock)');

  // 10. Deletion tombstone prevents resurrection during merge!
  const stmtLive = DB.saveStatementRecord({ accountNo: '99887766', holderName: 'TO DELETE' });
  DB.removeStatementRecord(stmtLive.id); // Deleted locally on PC1, records tombstone
  // Simulate PC2 pushing an older snapshot that STILL contains stmtLive
  cloudRows.unshift({
    id: 'snap_peer_stale_stmt',
    label: 'PC2 With Deleted Stmt',
    device_id: 'dev_other_pc',
    workspace_id: 'public',
    client_count: 2,
    statement_count: 1,
    slip_count: 0,
    company_count: 2,
    created_at: new Date().toISOString(),
    data: {
      ssinfotech_clients: DB.all(),
      ssinfotech_statement_records: [{ ...stmtLive, updatedAt: stmtLive.updatedAt - 100 }],
      ssinfotech_deleted_tombstones: { clients: {}, statements: {}, slips: {}, companies: {} }
    }
  });
  await SupabaseSync.restoreBackup('snap_peer_stale_stmt', { merge: true });
  assert.strictEqual(DB.getStatementRecords().length, 0, 'Deleted statement must NOT be resurrected during merge');
  console.log('✓ Deletion tombstone prevents resurrection during merge');

  // 11. Pending offline edits pushed automatically on startup when cloud has nothing newer
  localStorage.clear();
  cloudRows = [];
  const offClient = DB.save({ name: 'OFFLINE CLIENT', pan: 'OFFLI1234F', ay: '2026-27' });
  assert.ok(DB.getLastMutationTime() > 0);
  const startPending = await SupabaseSync.checkStartupSync();
  assert.strictEqual(cloudRows.length, 1, 'Pending local work uploaded on startup even when cloud was empty');
  assert.strictEqual(DB.getLastMutationTime(), 0, 'Mutation flag cleared after pending startup push');
  assert.strictEqual(cloudRows[0].data.ssinfotech_clients[0].id, offClient.id);
  console.log('✓ Pending offline/pre-close edits automatically pushed on startup');

  // 12. Immediate cross-tab DB signal & workspace draft persistence
  localStorage.clear();
  DB.save({ name: 'INSTANT TAB CLIENT', pan: 'INSTA1234A', ay: '2026-27' });
  const syncPulse = localStorage.getItem('ssinfotech_sync_pulse');
  assert.ok(syncPulse && JSON.parse(syncPulse).type === 'local_db_updated', 'DB.save emits immediate cross-tab pulse without waiting for cloud');
  console.log('✓ DB.save emits immediate cross-tab sync pulse');

  // 13. Workspace draft persistence & cloud snapshot merge by updatedAt
  const draftLocal = {
    version: 1,
    tabId: 'tab_1',
    updatedAt: 2000,
    activePage: 'new-computation',
    wizard: { dirty: true, currentStep: 3, formNo: 'ITR-1', fields: { 'f-name': 'RAHUL SHARMA', 'f-pan': 'ABCDE1234F' } },
    salarySlip: { dirty: false },
    bankStatement: { dirty: false },
  };
  DB.saveWorkspaceDraft(draftLocal);
  assert.strictEqual(DB.getWorkspaceDraft().wizard.fields['f-name'], 'RAHUL SHARMA', 'Workspace draft stored cleanly');
  const draftPulse = localStorage.getItem('ssinfotech_draft_pulse');
  assert.ok(draftPulse && JSON.parse(draftPulse).type === 'draft_updated', 'saveWorkspaceDraft emits immediate draft pulse');

  // Verify newer cloud draft wins on merge, older cloud draft does not overwrite newer local draft
  cloudRows.unshift({
    id: 'snap_older_draft',
    label: 'Older Draft',
    device_id: 'dev_other_pc',
    workspace_id: 'public',
    client_count: 1,
    statement_count: 0,
    slip_count: 0,
    company_count: 2,
    created_at: new Date().toISOString(),
    data: {
      ssinfotech_clients: DB.all(),
      ssinfotech_workspace_draft: { version: 1, updatedAt: 1000, activePage: 'dashboard', wizard: { dirty: false } }
    }
  });
  await SupabaseSync.restoreBackup('snap_older_draft', { merge: true });
  assert.strictEqual(DB.getWorkspaceDraft().wizard.fields['f-name'], 'RAHUL SHARMA', 'Newer local draft preserved over older cloud draft');

  cloudRows.unshift({
    id: 'snap_newer_draft',
    label: 'Newer Draft',
    device_id: 'dev_other_pc',
    workspace_id: 'public',
    client_count: 1,
    statement_count: 0,
    slip_count: 0,
    company_count: 2,
    created_at: new Date().toISOString(),
    data: {
      ssinfotech_clients: DB.all(),
      ssinfotech_workspace_draft: {
        version: 1,
        updatedAt: 5000,
        activePage: 'salary-slip',
        wizard: { dirty: false },
        salarySlip: { dirty: true, currentTab: 3, fields: { 'ss-emp-name': 'PRIYA VERMA' } }
      }
    }
  });
  await SupabaseSync.restoreBackup('snap_newer_draft', { merge: true });
  assert.strictEqual(DB.getWorkspaceDraft().activePage, 'salary-slip', 'Newer cloud draft adopted on merge');
  assert.strictEqual(DB.getWorkspaceDraft().salarySlip.fields['ss-emp-name'], 'PRIYA VERMA');
  console.log('✓ Workspace draft storage, cross-tab pulse & timestamp merge verified');

  // 14. Payload compaction (strips redundant built-in bank logos & duplicate companyLogo) + re-hydration on restore
  localStorage.clear();
  cloudRows = [];
  const fakeBuiltInLogo = BankLogos.getLogo('ICICI BANK');
  const fakeCompanyLogo = 'data:image/png;base64,' + 'Z'.repeat(3000);
  const compWithLogo = DB.saveSlipCompany({ name: 'MEGA CORP', logoData: fakeCompanyLogo });
  DB.saveSlipRecord({ empName: 'EMP LOGO', companyId: compWithLogo.id, companyName: 'MEGA CORP', companyLogo: fakeCompanyLogo, netPay: 40000 });
  DB.saveStatementRecord({ accountNo: '555666', holderName: 'BANK USER', bankName: 'ICICI BANK', bankLogo: fakeBuiltInLogo });
  const adminCfg = DB.getAdmin();
  adminCfg.bankConfigs = [{ name: 'ICICI BANK', logoData: fakeBuiltInLogo }];
  DB.saveAdmin(adminCfg);
  DB.saveWorkspaceDraft({
    version: 1,
    updatedAt: Date.now(),
    activePage: 'bank-statement',
    bankStatement: {
      dirty: true,
      bizLogoData: fakeBuiltInLogo,
      fields: { 'bs-bank': 'ICICI BANK' },
      bizTx: Array.from({ length: 120 }, (_, i) => ({ tranId: 'T' + i, description: 'A'.repeat(500) }))
    }
  });

  // Also trigger a 57014 statement timeout on the first insert attempt to verify draft-stripped retry succeeds
  forceNextInsertTimeout = true;
  const compactPush = await SupabaseSync.pushBackup('Compact Test', false, { mergeFirst: false });
  assert.strictEqual(compactPush.success, true, 'Push succeeds cleanly after statement-timeout retry without draft');

  // Push once more cleanly to inspect compacted cloud payload
  const compactPush2 = await SupabaseSync.pushBackup('Compact Payload', false, { mergeFirst: false });
  assert.strictEqual(compactPush2.success, true);
  const uploaded = cloudRows[0].data;
  assert.strictEqual(uploaded.ssinfotech_admin.bankConfigs[0].logoData, undefined, 'Built-in bank logo stripped from admin.bankConfigs');
  assert.strictEqual(uploaded.ssinfotech_statement_records[0].bankLogo, undefined, 'Built-in bank logo stripped from statement record');
  assert.strictEqual(uploaded.ssinfotech_slip_records[0].companyLogo, undefined, 'Duplicate companyLogo stripped from slip record');
  assert.strictEqual(uploaded.ssinfotech_workspace_draft.bankStatement.bizLogoData, undefined, 'Built-in bank logo stripped from draft');
  assert.strictEqual(uploaded.ssinfotech_workspace_draft.bankStatement.bizTx, undefined, 'Oversized draft transaction rows trimmed for cloud');

  // Restore into clean storage and verify logos are re-hydrated automatically
  localStorage.clear();
  await SupabaseSync.restoreBackup(compactPush2.backup.id, { merge: false });
  assert.strictEqual(DB.getStatementRecords()[0].bankLogo, fakeBuiltInLogo, 'Statement bankLogo re-hydrated on restore');
  assert.strictEqual(DB.getSlipRecords()[0].companyLogo, fakeCompanyLogo, 'Slip companyLogo re-hydrated on restore');
  console.log('✓ Cloud payload compaction, logo re-hydration & timeout retry verified');

  // 15. SQL schema optimization verification
  const sql = SupabaseSync.getSqlSchema();
  assert.ok(sql.includes('REPLICA IDENTITY DEFAULT'), 'SQL uses REPLICA IDENTITY DEFAULT to avoid WAL bloat on prune');
  assert.ok(sql.includes('LIMIT 10'), 'SQL prune trigger deletes in small batches');
  console.log('✓ SQL setup script optimized against statement timeout');

  console.log('\n=========================================');
  console.log('ALL SUPABASE SYNC LOGIC TESTS PASSED!');
  console.log('=========================================\n');
  process.exit(0);
})().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
