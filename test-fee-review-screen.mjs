// Browser test for the text reader's 🧾 Attorney fees (viewer/text-reader.js
// "ATTORNEY FEES", viewer/fee-review.js, viewer/fee-sheet.js). The owner
// (2026-12-13): "I also want a tool for reviewing attorney fee motions.
// Ideally one that can make an excel sheet and match up objections with
// billing hour records".
//
//   1. a case folder shows 🧾 Attorney fees; the panel ticks the bill and the
//      documents that hold objections, and leaves a second copy of the bill
//      unticked;
//   2. the entries are listed in the real names, each with the objections
//      matched to it; the ones not matched are listed apart with the reason;
//   3. ticking the second copy warns that the hours are counted twice;
//   4. Save Excel sheet writes Attorney Fees Review.xlsx into the case
//      folder, in the pseudonyms, with the rulings' formulas; a second save
//      takes the next name and leaves the first alone;
//   5. an entry's number shows it in its document; the Text Files folder
//      opened alone has no button.
//
// Run: node test-fee-review-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3
// with openpyxl (the key, and reading the sheet back) and a free port in
// 8130-8199; exits 0 with SKIP where any is missing. Every word is invented.
// With FEE_SHOT=<path> it saves a picture of the panel there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import { GRID, INVOICE, OPPOSITION, CHART } from "./test-fee-review-fixtures.mjs";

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
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

// On disk the exports carry the FAKES (Quistrell, Rennick); the key turns
// them back on screen (Marchetti, Lindqvist).
function buildKeyXlsx(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fee-review-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
rows = json.loads(sys.argv[2])
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in rows: ws.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows)]);
  return fs.readFileSync(out);
}
const KEY_BYTES = buildKeyXlsx([
  ["person", "Dana Okafor", "Dana Oakmont", "", "", "spreadsheet", 6],
  ["person-token", "Okafor", "Oakmont", "", "", "spreadsheet", 6],
  ["person-token", "Brandt", "Redwood", "", "", "spreadsheet", 4],
]);
const exportOf = (pages) => pages.map((lines, i) => [`====== Page ${i + 1} ======`, ...lines].join("\n")).join("\n") + "\n";
const BILL = "Decl of Oakmont ISO Motion for Attorney Fees Ex A.txt";
const COPY = "Reply Decl of Oakmont Ex C.txt";
const OPP = "Opposition to Motion for Attorney Fees.txt";
const OBJ = "Objections to Billing Entries.txt";
const DOCS = {
  "Motion for Attorney Fees.txt": "====== Page 1 ======\n 1  Dana Oakmont moves for an award of attorney fees.\n",
  [BILL]: exportOf(GRID),
  [COPY]: exportOf(INVOICE),
  [OPP]: exportOf(OPPOSITION),
  [OBJ]: exportOf(CHART),
};
function readSheet(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fee-sheet-"));
  const file = path.join(dir, "sheet.xlsx");
  fs.writeFileSync(file, Buffer.from(bytes));
  const py = `
import json, sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
out = {"sheets": wb.sheetnames}
e = wb["Entries"]
out["heads"] = [c.value for c in e[1]]
out["row2"] = [c.value if not hasattr(c.value, "isoformat") else c.value.isoformat()[:10] for c in e[2]]
out["rows"] = e.max_row
out["lists"] = [[str(v.sqref), v.formula1] for v in e.data_validations.dataValidation]
out["open"] = [[c.value for c in r][:1] + [r[9].value] for r in wb["Objections to match"].iter_rows(min_row=2)]
out["text"] = " ".join(str(c.value) for ws in wb for r in ws.iter_rows() for c in r if c.value is not None)
print(json.dumps(out))
`;
  return JSON.parse(execFileSync("python3", ["-I", "-c", py, file], { encoding: "utf8" }));
}

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.FEE_SHOT ? 2 : 1 })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ DOCS, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry("Case Fee Review Screen", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Fee Review Screen", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    for (const [name, body] of Object.entries(DOCS)) await put(text, name, body);
    window.__case = dir;
    window.__text = text;
    await window.__textReaderAdoptFolder(dir);
  }, { DOCS, keyBytes: Array.from(KEY_BYTES) });
  await page.waitForFunction(() => !document.getElementById("fee-btn").hidden, null, { timeout: 15000 });
  await page.evaluate(() => window.__textReaderOpenDoc("Motion for Attorney Fees.txt"));
  await page.waitForFunction(() => /Okafor/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  const files = () => page.evaluate(async () => { const out = []; for await (const [n] of window.__case.entries()) out.push(n); return out.sort(); });
  const sheetBytes = (name) => page.evaluate(async (n) => Array.from(new Uint8Array(await (await (await window.__case.getFileHandle(n)).getFile()).arrayBuffer())), name);
  const ticks = (key) => page.locator(`#fee-pop .fe-docs input[data-pick="${key}"]`).evaluateAll((els) => els.map((e) => [e.closest("tr").dataset.name, e.checked]));

  console.log("1. the panel, and the documents it starts from");
  await page.evaluate(() => document.getElementById("fee-btn").click());
  await page.waitForSelector("#fee-pop .fe-row");
  check("the bill is ticked; its second copy and the oppositions' own tables are not", await ticks("bills"), [[BILL, true], [OBJ, false], [OPP, false], [COPY, false]]);
  check("the documents that hold objections are ticked", await ticks("oppositions"), [[OBJ, true], [OPP, true]]);
  check("the count", await page.locator("#fee-pop .fe-count").textContent(), "20 entries, 70.85 hours, $32,763.75 as filed · 28 objections read: 25 matched, 3 to match by hand");

  console.log("2. the entries and their objections");
  const row = (n) => page.locator(`#fee-pop .fe-row[data-id="${n}"]`);
  check("a row for each entry", await page.locator("#fee-pop .fe-row").count(), 20);
  check("the timekeeper in the real name", await row(1).locator(".fe-who").textContent(), "Dana Okafor");
  check("its hours and rate", await row(1).locator(".fe-num").allTextContents(), ["3.50", "$550.00"]);
  check("the objections matched to entry 1, by its number and by the table", await row(1).locator(".fe-o").allTextContents(), [
    "O4 Block billing. The entry lumps three tasks so the time on each cannot be told.",
    "O15 Block billing; includes clerical task (litigation hold letter).",
  ]);
  check("how one was matched is on it", await row(1).locator(".fe-o").first().getAttribute("title"), "Matched by entry number. From Objections to Billing Entries, page 1");
  check("an entry no one objected to has none", await row(2).locator(".fe-o").count(), 0);
  check("the ones not matched, each with why", await page.locator("#fee-pop .fe-open .fe-why").allTextContents(), [
    " No entry is numbered 23.",
    " It names no entry.",
    " No entry is dated 05/01/2024.",
  ]);
  await page.locator("#fee-pop .fe-foot input").check();
  await page.waitForFunction(() => document.querySelectorAll("#fee-pop .fe-row").length < 20);
  check("only the entries objected to", await page.locator("#fee-pop .fe-row").count(), 13);
  await page.locator("#fee-pop .fe-foot input").uncheck();
  await page.waitForFunction(() => document.querySelectorAll("#fee-pop .fe-row").length === 20);
  if (process.env.FEE_SHOT) await page.screenshot({ path: process.env.FEE_SHOT });

  console.log("3. a second copy of the bill");
  await page.locator(`#fee-pop .fe-docs tr[data-name="${COPY}"] input[data-pick="bills"]`).check();
  await page.waitForSelector("#fee-pop .fe-warn");
  check("the warning", /look like the same bill \(100% of one's entries are in the other\)\. Untick one/.test(await page.locator("#fee-pop .fe-warn").textContent()), true);
  check("…and the hours are counted twice until then", /^40 entries, 141\.70 hours/.test(await page.locator("#fee-pop .fe-count").textContent()), true);
  await page.locator(`#fee-pop .fe-docs tr[data-name="${COPY}"] input[data-pick="bills"]`).uncheck();
  await page.waitForFunction(() => !document.querySelector("#fee-pop .fe-warn"));

  console.log("4. Save Excel sheet");
  check("no file is written for looking", (await files()).filter((n) => /xlsx$/.test(n)), ["pseudonym_key.xlsx"]);
  await page.locator("#fee-pop button.primary").click();
  await page.waitForFunction(() => /^Saved /.test(document.querySelector("#fee-pop .fe-note").textContent), null, { timeout: 15000 });
  check("the note says what was written", await page.locator("#fee-pop .fe-note").textContent(), "Saved Attorney Fees Review.xlsx in the case folder: 20 entries, 13 with an objection beside them, 3 objections on the sheet to match by hand. In the pseudonyms.");
  const sheet = readSheet(await sheetBytes("Attorney Fees Review.xlsx"));
  check("its sheets", sheet.sheets, ["Entries", "Objections to match", "Timekeepers", "Summary"]);
  check("a row for each entry under the heads", [sheet.rows, sheet.heads.slice(0, 7), sheet.heads.slice(12, 18)], [21, ["Entry", "Date", "Timekeeper", "Description", "Hours", "Rate", "Amount billed"], ["Ruling", "Hours left if reduced", "Hours allowed", "Rate allowed", "Fees claimed", "Fees allowed"]]);
  check("entry 1, in the pseudonyms", sheet.row2.slice(0, 7), [1, "2024-01-08", "Dana Oakmont", "Review complaint and exhibits; telephone conference with client regarding litigation strategy; draft litigation hold letter.", 3.5, 550, 1925]);
  check("…with its ruling empty and its hours allowed a formula", [sheet.row2[12], sheet.row2[14]], [null, '=IF(M2="Strike",0,IF(AND(M2="Reduce",ISNUMBER(N2)),N2,E2))']);
  check("the Ruling pick-list", sheet.lists, [["M2:M21", '"Allow,Reduce,Strike"']]);
  check("the objections to match, each with why", sheet.open, [["O10", "No entry is numbered 23."], ["O13", "It names no entry."], ["O27", "No entry is dated 05/01/2024."]]);
  check("no real name in the file", /Okafor|Brandt/.test(sheet.text), false);
  check("nothing is written into Text Files", await page.evaluate(async () => { const out = []; for await (const [n] of window.__text.entries()) out.push(n); return out.sort(); }), Object.keys(DOCS).sort());
  await page.locator("#fee-pop button.primary").click();
  await page.waitForFunction(() => /Review 2\.xlsx/.test(document.querySelector("#fee-pop .fe-note").textContent), null, { timeout: 15000 });
  check("a second save takes the next name", (await files()).filter((n) => /^Attorney/.test(n)), ["Attorney Fees Review 2.xlsx", "Attorney Fees Review.xlsx"]);
  check("…and says the first is left as it is", / Attorney Fees Review\.xlsx was already there and is left as it is\.$/.test(await page.locator("#fee-pop .fe-note").textContent()), true);

  console.log("5. an entry in its place; the Text Files folder alone");
  await row(14).locator(".fe-go").click();
  await page.waitForFunction(() => /Billing Records, Matter/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  check("the bill is opened", await page.evaluate(() => /Draft separate statement/.test(document.getElementById("pages").textContent)), true);
  await page.keyboard.press("Escape");
  check("Esc shuts the panel", await page.locator("#fee-pop").isHidden(), true);
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__text));
  await page.waitForTimeout(1500);
  check("no button on the Text Files folder", await page.evaluate(() => document.getElementById("fee-btn").hidden), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
