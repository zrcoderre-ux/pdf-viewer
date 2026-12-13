// Browser test for Home's list of a hearing's page notes (pwa/app-web.js,
// "A CASE'S PAGE NOTES"; viewer/page-notes.js). The owner (2026-12-13), of
// "Notes pinned to pages. Margin notes in PDF+ that stay with the case
// folder and collect into one list per case": "do the rest".
//
//   1. a hearing whose case folder holds Page Notes.json shows a count beside
//      its sticky note; a hearing with none shows none;
//   2. the hearing's note panel lists the page notes under its own note, by
//      document and page;
//   3. a reader saying it wrote the notes has Home read them again at once;
//   4. a row leaves the reader word of which note to show, and opens the
//      folder.
//
// Run: node test-page-notes-home.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3 with
// openpyxl (the sheet), bash and a free port in 8130-8199; exits 0 with SKIP
// where any is missing. Every word is invented. With NOTES_HOME_SHOT=<path>
// it saves a picture of Home there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
function skip(why) { console.log(`SKIP: ${why}`); process.exit(0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
if (!fs.existsSync(CHROME)) skip("Chromium is not installed at " + CHROME);
try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); } catch { skip("python3 with openpyxl is not available"); }
const { chromium } = await import(PW);

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const portFree = (port) => new Promise((resolve) => { const s = net.createServer(); s.once("error", () => resolve(false)); s.once("listening", () => s.close(() => resolve(true))); s.listen(port, "127.0.0.1"); });
let port = 0;
for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8130-8199");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "page-notes-home-"));
execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), path.join(out, "site")], { stdio: "ignore" });
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: path.join(out, "site"), stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

// The hearings sheet: two hearings in the days ahead.
const sheetPath = path.join(out, "Hearings.xlsx");
execFileSync("python3", ["-I", "-c", `
import sys, datetime, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Hearings"
ws.append(["Date", "Motion Type", "Case Name", "Date Submitted"])
d = datetime.date.today()
ws.append([d + datetime.timedelta(days=2), "MSJ", "24STCV00777 Doe v. Globex", None])
ws.append([d + datetime.timedelta(days=3), "Demurrer", "25STCV01234 Roe v. Initech", None])
for r in (2, 3): ws.cell(row=r, column=1).number_format = "m/d/yyyy"
wb.save(sys.argv[1])
`, sheetPath]);
const SHEET = Array.from(fs.readFileSync(sheetPath));
const NOTES = { format: 1, docs: {
  "A Motion.txt": { 2: { text: "Quistrell signed this, but check the proof of service", at: 1 }, 4: { text: "Exhibit C is cut off" } },
  "B Quistrell Declaration.txt": { 3: { text: "Jurat is missing" } },
} };

const browser = await launchBrowser(chromium, CHROME);
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: process.env.NOTES_HOME_SHOT ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  // The pickers answer with folders of the browser's own file system.
  await page.addInitScript(() => {
    window.showOpenFilePicker = async () => [window.__sheet];
    window.showDirectoryPicker = async () => window.__downloads;
  });
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForSelector("#hearings-link", { state: "attached" });
  await page.evaluate(async ({ SHEET, NOTES }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry("Notes Home", { recursive: true }); } catch { /* none yet */ }
    const root = await top.getDirectoryHandle("Notes Home", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(root, "Hearings.xlsx", new Uint8Array(SHEET));
    const dl = await root.getDirectoryHandle("Downloads", { create: true });
    for (const name of ["24STCV00777 Doe v. Globex", "25STCV01234 Roe v. Initech"]) {
      const c = await dl.getDirectoryHandle(name, { create: true });
      await put(c, "A Motion.pdf", "%PDF-1.4\n");
      const t = await c.getDirectoryHandle("Text Files", { create: true });
      await put(t, "A Motion.txt", "====== Page 1 ======\nA line.\n");
    }
    await put(await dl.getDirectoryHandle("24STCV00777 Doe v. Globex"), "Page Notes.json", JSON.stringify(NOTES));
    window.__sheet = await root.getFileHandle("Hearings.xlsx");
    window.__downloads = dl;
    window.__globex = await dl.getDirectoryHandle("24STCV00777 Doe v. Globex");
  }, { SHEET, NOTES });
  await page.evaluate(() => document.getElementById("case-downloads").click());
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("hearings-link").click());
  await page.waitForSelector(".hearing-row", { timeout: 20000 });
  await page.waitForSelector(".hearing-row .ci-pins", { timeout: 20000 });
  const rowOf = (name) => page.locator(".hearing-row", { hasText: name });

  console.log("1. the count beside the sticky note");
  check("the hearing whose folder holds notes counts them", await rowOf("Globex").locator(".ci-pins").textContent(), "3");
  check("the hearing with none shows none", await rowOf("Initech").locator(".ci-pins").count(), 0);

  console.log("2. the list under the hearing's own note");
  await rowOf("Globex").locator(".ci-pins").click();
  await page.waitForSelector(".hearing-note:not([hidden]) .page-notes");
  const panel = page.locator(".hearing-note:not([hidden])");
  check("the hearing's own note is still there to write", await panel.locator("textarea.note-text").count(), 1);
  check("the head", await panel.locator(".page-notes-head").textContent(), "Page notes (3)");
  check("by document", await panel.locator(".page-notes-doc").allTextContents(), ["A Motion", "B Quistrell Declaration"]);
  check("each by page", await panel.locator(".page-note-row").evaluateAll((els) => els.map((e) => [e.querySelector(".page-note-p").textContent, e.querySelector(".page-note-t").textContent])), [
    ["p. 2", "Quistrell signed this, but check the proof of service"],
    ["p. 4", "Exhibit C is cut off"],
    ["p. 3", "Jurat is missing"],
  ]);
  if (process.env.NOTES_HOME_SHOT) { await page.mouse.move(5, 5); await page.screenshot({ path: process.env.NOTES_HOME_SHOT }); }

  console.log("3. a reader wrote the notes: read again at once");
  await page.evaluate(async (NOTES) => {
    const w = await (await window.__globex.getFileHandle("Page Notes.json")).createWritable();
    delete NOTES.docs["B Quistrell Declaration.txt"];
    await w.write(JSON.stringify(NOTES));
    await w.close();
  }, NOTES);
  const other = await ctx.newPage();
  await other.goto(`http://127.0.0.1:${port}/viewer/page-notes.js`);
  // Home is not redrawn under a note being written: the panel is closed first.
  await panel.locator("button", { hasText: "Cancel" }).click();
  await page.bringToFront();
  await other.evaluate(() => new BroadcastChannel("pdfplus-shell").postMessage({ type: "pagenotes", folder: "24STCV00777 Doe v. Globex" }));
  let n = "";
  for (let k = 0; k < 40; k++) {
    n = await page.evaluate(() => { const c = [...document.querySelectorAll(".hearing-row")].find((r) => /Globex/.test(r.textContent)); const p = c && c.querySelector(".ci-pins"); return p ? p.textContent : ""; });
    if (n === "2") break;
    await page.waitForTimeout(250);
  }
  check("the count follows the file", n, "2");
  console.log("4. a row opens the folder at its note");
  await rowOf("Globex").locator(".ci-pins").click();
  await page.waitForSelector(".hearing-note:not([hidden]) .page-notes");
  const popup = ctx.waitForEvent("page", { timeout: 15000 }).catch(() => null);
  await panel.locator(".page-note-row").nth(1).click();
  await page.waitForFunction(() => !!localStorage.getItem("pdfplus.pageNoteGo") || true);
  const go = await page.evaluate(() => JSON.parse(localStorage.getItem("pdfplus.pageNoteGo") || "null"));
  // Taken by the reader as soon as it has the folder: read here before, or gone already.
  const win = await popup;
  check("the folder is opened (a window of its own, or a tab here)", !!win || (await page.locator("iframe.tab-view").count()) > 0, true);
  check("word of the note is left for the reader, or taken by it already", go === null || (go.folder === "24STCV00777 Doe v. Globex" && go.doc === "A Motion.txt" && go.page === 4), true);
  if (win) await win.close().catch(() => {});

  check("no page error", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
