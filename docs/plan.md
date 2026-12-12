# TikTok Unfollow Helper (Edge Extension) - Design & Plan

**Goal:** Safely help the user unfollow non-mutual TikTok accounts (~2,518+ following) on Microsoft Edge (English TikTok Web UI, with Vietnamese fallback) via controlled batches, dry-run preview, whitelist, and rate-limit/CAPTCHA auto-pause.

**Architecture:**
- Manifest V3 Edge Extension with zero build step and zero runtime dependencies (`permissions: ["storage"]`).
- Pure core modules (`src/core/*.js`) written as UMD/dual-compatible JS so they load directly in MV3 `content_scripts` and run under `node --test`.
- Multi-strategy DOM adapter (`src/dom/tiktokDom.js`) operating on the open TikTok Following modal (`[role="dialog"]`), using `data-e2e`, profile links (`/@username`), and exact button labels (`Following` vs `Friends`) with "unsure = skip" safety.
- Floating panel UI (`src/ui/panel.js`, `src/ui/panel.css`) injected on `https://www.tiktok.com/*` so interacting with controls does not close TikTok's Following modal, plus a toolbar popup (`src/popup/*`) for quick stats and toggling the panel.

## Tasks
1. Project setup (`package.json`, `manifest.json`, extension icons).
2. Core logic with TDD (`classifier.js`, `safety.js`, `storage.js`, `csv.js`) + `node --test` suite.
3. DOM adapter (`tiktokDom.js`), Floating Panel UI (`panel.js`, `panel.css`), orchestrator (`content.js`), and Popup (`popup.html`, `popup.js`).
4. Verification: run full `node --test` suite, syntax-check all JS files, validate `manifest.json` references, and write `README.md` with Edge installation & safe usage guide.
