(function (root, factory) {
  let classifier = root.TikTokHelper && root.TikTokHelper.classifier;
  let safety = root.TikTokHelper && root.TikTokHelper.safety;
  if (!classifier && typeof require === 'function') {
    classifier = require('../core/classifier.js');
  }
  if (!safety && typeof require === 'function') {
    safety = require('../core/safety.js');
  }
  const api = factory(classifier, safety);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TikTokHelper = root.TikTokHelper || {};
  root.TikTokHelper.dom = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (classifier, safety) {
  const KNOWN_BUTTON_WORDS = new Set([
    'following',
    'friends',
    'follow',
    'follow back',
    'requested',
    'đang follow',
    'bạn bè',
    'follow lại',
    'đã yêu cầu',
  ]);

  function normalizeText(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  }

  function extractUsernameFromLinks(links) {
    for (const link of links || []) {
      const href = link && typeof link.getAttribute === 'function' ? link.getAttribute('href') : '';
      const norm = classifier.normalizeUsername(href);
      if (norm) return norm;
    }
    return '';
  }

  function extractDisplayName(rowEl, username) {
    if (!rowEl || typeof rowEl.querySelectorAll !== 'function') return username;
    const links = rowEl.querySelectorAll('a[href*="/@"]');
    for (const link of links) {
      const text = normalizeText(link.textContent);
      if (text && classifier.normalizeUsername(text) !== username) {
        return text;
      }
    }
    return username;
  }

  function findRowContainerForButton(button, modal) {
    let cursor = button ? button.parentElement : null;
    for (let depth = 0; depth < 6 && cursor && cursor !== modal; depth++) {
      const links = cursor.querySelectorAll ? cursor.querySelectorAll('a[href*="/@"]') : [];
      if (links.length > 0) {
        const distinctUsers = new Set();
        for (const link of links) {
          const uname = classifier.normalizeUsername(link.getAttribute('href'));
          if (uname) distinctUsers.add(uname);
        }
        // A user row encloses exactly one user profile handle.
        if (distinctUsers.size === 1) {
          return { rowEl: cursor, username: Array.from(distinctUsers)[0] };
        }
        if (distinctUsers.size > 1) {
          return null;
        }
      }
      cursor = cursor.parentElement;
    }
    return null;
  }

  /**
   * Extracts deduplicated user rows from an open TikTok Following dialog.
   */
  function extractAccountRows(modal) {
    if (!modal || typeof modal.querySelectorAll !== 'function') return [];
    const buttons = modal.querySelectorAll('button');
    const seenUsers = new Set();
    const rows = [];

    for (const button of buttons) {
      const buttonText = normalizeText(button.textContent);
      const ariaLabel = button.getAttribute ? normalizeText(button.getAttribute('aria-label')) : '';
      const lowerBtn = (buttonText || ariaLabel).toLowerCase();
      const dataE2e = button.getAttribute ? normalizeText(button.getAttribute('data-e2e')) : '';

      if (!KNOWN_BUTTON_WORDS.has(lowerBtn) && dataE2e !== 'follow-button') {
        continue;
      }

      const found = findRowContainerForButton(button, modal);
      if (!found || !found.username || seenUsers.has(found.username)) {
        continue;
      }

      seenUsers.add(found.username);
      rows.push({
        element: found.rowEl,
        username: found.username,
        displayName: extractDisplayName(found.rowEl, found.username),
        button,
        buttonText,
        ariaLabel,
      });
    }

    return rows;
  }

  /**
   * Finds the active TikTok dialog/modal that contains Following-list rows.
   */
  function findFollowingModal(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    const dialogs = Array.from(doc.querySelectorAll('[role="dialog"]'));
    for (let i = dialogs.length - 1; i >= 0; i--) {
      const dialog = dialogs[i];
      if (extractAccountRows(dialog).length > 0) {
        return dialog;
      }
    }
    return null;
  }

  function isScrollableElement(el, strictOverflow = true) {
    if (!el || !(el.scrollHeight > el.clientHeight + 20)) return false;
    if (strictOverflow && typeof getComputedStyle === 'function') {
      const style = getComputedStyle(el);
      const overflowY = style && style.overflowY ? style.overflowY : '';
      return overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
    }
    return true;
  }

  /**
   * Finds the scrollable container wrapping user rows inside the modal.
   */
  function findScrollContainer(modal, rows) {
    if (!modal) return null;
    const sampleRow = Array.isArray(rows) && rows.length > 0 ? rows[rows.length - 1].element : null;

    for (const strict of [true, false]) {
      let cursor = sampleRow ? sampleRow.parentElement : null;
      while (cursor && cursor !== modal.parentElement) {
        if (isScrollableElement(cursor, strict)) {
          return cursor;
        }
        cursor = cursor.parentElement;
      }

      const candidates = modal.querySelectorAll ? Array.from(modal.querySelectorAll('div')) : [];
      for (const div of candidates) {
        if (isScrollableElement(div, strict)) {
          return div;
        }
      }
    }
    return modal;
  }

  function scrollModalDown(scrollEl, stepPx = 650) {
    if (!scrollEl) return { scrolled: false, atBottom: true };
    const before = scrollEl.scrollTop || 0;
    const maxScroll = Math.max(0, (scrollEl.scrollHeight || 0) - (scrollEl.clientHeight || 0));
    const nextTop = Math.min(maxScroll, before + stepPx);
    scrollEl.scrollTop = nextTop;
    const after = scrollEl.scrollTop || nextTop;
    if (typeof scrollEl.dispatchEvent === 'function') {
      const evt = typeof Event === 'function' ? new Event('scroll', { bubbles: true }) : { type: 'scroll' };
      scrollEl.dispatchEvent(evt);
    }
    const atBottom = after >= maxScroll - 8;
    return {
      scrolled: after > before,
      atBottom,
    };
  }

  /**
   * Scrolls the Following modal using both container scrollTop and scrollIntoView on the last row.
   */
  function scrollToLoadMore(modal, rows, stepPx = 650) {
    const scrollEl = findScrollContainer(modal, rows);
    const lastRowEl = Array.isArray(rows) && rows.length > 0 ? rows[rows.length - 1].element : null;
    const beforeTop =
      lastRowEl && typeof lastRowEl.getBoundingClientRect === 'function'
        ? lastRowEl.getBoundingClientRect().top
        : null;

    const info = scrollModalDown(scrollEl, stepPx);

    let viewMoved = false;
    if (lastRowEl && typeof lastRowEl.scrollIntoView === 'function') {
      lastRowEl.scrollIntoView({ block: 'end', behavior: 'smooth' });
      if (beforeTop !== null && typeof lastRowEl.getBoundingClientRect === 'function') {
        viewMoved = lastRowEl.getBoundingClientRect().top < beforeTop - 2;
      } else {
        viewMoved = true;
      }
    }

    return {
      scrolled: info.scrolled || viewMoved,
      atBottom: info.atBottom && !viewMoved,
    };
  }

  function isInsideHelperPanel(el) {
    let cursor = el;
    while (cursor) {
      if (cursor.id === 'tt-unfollow-helper-root' || (cursor.attrs && cursor.attrs.id === 'tt-unfollow-helper-root')) {
        return true;
      }
      cursor = cursor.parentElement;
    }
    return false;
  }

  function isElementVisible(el) {
    if (!el || isInsideHelperPanel(el)) return false;
    if (typeof getComputedStyle === 'function') {
      const style = getComputedStyle(el);
      if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) {
        return false;
      }
    }
    if (typeof el.getBoundingClientRect === 'function') {
      const rect = el.getBoundingClientRect();
      return rect.width >= 80 && rect.height >= 60;
    }
    return true;
  }

  function getReadableText(el) {
    if (!el || isInsideHelperPanel(el)) return '';
    if (typeof el.innerText === 'string') return el.innerText;
    return '';
  }

  function hasVisibleCaptcha(doc) {
    if (!doc) return { detected: false, reason: null };
    const captchaNodes = doc.querySelectorAll
      ? doc.querySelectorAll('[id*="captcha"], [class*="captcha"], iframe[src*="captcha"]')
      : [];
    for (const node of captchaNodes) {
      if (isElementVisible(node)) {
        return { detected: true, reason: 'captcha_element_visible' };
      }
    }

    const overlaySelectors = '[role="dialog"], [role="alert"], [role="status"]';
    const overlays = doc.querySelectorAll ? doc.querySelectorAll(overlaySelectors) : [];
    for (const overlay of overlays) {
      if (isInsideHelperPanel(overlay)) continue;
      // Ignore the Following user list dialog itself unless it has no user rows (challenge overlay).
      if (overlay.getAttribute && overlay.getAttribute('role') === 'dialog' && extractAccountRows(overlay).length > 0) {
        continue;
      }
      const check = safety.detectSecurityChallenge(getReadableText(overlay));
      if (check.detected) return check;
    }

    return { detected: false, reason: null };
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function findSecondaryConfirmUnfollowButton(doc, excludeButton) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    const dialogs = Array.from(doc.querySelectorAll('[role="dialog"]'));
    for (let i = dialogs.length - 1; i >= 0; i--) {
      const dialog = dialogs[i];
      const buttons = dialog.querySelectorAll('button');
      for (const btn of buttons) {
        if (btn === excludeButton) continue;
        const label = normalizeText(btn.textContent).toLowerCase();
        if (label === 'unfollow' || label === 'hủy follow') {
          return btn;
        }
      }
    }
    return null;
  }

  /**
   * Clicks the unfollow button on a row, handles optional confirm dialog, and polls fast for label transition.
   */
  async function clickAndVerifyUnfollow(
    row,
    doc,
    { confirmWaitMs = 90, maxPollWaitMs = 900, pollIntervalMs = 70 } = {}
  ) {
    if (!row || !row.button) {
      return { ok: false, reason: 'missing_button' };
    }

    if (typeof row.button.scrollIntoView === 'function') {
      row.button.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }

    row.button.click();
    await sleep(confirmWaitMs);

    const confirmBtn = findSecondaryConfirmUnfollowButton(doc, row.button);
    if (confirmBtn) {
      confirmBtn.click();
      await sleep(confirmWaitMs);
    }

    const deadline = Date.now() + maxPollWaitMs;
    while (true) {
      const refreshedBtn =
        row.element && typeof row.element.querySelector === 'function'
          ? row.element.querySelector('button[data-e2e="follow-button"]') || row.element.querySelector('button')
          : row.button;

      const afterLabel = refreshedBtn ? normalizeText(refreshedBtn.textContent) : '';
      const outcome = safety.verifyUnfollowTransition({
        beforeLabel: row.buttonText,
        afterLabel,
      });

      if (outcome.ok || Date.now() >= deadline) {
        return outcome;
      }
      await sleep(pollIntervalMs);
    }
  }

  return {
    extractUsernameFromLinks,
    extractAccountRows,
    findFollowingModal,
    findScrollContainer,
    scrollModalDown,
    scrollToLoadMore,
    hasVisibleCaptcha,
    clickAndVerifyUnfollow,
  };
});
