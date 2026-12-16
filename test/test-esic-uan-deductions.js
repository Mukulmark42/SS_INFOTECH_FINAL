/**
 * Test Suite: Salary Slip ESIC & UAN (PF) Deduction Auto-Calculation
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

class MockEl {
  constructor(tag = 'div', id = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.value = '';
    this.textContent = '';
    this._innerHTML = '';
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.className = '';
    this.parent = null;
    this.classList = {
      classes: new Set(),
      add: (c) => this.classList.classes.add(c),
      remove: (c) => this.classList.classes.delete(c),
      toggle: (c, f) => {
        if (f !== undefined) f ? this.classList.classes.add(c) : this.classList.classes.delete(c);
      },
      contains: (c) => this.classList.classes.has(c)
    };
  }
  setAttribute() {}
  getAttribute() { return ''; }
  scrollIntoView() {}
  addEventListener() {}
  remove() {
    if (this.parent) {
      this.parent.children = this.parent.children.filter(c => c !== this);
    }
  }
  appendChild(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  prepend(child) {
    child.parent = this;
    this.children.unshift(child);
    return child;
  }
  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(html) {
    this._innerHTML = String(html || '');
    if (this.id === 'ss-deductions-list') {
      this.children = [];
      const rowRegex = /<div class="ss-ded-row"(?:\s+data-type="([^"]+)")?>([\s\S]*?)<\/div>/g;
      let m;
      while ((m = rowRegex.exec(this._innerHTML)) !== null) {
        const row = new MockEl('div');
        row.className = 'ss-ded-row';
        if (m[1]) row.dataset.type = m[1];
        const inpRegex = /<input[^>]*value="([^"]*)"[^>]*>/g;
        let im;
        let idx = 0;
        while ((im = inpRegex.exec(m[2])) !== null) {
          const inp = new MockEl('input');
          inp.value = im[1];
          if (idx === 1) inp.className = 'ss-deduction-amt';
          row.appendChild(inp);
          idx++;
        }
        this.appendChild(row);
      }
    } else if (this.id === 'ss-earnings-list') {
      this.children = [];
      const rowRegex = /<div class="ss-earn-row"(?:\s+data-type="([^"]+)")?>([\s\S]*?)<\/div>/g;
      let m;
      while ((m = rowRegex.exec(this._innerHTML)) !== null) {
        const row = new MockEl('div');
        row.className = 'ss-earn-row';
        if (m[1]) row.dataset.type = m[1];
        const inpRegex = /<input[^>]*value="([^"]*)"[^>]*>/g;
        let im;
        let idx = 0;
        while ((im = inpRegex.exec(m[2])) !== null) {
          const inp = new MockEl('input');
          inp.value = im[1];
          if (idx === 1) inp.className = 'ss-earning-actual';
          if (idx === 2) inp.className = 'ss-earning-salary';
          row.appendChild(inp);
          idx++;
        }
        this.appendChild(row);
      }
    }
  }
  querySelector(sel) {
    if (sel.includes('.ss-ded-row[data-type="')) {
      const t = sel.match(/data-type="([^"]+)"/)?.[1];
      return this.children.find(c => c.dataset.type === t) || null;
    }
    if (sel.includes('.ss-deduction-amt')) {
      return this.children[1] || null;
    }
    if (sel.includes('.ss-earning-salary')) {
      return this.children[2] || null;
    }
    return null;
  }
  querySelectorAll(sel) {
    if (sel === 'input') return this.children.filter(c => c.tagName === 'INPUT');
    if (sel.includes('.ss-earn-row')) return this.children;
    if (sel.includes('.ss-ded-row')) return this.children;
    return [];
  }
}

const elements = new Map();
function getEl(id) {
  if (!elements.has(id)) elements.set(id, new MockEl('div', id));
  return elements.get(id);
}

global.document = {
  getElementById: (id) => getEl(id),
  querySelector: (sel) => {
    if (sel.startsWith('#')) return getEl(sel.slice(1));
    if (sel.includes('#ss-earnings-list .ss-earn-row[data-type="basic"]')) {
      const earnList = getEl('ss-earnings-list');
      const bRow = earnList.children.find(r => r.dataset.type === 'basic');
      return bRow ? bRow.children[2] : null;
    }
    if (sel.includes('#ss-earnings-list .ss-earn-row .ss-earning-salary')) {
      const earnList = getEl('ss-earnings-list');
      return earnList.children[0]?.children[2] || null;
    }
    return null;
  },
  querySelectorAll: (sel) => {
    if (sel === '#ss-earnings-list .ss-earn-row') return getEl('ss-earnings-list').children;
    if (sel === '#ss-deductions-list .ss-ded-row') return getEl('ss-deductions-list').children;
    return [];
  },
  createElement: (tag) => {
    const el = new MockEl(tag);
    // Support innerHTML parsing on dynamically created ss-ded-row
    const origDesc = Object.getOwnPropertyDescriptor(MockEl.prototype, 'innerHTML');
    Object.defineProperty(el, 'innerHTML', {
      get: function() { return this._innerHTML; },
      set: function(html) {
        this._innerHTML = String(html || '');
        if (this.className === 'ss-ded-row') {
          this.children = [];
          const inpRegex = /<input[^>]*value="([^"]*)"[^>]*>/g;
          let im;
          while ((im = inpRegex.exec(this._innerHTML)) !== null) {
            const inp = new MockEl('input');
            inp.value = im[1];
            this.appendChild(inp);
          }
        }
      }
    });
    return el;
  },
  addEventListener: () => {},
  visibilityState: 'visible'
};

const store = new Map();
global.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  get length() { return store.size; },
  key: i => Array.from(store.keys())[i] ?? null,
};
global.window = {
  document: global.document,
  localStorage: global.localStorage,
  addEventListener: () => {},
  dispatchEvent: () => {},
  alert: () => {},
  confirm: () => true,
};
global.alert = () => {};
global.confirm = () => true;

// Load dependencies
const root = path.join(__dirname, '..');
const loadGlobal = (rel, name) => {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  eval(`${src}\n;globalThis.${name} = ${name};`);
};
global.DB = require('../js/db.js');
loadGlobal('js/tax-engine.js', 'TaxEngine');
loadGlobal('js/tds-engine.js', 'TDSEngine');
loadGlobal('js/interest-engine.js', 'InterestEngine');
loadGlobal('js/app.js', 'App');

console.log('═══════════════════════════════════════════════════════════');
console.log('  TEST SUITE: ESIC & UAN (PF) SALARY SLIP DEDUCTIONS       ');
console.log('═══════════════════════════════════════════════════════════\n');

// Initialize dropdown defaults
getEl('ss-city-type').value = 'metro';
getEl('ss-pf-applicable').value = 'auto';
getEl('ss-esic-applicable').value = 'auto';

// 1. Neither UAN nor ESIC entered -> Gross = Net, PF = 0, ESIC = 0
getEl('ss-emp-uan').value = '';
getEl('ss-emp-esic').value = '';
getEl('ss-net-salary-input').value = '15000';
App.previewSlipAuto();
assert.strictEqual(getEl('ss-auto-pf').textContent, '₹ 0', 'PF should be 0 when UAN is empty');
assert.strictEqual(getEl('ss-auto-esic').textContent, '₹ 0', 'ESIC should be 0 when ESIC No is empty');
assert.strictEqual(getEl('ss-auto-gross').textContent, '₹ 15,000', 'Gross equals Net when neither PF nor ESIC applies');
console.log('✓ Neither UAN nor ESIC entered -> 0 deductions, Gross = Net');

// 2. Only ESIC No entered -> ESIC = ceil(Gross * 0.75%), Net Pay exact
getEl('ss-emp-esic').value = '4115892638';
getEl('ss-net-salary-input').value = '12902'; // Gross 13000 -> ESIC ceil(97.5)=98 -> Net 12902
App.previewSlipAuto();
assert.strictEqual(getEl('ss-auto-pf').textContent, '₹ 0', 'PF stays 0 when only ESIC entered');
assert.strictEqual(getEl('ss-auto-gross').textContent, '₹ 13,000', 'Gross converges to 13,000');
assert.strictEqual(getEl('ss-auto-esic').textContent, '₹ 98', 'ESIC is ceil(13000 * 0.0075) = ₹ 98');
assert.strictEqual(getEl('ss-auto-net').textContent, '₹ 12,902', 'Net matches desired ₹ 12,902');
console.log('✓ Only ESIC No entered -> ESIC (0.75% of Gross, ₹ 98 on ₹ 13,000) calculated cleanly');

// 3. BOTH UAN & ESIC No entered -> Auto-Fill calculates PF + ESIC & populates Deductions tab
getEl('ss-emp-uan').value = '101070045323';
getEl('ss-emp-esic').value = '4115892638';
getEl('ss-net-salary-input').value = '18000';
App.applyAutoFill();

const dedRows = getEl('ss-deductions-list').children;
const pfRow = dedRows.find(r => r.dataset.type === 'pf');
const esicRow = dedRows.find(r => r.dataset.type === 'esic');
assert.ok(pfRow, 'Employee PF row created in deductions list');
assert.ok(esicRow, 'Employee ESIC row created in deductions list');

const earnNum = parseFloat(getEl('ss-total-earning').textContent.replace(/[^0-9.]/g, ''));
const dedNum = parseFloat(getEl('ss-total-deduction').textContent.replace(/[^0-9.]/g, ''));
const netNum = parseFloat(getEl('ss-net-pay').textContent.replace(/[^0-9.]/g, ''));
assert.strictEqual(netNum, 18000, 'Final Net Pay in Summary equals desired 18000');
assert.strictEqual(Math.round(earnNum - dedNum), 18000, 'Earnings minus (PF + ESIC) = 18000');
assert.strictEqual(parseInt(esicRow.children[1].value, 10), Math.ceil(earnNum * 0.0075), 'ESIC equals ceil(Gross * 0.75%)');
console.log('✓ Both UAN & ESIC entered -> PF + ESIC both deducted and exact Net Pay achieved');

// 4. Manual Mode: Clear deductions, edit earnings when UAN + ESIC entered -> auto-populates both PF & ESIC
getEl('ss-deductions-list').innerHTML = '';
const earnList = getEl('ss-earnings-list');
// Basic = 10000, HRA = 5000, Special = 5000 -> Total Earn = 20000
earnList.children[0].children[2].value = '10000';
earnList.children[1].children[2].value = '5000';
earnList.children[2].children[2].value = '5000';
App.calcSlipNet();

const pfRowManual = getEl('ss-deductions-list').children.find(r => r.dataset.type === 'pf');
const esicRowManual = getEl('ss-deductions-list').children.find(r => r.dataset.type === 'esic');
assert.ok(pfRowManual && pfRowManual.children[1].value === '1200', 'Manual earnings auto-calculates PF = 12% of 10,000 = 1200');
assert.ok(esicRowManual && esicRowManual.children[1].value === '150', 'Manual earnings auto-calculates ESIC = 0.75% of 20,000 = 150');
console.log('✓ Manual earnings editing with UAN & ESIC entered auto-calculates PF (1200) & ESIC (150)');

// 5. Clearing ESIC No removes auto ESIC deduction while keeping PF
getEl('ss-emp-esic').value = '';
App.onSlipEsicChange();
assert.strictEqual(getEl('ss-deductions-list').children.some(r => r.dataset.type === 'esic'), false, 'Clearing ESIC No removes auto ESIC row');
assert.strictEqual(getEl('ss-deductions-list').children.some(r => r.dataset.type === 'pf'), true, 'PF row remains intact when UAN still entered');
console.log('✓ Clearing ESIC No removes ESIC deduction while keeping PF deduction');

// 6. Entering ESIC No again recalculates & restores ESIC row
getEl('ss-emp-esic').value = '4115892638';
App.onSlipEsicChange();
const restoredEsic = getEl('ss-deductions-list').children.find(r => r.dataset.type === 'esic');
assert.ok(restoredEsic && restoredEsic.children[1].value === '150', 'Re-entering ESIC No restores ESIC deduction of 150');
console.log('✓ Re-entering ESIC No immediately restores & calculates ESIC deduction');

console.log('\n=========================================');
console.log('ALL ESIC & UAN DEDUCTION TESTS PASSED!');
console.log('=========================================\n');
