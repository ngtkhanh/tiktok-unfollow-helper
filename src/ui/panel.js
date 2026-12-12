(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TikTokHelper = root.TikTokHelper || {};
  root.TikTokHelper.panel = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  let activeFocusGuardCleanup = null;

  /**
   * Isolates panel inputs from TikTok modal focus-traps and global keyboard shortcuts.
   */
  function installInputIsolation(container, win) {
    if (!container) return () => {};
    const targetWin = win || (typeof window !== 'undefined' ? window : null);

    const stopBubble = (e) => {
      if (e && typeof e.stopPropagation === 'function') {
        e.stopPropagation();
      }
    };

    for (const evt of ['keydown', 'keyup', 'keypress', 'beforeinput', 'input', 'mousedown', 'pointerdown', 'click']) {
      container.addEventListener(evt, stopBubble, false);
    }

    const isInsideContainer = (e) => {
      const path = e && typeof e.composedPath === 'function' ? e.composedPath() : null;
      return Boolean((path && path.includes(container)) || (e && e.target && container.contains(e.target)));
    };

    const isEditableTarget = (e) => {
      const tag = e && e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
      return tag === 'INPUT' || tag === 'TEXTAREA';
    };

    const focusGuard = (e) => {
      if (isInsideContainer(e) && typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
    };

    const editableGuard = (e) => {
      if (isInsideContainer(e) && isEditableTarget(e) && typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
    };

    const focusEvents = ['focus', 'blur', 'focusin', 'focusout'];
    const editableCaptureEvents = ['mousedown', 'pointerdown', 'keydown', 'keyup', 'keypress'];

    if (targetWin && typeof targetWin.addEventListener === 'function') {
      for (const evt of focusEvents) {
        targetWin.addEventListener(evt, focusGuard, true);
      }
      for (const evt of editableCaptureEvents) {
        targetWin.addEventListener(evt, editableGuard, true);
      }
    }

    return () => {
      if (targetWin && typeof targetWin.removeEventListener === 'function') {
        for (const evt of focusEvents) {
          targetWin.removeEventListener(evt, focusGuard, true);
        }
        for (const evt of editableCaptureEvents) {
          targetWin.removeEventListener(evt, editableGuard, true);
        }
      }
    };
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function createFloatingPanel({ onDryRun, onStartUnfollow, onStop, onSaveSettings, onExportCsv, onClearHistory }) {
    const existing = document.getElementById('tt-unfollow-helper-root');
    if (existing) existing.remove();
    if (activeFocusGuardCleanup) {
      activeFocusGuardCleanup();
      activeFocusGuardCleanup = null;
    }

    const container = el('div');
    container.id = 'tt-unfollow-helper-root';
    activeFocusGuardCleanup = installInputIsolation(container);

    // Collapsed pill
    const pill = el('button', 'ttuh-pill');
    pill.type = 'button';
    pill.appendChild(el('span', 'ttuh-dot'));
    pill.appendChild(el('span', '', 'TT Unfollow'));

    // Expanded card
    const card = el('div', 'ttuh-card ttuh-hidden');

    const header = el('div', 'ttuh-header');
    const titleWrap = el('div', 'ttuh-title');
    titleWrap.appendChild(el('span', 'ttuh-dot'));
    titleWrap.appendChild(el('span', '', 'TikTok Unfollow Helper'));
    const minimizeBtn = el('button', 'ttuh-icon-btn', 'Thu gọn');
    minimizeBtn.type = 'button';
    header.appendChild(titleWrap);
    header.appendChild(minimizeBtn);

    const body = el('div', 'ttuh-body');

    const guide = el(
      'div',
      'ttuh-guide',
      '1. Mở Profile → bấm "Following" để mở danh sách. 2. Bấm "Quét thử" để kiểm tra trước. 3. Bấm "Hủy theo đợt" (80 người/đợt).'
    );

    const statusEl = el('div', 'ttuh-status', 'Sẵn sàng. Hãy mở danh sách Following.');

    // Stats grid
    const statsGrid = el('div', 'ttuh-stats');
    function makeStat(label) {
      const box = el('div', 'ttuh-stat');
      const num = el('div', 'ttuh-stat-num', '0');
      const lbl = el('div', 'ttuh-stat-label', label);
      box.appendChild(num);
      box.appendChild(lbl);
      statsGrid.appendChild(box);
      return num;
    }
    const statScanned = makeStat('Đã quét');
    const statMutual = makeStat('Friends (Giữ)');
    const statWhitelist = makeStat('Whitelist (Giữ)');
    const statTargets = makeStat('Chưa follow lại');
    const statBatch = makeStat('Hủy đợt này');
    const statTotal = makeStat('Tổng đã hủy');

    // Action buttons
    const actions = el('div', 'ttuh-actions');
    const dryRunBtn = el('button', 'ttuh-btn ttuh-btn-secondary', 'Quét thử (Dry-run)');
    dryRunBtn.type = 'button';
    const startBtn = el('button', 'ttuh-btn ttuh-btn-primary', 'Hủy theo đợt');
    startBtn.type = 'button';
    const stopBtn = el('button', 'ttuh-btn ttuh-btn-stop', 'Tạm dừng');
    stopBtn.type = 'button';
    stopBtn.disabled = true;
    actions.appendChild(dryRunBtn);
    actions.appendChild(startBtn);
    actions.appendChild(stopBtn);

    // Settings section
    const settingsDetails = el('details', 'ttuh-section');
    settingsDetails.appendChild(el('summary', '', 'Cài đặt tốc độ & Whitelist'));
    const formGrid = el('div', 'ttuh-form-grid');

    function makeInputField(labelText, type, value, attrs = {}, full = false) {
      const wrap = el('div', full ? 'ttuh-field full' : 'ttuh-field');
      const lbl = el('label', '', labelText);
      const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
      if (type !== 'textarea') input.type = type;
      input.value = value;
      for (const [k, v] of Object.entries(attrs)) {
        input.setAttribute(k, String(v));
      }
      wrap.appendChild(lbl);
      wrap.appendChild(input);
      formGrid.appendChild(wrap);
      return input;
    }

    const inputBatch = makeInputField('Tối đa / đợt (1-2000)', 'number', '80', { min: 1, max: 2000 });
    const inputBreakEvery = makeInputField('Nghỉ sau mỗi (lượt)', 'number', '25', { min: 5, max: 100 });
    const inputMinDelay = makeInputField('Nghỉ tối thiểu (giây)', 'number', '3.5', { min: 0.1, max: 60, step: 0.1 });
    const inputMaxDelay = makeInputField('Nghỉ tối đa (giây)', 'number', '7', { min: 0.1, max: 120, step: 0.1 });
    const inputBreakSec = makeInputField('Thời gian nghỉ đợt (giây)', 'number', '20', { min: 5, max: 300 }, true);
    const inputWhitelist = makeInputField(
      'Whitelist (@username giữ lại, cách nhau bởi dấu phẩy hoặc xuống dòng)',
      'textarea',
      '',
      { placeholder: '@id_can_giu_1, @id_can_giu_2' },
      true
    );

    const saveRow = el('div', 'ttuh-row-btns');
    const saveSettingsBtn = el('button', 'ttuh-mini-btn', 'Lưu cài đặt');
    saveSettingsBtn.type = 'button';
    saveRow.appendChild(saveSettingsBtn);

    const configFeedback = el('div', 'ttuh-config-feedback ttuh-hidden', '');

    settingsDetails.appendChild(formGrid);
    settingsDetails.appendChild(saveRow);
    settingsDetails.appendChild(configFeedback);

    const fieldMap = {
      batchLimit: inputBatch,
      minDelaySec: inputMinDelay,
      maxDelaySec: inputMaxDelay,
      breakEvery: inputBreakEvery,
      breakSec: inputBreakSec,
      whitelist: inputWhitelist,
    };

    // Log section
    const logDetails = el('details', 'ttuh-section');
    logDetails.open = true;
    logDetails.appendChild(el('summary', '', 'Nhật ký / Xem trước'));
    const logList = el('div', 'ttuh-log');
    const logEmpty = el('div', 'ttuh-stat-label', 'Chưa có dữ liệu.');
    logList.appendChild(logEmpty);

    const logActions = el('div', 'ttuh-row-btns');
    const exportBtn = el('button', 'ttuh-mini-btn', 'Xuất CSV lịch sử');
    exportBtn.type = 'button';
    const clearBtn = el('button', 'ttuh-mini-btn', 'Xóa lịch sử');
    clearBtn.type = 'button';
    logActions.appendChild(exportBtn);
    logActions.appendChild(clearBtn);

    logDetails.appendChild(logList);
    logDetails.appendChild(logActions);

    body.appendChild(guide);
    body.appendChild(statusEl);
    body.appendChild(statsGrid);
    body.appendChild(actions);
    body.appendChild(settingsDetails);
    body.appendChild(logDetails);

    card.appendChild(header);
    card.appendChild(body);
    container.appendChild(pill);
    container.appendChild(card);
    document.body.appendChild(container);

    function setExpanded(expanded) {
      if (expanded) {
        pill.classList.add('ttuh-hidden');
        card.classList.remove('ttuh-hidden');
      } else {
        card.classList.add('ttuh-hidden');
        pill.classList.remove('ttuh-hidden');
      }
    }

    function toggle() {
      setExpanded(card.classList.contains('ttuh-hidden'));
    }

    pill.addEventListener('click', () => setExpanded(true));
    minimizeBtn.addEventListener('click', () => setExpanded(false));

    function readSettingsForm() {
      return {
        batchLimit: Number(inputBatch.value),
        minDelaySec: Number(inputMinDelay.value),
        maxDelaySec: Number(inputMaxDelay.value),
        breakEvery: Number(inputBreakEvery.value),
        breakSec: Number(inputBreakSec.value),
        whitelist: inputWhitelist.value,
      };
    }

    function applySettingsToForm(settings) {
      inputBatch.value = String(settings.batchLimit);
      inputMinDelay.value = String(settings.minDelaySec);
      inputMaxDelay.value = String(settings.maxDelaySec);
      inputBreakEvery.value = String(settings.breakEvery);
      inputBreakSec.value = String(settings.breakSec);
      inputWhitelist.value = settings.whitelist || '';
    }

    function setRunning(running) {
      dryRunBtn.disabled = running;
      startBtn.disabled = running;
      stopBtn.disabled = !running;
      inputBatch.disabled = running;
      inputMinDelay.disabled = running;
      inputMaxDelay.disabled = running;
      inputBreakEvery.disabled = running;
      inputBreakSec.disabled = running;
      inputWhitelist.disabled = running;
      saveSettingsBtn.disabled = running;
    }

    function setStatus(text, tone = 'info') {
      statusEl.textContent = text;
      statusEl.className = 'ttuh-status' + (tone === 'warn' ? ' warn' : tone === 'danger' ? ' danger' : '');
    }

    function updateStats({ scanned, mutual, whitelist, targets, batchUnfollowed, totalUnfollowed }) {
      if (scanned !== undefined) statScanned.textContent = String(scanned);
      if (mutual !== undefined) statMutual.textContent = String(mutual);
      if (whitelist !== undefined) statWhitelist.textContent = String(whitelist);
      if (targets !== undefined) statTargets.textContent = String(targets);
      if (batchUnfollowed !== undefined) statBatch.textContent = String(batchUnfollowed);
      if (totalUnfollowed !== undefined) statTotal.textContent = String(totalUnfollowed);
    }

    function appendLog(username, badgeText, badgeType) {
      if (logEmpty.parentNode === logList) {
        logList.removeChild(logEmpty);
      }
      const item = el('div', 'ttuh-log-item');
      const label = el('span', '', username ? '@' + username : '(unknown)');
      const badge = el('span', 'ttuh-badge ' + (badgeType || 'skip'), badgeText);
      item.appendChild(label);
      item.appendChild(badge);
      logList.insertBefore(item, logList.firstChild);
      while (logList.children.length > 120) {
        logList.removeChild(logList.lastChild);
      }
    }

    function clearLogView() {
      logList.textContent = '';
      logList.appendChild(logEmpty);
    }

    dryRunBtn.addEventListener('click', () => onDryRun(readSettingsForm()));
    startBtn.addEventListener('click', () => onStartUnfollow(readSettingsForm()));
    stopBtn.addEventListener('click', () => onStop());
    saveSettingsBtn.addEventListener('click', () => onSaveSettings(readSettingsForm()));
    exportBtn.addEventListener('click', () => onExportCsv());
    clearBtn.addEventListener('click', () => {
      if (window.confirm('Bạn có chắc muốn xóa toàn bộ lịch sử đã lưu không?')) {
        onClearHistory();
      }
    });

    function setConfigFeedback({ errors = [], warnings = [], invalidFields = [], okText = '' } = {}) {
      for (const [key, inputEl] of Object.entries(fieldMap)) {
        if (invalidFields.includes(key)) {
          inputEl.classList.add('ttuh-input-error');
        } else {
          inputEl.classList.remove('ttuh-input-error');
        }
      }

      if (errors.length > 0) {
        settingsDetails.open = true;
        configFeedback.textContent = 'Lỗi cấu hình: ' + errors.join(' ');
        configFeedback.className = 'ttuh-config-feedback error';
      } else if (warnings.length > 0) {
        configFeedback.textContent = warnings.join(' ');
        configFeedback.className = 'ttuh-config-feedback warn';
      } else if (okText) {
        configFeedback.textContent = okText;
        configFeedback.className = 'ttuh-config-feedback ok';
      } else {
        configFeedback.textContent = '';
        configFeedback.className = 'ttuh-config-feedback ttuh-hidden';
      }
    }

    return {
      setExpanded,
      toggle,
      applySettingsToForm,
      setRunning,
      setStatus,
      setConfigFeedback,
      updateStats,
      appendLog,
      clearLogView,
    };
  }

  return {
    createFloatingPanel,
    installInputIsolation,
  };
});
