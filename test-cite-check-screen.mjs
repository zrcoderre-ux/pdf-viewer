// Browser test for the record-cite checker in the text reader's 🔖 Cited pages
// (viewer/cite-check.js; viewer/text-reader.js "CITED PAGES"). The owner
// (2026-12-13), of "Flag a brief's cite to 'Ex. 7' or '¶ 12' when that
// exhibit or paragraph doesn't exist in the evidence": "do the rest".
//
//   1. the button counts the cites that name what the evidence does not have;
//   2. the popup lists each with what its source does have and who cites it,
//      the ones that may only be unread apart;
//   3. matching the exhibit to a PDF takes its finding away;
//   4. a folder whose cites are all found shows no ⚠.
//
// Run: node test-cite-check-screen.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a free port in
// 8130-8199; exits 0 with SKIP where any is missing. Every word is invented.
// With CHECK_SHOT=<path> it saves a picture of the popup there.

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
const SS = "Separate Statement of Undisputed Facts.pdf";
const DECL = "Declaration of Dana Marsh.pdf";
const DEPO = "Deposition of Lena Okafor.pdf";
const LODGED = "Notice of Lodging.pdf";
const c = (key, source, kind, n, exhibit, raw, label, to = null, from = SS) => ({ key, source, exhibit, kind, n, raw, from, fromPage: 2, label, to });
const STORE = {
  format: 1, branch: "Cited",
  files: {
    [SS]: { pages: 3, printed: [[1], [2], [3]], paragraphs: [], paraLast: [], exhibits: {}, outline: [] },
    [DECL]: { pages: 8, printed: [[1], [2], [], [], [], [], [], []], paragraphs: [[0, 1], [1, 4]], paraLast: [[0, 3], [1, 6]], exhibits: { A: [2], B: [6] }, outline: [] },
    [DEPO]: { pages: 4, printed: [[1], [], [45], [46]], paragraphs: [], paraLast: [], exhibits: {}, outline: [] },
    [LODGED]: { pages: 5, printed: [[], [], [], [], []], paragraphs: [], paraLast: [], exhibits: {}, outline: [] },
  },
  cites: [
    c("decl|marsh", "Marsh Decl.", "para", 5, null, "Marsh Decl., ¶ 5", "UMF 1", { file: DECL, page: 1, how: "auto" }),
    c("decl|marsh", "Marsh Decl.", "para", 12, null, "Marsh Decl., ¶ 12", "UMF 3", { file: DECL, page: 1, how: "auto" }),
    c("decl|marsh", "Marsh Decl.", "para", 12, null, "Marsh Decl., ¶ 12", "UMF 7", { file: DECL, page: 1, how: "auto" }),
    c("decl|marsh", "Marsh Decl.", "exhibit", null, "C", "Marsh Decl., Ex. C", "UMF 4"),
    c("decl|marsh", "Marsh Decl.", "page", 2, "C", "Marsh Decl., Ex. C, p. 2", "p. 9", null, "Opposition Brief.pdf"),
    c("depo|okafor", "Okafor Depo.", "page", 45, null, "Okafor Depo. 45:3-10", "UMF 5", { file: DEPO, page: 2, how: "auto" }),
    c("depo|okafor", "Okafor Depo.", "page", 44, null, "Okafor Depo. 44:1-9", "UMF 6"),
  ],
};
const EXPORT = ["====== Page 1 ======", " 1  I, Dana Marsh, declare:"].join("\n") + "\n";

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.CHECK_SHOT ? 2 : 1 })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ EXPORT, STORE, SUB }) => {
    const { PDFDocument } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const top = await navigator.storage.getDirectory();
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const make = async (name, store) => {
      try { await top.removeEntry(name, { recursive: true }); } catch { /* none yet */ }
      const dir = await top.getDirectoryHandle(name, { create: true });
      for (const [file, info] of Object.entries(STORE.files)) {
        const doc = await PDFDocument.create();
        for (let i = 0; i < info.pages; i++) doc.addPage([612, 792]);
        await put(dir, file, await doc.save());
      }
      await put(await dir.getDirectoryHandle("Text Files", { create: true }), "Declaration of Dana Marsh.txt", EXPORT);
      await put(await dir.getDirectoryHandle(SUB, { create: true }), "Cited Pages.json", JSON.stringify(store));
      return dir;
    };
    window.__clean = await make("Case Check Clean", { ...STORE, cites: STORE.cites.slice(0, 1) });
    window.__case = await make("Case Check Screen", STORE);
    await window.__textReaderAdoptFolder(window.__case);
  }, { EXPORT, STORE, SUB });
  await page.waitForFunction(() => !document.getElementById("cited-btn").hidden, null, { timeout: 15000 });

  console.log("1. the button counts what was not found");
  check("two things to match, three findings", await page.locator("#cited-btn").textContent(), "🔖 Cited pages (2) ⚠ 3");

  console.log("2. the popup lists each");
  await page.evaluate(() => document.getElementById("cited-btn").click());
  check("the head says so", await page.locator("#cited-pop .cp-head").textContent(), "Cited pages — 4 of 7 cites bookmarked, 2 sources to match, 3 not found in the evidence");
  check("the sections", await page.locator("#cited-pop .cp-section").allTextContents(), ["⚠ Not found in the evidence (2)", "Not found, and may only be unread (1)", "Sources to match"]);
  check("the findings, the sure ones first", await page.locator("#cited-pop .cp-missing .cp-name").allTextContents(), ["Marsh Decl., ¶ 12", "Marsh Decl., Ex. C", "Okafor Depo., p. 44"]);
  const subs = await page.locator("#cited-pop .cp-missing .cp-sub").allTextContents();
  check("what the declaration has", subs[0], `The last numbered paragraph read in ${DECL} is ¶ 6.`);
  check("who cites it", subs[1], "Cited in Separate Statement of Undisputed Facts (UMF 3, 7)");
  check("the exhibits it has", subs[2], `No Exhibit C cover sheet in ${DECL}, or in any other PDF of the folder. It has Exs. A, B.`);
  check("both documents that cite the exhibit", subs[3], "Cited in Separate Statement of Undisputed Facts (UMF 4); Opposition Brief (p. 9)");
  check("a page that may only be unread", subs[4], `No page of ${DEPO} prints 44. It prints 1, 45–46, and 1 page prints no number that was read.`);
  check("a citing document in the folder is a link", await page.locator("#cited-pop .cp-missing .cp-by a").allTextContents(), ["Separate Statement of Undisputed Facts (UMF 3, 7)", "Separate Statement of Undisputed Facts (UMF 4)", "Separate Statement of Undisputed Facts (UMF 6)"]);
  check("what is not placed is still offered to match", await page.locator("#cited-pop .cp-group .cp-name").allTextContents(), ["Marsh Decl., Ex. C", "Okafor Depo."]);
  if (process.env.CHECK_SHOT) await page.screenshot({ path: process.env.CHECK_SHOT });

  console.log("3. matched to a PDF, the exhibit is found");
  await page.locator("#cited-pop .cp-file").first().selectOption(LODGED);
  await page.locator("#cited-pop .cp-group button.primary").first().click();
  await page.waitForFunction(() => /bookmarked in/.test((document.querySelector("#cited-pop .cp-note") || {}).textContent || ""), null, { timeout: 15000 });
  check("its finding is gone", await page.locator("#cited-pop .cp-missing .cp-name").allTextContents(), ["Marsh Decl., ¶ 12", "Okafor Depo., p. 44"]);
  check("and the button says two", await page.locator("#cited-btn").textContent(), "🔖 Cited pages (1) ⚠ 2");

  console.log("4. a folder whose cites are all found");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__clean));
  await page.waitForFunction(() => document.getElementById("cited-btn").textContent === "🔖 Cited pages", null, { timeout: 15000 });
  check("no ⚠", await page.locator("#cited-btn").textContent(), "🔖 Cited pages");
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
