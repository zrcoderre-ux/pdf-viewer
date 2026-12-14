// Motion guide: the steps of working up one kind of motion, kept as a list
// the owner ticks off, with questions ("Is a statute of limitations
// raised?") whose answer shows the steps that follow from it. The owner
// (2026-12-13): "I would select the motion type, and it would have a step by
// step approach for that type of motion. It would ask me if specific things
// are at issue and lead to different steps if they are. This would integrate
// with my boilerplate paragraphs, and with my subject matter guides I build
// with Claude."
//
// Nothing here writes a word of its own or decides anything: a guide is the
// owner's list, and the ones PDF+ ships (STARTER_GUIDES) are stand-ins for
// him to correct. They name what to look at and state no law (no case, no
// section; test-motion-guide.mjs checks that). No model, no network.
//
// A guide is { id, name, for, text }. `for` is the tentative skeleton of the
// same motion (snippets.js skeletonFor), which is how a hearing's motion
// picks its guide. `text` is an outline, the form the owner edits:
//
//   - Read the moving papers             a step, ticked when done
//     Anything under it is its note.
//     block: lsdem                       a text block of his (its short name,
//                                        or its name), offered on the step
//     guide: Demurrer notes | https://…  a subject matter guide: a title and,
//                                        after the bar, where it opens
//     skill: cite-worksheet              one of his Claude skills: its name
//                                        (and, after a bar, what to say to
//                                        Claude); the step copies that and
//                                        opens his Claude project
//   ? Is a motion to strike set with it?   a question, answered Yes or No
//     - Use the combined skeleton        shown once the answer is Yes
//     no:
//     - Use the demurrer's own           shown once the answer is No
//
//   + Late or missing paper              a scenario: something that comes up
//     - Decide whether to consider it    in some cases only. It is not in the
//     block: bplate                      steps; it is listed in the window's
//                                        side panel, its blocks at hand, and
//                                        its steps show once it is marked as
//                                        at issue for the hearing.
//
// The owner (2026-12-14): "it should have the essentials in the step by
// step, but shouldn't seek to be all inclusive. Instead there should be a
// side panel of other scenarios both generic, like late papers, and specific
// to that motion type. That way, I don't have to click through a bunch of
// issues that don't come up, but I also have a convenient list of issues and
// boilerplate at my fingertips." So the steps are the essentials, and what
// comes up only sometimes is a scenario. The scenarios of the guide whose
// `for` is ANY_FOR are every motion's, shown beside each guide's own.
//
// Indenting puts a line under the one above; a question under a question is
// asked only once the first is answered that way.
//
// What is ticked and answered is kept for each hearing (STATE_KEY), so two
// cases on the same kind of motion never share a tick.
//
// Pure; tested in node by test-motion-guide.mjs.

import { skeletonFor } from "./snippets.js";

export const GUIDES_KEY = "pdfplusMotionGuides";
export const STATE_KEY = "pdfplusMotionGuideState";
export const GUIDES_FILE = "PDF+ Motion Guides.txt";
export const GUIDES_VERSION = 1;
export const NAME_MAX = 120;
export const TEXT_MAX = 60000;
export const GUIDES_MAX = 300;
// How many hearings' ticks are remembered (the newest kept).
export const STATE_MAX = 300;

const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

// ---- The outline ------------------------------------------------------------

const STEP_RE = /^[-*•]\s+(.*)$/;
const ASK_RE = /^\?\s*(.*)$/;
const EXTRA_RE = /^\+\s+(.*)$/;
const BRANCH_RE = /^(yes|no)\s*:\s*$/i;
const BLOCK_RE = /^blocks?\s*:\s*(.+)$/i;
const GUIDE_RE = /^(?:guide|link|see)\s*:\s*(.+)$/i;
const SKILL_RE = /^(?:skills?|claude)\s*:\s*(.+)$/i;

// The owner (2026-12-13), of where his subject matter guides live: "In
// Claude (skills or project files)". So a step can name a skill, and the
// window opens his Claude project (CLAUDE_KEY, set once in Settings) with
// what to say there copied, for him to paste: PDF+ types nothing into Claude.
export const CLAUDE_KEY = "pdfplusMotionGuideClaude";
export const CLAUDE_DEFAULT = "https://claude.ai/new";

/** `skill: name | what to say`: { name, prompt } (prompt "" where none is given). */
export function skillRef(raw) {
  const s = clean(raw);
  const bar = s.indexOf("|");
  return { name: clean(bar >= 0 ? s.slice(0, bar) : s).slice(0, 80), prompt: bar >= 0 ? clean(s.slice(bar + 1)).slice(0, 2000) : "" };
}

/** What is copied for a skill: the step's own words for Claude, else a line naming the skill. */
export function skillPrompt(ref) {
  return ref && ref.prompt ? ref.prompt : ref && ref.name ? `Use the ${ref.name} skill.` : "";
}

/** The Claude page a skill opens: the address kept in Settings where it is a claude.ai page, else a new chat. */
export function claudeAddress(raw) {
  try {
    const u = new URL(clean(raw));
    if (u.protocol === "https:" && /^claude\.ai$/i.test(u.hostname) && u.pathname.length > 1) return u.href;
  } catch { /* the new chat */ }
  return CLAUDE_DEFAULT;
}

/** A short, stable name for a line's words (FNV-1a), so a tick survives the lines round it being edited. */
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** `guide: Title | target`: { title, target } ("" for no target; a bare address is its own title). */
export function guideRef(raw) {
  const s = clean(raw);
  const bar = s.indexOf("|");
  let title = bar >= 0 ? clean(s.slice(0, bar)) : s;
  let target = bar >= 0 ? clean(s.slice(bar + 1)) : "";
  if (!target && /^https?:\/\//i.test(title)) target = title;
  if (!title) title = target;
  return { title, target };
}

/** Whether a guide's target is an address PDF+ opens (a web page; nothing else is followed). */
export function isWebTarget(target) {
  try { const u = new URL(String(target || "")); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}

/**
 * An outline read into its items, top level first:
 *   { kind: "step", id, text, note, blocks: [ref], guides: [{ title, target }], skills: [{ name, prompt }], items: [sub-steps] }
 *   { kind: "ask",  id, text, note, blocks, guides, skills, yes: [items], no: [items] }
 *   { kind: "extra", id, text, note, blocks, guides, skills, items: [its steps] }   a scenario
 * A line that is neither a step, a question nor one of the named lines is
 * the note of the item above it (before any item, it is dropped).
 */
export function parseOutline(text) {
  const root = { kind: "root", indent: -1, items: [] };
  const stack = [root];   // the items a deeper line may go under
  const branch = new Map(); // a question -> the branch its next child joins
  const seen = new Map();
  let last = null;
  const idOf = (kind, words) => {
    const base = (kind === "ask" ? "q" : kind === "extra" ? "x" : "s") + hash(words.toLowerCase());
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
  for (const raw of String(text || "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\t/g, "  ");
    const body = line.trim();
    if (!body) continue;
    const indent = line.length - line.trimStart().length;
    const br = BRANCH_RE.exec(body);
    if (br) {
      // "no:" stands at its question's children, or (forgiven) at the question itself.
      const asks = stack.filter((x) => x.kind === "ask");
      const q = asks.filter((x) => x.indent < indent).pop() || asks.filter((x) => x.indent === indent).pop();
      if (!q) continue;
      while (stack[stack.length - 1] !== q) stack.pop();
      branch.set(q, br[1].toLowerCase());
      last = null;
      continue;
    }
    const step = STEP_RE.exec(body), ask = step ? null : ASK_RE.exec(body), extra = step || ask ? null : EXTRA_RE.exec(body);
    if (step || ask || extra) {
      const words = clean((step || ask || extra)[1]);
      if (!words) continue;
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack[stack.length - 1];
      const item = ask
        ? { kind: "ask", id: idOf("ask", words), text: words, note: "", blocks: [], guides: [], skills: [], yes: [], no: [], indent }
        : { kind: extra ? "extra" : "step", id: idOf(extra ? "extra" : "step", words), text: words, note: "", blocks: [], guides: [], skills: [], items: [], indent };
      if (parent.kind === "ask") parent[branch.get(parent) || "yes"].push(item); else parent.items.push(item);
      stack.push(item);
      last = item;
      continue;
    }
    if (!last) continue;
    const b = BLOCK_RE.exec(body), g = b ? null : GUIDE_RE.exec(body), k = b || g ? null : SKILL_RE.exec(body);
    if (b) { for (const r of b[1].split(",").map(clean).filter(Boolean)) if (!last.blocks.includes(r)) last.blocks.push(r); }
    else if (g) { const r = guideRef(g[1]); if (r.title) last.guides.push(r); }
    else if (k) { const r = skillRef(k[1]); if (r.name) last.skills.push(r); }
    else last.note = last.note ? last.note + "\n" + body : body;
  }
  const strip = (items) => items.map((it) => {
    const { indent: _i, ...rest } = it;
    if (rest.kind === "ask") { rest.yes = strip(rest.yes); rest.no = strip(rest.no); } else rest.items = strip(rest.items);
    return rest;
  });
  return strip(root.items);
}

/** Every item of an outline, whatever is answered: for counting, and for the editor's summary. */
export function allItems(items) {
  const out = [];
  const walk = (list) => { for (const it of list || []) { out.push(it); if (it.kind === "ask") { walk(it.yes); walk(it.no); } else walk(it.items); } };
  walk(items);
  return out;
}

// ---- What is ticked and answered ---------------------------------------------

/** A hearing's state on one guide as it is kept: { done: [step ids], ans: { [question id]: "yes" | "no" } }. */
export function normalizeState(s) {
  const done = s && Array.isArray(s.done) ? [...new Set(s.done.filter((x) => typeof x === "string" && x.length <= 40))].slice(0, 2000) : [];
  const ans = {};
  if (s && s.ans && typeof s.ans === "object") for (const [k, v] of Object.entries(s.ans)) if (k.length <= 40 && (v === "yes" || v === "no")) ans[k] = v;
  const on = s && Array.isArray(s.on) ? [...new Set(s.on.filter((x) => typeof x === "string" && x.length <= 40))].slice(0, 500) : [];
  return on.length ? { done, ans, on } : { done, ans };
}

/** The scenarios of an outline, in order (one under a step or a question counts too). */
export function scenarios(items) {
  return allItems(items).filter((x) => x.kind === "extra");
}

/** Whether a scenario is marked as at issue. */
export const isOn = (state, id) => !!(state && Array.isArray(state.on) && state.on.includes(id));

/** The state with a scenario marked as at issue (or not: `on` false; left out, turned over). Its ticks are kept either way. */
export function setOn(state, id, on) {
  const st = normalizeState(state);
  const had = isOn(st, id);
  const want = on == null ? !had : !!on;
  const list = want ? (had ? st.on : (st.on || []).concat(id)) : (st.on || []).filter((x) => x !== id);
  return normalizeState({ done: st.done, ans: st.ans, on: list });
}

/**
 * The scenarios a guide's window lists: its own, then every motion's (the
 * ANY_FOR guide's; none where the guide is that one). Each is
 * { item, any, on, rows } with `rows` its steps as the answers stand (shown
 * once it is at issue).
 */
export function scenarioList(items, anyItems, state) {
  const st = normalizeState(state);
  const mine = scenarios(items);
  const have = new Set(mine.map((x) => x.id));
  const all = mine.map((item) => ({ item, any: false })).concat(scenarios(anyItems).filter((x) => !have.has(x.id)).map((item) => ({ item, any: true })));
  return all.map((x) => ({ ...x, on: isOn(st, x.item.id), rows: rows(x.item.items, st) }));
}

/** The scenarios a search shows: every typed word in the title, a step, a note or a block's name of it. */
export function findScenarios(list, query) {
  const words = clean(query).toLowerCase().split(" ").filter(Boolean);
  if (!words.length) return list || [];
  return (list || []).filter((x) => {
    const hay = [x.item.text, x.item.note, ...x.item.blocks, ...allItems(x.item.items).flatMap((i) => [i.text, i.note, ...i.blocks])].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/**
 * The rows to show, in order: every step and question the answers so far
 * lead to. A question's children show once it is answered, those of the
 * branch chosen only. Each row is { item, depth, done, answer }.
 */
export function rows(items, state) {
  const st = normalizeState(state);
  const done = new Set(st.done);
  const out = [];
  const walk = (list, depth) => {
    for (const it of list || []) {
      if (it.kind === "extra") continue; // a scenario: the side panel's
      if (it.kind === "ask") {
        const answer = st.ans[it.id] || "";
        out.push({ item: it, depth, done: !!answer, answer });
        if (answer) walk(it[answer], depth + 1);
      } else {
        out.push({ item: it, depth, done: done.has(it.id), answer: "" });
        walk(it.items, depth + 1);
      }
    }
  };
  walk(items, 0);
  return out;
}

/**
 * How far along: { done, total, steps, asks, open } over the rows showing
 * (`open`: the first row of the STEPS still to do, or null). The steps of a
 * scenario at issue count too (`anyItems`: every motion's scenarios).
 */
export function progress(items, state, anyItems = []) {
  const main = rows(items, state);
  const r = main.concat(scenarioList(items, anyItems, state).filter((x) => x.on).flatMap((x) => x.rows));
  const firstOpen = main.find((x) => !x.done) || null;
  const left = r.filter((x) => !x.done);
  return { done: r.length - left.length, total: r.length, steps: r.filter((x) => x.item.kind === "step").length, asks: r.filter((x) => x.item.kind === "ask").length, open: firstOpen };
}

/** "6 of 14" as the window and Home say it ("" for a guide with no steps). */
export function progressLabel(p) {
  if (!p || !p.total) return "";
  return p.done >= p.total ? `All ${p.total} done` : `${p.done} of ${p.total}`;
}

/** The state with a step ticked (or unticked: `on` false; left out, turned over). */
export function tick(state, id, on) {
  const st = normalizeState(state);
  const had = st.done.includes(id);
  const want = on == null ? !had : !!on;
  if (want === had) return st;
  return normalizeState({ done: want ? st.done.concat(id) : st.done.filter((x) => x !== id), ans: st.ans, on: st.on });
}

/** The state with a question answered "yes" or "no" ("" takes the answer back; the same answer again does too). */
export function answer(state, id, value) {
  const st = normalizeState(state);
  const ans = { ...st.ans };
  if ((value !== "yes" && value !== "no") || ans[id] === value) delete ans[id]; else ans[id] = value;
  return normalizeState({ done: st.done, ans, on: st.on });
}

/** The key one hearing's state on one guide is kept under ("" hearing: the guide used with no hearing). */
export const stateKey = (hearingKey, guideId) => `${hearingKey || "-"}::${guideId}`;

/** What is kept for `key`, from the stored text or object. */
export function stateFor(store, key) {
  let s = store;
  if (typeof s === "string") { try { s = JSON.parse(s); } catch { s = null; } }
  return normalizeState(s && typeof s === "object" && s[key] ? s[key] : null);
}

/**
 * The store with `state` kept for `key`, the newest STATE_MAX kept. A state
 * with nothing ticked and nothing answered is dropped, so Start over leaves
 * no entry behind.
 */
export function keepState(store, key, state, now = Date.now()) {
  let s = store;
  if (typeof s === "string") { try { s = JSON.parse(s); } catch { s = null; } }
  const out = {};
  for (const [k, v] of Object.entries(s && typeof s === "object" ? s : {})) {
    const n = normalizeState(v);
    if (n.done.length || Object.keys(n.ans).length || (n.on || []).length) out[k] = { at: Number(v && v.at) || 0, ...n };
  }
  const n = normalizeState(state);
  if (n.done.length || Object.keys(n.ans).length || (n.on || []).length) out[key] = { at: now, ...n }; else delete out[key];
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1].at - a[1].at).slice(0, STATE_MAX));
}

// ---- The guides as they are kept ---------------------------------------------

let idSeq = 0;
function newId(taken) {
  for (;;) { const id = "g" + Date.now().toString(36) + (idSeq++).toString(36); if (!taken.has(id)) return id; }
}

/** A guide as it is kept, or null where it has no name or no step. */
export function normalizeGuide(g, taken = new Set()) {
  if (!g || typeof g !== "object") return null;
  const name = clean(g.name).slice(0, NAME_MAX);
  const text = typeof g.text === "string" ? g.text.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/^\n+|\n+$/g, "").slice(0, TEXT_MAX) : "";
  if (!name || !parseOutline(text).length) return null;
  const id = typeof g.id === "string" && /^[\w-]{1,40}$/.test(g.id) && !taken.has(g.id) ? g.id : newId(taken);
  taken.add(id);
  const f = clean(g.for);
  return { id, name, for: /^[\w-]{1,40}$/.test(f) ? f : "", text };
}

/** The library from what was stored: { version, guides } and, where it has any, `removed` (built-in guides deleted). */
export function normalizeGuides(data) {
  let d = data;
  if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
  const list = Array.isArray(d) ? d : d && Array.isArray(d.guides) ? d.guides : [];
  const taken = new Set();
  const guides = [];
  for (const g of list.slice(0, GUIDES_MAX)) { const n = normalizeGuide(g, taken); if (n) guides.push(n); }
  const removed = d && !Array.isArray(d) && Array.isArray(d.removed) ? [...new Set(d.removed.filter((x) => typeof x === "string" && /^[\w-]{1,40}$/.test(x)))].slice(0, 200) : [];
  return removed.length ? { version: GUIDES_VERSION, guides, removed } : { version: GUIDES_VERSION, guides };
}

// The guides as one file of text, the form the owner (or a Claude chat he
// asks) writes them in: each guide opens with "# Its name", then an optional
// "for:" line, then its outline.
const HEAD_RE = /^#\s+(.+?)\s*$/;
const FOR_RE = /^for\s*:\s*([\w-]*)\s*$/i;

/** The file Export writes. */
export function exportGuides(lib) {
  return normalizeGuides(lib).guides.map((g) => `# ${g.name}\n${g.for ? `for: ${g.for}\n` : ""}\n${g.text}\n`).join("\n");
}

/** The guides a file of text holds: [{ name, for, text }] (none where it has no "# Name" line with steps under it). */
export function readGuidesText(text) {
  const out = [];
  let cur = null;
  for (const raw of String(text || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n")) {
    const h = HEAD_RE.exec(raw);
    if (h) { cur = { name: clean(h[1]), for: "", lines: [] }; out.push(cur); continue; }
    if (!cur) continue;
    const f = !cur.lines.length ? FOR_RE.exec(raw.trim()) : null;
    if (f) { cur.for = f[1]; continue; }
    cur.lines.push(raw);
  }
  return out.map((g) => ({ name: g.name, for: g.for, text: g.lines.join("\n").replace(/[ \t]+$/gm, "").replace(/^\n+|\n+$/g, "") })).filter((g) => g.name && parseOutline(g.text).length);
}

/**
 * `incoming` (readGuidesText's guides) laid over `lib`: one with a name the
 * library has replaces it (and keeps its id, so its ticks hold where the
 * steps' words did not change), any other is added. Returns { lib, added, replaced }.
 */
export function mergeGuides(lib, incoming) {
  const l = normalizeGuides(lib);
  const base = l.guides.slice();
  let added = 0, replaced = 0;
  for (const g of incoming || []) {
    const at = base.findIndex((x) => x.name.toLowerCase() === clean(g.name).toLowerCase());
    if (at >= 0) { base[at] = { ...g, id: base[at].id, for: g.for || base[at].for }; replaced++; } else { base.push({ ...g, id: "" }); added++; }
  }
  return { lib: normalizeGuides({ guides: base, removed: l.removed }), added, replaced };
}

/** The guides in the order the window lists them: by name. */
export function sortGuides(guides) {
  return (guides || []).slice().sort((a, b) => (a.for === ANY_FOR) - (b.for === ANY_FOR) || a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
}

// The guide whose scenarios are every motion's. It has no steps of its own
// and is never a hearing's guide; it is listed last, to be edited.
export const ANY_FOR = "any";
/** The every-motion guide of a library, or null. */
export const anyGuide = (guides) => (guides || []).find((g) => g.for === ANY_FOR) || null;

/**
 * The guide for a motion as the hearings sheet words it ("Dem", "MSJ"): the
 * one whose `for` is that motion's skeleton, else the one for "Other
 * motion", else null. No motion: null.
 */
export function guideFor(guides, motion) {
  const sk = skeletonFor(motion);
  if (!sk) return null;
  return (guides || []).find((g) => g.for === sk) || (guides || []).find((g) => g.for === "sk-other") || null;
}

/**
 * The text block a step names, from the picker's library: by its short
 * name, its id, or its name (capitals aside). null where there is none, which
 * the window says rather than hiding the step's block.
 */
export function blockFor(blocks, ref) {
  const r = clean(ref).toLowerCase();
  if (!r) return null;
  const list = blocks || [];
  return list.find((b) => b.abbr && b.abbr === r.replace(/\s+/g, "")) || list.find((b) => b.id.toLowerCase() === r) || list.find((b) => b.name.toLowerCase() === r) || null;
}

// ---- The guides PDF+ ships -----------------------------------------------------
//
// Stand-ins, the owner's to correct: they name what to look at, in an order
// that is a guess at his, and state no law. The steps are the essentials of
// every hearing on that motion; what comes up only sometimes is a scenario
// ("+"), the motion's own in its guide and every motion's in ANY_GUIDE. The
// blocks they name are the picker's placeholders and skeletons by their
// short names; one naming a block he has since renamed says so. Like the
// skeletons they are always in the library (withStarters) until he edits or
// deletes one, and one he edits is his from then on.

const OPENING = (skeleton) => `- Confirm the papers on file: moving papers, opposition, reply
- Insert the tentative's skeleton, and delete the sections that do not apply
  block: ${skeleton}
- Write BACKGROUND: the parties, the pleading, what was filed and when`;
const STANDARD = (block) => `- Insert the legal standard${block ? `\n  block: ${block}` : ""}
  guide: Your subject matter guide for this motion`;
const CLOSING = `- Write the disposition line, and CONCLUSION in the same words
- Say who gives notice
  block: bpnot
- Check every citation and every record cite
  skill: cite-worksheet
  skill: record-verification
- Proofread the draft
  skill: chat-proofread
- Run the Leftover check on the finished draft (Ctrl+Alt+J)`;
const LEAVE = `+ Leave to amend
  - Decide leave to amend for each cause of action, and the time to amend`;
const MEET = `+ Meet and confer declaration missing or thin
  block: bpmc
  - Decide what follows from it`;

const starter = (parts) => parts.filter(Boolean).join("\n");

// Every motion's scenarios: shown in the side panel of each guide.
export const ANY_GUIDE = { id: "mg-any", name: "Every motion (scenarios)", for: ANY_FOR, text: `+ Late paper
  - Decide whether to consider it, and say so in the ruling
+ No opposition filed
  - Say so in BACKGROUND, and decide what follows from it
+ Paper over the page limit
  - Decide whether to consider the pages over the limit
+ Notice or service of the motion challenged
  - Check the proof of service against the notice given, and decide what follows
+ Request for judicial notice
  - Rule on each request (the reader's Judicial notice grid) and copy the rulings in
+ Evidentiary objections
  - Rule on each objection (the reader's Objections grid) and copy the rulings in
+ New argument or evidence in the reply
  - Decide whether to consider it
+ Request for a continuance
  - Decide the continuance before the merits
+ Sanctions requested
  - Decide sanctions, and the amount
+ Moot or withdrawn in part
  - Say which part, and why` };

export const STARTER_GUIDES = [
  { id: "mg-dem", name: "Demurrer", for: "sk-dem", text: starter([OPENING("skdem"), STANDARD("lsdem"),
    `- List each cause of action the demurrer reaches, and the ground against it
- Analyze each cause of action in turn: the elements challenged, each side's argument`,
    CLOSING, MEET, LEAVE,
    `+ Timeliness of the demurrer challenged
  - Address timeliness first
+ Uncertainty
  - Address uncertainty
+ Statute of limitations
  - Find the dates on the face of the pleading and in what is noticed
  - Address the limitations argument for each cause of action it reaches
+ Matter outside the pleading
  - Decide whether it can be considered
+ Demurrer to an amended pleading after an earlier ruling
  - Compare the amendment with what the earlier ruling required`]) },
  { id: "mg-mts", name: "Motion to Strike", for: "sk-mts", text: starter([OPENING("skmts"), STANDARD("lsmts"),
    `- List each passage the notice of motion asks to strike, by page and line
- Analyze each passage in turn`,
    CLOSING, MEET, LEAVE,
    `+ Punitive damages
  - Address the punitive damages allegations
+ Attorney fees allegations
  - Address the basis pleaded for attorney fees
+ A whole cause of action is the target
  - Decide whether that belongs to a demurrer instead`]) },
  { id: "mg-dem-mts", name: "Demurrer with Motion to Strike", for: "sk-dem-mts", text: starter([OPENING("skdms"),
    `- Insert the legal standard for the demurrer
  block: lsdem
  guide: Your subject matter guide for this motion
- DEMURRER: list each cause of action it reaches, and the ground against it
- DEMURRER: analyze each cause of action in turn
- Insert the legal standard for the motion to strike
  block: lsmts
- MOTION TO STRIKE: list each passage still at issue after the demurrer's ruling
- MOTION TO STRIKE: analyze each passage in turn`,
    CLOSING, MEET, LEAVE,
    `+ Statute of limitations
  - Address the limitations argument for each cause of action it reaches
+ Punitive damages
  - Address the punitive damages allegations
+ Motion to strike moot after the demurrer's ruling
  - Say the motion to strike is moot, and why`]) },
  { id: "mg-msj", name: "Motion for Summary Judgment", for: "sk-msj", text: starter([OPENING("skmsj"), STANDARD("lsmsj"),
    `- Build the Fact table from the separate statements (the reader's Fact table)
- For each issue: the moving party's showing, with the facts and evidence it rests on
- For each issue the showing reaches: the opposing party's evidence, and whether a fact is in dispute`,
    CLOSING,
    `+ Notice period or hearing date challenged
  - Address notice and timing first
+ Separate statement missing or defective
  - Decide what follows from the defect
+ Summary adjudication sought in the alternative
  - List each cause of action, defense or issue the notice of motion names
  - Rule on each one
+ Continuance to take discovery
  - Decide the continuance request before the merits
+ Moving party did not carry its initial burden
  - Say so and stop there for that issue
+ Issue outside the pleadings
  - Decide whether it can be considered
+ Expert declaration challenged
  - Rule on the objections to it before weighing the issue it goes to`]) },
  { id: "mg-msa", name: "Motion for Summary Adjudication", for: "sk-msa", text: starter([OPENING("skmsa"), STANDARD("lsmsj"),
    `- List each cause of action, defense or issue the notice of motion names
- Build the Fact table from the separate statements (the reader's Fact table)
- For each issue: the moving party's showing, then the opposing party's evidence`,
    CLOSING,
    `+ An issue does not dispose of a whole cause of action, defense, damages claim or duty
  - Decide what follows for that issue
+ Separate statement missing or defective
  - Decide what follows from the defect
+ Continuance to take discovery
  - Decide the continuance request before the merits
+ Issue not named in the notice of motion
  - Decide whether it can be reached`]) },
  { id: "mg-slapp", name: "Special Motion to Strike", for: "sk-slapp", text: starter([OPENING("skslapp"), STANDARD(""),
    `- List each cause of action or claim the motion reaches
- Protected Activity: the acts each claim arises from, and the category claimed
- Minimal Merit: the opposing party's showing on each claim that arises from protected activity`,
    CLOSING,
    `+ Timeliness of the motion challenged
  - Address timeliness first
+ Exemption claimed
  - Decide the exemption before the first step
+ First step not carried
  - Say so; the second step is not reached
+ Mixed cause of action
  - Take the protected and unprotected acts apart, claim by claim
+ Privilege or other defense against the showing
  - Address the defense
+ Discovery requested
  - Decide the request for discovery
+ Attorney fees requested
  - Attorney Fees: who may recover, and whether the amount is decided now or by later motion`]) },
  { id: "mg-arb", name: "Motion to Compel Arbitration", for: "sk-arb", text: starter([OPENING("skarb"), STANDARD(""),
    `- Find the agreement in the record: the exhibit, the clause, who signed
- Decide whether an agreement to arbitrate was shown, and whether it reaches the claims
- Address each defense to enforcement the opposition raises
- Decide the stay of the action`,
    CLOSING,
    `+ Existence of the agreement or a signature disputed
  - Decide whether an agreement was shown, and on what evidence
+ Which law governs is disputed
  - Decide which law governs
+ Clause sends arbitrability to the arbitrator
  - Decide who decides
+ Nonsignatory
  - Address each theory offered for binding or benefiting the nonsignatory
+ Scope of the clause disputed
  - Decide which claims the clause reaches
+ Unconscionability
  - Procedural unconscionability
  - Substantive unconscionability, term by term
  - Decide severance of any term found unconscionable
+ Waiver
  - Address waiver
+ Claims that cannot be sent to arbitration
  - Decide which claims stay in court, and whether they are stayed`]) },
  { id: "mg-fees", name: "Motion for Attorney Fees", for: "sk-fees", text: starter([OPENING("skfees"), STANDARD(""),
    `- Name the basis claimed for attorney fees: the contract clause or the statute
- Hourly rates: each timekeeper's rate claimed, and the evidence for it
- Hours: review the billing entries against the objections (the reader's Attorney fees tool)
- State the amount awarded and how it was reached`,
    CLOSING,
    `+ Timeliness of the motion challenged
  - Address timeliness first
+ Entitlement disputed
  - Decide entitlement
+ Prevailing party disputed
  - Decide the prevailing party
+ Apportionment between claims or parties
  - Decide apportionment
+ Multiplier requested
  - Decide the multiplier
+ Block billing or vague entries
  - Decide what to do with those entries
+ Attorney fees for the fee motion itself
  - Decide those hours
+ Costs asked for in the motion
  - Decide whether costs belong here or in a memorandum of costs`]) },
  { id: "mg-setaside", name: "Motion to Set Aside Default", for: "sk-setaside", text: starter([OPENING("skset"),
    `- Find in the record: service of the summons, entry of default, any default judgment, and their dates`,
    STANDARD(""),
    `- Name each ground the motion rests on
- Decide whether the showing is made on each ground
- Set the time to file the pleading, if the motion is granted`,
    CLOSING,
    `+ Timeliness of the motion at issue
  - Address timeliness for each ground
+ Attorney's affidavit of fault
  - Decide whether the affidavit is enough, and what the ruling must then order
+ Mistake, inadvertence, surprise or excusable neglect
  - Decide whether the showing is made
+ Lack of actual notice
  - Decide whether the showing is made
+ Service of the summons challenged
  - Decide whether service was valid, and whether the default is void
+ No proposed pleading attached
  - Decide what follows from the missing pleading
+ Prejudice claimed
  - Address prejudice
+ Conditions asked for
  - Decide any conditions on the relief`]) },
  { id: "mg-other", name: "Other motion", for: "sk-other", text: starter([OPENING("skmot"), STANDARD(""),
    `- List each thing the notice of motion asks for
- For each one: the moving party's argument, the opposition's answer, the reply`,
    CLOSING,
    `+ A step required before this motion (meet and confer, a deadline)
  - Confirm it was done, or decide what follows`]) },
  ANY_GUIDE,
];

const STARTER_IDS = new Set(STARTER_GUIDES.map((g) => g.id));
/** Whether `id` is a guide PDF+ ships (edited or not). */
export const isStarter = (id) => STARTER_IDS.has(id);
/** Whether a guide is still word for word what PDF+ ships. */
export function isUnchangedStarter(g) {
  const s = g && STARTER_GUIDES.find((x) => x.id === g.id);
  return !!s && s.text === g.text && s.name === g.name;
}

/** The library with every starter guide it lacks added, but for those the owner deleted. */
export function withStarters(lib) {
  const l = normalizeGuides(lib);
  const gone = new Set(l.removed || []);
  const have = new Set(l.guides.map((g) => g.id));
  return normalizeGuides({ guides: l.guides.concat(STARTER_GUIDES.filter((g) => !have.has(g.id) && !gone.has(g.id))), removed: l.removed });
}

/**
 * The library as it is stored: a starter still word for word as shipped is
 * left out, so a later PDF+'s wording of it reaches the owner; one he
 * edited, his own guides and `removed` are kept.
 */
export function forStorage(lib) {
  const l = normalizeGuides(lib);
  const guides = l.guides.filter((g) => !isUnchangedStarter(g));
  return l.removed ? { version: GUIDES_VERSION, guides, removed: l.removed } : { version: GUIDES_VERSION, guides };
}

/** The library without `id`, noted as deleted where it is a starter guide. */
export function guideRemoved(lib, id) {
  const l = normalizeGuides(lib);
  const guides = l.guides.filter((g) => g.id !== id);
  return normalizeGuides({ guides, removed: isStarter(id) ? [...(l.removed || []), id] : l.removed });
}

/** The library with every starter guide as shipped: edits undone, deleted ones back; the owner's own guides kept. */
export function restoreStarters(lib) {
  const l = normalizeGuides(lib);
  return normalizeGuides({ guides: l.guides.filter((g) => !isStarter(g.id)).concat(STARTER_GUIDES) });
}

// What the owner hands a Claude chat (with one of his subject matter guides)
// to have a guide written in this form: the form itself, and nothing of a case.
export const FORMAT_HELP = `A PDF+ motion guide is plain text in this form:

# Name of the motion
for: sk-other

- A step, done in order and ticked off
  A line under a step with no mark is its note.
  block: lsdem
  guide: Title of a reference | https://address-to-open
  skill: name-of-a-claude-skill
? A question answered Yes or No
  - A step shown only when the answer is Yes
  ? A question asked only when the first answer is Yes
    - A step under it
  no:
  - A step shown only when the answer is No
+ Something that comes up only in some cases
  block: lsdem
  - A step for when it does

Rules: one guide per "# Name" line. "- " starts a step, "? " a question, "+ " a scenario. Keep the steps to the essentials of every hearing on that motion, and put whatever comes up only sometimes in a scenario, with the text block for it. Two
spaces of indent put a line under the one above. "no:" (at the indent of a
question's steps) starts its No steps. "block:" names one of my text blocks
by its short name. "guide:" names a reference and, after the bar, the address
it opens. "skill:" names one of my Claude skills to run at that step. The "for:" line ties the guide to a kind of motion: sk-dem, sk-mts,
sk-dem-mts, sk-msj, sk-msa, sk-slapp, sk-arb, sk-fees, sk-setaside, or
sk-other for anything else. Keep each step to one line: what to look at or
decide, not the law itself.`;
