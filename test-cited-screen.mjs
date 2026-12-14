// Browser test for the text reader's 🔖 Cited pages (viewer/text-reader.js
// "CITED PAGES", viewer/cited-pages.js, pdf-edit.js setCitedBranchInBytes).
// The owner (2026-12-12): "in PDF+ there would be a way for me to manually
// match the cite format to the pdf", and "PDF+ writing them is preferable I
// think, because it is faster".
//
//   1. a folder whose run left a source unplaced shows 🔖 Cited pages (1),
//      and the popup lists the source with its cites;
//   2. matched to a PDF: that PDF carries the `Cited` branch at once, the
//      match is kept in Cite Matches.json in the do-not-share subfolder, and
//      nothing is left to match;
//   3. Remove takes the bookmarks out and the match back;
//   4. a folder with no list shows no button.
//
// Run: node test-cited-screen.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a free port in
// 8130-8199; exits 0 with SKIP where any is missing. Every word is invented.
// With CITED_SHOT=<path> it saves a picture of the popup there.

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

const SUB = "Original Text (real names - do not share)";
const DEPO = "Lodged Transcript Volume 1.pdf";
const STORE = {
  format: 1, branch: "Cited",
  files: { [DEPO]: { pages: 4, printed: [[1], [44], [45], [46]], paragraphs: [], exhibits: {}, outline: [] } },
  cites: [
    { key: "depo|okafor", source: "Okafor Depo.", exhibit: null, kind: "page", n: 45, raw: "Okafor Depo. 45:3-10", from: "Separate Statement of Undisputed Facts.pdf", fromPage: 2, label: "UMF 2", to: null },
    { key: "depo|okafor", source: "Okafor Depo.", exhibit: null, kind: "page", n: 46, raw: "Okafor Depo. 46:1-9", from: "Separate Statement of Undisputed Facts.pdf", fromPage: 3, label: "UMF 5", to: null },
    { key: "depo|okafor", source: "Okafor Depo.", exhibit: null, kind: "page", n: 90, raw: "Okafor Depo. 90:2", from: "Separate Statement of Undisputed Facts.pdf", fromPage: 3, label: "UMF 6", to: null },
  ],
};
const EXPORT = ["====== Page 1 ======", " 1  Q. And then what happened?", "====== Page 2 ======", " 1  A. The notice was sent."].join("\n") + "\n";

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ EXPORT, STORE, SUB, DEPO }) => {
    const { PDFDocument } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const top = await navigator.storage.getDirectory();
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const make = async (name, withList) => {
      try { await top.removeEntry(name, { recursive: true }); } catch { /* none yet */ }
      const dir = await top.getDirectoryHandle(name, { create: true });
      const doc = await PDFDocument.create();
      for (let i = 0; i < 4; i++) doc.addPage([612, 792]);
      await put(dir, DEPO, await doc.save());
      await put(await dir.getDirectoryHandle("Text Files", { create: true }), "Lodged Transcript Volume 1.txt", EXPORT);
      if (withList) await put(await dir.getDirectoryHandle(SUB, { create: true }), "Cited Pages.json", JSON.stringify(STORE));
      return dir;
    };
    window.__plain = await make("Case Cited None", false);
    window.__case = await make("Case Cited Screen", true);
    await window.__textReaderAdoptFolder(window.__case);
  }, { EXPORT, STORE, SUB, DEPO });
  await page.waitForFunction(() => !document.getElementById("cited-btn").hidden, null, { timeout: 15000 });

  const outline = () => page.evaluate(async (DEPO) => {
    const pdfjs = await import("/pdfjs/build/pdf.mjs");
    const data = new Uint8Array(await (await (await window.__case.getFileHandle(DEPO)).getFile()).arrayBuffer());
    const pdf = await pdfjs.getDocument({ data }).promise;
    const out = [];
    const walk = async (items, level) => {
      for (const it of items || []) {
        const dest = typeof it.dest === "string" ? await pdf.getDestination(it.dest) : it.dest;
        out.push([level, it.title, dest ? (await pdf.getPageIndex(dest[0])) + 1 : 0]);
        await walk(it.items, level + 1);
      }
    };
    await walk(await pdf.getOutline(), 1);
    return out;
  }, DEPO);
  const matchesFile = () => page.evaluate(async (SUB) => {
    try { return JSON.parse(await (await (await (await window.__case.getDirectoryHandle(SUB)).getFileHandle("Cite Matches.json")).getFile()).text()).matches; } catch { return null; }
  }, SUB);

  console.log("1. the source the run could not place is offered");
  check("the button counts it", await page.locator("#cited-btn").textContent(), "🔖 Cited pages (1)");
  await page.evaluate(() => document.getElementById("cited-btn").click());
  check("the popup names the source", await page.locator("#cited-pop .cp-group .cp-name").allTextContents(), ["Okafor Depo."]);
  check("…with its cites as written", /3 cites not placed \(UMF 2, 5, 6\): Okafor Depo\. 45:3-10/.test(await page.locator("#cited-pop .cp-group .cp-sub").textContent()), true);
  check("a deposition is read by its printed pages", await page.locator("#cited-pop .cp-how").inputValue(), "printed");
  check("the PDF has no bookmarks yet", await outline(), []);
  if (process.env.CITED_SHOT) await page.screenshot({ path: process.env.CITED_SHOT });

  console.log("2. matched to its PDF");
  await page.locator("#cited-pop .cp-file").selectOption(DEPO);
  await page.locator("#cited-pop .cp-group button.primary").click();
  await page.waitForFunction(() => /bookmarked in/.test((document.querySelector("#cited-pop .cp-note") || {}).textContent || ""), null, { timeout: 15000 });
  check("the PDF carries the branch at once", await outline(), [[1, "Cited", 3], [2, "Separate Statement of Undisputed Facts", 3], [3, "p. 45 (UMF 2)", 3], [3, "p. 46 (UMF 5)", 4]]);
  check("the match is kept beside the list", await matchesFile(), { "depo|okafor": { file: DEPO, start: 1, numbering: "printed" } });
  check("the note says what was placed and what was not", await page.locator("#cited-pop .cp-note").textContent(), `Okafor Depo.: 2 of 3 cites bookmarked in ${DEPO}; the rest name a page not found there.`);
  check("the page it could not find is still offered", await page.locator("#cited-pop .cp-group .cp-sub").allTextContents(), ["1 cite not placed (UMF 6): Okafor Depo. 90:2"]);
  check("the match is listed", /Okafor Depo\. → Lodged Transcript Volume 1\.pdf, PDF p\. 1 on \(2 bookmarked\)/.test(await page.locator("#cited-pop .cp-match").textContent()), true);
  if (process.env.CITED_SHOT) await page.screenshot({ path: process.env.CITED_SHOT.replace(/\.png$/, " matched.png") });

  console.log("3. Remove takes it back");
  await page.locator("#cited-pop .cp-match button").click();
  await page.waitForFunction(() => /taken back/.test((document.querySelector("#cited-pop .cp-note") || {}).textContent || ""), null, { timeout: 15000 });
  check("the bookmarks are out of the PDF", await outline(), []);
  check("the match is gone from the file", await matchesFile(), {});
  check("all three cites are offered again", await page.locator("#cited-btn").textContent(), "🔖 Cited pages (1)");

  console.log("4. a folder with no list");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__plain));
  await page.waitForTimeout(1500);
  check("no button", await page.evaluate(() => document.getElementById("cited-btn").hidden), true);
  check("the popup is shut", await page.locator("#cited-pop").isHidden(), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
