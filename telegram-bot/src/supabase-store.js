const { createClient } = require('@supabase/supabase-js');
const { config } = require('./config');

let _supabase = null;
function _getClient() {
  if (_supabase) return _supabase;
  if (!config.supabaseUrl || !config.supabaseAnonKey) return null;
  _supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _supabase;
}

function _hydrateLogos(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const companies = Array.isArray(payload.ssinfotech_slip_companies) ? payload.ssinfotech_slip_companies : [];
  const records = Array.isArray(payload.ssinfotech_slip_records) ? payload.ssinfotech_slip_records : [];

  const logoById = new Map();
  const logoByName = new Map();
  companies.forEach(c => {
    if (c && c.logoData) {
      if (c.id) logoById.set(c.id, c.logoData);
      if (c.name) logoByName.set(String(c.name).trim().toUpperCase(), c.logoData);
    }
  });

  records.forEach(r => {
    if (r && !r.companyLogo) {
      const logo = (r.companyId && logoById.get(r.companyId))
        || (r.companyName && logoByName.get(String(r.companyName).trim().toUpperCase()));
      if (logo) r.companyLogo = logo;
    }
  });
  return payload;
}

function _compactSlipRecordsForCloud(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const companies = Array.isArray(payload.ssinfotech_slip_companies) ? payload.ssinfotech_slip_companies : [];
  const records = Array.isArray(payload.ssinfotech_slip_records) ? payload.ssinfotech_slip_records : [];

  const logoById = new Map();
  const logoByName = new Map();
  companies.forEach(c => {
    if (c && c.logoData) {
      if (c.id) logoById.set(c.id, c.logoData);
      if (c.name) logoByName.set(String(c.name).trim().toUpperCase(), c.logoData);
    }
  });

  payload.ssinfotech_slip_records = records.map(r => {
    if (!r || !r.companyLogo) return r;
    const compLogo = (r.companyId && logoById.get(r.companyId))
      || (r.companyName && logoByName.get(String(r.companyName).trim().toUpperCase()));
    if (compLogo && compLogo === r.companyLogo) {
      const copy = { ...r };
      delete copy.companyLogo;
      return copy;
    }
    return r;
  });
  return payload;
}

function _uid() {
  return 'tg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/**
 * Fetch the newest cloud workspace snapshot from Supabase.
 */
async function fetchLatestSnapshot() {
  const client = _getClient();
  if (!client) return { data: {}, companies: [], customers: [], records: [] };

  let query = client
    .from(config.supabaseTable)
    .select('id, data, created_at')
    .order('created_at', { ascending: false })
    .limit(1);

  if (config.workspaceId) {
    query = query.eq('workspace_id', config.workspaceId);
  }

  let { data: rows, error } = await query;
  if (error && /workspace_id/i.test(error.message || '')) {
    ({ data: rows, error } = await client
      .from(config.supabaseTable)
      .select('id, data, created_at')
      .order('created_at', { ascending: false })
      .limit(1));
  }

  if (error) {
    throw new Error(`Supabase fetch failed: ${error.message}`);
  }

  const rawData = (rows && rows[0] && rows[0].data) ? JSON.parse(JSON.stringify(rows[0].data)) : {};
  const hydrated = _hydrateLogos(rawData);
  const companies = Array.isArray(hydrated.ssinfotech_slip_companies) ? hydrated.ssinfotech_slip_companies : [];
  const records = Array.isArray(hydrated.ssinfotech_slip_records) ? hydrated.ssinfotech_slip_records : [];
  const customers = extractSlipCustomers(records, companies);

  return { data: hydrated, companies, customers, records };
}

/**
 * Group saved slip records by employee + company (mirrors DB.getSlipCustomers).
 */
function extractSlipCustomers(records = [], companies = []) {
  const map = new Map();
  records.forEach(r => {
    if (!r || !r.empName) return;
    const name = String(r.empName).trim().toUpperCase();
    let compId = r.companyId || '';
    if (!compId && r.companyName) {
      const found = companies.find(c => c && c.name && c.name.trim().toUpperCase() === r.companyName.trim().toUpperCase());
      if (found) compId = found.id;
    }
    const key = `${name}___${compId || (r.companyName || '').trim().toUpperCase()}`;
    if (!map.has(key)) {
      map.set(key, {
        customerKey: key,
        empName: r.empName.trim(),
        empCode: r.empCode || '',
        companyId: compId,
        companyName: r.companyName || '',
        location: r.location || '',
        division: r.division || '',
        designation: r.designation || '',
        doj: r.doj || '',
        uan: r.uan || '',
        esic: r.esic || '',
        pan: r.pan || '',
        bankName: r.bankName || '',
        acNo: r.acNo || '',
        ifsc: r.ifsc || '',
        netPay: parseFloat(r.netPay) || 0,
        lastUpdated: r.updatedAt || r.createdAt || 0,
      });
    }
  });
  return Array.from(map.values()).sort((a, b) => (b.lastUpdated || 0) - (a.lastUpdated || 0));
}

/**
 * Merge newly generated slip records into the latest Supabase snapshot so web browsers stay synced.
 */
async function saveSlipsToCloud(newRecords = []) {
  if (!config.syncSaveToCloud || !newRecords.length) return { saved: false };
  const client = _getClient();
  if (!client) return { saved: false };

  const snapshot = await fetchLatestSnapshot();
  const payload = snapshot.data && typeof snapshot.data === 'object' ? snapshot.data : {};
  const list = Array.isArray(payload.ssinfotech_slip_records) ? [...payload.ssinfotech_slip_records] : [];

  newRecords.forEach(rec => {
    const recEmp = (rec.empName || '').trim().toUpperCase();
    const recComp = (rec.companyId || rec.companyName || '').trim().toUpperCase();
    const recMonth = String(rec.month || '').trim().toUpperCase();
    const recYear = String(rec.year || '').trim();

    const idx = list.findIndex(r =>
      r
      && (r.empName || '').trim().toUpperCase() === recEmp
      && (r.companyId || r.companyName || '').trim().toUpperCase() === recComp
      && String(r.month || '').trim().toUpperCase() === recMonth
      && String(r.year || '').trim() === recYear
    );

    const now = Date.now();
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...rec, id: list[idx].id || _uid(), updatedAt: now };
    } else {
      list.unshift({ ...rec, id: rec.id || _uid(), createdAt: now, updatedAt: now });
    }
  });

  payload.ssinfotech_slip_records = list;
  _compactSlipRecordsForCloud(payload);

  const row = {
    label: `Telegram Bot Slip (${newRecords.length})`,
    device_id: 'telegram_bot_cloud',
    workspace_id: config.workspaceId || 'public',
    client_count: Array.isArray(payload.ssinfotech_clients) ? payload.ssinfotech_clients.length : 0,
    statement_count: Array.isArray(payload.ssinfotech_statement_records) ? payload.ssinfotech_statement_records.length : 0,
    slip_count: list.length,
    company_count: Array.isArray(payload.ssinfotech_slip_companies) ? payload.ssinfotech_slip_companies.length : 0,
    data: payload,
  };

  let { error } = await client.from(config.supabaseTable).insert(row);
  if (error && /workspace_id/i.test(error.message || '')) {
    const legacyRow = { ...row };
    delete legacyRow.workspace_id;
    ({ error } = await client.from(config.supabaseTable).insert(legacyRow));
  }

  if (error) {
    throw new Error(`Supabase backup failed: ${error.message}`);
  }
  return { saved: true, count: newRecords.length };
}

module.exports = {
  fetchLatestSnapshot,
  extractSlipCustomers,
  saveSlipsToCloud,
  _hydrateLogos,
  _compactSlipRecordsForCloud,
};
