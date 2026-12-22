// The time a motion took, where Claude runs were made on its case
// (pwa/app-web.js, "Home: time per motion"). The owner (2026-12-22): "if
// there were any claude runs on that case, the time spent on it is
// calculated as the time between the first claude run and when it was
// marked done. When multiple motions overlap in that time, reduce the
// estimated time spent on each accordingly, such that I cannot work more
// than 9 hours a day on the aggregate of all motions."
//
// A hearing with no Claude run keeps its case folder's logged time
// (viewer/case-time.js), as before.
//
// WHAT IS KEPT. Claude Run Status.json carries a case's runs of the last
// hours and its latest one only, and the sheet says a hearing is done (green)
// but not when. So Home notes, each time it looks (`observe`), every run it
// sees for a hearing (its id and start) and when the hearing turned done:
// the moment Done is pressed in PDF+ (`markDone`), a no-date case's own done
// time, else the first look that finds it done after one that found it not
// done (marked in Excel). A hearing first seen already done has no done time
// and keeps the logged figure. Unmarked, the done time is dropped.
//
// WHICH RUN IS A MOTION'S. Runs are matched to a hearing by its case, so two
// motions in one case see each other's runs. A run belongs to the motion of
// its case finished first after it started (`ownedRuns`): a run made before
// one motion was marked done is that motion's, not the next one's. Two
// motions still open share it.
//
// THE SHARE (`allocate`). Every motion from its first run to its done time
// (one still open, listed and not off calendar: to now) is laid on the
// clock. Where k motions run at once each is given 1/k of that stretch. Then
// each day is held to DAY_MAX_MS across everything: the time logged that day
// in case folders with no such motion is taken first, and what the motions
// were given that day is scaled down to what is left. Nights and weekends
// are not left out: a motion open over one counts up to the cap that day.
//
// Kept in localStorage (SPANS_KEY), never in a case folder or sent anywhere:
// { v: 1, spans: { <hearingKey>: { folder, runs: { <run id>: start }, done,
//   open (last look that found it not done), seenDone } } }.
// Pure; tested in node by test-motion-time.mjs.

export const SPANS_KEY = "pdfplusMotionSpans";
export const DAY_MAX_MS = 9 * 3600 * 1000;
export const KEEP_DAYS = 400;
const RUNS_MAX = 40;
const DAY = 86400000;

const pad = (n) => String(n).padStart(2, "0");
/** The local day of `ms`, as "2026-12-22". */
export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** The local midnight after `ms`. */
function nextMidnight(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/** A hearing's key in the store: its case, day and motion (a sheet row can move). */
export function hearingKey(hg) {
  if (!hg) return "";
  if (hg.undated) return "undated:" + String(hg.caseNumber || "").toUpperCase();
  const who = String(hg.caseNumber || hg.caseName || "").toUpperCase();
  if (!who || !hg.date) return "";
  return `${who}|${dayKey(hg.date)}|${String(hg.motion || "").replace(/\s+/g, " ").trim().toLowerCase()}`;
}

/** The stored spans read: { spans }, empty where the text is not one. */
export function parseStore(text) {
  let data = null;
  try { data = JSON.parse(String(text || "")); } catch { data = null; }
  const src = data && typeof data === "object" && data.spans && typeof data.spans === "object" ? data.spans : {};
  const spans = {};
  for (const k of Object.keys(src)) {
    const s = src[k];
    if (!s || typeof s !== "object") continue;
    const runs = {};
    for (const id of Object.keys(s.runs && typeof s.runs === "object" ? s.runs : {})) {
      const t = Number(s.runs[id]);
      if (Number.isFinite(t) && t > 0) runs[id] = t;
    }
    spans[k] = { folder: String(s.folder || ""), runs, done: Number(s.done) || 0, open: Number(s.open) || 0, seenDone: !!s.seenDone };
  }
  return { spans };
}
export function serializeStore(store) {
  return JSON.stringify({ v: 1, spans: store.spans });
}

const spanOf = (store, key) => store.spans[key] || (store.spans[key] = { folder: "", runs: {}, done: 0, open: 0, seenDone: false });

/** Done pressed in PDF+ at `now` (pressed again, Not done: `done` false). Changes `store`. */
export function markDone(store, key, now, done = true) {
  if (!key) return store;
  const s = spanOf(store, key);
  if (done) { s.done = now; s.seenDone = true; } else { s.done = 0; s.seenDone = false; s.open = now; }
  return store;
}

/**
 * A look at the listed hearings: `list` [{ key, folder, done (bool), doneAt
 * (a known done time, a no-date case's), runs: [{ id, start }] }]. Notes the
 * runs seen and when each hearing turned done. Changes `store`; returns
 * whether it changed.
 */
export function observe(store, list, now) {
  const before = serializeStore(store);
  for (const h of list || []) {
    if (!h || !h.key) continue;
    const runs = (h.runs || []).filter((r) => r && r.id && Number(r.start) > 0);
    const known = store.spans[h.key];
    if (!known && !runs.length && !h.done) continue; // nothing to remember yet
    const s = spanOf(store, h.key);
    if (h.folder) s.folder = h.folder;
    for (const r of runs) if (!s.runs[r.id]) s.runs[r.id] = Number(r.start);
    const ids = Object.keys(s.runs);
    if (ids.length > RUNS_MAX) {
      // The earliest are what the time is counted from.
      ids.sort((a, b) => s.runs[a] - s.runs[b]).slice(RUNS_MAX).forEach((id) => delete s.runs[id]);
    }
    if (h.done) {
      if (Number(h.doneAt) > 0) s.done = Number(h.doneAt);
      else if (!s.done && !s.seenDone && s.open) s.done = now; // turned done (in Excel) since the last look
      s.seenDone = true;
    } else {
      s.done = 0;
      s.seenDone = false;
      s.open = now;
    }
  }
  for (const k of Object.keys(store.spans)) {
    const s = store.spans[k];
    const last = Math.max(s.done, s.open, ...Object.values(s.runs));
    if (now - last > KEEP_DAYS * DAY) delete store.spans[k];
  }
  return serializeStore(store) !== before;
}

/**
 * Each span's own runs (see WHICH RUN IS A MOTION'S): { <key>: first start }
 * for every span left with one. `now` stands for an open span's end.
 */
export function firstRuns(store) {
  const end = (s) => s.done || Infinity;
  const holders = new Map(); // run id -> [keys]
  for (const k of Object.keys(store.spans)) {
    for (const id of Object.keys(store.spans[k].runs)) {
      if (!holders.has(id)) holders.set(id, []);
      holders.get(id).push(k);
    }
  }
  const first = {};
  for (const [id, keys] of holders) {
    const start = store.spans[keys[0]].runs[id];
    const after = keys.filter((k) => end(store.spans[k]) >= start);
    if (!after.length) continue;
    const soonest = Math.min(...after.map((k) => end(store.spans[k])));
    for (const k of after) {
      if (end(store.spans[k]) !== soonest) continue;
      if (!(first[k] <= start)) first[k] = start;
    }
  }
  return first;
}

/**
 * The time given to each motion (see THE SHARE). `spans` [{ key, start, end }];
 * `otherByDay` { "2026-12-22": seconds logged that day in folders with no
 * such motion }. Returns { <key>: { ms, days: [[day, ms]…] oldest first,
 * shared (the most motions open at once beside it) } }.
 */
export function allocate(spans, otherByDay = {}, dayMax = DAY_MAX_MS) {
  const list = (spans || []).filter((s) => s && s.key && s.end > s.start);
  const out = {};
  for (const s of list) out[s.key] = { ms: 0, days: [], shared: 0 };
  if (!list.length) return out;
  // Every moment the set of open motions changes, midnights included.
  const cuts = new Set();
  for (const s of list) { cuts.add(s.start); cuts.add(s.end); }
  const lo = Math.min(...list.map((s) => s.start)), hi = Math.max(...list.map((s) => s.end));
  for (let m = nextMidnight(lo); m < hi; m = nextMidnight(m)) cuts.add(m);
  const times = [...cuts].sort((a, b) => a - b);
  const raw = new Map(); // day -> Map(key -> ms)
  for (let i = 0; i + 1 < times.length; i++) {
    const a = times[i], b = times[i + 1];
    const on = list.filter((s) => s.start <= a && s.end >= b);
    if (!on.length) continue;
    const day = dayKey(a);
    if (!raw.has(day)) raw.set(day, new Map());
    const m = raw.get(day);
    for (const s of on) {
      m.set(s.key, (m.get(s.key) || 0) + (b - a) / on.length);
      out[s.key].shared = Math.max(out[s.key].shared, on.length - 1);
    }
  }
  for (const day of [...raw.keys()].sort()) {
    const m = raw.get(day);
    const total = [...m.values()].reduce((x, y) => x + y, 0);
    const room = Math.max(0, dayMax - (Number(otherByDay[day]) || 0) * 1000);
    const scale = total > room ? room / total : 1;
    for (const [k, ms] of m) {
      const v = ms * scale;
      out[k].ms += v;
      if (v > 0) out[k].days.push([day, v]);
    }
  }
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8, 10))}`;
function clock(ms) {
  const d = new Date(ms);
  const h = d.getHours() % 12 || 12;
  return `${dayText(dayKey(ms))}, ${h}:${pad(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`;
}
/** "45 min", "2 h 5 min", "3 h"; "" under a minute. */
export function durationText(ms) {
  const m = Math.round(Number(ms) / 60000);
  if (!(m >= 1)) return "";
  const h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${m} min`;
}

/**
 * What a done hearing's row says: { text, title, minutes }, or null where it
 * has no first run and done time (the logged figure stands). `got` is its
 * entry from `allocate`; `logged` the case folder's tookText, if any.
 */
export function tookText(got, start, end, logged = null) {
  if (!got || !(end > start)) return null;
  const d = durationText(got.ms) || "0 min";
  const by = got.days.filter((x) => durationText(x[1]));
  const days = by.length > 1 ? ` (${by.map((x) => `${dayText(x[0])}: ${durationText(x[1])}`).join("; ")})` : "";
  const cut = got.ms < end - start - 60000;
  return {
    text: `Took ${d}`,
    minutes: Math.round(got.ms / 60000),
    title: `${d} from the first Claude run (${clock(start)}) to Done (${clock(end)})${days}.`
      + (cut ? `\nCounted at most ${DAY_MAX_MS / 3600000} hours a day across every motion${got.shared ? `, and shared with the ${got.shared === 1 ? "other motion" : got.shared + " other motions"} worked at the same time` : ""}.` : "")
      + (logged ? `\nWith the case open in PDF+: ${logged.text.replace(/^Took /, "")}.` : ""),
  };
}
