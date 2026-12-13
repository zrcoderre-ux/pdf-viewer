// Tests for the attorney fees review's reading and matching
// (viewer/fee-review.js; text-reader.js "ATTORNEY FEES"). The owner
// (2026-12-13): "I also want a tool for reviewing attorney fee motions.
// Ideally one that can make an excel sheet and match up objections with
// billing hour records".
//
//   1. dates, numbers and a header's columns;
//   2. a bill as PDF-Linker exports one three ways (a grid behind pipes with
//      its numbers in the margin; two columns run together twice, initials,
//      a summary of rates; │ cells with wrapped descriptions);
//   3. rows with no header, lines of an undrawn table, a row run over a page,
//      totals left out;
//   4. objections: a table's rows, a brief's sentences, a general ask;
//   5. matching: only where one entry is picked out and nothing is against
//      it, the rest left with the reason;
//   6. the documents a folder starts from, and two copies of one bill.
//
// The fixtures (test-fee-review-fixtures.mjs) are invented papers as
// PDF-Linker's own page reader wrote them.
//
// Run: node test-fee-review.mjs   (from the repo root). Every name is invented.

import * as FR from "./viewer/fee-review.js";
import { GRID, INVOICE, COLUMNS, OPPOSITION, CHART } from "./test-fee-review-fixtures.mjs";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const pagesOf = (fx) => fx.map((lines) => ({ lines }));
const one = (lines) => [{ lines }];
const sum = (list, f) => Math.round(list.reduce((n, e) => n + (e[f] || 0), 0) * 100) / 100;

console.log("1. dates, numbers, a header's columns");
check("numeric, ISO and worded dates", FR.findDates("1/8/24, 01-09-2024, 2024-01-10, Jan. 16, 2024, 22 January 2024 and 5-Feb-24").map((d) => d.iso), ["2024-01-08", "2024-01-09", "2024-01-10", "2024-01-16", "2024-01-22", "2024-02-05"]);
check("the days a sentence lists before the year", FR.findDates("billed on February 12 and 13, 2024 to review").map((d) => d.iso), ["2024-02-12", "2024-02-13"]);
check("a date with no year says so", FR.findDates("the March 5 entry").map((d) => d.iso), ["-----03-05"]);
check("no date in a section number, a rate or a day that is none", FR.findDates("section 1021.5, at $450.00, on 13/45/2024 and 2/30/2024"), []);
check("the date a cell opens with", FR.leadDate("01/08/24 DO Review"), { iso: "2024-01-08", rest: "DO Review" });
check("an Excel serial", FR.excelSerial("2024-01-08"), 45299);
check("numbers", ["3.50", "$1,925.00", ".5", "(150.00)", "2.5 hrs", "1,240 pages", "12b"].map((c) => { const n = FR.numberOf(c); return n ? n.v : null; }), [3.5, 1925, 0.5, -150, 2.5, null, null]);
check("a header's columns", ["No.", "Date", "Atty Description", "Hours Amount", "Services Rendered", "Value", "Professional", "Hours Billed", "Plaintiff's Objection", "Requested Reduction", "Entry No.", "Billed By"].map(FR.rolesOf),
  [["number"], ["date"], ["timekeeper", "description"], ["hours", "amount"], ["description"], ["amount"], ["timekeeper"], ["hours"], ["objection"], ["cut"], ["number"], ["timekeeper"]]);
check("a row of entries is no header", FR.headerOf(["01/08/2024", "Dana Oakmont", "Review complaint.", "3.50"]), null);

console.log("2. a bill, three ways");
const grid = FR.parseBilling(pagesOf(GRID));
check("the grid: twenty entries, the total left out", [grid.entries.length, sum(grid.entries, "hours"), sum(grid.entries, "amount")], [20, 70.85, 32763.75]);
check("…its first", grid.entries[0], { page: 0, n: 1, date: "2024-01-08", timekeeper: "Dana Oakmont", hours: 3.5, rate: 550, amount: 1925, description: "Review complaint and exhibits; telephone conference with client regarding litigation strategy; draft litigation hold letter.", rateFrom: "bill" });
check("…numbered by the margin numbers PDF-Linker took the No. column for", grid.entries.map((e) => e.n), Array.from({ length: 20 }, (_x, i) => i + 1));
const inv = FR.parseBilling(pagesOf(INVOICE));
check("the invoice: columns run together are cut apart", [inv.entries.length, sum(inv.entries, "hours"), sum(inv.entries, "amount")], [20, 70.85, 32763.75]);
check("…initials named by the summary, the rate the amount over the hours", inv.entries[2], { page: 0, n: null, date: "2024-01-09", timekeeper: "Luis Redwood", hours: 1.8, rate: 375, amount: 675, description: "Research statute of limitations for breach of written contract.", rateFrom: "amount" });
check("…the summary's people", inv.people, [{ name: "Dana Oakmont", initials: "DO", rate: 550 }, { name: "Luis Redwood", initials: "LB", rate: 375 }, { name: "Mira Castell", initials: "MC", rate: 150 }]);
const cols = FR.parseBilling(pagesOf(COLUMNS));
check("│ cells: a wrapped description is one entry's", [cols.entries.length, sum(cols.entries, "hours"), cols.entries[0].description, cols.entries[0].timekeeper], [20, 70.85, grid.entries[0].description.replace("Redwood", "Redwood"), "DO"]);
check("the three read the same hours a day", [inv, cols].map((b) => b.entries.map((e) => e.date + " " + e.hours).join()), [grid, grid].map((b) => b.entries.map((e) => e.date + " " + e.hours).join()));

console.log("3. no header, an undrawn table, a page break, totals");
const bare = FR.parseBilling(one([
  "| 3/4/24 | Dana Whitaker | Draft motion to compel. | 2.50 | 450.00 | 1,125.00 |",
  "| 3/5/24 | Dana Whitaker | Revise motion to compel; emails with client. | 1.20 | 450.00 | 540.00 |",
  "| 3/5/24 | R. Ollenburg | Cite check. | 0.80 | 200.00 | 160.00 |",
  "| | | Total | 4.50 | | 1,825.00 |",
]));
check("cells read by their shape", bare.entries.map((e) => [e.date, e.timekeeper, e.hours, e.rate, e.amount, e.description]), [
  ["2024-03-04", "Dana Whitaker", 2.5, 450, 1125, "Draft motion to compel."],
  ["2024-03-05", "Dana Whitaker", 1.2, 450, 540, "Revise motion to compel; emails with client."],
  ["2024-03-05", "R. Ollenburg", 0.8, 200, 160, "Cite check."],
]);
const twoFigures = FR.parseBilling(one([
  "| 3/4/24 | DW | Draft motion to compel. | 2.50 | 450.00 |",
  "| 3/5/24 | DW | Revise motion to compel. | 1.20 | 450.00 |",
]));
check("one figure beside the hours that never changes is the rate", twoFigures.entries.map((e) => [e.hours, e.rate, e.amount]), [[2.5, 450, null], [1.2, 450, null]]);
const plain = FR.parseBilling(one([
  "03/04/2024  DW  Draft motion to compel further responses  2.50  1,125.00",
  "            to special interrogatories, set one.",
  "",
  "03/05/2024 DW Revise motion to compel. 1.20 540.00",
  "Total 3.70 1,665.00",
]));
check("lines of an undrawn table, a second line run on", plain.entries.map((e) => [e.date, e.timekeeper, e.hours, e.amount, e.description]), [
  ["2024-03-04", "DW", 2.5, 1125, "Draft motion to compel further responses to special interrogatories, set one."],
  ["2024-03-05", "DW", 1.2, 540, "Revise motion to compel."],
]);
const overPage = FR.parseBilling([
  { lines: ["| Date | Timekeeper | Description | Hours |", "| --- | --- | --- | --- |", "| 03/04/2024 | Dana Whitaker | Draft motion to compel further | 2.50 |"] },
  { lines: ["Whitaker Law Group                                   Page 2", "| Date | Timekeeper | Description | Hours |", "| --- | --- | --- | --- |", "|  |  | responses to special interrogatories. |  |", "| 03/05/2024 | Dana Whitaker | Revise it. | 1.20 |"] },
]);
check("a row run over a page, under the header the bill repeats", overPage.entries.map((e) => [e.page, e.hours, e.description]), [[0, 2.5, "Draft motion to compel further responses to special interrogatories."], [1, 1.2, "Revise it."]]);
check("a brief holds no entries", FR.parseBilling(one([" 1  Plaintiff filed the complaint on January 3, 2023.", " 2  The hearing was set for 04/02/2024 in Department 12."])).entries, []);

console.log("4. objections");
const names = [...new Set(grid.entries.map((e) => e.timekeeper))];
const opp = FR.parseFeeObjections(pagesOf(OPPOSITION), { timekeepers: names });
check("the opposition: four from the brief, fourteen from the table", [opp.length, opp.map((o) => o.kind).join(" ").replace(/(row ?)+/, "rows")], [18, "brief brief general brief rows"]);
check("a sentence's date, timekeeper, hours and quoted words; its ground from the sentence after", [opp[0].dates, opp[0].timekeeper, opp[0].hours, opp[0].description, opp[0].grounds.map((g) => g.id)], [["2024-01-10"], "Mira Castell", [1], "calendar response deadline; file and serve answer; organize pleadings binder.", ["clerical"]]);
check("an ask to strike", [opp[1].dates, opp[1].ask, opp[1].grounds.map((g) => g.id)], [["2024-03-11"], "strike", ["vague"]]);
check("a general ask names no entry", [opp[2].kind, opp[2].dates, opp[2].ask, opp[2].grounds.map((g) => g.id)], ["general", [], "20%", ["block"]]);
check("two days in one sentence", [opp[3].dates, opp[3].hours, opp[3].timekeeper], [["2024-02-12", "2024-02-13"], [6.5, 5.75], "Luis Redwood"]);
check("a table's row", [opp[8].dates, opp[8].timekeeper, opp[8].hours, opp[8].text, opp[8].ask, opp[8].grounds.map((g) => g.label)], [["2024-02-05"], "Oakmont", [3], "Travel time should not be billed at full rate. Reduce by 1.5 hours.", "1.5 hours", ["Travel"]]);
const chart = FR.parseFeeObjections(pagesOf(CHART), { timekeepers: names });
check("entry numbers in sentences", chart.slice(0, 3).map((o) => o.refs), [[7, 8], [17, 18], [9]]);
check("…and in a table whose header calls them the bill's", chart.slice(3).map((o) => [o.refs[0], o.ask]), [[1, "1 hour"], [4, "1 hour"], [12, "2.5 hours"], [13, "3 hours"], [14, "6.4 hours"], [16, "1.2 hours"], [23, "2 hours"]]);
check("entry numbers, ranges and lists", FR.entryRefs("Entries 3, 5 and 9 through 11, and Item No. 40"), [3, 5, 9, 10, 11, 40]);
check("a brief with dates that are not about billing has none", FR.parseFeeObjections(one(["Plaintiff filed the complaint on January 3, 2023. Trial began March 4, 2024."])), []);
check("timekeepers that can be one person", [["Whitaker", "Dana Whitaker"], ["D. Whitaker", "Dana Whitaker"], ["DW", "Dana Whitaker"], ["Mr. Whitaker", "DANA WHITAKER"], ["R. Whitaker", "Dana Whitaker"], ["DO", "Dana Whitaker"], ["Dana", "Dana Whitaker"]].map(([a, b]) => FR.sameTimekeeper(a, b)), [true, true, true, true, false, false, false]);

console.log("5. matching");
const rv = FR.buildReview([{ name: "bill", ...grid }], [{ name: "opp", objections: opp }, { name: "chart", objections: chart }]);
const byObj = (id) => rv.pairs.filter((p) => p.objection === id - 1).map((p) => [p.entry, p.by]);
const whyOf = (id) => rv.open.filter((x) => x.objection === id - 1).map((x) => [x.why, x.could]);
check("the figures", FR.reviewCounts(rv), { entries: 20, hours: 70.85, fees: 32763.75, objections: 28, matched: 25, open: 3, objected: 13 });
check("a sentence, by everything it says", byObj(1), [[4, "date, timekeeper, hours, description"]]);
check("a sentence, by its date and quoted words", byObj(2), [[16, "date, description"]]);
check("a sentence naming two days is put on both", byObj(4), [[10, "date, timekeeper, hours"], [11, "date, timekeeper, hours"]]);
check("a row with a date and a few words of the work, two entries that day", byObj(18), [[14, "date, description"]]);
check("entry numbers", [byObj(19), byObj(20), byObj(22)], [[[7, "entry number"], [8, "entry number"]], [[17, "entry number"], [18, "entry number"]], [[1, "entry number"]]]);
check("left open, with why", [whyOf(3), whyOf(17), whyOf(28)], [[["It names no entry.", []]], [["No entry is dated 05/01/2024.", []]], [["No entry is numbered 23.", []]]]);
const ents = [
  { id: 1, n: null, date: "2024-03-05", timekeeper: "Dana Whitaker", hours: 2, description: "Draft motion to compel." },
  { id: 2, n: null, date: "2024-03-05", timekeeper: "Dana Whitaker", hours: 2, description: "Draft motion to compel." },
  { id: 3, n: null, date: "2024-03-06", timekeeper: "Rhea Ollenburg", hours: 4, description: "Attend deposition of plaintiff." },
  { id: 4, n: null, date: "2025-03-06", timekeeper: "Rhea Ollenburg", hours: 1, description: "Prepare cost memorandum." },
];
const obj = (o) => ({ kind: "row", n: null, ref: false, dates: [], refs: [], timekeeper: "", hours: [], description: "", text: "Excessive.", ...o });
const m = (o) => { const r = FR.matchObjections(ents, [obj(o)]); return r.pairs.length ? r.pairs.map((p) => [p.entry, p.by]) : r.open.map((x) => [x.why, x.could]); };
check("two entries alike: neither is picked", m({ dates: ["2024-03-05"], timekeeper: "Whitaker", hours: [2] }), [["2 entries dated 03/05/2024 fit what it says.", [1, 2]]]);
check("a table's row may rest on its date where the day has one entry", m({ dates: ["2024-03-06"] }), [[3, "date (the only entry that day)"]]);
check("a brief's sentence may not", m({ kind: "brief", dates: ["2024-03-06"] }), [["It gives the date 03/06/2024 and nothing else of the entry (no timekeeper, hours or quoted words).", [3]]]);
check("a brief's hours that are no entry's rule nothing out, and prove nothing", m({ kind: "brief", dates: ["2024-03-06"], hours: [40] }), [["It gives the date 03/06/2024 and nothing else of the entry (no timekeeper, hours or quoted words).", [3]]]);
check("another timekeeper's", m({ dates: ["2024-03-06"], timekeeper: "Whitaker" }), [["No entry dated 03/06/2024 is Whitaker's.", [3]]]);
check("other hours, in a row", m({ dates: ["2024-03-06"], hours: [3.5] }), [["No entry dated 03/06/2024 is for 3.5 hours.", [3]]]);
check("other work", m({ dates: ["2024-03-06"], description: "Research punitive damages standard" }), [["The work it describes is not what the entry dated 03/06/2024 describes.", [3]]]);
check("a day with no year, in two years of the bill", m({ kind: "brief", dates: ["-----03-06"], timekeeper: "Ollenburg" }), [["It gives 03/06 with no year, and the bill has that day in 2024 and 2025.", []]]);
check("a day with no year, in one", m({ kind: "brief", dates: ["-----03-05"], timekeeper: "Whitaker", hours: [2], description: "motion to compel" })[0][0], "2 entries dated 03/05/2024 fit what it says.");
check("an entry number where the bill prints none", m({ kind: "brief", refs: [3] }), [["It names entry 3, and the billing records print no entry numbers.", []]]);
check("a row's own number is not taken for the bill's", m({ n: 3 }), [["Its row gives a number (3) and no date, and its header does not say the number is the bill's.", []]]);
const numbered = ents.map((e) => ({ ...e, n: e.id * 10 }));
check("an entry number whose row gives another date", FR.matchObjections(numbered, [obj({ refs: [30], dates: ["2024-03-07"] })]).open.map((x) => x.why), ["Entry 30 is dated 03/06/2024; the objection says 03/07/2024."]);

console.log("6. the documents to start from");
const docs = [
  { name: "Motion for Attorney Fees.txt", entries: [], objections: [] },
  { name: "Whitaker Decl Ex A.txt", entries: grid.entries, objections: [] },
  { name: "Reply Decl Ex C.txt", entries: inv.entries, objections: [] },
  { name: "Opposition.txt", entries: FR.parseBilling(pagesOf(OPPOSITION)).entries, objections: opp },
  { name: "Reply Brief.txt", entries: [], objections: [obj({ kind: "brief" })] },
];
check("the bill once, and the papers that object", FR.defaultPicks(docs), { bills: ["Whitaker Decl Ex A.txt"], oppositions: ["Opposition.txt"] });
check("two copies of one bill", [FR.overlap(grid.entries, inv.entries), FR.overlap(grid.entries, bare.entries)], [1, 0]);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
