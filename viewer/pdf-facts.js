// pdf-facts.js — what placing a record cite needs to know of one PDF, read
// here where PDF-Linker's `Cited Pages.json` does not list it (text-reader.js,
// "PDFs THE LIST DOES NOT NAME"), and the list told of PDFs renamed since.
//
// The owner (2026-12-30): "Currently none of the declarations appear in the
// options of pdfs to link". Only a PDF the last full run listed, under the
// name it had then, was offered; one added or renamed since was left out.
//
// `readFacts` answers in the shape of a `files` entry (PDF-Linker's
// `_xr_file_info`), by simpler rules: no condensed transcripts, no OCR of its
// own. It has no `paraLast`, so nothing is flagged as past a last paragraph on
// this reading. PDF-Linker's next full run reads the PDF itself.
//
// Pure: no DOM.

import { autoRange, titleNames } from "./cite-check.js";
import { OPP_KEY, oppositionOf } from "./record-cites.js";

const EXHIBIT_RE = /^\W*(?:(?:PLAINTIFF|DEFENDANT|PETITIONER|RESPONDENT)\S{0,3}\s+)?(?:EXHIBIT|EXH?\.)\s*(?:NO\.?\s*)?["“”'‘’]*(\d{1,3}|[A-Z]{1,2})["“”'‘’]*\s*(?:$|[—–:-])/i;
const STAMP_RE = /^[\s\-–—]*(?:page\s+)?(\d{1,4})(?:\s+of\s+\d{1,4})?[\s\-–—]*$/i;
const PARA_RE = /^(\d{1,3})\.\s*["“(]?[A-Z]/;

/** A page's rows, top to bottom: { text, x, y }, `y` down from the top, a pleading's line numbers left out. */
export function rowsOf({ items, width, height }) {
  const words = items.filter((i) => /\S/.test(i.str));
  let left = Infinity;
  for (const w of words) left = Math.min(left, w.x);
  const gutter = words.filter((w) => /^\s*\d{1,2}\s*$/.test(w.str) && w.x < left + 40 && w.x < width * 0.2);
  const skip = new Set(gutter.length >= 8 ? gutter : []);
  const rows = [];
  for (const w of [...words].filter((x) => !skip.has(x)).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const tol = Math.max(2, (w.h || 10) * 0.4);
    let r = null;
    for (let i = rows.length - 1; i >= 0 && w.y - rows[i].y <= tol; i--) { r = rows[i]; break; }
    if (r) r.words.push(w); else rows.push({ y: w.y, words: [w] });
  }
  return rows.map((r) => {
    r.words.sort((a, b) => a.x - b.x);
    let text = "", end = null;
    for (const w of r.words) { text += (end != null && w.x - end > (w.h || 10) * 0.15 ? " " : "") + w.str; end = w.x + (w.w || 0); }
    return { text: text.replace(/\s+/g, " ").trim(), x: r.words[0].x, y: r.y / height };
  });
}
/**
 * `pages`: [{ items: [{ str, x, y (down from the top), w, h }], width, height }],
 * `outline`: [[level, title, 0-based page]].
 */
export function readFacts(pages, outline = []) {
  const sparse = []; // pages with next to no words: a cover sheet, or a picture
  const printed = [], paragraphs = [], paraTops = [], covers = {};
  let last = null;
  pages.forEach((page, p) => {
    const rows = rowsOf(page);
    if (rows.reduce((n, r) => n + r.text.length, 0) < 200) sparse.push(p);
    // The one number standing alone in the foot, else in the head.
    const lone = (rs) => { const got = rs.map((r) => STAMP_RE.exec(r.text)).filter(Boolean).map((m) => Number(m[1])); return got.length === 1 ? got : []; };
    const foot = lone(rows.filter((r) => r.y > 0.88));
    printed.push(foot.length ? foot : lone(rows.filter((r) => r.y < 0.12)));
    const cover = rows.map((r) => EXHIBIT_RE.exec(r.text)).find(Boolean);
    if (cover && !(covers[cover[1].toUpperCase()] || []).includes(p - 1)) last = null; // an exhibit counts its own
    // Paragraphs: three or more rising on a page, or the next in turn.
    const nums = rows.map((r) => PARA_RE.exec(r.text)).filter(Boolean).map((m) => Number(m[1])).filter((n) => n > 0);
    if (nums.length && nums.every((n, i) => !i || n > nums[i - 1]) && (nums.length >= 3 || nums[0] === (last || 0) + 1)) {
      paragraphs.push([p, nums[0]]);
      last = nums[nums.length - 1];
      paraTops.push([p, last]);
    }
    if (cover) (covers[cover[1].toUpperCase()] ||= []).push(p);
  });
  const exhibits = {};
  for (const [k, ps] of Object.entries(covers)) exhibits[k] = ps.filter((p, i) => !i || p !== ps[i - 1] + 1);
  return { pages: pages.length, printed, paragraphs, paraTops, exhibits, sparse, outline, readHere: true };
}

/**
 * The PDFs of the list renamed since it was written: { old: new }. A listed
 * name the folder no longer has is the one unlisted PDF of its very size, the
 * nearest in time where two are. `folder`: [{ name, size, mtime (ms) }].
 */
export function renamedFiles(files, folder) {
  const here = new Set(folder.map((f) => f.name));
  const fresh = folder.filter((f) => !Object.prototype.hasOwnProperty.call(files, f.name));
  const out = {};
  const taken = new Set();
  for (const [name, info] of Object.entries(files)) {
    if (here.has(name) || !info || !Array.isArray(info.stat)) continue;
    const [size, ns] = info.stat;
    let hits = fresh.filter((f) => f.size === size && !taken.has(f.name));
    if (hits.length > 1) hits = hits.filter((f) => Math.abs(f.mtime - ns / 1e6) < 2000);
    if (hits.length === 1) { out[name] = hits[0].name; taken.add(hits[0].name); }
  }
  return out;
}
/** The kept renames (`parseRenamed`) that still speak for a list naming `files`: one a later run has caught up with goes. */
export function liveRenames(renamed, files) {
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  return Object.fromEntries(Object.entries(renamed).filter(([old, now]) => has(files, old) && typeof now === "string" && (!has(files, now) || has(renamed, now))));
}
/** `renamed` after `was` became `now`; `listed`: whether the list, under the names of today, holds `was`. */
export function noteRename(renamed, was, now, listed) {
  const out = { ...renamed };
  const first = Object.keys(out).find((k) => out[k] === was) ?? (listed ? was : null);
  if (first == null) return out;
  if (first === now) delete out[first]; else out[first] = now;
  return out;
}
/**
 * The matches a rename must leave behind: a source found by its PDF's NAME
 * ("Marsh Decl.pdf") would be lost with that name, so each of `keys` that led
 * to `was` and no longer leads to `now` is matched to it. Not where the new
 * name is another declaration's or deposition's own: the old one was wrong.
 */
export function pinnedByRename(keys, files, matches, was, now) {
  const out = {};
  const after = Object.fromEntries(Object.entries(files).map(([n, i]) => [n === was ? now : n, i]));
  const stem = now.replace(/\.pdf$/i, "");
  const naming = /\b(?:declaration|decl|dec|deposition|depo|dep|transcript)\b/i.test(stem.replace(/_/g, " "));
  for (const key of new Set(keys)) {
    if (key === OPP_KEY && !matches[key] && oppositionOf(files) === was && oppositionOf(after) !== now) out[key] = { file: now, start: 1, numbering: "auto" };
    if (!/^(?:decl|depo)\|/.test(key) || Object.prototype.hasOwnProperty.call(matches, key)) continue;
    const src = autoRange(key, files);
    if (!src || src.file !== was || !titleNames(was.replace(/\.pdf$/i, ""), key)) continue;
    const then = autoRange(key, after);
    if ((then && then.file === now) || (naming && !titleNames(stem, key))) continue;
    out[key] = { file: now, start: 1, numbering: src.rng.numbering };
  }
  return out;
}
/** Whether two readings are of one PDF: its pages, and every bookmark's words. */
export function sameDocument(a, b) {
  const titles = (i) => (i.outline || []).map((e) => e[1]).join("\n");
  return a.pages === b.pages && !!titles(a) && titles(a) === titles(b);
}
/** The list and the matches with the renamed PDFs under the names they have now. */
export function withNewNames(store, matches, names) {
  const now = (n) => (Object.prototype.hasOwnProperty.call(names, n) ? names[n] : n);
  return {
    store: {
      ...store,
      files: Object.fromEntries(Object.entries(store.files).map(([n, info]) => [now(n), info])),
      cites: store.cites.map((c) => ({ ...c, from: now(c.from), to: c.to ? { ...c.to, file: now(c.to.file) } : c.to })),
    },
    matches: Object.fromEntries(Object.entries(matches).map(([k, m]) => [k, m && m.file ? { ...m, file: now(m.file) } : m])),
  };
}
