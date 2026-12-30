// cited-pages.js — the pages of a case folder's PDFs that OTHER documents cite
// (text-reader.js, "CITED PAGES"; pdf-edit.js setCitedBranchInBytes).
//
// The owner (2026-12-12): "add bookmarks in PDFs to pages that are cross
// listed on other PDFs. So for instance on a separate statement, it would add
// bookmarks to the evidence wherever the evidence falls to any page that got
// cited. … And then in PDF+ there would be a way for me to manually match the
// cite format to the pdf", and of who writes a matched cite's bookmarks:
// "PDF+ writing them is preferable I think, because it is faster".
//
// PDF-Linker's full run reads the separate statements and briefs for record
// cites ("Marsh Decl., ¶ 5", "Ex. 3, p. 12", "Okafor Depo. 45:3-10"), places
// the ones it can, writes each PDF's `Cited` bookmark branch, and lists every
// cite, with what it knows of every PDF's pages, in `Cited Pages.json` in the
// do-not-share subfolder (a cite names real people). The reader shows the
// ones it could not place, a source at a time; the operator matches a source
// to a PDF, and the reader writes that PDF's branch at once and keeps the
// match in `Cite Matches.json` beside the list, which every later run reads.
//
// PDF-Linker never writes the matches and the reader never writes the list.
// `locate` and `citedBranch` are ports of pdf_linker.py's `_xr_locate` and
// `_xr_branch`: the two programs must put the same cite on the same page under
// the same title, or a run after a match rewrites the PDF. Change them, the
// two files' shapes and BRANCH only together.

export const CITED_FILE = "Cited Pages.json";
export const MATCHES_FILE = "Cite Matches.json";
export const FORMAT = 1;
export const BRANCH = "Cited";
export const TITLE_LABELS = 12;

/** The store PDF-Linker wrote, or null where `text` is not one this build reads. */
export function parseStore(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (!data || typeof data !== "object" || data.format !== FORMAT) return null;
  if (!data.files || typeof data.files !== "object" || !Array.isArray(data.cites)) return null;
  return data;
}
/** { key: match } from `Cite Matches.json`'s text ({} where there is none). */
export function parseMatches(text) {
  try {
    const data = JSON.parse(text);
    return data && data.matches && typeof data.matches === "object" ? data.matches : {};
  } catch { return {}; }
}
/**
 * What PDFs of the list have been renamed since it was written, kept beside
 * the matches ({ listed name: name now }; PDF-Linker reads `matches` alone).
 */
export function parseRenamed(text) {
  try {
    const data = JSON.parse(text);
    return data && data.renamed && typeof data.renamed === "object" ? data.renamed : {};
  } catch { return {}; }
}
export function matchesText(matches, renamed = {}) {
  return JSON.stringify({ format: FORMAT, matches, ...(Object.keys(renamed).length ? { renamed } : {}) }, null, 1) + "\n";
}

export function exhibitRange(info, ident, lo, hi) {
  const all = info.exhibits || {};
  const covers = (all[String(ident)] || []).filter((p) => p >= lo && p <= hi);
  if (covers.length !== 1) return null;
  const cover = covers[0];
  let end = hi;
  for (const ps of Object.values(all)) for (const p of ps) if (p > cover && p <= hi && p - 1 < end) end = p - 1;
  return [cover, end];
}
function pageIn(info, lo, hi, n, numbering, skipFirst) {
  const printed = info.printed || [];
  const top = Math.min(hi, printed.length - 1);
  if (numbering === "printed" || numbering === "auto") {
    const hits = [];
    let any = false;
    for (let p = lo; p <= top; p++) {
      const here = printed[p] || [];
      if (here.length) any = true;
      if (here.includes(n)) hits.push(p);
    }
    if (hits.length === 1) return hits[0];
    if (numbering === "printed" || hits.length || any) return null;
  }
  const page = lo + (skipFirst ? 1 : 0) + n - 1;
  return page >= lo && page <= hi ? page : null;
}
/**
 * The 0-based page `cite` falls on in a file, or null where it cannot be
 * placed. `info` is the file's entry in the store; `rng` is where the source
 * stands there: { start, end (0-based, inclusive), numbering ("auto",
 * "printed", "count"), exhibit (the range IS the cited exhibit), cover (false
 * where that exhibit has no cover sheet) }.
 */
export function locate(info, rng, cite) {
  let lo = Math.max(0, Number(rng.start) || 0);
  let hi = Math.min(rng.end == null ? info.pages - 1 : Number(rng.end), info.pages - 1);
  if (lo > hi) return null;
  const numbering = rng.numbering || "auto";
  let isExhibit = !!rng.exhibit;
  if (cite.exhibit != null && !isExhibit) {
    const got = exhibitRange(info, cite.exhibit, lo, hi);
    if (!got) return null;
    [lo, hi] = got;
    isExhibit = true;
  }
  if (cite.kind === "exhibit") return lo;
  if (cite.kind === "para") {
    let best = null;
    for (const [page, num] of info.paragraphs || []) {
      if (page < lo || page > hi || num > cite.n) continue;
      if (!best || num > best[1] || (num === best[1] && page >= best[0])) best = [page, num];
    }
    return best ? best[0] : null;
  }
  return pageIn(info, lo, hi, cite.n, numbering, isExhibit && rng.cover !== false);
}

/** How a bookmark names the cited place: "p. 45", "¶ 5", "Ex. 3", "Ex. 3, p. 12". */
export function locatorText(cite) {
  const ex = cite.exhibit != null ? `Ex. ${cite.exhibit}` : "";
  if (cite.kind === "exhibit") return ex;
  const loc = (cite.kind === "para" ? "¶ " : "p. ") + cite.n;
  return ex ? `${ex}, ${loc}` : loc;
}
export function joinLabels(labels) {
  const shown = labels.slice(0, TITLE_LABELS);
  const heads = new Set(shown.filter((l) => l.includes(" ")).map((l) => l.split(" ", 1)[0]));
  let text;
  if (heads.size === 1 && shown.every((l) => l.includes(" "))) {
    const head = [...heads][0];
    text = head + " " + shown.map((l) => l.slice(l.indexOf(" ") + 1)).join(", ");
  } else text = shown.join(", ");
  return text + (labels.length > shown.length ? ", …" : "");
}
const stemOf = (name) => String(name).replace(/\.[^.\\/]*$/, "");
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/**
 * The `Cited` branch for `fileName` as rows of [level, title, 1-based page],
 * or [] where no placed cite lands in it.
 */
export function citedBranch(cites, fileName) {
  const byFrom = new Map();
  for (const c of cites) {
    if (!c.to || c.to.file !== fileName) continue;
    if (!byFrom.has(c.from)) byFrom.set(c.from, new Map());
    const entry = byFrom.get(c.from);
    const loc = locatorText(c);
    const k = c.to.page + "\u0000" + loc;
    if (!entry.has(k)) entry.set(k, { page: c.to.page, loc, labels: [] });
    const e = entry.get(k);
    if (c.label && !e.labels.includes(c.label)) e.labels.push(c.label);
  }
  if (!byFrom.size) return [];
  const rows = [];
  // Python sorts these by code point; so does this.
  for (const src of [...byFrom.keys()].sort(cmp)) {
    const entries = [...byFrom.get(src).values()].sort((a, b) => a.page - b.page || cmp(a.loc, b.loc));
    rows.push([2, stemOf(src), entries[0].page + 1]);
    for (const e of entries) rows.push([3, e.loc + (e.labels.length ? ` (${joinLabels(e.labels)})` : ""), e.page + 1]);
  }
  const first = Math.min(...rows.map((r) => r[2]));
  return [[1, BRANCH, first], ...rows];
}

/** The keys a match for `cite` may be kept under, the exhibit's own first. */
export function matchKeys(cite) {
  const keys = [];
  if (cite.exhibit != null) keys.push(cite.key + "#" + cite.exhibit);
  keys.push(cite.key);
  return keys;
}
export function matchRange(match, files) {
  const info = match && files[match.file];
  if (!info) return null;
  const start = Math.max(1, parseInt(match.start, 10) || 1);
  const end = parseInt(match.end, 10) || info.pages;
  return { file: match.file, rng: { start: start - 1, end: end - 1, numbering: match.numbering || "auto", exhibit: !!match.exhibit, cover: match.cover !== false } };
}
/**
 * The store's cites as the matches leave them: a cite a match speaks for is
 * placed by it (or left unplaced where the match cannot place it), as
 * PDF-Linker's next run will; every other cite stays where the run put it. A
 * cite the run placed by a match that is gone is unplaced again.
 */
export function withMatches(store, matches) {
  return store.cites.map((c) => {
    const key = matchKeys(c).find((k) => Object.prototype.hasOwnProperty.call(matches, k));
    if (!key) return c.to && c.to.how === "match" ? { ...c, to: null } : c;
    const got = matchRange(matches[key], store.files);
    if (!got) return { ...c, to: null };
    const rng = key.includes("#") ? { ...got.rng, exhibit: true } : got.rng;
    const page = locate(store.files[got.file], rng, c);
    return { ...c, to: page == null ? null : { file: got.file, page, how: "match" } };
  });
}
/**
 * The unplaced cites as the things to match, most cited first: { key, name
 * (how the cites name it), exhibit (the key is one exhibit's), count,
 * examples (cites as written), labels (who cites it) }. A source nothing
 * places is one group; where the source itself is placed (a match, or another
 * cite of it found its page) the group is the one exhibit that was not.
 */
export function openGroups(cites, matches = {}) {
  const sourcePlaced = new Set();
  for (const c of cites) if (c.to) sourcePlaced.add(c.key);
  const groups = new Map();
  for (const c of cites) {
    if (c.to) continue;
    const known = sourcePlaced.has(c.key) || Object.prototype.hasOwnProperty.call(matches, c.key);
    const perExhibit = c.exhibit != null && known;
    const key = perExhibit ? c.key + "#" + c.exhibit : c.key;
    if (!groups.has(key)) {
      groups.set(key, { key, name: c.key === "ex" ? (perExhibit ? `Ex. ${c.exhibit}` : "Ex. (exhibits cited with no declaration)") : c.source + (perExhibit ? `, Ex. ${c.exhibit}` : ""), exhibit: perExhibit, count: 0, examples: [], labels: [] });
    }
    const g = groups.get(key);
    g.count += 1;
    if (c.raw && g.examples.length < 3 && !g.examples.includes(c.raw)) g.examples.push(c.raw);
    if (c.label && g.labels.length < 6 && !g.labels.includes(c.label)) g.labels.push(c.label);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || cmp(a.key, b.key));
}
/** The files whose branch differs between two readings of the cites. */
export function filesChanged(before, after, files) {
  return Object.keys(files).filter((name) => JSON.stringify(citedBranch(before, name)) !== JSON.stringify(citedBranch(after, name)));
}
