/**
 * Test Suite: Salary Slip WhatsApp Share Feature
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SalarySlipEngine = require('../js/salary-slip-engine.js');

console.log('═══════════════════════════════════════════════════════════');
console.log('  TEST SUITE: SALARY SLIP WHATSAPP SHARE                   ');
console.log('═══════════════════════════════════════════════════════════\n');

const sampleSlip = {
  company: {
    name: 'SS INFOTECH SERVICES',
    address: 'Kolkata'
  },
  month: 'September',
  year: '2026',
  employee: {
    id: 'EMP101',
    name: 'ANIL SHARMA',
    designation: 'Senior Executive',
    mobile: '9876543210'
  },
  attendance: {
    totalDays: '30',
    daysPaid: '28',
    lop: '2'
  },
  earnings: [
    { name: 'Basic', actual: 10000, salary: 9333 },
    { name: 'HRA', actual: 5000, salary: 4667 }
  ],
  deductions: {
    items: [
      { name: 'PF', amount: 1120 },
      { name: 'ESIC', amount: 105 }
    ],
    total: 1225
  }
};

// 1. Single-month WhatsApp text generation
const singleText = SalarySlipEngine.buildWhatsAppText(sampleSlip);
assert.ok(singleText.includes('PAYSLIP SUMMARY – September 2026'), 'Includes period header');
assert.ok(singleText.includes('SS INFOTECH SERVICES'), 'Includes company name');
assert.ok(singleText.includes('ANIL SHARMA (EMP101)'), 'Includes employee name and ID');
assert.ok(singleText.includes('28/30 Paid Days (LOP: 2)'), 'Includes attendance details');
assert.ok(singleText.includes('Gross Earnings:* ₹14,000.00'), 'Includes formatted gross earnings');
assert.ok(singleText.includes('Total Deductions:* ₹1,225.00'), 'Includes formatted total deductions');
assert.ok(singleText.includes('Net Payable:* *₹12,775.00*'), 'Includes net payable');
assert.ok(singleText.includes('Twelve Thousand Seven Hundred Seventy-Five Only'), 'Includes net payable in words');
console.log('✓ Single-month WhatsApp summary formatting verified');

// 2. Multi-month WhatsApp text generation
const secondSlip = {
  ...sampleSlip,
  month: 'October',
  year: '2026',
  attendance: { totalDays: '31', daysPaid: '31', lop: '0' },
  earnings: [{ name: 'Basic', salary: 10000 }, { name: 'HRA', salary: 5000 }],
  deductions: { items: [{ name: 'PF', amount: 1200 }], total: 1200 }
};
const multiText = SalarySlipEngine.buildWhatsAppText([sampleSlip, secondSlip]);
assert.ok(multiText.includes('2 Months: September 2026 – October 2026'), 'Includes multi-month range');
assert.ok(multiText.includes('September 2026: Gross ₹14,000.00'), 'Includes September line item');
assert.ok(multiText.includes('October 2026: Gross ₹15,000.00'), 'Includes October line item');
assert.ok(multiText.includes('Total Net Disbursed (2 Months):* *₹26,575.00*'), 'Includes combined net disbursed');
console.log('✓ Multi-month WhatsApp summary formatting verified');

// 3. WhatsApp URL generation with & without phone number
const urlWithPhone = SalarySlipEngine.buildWhatsAppUrl(sampleSlip);
assert.ok(urlWithPhone.startsWith('https://api.whatsapp.com/send?phone=919876543210&text='), 'Targets employee 10-digit WhatsApp phone');

const noPhoneSlip = { ...sampleSlip, employee: { ...sampleSlip.employee, mobile: '' } };
const urlNoPhone = SalarySlipEngine.buildWhatsAppUrl(noPhoneSlip);
assert.ok(urlNoPhone.startsWith('https://api.whatsapp.com/send?text='), 'Falls back to contact chooser when phone is absent');
console.log('✓ WhatsApp URL builder handles phone targeting and contact-picker fallback');

// 4. PDF filename & scoped PDF markup builders
const singlePdfName = SalarySlipEngine.buildPdfFilename(sampleSlip);
assert.strictEqual(singlePdfName, 'SS_INFOTECH_SERVICES_ANIL_SHARMA_September_2026_Payslip.pdf', 'Single PDF filename clean');
const multiPdfName = SalarySlipEngine.buildPdfFilename([sampleSlip, secondSlip]);
assert.strictEqual(multiPdfName, 'SS_INFOTECH_SERVICES_ANIL_SHARMA_September_to_October_2026_Payslips.pdf', 'Multi PDF filename clean');

const scopedPdfHtml = SalarySlipEngine.buildScopedPdfHtml([sampleSlip, secondSlip], 'classic3');
assert.ok(scopedPdfHtml.includes('class="ss-pdf-root"'), 'Wraps PDF markup in .ss-pdf-root');
assert.strictEqual(/^\s*body\s*\{/m.test(scopedPdfHtml), false, 'Does not leak bare body { selector into host DOM');
assert.strictEqual(scopedPdfHtml.includes('@import url'), false, 'Strips external font @import so html2canvas works offline');
assert.ok(scopedPdfHtml.includes('fmt-classic3'), 'Renders requested payslip format inside PDF root');

// Ensure .ss-pdf-root rules sit outside @media print so html2pdf captures them uncropped
const mediaPrintIdx = scopedPdfHtml.indexOf('@media print');
const pdfRootRuleIdx = scopedPdfHtml.indexOf('/* ── DIRECT PDF EXPORT');
assert.ok(pdfRootRuleIdx > mediaPrintIdx && mediaPrintIdx > -1, '.ss-pdf-root export block must be placed outside @media print');
assert.ok(scopedPdfHtml.includes('width: 180mm !important'), 'PDF root caps width to 180mm inside [14,15,14,15]mm A4 margins to prevent side cropping');
assert.ok(scopedPdfHtml.includes('max-width: 178mm !important'), 'Inner slip boxes fit safely within 180mm PDF canvas');
assert.ok(scopedPdfHtml.includes('padding: 4mm 5mm !important'), 'Classic Format retains balanced extra PDF padding');
assert.ok(scopedPdfHtml.includes('padding: 6mm 4mm 8mm 4mm !important'), 'Print stylesheet applies balanced A4 margins to Hullect/Modern/Compact');
console.log('✓ PDF filename & uncropped 180mm .ss-pdf-root / print A4 margins verified');

// 5. Standalone printable HTML toolbar includes WhatsApp PDF generation & share (PDF only)
const html = SalarySlipEngine.generate(sampleSlip, 'classic2');
assert.ok(html.includes('html2pdf.bundle.min.js'), 'Standalone preview loads html2pdf for real PDF generation');
assert.ok(html.includes('class="btn-whatsapp"'), 'Standalone preview toolbar includes .btn-whatsapp styling & button');
assert.ok(html.includes('WhatsApp PDF'), 'Standalone preview labels WhatsApp PDF action clearly');
assert.ok(html.includes('window.__shareSlipWhatsApp()'), 'Standalone preview toolbar triggers window.__shareSlipWhatsApp()');
assert.ok(html.includes('margin: [14, 15, 14, 15]'), 'Standalone preview uses explicit A4 margins [14, 15, 14, 15]');
assert.ok(html.includes("outputPdf('blob')"), 'Standalone preview generates actual PDF blob');
assert.ok(html.includes('navigator.share({ files: [file] })'), 'Standalone preview shares ONLY the PDF file via Web Share API');
assert.ok(html.includes('https://web.whatsapp.com/'), 'Standalone preview opens WhatsApp Web cleanly without text summary');
assert.ok(html.includes('9876543210'), 'Serialized preview data retains employee mobile when provided');
console.log('✓ Standalone payslip preview window generates uncropped PDF & shares PDF only');

// 6. UI & app.js PDF WhatsApp pipeline verification
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
assert.ok(indexHtml.includes('App.shareSlipWhatsApp()'), 'Tab 6 Payslip Summary includes WhatsApp PDF share button');

const appJs = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
assert.ok(appJs.includes('async function _sharePayslipPdfViaWhatsApp('), 'app.js implements _sharePayslipPdfViaWhatsApp');
assert.ok(appJs.includes('margin: [14, 15, 14, 15]'), 'app.js uses explicit A4 margins [14, 15, 14, 15] to prevent side cropping');
assert.ok(appJs.includes('navigator.share({ files: [pdfFile] })'), 'app.js shares ONLY pdfFile via navigator.share without text summary');
assert.ok(appJs.includes('https://web.whatsapp.com/'), 'app.js opens WhatsApp Web cleanly without pre-filled text breakdown');
assert.ok(appJs.includes('buildScopedPdfHtml('), 'app.js uses scoped A4 PDF markup from SalarySlipEngine');
assert.ok(appJs.includes("outputPdf('blob')"), 'app.js generates real PDF blob via html2pdf');
assert.ok(appJs.includes('navigator.canShare('), 'app.js attempts direct PDF file share when supported');
assert.ok(appJs.includes('_triggerBlobDownload(pdfBlob, filename)'), 'app.js auto-downloads generated PDF before opening WhatsApp fallback');
assert.ok(appJs.includes('function shareSlipWhatsApp('), 'app.js defines shareSlipWhatsApp');
assert.ok(appJs.includes('function shareCustomerSlipsWhatsApp('), 'app.js defines shareCustomerSlipsWhatsApp');
assert.ok(appJs.includes("App.shareSlipWhatsApp('${s.id}')"), 'Saved monthly slip subrows include WhatsApp share button');
assert.ok(appJs.includes("App.shareCustomerSlipsWhatsApp('${encodedKey}')"), 'Customer cards include WhatsApp share button');
console.log('✓ App PDF-only WhatsApp pipeline & UI controls verified across all views');

console.log('\n=========================================');
console.log('ALL PAYSLIP WHATSAPP SHARE TESTS PASSED!');
console.log('=========================================\n');
