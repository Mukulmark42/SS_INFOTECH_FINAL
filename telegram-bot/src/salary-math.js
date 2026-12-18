const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MONTH_MAP = {
  jan: 'January', january: 'January',
  feb: 'February', february: 'February',
  mar: 'March', march: 'March',
  apr: 'April', april: 'April',
  may: 'May',
  jun: 'June', june: 'June',
  jul: 'July', july: 'July',
  aug: 'August', august: 'August',
  sep: 'September', sept: 'September', september: 'September',
  oct: 'October', october: 'October',
  nov: 'November', november: 'November',
  dec: 'December', december: 'December',
};

const SLIP_FORMATS = [
  { key: 'corporate', label: 'Hullect Format' },
  { key: 'classic2', label: 'Classic Format' },
  { key: 'classic3', label: 'YCPL / VIVO' },
  { key: 'modern', label: 'Modern Corporate' },
  { key: 'compact', label: 'Corporate Compact' },
];

function getDaysInMonth(monthName, year) {
  const idx = MONTHS.indexOf(monthName);
  const y = parseInt(year, 10) || new Date().getFullYear();
  if (idx < 0) return 30;
  return new Date(y, idx + 1, 0).getDate();
}

/**
 * Mirrors _calcAutoBreakdownFromNet in js/app.js so Telegram PDFs match web app numbers identically.
 */
function calcAutoBreakdownFromNet(desiredNet, { cityType = 'metro', uan = '', esicNo = '', pfApplicable = 'auto', esicApplicable = 'auto' } = {}) {
  const netTarget = Math.max(0, Math.round(parseFloat(desiredNet) || 0));
  const isPf = pfApplicable === 'yes' || (pfApplicable === 'auto' && String(uan || '').trim().length > 0);
  const isEsic = esicApplicable === 'yes' || (esicApplicable === 'auto' && String(esicNo || '').trim().length > 0);
  const hraRate = cityType === 'non-metro' ? 0.40 : 0.50;
  const basicRate = 0.60;

  const pfFactor = isPf ? (basicRate * 0.12) : 0;
  const esicFactor = isEsic ? 0.0075 : 0;
  const dedFactor = pfFactor + esicFactor;

  let gross = dedFactor > 0 ? Math.round(netTarget / (1 - dedFactor)) : netTarget;
  let basic = Math.round(gross * basicRate);
  let pf = isPf ? Math.round(basic * 0.12) : 0;
  let esic = (isEsic && gross > 0) ? Math.ceil(gross * 0.0075) : 0;

  let diff = netTarget - (gross - (pf + esic));
  let guard = 0;
  while (diff !== 0 && guard < 15) {
    gross += diff;
    basic = Math.round(gross * basicRate);
    pf = isPf ? Math.round(basic * 0.12) : 0;
    esic = (isEsic && gross > 0) ? Math.ceil(gross * 0.0075) : 0;
    diff = netTarget - (gross - (pf + esic));
    guard++;
  }

  let hra = Math.round(basic * hraRate);
  let special = gross - basic - hra;

  if (special >= hra && hra > 0) {
    const targetSpecial = Math.floor(hra * 0.60);
    const shift = special - targetSpecial;
    basic += shift;
    special = gross - basic - hra;
  }

  const totalDed = pf + esic;
  const net = gross - totalDed;
  return { gross, basic, hra, special, pf, esic, totalDed, net, isPf, isEsic };
}

/**
 * Parse month inputs like: "September 2026", "Sep 2026", "Apr-Jun 2026", "January, February 2026"
 * Returns { months: [...], year } or null if unrecognized.
 */
function parsePeriodInput(text, defaultYear = new Date().getFullYear()) {
  const clean = String(text || '').trim();
  if (!clean) return null;

  const yearMatch = clean.match(/\b(20\d{2})\b/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : defaultYear;
  const withoutYear = clean.replace(/\b20\d{2}\b/g, '').trim();

  // Range syntax: "Apr-Jun" or "April to June"
  const rangeMatch = withoutYear.match(/^([a-zA-Z]+)\s*(?:-|to)\s*([a-zA-Z]+)$/i);
  if (rangeMatch) {
    const m1 = SHORT_MONTH_MAP[rangeMatch[1].toLowerCase()];
    const m2 = SHORT_MONTH_MAP[rangeMatch[2].toLowerCase()];
    if (!m1 || !m2) return null;
    const i1 = MONTHS.indexOf(m1);
    const i2 = MONTHS.indexOf(m2);
    const out = [];
    if (i1 <= i2) {
      for (let i = i1; i <= i2; i++) out.push(MONTHS[i]);
    } else {
      for (let i = i1; i < 12; i++) out.push(MONTHS[i]);
      for (let i = 0; i <= i2; i++) out.push(MONTHS[i]);
    }
    return { months: out, year };
  }

  const parts = withoutYear.split(/[\s,;]+/).filter(Boolean);
  const resolved = [];
  for (const p of parts) {
    const full = SHORT_MONTH_MAP[p.toLowerCase()];
    if (!full) return null;
    if (!resolved.includes(full)) resolved.push(full);
  }
  if (!resolved.length) return null;
  return { months: resolved, year };
}

/**
 * Build SalarySlipEngine input objects and DB persistence records from chat session state.
 */
function buildSlipBundle(draft) {
  const company = draft.company || { name: 'SS INFOTECH' };
  const emp = draft.employee || {};
  const lop = Math.max(0, parseFloat(draft.lop) || 0);
  const months = Array.isArray(draft.months) && draft.months.length ? draft.months : [MONTHS[new Date().getMonth()]];
  const year = String(draft.year || new Date().getFullYear());
  const format = draft.format || 'corporate';

  const breakdown = calcAutoBreakdownFromNet(draft.desiredNet, {
    cityType: draft.cityType || 'metro',
    uan: emp.uan || '',
    esicNo: emp.esic || '',
  });

  const baseEarnings = [
    { name: 'Basic', actual: breakdown.basic, salary: breakdown.basic },
    { name: 'HRA', actual: breakdown.hra, salary: breakdown.hra },
    { name: 'Special Allowance', actual: breakdown.special, salary: breakdown.special },
  ];

  const baseDeductions = [];
  if (breakdown.pf > 0) baseDeductions.push({ name: 'PF', amount: breakdown.pf });
  if (breakdown.esic > 0) baseDeductions.push({ name: 'ESIC', amount: breakdown.esic });

  const U = s => (s ? String(s).trim().toUpperCase() : '');

  const dataList = months.map(month => {
    const totalDays = getDaysInMonth(month, year);
    const daysPaid = Math.max(0, totalDays - lop);

    // Pro-rate salary figures if LOP > 0 while preserving actual rates
    const payRatio = totalDays > 0 ? (daysPaid / totalDays) : 1;
    const earnings = lop > 0
      ? baseEarnings.map(e => ({
          name: e.name,
          actual: e.actual,
          salary: Math.round(e.actual * payRatio),
        }))
      : baseEarnings.map(e => ({ ...e }));

    const actualGross = earnings.reduce((s, r) => s + r.salary, 0);
    const actualBasic = earnings[0]?.salary || 0;
    const dedItems = [];
    if (breakdown.isPf) dedItems.push({ name: 'PF', amount: Math.round(actualBasic * 0.12) });
    if (breakdown.isEsic && actualGross > 0) dedItems.push({ name: 'ESIC', amount: Math.ceil(actualGross * 0.0075) });
    const totalDed = dedItems.reduce((s, r) => s + r.amount, 0);

    return {
      company: {
        id: company.id || '',
        name: company.name || 'Company Name',
        address: company.address || '',
        logoData: company.logoData || null,
        logoText: company.logoText || '',
        phone: company.phone || '',
        email: company.email || '',
      },
      format,
      month,
      year,
      employee: {
        id: U(emp.id),
        name: U(emp.name),
        location: U(emp.location),
        division: U(emp.division),
        designation: U(emp.designation),
        doj: emp.doj || '',
        uan: U(emp.uan),
        esic: U(emp.esic),
        pan: U(emp.pan),
        bankName: U(emp.bankName),
        acNo: U(emp.acNo),
        ifsc: U(emp.ifsc),
      },
      attendance: {
        totalDays: String(totalDays),
        daysPaid: String(daysPaid),
        lop: String(lop),
      },
      earnings,
      deductions: {
        items: dedItems,
        total: totalDed,
      },
    };
  });

  const dbRecords = dataList.map(d => {
    const totalEarning = d.earnings.reduce((s, r) => s + (parseFloat(r.salary) || 0), 0);
    const totalDeduction = d.deductions.total || 0;
    return {
      companyId: d.company.id || undefined,
      companyName: d.company.name,
      companyAddress: d.company.address || '',
      companyLogo: d.company.logoData || null,
      companyLogoText: d.company.logoText || '',
      companyPhone: d.company.phone || '',
      companyEmail: d.company.email || '',
      format: d.format,
      empCode: d.employee.id,
      empName: d.employee.name,
      location: d.employee.location,
      division: d.employee.division,
      designation: d.employee.designation,
      doj: d.employee.doj,
      uan: d.employee.uan,
      esic: d.employee.esic,
      pan: d.employee.pan,
      bankName: d.employee.bankName,
      acNo: d.employee.acNo,
      ifsc: d.employee.ifsc,
      totalDays: d.attendance.totalDays,
      daysPaid: d.attendance.daysPaid,
      lop: d.attendance.lop,
      earnings: d.earnings,
      deductions: d.deductions.items,
      totalEarning,
      totalDeduction,
      netPay: totalEarning - totalDeduction,
      month: d.month,
      year: d.year,
    };
  });

  return { breakdown, dataList, dbRecords };
}

module.exports = {
  MONTHS,
  SLIP_FORMATS,
  getDaysInMonth,
  calcAutoBreakdownFromNet,
  parsePeriodInput,
  buildSlipBundle,
};
