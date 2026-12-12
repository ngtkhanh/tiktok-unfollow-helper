(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TikTokHelper = root.TikTokHelper || {};
  root.TikTokHelper.safety = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  const MIN_SAFETY_DELAY_MS = 100;
  const CHALLENGE_PATTERNS = [
    'verify to continue',
    'drag the slider',
    'fit the puzzle',
    'complete the puzzle',
    'security verification',
    'too fast',
    'tapping too fast',
    'try again later',
    "couldn't unfollow",
    'temporarily blocked',
    'bạn thao tác quá nhanh',
    'thao tác quá nhanh',
    'xác minh để tiếp tục',
    'kéo thanh trượt',
  ];
  const POST_UNFOLLOW_LABELS = new Set(['follow', 'follow back', 'follow lại', 'requested', 'đã yêu cầu']);
  const STILL_FOLLOWING_LABELS = new Set(['following', 'đang follow']);

  /**
   * Computes a bounded random delay with a hard 1500ms safety floor.
   */
  function computeDelayMs({ minDelayMs, maxDelayMs, rng = Math.random }) {
    const safeMin = Math.max(MIN_SAFETY_DELAY_MS, Number(minDelayMs) || MIN_SAFETY_DELAY_MS);
    const safeMax = Math.max(safeMin, Number(maxDelayMs) || safeMin);
    const roll = Math.min(0.999999, Math.max(0, Number(rng()) || 0));
    return Math.round(safeMin + (safeMax - safeMin) * roll);
  }

  /**
   * Returns true when the session has completed a positive multiple of breakEvery actions.
   */
  function shouldTakeBatchBreak({ processedInSession, breakEvery }) {
    const count = Number(processedInSession) || 0;
    const interval = Number(breakEvery) || 0;
    return count > 0 && interval > 0 && count % interval === 0;
  }

  /**
   * Checks visible page text for CAPTCHA or TikTok rate-limit warnings.
   */
  function detectSecurityChallenge(pageText) {
    if (typeof pageText !== 'string' || !pageText.trim()) {
      return { detected: false, reason: null };
    }
    const lower = pageText.toLowerCase();
    for (const pattern of CHALLENGE_PATTERNS) {
      if (lower.includes(pattern)) {
        return { detected: true, reason: pattern };
      }
    }
    return { detected: false, reason: null };
  }

  /**
   * Verifies that clicking an unfollow button changed its visible state.
   */
  function verifyUnfollowTransition({ beforeLabel, afterLabel }) {
    const after = typeof afterLabel === 'string' ? afterLabel.replace(/\s+/g, ' ').trim().toLowerCase() : '';
    if (!after) {
      return { ok: false, reason: 'button_missing_after_click' };
    }
    if (POST_UNFOLLOW_LABELS.has(after)) {
      return { ok: true, reason: 'transitioned' };
    }
    if (STILL_FOLLOWING_LABELS.has(after)) {
      return { ok: false, reason: 'button_did_not_change' };
    }
    return { ok: false, reason: 'unexpected_post_click_label' };
  }

  /**
   * Tracks consecutive unfollow failures and requests auto-stop on repeated failures.
   */
  function recordActionOutcome(state, outcome, maxConsecutiveFailures = 2) {
    const prevFailures = Number(state?.consecutiveFailures) || 0;
    if (outcome && outcome.ok) {
      return {
        consecutiveFailures: 0,
        shouldStop: false,
        stopReason: null,
      };
    }

    const nextFailures = prevFailures + 1;
    const limit = Math.max(1, Number(maxConsecutiveFailures) || 2);
    const shouldStop = nextFailures >= limit;
    return {
      consecutiveFailures: nextFailures,
      shouldStop,
      stopReason: shouldStop ? 'possible_rate_limit' : null,
    };
  }

  const REASON_MESSAGES = {
    button_did_not_change: 'Nút không đổi trạng thái sau khi bấm (nghi bị giới hạn tốc độ)',
    button_missing_after_click: 'Không tìm thấy lại nút sau khi bấm',
    unexpected_post_click_label: 'Trạng thái nút sau khi bấm bất thường',
    missing_button: 'Không tìm thấy nút thao tác trên dòng này',
    missing_username_with_whitelist: 'Không đọc được @username khi đang bật Whitelist',
    unknown_label: 'Nhãn nút lạ, bỏ qua để an toàn',
    captcha_element_visible: 'Phát hiện khung xác minh CAPTCHA trên màn hình',
    possible_rate_limit: 'Nghi ngờ TikTok đang giới hạn thao tác',
  };

  /**
   * Maps internal safety/DOM reason codes into readable Vietnamese messages.
   */
  function formatSafetyReason(reason) {
    if (!reason) return 'Không rõ nguyên nhân';
    return REASON_MESSAGES[reason] || String(reason);
  }

  return {
    MIN_SAFETY_DELAY_MS,
    computeDelayMs,
    shouldTakeBatchBreak,
    detectSecurityChallenge,
    verifyUnfollowTransition,
    recordActionOutcome,
    formatSafetyReason,
  };
});
