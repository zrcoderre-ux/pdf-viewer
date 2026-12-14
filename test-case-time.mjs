// Tests for the time Home logs for each case (viewer/case-time.js): when a
// look counts, what it credits, the log read and written, and what a hearing
// marked done says of it.
//
// Run: node test-case-time.mjs   (from the repo root). Every name is invented.

import {
  parseLog, serializeLog, shouldCount, tickSpan, credit, prune, totalFor, durationText, tookText, dayKey,
  TICK_MS, IDLE_MS, GAP_MAX_MS, KEEP_DAYS,
} from "./viewer/case-time.js";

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
const at = (y, m, d, h = 10, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NAME = "25STCV12345 ACME";

console.log("1. when a look counts");
const here = { idle: 20, locked: false, minimized: false };
check("the case in front, someone at the computer", shouldCount({ name: NAME, front: true, native: here }), true);
check("…typing in another program still counts (PDF+ without the focus)", shouldCount({ name: NAME, front: true, native: here, focused: false }), true);
check("no case in the front tab (Home)", shouldCount({ name: "", front: true, native: here }), false);
check("another PDF+ window was used last", shouldCount({ name: NAME, front: false, native: here }), false);
check("nothing touched for five minutes", shouldCount({ name: NAME, front: true, native: { ...here, idle: IDLE_MS / 1000 } }), false);
check("…just under", shouldCount({ name: NAME, front: true, native: { ...here, idle: IDLE_MS / 1000 - 1 } }), true);
check("the screen locked", shouldCount({ name: NAME, front: true, native: { ...here, locked: true } }), false);
check("the window minimized", shouldCount({ name: NAME, front: true, native: { ...here, minimized: true } }), false);
check("switched off", shouldCount({ off: true, name: NAME, front: true, native: here }), false);
check("in a browser: the window with the focus", shouldCount({ name: NAME, front: true, focused: true, visible: true }), true);
check("…not without it", shouldCount({ name: NAME, front: true, focused: false, visible: true }), false);
check("…nor hidden", shouldCount({ name: NAME, front: true, focused: true, visible: false }), false);
check("an older desktop app's answer (none) falls back to the focus", shouldCount({ name: NAME, front: true, native: null, focused: true }), true);

console.log("2. what a look credits");
check("the first look credits nothing", tickSpan(0, at(2026, 12, 9)), 0);
check("the time since the last", tickSpan(at(2026, 12, 9), at(2026, 12, 9) + TICK_MS), TICK_MS);
check("a late look (asleep, a held timer): the ceiling", tickSpan(at(2026, 12, 9), at(2026, 12, 9) + 3600000), GAP_MAX_MS);
check("a clock set back: nothing", tickSpan(at(2026, 12, 9), at(2026, 12, 9) - 5000), 0);

console.log("3. the log");
let log = parseLog("");
check("nothing stored: empty", log, { cases: {} });
check("not a log: empty", parseLog("{\"cases\":[1,2]}").cases, {});
check("…nor words", parseLog("hello"), { cases: {} });
for (let k = 0; k < 4; k++) credit(log, NAME, TICK_MS, at(2026, 12, 9, 10, k));
credit(log, NAME, 60 * 60000, at(2026, 12, 10, 13), true);
credit(log, NAME, 30 * 60000, at(2026, 12, 10, 14));
credit(log, "24STCV00777 Doe", 20000, at(2026, 12, 10, 15));
credit(log, "", 30000, at(2026, 12, 10, 15));
check("credited by the case and the day", log.cases[NAME].days, { "2026-12-09": 60, "2026-12-10": 5400 });
check("…text mode's part of each day apart", log.cases[NAME].text, { "2026-12-10": 3600 });
check("…its last touch kept", log.cases[NAME].last, at(2026, 12, 10, 14));
check("no case named: nothing", Object.keys(log.cases), [NAME, "24STCV00777 Doe"]);
check("written and read back the same", parseLog(serializeLog(log)), log);
check("a bad day or amount is dropped on the read", parseLog(JSON.stringify({ v: 1, cases: { A: { days: { "2026-12-09": 60, junk: 5, "2026-12-10": -3, "2026-12-11": "x" }, last: 7 }, B: { days: {} } } })), { cases: { A: { days: { "2026-12-09": 60 }, text: {}, last: 7 } } });
check("a log from before text mode was told apart reads as none of it", parseLog(JSON.stringify({ cases: { A: { days: { "2026-12-09": 60 }, last: 7 } } })).cases.A.text, {});
check("text mode never more than the day's total", parseLog(JSON.stringify({ cases: { A: { days: { "2026-12-09": 60 }, text: { "2026-12-09": 90, "2026-12-08": 5 }, last: 7 } } })).cases.A.text, { "2026-12-09": 60 });
check("the total, oldest day first", totalFor(log, NAME), { seconds: 5460, text: 3600, days: [["2026-12-09", 60, 0], ["2026-12-10", 5400, 3600]] });
check("a case never opened", totalFor(log, "No such case"), { seconds: 0, text: 0, days: [] });
check("the day is the local one", dayKey(at(2026, 1, 5, 23, 59)), "2026-01-05");
const old = parseLog(serializeLog(log));
prune(old, at(2026, 12, 10, 14) + (KEEP_DAYS + 1) * 86400000);
check("a case not touched in over a year is dropped", old.cases, {});
prune(log, at(2026, 12, 12));
check("…a recent one kept", Object.keys(log.cases).length, 2);

console.log("4. what a hearing marked done says");
check("minutes", durationText(45 * 60), "45 min");
check("hours and minutes", durationText(2 * 3600 + 15 * 60), "2 h 15 min");
check("whole hours", durationText(3 * 3600 + 10), "3 h");
check("under half a minute: nothing", durationText(20), "");
const took = tookText(log, NAME);
check("the row's words: the total, and the time without text mode", [took.text, took.minutes, took.without], ["Took 1 h 31 min · 31 min without text mode", 91, 31]);
check("…the days on its hover", took.title.split("\n")[0], `1 h 31 min with ${NAME} open in PDF+ over 2 days (Dec 9: 1 min; Dec 10: 1 h 30 min, 30 min without text mode): 1 h in text mode, 31 min without it.`);
check("all of it in text mode", tookText(parseLog(JSON.stringify({ cases: { A: { days: { "2026-12-09": 600 }, text: { "2026-12-09": 600 }, last: 1 } } })), "A").text, "Took 10 min · 0 min without text mode");
check("one day", tookText(parseLog(JSON.stringify({ cases: { A: { days: { "2026-12-09": 600 }, last: 1 } } })), "A").title.split("\n")[0], "10 min with A open in PDF+ on Dec 9, none of it in text mode.");
check("none of it in text mode: the total alone, not said twice", tookText(parseLog(JSON.stringify({ cases: { A: { days: { "2026-12-09": 600 }, last: 1 } } })), "A").text, "Took 10 min");
check("…nor where text mode rounds to nothing", tookText(parseLog(JSON.stringify({ cases: { A: { days: { "2026-12-09": 600 }, text: { "2026-12-09": 15 }, last: 1 } } })), "A").text, "Took 10 min");
check("under a minute logged: the row says nothing", tookText(log, "24STCV00777 Doe"), null);
check("never opened: nothing", tookText(log, "No such case"), null);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
