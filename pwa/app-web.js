// Tab manager for the PWA shell.
//
// Each open PDF is an <iframe> loading the canonical viewer (viewer/viewer.html).
// Because the iframes are same-origin, we drive them directly: local files are
// handed to iframe.contentWindow.__pdfViewerLoadLocal(file, handle). Tabs are
// fully isolated viewer instances; closing one tears its iframe down.
//
// Entry points that create tabs: the + button, the empty-state drop zone,
// drag-and-drop, the OS file handler (launchQueue), and another window of the
// app handing a tab over (see "Separate windows"). The app is for files you
// open from disk; viewing web PDFs is the browser extension's job.

import { icon, hydrateIcons } from "./viewer/icons.js";
import { createSplit } from "./viewer/split-view.js";
import * as undatedLib from "./viewer/undated-cases.js";

const tabsEl = document.getElementById("tabs");
const viewsEl = document.getElementById("tab-views");
const dropzone = document.getElementById("dropzone");
const newTabBtn = document.getElementById("new-tab");
const fileInput = document.getElementById("file-input");

const VIEWER_SRC = "viewer/viewer.html";
// A PDF-Linker text export opens in the text reader instead: the same tab
// strip, a different page in the iframe.
const READER_SRC = "viewer/text-reader.html";
// …and so does My-Macros' Markdown export of a Word draft, in its pseudonyms.
const isTextFile = (f) => /\.(txt|leak|md|markdown)$/i.test(f.name) || f.type === "text/plain" || f.type === "text/markdown";
const isPdfFile = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
let tabs = [];
let activeId = null;
let seq = 0;

// The viewers share this browser tab's sessionStorage for their cross-tab
// naming registry ("titledoc:*" keys). A full shell reload discards every
// iframe without cleanup, so purge leftover entries before any viewer boots —
// ghosts from the previous load would corrupt name disambiguation.
try {
  for (const k of Object.keys(sessionStorage)) {
    if (k.startsWith("titledoc:")) sessionStorage.removeItem(k);
  }
} catch { /* storage unavailable — viewers fall back gracefully */ }

function cleanTitle(t) {
  return (t || "").replace(/\s*[—-]\s*(PDF Viewer|Text Reader)\s*$/, "").trim() || "PDF";
}

// Home is the page with nothing open, and a tab of its own once something is:
// the Home button shows it over the documents without closing any of them.
let homeOpen = false;
const homeTab = document.getElementById("home-tab");

function updateChrome() {
  const showHome = tabs.length === 0 || homeOpen;
  dropzone.hidden = !showHome;
  document.body.classList.toggle("has-tabs", tabs.length > 0);
  document.body.classList.toggle("home-open", showHome && tabs.length > 0);
  homeTab.classList.toggle("active", showHome);
  // Home in front: Find case is drawn as a search field (app-web.css); a
  // document in front needs the strip's room for its tabs.
  document.body.classList.toggle("home-front", showHome);
  // Home's theme and settings buttons sit in the strip while Home is shown.
  const homeTools = document.getElementById("home-strip-tools");
  if (homeTools) homeTools.hidden = !showHome;
  // A tab's PDF side by side goes and comes back with its tab.
  for (const t of tabs) if (t.split) t.split.setVisible(!showHome && t.id === activeId);
  if (showHome) { renderRecent(); renderCaseFolders(); }
  else { clearTimeout(caseTimer); caseTimer = 0; }
  updateCaseStrip();
  window.__appReaderToolsChanged?.(null); // the strip's Tools follows the tab in front
}

// ---- The case's buttons in the strip --------------------------------------
//
// The owner (2026-11-20): "Let's add the home page case buttons ecourt claude
// run word to the header when the case folder is open" … "Both pdf mode and
// text mode". While the tab in front is a case folder's reader (in text or in
// PDF mode: the strip is outside the reader), the strip carries that case's
// eCourt, Claude run (its workflow menu) and Word, as its hearing's row on
// Home does: the hearing found in the sheet by the folder's name (the next one,
// else the latest), the folder read for its Word documents.
const caseStrip = document.createElement("span");
caseStrip.id = "case-strip";
caseStrip.className = "case-strip";
caseStrip.hidden = true;
document.querySelector("#tabstrip .strip-spacer")?.after(caseStrip);
let caseStripDir = null, caseStripSeq = 0;
function activeCaseDir() {
  if (homeOpen || !tabs.length) return null;
  const t = tabs.find((x) => x.id === activeId);
  if (!t || !t.text) return null;
  try { return t.iframe.contentWindow.__textReaderSource?.()?.dir || t.dir || null; } catch { return t.dir || null; }
}
async function updateCaseStrip(force = false) {
  const dir = activeCaseDir();
  if (!dir) { caseStrip.hidden = true; caseStripDir = null; return; }
  let same = false;
  try { same = !!caseStripDir && (await caseStripDir.isSameEntry(dir)); } catch { same = false; }
  if (same && !force) { caseStrip.hidden = !caseStrip.childElementCount; return; }
  const seq = ++caseStripSeq;
  caseStripDir = dir;
  const out = [];
  let stripHg = null;
  try {
    if (!caseLib) caseLib = await import("./viewer/case-folders.js");
    if (!hearingLib) hearingLib = await import("./viewer/hearing-sheet.js");
    let listing = null;
    try { listing = await readListing(dir); } catch { listing = null; }
    const r = { name: dir.name, handle: dir, listing, opened: 0, today: false, parent: null, root: null, chain: [dir.name] };
    let hg = null;
    const sheet = await loadSheet();
    const dl = await downloadsDir();
    if (sheet.state === "ok" && sheet.hearings.length) {
      hg = hearingLib.hearingForPlace(sheet.hearings, { name: dir.name, numbers: listing ? listingNumbers(listing) : [] }, Date.now());
      if (hg && dl) {
        const br = await readBriefing(dl);
        hearingLib.fillEcourtLinks(sheet.hearings, br && !br.none ? br.calendar : null);
      }
    }
    if (dl) { try { await readClaudeRuns(dl); } catch { /* none */ } }
    const asStrip = (b, iconName, label) => {
      b.classList.add("strip-btn", "text");
      b.innerHTML = `${icon(iconName, { size: 16 })}<span>${label}</span>`;
      return b;
    };
    if (hg && hearingLib.ecourtUrlOf(hg)) {
      const b = document.createElement("button");
      b.className = "case-strip-ecourt";
      b.title = `eCourt: open ${hg.caseNumber || hg.caseName}`;
      b.addEventListener("click", () => openEcourt(hg));
      out.push(asStrip(b, "external", "eCourt"));
    }
    if (hg && listing && showClaudeButton()) out.push(asStrip(claudeButton(hg, r), "message", "Claude run"));
    stripHg = hg;
    if (listing && canOpenWord() && caseLib.wordDocs(listing).length) {
      const box = wordButton(r);
      const n = caseLib.wordDocs(listing).length;
      asStrip(box.querySelector(".ci-word-btn"), "file-word", n > 1 ? `Word (${n})` : "Word");
      out.push(box);
    }
  } catch (e) { console.warn("case strip", e); }
  if (seq !== caseStripSeq) return;
  caseStrip.textContent = "";
  for (const x of out) caseStrip.appendChild(x);
  caseStrip.hidden = !out.length;
  // Workup Search, where a workup names the case (added once that is known).
  if (stripHg) addWorkupButton(stripHg, caseStrip, (wb, n) => {
    if (seq !== caseStripSeq) return;
    wb.classList.add("strip-btn", "text");
    wb.innerHTML = `${icon("file-text", { size: 16 })}<span>${n > 1 ? `Workup (${n})` : "Workup"}</span>`;
    const after = caseStrip.querySelector(".case-strip-ecourt");
    if (after) after.after(wb); else caseStrip.prepend(wb);
    caseStrip.hidden = false;
  });
}
window.addEventListener("focus", () => updateCaseStrip(true));
function showHome(on) {
  homeOpen = on;
  for (const t of tabs) t.btn.classList.toggle("active", !on && t.id === activeId);
  updateChrome();
  if (on) document.title = "PDF Viewer";
  else syncShellTitle();
}
homeTab.addEventListener("click", () => showHome(tabs.length ? !homeOpen : true));

function activate(id) {
  activeId = id;
  homeOpen = false;
  updateChrome();
  syncShellTitle();
  for (const t of tabs) {
    const on = t.id === id;
    t.iframe.classList.toggle("active", on);
    t.btn.classList.toggle("active", on);
    t.btn.setAttribute("aria-selected", String(on));
  }
  // A tab that was fed while hidden (display:none) placed its overlays with zero
  // geometry. The first time it's shown, reflow the viewer so citation links /
  // highlights / form fields land correctly. (The name already resolved while
  // hidden, so labels/downloads are right regardless.)
  const t = tabs.find((x) => x.id === id);
  if (t && t.fed && !t.reflowed) {
    t.reflowed = true;
    queueMicrotask(() => {
      try {
        const w = t.iframe.contentWindow;
        (t.text ? w?.__textReaderReflow : w?.__pdfViewerReflow)?.();
      } catch { /* not ready */ }
    });
  }
  // Hand the keyboard to the viewer itself, so its shortcuts (auto-scroll's
  // A / Space / [ / ], Shift+Space to open links) work on the tab you're
  // looking at without having to click into the page first.
  if (t) { try { t.iframe.focus(); } catch { /* not ready */ } }
}

function setLabel(tab, text) {
  tab.labelEl.textContent = text;
  tab.btn.title = text;
}

// Reflect the viewer's document title (which tracks the document's name) onto
// the tab label, live — and onto the SHELL's own title while that tab is the
// one showing.
//
// The shell's title is not decoration. A print from inside an iframe is a
// print of the top document, and the name the browser offers to save the PDF
// under is that document's title — so with the shell stuck on "PDF Viewer"
// every "Save as PDF" out of the reader or the viewer was called PDF Viewer,
// whatever was open in it.
function watchTitle(tab) {
  try {
    const frame = tab.iframe, doc = frame.contentDocument;
    const apply = () => {
      if (tab.iframe !== frame) return; // on the other side now (Swap sides)
      setLabel(tab, cleanTitle(doc.title));
      if (tab.id === activeId) syncShellTitle();
    };
    apply();
    const titleEl = doc.querySelector("title");
    if (titleEl) new MutationObserver(apply).observe(titleEl, { childList: true });
  } catch { /* cross-origin or not ready — ignore */ }
}

/** The shell wears the open document's name; with nothing open, its own. */
function syncShellTitle() {
  const t = tabs.find((x) => x.id === activeId);
  let name = "";
  try { name = t ? cleanTitle(t.iframe.contentDocument.title) : ""; } catch { name = ""; }
  document.title = name && name !== "PDF" ? name : "PDF Viewer";
}

function tabHasUnsaved(tab) {
  if (tab.split && tab.split.hasUnsaved()) return true;
  try {
    const w = tab.iframe.contentWindow;
    // (A PDF edited in the reader's PDF mode is the tab's too.)
    return !!(tab.text ? w?.__textReaderHasUnsaved?.() || w?.__textReaderPdfUnsaved?.().length : w?.__pdfViewerHasUnsaved?.());
  } catch { return false; }
}
/** What a tab holds unsaved, a line each, for PDF+'s closing box (desktop/main.js, "will-prevent-unload"). */
function tabUnsavedList(tab) {
  const out = [];
  const label = tab.labelEl.textContent;
  try {
    const w = tab.iframe.contentWindow;
    if (tab.text) out.push(...(w?.__textReaderUnsavedList?.() || []));
    else if (w?.__pdfViewerHasUnsaved?.()) out.push(label);
  } catch { /* gone */ }
  if (tab.split && tab.split.hasUnsaved()) out.push(((tab.split.shown() || {}).name || "The PDF beside") + ` (beside ${label})`);
  return out.length ? out : [label];
}
// Save and close, from PDF+'s closing box (desktop/main.js, saveThenClose).
window.__shellUnsavedTabs = () => tabs.filter(tabHasUnsaved).map((t) => t.id);
window.__shellUnsavedList = () => tabs.filter(tabHasUnsaved).flatMap(tabUnsavedList);
/** Everything a tab holds unsaved, saved, with the tab in front: a save can have a question to ask. */
window.__shellSaveTab = async (id) => {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  activate(id);
  try {
    const w = tab.iframe.contentWindow;
    if (tab.text) await w.__textReaderSaveAll();
    else if (w.__pdfViewerHasUnsaved()) await w.__pdfViewerSave();
  } catch (e) { console.warn("[app] not saved:", e); }
  try { if (tab.split && tab.split.hasUnsaved()) await tab.split.win().__pdfViewerSave(); }
  catch (e) { console.warn("[app] the PDF beside was not saved:", e); }
};

// ⫴ Side by side (the viewer's button, viewer/split-view.js): a second PDF
// to the right of a tab's own, in a viewer of its own, one split per tab. It
// is part of its tab: hidden with it, closed with it (a close asks about
// either side's unsaved changes), and not carried to a new window, where the
// tab arrives alone. The card offers the other tabs' PDFs as they are on disk.
function splitFor(tab) {
  if (!tab.split) {
    tab.split = createSplit({
      stage: viewsEl,
      scope: tab.iframe,
      primary: () => tab.iframe.contentWindow,
      choices: () => tabs.filter((t) => t !== tab && !t.text).map(tabChoice).filter(Boolean),
      choicesLabel: "Open in other tabs",
      wire: (w) => { w.addEventListener("keydown", newWindowKey, true); w.addEventListener("keydown", caseSwitchKey, true); },
      // Swap sides: the PDF now on the left is the tab's — its name, what a
      // print, a move to another window or another tab's card takes — and the
      // one that was is the PDF beside.
      exchange: (now, was) => {
        const mine = tabChoice(tab);
        for (const c of ["tab-view", "active"]) { now.frame.classList.toggle(c, was.frame.classList.contains(c)); was.frame.classList.remove(c); }
        tab.iframe = now.frame;
        tab.handle = now.src.handle || null;
        tab.file = now.src.file || null;
        tab.reflowed = true;
        watchTitle(tab);
        return mine || { name: "PDF" };
      },
    });
    tab.split.setVisible(tab.id === activeId && !homeOpen);
  }
  return tab.split;
}
function tabChoice(t) {
  let src = null, unsaved = false;
  try {
    const w = t.iframe.contentWindow;
    src = w?.__pdfViewerSource?.() || null;
    unsaved = !!w?.__pdfViewerHasUnsaved?.();
  } catch { src = null; }
  const handle = (src && src.handle) || t.handle || null;
  if (!handle && !t.file) return null;
  return { name: t.labelEl.textContent, handle, file: handle ? null : t.file, note: unsaved ? "as saved" : "" };
}

function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx < 0) return;
  if (tabHasUnsaved(tabs[idx]) && !confirm(`“${tabs[idx].labelEl.textContent}” has changes that are not saved. Close it anyway?`)) return;
  const [tab] = tabs.splice(idx, 1);
  if (tab.split) tab.split.close({ force: true });
  // Removing an iframe discards its document without firing unload handlers,
  // so tell the viewer to drop its cross-tab naming-registry entry first —
  // otherwise the closed doc would keep disambiguating the remaining tabs.
  try { tab.iframe.contentWindow?.__pdfViewerUnregister?.(); } catch { /* gone */ }
  tab.iframe.remove();
  tab.btn.remove();
  if (activeId === id) {
    const next = tabs[idx] || tabs[idx - 1];
    if (next) activate(next.id);
    else { activeId = null; syncShellTitle(); }
  }
  updateChrome();
  if (caseWindow && !tabs.length) window.close();
}

function makeTabButton(id, initialLabel, text = false) {
  const btn = document.createElement("div");
  btn.className = "tab" + (text ? " text" : "");
  btn.setAttribute("role", "tab");
  const ic = document.createElement("span");
  ic.className = "tab-icon";
  ic.innerHTML = icon(text ? "file-text" : "file", { size: 15 });
  const labelEl = document.createElement("span");
  labelEl.className = "tab-label";
  labelEl.textContent = initialLabel;
  const close = document.createElement("button");
  close.className = "tab-close";
  close.title = "Close tab";
  close.setAttribute("aria-label", "Close tab");
  close.innerHTML = icon("x", { size: 14 });
  close.addEventListener("click", (e) => { e.stopPropagation(); closeTab(id); });
  btn.append(ic, labelEl, close);
  btn.addEventListener("click", () => activate(id));
  // A middle click closes a tab, as in a browser.
  btn.addEventListener("auxclick", (e) => { if (e.button === 1) { e.preventDefault(); closeTab(id); } });
  btn.addEventListener("pointerdown", (e) => dragTab(e, btn, id));
  btn.addEventListener("contextmenu", (e) => showTabMenu(e, id));
  tabsEl.appendChild(btn);
  return { btn, labelEl };
}

// ---- Dragging a tab to a new place in the strip ----------------------------
//
// Pointer events rather than HTML drag and drop: the shell takes every native
// drag as files coming in (the drop overlay, openLocalFile), and a native drag
// carries a ghost image instead of the tab itself. A press that moves past
// DRAG_SLOP is a drag: the tab follows the pointer along the strip, the tabs
// it passes slide aside to make its room, and on release it is put down there
// and `tabs` takes the new order, so closing a tab still hands over to its
// neighbour on screen. A press that does not move is still a click. A drag
// selects the tab as it starts, as a browser's does (Chrome sends no click
// for a press released somewhere else). Held near either end of a strip too
// long to show, the strip scrolls.
//
// Pulled up or down out of the strip, the tab comes away from it, as a
// browser's does: the others close up, a card with its name follows the
// pointer, and letting go there opens it in a window of its own at that spot
// (moveTabToWindow). Brought back to the strip, it is a reorder again. A lone
// tab stays put: its window is already its own.
const DRAG_SLOP = 4;  // px the pointer moves before a press is a drag
const EDGE_ZONE = 32; // px in from either end of the strip that scroll it
const TEAR_OFF = 30;  // px above or below the strip that pull a tab out of it

function dragTab(e, btn, id) {
  if (e.button !== 0 || e.target.closest(".tab-close")) return;
  const x0 = e.clientX, y0 = e.clientY;
  let lastX = x0;
  let drag = null; // set once the press has moved past DRAG_SLOP
  let raf = 0;
  let ghost = null; // the card that follows the pointer while the tab is out of the strip
  btn.setPointerCapture(e.pointerId);

  const begin = () => {
    const els = [...tabsEl.querySelectorAll(".tab")];
    const sl = tabsEl.scrollLeft;
    // Every tab's place along the strip's content, measured before anything
    // moves (a transform would show in a rect taken later).
    const slots = els.map((el) => { const r = el.getBoundingClientRect(); return { left: r.left + sl, width: r.width }; });
    const from = els.indexOf(btn);
    const gap = parseFloat(getComputedStyle(tabsEl).columnGap) || 0;
    const strip = document.getElementById("tabstrip").getBoundingClientRect();
    drag = {
      els, slots, from, to: from, step: slots[from].width + gap, grab: x0 + sl - slots[from].left,
      top: strip.top - TEAR_OFF, bottom: strip.bottom + TEAR_OFF, canTear: tabs.length > 1, tear: false,
    };
    tabsEl.classList.add("reordering");
    btn.classList.add("dragging");
    if (activeId !== id || homeOpen) activate(id);
  };
  const place = () => {
    const { els, slots, from, step, grab } = drag;
    const me = slots[from], last = slots[slots.length - 1];
    const left = Math.max(slots[0].left, Math.min(last.left + last.width - me.width, lastX + tabsEl.scrollLeft - grab));
    btn.style.transform = `translateX(${left - me.left}px)`;
    // It goes past a tab once its leading edge crosses that tab's middle — not
    // its own middle, which a wide tab held against the end of the strip
    // would never get past a narrow one's.
    let to = from;
    for (let i = from + 1; i < els.length; i++) if (left + me.width > slots[i].left + slots[i].width / 2) to = i;
    for (let i = from - 1; i >= 0; i--) if (left < slots[i].left + slots[i].width / 2) to = i;
    drag.to = to;
    els.forEach((el, i) => {
      if (el === btn) return;
      const shift = from < i && i <= to ? -step : to <= i && i < from ? step : 0;
      el.style.transform = shift ? `translateX(${shift}px)` : "";
    });
  };
  // Out of the strip or back into it.
  const tear = (on) => {
    drag.tear = on;
    btn.classList.toggle("tearing", on);
    if (on) {
      for (const el of drag.els) if (el !== btn) el.style.transform = "";
      btn.style.transform = "";
      ghost = tabGhost(btn);
    } else {
      ghost.remove();
      ghost = null;
    }
  };
  const edgeScroll = () => {
    raf = 0;
    if (!drag || drag.tear) return;
    const r = tabsEl.getBoundingClientRect();
    const over = lastX < r.left + EDGE_ZONE ? lastX - (r.left + EDGE_ZONE)
      : lastX > r.right - EDGE_ZONE ? lastX - (r.right - EDGE_ZONE) : 0;
    if (!over) return;
    const before = tabsEl.scrollLeft;
    tabsEl.scrollLeft += Math.sign(over) * Math.min(14, 2 + Math.abs(over) / 3);
    if (tabsEl.scrollLeft === before) return; // at the end already
    place();
    raf = requestAnimationFrame(edgeScroll);
  };
  const onMove = (ev) => {
    lastX = ev.clientX;
    if (!drag) {
      if (Math.hypot(lastX - x0, ev.clientY - y0) < DRAG_SLOP) return;
      begin();
    }
    const out = drag.canTear && (ev.clientY < drag.top || ev.clientY > drag.bottom);
    if (out !== drag.tear) tear(out);
    if (drag.tear) {
      ghost.style.transform = `translate(${ev.clientX - drag.grab}px, ${ev.clientY - 17}px)`;
      return;
    }
    place();
    if (!raf) raf = requestAnimationFrame(edgeScroll);
  };
  const finish = (ev) => {
    btn.removeEventListener("pointermove", onMove);
    btn.removeEventListener("pointerup", finish);
    btn.removeEventListener("pointercancel", finish);
    if (raf) cancelAnimationFrame(raf);
    if (!drag) return;
    if (drag.tear) {
      const { els, grab } = drag;
      drag = null;
      ghost.remove();
      ghost = null;
      tabsEl.classList.remove("reordering");
      btn.classList.remove("dragging", "tearing");
      for (const el of els) el.style.transform = "";
      if (ev.type !== "pointercancel") moveTabToWindow(id, tornWindowAt(ev, grab));
      return;
    }
    const { els, from } = drag;
    const to = ev.type === "pointercancel" ? from : drag.to;
    drag = null;
    // Where it was let go of, so it can glide from there into its slot.
    const shown = btn.getBoundingClientRect().left;
    tabsEl.classList.remove("reordering");
    btn.classList.remove("dragging");
    for (const el of els) el.style.transform = "";
    if (to !== from) {
      if (to > from) els[to].after(btn); else els[to].before(btn);
      const order = [...tabsEl.querySelectorAll(".tab")];
      tabs.sort((a, b) => order.indexOf(a.btn) - order.indexOf(b.btn));
    }
    const dx = shown - btn.getBoundingClientRect().left;
    if (Math.abs(dx) >= 1) {
      btn.style.transform = `translateX(${dx}px)`;
      btn.getBoundingClientRect(); // the start of the glide, laid out
      btn.classList.add("settling");
      btn.style.transform = "";
      btn.addEventListener("transitionend", () => btn.classList.remove("settling"), { once: true });
    }
  };
  btn.addEventListener("pointermove", onMove);
  btn.addEventListener("pointerup", finish);
  btn.addEventListener("pointercancel", finish);
}

// Create a tab and feed its PDF to the viewer as soon as the viewer is ready —
// even while the tab is hidden — so every open PDF resolves its real name (and
// download filename) automatically, without waiting to be clicked.
function newTab({ initialLabel, file, handle, text, dir, page = 0, focus = true, caseFolder = false }) {
  const id = ++seq;
  const iframe = document.createElement("iframe");
  iframe.className = "tab-view";
  iframe.src = text ? READER_SRC : VIEWER_SRC;
  // Ctrl+N is the app's wherever the keyboard is, and it is mostly in a tab.
  iframe.addEventListener("load", () => {
    try { iframe.contentWindow.addEventListener("keydown", newWindowKey, true); iframe.contentWindow.addEventListener("keydown", caseSwitchKey, true); } catch { /* not ours */ }
  });
  viewsEl.appendChild(iframe);
  const { btn, labelEl } = makeTabButton(id, initialLabel || "Loading…", !!text);
  // `page`: where the reader was, for a PDF brought over from another window.
  const tab = { id, iframe, btn, labelEl, file, handle, text: !!text, dir: dir || null, caseFolder: !!caseFolder, page, fed: false, reflowed: false };
  tabs.push(tab);
  feedWhenReady(tab);
  if (focus) activate(id);
  updateChrome();
  return tab;
}

// Feed the PDF into a tab's viewer once its window exposes the load hook. Runs
// regardless of visibility. If the tab is the visible one when fed, it rendered
// with correct geometry and needs no later reflow.
function feedWhenReady(tab) {
  const w = tab.iframe.contentWindow;
  const load = w && (tab.text ? w.__textReaderLoadLocal : w.__pdfViewerLoadLocal);
  if (load) {
    tab.fed = true;
    if (activeId === tab.id) tab.reflowed = true; // rendered while visible
    // The case folder goes with the document where the tab came from one: the
    // reader remembers it and attaches its key by itself. Opened as a case
    // folder (openCaseFolder), the reader may open it on its PDFs
    // (text-reader.js, pdfModeIfSettled); a tab brought from another window
    // opens as it was.
    const opened = tab.text && tab.caseFolder
      ? load(tab.file, tab.handle, tab.dir || undefined, { caseFolder: true })
      : load(tab.file, tab.handle, tab.dir || undefined);
    if (!tab.text) splitFor(tab).attach(w);
    if (tab.page > 1 && !tab.text) {
      Promise.resolve(opened).then(() => { try { w.__pdfViewerGoToPage?.(tab.page); } catch { /* gone */ } });
    }
    watchTitle(tab);
  } else {
    setTimeout(() => feedWhenReady(tab), 30);
  }
}

// Open a local File in a new tab. `handle` is the FileSystemFileHandle when we
// have one (file picker / OS handler) — passed through so the viewer's Save can
// overwrite the same file.
function openLocalFile(file, handle) {
  if (!file) return;
  const text = isTextFile(file) && !isPdfFile(file);
  newTab({ initialLabel: file.name, file, handle, text });
  if (handle) rememberRecent(handle, text);
}
// The viewer's Ctrl+O and the Home page's button come here.
window.__appOpenFile = () => pickFiles();
// …and the text reader's ↗ Open PDF in new tab: the export's PDF, in a viewer
// tab of its own beside the reader's, at the page being read.
window.__appOpenPdf = (file, handle, page) => {
  if (!file) return;
  newTab({ initialLabel: file.name, file, handle: handle || null, page: page || 0 });
};

// ---- Open affordances ------------------------------------------------------

// ONE DIALOG AT A TIME. Chromium refuses a second file dialog while one is
// open, with "File picker already active", and a dialog can open behind the
// window (PDF+ especially), so a second click on Home's buttons was the
// natural thing to do and was answered with that message. Every dialog the
// shell opens goes through here: a click while one is open says where to look,
// and is then a cancel to its caller (AbortError), as is the browser's refusal
// of a dialog some other frame has open.
let dialogOpen = false;
const DIALOG_OPEN_MSG = "A file dialog is already open — finish or cancel it first (it may be behind this window).";
async function showPicker(name, opts) {
  const cancel = () => new DOMException("A file dialog is already open", "AbortError");
  if (dialogOpen) { shellToast(DIALOG_OPEN_MSG, 5000); throw cancel(); }
  dialogOpen = true;
  try { return await window[name](opts); }
  catch (e) {
    if (e && e.name === "InvalidStateError" && /already active/i.test(e.message || "")) { shellToast(DIALOG_OPEN_MSG, 5000); throw cancel(); }
    throw e;
  } finally { dialogOpen = false; }
}

// `startIn`: a folder to start the dialog in (a case folder with no exports
// yet); anything else, such as the click that called it, is ignored.
async function pickFiles(startIn = null) {
  if (window.showOpenFilePicker) {
    try {
      const handles = await showPicker("showOpenFilePicker", {
        ...(startIn && startIn.kind === "directory" ? { startIn } : {}),
        types: [
          { description: "PDF document", accept: { "application/pdf": [".pdf"] } },
          { description: "Text export", accept: { "text/plain": [".txt", ".LEAK"] } },
          { description: "Markdown", accept: { "text/markdown": [".md", ".markdown"] } },
        ],
        multiple: true,
      });
      for (const h of handles) openLocalFile(await h.getFile(), h);
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  fileInput.click();
}

// ---- a whole case folder ---------------------------------------------------
//
// PDF-Linker leaves a matter in one shape: the case folder holds the key, the
// PDFs, the LEAKS worksheet and (where the run made one) Combined Text.txt,
// and the exports themselves sit in a "Text Files" subfolder under it. So the
// folder is the thing to open, not the files: one pick, and the matter is up
// — the folder attached, its key in force and its PDFs to hand.
//
// ONE TAB, WHATEVER THE FOLDER HOLDS. A case folder is a matter, not a pile
// of files, and the reader already treats it as one: every export is listed
// in its Documents panel, a click away and built ahead of the click; the
// folder reads ON, the next export hanging under the last as the page reaches
// it; the leak walk steps out of one document and into the next by itself;
// and Find reads the whole folder. A tab per export gave none of that — forty
// readers each compiling the same key, each knowing only its own document,
// and the operator hunting the tab strip for the file the walk had just named.
// So the pick opens the combined file where the run made one (it IS every
// export, in one document) and otherwise the first, and the rest of the
// matter is where it belongs: inside that one reader.
const TEXT_SUBFOLDER = "Text Files";
const isExport = (name) => /\.txt(\.leak)?$/i.test(name)
  && !/^(leaks|pdf_linker_leaks|authorities cited|new real values)\.txt$/i.test(name)
  && !/^(ETA|DONE) .*\.txt$/i.test(name);
const isCombined = (name) => /^combined text\.txt$/i.test(name);

async function pickCaseFolder(opts = {}) {
  if (!window.showDirectoryPicker) { alert("This browser cannot open a folder. Open the text files instead."); return; }
  let dir;
  try { dir = await showPicker("showDirectoryPicker", { mode: "readwrite" }); }
  catch (e) { if (e && e.name !== "AbortError") alert(String(e.message || e)); return; }
  await openCaseFolder(dir, opts);
}

/** The case folder `dir` in one reader tab, as the pick above opens it; a
 *  tab already reading it is brought to the front instead. `inWindow`: in a
 *  window of its own (Home's, below), where the browser lets one open. */
async function openCaseFolder(dir, { inWindow = false } = {}) {
  if (inWindow && (await focusCaseWindow(dir))) return;
  for (const t of tabs) {
    if (!t.text) continue;
    let held = t.dir;
    try { held = t.iframe.contentWindow.__textReaderSource?.()?.dir || held; } catch { /* not ready */ }
    try { if (held && (await held.isSameEntry(dir))) { activate(t.id); return; } } catch { /* gone */ }
  }
  let combined = null, textDir = null;
  const rootDocs = [];
  try {
    for await (const [name, entry] of dir.entries()) {
      if (entry.kind === "directory") { if (name.toLowerCase() === TEXT_SUBFOLDER.toLowerCase()) textDir = entry; continue; }
      if (isCombined(name)) combined = entry;
      else if (isExport(name)) rootDocs.push(entry);
    }
  } catch (e) { alert("Could not read " + dir.name + ": " + (e.message || e)); return; }
  let docs = [];
  if (textDir) {
    try { for await (const [name, entry] of textDir.entries()) if (entry.kind === "file" && isExport(name)) docs.push(entry); }
    catch { /* unreadable: what is in the folder itself will have to do */ }
  }
  if (!docs.length) docs = rootDocs;
  docs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  if (combined) docs = [combined].concat(docs);
  if (!docs.length) {
    // Pointed at a folder that holds no exports, the app is still an app for
    // opening files: say what was not there and offer the file picker, in
    // that folder, rather than leaving a dead end behind the alert.
    if (confirm("No text exports in " + dir.name + (textDir ? "" : " — and no " + TEXT_SUBFOLDER + " folder in it: PDF-Linker has not run on it yet.")
      + "\n\nOpen files from it instead?")) pickFiles(dir);
    return;
  }
  // The combined file is the whole matter in one document, so it is the one
  // to open where the run made one; otherwise the first export, with the rest
  // listed in its Documents panel.
  const first = docs[0];
  let file;
  try { file = await first.getFile(); }
  catch (e) { alert("Could not open " + first.name + ": " + (e.message || e)); return; }
  if (inWindow && openCaseWindow(dir, { label: first.name, file, handle: first, text: true, dir, page: 0, caseFolder: true })) { rememberFolder(dir); return; }
  newTab({ initialLabel: first.name, file, handle: first, text: true, dir, focus: true, caseFolder: true });
  rememberFolder(dir);
}

// A CASE IN A WINDOW OF ITS OWN (the owner, 2026-11-18: "Now that it is acting
// as a hub, it should open in a new tab when I open a case folder"; asked
// which, "Its own window"). A case folder opened from Home (a row, or Open a
// case folder) opens in a new window of the app through the same handoff a
// tab moved to a window takes ("Separate windows"), so Home stays on screen
// here. The window remembers it holds a case, and closes once its last tab
// does. A second click on a case whose window still reads it brings that
// window to the front. Where the browser blocks the window (a popup opened
// after a dialog), the case opens in a tab here, as before.
const caseWindows = []; // [{ win, name }]
function openCaseWindow(dir, item) {
  const token = openWindow({ items: Promise.resolve([item]), quiet: true });
  if (!token) return false;
  const h = handoffs.get(token);
  caseWindows.push({ win: h.win, name: dir.name });
  return true;
}
/** Bring forward a window of this app that reads `dir`; whether there was one. */
async function focusCaseWindow(dir) {
  for (let i = caseWindows.length - 1; i >= 0; i--) {
    const cw = caseWindows[i];
    if (!cw.win || cw.win.closed) { caseWindows.splice(i, 1); continue; }
    if (cw.name !== dir.name) continue;
    let held = [];
    try { held = (cw.win.__shellCaseDirs && cw.win.__shellCaseDirs()) || []; } catch { held = []; }
    for (const d of held) {
      try { if (d && (await d.isSameEntry(dir))) { cw.win.focus(); return true; } } catch { /* gone */ }
    }
  }
  return false;
}
// What another window of the app asks to know: the case folders this one's readers hold.
Object.defineProperty(window, "__shellCaseDirs", {
  value: () => tabs.filter((t) => t.text).map((t) => {
    try { return t.iframe.contentWindow.__textReaderSource?.()?.dir || t.dir; } catch { return t.dir; }
  }).filter(Boolean),
});

newTabBtn.addEventListener("click", () => pickFiles());
document.getElementById("open-file")?.addEventListener("click", () => pickFiles());
document.getElementById("combine-files")?.addEventListener("click", combineFiles);
document.getElementById("images-to-pdf")?.addEventListener("click", imagesToPdf);

// ---- Text blocks ------------------------------------------------------------
//
// The owner's standard paragraphs with fill-in blanks (viewer/snippets.js;
// the owner, 2026-12-13: "yes", and they go into "Both Word and the Claude
// chat"). The picker is a window of its own (viewer/snippets.html): in PDF+
// the main process opens it, on top, and Ctrl+Alt+B opens it from any
// program; in the PWA it is a pop-up. This button is the way in by mouse,
// and the only way with the key switched off in the picker's Settings.
//
// The picker cannot read the hearings sheet, so Home leaves it the hearings
// (`noteBlockHearings`, in localStorage, as the picker lists them: case name,
// number, motion, day) and, when the button is pressed with a hearing open on
// Home, which one to start on.
let snippetLib = null;
let blockHearings = [];
let blockHearingsSaved = "";
async function noteBlockHearings(all) {
  blockHearings = (all || []).filter((h) => h && h.mark !== "off");
  try {
    if (!snippetLib) snippetLib = await import("./viewer/snippets.js");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const text = JSON.stringify(snippetLib.hearingEntries(blockHearings.filter((h) => !h.date || h.date >= today.getTime() - 7 * 86400000)));
    if (text === blockHearingsSaved) return;
    blockHearingsSaved = text;
    localStorage.setItem(snippetLib.HEARINGS_KEY, text);
  } catch { /* the picker lists none */ }
}
async function openTextBlocks() {
  try {
    if (!snippetLib) snippetLib = await import("./viewer/snippets.js");
    const hg = selectedHearing ? blockHearings.find((h) => noteKey(h) === selectedHearing) : null;
    const e = hg ? snippetLib.hearingEntry(hg) : null;
    if (e) localStorage.setItem("pdfplusSnippetHearing", e.key);
  } catch { /* it opens on the hearing it had */ }
  const nat = window.pdfplusNative;
  if (nat && typeof nat.openBlocks === "function") { nat.openBlocks().catch(() => {}); return; }
  const w = 860, h = 600;
  const win = window.open(new URL("viewer/snippets.html", location.href).href, "pdfplus-text-blocks",
    `popup,width=${w},height=${h},left=${Math.round(window.screenX + (window.outerWidth - w) / 2)},top=${Math.round(window.screenY + (window.outerHeight - h) / 3)}`);
  if (!win) shellToast("The Text blocks window was blocked. Allow pop-ups for this app, then try again.", 6000);
  else win.focus();
}
document.getElementById("text-blocks")?.addEventListener("click", openTextBlocks);

// Motion guide (viewer/motion-guide.js): the steps of one kind of motion,
// ticked off for a hearing. A window of its own (viewer/motion-guide.html):
// PDF+ opens it at the screen's edge, and Ctrl+Alt+G opens it from any
// program; in the PWA it is a pop-up. It reads the hearings the picker does,
// and starts on the hearing held on Home.
async function openMotionGuide() {
  try {
    if (!snippetLib) snippetLib = await import("./viewer/snippets.js");
    const hg = selectedHearing ? blockHearings.find((h) => noteKey(h) === selectedHearing) : null;
    const e = hg ? snippetLib.hearingEntry(hg) : null;
    if (e) localStorage.setItem("pdfplusSnippetHearing", e.key);
  } catch { /* it opens on the hearing it had */ }
  const nat = window.pdfplusNative;
  if (nat && typeof nat.openGuide === "function") { nat.openGuide().catch(() => {}); return; }
  const w = 460, h = 820;
  const win = window.open(new URL("viewer/motion-guide.html", location.href).href, "pdfplus-motion-guide",
    `popup,width=${w},height=${h},left=${Math.round(window.screenX + window.outerWidth - w - 40)},top=${Math.round(window.screenY + 60)}`);
  if (!win) shellToast("The Motion guide window was blocked. Allow pop-ups for this app, then try again.", 6000);
  else win.focus();
}
document.getElementById("motion-guide")?.addEventListener("click", openMotionGuide);

// Leftover check (viewer/markers.js): the draft the owner copied in Word or
// the Claude chat, checked for what was meant to come out of it. A window of
// its own (viewer/markers.html): PDF+ opens it on top at the screen's edge,
// and Ctrl+Alt+J opens it from any program; in the PWA it is a pop-up.
function openLeftoverCheck() {
  const nat = window.pdfplusNative;
  if (nat && typeof nat.openCheck === "function") { nat.openCheck().catch(() => {}); return; }
  const w = 480, h = 720;
  const win = window.open(new URL("viewer/markers.html", location.href).href, "pdfplus-leftover-check",
    `popup,width=${w},height=${h},left=${Math.round(window.screenX + window.outerWidth - w - 40)},top=${Math.round(window.screenY + 60)}`);
  if (!win) shellToast("The Leftover check window was blocked. Allow pop-ups for this app, then try again.", 6000);
  else win.focus();
}
document.getElementById("leftover-check")?.addEventListener("click", openLeftoverCheck);
const caseBtn = document.getElementById("open-case");
if (caseBtn) caseBtn.addEventListener("click", (e) => { e.stopPropagation(); pickCaseFolder({ inWindow: true }); });
const caseBtn2 = document.getElementById("open-case-tab");
// From Home, the hub, the case opens in a window of its own; from a document, in this one.
if (caseBtn2) caseBtn2.addEventListener("click", () => pickCaseFolder({ inWindow: !dropzone.hidden }));
fileInput.addEventListener("change", () => {
  for (const f of fileInput.files) openLocalFile(f);
  fileInput.value = "";
});

// Drag and drop anywhere on the shell.
const dragHasFiles = (e) => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
["dragenter", "dragover"].forEach((ev) =>
  document.addEventListener(ev, (e) => {
    e.preventDefault();
    // A case folder dragged from Home onto the Folders list is no file drop.
    if (caseDrag) { if (e.dataTransfer) e.dataTransfer.dropEffect = "none"; return; }
    // Only files from outside the app open as tabs. A row dragged to put
    // PDFs or pages in order is no file, and must not raise "Drop to open
    // in a new tab" over the document (owner, 2026-12-17).
    if (!dragHasFiles(e)) return;
    document.body.classList.add("dragging");
  })
);
["dragleave", "drop"].forEach((ev) =>
  document.addEventListener(ev, (e) => {
    e.preventDefault();
    if (ev === "dragleave" && e.relatedTarget) return;
    document.body.classList.remove("dragging");
  })
);
document.addEventListener("drop", (e) => {
  const files = e.dataTransfer?.files;
  if (files) for (const f of files) if (isPdfFile(f) || isTextFile(f)) openLocalFile(f);
});

// OS file handler — a PDF opened from the system lands here (possibly several).
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params || !params.files) return;
    for (const handle of params.files) openLocalFile(await handle.getFile(), handle);
  });
}

// ---- Separate windows ------------------------------------------------------
//
// New window (the strip's button, Ctrl+N) opens another window of the app at
// Home; Move to new window (a tab's right-click menu, or pulling the tab out
// of the strip) takes a document there. Each window is this same shell with
// its own tabs, so nothing else in the app needs to know there are several.
//
// HOW THE WINDOW IS OPENED. window.open with popup features, and never
// noopener. From an installed app's window Chrome opens a popup as a window
// of the app (an "app popup": the app's frame, no browser chrome), and takes
// the features' size and place, which is what puts a torn-off tab where it
// was let go of. A noopener open is worse than no window: with the manifest's
// launch_handler `focus-existing`, Chrome's navigation capturing treats an
// in-scope open with no opener as a launch of the app, focuses the window
// already open and queues the URL to its launchQueue, so no window appears at
// all. In a browser tab (the site, not installed) the same call opens a popup
// window.
//
// HOW A DOCUMENT GETS THERE. A tab's iframe cannot be moved between windows
// (adopting it into another document reloads it), so a move opens the
// document again in the new window and then closes the tab here. The new
// window is opened with ?window=<token>, says hello to its opener with the
// token, and is posted the documents: File, file handle and case-folder
// handle all survive postMessage, cloned into the new window's own realm (an
// object handed across directly would die with this window). It answers
// "took" once its tabs are up, and only then does the tab close here; a
// window that never answers leaves the tab where it was.
//
// WHAT IS OPENED is the document as it stands on disk: the file the tab saves
// to (after a Save As, not the one it was opened from), read afresh here
// before it goes, so the new window shows what was on screen. That is why a
// tab with unsaved changes is not moved (the toast says to save it first),
// and why a password-protected PDF asks for its password again there. A PDF
// opens at the page it was on.
const WINDOW_PARAM = "window";
const handoffs = new Map(); // token → { items: Promise<item[]>, ids, timer }
const HANDOFF_WAIT = 30000; // ms a window has to take its documents before the tab is put back

function newWindowKey(e) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key !== "n" && e.key !== "N")) return;
  e.preventDefault();
  e.stopPropagation();
  openWindow();
}

/** Open another window of the app, the size of this one. `items`, a promise
 *  of documents, makes it a move; `at` is its top left corner on the screen
 *  (a step down and right of this window, as a browser cascades its own). */
function openWindow({ items = null, at = null, quiet = false } = {}) {
  const url = new URL("index.html", location.href);
  let token = null;
  if (items) {
    token = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    url.searchParams.set(WINDOW_PARAM, token);
  }
  const left = Math.round(at ? at.x : window.screenX + 32);
  const top = Math.round(at ? at.y : window.screenY + 32);
  const win = window.open(url.href, "_blank", `popup,width=${window.innerWidth},height=${window.innerHeight},left=${left},top=${top}`);
  if (!win) {
    if (!quiet) shellToast("The new window was blocked. Allow pop-ups for this app, then try again.", 6000);
    return null;
  }
  if (token) handoffs.set(token, { items, ids: [], timer: 0, win });
  return token;
}

/** Move a tab into a window of its own. */
function moveTabToWindow(id, at = null) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab || tabs.length < 2) return;
  if (tabHasUnsaved(tab)) {
    activate(id);
    shellToast(`Save “${tab.labelEl.textContent}” first: a document moves to its new window as it is on disk.`, 6000);
    return;
  }
  // The window opens now, while the click or the drop still counts as one
  // (Chrome blocks a window opened later); the document follows it. A file
  // that cannot be read is reported when the window asks for it.
  const items = tabItem(tab).then((item) => [item]);
  items.catch(() => {});
  const token = openWindow({ items, at });
  if (!token) return;
  const h = handoffs.get(token);
  h.ids = [id];
  tab.btn.classList.add("moving");
  h.timer = setTimeout(() => handoffFailed(token, "the new window did not open it"), HANDOFF_WAIT);
}

/** What a new window needs to open this tab's document as it is now. */
async function tabItem(tab) {
  let src = null;
  try {
    const w = tab.iframe.contentWindow;
    src = (tab.text ? w.__textReaderSource : w.__pdfViewerSource)?.() || null;
  } catch { src = null; }
  const handle = src ? src.handle || null : tab.handle || null;
  // Read here: this window holds the permission to, and the file on disk is
  // what the tab shows when nothing is unsaved.
  const file = handle ? await handle.getFile() : (src && src.file) || tab.file;
  return {
    file,
    handle,
    text: tab.text,
    dir: src ? src.dir || null : tab.dir,
    page: (src && src.page) || 0,
    label: tab.labelEl.textContent,
  };
}

function handoffFailed(token, why) {
  const h = handoffs.get(token);
  if (!h) return;
  clearTimeout(h.timer);
  handoffs.delete(token);
  for (const id of h.ids) {
    const t = tabs.find((x) => x.id === id);
    if (!t) continue;
    t.btn.classList.remove("moving");
    shellToast(`“${t.labelEl.textContent}” stays here: ${why}.`, 6000);
  }
}

/** Where a torn-off tab's window goes: with the tab under the pointer, as if
 *  it had been carried there. `grab` is where along the tab it was held. */
function tornWindowAt(ev, grab) {
  const side = Math.max(0, (window.outerWidth - window.innerWidth) / 2);
  const titleBar = Math.max(0, window.outerHeight - window.innerHeight - side);
  const firstTab = homeTab.getBoundingClientRect().right + 2; // where the tab will sit in the new strip
  return { x: ev.screenX - side - firstTab - grab, y: ev.screenY - titleBar - 20 };
}

/** The card that follows a tab pulled out of the strip. */
function tabGhost(btn) {
  const g = document.createElement("div");
  g.className = "tab-ghost";
  const t = btn.cloneNode(true);
  t.classList.remove("dragging", "tearing", "settling", "moving");
  t.classList.add("active");
  t.style.transform = "";
  t.querySelector(".tab-close")?.remove();
  const hint = document.createElement("div");
  hint.className = "tab-ghost-hint";
  hint.innerHTML = `${icon("window-plus", { size: 14 })}<span>Drop to open in a new window</span>`;
  g.append(t, hint);
  document.body.appendChild(g);
  return g;
}

// The window that opened this one hands its documents over.
window.addEventListener("message", async (e) => {
  if (e.origin !== location.origin || !e.data || !handoffs.has(e.data.token)) return;
  const { type, token } = e.data;
  const h = handoffs.get(token);
  if (type === "pdfviewer:hello") {
    let items;
    try { items = await h.items; }
    catch (err) {
      handoffFailed(token, `it could not be read (${err.message || err})`);
      try { e.source.postMessage({ type: "pdfviewer:items", token, items: [] }, location.origin); } catch { /* closed */ }
      return;
    }
    try { e.source.postMessage({ type: "pdfviewer:items", token, items }, location.origin); }
    catch (err) {
      handoffFailed(token, `it could not be handed over (${err.message || err})`);
      try { e.source.postMessage({ type: "pdfviewer:items", token, items: [] }, location.origin); } catch { /* closed */ }
    }
  } else if (type === "pdfviewer:took") {
    clearTimeout(h.timer);
    handoffs.delete(token);
    // Nothing was unsaved when it left; closeTab asks only if something has
    // been typed into it since.
    for (const id of h.ids) closeTab(id);
  }
});

// A text reader whose Re-run PDF-Linker has started the run closes its tab:
// the run rewrites the folder's files under it (text-reader.js, rerunLinker).
// Everything was saved first, so closeTab asks nothing.
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "textreader:close") return;
  const tab = tabs.find((t) => t.text && t.iframe.contentWindow === e.source);
  if (!tab) return;
  closeTab(tab.id);
  if (typeof e.data.text === "string") shellToast(e.data.text, 10000);
});

// This window was opened to take documents from another one.
const arrival = new URLSearchParams(location.search).get(WINDOW_PARAM);
// A window opened for a case from Home's hub: it closes with its last tab.
let caseWindow = false;
if (arrival) {
  // A reload is a fresh window at Home, not a second helping of the documents.
  history.replaceState(null, "", location.pathname + location.hash);
  const from = window.opener;
  if (from) {
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin || e.source !== from || !e.data) return;
      if (e.data.type !== "pdfviewer:items" || e.data.token !== arrival) return;
      const items = e.data.items || [];
      // Nothing came: the window it came from says why. An empty window
      // left behind would be one more to close.
      if (!items.length) { window.close(); return; }
      if (items.some((it) => it.caseFolder)) caseWindow = true;
      items.forEach((it, i) => newTab({
        initialLabel: it.label || (it.file && it.file.name), file: it.file, handle: it.handle,
        text: it.text, dir: it.dir, page: it.page, focus: i === 0, caseFolder: !!it.caseFolder,
      }));
      from.postMessage({ type: "pdfviewer:took", token: arrival }, location.origin);
    });
    from.postMessage({ type: "pdfviewer:hello", token: arrival }, location.origin);
  }
}

document.getElementById("new-window")?.addEventListener("click", () => openWindow());

// A tab's right-click menu.
const tabMenu = document.createElement("div");
tabMenu.className = "shell-menu";
tabMenu.setAttribute("role", "menu");
tabMenu.hidden = true;
tabMenu.innerHTML = `<button role="menuitem" data-act="window">${icon("window-plus", { size: 16 })}<span>Move to new window</span></button>`
  + `<button role="menuitem" data-act="close">${icon("x", { size: 16 })}<span>Close tab</span></button>`;
document.body.appendChild(tabMenu);
let menuTab = null;
function showTabMenu(e, id) {
  e.preventDefault();
  menuTab = id;
  // A lone tab is in a window of its own already.
  tabMenu.querySelector('[data-act="window"]').disabled = tabs.length < 2;
  tabMenu.hidden = false;
  const r = tabMenu.getBoundingClientRect();
  tabMenu.style.left = `${Math.max(4, Math.min(e.clientX, window.innerWidth - r.width - 4))}px`;
  tabMenu.style.top = `${Math.max(4, Math.min(e.clientY, window.innerHeight - r.height - 4))}px`;
}
function hideTabMenu() { tabMenu.hidden = true; menuTab = null; }
tabMenu.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-act]");
  if (!b || b.disabled) return;
  const id = menuTab;
  hideTabMenu();
  if (b.dataset.act === "window") moveTabToWindow(id);
  else closeTab(id);
});
document.addEventListener("pointerdown", (e) => { if (!tabMenu.hidden && !tabMenu.contains(e.target)) hideTabMenu(); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !tabMenu.hidden) hideTabMenu(); });
window.addEventListener("blur", hideTabMenu); // a click into a document goes to its frame, not here
window.addEventListener("resize", hideTabMenu);

// ---- Home: combine, create, recent ----------------------------------------

function shellToast(msg, ms = 3200) {
  const el = document.getElementById("shell-toast");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(shellToast.t);
  shellToast.t = setTimeout(() => { el.hidden = true; }, ms);
}

function pickRaw({ multiple = true, accept }) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = accept;
    input.addEventListener("change", () => resolve(input.files ? [...input.files] : []));
    input.addEventListener("cancel", () => resolve([]));
    input.click();
  });
}

// Several PDFs into one, opened as a new (unsaved) document: Save asks where.
async function combineFiles() {
  const files = (await pickRaw({ accept: "application/pdf,.pdf" })).filter(isPdfFile);
  if (!files.length) return;
  if (files.length < 2) { shellToast("Choose two or more PDFs to combine."); return; }
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  shellToast(`Combining ${files.length} files…`, 60000);
  try {
    const { PDFDocument } = await import("./viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const { decryptPdf, detectEncryption } = await import("./viewer/pdf-crypt.js");
    const out = await PDFDocument.create();
    const skipped = [];
    for (const f of files) {
      let bytes = new Uint8Array(await f.arrayBuffer());
      if (detectEncryption(bytes)) {
        try { bytes = (await decryptPdf(bytes, "")).bytes; } catch { skipped.push(f.name); continue; }
      }
      const src = await PDFDocument.load(bytes);
      for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
    }
    const bytes = await out.save();
    const file = new File([bytes], "Combined.pdf", { type: "application/pdf" });
    openLocalFile(file, null);
    shellToast(skipped.length ? `Combined. Skipped (password-protected): ${skipped.join(", ")}` : `Combined ${files.length} files — Save to keep the result.`, 5000);
  } catch (e) {
    console.error(e);
    shellToast(`Could not combine the files: ${e.message || e}`, 6000);
  }
}

// Images, one per page, each fitted to a US Letter page.
async function imagesToPdf() {
  const files = await pickRaw({ accept: "image/*" });
  if (!files.length) return;
  shellToast(`Creating a PDF from ${files.length} image${files.length === 1 ? "" : "s"}…`, 60000);
  try {
    const { PDFDocument } = await import("./viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const doc = await PDFDocument.create();
    for (const f of files) {
      let bytes = new Uint8Array(await f.arrayBuffer());
      let type = (f.type || "").toLowerCase();
      if (type !== "image/jpeg" && type !== "image/png") {
        const bmp = await createImageBitmap(f);
        const c = document.createElement("canvas");
        c.width = bmp.width; c.height = bmp.height;
        c.getContext("2d").drawImage(bmp, 0, 0);
        bytes = new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/png"))).arrayBuffer());
        type = "image/png";
      }
      const img = type === "image/jpeg" ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      const land = img.width > img.height;
      const [PW, PH] = land ? [792, 612] : [612, 792];
      const s = Math.min((PW - 36) / img.width, (PH - 36) / img.height, 1);
      const page = doc.addPage([PW, PH]);
      page.drawImage(img, { x: (PW - img.width * s) / 2, y: (PH - img.height * s) / 2, width: img.width * s, height: img.height * s });
    }
    const out = await doc.save();
    openLocalFile(new File([out], files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") + ".pdf" : "Images.pdf", { type: "application/pdf" }), null);
    shellToast("Created — Save to keep the PDF.", 4000);
  } catch (e) {
    console.error(e);
    shellToast(`Could not create the PDF: ${e.message || e}`, 6000);
  }
}

// Recent files: the handles of files opened with the picker or from the
// system, kept in IndexedDB (a handle is all it takes to open the file again,
// with the browser asking for permission once).
const RECENT_DB = "pdfviewer-recent";
function recentDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(RECENT_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files", { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function recentAll() {
  try {
    const db = await recentDb();
    return await new Promise((resolve) => {
      const r = db.transaction("files").objectStore("files").getAll();
      r.onsuccess = () => resolve((r.result || []).sort((a, b) => b.when - a.when));
      r.onerror = () => resolve([]);
    });
  } catch { return []; }
}
async function rememberRecent(handle, text) {
  try {
    const list = await recentAll();
    // One entry per file: a handle that is the same file replaces the old one.
    let key = null;
    for (const r of list) { try { if (await r.handle.isSameEntry(handle)) { key = r.key; break; } } catch { /* stale */ } }
    const db = await recentDb();
    const tx = db.transaction("files", "readwrite");
    const store = tx.objectStore("files");
    store.put({ key: key || `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: handle.name, handle, text: !!text, when: Date.now() });
    for (const old of list.slice(11)) store.delete(old.key);
  } catch { /* storage unavailable: no recent list */ }
}
// The viewer renames its document's file (the name in its toolbar): asked
// while `handle` is still the file Recent remembers, this finds that entry and
// answers with what puts the renamed handle in its place. A stored handle
// still names the old path, so after the move it is no longer the same entry.
window.__appRenamingFile = async (handle) => {
  const keys = [];
  for (const r of await recentAll()) { try { if (await r.handle.isSameEntry(handle)) keys.push(r.key); } catch { /* stale */ } }
  return async (moved) => {
    if (!keys.length) return;
    try {
      const list = await recentAll();
      const db = await recentDb();
      const store = db.transaction("files", "readwrite").objectStore("files");
      for (const r of list) if (keys.includes(r.key)) store.put({ ...r, name: moved.name, handle: moved });
      await new Promise((resolve) => { store.transaction.oncomplete = store.transaction.onerror = resolve; });
    } catch { /* storage unavailable */ }
    renderRecent();
  };
};
async function renderRecent() {
  const section = document.getElementById("recent");
  const listEl = document.getElementById("recent-list");
  if (!section || !listEl) return;
  const list = (await recentAll()).slice(0, 10);
  section.hidden = !list.length;
  listEl.textContent = "";
  for (const r of list) {
    const b = document.createElement("button");
    b.className = "recent-item" + (r.text ? " text" : "");
    b.innerHTML = `<span class="ri-icon">${icon(r.text ? "file-text" : "file", { size: 18 })}</span><span class="ri-name"></span><span class="ri-when"></span>`;
    b.querySelector(".ri-name").textContent = r.name;
    b.querySelector(".ri-when").textContent = new Date(r.when).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    b.addEventListener("click", async () => {
      try {
        if (r.handle.requestPermission && (await r.handle.queryPermission({ mode: "readwrite" })) !== "granted") {
          if ((await r.handle.requestPermission({ mode: "readwrite" })) !== "granted") return;
        }
        openLocalFile(await r.handle.getFile(), r.handle);
      } catch (e) {
        shellToast(`“${r.name}” could not be opened — it may have been moved or deleted.`, 5000);
      }
    });
    listEl.appendChild(b);
  }
}
document.getElementById("recent-clear")?.addEventListener("click", async () => {
  try {
    const db = await recentDb();
    db.transaction("files", "readwrite").objectStore("files").clear();
  } catch { /* ok */ }
  renderRecent();
});

// ---- Home: case folders ------------------------------------------------------
//
// The matters in hand, each with what PDF-Linker is doing in it: the case
// folders opened here (Open a case folder, a row of this list, or a folder a
// reader tab attached however it was opened: "textreader:folder"), and the
// folders that came into Downloads TODAY, where the E-Court downloads land.
// A click opens the whole folder in one reader, as Open a case folder does.
//
// DOWNLOADS IS LINKED ONCE. A page cannot read a folder by its path, so the
// operator points the app at Downloads with one pick (the dialog starts
// there), kept as a handle in IndexedDB beside the folders. Read leave only:
// the folders are opened for writing one at a time, on their own click. A
// browser may want that leave given again next session, on a click ("Allow
// Downloads"); an installed app can keep it.
//
// STATUS is read off the run's own traces, as the reader's run bar reads them
// (case-folders.js, folderStatus): the ETA and DONE markers, the key, the log,
// LEAKS.xlsx and the quarantined exports. Looked at again while Home is up
// (CASE_RECHECK_MS) and when the window comes back, and redrawn only where
// something changed, so a hover or a keyboard focus is not knocked off a row.
const FOLDERS_DB = "pdfviewer-folders";
const CASE_RECHECK_MS = 15000;
const CASE_ROWS_MAX = 15;
const FOLDERS_KEPT = 12;
const DOC_STATS_MAX = 6; // documents a folder's time is read from; the run's own files always are
let caseLib = null;

function foldersDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FOLDERS_DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("folders", { keyPath: "key" });
      req.result.createObjectStore("places");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
/** One transaction on `store`; `fn(store)` returns a request whose result is the answer, or nothing. */
async function foldersTx(store, mode, fn) {
  const db = await foldersDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}
async function foldersAll() {
  try { return ((await foldersTx("folders", "readonly", (s) => s.getAll())) || []).sort((a, b) => b.when - a.when); }
  catch { return []; }
}
async function rememberFolder(dir) {
  if (!dir || dir.kind !== "directory") return;
  try {
    const list = await foldersAll();
    let key = null;
    for (const r of list) {
      if (r.name !== dir.name) continue;
      try { if (await r.handle.isSameEntry(dir)) { key = r.key; break; } } catch { /* gone */ }
    }
    await foldersTx("folders", "readwrite", (s) => {
      s.put({ key: key || `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: dir.name, handle: dir, when: Date.now() });
      for (const old of list.filter((r) => r.key !== key).slice(FOLDERS_KEPT - 1)) s.delete(old.key);
    });
  } catch { /* storage unavailable: the folder is simply not listed */ }
  if (!dropzone.hidden) renderCaseFolders();
}
// A folder's listing can fail for a moment while PDF-Linker is writing in it
// (a file renamed or replaced under the read), and a look that failed used to
// drop the row, or, where the failure read as "not found", forget a folder
// opened here for good. So a failed read is tried again, a folder is taken
// as gone only where every try says so, and for LISTING_HOLD_MS the last
// listing read stands in for one that could not be.
const LISTING_TRIES = 3;
const LISTING_HOLD_MS = 10 * 60000;
const listingsHeld = new Map(); // key → { listing, at }
/** { listing, gone }: `listing` null where it could not be read and none is held; `gone` where the disk says the folder is not there. */
async function steadyListing(dir, key) {
  let gone = true;
  for (let i = 0; i < LISTING_TRIES; i++) {
    if (i) await new Promise((r) => setTimeout(r, 150 * i));
    try {
      const listing = await readListing(dir);
      listingsHeld.set(key, { listing, at: Date.now() });
      return { listing, gone: false };
    } catch (e) { if (!(e && e.name === "NotFoundError")) gone = false; }
  }
  const held = listingsHeld.get(key);
  if (gone || !held || Date.now() - held.at > LISTING_HOLD_MS) { listingsHeld.delete(key); return { listing: null, gone }; }
  return { listing: held.listing, gone: false };
}
async function downloadsDir() {
  try { const h = await foldersTx("places", "readonly", (s) => s.get("downloads")); return h && h.kind === "directory" ? h : null; }
  catch { return null; }
}

async function permitted(h, mode, ask) {
  try {
    if (!h.queryPermission) return true;
    if ((await h.queryPermission({ mode })) === "granted") return true;
    return ask ? (await h.requestPermission({ mode })) === "granted" : false;
  } catch { return false; }
}

// A CASE'S PAGE NOTES (the owner, 2026-12-13: "Notes pinned to pages. Margin
// notes in PDF+ that stay with the case folder and collect into one list per
// case"). The reader writes them into `Page Notes.json` in the case folder
// (viewer/page-notes.js); Home lists a hearing's under the hearing's own
// note, each opening the folder at its page. Read off the folder, a look
// kept for PAGE_NOTES_MS, and again at once when a reader says it wrote
// them (the "pagenotes" message on the shell's channel). The text is the
// file's: the pseudonyms, since Home holds no key.
const PAGE_NOTES_MS = 20000;
const PAGE_NOTE_GO_KEY = "pdfplus.pageNoteGo"; // read by the reader (text-reader.js, takeNoteGo)
let notesLib = null;
const pageNotesSeen = new Map(); // folder name → { at, notes }
async function pageNotesOf(dir) {
  if (!dir) return [];
  const now = Date.now();
  const seen = pageNotesSeen.get(dir.name);
  if (seen && now - seen.at < PAGE_NOTES_MS) return seen.notes;
  let notes = [];
  try {
    if (!notesLib) notesLib = await import("./viewer/page-notes.js");
    if (await permitted(dir, "read", false)) {
      notes = notesLib.list(notesLib.parseStore(await (await (await dir.getFileHandle(notesLib.NOTES_FILE)).getFile()).text()));
    }
  } catch { notes = []; /* none kept, or not readable now */ }
  pageNotesSeen.set(dir.name, { at: now, notes });
  return notes;
}

/** One look at a folder: a listing for case-folders.js, the times read only off the files that say something. */
async function readListing(dir) {
  const files = [], dirs = [];
  let textDir = null;
  for await (const [name, entry] of dir.entries()) {
    if (entry.kind === "directory") {
      dirs.push(name);
      if (name.toLowerCase() === TEXT_SUBFOLDER.toLowerCase()) textDir = entry;
    } else files.push({ name, entry });
  }
  let docs = 0;
  const out = [];
  let priority = null;
  for (const f of files) {
    if (f.name.toLowerCase() === caseLib.PRIORITY_FILE.toLowerCase()) {
      // The folder's place in PDF-Linker's line: its words, not its time.
      try { priority = caseLib.parsePriority(await (await f.entry.getFile()).text()); } catch { priority = null; }
    }
    const doc = /\.(pdf|docx?)$/i.test(f.name);
    if (!caseLib.signalFile(f.name) || (doc && ++docs > DOC_STATS_MAX)) { out.push({ name: f.name }); continue; }
    try { const file = await f.entry.getFile(); out.push({ name: f.name, size: file.size, at: file.lastModified }); }
    catch { out.push({ name: f.name }); }
  }
  // When the run going started, read off pdf_linker.log only while an ETA
  // marker says a run is going (case-folders.js, lastRunStart).
  let runStart = 0;
  const logEntry = files.find((f) => f.name.toLowerCase() === "pdf_linker.log");
  if (logEntry && files.some((f) => { const m = caseLib.runMarker(f.name); return m && m.kind === "ETA"; })) {
    try { runStart = await readRunStart(dir.name, logEntry.entry); } catch { runStart = 0; }
  }
  let held = 0;
  if (textDir) {
    try { for await (const [name, entry] of textDir.entries()) if (entry.kind === "file" && /\.txt\.leak$/i.test(name)) held++; }
    catch { /* unreadable: nothing held that can be seen */ }
  }
  return { files: out, dirs, held, priority, runStart };
}

// The last "Run started" line of each folder's log, by folder name: the log
// only grows during a run, so after the first look only what it added since
// is read. A log that shrank (a new one) is read again from its end.
const RUN_START_CHUNK = 512 * 1024;
const RUN_START_SCAN_MAX = 64 * 1024 * 1024;
const runStartSeen = new Map();
async function readRunStart(key, entry) {
  const file = await entry.getFile();
  const size = file.size;
  const was = runStartSeen.get(key);
  if (was && was.size === size) return was.start;
  let start = 0;
  if (was && size > was.size) {
    start = caseLib.lastRunStart(await file.slice(Math.max(0, was.size - 200), size).text()) || was.start;
  } else {
    // From the end back, a chunk at a time, each reaching a little into the
    // next so a line cut by a chunk's end is read whole.
    for (let end = size; end > 0 && size - end < RUN_START_SCAN_MAX && !start; end -= RUN_START_CHUNK) {
      const from = Math.max(0, end - RUN_START_CHUNK);
      start = caseLib.lastRunStart(await file.slice(from, Math.min(size, end + 200)).text());
    }
  }
  runStartSeen.set(key, { size, start });
  return start;
}

// Downloads holds every case ever downloaded, so each folder in it is read by
// its NAMES first, and its files' times only where the names changed since the
// last look (a run renames its ETA marker after every PDF, and DONE replaces
// it), the day did, or a run is going in it. A zip's time never changes, so it is read once.
const downloadsSeen = new Map(); // folder name → { sig, day, listing }
const zipTimes = new Map();      // zip name → lastModified
/**
 * A Downloads folder's listing, read again only where its names changed since
 * the last look, the day did, or a run is going in it; null where it cannot
 * be read.
 */
async function cachedListing(dir, now) {
  const day = caseLib.startOfDay(now);
  let names;
  // Not readable just now: read again, or the last listing for a while (steadyListing).
  try { names = []; for await (const [n] of dir.entries()) names.push(n); } catch { return (await steadyListing(dir, "downloads:" + dir.name)).listing; }
  const sig = names.sort().join("\n");
  const seen = downloadsSeen.get(dir.name);
  let listing = seen && seen.sig === sig && seen.day === day ? seen.listing : null;
  // A run going is read again each look: the names hold still through a
  // long PDF, and pdf_linker.log's time is what says the run is alive.
  if (listing && /^(running|stalled)$/.test(caseLib.folderStatus(listing, now).state)) listing = null;
  if (!listing) {
    listing = (await steadyListing(dir, "downloads:" + dir.name)).listing;
    if (!listing) return null;
    downloadsSeen.set(dir.name, { sig, day, listing });
  }
  return listing;
}
async function todayInDownloads(dl, now) {
  const day = caseLib.startOfDay(now);
  // PDF+ knows each folder's own time (main.js, "pdfplus:downloads-today"),
  // so only the day's folders are read at all. Where the linked folder is
  // not the Downloads it lists (another folder was picked), or an older PDF+
  // has no such call (app files run from a checkout), every folder is read.
  let native = null;
  try { native = window.pdfplusNative && window.pdfplusNative.downloadsToday ? await window.pdfplusNative.downloadsToday(day) : null; }
  catch { native = null; }
  if (native && Array.isArray(native.folders) && native.name.toLowerCase() === dl.name.toLowerCase()) {
    const rows = [];
    for (const f of native.folders) {
      let dir;
      try { dir = await dl.getDirectoryHandle(f.name); } catch { continue; }
      const { listing } = await steadyListing(dir, "downloads:" + f.name);
      if (!listing) continue;
      if (caseLib.isCaseListing(listing)) rows.push({ name: f.name, handle: dir, listing, today: true, opened: 0, activity: f.at, parent: dl, root: dl, chain: [f.name] });
    }
    return rows;
  }
  const zipsToday = new Set();
  const subs = [];
  for await (const [name, entry] of dl.entries()) {
    if (entry.kind === "directory") { subs.push(entry); continue; }
    if (!/\.zip$/i.test(name)) continue;
    if (!zipTimes.has(name)) { try { zipTimes.set(name, (await entry.getFile()).lastModified); } catch { zipTimes.set(name, 0); } }
    if (zipTimes.get(name) >= day) zipsToday.add(name.replace(/\.zip$/i, "").toLowerCase());
  }
  const rows = [];
  const look = async (dir) => {
    const listing = await cachedListing(dir, now);
    if (!listing || !caseLib.isCaseListing(listing) || !caseLib.isToday(dir.name, listing, now, zipsToday)) return;
    rows.push({ name: dir.name, handle: dir, listing, today: true, opened: 0, parent: dl, root: dl, chain: [dir.name] });
  };
  // A few at a time: a synced Downloads answers slowly, one folder after another.
  for (let i = 0; i < subs.length; i += 4) await Promise.all(subs.slice(i, i + 4).map(look));
  return rows;
}

// Re-runs a reader has just started ("textreader:run"), shown as started until
// the folder's own ETA says so (case-folders.js, withRunStart).
const runsStarted = []; // [{ handle, name, at, how }]: how "rerun" (a reader's) or "takeover" (Home's)
const RUN_START_RECHECK_MS = 3000; // looked at this often while one waits for its ETA
/** The start a row's folder is waiting on, or null. */
async function runStartFor(row) {
  for (const s of runsStarted) {
    if (s.name !== row.name) continue;
    try { if (await s.handle.isSameEntry(row.handle)) return s; } catch { /* gone */ }
  }
  return null;
}

let caseRendering = false, caseAgain = false, caseShown = "", caseTimer = 0;
let drawFailSaid = "";
async function renderCaseFolders() {
  if (caseRendering) { caseAgain = true; return; }
  caseRendering = true;
  try {
    do { caseAgain = false; await renderCaseFoldersNow(); } while (caseAgain);
  } catch (e) {
    // Said, not only logged: a draw that fails leaves the old list standing,
    // which reads as a button that does nothing (the owner, 2026-11-20, of
    // Show previous: "doesn't seem to do anything").
    console.warn(e);
    const msg = String((e && e.message) || e);
    if (msg !== drawFailSaid) {
      drawFailSaid = msg;
      shellToast(`Home could not draw its lists: ${msg}${e && e.stack ? " (" + String(e.stack).split("\n").slice(1, 2).join("").trim() + ")" : ""}`, 12000);
    }
  }
  finally { caseRendering = false; }
}
async function renderCaseFoldersNow() {
  const section = document.getElementById("case-folders");
  const listEl = document.getElementById("case-list");
  if (!section || !listEl || !window.showDirectoryPicker) return;
  if (!caseLib) caseLib = await import("./viewer/case-folders.js");
  const now = Date.now();
  const rows = [];
  const goneKeys = [];
  for (const r of await foldersAll()) {
    const row = { name: r.name, handle: r.handle, opened: r.when, today: false, key: r.key };
    if (await permitted(r.handle, "read", false)) {
      // A folder that cannot be read is not listed (the owner: "it should just
      // stop listing that case", not "Not found — moved or deleted?"). One the
      // disk says is gone (moved, renamed or deleted) is forgotten as well, so it
      // does not hold one of the FOLDERS_KEPT places; any other failure (a
      // synced or network drive away for now) only leaves it out of this look.
      // A read that fails once is tried again, and the last listing stands
      // in for a while (steadyListing): a run writing in the folder is no
      // reason to drop it.
      const got = await steadyListing(r.handle, "opened:" + r.key);
      if (!got.listing) { if (got.gone) goneKeys.push(r.key); continue; }
      row.listing = got.listing;
    } else row.locked = true;
    rows.push(row);
  }
  if (goneKeys.length) {
    try { await foldersTx("folders", "readwrite", (s) => { for (const k of goneKeys) s.delete(k); }); } catch { /* not forgotten: left out again next look */ }
  }
  const dl = await downloadsDir();
  const dlState = !dl ? "none" : (await permitted(dl, "read", false)) ? "ok" : "locked";
  if (dlState === "ok") {
    let found = [];
    try { found = await todayInDownloads(dl, now); } catch { /* Downloads unreadable this time */ }
    for (const f of found) {
      // A folder opened here AND downloaded today is one row.
      let same = null;
      for (const r of rows) {
        if (r.name !== f.name) continue;
        try { if (await r.handle.isSameEntry(f.handle)) { same = r; break; } } catch { /* gone */ }
      }
      if (same) { same.today = true; if (!same.listing) { same.listing = f.listing; same.locked = false; } }
      else rows.push(f);
    }
  }
  // A re-run started on a folder that is in neither list (forgotten meanwhile) is still listed.
  for (const s of runsStarted) {
    let found = false;
    for (const r of rows) if (r.name === s.name) { try { if (await r.handle.isSameEntry(s.handle)) { found = true; break; } } catch { /* gone */ } }
    if (found) continue;
    const row = { name: s.name, handle: s.handle, opened: 0, today: false };
    try { row.listing = await readListing(s.handle); } catch { row.listing = null; }
    rows.push(row);
  }
  // The hearings sheet, read once a look. Each hearing on its list is matched
  // to its case folder (hearingItems), and a folder so matched is shown on its
  // hearing's row, with its buttons; a Downloads folder matched that the list
  // did not hold joins `rows`, so its status and place in line are read too.
  const sheet = await loadSheet();
  const hv = await hearingItems(rows, sheet, dl, dlState, now);
  switchData = { hearings: sheet.hearings, items: hv.items, places: hv.places || [], sheetState: sheet.state };
  hv.briefing = dlState === "ok" && (sheet.hearings.length || undatedList().length) ? await readBriefing(dl) : { entries: [], at: 0, none: true };
  // The cases with no hearing date, each matched to its case folder as a
  // hearing is (the owner, 2026-12-21: "they should be matched with their
  // foulders in downloads").
  try { await syncUndatedTab(sheet, hv.briefing, now); } catch (e) { console.warn("No hearing date tab", e); }
  try { hv.undated = await undatedItems(rows, hv, dl, dlState, now); } catch (e) { console.warn("undated cases", e); hv.undated = []; }
  hv.items = [...hv.undated, ...(hv.items || [])];
  if (!hv.matched) hv.matched = new Set();
  switchData.items = hv.items;
  switchData.hearings = [...hv.undated.map((it) => it.hg), ...sheet.hearings];
  // A hearing the sheet gives no link: one from another row of its case, or
  // the calendar E-Court Suite read (fillEcourtLinks), for its eCourt button.
  hearingLib.fillEcourtLinks(sheet.hearings, hv.briefing && !hv.briefing.none ? hv.briefing.calendar : null);
  // The hearings for E-Court Suite to check on each case's Hearings tab (moved, off).
  // …and the cases added by number alone, for it to look up (undated-cases.js).
  sheetHearingsNow = sheet.state === "ok" ? sheet.hearings : null;
  if (dlState === "ok" && (sheet.state === "ok" || undatedList().length || sheetHearingsSaid)) { try { await writeSheetHearings(dl, sheetHearingsNow, now); } catch (e) { console.warn("sheet hearings", e); } }
  // The Claude extension's workflow runs (viewer/claude-runs.js).
  // Read either way (the eCourt link still names the case's chats); shown
  // only where Claude runs are not hidden.
  const runsRead = dlState === "ok" ? await readClaudeRuns(dl) : null;
  hv.runs = claudeHidden() ? null : runsRead;
  // The calendar E-Court Suite read, written into the sheet; a change made
  // reads the sheet again (the next pass).
  try { if (await syncCalendar(sheet, hv.briefing, now)) caseAgain = true; } catch (e) { console.warn("calendar", e); }
  // A new Opposition, Reply (or, the only motion on calendar, any filing)
  // posted since, and the case folder's PDFs not up (newFilingFlags).
  try { hv.newFiling = await newFilingFlags(hv, now); } catch (e) { console.warn("new filing", e); hv.newFiling = new Map(); }
  for (const r of rows) {
    r.status = r.listing ? caseLib.folderStatus(r.listing, now) : null;
    r.activity = Math.max(r.activity || 0, r.listing ? caseLib.lastActivity(r.listing) : 0);
    const start = runsStarted.length && !r.locked ? await runStartFor(r) : null;
    if (start) {
      const { status, keep } = caseLib.withRunStart(r.status, start.at, now, start.how);
      r.status = status;
      if (!keep) runsStarted.splice(runsStarted.indexOf(start), 1);
    }
  }
  // The Case folders list holds only the folders no hearing on the list is
  // matched to (the owner: "ideally this will never happen"); each still says
  // its hearing where the sheet has one, a past one.
  for (const r of rows) r.hearing = sheet.hearings.length ? hearingLib.hearingForPlace(sheet.hearings, placeOfRow(r), now) : null;
  // Each folder's eCourt page: the link given it here (folderLinks), else
  // its hearing's, else the one E-Court Suite read for its case number.
  {
    const flinks = await folderLinks();
    const refs = [];
    for (const r of rows) {
      r.caseNumber = hearingLib.caseNumbersIn(r.name).concat(listingNumbers(r.listing))[0] || "";
      r.ecourtUrl = ""; r.ecourtOwn = false;
      const i = flinks.length ? await folderLinkIndex(flinks, r.handle, r.name) : -1;
      if (i >= 0) { r.ecourtUrl = flinks[i].url; r.ecourtOwn = true; }
      else if (r.hearing && hearingLib.ecourtUrlOf(r.hearing)) r.ecourtUrl = hearingLib.ecourtUrlOf(r.hearing);
      else if (r.caseNumber) refs.push({ r, ref: { caseNumber: r.caseNumber, url: "" } });
    }
    if (refs.length) {
      hearingLib.fillEcourtLinks(sheet.hearings.concat(refs.map((x) => x.ref)), hv.briefing && !hv.briefing.none ? hv.briefing.calendar : null);
      for (const { r, ref } of refs) r.ecourtUrl = hearingLib.ecourtUrlOf(ref);
    }
  }
  await syncLine(rows, now);
  const line = caseLib.sortRows(rows).filter((r) => r.rank > 0);
  // …nor one whose hearing is marked done or off calendar (the owner: "cases
  // that are done and off don't need to be shown in the Case Folders rows"),
  // unless a run is going in it.
  // …nor, since 2026-12-11, one worked in since (case-folders.js
  // folderSettled): it vanished the moment its run finished.
  const settledMark = (r) => caseLib.folderSettled(r.hearing, r.status, r.activity, now);
  const shown = caseLib.sortRows(rows.filter((r) => !hv.matched.has(r) && !settledMark(r))).slice(0, CASE_ROWS_MAX);
  lineShown = line;
  rowsShown = [...shown, ...hv.matched];
  showDownloadsLink(dl, dlState);
  renderTree(dl, dlState);
  showFoldersList(hv.items);
  try { await renderHearings(sheet, hv, dlState, now, line); } catch (e) { console.warn(e); }
  // Hidden where every folder is on a hearing's row; listed as before where no sheet is linked.
  section.hidden = !shown.length && sheet.state !== "none";
  const head = section.querySelector("h2");
  if (head) head.textContent = sheet.state === "none" ? "Case folders" : "Case folders not on the hearings list";
  const say = shown.map((r) => {
    const st = r.locked ? { text: "Click to allow", title: "The browser wants your leave to read this folder again.", tone: "idle" }
        : caseLib.statusText(r.status, now);
    const where = [];
    if (r.today) where.push("In Downloads today");
    if (r.opened) where.push("Opened " + caseLib.whenText(r.opened, now));
    // A run going: when it started and how long it has gone (runningSub).
    if (st.sub) where.unshift(st.sub);
    // The case's hearing, off the hearings sheet.
    if (r.hearing) where.unshift(hearingWhen(r.hearing, now));
    return { r, st, where: where.join(" · ") };
  });
  // Redrawn only where something changed (the text of a row, Downloads' link).
  const sig = dlState + "\n" + say.map(({ r, st, where }) => [r.name, where, st.text, st.tone, r.rank || 0, prioTotal, r.status ? r.status.state : "", caseLib.hasShareLog(r.listing) ? 1 : 0, canOpenWord() ? caseLib.wordDocs(r.listing).join("/") : "", r.ecourtUrl || "", sheet.state].join("|")).join("\n");
  scheduleCaseRecheck();
  if (sig === caseShown) return;
  caseShown = sig;
  document.getElementById("case-clear").hidden = !rows.some((r) => r.opened);
  listEl.textContent = "";
  if (!say.length) {
    const p = document.createElement("p");
    p.className = "case-empty";
    p.textContent = dlState === "ok"
      ? "No case folder in Downloads today, and none opened here yet."
      : "Case folders you open here are listed with what PDF-Linker is doing in each" + (dlState === "none" ? " — and, once Downloads is linked, the ones downloaded today." : ".");
    listEl.appendChild(p);
    return;
  }
  for (const { r, st, where } of say) {
    const row = document.createElement("div");
    row.className = "case-row";
    const b = document.createElement("button");
    b.className = "recent-item case-item";
    b.innerHTML = `<span class="ri-icon">${icon("folder", { size: 18 })}</span><span class="ci-main"><span class="ci-name-line"><span class="ri-name"></span></span><span class="ci-where"></span></span><span class="ci-status"></span>`;
    b.querySelector(".ri-name").textContent = r.name;
    if (!r.locked && caseLib.showsLeaks(r.status)) b.querySelector(".ci-name-line").appendChild(leaksChip(() => b.click()));
    b.querySelector(".ci-where").textContent = where;
    const pill = b.querySelector(".ci-status");
    pill.textContent = st.text;
    pill.classList.add("tone-" + st.tone);
    pill.title = st.title || st.text;
    b.title = `Open ${r.name}, the whole case folder, in one reader` + (st.title ? ".\n" + st.title : "")
      + (sheet.state !== "none" ? `\nNo hearing on the list matched it (case numbers it carries: ${listingNumbers(r.listing).concat(hearingLib.caseNumbersIn(r.name)).filter((x, i, a) => a.indexOf(x) === i).join(", ") || "none"}).` : "");
    b.addEventListener("click", async () => {
      // Asked first, while the click still counts as one: a reader saves into the folder.
      if (!(await permitted(r.handle, "readwrite", true))) return;
      try { await openCaseFolder(r.handle, { inWindow: true }); }
      catch (e) { shellToast(`“${r.name}” could not be opened — it may have been moved or deleted.`, 5000); renderCaseFolders(); }
    });
    row.appendChild(b);
    caseDraggable(row, r);
    // A folder no hearing claims: its eCourt page (or a button to link
    // one), and Add to calendar where a hearings sheet is linked (the
    // owner, 2026-12-11: "it should give the option to add it to calendar
    // and to link the ecourt page for that case").
    if (!r.locked) {
      row.appendChild(folderEcourtButton(r));
      if (sheet.state === "ok") row.appendChild(addToCalendarButton(r));
    }
    for (const x of folderControls(r, line)) row.appendChild(x);
    listEl.appendChild(row);
  }
}

// ---- Home: a folder no hearing claims: its eCourt page, and Add to calendar ----
//
// The owner (2026-12-11), of a case folder in Downloads that is not on the
// hearings sheet: "it should give the option to add it to calendar and to
// link the ecourt page for that case". The link is kept with the folder's
// handle in the folders database (`places` → "folderLinks"); PDF+ has no
// network, so it is pasted in once, unless the folder's hearing or the
// calendar E-Court Suite read already gives one for its case number. Add to
// calendar writes one row into the hearings sheet (calendar-sync.js
// addCalendarRows, as the calendar sync writes its own), points that hearing
// at this folder (hearingLinks) and records the row as added (so it can be
// undone under Hearings) and as kept (so the calendar sync, which finds no
// such hearing on eCourt's agenda, does not mark it off).
let folderLinksSeen = null; // [{ name, handle, url, at }]
async function folderLinks() {
  if (!folderLinksSeen) {
    try { folderLinksSeen = ((await foldersTx("places", "readonly", (st) => st.get("folderLinks"))) || []).filter((l) => l && l.handle && l.handle.kind === "directory" && hearingLib.isWebLink(l.url)); }
    catch { folderLinksSeen = []; }
  }
  return folderLinksSeen;
}
async function folderLinkIndex(list, handle, name) {
  for (const [i, e] of list.entries()) {
    if (e.name !== name) continue;
    try { if (await e.handle.isSameEntry(handle)) return i; } catch { /* gone */ }
  }
  return -1;
}
/** Keep `url` as the folder's eCourt page; "" forgets it. */
async function setFolderLink(r, url) {
  const list = await folderLinks();
  const i = await folderLinkIndex(list, r.handle, r.name);
  if (i >= 0) list.splice(i, 1);
  if (url) list.push({ name: r.name, handle: r.handle, url, at: Date.now() });
  try { await foldersTx("places", "readwrite", (st) => st.put(list, "folderLinks")); }
  catch { shellToast("The link could not be kept: this browser is not storing anything for the app.", 6000); }
  caseShown = "";
}
/** The folder as openEcourt takes a hearing: its case, for the case's Chrome window. */
function folderCase(r) {
  return { caseNumber: r.caseNumber || "", caseName: r.name, url: r.ecourtUrl || "" };
}
function folderEcourtButton(r) {
  const b = document.createElement("button");
  b.className = "ci-ecourt";
  if (r.ecourtUrl) {
    b.title = `eCourt: open ${r.caseNumber || r.name} (${r.ecourtOwn ? "the link you gave this folder" : r.hearing && hearingLib.ecourtUrlOf(r.hearing) ? "its hearing's link in the hearings sheet" : "the link E-Court Suite read from eCourt's calendar"}). Right-click to change the link.`;
    iconise(b, "external", "eCourt");
    b.addEventListener("click", (e) => { e.stopPropagation(); openEcourt(folderCase(r)); });
    b.addEventListener("contextmenu", (e) => { e.preventDefault(); e.stopPropagation(); linkEcourtDialog(r); });
  } else {
    b.classList.add("ci-ecourt-link");
    b.title = `Link ${r.name}'s eCourt page: paste the case page's address once, and this row opens it`;
    iconise(b, "link", "Link eCourt page");
    b.addEventListener("click", (e) => { e.stopPropagation(); linkEcourtDialog(r); });
  }
  return b;
}
function addToCalendarButton(r) {
  const b = document.createElement("button");
  b.className = "ci-ecourt ci-cal-add";
  b.title = `Add to calendar: write ${r.name} into the hearings sheet under a hearing date`;
  iconise(b, "calendar-plus", "Add to calendar");
  b.addEventListener("click", (e) => { e.stopPropagation(); addToCalendarDialog(r); });
  return b;
}
/** A small form over Home: { dlg, form, say, close }; `fields` is [{ name, label, type, value, placeholder }]. */
function homeForm(title, note, fields, okText) {
  const dlg = document.createElement("dialog");
  dlg.className = "home-form-dialog";
  dlg.innerHTML = `<form method="dialog"><h3></h3><p class="hf-note"></p><div class="hf-fields"></div><p class="hf-say" role="alert"></p><div class="hf-actions"><button type="button" class="hf-extra" hidden></button><span class="hf-gap"></span><button type="button" class="hf-cancel">Cancel</button><button type="submit" class="hf-ok"></button></div></form>`;
  dlg.querySelector("h3").textContent = title;
  dlg.querySelector(".hf-note").textContent = note;
  dlg.querySelector(".hf-ok").textContent = okText;
  const box = dlg.querySelector(".hf-fields");
  for (const f of fields) {
    const lab = document.createElement("label");
    const sp = document.createElement("span");
    sp.textContent = f.label;
    let inp;
    if (f.type === "select") {
      inp = document.createElement("select");
      inp.name = f.name;
      for (const o of f.options || []) { const op = document.createElement("option"); op.value = o.value; op.textContent = o.label; inp.appendChild(op); }
      inp.value = f.value || "";
      lab.append(sp, inp);
      box.appendChild(lab);
      continue;
    }
    inp = document.createElement("input");
    inp.name = f.name; inp.type = f.type || "text"; inp.value = f.value || "";
    if (f.placeholder) inp.placeholder = f.placeholder;
    if (f.min) inp.min = f.min;
    inp.autocomplete = "off"; inp.spellcheck = false;
    lab.append(sp, inp);
    box.appendChild(lab);
  }
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.querySelector(".hf-cancel").addEventListener("click", close);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  document.body.appendChild(dlg);
  dlg.showModal();
  const form = dlg.querySelector("form");
  return { dlg, form, close, say: (t) => { dlg.querySelector(".hf-say").textContent = t; }, val: (n) => String(form.elements[n].value || "").trim() };
}
function linkEcourtDialog(r) {
  const f = homeForm(`eCourt page for ${r.name}`,
    "Open the case in eCourt, copy the page's address from Chrome, and paste it here. It is kept with this folder on this computer.",
    [{ name: "url", label: "eCourt address", type: "url", value: r.ecourtOwn ? r.ecourtUrl : "", placeholder: "https://civil.lacourt.org/…" }], "Link");
  if (r.ecourtOwn) {
    const x = f.dlg.querySelector(".hf-extra");
    x.hidden = false; x.textContent = "Remove link";
    x.addEventListener("click", async () => { await setFolderLink(r, ""); f.close(); renderCaseFolders(); });
  }
  f.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = f.val("url");
    if (!hearingLib.isEcourtLink(url)) { f.say("That is not an address on lacourt.org. Paste the case page's address from Chrome's address bar."); return; }
    await setFolderLink(r, url);
    f.close();
    shellToast(`${r.name} now opens its eCourt page from this row.`, 4000);
    renderCaseFolders();
  });
}
function addToCalendarDialog(r) {
  const today = caseLib.startOfDay(Date.now());
  const iso = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const f = homeForm(`Add ${r.name} to the calendar`,
    "A row for this case is written into the hearings sheet under the hearing date, and this folder becomes that hearing's case folder.",
    [{ name: "day", label: "Hearing date", type: "date", value: "", min: iso(today) },
      { name: "caseText", label: "Case (number and name)", value: hearingLib.caseTextOfFolder(r.name, r.caseNumber ? [r.caseNumber] : []) },
      { name: "motion", label: "Motion", value: "" },
      { name: "url", label: "eCourt address (optional)", type: "url", value: r.ecourtUrl || "", placeholder: "https://civil.lacourt.org/…" }], "Add");
  let busy = false;
  f.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const day = f.val("day"), caseText = f.val("caseText"), motion = f.val("motion"), url = f.val("url");
    if (!calLib) calLib = await import("./viewer/calendar-sync.js");
    const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? calLib.dayAt(day) : 0;
    if (!at) { f.say("Pick the hearing date."); return; }
    if (at < today) { f.say("That date has passed. Pick today or a later day."); return; }
    if (!caseText) { f.say("Say which case it is: its number and name."); return; }
    if (url && !hearingLib.isEcourtLink(url)) { f.say("The eCourt address is not one on lacourt.org. Fix it, or leave it empty."); return; }
    busy = true;
    try {
      const why = await addFolderToCalendar(r, { day, at, caseText, motion, url });
      if (why) { f.say(why); return; }
      f.close();
    } finally { busy = false; }
  });
}
/** Write the row; "" where done, else why not (said in the dialog, which stays up). */
async function addFolderToCalendar(r, { day, at, caseText, motion, url }) {
  const h = await sheetHandle();
  if (!h) return "No hearings sheet is linked. Link it under Home's settings first.";
  if (!(await permitted(h, "readwrite", true))) return `PDF+ may not write into ${h.name}.`;
  if (calBusy) return "The hearings sheet is being written just now. Press Add again in a moment.";
  const now = Date.now();
  const caseNumber = hearingLib.caseNumbersIn(caseText)[0] || hearingLib.caseNumberOfUrl(url) || "";
  const add = { day, at, motion, caseText, url, caseId: calLib.caseIdOfUrl(url), caseNumber };
  add.key = calLib.changeKey(day, add);
  calBusy = true;
  try {
    let bytes;
    try { bytes = await bytesOf(await h.getFile()); }
    catch (x) { return `${h.name} could not be read: ${(x && x.message) || x}.`; }
    let had;
    try { had = (await hearingLib.readHearings(bytes, now)).hearings; } catch { had = []; }
    if (had.some((x) => x.date === at && calLib.sameCase(x, add))) return `${h.name} already has this case on ${new Date(at).toLocaleDateString()}.`;
    const res = await calLib.addCalendarRows(bytes, [add], now);
    if (!res.placed.length) return `Not added: ${(res.refused[0] && res.refused[0].why) || "the sheet has no place for that day"}.`;
    const err = await writeSheetBytes(h, res.bytes);
    if (err) return `Not added: ${h.name} looks open in Excel. Close it and press Add again.`;
    const p = res.placed[0];
    const log = await calLogAll();
    log.push({ id: `${add.key}|added|${now}`, key: add.key, kind: "added", at: now, day, caseText, caseNumber, url, motion, manual: true, sheet: p.sheet, row: p.row, caseName: p.caseName, date: p.date });
    // Not on eCourt's agenda for all the sync knows: kept, so it is never marked off for that.
    log.push({ id: `${add.key}|kept|${now}`, key: add.key, kind: "kept", at: now, day, caseText, manual: true, cleared: true });
    await calLogSave();
  } finally { calBusy = false; }
  // The hearing's case folder is this one, whatever its name.
  const links = await hearingLinks();
  const key = linkKey({ caseNumber, caseName: caseText });
  for (let i = links.length - 1; i >= 0; i--) if (links[i].key === key) links.splice(i, 1);
  links.push({ key, handle: r.handle, at: now, caseName: caseText });
  await saveHearingLinks();
  if (url && url !== r.ecourtUrl) await setFolderLink(r, url);
  sheetSeen = null; hearingsShown = ""; caseShown = "";
  shellToast(`${caseText} is on the hearings sheet under ${new Date(at).toLocaleDateString()}. Undo is under Hearings.`, 7000);
  renderCaseFolders();
  return "";
}

/**
 * The badge a case folder with a LEAKS sheet carries by its name (the owner,
 * 2026-11-20: "Update the home screen to show whether there is a LEAKS SHEET
 * in the folder"): LEAKS.xlsx stands in the folder until no row needs a look.
 */
// A click on it opens the case folder in PDF+ (the owner, 2026-12-22: "make
// LEAKS a clickable button that opens the case folder in pdf+"), through the
// row's own opener, so the chip and the row can never open differently. It
// sits inside the row's button, so it is a role=button span and keeps its
// click to itself.
function leaksChip(open) {
  const chip = document.createElement("span");
  chip.className = "ci-leaks-chip" + (open ? " ci-leaks-go" : "");
  chip.textContent = "LEAKS";
  chip.setAttribute("aria-label", open ? "LEAKS sheet in the folder: open the case folder" : "LEAKS sheet in the folder");
  chip.title = "LEAKS.xlsx is in this case folder: PDF-Linker flagged values for you to answer in its Fix? column. It goes once no row needs a look."
    + (open ? "\nClick to open the case folder in PDF+." : "");
  if (open) {
    chip.setAttribute("role", "button");
    chip.tabIndex = 0;
    const go = (e) => { e.stopPropagation(); e.preventDefault(); open(); };
    chip.addEventListener("click", go);
    chip.addEventListener("dblclick", (e) => { e.stopPropagation(); e.preventDefault(); });
    chip.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
  }
  return chip;
}

/**
 * A row's buttons are icons, to leave the case name its room (the owner,
 * 2026-11-18: "the new Hearings section is too narrow, it basically only shows
 * the case number. Let's switch some of the buttons to icons"); each keeps its
 * name as its label and hover.
 */
function iconise(b, name, label, extra = "") {
  b.classList.add("ci-ico");
  b.innerHTML = icon(name, { size: 16 }) + extra;
  b.setAttribute("aria-label", label);
  if (!b.title) b.title = label;
  return b;
}

/**
 * A case folder's own buttons, wherever its row stands (the Case folders list,
 * or its hearing's row): Word, Log to share, Prioritize, Take over.
 */
function folderControls(r, line) {
  const out = [];
  if (r.locked) return out;
  if (canOpenWord() && caseLib.wordDocs(r.listing).length) out.push(wordButton(r));
  if (caseLib.hasShareLog(r.listing)) out.push(shareLogButton(r));
  if (r.listing) out.push(lineControls(r));
  if (r.status && r.status.state === "stalled") out.push(takeOverButton(r));
  return out;
}
/** What a folder's buttons say, for the redraw signatures. */
function folderControlsSig(r, line) {
  if (!r || r.locked) return r ? "locked" : "";
  return [r.rank || 0, prioTotal, caseLib.hasShareLog(r.listing) ? 1 : 0,
    canOpenWord() ? caseLib.wordDocs(r.listing).join("/") : "", r.status ? r.status.state : ""].join("/");
}
/** The Downloads link, in the Hearings heading: it serves both lists. */
function showDownloadsLink(dl, dlState) {
  setupNeeded("downloads", dlState !== "ok");
  const dlBtn = document.getElementById("case-downloads");
  if (!dlBtn) return;
  dlBtn.textContent = dlState === "none" ? "Link Downloads…" : dlState === "locked" ? "Allow Downloads" : "Change Downloads folder…";
  dlBtn.title = dlState === "none"
    ? "Point the app at your Downloads folder once: each hearing's case is looked for in it, and the case folders that come into it each day are listed"
    : dlState === "locked" ? "The browser wants your leave to read Downloads again" : `Case folders are read from ${dl.name}`;
}

// ---- Home: the briefing E-Court Suite reports --------------------------------
//
// The owner (2026-11-19): integrate Home "with e-court suite so that it can do
// updates on the status of oppositions and replies". The extension works each
// hearing's briefing out on its case page and on its day's agenda, and its
// native host writes it to BRIEFING_FILE in Downloads (hearing-sheet.js,
// "the briefing E-Court Suite reports"); Home reads it there each look, again
// only where its size or time moved, and shows each hearing's Motion,
// Opposition and Reply as the case page colours them. Opening a case in
// eCourt (the eCourt button), or its day's agenda, brings it up to date.
const BRIEFING_STALE_MS = 12 * 3600000;
let briefingSeen = null; // { key, entries, at }
async function readBriefing(dl) {
  let fh;
  try { fh = await dl.getFileHandle(hearingLib.BRIEFING_FILE); }
  catch { return { entries: [], at: 0, none: true }; }
  try {
    const f = await fh.getFile();
    const key = `${f.size}|${f.lastModified}`;
    if (!briefingSeen || briefingSeen.key !== key) {
      const parsed = hearingLib.parseBriefingFile(await f.text());
      briefingSeen = { key, entries: parsed.entries, refresh: parsed.refresh, calendar: parsed.calendar, cases: parsed.cases, at: f.lastModified };
    }
    return briefingSeen;
  } catch { return briefingSeen || { entries: [], at: 0, none: true }; }
}
// The sheet's rows a hearing's briefing is matched among (briefingsFor's
// `sameDay`): every upcoming row not off calendar, set by renderHearings.
let briefRows = null;
/** The briefing entries a hearing's row shows: one per motion set that day (hearing-sheet.js, briefingsFor). */
// A case with no hearing date has no briefing entry: its docket's rises
// alone (undatedDocketOf), so a new filing is flagged as on a hearing.
const briefingsOf = (hg, briefing) => (hg.undated ? undatedLib.docketEntry(undatedDocket, hg.caseNumber) : briefing && !briefing.none ? hearingLib.briefingsFor(hg, briefing.entries, briefRows) : []);
/**
 * The row's briefing column: chips, or a faint dash where the extension has
 * said nothing of the hearing yet. A case with more than one motion set that
 * day (one row, as Copy All writes it) shows one line of chips a motion, each
 * led by the motion's tag, as the case page works each up apart.
 */
function briefingCell(hg, briefing, now) {
  const cell = document.createElement("span");
  cell.className = "ci-brief";
  if (hg.mark === "off") return cell;
  const reported = briefingsOf(hg, briefing);
  // Nothing reported: the due dates worked out from the hearing day
  // (deadlines.js), drawn plain and dotted, which need no file at all.
  const computed = reported.length ? [] : hearingLib.computedBriefingsFor(hg);
  const list = reported.length ? reported : computed;
  if (computed.length) cell.classList.add("computed");
  if (!list.length) {
    if (briefing && !briefing.none && hg.caseNumber && hg.mark !== "done") {
      cell.classList.add("none");
      cell.textContent = "—";
      cell.title = "E-Court Suite has not reported this hearing's briefing yet. Its hourly refresh (weekdays, 8 AM to 6 PM, while an eCourt tab is open in Chrome) reads every upcoming hearing on the sheet that has its eCourt link; Refresh from eCourt, above, runs it now.";
    }
    return cell;
  }
  const multi = list.length > 1;
  if (multi) cell.classList.add("multi");
  const lines = [];
  // One cell a paper, under the Mot, Opp and Rep column heads (the owner's
  // spec, 2026-12-18): every date the DUE date, the mark saying what
  // happened, and a box only round a paper missing or uncertain — "✓ 12/8"
  // green, "12/8" not due yet, "? 12/8" dashed (not posted yet), "! 12/8" or
  // "✗ 12/8" solid red, "! 12/8" solid amber (late unless personally served),
  // "~12/8" worked out by PDF+, "–" none expected. An OSC's chips, and the
  // chip naming a motion to vacate or an OSC set against it, keep their look
  // across the three.
  const span = (cls, kids, title) => {
    const x = document.createElement("span");
    x.className = cls;
    if (title) x.title = title;
    for (const k of kids) x.appendChild(k);
    cell.appendChild(x);
    return x;
  };
  const chipEl = (ch, title) => {
    const chip = document.createElement("span");
    chip.className = "ci-chip st-" + ch.state;
    const top = document.createElement("span");
    top.className = "cc-label";
    top.textContent = ch.label + (ch.mark ? " " + ch.mark : "");
    chip.appendChild(top);
    if (ch.due) {
      const due = document.createElement("span");
      due.className = "cc-due";
      due.textContent = ch.due;
      chip.appendChild(due);
      chip.classList.add("has-due");
    }
    chip.title = title;
    return chip;
  };
  for (const entry of list) {
    const asOf = entry.computed
      ? `Worked out by PDF+ from the hearing date under ${entry.rule}. E-Court Suite has not reported this hearing yet; once it does, its own dates and what is on file show here (Refresh from eCourt, above, asks it now).`
      : `Last updated ${caseLib.whenText(entry.at, now)} by E-Court Suite, which reads it again every few hours on its own (Refresh from eCourt, above, does it now).`;
    const stale = !entry.computed && now - entry.at > BRIEFING_STALE_MS;
    const lead = multi && entry.motionType ? entry.motionType + " — " : "";
    if (multi) {
      const tag = document.createElement("span");
      tag.textContent = hearingLib.motionTag(entry.motionType);
      span("ci-brief-tag" + (stale ? " stale" : ""), [tag], entry.motionType || "");
    }
    const chips = hearingLib.briefingChips(entry);
    if (entry.kind === "osc") {
      span("ci-brief-wide" + (stale ? " stale" : ""), chips.map((ch) => chipEl(ch, lead + ch.title + "\n" + asOf)));
    } else {
      for (const label of ["Mot", "Opp", "Rep"]) {
        const ch = chips.find((c) => c.label === label);
        const x = document.createElement("span");
        if (!ch) {
          x.className = "bc bc-none";
          x.textContent = "–";
          x.title = `${{ Mot: "Motion", Opp: "Opposition", Rep: "Reply" }[label]}: none expected`;
          cell.appendChild(x);
          continue;
        }
        const due = String(ch.due || "").replace(/^Due\s+/, "");
        x.className = "bc st-" + ch.state + (ch.computed ? " computed" : "") + (stale ? " stale" : "");
        // A thin space after the mark: ✓ and ✗ are wide, and the cell is 62px.
        x.textContent = ch.computed ? `~${due || "?"}` : [ch.mark, due].filter(Boolean).join("\u2009") || "·";
        x.title = lead + ch.title + "\n" + asOf;
        cell.appendChild(x);
      }
      const extra = chips.filter((c) => !["Mot", "Opp", "Rep"].includes(c.label));
      if (extra.length) span("ci-brief-wide", extra.map((ch) => chipEl(ch, lead + ch.title)));
    }
    lines.push((multi && entry.motionType ? entry.motionType + ": " : "") + (entry.text || (entry.computed ? chips.map((c) => `${c.label} ${c.due.toLowerCase()}`).join(", ") : "")) + "\n" + asOf);
  }
  cell.title = lines.join("\n\n");
  if (computed.length) return cell;
  // When it was last brought up to date, first in the hover (the owner,
  // 2026-11-20: "It should also show the time of most recent update" … "It
  // doesn't need to be in the row, just visible on hover over the briefing"):
  // the oldest of the row's motions, so it never claims more than every chip has.
  const at = Math.min(...list.map((e) => e.at || 0));
  // …and what E-Court Suite's own refresh last did, which says why an update
  // is old (the owner: "it is saying yesterday, which is inaccurate").
  const rs = briefing.refresh ? hearingLib.refreshText(briefing.refresh, now) : null;
  const refreshLine = rs ? `E-Court Suite's background refresh: ${rs.text}${rs.title ? " — " + rs.title : ""}` : "E-Court Suite's background refresh has not reported running (it needs E-Court Suite 3.49.30 or later, reloaded, and an eCourt tab open in Chrome, weekdays 8 AM to 6 PM).";
  if (at) cell.title = `Last updated ${caseLib.whenText(at, now)}\n${refreshLine}\n\n` + cell.title;
  return cell;
}
/** What the row's briefing column draws: E-Court Suite's entries, else the dates worked out from the hearing day. */
const briefShown = (hg, briefing) => {
  if (hg.mark === "off" || hg.undated) return [];
  const reported = briefingsOf(hg, briefing);
  return reported.length ? reported : hearingLib.computedBriefingsFor(hg);
};
const briefingLate = (hg, briefing) => hearingLib.hasLatePaper(briefingsOf(hg, briefing));
// A motion that expects no briefing (hearing-sheet.js, noBriefingExpected) is
// not counted for an opposition or reply "Not Filed" while none is on file.
const briefingMissing = (hg, briefing) => briefingsOf(hg, briefing).some((e) => {
  const quiet = hearingLib.noBriefingExpected(e.motionType) && !(e.opp && e.opp.filed != null);
  return ["motion", "opp", "reply"].some((k) => (!quiet || k === "motion") && e[k] && e[k].note === "Not Filed");
});

// ---- Home: motions with no briefing expected ---------------------------------
//
// The owner's spec (2026-12-18): a minor's compromise, a transfer of payment
// rights and a good faith settlement count as ready from the start, and their
// Opp and Rep show a dash while no opposition is on file. The types beyond a
// minor's compromise are phrases, one a line, in Home's settings menu
// ("Motions with no briefing expected…"), kept in localStorage; an empty list
// is allowed (a minor's compromise still counts). PDF+ only: E-Court Suite's
// case pages mark these papers their own way.
function noBriefingPhrases() {
  let text = null;
  try { text = localStorage.getItem(hearingLib.NO_BRIEFING_KEY); } catch { text = null; }
  return hearingLib.parseNoBriefing(text);
}
async function editNoBriefing() {
  if (!hearingLib) hearingLib = await import("./viewer/hearing-sheet.js");
  if (document.querySelector(".no-briefing-dialog")) return;
  const dlg = document.createElement("dialog");
  dlg.className = "no-briefing-dialog";
  dlg.innerHTML = `<h3 class="sl-title">Motions with no briefing expected</h3>
    <p class="sl-note">A motion whose type contains one of these phrases counts as ready from the start, and shows a dash for its opposition and reply while none is on file. One phrase a line; capitals, spaces and punctuation are ignored. A minor's compromise always counts, with or without the list. E-Court Suite's own case pages are not changed.</p>
    <textarea class="nb-text" rows="6" spellcheck="false" aria-label="Phrases, one a line"></textarea>
    <div class="sl-actions"><button type="button" class="nb-reset">Start again from the three</button><span class="nb-gap"></span><button type="button" class="nb-cancel">Cancel</button><button type="button" class="nb-save mb-go">Save</button></div>`;
  const ta = dlg.querySelector(".nb-text");
  ta.value = noBriefingPhrases().join("\n");
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.querySelector(".nb-reset").addEventListener("click", () => { ta.value = hearingLib.NO_BRIEFING_DEFAULT.join("\n"); ta.focus(); });
  dlg.querySelector(".nb-cancel").addEventListener("click", close);
  dlg.querySelector(".nb-save").addEventListener("click", () => {
    const list = hearingLib.parseNoBriefing(ta.value);
    try { localStorage.setItem(hearingLib.NO_BRIEFING_KEY, list.join("\n")); }
    catch { shellToast("The list could not be kept: this computer's storage for PDF+ is full.", 6000); return; }
    close();
    hearingsShown = "";
    renderCaseFolders();
  });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  document.body.appendChild(dlg);
  dlg.showModal();
  ta.focus();
}
document.getElementById("no-briefing-edit")?.addEventListener("click", () => {
  document.getElementById("home-settings-menu")?.setAttribute("hidden", "");
  document.getElementById("home-settings")?.setAttribute("aria-expanded", "false");
  editNoBriefing();
});

// ---- Home: download the new filing ------------------------------------------
//
// The owner (2026-11-24): a flag "when the number of PDFs does not increase
// following the posting of the Opposition or Reply that were not previously
// posted on E-Court", and, where no other hearing is pending, "even broader,
// so that I can capture other types of later filings that might affect that
// hearing". E-Court Suite stamps when each paper first appeared
// (hearing-sheet.js, newPostings); Home keeps each case folder's PDF count
// over time (`pdfCountLog` in the places store, by folder name) and flags a
// hearing whose folder holds no more PDFs than it did when the paper
// appeared (newFilingFlag), and only where the paper appeared after the
// folder's first PDF-Linker run (the owner, 2026-12-07). Once shown, the tag stays until it is clicked
// (the owner, 2026-12-01: "the new filing button should open ecourt when
// clicked, and only then disappear"): a PDF added to the folder no longer
// clears it (`newFilingShown`, by hearing, keeps the flag shown), and a click
// opens the case's eCourt page and settles it (`newFilingSettled`, by
// hearing), so it does not come back. A flag answered before it was ever
// shown settles quietly, as before.
let pdfCountLogs = null;  // { folder name: [{ at, count }] }
let filingSettled = null; // { hearing key: at }
let filingShown = null;   // { hearing key: { at, flag } }: shown and not yet clicked
const PDF_LOG_KEEP_MS = 45 * 86400000;
const filingKey = (hg) => `${hg.caseNumber || hg.caseName}|${hg.date || hg.dateText || ""}`;
const pdfCount = (listing) => ((listing && listing.files) || []).filter((f) => /\.pdf$/i.test(f.name)).length;
// When the folder's first PDF-Linker run began: the first "Run started for
// folder:" line of its pdf_linker.log, which every run appends to. The owner
// (2026-12-07): "base it on when the first run ran. I don't want an update
// that there is a new document Dince december 1st when I just downloaded the
// documents today". Asked only for a folder with a flag to decide; 0 where
// there is no log or no such line near its top (then nothing is left out:
// "better to over warn than under warn").
const FIRST_RUN_SCAN = 256 * 1024;
const firstRunSeen = new Map(); // folder name → { size, start }
async function firstRunOf(r) {
  const logFile = ((r.listing && r.listing.files) || []).find((f) => f.name.toLowerCase() === "pdf_linker.log");
  if (!r.handle || !logFile) return 0;
  try {
    const file = await (await r.handle.getFileHandle(logFile.name)).getFile();
    const was = firstRunSeen.get(r.name);
    // The log only grows; one that shrank is a new log.
    if (was && was.start && file.size >= was.size) return was.start;
    const start = caseLib.firstRunStart(await file.slice(0, FIRST_RUN_SCAN).text());
    firstRunSeen.set(r.name, { size: file.size, start });
    return start;
  } catch { return 0; }
}
async function newFilingFlags(hv, now) {
  const out = new Map();
  if (!pdfCountLogs) { try { pdfCountLogs = (await foldersTx("places", "readonly", (st) => st.get("pdfCountLog"))) || {}; } catch { pdfCountLogs = {}; } }
  if (!filingSettled) { try { filingSettled = (await foldersTx("places", "readonly", (st) => st.get("newFilingSettled"))) || {}; } catch { filingSettled = {}; } }
  if (!filingShown) { try { filingShown = (await foldersTx("places", "readonly", (st) => st.get("newFilingShown"))) || {}; } catch { filingShown = {}; } }
  briefRows = (hv.all || []).filter((h) => h.mark !== "off");
  let logsMoved = false, settledMoved = false, shownMoved = false;
  const logged = new Set();
  for (const it of hv.items || []) {
    const { hg, r } = it;
    if (!r || r.locked || !r.listing) continue;
    if (!logged.has(r.name)) {
      logged.add(r.name);
      const was = pdfCountLogs[r.name] || [];
      const next = hearingLib.logPdfCount(was, pdfCount(r.listing), now, PDF_LOG_KEEP_MS);
      if (next.length !== was.length || (next[next.length - 1] || {}).at !== (was[was.length - 1] || {}).at) { pdfCountLogs[r.name] = next; logsMoved = true; }
    }
    if (hg.mark) continue;
    const key = filingKey(hg);
    let flag = hearingLib.newFilingFlag(briefingsOf(hg, hv.briefing), pdfCountLogs[r.name], filingSettled[key] || 0);
    let shown = filingShown[key];
    if ((shown && shown.flag) || (flag && !flag.settled)) {
      const firstRun = await firstRunOf(r);
      if (firstRun && flag && !flag.settled) {
        flag = hearingLib.newFilingFlag(briefingsOf(hg, hv.briefing), pdfCountLogs[r.name], filingSettled[key] || 0, firstRun);
        // Every posting from before the first run: answered, and kept so.
        if (!flag) { filingSettled[key] = Math.max(filingSettled[key] || 0, firstRun); settledMoved = true; }
      }
      // A flag kept from before this rule, for a paper that appeared before the first run: dropped.
      if (firstRun && shown && shown.flag && shown.flag.since <= firstRun) {
        delete filingShown[key]; shownMoved = true; shown = null;
        filingSettled[key] = Math.max(filingSettled[key] || 0, firstRun); settledMoved = true;
      }
    }
    // Shown and not clicked: it stays, the folder's count now as it is.
    if (shown && shown.flag && (!flag || flag.settled)) {
      out.set(it, { ...shown.flag, now: pdfCount(r.listing), missing: 0 });
      continue;
    }
    if (!flag) continue;
    if (flag.settled) { filingSettled[key] = flag.settled; settledMoved = true; continue; }
    out.set(it, flag);
    if (!shown || JSON.stringify(shown.flag) !== JSON.stringify(flag)) { filingShown[key] = { at: now, flag }; shownMoved = true; }
  }
  if (logsMoved) {
    for (const [k, log] of Object.entries(pdfCountLogs)) if (!log.length || now - log[log.length - 1].at > PDF_LOG_KEEP_MS) delete pdfCountLogs[k];
    try { await foldersTx("places", "readwrite", (st) => st.put(pdfCountLogs, "pdfCountLog")); } catch { /* kept for this session only */ }
  }
  if (settledMoved) await saveFilingSettled(now);
  if (shownMoved) await saveFilingShown(now);
  return out;
}
async function saveFilingShown(now) {
  for (const [k, v] of Object.entries(filingShown || {})) if (!v || now - (v.at || 0) > PDF_LOG_KEEP_MS) delete filingShown[k];
  try { await foldersTx("places", "readwrite", (st) => st.put(filingShown, "newFilingShown")); } catch { /* kept for this session only */ }
}
async function saveFilingSettled(now) {
  for (const [k, at] of Object.entries(filingSettled || {})) if (now - at > PDF_LOG_KEEP_MS) delete filingSettled[k];
  try { await foldersTx("places", "readwrite", (st) => st.put(filingSettled, "newFilingSettled")); } catch { /* kept for this session only */ }
}
/** The flag on a hearing's name line: what was posted, the PDFs then and now; a click opens the case in eCourt and clears it. */
function newFilingChip(hg, flag, now) {
  const chip = document.createElement("span");
  chip.className = "ci-newfiling-chip";
  chip.setAttribute("role", "button");
  chip.innerHTML = icon("download", { size: 12, stroke: 2.4 });
  const words = document.createElement("span");
  words.textContent = "New " + flag.short.join(", ");
  chip.appendChild(words);
  const list = flag.what.slice(0, 8);
  chip.title = `Posted on eCourt since ${caseLib.whenText(flag.since, now)}:\n` + list.map((w) => "• " + w).join("\n")
    + (flag.what.length > list.length ? `\n• …and ${flag.what.length - list.length} more` : "")
    + `\n\nThe case folder held ${flag.before} PDF${flag.before === 1 ? "" : "s"} then and holds ${flag.now} now`
    + (flag.missing > 0 ? `: ${flag.missing === 1 ? "one" : flag.missing} short.` : ".")
    + (hearingLib.ecourtUrlOf(hg) ? "\nClick to open the case in eCourt; the tag clears then." : "\nClick to clear (this hearing has no eCourt link).");
  chip.setAttribute("aria-label", "New filing to download: " + flag.what.join(", "));
  chip.addEventListener("click", async (e) => {
    e.stopPropagation();
    e.preventDefault();
    openEcourt(hg);
    const key = filingKey(hg);
    filingSettled[key] = Date.now();
    if (filingShown && filingShown[key]) { delete filingShown[key]; await saveFilingShown(Date.now()); }
    await saveFilingSettled(Date.now());
    chip.remove();
    hearingsShown = "";
    renderCaseFolders();
  });
  return chip;
}

// Refresh from eCourt: E-Court Suite reads the next ten court days at once
// (its service worker, "The background refresh"). Home cannot reach eCourt,
// so it opens an eCourt page the extension knows (REFRESH_URL) in Chrome; the
// extension runs the check in that tab and closes it when done, or leaves it
// open where eCourt wants a sign-in. The file says how it went.
const REFRESH_URL = "https://civil.lacourt.org/#lac-refresh-briefing";
// One button for both (the owner, 2026-12-21: "consolidate the two ecourt
// buttons using the newer refresh logo version"): ⟳ eCourt. The refresh
// looks up the cases with no hearing date too (E-Court Suite injects its
// lookup with every refresh, forced on this one), once the list is written
// beside the sheet's hearings; with no hearing on the sheet, the lookup page
// alone is opened.
document.getElementById("briefing-refresh")?.addEventListener("click", async () => {
  if (!sheetHearingsNow || !sheetHearingsNow.length) {
    if (await askLookup()) shellToast("E-Court Suite is looking the cases up on eCourt in Chrome. Home shows them as soon as it is done.", 6000);
    return;
  }
  if (undatedList().length) {
    try { const dl = await downloadsDir(); if (dl && (await permitted(dl, "readwrite", true))) await writeSheetHearings(dl, sheetHearingsNow, Date.now()); }
    catch (e) { console.warn("sheet hearings", e); }
  }
  window.open(REFRESH_URL, "_blank", "noopener");
  // A notice of calendar changes needs the leave to show one; a click is when to ask.
  try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {}); } catch { /* none */ }
  shellToast(`E-Court Suite is reading eCourt in Chrome: the next ten court days' calendar, and the briefing${undatedList().length ? ", and the cases with no hearing date" : ""}. Home shows it as soon as it is done.`, 6000);
});

// ---- Home: cases with no hearing date ---------------------------------------
//
// The owner (2026-12-18): "Add the ability to add a case by case number,
// these are for when tings don't have ahearing date, usually a minor's
// compromise application or good faith settlement application. It should
// then pull the case info from ecourt by searching for that case number."
// Add case (by Refresh from eCourt) takes the number; the list is kept on
// this computer and handed to E-Court Suite with the sheet's hearings
// (writeSheetHearings), which finds the case in eCourt and reports its name,
// the petition or application, any opposition and reply since, and a hearing
// if one has been set (viewer/undated-cases.js). The list stands under the
// hearings, "No hearing date".
const undatedList = () => { try { return undatedLib.parseList(localStorage.getItem(undatedLib.UNDATED_KEY)); } catch { return []; } };
function saveUndated(list, { ask = true } = {}) {
  try { localStorage.setItem(undatedLib.UNDATED_KEY, JSON.stringify(list)); } catch { /* full: kept for this look only */ }
  hearingsShown = "";
  // The leave to write the list into the workbook's tab, asked while the
  // click that changed it still counts (syncUndatedTab writes it at the look).
  if (ask) sheetHandle().then((h) => (h ? permitted(h, "readwrite", true) : false)).then((ok) => { if (ok) renderCaseFolders(); }).catch(() => {});
}
// What eCourt last said of each case, kept with the list, so a case marked
// done keeps its name and papers though E-Court Suite no longer reports it
// (undated-cases.js rememberLookups).
const UNDATED_LOOKUPS_KEY = "pdfplusUndatedLookups";
let undatedKept = null;
function keptLookups() {
  if (!undatedKept) { try { undatedKept = JSON.parse(localStorage.getItem(UNDATED_LOOKUPS_KEY) || "{}") || {}; } catch { undatedKept = {}; } }
  return undatedKept;
}
/** Each listed case's answer from eCourt, by number: the briefing file's, else the one kept. */
function undatedLookups(briefing) {
  const kept = keptLookups();
  const { lookups, moved } = undatedLib.rememberLookups(kept, undatedList(), undatedLib.lookupsOf(briefing && !briefing.none ? briefing : null));
  if (moved) { try { localStorage.setItem(UNDATED_LOOKUPS_KEY, JSON.stringify(kept)); } catch { /* kept for this session */ } }
  return lookups;
}
/** Hand the list to E-Court Suite and have it look the cases up now (an eCourt page it knows, in Chrome). */
async function askLookup() {
  const dl = await downloadsDir();
  if (!dl || !(await permitted(dl, "readwrite", true))) {
    shellToast("Link Downloads first: E-Court Suite reads the case numbers from a file there.", 6000);
    return false;
  }
  try { await writeSheetHearings(dl, sheetHearingsNow, Date.now()); }
  catch (e) { shellToast(`The case list could not be written to Downloads: ${(e && e.message) || e}`, 7000); return false; }
  window.open(undatedLib.LOOKUP_URL, "_blank", "noopener");
  return true;
}
// An Other case's motion, described or changed.
function undatedMotionDialog(c) {
  const f = homeForm(`Motion in ${c.caseNumber}`, "Describe the motion, as you would on the hearings sheet.",
    [{ name: "motion", label: "Motion", value: c.motion || "", placeholder: "e.g. Petition for writ of mandate" }], "Save");
  f.form.elements.motion.select();
  f.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const m = undatedLib.motionText(f.val("motion"));
    saveUndated(undatedList().map((x) => {
      if (x.caseNumber !== c.caseNumber) return x;
      const y = Object.assign({}, x);
      if (m) y.motion = m; else delete y.motion;
      return y;
    }));
    f.close();
    renderCaseFolders();
  });
}
function addUndatedDialog() {
  const f = homeForm("Add a case with no hearing date",
    "Type the case number. E-Court Suite looks the case up on eCourt (in Chrome, with your eCourt sign-in) and brings back its name, the petition or application, and any opposition or reply filed since.",
    [{ name: "caseNumber", label: "Case number", value: "", placeholder: "24STCV01234" },
      { name: "kind", label: "Waiting on", type: "select", value: "minor", options: undatedLib.KINDS.map((k) => ({ value: k.id, label: k.label })) },
      { name: "motion", label: "Motion", value: "", placeholder: "e.g. Petition for writ of mandate" },
      { name: "url", label: "eCourt address (optional, if the search misses it)", type: "url", value: "", placeholder: "https://civil.lacourt.org/ecourt/ecms/case?id=…" }], "Add");
  // The motion is asked only for Other (the owner, 2026-12-21: "It should let
  // me describe the motion when not set for a hearing and it is \"other\"").
  const motionBox = f.form.elements.motion.closest("label");
  const kindSel = f.form.elements.kind;
  const showMotion = () => { motionBox.hidden = kindSel.value !== ""; };
  kindSel.addEventListener("change", () => { showMotion(); if (!motionBox.hidden) f.form.elements.motion.focus(); });
  showMotion();
  f.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = undatedLib.addCase(undatedList(), { caseNumber: f.val("caseNumber"), kind: f.val("kind"), url: f.val("url"), motion: f.val("motion") });
    if (res.error) { f.say(res.error); return; }
    saveUndated(res.list);
    f.close();
    const n = res.list[res.list.length - 1].caseNumber;
    if (await askLookup()) shellToast(`${n} is on Home under No hearing date. E-Court Suite is looking it up on eCourt in Chrome.`, 6000);
    renderCaseFolders();
  });
}
document.getElementById("undated-add")?.addEventListener("click", addUndatedDialog);
function linkUndatedDialog(c) {
  const f = homeForm(`eCourt page for ${c.caseNumber}`,
    "Open the case in eCourt, copy the page's address from Chrome, and paste it here. E-Court Suite then reads the case from that page instead of searching.",
    [{ name: "url", label: "eCourt address", type: "url", value: c.url || "", placeholder: "https://civil.lacourt.org/ecourt/ecms/case?id=…" }], "Link");
  f.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = undatedLib.ecourtLink(f.val("url"));
    if (!url) { f.say("That address is not on eCourt (lacourt.org). Copy it from Chrome's address bar on the case's page."); return; }
    saveUndated(undatedList().map((x) => (x.caseNumber === c.caseNumber ? Object.assign({}, x, { url }) : x)));
    f.close();
    await askLookup();
    renderCaseFolders();
  });
}
/** Change one case on the list (`patch`, a key set to undefined taken off) and draw Home again. */
function patchUndated(caseNumber, patch) {
  saveUndated(undatedList().map((x) => {
    if (x.caseNumber !== caseNumber) return x;
    const y = Object.assign({}, x, patch);
    for (const k of Object.keys(patch)) if (patch[k] === undefined || patch[k] === "") delete y[k];
    return y;
  }));
  renderCaseFolders();
}
/** A case with no hearing date's Done and Remove, at the right end of its buttons. */
function undatedEndButtons(hg) {
  const c = hg.undated;
  const doneBtn = document.createElement("button");
  doneBtn.className = "ci-done uc-done" + (c.done ? " on" : "");
  iconise(doneBtn, "check", c.done ? "Not done" : "Done");
  doneBtn.title = c.done ? "Back on the list: E-Court Suite looks it up again" : "Done: marked done, no longer looked up on eCourt, and its email subject copied";
  doneBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const copied = c.done ? "" : await copySubject(hg);
    patchUndated(c.caseNumber, { done: c.done ? undefined : Date.now() });
    if (copied) shellToast(copied, 6000);
  });
  const rm = document.createElement("button");
  rm.className = "ci-cal uc-remove";
  iconise(rm, "x", "Remove");
  rm.title = `Take ${c.caseNumber} off the list`;
  rm.addEventListener("click", (e) => {
    e.stopPropagation();
    saveUndated(undatedList().filter((x) => x.caseNumber !== c.caseNumber));
    renderCaseFolders();
    shellToast(`${c.caseNumber} taken off the list.`, 5000);
  });
  return [doneBtn, rm];
}
/**
 * A case with no hearing date's Mot, Opp and Rep cells, as a hearing's read
 * (undated-cases.js briefCells: the papers' filed dates, and a good faith
 * settlement's contest period, "~" while it runs).
 */
function undatedBriefCell(hg, now) {
  const cell = document.createElement("span");
  cell.className = "ci-brief uc-brief";
  const cells = undatedLib.briefCells(hg.lookup, hg.undated.kind, now);
  for (const c of cells) {
    const x = document.createElement("span");
    x.className = (c.state ? "bc st-" + c.state : "bc bc-none") + (c.computed ? " computed" : "");
    x.textContent = c.text;
    x.title = c.title;
    cell.appendChild(x);
  }
  if (hg.view && hg.view.at) cell.title = `Read from eCourt ${caseLib.whenText(hg.view.at, now)}`;
  return cell;
}

// ---- Home: the sidebar's foot, and Check for updates ------------------------
//
// The owner (2026-11-19): "move the check for updates to the bottom left
// corner. same with the app files: and how Home works". Then (2026-12-18),
// once the Folders sidebar came to be hidden most of the time and its foot
// sat under the hearings: "move the check for updates button to the top so I
// don't have to scroll down looking for it". PDF+'s shim makes its version,
// Check for updates and App files (.pdfplus-about); they stand in
// #home-updates, at the top of Home's work area, moved there from wherever an
// older shim put them (#home-foot, or the end of Home's main column). How
// Home's lists work stays in the foot (#home-foot), which opens it as a panel.
//
// Then (same day) the line it made at the top cost the hearing list 50px,
// and the owner: "change check for updates into a [simple] icon next to the
// dark/light mode button, and move all the appfiles stuff back down to the
// bottom". So Check for updates is an icon by the theme button
// (#strip-updates, with Home's strip tools) that presses the shim's own
// .pa-check, the version on its hover and what the check says in a toast.
// The shim's box (version, app files) stands in the foot again, its own
// Check for updates link hidden there; only while a release found shows its
// card (.pa-update) is the box moved to #home-updates at the top of Home,
// where nothing but the card shows, and it goes back to the foot when the
// card closes. The box is moved whole, never taken apart: the shim finds its
// parts inside it.
//
// Then (2026-12-21): the card showed at Home's top left, across the window
// from the icon, and the owner: "it should be closer to the button i just
// clicked". So #home-updates is a popup under #strip-updates (placeUpdates,
// right edges lined up), closed by Esc or a click outside it, except while
// the update downloads, installs or counts down to its restart; the icon
// opens it again.
function footAbout() {
  const foot = document.getElementById("home-foot");
  const top = document.getElementById("home-updates");
  const box = document.querySelector(".pdfplus-about");
  if (box) {
    const card = box.querySelector(".pa-update");
    const want = card && !card.hidden && top ? top : foot;
    if (want && box.parentElement !== want) {
      if (want === foot) foot.insertBefore(box, foot.firstChild); else top.appendChild(box);
      if (want === top) top.classList.remove("dismissed");
    }
  }
  placeUpdates();
  syncUpdates();
}
// The card's popup, under the Check for updates icon, its right edge lined up
// with the icon's (CSS keeps a place near the top right if the icon is hidden).
function placeUpdates() {
  const top = document.getElementById("home-updates");
  const btn = document.getElementById("strip-updates");
  if (!top || !top.firstElementChild) return;
  const r = btn && !btn.hidden ? btn.getBoundingClientRect() : null;
  if (!r || !r.width) { top.style.top = top.style.right = ""; return; }
  top.style.top = `${Math.round(r.bottom + 6)}px`;
  top.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
}
// Not while the update downloads, installs or counts down to its restart: the
// card holds its Cancel.
function updatesBusy() {
  const get = document.querySelector("#home-updates .pa-get");
  return !!get && (get.disabled || /^Restarting/.test(get.textContent || ""));
}
function dismissUpdates() {
  const top = document.getElementById("home-updates");
  if (top && top.firstElementChild && !updatesBusy()) top.classList.add("dismissed");
}
window.addEventListener("resize", placeUpdates);
document.addEventListener("keydown", (e) => {
  const top = document.getElementById("home-updates");
  if (e.key === "Escape" && top && top.firstElementChild && !top.classList.contains("dismissed")) dismissUpdates();
});
document.addEventListener("mousedown", (e) => {
  const top = document.getElementById("home-updates");
  const btn = document.getElementById("strip-updates");
  if (!top || top.contains(e.target) || (btn && btn.contains(e.target))) return;
  dismissUpdates();
});
let updatesObserved = null, updatesSaid = "";
function syncUpdates() {
  const btn = document.getElementById("strip-updates");
  const box = document.querySelector(".pdfplus-about");
  if (btn) btn.hidden = !box;
  if (!box) return;
  if (updatesObserved !== box) {
    updatesObserved = box;
    // The card opening or closing moves the box (footAbout).
    new MutationObserver(footAbout).observe(box, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden", "disabled"] });
  }
  const check = box.querySelector(".pa-check");
  const version = (box.querySelector(".pa-version")?.textContent || "PDF+").trim();
  const said = (box.querySelector(".pa-status")?.textContent || "").trim();
  if (btn) {
    btn.disabled = !!(check && check.disabled);
    btn.classList.toggle("busy", said === "Checking…");
    btn.title = `Check for updates (${version}): asks GitHub for the newest PDF+ release. Nothing else is sent, and nothing is asked until you click.`;
  }
  if (said !== updatesSaid) { updatesSaid = said; if (said && said !== "Checking…") shellToast(said, 6000); }
}
document.getElementById("strip-updates")?.addEventListener("click", () => {
  const top = document.getElementById("home-updates");
  // A release's card closed by a click outside: the icon shows it again.
  if (top && top.firstElementChild && top.classList.contains("dismissed")) {
    top.classList.remove("dismissed");
    placeUpdates();
    return;
  }
  document.querySelector(".pdfplus-about .pa-check")?.click();
});
{
  footAbout();
  document.addEventListener("DOMContentLoaded", footAbout);
  const watch = new MutationObserver(footAbout);
  for (const el of [document.querySelector("#dropzone .home-inner"), document.getElementById("home-foot"), document.getElementById("home-updates")]) {
    if (el) watch.observe(el, { childList: true });
  }
  const help = document.querySelector("#home-foot .home-more");
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && help && help.open) help.open = false; });
  document.addEventListener("click", (e) => { if (help && help.open && !help.contains(e.target)) help.open = false; });
}

// ---- Home: a Claude workflow run for the case --------------------------------
//
// The owner (2026-11-19): "Let's add integration with my Claude extension too.
// I should be able to press a button to open the options tab and have it
// automatically bring the hearing date and files up for me while I select the
// workflow run" … "make sure that I can continue using the options page
// normally too. Also make sure that this new method respects all existing
// safeguards against accidental uploads."
//
// Chrome will not let an extension open a folder by its path, so PDF+, which
// knows where the case folder is (main.js "pdfplus:folder-path", from the
// folders it was given), writes CLAUDE_REQUEST_FILE into Downloads — the
// case, its hearing date, the folder's name and path — and opens claude.ai
// with a bare marker (CLAUDE_MARKER_URL: never the case's name, which
// claude.ai's own page would see). The Claude extension opens its Options on
// Workflows with the case shown; Create run on a workflow brings the folder
// over through the E-Court Suite's native host (which serves only this
// request's folder, read-only) and into the run's editor by the same door,
// and the same checks, as Choose folder… (the extension's
// src/pdfplus-run.js). PDF+ only in the desktop app: a browser has no path.
const CLAUDE_REQUEST_FILE = "Claude Run Request.json";
const CLAUDE_MARKER_URL = "https://claude.ai/#cum-pdfplus-run";
function canAskClaude() {
  return !!(window.pdfplusNative && typeof window.pdfplusNative.folderPath === "function");
}
// The owner (2026-12-12): "Add the ability in settings to hide the Claude run
// buttons." One switch in Home's settings menu (#claude-buttons-toggle), kept
// in localStorage so every PDF+ window reads it: hidden, no Claude run button
// is drawn on a hearing's row or in a case window's strip. The owner
// (2026-12-13): "The hide claude runs button should also hide the run
// status" — so the Claude column (a run's progress) and the "Claude runs
// going" pill go with them (hv.runs is null while hidden).
const HIDE_CLAUDE_KEY = "pdfplusHideClaudeRun";
function claudeHidden() {
  try { return localStorage.getItem(HIDE_CLAUDE_KEY) === "1"; } catch { return false; }
}
function showClaudeButton() { return canAskClaude() && !claudeHidden(); }
/**
 * The Claude button: a menu of the Claude extension's workflows (the owner,
 * 2026-11-20: "change the claude run button to a drop down menu that lets me
 * select the workflow to run. That way it can initiate the full thing for me,
 * upload the documents and fill in the date I can just hit the save and start
 * this run button"). The one picked goes in the request (workflowId), and the
 * extension presses its Create run itself: the run is made as a draft, the
 * case folder's papers come in through Choose folder…'s checks and the hearing
 * date is filled; starting it is still the owner's press. "Choose in the
 * Claude extension…" is the old way. The list comes from Claude Run
 * Status.json (claude-runs.js); with none there (an older extension), the
 * button goes straight to the old way.
 */
function claudeButton(hg, r) {
  const b = document.createElement("button");
  b.className = "ci-claude";
  b.title = `Claude: pick a workflow, and a run of it is set up for ${hg.caseName} in the Claude extension, with its hearing date and its case folder's papers; you press Save and start this run there`;
  iconise(b, "message", "Claude run");
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const wfs = (runsSeen && runsSeen.workflows) || [];
    if (!wfs.length) { askClaude(hg, r); return; }
    if (b.classList.contains("open")) { closeWordMenus(); return; }
    openMenu(b, [
      ...wfs.map((w) => ({ text: w.name, title: `Set up a run of ${w.name} for ${hg.caseName}: its papers and hearing date go in, and you press Save and start this run`, pick: () => askClaude(hg, r, w) })),
      { text: "Choose in the Claude extension…", title: "Open the Claude extension's workflows with this case, and choose there", cls: "ci-word-all", pick: () => askClaude(hg, r) },
    ]);
  });
  b.setAttribute("aria-haspopup", "menu");
  return b;
}
/** A menu under `btn` (the Word menu's look): [{ text, title, cls, pick }]. */
function openMenu(btn, items) {
  closeWordMenus();
  const menu = document.createElement("div");
  menu.className = "ci-word-menu";
  menu.setAttribute("role", "menu");
  for (const it of items) {
    const x = document.createElement("button");
    x.className = "ci-word-item" + (it.cls ? " " + it.cls : "");
    x.setAttribute("role", "menuitem");
    x.textContent = it.text;
    if (it.title) x.title = it.title;
    x.addEventListener("click", (e) => { e.stopPropagation(); closeWordMenus(); it.pick(); });
    menu.appendChild(x);
  }
  document.body.appendChild(menu);
  const at = btn.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(at.left, window.innerWidth - w - 8)) + "px";
  menu.style.top = (at.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, at.top - 4 - h) : at.bottom + 4) + "px";
  btn.classList.add("open");
  setTimeout(() => {
    document.addEventListener("click", closeWordMenus, { once: true });
    window.addEventListener("resize", closeWordMenus, { once: true });
    document.addEventListener("scroll", closeWordMenus, { once: true, capture: true });
  }, 0);
}
async function askClaude(hg, r, wf = null) {
  const native = window.pdfplusNative;
  if (!canAskClaude()) { shellToast("A Claude run is set up from PDF+, the desktop app: a browser cannot say where a folder is.", 6000); return; }
  const dl = await downloadsDir();
  if (!dl) { shellToast("Link Downloads first (the settings menu): the request for the Claude extension is left there.", 6000); return; }
  if (!(await permitted(dl, "readwrite", true))) { shellToast("PDF+ may not write into Downloads, so the Claude run was not set up.", 6000); return; }
  // Where the folder is. A page holds the folder by handle and is never told
  // its path, so Home says everything it knows of it and PDF+'s main process
  // (desktop/folder-place.js) answers only where one place holds the folder
  // with this file of it at its size (the owner, 2026-11-19: "if it already
  // has the ability to open the case folder, doesn't it already have the
  // folder location, or at least have the ability to get that information?"):
  // the path its PDF-Linker launcher records; where it sits under Downloads
  // or a folder of the Folders list (asked of those folders' own handles);
  // where the hearing's place says; and, last, its name searched for.
  const probe = ((r.listing && r.listing.files) || []).find((f) => typeof f.size === "number" && f.size > 0);
  if (!probe) { shellToast(`${r.name} has nothing in it PDF+ can check its place by.`, 6000); return; }
  let hint = "";
  try {
    const run = await import("./viewer/run-request.js");
    const l = await run.folderLauncher(r.handle);
    if (l && l.token) hint = run.folderPathOfToken(l.token);
  } catch { hint = ""; }
  const asks = [];
  for (const h of [dl, ...(await treeRoots())]) {
    try {
      const chain = await h.resolve(r.handle);
      if (Array.isArray(chain) && chain.length) asks.push({ root: h.name, chain });
    } catch { /* not under it */ }
  }
  if (r.root && r.chain && r.chain.length) asks.push({ root: r.root.name, chain: r.chain });
  asks.push({ root: r.name, chain: [] });
  let folderPath = "";
  for (const where of asks) {
    try { folderPath = await native.folderPath({ ...where, launcher: { name: probe.name, size: probe.size }, hint }); } catch { folderPath = ""; }
    if (folderPath) break;
  }
  if (!folderPath) {
    shellToast(`PDF+ could not find where ${r.name} is on this computer: not where its PDF-Linker launcher says, not under Downloads or a folder of the Folders list, and not (just once) by its name. Add the folder holding it to the Folders list, then press Claude again.`, 10000);
    return;
  }
  const iso = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const request = {
    version: 1,
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    at: Date.now(),
    caseNumber: hg.caseNumber || "",
    caseName: hg.caseName || "",
    motion: hg.motion || "",
    hearingDate: hg.date ? iso(hg.date) : "",
    folderName: r.name,
    folderPath,
    // The case's eCourt page: the Claude extension opens the run's chats in
    // the window it is open in, else a window of their own (never whatever
    // window was used last).
    ecourtUrl: (hearingLib && hearingLib.ecourtUrlOf(hg)) || "",
    ...(wf ? { workflowId: wf.id, workflowName: wf.name } : {}),
  };
  try {
    const w = await (await dl.getFileHandle(CLAUDE_REQUEST_FILE, { create: true })).createWritable();
    await w.write(JSON.stringify(request, null, 1));
    await w.close();
  } catch (e) {
    shellToast(`The request for the Claude extension could not be written into Downloads: ${(e && e.message) || e}.`, 7000);
    return;
  }
  window.open(CLAUDE_MARKER_URL, "_blank", "noopener");
  // No workflow list from the extension (its Claude Run Status.json never
  // reached Downloads, or an older extension): the old way, and why there was
  // no menu (the owner, 2026-11-20: "it is still just taking me to the
  // options page, there is no drop down menu").
  const noList = !wf && !((runsSeen && runsSeen.workflows) || []).length;
  shellToast(wf
    ? `The Claude extension sets up a run of ${wf.name} for ${hg.caseName} in Chrome: its papers come from ${r.name}, ${hg.date ? "and the hearing date is filled in" : "with no hearing date to fill in"}. Look it over and press Save and start this run.`
    : `The Claude extension's Options opens in Chrome with ${hg.caseName}: choose the workflow and press Create run — its papers come from ${r.name}.`
      + (noList ? ` There was no workflow menu because the Claude extension has not written its list into Downloads (${runsSeen ? "its Claude Run Status.json carries none: update the extension and reload it" : "no Claude Run Status.json there"}); the line under Options' Workflows toolbar says why.` : ""), noList ? 14000 : 8000);
}

// ---- Home: the settings menu -------------------------------------------------
//
// The hearings sheet and Downloads are set once and changed rarely, so their
// buttons (#hearings-link, #case-downloads: their own handlers, below) are in
// a menu in Home's bar (the owner's review, 2026-11-18: "setup actions as loud
// as the work"). The menu's button carries a dot while either wants setting
// up or allowing; an empty list offers the same button where it is wanted.
const setupNeeds = new Set();
function setupNeeded(what, on) {
  if (on) setupNeeds.add(what); else setupNeeds.delete(what);
  document.getElementById("home-settings")?.classList.toggle("needs", setupNeeds.size > 0);
}
{
  const gear = document.getElementById("home-settings");
  const menu = document.getElementById("home-settings-menu");
  const shut = () => { if (menu) menu.hidden = true; gear?.setAttribute("aria-expanded", "false"); };
  // Hide / Show Claude runs (the buttons and the run status), worded for what
  // a press does.
  const claudeItem = document.getElementById("claude-buttons-toggle");
  const claudeItemText = () => {
    if (!claudeItem) return;
    claudeItem.hidden = false;
    const hid = claudeHidden();
    claudeItem.textContent = hid ? "Show Claude runs" : "Hide Claude runs";
    claudeItem.title = hid
      ? "Put the Claude run button back on each hearing and in a case window's bar, and each run's status back in its row"
      : "Take the Claude run button off each hearing and out of a case window's bar, and the run status (each row's Claude column, and the count of runs going) off Home";
  };
  const claudeRedraw = () => {
    claudeItemText();
    if (claudeHidden() && hearingFilter === "claude") hearingFilter = "";
    hearingsShown = "";
    if (homeOpen) renderCaseFolders();
    updateCaseStrip(true);
  };
  claudeItem?.addEventListener("click", () => {
    try { if (claudeHidden()) localStorage.removeItem(HIDE_CLAUDE_KEY); else localStorage.setItem(HIDE_CLAUDE_KEY, "1"); } catch { /* ok */ }
    claudeRedraw();
  });
  // Another PDF+ window switched it: this one's buttons go or come back too.
  window.addEventListener("storage", (e) => { if (e.key === HIDE_CLAUDE_KEY) claudeRedraw(); });
  // Turn case timing off / on ("Home: time per case", below).
  const timeItem = document.getElementById("case-time-toggle");
  const timeItemText = () => {
    if (!timeItem) return;
    const off = caseTimeOff();
    timeItem.textContent = off ? "Turn on case timing" : "Turn off case timing";
    timeItem.title = off
      ? "Log the time each case folder is open again, and show it on a hearing marked done"
      : "Stop logging the time each case folder is open, and take the time off the hearings marked done. What is logged so far is kept";
  };
  const timeRedraw = () => { timeItemText(); hearingsShown = ""; if (homeOpen) renderCaseFolders(); };
  timeItem?.addEventListener("click", () => {
    try { if (caseTimeOff()) localStorage.removeItem(CASE_TIME_OFF_KEY); else localStorage.setItem(CASE_TIME_OFF_KEY, "1"); } catch { /* ok */ }
    timeRedraw();
  });
  window.addEventListener("storage", (e) => { if (e.key === CASE_TIME_OFF_KEY) timeRedraw(); });
  // Turn keyboard shortcuts off / on (Home's keyboard shortcuts), worded for
  // what a press does; its hover lists the keys.
  const keysItem = document.getElementById("home-keys-toggle");
  const keysItemText = () => {
    if (!keysItem) return;
    const on = homeKeysOn();
    keysItem.textContent = on ? "Turn keyboard shortcuts off" : "Turn keyboard shortcuts on";
    keysItem.title = (on ? "Home's keys for the Hearings list, now on:" : "Home's keys for the Hearings list, now off:")
      + "\n" + ((hearingLib && hearingLib.HOME_KEYS) || []).map((k) => `${k.keys}: ${k.does}`).join("\n") + "\nEvery button works as before either way.";
  };
  const keysRedraw = () => {
    keysItemText();
    caseSwitchTitle();
    if (!homeKeysOn()) holdHearing(null);
    hearingsShown = "";
    if (homeOpen || !tabs.length) renderCaseFolders();
  };
  keysItem?.addEventListener("click", () => {
    try { if (homeKeysOn()) localStorage.setItem(HOME_KEYS_OFF, "1"); else localStorage.removeItem(HOME_KEYS_OFF); } catch { /* ok */ }
    keysRedraw();
  });
  window.addEventListener("storage", (e) => { if (e.key === HOME_KEYS_OFF) keysRedraw(); });
  gear?.addEventListener("click", (e) => {
    e.stopPropagation();
    claudeItemText();
    keysItemText();
    timeItemText();
    const open = menu.hidden;
    menu.hidden = !open;
    gear.setAttribute("aria-expanded", open ? "true" : "false");
  });
  menu?.addEventListener("click", () => setTimeout(shut, 0));
  document.addEventListener("click", (e) => { if (menu && !menu.hidden && !menu.contains(e.target)) shut(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
}

// ---- The strip's Tools menu -------------------------------------------------
//
// The owner (2026-12-14): "All the new tools are cluttering the top bar."
// Text blocks, Motion guide, Leftover check and PDF from images each had a
// button in the strip; they are the same buttons, by the same ids, in a menu
// under Tools. Their keys (Ctrl+Alt+B, Ctrl+Alt+G, Ctrl+Alt+J) are the
// desktop app's and are untouched.
//
// ONE MENU (the owner, 2026-12-16: "There are now two separate buttons that
// say Tools"): the reader had its own Tools button a row below this one, for
// its case tools (Fact table, Objections, Cited pages, Notes…). Inside the app
// it hides it (viewer/text-reader.js, "ONE TOOLS MENU"), and this menu lists
// the front tab's reader tools under "This case", above the app's own, read
// off the reader each time the menu opens (__textReaderTools) and pressed
// there (__textReaderToolPress), so what a tool offers is decided in the
// reader alone. The reader says when its tools change
// (__appReaderToolsChanged), for the dot on the button.
{
  const btn = document.getElementById("strip-tools");
  const menu = document.getElementById("strip-tools-menu");
  const caseBox = document.getElementById("strip-case-tools");
  const caseList = document.getElementById("strip-case-list");
  const appHead = document.getElementById("strip-app-head");
  const own = document.getElementById("strip-tools-own");
  const dot = document.getElementById("strip-tools-dot");
  const shut = () => { if (menu && !menu.hidden) { menu.hidden = true; btn?.setAttribute("aria-expanded", "false"); } };
  /** The reader in front (not Home, not a PDF tab), or null. */
  const frontReader = () => {
    if (homeOpen || !tabs.length) return null;
    const t = tabs.find((x) => x.id === activeId);
    try { const w = t && t.iframe.contentWindow; return w && typeof w.__textReaderTools === "function" ? w : null; } catch { return null; }
  };
  const readerTools = (w) => { try { return w ? w.__textReaderTools() || [] : []; } catch { return []; } };
  const fillCase = () => {
    const w = frontReader(), list = readerTools(w);
    if (dot) dot.hidden = !list.some((t) => t.attention);
    if (!caseBox) return;
    caseBox.hidden = !list.length;
    if (appHead) appHead.hidden = !list.length;
    caseList.replaceChildren(...list.map((t) => {
      const b = document.createElement("button");
      b.className = "link-btn" + (t.attention ? " attention" : "");
      b.setAttribute("role", "menuitem");
      b.textContent = t.label;
      b.title = t.title;
      b.dataset.tool = t.id;
      b.addEventListener("click", () => { try { w.__textReaderToolPress(t.id); } catch { /* the tab went */ } });
      return b;
    }));
    if (own) { try { own.checked = !!w && w.__textReaderToolWindows(); } catch { own.checked = true; } }
  };
  window.__appReaderToolsChanged = (w) => { if (w === null || w === frontReader()) { if (menu && !menu.hidden) fillCase(); else if (dot) dot.hidden = !readerTools(frontReader()).some((t) => t.attention); } };
  own?.addEventListener("change", () => { try { frontReader()?.__textReaderToolWindows(own.checked); } catch { /* the tab went */ } });
  // Ticking the box leaves the menu open.
  own?.closest("label")?.addEventListener("click", (e) => e.stopPropagation());
  btn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = menu.hidden;
    if (open) fillCase();
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) menu.querySelector("button:not([hidden])")?.focus();
  });
  menu?.addEventListener("click", () => setTimeout(shut, 0));
  menu?.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...menu.querySelectorAll("button:not([hidden])")];
    const to = items[(items.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
    if (to) { e.preventDefault(); to.focus(); }
  });
  document.addEventListener("click", (e) => { if (menu && !menu.hidden && !menu.contains(e.target)) shut(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu && !menu.hidden) { shut(); btn?.focus(); } });
  // A click in a tab's own page never reaches this document.
  window.addEventListener("blur", shut);
}

// ---- Home: time per case ----------------------------------------------------
//
// The owner (2026-12-13), of a log of the time spent with each case open,
// kept silently: "yes. And display how long it took after I mark finished."
// Every PDF+ window looks each TICK_MS and credits the time since its last
// look to the case folder its front tab reads, where the rules of
// viewer/case-time.js (shouldCount) say the case is being worked: this is the
// PDF+ window used last, it is not minimized, and someone is at the computer
// (the desktop app asks Windows; a browser can only ask whether it has the
// focus). The log is in localStorage, which every PDF+ window shares; only
// the window used last writes, so no two write at once. Nothing is shown
// until a hearing is marked done: its row then says "Took 2 h 15 min · 50 min
// without text mode" (renderHearings), the days on its hover; a look made
// while the reader shows the text, not PDF mode, is logged as text mode too. Home's settings menu turns it off.
const CASE_TIME_KEY = "pdfplusCaseTime", CASE_TIME_OFF_KEY = "pdfplusCaseTimeOff", CASE_TIME_FRONT_KEY = "pdfplusCaseTimeFront";
const CASE_TIME_TICK_MS = 15000;
let timeLib = null;
const timeWindowId = Math.random().toString(36).slice(2) + Date.now().toString(36);
let timeLast = 0, timeBusy = false;
function caseTimeOff() {
  try { return localStorage.getItem(CASE_TIME_OFF_KEY) === "1"; } catch { return false; }
}
/** The log as stored now ({ cases }); null where the rules are not loaded yet. */
function caseTimeLog() {
  if (!timeLib) return null;
  let text = "";
  try { text = localStorage.getItem(CASE_TIME_KEY) || ""; } catch { text = ""; }
  return timeLib.parseLog(text);
}
/** Whether the front tab's reader shows the text (not 📑 PDF mode): its time is logged apart. */
function activeCaseInText() {
  const t = tabs.find((x) => x.id === activeId);
  try { return !t.iframe.contentWindow.__textReaderSource().pdfMode; } catch { return true; }
}
const claimTimeFront = () => { try { localStorage.setItem(CASE_TIME_FRONT_KEY, timeWindowId); } catch { /* ok */ } };
async function caseTimeTick(now = Date.now()) {
  if (timeBusy) return;
  timeBusy = true;
  try {
    if (!timeLib) timeLib = await import("./viewer/case-time.js");
    const span = timeLib.tickSpan(timeLast, now);
    timeLast = now;
    // The focus may be in a tab's frame, where this window hears no focus event.
    const focused = document.hasFocus();
    if (focused) claimTimeFront();
    const dir = activeCaseDir();
    if (!dir || !span || caseTimeOff()) return;
    let front = focused;
    try { front = localStorage.getItem(CASE_TIME_FRONT_KEY) === timeWindowId; } catch { /* as focused */ }
    let native = null;
    const n = window.pdfplusNative;
    if (front && n && typeof n.activity === "function") { try { native = await n.activity(); } catch { native = null; } }
    if (!timeLib.shouldCount({ name: dir.name, front, native, focused, visible: document.visibilityState === "visible" })) return;
    const log = timeLib.prune(timeLib.credit(caseTimeLog(), dir.name, span, now, activeCaseInText()), now);
    try { localStorage.setItem(CASE_TIME_KEY, timeLib.serializeLog(log)); } catch { /* full: this look is lost */ }
  } finally { timeBusy = false; }
}
window.addEventListener("focus", claimTimeFront);
setInterval(() => { caseTimeTick(); }, CASE_TIME_TICK_MS);
// A test drives the looks itself.
Object.defineProperty(window, "__caseTimeTick", { value: (now) => caseTimeTick(now) });

// ---- Home: hearings ---------------------------------------------------------
//
// The owner (2026-11-18): "I want to change the pdf+ homepage into a central
// hub ... integrate my excel sheet where I list the upcoming hearings under
// these columns Date, Motion Type, Case Name, Date Submitted. I mark them
// green when done and red if they are taken off calendar ... it should
// attempt to match cases by the case number with their row in Excel, and
// should indicate the download status ... That way I can tell at a glance
// what I have downloaded and what I still need." The case names are
// hyperlinked to eCourt, so a hearing's eCourt button opens the sheet's own
// link (desktop/main.js trusts civil.lacourt.org, so PDF+ asks nothing).
//
// THE SHEET IS LINKED ONCE, as Downloads is: one pick, the handle kept in the
// folders database (`places`, "hearings"), read leave only — nothing here
// writes to it. Each look reads its File afresh and parses it again only
// where its size or time moved, so a save in Excel shows on the next look.
// Excel holds a workbook open for writing, but other programs may read it; a
// read that fails keeps the last one and says so.
//
// The rules (columns, marks, dates, the matching) are in
// viewer/hearing-sheet.js, tested by test-hearing-sheet.mjs.
const HEARING_ROWS_MAX = 40;
const DOWNLOADS_INDEX_MS = 60000; // Downloads' own names are read again this often
let hearingLib = null;
let sheetSeen = null;   // { key, hearings, sheets, readAt }
let hearingsAll = false; // "Show off calendar"
// "Show previous" (the owner, 2026-11-20: "Add a button for showing previous
// motions next to the off calendar button"): the hearings of the last
// PAST_DAYS, under the upcoming ones, newest first.
let hearingsPast = false;
const PAST_DAYS = 60;
let hearingsShown = "";
// The summary pill the list is filtered by ("" none): "notdl", "unbriefed", "late", "newfiling", "claude", "ready", "downloaded", "done".
let hearingFilter = "";
let downloadsIndexSeen = null; // { at, name, places }

async function sheetHandle() {
  try { const h = await foldersTx("places", "readonly", (s) => s.get("hearings")); return h && h.kind === "file" ? h : null; }
  catch { return null; }
}

/**
 * The hearings sheet as this look reads it: { state, name, hearings, sheets,
 * readAt, error } — state "none" (not linked), "locked" (the leave to read it
 * wants a click), "ok", or "error" (unread, `hearings` the last read's).
 */
async function loadSheet() {
  if (!hearingLib) hearingLib = await import("./viewer/hearing-sheet.js");
  const h = await sheetHandle();
  if (!h) return { state: "none", name: "", hearings: [], sheets: [] };
  if (!(await permitted(h, "read", false))) return { state: "locked", name: h.name, hearings: [], sheets: [] };
  // Off / On calendar changes not yet in the file: written now where PDF+ may
  // write (asked on the click that made them; a look asks nothing).
  const edits = await editsAll();
  if (edits.length && (await permitted(h, "readwrite", false))) await writeEdits(h);
  try {
    const file = await h.getFile();
    const key = `${h.name}|${file.size}|${file.lastModified}`;
    if (!sheetSeen || sheetSeen.key !== key) {
      const { hearings, sheets } = await hearingLib.readHearings(file);
      // The cases with no hearing date's own tab (undated-tab.js), null where there is none.
      if (!tabLib) tabLib = await import("./viewer/undated-tab.js");
      let undatedTab = null;
      try { undatedTab = await tabLib.readUndatedTab(file); } catch (e) { console.warn("No hearing date tab", e); }
      sheetSeen = { key, hearings, sheets, readAt: file.lastModified, undatedTab };
    }
    return { state: "ok", name: h.name, ...sheetSeen, hearings: withEdits(sheetSeen.hearings) };
  } catch (e) {
    const last = sheetSeen || { hearings: [], sheets: [] };
    return { state: "error", name: h.name, ...last, hearings: withEdits(last.hearings), error: (e && e.message) || String(e) };
  }
}

// ---- Off calendar / On calendar, written into the sheet ----------------------
//
// The owner (2026-11-18): "Add off calendar and on calendar toggles. These
// would change the color of the excel sheet accordingly." A toggle is kept as
// an EDIT (in the folders database, `places` → "hearingEdits", so a restart
// keeps it) and written at once where it can be: the file is read as it
// stands and only its styles and the one sheet are rewritten
// (hearing-sheet.js, markHearing). Excel holds a workbook it has open against
// writing, so while it does the write fails, the edit waits, the list shows
// it as made ("waiting"), and every look tries again: it lands once Excel
// closes the workbook, over whatever Excel saved. A row the sheet no longer
// has is dropped with a word.
let hearingEdits = null;   // [{ sheet, row, caseName, date, mark }]
let editsError = "";       // why the last write failed, "" when none waits
let editsBusy = false;
const sameHearing = (a, b) => a.sheet === b.sheet && a.row === b.row && a.caseName === b.caseName;
const isNoteEdit = (e) => typeof e.note === "string";
async function editsAll() {
  if (!hearingEdits) {
    try { hearingEdits = (await foldersTx("places", "readonly", (st) => st.get("hearingEdits"))) || []; }
    catch { hearingEdits = []; }
  }
  return hearingEdits;
}
async function editsSave() {
  try { await foldersTx("places", "readwrite", (st) => st.put(hearingEdits, "hearingEdits")); } catch { /* kept for this session only */ }
}
/** The hearings as Home shows them: each one an edit waits on marked as the edit says. */
function withEdits(hearings) {
  const edits = hearingEdits || [];
  if (!edits.length) return hearings;
  return hearings.map((hg) => {
    let out = hg;
    for (const e of edits) {
      if (!sameHearing(e, hg)) continue;
      out = isNoteEdit(e) ? { ...out, note: e.note, noteWaiting: true } : { ...out, mark: e.mark, waiting: true };
    }
    return out;
  });
}
async function writeEdits(h) {
  if (editsBusy) return;
  editsBusy = true;
  try {
    const edits = await editsAll();
    while (edits.length) {
      const e = edits[0];
      let out;
      try { out = isNoteEdit(e) ? await hearingLib.setHearingNote(await h.getFile(), e, e.note) : await hearingLib.markHearing(await h.getFile(), e, e.mark); }
      catch (x) {
        if (x && x.name === "NotReadableError") { editsError = x.message || String(x); return; }
        edits.shift();
        await editsSave();
        shellToast(`${e.caseName}${isNoteEdit(e) ? "'s note was not written" : " was not marked"} in ${h.name}: ${(x && x.message) || x}.`, 8000);
        continue;
      }
      let w = null;
      try {
        w = await h.createWritable();
        await w.write(out);
        await w.close();
      } catch (x) {
        try { if (w) await w.abort(); } catch { /* already gone */ }
        editsError = (x && x.message) || String(x);
        return;
      }
      edits.shift();
      await editsSave();
      editsError = "";
      sheetSeen = null;
    }
  } finally { editsBusy = false; }
}
async function setHearingMark(hg, mark, what = mark === "off" ? "off calendar" : mark === "done" ? "done" : "on calendar", after = "") {
  const h = await sheetHandle();
  if (!h) return;
  // Asked first, while the click still counts as one (PDF+ grants it).
  if (!(await permitted(h, "readwrite", true))) { shellToast(`PDF+ may not write into ${h.name}, so it was not changed.`, 6000); return; }
  const edits = await editsAll();
  const i = edits.findIndex((e) => sameHearing(e, hg) && !isNoteEdit(e));
  if (i >= 0) edits.splice(i, 1);
  edits.push({ sheet: hg.sheet, row: hg.row, caseName: hg.caseName, date: hg.date, mark });
  await editsSave();
  await writeEdits(h);
  shellToast((edits.length
    ? `${hg.caseName} is marked ${what} here. ${h.name} looks open in Excel, so it is written as soon as Excel closes it.`
    : `${hg.caseName} marked ${what} in ${h.name}.`) + (after ? " " + after : ""), 6000);
  hearingsShown = "";
  renderCaseFolders();
}
/**
 * A note on a hearing (the owner, 2026-11-19: a sticky note on every row,
 * "by clicking it, I can add a note ... When there is a note, it is colored in
 * and I can view and edit the note by clicking on it"): kept as an edit and
 * written into the row's Date cell as Off calendar is (hearing-sheet.js,
 * setHearingNote), waiting while Excel holds the workbook.
 */
async function setHearingNoteText(hg, note) {
  // A case with no hearing date keeps its note on the list (and its tab of the sheet).
  if (hg.undated) { patchUndated(hg.caseNumber, { note: undatedLib.noteText(note) }); return; }
  const h = await sheetHandle();
  if (!h) return;
  if (!(await permitted(h, "readwrite", true))) { shellToast(`PDF+ may not write into ${h.name}, so the note was not saved.`, 6000); return; }
  const edits = await editsAll();
  const i = edits.findIndex((e) => sameHearing(e, hg) && isNoteEdit(e));
  if (i >= 0) edits.splice(i, 1);
  edits.push({ sheet: hg.sheet, row: hg.row, caseName: hg.caseName, date: hg.date, note });
  await editsSave();
  await writeEdits(h);
  shellToast(edits.length
    ? `The note on ${hg.caseName} is kept here. ${h.name} looks open in Excel, so it is written as soon as Excel closes it.`
    : note ? `Note on ${hg.caseName} saved in ${h.name}.` : `Note on ${hg.caseName} taken out of ${h.name}.`, 5000);
  hearingsShown = "";
  renderCaseFolders();
}

// ---- Home: the calendar (the hearings sheet kept up to date) ----------------
//
// The owner (2026-11-19): automate copying eCourt's agenda into the hearings
// sheet, "in a way that can update automatically if a new case is moved or
// taken off calendar (but notifies me, it should never do that silently)",
// ten court days forward. E-Court Suite's hourly refresh puts the calendar in
// the briefing file (readBriefing); each look plans against the sheet as it
// stands (calendar-sync.js, planCalendar) and, where PDF+ may write the
// workbook without asking, writes it at once: new hearings added as Copy All
// would paste them, the ones the Hearings tab says are vacated or continued
// marked off calendar. Every change goes into calendarLog (the folders
// database, `places`), which is the list at the top of Hearings with its Undo
// and keeps a change from being made twice. A hearing gone from its day's
// agenda with no word why changes nothing: it is listed for the owner. Excel
// holding the workbook leaves the plan for the next look, as a mark waits.
let calLib = null;
let calLog = null;   // [{ id, key, kind: added|off|held|kept|carried (a row tied to the day its hearing moved from: movedFrom, note, briefChecked), at, day, caseText, motion, reason, status, newDay, sheet, row, caseName, date, undone, cleared }]
const calState = { waiting: 0, why: "", refused: [], at: 0 };
let calBusy = false;
const CAL_LOG_DAYS = 21;
const CAL_SHOWN_MS = 2 * 86400000;
async function calLogAll() {
  if (!calLog) {
    try { calLog = (await foldersTx("places", "readonly", (st) => st.get("calendarLog"))) || []; } catch { calLog = []; }
  }
  return calLog;
}
async function calLogSave() {
  const cut = Date.now() - CAL_LOG_DAYS * 86400000;
  calLog = (calLog || []).filter((e) => e.at >= cut || (calLib && calLib.dayAt(e.day) >= cut));
  try { await foldersTx("places", "readwrite", (st) => st.put(calLog, "calendarLog")); } catch { /* kept for this session only */ }
}
function calNotify(title, lines) {
  if (!lines.length) return;
  shellToast(`${title}: ${lines[0]}${lines.length > 1 ? ` and ${lines.length - 1} more (listed under Hearings)` : ""}.`, 9000);
  try {
    if (!("Notification" in window)) return;
    const body = lines.slice(0, 5).join("\n") + (lines.length > 5 ? `\n…and ${lines.length - 5} more` : "");
    if (Notification.permission === "granted") new Notification(title, { body, tag: "pdfplus-calendar-" + Date.now() });
    else if (Notification.permission === "default") Notification.requestPermission().then((p) => { if (p === "granted") new Notification(title, { body }); }).catch(() => {});
  } catch { /* the toast said it */ }
}
async function bytesOf(file) { return new Uint8Array(await file.arrayBuffer()); }

// ---- Home: the cases with no hearing date, in the workbook's own tab ---------
//
// The owner (2026-12-22), asked where in the Excel sheet these cases should
// go: "A tab of their own". The workbook's "No hearing date" tab
// (viewer/undated-tab.js) carries each case: number, name, motion, note, Done
// and its eCourt address. The list on this computer is the working copy; at
// each look it and the tab are brought together (tabPlan): a tab changed in
// Excel is taken, a list changed here is written (the tab whole; nothing
// else in the workbook changes), and a tab met for the first time is merged
// with the list. Excel holds a workbook it has open against writing: the
// write waits, Home says so, and every look tries again.
let tabLib = null;
const UNDATED_TAB_SAID = "pdfplusUndatedTabSaid";
let undatedTabWaiting = "";
async function syncUndatedTab(sheet, briefing, now) {
  if (sheet.state !== "ok" || !sheetSeen || !tabLib) return;
  const tab = sheetSeen.undatedTab || null;
  const lookups = undatedLookups(briefing);
  const names = new Map([...lookups].filter(([, l]) => l && l.state === "ok" && l.name).map(([n, l]) => [n, String(l.name).toUpperCase()]));
  const list = undatedList();
  const mine = tabLib.tabRows(list, names);
  let said = "";
  try { said = localStorage.getItem(UNDATED_TAB_SAID) || ""; } catch { said = ""; }
  const say = (k) => { try { localStorage.setItem(UNDATED_TAB_SAID, k); } catch { /* said again next look */ } };
  const plan = tabLib.tabPlan(tab, mine, said);
  if (plan.adopt) {
    const next = tabLib.listFromTab(tab, list, now, { merge: !!plan.merge });
    saveUndated(next, { ask: false });
    say(tabLib.tabKey(tab));
    return;
  }
  if (!plan.write) { if (tab && said !== tabLib.tabKey(tab)) say(tabLib.tabKey(tab)); undatedTabWaiting = ""; return; }
  const h = await sheetHandle();
  if (!h || calBusy || editsBusy) return;
  if (!(await permitted(h, "readwrite", false))) { undatedTabWaiting = `PDF+ may not write into ${h.name} yet: mark a case Done, or add one, to give it leave`; return; }
  calBusy = true;
  try {
    const out = await tabLib.writeUndatedTab(await bytesOf(await h.getFile()), mine);
    const err = await writeSheetBytes(h, out);
    if (err) { undatedTabWaiting = `${h.name} looks open in Excel (${err})`; return; }
    say(tabLib.tabKey(mine));
    undatedTabWaiting = "";
    sheetSeen = null;
  } catch (e) {
    undatedTabWaiting = (e && e.message) || String(e);
  } finally { calBusy = false; }
}
async function writeSheetBytes(h, bytes) {
  let w = null;
  try {
    w = await h.createWritable();
    await w.write(bytes);
    await w.close();
    return "";
  } catch (x) {
    try { if (w) await w.abort(); } catch { /* already gone */ }
    return (x && x.message) || String(x);
  }
}
/**
 * The hearings on the sheet, for E-Court Suite (the owner, 2026-11-20: "Let's
 * also add detection for when the hearing date has moved"): written to
 * Downloads as SHEET_HEARINGS_FILE where the list changed; its hourly refresh
 * checks each on its case's Hearings tab and says, in the briefing file's
 * calendar, which moved (and to when) or went off calendar, however far out.
 */
let sheetHearingsSaid = null;
let sheetHearingsNow = null; // the sheet's hearings at the last look, null where it was not read
// The file also carries the cases added on Home by their number alone
// (undated-cases.js, `cases`). `hearings` null (no sheet read): the file's
// own hearings stand, so a case added keeps the sheet's list as it was.
async function writeSheetHearings(dl, hearings, now) {
  if (!calLib) calLib = await import("./viewer/calendar-sync.js");
  const cases = undatedLib.casesForFile(undatedList(), keptLookups());
  let was;
  const readWas = async () => {
    if (was === undefined) { try { was = JSON.parse(await (await (await dl.getFileHandle(calLib.SHEET_HEARINGS_FILE)).getFile()).text()); } catch { was = null; } }
    return was;
  };
  const list = hearings ? calLib.sheetHearingsList(hearings, now)
    : ((await readWas()) && Array.isArray(was.hearings) ? was.hearings : []);
  // How far out E-Court Suite's own notification goes (calendar-sync.js flagThrough).
  const through = hearings ? calLib.isoOf(calLib.flagThrough(hearings, await calLogAll(), now)) : ((await readWas()) && was.flagThrough) || "";
  const body = JSON.stringify({ hearings: list, cases, flagThrough: through });
  if (sheetHearingsSaid === body) return;
  if (!(await permitted(dl, "readwrite", false))) return;
  if (sheetHearingsSaid === null) {
    // First look this session: the file as it stands may already say it.
    const w0 = await readWas();
    if (w0 && JSON.stringify({ hearings: w0.hearings, cases: w0.cases || [], flagThrough: w0.flagThrough || "" }) === body) { sheetHearingsSaid = body; return; }
  }
  const w = await (await dl.getFileHandle(calLib.SHEET_HEARINGS_FILE, { create: true })).createWritable();
  await w.write(JSON.stringify({ version: 1, written: now, hearings: list, cases, flagThrough: through }, null, 1));
  await w.close();
  sheetHearingsSaid = body;
}

/**
 * What the calendar log says of a hearing's row: a move it was marked off for
 * ({ to }) or written under ({ from }), else null.
 */
function movedOf(hg) {
  if (!calLib || !calLog || !hg || !hg.date) return null;
  const key = calLib.changeKey(calLib.isoOf(hg.date), hg);
  for (let i = calLog.length - 1; i >= 0; i--) {
    const e = calLog[i];
    if (!e || e.key !== key || e.undone) continue;
    if (e.kind === "off" && e.reason === "moved" && hg.mark === "off") return { to: e.newDay || "", status: e.status || "" };
    if ((e.kind === "added" || e.kind === "carried") && e.movedFrom) {
      // When it moved: when its old row was marked off for it, else when the
      // new row was written or tied to it.
      const oldKey = e.movedFrom + key.slice(key.indexOf("|"));
      const off = calLog.find((x) => x && x.key === oldKey && x.kind === "off" && !x.undone);
      return { from: e.movedFrom, at: Math.min(e.at || 0, (off && off.at) || Infinity) || 0, entry: e };
    }
  }
  return null;
}
/**
 * A case's Claude runs as its hearing's row shows them (claude-runs.js,
 * runsForHearing): the last week's, and on a hearing continued here from
 * another day, the run it had when it moved (the owner, 2026-12-13).
 */
function runsOfHearing(hg, runs, folderName = "", now = Date.now()) {
  const moved = movedOf(hg);
  return runsLib.runsForHearing(hg, runs, folderName, now, moved && moved.from ? moved.at : 0);
}
/**
 * The flag a continued hearing's row carries (the owner, 2026-12-13: "flag
 * that the briefing schedule may have reset"): opposition and reply dates
 * run from the hearing date, so a continuance may have moved them. A click
 * says it was checked, and it goes for good.
 */
function resetChip(hg, moved, now) {
  const chip = document.createElement("span");
  chip.className = "ci-motions-chip ci-reset-chip";
  chip.textContent = "Briefing may have reset";
  const from = hearingLib.shortDate(calLib.dayAt(moved.from), now), to = hearingLib.shortDate(hg.date, now);
  chip.setAttribute("role", "button");
  chip.setAttribute("aria-label", `The briefing schedule of ${hg.caseName} may have reset: continued from ${from}. Click once checked.`);
  chip.title = `Continued from ${from} to ${to}. Opposition and reply dates are counted back from the hearing date (Code Civ. Proc. § 1005(b)), so they may now run from ${to}: a paper late for ${from} may be timely now, unless the order continuing the hearing kept the old dates. The chips beside this are counted from ${to}.
Click once you have checked; the flag goes.`;
  chip.addEventListener("click", async (e) => {
    e.stopPropagation(); e.preventDefault();
    moved.entry.briefChecked = true;
    await calLogSave();
    hearingsShown = "";
    renderCaseFolders();
  });
  return chip;
}

/** Bring the sheet up to the calendar: whether it changed the sheet. */
async function syncCalendar(sheet, briefing, now) {
  if (calBusy || !briefing || briefing.none || !briefing.calendar || sheet.state !== "ok" || !sheetSeen) return false;
  if ((hearingEdits || []).length) return false; // the owner's own changes go first (Excel is likely open)
  const h = await sheetHandle();
  if (!h) return false;
  if (!calLib) calLib = await import("./viewer/calendar-sync.js");
  const log = await calLogAll();
  const plan = calLib.planCalendar({ hearings: sheetSeen.hearings, calendar: briefing.calendar, log, now });
  calState.at = briefing.calendar.at || 0;
  // Every change is made; only those in the next court days are said (flagThrough).
  const through = calLib.flagThrough(sheet.hearings, log, now);
  // Gone with no word why: listed (once), never changed.
  const held = plan.held.filter((x) => !x.seen);
  for (const x of held) log.push({ id: `${x.key}|held|${now}`, key: x.key, kind: "held", at: now, day: x.day, caseText: x.hg.caseName, caseNumber: x.hg.caseNumber || "", url: hearingLib.ecourtUrlOf(x.hg), motion: x.hg.motion, reason: x.reason, status: x.status, newDay: x.newDay, sheet: x.hg.sheet, row: x.hg.row, caseName: x.hg.caseName, date: x.hg.date });
  if (held.length) { await calLogSave(); calNotify("Check the hearings sheet", held.filter((x) => calLib.isFlagged(x, through)).map((x) => calLib.changeText({ ...x, kind: "held" }).text)); }
  // A new day's row already in the sheet, tied to the day its hearing moved
  // from: nothing to write unless a note goes with it.
  const ties = plan.carries.filter((c) => !c.note), noteCarries = plan.carries.filter((c) => c.note);
  for (const c of ties) log.push({ id: `${c.key}|carried|${now}`, key: c.key, kind: "carried", at: now, day: c.day, caseText: c.hg.caseName, caseNumber: c.hg.caseNumber || "", movedFrom: c.movedFrom, cleared: true });
  if (ties.length) { await calLogSave(); hearingsShown = ""; }
  const n = plan.adds.length + plan.offs.length + noteCarries.length;
  if (!n) { calState.waiting = 0; calState.why = ""; calState.refused = []; return false; }
  if (!(await permitted(h, "readwrite", false))) { calState.waiting = n; calState.why = "leave"; return false; }
  calBusy = true;
  try {
    let bytes;
    try { bytes = await bytesOf(await h.getFile()); }
    catch (x) { calState.waiting = n; calState.why = (x && x.message) || String(x); return false; }
    const res = await calLib.addCalendarRows(bytes, plan.adds, now);
    bytes = res.bytes;
    calState.refused = res.refused.map((r) => ({ ...r, add: plan.adds.find((a) => a.key === r.key) }));
    // A continued hearing's note goes with it (the owner, 2026-12-13): onto
    // the row just written, or the new day's row the sheet already had.
    const noted = new Set(), carried = [];
    for (const p of res.placed) {
      const a = plan.adds.find((x) => x.key === p.key);
      if (!a || !a.note) continue;
      try { bytes = await hearingLib.setHearingNote(bytes, { sheet: p.sheet, row: p.row, caseName: p.caseName, date: p.date }, a.note, { lead: p.date }); noted.add(p.key); } catch { /* the row keeps no note: the old row still has it */ }
    }
    for (const c of noteCarries) {
      try { bytes = await hearingLib.setHearingNote(bytes, c.hg, c.note, { lead: c.hg.date }); carried.push(c); } catch { /* no Date column, or the row is gone */ }
    }
    const offs = [];
    for (const o of plan.offs) {
      try { bytes = await hearingLib.markHearing(bytes, o.hg, "off"); offs.push(o); } catch { /* the row is gone: nothing to mark */ }
    }
    if (!res.placed.length && !offs.length && !carried.length) { calState.waiting = 0; return false; }
    const err = await writeSheetBytes(h, bytes);
    if (err) { calState.waiting = n; calState.why = err; return false; }
    calState.waiting = 0; calState.why = "";
    const lines = [];
    for (const p of res.placed) {
      const a = plan.adds.find((x) => x.key === p.key);
      const e = { id: `${p.key}|added|${now}`, key: p.key, kind: "added", at: now, day: a.day, caseText: a.caseText, caseNumber: a.caseNumber || "", url: a.url || "", motion: a.motion, movedFrom: a.movedFrom || "", carried: !!a.movedFrom, note: noted.has(p.key) ? a.note : "", sheet: p.sheet, row: p.row, caseName: p.caseName, date: p.date };
      log.push(e);
      if (calLib.isFlagged(e, through)) lines.push(calLib.changeText(e).text);
    }
    for (const o of offs) {
      const e = { id: `${o.key}|off|${now}`, key: o.key, kind: "off", at: now, day: o.day, caseText: o.hg.caseName, caseNumber: o.hg.caseNumber || "", url: hearingLib.ecourtUrlOf(o.hg), motion: o.hg.motion, reason: o.reason, status: o.status, newDay: o.newDay, sheet: o.hg.sheet, row: o.hg.row, caseName: o.hg.caseName, date: o.hg.date };
      log.push(e);
      if (calLib.isFlagged(e, through)) lines.push(calLib.changeText(e).text);
    }
    for (const c of carried) {
      const e = { id: `${c.key}|carried|${now}`, key: c.key, kind: "carried", at: now, day: c.day, caseText: c.hg.caseName, caseNumber: c.hg.caseNumber || "", url: hearingLib.ecourtUrlOf(c.hg), motion: c.hg.motion, movedFrom: c.movedFrom, note: c.note, sheet: c.hg.sheet, row: c.hg.row, caseName: c.hg.caseName, date: c.hg.date };
      log.push(e);
      if (calLib.isFlagged(e, through)) lines.push(calLib.changeText(e).text);
    }
    await calLogSave();
    sheetSeen = null;
    hearingsShown = "";
    calNotify(`Hearings sheet updated (${lines.length})`, lines);
    return true;
  } finally { calBusy = false; }
}
/** Undo one change: the added row taken out, the red taken off. */
async function undoCalendar(e) {
  const h = await sheetHandle();
  if (!h || !calLib) return;
  if (!(await permitted(h, "readwrite", true))) { shellToast(`PDF+ may not write into ${h.name}.`, 5000); return; }
  let bytes;
  try {
    const now = await bytesOf(await h.getFile());
    bytes = e.kind === "added"
      ? await calLib.removeCalendarRow(now, { sheet: e.sheet, row: e.row, caseName: e.caseName, date: e.date })
      : await hearingLib.markHearing(now, { sheet: e.sheet, row: e.row, caseName: e.caseName, date: e.date }, "");
  } catch (x) { shellToast(`Not undone: ${(x && x.message) || x}.`, 7000); return; }
  const err = await writeSheetBytes(h, bytes);
  if (err) { shellToast(`Not undone: ${h.name} looks open in Excel. Close it and press Undo again.`, 7000); return; }
  e.undone = true;
  await calLogSave();
  sheetSeen = null; hearingsShown = "";
  shellToast(e.kind === "added" ? `${e.caseText} taken back out of ${h.name}; it will not be added again.` : `${e.caseText} is on calendar again in ${h.name}.`, 6000);
  renderCaseFolders();
}
// ---- Home: Claude runs ---------------------------------------------------------
//
// The owner (2026-11-19): "I'd like to have the dashboard display include the
// current status of any claude run going." The Claude extension keeps
// CLAUDE_RUNS_FILE in Downloads through the E-Court Suite's native host
// (viewer/claude-runs.js); Home reads it each look, again only where it moved,
// puts each case's newest run in its row's Claude column (runCell), and counts
// the runs going in the summary.
let runsLib = null;
let runsSeen = null; // { key, written, runs }
async function readClaudeRuns(dl) {
  if (!runsLib) runsLib = await import("./viewer/claude-runs.js");
  let fh;
  try { fh = await dl.getFileHandle(runsLib.CLAUDE_RUNS_FILE); } catch { return null; }
  try {
    const f = await fh.getFile();
    const key = `${f.size}|${f.lastModified}`;
    if (!runsSeen || runsSeen.key !== key) runsSeen = { key, ...runsLib.parseClaudeRuns(await f.text()) };
    return runsSeen;
  } catch { return runsSeen; }
}
/**
 * A hearing row's Claude column (the owner: "a simplified version of the
 * options page runs history (for the most recent run of that case) like what
 * time it finished or what step it was on. Similar to the E-court motion
 * opposition reply display"): the case's newest run as a bar of its steps
 * (done, the one running, failed, to come) and a line — "Step 3 of 7",
 * "Finished 3:10 PM", "Held: usage limit". Hover lists every step as the
 * extension's runs list does; a click opens the chat it last worked in.
 */
function runCell(hg, placeName, runs, now) {
  const cell = document.createElement("span");
  cell.className = "ci-run";
  if (!runs || !runsLib) return cell;
  const mine = runsOfHearing(hg, runs.runs, placeName, now);
  if (!mine.length) return cell;
  const r = mine[0];
  const moved = movedOf(hg);
  const kept = !!(moved && moved.from && runsLib.isCarriedRun(r, now, moved.at));
  const { tone, line } = runsLib.runLine(r, runs.written, now);
  cell.classList.add("has", "tone-" + tone);
  // Steps done out of the run's steps, as a fraction (the owner, 2026-11-20:
  // "replace the lights with the number out of blank like a fraction").
  // The workflow's name over it (the owner: "Also the name of the run … of
  // the workflow").
  if (r.template) {
    const name = document.createElement("span");
    name.className = "cr-name";
    name.textContent = r.template;
    cell.appendChild(name);
  }
  const row = document.createElement("span");
  row.className = "cr-row";
  const frac = runsLib.stepFraction(r);
  if (frac) {
    const f = document.createElement("span");
    f.className = "cr-frac";
    f.textContent = `${frac.done}/${frac.total}`;
    f.setAttribute("aria-label", `${frac.done} of ${frac.total} steps done`);
    row.appendChild(f);
  }
  const txt = document.createElement("span");
  txt.className = "cr-line";
  txt.textContent = line;
  row.appendChild(txt);
  cell.appendChild(row);
  cell.title = [`Claude run: ${r.name}${r.template ? " (" + r.template + ")" : ""}`, ...runsLib.stepLines(r),
    r.error ? `Failed: ${r.error}` : "", r.status === "done" && r.finishedAt ? `Finished ${runsLib.clockText(r.finishedAt, now)}.` : "", r.at && !(r.status === "done" && r.finishedAt) ? `Last moved ${runsLib.clockText(r.at, now)}.` : "",
    kept ? `From before the hearing moved (it was set ${hearingLib.shortDate(calLib.dayAt(moved.from), now)}): kept on this row past the usual week.` : "",
    r.url ? "Click to open its chat." : "", mine.length > 1 ? `${mine.length - 1} earlier run${mine.length > 2 ? "s" : ""} for this case.` : ""].filter(Boolean).join("\n");
  cell.setAttribute("aria-label", `Claude run${r.template ? " of " + r.template : ""}: ${frac ? frac.done + " of " + frac.total + " steps done, " : ""}${line}`);
  if (r.url) {
    cell.setAttribute("role", "button");
    cell.classList.add("link");
    cell.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); window.open(hearingLib.caseWindowUrl(r.url, hg), "_blank", "noopener"); });
  }
  return cell;
}

// Calendar changes folded to one line: folded unless opened ("0"), read as
// Weeks ahead's pdfplusWorkloadShut is.
const CAL_SHUT_KEY = "pdfplusCalendarShut";
function calShut() {
  try { return localStorage.getItem(CAL_SHUT_KEY) !== "0"; } catch { return true; }
}
/** The list of changes at the top of Hearings. */
function renderCalendarChanges(box, sheet, briefing, now) {
  box.textContent = "";
  const rowOf = (e) => (e.sheet || e.caseName ? sheet.hearings.find((x) => x.sheet === e.sheet && x.caseName === e.caseName && x.date === e.date) : null) || null;
  // A hearing to check whose row is marked off calendar (here, on its row, or
  // in Excel) is no longer a conflict (the owner, 2026-11-24: "if I then click
  // off calendar, that should remove it from calendar changes as there is no
  // longer a conflict"); taken back on calendar, it is listed again.
  // Only what falls in the next three court days, or three past the latest
  // finished day (the owner, 2026-12-28); a change further out is in the sheet
  // all the same, and one to check is listed once its day comes that near.
  const through = calLib ? calLib.flagThrough(sheet.hearings, calLog, now) : Infinity;
  const near = (e) => !calLib || calLib.isFlagged(e, through);
  const log = (calLog || []).filter((e) => !e.cleared && !e.resolved && near(e) && (e.kind === "held" ? !e.undone && (rowOf(e) || {}).mark !== "off" : now - e.at < CAL_SHOWN_MS));
  const cal = briefing && !briefing.none ? briefing.calendar : null;
  const issues = [];
  if (calState.waiting && calState.why === "leave") issues.push({ text: `${calState.waiting} calendar change${calState.waiting === 1 ? "" : "s"} for ${sheet.name} waiting for your leave to write it.`, action: "Allow" });
  else if (calState.waiting) issues.push({ text: `${calState.waiting} calendar change${calState.waiting === 1 ? "" : "s"} waiting: ${sheet.name} looks open in Excel. They are written once it is closed.`, title: calState.why });
  for (const r of calState.refused) issues.push({ text: `Not added: ${r.add ? r.add.caseText : r.key} — ${r.why}. Paste it by hand.`, warn: true });
  box.hidden = !log.length && !issues.length;
  if (box.hidden) return;
  // One line until opened (the owner, 2026-12-18), as Weeks ahead. What asks
  // for a decision never folds: a hearing to check, changes waiting to be
  // written, changes refused. With nothing else there is nothing to fold.
  const plain = log.filter((e) => e.kind !== "held");
  const foldable = plain.length > 0;
  const shut = foldable && calShut();
  const head = document.createElement("div");
  head.className = "cal-head";
  const title = document.createElement(foldable ? "button" : "span");
  title.className = "cal-title";
  if (foldable) {
    title.type = "button";
    title.classList.add("cal-toggle");
    title.setAttribute("aria-expanded", shut ? "false" : "true");
    title.title = shut ? "Show the calendar changes" : "Fold the calendar changes to one line (a hearing to check stays shown)";
    title.innerHTML = `${icon(shut ? "chevron-right" : "chevron-down", { size: 14 })}${icon("calendar", { size: 15 })}<span>Calendar changes</span>`;
    if (shut) {
      const n = document.createElement("span");
      n.className = "cal-count";
      n.textContent = `· ${plain.length} change${plain.length === 1 ? "" : "s"}`;
      title.appendChild(n);
    }
    title.addEventListener("click", () => {
      try { localStorage.setItem(CAL_SHUT_KEY, shut ? "0" : "1"); } catch { /* ok */ }
      hearingsShown = "";
      renderCaseFolders();
    });
  } else {
    title.innerHTML = `${icon("calendar", { size: 15 })}<span>Calendar changes</span>`;
  }
  head.appendChild(title);
  if (cal && cal.at) {
    const when = document.createElement("span");
    when.className = "cal-when";
    when.textContent = `${shut ? "· " : ""}from eCourt, ${caseLib.whenText(cal.at, now)}`;
    when.title = `E-Court Suite read the next ${cal.windowDays || 10} court days' agendas ${new Date(cal.at).toLocaleString()}; days it could not read change nothing. Changes are listed here through ${new Date(through).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}; later ones are written into the sheet without being listed.`;
    head.appendChild(when);
  }
  if (log.length) {
    const clear = document.createElement("button");
    clear.className = "link-btn cal-clear";
    clear.textContent = "Clear";
    clear.title = "Take these off the list (the sheet is not changed; a hearing to check stays until you decide)";
    clear.addEventListener("click", async () => { for (const e of log) if (e.kind !== "held") e.cleared = true; await calLogSave(); hearingsShown = ""; renderCaseFolders(); });
    head.appendChild(clear);
  }
  box.appendChild(head);
  for (const is of issues) {
    const p = document.createElement("div");
    p.className = "cal-item cal-issue" + (is.warn ? " warn" : "");
    p.textContent = is.text;
    if (is.title) p.title = is.title;
    if (is.action) {
      const b = document.createElement("button");
      b.className = "link-btn";
      b.textContent = is.action;
      b.addEventListener("click", async () => { const h = await sheetHandle(); if (h && (await permitted(h, "readwrite", true))) { calState.why = ""; renderCaseFolders(); } });
      p.appendChild(b);
    }
    box.appendChild(p);
  }
  for (const e of [...(shut ? log.filter((x) => x.kind === "held") : log)].sort((a, b) => (a.kind === "held") - (b.kind === "held") || b.at - a.at).slice(0, 12)) {
    const p = document.createElement("div");
    p.className = `cal-item k-${e.kind}${e.undone ? " undone" : ""}`;
    const said = calLib.changeText(e);
    const txt = document.createElement("span");
    txt.className = "cal-text";
    txt.textContent = said.text + (e.undone ? " — undone" : "");
    p.title = said.title;
    // The motion under the case, tagged as a hearing row tags it (the owner,
    // 2026-11-24: "calendar changes should show the motion type").
    const main = document.createElement("span");
    main.className = "cal-main";
    main.appendChild(txt);
    const hgRow = rowOf(e);
    const motion = String(e.motion || (hgRow && hgRow.motion) || "").trim();
    if (motion) {
      const tag = document.createElement("span");
      tag.className = "ci-motion cal-motion";
      tag.textContent = motion;
      tag.title = motion;
      main.appendChild(tag);
    }
    p.appendChild(main);
    const btn = (label, title, fn) => { const b = document.createElement("button"); b.className = "link-btn"; b.textContent = label; b.title = title; b.addEventListener("click", fn); p.appendChild(b); return b; };
    // Each change carries its case's eCourt link (the owner, 2026-11-24: "the
    // calendar changes should come with their own links to those cases in
    // e-court"), opened as a hearing row's eCourt button opens it: a Chrome
    // window of its own, the case's if one is open (caseWindowUrl).
    const hg = hgRow;
    const link = hearingLib.ecourtUrlOf(hg) || (hearingLib.isWebLink(e.url) ? e.url : "");
    if (link) {
      const who = hg || { caseName: e.caseName || e.caseText || "", caseNumber: e.caseNumber || "" };
      const b = btn("eCourt", `Open ${who.caseNumber || who.caseName || "this case"} in eCourt`, (ev) => { ev.stopPropagation(); window.open(hearingLib.caseWindowUrl(link, who, caseRunChats(who)), "_blank", "noopener"); });
      b.classList.add("cal-ecourt");
    }
    if ((e.kind === "added" || e.kind === "off") && !e.undone) btn("Undo", e.kind === "added" ? "Take this row back out of the sheet; it will not be added again" : "Take the red off: on calendar again", () => undoCalendar(e));
    if (e.kind === "held") {
      if (hg && !hg.mark) btn("Off calendar", "Mark it red in the sheet", async () => { e.resolved = true; calLog.push({ id: `${e.key}|off|${Date.now()}`, key: e.key, kind: "off", at: Date.now(), day: e.day, caseText: e.caseText, manual: true, cleared: true }); await calLogSave(); setHearingMark(hg, "off"); });
      btn("Keep", "It stays as it is; this is not asked again", async () => { e.resolved = true; calLog.push({ id: `${e.key}|kept|${Date.now()}`, key: e.key, kind: "kept", at: Date.now(), day: e.day, cleared: true }); await calLogSave(); hearingsShown = ""; renderCaseFolders(); });
    }
    box.appendChild(p);
  }
}

/** Done (the owner: "a button for me to indicate that I am done"): its Motion Type and Case Name cells green in the sheet; pressed again, Not done. */
function doneButton(hg) {
  const b = document.createElement("button");
  b.className = "ci-done";
  const done = hg.mark === "done";
  b.classList.toggle("on", done);
  b.setAttribute("aria-pressed", done ? "true" : "false");
  b.title = done ? `Not done: take the green off ${hg.caseName}'s Motion Type and Case Name cells in the sheet` : `Done: fill ${hg.caseName}'s Motion Type and Case Name cells green in the sheet, and copy its email subject`;
  iconise(b, "check", done ? "Not done" : "Done");
  b.addEventListener("click", async (e) => {
    e.stopPropagation();
    const copied = done ? "" : await copySubject(hg);
    motionMarkDone(hg, !done);
    setHearingMark(hg, done ? "" : "done", done ? "not done" : "done", copied);
  });
  return b;
}
/**
 * Marking a hearing Done puts its ruling email's subject on the clipboard
 * (the owner, 2026-12-22: hearing-sheet.js emailSubject). Copied on the click
 * itself, before the sheet is written, so the click still counts; the toast
 * says what went, or that nothing could.
 */
async function copySubject(hg) {
  const subject = hearingLib.emailSubject(hg);
  if (!subject) return "";
  try { await navigator.clipboard.writeText(subject); return `Subject copied: ${subject}`; }
  catch { return "The email subject could not be put on the clipboard."; }
}
function calendarButton(hg) {
  const b = document.createElement("button");
  b.className = "ci-cal";
  const off = hg.mark !== "off";
  b.title = off ? `Off calendar: fill ${hg.caseName}'s Motion Type and Case Name cells red in the sheet` : `On calendar: take the red off ${hg.caseName}'s row in the sheet`;
  iconise(b, off ? "calendar-x" : "calendar-check", off ? "Off calendar" : "On calendar");
  b.addEventListener("click", (e) => { e.stopPropagation(); setHearingMark(hg, off ? "off" : ""); });
  return b;
}

// Notes typed in a case's Date cell (hearing-sheet.js, dateNote): a sticky
// note before the case name, opened and closed with a click; which are open
// is kept across redraws.
const notesOpen = new Set();
// The rows whose tags past the first two were shown with a click on "+N", by noteKey.
const tagsOpen = new Set();
let noteEditing = ""; // the note being written: the list is not redrawn under it
const noteKey = (hg) => (hg.undated ? "undated:" + hg.caseNumber : `${hg.sheet}|${hg.row}|${hg.caseName}`);

// The case selected on the Hearings list (its buttons open with it), by
// noteKey; kept across redraws, cleared by Escape or a second click.
//
// Opened by a click (the owner, 2026-12-04: "lets switch back to defualt off,
// on on click"; for a while, 2026-12-03, they opened on hover instead) on a
// hearing marked done. Every other hearing shows its buttons without one
// (hearing-sheet.js, buttonsPinned: "show them on all cases except those that
// are marked done"); such a row is `.pinned`, carries its bar from the
// redraw, and a click leaves it as it is.
//
// The bar is always under its row. Opening a case below an open one closes
// the bar above it and pulls the row up; where the page can scroll back by
// as much, it does (`keepRowPut`), and the row stays under the pointer.
let selectedHearing = "";
// The days folded to their band that were opened with a click (by day), kept
// across redraws: a day every hearing on it is done folds unless opened here.
const unfoldedDays = new Set();
// A test turns the open bars off to try the click on every row.
const pinOff = () => window.__noPin === true;
function selectHearing(row, key, on) {
  const list = document.getElementById("hearing-list");
  const keep = on && row ? keepRowPut(row) : () => {};
  for (const r of list ? list.querySelectorAll(".hearing-row.selected") : []) {
    if (r === row && on) continue;
    r.classList.remove("selected");
    r.querySelector(".hearing-tools")?.remove();
    r.querySelector(".hearing-item")?.setAttribute("aria-expanded", "false");
  }
  selectedHearing = on ? key : "";
  if (on && row && !row.classList.contains("selected") && !row.classList.contains("pinned")) {
    row.classList.add("selected");
    if (row.__tools) row.appendChild(row.__tools());
    row.querySelector(".hearing-item")?.setAttribute("aria-expanded", "true");
  }
  keep();
}
/**
 * Where `row` stands on screen now; the function returned scrolls the page
 * (the list's nearest scrolling box) back by however far the row has moved
 * since, as far as the page can scroll.
 */
function keepRowPut(row) {
  const top = row.getBoundingClientRect().top;
  return () => {
    if (!row.isConnected) return;
    const moved = row.getBoundingClientRect().top - top;
    if (Math.abs(moved) < 1) return;
    let box = row.parentElement;
    while (box && box !== document.body) {
      const oy = getComputedStyle(box).overflowY;
      if ((oy === "auto" || oy === "scroll") && box.scrollHeight > box.clientHeight) break;
      box = box.parentElement;
    }
    if (!box || box === document.body) box = document.scrollingElement || document.documentElement;
    box.scrollTop += moved;
  };
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !selectedHearing) return;
  if (e.target && /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName)) return;
  if (document.querySelector(".hearing-row.selected")) selectHearing(null, "", false);
});

// ---- Home: keyboard shortcuts for the hearings --------------------------------
//
// The owner (2026-12-13): hotkeys to "jump to the next hearing, open its
// E-Court page, or open its folder without the mouse ... but keep mouse
// options too, and make it a setting I can turn off." One hearing is HELD
// (`.kb-cursor`, by noteKey, kept across redraws): N holds the next one still
// to work, J K and the arrows the one below or above, a click the one
// clicked; E opens its eCourt page and O or Enter its case folder, each
// through the row's own button's code (openEcourt, the row's openIt), so a
// key and a click can never open differently. With none held, E and O take
// the next hearing still to work. Which key means what is hearing-sheet.js's
// (homeKeyAction); nothing here takes a key from a field, a dialog, or a tab
// in front of Home. On unless switched off in Home's settings menu
// (#home-keys-toggle), kept in localStorage so every PDF+ window follows it.
const HOME_KEYS_OFF = "pdfplusHomeKeysOff";
function homeKeysOn() {
  try { return localStorage.getItem(HOME_KEYS_OFF) !== "1"; } catch { return true; }
}
let heldHearing = "";
// Every hearing's row, those inside a folded day too (allHearingRows), and
// the ones shown, which J and K stop on (hearingRows).
const allHearingRows = () => [...document.querySelectorAll("#hearing-list .hearing-row")].filter((r) => r.__hg);
const hearingRows = () => allHearingRows().filter((r) => !r.hidden);
/** Open the folded day `row` stands in, so the row is drawn; resolves to the row as drawn again (or as it was). */
async function openFoldedDay(row, find) {
  if (!row || !row.hidden || !row.dataset.fold) return row;
  unfoldedDays.add(row.dataset.fold);
  hearingsShown = "";
  renderCaseFolders();
  for (let i = 0; i < 80; i++) {
    const again = find();
    if (again && !again.hidden) return again;
    await new Promise((r) => setTimeout(r, 50));
  }
  return find();
}
function holdHearing(row, { scroll = true, open = false } = {}) {
  for (const r of document.querySelectorAll("#hearing-list .hearing-row.kb-cursor")) if (r !== row) r.classList.remove("kb-cursor");
  heldHearing = row && homeKeysOn() ? row.__selKey : "";
  if (!heldHearing) { row?.classList.remove("kb-cursor"); return; }
  row.classList.add("kb-cursor");
  // Held by a key, a closed case opens its buttons, as a click does (the
  // owner's spec, 2026-12-18).
  if (open && !row.classList.contains("pinned") && !row.classList.contains("selected")) selectHearing(row, row.__selKey, true);
  if (scroll) row.scrollIntoView({ block: "nearest" });
}
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || !hearingLib || !homeKeysOn()) return;
  if (!(homeOpen || !tabs.length) || document.querySelector("dialog[open]")) return;
  const t = e.target instanceof Element ? e.target : null;
  const where = {
    field: !!t && (/^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName) || t.isContentEditable),
    button: !!t && !!t.closest("button, a[href], summary, [role=button]"),
    hearing: !!t && t.matches(".hearing-item"),
    list: !t || t === document.body || t === document.documentElement || !!t.closest("#hearing-list"),
  };
  if (e.key === "Escape") { if (heldHearing && !where.field) holdHearing(null); return; }
  const act = hearingLib.homeKeyAction(e, where);
  if (!act) return;
  const rows = hearingRows();
  if (!rows.length) return;
  const at = where.hearing && act === "open" ? rows.indexOf(t.closest(".hearing-row")) : rows.findIndex((r) => r.__selKey === heldHearing);
  // Enter opens only a hearing that is held: pressed on nothing, it is no one's.
  if (act === "open" && e.key === "Enter" && at < 0) return;
  e.preventDefault();
  // N follows the open rule: the next READY case (hearing-sheet.js,
  // hearingToWork, off each row's readiness), else the next not done.
  const toWork = () => hearingLib.hearingToWork(rows.map((r) => ({ date: r.__hg.date, mark: r.__hg.mark, state: r.__ready || "" })), at, Date.now());
  if (act === "work") {
    const i = toWork();
    if (i < 0) shellToast("No hearing on the list is left to work.", 3000); else holdHearing(rows[i], { open: true });
    return;
  }
  if (act === "down" || act === "up") {
    holdHearing(rows[at < 0 ? (act === "down" ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, at + (act === "down" ? 1 : -1)))], { open: true });
    return;
  }
  const row = rows[at < 0 ? toWork() : at];
  if (!row) { shellToast("No hearing on the list is left to work.", 3000); return; }
  holdHearing(row, { open: true });
  const hg = row.__hg;
  if (act === "ecourt") {
    if (hearingLib.ecourtUrlOf(hg)) openEcourt(hg);
    else shellToast(`No eCourt link for ${hg.caseNumber || hg.caseName}.`, 4000);
  } else row.__open();
});
// ---- Home: find a case (Ctrl+K) -------------------------------------------------
//
// The owner (2026-12-13) approved "a search box (Ctrl+K) that jumps to any
// case by number or party name". The box (Find case in the tab strip, or
// Ctrl+K from Home or any tab) searches every hearing on the sheet, listed
// on Home now or not, and every case folder Home knows (hearing-sheet.js,
// caseSearch). Enter or a click goes to the hearing's row on Home and holds
// it there, showing it first where a filter, Show off calendar or Show
// previous hid it; Ctrl+Enter or the result's folder button opens the case
// folder through the row's own openIt, and its eCourt button is openEcourt:
// nothing is opened a second way. A folder with no hearing has only its
// folder to open. Ctrl+K is one of Home's keys and goes with them when they
// are switched off; the strip button stays.
let switchData = null;
let switchDlg = null;
const isFolderPlace = (p) => !!p && (p.kind === "folder" || p.kind === "opened") && !!(p.handle || (p.row && p.row.handle));
function caseSwitchTitle() {
  const b = document.getElementById("case-switch");
  if (b) b.title = "Find a case: type a case number or a party's name to go to its hearing on Home, or open its folder" + (homeKeysOn() ? " (Ctrl+K)" : "");
  // The field's Ctrl+K hint goes with the key.
  const hint = b && b.querySelector(".cs-hint");
  if (hint) hint.hidden = !homeKeysOn();
}
caseSwitchTitle();
function caseSwitchKey(e) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key !== "k" && e.key !== "K") || !homeKeysOn()) return;
  e.preventDefault();
  e.stopPropagation();
  if (switchDlg) switchDlg.__close(); else openCaseSwitch();
}
document.addEventListener("keydown", caseSwitchKey);
document.getElementById("case-switch")?.addEventListener("click", () => openCaseSwitch());

/** Everything the box searches: the sheet's hearings, then the folders none of the listed hearings stands on. */
function caseSwitchEntries() {
  if (!switchData || !hearingLib) return [];
  const taken = new Set();
  const entries = switchData.hearings.map((hg) => {
    const it = switchData.items.find((x) => x.hg === hg);
    const place = it && isFolderPlace(it.place) ? it.place : null;
    if (place) taken.add(place);
    // A case with no hearing date ranks as the calendar's lowest day: today's.
    return { kind: "hearing", hg, number: hg.caseNumber || "", name: hg.undated ? (hg.named ? hg.caseName : "") : hg.caseName || "", motion: hg.motion || "", folder: place ? place.name : "", date: hg.undated ? new Date().setHours(0, 0, 0, 0) : hg.date || 0, mark: hg.mark || "" };
  });
  const seen = new Set();
  for (const p of switchData.places) {
    if (!isFolderPlace(p) || taken.has(p)) continue;
    const key = (p.chain || [p.name]).join("/") + "|" + (p.root ? p.root.name : "");
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ kind: "folder", place: p, number: hearingLib.caseNumbersIn(p.name).join(" "), name: p.name });
  }
  return entries;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function openPlaceFolder(p) {
  const h = p.handle || (p.row && p.row.handle);
  if (!(await permitted(h, "readwrite", true))) return;
  try { await openCaseFolder(h, { inWindow: true }); }
  catch { shellToast(`“${p.name}” could not be opened — it may have been moved or deleted.`, 5000); renderCaseFolders(); }
}
/** The hearing's row on Home, shown first where the list hides it; null where Home does not list it at all. */
async function showHearingRow(hg) {
  const key = noteKey(hg);
  const find = () => allHearingRows().find((r) => r.__selKey === key) || null;
  showHome(true);
  let row = find();
  if (!row) {
    const today = new Date().setHours(0, 0, 0, 0);
    hearingFilter = "";
    if (hg.mark === "off") hearingsAll = true;
    if (hg.date && hg.date < today) hearingsPast = true;
    hearingsShown = "";
    renderCaseFolders();
    for (let i = 0; i < 80 && !(row = find()); i++) await sleep(50);
  }
  if (!row) return null;
  // Inside a day folded to its band: the day opened first.
  row = await openFoldedDay(row, find);
  if (!row) return null;
  holdHearing(row, { scroll: false });
  row.scrollIntoView({ block: "center" });
  row.classList.remove("switch-hit");
  void row.offsetWidth;
  row.classList.add("switch-hit");
  setTimeout(() => row.classList.remove("switch-hit"), 1600);
  return row;
}
async function caseSwitchGo(entry, what) {
  if (entry.kind === "folder") { await openPlaceFolder(entry.place); return; }
  const hg = entry.hg;
  if (what === "ecourt") { openEcourt(hg); return; }
  const row = await showHearingRow(hg);
  if (row) { if (what === "open") row.__open(); return; }
  // Home lists no hearing that far back: its folder, where one still stands.
  const place = hearingLib.findPlace(hg, (switchData ? switchData.places : []).filter(isFolderPlace));
  const said = `${hg.caseNumber || hg.caseName}${hg.date ? " of " + hearingLib.shortDate(hg.date, Date.now()) : ""} is on the sheet (${hg.sheet}, row ${hg.row}) but too far back for Home's list`;
  if (place) { shellToast(`${said}; opening its folder, ${place.name}.`, 6000); await openPlaceFolder(place); }
  else shellToast(`${said}, and no folder of its case was found.`, 7000);
}
async function openCaseSwitch() {
  if (switchDlg) { switchDlg.querySelector("input").focus(); return; }
  if (!hearingLib) hearingLib = await import("./viewer/hearing-sheet.js");
  if (switchDlg) return;
  const dlg = document.createElement("dialog");
  switchDlg = dlg;
  dlg.className = "case-switch-dialog";
  dlg.innerHTML = `<div class="cs-top">${icon("search", { size: 17 })}<input type="text" role="combobox" aria-expanded="true" aria-controls="cs-list" aria-label="Find a case" placeholder="Case number or party name" autocomplete="off" spellcheck="false"></div><div id="cs-list" class="cs-list" role="listbox" aria-label="Cases"></div><p class="cs-foot"></p>`;
  const input = dlg.querySelector("input");
  const listEl = dlg.querySelector(".cs-list");
  const foot = dlg.querySelector(".cs-foot");
  let found = [], at = 0, waiting = !switchData;
  const close = () => { if (switchDlg !== dlg) return; switchDlg = null; dlg.close(); dlg.remove(); };
  dlg.__close = close;
  const go = (entry, what) => { close(); caseSwitchGo(entry, what).catch((e) => { console.warn(e); shellToast(String((e && e.message) || e), 6000); }); };
  const mark = () => {
    [...listEl.children].forEach((el, i) => { el.classList.toggle("at", i === at); el.setAttribute("aria-selected", i === at ? "true" : "false"); });
    const el = listEl.children[at];
    if (el) { el.scrollIntoView({ block: "nearest" }); input.setAttribute("aria-activedescendant", el.id); } else input.removeAttribute("aria-activedescendant");
  };
  const draw = () => {
    const now = Date.now();
    const all = caseSwitchEntries();
    found = hearingLib.caseSearch(all, input.value, now, 12);
    at = Math.min(at, Math.max(0, found.length - 1));
    listEl.textContent = "";
    found.forEach((en, i) => {
      const el = document.createElement("div");
      el.className = "cs-row" + (en.kind === "hearing" && en.mark ? " mark-" + en.mark : "");
      el.id = "cs-row-" + i;
      el.setAttribute("role", "option");
      const main = document.createElement("span");
      main.className = "cs-main";
      const num = document.createElement("span");
      num.className = "cs-num";
      const name = document.createElement("span");
      name.className = "cs-name";
      const sub = document.createElement("span");
      sub.className = "cs-sub";
      const btns = document.createElement("span");
      btns.className = "cs-btns";
      const btn = (iconName, label, title, what) => {
        const b = document.createElement("button");
        b.type = "button";
        b.tabIndex = -1;
        b.innerHTML = `${icon(iconName, { size: 15 })}<span>${label}</span>`;
        b.title = title;
        b.addEventListener("click", (e) => { e.stopPropagation(); go(en, what); });
        btns.appendChild(b);
      };
      if (en.kind === "hearing") {
        const hg = en.hg;
        const lead = en.number ? new RegExp("^\\s*" + en.number + "(?![A-Za-z0-9])[\\s,:;-]*", "i") : null;
        num.textContent = en.number;
        name.textContent = lead && lead.test(en.name) ? en.name.replace(lead, "") : en.name;
        const when = hg.date ? hearingLib.dayText(hg.date, now) : hg.dateText || "No date";
        sub.textContent = [when, en.motion, en.mark === "done" ? "Done" : en.mark === "off" ? "Off calendar" : "", en.folder && en.folder !== en.name ? "Folder: " + en.folder : ""].filter(Boolean).join(" · ");
        el.title = `Go to this hearing on Home (Enter)${en.folder ? "; open its case folder (Ctrl+Enter)" : "; look for its case folder (Ctrl+Enter)"}${hg.undated ? "\nAdded by its case number, with no hearing date." : `\nFrom the hearings sheet: ${hg.sheet}, row ${hg.row}.`}`;
        if (hearingLib.ecourtUrlOf(hg)) btn("external", "eCourt", "Open this case's eCourt page in a Chrome window", "ecourt");
        btn(en.folder ? "folder" : "search", en.folder ? "Folder" : "Find folder…", en.folder ? `Open ${en.folder}, the whole case folder, in a window of its own (Ctrl+Enter)` : "Pick this case's folder (Ctrl+Enter)", "open");
      } else {
        const p = en.place;
        const lead = en.number ? new RegExp("^\\s*" + en.number.split(" ")[0] + "(?![A-Za-z0-9])[\\s,:;-]*", "i") : null;
        num.textContent = lead && lead.test(en.name) ? en.number.split(" ")[0] : "";
        name.textContent = num.textContent ? en.name.replace(lead, "") || en.name : en.name;
        sub.textContent = "Case folder, no hearing on the sheet" + (p.inTree && p.chain && p.chain.length > 1 ? " · in " + p.chain.slice(0, -1).join(" › ") : p.inTree && p.root ? " · in " + p.root.name : "");
        el.title = `Open ${en.name}, the whole case folder, in a window of its own (Enter)`;
        btn("folder", "Folder", el.title, "open");
      }
      main.append(num, name);
      el.append(main, sub, btns);
      el.addEventListener("click", () => go(en, "show"));
      el.addEventListener("mousemove", () => { if (at !== i) { at = i; mark(); } });
      listEl.appendChild(el);
    });
    mark();
    foot.textContent = waiting ? "Reading Home's lists…"
      : !all.length ? "No hearings sheet is linked and no case folder is listed yet: nothing to search."
        : !found.length ? "No case matches. Every word typed must be in its number, a party's name or its folder's name."
          : "Enter: go to it on Home · Ctrl+Enter: open its folder · ↑ ↓ · Esc";
  };
  input.addEventListener("input", () => { at = 0; draw(); });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (found.length) { at = (at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length; mark(); }
    } else if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      if (found[at]) go(found[at], e.ctrlKey || e.metaKey ? "open" : "show");
    }
  });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
  document.body.appendChild(dlg);
  dlg.showModal();
  input.focus();
  draw();
  // Home's lists as they stand now: read again behind the box, and at once
  // where this window has not drawn Home yet (a document opened first).
  const before = switchData;
  renderCaseFolders();
  for (let i = 0; i < 200 && switchDlg === dlg && switchData === before; i++) await sleep(50);
  if (switchDlg === dlg) { waiting = false; draw(); }
}

/** A row button as the selected case's bar shows it: its icon, then its name in words. */
function labelTools(el) {
  for (const b of el.matches(".ci-ico") ? [el] : el.querySelectorAll(".ci-ico")) {
    if (b.querySelector(".tl-label")) continue;
    const t = document.createElement("span");
    t.className = "tl-label";
    t.textContent = b.getAttribute("aria-label") || b.title || "";
    b.appendChild(t);
  }
  return el;
}

/** The case numbers the files in a listing carry ("Register of Actions 25STCV12345.pdf"). */
function listingNumbers(listing) {
  const out = new Set();
  for (const f of (listing && listing.files) || []) for (const n of hearingLib.caseNumbersIn(f.name)) out.add(n);
  return [...out];
}
/** A case folder's row as the matching takes it (hearing-sheet.js, placeMatches). */
function placeOfRow(r) {
  return { name: r.name, kind: r.today ? "folder" : "opened", numbers: listingNumbers(r.listing), row: r };
}

/**
 * Downloads' own entries as places a hearing's case may stand: its folders,
 * its zips and the loose files whose names carry a case number, but no Order
 * Template Input sheet more than two days old. Names only (no file is opened
 * but those sheets, for their time), read again every DOWNLOADS_INDEX_MS.
 */
async function downloadsIndex(dl) {
  const now = Date.now();
  if (downloadsIndexSeen && downloadsIndexSeen.name === dl.name && now - downloadsIndexSeen.at < DOWNLOADS_INDEX_MS) return downloadsIndexSeen.places;
  const places = [];
  for await (const [name, entry] of dl.entries()) {
    if (entry.kind === "directory") places.push({ name, kind: "folder", handle: entry, parent: dl, root: dl, chain: [name] });
    else if (/\.zip$/i.test(name)) places.push({ name, kind: "zip" });
    else if (hearingLib.caseNumbersIn(name).length) {
      // An Order Template Input sheet left from an earlier motion in the case
      // is no sign of this hearing's papers (looseFileCounts): only its time
      // is read, and only for it.
      let at = 0;
      if (hearingLib.ORDER_TEMPLATE_RE.test(name)) { try { at = (await entry.getFile()).lastModified; } catch { at = 0; } }
      if (hearingLib.looseFileCounts(name, at, now)) places.push({ name, kind: "file" });
    }
  }
  downloadsIndexSeen = { at: now, name: dl.name, places };
  return places;
}

/** "Hearing Fri, Nov 20 · Demurrer", as a case folder's row says it. */
function hearingWhen(hg, now) {
  const when = hg.date ? hearingLib.dayText(hg.date, now) : hg.dateText;
  const mark = hg.mark === "done" ? " (done)" : hg.mark === "off" ? " (off calendar)" : "";
  return `Hearing ${when}${hg.motion ? " · " + hg.motion : ""}${mark}`;
}

function ecourtButton(hg) {
  const b = document.createElement("button");
  b.className = "ci-ecourt";
  b.title = `eCourt: open ${hg.caseNumber || hg.caseName} (${hearingLib.isWebLink(hg.url) ? "the hearings sheet's link" : hg.ecourtFrom === "sheet" ? "the link on another row of this case in the hearings sheet" : "the link E-Court Suite read from eCourt's calendar; this row of the hearings sheet has none"})`;
  if (homeKeysOn()) b.title += "\nKeyboard: E, on the hearing held (N holds the next one still to work)";
  iconise(b, "external", "eCourt");
  b.addEventListener("click", (e) => { e.stopPropagation(); openEcourt(hg); });
  return b;
}
// ---- Workup Search: a button where a workup names the case ------------------
// The owner (2026-12-17): "where there exists a workup search tentative for
// that case add a button for it in PDF+ on that case hearing page". PDF+'s
// desktop program asks Workup Search (or its index file) how many workups
// carry the case number (desktop/main.js, "Workup Search"); the button shows
// only where that is one or more, and opens Workup Search searched for the
// case. Not in the web app, which cannot reach Workup Search.
const WORKUP_TTL_MS = 10 * 60 * 1000;
const workupSeen = new Map(); // case number -> { at, count, ask }
function workupCan() { return !!(window.pdfplusNative && typeof window.pdfplusNative.workupCount === "function"); }
/** How many workups carry `num` (null: not known), asked at most every ten minutes. */
function workupCountOf(num) {
  const key = String(num || "").trim().toUpperCase();
  if (!key || !workupCan()) return Promise.resolve(null);
  const now = Date.now();
  const seen = workupSeen.get(key);
  if (seen && now - seen.at < WORKUP_TTL_MS) return seen.ask;
  const ask = window.pdfplusNative.workupCount(key)
    .then((r) => (r && r.ok && typeof r.count === "number" ? r.count : null))
    .catch(() => null);
  workupSeen.set(key, { at: now, ask });
  return ask;
}
/**
 * Workup Search's button for a hearing, put into `slot` (an element already
 * on the page) once the count says a workup names the case; `make` styles it
 * for where it stands.
 */
function addWorkupButton(hg, slot, make) {
  const num = hg && hg.caseNumber;
  if (!num || !slot || !workupCan()) return;
  workupCountOf(num).then((n) => {
    if (!n || !slot.isConnected || slot.querySelector(".ci-workup")) return;
    const b = document.createElement("button");
    b.className = "ci-workup";
    b.title = `Workup Search: ${n === 1 ? "a workup names" : n + " workups name"} ${num}. Opens Workup Search searched for it (started first if it is not running).`;
    b.addEventListener("click", async (e) => {
      e.stopPropagation();
      b.disabled = true;
      try {
        const r = await window.pdfplusNative.workupOpen(num);
        if (!r || !r.ok) shellToast((r && r.error) || "Workup Search did not open.", 7000);
      } catch (err) { shellToast(String((err && err.message) || err), 6000); }
      finally { b.disabled = false; }
    });
    make(b, n);
  });
}

function openEcourt(hg, { docs = false } = {}) {
  const url = hearingLib.ecourtUrlOf(hg);
  if (!url) return;
  // Marked with its case: E-Court Suite puts it in the window the case's
  // Claude chat is in, if one is open (hearing-sheet.js caseWindowUrl).
  // `docs`: E-Court Suite presses its Documents button there once the page is
  // up (from "Not downloaded").
  window.open(hearingLib.caseWindowUrl(url, hg, caseRunChats(hg), { docs }), "_blank", "noopener");
}
/** The chats of a case's recent Claude runs (newest first), for its eCourt link (caseWindowUrl). */
function caseRunChats(hg) {
  if (!runsLib || !runsSeen || !hg || !hg.caseNumber) return [];
  try { return runsOfHearing(hg, runsSeen.runs, "", Date.now()).map((r) => r.url).filter(Boolean); } catch { return []; }
}

/**
 * The hearings on the list, each with where its case stands:
 * { items: [{ hg, place, r, older, controls }], all, open, downloaded, matched }.
 * `r` is the case folder's row (one of `rows`; a Downloads folder the Case
 * folders list did not hold is added to `rows` here), `controls` true on the
 * first hearing of each folder only, which carries its buttons. `matched` is
 * the set of rows on a hearing's row.
 */
/** Whether a folder is inside Downloads (any depth). */
async function isInDownloads(dl, h) {
  if (!dl || !h || typeof dl.resolve !== "function") return false;
  try { const p = await dl.resolve(h); return Array.isArray(p) && p.length > 0; } catch { return false; }
}
/**
 * The cases with no hearing date as items of the hearing list (the owner,
 * 2026-12-22: "just treat \"No hearing date\" like the lowest value on the
 * calendar ... That way we don't need to have a separate stat line or header
 * row for them"), each matched to where it stands as a hearing is
 * (matchPlace: a folder picked with Find its folder…, else its case number in
 * a folder's name or files, else its name). Each carries a hearing as the
 * rows read one (`hg`, with `undated`: the case as kept, and `view`: what
 * eCourt said of it, undated-cases.js caseView); `r` joins `hv.matched`, so
 * the folder is not listed again under Case folders.
 */
async function undatedItems(rows, hv, dl, dlState, now) {
  const list = undatedList();
  if (!list.length) return [];
  const places = hv.places && hv.places.length ? hv.places : await homePlaces(rows, dl, dlState);
  if (!hv.places || !hv.places.length) hv.places = places;
  const lookups = undatedLookups(hv.briefing);
  const links = await hearingLinks();
  noteUndatedDockets(list, lookups, now);
  const owners = new Set([...(hv.items || [])].filter((it) => it.controls).map((it) => it.r));
  // Newest added first, as they were listed; Done ones stay in place with their ✓.
  const out = [];
  for (const c of [...list].sort((a, b) => (b.added || 0) - (a.added || 0))) {
    const lk = lookups.get(c.caseNumber);
    const view = undatedLib.caseView(c, lk);
    const nameText = (view.name && view.name.toUpperCase()) || (view.state === "waiting" ? "Looking it up on eCourt…" : view.state === "ok" ? "Name not read from eCourt" : view.state === "signin" ? "eCourt sign-in needed" : "Not found on eCourt");
    const hg = {
      undated: c, view, lookup: lk && lk.state === "ok" ? lk : null,
      caseNumber: c.caseNumber, caseName: nameText, named: !!view.name,
      motion: undatedLib.motionOf(c, lk), date: 0, dateText: UNDATED_DAY,
      mark: c.done ? "done" : "", note: c.note || "", url: view.url || "", sheet: "", row: 0,
    };
    // Matched by its number, and by the name eCourt gave where it gave one.
    const { place, r, older } = await matchPlace({ ...hg, caseName: view.name || "" }, places, links, rows, now);
    const fh = r ? r.handle : place && (place.kind === "folder" || place.kind === "opened") ? place.handle || (place.row && place.row.handle) : null;
    const item = { hg, place, r, older, controls: false, inDl: dlState === "ok" && fh ? await isInDownloads(dl, fh) : false };
    if (r && !owners.has(r)) { owners.add(r); item.controls = true; }
    if (r) hv.matched.add(r);
    item.pins = fh ? await pageNotesOf(fh) : [];
    out.push(item);
  }
  return out;
}
// Each case's docket count as eCourt last gave it, and each rise since
// (undated-cases.js noteDocket), for the new-filing flag; kept on this
// computer, like the list.
const UNDATED_DOCKET_KEY = "pdfplusUndatedDocket";
let undatedDocket = null;
function noteUndatedDockets(list, lookups, now) {
  if (!undatedDocket) { try { undatedDocket = JSON.parse(localStorage.getItem(UNDATED_DOCKET_KEY) || "{}") || {}; } catch { undatedDocket = {}; } }
  let moved = false;
  for (const c of list) if (undatedLib.noteDocket(undatedDocket, c.caseNumber, lookups.get(c.caseNumber), now)) moved = true;
  for (const k of Object.keys(undatedDocket)) if (!list.some((c) => c.caseNumber === k)) { delete undatedDocket[k]; moved = true; }
  if (moved) { try { localStorage.setItem(UNDATED_DOCKET_KEY, JSON.stringify(undatedDocket)); } catch { /* kept for this session */ } }
}
/** The day band the cases with no hearing date stand under, first on the list. */
const UNDATED_DAY = "No hearing date";

/**
 * Where each case may stand: the folders listed (opened here, today's in
 * Downloads), then everything else in Downloads, by name, then the folders
 * on the Folders list. The hearings and the cases with no hearing date are
 * matched against the same places.
 */
async function homePlaces(rows, dl, dlState) {
  const places = rows.map(placeOfRow);
  if (dlState === "ok") {
    let idx = [];
    try { idx = await downloadsIndex(dl); } catch { idx = []; }
    for (const p of idx) if (!(p.kind === "folder" && rows.some((r) => r.name === p.name))) places.push({ ...p });
  }
  // The folders on the Folders list, where a case moved from Home stands: it
  // stays on its hearing's row until the hearing has passed.
  for (const p of await treeIndex()) {
    let dup = false;
    for (const r of rows) if (r.name === p.name) { try { if (await r.handle.isSameEntry(p.handle)) { dup = true; break; } } catch { /* gone */ } }
    if (!dup && !places.some((x) => x.kind === "folder" && x.handle && x.name === p.name && x.root === p.root && x.chain.join("/") === p.chain.join("/"))) places.push({ ...p });
  }
  return places;
}

/**
 * Where a hearing's case stands: { place, r, older }. A folder the operator
 * pointed it at (locateCase) first, else findPlace, a folder nothing was
 * written in for two months set aside (placeStale). A folder found that
 * `rows` lacks joins it. Hearings and the cases with no hearing date alike.
 */
async function matchPlace(hg, places, links, rows, now) {
  // A folder the operator pointed this hearing at (locateCase) is its own,
  // whatever its name; one gone or unreadable is no place.
  let place = null, r = null, older = null;
  const link = links.find((l) => l.key === linkKey(hg));
  let linked = null;
  if (link) {
    for (const p of places) {
      const h = p.handle || (p.row && p.row.handle);
      if (!h || p.name !== link.handle.name) continue;
      try { if (await h.isSameEntry(link.handle)) { linked = p; break; } } catch { /* gone */ }
    }
    if (!linked && (await permitted(link.handle, "read", false)) && (await cachedListing(link.handle, now))) {
      linked = { name: link.handle.name, kind: "folder", handle: link.handle, parent: null, root: null, chain: [link.handle.name], linked: true };
      places.push(linked);
    }
  }
  // A folder nothing was written in for two months is an earlier motion's
  // in the same case (hearing-sheet.js placeStale): set aside, and the next
  // place looked for. A link made within that time stands whatever the
  // folder's age; an older one was made for the earlier motion too.
  const linkHolds = !!link && now - (link.at || 0) <= hearingLib.PLACE_STALE_MS;
  const aside = new Set();
  for (;;) {
    place = linked && !aside.has(linked) ? linked : hearingLib.findPlace(hg, places.filter((p) => !aside.has(p)));
    r = place ? place.row || null : null;
    const isFolder = !!place && (place.kind === "folder" || place.kind === "opened");
    const listing = r ? r.listing : isFolder && place.handle ? await cachedListing(place.handle, now) : null;
    if (isFolder && listing && !(place === linked && linkHolds) && hearingLib.placeStale(hg, caseLib.lastActivity(listing), now)) {
      if (!older) older = { name: place.name, at: caseLib.lastActivity(listing) };
      aside.add(place);
      continue;
    }
    if (!r && isFolder && place.handle && listing) {
      r = { name: place.name, handle: place.handle, listing, opened: 0, today: false, parent: place.parent || null, root: place.root || null, chain: place.chain || [place.name], inTree: !!place.inTree };
      rows.push(r);
      place.row = r;
    }
    break;
  }
  return { place, r, older };
}
async function hearingItems(rows, sheet, dl, dlState, now) {
  const empty = { items: [], all: [], open: [], shownAll: [], downloaded: 0, pastCount: 0, matched: new Set() };
  if (!sheet.hearings.length) return empty;
  const places = await homePlaces(rows, dl, dlState);
  const all = hearingLib.upcoming(sheet.hearings, now, { all: true });
  const open = all.filter((h) => !h.mark);
  // A hearing marked done stays listed, with its ✓, until it has passed (the
  // owner: "There should be a checkmark next to it on the home screen
  // indicating it is done"); one off calendar only with Show off calendar.
  const shownAll = hearingsAll ? all : all.filter((h) => h.mark !== "off");
  // The hearings already past, newest first, for Show previous.
  const today0 = new Date(now).setHours(0, 0, 0, 0);
  const pastAll = sheet.hearings.filter((h) => h.date && h.date < today0 && h.date >= today0 - PAST_DAYS * 86400000)
    .sort((a, b) => b.date - a.date || a.row - b.row);
  const pastShown = hearingsAll ? pastAll : pastAll.filter((h) => h.mark !== "off");
  const list = shownAll.slice(0, HEARING_ROWS_MAX).concat(hearingsPast ? pastShown.slice(0, HEARING_ROWS_MAX) : []);
  const items = [];
  const owner = new Map();
  const links = await hearingLinks();
  for (const hg of list) {
    const { place, r, older } = await matchPlace(hg, places, links, rows, now);
    const fh = r ? r.handle : place && (place.kind === "folder" || place.kind === "opened") ? place.handle || (place.row && place.row.handle) : null;
    const item = { hg, place, r, older, controls: false, inDl: dlState === "ok" && fh ? await isInDownloads(dl, fh) : false };
    if (r && !owner.has(r)) { owner.set(r, item); item.controls = true; }
    item.pins = fh ? await pageNotesOf(fh) : []; // the notes pinned to its pages
    items.push(item);
  }
  const downloaded = open.filter((h) => {
    const it = items.find((x) => x.hg === h);
    const p = it ? it.place : hearingLib.findPlace(h, places);
    return p && (p.kind === "folder" || p.kind === "opened");
  }).length;
  return { items, all, open, shownAll, downloaded, pastCount: pastShown.length, matched: new Set(owner.keys()), places };
}

// The folder's status and the Claude run take the room their widest row
// needs, no more (the owner, 2026-11-24: the case name had been cut to
// "Doe…" beside columns half empty); each still one column down the list.
// Measured while the list is on screen; hidden, the CSS defaults stand.
function fitColumns(listEl) {
  // Not on screen: drawn again (and measured) on the next look.
  if (!listEl.isConnected || !listEl.getClientRects().length) { hearingsShown = ""; return; }
  listEl.classList.add("measuring");
  const widest = (sel) => Math.max(0, ...[...listEl.querySelectorAll(sel)].map((e) => Math.ceil(e.getBoundingClientRect().width)));
  const st = widest(".ci-status-col"), run = widest(".ci-run.has");
  listEl.classList.remove("measuring");
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  if (st) listEl.style.setProperty("--status-w", clamp(st + 6, 110, 290) + "px");
  if (run) listEl.style.setProperty("--run-w", clamp(run + 2, 96, 210) + "px");
}

const LOCKED_STATUS = { text: "Click to allow", title: "The browser wants your leave to read this folder again.", tone: "idle" };

// --- Home: weeks ahead -------------------------------------------------------
// ---- Home: time per motion ---------------------------------------------------
// The owner (2026-12-22): where Claude runs were made on a case, a motion
// took the time from its first run to when it was marked done, shared with
// the motions worked meanwhile, and never more than 9 hours a day across all
// of them. viewer/motion-time.js holds the rules; here Home notes each look's
// runs and done marks (Claude Run Status.json keeps a case's latest run only,
// and the sheet says done but not when), then lays the motions out.
let motionLib = null;
function motionStore() {
  let text = "";
  try { text = localStorage.getItem(motionLib.SPANS_KEY) || ""; } catch { text = ""; }
  return motionLib.parseStore(text);
}
function motionSave(store) {
  try { localStorage.setItem(motionLib.SPANS_KEY, motionLib.serializeStore(store)); } catch { /* full: noted again on the next look */ }
}
/** Done pressed (or Not done) in PDF+: the moment is the motion's done time. */
async function motionMarkDone(hg, done) {
  try {
    if (!motionLib) motionLib = await import("./viewer/motion-time.js");
    const store = motionStore();
    motionLib.markDone(store, motionLib.hearingKey(hg), Date.now(), done);
    motionSave(store);
  } catch { /* the next look notes it */ }
}
async function motionTimes(items, runsRead, timeLog, now) {
  if (!motionLib) motionLib = await import("./viewer/motion-time.js");
  const store = motionStore();
  const keyOf = new Map();
  const look = [];
  for (const it of items) {
    const hg = it.hg, key = motionLib.hearingKey(hg);
    if (!key) continue;
    keyOf.set(it, key);
    const p = it.place;
    const runs = runsRead && runsLib ? runsOfHearing(hg, runsRead.runs, p ? p.name : "", now).map((r) => ({ id: r.id, start: r.startedAt || r.at })) : [];
    look.push({ key, folder: p && (p.kind === "folder" || p.kind === "opened") ? p.name : "", done: hg.mark === "done",
      doneAt: hg.undated && Number(hg.undated.done) > 0 ? Number(hg.undated.done) : 0, runs });
  }
  if (motionLib.observe(store, look, now)) motionSave(store);
  const first = motionLib.firstRuns(store);
  // A motion still open counts to now while it is listed and on calendar.
  const openNow = new Set(items.filter((it) => !it.hg.mark && keyOf.has(it)).map((it) => keyOf.get(it)));
  const spans = [];
  for (const k of Object.keys(first)) {
    const s = store.spans[k];
    const end = s.done || (openNow.has(k) ? now : 0);
    if (end > first[k]) spans.push({ key: k, start: first[k], end });
  }
  // The day's time in case folders with no such motion comes off the 9 hours first.
  const timed = new Set(spans.map((x) => store.spans[x.key].folder).filter(Boolean));
  const other = {};
  for (const name of Object.keys(timeLog.cases)) {
    if (timed.has(name)) continue;
    for (const [d, sec] of Object.entries(timeLog.cases[name].days)) other[d] = (other[d] || 0) + sec;
  }
  const got = motionLib.allocate(spans, other);
  return {
    of(it) {
      const k = keyOf.get(it), s = k && store.spans[k];
      if (!s || !s.done || !got[k] || !(first[k] < s.done)) return null;
      return motionLib.tookText(got[k], first[k], s.done, loggedOfItem(it, timeLog));
    },
  };
}
function loggedOfItem(it, timeLog) {
  const p = it.place;
  return timeLog && p && (p.kind === "folder" || p.kind === "opened") ? timeLib.tookText(timeLog, p.name) : null;
}
// The upcoming weeks' hearings, each day weighed by what its motion types
// have taken (viewer/workload.js): the owner (2026-12-13) asked for a weekly
// workload view to spot heavy days early. A hearing marked done teaches its
// motion type the time its case folder logged ("Home: time per case"); the
// samples are kept in localStorage, since a done hearing leaves the list.
let loadLib = null;
// Folded unless opened (the owner, 2026-12-18: open, it pushed the hearing
// list halfway down the window). "0" is an opened panel, kept as opened.
function loadShut() {
  try { return localStorage.getItem(loadLib.LOAD_SHUT_KEY) !== "0"; } catch { return true; }
}
async function weeksAheadModel(sheet, items, timeLog, now, motionOf = () => null) {
  if (!loadLib) loadLib = await import("./viewer/workload.js");
  let text = "";
  try { text = localStorage.getItem(loadLib.LOAD_KEY) || ""; } catch { text = ""; }
  const store = loadLib.parseStore(text);
  if (timeLog) {
    const done = [];
    for (const it of items) {
      const p = it.place;
      if (it.hg.mark !== "done" || !it.hg.date || !p || !(p.kind === "folder" || p.kind === "opened")) continue;
      const m = motionOf(it);
      const t = timeLib.totalFor(timeLog, p.name);
      done.push(m ? { name: p.name, date: it.hg.date, motion: it.hg.motion, seconds: m.minutes * 60, text: 0, whole: true }
        : { name: p.name, date: it.hg.date, motion: it.hg.motion, seconds: t.seconds, text: t.text });
    }
    if (loadLib.learn(store, done, now)) {
      try { localStorage.setItem(loadLib.LOAD_KEY, loadLib.serializeStore(store)); } catch { /* full: learnt again on the next look */ }
    }
  }
  const rates = loadLib.rates(store);
  const usual = loadLib.usualDay(caseTimeLog());
  const view = loadLib.weeksAhead(sheet.hearings || [], now, rates, usual);
  const shut = loadShut();
  const sig = "load:" + (shut ? "shut" : "open") + JSON.stringify([rates, usual, view.weeks.map((w) => w.days.map((d) => [d.key, d.count, d.left, d.minutes, d.heavy, d.past, d.today]))]);
  return { rates, usual, view, shut, sig };
}
function renderWeeksAhead(box, load, listEl) {
  if (!box) return;
  const { view, rates, usual, shut } = load;
  const any = view.weeks.some((w) => w.count > 0);
  box.hidden = !any;
  box.textContent = "";
  if (!any) return;
  const heavy = view.weeks.flatMap((w) => w.days).filter((d) => d.heavy);
  const head = document.createElement("button");
  head.type = "button";
  head.className = "wa-head";
  head.setAttribute("aria-expanded", shut ? "false" : "true");
  head.title = shut ? "Show the weeks ahead, each day weighed by the time its motion types have taken" : "Hide the weeks";
  head.innerHTML = `${icon(shut ? "chevron-right" : "chevron-down", { size: 14 })}<span class="wa-title">Weeks ahead</span>`;
  const sum = document.createElement("span");
  sum.className = "wa-sum" + (heavy.length ? " warn" : "");
  sum.textContent = heavy.length
    ? `${heavy.length} heavy day${heavy.length === 1 ? "" : "s"}: ${heavy.slice(0, 3).map((d) => `${d.weekday}, ${d.label}`).join(" · ")}${heavy.length > 3 ? " · …" : ""}`
    : "No heavy day";
  head.appendChild(sum);
  head.addEventListener("click", () => {
    try { localStorage.setItem(loadLib.LOAD_SHUT_KEY, shut ? "0" : "1"); } catch { /* ok */ }
    hearingsShown = "";
    renderCaseFolders();
  });
  box.appendChild(head);
  if (shut) return;
  const grid = document.createElement("div");
  grid.className = "wa-grid";
  for (const w of view.weeks) {
    const row = document.createElement("div");
    row.className = "wa-week";
    const name = document.createElement("div");
    name.className = "wa-week-name";
    const wn = document.createElement("span");
    wn.className = "wa-week-label";
    wn.textContent = w.label;
    const wt = document.createElement("span");
    wt.className = "wa-week-total";
    const wm = w.minutes != null ? loadLib.loadText(w.minutes) : "";
    wt.textContent = w.left ? `${w.left} to work up${wm ? ` · ${wm}` : ""}` : w.count ? "All done" : "Nothing set";
    name.append(wn, wt);
    row.appendChild(name);
    for (const d of w.days) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "wa-day" + (d.heavy ? " heavy" : "") + (d.past ? " past" : "") + (d.today ? " today" : "") + (d.count ? "" : " empty") + (d.count && !d.left && !d.past ? " alldone" : "");
      cell.dataset.day = d.key;
      cell.title = loadLib.dayTitle(d, rates) + (d.count && !d.past ? "\nClick to go to this day on the list." : "");
      const top = document.createElement("span");
      top.className = "wa-day-name";
      top.textContent = `${d.weekday} ${d.label.replace(/^\D+/, "")}`;
      const mid = document.createElement("span");
      mid.className = "wa-day-load";
      const dm = d.minutes != null ? loadLib.loadText(d.minutes) : "";
      mid.textContent = !d.count ? "–" : d.past ? `${d.count}` : !d.left ? "Done" : dm ? `${d.guess ? "~" : ""}${dm}` : `${d.left}`;
      const sub = document.createElement("span");
      sub.className = "wa-day-count";
      sub.textContent = d.heavy ? `Heavy · ${d.left} hearing${d.left === 1 ? "" : "s"}` : d.left && dm ? `${d.left} hearing${d.left === 1 ? "" : "s"}` : d.left ? `hearing${d.left === 1 ? "" : "s"}` : d.count && !d.past ? `${d.count} hearing${d.count === 1 ? "" : "s"}` : d.past && d.count ? "past" : "";
      const bar = document.createElement("span");
      bar.className = "wa-bar";
      const fill = document.createElement("i");
      const amount = view.timed ? d.minutes : d.left;
      fill.style.width = view.top > 0 && d.left ? Math.max(4, Math.round((amount / view.top) * 100)) + "%" : "0";
      bar.appendChild(fill);
      cell.append(top, mid, sub, bar);
      if (d.count && !d.past) {
        cell.addEventListener("click", async () => {
          let h = listEl.querySelector(`.hearing-day[data-day="${d.key}"]`);
          // A day folded to its band is opened before it is scrolled to.
          if (h && h.classList.contains("folded")) {
            unfoldedDays.add(h.dataset.fold);
            hearingsShown = "";
            renderCaseFolders();
            for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 50)); h = listEl.querySelector(`.hearing-day[data-day="${d.key}"]`); if (h && !h.classList.contains("folded")) break; }
          }
          if (h) h.scrollIntoView({ block: "start", behavior: "smooth" });
        });
      } else cell.disabled = true;
      row.appendChild(cell);
    }
    grid.appendChild(row);
  }
  box.appendChild(grid);
  const basis = loadLib.basisText(rates, usual);
  const foot = document.createElement("p");
  foot.className = "wa-basis";
  foot.textContent = basis.text;
  foot.title = basis.title;
  box.appendChild(foot);
}

async function renderHearings(sheet, hv, dlState, now, line) {
  const section = document.getElementById("hearings");
  const listEl = document.getElementById("hearing-list");
  const sumEl = document.getElementById("hearings-summary");
  if (!section || !listEl) return;
  section.hidden = false;
  const { items, all, shownAll } = hv;
  // The cases with no hearing date count as hearings do (the owner,
  // 2026-12-22: "No hearing date" is the calendar's lowest value): in the
  // filters, To work up and Downloaded.
  const und = items.filter((it) => it.hg.undated);
  const isDlIt = ({ place }) => !!place && (place.kind === "folder" || place.kind === "opened");
  const open = [...und.filter((it) => !it.hg.mark).map((it) => it.hg), ...(hv.open || [])];
  const downloaded = (hv.downloaded || 0) + und.filter((it) => !it.hg.mark && isDlIt(it)).length;
  briefRows = (all || []).filter((h) => h.mark !== "off");
  noteBlockHearings(all);
  const folderSt = (r) => (r.locked ? LOCKED_STATUS : caseLib.statusText(r.status, now));
  // How long a hearing marked done took: its case folder's logged time
  // ("Home: time per case"). Nothing for one not done, or with no folder.
  if (!timeLib) timeLib = await import("./viewer/case-time.js");
  const timeLog = caseTimeOff() ? null : caseTimeLog();
  const loggedOf = (it) => {
    const p = it.place;
    return timeLog && it.hg.mark === "done" && p && (p.kind === "folder" || p.kind === "opened") ? timeLib.tookText(timeLog, p.name) : null;
  };
  // Where Claude runs were made on the case: from the first run to Done,
  // shared with the motions worked meanwhile, 9 hours a day at most
  // (viewer/motion-time.js, "Home: time per motion").
  const motion = timeLog ? await motionTimes(items, hv.runs, timeLog, now) : null;
  const motionOf = (it) => (motion && it.hg.mark === "done" ? motion.of(it) : null);
  const tookOf = (it) => motionOf(it) || loggedOf(it);
  const load = await weeksAheadModel(sheet, items, timeLog, now, motionOf);
  // Not redrawn under a note being written; it is once the note is closed.
  if (noteEditing && listEl.contains(document.activeElement)) return;
  // How settled each hearing's briefing is (hearing-sheet.js, readiness): the
  // open rule, the goal line, N and the day bands all read it.
  hearingLib.setNoBriefingPhrases(noBriefingPhrases());
  const readyOf = new Map();
  for (const it of items) {
    if (it.hg.mark) { readyOf.set(it, null); continue; }
    // A case with no hearing date: ready once its paper is on file and
    // nothing more is coming (undated-cases.js readinessOf).
    if (it.hg.undated) { const st = undatedLib.readinessOf(it.hg.undated, it.hg.lookup, now); readyOf.set(it, st ? { state: st, check: false } : null); continue; }
    readyOf.set(it, hearingLib.readiness(briefShown(it.hg, hv.briefing), now));
  }
  const sig = [load.sig, hearingLib.noBriefingPhrasesNow().join("|"), [...unfoldedDays].join(","),
    items.map((it) => { const rd = readyOf.get(it); return rd ? rd.state[0] + (rd.check ? "!" : "") + (rd.answered ? "a" : "") : "-"; }).join(""), sheet.state, sheet.name, sheet.error ? 1 : 0, sheet.readAt, hearingsAll, hearingsPast, hv.pastCount, dlState, downloaded, all.length, open.length,
    (calLog || []).map((e) => e.id + (e.undone ? "u" : "") + (e.cleared ? "c" : "") + (e.resolved ? "r" : "")).join(","), calState.waiting, calState.why, calState.refused.length, calShut() ? "calshut" : "calopen",
    hv.runs ? hv.runs.key : "", Math.floor(now / 120000),
    (hearingEdits || []).length, editsError ? 1 : 0, hv.briefing ? hv.briefing.key || (hv.briefing.none ? "none" : "") : "",
    Math.floor(now / 600000), undatedTabWaiting, showClaudeButton() ? "claude" : "", homeKeysOn() ? "keys" : "", hearingFilter, pinOff() ? "nopin" : "",
    ...items.map((it) => { const { hg, place, r, controls, inDl } = it; return [it.older ? it.older.name : "", hg.sheet, hg.row, hg.date, hg.caseName, hg.motion, hg.mark, hg.waiting ? 1 : 0, hg.note, hg.noteWaiting ? 1 : 0, inDl ? 1 : 0, hearingLib.ecourtUrlOf(hg), hg.submitted, hg.submittedText,
      hg.undated ? JSON.stringify([hg.undated, hg.view, hg.lookup]) : "",
      place ? place.kind + ":" + place.name + ":" + (r && r.inTree ? r.chain.join("/") : "") : "", r ? [folderSt(r).text, folderSt(r).tone, folderSt(r).sub || ""].join("/") : "",
      controls ? folderControlsSig(r, line) : "", (it.pins || []).map((n) => n.doc + ":" + n.page + ":" + n.text).join("~"), tookOf(it) ? tookOf(it).minutes + "/" + tookOf(it).without : "", (() => { const f = hv.newFiling && hv.newFiling.get(it); return f ? [f.missing, f.since, f.now, f.what.join("/")].join(":") : ""; })()].join("|"); })].join("\n");
  if (sig === hearingsShown) return;
  hearingsShown = sig;

  const linkBtn = document.getElementById("hearings-link");
  linkBtn.textContent = sheet.state === "none" ? "Link hearings sheet…" : sheet.state === "locked" ? "Allow hearings sheet" : "Change sheet…";
  linkBtn.title = sheet.state === "none"
    ? "Point Home at your Excel sheet of upcoming hearings once (Date, Motion Type, Case Name, Date Submitted)"
    : sheet.state === "locked" ? `The browser wants your leave to read ${sheet.name} again`
      : `Read from ${sheet.name}${sheet.sheets && sheet.sheets.length ? " (" + sheet.sheets.join(", ") + ")" : ""}. Saved in Excel, it is read again on the next look.`;
  setupNeeded("sheet", sheet.state === "none" || sheet.state === "locked");
  const refreshBtn = document.getElementById("briefing-refresh");
  if (refreshBtn) refreshBtn.hidden = !sheet.hearings.length && !undatedList().length;
  // Add case… (a case with no hearing date) needs Downloads, where E-Court Suite reads the list.
  const addBtn = document.getElementById("undated-add");
  if (addBtn) addBtn.hidden = dlState === "none";
  setupNeeded("downloads", dlState !== "ok");
  const allBtn = document.getElementById("hearings-all");
  const offCount = all.filter((h) => h.mark === "off").length;
  const doneCount = all.filter((h) => h.mark === "done").length + und.filter((it) => it.hg.mark === "done").length;
  const marked = offCount;
  allBtn.hidden = !offCount;
  allBtn.textContent = hearingsAll ? "Hide off calendar" : `Show off calendar (${offCount})`;
  const pastBtn = document.getElementById("hearings-past");
  if (pastBtn) {
    pastBtn.hidden = !hv.pastCount;
    pastBtn.textContent = hearingsPast ? "Hide previous" : `Show previous (${hv.pastCount})`;
    pastBtn.title = `The hearings of the last ${PAST_DAYS} days, under the upcoming ones${hearingsAll ? "" : " (off calendar ones with Show off calendar)"}`;
  }

  const notDl = open.length - downloaded;
  // The counts are filters (the owner, 2026-11-24: "Turn them into pills that
  // filter the list"): a click shows only the hearings it counts, a second
  // click (or "to work up") shows them all again. What needs doing leads.
  const going = hv.runs && runsLib ? hv.runs.runs.filter((r) => runsLib.isGoingNow(r, now)) : [];
  // Ready to work up (the owner, 2026-12-18: "cases that are completly ready
  // to work up, all antiicapted briefs have been filed"): readiness says
  // "ready" on the briefing eCourt reported (an opposition or reply whose
  // posting window passed with none counts: nothing more is coming); one
  // with no report, or only worked-out dates (Check eCourt), is not counted,
  // since nothing says it was filed.
  const readyFrom = new Date(now).setHours(0, 0, 0, 0);
  const isReady = (it) => { const rd = readyOf.get(it); return !it.hg.mark && (it.hg.undated || (!!it.hg.date && it.hg.date >= readyFrom)) && !!rd && rd.state === "ready" && !rd.check && (it.hg.undated || briefingsOf(it.hg, hv.briefing).length > 0); };
  const counts = {
    ready: items.filter(isReady).length,
    notdl: notDl,
    unbriefed: open.filter((h) => briefingMissing(h, hv.briefing)).length,
    late: open.filter((h) => briefingLate(h, hv.briefing)).length,
    newfiling: hv.newFiling ? hv.newFiling.size : 0,
    claude: going.length,
    downloaded,
    done: doneCount,
  };
  if (hearingFilter && !counts[hearingFilter]) hearingFilter = "";
  sumEl.hidden = !open.length && !doneCount;
  sumEl.textContent = "";
  if (open.length || doneCount) {
    // The label first, the count last and dimmer (the owner, 2026-12-18).
    const pill = (label, n, key, cls, title) => {
      const s = document.createElement("button");
      s.type = "button";
      s.className = "hs-pill" + (cls ? " " + cls : "") + (key && hearingFilter === key ? " active" : "") + (!key && !hearingFilter ? " active" : "");
      s.append(label + " ");
      const c = document.createElement("span");
      c.className = "hs-n";
      c.textContent = String(n);
      s.appendChild(c);
      s.setAttribute("aria-pressed", (key ? hearingFilter === key : !hearingFilter) ? "true" : "false");
      s.title = (title ? title + "\n" : "") + (key ? (hearingFilter === key ? "Click to show every hearing again" : "Click to show only these") : "Every hearing ahead");
      s.addEventListener("click", () => { hearingFilter = key && hearingFilter !== key ? key : ""; hearingsShown = ""; renderCaseFolders(); });
      sumEl.appendChild(s);
      return s;
    };
    if (notDl) pill("Not downloaded", notDl, "notdl", "hs-warn");
    if (counts.unbriefed) pill("Briefing not filed", counts.unbriefed, "unbriefed", "hs-warn");
    if (counts.late) pill("Filed late", counts.late, "late", "hs-warn", "A motion, opposition or reply filed after its due date, as eCourt's docket shows it. The red ! chip's hover says how many court days late.");
    if (counts.newfiling) pill("New filing to download", counts.newfiling, "newfiling", "hs-warn", "An Opposition or Reply (or, where it is the only motion on calendar, any filing) posted on eCourt since, and the case folder holds no more PDFs than it did then. Each tag opens the case in eCourt when clicked, and stays until it is.");
    // The Claude runs going, the ones on no hearing of the list included.
    // Only runs moving now (isGoingNow): not a failed or paused one, nor one
    // left days ago still saying "running".
    if (going.length) pill("Claude runs going", going.length, "claude", "hs-claude", going.map((r) => `${r.name}: ${runsLib.runLine(r, hv.runs.written, now).line}`).join("\n"));
    if (counts.ready) pill("Ready to work up", counts.ready, "ready", "hs-ready", "Every paper expected is on file as eCourt reports it (or its time to come has passed): the opposition and reply in, or none expected. A case whose dates PDF+ worked out (Check eCourt) is not counted until eCourt has been checked.");
    pill("To work up", open.length, "", "hs-all");
    if (downloaded) pill("Downloaded", downloaded, "downloaded", "hs-ok");
    if (doneCount) pill("Done", doneCount, "done", "hs-ok");
    // How E-Court Suite's last check of the briefing went.
    const rt = hv.briefing && !hv.briefing.none ? hearingLib.refreshText(hv.briefing.refresh, now) : null;
    if (rt) {
      const sp = document.createElement("span");
      sp.className = "hs-refresh tone-" + rt.tone;
      sp.textContent = rt.text;
      sp.title = rt.title;
      sumEl.appendChild(sp);
    }
    if (dlState !== "ok") {
      const note = document.createElement("button");
      note.className = "hs-note link-btn";
      note.textContent = dlState === "none" ? "Link Downloads to match the folders in it" : "Allow Downloads to match the folders in it";
      note.addEventListener("click", () => document.getElementById("case-downloads").click());
      sumEl.appendChild(note);
    }
  }
  if (undatedTabWaiting && und.length) {
    sumEl.hidden = false;
    const w = document.createElement("span");
    w.className = "hs-warn";
    w.textContent = "The No hearing date tab is waiting to be written";
    w.title = undatedTabWaiting + ". Home tries again at each look.";
    sumEl.appendChild(w);
  }
  const waiting = (hearingEdits || []).length;
  if (waiting) {
    sumEl.hidden = false;
    const w = document.createElement("span");
    w.className = "hs-warn";
    w.textContent = `${waiting} change${waiting === 1 ? "" : "s"} (marks, notes) waiting to be written: close ${sheet.name} in Excel`;
    w.title = editsError ? `The last try said: ${editsError}` : "";
    sumEl.appendChild(w);
  }

  // Beside the Hearings title, how far ahead the work is, against a goal of
  // three court days (the owner's spec, 2026-12-18; hearing-sheet.js,
  // goalText), over every hearing listed, filter or none; neutral text in
  // every state. The hours only where Weeks ahead has a logged time for
  // every motion type in the count.
  const goalEl = document.getElementById("hearings-goal");
  if (goalEl) {
    const today = new Date(now).setHours(0, 0, 0, 0);
    const rows = items.filter((it) => it.hg.date && it.hg.date >= today).map((it) => ({ date: it.hg.date, mark: it.hg.mark, motion: it.hg.motion, state: readyOf.get(it) ? readyOf.get(it).state : "" }));
    const hours = (left) => {
      if (!loadLib || !load.rates) return "";
      const est = left.map((h) => loadLib.estimate(h.motion || "", load.rates));
      if (!est.length || !est.every((e) => e.known && e.minutes != null)) return "";
      const m = est.reduce((a, e) => a + e.minutes, 0);
      return m >= 90 ? `${Math.round(m / 60)} hours` : m >= 45 ? "1 hour" : `${Math.max(5, Math.round(m / 5) * 5)} minutes`;
    };
    const g = rows.length || items.length ? hearingLib.goalText(rows, now, hours) : null;
    goalEl.hidden = !g;
    goalEl.textContent = g ? g.text : "";
    goalEl.title = g ? g.title : "";
  }
  const calBox = document.getElementById("calendar-changes");
  if (calBox) renderCalendarChanges(calBox, sheet, hv.briefing, now);
  renderWeeksAhead(document.getElementById("weeks-ahead"), load, listEl);
  listEl.textContent = "";
  noteEditing = "";
  const empty = (text) => { const p = document.createElement("p"); p.className = "case-empty"; p.textContent = text; listEl.appendChild(p); };
  // An empty list says what to do, with the button that does it (the same
  // as the settings menu's).
  const emptyWith = (text, label, id) => {
    const p = document.createElement("p");
    p.className = "case-empty with-action";
    p.textContent = text + " ";
    const go = document.createElement("button");
    go.className = "case-empty-go";
    go.textContent = label;
    go.addEventListener("click", () => document.getElementById(id).click());
    p.appendChild(go);
    listEl.appendChild(p);
  };
  // No sheet (or none readable): said, and the cases with no hearing date still listed.
  if (sheet.state === "none") { emptyWith("Link your Excel sheet of upcoming hearings, and each one is listed here with whether its case is downloaded.", "Link hearings sheet…", "hearings-link"); if (!und.length) return; }
  if (sheet.state === "locked") { emptyWith(`The browser wants your leave to read ${sheet.name} again.`, "Allow hearings sheet", "hearings-link"); if (!und.length) return; }
  if (sheet.state === "error") {
    const p = document.createElement("p");
    p.className = "case-empty hearings-error";
    p.textContent = `${sheet.name} could not be read just now (${sheet.error}).${sheet.hearings.length ? " These are from the last read." : ""}`;
    listEl.appendChild(p);
  }
  if (sheet.state === "ok" && !sheet.sheets.length) { empty(`No sheet in ${sheet.name} has a header row with Date and Case Name columns.`); if (!und.length) return; }
  if (!items.length) { if (sheet.state === "ok") empty(marked ? "Every upcoming hearing is off calendar." : "No hearings from today on in the sheet."); return; }

  // A summary pill picked: only the hearings it counts.
  const isDl = ({ place }) => !!place && (place.kind === "folder" || place.kind === "opened");
  const filterBy = {
    notdl: (it) => !it.hg.mark && !isDl(it),
    downloaded: (it) => !it.hg.mark && isDl(it),
    done: (it) => it.hg.mark === "done",
    ready: isReady,
    unbriefed: (it) => !it.hg.mark && briefingMissing(it.hg, hv.briefing),
    late: (it) => !it.hg.mark && briefingLate(it.hg, hv.briefing),
    newfiling: (it) => !!(hv.newFiling && hv.newFiling.get(it)),
    claude: (it) => !!(hv.runs && runsLib && runsOfHearing(it.hg, hv.runs.runs, it.place ? it.place.name : "").some((r) => runsLib.isGoingNow(r, now))),
  }[hearingFilter];
  const rowItems = filterBy ? items.filter(filterBy) : items;
  if (!rowItems.length) {
    const p = document.createElement("p");
    p.className = "case-empty with-action";
    p.textContent = "No hearing on the list matches. ";
    const go = document.createElement("button");
    go.className = "case-empty-go";
    go.textContent = "Show every hearing";
    go.addEventListener("click", () => { hearingFilter = ""; hearingsShown = ""; renderCaseFolders(); });
    p.appendChild(go);
    listEl.appendChild(p);
    return;
  }
  // The open rule (the owner's spec, 2026-12-18; hearing-sheet.js,
  // openHearings): buttons open only on the cases to work next, over the rows
  // shown (a summary filter's matches only). Only the first ready case's
  // Open case folder button is filled.
  // A case with no hearing date stands as the calendar's lowest day: today, for the open rule.
  const today0 = new Date(now).setHours(0, 0, 0, 0);
  const ruleRows = rowItems.map((it) => ({ it, date: it.hg.undated ? today0 : it.hg.date, mark: it.hg.mark, state: readyOf.get(it) ? readyOf.get(it).state : "" }));
  const openSet = hearingLib.openHearings(ruleRows, now);
  const openIts = new Set([...openSet].map((x) => x.it));
  const firstReady = ruleRows.find((x) => openSet.has(x) && x.state === "ready");
  const leadIt = firstReady ? firstReady.it : null;
  // One line a hearing, under a header naming the columns once: the
  // briefing's three columns only where any hearing has a briefing to show.
  const dashes = hv.briefing && !hv.briefing.none && rowItems.some(({ hg }) => hg.caseNumber && hg.mark !== "done" && hg.mark !== "off" && !briefShown(hg, hv.briefing).length);
  const hasBrief = !!dashes || rowItems.some(({ hg }) => briefShown(hg, hv.briefing).length > 0 || !!hg.undated);
  const hasRuns = !!(hv.runs && runsLib && rowItems.some(({ hg, place }) => runsOfHearing(hg, hv.runs.runs, place ? place.name : "").length));
  listEl.classList.toggle("has-brief", hasBrief);
  listEl.classList.toggle("has-claude", showClaudeButton());
  listEl.classList.toggle("has-runs", hasRuns);
  listEl.style.setProperty("--hcols", `24px 118px minmax(180px, 1.25fr) minmax(140px, 1fr)${hasBrief ? " 62px 62px 62px" : ""} minmax(96px, var(--status-w, 230px))${hasRuns ? " minmax(80px, var(--run-w, 150px))" : ""}`);
  // Dates PDF+ worked out, said once above the list.
  const calcNote = document.getElementById("hearings-calc") || (() => {
    const p = document.createElement("p");
    p.id = "hearings-calc";
    p.className = "hearings-calc";
    listEl.before(p);
    return p;
  })();
  const calcCount = rowItems.filter(({ hg }) => !hg.mark && briefShown(hg, hv.briefing).some((e) => e.computed)).length;
  calcNote.hidden = !calcCount;
  calcNote.textContent = calcCount ? `~ dates are calculated; eCourt has not been checked for ${calcCount} hearing${calcCount === 1 ? "" : "s"}.` : "";
  calcNote.title = "Worked out by PDF+ from the hearing date. Until E-Court Suite reports the hearing, what is on file is not known; Refresh from eCourt asks it now.";
  {
    const head = document.createElement("div");
    head.className = "hearing-cols";
    head.setAttribute("aria-hidden", "true");
    for (const [t, cls] of [["", "hc-note"], ["Case number", "hc-num"], ["Case", "hc-case"], ["Motion", "hc-motion"], ...(hasBrief ? [["Mot", "hc-b"], ["Opp", "hc-b"], ["Rep", "hc-b"]] : []), ["Status", "hc-status"], ...(hasRuns ? [["Claude", "hc-run"]] : [])]) {
      const c = document.createElement("span");
      c.className = cls;
      c.textContent = t;
      head.appendChild(c);
    }
    listEl.appendChild(head);
  }
  let lastDay = null, lastDate = 0;
  // Every other case a shade apart (the owner, 2026-11-24: "a subtle color
  // shift between cases"), starting again under each day.
  let altRow = false;
  // Each day's hearings, for its band: how many, how many done, how many
  // waiting on a reply; and whether it folds to its band (every hearing on
  // it done, and none wanting a look: a new filing, LEAKS, a note
  // open, a folder still in Downloads to drag to the sidebar). The Done
  // filter folds nothing.
  const days = new Map();
  for (const it of rowItems) {
    const k = it.hg.date || it.hg.dateText;
    if (!days.has(k)) days.set(k, { n: 0, done: 0, reply: 0, keep: false });
    const d = days.get(k);
    d.n++;
    if (it.hg.mark === "done") d.done++;
    const rd = readyOf.get(it);
    if (rd && rd.state === "reply") d.reply++;
    const key = noteKey(it.hg);
    if ((hv.newFiling && hv.newFiling.get(it)) || (it.r && !it.r.locked && caseLib.showsLeaks(it.r.status)) || notesOpen.has(key) || (it.inDl && it.hg.mark === "done")) d.keep = true;
  }
  const dayKeyOf = (k) => String(k);
  const folds = (k) => { const d = days.get(k); return !!d && hearingFilter !== "done" && d.n > 0 && d.done === d.n && !d.keep && !unfoldedDays.has(dayKeyOf(k)); };
  const goalAt = hearingLib.goalDay(ruleRows.filter((x) => x.date && !x.it.hg.undated), now);
  let pastHead = false;
  for (const it of rowItems) {
    const { hg, place, r, controls, inDl } = it;
    // The previous hearings (Show previous) under a heading of their own.
    if (!pastHead && hg.date && hg.date < today0) {
      pastHead = true;
      lastDate = 0;
      const ph = document.createElement("div");
      ph.className = "hearing-past-head";
      ph.textContent = `Previous hearings · the last ${PAST_DAYS} days, newest first`;
      listEl.appendChild(ph);
    }
    const dayKey = hg.date || hg.dateText;
    const folded = folds(dayKey);
    if (dayKey !== lastDay) {
      lastDay = dayKey;
      altRow = false;
      // Three court days or more with no hearing between two days: one thin
      // line says so ("listed": an empty stretch can also mean the sheet is
      // behind), the time of E-Court Suite's last refresh on its hover. Not
      // while a filter is on.
      if (!hearingFilter && hg.date && hg.date >= today0 && lastDate && lastDate >= today0) {
        const gap = hearingLib.courtDayGap(lastDate, hg.date);
        if (gap.count >= 3) {
          const g = document.createElement("div");
          g.className = "hearing-gap";
          g.textContent = `No hearings listed ${gap.fromText} to ${gap.toText} · ${gap.count} court days`;
          const rs = hv.briefing && !hv.briefing.none && hv.briefing.refresh ? hv.briefing.refresh : null;
          g.title = rs ? `E-Court Suite last refreshed the calendar ${caseLib.whenText(rs.at, now)}. An empty stretch can also mean the hearings sheet is behind.` : "E-Court Suite has not reported refreshing the calendar. An empty stretch can also mean the hearings sheet is behind.";
          listEl.appendChild(g);
        }
      }
      if (hg.date) lastDate = hg.date;
      // The day in sentence case, how far off, how many done of how many and
      // how many wait on a reply, each left out where it is nothing (the
      // owner's spec, 2026-12-18): "Monday, December 21 · in 1 court day · 1 of 3
      // done · 1 waiting on reply"; a day all done folds to its band ("…
      // today · all 2 done"), and a click, Enter or Space opens it.
      const d = days.get(dayKey) || { n: 0, done: 0, reply: 0 };
      const head = document.createElement("div");
      head.className = "hearing-day";
      head.dataset.fold = dayKeyOf(dayKey);
      if (hg.date && timeLib) head.dataset.day = timeLib.dayKey(hg.date);
      const main = document.createElement("span");
      main.className = "hd-day";
      main.textContent = hg.date ? hearingLib.dayLongText(hg.date, now) : hg.dateText;
      head.appendChild(main);
      const rel = hg.date ? hearingLib.dayRelText(hg.date, now) : "";
      const unit = hg.undated ? "case" : "hearing";
      const count = d.done === d.n && d.n ? `all ${d.n} done` : d.done ? `${d.done} of ${d.n} done` : `${d.n} ${unit}${d.n === 1 ? "" : "s"}`;
      for (const t of [rel, count, d.reply ? `${d.reply} waiting on reply` : ""]) {
        if (!t) continue;
        const x = document.createElement("span");
        x.className = "hd-more";
        x.textContent = t;
        // The calendar days on the hover of a count of court days.
        if (t === rel && / court days?$/.test(rel)) x.title = `${hearingLib.daysAwayText(hg.date, now)}, weekends and court holidays counted`;
        head.appendChild(x);
      }
      if (hg.date && goalAt && hg.date === goalAt) {
        const g = document.createElement("span");
        g.className = "hd-goal";
        g.textContent = "Goal";
        g.title = `The goal: every case set before this day finished, ${hearingLib.GOAL_COURT_DAYS} court days ahead`;
        head.appendChild(g);
      }
      if (hg.date) {
        const off = hearingLib.daysAway(hg.date, now);
        if (off === 0) head.classList.add("today");
        else if (off === 1) head.classList.add("tomorrow");
        head.title = new Date(hg.date).toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      } else if (hg.undated) {
        head.classList.add("undated-day");
        head.title = "Cases added by number with no hearing date (Add case…), first as the calendar's earliest day. E-Court Suite looks each up on eCourt; they are kept in the hearings workbook's own No hearing date tab.";
      } else if (hg.dateCell) {
        head.title = `The Date cell of row ${hg.row} on the hearings sheet's “${hg.sheet}” tab holds ${hg.dateCell}, which is no hearing date. Put the hearing's date there, and these cases go under it.`;
      }
      const foldable = hearingFilter !== "done" && d.n && d.done === d.n && !d.keep;
      if (foldable) {
        head.classList.add("foldable", folded ? "folded" : "unfolded");
        head.tabIndex = 0;
        head.setAttribute("role", "button");
        head.setAttribute("aria-expanded", folded ? "false" : "true");
        head.title += folded ? "\nEvery hearing on this day is done: click to show them" : "\nClick to fold this day to its line";
        const flip = () => { const k = dayKeyOf(dayKey); if (unfoldedDays.has(k)) unfoldedDays.delete(k); else unfoldedDays.add(k); hearingsShown = ""; renderCaseFolders(); };
        head.addEventListener("click", flip);
        head.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); flip(); } });
      }
      listEl.appendChild(head);
    }
    // The case folder, where there is one: its status in the pill, its name
    // (and a run's start) on the second line, its buttons on the row.
    const folder = r ? r.handle : place && (place.kind === "folder" || place.kind === "opened") ? place.handle : null;
    const st = r ? folderSt(r) : null;
    const row = document.createElement("div");
    row.className = "case-row hearing-row" + (hg.mark ? " mark-" + hg.mark : "") + (altRow ? " alt" : "");
    altRow = !altRow;
    const b = document.createElement("button");
    b.className = "recent-item case-item hearing-item" + (folder ? " has-folder" : "");
    // No folder or calendar icon in front (the owner, 2026-11-24): the pill
    // says where the case folder stands.
    // One line under the column heads (the owner's spec, 2026-12-18): the
    // note, the case number, the name with its tags (and its second line
    // where it has something to say), the motion whole, the briefing, the
    // folder's status and the Claude run.
    // (`.ri-name` holds the number and the case as one, laid out as two
    // cells of the grid: it is drawn as its children.)
    b.innerHTML = `<span class="ci-note-cell"></span><span class="ri-name"><span class="ci-num"></span> <span class="ci-main"><span class="ci-name-line"><span class="ci-who"><span class="ci-title"><span class="ci-case"></span></span></span></span><span class="ci-where"></span></span></span><span class="ci-motion-col"></span><span class="ci-status"></span>`;
    // The briefing, then the status, each in a column of fixed width.
    const statusCol = document.createElement("span");
    statusCol.className = "ci-status-col";
    b.querySelector(".ci-status").replaceWith(statusCol);
    // In the order things happen (the owner, 2026-11-20: "thinking
    // chronologically, the order should go briefing status, download
    // status/pdf linker status, run status"): the briefing, where the case
    // folder stands, then the Claude run.
    statusCol.before(hg.undated ? undatedBriefCell(hg, now) : briefingCell(hg, hv.briefing, now));
    statusCol.after(runCell(hg, place ? place.name : "", hv.runs, now));
    // The case number in a column of its own, the name beside it (the
    // owner's review, 2026-11-18: number and name each line up to be read
    // down). The name is the sheet's, as written.
    const num = hg.caseNumber || "";
    const lead = num ? new RegExp("^\\s*" + num + "(?![A-Za-z0-9])[\\s,:;-]*", "i") : null;
    b.querySelector(".ci-num").textContent = num;
    // A click on the number copies it, and does nothing else (the owner's
    // spec, 2026-12-18): not the row's select, open or hold, and a double
    // click there opens no folder.
    if (num) {
      const numEl = b.querySelector(".ci-num");
      numEl.classList.add("copies");
      numEl.title = `Copy ${num}`;
      numEl.setAttribute("role", "button");
      numEl.setAttribute("aria-label", `Copy case number ${num}`);
      numEl.addEventListener("click", async (e) => {
        e.stopPropagation();
        e.preventDefault();
        try { await navigator.clipboard.writeText(num); shellToast(`Copied ${num}.`, 2000); }
        catch { shellToast("The case number could not be copied.", 4000); }
      });
      numEl.addEventListener("dblclick", (e) => { e.stopPropagation(); e.preventDefault(); });
    }
    b.querySelector(".ci-case").textContent = lead && lead.test(hg.caseName) ? hg.caseName.replace(lead, "") : hg.caseName;
    b.querySelector(".ri-name").title = hg.caseName;
    b.querySelector(".ci-who").title = hg.caseName;
    if (hg.undated) {
      row.classList.add("uc-row", "uc-" + hg.view.state);
      if (!hg.named) b.querySelector(".ci-case").classList.add("uc-unread");
    }
    if (hg.mark === "done") {
      const tick = document.createElement("span");
      tick.className = "ci-done-mark";
      tick.innerHTML = icon("check", { size: 15, stroke: 2.5 });
      tick.title = hg.undated ? "Done" : "Done: marked green in the sheet";
      tick.setAttribute("aria-label", "Done");
      b.querySelector(".ci-title").before(tick);
    }
    // The sticky note (the owner, 2026-11-19): on every row, outlined where
    // there is no note, filled in where there is; a click opens the note under
    // the row to read, write or change (setHearingNoteText).
    let noteEl = null, notePad = null;
    {
      const key = noteKey(hg);
      const has = !!hg.note;
      const pad = document.createElement("span");
      pad.className = "ci-note" + (has ? " has" : "") + (hg.noteWaiting ? " waiting" : "");
      pad.innerHTML = icon("sticky-note", { size: 16 });
      pad.title = has ? `Note: ${hg.note}\n(click to read or change it)` : hg.undated ? "Add a note (kept in the sheet's No hearing date tab)" : "Add a note (kept in the sheet's Date column)";
      pad.setAttribute("role", "button");
      pad.setAttribute("aria-label", (has ? "The note on " : "Add a note on ") + hg.caseName);
      b.querySelector(".ci-note-cell").appendChild(pad);
      notePad = pad;
      noteEl = document.createElement("div");
      noteEl.className = "hearing-note";
      noteEl.hidden = !notesOpen.has(key);
      pad.classList.toggle("open", !noteEl.hidden);
      const ta = document.createElement("textarea");
      ta.className = "note-text";
      ta.rows = 2;
      ta.value = hg.note || "";
      ta.placeholder = "A note on this hearing…";
      ta.setAttribute("aria-label", "Note on " + hg.caseName);
      const btns = document.createElement("div");
      btns.className = "note-btns";
      const mk = (label, cls, fn) => { const x = document.createElement("button"); x.className = cls; x.textContent = label; x.addEventListener("click", (e) => { e.stopPropagation(); fn(); }); btns.appendChild(x); return x; };
      const close = () => { noteEl.hidden = true; pad.classList.remove("open"); notesOpen.delete(key); noteEditing = ""; };
      mk("Save", "note-save", () => { const v = hg.undated ? undatedLib.noteText(ta.value) : ta.value.replace(/\s+/g, " ").trim(); close(); if (v !== (hg.note || "")) setHearingNoteText(hg, v); });
      if (has) mk("Remove note", "link-btn note-remove", () => { close(); setHearingNoteText(hg, ""); });
      mk("Cancel", "link-btn", () => { ta.value = hg.note || ""; close(); });
      const hint = document.createElement("span");
      hint.className = "note-hint";
      hint.textContent = hg.noteWaiting ? `Waiting to be written into ${sheet.name} (open in Excel?)` : hg.undated ? "Ctrl+Enter saves · kept in the sheet's No hearing date tab" : "Ctrl+Enter saves · kept in the sheet's Date column";
      btns.appendChild(hint);
      ta.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); btns.querySelector(".note-save").click(); }
        else if (e.key === "Escape") { e.preventDefault(); ta.value = hg.note || ""; close(); }
      });
      ta.addEventListener("focus", () => { noteEditing = key; });
      noteEl.append(ta, btns);
      // The notes pinned to the case folder's pages (pageNotesOf), under the
      // hearing's own: a count beside the sticky note, and the list here,
      // each opening the folder at its page.
      const pins = it.pins || [];
      if (pins.length) {
        const chip = document.createElement("span");
        chip.className = "ci-pins";
        chip.innerHTML = icon("pin", { size: 13 });
        chip.append(String(pins.length));
        chip.title = `${pins.length} note${pins.length === 1 ? "" : "s"} pinned to pages of this case folder (click to list them)`;
        chip.setAttribute("role", "button");
        chip.setAttribute("aria-label", `${pins.length} page note${pins.length === 1 ? "" : "s"} on ${hg.caseName}`);
        chip.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); if (noteEl.hidden) pad.click(); });
        b.querySelector(".ci-who").before(chip);
        const box = document.createElement("div");
        box.className = "page-notes";
        const hd = document.createElement("div");
        hd.className = "page-notes-head";
        hd.textContent = `Page notes (${pins.length})`;
        hd.title = "Notes pinned to pages in the reader (📌 Notes), kept in Page Notes.json in the case folder, in the pseudonyms";
        box.appendChild(hd);
        let lastDoc = null;
        for (const n of pins) {
          if (n.doc !== lastDoc) {
            const nm = document.createElement("div");
            nm.className = "page-notes-doc";
            nm.textContent = notesLib.docLabel(n.doc);
            box.appendChild(nm);
            lastDoc = n.doc;
          }
          const x = document.createElement("button");
          x.className = "page-note-row";
          x.title = "Open the case folder at this page";
          const pg = document.createElement("span");
          pg.className = "page-note-p";
          pg.textContent = "p. " + n.page;
          const tx = document.createElement("span");
          tx.className = "page-note-t";
          tx.textContent = n.text;
          x.append(pg, tx);
          x.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!folder) return;
            try { localStorage.setItem(PAGE_NOTE_GO_KEY, JSON.stringify({ folder: folder.name, doc: n.doc, page: n.page, at: Date.now() })); } catch { /* storage full: the folder still opens */ }
            openIt();
          });
          box.appendChild(x);
        }
        noteEl.appendChild(box);
      }
      pad.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        noteEl.hidden = !noteEl.hidden;
        pad.classList.toggle("open", !noteEl.hidden);
        if (noteEl.hidden) { notesOpen.delete(key); noteEditing = ""; }
        else {
          if (!noteEl.isConnected) row.after(noteEl);
          notesOpen.add(key); noteEditing = key;
          setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 0);
        }
      });
    }
    // A case folder still in Downloads, marked so it is plain which are left
    // to file (the owner: "It should be visually obvious which case folders on
    // the hearings table are in the downloads folder").
    // …only once the hearing is marked done (the owner, 2026-11-20: "Change
    // the still in download symbol to only show up after I mark the item
    // done"): a case still being worked belongs in Downloads.
    if (inDl && hg.mark === "done") {
      row.classList.add("in-downloads");
      const chip = document.createElement("span");
      chip.className = "ci-dl-chip";
      chip.innerHTML = icon("download", { size: 13, stroke: 2.4 });
      chip.setAttribute("aria-label", "In Downloads");
      chip.title = "Marked done, and its case folder is still in Downloads. Drag the row onto a folder on the left to file it there.";
      b.querySelector(".ci-name-line").appendChild(chip);
    }

    // More than one motion set that day for the case (the case page's "⚠ N
    // motions set <date>"): said by the name, the motions on its hover.
    {
      const set = hg.mark === "off" ? [] : briefingsOf(hg, hv.briefing);
      if (set.length > 1) {
        const badge = document.createElement("span");
        badge.className = "ci-motions-chip";
        badge.textContent = `⚠ ${set.length} motions`;
        badge.title = `${set.length} motions set ${hg.date ? new Date(hg.date).toLocaleDateString() : "that day"}, each worked up apart in eCourt:\n` + set.map((e) => "• " + (e.motionType || "motion")).join("\n");
        b.querySelector(".ci-name-line").appendChild(badge);
      }
    }
    // The other motions set in the case, on other days (E-Court Suite's
    // `otherMotions`): said quietly by the name, for the context before the
    // work starts, so not on a row done or off calendar.
    if (!hg.mark) {
      const also = hearingLib.otherMotionsChip(hearingLib.otherMotions(briefingsOf(hg, hv.briefing), hearingLib.isoOfDay(new Date(now))));
      if (also) {
        const chip = document.createElement("span");
        chip.className = also.count > 1 ? "ci-also-chip count" : "ci-also-chip";
        chip.textContent = also.text;
        chip.title = also.title;
        b.querySelector(".ci-name-line").appendChild(chip);
      }
    }
    // A new filing posted on eCourt and not downloaded (newFilingFlags).
    {
      const flag = hv.newFiling && hv.newFiling.get(it);
      if (flag) b.querySelector(".ci-name-line").appendChild(newFilingChip(hg, flag, now));
    }
    // A LEAKS sheet in the case folder: PDF-Linker flagged values to answer.
    if (r && !r.locked && caseLib.showsLeaks(r.status)) b.querySelector(".ci-name-line").appendChild(leaksChip(() => openIt()));
    // The motion in a column of its own, whole, wrapping to as many lines
    // as it needs and never cut (the owner's spec, 2026-12-18); under the
    // name again in a narrow window.
    if (hg.motion) {
      const tag = document.createElement("span");
      tag.className = "ci-motion";
      tag.textContent = hg.motion;
      tag.title = hg.motion;
      if (hg.lookup && hg.lookup.petition) tag.title = hg.lookup.petition.name;
      // An Other case's motion is the owner's to describe, and to change: a click on it.
      if (hg.undated && !hg.undated.kind) {
        const c = hg.undated;
        tag.classList.add("uc-motion-edit");
        tag.setAttribute("role", "button");
        tag.tabIndex = 0;
        tag.title = (c.motion ? "Click to change how the motion is described" : "Click to describe the motion") + (hg.lookup && hg.lookup.petition ? `\nOn the docket: ${hg.lookup.petition.name}` : "");
        const edit = (e) => { e.stopPropagation(); e.preventDefault(); undatedMotionDialog(c); };
        tag.addEventListener("click", edit);
        tag.addEventListener("dblclick", (e) => e.stopPropagation());
        tag.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") edit(e); });
      }
      b.querySelector(".ci-motion-col").appendChild(tag);
    }
    // A hearing eCourt has set since: said by the name, to put it on the sheet.
    if (hg.undated && hg.view.hearing && !hg.mark) {
      const t = document.createElement("span");
      t.className = "ci-ready-tag uc-hearing";
      t.textContent = "Hearing set";
      t.title = `${hg.view.hearing}. Add it to the hearings sheet if it is ours.`;
      b.querySelector(".ci-name-line").appendChild(t);
    }
    // How settled its briefing is, where that keeps it from counting: a
    // neutral tag (readiness).
    {
      const rd = readyOf.get(it);
      const tagOf = (text, title) => { const t = document.createElement("span"); t.className = "ci-ready-tag"; t.textContent = text; t.title = title; b.querySelector(".ci-name-line").appendChild(t); };
      if (rd && rd.state === "reply") tagOf("Waiting on reply", "The opposition is in; the reply is not due yet, or eCourt may not have posted it (it posts filings up to 2 court days late). It does not count toward the cases to finish yet.");
      else if (rd && rd.answered) tagOf("Answered: can come off calendar", "A defendant has answered (E-Court Suite found an Answer or General Denial on the docket), so no default judgment can be entered and this OSC can come off calendar: Off calendar is in the row's buttons. It does not count toward the cases to finish.");
      else if (rd && rd.state === "default") tagOf("Default not entered", "E-Court Suite reports a named defendant's default not entered, so the default judgment is not ready to work up (the owner, 2026-12-18). It does not count toward the cases to finish.");
      else if (rd && rd.check) tagOf("Check eCourt", "Only PDF+'s calculated dates are known for this hearing, and the last paper's posting allowance has run: E-Court Suite has not reported it, so check eCourt by hand (or Refresh from eCourt).");
    }
    const where = [];
    const moved = movedOf(hg);
    if (moved && moved.from) where.push("Moved from " + hearingLib.shortDate(calLib.dayAt(moved.from), now));
    if (moved && moved.from && !hg.mark && !moved.entry.briefChecked) b.querySelector(".ci-name-line").appendChild(resetChip(hg, moved, now));
    if (hg.submitted || hg.submittedText) where.push("Submitted " + (hg.submitted ? hearingLib.shortDate(hg.submitted, now) : hg.submittedText));
    // The case folder's name is on the hover only: the row is that folder.
    const folderSaid = folder ? place.name + (r && r.inTree ? ` (in ${r.chain.length > 1 ? r.chain[r.chain.length - 2] : r.root.name})` : "") : "";
    if (st && st.sub) where.push(st.sub);
    if (hg.undated && hg.view.note) where.push(hg.view.note);
    b.querySelector(".ci-where").textContent = where.join(" · ");
    // Two tags at most beside the name, then "+N" with the rest on its hover
    // (a click shows them); LEAKS and a new filing always show.
    {
      const line = b.querySelector(".ci-name-line");
      const tags = [...line.children].filter((c) => /\b(ci-(motions|also|newfiling|leaks|reset|ready)-(chip|tag))\b/.test(c.className));
      const always = (c) => /ci-(leaks|newfiling)-chip/.test(c.className);
      let room = Math.max(0, 2 - tags.filter(always).length);
      const extra = [];
      for (const c of tags) { if (always(c)) continue; if (room > 0) { room--; continue; } extra.push(c); }
      if (extra.length && !tagsOpen.has(noteKey(hg))) {
        for (const c of extra) c.hidden = true;
        const more = document.createElement("span");
        more.className = "ci-more-tags";
        more.textContent = `+${extra.length}`;
        more.title = extra.map((c) => c.textContent.trim() + (c.title ? ": " + c.title.split("\n")[0] : "")).join("\n") + "\n(click to show them)";
        more.setAttribute("role", "button");
        more.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); tagsOpen.add(noteKey(hg)); for (const c of extra) c.hidden = false; more.remove(); });
        more.addEventListener("dblclick", (e) => e.stopPropagation());
        line.appendChild(more);
      }
    }

    // Marked done: how long its case folder was worked ("Home: time per case").
    const took = tookOf(it);
    if (took) {
      const t = document.createElement("span");
      t.className = "ci-took";
      t.textContent = (where.length ? " · " : "") + took.text;
      t.title = took.title;
      b.querySelector(".ci-where").appendChild(t);
    }
    const pill = document.createElement("span");
    pill.className = "ci-status";
    statusCol.appendChild(pill);
    const said = hg.mark === "off" && moved && moved.to !== undefined ? { text: moved.to ? `Moved to ${hearingLib.shortDate(calLib.dayAt(moved.to), now)}` : "Moved", tone: "off", title: `The case's Hearings tab says “${moved.status || "continued"}”${moved.to ? `; the hearing is written into the sheet under ${new Date(calLib.dayAt(moved.to)).toLocaleDateString()}` : ""}. Marked red in the sheet.` }
        : hg.mark === "off" ? { text: "Off calendar", tone: "off", title: "Marked red in the sheet: off calendar, or nothing to work up." }
        // A case with no hearing date: what the lookup says until eCourt has answered.
        : hg.undated && hg.view.state !== "ok" && !hg.mark ? { text: hg.view.state === "waiting" ? "Looking up" : hg.view.state === "signin" ? "Sign in to eCourt" : "Not found", tone: hg.view.state === "waiting" ? "run" : "warn", title: hg.view.note }
        : st || hearingLib.placeText(place, it.older);
    pill.textContent = said.text;
    pill.classList.add("tone-" + said.tone);
    // A hearing done says nothing of where its case stands (the owner: "If a
    // case folder is done, remove the not downloaded button").
    if (hg.mark === "done" && !st) pill.hidden = true;
    if (hg.waiting) pill.classList.add("waiting");
    pill.title = said.title || said.text;
    // "Not downloaded" opens the case in eCourt at once, to download it,
    // without the row's buttons opened first (the owner, 2026-12-18).
    if (!place && !st && !hg.mark && hearingLib.ecourtUrlOf(hg) && !(hg.undated && hg.view.state !== "ok")) {
      pill.classList.add("ci-status-link");
      pill.setAttribute("role", "button");
      pill.tabIndex = 0;
      pill.title += "\nClick to open the case in eCourt; E-Court Suite presses its Documents button there.";
      const go = (e) => { e.stopPropagation(); e.preventDefault(); openEcourt(hg, { docs: true }); };
      pill.addEventListener("click", go);
      pill.addEventListener("dblclick", (e) => e.stopPropagation());
      pill.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
    }
    const placeSaid = hearingLib.placeText(place, it.older);
    b.title = (folder ? `Case folder: ${folderSaid}\nClick the case for its buttons; double-click to open ${place.name}, the whole case folder.` : "Click the case for its buttons, Find its folder among them; double-click to look for it at once.")
      + `\n${placeSaid.title}` + (st && st.title ? "\n" + st.title : hg.mark ? "\n" + said.title : "")
      + (hg.undated ? `\nAdded by its case number, with no hearing date.${hg.view.latest && hg.view.latest.length ? "\nLatest on the docket:\n" + hg.view.latest.join("\n") : ""}` : `\nFrom the hearings sheet: ${hg.sheet}, row ${hg.row}; case number read: ${hg.caseNumber || "none"}.`)
      + (hg.waiting ? `\nMarked ${hg.mark === "off" ? "off" : "on"} calendar here; not yet written into ${sheet.name} (open in Excel?).` : "");
    const openIt = async () => {
      if (folder) {
        if (!(await permitted(folder, "readwrite", true))) return;
        try { await openCaseFolder(folder, { inWindow: true }); }
        catch { shellToast(`“${place.name}” could not be opened — it may have been moved or deleted.`, 5000); renderCaseFolders(); }
      } else locateCase(hg);
    };
    // A click opens the case's buttons and a second closes them; a double
    // click opens the case folder (the owner: "I could click on the case
    // first to select it, and only then would all the buttons appear").
    // The cases to work next have them open already (the open rule,
    // openHearings), and a click leaves them.
    const selKey = noteKey(hg);
    const pinned = !pinOff() && openIts.has(it);
    b.setAttribute("aria-expanded", pinned || selectedHearing === selKey ? "true" : "false");
    b.addEventListener("click", (e) => {
      // The hearing clicked is the one the keys act on (Home's keyboard shortcuts).
      holdHearing(row, { scroll: false });
      if (e.detail >= 2) { if (!pinned) selectHearing(row, selKey, true); openIt(); return; }
      if (!pinned) selectHearing(row, selKey, selectedHearing !== selKey);
    });
    // A closed row's own way into its folder: a small folder button, shown
    // on hover or keyboard focus, running the same openIt.
    if (!pinned) {
      const fb = document.createElement("span");
      fb.className = "ci-quick-open";
      fb.setAttribute("role", "button");
      fb.tabIndex = 0;
      fb.innerHTML = icon(folder ? "folder" : "search", { size: 14 });
      fb.title = folder ? `Open ${place.name}, the whole case folder` : "Find its folder…";
      fb.setAttribute("aria-label", fb.title);
      const go = (e) => { e.stopPropagation(); e.preventDefault(); openIt(); };
      fb.addEventListener("click", go);
      fb.addEventListener("dblclick", (e) => e.stopPropagation());
      fb.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
      b.querySelector(".ci-main").appendChild(fb);
    }
    row.appendChild(b);
    if (r) caseDraggable(row, r);
    // The buttons in fixed slots, each in the same place on every row, an
    // empty slot keeping its room: the folder's own (on the first hearing of
    // its case only), then Done, Off calendar and eCourt.
    // At a glance: where the folder stands in PDF-Linker's line.
    if (controls && r && r.rank) {
      const tag = document.createElement("span");
      tag.className = "ci-place ci-place-glance";
      tag.textContent = caseLib.ordinal(r.rank);
      tag.title = caseLib.lineTitle(r.rank, r.name);
      statusCol.prepend(tag);
    }
    // The buttons, built when the case is selected: under the row, labelled.
    row.__selKey = selKey;
    row.__hg = hg;
    row.__open = openIt;
    if (heldHearing === selKey && homeKeysOn()) row.classList.add("kb-cursor");
    row.__tools = () => {
      const bar = document.createElement("div");
      bar.className = "hearing-tools";
      const add = (el, label = true) => { if (!el) return; if (label) labelTools(el); bar.appendChild(el); };
      // In this order, each in the same place on every row (the owner's spec,
      // 2026-12-18): Open case folder and eCourt, then Claude run, Word, Log
      // to share, Workup, the line controls and Take over; Done and Off
      // calendar at the right end, since they write to the sheet. Open and
      // Find its folder share one width, as do Off and On calendar; a case
      // with no eCourt link keeps its slot empty. Only the first ready
      // case's Open case folder is filled.
      const open = document.createElement("button");
      open.className = "ht-open" + (it === leadIt ? " filled" : "");
      open.innerHTML = `${icon(folder ? "folder" : "search", { size: 16 })}<span>${folder ? "Open case folder" : "Find its folder…"}</span>`;
      open.title = folder ? `Open ${place.name}, the whole case folder, in a window of its own (or double-click the case)` : "Pick this case's folder (moved somewhere Home does not look?); Home keeps it as this hearing's";
      if (homeKeysOn()) open.title += "\nKeyboard: O or Enter, on the hearing held (N holds the next case ready to finish)";
      open.addEventListener("click", (e) => { e.stopPropagation(); openIt(); });
      bar.appendChild(open);
      if (hearingLib.ecourtUrlOf(hg)) add(ecourtButton(hg));
      else if (hg.undated) {
        // Not found on eCourt: its page linked by hand.
        const lb = document.createElement("button");
        lb.className = "ci-ecourt ci-ecourt-link";
        iconise(lb, "link", "Link eCourt page");
        lb.title = "Paste the case's eCourt address, for when eCourt's search does not find it";
        lb.addEventListener("click", (e) => { e.stopPropagation(); linkUndatedDialog(hg.undated); });
        add(lb);
      } else { const gap = document.createElement("span"); gap.className = "ht-slot-empty"; gap.setAttribute("aria-hidden", "true"); bar.appendChild(gap); }
      const editable = sheet.state === "ok" || sheet.state === "error";
      // No Add note button here (the owner, 2026-12-14: it "seems redundant
      // with the existing note"): the row's sticky note is the one way to a
      // note. No ruling of any kind either (the owner, 2026-12-14 cut the
      // button; 2026-12-18 the whole ruling history: "I don't need it").
      add(r && !r.locked && showClaudeButton() ? claudeButton(hg, r) : null);
      const own = controls && r && !r.locked;
      if (own && canOpenWord() && caseLib.wordDocs(r.listing).length) add(wordButton(r));
      if (own && caseLib.hasShareLog(r.listing)) add(shareLogButton(r));
      // Workup Search, where a workup names the case, in its own place once
      // the count comes back (addWorkupButton): it arrives after the rest is
      // drawn, so it fills a slot and never pushes Done or Off calendar.
      const workSlot = document.createElement("span");
      workSlot.className = "ht-workup-slot";
      bar.appendChild(workSlot);
      addWorkupButton(hg, bar, (wb, n) => {
        iconise(wb, "file-text", n > 1 ? `Workup (${n})` : "Workup");
        labelTools(wb);
        if (workSlot.isConnected) workSlot.replaceWith(wb); else bar.appendChild(wb);
      });
      if (own && r.listing) { const lc = lineControls(r); if (lc.childNodes.length) { if (lc.querySelector(".ci-line-add")) labelTools(lc); bar.appendChild(lc); } }
      if (own && r.status && r.status.state === "stalled") add(takeOverButton(r), false);
      if (hg.undated) {
        // Done and Remove: kept with the case's own list (and its tab of the sheet), not a hearing's row.
        const end = document.createElement("span");
        end.className = "ht-end";
        for (const el of undatedEndButtons(hg)) { labelTools(el); end.appendChild(el); }
        bar.appendChild(end);
      } else if (editable) {
        const end = document.createElement("span");
        end.className = "ht-end";
        for (const el of [doneButton(hg), calendarButton(hg)]) { labelTools(el); end.appendChild(el); }
        bar.appendChild(end);
      }
      bar.addEventListener("click", (e) => e.stopPropagation());
      return bar;
    };
    if (pinned) { row.classList.add("pinned"); row.appendChild(row.__tools()); }
    else if (selectedHearing === selKey) { row.classList.add("selected"); row.appendChild(row.__tools()); }
    // A day folded to its band keeps its rows, hidden, so Find case and
    // Weeks ahead can open the day and reach them (openFoldedDay).
    row.dataset.fold = dayKeyOf(dayKey);
    if (folded) row.hidden = true;
    row.__ready = readyOf.get(it) ? readyOf.get(it).state : "";
    listEl.appendChild(row);
    // The note's panel is in the list only while it is open.
    if (noteEl && !noteEl.hidden) listEl.appendChild(noteEl);
  }
  fitColumns(listEl);
  if (shownAll.length > HEARING_ROWS_MAX) empty(`And ${shownAll.length - HEARING_ROWS_MAX} more in the sheet.`);
}

document.getElementById("hearings-link")?.addEventListener("click", async () => {
  const h = await sheetHandle();
  // Linked but not readable this session: the leave is asked again. Refused,
  // the dialog follows, to link it afresh.
  if (h && !(await permitted(h, "read", false)) && (await permitted(h, "read", true))) { renderCaseFolders(); return; }
  let picked;
  try {
    [picked] = await showPicker("showOpenFilePicker", {
      id: "hearings",
      types: [{ description: "Excel workbook", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx", ".xlsm"] } }],
      multiple: false,
    });
  } catch (e) { if (e && e.name !== "AbortError") shellToast(String(e.message || e), 5000); return; }
  if (!picked) return;
  if (!/\.(xlsx|xlsm)$/i.test(picked.name)) { shellToast("The hearings sheet must be an Excel workbook (.xlsx or .xlsm). An older .xls can be saved as .xlsx from Excel.", 7000); return; }
  try { await foldersTx("places", "readwrite", (s) => s.put(picked, "hearings")); }
  catch { shellToast("The hearings sheet could not be kept: this browser is not storing anything for the app.", 6000); return; }
  sheetSeen = null;
  hearingsShown = "";
  renderCaseFolders();
});
document.getElementById("hearings-all")?.addEventListener("click", () => {
  hearingsAll = !hearingsAll;
  hearingsShown = "";
  renderCaseFolders();
});
document.getElementById("hearings-past")?.addEventListener("click", async () => {
  hearingsPast = !hearingsPast;
  hearingsShown = "";
  renderCaseFolders();
  // They come under every upcoming hearing, out of sight on a long list (the
  // owner, 2026-11-20: "Show previous doesn't seem to do anything"): brought
  // into view, and lit for a moment; hidden again, back to the list's top.
  const want = hearingsPast;
  for (let i = 0; i < 100 && hearingsPast === want; i++) {
    const head = document.querySelector("#hearing-list .hearing-past-head");
    if (want && head) {
      head.scrollIntoView({ behavior: "smooth", block: "start" });
      head.classList.remove("flash");
      void head.offsetWidth;
      head.classList.add("flash");
      return;
    }
    if (!want && !head) {
      document.getElementById("hearings")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
});

// ---- Home: find a case's folder ---------------------------------------------
//
// The owner (2026-11-18): "Instead of clicking the case name for a not
// downloaded case sending me to e-court (I can use the ecourt button for
// that) it should let me try to locate the file (because I might have just
// moved it to another folder)." A click on a hearing with no folder found
// asks for the folder (the dialog starts where the last one was found), and
// the folder picked is that hearing's from then on: a LINK, by its case
// number (else its case name's words), kept in the folders database (`places`
// → "hearingLinks") and looked at before any matching (hearingItems). A
// folder carrying another case's number, or no sign of a case at all, is
// refused. Then it opens, as a click on a found case does. Links older than
// HEARING_LINK_KEEP_MS are let go, and a link's folder moved from the
// Folders list moves with it (moveCase).
const HEARING_LINK_KEEP_MS = 120 * 86400000;
let hearingLinksSeen = null; // [{ key, handle, at, caseName }]
const linkKey = (hg) => hg.caseNumber || "name:" + hearingLib.nameWords(hg.caseName).join(" ");
async function hearingLinks() {
  if (!hearingLinksSeen) {
    try { hearingLinksSeen = ((await foldersTx("places", "readonly", (st) => st.get("hearingLinks"))) || []).filter((l) => l && l.handle && l.handle.kind === "directory"); }
    catch { hearingLinksSeen = []; }
    const now = Date.now();
    const kept = hearingLinksSeen.filter((l) => now - (l.at || 0) <= HEARING_LINK_KEEP_MS);
    if (kept.length !== hearingLinksSeen.length) { hearingLinksSeen = kept; await saveHearingLinks(); }
  }
  return hearingLinksSeen;
}
async function saveHearingLinks() {
  try { await foldersTx("places", "readwrite", (st) => st.put(hearingLinksSeen, "hearingLinks")); }
  catch { shellToast("The folder could not be kept: this browser is not storing anything for the app.", 6000); }
}
async function locateCase(hg) {
  let dir;
  try { dir = await showPicker("showDirectoryPicker", { id: "locate", mode: "readwrite" }); }
  catch (e) { if (e && e.name !== "AbortError") shellToast(String(e.message || e), 5000); return; }
  let listing = null;
  try { listing = await readListing(dir); } catch { listing = null; }
  const nums = [...new Set([...hearingLib.caseNumbersIn(dir.name), ...listingNumbers(listing)])];
  if (hg.caseNumber && nums.length && !nums.includes(hg.caseNumber)) {
    shellToast(`${dir.name} is not ${hg.caseName}'s folder: it carries ${nums.join(", ")}, not ${hg.caseNumber}.`, 8000);
    return;
  }
  if (!listing || !caseLib.isCaseListing(listing)) {
    shellToast(`${dir.name} holds no case papers (no PDF, Word document or PDF-Linker files): pick the case's own folder.`, 8000);
    return;
  }
  const links = await hearingLinks();
  const key = linkKey(hg);
  for (let i = links.length - 1; i >= 0; i--) if (links[i].key === key) links.splice(i, 1);
  links.push({ key, handle: dir, at: Date.now(), caseName: hg.caseName });
  await saveHearingLinks();
  hearingsShown = ""; caseShown = "";
  shellToast(`${dir.name} is now ${hg.caseName}'s case folder.`, 5000);
  renderCaseFolders();
  try { await openCaseFolder(dir, { inWindow: true }); } catch { /* listed; a click opens it */ }
}

// ---- Home: folders -----------------------------------------------------------
//
// The owner (2026-11-18): "I want to add the ability to drag and drop them
// into another folder straight from the hearings menu. Can you add a file
// explorer style folder list to the left side?" And: "They should still
// remain in the Hearing list until the hearing date has passed."
//
// The FOLDERS LIST (#folder-tree) holds Downloads (once linked) and the
// folders the operator adds (+), kept as handles in the folders database
// (`places` → "treeRoots"), with write leave asked at the pick. Each opens
// like File Explorer's, a level at a time; a folder whose name carries a case
// number is a case folder and opens no further. A case folder's row, on a
// hearing or in Case folders, is dragged onto a folder of the list; the move
// bar asks, and Move moves it (viewer/case-move.js, moveFolder: a page can
// move files but not folders, so it is moved file by file into a folder of
// the same name, and the emptied one is taken away). Refused while
// PDF-Linker runs in it or a reader tab holds it (moveBlocker), and where a
// file would land on another. The click on Move is the one the write leave
// is asked on.
//
// A moved folder stays on its hearing's row: the list's own folders are
// looked through for case folders (treeIndex: their folders, and one level
// further under any whose name is no case's), as Downloads is. In PDF+, the
// folder's PDF-Linker launcher is rewritten to name its new place (main.js
// "pdfplus:folder-path"; retargetLauncher), so Re-run and Take over still
// reach it.
const TREE_KIDS_MAX = 300;
const TREE_INDEX_MS = 60000;
const SPRING_OPEN_MS = 800;
let moveLib = null;
let treeRootsSeen = null;     // the handles added, in order
const treeOpen = new Set();   // keys of the folders opened: "<root>/<name>/<name>"
let treeShown = "";
let treeBusy = false, treeAgain = false;
let treeIndexSeen = null;     // { at, places }
let caseDragRow = null;       // …and its row, where the move bar then stands
let caseDrag = null;          // the row being dragged, while it is
// The folders list as one drop target (treeDropOn).
const TREE_DROP_REACH = 8;    // px beyond the first and last rows a drop still reaches
let treeDropCtx = { dl: null, dlState: "" };
let treeDropShown = null;     // the row outlined
let treeSpring = { row: null, timer: 0 };

async function treeRoots() {
  if (!treeRootsSeen) {
    try { treeRootsSeen = ((await foldersTx("places", "readonly", (st) => st.get("treeRoots"))) || []).filter((h) => h && h.kind === "directory"); }
    catch { treeRootsSeen = []; }
  }
  return treeRootsSeen;
}
async function saveTreeRoots() {
  try { await foldersTx("places", "readwrite", (st) => st.put(treeRootsSeen, "treeRoots")); }
  catch { shellToast("The folders list could not be kept: this browser is not storing anything for the app.", 6000); }
}
/** A folder's own folders, by name: [{ name, handle }], sorted as File Explorer sorts. */
async function subfolders(dir) {
  const out = [];
  for await (const [name, h] of dir.entries()) if (h.kind === "directory" && !name.startsWith(".")) out.push({ name, handle: h });
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
}
const isCaseName = (name) => !!hearingLib && hearingLib.caseNumbersIn(name).length > 0;

/**
 * The case folders standing in the folders the operator added: each one's
 * own folders, and those one level further under any whose name carries no
 * case number (a folder per judge, per month). Names only; read again every
 * TREE_INDEX_MS, and at once after a move.
 */
async function treeIndex() {
  const now = Date.now();
  if (treeIndexSeen && now - treeIndexSeen.at < TREE_INDEX_MS) return treeIndexSeen.places;
  const places = [];
  for (const root of await treeRoots()) {
    if (!(await permitted(root, "read", false))) continue;
    let kids;
    try { kids = await subfolders(root); } catch { continue; }
    for (const k of kids) {
      places.push({ name: k.name, kind: "folder", handle: k.handle, parent: root, root, chain: [k.name], inTree: true });
      if (isCaseName(k.name)) continue;
      let grand;
      try { grand = await subfolders(k.handle); } catch { continue; }
      for (const g of grand) places.push({ name: g.name, kind: "folder", handle: g.handle, parent: k.handle, root, chain: [k.name, g.name], inTree: true });
    }
  }
  treeIndexSeen = { at: now, places };
  return places;
}

/** Draw the folders list: each root, and under each folder opened its own folders. */
// The Folders sidebar is there only while it has work: a hearing on the list
// marked done whose case folder is still in Downloads, the row that carries
// the "still in Downloads" marker and is dragged onto a folder to file it
// (the owner, 2026-12-17: "I don't need the folders there all the time, they
// should only be there when there is a tentative marked done that is still in
// downloads"). Otherwise the whole sidebar goes, and its foot (how Home works;
// PDF+'s version and updates are at the top since 2026-12-18) moves under the
// hearings (the owner, same day,
// "yes" to that). A drag or a move under way keeps the sidebar up.
function foldersWanted(items) {
  return (items || []).some((it) => it.inDl && it.hg && it.hg.mark === "done");
}
function showFoldersList(items) {
  const panel = document.getElementById("folder-tree");
  const app = panel && panel.closest(".home-app");
  const main = app && app.querySelector(".home-main");
  if (!panel || !app || !main) return;
  const busy = !!caseDrag || !!(moveBar && !moveBar.hidden);
  const idle = !busy && !foldersWanted(items);
  app.classList.toggle("no-folders", idle);
  const foot = document.getElementById("home-foot");
  if (foot) {
    const home = idle ? main : panel;
    if (foot.parentElement !== home) {
      const help = foot.querySelector(".home-more");
      if (help) help.open = false;
      home.appendChild(foot);
    }
  }
}
async function renderTree(dl, dlState, underDrag = false) {
  if (treeBusy) { treeAgain = true; return; }
  treeBusy = true;
  try {
    do { treeAgain = false; await renderTreeNow(dl, dlState, underDrag); } while (treeAgain);
  } catch (e) { console.warn(e); }
  finally { treeBusy = false; }
}
async function renderTreeNow(dl, dlState, underDrag = false) {
  const box = document.getElementById("tree-list");
  // Never redrawn under a drag, but for a folder the drag springs open.
  if (!box || (caseDrag && !underDrag)) return;
  treeDropCtx = { dl, dlState };
  treeDropOn(box);
  if (!hearingLib) hearingLib = await import("./viewer/hearing-sheet.js");
  const roots = [];
  if (dl && dlState === "ok") roots.push({ handle: dl, fixed: true });
  // The folders added, by name as File Explorer sorts (the owner, 2026-12-02:
  // "the folders in PDF+ should be in alaphabetical order"); Downloads stays
  // first. `idx` is the folder's place in `treeRoots`, which keys its open
  // state and is what ✕ takes off.
  const added = [];
  for (const [idx, h] of (await treeRoots()).entries()) added.push({ handle: h, fixed: false, idx, locked: !(await permitted(h, "read", false)) });
  added.sort((a, b) => a.handle.name.localeCompare(b.handle.name, undefined, { numeric: true, sensitivity: "base" }));
  roots.push(...added);
  // The nodes, depth first, each opened one's folders read now.
  const nodes = [];
  const add = async (handle, depth, key, root, chain, extra = {}) => {
    const open = treeOpen.has(key);
    const node = { handle, depth, key, root, chain, name: handle.name, open, leaf: depth > 0 && isCaseName(handle.name), ...extra };
    nodes.push(node);
    if (!open || node.leaf || node.locked) return;
    let kids = [];
    try { kids = await subfolders(handle); } catch { node.unreadable = true; return; }
    node.kids = kids.length;
    for (const k of kids.slice(0, TREE_KIDS_MAX)) await add(k.handle, depth + 1, key + "/" + k.name, root, [...chain, k.name]);
    if (kids.length > TREE_KIDS_MAX) nodes.push({ more: kids.length - TREE_KIDS_MAX, depth: depth + 1, key: key + "/…" });
  };
  for (const r of roots) await add(r.handle, 0, (r.fixed ? "dl" : "r" + r.idx) + ":" + r.handle.name, r.handle, [], { fixed: r.fixed, locked: !!r.locked, rootIndex: r.fixed ? -1 : r.idx });
  const sig = nodes.map((n) => [n.key, n.open ? 1 : 0, n.leaf ? 1 : 0, n.locked ? 1 : 0, n.kids || 0, n.more || 0, n.unreadable ? 1 : 0].join("|")).join("\n") + "\n" + dlState;
  if (sig === treeShown) return;
  treeShown = sig;
  box.textContent = "";
  if (!nodes.length) {
    const p = document.createElement("p");
    p.className = "tree-empty";
    p.textContent = "Add the folders you file cases into with + Add, or drop several here from File Explorer; then drag a case onto one to move it there.";
    box.appendChild(p);
    return;
  }
  // A drop is taken by the folder a row stands for: a folder's own row, or
  // for a case folder's row (and "and N more") the folder it sits in, which
  // is the nearest row above at a lesser depth (treeDropOn).
  const opened = []; // the folder rows above, by depth
  for (const n of nodes) {
    const el = document.createElement("div");
    el.className = "tree-node" + (n.leaf ? " leaf" : "") + (n.depth === 0 ? " root" : "");
    if (n.more || n.leaf) {
      const up = opened[n.depth - 1];
      el.__drop = up ? { n: up.n, row: up.el, own: false } : null;
    } else {
      opened.length = n.depth;
      opened[n.depth] = { n, el };
      // A folder still waiting for leave takes a drop too: the leave is asked
      // on the move bar's Move (the owner found today's and tomorrow's cases
      // would not drop).
      el.__drop = { n, row: el, own: true };
    }
    el.style.setProperty("--depth", n.depth);
    if (n.more) {
      el.classList.add("tree-more");
      el.textContent = `and ${n.more} more`;
      box.appendChild(el);
      continue;
    }
    const caret = document.createElement("span");
    caret.className = "tree-caret";
    caret.textContent = n.leaf ? "" : n.open ? "▾" : "▸";
    el.appendChild(caret);
    el.insertAdjacentHTML("beforeend", `<span class="tree-icon">${icon("folder", { size: 15 })}</span>`);
    const label = document.createElement("span");
    label.className = "tree-name";
    label.textContent = n.name;
    el.appendChild(label);
    el.title = n.leaf ? `${n.name}: a case folder` : n.locked ? `${n.name}: click to let PDF+ read it again` : `${n.name}${n.unreadable ? " could not be read" : ""}. Drag a case here to move it into this folder.`;
    if (n.depth === 0 && !n.fixed) {
      const x = document.createElement("button");
      x.className = "tree-remove";
      x.textContent = "✕";
      x.title = `Take ${n.name} off the folders list (nothing on disk changes)`;
      x.setAttribute("aria-label", x.title);
      x.addEventListener("click", async (e) => {
        e.stopPropagation();
        const roots = await treeRoots();
        roots.splice(n.rootIndex, 1);
        await saveTreeRoots();
        treeIndexSeen = null; treeShown = ""; hearingsShown = "";
        renderCaseFolders();
      });
      el.appendChild(x);
    }
    el.addEventListener("click", async () => {
      if (n.locked) { if (await permitted(n.handle, "readwrite", true)) { treeShown = ""; treeIndexSeen = null; renderCaseFolders(); } return; }
      if (n.leaf) return;
      if (treeOpen.has(n.key)) treeOpen.delete(n.key); else treeOpen.add(n.key);
      treeShown = "";
      renderTree(dl, dlState);
    });
    box.appendChild(el);
  }
}

/**
 * A case folder's row may be dragged onto the folders list. The picture
 * dragged is a small chip with the case's name, beside the pointer and to its
 * right: Chrome's own picture is the whole row, as wide as Home's main
 * column, held where it was grabbed, so it lay over the folders list on the
 * left and hid the folder being aimed at (the owner, 2026-12-03: "It is hard
 * to drag and drop accurately the cases into the folders").
 */
function caseDraggable(row, r) {
  row.draggable = true;
  row.classList.add("draggable");
  row.addEventListener("dragstart", (e) => {
    caseDrag = r;
    caseDragRow = row;
    document.body.classList.add("case-dragging");
    try { e.dataTransfer.setData("text/plain", r.name); e.dataTransfer.effectAllowed = "move"; } catch { /* no data */ }
    try {
      const chip = document.createElement("div");
      chip.className = "case-drag-chip";
      const pill = document.createElement("span");
      pill.textContent = r.name;
      chip.appendChild(pill);
      document.body.appendChild(chip);
      e.dataTransfer.setDragImage(chip, 0, 0);
      setTimeout(() => chip.remove(), 0);
    } catch { /* Chrome's own picture */ }
  });
  row.addEventListener("dragend", () => {
    caseDrag = null;
    document.body.classList.remove("case-dragging");
    treeDropShow(null);
  });
}

/**
 * The folders list takes a dragged case as one target, not row by row: the
 * pointer's folder is the row nearest it up and down (the gaps between rows,
 * and the row's own caret, icon and name, are no longer places a drop misses
 * or the outline flickers off), and a case folder's row stands for the folder
 * it is in. Beyond the first and last rows by more than TREE_DROP_REACH, or
 * outside the list, there is none.
 */
function treeDropAt(box, y) {
  const rows = box.querySelectorAll(".tree-node");
  if (!rows.length) return null;
  const top = rows[0].getBoundingClientRect().top, bottom = rows[rows.length - 1].getBoundingClientRect().bottom;
  if (y < top - TREE_DROP_REACH || y > bottom + TREE_DROP_REACH) return null;
  let best = null, bestGap = Infinity;
  for (const el of rows) {
    const b = el.getBoundingClientRect();
    const gap = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
    if (gap < bestGap) { bestGap = gap; best = el; }
    if (!gap) break;
  }
  return best && best.__drop && best.__drop.row.isConnected ? best.__drop : null;
}
function treeDropShow(row) {
  if (treeDropShown === row) return;
  if (treeDropShown) treeDropShown.classList.remove("drop-here");
  treeDropShown = row;
  if (row) row.classList.add("drop-here");
}
function treeSpringStop() { clearTimeout(treeSpring.timer); treeSpring = { row: null, timer: 0 }; }
function treeDropOn(box) {
  if (box.__treeDrop) return;
  box.__treeDrop = true;
  box.addEventListener("dragover", (e) => {
    if (!caseDrag) return;
    const t = treeDropAt(box, e.clientY);
    if (!t) { treeDropShow(null); treeSpringStop(); return; }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    treeDropShow(t.row);
    // Held over a closed folder's own row, it opens, as File Explorer's do.
    const n = t.n;
    if (!t.own || n.open || n.locked) { treeSpringStop(); return; }
    if (treeSpring.row === t.row) return;
    treeSpringStop();
    treeSpring.row = t.row;
    treeSpring.timer = setTimeout(() => {
      treeSpring = { row: null, timer: 0 };
      if (!caseDrag) return;
      treeOpen.add(n.key);
      treeShown = "";
      treeDropShow(null);
      renderTree(treeDropCtx.dl, treeDropCtx.dlState, true);
    }, SPRING_OPEN_MS);
  });
  box.addEventListener("dragleave", (e) => {
    if (e.relatedTarget && box.contains(e.relatedTarget)) return;
    treeDropShow(null);
    treeSpringStop();
  });
  box.addEventListener("drop", (e) => {
    if (!caseDrag) return;
    const t = treeDropAt(box, e.clientY);
    treeDropShow(null);
    treeSpringStop();
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    const r = caseDrag, row = caseDragRow;
    caseDrag = null;
    document.body.classList.remove("case-dragging");
    askMove(r, t.n, row);
  });
}

// The move bar: asks, then says how the move goes.
const MOVED_SHOWN_MS = 3500;   // how long "Moved …" shows before it goes by itself
let moveBar = null;
let moveBarAt = null;          // the row the bar stands at: the case dragged
function placeMoveBar() {
  const bar = moveBar, row = moveBarAt;
  if (!bar || bar.hidden) return;
  // The row drawn again (after a move) is another element: the bar stays put.
  if (!row || !row.isConnected) return;
  const r = row.getBoundingClientRect();
  bar.classList.add("at-case");
  const w = bar.offsetWidth, h = bar.offsetHeight, gap = 6, edge = 8;
  let top = r.bottom + gap;
  if (top + h > window.innerHeight - edge) top = r.top - gap - h;   // no room under it: over it
  top = Math.max(edge, Math.min(top, window.innerHeight - edge - h));
  const left = Math.max(edge, Math.min(r.left, window.innerWidth - edge - w));
  bar.style.left = `${Math.round(left)}px`;
  bar.style.top = `${Math.round(top)}px`;
}
function showMoveBar(row) {
  if (row !== undefined) {
    moveBarAt = row || null;
    if (moveBar && !moveBarAt) { moveBar.classList.remove("at-case"); moveBar.style.left = ""; moveBar.style.top = ""; }
  }
  if (!moveBar) {
    window.addEventListener("scroll", placeMoveBar, true);
    window.addEventListener("resize", placeMoveBar);
    moveBar = document.createElement("div");
    moveBar.id = "move-bar";
    moveBar.setAttribute("role", "dialog");
    moveBar.innerHTML = `<span class="mb-text"></span><button class="mb-go">Move</button><button class="mb-cancel">Cancel</button>`;
    document.body.appendChild(moveBar);
  }
  moveBar.hidden = false;
  placeMoveBar();
  return moveBar;
}
async function askMove(r, n, row) {
  const bar = showMoveBar(row || null);
  const where = [n.root.name, ...n.chain].join(" › ");
  const go = bar.querySelector(".mb-go"), cancel = bar.querySelector(".mb-cancel");
  go.disabled = false; cancel.disabled = false;
  go.hidden = false; cancel.textContent = "Cancel";
  cancel.onclick = () => { bar.hidden = true; };
  // A case open in its own window would lose its folder under it: offered
  // closed first, in the same click.
  const cw = r.handle ? await caseWindowHolding(r.handle) : null;
  if (cw) {
    bar.querySelector(".mb-text").textContent = `“${r.name}” is open in its own window. Close that window and move it into ${where}?`;
    go.textContent = "Close window and move";
    go.onclick = async () => { try { cw.win.close(); } catch { /* gone */ } await new Promise((res) => setTimeout(res, 400)); go.textContent = "Move"; moveCase(r, n); };
  } else {
    bar.querySelector(".mb-text").textContent = `Move “${r.name}” into ${where}?${n.locked ? " (PDF+ asks your leave for it first.)" : ""}`;
    go.textContent = "Move";
    go.onclick = () => moveCase(r, n);
  }
  placeMoveBar();
  go.focus();
}

/** A window of the app that holds the folder (a case opened in its own window), or null. */
async function caseWindowHolding(dir) {
  for (const cw of caseWindows) {
    if (!cw.win || cw.win.closed || cw.name !== dir.name) continue;
    let held = [];
    try { held = (cw.win.__shellCaseDirs && cw.win.__shellCaseDirs()) || []; } catch { held = []; }
    for (const d of held) { try { if (d && (await d.isSameEntry(dir))) return cw; } catch { /* gone */ } }
  }
  return null;
}
/** Whether a reader tab holds the folder. */
async function inReader(dir) {
  for (const t of tabs) {
    if (!t.text) continue;
    let held = t.dir;
    try { held = t.iframe.contentWindow.__textReaderSource?.()?.dir || held; } catch { /* not ready */ }
    try { if (held && (await held.isSameEntry(dir))) return true; } catch { /* gone */ }
  }
  return false;
}

async function moveCase(r, n) {
  const bar = showMoveBar();
  const text = bar.querySelector(".mb-text");
  const go = bar.querySelector(".mb-go"), cancel = bar.querySelector(".mb-cancel");
  const done = (msg) => { text.textContent = msg; placeMoveBar(); go.hidden = true; cancel.disabled = false; cancel.textContent = "Close"; cancel.onclick = () => { bar.hidden = true; }; };
  go.disabled = true; cancel.disabled = true;
  if (!moveLib) moveLib = await import("./viewer/case-move.js");
  const src = r.handle, target = n.handle;
  // Asked on this click: the folder, the one holding it, and the target.
  for (const h of [src, r.parent, target]) {
    if (h && !(await permitted(h, "readwrite", true))) return done(`“${r.name}” was not moved: PDF+ may not write into ${h.name}.`);
  }
  let state = "";
  try { state = caseLib.folderStatus(await readListing(src), Date.now()).state; } catch { /* unreadable: the move finds out */ }
  if (runsStarted.some((x) => x.name === r.name)) state = "starting";
  const why = moveLib.moveBlocker({ state, inReader: (await inReader(src)) || !!(await caseWindowHolding(src)) });
  if (why) return done(`“${r.name}” was not moved: ${why}`);
  // The opened-here records of this folder, its hearing links and its place
  // in line, to point at its new place (the old handle dies with the move).
  const moved = new Set(), movedLine = new Set();
  for (const l of await hearingLinks()) { try { if (l.handle.name === r.name && (await l.handle.isSameEntry(src))) moved.add(l); } catch { /* gone */ } }
  for (const e of await prioAll()) { try { if (e.name === r.name && (await e.handle.isSameEntry(src))) movedLine.add(e); } catch { /* gone */ } }
  const records = [];
  for (const rec of await foldersAll()) {
    if (rec.name !== r.name) continue;
    try { if (await rec.handle.isSameEntry(src)) records.push(rec); } catch { /* gone */ }
  }
  let res;
  try {
    text.textContent = `Moving “${r.name}”…`;
    res = await moveOnDisk(r, n);
    if (!res) res = await moveLib.moveFolder(src, target, { parent: r.parent || null, onFile: (i, total) => { text.textContent = `Moving “${r.name}”: ${i} of ${total} files…`; } });
  } catch (e) {
    const msg = (e && e.message) || String(e);
    done(`“${r.name}” was ${/^(a folder cannot|it is already|this browser|.* already has )/.test(msg) ? "not moved" : e && e.moved === 0 ? "not moved" : "only partly moved (drag it onto the same folder again to finish)"}: ${msg}.`);
    afterMove(r, n);
    return;
  }
  for (const rec of records) {
    try { await foldersTx("folders", "readwrite", (st) => st.put({ ...rec, handle: res.dir })); } catch { /* listed again once opened */ }
  }
  // A hearing's link and a place in line follow the folder to its new place.
  let relinked = false;
  for (const l of await hearingLinks()) if (moved.has(l)) { l.handle = res.dir; relinked = true; }
  if (relinked) await saveHearingLinks();
  let reline = false;
  for (const e of await prioAll()) if (movedLine.has(e)) { e.handle = res.dir; reline = true; }
  if (reline) await prioSave();
  const launcher = await retargetLauncher(res.dir, n, r.name);
  const notes = [];
  if (res.left) notes.push(`the empty folder is left where it was`);
  if (launcher === "unknown") notes.push("its PDF-Linker launcher still names the old place, so run PDF-Linker on it afresh before using Re-run");
  if (launcher === "browser") notes.push("its PDF-Linker launcher still names the old place (PDF+ rewrites it; a browser cannot)");
  done(`Moved “${r.name}” into ${n.name}${res.moved > 0 ? ` (${res.moved} files)` : ""}.${notes.length ? " Note: " + notes.join("; ") + "." : ""}`);
  // A move that went needs no answer (the owner, 2026-12-14: "I shouldn't
  // need to close the succesfull removal confirmation"): it goes by itself,
  // unless it carries a note to read, the pointer is on it, or another move
  // has taken the bar since.
  if (!notes.length) {
    const said = text.textContent;
    const close = () => {
      if (bar.hidden || text.textContent !== said) return;
      if (bar.matches(":hover")) { setTimeout(close, 1000); return; }
      bar.hidden = true;
    };
    setTimeout(close, MOVED_SHOWN_MS);
  }
  treeOpen.add(n.key);
  afterMove(r, n);
}
/**
 * The move made by PDF+ itself, as File Explorer makes one (desktop/
 * folder-move.js: the folder renamed into its new place, whole): the owner
 * (2026-12-14), "I can manually move them with file explorer, so it is app
 * specific" — Chrome's own move() refused files Explorer moved. PDF+ is told
 * no path: a marker file of a name made for this move goes into the folder
 * and into the target, and main.js finds each by it. Returns what
 * moveFolder returns; null where there is no PDF+ or it could not find the
 * two places for sure (the page's own move is then made); throws, in
 * moveFolder's words, where the move was refused or stopped part-way.
 */
async function moveOnDisk(r, n) {
  const native = window.pdfplusNative;
  if (!native || typeof native.moveFolder !== "function") return null;
  const src = r.handle, target = n.handle;
  if (await src.isSameEntry(target)) return null;   // moveFolder says why not
  const name = `PDF+ move ${crypto.randomUUID()}.tmp`;
  const put = async (dir) => { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(name); await w.close(); };
  const drop = async (dir) => { try { await dir.removeEntry(name); } catch { /* gone with the move */ } };
  let got = null;
  try {
    await put(src); await put(target);
    const from = [];
    const dl = await downloadsDir().catch(() => null);
    for (const h of [dl, ...(await treeRoots())]) {
      if (!h) continue;
      try { const chain = await h.resolve(src); if (Array.isArray(chain) && chain.length) from.push({ root: h.name, chain }); } catch { /* not under it */ }
    }
    if (r.root && r.chain && r.chain.length) from.push({ root: r.root.name, chain: r.chain });
    from.push({ root: r.name, chain: [] });
    const into = [{ root: n.root.name, chain: n.chain }, { root: target.name, chain: [] }];
    got = await native.moveFolder({ marker: { name, size: new TextEncoder().encode(name).length }, from, into });
  } catch { got = null; }
  finally { await drop(src); await drop(target); }
  if (!got || got.unplaced) return null;
  if (got.ok) return { dir: await target.getDirectoryHandle(r.name), moved: got.moved, left: !!got.left };
  if (got.refused) throw new Error(got.refused);
  const stayed = Array.isArray(got.stayed) ? got.stayed : [];
  const err = new Error(stayed.length
    ? `${stayed.length} of ${stayed.length + (got.moved || 0)} files stayed where they were (${stayed[0]}${stayed.length > 1 ? ` and ${stayed.length - 1} more` : ""}); a file that will not move is usually open in another program, so close it there first [${got.code || "error"}]`
    : `Windows would not move it [${got.code || "error"}]`);
  err.moved = got.moved || 0;
  throw err;
}
function afterMove(r) {
  downloadsIndexSeen = null;
  treeIndexSeen = null;
  downloadsSeen.delete(r.name);
  caseShown = ""; hearingsShown = ""; treeShown = "";
  renderCaseFolders();
}

/**
 * Point the moved folder's PDF-Linker launcher at its new place: "ok", "none"
 * (no launcher, or one that names no place), "browser" (no PDF+ to say the
 * place), "unknown" (PDF+ could not say it for sure).
 */
async function retargetLauncher(dir, n, name) {
  const run = await import("./viewer/run-request.js");
  let launcher;
  try { launcher = await run.folderLauncher(dir); } catch { launcher = null; }
  if (!launcher || !launcher.token) return "none";
  const native = window.pdfplusNative;
  if (!native || typeof native.folderPath !== "function") return "browser";
  try {
    const fh = await dir.getFileHandle(launcher.name);
    const file = await fh.getFile();
    // The folders from the list's root down to the moved one (n.chain: the
    // root's own folders down to the folder dropped on).
    const now = await native.folderPath({ root: n.root.name, chain: [...n.chain, name], launcher: { name: launcher.name, size: file.size } });
    if (!now) return "unknown";
    const text = moveLib.retargetLauncher(await file.text(), run.folderPathOfToken(launcher.token), now);
    const w = await fh.createWritable();
    await w.write(text);
    await w.close();
    return "ok";
  } catch { return "unknown"; }
}

/** Put folders on the folders list (each once): { added: [names], already: [names] }. */
async function addTreeRoots(handles) {
  const roots = await treeRoots();
  const added = [], already = [];
  for (const h of handles) {
    let dup = false;
    for (const x of roots) { try { if (await x.isSameEntry(h)) { dup = true; break; } } catch { /* gone */ } }
    if (dup) { already.push(h.name); continue; }
    roots.push(h);
    added.push(h.name);
  }
  if (added.length) {
    await saveTreeRoots();
    treeIndexSeen = null; treeShown = ""; hearingsShown = "";
    renderCaseFolders();
  }
  return { added, already };
}
const namesSaid = (names) => (names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`);

document.getElementById("tree-add")?.addEventListener("click", async () => {
  let h;
  try { h = await showPicker("showDirectoryPicker", { id: "tree", mode: "readwrite" }); }
  catch (e) { if (e && e.name !== "AbortError") shellToast(String(e.message || e), 5000); return; }
  const { added } = await addTreeRoots([h]);
  if (!added.length) shellToast(`${h.name} is on the list already.`, 4000);
});

// SEVERAL FOLDERS AT ONCE (the owner, 2026-11-18: "Can you make it so that I
// can select multiple folders to add at once? I can't add my entire OneDrive
// folder, because it holds system files, but each of individual folders I
// have are inside of it"). The folder dialog picks one folder, and Chrome
// refuses one holding system folders; but folders dropped on a page come as
// handles (DataTransferItem.getAsFileSystemHandle), as many as were dragged.
// So the folders selected in File Explorer are dropped on the list. The
// handles are asked for at once, in the drop itself, as the API wants; files
// among them are left out.
{
  const panel = document.getElementById("folder-tree");
  const isOsDrop = (e) => !caseDrag && e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
  panel?.addEventListener("dragover", (e) => {
    if (!isOsDrop(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    panel.classList.add("drop-folders");
  });
  panel?.addEventListener("dragleave", (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove("drop-folders"); });
  panel?.addEventListener("drop", async (e) => {
    if (!isOsDrop(e)) return;
    e.preventDefault();
    e.stopPropagation(); // not opened as files by the shell's own drop
    panel.classList.remove("drop-folders");
    document.body.classList.remove("dragging");
    const asks = [...e.dataTransfer.items].filter((it) => it.kind === "file" && typeof it.getAsFileSystemHandle === "function").map((it) => it.getAsFileSystemHandle());
    if (!asks.length) { shellToast("This browser does not hand dropped folders to a page: add them one at a time with + Add.", 6000); return; }
    const got = (await Promise.allSettled(asks)).map((x) => (x.status === "fulfilled" ? x.value : null));
    const dirs = got.filter((h) => h && h.kind === "directory");
    const files = got.filter((h) => h && h.kind === "file").length;
    const refused = got.filter((h) => !h).length;
    const { added, already } = await addTreeRoots(dirs);
    const said = [];
    if (added.length) said.push(`Added ${added.length} folder${added.length === 1 ? "" : "s"}: ${namesSaid(added)}`);
    if (already.length) said.push(`${namesSaid(already)} ${already.length === 1 ? "was" : "were"} on the list already`);
    if (files) said.push(`${files} file${files === 1 ? "" : "s"} left out (only folders go on the list)`);
    if (refused) said.push(`${refused} the browser would not hand over (a folder holding system files)`);
    shellToast(said.join(". ") + ".", 7000);
  });
}

// ---- Home: open the case folder's Word documents ------------------------------
//
// The owner (2026-11-05): "Add a button to open the word document(s) inside
// that case folder to the pdf+ home screen". A page cannot start Word, so the
// button stands only in PDF+, whose main process opens a Word document in
// the program Windows opens it with (desktop/main.js, pdfplus:open-document;
// preload.js reads the file's path). The documents are the folder's own,
// not its subfolders' (case-folders.js, wordDocs). One opens at the click;
// several are listed under the button, each to open, with Open all.
function canOpenWord() {
  return !!(window.pdfplusNative && typeof window.pdfplusNative.openDocument === "function");
}
function wordButton(r) {
  const docs = caseLib.wordDocs(r.listing);
  const box = document.createElement("span");
  box.className = "ci-word";
  const b = document.createElement("button");
  b.className = "ci-word-btn";
  b.title = docs.length === 1 ? `Word: open ${docs[0]}` : `Word: open one or all of the ${docs.length} Word documents in ${r.name}`;
  iconise(b, "file-word", docs.length === 1 ? "Word" : `Word (${docs.length})`, docs.length > 1 ? `<span class="ci-ico-n">${docs.length}</span>` : "");
  b.setAttribute("aria-haspopup", docs.length > 1 ? "menu" : "false");
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    if (docs.length === 1) { openWordDocs(r, docs); return; }
    toggleWordMenu(box, r, docs);
  });
  box.appendChild(b);
  return box;
}
function closeWordMenus() {
  for (const m of document.querySelectorAll(".ci-word-menu")) m.remove();
  for (const b of document.querySelectorAll(".ci-word-btn.open, .ci-claude.open")) b.classList.remove("open");
}
// The list stands on the page, under the button, so the case list's own box
// does not clip it; a scroll or a resize closes it rather than leave it adrift.
function toggleWordMenu(box, r, docs) {
  const btn = box.querySelector(".ci-word-btn");
  const wasOpen = btn.classList.contains("open");
  closeWordMenus();
  if (wasOpen) return;
  const menu = document.createElement("div");
  menu.className = "ci-word-menu";
  menu.setAttribute("role", "menu");
  menu.dataset.folder = r.name;
  const item = (text, names, cls = "") => {
    const x = document.createElement("button");
    x.className = "ci-word-item" + (cls ? " " + cls : "");
    x.setAttribute("role", "menuitem");
    x.textContent = text;
    x.title = names.length === 1 ? `Open ${names[0]} in Word` : `Open all ${names.length} in Word`;
    x.addEventListener("click", (e) => { e.stopPropagation(); closeWordMenus(); openWordDocs(r, names); });
    return x;
  };
  for (const d of docs) menu.appendChild(item(d, [d]));
  menu.appendChild(item(`Open all ${docs.length}`, docs, "ci-word-all"));
  document.body.appendChild(menu);
  const at = btn.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(at.right - w, window.innerWidth - w - 8)) + "px";
  menu.style.top = (at.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, at.top - 4 - h) : at.bottom + 4) + "px";
  btn.classList.add("open");
  setTimeout(() => {
    document.addEventListener("click", closeWordMenus, { once: true });
    window.addEventListener("resize", closeWordMenus, { once: true });
    document.addEventListener("scroll", closeWordMenus, { once: true, capture: true });
  }, 0);
}
// A File read through the folder handle carries no path, so PDF+ is told
// where the folder may be: its place under the Downloads Home lists (the
// handle's own `resolve`), and the folder its PDF-Linker launcher records.
// The desktop opens a document there only where it is this very File.
async function wordDocPlaces(r) {
  const where = { downloads: null, folders: [], folder: r.handle.name };
  try {
    const dl = await downloadsDir();
    const parts = dl ? await dl.resolve(r.handle) : null;
    if (parts && parts.length) where.downloads = parts;
  } catch { /* not under Downloads, or Downloads not readable */ }
  try {
    const lib = await import("./viewer/run-request.js");
    const launcher = await lib.folderLauncher(r.handle);
    const p = launcher && launcher.token ? lib.folderPathOfToken(launcher.token) : "";
    if (p) where.folders.push(p);
  } catch { /* no launcher */ }
  return where;
}
async function openWordDocs(r, names) {
  if (!(await permitted(r.handle, "read", true))) return;
  const failed = [];
  const where = await wordDocPlaces(r);
  for (const name of names) {
    try {
      const file = await (await r.handle.getFileHandle(name)).getFile();
      await window.pdfplusNative.openDocument(file, where);
    } catch (e) {
      failed.push(`${name} (${String((e && e.message) || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, "")})`);
    }
  }
  if (failed.length) shellToast(`Could not open ${failed.join("; ")}`, 7000);
}

// ---- Home: the log to share --------------------------------------------------
//
// The owner (2026-11-05): "a tool into the homescreen of PDF+ that lets me
// open copy of pdf_linker.log that has all real names removed that is free to
// share for diagnostic purposes". PDF-Linker writes that copy itself, as the
// run goes (its `_SHARE_LOG_FILE`): it knows where in each message it set a
// value, keeps its own wording and takes the values out, so no key is read
// here and nothing is redacted on this side. The button stands on a row whose
// folder holds the file; the copy opens over Home as plain text (never in the
// text reader, which would read it through a key), to copy or save.
function shareLogButton(r) {
  const b = document.createElement("button");
  b.className = "ci-share-log";
  iconise(b, "file-text", "Log to share");
  b.title = `Log to share: open ${caseLib.SHARE_LOG_FILE} for ${r.name}: PDF-Linker's log with every name, file, folder, number and address it was handed taken out, so it can be sent for diagnosis. The real log, pdf_linker.log, stays in the folder.`;
  b.addEventListener("click", (e) => { e.stopPropagation(); showShareLog(r); });
  return b;
}
async function showShareLog(r) {
  let text;
  try {
    if (!(await permitted(r.handle, "read", true))) return;
    const fh = await r.handle.getFileHandle(caseLib.SHARE_LOG_FILE);
    text = await (await fh.getFile()).text();
  } catch (e) {
    shellToast(`${caseLib.SHARE_LOG_FILE} could not be read in ${r.name}: ${(e && e.message) || e}`, 6000);
    return;
  }
  const dlg = document.createElement("dialog");
  dlg.className = "share-log-dialog";
  dlg.innerHTML = `<div class="sl-head"><span class="sl-title"></span><span class="sl-actions"><button class="sl-copy">Copy</button><button class="sl-save">Save…</button><button class="sl-close" aria-label="Close">Close</button></span></div><p class="sl-note"></p><pre class="sl-text"></pre>`;
  dlg.querySelector(".sl-title").textContent = caseLib.SHARE_LOG_FILE;
  dlg.querySelector(".sl-note").textContent = "Every name, file, folder, number and address PDF-Linker was handed is shown as […]. The wording is PDF-Linker's own; lines it cannot place are redacted whole.";
  dlg.querySelector(".sl-text").textContent = text;
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.querySelector(".sl-close").addEventListener("click", close);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dlg.querySelector(".sl-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); shellToast("The log to share is on the clipboard.", 2500); }
    catch (e) { shellToast(`Could not copy: ${(e && e.message) || e}`, 5000); }
  });
  dlg.querySelector(".sl-save").addEventListener("click", async () => {
    const blob = new Blob([text], { type: "text/plain" });
    try {
      if (window.showSaveFilePicker) {
        const h = await window.showSaveFilePicker({ suggestedName: caseLib.SHARE_LOG_FILE, types: [{ description: "Text", accept: { "text/plain": [".txt"] } }] });
        const w = await h.createWritable();
        await w.write(blob);
        await w.close();
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = caseLib.SHARE_LOG_FILE;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
    } catch (e) {
      if (!e || e.name !== "AbortError") shellToast(`Could not save: ${(e && e.message) || e}`, 5000);
    }
  });
  document.body.appendChild(dlg);
  dlg.showModal();
  const pre = dlg.querySelector(".sl-text");
  pre.scrollTop = pre.scrollHeight; // the newest lines, where a run going is
}

// ---- Home: PDF-Linker's line --------------------------------------------------
//
// The owner (2026-11-04): "indicate the priority order of cases running or to
// be run with PDF Linker. The higher priority indicates that i need it done
// sooner, and it should cut the line for access to cores and whatever other
// processing it needs that is in short supply." Each row can be put in the
// line (Prioritize), moved up or down in it, or taken out; the line is listed
// first, in its order. Each folder's place is written into its own
// PRIORITY_FILE (case-folders.js, "PDF-Linker's line"), which the run reads
// as it goes (PDF-Linker's `_start_run_priority`), so a reorder reaches a run
// already going within its next look (15 s). A case leaves the line when a
// run of it finishes.
// THE LINE IS KEPT HERE, FOR A DAY (the owner, 2026-11-18: "Let's reserve the
// prioritize button for when that run is already going. Once selected have it
// remember that priority for 24 hours so I don't have to keep pressing it (but
// I can update it manually later)"). PDF-Linker spends a place when a run of
// the folder finishes: it removes the file, and reads one older than the
// folder's newest DONE stamp as none (`_run_priority_read`). So the line is
// Home's own, in the folders database (`places` → "priorityLine": the folders
// in order, each with the time it was put in line), and each look writes every
// folder's file to say its place where it does not (`syncLine`), stamped now,
// so a re-run within the day is in line again from its start. A place lasts
// PRIORITY_KEEP_MS from when it was given; then it is dropped and its file
// removed. ▲ ▼ ✕ change it at any time; Prioritize is offered only on a run
// going, where it does something now. A file a Home before this wrote (or
// another window) is taken into the line as it stands.
const PRIORITY_KEEP_MS = 24 * 3600000;
let prioLine = null;  // [{ name, handle, at }], first first
let prioTotal = 0;    // places in line, as last looked at
let lineShown = [];   // the rows in line, first first, as last looked at
let rowsShown = [];   // every row listed, as last looked at
let lineBusy = false;
async function prioAll() {
  if (!prioLine) {
    try { prioLine = ((await foldersTx("places", "readonly", (st) => st.get("priorityLine"))) || []).filter((e) => e && e.handle && e.handle.kind === "directory"); }
    catch { prioLine = []; }
  }
  return prioLine;
}
async function prioSave() {
  try { await foldersTx("places", "readwrite", (st) => st.put(prioLine, "priorityLine")); } catch { /* kept for this session */ }
}
async function prioIndex(list, handle, name) {
  for (const [i, e] of list.entries()) {
    if (name && e.name !== name) continue;
    try { if (await e.handle.isSameEntry(handle)) return i; } catch { /* gone */ }
  }
  return -1;
}
async function dropPlaceFile(handle) {
  try { await handle.removeEntry(caseLib.PRIORITY_FILE); } catch { /* none, or not ours to remove */ }
}
/** The line this look: expired places dropped, files a run spent written again, each row's rank set. */
async function syncLine(rows, now) {
  const list = await prioAll();
  let changed = false;
  for (let i = list.length - 1; i >= 0; i--) {
    if (now - list[i].at <= PRIORITY_KEEP_MS) continue;
    if (await permitted(list[i].handle, "readwrite", false)) await dropPlaceFile(list[i].handle);
    list.splice(i, 1);
    changed = true;
  }
  // Places on disk Home does not hold yet, in their own order.
  const adopt = [];
  for (const r of rows) {
    if (!r.listing || r.locked || caseLib.liveRank(r.listing) <= 0) continue;
    if ((await prioIndex(list, r.handle, r.name)) >= 0) continue;
    const set = r.listing.priority ? r.listing.priority.set : now;
    if (now - set > PRIORITY_KEEP_MS) continue;
    adopt.push({ name: r.name, handle: r.handle, at: set, rank: caseLib.liveRank(r.listing) });
  }
  for (const a of adopt.sort((x, y) => x.rank - y.rank)) { list.push({ name: a.name, handle: a.handle, at: a.at }); changed = true; }
  for (const r of rows) {
    const i = r.locked ? -1 : await prioIndex(list, r.handle, r.name);
    r.rank = i >= 0 ? i + 1 : 0;
  }
  // Each folder's file says its place: written where it does not (a run
  // spent it, or the line moved). A look asks nothing: only where Home may
  // already write.
  if (!lineBusy) {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (!(await permitted(e.handle, "readwrite", false))) continue;
      let row = null;
      for (const r of rows) { if (r.name === e.name) { try { if (await r.handle.isSameEntry(e.handle)) { row = r; break; } } catch { /* gone */ } } }
      let listing = row && row.listing;
      if (!listing) {
        try { listing = await readListing(e.handle); }
        catch (x) { if (x && x.name === "NotFoundError") { list.splice(i, 1); changed = true; } continue; }
      }
      if (caseLib.liveRank(listing) === i + 1) continue;
      try {
        const w = await (await e.handle.getFileHandle(caseLib.PRIORITY_FILE, { create: true })).createWritable();
        await w.write(caseLib.priorityText(i + 1, now));
        await w.close();
        downloadsSeen.delete(e.name);
      } catch { /* written on a later look */ }
    }
    // A removal above moves the places behind it up: the next look writes them.
  }
  prioTotal = list.length;
  if (changed) await prioSave();
  return list;
}
function lineControls(r) {
  const box = document.createElement("span");
  const place = r.rank || 0;
  const total = prioTotal;
  const btn = (cls, text, label, op, disabled = false) => {
    const x = document.createElement("button");
    x.className = cls;
    x.textContent = text;
    x.title = label;
    x.setAttribute("aria-label", label);
    x.disabled = disabled;
    x.addEventListener("click", (e) => { e.stopPropagation(); changeLineFor(r, op); });
    return x;
  };
  if (!place) {
    box.className = "ci-line";
    // Only on a run going: it is the run that the place serves now.
    if (!(r.status && /^(running|starting|stalled)$/.test(r.status.state))) return box;
    const behind = total ? `, behind the ${total} case${total === 1 ? "" : "s"} already in it` : "";
    box.appendChild(iconise(btn("ci-line-add", "", `Prioritize: put ${r.name} in PDF-Linker's line${behind}: while it runs, its OCR takes the cores ahead of every run behind it, and those runs drop to below-normal CPU priority. It keeps its place for 24 hours, through any re-run, unless you move it or take it out.`, "add", total >= caseLib.RANK_MAX), "chevrons-up", "Prioritize"));
    return box;
  }
  box.className = "ci-line in-line";
  const tag = document.createElement("span");
  tag.className = "ci-place";
  tag.textContent = caseLib.ordinal(place);
  tag.title = caseLib.lineTitle(place, r.name);
  box.appendChild(tag);
  box.appendChild(btn("ci-line-btn", "▲", `Move ${r.name} up in PDF-Linker's line`, "up", place === 1));
  box.appendChild(btn("ci-line-btn", "▼", `Move ${r.name} down in PDF-Linker's line`, "down", place === total));
  box.appendChild(btn("ci-line-btn", "✕", `Take ${r.name} out of PDF-Linker's line`, "remove"));
  return box;
}
async function changeLineFor(r, op) {
  if (lineBusy) return;
  // Asked first, while the click still counts as one (PDF+ grants it).
  if (!(await permitted(r.handle, "readwrite", true))) { shellToast(`The line was not changed: PDF+ may not write into ${r.name}.`, 6000); return; }
  lineBusy = true;
  try {
    const list = await prioAll();
    const i = await prioIndex(list, r.handle, r.name);
    if (op === "add") { if (i < 0 && list.length < caseLib.RANK_MAX) list.push({ name: r.name, handle: r.handle, at: Date.now() }); }
    else if (i < 0) return;
    else if (op === "remove") { list.splice(i, 1); await dropPlaceFile(r.handle); downloadsSeen.delete(r.name); }
    else if (op === "up" && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
    else if (op === "down" && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
    await prioSave();
    caseShown = ""; hearingsShown = "";
  } finally {
    lineBusy = false;
    renderCaseFolders();
  }
}

// ---- Home: take over a run that stopped part-way -----------------------------
//
// The owner (2026-11-04): "an easy way to do a takeover run in pdf linker when
// the previous run is hung, as evidenced by the stopped part way check in
// pdf+'s home screen". PDF-Linker's own launchers never take over (a second
// double-click on a folder in flight is more often a misclick than a
// decision, and it costs the run its file and its pre-scan), so a stuck run
// was ended only by the command line pdf_linker.log names. Here the button
// stands only on a row Home already reads as stopped part-way (folderStatus's
// "stalled": nothing written for RUN_STALE_MS),
// and asks a second click before it acts. It goes the way the reader's Re-run
// goes (run-request.js; textdoc.js, "THE RE-RUN BUTTON"): the folder's
// launcher's `pdf-linker:` link, then the request file, saying "takeover" in
// place of "go". PDF-Linker (`_serve_reader_request`) ends the run still
// holding the folder, unless the run has written its ETA marker or log in the
// last ten minutes, and starts the folder's Re-run PDF-Linker. The row then
// says "Taken over" until the new run's ETA is there (withRunStart).
const TAKEOVER_ARM_MS = 6000;     // the second click must come this soon
const TAKEOVER_PICKUP_MS = 90000; // PDF-Linker has this long to take the request
let takingOver = false;
let openingAppLink = false;       // the beforeunload guard stands aside for the link
function takeOverButton(r) {
  const t = document.createElement("button");
  t.className = "ci-takeover";
  t.textContent = "Take over";
  t.title = `End the PDF-Linker run that seems stuck on ${r.name} and start it again from the folder's Re-run PDF-Linker. What it finished stays done; the file it was on is redone.`;
  t.addEventListener("click", (e) => { e.stopPropagation(); takeOverRun(r, t); });
  return t;
}
function disarm(btn) {
  clearTimeout(btn._armT);
  delete btn.dataset.armed;
  btn.classList.remove("armed");
  btn.textContent = "Take over";
}
/** Open an outside program's link (pdf-linker:) without leaving Home. */
function openAppLink(url) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  a.hidden = true;
  document.body.appendChild(a);
  openingAppLink = true;
  try { a.click(); } finally {
    a.remove();
    setTimeout(() => { openingAppLink = false; }, 1000);
  }
}
async function takeOverRun(r, btn) {
  if (takingOver) return;
  const dir = r.handle;
  if (!btn.dataset.armed) {
    // The leave to write into the folder is asked on the first click, so the
    // second still counts as a click: Chrome opens an outside program only on one.
    if (!(await permitted(dir, "readwrite", true))) { shellToast(`Not taken over: PDF+ may not write into ${r.name}.`, 6000); return; }
    btn.dataset.armed = "1";
    btn.classList.add("armed");
    btn.textContent = "Click again to end it";
    btn._armT = setTimeout(() => disarm(btn), TAKEOVER_ARM_MS);
    return;
  }
  disarm(btn);
  takingOver = true;
  try {
    const lib = await import("./viewer/run-request.js");
    const TD = await import("./viewer/textdoc.js");
    // Looked at afresh: a run that has written since the last look is alive.
    let st = null;
    try { st = caseLib.folderStatus(await readListing(dir), Date.now()); } catch { st = null; }
    if (!st || st.state !== "stalled") {
      shellToast(`${r.name} no longer looks stopped part-way, so nothing was ended.`, 6000);
      renderCaseFolders();
      return;
    }
    const launcher = await lib.folderLauncher(dir);
    if (!launcher) { shellToast(`${r.name} has no Re-run PDF-Linker launcher, so PDF+ cannot reach PDF-Linker for it. pdf_linker.log in the folder names the command line that takes the run over.`, 12000); return; }
    if (!launcher.token) {
      shellToast(`${launcher.name} in ${r.name} was written by a PDF-Linker from before the Re-run button, so it does not say where the folder is. pdf_linker.log in the folder names the command line that takes the run over.`, 12000);
      return;
    }
    const nonce = crypto.randomUUID();
    openAppLink(TD.rerunUrl(launcher.token, dir.name, nonce));
    try { await lib.writeRunRequest(dir, nonce, "takeover"); }
    catch (e) { shellToast(`Not taken over: PDF+ could not write ${TD.RUN_REQUEST_FILE} into ${r.name} (${e.message || e}).`, 9000); return; }
    shellToast(`Asking PDF-Linker to take over ${r.name} — if the browser asks whether to open PDF-Linker, say Open.`, TAKEOVER_PICKUP_MS);
    const taken = await lib.awaitPickup(dir, TAKEOVER_PICKUP_MS);
    if (!taken) {
      shellToast(`PDF-Linker did not answer, so nothing was ended. If this computer has not been set up for the Re-run button, double-click Register Reader Button.bat in the PDF-Linker folder once; pdf_linker.log in ${r.name} names the command line that takes the run over by hand.`, 15000);
      return;
    }
    for (let i = runsStarted.length - 1; i >= 0; i--) {
      try { if (runsStarted[i].name === dir.name && (await runsStarted[i].handle.isSameEntry(dir))) runsStarted.splice(i, 1); } catch { /* gone */ }
    }
    runsStarted.push({ handle: dir, name: dir.name, at: Date.now(), how: "takeover" });
    shellToast(`PDF-Linker is taking over ${r.name}: it ends the stuck run and starts Re-run PDF-Linker. pdf_linker.log says what it did.`, 9000);
    renderCaseFolders();
  } finally {
    takingOver = false;
  }
}
function scheduleCaseRecheck() {
  clearTimeout(caseTimer);
  caseTimer = 0;
  if (dropzone.hidden || document.visibilityState !== "visible") return;
  caseTimer = setTimeout(renderCaseFolders, runsStarted.length ? RUN_START_RECHECK_MS : CASE_RECHECK_MS);
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !dropzone.hidden) renderCaseFolders(); });
window.addEventListener("focus", () => { if (!dropzone.hidden) renderCaseFolders(); });

document.getElementById("case-downloads")?.addEventListener("click", async () => {
  const dl = await downloadsDir();
  // Linked but not readable this session: the leave is asked again. Refused
  // (or the folder gone), the dialog follows, to link it afresh.
  if (dl && !(await permitted(dl, "read", false)) && (await permitted(dl, "read", true))) { renderCaseFolders(); return; }
  let h;
  try { h = await showPicker("showDirectoryPicker", { id: "downloads", startIn: dl || "downloads", mode: "read" }); }
  catch (e) { if (e && e.name !== "AbortError") shellToast(String(e.message || e), 5000); return; }
  try { await foldersTx("places", "readwrite", (s) => s.put(h, "downloads")); }
  catch { shellToast("The Downloads folder could not be kept: this browser is not storing anything for the app.", 6000); return; }
  downloadsSeen.clear();
  renderCaseFolders();
});
document.getElementById("case-clear")?.addEventListener("click", async () => {
  // A folder in PDF-Linker's line stays listed: it could not be moved or
  // taken out of the line from here once it was forgotten.
  if (!caseLib) caseLib = await import("./viewer/case-folders.js");
  const forget = [];
  const line = await prioAll();
  for (const r of await foldersAll()) {
    if ((await prioIndex(line, r.handle, r.name)) < 0) forget.push(r.key);
  }
  try { await foldersTx("folders", "readwrite", (s) => { for (const k of forget) s.delete(k); }); } catch { /* ok */ }
  renderCaseFolders();
});
// Every window of the app hears what a reader in any of them says of its
// folder: a case opened from Home reads in a window of its own, and Home,
// in the hub's window, says the re-run started and the folder opened.
let shellChannel = null;
try { shellChannel = new BroadcastChannel("pdfplus-shell"); } catch { shellChannel = null; }
function relay(msg) { try { shellChannel && shellChannel.postMessage(msg); } catch { /* not cloneable here: this window's own Home has it */ } }
shellChannel?.addEventListener("message", async (e) => {
  const d = e.data || {};
  if (d.type === "run" && d.dir && d.dir.kind === "directory") {
    for (let i = runsStarted.length - 1; i >= 0; i--) {
      try { if (runsStarted[i].name === d.dir.name && (await runsStarted[i].handle.isSameEntry(d.dir))) runsStarted.splice(i, 1); } catch { /* gone */ }
    }
    runsStarted.push({ handle: d.dir, name: d.dir.name, at: d.at || Date.now(), how: d.how || "rerun" });
  }
  // A reader wrote a case's page notes: read again at the next look, which is now.
  if (d.type === "pagenotes") { if (d.folder) pageNotesSeen.delete(d.folder); else pageNotesSeen.clear(); }
  if ((d.type === "run" || d.type === "folder" || d.type === "pagenotes") && !dropzone.hidden) renderCaseFolders();
});

// A reader's Re-run PDF-Linker has started the run (text-reader.js,
// rerunLinker): said on Home at once, ahead of the ETA marker PDF-Linker
// writes once it is under way.
window.addEventListener("message", async (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "textreader:run") return;
  if (!tabs.some((t) => t.text && t.iframe.contentWindow === e.source)) return;
  const dir = e.data.dir;
  if (!dir || dir.kind !== "directory") return;
  for (let i = runsStarted.length - 1; i >= 0; i--) {
    try { if (runsStarted[i].name === dir.name && (await runsStarted[i].handle.isSameEntry(dir))) runsStarted.splice(i, 1); } catch { /* gone */ }
  }
  const at = Date.now();
  runsStarted.push({ handle: dir, name: dir.name, at, how: "rerun" });
  relay({ type: "run", dir, at, how: "rerun" });
  if (!dropzone.hidden) renderCaseFolders();
});
// A reader tab says which case folder it attached, however it came to it.
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "textreader:folder") return;
  if (!tabs.some((t) => t.text && t.iframe.contentWindow === e.source)) return;
  rememberFolder(e.data.dir).then(() => relay({ type: "folder" }));
});

// Light or dark: Home's own ☀/🌙 (the owner, 2026-11-20: "How do I switch
// between light and dark mode?" ... "yes, add it to home"), the same choice as
// the viewer's toggle (localStorage "pdfViewerTheme"), so either one switches
// Home, every tab and every window (same-origin storage events).
const homeThemeBtn = document.getElementById("home-theme");
function applyHomeTheme(theme) {
  const light = theme === "light";
  document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
  if (homeThemeBtn) {
    homeThemeBtn.innerHTML = icon(light ? "moon" : "sun", { size: 17 });
    homeThemeBtn.title = light ? "Switch to dark mode" : "Switch to light mode";
  }
}
let homeTheme = "dark";
try { if (localStorage.getItem("pdfViewerTheme") === "light") homeTheme = "light"; } catch { /* ok */ }
applyHomeTheme(homeTheme);
homeThemeBtn?.addEventListener("click", () => {
  homeTheme = homeTheme === "light" ? "dark" : "light";
  applyHomeTheme(homeTheme);
  try { localStorage.setItem("pdfViewerTheme", homeTheme); } catch { /* ok */ }
  // A tab's page hears a storage event only from another document: Home is
  // one, so every viewer and reader tab hears this one.
});
window.addEventListener("storage", (e) => {
  if (e.key !== "pdfViewerTheme") return;
  homeTheme = e.newValue === "light" ? "light" : "dark";
  applyHomeTheme(homeTheme);
});

// Unsaved work: a tab says so with a dot, and closing the window asks first.
setInterval(() => {
  for (const t of tabs) t.btn.classList.toggle("dirty", tabHasUnsaved(t));
}, 1500);
window.addEventListener("beforeunload", (e) => {
  if (openingAppLink) return; // a pdf-linker: link, which leaves Home where it is (takeOverRun)
  const open = tabs.filter(tabHasUnsaved);
  if (!open.length) return;
  // PDF+'s own box says which documents (Chrome's says only its own words).
  try { window.pdfplusNative?.closingWith?.(open.flatMap(tabUnsavedList)); } catch { /* the box asks without them */ }
  e.preventDefault();
  e.returnValue = "";
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "o" || e.key === "O")) { e.preventDefault(); pickFiles(); }
});
document.addEventListener("keydown", newWindowKey);

hydrateIcons();
updateChrome();

// Service worker: installability, offline, and auto-update when online.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW registration failed:", e));
  });
}
