// Browser test for PDF+, the desktop app (desktop/): the PWA's shell and the
// viewer running in Electron, served from inside the app, with no network.
// A PDF handed over on the command line (as Windows does for Open with and a
// double-click) opens in a tab, takes a sticky note, and Save writes it back
// into the same file; it is in Home's Recent list and opens again from there
// (a stored PathFileHandle given its methods back); the toolbar rename renames
// the file on disk, never over another; a second launch hands its
// file to the running window and exits; a text export opens in the text
// reader; the bridge reads and writes no file it was not given; nothing is
// fetched from the network; Westlaw links go to the browser at once, other
// links only after asking, and PDF-Linker's pdf-linker: link to PDF-Linker; a tab moved to a new window takes its file
// along and saves there; OCR runs under the Content-Security-Policy; closing
// a window with unsaved changes asks; the text reader's screenshot lands in
// Downloads; Home's update button reports up to date, then shows a newer
// release with its notes and downloads it (from a stand-in for GitHub's
// releases, never installed); file dialogs start where the last one finished,
// across restarts; the app's files can come from a checkout
// chosen on Home (a wrong folder refused, Restart held over unsaved work,
// the folder's files run from the next start, a pull taken up at the start
// after, a broken folder falling back to PDF+'s own); and no page logs an
// error or a CSP refusal.
//
// Run: node test-desktop.mjs   (from the repo root; on Linux with no display
//                               it runs itself again under xvfb-run)
//
// Needs Playwright (/opt/node-tools, or PLAYWRIGHT_MODULE) and Electron
// installed in desktop/ (cd desktop && npm install); exits 0 with SKIP where
// either is missing (1 where PDFPLUS_REQUIRE_TEST is set, as in CI).

import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP = path.join(REPO, "desktop");
const PW = process.env.PLAYWRIGHT_MODULE || "/opt/node-tools/node_modules/playwright/index.mjs";

// CI sets PDFPLUS_REQUIRE_TEST: there a missing piece is a failure, not a skip.
function skip(why) { console.log(`SKIP: ${why}`); process.exit(process.env.PDFPLUS_REQUIRE_TEST ? 1 : 0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
let ELECTRON;
try { ELECTRON = createRequire(path.join(DESKTOP, "package.json"))("electron"); } catch { skip("Electron is not installed: cd desktop && npm install"); }
if (typeof ELECTRON !== "string" || !fs.existsSync(ELECTRON)) skip("Electron's binary is not installed in desktop/node_modules");

// A window is maximized by the window manager on Linux, and xvfb-run starts
// none: where openbox is installed it is started on the display first
// (PDFPLUS_WM), else the one check that needs it says so and is passed over.
const hasOpenbox = process.platform === "linux" && spawnSync("sh", ["-c", "command -v openbox"]).status === 0;
if (process.platform === "linux" && !process.env.DISPLAY && !process.env.PDFPLUS_UNDER_XVFB) {
  const args = hasOpenbox
    ? ["-a", "sh", "-c", 'openbox >/dev/null 2>&1 & sleep 1; exec "$@"', "sh", process.execPath, ...process.argv.slice(1)]
    : ["-a", process.execPath, ...process.argv.slice(1)];
  const r = spawnSync("xvfb-run", args, {
    stdio: "inherit", env: { ...process.env, PDFPLUS_UNDER_XVFB: "1", ...(hasOpenbox ? { PDFPLUS_WM: "1" } : {}) },
  });
  if (r.error) skip("no display, and xvfb-run is not installed");
  process.exit(r.status ?? 1);
}

const { _electron: electron } = await import(pathToFileURL(PW).href);
const { PDFDocument, PDFName } = await import(pathToFileURL(path.join(REPO, "viewer/vendor/pdf-lib/pdf-lib.esm.min.js")).href);

/** How many sticky notes (/Text annotations) the first page of a PDF has. */
async function notesIn(bytes) {
  const doc = await PDFDocument.load(bytes);
  const annots = doc.getPage(0).node.Annots();
  let n = 0;
  for (let i = 0; annots && i < annots.size(); i++) {
    const a = annots.lookup(i);
    if (String(a.get(PDFName.of("Subtype"))) === "/Text") n++;
  }
  return n;
}

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
  }
}
const truthy = (label, v) => check(label, !!v, true);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000, step = 100) {
  const t0 = Date.now();
  for (;;) {
    let v;
    try { v = await fn(); } catch { v = undefined; }
    if (v || Date.now() - t0 > ms) return v;
    await sleep(step);
  }
}

// One page with a line of text on it.
function pdfWith(text) {
  const content = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pdfplus-test-"));
const profile = path.join(tmp, "profile");
const files = path.join(tmp, "Case Files");
fs.mkdirSync(files, { recursive: true });
const brief = path.join(files, "Opening Brief.pdf");
const exhibit = path.join(files, "Exhibit B.pdf");
const notes = path.join(files, "Hearing Notes.txt");
const secret = path.join(files, "Not Given.pdf");
fs.writeFileSync(brief, pdfWith("People v. Anderson (1972) 6 Cal.3d 628"));
fs.writeFileSync(exhibit, pdfWith("Exhibit B"));
fs.writeFileSync(notes, "Page 1\n\nThe hearing is set for the morning.\n");
fs.writeFileSync(secret, pdfWith("Never handed to the app"));

const downloads = path.join(tmp, "Downloads");
fs.mkdirSync(downloads);

// A stand-in for the GitHub releases the update button reads: latest.yml
// (latest-linux.yml for the Linux build of the updater) naming an installer
// and its SHA-512, and the installer, here a few bytes that are never run.
const CURRENT = JSON.parse(fs.readFileSync(path.join(DESKTOP, "package.json"), "utf8")).version;
const release = { version: CURRENT, notes: "" };
const payload = Buffer.from("not really an installer\n".repeat(4000));
const served = [];
function latestYml() {
  const file = process.platform === "win32" ? `PDFPlus-Setup-${release.version}.exe` : `PDFPlus-${release.version}.AppImage`;
  const sha512 = crypto.createHash("sha512").update(payload).digest("base64");
  return [
    `version: ${release.version}`,
    "files:",
    `  - url: ${file}`,
    `    sha512: ${sha512}`,
    `    size: ${payload.length}`,
    `path: ${file}`,
    `sha512: ${sha512}`,
    "releaseDate: '2026-10-22T12:00:00.000Z'",
    "releaseNotes: |-",
    ...release.notes.split("\n").map((l) => "  " + l),
    "",
  ].join("\n");
}
const releases = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, "http://x").pathname.slice(1));
  served.push(name);
  if (/^latest(-linux)?\.yml$/.test(name)) { res.writeHead(200, { "content-type": "text/yaml" }); res.end(latestYml()); return; }
  if (/^PDFPlus-.*\.(exe|AppImage)$/.test(name) && name.includes(release.version)) {
    res.writeHead(200, { "content-type": "application/octet-stream", "content-length": payload.length });
    res.end(payload);
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => releases.listen(0, "127.0.0.1", r));
const updateConfig = path.join(tmp, "app-update.yml");
fs.writeFileSync(updateConfig, `provider: generic\nurl: http://127.0.0.1:${releases.address().port}\nupdaterCacheDirName: pdfplus-updater-test\n`);
const fakeAppImage = path.join(tmp, "PDF+.AppImage"); // the Linux updater wants the running AppImage
fs.writeFileSync(fakeAppImage, "");

const ENV = {
  ...process.env,
  PDFPLUS_USER_DATA: profile,
  PDFPLUS_UPDATE_CONFIG: updateConfig,
  // Where the updater keeps a download, out of the real profile's way.
  LOCALAPPDATA: path.join(tmp, "cache"),
  XDG_CACHE_HOME: path.join(tmp, "cache"),
  ...(process.platform === "linux" ? { APPIMAGE: fakeAppImage } : {}),
};
const SWITCHES = process.platform === "linux" ? ["--no-sandbox"] : [];

let app = null;
const log = { errors: [], csp: [] };
function watch(page) {
  // A beforeunload is main.js's to answer (will-prevent-unload), not
  // Playwright's: a listener here keeps Playwright from answering it.
  page.on("dialog", () => {});
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => {
    const t = m.text();
    if (/Content Security Policy|Refused to/i.test(t)) log.csp.push(t);
    // The PWA's service worker is not part of PDF+ (assemble.mjs leaves it out).
    else if (m.type() === "error" && !/sw\.js|ServiceWorker|service worker/i.test(t)) log.errors.push("console: " + t);
  });
}

/** The shell's active tab's frame. */
async function activeFrame(win) {
  const el = await win.waitForSelector("iframe.tab-view.active", { state: "attached", timeout: 15000 });
  return el.contentFrame();
}
const tabLabels = (win) => win.evaluate(() => [...document.querySelectorAll("#tabs .tab .tab-label")].map((e) => e.textContent));

try {
  // ── 1. starts ──────────────────────────────────────────────────────────────
  console.log("1. PDF+ starts with a PDF from the command line, opened in a tab");
  app = await electron.launch({ executablePath: ELECTRON, args: [DESKTOP, ...SWITCHES, brief], cwd: DESKTOP, env: ENV });
  // Links the page opens, and the questions main.js asks, are recorded here
  // instead of reaching the desktop.
  await app.evaluate(({ shell, dialog }) => {
    globalThis.__opened = [];
    globalThis.__asked = [];
    globalThis.__answer = 1; // Cancel
    shell.openExternal = async (u) => { globalThis.__opened.push(u); };
    globalThis.__openedPaths = [];
    shell.openPath = async (p) => { globalThis.__openedPaths.push(p); return ""; };
    dialog.showMessageBox = async (...a) => {
      const o = a.find((x) => x && typeof x === "object" && "buttons" in x);
      globalThis.__asked.push(o ? o.detail || o.message : "");
      return { response: globalThis.__answer };
    };
  });
  const win = await app.firstWindow();
  watch(win);
  await win.waitForLoadState("load");
  check("Home says PDF+", await win.evaluate(() => document.querySelector(".home-hero h1").textContent), "PDF+");
  check("…in IBM Plex Sans, bundled and allowed by the CSP", await win.evaluate(async () => {
    await document.fonts.load('13px "IBM Plex Sans"'); await document.fonts.load('13px "IBM Plex Mono"');
    return [document.fonts.check('13px "IBM Plex Sans"'), document.fonts.check('13px "IBM Plex Mono"'), getComputedStyle(document.body).fontFamily.startsWith('"IBM Plex Sans"')];
  }), [true, true, true]);
  truthy("the PDF opened in a tab", await until(async () => (await tabLabels(win)).length === 1));
  let viewer = await activeFrame(win);
  truthy("…in the viewer", /\/viewer\/viewer\.html$/.test(viewer.url()));
  truthy("…served from inside the app", viewer.url().startsWith("pdfplus://app/"));
  const drawn = await until(() => viewer.evaluate(() => window.__pdfViewerPageCount?.() === 1 && [...document.querySelectorAll("#pages canvas")].some((c) => c.width > 0)), 30000);
  truthy("…and drawn", drawn);
  if (!drawn) {
    // What the viewer saw, for a failure on a CI runner that does not happen here.
    console.log("        state: " + JSON.stringify(await viewer.evaluate(() => ({
      pages: window.__pdfViewerPageCount?.(), canvases: [...document.querySelectorAll("#pages canvas")].map((c) => c.width),
      visibility: document.visibilityState, focus: document.hasFocus(), inner: [innerWidth, innerHeight], scrollY,
    }))) + " window: " + JSON.stringify(await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      return { visible: w.isVisible(), focused: w.isFocused(), minimized: w.isMinimized(), bounds: w.getBounds() };
    })));
  }
  truthy("the window wears the document's name", await until(async () => /— PDF\+$/.test(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()))));
  // Opened from a PDF Windows handed over: the window maximized, in front.
  if (process.platform !== "linux" || !process.env.PDFPLUS_UNDER_XVFB || process.env.PDFPLUS_WM) {
    check("…maximized, visible and in front", await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return [w.isMaximized(), w.isVisible(), w.isFocused()]; }), [true, true, true]);
  } else {
    console.log("  SKIP  …maximized: xvfb-run has no window manager to maximize it (install openbox to check it here)");
    check("…visible and in front", await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return [w.isVisible(), w.isFocused()]; }), [true, true]);
  }

  // ── 2. edit and save in place ─────────────────────────────────────────────
  console.log("2. a sticky note, saved into the same file with no picker");
  {
    const before = fs.readFileSync(brief);
    await viewer.evaluate(() => document.querySelector('[data-tool="note"]').click());
    const page = viewer.locator("#pages > .page-wrapper").first();
    await page.click({ position: { x: 200, y: 260 } });
    await sleep(500);
    await win.keyboard.type("Desktop note");
    await win.keyboard.press("Escape");
    await sleep(300);
    truthy("the note counts as a change", await until(() => viewer.evaluate(() => window.__pdfViewerHasUnsaved())));
    await viewer.evaluate(() => document.getElementById("save-edits").click());
    const saved = await until(() => { const b = fs.readFileSync(brief); return !b.equals(before) && b; });
    truthy("the file on disk was written", saved);
    check("…with the note in it as a PDF annotation", saved ? await notesIn(saved) : 0, 1);
    check("…and nothing left unsaved", await until(() => viewer.evaluate(() => !window.__pdfViewerHasUnsaved())), true);
    const left = fs.readdirSync(files).filter((f) => /pdfplus-tmp/.test(f));
    check("no temporary file left beside it", left, []);
  }

  // ── 3. Recent ─────────────────────────────────────────────────────────────
  console.log("3. Recent: the file is listed at Home and opens again from there");
  {
    await win.evaluate(() => document.querySelector("#tabs .tab .tab-close").click());
    truthy("the tab closed (nothing unsaved, nothing asked)", await until(async () => (await tabLabels(win)).length === 0));
    const names = await until(() => win.evaluate(() => {
      const els = [...document.querySelectorAll("#recent-list .recent-item .ri-name")];
      return els.length ? els.map((e) => e.textContent) : null;
    }));
    check("listed", names, ["Opening Brief.pdf"]);
    await win.evaluate(() => document.querySelector("#recent-list .recent-item").click());
    truthy("opened again from the list", await until(async () => (await tabLabels(win)).length === 1));
    viewer = await activeFrame(win);
    truthy("…drawn", await until(() => viewer.evaluate(() => window.__pdfViewerPageCount?.() === 1)));
    // And its Save still writes through the handle the list gave back.
    const before = fs.readFileSync(brief);
    await viewer.evaluate(() => document.querySelector('[data-tool="note"]').click());
    await viewer.locator("#pages > .page-wrapper").first().click({ position: { x: 260, y: 360 } });
    await sleep(500);
    await win.keyboard.type("Second note");
    await win.keyboard.press("Escape");
    await sleep(300);
    await viewer.evaluate(() => document.getElementById("save-edits").click());
    const saved = await until(() => { const b = fs.readFileSync(brief); return !b.equals(before) && b; });
    check("…and saves into the same file", saved ? await notesIn(saved) : 0, 2);
  }

  // ── 3b. rename ────────────────────────────────────────────────────────────
  // The toolbar's name is the file's: a rename renames the file on disk
  // (it only changed the label before), never over another file, and Recent
  // and Save follow the file to its new name.
  console.log("3b. renaming in the toolbar renames the file on disk");
  {
    const rename = async (to) => {
      await viewer.evaluate(() => document.getElementById("filename").click());
      await viewer.waitForSelector("#filename-input");
      await viewer.fill("#filename-input", to);
      await viewer.press("#filename-input", "Enter");
    };
    const shown = () => viewer.evaluate(() => document.getElementById("filename").textContent);
    const reply = path.join(files, "Reply Brief Final.pdf");

    await rename("Exhibit B");
    check("a name another file has is refused: the label goes back", await until(async () => (await shown()) === "Opening Brief" || null), true);
    check("…both files as they were", [fs.existsSync(brief), fs.readFileSync(exhibit).toString("latin1").includes("Exhibit B")], [true, true]);

    await rename("Reply Brief: Final");
    truthy("the file is renamed on disk (the colon made a space)", await until(() => fs.existsSync(reply) && !fs.existsSync(brief)));
    check("…the toolbar shows the file's name", await until(async () => (await shown()) === "Reply Brief Final" || null), true);
    truthy("…and the tab", await until(async () => (await tabLabels(win)).some((l) => /Reply Brief Final/.test(l))));
    check("…Recent lists it under the new name", await until(() => win.evaluate(() => {
      const n = [...document.querySelectorAll("#recent-list .recent-item .ri-name")].map((e) => e.textContent);
      return n.includes("Reply Brief Final.pdf") && !n.includes("Opening Brief.pdf") ? n.length : null;
    })), 1);
    const before = fs.readFileSync(reply);
    await viewer.evaluate(() => document.querySelector('[data-tool="note"]').click());
    await viewer.locator("#pages > .page-wrapper").first().click({ position: { x: 220, y: 460 } });
    await sleep(500);
    await win.keyboard.type("Renamed note");
    await win.keyboard.press("Escape");
    await sleep(300);
    await viewer.evaluate(() => document.getElementById("save-edits").click());
    const saved = await until(() => { const b = fs.readFileSync(reply); return !b.equals(before) && b; });
    check("…Save writes into the renamed file", saved ? await notesIn(saved) : 0, 3);
    check("…and makes no file under the old name", fs.existsSync(brief), false);

    const bridge = await win.evaluate(async ([p, old]) => {
      const out = {};
      try { await window.pdfplusNative.renameFile(p, "../Elsewhere.pdf"); out.up = "renamed"; } catch { out.up = "refused"; }
      try { await window.pdfplusNative.renameFile(old, "Again.pdf"); out.old = "renamed"; } catch { out.old = "refused"; }
      return out;
    }, [reply, brief]);
    check("the bridge renames only within the folder, and only a file it holds", bridge, { up: "refused", old: "refused" });

    await rename("Opening Brief");
    truthy("renamed back", await until(() => fs.existsSync(brief) && !fs.existsSync(reply)));
    check("…shown so", await until(async () => (await shown()) === "Opening Brief" || null), true);
  }

  // ── 4. a second launch ────────────────────────────────────────────────────
  console.log("4. a second launch hands its files to the running window and exits");
  {
    const second = spawn(ELECTRON, [DESKTOP, ...SWITCHES, exhibit, notes], { cwd: DESKTOP, env: ENV, stdio: "ignore" });
    const code = await new Promise((resolve) => {
      const t = setTimeout(() => { second.kill(); resolve("still running"); }, 20000);
      second.on("exit", (c) => { clearTimeout(t); resolve(c); });
    });
    check("the second process exited", code, 0);
    const labels = await until(async () => { const l = await tabLabels(win); return l.length === 3 && l; });
    console.log("        tabs: " + JSON.stringify(labels));
    check("both files are tabs in the running window", labels && labels.length, 3);
    check("…still one window", await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
    truthy("the text export is in the text reader, and the reader has it", await until(async () => {
      for (const f of win.frames()) {
        if (!/\/viewer\/text-reader\.html$/.test(f.url())) continue;
        if (/hearing is set/.test(await f.evaluate(() => document.body.innerText))) return true;
      }
      return false;
    }));
  }

  // ── 5. the bridge ─────────────────────────────────────────────────────────
  console.log("5. the bridge reads and writes only files PDF+ was given");
  {
    const r = await win.evaluate(async (p) => {
      const out = {};
      try { await window.pdfplusNative.readFile(p); out.read = "read"; } catch (e) { out.read = "refused"; }
      try { await window.pdfplusNative.writeFile(p, new Uint8Array([1, 2, 3])); out.write = "written"; } catch (e) { out.write = "refused"; }
      try { await window.pdfplusNative.readFile("relative.pdf"); out.relative = "read"; } catch (e) { out.relative = "refused"; }
      return out;
    }, secret);
    check("a file it was not given", r, { read: "refused", write: "refused", relative: "refused" });
    check("…left as it was", fs.readFileSync(secret).toString("latin1").includes("Never handed to the app"), true);
    // Home's time per case (viewer/case-time.js) asks whether someone is at the computer.
    const act = await win.evaluate(() => window.pdfplusNative.activity());
    check("the bridge says how long the computer has sat idle, and whether the window is minimized", [typeof act.idle, act.idle >= 0, act.locked, act.minimized], ["number", true, false, false]);
    const node = await win.evaluate(() => [typeof require, typeof process].join(","));
    check("no Node in the page", node, "undefined,undefined");
  }
  {
    // Home's Word button: the bridge hands a Word document of a case folder
    // to the program Windows opens it with (shell.openPath, kept here), and
    // nothing else: not a program, not Word's lock file.
    const caseDir = path.join(tmp, "Word Case");
    fs.mkdirSync(caseDir, { recursive: true });
    const names = ["Opposition draft.docx", "~$position draft.docx", "Setup.exe"];
    for (const n of names) fs.writeFileSync(path.join(caseDir, n), "PK stand-in");
    await win.evaluate(() => {
      const i = document.createElement("input");
      i.type = "file"; i.multiple = true; i.id = "word-test-input"; i.hidden = true;
      document.body.appendChild(i);
    });
    await win.setInputFiles("#word-test-input", names.map((n) => path.join(caseDir, n)));
    const got = await win.evaluate(async () => {
      const out = {};
      for (const f of document.getElementById("word-test-input").files) {
        try { await window.pdfplusNative.openDocument(f); out[f.name] = "opened"; } catch { out[f.name] = "refused"; }
      }
      try { await window.pdfplusNative.openDocument(new File(["x"], "Made up.docx")); out.unbacked = "opened"; } catch { out.unbacked = "refused"; }
      document.getElementById("word-test-input").remove();
      return out;
    });
    check("Word documents only: a .docx opens, a lock file, a program and a file with no path do not", got,
      { "Opposition draft.docx": "opened", "~$position draft.docx": "refused", "Setup.exe": "refused", unbacked: "refused" });
    check("…handed to the desktop by its own path", await app.evaluate(() => globalThis.__openedPaths.slice()), [path.join(caseDir, "Opposition draft.docx")]);
  }
  {
    // …and as Home reads it: a File from the folder's handle carries no
    // path, so the page says where the folder may be (its launcher's
    // folder, its place under Downloads), and the desktop opens it there
    // only where the document is that same File by name, size and time.
    const caseDir = path.join(tmp, "Word Case");
    const doc = path.join(caseDir, "Opposition draft.docx");
    const st = fs.statSync(doc);
    const dlDir = path.join(tmp, "Downloads");
    fs.mkdirSync(path.join(dlDir, "Word Case"), { recursive: true });
    fs.copyFileSync(doc, path.join(dlDir, "Word Case", "Opposition draft.docx"));
    fs.utimesSync(path.join(dlDir, "Word Case", "Opposition draft.docx"), st.atime, st.mtime);
    await app.evaluate(({ app: a }, d) => { a.setPath("downloads", d); globalThis.__openedPaths.length = 0; }, dlDir);
    const got = await win.evaluate(async ({ dir, mtime }) => {
      const out = {};
      const same = () => new File(["PK stand-in"], "Opposition draft.docx", { lastModified: mtime });
      const tryOpen = async (f, where) => { try { await window.pdfplusNative.openDocument(f, where); return "opened"; } catch (e) { return String(e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, ""); } };
      out.launcher = await tryOpen(same(), { folders: [dir] });
      out.downloads = await tryOpen(same(), { downloads: ["Word Case"] });
      out.nowhere = await tryOpen(same(), {});
      out.otherFile = await tryOpen(new File(["something else"], "Opposition draft.docx", { lastModified: mtime }), { folders: [dir] });
      out.climb = await tryOpen(same(), { downloads: ["..", "Word Case"] });
      return out;
    }, { dir: caseDir, mtime: st.mtimeMs });
    check("a File with no path opens where the page says its folder is, and only as itself", {
      launcher: got.launcher, downloads: got.downloads,
      nowhere: /could not find/.test(got.nowhere), otherFile: /could not find/.test(got.otherFile), climb: /could not find/.test(got.climb),
    }, { launcher: "opened", downloads: "opened", nowhere: true, otherFile: true, climb: true });
    check("…handed to the desktop by the places that hold it", await app.evaluate(() => globalThis.__openedPaths.slice()),
      [doc, path.join(dlDir, "Word Case", "Opposition draft.docx")]);
    fs.rmSync(path.join(dlDir, "Word Case"), { recursive: true, force: true });
  }
  {
    // …and with nothing but the folder's name (Home not linked to
    // Downloads, no launcher): found by name under Downloads, a subfolder
    // deep, and remembered for the next click.
    const doc = path.join(tmp, "Word Case", "Opposition draft.docx");
    const st = fs.statSync(doc);
    const dlDir = path.join(tmp, "Downloads");
    const deep = path.join(dlDir, "November", "Word Case Two");
    fs.mkdirSync(deep, { recursive: true });
    fs.copyFileSync(doc, path.join(deep, "Opposition draft.docx"));
    fs.utimesSync(path.join(deep, "Opposition draft.docx"), st.atime, st.mtime);
    await app.evaluate(({ app: a }, d) => { a.setPath("downloads", d); globalThis.__openedPaths.length = 0; }, dlDir);
    const got = await win.evaluate(async ({ mtime }) => {
      const same = () => new File(["PK stand-in"], "Opposition draft.docx", { lastModified: mtime });
      const tryOpen = async (f, where) => { try { await window.pdfplusNative.openDocument(f, where); return "opened"; } catch (e) { return String(e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, ""); } };
      return {
        byName: await tryOpen(same(), { folder: "Word Case Two" }),
        again: await tryOpen(same(), { folder: "Word Case Two" }),
        other: await tryOpen(new File(["something else"], "Opposition draft.docx", { lastModified: mtime }), { folder: "Word Case Two" }),
      };
    }, { mtime: st.mtimeMs });
    check("a folder found by its name under Downloads, a subfolder down, and remembered", {
      byName: got.byName, again: got.again, other: /could not find .*have its name but not its size or time/.test(got.other),
    }, { byName: "opened", again: "opened", other: true });
    const ud = await app.evaluate(({ app: a }) => a.getPath("userData"));
    let known = false;
    try { known = JSON.parse(fs.readFileSync(path.join(ud, "known-folders.json"), "utf8")).some((x) => x.endsWith("Word Case Two")); } catch { known = false; }
    check("…remembered in the app's own data", known, true);
    fs.rmSync(path.join(dlDir, "November"), { recursive: true, force: true });
  }

  // ── 6. no network ─────────────────────────────────────────────────────────
  console.log("6. nothing is fetched from the network");
  {
    viewer = null;
    for (const f of win.frames()) if (/viewer\.html$/.test(f.url())) viewer = f;
    const r = await viewer.evaluate(async () => {
      const out = {};
      try { await fetch("https://example.com/"); out.web = "fetched"; } catch { out.web = "blocked"; }
      try { await fetch("http://127.0.0.1:9/"); out.local = "fetched"; } catch { out.local = "blocked"; }
      try { out.own = (await fetch("viewer.html")).ok ? "fetched" : "failed"; } catch { out.own = "blocked"; }
      return out;
    });
    check("the web and the local network are out of reach; the app's own files are not", r, { web: "blocked", local: "blocked", own: "fetched" });
    log.csp.length = 0; // those two refusals were the point
    const viaMain = await app.evaluate(async ({ BrowserWindow }) => {
      // Past the page's Content-Security-Policy: the session refuses it too.
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      return new Promise((resolve) => {
        wc.session.webRequest; // (the filter is installed in main.js)
        const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
        w.webContents.on("did-fail-load", (_e, code) => { resolve(code); w.destroy(); });
        w.webContents.on("did-finish-load", () => { resolve("loaded"); w.destroy(); });
        w.loadURL("https://example.com/").catch(() => {});
      });
    });
    check("a window sent to the web loads nothing", viaMain === "loaded" ? "loaded" : "refused", "refused");
  }

  // ── 7. links ──────────────────────────────────────────────────────────────
  console.log("7. links go to the default browser: Westlaw at once, others after asking");
  {
    const r = await viewer.evaluate(() => {
      const w1 = window.open("https://1.next.westlaw.com/Search/Results.html?query=6+Cal.3d+628", "_blank");
      const w2 = window.open("https://example.com/somewhere", "_blank");
      const w3 = window.open("file:///etc/hosts", "_blank");
      return [!!w1, !!w2, !!w3];
    });
    check("window.open answers as a browser does (file: refused)", r, [true, true, false]);
    await sleep(800);
    const main = await app.evaluate(() => ({ opened: globalThis.__opened.slice(), asked: globalThis.__asked.slice() }));
    check("Westlaw opened without a question", main.opened, ["https://1.next.westlaw.com/Search/Results.html?query=6+Cal.3d+628"]);
    check("the other link was asked about, and Cancel kept it closed", main.asked, ["https://example.com/somewhere"]);
    await app.evaluate(() => { globalThis.__answer = 0; globalThis.__opened.length = 0; globalThis.__asked.length = 0; });
    await viewer.evaluate(() => {
      const a = document.createElement("a");
      a.href = "https://example.org/followed";
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
    await sleep(800);
    const after = await app.evaluate(() => ({ opened: globalThis.__opened.slice(), asked: globalThis.__asked.slice() }));
    check("a link followed in place: asked, then opened in the browser", after, { opened: ["https://example.org/followed"], asked: ["https://example.org/followed"] });
    truthy("…and the viewer stayed where it was", /\/viewer\/viewer\.html$/.test(viewer.url()));
    // The text reader's Re-run PDF-Linker opens PDF-Linker's own link as a
    // clicked <a rel="noopener"> (text-reader.js openLink).
    await app.evaluate(() => { globalThis.__answer = 1; globalThis.__opened.length = 0; globalThis.__asked.length = 0; });
    await viewer.evaluate(() => {
      const a = document.createElement("a");
      a.href = "pdf-linker://run?f=QzpcQ2FzZQ&d=Case&n=1234";
      a.rel = "noopener";
      a.hidden = true;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
    await sleep(800);
    check("PDF-Linker's pdf-linker: link goes to PDF-Linker without a question",
      await app.evaluate(() => ({ opened: globalThis.__opened.slice(), asked: globalThis.__asked.slice() })),
      { opened: ["pdf-linker://run?f=QzpcQ2FzZQ&d=Case&n=1234"], asked: [] });
    check("still one window", await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
  }

  // ── 8. a handle sent between windows ─────────────────────────────────────
  console.log("8. a PathFileHandle sent by postMessage or stored keeps its methods");
  {
    const r = await win.evaluate(async () => {
      const got = await new Promise((resolve) => {
        window.addEventListener("message", function on(e) {
          if (!e.data || e.data.type !== "pdfplus-test") return;
          window.removeEventListener("message", on);
          resolve(e.data.items[0].handle);
        });
        const handle = { kind: "file", name: "Opening Brief.pdf", __pdfplusPath: "" };
        window.postMessage({ type: "pdfplus-test", items: [{ handle }] }, location.origin);
      });
      return [typeof got.getFile, typeof got.createWritable, typeof got.isSameEntry];
    });
    check("sent by postMessage", r, ["function", "function", "function"]);
  }

  // ── 9. a tab moved to a window of its own ─────────────────────────────────
  console.log("9. a tab moved to a new window goes with its file, and saves there");
  {
    const opened = app.waitForEvent("window", { timeout: 20000 });
    await win.evaluate(() => {
      const tab = [...document.querySelectorAll("#tabs .tab")].find((t) => /Opening Brief/.test(t.textContent));
      tab.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 40, clientY: 20 }));
      document.querySelector('.shell-menu [data-act="window"]').click();
    });
    const win2 = await opened;
    watch(win2);
    await win2.waitForLoadState("load");
    const there = await until(async () => { const l = await tabLabels(win2); return l.length === 1 && l; });
    truthy("the new window has the document", there && /Opening Brief/.test(there[0]));
    check("…and it left this one", await until(async () => (await tabLabels(win)).length === 2), true);
    // The owner (2026-11-20): "when it opens a new window, it should be a full
    // sized window". Maximized as the first window is (a window manager needed).
    const last = ({ BrowserWindow }) => { const ws = BrowserWindow.getAllWindows(); const w = ws.find((x) => /Opening Brief/.test(x.getTitle())) || ws[ws.length - 1]; return [w.isMaximized(), w.isVisible()]; };
    if (process.platform !== "linux" || !process.env.PDFPLUS_UNDER_XVFB || process.env.PDFPLUS_WM) {
      check("…opened maximized and visible", await until(async () => { const v = await app.evaluate(last); return v[0] && v[1] && v; }), [true, true]);
    } else {
      console.log("  SKIP  …opened maximized: xvfb-run has no window manager to maximize it");
      check("…opened visible", (await app.evaluate(last))[1], true);
    }
    const moved = await activeFrame(win2);
    truthy("…drawn there", await until(() => moved.evaluate(() => window.__pdfViewerPageCount?.() === 1)));
    const before = fs.readFileSync(brief);
    await moved.evaluate(() => document.querySelector('[data-tool="note"]').click());
    await moved.locator("#pages > .page-wrapper").first().click({ position: { x: 300, y: 420 } });
    await sleep(500);
    await win2.keyboard.type("Third note");
    await win2.keyboard.press("Escape");
    await sleep(300);
    await moved.evaluate(() => document.getElementById("save-edits").click());
    const saved = await until(() => { const b = fs.readFileSync(brief); return !b.equals(before) && b; });
    check("…and saves into the same file from there", saved ? await notesIn(saved) : 0, 4);
    await win2.close();
    check("closed again: one window", await until(async () => (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 1), true);
  }

  // ── 10. OCR ────────────────────────────────────────────────────────────────
  console.log("10. OCR (WebAssembly in a worker) runs under the app's Content-Security-Policy");
  {
    const text = await viewer.evaluate(async () => {
      const { createWorker } = (await import("./vendor/tesseract/tesseract.esm.min.js")).default;
      const V = (p) => new URL("./vendor/tesseract/" + p, location.href).href;
      const w = await createWorker("eng", 1, {
        workerPath: V("worker.min.js"), corePath: V("tesseract-core-lstm.wasm.js"),
        langPath: V(""), gzip: false, workerBlobURL: false,
      });
      const c = document.createElement("canvas");
      c.width = 700; c.height = 140;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#000"; g.font = "56px sans-serif"; g.fillText("Desktop reading", 24, 92);
      const r = await w.recognize(c);
      await w.terminate();
      return r.data.text;
    });
    truthy("recognized: " + JSON.stringify(text.trim()), /Desktop\s+reading/i.test(text));
  }

  // ── 11. the text reader's screenshot ──────────────────────────────────────
  console.log("11. the text reader's 📷 Screenshot: the window, saved to Downloads with no question");
  {
    await app.evaluate(({ app }, dir) => app.setPath("downloads", dir), downloads);
    await win.evaluate(() => [...document.querySelectorAll("#tabs .tab")].find((t) => /Hearing Notes/.test(t.textContent)).click());
    const reader = await activeFrame(win);
    truthy("the reader is the tab showing", /\/viewer\/text-reader\.html$/.test(reader.url()));
    await reader.evaluate(() => document.getElementById("shot-btn").click());
    const png = await until(() => {
      const f = fs.readdirSync(downloads).find((n) => /screenshot.*\.png$/i.test(n));
      if (!f) return null;
      const b = fs.readFileSync(path.join(downloads, f));
      return b.length > 24 && b.subarray(1, 4).toString("latin1") === "PNG" ? { name: f, b } : null;
    }, 20000);
    truthy("a PNG in Downloads", png);
    if (png) {
      const w = png.b.readUInt32BE(16), h = png.b.readUInt32BE(20);
      truthy(`…the size of the window's page (${w} × ${h})`, w >= 800 && h >= 500);
      truthy("…named for the document", /^Hearing Notes.* - screenshot /.test(png.name));
    }
    check("a camera or microphone is still refused", await reader.evaluate(async () => {
      try { (await navigator.mediaDevices.getUserMedia({ video: true })).getTracks().forEach((t) => t.stop()); return "granted"; }
      catch (e) { return "refused"; }
    }), "refused");
  }

  // ── 11b. Home's Case folders: the day's folders in Downloads ─────────────
  console.log("11b. Home's Case folders: the main process names the folders in Downloads that changed today");
  {
    fs.mkdirSync(path.join(downloads, "Case Delta"), { recursive: true });
    fs.writeFileSync(path.join(downloads, "Case Delta", "Complaint.pdf"), "%PDF-1.4 stand-in");
    fs.writeFileSync(path.join(downloads, "loose.pdf"), "%PDF-1.4 stand-in");
    const today = await win.evaluate(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return window.pdfplusNative.downloadsToday(d.getTime()); });
    check("Downloads by its name", today && today.name, "Downloads");
    check("…its folders that changed today, files left out", today && today.folders.map((f) => f.name).sort(), ["Case Delta"]);
    const later = await win.evaluate(() => window.pdfplusNative.downloadsToday(Date.now() + 3600000));
    check("…and none that did not change since the time asked", later && later.folders, []);
    check("…no path handed to the page", JSON.stringify(today).includes(downloads), false);
  }

  // ── 11c. Text blocks: the picker, its settings, a block copied ────────────
  console.log("11c. Text blocks: Home's button opens the picker on top; its key and paste settings are kept; Insert copies the filled block and puts the picker away");
  {
    // Pasting is switched off first: with it on (Windows) Insert presses
    // Ctrl+V in whatever is in front, which here would be this test's window.
    const set = await win.evaluate(() => window.pdfplusNative.blocksSet({ paste: false, keyOn: false }));
    check("the settings as set", [set.key, set.skeletonKey, set.keyOn, set.keyWorks, set.paste], ["Ctrl+Alt+B", "Ctrl+Alt+T", false, false, false]);
    check("…kept in settings.json", (() => { const j = JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")); return [j.blocksKey, j.blocksPaste]; })(), [false, false]);
    check("…and the key held again when switched on, or said not to work", await win.evaluate(async () => { const r = await window.pdfplusNative.blocksSet({ keyOn: true }); return r.keyOn && typeof r.keyWorks === "boolean"; }), true);
    await win.evaluate(() => window.pdfplusNative.blocksSet({ keyOn: false }));

    const [picker] = await Promise.all([app.waitForEvent("window"), win.evaluate(() => document.getElementById("text-blocks").click())]);
    watch(picker);
    await picker.waitForSelector("#list .item");
    check("the picker is the app's own page", picker.url(), "pdfplus://app/viewer/snippets.html");
    const read = () => app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => /snippets\.html$/.test(x.webContents.getURL()));
      return w ? { top: w.isAlwaysOnTop(), max: w.isMaximized(), small: w.getBounds().width <= 860 } : null;
    });
    // On Linux the window manager reports "on top" a moment after the show.
    await until(async () => (await read())?.top, 3000);
    const state = await read();
    check("…a small window on top, not a maximized one", state, { top: true, max: false, small: true });
    check("…with the placeholders and the tentative skeletons", await picker.$$eval("#list .item .n", (els) => [els.filter((e) => /placeholder/.test(e.textContent)).length, els.length]), [5, 15]);
    await picker.click("#settings");
    await picker.waitForFunction(() => !document.getElementById("p-native").hidden && document.getElementById("p-key-name").textContent);
    check("…naming the skeleton key beside the picker's", await picker.$eval("#p-skeleton-key", (e) => e.textContent), " (and the tentative skeletons with Ctrl+Alt+T)");
    check("its Settings show the key and paste switches as kept", await picker.evaluate(() => [document.getElementById("p-key").checked, document.getElementById("p-paste").checked]), [false, false]);
    await picker.click("#p-done");
    await picker.fill("#q", "bpnot");
    await picker.keyboard.press("Enter");
    await picker.keyboard.type("Globex, Inc.");
    await picker.keyboard.press("Enter");
    const copied = await until(() => app.evaluate(async ({ clipboard }) => {
      const text = await clipboard.readText();
      if (!/Globex/.test(text)) return false;
      let html = "";
      for (const it of await clipboard.read()) if (it.types.includes("text/html")) { const b = await it.getType("text/html"); html = typeof b === "string" ? b : await b.text(); }
      return { text: text.split("\n\n").pop(), html: /<p>Globex, Inc\. is ordered/.test(html) };
    }));
    check("Insert copies the filled block, as text and for Word", copied, { text: "Globex, Inc. is ordered to give notice of this ruling.", html: true });
    truthy("…and the picker goes away by itself", await until(() => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows().some((x) => /snippets\.html$/.test(x.webContents.getURL()))), 8000));
    truthy("…leaving Home's window", await win.evaluate(() => !!document.getElementById("home-tab")));
  }

  // ── 11d. Leftover check: the window, its key setting, the clipboard read ──
  console.log("11d. Leftover check: Home's button opens the window on top at the screen's edge; it reads the copied draft, lists what is left in it, copies a find's words, and the clipboard is read for no other window");
  {
    const set = await win.evaluate(() => window.pdfplusNative.checkSet({ keyOn: false }));
    check("the key's setting as set", [set.key, set.keyOn, set.keyWorks], ["Ctrl+Alt+J", false, false]);
    check("…kept in settings.json", JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")).checkKey, false);
    check("…and the key held again when switched on, or said not to work", await win.evaluate(async () => { const r = await window.pdfplusNative.checkSet({ keyOn: true }); return r.keyOn && typeof r.keyWorks === "boolean"; }), true);
    await win.evaluate(() => window.pdfplusNative.checkSet({ keyOn: false }));
    check("Home's own window is not handed the clipboard", await win.evaluate(() => window.pdfplusNative.checkRead()), null);

    await app.evaluate(({ clipboard, ClipboardItem }) => clipboard.write([new ClipboardItem({
      "text/plain": "Opposition is due March 3, 2027 [DATE CHECK]. Doe paid $XX on TK. The fee request stands.",
      "text/html": "<p>Opposition is due March 3, 2027 [DATE CHECK]. Doe paid $XX on TK. The <span style='background:yellow;mso-highlight:yellow'>fee request</span> stands.</p>",
    })]));
    const [checker] = await Promise.all([app.waitForEvent("window"), win.evaluate(() => document.getElementById("leftover-check").click())]);
    watch(checker);
    await checker.waitForSelector("#finds .find");
    check("the window is the app's own page", checker.url(), "pdfplus://app/viewer/markers.html");
    const read = () => app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => /markers\.html$/.test(x.webContents.getURL()));
      return w ? { top: w.isAlwaysOnTop(), max: w.isMaximized(), narrow: w.getBounds().width <= 480 } : null;
    });
    // On Linux the window manager reports "on top" a moment after the show.
    await until(async () => (await read())?.top, 3000);
    const state = await read();
    check("…a narrow window on top", state, { top: true, max: false, narrow: true });
    check("it lists what the copied draft still holds, the highlight from Word's HTML", await checker.$$eval("#finds .find", (rows) => rows.map((r) => [r.querySelector(".kind").textContent, r.querySelector("mark").textContent])),
      [["Bracketed note", "[DATE CHECK]"], ["XX", "XX"], ["TK / TBD", "TK"], ["Highlighted", "fee request"]]);
    await checker.click("#finds .find");
    check("a click copies the find's words", await until(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()) === "[DATE CHECK]")), true);
    await app.evaluate(({ clipboard, ClipboardItem }) => clipboard.write([new ClipboardItem({ "text/plain": "The demurrer is sustained. " + "The court finds the pleading sufficient. ".repeat(8) })]));
    await win.evaluate(() => document.getElementById("leftover-check").click());
    check("pressed again with a new copy, the same window checks it", await until(() => checker.evaluate(() => document.getElementById("verdict").textContent === "Nothing left over.")), true);
    check("…one window, not two", await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((x) => /markers\.html$/.test(x.webContents.getURL())).length), 1);
    await checker.click("#settings");
    await checker.waitForFunction(() => !document.getElementById("p-native").hidden && document.getElementById("p-key-name").textContent);
    check("its Settings show the key switch as kept", await checker.evaluate(() => [document.getElementById("p-key").checked, document.getElementById("p-key-name").textContent]), [false, "Ctrl+Alt+J"]);
    await checker.keyboard.press("Escape");
    check("Esc in Settings goes back to the list", await checker.evaluate(() => document.getElementById("prefs").hidden), true);
    await checker.keyboard.press("Escape").catch(() => {}); // the window goes under the key
    truthy("Esc closes it", await until(() => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows().some((x) => /markers\.html$/.test(x.webContents.getURL()))), 8000));
    truthy("…leaving Home's window", await win.evaluate(() => !!document.getElementById("home-tab")));
  }

  // ── 11e. Motion guide: the window, its settings, a step's block in the picker ──
  console.log("11e. Motion guide: Home's button opens the window at the screen's edge, not on top unless set; its key and on-top settings are kept; a step's block opens the picker on that block");
  {
    const set = await win.evaluate(() => window.pdfplusNative.guideSet({ keyOn: false }));
    check("the settings as set", [set.key, set.keyOn, set.keyWorks, set.onTop], ["Ctrl+Alt+G", false, false, false]);
    check("…kept in settings.json", JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")).guideKey, false);
    const [guide] = await Promise.all([app.waitForEvent("window"), win.evaluate(() => document.getElementById("motion-guide").click())]);
    watch(guide);
    await guide.waitForSelector("#rows .row");
    check("the window is the app's own page", guide.url(), "pdfplus://app/viewer/motion-guide.html");
    const guideState = () => app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => /motion-guide\.html$/.test(x.webContents.getURL()));
      return w ? { top: w.isAlwaysOnTop(), max: w.isMaximized(), narrow: w.getBounds().width <= 820 } : null;
    });
    check("…a narrow window, not on top", await guideState(), { top: false, max: false, narrow: true });
    await guide.evaluate(() => window.pdfplusNative.guideSet({ onTop: true }));
    check("set on top, it is at once", await guideState(), { top: true, max: false, narrow: true });
    check("…and that is kept", JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")).guideOnTop, true);
    await guide.evaluate(() => window.pdfplusNative.guideSet({ onTop: false }));
    await win.evaluate(() => document.getElementById("motion-guide").click());
    check("pressed again: one window, not two", await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((x) => /motion-guide\.html$/.test(x.webContents.getURL())).length), 1);
    const [picker] = await Promise.all([app.waitForEvent("window"), guide.click("#rows .chip:not(.nolink)")]);
    watch(picker);
    await picker.waitForSelector("#list .item");
    check("a step's block opens the picker on that block", [picker.url(), await picker.evaluate(() => /^sk/.test(document.getElementById("q").value) && document.querySelectorAll("#list .item").length)], ["pdfplus://app/viewer/snippets.html", 1]);
    await picker.keyboard.press("Escape").catch(() => {});
    await until(() => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows().some((x) => /snippets\.html/.test(x.webContents.getURL()))), 8000);
    await guide.click("#settings");
    await guide.waitForFunction(() => !document.getElementById("p-native").hidden && document.getElementById("p-key-name").textContent);
    check("its Settings show the switches as kept", await guide.evaluate(() => [document.getElementById("p-key").checked, document.getElementById("p-key-name").textContent, document.getElementById("p-top").checked]), [false, "Ctrl+Alt+G", false]);
    await guide.keyboard.press("Escape");
    await guide.keyboard.press("Escape").catch(() => {}); // the window goes under the key
    truthy("Esc closes it", await until(() => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows().some((x) => /motion-guide\.html$/.test(x.webContents.getURL()))), 8000));
    truthy("…leaving Home's window", await win.evaluate(() => !!document.getElementById("home-tab")));
  }


  // ── 11f. a reader tool's own window ───────────────────────────────────────
  // viewer/text-reader.js "TOOL WINDOWS": the reader opens tool-window.html
  // at the size it kept for the tool. The app opens that page as a window of
  // that size, not maximized as its other windows are, with its opener kept.
  console.log("11f. a reader tool's window: the size asked for, not maximized, scriptable by the reader");
  {
    await win.evaluate(() => [...document.querySelectorAll("#tabs .tab")].find((t) => /Hearing Notes/.test(t.textContent)).click());
    const reader = await activeFrame(win);
    const [tool] = await Promise.all([app.waitForEvent("window"), reader.evaluate(() => { window.__tool = window.open(new URL("tool-window.html", location.href).href, "pdfplus-tool-test", "popup=yes,width=700,height=500"); })]);
    await tool.waitForLoadState();
    check("the app's own page", tool.url(), "pdfplus://app/viewer/tool-window.html");
    check("at the size asked for, not maximized, shown", await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => /tool-window\.html$/.test(x.webContents.getURL()));
      return w ? [w.getContentSize(), w.isMaximized(), w.isVisible()] : null;
    }), [[700, 500], false, true]);
    check("the reader reaches into it", await reader.evaluate(() => { const d = window.__tool.document; const p = document.createElement("p"); p.id = "moved"; d.body.appendChild(p); d.title = "Objections"; return d.body.classList.contains("tool-window") && !!d.getElementById("moved"); }), true);
    check("it wears the tool's name", await until(() => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => /tool-window\.html$/.test(x.webContents.getURL())); return w && /^Objections — /.test(w.getTitle()) ? w.getTitle().replace(/ — .*/, "") : null; }), 5000), "Objections");
    await reader.evaluate(() => window.__tool.close());
    await until(() => tool.isClosed(), 5000);
    truthy("the reader closes it", tool.isClosed());
  }

  // ── 12. updates ───────────────────────────────────────────────────────────
  console.log("12. Home's Check for updates: up to date, then a newer release shown, downloaded, and installed at once with nothing unsaved");
  {
    await win.evaluate(() => document.getElementById("home-tab").click());
    await until(() => win.evaluate(() => !document.getElementById("dropzone").hidden));
    check("Home shows the version", await win.evaluate(() => document.querySelector(".pdfplus-about .pa-version").textContent), `PDF+ ${CURRENT}`);
    check("nothing asked of the releases before the button", served, []);
    await win.evaluate(() => document.querySelector(".pdfplus-about .pa-check").click());
    check("the same version: up to date", await until(() => win.evaluate(() => {
      const t = document.querySelector(".pdfplus-about .pa-status").textContent;
      return /up to date|Could not/.test(t) && t;
    })), "PDF+ is up to date.");

    release.version = "9.9.9";
    release.notes = "- Screenshot in the text reader\n- A second change";
    await win.evaluate(() => document.querySelector(".pdfplus-about .pa-check").click());
    const shown = await until(() => win.evaluate(() => {
      const u = document.querySelector(".pdfplus-about .pa-update");
      return u && !u.hidden && { head: u.querySelector(".pa-head").textContent, notes: u.querySelector(".pa-notes").textContent };
    }));
    check("a newer release: its version and what changed", shown, {
      head: `PDF+ 9.9.9 is available. You have ${CURRENT}.`,
      notes: "- Screenshot in the text reader\n- A second change",
    });
    check("…and nothing downloaded yet", served.filter((n) => !/\.yml$/.test(n)), []);
    // The install itself is stood in for: it would close this PDF+.
    await app.evaluate(({ app, dialog }) => {
      globalThis.__installs = [];
      globalThis.__updateAsked = 0;
      globalThis.__updateAnswer = 1; // Cancel
      const req = process.getBuiltinModule("module").createRequire(app.getAppPath() + "/package.json");
      req("electron-updater").autoUpdater.quitAndInstall = (...a) => { globalThis.__installs.push(a); };
      dialog.showMessageBox = async () => { globalThis.__updateAsked++; return { response: globalThis.__updateAnswer }; };
    });
    await win.evaluate(() => {
      const b = document.querySelector(".pdfplus-about .pa-get");
      window.__said = [];
      new MutationObserver(() => window.__said.push(b.textContent)).observe(b, { childList: true, characterData: true, subtree: true });
      b.click();
    });
    check("one click: downloaded, checked, and PDF+ closed to install it and open again", await until(() => app.evaluate(() => globalThis.__installs.length && globalThis.__installs), 30000), [[true, true]]);
    const said = await win.evaluate(() => window.__said.filter((t) => !/^Downloading…/.test(t)));
    check("…with no count and no second click in between", said, ["Installing…"]);
    check("…and nothing asked, since nothing is unsaved", await app.evaluate(() => globalThis.__updateAsked), 0);
    check("…the button back where the installer did not start", await until(() => win.evaluate(() => { const t = document.querySelector(".pdfplus-about .pa-get").textContent; return t === "Restart and install" && t; }), 12000), "Restart and install");
    truthy("…the installer was fetched", served.some((n) => /^PDFPlus-.*9\.9\.9/.test(n)));
    await win.evaluate(() => document.getElementById("home-tab").click()); // back to the documents
  }

  // ── 13. closing with unsaved changes ──────────────────────────────────────
  console.log("13. closing a window with unsaved changes asks first");
  {
    // The PDF tab: one more note, not saved.
    await win.evaluate(() => {
      const tab = [...document.querySelectorAll("#tabs .tab")].find((t) => /Exhibit B/.test(t.textContent));
      tab.click();
    });
    viewer = await activeFrame(win);
    await until(() => viewer.evaluate(() => window.__pdfViewerPageCount?.() === 1));
    await viewer.evaluate(() => document.querySelector('[data-tool="note"]').click());
    await viewer.locator("#pages > .page-wrapper").first().click({ position: { x: 220, y: 300 } });
    await sleep(400);
    await win.keyboard.type("Unsaved");
    await win.keyboard.press("Escape");
    await until(() => viewer.evaluate(() => window.__pdfViewerHasUnsaved()));
    await app.evaluate(({ dialog }) => {
      globalThis.__unload = 0;
      dialog.showMessageBoxSync = (_w, o) => { globalThis.__unload++; globalThis.__unloadSaid = o; return o.buttons.indexOf("Cancel"); };
    });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    await sleep(1500);
    check("asked", await app.evaluate(() => globalThis.__unload), 1);
    const box = await app.evaluate(() => globalThis.__unloadSaid || {});
    truthy("…naming the document", /changes that are not saved:/.test(box.message) && /•  .*Exhibit B/.test(box.detail), JSON.stringify(box));
    check("…offering Save and close beside Close without saving", box.buttons, ["Save and close", "Close without saving", "Cancel"]);
    check("…and Cancel kept the window open", await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);

    // The update downloaded in 12: asked about before the installer starts,
    // which it would do before any window is asked to close.
    const button = () => win.evaluate(() => document.querySelector(".pdfplus-about .pa-get").textContent);
    const press = () => win.evaluate(() => document.querySelector(".pdfplus-about .pa-get").click());
    await app.evaluate(() => { globalThis.__installs = []; });
    await press();
    await until(() => app.evaluate(() => globalThis.__updateAsked === 1));
    check("Restart and install over unsaved changes: asked, and Cancel gives the button back", await until(async () => (await button()) === "Restart and install"), true);
    await sleep(500);
    check("…with nothing installed", await app.evaluate(() => globalThis.__installs), []);
    await app.evaluate(() => { globalThis.__updateAnswer = 0; }); // Restart without saving
    await press();
    check("…and Restart without saving installs it", await until(() => app.evaluate(() => globalThis.__installs.length && globalThis.__installs)), [[true, true]]);
    check("…asked once each time", await app.evaluate(() => globalThis.__updateAsked), 2);
  }

  // ── 14. app files from a folder ───────────────────────────────────────────
  console.log("14. App files: a folder chosen on Home, a wrong one refused, Restart held over unsaved work");
  const checkout = path.join(tmp, "pdf-viewer");
  {
    // A copy of the repository as a checkout would hold it, with a marker in
    // its shell page to tell its files from PDF+'s own.
    fs.mkdirSync(path.join(checkout, "pwa"), { recursive: true });
    for (const f of ["index.html", "manifest.webmanifest", "app-web.js", "app-web.css"]) fs.copyFileSync(path.join(REPO, "pwa", f), path.join(checkout, "pwa", f));
    fs.cpSync(path.join(REPO, "pwa", "icons"), path.join(checkout, "pwa", "icons"), { recursive: true });
    fs.cpSync(path.join(REPO, "viewer"), path.join(checkout, "viewer"), { recursive: true });
    fs.cpSync(path.join(REPO, "pdfjs"), path.join(checkout, "pdfjs"), { recursive: true });
    fs.copyFileSync(path.join(REPO, "citation-site-rules.js"), path.join(checkout, "citation-site-rules.js"));
    fs.mkdirSync(path.join(checkout, "desktop"));
    fs.writeFileSync(path.join(checkout, "desktop", "package.json"), JSON.stringify({ version: CURRENT }));
    fs.mkdirSync(path.join(checkout, ".git", "refs", "heads"), { recursive: true });
    fs.writeFileSync(path.join(checkout, ".git", "HEAD"), "ref: refs/heads/main\n");
    fs.writeFileSync(path.join(checkout, ".git", "refs", "heads", "main"), "abcdef1234567890abcdef1234567890abcdef12\n");
    const marked = (tag) => {
      const p = path.join(checkout, "pwa", "index.html");
      const html = fs.readFileSync(path.join(REPO, "pwa", "index.html"), "utf8");
      fs.writeFileSync(p, html.replace("<head>", `<head>\n  <meta name="pdfplus-test" content="${tag}">`));
    };
    marked("folder-1");
    const wrong = path.join(tmp, "Not The Repo");
    fs.mkdirSync(wrong);

    await win.evaluate(() => document.getElementById("home-tab").click());
    await until(() => win.evaluate(() => !document.getElementById("dropzone").hidden));
    const row = () => win.evaluate(() => ({
      where: document.querySelector(".pdfplus-about .pa-src-where").textContent,
      note: document.querySelector(".pdfplus-about .pa-src-note").hidden ? "" : document.querySelector(".pdfplus-about .pa-src-note").textContent,
    }));
    check("at first: built in", (await until(async () => { const r = await row(); return r.where !== "…" && r; })).where, "built into PDF+");

    await app.evaluate(({ dialog }, dir) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }); }, wrong);
    await win.evaluate(() => document.querySelector(".pdfplus-about .pa-src-choose").click());
    const refused = await until(async () => { const r = await row(); return /cannot be used/.test(r.note) && r; });
    truthy("a folder that is not the repository is refused, and says why", refused && /viewer.html|index.html/.test(refused.note));
    check("…and nothing is set", fs.existsSync(path.join(profile, "settings.json")) ? JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")).appFolder : undefined, undefined);

    await app.evaluate(({ dialog }, dir) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }); }, checkout);
    await win.evaluate(() => document.querySelector(".pdfplus-about .pa-src-choose").click());
    const chosen = await until(async () => { const r = await row(); return r.where.startsWith(checkout) && r; });
    check("the checkout is chosen, with its branch and commit", chosen && chosen.where, `${checkout} (main @ abcdef1)`);
    check("…from the next start", chosen && chosen.note, "Restart PDF+ to start using this folder.");
    check("…kept in settings.json", JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")).appFolder, checkout);

    // Exhibit B still has the unsaved note from 13.
    await app.evaluate(({ app }) => {
      globalThis.__restarted = 0;
      app.relaunch = () => { globalThis.__restarted++; };
      app.exit = () => { globalThis.__restarted++; };
    });
    await win.evaluate(() => document.querySelector(".pdfplus-about .pa-src-restart").click());
    const held = await until(async () => { const r = await row(); return /unsaved/.test(r.note) && r.note; });
    truthy("Restart refused while a document has unsaved changes", held);
    check("…and nothing restarted", await app.evaluate(() => globalThis.__restarted), 0);
  }

  // ── 14b. file dialogs start where the last one finished ───────────────────
  console.log("14b. File dialogs start where the last one finished, in every tab");
  {
    // The dialog itself is Windows'; it is stood in for by one that records
    // where it was told to start and hands back a file from the browser's
    // own private storage (a real file handle).
    const stand = (frame) => frame.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle("Picked Case", { create: true });
      const file = await dir.getFileHandle("Motion.pdf", { create: true });
      window.__asked = [];
      window.__pdfplusPickers.open = async (opts) => { window.__asked.push(opts.startIn ? `${opts.startIn.kind} ${opts.startIn.name}` : "documents"); return [file]; };
      window.__pdfplusPickers.directory = async (opts) => {
        window.__asked.push(opts.startIn ? `${opts.startIn.kind} ${opts.startIn.name}` : "documents");
        if (window.__failStart && opts.startIn) { window.__failStart = false; throw new DOMException("gone", "NotFoundError"); }
        return dir;
      };
    });
    await stand(win);
    await win.evaluate(async () => { await window.showOpenFilePicker({ types: [] }); await window.showOpenFilePicker({ types: [] }); });
    check("the second Open starts where the first finished", await win.evaluate(() => window.__asked), ["documents", "file Motion.pdf"]);
    const viewerTab = win.frames().find((f) => /\/viewer\/viewer\.html$/.test(f.url()));
    await stand(viewerTab);
    await viewerTab.evaluate(async () => { await window.showOpenFilePicker({}); });
    check("…and so does one in a tab", await viewerTab.evaluate(() => window.__asked), ["file Motion.pdf"]);
    await viewerTab.evaluate(async () => {
      await window.showOpenFilePicker({ startIn: { kind: "file", name: "Exhibit B.pdf", __pdfplusPath: "C:\\Case\\Exhibit B.pdf" } });
    });
    check("a file Windows opened as the start: the last folder instead", (await viewerTab.evaluate(() => window.__asked)).slice(-1), ["file Motion.pdf"]);
    await win.evaluate(async () => { window.__failStart = true; await window.showDirectoryPicker(); });
    check("a start that is gone: asked again without it", (await win.evaluate(() => window.__asked)).slice(-2), ["file Motion.pdf", "documents"]);
    await win.evaluate(async () => { await window.showOpenFilePicker({}); });
    check("a folder picked: the next dialog starts in it", (await win.evaluate(() => window.__asked)).slice(-1), ["directory Picked Case"]);
  }

  // ── 14c. a folder Chromium holds back ────────────────────────────────────
  // Downloads, the Desktop and the home folder themselves are restricted, and
  // Electron asks the app (file-system-access-restricted); unanswered, the
  // page's dialog call never came back. The question is put as Electron puts
  // it, the native dialog that follows being Windows'.
  console.log("14c. A restricted folder picked: Downloads let through, any other said and the dialog offered again");
  {
    const ask = (details, response = 0) => app.evaluate(({ BrowserWindow, dialog }, { details, response }) => new Promise((resolve) => {
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      dialog.showMessageBox = async () => ({ response });
      wc.session.emit("file-system-access-restricted", {}, { ...details, webContents: wc, frame: wc.mainFrame }, resolve);
    }), { details, response });
    const origin = await win.evaluate(() => location.origin + "/");
    check("Downloads itself: allowed", await ask({ origin, isDirectory: true, path: downloads }), "allow");
    check("the home folder: said, and the dialog offered again", await ask({ origin, isDirectory: true, path: os.homedir() }), "tryAgain");
    check("…or, cancelled, refused", await ask({ origin, isDirectory: true, path: os.homedir() }, 1), "deny");
    check("a page not the app's: refused", await ask({ origin: "https://example.com/", isDirectory: true, path: downloads }), "deny");
  }

  check("no page errors", log.errors, []);
  check("no Content-Security-Policy refusals", log.csp, []);

  // ── 15. the next start runs the folder's files ───────────────────────────
  console.log("15. The next start runs the folder's files; a pull is taken up at the start after; a broken folder falls back");
  {
    // Save and close. First with a save that fails: the window stays, and
    // says what is left. Then for real: the note is in the file, and the
    // window, the last one, takes PDF+ with it.
    // (13's Restart without saving holds the box off for 8 s, main.js installingUpdate.)
    await sleep(8500);
    const kept = await win.evaluate(() => window.__shellUnsavedList());
    truthy("Exhibit B still holds its unsaved note", kept.some((x) => /Exhibit B/.test(x)), JSON.stringify(kept));
    const exhibit = path.join(files, "Exhibit B.pdf");
    const notesBefore = await notesIn(fs.readFileSync(exhibit));
    await app.evaluate(({ dialog }) => {
      globalThis.__left = null;
      dialog.showMessageBoxSync = (_w, o) => o.buttons.indexOf("Save and close");
      dialog.showMessageBox = async (_w, o) => { globalThis.__left = o; return { response: 0 }; };
    });
    const exhibitTab = () => win.evaluate(() => [...document.querySelectorAll("#tab-views iframe")].findIndex((f) => f.contentWindow.__pdfViewerHasUnsaved?.()));
    const at = await exhibitTab();
    await win.evaluate((i) => { const w = document.querySelectorAll("#tab-views iframe")[i].contentWindow; w.__realSave = w.__pdfViewerSave; w.__pdfViewerSave = async () => false; }, at);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
    const left = await until(() => app.evaluate(() => globalThis.__left));
    truthy("Save and close with a save that fails: said, by name", left && /kept open/.test(left.message) && /Exhibit B/.test(left.detail), JSON.stringify(left));
    check("…and the window is still open", await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
    await win.evaluate((i) => { const w = document.querySelectorAll("#tab-views iframe")[i].contentWindow; w.__pdfViewerSave = w.__realSave; }, at);
    // PDF+ quitting is read off a file written as it quits, not off its
    // process ending. Playwright drives the main process as a debugger, and
    // Node holds the exit until the debugger lets go, which Playwright does
    // on a line Node writes to stderr. The stand-in installer, run as PDF+
    // quits, floods stderr, and on some build machines (3 of 14) that line
    // was lost and the process waited for good. app.close() below lets go.
    const quit = path.join(tmp, "quit.txt");
    await app.evaluate(({ app, BrowserWindow }, quit) => {
      app.once("quit", () => process.getBuiltinModule("node:fs").writeFileSync(quit, `${BrowserWindow.getAllWindows().length} windows`));
      BrowserWindow.getAllWindows()[0].close();
    }, quit);
    check("Save and close: PDF+ closed", await until(() => fs.existsSync(quit) && fs.readFileSync(quit, "utf8")), "0 windows");
    check("…with the note in the file", await notesIn(fs.readFileSync(exhibit)), notesBefore + 1);
    await app.close();
    const start = async () => {
      app = await electron.launch({ executablePath: ELECTRON, args: [DESKTOP, ...SWITCHES], cwd: DESKTOP, env: ENV });
      const w = await app.firstWindow();
      watch(w);
      await w.waitForLoadState("load");
      return w;
    };
    const marker = (w) => w.evaluate(() => document.querySelector('meta[name="pdfplus-test"]')?.content || "none");
    const note = (w) => until(() => w.evaluate(() => {
      const where = document.querySelector(".pdfplus-about .pa-src-where").textContent;
      const n = document.querySelector(".pdfplus-about .pa-src-note");
      return where !== "…" && { where, note: n.hidden ? "" : n.textContent };
    }));

    log.errors.length = 0; // the first app's teardown (closed over an unsaved note) is not this start's
    let w = await start();
    check("the shell came from the folder", await marker(w), "folder-1");
    check("…and Home says so", await note(w), { where: `${checkout} (main @ abcdef1)`, note: "After a git pull, Restart PDF+ to run what you pulled." });
    const viewerFrame = await w.evaluate(async () => {
      const own = (await fetch("viewer/viewer.html")).ok;
      const out = (await fetch("viewer/..%2F..%2Fdesktop%2Fpackage.json")).status;
      const pwaOnly = (await fetch("README.md")).status;
      return { own, out, pwaOnly };
    });
    check("the viewer from it, and nothing outside its app folders", viewerFrame, { own: true, out: 404, pwaOnly: 404 });
    log.errors.length = 0; // those two 404s were the point
    await app.evaluate(({ app }) => {
      globalThis.__restarted = [];
      app.relaunch = () => { globalThis.__restarted.push("relaunch"); };
      app.exit = () => { globalThis.__restarted.push("exit"); };
    });
    await w.evaluate(() => document.querySelector(".pdfplus-about .pa-src-restart").click());
    check("Restart PDF+ with nothing unsaved: relaunched", await until(() => app.evaluate(() => globalThis.__restarted.length === 2 && globalThis.__restarted)), ["relaunch", "exit"]);

    // A pull: the folder's files change; the next start runs them.
    fs.writeFileSync(path.join(checkout, ".git", "refs", "heads", "main"), "1234567aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n");
    const html = fs.readFileSync(path.join(checkout, "pwa", "index.html"), "utf8");
    fs.writeFileSync(path.join(checkout, "pwa", "index.html"), html.replace("folder-1", "folder-2"));
    await app.close();
    w = await start();
    check("after a pull and a restart: the pulled files", await marker(w), "folder-2");
    check("…and the file dialog still starts where the last one finished", await w.evaluate(async () => {
      let started = "";
      window.__pdfplusPickers.open = async (opts) => { started = opts.startIn ? `${opts.startIn.kind} ${opts.startIn.name}` : "documents"; return []; };
      await window.showOpenFilePicker({});
      return started;
    }), "file Motion.pdf");
    check("…and the new commit shown", (await note(w)).where, `${checkout} (main @ 1234567)`);

    // The folder broken (a file the app needs gone): PDF+ runs its own.
    fs.renameSync(path.join(checkout, "viewer", "viewer.html"), path.join(checkout, "viewer", "viewer.html.gone"));
    await app.close();
    w = await start();
    check("a broken folder: PDF+'s own files", await marker(w), "none");
    truthy("…and Home says why", /cannot be used: .*viewer\.html.*PDF\+ is running its own files/.test((await note(w)).note));
    await w.evaluate(() => document.querySelector(".pdfplus-about .pa-src-builtin").click());
    check("Use PDF+'s own: the folder forgotten", await until(async () => {
      const r = await note(w);
      return r.where === "built into PDF+" && JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8")).appFolder === undefined;
    }), true);
    check("no page errors after restarts", log.errors, []);
  }
} catch (e) {
  fails++;
  console.log("  FAIL  " + (e && e.stack || e));
} finally {
  if (app) {
    try {
      await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; });
      await app.close();
    } catch { /* gone */ }
  }
  releases.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
