const http = require('http');
const { webhookCallback } = require('grammy');
const { config } = require('./config');
const { createBot } = require('./bot');
const pdfRenderer = require('./pdf-renderer');

async function start() {
  if (!config.telegramToken) {
    console.error('❌ TELEGRAM_BOT_TOKEN is not set. Configure environment variables or telegram-bot/.env.');
    process.exit(1);
  }
  if (!config.allowedTelegramIds.length) {
    console.warn('⚠️ ALLOWED_TELEGRAM_IDS is empty — all incoming Telegram chats will be rejected until at least one numeric ID is added.');
  }

  const bot = createBot();
  const isWebhookMode = Boolean(config.webhookUrl);
  const webhookPath = '/webhook';
  const handleWebhook = isWebhookMode
    ? webhookCallback(bot, 'http', { secretToken: config.webhookSecret })
    : null;

  const server = http.createServer(async (req, res) => {
    const reqPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && (reqPath === '/' || reqPath === '/health')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        service: 'ss-infotech-telegram-bot',
        mode: isWebhookMode ? 'webhook' : 'polling',
        uptimeSec: Math.round(process.uptime()),
      }));
      return;
    }

    if (isWebhookMode && req.method === 'POST' && reqPath === webhookPath) {
      try {
        await handleWebhook(req, res);
      } catch (err) {
        console.error('[Webhook] Failed handling update:', err);
        if (!res.headersSent) {
          res.writeHead(500);
          res.end('Webhook Error');
        }
      }
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  });

  await new Promise((resolve) => server.listen(config.port, '0.0.0.0', resolve));
  console.log(`🌐 Health server listening on port ${config.port} (${isWebhookMode ? 'webhook' : 'polling'} mode)`);

  if (isWebhookMode) {
    const targetUrl = `${config.webhookUrl}${webhookPath}`;
    await bot.init();
    await bot.api.setWebhook(targetUrl, { secret_token: config.webhookSecret });
    console.log(`🤖 Telegram webhook active at ${targetUrl}`);
  } else {
    await bot.api.deleteWebhook({ drop_pending_updates: false }).catch(() => {});
    console.log('🤖 Telegram bot running in long-polling mode...');
    bot.start();
  }

  const shutdown = async () => {
    console.log('🛑 Shutting down Telegram bot...');
    await bot.stop().catch(() => {});
    await pdfRenderer.closeBrowser().catch(() => {});
    server.close(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
