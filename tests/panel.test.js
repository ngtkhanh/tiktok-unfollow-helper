const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { installInputIsolation } = require('../src/ui/panel.js');

describe('installInputIsolation', () => {
  it('stops focusin/focusout on window capture only when target is inside panel container', () => {
    const winListeners = {};
    const containerListeners = {};
    const insideEl = { id: 'whitelist-textarea', tagName: 'TEXTAREA' };
    const insideBtn = { id: 'save-btn', tagName: 'BUTTON' };
    const outsideEl = { id: 'tiktok-modal', tagName: 'DIV' };

    const container = {
      contains(target) {
        return target === insideEl || target === insideBtn;
      },
      addEventListener(type, fn) {
        containerListeners[type] = fn;
      },
    };
    const win = {
      addEventListener(type, fn, capture) {
        winListeners[type + ':' + Boolean(capture)] = fn;
      },
    };

    installInputIsolation(container, win);

    let stoppedInside = false;
    winListeners['focusin:true']({
      target: insideEl,
      stopImmediatePropagation() {
        stoppedInside = true;
      },
    });
    assert.equal(stoppedInside, true);

    let focusCaptureStopped = false;
    winListeners['focus:true']({
      target: insideEl,
      stopImmediatePropagation() {
        focusCaptureStopped = true;
      },
    });
    assert.equal(focusCaptureStopped, true);

    let blurCaptureStopped = false;
    winListeners['blur:true']({
      target: insideEl,
      stopImmediatePropagation() {
        blurCaptureStopped = true;
      },
    });
    assert.equal(blurCaptureStopped, true);

    let stoppedOutside = false;
    winListeners['focusin:true']({
      target: outsideEl,
      stopImmediatePropagation() {
        stoppedOutside = true;
      },
    });
    assert.equal(stoppedOutside, false);

    let keyCaptureStopped = false;
    winListeners['keydown:true']({
      target: insideEl,
      stopImmediatePropagation() {
        keyCaptureStopped = true;
      },
    });
    assert.equal(keyCaptureStopped, true);

    let btnMousedownStopped = false;
    winListeners['mousedown:true']({
      target: insideBtn,
      stopImmediatePropagation() {
        btnMousedownStopped = true;
      },
    });
    assert.equal(btnMousedownStopped, false);

    let keyStopped = false;
    containerListeners.keydown({
      stopPropagation() {
        keyStopped = true;
      },
    });
    assert.equal(keyStopped, true);
  });
});
