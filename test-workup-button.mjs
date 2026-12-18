// Browser test for Home's Workup Search button (pwa/app-web.js, "Workup
// Search: a button where a workup names the case"; desktop/main.js,
// "Workup Search"). The owner (2026-12-17): "where there exists a workup
// search tentative for that case add a button for it in PDF+ on that case
// hearing page".
//
//   1. a hearing whose case number a workup carries shows a Workup button
//      among its buttons, right after eCourt's place; one no workup names
//      shows none;
//   2. the count is asked once a case, not once a redraw;
//   3. a click asks PDF+ to open Workup Search for that case number;
//   4. in the web app (no desktop program) no hearing shows the button.
//
// Run: node test-workup-button.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3 with
// openpyxl (the sheet), bash and a free port in 8130-8199; exits 0 with SKIP
// where any is missing. Every word is invented. With WORKUP_SHOT_DIR=<dir>
// it saves pictures of Home there, dark and light.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";

const REPO = process.env.WORKUP_SITE_REPO || path.dirname(fileURLToPath(import.meta.url));
const SHOTS = process.env.WORKUP_SHOT_DIR || "";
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
const out = fs.mkdtempSync(path.join(os.tmpdir(), "workup-button-"));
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
// How many workups name each case: Globex two, Hooli one, the rest none.
const WORKUPS = { "24STCV00777": 2, "25STCV02020": 1 };

async function home(browser, { desktop, theme }) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.addInitScript(({ desktop, theme, WORKUPS }) => {
    window.showOpenFilePicker = async () => [window.__sheet];
    window.showDirectoryPicker = async () => window.__downloads;
    try { localStorage.setItem("pdfViewerTheme", theme); } catch { /* ok */ }
    if (desktop) {
      window.__asked = []; window.__opened = [];
      window.pdfplusNative = {
        workupCount: async (n) => { window.__asked.push(n); return { ok: true, count: WORKUPS[n] || 0 }; },
        workupOpen: async (n) => { window.__opened.push(n); return { ok: true }; },
      };
    }
  }, { desktop, theme, WORKUPS });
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
  for (const theme of ["dark", "light"]) {
    const { page, errors } = await home(browser, { desktop: true, theme });
    await page.waitForSelector(".hearing-row .ci-workup", { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(600);
    const rowOf = (name) => page.locator(".hearing-row", { hasText: name });
    if (theme === "dark") {
      console.log("1. the button where a workup names the case");
      check("Globex, two workups", await rowOf("Globex").locator(".ci-workup").allTextContents(), ["Workup (2)"]);
      // Buttons open only on the cases to work next (the owner's spec,
      // 2026-12-18); Hooli's open on a click, and its Workup with them.
      if (!(await rowOf("Hooli").locator(".hearing-tools").count())) await rowOf("Hooli").locator(".ci-case").click();
      await rowOf("Hooli").locator(".ci-workup").waitFor({ timeout: 10000 }).catch(() => {});
      check("Hooli, one", await rowOf("Hooli").locator(".ci-workup").allTextContents(), ["Workup"]);
      check("Initech, none", await rowOf("Initech").locator(".ci-workup").count(), 0);
      check("Wonka, none", await rowOf("Wonka").locator(".ci-workup").count(), 0);
      check("right after eCourt", await rowOf("Globex").locator(".hearing-tools").evaluate((bar) => {
        const w = bar.querySelector(".ci-workup"); return !!w && !!w.previousElementSibling && w.previousElementSibling.classList.contains("ci-ecourt");
      }), true);
      console.log("2. asked once a case");
      await page.evaluate(() => document.getElementById("hearings-all")?.click());
      await page.waitForTimeout(400);
      await page.evaluate(() => document.getElementById("hearings-all")?.click());
      await page.waitForTimeout(400);
      const asked = await page.evaluate(() => window.__asked);
      check("no case asked twice", asked.length > 0 && [...new Set(asked)].length === asked.length, true);
      console.log("3. a click opens Workup Search for the case");
      await rowOf("Hooli").locator(".ci-workup").click();
      await page.waitForTimeout(200);
      check("opened for its case number", await page.evaluate(() => window.__opened), ["25STCV02020"]);
      check("alternate rows are shaded", await page.evaluate(() => {
        const rows = [...document.querySelectorAll(".hearing-row.alt:not(.selected)")];
        return rows.length > 0 && rows.every((r) => getComputedStyle(r).backgroundColor !== "rgba(0, 0, 0, 0)");
      }), true);
    }
    if (SHOTS) { await page.mouse.move(5, 5); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `Home ${theme}.png`) }); }
    check(`no page error (${theme})`, errors, []);
  }
  console.log("4. none in the web app");
  const { page, errors } = await home(browser, { desktop: false, theme: "dark" });
  await page.waitForTimeout(1200);
  check("no Workup button", await page.locator(".ci-workup").count(), 0);
  check("no page error (web app)", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
