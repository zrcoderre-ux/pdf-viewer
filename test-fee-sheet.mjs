// Tests for the attorney fees review's Excel sheet (viewer/fee-sheet.js) and
// the workbook writer under it (viewer/xlsx-make.js).
//
//   1. xlsx-make: a workbook of text, numbers and formulas that PDF+'s own
//      reader (xlsx-read.js) reads back; a cell that starts with "=" is text
//      unless it is given as a formula; names and bad characters made safe;
//   2. the review's four sheets: an entry's row, its objections, the cells
//      left to fill in, the ones not matched, the timekeepers;
//   3. the sheet ruled on and calculated by LibreOffice (skipped where
//      soffice or python3 with openpyxl is missing): Strike, Reduce, a rate
//      allowed, an objection matched by hand, the lodestar as filed and as
//      allowed.
//
// Run: node test-fee-sheet.mjs   (from the repo root). Every name is invented.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as FR from "./viewer/fee-review.js";
import * as FSH from "./viewer/fee-sheet.js";
import { makeWorkbook, sheetName } from "./viewer/xlsx-make.js";
import { parseXlsx } from "./viewer/xlsx-read.js";
import { GRID, OPPOSITION, CHART } from "./test-fee-review-fixtures.mjs";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const pagesOf = (fx) => fx.map((lines) => ({ lines }));

console.log("1. the workbook writer");
const wb = await makeWorkbook([
  { name: "First: one/two", rows: [[{ v: "Head", s: "head" }, "plain"], ["=SUM(1,2)", 3.5, { f: "=B2*2", s: "money" }], [null, { v: "a\u0001b <&> c", s: "text" }]], cols: [10, 20], freeze: 1, filter: "A1:C3", lists: [{ range: "A2:A3", choices: ["Allow", "Reduce"] }] },
  { name: "Second", rows: [["x"]] },
]);
const back = await parseXlsx(wb);
check("PDF+'s reader reads it back", back.sheets.map((s) => [s.name, s.rows.map((r) => r.map((c) => (c == null ? "" : String(c))))]), [["First one two", [["Head", "plain"], ["=SUM(1,2)", "3.5", ""], ["", "ab <&> c"]]], ["Second", [["x"]]]]);
check("a sheet's name made one Excel takes", [sheetName("A/B: [c]*?"), sheetName("x".repeat(40)).length, sheetName("")], ["A B c", 31, "Sheet"]);
let threw = "";
try { await makeWorkbook([{ name: "A", rows: [] }, { name: "a", rows: [] }]); } catch (e) { threw = e.message; }
check("two sheets may not share a name", threw, "xlsx: two sheets share a name");

console.log("2. the review's sheets");
const grid = FR.parseBilling(pagesOf(GRID));
const names = [...new Set(grid.entries.map((e) => e.timekeeper))];
const review = FR.buildReview([{ name: "Bill.txt", label: "Bill", ...grid }], [
  { name: "Opp.txt", label: "Opposition", objections: FR.parseFeeObjections(pagesOf(OPPOSITION), { timekeepers: names }) },
  { name: "Chart.txt", label: "Chart", objections: FR.parseFeeObjections(pagesOf(CHART), { timekeepers: names }) },
]);
const sheets = FSH.reviewSheets(review, { sources: { bills: ["Bill"], oppositions: ["Opposition", "Chart"] }, made: "12/13/2026" });
const [entries, open, people, summary] = sheets;
const val = (c) => (c == null ? null : c.f != null ? "=" + c.f : c.v);
check("the sheets", sheets.map((s) => s.name), ["Entries", "Objections to match", "Timekeepers", "Summary"]);
check("a row for each entry under the header", entries.rows.length, 21);
check("entry 9: what the bill says", entries.rows[9].slice(0, 7).map(val), [9, 45327, "Dana Oakmont", "Prepare for and attend case management conference; travel to and from courthouse.", 3, 550, 1650]);
check("…its objections, grounds, the reduction asked and how each was matched", entries.rows[9].slice(7, 11).map(val), [
  "O9 (Opposition, p. 1): Travel time should not be billed at full rate. Reduce by 1.5 hours.\nO21 (Chart, p. 1): Entry 9 includes non-compensable travel.",
  "Travel", "1.5 hours", "O9: date, timekeeper, hours, description\nO21: entry number",
]);
check("…the cells to fill are empty and shaded", [entries.rows[9][12], entries.rows[9][13], entries.rows[9][18]], [{ v: "", s: "inputText" }, { v: "", s: "inputHours" }, { v: "", s: "inputText" }]);
check("…and what follows from them is formulas", entries.rows[9].slice(14, 18).map(val), [
  '=IF(M10="Strike",0,IF(AND(M10="Reduce",ISNUMBER(N10)),N10,E10))',
  "=IFERROR(IF(INDEX('Timekeepers'!$C$2:$C$4,MATCH(C10,'Timekeepers'!$A$2:$A$4,0))=\"\",F10,INDEX('Timekeepers'!$C$2:$C$4,MATCH(C10,'Timekeepers'!$A$2:$A$4,0))),F10)",
  "=E10*F10", "=O10*P10",
]);
check("the Ruling pick-list covers the entries", entries.lists.map((l) => [l.range, l.choices]), [["M2:M21", ["Allow", "Reduce", "Strike"]]]);
check("the objections not matched, with why", open.rows.slice(1).map((r) => [val(r[0]), val(r[2]), val(r[9]), val(r[11])]), [["O3", "the brief", "It names no entry.", ""], ["O17", "a table", "No entry is dated 05/01/2024.", ""], ["O28", "a table", "No entry is numbered 23.", ""]]);
check("a row's own description stands before its objection there", val(open.rows[2][7]), "[Prepare for trial.] Not incurred in this action.");
check("the timekeepers and their one rate each", people.rows.slice(1, 4).map((r) => [val(r[0]), val(r[1]), val(r[2])]), [["Dana Oakmont", 550, ""], ["Luis Redwood", 375, ""], ["Mira Castell", 150, ""]]);
check("the lodestar's row", summary.rows[6].map(val), ["Lodestar (hours × rate)", "=SUM('Entries'!$Q$2:$Q$21)", "=SUM('Entries'!$R$2:$R$21)", "=B7-C7"]);
const noRate = FR.buildReview([{ name: "b", entries: [{ page: 0, n: null, date: "2024-03-04", timekeeper: "", hours: 2, rate: null, amount: null, description: "Draft." }], people: [] }], []);
const nr = FSH.reviewSheets(noRate);
check("no rate read: the entry takes the one typed for its timekeeper", [val(nr[0].rows[1][2]), val(nr[0].rows[1][5]), nr[2].rows[1][1], val(nr[2].rows[1][7])], ["(timekeeper not read)", "=IFERROR(INDEX('Timekeepers'!$B$2:$B$2,MATCH(C2,'Timekeepers'!$A$2:$A$2,0)),0)", { v: "", s: "inputMoney" }, "No rate was read from the bill: type the rate claimed here and the entries take it."]);
check("nothing to match by hand says so", val(nr[1].rows[1][0]), "Every objection read was matched to an entry.");
check("a name no file has", [FSH.freeName([]), FSH.freeName(["attorney fees review.xlsx"]), FSH.freeName(["Attorney Fees Review.xlsx", "Attorney Fees Review 2.xlsx"])], ["Attorney Fees Review.xlsx", "Attorney Fees Review 2.xlsx", "Attorney Fees Review 3.xlsx"]);

console.log("3. ruled on, and calculated by LibreOffice");
let can = true;
try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); execFileSync("soffice", ["--version"], { stdio: "ignore" }); } catch { can = false; }
if (!can) console.log("  SKIP  soffice or python3 with openpyxl is not available");
else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fee-sheet-"));
  const file = path.join(dir, "review.xlsx");
  fs.writeFileSync(file, await FSH.reviewWorkbook(review, { sources: { bills: ["Bill"], oppositions: ["Opposition", "Chart"] } }));
  const py = `
import json, sys, subprocess, os, openpyxl
src, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src)
e = wb["Entries"]
e["M2"] = "Strike"; e["M3"] = "Allow"; e["M5"] = "Reduce"; e["N5"] = 0.5; e["M10"] = "Reduce"; e["N10"] = 1.5; e["M11"] = "Reduce"
wb["Objections to match"]["L2"] = 3
wb["Timekeepers"]["C3"] = 300
wb["Summary"]["B10"] = 0.1
ruled = os.path.join(out, "ruled.xlsx"); wb.save(ruled)
subprocess.run(["soffice", "-env:UserInstallation=file://" + os.path.join(out, "profile"), "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", os.path.join(out, "calc"), ruled], check=True, capture_output=True)
v = openpyxl.load_workbook(os.path.join(out, "calc", "ruled.xlsx"), data_only=True)
e, t, s = v["Entries"], v["Timekeepers"], v["Summary"]
r = lambda x: round(x, 2) if isinstance(x, (int, float)) else x
print(json.dumps({
  "rows": {str(n): [r(e.cell(n, c).value) for c in (15, 16, 17, 18)] for n in (2, 3, 5, 10, 11, 12)},
  "hand": [e.cell(4, 12).value, e.cell(5, 12).value],
  "people": [[r(c) for c in row[:7]] for row in t.iter_rows(min_row=2, values_only=True)],
  "hours": [r(c.value) for c in s[6]][1:], "lodestar": [r(c.value) for c in s[7]][1:], "printed": r(s["B8"].value), "after": r(s["B12"].value), "ruled": [c.value for c in s[19]][1:],
}))
`;
  const got = JSON.parse(execFileSync("python3", ["-I", "-c", py, file, dir], { encoding: "utf8", timeout: 240000 }));
  check("Strike, Allow, Reduce to a figure, Reduce with none typed yet, not ruled on (hours allowed, rate allowed, claimed, allowed)", got.rows, {
    2: [0, 550, 1925, 0], 3: [2.2, 550, 1210, 1210], 5: [0.5, 150, 150, 75], 10: [1.5, 550, 1650, 825], 11: [6.5, 300, 2437.5, 1950], 12: [5.75, 300, 2156.25, 1725],
  });
  check("an entry number typed beside an open objection shows it on that entry", [got.hand[0] && got.hand[0].slice(0, 45), got.hand[1]], ["Defendant's counsel also engaged in pervasive", null]);
  check("the timekeepers: hours and fees claimed and allowed, a rate allowed typed for one", got.people, [
    ["Dana Oakmont", 550, null, 39.9, 34.9, 21945, 19195], ["Luis Redwood", 375, 300, 27.45, 27.45, 10293.75, 8235], ["Mira Castell", 150, null, 3.5, 3, 525, 450], ["Total", null, null, 70.85, 65.35, 32763.75, 27880],
  ]);
  check("the hours and the lodestar as filed, as allowed, and the difference", [got.hours, got.lodestar, got.printed], [[70.85, 65.35, 5.5], [32763.75, 27880, 4883.75], 32763.75]);
  check("the fees after a ten percent reduction", got.after, 25092);
  check("the rulings counted", got.ruled, [1, 3, 1]);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
