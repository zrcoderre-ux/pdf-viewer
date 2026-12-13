// Tests for Home's weeks ahead (viewer/workload.js): what a done hearing
// teaches its motion type, what a motion weighs, the weeks laid out Monday to
// Friday, and which days are heavy.
//
// Run: node test-workload.mjs   (from the repo root). Every name is invented.

import {
  tagsOf, parseStore, serializeStore, learn, rates, estimate, usualDay, mondayOf, weeksAhead, loadText, dayTitle, basisText,
  KEEP_DAYS, SAMPLE_MIN,
} from "./viewer/workload.js";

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
const at = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();
// Sunday, December 13, 2026, 10 AM.
const NOW = at(2026, 12, 13, 10);

console.log("1. a motion's type");
check("one motion", tagsOf("Motion for Summary Judgment"), ["MSJ"]);
check("two in one cell, one tag each", tagsOf("Demurrer; Motion to Strike"), ["Demurrer", "Strike"]);
check("the same twice is one", tagsOf("Demurrer; Demurrer"), ["Demurrer"]);
check("an empty cell is a motion all the same", tagsOf(""), ["Motion"]);

console.log("2. what a done hearing teaches");
const store = parseStore("");
const done = [
  { name: "25STCV00001 ACME", date: at(2026, 12, 1), motion: "Motion for Summary Judgment", seconds: 200 * 60, text: 50 * 60 },
  { name: "25STCV00002 Globex", date: at(2026, 12, 2), motion: "Demurrer", seconds: 60 * 60, text: 0 },
  { name: "25STCV00003 Initech", date: at(2026, 12, 3), motion: "Demurrer", seconds: 80 * 60, text: 0 },
  { name: "25STCV00004 Umbrella", date: at(2026, 12, 4), motion: "Demurrer", seconds: 300 * 60, text: 0 },
  { name: "25STCV00005 Hooli", date: at(2026, 12, 4), motion: "Demurrer; Motion to Strike", seconds: 100 * 60, text: 0 },
  { name: "25STCV00006 Stark", date: at(2026, 12, 7), motion: "Motion to Compel Further Responses", seconds: 2 * 60, text: 0 },
];
check("the store changes", learn(store, done, NOW), true);
check("…a sample a hearing, by folder and day", store.samples["25STCV00001 ACME|2026-12-01"], { tags: ["MSJ"], minutes: 200, without: 150, day: "2026-12-01" });
check(`…none for a folder with under ${SAMPLE_MIN} minutes`, Object.keys(store.samples).some((k) => k.includes("Stark")), false);
check("the same again changes nothing", learn(store, done, NOW), false);
check("more time on a folder is taken up", [learn(store, [{ ...done[1], seconds: 70 * 60 }], NOW), store.samples["25STCV00002 Globex|2026-12-02"].minutes], [true, 70]);
learn(store, [done[1]], NOW);
const two = parseStore("");
learn(two, [{ name: "F", date: at(2026, 12, 1), motion: "Demurrer", seconds: 120 * 60 }, { name: "F", date: at(2026, 12, 8), motion: "Motion to Strike", seconds: 120 * 60 }], NOW);
check("two done hearings in one folder share its time", Object.values(two.samples).map((s) => s.minutes), [60, 60]);
const old = parseStore("");
learn(old, [{ name: "G", date: NOW - (KEEP_DAYS + 2) * 86400000, motion: "Demurrer", seconds: 3600 }], NOW);
check(`a sample ${KEEP_DAYS} days past its hearing is dropped`, Object.keys(old.samples), []);
check("the store reads back as written", parseStore(serializeStore(store)), store);
check("…and anything else reads as empty", [parseStore("{").samples, parseStore('{"samples":{"a":{"tags":[],"minutes":50,"day":"2026-12-01"},"b":{"tags":["MSJ"],"minutes":"x","day":"2026-12-01"}}}').samples], [{}, {}]);

console.log("3. what a motion weighs");
const r = rates(store);
check("the median of its type's samples (one long demurrer does not move it)", r.types.Demurrer, { n: 4, minutes: 70 });
check("…a two-motion row's time shared between its types", r.types.Strike, { n: 1, minutes: 50 });
check("every motion's median", r.all, { n: 6, minutes: 70 });
check("a type done before", estimate("Demurrer", r), { minutes: 70, known: true, parts: [{ tag: "Demurrer", minutes: 70, n: 4 }] });
check("two motions on a row add up", estimate("Demurrer; Motion to Strike", r).minutes, 120);
check("a type not done yet weighs the median of all, and says so", estimate("Motion to Compel Arbitration", r), { minutes: 70, known: false, parts: [{ tag: "Compel Arbitration", minutes: 70, n: 0 }] });
check("with nothing logged, no time", estimate("Demurrer", rates(parseStore(""))).minutes, null);

console.log("4. a usual day's logged work");
const log = { cases: { A: { days: { "2026-12-01": 7200, "2026-12-02": 3600, "2026-12-03": 600 } }, B: { days: { "2026-12-01": 3600, "2026-12-04": 10800, "2026-12-07": 14400, "2026-12-08": 9000 } } } };
check("the median of the days with half an hour or more, every case together", usualDay(log), { minutes: 180, days: 5 });
check("none until five such days", usualDay({ cases: { A: { days: { "2026-12-01": 7200 } } } }), { minutes: 0, days: 1 });

console.log("5. the weeks ahead");
check("a week starts on its Monday", [mondayOf(NOW), mondayOf(at(2026, 12, 14, 9)), mondayOf(at(2026, 12, 18, 23))], [at(2026, 12, 7), at(2026, 12, 14), at(2026, 12, 14)]);
const NOW2 = at(2026, 12, 15, 10); // Tuesday
const H = (d, motion, mark = "") => ({ date: at(2026, 12, d), motion, mark });
const hearings = [
  H(14, "Demurrer"), // yesterday
  H(15, "Demurrer"), H(15, "Motion for Summary Judgment", "done"),
  H(16, "Motion for Summary Judgment"), H(16, "Demurrer; Motion to Strike"), H(16, "Motion to Compel Arbitration"),
  H(17, "Demurrer", "off"),
  H(22, "Demurrer"),
  { date: 0, dateText: "TBD", motion: "Demurrer", mark: "" },
];
const v = weeksAhead(hearings, NOW2, r, usualDay(log));
check("four weeks, Monday to Friday", [v.weeks.length, v.weeks.map((w) => w.label), v.weeks[0].days.map((d) => d.weekday + " " + d.label)],
  [4, ["This week", "Next week", "Dec 28 – Jan 1", "Jan 4 – Jan 8"], ["Mon Dec 14", "Tue Dec 15", "Wed Dec 16", "Thu Dec 17", "Fri Dec 18"]]);
const [mon, tue, wed, thu] = v.weeks[0].days;
check("a day gone by is shown and weighs nothing", [mon.past, mon.count, mon.left, mon.minutes], [true, 1, 0, 0]);
check("today: the done hearing counted, not weighed", [tue.today, tue.count, tue.left, tue.minutes, tue.guess], [true, 2, 1, 70, false]);
check("a day's motions add up, a type not done yet marked a guess", [wed.count, wed.left, wed.minutes, wed.guess, wed.tags], [3, 3, 390, true, [["Compel Arbitration", 1], ["Demurrer", 1], ["MSJ", 1], ["Strike", 1]]]);
check("an off-calendar hearing is left out", [thu.count, thu.left], [0, 0]);
check("heavy: more than a usual day's logged work", [wed.heavy, tue.heavy, wed.why], [true, false, "more than a usual day's logged work (3 h, the median of 5 days)"]);
check("the week's total", [v.weeks[0].count, v.weeks[0].left, v.weeks[0].minutes, v.weeks[1].left, v.weeks[1].minutes], [6, 4, 460, 1, 70]);
check("the heaviest day sets the bars", [v.top, v.timed], [390, true]);
const v2 = weeksAhead([H(15, "Demurrer"), H(16, "Demurrer"), H(17, "Demurrer"), H(18, "Demurrer"), H(18, "Motion for Summary Judgment"), H(18, "Demurrer")], NOW2, r);
check("with no usual day yet: one and a half times the usual hearing day ahead", v2.weeks[0].days.map((d) => d.heavy), [false, false, false, false, true]);
check("on a weekend the weeks start at the coming Monday", [weeksAhead(hearings, NOW, r).weeks.map((w) => w.label), weeksAhead(hearings, NOW, r).weeks[0].days[0].label, weeksAhead(hearings, at(2026, 12, 12, 9), r).weeks[0].days[0].label], [["Next week", "Dec 21 – Dec 25", "Dec 28 – Jan 1", "Jan 4 – Jan 8"], "Dec 14", "Dec 14"]);
const none = rates(parseStore(""));
const v3 = weeksAhead([H(15, "Demurrer"), H(16, "Demurrer"), H(17, "Demurrer"), H(18, "Demurrer"), H(18, "Demurrer"), H(18, "Demurrer"), H(18, "Demurrer")], NOW2, none);
check("with nothing logged: counts, and a day well over the usual count", [v3.timed, v3.weeks[0].days.map((d) => [d.left, d.minutes, d.heavy]), v3.top], [false, [[0, null, false], [1, null, false], [1, null, false], [1, null, false], [4, null, true]], 4]);
check("two days ahead are too few to call one heavy", weeksAhead([H(15, "Demurrer"), H(16, "Demurrer"), H(16, "Demurrer"), H(16, "Demurrer")], NOW2, none).weeks[0].days.some((d) => d.heavy), false);

console.log("6. what it says");
check("a time", [loadText(0), loadText(0.4), loadText(45), loadText(125)], ["", "1 min", "45 min", "2 h 5 min"]);
check("a day's hover", dayTitle(wed, r), [
  "Wed, Dec 16: 3 hearings.",
  "About 6 h 30 min to work up, part of it a guess:",
  "  1 × Compel Arbitration: 1 h 10 min each (none done yet; the median of every motion)",
  "  1 × Demurrer: 1 h 10 min each (the median of 4 done)",
  "  1 × MSJ: 3 h 20 min each (the median of 1 done)",
  "  1 × Strike: 50 min each (the median of 1 done)",
  "Heavy: more than a usual day's logged work (3 h, the median of 5 days).",
].join("\n"));
check("…a day with a done hearing", dayTitle(tue, r).split("\n")[0], "Tue, Dec 15: 2 hearings, 1 done, 1 to work up.");
check("…an empty day", dayTitle(thu, r), "Thu, Dec 17: nothing set.");
check("what the figures rest on", basisText(r, usualDay(log)).text, "Median time per motion, from 6 done: Demurrer 1 h 10 min · MSJ 3 h 20 min · Strike 50 min");
check("…and before any time is logged", basisText(none, { minutes: 0, days: 0 }).text.startsWith("Counts only so far."), true);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
