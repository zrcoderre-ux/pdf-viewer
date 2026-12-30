// PDF+ — the Lexis pane: a Lexis case beside the document.
//
// The owner (2026-12-30): "add a browser window … so that I could pull up a
// case on lexis in a side by side view". A Lexis+ link opened from a document
// window opens in a pane on that window's right. This file is the main
// process's half: the page itself, a WebContentsView laid over the place the
// window's shell keeps for it (lexis-shell.js draws the toolbar and the
// divider, and says where that place is). Why it is built this way, and what
// has not been seen on the real site, is in Design Notes/Lexis pane.md.
//
// WHAT IS LET THROUGH. The rest of PDF+ stays off the network. The pane is a
// session of its own (`persist:lexis`: its own cookies, kept between runs),
// with no preload script and no Node, so the page in it has no way to the
// app's pages, bridge or files. The page shown is only ever lexis.com's or
// lexisnexis.com's over https; a link elsewhere is asked about and goes to
// the browser, as from anywhere in PDF+. What such a page loads for itself
// (scripts, fonts, frames) comes from wherever Lexis keeps it.

"use strict";

const path = require("node:path");

const PARTITION = "persist:lexis";
const HOME = "https://plus.lexis.com/";
const LEXIS_HOST = /(^|\.)(lexis|lexisnexis)\.com$/i;
/** What Lexis may save to Downloads: documents, never a program. */
const SAVEABLE = /\.(pdf|docx?|rtf|txt|xlsx?|csv|zip)$/i;
/** Links opened together (Open all, Shift+Space over several) each take a tab
 *  of the pane, up to this many; more go to the browser. */
const TOGETHER_MS = 200, TOGETHER_MOST = 8;

/** The steps Ctrl +, Ctrl −, Ctrl and the wheel, and the bar's buttons take. */
const ZOOMS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

// A PAGE THAT CUTS ITSELF OFF. The owner (2026-12-30), of the real site: "it
// doesn't let me … move a lateral or horizontal" scroll bar, and making the
// pane wider "revealed the right side vertical scroll": Lexis was wider than
// the pane and hid what did not fit, its own vertical bar with it, with no
// sideways bar. Run in the page: a box as good as the whole page that hides
// what runs past its side is let scroll sideways (`auto`); one taller than
// the pane, whose bar would be far below, lets it out instead (`visible`),
// for the page to scroll. Inside first, so the page is asked last. Undone
// when the width changes, or when what was hidden fits.
const LET_SCROLL = `(() => {
  const MARK = "data-pdfplus-scroll", root = document.documentElement, body = document.body;
  if (!body) return 0;
  const W = innerWidth, H = innerHeight;
  const undo = (e) => { e.style.removeProperty("overflow-x"); if (e.getAttribute(MARK) === "visible") e.style.removeProperty("overflow-y"); e.removeAttribute(MARK); };
  const marked = [...document.querySelectorAll("[" + MARK + "]")];
  if (window.__pdfplusWidth !== W) marked.forEach(undo);
  else for (const e of marked) if (e.getAttribute(MARK) === "auto" && e.scrollWidth <= e.clientWidth + 1) undo(e);
  window.__pdfplusWidth = W;
  let n = 0;
  const hides = (v) => v === "hidden" || v === "clip";
  const look = (e, depth) => {
    const cs = getComputedStyle(e);
    // The body's overflow is the window's own where the root sets none.
    const page = e === root || (e === body && getComputedStyle(root).overflowX === "visible");
    const big = page || e === body || cs.display === "contents" || (e.clientWidth >= W * 0.6 && e.clientHeight >= H * 0.5);
    if (!big) return;
    if (depth < 14) for (const c of e.children) look(c, depth + 1);
    if (e.hasAttribute(MARK) || !hides(cs.overflowX)) return;
    if ((page ? root : e).scrollWidth <= (page ? root : e).clientWidth + 8) return;
    const out = !page && e.clientHeight > H * 1.2 && (hides(cs.overflowY) || e.scrollHeight <= e.clientHeight + 1); // (a y left unset reads "auto" beside a hidden x)
    e.style.setProperty("overflow-x", out ? "visible" : "auto", "important");
    if (out) e.style.setProperty("overflow-y", "visible", "important");
    e.setAttribute(MARK, out ? "visible" : "auto");
    n++;
  };
  look(root, 0);
  return n;
})()`;

function isLexisUrl(raw) {
  try {
    const u = new URL(String(raw));
    return u.protocol === "https:" && !u.port && LEXIS_HOST.test(u.hostname);
  } catch { return false; }
}

/**
 *   electron      the module
 *   fromTop       (event) → whether an ipc event is from a window's own page
 *   openInBrowser (url) → a link to the default browser, no question
 *   openElsewhere (url, win) → a link that is not Lexis's, asked about
 *   freeName      (dir, name) → a path not taken
 *   setting       { get(), set(on), zoom(), setZoom(z) }: whether Lexis links open
 *                 in the pane, and its zoom, both kept
 */
function createLexisPane({ electron, fromTop, openInBrowser, openElsewhere, freeName, setting }) {
  const { app, BrowserWindow, Menu, WebContentsView, clipboard, ipcMain, session } = electron;
  const panes = new Map();   // window id → { win, tabs, at, view (the front tab's), note, popups, bounds, visible }
  const ready = new Map();   // window id → whether its shell can show the pane now
  let ses = null;

  function lexisSession() {
    if (ses) return ses;
    ses = session.fromPartition(PARTITION);
    ses.webRequest.onBeforeRequest((d, cb) => {
      const top = d.resourceType === "mainFrame";
      const ok = top ? isLexisUrl(d.url) || d.url.startsWith("blob:") : /^(https|wss|data|blob):/i.test(d.url);
      cb({ cancel: !ok });
    });
    // Copy buttons on the page, and nothing else: no location, camera,
    // notifications, files.
    const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
    ses.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
    ses.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
    ses.on("will-download", (e, item, contents) => {
      const pane = paneOf(contents);
      const name = path.basename(item.getFilename() || "Lexis document");
      if (!SAVEABLE.test(name)) {
        e.preventDefault();
        say(pane, `Not saved: ${name} is not a document.`);
        return;
      }
      const to = freeName(app.getPath("downloads"), name);
      item.setSavePath(to);
      say(pane, `Saving ${path.basename(to)}…`);
      item.once("done", (_e, state) => say(pane, state === "completed" ? `Saved to Downloads: ${path.basename(to)}` : `Could not save ${path.basename(to)}.`));
    });
    return ses;
  }

  /** Whether a page is the pane's (or a window Lexis opened from it). */
  function owns(contents) { return !!ses && contents.session === ses; }

  function paneOf(contents) {
    for (const p of panes.values()) if (contents && (tabOf(p, contents) || p.popups.has(contents))) return p;
    return [...panes.values()][0] || null;
  }
  function tabOf(pane, contents) { return pane.tabs.find((t) => t.view.webContents === contents) || null; }
  function say(pane, note) { if (pane) { pane.note = note; tell(pane); } }

  /** The shell told how the pane stands. */
  function tell(pane, more = {}) {
    if (pane.win.isDestroyed() || !pane.at || pane.view.webContents.isDestroyed()) return;
    const wc = pane.view.webContents;
    pane.win.webContents.send("pdfplus:lexis-state", {
      open: true, title: wc.getTitle(), url: wc.getURL(), loading: wc.isLoadingMainFrame(),
      back: wc.navigationHistory.canGoBack(), forward: wc.navigationHistory.canGoForward(),
      error: pane.at.error, note: pane.note, zoom: Math.round(zoomNow() * 100),
      tabs: pane.tabs.map((t) => ({ id: t.id, front: t === pane.at, title: t.view.webContents.getTitle() || t.asked, loading: t.view.webContents.isLoadingMainFrame() })),
      ...more,
    });
  }

  // ---- the rules every page in the session keeps ------------------------------

  function guard(contents, pane) {
    const leave = (e, url) => {
      if (isLexisUrl(url) || /^(about:blank|blob:)/.test(url)) return;
      e.preventDefault();
      if (/^https?:/i.test(url)) openElsewhere(url, pane.win);
    };
    contents.on("will-navigate", (e) => leave(e, e.url));
    contents.on("will-redirect", (e) => { if (e.isMainFrame) leave(e, e.url); });
    contents.setWindowOpenHandler((d) => {
      // A link Lexis opens in a tab of its own takes a tab of the pane, behind
      // the one in front where it was middle-clicked or Ctrl+clicked. A window it fills itself (its print and delivery windows:
      // a blank one, or one a form is posted to) is let open, in the same
      // session, under the same rules.
      if (d.postBody ? isLexisUrl(d.url) : !d.url || d.url === "about:blank") {
        return { action: "allow", overrideBrowserWindowOptions: {
          parent: pane.win, width: 900, height: 700, autoHideMenuBar: true, title: "Lexis",
          webPreferences: { session: lexisSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false },
        } };
      }
      if (isLexisUrl(d.url)) addTab(pane, d.url, d.disposition !== "background-tab");
      else if (/^https?:/i.test(d.url)) openElsewhere(d.url, pane.win);
      return { action: "deny" };
    });
    contents.on("did-create-window", (w) => {
      pane.popups.add(w.webContents);
      w.on("closed", () => { for (const c of pane.popups) if (c.isDestroyed()) pane.popups.delete(c); });
      guard(w.webContents, pane);
    });
    contents.on("will-attach-webview", (e) => e.preventDefault());
    contents.on("context-menu", (_e, p) => {
      const items = [];
      if (p.isEditable) items.push({ role: "cut", enabled: p.editFlags.canCut });
      if (p.isEditable || p.selectionText) items.push({ role: "copy", enabled: p.editFlags.canCopy });
      if (p.isEditable) items.push({ role: "paste", enabled: p.editFlags.canPaste });
      if (/^https?:/i.test(p.linkURL)) {
        if (items.length) items.push({ type: "separator" });
        if (isLexisUrl(p.linkURL)) items.push({ label: "Open link in new tab", click: () => addTab(pane, p.linkURL, false) });
        items.push({ label: "Open link in browser", click: () => (isLexisUrl(p.linkURL) ? openInBrowser(p.linkURL) : openElsewhere(p.linkURL, pane.win)) });
        items.push({ label: "Copy link", click: () => { clipboard.writeText(p.linkURL); } });
      }
      if (items.length) Menu.buildFromTemplate(items).popup({ window: pane.win });
    });
    // There is no menu, so the browser's own keys are said here.
    contents.on("before-input-event", (e, input) => {
      if (input.type !== "keyDown") return;
      const ctrl = (input.control || input.meta) && !input.alt;
      const key = input.key;
      const h = contents.navigationHistory;
      let did = true;
      if (key === "F12") contents.toggleDevTools();
      else if (contents !== pane.view.webContents) did = false;
      else if (ctrl && key === "Tab") step(pane, input.shift ? -1 : 1);
      else if (ctrl && /^w$/i.test(key)) closeTab(pane, pane.at);
      else if (ctrl && /^t$/i.test(key)) addTab(pane, HOME, true);
      else if (ctrl && /^f$/i.test(key)) { pane.win.webContents.focus(); tell(pane, { find: true }); }
      else if (ctrl && (key === "=" || key === "+")) zoom(pane, 1);
      else if (ctrl && (key === "-" || key === "_")) zoom(pane, -1);
      else if (ctrl && key === "0") zoom(pane, 0);
      else if (key === "F5" || (ctrl && /^r$/i.test(key))) contents.reload();
      else if (input.alt && key === "ArrowLeft") { if (h.canGoBack()) h.goBack(); }
      else if (input.alt && key === "ArrowRight") { if (h.canGoForward()) h.goForward(); }
      else did = false;
      if (did) e.preventDefault();
    });
  }

  /** One step larger (1) or smaller (-1), or 100% (0); every pane takes it. */
  function zoomNow() {
    const z = Number(setting.zoom());
    return z >= ZOOMS[0] && z <= ZOOMS[ZOOMS.length - 1] ? z : 1;
  }
  function zoom(pane, by) {
    const now = zoomNow();
    const next = by > 0 ? ZOOMS.find((z) => z > now + 0.001) : by < 0 ? [...ZOOMS].reverse().find((z) => z < now - 0.001) : 1;
    if (next) setting.setZoom(next);
    for (const p of panes.values()) for (const t of p.tabs) fit(p, t);
  }
  // Chromium keeps a zoom for each host, and Lexis signs in on one and shows
  // cases on another: the pane's is put back on every page.
  function fit(pane, tab) {
    const wc = tab.view.webContents;
    if (wc.isDestroyed()) return;
    wc.setZoomFactor(zoomNow());
    tell(pane);
    letScroll(pane);
  }
  function letScroll(pane) {
    clearTimeout(pane.looking);
    pane.looking = setTimeout(() => {
      const wc = pane.view && pane.view.webContents;
      if (wc && !wc.isDestroyed() && isLexisUrl(wc.getURL())) wc.executeJavaScript(LET_SCROLL).catch(() => {});
    }, 250);
  }

  // ---- the pane ----------------------------------------------------------------

  /** The pane of a window, made where there is none; no tab in it yet. */
  function paneFor(win) {
    let pane = panes.get(win.id);
    if (pane) return pane;
    pane = { win, tabs: [], at: null, note: "", popups: new Set(), bounds: null, visible: false, next: 1, get view() { return this.at && this.at.view; } };
    panes.set(win.id, pane);
    // Lexis fills a page in after it has loaded, with no event for it.
    pane.watch = setInterval(() => { if (pane.visible) letScroll(pane); }, 2000);
    return pane;
  }

  /** A Lexis page in a tab of its own; `front`: shown now, else behind. */
  function addTab(pane, url, front) {
    const view = new WebContentsView({ webPreferences: {
      session: lexisSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false,
    } });
    const tab = { id: pane.next++, view, asked: url, error: "" };
    const wc = view.webContents;
    guard(wc, pane);
    view.setVisible(false);              // until the shell says where it goes
    if (pane.bounds) view.setBounds(pane.bounds);
    pane.win.contentView.addChildView(view);
    pane.tabs.push(tab);
    for (const ev of ["did-start-loading", "did-stop-loading", "did-navigate", "did-navigate-in-page", "page-title-updated"]) wc.on(ev, () => tell(pane));
    wc.on("did-navigate", () => fit(pane, tab));
    for (const ev of ["dom-ready", "did-stop-loading", "did-navigate-in-page"]) wc.on(ev, () => letScroll(pane));
    wc.on("zoom-changed", (_e, way) => zoom(pane, way === "in" ? 1 : -1)); // Ctrl and the wheel
    wc.on("did-start-navigation", (d) => { if (d.isMainFrame && !d.isSameDocument) { tab.error = ""; if (tab === pane.at) pane.note = ""; } });
    wc.on("did-fail-load", (_e, code, why, _url, top) => {
      if (!top || code === -3) return;   // -3: stopped, or another page asked for
      tab.error = `Lexis did not load (${why || code}).`;
      tell(pane);
    });
    wc.on("render-process-gone", () => { tab.error = "The Lexis page stopped working. Reload it."; tell(pane); });
    wc.on("found-in-page", (_e, r) => { if (r.finalUpdate && tab === pane.at) tell(pane, { found: { at: r.activeMatchOrdinal, of: r.matches } }); });
    wc.loadURL(url).catch(() => {});     // did-fail-load says why
    if (front || !pane.at) toFront(pane, tab); else tell(pane);
    return tab;
  }

  /** One tab at a time takes the pane; the others keep their page and place. */
  function toFront(pane, tab) {
    if (!tab) return;
    if (tab !== pane.at) {
      const had = pane.view && !pane.view.webContents.isDestroyed() && pane.view.webContents.isFocused();
      pane.at = tab;
      pane.note = "";
      for (const t of pane.tabs) t.view.setVisible(t === tab && pane.visible);
      if (had) tab.view.webContents.focus();
      letScroll(pane);
    }
    tell(pane);
  }
  function step(pane, by) {
    const n = pane.tabs.length;
    toFront(pane, pane.tabs[(pane.tabs.indexOf(pane.at) + by + n) % n]);
  }
  function drop(pane, tab) {
    if (!pane.win.isDestroyed()) pane.win.contentView.removeChildView(tab.view);
    if (!tab.view.webContents.isDestroyed()) tab.view.webContents.close();
  }
  /** The last one closed closes the pane. */
  function closeTab(pane, tab) {
    const i = pane.tabs.indexOf(tab);
    if (i < 0) return;
    if (pane.tabs.length === 1) { close(pane.win); return; }
    if (tab === pane.at) toFront(pane, pane.tabs[i + 1] || pane.tabs[i - 1]);
    pane.tabs.splice(i, 1);
    drop(pane, tab);
    tell(pane);
  }

  /** The links opened, a tab each, the first in front; one already open in a
   *  tab is brought forward rather than opened again. */
  function show(win, urls) {
    const pane = paneFor(win);
    let first = null;
    for (const url of urls) {
      const tab = pane.tabs.find((t) => t.asked === url) || addTab(pane, url, false);
      first = first || tab;
    }
    toFront(pane, first || pane.at);
    tell(pane, { raise: true });         // a pane put away comes back for what was asked for
  }

  function close(win) {
    const pane = panes.get(win.id);
    if (!pane) return;
    panes.delete(win.id);
    clearInterval(pane.watch);
    clearTimeout(pane.looking);
    for (const c of pane.popups) if (!c.isDestroyed()) { const w = BrowserWindow.fromWebContents(c); if (w) w.destroy(); }
    for (const t of pane.tabs) drop(pane, t);
    if (!win.isDestroyed()) {
      win.webContents.send("pdfplus:lexis-state", { open: false });
      win.webContents.focus();
    }
  }

  // ---- a Lexis link --------------------------------------------------------------

  let together = null; // { win, urls } gathered over TOGETHER_MS
  /** A Lexis link from `win`: true where the pane (or, for very many at
   *  once, the browser) has it; false where it is the browser's as before. */
  function take(url, win) {
    if (!isLexisUrl(url) || !setting.get() || !win || win.isDestroyed() || !ready.get(win.id)) return false;
    if (together && together.win === win) { together.urls.add(url); return true; }
    const mine = together = { win, urls: new Set([url]) };
    setTimeout(() => {
      if (together === mine) together = null;
      const urls = [...mine.urls];
      if (urls.length <= TOGETHER_MOST && !win.isDestroyed() && ready.get(win.id)) show(win, urls);
      else for (const u of urls) openInBrowser(u);
    }, TOGETHER_MS);
    return true;
  }

  function registerIpc() {
    const on = (name, fn) => ipcMain.on(name, (event, arg) => {
      if (!fromTop(event)) return;
      const win = BrowserWindow.fromWebContents(event.sender);
      if (win) fn(win, arg, panes.get(win.id));
    });
    on("pdfplus:lexis-ready", (win, yes) => {
      if (!ready.has(win.id)) {
        const id = win.id;
        win.on("closed", () => { ready.delete(id); const p = panes.get(id); if (p) close(p.win); });
        // The shell loaded again: its half of the pane is gone.
        win.webContents.on("did-navigate", () => { ready.set(id, false); close(win); });
      }
      ready.set(win.id, yes === true);
    });
    on("pdfplus:lexis-place", (win, p, pane) => {
      if (!pane || !p) return;
      const z = win.webContents.getZoomFactor() || 1;
      const n = (v) => Math.max(0, Math.round((Number(v) || 0) * z));
      const b = { x: n(p.x), y: n(p.y), width: n(p.width), height: n(p.height) };
      const wider = !pane.bounds || pane.bounds.width !== b.width;
      pane.bounds = b;
      pane.visible = p.visible === true && b.width > 0 && b.height > 0;
      for (const t of pane.tabs) { t.view.setBounds(b); t.view.setVisible(t === pane.at && pane.visible); }
      if (wider) letScroll(pane);
    });
    on("pdfplus:lexis-do", (win, a, pane) => {
      const what = a && String(a.what || "");
      if (what === "open") { show(win, pane ? [] : [HOME]); return; }
      if (!pane) return;
      const tab = pane.tabs.find((t) => t.id === a.tab);
      if (what === "new-tab") { addTab(pane, HOME, true); return; }
      if (what === "tab") { toFront(pane, tab); return; }
      if (what === "close-tab") { closeTab(pane, tab); return; }
      const wc = pane.view.webContents;
      if (what === "back") { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); }
      else if (what === "forward") { if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); }
      else if (what === "reload") { if (wc.getURL()) wc.reload(); else wc.loadURL(HOME).catch(() => {}); }
      else if (what === "browser") { const u = wc.getURL(); openInBrowser(isLexisUrl(u) ? u : HOME); }
      else if (what === "larger") zoom(pane, 1);
      else if (what === "smaller") zoom(pane, -1);
      else if (what === "actual") zoom(pane, 0);
      else if (what === "close") close(win);
      else if (what === "find") {
        const text = String(a.text || "").slice(0, 200);
        if (text) wc.findInPage(text, { forward: a.back !== true, findNext: a.fresh === true });
        else wc.stopFindInPage("clearSelection");
      }
    });
    ipcMain.handle("pdfplus:lexis-setting", (event, on) => {
      if (!fromTop(event)) return null;
      if (typeof on === "boolean") setting.set(on);
      return setting.get();
    });
  }

  return { registerIpc, take, owns, isLexisUrl };
}

module.exports = { createLexisPane, isLexisUrl, PARTITION };
