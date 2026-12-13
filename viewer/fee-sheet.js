// fee-sheet.js — the attorney fees review as an Excel workbook (fee-review.js
// reads and matches; xlsx-make.js writes the file).
//
// Four sheets:
//
//   Entries              a row per billing entry: its date, timekeeper,
//                        description, hours, rate and the amount the bill
//                        prints; the objections matched to it; then the
//                        ruling (a pick-list: Allow, Reduce, Strike), the
//                        hours left where it is reduced, and what follows
//                        from them by formula: hours allowed, rate allowed,
//                        fees claimed, fees allowed.
//   Objections to match  every objection that could not be put beside one
//                        entry, with why and the entries it could be. An
//                        entry's number typed in its last column shows the
//                        objection on that entry's row.
//   Timekeepers          a row per timekeeper: the rate claimed, a cell for
//                        the rate allowed (empty: as claimed), and the hours
//                        and fees claimed and allowed.
//   Summary              the lodestar as filed and as allowed, with a cell
//                        for an across-the-board reduction and one for a
//                        multiplier.
//
// Every figure that depends on a ruling is a formula, so the sheet stays
// right as it is ruled on in Excel. Nothing here is a ruling: the cells the
// reader fills are empty (and shaded), and an empty ruling allows the entry
// as billed.
//
// Pure. The text is the export's own, so the pseudonyms.

import { makeWorkbook, cellRef, colLetters } from "./xlsx-make.js";
import { excelSerial, usDate, NO_TIMEKEEPER } from "./fee-review.js";

export const SHEET_FILE = "Attorney Fees Review.xlsx";
export const RULINGS = ["Allow", "Reduce", "Strike"];
export const ENTRIES = "Entries", OPEN = "Objections to match", PEOPLE = "Timekeepers", SUMMARY = "Summary";

// The Entries sheet's columns, by letter.
const E = { id: 0, date: 1, who: 2, desc: 3, hours: 4, rate: 5, amount: 6, objections: 7, grounds: 8, ask: 9, by: 10, hand: 11, ruling: 12, reduced: 13, allowed: 14, rateAllowed: 15, claimed: 16, fees: 17, notes: 18, source: 19, printed: 20 };
const ENTRY_HEADS = ["Entry", "Date", "Timekeeper", "Description", "Hours", "Rate", "Amount billed", "Objections", "Grounds", "Reduction asked", "Matched by", "Matched by hand", "Ruling", "Hours left if reduced", "Hours allowed", "Rate allowed", "Fees claimed", "Fees allowed", "Notes", "Source", "No. on the bill"];
const ENTRY_WIDTHS = [7, 12, 18, 52, 8, 10, 13, 48, 22, 14, 24, 30, 10, 11, 10, 10, 13, 13, 30, 26, 9];
// The Objections to match sheet's.
const O = { id: 0, source: 1, kind: 2, date: 3, who: 4, hours: 5, grounds: 6, text: 7, ask: 8, why: 9, could: 10, entry: 11 };
const OPEN_HEADS = ["Objection", "Source", "Read from", "Date", "Timekeeper", "Hours", "Grounds", "Objection", "Reduction asked", "Why it is not matched", "Entries it could be", "Entry (type its number to match it)"];
const OPEN_WIDTHS = [10, 26, 12, 12, 18, 8, 22, 60, 14, 44, 14, 16];
const KIND_WORDS = { row: "a table", brief: "the brief", general: "the brief" };

const L = (col) => colLetters(col);
const q = (name) => `'${name}'!`;
const pageOf = (x) => `${x.doc}, p. ${x.page + 1}`;
const head = (words) => words.map((w) => ({ v: w, s: "head" }));

/**
 * The review (fee-review.js, buildReview) as the workbook's sheets, for
 * xlsx-make.js. `sources` says what it was read from: { bills: [label],
 * oppositions: [label] }.
 */
export function reviewSheets(review, { sources = { bills: [], oppositions: [] }, made = "" } = {}) {
  const { entries, objections, pairs, open, timekeepers } = review;
  const n = entries.length, last = n + 1;            // the entries stand on rows 2…last
  const openRows = Math.max(open.length, 1) + 1;      // …the open objections on 2…openRows
  const tkLast = Math.max(timekeepers.length, 1) + 1; // …the timekeepers on 2…tkLast
  const col = (c, sheet = "") => `${sheet}$${L(c)}$2:$${L(c)}$${last}`;
  const tk = (c) => `${q(PEOPLE)}$${L(c)}$2:$${L(c)}$${tkLast}`;
  const op = (c) => `${q(OPEN)}$${L(c)}$2:$${L(c)}$${openRows}`;
  const objOf = (i) => objections[i];

  // ---- Entries
  const rows = [head(ENTRY_HEADS)];
  entries.forEach((e, i) => {
    const r = i + 2;
    const at = (c) => cellRef(r, c);
    const mine = pairs.filter((p) => p.entry === e.id);
    const who = e.timekeeper || NO_TIMEKEEPER;
    const grounds = [];
    for (const p of mine) for (const g of objOf(p.objection).grounds) if (!grounds.includes(g.label)) grounds.push(g.label);
    const asks = [];
    for (const p of mine) { const a = objOf(p.objection).ask; if (a && !asks.includes(a)) asks.push(a); }
    const find = `MATCH(${at(E.who)},${tk(0)},0)`;
    const row = new Array(ENTRY_HEADS.length).fill(null);
    row[E.id] = { v: e.id, s: "int" };
    row[E.date] = { v: excelSerial(e.date), s: "date" };
    row[E.who] = { v: who, s: "text" };
    row[E.desc] = { v: e.description, s: "text" };
    row[E.hours] = { v: e.hours, s: "hours" };
    // A rate the bill does not give is the one typed for the timekeeper on the Timekeepers sheet.
    row[E.rate] = e.rate != null ? { v: e.rate, s: "money" } : { f: `IFERROR(INDEX(${tk(1)},${find}),0)`, s: "money" };
    row[E.amount] = { v: e.amount, s: "money" };
    row[E.objections] = { v: mine.map((p) => { const o = objOf(p.objection); return `O${o.id} (${pageOf(o)}): ${o.text}`; }).join("\n"), s: "text" };
    row[E.grounds] = { v: grounds.join("; "), s: "text" };
    row[E.ask] = { v: asks.join("; "), s: "text" };
    row[E.by] = { v: mine.map((p) => `O${objOf(p.objection).id}: ${p.by}`).join("\n"), s: "text" };
    row[E.hand] = { f: `IFERROR(INDEX(${op(O.text)},MATCH(${at(E.id)},${op(O.entry)},0))&IF(COUNTIF(${op(O.entry)},${at(E.id)})>1," (and "&(COUNTIF(${op(O.entry)},${at(E.id)})-1)&" more)",""),"")`, s: "text" };
    row[E.ruling] = { v: "", s: "inputText" };
    row[E.reduced] = { v: "", s: "inputHours" };
    row[E.rateAllowed] = { f: `IFERROR(IF(INDEX(${tk(2)},${find})="",${at(E.rate)},INDEX(${tk(2)},${find})),${at(E.rate)})`, s: "money" };
    if (e.hours != null) {
      row[E.allowed] = { f: `IF(${at(E.ruling)}="Strike",0,IF(AND(${at(E.ruling)}="Reduce",ISNUMBER(${at(E.reduced)})),${at(E.reduced)},${at(E.hours)}))`, s: "hours" };
      row[E.claimed] = { f: `${at(E.hours)}*${at(E.rate)}`, s: "money" };
      row[E.fees] = { f: `${at(E.allowed)}*${at(E.rateAllowed)}`, s: "money" };
    } else {
      // An entry billed as an amount with no hours: allowed or struck whole.
      row[E.allowed] = { v: "", s: "hours" };
      row[E.claimed] = { f: `N(${at(E.amount)})`, s: "money" };
      row[E.fees] = { f: `IF(${at(E.ruling)}="Strike",0,N(${at(E.amount)}))`, s: "money" };
    }
    row[E.notes] = { v: "", s: "inputText" };
    row[E.source] = { v: pageOf(e), s: "text" };
    row[E.printed] = { v: e.n, s: "int" };
    rows.push(row);
  });
  const entriesSheet = {
    name: ENTRIES, rows, cols: ENTRY_WIDTHS, freeze: 1, landscape: true,
    filter: `A1:${cellRef(Math.max(last, 2), ENTRY_HEADS.length - 1)}`,
    lists: n ? [{ range: `${cellRef(2, E.ruling)}:${cellRef(last, E.ruling)}`, choices: RULINGS, title: "Ruling", prompt: "Allow, Reduce or Strike. Left empty, the entry is allowed as billed. For Reduce, type the hours left in the next column." }] : [],
  };

  // ---- Objections to match
  const openSheetRows = [head(OPEN_HEADS)];
  for (const x of open) {
    const o = objOf(x.objection);
    const row = new Array(OPEN_HEADS.length).fill(null);
    row[O.id] = { v: `O${o.id}`, s: "text" };
    row[O.source] = { v: pageOf(o), s: "text" };
    row[O.kind] = { v: KIND_WORDS[o.kind] || o.kind, s: "text" };
    row[O.date] = { v: o.dates.map(usDate).join(", "), s: "text" };
    row[O.who] = { v: o.timekeeper, s: "text" };
    row[O.hours] = { v: o.hours.join(", "), s: "text" };
    row[O.grounds] = { v: o.grounds.map((g) => g.label).join("; "), s: "text" };
    row[O.text] = { v: (o.kind === "row" && o.description ? `[${o.description}] ` : "") + o.text, s: "text" };
    row[O.ask] = { v: o.ask, s: "text" };
    row[O.why] = { v: x.why, s: "text" };
    row[O.could] = { v: x.could.join(", "), s: "text" };
    row[O.entry] = { v: "", s: "inputInt" };
    openSheetRows.push(row);
  }
  if (!open.length) openSheetRows.push([{ v: "Every objection read was matched to an entry.", s: "note" }]);
  const openSheet = { name: OPEN, rows: openSheetRows, cols: OPEN_WIDTHS, freeze: 1, landscape: true, filter: open.length ? `A1:${cellRef(openRows, OPEN_HEADS.length - 1)}` : "" };

  // ---- Timekeepers
  const P_HEADS = ["Timekeeper", "Rate claimed", "Rate allowed (empty: as claimed)", "Hours claimed", "Hours allowed", "Fees claimed", "Fees allowed", "Note"];
  const peopleRows = [head(P_HEADS)];
  timekeepers.forEach((t, i) => {
    const r = i + 2, a = cellRef(r, 0);
    const sum = (c) => `SUMIF(${col(E.who, q(ENTRIES))},${a},${col(c, q(ENTRIES))})`;
    const note = t.rates.length > 1 ? `The entries carry rates of ${t.rates.map((x) => "$" + x).join(" and ")}; each keeps its own unless a rate allowed is typed.`
      : !t.rates.length ? "No rate was read from the bill: type the rate claimed here and the entries take it." : "";
    peopleRows.push([
      { v: t.name, s: "text" }, { v: t.rate == null ? "" : t.rate, s: t.rate == null ? "inputMoney" : "money" }, { v: "", s: "inputMoney" },
      { f: sum(E.hours), s: "hours" }, { f: sum(E.allowed), s: "hours" }, { f: sum(E.claimed), s: "money" }, { f: sum(E.fees), s: "money" }, { v: note, s: "text" },
    ]);
  });
  if (timekeepers.length) {
    const tot = (c) => `SUM(${cellRef(2, c)}:${cellRef(tkLast, c)})`;
    peopleRows.push([{ v: "Total", s: "bold" }, null, null, { f: tot(3), s: "boldHours" }, { f: tot(4), s: "boldHours" }, { f: tot(5), s: "boldMoney" }, { f: tot(6), s: "boldMoney" }]);
  }
  const peopleSheet = { name: PEOPLE, rows: peopleRows, cols: [26, 13, 18, 13, 13, 14, 14, 60], freeze: 1 };

  // ---- Summary
  const sumOf = (c) => `SUM(${col(c, q(ENTRIES))})`;
  const count = (word) => `COUNTIF(${col(E.ruling, q(ENTRIES))},"${word}")`;
  const matched = new Set(pairs.map((p) => p.objection)), stillOpen = new Set(open.map((x) => x.objection));
  const S = [];
  S.push([{ v: "Attorney fees review", s: "title" }]);
  S.push([{ v: `Billing records: ${sources.bills.join("; ") || "none"}`, s: "note" }]);
  S.push([{ v: `Objections: ${sources.oppositions.join("; ") || "none"}`, s: "note" }]);
  S.push([]);
  S.push([{ v: "", s: "head" }, { v: "As filed", s: "head" }, { v: "As allowed", s: "head" }, { v: "Difference", s: "head" }]);
  S.push([{ v: "Hours", s: "text" }, { f: sumOf(E.hours), s: "hours" }, { f: sumOf(E.allowed), s: "hours" }, { f: "B6-C6", s: "hours" }]);
  S.push([{ v: "Lodestar (hours × rate)", s: "text" }, { f: sumOf(E.claimed), s: "money" }, { f: sumOf(E.fees), s: "money" }, { f: "B7-C7", s: "money" }]);
  S.push([{ v: "Sum of the amounts the bill prints", s: "text" }, { f: sumOf(E.amount), s: "money" }, null, null]);
  S.push([]);
  S.push([{ v: "Across-the-board reduction", s: "text" }, { v: 0, s: "inputPercent" }]);
  S.push([{ v: "Multiplier", s: "text" }, { v: 1, s: "inputHours" }]);
  S.push([{ v: "Fees after the reduction and the multiplier", s: "bold" }, { f: "C7*(1-B10)*B11", s: "boldMoney" }]);
  S.push([]);
  S.push([{ v: "Entries", s: "text" }, { v: n, s: "int" }]);
  S.push([{ v: "Entries with an objection matched", s: "text" }, { v: new Set(pairs.map((p) => p.entry)).size, s: "int" }]);
  S.push([{ v: "Objections read", s: "text" }, { v: objections.length, s: "int" }]);
  S.push([{ v: "Objections matched to an entry", s: "text" }, { v: [...matched].filter((i) => !stillOpen.has(i)).length, s: "int" }]);
  S.push([{ v: "Objections left to match by hand", s: "text" }, { v: stillOpen.size, s: "int" }]);
  S.push([{ v: "Entries ruled Allow / Reduce / Strike", s: "text" }, { f: count("Allow"), s: "int" }, { f: count("Reduce"), s: "int" }, { f: count("Strike"), s: "int" }]);
  S.push([]);
  for (const line of [
    "The shaded cells are the ones to fill in: a ruling for an entry (left empty, the entry is allowed as billed), the hours left where it is reduced, a rate allowed for a timekeeper, and the two cells above.",
    "An objection stands beside an entry only where what it says (an entry number, or a date with the timekeeper, the hours or the words of the description) picks out that one entry. The rest are on “Objections to match”, each with the reason.",
    "Where the bill prints an amount and no rate, the rate is the amount over the hours. The names are the case's pseudonyms, as in every file PDF+ writes.",
    made ? `Made by PDF+ on ${made}. Read from the text of the papers by rule; check the figures against the bill before relying on them.` : "Read from the text of the papers by rule; check the figures against the bill before relying on them.",
  ]) S.push([{ v: line, s: "note" }]);
  const summarySheet = { name: SUMMARY, rows: S, cols: [44, 16, 16, 16] };

  return [entriesSheet, openSheet, peopleSheet, summarySheet];
}

/** The review as an .xlsx file's bytes. */
export async function reviewWorkbook(review, opts) {
  return makeWorkbook(reviewSheets(review, opts));
}

/** A name for the sheet that no file of `taken` has: "Attorney Fees Review 2.xlsx". */
export function freeName(taken) {
  const have = new Set([...taken].map((x) => String(x).toLowerCase()));
  if (!have.has(SHEET_FILE.toLowerCase())) return SHEET_FILE;
  const stem = SHEET_FILE.replace(/\.xlsx$/, "");
  for (let k = 2; k < 1000; k++) { const name = `${stem} ${k}.xlsx`; if (!have.has(name.toLowerCase())) return name; }
  return `${stem} ${Date.now()}.xlsx`;
}
