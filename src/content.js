(function () {
  const { classifier, safety, storage, csv, dom, panel } = globalThis.TikTokHelper || {};
  if (!classifier || !safety || !storage || !csv || !dom || !panel) return;

  const store = storage.createStorageAdapter();
  let isRunning = false;
  let stopRequested = false;
  let ui = null;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function sleepInterruptible(totalMs, onTick) {
    const step = 150;
    let remaining = totalMs;
    let lastSec = -1;
    while (remaining > 0 && !stopRequested) {
      const sec = Math.ceil(remaining / 1000);
      if (onTick && sec !== lastSec) {
        lastSec = sec;
        onTick(sec);
      }
      const chunk = Math.min(step, remaining);
      await sleep(chunk);
      remaining -= chunk;
    }
  }

  function downloadCsvFile(csvContent, filename) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleUiError(err) {
    const msg = err && err.message ? err.message : String(err);
    if ((err && err.code === 'CONTEXT_INVALIDATED') || /invalidated/i.test(msg)) {
      ui.setStatus('Extension vừa được reload. Hãy bấm F5 tải lại trang TikTok rồi chạy lại.', 'warn');
      return;
    }
    ui.setStatus('Lỗi không mong muốn: ' + msg, 'danger');
  }

  async function refreshTotalStat() {
    const state = await store.loadState();
    ui.updateStats({ totalUnfollowed: state.history.length });
  }

  function validateAndApplyFeedback(rawSettings) {
    const check = storage.validateSettings(rawSettings);
    if (!check.ok) {
      ui.setConfigFeedback({
        errors: check.errors,
        invalidFields: check.invalidFields,
      });
      ui.setStatus('Cấu hình chưa hợp lệ: ' + check.errors[0], 'danger');
      return null;
    }
    return check;
  }

  async function runSession(mode, rawSettings) {
    if (isRunning) return;
    const validation = validateAndApplyFeedback(rawSettings);
    if (!validation) return;

    let settings;
    try {
      settings = await store.saveSettings(validation.settings);
    } catch (err) {
      handleUiError(err);
      return;
    }
    ui.applySettingsToForm(settings);
    ui.setConfigFeedback({ warnings: validation.warnings });

    const modal = dom.findFollowingModal(document);
    if (!modal) {
      ui.setStatus('Không tìm thấy danh sách Following. Hãy vào Profile → bấm "Following" rồi thử lại.', 'warn');
      return;
    }

    isRunning = true;
    stopRequested = false;
    ui.setRunning(true);
    ui.clearLogView();

    const whitelistSet = classifier.parseWhitelist(settings.whitelist);
    const seenUsers = new Set();
    let scanned = 0;
    let mutual = 0;
    let whitelist = 0;
    let targets = 0;
    let batchUnfollowed = 0;
    let safetyState = { consecutiveFailures: 0 };
    let emptyScrollCount = 0;
    const dryRunMaxScan = 400;

    const existingState = await store.loadState();
    ui.updateStats({
      scanned: 0,
      mutual: 0,
      whitelist: 0,
      targets: 0,
      batchUnfollowed: 0,
      totalUnfollowed: existingState.history.length,
    });

    ui.setStatus(mode === 'dry-run' ? 'Đang quét thử danh sách Following...' : 'Đang chạy hủy follow an toàn...');

    try {
      while (!stopRequested) {
        const challenge = dom.hasVisibleCaptcha(document);
        if (challenge.detected) {
          ui.setStatus(
            'Phát hiện CAPTCHA / giới hạn (' + safety.formatSafetyReason(challenge.reason) + '). Đã tự dừng để bạn xử lý thủ công.',
            'danger'
          );
          break;
        }

        const activeModal = dom.findFollowingModal(document);
        if (!activeModal) {
          ui.setStatus('Danh sách Following đã đóng. Đã dừng phiên chạy.', 'warn');
          break;
        }

        const rows = dom.extractAccountRows(activeModal);
        let processedNewInPass = 0;

        for (const row of rows) {
          if (stopRequested) break;
          if (!row.username || seenUsers.has(row.username)) continue;
          seenUsers.add(row.username);
          processedNewInPass++;
          scanned++;

          const decision = classifier.classifyAccountButton({
            buttonText: row.buttonText,
            ariaLabel: row.ariaLabel,
            username: row.username,
            whitelistSet,
          });

          if (decision.action === 'keep' && decision.reason === 'mutual') {
            mutual++;
            ui.appendLog(row.username, 'GIỮ (Friends)', 'keep');
          } else if (decision.action === 'keep' && decision.reason === 'whitelisted') {
            whitelist++;
            ui.appendLog(row.username, 'GIỮ (Whitelist)', 'keep');
          } else if (decision.action === 'skip') {
            ui.appendLog(row.username, 'BỎ QUA (' + safety.formatSafetyReason(decision.reason) + ')', 'skip');
          } else if (decision.action === 'unfollow') {
            targets++;
            if (mode === 'dry-run') {
              ui.appendLog(row.username, 'SẼ HỦY (Non-mutual)', 'target');
            } else {
              ui.setStatus('Đang hủy @' + row.username + ' (' + (batchUnfollowed + 1) + '/' + settings.batchLimit + ')...');
              const outcome = await dom.clickAndVerifyUnfollow(row, document);
              safetyState = safety.recordActionOutcome(safetyState, outcome, 2);

              if (outcome.ok) {
                batchUnfollowed++;
                const saved = await store.recordUnfollowed({
                  username: row.username,
                  displayName: row.displayName,
                });
                ui.appendLog(row.username, 'ĐÃ HỦY', 'done');
                ui.updateStats({ totalUnfollowed: saved.history.length });
              } else {
                ui.appendLog(row.username, 'LỖI (' + safety.formatSafetyReason(outcome.reason) + ')', 'skip');
              }

              ui.updateStats({ scanned, mutual, whitelist, targets, batchUnfollowed });

              if (safetyState.shouldStop) {
                ui.setStatus(
                  'Tự dừng an toàn: Nút không đổi trạng thái 2 lần liên tiếp (' +
                    safety.formatSafetyReason(outcome.reason) +
                    ').',
                  'danger'
                );
                stopRequested = true;
                break;
              }

              const postChallenge = dom.hasVisibleCaptcha(document);
              if (postChallenge.detected) {
                ui.setStatus(
                  'Phát hiện CAPTCHA / cảnh báo sau khi bấm (' +
                    safety.formatSafetyReason(postChallenge.reason) +
                    '). Đã dừng ngay.',
                  'danger'
                );
                stopRequested = true;
                break;
              }

              if (batchUnfollowed >= settings.batchLimit) {
                ui.setStatus('Hoàn thành đợt ' + batchUnfollowed + '/' + settings.batchLimit + '. Hãy nghỉ một thời gian trước khi chạy đợt mới.');
                stopRequested = true;
                break;
              }

              if (
                outcome.ok &&
                safety.shouldTakeBatchBreak({ processedInSession: batchUnfollowed, breakEvery: settings.breakEvery })
              ) {
                await sleepInterruptible(settings.breakSec * 1000, (sec) => {
                  ui.setStatus('Nghỉ bảo vệ tài khoản: tiếp tục sau ' + sec + 's...', 'warn');
                });
              } else if (outcome.ok) {
                const waitMs = safety.computeDelayMs({
                  minDelayMs: settings.minDelaySec * 1000,
                  maxDelayMs: settings.maxDelaySec * 1000,
                });
                await sleepInterruptible(waitMs, (sec) => {
                  ui.setStatus('Đã hủy ' + batchUnfollowed + '/' + settings.batchLimit + '. Chờ ' + sec + 's...');
                });
              }
            }
          }

          ui.updateStats({ scanned, mutual, whitelist, targets, batchUnfollowed });

          if (mode === 'dry-run') {
            ui.setStatus('Đang quét thử... Đã quét ' + scanned + ' dòng (' + targets + ' chưa follow lại).');
            if (scanned >= dryRunMaxScan) {
              ui.setStatus('Đã quét thử ' + scanned + ' tài khoản đầu tiên (' + targets + ' chưa follow lại).');
              stopRequested = true;
              break;
            }
          }
        }

        if (stopRequested) break;

        const scrollInfo = dom.scrollToLoadMore(activeModal, rows, 650);
        await sleepInterruptible(mode === 'dry-run' ? 1400 : 1700);

        if (processedNewInPass === 0) {
          emptyScrollCount++;
          if (emptyScrollCount >= 5) {
            ui.setStatus(
              mode === 'dry-run'
                ? 'Quét thử xong (' + scanned + ' dòng, ' + targets + ' tài khoản chưa follow lại).'
                : 'Đã duyệt hết danh sách hiển thị. Tổng đã hủy đợt này: ' + batchUnfollowed + '.'
            );
            break;
          }
        } else {
          emptyScrollCount = 0;
        }
      }

      if (stopRequested && !safetyState.shouldStop) {
        // Preserve warning/danger messages already set; otherwise note user pause.
        const currentText = document.querySelector('#tt-unfollow-helper-root .ttuh-status')?.textContent || '';
        if (currentText.startsWith('Đang ') || currentText.startsWith('Đã hủy ')) {
          ui.setStatus('Đã tạm dừng theo yêu cầu. Đợt này đã hủy: ' + batchUnfollowed + '.');
        }
      }
    } catch (err) {
      handleUiError(err);
    } finally {
      isRunning = false;
      stopRequested = false;
      ui.setRunning(false);
    }
  }

  async function init() {
    ui = panel.createFloatingPanel({
      onDryRun: (formSettings) => runSession('dry-run', formSettings),
      onStartUnfollow: (formSettings) => runSession('unfollow', formSettings),
      onStop: () => {
        stopRequested = true;
        ui.setStatus('Đang dừng sau thao tác hiện tại...');
      },
      onSaveSettings: async (formSettings) => {
        const validation = validateAndApplyFeedback(formSettings);
        if (!validation) return;
        try {
          const saved = await store.saveSettings(validation.settings);
          ui.applySettingsToForm(saved);
          if (validation.warnings.length > 0) {
            ui.setConfigFeedback({ warnings: validation.warnings });
            ui.setStatus('Đã lưu cài đặt. ' + validation.warnings[0], 'warn');
          } else {
            ui.setConfigFeedback({ okText: 'Đã lưu cài đặt & whitelist.' });
            ui.setStatus('Đã lưu cài đặt & whitelist.');
          }
        } catch (err) {
          handleUiError(err);
        }
      },
      onExportCsv: async () => {
        try {
          const state = await store.loadState();
          if (!state.history.length) {
            ui.setStatus('Chưa có lịch sử để xuất CSV.', 'warn');
            return;
          }
          const content = csv.buildExportCsv(state.history);
          const dateTag = new Date().toISOString().slice(0, 10);
          downloadCsvFile(content, 'tiktok-unfollowed-' + dateTag + '.csv');
          ui.setStatus('Đã xuất ' + state.history.length + ' dòng lịch sử ra CSV.');
        } catch (err) {
          handleUiError(err);
        }
      },
      onClearHistory: async () => {
        try {
          await store.clearHistory();
          ui.clearLogView();
          ui.updateStats({ totalUnfollowed: 0 });
          ui.setStatus('Đã xóa lịch sử đã lưu.');
        } catch (err) {
          handleUiError(err);
        }
      },
    });

    try {
      const settings = await store.loadSettings();
      ui.applySettingsToForm(settings);
      await refreshTotalStat();
    } catch (err) {
      handleUiError(err);
    }

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (msg && msg.type === 'TOGGLE_PANEL') {
          ui.toggle();
          sendResponse({ ok: true });
        } else if (msg && msg.type === 'OPEN_PANEL') {
          ui.setExpanded(true);
          sendResponse({ ok: true });
        } else if (msg && msg.type === 'SETTINGS_UPDATED') {
          store
            .loadSettings()
            .then((nextSettings) => {
              ui.applySettingsToForm(nextSettings);
              ui.setConfigFeedback({});
              ui.setStatus('Đã đồng bộ cài đặt & Whitelist mới.');
              sendResponse({ ok: true });
            })
            .catch(handleUiError);
          return true;
        }
      });
    }
  }

  init();
})();
