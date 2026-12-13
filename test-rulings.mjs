// Tests for the ruling Home keeps for each hearing, by case
// (viewer/rulings.js): which case a hearing is filed under, a ruling set,
// replaced and taken away, the log read and written, and what a hearing's
// row says of its case's other rulings.
//
// Run: node test-rulings.mjs   (from the repo root). Every name is invented.

import {
  parseLog, serializeLog, caseKey, dayKey, rulingOf, setRuling, prune, othersFor, dayText, lineText, historyChip,
  QUICK, KEEP_DAYS, RULING_MAX,
} from "./viewer/rulings.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
  }
}
const at = (y, m, d, h = 10) => new Date(y, m - 1, d, h).getTime();
const hearing = (date, motion, more = {}) => ({ caseNumber: "25STCV12345", caseName: "25STCV12345 ACME v. Roe", date, motion, ...more });
const NOW = at(2026, 12, 13);

console.log("1. which case");
check("by its number", caseKey(hearing(at(2026, 11, 3), "Demurrer")), "25STCV12345");
check("…however the number is cased or spaced", caseKey({ caseNumber: " 25stcv12345 ", caseName: "x" }), "25STCV12345");
check("no number: by the words of its name", caseKey({ caseName: "Doe  v. Globex, Inc." }), "name:doe v globex inc");
check("neither: no key", caseKey({ caseName: "" }), "");
check("the day of a hearing", dayKey(at(2026, 11, 3, 23)), "2026-11-03");
check("…none for no date", [dayKey(null), dayKey(""), dayKey("words")], ["", "", ""]);

console.log("2. a ruling set, replaced, taken away");
const log = parseLog("");
const dem = hearing(at(2026, 11, 3), "Demurrer");
check("none to start", rulingOf(log, dem), null);
setRuling(log, dem, "  Sustained with   leave to amend ", at(2026, 11, 3, 15));
check("set, its spaces tidied", rulingOf(log, dem), { day: "2026-11-03", motion: "Demurrer", ruling: "Sustained with leave to amend", at: at(2026, 11, 3, 15) });
check("…the case's name kept with it", log.cases["25STCV12345"].name, "25STCV12345 ACME v. Roe");
setRuling(log, dem, "Overruled", at(2026, 11, 4));
check("another replaces it", [log.cases["25STCV12345"].list.length, rulingOf(log, dem).ruling], [1, "Overruled"]);
check("the motion matched whatever its case", rulingOf(log, hearing(at(2026, 11, 3), " demurrer ")).ruling, "Overruled");
check("another motion that day has none", rulingOf(log, hearing(at(2026, 11, 3), "Motion to Strike")), null);
check("the same motion another day has none", rulingOf(log, hearing(at(2026, 12, 20), "Demurrer")), null);
setRuling(log, hearing(at(2026, 11, 3), "Motion to Strike"), "Moot", at(2026, 11, 4));
check("two motions a day, each its own", log.cases["25STCV12345"].list.map((e) => e.ruling), ["Overruled", "Moot"]);
setRuling(log, dem, "   ", at(2026, 11, 5));
check("nothing takes it away", [rulingOf(log, dem), log.cases["25STCV12345"].list.length], [null, 1]);
setRuling(log, hearing(at(2026, 11, 3), "Motion to Strike"), "", at(2026, 11, 5));
check("…and the last one gone, the case is", Object.keys(log.cases), []);
setRuling(log, { caseName: "" }, "Granted", NOW);
check("a hearing with no case is kept nowhere", Object.keys(log.cases), []);
setRuling(log, dem, "x".repeat(RULING_MAX + 50), NOW);
check("a ruling is cut at its limit", rulingOf(log, dem).ruling.length, RULING_MAX);
check("the dispositions offered are few and distinct", [QUICK.length <= 12, new Set(QUICK).size === QUICK.length, QUICK.includes("Granted in part")], [true, true, true]);

console.log("3. the log read and written");
const kept = parseLog("");
setRuling(kept, dem, "Sustained with leave to amend", at(2026, 11, 3));
setRuling(kept, hearing(at(2026, 12, 20), "Motion to Compel Further Responses"), "Granted in part", at(2026, 12, 20));
setRuling(kept, { caseName: "Doe v. Globex, Inc.", date: at(2026, 12, 1), motion: "Motion for Summary Judgment" }, "Denied", at(2026, 12, 1));
check("written and read back the same", parseLog(serializeLog(kept)), kept);
check("not a log: empty", [parseLog("nonsense"), parseLog("[]"), parseLog('{"cases":7}')], [{ cases: {} }, { cases: {} }, { cases: {} }]);
check("a damaged entry is left out, the rest kept", parseLog(JSON.stringify({ v: 1, cases: {
  A: { name: "A", list: [{ day: "2026-11-03", motion: "Demurrer", ruling: "Overruled", at: 5 }, { day: "2026-11-03", ruling: "" }, null, { day: "yesterday", motion: 7, ruling: "Moot" }] },
  B: { name: "B", list: "none" }, C: { list: [] },
} })), { cases: { A: { name: "A", list: [{ day: "2026-11-03", motion: "Demurrer", ruling: "Overruled", at: 5 }, { day: "", motion: "7", ruling: "Moot", at: 0 }] } } });
const old = parseLog(serializeLog(kept));
check("nothing dropped inside the keep window", Object.keys(prune(parseLog(serializeLog(kept)), NOW + (KEEP_DAYS - 30) * 86400000).cases).length, 2);
prune(old, at(2026, 12, 10) + KEEP_DAYS * 86400000);
check("a ruling written longer ago than that is dropped, and a case left with none", [Object.keys(old.cases), old.cases["25STCV12345"].list.map((e) => e.ruling)], [["25STCV12345"], ["Granted in part"]]);

console.log("4. the case's other rulings");
const back = hearing(at(2027, 2, 9), "Motion for Summary Judgment");
check("a case that comes back: its rulings, the latest hearing first", othersFor(kept, back).map(lineText), [
  "Dec 20, 2026 · Motion to Compel Further Responses: Granted in part",
  "Nov 3, 2026 · Demurrer: Sustained with leave to amend",
]);
check("…found by number, whatever the sheet calls the case that day", othersFor(kept, { caseNumber: "25STCV12345", caseName: "ACME", date: at(2027, 2, 9), motion: "MSJ" }).length, 2);
check("a hearing's own ruling is not among them", othersFor(kept, dem).map((e) => e.ruling), ["Granted in part"]);
check("another case's are not", othersFor(kept, { caseNumber: "24STCV00077", caseName: "24STCV00077 Poe v. Initech", date: at(2027, 2, 9), motion: "Demurrer" }), []);
check("a case with no number: by name", othersFor(kept, { caseName: "DOE v. Globex Inc", date: at(2027, 1, 5), motion: "Motion to Tax Costs" }).map((e) => e.ruling), ["Denied"]);
check("what the row says", historyChip(kept, back), { count: 2, text: "2 rulings",
  title: "Rulings you recorded on other hearings in 25STCV12345:\n• Dec 20, 2026 · Motion to Compel Further Responses: Granted in part\n• Nov 3, 2026 · Demurrer: Sustained with leave to amend\n(click to see them under the row)" });
check("…one", historyChip(kept, dem).text, "1 ruling");
check("…nothing where there are none", historyChip(kept, { caseNumber: "24STCV00077", date: NOW, motion: "Demurrer" }), null);
check("a day said", [dayText("2026-01-09"), dayText("")], ["Jan 9, 2026", "No date"]);
check("a ruling with no motion or day", lineText({ day: "", motion: "", ruling: "Denied" }), "No date · Denied");

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
