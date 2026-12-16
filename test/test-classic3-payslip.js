/**
 * Test Suite: Classic Format 3 (Yingjia Grid Ledger) Payslip Generator
 */

const assert = require('assert');
const SalarySlipEngine = require('../js/salary-slip-engine.js');

console.log('═══════════════════════════════════════════════════════════');
console.log('  TEST SUITE: CLASSIC FORMAT 3 (GRID LEDGER) PAYSLIP       ');
console.log('═══════════════════════════════════════════════════════════\n');

const sampleData = {
  company: {
    id: 'comp_yingjia',
    name: 'YINGJIA COMMUNICATION PVT. LTD.',
    address: '16TH FLOOR, 1602, MERLIN INFINITE, SECTOR-V,\nSALT LAKE, KOLKATA - 700091, WESTBENGAL, INDIA',
    phone: '',
    email: '',
    logoData: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
  },
  month: 'September',
  year: '2022',
  employee: {
    id: 'vcd4660',
    name: 'MR. CHAYANDIP CHAKRABORTY',
    location: 'North 24 Pgs',
    division: 'BRAND MANAGEMENT',
    designation: 'VISUAL MERCHANDISER',
    doj: '2017-03-08',
    pfNo: 'WBCAL1065190/WBCAL10651900000014991',
    uan: '101070045323',
    esic: '4115892638',
    pan: 'AVCPC3842R',
    bankName: 'HDFC BANK',
    acNo: '50100327574734',
    gender: 'Male'
  },
  attendance: {
    totalDays: '30.00',
    daysPaid: '30.00',
    lop: '0.00'
  },
  earnings: [
    { name: 'Basic Salary', actual: 6500, salary: 6500 },
    { name: 'House Rent Allowance', actual: 3250, salary: 3250 },
    { name: 'City Compensatory Allowance', actual: 650, salary: 650 },
    { name: 'Conveyance Allowance', actual: 650, salary: 650 },
    { name: 'Fooding Allowance', actual: 910, salary: 910 },
    { name: 'Medical Allowance', actual: 390, salary: 390 },
    { name: 'Other Allowance', actual: 650, salary: 650 }
  ],
  deductions: {
    items: [
      { name: 'LWF Amount', amount: 0 },
      { name: 'Professional tax', amount: 110 },
      { name: 'Employee PF', amount: 1170 },
      { name: 'Employee ESIC', amount: 98 }
    ],
    total: 1378
  },
  format: 'classic3'
};

// 1. Single slip generation & container class
const singleHtml = SalarySlipEngine.renderSingleSlipPage(sampleData, 'classic3');
assert.ok(singleHtml.includes('fmt-classic3'), 'Should contain fmt-classic3 class');
assert.ok(singleHtml.includes('c3-outer'), 'Should contain c3-outer bordered wrapper');
console.log('✓ renderSingleSlipPage generates fmt-classic3 container');

// 2. Header & Month subtitle
assert.ok(singleHtml.includes('YINGJIA COMMUNICATION PVT. LTD.'), 'Contains uppercase company name');
assert.ok(singleHtml.includes('SALT LAKE, KOLKATA - 700091, WESTBENGAL, INDIA'), 'Contains company address');
assert.ok(singleHtml.includes('Pay slip for the month of Sep - 2022'), 'Contains exact month subtitle format');
console.log('✓ Header & Pay slip month subtitle formatted accurately');

// 3. Employee grid retains allowed fields
assert.ok(singleHtml.includes('Employee Code') && singleHtml.includes('VCD4660'), 'Contains Employee Code');
assert.ok(singleHtml.includes('Employee Name') && singleHtml.includes('MR. CHAYANDIP CHAKRABORTY'), 'Contains Employee Name');
assert.ok(singleHtml.includes('Designation') && singleHtml.includes('VISUAL MERCHANDISER'), 'Contains Designation');
assert.ok(singleHtml.includes('Located') && singleHtml.includes('North 24 Pgs'), 'Contains Located');
assert.ok(singleHtml.includes('Date of Joining') && singleHtml.includes('08-Mar-2017'), 'Contains Date of Joining');
assert.ok(singleHtml.includes('ESIC No') && singleHtml.includes('4115892638'), 'Contains ESIC No');
assert.ok(singleHtml.includes('Bank Name') && singleHtml.includes('HDFC BANK'), 'Contains Bank Name');
assert.ok(singleHtml.includes('Bank A/c No.') && singleHtml.includes('50100327574734'), 'Contains Bank A/c No.');
assert.ok(singleHtml.includes('PAN No') && singleHtml.includes('AVCPC3842R'), 'Contains PAN No');
assert.ok(singleHtml.includes('UAN No') && singleHtml.includes('101070045323'), 'Contains UAN No');
console.log('✓ Employee grid retains all required fields cleanly');

// 4. User-requested removals strictly enforced
const forbiddenLabels = [
  'Leave Status',
  'Grade',
  'Father Name',
  'Department',
  'Distrubutor',
  'Distributor',
  'Branch',
  'outlet name',
  'PF A/c No.',
  'BRAND MANAGEMENT',
  'WBCAL1065190'
];
forbiddenLabels.forEach(lbl => {
  assert.strictEqual(singleHtml.includes(lbl), false, `Must NOT contain removed field/label: ${lbl}`);
});
console.log('✓ Leave Status, Grade, Father Name, Department, Distrubutor, Branch, outlet name, and PF A/c No. all removed');

// 5. Attendance strip (3 lines)
assert.ok(singleHtml.includes('Month Day :') && singleHtml.includes('30.00'), 'Contains Month Day');
assert.ok(singleHtml.includes('Working Days :'), 'Contains Working Days');
assert.ok(singleHtml.includes('Paid days :'), 'Contains Paid days');
assert.ok(singleHtml.includes('Unpaid Leave :'), 'Contains Unpaid Leave');
assert.ok(singleHtml.includes('Gate Pass Days :'), 'Contains Gate Pass Days');
console.log('✓ 3-line attendance strip formatted cleanly');

// 6. 9-column financial table, totals, and Net Payable in words
assert.ok(singleHtml.includes('Salary Components'), 'Contains Salary Components column');
assert.ok(singleHtml.includes('Monthly<br>Amount'), 'Contains Monthly Amount column');
assert.ok(singleHtml.includes('Earning<br>Amount'), 'Contains Earning Amount column');
assert.ok(singleHtml.includes('Arrears<br>Amount'), 'Contains Arrears Amount column');
assert.ok(singleHtml.includes('Deduction Amount') || singleHtml.includes('Deduction<br>Amount'), 'Contains Deduction Amount column');
assert.ok(singleHtml.includes('Total (Gross Salary)'), 'Contains Total (Gross Salary) footer label');
assert.ok(singleHtml.includes('13,000.00'), 'Contains formatted Gross Salary total 13,000.00');
assert.ok(singleHtml.includes('1,378.00'), 'Contains formatted Deduction total 1,378.00');
assert.ok(singleHtml.includes('11,622.00'), 'Contains formatted Net Payable 11,622.00');
assert.ok(singleHtml.includes('Eleven Thousand Six Hundred Twenty-Two Only') || singleHtml.includes('Eleven Thousand Six Hundred Twenty Two Only'), 'Contains Net Payable in words');
assert.ok(singleHtml.includes('This is a system generated Pay Slip hence does not require any attestation.'), 'Contains attestation note');
console.log('✓ 9-column financial table, totals, Net Payable in words & attestation note verified');

// 7. Standalone HTML & client switcher
const fullHtml = SalarySlipEngine.generate(sampleData, 'classic3');
assert.ok(fullHtml.includes('YCPL / VIVO'), 'Format switcher includes YCPL / VIVO');
assert.ok(fullHtml.includes('_renderCls3'), 'Embedded switcher includes _renderCls3');
console.log('✓ Standalone printable HTML & interactive format switcher support YCPL / VIVO');

// 8. Refined A4 page margins & fixed-layout columns
assert.ok(fullHtml.includes('padding: 18mm 14mm 20mm 14mm'), 'Screen preview has A4 page margins (18mm top, 14mm side, 20mm bottom)');
assert.ok(fullHtml.includes('max-width: 210mm'), 'Screen preview matches A4 sheet width (210mm)');
assert.ok(fullHtml.includes('padding: 8mm 4mm 10mm 4mm !important'), 'Print mode adds balanced extra margins inside @page bounds');
assert.ok(fullHtml.includes('max-width: 174mm !important'), 'Print mode caps .c3-outer within safe A4 printable width (174mm)');
assert.ok(singleHtml.includes('<colgroup>'), '9-column financial ledger declares explicit colgroup widths');
assert.ok(fullHtml.includes('table-layout: fixed'), 'Tables use fixed layout for predictable column widths');
console.log('✓ Refined YCPL / VIVO A4 page margins & fixed-width table layout verified');

console.log('\n=========================================');
console.log('ALL CLASSIC FORMAT 3 PAYSLIP TESTS PASSED!');
console.log('=========================================\n');
