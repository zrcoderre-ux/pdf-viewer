// Tests for Home's Case folders list (viewer/case-folders.js; pwa/app-web.js,
// "Home: case folders"): what PDF-Linker is doing in a folder, read off its
// ETA and DONE markers, key, log, LEAKS.xlsx and quarantined exports; which
// folders in Downloads are today's; and, in the app (the site
// pwa/build-site.sh assembles), the list itself — today's case folders from a
// linked Downloads, a run going listed first, a click opening the whole
// folder in one reader, and the folder then listed once, as both.
//
// Run: node test-case-folders.mjs   (from the repo root)
//
// The browser part needs Playwright (/opt/node-tools), Chromium
// (/opt/pw-browsers/chromium) and a free port in 8130-8199 for python3's
// http.server, and is skipped where any is missing. Downloads is a folder of
// the origin's private file system. Every name in it is invented.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  folderStatus, statusText, showsLeaks, isCaseListing, isToday, signalFile, sortRows, startOfDay, RUN_STALE_MS,
  withRunStart, RUN_START_WAIT_MS, folderSettled,
  opensInPdfMode, SETTLED_MS, finishedOvernight, runLooksStalled,
  PRIORITY_FILE, RANK_MAX, priorityText, parsePriority, liveRank, changeLine, ordinal, lineTitle,
  lastRunStart, durationText, whenText, runningSub,
} from "./viewer/case-folders.js";

const REPO = path.dirname(fileURLToPath(import.meta.url));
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

const NOW = new Date(2026, 9, 29, 15, 0).getTime();
const MIN = 60000;
const f = (name, ago, size = 0) => ({ name, size, at: NOW - ago });

console.log("1. the run's state, off its markers");
check("an ETA marker newer than DONE is a run going",
  folderStatus({ files: [f("ETA ~6.04PM (6 of 13).txt", 2 * MIN), f("pseudonym_key.xlsx", 3 * 24 * 60 * MIN, 900)] }, NOW),
  { leaks: false, held: 0, key: true, state: "running", label: "~6:04 PM (6 of 13)", at: NOW - 2 * MIN, alive: NOW - 2 * MIN });
check("…untouched past the stale age, it may be a dead run's",
  folderStatus({ files: [f("ETA ~2.10PM (2 of 9).txt", 60 * MIN)] }, NOW).state, "stalled");
check("…with no clock to go by, untouched past the stale age",
  folderStatus({ files: [f("ETA (estimating...).txt", RUN_STALE_MS + MIN)] }, NOW).state, "stalled");
// A large folder: the marker goes up before the whole folder is OCR'd, and is
// rewritten only after each PDF, so it stands for an hour and more while the
// run writes pdf_linker.log (the owner: "the home screen falsely flags them
// as Stopped part-way").
check("a long run: the marker an hour and a half old, the log written lately: running",
  folderStatus({ files: [f("ETA (estimating...).txt", 90 * MIN), f("pdf_linker.log", 2 * MIN, 90000)] }, NOW),
  { leaks: false, held: 0, key: false, state: "running", label: "(estimating...)", at: NOW - 90 * MIN, alive: NOW - 2 * MIN });
check("…running late, past its projected finish, the log still written: running",
  folderStatus({ files: [f("ETA ~2.10PM (2 of 9).txt", 60 * MIN), f("pdf_linker.log", 5 * MIN, 90000)] }, NOW).state, "running");
// The computer shut down overnight (the owner, 2026-12-08: "This run is
// clearly not still going"): the marker was last stamped the evening before,
// and the clock in its name, read off that stamp, falls later today. The
// estimate is no sign of life.
check("…nothing written for an hour, its projected finish not come: stalled all the same",
  folderStatus({ files: [f("ETA ~6.04PM (6 of 13).txt", 60 * MIN), f("pdf_linker.log", 60 * MIN, 90000)] }, NOW).state, "stalled");
check("…a run seeded '~2:40 PM (estimating)', last stamped 14 hours ago: stalled",
  folderStatus({ files: [f("ETA ~2.40PM (estimating).txt", 14 * 60 * MIN), f("pdf_linker.log", 18 * 60 * MIN, 90000)] }, NOW).state, "stalled");
check("…its marker stamped two minutes ago, long past its estimate: running",
  folderStatus({ files: [f("ETA ~2.40PM (estimating).txt", 2 * MIN), f("pdf_linker.log", 6 * 60 * MIN, 90000)] }, NOW).state, "running");
check("…just short of the stale age: running",
  folderStatus({ files: [f("ETA ~2.40PM (6 of 13).txt", RUN_STALE_MS - MIN)] }, NOW).state, "running");
check("…a log older than the marker is the last run's: the marker alone",
  folderStatus({ files: [f("ETA ~2.10PM (2 of 9).txt", 60 * MIN), f("pdf_linker.log", 3 * 24 * 60 * MIN, 90000)] }, NOW).state, "stalled");
check("runLooksStalled: nothing at all standing", runLooksStalled(null, 0, NOW), false);
check("a DONE stamp newer than the ETA marker is a finished run",
  folderStatus({ files: [f("ETA ~1.10PM (2 of 9).txt", 90 * MIN), f("DONE 2.40PM.txt", 20 * MIN)] }, NOW).state, "done");
check("a marker that is not empty is the operator's own file, not a marker",
  folderStatus({ files: [f("ETA notes.txt", MIN, 120)] }, NOW).state, "new");
check("a key with no marker standing: run before",
  folderStatus({ files: [f("pseudonym_key.xlsx", 60 * MIN, 900), f("pdf_linker.log", 30 * MIN, 5000)] }, NOW),
  { leaks: false, held: 0, key: true, state: "ran", label: "", at: NOW - 30 * MIN });
check("documents alone: not run yet", folderStatus({ files: [f("Complaint.pdf", MIN, 5000)] }, NOW).state, "new");
check("the worksheet and the quarantined exports are said with it",
  (({ leaks, held }) => ({ leaks, held }))(folderStatus({ files: [f("DONE 2.40PM.txt", 20 * MIN), f("LEAKS.xlsx", 20 * MIN, 800)], held: 2 }, NOW)),
  { leaks: true, held: 2 });

console.log("2. as Home says it");
{
  const st = folderStatus({ files: [f("DONE 2.40PM.txt", 20 * MIN), f("Documents Not Exported.txt", 20 * MIN, 400)] }, NOW);
  const said = statusText(st, NOW);
  check("a document with no export is said on a finished folder, in amber", [st.notExported, said.text, said.tone, /Documents Not Exported\.txt in the folder names each document/.test(said.title)], [true, "Finished · a document was NOT exported", "warn", true]);
  check("…and such a folder does not open in PDF mode", opensInPdfMode({ ...st, at: NOW - 30 * 3600000 }, NOW), false);
  const going = folderStatus({ files: [f("ETA ~6.04PM (1 of 2).txt", 2 * MIN), f("Documents Not Exported.txt", 20 * MIN, 400)] }, NOW);
  check("…not said while a run is going", /NOT exported/.test(statusText(going, NOW).text), false);
  check("…and the notice alone marks a case folder's row for a look", signalFile("Documents Not Exported.txt"), true);
}
const done = folderStatus({ files: [f("DONE 2.40PM.txt", 20 * MIN), f("LEAKS.xlsx", 20 * MIN, 800)], held: 2 }, NOW);
const doneSaid = statusText(done, NOW);
check("finished, with what still needs a look (the LEAKS sheet has its own badge)", [/^Finished\b/.test(doneSaid.text), doneSaid.text.endsWith(" · 2 held as .LEAK"), doneSaid.tone], [true, true, "warn"]);
check("…just \"Finished\" and what is left, the time on its hover (the owner, 2026-11-24)", [doneSaid.text, /^PDF-Linker's last run finished at \d/.test(doneSaid.title)], ["Finished · 2 held as .LEAK", true]);
check("the LEAKS badge: not while a run is going, again once it finishes or looks stopped (the owner, 2026-11-24)", ["running", "starting", "stalled", "done", "ran"].map((state) => showsLeaks({ leaks: true, state })).concat(showsLeaks({ leaks: false, state: "done" })), [false, false, true, true, true, false]);
check("…a LEAKS sheet alone still turns it amber, its words left to the badge", (({ text, tone, title }) => [/LEAKS/.test(text), tone, /LEAKS\.xlsx to answer/.test(title)])(statusText(folderStatus({ files: [f("DONE 2.40PM.txt", 20 * MIN), f("LEAKS.xlsx", 20 * MIN, 800)] }, NOW), NOW)), [false, "warn", true]);
check("a clean finish reads as one", statusText(folderStatus({ files: [f("DONE 2.40PM.txt", 20 * MIN)] }, NOW), NOW).tone, "ok");
check("a run going", statusText(folderStatus({ files: [f("ETA ~6.04PM (6 of 13).txt", 2 * MIN)] }, NOW), NOW).text, "Running — ETA ~6:04 PM (6 of 13)");
check("not run yet", statusText(folderStatus({ files: [] }, NOW), NOW).text, "Not run yet");
const stalledSaid = statusText(folderStatus({ files: [f("ETA ~2.10PM (2 of 9).txt", 60 * MIN)] }, NOW), NOW);
check("stopped part-way, and why it is thought so",
  [stalledSaid.text, stalledSaid.tone, /Neither the ETA file nor pdf_linker\.log has been written for 60 minutes, and a run going re-stamps its ETA file every two minutes/.test(stalledSaid.title)],
  ["Stopped part-way? ETA ~2:10 PM (2 of 9)", "warn", true]);
check("a long run says when the log was written",
  /pdf_linker\.log 2 minutes ago/.test(statusText(folderStatus({ files: [f("ETA (estimating...).txt", 90 * MIN), f("pdf_linker.log", 2 * MIN, 90000)] }, NOW), NOW).title), true);

console.log("2b. which folders open in PDF mode");
const pm = (files, held = 0) => opensInPdfMode(folderStatus({ files, held }, NOW), NOW);
check("done over an hour ago with no leaks: PDF mode", pm([f("DONE 1.40PM.txt", SETTLED_MS + MIN), f("pseudonym_key.xlsx", 2 * SETTLED_MS, 900)]), true);
check("…done within the hour: the text", pm([f("DONE 2.40PM.txt", SETTLED_MS - MIN)]), false);
check("…with LEAKS.xlsx standing: the text", pm([f("DONE 1.40PM.txt", SETTLED_MS + MIN), f("LEAKS.xlsx", SETTLED_MS + MIN, 800)]), false);
check("…with an export held as .LEAK: the text", pm([f("DONE 1.40PM.txt", SETTLED_MS + MIN)], 1), false);
check("…a run going since: the text", pm([f("DONE 1.40PM.txt", SETTLED_MS + MIN), f("ETA ~6.04PM (1 of 3).txt", 2 * MIN)]), false);
// NOW is 3:00 PM; a stamp at a clock time, `daysBack` days before it.
const at = (h, m, daysBack = 0) => { const d = new Date(NOW); d.setDate(d.getDate() - daysBack); d.setHours(h, m, 0, 0); return d.getTime(); };
const pmAt = (t) => opensInPdfMode(folderStatus({ files: [{ name: "DONE x.txt", size: 0, at: t }] }, NOW), NOW);
check("finished overnight, 9:00 PM to before 8:00 AM: the text, for a final review",
  [pmAt(at(21, 0, 1)), pmAt(at(23, 30, 1)), pmAt(at(0, 15)), pmAt(at(7, 59))], [false, false, false, false]);
check("…finished in the day, 8:00 AM to before 9:00 PM: PDF mode",
  [pmAt(at(8, 0)), pmAt(at(12, 30)), pmAt(at(20, 59, 1))], [true, true, true]);
check("…overnight stays overnight days later", pmAt(at(22, 0, 3)), false);
check("the overnight hours, by the clock", [finishedOvernight(at(20, 59)), finishedOvernight(at(21, 0)), finishedOvernight(at(7, 59)), finishedOvernight(at(8, 0))], [false, true, true, false]);
check("…a run with its stamp gone, or none: the text", [pm([f("pseudonym_key.xlsx", 2 * SETTLED_MS, 900)]), pm([f("Complaint.pdf", MIN, 5000)])], [false, false]);

console.log("3. which folders are case folders, and today's");
check("documents make a case folder", isCaseListing({ files: [{ name: "Motion.PDF" }], dirs: [] }), true);
check("…so does a Text Files folder", isCaseListing({ files: [], dirs: ["Text Files"] }), true);
check("pictures and an installer do not", isCaseListing({ files: [{ name: "IMG_0412.jpg" }, { name: "setup.exe" }], dirs: ["sub"] }), false);
check("a file written today makes the folder today's", isToday("Case A", { files: [f("Complaint.pdf", 30 * MIN, 1)] }, NOW), true);
check("…and nothing written since midnight does not", isToday("Case A", { files: [{ name: "Complaint.pdf", size: 1, at: startOfDay(NOW) - MIN }] }, NOW), false);
check("…unless the zip it came out of came down today", isToday("Case A", { files: [{ name: "Complaint.pdf", size: 1, at: startOfDay(NOW) - 9 * 24 * 60 * MIN }] }, NOW, new Set(["case a"])), true);
check("the files whose times are read", ["ETA x.txt", "DONE 1.00PM.txt", "pdf_linker.log", "pseudonym_key.xlsx", "LEAKS.xlsx", "A.pdf", "B.docx", "notes.txt", "photo.jpg"].map(signalFile),
  [true, true, true, true, true, true, true, false, false]);

console.log("3b. a folder whose hearing is done or off calendar: left out, unless worked in since");
{
  const DAY = 24 * 60 * MIN, day0 = startOfDay(NOW);
  const off = { mark: "off", date: day0 + 3 * DAY }, past = { mark: "done", date: day0 - 10 * DAY };
  check("no hearing, or one not marked: never left out", [folderSettled(null, { state: "done", at: NOW - 9 * DAY }, 0, NOW), folderSettled({ mark: "", date: day0 }, null, 0, NOW)], [false, false]);
  check("marked, nothing written since: left out", folderSettled(off, { state: "done", at: NOW - 2 * DAY }, NOW - 2 * DAY, NOW), true);
  check("…a run going in it: listed", ["running", "starting", "stalled"].map((state) => folderSettled(off, { state, at: NOW - 2 * DAY }, 0, NOW)), [false, false, false]);
  // The owner (2026-12-11): it vanished "when the run finishes".
  check("…the run finished today: still listed", folderSettled(off, { state: "done", at: NOW - 5 * MIN }, NOW - 2 * DAY, NOW), false);
  check("…a file written in it today: listed", folderSettled(off, { state: "new", at: 0 }, NOW - 60 * MIN, NOW), false);
  check("a hearing long past and done, the folder untouched since before it: left out", folderSettled(past, { state: "done", at: day0 - 12 * DAY }, day0 - 12 * DAY, NOW), true);
  check("…a run in it after that hearing's day (a later motion): listed", folderSettled(past, { state: "done", at: day0 - 2 * DAY }, 0, NOW), false);
  check("…one that finished on the hearing's own day: left out", folderSettled(past, { state: "done", at: past.date + 9 * 60 * MIN }, 0, NOW), true);
}

console.log("4. the order of the list");
check("a run going first, then the newest",
  sortRows([
    { name: "Older", opened: NOW - 60 * MIN, status: { state: "done", at: NOW - 90 * MIN } },
    { name: "Going", opened: 0, status: { state: "running", at: NOW - 200 * MIN } },
    { name: "Newer", opened: NOW - 5 * MIN, status: { state: "new", at: 0 } },
  ]).map((r) => r.name),
  ["Going", "Newer", "Older"]);

console.log("4b. a re-run the reader has just started (withRunStart)");
{
  const lastDone = folderStatus({ files: [f("DONE 2.40PM.txt", 30 * MIN)] }, NOW);
  const started = withRunStart(lastDone, NOW - MIN, NOW);
  check("the last run's DONE standing: shown as started, and kept", [started.status.state, started.keep], ["starting", true]);
  check("…said so on Home", statusText(started.status, NOW).text, "Re-run started — waiting for its ETA");
  check("…and listed first", sortRows([{ name: "Older", opened: NOW, status: lastDone }, { name: "Started", opened: 0, status: started.status }]).map((r) => r.name), ["Started", "Older"]);
  const eta = folderStatus({ files: [f("ETA (estimating...).txt", 0)] }, NOW);
  check("its ETA written: the folder's own status, and let go", [withRunStart(eta, NOW - MIN, NOW).status.state, withRunStart(eta, NOW - MIN, NOW).keep], ["running", false]);
  check("…an ETA from before the start does not count", withRunStart(folderStatus({ files: [f("ETA ~1.10PM (2 of 9).txt", 20 * MIN)] }, NOW), NOW - MIN, NOW).status.state, "starting");
  check("…a DONE after it: finished already", withRunStart(folderStatus({ files: [f("DONE 3.12PM.txt", 0)] }, NOW), NOW - MIN, NOW).status.state, "done");
  check("…the last run's DONE, written a moment before the start, does not", withRunStart(folderStatus({ files: [f("DONE 3.10PM.txt", 2 * MIN)] }, NOW), NOW - MIN, NOW).status.state, "starting");
  check("…never confirmed: let go after the wait", withRunStart(lastDone, NOW - RUN_START_WAIT_MS - MIN, NOW), { status: lastDone, keep: false });
  // Home's Take over, on a run stopped part-way: its ETA stays until the new run's replaces it.
  const stalled = folderStatus({ files: [f("ETA ~2.10PM (2 of 9).txt", 60 * MIN)] }, NOW);
  const took = withRunStart(stalled, NOW - MIN, NOW, "takeover");
  check("a take over: the stuck run's ETA still standing, shown as taken over",
    [took.status.state, took.keep, statusText(took.status, NOW).text], ["starting", true, "Taken over — waiting for its ETA"]);
  check("…the stalled row's hover offers it", /Take over ends the run/.test(statusText(stalled, NOW).title), true);
}

console.log("4b2. when the run going started, and how long it has gone");
{
  const at = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")},123`;
  const first = new Date(NOW - 5 * 3600000), second = new Date(NOW - (3 * 60 + 12) * MIN);
  const log = `${at(first)} [INFO] Run started for folder: C:\\Cases\\X (provider=lexis) — on PC\n${at(first)} [INFO] Done: 3 succeeded\n`
    + `${at(second)} [INFO] Run started for folder: C:\\Cases\\X (provider=lexis) — on PC\n${at(second)} [INFO]     Pre-scan 1/15: a.pdf\n`
    + "  Run started for folder: an indented line is no start\n";
  check("the start is the log's last \"Run started\" line, to the millisecond", lastRunStart(log), second.getTime() + 123);
  check("…none in the log: 0", lastRunStart("2026-11-05 10:00:00,000 [INFO] Processing: a.pdf\n"), 0);
  check("durations as the row says them", [durationText(20000), durationText(45 * MIN), durationText(192 * MIN)], ["under a minute", "45m", "3h 12m"]);
  const going = folderStatus({ files: [f("ETA (estimating...).txt", 0)], runStart: NOW - 192 * MIN }, NOW);
  check("a run going says when it started and how long it has gone, on the row's second line",
    [statusText(going, NOW).text, statusText(going, NOW).sub], ["Running — ETA (estimating...)", `Started ${whenText(NOW - 192 * MIN, NOW)} · going 3h 12m`]);
  check("…and its hover too", /it started at .* and has been going 3h 12m/.test(statusText(going, NOW).title), true);
  check("…no start in the log: as before", statusText(folderStatus({ files: [f("ETA (estimating...).txt", 0)] }, NOW), NOW).sub, "");
  check("…a start from before the last finish is the last run's, not this one's",
    folderStatus({ files: [f("ETA (estimating...).txt", 0), f("DONE 2.40PM.txt", 30 * MIN)], runStart: NOW - 60 * MIN }, NOW).started, undefined);
  const stuck = folderStatus({ files: [f("ETA ~2.10PM (2 of 9).txt", 60 * MIN)], runStart: NOW - 300 * MIN }, NOW);
  check("a run stopped part-way says when it started, on its second line and in its hover",
    [statusText(stuck, NOW).sub, statusText(stuck, NOW).title.startsWith(`The run started at ${whenText(NOW - 300 * MIN, NOW)}, 5h 0m ago.`)], [`Started ${whenText(NOW - 300 * MIN, NOW)} · going 5h 0m`, true]);
}

console.log("4c. PDF-Linker's line");
{
  check("the file is the name PDF-Linker reads", PRIORITY_FILE, "PDF-Linker Priority.json");
  check("its words, as PDF-Linker's _run_priority_read takes them", JSON.parse(priorityText(2, NOW)), { rank: 2, set: NOW });
  check("…read back", parsePriority(priorityText(3, NOW)), { rank: 3, set: NOW });
  check("a file that says no place is none",
    ["", "x", "[]", '{"rank":0,"set":1}', `{"rank":${RANK_MAX + 1},"set":1}`, '{"rank":"2","set":1}', '{"rank":2.5,"set":1}', '{"rank":2}'].map(parsePriority),
    [null, null, null, null, null, null, null, null]);
  const ranked = (set, ...files) => ({ files, priority: { rank: 2, set } });
  check("a place given after the last finish stands (a finished case to be run again)",
    liveRank(ranked(NOW - MIN, f("DONE 2.40PM.txt", 20 * MIN))), 2);
  check("…one given before it is spent: the case left the line when its run finished",
    liveRank(ranked(NOW - 30 * MIN, f("DONE 2.40PM.txt", 20 * MIN))), 0);
  check("…a run going leaves it standing", liveRank(ranked(NOW - 30 * MIN, f("ETA ~6.04PM (6 of 13).txt", MIN))), 2);
  check("…a DONE file that is not a stamp (not empty) does not spend it", liveRank(ranked(NOW - 30 * MIN, f("DONE notes.txt", MIN, 40))), 2);
  check("no file, no place", liveRank({ files: [f("DONE 2.40PM.txt", MIN)] }), 0);
  const L = ["a", "b", "c"];
  check("Prioritize puts a folder at the end", changeLine(L, "d", "add"), ["a", "b", "c", "d"]);
  check("…once", changeLine(L, "b", "add"), L);
  check("up and down swap with the neighbour", [changeLine(L, "c", "up"), changeLine(L, "a", "down")], [["a", "c", "b"], ["b", "a", "c"]]);
  check("…and stop at the ends", [changeLine(L, "a", "up"), changeLine(L, "c", "down")], [L, L]);
  check("out of the line", changeLine(L, "b", "remove"), ["a", "c"]);
  check("the line never passes RANK_MAX", changeLine(Array.from({ length: RANK_MAX }, (_, i) => i), "x", "add").length, RANK_MAX);
  check("places said as people say them", [1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st"]);
  check("the hover says what the place does and when it ends",
    [/2nd in PDF-Linker's line/.test(lineTitle(2, "Case X")), /below-normal CPU priority/.test(lineTitle(2, "Case X")), /keeps its place for 24 hours from when it was given, through any re-run/.test(lineTitle(2, "Case X"))], [true, true, true]);
  const run = { state: "running", at: NOW - MIN };
  const done = { state: "done", at: NOW - 5 * MIN };
  check("the line first, in its order; then the runs going; then the newest",
    sortRows([
      { name: "Newest", status: done, opened: NOW },
      { name: "Second", status: done, rank: 2 },
      { name: "Going", status: run },
      { name: "First", status: run, rank: 1 },
    ]).map((r) => r.name), ["First", "Second", "Going", "Newest"]);
}

// ── the list in the app ──────────────────────────────────────────────────────
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}
async function waitPort(port, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const ok = await new Promise((resolve) => {
      const c = net.connect(port, "127.0.0.1", () => { c.end(); resolve(true); });
      c.on("error", () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("http.server did not come up on " + port);
}
async function startServer(cwd) {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) return null;
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

const EXPORT = "====== Page 1 ======\nThe declaration of Corwin Ashdale.\n";

async function browserPart() {
  if (!fs.existsSync(PW) || !fs.existsSync(CHROME)) { console.log("\n(SKIP the app: Playwright or Chromium is missing)"); return; }
  const { chromium } = await import(PW);
  const { launchBrowser } = await import("./browser-for-tests.mjs");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "case-folders-site-"));
  execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), out], { stdio: "ignore" });
  const site = await startServer(out);
  if (!site) { console.log("\n(SKIP the app: no free port in 8130-8199)"); return; }
  const browser = await launchBrowser(chromium, CHROME);
  try {
    const app = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const shell = await app.newPage();
    const errors = [];
    shell.on("pageerror", (e) => errors.push(e.message));
    shell.on("dialog", (d) => d.accept().catch(() => {}));
    await shell.goto(site.base + "/index.html");

    console.log("5. the list on Home, before Downloads is linked");
    await shell.waitForFunction(() => !document.getElementById("case-folders").hidden, null, { timeout: 10000 });
    check("it offers to link Downloads", await shell.textContent("#case-downloads"), "Link Downloads…");
    check("…and says what it will list", (await shell.textContent("#case-list")).startsWith("Case folders you open here"), true);

    console.log("6. Downloads linked: today's case folders, a run going first");
    await shell.evaluate(async ({ EXPORT }) => {
      const top = await navigator.storage.getDirectory();
      try { await top.removeEntry("Downloads", { recursive: true }); } catch { /* none yet */ }
      const dl = await top.getDirectoryHandle("Downloads", { create: true });
      const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
      const beta = await dl.getDirectoryHandle("Case Beta", { create: true });
      await put(beta, "Decl Ashdale.pdf", "%PDF-1.4 stand-in");
      await put(beta, "pseudonym_key.xlsx", "stand-in");
      await put(beta, "LEAKS.xlsx", "stand-in");
      const text = await beta.getDirectoryHandle("Text Files", { create: true });
      await put(text, "Decl Ashdale.txt", EXPORT);
      await put(text, "Letter.txt.LEAK", EXPORT);
      await put(beta, "DONE 2.40PM.txt", "");
      await new Promise((r) => setTimeout(r, 30));
      const alpha = await dl.getDirectoryHandle("Case Alpha", { create: true });
      await put(alpha, "Complaint.pdf", "%PDF-1.4 stand-in");
      await put(alpha, "ETA ~6.04PM (6 of 13).txt", "");
      const pics = await dl.getDirectoryHandle("Holiday", { create: true });
      await put(pics, "IMG_0412.jpg", "jpeg stand-in");
      await put(dl, "notes.txt", "not a folder");
      // Linked as the app's dialog would link it.
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open("pdfviewer-folders", 1);
        req.onupgradeneeded = () => { req.result.createObjectStore("folders", { keyPath: "key" }); req.result.createObjectStore("places"); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      await new Promise((resolve) => { const tx = db.transaction("places", "readwrite"); tx.objectStore("places").put(dl, "downloads"); tx.oncomplete = resolve; });
      db.close();
      window.dispatchEvent(new Event("focus"));
    }, { EXPORT });
    await shell.waitForFunction(() => document.querySelectorAll("#case-list .case-item").length === 2, null, { timeout: 10000 });
    const rows = () => shell.$$eval("#case-list .case-item", (bs) => bs.map((b) => ({
      name: b.querySelector(".ri-name").textContent, where: b.querySelector(".ci-where").textContent, status: b.querySelector(".ci-status").textContent,
    })));
    let got = await rows();
    check("the case folders only, the run going first", got.map((r) => r.name), ["Case Alpha", "Case Beta"]);
    check("the run going, with its ETA", got[0].status, "Running — ETA ~6:04 PM (6 of 13)");
    check("the finished run, with what is left to answer", [/^Finished\b/.test(got[1].status), got[1].status.endsWith("1 held as .LEAK")], [true, true]);
    // The owner (2026-11-20): "Update the home screen to show whether there is a LEAKS SHEET in the folder".
    check("…a LEAKS badge by the name of the folder with LEAKS.xlsx, and only there", await shell.$$eval("#case-list .case-item", (bs) => bs.map((b) => [b.querySelector(".ri-name").textContent, b.querySelector(".ci-leaks-chip") ? b.querySelector(".ci-leaks-chip").textContent : ""])), [["Case Alpha", ""], ["Case Beta", "LEAKS"]]);
    check("…both found in Downloads today", got.map((r) => r.where), ["In Downloads today", "In Downloads today"]);
    check("the link now changes Downloads", await shell.textContent("#case-downloads"), "Change Downloads folder…");

    console.log("7. a click opens the whole folder in one reader, in a window of its own");
    // The owner: Home is a hub, so a case opens in its own window and Home stays.
    const [caseWin] = await Promise.all([app.waitForEvent("page", { timeout: 15000 }), shell.click("#case-list .case-row:nth-child(2) .case-item")]);
    await caseWin.waitForFunction(() => document.querySelectorAll("iframe.tab-view").length === 1, null, { timeout: 15000 });
    const reader = await (async () => { for (let k = 0; k < 100; k++) { const fr = caseWin.frames().find((x) => x.url().endsWith("/viewer/text-reader.html")); if (fr) return fr; await caseWin.waitForTimeout(100); } return null; })();
    await reader.waitForFunction(() => { const s = window.__textReaderSource && window.__textReaderSource(); return !!(s && s.dir && s.handle); }, null, { timeout: 20000 });
    check("the reader holds the case folder", await reader.evaluate(() => window.__textReaderSource().dir.name), "Case Beta");
    check("…open at its first export", await reader.evaluate(() => window.__textReaderSource().handle.name), "Decl Ashdale.txt");
    // The owner (2026-11-20): "add the home page case buttons ecourt claude run word to the header when the case folder is open" … "Both pdf mode and text mode".
    check("the case window's strip: no case buttons where there is nothing to offer (a browser, no Word documents, no hearing)", await caseWin.evaluate(() => document.getElementById("case-strip").hidden), true);
    await caseWin.evaluate(async () => {
      const beta = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Beta");
      const w = await (await beta.getFileHandle("Ruling draft.docx", { create: true })).createWritable(); await w.write("docx"); await w.close();
      window.pdfplusNative = { openDocument: async () => true, folderPath: async () => "" };
      window.dispatchEvent(new Event("focus"));
    });
    await caseWin.waitForFunction(() => !document.getElementById("case-strip").hidden, null, { timeout: 10000 });
    check("…with Word documents in the folder, in PDF+: Word in the strip", await caseWin.evaluate(() => [...document.querySelectorAll("#case-strip button")].map((b) => b.textContent.trim())), ["Word"]);
    await caseWin.evaluate(async () => {
      const beta = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Beta");
      await beta.removeEntry("Ruling draft.docx");
      delete window.pdfplusNative;
      window.dispatchEvent(new Event("focus"));
    });
    await caseWin.waitForFunction(() => document.getElementById("case-strip").hidden, null, { timeout: 10000 });
    check("…and gone with them", true, true);
    check("…Home still on screen here, no tab opened in its window", [await shell.evaluate(() => document.getElementById("dropzone").hidden), await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length)], [false, 0]);
    // The owner (2026-12-13): the time spent with each case open, logged silently.
    const timeOf = () => caseWin.evaluate(() => JSON.parse(localStorage.getItem("pdfplusCaseTime") || '{"cases":{}}').cases);
    const T0 = Date.now();
    await caseWin.evaluate(async (t) => {
      localStorage.removeItem("pdfplusCaseTime");
      localStorage.setItem("pdfplusCaseTimeFront", "another window");
      window.pdfplusNative = { activity: async () => window.__activity };
      window.__activity = { idle: 3, locked: false, minimized: false };
      window.dispatchEvent(new Event("focus")); // this window is the one used last
      await window.__caseTimeTick(t);
      await window.__caseTimeTick(t + 15000);
      await window.__caseTimeTick(t + 30000);
    }, T0);
    check("the case window's looks credit its case folder, a look at a time", Object.entries(await timeOf()).map(([n, c]) => [n, Object.values(c.days).reduce((a, b) => a + b, 0)]), [["Case Beta", 30]]);
    check("…in text mode, the reader showing the text", Object.values((await timeOf())["Case Beta"].text)[0], 30);
    await caseWin.evaluate(async (t) => { window.__activity = { idle: 400, locked: false, minimized: false }; await window.__caseTimeTick(t + 45000); }, T0);
    check("…not with nobody at the computer", Object.values((await timeOf())["Case Beta"].days)[0], 30);
    await caseWin.evaluate(async (t) => { window.__activity = { idle: 3, locked: false, minimized: true }; await window.__caseTimeTick(t + 60000); }, T0);
    check("…nor minimized", Object.values((await timeOf())["Case Beta"].days)[0], 30);
    await caseWin.evaluate(async (t) => { window.__activity = { idle: 3, locked: false, minimized: false }; localStorage.setItem("pdfplusCaseTimeOff", "1"); await window.__caseTimeTick(t + 75000); localStorage.removeItem("pdfplusCaseTimeOff"); }, T0);
    check("…nor switched off", Object.values((await timeOf())["Case Beta"].days)[0], 30);
    await caseWin.evaluate(async (t) => {
      const w = document.querySelector("iframe.tab-view").contentWindow, real = w.__textReaderSource;
      w.__textReaderSource = () => ({ ...real(), pdfMode: true });
      await window.__caseTimeTick(t + 90000);
      w.__textReaderSource = real;
      delete window.pdfplusNative;
    }, T0);
    check("…and on again it goes on; in PDF mode, on the total alone", [Object.values((await timeOf())["Case Beta"].days)[0], Object.values((await timeOf())["Case Beta"].text)[0]], [45, 30]);
    check("the reader says which mode it is in", await reader.evaluate(() => window.__textReaderSource().pdfMode), false);
    await shell.evaluate(async (t) => { window.dispatchEvent(new Event("focus")); await window.__caseTimeTick(t); await window.__caseTimeTick(t + 15000); }, T0 + 100000);
    check("Home's own looks credit nothing", Object.keys(await timeOf()), ["Case Beta"]);
    await caseWin.evaluate(async (t) => { document.hasFocus = () => false; window.pdfplusNative = { activity: async () => ({ idle: 3, locked: false, minimized: false }) }; await window.__caseTimeTick(t); await window.__caseTimeTick(t + 15000); delete window.pdfplusNative; }, T0 + 200000);
    check("…and with Home the PDF+ window used last, the case's clock is stopped", Object.values((await timeOf())["Case Beta"].days)[0], 45);

    console.log("8. back at Home: the folder opened is one row, as both");
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-item .ci-where")].some((e) => e.textContent.includes("Opened")), null, { timeout: 10000 });
    got = await rows();
    check("still two rows", got.length, 2);
    check("…Case Beta in Downloads today and opened here", got.find((r) => r.name === "Case Beta").where.startsWith("In Downloads today · Opened "), true);
    check("…and the Clear for opened folders is offered", await shell.isVisible("#case-clear"), true);

    console.log("9. a click on a folder already open brings its window forward");
    let second = null;
    const onPage = (p) => { second = p; };
    app.on("page", onPage);
    await shell.click("#case-list .case-item:has-text('Case Beta')");
    await shell.waitForTimeout(800);
    app.off("page", onPage);
    check("no second window", second, null);
    check("…and no second reader", await caseWin.evaluate(() => document.querySelectorAll("iframe.tab-view").length), 1);

    console.log("9b. Re-run PDF-Linker started: Home says so before the ETA is written");
    // The reader's shell is the case's window; Home, in this one, hears it all the same.
    await reader.evaluate(() => window.parent.postMessage({ type: "textreader:run", dir: window.__textReaderSource().dir }, location.origin));
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-item")].some((b) => b.textContent.includes("Case Beta") && b.querySelector(".ci-status").textContent.startsWith("Re-run started")), null, { timeout: 10000 });
    got = await rows();
    check("Case Beta: started, listed with the runs going", [got.find((r) => r.name === "Case Beta").status, got.findIndex((r) => r.name === "Case Beta") < 2], ["Re-run started — waiting for its ETA", true]);
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const beta = await dl.getDirectoryHandle("Case Beta");
      const w = await (await beta.getFileHandle("ETA (estimating...).txt", { create: true })).createWritable(); await w.close();
    });
    // No focus or nudge: the list is looked at again on its own while a start waits.
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-item")].some((b) => b.textContent.includes("Case Beta") && b.querySelector(".ci-status").textContent.startsWith("Running")), null, { timeout: 10000 });
    check("…then its ETA, as soon as PDF-Linker writes it", (await rows()).find((r) => r.name === "Case Beta").status, "Running — ETA (estimating...)");
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const beta = await dl.getDirectoryHandle("Case Beta");
      await beta.removeEntry("ETA (estimating...).txt");
      const w = await (await beta.getFileHandle("DONE 3.20PM.txt", { create: true })).createWritable(); await w.close();
    });

    console.log("9c. the case's window closes with its last tab");
    caseWin.on("dialog", (d) => d.accept().catch(() => {}));
    await Promise.all([caseWin.waitForEvent("close", { timeout: 10000 }), caseWin.click(".tab .tab-close")]);
    check("closed", caseWin.isClosed(), true);

    console.log("10. the run ends: the row says so on the next look");
    if (await shell.evaluate(() => document.getElementById("dropzone").hidden)) await shell.click("#home-tab");
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const alpha = await dl.getDirectoryHandle("Case Alpha");
      await alpha.removeEntry("ETA ~6.04PM (6 of 13).txt");
      const w = await (await alpha.getFileHandle("DONE 3.12PM.txt", { create: true })).createWritable(); await w.close();
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-item")].some((b) => b.textContent.includes("Case Alpha") && b.querySelector(".ci-status").textContent.startsWith("Finished")), null, { timeout: 10000 });
    check("Case Alpha has finished", (await rows()).find((r) => r.name === "Case Alpha").status.startsWith("Finished"), true);

    console.log("11. in PDF+: only the folders its main process says changed today are read");
    await shell.evaluate(() => {
      window.__askedSince = null;
      window.pdfplusNative = {
        downloadsToday: async (since) => {
          window.__askedSince = since;
          return { name: "downloads", folders: [{ name: "Case Alpha", at: Date.now() }, { name: "Holiday", at: Date.now() }, { name: "Gone Since", at: Date.now() }] };
        },
      };
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => window.__askedSince !== null, null, { timeout: 10000 });
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-item")].every((b) => !b.textContent.includes("Case Beta") || !b.querySelector(".ci-where").textContent.includes("In Downloads")), null, { timeout: 10000 });
    got = await rows();
    check("asked from local midnight", await shell.evaluate(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return window.__askedSince === d.getTime(); }), true);
    check("Case Alpha, which it named, is today's; the pictures folder and a folder gone are not listed", got.filter((r) => r.where.includes("In Downloads")).map((r) => r.name), ["Case Alpha"]);
    check("Case Beta, which it did not name, is listed as opened here only", got.find((r) => r.name === "Case Beta").where.startsWith("Opened "), true);

    console.log("12. a PDF+ whose Downloads is not the linked folder: every folder is read, as before");
    await shell.evaluate(() => {
      window.pdfplusNative = { downloadsToday: async () => ({ name: "Elsewhere", folders: [] }) };
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-item")].some((b) => b.textContent.includes("Case Beta") && b.querySelector(".ci-where").textContent.includes("In Downloads")), null, { timeout: 10000 });
    check("Case Beta is today's again", (await rows()).find((r) => r.name === "Case Beta").where.startsWith("In Downloads today"), true);

    console.log("13. a folder opened here that is gone: no longer listed, and forgotten");
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      await dl.removeEntry("Case Beta", { recursive: true });
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => ![...document.querySelectorAll("#case-list .case-item .ri-name")].some((e) => e.textContent === "Case Beta"), null, { timeout: 10000 });
    got = await rows();
    check("Case Beta's row is gone, Case Alpha's still there", got.map((r) => r.name), ["Case Alpha"]);
    check("…nothing says Not found", (await shell.textContent("#case-list")).includes("Not found"), false);
    check("…and it is no longer remembered as opened here", await shell.evaluate(async () => {
      const db = await new Promise((resolve, reject) => { const req = indexedDB.open("pdfviewer-folders"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const n = await new Promise((resolve) => { const r = db.transaction("folders").objectStore("folders").count(); r.onsuccess = () => resolve(r.result); });
      db.close();
      return n;
    }), 0);
    console.log("13b. a folder that cannot be read for a moment (a run writing in it) keeps its row; one gone is still dropped");
    // The owner (2026-12-11): "Folder in Downloads but not on docket keeps disappearing from PDF+ when I run pdf linker".
    await shell.evaluate(async () => {
      const real = FileSystemDirectoryHandle.prototype.entries;
      window.__realEntries = real;
      window.__failAlpha = 0;
      FileSystemDirectoryHandle.prototype.entries = function () {
        if (this.name === "Case Alpha" && window.__failMode) {
          window.__failAlpha++;
          if (window.__failMode === "once" ? window.__failAlpha === 1 : true) throw new DOMException("A requested file or directory could not be found at the time an operation was processed.", window.__failMode === "busy" ? "InvalidStateError" : "NotFoundError");
        }
        return real.apply(this, arguments);
      };
      window.__failMode = "busy";
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => window.__failAlpha >= 3, null, { timeout: 10000 });
    await shell.waitForTimeout(600);
    check("every read failing as busy: Case Alpha's row stands, on its last listing", (await rows()).map((r) => r.name), ["Case Alpha"]);
    await shell.evaluate(() => { window.__failAlpha = 0; window.__failMode = "once"; window.dispatchEvent(new Event("focus")); });
    await shell.waitForFunction(() => window.__failAlpha >= 2, null, { timeout: 10000 });
    await shell.waitForTimeout(600);
    check("one read saying not found, the next fine: still listed", (await rows()).map((r) => r.name), ["Case Alpha"]);
    await shell.evaluate(() => { FileSystemDirectoryHandle.prototype.entries = window.__realEntries; window.__failMode = ""; window.dispatchEvent(new Event("focus")); });

    console.log("14. a run stopped part-way: Take over asks PDF-Linker to end it and run again");
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
      const gamma = await dl.getDirectoryHandle("Case Gamma", { create: true });
      await put(gamma, "Complaint.pdf", "%PDF-1.4 stand-in");
      await put(gamma, "ETA (estimating...).txt", "");
      await put(gamma, "Re-run PDF-Linker.bat", "@echo off\r\nREM Folder, for the text reader's Re-run button: QzpcQ2FzZSBHYW1tYQ\r\n");
      // Two hours on: nothing in Case Gamma has been written since.
      const real = Date.now.bind(Date);
      Date.now = () => real() + 2 * 3600000;
      // The pdf-linker: link, kept rather than handed to the system.
      window.__links = [];
      document.addEventListener("click", (e) => {
        const a = e.target.closest && e.target.closest("a[href^='pdf-linker:']");
        if (a) { window.__links.push(a.getAttribute("href")); e.preventDefault(); }
      }, true);
      // PDF-Linker's half: take the request file and keep what it said.
      window.__request = null;
      const poll = setInterval(async () => {
        try {
          const fh = await gamma.getFileHandle("PDF-Linker Run Request.json");
          window.__request = JSON.parse(await (await fh.getFile()).text());
          await gamma.removeEntry("PDF-Linker Run Request.json");
          clearInterval(poll);
        } catch { /* not yet */ }
      }, 200);
      window.dispatchEvent(new Event("focus"));
    });
    const gammaRow = "#case-list .case-row:has(.ri-name:text-is('Case Gamma'))";
    await shell.waitForSelector(`${gammaRow} .ci-takeover`, { timeout: 10000 });
    check("the row says stopped part-way, with Take over beside it",
      [(await shell.textContent(`${gammaRow} .ci-status`)).startsWith("Stopped part-way?"), await shell.textContent(`${gammaRow} .ci-takeover`)], [true, "Take over"]);
    check("…and no other row offers it", await shell.$$eval("#case-list .ci-takeover", (bs) => bs.length), 1);
    const readers = await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length);
    await shell.click(`${gammaRow} .ci-takeover`);
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .ci-takeover")].some((b) => b.dataset.armed), null, { timeout: 5000 });
    check("the first click only asks again", [await shell.textContent(`${gammaRow} .ci-takeover`), await shell.evaluate(() => [window.__links.length, window.__request])], ["Click again to end it", [0, null]]);
    check("…and opens no reader", await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length), readers);
    await shell.click(`${gammaRow} .ci-takeover`);
    await shell.waitForFunction(() => window.__request !== null, null, { timeout: 10000 });
    const req = await shell.evaluate(() => window.__request);
    const link = await shell.evaluate(() => window.__links[0] || "");
    check("the second asks PDF-Linker to take over, by the launcher's folder token and one nonce",
      [req.state, link.startsWith("pdf-linker://run?f=QzpcQ2FzZSBHYW1tYQ&d=Case%20Gamma&n="), link.endsWith("&n=" + req.nonce)], ["takeover", true, true]);
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-row")].some((r) => r.querySelector(".ri-name").textContent === "Case Gamma" && r.querySelector(".ci-status").textContent.startsWith("Taken over")), null, { timeout: 10000 });
    check("…and the row says so until the new run's ETA", [await shell.textContent(`${gammaRow} .ci-status`), await shell.$$eval("#case-list .ci-takeover", (bs) => bs.length)], ["Taken over — waiting for its ETA", 0]);

    console.log("15. PDF-Linker's line: Prioritize on a run going, move up, take out, kept 24 hours");
    await shell.evaluate(() => { Date.now = () => new Date().getTime(); window.dispatchEvent(new Event("focus")); });
    const rowOf = (name) => `#case-list .case-row:has(.ri-name:text-is('${name}'))`;
    const readPlace = (name) => shell.evaluate(async (name) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle(name);
      try { return JSON.parse(await (await (await dir.getFileHandle("PDF-Linker Priority.json")).getFile()).text()); }
      catch { return null; }
    }, name);
    const order = () => shell.$$eval("#case-list .case-row", (rs) => rs.map((r) => [r.querySelector(".ri-name").textContent, (r.querySelector(".ci-place") || {}).textContent || ""]));
    // The owner: "reserve the prioritize button for when that run is already going".
    await shell.waitForSelector(`${rowOf("Case Gamma")} .ci-line-add`, { timeout: 10000 });
    check("a finished case offers no Prioritize", await shell.$$eval(`${rowOf("Case Alpha")} .ci-line-add`, (b) => b.length), 0);
    await shell.evaluate(async () => {
      const alpha = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Alpha");
      const w = await (await alpha.getFileHandle("ETA ~6.04PM (1 of 4).txt", { create: true })).createWritable(); await w.close();
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForSelector(`${rowOf("Case Alpha")} .ci-line-add`, { timeout: 10000 });
    check("…one whose run is going does", await shell.getAttribute(`${rowOf("Case Alpha")} .ci-line-add`, "aria-label"), "Prioritize");
    await shell.click(`${rowOf("Case Alpha")} .ci-line-add`);
    await shell.waitForSelector(`${rowOf("Case Alpha")} .ci-place`, { timeout: 10000 });
    check("Prioritize: 1st in line, its place written into the folder", [await shell.textContent(`${rowOf("Case Alpha")} .ci-place`), (await readPlace("Case Alpha")).rank], ["1st", 1]);
    check("…and the click opened no reader", await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length), readers);
    await shell.click(`${rowOf("Case Gamma")} .ci-line-add`);
    await shell.waitForSelector(`${rowOf("Case Gamma")} .ci-place`, { timeout: 10000 });
    check("a second: 2nd, listed after the first", (await order()).slice(0, 2), [["Case Alpha", "1st"], ["Case Gamma", "2nd"]]);
    check("…the first can only go down, the last only up",
      await shell.evaluate(() => [...document.querySelectorAll("#case-list .ci-line-btn")].map((b) => b.disabled)), [true, false, false, false, true, false]);
    await shell.click(`${rowOf("Case Gamma")} .ci-line-btn[aria-label^='Move Case Gamma up']`);
    await shell.waitForFunction(() => document.querySelector("#case-list .case-row .ri-name").textContent === "Case Gamma", null, { timeout: 10000 });
    check("▲ swaps them, on Home and in the folders", [(await order()).slice(0, 2), (await readPlace("Case Gamma")).rank, (await readPlace("Case Alpha")).rank], [[["Case Gamma", "1st"], ["Case Alpha", "2nd"]], 1, 2]);
    await shell.click(`${rowOf("Case Gamma")} .ci-line-btn[aria-label^='Take Case Gamma out']`);
    const placeOf = (name) => { const r = [...document.querySelectorAll("#case-list .case-row")].find((x) => x.querySelector(".ri-name").textContent === name); const p = r && r.querySelector(".ci-place"); return p ? p.textContent : ""; };
    await shell.waitForFunction(`(${placeOf})("Case Gamma") === "" && (${placeOf})("Case Alpha") === "1st"`, null, { timeout: 10000 });
    check("✕ takes it out, its file removed, the one behind moved up to 1st",
      [await readPlace("Case Gamma"), (await readPlace("Case Alpha")).rank, await shell.textContent(`${rowOf("Case Alpha")} .ci-place`)], [null, 1, "1st"]);
    // PDF-Linker finishes Case Alpha: a DONE stamp newer than its place, and
    // the run removes the place's file, as PDF-Linker does.
    await shell.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 20));
      const alpha = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Alpha");
      await alpha.removeEntry("ETA ~6.04PM (1 of 4).txt");
      await alpha.removeEntry("PDF-Linker Priority.json");
      await alpha.removeEntry("DONE 3.12PM.txt");
      const w = await (await alpha.getFileHandle("DONE 3.31PM.txt", { create: true })).createWritable(); await w.close();
      window.dispatchEvent(new Event("focus"));
    });
    // The owner: "remember that priority for 24 hours so I don't have to keep pressing it".
    const placeFile = async (want) => { for (let k = 0; k < 80; k++) { const p = await readPlace("Case Alpha"); if (!!p === want) return p; await shell.waitForTimeout(250); } return readPlace("Case Alpha"); };
    const kept = await placeFile(true);
    const doneAt = await shell.evaluate(async () => (await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Alpha")).getFileHandle("DONE 3.31PM.txt")).getFile()).lastModified);
    check("a run that finishes leaves it in line: its file written again, newer than the finish, so a re-run is in line from its start",
      [kept.rank, kept.set > doneAt, await shell.textContent(`${rowOf("Case Alpha")} .ci-place`)], [1, true, "1st"]);
    check("…and the finished case keeps ▲ ▼ ✕ to change it by hand", await shell.$$eval(`${rowOf("Case Alpha")} .ci-line-btn`, (b) => b.length), 3);
    // A day and an hour on, the place is gone.
    await shell.evaluate(() => { Date.now = () => new Date().getTime() + 25 * 3600000; window.dispatchEvent(new Event("focus")); });
    check("24 hours on, the place is let go and its file removed", await placeFile(false), null);
    await shell.evaluate(() => { Date.now = () => new Date().getTime(); window.dispatchEvent(new Event("focus")); });
    await shell.waitForSelector(`${rowOf("Case Alpha")}`, { timeout: 10000 });
    check("…and back today, Case Alpha is in no line", await shell.$$eval(`${rowOf("Case Alpha")} .ci-place`, (e) => e.length), 0);
    console.log("16. the log to share: offered where PDF-Linker wrote it, opened over Home as plain text");
    check("…no row offers it before the file is there", await shell.$$eval("#case-list .ci-share-log", (b) => b.length), 0);
    const SHARED = "2026-11-05 13:33:58,374 [INFO] Processing: Declaration of […].pdf\n2026-11-05 13:34:01,002 [INFO]   Pseudonymize: leak scans done in 6s\n";
    await shell.evaluate(async (body) => {
      const alpha = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Alpha");
      const w = await (await alpha.getFileHandle("PDF-Linker Log to Share.txt", { create: true })).createWritable(); await w.write(body); await w.close();
      window.dispatchEvent(new Event("focus"));
    }, SHARED);
    await shell.waitForSelector(`${rowOf("Case Alpha")} .ci-share-log`, { timeout: 10000 });
    check("Case Alpha's row offers it, and only that row", [await shell.getAttribute(`${rowOf("Case Alpha")} .ci-share-log`, "aria-label"), await shell.$$eval("#case-list .ci-share-log", (b) => b.length)], ["Log to share", 1]);
    const tabsBefore = await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length);
    await shell.click(`${rowOf("Case Alpha")} .ci-share-log`);
    await shell.waitForSelector("dialog.share-log-dialog[open]", { timeout: 5000 });
    check("…a click opens the file's text, as it is, in a dialog", await shell.textContent("dialog.share-log-dialog .sl-text"), SHARED);
    check("…and opens no reader", await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length), tabsBefore);
    await shell.click("dialog.share-log-dialog .sl-close");
    check("Close takes it away", await shell.$$eval("dialog.share-log-dialog", (d) => d.length), 0);
    console.log("17. Word: the folder's Word documents open in Word, in PDF+ only");
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const put = async (d, name) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write("PK stand-in"); await w.close(); };
      const alpha = await dl.getDirectoryHandle("Case Alpha");
      await put(alpha, "Opposition draft.docx");
      await put(alpha, "Reply draft.docx");
      await put(alpha, "~$ply draft.docx");          // Word's lock file, while it has one open
      const gamma = await dl.getDirectoryHandle("Case Gamma");
      await put(gamma, "Notes.docx");
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForTimeout(1500);
    check("…in a browser no row offers it: a page cannot start Word", await shell.$$eval("#case-list .ci-word-btn", (b) => b.length), 0);
    await shell.evaluate(() => {
      // PDF+'s bridge (desktop/preload.js), kept here rather than opening Word.
      window.__openedDocs = [];
      window.pdfplusNative = { openDocument: async (file) => { window.__openedDocs.push(file.name); return true; } };
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForSelector(`${rowOf("Case Alpha")} .ci-word-btn`, { timeout: 10000 });
    check("in PDF+ each row with Word documents offers them, counted, the lock file left out",
      [await shell.getAttribute(`${rowOf("Case Alpha")} .ci-word-btn`, "aria-label"), await shell.getAttribute(`${rowOf("Case Gamma")} .ci-word-btn`, "aria-label")], ["Word (2)", "Word"]);
    const tabsWord = await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length);
    await shell.click(`${rowOf("Case Gamma")} .ci-word-btn`);
    await shell.waitForFunction(() => window.__openedDocs.length === 1, null, { timeout: 5000 });
    check("one document opens at the click", await shell.evaluate(() => window.__openedDocs.slice()), ["Notes.docx"]);
    await shell.click(`${rowOf("Case Alpha")} .ci-word-btn`);
    await shell.waitForSelector(".ci-word-menu[data-folder='Case Alpha']", { timeout: 5000 });
    check("several are listed under the button, with Open all", await shell.$$eval(".ci-word-menu .ci-word-item", (xs) => xs.map((x) => x.textContent)), ["Opposition draft.docx", "Reply draft.docx", "Open all 2"]);
    check("…the list is on screen in full, under the button", await shell.evaluate(() => {
      const m = document.querySelector(".ci-word-menu").getBoundingClientRect();
      const b = document.querySelector(".ci-word-btn.open").getBoundingClientRect();
      const hit = document.elementFromPoint(m.left + 10, m.bottom - 6);
      return m.top >= b.bottom && m.bottom <= window.innerHeight && !!hit && !!hit.closest(".ci-word-menu");
    }), true);
    await shell.screenshot({ path: process.env.WORD_SHOT || "/dev/null" }).catch(() => {});
    await shell.click(".ci-word-menu .ci-word-item:text-is('Reply draft.docx')");
    await shell.waitForFunction(() => window.__openedDocs.length === 2, null, { timeout: 5000 });
    check("…one opens from the list, and the list closes", [await shell.evaluate(() => window.__openedDocs[1]), await shell.$$eval(".ci-word-menu", (m) => m.length)], ["Reply draft.docx", 0]);
    await shell.click(`${rowOf("Case Alpha")} .ci-word-btn`);
    await shell.click(".ci-word-menu .ci-word-all");
    await shell.waitForFunction(() => window.__openedDocs.length === 4, null, { timeout: 5000 });
    check("…Open all opens every one", await shell.evaluate(() => window.__openedDocs.slice(2)), ["Opposition draft.docx", "Reply draft.docx"]);
    check("…and no click opened a reader or a folder", await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length), tabsWord);
    console.log("18. a run going says when it started, read off the end of pdf_linker.log");
    const stamp = (ms) => { const d = new Date(ms); const p = (n, w = 2) => String(n).padStart(w, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())},000`; };
    const t0 = Date.now() - 75 * 60000;
    await shell.evaluate(async ({ head, filler }) => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const delta = await dl.getDirectoryHandle("Case Delta", { create: true });
      const put = async (name, data) => { const w = await (await delta.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
      await put("Complaint.pdf", "%PDF-1.4 stand-in");
      // A long log: the start line far from its end, past one 512 KB look.
      await put("pdf_linker.log", head + filler);
      await put("ETA ~4.10PM (1 of 3).txt", "");
      window.dispatchEvent(new Event("focus"));
    }, { head: `${stamp(t0)} [INFO] Run started for folder: C:\\Cases\\Delta (provider=lexis) — on PC\n`, filler: `${stamp(t0)} [INFO]     Pre-scan 1/3: a.pdf\n`.repeat(20000) });
    const deltaRow = "#case-list .case-row:has(.ri-name:text-is('Case Delta'))";
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-row")].some((r) => r.querySelector(".ri-name").textContent === "Case Delta" && r.querySelector(".ci-where").textContent.startsWith("Started")), null, { timeout: 10000 });
    const sub = await shell.textContent(`${deltaRow} .ci-where`);
    check("the row says when the run started and how long it has gone", /^Started \d{1,2}:\d\d\s?[AP]M · going 1h 1[45]m · In Downloads today$/.test(sub) ? "ok" : sub, "ok");
    check("…and its pill still shows the ETA whole", await shell.$eval(`${deltaRow} .ci-status`, (e) => e.scrollWidth <= e.clientWidth), true);
    const t1 = Date.now() - 2 * 60000;
    await shell.evaluate(async (line) => {
      const delta = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("Case Delta");
      const fh = await delta.getFileHandle("pdf_linker.log");
      const size = (await fh.getFile()).size;
      const w = await fh.createWritable({ keepExistingData: true }); await w.seek(size); await w.write(line); await w.close();
      const m = await (await delta.getFileHandle("ETA ~4.12PM (1 of 3).txt", { create: true })).createWritable(); await m.close();
      await delta.removeEntry("ETA ~4.10PM (1 of 3).txt");
      window.dispatchEvent(new Event("focus"));
    }, `${stamp(t1)} [INFO] Run started for folder: C:\\Cases\\Delta (provider=lexis) — on PC\n`);
    await shell.waitForFunction(() => [...document.querySelectorAll("#case-list .case-row")].some((r) => r.querySelector(".ri-name").textContent === "Case Delta" && /going (2|3)m/.test(r.querySelector(".ci-where").textContent)), null, { timeout: 10000 });
    check("…a new run's start, added to the log, is read on the next look", /^Started .* · going (2|3)m/.test(await shell.textContent(`${deltaRow} .ci-where`)), true);
    check("no page errors", errors, []);
    await app.close();
  } finally {
    await browser.close();
    site.stop();
  }
}
await browserPart();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
