// PDF+ — the desktop app's main process.
//
// PDF+ is the PWA's tabbed shell (pwa/index.html + app-web.js) and the
// canonical viewer (viewer/, pdfjs/) running in Electron instead of in Chrome
// from GitHub Pages: the same files, copied into app/ by assemble.mjs, served
// from inside the app and never fetched. What this file adds is what Chrome
// and the hosting gave the PWA, and the lockdown that is the point of having
// a desktop app at all:
//
//   - The pages are served from the app itself under pdfplus://app/, a
//     standard, secure scheme (storage, workers, fetch and the File System
//     Access API all need one), with a Content-Security-Policy, and with
//     shim.js injected first into every page (see shim.js).
//   - NO NETWORK. Every request that is not to pdfplus://app/ (or a data: or
//     blob: URL the page made itself) is cancelled. Links leave the app for
//     the default browser, never load in it: Westlaw and Lexis+ straight away
//     (citation links, Shift+Space), anything else after asking. ONE
//     EXCEPTION: a Lexis+ link opens in a pane beside the document, in a
//     session of its own that can show nothing but Lexis (lexis-pane.js).
//   - The pages get no Node: sandboxed, context-isolated, and the only bridge
//     (preload.js) can read and write just the files Windows handed the app
//     (Open with, a double-click once PDF+ is the default) — never a path the
//     page names on its own. Files opened through the app's own pickers are
//     Chromium's File System Access handles, as in the PWA, with the
//     permission prompts answered yes.
//   - One instance: a file opened while PDF+ is running goes to the window
//     last used, as a new tab.
//   - Updates only when asked: Home's Check for updates button reads the
//     newest GitHub release (release-desktop.yml) and installs it on a click.
//     It is the one thing that goes on the network, from this process, never
//     from a page.
//   - Or the app's files from a folder: a checkout of this repository the
//     user picks on Home ("App files"), served in place of the built-in
//     copy, so a git pull and a restart bring PDF+ up to date with no
//     download and no GitHub release (see "Where the app's files come from").

"use strict";

const electron = require("electron");
const { app, BrowserWindow, ClipboardItem, Menu, clipboard, dialog, globalShortcut, ipcMain, powerMonitor, protocol, screen, session, shell } = electron;
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
// Where a case folder is (Home's Claude button, a moved folder's launcher).
const { placeFolder } = require("./folder-place.js");
const { moveFolderOnDisk } = require("./folder-move.js");
const { createLexisPane } = require("./lexis-pane.js");

const SCHEME = "pdfplus";
const HOST = "app";
const ORIGIN = `${SCHEME}://${HOST}`;
const APP_DIR = path.join(__dirname, "app"); // assembled by assemble.mjs
const SHIM_PATH = "/__pdfplus/shim.js";
const LEXIS_SHELL_PATH = "/__pdfplus/lexis-shell.js";
const ICON = path.join(__dirname, "build", "icon.png");
const APP_NAME = "PDF+";

// What Windows may hand the app: the PWA's file handlers, as in
// pwa/manifest.webmanifest.
const OPENABLE = /\.(pdf|txt|leak|md|markdown)$/i;
/** What Home's Word button may hand to the desktop (pdfplus:open-document). */
const WORD_DOC = /\.(docx|docm|doc|dotx|rtf)$/i;
const isWordDoc = (p) => typeof p === "string" && path.isAbsolute(p) && WORD_DOC.test(p) && !path.basename(p).startsWith("~$");
/** A folder name of a path under Downloads: no separator, not "." or "..". */
const isPart = (x) => typeof x === "string" && x !== "" && x !== "." && x !== ".." && !/[\\/]/.test(x) && !x.includes("\0");

/**
 * The Word document Home's Word button means (pdfplus:open-document): the
 * first of the places `req` names where a Word document stands that is the
 * File the page read, by its name, size and time to the second. `req.path`
 * alone (a File that gave its path) needs only to be a Word document.
 */
async function wordDocAt(req) {
  const r = req && typeof req === "object" ? req : {};
  const refuse = () => { throw new Error("PDF+ opens only a Word document this way."); };
  const name = typeof r.name === "string" ? r.name : "";
  const folder = typeof r.folder === "string" && isPart(r.folder) ? r.folder : "";
  const places = [];
  if (r.path) places.push({ p: String(r.path), same: !name });
  if (name && isPart(name)) {
    if (Array.isArray(r.downloads) && r.downloads.length && r.downloads.every(isPart)) {
      places.push({ p: path.join(app.getPath("downloads"), ...r.downloads, name), how: "downloads" });
    }
    for (const f of Array.isArray(r.folders) ? r.folders : []) {
      if (typeof f === "string" && path.isAbsolute(f)) places.push({ p: path.join(f, name), how: "launcher" });
    }
    for (const f of knownFoldersNamed(folder)) places.push({ p: path.join(f, name), how: "known" });
  }
  const isWord = WORD_DOC.test(name) && !name.startsWith("~$");
  if (!places.length && !isWord) refuse();
  let differs = 0;
  const check = async ({ p, same }) => {
    if (!isWordDoc(p) || (name && path.basename(p) !== name)) return false;
    let st;
    try { st = await fsp.stat(p); } catch { return false; }
    if (!st.isFile()) return false;
    if (!same && name && !(st.size === Number(r.size) && Math.abs(st.mtimeMs - Number(r.mtime)) < 2000)) { differs++; return false; }
    return true;
  };
  for (const pl of places) if (await check(pl)) { rememberFolder(path.dirname(pl.p)); return pl.p; }
  if (places.some(({ p }) => !isWordDoc(p))) refuse();
  // Not where the page said: the folder looked for by its name under the
  // user's own folders (Downloads, Desktop, Documents and the folders in
  // them), the document by its name, size and time. What it finds is
  // remembered, so the next click goes straight there.
  let searched = 0;
  if (isWord && folder) {
    const found = await findFoldersNamed(folder);
    searched = found.length;
    for (const f of found) {
      const p = path.join(f, name);
      if (await check({ p })) { rememberFolder(f); return p; }
    }
  }
  const what = [
    r.downloads ? "its place under Downloads" : null,
    (r.folders || []).length ? "the folder its PDF-Linker launcher records" : null,
    knownFoldersNamed(folder).length ? "the folders PDF+ remembers" : null,
    folder ? `${searched} folder(s) named "${folder}" under Downloads, Desktop and Documents` : null,
  ].filter(Boolean);
  throw new Error(`PDF+ could not find where this document is on the computer (it looked in ${what.join(", ") || "nowhere it could name"}`
    + (differs ? `; ${differs} document(s) there have its name but not its size or time` : "")
    + "). Open it from the folder in File Explorer.");
}

// The folders PDF+ knows the place of, by name: each one the user gave the
// app leave to read (the session's permission handler, `fileSystem`, names
// it), and each one the Word button found. Kept in the app's own data, so a
// folder opened once is found again after a restart.
const KNOWN_FOLDERS_LIMIT = 400;
let knownFolders = null; // [path], newest first
const knownFoldersFile = () => path.join(app.getPath("userData"), "known-folders.json");
function loadKnownFolders() {
  if (knownFolders) return knownFolders;
  try { knownFolders = JSON.parse(fs.readFileSync(knownFoldersFile(), "utf8")).filter((p) => typeof p === "string" && path.isAbsolute(p)); }
  catch { knownFolders = []; }
  return knownFolders;
}
function rememberFolder(p) {
  if (typeof p !== "string" || !path.isAbsolute(p)) return;
  const list = loadKnownFolders().filter((x) => pathKey(x) !== pathKey(p));
  list.unshift(p);
  knownFolders = list.slice(0, KNOWN_FOLDERS_LIMIT);
  try { fs.writeFileSync(knownFoldersFile(), JSON.stringify(knownFolders)); } catch { /* kept for this session */ }
}
function knownFoldersNamed(name) {
  if (!name) return [];
  const want = process.platform === "win32" ? name.toLowerCase() : name;
  return loadKnownFolders().filter((p) => (process.platform === "win32" ? path.basename(p).toLowerCase() : path.basename(p)) === want);
}
/** Folders named `name` under Downloads, Desktop, Documents, OneDrive and home, four levels down at most, in about five seconds at most. */
async function findFoldersNamed(name, { depth = 4, ms = 5000 } = {}) {
  const want = process.platform === "win32" ? name.toLowerCase() : name;
  const roots = [];
  for (const k of ["downloads", "desktop", "documents"]) { try { roots.push(app.getPath(k)); } catch { /* none */ } }
  // OneDrive, where the owner files cases (its folders are not under
  // Documents unless Windows moved Documents there), and the home folder.
  for (const v of ["OneDriveCommercial", "OneDrive", "OneDriveConsumer"]) { const p = process.env[v]; if (p && path.isAbsolute(p)) roots.push(p); }
  try { roots.push(app.getPath("home")); } catch { /* none */ }
  const out = [];
  const seen = new Set();
  const until = Date.now() + ms;
  let level = roots.map((p) => [p, 0]);
  while (level.length && Date.now() < until) {
    const next = [];
    for (const [dir, d] of level) {
      if (Date.now() >= until) break;
      const key = pathKey(dir);
      if (seen.has(key)) continue;
      seen.add(key);
      let ents;
      try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const e of ents) {
        if (!e.isDirectory() || e.name.startsWith(".") || e.name.startsWith("$") || /^(node_modules|AppData|Library)$/i.test(e.name)) continue;
        const p = path.join(dir, e.name);
        if ((process.platform === "win32" ? e.name.toLowerCase() : e.name) === want) out.push(p);
        if (d + 1 < depth) next.push([p, d + 1]);
      }
    }
    level = next;
  }
  return out;
}

// Links that open in the browser without asking: the citation links' own
// targets (viewer/code-tables.js), and eCourt, which Home's Hearings list
// opens a case in (the hearings sheet's own links). Any other link is shown first.
const TRUSTED_LINK_HOSTS = [/(^|\.)westlaw\.com$/i, /(^|\.)lexis\.com$/i, /(^|\.)lexisnexis\.com$/i, /^civil\.lacourt\.org$/i, /^claude\.ai$/i];
// PDF-Linker's own link (the text reader's Re-run PDF-Linker button,
// textdoc.rerunUrl), handed to the program Windows has registered for it.
// It carries a folder token and a nonce, and PDF-Linker runs only on the
// request file the reader writes beside it, so it goes without asking.
const APP_SCHEMES = ["pdf-linker:"];
// An eCourt case page opens in a Chrome window of its own (the owner,
// 2026-11-20: "clicking e-court should open it in its own window, rather than
// a new tab in the current window"): Chrome started with --new-window, which
// a running Chrome takes into its last-used profile (E-Court Suite's).
// Refresh from eCourt's page (a hash on the site's root) gets a window of its
// own too (the owner, 2026-12-03: "new window"), rather than a tab of the
// window in front; E-Court Suite closes the tab when done, and the window
// with it. No Chrome found: opened as any link.
// And a Claude chat (Home's Claude column: the chat a case's run last worked
// in) the same way (the owner, 2026-11-21: "Do the same thing for the claude
// runs that you did for ecourt. New window"); the Claude button's bare
// marker page (claude.ai/#…) stays a tab, which the Claude extension closes.
// Both carry their case (#pdfplus-case=…, viewer/hearing-sheet.js
// caseWindowUrl): E-Court Suite moves the tab into the window already open for
// that case, where there is one, and the new window closes (the owner,
// 2026-11-24: one window a case for its eCourt page and its Claude chat).
const NEW_WINDOW_LINK = (u) => u.protocol === "https:" && (
  (/^civil\.lacourt\.org$/i.test(u.hostname) && /^\/ecourt\//i.test(u.pathname))
  // Refresh from eCourt (pwa/app-web.js REFRESH_URL).
  || (/^civil\.lacourt\.org$/i.test(u.hostname) && u.hash === "#lac-refresh-briefing")
  // Home's case lookup (viewer/undated-cases.js LOOKUP_URL, Add case and
  // Look up again): a window of its own too, which E-Court Suite sends behind
  // as it does the refresh's (the owner, 2026-12-21: "The ecourt pop up for
  // adding new cases should be like the regular look up again
  // (backgrounded)"). As a tab of the window in front it stayed in front.
  || (/^civil\.lacourt\.org$/i.test(u.hostname) && u.hash === "#lac-lookup-cases")
  // Any claude.ai page but the root (the Claude button's marker): a run's chat
  // may sit at /chat/, /cowork/, /code/ or an address claude.ai has not used
  // yet, and one left out opened as a tab of the current window (the owner,
  // 2026-11-25: Claude runs "open in an existing … window when they should
  // get their own").
  || (/^claude\.ai$/i.test(u.hostname) && u.pathname.length > 1));
function chromePath() {
  if (process.platform !== "win32") return "";
  const bases = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean);
  for (const b of bases) {
    const p = path.join(b, "Google", "Chrome", "Application", "chrome.exe");
    try { if (fs.existsSync(p)) return p; } catch { /* next */ }
  }
  return "";
}
function openInNewChromeWindow(href) {
  const exe = chromePath();
  if (!exe) return false;
  try {
    const child = require("node:child_process").spawn(exe, ["--new-window", href], { detached: true, stdio: "ignore", windowsHide: false });
    child.on("error", () => { shell.openExternal(href).catch(() => {}); });
    child.unref();
    return true;
  } catch { return false; }
}

// Content-Security-Policy for every page: scripts only from the app (plus
// WebAssembly, for OCR), nothing fetched from anywhere else. The network is
// shut in onBeforeRequest as well; this is what stops a script that got into
// a page from running at all.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".bcmap": "application/octet-stream",
  ".pfb": "application/octet-stream",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// A profile of its own, for tests (test-desktop.mjs): the single-instance
// lock, storage and the opened-files list all live in it.
if (process.env.PDFPLUS_USER_DATA) app.setPath("userData", process.env.PDFPLUS_USER_DATA);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  start();
}

// ---- Files Windows handed over ---------------------------------------------
//
// The bridge reads and writes only these. A path is granted when it arrives
// on the command line (the first launch, or a second one forwarded by the
// single-instance lock), and the grant is kept, so a file in the Recent list
// opens again after a restart. The newest GRANT_LIMIT are kept.

const GRANT_LIMIT = 500;
let grantsFile = "";
let grants = []; // newest first, as given (a path's case kept for display)

const pathKey = (p) => {
  const r = path.resolve(p);
  return process.platform === "win32" ? r.toLowerCase() : r;
};

function loadGrants() {
  grantsFile = path.join(app.getPath("userData"), "opened-files.json");
  try {
    const list = JSON.parse(fs.readFileSync(grantsFile, "utf8"));
    if (Array.isArray(list)) grants = list.filter((p) => typeof p === "string");
  } catch { grants = []; }
}

function grant(p) {
  const k = pathKey(p);
  grants = [path.resolve(p), ...grants.filter((g) => pathKey(g) !== k)].slice(0, GRANT_LIMIT);
  try { fs.writeFileSync(grantsFile, JSON.stringify(grants, null, 1)); } catch { /* kept for this run */ }
}

/** `from` renamed to `to`: the grant goes with the file. */
function regrant(from, to) {
  const k = pathKey(from);
  grants = grants.filter((g) => pathKey(g) !== k);
  grant(to);
}

function isGranted(p) {
  if (typeof p !== "string" || !p || !path.isAbsolute(p)) return false;
  const k = pathKey(p);
  return grants.some((g) => pathKey(g) === k);
}

/** The openable files on a command line: what Windows passes for "Open with"
 *  and a double-click. Chromium's own switches and anything that is not an
 *  existing file are not. */
function filesFromArgv(argv, cwd) {
  const args = argv.slice(process.defaultApp ? 2 : 1);
  const out = [];
  for (const a of args) {
    if (!a || a.startsWith("--") || !OPENABLE.test(a)) continue;
    const p = path.resolve(cwd || process.cwd(), a);
    try { if (fs.statSync(p).isFile()) out.push(p); } catch { /* not there */ }
  }
  return out;
}

// Files waiting for a window whose page has said it is ready for them.
const pending = [];
const readyContents = new Set();
let lastWindow = null;

function deliverFiles(paths) {
  if (!paths.length) return;
  for (const p of paths) grant(p);
  const files = paths.map((p) => ({ path: p, name: path.basename(p) }));
  const win = (lastWindow && !lastWindow.isDestroyed() && lastWindow) || documentWindows()[0];
  if (win && readyContents.has(win.webContents.id)) {
    win.webContents.send("pdfplus:open-files", files);
  } else {
    pending.push(...files);
  }
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
}

// ---- Where the app's files come from ----------------------------------------
//
// Built in: app/, which assemble.mjs filled from the repository when the
// installer was made. Or a folder: the user's own checkout of this repository
// (settings.json's appFolder, chosen on Home through a folder dialog in this
// process, never a path a page names), read in place: pwa/'s shell files and
// icons, viewer/, pdfjs/ and citation-site-rules.js, the same files
// assemble.mjs copies, so a git pull is picked up at the next start.
// PDF+'s own program (this file, preload.js, shim.js, Electron) is always the
// installed one.
//
// Which it is is decided once, at start, so every window runs the same files;
// a change on Home takes effect on Restart. A folder that has gone, or lacks
// the app's files, is not used: PDF+ runs its own files and Home says why.

let settings = {};
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");

function loadSettings() {
  try { settings = JSON.parse(fs.readFileSync(settingsFile(), "utf8")) || {}; } catch { settings = {}; }
}

function saveSettings() {
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 1));
}

// What a checkout must hold to be served (assemble.mjs copies the same).
const FOLDER_NEEDS = ["pwa/index.html", "pwa/app-web.js", "pwa/app-web.css", "viewer/viewer.html", "viewer/text-reader.html", "pdfjs/build/pdf.mjs", "citation-site-rules.js"];
const SHELL_FILES = new Set(["/index.html", "/manifest.webmanifest", "/app-web.js", "/app-web.css"]);

function folderProblem(dir) {
  if (!dir || !path.isAbsolute(dir)) return "it is not a folder";
  try { if (!fs.statSync(dir).isDirectory()) return "it is not a folder"; } catch { return "it is not there"; }
  for (const f of FOLDER_NEEDS) {
    if (!fs.existsSync(path.join(dir, f))) return `${f.split("/").join(path.sep)} is not in it (is it a copy of the pdf-viewer repository?)`;
  }
  return "";
}

// { folder } when the folder is in use; { wanted, problem } when it was set
// and could not be used.
let source = { folder: "" };

function decideSource() {
  const wanted = typeof settings.appFolder === "string" ? settings.appFolder : "";
  if (!wanted) return { folder: "" };
  const problem = folderProblem(wanted);
  return problem ? { folder: "", wanted, problem } : { folder: wanted };
}

/** `rel` under `base`, or null where it would leave it. */
function under(base, rel) {
  const f = path.normalize(path.join(base, rel));
  return f.startsWith(base + path.sep) ? f : null;
}

/** The file on disk for a path under pdfplus://app/, or null. */
function fileFor(rel) {
  if (rel === SHIM_PATH) return path.join(__dirname, "shim.js");
  if (rel === LEXIS_SHELL_PATH) return path.join(__dirname, "lexis-shell.js");
  const root = source.folder;
  if (!root) return under(APP_DIR, rel);
  if (SHELL_FILES.has(rel)) return path.join(root, "pwa", rel.slice(1));
  if (rel.startsWith("/icons/")) return under(path.join(root, "pwa", "icons"), rel.slice("/icons".length));
  if (rel.startsWith("/viewer/")) return under(path.join(root, "viewer"), rel.slice("/viewer".length));
  if (rel.startsWith("/pdfjs/")) return under(path.join(root, "pdfjs"), rel.slice("/pdfjs".length));
  if (rel === "/citation-site-rules.js") return path.join(root, "citation-site-rules.js");
  return null;
}

/** The checkout's branch and commit, read from .git (no git needed). */
function gitHead(dir) {
  try {
    const head = fs.readFileSync(path.join(dir, ".git", "HEAD"), "utf8").trim();
    const m = /^ref: refs\/heads\/(.+)$/.exec(head);
    if (!m) return { branch: "", commit: head.slice(0, 7) };
    let sha = "";
    try { sha = fs.readFileSync(path.join(dir, ".git", "refs", "heads", ...m[1].split("/")), "utf8").trim(); } catch {
      try {
        const packed = fs.readFileSync(path.join(dir, ".git", "packed-refs"), "utf8");
        const line = packed.split("\n").find((l) => l.endsWith(" refs/heads/" + m[1]));
        sha = line ? line.split(" ")[0] : "";
      } catch { sha = ""; }
    }
    return { branch: m[1], commit: sha.slice(0, 7) };
  } catch { return null; }
}

function folderVersion(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, "desktop", "package.json"), "utf8")).version || ""; } catch { return ""; }
}

function sourceInfo() {
  const chosen = typeof settings.appFolder === "string" ? settings.appFolder : "";
  const shown = source.folder || chosen;
  return {
    appVersion: app.getVersion(),
    folder: source.folder,                                  // in use now
    chosen,                                                 // what settings say (from the next start)
    restartNeeded: chosen !== source.folder && !(source.problem && chosen === source.wanted),
    problem: source.problem && chosen === source.wanted ? source.problem : "",
    git: shown ? gitHead(shown) : null,
    folderVersion: shown ? folderVersion(shown) : "",
  };
}

// ---- Serving the app --------------------------------------------------------

function notFound() {
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
}

async function serve(request) {
  const url = new URL(request.url);
  if (url.host !== HOST) return notFound();
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return notFound(); }
  if (rel === "/") rel = "/index.html";
  const file = fileFor(rel);
  if (!file) return notFound();
  let body;
  try { body = await fsp.readFile(file); } catch { return notFound(); }
  const ext = path.extname(file).toLowerCase();
  const headers = {
    "content-type": MIME[ext] || "application/octet-stream",
    "content-security-policy": CSP,
    "x-content-type-options": "nosniff",
    "cache-control": "no-cache",
  };
  if (ext === ".html") {
    // shim.js goes in ahead of every script on the page.
    const html = body.toString("utf8").replace(/<head(\s[^>]*)?>/i, (m) => `${m}\n<script src="${SHIM_PATH}"></script>${rel === "/index.html" ? `\n<script src="${LEXIS_SHELL_PATH}"></script>` : ""}`);
    return new Response(html, { headers });
  }
  return new Response(body, { headers });
}

// ---- Links ------------------------------------------------------------------

function isAppUrl(u) {
  return typeof u === "string" && u.startsWith(ORIGIN + "/");
}

/** The page a case tool's window opens on (viewer/tool-window.html). */
function isToolWindowUrl(u) {
  return typeof u === "string" && u.split(/[?#]/)[0] === `${ORIGIN}/viewer/tool-window.html`;
}
/** width, height, left and top out of window.open's features, where they are
 *  sane; a place off every screen is dropped, so the window is never lost. */
function toolWindowBounds(features) {
  const f = {};
  for (const part of String(features || "").split(",")) {
    const [k, v] = part.split("=").map((x) => x.trim());
    if (/^(width|height|left|top)$/.test(k) && /^-?\d+$/.test(v || "")) f[k] = Number(v);
  }
  const out = {};
  if (f.width >= 320 && f.width <= 8000) out.width = f.width;
  if (f.height >= 240 && f.height <= 6000) out.height = f.height;
  out.width = out.width || 1100;
  out.height = out.height || 760;
  if (Number.isFinite(f.left) && Number.isFinite(f.top)) {
    try {
      const on = screen.getAllDisplays().some((d) => f.left >= d.workArea.x - 40 && f.left < d.workArea.x + d.workArea.width - 80 && f.top >= d.workArea.y - 20 && f.top < d.workArea.y + d.workArea.height - 80);
      if (on) { out.x = f.left; out.y = f.top; }
    } catch { /* placed by the system */ }
  }
  return out;
}
/** A tool's window wears the tool's name: "Objections — PDF+". */
function toolWindowTitle(win) {
  win.on("page-title-updated", (e, title) => {
    e.preventDefault();
    const t = String(title || "").trim();
    win.setTitle(!t || t === APP_NAME ? APP_NAME : `${t} — ${APP_NAME}`);
  });
}

// ---- The Lexis pane (lexis-pane.js) ------------------------------------------

const lexisPane = createLexisPane({
  electron,
  // The shell's own frame alone: no tab's page has any call to move the pane.
  fromTop: (event) => fromApp(event) && event.senderFrame === event.sender.mainFrame,
  openInBrowser: (url) => { shell.openExternal(url).catch(() => {}); },
  openElsewhere: (url, win) => { openExternal(url, win).catch(() => {}); },
  freeName: (dir, name) => freeName(dir, name),
  setting: {
    get: () => settings.lexisPane !== false,
    zoom: () => settings.lexisZoom,
    setZoom: (z) => { settings.lexisZoom = z; try { saveSettings(); } catch { /* kept for this run */ } },
    set: (on) => { settings.lexisPane = on; try { saveSettings(); } catch { /* kept for this run */ } },
  },
});
/** The document window a link's pane belongs in, or null: the pickers that
 *  stand over other programs (Text blocks, Motion guide, Leftover check) have
 *  none, and their links go to the browser as before. */
function lexisWindow(win) {
  if (!win || win.isDestroyed() || win === blocksWin || win === guideWin || win === checkWin) return null;
  if (!isToolWindowUrl(win.webContents.getURL())) return win;
  return lastWindow && !lastWindow.isDestroyed() ? lastWindow : null;
}

/** A link the page wants opened: in the default browser, if it is a web or
 *  mail link at all, and after asking unless it goes to Westlaw or Lexis+;
 *  a pdf-linker: link to PDF-Linker. */
async function openExternal(raw, win) {
  let u;
  try { u = new URL(String(raw)); } catch { return false; }
  if (!["https:", "http:", "mailto:", ...APP_SCHEMES].includes(u.protocol)) return false;
  const trusted = APP_SCHEMES.includes(u.protocol)
    || (u.protocol === "https:" && TRUSTED_LINK_HOSTS.some((re) => re.test(u.hostname)));
  // A Lexis link from a document opens beside it (lexis-pane.js); from a case
  // tool's own window, beside the document that window belongs to.
  if (trusted && lexisPane.take(u.href, lexisWindow(win))) return true;
  if (!trusted) {
    const opts = {
      type: "question",
      buttons: ["Open in browser", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
      title: APP_NAME,
      message: "Open this link in your web browser?",
      detail: u.href.length > 400 ? u.href.slice(0, 400) + "…" : u.href,
    };
    const parent = win && !win.isDestroyed() ? win : null;
    const { response } = parent ? await dialog.showMessageBox(parent, opts) : await dialog.showMessageBox(opts);
    if (response !== 0) return false;
  }
  if (NEW_WINDOW_LINK(u) && openInNewChromeWindow(u.href)) return true;
  await shell.openExternal(u.href);
  return true;
}

// ---- Windows ----------------------------------------------------------------

function webPreferences() {
  return {
    preload: path.join(__dirname, "preload.js"),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInSubFrames: false,
    nodeIntegrationInWorker: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    navigateOnDragDrop: false,
    safeDialogs: true,
    spellcheck: true,
  };
}

function windowOptions(extra = {}) {
  return {
    width: 1280,
    height: 860,
    minWidth: 480,
    minHeight: 360,
    title: APP_NAME,
    backgroundColor: "#16181c",
    autoHideMenuBar: true,
    icon: process.platform === "win32" ? undefined : ICON, // Windows takes the .exe's own
    ...extra,
    webPreferences: webPreferences(),
  };
}

function trackWindow(win) {
  win.on("focus", () => { lastWindow = win; });
  win.on("closed", () => { if (lastWindow === win) lastWindow = null; });
  // The window wears the document's name, as the PWA's does; Home is PDF+.
  win.on("page-title-updated", (e, title) => {
    e.preventDefault();
    const t = String(title || "").trim();
    win.setTitle(!t || t === "PDF Viewer" || t === APP_NAME ? APP_NAME : `${t} — ${APP_NAME}`);
  });
}

// The app's own window, opened at its start (a PDF Windows handed over, or
// the app alone): MAXIMIZED, as a document is read full screen. Made hidden
// and maximized before it is shown, so the 1280 x 860 window is never seen
// first; that size is what it restores to. A window the app opens itself
// (New window, a tab pulled out of the strip, a case's own window) opens
// maximized the same way (setWindowOpenHandler, did-create-window; the owner,
// 2026-11-20: "when it opens a new window, it should be a full sized
// window"), restoring to the size and place it was opened at. A window
// already open is left at the size it was given when a file arrives in it
// (deliverFiles).
function createWindow() {
  const win = new BrowserWindow(windowOptions({ show: false }));
  win.maximize(); // …which shows it, maximized, but does not focus it:
  win.show();     // a window just launched is the one in front
  trackWindow(win);
  lastWindow = win;
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

// Every page in every window, including the tabs' iframes and windows the
// app opens itself (New window, a tab pulled out of the strip).
function guardContents(contents) {
  const id = contents.id;
  contents.on("destroyed", () => readyContents.delete(id));

  contents.setWindowOpenHandler(({ url, features }) => {
    // One of the text reader's case tools (Objections, Fact table, …) in a
    // window of its own (viewer/text-reader.js, "TOOL WINDOWS"): an ordinary
    // window at the size and place the reader asks for, which is the one the
    // owner last left that tool at. Not maximized: it is meant to stand
    // beside the text, or on the other screen. Its opener is kept, since the
    // reader moves the tool's panel into it.
    if (isToolWindowUrl(url)) {
      const { width: _w, height: _h, ...rest } = windowOptions({ show: true, minWidth: 320, minHeight: 240, useContentSize: true });
      const asked = toolWindowBounds(features);
      return { action: "allow", overrideBrowserWindowOptions: { ...rest, ...asked } };
    }
    // Another window of the app: allowed, as a window like the first, with
    // its opener kept (the tab handoff talks to it by postMessage). Made
    // hidden, and maximized before it is shown (did-create-window).
    if (isAppUrl(url) || url.startsWith(`blob:${ORIGIN}/`)) {
      return { action: "allow", overrideBrowserWindowOptions: windowOptions({ show: false }) };
    }
    openExternal(url, BrowserWindow.fromWebContents(contents)).catch(() => {});
    return { action: "deny" };
  });
  contents.on("did-create-window", (win, details) => {
    if (details && isToolWindowUrl(details.url)) { toolWindowTitle(win); return; } // at its own size, already shown
    trackWindow(win);
    win.maximize();
    win.show();
  });

  // No page ever leaves the app: a link followed in place goes to the browser.
  const stay = (e, url) => {
    url = String(url || "");
    if (isAppUrl(url) || url.startsWith("about:") || url.startsWith("blob:") || url.startsWith("data:")) return;
    e.preventDefault();
    openExternal(url, BrowserWindow.fromWebContents(contents)).catch(() => {});
  };
  contents.on("will-navigate", (e) => stay(e, e.url));
  contents.on("will-frame-navigate", (e) => { if (!e.isMainFrame) stay(e, e.url); });
  contents.on("will-redirect", (e) => stay(e, e.url));
  contents.on("will-attach-webview", (e) => e.preventDefault());

  // Chromium shows no dialog for beforeunload in Electron: the close is just
  // refused. Ask, as Chrome does for the PWA when a tab has unsaved changes.
  // Not while an update installs: that was asked before the installer started.
  contents.on("will-prevent-unload", (e) => {
    if (installingUpdate) { e.preventDefault(); return; }
    const win = BrowserWindow.fromWebContents(contents);
    // What is unsaved, by name, where the page said (pdfplus:closing-with):
    // it may be nowhere on screen.
    const list = closingWith.get(contents) || [];
    closingWith.delete(contents);
    const lines = list.slice(0, 8).map((x) => "•  " + x);
    if (list.length > 8) lines.push(`•  …and ${list.length - 8} more`);
    // Save and close only where the page said what it holds: it is the page
    // that saves (saveThenClose).
    const buttons = [...(list.length ? ["Save and close"] : []), "Close without saving", "Cancel"];
    const choice = buttons[dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons,
      defaultId: list.length ? 0 : 1,
      cancelId: buttons.length - 1,
      noLink: true,
      title: APP_NAME,
      message: list.length ? "These have changes that are not saved:" : "Some documents in this window have changes that are not saved.",
      detail: (lines.length ? lines.join("\n") + "\n\n" : "") + (list.length ? "Closing without saving loses the changes." : "Close the window anyway? The changes will be lost."),
    })];
    if (choice === "Close without saving") e.preventDefault();
    else if (choice === "Save and close") saveThenClose(win).catch((err) => console.error("[PDF+] save and close:", err));
  });

  // Developer tools (F12), for finding out what went wrong. There is no menu.
  contents.on("before-input-event", (e, input) => {
    if (input.type === "keyDown" && input.key === "F12") {
      contents.toggleDevTools();
      e.preventDefault();
    }
  });
}

/** A window's contents → what it said it holds unsaved, as it was asked to close. */
const closingWith = new WeakMap();
const savingToClose = new WeakSet(); // windows whose Save and close is still saving

/**
 * Save and close (the owner, 2026-12-31): every tab with unsaved changes
 * saved, one at a time, then the window closed. This close has been refused by
 * then, since a save takes longer than the box can wait. Each tab is asked in
 * a call of its own that counts as a click: a document with no file yet opens
 * a Save dialog, which Chromium allows only on one. Where anything is still
 * unsaved after it, the window stays open and says what.
 */
async function saveThenClose(win) {
  if (!win || win.isDestroyed() || savingToClose.has(win)) return;
  savingToClose.add(win);
  try {
    const page = (code, gesture = false) => win.webContents.executeJavaScript(code, gesture);
    let left;
    try {
      for (const id of await page("window.__shellUnsavedTabs()")) await page(`window.__shellSaveTab(${JSON.stringify(id)})`, true);
      left = await page("window.__shellUnsavedList()");
    } catch (err) {
      if (win.isDestroyed()) return;
      console.error("[PDF+] save and close:", err);
      left = ["The save did not finish."];
    }
    if (win.isDestroyed()) return;
    if (!left.length) { win.close(); return; }
    await dialog.showMessageBox(win, {
      type: "warning",
      buttons: ["OK"],
      noLink: true,
      title: APP_NAME,
      message: "The window was kept open: not everything was saved.",
      detail: left.slice(0, 8).map((x) => "•  " + x).join("\n") + (left.length > 8 ? `\n•  …and ${left.length - 8} more` : ""),
    });
  } finally { savingToClose.delete(win); }
}

// ---- The bridge (preload.js) ------------------------------------------------

// ---- Workup Search ---------------------------------------------------------
// The owner's Workup Search (github.com/zrcoderre-ux/workup-search): app.py
// serves its page and /search on localhost:54321, over an index it keeps in
// %USERPROFILE%\WorkupSearch\workups_index.db. E-Court Suite's Workups button
// uses the same server (its service worker, "Workups button"); this is that
// button's count and open, for PDF+'s Home.
const WORKUP_ORIGIN = "http://localhost:54321";
const WORKUP_SUMMARIES = "Summaries"; // app.py SUMMARIES_FOLDER: never a search hit
/** A case number, or nothing: only letters and digits go to the server. */
function workupQuery(q) {
  const t = String(q || "").trim().toUpperCase();
  return /^[A-Z0-9]{5,24}$/.test(t) && /\d/.test(t) ? t : "";
}
/** GET a JSON answer from the Workup Search server; null when it does not answer. */
function workupGet(pathAndQuery, ms) {
  return new Promise((resolve) => {
    let done = false;
    const end = (v) => { if (!done) { done = true; resolve(v); } };
    try {
      const req = require("node:http").get(WORKUP_ORIGIN + pathAndQuery, { timeout: ms }, (res) => {
        if (res.statusCode !== 200) { res.resume(); end(null); return; }
        const parts = [];
        res.on("data", (c) => parts.push(c));
        res.on("end", () => { try { end(JSON.parse(Buffer.concat(parts).toString("utf8"))); } catch { end(null); } });
        res.on("error", () => end(null));
      });
      req.on("timeout", () => { req.destroy(); end(null); });
      req.on("error", () => end(null));
    } catch { end(null); }
  });
}
/** The index file app.py keeps (config.example.py's DATABASE_FILE). */
function workupDbPath() {
  return path.join(require("node:os").homedir(), "WorkupSearch", "workups_index.db");
}
/**
 * How many workups carry the case number: the server's own search where it
 * is running (as E-Court Suite counts), else the index file read directly
 * (read-only; the case number in a workup's text or its file name), so the
 * button shows without Workup Search open. { ok, count, from }.
 */
async function workupCount(query) {
  const ping = await workupGet("/ping", 1200);
  if (ping && ping.ui) {
    const hits = await workupGet("/search?folder=all&q=" + encodeURIComponent(query), 5000);
    if (Array.isArray(hits)) return { ok: true, count: hits.length, from: "server" };
  }
  const db = workupDbPath();
  if (!fs.existsSync(db)) return { ok: false };
  let conn = null;
  try {
    const { DatabaseSync } = require("node:sqlite");
    conn = new DatabaseSync(db, { readOnly: true });
    const like = "%" + query + "%";
    const row = conn.prepare("SELECT COUNT(*) AS n FROM documents WHERE folder != ? AND (UPPER(content) LIKE ? OR UPPER(filename) LIKE ?)").get(WORKUP_SUMMARIES, like, like);
    return { ok: true, count: Number(row && row.n) || 0, from: "index" };
  } catch { return { ok: false }; }
  finally { try { if (conn) conn.close(); } catch { /* closed */ } }
}
/** Start app.py with no window (E-Court's native host does the same), and wait for it to answer. */
async function workupStart() {
  const dir = path.join(require("node:os").homedir(), "Apps", "Workup Search");
  const appPy = path.join(dir, "app.py");
  if (!fs.existsSync(appPy)) return false;
  try {
    const child = require("node:child_process").spawn("pythonw", [appPy], { cwd: dir, detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => {});
    child.unref();
  } catch { return false; }
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500));
    const p = await workupGet("/ping", 1000);
    if (p && p.ui) return true;
  }
  return false;
}
/** Open Workup Search in the browser, searched for the case, starting it first if it is not running. */
async function workupOpen(query) {
  let p = await workupGet("/ping", 1200);
  if (!p || !p.ui) {
    if (!(await workupStart())) return { ok: false, error: "Workup Search is not running and could not be started. Open it from its desktop shortcut, then click again." };
  }
  await shell.openExternal(WORKUP_ORIGIN + "/?q=" + encodeURIComponent(query));
  return { ok: true };
}

function fromApp(event) {
  const url = event.senderFrame && event.senderFrame.url;
  return isAppUrl(url);
}

function registerIpc() {
  ipcMain.handle("pdfplus:read", async (event, p) => {
    if (!fromApp(event) || !isGranted(p)) throw new Error("PDF+ has not been given that file.");
    const [bytes, st] = await Promise.all([fsp.readFile(p), fsp.stat(p)]);
    return { bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), lastModified: st.mtimeMs, size: st.size };
  });

  // Written beside the file and moved over it, so a save that fails part way
  // leaves the file as it was (Chrome's File System Access writes the same
  // way, through a .crswap file).
  ipcMain.handle("pdfplus:write", async (event, p, bytes) => {
    if (!fromApp(event) || !isGranted(p)) throw new Error("PDF+ has not been given that file.");
    if (!(bytes instanceof Uint8Array)) throw new TypeError("bytes must be a Uint8Array");
    const tmp = path.join(path.dirname(p), `.${path.basename(p)}.${crypto.randomBytes(4).toString("hex")}.pdfplus-tmp`);
    try {
      await fsp.writeFile(tmp, bytes);
      await fsp.rename(tmp, p);
    } catch (e) {
      await fsp.rm(tmp, { force: true }).catch(() => {});
      throw e;
    }
    const st = await fsp.stat(p);
    return { lastModified: st.mtimeMs, size: st.size };
  });

  // A file it was given renamed in its own folder: the viewer's toolbar name
  // (PathFileHandle.move). Never over another file, as Chromium's move() of a
  // file handle refuses one: a name taken by anything else is refused (only a
  // change of case on a disk that ignores case is the same file). The message
  // starts with the DOMException name the shim throws.
  ipcMain.handle("pdfplus:rename", async (event, p, name) => {
    if (!fromApp(event) || !isGranted(p)) throw new Error("PDF+ has not been given that file.");
    name = String(name);
    if (!name || name !== path.basename(name) || /[\\/:*?"<>|\x00-\x1f]/.test(name) || /^\.+$/.test(name) || /[. ]$/.test(name)) {
      throw new Error(`TypeError: “${name}” is not a file name.`);
    }
    const to = path.join(path.dirname(p), name);
    if (to === p) return { name, path: to };
    if (pathKey(to) !== pathKey(p)) {
      const taken = await fsp.lstat(to).then(() => true, (e) => e.code !== "ENOENT");
      if (taken) throw new Error(`InvalidModificationError: a file named “${name}” is already in that folder.`);
    }
    try { await fsp.rename(p, to); } catch (e) {
      throw new Error(e.code === "ENOENT" ? "NotFoundError: the file is no longer where it was." : `NotAllowedError: ${e.message}`);
    }
    regrant(p, to);
    return { name, path: to };
  });

  // Home's Word button: a case folder's Word document, opened in the program
  // Windows opens it with. Only a Word document that is there (never a
  // program, never Word's own "~$" lock file), and only for PDF+'s pages:
  // the path comes from a File the page holds (preload.js, openDocument).
  //
  // A File read through a folder handle, which is how Home reads a case
  // folder, carries no path, so the page says where it may be: a path the
  // File itself gave (a picked or dropped file), its folders under
  // Downloads, the folder PDF-Linker's launcher records. A place is used
  // only where a Word document stands there with the File's own name, size
  // and time (`wordDocAt`), so the page can point at nothing it did not read.
  ipcMain.handle("pdfplus:open-document", async (event, req) => {
    if (!fromApp(event)) throw new Error("Not PDF+'s page.");
    const p = await wordDocAt(typeof req === "string" ? { path: req } : req);
    const err = await shell.openPath(p);
    if (err) throw new Error(err);
    return true;
  });

  ipcMain.handle("pdfplus:open-external", (event, url) => {
    if (!fromApp(event)) return false;
    return openExternal(url, BrowserWindow.fromWebContents(event.sender));
  });

  ipcMain.on("pdfplus:closing-with", (event, list) => {
    if (fromApp(event)) closingWith.set(event.sender, (Array.isArray(list) ? list : []).map(String));
    event.returnValue = true;
  });

  // A window's shell is ready for files: hand it any that came before it was.
  ipcMain.on("pdfplus:open-files-ready", (event) => {
    if (!fromApp(event) || event.senderFrame !== event.sender.mainFrame) return;
    readyContents.add(event.sender.id);
    const win = BrowserWindow.fromWebContents(event.sender);
    if (pending.length && (!lastWindow || lastWindow === win || lastWindow.isDestroyed())) {
      event.sender.send("pdfplus:open-files", pending.splice(0));
    }
  });
}

// ---- Updates ----------------------------------------------------------------
//
// Asked for on Home (shim.js), never on its own. electron-updater reads
// latest.yml from where app-update.yml points (package.json build.publish:
// the newest GitHub release, by GitHub's own "latest" link), and checks the
// installer it downloads against the SHA-512 in it before running it. It
// runs in a session of its own, so the pages' network block does not apply
// to it and it does not apply to the pages.
//
// PDFPLUS_UPDATE_CONFIG points it at another app-update.yml, for tests
// (test-desktop.mjs) and for the unpackaged app, which has none.

let updater = null;
let installingUpdate = false; // the windows are closing for an update, already asked about

function getUpdater() {
  if (updater) return updater;
  const { autoUpdater } = require("electron-updater");
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true; // downloaded and not yet installed: installed when PDF+ closes
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = null;
  autoUpdater.on("error", () => {}); // reported through the call that failed
  if (process.env.PDFPLUS_UPDATE_CONFIG) {
    autoUpdater.forceDevUpdateConfig = true;
    autoUpdater.updateConfigPath = process.env.PDFPLUS_UPDATE_CONFIG;
  }
  updater = autoUpdater;
  return updater;
}

/** Release notes as plain text: latest.yml may hold a string or, across
 *  several versions, a list of them. */
function notesText(notes) {
  if (!notes) return "";
  if (Array.isArray(notes)) return notes.map((n) => (n && n.note) || "").filter(Boolean).join("\n\n");
  return String(notes);
}

function updateError(e) {
  const msg = String((e && e.message) || e || "").split("\n")[0];
  if (/\b404\b|Cannot find latest/i.test(msg)) return "no PDF+ release has been published yet.";
  if (/ENOTFOUND|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ECONNREFUSED|ETIMEDOUT/i.test(msg)) return "GitHub could not be reached. Is this computer online?";
  return msg || "unknown error";
}

function registerUpdateIpc() {
  // Home's Case folders list (pwa/app-web.js, todayInDownloads): the folders
  // in Downloads that changed since `since`, by the FOLDERS' own times. A page
  // can read only its files' times, which Windows keeps through a copy or an
  // extract, and finding a day's folders that way meant reading every case
  // folder Downloads ever held. A folder's time moves when anything is added
  // to it, renamed or removed (a download, an extract, a run's ETA marker).
  // Names and times of Downloads' own folders only, and no path: the page
  // opens a folder through the Downloads handle it was given.
  ipcMain.handle("pdfplus:downloads-today", async (event, since) => {
    if (!fromApp(event)) return null;
    const dir = app.getPath("downloads");
    const from = Number(since) || 0;
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); }
    catch { return { name: path.basename(dir), folders: [] }; }
    const folders = [];
    await Promise.all(entries.filter((e) => e.isDirectory()).map(async (e) => {
      try {
        const st = await fsp.stat(path.join(dir, e.name));
        const at = Math.max(st.birthtimeMs || 0, st.mtimeMs || 0);
        if (at >= from) folders.push({ name: e.name, at });
      } catch { /* gone, or not ours to read */ }
    }));
    return { name: path.basename(dir), folders };
  });

  // Where a case folder Home just moved now is (pwa/app-web.js, "Home:
  // folders"), so its PDF-Linker launcher can be made to name it
  // (viewer/case-move.js, retargetLauncher). A page holds folders by handle
  // and cannot learn a path; the page says the name of the folder it dropped
  // into the tree under (`root`), the folders from there down to the moved
  // one (`chain`), and the launcher it read there (name and size). main.js
  // answers only where exactly one place it knows (a folder the user gave the
  // app, Downloads) has that chain under it and the launcher of that size in
  // it, and remembers it for the Word button; else "".
  ipcMain.handle("pdfplus:folder-path", async (event, req) => {
    if (!fromApp(event)) return "";
    // folder-place.js: the launcher's own record, then the chain under a
    // folder known by `root` (remembered, or Downloads), then under every
    // folder of that name found on the computer; each believed only where
    // the file the page read is there at its size, and only one place.
    let downloads = "";
    try { downloads = app.getPath("downloads"); } catch { /* none */ }
    let got;
    try { got = await placeFolder(req, { known: knownFoldersNamed, downloads, search: (name) => findFoldersNamed(name) }); }
    catch { return ""; }
    if (!got.path) return "";
    rememberFolder(got.path);
    return got.path;
  });

  // A case folder moved into another folder, as File Explorer moves one
  // (folder-move.js; Home's drag, pwa/app-web.js moveCase). The page names no
  // path: it has put a marker file of a name made for this move in the folder
  // and in the target, and says where each may be (`from`, `into`: lists of
  // { root, chain }, as "pdfplus:folder-path" takes them). The move is made
  // only where each marker is found at exactly one place.
  ipcMain.handle("pdfplus:move-folder", async (event, req) => {
    if (!fromApp(event)) return { ok: false, refused: "not allowed" };
    const r = req && typeof req === "object" ? req : {};
    const marker = r.marker && typeof r.marker === "object" ? r.marker : {};
    if (!/^PDF\+ move [0-9a-f-]{36}\.tmp$/.test(String(marker.name || ""))) return { ok: false, unplaced: true };
    let downloads = "";
    try { downloads = app.getPath("downloads"); } catch { /* none */ }
    const place = async (asks) => {
      for (const a of (Array.isArray(asks) ? asks : []).slice(0, 12)) {
        let got;
        try { got = await placeFolder({ root: a && a.root, chain: a && a.chain, launcher: marker }, { known: knownFoldersNamed, downloads, search: (name) => findFoldersNamed(name) }); }
        catch { continue; }
        if (got.path) return got.path;
      }
      return "";
    };
    const src = await place(r.from);
    const target = src ? await place(r.into) : "";
    if (!src || !target) return { ok: false, unplaced: true };
    await fsp.unlink(path.join(target, marker.name)).catch(() => {});
    let res;
    try { res = await moveFolderOnDisk(src, target, { skip: [marker.name] }); }
    catch (e) { res = { ok: false, stayed: [], moved: 0, code: (e && e.code) || "error" }; }
    // The marker went with the folder where it went whole.
    await fsp.unlink(path.join(target, path.basename(src), marker.name)).catch(() => {});
    await fsp.unlink(path.join(src, marker.name)).catch(() => {});
    if (res.ok) rememberFolder(path.join(target, path.basename(src)));
    return res;
  });

  // Whether someone is at the computer (viewer/case-time.js): how long since
  // a key or the mouse was touched in any program, whether the screen is
  // locked, and whether the asking window is minimized. The papers are read
  // in PDF+ and the ruling is typed in Word, so the page's own focus would
  // leave most of a case's time out. Nothing of the case goes either way.
  ipcMain.handle("pdfplus:activity", (event) => {
    if (!fromApp(event)) return null;
    let idle = 0, locked = false, minimized = false;
    try { idle = powerMonitor.getSystemIdleTime(); } catch { idle = 0; }
    try { locked = powerMonitor.getSystemIdleState(1) === "locked"; } catch { locked = false; }
    try { const w = BrowserWindow.fromWebContents(event.sender); minimized = !!w && w.isMinimized(); } catch { minimized = false; }
    return { idle, locked, minimized };
  });

  // Workup Search (the owner's local search over his workup .docx files, a
  // Python server on localhost:54321; the owner, 2026-12-17: "where there
  // exists a workup search tentative for that case add a button for it").
  // The page has no network, so the count and the open are asked here.
  // Nothing of the case leaves the computer: the case number goes to
  // localhost alone, or is looked up in the index file on disk.
  ipcMain.handle("pdfplus:workup-count", async (event, q) => {
    if (!fromApp(event)) return { ok: false };
    const query = workupQuery(q);
    return query ? workupCount(query) : { ok: false };
  });
  ipcMain.handle("pdfplus:workup-open", async (event, q) => {
    if (!fromApp(event)) return { ok: false };
    const query = workupQuery(q);
    if (!query) return { ok: false, error: "No case number." };
    return workupOpen(query);
  });

  ipcMain.handle("pdfplus:version", (event) => (fromApp(event) ? app.getVersion() : ""));

  ipcMain.handle("pdfplus:update-check", async (event) => {
    if (!fromApp(event)) return { status: "error", message: "not allowed" };
    if (!app.isPackaged && !process.env.PDFPLUS_UPDATE_CONFIG) {
      return { status: "unavailable", message: "Updates work in the installed PDF+, not in one run from its source." };
    }
    try {
      const r = await getUpdater().checkForUpdates();
      const info = r && r.updateInfo;
      if (!r || !r.isUpdateAvailable || !info) return { status: "none", version: app.getVersion() };
      return { status: "available", version: info.version, current: app.getVersion(), notes: notesText(info.releaseNotes), date: info.releaseDate || "" };
    } catch (e) {
      return { status: "error", message: updateError(e) };
    }
  });

  ipcMain.handle("pdfplus:update-download", async (event) => {
    if (!fromApp(event)) return { status: "error", message: "not allowed" };
    const u = getUpdater();
    const progress = (p) => {
      if (!event.sender.isDestroyed()) event.sender.send("pdfplus:update-progress", Math.floor((p && p.percent) || 0));
    };
    u.on("download-progress", progress);
    try {
      await u.downloadUpdate();
      return { status: "downloaded" };
    } catch (e) {
      return { status: "error", message: updateError(e) };
    } finally {
      u.removeListener("download-progress", progress);
    }
  });

  // Closes every window, installs without the installer's own window, and
  // opens PDF+ again. Unsaved changes are asked about HERE, once for every
  // window, and before anything starts: quitAndInstall runs the installer
  // first and closes the windows after, so a Cancel on a window's own
  // question came too late to stop it. On Cancel nothing has happened, and
  // the update installs when PDF+ next closes. → whether it is going ahead
  ipcMain.handle("pdfplus:update-install", async (event) => {
    if (!fromApp(event) || !updater || installingUpdate) return false;
    if (await anythingUnsaved()) {
      const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
        type: "warning",
        buttons: ["Restart without saving", "Cancel"],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
        title: APP_NAME,
        message: "Some documents have changes that are not saved.",
        detail: "Restart PDF+ to install the update anyway? The changes will be lost.",
      });
      if (response !== 0) return false;
    }
    installingUpdate = true;
    setTimeout(() => { installingUpdate = false; }, 8000); // still open by then: it did not start
    setImmediate(() => updater.quitAndInstall(true, true));
    return true;
  });
}

// ---- App files and restarting (Home) ----------------------------------------

/** Whether any window has a document with unsaved changes: in a tab, or in a
 *  frame inside one (a PDF open in the text reader's PDF mode, or beside
 *  another), which the reader's own flag does not count. */
async function anythingUnsaved() {
  const probe = `(function unsaved(w) {
    try {
      if ((w.__pdfViewerHasUnsaved && w.__pdfViewerHasUnsaved()) || (w.__textReaderHasUnsaved && w.__textReaderHasUnsaved())) return true;
    } catch { /* not ready */ }
    try { return [...w.document.querySelectorAll("iframe")].some((f) => unsaved(f.contentWindow)); } catch { return false; }
  })(window)`;
  for (const win of BrowserWindow.getAllWindows()) {
    try { if (await win.webContents.executeJavaScript(probe)) return true; } catch { /* not a shell */ }
  }
  return false;
}

function registerSourceIpc() {
  ipcMain.handle("pdfplus:source", (event) => (fromApp(event) ? sourceInfo() : null));

  ipcMain.handle("pdfplus:source-choose", async (event) => {
    if (!fromApp(event)) return null;
    const win = BrowserWindow.fromWebContents(event.sender);
    const r = await dialog.showOpenDialog(win, {
      title: "Choose your copy of the pdf-viewer repository",
      buttonLabel: "Use this folder",
      properties: ["openDirectory"],
    });
    if (r.canceled || !r.filePaths || !r.filePaths[0]) return { ...sourceInfo(), canceled: true };
    const dir = r.filePaths[0];
    const problem = folderProblem(dir);
    if (problem) return { ...sourceInfo(), refused: `${dir} cannot be used: ${problem}.` };
    settings.appFolder = dir;
    saveSettings();
    return sourceInfo();
  });

  ipcMain.handle("pdfplus:source-builtin", (event) => {
    if (!fromApp(event)) return null;
    delete settings.appFolder;
    saveSettings();
    return sourceInfo();
  });

  // Restart, to take the new setting or a git pull. Not over unsaved work:
  // a relaunch cannot be called off once asked for, so the windows are asked
  // first and nothing happens while a document has changes.
  ipcMain.handle("pdfplus:restart", async (event) => {
    if (!fromApp(event)) return { ok: false };
    if (await anythingUnsaved()) return { ok: false, why: "unsaved" };
    app.relaunch();
    app.exit(0);
    return { ok: true };
  });
}

// ---- Text blocks ------------------------------------------------------------
//
// The owner's standard paragraphs with their blanks filled in
// (viewer/snippets.js; the owner, 2026-12-13, of where they go: "Both Word
// and the Claude chat"). So the picker is a window of PDF+'s that comes up
// over whatever program is in front, on one key, and hands the filled block
// to that program:
//
//   BLOCKS_KEY (a system-wide shortcut, while PDF+ runs) or Home's Text
//   blocks button opens the picker (viewer/snippets.html), small, on top, on
//   the screen the pointer is on. Insert copies the block (plain text, and
//   HTML for Word's italics and paragraphs), puts the picker away so the
//   program that was in front is in front again, and presses Ctrl+V there.
//
// Both can be switched off in the picker's Settings (settings.json's
// blocksKey and blocksPaste, each on unless false): with the key off the
// button on Home still opens it, and with pasting off Insert copies and the
// owner presses Ctrl+V. Pasting is Windows only: the keypress is sent by
// Windows' own script host, since Electron cannot type into another program.
// The picker is made new each time and destroyed when put away, so a hidden
// one never keeps PDF+ running after its last document window closes.

const BLOCKS_KEY = "Control+Alt+B";
const BLOCKS_KEY_NAME = "Ctrl+Alt+B";
// The tentative skeletons (viewer/snippets.js, "Tentative skeletons"): the
// same picker, opened on the skeletons with the chosen hearing's own first.
const SKELETON_KEY = "Control+Alt+T";
const SKELETON_KEY_NAME = "Ctrl+Alt+T";
const BLOCKS_PAGE = `${ORIGIN}/viewer/snippets.html`;
let blocksWin = null;
let blocksKeyWorks = false;

/** Every window but the picker: the ones a document can be opened in. */
function documentWindows() {
  return BrowserWindow.getAllWindows().filter((w) => w !== blocksWin && w !== checkWin && w !== guideWin && !w.isDestroyed() && !lexisPane.owns(w.webContents));
}

function openBlocks(skeletons = false, find = "") {
  // `find` (a step of the Motion guide): the picker opened on that block.
  const page = skeletons === true ? BLOCKS_PAGE + "#skeleton" : find ? BLOCKS_PAGE + "#find=" + encodeURIComponent(find) : BLOCKS_PAGE;
  if (blocksWin && !blocksWin.isDestroyed()) {
    if (blocksWin.isMinimized()) blocksWin.restore();
    blocksWin.show();
    blocksWin.focus();
    // Only the hash changes, so the page is not loaded again: it turns to
    // the skeletons (snippets-ui.js, atSkeletons).
    if (skeletons === true || find) blocksWin.loadURL(page);
    return;
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(860, area.width - 40), height = Math.min(600, area.height - 40);
  const win = new BrowserWindow(windowOptions({
    width, height, minWidth: 560, minHeight: 380,
    x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 3),
    show: false, alwaysOnTop: true, minimizable: false, maximizable: false, fullscreenable: false,
    title: "Text blocks",
  }));
  blocksWin = win;
  win.on("page-title-updated", (e) => e.preventDefault());
  win.on("closed", () => { if (blocksWin === win) blocksWin = null; });
  win.once("ready-to-show", () => { win.show(); win.focus(); });
  win.loadURL(page);
}

/** The picker put away, so the program that was in front is in front again. */
function putBlocksAway() {
  const win = blocksWin;
  if (!win || win.isDestroyed()) return;
  // Windows hands the front to the window behind when one is minimized; a
  // window merely hidden can leave the front with PDF+'s own window.
  if (process.platform === "win32") { win.setMinimizable(true); win.minimize(); }
  win.hide();
  if (process.platform === "darwin") app.hide();
  setTimeout(() => { if (!win.isDestroyed()) win.destroy(); }, 50);
}

/** Ctrl+V pressed in the program in front (Windows). Resolves whether it was sent. */
function pressPaste() {
  if (process.platform !== "win32") return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    const end = (ok) => { if (!done) { done = true; resolve(ok); } };
    try {
      const exe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      // The pause lets the picker go and the key that pressed Insert come up.
      const child = require("node:child_process").spawn(exe, ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command",
        "Start-Sleep -Milliseconds 150; (New-Object -ComObject WScript.Shell).SendKeys('^v')"], { stdio: "ignore", windowsHide: true });
      child.on("error", () => end(false));
      child.on("exit", (code) => end(code === 0));
      setTimeout(() => end(false), 8000);
    } catch { end(false); }
  });
}

function blocksSettings() {
  return {
    key: BLOCKS_KEY_NAME,
    skeletonKey: SKELETON_KEY_NAME,
    keyOn: settings.blocksKey !== false,
    keyWorks: blocksKeyWorks,
    paste: settings.blocksPaste !== false && process.platform === "win32",
    canPaste: process.platform === "win32",
  };
}

function applyBlocksKey() {
  try { globalShortcut.unregister(BLOCKS_KEY); } catch { /* none held */ }
  try { globalShortcut.unregister(SKELETON_KEY); } catch { /* none held */ }
  blocksKeyWorks = false;
  if (settings.blocksKey === false) return;
  try { blocksKeyWorks = globalShortcut.register(BLOCKS_KEY, () => openBlocks()); } catch { blocksKeyWorks = false; }
  // The one switch covers both keys. The skeleton key held by another
  // program is not said: the skeletons are in the picker either way.
  try { globalShortcut.register(SKELETON_KEY, () => openBlocks(true)); } catch { /* the picker still lists them */ }
}

function registerBlocksIpc() {
  ipcMain.handle("pdfplus:blocks-open", (event, find) => { if (fromApp(event)) openBlocks(false, typeof find === "string" ? find.slice(0, 120) : ""); return true; });
  ipcMain.handle("pdfplus:blocks-close", (event) => {
    if (fromApp(event) && blocksWin && !blocksWin.isDestroyed() && event.sender === blocksWin.webContents) blocksWin.destroy();
    return true;
  });
  ipcMain.handle("pdfplus:blocks-settings", (event) => (fromApp(event) ? blocksSettings() : null));
  ipcMain.handle("pdfplus:blocks-set", (event, p) => {
    if (!fromApp(event)) return null;
    if (p && typeof p.keyOn === "boolean") settings.blocksKey = p.keyOn;
    if (p && typeof p.paste === "boolean") settings.blocksPaste = p.paste;
    try { saveSettings(); } catch { /* kept for this run */ }
    applyBlocksKey();
    return blocksSettings();
  });
  // The filled block, copied; and, from the picker itself, pasted into the
  // program it came up over. Only the picker is put away and only it pastes:
  // any other page of the app gets a copy and nothing more.
  ipcMain.handle("pdfplus:blocks-insert", async (event, p) => {
    if (!fromApp(event)) return { copied: false, pasted: false };
    const text = String((p && p.text) || "").slice(0, 200000);
    const html = String((p && p.html) || "").slice(0, 400000);
    if (!text) return { copied: false, pasted: false };
    // Electron 45's clipboard is the web's: items by MIME type, written
    // together. A copy that fails is said, and the page makes its own.
    try { await clipboard.write([new ClipboardItem(html ? { "text/plain": text, "text/html": html } : { "text/plain": text })]); }
    catch { return { copied: false, pasted: false }; }
    const fromPicker = !!blocksWin && !blocksWin.isDestroyed() && event.sender === blocksWin.webContents;
    if (!(p && p.paste) || !fromPicker || !blocksSettings().paste) return { copied: true, pasted: false };
    // The Motion guide's window, where it is showing, steps aside for the
    // paste: the picker was opened from it or over it, and Windows would
    // hand the front to it, not to the draft.
    const aside = guideStepAside();
    putBlocksAway();
    pressPaste().then(aside, aside);
    return { copied: true, pasted: true };
  });
}

// ---- Motion guide --------------------------------------------------------------
//
// The steps of working up one kind of motion, ticked off for a hearing
// (viewer/motion-guide.js; the owner, 2026-12-13). A window of its own
// (viewer/motion-guide.html), at the right edge of the screen the
// pointer is on, opened by GUIDE_KEY (system-wide, while PDF+ runs) or Home's
// Motion guide button; the key pressed again brings it to the front. It stays
// open beside the draft, so unlike the picker it is not on top unless the
// owner says so (settings.json's guideOnTop; guideKey is the key, on unless
// false; both in the window's Settings). It is not a document window, and it
// closes with the last of those.
//
// A step's text block is the picker's to insert (pdfplus:blocks-open with the
// block's short name). The picker pastes into the program that takes the
// front when it is put away, and this window, clicked a moment before, would
// be that program: so for the paste it is minimized and then shown again
// without being made active (guideStepAside).

const GUIDE_KEY = "Control+Alt+G";
const GUIDE_KEY_NAME = "Ctrl+Alt+G";
const GUIDE_PAGE = `${ORIGIN}/viewer/motion-guide.html`;
let guideWin = null;
let guideKeyWorks = false;

function openGuide() {
  if (guideWin && !guideWin.isDestroyed()) {
    if (guideWin.isMinimized()) guideWin.restore();
    guideWin.show();
    guideWin.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  // Wide enough for the steps and the side panel of scenarios beside them.
  const width = Math.min(820, area.width - 40), height = Math.min(900, area.height - 40);
  const win = new BrowserWindow(windowOptions({
    width, height, minWidth: 340, minHeight: 320,
    x: Math.round(area.x + area.width - width - 20), y: Math.round(area.y + (area.height - height) / 2),
    show: false, alwaysOnTop: settings.guideOnTop === true, maximizable: false, fullscreenable: false,
    title: "Motion guide",
  }));
  guideWin = win;
  win.on("page-title-updated", (e) => e.preventDefault());
  win.on("closed", () => { if (guideWin === win) guideWin = null; });
  win.once("ready-to-show", () => { win.show(); win.focus(); });
  win.loadURL(GUIDE_PAGE);
}

/** The guide's window out of the way of a paste; returns what puts it back, not in front. */
function guideStepAside() {
  const win = guideWin;
  if (process.platform !== "win32" || !win || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return () => {};
  win.minimize();
  return () => setTimeout(() => { if (!win.isDestroyed() && win.isMinimized()) win.showInactive(); }, 250);
}

function guideSettings() {
  return { key: GUIDE_KEY_NAME, keyOn: settings.guideKey !== false, keyWorks: guideKeyWorks, onTop: settings.guideOnTop === true };
}

function applyGuideKey() {
  try { globalShortcut.unregister(GUIDE_KEY); } catch { /* none held */ }
  guideKeyWorks = false;
  if (settings.guideKey === false) return;
  try { guideKeyWorks = globalShortcut.register(GUIDE_KEY, openGuide); } catch { guideKeyWorks = false; }
}

function registerGuideIpc() {
  const fromGuide = (event) => fromApp(event) && !!guideWin && !guideWin.isDestroyed() && event.sender === guideWin.webContents;
  ipcMain.handle("pdfplus:guide-open", (event) => { if (fromApp(event)) openGuide(); return true; });
  ipcMain.handle("pdfplus:guide-close", (event) => { if (fromGuide(event)) guideWin.destroy(); return true; });
  ipcMain.handle("pdfplus:guide-settings", (event) => (fromApp(event) ? guideSettings() : null));
  ipcMain.handle("pdfplus:guide-set", (event, p) => {
    if (!fromApp(event)) return null;
    if (p && typeof p.keyOn === "boolean") settings.guideKey = p.keyOn;
    if (p && typeof p.onTop === "boolean") {
      settings.guideOnTop = p.onTop;
      if (guideWin && !guideWin.isDestroyed()) guideWin.setAlwaysOnTop(p.onTop);
    }
    try { saveSettings(); } catch { /* kept for this run */ }
    applyGuideKey();
    return guideSettings();
  });
}

// ---- Leftover check ----------------------------------------------------------
//
// What a draft still holds that was meant to come out: an unfilled blank,
// "[ ]", [DATE CHECK], TK, XX (viewer/markers.js; the owner, 2026-12-13). He
// drafts in Word and in the Claude chat, and PDF+ can read neither, so the
// draft is what he copied there:
//
//   CHECK_KEY (system-wide, while PDF+ runs) or Home's Leftover check button
//   opens the window (viewer/markers.html), narrow, on top, at the right edge
//   of the screen the pointer is on, and the window reads the clipboard
//   (pdfplus:check-read: its text, and its HTML, where Word says what is
//   highlighted). The key pressed again brings the window to the front, and
//   the window reads again whenever it comes to the front.
//
// PDF+ presses no key in the other program: a Ctrl+A sent to Word would
// leave the whole draft selected under the owner's next keystroke. The
// clipboard is read only for this window and only when it asks; nothing of
// the draft is written anywhere. The key is a setting (settings.json's
// checkKey, on unless false; the window's Settings). The window is not a
// document window, and it closes with the last of those, so it never keeps
// PDF+ running by itself.

const CHECK_KEY = "Control+Alt+J";
const CHECK_KEY_NAME = "Ctrl+Alt+J";
const CHECK_PAGE = `${ORIGIN}/viewer/markers.html`;
let checkWin = null;
let checkKeyWorks = false;

function openCheck() {
  if (checkWin && !checkWin.isDestroyed()) {
    if (checkWin.isMinimized()) checkWin.restore();
    checkWin.show();
    checkWin.focus();
    // Already in front, it gets no focus event of its own to read again on.
    checkWin.webContents.executeJavaScript("window.dispatchEvent(new Event('focus'))").catch(() => {});
    return;
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(480, area.width - 40), height = Math.min(760, area.height - 40);
  const win = new BrowserWindow(windowOptions({
    width, height, minWidth: 360, minHeight: 320,
    x: Math.round(area.x + area.width - width - 20), y: Math.round(area.y + (area.height - height) / 2),
    show: false, alwaysOnTop: true, maximizable: false, fullscreenable: false,
    title: "Leftover check",
  }));
  checkWin = win;
  win.on("page-title-updated", (e) => e.preventDefault());
  win.on("closed", () => { if (checkWin === win) checkWin = null; });
  win.once("ready-to-show", () => { win.show(); win.focus(); });
  win.loadURL(CHECK_PAGE);
}

function checkSettings() {
  return { key: CHECK_KEY_NAME, keyOn: settings.checkKey !== false, keyWorks: checkKeyWorks };
}

function applyCheckKey() {
  try { globalShortcut.unregister(CHECK_KEY); } catch { /* none held */ }
  checkKeyWorks = false;
  if (settings.checkKey === false) return;
  try { checkKeyWorks = globalShortcut.register(CHECK_KEY, openCheck); } catch { checkKeyWorks = false; }
}

function registerCheckIpc() {
  const fromCheck = (event) => fromApp(event) && !!checkWin && !checkWin.isDestroyed() && event.sender === checkWin.webContents;
  ipcMain.handle("pdfplus:check-open", (event) => { if (fromApp(event)) openCheck(); return true; });
  ipcMain.handle("pdfplus:check-close", (event) => { if (fromCheck(event)) checkWin.destroy(); return true; });
  ipcMain.handle("pdfplus:check-settings", (event) => (fromApp(event) ? checkSettings() : null));
  ipcMain.handle("pdfplus:check-set", (event, p) => {
    if (!fromApp(event)) return null;
    if (p && typeof p.keyOn === "boolean") settings.checkKey = p.keyOn;
    try { saveSettings(); } catch { /* kept for this run */ }
    applyCheckKey();
    return checkSettings();
  });
  // The clipboard, for the check window alone: no other page of the app is
  // handed what the owner copied.
  ipcMain.handle("pdfplus:check-read", async (event) => {
    if (!fromCheck(event)) return null;
    let text = "", html = "";
    try { text = String((await clipboard.readText()) || "").slice(0, 2000000); } catch { text = ""; }
    try {
      for (const it of await clipboard.read()) {
        if (!it.types.includes("text/html")) continue;
        const b = await it.getType("text/html");
        html = (typeof b === "string" ? b : await b.text()).slice(0, 6000000);
      }
    } catch { html = ""; }
    return { text, html };
  });
  // A find's words, for Word's Find.
  ipcMain.handle("pdfplus:check-copy", async (event, t) => {
    if (!fromCheck(event)) return false;
    const text = String(t || "").slice(0, 2000);
    if (!text) return false;
    try { await clipboard.write([new ClipboardItem({ "text/plain": text })]); return true; } catch { return false; }
  });
}

// ---- Start ------------------------------------------------------------------

function lockDownSession(ses) {
  // No network: the app's own files, and URLs the page made from its own data.
  ses.webRequest.onBeforeRequest((details, cb) => {
    const u = details.url;
    const ok = isAppUrl(u) || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("devtools:");
    cb({ cancel: !ok });
  });
  // Files: yes, as the PWA's user always answers (open, save, a case folder).
  // Clipboard: copying, and the viewer's own paste. Nothing else is asked
  // for, but for the reader's screenshot (below).
  const allowed = new Set(["fileSystem", "clipboard-sanitized-write", "clipboard-read", "fullscreen"]);
  ses.setPermissionCheckHandler((_wc, permission, origin) => allowed.has(permission) && isAppUrl(String(origin || "").replace(/\/?$/, "/")));
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    const from = (details && details.requestingUrl) || (wc && wc.getURL()) || "";
    // A folder the user lets the app read: its place, for Home's Word
    // button, which is handed the folder's files without one (wordDocAt).
    if (permission === "fileSystem" && details && typeof details.filePath === "string" && isAppUrl(from)) {
      rememberFolder(details.isDirectory ? details.filePath : path.dirname(details.filePath));
    }
    // A screen share (getDisplayMedia) asks for "display-capture" (Electron
    // 45 on; "media" before it); setDisplayMediaRequestHandler then gives it
    // the app's own window, with no sound, and nothing else. A camera or a
    // microphone ("media") is refused.
    const share = permission === "display-capture";
    cb((allowed.has(permission) || share) && isAppUrl(from));
  });

  // The text reader's 📷 Screenshot asks for a screen share of its own tab
  // (getDisplayMedia, text-reader.js shareThisTab), which is how a hosted
  // page gets a picture of itself. Here it gets its own window, without the
  // share picker, and nothing else: no other window, no screen, no sound.
  ses.setDisplayMediaRequestHandler((request, callback) => {
    const frame = request.frame;
    if (!frame || !isAppUrl(frame.url) || !request.videoRequested) return callback(null);
    callback({ video: frame.top || frame });
  });

  // A FOLDER CHROMIUM HOLDS BACK. Picking Downloads, the Desktop, Documents
  // or the home folder ITSELF is restricted (a folder inside one is not),
  // and Electron asks the app what to do (file-system-access-restricted).
  // Nobody listened, so the answer never came: the page's dialog call waited
  // for ever, with no dialog on screen, and every later click was refused as
  // "File picker already active". Downloads is let through, for Home's Case
  // folders list (pwa/app-web.js), which lists it and opens the folders in
  // it; any other is said, with the dialog offered again, as Chrome does.
  ses.on("file-system-access-restricted", async (_e, details, callback) => {
    if (!isAppUrl(String(details.origin || "").replace(/\/?$/, "/"))) { callback("deny"); return; }
    if (details.isDirectory && pathKey(details.path) === pathKey(app.getPath("downloads"))) { callback("allow"); return; }
    const parent = details.webContents ? BrowserWindow.fromWebContents(details.webContents) : null;
    const opts = {
      type: "warning",
      buttons: ["Choose another", "Cancel"],
      defaultId: 0,
      cancelId: 1,
      message: `PDF+ can't open “${path.basename(details.path) || details.path}”.`,
      detail: "It holds system files. Choose a folder inside it instead.",
    };
    try {
      const { response } = parent ? await dialog.showMessageBox(parent, opts) : await dialog.showMessageBox(opts);
      callback(response === 0 ? "tryAgain" : "deny");
    } catch { callback("deny"); }
  });

  // A download (the screenshot's PNG; a file saved where there is no save
  // picker) goes into Downloads with no question, as Chrome's do, under a
  // name of its own: "name (1).png" beside a "name.png" already there.
  ses.on("will-download", (_e, item) => {
    item.setSavePath(freeName(app.getPath("downloads"), item.getFilename() || "download"));
  });
}

function freeName(dir, name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  for (let i = 0; ; i++) {
    const p = path.join(dir, i ? `${stem} (${i})${ext}` : name);
    if (!fs.existsSync(p)) return p;
  }
}

function start() {
  if (process.platform === "win32") app.setAppUserModelId("com.zrcoderre.pdfplus");
  Menu.setApplicationMenu(null);

  app.on("second-instance", (_e, argv, cwd) => {
    const files = filesFromArgv(argv, cwd);
    if (files.length) deliverFiles(files);
    else {
      const win = (lastWindow && !lastWindow.isDestroyed() && lastWindow) || documentWindows()[0];
      if (win) { if (win.isMinimized()) win.restore(); win.focus(); } else createWindow();
    }
  });

  // The Lexis pane's page keeps rules of its own (lexis-pane.js, guard).
  app.on("web-contents-created", (_e, contents) => { if (!lexisPane.owns(contents)) guardContents(contents); });
  app.on("window-all-closed", () => app.quit());
  // The Leftover check and Motion guide windows go with the last document window.
  app.on("browser-window-created", (_e, w) => w.on("closed", () => {
    if (checkWin && !checkWin.isDestroyed() && !documentWindows().length) checkWin.destroy();
    if (guideWin && !guideWin.isDestroyed() && !documentWindows().length) guideWin.destroy();
  }));
  app.on("will-quit", () => { try { globalShortcut.unregisterAll(); } catch { /* none held */ } });

  app.whenReady().then(() => {
    loadGrants();
    loadSettings();
    source = decideSource();
    lockDownSession(session.defaultSession);
    protocol.handle(SCHEME, serve);
    registerIpc();
    registerUpdateIpc();
    registerSourceIpc();
    registerBlocksIpc();
    applyBlocksKey();
    registerCheckIpc();
    applyCheckKey();
    registerGuideIpc();
    lexisPane.registerIpc();
    applyGuideKey();
    const first = filesFromArgv(process.argv, process.cwd());
    for (const p of first) grant(p);
    pending.push(...first.map((p) => ({ path: p, name: path.basename(p) })));
    createWindow();
  });
}
