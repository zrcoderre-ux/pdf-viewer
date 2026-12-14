// Browser test for the text reader's ▦ Fact table (viewer/text-reader.js
// "FACT TABLE", viewer/separate-statement.js). The owner (2026-12-13):
// "Parse the UMF columns into a sortable grid with fact, evidence, and
// response, and filter to 'Disputed' only."
//
//   1. a separate statement on screen shows ▦ Fact table; the table has a
//      row a fact, in the real names, with each response's status;
//   2. Disputed shows the disputed facts only; the search reads every column;
//   3. a column's heading sorts by it, then backwards, then puts the
//      statement's own order back;
//   4. a cite PDF-Linker placed is a link that opens its PDF at the cited
//      page; one it did not place is marked and no link;
//   5. a copy out of the table is in the pseudonyms;
//   6. a fact's number goes to its page in the text;
//   7. a document that is no separate statement shows no button.
//
// Run: node test-separate-statement-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3
// with openpyxl (to build a real pseudonym_key.xlsx) and a free port in
// 8130-8199; exits 0 with SKIP where any is missing. Every word is invented.
// With SS_SHOT=<path> it saves a picture of the table there.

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
try { execFileSync("python3", ["-I", "-c", "import openpyxl"]); } catch { skip("python3 with openpyxl is not installed"); }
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

// The key: on disk the export carries the fakes; the table shows the names.
const KEY = [
  ["person", "Dana Marsh", "Tobias Wrenfield", "", "", "spreadsheet", 4],
  ["person-token", "Marsh", "Wrenfield", "", "", "spreadsheet", 6],
  ["person-token", "Okafor", "Pellgrave", "", "", "spreadsheet", 5],
  ["entity", "Quillmark Builders", "Harrowgate Builders", "", "", "spreadsheet", 3],
  ["entity-token", "Quillmark", "Harrowgate", "", "", "spreadsheet", 5],
];
const keyOut = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ss-screen-")), "pseudonym_key.xlsx");
execFileSync("python3", ["-I", "-c", `
import json, sys, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in json.loads(sys.argv[2]): ws.append(r)
wb.save(sys.argv[1])
`, keyOut, JSON.stringify(KEY)]);
const KEY_BYTES = Array.from(fs.readFileSync(keyOut));

const SUB = "Original Text (real names - do not share)";
const SS_PDF = "Opposition Separate Statement.pdf", SS_TXT = "Opposition Separate Statement.txt";
const DECL = "Declaration in Support of Motion.pdf", DEPO = "Lodged Deposition Transcript of Lena Okafor.pdf";
const HEAD = "| MOVING PARTY'S UNDISPUTED MATERIAL FACTS AND SUPPORTING EVIDENCE | OPPOSING PARTY'S RESPONSE AND SUPPORTING EVIDENCE |";
const EXPORT = [
  "====== Page 1 ======",
  " 1  PLAINTIFF'S SEPARATE STATEMENT IN OPPOSITION TO MOTION FOR SUMMARY JUDGMENT",
  " 3  " + HEAD,
  "| --- | --- |",
  " 5  | 1. Harrowgate Builders contracted to renovate the Property on March 3, 2025. Evidence: Wrenfield Decl., ¶ 4. | 1. Undisputed. |",
  " 8  | 2. Harrowgate completed the work on June 30, 2025. Wrenfield Decl., ¶ 7; Ex. B. | 2. Disputed. The roof was never finished. Evidence: Pellgrave Depo. 45:3-10. |",
  "12  | 3. Pellgrave inspected the Property on July 2, 2025. Evidence: Pellgrave Depo. 46:1-9. | 3. Undisputed that an inspection took place. Disputed that it covered the roof. |",
  "16  | 4. Pellgrave signed the certificate of completion. Evidence: Wrenfield Decl., ¶ 9. | 4. Objection. Lacks foundation. |",
  "====== Page 2 ======",
  " 1  " + HEAD,
  "| --- | --- |",
  " 3  | 5. Final payment came due on July 15, 2025. Evidence: Wrenfield Decl., ¶ 11. | 5. Undisputed, but immaterial. |",
  " 6  | 6. No payment was made after July 15, 2025. Evidence: Wrenfield Decl., ¶ 12. | 6. Disputed. Pellgrave tendered payment on July 20, 2025, |",
  " 9  |  | and Harrowgate refused it. Evidence: Pellgrave Depo. 90:2. |",
  "11  | 7. Harrowgate recorded its lien on August 1, 2025. Evidence: Ex. C. |  |",
].join("\n") + "\n";
const OTHER = ["====== Page 1 ======", " 1  DECLARATION", " 2  1. I am over eighteen."].join("\n") + "\n";
const c = (label, raw, key, source, kind, n, to, exhibit = null) => ({ key, source, exhibit, kind, n, raw, from: SS_PDF, fromPage: 1, label, to });
const STORE = {
  format: 1, branch: "Cited",
  files: {
    [SS_PDF]: { pages: 2, printed: [[1], [2]], paragraphs: [], exhibits: {}, outline: [] },
    [DECL]: { pages: 5, printed: [[1], [2], [3], [4], [5]], paragraphs: [[0, 1], [1, 4], [2, 7], [3, 11]], exhibits: { B: [4] }, outline: [] },
    [DEPO]: { pages: 4, printed: [[1], [44], [45], [46]], paragraphs: [], exhibits: {}, outline: [] },
  },
  cites: [
    c("UMF 1", "Marsh Decl., ¶ 4", "decl|marsh", "Marsh Decl.", "para", 4, { file: DECL, page: 1, how: "auto" }),
    c("UMF 2", "Marsh Decl., ¶ 7; Ex. B", "decl|marsh", "Marsh Decl.", "para", 7, { file: DECL, page: 2, how: "auto" }),
    c("UMF 2", "Marsh Decl., ¶ 7; Ex. B", "decl|marsh", "Marsh Decl.", "exhibit", null, { file: DECL, page: 4, how: "auto" }, "B"),
    c("UMF 2", "Okafor Depo. 45:3-10", "depo|okafor", "Okafor Depo.", "page", 45, { file: DEPO, page: 2, how: "auto" }),
    c("UMF 3", "Okafor Depo. 46:1-9", "depo|okafor", "Okafor Depo.", "page", 46, { file: DEPO, page: 3, how: "auto" }),
    c("UMF 6", "Okafor Depo. 90:2", "depo|okafor", "Okafor Depo.", "page", 90, null),
    // As the PDF broke it over a line: its words are not in the row as written.
    c("UMF 5", "Marsh Decl., ¶11", "decl|marsh", "Marsh Decl.", "para", 11, { file: DECL, page: 3, how: "auto" }),
  ],
};

const browser = await launchBrowser(chromium, CHROME);
try {
  const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: process.env.SS_SHOT ? 2 : 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ EXPORT, OTHER, STORE, SUB, SS_PDF, SS_TXT, DECL, DEPO, KEY_BYTES }) => {
    
    const { PDFDocument } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const top = await navigator.storage.getDirectory();
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    try { await top.removeEntry("Case Fact Table", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Fact Table", { create: true });
    const pdf = async (name, n) => { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([612, 792]); await put(dir, name, await d.save()); };
    await pdf(SS_PDF, 2); await pdf(DECL, 5); await pdf(DEPO, 4);
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(KEY_BYTES));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, SS_TXT, EXPORT);
    await put(text, "Declaration in Support of Motion.txt", OTHER);
    await put(await dir.getDirectoryHandle(SUB, { create: true }), "Cited Pages.json", JSON.stringify(STORE));
    window.__case = dir;
    await window.__textReaderAdoptFolder(dir);
    await window.__textReaderOpenDoc(SS_TXT);
  }, { EXPORT, OTHER, STORE, SUB, SS_PDF, SS_TXT, DECL, DEPO, KEY_BYTES });
  await page.waitForFunction(() => !document.getElementById("ss-btn").hidden && !document.getElementById("cited-btn").hidden, null, { timeout: 15000 });
  // The key is attached and the pages show the names.
  await page.waitForFunction(() => /Marsh Decl/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });

  const col = (cls) => page.locator(`#ss-panel tbody td.ss-${cls}`).evaluateAll((tds) => tds.map((td) => td.textContent.trim()));
  const numbers = () => col("n");

  console.log("1. the statement as a table");
  await page.evaluate(() => document.getElementById("ss-btn").click());
  check("a row a fact", await numbers(), ["1", "2", "3", "4", "5", "6", "7"]);
  check("the columns", await page.locator("#ss-panel thead th").allTextContents(), ["#", "Fact", "Evidence", "Status", "Response"]);
  check("each response's status", await col("status"), ["Undisputed", "Disputed", "Disputed in part", "Objection", "Undisputed, qualified", "Disputed", "No response"]);
  check("the fact apart from its evidence, in the real names", [(await col("fact"))[0], (await col("evidence"))[0]], ["Quillmark Builders contracted to renovate the Property on March 3, 2025.", "Marsh Decl., ¶ 4."]);
  check("a response run over a row is whole", (await col("response"))[5], "Disputed. Okafor tendered payment on July 20, 2025, and Quillmark refused it. Evidence: Okafor Depo. 90:2.");
  check("the filters count the facts", await page.locator("#ss-panel .ss-filters button").allTextContents(), ["All 7", "Disputed 3", "Undisputed 2", "Other 2"]);
  check("the count", await page.locator("#ss-panel .ss-count").textContent(), "7 facts");
  if (process.env.SS_SHOT) await page.screenshot({ path: process.env.SS_SHOT });

  console.log("2. the filter and the search");
  await page.locator('#ss-panel .ss-filters button[data-group="disputed"]').click();
  check("disputed only", await numbers(), ["2", "3", "6"]);
  check("…and the count says so", await page.locator("#ss-panel .ss-count").textContent(), "3 of 7 facts");
  if (process.env.SS_SHOT) await page.screenshot({ path: process.env.SS_SHOT.replace(/\.png$/, " disputed.png") });
  await page.locator("#ss-panel .ss-search").fill("roof");
  check("a search within the filter, by any column", await numbers(), ["2", "3"]);
  check("the box keeps the caret", await page.evaluate(() => document.activeElement.className), "ss-search");
  await page.locator('#ss-panel .ss-filters button[data-group="all"]').click();
  await page.locator("#ss-panel .ss-search").fill("okafor");
  check("a search by a real name", await numbers(), ["2", "3", "4", "6"]);
  await page.locator("#ss-panel .ss-search").fill("zebra");
  check("nothing holds the word", [await numbers(), await page.locator("#ss-panel .ss-empty").textContent()], [[], "No fact holds those words."]);
  await page.locator("#ss-panel .ss-search").fill("");

  console.log("3. the sort");
  const sortBy = (f) => page.locator(`#ss-panel thead button[data-sort="${f}"]`).click();
  await sortBy("status");
  check("by status: the disputed first", await numbers(), ["2", "6", "3", "4", "7", "5", "1"]);
  await sortBy("status");
  check("…then backwards, equal rows still in the statement's order", await numbers(), ["1", "5", "7", "4", "3", "2", "6"]);
  await sortBy("status");
  check("…then the statement's own order", await numbers(), ["1", "2", "3", "4", "5", "6", "7"]);
  await sortBy("n");
  await sortBy("n");
  check("by number, backwards", await numbers(), ["7", "6", "5", "4", "3", "2", "1"]);
  check("the heading says which way", await page.locator('#ss-panel thead th[aria-sort="descending"]').textContent(), "#▼");
  await sortBy("n");

  console.log("4. the cites");
  const row = (n) => page.locator(`#ss-panel tbody tr[data-id="${n - 1}"]`);
  check("a placed cite is a link, in the evidence and in the response", [await row(2).locator("td.ss-evidence a.ss-cite").allTextContents(), await row(2).locator("td.ss-response a.ss-cite").allTextContents()], [["Marsh Decl., ¶ 7; Ex. B"], ["Okafor Depo. 45:3-10"]]);
  check("it says where it goes", await row(2).locator("td.ss-evidence a.ss-cite").getAttribute("title"), `Marsh Decl., ¶ 7: opens ${DECL} at PDF page 3`);
  check("the second place one cite names has a link of its own", [await row(2).locator("td.ss-evidence a.ss-chip").allTextContents(), await row(2).locator("td.ss-evidence a.ss-chip").getAttribute("title")], [["Ex. B"], `Marsh Decl., Ex. B: opens ${DECL} at PDF page 5`]);
  check("a cite not placed is marked, and no link", [await row(6).locator("td.ss-response span.ss-cite.open").allTextContents(), await row(6).locator("td.ss-response a").count()], [["Okafor Depo. 90:2"], 0]);
  // The deposition is in the folder and prints no page 90 (cite-check.js).
  check("…and one its source does not have says so", [await row(6).locator("td.ss-response span.ss-cite.missing").count(), await row(6).locator("td.ss-response span.ss-cite").getAttribute("title")], [1, `⚠ Okafor Depo., p. 90 was not found in the evidence. No page of ${DEPO} prints 90. It prints 1, 44–46.`]);
  check("a cite that is found is not marked", await row(2).locator(".ss-cite.missing").count(), 0);
  check("a placed cite the text does not hold as written is still offered", await row(5).locator("td.ss-evidence .ss-chips a").allTextContents(), ["Marsh Decl., ¶ 11"]);
  const [pop] = await Promise.all([context.waitForEvent("page"), row(2).locator("td.ss-response a.ss-cite").click()]);
  await pop.waitForFunction(() => typeof window.__pdfViewerPageCount === "function" && window.__pdfViewerPageCount() === 4, null, { timeout: 20000 });
  check("the link opens the PDF viewer", /\/viewer\/viewer\.html$/.test(pop.url()), true);
  await pop.waitForFunction(() => window.__pdfViewerVisiblePage() === 3, null, { timeout: 20000 }).catch(() => {});
  check("…at the cited page", await pop.evaluate(() => window.__pdfViewerVisiblePage()), 3);
  await pop.close();

  console.log("5. a copy is in the pseudonyms");
  const copied = await page.evaluate(() => {
    const tr = document.querySelector('#ss-panel tbody tr[data-id="1"]');
    const r = document.createRange();
    r.selectNodeContents(tr);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    const dt = new DataTransfer();
    const ev = new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true });
    tr.dispatchEvent(ev);
    sel.removeAllRanges();
    return { text: dt.getData("text/plain"), stopped: ev.defaultPrevented };
  });
  check("the row, its cells apart by tabs, as the file has it", copied, { text: "2\tHarrowgate completed the work on June 30, 2025.\tWrenfield Decl., ¶ 7; Ex. B.\tDisputed\tDisputed. The roof was never finished. Evidence: Pellgrave Depo. 45:3-10.", stopped: true });

  console.log("6. a fact's number goes to its page");
  await row(6).locator("td.ss-n button").click();
  check("the table is shut", await page.locator("#ss-panel").isHidden(), true);
  const atPage = () => { const s = document.getElementById("stage"), p = document.querySelector('.tpage[data-index="1"]'); return !!p && Math.abs(p.getBoundingClientRect().top - s.getBoundingClientRect().top) < 80; };
  await page.waitForFunction(atPage, null, { timeout: 8000 }).catch(() => {});
  check("the text is at the fact's page", await page.evaluate(atPage), true);
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.getElementById("ss-btn").click());
  await page.keyboard.press("Escape");
  check("Escape shuts it", await page.locator("#ss-panel").isHidden(), true);

  console.log("7. a document that is no separate statement");
  await page.evaluate(() => { localStorage.setItem("textReader.reel", "false"); });
  await page.evaluate(() => window.__textReaderOpenDoc("Declaration in Support of Motion.txt"));
  await page.waitForFunction(() => /over eighteen/.test(document.getElementById("pages").textContent) && !/SEPARATE STATEMENT/.test(document.getElementById("pages").textContent), null, { timeout: 15000 }).catch(() => {});
  const alone = await page.evaluate(() => !/SEPARATE STATEMENT/.test(document.getElementById("pages").textContent));
  if (alone) check("no button", await page.evaluate(() => document.getElementById("ss-btn").hidden), true);
  else check("with the statement hung beside it on the reel, the button stays", await page.evaluate(() => document.getElementById("ss-btn").hidden), false);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
