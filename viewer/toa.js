// toa.js
//
// Shared "Table of Authorities" panel. Used by the PDF viewer (static import)
// and the claude.ai content script (dynamic import). Self-contained: it injects
// its own CSS and persists the minimized state + custom size to
// chrome.storage.local, so both contexts get an identical panel.
//
//   const panel = createToaPanel({ providerLabel });
//   panel.render(authorities, provider);   // authorities: [{ key, kind, url, label?, pins?, veiled? }]
//   panel.setEnabled(bool);                // honor the user's options toggle
//
// authorities should already be deduplicated; the panel groups them into
// Cases / Statutes / Regulations / Administrative Guidance / Rules and
// renders each as a plain blue
// hyperlink, written in California Style Manual form (cite-list.js). The foot
// of the panel copies or saves the whole list for a Lexis check: one authority
// a line, a case with the pages the document cites it to.

import { labelOf, listOrder, listText, listCount, LIST_GROUPS } from "./cite-list.js";

const STYLE_ID = "__toa_style";
const PANEL_ID = "__cl_toa";
const GROUPS = LIST_GROUPS;

const CSS = `
#${PANEL_ID} {
  position: fixed;
  top: 80px;
  right: 12px;
  width: 420px;
  min-width: 220px;
  height: 460px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 24px);
  display: flex;
  flex-direction: column;
  background: #ffffff;
  color: #1f2328;
  border: 1px solid #d7dbe0;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 13px;
  z-index: 2147483600;
  overflow: hidden;
  container-type: inline-size;
}
/* Minimized shrinks to just the header bar — only wide enough for the title,
   count, and the +/- button (overrides any custom drag size). container-type
   must be cleared or inline-size containment would stop the panel from sizing
   to its content. */
#${PANEL_ID}.cl-toa-minimized {
  width: auto !important;
  min-width: 0 !important;
  height: auto !important;
  container-type: normal !important;
}
/* Minimized: natural left-to-right row (title, count, toggle) sized to content
   — not the centered grid used when expanded. */
#${PANEL_ID}.cl-toa-minimized .cl-toa-header { display: flex; }
#${PANEL_ID}.cl-toa-minimized .cl-toa-title { text-align: left; }
@media (prefers-color-scheme: dark) {
  #${PANEL_ID} {
    background: #1f2024;
    color: #e6e6e6;
    border-color: #3a3c42;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  }
}
/* Expanded: title centered across the full width, with the count + toggle
   overlaid at the right edge. (The title spans both grid columns and is
   center-aligned; the actions sit in the right column on top of it — the title
   text is short enough that they never visually collide.) */
#${PANEL_ID} .cl-toa-header {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  cursor: move;
  user-select: none;
  touch-action: none;
  border-bottom: 1px solid #e6e8eb;
}
@media (prefers-color-scheme: dark) {
  #${PANEL_ID} .cl-toa-header { border-bottom-color: #34363c; }
}
#${PANEL_ID} .cl-toa-title {
  grid-column: 1 / -1;
  text-align: center;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none; /* clicks fall through to the header (minimize toggle) */
}
#${PANEL_ID} .cl-toa-actions {
  grid-column: 2;
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 8px;
}
#${PANEL_ID} .cl-toa-count {
  min-width: 20px;
  padding: 0 6px;
  height: 18px;
  line-height: 18px;
  text-align: center;
  font-size: 11px;
  border-radius: 9px;
  background: #1a73e8;
  color: #fff;
}
#${PANEL_ID}[data-provider="lexis"] .cl-toa-count { background: #c8102e; }
#${PANEL_ID} .cl-toa-toggle {
  all: unset;
  cursor: pointer;
  width: 20px;
  height: 20px;
  line-height: 18px;
  text-align: center;
  border-radius: 4px;
  font-size: 16px;
  color: inherit;
}
#${PANEL_ID} .cl-toa-toggle:hover { background: rgba(127, 127, 127, 0.18); }
/* "Open 12 cases" — sits with the count and the minimize toggle. Hidden when
   the panel is minimized (the header is then only wide enough for the title)
   and whenever the table holds no cases. */
#${PANEL_ID} .cl-toa-open-all {
  all: unset;
  cursor: pointer;
  padding: 1px 8px;
  border: 1px solid #d7dbe0;
  border-radius: 10px;
  font-size: 11px;
  line-height: 16px;
  color: inherit;
  white-space: nowrap;
}
#${PANEL_ID} .cl-toa-open-all:hover { background: rgba(127, 127, 127, 0.18); }
#${PANEL_ID}.cl-toa-minimized .cl-toa-open-all { display: none; }
@media (prefers-color-scheme: dark) {
  #${PANEL_ID} .cl-toa-open-all { border-color: #3a3c42; }
}
#${PANEL_ID} .cl-toa-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 6px 12px 12px;
  overflow-y: auto;
  font-size: clamp(13px, 3.5cqi, 18px);
}
#${PANEL_ID}.cl-toa-minimized .cl-toa-body { display: none; }
/* The foot: the list for a Lexis check, copied or saved. Left of the resize
   grip, which keeps the bottom-left corner. */
#${PANEL_ID} .cl-toa-foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 6px 10px 6px 22px;
  border-top: 1px solid #e6e8eb;
  font-size: 12px;
}
#${PANEL_ID} .cl-toa-foot-note {
  margin-right: auto;
  opacity: 0.65;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#${PANEL_ID} .cl-toa-foot button {
  all: unset;
  cursor: pointer;
  padding: 2px 10px;
  border: 1px solid #d7dbe0;
  border-radius: 10px;
  line-height: 18px;
  white-space: nowrap;
}
#${PANEL_ID} .cl-toa-foot button:hover { background: rgba(127, 127, 127, 0.18); }
#${PANEL_ID} .cl-toa-foot button:focus-visible { outline: 2px solid #1a73e8; outline-offset: 1px; }
#${PANEL_ID}.cl-toa-minimized .cl-toa-foot { display: none; }
@media (prefers-color-scheme: dark) {
  #${PANEL_ID} .cl-toa-foot { border-top-color: #34363c; }
  #${PANEL_ID} .cl-toa-foot button { border-color: #3a3c42; }
}
#${PANEL_ID}.cl-toa-minimized .cl-toa-header { border-bottom: none; }
#${PANEL_ID}.cl-toa-minimized .cl-toa-resize { display: none; }
#${PANEL_ID} .cl-toa-resize {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 16px;
  height: 16px;
  cursor: nesw-resize;
  touch-action: none;
  background: linear-gradient(45deg, transparent 0 4px, currentColor 4px 5px, transparent 5px 8px, currentColor 8px 9px, transparent 9px);
  opacity: 0.35;
}
#${PANEL_ID} .cl-toa-resize:hover { opacity: 0.7; }
#${PANEL_ID} .cl-toa-group {
  margin: 1.2em 0 0.4em;
  font-size: 0.82em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.6;
}
#${PANEL_ID} .cl-toa-group:first-child { margin-top: 2px; }
#${PANEL_ID} .cl-toa-link {
  display: block;
  margin: 0 0 1.35em;
  color: #1a0dab;
  text-decoration: underline;
  line-height: 1.35;
  word-break: break-word;
}
#${PANEL_ID} .cl-toa-link:last-child { margin-bottom: 0; }
#${PANEL_ID} .cl-toa-link:visited { color: #6c2bd9; }
#${PANEL_ID} .cl-toa-link:hover { color: #0b53c0; }
@media (prefers-color-scheme: dark) {
  #${PANEL_ID} .cl-toa-link { color: #8ab4f8; }
  #${PANEL_ID} .cl-toa-link:visited { color: #c58af9; }
  #${PANEL_ID} .cl-toa-link:hover { color: #aecbfa; }
}
`;

// Clamp a panel position (offsets from the window's top-right corner) so the
// panel stays on screen: fully visible horizontally, and with at least its
// header bar visible vertically. Pure and exported for testing.
const HEADER_H = 32;

export function clampPanelPosition({ right, top, width, winW, winH }) {
  const out = { right: null, top: null };
  if (right != null) {
    out.right = Math.max(0, Math.min(right, Math.max(0, winW - (width || 0))));
  }
  if (top != null) {
    out.top = Math.max(0, Math.min(top, Math.max(0, winH - HEADER_H)));
  }
  return out;
}

// Open every URL in a tab of its own. Inside the extension only the background
// worker can open a tab that doesn't steal focus, and it is already doing this
// for the Shift+Space "middle click" — same message, same cap on how many tabs
// one gesture may open. It answers with the number it actually opened.
//
// A hosted page (the PWA build) has no worker, so window.open is all there is —
// and a browser blocking pop-ups lets the first one through and refuses the
// rest, which is exactly what "it only opened the first case" looks like. A
// blocked call returns null, so they can be counted and reported rather than
// leaving the reader to wonder; `blocked` is passed back so the button can say
// what to do about it.
// One tab per destination, by the same rule the background worker and the
// Shift+Space shortcut use: two links are one destination when they differ
// only in a fragment, which moves within a page rather than to another one.
// A repo entry can give two pincites of one case as two anchors on the same
// document, and the reader asked for the case once. A fragment that opens with
// "/" or "!" is a route, not an anchor, and stays part of the address.
function linkKey(url) {
  let parsed;
  try { parsed = new URL(url, document.baseURI); } catch { return url; }
  const hash = parsed.hash;
  if (hash && (hash.charAt(1) === "/" || hash.charAt(1) === "!")) return parsed.href;
  return parsed.origin + parsed.pathname + parsed.search;
}

function openInTabs(urls, done) {
  const api = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id
    ? chrome : null;
  if (api) {
    // `deliberate`: the button's label carried the count, so the reader asked
    // for exactly this many tabs — the worker lifts its gesture cap and puts
    // them in a tab group of their own, under `groupTitle`.
    const msg = {
      type: "open-background-tabs", urls,
      deliberate: true, group: true, groupTitle: "Cases",
    };
    api.runtime.sendMessage(msg, (resp) => {
      const err = api.runtime.lastError; // worker asleep / no receiver
      const opened = resp && typeof resp.opened === "number" ? resp.opened : 0;
      // Always logged, in the console of the page the panel is on — the button
      // says what happened for a few seconds, and this is the copy of it that
      // is still there afterwards, with the URLs and any per-tab reason.
      console.info(
        `[Citation Linker] Open all: ${urls.length} case link${urls.length === 1 ? "" : "s"}, ` +
        `${opened} opened.`,
        { urls, failed: (resp && resp.failed) || [], error: err ? err.message : null }
      );
      done(opened, false);
    });
    return;
  }
  let opened = 0;
  let blocked = false;
  for (const url of urls) {
    let win = null;
    try { win = window.open(url, "_blank", "noopener"); } catch { win = null; }
    if (win) opened++;
    else blocked = true;
  }
  done(opened, blocked);
}

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement("style");
  s.id = STYLE_ID;
  s.textContent = CSS;
  (document.head || document.documentElement).appendChild(s);
}

// Put text on the clipboard: the async API where the page has it, the old
// hidden-box copy where it does not (a content script on a page that withholds
// the permission). Answers whether it went.
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the box */ }
  try {
    const box = document.createElement("textarea");
    box.value = text;
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.documentElement.appendChild(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    return !!ok;
  } catch { return false; }
}

// A file name for the saved list: the document's name, with what a file
// system refuses taken out. Spaces, never underscores.
export function listFileName(title) {
  const t = String(title || "").replace(/\.(?:pdf|txt)$/i, "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return `Authorities to check${t ? " - " + t : ""}.txt`;
}

function saveText(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.documentElement.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function createToaPanel({ providerLabel, top, title } = {}) {
  injectStyle();
  const label = providerLabel || ((p) => (p === "westlaw" ? "Westlaw" : "Lexis+"));

  let el = null, bodyEl = null, countEl = null;
  let minimized = false, width = null, height = null;
  // Custom position, kept as offsets from the top-right corner so the panel
  // stays right/top-anchored (which is what the bottom-left resize grip expects).
  // null → use the default placement.
  let posRight = null, posTop = null;
  let enabled = true;
  let lastSig = "";
  // The URLs behind the Cases group, in the order the panel lists them — what
  // "Open all" opens. Statutes, regulations, rules and jury instructions are
  // deliberately left out: a table's cases are what a reader opens one by one.
  let caseUrls = [];
  let caseKeys = null;      // the linkKey of each, so one case is one tab
  let openAllEl = null;
  // What the panel is showing now, for the list its foot copies or saves.
  let shown = [];
  let copyEl = null, saveEl = null, footNoteEl = null;
  let footTimer = null;
  let flashTimer = null;
  let flashing = false;   // a result is on the button; don't paint over it
  // Set true while a header drag is in progress so the trailing click doesn't
  // also toggle minimize.
  let dragMoved = false;

  // Restore persisted minimize state + custom size + custom position.
  chrome.storage.local.get(
    { toaMinimized: false, toaWidth: null, toaHeight: null, toaRight: null, toaTop: null },
    (s) => {
      minimized = !!s.toaMinimized;
      width = s.toaWidth || null;
      height = s.toaHeight || null;
      posRight = s.toaRight != null ? s.toaRight : null;
      posTop = s.toaTop != null ? s.toaTop : null;
      if (el) {
        if (width) el.style.width = `${width}px`;
        if (height) el.style.height = `${height}px`;
        applyPosition();
        applyMinimized();
      }
    }
  );

  // Write the custom position onto the element (right + top offsets), clamped
  // to the window it is actually being shown in. A no-op for whichever offset
  // hasn't been set, leaving the CSS/option default.
  //
  // The clamp is what keeps a dragged panel reachable. The saved offsets are
  // measured against the window the drag happened in, so a panel parked at the
  // left of a wide monitor lands entirely off-screen once the same profile
  // opens a PDF in a narrower window — rendering as usual, just nowhere the
  // user can see it, which reads as the Table of Authorities having switched
  // itself off. `posRight` / `posTop` keep the SAVED values and only the style
  // is clamped, so widening the window again restores the placement the user
  // chose rather than the corner we had to fall back to.
  function applyPosition() {
    if (!el) return;
    if (posRight == null && posTop == null) return;
    const w = el.isConnected ? el.getBoundingClientRect().width : (width || 0);
    const p = clampPanelPosition({
      right: posRight, top: posTop, width: w,
      winW: window.innerWidth, winH: window.innerHeight,
    });
    if (p.right != null) el.style.right = `${p.right}px`;
    if (p.top != null) el.style.top = `${p.top}px`;
  }

  // Shrinking the window (or moving it to a smaller display) must pull the
  // panel back into view rather than push it out of reach.
  window.addEventListener("resize", applyPosition);

  function ensure() {
    if (el && el.isConnected) return el;
    el = document.createElement("div");
    el.id = PANEL_ID;
    if (top) el.style.top = top;

    const header = document.createElement("div");
    header.className = "cl-toa-header";
    header.title = "Drag to move · click to minimize / maximize";

    const title = document.createElement("span");
    title.className = "cl-toa-title";
    title.textContent = "Table of Authorities";

    countEl = document.createElement("span");
    countEl.className = "cl-toa-count";

    const toggle = document.createElement("button");
    toggle.className = "cl-toa-toggle";
    toggle.type = "button";

    openAllEl = document.createElement("button");
    openAllEl.className = "cl-toa-open-all";
    openAllEl.type = "button";
    openAllEl.title =
      "Open every case in the table, each in its own tab. " +
      "Statutes, regulations, rules and jury instructions are left alone.";
    // The header is the drag handle and a click on it minimizes the panel, so
    // the button has to keep its own clicks (and its own drag) to itself.
    openAllEl.addEventListener("pointerdown", (e) => e.stopPropagation());
    openAllEl.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openAllCases();
    });

    // open-all + count + toggle stay grouped at the right; the title centers
    // between.
    const actions = document.createElement("div");
    actions.className = "cl-toa-actions";
    actions.append(openAllEl, countEl, toggle);

    header.append(title, actions);

    bodyEl = document.createElement("div");
    bodyEl.className = "cl-toa-body";

    // The foot: the list for a Lexis check.
    const foot = document.createElement("div");
    foot.className = "cl-toa-foot";
    footNoteEl = document.createElement("span");
    footNoteEl.className = "cl-toa-foot-note";
    copyEl = document.createElement("button");
    copyEl.type = "button";
    copyEl.textContent = "Copy list";
    copyEl.title =
      "Copy every authority to the clipboard in California Style Manual form, " +
      "one a line, each case with the pages this document cites it to.";
    copyEl.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); copyList(); });
    saveEl = document.createElement("button");
    saveEl.type = "button";
    saveEl.textContent = "Save list";
    saveEl.title = "Save the same list as a text file, with a box to tick beside each authority.";
    saveEl.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); saveList(); });
    foot.append(footNoteEl, copyEl, saveEl);

    el.append(header, bodyEl, foot);

    if (width) el.style.width = `${width}px`;
    if (height) el.style.height = `${height}px`;
    applyPosition();

    // Drag the header to reposition the panel. Kept top/right-anchored so the
    // bottom-left resize grip keeps behaving. A small movement threshold tells a
    // drag apart from the click that minimizes/maximizes (see the click handler).
    header.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const startX = e.clientX, startY = e.clientY;
      const r = el.getBoundingClientRect();
      const startRight = window.innerWidth - r.right;
      const startTop = r.top;
      let capturing = false;
      dragMoved = false;
      const onMove = (ev) => {
        const dx = ev.clientX - startX, dy = ev.clientY - startY;
        if (!dragMoved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        if (!capturing) { try { header.setPointerCapture(e.pointerId); } catch { /* ok */ } capturing = true; }
        dragMoved = true;
        const p = clampPanelPosition({
          right: startRight - dx, top: startTop + dy,
          width: el.getBoundingClientRect().width,
          winW: window.innerWidth, winH: window.innerHeight,
        });
        el.style.right = `${p.right}px`;
        el.style.top = `${p.top}px`;
      };
      const onUp = () => {
        header.removeEventListener("pointermove", onMove);
        header.removeEventListener("pointerup", onUp);
        if (capturing) { try { header.releasePointerCapture(e.pointerId); } catch { /* ok */ } }
        if (dragMoved) {
          const b = el.getBoundingClientRect();
          posRight = Math.round(window.innerWidth - b.right);
          posTop = Math.round(b.top);
          chrome.storage.local.set({ toaRight: posRight, toaTop: posTop });
        }
      };
      header.addEventListener("pointermove", onMove);
      header.addEventListener("pointerup", onUp);
    });

    const grip = document.createElement("div");
    grip.className = "cl-toa-resize";
    grip.title = "Drag to resize";
    el.appendChild(grip);
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX, startY = e.clientY;
      const r = el.getBoundingClientRect();
      const startW = r.width, startH = r.height;
      grip.setPointerCapture(e.pointerId);
      const onMove = (ev) => {
        const w = Math.max(220, Math.min(startW + (startX - ev.clientX), window.innerWidth - 24));
        const h = Math.max(140, Math.min(startH + (ev.clientY - startY), window.innerHeight - 24));
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
      };
      const onUp = () => {
        grip.removeEventListener("pointermove", onMove);
        grip.removeEventListener("pointerup", onUp);
        width = Math.round(el.getBoundingClientRect().width);
        height = Math.round(el.getBoundingClientRect().height);
        chrome.storage.local.set({ toaWidth: width, toaHeight: height });
      };
      grip.addEventListener("pointermove", onMove);
      grip.addEventListener("pointerup", onUp);
    });

    header.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      // A click that concluded a drag shouldn't also minimize/maximize.
      if (dragMoved) { dragMoved = false; return; }
      minimized = !minimized;
      applyMinimized();
      chrome.storage.local.set({ toaMinimized: minimized });
    });

    document.documentElement.appendChild(el);
    // Re-apply now that the panel is in the document: the clamp needs its real
    // rendered width, which is only measurable once it is connected.
    applyPosition();
    return el;
  }

  // Say what happened, in the button itself, then put the label back. The tabs
  // open behind the page, so without this the click has no visible result at
  // all — and when the worker's cap is reached, the count is the only place
  // the reader learns that not every case was opened.
  function flash(text) {
    if (!openAllEl) return;
    flashing = true;
    openAllEl.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flashing = false; paintOpenAll(); }, 5000);
  }

  function docTitle() {
    try { return typeof title === "function" ? String(title() || "") : String(title || ""); }
    catch { return ""; }
  }
  // Say what happened beside the buttons, for a few seconds.
  function footNote(text) {
    if (!footNoteEl) return;
    footNoteEl.textContent = text;
    clearTimeout(footTimer);
    footTimer = setTimeout(() => { if (footNoteEl) footNoteEl.textContent = ""; }, 5000);
  }
  async function copyList() {
    if (!shown.length) return;
    const ok = await copyText(listText(shown, { title: docTitle() }));
    footNote(ok ? `Copied ${listCount(shown)}` : "The clipboard would not take it");
  }
  function saveList() {
    if (!shown.length) return;
    try {
      saveText(listText(shown, { title: docTitle(), boxes: true }), listFileName(docTitle()));
      footNote(`Saved ${listCount(shown)}`);
    } catch { footNote("Couldn't save the list"); }
  }

  function paintOpenAll() {
    if (!openAllEl || flashing) return;
    const n = caseUrls.length;
    openAllEl.hidden = n === 0;
    openAllEl.textContent = `Open ${n} case${n === 1 ? "" : "s"}`;
    openAllEl.disabled = false;
  }

  function openAllCases() {
    if (!caseUrls.length) return;
    const urls = caseUrls.slice();
    openAllEl.disabled = true;
    openInTabs(urls, (opened, blocked) => {
      if (blocked && !opened) flash("Blocked — allow pop-ups");
      else if (blocked) flash(`Opened ${opened} of ${urls.length} — allow pop-ups`);
      else if (!opened) flash("Couldn't open");
      else if (opened < urls.length) flash(`Opened ${opened} of ${urls.length}`);
      else flash(`Opened ${opened}`);
      if (openAllEl) openAllEl.disabled = false;
    });
  }

  function applyMinimized() {
    if (!el) return;
    el.classList.toggle("cl-toa-minimized", minimized);
    const t = el.querySelector(".cl-toa-toggle");
    if (t) {
      t.textContent = minimized ? "+" : "–";
      t.title = minimized ? "Maximize" : "Minimize";
    }
  }

  function render(authorities, provider) {
    if (!enabled || !authorities || !authorities.length) {
      if (el) el.style.display = "none";
      lastSig = "";
      caseUrls = [];
      shown = [];
      return;
    }
    shown = authorities;
    ensure();
    el.style.display = "";
    el.dataset.provider = provider;
    applyMinimized();

    // Rebuild only when the set (or provider) changed, to avoid flicker / lost
    // scroll position on incremental updates.
    const sig = provider + "|" + authorities.map((a) => a.kind + ":" + a.key + ":" + labelOf(a)).join("||");
    if (sig === lastSig) { paintOpenAll(); return; }
    lastSig = sig;

    countEl.textContent = String(authorities.length);
    bodyEl.textContent = "";
    caseUrls = [];
    caseKeys = new Set();

    for (const [kind, grpLabel] of GROUPS) {
      const items = authorities
        .filter((a) => a.kind === kind)
        .sort(listOrder(kind));
      if (!items.length) continue;

      const g = document.createElement("div");
      g.className = "cl-toa-group";
      g.textContent = grpLabel;
      bodyEl.appendChild(g);

      for (const a of items) {
        if (kind === "case" && a.url) {
          const k = linkKey(a.url);
          if (!caseKeys.has(k)) { caseKeys.add(k); caseUrls.push(a.url); }
        }
        const lnk = document.createElement("a");
        lnk.className = "cl-toa-link";
        lnk.href = a.url;
        lnk.target = "_blank";
        lnk.rel = "noopener noreferrer";
        lnk.textContent = labelOf(a);
        lnk.title = a.pins && a.pins.length
          ? `Cited at ${a.pins.length === 1 ? "page" : "pages"} ${a.pins.join(", ")}. Open in ${label(provider)}`
          : `Open in ${label(provider)}`;
        bodyEl.appendChild(lnk);
      }
    }

    // A different set of authorities means a different number of cases, so a
    // result still sitting on the button is out of date: it goes now rather
    // than at the end of its own timer. (A re-render of the SAME set — every
    // scan of a chat page — leaves it alone; see the early return above.)
    clearTimeout(flashTimer);
    flashing = false;
    paintOpenAll();
  }

  function setEnabled(v) {
    enabled = !!v;
    if (!enabled && el) {
      el.style.display = "none";
      lastSig = "";
    }
  }

  return { render, setEnabled };
}
