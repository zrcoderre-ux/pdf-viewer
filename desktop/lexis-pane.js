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
/** Links opened together (Open all, Shift+Space over several) go to the
 *  browser, a tab each: the pane shows one page. */
const TOGETHER_MS = 200;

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
 *   setting       { get(), set(on) }: whether Lexis links open in the pane
 */
function createLexisPane({ electron, fromTop, openInBrowser, openElsewhere, freeName, setting }) {
  const { app, BrowserWindow, Menu, WebContentsView, clipboard, ipcMain, session } = electron;
  const panes = new Map();   // window id → { win, view, error, note, zoom }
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
    for (const p of panes.values()) if (contents && (p.view.webContents === contents || p.popups.has(contents))) return p;
    return [...panes.values()][0] || null;
  }
  function say(pane, note) { if (pane) { pane.note = note; tell(pane); } }

  /** The shell told how the pane stands. */
  function tell(pane, more = {}) {
    if (pane.win.isDestroyed() || pane.view.webContents.isDestroyed()) return;
    const wc = pane.view.webContents;
    pane.win.webContents.send("pdfplus:lexis-state", {
      open: true, title: wc.getTitle(), url: wc.getURL(), loading: wc.isLoadingMainFrame(),
      back: wc.navigationHistory.canGoBack(), forward: wc.navigationHistory.canGoForward(),
      error: pane.error, note: pane.note, ...more,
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
      // A link Lexis opens in a tab of its own is shown in the pane, Back
      // returning. A window it fills itself (its print and delivery windows:
      // a blank one, or one a form is posted to) is let open, in the same
      // session, under the same rules.
      if (d.postBody ? isLexisUrl(d.url) : !d.url || d.url === "about:blank") {
        return { action: "allow", overrideBrowserWindowOptions: {
          parent: pane.win, width: 900, height: 700, autoHideMenuBar: true, title: "Lexis",
          webPreferences: { session: lexisSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false },
        } };
      }
      if (isLexisUrl(d.url)) pane.view.webContents.loadURL(d.url).catch(() => {});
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
      else if (ctrl && /^f$/i.test(key)) { pane.win.webContents.focus(); tell(pane, { find: true }); }
      else if (ctrl && (key === "=" || key === "+")) zoom(pane, 0.5);
      else if (ctrl && key === "-") zoom(pane, -0.5);
      else if (ctrl && key === "0") zoom(pane, 0);
      else if (key === "F5" || (ctrl && /^r$/i.test(key))) contents.reload();
      else if (input.alt && key === "ArrowLeft") { if (h.canGoBack()) h.goBack(); }
      else if (input.alt && key === "ArrowRight") { if (h.canGoForward()) h.goForward(); }
      else did = false;
      if (did) e.preventDefault();
    });
  }

  function zoom(pane, by) {
    pane.zoom = by ? Math.min(4, Math.max(-3, pane.zoom + by)) : 0;
    pane.view.webContents.setZoomLevel(pane.zoom);
  }

  // ---- the pane ----------------------------------------------------------------

  function show(win, url) {
    let pane = panes.get(win.id);
    if (!pane) {
      const view = new WebContentsView({ webPreferences: {
        session: lexisSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false,
      } });
      pane = { win, view, error: "", note: "", zoom: 0, popups: new Set() };
      panes.set(win.id, pane);
      const wc = view.webContents;
      guard(wc, pane);
      view.setVisible(false);              // until the shell says where it goes
      win.contentView.addChildView(view);
      for (const ev of ["did-start-loading", "did-stop-loading", "did-navigate", "did-navigate-in-page", "page-title-updated"]) wc.on(ev, () => tell(pane));
      wc.on("did-start-navigation", (d) => { if (d.isMainFrame && !d.isSameDocument) { pane.error = ""; pane.note = ""; } });
      wc.on("did-fail-load", (_e, code, why, _url, top) => {
        if (!top || code === -3) return;   // -3: stopped, or another page asked for
        pane.error = `Lexis did not load (${why || code}).`;
        tell(pane);
      });
      wc.on("render-process-gone", () => { pane.error = "The Lexis page stopped working. Reload it."; tell(pane); });
      wc.on("found-in-page", (_e, r) => { if (r.finalUpdate) tell(pane, { found: { at: r.activeMatchOrdinal, of: r.matches } }); });
    }
    if (url) pane.view.webContents.loadURL(url).catch(() => {}); // did-fail-load says why
    tell(pane);
  }

  function close(win) {
    const pane = panes.get(win.id);
    if (!pane) return;
    panes.delete(win.id);
    for (const c of pane.popups) if (!c.isDestroyed()) { const w = BrowserWindow.fromWebContents(c); if (w) w.destroy(); }
    if (!win.isDestroyed()) {
      win.contentView.removeChildView(pane.view);
      win.webContents.send("pdfplus:lexis-state", { open: false });
      win.webContents.focus();
    }
    if (!pane.view.webContents.isDestroyed()) pane.view.webContents.close();
  }

  // ---- a Lexis link --------------------------------------------------------------

  let together = null; // { win, urls } gathered over TOGETHER_MS
  /** A Lexis link from `win`: true where the pane (or, for several at once,
   *  the browser) has it; false where it is the browser's as before. */
  function take(url, win) {
    if (!isLexisUrl(url) || !setting.get() || !win || win.isDestroyed() || !ready.get(win.id)) return false;
    if (together && together.win === win) { together.urls.add(url); return true; }
    const mine = together = { win, urls: new Set([url]) };
    setTimeout(() => {
      if (together === mine) together = null;
      const urls = [...mine.urls];
      if (urls.length === 1 && !win.isDestroyed() && ready.get(win.id)) show(win, urls[0]);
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
      pane.view.setBounds(b);
      pane.view.setVisible(p.visible === true && b.width > 0 && b.height > 0);
    });
    on("pdfplus:lexis-do", (win, a, pane) => {
      const what = a && String(a.what || "");
      if (what === "open") { show(win, pane ? "" : HOME); return; }
      if (!pane) return;
      const wc = pane.view.webContents;
      if (what === "back") { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); }
      else if (what === "forward") { if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); }
      else if (what === "reload") { if (wc.getURL()) wc.reload(); else wc.loadURL(HOME).catch(() => {}); }
      else if (what === "browser") { const u = wc.getURL(); openInBrowser(isLexisUrl(u) ? u : HOME); }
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
