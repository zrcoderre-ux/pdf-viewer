// Home's Case folders list (pwa/app-web.js, "Home: case folders"): which
// folders to show, and what PDF-Linker is doing in each. Pure: the shell reads
// each folder into a listing and hands it here, so the rules are tested in
// node (test-case-folders.mjs) without a file system.
//
// A LISTING is what one look at a folder found:
//   { files: [{ name, size, at }], dirs: [name], held }
// `files` are the folder's own files (`at` its lastModified, ms), `dirs` its
// subfolders' names, `held` how many exports in its Text Files folder are
// quarantined (`*.txt.LEAK`). The shell gets `size` and `at` only for the
// files that say something (signalFile), since every getFile is a trip to
// the disk; the others carry only their name.

import { runMarker, isKeyName, isExportName, TEXT_SUBFOLDER } from "./textdoc.js";
export { runMarker };

// A run with nothing written for this long is read as a dead one: "stalled"
// where neither the ETA marker nor pdf_linker.log has been written for
// RUN_STALE_MS (runLooksStalled). The reader's run bar asks the same
// (text-reader.js). PDF-Linker re-stamps the marker's time every two minutes
// while the run lives (its `_eta_heartbeat_on`, since 2026-11-03), whatever
// it is doing, so a live run's marker never reaches this age and a dead
// run's stops moving with the process; the log counts too, for a PDF-Linker
// older than that, which narrates every file into it.
//
// The finish the marker projects is NOT asked (it was until 2026-12-08: a
// run short of its projected finish was never "stalled"). The marker's name
// carries a clock with no day, and the heartbeat moves the marker's time
// while the name stands, so the clock was read off a time hours after it was
// written: a run started at 11 AM and seeded "~2:30 PM", still stamped at
// 9 PM when the computer was shut down, projected 2:30 PM the NEXT day, and
// Home called it running, with no Take over, all the next morning (the
// owner: "This run is clearly not still going (I shut my computer down last
// night)"). A dead run inside its estimate was hidden the same way on the
// day itself. The heartbeat is the sign of life; an estimate is not.
export const RUN_STALE_MS = 30 * 60000;

/**
 * Whether a run whose newest ETA marker is `eta` ({ label, at }) looks dead
 * at `now`: neither the marker nor pdf_linker.log (`logAt`, ms, 0 unknown)
 * written for RUN_STALE_MS.
 */
export function runLooksStalled(eta, logAt, now) {
  if (!eta) return false;
  return now - Math.max(eta.at || 0, logAt || 0) > RUN_STALE_MS;
}

const LOG_FILE = "pdf_linker.log";
/**
 * PDF-Linker's copy of its log with every value it set into a message taken
 * out (PDF-Linker's `_SHARE_LOG_FILE`, `_share_redact_value`): no party, file
 * or folder name, so it can be sent to whoever is diagnosing a run. Written
 * as the run goes; Home's "Log to share" opens it (app-web.js, showShareLog).
 */
export const SHARE_LOG_FILE = "PDF-Linker Log to Share.txt";

/**
 * The Word documents in a case folder's own listing (not its subfolders),
 * by name, for Home's Word button: a draft, a Word filing. Word's "~$" lock
 * file, which stands beside a document while Word has it open, is none.
 */
export function wordDocs(listing) {
  return ((listing && listing.files) || [])
    .map((f) => String(f.name || ""))
    .filter((n) => /\.(docx|docm|doc|dotx|rtf)$/i.test(n) && !n.startsWith("~$"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
}

/** Whether a folder's listing holds the log to share. */
export function hasShareLog(listing) {
  const want = SHARE_LOG_FILE.toLowerCase();
  return !!listing && (listing.files || []).some((f) => String(f.name || "").toLowerCase() === want);
}
const LEAKS_FILE = "leaks.xlsx";
// The notice PDF-Linker's full run leaves in a case folder while a document
// of it has NO text export (its export failed, so nothing in it was faked),
// and removes on the run that exports them all. Its name is the signal
// (pdf_linker.py, `_NOT_EXPORTED_FILE`): a listing carries no contents.
const NOT_EXPORTED_FILE = "documents not exported.txt";
const RUN_RECORD_FILE = "pdf-linker run record.json";
const isDocName = (n) => /\.(pdf|docx?)$/i.test(n);

/**
 * Whether a file's size and time are worth reading: the run's markers, its
 * log, run record, key and worksheet, and the documents themselves (a folder
 * downloaded today and not run yet says so only by them).
 */
export function signalFile(name) {
  const low = String(name || "").toLowerCase();
  return !!runMarker(name) || low === LOG_FILE || low === LEAKS_FILE || low === RUN_RECORD_FILE || low === NOT_EXPORTED_FILE
    || isKeyName(name) || isDocName(name);
}

/** Whether a listing is a case folder: documents to run, or a run's traces. */
export function isCaseListing(listing) {
  if (!listing) return false;
  const files = listing.files || [];
  if (files.some((f) => isDocName(f.name) || isKeyName(f.name) || runMarker(f.name)
    || f.name.toLowerCase() === LOG_FILE)) return true;
  if (files.some((f) => isExportName(f.name))) return true;
  return (listing.dirs || []).some((d) => d.toLowerCase() === TEXT_SUBFOLDER.toLowerCase());
}

/** Midnight that began the local day `now` falls in. */
export function startOfDay(now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The newest time any signal file in the listing was written, or 0. */
export function lastActivity(listing) {
  let at = 0;
  for (const f of (listing && listing.files) || []) if (typeof f.at === "number" && f.at > at) at = f.at;
  return at;
}

/**
 * Whether Home's Case folders list leaves a folder out because its case is
 * settled: its hearing (`hearing`: { mark, date }) is marked done or off
 * calendar. Not while a run is going in it, which wants watching; and not a
 * folder worked in since (the owner, 2026-12-11: "Folder in Downloads but not
 * on docket keeps disappearing from PDF+ when I run pdf linker" — "when the
 * run finishes"): one a run finished in or a file was written in today, or
 * after the day of a hearing already past, holds work the mark does not
 * cover, and stays. `activity` is the newest time anything was written in it
 * (lastActivity, the run's finish, the folder's own time).
 */
export function folderSettled(hearing, status, activity, now) {
  if (!hearing || !hearing.mark) return false;
  if (status && /^(running|starting|stalled)$/.test(status.state)) return false;
  const at = Math.max(activity || 0, (status && status.at) || 0);
  if (at >= startOfDay(now)) return false;
  if (hearing.date && hearing.date < startOfDay(now) && at >= startOfDay(hearing.date) + 86400000) return false;
  return true;
}

/**
 * Whether a folder in Downloads belongs to today: a file in it written today,
 * or a .zip of the folder's name that came down today (Windows' Extract All
 * keeps the times the files had in the zip, so a case extracted this morning
 * can carry last week's dates). `zipsToday` is the lower-cased stems of the
 * zips in Downloads written today.
 */
export function isToday(name, listing, now, zipsToday = new Set()) {
  if (lastActivity(listing) >= startOfDay(now)) return true;
  return zipsToday.has(String(name || "").toLowerCase());
}

// ---- When the run going started --------------------------------------------
//
// The owner (2026-11-05): "update the home screen case folders run to show
// what time the run started and how long it has been going". Nothing Home
// already read says when a run began: the ETA marker is renamed as the run
// goes and re-stamped every two minutes. Every PDF-Linker opens its run with
// a "Run started for folder:" line in pdf_linker.log, at the time it was
// written, so the start is that line's time (`lastRunStart`); app-web.js
// reads the log from its end until it finds one, and after that only what
// the run has added (`readRunStart`).
const RUN_START_RE = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d),(\d{3}) \[[A-Z]+\] Run started for folder:/gm;

/** The local time (ms) of the last "Run started for folder:" line in `text`, or 0. */
export function lastRunStart(text) {
  let at = 0;
  for (const m of String(text || "").matchAll(RUN_START_RE)) {
    at = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]).getTime();
  }
  return at;
}

/** The local time (ms) of the first "Run started for folder:" line in `text`, or 0. */
export function firstRunStart(text) {
  for (const m of String(text || "").matchAll(RUN_START_RE)) {
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]).getTime();
  }
  return 0;
}

/** A duration as the row says it: "45m", "3h 12m", "under a minute". */
export function durationText(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1) return "under a minute";
  const h = Math.floor(min / 60);
  return h ? `${h}h ${min % 60}m` : `${min}m`;
}

/**
 * What PDF-Linker is doing in the folder, read off its traces:
 *   { state, label, at, leaks, held, key }
 * state is
 *   "running"  an ETA marker newer than any DONE stamp
 *   "stalled"  the same, but the run looks dead (runLooksStalled): nothing
 *              written for RUN_STALE_MS
 *   "done"     a DONE stamp newer than any ETA marker
 *   "ran"      no marker, but a key or a log: an earlier run's, its stamp gone
 *   "new"      nothing a run leaves: not run yet
 * `label` is the marker's own words ("~6:04 PM (6 of 13)"), `at` the time of
 * the trace the state was read from (with a run going, `alive` is the newer
 * of the marker and the log). Markers count only when empty, as
 * PDF-Linker scopes its own (`_marker_mtime`) and the reader does
 * (runMarkersIn): a file the operator named "ETA notes.txt" is not one.
 */
export function folderStatus(listing, now) {
  let eta = null, done = null, key = null, log = null, leaks = false, notExported = false;
  for (const f of (listing && listing.files) || []) {
    const m = runMarker(f.name);
    if (m) {
      if (f.size !== 0 || typeof f.at !== "number") continue;
      const hit = { label: m.label, at: f.at };
      if (m.kind === "ETA") { if (!eta || hit.at > eta.at) eta = hit; }
      else if (!done || hit.at > done.at) done = hit;
      continue;
    }
    const low = f.name.toLowerCase();
    if (low === LEAKS_FILE) leaks = true;
    else if (low === NOT_EXPORTED_FILE) notExported = true;
    else if (low === LOG_FILE) log = f;
    else if (isKeyName(f.name) && (!key || (f.at || 0) > (key.at || 0))) key = f;
  }
  const held = (listing && listing.held) || 0;
  const base = { leaks, held, key: !!key, ...(notExported ? { notExported: true } : {}) };
  if (eta && (!done || eta.at > done.at)) {
    const logAt = log && log.at > eta.at ? log.at : 0;
    // The start the log names, where it belongs to this run: after the last
    // finish, and not in the future.
    const rs = (listing && listing.runStart) || 0;
    const started = rs && rs <= now && (!done || rs > done.at) ? rs : 0;
    return {
      ...base, state: runLooksStalled(eta, logAt, now) ? "stalled" : "running",
      label: eta.label, at: eta.at, alive: Math.max(eta.at, logAt),
      ...(started ? { started } : {}),
    };
  }
  if (done) return { ...base, state: "done", label: done.label, at: done.at };
  if (key || log) return { ...base, state: "ran", label: "", at: Math.max((key && key.at) || 0, (log && log.at) || 0) };
  return { ...base, state: "new", label: "", at: 0 };
}

// A run the reader's Re-run PDF-Linker has just started (text-reader.js
// rerunLinker posts "textreader:run" the moment PDF-Linker takes the request).
// The folder's own traces say so only once PDF-Linker writes its ETA marker,
// and until then Home went on showing the last run's finish: the owner, "there
// is a bit of a lag on the home screen between when the case folder closes and
// when it recognizes that a re-run has started". So Home says it has started,
// and gives way to the folder's own status once a marker newer than the start
// is there — an ETA, or a DONE for a run quicker than a look. A start the
// folder never confirms is let go after RUN_START_WAIT_MS.
export const RUN_START_WAIT_MS = 10 * 60000;
// The ETA marker may be written a moment before the reader hears the request
// was taken (it looks every half second), so an ETA this much older counts.
const RUN_START_SLACK_MS = 60000;

/**
 * The status Home shows for a folder whose re-run started at `startedAt`:
 * { status, keep } — `status` folderStatus's own answer once the run's ETA
 * (or a DONE) newer than the start is there, or after RUN_START_WAIT_MS,
 * with `keep` false; until then a "starting" status, `keep` true. `how` is
 * "takeover" for a start from Home's Take over (app-web.js, takeOverRun),
 * which the status carries so the row says so.
 */
export function withRunStart(st, startedAt, now, how = "rerun") {
  if (!startedAt || now - startedAt > RUN_START_WAIT_MS) return { status: st, keep: false };
  // The ETA may be stamped a moment before the start was heard; a DONE never
  // is (the last run's DONE, a minute old, is not this run finishing).
  const since = st && st.state === "done" ? startedAt + 1 : startedAt - RUN_START_SLACK_MS;
  if (st && /^(running|stalled|done)$/.test(st.state) && typeof st.at === "number" && st.at >= since) return { status: st, keep: false };
  const base = st || { leaks: false, held: 0, key: false };
  return { status: { ...base, state: "starting", label: "", at: startedAt, how }, keep: true };
}

// A case folder whose run has stood finished and clean this long is opened in
// PDF mode (text-reader.js, pdfModeIfSettled): the text has been reviewed, and
// what is left to do is read the PDFs.
export const SETTLED_MS = 60 * 60000;
// …except a run that finished overnight, from 9:00 PM to before 8:00 AM local
// time: nobody has reviewed its text yet, so the folder opens on the text for
// one final review (the owner's decision of Nov 2).
export const OVERNIGHT_FROM = 21;
export const OVERNIGHT_UNTIL = 8;

/** Whether `at` (ms) falls overnight, local time: 9:00 PM to before 8:00 AM. */
export function finishedOvernight(at) {
  const h = new Date(at).getHours();
  return h >= OVERNIGHT_FROM || h < OVERNIGHT_UNTIL;
}

/**
 * Whether a case folder opens in PDF mode rather than the text: its last run
 * finished (a DONE stamp newer than any ETA marker) more than SETTLED_MS ago,
 * in the day (not finishedOvernight), with no LEAKS.xlsx standing and no
 * export held as .LEAK. `st` is folderStatus's answer. A DONE stamp is written
 * again by every run, a --fix-leaks run included, so the hour, and the time of
 * day, are the run's that left the folder clean.
 */
export function opensInPdfMode(st, now) {
  return !!st && st.state === "done" && !st.leaks && !st.held && !st.notExported && typeof st.at === "number"
    && now - st.at > SETTLED_MS && !finishedOvernight(st.at);
}

/** "3:04 PM" today, "Oct 28, 3:04 PM" another day. */
export function whenText(at, now) {
  if (!at) return "";
  const d = new Date(at);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (at >= startOfDay(now)) return time;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + ", " + time;
}

function agoText(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1) return "less than a minute ago";
  if (min < 90) return `${min} minute${min === 1 ? "" : "s"} ago`;
  return `${Math.round(min / 60)} hours ago`;
}

/**
 * The status as Home says it: { text, title, tone } — `tone` the pill's
 * colour ("run", "warn", "ok", "idle"), `title` the longer word on hover.
 */
/** The row's second line for a run going: "Started 1:03 PM · going 1h 15m", or "" with no start. */
export function runningSub(st, now) {
  return st && st.started ? `Started ${whenText(st.started, now)} · going ${durationText(now - st.started)}` : "";
}

/**
 * Whether the row shows its LEAKS badge: a LEAKS.xlsx in the folder, and no
 * run going (the owner, 2026-11-24: "Hide the LEAKS warning while PDF Linker
 * is running (so it doesn't catch my eye and make me think I need to do
 * something when I don't)"). The run rewrites the sheet, so the one standing
 * is the last run's. A run that looks stopped shows it again.
 */
export function showsLeaks(st) {
  return !!(st && st.leaks && st.state !== "running" && st.state !== "starting");
}

export function statusText(st, now) {
  const extras = [];
  // A document with no export is said first: nothing in it was faked (the
  // owner, 2026-11-30, after one went ten days unnoticed behind "Finished").
  // Not while a run is going, which is the run that may export it.
  if (st.notExported && st.state !== "running" && st.state !== "starting") extras.push("a document was NOT exported");
  if (st.held) extras.push(`${st.held} held as .LEAK`);
  // LEAKS.xlsx has a badge of its own on the row (app-web.js, leaksChip; the
  // owner, 2026-11-20: "show whether there is a LEAKS SHEET in the folder"),
  // so the status's words leave it out; it still turns the status amber.
  const tail = extras.length ? " · " + extras.join(" · ") : "";
  if (st.leaks) extras.push("LEAKS.xlsx to answer");
  switch (st.state) {
    case "starting":
      if (st.how === "takeover") {
        return {
          text: "Taken over — waiting for its ETA",
          title: `Take over asked PDF-Linker at ${whenText(st.at, now)} to end the run that stopped part-way and start the folder's Re-run PDF-Linker. Its ETA shows here as soon as the new run writes it; pdf_linker.log says what was ended.`,
          tone: "run",
        };
      }
      return {
        text: "Re-run started — waiting for its ETA",
        title: `Re-run PDF-Linker started the run at ${whenText(st.at, now)}. Its ETA shows here as soon as PDF-Linker writes it.`,
        tone: "run",
      };
    case "running": {
      const logNote = st.alive > st.at ? `, pdf_linker.log ${agoText(now - st.alive)}` : "";
      return {
        text: `Running — ETA ${st.label}`,
        sub: runningSub(st, now),
        title: `PDF-Linker is running on this folder${st.started ? `: it started at ${whenText(st.started, now)} and has been going ${durationText(now - st.started)}` : ""} (its ETA file was updated ${agoText(now - st.at)}${logNote}). Opening it now shows the last run's text, which the run is replacing.`,
        tone: "run",
      };
    }
    case "stalled":
      return {
        text: `Stopped part-way? ETA ${st.label}`,
        sub: runningSub(st, now),
        title: `${st.started ? `The run started at ${whenText(st.started, now)}, ${durationText(now - st.started)} ago. ` : ""}Neither the ETA file nor pdf_linker.log has been written for ${agoText(now - (st.alive || st.at)).replace(/ ago$/, "")}, and a run going re-stamps its ETA file every two minutes: a run that stopped part-way (the computer shut down, PDF-Linker closed) leaves its ETA file behind. pdf_linker.log in the folder says how it ended. Take over ends the run if it is still holding the folder and starts it again; what it finished stays done.`,
        tone: "warn",
      };
    case "done":
      return {
        // Just "Finished"; when is on the hover (the owner, 2026-11-24: "The
        // pdf linker run can just show Finished with the date and time
        // viewable on hover").
        text: `Finished${tail}`,
        title: `PDF-Linker's last run finished at ${whenText(st.at, now)} (its DONE stamp reads ${st.label}).${extras.length ? " " + extras.join("; ") + "." : ""}${st.notExported ? " Documents Not Exported.txt in the folder names each document with no text export: nothing in it was faked, and any older .txt for it is out of date. Re-run PDF-Linker tries it again." : ""}`,
        tone: extras.length ? "warn" : "ok",
      };
    case "ran":
      return {
        text: `Run ${whenText(st.at, now)}${tail}`,
        title: "PDF-Linker has run on this folder; no DONE stamp is standing, so pdf_linker.log says how its last run ended.",
        tone: extras.length ? "warn" : "idle",
      };
    default:
      return { text: "Not run yet", title: "No key, log or run marker: PDF-Linker has not run on this folder.", tone: "idle" };
  }
}

// ---- PDF-Linker's line (the owner, 2026-11-04) ------------------------------
//
// "a way where I can, from the home screen on PDF+, indicate the priority
// order of cases running or to be run with PDF Linker. The higher priority
// indicates that i need it done sooner, and it should cut the line for access
// to cores and whatever other processing it needs that is in short supply."
// Home keeps a LINE of case folders, and writes each one's place into
// PRIORITY_FILE in that folder: a page cannot reach a machine-wide place, but
// it can write into a folder it holds, and the run reads its own folder.
// PDF-Linker (`_run_priority_read`, `_start_run_priority`) gives a run with a
// place ahead of another its OCR cores first and lowers the other's CPU
// priority while both run; a run with no place stands behind every one that
// has one. The format changes only in step with PDF-Linker's reader.
//
// A place is spent once the folder finishes a run after it was given: a file
// whose `set` is older than the folder's newest DONE stamp is no place, here
// and in PDF-Linker, and the run that finishes removes it. So a case leaves
// the line when it is done, and a finished case ranked again (to be re-run)
// stands in it until that run finishes.
export const PRIORITY_FILE = "PDF-Linker Priority.json";
export const RANK_MAX = 99;

/** The file's text for place `rank` (1 first), given at `set` (ms). */
export function priorityText(rank, set) {
  return JSON.stringify({ rank, set }) + "\n";
}

/** { rank, set } from the file's text, or null where it says no place. */
export function parsePriority(text) {
  let data;
  try { data = JSON.parse(String(text || "")); } catch { return null; }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const { rank, set } = data;
  if (!Number.isInteger(rank) || rank < 1 || rank > RANK_MAX) return null;
  if (typeof set !== "number" || !Number.isFinite(set)) return null;
  return { rank, set };
}

/**
 * The folder's place in line, or 0 for none: the listing's `priority`
 * ({ rank, set }, read off PRIORITY_FILE) where no DONE stamp is newer than
 * the time it was given.
 */
export function liveRank(listing) {
  const p = listing && listing.priority;
  if (!p) return 0;
  for (const f of listing.files || []) {
    const m = runMarker(f.name);
    if (m && m.kind === "DONE" && f.size === 0 && typeof f.at === "number" && f.at > p.set) return 0;
  }
  return p.rank;
}

/**
 * The line after one change: `line` is the folders in line, first first (any
 * values compared with ===), `who` the one the change is about, `op` "add"
 * (to the end), "up", "down" or "remove". A move past either end changes
 * nothing; the line never grows past RANK_MAX.
 */
export function changeLine(line, who, op) {
  const out = line.slice();
  const i = out.indexOf(who);
  if (op === "add") { if (i < 0 && out.length < RANK_MAX) out.push(who); return out; }
  if (i < 0) return out;
  if (op === "remove") out.splice(i, 1);
  else if (op === "up" && i > 0) [out[i - 1], out[i]] = [out[i], out[i - 1]];
  else if (op === "down" && i < out.length - 1) [out[i + 1], out[i]] = [out[i], out[i + 1]];
  return out;
}

/** "1st", "2nd", "3rd", "11th", "22nd". */
export function ordinal(n) {
  const t = n % 100;
  const suffix = t >= 11 && t <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th";
  return n + suffix;
}

/** The hover on a row's place in line. */
export function lineTitle(place, name) {
  return `${name} is ${ordinal(place)} in PDF-Linker's line. While it runs, its OCR takes the cores ahead of every run behind it, and those runs drop to below-normal CPU priority so it is served first wherever the computer is short. The others keep working, just slower. It keeps its place for 24 hours from when it was given, through any re-run, unless you move it or take it out.`;
}

/**
 * The rows in the order Home lists them: the line first, in its order, then
 * the runs going, then by the latest thing that happened to each (opened
 * here, a run's trace, a file downloaded), newest first. A row is
 * { name, opened, today, status, activity, rank } (rank 0: not in line).
 */
export function sortRows(rows) {
  const line = (r) => (r.rank > 0 ? r.rank : Infinity);
  const rank = (r) => (r.status && /^(running|starting)$/.test(r.status.state) ? 0 : 1);
  const latest = (r) => Math.max(r.opened || 0, (r.status && r.status.at) || 0, r.activity || 0);
  return rows.slice().sort((a, b) => (line(a) === line(b) ? 0 : line(a) < line(b) ? -1 : 1)
    || rank(a) - rank(b) || latest(b) - latest(a)
    || String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: "base" }));
}
