// split-view.js
//
// Side by side: a second PDF beside the one on screen, each in a viewer of
// its own. The viewer's ⫴ Side by side button (viewer.js) asks its host for
// one; the host is whatever page holds the viewer in a frame:
//
//   • the text reader's 📑 PDF mode (text-reader.js), whose frames are the
//     case folder's PDFs — the second PDF can be any of them, or any file;
//   • the app's tab (pwa/app-web.js), a split per tab — another open tab's
//     PDF, or any file;
//   • split.html, for the extension, whose viewer is a page of its own with
//     no host: the button moves it there (split.js), at the same address.
//
// WHY A SECOND VIEWER, NOT A SECOND DOCUMENT IN ONE. The viewer owns its
// window: the toolbar and panels are position: fixed, the window scrolls, and
// fit width, page turns and the overlays all read the window's own size. A
// viewer narrowed to half the window has to BE half a window, so each side is
// viewer.html in a frame, with every tool, its own Save and its own unsaved
// changes, and the host lays the two frames out. Nothing in the viewer knows
// it is one of two except the button's state (__pdfViewerSplitShown).
//
// THE LAYOUT. The host names a `scope`: the element whose frames are the
// left side (PDF mode's stage, whose every frame is a PDF of the folder; the
// app's tab frame itself; split.html's one frame). It wears pdf-split-on and
// --pdf-split-at, and the CSS below narrows its frames to the left of the
// divider. The second frame and the divider are added to `stage`, the
// positioned box the frames fill. The divider drags (double-click: halves),
// and where it was left is kept for next time.
//
// SCROLL TOGETHER. Off by default; the link button on the divider turns it on
// for both directions. A scroll of one side moves the other by as much, in
// pages rather than pixels: by the ratio of the two pages at mid-screen, so
// two documents at different zooms keep page for page. A scroll this moved is
// recognized when it comes back (`expect`) and not passed on again. PDF mode
// changing the PDF on the left is a new starting point, not a scroll.
//
// COMPARE. The divider's ± button reads both PDFs' text and marks what
// differs: on the left what the right-hand PDF lacks (red), on the right what
// it adds (green). A bar at the foot of the wider half steps through the changes,
// bringing each on screen on both sides, and lists them. The comparing is
// text-diff.js (words, not lines, so text that only moved to another line or
// page is no change); each viewer hands over its text and paints its own
// marks (compare-marks.js, __pdfViewerCompare). It compares TEXT: a picture,
// a signature or formatting that changed is not seen, and a scan is compared
// as it was recognized.
//
// THE SAME PDF TWICE. The card's first choice is the PDF on screen again, to
// read two parts of it at once. Whenever the two sides show one file, however
// that came about, they are linked (twin-view.js): one set of comments and
// edits, one Undo, one Save.
//
// CHOOSING. The button opens the side at once with a card in it: this PDF
// again, the host's `choices` (PDF mode: the folder's PDFs; the app: its other tabs) and Open a
// PDF…, which asks for a file. The card comes back from the divider's folder
// button to put another PDF there.

import { icon } from "./icons.js";
import { compareDocuments } from "./text-diff.js";

const VIEWER_SRC = new URL("viewer.html", import.meta.url).href;
const AT_KEY = "pdfSplitAt";
const FURNITURE_KEY = "pdfSplitCompareAll";   // "1": line numbers, headers and footers compared too
const AT_MIN = 0.2, AT_MAX = 0.8;
// The divider's width, px: wide enough to hold its buttons whole (26px each),
// so none stands over the left PDF's scroll bar or the right PDF's page.
const GAP = 30;
const COMPARE_TITLE = "Compare — mark what the PDF on the right removes, adds or changes in the text";

const CSS = `
.pdf-split-on > iframe:not(.pdf-split-second), iframe.pdf-split-on {
  right: auto !important; width: calc(var(--pdf-split-at, 50%) - ${GAP / 2}px) !important;
}
.pdf-split-second, .pdf-split-pick {
  position: absolute !important; top: 0 !important; bottom: 0 !important; right: 0 !important;
  left: calc(var(--pdf-split-at, 50%) + ${GAP / 2}px) !important;
  /* A frame, like any replaced box, does not stretch between left and right:
     its width and height are given. */
  width: calc(100% - var(--pdf-split-at, 50%) - ${GAP / 2}px) !important; height: 100% !important;
  border: 0; margin: 0; box-sizing: border-box;
}
.pdf-split-second { display: block !important; z-index: 1; visibility: visible; pointer-events: auto; }
.pdf-split-pick { z-index: 3; display: flex; align-items: flex-start; justify-content: center; overflow: auto;
  padding: 72px 20px 20px; background: #16181c; color: #e6e8eb; font: 13px/1.4 "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif; }
.pdf-split-pick[hidden] { display: none !important; }
.pdf-split-card { width: min(440px, 100%); background: #1f2329; border: 1px solid #343a43; border-radius: 12px;
  padding: 18px; box-shadow: 0 10px 30px rgba(0,0,0,.35); }
.pdf-split-card h2 { margin: 0 0 4px; font-size: 15px; font-weight: 600; }
.pdf-split-card p { margin: 0 0 14px; color: #a7adb6; }
.pdf-split-card h3 { margin: 12px 0 6px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #a7adb6; }
.pdf-split-list { display: flex; flex-direction: column; gap: 2px; max-height: 46vh; overflow: auto; margin-bottom: 14px; }
.pdf-split-list button, .pdf-split-again { display: flex; align-items: center; gap: 8px; text-align: left; padding: 7px 9px; border: 0; border-radius: 7px;
  background: transparent; color: inherit; font: inherit; cursor: pointer; }
.pdf-split-again { width: 100%; box-shadow: inset 0 0 0 1px #3a414b; margin-bottom: 14px; }
.pdf-split-list button:hover, .pdf-split-list button:focus-visible, .pdf-split-again:hover, .pdf-split-again:focus-visible { background: rgba(255,255,255,.08); outline: none; }
.pdf-split-list button span, .pdf-split-again span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pdf-split-list button small, .pdf-split-again small { margin-left: auto; color: #a7adb6; flex: none; }
.pdf-split-actions { display: flex; gap: 8px; justify-content: flex-end; }
.pdf-split-actions .pdf-split-end { margin-right: auto; }
.pdf-split-actions button { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 8px;
  border: 1px solid #3a414b; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.pdf-split-actions button.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.pdf-split-bar { position: absolute; top: 0; bottom: 0; z-index: 4; width: ${GAP}px;
  left: calc(var(--pdf-split-at, 50%) - ${GAP / 2}px); cursor: col-resize; touch-action: none; background: #2a2e35; }
.pdf-split-bar:hover, .pdf-split-dragging .pdf-split-bar { box-shadow: inset 2px 0 #2563eb, inset -2px 0 #2563eb; }
.pdf-split-tools { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column;
  gap: 2px; cursor: default; }
.pdf-split-tools button { width: 26px; height: 26px; padding: 0; border: 0; border-radius: 50%; display: grid; place-items: center;
  background: transparent; color: #e6e8eb; cursor: pointer; }
.pdf-split-tools button:hover:not(:disabled) { background: rgba(255,255,255,.12); }
.pdf-split-tools button:disabled { opacity: .4; cursor: default; }
.pdf-split-tools button[aria-pressed="true"] { background: #2563eb; color: #fff; }
/* Over the foot of the wider half (applyAt), clear of both scroll bars. */
.pdf-split-compare { --half: calc(100% - var(--pdf-split-at, 50%) - ${GAP / 2}px);
  position: absolute; z-index: 5; left: calc(100% - var(--half) / 2); bottom: 20px; transform: translateX(-50%); width: min(780px, calc(var(--half) - 48px));
  display: flex; flex-direction: column; gap: 6px; color: #e6e8eb; font: 13px/1.4 "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif; pointer-events: none; }
.pdf-split-compare.pdf-split-cmp-left { --half: calc(var(--pdf-split-at, 50%) - ${GAP / 2}px); left: calc(var(--half) / 2); }
.pdf-split-compare > * { pointer-events: auto; }
.pdf-split-cmp-bar, .pdf-split-cmp-panel { background: #1f2329; border: 1px solid #3a414b; border-radius: 10px; box-shadow: 0 6px 22px rgba(0,0,0,.4); }
.pdf-split-cmp-bar { display: flex; align-items: center; gap: 6px; padding: 5px 6px; min-height: 32px; }
.pdf-split-cmp-bar button { flex: none; height: 28px; min-width: 28px; padding: 0 6px; border: 0; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  background: transparent; color: inherit; font: inherit; cursor: pointer; }
.pdf-split-cmp-bar button:hover:not(:disabled) { background: rgba(255,255,255,.1); }
.pdf-split-cmp-bar button:disabled { opacity: .4; cursor: default; }
.pdf-split-cmp-bar button[aria-pressed="true"] { background: rgba(255,255,255,.14); }
.pdf-split-cmp-count { flex: none; min-width: 64px; text-align: center; font-variant-numeric: tabular-nums; color: #a7adb6; }
.pdf-split-cmp-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 4px; }
.pdf-split-cmp-panel { display: flex; flex-direction: column; max-height: min(46vh, 420px); overflow: hidden; }
.pdf-split-cmp-panel[hidden] { display: none; }
.pdf-split-cmp-head { display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-bottom: 1px solid #343a43; color: #a7adb6; }
.pdf-split-cmp-head span { flex: 1; min-width: 0; }
.pdf-split-cmp-head label { flex: none; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.pdf-split-cmp-rows { overflow: auto; padding: 4px; }
.pdf-split-cmp-rows button { display: flex; gap: 10px; width: 100%; text-align: left; padding: 6px 8px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.pdf-split-cmp-rows button:hover { background: rgba(255,255,255,.07); }
.pdf-split-cmp-rows button[aria-current="true"] { background: rgba(37,99,235,.28); }
.pdf-split-cmp-rows small { flex: none; width: 92px; color: #a7adb6; font-size: 12px; }
.pdf-split-cmp-rows span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pdf-split-cmp-rows i { font-style: normal; color: #8b929c; }
.pdf-split-compare del { text-decoration: line-through; background: rgba(239,68,68,.28); color: inherit; border-radius: 3px; padding: 0 2px; }
.pdf-split-compare ins { text-decoration: none; background: rgba(34,197,94,.28); color: inherit; border-radius: 3px; padding: 0 2px; }
.pdf-split-away { visibility: hidden !important; pointer-events: none !important; }
.pdf-split-dragging iframe { pointer-events: none !important; }
:root[data-theme="light"] .pdf-split-pick { background: #eef0f3; color: #1b1f24; }
:root[data-theme="light"] .pdf-split-card { background: #fff; border-color: #d5d9e0; box-shadow: 0 10px 30px rgba(16,24,40,.14); }
:root[data-theme="light"] .pdf-split-card p, :root[data-theme="light"] .pdf-split-card h3,
:root[data-theme="light"] .pdf-split-list button small, :root[data-theme="light"] .pdf-split-again small { color: #5b6470; }
:root[data-theme="light"] .pdf-split-again { box-shadow: inset 0 0 0 1px #d5d9e0; }
:root[data-theme="light"] .pdf-split-list button:hover, :root[data-theme="light"] .pdf-split-list button:focus-visible,
:root[data-theme="light"] .pdf-split-again:hover, :root[data-theme="light"] .pdf-split-again:focus-visible { background: rgba(16,24,40,.06); }
:root[data-theme="light"] .pdf-split-actions button { border-color: #d5d9e0; }
:root[data-theme="light"] .pdf-split-actions button.primary { border-color: #2563eb; }
:root[data-theme="light"] .pdf-split-bar { background: #d5d9e0; }
:root[data-theme="light"] .pdf-split-tools button { color: #1b1f24; }
:root[data-theme="light"] .pdf-split-tools button:hover { background: rgba(16,24,40,.08); }
:root[data-theme="light"] .pdf-split-tools button[aria-pressed="true"] { background: #2563eb; color: #fff; }
:root[data-theme="light"] .pdf-split-compare { color: #1b1f24; }
:root[data-theme="light"] .pdf-split-cmp-bar, :root[data-theme="light"] .pdf-split-cmp-panel { background: #fff; border-color: #d5d9e0; box-shadow: 0 6px 22px rgba(16,24,40,.16); }
:root[data-theme="light"] .pdf-split-cmp-bar button:hover:not(:disabled), :root[data-theme="light"] .pdf-split-cmp-rows button:hover { background: rgba(16,24,40,.07); }
:root[data-theme="light"] .pdf-split-cmp-bar button[aria-pressed="true"] { background: rgba(16,24,40,.1); }
:root[data-theme="light"] .pdf-split-cmp-count, :root[data-theme="light"] .pdf-split-cmp-head, :root[data-theme="light"] .pdf-split-cmp-rows small { color: #5b6470; }
:root[data-theme="light"] .pdf-split-cmp-rows i { color: #6b7480; }
:root[data-theme="light"] .pdf-split-cmp-head { border-color: #e2e5ea; }
:root[data-theme="light"] .pdf-split-cmp-rows button[aria-current="true"] { background: rgba(37,99,235,.14); }
`;

function addStyle(doc) {
  if (doc.getElementById("pdf-split-style")) return;
  const s = doc.createElement("style");
  s.id = "pdf-split-style";
  s.textContent = CSS;
  doc.head.appendChild(s);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const label = (name) => String(name || "PDF").replace(/\.pdf$/i, "");
const clampAt = (v) => Math.min(AT_MAX, Math.max(AT_MIN, Number.isFinite(v) ? v : 0.5));
function savedAt() {
  try { return clampAt(parseFloat(localStorage.getItem(AT_KEY))); } catch { return 0.5; }
}

/**
 * A side-by-side split for one host.
 *   stage    the positioned box the viewer frames fill; the second frame, the
 *            divider and the card are added to it
 *   scope    the element whose frames are the left side (default: stage)
 *   primary  () → the Window of the viewer on the left
 *   choices  () → [{ name, file?, handle?, note? }] offered on the card
 *   choicesLabel  the card's heading over them
 *   wire     (w) → the host's own hooks on the second viewer's window
 *   onLoad   (src, file) → told what the second viewer has just opened
 *   onChange (open) → told when the side opens or closes
 *   exchange ({ frame, win, src }, { frame, win }) → Swap sides: the host takes the
 *            second viewer (the first argument) as its own and says what the
 *            one it had (the other) shows, { name, file?, handle? }, which is
 *            the second from then on; null to leave the two as they are
 */
export function createSplit({ stage, scope = stage, primary, choices = () => [], choicesLabel = "Open", wire = null, onLoad = null, onChange = null, exchange = null }) {
  const doc = stage.ownerDocument;
  const win = doc.defaultView;
  addStyle(doc);

  let open = false;
  let visible = true;
  let at = savedAt();
  let linked = false;
  let frame = null;      // the second viewer
  let ready = null;      // …its load
  let shown = null;      // what it shows: { name, file?, handle? }
  let bar = null, pick = null, linkBtn = null, swapBtn = null;
  let cmpBtn = null;     // the divider's Compare button
  let cmpEl = null;      // …its bar at the foot of the split, and the list over it
  let cmp = null;        // the comparison shown: { left, right, changes, stats, at }
  let cmpRun = 0;        // a comparison asked for after this one supersedes it
  let listOpen = false;
  const attached = new Set();            // viewer windows told of the state
  const last = new WeakMap();            // window → its last scrollY
  const expect = new WeakMap();          // window → the scrollY this moved it to
  let lastLeft = null;
  let busy = 0;          // a PDF being read into the second viewer, or the two trading places

  function applyAt() {
    const v = `${(at * 100).toFixed(3)}%`;
    for (const el of [scope, frame, bar, pick, cmpEl]) if (el) el.style.setProperty("--pdf-split-at", v);
    if (cmpEl) cmpEl.classList.toggle("pdf-split-cmp-left", at > 0.5);
  }
  // The divider's ⇄: the two PDFs trade sides, and with the side goes what the
  // side has (the owner, 2026-12-31: "it should be a complete flip, with the
  // controls for the original pdf now controlling the pdf on the left side").
  // The second viewer becomes the host's own (`exchange`: its PDF mode's name,
  // ‹ ›, list and Find, its tab) and the host's becomes the second. The frames
  // are not reloaded or moved in the page, so each PDF keeps its page, zoom,
  // sideways place, tools and unsaved changes, and its width (the divider
  // moves to the mirror place). A comparison is made again, so red is still on
  // the left and green on the right.
  const swappable = () => {
    try { return !!(open && exchange && frame && shown && !busy && left() && left().__pdfViewerPageCount() && secondWin().__pdfViewerPageCount()); } catch { return false; }
  };
  async function swap() {
    if (!swappable()) return false;
    const now = { frame, win: secondWin(), src: shown };
    const was = { win: left(), frame: left().frameElement };
    busy++;
    let src = null;
    try { src = await exchange(now, was); } catch (e) { console.warn("[pdf-viewer] side by side:", e); } finally { busy--; }
    if (!src) return false;
    hideCard();
    now.frame.classList.remove("pdf-split-second");
    was.frame.classList.add("pdf-split-second");
    if (scope === was.frame) { scope.classList.remove("pdf-split-on"); scope = now.frame; }
    frame = was.frame;
    ready = Promise.resolve(was.win);
    shown = src;
    at = clampAt(1 - at);
    applyAt();
    applyShown();
    setLinked(linked);
    notify();
    if (cmpEl) compare();
    try { now.frame.focus(); now.win.focus(); } catch { /* ok */ }
    return true;
  }
  function applyShown() {
    const on = open && visible;
    scope.classList.toggle("pdf-split-on", on);
    for (const el of [frame, bar, pick, cmpEl]) if (el) el.classList.toggle("pdf-split-away", !on);
  }
  function notify() {
    for (const w of [...attached]) {
      if (w.closed) { attached.delete(w); continue; }
      try { w.__pdfViewerSplitShown && w.__pdfViewerSplitShown(open); } catch { attached.delete(w); }
    }
    if (onChange) { try { onChange(open); } catch { /* the host's */ } }
  }
  function secondWin() {
    try { return frame ? frame.contentWindow : null; } catch { return null; }
  }

  // ── the divider ──
  function makeBar() {
    bar = doc.createElement("div");
    bar.className = "pdf-split-bar";
    bar.title = "Drag to make one side wider; double-click to halve";
    const tools = doc.createElement("div");
    tools.className = "pdf-split-tools";
    const btn = (name, title, fn) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.title = title;
      b.setAttribute("aria-label", title);
      b.innerHTML = icon(name, { size: 15 });
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(b); });
      tools.appendChild(b);
      return b;
    };
    linkBtn = btn("link", "Scroll together — scrolling one side scrolls the other, page for page", () => setLinked(!linked));
    linkBtn.setAttribute("aria-pressed", String(linked));
    cmpBtn = btn("compare", COMPARE_TITLE, () => (cmpEl ? endCompare() : compare()));
    cmpBtn.setAttribute("aria-pressed", "false");
    swapBtn = btn("swap", "Swap sides — put the PDF on the left on the right, and the right on the left", () => swap());
    swapBtn.disabled = true;   // until there are two
    btn("folder", "Show another PDF on the right", () => showCard());
    btn("x", "Close side by side", () => close());
    tools.addEventListener("pointerdown", (e) => e.stopPropagation());
    tools.addEventListener("dblclick", (e) => e.stopPropagation());
    bar.appendChild(tools);
    bar.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      stage.classList.add("pdf-split-dragging");
      const r = stage.getBoundingClientRect();
      const move = (ev) => { at = clampAt((ev.clientX - r.left) / (r.width || 1)); applyAt(); };
      const done = () => {
        stage.classList.remove("pdf-split-dragging");
        bar.removeEventListener("pointermove", move);
        bar.removeEventListener("pointerup", done);
        bar.removeEventListener("pointercancel", done);
        try { localStorage.setItem(AT_KEY, String(at)); } catch { /* not kept */ }
      };
      bar.addEventListener("pointermove", move);
      bar.addEventListener("pointerup", done);
      bar.addEventListener("pointercancel", done);
    });
    bar.addEventListener("dblclick", () => {
      at = 0.5;
      applyAt();
      try { localStorage.setItem(AT_KEY, "0.5"); } catch { /* not kept */ }
    });
    stage.appendChild(bar);
  }

  // ── the card: what to show on the right ──
  function showCard() {
    if (!pick) {
      pick = doc.createElement("div");
      pick.className = "pdf-split-pick";
      pick.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelCard(); }
      });
      stage.appendChild(pick);
    }
    pick.innerHTML = "";
    const card = doc.createElement("div");
    card.className = "pdf-split-card";
    const h = doc.createElement("h2");
    h.textContent = "Side by side";
    const p = doc.createElement("p");
    let leftName = "";
    try { leftName = (primary() && primary().document.title || "").replace(/\s*[—-]\s*PDF Viewer\s*$/, "").trim(); } catch { leftName = ""; }
    p.textContent = leftName && leftName !== "PDF Viewer" ? `Choose the PDF to show beside “${leftName}”.` : "Choose the PDF to show on this side.";
    if (frame && shown) p.textContent += ` It takes the place of “${label(shown.name)}”.`;
    card.append(h, p);
    // The PDF on the host's side again, for two parts of it at once.
    let again = null;
    if (copyable()) {
      again = doc.createElement("button");
      again.type = "button";
      again.className = "pdf-split-again";
      again.innerHTML = `${icon("copy", { size: 15 })}<span>This PDF again</span><small></small>`;
      again.querySelector("small").textContent = twinned() ? "on the right now" : "two parts of it at once";
      again.title = "Open a second copy of this PDF beside it. Comments and edits made on either side show on both, and one Save saves them.";
      again.addEventListener("click", () => loadCopy());
      card.append(again);
    }
    let list = [];
    try { list = choices() || []; } catch { list = []; }
    if (list.length) {
      const h3 = doc.createElement("h3");
      h3.textContent = choicesLabel;
      const ul = doc.createElement("div");
      ul.className = "pdf-split-list";
      for (const c of list) {
        const b = doc.createElement("button");
        b.type = "button";
        b.innerHTML = icon("file-text", { size: 15 });
        const s = doc.createElement("span");
        s.textContent = label(c.name);
        b.appendChild(s);
        const now = frame && shown && shown.name === c.name;
        const note = now ? "on the right now" : c.note;
        if (note) { const sm = doc.createElement("small"); sm.textContent = note; b.appendChild(sm); }
        b.title = c.name;
        b.addEventListener("click", () => load(c));
        ul.appendChild(b);
      }
      card.append(h3, ul);
    }
    const actions = doc.createElement("div");
    actions.className = "pdf-split-actions";
    const cancel = doc.createElement("button");
    cancel.type = "button";
    cancel.textContent = frame ? "Cancel" : "Close";
    cancel.addEventListener("click", cancelCard);
    let end = null;
    if (frame) {
      end = doc.createElement("button");
      end.type = "button";
      end.className = "pdf-split-end";
      end.textContent = "Close side by side";
      end.addEventListener("click", () => close());
    }
    const other = doc.createElement("button");
    other.type = "button";
    other.className = "primary";
    other.innerHTML = `${icon("folder", { size: 15 })}<span>Open a PDF…</span>`;
    other.addEventListener("click", async () => {
      const src = await pickFile();
      if (src) load(src);
    });
    if (end) actions.append(end);
    actions.append(cancel, other);
    card.appendChild(actions);
    pick.appendChild(card);
    pick.hidden = false;
    applyAt();
    applyShown();
    const first = card.querySelector(".pdf-split-list button") || again || other;
    try { first.focus(); } catch { /* ok */ }
  }
  function hideCard() { if (pick) pick.hidden = true; }
  function cancelCard() {
    if (frame) { hideCard(); try { frame.focus(); } catch { /* ok */ } }
    else close();
  }

  // A file from the user: a handle where the browser gives one, so the
  // viewer's Save writes it in place; a plain File where it does not.
  function pickFile() {
    if (win.showOpenFilePicker) {
      return win.showOpenFilePicker({ types: [{ description: "PDF document", accept: { "application/pdf": [".pdf"] } }] })
        .then(([h]) => (h ? { name: h.name, handle: h } : null))
        .catch((e) => (e && e.name === "AbortError" ? null : inputFile()));
    }
    return inputFile();
  }
  function inputFile() {
    return new Promise((resolve) => {
      const input = doc.createElement("input");
      input.type = "file";
      input.accept = "application/pdf,.pdf";
      input.addEventListener("change", () => { const f = input.files && input.files[0]; resolve(f ? { name: f.name, file: f } : null); });
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  }

  // ── the second viewer ──
  function makeFrame() {
    frame = doc.createElement("iframe");
    frame.className = "pdf-split-second";
    frame.title = "Side by side";
    frame.src = VIEWER_SRC;
    stage.appendChild(frame);
    const f = frame;
    ready = (async () => {
      await new Promise((res) => f.addEventListener("load", res, { once: true }));
      const w = f.contentWindow;
      for (let t = 0; typeof w.__pdfViewerLoadLocal !== "function"; t++) {
        if (t > 400) throw new Error("the viewer did not start");
        await sleep(50);
      }
      attach(w);
      if (wire) { try { wire(w); } catch { /* the host's */ } }
      return w;
    })();
    applyAt();
    applyShown();
  }

  // ── the same PDF on both sides ──
  let copying = false;   // loadCopy links the two itself
  const left = () => { try { return primary() || null; } catch { return null; } };
  function copyable() {
    try { const w = left(); return !!(w && w.__pdfViewerCopy && w.__pdfViewerPageCount()); } catch { return false; }
  }
  /** The second viewer is a copy of another one still open, which has everything it has. */
  function twinned() {
    try { const w = secondWin(); return !!(w && w.__pdfTwin && w.__pdfTwin.on()); } catch { return false; }
  }
  /** The host's PDF opened again on this side, at the page it is on. */
  async function loadCopy() {
    const w = left();
    let src = null;
    try { src = w.__pdfViewerCopy(); } catch { src = null; }
    if (!src) return false;
    if (twinned() && secondWin().__pdfTwin.window() === w) { cancelCard(); return true; }
    copying = true;
    try { if (!(await load(src))) return false; } finally { copying = false; }
    // The two may not be known for one file by their handles (a PDF opened
    // from a link has none), so they are linked here.
    try {
      const r = secondWin();
      await w.__pdfTwin.link(r);
      r.__pdfViewerGoToPage(src.page || 1);
    } catch (e) { console.warn("[pdf-viewer] side by side:", e); }
    return true;
  }
  /** Both sides showing one file are one document, whichever was opened how (`w` opened it last). */
  async function relink(w) {
    const l = left(), r = secondWin();
    if (copying || !open || !shown || !l || !r || (w !== l && w !== r)) return;
    try {
      const a = l.__pdfViewerSource().handle, b = r.__pdfViewerSource().handle;
      if (!a || !b || a.name !== b.name || !(await a.isSameEntry(b))) return;
      if (left() === l && secondWin() === r) await l.__pdfTwin.link(r, { newest: w });
    } catch { /* gone, or not a file on disk */ }
  }

  async function load(src) {
    if (frame && hasUnsaved() && !win.confirm(`“${label(shown && shown.name)}” has changes that are not saved. Show another PDF in its place anyway?`)) return false;
    if (!frame) makeFrame();
    hideCard();
    // PDF+'s window puts a Lexis pane away for it (desktop/lexis-shell.js).
    try { win.top.dispatchEvent(new win.top.CustomEvent("pdf-side-by-side")); } catch { /* another site's page around it */ }
    endCompare();
    let w;
    busy++;
    try {
      w = await ready;
      const file = src.file || (src.handle && (await src.handle.getFile()));
      if (!file) throw new Error(`could not read ${src.name}`);
      try { w.__pdfViewerUnregister && w.__pdfViewerUnregister(); } catch { /* ok */ }
      shown = { name: src.name || file.name, file: src.handle ? null : file, handle: src.handle || null };
      await w.__pdfViewerLoadLocal(file, src.handle || null);
      // (A copy's file is the other viewer's bytes: the host is told of the one on disk.)
      const disk = src.file && src.handle ? await src.handle.getFile().catch(() => file) : file;
      if (onLoad) { try { await onLoad(shown, disk); } catch { /* the host's */ } }
    } catch (e) {
      win.alert(`Could not open ${src.name || "the PDF"} side by side: ${e.message || e}`);
      if (!shown) close({ force: true });
      return false;
    } finally { busy--; }
    if (swapBtn) swapBtn.disabled = !exchange;
    try { frame.focus(); w.focus(); } catch { /* ok */ }
    return true;
  }

  // ── scrolling together ──
  function pageHeight(w) {
    try {
      const d = w.document;
      const at = d.elementFromPoint(w.innerWidth / 2, w.innerHeight / 2);
      const page = (at && at.closest && at.closest(".page-wrapper")) || d.querySelector(".page-wrapper");
      return page ? page.getBoundingClientRect().height : 0;
    } catch { return 0; }
  }
  function onScroll(w) {
    const y = w.scrollY;
    const prev = last.get(w);
    last.set(w, y);
    if (expect.has(w)) {
      const want = expect.get(w);
      expect.delete(w);
      if (Math.abs(want - y) < 2) return;
    }
    if (!linked || !open || !visible || prev == null) return;
    let left = null;
    try { left = primary(); } catch { left = null; }
    const right = secondWin();
    const other = w === left ? right : w === right ? left : null;
    if (!other) return;
    // PDF mode brought another PDF up on the left: where it lands is a
    // starting point, not a scroll to pass on.
    if (left !== lastLeft) { lastLeft = left; return; }
    const dy = y - prev;
    if (!dy) return;
    const hw = pageHeight(w), ho = pageHeight(other);
    const k = hw > 0 && ho > 0 ? ho / hw : 1;
    const before = other.scrollY;
    other.scrollTo({ top: before + dy * k, behavior: "instant" });
    const got = other.scrollY;
    if (Math.abs(got - before) >= 1) expect.set(other, got);
    last.set(other, got);
  }
  function setLinked(on) {
    linked = !!on;
    if (linkBtn) linkBtn.setAttribute("aria-pressed", String(linked));
    try { lastLeft = primary(); } catch { lastLeft = null; }
    for (const w of [lastLeft, secondWin()]) if (w) { try { last.set(w, w.scrollY); } catch { /* gone */ } }
  }

  // ── comparing the two ──
  const api = (w) => { try { return (w && w.__pdfViewerCompare) || null; } catch { return null; } };
  function compareAll() { try { return localStorage.getItem(FURNITURE_KEY) === "1"; } catch { return false; } }

  function makeCompareBar() {
    cmpEl = doc.createElement("div");
    cmpEl.className = "pdf-split-compare";
    cmpEl.setAttribute("role", "region");
    cmpEl.setAttribute("aria-label", "Compare");
    const panel = doc.createElement("div");
    panel.className = "pdf-split-cmp-panel";
    panel.hidden = true;
    const row = doc.createElement("div");
    row.className = "pdf-split-cmp-bar";
    const b = (name, title, fn, key) => {
      const el = doc.createElement("button");
      el.type = "button";
      el.title = title;
      el.setAttribute("aria-label", title);
      el.dataset.cmp = key;
      el.innerHTML = icon(name, { size: 16 });
      el.addEventListener("click", fn);
      return el;
    };
    const count = doc.createElement("span");
    count.className = "pdf-split-cmp-count";
    const text = doc.createElement("span");
    text.className = "pdf-split-cmp-text";
    text.setAttribute("aria-live", "polite");
    row.append(
      b("chevron-up", "Previous change", () => step(-1), "prev"),
      b("chevron-down", "Next change", () => step(1), "next"),
      count, text,
      b("list", "List every change", () => setList(!listOpen), "list"),
      b("rotate-cw", "Compare again — after an edit, or text recognized since", () => compare(), "again"),
      b("x", "Close the comparison and take its marks off", () => endCompare(), "close"),
    );
    cmpEl.append(panel, row);
    cmpEl.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      if (listOpen) setList(false); else endCompare();
    });
    stage.appendChild(cmpEl);
    applyAt();
    applyShown();
  }
  const part = (key) => (cmpEl ? cmpEl.querySelector(`[data-cmp="${key}"]`) : null);
  function say(msg, { busy = false } = {}) {
    if (!cmpEl) makeCompareBar();
    cmpEl.querySelector(".pdf-split-cmp-text").textContent = msg;
    cmpEl.querySelector(".pdf-split-cmp-count").textContent = "";
    for (const k of ["prev", "next", "list"]) part(k).disabled = true;
    part("again").disabled = busy;
    setList(false);
  }

  /** Compare the two PDFs' text and mark the differences on both. Resolves true where it ran. */
  async function compare() {
    const run = ++cmpRun;
    dropMarks();
    if (!cmpEl) makeCompareBar();
    if (cmpBtn) cmpBtn.setAttribute("aria-pressed", "true");
    let left = null;
    try { left = primary(); } catch { left = null; }
    const right = shown ? secondWin() : null;
    if (!left || !right || !api(left) || !api(right)) { say("Open a PDF on the right, then compare."); return false; }
    say("Reading both PDFs…", { busy: true });
    // Every page's text has to be in: a scan still being recognized is waited for.
    for (let t = 0; !(api(left).ready() && api(right).ready()); t++) {
      if (run !== cmpRun || !cmpEl) return false;
      if (t === 20) say("Waiting for the pages’ text (a scan is still being recognized)…", { busy: true });
      if (t > 6000) { say("The pages’ text did not come in. Compare again when the PDFs have loaded."); return false; }
      await sleep(100);
    }
    await sleep(0);
    if (run !== cmpRun || !cmpEl) return false;
    let result;
    try {
      result = compareDocuments(api(left).read(), api(right).read(), { ignoreFurniture: !compareAll() });
    } catch (e) {
      say(`Could not compare: ${e.message || e}`);
      return false;
    }
    const { changes, stats } = result;
    if (!stats.aWords || !stats.bWords) {
      say(`The PDF on the ${!stats.aWords ? "left" : "right"} has no text to compare. Recognize text on a scan first.`);
      return false;
    }
    api(left).paint("left", changes.map((c) => ({ spans: c.a.spans, at: c.a.at })));
    api(right).paint("right", changes.map((c) => ({ spans: c.b.spans, at: c.b.at })));
    cmp = { left, right, changes, stats, at: -1 };
    part("again").disabled = false;
    part("list").disabled = false;
    renderList();
    if (changes.length) go(0); else showAt();
    return true;
  }
  const clip = (t, n = 220) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);
  const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
  function summary() {
    const { changes, stats } = cmp;
    if (!changes.length) return "No differences in the text.";
    return `${plural(changes.length, "change")}: ${plural(stats.removed, "word")} removed, ${stats.added.toLocaleString()} added`;
  }
  // A change as words: what went (struck, red) and what came (green).
  function describe(into, c, { context = false } = {}) {
    const add = (tag, t) => { if (!t) return; const el = doc.createElement(tag); el.textContent = t; into.append(el, " "); };
    if (context) add("i", c.before && "…" + clip(c.before, 60));
    if (c.kind !== "added") add("del", clip(c.a.text));
    if (c.kind !== "removed") add("ins", clip(c.b.text));
    if (context) add("i", c.after && clip(c.after, 60) + "…");
  }
  function showAt() {
    const n = cmp.changes.length;
    const text = cmpEl.querySelector(".pdf-split-cmp-text");
    cmpEl.querySelector(".pdf-split-cmp-count").textContent = n ? (cmp.at >= 0 ? `${cmp.at + 1} of ${n}` : `${n}`) : "";
    text.textContent = "";
    if (cmp.at >= 0) describe(text, cmp.changes[cmp.at]); else text.textContent = summary();
    text.title = cmp.at >= 0 ? `${cmp.changes[cmp.at].a.text || "(nothing)"}  →  ${cmp.changes[cmp.at].b.text || "(nothing)"}` : "";
    part("prev").disabled = part("next").disabled = n < 1;
    const rows = cmpEl.querySelector(".pdf-split-cmp-rows");
    if (rows) {
      for (const r of rows.querySelectorAll('[aria-current="true"]')) r.removeAttribute("aria-current");
      const r = rows.children[cmp.at];
      if (r) { r.setAttribute("aria-current", "true"); if (listOpen) r.scrollIntoView({ block: "nearest" }); }
    }
  }
  // The two viewers this comparison was made of are still the two on screen
  // (PDF mode's ‹ › put another PDF on the left).
  function stillThese() {
    return !!cmp && cmp.left === left() && cmp.right === secondWin();
  }
  /** Stand on change `i`: both sides brought to it, the scroll link not set off by it. */
  function go(i) {
    if (!cmp || !cmp.changes[i]) return;
    if (!stillThese()) { dropMarks(); say("The PDF on the left changed. Compare again."); return; }
    cmp.at = i;
    for (const w of [cmp.left, cmp.right]) {
      try {
        const before = w.scrollY;
        api(w).show(i);
        const got = w.scrollY;
        if (Math.abs(got - before) >= 1) expect.set(w, got);
        last.set(w, got);
      } catch { /* gone */ }
    }
    showAt();
  }
  function step(dir) {
    if (!cmp || !cmp.changes.length) return;
    const n = cmp.changes.length;
    go(cmp.at < 0 ? (dir > 0 ? 0 : n - 1) : (cmp.at + dir + n) % n);
  }
  function renderList() {
    const panel = cmpEl.querySelector(".pdf-split-cmp-panel");
    panel.innerHTML = "";
    const head = doc.createElement("div");
    head.className = "pdf-split-cmp-head";
    const sum = doc.createElement("span");
    const skipped = cmp.stats.aSkipped + cmp.stats.bSkipped;
    sum.textContent = summary() + (cmp.changes.length ? "" : " Only text is compared: not pictures, signatures or formatting.");
    const lab = doc.createElement("label");
    lab.title = "Pleading paper's margin numbers and each page's header and footer fall beside different words when the text moves, which reads as a change on every page. Ticked, they are left out of both sides." +
      (skipped ? ` Left out now: ${skipped.toLocaleString()} pieces.` : "");
    const box = doc.createElement("input");
    box.type = "checkbox";
    box.checked = !compareAll();
    box.addEventListener("change", () => {
      try { localStorage.setItem(FURNITURE_KEY, box.checked ? "0" : "1"); } catch { /* not kept */ }
      const wasOpen = listOpen;
      compare().then(() => { if (wasOpen && cmp) setList(true); });
    });
    lab.append(box, "Ignore line numbers, headers and footers");
    head.append(sum, lab);
    const rows = doc.createElement("div");
    rows.className = "pdf-split-cmp-rows";
    const KIND = { removed: "Removed", added: "Added", changed: "Changed" };
    cmp.changes.forEach((c, i) => {
      const r = doc.createElement("button");
      r.type = "button";
      const where = doc.createElement("small");
      const pa = c.a.page, pb = c.b.page;
      where.textContent = `${KIND[c.kind]} · p. ${c.kind === "added" ? pb : pa}${c.kind === "changed" && pb && pb !== pa ? `→${pb}` : ""}`;
      const body = doc.createElement("span");
      describe(body, c, { context: true });
      r.append(where, body);
      r.addEventListener("click", () => go(i));
      rows.appendChild(r);
    });
    panel.append(head, rows);
  }
  function setList(on) {
    listOpen = !!on && !!cmp;
    if (!cmpEl) return;
    cmpEl.querySelector(".pdf-split-cmp-panel").hidden = !listOpen;
    part("list").setAttribute("aria-pressed", String(listOpen));
    if (listOpen) {
      const r = cmpEl.querySelector('.pdf-split-cmp-rows [aria-current="true"]');
      if (r) r.scrollIntoView({ block: "nearest" });
    }
  }
  function dropMarks() {
    for (const w of new Set([cmp && cmp.left, cmp && cmp.right, secondWin()])) {
      const a = api(w);
      if (a) { try { a.clear(); } catch { /* gone */ } }
    }
    try { const a = api(primary()); if (a) a.clear(); } catch { /* gone */ }
    cmp = null;
  }
  function endCompare() {
    cmpRun++;
    dropMarks();
    listOpen = false;
    if (cmpEl) cmpEl.remove();
    cmpEl = null;
    if (cmpBtn) cmpBtn.setAttribute("aria-pressed", "false");
  }

  // ── the host's side ──
  /** A viewer of this host: its ⫴ button asks here, and it is told the state. */
  function attach(w) {
    if (!w || attached.has(w)) return;
    attached.add(w);
    w.__pdfSplitHost = { toggle: () => pressed(), isOpen: () => open };
    try { w.addEventListener("scroll", () => onScroll(w), { passive: true }); } catch { /* gone */ }
    try {
      w.addEventListener("pdfviewer:loaded", () => {
        // The card came up before the PDF did (split.html): now it can offer it again.
        if (w === left() && pick && !pick.hidden && !pick.querySelector(".pdf-split-again")) showCard();
        relink(w);
      });
    } catch { /* gone */ }
    try { w.__pdfViewerSplitShown && w.__pdfViewerSplitShown(open); } catch { /* not started */ }
  }
  function openSide() {
    if (open) return;
    open = true;
    at = savedAt();
    if (!bar) makeBar();
    applyAt();
    applyShown();
    notify();
  }
  function begin() {
    if (open) return;
    openSide();
    showCard();
  }
  /**
   * `src` shown beside at `page`, with no card (a record cite followed): the
   * PDF already there is only turned to the page. False where it could not be,
   * or its unsaved changes were kept.
   */
  async function show(src, page) {
    openSide();
    const here = shown && shown.name === src.name && (!src.handle || (shown.handle && await shown.handle.isSameEntry(src.handle)));
    if (here) hideCard();
    else if (!(await load(src))) return false;
    const w = secondWin();
    try { w.__pdfViewerGoToPage(page || 1); frame.focus(); w.focus(); } catch { return false; }
    return true;
  }
  function hasUnsaved() {
    const w = secondWin();
    // One PDF open twice: the other viewer has the changes, and answers for them.
    if (twinned()) return false;
    try { return !!(w && w.__pdfViewerHasUnsaved && w.__pdfViewerHasUnsaved()); } catch { return false; }
  }
  /** Close the side; asks first if its PDF has unsaved changes (unless `force`). False where the answer was no. */
  function close({ force = false } = {}) {
    if (!open) return true;
    if (!force && hasUnsaved() && !win.confirm(`“${label(shown && shown.name)}” has changes that are not saved. Close it anyway?`)) return false;
    const w = secondWin();
    if (w) { attached.delete(w); try { w.__pdfTwin && w.__pdfTwin.unlink(); } catch { /* gone */ } try { w.__pdfViewerUnregister && w.__pdfViewerUnregister(); } catch { /* gone */ } }
    endCompare();
    for (const el of [frame, bar, pick]) if (el) el.remove();
    frame = bar = pick = linkBtn = cmpBtn = swapBtn = null;
    ready = null;
    shown = null;
    open = false;
    linked = false;
    applyShown();
    notify();
    try { const p = primary(); if (p) { p.frameElement && p.frameElement.focus(); p.focus(); } } catch { /* ok */ }
    return true;
  }
  function toggle() { if (open) close(); else begin(); }
  // A viewer's own Side by side button. Open, it switches the PDF on the
  // right rather than closing (the owner, 2026-12-16: "I should be able to
  // switch which pdf is in the side by side without having to first close
  // side by side"): it brings the card, which also closes the split, and a
  // second press puts the card away again.
  function pressed() {
    if (!open) { begin(); return; }
    if (frame && pick && !pick.hidden) { cancelCard(); return; }
    showCard();
  }

  return {
    attach,
    toggle,
    begin,
    close,
    load,
    loadCopy,
    show,
    swap,
    hasUnsaved,
    compare,
    /** The comparison on screen: { changes, stats, at }, or null. */
    compared: () => (cmp ? { changes: cmp.changes, stats: cmp.stats, at: cmp.at } : null),
    isOpen: () => open,
    /** The second viewer's window, once it has a PDF. */
    win: () => (shown ? secondWin() : null),
    /** What the second viewer shows: { name, file?, handle? }. */
    shown: () => shown,
    /** Hidden with its host (another tab, Home), kept as it is. */
    setVisible(on) { visible = !!on; applyShown(); },
  };
}

// ── the extension's page of its own ─────────────────────────────────────────
//
// A viewer with no host moves to split.html. One opened from a link goes by
// its address; one opened from a file dropped on it has none, so the File
// (and its handle, if it had one) is put in IndexedDB, which holds both,
// for split.html to take.
const STASH_DB = "pdfSplitStash";
function stashDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(STASH_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("s");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function stashFile(item) {
  const db = await stashDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction("s", "readwrite");
    tx.objectStore("s").put(item, "left");
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
  db.close();
}
export async function takeStash() {
  const db = await stashDb();
  const item = await new Promise((resolve, reject) => {
    const tx = db.transaction("s", "readwrite");
    const st = tx.objectStore("s");
    const g = st.get("left");
    g.onsuccess = () => { st.delete("left"); };
    tx.oncomplete = () => resolve(g.result || null);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
  db.close();
  return item;
}
