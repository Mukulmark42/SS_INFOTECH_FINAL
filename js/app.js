/**
 * ═══════════════════════════════════════════════════════════
 * APP.JS – Main Application Controller (MVC)
 * Handles navigation, wizard, income computation, client DB,
 * admin panel, chart, and report generation.
 * ═══════════════════════════════════════════════════════════
 */

const App = (() => {

  // ── State ──────────────────────────────────────────────────
  let currentStep   = 1;
  const TOTAL_STEPS = 6;
  let banks         = [];
  let selectedIncome = { savings: true, salary: false, stcg: false, ltcg: false, pl: false, bs: true, deductions: false };
  let currentClientTab = 'active';
  let selectedReport = 'classic';
  let editingClientId = null;
  let activePrintData = null;
  let chartAY = null;
  let selectedClientIds = new Set();
  let _currentActivePage = 'dashboard';
  let _wizardDraftDirty = false;
  let _slipDraftDirty = false;
  let _stmtDraftDirty = false;
  let _isRestoringDraft = false;
  let _draftSaveTimer = null;

  // ── Offline IFSC Directory Fallback ─────────────────────────
  const OFFLINE_IFSC_MAP = {
    'SBIN': 'STATE BANK OF INDIA',
    'HDFC': 'HDFC BANK',
    'ICIC': 'ICICI BANK',
    'UTIB': 'AXIS BANK',
    'PUNB': 'PUNJAB NATIONAL BANK',
    'BARB': 'BANK OF BARODA',
    'CNRB': 'CANARA BANK',
    'UBIN': 'UNION BANK OF INDIA',
    'KKBK': 'KOTAK MAHINDRA BANK',
    'INDB': 'INDUSIND BANK',
    'YESB': 'YES BANK',
    'IDFB': 'IDFC FIRST BANK',
    'BKID': 'BANK OF INDIA',
    'CBIN': 'CENTRAL BANK OF INDIA',
    'MAHB': 'BANK OF MAHARASHTRA',
    'IOBA': 'INDIAN OVERSEAS BANK',
    'IPOS': 'INDIA POST PAYMENTS BANK',
    'PYTM': 'PAYTM PAYMENTS BANK',
    'AIRP': 'AIRTEL PAYMENTS BANK',
    'AUBL': 'AU SMALL FINANCE BANK',
    'FEDR': 'FEDERAL BANK',
    'BDBL': 'BANDHAN BANK',
    'ESFB': 'EQUITAS SMALL FINANCE BANK',
    'KVBL': 'KARUR VYSYA BANK',
    'RATN': 'RBL BANK',
    'UCBA': 'UCO BANK',
    'PSIB': 'PUNJAB AND SIND BANK',
    'CIUB': 'CITY UNION BANK',
    'CSBK': 'CSB BANK',
    'DCBL': 'DCB BANK',
    'DLXB': 'DHANALAKSHMI BANK',
    'IDIB': 'INDIAN BANK',
    'JAKA': 'JAMMU AND KASHMIR BANK',
    'KARB': 'KARNATAKA BANK',
    'SIBL': 'SOUTH INDIAN BANK',
    'TMBL': 'TAMILNAD MERCANTILE BANK',
    'UJVN': 'UJJIVAN SMALL FINANCE BANK',
  };

  // ── Live Uppercase Binding ────────────────────────────────
  function _bindUppercaseInputs() {
    document.addEventListener('input', (e) => {
      const el = e.target;
      if (!el || el.tagName !== 'INPUT') return;
      if (el.type !== 'text' && el.type !== 'search') return;
      
      const isTarget = 
        el.classList.contains('text-uppercase') ||
        el.id.startsWith('bs-') ||
        el.id.startsWith('bss-') ||
        el.id.startsWith('ss-emp-') ||
        el.id.startsWith('bank-') ||
        el.id.startsWith('admin-new-bank-') ||
        el.id.startsWith('edit-bank-') ||
        el.classList.contains('stmt-tx-tranid') ||
        el.classList.contains('stmt-tx-desc');

      if (isTarget) {
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const upper = el.value.toUpperCase();
        if (el.value !== upper) {
          el.value = upper;
          if (start !== null && end !== null) {
            el.setSelectionRange(start, end);
          }
        }
      }
    });
  }

  // ── Admin Security PIN & Recovery ───────────────────────────
  const DEFAULT_ADMIN_PIN = '3572';
  const RECOVERY_MOBILE = '9735545164';
  let _pinMasked = true;

  function _getAdminPin() {
    try {
      return localStorage.getItem('ss_admin_pin') || DEFAULT_ADMIN_PIN;
    } catch (e) {
      return DEFAULT_ADMIN_PIN;
    }
  }

  function _setAdminPin(pin) {
    try {
      localStorage.setItem('ss_admin_pin', pin);
    } catch (e) {
      console.warn('Unable to persist admin pin:', e);
    }
  }

  function _isAdminUnlocked() {
    try {
      return sessionStorage.getItem('ss_admin_unlocked') === 'true';
    } catch (e) {
      return false;
    }
  }

  function _setAdminUnlocked(unlocked) {
    try {
      if (unlocked) {
        sessionStorage.setItem('ss_admin_unlocked', 'true');
      } else {
        sessionStorage.removeItem('ss_admin_unlocked');
      }
    } catch (e) {
      console.warn('Unable to update session lock state:', e);
    }
  }

  function _updateAdminPinDisplays() {
    const pinEl = document.getElementById('admin-current-pin-display');
    if (pinEl) {
      pinEl.textContent = _getAdminPin();
    }
  }

  function openAdminPinModal() {
    const modalEl = document.getElementById('modal-admin-pin');
    if (!modalEl) return;

    showAdminPinEnterView();

    for (let i = 1; i <= 4; i++) {
      const box = document.getElementById(`admin-pin-${i}`);
      if (box) box.value = '';
    }
    _hideAdminPinError();

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();

    setTimeout(() => {
      const b1 = document.getElementById('admin-pin-1');
      if (b1) {
        b1.focus();
        b1.select();
      }
    }, 250);
  }

  function cancelAdminPin() {
    const modalEl = document.getElementById('modal-admin-pin');
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
  }

  function togglePinVisibility() {
    _pinMasked = !_pinMasked;
    const type = _pinMasked ? 'password' : 'text';
    for (let i = 1; i <= 4; i++) {
      const el = document.getElementById(`admin-pin-${i}`);
      if (el) el.type = type;
    }
    const btn = document.getElementById('btn-toggle-pin-mask');
    if (btn) {
      btn.innerHTML = _pinMasked
        ? '<i class="bi bi-eye-fill me-1"></i><span>Show PIN</span>'
        : '<i class="bi bi-eye-slash-fill me-1"></i><span>Hide PIN</span>';
    }
  }

  function _showAdminPinError(msg) {
    const errEl = document.getElementById('admin-pin-error');
    const textEl = document.getElementById('admin-pin-error-text');
    if (errEl) {
      if (textEl) textEl.textContent = msg || 'Incorrect PIN. Please try again.';
      errEl.classList.remove('d-none');
    }
  }

  function _hideAdminPinError() {
    const errEl = document.getElementById('admin-pin-error');
    if (errEl) errEl.classList.add('d-none');
  }

  function verifyAdminPin() {
    const boxes = [
      document.getElementById('admin-pin-1'),
      document.getElementById('admin-pin-2'),
      document.getElementById('admin-pin-3'),
      document.getElementById('admin-pin-4'),
    ];
    const entered = boxes.map(b => b ? b.value.trim() : '').join('');
    const currentPin = _getAdminPin();

    if (entered === currentPin) {
      _setAdminUnlocked(true);
      const modalEl = document.getElementById('modal-admin-pin');
      if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
      }
      navTo('admin');
      if (typeof showCloudToast === 'function') {
        showCloudToast('Admin access granted', 'success');
      }
    } else {
      _showAdminPinError('Incorrect PIN. Please try again or click Forgot PIN.');
      const container = document.getElementById('admin-pin-boxes');
      if (container) {
        container.classList.remove('pin-shake');
        void container.offsetWidth;
        container.classList.add('pin-shake');
      }
      boxes.forEach(b => { if (b) b.value = ''; });
      if (boxes[0]) boxes[0].focus();
    }
  }

  function showAdminForgotPin() {
    const enterView = document.getElementById('admin-pin-enter-view');
    const recoveryView = document.getElementById('admin-pin-recovery-view');
    if (enterView) enterView.classList.add('d-none');
    if (recoveryView) recoveryView.classList.remove('d-none');

    const input = document.getElementById('admin-recovery-mobile-input');
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 150);
    }
    const errEl = document.getElementById('admin-recovery-error');
    if (errEl) errEl.classList.add('d-none');
    const successEl = document.getElementById('admin-recovery-success');
    if (successEl) successEl.classList.add('d-none');
    const btns = document.getElementById('admin-recovery-buttons');
    if (btns) btns.classList.remove('d-none');
  }

  function showAdminPinEnterView() {
    const enterView = document.getElementById('admin-pin-enter-view');
    const recoveryView = document.getElementById('admin-pin-recovery-view');
    if (enterView) enterView.classList.remove('d-none');
    if (recoveryView) recoveryView.classList.add('d-none');

    const b1 = document.getElementById('admin-pin-1');
    if (b1) {
      setTimeout(() => { b1.focus(); b1.select(); }, 150);
    }
    _hideAdminPinError();
  }

  function verifyRecoveryMobile() {
    const input = document.getElementById('admin-recovery-mobile-input');
    const errEl = document.getElementById('admin-recovery-error');
    const errText = document.getElementById('admin-recovery-error-text');
    const successEl = document.getElementById('admin-recovery-success');
    const pinDisplay = document.getElementById('admin-recovered-pin-val');
    const btns = document.getElementById('admin-recovery-buttons');

    if (!input) return;
    const raw = input.value.trim();
    const cleaned = raw.replace(/\D/g, '').slice(-10);

    if (cleaned === RECOVERY_MOBILE) {
      if (errEl) errEl.classList.add('d-none');
      if (successEl) successEl.classList.remove('d-none');
      if (pinDisplay) pinDisplay.textContent = _getAdminPin();
      if (btns) btns.classList.add('d-none');
    } else {
      if (successEl) successEl.classList.add('d-none');
      if (errEl) {
        if (errText) {
          errText.textContent = raw 
            ? 'Mobile number does not match registered admin number.' 
            : 'Please enter your registered 10-digit mobile number.';
        }
        errEl.classList.remove('d-none');
      }
      input.focus();
    }
  }

  function autoFillAndUnlockAdmin() {
    const pin = _getAdminPin();
    for (let i = 1; i <= 4; i++) {
      const box = document.getElementById(`admin-pin-${i}`);
      if (box) box.value = pin[i - 1] || '';
    }
    _setAdminUnlocked(true);
    const modalEl = document.getElementById('modal-admin-pin');
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
    navTo('admin');
    if (typeof showCloudToast === 'function') {
      showCloudToast('Admin panel unlocked with recovered PIN!', 'success');
    }
  }

  function copyRecoveredPin() {
    const pin = _getAdminPin();
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pin).then(() => {
        if (typeof showCloudToast === 'function') {
          showCloudToast('Admin PIN copied: ' + pin, 'info');
        } else {
          alert('PIN copied to clipboard: ' + pin);
        }
      }).catch(() => {});
    }
  }

  function lockAdmin() {
    _setAdminUnlocked(false);
    for (let i = 1; i <= 4; i++) {
      const box = document.getElementById(`admin-pin-${i}`);
      if (box) box.value = '';
    }
    navTo('dashboard');
    if (typeof showCloudToast === 'function') {
      showCloudToast('Admin Panel locked successfully', 'info');
    }
  }

  function promptChangeAdminPin() {
    const cur = _getAdminPin();
    const val = prompt('Enter new 4-digit Admin Security PIN:', cur);
    if (val === null) return;
    const cleaned = val.trim();
    if (!/^\d{4}$/.test(cleaned)) {
      alert('Invalid PIN! Please enter exactly 4 digits (0-9).');
      return;
    }
    _setAdminPin(cleaned);
    _updateAdminPinDisplays();
    if (typeof showCloudToast === 'function') {
      showCloudToast('Admin PIN updated to ' + cleaned, 'success');
    } else {
      alert('Admin PIN updated to ' + cleaned);
    }
  }

  function resetAdminPinToDefault() {
    if (confirm('Reset Admin PIN to default (3572)?')) {
      _setAdminPin(DEFAULT_ADMIN_PIN);
      _updateAdminPinDisplays();
      if (typeof showCloudToast === 'function') {
        showCloudToast('Admin PIN reset to default (3572)', 'info');
      } else {
        alert('Admin PIN reset to default (3572)');
      }
    }
  }

  function _bindPinInputs() {
    const boxes = [
      document.getElementById('admin-pin-1'),
      document.getElementById('admin-pin-2'),
      document.getElementById('admin-pin-3'),
      document.getElementById('admin-pin-4'),
    ];
    if (!boxes[0]) return;

    boxes.forEach((box, idx) => {
      box.addEventListener('input', () => {
        const val = box.value.replace(/\D/g, '');
        box.value = val.slice(-1);
        _hideAdminPinError();

        if (box.value && idx < 3) {
          boxes[idx + 1].focus();
          boxes[idx + 1].select();
        }

        const full = boxes.map(b => b ? b.value : '').join('');
        if (full.length === 4) {
          verifyAdminPin();
        }
      });

      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace') {
          if (!box.value && idx > 0) {
            boxes[idx - 1].focus();
            boxes[idx - 1].value = '';
          } else {
            box.value = '';
          }
          _hideAdminPinError();
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          boxes[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < 3) {
          boxes[idx + 1].focus();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          verifyAdminPin();
        }
      });

      box.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text');
        const digits = text.replace(/\D/g, '').slice(0, 4);
        if (!digits) return;
        digits.split('').forEach((d, i) => {
          if (boxes[i]) boxes[i].value = d;
        });
        _hideAdminPinError();
        if (digits.length >= 4) {
          boxes[3].focus();
          verifyAdminPin();
        } else if (boxes[digits.length]) {
          boxes[digits.length].focus();
        }
      });
    });
  }

  // ── Live Workspace Draft Sync (Same-PC New Tab & Cross-Tab Continuity) ──
  const _WIZARD_EXCLUDED_IDS = new Set(['ais-json-file']);
  const _SLIP_EXCLUDED_IDS = new Set(['ss-cust-search', 'ss-saved-search', 'ss-new-earn-name', 'ss-new-earn-actual', 'ss-new-earn-salary', 'ss-new-ded-name', 'ss-new-ded-amt']);
  const _STMT_EXCLUDED_IDS = new Set(['bs-logo-upload', 'bss-logo-upload']);

  function _captureContainerFields(containerId, excludeIds) {
    const container = document.getElementById(containerId);
    const fields = {};
    if (!container) return fields;
    container.querySelectorAll('input, select, textarea').forEach(el => {
      if (!el.id) return;
      if (el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.type === 'reset') return;
      if (excludeIds && excludeIds.has(el.id)) return;
      if (el.id.startsWith('bank-name-') || el.id.startsWith('bank-acc-') || el.id.startsWith('bank-ifsc-') || el.id.startsWith('bank-type-')) return;
      if (el.type === 'checkbox' || el.type === 'radio') {
        fields[el.id] = { __chk: true, checked: !!el.checked };
      } else {
        fields[el.id] = el.value;
      }
    });
    return fields;
  }

  function _restoreContainerFields(containerId, fieldsMap, skipId) {
    if (!fieldsMap || typeof fieldsMap !== 'object') return;
    Object.entries(fieldsMap).forEach(([id, val]) => {
      if (skipId && id === skipId) return;
      const el = document.getElementById(id);
      if (!el) return;
      if (val && typeof val === 'object' && val.__chk) {
        el.checked = !!val.checked;
      } else if (val !== undefined && val !== null) {
        el.value = String(val);
      }
    });
  }

  function _captureSlipEarningsRows() {
    const rows = [];
    document.querySelectorAll('#ss-earnings-list .ss-earn-row').forEach(row => {
      const inputs = row.querySelectorAll('input');
      rows.push({
        type: row.dataset.type || '',
        name: inputs[0]?.value || '',
        actual: inputs[1]?.value || '0',
        salary: inputs[2]?.value || '0',
      });
    });
    return rows;
  }

  function _captureSlipDeductionsRows() {
    const rows = [];
    document.querySelectorAll('#ss-deductions-list .ss-ded-row').forEach(row => {
      const inputs = row.querySelectorAll('input');
      rows.push({
        type: row.dataset.type || '',
        name: inputs[0]?.value || '',
        amount: inputs[1]?.value || '0',
      });
    });
    return rows;
  }

  function _captureStatementRows(selector) {
    const rows = [];
    document.querySelectorAll(selector).forEach(row => {
      rows.push({
        tranId: row.querySelector('.stmt-tx-tranid')?.value || '',
        txnDate: row.querySelector('.stmt-tx-date')?.value || '',
        valueDate: row.dataset.valueDate || row.querySelector('.stmt-tx-date')?.value || '',
        postedDate: row.dataset.postedDate || '',
        description: row.querySelector('.stmt-tx-desc')?.value || '',
        debit: row.querySelector('.stmt-tx-dr')?.value || '',
        credit: row.querySelector('.stmt-tx-cr')?.value || '',
        isSalary: row.classList.contains('stmt-salary-row'),
      });
    });
    return rows;
  }

  function _captureWorkspaceDraft() {
    if (_wizardDraftDirty) _syncBanks();
    return {
      version: 1,
      tabId: (typeof SupabaseSync !== 'undefined' && SupabaseSync.getTabId) ? SupabaseSync.getTabId() : 'tab',
      updatedAt: Date.now(),
      activePage: (_currentActivePage && _currentActivePage !== 'admin') ? _currentActivePage : 'dashboard',
      wizard: _wizardDraftDirty ? {
        dirty: true,
        currentStep,
        editingClientId,
        formNo: _v('f-form-no') || 'ITR-4',
        selectedIncome: { ...selectedIncome },
        selectedReport,
        banks: banks.map(b => ({ ...b })),
        fields: _captureContainerFields('page-new-computation', _WIZARD_EXCLUDED_IDS),
      } : { dirty: false },
      salarySlip: _slipDraftDirty ? {
        dirty: true,
        currentTab: _currentSlipTab,
        selectedMonths: [..._selectedSlipMonths],
        fields: _captureContainerFields('page-salary-slip', _SLIP_EXCLUDED_IDS),
        earnings: _captureSlipEarningsRows(),
        deductions: _captureSlipDeductionsRows(),
      } : { dirty: false },
      bankStatement: _stmtDraftDirty ? {
        dirty: true,
        persona: _currentStatementPersona,
        editingStatementId: _editingStatementId || null,
        editingSalaryStatementId: _editingSalaryStatementId || null,
        bizLogoData: _statementBankLogoData || null,
        salLogoData: _salaryStatementBankLogoData || null,
        fields: _captureContainerFields('page-bank-statement', _STMT_EXCLUDED_IDS),
        bizTx: _captureStatementRows('#stmt-tx-list .stmt-tx-row'),
        salTx: _captureStatementRows('#stmt-salary-tx-list .stmt-tx-row'),
      } : { dirty: false },
    };
  }

  function _saveWorkspaceDraftNow() {
    if (_draftSaveTimer) {
      clearTimeout(_draftSaveTimer);
      _draftSaveTimer = null;
    }
    if (_isRestoringDraft) return;
    if (typeof DB === 'undefined' || typeof DB.saveWorkspaceDraft !== 'function') return;
    try {
      const draft = _captureWorkspaceDraft();
      DB.saveWorkspaceDraft(draft);
    } catch (e) {
      console.warn('Workspace draft save failed:', e);
    }
  }

  function _scheduleWorkspaceDraftSave(opts = {}) {
    if (_isRestoringDraft) return;
    if (opts.immediate) {
      _saveWorkspaceDraftNow();
      return;
    }
    if (_draftSaveTimer) clearTimeout(_draftSaveTimer);
    _draftSaveTimer = setTimeout(() => {
      _draftSaveTimer = null;
      _saveWorkspaceDraftNow();
    }, 180);
  }

  function _bindWorkspaceDraftListeners() {
    const pages = [
      { id: 'page-new-computation', onTouch: () => { _wizardDraftDirty = true; } },
      { id: 'page-salary-slip', onTouch: (el) => { if (!el.id || !_SLIP_EXCLUDED_IDS.has(el.id)) _slipDraftDirty = true; } },
      { id: 'page-bank-statement', onTouch: () => { _stmtDraftDirty = true; } },
    ];
    pages.forEach(({ id, onTouch }) => {
      const el = document.getElementById(id);
      if (!el || el.dataset.draftBound) return;
      el.dataset.draftBound = '1';
      const handler = (ev) => {
        if (_isRestoringDraft) return;
        const t = ev.target;
        if (!t || (t.tagName !== 'INPUT' && t.tagName !== 'SELECT' && t.tagName !== 'TEXTAREA')) return;
        onTouch(t);
        _scheduleWorkspaceDraftSave();
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    if (typeof window !== 'undefined' && !window._ssDraftFlushBound) {
      window._ssDraftFlushBound = true;
      const flushDraft = () => {
        if (_draftSaveTimer || _wizardDraftDirty || _slipDraftDirty || _stmtDraftDirty) {
          _saveWorkspaceDraftNow();
        }
      };
      window.addEventListener('pagehide', flushDraft);
      window.addEventListener('beforeunload', flushDraft);
      window.addEventListener('blur', flushDraft);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushDraft();
      });
    }
  }

  function _restoreWorkspaceDraft(draft, { isStartup = false, skipFocusedId = null } = {}) {
    if (!draft || typeof draft !== 'object') return false;
    const hasWizard = !!(draft.wizard && draft.wizard.dirty);
    const hasSlip = !!(draft.salarySlip && draft.salarySlip.dirty);
    const hasStmt = !!(draft.bankStatement && draft.bankStatement.dirty);
    const hasPage = isStartup && draft.activePage && draft.activePage !== 'dashboard' && draft.activePage !== 'admin';
    if (!hasWizard && !hasSlip && !hasStmt && !hasPage) return false;

    _isRestoringDraft = true;
    try {
      // 1. Restore New Computation Wizard draft
      if (hasWizard) {
        const w = draft.wizard;
        _wizardDraftDirty = true;
        editingClientId = w.editingClientId || null;
        selectedReport = w.selectedReport || 'classic';
        selectedIncome = { ...(w.selectedIncome || { savings: true, bs: true }) };
        const fn = document.getElementById('f-form-no');
        if (fn && w.formNo) fn.value = w.formNo;
        onFormNumberChange();
        _syncItrCards(w.formNo || 'ITR-4');

        ['savings', 'salary', 'stcg', 'ltcg', 'pl', 'bs', 'deductions'].forEach(head => {
          const card = document.getElementById(`toggle-${head}`);
          if (card) {
            const on = !!selectedIncome[head];
            card.classList.toggle('selected', on);
            const chk = card.querySelector('.itc-check');
            if (chk) chk.innerHTML = on ? '<i class="bi bi-check-circle-fill"></i>' : '<i class="bi bi-circle"></i>';
          }
        });

        if (Array.isArray(w.banks) && w.banks.length) {
          banks = w.banks.map(b => ({ ...b }));
          _renderBanks();
        }
        _renderIncomeInputs();
        _renderBalanceSheet();
        _restoreContainerFields('page-new-computation', w.fields, skipFocusedId);
        recalcIncome();
        recalcBS();
        _goToStep(w.currentStep || 1, { skipValidation: true, silentDraft: true });
      }

      // 2. Restore Salary Slip draft
      if (hasSlip) {
        const s = draft.salarySlip;
        _slipDraftDirty = true;
        _populateSlipCompanyDropdown();
        _populateSlipYearDropdown();
        if (Array.isArray(s.selectedMonths) && s.selectedMonths.length) {
          _selectedSlipMonths = [...s.selectedMonths];
          _renderSlipMonthChips();
        }
        _restoreContainerFields('page-salary-slip', s.fields, skipFocusedId);

        if (Array.isArray(s.earnings) && s.earnings.length) {
          const ec = document.getElementById('ss-earnings-list');
          if (ec) {
            ec.innerHTML = s.earnings.map(er => {
              const dt = er.type ? ` data-type="${_esc(er.type)}"` : '';
              const delBtn = (!er.type || er.type === 'special')
                ? ''
                : `<button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-earn-row').remove();App.calcSlipNet()"><i class="bi bi-trash"></i></button>`;
              const rowDelBtn = !er.type
                ? `<button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-earn-row').remove();App.calcSlipNet()"><i class="bi bi-trash"></i></button>`
                : delBtn;
              return `
                <div class="ss-earn-row"${dt}>
                  <input type="text" class="form-control form-control-sm" value="${_esc(er.name)}" readonly />
                  <input type="number" class="form-control form-control-sm ss-earning-actual" value="${_esc(er.actual)}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
                  <input type="number" class="form-control form-control-sm ss-earning-salary" value="${_esc(er.salary)}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
                  ${rowDelBtn}
                </div>`;
            }).join('');
          }
        }
        if (Array.isArray(s.deductions)) {
          const dc = document.getElementById('ss-deductions-list');
          if (dc) {
            dc.innerHTML = s.deductions.map(dr => {
              const dt = dr.type ? ` data-type="${_esc(dr.type)}"` : '';
              return `
                <div class="ss-ded-row"${dt}>
                  <input type="text" class="form-control form-control-sm" value="${_esc(dr.name)}" readonly />
                  <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${_esc(dr.amount)}" min="0" oninput="App.calcSlipNet()" placeholder="Deducted" />
                  <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-ded-row').remove();App.calcSlipNet()"><i class="bi bi-trash"></i></button>
                </div>`;
            }).join('');
          }
        }
        calcSlipNet();
        switchSlipTab(s.currentTab || 1, { silentDraft: true });
      }

      // 3. Restore Bank Statement draft
      if (hasStmt) {
        const st = draft.bankStatement;
        _stmtDraftDirty = true;
        _editingStatementId = st.editingStatementId || null;
        _editingSalaryStatementId = st.editingSalaryStatementId || null;
        _statementBankLogoData = st.bizLogoData || null;
        _salaryStatementBankLogoData = st.salLogoData || null;
        _populateBankStatementDropdown();
        _populateSalaryBankStatementDropdown();
        _populateSalaryCompanyList();
        _restoreContainerFields('page-bank-statement', st.fields, skipFocusedId);

        if (Array.isArray(st.bizTx) && st.bizTx.length) {
          const bc = document.getElementById('stmt-tx-list');
          if (bc) {
            bc.innerHTML = '';
            st.bizTx.forEach(t => _appendTxnRow(t));
            recalcStatement();
          }
        }
        if (Array.isArray(st.salTx) && st.salTx.length) {
          const sc = document.getElementById('stmt-salary-tx-list');
          if (sc) {
            sc.innerHTML = '';
            st.salTx.forEach(t => _appendSalaryTxnRow(t));
            recalcSalaryStatement();
          }
        }
        setBankStatementPersona(st.persona || 'business', { preserveDraft: true, silentDraft: true });
      }

      // 4. Switch to previous tab's active page on fresh tab startup
      if (hasPage) {
        navTo(draft.activePage, { preserveDraft: true, silentDraft: true });
      }
      return hasWizard || hasSlip || hasStmt || hasPage;
    } finally {
      _isRestoringDraft = false;
    }
  }

  // ── Init ───────────────────────────────────────────────────
  async function init() {
    // Boot the storage layer first: hydrates the IndexedDB cache and
    // migrates any legacy localStorage collections. Without this the
    // first render could read an empty cache.
    try {
      if (typeof DB !== 'undefined' && typeof DB.init === 'function') {
        const storage = await DB.init();
        console.log(`🗄️ Storage engine: ${storage.storage}${storage.migrated ? ` (migrated ${storage.migrated})` : ''}`);
      }
    } catch (err) {
      console.warn('Storage init failed, continuing with localStorage:', err);
    }

    _bindNav();
    _bindTheme();
    _bindSidebar();
    _bindUppercaseInputs();
    _bindKeyboardShortcuts();
    _bindPinInputs();
    _initBanks();
    _initBankAutocomplete();
    _bindReportModal();
    _bindWorkspaceDraftListeners();
    navTo('dashboard', { silentDraft: true });
    _refreshDashboard();
    _initAdminPanel({ skipCloudTest: true });

    // Restore active task / unsaved inputs from previous tab (same-PC instant continuity)
    try {
      const restored = _restoreWorkspaceDraft(
        (typeof DB !== 'undefined' && DB.getWorkspaceDraft) ? DB.getWorkspaceDraft() : null,
        { isStartup: true }
      );
      if (restored) {
        _showCloudToast({
          title: '⚡ Previous Task Resumed',
          message: `Restored your active work on <strong>${_esc(_pageTitle(_currentActivePage))}</strong>.`,
          type: 'info',
          delay: 3500
        });
      }
    } catch (err) {
      console.warn('Workspace draft restore skipped:', err);
    }

    // Startup Cloud Sync: checks if device is empty to auto-restore, pulls peer updates, or pushes pending offline edits
    await _runStartupCloudSync();
    _initSupabaseUI({ skipTopbarUpdate: true });
  }

  // ── Navigation ─────────────────────────────────────────────
  function navTo(page, opts = {}) {
    if (page === 'admin' && !_isAdminUnlocked()) {
      openAdminPinModal();
      return;
    }
    _currentActivePage = page;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const el = document.getElementById(`page-${page}`);
    if (el) el.classList.add('active');
    const nav = document.querySelector(`.nav-item[data-page="${page}"]`);
    if (nav) nav.classList.add('active');
    const topTitleEl = document.getElementById('topbarTitleText');
    if (topTitleEl) topTitleEl.textContent = _pageTitle(page);
    const topIconEl = document.querySelector('.topbar-page-icon i');
    if (topIconEl) topIconEl.className = `bi ${_pageIcon(page)}`;

    if (page === 'clients')    _renderClientTable();
    if (page === 'dashboard')  _refreshDashboard();
    if (page === 'new-computation' && !opts.preserveDraft) _resetWizard();
    if (page === 'salary-slip' && !opts.preserveDraft) _initSlipPage();
    if (page === 'bank-statement' && !opts.preserveDraft) {
      setBankStatementPersona(_currentStatementPersona);
    }
    if (page === 'admin') _initAdminPanel();

    if (!opts.silentDraft && !_isRestoringDraft && page !== 'admin') {
      _scheduleWorkspaceDraftSave();
    }
  }

  function _bindNav() {
    document.querySelectorAll('.nav-item').forEach(n => {
      n.addEventListener('click', e => {
        e.preventDefault();
        navTo(n.dataset.page);
      });
    });
  }

  function _bindSidebar() {
    const btn = document.getElementById('sidebarToggle');
    const sb  = document.getElementById('sidebar');
    const mw  = document.querySelector('.main-wrapper');
    if (btn) {
      btn.addEventListener('click', () => {
        sb.classList.toggle('open');
        sb.classList.toggle('collapsed');
        mw.classList.toggle('sidebar-collapsed');
        
        const overlay = document.getElementById('sidebarOverlay');
        if(overlay) overlay.classList.toggle('active');
      });
    }
  }

  function _pageTitle(page) {
    return { dashboard: 'Dashboard', 'new-computation': 'New Computation', clients: 'Client Database', admin: 'Admin Panel', 'salary-slip': 'Salary Slip', 'bank-statement': 'Bank Statement' }[page] || page;
  }

  function _pageIcon(page) {
    return { dashboard: 'bi-grid-1x2-fill', 'new-computation': 'bi-file-earmark-plus-fill', clients: 'bi-people-fill', admin: 'bi-sliders', 'salary-slip': 'bi-file-earmark-person-fill', 'bank-statement': 'bi-bank' }[page] || 'bi-circle-fill';
  }

  // ── Theme ──────────────────────────────────────────────────
  function _bindTheme() {
    const t = document.getElementById('themeToggle');
    if (!t) return;
    const saved = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    document.documentElement.setAttribute('data-bs-theme', saved);
    t.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      document.documentElement.setAttribute('data-bs-theme', next);
      localStorage.setItem('theme', next);
    });
  }

  // ── Keyboard Shortcuts & Command Palette (Ctrl+K) ──────────
  function _bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // Ctrl+K or Cmd+K: Open Command Palette
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        openCommandPalette();
        return;
      }

      // Ctrl+N or Cmd+N (when not focused in text inputs): New Computation
      if ((e.ctrlKey || e.metaKey) && (e.key === 'n' || e.key === 'N')) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          e.preventDefault();
          navTo('new-computation');
          return;
        }
      }

      // Ctrl+S or Cmd+S: Save current client
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        const compPage = document.getElementById('page-new-computation');
        if (compPage && compPage.classList.contains('active')) {
          saveClient();
        } else {
          showCloudToast('Switch to New Computation to save client', 'info');
        }
        return;
      }

      // Ctrl+P or Cmd+P: When report modal is open, trigger print
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        const reportModal = document.getElementById('reportModal');
        if (reportModal && reportModal.classList.contains('show')) {
          e.preventDefault();
          triggerPrint();
          return;
        }
      }
    });
  }

  function openCommandPalette() {
    const modalEl = document.getElementById('modal-command-palette');
    if (!modalEl) return;
    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();

    const input = document.getElementById('cmd-palette-input');
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 150);
    }
    handleCommandPaletteSearch('');
  }

  function handleCommandPaletteSearch(query) {
    const q = (query || '').toLowerCase().trim();
    const container = document.getElementById('cmd-palette-results');
    if (!container) return;

    const quickActions = [
      { id: 'new-comp', title: 'New Tax Computation', desc: 'Create computation for client', icon: 'bi-file-earmark-plus text-primary', shortcut: 'Ctrl+N' },
      { id: 'client-db', title: 'Client Database', desc: 'View, search and manage client records', icon: 'bi-people-fill text-info', shortcut: '' },
      { id: 'recycle-bin', title: 'Recycle Bin / Trash', desc: 'Restore or permanently delete removed clients', icon: 'bi-trash-fill text-warning', shortcut: '' },
      { id: 'bank-stmt', title: 'Bank Statement Generator', desc: 'Generate SBI, HDFC or ICICI bank statements', icon: 'bi-bank text-success', shortcut: '' },
      { id: 'salary-slip', title: 'Salary Slip Generator', desc: 'Generate professional salary slips', icon: 'bi-receipt text-secondary', shortcut: '' },
      { id: 'admin-config', title: 'Admin Settings', desc: 'AY slabs, firm details, deductors & backups', icon: 'bi-gear-fill text-dark', shortcut: '' },
      { id: 'cloud-sync', title: 'Cloud Sync (Supabase)', desc: 'Backup local data to Supabase cloud', icon: 'bi-cloud-arrow-up-fill text-primary', shortcut: '' },
    ];

    let html = '';

    const matchedActions = q ? quickActions.filter(a => a.title.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q)) : quickActions;

    if (matchedActions.length > 0) {
      html += `<div class="text-xs text-uppercase fw-bold text-muted px-2 py-1" style="font-size:10px">Quick Actions</div>`;
      html += matchedActions.map(a => `
        <div class="cmd-item d-flex align-items-center justify-content-between p-2 rounded cursor-pointer mb-1" onclick="App.runPaletteAction('${a.id}')">
          <div class="d-flex align-items-center gap-2">
            <i class="bi ${a.icon} fs-5"></i>
            <div>
              <div class="fw-semibold small">${_esc(a.title)}</div>
              <div class="text-muted" style="font-size:11px">${_esc(a.desc)}</div>
            </div>
          </div>
          ${a.shortcut ? `<div><kbd class="small">${a.shortcut}</kbd></div>` : ''}
        </div>
      `).join('');
    }

    const clients = DB.search(q);
    if (clients.length > 0) {
      html += `<div class="text-xs text-uppercase fw-bold text-muted px-2 pt-2 pb-1" style="font-size:10px">Clients (${clients.length})</div>`;
      html += clients.slice(0, 6).map(c => `
        <div class="cmd-item d-flex align-items-center justify-content-between p-2 rounded cursor-pointer mb-1" onclick="App.openClientFromPalette('${c.id}')">
          <div class="d-flex align-items-center gap-2">
            <div class="badge bg-primary-subtle text-primary fw-bold" style="font-size:11px">${_esc(c.pan || 'PAN')}</div>
            <div>
              <div class="fw-semibold small">${_esc(c.name || 'Unnamed')}</div>
              <div class="text-muted" style="font-size:11px">AY ${_esc(c.ay || '')} &bull; ${_esc(c.mobile || '')} &bull; Total: ₹${((c.computation?.totalIncome)||0).toLocaleString('en-IN')}</div>
            </div>
          </div>
          <div>
            <button class="btn btn-sm btn-outline-primary py-0 px-2" style="font-size:11px" onclick="event.stopPropagation(); App.printClient('${c.id}')"><i class="bi bi-printer me-1"></i>Print</button>
          </div>
        </div>
      `).join('');
    } else if (q && matchedActions.length === 0) {
      html = `<div class="text-center text-muted py-4 small">No results matching "<strong>${_esc(q)}</strong>"</div>`;
    }

    container.innerHTML = html;
  }

  function runPaletteAction(actionId) {
    const modalEl = document.getElementById('modal-command-palette');
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }

    if (actionId === 'new-comp') navTo('new-computation');
    else if (actionId === 'client-db') { switchClientDbTab('active'); navTo('clients'); }
    else if (actionId === 'recycle-bin') { switchClientDbTab('trash'); navTo('clients'); }
    else if (actionId === 'bank-stmt') navTo('bank-statement');
    else if (actionId === 'salary-slip') navTo('salary-slip');
    else if (actionId === 'admin-config') navTo('admin');
    else if (actionId === 'cloud-sync') quickSyncCloud('push');
  }

  function openClientFromPalette(clientId) {
    const modalEl = document.getElementById('modal-command-palette');
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
    editClient(clientId);
  }

  // ── Wizard ─────────────────────────────────────────────────
  function _resetWizard() {
    currentStep = 1;
    banks = [{ id: _uid(), name: '', accountNo: '', ifsc: '', type: 'SB', primary: true }];
    editingClientId = null;
    selectedIncome = { savings: true, stcg: false, pl: false, bs: true };
    selectedReport = 'classic';
    _isRestoringDraft = true;
    try {
      _renderBanks();
      _renderIncomeInputs();
      _renderBalanceSheet();
      _clearForm();
      const fn = document.getElementById('f-form-no');
      if (fn) fn.value = 'ITR-4';
      _syncItrCards('ITR-4');
      onFormNumberChange();
      _goToStep(1, { skipValidation: true, silentDraft: true });
    } finally {
      _isRestoringDraft = false;
    }
    _wizardDraftDirty = false;
    _scheduleWorkspaceDraftSave({ immediate: true });
  }

  function selectItrFormat(code, autoProceed = false) {
    if (!code) return;
    const fn = document.getElementById('f-form-no');
    if (fn) fn.value = code;
    onFormNumberChange();
    _syncItrCards(code);
    if (!_isRestoringDraft) {
      _wizardDraftDirty = true;
      _scheduleWorkspaceDraftSave();
    }
    if (autoProceed) {
      nextStep();
    }
  }

  function _syncItrCards(activeCode) {
    const code = activeCode || _v('f-form-no') || 'ITR-4';
    const cards = document.querySelectorAll('.itr-format-card');
    cards.forEach(card => {
      const c = card.dataset.itr;
      const isSelected = (c === code);
      card.classList.toggle('selected', isSelected);
      const textEl = card.querySelector('.itr-select-text');
      const btnEl = card.querySelector('.itr-card-footer .btn');
      if (textEl) {
        textEl.textContent = isSelected ? 'Selected (Active)' : `Select ${c}`;
      }
      if (btnEl) {
        if (isSelected) {
          btnEl.className = 'btn btn-sm btn-primary';
          btnEl.innerHTML = 'Fill Details &rarr;';
        } else {
          btnEl.className = 'btn btn-sm btn-outline-primary';
          btnEl.innerHTML = 'Select &amp; Fill Details &rarr;';
        }
      }
    });

    // Update active banner in Step 2 (Customer Details)
    const codeEl = document.getElementById('active-itr-banner-code');
    const titleEl = document.getElementById('active-itr-banner-title');
    const subEl = document.getElementById('active-itr-banner-sub');
    const iconEl = document.getElementById('active-itr-banner-icon');

    const meta = {
      'ITR-1': { title: 'SAHAJ (Salaried & Pension Income)', sub: 'For resident individuals with salary, single property, and other sources (Form 16).', icon: 'bi-person-badge-fill' },
      'ITR-4': { title: 'SUGAM (Presumptive Business / Profession)', sub: 'Applicable for Section 44AD / 44ADA / 44AE presumptive taxpayers.', icon: 'bi-briefcase-fill' },
      'ITR-2': { title: 'ITR-2 (Capital Gains & Multiple Properties)', sub: 'For capital gains, multiple house properties, and foreign assets without business.', icon: 'bi-graph-up-arrow' },
      'ITR-3': { title: 'ITR-3 (Proprietary Business & Audit)', sub: 'For proprietary business with books of accounts, P&L, balance sheet, or Tax Audit.', icon: 'bi-calculator-fill' },
      'ITR-5': { title: 'ITR-5 (LLP & Partnership Firm)', sub: 'For Partnership Firms, Limited Liability Partnerships (LLPs), AOPs, and BOIs.', icon: 'bi-people-fill' },
      'ITR-6': { title: 'ITR-6 (Companies)', sub: 'For Private Limited and Public Limited Companies registered under Companies Act.', icon: 'bi-building-fill' },
      'ITR-7': { title: 'ITR-7 (Trusts & Institutions)', sub: 'For Charitable / Religious Trusts, Political Parties, Colleges, and NGOs.', icon: 'bi-bank2' }
    }[code] || { title: code, sub: 'Selected Income Tax Return Format', icon: 'bi-file-earmark-check-fill' };

    if (codeEl) codeEl.textContent = code;
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.sub;
    if (iconEl) iconEl.className = `bi ${meta.icon}`;
  }

  function nextStep() {
    if (!_validateStep(currentStep)) return;
    if (currentStep < TOTAL_STEPS) {
      currentStep++;
      _goToStep(currentStep);
    }
  }

  function prevStep() {
    if (currentStep > 1) {
      currentStep--;
      _goToStep(currentStep);
    }
  }

  function _goToStep(step, opts = {}) {
    if (!opts.skipValidation && step > currentStep) {
      // Validate intermediate steps before jumping forward
      for (let s = currentStep; s < step; s++) {
        if (!_validateStep(s)) return;
      }
    }
    currentStep = step;

    document.querySelectorAll('.wizard-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.step').forEach(s => {
      const n = parseInt(s.dataset.step);
      s.classList.remove('active', 'done');
      if (n === step) s.classList.add('active');
      if (n < step)  s.classList.add('done');
    });
    const panel = document.getElementById(`step-panel-${step}`);
    if (panel) panel.classList.add('active');

    const btnPrev = document.getElementById('btnPrev');
    if (btnPrev) btnPrev.style.display = step > 1 ? 'inline-flex' : 'none';

    const btnNext = document.getElementById('btnNext');
    if (btnNext) {
      if (step === 1) {
        btnNext.innerHTML = 'Proceed to Customer Details <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>';
        btnNext.style.display = 'inline-flex';
      } else if (step === TOTAL_STEPS) {
        btnNext.innerHTML = '';
        btnNext.style.display = 'none';
        _buildPreview();
      } else {
        btnNext.innerHTML = 'Next <i class="bi bi-chevron-right ms-1" aria-hidden="true"></i>';
        btnNext.style.display = 'inline-flex';
      }
    }

    if (step === 5) recalcIncome();
    if (!opts.silentDraft && !_isRestoringDraft) {
      if (step > 1) _wizardDraftDirty = true;
      _scheduleWorkspaceDraftSave();
    }
  }

  function _validateStep(step) {
    const errs = [];
    if (step === 1) {
      const formNo = _v('f-form-no');
      if (!formNo) {
        alert('Please select an ITR Return Format to proceed.');
        return false;
      }
      return true;
    }
    if (step === 2) {
      if (!_v('f-name'))   errs.push('Full Name');
      if (!_v('f-pan'))    errs.push('PAN');
      if (!_v('f-mobile')) errs.push('Mobile Number');
      if (!_v('f-address'))errs.push('Address');
      if (errs.length) { alert('Please fill: ' + errs.join(', ')); return false; }
      const pan = _v('f-pan');
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(pan)) { alert('Invalid PAN format! Example: ABCDE1234F'); return false; }
    }
    if (step === 3) {
      const isSalaried = _v('f-form-no') === 'ITR-1';
      if (isSalaried) {
        if (!_v('f-emp-name')) {
          const el = document.getElementById('f-emp-name');
          if (el) el.value = 'EMPLOYER (PRIVATE SECTOR)';
        }
      } else {
        if (!_v('f-nature')) { alert('Please select Nature of Business'); return false; }
      }
    }
    if (step === 4) {
      _syncBanks(); // Read DOM input values into banks array before validating
      const missing = banks.map((b, i) => {
        const errs = [];
        if (!b.name)      errs.push('Bank Name');
        if (!b.accountNo) errs.push('Account Number');
        if (!b.ifsc)      errs.push('IFSC Code');
        return errs.length ? `Bank ${i + 1}: ${errs.join(', ')}` : null;
      }).filter(Boolean);
      if (missing.length) {
        alert('Please complete the following:\n\n' + missing.join('\n'));
        return false;
      }
    }
    if (step === 5) {
      const isSalaried  = _v('f-form-no') === 'ITR-1';
      const salaryGross = parseFloat(_v('f-sal-gross')) || parseFloat(_v('f-salary-gross')) || 0;
      const total       = parseFloat(_v('f-income')) || 0;
      const stcg        = parseFloat(_v('f-stcg')) || 0;
      const ltcg        = parseFloat(_v('f-ltcg')) || 0;
      const pl          = parseFloat(_v('f-pl')) || 0;
      if (total <= 0 && salaryGross <= 0 && stcg <= 0 && ltcg <= 0 && pl <= 0) {
        alert('Please enter desired total annual income or salary details');
        return false;
      }
      if (isSalaried && salaryGross > 0 && total <= 0) {
        _setVal('f-income', salaryGross);
      } else if (total <= 0 && salaryGross > 0) {
        _setVal('f-income', salaryGross);
      }
    }
    return true;
  }

  function _v(id) {
    const el = document.getElementById(id);
    return el ? String(el.value !== undefined && el.value !== null ? el.value : '').trim() : '';
  }

  function _clearForm() {
    ['f-name','f-father','f-pan','f-dob','f-mobile','f-email','f-address','f-ward','f-income','f-sal-monthly','f-bname','f-emp-name','f-emp-tan','f-sal-gross','f-sal-ptax','f-sal-hra','f-sal-tds','f-sal-tds-sub'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const g = document.getElementById('f-gender'); if (g) g.value = 'Male';
    const s = document.getElementById('f-status'); if (s) s.value = 'Resident';
    const a = document.getElementById('f-ay');     if (a) a.value = '2026-27';
    const f = document.getElementById('f-filing'); if (f) f.value = '139(1)';
    const n = document.getElementById('f-nature'); if (n) n.value = '';
    const bc= document.getElementById('f-bcode'); if (bc) bc.value = '';
    const ec= document.getElementById('f-emp-cat'); if (ec) ec.value = 'Private';
  }

  // ── AIS / TIS / 26AS JSON Import ──────────────────────────
  function handleAisJsonUpload(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target.result;
        const json = JSON.parse(text);
        _applyAisData(json);
      } catch (err) {
        console.error('Error parsing AIS JSON:', err);
        alert('Could not parse the selected file as valid JSON. Please verify the file format.');
      } finally {
        if (event.target) event.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  function _applyAisData(data) {
    if (!data || typeof data !== 'object') {
      alert('Invalid JSON structure in imported file.');
      return;
    }

    // 1. PAN
    const pan = data.pan || data.taxpayerInfo?.pan || data.partA?.pan || data.taxpayerPan || data.panNumber || data.client?.pan || '';
    if (pan) _setVal('f-pan', String(pan).toUpperCase().trim());

    // 2. Name
    const name = data.name || data.taxpayerInfo?.name || data.taxpayerInfo?.taxpayerName || data.partA?.fullName || data.partA?.name || data.taxpayerName || data.client?.name || '';
    if (name) _setVal('f-name', String(name).toUpperCase().trim());

    // 3. Father's Name
    const father = data.father || data.fatherName || data.taxpayerInfo?.fatherName || data.client?.father || '';
    if (father) _setVal('f-father', String(father).toUpperCase().trim());

    // 4. Date of Birth
    let dob = data.dob || data.taxpayerInfo?.dob || data.taxpayerInfo?.dateOfBirth || data.partA?.dob || data.client?.dob || '';
    if (dob) {
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dob)) {
        const [d, m, y] = dob.split('/');
        dob = `${y}-${m}-${d}`;
      } else if (/^\d{2}-\d{2}-\d{4}$/.test(dob)) {
        const [d, m, y] = dob.split('-');
        dob = `${y}-${m}-${d}`;
      }
      _setVal('f-dob', dob);
    }

    // 5. Mobile & Email
    const mobile = data.mobile || data.taxpayerInfo?.mobile || data.partA?.mobile || data.client?.mobile || '';
    if (mobile) _setVal('f-mobile', String(mobile).replace(/[^0-9]/g, '').slice(-10));

    const email = data.email || data.taxpayerInfo?.email || data.partA?.email || data.client?.email || '';
    if (email) _setVal('f-email', String(email).trim());

    // 6. Address
    const address = data.address || data.taxpayerInfo?.address || data.partA?.address || data.client?.address || '';
    if (address) _setVal('f-address', String(address).trim());

    // 7. Assessment Year
    const ay = data.ay || data.assessmentYear || data.assYr || data.taxpayerInfo?.assessmentYear || '';
    if (ay) {
      const formattedAY = ay.includes('-') ? ay : (ay.length === 8 ? `${ay.slice(0,4)}-${ay.slice(6,8)}` : ay);
      _setSelect('f-ay', formattedAY);
    }

    // 8. Gross Salary
    let salary = 0;
    if (data.salary !== undefined) salary = Number(data.salary) || 0;
    else if (data.grossSalary !== undefined) salary = Number(data.grossSalary) || 0;
    else if (data.partB?.salary) {
      if (Array.isArray(data.partB.salary)) {
        salary = data.partB.salary.reduce((sum, item) => sum + (Number(item.grossSalary || item.amount || item.taxableAmount) || 0), 0);
      } else if (typeof data.partB.salary === 'number') {
        salary = data.partB.salary;
      }
    } else if (data.tdsOnSalary && Array.isArray(data.tdsOnSalary)) {
      salary = data.tdsOnSalary.reduce((sum, item) => sum + (Number(item.totalSalaryPaid || item.salary || item.amount) || 0), 0);
    }

    if (salary > 0) {
      selectedIncome.salary = true;
      const card = document.getElementById('toggle-salary');
      if (card) {
        card.classList.add('selected');
        const chk = card.querySelector('.itc-check');
        if (chk) chk.innerHTML = '<i class="bi bi-check-circle-fill"></i>';
      }
      _renderIncomeInputs();
      _setVal('f-sal-gross', salary);
      _setVal('f-salary-gross', salary);
      if (_v('f-form-no') === 'ITR-1') {
        const ay = _v('f-ay') || '2026-27';
        const regime = _v('f-regime') || 'New';
        const isOld = regime.toLowerCase() === 'old';
        const cfg = (typeof TaxEngine !== 'undefined') ? TaxEngine.getConfig(ay, { regime }) : {};
        const stdDed = Math.min(salary, cfg.stdDeduction || (isOld ? 50000 : 75000));
        const netSal = Math.max(0, Math.round(salary - stdDed));
        _setVal('f-income', netSal);
        _setVal('f-sal-monthly', Math.round(netSal / 12));
      }
    }

    // 9. Savings Bank Interest
    let savingsInt = 0;
    if (data.savingsInterest !== undefined) savingsInt = Number(data.savingsInterest) || 0;
    else if (data.partB?.interestSavings) {
      if (Array.isArray(data.partB.interestSavings)) {
        savingsInt = data.partB.interestSavings.reduce((sum, item) => sum + (Number(item.amount || item.interest) || 0), 0);
      }
    } else if (Array.isArray(data.partB?.tisDetails)) {
      data.partB.tisDetails.forEach(item => {
        if ((item.infoCode || '').toUpperCase().includes('INT-SB') || (item.infoDesc || '').toUpperCase().includes('SAVINGS')) {
          savingsInt += (Number(item.reportedAmount || item.amount) || 0);
        }
      });
    }

    if (savingsInt > 0) {
      _setVal('f-savings', savingsInt);
    }

    // 10. Business Turnover / Gross Receipts
    const turnover = Number(data.turnover || data.desiredIncome || data.grossReceipts || data.businessIncome || 0);
    if (turnover > 0) {
      _setVal('f-income', turnover);
    }

    // 11. TDS Deductor Matching
    if (Array.isArray(data.tdsEntries) || Array.isArray(data.tds?.entries) || Array.isArray(data.tdsOtherThanSalary)) {
      const entries = data.tdsEntries || data.tds?.entries || data.tdsOtherThanSalary;
      const deductors = DB.getAdmin().deductors || [];
      entries.forEach(e => {
        const tan = (e.tan || e.deductorTan || '').toUpperCase();
        if (!tan) return;
        const matchIdx = deductors.findIndex(d => d.tan.toUpperCase() === tan);
        if (matchIdx !== -1) {
          const card = document.querySelector(`.ded-card[data-value="${matchIdx}"]`);
          if (card) {
            card.classList.add('selected');
            const icon = card.querySelector('.ded-card-check i');
            if (icon) icon.className = 'bi bi-check-circle-fill';
          }
        }
      });
    }

    recalcIncome();
    showCloudToast('AIS / 26AS JSON imported successfully! Populated PAN, Name & Income fields.', 'success', 'AIS / TIS Import');
  }

  // ── Presumptive Taxation (44AD / 44ADA) ────────────────────
  function onPresumptiveSectionChange() {
    const sec = _v('f-presumptive-section') || '44AD';
    const is44ADA = sec === '44ADA';
    const sub = document.getElementById('panel-sec-sub');
    const infoText = document.getElementById('sec-info-text');
    if (sub) sub.textContent = is44ADA ? '(Section 44ADA - Professionals)' : '(Section 44AD - Business)';
    if (infoText) {
      infoText.innerHTML = is44ADA
        ? 'Under <strong>Section 44ADA (Professionals)</strong>, deemed profit is declared at <strong>50%</strong> of gross receipts. Gross receipts will be auto-calculated from your declared income.'
        : 'Under <strong>Section 44AD (Business)</strong>, profit is automatically declared at <strong>20%</strong> of turnover. Turnover will be auto-calculated from your declared business income.';
    }
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  // ── Nature of Business ─────────────────────────────────────
  function onNatureChange() {
    const sel = document.getElementById('f-nature');
    if (!sel) return;
    const opt = sel.options[sel.selectedIndex];
    const code = opt ? (opt.dataset.code || '') : '';
    const bcodeEl = document.getElementById('f-bcode');
    if (bcodeEl) bcodeEl.value = code;
  }

  // ── Form Number / Persona Change ───────────────────────────
  function onFormNumberChange() {
    const formNo = _v('f-form-no') || 'ITR-4';
    const isSalaried = formNo === 'ITR-1';

    // Step 3 indicator label in wizard header
    const stepLbl3 = document.getElementById('step-lbl-3') || document.getElementById('step-lbl-2');
    if (stepLbl3) stepLbl3.textContent = isSalaried ? 'Employment' : 'Business';

    // Step 3 panel header & fields
    const titleText = document.getElementById('step-2-title-text');
    const titleIcon = document.getElementById('step-2-icon');
    const secSub    = document.getElementById('panel-sec-sub');
    const salFields = document.getElementById('step-2-salary-fields');
    const bizFields = document.getElementById('step-2-business-fields');

    if (isSalaried) {
      if (titleText) titleText.textContent = 'Employer & Employment Details';
      if (titleIcon) titleIcon.className = 'bi bi-buildings-fill me-2';
      if (secSub) secSub.textContent = '(Form 16 / Salary Income)';
      if (salFields) salFields.style.display = 'block';
      if (bizFields) bizFields.style.display = 'none';

      // Step 5 panels & labels for Salaried
      const step4BizTds  = document.getElementById('step-4-business-tds');
      const step4SalTds  = document.getElementById('step-4-salary-tds');
      const salMoGroup   = document.getElementById('sal-monthly-group');
      const lblIncome    = document.getElementById('lbl-f-income');
      const helpIncome   = document.getElementById('help-f-income');
      const badgeSavings = document.getElementById('badge-savings');

      if (step4BizTds)  step4BizTds.style.display = 'none';
      if (step4SalTds)  step4SalTds.style.display = 'block';
      if (salMoGroup)   salMoGroup.style.display = 'block';
      if (lblIncome)    lblIncome.innerHTML = '<i class="bi bi-wallet2 me-1 text-primary"></i> Annual Net Taxable Salary (₹ / Year) <span class="required-mark">*</span>';
      if (helpIncome)   helpIncome.textContent = 'Auto-calculated as Monthly Net Salary × 12. Standard deduction & tax slabs apply on this annual figure.';
      const incInputSal = document.getElementById('f-income');
      if (incInputSal) incInputSal.placeholder = 'e.g. 720000 (Annual Net)';

      // Sync monthly <-> annual if one exists
      const rawAnn = parseFloat(_v('f-income')) || 0;
      const rawMo = parseFloat(_v('f-sal-monthly')) || 0;
      if (rawMo > 0 && rawAnn <= 0) {
        _setVal('f-income', Math.round(rawMo * 12));
      } else if (rawAnn > 0 && rawMo <= 0) {
        _setVal('f-sal-monthly', Math.round(rawAnn / 12));
      }

      if (badgeSavings) {
        badgeSavings.textContent = 'Optional';
        badgeSavings.className = 'itc-badge optional';
      }

      // Auto-configure income toggles for ITR-1
      selectedIncome.salary = true;
      selectedIncome.bs = false; // Balance sheet not applicable in ITR-1

      const salCard = document.getElementById('toggle-salary');
      if (salCard) {
        salCard.classList.add('selected');
        const chk = salCard.querySelector('.itc-check');
        if (chk) chk.innerHTML = '<i class="bi bi-check-circle-fill"></i>';
      }

      const badgeSalary = document.getElementById('badge-salary');
      if (badgeSalary) {
        badgeSalary.textContent = 'Mandatory';
        badgeSalary.className = 'itc-badge';
      }

      const bsCard = document.getElementById('toggle-bs');
      if (bsCard) {
        bsCard.classList.remove('selected');
        const chk = bsCard.querySelector('.itc-check');
        if (chk) chk.innerHTML = '<i class="bi bi-circle"></i>';
        const badge = document.getElementById('badge-bs');
        if (badge) {
          badge.textContent = 'Optional';
          badge.className = 'itc-badge optional';
        }
      }
    } else {
      if (titleText) titleText.textContent = 'Business / Profession Details';
      if (titleIcon) titleIcon.className = 'bi bi-briefcase-fill me-2';
      if (secSub) secSub.textContent = '(Section 44AD / 44ADA)';
      if (salFields) salFields.style.display = 'none';
      if (bizFields) bizFields.style.display = 'block';

      // Step 5 panels & labels for Business
      const step4BizTds  = document.getElementById('step-4-business-tds');
      const step4SalTds  = document.getElementById('step-4-salary-tds');
      const salMoGroup   = document.getElementById('sal-monthly-group');
      const lblIncome    = document.getElementById('lbl-f-income');
      const helpIncome   = document.getElementById('help-f-income');
      const badgeSavings = document.getElementById('badge-savings');
      const badgeSalary = document.getElementById('badge-salary');

      if (step4BizTds)  step4BizTds.style.display = 'block';
      if (step4SalTds)  step4SalTds.style.display = 'none';
      if (salMoGroup)   salMoGroup.style.display = 'none';
      if (lblIncome)    lblIncome.innerHTML = 'Desired Total Annual Income (₹) <span class="required-mark">*</span>';
      if (helpIncome)   helpIncome.textContent = 'This is the income that will appear on the final computation.';
      const incInputBiz = document.getElementById('f-income');
      if (incInputBiz) incInputBiz.placeholder = 'e.g. 850000';
      if (badgeSavings) {
        badgeSavings.textContent = 'Mandatory';
        badgeSavings.className = 'itc-badge';
      }
      if (badgeSalary) {
        badgeSalary.textContent = 'Optional';
        badgeSalary.className = 'itc-badge optional';
      }

      // Reset balance sheet to mandatory for ITR-4
      selectedIncome.bs = true;
      const bsCard = document.getElementById('toggle-bs');
      if (bsCard) {
        bsCard.classList.add('selected');
        const chk = bsCard.querySelector('.itc-check');
        if (chk) chk.innerHTML = '<i class="bi bi-check-circle-fill"></i>';
        const badge = document.getElementById('badge-bs');
        if (badge) {
          badge.textContent = 'Mandatory';
          badge.className = 'itc-badge';
        }
      }
    }

    _renderIncomeInputs();
    _renderBalanceSheet();
    recalcIncome();
    _syncItrCards(formNo);
  }

  // ── Deductors ──────────────────────────────────────────────
  function _getSelectedDeductors() {
    const admin = DB.getAdmin();
    const selectedCards = document.querySelectorAll('#f-deductor-container .ded-card.selected:not(.auto-card)');
    const list = [];
    selectedCards.forEach(card => {
      const idx = parseInt(card.dataset.value, 10);
      if (!isNaN(idx) && admin.deductors && admin.deductors[idx]) {
        list.push(admin.deductors[idx]);
      }
    });
    return list;
  }

  function onDeductorChange(el) {
    const container = document.getElementById('f-deductor-container');
    if (!container || !el) return;

    const isAuto = el.dataset.value === 'auto';

    if (isAuto) {
      container.querySelectorAll('.ded-card').forEach(c => {
        c.classList.remove('selected');
        const icon = c.querySelector('.ded-card-check i');
        if (icon) icon.className = 'bi bi-circle';
      });
      el.classList.add('selected');
      const autoIcon = el.querySelector('.ded-card-check i');
      if (autoIcon) autoIcon.className = 'bi bi-check-circle-fill';
    } else {
      const autoCard = container.querySelector('.ded-card.auto-card');
      if (autoCard) {
        autoCard.classList.remove('selected');
        const autoIcon = autoCard.querySelector('.ded-card-check i');
        if (autoIcon) autoIcon.className = 'bi bi-circle';
      }

      el.classList.toggle('selected');
      const icon = el.querySelector('.ded-card-check i');
      if (icon) {
        icon.className = el.classList.contains('selected') ? 'bi bi-check-circle-fill' : 'bi bi-circle';
      }

      const selectedCustom = container.querySelectorAll('.ded-card.selected:not(.auto-card)');
      if (selectedCustom.length === 0 && autoCard) {
        autoCard.classList.add('selected');
        const autoIcon = autoCard.querySelector('.ded-card-check i');
        if (autoIcon) autoIcon.className = 'bi bi-check-circle-fill';
      }
    }

    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  // ── Banks ──────────────────────────────────────────────────
  function _initBanks() {
    banks = [{ id: _uid(), name: '', accountNo: '', ifsc: '', type: 'SB', primary: true }];
    _renderBanks();
  }

  function addBank() {
    _syncBanks();
    banks.push({ id: _uid(), name: '', accountNo: '', ifsc: '', type: 'SB', primary: false });
    _renderBanks();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function removeBank(id) {
    if (banks.length <= 1) { alert('At least one bank account is required'); return; }
    _syncBanks();
    banks = banks.filter(b => b.id !== id);
    // Ensure one primary
    if (!banks.find(b => b.primary)) banks[0].primary = true;
    _renderBanks();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function setPrimary(id) {
    _syncBanks();
    banks.forEach(b => b.primary = (b.id === id));
    _renderBanks();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function _syncBanks() {
    banks.forEach(b => {
      b.name      = (document.getElementById(`bank-name-${b.id}`)?.value || '').trim().toUpperCase();
      b.accountNo = (document.getElementById(`bank-acc-${b.id}`)?.value  || '').trim().toUpperCase();
      b.ifsc      = (document.getElementById(`bank-ifsc-${b.id}`)?.value || '').trim().toUpperCase();
      b.type      = (document.getElementById(`bank-type-${b.id}`)?.value || 'SB');
    });
  }

  function _renderBanks() {
    const list = document.getElementById('bank-list');
    if (!list) return;
    list.innerHTML = banks.map((b, i) => `
      <div class="bank-card">
        <div class="bank-card-header">
          <span class="bank-badge">Bank ${i+1}</span>
          <div class="d-flex align-items-center gap-2">
            ${b.primary ? '<span class="bank-primary-badge">✓ Primary (Refund A/C)</span>' : `<button class="btn btn-outline-success btn-sm" onclick="App.setPrimary('${_esc(b.id)}')">Set Primary</button>`}
            <button class="btn btn-outline-danger btn-sm" onclick="App.removeBank('${_esc(b.id)}')"><i class="bi bi-trash"></i></button>
          </div>
        </div>
        <div class="row g-2">
          <div class="col-md-4">
            <input type="text" class="form-control text-uppercase" id="bank-name-${_esc(b.id)}" placeholder="Bank Name *" value="${_esc(b.name)}" oninput="App.syncBanks()" />
          </div>
          <div class="col-md-4">
            <input type="text" class="form-control text-uppercase font-monospace" id="bank-acc-${_esc(b.id)}" placeholder="Account Number *" value="${_esc(b.accountNo)}" oninput="App.syncBanks()" />
          </div>
          <div class="col-md-2">
            <input type="text" class="form-control text-uppercase font-monospace" id="bank-ifsc-${_esc(b.id)}" placeholder="IFSC *" value="${_esc(b.ifsc)}" maxlength="11" oninput="App.syncBanks()" />
          </div>
          <div class="col-md-2">
            <select class="form-select" id="bank-type-${_esc(b.id)}" onchange="App.syncBanks()">
              <option value="SB" ${b.type==='SB'?'selected':''}>Savings</option>
              <option value="CA" ${b.type==='CA'?'selected':''}>Current</option>
              <option value="OD" ${b.type==='OD'?'selected':''}>OD</option>
            </select>
          </div>
        </div>
      </div>
    `).join('');
  }

  // ── Income ─────────────────────────────────────────────────
  function toggleIncome(type) {
    const isSalaried = _v('f-form-no') === 'ITR-1';
    if (type === 'savings' && !isSalaried) return; // Mandatory for business, can toggle for salary
    if (type === 'bs' && !isSalaried) return; // Mandatory for business, can toggle for salary
    if (type === 'salary' && isSalaried) return; // Salary is mandatory for ITR-1, cannot toggle off
    selectedIncome[type] = !selectedIncome[type];
    const card = document.getElementById(`toggle-${type}`);
    if (card) {
      card.classList.toggle('selected', selectedIncome[type]);
      card.querySelector('.itc-check').innerHTML = selectedIncome[type]
        ? '<i class="bi bi-check-circle-fill"></i>'
        : '<i class="bi bi-circle"></i>';
    }
    if (type === 'bs') {
      _renderBalanceSheet();
    } else {
      _renderIncomeInputs();
    }
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function _renderIncomeInputs() {
    const container = document.getElementById('income-inputs');
    if (!container) return;

    const isSal = _v('f-form-no') === 'ITR-1';
    const savCard = document.getElementById('toggle-savings');
    if (savCard) {
      savCard.classList.toggle('selected', !!selectedIncome.savings);
      const chk = savCard.querySelector('.itc-check');
      if (chk) chk.innerHTML = selectedIncome.savings ? '<i class="bi bi-check-circle-fill"></i>' : '<i class="bi bi-circle"></i>';
    }

    let html = '';
    if (selectedIncome.savings) {
      html += `
        <div class="row g-3 mb-3">
          <div class="col-md-5">
            <label class="form-label">Savings Bank Interest (₹)</label>
            <div class="input-group">
              <span class="input-group-text">₹</span>
              <input type="number" class="form-control" id="f-savings" placeholder="Leave blank for auto / nil" oninput="App.recalcIncome()" />
            </div>
            <div class="form-text">Auto-generated for business; enter actual or leave blank for salaried</div>
          </div>
        </div>
      `;
    }
    if (selectedIncome.salary) {
      html += `
        <div class="p-3 mb-3 border rounded bg-surface-subtle">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="fw-bold mb-0 text-primary"><i class="bi bi-briefcase-fill me-1"></i> Salary Income Details (ITR-1 Sahaj Mode)</h6>
            <span class="badge bg-success-subtle text-success">Form 16 Part B</span>
          </div>
          <div class="row g-3">
            <div class="col-md-3">
              <label class="form-label fw-bold">Gross Salary u/s 17(1) (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-sal-gross" placeholder="e.g. 775000" oninput="App.onSalaryGrossInput()" />
              </div>
              <div class="form-text text-muted" style="font-size:0.75rem;">Auto = Net + Std Ded (₹75k/₹50k) + P-Tax. Edit directly if using Form 16.</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Professional Tax (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-sal-ptax" placeholder="e.g. 2400" oninput="App.recalcIncome()" />
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">HRA Received (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-sal-hra" placeholder="e.g. 60000" oninput="App.recalcIncome()" />
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">TDS on Salary (u/s 192) (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-sal-tds-sub" placeholder="e.g. 25000" oninput="App.onSalaryTdsSubInput()" />
              </div>
            </div>
          </div>
          <div class="row g-3 mt-2">
            <div class="col-md-3">
              <label class="form-label">Work Location (for HRA)</label>
              <select class="form-select" id="f-sal-hra-metro" onchange="App.recalcIncome()">
                <option value="metro">Metro City (50%)</option>
                <option value="non-metro" selected>Non-Metro (40%)</option>
              </select>
            </div>
            <div class="col-md-3">
              <label class="form-label">Rent Paid Annually (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-sal-rent" placeholder="e.g. 180000" oninput="App.recalcIncome()" />
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Employer NPS (80CCD-2) (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-sal-80ccd2" placeholder="e.g. 50000" oninput="App.recalcIncome()" />
              </div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Employer Category</label>
              <select class="form-select" id="f-sal-emp-cat" onchange="App.recalcIncome()">
                <option value="Private" selected>Private / Corporate</option>
                <option value="Central Govt">Central Government</option>
                <option value="State Govt">State Government</option>
                <option value="PSU">PSU</option>
                <option value="Pensioners">Pensioners</option>
                <option value="Others">Others</option>
              </select>
            </div>
          </div>
          <div class="form-text mt-1 text-muted">Standard Deduction of ₹75,000 (New Regime AY 25-26/26-27) or ₹50,000 (Old Regime) is auto-applied. HRA exemption (Old Regime): Min of Actual HRA, 50%/40% of Salary, Rent - 10% Salary. 80CCD(2) (New Regime): Up to 10% of Salary (14% for Central Govt).</div>
        </div>
      `;
    }
    if (selectedIncome.stcg) {
      html += `
        <div class="row g-3 mb-3">
          <div class="col-md-5">
            <label class="form-label">Short Term Capital Gain (111A) (₹)</label>
            <div class="input-group">
              <span class="input-group-text">₹</span>
              <input type="number" class="form-control" id="f-stcg" placeholder="e.g. 8000" oninput="App.recalcIncome()" />
            </div>
          </div>
        </div>
      `;
    }
    if (selectedIncome.ltcg) {
      html += `
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label">Long Term Capital Gain (112A) (₹)</label>
            <div class="input-group">
              <span class="input-group-text">₹</span>
              <input type="number" class="form-control" id="f-ltcg" placeholder="e.g. 150000" oninput="App.recalcIncome()" />
            </div>
            <div class="form-text">Budget 2024: Exemption up to ₹1,25,000 u/s 112A; balance taxed @ 12.5%</div>
          </div>
        </div>
      `;
    }
    if (selectedIncome.pl) {
      html += `
        <div class="row g-3 mb-3">
          <div class="col-md-5">
            <label class="form-label">P&amp;L / Other Income (₹)</label>
            <div class="input-group">
              <span class="input-group-text">₹</span>
              <input type="number" class="form-control" id="f-pl" placeholder="e.g. 35000" oninput="App.recalcIncome()" />
            </div>
          </div>
        </div>
      `;
    }
    if (selectedIncome.deductions) {
      html += `
        <div class="p-3 mb-3 border rounded bg-surface-subtle">
          <h6 class="fw-bold mb-2 text-success"><i class="bi bi-shield-check me-1"></i> Chapter VI-A Deductions (Applicable under Old Regime)</h6>
          <div class="row g-3">
            <div class="col-md-3">
              <label class="form-label">Section 80C (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-ded-80c" placeholder="Max 1,50,000" oninput="App.recalcIncome()" />
              </div>
              <div class="form-text">EPF, PPF, LIC, ELSS</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Section 80D (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-ded-80d" placeholder="Health Insurance" oninput="App.recalcIncome()" />
              </div>
              <div class="form-text">Mediclaim Self/Parents</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Section 80CCD(1B) (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-ded-80ccd" placeholder="Max 50,000" oninput="App.recalcIncome()" />
              </div>
              <div class="form-text">Additional NPS</div>
            </div>
            <div class="col-md-3">
              <label class="form-label">Section 80G (₹)</label>
              <div class="input-group">
                <span class="input-group-text">₹</span>
                <input type="number" class="form-control" id="f-ded-80g" placeholder="Donations" oninput="App.recalcIncome()" />
              </div>
              <div class="form-text">Eligible Donations</div>
            </div>
          </div>
        </div>
      `;
    }
    container.innerHTML = html;

    // Restore or sync current values into dynamically created inputs
    if (selectedIncome.salary) {
      const isSalaried = _v('f-form-no') === 'ITR-1';
      const topInc = parseFloat(_v('f-income')) || 0;
      const elGross = document.getElementById('f-sal-gross');
      if (elGross && !elGross.value && topInc > 0) {
        if (isSalaried) {
          const ay = _v('f-ay') || '2026-27';
          const regime = _v('f-regime') || 'New';
          const isOld = regime.toLowerCase() === 'old';
          const cfg = (typeof TaxEngine !== 'undefined') ? TaxEngine.getConfig(ay, { regime }) : {};
          const stdDed = cfg.stdDeduction || (isOld ? 50000 : 75000);
          const salaryPtax = parseFloat(_v('f-sal-ptax')) || 0;
          const salaryHra = isOld ? (parseFloat(_v('f-sal-hra')) || 0) : 0;
          elGross.value = Math.round(topInc + stdDed + salaryPtax + salaryHra);
        } else {
          elGross.value = topInc;
        }
      }

      const topTds = _v('f-sal-tds');
      const elTdsSub = document.getElementById('f-sal-tds-sub');
      if (elTdsSub && topTds && !elTdsSub.value) elTdsSub.value = topTds;
    }
  }

  function onMonthlySalaryInput() {
    const isSalaried = _v('f-form-no') === 'ITR-1';
    if (isSalaried) {
      const rawMonthly = document.getElementById('f-sal-monthly')?.value;
      const elIncome = document.getElementById('f-income');
      const elGross = document.getElementById('f-sal-gross');
      if (rawMonthly !== undefined && rawMonthly !== '' && !isNaN(rawMonthly)) {
        const monthlyVal = parseFloat(rawMonthly) || 0;
        const annualNet = monthlyVal > 0 ? Math.round(monthlyVal * 12) : 0;
        if (elIncome && elIncome.value !== String(annualNet)) elIncome.value = annualNet ? annualNet : '';

        const ay = _v('f-ay') || '2026-27';
        const taxRegime = _v('f-regime') || 'New';
        const isOld = taxRegime.toLowerCase() === 'old';
        const cfg = (typeof TaxEngine !== 'undefined') ? TaxEngine.getConfig(ay, { regime: taxRegime }) : {};
        const stdDed = cfg.stdDeduction || (isOld ? 50000 : 75000);
        const salaryPtax = parseFloat(_v('f-sal-ptax')) || 0;
        const salaryHra = isOld ? (parseFloat(_v('f-sal-hra')) || 0) : 0;
        const grossVal = annualNet > 0 ? Math.round(annualNet + stdDed + salaryPtax + salaryHra) : '';
        if (elGross && elGross.value !== String(grossVal)) elGross.value = grossVal;
      } else {
        if (elIncome) elIncome.value = '';
        if (elGross) elGross.value = '';
      }
    }
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function onMainIncomeInput() {
    const isSalaried = _v('f-form-no') === 'ITR-1';
    if (isSalaried) {
      const rawNet = document.getElementById('f-income')?.value;
      const elSal = document.getElementById('f-sal-gross');
      const elMonthly = document.getElementById('f-sal-monthly');
      if (rawNet !== undefined && rawNet !== '' && !isNaN(rawNet)) {
        const netVal = parseFloat(rawNet) || 0;
        if (elMonthly) {
          const monthlyVal = netVal > 0 ? Math.round(netVal / 12) : '';
          if (elMonthly.value !== String(monthlyVal)) elMonthly.value = monthlyVal;
        }
        if (elSal) {
          const ay = _v('f-ay') || '2026-27';
          const taxRegime = _v('f-regime') || 'New';
          const isOld = taxRegime.toLowerCase() === 'old';
          const cfg = (typeof TaxEngine !== 'undefined') ? TaxEngine.getConfig(ay, { regime: taxRegime }) : {};
          const stdDed = cfg.stdDeduction || (isOld ? 50000 : 75000);
          const salaryPtax = parseFloat(_v('f-sal-ptax')) || 0;
          const salaryHra = isOld ? (parseFloat(_v('f-sal-hra')) || 0) : 0;
          const grossVal = netVal > 0 ? Math.round(netVal + stdDed + salaryPtax + salaryHra) : '';
          if (elSal.value !== String(grossVal)) elSal.value = grossVal;
        }
      } else {
        if (elMonthly) elMonthly.value = '';
        if (elSal) elSal.value = '';
      }
    }
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function onSalaryGrossInput() {
    const isSalaried = _v('f-form-no') === 'ITR-1';
    if (isSalaried) {
      const rawGross = document.getElementById('f-sal-gross')?.value;
      const elInc = document.getElementById('f-income');
      const elMonthly = document.getElementById('f-sal-monthly');
      if (rawGross !== undefined && rawGross !== '' && !isNaN(rawGross)) {
        const grossVal = parseFloat(rawGross) || 0;
        const ay = _v('f-ay') || '2026-27';
        const taxRegime = _v('f-regime') || 'New';
        const isOld = taxRegime.toLowerCase() === 'old';
        const cfg = (typeof TaxEngine !== 'undefined') ? TaxEngine.getConfig(ay, { regime: taxRegime }) : {};
        const stdDed = Math.min(grossVal, cfg.stdDeduction || (isOld ? 50000 : 75000));
        const salaryPtax = parseFloat(_v('f-sal-ptax')) || 0;
        const salaryHra = isOld ? (parseFloat(_v('f-sal-hra')) || 0) : 0;
        const netVal = Math.max(0, Math.round(grossVal - stdDed - salaryPtax - salaryHra));
        if (elInc && elInc.value !== String(netVal)) elInc.value = netVal;
        if (elMonthly) {
          const monthlyVal = (grossVal > 0 && netVal > 0) ? Math.round(netVal / 12) : '';
          if (elMonthly.value !== String(monthlyVal)) elMonthly.value = monthlyVal;
        }
      } else {
        if (elInc) elInc.value = '';
        if (elMonthly) elMonthly.value = '';
      }
    }
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function onSalaryTdsInput() {
    const v = document.getElementById('f-sal-tds')?.value || '';
    const elSub = document.getElementById('f-sal-tds-sub');
    if (elSub && elSub.value !== v) elSub.value = v;
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function onSalaryTdsSubInput() {
    const v = document.getElementById('f-sal-tds-sub')?.value || '';
    const elTop = document.getElementById('f-sal-tds');
    if (elTop && elTop.value !== v) elTop.value = v;
    recalcIncome();
    if (!_isRestoringDraft) { _wizardDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function autoMatchSalaryTDS() {
    const data = _buildComputationData();
    const tax = data.computation?.totalTaxPayable || 0;
    _setVal('f-sal-tds', tax);
    const elSub = document.getElementById('f-sal-tds-sub');
    if (elSub) elSub.value = tax;
    recalcIncome();
    if (typeof showCloudToast === 'function') {
      showCloudToast(`TDS set to match tax liability: ₹ ${tax.toLocaleString('en-IN')}`, 'success', 'TDS Matched');
    }
  }

  function recalcIncome() {
    const isSalaried = (_v('f-form-no') === 'ITR-1');
    let total        = parseFloat(_v('f-income'))     || 0;
    let salaryGross  = parseFloat(_v('f-sal-gross'))  || 0;
    const salaryPtax = parseFloat(_v('f-sal-ptax'))   || 0;
    const salaryHra  = parseFloat(_v('f-sal-hra'))    || 0;
    const stcg       = parseFloat(_v('f-stcg'))       || 0;
    const ltcg       = parseFloat(_v('f-ltcg'))       || 0;
    const pl         = parseFloat(_v('f-pl'))         || 0;
    const ded80c     = parseFloat(_v('f-ded-80c'))    || 0;
    const ded80d     = parseFloat(_v('f-ded-80d'))    || 0;
    const ded80ccd   = parseFloat(_v('f-ded-80ccd'))  || 0;
    const ded80g     = parseFloat(_v('f-ded-80g'))    || 0;

    const ay         = _v('f-ay') || '2026-27';
    const taxRegime  = _v('f-regime') || 'New';
    const isOld      = taxRegime.toLowerCase() === 'old';
    const admin      = DB.getAdmin();
    let savings      = 0;

    // Salary Standard Deduction - Use centralized logic from TaxEngine
    const cfg = TaxEngine.getConfig(ay, { regime: taxRegime });
    const stdDedBase = cfg.stdDeduction || (isOld ? 50000 : 75000);

    // For ITR-1: sync desired income & gross salary
    if (isSalaried) {
      if (salaryGross <= 0 && total > 0) {
        salaryGross = Math.round(total + stdDedBase + salaryPtax + (isOld ? salaryHra : 0));
        const elSal = document.getElementById('f-sal-gross');
        if (elSal && elSal.value !== String(salaryGross)) elSal.value = salaryGross;
      } else if (salaryGross > 0 && total <= 0) {
        const stdDedAmtCur = Math.min(salaryGross, stdDedBase);
        total = Math.max(0, Math.round(salaryGross - stdDedAmtCur - salaryPtax - (isOld ? salaryHra : 0)));
        const elInc = document.getElementById('f-income');
        if (elInc && elInc.value !== String(total)) elInc.value = total;
      }
      // If user provided savings, use it. If not selected or left blank, default to 0 for salaried
      if (selectedIncome.savings) {
        const rawSavings = _v('f-savings');
        savings = rawSavings !== '' ? (parseFloat(rawSavings) || 0) : 0;
      } else {
        savings = 0;
      }
    } else {
      const rawSavings = _v('f-savings');
      savings = parseFloat(rawSavings) || 0;
      if (!savings || savings <= 0) {
        savings = InterestEngine.autoGenerate(total, { minInterest: admin.intMin || 1200, maxInterest: admin.intMax || 8000 });
      }
    }

    const stdDedAmt = Math.min(salaryGross, cfg.stdDeduction || (isOld ? 50000 : 75000));
    const netSalary = Math.max(0, salaryGross - stdDedAmt - salaryPtax - (isOld ? salaryHra : 0));

    // Business Income from 44AD / 44ADA (Strictly 0 for Salaried ITR-1)
    const business = isSalaried ? 0 : Math.max(0, total - savings - stcg - ltcg - pl - netSalary);

    // Live Old vs New Regime Comparator
    if (typeof TaxEngine !== 'undefined' && TaxEngine.compareRegimes) {
      const cmp = TaxEngine.compareRegimes({
        ay,
        businessIncome: business,
        savingsInterest: savings,
        salaryGross,
        salaryPtax,
        salaryHra,
        stcg,
        ltcg,
        pl,
        deduction80C: ded80c,
        deduction80D: ded80d,
        deduction80CCD1B: ded80ccd,
        deduction80G: ded80g,
      });

      const taxNewEl = document.getElementById('regime-tax-new');
      const taxOldEl = document.getElementById('regime-tax-old');
      const pillEl   = document.getElementById('regime-savings-pill');
      const badgeEl  = document.getElementById('regime-recommend-badge');
      const boxNew   = document.getElementById('regime-box-new');
      const boxOld   = document.getElementById('regime-box-old');

      if (taxNewEl) taxNewEl.textContent = '₹ ' + Math.round(cmp.taxNew).toLocaleString('en-IN');
      if (taxOldEl) taxOldEl.textContent = '₹ ' + Math.round(cmp.taxOld).toLocaleString('en-IN');

      if (pillEl) {
        if (cmp.isEqual) {
          pillEl.textContent = 'Equal Tax (₹ 0)';
          pillEl.className = 'badge bg-secondary py-1 px-2 text-wrap';
        } else {
          pillEl.textContent = `Save ₹ ${Math.round(cmp.savings).toLocaleString('en-IN')} (${cmp.recommended})`;
          pillEl.className = 'badge bg-success py-1 px-2 text-wrap';
        }
      }

      if (badgeEl) {
        badgeEl.textContent = `${cmp.recommended} Regime Recommended`;
        badgeEl.className = cmp.recommended === 'New' ? 'badge bg-warning text-dark fw-bold' : 'badge bg-success text-white fw-bold';
      }

      if (boxNew && boxOld) {
        boxNew.classList.toggle('regime-active-glow', taxRegime === 'New');
        boxOld.classList.toggle('regime-active-glow', taxRegime === 'Old');
      }
    }

    // Update Live Breakdown
    const brkSalMoRow    = document.getElementById('brk-sal-monthly-row');
    const brkSalMo       = document.getElementById('brk-sal-monthly');
    const monthlyNet     = parseFloat(_v('f-sal-monthly')) || (netSalary > 0 ? Math.round(netSalary / 12) : 0);
    if (brkSalMoRow && brkSalMo) {
      brkSalMoRow.style.display = (isSalaried && (monthlyNet > 0 || salaryGross > 0 || total > 0)) ? 'flex' : 'none';
      brkSalMo.textContent = '₹ ' + Math.round(monthlyNet).toLocaleString('en-IN') + ' / mo';
    }

    const brkSalGrossRow = document.getElementById('brk-sal-gross-row');
    const brkSalGross    = document.getElementById('brk-sal-gross');
    const brkSalStdRow   = document.getElementById('brk-sal-std-row');
    const brkSalStd      = document.getElementById('brk-sal-std');
    const brkSalary      = document.getElementById('brk-salary');
    const brkSalaryRow   = document.getElementById('brk-salary-row');

    if (brkSalGrossRow && brkSalGross) {
      brkSalGrossRow.style.display = (salaryGross > 0 || isSalaried) ? 'flex' : 'none';
      brkSalGross.textContent = '₹ ' + Math.round(salaryGross).toLocaleString('en-IN');
    }
    if (brkSalStdRow && brkSalStd) {
      brkSalStdRow.style.display = (salaryGross > 0 || isSalaried) ? 'flex' : 'none';
      brkSalStd.textContent = '- ₹ ' + Math.round(stdDedAmt).toLocaleString('en-IN');
    }
    if (brkSalaryRow && brkSalary) {
      brkSalaryRow.style.display = (salaryGross > 0 || isSalaried) ? 'flex' : 'none';
      brkSalary.textContent = '₹ ' + Math.round(netSalary).toLocaleString('en-IN');
    }

    const brkBizRow = document.getElementById('brk-business-row');
    const brkBiz = document.getElementById('brk-business');
    if (brkBiz) {
      brkBiz.textContent = '₹ ' + Math.round(business).toLocaleString('en-IN');
      if (brkBizRow) {
        brkBizRow.style.display = isSalaried ? 'none' : 'flex';
      }
    }

    const brkSavRow = document.getElementById('brk-savings-row');
    const brkSavings = document.getElementById('brk-savings');
    if (brkSavings) {
      brkSavings.textContent = '₹ ' + Math.round(savings).toLocaleString('en-IN');
      if (brkSavRow) {
        brkSavRow.style.display = (savings > 0 || !isSalaried) ? 'flex' : 'none';
      }
    }

    const stcgRow = document.getElementById('brk-stcg-row');
    const ltcgRow = document.getElementById('brk-ltcg-row');
    const plRow   = document.getElementById('brk-pl-row');
    const dedRow  = document.getElementById('brk-deductions-row');

    if (stcgRow) {
      stcgRow.style.display = stcg > 0 ? 'flex' : 'none';
      const el = document.getElementById('brk-stcg');
      if (el) el.textContent = '₹ ' + stcg.toLocaleString('en-IN');
    }

    if (ltcgRow) {
      ltcgRow.style.display = ltcg > 0 ? 'flex' : 'none';
      const el = document.getElementById('brk-ltcg');
      if (el) el.textContent = '₹ ' + ltcg.toLocaleString('en-IN');
    }

    if (plRow) {
      plRow.style.display = pl > 0 ? 'flex' : 'none';
      const el = document.getElementById('brk-pl');
      if (el) el.textContent = '₹ ' + pl.toLocaleString('en-IN');
    }

    // Deductions row
    const totalDeds = isOld ? (ded80c + ded80d + ded80ccd + ded80g) : 0;
    if (dedRow) {
      dedRow.style.display = (isOld && totalDeds > 0) ? 'flex' : 'none';
      const el = document.getElementById('brk-deductions');
      if (el) el.textContent = '- ₹ ' + Math.round(totalDeds).toLocaleString('en-IN');
    }

    const netTaxable = Math.max(0, (business + savings + netSalary + stcg + ltcg + pl) - totalDeds);
    document.getElementById('brk-total').textContent = '₹ ' + Math.round(netTaxable).toLocaleString('en-IN');
  }

  function applyTaxRegime(regime) {
    const el = document.getElementById('f-regime');
    if (el) el.value = regime;
    const isSalaried = (_v('f-form-no') === 'ITR-1');
    if (isSalaried) {
      const total = parseFloat(_v('f-income')) || 0;
      if (total > 0) {
        const ay = _v('f-ay') || '2026-27';
        const isOld = regime.toLowerCase() === 'old';
        const cfg = (typeof TaxEngine !== 'undefined') ? TaxEngine.getConfig(ay, { regime }) : {};
        const stdDed = cfg.stdDeduction || (isOld ? 50000 : 75000);
        const salaryPtax = parseFloat(_v('f-sal-ptax')) || 0;
        const salaryHra = isOld ? (parseFloat(_v('f-sal-hra')) || 0) : 0;
        const grossVal = Math.round(total + stdDed + salaryPtax + salaryHra);
        const elSal = document.getElementById('f-sal-gross');
        if (elSal) elSal.value = grossVal;
      }
    }
    recalcIncome();
    showCloudToast(`Switched to ${regime} Tax Regime`, 'info');
  }

  // ── Balance Sheet ────────────────────────────────────────
  function _renderBalanceSheet() {
    const container = document.getElementById('balance-sheet-inputs');
    if (!container) return;

    if (!selectedIncome.bs) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    container.style.display = 'block';
    container.innerHTML = `
      <div class="bs-wrapper">
        <div class="bs-header">
          <h6 class="section-sub-heading" style="margin-bottom:0"><i class="bi bi-balance-scale me-2"></i>Balance Sheet (Estimated — As on 31st March)</h6>
          <div class="bs-actions">
            <button type="button" class="btn btn-sm btn-outline-primary" onclick="App.autoGenerateBS()"><i class="bi bi-magic me-1"></i>Auto-generate</button>
            <span class="bs-status" id="bal-status"></span>
          </div>
        </div>
        <div class="bs-grid">
          <div class="bs-col">
            <div class="bs-col-header">Assets</div>
            <div class="bs-field"><label>Cash in Hand</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-cash" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Bank Balance</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-bank" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Stock-in-Trade</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-stock" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Debtors</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-debtors" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Fixed Assets</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-fixed" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-total"><span>Total Assets</span><span id="bal-total-assets">₹ 0</span></div>
          </div>
          <div class="bs-col">
            <div class="bs-col-header">Liabilities &amp; Capital</div>
            <div class="bs-field"><label>Capital Account</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-capital" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Provision for Tax</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-provtax" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Creditors</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-creditors" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Loan / Borrowings</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-loan" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-field"><label>Net Profit</label><div class="input-group input-group-sm"><span class="input-group-text">₹</span><input type="number" class="form-control bs-input" id="bal-netprofit" value="0" oninput="App.recalcBS()" /></div></div>
            <div class="bs-total"><span>Total Liabilities</span><span id="bal-total-liabilities">₹ 0</span></div>
          </div>
        </div>
      </div>
    `;
    recalcBS();
  }

  function autoGenerateBS() {
    const total   = parseFloat(_v('f-income')) || 0;
    const stcg    = parseFloat(_v('f-stcg'))   || 0;
    const pl      = parseFloat(_v('f-pl'))      || 0;
    const admin   = DB.getAdmin();
    let savings   = parseFloat(_v('f-savings')) || 0;
    if (!savings || savings <= 0) {
      savings = InterestEngine.autoGenerate(total, { minInterest: admin.intMin || 1200, maxInterest: admin.intMax || 8000 });
    }
    const businessIncome = Math.max(0, total - savings - stcg - pl);
    const presumptiveSection = _v('f-presumptive-section') || '44AD';
    const is44ADA = presumptiveSection === '44ADA';
    const profitPct = is44ADA ? 50 : (admin.profitPct || 20);
    const turnover = profitPct > 0 ? Math.round(businessIncome / (profitPct / 100)) : 0;
    const ay = _v('f-ay') || '2026-27';
    const taxRegime = _v('f-regime') || 'New';
    const natureOfBiz = _v('f-nature');

    // Compute accurate tax liability for Provision for Tax
    const selectedDeductors = _getSelectedDeductors();
    const tdsData = TDSEngine.generate(turnover, natureOfBiz, {
      rate194H: admin.rate194H,
      rate194C: admin.rate194C,
      selectedDeductors: selectedDeductors,
    }, banks, ay, presumptiveSection);

    const comp = TaxEngine.compute({
      ay,
      businessIncome,
      savingsInterest: savings,
      stcg,
      pl,
      tds: tdsData.totalTDS,
      presumptiveSection,
      adminOverrides: { regime: taxRegime },
    });

    const taxLiability = (comp && comp.taxDue != null && comp.taxDue > 0)
      ? comp.taxDue
      : ((comp && comp.taxTotal != null && comp.taxTotal > 0) ? comp.taxTotal : 0);

    const isService = (natureOfBiz && natureOfBiz.toLowerCase().includes('service')) || is44ADA;

    // 1. Net Profit MUST match the declared business profit from P&L statement
    const netprofit = businessIncome;
    const provTax = Math.round(taxLiability);
    const loan = 0;

    // 2. Varied Capital Account & Creditors (Dynamic on every click)
    const openingCapital = Math.round(turnover * (0.15 + Math.random() * 0.08));
    const drawings = Math.round(netprofit * (0.32 + Math.random() * 0.12));
    const capital = Math.max(50000, Math.round(openingCapital - drawings + turnover * (0.03 + Math.random() * 0.04)));
    const creditors = Math.max(25000, Math.round(turnover * (isService ? (0.05 + Math.random() * 0.04) : (0.07 + Math.random() * 0.05))));

    const totalLiabilities = capital + provTax + creditors + loan + netprofit;

    // 3. Varied Healthy Operational Assets (Dynamic on every click)
    const bankBal = (banks || []).reduce((s, b) => s + (parseFloat(b.balance) || 0), 0);
    let bank = bankBal > 0 ? bankBal : Math.round(Math.max(40000, turnover * (isService ? (0.09 + Math.random() * 0.06) : (0.06 + Math.random() * 0.05))) / 100) * 100;
    const cash = Math.round(Math.max(15000, turnover * (0.012 + Math.random() * 0.015)) / 100) * 100;
    const fixed = Math.round(Math.max(30000, turnover * (isService ? (0.06 + Math.random() * 0.04) : (0.05 + Math.random() * 0.03))) / 100) * 100;
    const stock = Math.round(Math.max(15000, turnover * (isService ? (0.03 + Math.random() * 0.03) : (0.13 + Math.random() * 0.06))) / 100) * 100;

    // Debtors absorbs the balancing difference to guarantee exact balance
    let debtors = totalLiabilities - (cash + bank + stock + fixed);
    if (debtors < 25000) {
      debtors = Math.round(turnover * 0.15);
      bank = totalLiabilities - (cash + stock + fixed + debtors);
    }

    const assets = { cash, bank, stock, debtors, fixed };
    const liabilities = { capital, provtax: provTax, creditors, loan, netprofit };

    const el = (id, v) => {
      const e = document.getElementById(id);
      if (e) {
        e.value = v;
        e.classList.remove('bs-pulse');
        void e.offsetWidth; // trigger reflow for animation
        e.classList.add('bs-pulse');
      }
    };
    el('bal-cash', assets.cash);
    el('bal-bank', assets.bank);
    el('bal-stock', assets.stock);
    el('bal-debtors', assets.debtors);
    el('bal-fixed', assets.fixed);
    el('bal-capital', liabilities.capital);
    el('bal-provtax', liabilities.provtax);
    el('bal-creditors', liabilities.creditors);
    el('bal-loan', liabilities.loan);
    el('bal-netprofit', liabilities.netprofit);

    recalcBS();
  }

  function recalcBS() {
    const g = (id) => parseFloat(document.getElementById(id)?.value) || 0;
    const totalAssets = g('bal-cash') + g('bal-bank') + g('bal-stock') + g('bal-debtors') + g('bal-fixed');
    const totalLiab = g('bal-capital') + g('bal-provtax') + g('bal-creditors') + g('bal-loan') + g('bal-netprofit');

    const fmtINR = (n) => '₹ ' + Math.round(n).toLocaleString('en-IN');
    const tA = document.getElementById('bal-total-assets');
    const tL = document.getElementById('bal-total-liabilities');
    if (tA) tA.textContent = fmtINR(totalAssets);
    if (tL) tL.textContent = fmtINR(totalLiab);

    const status = document.getElementById('bal-status');
    if (status) {
      if (totalAssets === totalLiab) {
        status.innerHTML = '<i class="bi bi-check-circle-fill text-success"></i> Balanced';
        status.className = 'bs-status balanced';
      } else {
        const diff = Math.abs(totalAssets - totalLiab);
        status.innerHTML = `<i class="bi bi-exclamation-triangle-fill text-warning"></i> Diff: ${fmtINR(diff)}`;
        status.className = 'bs-status unbalanced';
      }
    }
  }

  function _getBalanceSheet() {
    if (!selectedIncome.bs) return null;
    const g = (id) => parseFloat(document.getElementById(id)?.value) || 0;
    return {
      assets: { cash: g('bal-cash'), bank: g('bal-bank'), stock: g('bal-stock'), debtors: g('bal-debtors'), fixed: g('bal-fixed') },
      liabilities: { capital: g('bal-capital'), provtax: g('bal-provtax'), creditors: g('bal-creditors'), loan: g('bal-loan'), netprofit: g('bal-netprofit') },
    };
  }

  // ── Report rendering & print ────────────────────────────────
  function _renderReportHTML(data) {
    const d = data || activePrintData || _buildComputationData();
    activePrintData = d;
    let html = '';
    if (selectedReport === 'ack') {
      html = ReportAck.generate(d);
    } else if (selectedReport === 'modern') {
      html = ReportModern.generate(d);
    } else {
      html = ReportClassic.generate(d);
    }

    const body = document.getElementById('reportBody');
    if (body) body.innerHTML = html;

    const printArea = document.getElementById('print-area');
    if (printArea) printArea.innerHTML = html;

    const titleEl = document.getElementById('reportModalTitle');
    if (titleEl) {
      if (selectedReport === 'ack') {
        titleEl.innerHTML = '<i class="bi bi-file-earmark-check-fill me-2 text-primary" aria-hidden="true"></i>Income Tax Return Acknowledgement (ITR-V)';
      } else {
        titleEl.innerHTML = '<i class="bi bi-file-earmark-text-fill me-2" aria-hidden="true"></i>Income Tax Computation';
      }
    }

    return html;
  }

  function _bindReportModal() {
    const modalEl = document.getElementById('reportModal');
    if (!modalEl) return;
    
    modalEl.addEventListener('hidden.bs.modal', () => {
      _cleanupModalBackdrops();
    });

    window.addEventListener('afterprint', () => {
      const printArea = document.getElementById('print-area');
      if (printArea) {
        printArea.style.display = 'none';
        printArea.style.position = 'absolute';
        printArea.style.left = '-9999px';
        printArea.style.width = '';
      }
    });
  }

  function _cleanupModalBackdrops() {
    document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }

  function triggerPrint() {
    _renderReportHTML(activePrintData);
    const printArea = document.getElementById('print-area');
    if (printArea) {
      printArea.style.display = 'block';
      printArea.style.position = 'static';
      printArea.style.left = '0';
      printArea.style.width = '100%';
    }

    // Set filename: NAME_AY_Computation or NAME_AY_ITR_Acknowledgement
    const d = activePrintData || {};
    const clientName = ((d.client && d.client.name) || 'CLIENT').toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const ay = (d.client && d.client.ay) || 'AY';
    const suffix = selectedReport === 'ack' ? 'ITR_Acknowledgement' : 'Computation';
    const prevTitle = document.title;
    document.title = `${clientName}_${ay}_${suffix}`;

    setTimeout(() => {
      window.print();
      document.title = prevTitle;
      if (printArea) {
        printArea.style.display = 'none';
        printArea.style.position = 'absolute';
        printArea.style.left = '-9999px';
        printArea.style.width = '';
      }
    }, 200);
  }

  function downloadReportPdf() {
    const d = activePrintData || _buildComputationData();
    if (!d || !d.client) {
      alert('No report content available to export.');
      return;
    }
    const pan = ((d.client && d.client.pan) || 'CLIENT').toUpperCase();
    const ay = ((d.client && d.client.ay) || 'AY').replace(/[^a-zA-Z0-9]/g, '-');
    const repType = selectedReport === 'ack' ? 'ITR_Ack' : (selectedReport === 'modern' ? 'Computation_Modern' : 'Computation_Classic');
    const filename = `${pan}_${ay}_${repType}.pdf`;

    if (typeof html2pdf === 'undefined') {
      alert('PDF generation library is loading or unavailable. Using standard print dialog.');
      triggerPrint();
      return;
    }

    // IMPORTANT: never render from #reportBody — it lives inside a
    // scrollable modal, so html2canvas clips everything below the fold.
    // Render the full report into a static (non-positioned) source node
    // inside an off-screen wrapper. The wrapper is NOT passed to
    // html2pdf, so its off-screen position cannot affect the capture.
    _renderReportHTML(d);
    const printArea = document.getElementById('print-area');
    if (!printArea || !printArea.firstElementChild) {
      alert('No report content available to export.');
      return;
    }

    const sandbox = document.createElement('div');
    sandbox.id = 'pdf-export-sandbox';
    sandbox.style.cssText = 'position:absolute; left:-10000px; top:0; width:210mm; z-index:-1; background:#fff;';

    const source = document.createElement('div');
    source.className = 'pdf-export';
    source.style.cssText = 'background:#fff;';
    source.innerHTML = printArea.innerHTML;
    sandbox.appendChild(source);
    document.body.appendChild(sandbox);

    // ITR-V is calibrated for authentic A4 page margins (10mm top/bottom, 9mm left/right);
    // Modern uses the legacy global margin; Classic gets the wider, comfortable safe area.
    const pageMargin = selectedReport === 'ack' ? [10, 9, 10, 9]
      : selectedReport === 'modern' ? [8, 6, 8, 6]
      : [14, 12, 14, 12];

    const opt = {
      margin:       pageMargin,
      filename:     filename,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  {
        scale: 2,
        useCORS: true,
        letterRendering: true,
        scrollX: 0,
        scrollY: 0,
        backgroundColor: '#ffffff'
      },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
      pagebreak:    { mode: ['css', 'legacy'], before: [], after: [], avoid: ['.rpt-keep', 'tr'] }
    };

    showCloudToast('Generating PDF document...', 'info');
    html2pdf().set(opt).from(source).save().then(() => {
      showCloudToast('PDF downloaded successfully!', 'success');
    }).catch(err => {
      console.error('PDF generation error:', err);
      alert('Could not generate PDF directly. Falling back to print.');
      triggerPrint();
    }).finally(() => {
      sandbox.remove();
    });
  }

  function shareWhatsApp() {
    const d = activePrintData || _buildComputationData();
    const client = d.client || {};
    const comp = d.computation || {};
    const name = client.name || 'Valued Client';
    const pan = client.pan || '—';
    const ay = client.ay || '—';
    const totalIncome = (comp.totalIncome || 0).toLocaleString('en-IN');
    const taxPayable = comp.taxPayable || 0;
    const refund = comp.refund || 0;
    const taxStatus = refund > 0 
      ? `Refund Due: ₹${refund.toLocaleString('en-IN')}` 
      : (taxPayable > 0 ? `Tax Payable: ₹${taxPayable.toLocaleString('en-IN')}` : `Tax Payable: Nil`);
    const ackNo = client.ackNo ? `\n• Ack No: ${client.ackNo}` : '';
    const mobile = (client.mobile || '').replace(/[^0-9]/g, '');

    const text = `*SS INFOTECH – Tax Computation Summary*
Dear ${name},
Here is your Income Tax summary for *A.Y. ${ay}*:
• PAN: *${pan}*
• Gross Total Income: *₹${totalIncome}*
• Status: *${taxStatus}*${ackNo}

Thank you for choosing SS INFOTECH for your Tax Compliance services.`;

    const encodedText = encodeURIComponent(text);
    const waUrl = mobile && mobile.length >= 10 
      ? `https://api.whatsapp.com/send?phone=91${mobile.slice(-10)}&text=${encodedText}` 
      : `https://api.whatsapp.com/send?text=${encodedText}`;

    window.open(waUrl, '_blank');
  }

  function shareEmail() {
    const d = activePrintData || _buildComputationData();
    const client = d.client || {};
    const comp = d.computation || {};
    const name = client.name || 'Valued Client';
    const pan = client.pan || '—';
    const ay = client.ay || '—';
    const email = client.email || '';
    const totalIncome = (comp.totalIncome || 0).toLocaleString('en-IN');
    const taxPayable = comp.taxPayable || 0;
    const refund = comp.refund || 0;
    const taxStatus = refund > 0 
      ? `Refund Due: Rs. ${refund.toLocaleString('en-IN')}` 
      : (taxPayable > 0 ? `Tax Payable: Rs. ${taxPayable.toLocaleString('en-IN')}` : `Tax Payable: Nil`);
    const ackNo = client.ackNo ? `• Ack No: ${client.ackNo}\n` : '';

    const subject = encodeURIComponent(`Income Tax Computation Summary - AY ${ay} - ${pan}`);
    const body = encodeURIComponent(`Dear ${name},

Please find below the summary of your Income Tax Computation for Assessment Year ${ay}:

• Name: ${name}
• PAN: ${pan}
• Assessment Year: ${ay}
• Gross Total Income: Rs. ${totalIncome}
• Tax Status: ${taxStatus}
${ackNo}
Please contact us if you have any questions or require the detailed computation sheet.

Best regards,
SS INFOTECH
Tax & Financial Consultancy Services`);

    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  }

  function selectReport(type) {
    selectedReport = type;
    const btnC = document.getElementById('rt-classic');
    const btnM = document.getElementById('rt-modern');
    const btnA = document.getElementById('rt-ack');
    if (btnC) btnC.classList.toggle('active', type === 'classic');
    if (btnM) btnM.classList.toggle('active', type === 'modern');
    if (btnA) btnA.classList.toggle('active', type === 'ack');

    const mBtnC = document.getElementById('modal-rt-classic');
    const mBtnM = document.getElementById('modal-rt-modern');
    const mBtnA = document.getElementById('modal-rt-ack');
    if (mBtnC) { mBtnC.classList.toggle('btn-primary', type === 'classic'); mBtnC.classList.toggle('btn-outline-secondary', type !== 'classic'); }
    if (mBtnM) { mBtnM.classList.toggle('btn-primary', type === 'modern'); mBtnM.classList.toggle('btn-outline-primary', type !== 'modern'); }
    if (mBtnA) { mBtnA.classList.toggle('btn-primary', type === 'ack'); mBtnA.classList.toggle('btn-outline-info', type !== 'ack'); }

    _renderReportHTML(activePrintData);
  }

  function generateAckNoField() {
    const pan = _v('f-pan') || 'ABCDE1234F';
    const filingDate = _v('f-filing-date') || '';
    const ay = _v('f-ay') || '2025-26';
    const compNo = _peekCompNumber();
    const ackNo = ReportAck.getAckNo({ pan, filingDate, ay }, compNo);
    _setVal('f-ack-no', ackNo);
    return ackNo;
  }

  function generateAck() {
    selectedReport = 'ack';
    const btnC = document.getElementById('rt-classic');
    const btnM = document.getElementById('rt-modern');
    const btnA = document.getElementById('rt-ack');
    if (btnC) btnC.classList.toggle('active', false);
    if (btnM) btnM.classList.toggle('active', false);
    if (btnA) btnA.classList.toggle('active', true);
    if (!_v('f-ack-no')) {
      generateAckNoField();
    }
    generateReport();
  }

  // ── Compute all data ────────────────────────────────────────
  function _buildComputationData() {
    _syncBanks();
    const admin       = DB.getAdmin();
    const ay          = _v('f-ay') || '2026-27';
    const formNo      = _v('f-form-no') || 'ITR-4';
    const isSalaried  = formNo === 'ITR-1';
    const total       = parseFloat(_v('f-income')) || 0;
    const stcg        = parseFloat(_v('f-stcg'))   || 0;
    const pl          = parseFloat(_v('f-pl'))      || 0;
    let savings       = 0;
    if (isSalaried) {
      if (selectedIncome.savings) {
        const rawSavings = _v('f-savings');
        savings = rawSavings !== '' ? (parseFloat(rawSavings) || 0) : 0;
      } else {
        savings = 0;
      }
    } else {
      const rawSavings = _v('f-savings');
      savings = parseFloat(rawSavings) || 0;
      if (!savings || savings <= 0) {
        savings = InterestEngine.autoGenerate(total > 0 ? total : 500000, { minInterest: admin.intMin || 1200, maxInterest: admin.intMax || 8000 });
      }
    }

    const taxRegime   = _v('f-regime') || 'New';
    const isOld       = taxRegime.toLowerCase() === 'old';
    const cfg         = TaxEngine.getConfig(ay, { regime: taxRegime });
    const stdDedBase  = cfg.stdDeduction || (isOld ? 50000 : 75000);

    const salaryPtax  = parseFloat(_v('f-sal-ptax'))  || 0;
    const salaryHra   = parseFloat(_v('f-sal-hra'))   || 0;
    let salaryGross   = parseFloat(_v('f-sal-gross')) || parseFloat(_v('f-salary-gross')) || 0;
    if (isSalaried && salaryGross <= 0 && total > 0) {
      salaryGross = Math.round(total + stdDedBase + salaryPtax + (isOld ? salaryHra : 0));
    }
    const salaryHraMetro = _v('f-sal-hra-metro') === 'metro';
    const salaryRentPaid = parseFloat(_v('f-sal-rent')) || 0;
    const salary80CCD2 = parseFloat(_v('f-sal-80ccd2')) || 0;
    const salaryEmpCat = _v('f-sal-emp-cat') || 'Private';
    const ltcg        = parseFloat(_v('f-ltcg'))       || 0;
    const ded80c      = parseFloat(_v('f-ded-80c'))    || 0;
    const ded80d      = parseFloat(_v('f-ded-80d'))    || 0;
    const ded80ccd    = parseFloat(_v('f-ded-80ccd'))  || 0;
    const ded80g      = parseFloat(_v('f-ded-80g'))    || 0;

    const rawSalTds   = _v('f-sal-tds') !== '' ? _v('f-sal-tds') : _v('f-sal-tds-sub');
    const salTds      = rawSalTds !== '' ? parseFloat(rawSalTds) : null;

    const stdDedAmt   = Math.min(salaryGross, cfg.stdDeduction || (isOld ? 50000 : 75000));
    const netSalary   = Math.max(0, salaryGross - stdDedAmt - salaryPtax - (isOld ? salaryHra : 0));

    const declaredTotal = total > 0 ? total : (netSalary + savings + stcg + ltcg + pl);

    const businessIncome = isSalaried ? 0 : Math.max(0, declaredTotal - savings - stcg - ltcg - pl - netSalary);
    const presumptiveSection = isSalaried ? 'none' : (_v('f-presumptive-section') || '44AD');
    const is44ADA            = presumptiveSection === '44ADA';
    const profitPct          = is44ADA ? 50 : (admin.profitPct || 20);
    const profitDec          = profitPct / 100;
    const turnover           = (!isSalaried && profitDec > 0) ? Math.round(businessIncome / profitDec) : 0;
    const natureOfBiz        = isSalaried ? '' : _v('f-nature');

    // Employer details for Salaried
    const employerName       = _v('f-emp-name') || (isSalaried ? 'EMPLOYER (PRIVATE SECTOR)' : '');
    const employerCat        = _v('f-emp-cat') || (isSalaried ? 'Private' : '');
    const employerTan        = (_v('f-emp-tan') || '').toUpperCase();

    // Parse Deductors
    const selectedDeductors = _getSelectedDeductors();

    // Pre-calculate tax without TDS to compute salary TDS credit if applicable
    const preComp = TaxEngine.compute({
      ay,
      businessIncome,
      savingsInterest: savings,
      salaryGross,
      salaryPtax,
      salaryHra,
      salaryHraMetro,
      salaryRentPaid,
      salary80CCD2,
      salaryEmployerCategory: salaryEmpCat,
      stcg,
      ltcg,
      pl,
      deduction80C: ded80c,
      deduction80D: ded80d,
      deduction80CCD1B: ded80ccd,
      deduction80G: ded80g,
      tds: 0,
      presumptiveSection,
      adminOverrides: { regime: taxRegime },
    });

    // TDS Generation
    const tdsData = TDSEngine.generate(turnover, natureOfBiz, {
      rate194H:  admin.rate194H,
      rate194C:  admin.rate194C,
      selectedDeductors: selectedDeductors
    }, banks, ay, presumptiveSection, {
      isSalaried,
      salaryGross,
      employerName,
      employerTan,
      salaryTds: salTds,
      taxPayable: preComp.totalTaxPayable,
    });

    // Compute final tax with regime & credits
    const computation = TaxEngine.compute({
      ay,
      businessIncome,
      savingsInterest: savings,
      salaryGross,
      salaryPtax,
      salaryHra,
      salaryHraMetro,
      salaryRentPaid,
      salary80CCD2,
      salaryEmployerCategory: salaryEmpCat,
      stcg,
      ltcg,
      pl,
      deduction80C: ded80c,
      deduction80D: ded80d,
      deduction80CCD1B: ded80ccd,
      deduction80G: ded80g,
      tds: tdsData.totalTDS,
      presumptiveSection,
      adminOverrides: { regime: taxRegime },
    });

    // Bank interest distribution
    const bankInterest = InterestEngine.distribute(savings, banks);

    // STCG Details (generate realistic entries)
    const stcgDetails = stcg > 0 ? _generateSTCGDetails(stcg) : [];

    const client = {
      name:        _v('f-name'),
      father:      _v('f-father'),
      pan:         _v('f-pan').toUpperCase(),
      dob:         _v('f-dob'),
      gender:      _v('f-gender'),
      mobile:      _v('f-mobile'),
      email:       _v('f-email'),
      address:     _v('f-address'),
      ay,
      ward:        _v('f-ward'),
      filing:      _v('f-filing'),
      status:      _v('f-status'),
      nature:      natureOfBiz,
      bcode:       _v('f-bcode'),
      bname:       _v('f-bname'),
      employerName,
      employerCategory: employerCat,
      employerTan,
      isSalaried,
      presumptiveSection,
      regime:      taxRegime,
      formNumber:  formNo,
      ackNo:       (_v('f-ack-no') || '').trim().replace(/\D/g, ''),
      filingDate:  _v('f-filing-date'),
      evcMode:     _v('f-evc-mode') || 'Aadhaar OTP',
      selectedDeductors: selectedDeductors,
      salaryGross,
      salaryMonthly: parseFloat(_v('f-sal-monthly')) || (netSalary > 0 ? Math.round(netSalary / 12) : 0),
      salaryPtax,
      salaryHra,
      salaryHraMetro,
      salaryRentPaid,
      salary80CCD2,
      salaryEmployerCategory: salaryEmpCat,
      salaryTds: (salTds !== null ? salTds : (tdsData.tds192 || 0)),
      ltcg,
      deduction80C: ded80c,
      deduction80D: ded80d,
      deduction80CCD1B: ded80ccd,
      deduction80G: ded80g,
    };

    return {
      client, computation, tds: tdsData, bankInterest,
      banks: [...banks], stcgDetails, turnover,
      profitPct, adminConfig: admin,
      balanceSheet: isSalaried ? (selectedIncome.bs ? _getBalanceSheet() : {}) : _getBalanceSheet(),
    };
  }

  // ── Build Full Preview (Step 5) ────────────────────────────
  function _buildPreview() {
    const data = _buildComputationData();
    const c    = data.computation;
    const { fmtNum } = TaxEngine;
    const compNo = _peekCompNumber();

    const pr = (lbl, val, bold = false) =>
      `<div class="preview-row"><span>${lbl}</span><span ${bold?'class="fw-bold"':''}>${val}</span></div>`;

    // Left panel: Client + Income Heads + Banks
    const summaryEl = document.getElementById('preview-summary');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <h6 class="mb-2" style="color:var(--primary); font-size:.8rem;">📋 CLIENT &amp; INCOME DETAILS</h6>
        <div style="font-size:.72rem; background:var(--surface2); border-radius:6px; padding:4px 8px; margin-bottom:8px; font-family:monospace; color:var(--primary);">${compNo}</div>
        ${pr('Name', `<strong>${data.client.name}</strong>`)}
        ${pr('PAN', `<code>${data.client.pan}</code>`)}
        ${pr('Mobile', data.client.mobile || '—')}
        ${pr('Date of Birth', data.client.dob ? new Date(data.client.dob).toLocaleDateString('en-IN') : '—')}
        ${pr('Assessment Year', `<strong>${data.client.ay}</strong>`)}
        ${pr('Tax Regime', `<strong>${data.client.regime || 'New'} Regime</strong>`)}
        ${data.client.isSalaried && data.client.employerName ? pr('Employer Name', data.client.employerName) : ''}
        ${data.client.isSalaried && data.client.employerCategory ? pr('Employer Category', data.client.employerCategory) : ''}
        ${data.client.isSalaried && data.client.employerTan ? pr('Employer TAN', `<code>${data.client.employerTan}</code>`) : ''}
        ${!data.client.isSalaried && data.client.bname ? pr('Business Name', data.client.bname) : ''}
        ${!data.client.isSalaried && data.client.nature ? pr('Nature of Business', data.client.nature) : ''}
        ${!data.client.isSalaried && data.client.bcode ? pr('Business Code', data.client.bcode) : ''}
        ${pr('Filed u/s', data.client.filing || '—')}
        ${data.client.ackNo ? pr('e-Filing Ack No', `<code>${data.client.ackNo}</code>`) : ''}
        <hr style="margin:6px 0; border-color:var(--border)" />
        ${(c.salaryGross || 0) > 0 ? `
          <div class="preview-row" style="font-size:.75rem; font-weight:700; color:var(--text-muted); margin-bottom:4px;">SALARY SUMMARY (ITR-1)</div>
          ${pr('Gross Salary', `₹ ${fmtNum(c.salaryGross)}`)}
          ${pr('Standard Deduction', `– ₹ ${fmtNum(c.salaryStdDeduction)}`)}
          ${(c.salaryPtax || 0) > 0 ? pr('Professional Tax', `– ₹ ${fmtNum(c.salaryPtax)}`) : ''}
          ${(c.salaryHraExemption || 0) > 0 ? pr('HRA Exemption', `– ₹ ${fmtNum(c.salaryHraExemption)}`) : ''}
          ${pr('Net Taxable Salary', `₹ ${fmtNum(c.netSalary)}`, true)}
          <hr style="margin:6px 0; border-color:var(--border)" />
        ` : ''}
        ${(c.businessIncome || 0) > 0 || (data.turnover || 0) > 0 ? `
          <div class="preview-row" style="font-size:.75rem; font-weight:700; color:var(--text-muted); margin-bottom:4px;">BUSINESS SUMMARY (${data.client.presumptiveSection || '44AD'})</div>
          ${pr('Declared Profit %', `${data.profitPct || 20}%`)}
          ${pr('Gross Turnover', `₹ ${fmtNum(data.turnover)}`, true)}
          ${pr('Declared Business Income', `₹ ${fmtNum(c.businessIncome)}`, true)}
          <hr style="margin:6px 0; border-color:var(--border)" />
        ` : ''}
        <div class="preview-row" style="font-size:.75rem; font-weight:700; color:var(--text-muted); margin-bottom:4px;">BANK ACCOUNTS (${data.banks.length})</div>
        ${data.banks.map(b => pr(b.name, `A/C ...${(b.accountNo||'').slice(-4)} ${b.primary?'<span style="color:#059669">●Primary</span>':''}`)).join('')}
        <hr style="margin:6px 0; border-color:var(--border)" />
        <div class="preview-row" style="font-size:.75rem; font-weight:700; color:var(--text-muted); margin-bottom:4px;">TDS DEDUCTED</div>
        ${(data.tds.tds192 || 0) > 0 ? pr('192 Salary (Form 16)', `₹ ${fmtNum(data.tds.tds192)}`) : ''}
        ${(data.tds.tds194H || 0) > 0 ? pr('194H Commission', `₹ ${fmtNum(data.tds.tds194H)}`) : ''}
        ${(data.tds.tds194C || 0) > 0 ? pr('194C Contractor', `₹ ${fmtNum(data.tds.tds194C)}`) : ''}
        ${(data.tds.tds194J || 0) > 0 ? pr('194J Professional', `₹ ${fmtNum(data.tds.tds194J)}`) : ''}
        ${(data.tds.tds194N || 0) > 0 ? pr('194N Cash Withdrawal', `₹ ${fmtNum(data.tds.tds194N)}`) : ''}
        ${pr('Total TDS Credit', `<strong>₹ ${fmtNum(data.tds.totalTDS)}</strong>`)}
      `;
    }

    // Right panel: Income summary + Tax computation
    const statusColor = c.refund > 0 ? '#059669' : c.taxDue > 0 ? '#dc2626' : '#4f46e5';
    const statusLabel = c.refund > 0 ? '✅ Refund Due' : c.taxDue > 0 ? '⚠️ Tax Payable' : '✅ Nil';
    const taxEl = document.getElementById('preview-tax');
    if (taxEl) {
      taxEl.innerHTML = `
        <h6 class="mb-2" style="color:var(--primary); font-size:.8rem;">🧾 TAX COMPUTATION</h6>
        <div class="preview-row" style="font-size:.75rem; font-weight:700; color:var(--text-muted); margin-bottom:4px;">INCOME SUMMARY</div>
        ${(c.netSalary || 0) > 0 ? pr('Net Salary (after standard deduction)', `₹ ${fmtNum(c.netSalary)}`) : ''}
        ${(c.businessIncome || 0) > 0 ? pr(`Business Income (${data.client.presumptiveSection || '44AD'})`, `₹ ${fmtNum(c.businessIncome)}`) : ''}
        ${pr('Savings Bank Interest', `₹ ${fmtNum(c.savingsInterest)}`)}
        ${(c.stcg || 0) > 0 ? pr('Short Term Capital Gain (111A)', `₹ ${fmtNum(c.stcg)}`) : ''}
        ${(c.ltcg || 0) > 0 ? pr(`Long Term Capital Gain (112A)`, `₹ ${fmtNum(c.ltcg)}`) : ''}
        ${(c.pl || 0) > 0 ? pr('P&amp;L Income', `₹ ${fmtNum(c.pl)}`) : ''}
        ${pr('Gross Total Income', `<strong>₹ ${fmtNum(c.grossTotalIncome)}</strong>`, true)}
        ${(c.deduction80TTA || 0) > 0 ? pr('Less: 80TTA Deduction', `– ₹ ${fmtNum(c.deduction80TTA)}`) : ''}
        ${(c.deduction80C || 0) > 0 ? pr('Less: Section 80C', `– ₹ ${fmtNum(c.deduction80C)}`) : ''}
        ${(c.deduction80D || 0) > 0 ? pr('Less: Section 80D (Mediclaim)', `– ₹ ${fmtNum(c.deduction80D)}`) : ''}
        ${(c.deduction80CCD1B || 0) > 0 ? pr('Less: Section 80CCD(1B) (NPS)', `– ₹ ${fmtNum(c.deduction80CCD1B)}`) : ''}
        ${(c.deduction80G || 0) > 0 ? pr('Less: Section 80G (Donations)', `– ₹ ${fmtNum(c.deduction80G)}`) : ''}
        ${pr('Total Taxable Income', `<strong>₹ ${fmtNum(c.totalIncome)}</strong>`, true)}
        <hr style="margin:6px 0; border-color:var(--border)" />
        <div class="preview-row" style="font-size:.75rem; font-weight:700; color:var(--text-muted); margin-bottom:4px;">TAX CALCULATION (${data.client.regime || 'New'} Regime)</div>
        ${pr('Tax on Regular Income (slab)', `₹ ${fmtNum(c.taxOnRegular || c.taxBeforeRebate)}`)}
        ${(c.taxOnSTCG || 0) > 0 ? pr('Tax on STCG @ 15%', `₹ ${fmtNum(c.taxOnSTCG)}`) : ''}
        ${(c.taxOnLTCG || 0) > 0 ? pr('Tax on LTCG u/s 112A @ 12.5%', `₹ ${fmtNum(c.taxOnLTCG)}`) : ''}
        ${(c.rebate || 0) > 0 ? pr('Less: Rebate u/s 87A', `– ₹ ${fmtNum(c.rebate)}`) : ''}
        ${pr('Tax after Rebate', `₹ ${fmtNum(c.taxAfterRebate)}`)}
        ${pr('Health &amp; Education Cess @ 4%', `₹ ${fmtNum(c.cess)}`)}
        ${pr('Total Tax Liability', `<strong>₹ ${fmtNum(c.totalTaxPayable)}</strong>`, true)}
        ${pr('Less: TDS Credit', `– ₹ ${fmtNum(c.tdsCredit)}`)}
        <hr style="margin:6px 0; border-color:var(--border)" />
        <div class="preview-row preview-total" style="color:${statusColor}; font-size:.95rem;">
          <span>${statusLabel}</span>
          <span>₹ ${fmtNum(c.refund > 0 ? c.refund : c.taxDue)}</span>
        </div>
      `;
    }
  }

  // ── Generate Report (with AI Validation) ──────────────────
  function generateReport() {
    const data = _buildComputationData();

    // ── Run AI validation ────────────────────────────────────
    const validation = _runValidation(data);

    if (validation.errors.length > 0) {
      const msg = '❌ VALIDATION ERRORS:\n\n' + validation.errors.join('\n')
        + (validation.warnings.length ? '\n\n⚠️ WARNINGS:\n\n' + validation.warnings.join('\n') : '')
        + '\n\nPlease correct these before generating.';
      alert(msg);
      return;
    }

    if (validation.warnings.length > 0) {
      const msg = '⚠️ Validation Warnings:\n\n' + validation.warnings.join('\n')
        + '\n\nDo you want to continue generating the report?';
      if (!confirm(msg)) return;
    }

    // ── Assign computation number & Auto-Save Client ──────────
    if (!data.compNo) {
      data.compNo = _getNextCompNumber();
    }
    if (!data.client.ackNo || String(data.client.ackNo).replace(/\D/g, '').length !== 15) {
      data.client.ackNo = ReportAck.getAckNo(data.client, data.compNo);
      _setVal('f-ack-no', data.client.ackNo);
    }
    data.profitPct = data.profitPct || (data.client?.presumptiveSection === '44ADA' ? 50 : 20);

    // Automatically save/update client in database
    _saveClientRecord(data);

    _renderReportHTML(data);

    const modalEl = document.getElementById('reportModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }
  }

  // ── AI Validation Engine ────────────────────────────────────
  function _runValidation(data) {
    const errors   = [];
    const warnings = [];
    const c        = data.computation;
    const tds      = data.tds;
    const admin    = DB.getAdmin();
    const is44ADA  = (data.client && data.client.presumptiveSection === '44ADA') || c.presumptiveSection === '44ADA';
    const profitPctNum = (data.profitPct != null && data.profitPct > 0)
      ? data.profitPct
      : (is44ADA ? 50 : (admin.profitPct || 20));
    const profitPct = profitPctNum / 100;
    const cfg       = c.cfg || TaxEngine.getConfig(data.client.ay || '2026-27', data.client.regime);

    // 1. Profit % & Turnover check (only if business income > 0)
    if (c.businessIncome > 0 && data.turnover > 0) {
      const actualPct = c.businessIncome / data.turnover;
      if (Math.abs(actualPct - profitPct) > 0.001) {
        errors.push(`Profit % mismatch: Expected ${(profitPct*100).toFixed(0)}%, got ${(actualPct*100).toFixed(2)}%.`);
      }
      const expectedTurnover = profitPct > 0 ? Math.round(c.businessIncome / profitPct) : 0;
      if (Math.abs((data.turnover || 0) - expectedTurnover) > 10) {
        errors.push(`Turnover mismatch: Expected ₹${expectedTurnover.toLocaleString('en-IN')}, computed ₹${(data.turnover||0).toLocaleString('en-IN')}.`);
      }
    }

    // 2. GTI reconciliation
    const expectedGTI = (c.businessIncome || 0) + (c.savingsInterest || 0) + (c.stcg || 0) + (c.ltcg || 0) + (c.pl || 0) + (c.netSalary || 0);
    if (Math.abs(c.grossTotalIncome - expectedGTI) > 5) {
      errors.push(`Gross Total Income does not reconcile. Sum of heads = ₹${expectedGTI.toLocaleString('en-IN')}, GTI = ₹${c.grossTotalIncome.toLocaleString('en-IN')}.`);
    }

    // 3. Tax calculation check
    const taxableLTCG = Math.max(0, (c.ltcg || 0) - (cfg.ltcgExemption || 125000));
    const expectedTax = TaxEngine.computeSlabTax(Math.max(0, c.regularIncome), cfg.slabs)
                        + Math.round((c.stcg || 0) * (cfg.stcgRate || 0.15))
                        + Math.round(taxableLTCG * (cfg.ltcgRate || 0.125));
    if (Math.abs(c.taxBeforeRebate - expectedTax) > 20) {
      errors.push(`Tax calculation error: Expected ₹${expectedTax.toLocaleString('en-IN')}, got ₹${c.taxBeforeRebate.toLocaleString('en-IN')}.`);
    }

    // 4. Rebate 87A check
    if (c.totalIncome <= cfg.rebateLimit && c.rebate === 0 && c.taxBeforeRebate > 0) {
      errors.push(`Rebate u/s 87A should apply (income ₹${c.totalIncome.toLocaleString('en-IN')} ≤ ₹${cfg.rebateLimit.toLocaleString('en-IN')}) but is ₹0.`);
    }
    if (c.totalIncome > cfg.rebateLimit && c.rebate > 0) {
      errors.push(`Rebate u/s 87A applied but income ₹${c.totalIncome.toLocaleString('en-IN')} exceeds limit ₹${cfg.rebateLimit.toLocaleString('en-IN')}.`);
    }

    // 5. TDS reasonableness
    if (data.turnover > 0 && tds.totalTDS > 0) {
      const tdsRatio = (tds.totalTDS / data.turnover) * 100;
      if (tdsRatio > 3) {
        warnings.push(`TDS appears high (${tdsRatio.toFixed(2)}% of turnover = ₹${tds.totalTDS.toLocaleString('en-IN')}). Typical range: 0.10–0.50% of turnover.`);
      }
    }

    // 6. Savings interest reasonableness
    if (c.savingsInterest > 50000) {
      warnings.push(`Savings Bank Interest ₹${c.savingsInterest.toLocaleString('en-IN')} is unusually high. Verify bank statements.`);
    }
    if (c.savingsInterest > (cfg.tttaLimit || 10000)) {
      warnings.push(`Savings interest ₹${c.savingsInterest.toLocaleString('en-IN')} exceeds 80TTA deduction limit of ₹${(cfg.tttaLimit || 10000).toLocaleString('en-IN')}. Excess is fully taxable.`);
    }

    return { errors, warnings, valid: errors.length === 0 };
  }

  // ── Computation Number Generator ───────────────────────────
  function _getNextCompNumber() {
    const year = new Date().getFullYear();
    const key  = `ssinfotech_comp_seq_${year}`;
    const seq  = (parseInt(localStorage.getItem(key) || '0')) + 1;
    localStorage.setItem(key, seq.toString());
    return `CMP-${year}-${String(seq).padStart(6, '0')}`;
  }

  /** Peek at next number without incrementing (for preview display) */
  function _peekCompNumber() {
    const year = new Date().getFullYear();
    const key  = `ssinfotech_comp_seq_${year}`;
    const seq  = (parseInt(localStorage.getItem(key) || '0')) + 1;
    return `CMP-${year}-${String(seq).padStart(6, '0')}`;
  }

  // ── Save Client Record Helper ──────────────────────────────
  function _saveClientRecord(data) {
    if (!data || !data.client || !data.client.name || !data.client.pan) return null;
    if (!data.compNo) {
      data.compNo = _getNextCompNumber();
    }
    if (!data.client.ackNo || String(data.client.ackNo).replace(/\D/g, '').length !== 15) {
      data.client.ackNo = ReportAck.getAckNo(data.client, data.compNo);
      _setVal('f-ack-no', data.client.ackNo);
    }
    const record = {
      id:                 editingClientId || undefined,
      compNo:             data.compNo,
      ...data.client,
      presumptiveSection: data.computation?.presumptiveSection || _v('f-presumptive-section') || '44AD',
      regime:             _v('f-regime') || 'New',
      banks:              data.banks,
      computation:        data.computation,
      tds:                data.tds,
      turnover:           data.turnover,
      profitPct:          data.profitPct || 20,
      stcgDetails:        data.stcgDetails || [],
      bankInterest:       data.bankInterest || [],
      incomeInputs: {
        desiredIncome: parseFloat(_v('f-income')) || 0,
        salaryMonthly: parseFloat(_v('f-sal-monthly')) || Math.round((parseFloat(_v('f-income')) || 0) / 12),
        savings:       parseFloat(_v('f-savings')) || 0,
        salaryGross:   data.client.salaryGross || parseFloat(_v('f-sal-gross')) || 0,
        salaryPtax:    data.client.salaryPtax || parseFloat(_v('f-sal-ptax')) || 0,
        salaryHra:     data.client.salaryHra || parseFloat(_v('f-sal-hra')) || 0,
        salaryTds:     data.client.salaryTds !== undefined ? data.client.salaryTds : (parseFloat(_v('f-sal-tds')) || parseFloat(_v('f-sal-tds-sub')) || 0),
        employerName:  data.client.employerName || _v('f-emp-name') || '',
        employerCategory: data.client.employerCategory || _v('f-emp-cat') || '',
        employerTan:   data.client.employerTan || _v('f-emp-tan') || '',
        isSalaried:    !!data.client.isSalaried,
        stcg:          parseFloat(_v('f-stcg'))   || 0,
        pl:            parseFloat(_v('f-pl'))      || 0,
        balanceSheet:  data.balanceSheet || null,
      },
    };
    const saved = DB.save(record);
    if (saved && saved.id) {
      editingClientId = saved.id;
    }
    _wizardDraftDirty = true;
    _scheduleWorkspaceDraftSave({ immediate: true });
    _refreshDashboard();
    _renderClientTable();
    return saved;
  }

  // ── Save Client (Manual Button) ────────────────────────────
  function saveClient() {
    const data = _buildComputationData();
    if (!data.client.name || !data.client.pan) {
      alert('⚠️ Please fill in Client Name and PAN before saving.');
      return;
    }
    const saved = _saveClientRecord(data);
    if (saved) {
      alert(`✅ Client "${data.client.name}" saved successfully to Client Database!`);
    }
  }

  // ── Client Table & Active Clients List View ───────────────
  let _clientViewMode = (typeof localStorage !== 'undefined' && localStorage.getItem('ssinfotech_client_view_mode')) || 'list';

  function setClientViewMode(mode) {
    _clientViewMode = mode;
    try { localStorage.setItem('ssinfotech_client_view_mode', mode); } catch (e) {}
    _updateClientViewModeButtons();
    _renderClientTable();
  }

  function _updateClientViewModeButtons() {
    const btnList = document.getElementById('btn-client-view-list');
    const btnCards = document.getElementById('btn-client-view-cards');
    if (btnList) btnList.classList.toggle('active', _clientViewMode === 'list');
    if (btnCards) btnCards.classList.toggle('active', _clientViewMode === 'cards');
  }

  function _getFilteredClients() {
    const isTrash = currentClientTab === 'trash';
    let list = isTrash ? ((DB.trash && DB.trash()) || []) : DB.all();

    const q = (document.getElementById('clientSearch')?.value || '').trim().toLowerCase();
    if (q) {
      list = list.filter(c =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.pan || '').toLowerCase().includes(q) ||
        (c.mobile || '').includes(q) ||
        (c.ackNo || '').toLowerCase().includes(q) ||
        (c.compNo || '').toLowerCase().includes(q) ||
        (c.tradeName || c.bname || '').toLowerCase().includes(q) ||
        (c.employerName || '').toLowerCase().includes(q) ||
        (c.father || '').toLowerCase().includes(q)
      );
    }

    const filterAY = (document.getElementById('clientFilterAY')?.value || '').trim();
    if (filterAY) {
      list = list.filter(c => (c.ay || '').trim() === filterAY);
    }

    const filterStatus = document.getElementById('clientFilterStatus')?.value || '';
    if (filterStatus === 'refund') {
      list = list.filter(c => (c.computation?.refund || 0) > 0);
    } else if (filterStatus === 'payable') {
      list = list.filter(c => (c.computation?.taxDue || 0) > 0);
    } else if (filterStatus === 'nil') {
      list = list.filter(c => (c.computation?.refund || 0) === 0 && (c.computation?.taxDue || 0) === 0);
    }

    const filterType = document.getElementById('clientFilterType')?.value || '';
    if (filterType === 'salaried') {
      list = list.filter(c => c.formNumber === 'ITR-1' || c.isSalaried || (c.incomeInputs && c.incomeInputs.isSalaried) || (c.computation?.grossSalary || 0) > 0);
    } else if (filterType === 'business') {
      list = list.filter(c => c.formNumber === 'ITR-4' || (!c.isSalaried && (c.presumptiveSection || c.nature || (c.turnover || 0) > 0)));
    }

    const sortBy = document.getElementById('clientSortBy')?.value || 'date-desc';
    list.sort((a, b) => {
      if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'name-desc') return (b.name || '').localeCompare(a.name || '');
      if (sortBy === 'income-desc') return ((b.computation?.totalIncome || 0) - (a.computation?.totalIncome || 0));
      if (sortBy === 'income-asc') return ((a.computation?.totalIncome || 0) - (b.computation?.totalIncome || 0));
      if (sortBy === 'refund-desc') {
        const amtA = (a.computation?.refund || 0) - (a.computation?.taxDue || 0);
        const amtB = (b.computation?.refund || 0) - (b.computation?.taxDue || 0);
        return amtB - amtA;
      }
      if (sortBy === 'date-asc') return (a.createdAt || 0) - (b.createdAt || 0);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    return list;
  }

  function applyClientFilters() {
    _renderClientTable();
  }

  function resetClientFilters() {
    const searchEl = document.getElementById('clientSearch');
    if (searchEl) searchEl.value = '';
    const ayEl = document.getElementById('clientFilterAY');
    if (ayEl) ayEl.value = '';
    const statusEl = document.getElementById('clientFilterStatus');
    if (statusEl) statusEl.value = '';
    const typeEl = document.getElementById('clientFilterType');
    if (typeEl) typeEl.value = '';
    const sortEl = document.getElementById('clientSortBy');
    if (sortEl) sortEl.value = 'date-desc';
    _renderClientTable();
  }

  function filterClientByStat(status) {
    if (currentClientTab !== 'active') {
      switchClientDbTab('active');
    }
    const statusEl = document.getElementById('clientFilterStatus');
    if (statusEl) {
      statusEl.value = (status === 'all') ? '' : status;
    }
    _renderClientTable();
  }

  function copyClientPAN(pan, btnEl) {
    if (!pan) return;
    const cleanPan = pan.trim().toUpperCase();
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cleanPan).then(() => {
        if (btnEl) {
          const orig = btnEl.innerHTML;
          btnEl.innerHTML = '<i class="bi bi-check-lg text-success"></i>';
          setTimeout(() => { btnEl.innerHTML = orig; }, 1500);
        }
        showCloudToast({
          title: '📋 PAN Copied',
          message: `PAN <strong>${cleanPan}</strong> copied to clipboard.`,
          type: 'info',
          delay: 2000
        });
      }).catch(() => {
        prompt('Copy PAN:', cleanPan);
      });
    } else {
      prompt('Copy PAN:', cleanPan);
    }
  }

  function copyClientAckNo(ackNo, btnEl) {
    if (!ackNo) return;
    const cleanAck = String(ackNo).trim();
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cleanAck).then(() => {
        if (btnEl) {
          const orig = btnEl.innerHTML;
          btnEl.innerHTML = '<i class="bi bi-check-lg text-success"></i>';
          setTimeout(() => { btnEl.innerHTML = orig; }, 1500);
        }
        showCloudToast({
          title: '📋 Ack No Copied',
          message: `Acknowledgement No <strong>${cleanAck}</strong> copied.`,
          type: 'info',
          delay: 2000
        });
      }).catch(() => {
        prompt('Copy Ack No:', cleanAck);
      });
    } else {
      prompt('Copy Ack No:', cleanAck);
    }
  }

  function _renderClientTableRowHtml(c, isTrash) {
    const comp = c.computation || {};
    const name = (c.name || 'Client').trim();
    const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const isRefund = (comp.refund || 0) > 0;
    const isPayable = (comp.taxDue || 0) > 0;
    const statusClass = isRefund ? 'success' : isPayable ? 'danger' : 'primary';
    const statusLabel = isRefund ? 'Refund' : isPayable ? 'Payable' : 'Nil Tax';
    const statusAmt = isRefund ? comp.refund : isPayable ? comp.taxDue : 0;
    const isChecked = selectedClientIds.has(c.id);

    const isSal = (c.formNumber === 'ITR-1' || c.isSalaried || (c.incomeInputs && c.incomeInputs.isSalaried) || (comp.grossSalary || 0) > 0);
    const formBadge = isSal
      ? `<span class="badge bg-primary-subtle text-primary border border-primary-subtle py-1 px-2" style="font-size:11px;"><i class="bi bi-person-workspace me-1"></i>ITR-1 (Sahaj)</span>`
      : `<span class="badge bg-warning-subtle text-warning border border-warning-subtle py-1 px-2" style="font-size:11px;"><i class="bi bi-shop me-1"></i>ITR-4 · ${_esc(c.presumptiveSection || '44AD')}</span>`;

    const regimeBadge = c.regime === 'Old'
      ? `<span class="badge bg-warning-subtle text-warning border border-warning-subtle" style="font-size:10px;">Old Regime</span>`
      : `<span class="badge bg-success-subtle text-success border border-success-subtle" style="font-size:10px;">New Regime (115BAC)</span>`;

    const tdsTotal = (c.tds && c.tds.totalTDS) || (c.incomeInputs && c.incomeInputs.salaryTds) || 0;
    const date = c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const deletedDate = c.deletedAt ? new Date(c.deletedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    const cleanMobile = (c.mobile || '').replace(/\D/g, '');

    return `
      <tr class="${isChecked ? 'selected-row' : ''}" id="client-row-${c.id}">
        <td class="text-center">
          <input type="checkbox" class="form-check-input client-select-chk" value="${_esc(c.id)}" onchange="App.toggleClientSelect('${_esc(c.id)}', this.checked)" ${isChecked ? 'checked' : ''} aria-label="Select client" />
        </td>
        <td>
          <div class="d-flex align-items-center gap-2.5">
            <div class="cc-avatar-sm ${isTrash ? 'danger' : statusClass}">${initials}</div>
            <div style="min-width:0">
              <div class="fw-bold text-body text-truncate" style="max-width:200px; font-size:13.5px;" title="${_esc(name)}">${_esc(name)}</div>
              <div class="d-flex align-items-center gap-1.5 mt-0.5">
                <code class="client-pan-code">${_esc(c.pan) || '—'}</code>
                ${c.pan ? `<button type="button" class="btn-copy-pan" onclick="App.copyClientPAN('${_esc(c.pan)}', this)" title="Copy PAN"><i class="bi bi-copy"></i></button>` : ''}
                ${c.father ? `<span class="text-muted small text-truncate d-none d-lg-inline" style="font-size:11px;" title="Father: ${_esc(c.father)}">· S/o ${_esc(c.father)}</span>` : (c.tradeName ? `<span class="text-muted small text-truncate d-none d-lg-inline" style="font-size:11px;" title="${_esc(c.tradeName)}">· ${_esc(c.tradeName)}</span>` : '')}
              </div>
            </div>
          </div>
        </td>
        <td>
          <div class="d-flex flex-column align-items-start gap-1">
            <span class="badge bg-primary-subtle text-primary border border-primary-subtle font-monospace py-0.5 px-2" style="font-size:11px;">AY ${_esc(c.ay || '2026-27')}</span>
            ${regimeBadge}
          </div>
        </td>
        <td>
          <div class="d-flex flex-column align-items-start gap-0.5">
            ${formBadge}
            ${c.employerName ? `<span class="text-muted small text-truncate" style="max-width:150px;font-size:10.5px;" title="${_esc(c.employerName)}"><i class="bi bi-building me-1"></i>${_esc(c.employerName)}</span>` : (c.bname ? `<span class="text-muted small text-truncate" style="max-width:150px;font-size:10.5px;" title="${_esc(c.bname)}"><i class="bi bi-briefcase me-1"></i>${_esc(c.bname)}</span>` : '')}
          </div>
        </td>
        <td class="text-end">
          <div class="fw-bold fs-6 text-body font-monospace">₹ ${((comp.totalIncome) || 0).toLocaleString('en-IN')}</div>
          ${comp.grossSalary ? `<span class="text-muted small font-monospace" style="font-size:11px;">Gross: ₹ ${comp.grossSalary.toLocaleString('en-IN')}</span>` : (c.turnover ? `<span class="text-muted small font-monospace" style="font-size:11px;">Turnover: ₹ ${c.turnover.toLocaleString('en-IN')}</span>` : '')}
        </td>
        <td class="text-center">
          ${isTrash ? `
            <div class="badge bg-danger-subtle text-danger border border-danger-subtle py-1 px-2.5 rounded-pill" style="font-size:11px;">
              <i class="bi bi-trash3 me-1"></i>Deleted ${deletedDate}
            </div>
          ` : `
            <div class="badge bg-${statusClass}-subtle text-${statusClass} border border-${statusClass}-subtle py-1.5 px-2.5 rounded-pill fw-bold text-nowrap" style="font-size:11.5px;">
              <i class="bi ${isRefund ? 'bi-arrow-down-left' : isPayable ? 'bi-arrow-up-right' : 'bi-check-circle'} me-1"></i>
              ${statusLabel} ${statusAmt > 0 ? '₹ ' + statusAmt.toLocaleString('en-IN') : ''}
            </div>
            ${tdsTotal > 0 ? `<div class="text-muted small mt-0.5 text-nowrap" style="font-size:10.5px;">TDS: ₹ ${tdsTotal.toLocaleString('en-IN')}</div>` : ''}
          `}
        </td>
        <td>
          <div class="d-flex flex-column align-items-start gap-0.5">
            <div class="d-flex align-items-center gap-1">
              <code class="client-ack-code">${_esc(c.ackNo || '—')}</code>
              ${c.ackNo ? `<button type="button" class="btn-copy-pan" onclick="App.copyClientAckNo('${_esc(c.ackNo)}', this)" title="Copy Ack No"><i class="bi bi-copy"></i></button>` : ''}
            </div>
            <span class="text-muted small" style="font-size:10.5px;">u/s ${_esc(c.filing || '139(1)')} · ${date}</span>
          </div>
        </td>
        <td>
          ${c.mobile ? `
            <div class="d-flex align-items-center gap-1">
              <a href="tel:${cleanMobile}" class="text-body font-monospace small text-decoration-none" title="Call client">${_esc(c.mobile)}</a>
              <a href="https://wa.me/91${cleanMobile}" target="_blank" class="text-success small p-0.5" title="Chat on WhatsApp"><i class="bi bi-whatsapp"></i></a>
            </div>
          ` : '<span class="text-muted small">—</span>'}
          ${c.email ? `<span class="text-muted small text-truncate d-block" style="max-width:120px;font-size:10px;" title="${_esc(c.email)}">${_esc(c.email)}</span>` : ''}
        </td>
        <td class="text-end text-nowrap">
          ${isTrash ? `
            <button class="btn btn-sm btn-outline-success py-1 px-2" title="Restore to Active Database" onclick="App.restoreClient('${_esc(c.id)}')">
              <i class="bi bi-arrow-counterclockwise me-1"></i>Restore
            </button>
            <button class="btn btn-sm btn-outline-danger py-1 px-2" title="Delete Permanently" onclick="App.permanentDeleteClient('${_esc(c.id)}')">
              <i class="bi bi-trash-fill"></i>
            </button>
          ` : `
            <button class="btn btn-sm btn-outline-success py-1 px-2" title="Print Tax Computation" onclick="App.printClient('${_esc(c.id)}')">
              <i class="bi bi-printer-fill me-1"></i>Comp
            </button>
            <button class="btn btn-sm btn-outline-primary py-1 px-2" title="Print ITR-V Acknowledgement" onclick="App.printClientAck('${_esc(c.id)}')">
              <i class="bi bi-file-earmark-check-fill me-1"></i>Ack
            </button>
            <button class="btn btn-sm btn-outline-secondary py-1 px-1.5" title="Edit Computation" onclick="App.editClient('${_esc(c.id)}')">
              <i class="bi bi-pencil-fill"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary py-1 px-1.5" title="Duplicate Client" onclick="App.duplicateClient('${_esc(c.id)}')">
              <i class="bi bi-copy"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary py-1 px-1.5" title="Download JSON" onclick="App.downloadClientRecord('${_esc(c.id)}')">
              <i class="bi bi-download"></i>
            </button>
            <button class="btn btn-sm btn-outline-danger py-1 px-1.5" title="Move to Recycle Bin" onclick="App.deleteClient('${_esc(c.id)}')">
              <i class="bi bi-trash-fill"></i>
            </button>
          `}
        </td>
      </tr>
    `;
  }

  function _renderClientCardHtml(c, isTrash) {
    const comp = c.computation || {};
    const name = (c.name || 'Client').trim();
    const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const isRefund = (comp.refund || 0) > 0;
    const isPayable = (comp.taxDue || 0) > 0;
    const statusClass = isRefund ? 'success' : isPayable ? 'danger' : 'primary';
    const statusLabel = isRefund ? 'Refund' : isPayable ? 'Payable' : 'Nil Tax';
    const statusAmt = isRefund ? comp.refund : isPayable ? comp.taxDue : 0;
    const isChecked = selectedClientIds.has(c.id);

    const isSal = (c.formNumber === 'ITR-1' || c.isSalaried || (c.incomeInputs && c.incomeInputs.isSalaried) || (comp.grossSalary || 0) > 0);
    const formBadge = isSal
      ? `<span class="badge bg-primary-subtle text-primary border border-primary-subtle" style="font-size:10.5px;"><i class="bi bi-person-workspace me-1"></i>ITR-1 (Sahaj)</span>`
      : `<span class="badge bg-warning-subtle text-warning border border-warning-subtle" style="font-size:10.5px;"><i class="bi bi-shop me-1"></i>ITR-4 · ${_esc(c.presumptiveSection || '44AD')}</span>`;

    const regimeBadge = c.regime === 'Old'
      ? `<span class="badge bg-warning-subtle text-warning border border-warning-subtle" style="font-size:10px;">Old Regime</span>`
      : `<span class="badge bg-success-subtle text-success border border-success-subtle" style="font-size:10px;">New Regime</span>`;

    const tdsTotal = (c.tds && c.tds.totalTDS) || (c.incomeInputs && c.incomeInputs.salaryTds) || 0;
    const date = c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const deletedDate = c.deletedAt ? new Date(c.deletedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    const cleanMobile = (c.mobile || '').replace(/\D/g, '');

    return `
      <div class="client-card ${isChecked ? 'selected-card' : ''}" id="client-card-${c.id}">
        <!-- Card Header -->
        <div class="cc-header">
          <div class="d-flex align-items-center gap-2">
            <input type="checkbox" class="form-check-input client-select-chk" value="${_esc(c.id)}" onchange="App.toggleClientSelect('${_esc(c.id)}', this.checked)" ${isChecked ? 'checked' : ''} aria-label="Select client" />
            <div class="cc-avatar ${isTrash ? 'danger' : statusClass}">${initials}</div>
          </div>
          <div class="cc-info">
            <div class="cc-name" title="${_esc(name)}">${_esc(name)}</div>
            <div class="d-flex align-items-center gap-1.5 mt-0.5">
              <code class="client-pan-code">${_esc(c.pan) || '—'}</code>
              ${c.pan ? `<button type="button" class="btn-copy-pan" onclick="App.copyClientPAN('${_esc(c.pan)}', this)" title="Copy PAN"><i class="bi bi-copy"></i></button>` : ''}
              <span class="badge bg-primary-subtle text-primary border border-primary-subtle font-monospace py-0.5 px-1.5" style="font-size:10px;">AY ${_esc(c.ay || '2026-27')}</span>
            </div>
          </div>
        </div>

        <!-- Badges Row -->
        <div class="d-flex align-items-center justify-content-between flex-wrap gap-1 mb-2.5">
          <div class="d-flex align-items-center gap-1">
            ${formBadge}
            ${regimeBadge}
          </div>
          ${c.father ? `<span class="text-muted small text-truncate" style="font-size:10.5px;max-width:140px;" title="Father: ${_esc(c.father)}">S/o ${_esc(c.father)}</span>` : (c.tradeName ? `<span class="text-muted small text-truncate" style="font-size:10.5px;max-width:140px;" title="${_esc(c.tradeName)}">${_esc(c.tradeName)}</span>` : '')}
        </div>

        <!-- Financial Highlight Box -->
        <div class="client-card-finance mb-2.5 p-2.5 rounded-3 d-flex justify-content-between align-items-center" style="background:var(--surface-subtle);border:1px solid var(--border);">
          <div>
            <div class="text-muted text-uppercase" style="font-size:9.5px;letter-spacing:0.05em;font-weight:700;">Taxable Total Income</div>
            <div class="fw-bold fs-6 text-body font-monospace">₹ ${((comp.totalIncome) || 0).toLocaleString('en-IN')}</div>
            ${comp.grossSalary ? `<div class="text-muted" style="font-size:10px;">Gross: ₹ ${comp.grossSalary.toLocaleString('en-IN')}</div>` : (c.turnover ? `<div class="text-muted" style="font-size:10px;">Turnover: ₹ ${c.turnover.toLocaleString('en-IN')}</div>` : '')}
          </div>
          <div class="text-end">
            ${isTrash ? `
              <div class="badge bg-danger-subtle text-danger border border-danger-subtle py-1 px-2" style="font-size:11px;">
                <i class="bi bi-trash3 me-1"></i>Deleted ${deletedDate}
              </div>
            ` : `
              <div class="badge bg-${statusClass}-subtle text-${statusClass} border border-${statusClass}-subtle py-1.5 px-2.5 rounded-pill fw-bold" style="font-size:11.5px;">
                <i class="bi ${isRefund ? 'bi-arrow-down-left' : isPayable ? 'bi-arrow-up-right' : 'bi-check-circle'} me-1"></i>
                ${statusLabel} ${statusAmt > 0 ? '₹ ' + statusAmt.toLocaleString('en-IN') : ''}
              </div>
              ${tdsTotal > 0 ? `<div class="text-muted mt-0.5" style="font-size:10px;">TDS: ₹ ${tdsTotal.toLocaleString('en-IN')}</div>` : ''}
            `}
          </div>
        </div>

        <!-- Meta Details -->
        <div class="d-flex align-items-center justify-content-between text-muted small mb-1.5" style="font-size:11px;">
          <span>
            ${c.mobile ? `
              <i class="bi bi-telephone me-1 text-primary"></i>
              <a href="tel:${cleanMobile}" class="text-body text-decoration-none font-monospace">${_esc(c.mobile)}</a>
              <a href="https://wa.me/91${cleanMobile}" target="_blank" class="text-success ms-1" title="Chat on WhatsApp"><i class="bi bi-whatsapp"></i></a>
            ` : '<span>—</span>'}
          </span>
          <span><i class="bi bi-calendar3 me-1"></i>${date}</span>
        </div>

        <div class="d-flex align-items-center justify-content-between text-muted small" style="font-size:11px;">
          <span class="text-truncate" style="max-width:180px;">
            <i class="bi bi-shield-check me-1 text-info"></i>Ack:
            <code class="client-ack-code font-monospace">${_esc(c.ackNo || '—')}</code>
            ${c.ackNo ? `<button type="button" class="btn-copy-pan" onclick="App.copyClientAckNo('${_esc(c.ackNo)}', this)" title="Copy Ack No"><i class="bi bi-copy"></i></button>` : ''}
          </span>
          <span class="badge bg-surface-subtle text-muted border border-border" style="font-size:10px;">u/s ${_esc(c.filing || '139(1)')}</span>
        </div>

        <!-- Footer Actions -->
        <div class="d-flex align-items-center gap-1.5 mt-3 pt-2 border-top">
          ${isTrash ? `
            <button class="btn btn-sm btn-outline-success py-1 px-3 flex-fill d-flex align-items-center justify-content-center gap-1" title="Restore to Active Database" onclick="App.restoreClient('${_esc(c.id)}')">
              <i class="bi bi-arrow-counterclockwise"></i> Restore
            </button>
            <button class="btn btn-sm btn-outline-danger py-1 px-3 flex-fill d-flex align-items-center justify-content-center gap-1" title="Delete Permanently" onclick="App.permanentDeleteClient('${_esc(c.id)}')">
              <i class="bi bi-trash-fill"></i> Delete Permanently
            </button>
          ` : `
            <button class="btn btn-sm btn-outline-success py-1 px-2 flex-fill" title="Print Tax Computation" onclick="App.printClient('${_esc(c.id)}')">
              <i class="bi bi-printer-fill me-1"></i>Comp
            </button>
            <button class="btn btn-sm btn-outline-primary py-1 px-2 flex-fill" title="Print ITR-V Acknowledgement" onclick="App.printClientAck('${_esc(c.id)}')">
              <i class="bi bi-file-earmark-check-fill me-1"></i>Ack
            </button>
            <button class="btn btn-sm btn-outline-secondary py-1 px-1.5" title="Edit Computation" onclick="App.editClient('${_esc(c.id)}')">
              <i class="bi bi-pencil-fill"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary py-1 px-1.5" title="Duplicate Client" onclick="App.duplicateClient('${_esc(c.id)}')">
              <i class="bi bi-copy"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary py-1 px-1.5" title="Download JSON" onclick="App.downloadClientRecord('${_esc(c.id)}')">
              <i class="bi bi-download"></i>
            </button>
            <button class="btn btn-sm btn-outline-danger py-1 px-1.5" title="Move to Recycle Bin" onclick="App.deleteClient('${_esc(c.id)}')">
              <i class="bi bi-trash-fill"></i>
            </button>
          `}
        </div>
      </div>
    `;
  }

  function _renderClientTable(data) {
    const isTrash = currentClientTab === 'trash';
    const allActive = DB.all();
    const allTrash = (DB.trash && DB.trash()) || [];

    const badgeActive = document.getElementById('badge-active-count');
    const badgeTrash  = document.getElementById('badge-trash-count');
    const badgeSalary = document.getElementById('badge-salary-slip-count');
    if (badgeActive) badgeActive.textContent = allActive.length;
    if (badgeTrash)  badgeTrash.textContent  = allTrash.length;
    if (badgeSalary && typeof DB !== 'undefined' && typeof DB.getSlipCustomers === 'function') {
      badgeSalary.textContent = DB.getSlipCustomers().length;
    }

    const restoreSelectedBtn = document.getElementById('btn-restore-selected');
    if (restoreSelectedBtn) {
      restoreSelectedBtn.style.display = (isTrash && selectedClientIds.size > 0) ? 'inline-block' : 'none';
    }

    const btnBulk = document.getElementById('btn-bulk-delete');
    if (btnBulk) {
      btnBulk.className = isTrash ? 'btn btn-danger btn-sm' : 'btn btn-outline-danger btn-sm';
      btnBulk.innerHTML = isTrash
        ? `<i class="bi bi-trash-fill me-1"></i>Delete Permanently (<span id="bulk-selected-count">${selectedClientIds.size}</span>)`
        : `<i class="bi bi-trash3 me-1"></i>Move to Trash (<span id="bulk-selected-count">${selectedClientIds.size}</span>)`;
    }

    // Update KPI stat numbers
    const csTotal = document.getElementById('cs-total');
    const csRefund = document.getElementById('cs-refund');
    const csPayable = document.getElementById('cs-payable');
    const csNil = document.getElementById('cs-nil');
    if (csTotal) csTotal.textContent = allActive.length;
    if (csRefund) csRefund.textContent = allActive.filter(c => (c.computation?.refund || 0) > 0).length;
    if (csPayable) csPayable.textContent = allActive.filter(c => (c.computation?.taxDue || 0) > 0).length;
    if (csNil) csNil.textContent = allActive.filter(c => (c.computation?.refund || 0) === 0 && (c.computation?.taxDue || 0) === 0).length;

    // Highlight stat cards if status filter matches
    const curStatus = document.getElementById('clientFilterStatus')?.value || '';
    const statCards = document.querySelectorAll('.client-stats-row .client-stat-card');
    if (statCards.length >= 4) {
      statCards[0].classList.toggle('active-stat-card', curStatus === '');
      statCards[1].classList.toggle('active-stat-card', curStatus === 'refund');
      statCards[2].classList.toggle('active-stat-card', curStatus === 'payable');
      statCards[3].classList.toggle('active-stat-card', curStatus === 'nil');
    }

    const clients = data || _getFilteredClients();
    const grid    = document.getElementById('clientGrid');
    const noMsg   = document.getElementById('no-clients');
    const tbody   = document.getElementById('clientTbody');

    // Show/hide reset button
    const hasFilter = (document.getElementById('clientSearch')?.value || '') !== '' ||
                      (document.getElementById('clientFilterAY')?.value || '') !== '' ||
                      (document.getElementById('clientFilterStatus')?.value || '') !== '' ||
                      (document.getElementById('clientFilterType')?.value || '') !== '' ||
                      (document.getElementById('clientSortBy')?.value || 'date-desc') !== 'date-desc';
    const resetBtn = document.getElementById('btn-reset-client-filters');
    if (resetBtn) resetBtn.style.display = hasFilter ? 'inline-block' : 'none';

    // Update filter summary text
    const summaryEl = document.getElementById('client-filter-summary');
    if (summaryEl) {
      const totalIncome = clients.reduce((sum, c) => sum + (c.computation?.totalIncome || 0), 0);
      const totalRefund = clients.reduce((sum, c) => sum + (c.computation?.refund || 0), 0);
      summaryEl.textContent = `${clients.length} of ${isTrash ? allTrash.length : allActive.length} Active Clients | Total Income: ₹ ${totalIncome.toLocaleString('en-IN')}${totalRefund > 0 ? ` | Refunds: ₹ ${totalRefund.toLocaleString('en-IN')}` : ''}`;
    }

    _updateClientViewModeButtons();

    if (!clients.length) {
      if (grid) grid.innerHTML = '';
      if (noMsg) {
        noMsg.style.display = 'block';
        const titleEl = noMsg.querySelector('.empty-title');
        const subEl = noMsg.querySelector('.empty-sub');
        if (titleEl) titleEl.textContent = isTrash ? 'Recycle Bin is empty' : (hasFilter ? 'No matching clients found' : 'No clients found');
        if (subEl) subEl.textContent = isTrash ? 'Deleted clients will appear here and can be restored' : (hasFilter ? 'Try clearing or modifying your search / filter criteria' : 'Create your first computation to get started');
        const createBtn = noMsg.querySelector('button');
        if (createBtn) createBtn.style.display = isTrash ? 'none' : 'inline-block';
      }
      if (tbody) tbody.innerHTML = '';
      _updateBulkSelectionUI(clients);
      return;
    }
    if (noMsg) noMsg.style.display = 'none';

    // RENDER: Either Dense List/Table View or Card Grid View
    if (_clientViewMode === 'list') {
      if (grid) {
        grid.className = 'client-table-view';
        grid.style.display = 'block';
        grid.innerHTML = `
          <div class="client-table-responsive">
            <table class="client-table table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th style="width:38px;" class="text-center">
                    <input type="checkbox" class="form-check-input" id="selectAllClientsHeader" onchange="App.toggleSelectAllClients(this.checked)" aria-label="Select all" />
                  </th>
                  <th style="min-width:210px;">Client Name &amp; PAN</th>
                  <th style="min-width:130px;">AY &amp; Regime</th>
                  <th style="min-width:140px;">ITR Form &amp; Section</th>
                  <th class="text-end" style="min-width:130px;">Total Income</th>
                  <th class="text-center" style="min-width:135px;">Tax Result</th>
                  <th style="min-width:145px;">Ack No &amp; Filing</th>
                  <th style="min-width:125px;">Contact</th>
                  <th class="text-end" style="min-width:160px;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${clients.map(c => _renderClientTableRowHtml(c, isTrash)).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    } else {
      // Card Grid View
      if (grid) {
        grid.className = 'client-grid';
        grid.style.display = 'grid';
        grid.innerHTML = clients.map(c => _renderClientCardHtml(c, isTrash)).join('');
      }
    }

    _updateBulkSelectionUI(clients);

    // Keep hidden tbody in sync for data compatibility
    if (tbody) {
      tbody.innerHTML = clients.map((c, i) => {
        const comp = c.computation || {};
        return `<tr><td>${i+1}</td><td>${_esc(c.name)}</td><td>${_esc(c.pan)}</td><td>${_esc(c.mobile)}</td><td>${_esc(c.ay)}</td><td>${(comp.totalIncome)||0}</td><td></td><td></td></tr>`;
      }).join('');
    }
  }

  function switchClientDbTab(tab) {
    currentClientTab = tab;
    selectedClientIds.clear();

    const activeBtn = document.getElementById('tab-clients-active');
    const salaryBtn = document.getElementById('tab-clients-salary');
    const trashBtn  = document.getElementById('tab-clients-trash');
    const trashBar  = document.getElementById('trash-actions-bar');
    const filterPanel = document.getElementById('client-filter-panel');
    const bulkBar   = document.getElementById('client-bulk-bar');
    const clientGrid = document.getElementById('clientGrid');
    const noClients = document.getElementById('no-clients');
    const salaryContainer = document.getElementById('salarySlipClientsContainer');

    if (activeBtn) activeBtn.classList.toggle('active', tab === 'active');
    if (salaryBtn) salaryBtn.classList.toggle('active', tab === 'salary-slip');
    if (trashBtn)  trashBtn.classList.toggle('active', tab === 'trash');
    if (trashBar)  trashBar.style.display = tab === 'trash' ? 'flex' : 'none';

    if (tab === 'salary-slip') {
      if (filterPanel) filterPanel.style.display = 'none';
      if (bulkBar) bulkBar.style.display = 'none';
      if (clientGrid) clientGrid.style.display = 'none';
      if (noClients) noClients.style.display = 'none';
      if (salaryContainer) {
        salaryContainer.style.display = 'block';
        _renderSalarySlipClientsInMainView();
      }
    } else {
      if (filterPanel) filterPanel.style.display = 'block';
      if (salaryContainer) salaryContainer.style.display = 'none';
      if (bulkBar) bulkBar.style.display = 'flex';
      if (clientGrid) clientGrid.style.display = 'block';
      _renderClientTable();
    }
  }

  function restoreClient(id) {
    DB.restore(id);
    showCloudToast('Client restored to active database', 'success');
    _renderClientTable();
    _refreshDashboard();
  }

  function permanentDeleteClient(id) {
    if (!confirm('Permanently delete this client record? This action cannot be undone.')) return;
    DB.permanentRemove(id);
    showCloudToast('Client record permanently removed', 'warning');
    _renderClientTable();
    _refreshDashboard();
  }

  function restoreSelectedClients() {
    if (!selectedClientIds.size) return;
    const count = DB.bulkRestore(Array.from(selectedClientIds));
    selectedClientIds.clear();
    showCloudToast(`${count} clients restored to active database`, 'success');
    _renderClientTable();
    _refreshDashboard();
  }

  function emptyTrash() {
    const trashCount = (DB.trash && DB.trash().length) || 0;
    if (!trashCount) {
      alert('Recycle Bin is already empty.');
      return;
    }
    if (!confirm(`Permanently delete all ${trashCount} records in the Recycle Bin? This action is irreversible.`)) return;
    DB.emptyTrash();
    showCloudToast('Recycle Bin emptied', 'warning');
    _renderClientTable();
    _refreshDashboard();
  }

  // ── Bulk Client Operations ────────────────────────────────
  function toggleClientSelect(id, isChecked) {
    if (isChecked) {
      selectedClientIds.add(id);
    } else {
      selectedClientIds.delete(id);
    }
    const card = document.getElementById(`client-card-${id}`);
    if (card) {
      card.classList.toggle('selected-card', isChecked);
    }
    const row = document.getElementById(`client-row-${id}`);
    if (row) {
      row.classList.toggle('selected-row', isChecked);
    }
    _updateBulkSelectionUI();
  }

  function toggleSelectAllClients(checked) {
    const clients = _getFilteredClients();
    if (checked) {
      clients.forEach(c => selectedClientIds.add(c.id));
    } else {
      selectedClientIds.clear();
    }
    _renderClientTable(clients);
  }

  function _updateBulkSelectionUI(currentClients) {
    const clients = currentClients || _getFilteredClients();
    const count = selectedClientIds.size;
    const btnBulk = document.getElementById('btn-bulk-delete');
    const badgeCount = document.getElementById('bulk-selected-count');
    const totalBadge = document.getElementById('client-count-badge');
    const selectAllChk = document.getElementById('selectAllClients');
    const selectAllHeader = document.getElementById('selectAllClientsHeader');

    if (btnBulk) btnBulk.style.display = count > 0 ? 'inline-block' : 'none';
    if (badgeCount) badgeCount.textContent = count;
    if (totalBadge) {
      totalBadge.textContent = count > 0 ? `${count} of ${clients.length} selected` : `${clients.length} Active Clients total`;
    }
    if (selectAllChk && clients.length > 0) {
      const allSelected = clients.every(c => selectedClientIds.has(c.id));
      selectAllChk.checked = allSelected;
      selectAllChk.indeterminate = count > 0 && !allSelected;
    }
    if (selectAllHeader && clients.length > 0) {
      const allSelected = clients.every(c => selectedClientIds.has(c.id));
      selectAllHeader.checked = allSelected;
      selectAllHeader.indeterminate = count > 0 && !allSelected;
    }
  }

  function bulkDeleteSelectedClients() {
    const count = selectedClientIds.size;
    if (count === 0) return;
    if (currentClientTab === 'trash') {
      if (!confirm(`Permanently delete ${count} selected client record(s)? This action cannot be undone.`)) return;
      DB.bulkPermanentRemove(Array.from(selectedClientIds));
      selectedClientIds.clear();
      showCloudToast(`${count} client records permanently removed`, 'warning');
    } else {
      if (!confirm(`Move ${count} selected client record(s) to Recycle Bin? You can restore them within 30 days.`)) return;
      DB.bulkRemove(Array.from(selectedClientIds));
      selectedClientIds.clear();
      showCloudToast(`${count} client records moved to Recycle Bin`, 'success');
    }
    _refreshDashboard();
    _renderClientTable();
  }

  function exportClientsCSV() {
    const ids = selectedClientIds.size > 0 ? Array.from(selectedClientIds) : null;
    const csvContent = DB.exportCSV(ids);
    if (!csvContent) {
      alert('No client records to export.');
      return;
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `SS_INFOTECH_Clients_${dateStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function searchClients() {
    if (currentClientTab === 'salary-slip') {
      _renderSalarySlipClientsInMainView();
      return;
    }
    _renderClientTable();
  }

  function editClient(id) {
    const c = DB.findById(id);
    if (!c) return;
    editingClientId = id;
    navTo('new-computation');

    setTimeout(() => {
      _setVal('f-name',    c.name);
      _setVal('f-father',  c.father);
      _setVal('f-pan',     c.pan);
      _setVal('f-dob',     c.dob);
      _setVal('f-mobile',  c.mobile);
      _setVal('f-email',   c.email);
      _setVal('f-address', c.address);
      _setVal('f-ward',    c.ward);
      _setSelect('f-gender',  c.gender);
      _setSelect('f-status',  c.status);
      _setSelect('f-ay',      c.ay);
      _setSelect('f-filing',  c.filing);
      _setSelect('f-presumptive-section', c.presumptiveSection || '44AD');
      _setSelect('f-regime',  c.regime || 'New');
      onPresumptiveSectionChange();
      _setSelect('f-nature',  c.nature);
      _setVal('f-bcode',   c.bcode);
      _setVal('f-bname',   c.bname);
      _setSelect('f-form-no', c.formNumber || (c.nature ? 'ITR-4' : 'ITR-1'));
      onFormNumberChange();

      const isSal = (c.formNumber === 'ITR-1' || c.isSalaried || (c.salaryGross || (c.incomeInputs && c.incomeInputs.salaryGross) > 0));
      if (isSal) {
        _setVal('f-emp-name', c.employerName || (c.incomeInputs && c.incomeInputs.employerName) || '');
        _setSelect('f-emp-cat', c.employerCategory || (c.incomeInputs && c.incomeInputs.employerCategory) || 'Private');
        _setVal('f-emp-tan', c.employerTan || (c.incomeInputs && c.incomeInputs.employerTan) || '');
      }

      _setVal('f-ack-no',     c.ackNo || '');
      _setVal('f-filing-date', c.filingDate || '');
      _setSelect('f-evc-mode', c.evcMode || 'Aadhaar OTP');

      if (c.banks) { banks = c.banks; _renderBanks(); }

      const salGross = c.salaryGross || (c.incomeInputs && c.incomeInputs.salaryGross) || 0;
      if (isSal || salGross > 0) {
        selectedIncome.salary = true;
        const salCard = document.getElementById('toggle-salary');
        if (salCard) {
          salCard.classList.add('selected');
          const chk = salCard.querySelector('.itc-check');
          if (chk) chk.innerHTML = '<i class="bi bi-check-circle-fill"></i>';
        }
      }

      const hasDeds = (c.deduction80C > 0 || c.deduction80D > 0 || c.deduction80CCD1B > 0 || c.deduction80G > 0);
      if (hasDeds) {
        selectedIncome.deductions = true;
        const dedCard = document.getElementById('toggle-deductions');
        if (dedCard) {
          dedCard.classList.add('selected');
          const chk = dedCard.querySelector('.itc-check');
          if (chk) chk.innerHTML = '<i class="bi bi-check-circle-fill"></i>';
        }
      }

      if (c.incomeInputs) {
        _setVal('f-income',  c.incomeInputs.desiredIncome);
        if (c.incomeInputs.salaryMonthly) {
          _setVal('f-sal-monthly', c.incomeInputs.salaryMonthly);
        } else if (c.incomeInputs.desiredIncome) {
          _setVal('f-sal-monthly', Math.round(c.incomeInputs.desiredIncome / 12));
        }
        _setVal('f-savings', c.incomeInputs.savings);
        _setVal('f-stcg',    c.incomeInputs.stcg);
        _setVal('f-pl',      c.incomeInputs.pl);
        if (c.incomeInputs.stcg > 0) { selectedIncome.stcg = true; }
        if (c.incomeInputs.pl   > 0) { selectedIncome.pl   = true; }
        _renderIncomeInputs();

        if (salGross > 0) _setVal('f-sal-gross', salGross);
        const salPtax = c.salaryPtax || (c.incomeInputs && c.incomeInputs.salaryPtax) || 0;
        if (salPtax > 0) _setVal('f-sal-ptax', salPtax);
        const salHra = c.salaryHra || (c.incomeInputs && c.incomeInputs.salaryHra) || 0;
        if (salHra > 0) _setVal('f-sal-hra', salHra);
        const salTds = c.salaryTds !== undefined ? c.salaryTds : ((c.incomeInputs && c.incomeInputs.salaryTds) || (c.tds && c.tds.tds192) || 0);
        if (salTds > 0) {
          _setVal('f-sal-tds', salTds);
          const elSub = document.getElementById('f-sal-tds-sub');
          if (elSub) elSub.value = salTds;
        }

        if (c.deduction80C) _setVal('f-ded-80c', c.deduction80C);
        if (c.deduction80D) _setVal('f-ded-80d', c.deduction80D);
        if (c.deduction80CCD1B) _setVal('f-ded-80ccd', c.deduction80CCD1B);
        if (c.deduction80G) _setVal('f-ded-80g', c.deduction80G);

        recalcIncome();

        if (c.incomeInputs.balanceSheet && !isSal) {
          selectedIncome.bs = true;
          const bsCard = document.getElementById('toggle-bs');
          if (bsCard) {
            bsCard.classList.add('selected');
            bsCard.querySelector('.itc-check').innerHTML = '<i class="bi bi-check-circle-fill"></i>';
          }
          _renderBalanceSheet();
          const bs = c.incomeInputs.balanceSheet;
          const el = (id, v) => { const e = document.getElementById(id); if (e) e.value = v || 0; };
          el('bal-cash', bs.assets?.cash);
          el('bal-bank', bs.assets?.bank);
          el('bal-stock', bs.assets?.stock);
          el('bal-debtors', bs.assets?.debtors);
          el('bal-fixed', bs.assets?.fixed);
          el('bal-capital', bs.liabilities?.capital);
          el('bal-provtax', bs.liabilities?.provtax);
          el('bal-creditors', bs.liabilities?.creditors);
          el('bal-loan', bs.liabilities?.loan);
          el('bal-netprofit', bs.liabilities?.netprofit);
          recalcBS();
        } else if (isSal) {
          if (c.incomeInputs.balanceSheet && Object.keys(c.incomeInputs.balanceSheet).length > 0) {
            selectedIncome.bs = true;
            const bsCard = document.getElementById('toggle-bs');
            if (bsCard) {
              bsCard.classList.add('selected');
              bsCard.querySelector('.itc-check').innerHTML = '<i class="bi bi-check-circle-fill"></i>';
            }
            _renderBalanceSheet();
          } else {
            selectedIncome.bs = false;
            const bsCard = document.getElementById('toggle-bs');
            if (bsCard) {
              bsCard.classList.remove('selected');
              const chk = bsCard.querySelector('.itc-check');
              if (chk) chk.innerHTML = '<i class="bi bi-circle"></i>';
            }
            _renderBalanceSheet();
          }
        }
      }

      if (c.selectedDeductors && c.selectedDeductors.length > 0) {
        const dedContainer = document.getElementById('f-deductor-container');
        if (dedContainer) {
          const autoCard = dedContainer.querySelector('.ded-card.auto-card');
          if (autoCard) {
            autoCard.classList.remove('selected');
            const icon = autoCard.querySelector('.ded-card-check i');
            if (icon) icon.className = 'bi bi-circle';
          }
          const admin = DB.getAdmin();
          (admin.deductors || []).forEach((d, idx) => {
            const isMatch = c.selectedDeductors.some(sd => sd.tan === d.tan || sd.name === d.name);
            const card = dedContainer.querySelector(`.ded-card[data-value="${idx}"]`);
            if (card && isMatch) {
              card.classList.add('selected');
              const icon = card.querySelector('.ded-card-check i');
              if (icon) icon.className = 'bi bi-check-circle-fill';
            }
          });
        }
      }

      currentStep = 2;
      _goToStep(2, { skipValidation: true, silentDraft: true });
      _syncItrCards(c.formNumber || (c.nature ? 'ITR-4' : 'ITR-1'));
      _wizardDraftDirty = true;
      _scheduleWorkspaceDraftSave({ immediate: true });
    }, 100);
  }

  function deleteClient(id) {
    if (currentClientTab === 'trash') {
      permanentDeleteClient(id);
      return;
    }
    if (!confirm('Move this client to Recycle Bin? You can restore it anytime within 30 days.')) return;
    DB.remove(id);
    showCloudToast('Client moved to Recycle Bin', 'info');
    _renderClientTable();
    _refreshDashboard();
  }

  function duplicateClient(id) {
    DB.duplicate(id);
    _renderClientTable();
    _refreshDashboard();
  }

  function printClient(id) {
    const c = DB.findById(id);
    if (!c) return;

    editingClientId = id;
    const admin = DB.getAdmin();

    const stcgAmt    = c.computation?.stcg || 0;
    const stcgDetails = (c.stcgDetails && c.stcgDetails.length)
      ? c.stcgDetails
      : (stcgAmt > 0 ? _generateSTCGDetails(stcgAmt) : []);

    const bankInterest = (c.bankInterest && c.bankInterest.length)
      ? c.bankInterest
      : InterestEngine.distribute(c.computation?.savingsInterest || 0, c.banks || []);

    const data = {
      client:       c,
      computation:  c.computation,
      tds:          c.tds || { totalTDS:0, entries:[] },
      bankInterest,
      banks:        c.banks || [],
      stcgDetails,
      turnover:     c.turnover || 0,
      profitPct:    c.profitPct || 20,
      compNo:       c.compNo || ('CMP-' + new Date().getFullYear() + '-000001'),
      adminConfig:  admin,
    };

    _renderReportHTML(data);

    const modalEl = document.getElementById('reportModal');
    if (modalEl) {
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }

    // Auto-trigger print after modal is shown
    modalEl.addEventListener('shown.bs.modal', function handler() {
      modalEl.removeEventListener('shown.bs.modal', handler);
      setTimeout(() => triggerPrint(), 200);
    });
  }

  function printClientAck(id) {
    selectedReport = 'ack';
    const btnC = document.getElementById('rt-classic');
    const btnM = document.getElementById('rt-modern');
    const btnA = document.getElementById('rt-ack');
    if (btnC) btnC.classList.toggle('active', false);
    if (btnM) btnM.classList.toggle('active', false);
    if (btnA) btnA.classList.toggle('active', true);
    printClient(id);
  }

  function _setVal(id, v)    { const el = document.getElementById(id); if (el) el.value = v || ''; }
  function _setSelect(id, v) { const el = document.getElementById(id); if (el && v) el.value = v; }

  // ── Dashboard ───────────────────────────────────────────────
  function _refreshDashboard() {
    const s = DB.stats();
    _setText('stat-today',   s.today);
    _setText('stat-clients', s.total);
    _setText('stat-refund',  s.refund);
    _setText('stat-payable', s.payable);
    _renderRecentClients(s.recent);
    _renderAYChart(s.byAY);
    const dashDate = document.getElementById('dashDate');
    if (dashDate) {
      const now = new Date();
      const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
      dashDate.textContent = now.toLocaleDateString('en-IN', options);
    }
    const ayBadge = document.getElementById('currentAY');
    if (ayBadge) {
      const ayVal = _v('f-ay') || '2026-27';
      const label = ayVal === '2026-27' ? ayVal + ' (Current A.Y.)' : ayVal;
      ayBadge.innerHTML = '<i class="bi bi-calendar3"></i> AY ' + label;
    }
  }

  function _renderRecentClients(list) {
    const el = document.getElementById('recentClients');
    if (!el) return;
    if (!list || !list.length) {
      el.innerHTML = '<div class="text-center py-4" style="font-size:13px;color:rgba(212,228,250,0.5)!important"><i class="bi bi-inbox me-2"></i>No computation records found yet</div>';
      return;
    }
    el.innerHTML = list.map((c, idx) => {
      const avatarClass = 'recent-avatar-' + (idx % 4);
      const initials = _esc((c.name || 'C').trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'C');
      return `
        <div class="recent-item" onclick="App.editClient('${_esc(c.id)}')">
          <div class="recent-avatar ${avatarClass}">${initials}</div>
          <div style="min-width:0;flex:1">
            <div class="recent-name">${_esc(c.name) || 'Unnamed Client'}</div>
            <div class="recent-pan">${_esc(c.pan) || 'PAN: —'} &nbsp;&bull;&nbsp; ${_esc(c.mobile) || 'No Mobile'}</div>
          </div>
          <div class="recent-ay">AY ${_esc(c.ay) || '2026-27'}</div>
        </div>
      `;
    }).join('');
  }

  function _renderAYChart(byAY) {
    const canvas = document.getElementById('chartAY');
    if (!canvas || typeof Chart === 'undefined') return;

    let labels = Object.keys(byAY || {});
    let values = Object.values(byAY || {});

    // If no client records exist yet, provide default AY slots with 0s for a beautiful, populated empty-state chart
    if (!labels.length) {
      labels = ['2023-24', '2024-25', '2025-26', '2026-27'];
      values = [0, 0, 0, 0];
    }

    if (chartAY) chartAY.destroy();
    chartAY = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Clients',
          data: values,
          backgroundColor: ['#8083ff', '#571bc1', '#10b981', '#fbbf24', '#f87171'].slice(0, labels.length),
          borderRadius: 8,
          borderSkipped: false,
          maxBarThickness: 38,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(5, 20, 36, 0.92)',
            titleColor: '#ffffff',
            bodyColor: '#c0c1ff',
            borderColor: 'rgba(192, 193, 255, 0.25)',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              label: (ctx) => `Filed Clients: ${ctx.parsed.y}`
            }
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(255, 255, 255, 0.04)' },
            ticks: {
              color: 'rgba(212, 228, 250, 0.75)',
              font: { family: 'Inter', size: 11, weight: 600 }
            }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: {
              stepSize: 1,
              color: 'rgba(212, 228, 250, 0.65)',
              font: { family: 'Inter', size: 11 }
            }
          }
        }
      },
    });
  }

  function _setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  // ── Admin Panel ─────────────────────────────────────────────
  function _initAdminPanel(opts = {}) {
    // Reset tab filter so all setting cards are fully visible when viewing Admin
    if (typeof filterAdminSection === 'function') {
      filterAdminSection('all');
    }

    const admin = DB.getAdmin();
    _setVal('admin-profit',    admin.profitPct  || 20);
    _setVal('admin-int-min',   admin.intMin     || 1200);
    _setVal('admin-int-max',   admin.intMax     || 8000);
    _setVal('admin-194h',      admin.rate194H   || 0.20);
    _setVal('admin-194c',      admin.rate194C   || 0.05);
    _setVal('admin-194nf',     admin.rate194NF  || 0.012);
    _setVal('admin-company',   admin.company    || 'SS INFOTECH');
    _setVal('admin-footer',    admin.footer     || 'Professional Tax Computation Services');
    _setVal('admin-signatory', admin.signatory || 'Proprietor');

    // Individual isolated renderers with error boundaries
    try { _renderAYTable(); } catch (e) { console.error('Error rendering AY table:', e); }
    try { _renderCustomAYs(); } catch (e) { console.error('Error rendering custom AYs:', e); }
    try { _renderDeductors(); } catch (e) { console.error('Error rendering deductors:', e); }
    try { _renderBankConfigs(); } catch (e) { console.error('Error rendering bank configs:', e); }
    try { _renderNatureCodes(); } catch (e) { console.error('Error rendering nature codes:', e); }
    try { _renderSlipCompanies(); } catch (e) { console.error('Error rendering slip companies:', e); }
    try { _populateDynamicDropdowns(); } catch (e) { console.error('Error populating dynamic dropdowns:', e); }
    try { updateProjectStorageStats(); } catch (e) { console.error('Error updating storage stats:', e); }
    try { _initSupabaseUI({ skipCloudTest: !!opts.skipCloudTest, skipTopbarUpdate: !!opts.skipCloudTest }); } catch (e) { console.error('Error initializing Supabase UI:', e); }
    try { _updateAdminSummaryStats(); } catch (e) { console.error('Error updating admin summary stats:', e); }
    try { _updateAdminPinDisplays(); } catch (e) { console.error('Error updating admin PIN displays:', e); }
  }

  function _updateAdminSummaryStats() {
    try {
      const admin = DB.getAdmin();
      const banksList = typeof _getBankConfigObjects === 'function' ? _getBankConfigObjects() : (admin.bankConfigs || []);
      const banksCount = banksList.length;
      const compsList = (typeof DB !== 'undefined' && typeof DB.getSlipCompanies === 'function') ? DB.getSlipCompanies() : (admin.slipCompanies || []);
      const compsCount = compsList.length;
      const dedsCount = (admin.deductors || []).length;
      const tradesList = typeof _getNatureCodes === 'function' ? _getNatureCodes() : (admin.natureCodes || []);
      const tradesCount = tradesList.length;
      const cloudStatus = (typeof SupabaseSync !== 'undefined' && (typeof SupabaseSync.isConfigured === 'function' ? SupabaseSync.isConfigured() : !!SupabaseSync.getConfig()?.url)) ? 'Cloud' : 'Local';

      _setText('admin-stat-banks', banksCount);
      _setText('admin-stat-companies', compsCount);
      _setText('admin-stat-deductors', dedsCount);
      _setText('admin-stat-trades', tradesCount);
      _setText('admin-stat-cloud', cloudStatus);
    } catch (e) {
      console.warn('Error in _updateAdminSummaryStats:', e);
    }
  }

  function saveAdminConfig() {
    const oldAdmin = DB.getAdmin();
    const admin = {
      ...oldAdmin,
      profitPct:  parseFloat(document.getElementById('admin-profit')?.value)  || 20,
      intMin:     parseFloat(document.getElementById('admin-int-min')?.value) || 1200,
      intMax:     parseFloat(document.getElementById('admin-int-max')?.value) || 8000,
      rate194H:   parseFloat(document.getElementById('admin-194h')?.value)    || 0.20,
      rate194C:   parseFloat(document.getElementById('admin-194c')?.value)    || 0.05,
      rate194NF:  parseFloat(document.getElementById('admin-194nf')?.value)   || 0.012,
      company:    document.getElementById('admin-company')?.value    || 'SS INFOTECH',
      footer:     document.getElementById('admin-footer')?.value     || 'Professional Tax Computation Services',
      signatory:  document.getElementById('admin-signatory')?.value  || 'Proprietor',
    };
    DB.saveAdmin(admin);
    _updateAdminSummaryStats();
    alert('✅ Configuration saved successfully!');
  }

  const BACKUP_FORMAT = 'ss-infotech-local-backup';
  const BACKUP_VERSION = 1;
  const BACKUP_JSON_KEYS = {
    ssinfotech_clients: 'array',
    ssinfotech_admin: 'object',
    ssinfotech_slip_companies: 'array',
    ssinfotech_slip_records: 'array',
    ssinfotech_statement_records: 'array',
    ssinfotech_deleted_tombstones: 'object',
    ssinfotech_workspace_draft: 'object',
  };

  function _backupKeys() {
    if (typeof DB !== 'undefined' && typeof DB.storageKeys === 'function') {
      return DB.storageKeys();
    }
    return Object.keys(localStorage).filter(key =>
      key === 'theme' || key.startsWith('ssinfotech_')
    ).sort();
  }

  function _exportAllData() {
    if (typeof DB !== 'undefined' && typeof DB.exportAll === 'function') {
      return DB.exportAll();
    }
    const data = {};
    _backupKeys().forEach(key => { data[key] = localStorage.getItem(key); });
    return data;
  }

  function downloadLocalBackup() {
    try {
      const data = _exportAllData();
      const backup = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        createdAt: new Date().toISOString(),
        data,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `ss-infotech-backup-${date}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(`Backup could not be created. ${error.message}`);
    }
  }

  function _validateBackup(backup) {
    if (!backup || backup.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION) {
      throw new Error('This is not a supported SS INFOTECH backup file.');
    }
    if (!backup.data || Array.isArray(backup.data) || typeof backup.data !== 'object') {
      throw new Error('The backup data is missing or invalid.');
    }

    Object.entries(backup.data).forEach(([key, value]) => {
      if (key !== 'theme' && !key.startsWith('ssinfotech_')) {
        throw new Error(`The backup contains an unsupported storage key: ${key}`);
      }
      if (typeof value !== 'string') {
        throw new Error(`The backup value for ${key} is invalid.`);
      }
      if (/^ssinfotech_comp_seq_\d{4}$/.test(key)) {
        if (!/^\d+$/.test(value)) throw new Error(`The employee sequence ${key} is invalid.`);
        return;
      }
      if (key === 'theme') {
        if (!['light', 'dark'].includes(value)) throw new Error('The saved theme is invalid.');
        return;
      }
      if (key === 'ssinfotech_supabase_config' || key === 'ssinfotech_device_id' ||
          key === 'ssinfotech_last_mutation' || key === 'ssinfotech_client_view_mode' ||
          key === 'ssinfotech_sync_pulse' || key === 'ssinfotech_draft_pulse') {
        // Older backups captured these per-device keys; accept and ignore them.
        return;
      }
      if (!(key in BACKUP_JSON_KEYS)) {
        throw new Error(`The backup contains an unsupported application key: ${key}`);
      }
      let parsed;
      try { parsed = JSON.parse(value); }
      catch { throw new Error(`The stored JSON for ${key} is invalid.`); }
      const expected = BACKUP_JSON_KEYS[key];
      if (expected === 'array' && !Array.isArray(parsed)) {
        throw new Error(`${key} must contain a list.`);
      }
      if (expected === 'object' && (!parsed || Array.isArray(parsed) || typeof parsed !== 'object')) {
        throw new Error(`${key} must contain an object.`);
      }
    });
  }

  function restoreLocalBackup(input) {
    const file = input?.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('The selected backup is larger than the supported 10 MB limit.');
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const backup = JSON.parse(reader.result);
        _validateBackup(backup);
        const created = backup.createdAt ? new Date(backup.createdAt).toLocaleString('en-IN') : 'unknown date';
        if (!confirm(`Restore backup from ${created}?\n\nThis will replace all current local application data. This action cannot be undone.`)) return;

        const current = _exportAllData();
        try {
          if (typeof DB !== 'undefined' && typeof DB.importAll === 'function') {
            await DB.importAll(backup.data);
          } else {
            _backupKeys().forEach(key => localStorage.removeItem(key));
            Object.entries(backup.data).forEach(([key, value]) => localStorage.setItem(key, value));
          }
        } catch (storageError) {
          if (typeof DB !== 'undefined' && typeof DB.importAll === 'function') {
            await DB.importAll(current);
          } else {
            _backupKeys().forEach(key => localStorage.removeItem(key));
            Object.entries(current).forEach(([key, value]) => localStorage.setItem(key, value));
          }
          throw storageError;
        }

        alert('Backup restored successfully. The application will now reload.');
        window.location.reload();
      } catch (error) {
        alert(`Backup could not be restored. ${error.message}`);
      } finally {
        input.value = '';
      }
    };
    reader.onerror = () => {
      alert('The selected backup file could not be read.');
      input.value = '';
    };
    reader.readAsText(file);
  }

  // ── Supabase Cloud Sync Handlers ────────────────────────────
  let _supabaseEventBound = false;

  function _updateTopbarCloudState(status, message) {
    const iconEl = document.getElementById('topbarCloudIcon');
    const textEl = document.getElementById('topbarCloudText');
    if (!iconEl || !textEl) return;

    textEl.textContent = message;
    iconEl.className = 'cloud-pill-icon';

    if (status === 'synced') {
      iconEl.innerHTML = '<i class="bi bi-cloud-check-fill"></i>';
      iconEl.style.color = 'var(--green)';
    } else if (status === 'realtime') {
      iconEl.classList.add('realtime-pulse');
      iconEl.innerHTML = '<i class="bi bi-broadcast-pin"></i>';
      iconEl.style.color = '#38bdf8';
    } else if (status === 'syncing' || status === 'checking') {
      iconEl.classList.add('syncing');
      iconEl.innerHTML = '<i class="bi bi-arrow-repeat"></i>';
      iconEl.style.color = 'var(--primary-light)';
    } else if (status === 'update') {
      iconEl.classList.add('update-available');
      iconEl.innerHTML = '<i class="bi bi-cloud-download-fill"></i>';
      iconEl.style.color = 'var(--amber)';
    } else if (status === 'offline') {
      iconEl.classList.add('offline');
      iconEl.innerHTML = '<i class="bi bi-cloud-slash-fill"></i>';
      iconEl.style.color = 'var(--text-subtle)';
    } else {
      iconEl.innerHTML = '<i class="bi bi-cloud-fill"></i>';
      iconEl.style.color = 'var(--primary-light)';
    }
  }

  function showCloudToast(message, type = 'info', title = 'SS INFOTECH') {
    if (typeof message === 'object' && message !== null) {
      _showCloudToast(message);
    } else {
      _showCloudToast({ title, message, type, delay: 4500 });
    }
  }

  function _showCloudToast({ title, message, type = 'info', delay = 7000 }) {
    const container = document.getElementById('cloud-toast-container');
    if (!container) return;

    const id = 'toast-' + Math.random().toString(36).slice(2, 8);
    const bgClass = type === 'success' ? 'text-bg-success' : (type === 'danger' ? 'text-bg-danger' : (type === 'warning' ? 'text-bg-warning text-dark' : 'text-bg-dark text-white'));
    const html = `
      <div id="${id}" class="toast align-items-center ${bgClass} border-0 shadow-lg mb-2" role="alert" aria-live="assertive" aria-atomic="true">
        <div class="d-flex">
          <div class="toast-body">
            <div class="fw-bold mb-1">${title}</div>
            <div>${message}</div>
          </div>
          <button type="button" class="btn-close ${type === 'warning' ? '' : 'btn-close-white'} me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
        </div>
      </div>
    `;
    container.insertAdjacentHTML('beforeend', html);
    const toastEl = document.getElementById(id);
    if (toastEl && typeof bootstrap !== 'undefined' && bootstrap.Toast) {
      const bsToast = new bootstrap.Toast(toastEl, { delay });
      bsToast.show();
      toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
    }
  }

  function _refreshAllActiveViews() {
    _refreshDashboard();
    _renderClientTable();
    try { _populateDynamicDropdowns(); } catch (e) {}
    try { _renderAYTable(); } catch (e) {}
    try { _renderCustomAYs(); } catch (e) {}
    try { _renderDeductors(); } catch (e) {}
    try { _renderBankConfigs(); } catch (e) {}
    try { _renderNatureCodes(); } catch (e) {}
    try { _renderSlipCompanies(); } catch (e) {}
    try { _updateAdminSummaryStats(); } catch (e) {}
    try { updateProjectStorageStats(); } catch (e) {}
    if (typeof _renderSalarySlipClientsInMainView === 'function') {
      try { _renderSalarySlipClientsInMainView(); } catch (e) {}
    }
    if (typeof renderSavedSlips === 'function') {
      try { renderSavedSlips(); } catch (e) {}
    }
    if (typeof _renderSlipCompanies === 'function') {
      try { _renderSlipCompanies(); } catch (e) {}
    }
    if (typeof renderSavedStatements === 'function') {
      try { renderSavedStatements(); } catch (e) {}
    }
    if (typeof renderSavedSalaryStatements === 'function') {
      try { renderSavedSalaryStatements(); } catch (e) {}
    }
  }

  async function _runStartupCloudSync() {
    if (typeof SupabaseSync === 'undefined') return;
    _updateTopbarCloudState('checking', 'Connecting Cloud...');

    try {
      const res = await SupabaseSync.checkStartupSync();
      if (res.status === 'auto_restored') {
        _updateTopbarCloudState('synced', 'Cloud Restored');
        _refreshAllActiveViews();
        if (!_wizardDraftDirty && !_slipDraftDirty && !_stmtDraftDirty && typeof DB !== 'undefined' && DB.getWorkspaceDraft) {
          _restoreWorkspaceDraft(DB.getWorkspaceDraft(), { isStartup: true });
        }
        _showCloudToast({
          title: '☁️ Cloud Backup Restored',
          message: `Loaded <strong>${res.stats.clients} Computations</strong>, <strong>${res.stats.statements} Statements</strong>, and <strong>${res.stats.slips} Payslips</strong> from Supabase.`,
          type: 'success',
          delay: 8000
        });
      } else if (res.status === 'auto_merged') {
        _updateTopbarCloudState('synced', 'Cloud Synced');
        _refreshAllActiveViews();
        if (!_wizardDraftDirty && !_slipDraftDirty && !_stmtDraftDirty && typeof DB !== 'undefined' && DB.getWorkspaceDraft) {
          _restoreWorkspaceDraft(DB.getWorkspaceDraft(), { isStartup: false });
        }
        _showCloudToast({
          title: '⚡ Cloud Data Synced',
          message: `Merged the latest snapshot automatically — <strong>${res.stats.clients} Computations</strong>, <strong>${res.stats.statements} Statements</strong>, <strong>${res.stats.slips} Payslips</strong>.`,
          type: 'info',
          delay: 6000
        });
      } else if (res.status === 'cloud_update_available') {
        _updateTopbarCloudState('update', 'Update Available');
        _showCloudToast({
          title: '☁️ Newer Cloud Snapshot Available',
          message: `Found backup with ${res.backup.client_count || 0} clients from ${new Date(res.backup.created_at).toLocaleTimeString('en-IN')}. <div class="mt-2"><button class="btn btn-sm btn-light fw-bold py-0 px-2" onclick="App.quickSyncCloud('pull')"><i class="bi bi-download me-1"></i>Pull Now</button></div>`,
          type: 'warning',
          delay: 10000
        });
      } else if (res.status === 'synced') {
        _updateTopbarCloudState('synced', 'Cloud Synced');
        if (typeof SupabaseSync !== 'undefined' && SupabaseSync.isRealtimeEnabled()) {
          SupabaseSync.startRealtimeSync();
        }
      } else if (res.status === 'no_backups') {
        _updateTopbarCloudState('synced', 'Cloud Ready');
        if (typeof SupabaseSync !== 'undefined' && SupabaseSync.isRealtimeEnabled()) {
          SupabaseSync.startRealtimeSync();
        }
      } else {
        _updateTopbarCloudState('offline', 'Cloud Offline');
      }
    } catch (err) {
      console.warn('Startup sync check error:', err);
      _updateTopbarCloudState('offline', 'Cloud Offline');
    }
  }

  function handleTopbarCloudClick() {
    openCloudBackupsModal();
  }

  async function quickSyncCloud(action = 'auto') {
    if (typeof SupabaseSync === 'undefined') return;
    _updateTopbarCloudState('syncing', 'Syncing...');

    try {
      const isLocalEmpty = typeof DB !== 'undefined' && typeof DB.isEmpty === 'function' && DB.isEmpty();

      if (action === 'pull' || isLocalEmpty) {
        const res = await SupabaseSync.restoreBackup(null, { merge: !isLocalEmpty });
        _updateTopbarCloudState('synced', 'Cloud Synced');
        _refreshAllActiveViews();
        _showCloudToast({
          title: '☁️ Cloud Restore Successful',
          message: `Loaded snapshot "${_esc(res.label)}" (${res.stats.clients} clients, ${res.stats.statements} statements).`,
          type: 'success'
        });
      } else {
        const res = await SupabaseSync.pushBackup('Quick Sync');
        if (res && res.mergedFromCloud) {
          _refreshAllActiveViews();
        }
        if (res && res.skipped) {
          _updateTopbarCloudState('synced', res.mergedFromCloud ? 'Cloud Synced' : 'Cloud Ready');
        } else {
          _updateTopbarCloudState('synced', 'Cloud Synced');
          _showCloudToast({
            title: '☁️ Cloud Backup Successful',
            message: `${res.mergedFromCloud ? 'Merged peer updates & uploaded' : 'Uploaded'} ${res.stats.clients} clients & ${res.stats.statementRecords} statements to Supabase.`,
            type: 'success'
          });
        }
      }
    } catch (err) {
      _updateTopbarCloudState('offline', 'Sync Error');
      _showCloudToast({
        title: '❌ Cloud Sync Error',
        message: err.message,
        type: 'danger'
      });
    }
  }

  async function _initSupabaseUI(opts = {}) {
    if (typeof SupabaseSync === 'undefined') return;
    const cfg = SupabaseSync.getConfig();
    _setVal('supabase-url', cfg.url || '');
    _setVal('supabase-key', cfg.anonKey || '');
    _setVal('supabase-table', cfg.tableName || 'ssinfotech_backups');
    const autoSyncEl = document.getElementById('supabase-autosync');
    if (autoSyncEl) autoSyncEl.checked = cfg.autoSync !== false;
    const realtimeSyncEl = document.getElementById('supabase-realtimesync');
    if (realtimeSyncEl) realtimeSyncEl.checked = cfg.realtimeSync !== false;

    // Listen for background auto-sync & realtime sync events
    if (!_supabaseEventBound && typeof window !== 'undefined') {
      window.addEventListener('supabase:synced', (e) => {
        const lastSyncEl = document.getElementById('cloud-last-sync-text');
        if (lastSyncEl) {
          const d = new Date().toLocaleTimeString('en-IN');
          lastSyncEl.innerHTML = `Last Sync: <strong class="text-success">${d} (Auto)</strong>`;
        }
        if (e.detail?.mergedFromCloud) {
          _refreshAllActiveViews();
        }
        _updateTopbarCloudState('synced', 'Cloud Synced');
      });

      // Realtime live update from peer workstation
      window.addEventListener('supabase:realtime-merged', (e) => {
        const record = e.detail?.record || {};
        const label = record.label || 'Snapshot';
        const cCount = record.client_count ?? (e.detail?.backup?.stats?.clients || 0);

        _updateTopbarCloudState('realtime', 'Live Synced');
        setTimeout(() => {
          _updateTopbarCloudState('synced', 'Cloud Synced');
        }, 3500);

        _refreshAllActiveViews();

        _showCloudToast({
          title: '⚡ Live Realtime Sync',
          message: `Auto-merged updates from peer workstation: <strong>${label}</strong> (${cCount} Computations).`,
          type: 'info',
          delay: 6000
        });
      });

      // Tab visibility, focus, reconnect & multi-tab auto-refresh event
      window.addEventListener('supabase:visibility-synced', (e) => {
        _updateTopbarCloudState('synced', 'Cloud Synced');
        _refreshAllActiveViews();
        if (e.detail?.status === 'tab_synced') return;
        if (e.detail?.pushedPending) {
          _showCloudToast({
            title: '☁️ Pending Changes Synced',
            message: 'Offline/pending local edits were uploaded to Supabase.',
            type: 'success',
            delay: 4000
          });
          return;
        }
        const stats = e.detail?.stats || {};
        _showCloudToast({
          title: '⚡ Cloud Refreshed',
          message: `Synced with cloud: <strong>${stats.clients || 0} Computations</strong>, <strong>${stats.statements || 0} Statements</strong>, <strong>${stats.slips || 0} Payslips</strong>.`,
          type: 'info',
          delay: 4000
        });
      });

      // Realtime channel connection status changes
      window.addEventListener('supabase:realtime-status', (e) => {
        const status = e.detail?.status;
        _updateRealtimeBadge(status);
      });

      // Live workspace draft synced from a sibling tab
      window.addEventListener('supabase:draft-synced', () => {
        if (_isRestoringDraft) return;
        const draft = (typeof DB !== 'undefined' && DB.getWorkspaceDraft) ? DB.getWorkspaceDraft() : null;
        if (draft) {
          _restoreWorkspaceDraft(draft, {
            isStartup: false,
            skipFocusedId: document.activeElement?.id || null
          });
        }
      });

      _supabaseEventBound = true;
    }

    const lastSyncEl = document.getElementById('cloud-last-sync-text');
    if (lastSyncEl) {
      if (cfg.lastSyncAt) {
        const d = new Date(cfg.lastSyncAt).toLocaleString('en-IN');
        lastSyncEl.innerHTML = `Last Sync: <strong class="text-success">${d}</strong>`;
      } else {
        lastSyncEl.textContent = 'Last Sync: Never';
      }
    }

    if (typeof SupabaseSync !== 'undefined' && typeof SupabaseSync.getRealtimeStatus === 'function') {
      _updateRealtimeBadge(SupabaseSync.getRealtimeStatus());
    }

    if (opts.skipCloudTest) return;

    _updateSupabaseBadge({ status: 'checking', message: 'Checking Cloud Status...' });

    // Test connection asynchronously
    const res = await SupabaseSync.testConnection();
    if (res.success) {
      _updateSupabaseBadge({ status: 'connected', message: '🟢 Supabase Cloud Connected' });
      if (!opts.skipTopbarUpdate) {
        _updateTopbarCloudState('synced', 'Cloud Synced');
      }
      if (SupabaseSync.isRealtimeEnabled()) {
        SupabaseSync.startRealtimeSync();
      }
    } else if (res.tableMissing) {
      _updateSupabaseBadge({ status: 'setup', message: '🟡 Table Setup Required (Click SQL Setup)' });
      if (!opts.skipTopbarUpdate) {
        _updateTopbarCloudState('offline', 'Setup Required');
      }
    } else {
      _updateSupabaseBadge({ status: 'disconnected', message: '⚪ Cloud Offline / Disconnected' });
      if (!opts.skipTopbarUpdate) {
        _updateTopbarCloudState('offline', 'Cloud Offline');
      }
    }
  }

  function _updateRealtimeBadge(status) {
    const badge = document.getElementById('realtime-status-badge');
    if (!badge) return;
    badge.className = 'badge rounded-pill py-1 px-2 ms-2';
    if (status === 'connected') {
      badge.classList.add('bg-success-subtle', 'text-success', 'border', 'border-success-subtle');
      badge.innerHTML = '<i class="bi bi-broadcast me-1"></i>Realtime: Live Connected';
    } else if (status === 'connecting') {
      badge.classList.add('bg-warning-subtle', 'text-warning', 'border', 'border-warning-subtle');
      badge.innerHTML = '<span class="spinner-border spinner-border-sm me-1" style="width:10px;height:10px"></span>Realtime: Connecting...';
    } else if (status === 'error') {
      badge.classList.add('bg-danger-subtle', 'text-danger', 'border', 'border-danger-subtle');
      badge.innerHTML = '<i class="bi bi-exclamation-circle me-1"></i>Realtime: Error / Offline';
    } else {
      badge.classList.add('bg-secondary-subtle', 'text-secondary', 'border', 'border-secondary-subtle');
      badge.innerHTML = '<i class="bi bi-broadcast me-1"></i>Realtime: Idle';
    }
  }

  function _updateSupabaseBadge({ status, message }) {
    const badge = document.getElementById('cloud-status-badge');
    if (!badge) return;
    badge.className = 'cloud-status-badge';
    if (status === 'connected') {
      badge.classList.add('badge-cloud-connected');
      badge.innerHTML = `<i class="bi bi-cloud-check-fill me-1"></i> ${message}`;
    } else if (status === 'setup') {
      badge.classList.add('badge-cloud-setup');
      badge.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-1"></i> ${message}`;
    } else if (status === 'disconnected') {
      badge.classList.add('badge-cloud-disconnected');
      badge.innerHTML = `<i class="bi bi-cloud-slash-fill me-1"></i> ${message}`;
    } else {
      badge.innerHTML = `<div class="spinner-border spinner-border-sm me-1" style="width:12px;height:12px"></div> ${message}`;
    }
  }

  async function saveSupabaseConfig() {
    const url = document.getElementById('supabase-url')?.value.trim();
    const anonKey = document.getElementById('supabase-key')?.value.trim();
    const tableName = document.getElementById('supabase-table')?.value.trim() || 'ssinfotech_backups';
    const autoSync = document.getElementById('supabase-autosync')?.checked ?? true;
    const realtimeSync = document.getElementById('supabase-realtimesync')?.checked ?? true;

    if (!url || !anonKey) {
      alert('⚠️ Please enter both Supabase Project URL and Anon Public Key.');
      return;
    }

    SupabaseSync.saveConfig({ url, anonKey, tableName, autoSync, realtimeSync });
    alert('✅ Supabase settings saved. Testing connection...');
    await testSupabaseConnection();
  }

  async function testSupabaseConnection() {
    _updateSupabaseBadge({ status: 'checking', message: 'Testing Connection...' });
    _updateTopbarCloudState('syncing', 'Testing...');
    const res = await SupabaseSync.testConnection();
    if (res.success) {
      _updateSupabaseBadge({ status: 'connected', message: '🟢 Supabase Cloud Connected' });
      _updateTopbarCloudState('synced', 'Cloud Synced');
      if (typeof SupabaseSync !== 'undefined' && SupabaseSync.isRealtimeEnabled()) {
        SupabaseSync.startRealtimeSync();
      }
      alert('🎉 Connection Successful!\n\nYour Supabase database is connected and Realtime live sync is active.');
    } else if (res.tableMissing) {
      _updateSupabaseBadge({ status: 'setup', message: '🟡 Table Setup Required' });
      _updateTopbarCloudState('offline', 'Setup Required');
      alert(`⚠️ ${res.message}\n\nPlease click "SQL Setup Script", copy the query, and run it in your Supabase SQL Editor.`);
      openSupabaseSqlModal();
    } else {
      _updateSupabaseBadge({ status: 'disconnected', message: '🔴 Connection Failed' });
      _updateTopbarCloudState('offline', 'Cloud Offline');
      alert(`❌ Connection Failed:\n${res.message}\n\nPlease verify your Supabase URL and Anon Key.`);
    }
  }

  async function pushBackupToCloud() {
    try {
      _updateSupabaseBadge({ status: 'checking', message: 'Uploading to Cloud...' });
      _updateTopbarCloudState('syncing', 'Uploading...');
      const label = prompt('Enter a label for this cloud snapshot (or leave blank for automatic timestamp):', '');
      if (label === null) {
        _initSupabaseUI();
        return;
      }

      const res = await SupabaseSync.pushBackup(label);
      if (res.skipped) {
        alert('ℹ️ Cloud Backup Skipped: Your workspace has 0 client or statement records.');
        _initSupabaseUI();
        return;
      }
      _updateSupabaseBadge({ status: 'connected', message: '🟢 Supabase Cloud Connected' });
      _updateTopbarCloudState('synced', 'Cloud Synced');
      _initSupabaseUI();
      alert(`☁️ Cloud Backup Successful!\n\nUploaded:\n• ${res.stats.clients} Tax Computations (ITRs)\n• ${res.stats.statementRecords} Bank Statements\n• ${res.stats.slipRecords} Salary Slips\n• ${res.stats.slipCompanies} Companies & Logos\n\nYour data is now safely stored on Supabase!`);
    } catch (err) {
      _updateSupabaseBadge({ status: 'disconnected', message: 'Upload Failed' });
      _updateTopbarCloudState('offline', 'Upload Failed');
      alert(`❌ Cloud Backup Failed:\n${err.message}`);
    }
  }

  async function restoreLatestCloudBackup(merge = false) {
    const actionName = merge ? 'Merge' : 'Replace & Restore';
    if (!confirm(`⚠️ ${actionName} from Supabase Cloud?\n\n${merge ? 'This will merge cloud clients and records into your local storage without deleting existing data.' : 'This will replace current local data with the latest cloud snapshot.'}\n\nAre you sure you want to proceed?`)) {
      return;
    }
    try {
      _updateTopbarCloudState('syncing', 'Restoring...');
      const res = await SupabaseSync.restoreBackup(null, { merge });
      _updateTopbarCloudState('synced', 'Cloud Synced');
      alert(`🎉 ${actionName} Successful!\n\nRestored Snapshot: "${res.label}"\nFrom: ${new Date(res.createdAt).toLocaleString('en-IN')}\n\n• ${res.stats.clients} Clients\n• ${res.stats.statements} Statements\n• ${res.stats.slips} Payslips`);
      _refreshAllActiveViews();
    } catch (err) {
      _updateTopbarCloudState('offline', 'Restore Failed');
      alert(`❌ Restore Failed:\n${err.message}`);
    }
  }

  async function openCloudBackupsModal() {
    const modalEl = document.getElementById('modal-cloud-backups');
    if (!modalEl) return;
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
    await refreshCloudBackupsList();
  }

  async function refreshCloudBackupsList() {
    const tbody = document.getElementById('cloud-backups-tbody');
    const countEl = document.getElementById('cloud-snapshots-count');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted"><div class="spinner-border spinner-border-sm me-2"></div>Fetching snapshots from Supabase...</td></tr>';

    try {
      const list = await SupabaseSync.listBackups(20);
      if (countEl) countEl.textContent = `${list.length} cloud snapshot(s) found`;

      if (!list || !list.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted"><i class="bi bi-cloud-slash me-2"></i>No cloud backups found yet. Click "Backup Current Data" to create your first snapshot.</td></tr>';
        return;
      }

      // Identify the snapshot with the most complete records
      let maxRecords = -1;
      let richestId = null;
      list.forEach(item => {
        const total = (item.client_count || 0) + (item.statement_count || 0) + (item.slip_count || 0);
        if (total > maxRecords) {
          maxRecords = total;
          richestId = item.id;
        }
      });

      tbody.innerHTML = list.map((item, idx) => {
        const d = new Date(item.created_at).toLocaleString('en-IN');
        const device = (item.device_id || 'Unknown').slice(0, 10);
        const isRichest = item.id === richestId && maxRecords > 0;
        const isLatest = idx === 0;

        return `
          <tr class="${isRichest ? 'table-active' : ''}">
            <td>
              <div class="d-flex align-items-center gap-2">
                <div class="fw-bold text-primary">${_esc(item.label || 'Snapshot')}</div>
                ${isRichest ? '<span class="badge bg-warning text-dark font-monospace" style="font-size:10px;"><i class="bi bi-star-fill me-1"></i>Most Data</span>' : ''}
                ${isLatest ? '<span class="badge bg-info text-dark font-monospace" style="font-size:10px;">Latest</span>' : ''}
              </div>
              <small class="text-muted font-monospace" style="font-size: 10px;">ID: ${item.id.slice(0, 8)}...</small>
            </td>
            <td><small>${d}</small></td>
            <td>
              <span class="badge bg-primary-subtle text-primary me-1">${item.client_count || 0} ITRs</span>
              <span class="badge bg-info-subtle text-info me-1">${item.statement_count || 0} Stmts</span>
              <span class="badge bg-success-subtle text-success">${item.slip_count || 0} Slips</span>
            </td>
            <td><small class="badge bg-secondary-subtle text-secondary font-monospace">${device}</small></td>
            <td class="text-end">
              <div class="btn-group btn-group-sm">
                <button type="button" class="btn btn-primary btn-sm" onclick="App.restoreSpecificCloudBackup('${item.id}', '${_esc(item.label)}')" title="Replace local data with this snapshot">
                  <i class="bi bi-download me-1"></i>Restore
                </button>
                <button type="button" class="btn btn-outline-primary btn-sm" onclick="App.mergeSpecificCloudBackup('${item.id}', '${_esc(item.label)}')" title="Merge snapshot with local data without deleting">
                  <i class="bi bi-intersect me-1"></i>Merge
                </button>
                <button type="button" class="btn btn-outline-danger btn-sm" onclick="App.deleteSpecificCloudBackup('${item.id}')" title="Delete from cloud">
                  <i class="bi bi-trash"></i>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      if (countEl) countEl.textContent = 'Error loading backups';
      tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-danger"><i class="bi bi-exclamation-triangle-fill me-2"></i>${_esc(err.message)}</td></tr>`;
    }
  }

  async function mergeSpecificCloudBackup(backupId, label) {
    if (!confirm(`Merge cloud snapshot "${label}" into your local database?\n\nThis will add missing clients, statements, and payslips without overwriting newer local edits.`)) {
      return;
    }
    try {
      _updateTopbarCloudState('syncing', 'Merging...');
      const res = await SupabaseSync.restoreBackup(backupId, { merge: true });
      _updateTopbarCloudState('synced', 'Cloud Synced');
      alert(`🎉 Merge Successful!\n\nMerged Snapshot: "${res.label}"\n• Total Clients: ${DB.all().length}\n• Total Statements: ${DB.getStatementRecords().length}\n• Total Payslips: ${DB.getSlipRecords().length}`);
      _refreshAllActiveViews();
    } catch (err) {
      _updateTopbarCloudState('offline', 'Merge Failed');
      alert(`❌ Merge Failed:\n${err.message}`);
    }
  }

  async function restoreSpecificCloudBackup(backupId, label) {
    if (!confirm(`Restore cloud snapshot "${label}"?\n\nThis will replace your current local data with the selected cloud snapshot.`)) {
      return;
    }
    try {
      _updateTopbarCloudState('syncing', 'Restoring...');
      const res = await SupabaseSync.restoreBackup(backupId, { merge: false });
      _updateTopbarCloudState('synced', 'Cloud Synced');
      alert(`🎉 Restore Successful!\n\nRestored Snapshot: "${res.label}"\n• ${res.stats.clients} Clients\n• ${res.stats.statements} Statements\n• ${res.stats.slips} Payslips`);
      _refreshAllActiveViews();
    } catch (err) {
      _updateTopbarCloudState('offline', 'Restore Failed');
      alert(`❌ Restore Failed:\n${err.message}`);
    }
  }

  async function deleteSpecificCloudBackup(backupId) {
    if (!confirm('Are you sure you want to delete this cloud backup permanently from Supabase?')) {
      return;
    }
    try {
      await SupabaseSync.deleteBackup(backupId);
      await refreshCloudBackupsList();
    } catch (err) {
      alert(`❌ Delete Failed:\n${err.message}`);
    }
  }

  function openSupabaseSqlModal() {
    const codeEl = document.getElementById('supabase-sql-code');
    if (codeEl && typeof SupabaseSync !== 'undefined') {
      codeEl.textContent = SupabaseSync.getSqlSchema();
    }
    const modalEl = document.getElementById('modal-supabase-sql');
    if (modalEl) {
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
    }
  }

  function copySupabaseSql() {
    const sql = typeof SupabaseSync !== 'undefined' ? SupabaseSync.getSqlSchema() : '';
    if (!sql) return;
    navigator.clipboard.writeText(sql).then(() => {
      alert('📋 SQL Setup script copied to clipboard!\n\nPaste it into your Supabase Dashboard -> SQL Editor and click RUN.');
    }).catch(() => {
      alert('Please copy the SQL text manually from the box.');
    });
  }

  // ── Project Data Export & Storage Helpers ───────────────────
  function _downloadFile(filename, content, mimeType = 'application/json') {
    try {
      const blob = new Blob([typeof content === 'string' ? content : JSON.stringify(content, null, 2)], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(`Could not download file: ${e.message}`);
    }
  }

  function downloadClientRecord(id) {
    const client = DB.findById(id);
    if (!client) {
      alert('Client record not found.');
      return;
    }
    const safeName = (client.name || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
    const ay = (client.ay || 'AY').replace(/[^a-zA-Z0-9_-]/g, '_');
    _downloadFile(`ITR_${safeName}_${ay}.json`, client);
  }

  function downloadAllClients() {
    const clients = DB.all();
    if (!clients.length) {
      alert('No saved client ITR records to export.');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    _downloadFile(`ss-infotech-itr-clients-${date}.json`, clients);
  }

  function downloadSlipRecord(id) {
    const r = DB.getSlipRecords().find(rec => rec.id === id);
    if (!r) {
      alert('Salary slip record not found.');
      return;
    }
    const safeName = (r.empName || 'Employee').replace(/[^a-zA-Z0-9_-]/g, '_');
    const month = (r.month || 'Month').replace(/[^a-zA-Z0-9_-]/g, '_');
    const year = r.year || '2026';
    _downloadFile(`Payslip_${safeName}_${month}_${year}.json`, r);
  }

  function downloadAllSlips() {
    const slips = DB.getSlipRecords();
    if (!slips.length) {
      alert('No saved salary slips to export.');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    _downloadFile(`ss-infotech-salary-slips-${date}.json`, slips);
  }

  function downloadStatementRecord(id) {
    const r = DB.getStatementRecords().find(rec => rec.id === id);
    if (!r) {
      alert('Statement record not found.');
      return;
    }
    const safeHolder = (r.holder || 'Account').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeBank = (r.bankName || 'Bank').replace(/[^a-zA-Z0-9_-]/g, '_');
    _downloadFile(`Statement_${safeBank}_${safeHolder}.json`, r);
  }

  function downloadAllStatements() {
    const stmts = DB.getStatementRecords();
    if (!stmts.length) {
      alert('No saved bank statements to export.');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    _downloadFile(`ss-infotech-bank-statements-${date}.json`, stmts);
  }

  function downloadAllCompanies() {
    const companies = DB.getSlipCompanies();
    if (!companies.length) {
      alert('No saved company profiles to export.');
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    _downloadFile(`ss-infotech-companies-${date}.json`, companies);
  }

  function updateProjectStorageStats() {
    const usage = DB.getStorageUsage ? DB.getStorageUsage() : { totalKB: 0, maxMB: 5.0, pctUsed: 0, clientCount: 0, slipCompanyCount: 0, slipRecordCount: 0, statementRecordCount: 0 };

    const elItr = document.getElementById('store-itr-count');
    const elStmt = document.getElementById('store-stmt-count');
    const elSlip = document.getElementById('store-slip-count');
    const elComp = document.getElementById('store-comp-count');

    if (elItr) elItr.textContent = usage.clientCount;
    if (elStmt) elStmt.textContent = usage.statementRecordCount;
    if (elSlip) elSlip.textContent = usage.slipRecordCount;
    if (elComp) elComp.textContent = usage.slipCompanyCount;

    const elBar = document.getElementById('store-progress-bar');
    const elTxt = document.getElementById('store-usage-text');
    if (elBar) {
      elBar.style.width = `${Math.min(100, usage.pctUsed)}%`;
      if (usage.pctUsed > 85) {
        elBar.className = 'progress-bar bg-danger';
      } else if (usage.pctUsed > 60) {
        elBar.className = 'progress-bar bg-warning';
      } else {
        elBar.className = 'progress-bar bg-primary';
      }
    }
    if (elTxt) {
      const engine = usage.usingIndexedDB ? 'IndexedDB' : 'localStorage (5 MB cap)';
      elTxt.textContent = `${usage.totalKB} KB used · ${engine}`;
    }

    // Refine with the browser's real quota when IndexedDB is active
    if (usage.usingIndexedDB && typeof DB.getStorageEstimate === 'function') {
      DB.getStorageEstimate().then(est => {
        if (!est || !elTxt) return;
        const usedMB = (est.usage / (1024 * 1024)).toFixed(2);
        if (est.quota) {
          const quotaMB = (est.quota / (1024 * 1024)).toFixed(0);
          elTxt.textContent = `${usedMB} MB of ~${quotaMB} MB (${est.pctUsed}%) · IndexedDB`;
          if (elBar) elBar.style.width = `${Math.min(100, Math.max(0.5, est.pctUsed))}%`;
        } else {
          elTxt.textContent = `${usedMB} MB used · IndexedDB`;
        }
      }).catch(() => { /* ignore */ });
    }
  }

  function filterAdminSection(sec) {
    const nav = document.getElementById('admin-tab-nav');
    if (nav) {
      nav.querySelectorAll('.admin-tab-btn').forEach(btn => {
        if (btn.dataset.sec === sec) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    }

    const cards = document.querySelectorAll('.admin-card-item');
    cards.forEach(card => {
      if (sec === 'all' || card.dataset.adminSec === sec) {
        card.style.display = '';
      } else {
        card.style.display = 'none';
      }
    });
  }

  function _renderAYTable() {
    const tbody = document.getElementById('ayTbody');
    if (!tbody) return;
    const ays = (typeof TaxEngine !== 'undefined' && TaxEngine.AY_CONFIG) ? TaxEngine.AY_CONFIG : {};
    tbody.innerHTML = Object.entries(ays).map(([ay, cfg]) => {
      const isNew = ((cfg && cfg.regime) || '').toLowerCase().includes('new');
      const badgeClass = isNew ? 'ay-regime-badge new' : 'ay-regime-badge old';
      return `
      <tr>
        <td class="fw-semibold font-monospace">AY ${_esc(ay)}</td>
        <td><span class="${badgeClass}">${_esc(cfg?.regime || 'New Default')}</span></td>
        <td class="text-success font-monospace">₹ ${((cfg && cfg.rebateLimit) || 0).toLocaleString('en-IN')}</td>
        <td class="font-monospace">₹ ${((cfg && cfg.basicExemption) || 0).toLocaleString('en-IN')}</td>
        <td class="text-warning font-monospace">₹ ${((cfg && cfg.stdDeduction) || 0).toLocaleString('en-IN')}</td>
      </tr>
    `;
    }).join('');
  }

  function _renderCustomAYs() {
    const admin = DB.getAdmin();
    const list = document.getElementById('admin-ay-list');
    if (!list) return;
    const ays = admin.customAYs || [];
    if (ays.length === 0) {
      list.innerHTML = '<li class="text-muted small">No custom AYs added yet.</li>';
      return;
    }
    list.innerHTML = ays.map((ay, i) => `
      <li class="admin-ay-item">
        <span class="font-monospace">AY ${_esc(String(ay))}</span>
        <button type="button" onclick="App.removeCustomAY(${i})" title="Remove AY"><i class="bi bi-x-circle-fill"></i></button>
      </li>
    `).join('');
  }

  function addCustomAY() {
    const el = document.getElementById('admin-new-ay');
    const val = (el?.value || '').trim();
    if (!val) return;
    const admin = DB.getAdmin();
    admin.customAYs = admin.customAYs || [];
    if (!admin.customAYs.includes(val)) {
      admin.customAYs.push(val);
      DB.saveAdmin(admin);
      _renderCustomAYs();
      _populateDynamicDropdowns();
    }
    if (el) el.value = '';
  }

  function removeCustomAY(index) {
    const admin = DB.getAdmin();
    if (admin.customAYs && admin.customAYs[index]) {
      admin.customAYs.splice(index, 1);
      DB.saveAdmin(admin);
      _renderCustomAYs();
      _populateDynamicDropdowns();
    }
  }

  const DED_ICONS = {
    'Bank': 'bi-bank',
    'Payment Gateway': 'bi-credit-card',
    'Company': 'bi-building',
    'Government': 'bi-flag',
    'Logistics': 'bi-truck',
    'Other': 'bi-person-badge'
  };

  const PRESET_DEDUCTORS = [
    { name: 'Razorpay Payments Pvt Ltd', tan: 'DELR12345E', category: 'Payment Gateway' },
    { name: 'Paytm Payments Bank Ltd', tan: 'NOIM12345E', category: 'Payment Gateway' },
    { name: 'PhonePe Private Limited', tan: 'BANP12345E', category: 'Payment Gateway' },
    { name: 'State Bank of India', tan: 'MUMS12345E', category: 'Bank' },
    { name: 'HDFC Bank Ltd', tan: 'MUMH12345E', category: 'Bank' },
    { name: 'ICICI Bank Ltd', tan: 'MUMI12345E', category: 'Bank' },
    { name: 'Delhivery Limited', tan: 'GREP12345E', category: 'Logistics' },
    { name: 'BlueDart Express Limited', tan: 'CHEP12345E', category: 'Logistics' },
  ];

  function _getDedIcon(cat) {
    return DED_ICONS[cat] || 'bi-person-badge';
  }

  function _renderDeductors() {
    const admin = DB.getAdmin();
    const list = document.getElementById('admin-deductor-list');
    if (!list) return;
    const deds = admin.deductors || [];
    if (deds.length === 0) {
      list.innerHTML = '<div class="ded-empty-msg">No deductors added yet. Click <i class="bi bi-lightning-fill"></i> to add presets.</div>';
      _updateAdminSummaryStats();
      return;
    }
    const searchVal = (document.getElementById('admin-deductor-search')?.value || '').toLowerCase();
    const filtered = deds.map((d, i) => ({ ...d, idx: i })).filter(d => {
      if (!searchVal) return true;
      return (d?.name || '').toLowerCase().includes(searchVal) || (d?.tan || '').toLowerCase().includes(searchVal) || (d?.category || '').toLowerCase().includes(searchVal);
    });
    if (filtered.length === 0) {
      list.innerHTML = '<div class="ded-empty-msg">No matching deductors found.</div>';
      _updateAdminSummaryStats();
      return;
    }
    list.innerHTML = filtered.map(d => `
      <div class="ded-admin-card" id="ded-admin-${d.idx}">
        <div class="ded-card-icon"><i class="bi ${_getDedIcon(d.category)}"></i></div>
        <div class="ded-admin-info">
          <div class="ded-admin-name d-flex align-items-center gap-2 flex-wrap">
            <span>${_esc(d?.name || '')}</span>
            <span class="ded-admin-cat">${_esc(d?.category || 'Other')}</span>
          </div>
          <div class="mt-1">
            <span class="font-mono fw-semibold" style="font-size:11px;background:rgba(6,182,212,0.12);color:#67e8f9;border:1px solid rgba(6,182,212,0.28);padding:2px 8px;border-radius:6px;font-family:'JetBrains Mono',monospace;">${_esc(d?.tan || '')}</span>
          </div>
        </div>
        <div class="ded-admin-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="App.editCustomDeductor(${d.idx})" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-danger" onclick="App.removeCustomDeductor(${d.idx})" title="Delete"><i class="bi bi-trash"></i></button>
        </div>
      </div>
    `).join('');
    _updateAdminSummaryStats();
  }

  function filterDeductors() {
    _renderDeductors();
  }

  function editCustomDeductor(index) {
    const admin = DB.getAdmin();
    const d = admin.deductors[index];
    if (!d) return;
    const container = document.getElementById(`ded-admin-${index}`);
    if (!container) return;
    container.outerHTML = `
      <div class="ded-admin-edit-row" id="ded-admin-${index}">
        <input type="text" class="form-control form-control-sm" id="edit-ded-name-${index}" value="${d.name}" placeholder="Name" />
        <input type="text" class="form-control form-control-sm text-uppercase" id="edit-ded-tan-${index}" value="${d.tan}" placeholder="TAN" maxlength="10" />
        <select class="form-select form-select-sm" id="edit-ded-cat-${index}">
          ${['Company','Bank','Payment Gateway','Government','Logistics','Other'].map(c => `<option value="${c}" ${c === (d.category||'Other') ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
        <button class="btn btn-sm btn-success" onclick="App.saveEditDeductor(${index})" title="Save"><i class="bi bi-check-lg"></i></button>
        <button class="btn btn-sm btn-secondary" onclick="App._renderDeductors()" title="Cancel"><i class="bi bi-x-lg"></i></button>
      </div>
    `;
  }

  function saveEditDeductor(index) {
    const name = document.getElementById(`edit-ded-name-${index}`)?.value.trim();
    const tan = document.getElementById(`edit-ded-tan-${index}`)?.value.trim().toUpperCase();
    const category = document.getElementById(`edit-ded-cat-${index}`)?.value;
    if (!name || !tan) return alert('Both Name and TAN are required.');
    const admin = DB.getAdmin();
    if (admin.deductors[index]) {
      admin.deductors[index] = { name, tan, category: category || 'Other' };
      DB.saveAdmin(admin);
      _renderDeductors();
      _populateDynamicDropdowns();
    }
  }

  function addCustomDeductor() {
    const nameEl = document.getElementById('admin-new-deductor-name');
    const tanEl = document.getElementById('admin-new-deductor-tan');
    const catEl = document.getElementById('admin-new-deductor-cat');
    const name = nameEl.value.trim();
    const tan = tanEl.value.trim().toUpperCase();
    const category = catEl?.value || 'Other';
    if (!name || !tan) return alert('Both Name and TAN are required.');
    const admin = DB.getAdmin();
    admin.deductors = admin.deductors || [];
    admin.deductors.push({ name, tan, category });
    DB.saveAdmin(admin);
    _renderDeductors();
    _populateDynamicDropdowns();
    nameEl.value = '';
    tanEl.value = '';
  }

  function addPresetDeductors() {
    const admin = DB.getAdmin();
    admin.deductors = admin.deductors || [];
    const existingTANs = new Set(admin.deductors.map(d => d.tan));
    let added = 0;
    PRESET_DEDUCTORS.forEach(p => {
      if (!existingTANs.has(p.tan)) {
        admin.deductors.push({ ...p });
        added++;
      }
    });
    if (added === 0) return alert('All preset deductors already exist.');
    DB.saveAdmin(admin);
    _renderDeductors();
    _populateDynamicDropdowns();
    alert(`${added} preset deductor(s) added.`);
  }

  function removeCustomDeductor(index) {
    const admin = DB.getAdmin();
    if (admin.deductors && admin.deductors[index]) {
      admin.deductors.splice(index, 1);
      DB.saveAdmin(admin);
      _renderDeductors();
      _populateDynamicDropdowns();
    }
  }

  // ── Bank Configurations ──────────────────────────────────────
  const PRESET_BANKS = [
    'STATE BANK OF INDIA',
    'HDFC BANK LTD',
    'ICICI BANK LTD',
    'AXIS BANK LTD',
    'KOTAK MAHINDRA BANK LTD',
    'PUNJAB NATIONAL BANK',
    'BANK OF BARODA',
    'CANARA BANK',
    'UNION BANK OF INDIA',
    'BANK OF INDIA',
    'INDIAN OVERSEAS BANK',
    'UCO BANK',
    'CENTRAL BANK OF INDIA',
    'IDBI BANK LTD',
    'INDUSIND BANK LTD',
    'YES BANK LTD',
    'FEDERAL BANK LTD',
    'SOUTH INDIAN BANK LTD',
    'KARUR VYSYA BANK',
    'CITY UNION BANK LTD',
    'BANDHAN BANK LTD',
    'PAYTM PAYMENTS BANK LTD',
    'AIRTEL PAYMENTS BANK LTD',
    'INDIA POST PAYMENTS BANK',
    'RBL BANK LTD',
    'AU SMALL FINANCE BANK',
    'EQUITAS SMALL FINANCE BANK'
  ];

  function _resolveBankLogo(bankName, savedLogoData) {
    if (!bankName) return null;
    // 1. Check local offline BankLogos repository first for authentic official logos
    if (typeof BankLogos !== 'undefined' && BankLogos.hasLogo && BankLogos.hasLogo(bankName)) {
      return BankLogos.getLogo(bankName);
    }
    // 2. If savedLogoData is a valid base64 data URL (custom upload), use it
    if (savedLogoData && typeof savedLogoData === 'string' && savedLogoData.startsWith('data:image/')) {
      return savedLogoData;
    }
    // 3. Fallback to BankLogos getLogo
    if (typeof BankLogos !== 'undefined' && BankLogos.getLogo) {
      const repoLogo = BankLogos.getLogo(bankName);
      if (repoLogo) return repoLogo;
    }
    // 4. If savedLogoData is a valid external URL (not broken cdn.brandfetch.io)
    if (savedLogoData && typeof savedLogoData === 'string' && !savedLogoData.includes('cdn.brandfetch.io')) {
      return savedLogoData;
    }
    return null;
  }

  function _bankName(b) {
    if (!b) return '';
    return (typeof b === 'string') ? b : (b.name || '');
  }

  function _matchBank(bankName, bankList) {
    if (!bankName || !Array.isArray(bankList) || bankList.length === 0) return null;
    const clean = bankName.trim().toUpperCase();
    if (!clean) return null;

    // 1. Exact match
    const exact = bankList.find(b => _bankName(b).trim().toUpperCase() === clean);
    if (exact) return exact;

    // 2. Normalized key match via BankLogos
    if (typeof BankLogos !== 'undefined' && BankLogos.normalizeKey) {
      const targetKey = BankLogos.normalizeKey(clean);
      if (targetKey && targetKey !== 'DEFAULT' && targetKey.length > 1) {
        const keyMatch = bankList.find(b => {
          const bKey = BankLogos.normalizeKey(_bankName(b));
          return bKey === targetKey;
        });
        if (keyMatch) return keyMatch;
      }
    }

    // 3. Exact stripped word match (without LTD, LIMITED, BANK, PVT, PRIVATE, CO, CORP)
    const strippedClean = clean.replace(/\s+(LIMITED|LTD|PVT|PRIVATE|BANK|CO|CORP)\b/g, '').trim();
    if (strippedClean.length > 2) {
      const strippedMatch = bankList.find(b => {
        const bStripped = _bankName(b).trim().toUpperCase().replace(/\s+(LIMITED|LTD|PVT|PRIVATE|BANK|CO|CORP)\b/g, '').trim();
        return bStripped === strippedClean;
      });
      if (strippedMatch) return strippedMatch;
    }

    return null;
  }

  function _getBankConfigs() {
    const admin = DB.getAdmin();
    const list = admin.bankConfigs;
    if (Array.isArray(list) && list.length > 0) {
      let needsSave = false;
      const repaired = list.map(b => {
        if (!b) return null;
        if (typeof b === 'string') {
          needsSave = true;
          const logoData = _resolveBankLogo(b, null);
          return { name: b, logoData, logoText: b.slice(0, 2) };
        }
        const name = b.name || '';
        const logoData = _resolveBankLogo(name, b.logoData);
        if (b.logoData !== logoData) {
          needsSave = true;
          return { ...b, logoData };
        }
        return b;
      }).filter(Boolean);
      if (needsSave) {
        admin.bankConfigs = repaired;
        // Silent logo/legacy repair: don't trigger a false mutation on startup render
        DB.saveAdmin(admin, false);
      }
      return repaired;
    }
    return PRESET_BANKS.map(name => {
      const logoData = _resolveBankLogo(name, null);
      return { name, logoData, logoText: (name ? name.slice(0, 2) : 'BK') };
    });
  }

  function _getBankConfigObjects() {
    return _getBankConfigs().map(b => {
      if (!b) return null;
      const name = typeof b === 'string' ? b : (b.name || '');
      const logoData = _resolveBankLogo(name, typeof b === 'object' ? b.logoData : null);
      return {
        name,
        ifsc: b.ifsc || '',
        branch: b.branch || '',
        logoData,
        logoText: b.logoText || (name ? name.slice(0, 2) : 'BK'),
        address: b.address || ''
      };
    }).filter(Boolean);
  }

  const BRANDFETCH_API_KEY = 'lJ4dlae8YLrTAa4ueHBuIHSocbZFY7V4Wh5QmB402s_vUAfl-VC6fVNwIGIc7qyCYP42a-6mWMgvQdlcbG7pcQ';
  let _bankLogoData = null;

  function previewBankLogo(name, previewId) {
    const el = document.getElementById(previewId);
    if (!el) return;
    if (!name) {
      el.innerHTML = `<span>B</span>`;
      el.style.background = '';
      el.style.color = '';
      el.style.border = '';
      if (previewId === 'bs-logo-preview') _statementBankLogoData = null;
      if (previewId === 'bss-logo-preview') _salaryStatementBankLogoData = null;
      return;
    }
    const initial = name.trim().toUpperCase().slice(0, 2) || 'B';
    const bankConfigs = _getBankConfigObjects();
    const matchedBank = _matchBank(name, bankConfigs);
    const savedLogo = matchedBank ? matchedBank.logoData : null;
    const localLogo = _resolveBankLogo(name, savedLogo);
    if (localLogo) {
      if (previewId === 'bs-logo-preview') {
        _statementBankLogoData = localLogo;
      } else if (previewId === 'bss-logo-preview') {
        _salaryStatementBankLogoData = localLogo;
      }
      el.style.background = '#fff';
      el.style.border = '1px solid #e2e8f0';
      el.innerHTML = `<img src="${localLogo}" alt="${initial}" style="width:100%;height:100%;object-fit:contain;" />`;
      return;
    }
    if (previewId === 'bs-logo-preview') {
      _statementBankLogoData = null;
    } else if (previewId === 'bss-logo-preview') {
      _salaryStatementBankLogoData = null;
    }
    el.style.background = '#1a3c6e';
    el.style.color = '#fff';
    el.style.border = '1px solid #e2e8f0';
    el.innerHTML = `<span style="font-weight:800;font-size:14px;color:#fff;">${initial}</span>`;
  }

  // ── IFSC & Bank Auto-Lookup Engine (Razorpay IFSC API + Brandfetch) ──
  async function fetchBankDetailsByIFSC(ifscCode, options = {}) {
    const ifsc = (ifscCode || '').trim().toUpperCase();
    if (ifsc.length !== 11) {
      if (options.manualAlert) alert('Please enter a valid 11-character IFSC code (e.g. SBIN0011371).');
      return null;
    }

    const statusEl = options.statusElId ? document.getElementById(options.statusElId) : null;
    if (statusEl) {
      statusEl.innerHTML = `<span class="spinner-border spinner-border-sm text-primary"></span> Fetching branch & address...`;
    }

    try {
      const res = await fetch(`https://ifsc.razorpay.com/${ifsc}`);
      if (!res.ok) throw new Error('Bank details not found for this IFSC code.');
      const data = await res.json();

      // Auto-fill bank name / select bank dropdown
      if (options.bankNameElId) {
        const nameEl = document.getElementById(options.bankNameElId);
        if (nameEl) {
          const rawBank = (data.BANK || '').trim();
          const cleanBank = rawBank.toUpperCase();
          if (nameEl.tagName === 'SELECT') {
            let opt = Array.from(nameEl.options).find(o => {
              if (!o.value) return false;
              const ov = o.value.toUpperCase().trim();
              if (ov === cleanBank) return true;
              if (typeof BankLogos !== 'undefined' && BankLogos.normalizeKey) {
                const k1 = BankLogos.normalizeKey(cleanBank);
                const k2 = BankLogos.normalizeKey(ov);
                if (k1 && k1 !== 'DEFAULT' && k1 === k2) return true;
              }
              const s1 = cleanBank.replace(/\s+(LIMITED|LTD|PVT|PRIVATE|BANK)\b/g, '').trim();
              const s2 = ov.replace(/\s+(LIMITED|LTD|PVT|PRIVATE|BANK)\b/g, '').trim();
              if (s1.length > 2 && s1 === s2) return true;
              return false;
            });
            if (!opt && rawBank) {
              opt = document.createElement('option');
              opt.value = rawBank.toUpperCase();
              opt.textContent = rawBank.toUpperCase();
              nameEl.appendChild(opt);
            }
            if (opt) {
              nameEl.value = opt.value;
            } else if (rawBank) {
              nameEl.value = rawBank.toUpperCase();
            }
          } else {
            // For INPUT elements
            nameEl.value = cleanBank;
          }

          if (options.bankNameElId === 'bs-bank') {
            const styleEl = document.getElementById('bs-style');
            if (styleEl && cleanBank.includes('ICICI')) {
              styleEl.value = 'icici';
            }
          }
        }
      }

      // Auto-fill branch (ONLY the concise branch name)
      if (options.branchElId) {
        const branchEl = document.getElementById(options.branchElId);
        if (branchEl && data.BRANCH) {
          branchEl.value = data.BRANCH.trim().toUpperCase();
        }
      }

      // Auto-fill branch code (last 4 digits of IFSC)
      if (options.codeElId) {
        const codeEl = document.getElementById(options.codeElId);
        if (codeEl && data.IFSC) {
          codeEl.value = data.IFSC.slice(-4);
        }
      }

      // Auto-fill full address
      if (options.addressElId) {
        const addrEl = document.getElementById(options.addressElId);
        if (addrEl) {
          const parts = [data.ADDRESS, data.CITY, data.STATE].filter(Boolean);
          addrEl.value = parts.join(', ').toUpperCase();
        }
      }

      // Auto-fetch Brandfetch logo
      if (options.previewId && data.BANK) {
        await fetchBrandfetchBankLogo(data.BANK, options.previewId);
      }

      if (statusEl) {
        statusEl.innerHTML = `<span class="text-success fw-semibold"><i class="bi bi-check-circle-fill"></i> ${data.BANK} — Branch: ${data.BRANCH}</span>`;
      }
      return data;
    } catch (err) {
      console.warn('Razorpay IFSC API error, checking offline fallback directory:', err);
      const bankPrefix = ifsc.slice(0, 4);
      const fallbackBank = OFFLINE_IFSC_MAP[bankPrefix];

      if (fallbackBank) {
        const fallbackData = {
          BANK: fallbackBank,
          BRANCH: `MAIN BRANCH (${ifsc.slice(-4)})`,
          IFSC: ifsc,
          CITY: '',
          STATE: ''
        };

        if (options.bankNameElId) {
          const nameEl = document.getElementById(options.bankNameElId);
          if (nameEl) {
            if (nameEl.tagName === 'SELECT') {
              let opt = Array.from(nameEl.options).find(o => o.value.toUpperCase().includes(fallbackBank) || fallbackBank.includes(o.value.toUpperCase()));
              if (opt) nameEl.value = opt.value;
            } else {
              nameEl.value = fallbackBank;
            }
          }
        }
        if (options.branchElId) {
          const branchEl = document.getElementById(options.branchElId);
          if (branchEl && !branchEl.value) branchEl.value = fallbackData.BRANCH;
        }
        if (options.codeElId) {
          const codeEl = document.getElementById(options.codeElId);
          if (codeEl) codeEl.value = ifsc.slice(-4);
        }
        if (statusEl) {
          statusEl.innerHTML = `<span class="text-success fw-semibold"><i class="bi bi-check-circle-fill"></i> ${fallbackBank} (Offline Verified)</span>`;
        }
        return fallbackData;
      }

      if (statusEl) {
        statusEl.innerHTML = `<span class="text-danger"><i class="bi bi-exclamation-triangle-fill"></i> ${err.message || 'IFSC not found'}</span>`;
      }
      if (options.manualAlert) alert(err.message || 'IFSC code not found.');
      return null;
    }
  }

  function onAdminIFSCInput(val) {
    const clean = (val || '').trim().toUpperCase();
    if (clean.length === 11) {
      fetchBankDetailsByIFSC(clean, {
        bankNameElId: 'admin-new-bank-name',
        branchElId: 'admin-new-bank-branch',
        addressElId: 'admin-new-bank-address',
        statusElId: 'admin-ifsc-status',
        previewId: 'bank-logo-preview',
        overwriteName: true
      });
    } else {
      const statusEl = document.getElementById('admin-ifsc-status');
      if (statusEl) statusEl.innerHTML = '';
    }
  }

  function lookupAdminIFSC() {
    const ifsc = document.getElementById('admin-new-bank-ifsc')?.value.trim();
    fetchBankDetailsByIFSC(ifsc, {
      bankNameElId: 'admin-new-bank-name',
      branchElId: 'admin-new-bank-branch',
      addressElId: 'admin-new-bank-address',
      statusElId: 'admin-ifsc-status',
      previewId: 'bank-logo-preview',
      manualAlert: true,
      overwriteName: true
    });
  }

  function onEditBankIFSCInput(index, val) {
    const clean = (val || '').trim().toUpperCase();
    if (clean.length === 11) {
      fetchBankDetailsByIFSC(clean, {
        bankNameElId: `edit-bank-name-${index}`,
        branchElId: `edit-bank-branch-${index}`,
        addressElId: `edit-bank-address-${index}`,
        previewId: `edit-bank-logo-preview-${index}`,
        overwriteName: true
      });
    }
  }

  function lookupEditBankIFSC(index) {
    const ifsc = document.getElementById(`edit-bank-ifsc-${index}`)?.value.trim();
    fetchBankDetailsByIFSC(ifsc, {
      bankNameElId: `edit-bank-name-${index}`,
      branchElId: `edit-bank-branch-${index}`,
      addressElId: `edit-bank-address-${index}`,
      previewId: `edit-bank-logo-preview-${index}`,
      manualAlert: true,
      overwriteName: true
    });
  }

  function onStatementIFSCInput(val) {
    const clean = (val || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (clean.length === 11) {
      // First check if an existing admin config matches this IFSC
      const banks = _getBankConfigObjects();
      const matched = banks.find(b => b.ifsc && b.ifsc.toUpperCase() === clean);
      if (matched) {
        // Only populate branch & address - make NO effect on bank name or bank logo
        const branchEl = document.getElementById('bs-branch');
        if (branchEl && matched.branch) branchEl.value = (matched.branch || matched.name).toUpperCase();
        const codeEl = document.getElementById('bs-branchcode');
        if (codeEl) codeEl.value = clean.slice(-4);
        const addrEl = document.getElementById('bs-branchaddress');
        if (addrEl && matched.address) addrEl.value = matched.address.toUpperCase();
        return;
      }

      // Auto-fetch branch & address from Razorpay IFSC API (make NO effect on bank name or logo)
      fetchBankDetailsByIFSC(clean, {
        branchElId: 'bs-branch',
        codeElId: 'bs-branchcode',
        addressElId: 'bs-branchaddress'
      });
    }
  }

  function lookupStatementIFSC() {
    const ifsc = document.getElementById('bs-ifsc')?.value.trim();
    if (!ifsc) {
      alert('Please enter an 11-character IFSC code first.');
      return;
    }
    const clean = ifsc.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (clean.length !== 11) {
      alert('Please enter a valid 11-character IFSC code.');
      return;
    }
    const banks = _getBankConfigObjects();
    const matched = banks.find(b => b.ifsc && b.ifsc.toUpperCase() === clean);
    if (matched) {
      const branchEl = document.getElementById('bs-branch');
      if (branchEl && matched.branch) branchEl.value = (matched.branch || matched.name).toUpperCase();
      const codeEl = document.getElementById('bs-branchcode');
      if (codeEl) codeEl.value = clean.slice(-4);
      const addrEl = document.getElementById('bs-branchaddress');
      if (addrEl && matched.address) addrEl.value = matched.address.toUpperCase();
      return;
    }

    fetchBankDetailsByIFSC(clean, {
      branchElId: 'bs-branch',
      codeElId: 'bs-branchcode',
      addressElId: 'bs-branchaddress',
      manualAlert: true
    });
  }

  async function fetchBrandfetchBankLogo(name, previewId = 'bank-logo-preview') {
    const inputName = name || document.getElementById('admin-new-bank-name')?.value.trim();
    if (!inputName) { alert('Enter bank name first.'); return; }
    const preview = document.getElementById(previewId);
    if (preview) {
      preview.innerHTML = `<span class="spinner-border spinner-border-sm text-primary" style="width:16px;height:16px;"></span>`;
    }

    if (typeof BankLogos !== 'undefined' && BankLogos.fetchFromBrandfetch) {
      const res = await BankLogos.fetchFromBrandfetch(inputName);
      if (res && res.dataUrl) {
        if (previewId === 'bs-logo-preview') {
          _statementBankLogoData = res.dataUrl;
        } else if (previewId.startsWith('edit-bank-logo-preview')) {
          _editBankLogoData = res.dataUrl;
        } else {
          _bankLogoData = res.dataUrl;
        }
        if (preview) {
          preview.innerHTML = `<img src="${res.dataUrl}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
          preview.style.background = '#fff';
        }
        return;
      }
    }

    const domain = (typeof BankStatementEngine !== 'undefined' && BankStatementEngine.getBankDomain)
      ? BankStatementEngine.getBankDomain(inputName)
      : 'bank.com';
    const bfUrl = (typeof BankLogos !== 'undefined' && BankLogos.getLogo(inputName))
      || `https://cdn.brandfetch.io/${domain}/w/400/h/400?c=${encodeURIComponent(BRANDFETCH_API_KEY)}`;
    if (previewId === 'bs-logo-preview') {
      _statementBankLogoData = bfUrl;
    } else if (previewId.startsWith('edit-bank-logo-preview')) {
      _editBankLogoData = bfUrl;
    } else {
      _bankLogoData = bfUrl;
    }
    if (preview) {
      preview.innerHTML = `<img src="${bfUrl}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" onerror="this.onerror=null;this.src='https://www.google.com/s2/favicons?domain=${domain}&sz=128';" />`;
      preview.style.background = '#fff';
    }
  }

  function uploadBankLogo(input) {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) { alert('Image must be under 500KB.'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = function(e) {
      _bankLogoData = e.target.result;
      const preview = document.getElementById('bank-logo-preview');
      if (preview) {
        preview.innerHTML = `<img src="${_bankLogoData}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
        preview.style.background = 'transparent';
      }
    };
    reader.readAsDataURL(file);
  }

  function addBankConfig() {
    const nameEl = document.getElementById('admin-new-bank-name');
    const name = (nameEl?.value || '').trim().toUpperCase();
    if (!name) return alert('Bank name is required.');
    const ifscEl = document.getElementById('admin-new-bank-ifsc');
    const ifsc = (ifscEl?.value || '').trim().toUpperCase();
    const branchEl = document.getElementById('admin-new-bank-branch');
    const branch = (branchEl?.value || '').trim().toUpperCase();
    const address = document.getElementById('admin-new-bank-address')?.value.trim() || '';
    const admin = DB.getAdmin();
    admin.bankConfigs = _getBankConfigs();
    if (admin.bankConfigs.some(b => _bankName(b) === name)) return alert('Bank already exists.');
    
    let logoData = _resolveBankLogo(name, _bankLogoData);
    let logoText = name.toUpperCase().slice(0, 2);
    admin.bankConfigs.push({ name, ifsc, branch, logoData, logoText, address });
    DB.saveAdmin(admin);
    _renderBankConfigs();
    _populateBankStatementDropdown();
    nameEl.value = '';
    if (ifscEl) ifscEl.value = '';
    if (branchEl) branchEl.value = '';
    const addrEl = document.getElementById('admin-new-bank-address'); if (addrEl) addrEl.value = '';
    const uploadEl = document.getElementById('bank-logo-upload'); if (uploadEl) uploadEl.value = '';
    const statusEl = document.getElementById('admin-ifsc-status'); if (statusEl) statusEl.innerHTML = '';
    _bankLogoData = null;
    const lp = document.getElementById('bank-logo-preview');
    if (lp) { lp.innerHTML = '<span>B</span>'; lp.style.background = ''; }
  }

  function removeBankConfig(index) {
    const admin = DB.getAdmin();
    admin.bankConfigs = _getBankConfigs();
    if (admin.bankConfigs[index]) {
      admin.bankConfigs.splice(index, 1);
      DB.saveAdmin(admin);
      _renderBankConfigs();
    }
  }

  function filterBankConfigs() {
    _renderBankConfigs();
  }

  function _renderBankConfigs() {
    const list = document.getElementById('admin-bank-list');
    if (!list) return;
    const banks = _getBankConfigObjects();
    if (banks.length === 0) {
      list.innerHTML = '<div class="ded-empty-msg">No banks added yet. Click <i class="bi bi-lightning-fill"></i> to add presets.</div>';
      _updateAdminSummaryStats();
      return;
    }
    const searchVal = (document.getElementById('admin-bank-search')?.value || '').toLowerCase();
    const filtered = banks.map((b, i) => ({ bank: b, idx: i })).filter(b => {
      if (!searchVal) return true;
      const combined = `${b?.bank?.name || ''} ${b?.bank?.branch || ''} ${b?.bank?.address || ''} ${b?.bank?.ifsc || ''}`.toLowerCase();
      return combined.includes(searchVal);
    });
    if (filtered.length === 0) {
      list.innerHTML = '<div class="ded-empty-msg">No matching banks found.</div>';
      _updateAdminSummaryStats();
      return;
    }
    list.innerHTML = filtered.map(({ bank, idx }) => {
      const initial = (bank?.logoText || (bank?.name ? bank.name.slice(0, 2) : 'B') || 'B').toUpperCase();
      const resolvedLogo = _resolveBankLogo(bank?.name || '', bank?.logoData);

      const logoHtml = resolvedLogo
        ? `<img src="${resolvedLogo}" alt="${initial}" style="width:100%;height:100%;object-fit:contain;" onerror="this.onerror=null;this.parentElement.style.background='#1a3c6e';this.parentElement.innerHTML='<span style=\\'font-weight:800;color:#fff;\\'>${initial}</span>';" />`
        : `<span style="font-weight:800;color:#fff;font-size:14px;">${initial}</span>`;
      const gradStyle = resolvedLogo ? 'background:#fff;border:1px solid #e2e8f0;' : 'background:linear-gradient(135deg,#1a3c6e,#2a5298);border:1px solid #e2e8f0;display:flex;align-items:center;justify-content:center;';
      return `
      <div class="ded-admin-card" id="bank-admin-${idx}">
        <div class="slip-comp-card-logo" style="${gradStyle}">${logoHtml}</div>
        <div class="ded-admin-info">
          <div class="ded-admin-name d-flex align-items-center gap-2 flex-wrap">
            <span class="fw-bold">${_esc(bank?.name || '')}</span>
            ${bank?.ifsc ? `<span class="font-mono font-semibold" style="font-size:10.5px;background:rgba(128,131,255,0.12);color:#c0c1ff;border:1px solid rgba(128,131,255,0.28);padding:2px 8px;border-radius:6px;font-family:'JetBrains Mono',monospace;">${_esc(bank.ifsc)}</span>` : ''}
            ${bank?.branch ? `<span class="badge bg-info-subtle text-info border" style="font-size:10px;"><i class="bi bi-geo-alt me-1"></i>${_esc(bank.branch)}</span>` : ''}
          </div>
          ${bank?.address ? `<div class="ded-admin-tan mt-1" style="font-family:inherit;font-size:11px"><i class="bi bi-geo-alt-fill text-danger me-1"></i>${_esc(bank.address)}</div>` : ''}
        </div>
        <div class="ded-admin-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="App.editBankConfig(${idx})" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-danger" onclick="App.removeBankConfig(${idx})" title="Delete"><i class="bi bi-trash"></i></button>
        </div>
      </div>
    `;
    }).join('');
    _updateAdminSummaryStats();
  }

  let _editBankLogoData = null;

  function uploadEditBankLogo(index, input) {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) { alert('Image must be under 500KB.'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = function(e) {
      _editBankLogoData = e.target.result;
      const preview = document.getElementById(`edit-bank-logo-preview-${index}`);
      if (preview) {
        preview.innerHTML = `<img src="${_editBankLogoData}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
        preview.style.background = 'transparent';
      }
    };
    reader.readAsDataURL(file);
  }

  async function fetchBrandfetchEditBankLogo(index) {
    const name = document.getElementById(`edit-bank-name-${index}`)?.value.trim();
    if (!name) { alert('Enter bank name first.'); return; }
    const preview = document.getElementById(`edit-bank-logo-preview-${index}`);
    if (preview) {
      preview.innerHTML = `<span class="spinner-border spinner-border-sm text-primary" style="width:14px;height:14px;"></span>`;
    }

    if (typeof BankLogos !== 'undefined' && BankLogos.fetchFromBrandfetch) {
      const res = await BankLogos.fetchFromBrandfetch(name);
      if (res && res.dataUrl) {
        _editBankLogoData = res.dataUrl;
        if (preview) {
          preview.innerHTML = `<img src="${res.dataUrl}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
          preview.style.background = '#fff';
        }
        return;
      }
    }

    const domain = (typeof BankStatementEngine !== 'undefined' && BankStatementEngine.getBankDomain)
      ? BankStatementEngine.getBankDomain(name)
      : 'bank.com';
    const bfUrl = (typeof BankLogos !== 'undefined' && BankLogos.getLogo(name))
      || `https://cdn.brandfetch.io/${domain}/w/400/h/400?c=${encodeURIComponent(BRANDFETCH_API_KEY)}`;
    _editBankLogoData = bfUrl;
    if (preview) {
      preview.innerHTML = `<img src="${bfUrl}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" onerror="this.onerror=null;this.src='https://www.google.com/s2/favicons?domain=${domain}&sz=128';" />`;
      preview.style.background = '#fff';
    }
  }

  function editBankConfig(index) {
    const admin = DB.getAdmin();
    const banks = _getBankConfigs();
    const raw = banks[index];
    if (!raw) return;
    const bank = typeof raw === 'string' ? { name: raw } : raw;
    const container = document.getElementById(`bank-admin-${index}`);
    if (!container) return;
    const resolvedLogo = _resolveBankLogo(bank.name, bank.logoData);
    _editBankLogoData = resolvedLogo;
    const initial = (bank.logoText || bank.name.slice(0, 2) || 'B').toUpperCase();
    const logoHtml = resolvedLogo
      ? `<img src="${resolvedLogo}" alt="${initial}" style="width:100%;height:100%;object-fit:contain;" onerror="this.onerror=null;this.parentElement.style.background='#1a3c6e';this.parentElement.innerHTML='<span style=\\'font-weight:800;color:#fff;\\'>${initial}</span>';" />`
      : `<span style="font-weight:800;color:#fff;font-size:14px;">${initial}</span>`;
    container.outerHTML = `
      <div class="ded-admin-edit-row" id="bank-admin-${index}">
        <div class="slip-comp-logo-preview" id="edit-bank-logo-preview-${index}">${logoHtml}</div>
        <input type="text" class="form-control form-control-sm text-uppercase font-monospace" id="edit-bank-ifsc-${index}" value="${_esc(bank.ifsc || '')}" placeholder="IFSC" style="width:105px" oninput="App.onEditBankIFSCInput(${index}, this.value)" />
        <button class="btn btn-outline-primary btn-sm px-2" type="button" onclick="App.lookupEditBankIFSC(${index})" title="Fetch by IFSC"><i class="bi bi-search"></i></button>
        <input type="text" class="form-control form-control-sm text-uppercase" id="edit-bank-name-${index}" value="${_esc(bank.name)}" placeholder="Bank Name" style="width:140px" oninput="App.previewBankLogo(this.value, 'edit-bank-logo-preview-${index}')" />
        <input type="text" class="form-control form-control-sm text-uppercase" id="edit-bank-branch-${index}" value="${_esc(bank.branch || '')}" placeholder="Branch Name" style="width:120px" />
        <input type="text" class="form-control form-control-sm text-uppercase" id="edit-bank-address-${index}" value="${_esc(bank.address || '')}" placeholder="Branch Address" style="width:150px" />
        <button class="btn btn-outline-info btn-sm px-2" onclick="App.fetchBrandfetchEditBankLogo(${index})" title="Fetch official logo from Brandfetch"><i class="bi bi-cloud-arrow-down-fill"></i></button>
        <label class="btn btn-outline-secondary btn-sm mb-0 px-2" title="Upload Logo Image"><i class="bi bi-image"></i><input type="file" accept="image/*" hidden onchange="App.uploadEditBankLogo(${index}, this)" /></label>
        <button class="btn btn-sm btn-success" onclick="App.saveEditBankConfig(${index})" title="Save"><i class="bi bi-check-lg"></i></button>
        <button class="btn btn-sm btn-secondary" onclick="App._renderBankConfigs()" title="Cancel"><i class="bi bi-x-lg"></i></button>
      </div>
    `;
  }

  function saveEditBankConfig(index) {
    const name = document.getElementById(`edit-bank-name-${index}`)?.value.trim().toUpperCase();
    if (!name) return alert('Bank name is required.');
    const ifsc = document.getElementById(`edit-bank-ifsc-${index}`)?.value.trim().toUpperCase() || '';
    const branch = document.getElementById(`edit-bank-branch-${index}`)?.value.trim().toUpperCase() || '';
    const address = document.getElementById(`edit-bank-address-${index}`)?.value.trim() || '';
    const admin = DB.getAdmin();
    const banks = _getBankConfigs();
    const raw = banks[index];
    const existing = (typeof raw === 'string') ? { name: raw } : raw;
    admin.bankConfigs = banks;
    let logoData = _resolveBankLogo(name, _editBankLogoData !== null ? _editBankLogoData : existing.logoData);
    const logoText = name.slice(0, 2);
    admin.bankConfigs[index] = { ...existing, name, ifsc, branch, address, logoData, logoText };
    DB.saveAdmin(admin);
    _renderBankConfigs();
    _populateBankStatementDropdown();
  }

  function addPresetBanks() {
    const admin = DB.getAdmin();
    admin.bankConfigs = _getBankConfigs();
    const existing = new Set(admin.bankConfigs.map(b => _bankName(b)));
    let added = 0;
    PRESET_BANKS.forEach(name => {
      if (!existing.has(name)) {
        const logoData = (typeof BankLogos !== 'undefined' && BankLogos.getLogo(name)) || null;
        admin.bankConfigs.push({ name, logoData, logoText: name.slice(0, 2) });
        added++;
      }
    });
    if (added === 0) return alert('All preset banks already exist.');
    DB.saveAdmin(admin);
    _renderBankConfigs();
    alert(`${added} preset bank(s) added with official Brandfetch repository logos.`);
  }

  // Bank name autocomplete for wizard
  function _showBankSuggestions(inputEl) {
    _hideBankSuggestions();
    const val = (inputEl.value || '').trim().toUpperCase();
    if (val.length < 1) return;
    const bankConfigs = _getBankConfigObjects();
    if (!bankConfigs.length) return;
    const matches = bankConfigs.filter(b => b.name.includes(val)).slice(0, 8);
    if (!matches.length) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'bank-suggestions';
    wrapper.id = 'bank-suggestions-list';
    matches.forEach(m => {
      const item = document.createElement('div');
      item.className = 'bank-suggestion-item';
      item.textContent = m.name;
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        inputEl.value = m.name;
        _hideBankSuggestions();
      });
      wrapper.appendChild(item);
    });
    inputEl.parentNode.style.position = 'relative';
    inputEl.parentNode.appendChild(wrapper);
  }

  function _hideBankSuggestions() {
    const existing = document.getElementById('bank-suggestions-list');
    if (existing) existing.remove();
  }

  function _initBankAutocomplete() {
    document.addEventListener('input', (e) => {
      if (e.target.id && e.target.id.startsWith('bank-name-')) {
        _showBankSuggestions(e.target);
      }
    });
    document.addEventListener('focus', (e) => {
      if (e.target.id && e.target.id.startsWith('bank-name-')) {
        _showBankSuggestions(e.target);
      }
    });
    document.addEventListener('blur', (e) => {
      if (e.target.id && e.target.id.startsWith('bank-name-')) {
        setTimeout(() => _hideBankSuggestions(), 150);
      }
    });
  }

  const DEFAULT_NATURE_CODES = [
    { nature: "Mobile Retail", code: "0201" },
    { nature: "Retail Trade", code: "0204" },
    { nature: "General Trading", code: "0202" },
    { nature: "Electronics", code: "0203" },
    { nature: "Grocery", code: "0205" },
    { nature: "Other Services", code: "0714" },
    { nature: "Others", code: "0715" }
  ];

  const PRESET_NATURE_CODES = [
    { nature: "MOBILE RETAIL", code: "0201" },
    { nature: "RETAIL TRADE", code: "0204" },
    { nature: "GENERAL TRADING", code: "0202" },
    { nature: "ELECTRONICS", code: "0203" },
    { nature: "GROCERY", code: "0205" },
    { nature: "WHOLESALE TRADE", code: "0101" },
    { nature: "COMMISSION AGENTS", code: "0206" },
    { nature: "HOTEL AND RESTAURANT", code: "5010" },
    { nature: "TRANSPORT", code: "6010" },
    { nature: "IT SOFTWARE SERVICES", code: "0713" },
    { nature: "OTHER SERVICES", code: "0714" },
    { nature: "OTHERS", code: "0715" },
    { nature: "CONTRACTOR", code: "0711" },
    { nature: "PROFESSIONAL SERVICES", code: "0712" },
    { nature: "REAL ESTATE", code: "0104" },
    { nature: "MANUFACTURING", code: "0102" },
  ];

  function _getNatureCodes() {
    const admin = DB.getAdmin();
    return (admin.natureCodes && Array.isArray(admin.natureCodes) && admin.natureCodes.length) ? admin.natureCodes : DEFAULT_NATURE_CODES;
  }

  function _renderNatureCodes() {
    const list = document.getElementById('admin-nature-list');
    if (!list) return;
    const codes = _getNatureCodes();
    if (codes.length === 0) {
      list.innerHTML = '<div class="ded-empty-msg">No nature codes added yet. Click <i class="bi bi-lightning-fill"></i> to add presets.</div>';
      _updateAdminSummaryStats();
      return;
    }
    const searchVal = (document.getElementById('admin-nature-search')?.value || '').toLowerCase();
    const filtered = codes.map((c, i) => ({ ...c, idx: i })).filter(c => {
      if (!searchVal) return true;
      return (c?.nature || '').toLowerCase().includes(searchVal) || (c?.code || '').toLowerCase().includes(searchVal);
    });
    if (filtered.length === 0) {
      list.innerHTML = '<div class="ded-empty-msg">No matching nature codes found.</div>';
      _updateAdminSummaryStats();
      return;
    }
    list.innerHTML = filtered.map(c => `
      <div class="ded-admin-card" id="nature-admin-${c.idx}">
        <div class="ded-card-icon" style="background:rgba(245,158,11,0.12);color:#fcd34d;border:1px solid rgba(245,158,11,0.25);"><i class="bi bi-sliders"></i></div>
        <div class="ded-admin-info">
          <div class="ded-admin-name d-flex align-items-center gap-2 flex-wrap">
            <span class="font-mono fw-bold" style="font-size:11px;background:rgba(245,158,11,0.14);color:#fcd34d;border:1px solid rgba(245,158,11,0.3);padding:2px 8px;border-radius:6px;font-family:'JetBrains Mono',monospace;">${_esc(c?.code || '')}</span>
            <span class="fw-semibold">${_esc(c?.nature || '')}</span>
          </div>
          <div class="mt-0.5 text-muted" style="font-size:11px;">ITR-3 &amp; 4 Classified Activity</div>
        </div>
        <div class="ded-admin-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="App.editNatureCode(${c.idx})" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-danger" onclick="App.removeNatureCode(${c.idx})" title="Delete"><i class="bi bi-trash"></i></button>
        </div>
      </div>
    `).join('');
    _updateAdminSummaryStats();
  }

  function filterNatureCodes() {
    _renderNatureCodes();
  }

  function addNatureCode() {
    const natureEl = document.getElementById('admin-new-nature');
    const codeEl = document.getElementById('admin-new-nature-code');
    const nature = (natureEl.value || '').trim().toUpperCase();
    const code = (codeEl.value || '').trim();
    if (!nature || !code) return alert('Both Nature and Code are required.');
    const admin = DB.getAdmin();
    admin.natureCodes = _getNatureCodes();
    const exists = admin.natureCodes.some(c => c.nature.toUpperCase() === nature && c.code === code);
    if (exists) return alert('This nature code combination already exists.');
    admin.natureCodes.push({ nature, code });
    DB.saveAdmin(admin);
    _renderNatureCodes();
    _populateDynamicDropdowns();
    natureEl.value = '';
    codeEl.value = '';
  }

  function removeNatureCode(index) {
    const admin = DB.getAdmin();
    admin.natureCodes = _getNatureCodes();
    if (admin.natureCodes[index]) {
      admin.natureCodes.splice(index, 1);
      DB.saveAdmin(admin);
      _renderNatureCodes();
      _populateDynamicDropdowns();
    }
  }

  function editNatureCode(index) {
    const admin = DB.getAdmin();
    const codes = _getNatureCodes();
    const c = codes[index];
    if (!c) return;
    const container = document.getElementById(`nature-admin-${index}`);
    if (!container) return;
    container.outerHTML = `
      <div class="ded-admin-edit-row" id="nature-admin-${index}">
        <input type="text" class="form-control form-control-sm text-uppercase" id="edit-nature-name-${index}" value="${c.nature}" placeholder="Nature" />
        <input type="text" class="form-control form-control-sm" id="edit-nature-code-${index}" value="${c.code}" placeholder="Code" />
        <button class="btn btn-sm btn-success" onclick="App.saveEditNatureCode(${index})" title="Save"><i class="bi bi-check-lg"></i></button>
        <button class="btn btn-sm btn-secondary" onclick="App._renderNatureCodes()" title="Cancel"><i class="bi bi-x-lg"></i></button>
      </div>
    `;
  }

  function saveEditNatureCode(index) {
    const nature = document.getElementById(`edit-nature-name-${index}`)?.value.trim().toUpperCase();
    const code = document.getElementById(`edit-nature-code-${index}`)?.value.trim();
    if (!nature || !code) return alert('Both Nature and Code are required.');
    const admin = DB.getAdmin();
    admin.natureCodes = _getNatureCodes();
    if (admin.natureCodes[index]) {
      admin.natureCodes[index] = { nature, code };
      DB.saveAdmin(admin);
      _renderNatureCodes();
      _populateDynamicDropdowns();
    }
  }

  function addPresetNatureCodes() {
    const admin = DB.getAdmin();
    admin.natureCodes = _getNatureCodes();
    const existing = new Set(admin.natureCodes.map(c => c.nature + '|' + c.code));
    let added = 0;
    PRESET_NATURE_CODES.forEach(c => {
      if (!existing.has(c.nature + '|' + c.code)) {
        admin.natureCodes.push({ ...c });
        added++;
      }
    });
    if (added === 0) return alert('All preset nature codes already exist.');
    DB.saveAdmin(admin);
    _renderNatureCodes();
    _populateDynamicDropdowns();
    alert(`${added} preset nature code(s) added.`);
  }

  function _populateDynamicDropdowns() {
    const admin = DB.getAdmin();
    
    const aySelect = document.getElementById('f-ay');
    if (aySelect) {
      const currentVal = aySelect.value;
      aySelect.innerHTML = `
        <option value="2023-24">AY 2023-24</option>
        <option value="2024-25">AY 2024-25</option>
        <option value="2025-26">AY 2025-26</option>
        <option value="2026-27" selected>AY 2026-27 (Current A.Y.)</option>
      `;
      (admin.customAYs || []).forEach(ay => {
        if (ay) {
          aySelect.innerHTML += `<option value="${_esc(String(ay))}">AY ${_esc(String(ay))}</option>`;
        }
      });
      if (currentVal) aySelect.value = currentVal;
    }

    const dedContainer = document.getElementById('f-deductor-container');
    if (dedContainer) {
      const selectedVals = Array.from(document.querySelectorAll('.ded-card.selected')).map(c => c.dataset.value);
      const isAutoSelected = selectedVals.includes('auto') || selectedVals.length === 0;

      const autoCard = `
        <div class="ded-card auto-card ${isAutoSelected ? 'selected' : ''}" data-value="auto" onclick="App.onDeductorChange(this)">
          <div class="ded-card-icon"><i class="bi bi-magic"></i></div>
          <div class="ded-card-body">
            <div class="ded-card-name">Auto-generate</div>
            <div class="ded-card-tan">Random deductors for 26AS</div>
          </div>
          <div class="ded-card-check"><i class="bi ${isAutoSelected ? 'bi-check-circle-fill' : 'bi-circle'}"></i></div>
        </div>
      `;

      let customCards = '';
      (admin.deductors || []).forEach((d, i) => {
        if (!d) return;
        const isSelected = selectedVals.includes(String(i));
        customCards += `
          <div class="ded-card ${isSelected ? 'selected' : ''}" data-value="${i}" onclick="App.onDeductorChange(this)">
            <div class="ded-card-icon"><i class="bi ${_getDedIcon(d.category)}"></i></div>
            <div class="ded-card-body">
              <div class="ded-card-name">${_esc(d.name || '')}</div>
              <div class="ded-card-tan">${_esc(d.tan || '')}</div>
            </div>
            <div class="ded-card-check"><i class="bi ${isSelected ? 'bi-check-circle-fill' : 'bi-circle'}"></i></div>
          </div>
        `;
      });

      dedContainer.innerHTML = autoCard + customCards;
    }

    const natureSelect = document.getElementById('f-nature');
    if (natureSelect) {
      const currentVal = natureSelect.value;
      natureSelect.innerHTML = `<option value="">-- Select --</option>`;
      const codes = _getNatureCodes();
      codes.forEach(c => {
        if (!c) return;
        natureSelect.innerHTML += `<option value="${_esc(c.nature || '')}" data-code="${_esc(c.code || '')}">${_esc(c.nature || '')}</option>`;
      });
      if (currentVal) natureSelect.value = currentVal;
    }
  }

  // ── STCG Detail Generator ───────────────────────────────────
  function _generateSTCGDetails(totalSTCG) {
    const scrips = ['RELIANCE INDUSTRIES', 'TCS LTD', 'HDFC BANK', 'INFOSYS LTD', 'ICICI BANK'];
    const n = Math.min(3, Math.ceil(totalSTCG / 5000));
    const entries = [];
    let rem = totalSTCG;

    for (let i = 0; i < n; i++) {
      const gain = i < n-1 ? Math.round(rem * (0.3 + Math.random() * 0.3) / 10) * 10 : rem;
      const cost  = Math.round((Math.random() * 50000 + 10000) / 100) * 100;
      const sale  = cost + gain;
      const buyM  = Math.floor(Math.random() * 6) + 4; // Apr–Sep
      const sellM = buyM + Math.floor(Math.random() * 3) + 1;
      const buyD  = Math.floor(Math.random() * 28) + 1;
      const sellD = Math.floor(Math.random() * 28) + 1;
      const y     = 2024;

      entries.push({
        scrip:    scrips[i % scrips.length],
        buyDate:  `${String(buyD).padStart(2,'0')}/${String(buyM).padStart(2,'0')}/${y}`,
        sellDate: `${String(sellD).padStart(2,'0')}/${String(sellM > 12 ? 12 : sellM).padStart(2,'0')}/${sellM > 12 ? y+1 : y}`,
        cost, sale, gain,
      });
      rem -= gain;
    }
    return entries;
  }

  // ── Salary Slip Companies (Admin) ─────────────────────────
  let _slipLogoData = null; // stores base64 logo during add

  function previewAutoLogo(name, previewId) {
    const el = document.getElementById(previewId);
    if (!el || !name) return;
    const initial = name.trim().toUpperCase().slice(0, 2) || 'C';
    const colors = [
      ['#6366f1','#8b5cf6'],['#059669','#10b981'],['#dc2626','#ef4444'],
      ['#d97706','#f59e0b'],['#0891b2','#06b6d4'],['#7c3aed','#a855f7'],
      ['#2563eb','#3b82f6'],['#c026d3','#d946ef'],
    ];
    const ci = name.charCodeAt(0) % colors.length;
    const grad = `linear-gradient(135deg, ${colors[ci][0]}, ${colors[ci][1]})`;
    el.style.background = grad;
    el.innerHTML = `<span>${initial}</span>`;
    el.dataset.autoGen = 'true';
  }

  function autoGenSlipLogo() {
    const name = document.getElementById('admin-new-slip-comp-name')?.value.trim();
    if (!name) { alert('Enter company name first.'); return; }
    _slipLogoData = null;
    previewAutoLogo(name, 'slip-logo-preview');
  }

  function uploadSlipLogo(input) {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) { alert('Image must be under 500KB.'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = function(e) {
      _slipLogoData = e.target.result;
      const preview = document.getElementById('slip-logo-preview');
      if (preview) {
        preview.innerHTML = `<img src="${_slipLogoData}" alt="Logo" />`;
        preview.style.background = 'transparent';
        delete preview.dataset.autoGen;
      }
    };
    reader.readAsDataURL(file);
  }

  function _renderSlipCompanies() {
    const list = document.getElementById('admin-slip-comp-list');
    if (!list) return;
    const comps = (typeof DB !== 'undefined' && typeof DB.getSlipCompanies === 'function') ? DB.getSlipCompanies() : [];
    if (!comps.length) {
      list.innerHTML = '<div class="text-center text-muted py-3" style="font-size:12px">No companies added yet. Add a company above to use in Salary Slip generator.</div>';
      _updateAdminSummaryStats();
      return;
    }
    list.innerHTML = comps.map((c, i) => {
      const initial = (c?.logoText || (c?.name ? c.name[0] : 'C') || 'C').toUpperCase();
      const logoHtml = c?.logoData
        ? `<img src="${c.logoData}" alt="Logo" />`
        : `<span>${initial}</span>`;
      const gradStyle = c?.logoData ? 'background:transparent' : '';
      return `
      <div class="ded-admin-card" id="slip-comp-${i}">
        <div class="slip-comp-card-logo" style="${gradStyle}">${logoHtml}</div>
        <div class="ded-admin-info">
          <div class="ded-admin-name d-flex align-items-center gap-2 flex-wrap">
            <span class="fw-bold">${_esc(c?.name || '')}</span>
            <span class="badge bg-success-subtle text-success border border-success-subtle" style="font-size:10px;">Active</span>
            ${c?.tagline ? '<small class="text-muted">— ' + _esc(c.tagline) + '</small>' : ''}
          </div>
          <div class="ded-admin-tan mt-1" style="font-family:inherit;font-size:11px">${_esc(c?.address || 'No address')} ${c?.phone ? '• ' + _esc(c.phone) : ''}</div>
        </div>
        <div class="ded-admin-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="App.editSlipCompany(${i})"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger" onclick="App.removeSlipCompany(${i})"><i class="bi bi-trash"></i></button>
        </div>
      </div>`;
    }).join('');
    _updateAdminSummaryStats();
  }

  function addSlipCompany() {
    const name = document.getElementById('admin-new-slip-comp-name')?.value.trim();
    const addr = document.getElementById('admin-new-slip-comp-addr')?.value.trim();
    const phone = document.getElementById('admin-new-slip-comp-phone')?.value.trim();
    const email = document.getElementById('admin-new-slip-comp-email')?.value.trim();
    const tagline = document.getElementById('admin-new-slip-comp-tagline')?.value.trim();
    if (!name) { alert('Please enter a company name.'); return; }

    // Determine logo: uploaded base64 > auto-gen from name
    let logoData = _slipLogoData || null;
    let logoText = name.toUpperCase().slice(0, 2);
    const preview = document.getElementById('slip-logo-preview');
    if (!logoData && preview?.dataset.autoGen === 'true') {
      // auto-gen: we store logoText, the engine renders gradient+initial
      logoText = name.toUpperCase().slice(0, 2);
    }

    DB.saveSlipCompany({ name, address: addr, logoText, phone, email, tagline, logoData });
    _slipLogoData = null;
    ['admin-new-slip-comp-name','admin-new-slip-comp-addr','admin-new-slip-comp-phone','admin-new-slip-comp-email','admin-new-slip-comp-tagline'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    const lp = document.getElementById('slip-logo-preview');
    if (lp) { lp.innerHTML = '<span>C</span>'; lp.style.background = ''; delete lp.dataset.autoGen; }
    const uploadEl = document.getElementById('slip-comp-logo-upload');
    if (uploadEl) uploadEl.value = '';
    _renderSlipCompanies();
    _populateSlipCompanyDropdown();
  }

  function removeSlipCompany(i) {
    if (!confirm('Delete this company?')) return;
    const comps = DB.getSlipCompanies();
    if (comps[i]) { DB.removeSlipCompany(comps[i].id); }
    _renderSlipCompanies();
    _populateSlipCompanyDropdown();
  }

  function editSlipCompany(i) {
    const comps = DB.getSlipCompanies();
    const c = comps[i];
    if (!c) return;
    const card = document.getElementById(`slip-comp-${i}`);
    if (!card) return;
    const logoHtml = c.logoData
      ? `<img src="${c.logoData}" alt="Logo" style="width:100%;height:100%;object-fit:cover" />`
      : `<span>${(c.logoText || 'C').toUpperCase()}</span>`;
    card.innerHTML = `
      <div class="slip-comp-card-logo" style="${c.logoData ? 'background:transparent' : ''}">${logoHtml}</div>
      <div class="ded-admin-info" style="flex:1;display:flex;gap:6px;flex-wrap:wrap">
        <input type="text" class="form-control form-control-sm text-uppercase" value="${_esc(c.name)}" id="slip-edit-name-${i}" style="width:140px" placeholder="Name" />
        <input type="text" class="form-control form-control-sm" value="${_esc(c.address || '')}" id="slip-edit-addr-${i}" style="width:200px" placeholder="Address" />
        <input type="text" class="form-control form-control-sm" value="${_esc(c.phone || '')}" id="slip-edit-phone-${i}" style="width:100px" placeholder="Phone" />
        <input type="text" class="form-control form-control-sm" value="${_esc(c.email || '')}" id="slip-edit-email-${i}" style="width:130px" placeholder="Email" />
        <input type="text" class="form-control form-control-sm" value="${_esc(c.tagline || '')}" id="slip-edit-tagline-${i}" style="width:160px" placeholder="Tagline (optional)" />
      </div>
      <div class="ded-admin-actions" style="gap:4px">
        <button class="btn btn-sm btn-outline-success" onclick="App.autoGenEditSlipLogo(${i})" title="Auto-generate logo"><i class="bi bi-magic"></i></button>
        <label class="btn btn-sm btn-outline-primary mb-0" title="Upload logo"><i class="bi bi-image"></i><input type="file" accept="image/*" hidden onchange="App.uploadEditSlipLogo(${i},this)" /></label>
        <button class="btn btn-sm btn-success" onclick="App.saveEditSlipCompany(${i})"><i class="bi bi-check-lg"></i></button>
        <button class="btn btn-sm btn-outline-secondary" onclick="App._renderSlipCompanies()"><i class="bi bi-x-lg"></i></button>
      </div>`;
  }

  function saveEditSlipCompany(i) {
    const comps = DB.getSlipCompanies();
    const c = comps[i];
    if (!c) return;
    c.name = document.getElementById(`slip-edit-name-${i}`)?.value.trim() || c.name;
    c.address = document.getElementById(`slip-edit-addr-${i}`)?.value.trim();
    c.phone = document.getElementById(`slip-edit-phone-${i}`)?.value.trim();
    c.email = document.getElementById(`slip-edit-email-${i}`)?.value.trim();
    c.tagline = document.getElementById(`slip-edit-tagline-${i}`)?.value.trim();
    DB.saveSlipCompany(c);
    _renderSlipCompanies();
    _populateSlipCompanyDropdown();
  }

  let _editSlipLogoData = null;

  function autoGenEditSlipLogo(i) {
    const comps = DB.getSlipCompanies();
    const c = comps[i];
    if (!c) return;
    const colors = [
      ['#6366f1','#8b5cf6'],['#059669','#10b981'],['#dc2626','#ef4444'],
      ['#d97706','#f59e0b'],['#0891b2','#06b6d4'],['#7c3aed','#a855f7'],
      ['#2563eb','#3b82f6'],['#c026d3','#d946ef'],
    ];
    const ci = (c.name || '').charCodeAt(0) % colors.length;
    // Generate canvas logo
    const canvas = document.createElement('canvas');
    canvas.width = 200; canvas.height = 200;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 200, 200);
    grad.addColorStop(0, colors[ci][0]);
    grad.addColorStop(1, colors[ci][1]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(0, 0, 200, 200, 24);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 90px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((c.name || 'C').toUpperCase().slice(0, 2), 100, 105);
    c.logoData = canvas.toDataURL('image/png');
    c.logoText = (c.name || 'C').toUpperCase().slice(0, 2);
    DB.saveSlipCompany(c);
    _renderSlipCompanies();
  }

  function uploadEditSlipLogo(i, input) {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) { alert('Image must be under 500KB.'); input.value = ''; return; }
    const comps = DB.getSlipCompanies();
    const c = comps[i];
    if (!c) return;
    const reader = new FileReader();
    reader.onload = function(e) {
      c.logoData = e.target.result;
      DB.saveSlipCompany(c);
      _renderSlipCompanies();
    };
    reader.readAsDataURL(file);
  }

  function _populateSlipCompanyDropdown() {
    const sel = document.getElementById('ss-company');
    if (!sel) return;
    const comps = DB.getSlipCompanies();
    const cur = sel.value;
    sel.innerHTML = '<option value="">— Select Company —</option>' +
      comps.map(c => `<option value="${c.id}">${_esc(c.name)}</option>`).join('');
    if (cur) sel.value = cur;
  }

  // ── Salary Slip Mode & Auto-fill ──────────────────────────
  function setSlipMode(mode) {
    const autoBtn = document.getElementById('ss-mode-auto');
    const manualBtn = document.getElementById('ss-mode-manual');
    const autoPanel = document.getElementById('ss-auto-panel');
    const manualPanel = document.getElementById('ss-manual-panel');
    if (mode === 'auto') {
      autoBtn?.classList.add('active');
      manualBtn?.classList.remove('active');
      autoPanel?.classList.add('active');
      manualPanel?.classList.remove('active');
    } else {
      autoBtn?.classList.remove('active');
      manualBtn?.classList.add('active');
      autoPanel?.classList.remove('active');
      manualPanel?.classList.add('active');
    }
  }

  let _userDeletedPf = false;
  let _userDeletedEsic = false;

  function _isPfApplicable() {
    const sel = document.getElementById('ss-pf-applicable')?.value || 'auto';
    if (sel === 'yes') return true;
    if (sel === 'no') return false;
    const uan = (document.getElementById('ss-emp-uan')?.value || '').trim();
    return uan.length > 0;
  }

  function _isEsicApplicable() {
    const sel = document.getElementById('ss-esic-applicable')?.value || 'auto';
    if (sel === 'yes') return true;
    if (sel === 'no') return false;
    const esic = (document.getElementById('ss-emp-esic')?.value || '').trim();
    return esic.length > 0;
  }

  function _calcAutoBreakdownFromNet(desiredNet, cityType) {
    const isPf = _isPfApplicable();
    const isEsic = _isEsicApplicable();
    const hraRate = cityType === 'metro' ? 0.50 : 0.40;
    const basicRate = 0.60; // 60% Basic ensures HRA (30%/24%) > Special Allowance (10%/16%)

    // When PF is applicable: PF = 12% of Basic = 0.072 * Gross
    // When ESIC is applicable: ESIC = 0.75% of Gross = 0.0075 * Gross (ceil to next rupee)
    const pfFactor = isPf ? (basicRate * 0.12) : 0;
    const esicFactor = isEsic ? 0.0075 : 0;
    const dedFactor = pfFactor + esicFactor;

    let gross = dedFactor > 0 ? Math.round(desiredNet / (1 - dedFactor)) : Math.round(desiredNet);
    let basic = Math.round(gross * basicRate);
    let pf = isPf ? Math.round(basic * 0.12) : 0;
    let esic = (isEsic && gross > 0) ? Math.ceil(gross * 0.0075) : 0;

    // Rupee precision convergence to ensure exact net matching
    let diff = desiredNet - (gross - (pf + esic));
    let guard = 0;
    while (diff !== 0 && guard < 15) {
      gross += diff;
      basic = Math.round(gross * basicRate);
      pf = isPf ? Math.round(basic * 0.12) : 0;
      esic = (isEsic && gross > 0) ? Math.ceil(gross * 0.0075) : 0;
      diff = desiredNet - (gross - (pf + esic));
      guard++;
    }

    let hra = Math.round(basic * hraRate);
    let special = gross - basic - hra;

    // Guarantee: Special Allowance must always show lower than HRA amount
    if (special >= hra) {
      const targetSpecial = Math.floor(hra * 0.60);
      const shift = special - targetSpecial;
      basic += shift;
      special = gross - basic - hra;
    }

    const totalDed = pf + esic;
    const net = gross - totalDed;

    return { gross, basic, hra, special, pf, esic, totalDed, net };
  }
  const _calcAutoBreakdown = _calcAutoBreakdownFromNet;

  function previewSlipAuto() {
    const netInput = document.getElementById('ss-net-salary-input') || document.getElementById('ss-gross-salary');
    const netVal = parseFloat(netInput?.value) || 0;
    const cityType = document.getElementById('ss-city-type')?.value || 'metro';

    if (netVal <= 0) {
      ['ss-auto-gross','ss-auto-basic','ss-auto-hra','ss-auto-special','ss-auto-pf','ss-auto-esic','ss-auto-net'].forEach(id => {
        const el = document.getElementById(id); if (el) el.textContent = '₹ 0';
      });
      return;
    }

    const b = _calcAutoBreakdownFromNet(netVal, cityType);
    const fmt = n => '₹ ' + n.toLocaleString('en-IN');
    const grossEl = document.getElementById('ss-auto-gross');
    if (grossEl) grossEl.textContent = fmt(b.gross);
    document.getElementById('ss-auto-basic').textContent = fmt(b.basic);
    document.getElementById('ss-auto-hra').textContent = fmt(b.hra);
    document.getElementById('ss-auto-special').textContent = fmt(b.special);
    document.getElementById('ss-auto-pf').textContent = fmt(b.pf);
    const esicEl = document.getElementById('ss-auto-esic');
    if (esicEl) esicEl.textContent = fmt(b.esic);
    document.getElementById('ss-auto-net').textContent = fmt(b.net);
  }

  function applyAutoFill() {
    const netInput = document.getElementById('ss-net-salary-input') || document.getElementById('ss-gross-salary');
    const desiredNet = parseFloat(netInput?.value) || 0;
    if (desiredNet <= 0) { alert('Enter desired net salary first.'); return; }
    const cityType = document.getElementById('ss-city-type')?.value || 'metro';
    _userDeletedPf = false;
    _userDeletedEsic = false;
    const b = _calcAutoBreakdownFromNet(desiredNet, cityType);

    // Set earnings
    const earnContainer = document.getElementById('ss-earnings-list');
    earnContainer.innerHTML = `
      <div class="ss-earn-row" data-type="basic">
        <input type="text" class="form-control form-control-sm" value="Basic" readonly />
        <input type="number" class="form-control form-control-sm ss-earning-actual" value="${b.basic}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
        <input type="number" class="form-control form-control-sm ss-earning-salary" value="${b.basic}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
      </div>
      <div class="ss-earn-row" data-type="hra">
        <input type="text" class="form-control form-control-sm" value="HRA" readonly />
        <input type="number" class="form-control form-control-sm ss-earning-actual" value="${b.hra}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
        <input type="number" class="form-control form-control-sm ss-earning-salary" value="${b.hra}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
      </div>
      <div class="ss-earn-row" data-type="special">
        <input type="text" class="form-control form-control-sm" value="Special Allowance" readonly />
        <input type="number" class="form-control form-control-sm ss-earning-actual" value="${b.special}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
        <input type="number" class="form-control form-control-sm ss-earning-salary" value="${b.special}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
      </div>`;

    // Set deductions: Employee PF (when UAN/PF applies) and Employee ESIC (when ESIC applies)
    const dedContainer = document.getElementById('ss-deductions-list');
    let dedHtml = '';
    if (b.pf > 0) {
      dedHtml += `
      <div class="ss-ded-row" data-type="pf">
        <input type="text" class="form-control form-control-sm" value="Employee PF" readonly />
        <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${b.pf}" min="0" oninput="this.dataset.manualEdit='1';App.calcSlipNet(true)" placeholder="Deducted" />
        <button class="btn btn-sm btn-outline-danger" onclick="App.removeStatutoryDedRow(this,'pf')"><i class="bi bi-trash"></i></button>
      </div>`;
    }
    if (b.esic > 0) {
      dedHtml += `
      <div class="ss-ded-row" data-type="esic">
        <input type="text" class="form-control form-control-sm" value="Employee ESIC" readonly />
        <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${b.esic}" min="0" oninput="this.dataset.manualEdit='1';App.calcSlipNet(true)" placeholder="Deducted" />
        <button class="btn btn-sm btn-outline-danger" onclick="App.removeStatutoryDedRow(this,'esic')"><i class="bi bi-trash"></i></button>
      </div>`;
    }
    dedContainer.innerHTML = dedHtml;

    calcSlipNet(true);

    // Switch to manual mode and navigate to Tab 5 (Earnings and deduction tab)
    setSlipMode('manual');
    switchSlipTab(5);
  }

  function removeStatutoryDedRow(btn, type) {
    if (type === 'pf') _userDeletedPf = true;
    if (type === 'esic') _userDeletedEsic = true;
    btn.closest('.ss-ded-row')?.remove();
    calcSlipNet(true);
  }

  function _getSlipEarningsTotals() {
    const earnRows = document.querySelectorAll('#ss-earnings-list .ss-earn-row');
    let totalEarn = 0;
    let basicVal = 0;
    earnRows.forEach((row, idx) => {
      const inputs = row.querySelectorAll('input');
      const sal = parseFloat(inputs[2]?.value) || 0;
      totalEarn += sal;
      const name = (inputs[0]?.value || '').toLowerCase();
      if (row.dataset.type === 'basic' || name === 'basic' || name === 'basic salary' || (idx === 0 && basicVal === 0)) {
        basicVal = sal;
      }
    });
    return { totalEarn, basicVal };
  }

  function _syncStatutoryDeductionRow(type) {
    const dedContainer = document.getElementById('ss-deductions-list');
    if (!dedContainer) return;

    const isPf = type === 'pf';
    const applicable = isPf ? _isPfApplicable() : _isEsicApplicable();
    const userDeleted = isPf ? _userDeletedPf : _userDeletedEsic;
    const selectId = isPf ? 'ss-pf-applicable' : 'ss-esic-applicable';
    const label = isPf ? 'Employee PF' : 'Employee ESIC';
    const row = dedContainer.querySelector(`.ss-ded-row[data-type="${type}"]`);

    if (applicable) {
      if (userDeleted && !row) return;
      const { totalEarn, basicVal } = _getSlipEarningsTotals();
      const amt = isPf
        ? (basicVal > 0 ? Math.round(basicVal * 0.12) : 0)
        : (totalEarn > 0 ? Math.ceil(totalEarn * 0.0075) : 0);

      if (row) {
        const amtInput = row.querySelector('.ss-deduction-amt');
        if (amtInput && amtInput.dataset.manualEdit !== '1' && amt > 0) {
          amtInput.value = amt;
        }
      } else if (amt > 0) {
        const newRow = document.createElement('div');
        newRow.className = 'ss-ded-row';
        newRow.dataset.type = type;
        newRow.innerHTML = `
          <input type="text" class="form-control form-control-sm" value="${label}" readonly />
          <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${amt}" min="0" oninput="this.dataset.manualEdit='1';App.calcSlipNet(true)" placeholder="Deducted" />
          <button class="btn btn-sm btn-outline-danger" onclick="App.removeStatutoryDedRow(this,'${type}')"><i class="bi bi-trash"></i></button>`;
        if (isPf) dedContainer.prepend(newRow);
        else dedContainer.appendChild(newRow);
      }
    } else {
      const selVal = document.getElementById(selectId)?.value || 'auto';
      if ((selVal === 'auto' || selVal === 'no') && row) {
        row.remove();
      }
    }
  }

  function onSlipUanChange() {
    _userDeletedPf = false;
    previewSlipAuto();
    _syncStatutoryDeductionRow('pf');
    calcSlipNet(true);
  }

  function onSlipEsicChange() {
    _userDeletedEsic = false;
    previewSlipAuto();
    _syncStatutoryDeductionRow('esic');
    calcSlipNet(true);
  }

  // ── Salary Slip Multi-Month State & Logic ───────────────────
  const SLIP_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  let _selectedSlipMonths = ['April'];

  function _getDaysInMonth(monthName, year) {
    const mi = SLIP_MONTHS.indexOf(monthName);
    if (mi === -1) return 30;
    const y = parseInt(year, 10) || new Date().getFullYear();
    return new Date(y, mi + 1, 0).getDate();
  }

  function _renderSlipMonthChips() {
    const container = document.getElementById('ss-months-grid');
    if (!container) return;
    const abbrs = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    container.innerHTML = SLIP_MONTHS.map((m, i) => {
      const active = _selectedSlipMonths.includes(m) ? 'active' : '';
      return `
        <div class="ss-month-chip ${active}" data-month="${m}" onclick="App.toggleSlipMonth('${m}')" title="${m}">
          <span class="mc-abbr">${abbrs[i]}</span>
          <span class="mc-full">${m}</span>
        </div>`;
    }).join('');
    _updateSlipMonthsBadge();
  }

  function _updateSlipMonthsBadge() {
    const badge = document.getElementById('ss-months-badge');
    if (!badge) return;
    const count = _selectedSlipMonths.length;
    if (count === 0) {
      badge.className = 'badge bg-danger-subtle text-danger fw-semibold';
      badge.textContent = 'No Month Selected';
    } else if (count === 1) {
      badge.className = 'badge bg-primary-subtle text-primary fw-semibold';
      badge.textContent = `1 Month Selected (${_selectedSlipMonths[0]})`;
    } else if (count === 12) {
      badge.className = 'badge bg-success-subtle text-success fw-semibold';
      badge.textContent = `All 12 Months Selected (Full Year)`;
    } else {
      badge.className = 'badge bg-primary-subtle text-primary fw-semibold';
      badge.textContent = `${count} Months Selected (${_selectedSlipMonths.join(', ')})`;
    }
  }

  function toggleSlipMonth(monthName) {
    if (_selectedSlipMonths.includes(monthName)) {
      if (_selectedSlipMonths.length === 1) {
        _selectedSlipMonths = [];
      } else {
        _selectedSlipMonths = _selectedSlipMonths.filter(m => m !== monthName);
      }
    } else {
      _selectedSlipMonths.push(monthName);
    }
    const monthSel = document.getElementById('ss-month');
    if (monthSel && _selectedSlipMonths.length > 0) {
      monthSel.value = _selectedSlipMonths[0];
    }
    _renderSlipMonthChips();
    _updateDaysInMonth();
    if (!_isRestoringDraft) { _slipDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function selectSlipMonthsPreset(preset) {
    if (preset === 'all') {
      _selectedSlipMonths = [...SLIP_MONTHS];
    } else if (preset === 'last3') {
      const curMonthIdx = new Date().getMonth();
      const m1 = SLIP_MONTHS[(curMonthIdx - 2 + 12) % 12];
      const m2 = SLIP_MONTHS[(curMonthIdx - 1 + 12) % 12];
      const m3 = SLIP_MONTHS[curMonthIdx];
      _selectedSlipMonths = [m1, m2, m3];
    } else if (preset === 'last6') {
      const curMonthIdx = new Date().getMonth();
      const list = [];
      for (let i = 5; i >= 0; i--) {
        list.push(SLIP_MONTHS[(curMonthIdx - i + 12) % 12]);
      }
      _selectedSlipMonths = list;
    } else if (preset === 'fy') {
      _selectedSlipMonths = ['April','May','June','July','August','September','October','November','December','January','February','March'];
    } else if (preset === 'clear') {
      _selectedSlipMonths = [];
    }
    const monthSel = document.getElementById('ss-month');
    if (monthSel && _selectedSlipMonths.length > 0) {
      monthSel.value = _selectedSlipMonths[0];
    }
    _renderSlipMonthChips();
    _updateDaysInMonth();
    if (!_isRestoringDraft) { _slipDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function getSelectedSlipMonths() {
    if (!_selectedSlipMonths || !_selectedSlipMonths.length) {
      const single = document.getElementById('ss-month')?.value;
      return single ? [single] : ['April'];
    }
    return [..._selectedSlipMonths];
  }

  // ── Salary Slip Tab Navigation ────────────────────────────
  let _currentSlipTab = 1;

  function switchSlipTab(tabIndex, opts = {}) {
    const idx = parseInt(tabIndex) || 1;
    _currentSlipTab = Math.max(1, Math.min(7, idx));

    for (let i = 1; i <= 7; i++) {
      const btn = document.getElementById(`ss-tab-${i}`);
      const panel = document.getElementById(`ss-tab-panel-${i}`);
      if (i === _currentSlipTab) {
        btn?.classList.add('active');
        btn?.setAttribute('aria-selected', 'true');
        panel?.classList.add('active');
      } else {
        btn?.classList.remove('active');
        btn?.setAttribute('aria-selected', 'false');
        panel?.classList.remove('active');
      }
    }

    if (_currentSlipTab === 4) {
      previewSlipAuto();
    }
    if (_currentSlipTab === 6) {
      calcSlipNet();
    }
    if (_currentSlipTab === 7) {
      renderSavedSlips();
    }

    const slipPage = document.getElementById('page-salary-slip');
    if (slipPage) {
      slipPage.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (!opts.silentDraft && !_isRestoringDraft && _currentSlipTab > 1) {
      _slipDraftDirty = true;
      _scheduleWorkspaceDraftSave();
    }
  }

  function nextSlipTab() {
    if (_currentSlipTab < 7) {
      switchSlipTab(_currentSlipTab + 1);
    }
  }

  function prevSlipTab() {
    if (_currentSlipTab > 1) {
      switchSlipTab(_currentSlipTab - 1);
    }
  }

  // ── Salary Slip Page Logic ─────────────────────────────────
  function _initSlipPage() {
    switchSlipTab(1);
    _populateSlipCompanyDropdown();
    _populateSlipYearDropdown();
    _renderSlipMonthChips();
    _renderSlipCompanies();
    _renderSavedSlipFilters();
    renderSavedSlips();
    _updateDaysInMonth();

    // Auto-generate emp code when company changes
    const compSel = document.getElementById('ss-company');
    if (compSel && !compSel.dataset.bound) {
      compSel.dataset.bound = '1';
      compSel.addEventListener('change', () => {
        const compId = compSel.value;
        const comps = DB.getSlipCompanies();
        const comp = comps.find(c => c.id === compId);
        if (comp) {
          const code = DB.generateEmpCode(comp.name);
          const empIdEl = document.getElementById('ss-emp-id');
          if (empIdEl) empIdEl.value = code;
        }
      });
    }

    // Auto-set days when month or year changes
    const monthSel = document.getElementById('ss-month');
    const yearSel = document.getElementById('ss-year');
    if (monthSel && !monthSel.dataset.bound) {
      monthSel.dataset.bound = '1';
      monthSel.addEventListener('change', _updateDaysInMonth);
    }
    if (yearSel && !yearSel.dataset.bound) {
      yearSel.dataset.bound = '1';
      yearSel.addEventListener('change', _updateDaysInMonth);
    }
  }

  function _updateDaysInMonth() {
    const activeMonth = _selectedSlipMonths.length ? _selectedSlipMonths[0] : (document.getElementById('ss-month')?.value || 'April');
    const year = parseInt(document.getElementById('ss-year')?.value) || new Date().getFullYear();
    const days = _getDaysInMonth(activeMonth, year);
    const totalEl = document.getElementById('ss-total-days');
    const paidEl = document.getElementById('ss-days-paid');
    if (totalEl) totalEl.value = days;
    if (paidEl && (!paidEl.dataset.userEdited || paidEl.dataset.userEdited !== '1')) {
      paidEl.value = days;
    }
  }

  function _renderSavedSlipFilters() {
    const sel = document.getElementById('ss-filter-comp');
    if (!sel) return;
    const comps = DB.getSlipCompanies();
    const cur = sel.value;
    sel.innerHTML = '<option value="">All Companies</option>' +
      comps.map(c => `<option value="${c.id}">${_esc(c.name)}</option>`).join('');
    if (cur) sel.value = cur;
  }
  const _populateSlipCompanyFilter = _renderSavedSlipFilters;

  // ── Salary Slip Customer Database (Name-Wise Directory) ────
  let _slipViewMode = 'namewise'; // 'namewise' | 'flat'
  let _openCustomerDrawers = new Set();
  let _closedCustomerDrawers = new Set();

  function setSlipViewMode(mode) {
    _slipViewMode = mode;
    const btnName = document.getElementById('btn-view-namewise');
    const btnFlat = document.getElementById('btn-view-flat');
    if (btnName) btnName.classList.toggle('active', mode === 'namewise');
    if (btnFlat) btnFlat.classList.toggle('active', mode === 'flat');
    renderSavedSlips();
  }

  function toggleCustomerDrawer(encodedKey) {
    const customerKey = decodeURIComponent(encodedKey);
    const currentlyOpen = _openCustomerDrawers.has(customerKey) || !_closedCustomerDrawers.has(customerKey);
    if (currentlyOpen) {
      _closedCustomerDrawers.add(customerKey);
      _openCustomerDrawers.delete(customerKey);
    } else {
      _closedCustomerDrawers.delete(customerKey);
      _openCustomerDrawers.add(customerKey);
    }
    renderSavedSlips();
    if (typeof _renderSalarySlipClientsInMainView === 'function') {
      try { _renderSalarySlipClientsInMainView(); } catch (e) {}
    }
  }

  function toggleAllCustomerDrawers() {
    const customers = DB.getSlipCustomers();
    const anyOpen = customers.some(c => _openCustomerDrawers.has(c.customerKey) || !_closedCustomerDrawers.has(c.customerKey));
    if (anyOpen) {
      _closedCustomerDrawers = new Set(customers.map(c => c.customerKey));
      _openCustomerDrawers.clear();
    } else {
      _closedCustomerDrawers.clear();
      _openCustomerDrawers = new Set(customers.map(c => c.customerKey));
    }
    renderSavedSlips();
    if (typeof _renderSalarySlipClientsInMainView === 'function') {
      try { _renderSalarySlipClientsInMainView(); } catch (e) {}
    }
  }

  function renderSavedSlips() {
    const container = document.getElementById('ss-saved-list');
    if (!container) return;

    _renderSavedSlipFilters();
    const filterComp = document.getElementById('ss-filter-comp')?.value || '';
    const filterSearch = (document.getElementById('ss-filter-search')?.value || '').trim();

    const allCustomers = DB.getSlipCustomers();
    const allRecords = DB.getSlipRecords();
    const totalComps = new Set(allRecords.map(r => r.companyId || r.companyName)).size;
    const totalNetAll = allRecords.reduce((sum, r) => sum + (parseFloat(r.netPay) || 0), 0);

    // Update KPI strip
    const elKpiCust = document.getElementById('kpi-slip-cust-count');
    const elKpiSlips = document.getElementById('kpi-slip-total-slips');
    const elKpiNet = document.getElementById('kpi-slip-total-net');
    const elKpiComps = document.getElementById('kpi-slip-total-comps');
    const elSummary = document.getElementById('ss-customer-stats-summary');

    if (elKpiCust) elKpiCust.textContent = allCustomers.length;
    if (elKpiSlips) elKpiSlips.textContent = allRecords.length;
    if (elKpiNet) elKpiNet.textContent = '₹ ' + totalNetAll.toLocaleString('en-IN', { maximumFractionDigits: 0 });
    if (elKpiComps) elKpiComps.textContent = totalComps;
    if (elSummary) elSummary.textContent = `${allCustomers.length} Customers | ${allRecords.length} Slips`;

    // 1. FLAT TIMELINE VIEW
    if (_slipViewMode === 'flat') {
      let records = allRecords;
      if (filterComp) records = records.filter(r => r.companyId === filterComp);
      if (filterSearch) {
        const q = filterSearch.toLowerCase();
        records = records.filter(r =>
          (r.empName || '').toLowerCase().includes(q) ||
          (r.empCode || '').toLowerCase().includes(q) ||
          (r.companyName || '').toLowerCase().includes(q) ||
          (r.pan || '').toLowerCase().includes(q)
        );
      }

      if (!records.length) {
        container.innerHTML = '<div class="text-center text-muted py-5" style="font-size:13px"><i class="bi bi-inbox me-2"></i>No saved salary slips found matching criteria.</div>';
        return;
      }

      container.innerHTML = records.map(r => {
        const initials = (r.empName || 'E').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
        const slipMonth = r.month || '';
        const slipYear = r.year || '';
        const netPay = parseFloat(r.netPay) || 0;
        const date = r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
        return `
        <div class="ss-saved-card">
          <div class="ss-saved-avatar">${initials}</div>
          <div class="ss-saved-info">
            <div class="ss-saved-name">${_esc(r.empName || 'Unknown')}</div>
            <div class="ss-saved-meta">
              <code>${_esc(r.empCode || '--')}</code> &nbsp;|&nbsp;
              ${_esc(r.companyName || '')} &nbsp;|&nbsp;
              ${slipMonth} ${slipYear} &nbsp;|&nbsp;
              ${date}
            </div>
          </div>
          <div class="ss-saved-amount">₹ ${(netPay).toLocaleString('en-IN', {minimumFractionDigits:2})}</div>
          <div class="ss-saved-actions">
            <button class="btn btn-sm btn-outline-primary" onclick="App.editSlipRecord('${r.id}')" title="Edit"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-success" onclick="App.reprintSlipRecord('${r.id}')" title="Reprint"><i class="bi bi-printer"></i></button>
            <button class="btn btn-sm btn-outline-success" onclick="App.shareSlipWhatsApp('${r.id}')" title="Share on WhatsApp"><i class="bi bi-whatsapp"></i></button>
            <button class="btn btn-sm btn-outline-secondary" onclick="App.downloadSlipRecord('${r.id}')" title="Download JSON"><i class="bi bi-download"></i></button>
            <button class="btn btn-sm btn-outline-danger" onclick="App.deleteSlipRecord('${r.id}')" title="Delete"><i class="bi bi-trash"></i></button>
          </div>
        </div>`;
      }).join('');
      updateProjectStorageStats();
      return;
    }

    // 2. NAME-WISE CUSTOMER DIRECTORY VIEW (DEFAULT)
    const customers = DB.getSlipCustomers(filterSearch, filterComp);

    if (!customers.length) {
      container.innerHTML = `
        <div class="text-center py-5">
          <div class="empty-icon text-muted mb-2" style="font-size:38px;"><i class="bi bi-person-x"></i></div>
          <div class="fw-bold fs-6 mb-1">No Salary Slip Customers Found</div>
          <p class="text-muted small mb-3">Create your first salary slip in Tab 1 and the customer will be automatically cataloged name-wise here.</p>
          <button type="button" class="btn btn-primary btn-sm" onclick="App.switchSlipTab(1)">
            <i class="bi bi-plus-lg me-1"></i>Create New Payslip
          </button>
        </div>`;
      updateProjectStorageStats();
      return;
    }

    container.innerHTML = customers.map(cust => {
      const initials = (cust.empName || 'E').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      const isDrawerOpen = _openCustomerDrawers.has(cust.customerKey) || !_closedCustomerDrawers.has(cust.customerKey);
      const encodedKey = encodeURIComponent(cust.customerKey);
      const safeId = cust.customerKey.replace(/[^a-zA-Z0-9]/g, '_');

      return `
      <div class="ss-cust-card" id="cust-card-${safeId}">
        <div class="ss-cust-header">
          <div class="ss-cust-main-info">
            <div class="ss-cust-avatar">${initials}</div>
            <div style="min-width:0">
              <div class="ss-cust-name">
                <span>${_esc(cust.empName)}</span>
                <span class="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill py-0.5 px-2" style="font-size:11px;">
                  ${cust.totalSlips} ${cust.totalSlips === 1 ? 'Month Slip' : 'Months Slips'}
                </span>
              </div>
              <div class="ss-cust-badges">
                ${cust.companyName ? `<span class="ss-cust-badge company"><i class="bi bi-building me-1"></i>${_esc(cust.companyName)}</span>` : ''}
                ${cust.empCode ? `<span class="ss-cust-badge code"><i class="bi bi-person-badge me-1"></i>${_esc(cust.empCode)}</span>` : ''}
                ${cust.designation ? `<span class="ss-cust-badge"><i class="bi bi-briefcase me-1"></i>${_esc(cust.designation)}</span>` : ''}
                ${cust.pan ? `<span class="ss-cust-badge"><i class="bi bi-credit-card me-1"></i>PAN: ${_esc(cust.pan)}</span>` : ''}
                ${cust.bankName ? `<span class="ss-cust-badge"><i class="bi bi-bank me-1"></i>${_esc(cust.bankName)}${cust.acNo ? ' (' + cust.acNo.slice(-4) + ')' : ''}</span>` : ''}
              </div>
            </div>
          </div>

          <div class="d-flex align-items-center gap-3">
            <div class="ss-cust-payout d-none d-md-block">
              <div class="ss-cust-payout-amount">₹ ${(cust.totalNet).toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2})}</div>
              <div class="ss-cust-payout-label">Total Net Disbursed</div>
            </div>

            <div class="ss-cust-actions">
              <button class="btn btn-sm btn-primary" onclick="App.newSlipForCustomer('${encodedKey}')" title="Generate New Payslip for this customer">
                <i class="bi bi-plus-lg me-1"></i>New Slip
              </button>
              <button class="btn btn-sm btn-outline-success" onclick="App.printAllCustomerSlips('${encodedKey}')" title="Print All Generated Slips for this Customer">
                <i class="bi bi-printer me-1"></i>Print All (${cust.totalSlips})
              </button>
              <button class="btn btn-sm btn-outline-success" onclick="App.shareCustomerSlipsWhatsApp('${encodedKey}')" title="Share Payslip Summary on WhatsApp">
                <i class="bi bi-whatsapp me-1"></i>WhatsApp
              </button>
              <button class="btn btn-sm btn-outline-secondary" onclick="App.toggleCustomerDrawer('${encodedKey}')" title="Toggle Month Slips">
                <i class="bi bi-${isDrawerOpen ? 'chevron-up' : 'chevron-down'} me-1"></i>${isDrawerOpen ? 'Hide Slips' : `Slips (${cust.totalSlips})`}
              </button>
              <button class="btn btn-sm btn-outline-danger" onclick="App.deleteCustomerProfile('${encodedKey}')" title="Delete Customer & All Associated Slips">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          </div>
        </div>

        <!-- Monthly Slips Drawer (Name-Wise Generated Slips) -->
        <div class="ss-cust-drawer" id="cust-drawer-${safeId}" style="display:${isDrawerOpen ? 'block' : 'none'};">
          <div class="ss-cust-drawer-title">
            <span><i class="bi bi-calendar3 me-1 text-primary"></i> Generated Monthly Payslips (${cust.totalSlips} Months)</span>
            <span class="text-muted font-monospace" style="font-size:11px;">Customer: ${_esc(cust.empName)}</span>
          </div>

          <div class="ss-cust-slips-list">
            ${cust.slips.map(s => _renderSlipSubrowHtml(s)).join('')}
          </div>
        </div>
      </div>`;
    }).join('');

    updateProjectStorageStats();
  }

  function newSlipForCustomer(encodedKey) {
    const customerKey = decodeURIComponent(encodedKey);
    const customers = DB.getSlipCustomers();
    const cust = customers.find(c => c.customerKey === customerKey);
    if (!cust) return;

    // 1. Set Company
    const compSel = document.getElementById('ss-company');
    if (compSel) {
      if (cust.companyId) {
        compSel.value = cust.companyId;
      } else if (cust.companyName) {
        const opt = Array.from(compSel.options).find(o => o.text.trim().toUpperCase() === cust.companyName.trim().toUpperCase());
        if (opt) compSel.value = opt.value;
      }
    }

    // 2. Set Employee Details
    _setVal('ss-emp-id', cust.empCode);
    _setVal('ss-emp-name', cust.empName);
    _setVal('ss-emp-location', cust.location);
    _setVal('ss-emp-division', cust.division);
    _setVal('ss-emp-designation', cust.designation);
    _setVal('ss-emp-doj', cust.doj);
    _setVal('ss-emp-uan', cust.uan);
    _setVal('ss-emp-esic', cust.esic);
    _setVal('ss-emp-pan', cust.pan);
    _setVal('ss-emp-bank', cust.bankName);
    _setVal('ss-emp-acno', cust.acNo);
    _setVal('ss-emp-ifsc', cust.ifsc);

    // 3. Attendance
    _setVal('ss-total-days', cust.totalDays || '30');
    _setVal('ss-days-paid', cust.daysPaid || '30');
    _setVal('ss-lop', cust.lop || '0');

    // 4. Earnings
    if (cust.earnings && cust.earnings.length) {
      const container = document.getElementById('ss-earnings-list');
      if (container) {
        container.innerHTML = cust.earnings.map(er => `
          <div class="ss-earn-row">
            <input type="text" class="form-control form-control-sm" value="${_esc(er.name)}" readonly />
            <input type="number" class="form-control form-control-sm ss-earning-actual" value="${er.actual || 0}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
            <input type="number" class="form-control form-control-sm ss-earning-salary" value="${er.salary || 0}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
            <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-earn-row').remove();App.calcSlipNet()"><i class="bi bi-trash"></i></button>
          </div>`).join('');
      }
    }

    // 5. Deductions
    if (cust.deductions && cust.deductions.length) {
      const container = document.getElementById('ss-deductions-list');
      if (container) {
        container.innerHTML = cust.deductions.map(dr => {
          const dn = (dr.name || '').toLowerCase();
          const dtype = dn.includes('esic') ? ' data-type="esic"' : (dn.includes('pf') ? ' data-type="pf"' : '');
          return `
          <div class="ss-ded-row"${dtype}>
            <input type="text" class="form-control form-control-sm" value="${_esc(dr.name)}" readonly />
            <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${dr.amount || 0}" min="0" data-manual-edit="1" oninput="this.dataset.manualEdit='1';App.calcSlipNet(true)" placeholder="Deducted" />
            <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-ded-row').remove();App.calcSlipNet(true)"><i class="bi bi-trash"></i></button>
          </div>`;
        }).join('');
      }
    }

    setSlipMode('manual');
    calcSlipNet(true);

    navTo('salary-slip');
    switchSlipTab(1);

    showCloudToast({
      title: '👤 Customer Profile Loaded',
      message: `Profile loaded for <strong>${cust.empName}</strong>. Select next month &amp; click Generate!`,
      type: 'info',
      delay: 5000
    });
  }

  function _findEmployeeMobile(emp) {
    if (!emp) return '';
    const direct = String(emp.mobile || emp.phone || '').replace(/[^0-9]/g, '');
    if (direct.length >= 10) return direct;
    if (typeof DB.getClients !== 'function') return '';
    const clients = DB.getClients() || [];
    const pan = (emp.pan || '').trim().toUpperCase();
    const name = (emp.name || '').trim().toUpperCase();
    const matched = (pan ? clients.find(c => (c.pan || '').trim().toUpperCase() === pan && c.mobile) : null)
      || (name ? clients.find(c => (c.name || '').trim().toUpperCase() === name && c.mobile) : null);
    return matched ? String(matched.mobile).replace(/[^0-9]/g, '') : '';
  }

  function _slipRecordToData(r) {
    let logoData = r.companyLogo || null;
    if (!logoData && typeof DB.getSlipCompanies === 'function') {
      const comps = DB.getSlipCompanies();
      const match = comps.find(c =>
        (r.companyId && c.id === r.companyId) ||
        (r.companyName && c.name && c.name.trim().toUpperCase() === r.companyName.trim().toUpperCase())
      );
      if (match && match.logoData) logoData = match.logoData;
    }
    const employee = {
      id: r.empCode,
      name: r.empName,
      location: r.location,
      division: r.division,
      designation: r.designation,
      doj: r.doj,
      uan: r.uan,
      esic: r.esic,
      pan: r.pan,
      bankName: r.bankName,
      acNo: r.acNo,
      ifsc: r.ifsc,
      mobile: r.mobile || ''
    };
    if (!employee.mobile) {
      employee.mobile = _findEmployeeMobile(employee);
    }
    return {
      company: {
        name: r.companyName,
        address: r.companyAddress,
        logoData,
        logoText: r.companyLogoText,
        phone: r.companyPhone,
        email: r.companyEmail
      },
      month: r.month,
      year: r.year,
      employee,
      attendance: {
        totalDays: r.totalDays,
        daysPaid: r.daysPaid,
        lop: r.lop
      },
      earnings: r.earnings || [],
      deductions: { items: r.deductions || [], total: r.totalDeduction || 0 }
    };
  }

  function _renderSlipSubrowHtml(s) {
    const net = parseFloat(s.netPay) || 0;
    const gross = parseFloat(s.totalEarning) || 0;
    const ded = parseFloat(s.totalDeduction) || 0;
    const genDate = s.createdAt ? new Date(s.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    return `
      <div class="ss-slip-subrow">
        <div class="d-flex align-items-center gap-2" style="min-width:180px;">
          <span class="badge bg-primary-subtle text-primary border border-primary-subtle font-monospace py-1 px-2">
            <i class="bi bi-calendar-event me-1"></i>${_esc(s.month)} ${_esc(s.year)}
          </span>
          <span class="text-muted small">${_esc(s.daysPaid || '30')}/${_esc(s.totalDays || '30')} Days</span>
        </div>

        <div class="d-flex align-items-center gap-3 small text-muted">
          <span>Gross: <strong class="text-body">₹ ${gross.toLocaleString('en-IN', {minimumFractionDigits:2})}</strong></span>
          <span>Ded: <strong class="text-danger">₹ ${ded.toLocaleString('en-IN', {minimumFractionDigits:2})}</strong></span>
          <span>Net Pay: <strong class="text-success fs-6">₹ ${net.toLocaleString('en-IN', {minimumFractionDigits:2})}</strong></span>
          ${genDate ? `<span class="d-none d-lg-inline text-subtle" style="font-size:11px;">(${genDate})</span>` : ''}
        </div>

        <div class="d-flex align-items-center gap-1">
          <button class="btn btn-sm btn-outline-success py-0 px-2" onclick="App.reprintSlipRecord('${s.id}')" title="Print this Payslip">
            <i class="bi bi-printer me-1"></i>Print
          </button>
          <button class="btn btn-sm btn-outline-success py-0 px-2" onclick="App.shareSlipWhatsApp('${s.id}')" title="Share on WhatsApp">
            <i class="bi bi-whatsapp me-1"></i>WhatsApp
          </button>
          <button class="btn btn-sm btn-outline-primary py-0 px-2" onclick="App.editSlipRecord('${s.id}')" title="Edit this Payslip">
            <i class="bi bi-pencil me-1"></i>Edit
          </button>
          <button class="btn btn-sm btn-outline-secondary py-0 px-1.5" onclick="App.downloadSlipRecord('${s.id}')" title="Download JSON">
            <i class="bi bi-download"></i>
          </button>
          <button class="btn btn-sm btn-outline-danger py-0 px-1.5" onclick="App.deleteSlipRecord('${s.id}')" title="Delete this month's slip">
            <i class="bi bi-trash"></i>
          </button>
        </div>
      </div>`;
  }

  function printAllCustomerSlips(encodedKey) {
    const customerKey = decodeURIComponent(encodedKey);
    const customers = DB.getSlipCustomers();
    const cust = customers.find(c => c.customerKey === customerKey);
    if (!cust || !cust.slips || !cust.slips.length) {
      alert('No saved payslips found for this customer.');
      return;
    }

    const dataList = cust.slips.map(_slipRecordToData);

    const custFormat = (cust.slips && cust.slips[0] && cust.slips[0].format) || 'corporate';
    const html = SalarySlipEngine.generateMulti(dataList, custFormat);
    const title = `${cust.empName}_All_Payslips_${cust.slips.length}M`;
    const win = window.open('', '_blank', 'width=920,height=750');
    if (win) {
      win.document.title = title;
      win.document.write(html);
      win.document.close();
    } else {
      alert('Please allow popups to print salary slips.');
    }
  }

  function deleteCustomerProfile(encodedKey) {
    const customerKey = decodeURIComponent(encodedKey);
    const customers = DB.getSlipCustomers();
    const cust = customers.find(c => c.customerKey === customerKey);
    if (!cust) return;

    if (!confirm(`Delete customer "${cust.empName}" and all ${cust.totalSlips} generated salary slip(s)?\n\nThis cannot be undone.`)) {
      return;
    }

    DB.deleteSlipCustomer(customerKey);
    showCloudToast({
      title: '🗑️ Customer Deleted',
      message: `Removed ${cust.empName} and ${cust.totalSlips} salary slip records.`,
      type: 'warning'
    });
    renderSavedSlips();
    if (currentClientTab === 'salary-slip') {
      _renderSalarySlipClientsInMainView();
    }
    _renderClientTable();
  }

  function _renderSalarySlipClientsInMainView() {
    const container = document.getElementById('salarySlipClientsContainer');
    if (!container) return;
    const filterSearch = (document.getElementById('clientSearch')?.value || '').toLowerCase();
    const customers = DB.getSlipCustomers(filterSearch);

    if (!customers.length) {
      container.innerHTML = `
        <div class="empty-state text-center py-5" style="display:block;">
          <div class="empty-icon text-muted mb-3" style="font-size:42px;"><i class="bi bi-file-earmark-person"></i></div>
          <div class="empty-title fs-5 fw-bold mb-1">No Salary Slip Customers Yet</div>
          <div class="empty-sub text-muted mb-3" style="font-size:13px;">Generate salary slips in the Salary Slip Generator and they will appear categorized name-wise here.</div>
          <button class="btn btn-primary" onclick="App.navTo('salary-slip')">
            <i class="bi bi-plus-lg me-1"></i>Go to Salary Slip Generator
          </button>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h6 class="fw-bold mb-0"><i class="bi bi-people-fill text-info me-2"></i>Salary Slip Customer Directory</h6>
          <span class="text-muted small">${customers.length} Customers | ${DB.getSlipRecords().length} Generated Payslips</span>
        </div>
        <button class="btn btn-primary btn-sm" onclick="App.navTo('salary-slip'); App.switchSlipTab(1);">
          <i class="bi bi-plus-lg me-1"></i>Generate New Payslip
        </button>
      </div>
      <div id="salary-slip-main-db-list"></div>
    `;

    const listEl = document.getElementById('salary-slip-main-db-list');
    if (listEl) {
      listEl.innerHTML = customers.map(cust => {
        const initials = (cust.empName || 'E').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
        const isDrawerOpen = _openCustomerDrawers.has(cust.customerKey) || !_closedCustomerDrawers.has(cust.customerKey);
        const encodedKey = encodeURIComponent(cust.customerKey);
        return `
        <div class="ss-cust-card">
          <div class="ss-cust-header">
            <div class="ss-cust-main-info">
              <div class="ss-cust-avatar">${initials}</div>
              <div style="min-width:0">
                <div class="ss-cust-name">
                  <span>${_esc(cust.empName)}</span>
                  <span class="badge bg-info-subtle text-info border border-info-subtle rounded-pill py-0.5 px-2" style="font-size:11px;">
                    ${cust.totalSlips} ${cust.totalSlips === 1 ? 'Month Slip' : 'Months Slips'}
                  </span>
                </div>
                <div class="ss-cust-badges">
                  ${cust.companyName ? `<span class="ss-cust-badge company"><i class="bi bi-building me-1"></i>${_esc(cust.companyName)}</span>` : ''}
                  ${cust.empCode ? `<span class="ss-cust-badge code"><i class="bi bi-person-badge me-1"></i>${_esc(cust.empCode)}</span>` : ''}
                  ${cust.designation ? `<span class="ss-cust-badge"><i class="bi bi-briefcase me-1"></i>${_esc(cust.designation)}</span>` : ''}
                  ${cust.pan ? `<span class="ss-cust-badge"><i class="bi bi-credit-card me-1"></i>PAN: ${_esc(cust.pan)}</span>` : ''}
                  ${cust.bankName ? `<span class="ss-cust-badge"><i class="bi bi-bank me-1"></i>${_esc(cust.bankName)}${cust.acNo ? ' (' + cust.acNo.slice(-4) + ')' : ''}</span>` : ''}
                </div>
              </div>
            </div>

            <div class="d-flex align-items-center gap-3">
              <div class="ss-cust-payout d-none d-md-block">
                <div class="ss-cust-payout-amount">₹ ${(cust.totalNet).toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2})}</div>
                <div class="ss-cust-payout-label">Total Net Disbursed</div>
              </div>

              <div class="ss-cust-actions">
                <button class="btn btn-sm btn-primary" onclick="App.newSlipForCustomer('${encodedKey}')" title="Create New Payslip">
                  <i class="bi bi-plus-lg me-1"></i>New Slip
                </button>
                <button class="btn btn-sm btn-outline-success" onclick="App.printAllCustomerSlips('${encodedKey}')" title="Print All Slips">
                  <i class="bi bi-printer me-1"></i>Print All
                </button>
                <button class="btn btn-sm btn-outline-success" onclick="App.shareCustomerSlipsWhatsApp('${encodedKey}')" title="Share Payslip Summary on WhatsApp">
                  <i class="bi bi-whatsapp me-1"></i>WhatsApp
                </button>
                <button class="btn btn-sm btn-outline-secondary" onclick="App.toggleCustomerDrawer('${encodedKey}')" title="View Monthly Slips">
                  <i class="bi bi-${isDrawerOpen ? 'chevron-up' : 'chevron-down'} me-1"></i>${isDrawerOpen ? 'Hide' : `Slips (${cust.totalSlips})`}
                </button>
                <button class="btn btn-sm btn-outline-danger" onclick="App.deleteCustomerProfile('${encodedKey}')" title="Delete Customer">
                  <i class="bi bi-trash"></i>
                </button>
              </div>
            </div>
          </div>

          <div class="ss-cust-drawer" style="display:${isDrawerOpen ? 'block' : 'none'};">
            <div class="ss-cust-drawer-title">
              <span><i class="bi bi-calendar3 me-1 text-primary"></i> Generated Payslips (${cust.totalSlips} Months)</span>
              <span class="text-muted font-monospace" style="font-size:11px;">Customer: ${_esc(cust.empName)}</span>
            </div>
            <div class="ss-cust-slips-list">
              ${cust.slips.map(s => _renderSlipSubrowHtml(s)).join('')}
            </div>
          </div>
        </div>`;
      }).join('');
    }
  }

  function editSlipRecord(id) {
    const records = DB.getSlipRecords();
    const r = records.find(rec => rec.id === id);
    if (!r) return;
    if (r.month) {
      _selectedSlipMonths = [r.month];
      _renderSlipMonthChips();
      const monthSel = document.getElementById('ss-month');
      if (monthSel) monthSel.value = r.month;
    }
    if (r.year) document.getElementById('ss-year').value = r.year;
    _setVal('ss-emp-id', r.empCode);
    _setVal('ss-emp-name', r.empName);
    _setVal('ss-emp-location', r.location);
    _setVal('ss-emp-division', r.division);
    _setVal('ss-emp-designation', r.designation);
    _setVal('ss-emp-doj', r.doj);
    _setVal('ss-emp-uan', r.uan);
    _setVal('ss-emp-esic', r.esic);
    _setVal('ss-emp-pan', r.pan);
    _setVal('ss-emp-bank', r.bankName);
    _setVal('ss-emp-acno', r.acNo);
    _setVal('ss-emp-ifsc', r.ifsc);
    if (r.totalDays) _setVal('ss-total-days', r.totalDays);
    if (r.daysPaid) _setVal('ss-days-paid', r.daysPaid);
    if (r.lop !== undefined) _setVal('ss-lop', r.lop);
    // Load earnings
    if (r.earnings && r.earnings.length) {
      const container = document.getElementById('ss-earnings-list');
      container.innerHTML = r.earnings.map(er => `
        <div class="ss-earn-row">
          <input type="text" class="form-control form-control-sm" value="${_esc(er.name)}" readonly />
          <input type="number" class="form-control form-control-sm ss-earning-actual" value="${er.actual || 0}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
          <input type="number" class="form-control form-control-sm ss-earning-salary" value="${er.salary || 0}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
          <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-earn-row').remove();App.calcSlipNet()"><i class="bi bi-trash"></i></button>
        </div>`).join('');
    }
    // Load deductions
    if (r.deductions && r.deductions.length) {
      const container = document.getElementById('ss-deductions-list');
      container.innerHTML = r.deductions.map(dr => {
        const dn = (dr.name || '').toLowerCase();
        const dtype = dn.includes('esic') ? ' data-type="esic"' : (dn.includes('pf') ? ' data-type="pf"' : '');
        return `
        <div class="ss-ded-row"${dtype}>
          <input type="text" class="form-control form-control-sm" value="${_esc(dr.name)}" readonly />
          <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${dr.amount || 0}" min="0" data-manual-edit="1" oninput="this.dataset.manualEdit='1';App.calcSlipNet(true)" placeholder="Deducted" />
          <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-ded-row').remove();App.calcSlipNet(true)"><i class="bi bi-trash"></i></button>
        </div>`;
      }).join('');
    }
    setSlipMode('manual');
    calcSlipNet(true);
    // Restore format selection
    const fmtVal = r.format || 'corporate';
    ['ss-format', 'ss-format-summary'].forEach(fId => {
      const el = document.getElementById(fId);
      if (el) el.value = fmtVal;
    });
    // Switch to Tab 3 (Employee Details) to review loaded record
    switchSlipTab(3);
    // Remove old record and let save create new
    DB.removeSlipRecord(id);
    renderSavedSlips();
  }

  function reprintSlipRecord(id) {
    const records = DB.getSlipRecords();
    const r = records.find(rec => rec.id === id);
    if (!r) return;
    const html = SalarySlipEngine.generate(_slipRecordToData(r), r.format || 'corporate');
    const title = `${r.companyName}_${r.month}_${r.year}_Slip`;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (win) {
      win.document.title = title;
      win.document.write(html);
      win.document.close();
    }
  }

  function _triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function _sharePayslipPdfViaWhatsApp(dataOrList, format, mobile) {
    const list = Array.isArray(dataOrList) ? dataOrList : [dataOrList];
    if (!list.length) return;

    const filename = SalarySlipEngine.buildPdfFilename(list);
    const digits = String(mobile || list[0]?.employee?.mobile || list[0]?.employee?.phone || '').replace(/[^0-9]/g, '');
    const waUrl = digits.length >= 10
      ? `https://api.whatsapp.com/send?phone=91${digits.slice(-10)}`
      : 'https://web.whatsapp.com/';

    if (typeof html2pdf === 'undefined') {
      alert('PDF generation library is unavailable offline.');
      return;
    }

    let canSharePdfFile = false;
    try {
      canSharePdfFile = typeof navigator !== 'undefined'
        && typeof navigator.share === 'function'
        && typeof navigator.canShare === 'function'
        && typeof File === 'function'
        && navigator.canShare({ files: [new File(['x'], 'slip.pdf', { type: 'application/pdf' })] });
    } catch (e) {
      canSharePdfFile = false;
    }

    const preWin = !canSharePdfFile ? window.open('', '_blank') : null;
    if (preWin) {
      preWin.document.write('<div style="font-family:sans-serif;padding:28px;color:#0f172a;"><h3>Preparing Payslip PDF...</h3><p>Your salary slip PDF will download automatically and WhatsApp will open in a moment.</p></div>');
    }

    const sandbox = document.createElement('div');
    sandbox.id = 'ss-pdf-export-sandbox';
    sandbox.style.cssText = 'position:absolute;left:-10000px;top:0;width:180mm;background:#fff;z-index:-1;';
    sandbox.innerHTML = SalarySlipEngine.buildScopedPdfHtml(list, format);
    document.body.appendChild(sandbox);
    const pdfRoot = sandbox.querySelector('.ss-pdf-root') || sandbox;

    showCloudToast({
      title: '📄 Generating Payslip PDF...',
      message: `Preparing <strong>${_esc(filename)}</strong> for WhatsApp...`,
      type: 'info',
      delay: 3000
    });

    try {
      const pdfBlob = await html2pdf().set({
        margin: [14, 15, 14, 15],
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          letterRendering: true,
          scrollX: 0,
          scrollY: 0,
          backgroundColor: '#ffffff'
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.c3-tot-row', '.c3-net-bar'] }
      }).from(pdfRoot).outputPdf('blob');

      sandbox.remove();

      if (canSharePdfFile) {
        try {
          const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });
          await navigator.share({ files: [pdfFile] });
          showCloudToast({
            title: '✅ Payslip PDF Shared',
            message: `<strong>${_esc(filename)}</strong> sent via share sheet.`,
            type: 'success',
            delay: 4000
          });
          return;
        } catch (shareErr) {
          if (shareErr && shareErr.name === 'AbortError') return;
        }
      }

      _triggerBlobDownload(pdfBlob, filename);
      if (preWin && !preWin.closed) {
        preWin.location.href = waUrl;
      } else {
        window.open(waUrl, '_blank');
      }
      showCloudToast({
        title: '📎 Payslip PDF Ready for WhatsApp',
        message: `<strong>${_esc(filename)}</strong> downloaded — attach/drop the PDF in WhatsApp to send only the PDF.`,
        type: 'success',
        delay: 7000
      });
    } catch (err) {
      sandbox.remove();
      console.error('Payslip PDF WhatsApp share failed:', err);
      if (preWin && !preWin.closed) preWin.close();
      showCloudToast({
        title: '⚠️ PDF Generation Failed',
        message: 'Could not generate Payslip PDF. Try Generate & Print → Save as PDF.',
        type: 'warning',
        delay: 5000
      });
    }
  }

  function shareSlipWhatsApp(id) {
    if (id) {
      const records = DB.getSlipRecords();
      const r = records.find(rec => rec.id === id);
      if (!r) return;
      const data = _slipRecordToData(r);
      return _sharePayslipPdfViaWhatsApp(data, r.format || 'corporate', data.employee.mobile);
    }

    const baseData = _collectSlipData();
    if (!baseData.company.name) { alert('Please select a company.'); switchSlipTab(1); return; }
    if (!baseData.employee.name) {
      alert('Please enter employee name before sharing on WhatsApp.');
      switchSlipTab(3);
      return;
    }
    const selectedMonths = getSelectedSlipMonths();
    const months = selectedMonths.length ? selectedMonths : [baseData.month || 'April'];
    const year = baseData.year || new Date().getFullYear();
    const lop = parseFloat(baseData.attendance.lop) || 0;
    const mobile = _findEmployeeMobile(baseData.employee);

    const dataList = months.map(month => {
      const totalDays = _getDaysInMonth(month, year);
      const daysPaid = Math.max(0, totalDays - lop);
      return {
        ...baseData,
        month,
        year,
        employee: { ...baseData.employee, mobile },
        attendance: { totalDays: String(totalDays), daysPaid: String(daysPaid), lop: String(lop) }
      };
    });

    return _sharePayslipPdfViaWhatsApp(dataList, baseData.format || 'corporate', mobile);
  }

  function shareCustomerSlipsWhatsApp(encodedKey) {
    const customerKey = decodeURIComponent(encodedKey);
    const customers = DB.getSlipCustomers();
    const cust = customers.find(c => c.customerKey === customerKey);
    if (!cust || !cust.slips || !cust.slips.length) {
      alert('No saved payslips found for this customer.');
      return;
    }
    const dataList = cust.slips.map(_slipRecordToData);
    const custFormat = (cust.slips[0] && cust.slips[0].format) || 'corporate';
    return _sharePayslipPdfViaWhatsApp(dataList, custFormat, dataList[0]?.employee?.mobile);
  }

  function deleteSlipRecord(id) {
    if (!confirm('Delete this salary slip record?')) return;
    DB.removeSlipRecord(id);
    renderSavedSlips();
  }

  function _populateSlipYearDropdown() {
    const sel = document.getElementById('ss-year');
    if (!sel) return;
    const curYear = new Date().getFullYear();
    let html = '';
    for (let y = curYear - 2; y <= curYear + 1; y++) {
      html += `<option value="${y}" ${y === curYear ? 'selected' : ''}>${y}</option>`;
    }
    sel.innerHTML = html;
  }

  function _collectSlipData() {
    const compId = document.getElementById('ss-company')?.value;
    const comps = DB.getSlipCompanies();
    const company = comps.find(c => c.id === compId) || {};
    const U = s => (s ? String(s).trim().toUpperCase() : '');

    // Earnings
    const earnRows = document.querySelectorAll('#ss-earnings-list .ss-earn-row');
    const earnings = [];
    earnRows.forEach(row => {
      const inputs = row.querySelectorAll('input');
      const name = inputs[0]?.value.trim();
      const actual = parseFloat(inputs[1]?.value) || 0;
      const salary = parseFloat(inputs[2]?.value) || 0;
      if (name) earnings.push({ name, actual, salary });
    });

    // Deductions
    const dedRows = document.querySelectorAll('#ss-deductions-list .ss-ded-row');
    const dedItems = [];
    dedRows.forEach(row => {
      const inputs = row.querySelectorAll('input');
      const name = inputs[0]?.value.trim();
      const amount = parseFloat(inputs[1]?.value) || 0;
      if (name) dedItems.push({ name, amount });
    });

    const totalDed = dedItems.reduce((s, r) => s + r.amount, 0);

    return {
      company,
      format: document.getElementById('ss-format')?.value || 'corporate',
      month: document.getElementById('ss-month')?.value || 'April',
      year: document.getElementById('ss-year')?.value || new Date().getFullYear(),
      employee: {
        id: U(document.getElementById('ss-emp-id')?.value),
        name: U(document.getElementById('ss-emp-name')?.value),
        location: U(document.getElementById('ss-emp-location')?.value),
        division: U(document.getElementById('ss-emp-division')?.value),
        designation: U(document.getElementById('ss-emp-designation')?.value),
        doj: document.getElementById('ss-emp-doj')?.value || '',
        uan: U(document.getElementById('ss-emp-uan')?.value),
        esic: U(document.getElementById('ss-emp-esic')?.value),
        pan: U(document.getElementById('ss-emp-pan')?.value),
        bankName: U(document.getElementById('ss-emp-bank')?.value),
        acNo: U(document.getElementById('ss-emp-acno')?.value),
        ifsc: U(document.getElementById('ss-emp-ifsc')?.value),
      },
      attendance: {
        totalDays: document.getElementById('ss-total-days')?.value || '30',
        daysPaid: document.getElementById('ss-days-paid')?.value || '30',
        lop: document.getElementById('ss-lop')?.value || '0',
      },
      earnings,
      deductions: { items: dedItems, total: totalDed },
    };
  }

  function calcSlipNet(fromDeduction = false) {
    if (!fromDeduction && !_isRestoringDraft) {
      _syncStatutoryDeductionRow('pf');
      _syncStatutoryDeductionRow('esic');
    }
    const earnRows = document.querySelectorAll('#ss-earnings-list .ss-earn-row');
    let totalEarn = 0;
    earnRows.forEach(row => {
      const inputs = row.querySelectorAll('input');
      totalEarn += parseFloat(inputs[2]?.value) || 0;
    });
    const dedRows = document.querySelectorAll('#ss-deductions-list .ss-ded-row');
    let totalDed = 0;
    dedRows.forEach(row => {
      const inputs = row.querySelectorAll('input');
      totalDed += parseFloat(inputs[1]?.value) || 0;
    });
    const net = totalEarn - totalDed;
    const fmtN = n => '₹ ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const te = document.getElementById('ss-total-earning');
    const td = document.getElementById('ss-total-deduction');
    const np = document.getElementById('ss-net-pay');
    if (te) te.textContent = fmtN(totalEarn);
    if (td) td.textContent = fmtN(totalDed);
    if (np) np.textContent = fmtN(net);
    if (!_isRestoringDraft && _slipDraftDirty) _scheduleWorkspaceDraftSave();
  }

  function addSlipEarning() {
    const name = document.getElementById('ss-new-earn-name')?.value.trim();
    const actual = document.getElementById('ss-new-earn-actual')?.value || '0';
    const salary = document.getElementById('ss-new-earn-salary')?.value || '0';
    if (!name) return;
    const container = document.getElementById('ss-earnings-list');
    const row = document.createElement('div');
    row.className = 'ss-earn-row';
    row.innerHTML = `
      <input type="text" class="form-control form-control-sm" value="${_esc(name)}" readonly />
      <input type="number" class="form-control form-control-sm ss-earning-actual" value="${actual}" min="0" oninput="App.calcSlipNet()" placeholder="Actual" />
      <input type="number" class="form-control form-control-sm ss-earning-salary" value="${salary}" min="0" oninput="App.calcSlipNet()" placeholder="Salary" />
      <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-earn-row').remove();App.calcSlipNet()"><i class="bi bi-trash"></i></button>`;
    container.appendChild(row);
    ['ss-new-earn-name','ss-new-earn-actual','ss-new-earn-salary'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    calcSlipNet();
  }

  function addSlipDeduction() {
    const name = document.getElementById('ss-new-ded-name')?.value.trim();
    const amt = document.getElementById('ss-new-ded-amt')?.value || '0';
    if (!name) return;
    const container = document.getElementById('ss-deductions-list');
    const dn = name.toLowerCase();
    const row = document.createElement('div');
    row.className = 'ss-ded-row';
    if (dn.includes('esic')) row.dataset.type = 'esic';
    else if (dn.includes('pf')) row.dataset.type = 'pf';
    row.innerHTML = `
      <input type="text" class="form-control form-control-sm" value="${_esc(name)}" readonly />
      <input type="number" class="form-control form-control-sm ss-deduction-amt" value="${amt}" min="0" data-manual-edit="1" oninput="this.dataset.manualEdit='1';App.calcSlipNet(true)" placeholder="Deducted" />
      <button class="btn btn-sm btn-outline-danger" onclick="this.closest('.ss-ded-row').remove();App.calcSlipNet(true)"><i class="bi bi-trash"></i></button>`;
    container.appendChild(row);
    ['ss-new-ded-name','ss-new-ded-amt'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    calcSlipNet(true);
  }

  function resetSlipForm() {
    if (!confirm('Reset all salary slip fields?')) return;
    ['ss-emp-id','ss-emp-name','ss-emp-location','ss-emp-division','ss-emp-designation',
     'ss-emp-doj','ss-emp-uan','ss-emp-esic','ss-emp-pan','ss-emp-bank','ss-emp-acno','ss-emp-ifsc'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    document.getElementById('ss-total-days').value = '30';
    document.getElementById('ss-days-paid').value = '30';
    delete document.getElementById('ss-days-paid')?.dataset.userEdited;
    document.getElementById('ss-lop').value = '0';
    document.getElementById('ss-company').value = '';
    _selectedSlipMonths = ['April'];
    _renderSlipMonthChips();
    _updateDaysInMonth();
    // Reset auto-fill
    const netInput = document.getElementById('ss-net-salary-input') || document.getElementById('ss-gross-salary');
    if (netInput) netInput.value = '';
    document.getElementById('ss-city-type').value = 'metro';
    document.getElementById('ss-pf-applicable').value = 'auto';
    const esicAppEl = document.getElementById('ss-esic-applicable');
    if (esicAppEl) esicAppEl.value = 'auto';
    _userDeletedPf = false;
    _userDeletedEsic = false;
    ['ss-auto-gross','ss-auto-basic','ss-auto-hra','ss-auto-special','ss-auto-pf','ss-auto-esic','ss-auto-net'].forEach(id => {
      const el = document.getElementById(id); if (el) el.textContent = '₹ 0';
    });
    setSlipMode('auto');
    // Reset earnings to default 3 rows
    document.getElementById('ss-earnings-list').innerHTML = `
      <div class="ss-earn-row" data-type="basic"><input type="text" class="form-control form-control-sm" value="Basic" readonly /><input type="number" class="form-control form-control-sm" value="0" min="0" oninput="App.calcSlipNet()" placeholder="Actual" /><input type="number" class="form-control form-control-sm" value="0" min="0" oninput="App.calcSlipNet()" placeholder="Salary" /></div>
      <div class="ss-earn-row" data-type="hra"><input type="text" class="form-control form-control-sm" value="HRA" readonly /><input type="number" class="form-control form-control-sm" value="0" min="0" oninput="App.calcSlipNet()" placeholder="Actual" /><input type="number" class="form-control form-control-sm" value="0" min="0" oninput="App.calcSlipNet()" placeholder="Salary" /></div>
      <div class="ss-earn-row" data-type="special"><input type="text" class="form-control form-control-sm" value="Special Allowance" readonly /><input type="number" class="form-control form-control-sm" value="0" min="0" oninput="App.calcSlipNet()" placeholder="Actual" /><input type="number" class="form-control form-control-sm" value="0" min="0" oninput="App.calcSlipNet()" placeholder="Salary" /></div>`;
    document.getElementById('ss-deductions-list').innerHTML = '';
    // Reset format dropdowns
    ['ss-format', 'ss-format-summary'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = 'corporate';
    });
    calcSlipNet(true);
    _slipDraftDirty = false;
    switchSlipTab(1, { silentDraft: true });
    if (!_isRestoringDraft) _scheduleWorkspaceDraftSave({ immediate: true });
  }

  function onSlipFormatChange(val) {
    ['ss-format', 'ss-format-summary'].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.value !== val) el.value = val;
    });
  }

  function saveSlipEmployee() {
    const baseData = _collectSlipData();
    if (!baseData.company.name) { alert('Please select a company.'); switchSlipTab(1); return; }
    if (!baseData.employee.name) { alert('Please enter employee name.'); switchSlipTab(3); return; }

    const selectedMonths = getSelectedSlipMonths();
    if (!selectedMonths.length) {
      alert('Please select at least one month.');
      switchSlipTab(1);
      return;
    }

    const year = baseData.year || new Date().getFullYear();
    const lop = parseFloat(baseData.attendance.lop) || 0;

    selectedMonths.forEach(month => {
      const totalDays = _getDaysInMonth(month, year);
      const daysPaid = Math.max(0, totalDays - lop);
      const record = {
        companyId: baseData.company.id,
        companyName: baseData.company.name,
        companyAddress: baseData.company.address || '',
        companyLogo: baseData.company.logoData || null,
        companyLogoText: baseData.company.logoText || '',
        companyPhone: baseData.company.phone || '',
        companyEmail: baseData.company.email || '',
        format: baseData.format || 'corporate',
        empCode: baseData.employee.id,
        empName: baseData.employee.name,
        location: baseData.employee.location,
        division: baseData.employee.division,
        designation: baseData.employee.designation,
        doj: baseData.employee.doj,
        uan: baseData.employee.uan,
        esic: baseData.employee.esic,
        pan: baseData.employee.pan,
        bankName: baseData.employee.bankName,
        acNo: baseData.employee.acNo,
        ifsc: baseData.employee.ifsc,
        totalDays: String(totalDays),
        daysPaid: String(daysPaid),
        lop: String(lop),
        earnings: baseData.earnings,
        deductions: baseData.deductions.items,
        totalEarning: baseData.earnings.reduce((s, r) => s + (parseFloat(r.salary) || 0), 0),
        totalDeduction: baseData.deductions.total,
        netPay: baseData.earnings.reduce((s, r) => s + (parseFloat(r.salary) || 0), 0) - baseData.deductions.total,
        month,
        year,
      };
      DB.saveSlipRecord(record);
    });

    // Auto-open drawer for this customer & clear filters so it's always visible
    const custName = (baseData.employee.name || '').trim().toUpperCase();
    const custComp = (baseData.company.id || baseData.company.name || '').trim().toUpperCase();
    const custKey = `${custName}___${custComp}`;
    _openCustomerDrawers.add(custKey);
    _closedCustomerDrawers.delete(custKey);

    const filterSearchEl = document.getElementById('ss-filter-search');
    if (filterSearchEl) filterSearchEl.value = '';
    const filterCompEl = document.getElementById('ss-filter-comp');
    if (filterCompEl) filterCompEl.value = '';

    alert(`✅ Successfully saved ${selectedMonths.length} payslip record(s) for ${selectedMonths.join(', ')} under customer "${baseData.employee.name}"!`);
    switchSlipTab(7);
    renderSavedSlips();
    updateProjectStorageStats();
    if (typeof _renderSalarySlipClientsInMainView === 'function') {
      try { _renderSalarySlipClientsInMainView(); } catch (e) {}
    }

    const safeId = custKey.replace(/[^a-zA-Z0-9]/g, '_');
    setTimeout(() => {
      const custCard = document.getElementById(`cust-card-${safeId}`);
      if (custCard) {
        custCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        custCard.classList.add('border-primary', 'shadow-sm');
        setTimeout(() => custCard.classList.remove('border-primary', 'shadow-sm'), 3000);
      }
    }, 150);
  }

  function generateSalarySlip() {
    const baseData = _collectSlipData();
    if (!baseData.company.name) { alert('Please select a company.'); switchSlipTab(1); return; }
    if (!baseData.employee.name) { alert('Please enter employee name.'); switchSlipTab(3); return; }

    const selectedMonths = getSelectedSlipMonths();
    if (!selectedMonths.length) {
      alert('Please select at least one month for salary slip generation.');
      switchSlipTab(1);
      return;
    }

    const year = baseData.year || new Date().getFullYear();
    const lop = parseFloat(baseData.attendance.lop) || 0;

      const mobile = _findEmployeeMobile(baseData.employee);
      const enrichedBase = mobile ? { ...baseData, employee: { ...baseData.employee, mobile } } : baseData;
      const dataList = selectedMonths.map(month => {
      const totalDays = _getDaysInMonth(month, year);
      const daysPaid = Math.max(0, totalDays - lop);
      return {
        ...enrichedBase,
        month,
        year,
        attendance: {
          totalDays: String(totalDays),
          daysPaid: String(daysPaid),
          lop: String(lop)
        }
      };
    });

    // Save each month's payslip record in database
    dataList.forEach(data => {
      const record = {
        companyId: data.company.id,
        companyName: data.company.name,
        companyAddress: data.company.address || '',
        companyLogo: data.company.logoData || null,
        companyLogoText: data.company.logoText || '',
        companyPhone: data.company.phone || '',
        companyEmail: data.company.email || '',
        format: data.format || 'corporate',
        empCode: data.employee.id,
        empName: data.employee.name,
        location: data.employee.location,
        division: data.employee.division,
        designation: data.employee.designation,
        doj: data.employee.doj,
        uan: data.employee.uan,
        esic: data.employee.esic,
        pan: data.employee.pan,
        bankName: data.employee.bankName,
        acNo: data.employee.acNo,
        ifsc: data.employee.ifsc,
        totalDays: data.attendance.totalDays,
        daysPaid: data.attendance.daysPaid,
        lop: data.attendance.lop,
        earnings: data.earnings,
        deductions: data.deductions.items,
        totalEarning: data.earnings.reduce((s, r) => s + (parseFloat(r.salary) || 0), 0),
        totalDeduction: data.deductions.total,
        netPay: data.earnings.reduce((s, r) => s + (parseFloat(r.salary) || 0), 0) - data.deductions.total,
        month: data.month,
        year: data.year,
      };
      DB.saveSlipRecord(record);
    });

    const selectedFormat = baseData.format || 'corporate';
    const html = SalarySlipEngine.generateMulti(dataList, selectedFormat);

    const isMulti = dataList.length > 1;
    const title = isMulti
      ? `${baseData.company.name}_Payslips_${selectedMonths[0]}_to_${selectedMonths[selectedMonths.length - 1]}_${year}`
      : `${baseData.company.name}_${selectedMonths[0]}_${year}_Slip`;

    const win = window.open('', '_blank', 'width=920,height=750');
    if (win) {
      win.document.title = title;
      win.document.write(html);
      win.document.close();
    } else {
      alert('Please allow popups to print the salary slip.');
    }

    // Auto-open drawer for this customer & clear filters so it's immediately visible
    const custName = (baseData.employee.name || '').trim().toUpperCase();
    const custComp = (baseData.company.id || baseData.company.name || '').trim().toUpperCase();
    const custKey = `${custName}___${custComp}`;
    _openCustomerDrawers.add(custKey);
    _closedCustomerDrawers.delete(custKey);

    const filterSearchEl = document.getElementById('ss-filter-search');
    if (filterSearchEl) filterSearchEl.value = '';
    const filterCompEl = document.getElementById('ss-filter-comp');
    if (filterCompEl) filterCompEl.value = '';

    // Switch to Tab 7 (Customer Database & Slips)
    switchSlipTab(7);
    renderSavedSlips();
    updateProjectStorageStats();
    if (typeof _renderSalarySlipClientsInMainView === 'function') {
      try { _renderSalarySlipClientsInMainView(); } catch (e) {}
    }

    const safeId = custKey.replace(/[^a-zA-Z0-9]/g, '_');
    setTimeout(() => {
      const custCard = document.getElementById(`cust-card-${safeId}`);
      if (custCard) {
        custCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        custCard.classList.add('border-primary', 'shadow-sm');
        setTimeout(() => custCard.classList.remove('border-primary', 'shadow-sm'), 3000);
      }
    }, 150);

    showCloudToast({
      title: '✅ Salary Slip Generated & Saved',
      message: `Saved ${dataList.length} payslip(s) for customer <strong>${_esc(baseData.employee.name)}</strong> under Customer Database.`,
      type: 'success',
      delay: 5000
    });
  }

  // ── Bank Statement Page ──────────────────────────────────────
  const STMT_MIN_BALANCE = 25000;

  let _statementBankLogoData = null;
  let _salaryStatementBankLogoData = null;

  function uploadStatementBankLogo(input, type = 'business') {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) { alert('Image must be under 500KB.'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = function(e) {
      if (type === 'salary') {
        _salaryStatementBankLogoData = e.target.result;
        const preview = document.getElementById('bss-logo-preview');
        if (preview) {
          preview.innerHTML = `<img src="${_salaryStatementBankLogoData}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
          preview.style.background = 'transparent';
        }
      } else {
        _statementBankLogoData = e.target.result;
        const preview = document.getElementById('bs-logo-preview');
        if (preview) {
          preview.innerHTML = `<img src="${_statementBankLogoData}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
          preview.style.background = 'transparent';
        }
      }
    };
    reader.readAsDataURL(file);
  }

  function _updateStatementBankLogoPreview(bank) {
    const preview = document.getElementById('bs-logo-preview');
    if (!preview) return;
    if (_statementBankLogoData) {
      preview.innerHTML = `<img src="${_statementBankLogoData}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
      preview.style.background = '#fff';
      preview.style.border = '1px solid #e2e8f0';
      return;
    }
    const resolvedLogo = bank ? _resolveBankLogo(bank.name, bank.logoData) : null;
    if (resolvedLogo) {
      _statementBankLogoData = resolvedLogo;
      preview.innerHTML = `<img src="${resolvedLogo}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
      preview.style.background = '#fff';
      preview.style.border = '1px solid #e2e8f0';
    } else if (bank && bank.name) {
      _statementBankLogoData = null;
      const initial = (bank.name || 'B').trim().toUpperCase().slice(0, 2) || 'B';
      preview.style.background = '#1a3c6e';
      preview.style.color = '#fff';
      preview.style.border = '1px solid #e2e8f0';
      preview.innerHTML = `<span style="font-weight:800;font-size:14px;color:#fff;">${initial}</span>`;
    } else {
      _statementBankLogoData = null;
      preview.innerHTML = `<span>B</span>`;
      preview.style.background = '';
      preview.style.color = '';
      preview.style.border = '';
    }
  }

  function _updateSalaryStatementBankLogoPreview(bank) {
    const preview = document.getElementById('bss-logo-preview');
    if (!preview) return;
    if (_salaryStatementBankLogoData) {
      preview.innerHTML = `<img src="${_salaryStatementBankLogoData}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
      preview.style.background = '#fff';
      preview.style.border = '1px solid #e2e8f0';
      return;
    }
    const resolvedLogo = bank ? _resolveBankLogo(bank.name, bank.logoData) : null;
    if (resolvedLogo) {
      _salaryStatementBankLogoData = resolvedLogo;
      preview.innerHTML = `<img src="${resolvedLogo}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
      preview.style.background = '#fff';
      preview.style.border = '1px solid #e2e8f0';
    } else if (bank && bank.name) {
      _salaryStatementBankLogoData = null;
      const initial = (bank.name || 'B').trim().toUpperCase().slice(0, 2) || 'B';
      preview.style.background = '#1a3c6e';
      preview.style.color = '#fff';
      preview.style.border = '1px solid #e2e8f0';
      preview.innerHTML = `<span style="font-weight:800;font-size:14px;color:#fff;">${initial}</span>`;
    } else {
      _salaryStatementBankLogoData = null;
      preview.innerHTML = `<span>B</span>`;
      preview.style.background = '';
      preview.style.color = '';
      preview.style.border = '';
    }
  }

  // ── Bank Statement Persona Switcher ──────────────────────────
  let _currentStatementPersona = 'business';

  function setBankStatementPersona(persona, opts = {}) {
    _currentStatementPersona = persona;
    const bizBtn = document.getElementById('bs-persona-business');
    const salBtn = document.getElementById('bs-persona-salary');
    const bizPanel = document.getElementById('bs-panel-business');
    const salPanel = document.getElementById('bs-panel-salary');

    if (persona === 'business') {
      bizBtn?.classList.add('active');
      salBtn?.classList.remove('active');
      bizPanel?.classList.add('active');
      salPanel?.classList.remove('active');
      if (!opts.preserveDraft) {
        _initBankStatementPage();
      } else {
        renderSavedStatements();
        recalcStatement();
      }
    } else {
      bizBtn?.classList.remove('active');
      salBtn?.classList.add('active');
      bizPanel?.classList.remove('active');
      salPanel?.classList.add('active');
      if (!opts.preserveDraft) {
        _initSalaryBankStatementPage();
      } else {
        renderSavedSalaryStatements();
        recalcSalaryStatement();
      }
    }
    if (!opts.silentDraft && !_isRestoringDraft) {
      _scheduleWorkspaceDraftSave();
    }
  }

  // ── Bank Quick Presets & Demo Populator ─────────────────────
  const _bankPresets = {
    icici: {
      name: 'ICICI BANK',
      style: 'icici',
      ifsc: 'ICIC0000914',
      branch: 'BASIRHAT',
      branchCode: '0914',
      micr: '743211009',
      actypeBiz: 'CAA',
      actypeSal: 'SALARY',
      branchAddress: 'ICICI BANK LTD., BASIRHAT BRANCH, BHAWANIPUR, PO.-BASIRHAT COLLEGE, DIST.- 24 PARGANAS (NORTH).743 412, WEST BENGAL'
    },
    axis: {
      name: 'AXIS BANK',
      style: 'axis',
      ifsc: 'UTIB0000060',
      branch: 'FORT, MUMBAI',
      branchCode: '0060',
      micr: '400211002',
      actypeBiz: 'CAA',
      actypeSal: 'SALARY',
      branchAddress: 'AXIS BANK LTD, FORT BRANCH, GROUND FLOOR, SIR P M ROAD, FORT, MUMBAI - 400001, MAHARASHTRA'
    },
    sbi: {
      name: 'STATE BANK OF INDIA',
      style: 'standard',
      ifsc: 'SBIN0000001',
      branch: 'MUMBAI MAIN BRANCH',
      branchCode: '0001',
      micr: '400002010',
      actypeBiz: 'CA',
      actypeSal: 'SALARY',
      branchAddress: 'STATE BANK OF INDIA, MUMBAI MAIN BRANCH, SAMCHAR MARG, FORT, MUMBAI - 400023'
    },
    hdfc: {
      name: 'HDFC BANK',
      style: 'standard',
      ifsc: 'HDFC0000060',
      branch: 'FORT BRANCH',
      branchCode: '0060',
      micr: '400240015',
      actypeBiz: 'CAA',
      actypeSal: 'SALARY',
      branchAddress: 'HDFC BANK LTD, MANECKJI WADIA BUILDING, NANIK MOTWANI MARG, FORT, MUMBAI - 400001'
    },
    pnb: {
      name: 'PUNJAB NATIONAL BANK',
      style: 'standard',
      ifsc: 'PUNB0000100',
      branch: 'CONNAUGHT PLACE',
      branchCode: '0100',
      micr: '110024001',
      actypeBiz: 'CA',
      actypeSal: 'SALARY',
      branchAddress: 'PUNJAB NATIONAL BANK, 7 BHIKAJI CAMA PLACE, NEW DELHI - 110066'
    },
    kotak: {
      name: 'KOTAK MAHINDRA BANK',
      style: 'standard',
      ifsc: 'KKBK0000958',
      branch: 'NARIMAN POINT',
      branchCode: '0958',
      micr: '400485012',
      actypeBiz: 'CA',
      actypeSal: 'SALARY',
      branchAddress: 'KOTAK MAHINDRA BANK, BAKHTAWAR, 229 NARIMAN POINT, MUMBAI - 400021'
    }
  };

  function applyBankPreset(presetKey, persona) {
    const targetPersona = persona || _currentStatementPersona || 'business';
    const preset = _bankPresets[presetKey];
    if (!preset) return;

    const isBiz = targetPersona === 'business';
    const pfx = isBiz ? 'bs' : 'bss';

    const styleEl = document.getElementById(`${pfx}-style`);
    if (styleEl) styleEl.value = preset.style;

    const bankEl = document.getElementById(`${pfx}-bank`);
    if (bankEl) {
      bankEl.value = preset.name;
      previewBankLogo(preset.name, isBiz ? 'bs-logo-preview' : 'bss-logo-preview');
    }

    const ifscEl = document.getElementById(`${pfx}-ifsc`);
    if (ifscEl) ifscEl.value = preset.ifsc;

    const branchEl = document.getElementById(`${pfx}-branch`);
    if (branchEl) branchEl.value = preset.branch;
    const branchCodeEl = document.getElementById(`${pfx}-branchcode`);
    if (branchCodeEl) branchCodeEl.value = preset.branchCode;

    const micrEl = document.getElementById(`${pfx}-micr`);
    if (micrEl) micrEl.value = preset.micr;

    const acTypeEl = document.getElementById(`${pfx}-actype`);
    if (acTypeEl) acTypeEl.value = isBiz ? preset.actypeBiz : preset.actypeSal;

    const branchAddrEl = document.getElementById(`${pfx}-branchaddress`);
    if (branchAddrEl && preset.branchAddress) branchAddrEl.value = preset.branchAddress;

    const containerId = isBiz ? 'bs-preset-chips-business' : 'bs-preset-chips-salary';
    const container = document.getElementById(containerId);
    if (container) {
      container.querySelectorAll('.bank-preset-chip').forEach(chip => {
        const onclickAttr = chip.getAttribute('onclick') || '';
        if (onclickAttr.includes(`'${presetKey}'`)) {
          chip.classList.add('active');
        } else {
          chip.classList.remove('active');
        }
      });
    }

    showCloudToast(`Applied ${preset.name} preset (${preset.style.toUpperCase()})`, 'info');
    if (!_isRestoringDraft) { _stmtDraftDirty = true; _scheduleWorkspaceDraftSave(); }
  }

  function fillStatementDemoData(persona) {
    const targetPersona = persona || _currentStatementPersona || 'business';
    const isBiz = targetPersona === 'business';

    if (isBiz) {
      const hEl = document.getElementById('bs-holder'); if (hEl) hEl.value = 'MUKUL RAHAMAN';
      const acEl = document.getElementById('bs-acno'); if (acEl) acEl.value = '091405003332';
      const cEl = document.getElementById('bs-custid'); if (cEl) cEl.value = '573886835';
      const emEl = document.getElementById('bs-email'); if (emEl) emEl.value = 'MUKUL.INFOTECH@GMAIL.COM';
      const mEl = document.getElementById('bs-mobile'); if (mEl) mEl.value = '9830051642';
      const pEl = document.getElementById('bs-pan'); if (pEl) pEl.value = 'CYMPR5097Q';
      const nEl = document.getElementById('bs-nominee'); if (nEl) nEl.value = 'NAFICHA RAHAMAN';
      const aEl = document.getElementById('bs-holderaddress'); if (aEl) aEl.value = 'CHOWRASHI, DEGANGA, CHAURASHI, NORTH 24 PARGANAS, 743424, WEST BENGAL, INDIA';
      const obEl = document.getElementById('bs-opening'); if (obEl) obEl.value = '85420.00';

      const container = document.getElementById('stmt-tx-list');
      if (container) container.innerHTML = '';
      autoGenStatementTxs();
      recalcStatement();
    } else {
      const hEl = document.getElementById('bss-holder'); if (hEl) hEl.value = 'MUKUL RAHAMAN';
      const acEl = document.getElementById('bss-acno'); if (acEl) acEl.value = '091405003332';
      const cEl = document.getElementById('bss-custid'); if (cEl) cEl.value = '573886835';
      const emEl = document.getElementById('bss-email'); if (emEl) emEl.value = 'MUKUL.SALARY@GMAIL.COM';
      const mEl = document.getElementById('bss-mobile'); if (mEl) mEl.value = '9830051642';
      const pEl = document.getElementById('bss-pan'); if (pEl) pEl.value = 'CYMPR5097Q';
      const nEl = document.getElementById('bss-nominee'); if (nEl) nEl.value = 'NAFICHA RAHAMAN';
      const aEl = document.getElementById('bss-holderaddress'); if (aEl) aEl.value = 'FLAT 4B, GREENWOOD APARTMENTS, KOLKATA 700028, WEST BENGAL';
      const obEl = document.getElementById('bss-opening'); if (obEl) obEl.value = '42150.00';

      const container = document.getElementById('stmt-salary-tx-list');
      if (container) container.innerHTML = '';
      autoGenSalaryStatementTxs();
      recalcSalaryStatement();
    }

    showCloudToast('Populated authentic demo data for testing!', 'success');
  }

  // ── 1. Business Person Statement Page Logic ──────────────────
  function _initBankStatementPage() {
    _populateBankStatementDropdown();
    _populateStatementDates();
    renderSavedStatements();
    _renderStatementTx();

    const bankSel = document.getElementById('bs-bank');
    if (bankSel && !bankSel.dataset.bound) {
      bankSel.dataset.bound = '1';
      const handleBankSelect = () => {
        const banks = _getBankConfigObjects();
        const bVal = (bankSel.value || '').trim();
        const bank = _matchBank(bVal, banks);
        _statementBankLogoData = null;
        const uploadEl = document.getElementById('bs-logo-upload'); if (uploadEl) uploadEl.value = '';
        if (bank) {
          _updateStatementBankLogoPreview(bank);
          const branchEl = document.getElementById('bs-branch');
          if (branchEl && bank.branch) {
            branchEl.value = (bank.branch || (bank.address ? bank.address.split(',')[0].trim() : '') || 'MAIN BRANCH').toUpperCase();
          }
          const branchAddrEl = document.getElementById('bs-branchaddress');
          if (branchAddrEl && bank.address) {
            branchAddrEl.value = bank.address ? bank.address.toUpperCase() : '';
          }
          const ifscEl = document.getElementById('bs-ifsc');
          if (ifscEl && bank.ifsc) {
            ifscEl.value = bank.ifsc.toUpperCase();
            const codeEl = document.getElementById('bs-branchcode');
            if (codeEl) codeEl.value = bank.ifsc.slice(-4);
          }
        } else if (bVal) {
          previewBankLogo(bVal, 'bs-logo-preview');
        } else {
          _updateStatementBankLogoPreview(null);
        }

        if (bVal.toUpperCase().includes('ICICI')) {
          const ifscEl = document.getElementById('bs-ifsc');
          if (ifscEl && !ifscEl.value) ifscEl.value = 'ICIC0000914';
          const codeEl = document.getElementById('bs-branchcode');
          if (codeEl && !codeEl.value) codeEl.value = '0914';
          const styleEl = document.getElementById('bs-style');
          if (styleEl && !styleEl.value) styleEl.value = 'icici';
        } else if (bVal.toUpperCase().includes('AXIS')) {
          const ifscEl = document.getElementById('bs-ifsc');
          if (ifscEl && (!ifscEl.value || ifscEl.value.startsWith('ICIC'))) ifscEl.value = 'UTIB0005971';
          const codeEl = document.getElementById('bs-branchcode');
          if (codeEl && (!codeEl.value || codeEl.value === '0914')) codeEl.value = '5971';
          const branchEl = document.getElementById('bs-branch');
          if (branchEl && (!branchEl.value || branchEl.value === 'BASIRHAT')) branchEl.value = 'BERACHAMPA';
          const branchAddrEl = document.getElementById('bs-branchaddress');
          if (branchAddrEl && (!branchAddrEl.value || branchAddrEl.value.includes('ICICI'))) {
            branchAddrEl.value = 'AXIS BANK LTD, , GR FL JL NO 68 DAG NO 1415, KHATIAN NO 3871, BERACHAMPA, 743424, BERACHAMPA, WEST BENGAL, INDIA';
          }
        }
      };

      bankSel.addEventListener('change', handleBankSelect);
      bankSel.addEventListener('input', handleBankSelect);
    }

    const fromEl = document.getElementById('bs-from');
    if (fromEl && !fromEl.dataset.bound) {
      fromEl.dataset.bound = '1';
      fromEl.addEventListener('change', _renderStatementTx);
    }
    const toEl = document.getElementById('bs-to');
    if (toEl && !toEl.dataset.bound) {
      toEl.dataset.bound = '1';
      toEl.addEventListener('change', _renderStatementTx);
    }
    const densityEl = document.getElementById('bs-density');
    if (densityEl && !densityEl.dataset.bound) {
      densityEl.dataset.bound = '1';
      densityEl.addEventListener('change', autoGenStatementTxs);
    }
    const openEl = document.getElementById('bs-opening');
    if (openEl && !openEl.dataset.bound) {
      openEl.dataset.bound = '1';
      openEl.addEventListener('input', recalcStatement);
    }
    const minEl = document.getElementById('bs-min-balance');
    if (minEl && !minEl.dataset.bound) {
      minEl.dataset.bound = '1';
      minEl.addEventListener('input', recalcStatement);
    }
    const stmtIfscEl = document.getElementById('bs-ifsc');
    if (stmtIfscEl && !stmtIfscEl.dataset.bound) {
      stmtIfscEl.dataset.bound = '1';
      stmtIfscEl.addEventListener('input', () => onStatementIFSCInput(stmtIfscEl.value));
      stmtIfscEl.addEventListener('change', () => onStatementIFSCInput(stmtIfscEl.value));
      stmtIfscEl.addEventListener('paste', () => setTimeout(() => onStatementIFSCInput(stmtIfscEl.value), 10));
    }
  }

  function _populateBankStatementDropdown() {
    const sel = document.getElementById('bs-bank');
    const dl = document.getElementById('bs-bank-list');
    const banks = _getBankConfigObjects();

    if (dl) {
      dl.innerHTML = banks.map(b => `<option value="${_esc(b.name)}">${_esc(b.name)}</option>`).join('');
    }

    if (!sel) return;

    if (sel.tagName === 'SELECT') {
      sel.innerHTML = '<option value="">— Select Bank —</option>' +
        banks.map(b => `<option value="${_esc(b.name)}">${_esc(b.name)}</option>`).join('');

      if (!sel.value) {
        const icici = _matchBank('ICICI', banks);
        if (icici) {
          sel.value = icici.name;
          _updateStatementBankLogoPreview(icici);
        } else if (banks.length > 0) {
          sel.value = banks[0].name;
          _updateStatementBankLogoPreview(banks[0]);
        }
      } else {
        const currentBank = _matchBank(sel.value, banks) || { name: sel.value };
        _updateStatementBankLogoPreview(currentBank);
      }
    } else {
      if (!sel.value) {
        const icici = _matchBank('ICICI', banks);
        if (icici) {
          sel.value = icici.name;
          _updateStatementBankLogoPreview(icici);
        } else if (banks.length > 0) {
          sel.value = banks[0].name;
          _updateStatementBankLogoPreview(banks[0]);
        }
      } else {
        const currentBank = _matchBank(sel.value, banks) || { name: sel.value };
        _updateStatementBankLogoPreview(currentBank);
      }
    }
  }

  function _populateStatementDates() {
    const fromEl = document.getElementById('bs-from');
    const toEl = document.getElementById('bs-to');
    if (!fromEl || !toEl) return;
    if (!fromEl.value || !toEl.value) {
      const today = new Date();
      const to = today.toISOString().slice(0, 10);
      const from = new Date(today.getFullYear(), today.getMonth() - 2, 1).toISOString().slice(0, 10);
      fromEl.value = from;
      toEl.value = to;
    }
  }

  function _statementDates() {
    const from = document.getElementById('bs-from')?.value || '';
    const to = document.getElementById('bs-to')?.value || '';
    return { from, to };
  }

  function autoGenStatementTxs() {
    const { from, to } = _statementDates();
    if (!from || !to) return;
    const density = parseInt(document.getElementById('bs-density')?.value, 10) || 30;
    const opening = parseFloat(document.getElementById('bs-opening')?.value) || 30211;
    const minBalance = parseFloat(document.getElementById('bs-min-balance')?.value) || STMT_MIN_BALANCE;
    const txs = BankStatementEngine.generateHighDensityTransactions(from, to, density, opening, minBalance);
    const container = document.getElementById('stmt-tx-list');
    if (!container) return;
    container.innerHTML = '';
    txs.forEach(t => _appendTxnRow(t));
    recalcStatement();
  }

  function addStatementTxnRow() {
    const { from } = _statementDates();
    const tranSeq = Math.floor(10000000 + Math.random() * 80000000);
    _appendTxnRow({
      tranId: `S${tranSeq}`,
      txnDate: from || new Date().toISOString().slice(0, 10),
      valueDate: from || new Date().toISOString().slice(0, 10),
      description: 'UPI/Payment/Transfer',
      debit: '',
      credit: ''
    });
    recalcStatement();
  }

  function clearStatementTxns() {
    const container = document.getElementById('stmt-tx-list');
    if (container) container.innerHTML = '';
    recalcStatement();
  }

  function _appendTxnRow(tx) {
    const container = document.getElementById('stmt-tx-list');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'stmt-tx-row';
    row.dataset.postedDate = tx.postedDate || '';
    row.dataset.valueDate = tx.valueDate || tx.txnDate || '';
    row.innerHTML = `
      <input type="text" class="form-control form-control-sm stmt-tx-tranid" value="${_esc(tx.tranId || '')}" placeholder="Tran ID" title="Transaction ID" oninput="App.recalcStatement()" />
      <input type="date" class="form-control form-control-sm stmt-tx-date" value="${_esc(tx.txnDate || '')}" title="Transaction Date" oninput="App.recalcStatement()" />
      <input type="text" class="form-control form-control-sm stmt-tx-desc" value="${_esc(tx.description || '')}" placeholder="Description / Remark Narration" title="${_esc(tx.description || '')}" oninput="App.recalcStatement()" />
      <input type="number" step="0.01" class="form-control form-control-sm stmt-tx-dr" value="${_esc(tx.debit || '')}" min="0" placeholder="Dr" oninput="App.recalcStatement()" />
      <input type="number" step="0.01" class="form-control form-control-sm stmt-tx-cr" value="${_esc(tx.credit || '')}" min="0" placeholder="Cr" oninput="App.recalcStatement()" />
      <div class="stmt-tx-bal">&nbsp;</div>
      <button class="btn btn-sm btn-outline-danger" title="Remove" onclick="this.closest('.stmt-tx-row').remove();App.recalcStatement()"><i class="bi bi-trash"></i></button>
    `;
    container.appendChild(row);
  }

  function _renderStatementTx() {
    const container = document.getElementById('stmt-tx-list');
    if (!container) return;
    if (container.children.length === 0) autoGenStatementTxs();
    recalcStatement();
  }

  function recalcStatement() {
    const minBalance = parseFloat(document.getElementById('bs-min-balance')?.value) > 0
      ? parseFloat(document.getElementById('bs-min-balance')?.value)
      : STMT_MIN_BALANCE;
    const opening = parseFloat(document.getElementById('bs-opening')?.value) || 0;
    const rows = document.querySelectorAll('#stmt-tx-list .stmt-tx-row');
    let balance = opening;
    let totalDr = 0;
    let totalCr = 0;
    let breachCount = 0;

    const countEl = document.getElementById('stmt-tx-count');
    if (countEl) countEl.textContent = rows.length;

    rows.forEach(row => {
      const dr = parseFloat(row.querySelector('.stmt-tx-dr')?.value) || 0;
      const cr = parseFloat(row.querySelector('.stmt-tx-cr')?.value) || 0;
      balance = balance - dr + cr;
      totalDr += dr;
      totalCr += cr;
      const balEl = row.querySelector('.stmt-tx-bal');
      if (balEl) {
        balEl.textContent = '₹ ' + (balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
        row.classList.toggle('stmt-low-row', balance < minBalance);
        if (balance < minBalance) breachCount++;
      }
    });

    const closing = balance;
    _setText('stmt-open-total', '₹ ' + opening.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-dr-total', '₹ ' + totalDr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-cr-total', '₹ ' + totalCr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-close-total', '₹ ' + closing.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-min-note', breachCount > 0
      ? `Notice: ${breachCount} transaction(s) dropped below the minimum balance of ₹ ${minBalance.toLocaleString('en-IN')}.`
      : `Minimum balance of ₹ ${minBalance.toLocaleString('en-IN')} maintained throughout the period.`);
    const noteEl = document.getElementById('stmt-min-note');
    if (noteEl) noteEl.classList.toggle('warn', breachCount > 0);
    if (!_isRestoringDraft && _stmtDraftDirty) _scheduleWorkspaceDraftSave();
  }

  function _setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function _collectStatementData() {
    const U = s => (s ? String(s).trim().toUpperCase() : '');
    const bankName = U(document.getElementById('bs-bank')?.value);
    const banks = _getBankConfigObjects();
    const bank = _matchBank(bankName, banks) || { name: bankName };
    const savedLogo = bank.logoData || _resolveBankLogo(bank.name || bankName, null);
    const effectiveLogo = _statementBankLogoData || savedLogo || null;
    const rows = document.querySelectorAll('#stmt-tx-list .stmt-tx-row');
    const transactions = [];
    rows.forEach(row => {
      transactions.push({
        tranId: U(row.querySelector('.stmt-tx-tranid')?.value),
        txnDate: row.querySelector('.stmt-tx-date')?.value || '',
        valueDate: row.dataset.valueDate || row.querySelector('.stmt-tx-date')?.value || '',
        postedDate: row.dataset.postedDate || '',
        description: U(row.querySelector('.stmt-tx-desc')?.value),
        debit: row.querySelector('.stmt-tx-dr')?.value || '',
        credit: row.querySelector('.stmt-tx-cr')?.value || '',
      });
    });
    return {
      persona: 'business',
      style: document.getElementById('bs-style')?.value || 'icici',
      bank: {
        name: U(bank.name) || bankName,
        logoData: effectiveLogo,
        logoText: bank.logoText || (bankName ? bankName.slice(0, 2) : ''),
        address: U(document.getElementById('bs-branchaddress')?.value || bank.address)
      },
      account: {
        holder: U(document.getElementById('bs-holder')?.value),
        accountNo: U(document.getElementById('bs-acno')?.value),
        accountType: U(document.getElementById('bs-actype')?.value) || 'CAA',
        custId: U(document.getElementById('bs-custid')?.value),
        ifsc: U(document.getElementById('bs-ifsc')?.value),
        branch: U(document.getElementById('bs-branch')?.value),
        branchCode: U(document.getElementById('bs-branchcode')?.value),
        address: U(document.getElementById('bs-holderaddress')?.value),
        branchAddress: U(document.getElementById('bs-branchaddress')?.value),
        openingBalance: parseFloat(document.getElementById('bs-opening')?.value) || 0,
        email: document.getElementById('bs-email')?.value?.trim() || '',
        pan: U(document.getElementById('bs-pan')?.value),
        mobile: document.getElementById('bs-mobile')?.value || '',
        nomineeName: U(document.getElementById('bs-nominee')?.value),
        micr: document.getElementById('bs-micr')?.value || '',
      },
      fromDate: document.getElementById('bs-from')?.value || '',
      toDate: document.getElementById('bs-to')?.value || '',
      minBalance: parseFloat(document.getElementById('bs-min-balance')?.value) > 0
        ? parseFloat(document.getElementById('bs-min-balance')?.value)
        : STMT_MIN_BALANCE,
      transactions,
    };
  }

  let _editingStatementId = null;

  function editStatementRecord(id) {
    const r = DB.getStatementRecords().find(rec => rec.id === id);
    if (!r) return;

    _editingStatementId = r.id;
    setBankStatementPersona('business');

    const bankEl = document.getElementById('bs-bank');
    if (bankEl) bankEl.value = r.bankName || '';

    _statementBankLogoData = r.bankLogo || null;
    const preview = document.getElementById('bs-logo-preview');
    if (preview) {
      if (r.bankLogo) {
        preview.innerHTML = `<img src="${r.bankLogo}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
        preview.style.background = 'transparent';
      } else {
        previewBankLogo(r.bankName || 'B', 'bs-logo-preview');
      }
    }

    const styleEl = document.getElementById('bs-style');
    if (styleEl) styleEl.value = r.style || 'icici';

    const acTypeEl = document.getElementById('bs-actype');
    if (acTypeEl) acTypeEl.value = r.accountType || 'CAA';

    const holderEl = document.getElementById('bs-holder');
    if (holderEl) holderEl.value = r.holder || '';

    const acnoEl = document.getElementById('bs-acno');
    if (acnoEl) acnoEl.value = r.accountNo || '';

    const custEl = document.getElementById('bs-custid');
    if (custEl) custEl.value = r.custId || '';

    const ifscEl = document.getElementById('bs-ifsc');
    if (ifscEl) ifscEl.value = r.ifsc || '';

    const branchEl = document.getElementById('bs-branch');
    if (branchEl) branchEl.value = r.branch || '';

    const branchCodeEl = document.getElementById('bs-branchcode');
    if (branchCodeEl) branchCodeEl.value = r.branchCode || '';

    const hAddrEl = document.getElementById('bs-holderaddress');
    if (hAddrEl) hAddrEl.value = r.holderAddress || '';

    const bAddrEl = document.getElementById('bs-branchaddress');
    if (bAddrEl) bAddrEl.value = r.branchAddress || '';

    const emailEl = document.getElementById('bs-email');
    if (emailEl) emailEl.value = r.email || '';
    const panEl = document.getElementById('bs-pan');
    if (panEl) panEl.value = r.pan || '';
    const mobileEl = document.getElementById('bs-mobile');
    if (mobileEl) mobileEl.value = r.mobile || '';
    const nomEl = document.getElementById('bs-nominee');
    if (nomEl) nomEl.value = r.nomineeName || '';
    const micrEl = document.getElementById('bs-micr');
    if (micrEl) micrEl.value = r.micr || '';

    const fromEl = document.getElementById('bs-from');
    if (fromEl) fromEl.value = r.fromDate || '';

    const toEl = document.getElementById('bs-to');
    if (toEl) toEl.value = r.toDate || '';

    const openEl = document.getElementById('bs-opening');
    if (openEl) openEl.value = r.openingBalance !== undefined ? r.openingBalance : 30211;

    const minEl = document.getElementById('bs-min-balance');
    if (minEl) minEl.value = r.minBalance || STMT_MIN_BALANCE;

    const container = document.getElementById('stmt-tx-list');
    if (container) {
      container.innerHTML = '';
      const txs = r.transactions || [];
      if (txs.length > 0) {
        txs.forEach(t => _appendTxnRow(t));
      } else {
        autoGenStatementTxs();
      }
    }

    recalcStatement();
    document.getElementById('bs-panel-business')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function generateBankStatement() {
    if (_currentStatementPersona === 'salary') {
      return generateSalaryBankStatement();
    }

    const data = _collectStatementData();
    if (!data.bank.name) { alert('Please select a bank.'); return; }
    if (!data.account.holder) { alert('Please enter account holder name.'); return; }
    if (!data.fromDate || !data.toDate) { alert('Please select a date range.'); return; }
    if (data.fromDate > data.toDate) { alert('From date must be before To date.'); return; }
    if (!data.account.accountNo) { alert('Please enter account number.'); return; }

    const html = BankStatementEngine.generate(data);

    // Save record
    const record = {
      ...( _editingStatementId ? { id: _editingStatementId } : {} ),
      persona: 'business',
      style: data.style,
      bankName: data.bank.name,
      bankLogo: data.bank.logoData || null,
      bankLogoText: data.bank.logoText || '',
      bankAddress: data.bank.address || '',
      holder: data.account.holder,
      accountNo: data.account.accountNo,
      accountType: data.account.accountType,
      custId: data.account.custId,
      branchCode: data.account.branchCode,
      holderAddress: data.account.address,
      branchAddress: data.account.branchAddress,
      ifsc: data.account.ifsc,
      branch: data.account.branch,
      openingBalance: data.account.openingBalance,
      email: data.account.email || '',
      pan: data.account.pan || '',
      mobile: data.account.mobile || '',
      nomineeName: data.account.nomineeName || '',
      micr: data.account.micr || '',
      fromDate: data.fromDate,
      toDate: data.toDate,
      minBalance: data.minBalance,
      transactions: data.transactions,
    };
    DB.saveStatementRecord(record);

    const title = `${data.bank.name}_Statement`;
    const win = window.open('', '_blank', 'width=950,height=800');
    if (win) {
      win.document.title = title;
      win.document.write(html);
      win.document.close();
    } else {
      alert('Please allow popups to print the bank statement.');
    }

    renderSavedStatements();
  }

  function resetBankStatementForm() {
    if (_currentStatementPersona === 'salary') {
      return resetSalaryStatementForm();
    }

    _editingStatementId = null;

    ['bs-bank','bs-holder','bs-acno','bs-ifsc','bs-branch','bs-branchcode','bs-custid','bs-holderaddress','bs-branchaddress','bs-from','bs-to','bs-email','bs-mobile','bs-pan','bs-nominee','bs-micr'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    _statementBankLogoData = null;
    const logoUploadEl = document.getElementById('bs-logo-upload'); if (logoUploadEl) logoUploadEl.value = '';
    _updateStatementBankLogoPreview(null);
    const holderEl = document.getElementById('bs-holder'); if (holderEl) holderEl.value = 'MUKUL RAHAMAN';
    const acnoEl = document.getElementById('bs-acno'); if (acnoEl) acnoEl.value = '091405003332';
    const custEl = document.getElementById('bs-custid'); if (custEl) custEl.value = '573886835';
    const ifscEl = document.getElementById('bs-ifsc'); if (ifscEl) ifscEl.value = 'ICIC0000914';
    const brEl = document.getElementById('bs-branch'); if (brEl) brEl.value = 'BASIRHAT';
    const brCodeEl = document.getElementById('bs-branchcode'); if (brCodeEl) brCodeEl.value = '0914';
    const hAddrEl = document.getElementById('bs-holderaddress'); if (hAddrEl) hAddrEl.value = 'CHOWRASHI, DEGANGA, CHAURASHI, NORTH 24 PARGANAS, 743424, WEST BENGAL, INDIA';
    const bAddrEl = document.getElementById('bs-branchaddress'); if (bAddrEl) bAddrEl.value = 'ICICI BANK LTD., BASIRHAT BRANCH, BHAWANIPUR, PO.-BASIRHAT COLLEGE, DIST.- 24 PARGANAS (NORTH).743 412, NORTH 24 PARGANAS, WEST BENGAL, INDIA';
    const emailEl = document.getElementById('bs-email'); if (emailEl) emailEl.value = 'MUXXXXN1@GMAIL.COM';
    const mobileEl = document.getElementById('bs-mobile'); if (mobileEl) mobileEl.value = 'XXXXXX5164';
    const panEl = document.getElementById('bs-pan'); if (panEl) panEl.value = 'CYMPR5097Q';
    const nomEl = document.getElementById('bs-nominee'); if (nomEl) nomEl.value = 'NAFICHA RAHAN';
    const micrEl = document.getElementById('bs-micr'); if (micrEl) micrEl.value = '743211009';
    const openingEl = document.getElementById('bs-opening'); if (openingEl) openingEl.value = '30211';
    const minEl = document.getElementById('bs-min-balance'); if (minEl) minEl.value = String(STMT_MIN_BALANCE);
    const container = document.getElementById('stmt-tx-list');
    if (container) container.innerHTML = '';
    _populateBankStatementDropdown();
    _populateStatementDates();
    _renderStatementTx();
    _stmtDraftDirty = false;
    if (!_isRestoringDraft) _scheduleWorkspaceDraftSave({ immediate: true });
  }

  function renderSavedStatements() {
    const container = document.getElementById('stmt-saved-list');
    if (!container) return;
    const records = DB.getStatementRecords().filter(r => !r.persona || r.persona === 'business');
    if (!records.length) {
      container.innerHTML = '<div class="text-center text-muted py-4" style="font-size:12px">No saved business statements yet.</div>';
      return;
    }
    container.innerHTML = records.map(r => {
      const initials = (r.holder || 'A').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      const date = r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
      return `
      <div class="ss-saved-card">
        <div class="ss-saved-avatar business">${initials}</div>
        <div class="ss-saved-info">
          <div class="ss-saved-title-row">
            <span class="ss-saved-name">${_esc(r.holder || 'Unknown')}</span>
            <span class="ss-badge-business"><i class="bi bi-briefcase-fill"></i> Business</span>
          </div>
          <div class="ss-saved-meta">
            <span class="ss-saved-meta-item"><strong>${_esc(r.bankName || 'Bank')}</strong></span>
            <span>•</span>
            <span class="ss-saved-meta-item">A/c: <code>${_esc(r.accountNo || '--')}</code></span>
            <span>•</span>
            <span class="ss-saved-meta-item"><i class="bi bi-calendar-event"></i> ${r.fromDate} → ${r.toDate}</span>
            <span>•</span>
            <span class="ss-saved-meta-item">${r.transactions?.length || 0} txns</span>
            <span>•</span>
            <span class="ss-saved-meta-item"><i class="bi bi-clock-history"></i> ${date}</span>
          </div>
        </div>
        <div class="ss-saved-actions">
          <button class="btn btn-sm btn-outline-warning" onclick="App.editStatementRecord('${r.id}')" title="Edit Statement"><i class="bi bi-pencil-square me-1"></i>Edit</button>
          <button class="btn btn-sm btn-outline-primary" onclick="App.reprintStatementRecord('${r.id}')" title="Reprint"><i class="bi bi-printer-fill me-1"></i>Print</button>
          <button class="btn btn-sm btn-outline-secondary" onclick="App.downloadStatementRecord('${r.id}')" title="Download JSON"><i class="bi bi-download"></i></button>
          <button class="btn btn-sm btn-outline-danger" onclick="App.deleteStatementRecord('${r.id}')" title="Delete"><i class="bi bi-trash"></i></button>
        </div>
      </div>`;
    }).join('');
    updateProjectStorageStats();
  }

  // ── 2. Salaried Person Statement Page Logic ──────────────────
  function _initSalaryBankStatementPage() {
    _populateSalaryBankStatementDropdown();
    _populateSalaryStatementDates();
    _populateSalaryCompanyList();
    renderSavedSalaryStatements();
    _renderSalaryStatementTx();

    const bankSel = document.getElementById('bss-bank');
    if (bankSel && !bankSel.dataset.bound) {
      bankSel.dataset.bound = '1';
      const handleBankSelect = () => {
        const banks = _getBankConfigObjects();
        const bVal = (bankSel.value || '').trim();
        const bank = _matchBank(bVal, banks);
        _salaryStatementBankLogoData = null;
        const uploadEl = document.getElementById('bss-logo-upload'); if (uploadEl) uploadEl.value = '';
        if (bank) {
          _updateSalaryStatementBankLogoPreview(bank);
          const branchEl = document.getElementById('bss-branch');
          if (branchEl && bank.branch) {
            branchEl.value = (bank.branch || (bank.address ? bank.address.split(',')[0].trim() : '') || 'MAIN BRANCH').toUpperCase();
          }
          const branchAddrEl = document.getElementById('bss-branchaddress');
          if (branchAddrEl && bank.address) {
            branchAddrEl.value = bank.address ? bank.address.toUpperCase() : '';
          }
          const ifscEl = document.getElementById('bss-ifsc');
          if (ifscEl && bank.ifsc) {
            ifscEl.value = bank.ifsc.toUpperCase();
            const codeEl = document.getElementById('bss-branchcode');
            if (codeEl) codeEl.value = bank.ifsc.slice(-4);
          }
        } else if (bVal) {
          previewBankLogo(bVal, 'bss-logo-preview');
        } else {
          _updateSalaryStatementBankLogoPreview(null);
        }

        if (bVal.toUpperCase().includes('ICICI')) {
          const ifscEl = document.getElementById('bss-ifsc');
          if (ifscEl && !ifscEl.value) ifscEl.value = 'ICIC0000914';
          const codeEl = document.getElementById('bss-branchcode');
          if (codeEl && !codeEl.value) codeEl.value = '0914';
          const styleEl = document.getElementById('bss-style');
          if (styleEl && !styleEl.value) styleEl.value = 'icici';
        } else if (bVal.toUpperCase().includes('AXIS')) {
          const ifscEl = document.getElementById('bss-ifsc');
          if (ifscEl && (!ifscEl.value || ifscEl.value.startsWith('ICIC'))) ifscEl.value = 'UTIB0005971';
          const codeEl = document.getElementById('bss-branchcode');
          if (codeEl && (!codeEl.value || codeEl.value === '0914')) codeEl.value = '5971';
          const branchEl = document.getElementById('bss-branch');
          if (branchEl && (!branchEl.value || branchEl.value === 'BASIRHAT')) branchEl.value = 'BERACHAMPA';
          const branchAddrEl = document.getElementById('bss-branchaddress');
          if (branchAddrEl && (!branchAddrEl.value || branchAddrEl.value.includes('ICICI'))) {
            branchAddrEl.value = 'AXIS BANK LTD, , GR FL JL NO 68 DAG NO 1415, KHATIAN NO 3871, BERACHAMPA, 743424, BERACHAMPA, WEST BENGAL, INDIA';
          }
        }
      };

      bankSel.addEventListener('change', handleBankSelect);
      bankSel.addEventListener('input', handleBankSelect);
    }

    const fromEl = document.getElementById('bss-from');
    if (fromEl && !fromEl.dataset.bound) {
      fromEl.dataset.bound = '1';
      fromEl.addEventListener('change', autoGenSalaryStatementTxs);
    }
    const toEl = document.getElementById('bss-to');
    if (toEl && !toEl.dataset.bound) {
      toEl.dataset.bound = '1';
      toEl.addEventListener('change', autoGenSalaryStatementTxs);
    }
    const densityEl = document.getElementById('bss-density');
    if (densityEl && !densityEl.dataset.bound) {
      densityEl.dataset.bound = '1';
      densityEl.addEventListener('change', autoGenSalaryStatementTxs);
    }
    const openEl = document.getElementById('bss-opening');
    if (openEl && !openEl.dataset.bound) {
      openEl.dataset.bound = '1';
      openEl.addEventListener('input', recalcSalaryStatement);
    }
    const minEl = document.getElementById('bss-min-balance');
    if (minEl && !minEl.dataset.bound) {
      minEl.dataset.bound = '1';
      minEl.addEventListener('input', recalcSalaryStatement);
    }
    const avgEl = document.getElementById('bss-avg-balance');
    if (avgEl && !avgEl.dataset.bound) {
      avgEl.dataset.bound = '1';
      avgEl.addEventListener('input', autoGenSalaryStatementTxs);
    }
    const salAmtEl = document.getElementById('bss-salary-amount');
    if (salAmtEl && !salAmtEl.dataset.bound) {
      salAmtEl.dataset.bound = '1';
      salAmtEl.addEventListener('input', autoGenSalaryStatementTxs);
    }
    const compEl = document.getElementById('bss-company');
    if (compEl && !compEl.dataset.bound) {
      compEl.dataset.bound = '1';
      compEl.addEventListener('input', autoGenSalaryStatementTxs);
      compEl.addEventListener('change', autoGenSalaryStatementTxs);
    }
    const stmtIfscEl = document.getElementById('bss-ifsc');
    if (stmtIfscEl && !stmtIfscEl.dataset.bound) {
      stmtIfscEl.dataset.bound = '1';
      stmtIfscEl.addEventListener('input', () => onSalaryStatementIFSCInput(stmtIfscEl.value));
      stmtIfscEl.addEventListener('change', () => onSalaryStatementIFSCInput(stmtIfscEl.value));
      stmtIfscEl.addEventListener('paste', () => setTimeout(() => onSalaryStatementIFSCInput(stmtIfscEl.value), 10));
    }
  }

  function _populateSalaryBankStatementDropdown() {
    const sel = document.getElementById('bss-bank');
    const dl = document.getElementById('bss-bank-list');
    const banks = _getBankConfigObjects();

    if (dl) {
      dl.innerHTML = banks.map(b => `<option value="${_esc(b.name)}">${_esc(b.name)}</option>`).join('');
    }

    if (!sel) return;

    if (!sel.value) {
      const icici = _matchBank('ICICI', banks);
      if (icici) {
        sel.value = icici.name;
        _updateSalaryStatementBankLogoPreview(icici);
      } else if (banks.length > 0) {
        sel.value = banks[0].name;
        _updateSalaryStatementBankLogoPreview(banks[0]);
      }
    } else {
      const currentBank = _matchBank(sel.value, banks) || { name: sel.value };
      _updateSalaryStatementBankLogoPreview(currentBank);
    }
  }

  function _populateSalaryStatementDates() {
    const fromEl = document.getElementById('bss-from');
    const toEl = document.getElementById('bss-to');
    if (!fromEl || !toEl) return;
    if (!fromEl.value || !toEl.value) {
      const today = new Date();
      const to = today.toISOString().slice(0, 10);
      const from = new Date(today.getFullYear(), today.getMonth() - 2, 1).toISOString().slice(0, 10);
      fromEl.value = from;
      toEl.value = to;
    }
  }

  function _populateSalaryCompanyList() {
    const dl = document.getElementById('bss-company-list');
    if (!dl) return;
    const comps = DB.getSlipCompanies();
    dl.innerHTML = comps.map(c => `<option value="${_esc(c.name)}">${_esc(c.name)}</option>`).join('');
  }

  function onSalaryStatementIFSCInput(ifsc) {
    const code = (ifsc || '').trim().toUpperCase();
    if (code.length === 11) {
      lookupSalaryStatementIFSC();
    }
  }

  async function lookupSalaryStatementIFSC() {
    const ifscInput = document.getElementById('bss-ifsc');
    const ifsc = (ifscInput?.value || '').trim().toUpperCase();
    if (!ifsc || ifsc.length !== 11) {
      alert('Please enter a valid 11-character IFSC code.');
      return;
    }
    const clean = ifsc.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const banks = _getBankConfigObjects();
    const matched = banks.find(b => b.ifsc && b.ifsc.toUpperCase() === clean);
    if (matched) {
      // Only populate branch & address - make NO effect on bank name or logo
      const branchInput = document.getElementById('bss-branch');
      if (branchInput && matched.branch) branchInput.value = (matched.branch || matched.name).toUpperCase();
      const branchCodeInput = document.getElementById('bss-branchcode');
      if (branchCodeInput) branchCodeInput.value = clean.slice(-4);
      const branchAddrInput = document.getElementById('bss-branchaddress');
      if (branchAddrInput && matched.address) branchAddrInput.value = matched.address.toUpperCase();
      return;
    }

    await fetchBankDetailsByIFSC(clean, {
      branchElId: 'bss-branch',
      codeElId: 'bss-branchcode',
      addressElId: 'bss-branchaddress',
      manualAlert: true
    });
  }

  function _salaryStatementDates() {
    const from = document.getElementById('bss-from')?.value || '';
    const to = document.getElementById('bss-to')?.value || '';
    return { from, to };
  }

  function autoGenSalaryStatementTxs() {
    const { from, to } = _salaryStatementDates();
    if (!from || !to) return;
    const density = parseInt(document.getElementById('bss-density')?.value, 10) || 25;
    const opening = parseFloat(document.getElementById('bss-opening')?.value) || 150000;
    const minBalance = parseFloat(document.getElementById('bss-min-balance')?.value) || STMT_MIN_BALANCE;
    const targetAvgBalance = parseFloat(document.getElementById('bss-avg-balance')?.value) || 150000;
    const salaryAmount = parseFloat(document.getElementById('bss-salary-amount')?.value) || 65000;
    const companyName = document.getElementById('bss-company')?.value || 'TECH MAHINDRA LTD';
    const salaryDay = parseInt(document.getElementById('bss-salary-day')?.value, 10) || 5;

    const txs = BankStatementEngine.generateSalariedTransactions({
      fromDate: from,
      toDate: to,
      density,
      openingBalance: opening,
      minBalance,
      targetAvgBalance,
      salaryAmount,
      companyName,
      salaryDay
    });

    const container = document.getElementById('stmt-salary-tx-list');
    if (!container) return;
    container.innerHTML = '';
    txs.forEach(t => _appendSalaryTxnRow(t));
    recalcSalaryStatement();
  }

  function addSalaryStatementTxnRow() {
    const { from } = _salaryStatementDates();
    const tranSeq = Math.floor(10000000 + Math.random() * 80000000);
    _appendSalaryTxnRow({
      tranId: `S${tranSeq}`,
      txnDate: from || new Date().toISOString().slice(0, 10),
      valueDate: from || new Date().toISOString().slice(0, 10),
      description: 'UPI/Personal Expense/Transfer',
      debit: '',
      credit: ''
    });
    recalcSalaryStatement();
  }

  function clearSalaryStatementTxns() {
    const container = document.getElementById('stmt-salary-tx-list');
    if (container) container.innerHTML = '';
    recalcSalaryStatement();
  }

  function _appendSalaryTxnRow(tx) {
    const container = document.getElementById('stmt-salary-tx-list');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'stmt-tx-row';
    if (tx.isSalary) row.classList.add('stmt-salary-row');
    row.dataset.postedDate = tx.postedDate || '';
    row.dataset.valueDate = tx.valueDate || tx.txnDate || '';
    row.innerHTML = `
      <input type="text" class="form-control form-control-sm stmt-tx-tranid" value="${_esc(tx.tranId || '')}" placeholder="Tran ID" title="Transaction ID" oninput="App.recalcSalaryStatement()" />
      <input type="date" class="form-control form-control-sm stmt-tx-date" value="${_esc(tx.txnDate || '')}" title="Transaction Date" oninput="App.recalcSalaryStatement()" />
      <input type="text" class="form-control form-control-sm stmt-tx-desc" value="${_esc(tx.description || '')}" placeholder="Description / Remark Narration" title="${_esc(tx.description || '')}" oninput="App.recalcSalaryStatement()" />
      <input type="number" step="0.01" class="form-control form-control-sm stmt-tx-dr" value="${_esc(tx.debit || '')}" min="0" placeholder="Dr" oninput="App.recalcSalaryStatement()" />
      <input type="number" step="0.01" class="form-control form-control-sm stmt-tx-cr" value="${_esc(tx.credit || '')}" min="0" placeholder="Cr" oninput="App.recalcSalaryStatement()" />
      <div class="stmt-tx-bal">&nbsp;</div>
      <button class="btn btn-sm btn-outline-danger" title="Remove" onclick="this.closest('.stmt-tx-row').remove();App.recalcSalaryStatement()"><i class="bi bi-trash"></i></button>
    `;
    container.appendChild(row);
  }

  function _renderSalaryStatementTx() {
    const container = document.getElementById('stmt-salary-tx-list');
    if (!container) return;
    if (container.children.length === 0) autoGenSalaryStatementTxs();
    recalcSalaryStatement();
  }

  function recalcSalaryStatement() {
    const minBalance = parseFloat(document.getElementById('bss-min-balance')?.value) > 0
      ? parseFloat(document.getElementById('bss-min-balance')?.value)
      : STMT_MIN_BALANCE;
    const targetAvg = parseFloat(document.getElementById('bss-avg-balance')?.value) > 0
      ? parseFloat(document.getElementById('bss-avg-balance')?.value)
      : 150000;
    const opening = parseFloat(document.getElementById('bss-opening')?.value) || 0;
    const rows = document.querySelectorAll('#stmt-salary-tx-list .stmt-tx-row');
    let balance = opening;
    let totalDr = 0;
    let totalCr = 0;
    let breachCount = 0;
    let balSum = 0;

    const countEl = document.getElementById('stmt-salary-tx-count');
    if (countEl) countEl.textContent = rows.length;

    rows.forEach(row => {
      const dr = parseFloat(row.querySelector('.stmt-tx-dr')?.value) || 0;
      const cr = parseFloat(row.querySelector('.stmt-tx-cr')?.value) || 0;
      balance = balance - dr + cr;
      totalDr += dr;
      totalCr += cr;
      balSum += balance;
      const balEl = row.querySelector('.stmt-tx-bal');
      if (balEl) {
        balEl.textContent = '₹ ' + (balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
        row.classList.toggle('stmt-low-row', balance < minBalance);
        if (balance < minBalance) breachCount++;
      }
    });

    const closing = balance;
    const avgBal = rows.length > 0 ? (balSum / rows.length) : opening;

    _setText('stmt-salary-open-total', '₹ ' + opening.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-salary-dr-total', '₹ ' + totalDr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-salary-cr-total', '₹ ' + totalCr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    _setText('stmt-salary-close-total', '₹ ' + closing.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

    const noteEl = document.getElementById('stmt-salary-avg-note');
    if (noteEl) {
      noteEl.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span><strong>Average Daily Account Balance:</strong> ₹ ${avgBal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Target: ₹ ${targetAvg.toLocaleString('en-IN', { minimumFractionDigits: 2 })} maintained)</span>
          <span><i class="bi bi-shield-check text-success me-1"></i> Minimum Balance Safeguard: ₹ ${minBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>
      `;
      noteEl.classList.toggle('warn', breachCount > 0);
    }
    if (!_isRestoringDraft && _stmtDraftDirty) _scheduleWorkspaceDraftSave();
  }

  function _collectSalaryStatementData() {
    const U = s => (s ? String(s).trim().toUpperCase() : '');
    const bankName = U(document.getElementById('bss-bank')?.value);
    const banks = _getBankConfigObjects();
    const bank = _matchBank(bankName, banks) || { name: bankName };
    const savedLogo = bank.logoData || _resolveBankLogo(bank.name || bankName, null);
    const effectiveLogo = _salaryStatementBankLogoData || savedLogo || null;
    const rows = document.querySelectorAll('#stmt-salary-tx-list .stmt-tx-row');
    const transactions = [];
    rows.forEach(row => {
      transactions.push({
        tranId: U(row.querySelector('.stmt-tx-tranid')?.value),
        txnDate: row.querySelector('.stmt-tx-date')?.value || '',
        valueDate: row.dataset.valueDate || row.querySelector('.stmt-tx-date')?.value || '',
        postedDate: row.dataset.postedDate || '',
        description: U(row.querySelector('.stmt-tx-desc')?.value),
        debit: row.querySelector('.stmt-tx-dr')?.value || '',
        credit: row.querySelector('.stmt-tx-cr')?.value || '',
      });
    });
    return {
      persona: 'salary',
      style: document.getElementById('bss-style')?.value || 'icici',
      companyName: U(document.getElementById('bss-company')?.value) || 'TECH MAHINDRA LTD',
      salaryAmount: parseFloat(document.getElementById('bss-salary-amount')?.value) || 65000,
      bank: {
        name: U(bank.name) || bankName,
        logoData: effectiveLogo,
        logoText: bank.logoText || (bankName ? bankName.slice(0, 2) : ''),
        address: U(document.getElementById('bss-branchaddress')?.value || bank.address)
      },
      account: {
        holder: U(document.getElementById('bss-holder')?.value),
        accountNo: U(document.getElementById('bss-acno')?.value),
        accountType: U(document.getElementById('bss-actype')?.value) || 'SALARY',
        custId: U(document.getElementById('bss-custid')?.value),
        ifsc: U(document.getElementById('bss-ifsc')?.value),
        branch: U(document.getElementById('bss-branch')?.value),
        branchCode: U(document.getElementById('bss-branchcode')?.value),
        address: U(document.getElementById('bss-holderaddress')?.value),
        branchAddress: U(document.getElementById('bss-branchaddress')?.value),
        openingBalance: parseFloat(document.getElementById('bss-opening')?.value) || 150000,
        email: document.getElementById('bss-email')?.value?.trim() || '',
        pan: U(document.getElementById('bss-pan')?.value),
        mobile: document.getElementById('bss-mobile')?.value || '',
        nomineeName: U(document.getElementById('bss-nominee')?.value),
        micr: document.getElementById('bss-micr')?.value || '',
      },
      fromDate: document.getElementById('bss-from')?.value || '',
      toDate: document.getElementById('bss-to')?.value || '',
      minBalance: parseFloat(document.getElementById('bss-min-balance')?.value) > 0
        ? parseFloat(document.getElementById('bss-min-balance')?.value)
        : STMT_MIN_BALANCE,
      targetAvgBalance: parseFloat(document.getElementById('bss-avg-balance')?.value) || 150000,
      transactions,
    };
  }

  let _editingSalaryStatementId = null;

  function editSalaryStatementRecord(id) {
    const r = DB.getStatementRecords().find(rec => rec.id === id);
    if (!r) return;

    _editingSalaryStatementId = r.id;
    setBankStatementPersona('salary');

    const bankEl = document.getElementById('bss-bank');
    if (bankEl) bankEl.value = r.bankName || '';

    _salaryStatementBankLogoData = r.bankLogo || null;
    const preview = document.getElementById('bss-logo-preview');
    if (preview) {
      if (r.bankLogo) {
        preview.innerHTML = `<img src="${r.bankLogo}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
        preview.style.background = 'transparent';
      } else {
        previewBankLogo(r.bankName || 'B', 'bss-logo-preview');
      }
    }

    const styleEl = document.getElementById('bss-style');
    if (styleEl) styleEl.value = r.style || 'icici';

    const acTypeEl = document.getElementById('bss-actype');
    if (acTypeEl) acTypeEl.value = r.accountType || 'SALARY';

    const holderEl = document.getElementById('bss-holder');
    if (holderEl) holderEl.value = r.holder || '';

    const acnoEl = document.getElementById('bss-acno');
    if (acnoEl) acnoEl.value = r.accountNo || '';

    const custEl = document.getElementById('bss-custid');
    if (custEl) custEl.value = r.custId || '';

    const ifscEl = document.getElementById('bss-ifsc');
    if (ifscEl) ifscEl.value = r.ifsc || '';

    const branchEl = document.getElementById('bss-branch');
    if (branchEl) branchEl.value = r.branch || '';

    const branchCodeEl = document.getElementById('bss-branchcode');
    if (branchCodeEl) branchCodeEl.value = r.branchCode || '';

    const hAddrEl = document.getElementById('bss-holderaddress');
    if (hAddrEl) hAddrEl.value = r.holderAddress || '';

    const bAddrEl = document.getElementById('bss-branchaddress');
    if (bAddrEl) bAddrEl.value = r.branchAddress || '';

    const emailEl = document.getElementById('bss-email');
    if (emailEl) emailEl.value = r.email || '';
    const panEl = document.getElementById('bss-pan');
    if (panEl) panEl.value = r.pan || '';
    const mobileEl = document.getElementById('bss-mobile');
    if (mobileEl) mobileEl.value = r.mobile || '';
    const nomEl = document.getElementById('bss-nominee');
    if (nomEl) nomEl.value = r.nomineeName || '';
    const micrEl = document.getElementById('bss-micr');
    if (micrEl) micrEl.value = r.micr || '';

    const compEl = document.getElementById('bss-company');
    if (compEl) compEl.value = r.companyName || '';

    const salAmtEl = document.getElementById('bss-salary-amount');
    if (salAmtEl) salAmtEl.value = r.salaryAmount || 65000;

    const fromEl = document.getElementById('bss-from');
    if (fromEl) fromEl.value = r.fromDate || '';

    const toEl = document.getElementById('bss-to');
    if (toEl) toEl.value = r.toDate || '';

    const openEl = document.getElementById('bss-opening');
    if (openEl) openEl.value = r.openingBalance !== undefined ? r.openingBalance : 150000;

    const minEl = document.getElementById('bss-min-balance');
    if (minEl) minEl.value = r.minBalance || STMT_MIN_BALANCE;

    const avgEl = document.getElementById('bss-avg-balance');
    if (avgEl) avgEl.value = r.targetAvgBalance || 150000;

    const container = document.getElementById('stmt-salary-tx-list');
    if (container) {
      container.innerHTML = '';
      const txs = r.transactions || [];
      if (txs.length > 0) {
        txs.forEach(t => _appendSalaryTxnRow(t));
      } else {
        autoGenSalaryStatementTxs();
      }
    }

    recalcSalaryStatement();
    document.getElementById('bs-panel-salary')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function generateSalaryBankStatement() {
    const data = _collectSalaryStatementData();
    if (!data.bank.name) { alert('Please select a bank.'); return; }
    if (!data.account.holder) { alert('Please enter account holder name.'); return; }
    if (!data.fromDate || !data.toDate) { alert('Please select a date range.'); return; }
    if (data.fromDate > data.toDate) { alert('From date must be before To date.'); return; }
    if (!data.account.accountNo) { alert('Please enter account number.'); return; }

    const html = BankStatementEngine.generate(data);

    // Save record
    const record = {
      ...( _editingSalaryStatementId ? { id: _editingSalaryStatementId } : {} ),
      persona: 'salary',
      style: data.style,
      bankName: data.bank.name,
      bankLogo: data.bank.logoData || null,
      bankLogoText: data.bank.logoText || '',
      bankAddress: data.bank.address || '',
      holder: data.account.holder,
      accountNo: data.account.accountNo,
      accountType: data.account.accountType,
      custId: data.account.custId,
      branchCode: data.account.branchCode,
      holderAddress: data.account.address,
      branchAddress: data.account.branchAddress,
      ifsc: data.account.ifsc,
      branch: data.account.branch,
      openingBalance: data.account.openingBalance,
      email: data.account.email || '',
      pan: data.account.pan || '',
      mobile: data.account.mobile || '',
      nomineeName: data.account.nomineeName || '',
      micr: data.account.micr || '',
      fromDate: data.fromDate,
      toDate: data.toDate,
      minBalance: data.minBalance,
      targetAvgBalance: data.targetAvgBalance,
      companyName: data.companyName,
      salaryAmount: data.salaryAmount,
      transactions: data.transactions,
    };
    DB.saveStatementRecord(record);

    const title = `${data.bank.name}_Salary_Statement`;
    const win = window.open('', '_blank', 'width=950,height=800');
    if (win) {
      win.document.title = title;
      win.document.write(html);
      win.document.close();
    } else {
      alert('Please allow popups to print the bank statement.');
    }

    renderSavedSalaryStatements();
  }

  function resetSalaryStatementForm() {
    _editingSalaryStatementId = null;

    ['bss-bank','bss-holder','bss-acno','bss-ifsc','bss-branch','bss-branchcode','bss-custid','bss-holderaddress','bss-branchaddress','bss-from','bss-to','bss-email','bss-mobile','bss-pan','bss-nominee','bss-micr'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    _salaryStatementBankLogoData = null;
    const logoUploadEl = document.getElementById('bss-logo-upload'); if (logoUploadEl) logoUploadEl.value = '';
    _updateSalaryStatementBankLogoPreview(null);
    const holderEl = document.getElementById('bss-holder'); if (holderEl) holderEl.value = 'MUKUL RAHAMAN';
    const acnoEl = document.getElementById('bss-acno'); if (acnoEl) acnoEl.value = '091405003332';
    const custEl = document.getElementById('bss-custid'); if (custEl) custEl.value = '573886835';
    const ifscEl = document.getElementById('bss-ifsc'); if (ifscEl) ifscEl.value = 'ICIC0000914';
    const brEl = document.getElementById('bss-branch'); if (brEl) brEl.value = 'BASIRHAT';
    const brCodeEl = document.getElementById('bss-branchcode'); if (brCodeEl) brCodeEl.value = '0914';
    const hAddrEl = document.getElementById('bss-holderaddress'); if (hAddrEl) hAddrEl.value = 'CHOWRASHI, DEGANGA, CHAURASHI, NORTH 24 PARGANAS, 743424, WEST BENGAL, INDIA';
    const bAddrEl = document.getElementById('bss-branchaddress'); if (bAddrEl) bAddrEl.value = 'ICICI BANK LTD., BASIRHAT BRANCH, BHAWANIPUR, PO.-BASIRHAT COLLEGE, DIST.- 24 PARGANAS (NORTH).743 412, NORTH 24 PARGANAS, WEST BENGAL, INDIA';
    const emailEl = document.getElementById('bss-email'); if (emailEl) emailEl.value = 'MUXXXXN1@GMAIL.COM';
    const mobileEl = document.getElementById('bss-mobile'); if (mobileEl) mobileEl.value = 'XXXXXX5164';
    const panEl = document.getElementById('bss-pan'); if (panEl) panEl.value = 'CYMPR5097Q';
    const nomEl = document.getElementById('bss-nominee'); if (nomEl) nomEl.value = 'NAFICHA RAHAN';
    const micrEl = document.getElementById('bss-micr'); if (micrEl) micrEl.value = '743211009';
    const actypeEl = document.getElementById('bss-actype'); if (actypeEl) actypeEl.value = 'SALARY';
    const compEl = document.getElementById('bss-company'); if (compEl) compEl.value = 'TECH MAHINDRA LTD';
    const salAmtEl = document.getElementById('bss-salary-amount'); if (salAmtEl) salAmtEl.value = '65000';
    const avgEl = document.getElementById('bss-avg-balance'); if (avgEl) avgEl.value = '150000';
    const openingEl = document.getElementById('bss-opening'); if (openingEl) openingEl.value = '150000';
    const minEl = document.getElementById('bss-min-balance'); if (minEl) minEl.value = String(STMT_MIN_BALANCE);
    const container = document.getElementById('stmt-salary-tx-list');
    if (container) container.innerHTML = '';
    _populateSalaryBankStatementDropdown();
    _populateSalaryStatementDates();
    _populateSalaryCompanyList();
    _renderSalaryStatementTx();
    _stmtDraftDirty = false;
    if (!_isRestoringDraft) _scheduleWorkspaceDraftSave({ immediate: true });
  }

  function renderSavedSalaryStatements() {
    const container = document.getElementById('stmt-salary-saved-list');
    if (!container) return;
    const records = DB.getStatementRecords().filter(r => r.persona === 'salary');
    if (!records.length) {
      container.innerHTML = '<div class="text-center text-muted py-4" style="font-size:12px">No saved salaried statements yet.</div>';
      return;
    }
    container.innerHTML = records.map(r => {
      const initials = (r.holder || 'A').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      const date = r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
      const salaryAmt = parseFloat(r.salaryAmount) || 0;
      const compName = r.companyName || 'Corporate Employer';
      return `
      <div class="ss-saved-card">
        <div class="ss-saved-avatar salaried">${initials}</div>
        <div class="ss-saved-info">
          <div class="ss-saved-title-row">
            <span class="ss-saved-name">${_esc(r.holder || 'Unknown')}</span>
            <span class="ss-badge-salaried"><i class="bi bi-person-check-fill"></i> Salaried</span>
            <span class="ss-badge-company" title="${_esc(compName)}"><i class="bi bi-building"></i> ${_esc(compName)}</span>
          </div>
          <div class="ss-saved-meta">
            <span class="ss-saved-meta-item"><strong>${_esc(r.bankName || 'Bank')}</strong></span>
            <span>•</span>
            <span class="ss-saved-meta-item">A/c: <code>${_esc(r.accountNo || '--')}</code></span>
            <span>•</span>
            <span class="ss-saved-meta-item ss-saved-salary-tag"><i class="bi bi-cash-stack"></i> Salary: ₹${salaryAmt.toLocaleString('en-IN')}</span>
            <span>•</span>
            <span class="ss-saved-meta-item"><i class="bi bi-calendar-event"></i> ${r.fromDate} → ${r.toDate}</span>
            <span>•</span>
            <span class="ss-saved-meta-item">${r.transactions?.length || 0} txns</span>
            <span>•</span>
            <span class="ss-saved-meta-item"><i class="bi bi-clock-history"></i> ${date}</span>
          </div>
        </div>
        <div class="ss-saved-actions">
          <button class="btn btn-sm btn-outline-warning" onclick="App.editSalaryStatementRecord('${r.id}')" title="Edit Statement"><i class="bi bi-pencil-square me-1"></i>Edit</button>
          <button class="btn btn-sm btn-outline-primary" onclick="App.reprintStatementRecord('${r.id}')" title="Reprint"><i class="bi bi-printer-fill me-1"></i>Print</button>
          <button class="btn btn-sm btn-outline-secondary" onclick="App.downloadStatementRecord('${r.id}')" title="Download JSON"><i class="bi bi-download"></i></button>
          <button class="btn btn-sm btn-outline-danger" onclick="App.deleteStatementRecord('${r.id}')" title="Delete"><i class="bi bi-trash"></i></button>
        </div>
      </div>`;
    }).join('');
    updateProjectStorageStats();
  }

  function reprintStatementRecord(id) {
    const r = DB.getStatementRecords().find(rec => rec.id === id);
    if (!r) return;
    const resolvedLogo = _resolveBankLogo(r.bankName, r.bankLogo);
    const html = BankStatementEngine.generate({
      style: r.style || 'icici',
      bank: { name: r.bankName, logoData: resolvedLogo, logoText: r.bankLogoText, address: r.branchAddress || r.bankAddress },
      account: {
        holder: r.holder,
        accountNo: r.accountNo,
        accountType: r.accountType || (r.persona === 'salary' ? 'SB' : 'CAA'),
        custId: r.custId || '573886835',
        branchCode: r.branchCode || '0914',
        address: r.holderAddress || '',
        branchAddress: r.branchAddress || '',
        ifsc: r.ifsc,
        branch: r.branch,
        openingBalance: r.openingBalance,
        email: r.email || '',
        mobile: r.mobile || '',
        pan: r.pan || '',
        nomineeName: r.nomineeName || '',
        micr: r.micr || ''
      },
      fromDate: r.fromDate,
      toDate: r.toDate,
      minBalance: r.minBalance,
      transactions: r.transactions || [],
    });
    const win = window.open('', '_blank', 'width=950,height=800');
    if (win) {
      win.document.title = `${r.bankName}_Statement`;
      win.document.write(html);
      win.document.close();
    }
  }

  function deleteStatementRecord(id) {
    if (!confirm('Delete this bank statement record?')) return;
    DB.removeStatementRecord(id);
    renderSavedStatements();
    renderSavedSalaryStatements();
  }

  // ── Utils ───────────────────────────────────────────────────
  function _uid() {
    return Math.random().toString(36).slice(2, 9);
  }

  function _esc(str) {
    if (!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }

  // ── Public API ──────────────────────────────────────────────
  const appInstance = {
    init, navTo,
    nextStep, prevStep, goToStep: _goToStep, goStep: _goToStep, selectItrFormat,
    addBank, removeBank, setPrimary, syncBanks: _syncBanks,
    onNatureChange, onPresumptiveSectionChange, onDeductorChange, onFormNumberChange,
    toggleIncome, recalcIncome, applyTaxRegime,
    onMonthlySalaryInput, onMainIncomeInput, onSalaryGrossInput, onSalaryTdsInput, onSalaryTdsSubInput, autoMatchSalaryTDS,
    selectReport, generateReport, generateAck, generateAckNoField, triggerPrint,
    downloadReportPdf, shareWhatsApp, shareEmail,
    handleAisJsonUpload,
    saveClient,
    searchClients, applyClientFilters, resetClientFilters, filterClientByStat, setClientViewMode, copyClientPAN, copyClientAckNo,
    editClient, deleteClient, duplicateClient, printClient, printClientAck,
    switchClientDbTab, restoreClient, permanentDeleteClient, restoreSelectedClients, emptyTrash,
    toggleSelectAllClients, toggleClientSelect, bulkDeleteSelectedClients, exportClientsCSV,
    openCommandPalette, handleCommandPaletteSearch, runPaletteAction, openClientFromPalette,
    saveAdminConfig, downloadLocalBackup, restoreLocalBackup, filterAdminSection, _updateAdminSummaryStats,
    addCustomAY, removeCustomAY,
    addCustomDeductor, removeCustomDeductor, editCustomDeductor, saveEditDeductor,
    addPresetDeductors, filterDeductors, _renderDeductors,
    addBankConfig, removeBankConfig, editBankConfig, saveEditBankConfig, filterBankConfigs, addPresetBanks,
    fetchBankDetailsByIFSC, onAdminIFSCInput, lookupAdminIFSC, onEditBankIFSCInput, lookupEditBankIFSC,
    onStatementIFSCInput, lookupStatementIFSC,
    previewBankLogo, uploadBankLogo, uploadEditBankLogo,
    fetchBrandfetchBankLogo, fetchBrandfetchEditBankLogo,
    autoGenerateBS, recalcBS,
    addNatureCode, removeNatureCode, editNatureCode, saveEditNatureCode, filterNatureCodes, addPresetNatureCodes,
    addSlipCompany, removeSlipCompany, editSlipCompany, saveEditSlipCompany, _renderSlipCompanies,
    previewAutoLogo, autoGenSlipLogo, uploadSlipLogo, autoGenEditSlipLogo, uploadEditSlipLogo,
    setSlipMode, previewSlipAuto, applyAutoFill, onSlipUanChange, onSlipEsicChange, removeStatutoryDedRow,
    switchSlipTab, nextSlipTab, prevSlipTab,
    toggleSlipMonth, selectSlipMonthsPreset, getSelectedSlipMonths,
    calcSlipNet, addSlipEarning, addSlipDeduction, resetSlipForm, saveSlipEmployee, generateSalarySlip,
    renderSavedSlips, setSlipViewMode, newSlipForCustomer, printAllCustomerSlips, toggleCustomerDrawer, toggleAllCustomerDrawers, deleteCustomerProfile,
    editSlipRecord, reprintSlipRecord, shareSlipWhatsApp, shareCustomerSlipsWhatsApp, deleteSlipRecord, onSlipFormatChange,
    autoGenStatementTxs, addStatementTxnRow, clearStatementTxns, recalcStatement,
    autoGenSalaryStatementTxs, addSalaryStatementTxnRow, clearSalaryStatementTxns, recalcSalaryStatement,
    onSalaryStatementIFSCInput, lookupSalaryStatementIFSC,
    uploadStatementBankLogo, setBankStatementPersona,
    applyBankPreset, fillStatementDemoData,
    generateBankStatement, resetBankStatementForm, renderSavedStatements, editStatementRecord, reprintStatementRecord, deleteStatementRecord,
    generateSalaryBankStatement, resetSalaryStatementForm, renderSavedSalaryStatements, editSalaryStatementRecord,
    downloadClientRecord, downloadAllClients,
    downloadSlipRecord, downloadAllSlips,
    downloadStatementRecord, downloadAllStatements,
    downloadAllCompanies, updateProjectStorageStats,
    saveSupabaseConfig, testSupabaseConnection, pushBackupToCloud, restoreLatestCloudBackup,
    openCloudBackupsModal, refreshCloudBackupsList, restoreSpecificCloudBackup, mergeSpecificCloudBackup, deleteSpecificCloudBackup,
    handleTopbarCloudClick, quickSyncCloud,
    openSupabaseSqlModal, copySupabaseSql,
    openAdminPinModal, cancelAdminPin, verifyAdminPin,
    showAdminForgotPin, showAdminPinEnterView, verifyRecoveryMobile,
    autoFillAndUnlockAdmin, copyRecoveredPin, togglePinVisibility,
    lockAdmin, promptChangeAdminPin, resetAdminPinToDefault,
  };

  if (typeof window !== 'undefined') {
    window.App = appInstance;
  }

  return appInstance;
})();

// ── Bootstrap ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => App.init());
