// Browser test for Home's "Not downloaded" tag (pwa/app-web.js, the row's
// status pill). The owner (2026-12-18): "Click on not downloaded should open
// e-court without having to open the case buttons first".
//
//   1. on a hearing with no case folder, whose buttons are closed, a click on
//      "Not downloaded" opens the case's eCourt page, and the row's buttons
//      stay closed;
//   2. a hearing with a case folder has another tag, which opens nothing.
//
// Run: node test-not-downloaded-ecourt.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3
// with openpyxl, bash and a free port in 8130-8199; exits 0 with SKIP where
// any is missing. Every word is invented. With NOTDL_SHOT_DIR=<dir> it saves
// a picture of Home there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";

const REPO = process.env.NOTDL_SITE_REPO || path.dirname(fileURLToPath(import.meta.url));
const SHOTS = process.env.NOTDL_SHOT_DIR || "";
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
const out = fs.mkdtempSync(path.join(os.tmpdir(), "not-downloaded-"));
execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), path.join(out, "site")], { stdio: "ignore" });
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: path.join(out, "site"), stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

// The hearings sheet: six hearings over two days, so the rows alternate.
const CASES = [
  [2, "MSJ", "24STCV00777 Doe v. Globex"],
  [2, "Demurrer", "25STCV01234 Roe v. Initech"],
  [2, "Motion to Compel", "23STCV04411 Poe v. Umbrella"],
  [3, "Motion to Strike", "25STCV02020 Moe v. Hooli"],
  [3, "Demurrer", "24STCV09090 Zoe v. Vandelay"],
  [3, "Motion for Attorney Fees", "22STCV03131 Loe v. Wonka"],
];
const sheetPath = path.join(out, "Hearings.xlsx");
execFileSync("python3", ["-I", "-c", `
import sys, json, datetime, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Hearings"
ws.append(["Date", "Motion Type", "Case Name", "Date Submitted"])
d = datetime.date.today()
for days, motion, name in json.loads(sys.argv[2]):
    ws.append([d + datetime.timedelta(days=days), motion, name, None])
for r in range(2, ws.max_row + 1):
    ws.cell(row=r, column=1).number_format = "m/d/yyyy"
    ws.cell(row=r, column=3).hyperlink = "https://civil.lacourt.org/ecourt/case?caseNumber=" + ws.cell(row=r, column=3).value.split()[0]
wb.save(sys.argv[1])
`, sheetPath, JSON.stringify(CASES)]);
const SHEET = Array.from(fs.readFileSync(sheetPath));
async function home(browser, { theme }) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.addInitScript(({ theme }) => {
    window.showOpenFilePicker = async () => [window.__sheet];
    window.showDirectoryPicker = async () => window.__downloads;
    try { localStorage.setItem("pdfViewerTheme", theme); } catch { /* ok */ }
    window.__opened = [];
    const realOpen = window.open;
    window.open = (url, ...rest) => { window.__opened.push(String(url)); return null; };
  }, { theme });
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForSelector("#hearings-link", { state: "attached" });
  await page.evaluate(async ({ SHEET, CASES }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry("Workup Home", { recursive: true }); } catch { /* none yet */ }
    const root = await top.getDirectoryHandle("Workup Home", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(root, "Hearings.xlsx", new Uint8Array(SHEET));
    const dl = await root.getDirectoryHandle("Downloads", { create: true });
    for (const [, , name] of CASES.slice(0, 3)) {
      const c = await dl.getDirectoryHandle(name, { create: true });
      await put(c, "A Motion.pdf", "%PDF-1.4\n");
      const t = await c.getDirectoryHandle("Text Files", { create: true });
      await put(t, "A Motion.txt", "====== Page 1 ======\nA line.\n");
    }
    window.__sheet = await root.getFileHandle("Hearings.xlsx");
    window.__downloads = dl;
  }, { SHEET, CASES });
  await page.evaluate(() => document.getElementById("case-downloads").click());
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById("hearings-link").click());
  await page.waitForSelector(".hearing-row", { timeout: 20000 });
  return { ctx, page, errors };
}


const browser = await launchBrowser(chromium, CHROME);
try {
  const { page, errors } = await home(browser, { theme: "dark" });
  await page.waitForTimeout(800);
  const rowOf = (name) => page.locator(".hearing-row", { hasText: name });
  console.log("1. Not downloaded opens eCourt");
  // A not-downloaded row whose buttons are closed.
  const names = ["Hooli", "Vandelay", "Wonka"];
  let pick = "";
  for (const n of names) if (!(await rowOf(n).locator(".hearing-tools").count())) { pick = n; break; }
  check("a not-downloaded row with its buttons closed", pick !== "", true);
  const pill = rowOf(pick).locator(".ci-status");
  check("it says Not downloaded", (await pill.textContent()).trim(), "Not downloaded");
  await pill.click();
  await page.waitForTimeout(300);
  const opened = await page.evaluate(() => window.__opened);
  check("one eCourt page opened", opened.length, 1);
  check("its case's page", /civil\.lacourt\.org.*caseNumber=/.test(opened[0] || "") && opened[0].includes({ Hooli: "25STCV02020", Vandelay: "24STCV09090", Wonka: "22STCV03131" }[pick]), true);
  check("marked for the Documents button", /#pdfplus-case=[^&]+&docs=1/.test(opened[0] || ""), true);
  check("buttons still closed", await rowOf(pick).locator(".hearing-tools").count(), 0);
  console.log("2. a downloaded case's tag opens nothing");
  await page.evaluate(() => { window.__opened = []; });
  const dl = rowOf("Initech").locator(".ci-status");
  check("Initech does not say Not downloaded", (await dl.textContent()).trim() !== "Not downloaded", true);
  await dl.click();
  await page.waitForTimeout(300);
  check("nothing opened", await page.evaluate(() => window.__opened.length), 0);
  if (SHOTS) { await page.mouse.move(5, 5); await page.screenshot({ path: path.join(SHOTS, "Home not downloaded.png") }); }
  check("no page error", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
