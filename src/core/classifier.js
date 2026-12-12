(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TikTokHelper = root.TikTokHelper || {};
  root.TikTokHelper.classifier = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  const MUTUAL_LABELS = new Set(['friends', 'bạn bè', 'follow back', 'follow lại']);
  const UNFOLLOW_TARGET_LABELS = new Set(['following', 'đang follow']);
  const ALREADY_UNFOLLOWED_LABELS = new Set(['follow']);
  const REQUESTED_LABELS = new Set(['requested', 'đã yêu cầu']);

  /**
   * Normalizes a TikTok username or profile URL path into lowercase handle without '@'.
   * @param {string | null | undefined} raw
   * @returns {string}
   */
  function normalizeUsername(raw) {
    if (typeof raw !== 'string') return '';
    let value = raw.trim();
    if (!value) return '';

    // Extract @handle from a full URL or path if present.
    const atMatch = value.match(/@([^/?#\s]+)/);
    if (atMatch && atMatch[1]) {
      value = atMatch[1];
    } else {
      value = value.replace(/^\/+|\/+$/g, '').replace(/^@+/, '');
    }

    return value.trim().toLowerCase();
  }

  /**
   * Parses whitespace/comma/newline separated handles or profile URLs into a Set.
   * @param {string | null | undefined} text
   * @returns {Set<string>}
   */
  function parseWhitelist(text) {
    const result = new Set();
    if (typeof text !== 'string' || !text.trim()) return result;

    const tokens = text.split(/[\s,;]+/);
    for (const token of tokens) {
      const normalized = normalizeUsername(token);
      if (normalized) result.add(normalized);
    }
    return result;
  }

  function normalizeLabel(text) {
    if (typeof text !== 'string') return '';
    return text.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /**
   * Classifies whether a Following-list row should be kept, unfollowed, or skipped.
   * Defaults to 'skip' whenever labels are ambiguous or username is missing with an active whitelist.
   */
  function classifyAccountButton({ buttonText, ariaLabel, username, whitelistSet }) {
    const normalizedUsername = normalizeUsername(username);
    const label = normalizeLabel(buttonText) || normalizeLabel(ariaLabel);
    const activeWhitelist = whitelistSet instanceof Set ? whitelistSet : new Set();

    if (MUTUAL_LABELS.has(label)) {
      return { action: 'keep', reason: 'mutual', normalizedUsername };
    }

    if (ALREADY_UNFOLLOWED_LABELS.has(label)) {
      return { action: 'skip', reason: 'already_unfollowed', normalizedUsername };
    }

    if (REQUESTED_LABELS.has(label)) {
      return { action: 'skip', reason: 'requested', normalizedUsername };
    }

    if (UNFOLLOW_TARGET_LABELS.has(label)) {
      if (activeWhitelist.size > 0 && !normalizedUsername) {
        return { action: 'skip', reason: 'missing_username_with_whitelist', normalizedUsername };
      }
      if (normalizedUsername && activeWhitelist.has(normalizedUsername)) {
        return { action: 'keep', reason: 'whitelisted', normalizedUsername };
      }
      return { action: 'unfollow', reason: 'non_mutual', normalizedUsername };
    }

    return { action: 'skip', reason: 'unknown_label', normalizedUsername };
  }

  return {
    MUTUAL_LABELS,
    UNFOLLOW_TARGET_LABELS,
    normalizeUsername,
    parseWhitelist,
    classifyAccountButton,
  };
});
