const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
} catch {
  // Optional in environments where env vars are injected directly or before install
}

function parseAllowedIds(raw) {
  return String(raw || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(s => Number(s))
    .filter(n => Number.isFinite(n) && n > 0);
}

const config = {
  telegramToken: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
  allowedTelegramIds: parseAllowedIds(process.env.ALLOWED_TELEGRAM_IDS),
  supabaseUrl: (process.env.SUPABASE_URL || 'https://qwdaeegtzpqlcxzcxkgv.supabase.co').trim(),
  supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || 'sb_publishable_2sp-6p5Pn-4h-PU7ixRkWw_YJbINBms').trim(),
  supabaseTable: (process.env.SUPABASE_TABLE || 'ssinfotech_backups').trim(),
  workspaceId: (process.env.WORKSPACE_ID || 'public').trim(),
  syncSaveToCloud: String(process.env.SYNC_SAVE_TO_CLOUD || 'true').toLowerCase() !== 'false',
  webhookUrl: (process.env.WEBHOOK_URL || '').trim().replace(/\/+$/, ''),
  webhookSecret: (process.env.WEBHOOK_SECRET || 'ssinfotech_tg_secret').trim(),
  port: Number(process.env.PORT || 8080) || 8080,
};

function isAuthorizedUser(userId) {
  const num = Number(userId);
  if (!Number.isFinite(num) || num <= 0) return false;
  return config.allowedTelegramIds.includes(num);
}

module.exports = {
  config,
  parseAllowedIds,
  isAuthorizedUser,
};
