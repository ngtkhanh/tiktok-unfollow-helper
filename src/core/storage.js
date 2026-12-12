(function (root, factory) {
  let classifier = root.TikTokHelper && root.TikTokHelper.classifier;
  if (!classifier && typeof require === 'function') {
    classifier = require('./classifier.js');
  }
  const api = factory(classifier);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TikTokHelper = root.TikTokHelper || {};
  root.TikTokHelper.storage = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (classifier) {
  const SETTINGS_KEY = 'tt_unfollow_settings_v1';
  const STATE_KEY = 'tt_unfollow_state_v1';

  const DEFAULT_SETTINGS = Object.freeze({
    batchLimit: 80,
    minDelaySec: 3.5,
    maxDelaySec: 7,
    breakEvery: 25,
    breakSec: 20,
    whitelist: '',
  });

  const DEFAULT_STATE = Object.freeze({
    history: [],
    lastRunAt: null,
  });

  function clampNumber(val, fallback, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  /**
   * Normalizes and clamps user settings to safe operational bounds.
   */
  function sanitizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const batchLimit = Math.round(clampNumber(src.batchLimit, DEFAULT_SETTINGS.batchLimit, 1, 2000));
    const minDelaySec = clampNumber(src.minDelaySec, DEFAULT_SETTINGS.minDelaySec, 0.1, 60);
    const maxDelaySec = clampNumber(src.maxDelaySec, DEFAULT_SETTINGS.maxDelaySec, minDelaySec, 120);
    const breakEvery = Math.round(clampNumber(src.breakEvery, DEFAULT_SETTINGS.breakEvery, 5, 100));
    const breakSec = Math.round(clampNumber(src.breakSec, DEFAULT_SETTINGS.breakSec, 5, 300));
    const whitelist = typeof src.whitelist === 'string' ? src.whitelist : DEFAULT_SETTINGS.whitelist;

    return {
      batchLimit,
      minDelaySec,
      maxDelaySec,
      breakEvery,
      breakSec,
      whitelist,
    };
  }

  /**
   * Validates raw user settings without silently discarding invalid values.
   * Returns specific field errors, non-blocking warnings, and sanitized fallback settings.
   */
  function validateSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const errors = [];
    const warnings = [];
    const invalidFields = [];

    const batch = Number(src.batchLimit);
    if (!Number.isFinite(batch) || !Number.isInteger(batch) || batch < 1 || batch > 2000) {
      errors.push('Tối đa / đợt phải là số nguyên từ 1 đến 2000.');
      invalidFields.push('batchLimit');
    }

    const minDelay = Number(src.minDelaySec);
    if (!Number.isFinite(minDelay) || minDelay < 0.1 || minDelay > 60) {
      errors.push('Nghỉ tối thiểu phải từ 0.1 đến 60 giây.');
      invalidFields.push('minDelaySec');
    }

    const maxDelay = Number(src.maxDelaySec);
    if (!Number.isFinite(maxDelay) || maxDelay < 0.1 || maxDelay > 120) {
      errors.push('Nghỉ tối đa phải từ 0.1 đến 120 giây.');
      invalidFields.push('maxDelaySec');
    } else if (Number.isFinite(minDelay) && minDelay >= 0.1 && maxDelay < minDelay) {
      errors.push('Nghỉ tối đa (' + maxDelay + 's) không được nhỏ hơn Nghỉ tối thiểu (' + minDelay + 's).');
      invalidFields.push('maxDelaySec');
    }

    const breakEvery = Number(src.breakEvery);
    if (!Number.isFinite(breakEvery) || !Number.isInteger(breakEvery) || breakEvery < 5 || breakEvery > 100) {
      errors.push('Nghỉ sau mỗi phải là số nguyên từ 5 đến 100 lượt.');
      invalidFields.push('breakEvery');
    }

    const breakSec = Number(src.breakSec);
    if (!Number.isFinite(breakSec) || !Number.isInteger(breakSec) || breakSec < 5 || breakSec > 300) {
      errors.push('Thời gian nghỉ giải lao đợt phải là số nguyên từ 5 đến 300 giây.');
      invalidFields.push('breakSec');
    }

    const whitelistText = typeof src.whitelist === 'string' ? src.whitelist : '';
    if (whitelistText.trim()) {
      const tokens = whitelistText.split(/[\s,;]+/).filter(Boolean);
      const invalidTokens = [];
      for (const token of tokens) {
        const isUrl = /^https?:\/\//i.test(token);
        if (isUrl && !/tiktok\.com\/@[^/?#\s]+/i.test(token)) {
          invalidTokens.push(token);
          continue;
        }
        const normalized = classifier.normalizeUsername(token);
        if (!normalized || !/^[a-z0-9._]{1,64}$/.test(normalized)) {
          invalidTokens.push(token);
        }
      }
      if (invalidTokens.length > 0) {
        warnings.push('Whitelist có mục lạ (không giống @username TikTok): ' + invalidTokens.slice(0, 3).join(', '));
      }
    }

    if (errors.length === 0) {
      if (minDelay < 1) {
        warnings.push('Lưu ý: Nghỉ tối thiểu dưới 1s chạy rất nhanh, dễ chạm giới hạn tốc độ TikTok hơn.');
      } else if (minDelay < 2) {
        warnings.push('Lưu ý: Nghỉ tối thiểu dưới 2s dễ bị TikTok giới hạn tốc độ hơn.');
      }
      if (batch > 150) {
        warnings.push('Lưu ý: Chạy hơn 150 tài khoản/đợt tăng rủi ro tạm chặn unfollow.');
      }
    }

    return {
      ok: errors.length === 0,
      errors,
      warnings,
      invalidFields,
      settings: sanitizeSettings(src),
    };
  }

  /**
   * Appends or updates history entries deduplicated by normalized username.
   */
  function appendHistoryEntries(existingHistory, newEntries) {
    const byUser = new Map();
    const list = Array.isArray(existingHistory) ? existingHistory : [];
    for (const item of list) {
      const uname = classifier.normalizeUsername(item && item.username);
      if (!uname) continue;
      byUser.set(uname, {
        username: uname,
        displayName: typeof item.displayName === 'string' ? item.displayName : uname,
        status: item.status || 'unfollowed',
        timestamp: item.timestamp || new Date().toISOString(),
      });
    }

    for (const item of Array.isArray(newEntries) ? newEntries : []) {
      const uname = classifier.normalizeUsername(item && item.username);
      if (!uname) continue;
      byUser.set(uname, {
        username: uname,
        displayName: typeof item.displayName === 'string' && item.displayName.trim() ? item.displayName.trim() : uname,
        status: item.status || 'unfollowed',
        timestamp: item.timestamp || new Date().toISOString(),
      });
    }

    return Array.from(byUser.values());
  }

  function toContextError(err) {
    const msg = err && err.message ? err.message : String(err || '');
    if (/invalidated/i.test(msg)) {
      const wrapped = new Error('Extension vừa được reload. Hãy bấm F5 tải lại tab TikTok.');
      wrapped.code = 'CONTEXT_INVALIDATED';
      return wrapped;
    }
    return err;
  }

  /**
   * Creates a persistence adapter backed by chrome.storage.local (or an injected storage area).
   */
  function createStorageAdapter(storageArea) {
    const usesChromeStorage = !storageArea;
    const area =
      storageArea ||
      (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
        ? chrome.storage.local
        : null);

    function assertActiveContext() {
      if (usesChromeStorage && typeof chrome !== 'undefined' && chrome.runtime && !chrome.runtime.id) {
        const err = new Error('Extension vừa được reload. Hãy bấm F5 tải lại tab TikTok.');
        err.code = 'CONTEXT_INVALIDATED';
        throw err;
      }
    }

    async function getKey(key) {
      assertActiveContext();
      if (!area) return undefined;
      try {
        const result = await area.get([key]);
        return result ? result[key] : undefined;
      } catch (err) {
        throw toContextError(err);
      }
    }

    async function setKey(key, value) {
      assertActiveContext();
      if (!area) return;
      try {
        await area.set({ [key]: value });
      } catch (err) {
        throw toContextError(err);
      }
    }

    async function loadSettings() {
      const stored = await getKey(SETTINGS_KEY);
      return sanitizeSettings(stored);
    }

    async function saveSettings(settings) {
      const clean = sanitizeSettings(settings);
      await setKey(SETTINGS_KEY, clean);
      return clean;
    }

    async function loadState() {
      const stored = await getKey(STATE_KEY);
      if (!stored || typeof stored !== 'object') {
        return { history: [], lastRunAt: null };
      }
      return {
        history: Array.isArray(stored.history) ? stored.history : [],
        lastRunAt: stored.lastRunAt || null,
      };
    }

    async function recordUnfollowed({ username, displayName, status = 'unfollowed' }) {
      const current = await loadState();
      const now = new Date().toISOString();
      const nextHistory = appendHistoryEntries(current.history, [
        { username, displayName, status, timestamp: now },
      ]);
      const nextState = {
        history: nextHistory,
        lastRunAt: now,
      };
      await setKey(STATE_KEY, nextState);
      return nextState;
    }

    async function clearHistory() {
      const nextState = { history: [], lastRunAt: null };
      await setKey(STATE_KEY, nextState);
      return nextState;
    }

    return {
      loadSettings,
      saveSettings,
      loadState,
      recordUnfollowed,
      clearHistory,
    };
  }

  return {
    SETTINGS_KEY,
    STATE_KEY,
    DEFAULT_SETTINGS,
    DEFAULT_STATE,
    sanitizeSettings,
    validateSettings,
    appendHistoryEntries,
    createStorageAdapter,
  };
});
