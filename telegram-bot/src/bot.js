const { Bot, InlineKeyboard, InputFile } = require('grammy');
const { config, isAuthorizedUser } = require('./config');
const {
  MONTHS,
  SLIP_FORMATS,
  calcAutoBreakdownFromNet,
  parsePeriodInput,
  buildSlipBundle,
} = require('./salary-math');
const supabaseStore = require('./supabase-store');
const pdfRenderer = require('./pdf-renderer');

function _esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _fmtInr(n) {
  return (parseFloat(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function _formatLabel(key) {
  const f = SLIP_FORMATS.find(x => x.key === key);
  return f ? f.label : key;
}

const OPTIONAL_EMP_FIELDS = [
  { key: 'id',          label: 'Employee ID',           hint: 'e.g., <code>EMP101</code> (tap Skip for auto-ID)', transform: v => v.trim().toUpperCase() },
  { key: 'designation', label: 'Designation',           hint: 'e.g., <code>Manager</code> or <code>Executive</code>', transform: v => v.trim().toUpperCase() },
  { key: 'location',    label: 'Location',              hint: 'e.g., <code>Kolkata</code>', transform: v => v.trim().toUpperCase() },
  { key: 'division',    label: 'Division',              hint: 'e.g., <code>Kolkata East</code>', transform: v => v.trim().toUpperCase() },
  { key: 'doj',         label: 'Date of Joining (DOJ)', hint: 'e.g., <code>2023-04-01</code> or <code>01-Apr-2023</code>', transform: v => v.trim() },
  { key: 'uan',         label: 'UAN Number',            hint: '12-digit UAN (enables auto <b>12% PF</b>)', transform: v => v.replace(/\s+/g, '').toUpperCase() },
  { key: 'esic',        label: 'ESIC Number',           hint: 'ESIC No (enables auto <b>0.75% ESIC</b>)', transform: v => v.replace(/\s+/g, '').toUpperCase() },
  { key: 'pan',         label: 'PAN Number',            hint: 'e.g., <code>ABCDE1234F</code>', transform: v => v.replace(/\s+/g, '').toUpperCase() },
  { key: 'bankName',    label: 'Bank Name',             hint: 'e.g., <code>HDFC BANK</code>', transform: v => v.trim().toUpperCase() },
  { key: 'acNo',        label: 'Bank Account Number',   hint: 'e.g., <code>50100123456789</code>', transform: v => v.replace(/\s+/g, '').toUpperCase() },
  { key: 'ifsc',        label: 'IFSC Code',             hint: 'e.g., <code>HDFC0001234</code>', transform: v => v.replace(/\s+/g, '').toUpperCase() },
];

/**
 * Parse optional employee details from comma/newline text or key=value pairs.
 * Supports: "Designation: Manager, UAN: 1001..., ESIC: 310..., PAN: ABCDE1234F, ID: EMP01"
 */
function _parseOptionalEmployeeDetails(text) {
  const raw = String(text || '').trim();
  const out = {};
  if (!raw) return out;

  const segments = raw.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const kv = seg.match(/^([a-zA-Z /]+?)\s*[:=-]\s*(.+)$/);
    if (kv) {
      const k = kv[1].trim().toLowerCase();
      const v = kv[2].trim();
      if (k.includes('uan')) out.uan = v.replace(/\s+/g, '');
      else if (k.includes('esic')) out.esic = v.replace(/\s+/g, '');
      else if (k.includes('pan')) out.pan = v.toUpperCase();
      else if (k.includes('ifsc')) out.ifsc = v.toUpperCase();
      else if (k.includes('bank')) out.bankName = v.toUpperCase();
      else if (k.includes('ac') || k.includes('account')) out.acNo = v.toUpperCase();
      else if (k.includes('id') || k.includes('code')) out.id = v.toUpperCase();
      else if (k.includes('loc')) out.location = v.toUpperCase();
      else if (k.includes('div')) out.division = v.toUpperCase();
      else if (k.includes('desg') || k.includes('designation') || k.includes('role')) out.designation = v.toUpperCase();
      continue;
    }

    // Heuristic token matching when sent without labels
    if (/^[A-Z]{5}\d{4}[A-Z]$/i.test(seg)) out.pan = seg.toUpperCase();
    else if (/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(seg)) out.ifsc = seg.toUpperCase();
    else if (/^\d{12}$/.test(seg)) out.uan = seg;
    else if (/^\d{10,17}$/.test(seg) && !out.esic) out.esic = seg;
    else if (!out.designation) out.designation = seg.toUpperCase();
  }
  return out;
}

function createBot(deps = {}) {
  const token = deps.token || config.telegramToken;
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN is required. Set it in telegram-bot/.env or cloud environment variables.');
  }

  const store = deps.store || supabaseStore;
  const renderer = deps.renderer || pdfRenderer;
  const bot = new Bot(token);

  // Per-chat wizard state
  const sessions = new Map();
  const getSession = (chatId) => {
    if (!sessions.has(chatId)) {
      sessions.set(chatId, {
        step: 'idle',
        draft: {},
        cachedCompanies: [],
        cachedCustomers: [],
      });
    }
    return sessions.get(chatId);
  };

  // ── 1. Strict User Whitelist Guard ─────────────────────────────────────────
  bot.use(async (ctx, next) => {
    const uid = ctx.from && ctx.from.id;
    if (!isAuthorizedUser(uid)) {
      if (ctx.chat && ctx.chat.type === 'private') {
        await ctx.reply(
          `⛔ Unauthorized access (Your Telegram ID: <code>${_esc(uid)}</code>).\nAsk the administrator to add this ID to <code>ALLOWED_TELEGRAM_IDS</code>.`,
          { parse_mode: 'HTML' }
        );
      }
      return;
    }
    await next();
  });

  // ── Helper UI Builders ─────────────────────────────────────────────────────
  async function showMainMenu(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'idle';
    s.draft = {};

    const kb = new InlineKeyboard()
      .text('🧾 Generate New Salary Slip', 'menu:new_slip').row()
      .text('👥 Quick Slip (Saved Employee)', 'menu:saved_emps').row()
      .text('ℹ️ Help & Format Guide', 'menu:help');

    await ctx.reply(
      `👋 <b>SS INFOTECH – Salary Slip Assistant</b>\n\nSelect a service below to generate an A4 PDF salary slip directly in Telegram:`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptCompanyStep(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'await_company';

    try {
      const snap = await store.fetchLatestSnapshot();
      s.cachedCompanies = snap.companies || [];
      s.cachedCustomers = snap.customers || [];
    } catch (err) {
      s.cachedCompanies = [];
      s.cachedCustomers = [];
    }

    const kb = new InlineKeyboard();
    s.cachedCompanies.slice(0, 8).forEach((c, idx) => {
      kb.text(`🏢 ${(c.name || 'Company').slice(0, 32)}`, `comp:${idx}`).row();
    });
    kb.text('✍️ Type Custom Company Name', 'comp:custom').row();
    kb.text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 1/6 — Select Company</b>\nChoose a configured company below or type your custom company name:`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptFormatStep(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'await_format';

    const kb = new InlineKeyboard();
    SLIP_FORMATS.forEach(f => {
      kb.text(`📄 ${f.label}`, `fmt:${f.key}`).row();
    });
    kb.text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 2/6 — Select Payslip Format</b>\nCompany: <b>${_esc(s.draft.company?.name || 'Custom')}</b>`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptEmployeeNameStep(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'await_emp_name';

    const kb = new InlineKeyboard();
    if (s.cachedCustomers && s.cachedCustomers.length) {
      kb.text('👥 Pick from Saved Employees', 'menu:saved_emps').row();
    }
    kb.text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 3/6 — Employee / Customer Name</b>\nPlease type the <b>Employee Full Name</b> (e.g., <code>Anil Sharma</code>):`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptNextOptionalField(ctx) {
    const s = getSession(ctx.chat.id);
    const idx = Number(s.optionalFieldIndex || 0);
    if (idx >= OPTIONAL_EMP_FIELDS.length) {
      return promptPeriodStep(ctx);
    }

    const field = OPTIONAL_EMP_FIELDS[idx];
    s.step = 'await_emp_optional_one';

    const kb = new InlineKeyboard()
      .text('⏭️ Skip', 'emp:skip_one')
      .text('⏩ Skip All Remaining', 'emp:skip_all').row()
      .text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 3b (${idx + 1}/${OPTIONAL_EMP_FIELDS.length}) — ${_esc(field.label)}</b>\n${field.hint}\n\nSend <b>${_esc(field.label)}</b> or tap <b>Skip</b>:`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptPeriodStep(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'await_period';

    const now = new Date();
    const curMonth = MONTHS[now.getMonth()];
    const curYear = now.getFullYear();
    const prevDate = new Date(curYear, now.getMonth() - 1, 1);
    const prevMonth = MONTHS[prevDate.getMonth()];
    const prevYear = prevDate.getFullYear();

    const kb = new InlineKeyboard()
      .text(`📅 ${curMonth} ${curYear}`, 'mo:curr')
      .text(`📅 ${prevMonth} ${prevYear}`, 'mo:prev').row()
      .text('🗓️ Last 3 Months', 'mo:last3').row()
      .text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 4/6 — Pay Period (Month &amp; Year)</b>\nTap a quick preset or type e.g. <code>Sep 2026</code> or <code>Apr-Jun 2026</code>:`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptLopStep(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'await_lop';

    const kb = new InlineKeyboard()
      .text('✅ Full Month (0 LOP)', 'lop:0').row()
      .text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 5/6 — Loss of Pay (LOP Days)</b>\nTap <b>Full Month (0 LOP)</b> or type LOP days (e.g., <code>2</code>):`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptSalaryStep(ctx) {
    const s = getSession(ctx.chat.id);
    s.step = 'await_net_salary';

    const kb = new InlineKeyboard();
    if (s.draft.lastNetPay && s.draft.lastNetPay > 0) {
      kb.text(`💰 Use Previous Net (₹${_fmtInr(s.draft.lastNetPay)})`, 'sal:last').row();
    }
    kb.text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Step 6/6 — Monthly Net Salary (₹)</b>\nType desired monthly Net Salary (e.g., <code>35000</code>):`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function promptCityAndConfirm(ctx) {
    const s = getSession(ctx.chat.id);
    if (!s.draft.cityType) {
      s.step = 'await_city';
      const kb = new InlineKeyboard()
        .text('🏙️ Metro (HRA 50%)', 'city:metro')
        .text('🏘️ Non-Metro (HRA 40%)', 'city:non-metro').row()
        .text('❌ Cancel', 'action:cancel');

      await ctx.reply(
        `Select <b>City Type</b> for HRA &amp; salary breakdown:`,
        { parse_mode: 'HTML', reply_markup: kb }
      );
      return;
    }

    s.step = 'await_confirm';
    const { breakdown, dataList } = buildSlipBundle(s.draft);
    const periodStr = dataList.length === 1
      ? `${dataList[0].month} ${dataList[0].year}`
      : `${dataList[0].month} to ${dataList[dataList.length - 1].month} ${dataList[0].year} (${dataList.length} Months)`;

    const kb = new InlineKeyboard()
      .text('📄 Confirm & Generate PDF', 'action:generate').row()
      .text('🏠 Main Menu', 'menu:home')
      .text('❌ Cancel', 'action:cancel');

    await ctx.reply(
      `<b>Review Salary Slip Details</b>\n` +
      `• <b>Company:</b> ${_esc(s.draft.company?.name)}\n` +
      `• <b>Format:</b> ${_esc(_formatLabel(s.draft.format))}\n` +
      `• <b>Employee:</b> ${_esc(s.draft.employee?.name)}\n` +
      `• <b>Period:</b> ${_esc(periodStr)} (LOP: ${_esc(s.draft.lop || 0)})\n` +
      `• <b>Monthly Gross:</b> ₹${_fmtInr(breakdown.gross)}\n` +
      `• <b>PF (UAN):</b> ₹${_fmtInr(breakdown.pf)} | <b>ESIC:</b> ₹${_fmtInr(breakdown.esic)}\n` +
      `• <b>Monthly Net Pay:</b> <b>₹${_fmtInr(breakdown.net)}</b>`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  async function generateAndSendPdf(ctx) {
    const s = getSession(ctx.chat.id);
    if (!s.draft || !s.draft.employee?.name || !s.draft.desiredNet) {
      await showMainMenu(ctx);
      return;
    }

    await ctx.reply('⏳ Generating your A4 Salary Slip PDF...');

    const { dataList, dbRecords } = buildSlipBundle(s.draft);
    const { buffer, filename } = await renderer.renderPayslipPdf(dataList, s.draft.format || 'corporate');

    await ctx.replyWithDocument(new InputFile(buffer, filename), {
      caption: `📄 <b>${_esc(s.draft.employee.name)}</b> — ${_esc(_formatLabel(s.draft.format))}`,
      parse_mode: 'HTML',
    });

    try {
      const syncRes = await store.saveSlipsToCloud(dbRecords);
      if (syncRes && syncRes.saved) {
        await ctx.reply('☁️ Saved to Supabase cloud backup (auto-synced to your web app).');
      }
    } catch (syncErr) {
      console.error('[TelegramBot] Cloud sync warning:', syncErr.message);
      await ctx.reply('⚠️ PDF sent, but saving to Supabase cloud failed. You can still use the PDF safely.');
    }

    s.step = 'idle';
    s.draft = {};

    const kb = new InlineKeyboard()
      .text('🧾 Generate Another Payslip', 'menu:new_slip').row()
      .text('🏠 Main Menu', 'menu:home');
    await ctx.reply('What would you like to do next?', { reply_markup: kb });
  }

  // ── Commands & Text Entry Triggers ─────────────────────────────────────────
  bot.command(['start', 'menu', 'payslip'], async (ctx) => showMainMenu(ctx));
  bot.command('cancel', async (ctx) => {
    const s = getSession(ctx.chat.id);
    s.step = 'idle';
    s.draft = {};
    await ctx.reply('✅ Cancelled. Send <b>Hi</b> anytime to start again.', { parse_mode: 'HTML' });
  });

  bot.on('callback_query:data', async (ctx) => {
    const data = ctx.callbackQuery.data || '';
    const s = getSession(ctx.chat.id);
    await ctx.answerCallbackQuery().catch(() => {});

    if (data === 'action:cancel') {
      s.step = 'idle';
      s.draft = {};
      await ctx.reply('❌ Request cancelled. Type <b>Hi</b> anytime to open the menu.', { parse_mode: 'HTML' });
      return;
    }

    if (data === 'menu:home') return showMainMenu(ctx);
    if (data === 'menu:new_slip') {
      s.draft = {};
      return promptCompanyStep(ctx);
    }
    if (data === 'menu:help') {
      return ctx.reply(
        `<b>How to Use SS Infotech Bot</b>\n\n` +
        `• Type <b>Hi</b> or <code>/start</code> to open the main menu.\n` +
        `• Tap <b>Generate New Salary Slip</b> or pick a <b>Saved Employee</b> from your Supabase database.\n` +
        `• Supports all 5 formats (Hullect Format, Classic Format, YCPL / VIVO, Modern Corporate, Corporate Compact).\n` +
        `• Type <code>/cancel</code> anytime to stop the current flow.`,
        { parse_mode: 'HTML' }
      );
    }

    if (data === 'menu:saved_emps') {
      try {
        const snap = await store.fetchLatestSnapshot();
        s.cachedCompanies = snap.companies || [];
        s.cachedCustomers = snap.customers || [];
      } catch {
        s.cachedCustomers = s.cachedCustomers || [];
      }
      if (!s.cachedCustomers.length) {
        await ctx.reply('No saved salary slip employees found in Supabase yet. Starting new slip flow:');
        s.draft = {};
        return promptCompanyStep(ctx);
      }

      const kb = new InlineKeyboard();
      s.cachedCustomers.slice(0, 10).forEach((c, idx) => {
        const label = `👤 ${c.empName}${c.companyName ? ` (${c.companyName.slice(0, 14)})` : ''}`;
        kb.text(label.slice(0, 42), `cust:${idx}`).row();
      });
      kb.text('➕ New Employee Instead', 'menu:new_slip').row();
      kb.text('❌ Cancel', 'action:cancel');

      await ctx.reply(
        `<b>Saved Employees (${s.cachedCustomers.length} total)</b>\nSelect an employee to auto-fill their profile:`,
        { parse_mode: 'HTML', reply_markup: kb }
      );
      return;
    }

    if (data.startsWith('cust:')) {
      const idx = parseInt(data.slice(5), 10);
      const cust = s.cachedCustomers[idx];
      if (!cust) return promptCompanyStep(ctx);

      const matchedComp = (s.cachedCompanies || []).find(
        c => (cust.companyId && c.id === cust.companyId)
          || (cust.companyName && c.name && c.name.trim().toUpperCase() === cust.companyName.trim().toUpperCase())
      );

      s.draft = {
        company: matchedComp || { id: cust.companyId || '', name: cust.companyName || 'SS INFOTECH' },
        employee: {
          id: cust.empCode || '',
          name: cust.empName || '',
          location: cust.location || '',
          division: cust.division || '',
          designation: cust.designation || '',
          doj: cust.doj || '',
          uan: cust.uan || '',
          esic: cust.esic || '',
          pan: cust.pan || '',
          bankName: cust.bankName || '',
          acNo: cust.acNo || '',
          ifsc: cust.ifsc || '',
        },
        fromSavedCustomer: true,
        lastNetPay: cust.netPay || 0,
      };
      return promptFormatStep(ctx);
    }

    if (data.startsWith('comp:')) {
      const val = data.slice(5);
      if (val === 'custom') {
        s.step = 'await_custom_company';
        await ctx.reply('Please type the <b>Company Name</b>:', { parse_mode: 'HTML' });
        return;
      }
      const idx = parseInt(val, 10);
      const comp = s.cachedCompanies[idx];
      s.draft.company = comp || { name: 'SS INFOTECH' };
      return promptFormatStep(ctx);
    }

    if (data.startsWith('fmt:')) {
      s.draft.format = data.slice(4) || 'corporate';
      if (s.draft.fromSavedCustomer && s.draft.employee?.name) {
        return promptPeriodStep(ctx);
      }
      return promptEmployeeNameStep(ctx);
    }

    if (data === 'emp:skip_one') {
      s.optionalFieldIndex = Number(s.optionalFieldIndex || 0) + 1;
      return promptNextOptionalField(ctx);
    }

    if (data === 'emp:skip_all' || data === 'emp:skip_optional') {
      s.optionalFieldIndex = OPTIONAL_EMP_FIELDS.length;
      return promptPeriodStep(ctx);
    }

    if (data.startsWith('mo:')) {
      const now = new Date();
      const curY = now.getFullYear();
      const code = data.slice(3);
      if (code === 'curr') {
        s.draft.months = [MONTHS[now.getMonth()]];
        s.draft.year = curY;
      } else if (code === 'prev') {
        const d = new Date(curY, now.getMonth() - 1, 1);
        s.draft.months = [MONTHS[d.getMonth()]];
        s.draft.year = d.getFullYear();
      } else if (code === 'last3') {
        const list = [];
        for (let i = 2; i >= 0; i--) {
          const d = new Date(curY, now.getMonth() - i, 1);
          list.push(MONTHS[d.getMonth()]);
        }
        s.draft.months = list;
        s.draft.year = curY;
      }
      return promptLopStep(ctx);
    }

    if (data.startsWith('lop:')) {
      s.draft.lop = parseFloat(data.slice(4)) || 0;
      return promptSalaryStep(ctx);
    }

    if (data === 'sal:last') {
      s.draft.desiredNet = s.draft.lastNetPay;
      return promptCityAndConfirm(ctx);
    }

    if (data.startsWith('city:')) {
      s.draft.cityType = data.slice(5) === 'non-metro' ? 'non-metro' : 'metro';
      return promptCityAndConfirm(ctx);
    }

    if (data === 'action:generate') {
      return generateAndSendPdf(ctx);
    }
  });

  // ── Free-text Step Router ──────────────────────────────────────────────────
  bot.on('message:text', async (ctx) => {
    const text = (ctx.message.text || '').trim();
    const lower = text.toLowerCase();
    const s = getSession(ctx.chat.id);

    if (/^(hi+|hello+|hey+|menu|start)$/i.test(lower)) {
      return showMainMenu(ctx);
    }

    if (s.step === 'idle') {
      return showMainMenu(ctx);
    }

    if (s.step === 'await_custom_company' || s.step === 'await_company') {
      s.draft.company = { name: text.toUpperCase() };
      return promptFormatStep(ctx);
    }

    if (s.step === 'await_emp_name') {
      if (text.length < 2) {
        await ctx.reply('Please enter a valid employee name (at least 2 characters).');
        return;
      }
      s.draft.employee = {
        ...(s.draft.employee || {}),
        name: text.toUpperCase(),
        id: (s.draft.employee && s.draft.employee.id) || ('EMP' + String(Date.now()).slice(-4)),
      };
      s.optionalFieldIndex = 0;
      return promptNextOptionalField(ctx);
    }

    if (s.step === 'await_emp_optional_one') {
      const idx = Number(s.optionalFieldIndex || 0);
      const field = OPTIONAL_EMP_FIELDS[idx];
      if (field && !/^(skip|none|na|-)$/i.test(lower)) {
        const val = field.transform ? field.transform(text) : text.trim();
        if (val) {
          s.draft.employee = { ...(s.draft.employee || {}), [field.key]: val };
        }
      }
      s.optionalFieldIndex = idx + 1;
      return promptNextOptionalField(ctx);
    }

    if (s.step === 'await_period') {
      const parsed = parsePeriodInput(text);
      if (!parsed) {
        await ctx.reply('Could not recognize that period. Try e.g. <code>Sep 2026</code> or <code>Apr-Jun 2026</code>.', { parse_mode: 'HTML' });
        return;
      }
      s.draft.months = parsed.months;
      s.draft.year = parsed.year;
      return promptLopStep(ctx);
    }

    if (s.step === 'await_lop') {
      const lopVal = parseFloat(text);
      if (isNaN(lopVal) || lopVal < 0 || lopVal > 31) {
        await ctx.reply('Please enter LOP days between 0 and 31 (or tap Full Month).');
        return;
      }
      s.draft.lop = lopVal;
      return promptSalaryStep(ctx);
    }

    if (s.step === 'await_net_salary') {
      const amt = parseFloat(text.replace(/[^0-9.]/g, ''));
      if (!amt || amt <= 0) {
        await ctx.reply('Please enter a valid positive Net Salary amount (e.g., <code>35000</code>).', { parse_mode: 'HTML' });
        return;
      }
      s.draft.desiredNet = Math.round(amt);
      return promptCityAndConfirm(ctx);
    }

    return showMainMenu(ctx);
  });

  bot.catch((err) => {
    console.error('[TelegramBot] Unhandled error:', err);
  });

  return bot;
}

module.exports = {
  createBot,
  OPTIONAL_EMP_FIELDS,
  _parseOptionalEmployeeDetails,
};
