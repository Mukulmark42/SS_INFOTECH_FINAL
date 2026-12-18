const fs = require('fs');
const puppeteer = require('puppeteer');
const SalarySlipEngine = require('../../js/salary-slip-engine.js');

let _browserPromise = null;

function _resolveBrowserExecutable() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ]
    : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  return candidates.find(p => fs.existsSync(p)) || null;
}

async function _getBrowser() {
  if (_browserPromise) {
    try {
      const existing = await _browserPromise;
      if (existing && existing.connected) return existing;
    } catch {
      _browserPromise = null;
    }
  }

  const launchOpts = {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--font-render-hinting=none',
    ],
  };

  const execPath = _resolveBrowserExecutable();
  if (execPath) {
    launchOpts.executablePath = execPath;
  }

  _browserPromise = puppeteer.launch(launchOpts);
  return _browserPromise;
}

/**
 * Render single or multi-month salary slips to an A4 portrait PDF Buffer using @media print CSS.
 */
async function renderPayslipPdf(dataList, format) {
  const list = Array.isArray(dataList) ? dataList : [dataList];
  const html = SalarySlipEngine.generateMulti(list, format);
  const filename = SalarySlipEngine.buildPdfFilename(list);

  const browser = await _getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: 'load', timeout: 25000 });
    await page.emulateMediaType('print');
    const pdfUint8 = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });
    return {
      buffer: Buffer.from(pdfUint8),
      filename,
    };
  } finally {
    await page.close().catch(() => {});
  }
}

async function closeBrowser() {
  if (_browserPromise) {
    try {
      const b = await _browserPromise;
      await b.close();
    } catch {
      // ignore close errors
    } finally {
      _browserPromise = null;
    }
  }
}

module.exports = {
  renderPayslipPdf,
  closeBrowser,
};
