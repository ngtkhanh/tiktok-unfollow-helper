const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  validateSettings,
  appendHistoryEntries,
  createStorageAdapter,
} = require('../src/core/storage.js');

describe('sanitizeSettings', () => {
  it('enforces safe floors and corrects inverted delay bounds', () => {
    const clean = sanitizeSettings({
      batchLimit: 2500,
      minDelaySec: 0.01,
      maxDelaySec: 0.05,
      breakEvery: 1,
      breakSec: 2,
      whitelist: '@keepme',
    });
    assert.equal(clean.batchLimit, 2000);
    assert.equal(clean.minDelaySec, 0.1);
    assert.equal(clean.maxDelaySec, 0.1);
    assert.equal(clean.breakEvery, 5);
    assert.equal(clean.breakSec, 5);
    assert.equal(clean.whitelist, '@keepme');
  });

  it('fills defaults for missing fields', () => {
    assert.deepEqual(sanitizeSettings({}), DEFAULT_SETTINGS);
  });
});

describe('validateSettings', () => {
  it('returns specific errors for out-of-range or inverted delay config', () => {
    const res = validateSettings({
      batchLimit: 2500,
      minDelaySec: 0.01,
      maxDelaySec: 0.02,
      breakEvery: 2,
      breakSec: 1,
      whitelist: '@ok_user',
    });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('Tối đa / đợt')));
    assert.ok(res.errors.some((e) => e.includes('Nghỉ tối thiểu')));
    assert.ok(res.errors.some((e) => e.includes('Nghỉ tối đa')));
    assert.ok(res.errors.some((e) => e.includes('Nghỉ sau mỗi')));
    assert.ok(res.errors.some((e) => e.includes('Thời gian nghỉ')));
  });

  it('returns error when maxDelaySec is smaller than minDelaySec', () => {
    const res = validateSettings({
      batchLimit: 80,
      minDelaySec: 5,
      maxDelaySec: 3,
      breakEvery: 25,
      breakSec: 20,
      whitelist: '',
    });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('nhỏ hơn Nghỉ tối thiểu')));
  });

  it('accepts fast config (0.1s) and batchLimit up to 2000 with a risk warning', () => {
    const res = validateSettings({
      batchLimit: 2000,
      minDelaySec: 0.1,
      maxDelaySec: 0.3,
      breakEvery: 25,
      breakSec: 20,
      whitelist: '@alice',
    });
    assert.equal(res.ok, true);
    assert.equal(res.errors.length, 0);
    assert.ok(res.warnings.length > 0);
  });
});

describe('appendHistoryEntries', () => {
  it('deduplicates by normalized username and updates timestamp/status', () => {
    const first = appendHistoryEntries([], [
      { username: 'Alice', displayName: 'Alice A', status: 'unfollowed', timestamp: '2026-12-12T00:00:00Z' },
    ]);
    const second = appendHistoryEntries(first, [
      { username: '@alice', displayName: 'Alice A', status: 'unfollowed', timestamp: '2026-12-12T01:00:00Z' },
      { username: 'bob', displayName: 'Bob', status: 'unfollowed', timestamp: '2026-12-12T01:05:00Z' },
    ]);
    assert.equal(second.length, 2);
    assert.equal(second[0].username, 'alice');
    assert.equal(second[0].timestamp, '2026-12-12T01:00:00Z');
  });
});

describe('createStorageAdapter', () => {
  it('saves and loads settings and history via provided async area', async () => {
    const backing = {};
    const fakeArea = {
      async get(keys) {
        const res = {};
        for (const k of Array.isArray(keys) ? keys : [keys]) {
          if (k in backing) res[k] = backing[k];
        }
        return res;
      },
      async set(obj) {
        Object.assign(backing, obj);
      },
    };
    const store = createStorageAdapter(fakeArea);
    await store.saveSettings({ batchLimit: 60, minDelaySec: 4, maxDelaySec: 8 });
    const loaded = await store.loadSettings();
    assert.equal(loaded.batchLimit, 60);
    assert.equal(loaded.minDelaySec, 4);

    await store.recordUnfollowed({ username: 'user_x', displayName: 'User X' });
    const state = await store.loadState();
    assert.equal(state.history.length, 1);
    assert.equal(state.history[0].username, 'user_x');
  });

  it('throws a friendly ContextInvalidated error when extension runtime is invalidated', async () => {
    const brokenArea = {
      async get() {
        throw new Error('Extension context invalidated.');
      },
      async set() {
        throw new Error('Extension context invalidated.');
      },
    };
    const store = createStorageAdapter(brokenArea);
    await assert.rejects(() => store.loadSettings(), (err) => err && err.code === 'CONTEXT_INVALIDATED');
  });
});
