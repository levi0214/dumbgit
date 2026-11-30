/** @jsxImportSource hono/jsx */
import { raw } from 'hono/html'
import HTMX_SCRIPT from '../vendor/htmx-2.0.10.min.txt' with { type: 'text' }

const CSS = `
.graph-compare-link { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; height: 28px; padding: 0 10px; border: 1px solid #3a3a3a; border-radius: 6px; color: #c8c8c8; font-size: 12px; text-decoration: none; }
.graph-compare-link:hover, .graph-compare-link:focus-visible { border-color: var(--accent); color: var(--accent); }
.wt-review { padding: 2px 4px; color: var(--accent); font-size: 12px; text-decoration: none; }
.wt-review:hover, .wt-review:focus-visible { color: #8cc2f0; text-decoration: underline; }
a.inline-action-btn { text-decoration: none; }
#compare-results { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.compare-form { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.compare-page { height: 100%; display: flex; flex-direction: column; }
.compare-toolbar { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 16px; border-bottom: 1px solid var(--border); flex-wrap: wrap; font-size: 12.5px; }
.compare-shell { height: 100%; display: flex; flex-direction: column; }
.compare-shell > .compare-page { flex: 1; min-height: 0; height: auto; }
.compare-page a.compare-back { color: var(--muted); }
.compare-page a.compare-back:hover { color: var(--accent); }
.compare-crumb-sep { color: #4a4a4a; }
.compare-page a { color: var(--accent); text-decoration: none; }
.compare-page button, .compare-page select, .compare-page input { font: inherit; color: var(--fg); background: #272727; border: 1px solid #484848; border-radius: 4px; padding: 6px 8px; }
.compare-page button, .compare-page select { cursor: pointer; }
.compare-page select { width: 100%; min-width: 0; }
.compare-page .compare-refresh { margin-left: auto; color: var(--accent); background: none; border: 0; padding: 0; }
.compare-page label { display: flex; align-items: center; gap: 8px; }
.compare-scope { display: flex; align-items: center; gap: 8px; padding: 0 12px 12px; font-size: 12px; }
.compare-scope span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.compare-scope a { flex-shrink: 0; }
.compare-content { display: grid; grid-template-columns: clamp(160px, var(--compare-files-width, 320px), 50%) 6px minmax(0, 1fr); flex: 1; min-height: 0; }
.compare-files { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.compare-files-controls { flex-shrink: 0; border-bottom: 1px solid var(--border); }
.compare-file-list { overflow: auto; min-height: 0; }
.compare-files-resizer { position: relative; cursor: col-resize; touch-action: none; }
.compare-files-resizer::after { content: ''; position: absolute; top: 0; bottom: 0; left: 50%; width: 1px; background: var(--border); }
.compare-files-resizer:focus-visible { outline: none; }
.compare-files-resizer:hover::after, .compare-files-resizer:focus-visible::after, .compare-resizing .compare-files-resizer::after { width: 2px; background: var(--accent); }
.compare-resizing { user-select: none; cursor: col-resize; }
.compare-files-heading, .compare-labels label { height: 44px; }
.compare-files-heading { display: flex; align-items: center; padding: 0 12px; color: var(--muted); }
.compare-files .compare-file-link { display: flex; gap: 8px; padding: 6px 12px; color: var(--fg); }
.compare-file-path { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.compare-file-badge { flex: 0 0 1ch; font-size: 11px; font-weight: 600; padding-top: 2px; text-align: center; color: var(--modified); }
.compare-file-badge[data-status=A] { color: var(--success); }
.compare-file-badge[data-status=D] { color: var(--error); }
.compare-file-badge[data-status=R], .compare-file-badge[data-status=C] { color: var(--accent); }
.compare-file-path[data-status=D] { color: var(--muted); }
.compare-file-old { margin-left: 6px; font-size: 11px; color: var(--muted); }
.compare-files .compare-directory { display: flex; align-items: center; gap: 6px; padding: 2px 12px; color: var(--muted); cursor: pointer; list-style: none; }
.compare-directory::-webkit-details-marker { display: none; }
.compare-directory::before { content: '›'; width: 10px; flex-shrink: 0; text-align: center; color: var(--muted); }
.compare-folder[open] > .compare-directory::before { transform: rotate(90deg); }
.compare-directory:hover { background: #2b2b2b; }
.compare-directory > span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.compare-directory .compare-directory-filter { display: flex; align-items: center; justify-content: center; flex: 0 0 24px; height: 24px; border-radius: 4px; color: var(--muted); opacity: 0; pointer-events: none; }
.compare-directory:hover .compare-directory-filter, .compare-directory:focus-within .compare-directory-filter { opacity: 1; pointer-events: auto; }
.compare-directory .compare-directory-filter:hover, .compare-directory-filter:focus-visible { color: var(--fg); background: #333; }
@media (hover: none) { .compare-directory .compare-directory-filter { opacity: 1; pointer-events: auto; } }
.compare-file-stats { display: flex; gap: 5px; flex-shrink: 0; white-space: nowrap; font-size: 11px; padding-top: 2px; }
.compare-files a:hover { background: #2b2b2b; }
.compare-file-link[aria-current=true] { background: #18364a; }
.compare-reader { min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.compare-file-head { padding: 8px 12px; display: flex; align-items: center; gap: 6px; border-bottom: 1px solid var(--border); }
.compare-file-head > span { flex: 1; overflow-wrap: anywhere; }
.compare-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.compare-labels { flex-shrink: 0; color: var(--muted); border-bottom: 1px solid var(--border); }
.compare-reader:has(.compare-overview) .compare-labels { padding-right: calc(20px + var(--compare-scrollbar-width, 0px)); }
.compare-labels label { position: relative; padding: 8px 4px; min-width: 0; }
.compare-labels label::after { content: ''; position: absolute; right: 16px; top: calc(50% - 4px); width: 6px; height: 6px; border-right: 1px solid var(--muted); border-bottom: 1px solid var(--muted); transform: rotate(45deg); pointer-events: none; }
.compare-labels select { appearance: none; -webkit-appearance: none; background: transparent; border: 0; padding-left: 8px; padding-right: 30px; text-overflow: ellipsis; }
.compare-labels select:hover, .compare-labels select:focus-visible { background: #2b2b2b; }
.compare-labels select:focus-visible { outline: 1px solid var(--accent); outline-offset: 1px; }
.compare-labels option { background: var(--bg); color: var(--fg); }
.compare-document { display: flex; flex: 1; min-height: 0; }
.compare-document .compare-scroll { min-width: 0; }
.compare-overview { position: relative; isolation: isolate; flex: 0 0 20px; background: #252526; border-left: 1px solid var(--border); overflow: hidden; cursor: pointer; }
.compare-viewport { position: absolute; z-index: 2; left: 0; right: 0; background: #ffffff1a; box-shadow: inset 0 0 0 1px #ffffff4d, inset 0 0 0 2px #00000026; pointer-events: none; }
.compare-page .compare-marker { position: absolute; left: 2px; right: 2px; min-height: 4px; padding: 0; border: 0; border-radius: 0; background: transparent; display: flex; }
.compare-marker span { position: absolute; width: 50%; min-height: 4px; pointer-events: none; }
.compare-marker-del { left: 0; background: var(--error); }
.compare-marker-add { right: 0; background: var(--success); }
.compare-marker:hover, .compare-marker:focus-visible { outline: 1px solid var(--fg); z-index: 1; }
.compare-scroll { overflow: auto; flex: 1; min-height: 0; scroll-padding: 20px; scrollbar-width: none; }
/* Keep horizontal overscroll inside the diff instead of triggering history navigation. */
.compare-scroll, .compare-x-scroll { overscroll-behavior-x: contain; }
.compare-scroll::-webkit-scrollbar { display: none; }
.compare-code { display: flex; min-width: 0; padding-right: 12px; line-height: 21px; min-height: 21px; }
.compare-code:first-child, .compare-labels label:first-child { border-right: 1px solid var(--border); }
.compare-text { flex: 1; min-width: 0; overflow: hidden; }
.compare-code code { display: block; width: max-content; white-space: pre; font: inherit; }
.compare-horizontal { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); padding-right: calc(20px + var(--compare-scrollbar-width, 0px)); flex-shrink: 0; }
.compare-x-scroll { overflow-x: auto; overflow-y: hidden; min-width: 0; }
.compare-x-scroll > div { height: 1px; }
.compare-ln { color: var(--muted); user-select: none; flex: 0 0 calc(var(--compare-line-digits, 1) * 1ch + 20px); text-align: right; padding: 0 10px; font-size: 11px; }
.compare-code.del { background: var(--diff-del-row); }
.compare-code.add { background: var(--diff-add-row); }
/* Faint hatching marks "no counterpart on this side"; the 7px tile divides the 21px row so stripes run on. */
.compare-code.blank { background: #222 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='7' height='7'%3E%3Cpath d='M-1 8L8-1M-1 1L1-1M6 8L8 6' stroke='%23fff' stroke-opacity='.045'/%3E%3C/svg%3E"); }
.compare-code .diff-word-chg { color: #f5f5f5; }
.compare-code.del .diff-word-chg { background: var(--diff-del-word); }
.compare-code.add .diff-word-chg { background: var(--diff-add-word); }
.compare-message { padding: 20px; white-space: pre-wrap; overflow-wrap: anywhere; overflow: auto; }
@media (max-width: 800px) { .compare-page { --compare-files-width: 220px; } .compare-toolbar { gap: 10px; } }

:root {
  --bg: #1e1e1e;
  --fg: #e8e8e8;
  --muted: #858585;
  --accent: #569cd6;
  --graph-rail-muted: #5a5a5a;
  --border: #333;
  /* Red/green semantics are unified under the error/success tokens:
     --error = delete/error, --success = add/success. */
  --error: #f48771;
  --success: #89d185;
  /* Modified/attention uses a warm amber, distinct from add (green) and delete (red). */
  --modified: #e3b341;
  /* Diff rows stay quiet so word-level changes stand out against them. */
  --diff-add-row: #20302a;
  --diff-del-row: #3a2526;
  --diff-add-word: #2f6b43;
  --diff-del-word: #8a3838;
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; overflow: hidden; }
body {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 13px;
  line-height: 1.45;
  background: var(--bg);
  color: var(--fg);
}
.sse-disconnect-overlay {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 99999;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  color: var(--fg);
  font-size: 15px;
  text-align: center;
  padding: 24px;
}
.sse-disconnect-overlay.is-visible {
  display: flex;
}
.sse-disconnect-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  max-width: 28em;
}
.sse-disconnect-icon {
  width: 44px;
  height: 44px;
  color: var(--error);
  opacity: 0.95;
}
.sse-disconnect-card p {
  margin: 0;
  line-height: 1.5;
}
.sse-disconnect-refresh {
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  padding: 8px 18px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: #2d2d2d;
  color: var(--fg);
  min-height: 34px;
}
.sse-disconnect-refresh:hover {
  background: #3a3a3a;
  border-color: #555;
}
.page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.repo-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 40px;
  padding: 0 10px;
  background: #181818;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
}
.repo-bar a { text-decoration: none; }
.repo-bar-home {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--muted);
}
.repo-bar-home:hover { color: var(--accent); background: rgba(86, 156, 214, 0.1); }
.repo-bar-sep { color: #4a4a4a; padding: 0 4px; user-select: none; }
.repo-bar-strip {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
  mask-image: linear-gradient(90deg, #000 calc(100% - 24px), transparent);
}
.repo-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
  height: 28px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: #b4b4b4;
  white-space: nowrap;
}
.repo-pill:hover { color: var(--fg); background: #262626; }
.repo-pill[aria-current='page'] {
  color: #f0f0f0;
  font-weight: 700;
  background: #2d2d30;
  border-color: #4a4a4a;
}
.repo-dirty { display: inline-flex; align-items: center; gap: 4px; color: var(--modified); font-size: 11px; font-weight: 400; }
.repo-dirty-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--modified); }
.repo-pill .repo-dirty-count { display: none; }
.repo-bar-all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  height: 28px;
  margin-left: 8px;
  padding: 0 10px;
  font: inherit;
  color: #c8c8c8;
  background: #232323;
  border: 1px solid #3a3a3a;
  border-radius: 6px;
  cursor: pointer;
}
.repo-bar-all:hover, .repo-bar-all:focus-visible { border-color: var(--accent); color: var(--fg); }
.repo-bar-all-count { color: var(--muted); }
.repo-switcher {
  inset: 46px 10px auto auto;
  width: min(380px, calc(100vw - 24px));
  max-height: min(560px, calc(100vh - 72px));
  margin: 0;
  padding: 0;
  flex-direction: column;
  color: var(--fg);
  background: #252526;
  border: 1px solid #454545;
  border-radius: 8px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  font-size: 12.5px;
}
.repo-switcher:popover-open { display: flex; }
.repo-switcher::backdrop { background: rgba(0, 0, 0, 0.3); }
.repo-switcher-filter {
  flex-shrink: 0;
  font: inherit;
  color: var(--fg);
  background: transparent;
  border: 0;
  border-bottom: 1px solid #383838;
  padding: 10px 14px;
  outline: none;
}
.repo-switcher-list { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 0 6px; }
.repo-switcher-heading {
  margin: 0;
  padding: 10px 14px 4px;
  color: #9d9d9d;
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.repo-switcher-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 34px;
  padding: 0 14px;
  color: var(--fg);
}
.repo-switcher-item[hidden] { display: none; }
.repo-switcher-item:hover, .repo-switcher-item:focus-visible { background: #2f3a45; outline: none; }
.repo-switcher-item[aria-current='page'] .repo-switcher-name { font-weight: 700; }
.repo-switcher-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.repo-switcher-path { color: #9d9d9d; font-size: 11.5px; white-space: nowrap; }
.repo-switcher-empty { margin: 0; padding: 14px; color: #9d9d9d; }
.repo-switcher-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  border-top: 1px solid #383838;
  color: #9d9d9d;
  font-size: 11.5px;
}
.repo-switcher-foot a { color: var(--accent); }
@media (max-width: 600px) {
  .repo-bar-all-label { display: none; }
  .repo-switcher { inset: 40px 0 auto 0; width: auto; border-radius: 0 0 8px 8px; }
  .repo-switcher-item { min-height: 44px; }
  .repo-switcher-foot span { display: none; }
}
.head-back-btn {
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: #2d2d2d;
  color: var(--fg);
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}
.head-back-btn {
  margin-left: 0;
  border-color: rgba(224, 162, 58, 0.6);
  color: #ffd58a;
}
.head-back-btn:hover {
  background: rgba(224, 162, 58, 0.18);
  border-color: #e0a23a;
  color: #ffd58a;
}
.main-grid {
  display: grid;
  /* The 288px cap keeps the resizer and a 280px diff on narrow windows. */
  grid-template-columns: minmax(0, min(var(--graph-w, 480px), calc(100% - 288px))) 8px minmax(0, 1fr);
  align-items: stretch;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.main-resizer {
  position: relative;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}
.main-resizer::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  background: var(--border);
}
.main-resizer:hover::after,
body.main-grid-dragging .main-resizer::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: var(--accent);
}
body.main-grid-dragging {
  cursor: col-resize;
  user-select: none;
}
.graph-root {
  overflow: auto;
  background: var(--bg);
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.graph-root.graph-error {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}
.graph-root.graph-error .msg {
  margin: 0;
  white-space: pre-wrap;
  color: var(--error);
}
.graph-head {
  min-height: 44px;
  padding: 6px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  color: var(--accent);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
}
.graph-head-line {
  /* Zero basis: a long branch name truncates in place instead of wrapping the header. */
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 6px;
  white-space: nowrap;
}
.graph-head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  margin-left: auto;
}
.graph-head-detached {
  background: rgba(224, 162, 58, 0.14);
  border-bottom-color: rgba(224, 162, 58, 0.45);
}
.graph-head-detached .head-prep {
  color: #e0a23a;
}
.graph-head-detached .head-label {
  color: #ffd58a;
}
.head-prep {
  color: var(--muted);
  font-size: 12px;
}
.head-label {
  font-weight: 700;
  color: var(--accent);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.worktree-panel {
  border-bottom: 1px solid var(--border);
  font-size: 12px;
  background: var(--bg);
}
.worktree-clean-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
}
.wt-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 10px 16px 4px;
  font-size: 13px;
}
.wt-summary-title {
  color: var(--modified);
  font-weight: 700;
}
.wt-summary-stat {
  display: inline-flex;
  gap: 6px;
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.wt-clean-stash-slot {
  margin-left: auto;
}
.worktree-clean {
  color: var(--muted);
}
.worktree-body {
  padding: 0 16px 10px;
}
/* Save aside is a quiet action on the summary, like Compare on the branch line. */
.wt-summary .wt-stash-btn {
  padding: 2px 4px;
  font-size: 12px;
  border: 0;
  background: transparent;
  color: var(--muted);
}
.wt-summary .wt-stash-btn:hover,
.wt-summary .wt-stash-btn:focus-visible {
  background: transparent;
  color: var(--accent);
}
/* Only the summary totals carry red/green; per-file counts stay quiet. */
.wt-list .file-num-add,
.wt-list .file-num-del,
.wt-list .file-num-new {
  color: var(--muted);
}
.wt-list .wt-file-btn:hover .file-num-add { color: var(--success); }
.wt-list .wt-file-btn:hover .file-num-del { color: var(--error); }
.wt-list .wt-file-btn:hover .file-num-new { color: var(--accent); }
.wt-stash-btn {
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: #2d2d2d;
  color: var(--fg);
  white-space: nowrap;
}
.wt-stash-btn:hover {
  background: rgba(86, 156, 214, 0.12);
  border-color: var(--accent);
  color: var(--accent);
}
.wt-section {
  margin-top: 6px;
}
.wt-section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: 11px;
  margin-bottom: 2px;
}
.wt-count {
  color: var(--muted);
}
.wt-list {
  margin: 0;
  padding: 0 0 0 12px;
  list-style: none;
}
.wt-list li {
  display: flex;
  gap: 6px;
  min-width: 0;
}
.wt-file-btn {
  font: inherit;
  border: none;
  background: transparent;
  padding: 3px 6px;
  margin: 0 -6px;
  cursor: pointer;
  text-align: left;
  flex: 1;
  min-width: 0;
  color: inherit;
  display: flex;
  align-items: baseline;
  gap: 6px;
  border-left: 2px solid transparent;
  border-radius: 3px;
}
.wt-mark {
  display: inline-block;
  width: 1.5em;
  flex-shrink: 0;
  color: var(--muted);
}
.wt-file-btn .wt-path {
  word-break: break-all;
  color: var(--fg);
  flex: 1;
  min-width: 0;
}
.wt-file-btn:hover .wt-path {
  color: var(--accent);
}
.wt-file-btn.wt-file-selected {
  background: rgba(86, 156, 214, 0.18);
  border-left-color: var(--accent);
  box-shadow: inset 0 0 0 1px rgba(86, 156, 214, 0.28);
}
.wt-file-btn.wt-file-selected .wt-path {
  color: var(--accent);
  font-weight: 700;
}
.graph-body {
  flex: 0 0 auto;
  min-height: 0;
  display: block;
}
.graph-load-more {
  flex-shrink: 0;
  width: 100%;
  margin: 0;
  padding: 7px 12px;
  border: none;
  border-top: 1px solid var(--border);
  border-radius: 0;
  font: inherit;
  font-size: 11px;
  line-height: 1.35;
  cursor: pointer;
  background: transparent;
  color: var(--muted);
  display: block;
  text-align: center;
  box-sizing: border-box;
}
.graph-load-more:hover {
  background: rgba(255, 255, 255, 0.045);
  color: var(--accent);
}
.log-lines {
  margin: 0;
  padding: 8px 0;
  overflow: visible;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1.3;
  color: var(--fg);
}
.log-row {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  padding: 3px 12px;
  border-left: 2px solid transparent;
  overflow: visible;
}
.log-row:hover {
  background: rgba(255, 255, 255, 0.04);
}
.graph-root .log-row {
  padding: 5px 16px 5px 12px;
}
.log-row-head {
  border-left-color: transparent;
}
.log-row-head .msg-btn {
  color: #fff;
  font-weight: 600;
}
.log-row-detached {
  border-left-color: #e0a23a !important;
  background: rgba(224, 162, 58, 0.09) !important;
}
.log-row-detached .branch-prefix {
  background: rgba(224, 162, 58, 0.25) !important;
  color: #ffd58a !important;
  box-shadow: none !important;
}
/* Viewing row: blue is the only "row color" in the log — it means "active focus",
   and visually pairs with the diff panel chrome on the right. */
.log-row-commit.log-row-viewing {
  box-shadow: inset 3px 0 0 0 var(--accent);
  background: #2a2d30;
}
.log-row-other {
  height: 0;
  min-height: 0;
  padding-top: 0;
  padding-bottom: 0;
  line-height: 0;
  pointer-events: none;
  position: relative;
  z-index: 0;
}
/* Runs of consecutive connector rows can't all collapse onto the same spot. */
.log-row-other.log-row-other-tall {
  height: 16px;
}
.log-row-commit {
  position: relative;
  z-index: 1;
}
.graph-prefix {
  display: inline-flex;
  align-self: center;
  align-items: center;
  flex-shrink: 0;
  overflow: visible;
}
.graph-prefix-wide {
  display: inline-flex;
  align-self: center;
  align-items: center;
  overflow: visible;
}
.graph-lanes-svg {
  display: block;
  flex-shrink: 0;
  overflow: visible;
}
.graph-node {
  opacity: 1;
}
.graph-lane-fallback {
  fill: var(--graph-rail-muted);
  font: 600 12px ui-monospace, SFMono-Regular, Menlo, Monaco, monospace;
}
.graph-pills {
  display: inline-flex;
  flex-wrap: nowrap;
  /* Other refs give way before the checked-out branch does. */
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  gap: 4px;
  align-items: center;
}
.graph-pills:empty {
  display: none;
}
.ref-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  padding: 0 6px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: #333;
  color: var(--fg);
  /* Shrinks down to the icon plus a stub of the name (padding + icon + gap + 4ch). */
  flex-shrink: 1;
  min-width: calc(31px + 4ch);
  overflow: hidden;
  white-space: nowrap;
}
.ref-pill-name {
  /* A crowded pill keeps a hint of its name instead of collapsing to the icon. */
  min-width: 4ch;
  overflow: hidden;
  text-overflow: ellipsis;
}
.graph-pills:hover,
.graph-pills:focus-within,
.ref-pill:hover,
.ref-pill:focus-within {
  flex-shrink: 0;
}
.ref-pill:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.ref-pill-head {
  border-color: var(--accent);
  background: rgba(86, 156, 214, 0.15);
}
.ref-pill-branch {
  font-size: 12px;
  line-height: 18px;
  padding: 0 6px;
  border: 0;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.035);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  color: rgba(255, 255, 255, 0.86);
}
.ref-pill-branch:hover {
  background: rgba(156, 220, 254, 0.22);
  box-shadow: inset 0 0 0 1px rgba(156, 220, 254, 0.4);
  color: #9cdcfe;
}
/* Remote = outlined / ghost: deprioritized vs local. */
.ref-pill-remote {
  background: transparent;
  border-color: rgba(133, 133, 133, 0.45);
  color: var(--muted);
  opacity: 0.85;
}
.ref-pill-remote:hover {
  opacity: 1;
  border-color: var(--accent);
  color: var(--accent);
}
/* Hue identifies the lane; high-contrast text remains independently readable. */
.branch-prefix.lane-tint,
.ref-pill-branch.lane-tint,
.ref-pill-head.lane-tint {
  color: var(--fg);
  background: color-mix(in srgb, var(--lane) 10%, #333);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lane) 62%, #555);
}
.branch-prefix.lane-tint:hover,
.ref-pill-branch.lane-tint:hover {
  color: #fff;
  background: color-mix(in srgb, var(--lane) 16%, #333);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lane) 72%, #555);
}
.ref-pill-remote.lane-tint {
  color: #c8c8c8;
  border-color: color-mix(in srgb, var(--lane) 42%, #666);
  background: color-mix(in srgb, var(--lane) 5%, transparent);
}
.ref-pill-remote.lane-tint:hover {
  color: #fff;
  border-color: color-mix(in srgb, var(--lane) 70%, #666);
  opacity: 1;
}
.ref-branch-ico {
  flex: 0 0 auto;
  color: var(--lane);
}
.ref-pill-head.lane-tint {
  color: #fff;
  background: color-mix(in srgb, var(--lane) 13%, #333);
}
.ref-peer-sep {
  color: var(--muted);
  opacity: 0.8;
}
.ref-peer {
  color: var(--muted);
  font-weight: 600;
}
/* The synced remote is the first thing a crowded branch label drops. Its
   spacing lives inside the wrapper (not the flex gap) so it goes with it. */
.ref-peer-wrap {
  flex: 0 100 auto;
  min-width: 0;
  margin-left: -5px;
  overflow: hidden;
  white-space: nowrap;
}
.ref-peer-wrap > span {
  margin-left: 5px;
}
.log-row-stash {
  color: var(--muted);
}
.stash-summary-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 0;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.log-row-stash .ref-pill-stash {
  color: var(--fg);
  background: color-mix(in srgb, var(--lane) 11%, #333);
  border-color: color-mix(in srgb, var(--lane) 62%, #555);
  opacity: 0.78;
}
.ref-stash-ico {
  flex: 0 0 auto;
  overflow: visible;
  stroke: currentColor;
  stroke-width: 1.5;
}
.log-row-stash .stash-msg {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--fg);
  opacity: 0.62;
}
.log-row-stash .msg-age {
  opacity: 0.72;
}
.log-row-stash:hover .ref-pill-stash,
.log-row-stash:hover .stash-msg,
.log-row-stash:hover .msg-age {
  opacity: 0.85;
}
.stash-summary-btn:hover .ref-pill-stash,
.stash-summary-btn:focus-visible .ref-pill-stash {
  color: var(--accent);
  border-color: var(--accent);
}
.stash-summary-btn:hover .stash-msg,
.stash-summary-btn:focus-visible .stash-msg {
  color: var(--accent);
}
.stash-summary-btn:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 2px;
  border-radius: 4px;
}
.log-row-stash .stash-drop-btn:hover,
.log-row-stash .stash-drop-btn.confirm-armed {
  color: var(--error);
  background: color-mix(in srgb, var(--error) 12%, transparent);
}
.branch-prefix {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  /* Cap the pill so the subject keeps most of the row; the name truncates, hover actions included. */
  flex-shrink: 1;
  min-width: 0;
  max-width: 40%;
  overflow: visible;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
  color: rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.035);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  border-radius: 3px;
  padding: 0 5px;
  cursor: pointer;
  user-select: none;
}
.branch-prefix-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-action-btn {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 14px;
  color: var(--muted);
  border-radius: 3px;
  padding: 2px 4px;
}
.row-action-btn:hover {
  background: rgba(255, 255, 255, 0.07);
  color: var(--accent);
}
.row-action-ico {
  display: block;
}
.inline-action-btn {
  all: unset;
  cursor: pointer;
  display: none;
  align-items: center;
  height: 14px;
  line-height: 14px;
  padding: 0 6px;
  font-size: 11px;
  font-weight: 700;
  color: #d7ecff;
  border-radius: 3px;
  background: rgba(86, 156, 214, 0.22);
}
.ref-pill:hover .inline-action-btn,
.branch-prefix:hover .inline-action-btn {
  display: inline-flex;
}
.inline-action-btn:hover {
  color: #ffffff;
  background: rgba(86, 156, 214, 0.34);
}
.copy-btn {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  padding: 1px 2px;
  border-radius: 3px;
  color: inherit;
  opacity: 0.7;
}
.copy-btn:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.1);
}
.copy-ico { display: block; }
.check-ico { display: none; }
.copy-btn.copy-flash .copy-ico { display: none; }
.copy-btn.copy-flash .check-ico { display: block; }
.copy-flash {
  color: var(--success) !important;
  opacity: 1 !important;
}
.ref-pill .copy-btn,
.branch-prefix .copy-btn {
  display: none;
}
.ref-pill:hover .copy-btn,
.branch-prefix:hover .copy-btn {
  display: inline-flex;
}
.confirm-armed {
  color: #ffd58a !important;
  border-color: rgba(224, 162, 58, 0.6) !important;
  background: rgba(224, 162, 58, 0.18) !important;
}
.confirm-busy {
  display: inline-flex !important;
  color: var(--muted) !important;
  background: rgba(255, 255, 255, 0.06) !important;
  cursor: wait;
  pointer-events: none;
}
.branch-prefix:hover {
  /* Room for the actions without hiding the name or the synced remote. */
  max-width: 50%;
  background: rgba(156, 220, 254, 0.22);
  box-shadow: inset 0 0 0 1px rgba(156, 220, 254, 0.4);
  color: #9cdcfe;
}
.log-row-head .branch-prefix {
  font-weight: 700;
}
/* The checked-out branch keeps its name; the subject and other refs truncate first. */
.log-row-head .branch-prefix,
.log-row-head .branch-prefix:hover {
  flex-shrink: 0;
  max-width: 50%;
}
.log-row-head .branch-prefix.lane-tint {
  color: #fff;
  background: color-mix(in srgb, var(--lane) 15%, #333);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lane) 72%, #555);
}
/* Secondary row actions overlay the right edge on hover without reflowing text. */
.row-end {
  position: relative;
  align-self: stretch;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
}
.msg-age {
  color: var(--muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 11px;
  line-height: 16px;
}
.row-tags-marker {
  display: inline-flex;
  margin-left: 6px;
  color: #c89bd9;
  opacity: 0.95;
  vertical-align: -0.08em;
}
.row-tags-marker .tag-ico {
  display: block;
}
.row-tail {
  display: none;
  position: absolute;
  z-index: 2;
  top: 50%;
  right: 0;
  transform: translateY(-50%);
  align-items: center;
  gap: 5px;
  height: 20px;
  padding-left: 28px;
  white-space: nowrap;
  background: linear-gradient(90deg, transparent, #2e2e2f 28px);
}
.log-row:hover .row-tail {
  display: inline-flex;
}
.log-row:hover .row-end > .msg-age {
  visibility: hidden;
}
.log-row-viewing:hover .row-tail {
  background: linear-gradient(90deg, transparent, #2d414f 28px);
}
.hash-peek {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, monospace;
  font-size: 11px;
  color: var(--muted);
  user-select: all;
}
.msg-btn {
  font: inherit;
  border: none;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
  padding: 0;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1 1 0;
  /* Keep a readable stub of the subject even beside long ref labels. */
  min-width: min(9em, 28%);
}
.msg-btn:hover {
  color: var(--accent);
}
/* Conventional Commits prefix steps back so the subject leads. */
.msg-type {
  color: var(--muted);
}
.msg-btn:hover .msg-type {
  color: inherit;
  opacity: 0.7;
}
/* Directory steps back so the file name leads. */
.path-dir {
  color: var(--muted);
  font-weight: 400;
}
.diff-file-btn:hover .path-dir,
.wt-file-btn:hover .path-dir,
.diff-file-selected .path-dir,
.wt-file-selected .path-dir {
  color: inherit;
  opacity: 0.7;
}
.log-lines.empty {
  color: var(--muted);
}
.status-slot {
  margin: 8px 16px 0;
}
.status-slot:empty {
  margin: 0;
}
.status-inner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px 8px 12px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 12px;
}
.status-text {
  margin: 0;
  flex: 1 1 auto;
  white-space: pre-wrap;
  word-break: break-word;
  font: inherit;
}
.status-close {
  flex: 0 0 auto;
  align-self: center;
  width: 18px;
  height: 18px;
  line-height: 16px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 14px;
  opacity: 0.55;
  cursor: pointer;
}
.status-close:hover {
  opacity: 1;
  border-color: currentColor;
}
.status-error {
  border: 1px solid var(--error);
  background: #3c2020;
  color: var(--error);
}
.diff-panel {
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #252526;
  overflow: auto;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.diff-empty {
  padding: 16px;
  color: var(--muted);
}
.diff-panel.diff-error .diff-body {
  color: var(--error);
}
.diff-head {
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: #2d2d30;
}
.diff-summary:not(.diff-worktree-file) > .diff-head {
  padding: 12px 14px 10px;
}
.diff-subject {
  color: var(--fg);
  word-break: break-word;
}
.diff-summary:not(.diff-worktree-file) > .diff-head > .diff-subject {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
}
/* Repo page: the commit reader sits flush beside the graph. */
.main-grid > .diff-panel {
  border: 0;
  border-radius: 0;
  background: var(--bg);
}
.main-grid > .diff-panel > .diff-head {
  padding: 18px 20px 14px;
  border-bottom: 0;
  background: transparent;
}
.main-grid > .diff-summary:not(.diff-worktree-file) > .diff-head > .diff-subject {
  font-size: 16px;
  font-weight: 700;
}
.main-grid > .diff-panel .diff-meta {
  margin-top: 6px;
  font-size: 12px;
}
.main-grid > .diff-panel > .diff-files-block {
  margin: 0 20px 14px;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.main-grid > .diff-panel .diff-files-head {
  padding: 8px 12px 6px;
  border-bottom: 1px solid #2a2a2a;
}
.main-grid > .diff-panel .diff-files {
  padding: 4px 12px;
}
.main-grid > .diff-panel .diff-file-btn {
  padding: 5px 8px;
}
.main-grid > .diff-panel > .diff-patch-slot:not(:empty) {
  margin: 0 20px 20px;
  padding: 10px 12px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.diff-subject .msg-type {
  font-weight: 400;
}
.diff-meta {
  margin-top: 4px;
  color: var(--muted);
  font-size: 11px;
}
.diff-meta-sha {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
}
.diff-meta-sha:hover {
  color: var(--fg);
}
.diff-meta-sha .copy-btn {
  opacity: 0;
}
.diff-meta-sha:hover .copy-btn {
  opacity: 0.7;
}
.diff-message-body {
  max-height: 128px;
  margin: 8px 0 0;
  padding: 8px 0 1px;
  overflow: auto;
  border: 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: transparent;
  color: #c6c6c6;
  font: inherit;
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  scrollbar-gutter: stable;
}
.diff-tags {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.diff-tag {
  font-size: 11px;
  color: #d6bce8;
}
.diff-tag-name {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  max-width: 100%;
  font-weight: 600;
}
.diff-tag-name .tag-ico {
  display: block;
  flex-shrink: 0;
}
.diff-tag-message {
  margin: 4px 0 0;
  padding: 0;
  border: none;
  background: transparent;
  color: rgba(214, 188, 232, 0.82);
  font: inherit;
  font-size: 11px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}
.diff-worktree-file .diff-head {
  padding: 7px 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.diff-worktree-file .diff-subject {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
  color: var(--fg);
  font-weight: 600;
  cursor: pointer;
}
.diff-worktree-file .diff-subject .copy-btn {
  flex: 0 0 auto;
  visibility: hidden;
}
.diff-worktree-file .diff-subject .copy-btn:hover {
  opacity: 0.7;
  background: transparent;
}
.diff-worktree-file .diff-subject:hover .copy-btn,
.diff-worktree-file .diff-subject:focus-within .copy-btn {
  visibility: visible;
}
.diff-worktree-file .diff-subject:hover .diff-subject-path,
.diff-worktree-file .diff-subject:focus-within .diff-subject-path {
  color: var(--accent);
}
.worktree-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin-left: auto;
}
.worktree-action-btn {
  font: inherit;
  font-size: 11px;
  text-decoration: none;
  cursor: pointer;
  padding: 5px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: #2d2d2d;
  color: var(--fg);
  white-space: nowrap;
}
.worktree-action-btn:hover {
  background: rgba(86, 156, 214, 0.12);
  border-color: var(--accent);
  color: var(--accent);
}
.worktree-action-danger:hover,
.worktree-action-danger.confirm-armed {
  border-color: var(--error);
  color: var(--error);
  background: color-mix(in srgb, var(--error) 12%, transparent);
}
.diff-subject-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
/* Same palette as compare: syntax colors on muted row backgrounds; lines never wrap. */
.diff-lines {
  width: max-content;
  min-width: 100%;
  line-height: 20px;
}
.diff-row {
  display: grid;
  grid-template-columns: calc(4ch + 8px) calc(4ch + 8px) minmax(0, 1fr);
  background: #1f1f1f;
}
.diff-ln {
  position: sticky;
  background: inherit;
  text-align: right;
  padding-right: 8px;
  color: var(--muted);
  font-size: 10px;
  user-select: none;
}
.diff-ln-old { left: 0; }
.diff-ln-new { left: calc(4ch + 8px); }
.diff-ln-text {
  padding: 0 12px 0 8px;
  white-space: pre;
}
.diff-row-add { background: var(--diff-add-row); }
.diff-row-del { background: var(--diff-del-row); }
.diff-word-chg { color: #f5f5f5; border-radius: 2px; }
.diff-row-add .diff-word-chg { background: var(--diff-add-word); }
.diff-row-del .diff-word-chg { background: var(--diff-del-word); }
.diff-row-hunk {
  margin-top: 8px;
  color: var(--muted);
  background: #252526;
}
.diff-row-hunk.diff-hunk-first { margin-top: 0; }
.diff-row-meta { color: var(--muted); }
.diff-files-block {
  border-bottom: 1px solid var(--border);
  outline: none;
}
.diff-files-head {
  padding: 6px 12px 2px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.diff-files-count {
  font-weight: normal;
  opacity: 0.85;
}
.commit-line-counts {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
  text-transform: none;
  white-space: nowrap;
}
.diff-files-empty {
  padding: 8px 12px 12px;
  color: var(--muted);
  font-size: 12px;
}
.diff-patch-slot {
  flex: 0 0 auto;
  min-height: 0;
  padding: 0;
  display: block;
  background: #1f1f1f;
}
.diff-patch-slot:not(:empty) {
  padding: 10px 12px 12px;
  border-top: 1px solid var(--border);
}
.image-preview {
  padding: 20px;
  text-align: center;
}
.image-preview img {
  display: block;
  max-width: 100%;
  max-height: 65vh;
  width: auto;
  height: auto;
  margin: 0 auto;
  object-fit: contain;
  background: repeating-conic-gradient(#303030 0% 25%, #252525 0% 50%) 0 / 16px 16px;
}
.image-preview-note {
  color: var(--muted);
  margin-bottom: 12px;
}
.diff-patch-pre {
  margin: 0 !important;
  padding: 0 !important;
  flex: 0 0 auto;
  min-height: 0;
  overflow-x: auto !important;
  overscroll-behavior-x: contain;
  white-space: normal;
}
.diff-patch-error {
  color: var(--error) !important;
  white-space: pre-wrap !important;
}
.diff-patch-empty {
  color: var(--muted) !important;
}
.diff-files {
  margin: 0;
  padding: 8px 12px;
  list-style: none;
}
.diff-files li {
  display: flex;
}
.diff-file-btn {
  all: unset;
  cursor: pointer;
  box-sizing: border-box;
  display: flex;
  gap: 8px;
  align-items: baseline;
  width: 100%;
  min-width: 0;
  padding: 3px 8px;
  margin: 0 -8px;
  border-left: 2px solid transparent;
  border-radius: 3px;
  color: inherit;
}
.diff-file-btn:hover .file-path {
  color: var(--accent);
}
.diff-file-btn.diff-file-selected {
  background: rgba(86, 156, 214, 0.2);
  border-left-color: var(--accent);
  box-shadow: inset 0 0 0 1px rgba(86, 156, 214, 0.35);
}
.diff-file-btn.diff-file-selected .file-path {
  color: var(--accent);
  font-weight: 700;
}
.diff-file-btn:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 2px;
}
.file-status {
  display: inline-block;
  width: 1.5em;
  flex-shrink: 0;
  color: var(--muted);
}
.file-A { color: var(--success); }
.file-D { color: var(--error); }
.file-M { color: var(--modified); }
.file-R { color: var(--accent); }
.file-path { word-break: break-all; flex: 1; min-width: 0; }
.file-num {
  flex-shrink: 0;
  margin-left: auto;
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}
.file-num-add { color: var(--success); }
.file-num-del { color: var(--error); }
.file-num-new { color: var(--accent); }
.file-num-binary { color: var(--muted); font-style: italic; }
.diff-body {
  margin: 0;
  padding: 10px 12px;
  overflow: visible;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: inherit;
  font-size: 12px;
  flex: 0 0 auto;
  min-height: 0;
}

.workspace-page {
  width: 100%;
  height: 100vh;
  min-height: 0;
  padding: 12px 16px;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  gap: 10px;
  overflow: hidden;
}
.workspace-page:has(.workspace-inspector:not([hidden])) {
  grid-template-rows: minmax(230px, 46%) minmax(260px, 1fr);
}
.workspace-board {
  min-height: 0;
  overflow: auto;
  padding: 1px 4px 8px 1px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  grid-auto-rows: max-content;
  align-content: start;
  gap: 10px;
  scrollbar-gutter: stable;
}
.workspace-empty { color: var(--muted); font-size: 12px; }
.workspace-repo-card {
  min-width: 0;
  overflow: hidden;
  position: relative;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: #252526;
  box-shadow: 0 1px 0 rgba(255, 255, 255, 0.025);
  display: flex;
  flex-direction: column;
}
.workspace-repo-card.workspace-repo-dirty {
  --dirty-border: color-mix(in srgb, var(--modified) 40%, #252526);
  border-color: var(--dirty-border);
}
.workspace-repo-card.workspace-repo-dirty .workspace-card-head {
  background: color-mix(in srgb, var(--modified) 15%, #2a2a2c);
  border-bottom-color: var(--dirty-border);
}
/* Quiet cards dim and lose color until hovered or keyboard-focused. */
.workspace-repo-card.workspace-repo-inactive:not(:hover):not(:focus-within) {
  filter: grayscale(1);
  opacity: .68;
  border-color: var(--border);
}
.workspace-repo-card.workspace-repo-inactive:not(:hover):not(:focus-within) .workspace-card-head {
  background: #2a2a2c;
  border-bottom-color: var(--border);
}
.workspace-card-head {
  min-height: 44px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  background: #2a2a2c;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
}
.workspace-card-head:focus-visible {
  position: relative;
  z-index: 1;
  outline: 1px solid var(--accent);
  outline-offset: -2px;
}
.workspace-card-head:hover .workspace-repo-name {
  color: var(--accent);
}
.workspace-repo-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--fg);
  font-weight: 700;
  font-size: 13px;
}
.workspace-open-hint {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
}
.workspace-open-hint svg {
  display: block;
}
.workspace-card-head:hover .workspace-open-hint {
  color: var(--accent);
}
.workspace-drag-handle {
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 18px;
  height: 11px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #626262;
  opacity: 0;
  font: inherit;
  font-size: 10px;
  line-height: 1;
  cursor: grab;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity 120ms ease;
}
.workspace-drag-handle .workspace-drag-glyph {
  display: inline-block;
  transform: rotate(90deg);
}
.workspace-repo-card:hover .workspace-drag-handle,
.workspace-drag-handle:focus-visible {
  opacity: 1;
}
.workspace-drag-handle:hover {
  color: var(--fg);
}
.workspace-drag-handle:active {
  cursor: grabbing;
}
.workspace-repo-card.workspace-card-dragging {
  outline: 1px dashed rgba(86, 156, 214, 0.7);
  outline-offset: -2px;
  opacity: 0.32;
}
body.workspace-reordering {
  cursor: grabbing;
  user-select: none;
}
.workspace-timeline {
  padding: 2px 0 5px;
}
.workspace-worktree-summary {
  width: 100%;
  min-height: 33px;
  min-width: 0;
  margin: 0;
  padding: 6px 10px 6px 12px;
  border: 0;
  border-bottom: 1px solid var(--border);
  border-left: 2px solid transparent;
  border-radius: 0;
  background: #252526;
  color: var(--muted);
  font: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
}
.workspace-worktree-summary:hover {
  background: rgba(255, 255, 255, 0.035);
  color: var(--fg);
}
.workspace-worktree-summary:focus-visible {
  position: relative;
  z-index: 1;
  outline: 1px solid var(--accent);
  outline-offset: -2px;
}
.workspace-worktree-summary.workspace-row-selected {
  border-left-color: var(--accent);
  background: rgba(86, 156, 214, 0.13);
}
.workspace-worktree-summary.workspace-worktree-dirty {
  color: var(--fg);
}
.workspace-worktree-label {
  min-width: 0;
  flex: 1;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.workspace-worktree-label > span:first-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
}
.workspace-worktree-stats {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: 9px;
  white-space: nowrap;
}
.workspace-timeline .log-lines {
  padding: 3px 0;
}
.workspace-repo-card .log-row {
  padding-left: 10px;
  padding-right: 10px;
}
.workspace-repo-card [data-commit-row] {
  cursor: pointer;
}
.workspace-repo-card .branch-prefix {
  min-width: 0;
  max-width: min(42%, 180px);
  overflow: hidden;
}
.workspace-repo-card .log-row-head .branch-prefix {
  max-width: min(50%, 220px);
}
.workspace-repo-card [data-commit-ignore] {
  cursor: default;
}
.workspace-repo-card .log-row.workspace-row-selected {
  box-shadow: inset 3px 0 0 0 var(--accent);
  background: rgba(86, 156, 214, 0.14);
}
.workspace-depth-toggle {
  width: 100%;
  height: 15px;
  flex: 0 0 15px;
  margin-top: auto;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.workspace-depth-toggle:focus-visible {
  position: relative;
  z-index: 1;
  outline: 1px solid var(--accent);
  outline-offset: -2px;
}
.workspace-depth-toggle:disabled {
  cursor: wait;
  opacity: 0.45;
}
.workspace-depth-chevron {
  pointer-events: none;
  opacity: 0.28;
  transition:
    opacity 120ms ease,
    transform 120ms ease-out;
}
.workspace-depth-toggle:active:not(:disabled) .workspace-depth-chevron {
  transform: scale(0.88);
}
@media (hover: hover) and (pointer: fine) {
  .workspace-depth-toggle:hover .workspace-depth-chevron {
    opacity: 0.78;
  }
}
.workspace-repo-error {
  min-height: 120px;
}
.workspace-repo-error pre {
  margin: 0;
  padding: 12px;
  color: var(--error);
  white-space: pre-wrap;
  font: inherit;
  font-size: 11px;
}
.workspace-inspector {
  min-height: 0;
  overflow: hidden;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  position: relative;
  border-radius: 7px;
  background: #1e1f20;
  box-shadow:
    0 -12px 30px rgba(0, 0, 0, 0.26),
    0 0 0 1px rgba(255, 255, 255, 0.035);
}
.workspace-inspector[hidden] {
  display: none;
}
.workspace-inspector-context {
  width: 100%;
  min-height: 31px;
  padding: 5px 10px;
  position: relative;
  border: 1px solid #3a3c40;
  border-top-color: rgba(86, 156, 214, 0.34);
  border-bottom: 0;
  border-radius: 6px 6px 0 0;
  background: #28292c;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
}
.workspace-inspector-context:hover {
  border-top-color: rgba(86, 156, 214, 0.62);
  background: #2d2e31;
}
.workspace-inspector-context:focus-visible {
  z-index: 1;
  outline: 1px solid var(--accent);
  outline-offset: -2px;
}
.workspace-inspector-context:active {
  background: #303135;
}
.workspace-inspector-context strong {
  color: var(--fg);
  font-size: 11px;
}
.workspace-inspector-context span {
  color: var(--muted);
  font-size: 10px;
}
.workspace-inspector-chevron {
  position: absolute;
  top: 8px;
  left: 50%;
  color: #92969c;
  opacity: 0;
  pointer-events: none;
  transform: translateX(-50%);
  transition: opacity 120ms ease;
}
.workspace-inspector-context:focus-visible
  .workspace-inspector-chevron,
.workspace-inspector-context:active
  .workspace-inspector-chevron {
  opacity: 0.82;
}
@media (hover: hover) and (pointer: fine) {
  .workspace-inspector-context:hover
    .workspace-inspector-chevron {
    opacity: 0.82;
  }
}
.workspace-inspector-close-hint {
  min-width: 64px;
  height: 24px;
  margin-left: auto;
  padding: 0 6px;
  color: var(--muted);
  font-size: 9px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.workspace-inspector-close-hint kbd {
  padding: 1px 4px;
  border: 1px solid #484a4e;
  border-radius: 3px;
  background: #222326;
  color: #a3a6aa;
  font: inherit;
  font-size: 8px;
  line-height: 1.35;
}
.workspace-inspector-close-hint > span {
  color: inherit;
  font-size: inherit;
}
.workspace-inspector > .diff-panel {
  border-radius: 0 0 6px 6px;
  border-color: #3a3c40;
  background: #202122;
}
.workspace-inspector > .diff-panel.diff-summary > .diff-head {
  background: #252629;
  border-bottom-color: #3a3c40;
}
.workspace-inspector .diff-patch-slot {
  background: #1e1f20;
}
.workspace-inspector .diff-patch-placeholder {
  height: 100%;
  min-height: 88px;
  padding: 18px;
  color: var(--muted);
  font-size: 11px;
  display: grid;
  place-items: center;
  text-align: center;
}
.workspace-file-groups {
  padding: 4px 0 8px;
}
.workspace-file-group + .workspace-file-group {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}
.workspace-file-group-head {
  padding: 4px 12px 2px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.workspace-file-group-head span:last-child {
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}
.workspace-file-group-staged .workspace-file-group-head {
  color: color-mix(in srgb, var(--success) 78%, transparent);
}
.workspace-file-group-unstaged .workspace-file-group-head {
  color: color-mix(in srgb, var(--modified) 72%, transparent);
}
.workspace-file-group-untracked .workspace-file-group-head {
  color: rgba(86, 156, 214, 0.76);
}
.workspace-file-group .diff-files {
  padding: 1px 12px 4px;
}

@media (min-width: 900px) {
  .workspace-inspector > .diff-panel.diff-summary {
    display: grid;
    grid-template-columns: clamp(260px, 24vw, 420px) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    overflow: hidden;
  }
  .workspace-inspector > .diff-panel.diff-summary > .diff-head {
    grid-column: 1 / -1;
    min-width: 0;
  }
  .workspace-inspector > .diff-panel.diff-summary > .diff-files-block {
    grid-column: 1;
    grid-row: 2;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    border-right: 1px solid var(--border);
    border-bottom: 0;
    background: #202122;
    scrollbar-gutter: stable;
  }
  .workspace-inspector > .diff-panel.diff-summary > .diff-patch-slot {
    grid-column: 2;
    grid-row: 2;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    border-top: 0;
    scrollbar-gutter: stable;
  }
  .workspace-inspector
    > .diff-panel.diff-summary
    > .diff-patch-slot:not(:empty) {
    border-top: 0;
  }
}

@media (max-width: 760px) {
  .workspace-page {
    padding: 8px;
  }
  .workspace-page:has(.workspace-inspector:not([hidden])) {
    grid-template-rows: minmax(240px, 52%) minmax(220px, 1fr);
  }
  .workspace-board {
    grid-template-columns: minmax(280px, 1fr);
  }
  .workspace-card-head {
    min-height: 40px;
  }
}
`

const EMPTY_DIFF_HTML =
  '<div id="diff" class="diff-panel diff-empty">Select a commit to see what changed</div>'

const KEY_SCRIPT =
  `var EMPTY_DIFF = ${JSON.stringify(EMPTY_DIFF_HTML)};` +
  `
function withRepo(url) {
  var repo = document.body.dataset ? document.body.dataset.repo : '';
  if (!repo) return url;
  var next = new URL(url, location.origin);
  next.searchParams.set('repo', repo);
  return next.pathname + next.search;
}

function syncViewingHighlight() {
  var inp = document.getElementById('viewing-sha');
  var sha = inp && inp.value ? String(inp.value).trim().toLowerCase() : '';
  document.querySelectorAll('.log-row-commit').forEach(function (row) {
    var ds = row.getAttribute('data-sha');
    var match = !!(sha && ds && ds.toLowerCase() === sha);
    row.classList.toggle('log-row-viewing', match);
  });
}

function clearSelectedFiles() {
  document.querySelectorAll('.diff-file-selected, .wt-file-selected').forEach(function (b) {
    b.classList.remove('diff-file-selected');
    b.classList.remove('wt-file-selected');
    b.removeAttribute('aria-current');
  });
}

function syncWorktreeFileSelection() {
  var diff = document.getElementById('diff');
  var kind = diff && diff.dataset ? diff.dataset.worktreeKind : '';
  var path = diff && diff.dataset ? diff.dataset.worktreePath : '';
  document.querySelectorAll('.wt-file-selected').forEach(function (b) {
    b.classList.remove('wt-file-selected');
    b.removeAttribute('aria-current');
  });
  if (!kind || !path) return;
  document.querySelectorAll('.wt-file-btn').forEach(function (btn) {
    var ds = btn.dataset || {};
    var match = ds.kind === kind && ds.path === path;
    btn.classList.toggle('wt-file-selected', match);
    if (match) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
}

function syncWorkspaceSelection() {
  var inspector = document.getElementById('workspace-inspector');
  var repo = inspector && inspector.dataset ? inspector.dataset.workspaceRepo : '';
  var sha = inspector && inspector.dataset ? inspector.dataset.workspaceSha : '';
  var kind = inspector && inspector.dataset ? inspector.dataset.workspaceKind : '';
  document.querySelectorAll('[data-workspace-select]').forEach(function (row) {
    var ds = row.dataset || {};
    var match = !!repo && ds.repo === repo && (
      (sha && ds.workspaceSelect === 'commit' && ds.sha === sha) ||
      (kind === 'worktree' && ds.workspaceSelect === 'worktree')
    );
    row.classList.toggle('workspace-row-selected', match);
    if (match) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  });
}

var workspaceBoardScrollTop = null;

function revealWorkspaceInspectorRepo() {
  var board = document.getElementById('workspace-board');
  var inspector = document.getElementById('workspace-inspector');
  var repo = inspector && inspector.dataset ? inspector.dataset.workspaceRepo : '';
  if (!board || !repo) return;
  var card = Array.from(board.querySelectorAll('[data-workspace-repo]')).find(function (item) {
    return item.dataset && item.dataset.workspaceRepo === repo;
  });
  if (!card) return;

  var boardRect = board.getBoundingClientRect();
  var cardRect = card.getBoundingClientRect();
  var target = cardRect.height <= boardRect.height
    ? card
    : card.querySelector('.workspace-row-selected') || card;
  var targetRect = target.getBoundingClientRect();
  var edge = 4;
  var delta = 0;
  if (targetRect.top < boardRect.top + edge) {
    delta = targetRect.top - boardRect.top - edge;
  } else if (targetRect.bottom > boardRect.bottom - edge) {
    delta = targetRect.bottom - boardRect.bottom + edge;
  }
  if (delta !== 0) {
    var reduceMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    board.scrollTo({
      top: board.scrollTop + delta,
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  }
}

function closeWorkspaceInspector() {
  var inspector = document.getElementById('workspace-inspector');
  if (!inspector || inspector.hasAttribute('hidden')) return false;
  inspector.outerHTML = '<section id="workspace-inspector" class="workspace-inspector" hidden></section>';
  syncWorkspaceSelection();
  return true;
}

function clearConfirmButton(btn) {
  var old = btn.getAttribute('data-confirm-original');
  if (old !== null) btn.innerHTML = old;
  btn.classList.remove('confirm-armed');
  btn.classList.remove('confirm-busy');
  btn.removeAttribute('data-confirm-armed');
  btn.removeAttribute('data-confirm-original');
  btn.removeAttribute('aria-busy');
  var timer = btn.getAttribute('data-confirm-timer');
  if (timer) clearTimeout(Number(timer));
  btn.removeAttribute('data-confirm-timer');
}

function armConfirmBusy(btn) {
  var busyLabel = btn.getAttribute('data-confirm-busy-label');
  if (!busyLabel) return false;
  var timer = btn.getAttribute('data-confirm-timer');
  if (timer) clearTimeout(Number(timer));
  btn.removeAttribute('data-confirm-timer');
  btn.removeAttribute('data-confirm-armed');
  btn.classList.remove('confirm-armed');
  btn.textContent = busyLabel;
  btn.classList.add('confirm-busy');
  btn.setAttribute('aria-busy', 'true');
  return true;
}

function clearOtherConfirmButtons(btn) {
  document.querySelectorAll('[data-confirm-armed="true"]').forEach(function (other) {
    if (other !== btn) clearConfirmButton(other);
  });
}

document.addEventListener('DOMContentLoaded', function () {
  syncViewingHighlight();
  syncWorktreeFileSelection();
  syncWorkspaceSelection();
  var board = document.getElementById('workspace-board');
  var focusParams = new URLSearchParams(location.search);
  var focusRepo = focusParams.get('repo');
  if (board && focusRepo) {
    var card = Array.from(board.querySelectorAll('[data-workspace-repo]')).find(function (item) {
      return item.dataset && item.dataset.workspaceRepo === focusRepo;
    });
    if (card) card.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  if (board && focusParams.has('repo')) {
    var cleanLocation = new URL(location.href);
    cleanLocation.searchParams.delete('repo');
    history.replaceState(
      history.state,
      '',
      cleanLocation.pathname + cleanLocation.search + cleanLocation.hash
    );
  }
});

document.addEventListener('click', function (e) {
  var btn = e.target && e.target.closest && e.target.closest('[data-confirm-label]');
  if (!btn) {
    clearOtherConfirmButtons(null);
    return;
  }
  clearOtherConfirmButtons(btn);
  if (btn.getAttribute('data-confirm-armed') === 'true') {
    if (!armConfirmBusy(btn)) clearConfirmButton(btn);
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  btn.setAttribute('data-confirm-armed', 'true');
  btn.setAttribute('data-confirm-original', btn.innerHTML);
  btn.textContent = '✓ ' + (btn.getAttribute('data-confirm-label') || 'confirm');
  btn.classList.add('confirm-armed');
  var timer = setTimeout(function () { clearConfirmButton(btn); }, 3000);
  btn.setAttribute('data-confirm-timer', String(timer));
}, true);

document.body.addEventListener('htmx:afterSwap', function (e) {
  var t = e.detail && e.detail.target;
  if (!t || !t.id) return;
  if (t.id === 'diff' || t.id === 'graph' || t.id === 'graph-log') {
    syncViewingHighlight();
    syncWorktreeFileSelection();
  }
  if (t.id === 'worktree') syncWorktreeFileSelection();
  if (t.id === 'workspace-board' || t.id === 'workspace-inspector') {
    syncWorkspaceSelection();
  }
  if (t.id === 'workspace-inspector') {
    requestAnimationFrame(revealWorkspaceInspectorRepo);
  }
  if (t.id === 'workspace-board') {
    var board = document.getElementById('workspace-board');
    if (board && workspaceBoardScrollTop !== null) {
      board.scrollTop = workspaceBoardScrollTop;
    }
    workspaceBoardScrollTop = null;
  }
});

document.body.addEventListener('htmx:beforeSwap', function (e) {
  var t = e.detail && e.detail.target;
  if (t && t.id === 'workspace-board') {
    workspaceBoardScrollTop = t.scrollTop;
  }
});

document.body.addEventListener('htmx:historyRestore', function () {
  syncWorkspaceSelection();
});

document.addEventListener('click', function (e) {
  var close = e.target && e.target.closest &&
    e.target.closest('.workspace-inspector-collapse');
  if (!close) return;
  e.preventDefault();
  closeWorkspaceInspector();
});

document.addEventListener('click', function (e) {
  var target = e.target && e.target.closest ? e.target : null;
  var row = target && target.closest('[data-workspace-select="commit"]');
  if (!row) return;
  if (target.closest('button, a, input, select, textarea, [data-copy], [data-commit-ignore]')) return;
  var trigger = row.querySelector('[data-commit-trigger]');
  if (trigger) trigger.click();
});

document.addEventListener('click', function (e) {
  var row = e.target && e.target.closest && e.target.closest('[data-workspace-select]');
  if (!row || row.getAttribute('aria-current') !== 'true') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  closeWorkspaceInspector();
}, true);

document.addEventListener('click', function (e) {
  var fileBtn = e.target && e.target.closest && e.target.closest('.diff-file-btn, .wt-file-btn');
  if (!fileBtn) return;
  clearSelectedFiles();
  fileBtn.classList.add(fileBtn.matches('.wt-file-btn') ? 'wt-file-selected' : 'diff-file-selected');
  fileBtn.setAttribute('aria-current', 'true');
});

document.addEventListener('click', function (e) {
  var row = e.target && e.target.closest && e.target.closest('[data-workspace-select]');
  if (!row) return;
  document.querySelectorAll('.workspace-row-selected').forEach(function (other) {
    other.classList.remove('workspace-row-selected');
    other.removeAttribute('aria-current');
  });
  row.classList.add('workspace-row-selected');
  row.setAttribute('aria-current', 'true');
});

document.body.addEventListener('htmx:beforeRequest', function (e) {
  var elt = e.detail && e.detail.elt;
  if (!elt || !elt.matches) return;
  if (!elt.matches('[data-confirm-busy-label]')) return;
  if (elt.classList.contains('confirm-busy')) return;
  armConfirmBusy(elt);
});

document.body.addEventListener('htmx:afterRequest', function (e) {
  var elt = e.detail && e.detail.elt;
  if (elt && elt.matches && elt.matches('[data-confirm-busy-label]') && !e.detail.successful) {
    clearConfirmButton(elt);
  }
  if (!e.detail.successful) return;
  var xhr = e.detail.xhr;
  if (!xhr) return;
});

function dismissStatus() {
  var s = document.getElementById('status');
  if (!s || !s.firstElementChild) return false;
  s.innerHTML = '';
  return true;
}

document.addEventListener('click', function (e) {
  var btn = e.target && e.target.closest && e.target.closest('.status-close');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  dismissStatus();
});

document.addEventListener('keydown', function (e) {
  if (e.target.closest('input, textarea, .repo-switcher')) return;
  if (e.key === 'Escape') {
    if (dismissStatus()) return;
    if (closeWorkspaceInspector()) return;
    const d = document.getElementById('diff');
    if (d) d.outerHTML = EMPTY_DIFF;
    syncViewingHighlight();
  }
});

document.addEventListener('click', function (e) {
  if (e.target.closest('.inline-action-btn')) return;
  var host = e.target.closest('[data-copy]');
  if (!host) return;
  var text = host.getAttribute('data-copy');
  if (!text || !navigator.clipboard || !navigator.clipboard.writeText) return;
  e.preventDefault();
  e.stopPropagation();
  navigator.clipboard.writeText(text);
  var icon = host.matches('.copy-btn') ? host : host.querySelector('.copy-btn');
  if (!icon) return;
  icon.classList.add('copy-flash');
  setTimeout(function () { icon.classList.remove('copy-flash'); }, 1500);
});
`

const REPO_SYNC_SCRIPT = `
function localServerIdentity() {
  var g = document.getElementById('graph');
  if (g && g.dataset && g.dataset.serverPid) {
    return { pid: Number(g.dataset.serverPid) };
  }
  return null;
}

function resyncPage() {
  var url = new URL(location.href);
  url.searchParams.set('_', String(Date.now()));
  location.replace(url.toString());
}

async function ensureRepoSync() {
  var local = localServerIdentity();
  if (!local || local.pid === undefined) return false;
  try {
    var r = await fetch('/healthz.json', { cache: 'no-store' });
    if (!r.ok) return false;
    var j = await r.json();
    if (String(j.pid) !== String(local.pid)) {
      resyncPage();
      return true;
    }
  } catch (_) {}
  return false;
}

ensureRepoSync();
`

const REPO_BAR_SCRIPT = `
(function () {
  // History restoration can reinsert this script. Install handlers and the poll once.
  if (window.dumbgitRepoBarInstalled) return;
  window.dumbgitRepoBarInstalled = true;
  function items(pop) {
    return Array.prototype.filter.call(pop.querySelectorAll('.repo-switcher-item'), function (a) { return !a.hidden; });
  }
  function filter(pop, q) {
    q = q.trim().toLowerCase();
    pop.querySelectorAll('.repo-switcher-item').forEach(function (a) {
      a.hidden = !!q && a.dataset.name.indexOf(q) === -1;
    });
    pop.querySelectorAll('.repo-switcher-group').forEach(function (g) {
      g.hidden = !g.querySelector('.repo-switcher-item:not([hidden])');
    });
    var empty = pop.querySelector('.repo-switcher-empty');
    if (empty) empty.hidden = items(pop).length > 0;
  }
  // A narrow strip may overflow; keep the current repo in view.
  function revealCurrent() {
    var pill = document.querySelector('.repo-pill[aria-current="page"]');
    if (pill) pill.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  revealCurrent();
  document.addEventListener('htmx:afterSwap', function (e) {
    if (e.target && e.target.id === 'repo-bar') revealCurrent();
  });
  // Edits in other repos fire no ref events, so poll like the Workspace does.
  // An open switcher is left alone so the filter and focus survive — including
  // when a poll that started before opening lands while the popover is open.
  document.addEventListener('htmx:beforeSwap', function (e) {
    if (!e.detail || !e.detail.target || e.detail.target.id !== 'repo-bar') return;
    var switcher = document.getElementById('repo-switcher');
    if (switcher && switcher.matches(':popover-open')) e.detail.shouldSwap = false;
  });
  setInterval(function () {
    if (document.visibilityState !== 'visible' || typeof htmx === 'undefined') return;
    var switcher = document.getElementById('repo-switcher');
    if (!switcher || switcher.matches(':popover-open')) return;
    var bar = document.getElementById('repo-bar');
    if (!bar || !bar.dataset.repo) return;
    // The bar names its repo itself: Compare pages carry no body-level repo.
    htmx.ajax('GET', '/fragment/repo-bar?repo=' + encodeURIComponent(bar.dataset.repo), { target: '#repo-bar', swap: 'outerHTML' });
  }, 5000);
  document.addEventListener('toggle', function (e) {
    var pop = e.target;
    if (!pop.classList || !pop.classList.contains('repo-switcher')) return;
    if (e.newState !== 'closed') return;
    // autofocus already focused the filter on open; start fresh next time.
    pop.querySelector('.repo-switcher-filter').value = '';
    filter(pop, '');
  }, true);
  document.addEventListener('input', function (e) {
    if (!e.target.classList.contains('repo-switcher-filter')) return;
    filter(e.target.closest('.repo-switcher'), e.target.value);
  });
  document.addEventListener('keydown', function (e) {
    var pop = e.target.closest && e.target.closest('.repo-switcher');
    if (!pop) return;
    var list = items(pop);
    var input = pop.querySelector('.repo-switcher-filter');
    var at = list.indexOf(e.target);
    if (e.key === 'Enter' && e.target === input && list.length) {
      e.preventDefault();
      location.href = list[0].href;
    } else if (e.key === 'ArrowDown' && list.length) {
      e.preventDefault();
      list[Math.min(at + 1, list.length - 1)].focus();
    } else if (e.key === 'ArrowUp' && e.target !== input) {
      e.preventDefault();
      (at > 0 ? list[at - 1] : input).focus();
    }
  });
})();
`

const SSE_SCRIPT = `
(function () {
  var DISCONNECT_MS = 3000;
  function overlayEl() {
    return document.getElementById('sse-disconnect-overlay');
  }
  function showDisconnect() {
    var el = overlayEl();
    if (!el) return;
    el.classList.add('is-visible');
    el.setAttribute('aria-hidden', 'false');
  }
  function hideDisconnect() {
    var el = overlayEl();
    if (!el) return;
    el.classList.remove('is-visible');
    el.setAttribute('aria-hidden', 'true');
  }
  function start() {
    if (typeof htmx === 'undefined') { setTimeout(start, 50); return; }
    var es = new EventSource('/events');
    var showTimer = null;
    es.addEventListener('open', function () {
      if (showTimer) { clearTimeout(showTimer); showTimer = null; }
      hideDisconnect();
      ensureRepoSync();
    });
    es.addEventListener('ready', function () {
      ensureRepoSync();
    });
    es.addEventListener('error', function () {
      if (showTimer) clearTimeout(showTimer);
      showTimer = setTimeout(function () {
        showTimer = null;
        if (es.readyState !== EventSource.OPEN) showDisconnect();
      }, DISCONNECT_MS);
    });
    es.addEventListener('changed', function () {
      var graphLog = document.getElementById('graph-log');
      var limRaw = graphLog && graphLog.dataset ? graphLog.dataset.graphLimit : '';
      var lim = parseInt(String(limRaw || '50'), 10);
      if (!Number.isFinite(lim) || lim < 10) lim = 50;
      htmx.ajax('GET', withRepo('/fragment/graph?limit=' + encodeURIComponent(String(lim))), { target: '#graph', swap: 'outerHTML' });
    });
  }
  start();
})();
`

const RESIZER_SCRIPT = `
(function () {
  // Pixels, not a ratio: the graph needs a fixed width, so extra screen goes to the diff.
  var KEY = 'dumbgit:graph-px';
  var MIN_GRAPH_PX = 320;
  function clampPx(n) {
    if (!Number.isFinite(n)) return null;
    // CSS caps the width so the diff keeps its minimum on narrow windows.
    return Math.round(Math.max(MIN_GRAPH_PX, n));
  }
  function applyPx(px) {
    var grid = document.querySelector('.main-grid');
    if (!grid) return;
    grid.style.setProperty('--graph-w', px + 'px');
  }
  function loadPx() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (_) {}
    if (raw == null) return;
    var n = clampPx(Number(raw));
    if (n != null) applyPx(n);
  }
  function savePx(px) {
    try { localStorage.setItem(KEY, String(px)); } catch (_) {}
  }
  function attach() {
    var resizer = document.querySelector('.main-resizer');
    var grid = document.querySelector('.main-grid');
    if (!resizer || !grid) return;
    var dragging = false;
    var pointerId = null;
    resizer.addEventListener('pointerdown', function (e) {
      dragging = true;
      pointerId = e.pointerId;
      try { resizer.setPointerCapture(pointerId); } catch (_) {}
      document.body.classList.add('main-grid-dragging');
      e.preventDefault();
    });
    resizer.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var rect = grid.getBoundingClientRect();
      if (rect.width <= 0) return;
      var max = rect.width - 8 - 280;
      var px = clampPx(Math.min(max, e.clientX - rect.left));
      if (px != null) applyPx(px);
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      try { resizer.releasePointerCapture(pointerId); } catch (_) {}
      document.body.classList.remove('main-grid-dragging');
      var n = parseFloat(grid.style.getPropertyValue('--graph-w'));
      if (Number.isFinite(n)) savePx(n);
    }
    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);
    resizer.addEventListener('dblclick', function () {
      try { localStorage.removeItem(KEY); } catch (_) {}
      var grid = document.querySelector('.main-grid');
      if (grid) grid.style.removeProperty('--graph-w');
    });
  }
  loadPx();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attach);
  } else {
    attach();
  }
})();
`

const WT_POLL_SCRIPT = `
setInterval(async function () {
  if (document.visibilityState !== 'visible') return;
  if (typeof htmx === 'undefined') return;
  if (await ensureRepoSync()) return;
  var w = document.getElementById('worktree');
  if (w) {
    htmx.ajax('GET', withRepo('/fragment/worktree'), { target: '#worktree', swap: 'outerHTML' });
  }
}, 3000);
`

const WORKSPACE_POLL_SCRIPT = `
// Keep the arrangement steady while reading a diff or interacting with a card.
// Fresh contents still arrive; reorder on the next idle poll.
document.body.addEventListener('htmx:beforeSwap', function (event) {
  if (event.detail.target.id !== 'workspace-board') return;
  var board = document.getElementById('workspace-board');
  var inspector = document.getElementById('workspace-inspector');
  if (!board || !(board.matches(':hover') || board.contains(document.activeElement) ||
      (inspector && !inspector.hidden))) return;
  var template = document.createElement('template');
  template.innerHTML = event.detail.serverResponse;
  var next = template.content.querySelector('#workspace-board');
  if (!next) return;
  var ordered = document.createDocumentFragment();
  var cards = Array.from(next.querySelectorAll('.workspace-repo-card'));
  board.querySelectorAll('.workspace-repo-card').forEach(function (oldCard) {
    var card = cards.find(function (candidate) {
      return candidate.dataset.workspaceRepo === oldCard.dataset.workspaceRepo;
    });
    if (card) ordered.appendChild(card);
  });
  next.prepend(ordered);
  event.detail.serverResponse = next.outerHTML;
});

setInterval(function () {
  if (document.visibilityState !== 'visible') return;
  if (typeof htmx === 'undefined') return;
  if (document.body.classList.contains('workspace-reordering')) return;
  var board = document.getElementById('workspace-board');
  if (!board) return;
  var limit = board.dataset ? board.dataset.workspaceLimit : '5';
  htmx.ajax('GET', '/fragment/workspace?limit=' + encodeURIComponent(limit || '5'), {
    target: '#workspace-board',
    swap: 'outerHTML',
  });
}, 5000);
`

const WORKSPACE_REORDER_SCRIPT = `
(function () {
  var draggedCard = null;
  var draggedHandle = null;
  var initialOrder = '';

  function boardOrder(board) {
    return Array.from(board.querySelectorAll('.workspace-repo-card'))
      .map(function (card) { return card.dataset.workspaceRepo || ''; })
      .filter(Boolean);
  }

  document.addEventListener('dragstart', function (event) {
    var handle = event.target && event.target.closest &&
      event.target.closest('.workspace-drag-handle');
    if (!handle) return;
    var card = handle.closest('.workspace-repo-card');
    var board = card && card.closest('#workspace-board');
    if (!card || !board) return;

    draggedCard = card;
    draggedHandle = handle;
    initialOrder = boardOrder(board).join('\\n');
    card.classList.add('workspace-card-dragging');
    handle.setAttribute('aria-grabbed', 'true');
    document.body.classList.add('workspace-reordering');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(
        'text/plain',
        card.dataset.workspaceRepo || '',
      );
    }
  });

  document.addEventListener('dragover', function (event) {
    if (!draggedCard) return;
    var target = event.target && event.target.closest &&
      event.target.closest('.workspace-repo-card');
    if (!target || target === draggedCard) return;
    var board = target.closest('#workspace-board');
    if (!board || draggedCard.closest('#workspace-board') !== board) return;
    if (target.classList.contains('workspace-repo-inactive') !==
        draggedCard.classList.contains('workspace-repo-inactive')) return;

    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    var rect = target.getBoundingClientRect();
    var insertBefore = event.clientX < rect.left + rect.width / 2;
    board.insertBefore(
      draggedCard,
      insertBefore ? target : target.nextSibling,
    );
  });

  document.addEventListener('drop', function (event) {
    if (draggedCard) event.preventDefault();
  });

  document.addEventListener('dragend', function () {
    if (!draggedCard) return;
    var board = draggedCard.closest('#workspace-board');
    draggedCard.classList.remove('workspace-card-dragging');
    if (draggedHandle) draggedHandle.setAttribute('aria-grabbed', 'false');
    var repos = board ? boardOrder(board) : [];
    var changed = repos.join('\\n') !== initialOrder;
    draggedCard = null;
    draggedHandle = null;
    initialOrder = '';

    if (!changed) {
      document.body.classList.remove('workspace-reordering');
      return;
    }
    fetch('/workspace/repo/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repos: repos }),
    }).finally(function () {
      document.body.classList.remove('workspace-reordering');
    });
  });
})();
`

export function Layout(props: {
  children: unknown
  title?: string
  repoPath?: string
}) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title ?? 'dumbgit'}</title>
        <script>{raw(HTMX_SCRIPT)}</script>
        <style>{raw(CSS)}</style>
      </head>
      <body
        data-repo={props.repoPath}
        hx-vals={
          props.repoPath
            ? JSON.stringify({ repo: props.repoPath })
            : undefined
        }
      >
        <div
          id="sse-disconnect-overlay"
          class="sse-disconnect-overlay"
          aria-hidden="true"
          role="alertdialog"
          aria-label="Disconnected from local server"
        >
          <div class="sse-disconnect-card">
            <svg
              class="sse-disconnect-icon"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m19 5 3-3" />
              <path d="m2 22 3-3" />
              <path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z" />
              <path d="M7.5 13.5 10 11" />
              <path d="M10.5 16.5 13 14" />
              <path d="m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z" />
            </svg>
            <p>Disconnected from the local server.</p>
            <button
              type="button"
              class="sse-disconnect-refresh"
              onclick="location.reload()"
            >
              Refresh
            </button>
          </div>
        </div>
        {props.children}
        <script>{raw(KEY_SCRIPT)}</script>
        <script>{raw(REPO_SYNC_SCRIPT)}</script>
        <script>{raw(REPO_BAR_SCRIPT)}</script>
        <script>{raw(SSE_SCRIPT)}</script>
        <script>{raw(WT_POLL_SCRIPT)}</script>
        <script>{raw(WORKSPACE_POLL_SCRIPT)}</script>
        <script>{raw(WORKSPACE_REORDER_SCRIPT)}</script>
        <script>{raw(RESIZER_SCRIPT)}</script>
      </body>
    </html>
  )
}
