/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SALARY SLIP ENGINE – Multi-Format Corporate Payslip Generator
 * 
 * Supports 3 distinctive Corporate Payslip Formats:
 *   1. corporate - "Hullect Format"
 *                  Traditional high-contrast 2px border, classic royal blue accent,
 *                  6-row 2-column employee matrix, 5-column financial grid.
 *   2. modern    - "Modern Corporate (Executive Navy & Emerald)"
 *                  MNC executive styling, dark navy header banner with gold accent stripe,
 *                  2-column structured card details, 3 metric attendance tiles,
 *                  balanced twin earn/ded tables, full-width rich emerald Net Pay banner.
 *   3. compact   - "Corporate Compact (Enterprise Slate)" (also aliased as "classic")
 *                  Institutional enterprise layout, dark slate top bar,
 *                  high-efficiency 3-column employee grid, alternating row financial table,
 *                  double-border Net Pay box, digital system certification note.
 * 
 * Includes:
 *   - Client-side interactive format switcher in print preview window
 *   - Clean A4 portrait print stylesheet
 *   - Multi-month batch generation support
 *   - Full backward compatibility (defaults to 'corporate')
 * ═══════════════════════════════════════════════════════════════════════════════
 */
const SalarySlipEngine = (() => {

  /* ─────────────────────────── SHARED UTILITIES ──────────────────────────── */

  function fmt(n) {
    const v = parseFloat(n) || 0;
    return v.toFixed(2);
  }

  function _fmtComma2(n) {
    const v = parseFloat(n) || 0;
    return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function _fmtDays2(val, fallback) {
    if (val === undefined || val === null || val === '') val = fallback;
    const num = parseFloat(val);
    return isNaN(num) ? String(val) : num.toFixed(2);
  }

  function _numToWords(n) {
    if (n === 0) return 'Zero';
    const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
    const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
    let result = '';
    if (n >= 10000000) { result += _numToWords(Math.floor(n / 10000000)) + ' Crore '; n %= 10000000; }
    if (n >= 100000)   { result += _numToWords(Math.floor(n / 100000)) + ' Lakh '; n %= 100000; }
    if (n >= 1000)     { result += _numToWords(Math.floor(n / 1000)) + ' Thousand '; n %= 1000; }
    if (n >= 100)      { result += ones[Math.floor(n / 100)] + ' Hundred '; n %= 100; }
    if (n >= 20)       { result += tens[Math.floor(n / 10)]; n %= 10; if (n > 0) result += '-' + ones[n]; return result.trim(); }
    if (n > 0) result += ones[n];
    return result.trim();
  }

  function _esc(str) {
    if (!str && str !== 0) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _shortMonth(m) {
    if (!m) return 'Jan';
    const map = {
      January: 'Jan', February: 'Feb', March: 'Mar', April: 'Apr',
      May: 'May', June: 'Jun', July: 'Jul', August: 'Aug',
      September: 'Sep', October: 'Oct', November: 'Nov', December: 'Dec'
    };
    return map[m] || (m.length > 3 ? m.slice(0, 3) : m);
  }

  function _formatMonthYear(month, year) {
    const sm = _shortMonth(month || 'Jan');
    const yr = year || new Date().getFullYear();
    return `${sm}-${yr}`;
  }

  function _formatDoj(d) {
    if (!d) return '--';
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      const parts = d.split('-');
      const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const mIdx = parseInt(parts[1], 10) - 1;
      return `${parts[2]}-${monthNames[mIdx] || parts[1]}-${parts[0]}`;
    }
    return d;
  }

  function _fmtDays(val, fallback) {
    if (val === undefined || val === null || val === '') { val = fallback; }
    const num = parseFloat(val);
    if (isNaN(num)) return String(val);
    return num.toFixed(1);
  }

  /* ─────────────────── SHARED DATA EXTRACTION ────────────────────────────── */

  function _extractSlipData(data) {
    const c   = data.company    || {};
    const e   = data.employee   || {};
    const att = data.attendance || {};
    const earnings   = data.earnings   || [];
    const deductions = data.deductions || { items: [], total: 0 };

    const totalEarn = earnings.reduce((s, r) => s + (parseFloat(r.salary) || 0), 0);
    const totalDed  = deductions.total || (deductions.items ? deductions.items.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0) : 0);
    const netPay    = totalEarn - totalDed;
    const monthYearStr = _formatMonthYear(data.month, data.year);

    const U = s => (s ? String(s).trim().toUpperCase() : '');
    const RAW = s => (s ? String(s).trim() : '');

    const logoData  = c.logoData || null;
    const compName  = U(c.name)    || 'COMPANY NAME';
    const compAddr  = U(c.address) || '';
    const compPhone = c.phone || '';
    const compEmail = c.email || '';

    const rawCompName = RAW(c.name)    || compName;
    const rawCompAddr = RAW(c.address) || compAddr;

    const empId          = U(e.id)          || '--';
    const empName        = U(e.name)        || '--';
    const rawEmpName     = RAW(e.name)      || empName;
    const empLocation    = U(e.location)    || '--';
    const rawEmpLocation = RAW(e.location)  || empLocation;
    const empDivision    = U(e.division)    || '--';
    const rawEmpDivision = RAW(e.division)  || empDivision;
    const empDoj         = _formatDoj(e.doj);
    const empDesignation = U(e.designation) || '--';
    const rawEmpDesignation = RAW(e.designation) || empDesignation;
    const empUan         = U(e.uan)         || '--';
    const empBankName    = U(e.bankName)    || '--';
    const rawEmpBankName = RAW(e.bankName)  || empBankName;
    const empEsic        = U(e.esic)        || '--';
    const empAcNo        = U(e.acNo)        || '--';
    const empPan         = U(e.pan)         || '--';
    const empIfsc        = U(e.ifsc)        || '--';
    const empPf          = U(e.pfNo || e.pf || e.pf_no || '') || '--';
    const empGender      = RAW(e.gender || e.sex || '') || 'Male';

    const totalDaysStr = _fmtDays(att.totalDays, 31);
    const daysPaidStr  = _fmtDays(att.daysPaid, totalDaysStr);
    const lopVal       = parseFloat(att.lop) || 0;
    const lopStr       = lopVal === 0 ? '00.0' : lopVal.toFixed(1);

    const dedItems = deductions.items || [];

    let bankCreditText = `Your salary for the month ${monthYearStr} of Rs. ${fmt(netPay)} credited to your bank account no: ${empAcNo}`;
    if (empBankName && empBankName !== '--') bankCreditText += ` of bank ${empBankName}`;
    if (empIfsc && empIfsc !== '--') bankCreditText += ` (${empIfsc})`;
    bankCreditText += '.';

    return {
      c, e, att, earnings, deductions, dedItems,
      totalEarn, totalDed, netPay, monthYearStr,
      logoData, compName, compAddr, compPhone, compEmail,
      rawCompName, rawCompAddr,
      empId, empName, rawEmpName, empLocation, rawEmpLocation,
      empDivision, rawEmpDivision, empDoj, empDesignation, rawEmpDesignation,
      empUan, empBankName, rawEmpBankName, empEsic, empAcNo, empPan, empIfsc,
      empPf, empGender,
      totalDaysStr, daysPaidStr, lopStr, bankCreditText
    };
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     FORMAT 1 – CORPORATE STANDARD (Classic Box)
     Classic 2px border, company info left / logo right, blue title bar,
     employee 6-row detail table, attendance bar, 5-column combined table.
  ═══════════════════════════════════════════════════════════════════════════ */

  function _renderCorporate(data) {
    const d = _extractSlipData(data);

    let logoHtml;
    if (d.logoData) {
      logoHtml = `<div class="slip-header-logo"><img src="${d.logoData}" alt="${_esc(d.compName)}" /></div>`;
    } else {
      logoHtml = `
        <div class="slip-header-brand">
          <div class="brand-badge-icon">
            <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 2L32 10V26L18 34L4 26V10L18 2Z" fill="#0070c0" fill-opacity="0.15" stroke="#0070c0" stroke-width="2"/>
              <path d="M18 7L27 12V24L18 29L9 24V12L18 7Z" fill="#0070c0"/>
            </svg>
          </div>
          <div class="brand-text-name">${_esc(d.compName)}</div>
          <div class="brand-text-tagline">SERVICES &bull; RECRUITMENT &bull; SOLUTIONS</div>
        </div>`;
    }

    const addrHtml = d.compAddr ? _esc(d.compAddr).replace(/\n/g, '<br>') : '';
    const contactParts = [];
    if (d.compPhone) contactParts.push(_esc(d.compPhone));
    if (d.compEmail) contactParts.push(_esc(d.compEmail));
    const phoneHtml = contactParts.join(' &nbsp;|&nbsp; ');

    const maxRows = Math.max(d.earnings.length, d.dedItems.length, 3);
    let tableRows = '';
    for (let i = 0; i < maxRows; i++) {
      const er = d.earnings[i];
      const dr = d.dedItems[i];
      const erName   = er && er.name   ? _esc(er.name)   : '';
      const erActual = er && er.actual !== undefined && er.actual !== '' ? fmt(er.actual) : '';
      const erSalary = er && er.salary !== undefined && er.salary !== '' ? fmt(er.salary) : '';
      const drName   = dr && dr.name   ? _esc(dr.name)   : '';
      const drAmt    = dr && dr.amount !== undefined && dr.amount !== '' ? fmt(dr.amount) : '';
      tableRows += `
      <tr class="slip-data-row">
        <td class="col-head-earn">${erName}</td>
        <td class="col-act-earn">${erActual}</td>
        <td class="col-sal-earn">${erSalary}</td>
        <td class="col-head-ded">${drName}</td>
        <td class="col-amt-ded">${drAmt}</td>
      </tr>`;
    }

    return `
    <div class="slip-card-wrapper fmt-corporate">
      <div class="payslip-outer-box">

        <!-- ── HEADER ── -->
        <div class="slip-header-section">
          <div class="slip-company-info">
            <div class="slip-company-title">${_esc(d.compName)}</div>
            ${addrHtml ? `<div class="slip-company-address">${addrHtml}</div>` : ''}
            ${phoneHtml ? `<div class="slip-company-phone">${phoneHtml}</div>` : ''}
          </div>
          <div class="slip-logo-wrapper">${logoHtml}</div>
        </div>

        <!-- ── TITLE BAR ── -->
        <div class="slip-month-title">
          Payslip for the month of ${d.monthYearStr}
        </div>

        <!-- ── EMPLOYEE DETAILS ── -->
        <div class="slip-employee-details">
          <table class="slip-emp-table">
            <tbody>
              <tr>
                <td class="lbl">Employee ID</td><td class="val">${_esc(d.empId)}</td>
                <td class="lbl">Employee Name :</td><td class="val">${_esc(d.empName)}</td>
              </tr>
              <tr>
                <td class="lbl">Location :</td><td class="val">${_esc(d.empLocation)}</td>
                <td class="lbl">Division :</td><td class="val">${_esc(d.empDivision)}</td>
              </tr>
              <tr>
                <td class="lbl">Date of Joining:</td><td class="val">${_esc(d.empDoj)}</td>
                <td class="lbl">Designation :</td><td class="val">${_esc(d.empDesignation)}</td>
              </tr>
              <tr>
                <td class="lbl">UAN :</td><td class="val">${_esc(d.empUan)}</td>
                <td class="lbl">Bank Name :</td><td class="val">${_esc(d.empBankName)}</td>
              </tr>
              <tr>
                <td class="lbl">ESIC No :</td><td class="val">${_esc(d.empEsic)}</td>
                <td class="lbl">Bank A/c :</td><td class="val">${_esc(d.empAcNo)}</td>
              </tr>
              <tr>
                <td class="lbl">PAN No :</td><td class="val">${_esc(d.empPan)}</td>
                <td class="lbl">IFSC Code:</td><td class="val">${_esc(d.empIfsc)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- ── ATTENDANCE ── -->
        <div class="slip-attendance-bar">
          <div class="att-item-left">Total Days in Month: ${d.totalDaysStr}</div>
          <div class="att-item-mid">Days Paid:${d.daysPaidStr}</div>
          <div class="att-item-right">Loss of Pay: ${d.lopStr}</div>
        </div>

        <!-- ── EARNINGS & DEDUCTIONS TABLE ── -->
        <div class="slip-financial-table-container">
          <table class="slip-grid-table">
            <thead>
              <tr class="th-group-row">
                <th colspan="3" class="th-earnings-grp">Earnings</th>
                <th colspan="2" class="th-deductions-grp">Deductions</th>
              </tr>
              <tr class="th-cols-row">
                <th class="col-head-earn">Header</th>
                <th class="col-act-earn">Actual</th>
                <th class="col-sal-earn">Salary</th>
                <th class="col-head-ded">Header</th>
                <th class="col-amt-ded">Deducted</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
              <tr class="row-totals">
                <td colspan="3" class="cell-tot-earn">Total Earning :${fmt(d.totalEarn)}</td>
                <td colspan="2" class="cell-tot-ded">Total Deduction : ${fmt(d.totalDed)}</td>
              </tr>
              <tr class="row-netpay">
                <td colspan="3" class="cell-blank"></td>
                <td colspan="2" class="cell-netpay">Net Pay : ${fmt(d.netPay)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- ── SALARY CREDIT NOTE ── -->
        <div class="slip-credit-note">${_esc(d.bankCreditText)}</div>

        <!-- ── FOOTER NOTE ── -->
        <div class="slip-footer-note">
          This is computer generated document and signature doesn't require.
        </div>

      </div>
    </div>`;
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     FORMAT 2 – MODERN CORPORATE (Executive Navy & Emerald)
     Full-width dark navy header banner with company name, gold accent stripe,
     two-column executive employee cards, 3 attendance tiles,
     side-by-side balanced tables, rich emerald Net Pay banner with words,
     confidentiality watermark and digital signature waiver.
  ═══════════════════════════════════════════════════════════════════════════ */

  function _renderModern(data) {
    const d = _extractSlipData(data);

    const addrHtml = d.compAddr ? _esc(d.compAddr).replace(/\n/g, ' &bull; ') : '';
    const contactLine = [d.compPhone, d.compEmail].filter(Boolean).map(_esc).join(' &nbsp;|&nbsp; ');

    let logoImgHtml = '';
    if (d.logoData) {
      logoImgHtml = `<img src="${d.logoData}" alt="${_esc(d.compName)}" class="mod-logo-img" />`;
    } else {
      const initials = d.compName.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || 'CO';
      logoImgHtml = `<div class="mod-logo-placeholder">${_esc(initials)}</div>`;
    }

    const leftFields = [
      ['Employee ID',    d.empId],
      ['Employee Name',  d.empName],
      ['Designation',    d.empDesignation],
      ['Department',     d.empDivision],
      ['Work Location',  d.empLocation],
      ['Date of Joining', d.empDoj],
    ];
    const rightFields = [
      ['UAN Number',     d.empUan],
      ['ESIC Number',    d.empEsic],
      ['Income Tax PAN', d.empPan],
      ['Bank Name',      d.empBankName],
      ['Bank A/c No',    d.empAcNo],
      ['Bank IFSC',      d.empIfsc],
    ];

    const makeFieldRow = ([lbl, val]) =>
      `<div class="mod-field"><span class="mod-field-lbl">${_esc(lbl)}</span><span class="mod-field-val">${_esc(val)}</span></div>`;

    const maxRows = Math.max(d.earnings.length, d.dedItems.length, 3);
    let earnRows = '';
    let dedRows  = '';

    for (let i = 0; i < maxRows; i++) {
      const er = d.earnings[i];
      const dr = d.dedItems[i];
      const erName = er && er.name ? _esc(er.name) : '&nbsp;';
      const erActual = er && er.actual !== undefined && er.actual !== '' ? fmt(er.actual) : '&nbsp;';
      const erSalary = er && er.salary !== undefined && er.salary !== '' ? fmt(er.salary) : '&nbsp;';
      const drName = dr && dr.name ? _esc(dr.name) : '&nbsp;';
      const drAmt  = dr && dr.amount !== undefined && dr.amount !== '' ? fmt(dr.amount) : '&nbsp;';

      earnRows += `<tr><td class="mod-td-name">${erName}</td><td class="mod-td-num">${erActual}</td><td class="mod-td-num">${erSalary}</td></tr>`;
      dedRows  += `<tr><td class="mod-td-name">${drName}</td><td class="mod-td-num">${drAmt}</td></tr>`;
    }

    const netWords = _numToWords(Math.round(d.netPay));

    return `
    <div class="slip-card-wrapper fmt-modern">
      <div class="mod-outer">

        <!-- ── EXECUTIVE NAVY HEADER BANNER ── -->
        <div class="mod-header">
          <div class="mod-header-left">
            <div class="mod-company-name">${_esc(d.compName)}</div>
            ${addrHtml ? `<div class="mod-company-addr">${addrHtml}</div>` : ''}
            ${contactLine ? `<div class="mod-company-contact">${contactLine}</div>` : ''}
          </div>
          <div class="mod-header-right">${logoImgHtml}</div>
        </div>

        <!-- ── GOLD ACCENT STRIPE ── -->
        <div class="mod-accent-stripe"></div>

        <!-- ── PAYSLIP PERIOD TITLE ── -->
        <div class="mod-title-row">
          <span class="mod-title-badge"><i class="mod-title-icon">&#9632;</i> SALARY SLIP FOR THE MONTH OF ${d.monthYearStr.toUpperCase()}</span>
        </div>

        <!-- ── EMPLOYEE DETAILS: 2-COLUMN STRUCTURED GRID ── -->
        <div class="mod-emp-grid">
          <div class="mod-emp-col">
            <div class="mod-col-heading">Employee Information</div>
            ${leftFields.map(makeFieldRow).join('')}
          </div>
          <div class="mod-emp-col">
            <div class="mod-col-heading">Statutory &amp; Banking Details</div>
            ${rightFields.map(makeFieldRow).join('')}
          </div>
        </div>

        <!-- ── ATTENDANCE METRICS STRIP ── -->
        <div class="mod-att-row">
          <div class="mod-att-tile">
            <div class="mod-att-label">Calendar Days</div>
            <div class="mod-att-value">${d.totalDaysStr}</div>
          </div>
          <div class="mod-att-tile">
            <div class="mod-att-label">Payable Days</div>
            <div class="mod-att-value">${d.daysPaidStr}</div>
          </div>
          <div class="mod-att-tile mod-att-lop">
            <div class="mod-att-label">Loss of Pay (LOP)</div>
            <div class="mod-att-value">${d.lopStr}</div>
          </div>
        </div>

        <!-- ── BALANCED TWIN FINANCIAL TABLES ── -->
        <div class="mod-fin-row">
          <div class="mod-fin-panel mod-earn-panel">
            <table class="mod-fin-table">
              <thead>
                <tr><th class="mod-th-title" colspan="3">Earnings Particulars</th></tr>
                <tr>
                  <th class="mod-th-hdr mod-td-name">Description</th>
                  <th class="mod-th-hdr mod-td-num">Actual (&#8377;)</th>
                  <th class="mod-th-hdr mod-td-num">Earned (&#8377;)</th>
                </tr>
              </thead>
              <tbody>${earnRows}</tbody>
              <tfoot>
                <tr class="mod-tfoot-row">
                  <td class="mod-td-name mod-tfoot-lbl">Total Gross Earnings</td>
                  <td class="mod-td-num mod-tfoot-amt" colspan="2">&#8377; ${fmt(d.totalEarn)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div class="mod-fin-panel mod-ded-panel">
            <table class="mod-fin-table">
              <thead>
                <tr><th class="mod-th-title" colspan="2">Deductions Particulars</th></tr>
                <tr>
                  <th class="mod-th-hdr mod-td-name">Description</th>
                  <th class="mod-th-hdr mod-td-num">Deducted (&#8377;)</th>
                </tr>
              </thead>
              <tbody>${dedRows}</tbody>
              <tfoot>
                <tr class="mod-tfoot-row">
                  <td class="mod-td-name mod-tfoot-lbl">Total Deductions</td>
                  <td class="mod-td-num mod-tfoot-amt">&#8377; ${fmt(d.totalDed)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- ── RICH EMERALD NET PAY BANNER ── -->
        <div class="mod-netpay-banner">
          <div class="mod-netpay-left">
            <span class="mod-netpay-label">Net Take-Home Pay (In Words)</span>
            <span class="mod-netpay-words">Rupees ${netWords} Only</span>
          </div>
          <div class="mod-netpay-right">
            <span class="mod-netpay-label">Net Salary Payable</span>
            <span class="mod-netpay-amount">&#8377;&nbsp;${fmt(d.netPay)}</span>
          </div>
        </div>

        <!-- ── BANK CREDIT STATEMENT ── -->
        <div class="mod-credit-note">${_esc(d.bankCreditText)}</div>

        <!-- ── COMPLIANCE & PRIVACY FOOTER ── -->
        <div class="mod-footer">
          <span class="mod-footer-confidential">&#128274; CONFIDENTIAL &bull; STRICTLY PRIVATE</span>
          <span class="mod-footer-note">This is a computer-generated payslip and does not require a physical signature.</span>
        </div>

      </div>
    </div>`;
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     FORMAT 3 – CORPORATE COMPACT (Enterprise Slate)
     High-efficiency 3-column employee grid, dark slate header with gold rule,
     clean alternating ledger rows, double-border Net Pay summary box,
     100% digital verification certification (no manual signatory).
  ═══════════════════════════════════════════════════════════════════════════ */

  function _renderCompact(data) {
    const d = _extractSlipData(data);

    const addrHtml = d.compAddr ? _esc(d.compAddr).replace(/\n/g, ' &bull; ') : '';
    const contactLine = [d.compPhone, d.compEmail].filter(Boolean).map(_esc).join('  |  ');

    let logoHtml = '';
    if (d.logoData) {
      logoHtml = `<img src="${d.logoData}" alt="${_esc(d.compName)}" class="cls-logo-img" />`;
    } else {
      const initials = d.compName.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) || 'CO';
      logoHtml = `<div class="cls-logo-initials">${_esc(initials)}</div>`;
    }

    const empFields = [
      ['Employee ID',     d.empId],
      ['Employee Name',   d.empName],
      ['Designation',     d.empDesignation],
      ['Department',      d.empDivision],
      ['Location / Hub',  d.empLocation],
      ['Date of Joining', d.empDoj],
      ['UAN Number',      d.empUan],
      ['ESIC Number',     d.empEsic],
      ['Permanent A/c (PAN)', d.empPan],
      ['Bank Name',       d.empBankName],
      ['Bank Account No', d.empAcNo],
      ['Bank IFSC Code',  d.empIfsc],
    ];

    const empFieldHtml = empFields.map(([lbl, val]) =>
      `<div class="cls-field"><span class="cls-field-lbl">${_esc(lbl)}</span><span class="cls-field-val">${_esc(val)}</span></div>`
    ).join('');

    const maxRows = Math.max(d.earnings.length, d.dedItems.length, 3);
    let tableRows = '';
    for (let i = 0; i < maxRows; i++) {
      const er = d.earnings[i];
      const dr = d.dedItems[i];
      const erName   = er && er.name ? _esc(er.name) : '&nbsp;';
      const erActual = er && er.actual !== undefined && er.actual !== '' ? fmt(er.actual) : '&nbsp;';
      const erSalary = er && er.salary !== undefined && er.salary !== '' ? fmt(er.salary) : '&nbsp;';
      const drName   = dr && dr.name ? _esc(dr.name) : '&nbsp;';
      const drAmt    = dr && dr.amount !== undefined && dr.amount !== '' ? fmt(dr.amount) : '&nbsp;';
      const rowBg    = i % 2 === 0 ? '' : ' cls-row-alt';
      tableRows += `
      <tr class="cls-data-row${rowBg}">
        <td class="cls-col-earn-name">${erName}</td>
        <td class="cls-col-earn-num">${erActual}</td>
        <td class="cls-col-earn-num">${erSalary}</td>
        <td class="cls-col-ded-name">${drName}</td>
        <td class="cls-col-ded-num">${drAmt}</td>
      </tr>`;
    }

    const netWords = _numToWords(Math.round(d.netPay));

    return `
    <div class="slip-card-wrapper fmt-compact">
      <div class="cls-outer">

        <!-- ── INSTITUTIONAL SLATE TOP BAR ── -->
        <div class="cls-topbar">
          <div class="cls-topbar-left">
            <div class="cls-co-name">${_esc(d.compName)}</div>
            ${addrHtml ? `<div class="cls-co-addr">${addrHtml}</div>` : ''}
            ${contactLine ? `<div class="cls-co-contact">${contactLine}</div>` : ''}
          </div>
          <div class="cls-topbar-right">${logoHtml}</div>
        </div>

        <!-- ── HAIRLINE RULE ── -->
        <div class="cls-rule"></div>

        <!-- ── PAYSLIP PERIOD TITLE BAND ── -->
        <div class="cls-title-band">
          <span>PAYSLIP FOR THE MONTH OF ${d.monthYearStr.toUpperCase()}</span>
        </div>

        <!-- ── 3-COLUMN COMPACT DATA MATRIX ── -->
        <div class="cls-emp-grid">${empFieldHtml}</div>

        <!-- ── RULE ── -->
        <div class="cls-rule"></div>

        <!-- ── ATTENDANCE INDICATOR ROW ── -->
        <div class="cls-att-row">
          <div class="cls-att-item"><span class="cls-att-lbl">Total Days in Month:</span> <span class="cls-att-val">${d.totalDaysStr}</span></div>
          <div class="cls-att-sep">&bull;</div>
          <div class="cls-att-item"><span class="cls-att-lbl">Days Worked / Paid:</span> <span class="cls-att-val">${d.daysPaidStr}</span></div>
          <div class="cls-att-sep">&bull;</div>
          <div class="cls-att-item"><span class="cls-att-lbl">Loss of Pay (LOP):</span> <span class="cls-att-val">${d.lopStr}</span></div>
        </div>

        <!-- ── RULE ── -->
        <div class="cls-rule"></div>

        <!-- ── COMBINED FINANCIAL SCHEDULE (DUAL-TONE HEADERS) ── -->
        <table class="cls-fin-table">
          <thead>
            <tr>
              <th class="cls-th-grp cls-th-earn" colspan="3">Gross Earnings</th>
              <th class="cls-th-grp cls-th-ded"  colspan="2">Deductions</th>
            </tr>
            <tr class="cls-subhead-row">
              <th class="cls-col-earn-name">Particulars</th>
              <th class="cls-col-earn-num">Actual (&#8377;)</th>
              <th class="cls-col-earn-num">Salary (&#8377;)</th>
              <th class="cls-col-ded-name">Particulars</th>
              <th class="cls-col-ded-num">Amount (&#8377;)</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
          <tfoot>
            <tr class="cls-tot-row">
              <td class="cls-col-earn-name cls-tot-lbl" colspan="2">Total Gross Earnings</td>
              <td class="cls-col-earn-num cls-tot-amt">&#8377; ${fmt(d.totalEarn)}</td>
              <td class="cls-col-ded-name cls-tot-lbl">Total Deductions</td>
              <td class="cls-col-ded-num cls-tot-amt">&#8377; ${fmt(d.totalDed)}</td>
            </tr>
          </tfoot>
        </table>

        <!-- ── NET PAY & WORDS CONTAINER ── -->
        <div class="cls-bottom-row">
          <div class="cls-net-words">
            <span class="cls-net-words-lbl">Net Take-Home Pay (In Words):</span>
            <span class="cls-net-words-val">Rupees ${netWords} Only</span>
            <div class="cls-credit-note">${_esc(d.bankCreditText)}</div>
          </div>
          <div class="cls-net-box">
            <div class="cls-net-label">NET SALARY PAYABLE</div>
            <div class="cls-net-amount">&#8377; ${fmt(d.netPay)}</div>
          </div>
        </div>

        <!-- ── RULE ── -->
        <div class="cls-rule cls-rule-bottom"></div>

        <!-- ── DIGITAL CERTIFICATION FOOTER (SIGNATURE-FREE) ── -->
        <div class="cls-footer-row">
          <div class="cls-footer-left">
            <span class="cls-footer-badge">&#10003; DIGITALLY VERIFIED</span>
            <span class="cls-footer-note">This is a computer-generated document and does not require a physical signature.</span>
          </div>
        </div>

      </div>
    </div>`;
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     FORMAT 4 – CLASSIC FORMAT 2 (Innov Minimal Corporate)
     Clean centered logo, bold company header, 2-column key-value matrix,
     attendance count block, 4-column bordered ledger with Net Pay callout.
  ═══════════════════════════════════════════════════════════════════════════ */

  function _renderClassic2(data) {
    const d = _extractSlipData(data);

    let logoHtml;
    if (d.logoData) {
      logoHtml = `<div class="c2-logo-wrap"><img src="${d.logoData}" alt="${_esc(d.rawCompName)}" class="c2-logo-img" /></div>`;
    } else {
      logoHtml = `<div class="c2-logo-wrap"><div class="c2-logo-placeholder">${_esc(d.rawCompName)}</div></div>`;
    }

    const addrHtml = d.rawCompAddr ? _esc(d.rawCompAddr).replace(/\n/g, '<br>') : '';
    const monthFull = data.month || 'July';
    const titleMyr = `${monthFull}-${data.year || new Date().getFullYear()}`;

    const maxRows = Math.max(d.earnings.length, d.dedItems.length, 4);
    let tableRows = '';
    for (let i = 0; i < maxRows; i++) {
      const er = d.earnings[i];
      const dr = d.dedItems[i];
      const erName = er && er.name ? _esc(er.name) : '&nbsp;';
      let erAmt = '&nbsp;';
      if (er) {
        if (er.salary !== undefined && er.salary !== '') erAmt = fmt(er.salary);
        else if (er.actual !== undefined && er.actual !== '') erAmt = fmt(er.actual);
      }
      const drName = dr && dr.name ? _esc(dr.name) : '&nbsp;';
      let drAmt = '&nbsp;';
      if (dr && dr.amount !== undefined && dr.amount !== '') {
        drAmt = fmt(dr.amount);
      }
      tableRows += `
      <tr>
        <td class="c2-col-earn-name">${erName}</td>
        <td class="c2-col-earn-amt">${erAmt}</td>
        <td class="c2-col-ded-name">${drName}</td>
        <td class="c2-col-ded-amt">${drAmt}</td>
      </tr>`;
    }

    const netFormatted = (d.netPay % 1 === 0) ? Math.round(d.netPay) : fmt(d.netPay);

    return `
    <div class="slip-card-wrapper fmt-classic2">
      <div class="c2-outer">

        <!-- ── HEADER ── -->
        <div class="c2-header">
          ${logoHtml}
          <div class="c2-company-name">${_esc(d.rawCompName)}</div>
          ${addrHtml ? `<div class="c2-company-addr">${addrHtml}</div>` : ''}
        </div>

        <!-- ── TITLE ── -->
        <div class="c2-slip-title">PAYSLIP FOR THE MONTH OF ${_esc(titleMyr)}</div>

        <!-- ── 2-COLUMN EMPLOYEE MATRIX ── -->
        <table class="c2-emp-table">
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">Employee ID :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.empId)}</td>
            <td class="c2-emp-lbl c2-emp-l2">Employee Name :</td>
            <td class="c2-emp-val c2-emp-v2">${_esc(d.rawEmpName)}</td>
          </tr>
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">Location :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.rawEmpLocation)}</td>
            <td class="c2-emp-lbl c2-emp-l2">Division :</td>
            <td class="c2-emp-val c2-emp-v2">${_esc(d.rawEmpDivision === '--' ? '' : d.rawEmpDivision)}</td>
          </tr>
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">PF No. :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.empPf)}</td>
            <td class="c2-emp-lbl c2-emp-l2">Designation :</td>
            <td class="c2-emp-val c2-emp-v2">${_esc(d.rawEmpDesignation)}</td>
          </tr>
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">PF UAN :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.empUan)}</td>
            <td class="c2-emp-lbl c2-emp-l2">Pay mode :</td>
            <td class="c2-emp-val c2-emp-v2">Bank A/c</td>
          </tr>
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">ESIC No :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.empEsic === '--' ? '' : d.empEsic)}</td>
            <td class="c2-emp-lbl c2-emp-l2">Bank Name :</td>
            <td class="c2-emp-val c2-emp-v2">${_esc(d.rawEmpBankName === '--' ? '' : d.rawEmpBankName)}</td>
          </tr>
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">PAN No :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.empPan)}</td>
            <td class="c2-emp-lbl c2-emp-l2">Bank Ac/ :</td>
            <td class="c2-emp-val c2-emp-v2">${_esc(d.empAcNo === '--' ? '' : d.empAcNo)}</td>
          </tr>
          <tr>
            <td class="c2-emp-lbl c2-emp-l1">Sex :</td>
            <td class="c2-emp-val c2-emp-v1">${_esc(d.empGender)}</td>
            <td class="c2-emp-lbl c2-emp-l2"></td>
            <td class="c2-emp-val c2-emp-v2"></td>
          </tr>
        </table>

        <!-- ── ATTENDANCE ── -->
        <div class="c2-att-block">
          <div class="c2-att-line">
            <span class="c2-att-lbl">Total Days in Month:</span> <span class="c2-att-val">${d.totalDaysStr}</span>
            <span class="c2-att-gap"></span>
            <span class="c2-att-lbl">Days Paid:</span> <span class="c2-att-val">${d.daysPaidStr}</span>
          </div>
          <div class="c2-att-line">
            <span class="c2-att-lbl">Arrears Days Paid:</span> <span class="c2-att-val">0.00</span>
          </div>
        </div>

        <!-- ── 4-COLUMN FINANCIAL TABLE ── -->
        <table class="c2-fin-table">
          <thead>
            <tr>
              <th class="c2-col-earn-name">Earnings</th>
              <th class="c2-col-earn-amt">Rs.</th>
              <th class="c2-col-ded-name">Deductions</th>
              <th class="c2-col-ded-amt">Rs.</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
          <tfoot>
            <tr class="c2-tot-row">
              <td colspan="2" class="c2-gross-cell">Gross Earning : ${fmt(d.totalEarn)}</td>
              <td colspan="2" class="c2-ded-tot-cell">Total Deduction : ${fmt(d.totalDed)}</td>
            </tr>
            <tr class="c2-net-row">
              <td colspan="2" class="c2-net-empty">&nbsp;</td>
              <td colspan="2" class="c2-net-box">Net Pay : ${netFormatted}</td>
            </tr>
          </tfoot>
        </table>

        <!-- ── DISCLAIMER NOTE (NO HELP DESK, NO UPDATE DETAILS) ── -->
        <div class="c2-computer-note">
          This is a computer generated statement and needs no authentication.
        </div>

      </div>
    </div>`;
  }

  /* ═══════════════════════════════════════════════════════════════════════════
     FORMAT 5 – CLASSIC FORMAT 3 (Yingjia Grid Ledger)
     Full-bordered corporate grid with right-aligned company logo, 6-col employee
     matrix (Grade, Father Name, Department, Distrubutor, Branch, outlet name,
     PF A/c No. removed), 3-line attendance strip, 9-column Earnings/Deductions
     with Arrears & Totals, Net Payable with words, and no Leave Status block.
  ═══════════════════════════════════════════════════════════════════════════ */

  function _renderClassic3(data) {
    const d = _extractSlipData(data);
    const addrHtml = d.compAddr ? _esc(d.compAddr).replace(/\n/g, ',<br>') : '';
    const monthShort = _shortMonth(data.month || 'Sep');
    const yearStr = data.year || new Date().getFullYear();
    const titleMonth = `${monthShort} - ${yearStr}`;

    let logoHtml = '';
    if (d.logoData) {
      logoHtml = `<img src="${d.logoData}" alt="${_esc(d.compName)}" class="c3-logo-img" />`;
    } else if (d.c && d.c.logoText) {
      logoHtml = `<div class="c3-logo-text">${_esc(d.c.logoText)}</div>`;
    }

    const totalMonthly = d.earnings.reduce((s, r) => {
      const m = (r && r.actual !== undefined && r.actual !== '') ? parseFloat(r.actual) : parseFloat(r?.salary);
      return s + (isNaN(m) ? 0 : m);
    }, 0);

    const maxRows = Math.max(d.earnings.length, d.dedItems.length, 4);
    let tableRows = '';
    for (let i = 0; i < maxRows; i++) {
      const er = d.earnings[i];
      const dr = d.dedItems[i];
      const erName = er && er.name ? _esc(er.name) : '&nbsp;';
      const erEarnVal = er ? ((er.salary !== undefined && er.salary !== '') ? parseFloat(er.salary) || 0 : (parseFloat(er.actual) || 0)) : null;
      const erMonVal = er ? ((er.actual !== undefined && er.actual !== '') ? parseFloat(er.actual) || 0 : erEarnVal) : null;
      const erArrVal = er ? (parseFloat(er.arrears) || 0) : null;
      const erTotVal = er ? (erEarnVal + erArrVal) : null;

      const drName = dr && dr.name ? _esc(dr.name) : '&nbsp;';
      const drAmtVal = (dr && dr.amount !== undefined && dr.amount !== '') ? (parseFloat(dr.amount) || 0) : null;
      const drArrVal = dr ? (parseFloat(dr.arrears) || 0) : null;
      const drTotVal = dr ? ((drAmtVal || 0) + drArrVal) : null;

      tableRows += `
      <tr class="c3-fin-row">
        <td class="c3-td-name">${erName}</td>
        <td class="c3-td-num">${erMonVal !== null ? fmt(erMonVal) : '&nbsp;'}</td>
        <td class="c3-td-num">${erEarnVal !== null ? fmt(erEarnVal) : '&nbsp;'}</td>
        <td class="c3-td-num">${erArrVal !== null ? fmt(erArrVal) : '&nbsp;'}</td>
        <td class="c3-td-num c3-col-sep">${erTotVal !== null ? fmt(erTotVal) : '&nbsp;'}</td>
        <td class="c3-td-name">${drName}</td>
        <td class="c3-td-num">${drAmtVal !== null ? fmt(drAmtVal) : '&nbsp;'}</td>
        <td class="c3-td-num">${drArrVal !== null ? fmt(drArrVal) : '&nbsp;'}</td>
        <td class="c3-td-num">${drTotVal !== null ? fmt(drTotVal) : '&nbsp;'}</td>
      </tr>`;
    }

    const totalDays2 = _fmtDays2(d.att.totalDays, 30);
    const daysPaid2  = _fmtDays2(d.att.daysPaid, totalDays2);
    const lop2       = _fmtDays2(d.att.lop, 0);
    const netRounded = Math.round(d.netPay);
    const netWords   = `${_numToWords(Math.max(0, netRounded))} Only`;

    return `
    <div class="slip-card-wrapper fmt-classic3">
      <div class="c3-outer">

        <!-- ── HEADER ── -->
        <div class="c3-header">
          <div class="c3-header-center">
            <div class="c3-comp-name">${_esc(d.compName)}</div>
            ${addrHtml ? `<div class="c3-comp-addr">${addrHtml}</div>` : ''}
            <div class="c3-slip-subtitle">Pay slip for the month of ${_esc(titleMonth)}</div>
          </div>
          ${logoHtml ? `<div class="c3-header-logo">${logoHtml}</div>` : ''}
        </div>

        <!-- ── EMPLOYEE DETAILS GRID ── -->
        <table class="c3-emp-table">
          <tr>
            <td class="c3-lbl">Employee Code</td>
            <td class="c3-val">${_esc(d.empId === '--' ? '' : d.empId)}</td>
            <td class="c3-lbl">Employee Name</td>
            <td class="c3-val">${_esc(d.empName === '--' ? '' : d.empName)}</td>
            <td class="c3-lbl">Designation</td>
            <td class="c3-val">${_esc(d.empDesignation === '--' ? '' : d.empDesignation)}</td>
          </tr>
          <tr>
            <td class="c3-lbl">Located</td>
            <td class="c3-val">${_esc(d.rawEmpLocation === '--' ? '' : d.rawEmpLocation)}</td>
            <td class="c3-lbl">Date of Joining</td>
            <td class="c3-val">${_esc(d.empDoj === '--' ? '' : d.empDoj)}</td>
            <td class="c3-lbl">ESIC No</td>
            <td class="c3-val">${_esc(d.empEsic === '--' ? '' : d.empEsic)}</td>
          </tr>
          <tr>
            <td class="c3-lbl">Bank Name</td>
            <td class="c3-val">${_esc(d.empBankName === '--' ? '' : d.empBankName)}</td>
            <td class="c3-lbl">Bank A/c No.</td>
            <td class="c3-val">${_esc(d.empAcNo === '--' ? '' : d.empAcNo)}</td>
            <td class="c3-lbl">PAN No</td>
            <td class="c3-val">${_esc(d.empPan === '--' ? '' : d.empPan)}</td>
          </tr>
          <tr>
            <td class="c3-lbl">UAN No</td>
            <td class="c3-val">${_esc(d.empUan === '--' ? '' : d.empUan)}</td>
            <td class="c3-lbl">&nbsp;</td>
            <td class="c3-val">&nbsp;</td>
            <td class="c3-lbl">&nbsp;</td>
            <td class="c3-val">&nbsp;</td>
          </tr>
        </table>

        <!-- ── ATTENDANCE LINES ── -->
        <div class="c3-att-row">
          <span><strong>Month Day :</strong> ${totalDays2}</span>
          <span><strong>Working Days :</strong> ${daysPaid2}</span>
          <span><strong>On Duty/Tour :</strong> 0.00</span>
          <span><strong>Holiday :</strong> 0.00</span>
          <span><strong>Week off :</strong> 0.00</span>
          <span><strong>Paid days :</strong> ${daysPaid2}</span>
        </div>
        <div class="c3-att-row">
          <span><strong>Absent Days :</strong> 0.00</span>
          <span><strong>Paid Leave :</strong> 0.00</span>
          <span><strong>Unpaid Leave :</strong> ${lop2}</span>
          <span><strong>Arrear Month :</strong> &nbsp;</span>
          <span><strong>Arrear Days :</strong> 0.00</span>
        </div>
        <div class="c3-att-row">
          <span><strong>Late Days :</strong> 0.00</span>
          <span><strong>OT Hours :</strong> 0.00</span>
          <span><strong>W. OT Hours</strong> &nbsp; 0.00</span>
          <span><strong>H. OT Hours</strong> &nbsp; 0.00</span>
          <span><strong>Gate Pass Days :</strong> 0.00</span>
        </div>

        <!-- ── 9-COLUMN FINANCIAL TABLE ── -->
        <table class="c3-fin-table">
          <colgroup>
            <col style="width:23%">
            <col style="width:7.5%">
            <col style="width:7.5%">
            <col style="width:6.5%">
            <col style="width:7.5%">
            <col style="width:19%">
            <col style="width:8%">
            <col style="width:6.5%">
            <col style="width:7.5%">
          </colgroup>
          <thead>
            <tr>
              <th class="c3-th-name">Salary Components</th>
              <th class="c3-th-num">Monthly<br>Amount</th>
              <th class="c3-th-num">Earning<br>Amount</th>
              <th class="c3-th-num">Arrears<br>Amount</th>
              <th class="c3-th-num c3-col-sep">Total</th>
              <th class="c3-th-name">Deduction</th>
              <th class="c3-th-num">Deduction<br>Amount</th>
              <th class="c3-th-num">Arrears<br>Amount</th>
              <th class="c3-th-num">Total</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
          <tfoot>
            <tr class="c3-tot-row">
              <td class="c3-tot-lbl">Total (Gross Salary)</td>
              <td class="c3-td-num">${_fmtComma2(totalMonthly)}</td>
              <td class="c3-td-num">${_fmtComma2(d.totalEarn)}</td>
              <td class="c3-td-num">0.00</td>
              <td class="c3-td-num c3-col-sep">${_fmtComma2(d.totalEarn)}</td>
              <td class="c3-tot-lbl">Total</td>
              <td class="c3-td-num">${_fmtComma2(d.totalDed)}</td>
              <td class="c3-td-num">0.00</td>
              <td class="c3-td-num">${_fmtComma2(d.totalDed)}</td>
            </tr>
          </tfoot>
        </table>

        <!-- ── NET PAYABLE BAR ── -->
        <div class="c3-net-bar">
          <strong>Net Payable &nbsp;&nbsp;:&nbsp; &#8377; &nbsp;${_fmtComma2(d.netPay)} ( ${_esc(netWords)} )</strong>
        </div>

        <!-- ── FOOTER ATTESTATION ── -->
        <div class="c3-footer-note">
          This is a system generated Pay Slip hence does not require any attestation.
        </div>

      </div>
    </div>`;
  }

  /* ─────────────────────── FORMAT ROUTER ─────────────────────────────────── */

  function renderSingleSlipPage(data, format) {
    const f = (format || data.format || 'corporate').toLowerCase();
    if (f === 'modern') return _renderModern(data);
    if (f === 'compact' || f === 'classic') return _renderCompact(data);
    if (f === 'classic2' || f === 'classic-2' || f === 'classic_2' || f === 'classic_format' || f === 'classic-format') return _renderClassic2(data);
    if (f === 'classic3' || f === 'classic-3' || f === 'classic_3' || f === 'ycpl' || f === 'vivo' || f === 'ycpl_vivo') return _renderClassic3(data);
    return _renderCorporate(data);
  }

  /* ─────────────────────── COMPLETE CSS STYLESHEET ────────────────────────── */

  const _CSS_GLOBAL = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Segoe+UI:wght@400;600;700&display=swap');

  /* ── RESET ── */
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif;
    background: #e2e8f0;
    color: #0f172a;
    padding: 30px 15px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* ── PRINT RULES ── */
  @media print {
    body {
      background: #fff !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .slip-multi-wrap {
      gap: 0 !important;
      margin: 0 !important;
      max-width: 100% !important;
    }
    .slip-card-wrapper {
      box-shadow: none !important;
      margin: 0 auto !important;
      padding: 6mm 4mm 8mm 4mm !important;
      max-width: 182mm !important;
      width: 100% !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .slip-card-wrapper:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .payslip-outer-box {
      border: 2px solid #000 !important;
      box-shadow: none !important;
      min-height: auto !important;
      width: 100% !important;
      max-width: 174mm !important;
      margin: 0 auto !important;
    }
    .mod-outer {
      border: 1px solid #94a3b8 !important;
      box-shadow: none !important;
      min-height: auto !important;
      width: 100% !important;
      max-width: 174mm !important;
      margin: 0 auto !important;
    }
    .cls-outer {
      border: 1px solid #94a3b8 !important;
      box-shadow: none !important;
      min-height: auto !important;
      width: 100% !important;
      max-width: 174mm !important;
      margin: 0 auto !important;
    }
    .slip-card-wrapper.fmt-classic2 {
      padding: 10mm 0 15mm 0 !important;
      max-width: 168mm !important;
      width: 100% !important;
      min-height: auto !important;
      margin: 0 auto !important;
      border: none !important;
      box-shadow: none !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .slip-card-wrapper.fmt-classic2:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .slip-card-wrapper.fmt-classic2 .c2-outer,
    .c2-outer {
      border: none !important;
      box-shadow: none !important;
      padding: 0 !important;
      max-width: 168mm !important;
      width: 100% !important;
      margin: 0 auto !important;
    }
    .slip-card-wrapper.fmt-classic3 {
      padding: 8mm 4mm 10mm 4mm !important;
      max-width: 182mm !important;
      width: 100% !important;
      margin: 0 auto !important;
      border: none !important;
      box-shadow: none !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .slip-card-wrapper.fmt-classic3:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .slip-card-wrapper.fmt-classic3 .c3-outer,
    .c3-outer {
      border: 1px solid #000 !important;
      box-shadow: none !important;
      width: 100% !important;
      max-width: 174mm !important;
      margin: 0 auto !important;
    }
    .no-print {
      display: none !important;
    }
    @page {
      margin: 10mm 12mm;
      size: A4 portrait;
    }
  }

  /* ── SCREEN WRAPPER ── */
  @media screen {
    .slip-multi-wrap {
      display: flex;
      flex-direction: column;
      gap: 35px;
      max-width: 820px;
      margin: 0 auto 80px auto;
    }
    .slip-card-wrapper {
      background: #ffffff;
      width: 100%;
      max-width: 210mm;
      margin: 0 auto 40px auto;
      padding: 16mm 18mm 18mm 18mm;
      box-sizing: border-box;
      box-shadow: 0 4px 25px rgba(0, 0, 0, 0.09);
      border: 1px solid #cbd5e1;
      border-radius: 2px;
    }
    .slip-card-wrapper .payslip-outer-box,
    .slip-card-wrapper .mod-outer,
    .slip-card-wrapper .cls-outer {
      min-height: auto;
      max-width: 174mm;
      width: 100%;
      margin: 0 auto;
    }
    .slip-card-wrapper.fmt-classic2 {
      background: #ffffff;
      width: 100%;
      max-width: 210mm;
      min-height: 297mm;
      margin: 0 auto 40px auto;
      padding: 24mm 21mm 25mm 21mm;
      box-sizing: border-box;
      box-shadow: 0 4px 25px rgba(0, 0, 0, 0.09);
      border: 1px solid #cbd5e1;
      border-radius: 2px;
    }
    .slip-card-wrapper.fmt-classic2 .c2-outer {
      padding: 0 !important;
      margin: 0 auto;
      max-width: 168mm;
      width: 100%;
    }
    .slip-card-wrapper.fmt-classic3 {
      background: #ffffff;
      width: 100%;
      max-width: 210mm;
      min-height: 155mm;
      margin: 0 auto 40px auto;
      padding: 18mm 14mm 20mm 14mm;
      box-sizing: border-box;
      box-shadow: 0 4px 25px rgba(0, 0, 0, 0.09);
      border: 1px solid #cbd5e1;
      border-radius: 2px;
    }
    .slip-card-wrapper.fmt-classic3 .c3-outer {
      margin: 0 auto;
      max-width: 182mm;
      width: 100%;
    }
  }

  /* ── DIRECT PDF EXPORT (html2pdf / WhatsApp PDF) ── */
  .ss-pdf-root {
    background: #ffffff !important;
    color: #0f172a;
    margin: 0 !important;
    padding: 0 !important;
    width: 180mm !important;
    max-width: 180mm !important;
    box-sizing: border-box !important;
  }
  .ss-pdf-root .slip-multi-wrap {
    display: block !important;
    gap: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    width: 100% !important;
    max-width: 180mm !important;
  }
  .ss-pdf-root .slip-card-wrapper {
    box-shadow: none !important;
    border: none !important;
    border-radius: 0 !important;
    width: 100% !important;
    max-width: 180mm !important;
    min-height: auto !important;
    margin: 0 !important;
    padding: 1px !important;
    background: #ffffff !important;
    box-sizing: border-box !important;
  }
  .ss-pdf-root .slip-card-wrapper + .slip-card-wrapper {
    page-break-before: always !important;
    break-before: page !important;
  }
  .ss-pdf-root .slip-card-wrapper.fmt-classic2 {
    min-height: auto !important;
    border: none !important;
    padding: 4mm 5mm !important;
  }
  .ss-pdf-root .slip-card-wrapper.fmt-classic2 .c2-outer {
    max-width: 168mm !important;
    width: 100% !important;
    margin: 0 auto !important;
  }
  .ss-pdf-root .slip-card-wrapper.fmt-classic3 {
    min-height: auto !important;
    border: none !important;
    padding: 2mm 2mm !important;
  }
  .ss-pdf-root .slip-card-wrapper.fmt-classic3 .c3-outer {
    max-width: 174mm !important;
    width: 100% !important;
    margin: 0 auto !important;
  }
  .ss-pdf-root .payslip-outer-box,
  .ss-pdf-root .mod-outer,
  .ss-pdf-root .cls-outer {
    min-height: auto !important;
    width: 100% !important;
    max-width: 178mm !important;
    margin: 0 auto !important;
    box-shadow: none !important;
  }

  /* ═══════════════════════════════════════════════════════════════
     1. FORMAT 1: CORPORATE STANDARD
     ═══════════════════════════════════════════════════════════════ */
  .payslip-outer-box {
    border: 2px solid #000;
    background: #fff;
    padding: 24px 28px 30px 28px;
    color: #000;
    min-height: 840px;
    box-sizing: border-box;
  }
  .slip-header-section {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 20px;
    margin-bottom: 12px;
  }
  .slip-company-info { flex: 1; }
  .slip-company-title {
    font-size: 15pt;
    font-weight: 700;
    color: #000;
    line-height: 1.25;
    margin-bottom: 4px;
    font-family: 'Segoe UI', Arial, sans-serif;
  }
  .slip-company-address {
    font-size: 9.5pt;
    color: #000;
    line-height: 1.35;
    max-width: 480px;
  }
  .slip-company-phone {
    font-size: 9.5pt;
    color: #000;
    margin-top: 3px;
  }
  .slip-logo-wrapper {
    flex-shrink: 0;
    text-align: right;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .slip-header-logo img {
    max-height: 65px;
    max-width: 190px;
    object-fit: contain;
  }
  .slip-header-brand {
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .brand-badge-icon svg { width: 38px; height: 38px; }
  .brand-text-name {
    font-size: 17pt;
    font-weight: 800;
    color: #0070c0;
    letter-spacing: 0.5px;
    line-height: 1.1;
    margin-top: 2px;
  }
  .brand-text-tagline {
    font-size: 6.5pt;
    font-weight: 700;
    color: #555;
    letter-spacing: 1px;
    margin-top: 2px;
  }
  .slip-month-title {
    text-align: center;
    color: #0070c0;
    font-size: 10pt;
    font-weight: 700;
    margin: 10px 0 14px 0;
    letter-spacing: 0.2px;
  }
  .slip-employee-details { margin-bottom: 12px; }
  .slip-emp-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5pt;
  }
  .slip-emp-table td {
    padding: 2.5px 4px;
    vertical-align: top;
    line-height: 1.35;
    border: none;
  }
  .slip-emp-table .lbl {
    font-weight: 700;
    color: #000;
    width: 17%;
    white-space: nowrap;
  }
  .slip-emp-table .val {
    font-weight: 400;
    color: #000;
    width: 33%;
  }
  .slip-attendance-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #000;
    border-bottom: 1px solid #000;
    padding: 5px 12px;
    font-size: 9.5pt;
    font-weight: 700;
    color: #000;
    margin-top: 6px;
    margin-bottom: 0;
  }
  .att-item-left { text-align: left; flex: 1; }
  .att-item-mid  { text-align: center; flex: 1; }
  .att-item-right{ text-align: right; flex: 1; }
  .slip-financial-table-container { width: 100%; margin-top: 0; }
  .slip-grid-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5pt;
    border: 1px solid #000;
  }
  .slip-grid-table th, .slip-grid-table td {
    padding: 3px 6px;
    line-height: 1.35;
    color: #000;
  }
  .th-group-row th {
    font-weight: 700;
    text-align: center;
    border-bottom: 1px solid #000;
  }
  .th-earnings-grp { border-right: 1px solid #000; }
  .th-cols-row th {
    font-weight: 400;
    border-bottom: 1px solid #000;
    font-size: 9.5pt;
  }
  .col-head-earn { width: 32%; text-align: left; border-right: 1px solid #000; }
  .col-act-earn  { width: 15%; text-align: right; border-right: 1px solid #000; }
  .col-sal-earn  { width: 15%; text-align: right; border-right: 1px solid #000; }
  .col-head-ded  { width: 23%; text-align: left; border-right: 1px solid #000; }
  .col-amt-ded   { width: 15%; text-align: right; }
  .slip-data-row td { height: 20px; }
  .row-totals td {
    border-top: 1px solid #000;
    border-bottom: 1px solid #000;
    font-weight: 400;
    padding: 3.5px 6px;
  }
  .cell-tot-earn { text-align: right; border-right: 1px solid #000; }
  .cell-tot-ded  { text-align: right; }
  .row-netpay td { padding: 0; }
  .cell-blank    { border: none; }
  .cell-netpay {
    border: 1px solid #000;
    border-top: none;
    text-align: right;
    font-weight: 700;
    padding: 4px 6px;
    background: #fff;
  }
  .slip-credit-note {
    font-size: 9.5pt;
    color: #000;
    line-height: 1.45;
    margin-top: 16px;
  }
  .slip-footer-note {
    font-size: 9.5pt;
    color: #000;
    margin-top: 22px;
  }

  /* ═══════════════════════════════════════════════════════════════
     2. FORMAT 2: MODERN CORPORATE (Executive Navy & Emerald)
     ═══════════════════════════════════════════════════════════════ */
  .mod-outer {
    background: #fff;
    border: 1px solid #cbd5e1;
    min-height: 840px;
    box-sizing: border-box;
  }
  .mod-header {
    background: #1e3a8a;
    color: #fff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 24px 16px 24px;
    gap: 16px;
  }
  .mod-company-name {
    font-size: 16pt;
    font-weight: 800;
    letter-spacing: 0.5px;
    color: #ffffff;
    line-height: 1.2;
  }
  .mod-company-addr {
    font-size: 8.5pt;
    color: #bfdbfe;
    margin-top: 3px;
    line-height: 1.35;
  }
  .mod-company-contact {
    font-size: 8.5pt;
    color: #93c5fd;
    margin-top: 2px;
  }
  .mod-logo-img {
    max-height: 56px;
    max-width: 170px;
    object-fit: contain;
    background: #ffffff;
    border-radius: 4px;
    padding: 4px;
    box-shadow: 0 1px 4px rgba(0,0,0,0.2);
  }
  .mod-logo-placeholder {
    width: 52px;
    height: 52px;
    background: #2563eb;
    border: 2px solid #60a5fa;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18pt;
    font-weight: 800;
    color: #fff;
    letter-spacing: 0.5px;
  }
  .mod-accent-stripe {
    height: 4px;
    background: linear-gradient(90deg, #d97706 0%, #fbbf24 50%, #f59e0b 100%);
  }
  .mod-title-row {
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
    padding: 8px 24px;
    text-align: center;
  }
  .mod-title-badge {
    font-size: 9.5pt;
    font-weight: 700;
    color: #1e3a8a;
    letter-spacing: 1px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .mod-title-icon { color: #d97706; font-size: 8pt; }
  .mod-emp-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    border-bottom: 1px solid #e2e8f0;
  }
  .mod-emp-col { padding: 14px 22px; }
  .mod-emp-col:first-child { border-right: 1px solid #e2e8f0; }
  .mod-col-heading {
    font-size: 8pt;
    font-weight: 700;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    margin-bottom: 8px;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 4px;
  }
  .mod-field {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 2.5px 0;
    font-size: 9pt;
    border-bottom: 1px dotted #e2e8f0;
  }
  .mod-field:last-child { border-bottom: none; }
  .mod-field-lbl { color: #64748b; font-weight: 500; min-width: 120px; }
  .mod-field-val { color: #0f172a; font-weight: 600; text-align: right; }
  .mod-att-row {
    display: flex;
    gap: 0;
    border-bottom: 1px solid #e2e8f0;
    background: #f8fafc;
  }
  .mod-att-tile {
    flex: 1;
    padding: 9px 16px;
    text-align: center;
    border-right: 1px solid #e2e8f0;
  }
  .mod-att-tile:last-child { border-right: none; }
  .mod-att-lop { background: #fff1f2; }
  .mod-att-label {
    font-size: 7.5pt;
    color: #64748b;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .mod-att-value {
    font-size: 13pt;
    font-weight: 700;
    color: #1e3a8a;
    margin-top: 1px;
  }
  .mod-att-lop .mod-att-value { color: #be123c; }
  .mod-fin-row {
    display: flex;
    border-bottom: 1px solid #e2e8f0;
  }
  .mod-fin-panel { flex: 1; }
  .mod-earn-panel { border-right: 1px solid #e2e8f0; }
  .mod-fin-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9pt;
  }
  .mod-th-title {
    background: #1e3a8a;
    color: #ffffff;
    font-size: 8.5pt;
    font-weight: 700;
    text-align: center;
    padding: 5px 10px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  .mod-th-hdr {
    background: #f1f5f9;
    color: #1e3a8a;
    font-weight: 700;
    padding: 4.5px 10px;
    font-size: 8.5pt;
    border-bottom: 1px solid #cbd5e1;
  }
  .mod-td-name {
    text-align: left;
    padding: 3.5px 10px;
    border-bottom: 1px solid #f1f5f9;
    color: #1e293b;
  }
  .mod-td-num {
    text-align: right;
    padding: 3.5px 10px;
    border-bottom: 1px solid #f1f5f9;
    white-space: nowrap;
    color: #0f172a;
    font-weight: 500;
  }
  .mod-tfoot-row { background: #f8fafc; }
  .mod-tfoot-lbl {
    font-weight: 700;
    color: #1e3a8a;
    border-top: 1px solid #cbd5e1;
    padding: 5px 10px;
  }
  .mod-tfoot-amt {
    font-weight: 700;
    color: #1e3a8a;
    border-top: 1px solid #cbd5e1;
    padding: 5px 10px;
    font-size: 9.5pt;
  }
  .mod-netpay-banner {
    background: linear-gradient(135deg, #065f46 0%, #047857 100%);
    color: #ffffff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 24px;
    gap: 16px;
  }
  .mod-netpay-left { display: flex; flex-direction: column; gap: 2px; }
  .mod-netpay-right { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
  .mod-netpay-label {
    font-size: 7.5pt;
    font-weight: 600;
    color: #a7f3d0;
    text-transform: uppercase;
    letter-spacing: 0.6px;
  }
  .mod-netpay-words {
    font-size: 9pt;
    font-weight: 700;
    color: #ffffff;
    line-height: 1.3;
  }
  .mod-netpay-amount {
    font-size: 17pt;
    font-weight: 800;
    color: #ffffff;
    letter-spacing: 0.3px;
  }
  .mod-credit-note {
    font-size: 8.5pt;
    color: #475569;
    line-height: 1.45;
    padding: 10px 24px 0 24px;
  }
  .mod-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid #e2e8f0;
    padding: 8px 24px;
    margin-top: 14px;
    background: #f8fafc;
  }
  .mod-footer-confidential {
    font-size: 7.5pt;
    font-weight: 700;
    color: #dc2626;
    letter-spacing: 0.5px;
  }
  .mod-footer-note {
    font-size: 7.5pt;
    color: #94a3b8;
    font-style: italic;
  }

  /* ═══════════════════════════════════════════════════════════════
     3. FORMAT 3: CORPORATE COMPACT (Enterprise Slate)
     ═══════════════════════════════════════════════════════════════ */
  .cls-outer {
    background: #fff;
    border: 1px solid #94a3b8;
    min-height: 840px;
    box-sizing: border-box;
  }
  .cls-topbar {
    background: #1e293b;
    color: #fff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 15px 22px 13px 22px;
    gap: 16px;
  }
  .cls-co-name {
    font-size: 15pt;
    font-weight: 800;
    letter-spacing: 0.3px;
    color: #ffffff;
  }
  .cls-co-addr {
    font-size: 8pt;
    color: #cbd5e1;
    margin-top: 3px;
  }
  .cls-co-contact {
    font-size: 8pt;
    color: #94a3b8;
    margin-top: 2px;
  }
  .cls-logo-img {
    max-height: 50px;
    max-width: 150px;
    object-fit: contain;
    background: #ffffff;
    border-radius: 3px;
    padding: 3px;
  }
  .cls-logo-initials {
    width: 48px;
    height: 48px;
    background: #334155;
    border: 1px solid #475569;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16pt;
    font-weight: 800;
    color: #fff;
  }
  .cls-rule {
    height: 1px;
    background: #cbd5e1;
  }
  .cls-rule-bottom { margin-top: 12px; }
  .cls-title-band {
    text-align: center;
    background: #f1f5f9;
    padding: 6px 22px;
    font-size: 9.5pt;
    font-weight: 700;
    color: #1e293b;
    letter-spacing: 1px;
    border-bottom: 1px solid #cbd5e1;
  }
  .cls-emp-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 0;
    padding: 10px 18px 8px;
  }
  .cls-field {
    padding: 3px 8px 3px 0;
    border-bottom: 1px dotted #e2e8f0;
  }
  .cls-field-lbl {
    display: block;
    font-size: 7.5pt;
    color: #64748b;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  .cls-field-val {
    display: block;
    font-size: 9pt;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.25;
    margin-top: 1px;
  }
  .cls-att-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 7px 22px;
    background: #f8fafc;
    border-bottom: 1px solid #cbd5e1;
    font-size: 9pt;
    font-weight: 600;
    color: #1e293b;
  }
  .cls-att-sep { color: #94a3b8; }
  .cls-att-lbl { color: #64748b; font-weight: 500; }
  .cls-att-val { color: #0f172a; font-weight: 700; }
  .cls-fin-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9pt;
    border: 1px solid #cbd5e1;
  }
  .cls-fin-table th, .cls-fin-table td {
    padding: 3.5px 8px;
    line-height: 1.35;
  }
  .cls-th-grp {
    font-weight: 700;
    text-align: center;
    padding: 5px 8px;
    border-bottom: 1px solid #cbd5e1;
    text-transform: uppercase;
    font-size: 8.5pt;
    letter-spacing: 0.5px;
  }
  .cls-th-earn {
    background: #334155;
    color: #ffffff;
    border-right: 2px solid #cbd5e1;
  }
  .cls-th-ded {
    background: #475569;
    color: #ffffff;
  }
  .cls-subhead-row th {
    background: #f1f5f9;
    color: #1e293b;
    font-weight: 700;
    font-size: 8.5pt;
    border-bottom: 1px solid #cbd5e1;
  }
  .cls-col-earn-name { width: 30%; text-align: left; border-right: 1px solid #e2e8f0; }
  .cls-col-earn-num  { width: 13%; text-align: right; border-right: 1px solid #e2e8f0; }
  .cls-col-ded-name  { width: 30%; text-align: left; border-left: 2px solid #cbd5e1; padding-left: 10px; }
  .cls-col-ded-num   { width: 14%; text-align: right; }
  .cls-data-row td { height: 19px; color: #1e293b; }
  .cls-row-alt td { background: #f8fafc; }
  .cls-tot-row td {
    background: #1e293b;
    color: #ffffff;
    font-weight: 700;
    border-top: 2px solid #cbd5e1;
    padding: 4px 8px;
  }
  .cls-tot-amt { font-size: 9.5pt; }
  .cls-bottom-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 12px 18px 6px;
    gap: 20px;
  }
  .cls-net-words { flex: 1; font-size: 8.5pt; color: #1e293b; }
  .cls-net-words-lbl {
    font-weight: 600;
    color: #64748b;
    display: block;
    margin-bottom: 2px;
  }
  .cls-net-words-val {
    font-weight: 700;
    font-style: italic;
    color: #0f172a;
    line-height: 1.35;
  }
  .cls-net-box {
    border: 2px solid #1e293b;
    outline: 1px solid #1e293b;
    outline-offset: 2px;
    padding: 8px 18px;
    text-align: center;
    min-width: 170px;
    background: #f8fafc;
  }
  .cls-net-label {
    font-size: 7.5pt;
    font-weight: 700;
    color: #1e293b;
    text-transform: uppercase;
    letter-spacing: 0.8px;
  }
  .cls-net-amount {
    font-size: 15pt;
    font-weight: 800;
    color: #0f172a;
    margin-top: 2px;
  }
  .cls-credit-note {
    font-size: 8pt;
    color: #475569;
    line-height: 1.4;
    margin-top: 6px;
  }
  .cls-footer-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 18px;
    background: #f8fafc;
  }
  .cls-footer-left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .cls-footer-badge {
    background: #e2e8f0;
    color: #334155;
    padding: 2px 7px;
    border-radius: 3px;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.5px;
  }
  .cls-footer-note {
    font-size: 7.5pt;
    color: #64748b;
    font-style: italic;
  }

  /* ═══════════════════════════════════════════════════════════════
     4. PRINT WINDOW TOOLBAR & INTERACTIVE SWITCHER
     ═══════════════════════════════════════════════════════════════ */
  .slip-print-bar {
    position: fixed;
    bottom: 20px;
    right: 20px;
    display: flex;
    gap: 10px;
    align-items: center;
    background: #0f172a;
    padding: 8px 16px;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    z-index: 9999;
    border: 1px solid #334155;
  }
  .btn-print {
    background: #0070c0;
    color: #fff;
    border: none;
    padding: 8px 18px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .btn-print:hover { background: #005a9e; }
  .btn-whatsapp {
    background: #16a34a;
    color: #fff;
    border: none;
    padding: 8px 16px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: background 0.15s ease;
  }
  .btn-whatsapp:hover { background: #15803d; }
  .btn-close-slip {
    background: #334155;
    color: #fff;
    border: none;
    padding: 8px 14px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-close-slip:hover { background: #475569; }
  .fmt-select-label {
    color: #94a3b8;
    font-size: 12px;
    font-weight: 600;
  }
  .fmt-switcher {
    background: #1e293b;
    color: #f8fafc;
    border: 1px solid #475569;
    padding: 7px 10px;
    border-radius: 6px;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    outline: none;
  }
  /* ═══════════════════════════════════════════════════════════════
     4. FORMAT 4: CLASSIC FORMAT 2 (Innov Minimal Corporate)
     ═══════════════════════════════════════════════════════════════ */
  .c2-outer {
    width: 100%;
    max-width: 168mm;
    margin: 0 auto;
    padding: 0;
    box-sizing: border-box;
    font-family: Arial, "Helvetica Neue", Helvetica, sans-serif;
    font-size: 11px;
    line-height: 1.45;
    color: #000000;
    background: #ffffff;
  }
  .c2-header {
    text-align: center;
    margin: 0 0 22px 0;
  }
  .c2-logo-wrap {
    margin: 0 0 10px 0;
    text-align: center;
  }
  .c2-logo-img {
    max-height: 52px;
    max-width: 220px;
    object-fit: contain;
    display: inline-block;
  }
  .c2-logo-placeholder {
    display: inline-block;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: 0.8px;
    color: #0d47a1;
  }
  .c2-company-name {
    font-size: 16px;
    font-weight: 700;
    color: #000000;
    margin: 0 0 4px 0;
    letter-spacing: 0.1px;
  }
  .c2-company-addr {
    font-size: 10.5px;
    color: #222222;
    line-height: 1.45;
    max-width: 95%;
    margin: 0 auto;
  }
  .c2-slip-title {
    font-size: 13px;
    font-weight: 700;
    text-align: center;
    text-transform: uppercase;
    margin: 0 0 20px 0;
    letter-spacing: 0.5px;
    color: #000000;
  }
  .c2-emp-table {
    width: 100%;
    border-collapse: collapse;
    margin: 0 0 18px 0;
    font-size: 11px;
    line-height: 1.5;
    color: #000000;
  }
  .c2-emp-table td {
    padding: 2.5px 0;
    vertical-align: top;
    border: none !important;
  }
  .c2-emp-lbl {
    font-weight: 700;
    color: #000000;
    white-space: nowrap;
  }
  .c2-emp-val {
    color: #000000;
    word-break: break-word;
  }
  .c2-emp-l1 {
    width: 18%;
  }
  .c2-emp-v1 {
    width: 32%;
    padding-right: 8px;
  }
  .c2-emp-l2 {
    width: 20%;
    padding-left: 12px;
  }
  .c2-emp-v2 {
    width: 30%;
  }
  .c2-att-block {
    margin: 0 0 16px 0;
    font-size: 11.5px;
    line-height: 1.6;
    color: #000000;
  }
  .c2-att-line {
    margin-bottom: 2px;
  }
  .c2-att-lbl {
    font-weight: 700;
    color: #000000;
  }
  .c2-att-val {
    font-weight: 400;
    color: #000000;
  }
  .c2-att-gap {
    display: inline-block;
    width: 42px;
  }
  .c2-fin-table {
    width: 100%;
    border-collapse: collapse;
    margin: 0 0 28px 0;
    border: 1px solid #000000 !important;
    font-size: 11px;
    color: #000000;
  }
  .c2-fin-table th {
    border: 1px solid #000000 !important;
    padding: 5px 8px;
    background: #dcdcdc !important;
    font-weight: 700;
    font-size: 11.5px;
    color: #000000;
    text-align: center;
    vertical-align: middle;
  }
  .c2-fin-table td {
    border: 1px solid #000000 !important;
    padding: 4px 8px;
    font-size: 11px;
    line-height: 1.4;
    vertical-align: middle;
    color: #000000;
  }
  .c2-col-earn-name {
    width: 32%;
    text-align: left;
  }
  .c2-col-earn-amt {
    width: 18%;
    text-align: right;
  }
  .c2-col-ded-name {
    width: 32%;
    text-align: left;
  }
  .c2-col-ded-amt {
    width: 18%;
    text-align: right;
  }
  .c2-tot-row td {
    border: 1px solid #000000 !important;
    padding: 5px 8px;
    font-weight: 700;
    font-size: 11.5px;
    text-align: right;
    color: #000000;
  }
  .c2-gross-cell {
    text-align: right;
  }
  .c2-ded-tot-cell {
    text-align: right;
  }
  .c2-net-row td.c2-net-empty {
    border: none !important;
    background: transparent !important;
  }
  .c2-net-row td.c2-net-box {
    border: 1px solid #000000 !important;
    text-align: right;
    font-weight: 700;
    padding: 5px 8px;
    font-size: 12px;
    color: #000000;
  }
  .c2-computer-note {
    font-size: 10.5px;
    color: #222222;
    text-align: left;
    margin-top: 36px;
    line-height: 1.45;
  }

  /* ═══════════════════════════════════════════════════════════════
     5. FORMAT 5: YCPL / VIVO (Yingjia Grid Ledger)
     ═══════════════════════════════════════════════════════════════ */
  .c3-outer {
    border: 1px solid #000000;
    background: #ffffff;
    color: #000000;
    font-family: Arial, 'Segoe UI', sans-serif;
    width: 100%;
  }
  .c3-header {
    position: relative;
    padding: 10px 14px 8px 14px;
    border-bottom: 1px solid #000000;
    min-height: 68px;
  }
  .c3-header-center {
    text-align: center;
    padding: 0 110px;
  }
  .c3-comp-name {
    font-size: 12pt;
    font-weight: 700;
    color: #000000;
    line-height: 1.25;
    letter-spacing: 0.2px;
  }
  .c3-comp-addr {
    font-size: 8pt;
    font-weight: 700;
    color: #000000;
    line-height: 1.32;
    margin-top: 4px;
  }
  .c3-slip-subtitle {
    font-size: 9pt;
    font-weight: 700;
    color: #000000;
    margin-top: 5px;
  }
  .c3-header-logo {
    position: absolute;
    top: 9px;
    right: 12px;
    width: 100px;
    display: flex;
    justify-content: flex-end;
    align-items: flex-start;
  }
  .c3-logo-img {
    max-height: 44px;
    max-width: 100px;
    object-fit: contain;
    border: 1px solid #d1d5db;
    padding: 2px;
    background: #fff;
  }
  .c3-logo-text {
    font-size: 10.5pt;
    font-weight: 800;
    color: #1e3a8a;
    border: 1px solid #cbd5e1;
    padding: 4px 8px;
  }
  .c3-emp-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 7.8pt;
    table-layout: fixed;
  }
  .c3-emp-table td {
    border-bottom: 1px solid #000000;
    border-right: 1px solid #000000;
    padding: 4px 6px;
    vertical-align: middle;
    line-height: 1.3;
    color: #000000;
  }
  .c3-emp-table td:last-child {
    border-right: none;
  }
  .c3-lbl {
    font-weight: 700;
    width: 13.5%;
    white-space: nowrap;
  }
  .c3-val {
    font-weight: 400;
    width: 19.83%;
    word-break: break-word;
  }
  .c3-att-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    padding: 4px 8px;
    font-size: 7.8pt;
    border-bottom: 1px solid #000000;
    color: #000000;
    gap: 4px 12px;
  }
  .c3-att-row span {
    white-space: nowrap;
  }
  .c3-fin-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 7.6pt;
    table-layout: fixed;
  }
  .c3-fin-table th,
  .c3-fin-table td {
    padding: 3.5px 5px;
    line-height: 1.3;
    color: #000000;
    vertical-align: middle;
  }
  .c3-fin-table thead th {
    border-bottom: 1px solid #000000;
    border-right: 1px solid #000000;
    font-weight: 700;
    text-align: center;
    background: #ffffff;
    padding: 4.5px 4px;
  }
  .c3-fin-table thead th.c3-th-name {
    text-align: center;
  }
  .c3-fin-table thead th:last-child,
  .c3-fin-table tbody td:last-child,
  .c3-fin-table tfoot td:last-child {
    border-right: none;
  }
  .c3-fin-row td {
    border-right: 1px solid #000000;
    height: 20px;
  }
  .c3-td-name {
    text-align: left;
    word-break: break-word;
  }
  .c3-td-num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .c3-col-sep {
    border-right: 1px solid #000000 !important;
  }
  .c3-tot-row td {
    border-top: 1px solid #000000;
    border-bottom: 1px solid #000000;
    border-right: 1px solid #000000;
    font-weight: 700;
    padding: 4.5px 5px;
  }
  .c3-tot-lbl {
    text-align: center;
  }
  .c3-net-bar {
    padding: 7px 10px;
    font-size: 8.8pt;
    border-bottom: 1px solid #000000;
    color: #000000;
  }
  .c3-footer-note {
    text-align: center;
    font-size: 7.5pt;
    color: #000000;
    padding: 14px 10px 8px 10px;
  }
  .fmt-switcher:focus { border-color: #38bdf8; }
  `;

  /* ─────────────────────── GENERATE MULTI ────────────────────────────────── */

  function generateMulti(dataList, defaultFormat) {
    const list = Array.isArray(dataList) ? dataList : [dataList];
    if (!list.length) return '';

    const first = list[0];
    const c = first.company || {};
    const compName = c.name || 'Company';
    const isMulti = list.length > 1;
    const resolvedFormat = (defaultFormat || first.format || 'corporate').toLowerCase();

    const title = isMulti
      ? `${compName}_Payslips_${list[0].month}_to_${list[list.length - 1].month}_${list[0].year || ''}`
      : `${compName}_${first.month || ''}_${first.year || ''}_Slip`;

    // Serialize slips data cleanly for interactive client-side switching
    const slipsJson = JSON.stringify(list.map(d => ({
      company: {
        name: d.company?.name || '',
        address: d.company?.address || '',
        phone: d.company?.phone || '',
        email: d.company?.email || '',
        logoData: d.company?.logoData || null,
        logoText: d.company?.logoText || ''
      },
      month: d.month || 'April',
      year: d.year || new Date().getFullYear(),
      employee: {
        id: d.employee?.id || '',
        name: d.employee?.name || '',
        location: d.employee?.location || '',
        division: d.employee?.division || '',
        designation: d.employee?.designation || '',
        doj: d.employee?.doj || '',
        uan: d.employee?.uan || '',
        esic: d.employee?.esic || '',
        pan: d.employee?.pan || '',
        bankName: d.employee?.bankName || '',
        acNo: d.employee?.acNo || '',
        ifsc: d.employee?.ifsc || '',
        pfNo: d.employee?.pfNo || d.employee?.pf || '',
        gender: d.employee?.gender || d.employee?.sex || 'Male',
        mobile: d.employee?.mobile || d.employee?.phone || ''
      },
      attendance: {
        totalDays: d.attendance?.totalDays ?? '30',
        daysPaid: d.attendance?.daysPaid ?? '30',
        lop: d.attendance?.lop ?? '0'
      },
      earnings: d.earnings || [],
      deductions: d.deductions || { items: [], total: 0 },
      format: resolvedFormat
    })));

    const slipsHtml = list.map(d => renderSingleSlipPage(d, resolvedFormat)).join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${_esc(title)}</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"></script>
<style>
${_CSS_GLOBAL}
</style>
</head>
<body>

<div class="slip-multi-wrap" id="slipWrap">
  ${slipsHtml}
</div>

<div class="slip-print-bar no-print">
  <span class="fmt-select-label">Format:</span>
  <select class="fmt-switcher" id="slipFormatSelector" onchange="window.__switchSlipFormat(this.value)" title="Change Salary Slip Corporate Format">
    <option value="corporate" ${resolvedFormat === 'corporate' || resolvedFormat === 'hullect' || resolvedFormat === 'hullect_format' || resolvedFormat === 'hullect-format' ? 'selected' : ''}>Hullect Format</option>
    <option value="classic2"  ${resolvedFormat === 'classic2' || resolvedFormat === 'classic-2' || resolvedFormat === 'classic_2' || resolvedFormat === 'classic_format' || resolvedFormat === 'classic-format' ? 'selected' : ''}>Classic Format</option>
    <option value="classic3"  ${resolvedFormat === 'classic3' || resolvedFormat === 'classic-3' || resolvedFormat === 'classic_3' || resolvedFormat === 'ycpl' || resolvedFormat === 'vivo' || resolvedFormat === 'ycpl_vivo' ? 'selected' : ''}>YCPL / VIVO</option>
    <option value="modern"    ${resolvedFormat === 'modern'    ? 'selected' : ''}>Modern Corporate (Executive Navy &amp; Emerald)</option>
    <option value="compact"   ${resolvedFormat === 'compact' || resolvedFormat === 'classic' ? 'selected' : ''}>Corporate Compact (Enterprise Slate)</option>
  </select>
  <button class="btn-print" onclick="window.print()">${isMulti ? `Print All (${list.length}) Payslips` : 'Print Payslip'}</button>
  <button class="btn-whatsapp" onclick="window.__shareSlipWhatsApp()" title="Generate Payslip PDF &amp; Share on WhatsApp"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.1-1.17-.578-1.353-.646-.182-.065-.315-.1-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.1-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232"/></svg>WhatsApp PDF</button>
  <button class="btn-close-slip" onclick="window.close()">Close</button>
</div>

<script>
(function() {
  var _slipsData = ${slipsJson};

  var _fmt = function(n){ return (parseFloat(n)||0).toFixed(2); };
  var _esc = function(s){ return s==null?'':String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); };
  var _fmtDays = function(v,fb){ if(v===undefined||v===null||v==='')v=fb; var n=parseFloat(v); return isNaN(n)?String(v):n.toFixed(1); };
  var _shortMonth = function(m){ if(!m)return'Jan'; var map={January:'Jan',February:'Feb',March:'Mar',April:'Apr',May:'May',June:'Jun',July:'Jul',August:'Aug',September:'Sep',October:'Oct',November:'Nov',December:'Dec'}; return map[m]||(m.length>3?m.slice(0,3):m); };
  var _myr = function(mo,yr){ return _shortMonth(mo||'Jan')+'-'+(yr||new Date().getFullYear()); };
  var _ones=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  var _tens=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  function _n2w(n){if(n===0)return'Zero';var r='';if(n>=10000000){r+=_n2w(Math.floor(n/10000000))+' Crore ';n%=10000000;}if(n>=100000){r+=_n2w(Math.floor(n/100000))+' Lakh ';n%=100000;}if(n>=1000){r+=_n2w(Math.floor(n/1000))+' Thousand ';n%=1000;}if(n>=100){r+=_ones[Math.floor(n/100)]+' Hundred ';n%=100;}if(n>=20){r+=_tens[Math.floor(n/10)];n%=10;if(n>0)r+='-'+_ones[n];return r.trim();}if(n>0)r+=_ones[n];return r.trim();}
  function _doj(d){if(!d)return'--';if(/^\\d{4}-\\d{2}-\\d{2}$/.test(d)){var p=d.split('-'),mn=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],m=parseInt(p[1],10)-1;return p[2]+'-'+(mn[m]||p[1])+'-'+p[0];}return d;}

  function _renderCorp(data){
    var c=data.company||{},e=data.employee||{},att=data.attendance||{},earn=data.earnings||[],ded=data.deductions||{items:[],total:0};
    var U=function(s){return s?String(s).trim().toUpperCase():'';};
    var totalEarn=earn.reduce(function(s,r){return s+(parseFloat(r.salary)||0);},0);
    var dedItems=ded.items||[];var totalDed=ded.total||(dedItems.reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0));
    var net=totalEarn-totalDed; var myr=_myr(data.month,data.year);
    var compName=U(c.name)||'COMPANY NAME';
    var logoHtml=c.logoData?'<div class="slip-header-logo"><img src="'+c.logoData+'" alt="'+_esc(compName)+'" /></div>':'<div class="slip-header-brand"><div class="brand-text-name">'+_esc(compName)+'</div><div class="brand-text-tagline">SERVICES &bull; RECRUITMENT &bull; SOLUTIONS</div></div>';
    var maxR=Math.max(earn.length,dedItems.length,3); var rows='';
    for(var i=0;i<maxR;i++){var er=earn[i],dr=dedItems[i];rows+='<tr class="slip-data-row"><td class="col-head-earn">'+(er&&er.name?_esc(er.name):'')+
    '</td><td class="col-act-earn">'+(er&&er.actual!==undefined&&er.actual!==''?_fmt(er.actual):'')+
    '</td><td class="col-sal-earn">'+(er&&er.salary!==undefined&&er.salary!==''?_fmt(er.salary):'')+
    '</td><td class="col-head-ded">'+(dr&&dr.name?_esc(dr.name):'')+
    '</td><td class="col-amt-ded">'+(dr&&dr.amount!==undefined&&dr.amount!==''?_fmt(dr.amount):'')+
    '</td></tr>';}
    var td=_fmtDays(att.totalDays,31),dp=_fmtDays(att.daysPaid,td),lop=(parseFloat(att.lop)||0)===0?'00.0':(parseFloat(att.lop)||0).toFixed(1);
    var empId=U(e.id)||'--',empName=U(e.name)||'--',empLoc=U(e.location)||'--',empDiv=U(e.division)||'--',empDoj=_doj(e.doj),empDesg=U(e.designation)||'--';
    var empUan=U(e.uan)||'--',empBank=U(e.bankName)||'--',empEsic=U(e.esic)||'--',empAc=U(e.acNo)||'--',empPan=U(e.pan)||'--',empIfsc=U(e.ifsc)||'--';
    var addr=U(c.address)?(function(s){return _esc(s).replace(/\\n/g,'<br>');})(c.address):'';
    var cp=[c.phone,c.email].filter(Boolean).map(_esc).join(' &nbsp;|&nbsp; ');
    return '<div class="slip-card-wrapper fmt-corporate"><div class="payslip-outer-box">'+
      '<div class="slip-header-section"><div class="slip-company-info"><div class="slip-company-title">'+_esc(compName)+'</div>'+(addr?'<div class="slip-company-address">'+addr+'</div>':'')+(cp?'<div class="slip-company-phone">'+cp+'</div>':'')+
      '</div><div class="slip-logo-wrapper">'+logoHtml+'</div></div>'+
      '<div class="slip-month-title">Payslip for the month of '+myr+'</div>'+
      '<div class="slip-employee-details"><table class="slip-emp-table"><tbody>'+
      '<tr><td class="lbl">Employee ID</td><td class="val">'+_esc(empId)+'</td><td class="lbl">Employee Name :</td><td class="val">'+_esc(empName)+'</td></tr>'+
      '<tr><td class="lbl">Location :</td><td class="val">'+_esc(empLoc)+'</td><td class="lbl">Division :</td><td class="val">'+_esc(empDiv)+'</td></tr>'+
      '<tr><td class="lbl">Date of Joining:</td><td class="val">'+_esc(empDoj)+'</td><td class="lbl">Designation :</td><td class="val">'+_esc(empDesg)+'</td></tr>'+
      '<tr><td class="lbl">UAN :</td><td class="val">'+_esc(empUan)+'</td><td class="lbl">Bank Name :</td><td class="val">'+_esc(empBank)+'</td></tr>'+
      '<tr><td class="lbl">ESIC No :</td><td class="val">'+_esc(empEsic)+'</td><td class="lbl">Bank A/c :</td><td class="val">'+_esc(empAc)+'</td></tr>'+
      '<tr><td class="lbl">PAN No :</td><td class="val">'+_esc(empPan)+'</td><td class="lbl">IFSC Code:</td><td class="val">'+_esc(empIfsc)+'</td></tr>'+
      '</tbody></table></div>'+
      '<div class="slip-attendance-bar"><div class="att-item-left">Total Days in Month: '+td+'</div><div class="att-item-mid">Days Paid:'+dp+'</div><div class="att-item-right">Loss of Pay: '+lop+'</div></div>'+
      '<div class="slip-financial-table-container"><table class="slip-grid-table"><thead>'+
      '<tr class="th-group-row"><th colspan="3" class="th-earnings-grp">Earnings</th><th colspan="2" class="th-deductions-grp">Deductions</th></tr>'+
      '<tr class="th-cols-row"><th class="col-head-earn">Header</th><th class="col-act-earn">Actual</th><th class="col-sal-earn">Salary</th><th class="col-head-ded">Header</th><th class="col-amt-ded">Deducted</th></tr>'+
      '</thead><tbody>'+rows+
      '<tr class="row-totals"><td colspan="3" class="cell-tot-earn">Total Earning :'+_fmt(totalEarn)+'</td><td colspan="2" class="cell-tot-ded">Total Deduction : '+_fmt(totalDed)+'</td></tr>'+
      '<tr class="row-netpay"><td colspan="3" class="cell-blank"></td><td colspan="2" class="cell-netpay">Net Pay : '+_fmt(net)+'</td></tr>'+
      '</tbody></table></div>'+
      '<div class="slip-credit-note">Your salary for the month '+myr+' of Rs. '+_fmt(net)+' credited to your bank account no: '+_esc(empAc)+(empBank!=='--'?' of bank '+_esc(empBank):'')+(empIfsc!=='--'?' ('+_esc(empIfsc)+')':'')+'.</div>'+
      '<div class="slip-footer-note">This is computer generated document and signature doesn\'t require.</div>'+
      '</div></div>';
  }

  function _renderMod(data){
    var c=data.company||{},e=data.employee||{},att=data.attendance||{},earn=data.earnings||[],ded=data.deductions||{items:[],total:0};
    var U=function(s){return s?String(s).trim().toUpperCase():'';};
    var totalEarn=earn.reduce(function(s,r){return s+(parseFloat(r.salary)||0);},0);
    var dedItems=ded.items||[];var totalDed=ded.total||(dedItems.reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0));
    var net=totalEarn-totalDed; var myr=_myr(data.month,data.year);
    var compName=U(c.name)||'COMPANY NAME';
    var empId=U(e.id)||'--',empName=U(e.name)||'--',empLoc=U(e.location)||'--',empDiv=U(e.division)||'--',empDoj=_doj(e.doj),empDesg=U(e.designation)||'--';
    var empUan=U(e.uan)||'--',empBank=U(e.bankName)||'--',empEsic=U(e.esic)||'--',empAc=U(e.acNo)||'--',empPan=U(e.pan)||'--',empIfsc=U(e.ifsc)||'--';
    var addr=U(c.address)?_esc(c.address).replace(/\\n/g,' &bull; '):''; var cp=[c.phone,c.email].filter(Boolean).map(_esc).join(' &nbsp;|&nbsp; ');
    var initials=compName.replace(/[^A-Za-z0-9]/g,'').slice(0,2)||'CO';
    var logoHtml=c.logoData?'<img src="'+c.logoData+'" alt="'+_esc(compName)+'" class="mod-logo-img" />':'<div class="mod-logo-placeholder">'+_esc(initials)+'</div>';
    var lf=[['Employee ID',empId],['Employee Name',empName],['Designation',empDesg],['Department',empDiv],['Work Location',empLoc],['Date of Joining',empDoj]];
    var rf=[['UAN Number',empUan],['ESIC Number',empEsic],['Income Tax PAN',empPan],['Bank Name',empBank],['Bank A/c No',empAc],['Bank IFSC',empIfsc]];
    var mf=function(a){return a.map(function(x){return'<div class="mod-field"><span class="mod-field-lbl">'+_esc(x[0])+'</span><span class="mod-field-val">'+_esc(x[1])+'</span></div>';}).join('');};
    var maxR=Math.max(earn.length,dedItems.length,3); var er='',dr='';
    for(var i=0;i<maxR;i++){
      var eItem=earn[i],dItem=dedItems[i];
      er+='<tr><td class="mod-td-name">'+(eItem&&eItem.name?_esc(eItem.name):'&nbsp;')+'</td><td class="mod-td-num">'+(eItem&&eItem.actual!==undefined&&eItem.actual!==''?_fmt(eItem.actual):'&nbsp;')+'</td><td class="mod-td-num">'+(eItem&&eItem.salary!==undefined&&eItem.salary!==''?_fmt(eItem.salary):'&nbsp;')+'</td></tr>';
      dr+='<tr><td class="mod-td-name">'+(dItem&&dItem.name?_esc(dItem.name):'&nbsp;')+'</td><td class="mod-td-num">'+(dItem&&dItem.amount!==undefined&&dItem.amount!==''?_fmt(dItem.amount):'&nbsp;')+'</td></tr>';
    }
    var td=_fmtDays(att.totalDays,31),dp=_fmtDays(att.daysPaid,td),lop=(parseFloat(att.lop)||0)===0?'00.0':(parseFloat(att.lop)||0).toFixed(1);
    var netWords='Rupees '+_n2w(Math.round(net))+' Only';
    return '<div class="slip-card-wrapper fmt-modern"><div class="mod-outer">'+
      '<div class="mod-header"><div class="mod-header-left"><div class="mod-company-name">'+_esc(compName)+'</div>'+(addr?'<div class="mod-company-addr">'+addr+'</div>':'')+(cp?'<div class="mod-company-contact">'+cp+'</div>':'')+
      '</div><div class="mod-header-right">'+logoHtml+'</div></div>'+
      '<div class="mod-accent-stripe"></div>'+
      '<div class="mod-title-row"><span class="mod-title-badge"><i class="mod-title-icon">&#9632;</i> SALARY SLIP FOR THE MONTH OF '+myr.toUpperCase()+'</span></div>'+
      '<div class="mod-emp-grid"><div class="mod-emp-col"><div class="mod-col-heading">Employee Information</div>'+mf(lf)+'</div>'+
      '<div class="mod-emp-col"><div class="mod-col-heading">Statutory &amp; Banking Details</div>'+mf(rf)+'</div></div>'+
      '<div class="mod-att-row"><div class="mod-att-tile"><div class="mod-att-label">Calendar Days</div><div class="mod-att-value">'+td+'</div></div>'+
      '<div class="mod-att-tile"><div class="mod-att-label">Payable Days</div><div class="mod-att-value">'+dp+'</div></div>'+
      '<div class="mod-att-tile mod-att-lop"><div class="mod-att-label">Loss of Pay (LOP)</div><div class="mod-att-value">'+lop+'</div></div></div>'+
      '<div class="mod-fin-row"><div class="mod-fin-panel mod-earn-panel"><table class="mod-fin-table">'+
      '<thead><tr><th class="mod-th-title" colspan="3">Earnings Particulars</th></tr><tr><th class="mod-th-hdr mod-td-name">Description</th><th class="mod-th-hdr mod-td-num">Actual (&#8377;)</th><th class="mod-th-hdr mod-td-num">Earned (&#8377;)</th></tr></thead>'+
      '<tbody>'+er+'</tbody><tfoot><tr class="mod-tfoot-row"><td class="mod-td-name mod-tfoot-lbl">Total Gross Earnings</td><td class="mod-td-num mod-tfoot-amt" colspan="2">&#8377; '+_fmt(totalEarn)+'</td></tr></tfoot></table></div>'+
      '<div class="mod-fin-panel mod-ded-panel"><table class="mod-fin-table">'+
      '<thead><tr><th class="mod-th-title" colspan="2">Deductions Particulars</th></tr><tr><th class="mod-th-hdr mod-td-name">Description</th><th class="mod-th-hdr mod-td-num">Deducted (&#8377;)</th></tr></thead>'+
      '<tbody>'+dr+'</tbody><tfoot><tr class="mod-tfoot-row"><td class="mod-td-name mod-tfoot-lbl">Total Deductions</td><td class="mod-td-num mod-tfoot-amt">&#8377; '+_fmt(totalDed)+'</td></tr></tfoot></table></div></div>'+
      '<div class="mod-netpay-banner"><div class="mod-netpay-left"><span class="mod-netpay-label">Net Take-Home Pay (In Words)</span><span class="mod-netpay-words">'+netWords+'</span></div>'+
      '<div class="mod-netpay-right"><span class="mod-netpay-label">Net Salary Payable</span><span class="mod-netpay-amount">&#8377;&nbsp;'+_fmt(net)+'</span></div></div>'+
      '<div class="mod-credit-note">Your salary for the month '+myr+' of Rs. '+_fmt(net)+' credited to your bank account no: '+_esc(empAc)+(empBank!=='--'?' of bank '+_esc(empBank):'')+(empIfsc!=='--'?' ('+_esc(empIfsc)+')':'')+'.</div>'+
      '<div class="mod-footer"><span class="mod-footer-confidential">&#128274; CONFIDENTIAL &bull; STRICTLY PRIVATE</span><span class="mod-footer-note">This is a computer-generated payslip and does not require a physical signature.</span></div>'+
      '</div></div>';
  }

  function _renderCls(data){
    var c=data.company||{},e=data.employee||{},att=data.attendance||{},earn=data.earnings||[],ded=data.deductions||{items:[],total:0};
    var U=function(s){return s?String(s).trim().toUpperCase():'';};
    var totalEarn=earn.reduce(function(s,r){return s+(parseFloat(r.salary)||0);},0);
    var dedItems=ded.items||[];var totalDed=ded.total||(dedItems.reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0));
    var net=totalEarn-totalDed; var myr=_myr(data.month,data.year);
    var compName=U(c.name)||'COMPANY NAME';
    var empId=U(e.id)||'--',empName=U(e.name)||'--',empLoc=U(e.location)||'--',empDiv=U(e.division)||'--',empDoj=_doj(e.doj),empDesg=U(e.designation)||'--';
    var empUan=U(e.uan)||'--',empBank=U(e.bankName)||'--',empEsic=U(e.esic)||'--',empAc=U(e.acNo)||'--',empPan=U(e.pan)||'--',empIfsc=U(e.ifsc)||'--';
    var addr=U(c.address)?_esc(c.address).replace(/\\n/g,' &bull; '):''; var cp=[c.phone,c.email].filter(Boolean).map(_esc).join('  |  ');
    var initials=compName.replace(/[^A-Za-z0-9]/g,'').slice(0,2)||'CO';
    var logoHtml=c.logoData?'<img src="'+c.logoData+'" alt="'+_esc(compName)+'" class="cls-logo-img" />':'<div class="cls-logo-initials">'+_esc(initials)+'</div>';
    var empFlds=[['Employee ID',empId],['Employee Name',empName],['Designation',empDesg],['Department',empDiv],['Location / Hub',empLoc],['Date of Joining',empDoj],['UAN Number',empUan],['ESIC Number',empEsic],['Permanent A/c (PAN)',empPan],['Bank Name',empBank],['Bank Account No',empAc],['Bank IFSC Code',empIfsc]];
    var empFH=empFlds.map(function(x){return'<div class="cls-field"><span class="cls-field-lbl">'+_esc(x[0])+'</span><span class="cls-field-val">'+_esc(x[1])+'</span></div>';}).join('');
    var maxR=Math.max(earn.length,dedItems.length,3); var rows='';
    for(var i=0;i<maxR;i++){
      var er=earn[i],dr=dedItems[i],rb=i%2===0?'':' cls-row-alt';
      rows+='<tr class="cls-data-row'+rb+'">'+
      '<td class="cls-col-earn-name">'+(er&&er.name?_esc(er.name):'&nbsp;')+
      '</td><td class="cls-col-earn-num">'+(er&&er.actual!==undefined&&er.actual!==''?_fmt(er.actual):'&nbsp;')+
      '</td><td class="cls-col-earn-num">'+(er&&er.salary!==undefined&&er.salary!==''?_fmt(er.salary):'&nbsp;')+
      '</td><td class="cls-col-ded-name">'+(dr&&dr.name?_esc(dr.name):'&nbsp;')+
      '</td><td class="cls-col-ded-num">'+(dr&&dr.amount!==undefined&&dr.amount!==''?_fmt(dr.amount):'&nbsp;')+
      '</td></tr>';
    }
    var td=_fmtDays(att.totalDays,31),dp=_fmtDays(att.daysPaid,td),lop=(parseFloat(att.lop)||0)===0?'00.0':(parseFloat(att.lop)||0).toFixed(1);
    var netWords='Rupees '+_n2w(Math.round(net))+' Only';
    return '<div class="slip-card-wrapper fmt-compact"><div class="cls-outer">'+
      '<div class="cls-topbar"><div class="cls-topbar-left"><div class="cls-co-name">'+_esc(compName)+'</div>'+(addr?'<div class="cls-co-addr">'+addr+'</div>':'')+(cp?'<div class="cls-co-contact">'+cp+'</div>':'')+
      '</div><div class="cls-topbar-right">'+logoHtml+'</div></div>'+
      '<div class="cls-rule"></div>'+
      '<div class="cls-title-band"><span>PAYSLIP FOR THE MONTH OF '+myr.toUpperCase()+'</span></div>'+
      '<div class="cls-emp-grid">'+empFH+'</div>'+
      '<div class="cls-rule"></div>'+
      '<div class="cls-att-row"><div class="cls-att-item"><span class="cls-att-lbl">Total Days in Month:</span> <span class="cls-att-val">'+td+'</span></div>'+
      '<div class="cls-att-sep">&bull;</div><div class="cls-att-item"><span class="cls-att-lbl">Days Worked / Paid:</span> <span class="cls-att-val">'+dp+'</span></div>'+
      '<div class="cls-att-sep">&bull;</div><div class="cls-att-item"><span class="cls-att-lbl">Loss of Pay (LOP):</span> <span class="cls-att-val">'+lop+'</span></div></div>'+
      '<div class="cls-rule"></div>'+
      '<table class="cls-fin-table"><thead>'+
      '<tr><th class="cls-th-grp cls-th-earn" colspan="3">Gross Earnings</th><th class="cls-th-grp cls-th-ded" colspan="2">Deductions</th></tr>'+
      '<tr class="cls-subhead-row"><th class="cls-col-earn-name">Particulars</th><th class="cls-col-earn-num">Actual (&#8377;)</th><th class="cls-col-earn-num">Salary (&#8377;)</th><th class="cls-col-ded-name">Particulars</th><th class="cls-col-ded-num">Amount (&#8377;)</th></tr>'+
      '</thead><tbody>'+rows+'</tbody><tfoot>'+
      '<tr class="cls-tot-row"><td class="cls-col-earn-name cls-tot-lbl" colspan="2">Total Gross Earnings</td><td class="cls-col-earn-num cls-tot-amt">&#8377; '+_fmt(totalEarn)+'</td>'+
      '<td class="cls-col-ded-name cls-tot-lbl">Total Deductions</td><td class="cls-col-ded-num cls-tot-amt">&#8377; '+_fmt(totalDed)+'</td></tr></tfoot></table>'+
      '<div class="cls-bottom-row"><div class="cls-net-words"><span class="cls-net-words-lbl">Net Take-Home Pay (In Words):</span><span class="cls-net-words-val">'+netWords+'</span>'+
      '<div class="cls-credit-note">Your salary for the month '+myr+' of Rs. '+_fmt(net)+' credited to your bank account no: '+_esc(empAc)+(empBank!=='--'?' of bank '+_esc(empBank):'')+(empIfsc!=='--'?' ('+_esc(empIfsc)+')':'')+'.</div></div>'+
      '<div class="cls-net-box"><div class="cls-net-label">NET SALARY PAYABLE</div><div class="cls-net-amount">&#8377; '+_fmt(net)+'</div></div></div>'+
      '<div class="cls-rule cls-rule-bottom"></div>'+
      '<div class="cls-footer-row"><div class="cls-footer-left"><span class="cls-footer-badge">&#10003; DIGITALLY VERIFIED</span><span class="cls-footer-note">This is a computer-generated document and does not require a physical signature.</span></div></div>'+
      '</div></div>';
  }

  function _renderCls2(data){
    var c=data.company||{},e=data.employee||{},att=data.attendance||{},earn=data.earnings||[],ded=data.deductions||{items:[],total:0};
    var U=function(s){return s?String(s).trim().toUpperCase():'';};
    var RAW=function(s){return s?String(s).trim():'';};
    var totalEarn=earn.reduce(function(s,r){return s+(parseFloat(r.salary)||0);},0);
    var dedItems=ded.items||[];
    var totalDed=ded.total||(dedItems.reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0));
    var net=totalEarn-totalDed;
    var monthFull = data.month || 'July';
    var yr = data.year || new Date().getFullYear();
    var titleMyr = monthFull + '-' + yr;
    var compName = RAW(c.name) || 'INNOVSOURCE SERVICES PRIVATE LIMITED.';
    var addr = RAW(c.address) ? (function(s){return _esc(s).replace(/\n/g,'<br>');})(c.address) : '';
    var logoHtml = c.logoData ? '<div class="c2-logo-wrap"><img src="'+c.logoData+'" alt="'+_esc(compName)+'" class="c2-logo-img" /></div>' : '<div class="c2-logo-wrap"><div class="c2-logo-placeholder">'+_esc(compName)+'</div></div>';

    var empId=U(e.id)||'--',empName=RAW(e.name)||'--',empLoc=RAW(e.location)||'--',empDiv=RAW(e.division)||'',empDesg=RAW(e.designation)||'--';
    var empPf=U(e.pfNo||e.pf||'')||'--';
    var empUan=U(e.uan)||'--';
    var empBank=RAW(e.bankName)||'';
    var empEsic=U(e.esic)||'';
    if(empEsic==='--') empEsic='';
    var empAc=U(e.acNo)||'';
    if(empAc==='--') empAc='';
    var empPan=U(e.pan)||'--';
    var empGender=RAW(e.gender||e.sex)||'Male';

    var td=_fmtDays(att.totalDays,31);
    var dp=_fmtDays(att.daysPaid,td);

    var maxR=Math.max(earn.length,dedItems.length,4);
    var rows='';
    for(var i=0;i<maxR;i++){
      var er=earn[i],dr=dedItems[i];
      var erN=er&&er.name?_esc(er.name):'&nbsp;';
      var erA=er&&(er.salary!==undefined&&er.salary!==''?_fmt(er.salary):(er.actual!==undefined&&er.actual!==''?_fmt(er.actual):'&nbsp;'));
      if(!erA) erA='&nbsp;';
      var drN=dr&&dr.name?_esc(dr.name):'&nbsp;';
      var drA=dr&&(dr.amount!==undefined&&dr.amount!==''?_fmt(dr.amount):'&nbsp;');
      if(!drA) drA='&nbsp;';
      rows+='<tr><td class="c2-col-earn-name">'+erN+'</td><td class="c2-col-earn-amt">'+erA+'</td><td class="c2-col-ded-name">'+drN+'</td><td class="c2-col-ded-amt">'+drA+'</td></tr>';
    }

    var netFormatted = (net % 1 === 0) ? Math.round(net) : _fmt(net);

    return '<div class="slip-card-wrapper fmt-classic2"><div class="c2-outer">'+
      '<div class="c2-header">'+logoHtml+
      '<div class="c2-company-name">'+_esc(compName)+'</div>'+
      (addr?'<div class="c2-company-addr">'+addr+'</div>':'')+
      '</div>'+
      '<div class="c2-slip-title">PAYSLIP FOR THE MONTH OF '+_esc(titleMyr)+'</div>'+
      '<table class="c2-emp-table">'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">Employee ID :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empId)+'</td><td class="c2-emp-lbl c2-emp-l2">Employee Name :</td><td class="c2-emp-val c2-emp-v2">'+_esc(empName)+'</td></tr>'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">Location :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empLoc)+'</td><td class="c2-emp-lbl c2-emp-l2">Division :</td><td class="c2-emp-val c2-emp-v2">'+_esc(empDiv)+'</td></tr>'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">PF No. :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empPf)+'</td><td class="c2-emp-lbl c2-emp-l2">Designation :</td><td class="c2-emp-val c2-emp-v2">'+_esc(empDesg)+'</td></tr>'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">PF UAN :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empUan)+'</td><td class="c2-emp-lbl c2-emp-l2">Pay mode :</td><td class="c2-emp-val c2-emp-v2">Bank A/c</td></tr>'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">ESIC No :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empEsic)+'</td><td class="c2-emp-lbl c2-emp-l2">Bank Name :</td><td class="c2-emp-val c2-emp-v2">'+_esc(empBank)+'</td></tr>'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">PAN No :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empPan)+'</td><td class="c2-emp-lbl c2-emp-l2">Bank Ac/ :</td><td class="c2-emp-val c2-emp-v2">'+_esc(empAc)+'</td></tr>'+
      '<tr><td class="c2-emp-lbl c2-emp-l1">Sex :</td><td class="c2-emp-val c2-emp-v1">'+_esc(empGender)+'</td><td class="c2-emp-lbl c2-emp-l2"></td><td class="c2-emp-val c2-emp-v2"></td></tr>'+
      '</table>'+
      '<div class="c2-att-block">'+
      '<div class="c2-att-line"><span class="c2-att-lbl">Total Days in Month:</span> <span class="c2-att-val">'+td+'</span><span class="c2-att-gap"></span><span class="c2-att-lbl">Days Paid:</span> <span class="c2-att-val">'+dp+'</span></div>'+
      '<div class="c2-att-line"><span class="c2-att-lbl">Arrears Days Paid:</span> <span class="c2-att-val">0.00</span></div>'+
      '</div>'+
      '<table class="c2-fin-table">'+
      '<thead><tr><th class="c2-col-earn-name">Earnings</th><th class="c2-col-earn-amt">Rs.</th><th class="c2-col-ded-name">Deductions</th><th class="c2-col-ded-amt">Rs.</th></tr></thead>'+
      '<tbody>'+rows+'</tbody>'+
      '<tfoot>'+
      '<tr class="c2-tot-row"><td colspan="2" class="c2-gross-cell">Gross Earning : '+_fmt(totalEarn)+'</td><td colspan="2" class="c2-ded-tot-cell">Total Deduction : '+_fmt(totalDed)+'</td></tr>'+
      '<tr class="c2-net-row"><td colspan="2" class="c2-net-empty">&nbsp;</td><td colspan="2" class="c2-net-box">Net Pay : '+netFormatted+'</td></tr>'+
      '</tfoot>'+
      '</table>'+
      '<div class="c2-computer-note">This is a computer generated statement and needs no authentication.</div>'+
      '</div></div>';
  }

  function _renderCls3(data){
    var c=data.company||{},e=data.employee||{},att=data.attendance||{},earn=data.earnings||[],ded=data.deductions||{items:[],total:0};
    var U=function(s){return s?String(s).trim().toUpperCase():'';};
    var RAW=function(s){return s?String(s).trim():'';};
    var fmtC2=function(n){return(parseFloat(n)||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});};
    var fmtD2=function(v,fb){if(v===undefined||v===null||v==='')v=fb;var n=parseFloat(v);return isNaN(n)?String(v):n.toFixed(2);};
    var totalEarn=earn.reduce(function(s,r){return s+(parseFloat(r.salary)||0);},0);
    var totalMon=earn.reduce(function(s,r){var m=(r&&r.actual!==undefined&&r.actual!=='')?parseFloat(r.actual):parseFloat(r&&r.salary);return s+(isNaN(m)?0:m);},0);
    var dedItems=ded.items||[];
    var totalDed=ded.total||(dedItems.reduce(function(s,r){return s+(parseFloat(r.amount)||0);},0));
    var net=totalEarn-totalDed;
    var compName=U(c.name)||'COMPANY NAME';
    var addr=U(c.address)?_esc(U(c.address)).replace(/\n/g,',<br>'):'';
    var titleMonth=_shortMonth(data.month||'Sep')+' - '+(data.year||new Date().getFullYear());
    var logoHtml=c.logoData?'<img src="'+c.logoData+'" alt="'+_esc(compName)+'" class="c3-logo-img" />':(c.logoText?'<div class="c3-logo-text">'+_esc(c.logoText)+'</div>':'');
    var empId=U(e.id),empName=U(e.name),empDesg=U(e.designation),empLoc=RAW(e.location),empDoj=_doj(e.doj),empEsic=U(e.esic),empBank=U(e.bankName),empAc=U(e.acNo),empPan=U(e.pan),empUan=U(e.uan);
    if(empDoj==='--')empDoj='';
    var td2=fmtD2(att.totalDays,30),dp2=fmtD2(att.daysPaid,td2),lop2=fmtD2(att.lop,0);
    var maxR=Math.max(earn.length,dedItems.length,4),rows='';
    for(var i=0;i<maxR;i++){
      var er=earn[i],dr=dedItems[i];
      var erN=er&&er.name?_esc(er.name):'&nbsp;';
      var erEV=er?((er.salary!==undefined&&er.salary!=='')?parseFloat(er.salary)||0:(parseFloat(er.actual)||0)):null;
      var erMV=er?((er.actual!==undefined&&er.actual!=='')?parseFloat(er.actual)||0:erEV):null;
      var erAV=er?(parseFloat(er.arrears)||0):null;
      var erTV=er?(erEV+erAV):null;
      var drN=dr&&dr.name?_esc(dr.name):'&nbsp;';
      var drAV=(dr&&dr.amount!==undefined&&dr.amount!=='')?(parseFloat(dr.amount)||0):null;
      var drArV=dr?(parseFloat(dr.arrears)||0):null;
      var drTV=dr?((drAV||0)+drArV):null;
      rows+='<tr class="c3-fin-row"><td class="c3-td-name">'+erN+'</td><td class="c3-td-num">'+(erMV!==null?_fmt(erMV):'&nbsp;')+'</td><td class="c3-td-num">'+(erEV!==null?_fmt(erEV):'&nbsp;')+'</td><td class="c3-td-num">'+(erAV!==null?_fmt(erAV):'&nbsp;')+'</td><td class="c3-td-num c3-col-sep">'+(erTV!==null?_fmt(erTV):'&nbsp;')+'</td><td class="c3-td-name">'+drN+'</td><td class="c3-td-num">'+(drAV!==null?_fmt(drAV):'&nbsp;')+'</td><td class="c3-td-num">'+(drArV!==null?_fmt(drArV):'&nbsp;')+'</td><td class="c3-td-num">'+(drTV!==null?_fmt(drTV):'&nbsp;')+'</td></tr>';
    }
    var netWords=_n2w(Math.max(0,Math.round(net)))+' Only';
    return '<div class="slip-card-wrapper fmt-classic3"><div class="c3-outer">'+
      '<div class="c3-header"><div class="c3-header-center"><div class="c3-comp-name">'+_esc(compName)+'</div>'+(addr?'<div class="c3-comp-addr">'+addr+'</div>':'')+'<div class="c3-slip-subtitle">Pay slip for the month of '+_esc(titleMonth)+'</div></div>'+(logoHtml?'<div class="c3-header-logo">'+logoHtml+'</div>':'')+'</div>'+
      '<table class="c3-emp-table">'+
      '<tr><td class="c3-lbl">Employee Code</td><td class="c3-val">'+_esc(empId)+'</td><td class="c3-lbl">Employee Name</td><td class="c3-val">'+_esc(empName)+'</td><td class="c3-lbl">Designation</td><td class="c3-val">'+_esc(empDesg)+'</td></tr>'+
      '<tr><td class="c3-lbl">Located</td><td class="c3-val">'+_esc(empLoc)+'</td><td class="c3-lbl">Date of Joining</td><td class="c3-val">'+_esc(empDoj)+'</td><td class="c3-lbl">ESIC No</td><td class="c3-val">'+_esc(empEsic)+'</td></tr>'+
      '<tr><td class="c3-lbl">Bank Name</td><td class="c3-val">'+_esc(empBank)+'</td><td class="c3-lbl">Bank A/c No.</td><td class="c3-val">'+_esc(empAc)+'</td><td class="c3-lbl">PAN No</td><td class="c3-val">'+_esc(empPan)+'</td></tr>'+
      '<tr><td class="c3-lbl">UAN No</td><td class="c3-val">'+_esc(empUan)+'</td><td class="c3-lbl">&nbsp;</td><td class="c3-val">&nbsp;</td><td class="c3-lbl">&nbsp;</td><td class="c3-val">&nbsp;</td></tr>'+
      '</table>'+
      '<div class="c3-att-row"><span><strong>Month Day :</strong> '+td2+'</span><span><strong>Working Days :</strong> '+dp2+'</span><span><strong>On Duty/Tour :</strong> 0.00</span><span><strong>Holiday :</strong> 0.00</span><span><strong>Week off :</strong> 0.00</span><span><strong>Paid days :</strong> '+dp2+'</span></div>'+
      '<div class="c3-att-row"><span><strong>Absent Days :</strong> 0.00</span><span><strong>Paid Leave :</strong> 0.00</span><span><strong>Unpaid Leave :</strong> '+lop2+'</span><span><strong>Arrear Month :</strong> &nbsp;</span><span><strong>Arrear Days :</strong> 0.00</span></div>'+
      '<div class="c3-att-row"><span><strong>Late Days :</strong> 0.00</span><span><strong>OT Hours :</strong> 0.00</span><span><strong>W. OT Hours</strong> &nbsp; 0.00</span><span><strong>H. OT Hours</strong> &nbsp; 0.00</span><span><strong>Gate Pass Days :</strong> 0.00</span></div>'+
      '<table class="c3-fin-table"><colgroup><col style="width:23%"><col style="width:7.5%"><col style="width:7.5%"><col style="width:6.5%"><col style="width:7.5%"><col style="width:19%"><col style="width:8%"><col style="width:6.5%"><col style="width:7.5%"></colgroup><thead><tr><th class="c3-th-name">Salary Components</th><th class="c3-th-num">Monthly<br>Amount</th><th class="c3-th-num">Earning<br>Amount</th><th class="c3-th-num">Arrears<br>Amount</th><th class="c3-th-num c3-col-sep">Total</th><th class="c3-th-name">Deduction</th><th class="c3-th-num">Deduction<br>Amount</th><th class="c3-th-num">Arrears<br>Amount</th><th class="c3-th-num">Total</th></tr></thead>'+
      '<tbody>'+rows+'</tbody><tfoot><tr class="c3-tot-row"><td class="c3-tot-lbl">Total (Gross Salary)</td><td class="c3-td-num">'+fmtC2(totalMon)+'</td><td class="c3-td-num">'+fmtC2(totalEarn)+'</td><td class="c3-td-num">0.00</td><td class="c3-td-num c3-col-sep">'+fmtC2(totalEarn)+'</td><td class="c3-tot-lbl">Total</td><td class="c3-td-num">'+fmtC2(totalDed)+'</td><td class="c3-td-num">0.00</td><td class="c3-td-num">'+fmtC2(totalDed)+'</td></tr></tfoot></table>'+
      '<div class="c3-net-bar"><strong>Net Payable &nbsp;&nbsp;:&nbsp; &#8377; &nbsp;'+fmtC2(net)+' ( '+_esc(netWords)+' )</strong></div>'+
      '<div class="c3-footer-note">This is a system generated Pay Slip hence does not require any attestation.</div>'+
      '</div></div>';
  }

  window.__switchSlipFormat = function(fmt) {
    var wrap = document.getElementById('slipWrap');
    if (!wrap) return;
    wrap.innerHTML = _slipsData.map(function(d){
      var f = (fmt || 'corporate').toLowerCase();
      if (f === 'modern') return _renderMod(d);
      if (f === 'compact' || f === 'classic') return _renderCls(d);
      if (f === 'classic2' || f === 'classic-2' || f === 'classic_2' || f === 'classic_format' || f === 'classic-format') return _renderCls2(d);
      if (f === 'classic3' || f === 'classic-3' || f === 'classic_3' || f === 'ycpl' || f === 'vivo' || f === 'ycpl_vivo') return _renderCls3(d);
      return _renderCorp(d);
    }).join('\n');
  };

  window.__shareSlipWhatsApp = function() {
    if (!_slipsData || !_slipsData.length) return;
    var fNum = function(n){ return (parseFloat(n)||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}); };
    var first = _slipsData[0] || {};
    var emp = first.employee || {};
    var comp = first.company || {};
    var lines = [];
    if (_slipsData.length === 1) {
      var d = first;
      var earn = (d.earnings || []).reduce(function(s,r){ return s+(parseFloat(r.salary)||0); }, 0);
      var dedItems = (d.deductions && d.deductions.items) ? d.deductions.items : (Array.isArray(d.deductions) ? d.deductions : []);
      var ded = (d.deductions && typeof d.deductions.total === 'number') ? d.deductions.total : dedItems.reduce(function(s,r){ return s+(parseFloat(r.amount)||0); }, 0);
      var net = Math.max(0, earn - ded);
      var att = d.attendance || {};
      lines.push('*PAYSLIP SUMMARY - ' + (d.month || '') + ' ' + (d.year || '') + '*');
      if (comp.name) lines.push('*' + comp.name + '*');
      lines.push('');
      lines.push('*Employee:* ' + (emp.name || 'Employee') + (emp.id ? ' (' + emp.id + ')' : ''));
      if (emp.designation) lines.push('*Designation:* ' + emp.designation);
      lines.push('*Attendance:* ' + (att.daysPaid || '30') + '/' + (att.totalDays || '30') + ' Paid Days' + (parseFloat(att.lop) > 0 ? ' (LOP: ' + att.lop + ')' : ''));
      lines.push('');
      lines.push('*Earnings:*');
      (d.earnings || []).forEach(function(e){ lines.push('• ' + (e.name || 'Component') + ': Rs. ' + fNum(e.salary)); });
      lines.push('*Gross Earnings:* Rs. ' + fNum(earn));
      lines.push('');
      lines.push('*Deductions:*');
      if (dedItems.length) {
        dedItems.forEach(function(x){ lines.push('• ' + (x.name || 'Deduction') + ': Rs. ' + fNum(x.amount)); });
      } else {
        lines.push('• Nil');
      }
      lines.push('*Total Deductions:* Rs. ' + fNum(ded));
      lines.push('');
      lines.push('*Net Payable:* *Rs. ' + fNum(net) + '*');
      lines.push('_(In Words: Rupees ' + _n2w(Math.round(net)) + ' Only)_');
    } else {
      var last = _slipsData[_slipsData.length - 1] || {};
      var totalNet = 0;
      lines.push('*PAYSLIP SUMMARY (' + _slipsData.length + ' Months: ' + (first.month || '') + ' ' + (first.year || '') + ' to ' + (last.month || '') + ' ' + (last.year || '') + ')*');
      if (comp.name) lines.push('*' + comp.name + '*');
      lines.push('');
      lines.push('*Employee:* ' + (emp.name || 'Employee') + (emp.id ? ' (' + emp.id + ')' : ''));
      if (emp.designation) lines.push('*Designation:* ' + emp.designation);
      lines.push('');
      _slipsData.forEach(function(d){
        var eTot = (d.earnings || []).reduce(function(s,r){ return s+(parseFloat(r.salary)||0); }, 0);
        var dItems = (d.deductions && d.deductions.items) ? d.deductions.items : [];
        var dTot = (d.deductions && typeof d.deductions.total === 'number') ? d.deductions.total : dItems.reduce(function(s,r){ return s+(parseFloat(r.amount)||0); }, 0);
        var nPay = Math.max(0, eTot - dTot);
        totalNet += nPay;
        lines.push('• ' + (d.month || '') + ' ' + (d.year || '') + ': Gross Rs. ' + fNum(eTot) + ' | Ded Rs. ' + fNum(dTot) + ' | *Net Rs. ' + fNum(nPay) + '*');
      });
      lines.push('');
      lines.push('*Total Net Disbursed (' + _slipsData.length + ' Months):* *Rs. ' + fNum(totalNet) + '*');
    }
    var phone = String(emp.mobile || emp.phone || '').replace(/[^0-9]/g, '');
    var url = phone.length >= 10
      ? 'https://api.whatsapp.com/send?phone=91' + phone.slice(-10)
      : 'https://web.whatsapp.com/';
    var pdfName = (document.title || 'Payslip').replace(/[^a-zA-Z0-9_-]+/g, '_') + '.pdf';

    function _downloadAndOpenWa(blob, waWin) {
      var bUrl = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = bUrl;
      a.download = pdfName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function(){ URL.revokeObjectURL(bUrl); }, 30000);
      if (waWin) { waWin.location.href = url; } else { window.open(url, '_blank'); }
    }

    if (typeof html2pdf === 'undefined') {
      alert('PDF generation library is unavailable. Opening Print dialog to Save as PDF.');
      window.print();
      return;
    }

    var canFileShare = false;
    try {
      canFileShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function' && navigator.canShare({ files: [new File(['x'], 'slip.pdf', { type: 'application/pdf' })] });
    } catch (e) { canFileShare = false; }

    var preWin = !canFileShare ? window.open('', '_blank') : null;
    if (preWin) {
      preWin.document.write('<p style="font-family:sans-serif;padding:24px;">Generating Payslip PDF &amp; opening WhatsApp...</p>');
    }

    var wrap = document.getElementById('slipWrap');
    var sandbox = document.createElement('div');
    sandbox.style.cssText = 'position:absolute;left:-10000px;top:0;width:180mm;background:#fff;z-index:-1;';
    var pdfRoot = document.createElement('div');
    pdfRoot.className = 'ss-pdf-root';
    pdfRoot.innerHTML = '<div class="slip-multi-wrap">' + (wrap ? wrap.innerHTML : '') + '</div>';
    sandbox.appendChild(pdfRoot);
    document.body.appendChild(sandbox);

    html2pdf().set({
      margin: [14, 15, 14, 15],
      filename: pdfName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, letterRendering: true, scrollX: 0, scrollY: 0, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.c3-tot-row', '.c3-net-bar'] }
    }).from(pdfRoot).outputPdf('blob').then(function(blob) {
      sandbox.remove();
      if (canFileShare) {
        var file = new File([blob], pdfName, { type: 'application/pdf' });
        return navigator.share({ files: [file] }).catch(function(err) {
          if (err && err.name === 'AbortError') return;
          _downloadAndOpenWa(blob, null);
        });
      }
      _downloadAndOpenWa(blob, preWin);
    }).catch(function() {
      sandbox.remove();
      if (preWin && !preWin.closed) { preWin.close(); }
      alert('Could not generate Payslip PDF. Opening Print dialog instead.');
      window.print();
    });
  };
})();
</script>

</body>
</html>`;
  }

  function generate(data, format) {
    return generateMulti([data], format || data.format || 'corporate');
  }

  /**
   * Build formatted plain-text / WhatsApp markdown summary for single or multi-month salary slips.
   */
  function buildWhatsAppText(dataOrList) {
    const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
    if (!list.length) return '';

    const fmtInr = (n) => (parseFloat(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rawFirst = list[0] || {};
    const first = _extractSlipData(rawFirst);
    const firstMonth = rawFirst.month || 'April';
    const firstYear = rawFirst.year || new Date().getFullYear();
    const lines = [];

    if (list.length === 1) {
      const att = rawFirst.attendance || {};
      const paidDays = att.daysPaid ?? '30';
      const totalDays = att.totalDays ?? '30';
      const lop = parseFloat(att.lop) || 0;
      const net = Math.max(0, first.netPay);

      lines.push(`*PAYSLIP SUMMARY – ${firstMonth} ${firstYear}*`);
      if (first.rawCompName && first.rawCompName !== 'COMPANY NAME') lines.push(`*${first.rawCompName}*`);
      lines.push('');
      lines.push(`*Employee:* ${first.rawEmpName}${first.empId && first.empId !== '--' ? ` (${first.empId})` : ''}`);
      if (first.rawEmpDesignation && first.rawEmpDesignation !== '--') lines.push(`*Designation:* ${first.rawEmpDesignation}`);
      lines.push(`*Attendance:* ${paidDays}/${totalDays} Paid Days${lop > 0 ? ` (LOP: ${att.lop})` : ''}`);
      lines.push('');
      lines.push('*Earnings:*');
      first.earnings.forEach(e => lines.push(`• ${e.name}: ₹${fmtInr(e.salary)}`));
      lines.push(`*Gross Earnings:* ₹${fmtInr(first.totalEarn)}`);
      lines.push('');
      lines.push('*Deductions:*');
      if (first.dedItems.length) {
        first.dedItems.forEach(d => lines.push(`• ${d.name}: ₹${fmtInr(d.amount)}`));
      } else {
        lines.push('• Nil');
      }
      lines.push(`*Total Deductions:* ₹${fmtInr(first.totalDed)}`);
      lines.push('');
      lines.push(`*Net Payable:* *₹${fmtInr(net)}*`);
      lines.push(`_(In Words: Rupees ${_numToWords(Math.round(net))} Only)_`);
    } else {
      const rawLast = list[list.length - 1] || {};
      const lastMonth = rawLast.month || '';
      const lastYear = rawLast.year || '';
      let totalNet = 0;
      lines.push(`*PAYSLIP SUMMARY (${list.length} Months: ${firstMonth} ${firstYear} – ${lastMonth} ${lastYear})*`);
      if (first.rawCompName && first.rawCompName !== 'COMPANY NAME') lines.push(`*${first.rawCompName}*`);
      lines.push('');
      lines.push(`*Employee:* ${first.rawEmpName}${first.empId && first.empId !== '--' ? ` (${first.empId})` : ''}`);
      if (first.rawEmpDesignation && first.rawEmpDesignation !== '--') lines.push(`*Designation:* ${first.rawEmpDesignation}`);
      lines.push('');
      list.forEach(item => {
        const s = _extractSlipData(item);
        const itemNet = Math.max(0, s.netPay);
        totalNet += itemNet;
        lines.push(`• ${item.month || ''} ${item.year || ''}: Gross ₹${fmtInr(s.totalEarn)} | Ded ₹${fmtInr(s.totalDed)} | *Net ₹${fmtInr(itemNet)}*`);
      });
      lines.push('');
      lines.push(`*Total Net Disbursed (${list.length} Months):* *₹${fmtInr(totalNet)}*`);
    }

    return lines.join('\n');
  }

  /**
   * Build WhatsApp share URL (`https://api.whatsapp.com/send?...`) for a single or multi-month payslip.
   */
  function buildWhatsAppUrl(dataOrList, mobile) {
    const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
    const first = list[0] || {};
    const text = buildWhatsAppText(list);
    const digits = String(mobile || first.employee?.mobile || first.employee?.phone || '').replace(/[^0-9]/g, '');
    const encoded = encodeURIComponent(text);
    return digits.length >= 10
      ? `https://api.whatsapp.com/send?phone=91${digits.slice(-10)}&text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;
  }

  function buildPdfFilename(dataOrList) {
    const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
    if (!list.length) return 'Payslip.pdf';
    const first = list[0] || {};
    const last = list[list.length - 1] || {};
    const clean = (s, fb) => (String(s || fb || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || fb);
    const comp = clean(first.company?.name, 'Company');
    const emp = clean(first.employee?.name, 'Employee');
    if (list.length === 1) {
      return `${comp}_${emp}_${clean(first.month, 'Month')}_${clean(first.year, 'Year')}_Payslip.pdf`;
    }
    return `${comp}_${emp}_${clean(first.month, 'Start')}_to_${clean(last.month, 'End')}_${clean(first.year, 'Year')}_Payslips.pdf`;
  }

  /**
   * Build self-contained HTML + scoped CSS for generating clean A4 PDFs via html2pdf.js
   * without leaking resets or body styles into the host document.
   */
  function buildScopedPdfHtml(dataOrList, format) {
    const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
    if (!list.length) return '';
    const resolvedFormat = (format || list[0]?.format || 'corporate').toLowerCase();
    const scopedCss = _CSS_GLOBAL
      .replace(/@import\s+url\([^)]+\);?/gi, '')
      .replace(/\*\s*,\s*\*::before\s*,\s*\*::after/g, '.ss-pdf-root, .ss-pdf-root *, .ss-pdf-root *::before, .ss-pdf-root *::after')
      .replace(/\bbody\s*\{/g, '.ss-pdf-root {');
    const slipsHtml = list.map(d => renderSingleSlipPage(d, resolvedFormat)).join('\n');
    return `<style>${scopedCss}</style><div class="ss-pdf-root"><div class="slip-multi-wrap">${slipsHtml}</div></div>`;
  }

  /* ─────────────────────── PUBLIC API ────────────────────────────────────── */

  const engine = {
    generate,
    generateMulti,
    renderSingleSlipPage,
    buildWhatsAppText,
    buildWhatsAppUrl,
    buildPdfFilename,
    buildScopedPdfHtml
  };

  if (typeof window !== 'undefined') {
    window.SalarySlipEngine = engine;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }

  return engine;
})();
