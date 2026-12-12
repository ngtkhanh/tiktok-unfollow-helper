const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  extractUsernameFromLinks,
  extractAccountRows,
  findFollowingModal,
  hasVisibleCaptcha,
  scrollToLoadMore,
  clickAndVerifyUnfollow,
} = require('../src/dom/tiktokDom.js');

function makeEl(tag, attrs = {}, children = [], text = '') {
  const el = {
    tagName: tag.toUpperCase(),
    attrs,
    children,
    textContent: text,
    parentElement: null,
    scrollHeight: attrs.scrollHeight || 0,
    clientHeight: attrs.clientHeight || 0,
    scrollTop: 0,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    querySelectorAll(selector) {
      const results = [];
      const visit = (node) => {
        for (const child of node.children || []) {
          if (matchesSimpleSelector(child, selector)) results.push(child);
          visit(child);
        }
      };
      visit(this);
      return results;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
  };
  for (const child of children) {
    child.parentElement = el;
  }
  return el;
}

function matchesSimpleSelector(el, selector) {
  if (selector.includes(',')) {
    return selector.split(',').some((part) => matchesSimpleSelector(el, part.trim()));
  }
  if (selector === 'button') return el.tagName === 'BUTTON';
  if (selector === 'a[href*="/@"]') {
    return el.tagName === 'A' && typeof el.attrs.href === 'string' && el.attrs.href.includes('/@');
  }
  if (selector === '[role="dialog"]') {
    return el.attrs.role === 'dialog';
  }
  if (selector === '[role="alert"]') {
    return el.attrs.role === 'alert';
  }
  if (selector === '[role="status"]') {
    return el.attrs.role === 'status';
  }
  if (selector === '[id*="captcha"]' || selector === '[class*="captcha"]' || selector === 'iframe[src*="captcha"]') {
    const id = String(el.attrs.id || '');
    const cls = String(el.attrs.class || '');
    const src = String(el.attrs.src || '');
    return id.includes('captcha') || cls.includes('captcha') || (el.tagName === 'IFRAME' && src.includes('captcha'));
  }
  return false;
}

describe('extractUsernameFromLinks', () => {
  it('extracts normalized username from profile anchor href', () => {
    const a1 = makeEl('a', { href: 'https://www.tiktok.com/@NonMutualUser?lang=en' }, [], '@NonMutualUser');
    assert.equal(extractUsernameFromLinks([a1]), 'nonmutualuser');
  });
});

describe('extractAccountRows', () => {
  it('extracts user rows while ignoring header tabs like Following 2518', () => {
    const tabBtn = makeEl('button', {}, [], 'Following 2518');
    const header = makeEl('div', {}, [tabBtn]);

    const link1 = makeEl('a', { href: '/@alice_1' }, [], 'Alice One');
    const btn1 = makeEl('button', { 'data-e2e': 'follow-button' }, [], 'Friends');
    const row1 = makeEl('div', {}, [link1, btn1]);

    const link2 = makeEl('a', { href: '/@bob_2' }, [], 'Bob Two');
    const btn2 = makeEl('button', { 'data-e2e': 'follow-button' }, [], 'Following');
    const row2 = makeEl('div', {}, [link2, btn2]);

    const list = makeEl('div', { scrollHeight: 800, clientHeight: 400 }, [row1, row2]);
    const dialog = makeEl('div', { role: 'dialog' }, [header, list]);

    const rows = extractAccountRows(dialog);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].username, 'alice_1');
    assert.equal(rows[0].buttonText, 'Friends');
    assert.equal(rows[1].username, 'bob_2');
    assert.equal(rows[1].buttonText, 'Following');
  });
});

describe('findFollowingModal', () => {
  it('finds the dialog containing Following list rows', () => {
    const emptyDialog = makeEl('div', { role: 'dialog' }, [makeEl('button', {}, [], 'Close')]);
    const link = makeEl('a', { href: '/@charlie' }, [], 'Charlie');
    const btn = makeEl('button', {}, [], 'Following');
    const row = makeEl('div', {}, [link, btn]);
    const activeDialog = makeEl('div', { role: 'dialog' }, [row]);
    const doc = makeEl('body', {}, [emptyDialog, activeDialog]);

    assert.equal(findFollowingModal(doc), activeDialog);
  });
});

describe('hasVisibleCaptcha', () => {
  it('ignores script/style text and the helper panel itself', () => {
    const scriptNode = makeEl('script', {}, [], 'window.__CFG__ = { verify: "Verify to continue", captcha: true };');
    const helperPanel = makeEl('div', { id: 'tt-unfollow-helper-root' }, [], 'Phát hiện CAPTCHA Verify to continue');
    const normalDialog = makeEl('div', { role: 'dialog' }, [], 'Following 2518');
    const body = makeEl('body', {}, [scriptNode, helperPanel, normalDialog], '');
    body.textContent = scriptNode.textContent + ' ' + helperPanel.textContent + ' ' + normalDialog.textContent;
    const doc = {
      body,
      querySelectorAll(sel) {
        return body.querySelectorAll(sel);
      },
    };

    assert.equal(hasVisibleCaptcha(doc).detected, false);
  });

  it('detects visible security challenge text inside an active dialog', () => {
    const challengeDialog = makeEl('div', { role: 'dialog' }, [], 'Verify to continue. Drag the slider to fit the puzzle.');
    challengeDialog.innerText = challengeDialog.textContent;
    const body = makeEl('body', {}, [challengeDialog], '');
    const doc = {
      body,
      querySelectorAll(sel) {
        return body.querySelectorAll(sel);
      },
    };

    assert.equal(hasVisibleCaptcha(doc).detected, true);
  });
});

describe('scrollToLoadMore', () => {
  it('scrolls the list container and triggers scrollIntoView on the last row', () => {
    let scrolledIntoView = false;
    let scrollEventFired = false;
    const lastRowEl = makeEl('div', {}, [], 'Last User');
    lastRowEl.scrollIntoView = () => {
      scrolledIntoView = true;
    };
    const listContainer = makeEl('div', { scrollHeight: 2000, clientHeight: 500 }, [lastRowEl]);
    listContainer.dispatchEvent = () => {
      scrollEventFired = true;
    };
    const modal = makeEl('div', { role: 'dialog' }, [listContainer]);

    const res = scrollToLoadMore(modal, [{ element: lastRowEl }]);
    assert.equal(res.scrolled, true);
    assert.equal(scrolledIntoView, true);
    assert.equal(scrollEventFired, true);
    assert.ok(listContainer.scrollTop > 0);
  });
});

describe('clickAndVerifyUnfollow', () => {
  it('returns immediately when button transitions optimistically without waiting full poll timeout', async () => {
    const btn = makeEl('button', { 'data-e2e': 'follow-button' }, [], 'Following');
    btn.click = () => {
      btn.textContent = 'Follow';
    };
    const rowEl = makeEl('div', {}, [btn]);
    const doc = makeEl('body', {}, [rowEl]);

    const start = Date.now();
    const res = await clickAndVerifyUnfollow(
      { element: rowEl, button: btn, buttonText: 'Following' },
      doc,
      { confirmWaitMs: 60, maxPollWaitMs: 1000, pollIntervalMs: 40 }
    );
    const elapsed = Date.now() - start;

    assert.deepEqual(res, { ok: true, reason: 'transitioned' });
    assert.ok(elapsed < 400, 'Expected fast verification exit, took ' + elapsed + 'ms');
  });
});
