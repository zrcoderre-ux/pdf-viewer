// Tests for the time a motion took where Claude runs were made on its case
// (viewer/motion-time.js): the runs and done times Home notes, which run is
// which motion's, and the share under 9 hours a day.
//
// Run: node test-motion-time.mjs   (from the repo root). Every name is invented.

import { hearingKey, parseStore, serializeStore, markDone, observe, firstRuns, allocate, tookText, dayKey, DAY_MAX_MS } from "./viewer/motion-time.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const at = (m, d, h = 10, min = 0) => new Date(2026, m - 1, d, h, min).getTime();
const H = 3600000;
const mins = (ms) => Math.round(ms / 60000);

console.log("1. keys");
check("case, day and motion", hearingKey({ caseNumber: "25stcv01234", date: at(12, 30), motion: "Demurrer  to FAC" }), "25STCV01234|2026-12-30|demurrer to fac");
check("a case with no hearing date", hearingKey({ undated: { kind: "minor" }, caseNumber: "25stcp00001" }), "undated:25STCP00001");
check("no date: no key", hearingKey({ caseNumber: "25STCV01234", motion: "MSJ" }), "");

console.log("2. what a look notes");
let st = parseStore("");
observe(st, [{ key: "A", folder: "25STCV01234 Acme", done: false, runs: [{ id: "r1", start: at(12, 18, 14) }] }], at(12, 18, 14, 5));
check("a run seen on an open hearing", st.spans.A.runs, { r1: at(12, 18, 14) });
observe(st, [{ key: "A", done: true, runs: [] }], at(12, 19, 11));
check("turned done since the last look (in Excel): the look's time", st.spans.A.done, at(12, 19, 11));
observe(st, [{ key: "A", done: true, runs: [] }], at(12, 20, 9));
check("…a later look does not move it", st.spans.A.done, at(12, 19, 11));
observe(st, [{ key: "B", done: true, runs: [{ id: "r9", start: at(12, 1) }] }], at(12, 20));
check("first seen already done: no done time", [st.spans.B.done, st.spans.B.seenDone], [0, true]);
markDone(st, "C", at(12, 21, 16));
check("Done pressed: that moment", st.spans.C.done, at(12, 21, 16));
observe(st, [{ key: "A", done: false, runs: [] }], at(12, 21));
check("unmarked: the done time goes", st.spans.A.done, 0);
observe(st, [{ key: "D", done: true, doneAt: at(12, 21, 9), runs: [{ id: "r5", start: at(12, 20) }] }], at(12, 21, 10));
check("a no-date case's own done time", st.spans.D.done, at(12, 21, 9));
observe(st, [{ key: "E", done: false, runs: [] }], at(12, 21));
check("nothing to remember: no entry", "E" in st.spans, false);
check("read back as written", parseStore(serializeStore(st)), st);

console.log("3. which run is a motion's");
const two = { spans: {
  A: { folder: "f", runs: { r1: at(12, 10), r2: at(12, 15) }, done: at(12, 12), open: 0, seenDone: true },
  B: { folder: "f", runs: { r1: at(12, 10), r2: at(12, 15) }, done: 0, open: at(12, 16), seenDone: false },
} };
check("a run before the first motion's Done is that motion's; the later one the next's", firstRuns(two), { A: at(12, 10), B: at(12, 15) });
two.spans.A.done = 0;
check("both open: they share the runs", firstRuns(two), { A: at(12, 10), B: at(12, 10) });
check("a run after Done is no part of it", firstRuns({ spans: { A: { runs: { r: at(12, 15) }, done: at(12, 12) } } }), {});

console.log("4. the share");
let g = allocate([{ key: "A", start: at(12, 18, 10), end: at(12, 18, 13) }]);
check("alone, within a day: the whole stretch", [mins(g.A.ms), g.A.shared], [180, 0]);
g = allocate([{ key: "A", start: at(12, 18, 10), end: at(12, 18, 14) }, { key: "B", start: at(12, 18, 12), end: at(12, 18, 16) }]);
check("two at once share the overlap: 2 h + 1 h each", [mins(g.A.ms), mins(g.B.ms), g.A.shared], [180, 180, 1]);
g = allocate([{ key: "A", start: at(12, 18, 16), end: at(12, 19, 11) }]);
check("over a night: 8 h the first day, 9 h of the next 11", g.A.days.map(([d, ms]) => [d, mins(ms)]), [["2026-12-18", 480], ["2026-12-19", 540]]);
g = allocate([{ key: "A", start: at(12, 18, 0), end: at(12, 18, 23, 59) }, { key: "B", start: at(12, 18, 0), end: at(12, 18, 23, 59) }]);
check("two all day: 4.5 h each, 9 h in all", [mins(g.A.ms), mins(g.B.ms)], [270, 270]);
g = allocate([{ key: "A", start: at(12, 18, 0), end: at(12, 18, 12) }], { "2026-12-18": 5 * 3600 });
check("time logged in other cases that day comes off first", mins(g.A.ms), 240);
g = allocate([{ key: "A", start: at(12, 18, 9), end: at(12, 18, 10) }], { "2026-12-18": 10 * 3600 });
check("…and can leave nothing", mins(g.A.ms), 0);
check("the cap", DAY_MAX_MS, 9 * H);

console.log("5. the row's words");
g = allocate([{ key: "A", start: at(12, 18, 16), end: at(12, 19, 11) }]);
const t = tookText(g.A, at(12, 18, 16), at(12, 19, 11), { text: "Took 2 h" });
check("the total", [t.text, t.minutes], ["Took 17 h", 1020]);
check("…the hover", t.title, "17 h from the first Claude run (Dec 18, 4:00 PM) to Done (Dec 19, 11:00 AM) (Dec 18: 8 h; Dec 19: 9 h).\nCounted at most 9 hours a day across every motion.\nWith the case open in PDF+: 2 h.");
check("no stretch: nothing", tookText(g.A, at(12, 19), at(12, 18)), null);
check("day keys are local", dayKey(at(12, 18, 23, 59)), "2026-12-18");

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
