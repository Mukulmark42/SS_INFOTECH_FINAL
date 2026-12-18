# SS INFOTECH – 24/7 Cloud Telegram Bot (Salary Slip PDF)

Chat-driven **Salary Slip PDF** assistant backed by `js/salary-slip-engine.js` and Supabase (`ssinfotech_backups`), packaged with Chromium + Node 20 for 24/7 cloud hosting.

---

## Features
- Send **`Hi`** (or `/start`) to launch the guided menu.
- Choose from your existing **Supabase Companies & Saved Employees** or enter custom details.
- Supports all **5 corporate payslip formats** (`Hullect Format`, `Classic Format`, `YCPL / VIVO`, `Modern Corporate`, `Corporate Compact`).
- Auto-calculates **Gross, Basic, HRA (Metro/Non-Metro), Special Allowance, PF (12% if UAN provided), and ESIC (0.75% if ESIC No provided)**.
- Renders clean A4 portrait `.pdf` files via headless Chromium (`@media print` rules) and sends them directly in Telegram chat.
- Syncs newly generated slips back to Supabase so open browser tabs update live.
- Locked down by **Telegram User ID whitelist** (`ALLOWED_TELEGRAM_IDS`).

---

## Environment Variables
Copy `telegram-bot/.env.example` to `telegram-bot/.env` for local testing, or set these variables in your cloud dashboard (Railway / Render / Fly.io / Cloud Run):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `TELEGRAM_BOT_TOKEN` | Yes | Bot token from `@BotFather` |
| `ALLOWED_TELEGRAM_IDS` | Yes | Comma-separated numeric IDs from `@userinfobot` |
| `SUPABASE_URL` | Yes | Your Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes | Your Supabase publishable/anon key |
| `SUPABASE_TABLE` | No | Default: `ssinfotech_backups` |
| `WORKSPACE_ID` | No | Default: `public` |
| `SYNC_SAVE_TO_CLOUD` | No | Default: `true` |
| `WEBHOOK_URL` | Cloud Webhook | Public HTTPS base URL (e.g. `https://bot.up.railway.app`). Leave empty to use polling |
| `WEBHOOK_SECRET` | No | Webhook header secret token |
| `PORT` | No | Default: `8080` (`GET /health` endpoint) |

---

## Deploy 24/7 to Cloud (Railway / Render / Fly.io / Cloud Run)
1. Push this repository to GitHub (`.env` files are ignored via `.gitignore`).
2. Create a new **Docker Web Service** connected to your repo:
   - **Dockerfile Path:** `telegram-bot/Dockerfile`
   - **Build Context:** `.` (repository root, so `js/salary-slip-engine.js` is bundled cleanly)
   - **Health Check Path:** `/health`
3. Add the environment variables (`TELEGRAM_BOT_TOKEN`, `ALLOWED_TELEGRAM_IDS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `WEBHOOK_URL`).
4. Deploy — once live, send **`Hi`** to your bot in Telegram!
