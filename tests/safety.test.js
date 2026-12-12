const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  computeDelayMs,
  shouldTakeBatchBreak,
  detectSecurityChallenge,
  verifyUnfollowTransition,
  recordActionOutcome,
  formatSafetyReason,
} = require('../src/core/safety.js');

describe('computeDelayMs', () => {
  it('computes bounded random delay and enforces 100ms minimum safety floor', () => {
    assert.equal(computeDelayMs({ minDelayMs: 3000, maxDelayMs: 7000, rng: () => 0 }), 3000);
    assert.equal(computeDelayMs({ minDelayMs: 3000, maxDelayMs: 7000, rng: () => 0.9999 }), 7000);
    assert.equal(computeDelayMs({ minDelayMs: 20, maxDelayMs: 50, rng: () => 0 }), 100);
    assert.equal(computeDelayMs({ minDelayMs: 6000, maxDelayMs: 3000, rng: () => 0.5 }), 6000);
  });
});

describe('shouldTakeBatchBreak', () => {
  it('triggers only on positive multiples of breakEvery', () => {
    assert.equal(shouldTakeBatchBreak({ processedInSession: 0, breakEvery: 25 }), false);
    assert.equal(shouldTakeBatchBreak({ processedInSession: 24, breakEvery: 25 }), false);
    assert.equal(shouldTakeBatchBreak({ processedInSession: 25, breakEvery: 25 }), true);
    assert.equal(shouldTakeBatchBreak({ processedInSession: 50, breakEvery: 25 }), true);
    assert.equal(shouldTakeBatchBreak({ processedInSession: 10, breakEvery: 0 }), false);
  });
});

describe('detectSecurityChallenge', () => {
  it('detects TikTok captcha and rate-limit messages in English and Vietnamese', () => {
    assert.equal(detectSecurityChallenge('Drag the slider to fit the puzzle').detected, true);
    assert.equal(detectSecurityChallenge('Verify to continue').detected, true);
    assert.equal(detectSecurityChallenge('You are tapping too fast. Try again later.').detected, true);
    assert.equal(detectSecurityChallenge('Bạn thao tác quá nhanh').detected, true);
    assert.equal(detectSecurityChallenge('Following list 2518 users').detected, false);
    assert.equal(detectSecurityChallenge('{"captchaUrl":"https://example.com"}').detected, false);
  });
});

describe('verifyUnfollowTransition', () => {
  it('succeeds when Following transitions to Follow or Requested', () => {
    assert.deepEqual(
      verifyUnfollowTransition({ beforeLabel: 'Following', afterLabel: 'Follow' }),
      { ok: true, reason: 'transitioned' }
    );
    assert.deepEqual(
      verifyUnfollowTransition({ beforeLabel: 'Đang follow', afterLabel: 'Follow lại' }),
      { ok: true, reason: 'transitioned' }
    );
  });

  it('fails when button remains Following (possible rate-limit)', () => {
    assert.deepEqual(
      verifyUnfollowTransition({ beforeLabel: 'Following', afterLabel: 'Following' }),
      { ok: false, reason: 'button_did_not_change' }
    );
    assert.deepEqual(
      verifyUnfollowTransition({ beforeLabel: 'Following', afterLabel: '' }),
      { ok: false, reason: 'button_missing_after_click' }
    );
  });
});

describe('recordActionOutcome', () => {
  it('triggers auto-stop after consecutive failures reach limit and resets on success', () => {
    let state = { consecutiveFailures: 0 };
    state = recordActionOutcome(state, { ok: false }, 2);
    assert.equal(state.consecutiveFailures, 1);
    assert.equal(state.shouldStop, false);

    state = recordActionOutcome(state, { ok: true }, 2);
    assert.equal(state.consecutiveFailures, 0);
    assert.equal(state.shouldStop, false);

    state = recordActionOutcome(state, { ok: false }, 2);
    state = recordActionOutcome(state, { ok: false }, 2);
    assert.equal(state.consecutiveFailures, 2);
    assert.equal(state.shouldStop, true);
    assert.equal(state.stopReason, 'possible_rate_limit');
  });
});

describe('formatSafetyReason', () => {
  it('maps internal error codes into clear Vietnamese descriptions', () => {
    assert.ok(formatSafetyReason('button_did_not_change').includes('không đổi'));
    assert.ok(formatSafetyReason('captcha_element_visible').includes('CAPTCHA'));
    assert.equal(formatSafetyReason('custom_reason'), 'custom_reason');
  });
});
