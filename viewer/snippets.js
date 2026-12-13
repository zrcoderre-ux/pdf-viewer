// Text blocks: the owner's standard paragraphs (a legal standard, a block of
// boilerplate), kept once and put into a draft with their blanks filled in.
// The owner (2026-12-13), of "your LS/BP blocks with fill-in fields (party
// names, motion type) that insert with one key": "yes"; and where the blocks
// go: "Both Word and the Claude chat". So the blocks live in PDF+ and the
// picker (viewer/snippets.html) hands the filled block to whichever program
// was in front. Nothing here writes a word of its own: a block is the
// owner's text, and a blank is filled with what the owner typed or what the
// hearings sheet says. No model, no network.
//
// A block is { id, name, abbr, group, text }. In its text:
//   {{Moving party}}            a blank, asked for by that name
//   {{Pleading|Complaint}}      a blank with a value offered
//   *Doe v. Roe*                italics (in Word; plain where there are none)
//   **NATURE OF PROCEEDINGS**   bold, and __Protected Activity__ underlined
//                               (a skeleton's headings; Word only, the same)
// A blank named in FROM_HEARING is filled from the hearing chosen in the
// picker; {{Today}} is today's date. The same name in two places is one
// blank, whatever its capitals.
//
// Pure; tested in node by test-snippets.mjs.

export const LIBRARY_KEY = "pdfplusSnippets";
export const VALUES_KEY = "pdfplusSnippetValues";
export const HEARINGS_KEY = "pdfplusSnippetHearings";
export const LIBRARY_FILE = "PDF+ Text Blocks.json";
export const LIBRARY_VERSION = 1;
export const NAME_MAX = 120;
export const TEXT_MAX = 60000;
export const BLOCKS_MAX = 2000;
// How many hearings' typed blanks are remembered (the newest kept).
export const VALUES_MAX = 60;

const FIELD_RE = /\{\{\s*([^{}|]+?)\s*(?:\|([^{}]*))?\}\}/g;
const fieldKey = (name) => String(name || "").replace(/\s+/g, " ").trim().toLowerCase();
const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

/** The blanks of a block's text, in the order they first stand: [{ name, key, def }]. */
export function fieldsOf(text) {
  const out = [];
  const seen = new Map();
  for (const m of String(text || "").matchAll(FIELD_RE)) {
    const name = clean(m[1]);
    const key = fieldKey(name);
    if (!key) continue;
    const def = m[2] == null ? "" : m[2].trim();
    const had = seen.get(key);
    if (had) { if (!had.def && def) had.def = def; continue; }
    const f = { name, key, def };
    seen.set(key, f);
    out.push(f);
  }
  return out;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A day as a ruling writes it: "December 14, 2026" ("" for no day). */
export function longDate(ms) {
  const d = new Date(Number(ms));
  if (!Number(ms) || Number.isNaN(d.getTime())) return "";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

// The blanks a hearing fills, by the names a block may call them.
export const FROM_HEARING = {
  "case name": "caseName", "case": "caseName",
  "case number": "caseNumber", "case no.": "caseNumber", "case no": "caseNumber",
  "motion": "motion", "motion type": "motion",
  "hearing date": "date", "hearing": "date",
};

/**
 * A hearing as the picker lists it, from Home's ({ caseName, caseNumber,
 * motion, date }): the case name without its number, and the day in words.
 */
export function hearingEntry(h) {
  if (!h) return null;
  const caseNumber = clean(h.caseNumber);
  let caseName = clean(h.caseName);
  if (caseNumber) {
    const at = caseName.toUpperCase().indexOf(caseNumber.toUpperCase());
    if (at >= 0) caseName = clean((caseName.slice(0, at) + " " + caseName.slice(at + caseNumber.length)).replace(/^[\s,;:()\-–—]+|[\s,;:(\-–—]+$/g, "").replace(/\(\s*\)/g, ""));
  }
  const date = Number(h.date) || 0;
  if (!caseName && !caseNumber) return null;
  return { key: `${(caseNumber || caseName).toUpperCase()}|${date}|${clean(h.motion).toLowerCase()}`, caseName, caseNumber, motion: clean(h.motion), date };
}

/** What to list a hearing as: "Dec 14 · 25STCV12345 · Acme v. Globex · Demurrer". */
export function hearingLabel(e) {
  if (!e) return "";
  const d = e.date ? new Date(e.date) : null;
  const day = d ? `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}` : "";
  return [day, e.caseNumber, e.caseName, e.motion].filter(Boolean).join(" · ");
}

/** The list Home keeps for the picker: every hearing it can name, once, soonest first. */
export function hearingEntries(hearings) {
  const out = new Map();
  for (const h of hearings || []) {
    const e = hearingEntry(h);
    if (e && !out.has(e.key)) out.set(e.key, e);
  }
  return [...out.values()].sort((a, b) => (a.date || Infinity) - (b.date || Infinity)).slice(0, 400);
}

/** A blank's value from the hearing or the day, "" where neither says. */
export function autoValue(name, hearing, now = Date.now()) {
  const key = fieldKey(name);
  if (key === "today" || key === "date" || key === "today's date") return longDate(now);
  const from = FROM_HEARING[key];
  if (!from || !hearing) return "";
  return from === "date" ? longDate(hearing.date) : clean(hearing[from]);
}

/**
 * What each blank starts as: today for {{Today}}, else what was typed for
 * this hearing before (the sheet may say "Dem" where the ruling says
 * "Demurrer"), else what the hearing says, else what the case's caption says
 * (`given`, the party roster's blanks), else the value the block offers. `from` says which
 * ("typed", "hearing", "caption", "block", ""), so the picker can show what it filled.
 */
export function startValues(text, { hearing = null, typed = {}, given = null, now = Date.now() } = {}) {
  return fieldsOf(text).map((f) => {
    const t = typed && typeof typed[f.key] === "string" ? typed[f.key] : "";
    const auto = autoValue(f.name, hearing, now);
    const day = !FROM_HEARING[f.key] && !!auto;
    if (day) return { ...f, value: auto, from: "day" };
    if (t) return { ...f, value: t, from: "typed" };
    if (auto) return { ...f, value: auto, from: "hearing" };
    // The case's parties, off a caption (roster.js rosterValues): a blank named for a role.
    const g = given && typeof given[f.key] === "string" ? given[f.key] : "";
    if (g) return { ...f, value: g, from: "caption" };
    if (f.def) return { ...f, value: f.def, from: "block" };
    return { ...f, value: "", from: "" };
  });
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// *italics*: a star hard against a word on each side, within one line, so
// "* * *" and a footnote's lone star are left alone.
const ITALIC_RE = /\*(?=\S)([^*\n]*?\S)\*/g;
// **bold** and __underlined__, for a skeleton's headings: the marks hard
// against the words, on one line, and never part of a longer run of stars or
// underscores (a signature line "________" stays as typed). Bold is read
// before italics, which would otherwise take its inner pair of stars.
const BOLD_RE = /(?<!\*)\*\*(?=[^\s*])([^*\n]*[^\s*])\*\*(?!\*)/g;
const UNDER_RE = /(?<!_)__(?=[^\s_])([^_\n]*[^\s_])__(?!_)/g;

/**
 * A block with its blanks filled: { text, html, missing }. A blank left
 * empty stands as [Its name], so it is seen in the draft and never silently
 * dropped; `missing` names those. A value ending in a period loses it where
 * the block's own period follows. `mark` ([before, after]) is put round each
 * filled value, for the picker's preview to show them. `text` is plain (no stars); `html` carries
 * the italics, bold, underlining and the paragraphs, for Word.
 */
export function fill(text, values = {}, { mark = null } = {}) {
  const missing = [];
  const vals = {};
  for (const [k, v] of Object.entries(values || {})) vals[fieldKey(k)] = String(v == null ? "" : v);
  const marked = String(text || "").replace(/\r\n?/g, "\n").replace(FIELD_RE, (m, name, _def, at, whole) => {
    const n = clean(name);
    const v = (vals[fieldKey(n)] || "").trim() || "";
    // "Acme Corp." before the sentence's own period: one period, not two.
    if (v) {
      const out = v.endsWith(".") && !v.endsWith("..") && /^\*?\./.test(whole.slice(at + m.length, at + m.length + 2)) ? v.slice(0, -1) : v;
      return mark ? mark[0] + out + mark[1] : out;
    }
    if (!missing.includes(n)) missing.push(n);
    return `[${n}]`;
  }).replace(/[ \t]+\n/g, "\n").replace(/^\n+|\s+$/g, "");
  const plain = marked.replace(BOLD_RE, "$1").replace(ITALIC_RE, "$1").replace(UNDER_RE, "$1");
  const html = marked.split(/\n{2,}/).map((p) => "<p>" + esc(p).replace(BOLD_RE, "<b>$1</b>").replace(ITALIC_RE, "<i>$1</i>").replace(UNDER_RE, "<u>$1</u>").replace(/\n/g, "<br>") + "</p>").join("");
  return { text: plain, html, missing };
}

let idSeq = 0;
/** An id no block of `taken` has. */
export function newId(taken = new Set()) {
  for (;;) {
    const id = "b" + Date.now().toString(36) + (idSeq++).toString(36);
    if (!taken.has(id)) return id;
  }
}

/** A block as it is kept, or null where it has no name or no text. */
export function normalizeBlock(b, taken = new Set()) {
  if (!b || typeof b !== "object") return null;
  const name = clean(b.name).slice(0, NAME_MAX);
  const text = typeof b.text === "string" ? b.text.replace(/\r\n?/g, "\n").slice(0, TEXT_MAX) : "";
  if (!name || !text.trim()) return null;
  let id = typeof b.id === "string" && /^[\w-]{1,40}$/.test(b.id) && !taken.has(b.id) ? b.id : newId(taken);
  taken.add(id);
  return { id, name, abbr: clean(b.abbr).toLowerCase().replace(/\s+/g, "").slice(0, 24), group: clean(b.group).slice(0, 60), text };
}

/**
 * The library from what was stored or imported: { version, blocks }, bad
 * entries left out; and `removed`, where it has any: the ids of the built-in
 * skeletons the owner deleted, so withSkeletons does not bring one back.
 */
export function normalizeLibrary(data) {
  let d = data;
  if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
  const list = Array.isArray(d) ? d : d && Array.isArray(d.blocks) ? d.blocks : [];
  const taken = new Set();
  const blocks = [];
  for (const b of list.slice(0, BLOCKS_MAX)) {
    const n = normalizeBlock(b, taken);
    if (n) blocks.push(n);
  }
  const removed = d && !Array.isArray(d) && Array.isArray(d.removed) ? [...new Set(d.removed.filter((x) => typeof x === "string" && /^[\w-]{1,40}$/.test(x)))].slice(0, 200) : [];
  return removed.length ? { version: LIBRARY_VERSION, blocks, removed } : { version: LIBRARY_VERSION, blocks };
}

/** Whether `text` is a library file at all (import refuses anything else). */
export function isLibraryText(text) {
  try {
    const d = JSON.parse(String(text || ""));
    return Array.isArray(d) || !!(d && Array.isArray(d.blocks));
  } catch { return false; }
}

/** The file Export writes. */
export function exportText(lib) {
  return JSON.stringify({ file: LIBRARY_FILE, version: LIBRARY_VERSION, blocks: normalizeLibrary(lib).blocks }, null, 1);
}

/**
 * `incoming` laid over `lib`: a block with an id or a name the library has
 * replaces it, any other is added. Returns { lib, added, replaced }.
 */
export function mergeLibraries(lib, incoming) {
  const base = normalizeLibrary(lib).blocks.slice();
  const inc = normalizeLibrary(incoming).blocks;
  let added = 0, replaced = 0;
  for (const b of inc) {
    const at = base.findIndex((x) => x.id === b.id || x.name.toLowerCase() === b.name.toLowerCase());
    if (at >= 0) { base[at] = { ...b, id: base[at].id }; replaced++; } else { base.push(b); added++; }
  }
  return { lib: normalizeLibrary({ blocks: base, removed: normalizeLibrary(lib).removed }), added, replaced };
}

/**
 * The blocks a search shows, best first. Nothing typed: all of them, by
 * group then name. Typed: a block whose short name is exactly what was typed
 * first (so "lsdem" and Enter is one block), then a name starting with it,
 * a word of the name or group starting with each typed word, the name
 * holding it, and last the text holding it.
 */
export function search(blocks, query) {
  const list = (blocks || []).slice();
  const byName = (a, b) => a.group.localeCompare(b.group, undefined, { sensitivity: "base" }) || a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
  const q = clean(query).toLowerCase();
  if (!q) return list.sort(byName);
  const words = q.split(" ");
  const scored = [];
  for (const b of list) {
    const name = b.name.toLowerCase();
    const hay = (b.group + " " + b.name).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    let s = 0;
    if (b.abbr && b.abbr === q.replace(/\s+/g, "")) s = 100;
    else if (b.abbr && b.abbr.startsWith(q.replace(/\s+/g, ""))) s = 80;
    else if (name.startsWith(q)) s = 70;
    else if (words.every((w) => hay.some((h) => h.startsWith(w)))) s = 60;
    else if (name.includes(q)) s = 40;
    else if (words.every((w) => (b.group + " " + b.name).toLowerCase().includes(w))) s = 30;
    else if (b.text.toLowerCase().includes(q)) s = 10;
    if (s) scored.push({ b, s });
  }
  return scored.sort((x, y) => y.s - x.s || byName(x.b, y.b)).map((x) => x.b);
}

/**
 * The typed blanks kept for each hearing ({ [hearing key]: { at, values } }),
 * with `values` remembered for `key`: only what was TYPED (a value the
 * hearing, the caption or the day gave is not kept), the newest VALUES_MAX hearings.
 * No hearing chosen: nothing is kept, since a party's name left over from
 * another case must never be offered.
 */
export function rememberValues(store, key, fields, now = Date.now()) {
  const out = {};
  for (const [k, v] of Object.entries(store && typeof store === "object" ? store : {})) {
    if (v && typeof v === "object" && v.values && typeof v.values === "object") out[k] = { at: Number(v.at) || 0, values: { ...v.values } };
  }
  if (!key) return out;
  const mine = out[key] ? out[key].values : {};
  for (const f of fields || []) {
    if (!f || !f.key || f.from === "hearing" || f.from === "day" || f.from === "caption") continue;
    const v = String(f.value || "").trim();
    if (v) mine[f.key] = v; else delete mine[f.key];
  }
  out[key] = { at: now, values: mine };
  const keep = Object.entries(out).sort((a, b) => b[1].at - a[1].at).slice(0, VALUES_MAX);
  return Object.fromEntries(keep);
}

/** What was typed for a hearing before: { [field key]: value }. */
export function typedFor(store, key) {
  const v = key && store && store[key];
  return v && v.values && typeof v.values === "object" ? v.values : {};
}

// The blocks PDF+ starts with: stand-ins that show the blanks, the italics
// and the short names, to be replaced by the owner's own. They state no law
// and cite nothing.
export const PLACEHOLDER_BLOCKS = [
  { id: "ph-ls-demurrer", group: "Legal standard", name: "Demurrer (placeholder)", abbr: "lsdem",
    text: "[Placeholder. Replace this with your legal standard for a demurrer.]\n\n{{Moving party}} demurs to the {{Pleading|Complaint}} of {{Opposing party}}. The hearing on the {{Motion}} is set for {{Hearing date}}." },
  { id: "ph-ls-strike", group: "Legal standard", name: "Motion to strike (placeholder)", abbr: "lsmts",
    text: "[Placeholder. Replace this with your legal standard for a motion to strike.]\n\n{{Moving party}} moves to strike portions of the {{Pleading|Complaint}} of {{Opposing party}}." },
  { id: "ph-ls-msj", group: "Legal standard", name: "Summary judgment (placeholder)", abbr: "lsmsj",
    text: "[Placeholder. Replace this with your legal standard for summary judgment.]\n\n{{Moving party}} moves for summary judgment against {{Opposing party}} in *{{Case name}}* (Case No. {{Case number}})." },
  { id: "ph-bp-meet", group: "Boilerplate", name: "Meet and confer (placeholder)", abbr: "bpmc",
    text: "[Placeholder. Replace this with your meet and confer paragraph.]\n\nCounsel for {{Moving party}} declares that the parties met and conferred {{How|by telephone}} before the {{Motion}} was filed." },
  { id: "ph-bp-notice", group: "Boilerplate", name: "Notice by moving party (placeholder)", abbr: "bpnot",
    text: "[Placeholder. Replace this with your closing paragraph.]\n\n{{Moving party}} is ordered to give notice of this ruling." },
];

// ---- Tentative skeletons ----------------------------------------------------
//
// The owner (2026-12-13), of "Tentative skeleton by motion type. Insert the
// empty section headings for a demurrer, MSJ, and the others in one key.
// This is a template, not drafted text": do it. A skeleton is a block like
// any other (group SKELETON_GROUP), so it is found, filled, inserted, edited
// and exported the same way. What differs:
//
//   - They are built in and are ALWAYS in the library (withSkeletons), the
//     owner's own blocks or not, unlike the placeholders, which go once a
//     block is imported. One the owner edits is kept under its id and is his
//     from then on; one he deletes is named in the library's `removed` and
//     stays gone. restoreSkeletons puts them all back as shipped.
//   - The one for the hearing chosen is listed first (skeletonFor reads the
//     sheet's motion; skeletonFirst), so the skeleton key and Enter is the
//     whole insert.
//
// The section order is the owner's: NATURE OF PROCEEDINGS, the disposition
// line, BACKGROUND, REQUEST FOR JUDICIAL NOTICE and EVIDENTIARY OBJECTIONS,
// LEGAL STANDARD, ANALYSIS, CONCLUSION. Every "[ ]" is his to write: a
// skeleton states no law, cites nothing and decides nothing
// (test-snippets.mjs checks that).

export const SKELETON_GROUP = "Skeleton";
// What the skeleton key types into the search box.
export const SKELETON_QUERY = "skeleton";

const GAP = "[ ]";
const BACKGROUND = (paper, reply) => "BACKGROUND\n\n"
  + `Plaintiff ${GAP} (Plaintiff) filed this action against Defendant ${GAP} (Defendant), alleging ${GAP}.\n\n`
  + `The causes of action are: (1) ${GAP}; (2) ${GAP}; and (3) ${GAP}.\n\n`
  + `{{Moving role|Defendant}} filed ${paper}. {{Opposing role|Plaintiff}} filed an Opposition.${reply ? " {{Moving role|Defendant}} filed a Reply." : ""}`;
const RJN = `REQUEST FOR JUDICIAL NOTICE\n\n${GAP}`;
const OBJECTIONS = `EVIDENTIARY OBJECTIONS\n\nObjection ${GAP}. ${GAP}. ${GAP}. (Evid. Code, § ${GAP}.)`;
const STANDARD = `LEGAL STANDARD\n\n${GAP}`;
const heads = (...titles) => titles.map((t, i) => `${["I", "II", "III", "IV", "V"][i]}. __${t}__\n\n${GAP}`).join("\n\n");

/**
 * One skeleton's text. `hearingOn` is the NATURE OF PROCEEDINGS line's motion,
 * `line` the disposition line (also the CONCLUSION, word for word), `paper`
 * what the moving party filed, `analysis` what stands under ANALYSIS (or, for
 * a combined matter, the top-level sections that replace it).
 */
function skeleton({ hearingOn, line, paper, objections = false, reply = false, analysis = `ANALYSIS\n\n${GAP}` }) {
  return [`**NATURE OF PROCEEDINGS:** Hearing on ${hearingOn}.`, line, BACKGROUND(paper, reply), RJN, objections ? OBJECTIONS : "", STANDARD, analysis, `CONCLUSION\n\n${line}`].filter(Boolean).join("\n\n");
}

export const SKELETON_BLOCKS = [
  { id: "sk-dem", name: "Demurrer", abbr: "skdem",
    text: skeleton({ hearingOn: "Demurrer", line: `The Demurrer is ${GAP}.`, paper: "a Demurrer" }) },
  { id: "sk-mts", name: "Motion to Strike", abbr: "skmts",
    text: skeleton({ hearingOn: "Motion to Strike", line: `The Motion to Strike is ${GAP}.`, paper: "a Motion to Strike" }) },
  { id: "sk-dem-mts", name: "Demurrer with Motion to Strike", abbr: "skdms",
    text: skeleton({ hearingOn: "Demurrer — with Motion to Strike", line: `The Demurrer is ${GAP}, and the Motion to Strike is ${GAP}.`, paper: "a combined Demurrer and Motion to Strike",
      analysis: `DEMURRER\n\n${GAP}\n\nMOTION TO STRIKE\n\n${GAP}` }) },
  { id: "sk-msj", name: "Motion for Summary Judgment", abbr: "skmsj",
    text: skeleton({ hearingOn: "Motion for Summary Judgment", line: `The Motion for Summary Judgment is ${GAP}.`, paper: "a Motion for Summary Judgment", objections: true, reply: true,
      analysis: "ANALYSIS\n\n" + heads("[Subject]", "[Subject]") }) },
  { id: "sk-msa", name: "Motion for Summary Adjudication", abbr: "skmsa",
    text: skeleton({ hearingOn: "Motion for Summary Adjudication", line: `The Motion for Summary Adjudication is ${GAP}.`, paper: "a Motion for Summary Adjudication", objections: true, reply: true,
      analysis: "ANALYSIS\n\n" + heads("[Subject]", "[Subject]") }) },
  { id: "sk-slapp", name: "Special Motion to Strike", abbr: "skslapp",
    text: skeleton({ hearingOn: "Special Motion to Strike", line: `The Special Motion to Strike is ${GAP}.`, paper: "a Special Motion to Strike", objections: true,
      analysis: "ANALYSIS\n\n" + heads("Protected Activity", "Minimal Merit", "Attorney Fees") }) },
  { id: "sk-arb", name: "Motion to Compel Arbitration", abbr: "skarb",
    text: skeleton({ hearingOn: "Motion to Compel Arbitration", line: `The Motion to Compel Arbitration is ${GAP}.`, paper: "a Motion to Compel Arbitration", objections: true }) },
  { id: "sk-fees", name: "Motion for Attorney Fees", abbr: "skfees",
    text: skeleton({ hearingOn: "Motion for Attorney Fees", line: `The Motion for Attorney Fees is ${GAP}.`, paper: "a Motion for Attorney Fees", objections: true }) },
  { id: "sk-setaside", name: "Motion to Set Aside Default", abbr: "skset",
    text: skeleton({ hearingOn: "Motion to Set Aside Default", line: `The Motion to Set Aside Default is ${GAP}.`, paper: "a Motion to Set Aside Default", objections: true }) },
  { id: "sk-other", name: "Other motion", abbr: "skmot",
    text: skeleton({ hearingOn: "{{Motion}}", line: `The {{Motion}} is ${GAP}.`, paper: "a {{Motion}}", objections: true }) },
].map((b) => ({ ...b, group: SKELETON_GROUP }));

const SKELETON_IDS = new Set(SKELETON_BLOCKS.map((b) => b.id));
/** Whether `id` is a skeleton PDF+ ships (edited or not). */
export const isBuiltInSkeleton = (id) => SKELETON_IDS.has(id);

/**
 * The library with every built-in skeleton it lacks added, but for those the
 * owner deleted (`removed`). One already there, edited or not, is left as it
 * is: the owner's wording wins over what PDF+ ships.
 */
export function withSkeletons(lib) {
  const l = normalizeLibrary(lib);
  const gone = new Set(l.removed || []);
  const have = new Set(l.blocks.map((b) => b.id));
  const add = SKELETON_BLOCKS.filter((b) => !have.has(b.id) && !gone.has(b.id));
  return normalizeLibrary({ blocks: l.blocks.concat(add), removed: l.removed });
}

/** The library with `id` noted as deleted, where it is a built-in skeleton. */
export function skeletonRemoved(lib, id) {
  const l = normalizeLibrary(lib);
  if (!isBuiltInSkeleton(id)) return l;
  return normalizeLibrary({ blocks: l.blocks.filter((b) => b.id !== id), removed: [...(l.removed || []), id] });
}

/** The library with every built-in skeleton as shipped: edits undone, deleted ones back. */
export function restoreSkeletons(lib) {
  const l = normalizeLibrary(lib);
  return normalizeLibrary({ blocks: l.blocks.filter((b) => !isBuiltInSkeleton(b.id)).concat(SKELETON_BLOCKS) });
}

/**
 * The id of the built-in skeleton for a motion as the hearings sheet words
 * it ("Demurrer", "Dem - with Motion to Strike", "MSJ"), "sk-other" for one
 * with no skeleton of its own, and "" for no motion at all. A motion to
 * strike or tax COSTS is its own motion, never the pleading motion.
 */
export function skeletonFor(motion) {
  const m = clean(motion).toLowerCase();
  if (!m) return "";
  const slapp = /anti-?\s?slapp|special\s+motion\s+to\s+strike|425\.16/.test(m);
  const strike = !slapp && /\bstrike\b|\bmts\b/.test(m) && !/\bcosts?\b|\btax\b/.test(m);
  const dem = /\bdem(?:urrers?|\.)?(?![a-z])/.test(m);
  if (slapp) return "sk-slapp";
  if (dem) return strike ? "sk-dem-mts" : "sk-dem";
  if (strike) return "sk-mts";
  if (/summary\s+judgment|\bmsj\b/.test(m)) return "sk-msj";
  if (/summary\s+adjudication|\bmsa\b/.test(m)) return "sk-msa";
  if (/\bcompel\b/.test(m) && /arbitrat/.test(m)) return "sk-arb";
  if (/attorney'?s?'?\s+fees/.test(m)) return "sk-fees";
  if (/(?:set\s+aside|vacate)\b.*\bdefault|relief\s+from\s+default/.test(m)) return "sk-setaside";
  return "sk-other";
}

/**
 * `list` (a search's blocks) with the skeleton `id` moved ahead of the other
 * skeletons, every other block where it stood. No such block listed: as it was.
 */
export function skeletonFirst(list, id) {
  const l = (list || []).slice();
  const at = id ? l.findIndex((b) => b.id === id) : -1;
  const first = l.findIndex((b) => b.group === SKELETON_GROUP);
  if (at < 0 || first < 0 || at <= first) return l;
  const [b] = l.splice(at, 1);
  l.splice(first, 0, b);
  return l;
}
