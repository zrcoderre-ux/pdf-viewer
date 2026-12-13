// Leftover check: what a draft still holds that was meant to come out before
// it is finished. The owner (2026-12-13), of "Before you finish, scan your
// draft in Word for "[ ]", "XX", "TK", or unfilled fields": do it. He drafts
// in Word and in the Claude chat, so the draft is read off the clipboard
// (Ctrl+A, Ctrl+C there, then the key; viewer/markers.html) and nothing here
// knows which program it came from. No model, no network, and the draft is
// never stored: only the owner's own marker list and the texts he said never
// to flag are kept.
//
// What is a leftover, in the order one wins where two overlap at one place:
//   field      {{Moving party}} still in braces, or [Moving party] where a
//              text block of the library has a blank of that name (snippets.js
//              writes an empty blank that way)
//   empty      [ ], [___], ( ), [?]
//   note       a bracketed note: [DATE CHECK], [CITE], [add cite to decl.],
//              [Placeholder. …]; any bracket all in capitals, the few a ruling
//              writes on purpose aside ([PROPOSED], [SIC])
//   word       what Word leaves where a field was never filled or broke:
//              "Click or tap here to enter text.", "Error! Reference source
//              not found.", «Merge field»
//   custom     the owner's own list (DEFAULT_CUSTOM until he changes it)
//   tk         TK, TBD, TODO, FIXME, in capitals, standing alone
//   xx         XX, XXX, xxx standing alone or against digits ("$XX", "XX/XX"),
//              not a Roman numeral behind "Article", "Title", "Vol." …
//   blank      a run of underscores, or of question marks
//   highlight  text still highlighted (Word's copy says so in its HTML)
//
// Pure; tested in node by test-markers.mjs.

export const CUSTOM_KEY = "pdfplusMarkerCustom";
export const IGNORE_KEY = "pdfplusMarkerIgnore";
export const TEXT_MAX = 2000000;
export const LIST_MAX = 200;
export const DEFAULT_CUSTOM = ["DATE CHECK"];

export const KINDS = {
  field: "Unfilled blank",
  empty: "Empty brackets",
  note: "Bracketed note",
  word: "Word placeholder",
  custom: "Your marker",
  tk: "TK / TBD",
  xx: "XX",
  blank: "Blank line or ???",
  highlight: "Highlighted",
};
const MANY = {
  field: "unfilled blanks", empty: "empty brackets", note: "bracketed notes", word: "Word placeholders", custom: "of your markers",
  tk: "TK / TBD", xx: "XX", blank: "blank lines or ???", highlight: "highlighted",
};
const ORDER = Object.keys(KINDS);

const fold = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().toLowerCase();
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A bracket a ruling writes on purpose, though all in capitals.
const BRACKET_OK = new Set(["proposed", "sic", "redacted", "sealed", "citation", "citations", "citation.", "citations."]);
// A bracketed note by its first words, whatever its capitals.
const NOTE_START_RE = /^(?:date\s+check|check|cite|cites|cite\s+needed|cite\s+check|citation\s+needed|record\s+cite|tk|todo|to\s+do|tbd|verify|confirm|insert|add|fix|pin|pincite|pin\s+cite|need|needs|xx+|placeholder|fill\s+in|blank|type\s+(?:text|here))(?![\p{L}\p{N}])/iu;
// A Roman numeral's lead-in: "Article XX" is twenty, not a leftover.
const ROMAN_LEAD_RE = /(?:article|art\.|title|tit\.|part|pt\.|chapter|ch\.|volume|vol\.|section|sec\.|amendment|amend\.|exhibit|exh?\.|book|division|div\.|rule|appendix|schedule|item|no\.|§+)\s*$/i;

const WORD_PLACEHOLDERS = [
  "Click or tap here to enter text", "Click here to enter text", "Click or tap to enter a date", "Click here to enter a date",
  "Choose an item", "Choose a building block",
  "Error! Reference source not found", "Error! Bookmark not defined", "Error! No text of specified style in document",
  "Error! Hyperlink reference not valid", "Error! Not a valid bookmark self-reference", "Error! Unknown document property name",
  "MERGEFIELD", "Lorem ipsum",
];
const WORD_RE = new RegExp("(?:" + WORD_PLACEHOLDERS.map(reEsc).join("|").replace(/ /g, "\\s+") + ")\\.?|«[^«»\\n]{1,80}»", "gi");

/** The owner's list as kept: trimmed, once each, no empty line. */
export function normalizeList(list, max = LIST_MAX) {
  let l = list;
  if (typeof l === "string") { try { l = JSON.parse(l); } catch { l = l.split(/\r?\n/); } }
  const out = [];
  const seen = new Set();
  for (const v of Array.isArray(l) ? l : []) {
    const t = String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 200);
    const k = t.toLowerCase();
    if (!t || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

/** The names of every blank the library's blocks have, folded: what [Name] is checked against. */
export function fieldNames(blocks, fieldsOf) {
  const out = new Set();
  for (const b of blocks || []) for (const f of fieldsOf(b && b.text)) out.add(fold(f.name));
  return [...out];
}

function customRe(list) {
  const parts = normalizeList(list).sort((a, b) => b.length - a.length).map((m) => {
    const body = reEsc(m).replace(/ /g, "\\s+");
    return (/^[\p{L}\p{N}]/u.test(m) ? "(?<![\\p{L}\\p{N}])" : "") + body + (/[\p{L}\p{N}]$/u.test(m) ? "(?![\\p{L}\\p{N}])" : "");
  });
  return parts.length ? new RegExp(parts.join("|"), "giu") : null;
}

function bracketKind(inner, fields) {
  const t = inner.trim();
  if (!t || /^[\s_.…?-]+$/.test(t)) return "empty";
  const f = fold(t);
  if (fields.has(f)) return "field";
  if (BRACKET_OK.has(f)) return "";
  if (NOTE_START_RE.test(t)) return "note";
  const letters = t.match(/\p{L}/gu) || [];
  if (letters.length >= 2 && !/\d/.test(t) && t === t.toUpperCase()) return "note";
  return "";
}

/**
 * The words round a find, on its own line: { before, after }, each cut to
 * `span` characters with an ellipsis where it was.
 */
export function contextOf(text, index, end, span = 70) {
  let a = text.lastIndexOf("\n", index - 1) + 1;
  let z = text.indexOf("\n", end);
  if (z < 0) z = text.length;
  let before = text.slice(a, index).replace(/\s+/g, " ").replace(/^ /, "");
  let after = text.slice(end, z).replace(/\s+/g, " ").replace(/ $/, "");
  if (before.length > span) before = "…" + before.slice(before.length - span).replace(/^\S*\s/, "");
  if (after.length > span) after = after.slice(0, span).replace(/\s\S*$/, "") + "…";
  return { before, after };
}

/**
 * Every leftover of `text`, in the order they stand:
 *   { finds: [{ kind, label, text, index, end, before, after }], counts, words, ignored }
 * `fields` are the library's blank names (fieldNames), `custom` the owner's
 * markers, `ignore` the texts he said never to flag, `highlights` the runs
 * the copy's HTML marks as highlighted (highlightRuns).
 */
export function scan(text, { fields = [], custom = DEFAULT_CUSTOM, ignore = [], highlights = [] } = {}) {
  const src = String(text == null ? "" : text).slice(0, TEXT_MAX).replace(/\r\n?/g, "\n").replace(/ /g, " ");
  const fieldSet = new Set((fields || []).map(fold));
  const ignored = new Set(normalizeList(ignore, 100000).map(fold));
  const found = [];
  const add = (kind, index, end) => { if (end > index) found.push({ kind, index, end }); };

  for (const m of src.matchAll(/\{\{[^{}\n]{0,200}\}\}/g)) add("field", m.index, m.index + m[0].length);
  for (const m of src.matchAll(/\[([^\[\]\n]{0,160})\]/g)) {
    const k = bracketKind(m[1], fieldSet);
    if (k) add(k, m.index, m.index + m[0].length);
  }
  for (const m of src.matchAll(/\(\s*\)|\(\s*\?+\s*\)/g)) add("empty", m.index, m.index + m[0].length);
  for (const m of src.matchAll(WORD_RE)) add("word", m.index, m.index + m[0].length);
  const cre = customRe(custom);
  if (cre) for (const m of src.matchAll(cre)) add("custom", m.index, m.index + m[0].length);
  for (const m of src.matchAll(/(?<![\p{L}\p{N}])(?:TK(?:TK)*|TBD|TODO|FIXME)(?![\p{L}\p{N}])/gu)) add("tk", m.index, m.index + m[0].length);
  for (const m of src.matchAll(/(?<![\p{L}])(?:X{2,}|x{3,})(?![\p{L}])/gu)) {
    if (/^X+$/.test(m[0]) && ROMAN_LEAD_RE.test(src.slice(Math.max(0, m.index - 14), m.index))) continue;
    add("xx", m.index, m.index + m[0].length);
  }
  for (const m of src.matchAll(/_{3,}|\?{2,}/g)) add("blank", m.index, m.index + m[0].length);

  // Highlighted runs, each placed at its next standing in the text.
  let from = 0;
  for (const run of highlights || []) {
    const t = String(run || "").replace(/ /g, " ").trim();
    if (!t) continue;
    let at = src.indexOf(t, from);
    if (at < 0) at = src.indexOf(t);
    if (at < 0) { found.push({ kind: "highlight", index: -1, end: -1, loose: t.replace(/\s+/g, " ").slice(0, 200) }); continue; }
    add("highlight", at, at + t.length);
    from = at + t.length;
  }

  // One find a place: the earlier start, then the kind higher in the list.
  found.sort((a, b) => (a.index < 0) - (b.index < 0) || a.index - b.index || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.end - a.end);
  const finds = [];
  const counts = {};
  let last = 0, skipped = 0;
  for (const f of found) {
    if (f.index >= 0 && f.index < last) continue;
    const t = f.index < 0 ? f.loose : src.slice(f.index, f.end).replace(/\s+/g, " ").trim();
    if (f.index >= 0) last = f.end;
    if (ignored.has(fold(t))) { skipped++; continue; }
    const ctx = f.index < 0 ? { before: "", after: "" } : contextOf(src, f.index, f.end);
    finds.push({ kind: f.kind, label: KINDS[f.kind], text: t.length > 200 ? t.slice(0, 200) + "…" : t, index: f.index, end: f.end, ...ctx });
    counts[f.kind] = (counts[f.kind] || 0) + 1;
  }
  const words = (src.match(/\S+/g) || []).length;
  return { finds, counts, words, ignored: skipped };
}

/** "3 leftovers: 2 bracketed notes, 1 XX" as the window's head says it. */
export function summary(result) {
  const n = result.finds.length;
  if (!n) return "Nothing left over.";
  const parts = ORDER.filter((k) => result.counts[k]).map((k) => `${result.counts[k]} ${result.counts[k] === 1 && !/^(?:tk|xx|highlight|custom)$/.test(k) ? (k === "word" ? KINDS[k] : KINDS[k].toLowerCase()) : MANY[k]}`);
  return `${n} leftover${n === 1 ? "" : "s"}: ${parts.join(", ")}.`;
}

/** How a draft is named in the window: its first words. */
export function opening(text, max = 90) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max).replace(/\s\S*$/, "") + "…" : t;
}

/**
 * The highlighted runs of a copy's HTML, given its elements as
 * [{ text, highlighted }] in document order (markers-ui.js reads them off
 * the parsed HTML): neighbours joined into one run, white space alone left
 * out.
 */
export function highlightRuns(pieces) {
  const out = [];
  let cur = "";
  for (const p of pieces || []) {
    const t = String((p && p.text) || "");
    if (p && p.highlighted) { cur += t; continue; }
    if (!t.trim() && cur) { cur += t; continue; }
    if (cur.trim()) out.push(cur.trim());
    cur = "";
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Whether an element's style (Word's, or a page's) highlights its text. */
export function styleHighlights(style) {
  const s = String(style || "").toLowerCase();
  const m = /mso-highlight\s*:\s*([^;]+)/.exec(s);
  if (m) return !/^(?:none|white|transparent|windowtext|auto)\b/.test(m[1].trim());
  const b = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/.exec(s);
  if (!b) return false;
  const v = b[1].trim();
  return /^(?:yellow|lime|aqua|cyan|fuchsia|magenta|#ff0\b|#ffff00|#00ff00|#00ffff|#ff00ff|rgb\(\s*255\s*,\s*255\s*,\s*0\s*\))/.test(v);
}
