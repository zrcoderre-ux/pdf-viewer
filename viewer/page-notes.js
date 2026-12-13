// Page notes: a note pinned to a page of a case folder's document, kept in
// the case folder and gathered into one list for the case.
//
// The owner (2026-12-13), of "Notes pinned to pages. Margin notes in PDF+
// that stay with the case folder and collect into one list per case": "do
// the rest". No model reads or writes anything: a note is what was typed.
//
// Pure: no DOM, no storage, no network. The reader (text-reader.js, "PAGE
// NOTES") shows and writes them; Home (pwa/app-web.js) lists a hearing's
// under its own note. The file is `Page Notes.json` in the case folder:
//
//   { format: 1, docs: { <document>: { <page>: { text, at } } } }
//
// A document is named by its export (the scrubbed name PDF-Linker gave it,
// a quarantined `.LEAK` export under the name it will have once released),
// or, for a PDF with no export, by "pdf:" and the PDF's name as the reader
// writes names out. The page is the PDF's page number. One note a page: a
// second thought on the page is another line of its note.

export const NOTES_FILE = "Page Notes.json";
export const FORMAT = 1;
export const SECTION_LABEL = "PAGE NOTES";
/** A note longer than this is cut: the file is read whole by Home at every look. */
export const NOTE_MAX = 4000;

const empty = () => ({ format: FORMAT, docs: {} });
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const pageNo = (p) => { const n = Number(p); return Number.isInteger(n) && n > 0 ? n : 0; };

/** A note's text as it is kept: its lines trimmed at the right, no blank line at either end. */
export function cleanText(s) {
  const lines = String(s == null ? "" : s).replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, ""));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join("\n").replace(/^[ \t]+/, "").slice(0, NOTE_MAX);
}

/** The name a document's notes are kept under: an export's own, `.LEAK` off a quarantined one. */
export function docKey(name) {
  return String(name || "").replace(/\.leak$/i, "");
}
/** …and a PDF's with no export: "pdf:" and its name (as the reader writes names out). */
export function pdfKey(name) {
  return "pdf:" + String(name || "");
}
export function isPdfKey(key) {
  return /^pdf:/.test(String(key || ""));
}

/** The store read from `Page Notes.json`'s text ({ format, docs } always; what cannot be read is left out). */
export function parseStore(text) {
  const out = empty();
  let raw = null;
  try { raw = JSON.parse(String(text || "")); } catch { return out; }
  if (!isObj(raw) || !isObj(raw.docs)) return out;
  for (const [name, pages] of Object.entries(raw.docs)) {
    if (!name || !isObj(pages)) continue;
    const kept = {};
    for (const [p, v] of Object.entries(pages)) {
      const n = pageNo(p);
      const t = cleanText(isObj(v) ? v.text : typeof v === "string" ? v : "");
      if (!n || !t) continue;
      const at = isObj(v) && Number.isFinite(v.at) && v.at > 0 ? v.at : 0;
      kept[n] = at ? { text: t, at } : { text: t };
    }
    if (Object.keys(kept).length) out.docs[name] = kept;
  }
  return out;
}

/** The file's text for a store, the documents and pages in order so the file reads the same for the same notes. */
export function storeText(store) {
  const s = parseStore(JSON.stringify(store || {}));
  const docs = {};
  for (const name of Object.keys(s.docs).sort()) {
    docs[name] = {};
    for (const p of Object.keys(s.docs[name]).map(Number).sort((a, b) => a - b)) docs[name][p] = s.docs[name][p];
  }
  return JSON.stringify({ format: FORMAT, docs }, null, 1) + "\n";
}

/** Whether the store holds no note (no file is kept for one that does not). */
export function isEmpty(store) {
  return !store || !isObj(store.docs) || !Object.keys(store.docs).length;
}

/** The note on `page` of `doc` ({ text, at }), or null. */
export function noteOf(store, doc, page) {
  const d = store && store.docs && store.docs[doc];
  const n = pageNo(page);
  return d && n && d[n] ? d[n] : null;
}

/**
 * The store with `text` as the note on `page` of `doc`; empty text takes the
 * note off. A new store: the one handed in is not changed.
 */
export function withNote(store, doc, page, text, at = 0) {
  const n = pageNo(page);
  if (!doc || !n) throw new Error("a note needs a document and a page");
  const out = { format: FORMAT, docs: { ...(store && store.docs) } };
  const d = { ...(out.docs[doc] || {}) };
  const t = cleanText(text);
  if (t) d[n] = at > 0 ? { text: t, at } : { text: t };
  else delete d[n];
  if (Object.keys(d).length) out.docs[doc] = d;
  else delete out.docs[doc];
  return out;
}

/** How many notes the store holds. */
export function count(store) {
  let n = 0;
  if (store && isObj(store.docs)) for (const d of Object.values(store.docs)) n += Object.keys(d).length;
  return n;
}

/** The pages of `doc` that carry a note. */
export function pagesWith(store, doc) {
  const d = store && store.docs && store.docs[doc];
  return new Set(d ? Object.keys(d).map(Number) : []);
}

/**
 * Every note as [{ doc, page, text, at }]: the documents in `order` (their
 * keys, as the folder lists them) first, the rest after by name, and each
 * document's by page.
 */
export function list(store, order = []) {
  const docs = store && isObj(store.docs) ? Object.keys(store.docs) : [];
  const rank = new Map();
  order.forEach((k, i) => { if (!rank.has(k)) rank.set(k, i); });
  docs.sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a) : Infinity, rb = rank.has(b) ? rank.get(b) : Infinity;
    return ra !== rb ? ra - rb : a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  });
  const out = [];
  for (const doc of docs) {
    for (const p of Object.keys(store.docs[doc]).map(Number).sort((a, b) => a - b)) {
      const v = store.docs[doc][p];
      out.push({ doc, page: p, text: v.text, at: v.at || 0 });
    }
  }
  return out;
}

/** A document's name as a list heads it: no ".txt" or ".pdf", no "pdf:". */
export function docLabel(key) {
  return String(key || "").replace(/^pdf:/, "").replace(/\.leak$/i, "").replace(/\.(txt|pdf)$/i, "");
}

/** A note on one line, for a row that shows only its start. */
export function oneLine(text, max = 0) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  return max > 0 && t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

/**
 * The list as text to paste: under PAGE NOTES, each document's name, then
 * "p. 4: the note" a line each (a note's further lines under it, set in).
 * `labelOf(key)` names a document; "" where there is no note.
 */
export function listText(notes, labelOf = docLabel) {
  if (!notes || !notes.length) return "";
  const out = [SECTION_LABEL];
  let last = null;
  for (const n of notes) {
    if (n.doc !== last) { out.push("", labelOf(n.doc)); last = n.doc; }
    const lines = String(n.text).split("\n");
    out.push(`p. ${n.page}: ${lines[0]}`);
    for (const l of lines.slice(1)) out.push(l ? "    " + l : "");
  }
  out.push("");
  return out.join("\n");
}
