// PDF+ — the bridge between the pages and the main process.
//
// Runs sandboxed, in the top frame of each window, before the page. It gives
// the page (shim.js, really) exactly this much and nothing else: read, write
// and rename (in its own folder) a file Windows handed the app, open a link in
// the browser, the path of a File the user picked (to tell whether two handles
// are one file), the files Windows hands over while the app runs, Home's
// update button and app-files setting, and the names of the folders in
// Downloads that changed today (Home's Case folders list), and where a
// case folder Home moved now is (for its PDF-Linker launcher). main.js checks
// every path against the files it was given; a page cannot name one of its
// own.

"use strict";

const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("pdfplusNative", {
  platform: process.platform,
  readFile: (p) => ipcRenderer.invoke("pdfplus:read", String(p)),
  writeFile: (p, bytes) => ipcRenderer.invoke("pdfplus:write", String(p), bytes),
  renameFile: (p, name) => ipcRenderer.invoke("pdfplus:rename", String(p), String(name)),
  openExternal: (url) => ipcRenderer.invoke("pdfplus:open-external", String(url)),
  pathForFile: (file) => {
    try { return webUtils.getPathForFile(file) || ""; } catch { return ""; }
  },
  // A Word document of a case folder, opened in the program Windows opens
  // .docx with (Home's Word button). A File read through a folder handle
  // carries no path (getPathForFile gives ""), so the page also says where
  // the file may be: its folders under Downloads, and the folder its
  // PDF-Linker launcher records. main.js opens only a Word document at one
  // of those places whose name, size and time are the File's own.
  openDocument: (file, where) => {
    let p = "";
    try { p = webUtils.getPathForFile(file) || ""; } catch { p = ""; }
    const w = where && typeof where === "object" ? where : {};
    return ipcRenderer.invoke("pdfplus:open-document", {
      path: p,
      name: String(file && file.name || ""),
      size: Number(file && file.size),
      mtime: Number(file && file.lastModified),
      downloads: Array.isArray(w.downloads) ? w.downloads.map(String) : null,
      folders: Array.isArray(w.folders) ? w.folders.map(String) : [],
      folder: typeof w.folder === "string" ? w.folder : "",
    });
  },
  version: () => ipcRenderer.invoke("pdfplus:version"),
  checkForUpdate: () => ipcRenderer.invoke("pdfplus:update-check"),
  downloadUpdate: () => ipcRenderer.invoke("pdfplus:update-download"),
  installUpdate: () => ipcRenderer.invoke("pdfplus:update-install"),
  onUpdateProgress: (cb) => { ipcRenderer.on("pdfplus:update-progress", (_e, pct) => cb(pct)); },
  downloadsToday: (since) => ipcRenderer.invoke("pdfplus:downloads-today", Number(since) || 0),
  // Where a case folder Home moved now is, for its PDF-Linker launcher
  // (main.js, "pdfplus:folder-path"): "" where main.js cannot say for sure.
  // A case folder moved into another as File Explorer moves one (main.js,
  // "pdfplus:move-folder"): the page says the marker file it put in each and
  // where each may be, never a path.
  moveFolder: (req) => {
    const r = req && typeof req === "object" ? req : {};
    const m = r.marker && typeof r.marker === "object" ? r.marker : {};
    const asks = (a) => (Array.isArray(a) ? a : []).map((x) => ({ root: String((x && x.root) || ""), chain: Array.isArray(x && x.chain) ? x.chain.map(String) : [] }));
    return ipcRenderer.invoke("pdfplus:move-folder", { marker: { name: String(m.name || ""), size: Number(m.size) }, from: asks(r.from), into: asks(r.into) });
  },
  folderPath: (req) => {
    const r = req && typeof req === "object" ? req : {};
    const l = r.launcher && typeof r.launcher === "object" ? r.launcher : {};
    return ipcRenderer.invoke("pdfplus:folder-path", {
      root: String(r.root || ""),
      chain: Array.isArray(r.chain) ? r.chain.map(String) : [],
      launcher: { name: String(l.name || ""), size: Number(l.size) },
      hint: typeof r.hint === "string" ? r.hint : "",
    });
  },
  // Whether someone is at the computer, for the time Home logs for each case
  // (main.js, "pdfplus:activity"): { idle: seconds, locked, minimized }.
  activity: () => ipcRenderer.invoke("pdfplus:activity"),
  source: () => ipcRenderer.invoke("pdfplus:source"),
  chooseSourceFolder: () => ipcRenderer.invoke("pdfplus:source-choose"),
  useBuiltInSource: () => ipcRenderer.invoke("pdfplus:source-builtin"),
  restart: () => ipcRenderer.invoke("pdfplus:restart"),
  // What the window holds unsaved as it is asked to close, for the box
  // main.js then shows. Sent and waited on: the box comes straight after.
  closingWith: (list) => { ipcRenderer.sendSync("pdfplus:closing-with", (Array.isArray(list) ? list : []).slice(0, 50).map((x) => String(x).slice(0, 200))); },
  // Workup Search (main.js, "Workup Search"): how many workups name a case
  // number, and Workup Search opened in the browser searched for it.
  workupCount: (caseNumber) => ipcRenderer.invoke("pdfplus:workup-count", String(caseNumber || "")),
  workupOpen: (caseNumber) => ipcRenderer.invoke("pdfplus:workup-open", String(caseNumber || "")),
  // Text blocks (main.js, "Text blocks"): the picker opened, a filled block
  // copied and (from the picker) pasted into the program in front, the
  // picker closed, and its two settings.
  // (`find`, from a step of the Motion guide: the block to open it on.)
  openBlocks: (find) => ipcRenderer.invoke("pdfplus:blocks-open", typeof find === "string" ? find.slice(0, 120) : ""),
  blocksInsert: (p) => {
    const b = p && typeof p === "object" ? p : {};
    return ipcRenderer.invoke("pdfplus:blocks-insert", { text: String(b.text || ""), html: String(b.html || ""), paste: b.paste === true });
  },
  blocksClose: () => ipcRenderer.invoke("pdfplus:blocks-close"),
  blocksSettings: () => ipcRenderer.invoke("pdfplus:blocks-settings"),
  blocksSet: (p) => {
    const b = p && typeof p === "object" ? p : {};
    const out = {};
    if (typeof b.keyOn === "boolean") out.keyOn = b.keyOn;
    if (typeof b.paste === "boolean") out.paste = b.paste;
    return ipcRenderer.invoke("pdfplus:blocks-set", out);
  },
  // Motion guide (main.js, "Motion guide"): its window opened and closed, and
  // its key's and on-top settings.
  openGuide: () => ipcRenderer.invoke("pdfplus:guide-open"),
  guideClose: () => ipcRenderer.invoke("pdfplus:guide-close"),
  guideSettings: () => ipcRenderer.invoke("pdfplus:guide-settings"),
  guideSet: (p) => {
    const b = p && typeof p === "object" ? p : {};
    const out = {};
    if (typeof b.keyOn === "boolean") out.keyOn = b.keyOn;
    if (typeof b.onTop === "boolean") out.onTop = b.onTop;
    return ipcRenderer.invoke("pdfplus:guide-set", out);
  },
  // Leftover check (main.js, "Leftover check"): its window opened and closed,
  // the clipboard read for it (the draft the owner copied), a find's words
  // copied for Word's Find, and its key's setting.
  openCheck: () => ipcRenderer.invoke("pdfplus:check-open"),
  checkClose: () => ipcRenderer.invoke("pdfplus:check-close"),
  checkRead: () => ipcRenderer.invoke("pdfplus:check-read"),
  checkCopy: (t) => ipcRenderer.invoke("pdfplus:check-copy", String(t || "")),
  checkSettings: () => ipcRenderer.invoke("pdfplus:check-settings"),
  checkSet: (p) => ipcRenderer.invoke("pdfplus:check-set", p && typeof p.keyOn === "boolean" ? { keyOn: p.keyOn } : {}),
  // The Lexis pane (lexis-pane.js), for the shell's half of it
  // (lexis-shell.js): where the page goes, its toolbar's buttons, and whether
  // Lexis links open in it. No address is ever passed from here.
  lexis: {
    ready: (yes) => ipcRenderer.send("pdfplus:lexis-ready", yes === true),
    place: (p) => ipcRenderer.send("pdfplus:lexis-place", { x: Number(p.x), y: Number(p.y), width: Number(p.width), height: Number(p.height), visible: p.visible === true }),
    do: (a) => ipcRenderer.send("pdfplus:lexis-do", { what: String(a.what || ""), text: String(a.text || ""), tab: Number(a.tab) || 0, back: a.back === true, fresh: a.fresh === true }),
    setting: (on) => ipcRenderer.invoke("pdfplus:lexis-setting", typeof on === "boolean" ? on : null),
    onState: (cb) => { ipcRenderer.on("pdfplus:lexis-state", (_e, s) => cb(s)); },
  },
  onOpenFiles: (cb) => {
    ipcRenderer.on("pdfplus:open-files", (_e, files) => cb(files));
    ipcRenderer.send("pdfplus:open-files-ready");
  },
});
