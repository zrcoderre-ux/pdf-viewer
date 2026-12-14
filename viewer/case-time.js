// Time spent on each case (pwa/app-web.js, "Home: time per case"). The owner
// (2026-12-13), of a time-per-matter log that runs silently: "yes. And
// display how long it took after I mark finished."
//
// WHAT IS COUNTED. Each PDF+ window looks every TICK_MS; the look credits the
// time since the last one to the case folder its front tab reads, where
//   - that window is the PDF+ window used last (Home, used after it, stops
//     the clock: the case is no longer what is being worked),
//   - it is not minimized,
//   - and someone is at the computer: a key or the mouse touched, in ANY
//     program, within IDLE_MS, and the screen not locked. The papers are
//     read here and the ruling is written in Word on the other screen, so
//     "PDF+ has the focus" would leave most of the work out; the desktop app
//     asks Windows how long the machine has sat idle instead
//     (desktop/main.js, "pdfplus:activity"). In a browser, with nothing to
//     ask, the window must be the one in front.
// TEXT MODE APART (the owner, 2026-12-13: "Track time spent using text mode
// separately. I want both a total number and time without counting text
// mode"). A look made while the case's reader shows the text (not 📑 PDF
// mode) is credited to the day's text-mode seconds as well as its total, so
// the total less the text is the time without it.
//
// A look that comes late (a timer held back in a covered window, the
// computer asleep) credits GAP_MAX_MS at most.
//
// WHERE IT IS KEPT. localStorage (TIME_KEY), which every PDF+ window shares:
// { v: 1, cases: { <folder name>: { days: { "2026-12-13": seconds }, text: {
// "2026-12-13": seconds of those in text mode }, last } } }.
// By the day, so the hover can say when; a case not touched in KEEP_DAYS is
// dropped. It never leaves the computer and is in no case folder.
//
// Pure; tested in node by test-case-time.mjs.

export const TIME_KEY = "pdfplusCaseTime";
export const TIME_OFF_KEY = "pdfplusCaseTimeOff";
export const FRONT_KEY = "pdfplusCaseTimeFront";
export const TICK_MS = 15000;
export const IDLE_MS = 5 * 60000;
export const GAP_MAX_MS = 2 * 60000;
export const KEEP_DAYS = 400;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, "0");
/** The local day of `ms`, as "2026-12-13". */
export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The stored log read: { cases }, empty where the text is not one. */
export function parseLog(text) {
  let data = null;
  try { data = JSON.parse(String(text || "")); } catch { data = null; }
  const cases = {};
  const src = data && typeof data === "object" && data.cases && typeof data.cases === "object" ? data.cases : {};
  for (const name of Object.keys(src)) {
    const c = src[name];
    if (!c || typeof c !== "object" || !c.days || typeof c.days !== "object") continue;
    const days = {}, text = {};
    for (const k of Object.keys(c.days)) {
      const s = Number(c.days[k]);
      if (!(DAY_RE.test(k) && Number.isFinite(s) && s > 0)) continue;
      days[k] = s;
      const t = Number(c.text && typeof c.text === "object" ? c.text[k] : 0);
      if (Number.isFinite(t) && t > 0) text[k] = Math.min(t, s);
    }
    if (Object.keys(days).length) cases[name] = { days, text, last: Number(c.last) || 0 };
  }
  return { cases };
}
/** The log as it is stored. */
export function serializeLog(log) {
  return JSON.stringify({ v: 1, cases: log.cases });
}

/**
 * Whether a look counts. `s`: off (the setting), name (the front tab's case
 * folder, "" for none), front (this window is the PDF+ window used last),
 * and either native { idle: seconds, locked, minimized } from the desktop
 * app, or, without it, focused (this window has the focus) and visible.
 */
export function shouldCount(s) {
  if (!s || s.off || !s.name || !s.front) return false;
  const n = s.native;
  if (n && typeof n === "object" && Number.isFinite(Number(n.idle))) {
    return !n.minimized && !n.locked && Number(n.idle) * 1000 < IDLE_MS;
  }
  return !!s.focused && s.visible !== false;
}

/** The milliseconds a look at `now` credits, the last one at `last` (0: the first). */
export function tickSpan(last, now) {
  if (!last || !(now > last)) return 0;
  return Math.min(now - last, GAP_MAX_MS);
}

/** `ms` more on `name`, on the day of `now`, in text mode where `text`. Changes `log`, and returns it. */
export function credit(log, name, ms, now, text = false) {
  if (!name || !(ms > 0)) return log;
  const c = log.cases[name] || (log.cases[name] = { days: {}, text: {}, last: 0 });
  const k = dayKey(now);
  const more = (v) => Math.round(((v || 0) + ms / 1000) * 10) / 10;
  c.days[k] = more(c.days[k]);
  if (text) c.text[k] = more(c.text[k]);
  c.last = now;
  return log;
}

/** The cases not touched in KEEP_DAYS dropped. Changes `log`, and returns it. */
export function prune(log, now) {
  for (const name of Object.keys(log.cases)) {
    if (now - (log.cases[name].last || 0) > KEEP_DAYS * 86400000) delete log.cases[name];
  }
  return log;
}

/** What is logged for `name`: { seconds, text (those in text mode), days: [[day, seconds, text]…] oldest first }. */
export function totalFor(log, name) {
  const c = log && log.cases ? log.cases[name] : null;
  if (!c) return { seconds: 0, text: 0, days: [] };
  const days = Object.keys(c.days).sort().map((k) => [k, c.days[k], (c.text && c.text[k]) || 0]);
  return { seconds: days.reduce((a, d) => a + d[1], 0), text: days.reduce((a, d) => a + d[2], 0), days };
}

/** "45 min", "2 h 5 min", "3 h"; "" under a minute. */
export function durationText(seconds) {
  const m = Math.round(Number(seconds) / 60);
  if (!(m >= 1)) return "";
  const h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${m} min`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8, 10))}`;

/**
 * What a hearing marked done says of its case folder's time: { text, title,
 * minutes, without }: the total, then the time without text mode. Null where under a minute is logged (a case never opened here
 * says nothing).
 */
export function tookText(log, name) {
  const t = totalFor(log, name);
  const d = durationText(t.seconds);
  if (!d) return null;
  const minutes = Math.round(t.seconds / 60);
  // The two are rounded together, so they never add up to a minute off.
  const without = Math.max(0, minutes - Math.round(t.text / 60));
  const mins = (m) => durationText(m * 60) || "0 min";
  const days = t.days.filter((x) => durationText(x[1]));
  const dayWithout = (x) => mins(Math.max(0, Math.round(x[1] / 60) - Math.round(x[2] / 60)));
  const dayIn = (x) => (dayWithout(x) === durationText(x[1]) ? "" : `, ${dayWithout(x)} without text mode`);
  const by = days.length > 1 ? ` over ${days.length} days (${days.map((x) => `${dayText(x[0])}: ${durationText(x[1])}${dayIn(x)}`).join("; ")})` : days.length ? ` on ${dayText(days[0][0])}` : "";
  return {
    // None of it in text mode: the second figure would be the first again
    // (the owner, 2026-12-14: "If the time without text mode is the same as
    // the totaal time, don't include the separate without text mode time").
    text: without === minutes ? `Took ${d}` : `Took ${d} · ${mins(without)} without text mode`,
    minutes, without,
    title: `${d} with ${name} open in PDF+${by}${without === minutes ? ", none of it in text mode" : `: ${mins(minutes - without)} in text mode, ${mins(without)} without it`}.\nCounted while its window was the PDF+ window used last and not minimized, and a key or the mouse had been touched in the last ${IDLE_MS / 60000} minutes, in any program. Time after it was marked done is added.`,
  };
}
