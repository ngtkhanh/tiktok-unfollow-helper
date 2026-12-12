(function () {
  const { storage } = globalThis.TikTokHelper || {};
  const totalCountEl = document.getElementById('totalCount');
  const lastRunEl = document.getElementById('lastRun');
  const batchEl = document.getElementById('popupBatch');
  const breakEveryEl = document.getElementById('popupBreakEvery');
  const minDelayEl = document.getElementById('popupMinDelay');
  const maxDelayEl = document.getElementById('popupMaxDelay');
  const breakSecEl = document.getElementById('popupBreakSec');
  const whitelistEl = document.getElementById('popupWhitelist');
  const saveWhitelistBtn = document.getElementById('saveWhitelistBtn');
  const openBtn = document.getElementById('openPanelBtn');
  const feedbackEl = document.getElementById('feedback');

  function applyForm(settings) {
    batchEl.value = String(settings.batchLimit);
    breakEveryEl.value = String(settings.breakEvery);
    minDelayEl.value = String(settings.minDelaySec);
    maxDelayEl.value = String(settings.maxDelaySec);
    breakSecEl.value = String(settings.breakSec);
    whitelistEl.value = settings.whitelist || '';
  }

  async function loadStats() {
    if (!storage) return;
    const store = storage.createStorageAdapter();
    const [state, settings] = await Promise.all([store.loadState(), store.loadSettings()]);
    totalCountEl.textContent = String(state.history.length);
    lastRunEl.textContent = state.lastRunAt
      ? 'Lần chạy gần nhất: ' + new Date(state.lastRunAt).toLocaleString('vi-VN')
      : 'Chưa chạy lần nào';
    applyForm(settings);
  }

  const popupFieldMap = {
    batchLimit: batchEl,
    breakEvery: breakEveryEl,
    minDelaySec: minDelayEl,
    maxDelaySec: maxDelayEl,
    breakSec: breakSecEl,
    whitelist: whitelistEl,
  };

  function setPopupFeedback(text, tone = '') {
    feedbackEl.textContent = text;
    feedbackEl.className = 'hint' + (tone ? ' ' + tone : '');
  }

  saveWhitelistBtn.addEventListener('click', async () => {
    if (!storage) return;
    const raw = {
      batchLimit: Number(batchEl.value),
      breakEvery: Number(breakEveryEl.value),
      minDelaySec: Number(minDelayEl.value),
      maxDelaySec: Number(maxDelayEl.value),
      breakSec: Number(breakSecEl.value),
      whitelist: whitelistEl.value,
    };
    const validation = storage.validateSettings(raw);
    for (const [key, inputEl] of Object.entries(popupFieldMap)) {
      if (validation.invalidFields.includes(key)) {
        inputEl.classList.add('input-error');
      } else {
        inputEl.classList.remove('input-error');
      }
    }
    if (!validation.ok) {
      setPopupFeedback('Lỗi cấu hình: ' + validation.errors.join(' '), 'error');
      return;
    }

    try {
      const store = storage.createStorageAdapter();
      const saved = await store.saveSettings(validation.settings);
      applyForm(saved);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id && tab.url && tab.url.startsWith('https://www.tiktok.com/')) {
        chrome.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED' }).catch(() => {});
      }
      if (validation.warnings.length > 0) {
        setPopupFeedback('Đã lưu! ' + validation.warnings.join(' '), 'warn');
      } else {
        setPopupFeedback('Đã lưu cài đặt & Whitelist!', 'ok');
      }
    } catch (err) {
      setPopupFeedback('Không lưu được cài đặt: ' + (err && err.message ? err.message : String(err)), 'error');
    }
  });

  openBtn.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) return;

      if (tab.url && tab.url.startsWith('https://www.tiktok.com/')) {
        await chrome.tabs.sendMessage(tab.id, { type: 'OPEN_PANEL' });
        window.close();
      } else {
        await chrome.tabs.create({ url: 'https://www.tiktok.com/' });
        window.close();
      }
    } catch (err) {
      feedbackEl.textContent = 'Hãy tải lại tab TikTok (F5) rồi thử lại.';
    }
  });

  loadStats();
})();
