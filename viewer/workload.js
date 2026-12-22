// The weeks ahead, weighed (pwa/app-web.js, "Home: weeks ahead"). The owner
// (2026-12-13) asked for a weekly workload view: the upcoming weeks'
// hearings weighted by the time logged per motion type, to spot heavy days
// early.
//
// WHAT IT LEARNS FROM. A hearing marked done whose case folder has time in
// the per-case log (viewer/case-time.js) is a SAMPLE: its motion type and the
// minutes the folder took. Home sees a done hearing's folder only while the
// hearing is listed, so each sample is kept here (LOAD_KEY, localStorage):
//   { v: 1, samples: { "<folder name>|<hearing day>": { tags: ["MSJ"],
//     minutes, without (minutes not in text mode), day } } }
// A sample is written again while its folder's time still grows, and dropped
// KEEP_DAYS after its hearing. Like the time log, it never leaves the
// computer and is in no case folder.
//
// WHAT A MOTION WEIGHS. A motion's type is its short tag (hearing-sheet.js
// motionTag: "MSJ", "Demurrer", "Compel …"), a row naming several motions
// ("Demurrer; Motion to Strike") one tag each, its minutes shared evenly.
// A type weighs the MEDIAN of its samples (one long matter does not move
// it); a type with no sample yet weighs the median of every sample, and the
// day says its figure is partly a guess. With no sample at all the view
// counts hearings and says no time.
//
// WHAT IS HEAVY. A day whose hearings still to work weigh more than a usual
// day's logged work: the median of the log's days of SOLID_DAY_MIN minutes or
// more, once there are USUAL_DAYS_MIN of them. Before that, a day weighing
// HEAVY_TIMES the median hearing day ahead. With no time at all, a day with
// HEAVY_TIMES the median count and at least two hearings more.
//
// Rules over the sheet and the log, no model. Pure; tested in node by
// test-workload.mjs.

import { motionTag } from "./hearing-sheet.js";
import { dayKey, durationText } from "./case-time.js";

export const LOAD_KEY = "pdfplusWorkload";
export const LOAD_SHUT_KEY = "pdfplusWorkloadShut";
export const KEEP_DAYS = 400;
export const SAMPLE_MIN = 5; // minutes: a folder barely opened says nothing of its motion
export const WEEKS = 4;
export const SOLID_DAY_MIN = 30;
export const USUAL_DAYS_MIN = 5;
export const HEAVY_TIMES = 1.5;

const DAY = 86400000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The tags of a Motion Type cell, one per motion it names ("; " between them). */
export function tagsOf(motion) {
  const out = [];
  for (const part of String(motion || "").split(/\s*;\s*/)) {
    if (!part.trim()) continue;
    const t = motionTag(part);
    if (!out.includes(t)) out.push(t);
  }
  return out.length ? out : ["Motion"];
}

/** The stored samples read: { samples }, empty where the text is not one. */
export function parseStore(text) {
  let data = null;
  try { data = JSON.parse(String(text || "")); } catch { data = null; }
  const samples = {};
  const src = data && typeof data === "object" && data.samples && typeof data.samples === "object" ? data.samples : {};
  for (const k of Object.keys(src)) {
    const s = src[k];
    if (!s || typeof s !== "object") continue;
    const minutes = Number(s.minutes);
    const tags = Array.isArray(s.tags) ? s.tags.filter((t) => typeof t === "string" && t) : [];
    if (!(Number.isFinite(minutes) && minutes >= SAMPLE_MIN) || !tags.length || !DAY_RE.test(String(s.day || ""))) continue;
    const without = Number(s.without);
    samples[k] = { tags, minutes, without: Number.isFinite(without) && without >= 0 ? Math.min(without, minutes) : minutes, day: s.day };
  }
  return { samples };
}
export function serializeStore(store) {
  return JSON.stringify({ v: 1, samples: store.samples });
}

const dayMs = (k) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10))).getTime();

/**
 * The done hearings Home can see, taken into the store. `done`: [{ name (the
 * case folder), date (the hearing's, ms), motion, seconds, text (seconds of
 * those in text mode) }]. Hearings sharing one folder share its time evenly.
 * Samples past KEEP_DAYS are dropped. Changes `store`; returns whether it
 * changed.
 */
export function learn(store, done, now) {
  const before = serializeStore(store);
  const byName = new Map();
  for (const d of done || []) {
    if (!d || !d.name || !d.date) continue;
    if (!byName.has(d.name)) byName.set(d.name, []);
    byName.get(d.name).push(d);
  }
  for (const [name, list] of byName) {
    // A motion timed from its first Claude run (motion-time.js, `whole`) has
    // its own figure; the others share their folder's logged time.
    const sharing = list.filter((d) => !d.whole).length || 1;
    for (const d of list) {
      const n = d.whole ? 1 : sharing;
      const minutes = Math.round(Number(d.seconds) / 60 / n);
      const key = `${name}|${dayKey(d.date)}`;
      if (!(minutes >= SAMPLE_MIN)) { delete store.samples[key]; continue; }
      const without = Math.max(0, minutes - Math.round(Number(d.text || 0) / 60 / n));
      store.samples[key] = { tags: tagsOf(d.motion), minutes, without, day: dayKey(d.date) };
    }
  }
  for (const k of Object.keys(store.samples)) {
    if (now - dayMs(store.samples[k].day) > KEEP_DAYS * DAY) delete store.samples[k];
  }
  return serializeStore(store) !== before;
}

function median(list) {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * What each motion type weighs: { types: { <tag>: { n, minutes } }, all: { n,
 * minutes } }: the median minutes of the tag's samples, and of every
 * motion's. `all.n` 0 where nothing is logged yet.
 */
export function rates(store) {
  const by = new Map(), every = [];
  for (const s of Object.values(store && store.samples ? store.samples : {})) {
    const each = s.minutes / s.tags.length;
    for (const t of s.tags) {
      if (!by.has(t)) by.set(t, []);
      by.get(t).push(each);
      every.push(each);
    }
  }
  const types = {};
  for (const [t, list] of by) types[t] = { n: list.length, minutes: Math.round(median(list)) };
  return { types, all: { n: every.length, minutes: Math.round(median(every)) } };
}

/**
 * What a Motion Type cell weighs: { minutes (null with nothing logged), known
 * (every motion in it has a sample of its own type), parts: [{ tag, minutes,
 * n }] }.
 */
export function estimate(motion, r) {
  const parts = tagsOf(motion).map((tag) => {
    const t = r.types[tag];
    return t ? { tag, minutes: t.minutes, n: t.n } : { tag, minutes: r.all.n ? r.all.minutes : null, n: 0 };
  });
  if (!r.all.n) return { minutes: null, known: false, parts };
  return { minutes: parts.reduce((a, p) => a + p.minutes, 0), known: parts.every((p) => p.n > 0), parts };
}

/**
 * A usual day's logged work, in minutes, off the time log (case-time.js
 * parseLog): the median of the days with SOLID_DAY_MIN or more across every
 * case. { minutes, days }; minutes 0 until USUAL_DAYS_MIN such days.
 */
export function usualDay(log) {
  const by = new Map();
  for (const c of Object.values(log && log.cases ? log.cases : {})) {
    for (const k of Object.keys(c.days || {})) by.set(k, (by.get(k) || 0) + c.days[k]);
  }
  const solid = [...by.values()].map((s) => s / 60).filter((m) => m >= SOLID_DAY_MIN);
  return { minutes: solid.length >= USUAL_DAYS_MIN ? Math.round(median(solid)) : 0, days: solid.length };
}

/** The Monday of `ms`'s week, at midnight. */
export function mondayOf(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
const shortDay = (ms) => { const d = new Date(ms); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };

/** "about 2 h 5 min" as the view writes it: "2 h 5 min", "45 min", "" for none. */
export function loadText(minutes) {
  return minutes > 0 ? durationText(Math.max(1, Math.round(minutes)) * 60) : "";
}

/**
 * The weeks ahead: `count` weeks from this one (from the coming one, on a
 * weekend), Monday to Friday.
 * `hearings`: the sheet's ({ date, motion, mark }); off-calendar ones are
 * left out, done ones counted but weighing nothing. Returns
 *   { weeks: [{ start, label, days: [{ at, key, weekday, label, past, today,
 *     count, left, minutes (of those left; null with nothing logged), guess
 *     (some of it the all-motions median), heavy, why, tags: [[tag, n]…] }],
 *     count, left, minutes }], timed, usual, top (the heaviest day's
 *     minutes, or count where untimed) }.
 */
export function weeksAhead(hearings, now, r, usual = { minutes: 0, days: 0 }, count = WEEKS) {
  const today0 = new Date(now).setHours(0, 0, 0, 0);
  // On a weekend the week just worked is over: the weeks start at the coming Monday.
  const weekend = [0, 6].includes(new Date(now).getDay());
  const first = addDays(mondayOf(now), weekend ? 7 : 0);
  const timed = r.all.n > 0;
  const byDay = new Map();
  for (const h of hearings || []) {
    if (!h || !h.date || h.mark === "off") continue;
    const k = dayKey(h.date);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(h);
  }
  const weeks = [];
  for (let w = 0; w < count; w++) {
    const start = addDays(first, 7 * w);
    const days = [];
    for (let i = 0; i < 5; i++) {
      const at = addDays(start, i);
      const key = dayKey(at);
      const past = at < today0;
      // A day already gone is shown for the week's shape, and weighs nothing.
      const list = byDay.get(key) || [];
      const open = past ? [] : list.filter((h) => !h.mark);
      const tags = new Map();
      let minutes = 0, guess = false;
      for (const h of open) {
        const e = estimate(h.motion, r);
        if (e.minutes != null) minutes += e.minutes;
        if (!e.known) guess = true;
        for (const p of e.parts) tags.set(p.tag, (tags.get(p.tag) || 0) + 1);
      }
      days.push({
        at, key, weekday: WEEKDAYS[new Date(at).getDay()], label: shortDay(at), past, today: at === today0,
        count: list.length, left: open.length, minutes: timed ? minutes : null, guess: timed && guess && open.length > 0,
        heavy: false, why: "", tags: [...tags.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      });
    }
    const off = w + (weekend ? 1 : 0);
    const label = off === 0 ? "This week" : off === 1 ? "Next week" : `${shortDay(start)} – ${shortDay(addDays(start, 4))}`;
    weeks.push({
      start, label, days,
      count: days.reduce((a, d) => a + d.count, 0), left: days.reduce((a, d) => a + d.left, 0),
      minutes: timed ? days.reduce((a, d) => a + d.minutes, 0) : null,
    });
  }
  const live = weeks.flatMap((w) => w.days).filter((d) => d.left > 0);
  if (timed && usual.minutes > 0) {
    for (const d of live) {
      if (d.minutes > usual.minutes) { d.heavy = true; d.why = `more than a usual day's logged work (${loadText(usual.minutes)}, the median of ${usual.days} days)`; }
    }
  } else if (timed) {
    const mid = median(live.map((d) => d.minutes));
    for (const d of live) {
      if (live.length >= 3 && d.minutes >= HEAVY_TIMES * mid && d.minutes > mid) { d.heavy = true; d.why = `${HEAVY_TIMES} times the usual hearing day ahead (${loadText(mid)}) or more`; }
    }
  } else {
    const mid = median(live.map((d) => d.left));
    for (const d of live) {
      if (live.length >= 3 && d.left >= HEAVY_TIMES * mid && d.left >= mid + 2) { d.heavy = true; d.why = `${d.left} hearings, where the usual day ahead has ${mid}`; }
    }
  }
  const top = Math.max(0, ...live.map((d) => (timed ? d.minutes : d.left)));
  return { weeks, timed, usual, top };
}

/** What a day's cell says on hover. */
export function dayTitle(d, r) {
  if (!d.count) return `${d.weekday}, ${d.label}: nothing set.`;
  const lines = [];
  const doneN = d.count - d.left;
  lines.push(`${d.weekday}, ${d.label}: ${d.count} hearing${d.count === 1 ? "" : "s"}${d.past ? " (past)" : doneN ? `, ${doneN} done, ${d.left} to work up` : ""}.`);
  if (d.left && d.minutes != null) {
    lines.push(`About ${loadText(d.minutes) || "no time"} to work up${d.guess ? ", part of it a guess" : ""}:`);
    for (const [tag, n] of d.tags) {
      const t = r.types[tag];
      lines.push(t
        ? `  ${n} × ${tag}: ${loadText(t.minutes)} each (the median of ${t.n} done)`
        : `  ${n} × ${tag}: ${loadText(r.all.minutes)} each (none done yet; the median of every motion)`);
    }
  } else if (d.left) {
    lines.push(d.tags.map(([tag, n]) => `${n} × ${tag}`).join(", "));
  }
  if (d.heavy) lines.push(`Heavy: ${d.why}.`);
  return lines.join("\n");
}

/** The line under the weeks: what the figures rest on. { text, title }. */
export function basisText(r, usual) {
  if (!r.all.n) {
    return {
      text: "Counts only so far. Times appear once a hearing marked done has time logged for its case folder.",
      title: "Each case folder's time is logged while it is open and worked (case timing, in the settings menu). A hearing marked done with five minutes or more logged teaches its motion type's time.",
    };
  }
  const types = Object.entries(r.types).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
  const shown = types.slice(0, 4).map(([t, v]) => `${t} ${loadText(v.minutes)}`).join(" · ");
  return {
    text: `Median time per motion, from ${r.all.n} done: ${shown}${types.length > 4 ? ` · ${types.length - 4} more` : ""}`,
    title: types.map(([t, v]) => `${t}: ${loadText(v.minutes)} (the median of ${v.n})`).join("\n")
      + `\nA motion type not done yet counts as ${loadText(r.all.minutes)}, the median of every motion.`
      + (usual.minutes ? `\nA day is heavy when it weighs more than a usual day's logged work, ${loadText(usual.minutes)} (the median of ${usual.days} days with ${SOLID_DAY_MIN} minutes or more).` : `\nA day is heavy when it weighs ${HEAVY_TIMES} times the usual hearing day ahead; once ${USUAL_DAYS_MIN} days of work are logged, when it weighs more than a usual day's.`)
      + "\nTime is what PDF+ logged with the case folder open, text mode included. Done and off-calendar hearings weigh nothing.",
  };
}
