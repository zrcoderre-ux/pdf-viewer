// Browser test for the ▦ Fact table's Briefs column (viewer/text-reader.js
// "FACT TABLE", viewer/fact-cites.js). The owner (2026-12-13), of
// "Fact-to-brief cross-reference. In the fact table, show which brief pages
// argue each UMF, so you can see disputed facts nobody discusses": "do the
// rest".
//
//   1. with the case folder open the table has a Briefs column: for each
//      fact, a brief a line, the pages that cite its number;
//   2. a disputed fact no brief cites says so; Not in a brief shows the
//      uncited facts, and with Disputed the disputed ones nobody discusses;
//   3. the heading sorts by how many pages cite a fact;
//   4. a page opens the brief's PDF there;
//   5. a copy of a row carries its briefs, a brief's name as the file has it;
//   6. a brief saved since is read again when the table is next opened.
//
// Run: node test-fact-briefs-screen.mjs   (from the repo root). Needs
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
const keyOut = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fact-briefs-")), "pseudonym_key.xlsx");
execFileSync("python3", ["-I", "-c", `
import json, sys, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in json.loads(sys.argv[2]): ws.append(r)
wb.save(sys.argv[1])
`, keyOut, JSON.stringify(KEY)]);
const KEY_BYTES = Array.from(fs.readFileSync(keyOut));

const SUB = "Original Text (real names - do not share)";

const SS_TXT = "Opposition Separate Statement.txt";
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
  " 6  | 6. No payment was made after July 15, 2025. Evidence: Wrenfield Decl., ¶ 12. | 6. Disputed. Pellgrave tendered payment on July 20, 2025. |",
  " 9  | 7. Harrowgate recorded its lien on August 1, 2025. Evidence: Ex. C. | 7. Undisputed. |",
].join("\n") + "\n";
// The briefs. The motion's name carries a pseudonym, shown as the real name.
const MOTION = "Harrowgate Memorandum of Points and Authorities", OPP = "Opposition to Motion for Summary Judgment", REPLY = "Reply Brief";
const MOTION_TXT = [
  "====== Page 1 ======", " 1  MEMORANDUM OF POINTS AND AUTHORITIES", " 2  Harrowgate moves for summary judgment.",
  "====== Page 2 (printed p. 1) ======", " 1  Harrowgate contracted to renovate the Property and finished the work. (UMF", " 2  Nos. 1-2.)",
  "====== Page 3 (printed p. 2) ======", " 1  Payment came due and none was made. (UMF 5, 6.) The lien followed. (UMF 7.)",
  "====== Page 4 (printed p. 3) ======", " 1  The work was complete. (UMF 2; see Kessing v. Orlane (1999) 71 Cal.App.4th 88, 92.)",
].join("\n") + "\n";
const OPP_TXT = [
  "====== Page 1 ======", " 1  OPPOSITION", " 2  The roof was never finished. (UMF 2.)",
  "====== Page 2 ======", " 1  Pellgrave tendered payment. (Separate Statement, Fact No. 6.)",
].join("\n") + "\n";
const REPLY_TXT = ["====== Page 1 ======", " 1  REPLY", " 2  The opposition raises no triable issue."].join("\n") + "\n";
const DECL_TXT = ["====== Page 1 ======", " 1  DECLARATION", " 2  1. I am over eighteen. I have read UMF 3 and UMF 4."].join("\n") + "\n";

const browser = await launchBrowser(chromium, CHROME);
try {
  const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: process.env.SS_SHOT ? 2 : 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ EXPORT, SS_TXT, MOTION, OPP, REPLY, MOTION_TXT, OPP_TXT, REPLY_TXT, DECL_TXT, KEY_BYTES }) => {
    const { PDFDocument } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const top = await navigator.storage.getDirectory();
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    try { await top.removeEntry("Case Fact Briefs", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Fact Briefs", { create: true });
    const pdf = async (name, n) => { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([612, 792]); await put(dir, name, await d.save()); };
    await pdf("Opposition Separate Statement.pdf", 2); await pdf(MOTION + ".pdf", 4); await pdf(OPP + ".pdf", 2); await pdf(REPLY + ".pdf", 1);
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(KEY_BYTES));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, SS_TXT, EXPORT);
    await put(text, MOTION + ".txt", MOTION_TXT);
    await put(text, OPP + ".txt", OPP_TXT);
    await put(text, REPLY + ".txt", REPLY_TXT);
    await put(text, "Declaration in Support of Motion.txt", DECL_TXT);
    window.__text = text;
    window.__put = put;
    localStorage.setItem("textReader.reel", "false");
    await window.__textReaderAdoptFolder(dir);
    await window.__textReaderOpenDoc(SS_TXT);
  }, { EXPORT, SS_TXT, MOTION, OPP, REPLY, MOTION_TXT, OPP_TXT, REPLY_TXT, DECL_TXT, KEY_BYTES });
  await page.waitForFunction(() => !document.getElementById("ss-btn").hidden, null, { timeout: 15000 });
  await page.waitForFunction(() => /Marsh Decl/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });

  const col = (cls) => page.locator(`#ss-panel tbody td.ss-${cls}`).evaluateAll((tds) => tds.map((td) => td.textContent.replace(/\s+/g, " ").trim()));
  const numbers = () => col("n");
  const row = (n) => page.locator(`#ss-panel tbody tr[data-id="${n - 1}"]`);
  const read = () => page.waitForFunction(() => !!document.querySelector("#ss-panel .ss-uncited"), null, { timeout: 15000 });

  console.log("1. the Briefs column");
  await page.evaluate(() => document.getElementById("ss-btn").click());
  await read();
  check("the columns", await page.locator("#ss-panel thead th").allTextContents(), ["#", "Fact", "Evidence", "Status", "Response", "Briefs"]);
  check("each fact's brief pages, a brief a line", await col("briefs"), [
    "Motion p. 1", "Motion p. 1, 3 Opposition p. 1", "No brief cites it", "", "Motion p. 2", "Motion p. 2 Opposition p. 2", "Motion p. 2"]);
  check("a page is the printed one where the export says it, and says what it opens", [await row(2).locator("td.ss-briefs a").allTextContents(), await row(2).locator("td.ss-briefs a").first().getAttribute("title")],
    [["p. 1", "3", "p. 1"], "UMF 2: opens Quillmark Memorandum of Points and Authorities at PDF page 2"]);
  check("the brief's whole name, as the reader shows it", await row(1).locator(".ss-brief-name").getAttribute("title"), "Quillmark Memorandum of Points and Authorities");
  check("a declaration that names a fact is no brief", (await col("briefs"))[3], "");
  check("the foot says what was read", /Briefs lists the pages of the 3 briefs in the folder that cite a fact by its number/.test(await page.locator("#ss-panel .ss-foot").textContent()), true);
  if (process.env.SS_SHOT) await page.screenshot({ path: process.env.SS_SHOT });

  console.log("2. the facts no brief cites");
  check("the button counts them", await page.locator("#ss-panel .ss-uncited").textContent(), "Not in a brief 2");
  await page.locator("#ss-panel .ss-uncited").click();
  check("the uncited facts", [await numbers(), await page.locator("#ss-panel .ss-count").textContent()], [["3", "4"], "2 of 7 facts"]);
  await page.locator('#ss-panel .ss-filters button[data-group="disputed"]').click();
  check("with Disputed: the disputed fact nobody discusses", [await numbers(), await page.locator("#ss-panel .ss-uncited").textContent()], [["3"], "Not in a brief 1"]);
  if (process.env.SS_SHOT) await page.screenshot({ path: process.env.SS_SHOT.replace(/\.png$/, " not in a brief.png") });
  await page.locator('#ss-panel .ss-filters button[data-group="undisputed"]').click();
  check("a filter with none says so", [await numbers(), await page.locator("#ss-panel .ss-empty").textContent()], [[], "A brief cites every fact under this filter."]);
  await page.locator("#ss-panel .ss-uncited").click();
  await page.locator('#ss-panel .ss-filters button[data-group="all"]').click();
  check("off again: every fact", await numbers(), ["1", "2", "3", "4", "5", "6", "7"]);

  console.log("3. the sort");
  await page.locator('#ss-panel thead button[data-sort="briefs"]').click();
  check("by brief pages: the uncited first", await numbers(), ["3", "4", "1", "5", "7", "6", "2"]);
  await page.locator('#ss-panel thead button[data-sort="briefs"]').click();
  check("…then the most cited first", await numbers(), ["2", "6", "1", "5", "7", "3", "4"]);
  await page.locator('#ss-panel thead button[data-sort="briefs"]').click();

  console.log("4. a page opens the brief's PDF");
  const [pop] = await Promise.all([context.waitForEvent("page"), row(2).locator("td.ss-briefs a").nth(1).click()]);
  await pop.waitForFunction(() => typeof window.__pdfViewerPageCount === "function" && window.__pdfViewerPageCount() === 4, null, { timeout: 20000 });
  await pop.waitForFunction(() => window.__pdfViewerVisiblePage() === 4, null, { timeout: 20000 }).catch(() => {});
  check("the motion's PDF, at the citing page", [/\/viewer\/viewer\.html$/.test(pop.url()), await pop.evaluate(() => window.__pdfViewerVisiblePage())], [true, 4]);
  await pop.close();
  check("the table is still open", await page.locator("#ss-panel").isHidden(), false);

  console.log("5. a copy of a row");
  const copied = await page.evaluate(() => {
    const tr = document.querySelector('#ss-panel tbody tr[data-id="6"]');
    const r = document.createRange();
    r.selectNodeContents(tr);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    const dt = new DataTransfer();
    tr.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }));
    sel.removeAllRanges();
    return dt.getData("text/plain");
  });
  check("its briefs go with it", copied, "7\tHarrowgate recorded its lien on August 1, 2025.\tEx. C.\tUndisputed\tUndisputed.\tMotion p. 2");

  console.log("6. a brief saved since");
  await page.keyboard.press("Escape");
  await page.evaluate(async ({ REPLY, REPLY_TXT }) => { await window.__put(window.__text, REPLY + ".txt", REPLY_TXT.replace("raises no triable issue.", "raises no triable issue as to the inspection. (UMF 3.)")); }, { REPLY, REPLY_TXT });
  await page.evaluate(() => document.getElementById("ss-btn").click());
  await page.waitForFunction(() => /Reply/.test(document.querySelector('#ss-panel tbody tr[data-id="2"] td.ss-briefs').textContent), null, { timeout: 15000 }).catch(() => {});
  check("is read again", [(await col("briefs"))[2], await page.locator("#ss-panel .ss-uncited").textContent()], ["Reply p. 1", "Not in a brief 1"]);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
