/**
 * Test Suite: Telegram Bot Salary Slip Flow, Math & Cloud Sync Helpers
 */
const assert = require('assert');
const SalarySlipEngine = require('../../js/salary-slip-engine.js');
const { parseAllowedIds } = require('../src/config');
const {
  calcAutoBreakdownFromNet,
  parsePeriodInput,
  buildSlipBundle,
} = require('../src/salary-math');

console.log('═══════════════════════════════════════════════════════════');
console.log('  TEST SUITE: TELEGRAM BOT SALARY SLIP MODULE              ');
console.log('═══════════════════════════════════════════════════════════\n');

// 1. Whitelist parser
assert.deepStrictEqual(parseAllowedIds('12345, 67890, invalid, -1'), [12345, 67890], 'Parses positive numeric Telegram IDs');
console.log('✓ Telegram ID whitelist parser verified');

// 2. Salary auto breakdown without UAN/ESIC vs with both UAN & ESIC
const noStat = calcAutoBreakdownFromNet(30000, { cityType: 'metro', uan: '', esicNo: '' });
assert.strictEqual(noStat.gross, 30000, 'Without UAN/ESIC gross equals desired net');
assert.strictEqual(noStat.pf, 0, 'PF is 0 without UAN');
assert.strictEqual(noStat.esic, 0, 'ESIC is 0 without ESIC');

const withBoth = calcAutoBreakdownFromNet(11622, {
  cityType: 'metro',
  uan: '100999888777',
  esicNo: '3100112233',
});
assert.strictEqual(withBoth.net, 11622, 'Exact Net Pay matches desired net with PF & ESIC');
assert.ok(withBoth.pf > 0 && withBoth.esic > 0, 'Calculates both PF and ESIC when UAN & ESIC entered');
console.log('✓ Salary auto-breakdown (Basic, HRA, Special, PF, ESIC) verified');

// 3. Period input parser
const singlePeriod = parsePeriodInput('Sep 2026');
assert.deepStrictEqual(singlePeriod, { months: ['September'], year: 2026 }, 'Parses single short month + year');

const rangePeriod = parsePeriodInput('Apr-Jun 2026');
assert.deepStrictEqual(rangePeriod, { months: ['April', 'May', 'June'], year: 2026 }, 'Parses month ranges cleanly');
console.log('✓ Natural month & range parser verified');

// 4. End-to-end bundle -> SalarySlipEngine multi-format HTML generation
const { dataList, dbRecords } = buildSlipBundle({
  company: { id: 'comp-1', name: 'SS INFOTECH SERVICES', address: 'Kolkata' },
  format: 'classic3',
  months: ['September', 'October'],
  year: 2026,
  lop: 0,
  cityType: 'metro',
  desiredNet: 25000,
  employee: {
    id: 'EMP101',
    name: 'Anil Sharma',
    designation: 'Manager',
    uan: '100123456789',
    esic: '3100123456',
    pan: 'ABCDE1234F',
  },
});

assert.strictEqual(dataList.length, 2, 'Generates 2 month payloads');
assert.strictEqual(dbRecords.length, 2, 'Generates 2 Supabase slip records');
const html = SalarySlipEngine.generateMulti(dataList, 'classic3');
assert.ok(html.includes('fmt-classic3'), 'Renders YCPL / VIVO payslip HTML');
assert.ok(html.includes('ANIL SHARMA'), 'Embeds employee name');
assert.ok(html.includes('100123456789'), 'Embeds UAN');
assert.ok(html.includes('3100123456'), 'Embeds ESIC');
const pdfFilename = SalarySlipEngine.buildPdfFilename(dataList);
assert.strictEqual(pdfFilename, 'SS_INFOTECH_SERVICES_ANIL_SHARMA_September_to_October_2026_Payslips.pdf');
console.log('✓ End-to-end bundle -> SalarySlipEngine HTML & PDF filename verified');

// 5. Optional employee detail parser, sequential fields & Supabase customer/logo sync helpers
const { OPTIONAL_EMP_FIELDS, _parseOptionalEmployeeDetails, createBot } = require('../src/bot');
const { extractSlipCustomers, _hydrateLogos, _compactSlipRecordsForCloud } = require('../src/supabase-store');

assert.strictEqual(OPTIONAL_EMP_FIELDS.length, 11, 'Defines 11 sequential optional employee fields');
assert.deepStrictEqual(
  OPTIONAL_EMP_FIELDS.map(f => f.key),
  ['id', 'designation', 'location', 'division', 'doj', 'uan', 'esic', 'pan', 'bankName', 'acNo', 'ifsc'],
  'Prompts optional employee fields one by one in expected order'
);

const parsedDetails = _parseOptionalEmployeeDetails('Manager, UAN: 100123456789, ESIC: 3100123456, ABCDE1234F');
assert.strictEqual(parsedDetails.designation, 'MANAGER');
assert.strictEqual(parsedDetails.uan, '100123456789');
assert.strictEqual(parsedDetails.esic, '3100123456');
assert.strictEqual(parsedDetails.pan, 'ABCDE1234F');

const mockPayload = {
  ssinfotech_slip_companies: [{ id: 'c1', name: 'SS INFOTECH', logoData: 'data:image/png;base64,AAA' }],
  ssinfotech_slip_records: [{
    id: 'r1',
    companyId: 'c1',
    companyName: 'SS INFOTECH',
    empName: 'Anil Sharma',
    month: 'September',
    year: '2026',
    netPay: 25000,
    companyLogo: 'data:image/png;base64,AAA',
  }],
};
_compactSlipRecordsForCloud(mockPayload);
assert.strictEqual(mockPayload.ssinfotech_slip_records[0].companyLogo, undefined, 'Compaction removes duplicate logo');
_hydrateLogos(mockPayload);
assert.strictEqual(mockPayload.ssinfotech_slip_records[0].companyLogo, 'data:image/png;base64,AAA', 'Hydration restores company logo');
const grouped = extractSlipCustomers(mockPayload.ssinfotech_slip_records, mockPayload.ssinfotech_slip_companies);
assert.strictEqual(grouped.length, 1);
assert.strictEqual(grouped[0].empName, 'Anil Sharma');

const botInstance = createBot({ token: '123456:TEST_TOKEN' });
assert.ok(botInstance && typeof botInstance.handleUpdate === 'function', 'createBot returns valid grammY Bot instance');
console.log('✓ Optional detail parser, cloud logo compaction/hydration & Bot instantiation verified');

console.log('\n=========================================');
console.log('ALL TELEGRAM BOT SMOKE TESTS PASSED!');
console.log('=========================================\n');
