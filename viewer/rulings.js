// The ruling on each hearing, kept by case (pwa/app-web.js, "Home: ruling
// history"). The owner (2026-12-13), of "Ruling history per case. Keep your
// past dispositions in a case and show them when it comes back": do it.
//
// WHAT IS KEPT. What the owner says the disposition was, in a few words
// ("Granted in part", "Sustained with leave to amend"), for one hearing of
// one case: the hearing's day, its motion as the sheet words it, and the
// words. Typed, or picked from QUICK and changed; never read off a paper or
// worked out. A hearing has one ruling; saving another replaces it, and
// saving nothing takes it away.
//
// WHICH CASE. By case number, where the hearing has one, so every hearing of
// the case, however the sheet words its name that day, finds the same list;
// else by the words of its name (caseKey).
//
// WHERE IT IS KEPT. localStorage (RULINGS_KEY), which every PDF+ window
// shares: { v: 1, cases: { <case key>: { name, list: [{ day: "2026-12-13",
// motion, ruling, at }] } } }. It outlives the hearing's row in the sheet,
// which is the point: the sheet lists what is coming, this what was decided.
// A ruling is dropped KEEP_DAYS after it was written. It never leaves the
// computer and is in no case folder.
//
// Pure; tested in node by test-rulings.mjs.

export const RULINGS_KEY = "pdfplusRulings";
export const KEEP_DAYS = 3650;
export const RULING_MAX = 300;

/** The dispositions offered on a press; each only fills the box, to be changed there. */
export const QUICK = [
  "Granted", "Denied", "Granted in part", "Sustained with leave to amend", "Sustained without leave to amend",
  "Overruled", "Moot", "Continued", "Taken under submission", "Off calendar",
];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, "0");
const tidy = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const fold = (s) => tidy(s).toLowerCase();

/** The local day of `ms`, as "2026-12-13"; "" for no date. */
export function dayKey(ms) {
  const d = new Date(ms);
  if (ms == null || ms === "" || Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The key a hearing's case is filed under: its number, else "name:" and the words of its name. "" for neither. */
export function caseKey(hg) {
  if (!hg) return "";
  const num = tidy(hg.caseNumber).toUpperCase();
  if (num) return num;
  const words = fold(hg.caseName).replace(/[^a-z0-9]+/g, " ").trim();
  return words ? "name:" + words : "";
}

/** The stored log read: { cases }, empty where the text is not one. */
export function parseLog(text) {
  let data = null;
  try { data = JSON.parse(String(text || "")); } catch { data = null; }
  const cases = {};
  const src = data && typeof data === "object" && data.cases && typeof data.cases === "object" ? data.cases : {};
  for (const key of Object.keys(src)) {
    const c = src[key];
    if (!c || typeof c !== "object" || !Array.isArray(c.list)) continue;
    const list = [];
    for (const e of c.list) {
      if (!e || typeof e !== "object") continue;
      const ruling = tidy(e.ruling).slice(0, RULING_MAX);
      const day = DAY_RE.test(e.day || "") ? e.day : "";
      if (!ruling) continue;
      list.push({ day, motion: tidy(e.motion), ruling, at: Number(e.at) || 0 });
    }
    if (list.length) cases[key] = { name: tidy(c.name), list };
  }
  return { cases };
}
/** The log as it is stored. */
export function serializeLog(log) {
  return JSON.stringify({ v: 1, cases: log.cases });
}

const sameEntry = (e, day, motion) => e.day === day && fold(e.motion) === fold(motion);

/** The ruling kept for this hearing (its case, day and motion): the entry, or null. */
export function rulingOf(log, hg) {
  const c = log && log.cases ? log.cases[caseKey(hg)] : null;
  if (!c) return null;
  const day = dayKey(hg.date);
  return c.list.find((e) => sameEntry(e, day, hg.motion)) || null;
}

/**
 * This hearing's ruling set to `ruling`; nothing (or only spaces) takes it
 * away. Changes `log`, and returns it.
 */
export function setRuling(log, hg, ruling, now) {
  const key = caseKey(hg);
  if (!key) return log;
  const words = tidy(ruling).slice(0, RULING_MAX);
  const day = dayKey(hg.date);
  const c = log.cases[key] || { name: "", list: [] };
  c.list = c.list.filter((e) => !sameEntry(e, day, hg.motion));
  if (words) {
    c.list.push({ day, motion: tidy(hg.motion), ruling: words, at: now });
    c.name = tidy(hg.caseName) || c.name;
  }
  if (c.list.length) log.cases[key] = c; else delete log.cases[key];
  return log;
}

/** The rulings written more than KEEP_DAYS ago dropped. Changes `log`, and returns it. */
export function prune(log, now) {
  for (const key of Object.keys(log.cases)) {
    const c = log.cases[key];
    c.list = c.list.filter((e) => now - (e.at || 0) <= KEEP_DAYS * 86400000);
    if (!c.list.length) delete log.cases[key];
  }
  return log;
}

/**
 * The case's other rulings: every one kept for the hearing's case but the
 * hearing's own, the latest hearing first (one with no day last).
 */
export function othersFor(log, hg) {
  const c = log && log.cases ? log.cases[caseKey(hg)] : null;
  if (!c) return [];
  const own = rulingOf(log, hg);
  return c.list.filter((e) => e !== own).sort((a, b) => (b.day || "").localeCompare(a.day || "") || (b.at || 0) - (a.at || 0));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Nov 3, 2026" for "2026-11-03"; "No date" for "". */
export function dayText(k) {
  return DAY_RE.test(k || "") ? `${MONTHS[Number(k.slice(5, 7)) - 1]} ${Number(k.slice(8, 10))}, ${k.slice(0, 4)}` : "No date";
}
/** One ruling as a line: "Nov 3, 2026 · Demurrer: Sustained with leave to amend". */
export function lineText(e) {
  return `${dayText(e.day)} · ${e.motion ? e.motion + ": " : ""}${e.ruling}`;
}

/**
 * What a hearing's row says of its case's other rulings: { text, title,
 * count }, or null where there are none.
 */
export function historyChip(log, hg) {
  const list = othersFor(log, hg);
  if (!list.length) return null;
  return {
    count: list.length,
    text: list.length === 1 ? "1 ruling" : `${list.length} rulings`,
    title: `Rulings you recorded on other hearings in ${tidy(hg.caseNumber) || tidy(hg.caseName) || "this case"}:\n` + list.map((e) => "• " + lineText(e)).join("\n") + "\n(click to see them under the row)",
  };
}
