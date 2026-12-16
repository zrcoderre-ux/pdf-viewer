// Browser test for the reader's case tools in PDF mode, and the Fact table
// found for the whole folder (viewer/text-reader.js "FACT TABLE", goToExportPage,
// pmShowPdf). The owner (2026-12-16): "A lot of these tools would be useful in
// PDF Mode. Ideally I work in PDF mode, using Text mode only for
// psudonymization", and "I am not seeing the Fact table tool in text mode
// either. (keep function in text mode too)".
//
//   1. text mode, a motion open and the folder not read on: ▦ Fact table is
//      offered for the folder's separate statement, and a fact's number opens
//      the statement at its page;
//   2. PDF mode: every tool the folder has stays in the Tools menu;
//   3. a fact's number shows the statement's PDF at its page;
//   4. an objection's number shows the objections' PDF at its page;
//   5. back in text mode the tools still go to the text.
//
// Run: node test-tools-pdf-mode-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a
// free port in 8130-8199; exits 0 with SKIP where any is missing. Every word
// is invented.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import { TABLE } from "./test-objections-fixtures.mjs";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
function skip(why) { console.log(`SKIP: ${why}`); process.exit(0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
if (!fs.existsSync(CHROME)) skip("Chromium is not installed at " + CHROME);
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
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

const exportOf = (pages) => pages.map((lines, i) => [`====== Page ${i + 1} ======`, ...lines].join("\n")).join("\n") + "\n";
const MOTION = "A Motion for Summary Judgment.txt";
const SS = "B Opposition Separate Statement.txt";
const OBJ = "C Defendants Objections to Quistrell Declaration.txt";
const HEAD = "| MOVING PARTY'S UNDISPUTED MATERIAL FACTS AND SUPPORTING EVIDENCE | OPPOSING PARTY'S RESPONSE AND SUPPORTING EVIDENCE |";
const SS_PAGES = [
  [
    " 1  PLAINTIFF'S SEPARATE STATEMENT IN OPPOSITION TO MOTION FOR SUMMARY JUDGMENT",
    " 3  " + HEAD,
    "| --- | --- |",
    " 5  | 1. Harrowgate Builders contracted to renovate the Property on March 3, 2025. Evidence: Wrenfield Decl., ¶ 4. | 1. Undisputed. |",
    " 8  | 2. Harrowgate completed the work on June 30, 2025. Wrenfield Decl., ¶ 7. | 2. Disputed. The roof was never finished. |",
  ],
  [
    " 1  " + HEAD,
    "| --- | --- |",
    " 3  | 3. Final payment came due on July 15, 2025. Evidence: Wrenfield Decl., ¶ 11. | 3. Undisputed, but immaterial. |",
  ],
];
const MOTION_PAGES = Array.from({ length: 3 }, (_, k) => Array.from({ length: 30 }, (_, j) => `${String(j + 1).padStart(2)}  Page ${k + 1} of the motion, line ${j + 1}.`));

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ files }) => {
    const { PDFDocument, StandardFonts } = await import(new URL("vendor/pdf-lib/pdf-lib.esm.min.js", location.href).href);
    const make = async (n, label) => {
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.TimesRoman);
      for (let k = 1; k <= n; k++) pdf.addPage([612, 792]).drawText(`${label} page ${k}`, { x: 72, y: 700, size: 14, font });
      return pdf.save();
    };
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry("Case Tools In PDF Mode", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Tools In PDF Mode", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    for (const [name, body, n] of files) {
      await put(dir, name.replace(/\.txt$/, ".pdf"), await make(n, name));
      await put(text, name, body);
    }
    window.__case = dir;
    await window.__textReaderAdoptFolder(dir);
  }, { files: [[MOTION, exportOf(MOTION_PAGES), 3], [SS, exportOf(SS_PAGES), 2], [OBJ, exportOf(TABLE), TABLE.length]] });
  // The folder not read on: the statement is not among the pages on screen.
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await page.evaluate((m) => window.__textReaderOpenDoc(m), MOTION);
  await page.waitForFunction(() => /Page 1 of the motion/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  const pagesText = () => page.evaluate(() => document.getElementById("pages").textContent);

  console.log("1. text mode: the folder's statement has its table");
  await page.waitForFunction(() => !document.getElementById("ss-btn").hidden, null, { timeout: 15000 }).catch(() => {});
  check("▦ Fact table is offered with the motion open", await page.evaluate(() => !document.getElementById("ss-btn").hidden), true);
  check("the statement is not on screen", /SEPARATE STATEMENT/.test(await pagesText()), false);
  await page.evaluate(() => document.getElementById("ss-btn").click());
  await page.waitForSelector("#ss-panel tbody td.ss-n button");
  check("its facts", await page.locator("#ss-panel tbody td.ss-n").allTextContents(), ["1", "2", "3"]);
  check("named for the statement", await page.locator("#ss-panel .ss-docname").textContent(), "B Opposition Separate Statement");
  await page.locator("#ss-panel tbody tr").nth(2).locator("td.ss-n button").click();
  await page.waitForFunction(() => /Final payment came due/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await page.waitForTimeout(600);
  check("a fact's number opens the statement at its page", await page.evaluate(() => {
    const at = [...document.querySelectorAll("#pages .tpage")].find((s) => /Final payment/.test(s.textContent));
    const r = at ? at.getBoundingClientRect() : null;
    return !!r && r.top < window.innerHeight && r.bottom > 0;
  }), true);

  console.log("2. PDF mode keeps the tools");
  await page.evaluate((m) => window.__textReaderOpenDoc(m), MOTION);
  await page.waitForFunction(() => /Page 1 of the motion/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await page.waitForFunction(() => !document.getElementById("obj-btn").hidden, null, { timeout: 15000 });
  await page.waitForFunction(() => !document.getElementById("pdf-mode-btn").disabled, null, { timeout: 20000 });
  await page.click("#pdf-mode-btn");
  const shown = async (name) => {
    await page.waitForFunction((n) => { const f = [...document.querySelectorAll("#pdf-mode iframe")].find((x) => !x.hidden); return f && f.title === n; }, name, { timeout: 20000 });
    const fr = await (await page.$(`#pdf-mode iframe[title="${name}"]`)).contentFrame();
    await fr.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper").length > 0, null, { timeout: 20000 });
    await fr.waitForTimeout(800);
    return fr;
  };
  await shown(MOTION.replace(/\.txt$/, ".pdf"));
  await page.click("#tools-menu-btn");
  const offered = await page.evaluate(() => ["ss-btn", "obj-btn", "notes-btn"].filter((id) => { const b = document.getElementById(id); return !b.hidden && getComputedStyle(b).display !== "none"; }));
  check("Fact table, Objections and Notes are in the menu", offered, ["ss-btn", "obj-btn", "notes-btn"]);
  check("Screenshot stays on the bar in PDF mode", await page.evaluate(() => getComputedStyle(document.getElementById("shot-btn")).display !== "none"), true);
  check("the menu stands above the PDF", await page.evaluate(() => { const r = document.getElementById("ss-btn").getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === document.getElementById("ss-btn"); }), true);

  console.log("3. a fact goes to its PDF page");
  await page.click("#ss-btn"); // a real click, through the open menu
  await page.waitForSelector("#ss-panel tbody td.ss-n button");
  check("the number says where it goes", await page.locator("#ss-panel tbody td.ss-n button").first().getAttribute("title"), "Go to this fact in its PDF");
  await page.locator("#ss-panel tbody tr").nth(2).locator("td.ss-n button").click();
  let fr = await shown(SS.replace(/\.txt$/, ".pdf"));
  check("the statement's PDF, at the fact's page", await fr.evaluate(() => window.__pdfViewerVisiblePage()), 2);
  check("still in PDF mode", await page.evaluate(() => document.body.classList.contains("pdf-mode")), true);

  console.log("4. an objection goes to its PDF page");
  await page.evaluate(() => document.getElementById("obj-btn").click());
  await page.waitForSelector("#obj-pop .ob-row");
  await page.locator("#obj-pop .ob-row[data-id=\"4\"] .ob-go").click();
  fr = await shown(OBJ.replace(/\.txt$/, ".pdf"));
  check("the objections' PDF, at objection 4's page", await fr.evaluate(() => window.__pdfViewerVisiblePage()), 2);
  await page.keyboard.press("Escape");

  console.log("5. back in text mode the tools go to the text");
  await page.click("#pdf-mode-btn");
  await page.waitForFunction(() => !document.body.classList.contains("pdf-mode"), null, { timeout: 10000 });
  await page.waitForTimeout(800);
  await page.evaluate((m) => window.__textReaderOpenDoc(m), MOTION);
  await page.waitForFunction(() => /Page 1 of the motion/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await page.evaluate(() => document.getElementById("ss-btn").click());
  await page.waitForSelector("#ss-panel tbody td.ss-n button");
  check("the number says the text again", await page.locator("#ss-panel tbody td.ss-n button").first().getAttribute("title"), "Go to this fact in the text");
  await page.locator("#ss-panel tbody tr").nth(0).locator("td.ss-n button").click();
  await page.waitForFunction(() => /Harrowgate Builders contracted/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  check("the statement opened in the text", /Harrowgate Builders contracted/.test(await pagesText()), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
