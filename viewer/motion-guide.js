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
    const base = (kind === "ask" ? "q" : "s") + hash(words.toLowerCase());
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
    const step = STEP_RE.exec(body), ask = step ? null : ASK_RE.exec(body);
    if (step || ask) {
      const words = clean((step || ask)[1]);
      if (!words) continue;
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack[stack.length - 1];
      const item = ask
        ? { kind: "ask", id: idOf("ask", words), text: words, note: "", blocks: [], guides: [], skills: [], yes: [], no: [], indent }
        : { kind: "step", id: idOf("step", words), text: words, note: "", blocks: [], guides: [], skills: [], items: [], indent };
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
  return { done, ans };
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

/** How far along: { done, total, steps, asks, open } over the rows showing (`open`: the first row still to do, or null). */
export function progress(items, state) {
  const r = rows(items, state);
  const left = r.filter((x) => !x.done);
  return { done: r.length - left.length, total: r.length, steps: r.filter((x) => x.item.kind === "step").length, asks: r.filter((x) => x.item.kind === "ask").length, open: left[0] || null };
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
  return { done: want ? st.done.concat(id) : st.done.filter((x) => x !== id), ans: st.ans };
}

/** The state with a question answered "yes" or "no" ("" takes the answer back; the same answer again does too). */
export function answer(state, id, value) {
  const st = normalizeState(state);
  const ans = { ...st.ans };
  if ((value !== "yes" && value !== "no") || ans[id] === value) delete ans[id]; else ans[id] = value;
  return { done: st.done, ans };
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
    if (n.done.length || Object.keys(n.ans).length) out[k] = { at: Number(v && v.at) || 0, ...n };
  }
  const n = normalizeState(state);
  if (n.done.length || Object.keys(n.ans).length) out[key] = { at: now, ...n }; else delete out[key];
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
  return (guides || []).slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
}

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
// that is a guess at his, and state no law. The blocks they name are the
// picker's placeholders and skeletons by their short names; a step naming a
// block he has since renamed says so. Like the skeletons they are always in
// the library (withStarters) until he edits or deletes one, and one he edits
// is his from then on.

const OPENING = (skeleton) => `- Confirm the papers on file: moving papers, opposition, reply
? Is a paper late, missing or over the page limit?
  - Decide whether to consider it, and say so in the ruling
- Insert the tentative's skeleton
  block: ${skeleton}
- Write BACKGROUND: the parties, the pleading, what was filed and when`;
const NOTICE = `? Is there a request for judicial notice?
  - Rule on each request (the reader's Judicial notice grid) and copy the rulings in
  no:
  - Delete the REQUEST FOR JUDICIAL NOTICE section`;
const OBJECTIONS = `? Are there evidentiary objections?
  - Rule on each objection (the reader's Objections grid) and copy the rulings in
  no:
  - Delete the EVIDENTIARY OBJECTIONS section`;
const GUIDE_LINE = "  guide: Your subject matter guide for this motion";
const CLOSING = `- Write the disposition line, and CONCLUSION in the same words
- Say who gives notice
  block: bpnot
- Check every citation and every record cite
  skill: cite-worksheet
  skill: record-verification
- Proofread the draft
  skill: chat-proofread
- Run the Leftover check on the finished draft (Ctrl+Alt+J)`;
const LEAVE = `? Is any part of it sustained or granted?
  ? Is leave to amend at issue?
    - Decide leave to amend for each cause of action, and the time to amend`;

const starter = (parts) => parts.filter(Boolean).join("\n");

export const STARTER_GUIDES = [
  { id: "mg-dem", name: "Demurrer", for: "sk-dem", text: starter([OPENING("skdem"),
    `? Is the meet and confer declaration on file?
  no:
  - Decide what follows from the missing declaration`,
    NOTICE,
    `- Insert the legal standard
  block: lsdem
${GUIDE_LINE}
- List each cause of action the demurrer reaches, and the ground against it
? Is the demurrer's timeliness challenged?
  - Address timeliness first
? Is uncertainty a ground?
  - Address uncertainty
? Is a statute of limitations raised?
  - Find the dates on the face of the pleading and in what is noticed
  - Address the limitations argument for each cause of action it reaches
? Does the demurrer rest on anything outside the pleading?
  - Decide whether it can be considered
- Analyze each cause of action in turn: the elements challenged, each side's argument`,
    LEAVE, CLOSING]) },
  { id: "mg-mts", name: "Motion to Strike", for: "sk-mts", text: starter([OPENING("skmts"),
    `? Is the meet and confer declaration on file?
  no:
  - Decide what follows from the missing declaration`,
    NOTICE,
    `- Insert the legal standard
  block: lsmts
${GUIDE_LINE}
- List each passage the notice of motion asks to strike, by page and line
? Are punitive damages at issue?
  - Address the punitive damages allegations
? Are attorney fees allegations at issue?
  - Address the basis pleaded for attorney fees
? Is a whole cause of action the target?
  - Decide whether that belongs to a demurrer instead
- Analyze each passage in turn`,
    LEAVE, CLOSING]) },
  { id: "mg-dem-mts", name: "Demurrer with Motion to Strike", for: "sk-dem-mts", text: starter([OPENING("skdms"),
    `? Is a meet and confer declaration on file for each motion?
  no:
  - Decide what follows from the missing declaration`,
    NOTICE,
    `- Insert the legal standard for the demurrer
  block: lsdem
${GUIDE_LINE}
- DEMURRER: list each cause of action it reaches, and the ground against it
? Is a statute of limitations raised?
  - Address the limitations argument for each cause of action it reaches
- DEMURRER: analyze each cause of action in turn
- Insert the legal standard for the motion to strike
  block: lsmts
? Does the demurrer's ruling leave anything for the motion to strike?
  - MOTION TO STRIKE: list each passage still at issue, by page and line
  ? Are punitive damages at issue?
    - Address the punitive damages allegations
  - MOTION TO STRIKE: analyze each passage in turn
  no:
  - Say the motion to strike is moot, and why`,
    LEAVE, CLOSING]) },
  { id: "mg-msj", name: "Motion for Summary Judgment", for: "sk-msj", text: starter([OPENING("skmsj"),
    `? Is the notice period or the hearing date challenged?
  - Address notice and timing first
? Is the separate statement missing or challenged?
  - Decide what follows from the defect`,
    NOTICE, OBJECTIONS,
    `- Insert the legal standard
  block: lsmsj
${GUIDE_LINE}
? Is summary adjudication sought in the alternative?
  - List each cause of action, defense or issue the notice of motion names
? Does the opposition ask for a continuance to take discovery?
  - Decide the continuance request before the merits
- Build the Fact table from the separate statements (the reader's Fact table)
- For each issue: the moving party's showing, with the facts and evidence it rests on
? Did the moving party carry its initial burden on that issue?
  - For each issue: the opposing party's evidence, and whether a fact is in dispute
  no:
  - Say so and stop there for that issue
? Does the opposition raise an issue outside the pleadings?
  - Decide whether it can be considered`,
    CLOSING]) },
  { id: "mg-msa", name: "Motion for Summary Adjudication", for: "sk-msa", text: starter([OPENING("skmsa"),
    `- List each cause of action, defense or issue the notice of motion names
? Does each one dispose of a whole cause of action, defense, damages claim or duty?
  no:
  - Decide what follows for the ones that do not
? Is the separate statement missing or challenged?
  - Decide what follows from the defect`,
    NOTICE, OBJECTIONS,
    `- Insert the legal standard
  block: lsmsj
${GUIDE_LINE}
- Build the Fact table from the separate statements (the reader's Fact table)
- For each issue: the moving party's showing, then the opposing party's evidence
? Does the opposition ask for a continuance to take discovery?
  - Decide the continuance request before the merits`,
    CLOSING]) },
  { id: "mg-slapp", name: "Special Motion to Strike", for: "sk-slapp", text: starter([OPENING("skslapp"),
    `? Is the motion's timeliness challenged?
  - Address timeliness first`,
    NOTICE, OBJECTIONS,
    `- Insert the legal standard
${GUIDE_LINE}
- List each cause of action or claim the motion reaches
? Does the opposition claim an exemption?
  - Decide the exemption before the first step
- Protected Activity: the acts each claim arises from, and the category claimed
? Did the moving party carry the first step for any claim?
  - Minimal Merit: the opposing party's showing on each claim that arises from protected activity
  ? Is a privilege or other defense raised against the showing?
    - Address the defense
  no:
  - Say so; the second step is not reached
? Are attorney fees requested by either side?
  - Attorney Fees: who may recover, and whether the amount is decided now or by later motion`,
    CLOSING]) },
  { id: "mg-arb", name: "Motion to Compel Arbitration", for: "sk-arb", text: starter([OPENING("skarb"),
    NOTICE, OBJECTIONS,
    `- Insert the legal standard
${GUIDE_LINE}
- Find the agreement in the record: the exhibit, the clause, who signed
? Is the existence of the agreement or a signature disputed?
  - Decide whether an agreement was shown, and on what evidence
? Is it disputed which law governs the agreement?
  - Decide which law governs
? Does the clause send questions of arbitrability to the arbitrator?
  - Decide who decides
? Is a party to the motion not a signatory?
  - Address each theory offered for binding or benefiting the nonsignatory
? Is the scope of the clause disputed?
  - Decide which claims the clause reaches
? Is unconscionability raised?
  - Procedural unconscionability
  - Substantive unconscionability, term by term
  ? Is any term found unconscionable?
    - Decide severance
? Is waiver raised?
  - Address waiver
? Is another defense to enforcement raised?
  - Address it
? Is the motion granted in any part?
  - Decide the stay of the action, and of any claims that stay in court`,
    CLOSING]) },
  { id: "mg-fees", name: "Motion for Attorney Fees", for: "sk-fees", text: starter([OPENING("skfees"),
    `? Is the motion's timeliness challenged?
  - Address timeliness first`,
    NOTICE, OBJECTIONS,
    `- Insert the legal standard
${GUIDE_LINE}
- Name the basis claimed for attorney fees: the contract clause or the statute
? Is entitlement disputed?
  - Decide entitlement
? Is it disputed who prevailed?
  - Decide the prevailing party
- Hourly rates: each timekeeper's rate claimed, and the evidence for it
- Hours: review the billing entries against the objections (the reader's Attorney fees tool)
? Does the opposition ask for apportionment between claims or parties?
  - Decide apportionment
? Is a multiplier requested?
  - Decide the multiplier
? Are attorney fees for the fee motion itself requested?
  - Decide those hours
? Are costs asked for in the motion?
  - Decide whether costs belong here or in a memorandum of costs
- State the amount awarded and how it was reached`,
    CLOSING]) },
  { id: "mg-setaside", name: "Motion to Set Aside Default", for: "sk-setaside", text: starter([OPENING("skset"),
    `- Find in the record: service of the summons, entry of default, any default judgment, and their dates
${NOTICE}
${OBJECTIONS}
- Insert the legal standard
${GUIDE_LINE}
- Name each ground the motion rests on
? Is the motion's timeliness at issue?
  - Address timeliness for each ground
? Does the motion rest on an attorney's affidavit of fault?
  - Decide whether the affidavit is enough, and what the ruling must then order
? Does it rest on mistake, inadvertence, surprise or excusable neglect?
  - Decide whether the showing is made
? Does it rest on lack of actual notice?
  - Decide whether the showing is made
? Is service of the summons challenged?
  - Decide whether service was valid, and whether the default is void
? Is a proposed pleading attached?
  no:
  - Decide what follows from the missing pleading
? Does the opposition claim prejudice?
  - Address prejudice
? Is the motion granted?
  - Set the time to file the pleading, and decide any conditions asked for`,
    CLOSING]) },
  { id: "mg-other", name: "Other motion", for: "sk-other", text: starter([OPENING("skmot"),
    `? Is the motion's notice or timeliness challenged?
  - Address notice and timeliness first
? Is a meet and confer or other step required before this motion?
  - Confirm it was done, or decide what follows`,
    NOTICE, OBJECTIONS,
    `- Insert the legal standard
${GUIDE_LINE}
- List each thing the notice of motion asks for
- For each one: the moving party's argument, the opposition's answer, the reply
? Are sanctions requested by either side?
  - Decide sanctions`,
    CLOSING]) },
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

Rules: one guide per "# Name" line. "- " starts a step, "? " a question. Two
spaces of indent put a line under the one above. "no:" (at the indent of a
question's steps) starts its No steps. "block:" names one of my text blocks
by its short name. "guide:" names a reference and, after the bar, the address
it opens. "skill:" names one of my Claude skills to run at that step. The "for:" line ties the guide to a kind of motion: sk-dem, sk-mts,
sk-dem-mts, sk-msj, sk-msa, sk-slapp, sk-arb, sk-fees, sk-setaside, or
sk-other for anything else. Keep each step to one line: what to look at or
decide, not the law itself.`;
