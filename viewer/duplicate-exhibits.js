// duplicate-exhibits.js — the same document attached to several declarations
// (text-reader.js, "DUPLICATE EXHIBITS").
//
// The owner (2026-12-13), of a list of ideas "still without generative AI":
// "Duplicate exhibit finder. Flag when the same document is attached to
// several declarations, so you read it once."
//
// Rules over the text, no model. Every export of the case folder is cut into
// its exhibits at the pages that carry an exhibit label alone on a line
// ("EXHIBIT A", `Exhibit "3"`, "EXHIBIT 4 - Lease"), and each exhibit's words
// are turned into a set of four-word runs. Two exhibits are the same document
// where most of those runs are in both; one is part of the other where most
// of the shorter one's runs are in the longer. The exports are the
// pseudonymized text, and PDF-Linker gives one name one stand-in through the
// whole folder, so two copies of a paper read alike here as they do on paper.
//
// What it cannot see, and says: an exhibit with no text (a photograph, a page
// marked DID NOT OCR) is compared with nothing; a cover the label rule does
// not read starts no exhibit; and two papers filled in on one printed form
// share its printed words, which is why every row says how much is the same
// rather than calling the pair identical. Two papers that say they are
// different papers (a caption's party or set, a running footer's title) are
// never paired, however alike their words (identityOf, namesDiffer).

/** The fewest four-word runs an exhibit needs to be compared at all. */
export const MIN_RUNS = 30;
/** Two exhibits are one document from this share of their runs (both ways). */
export const SAME = 0.6;
/** …and one is part of the other from this share of the SHORTER one's runs. */
export const PART = 0.6;
/** A run in more exhibits than this is boilerplate: it nominates no pair. */
const COMMON = 40;
const RUN = 4;

// A pleading gutter number the export writes before a numbered line.
const GUTTER_RE = /^ {0,2}\d{1,2}(?: {2,}|$)/;
const QUOTES = "[\"'`´‘’‚‛“”„‟′″]";
// The label alone on its line: the identifier one to three digits or one or
// two capitals, then at most a separator and a short description. A sentence
// ("Exhibit 3 hereto is a true and correct copy") is not one.
const COVER_RE = new RegExp(
  "^(?:EXHIBIT|Exhibit|EX\\.|Ex\\.|EXH\\.|Exh\\.)\\s+(?:" + QUOTES + "\\s*)*(\\d{1,3}|[A-Z]{1,2})(?:\\s*" + QUOTES + ")*(?:\\s*[—–\\-:]\\s*.{1,40})?$",
);

/** The exhibit a line labels ("A", "12"), or null where it is not a label alone. */
export function coverIdent(line) {
  const body = String(line == null ? "" : line).replace(GUTTER_RE, "").trim();
  const m = body.length <= 70 ? body.match(COVER_RE) : null;
  return m ? m[1] : null;
}

/**
 * One export's exhibits: [{ ident, at (index of its first page in `pages`),
 * count, lines, pages (each page's lines) }]. `pages` is textdoc.parseExport's. An exhibit runs from
 * the first page that labels it to the page before another label's; the
 * label lines themselves are left out of `lines`, and the pages before the
 * first label are no exhibit.
 */
export function exhibitsOf(pages) {
  const out = [];
  let cur = null;
  (pages || []).forEach((p, i) => {
    const lines = (p && p.lines) || [];
    // The page's label is the first line that is one; that label's lines
    // (a banner repeated down the page too) are not the exhibit's text.
    let ident = null;
    for (const l of lines) { ident = coverIdent(l); if (ident != null) break; }
    const kept = ident == null ? lines : lines.filter((l) => coverIdent(l) !== ident);
    if (ident != null && (!cur || cur.ident !== ident)) {
      cur = { ident, at: i, count: 0, lines: [], pages: [] };
      out.push(cur);
    }
    if (!cur) return;
    cur.count += 1;
    cur.pages.push(kept);
    for (const l of kept) cur.lines.push(l);
  });
  return out;
}

function hashRun(words, i) {
  // FNV-1a over the run's words, a space between them.
  let h = 0x811c9dc5;
  for (let k = i; k < i + RUN; k++) {
    const w = words[k];
    for (let c = 0; c < w.length; c++) { h ^= w.charCodeAt(c); h = Math.imul(h, 0x01000193); }
    h ^= 32; h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
/** The set of four-word runs in `lines`, each as a number; gutter numbers left out. */
export function runsOf(lines) {
  const words = [];
  for (const l of lines || []) {
    const body = String(l == null ? "" : l).replace(GUTTER_RE, "").toLowerCase();
    const got = body.match(/[a-z0-9]+/g);
    if (got) for (const w of got) words.push(w);
  }
  const set = new Set();
  for (let i = 0; i + RUN <= words.length; i++) set.add(hashRun(words, i));
  return set;
}

// ---- What paper an exhibit is (its caption and running footer) ----------
//
// The owner (2026-12-16): two different plaintiffs' discovery responses were
// listed as one document; they "may be substantially identical besides the
// caption and the footer". The words alone cannot tell such papers apart,
// since the caption is a few lines of many pages. So a paper's own name for
// itself is read too, and two exhibits whose names differ are never the same
// document, however alike their words: the running footer (a line of words
// standing at the top or bottom of most of its pages, a pleading's title) and
// a discovery caption's PROPOUNDING PARTY, RESPONDING PARTY and SET NO.

// The colon is required: "Responding Party objects…" is a sentence.
const FIELD_RE = /^(propounding|responding|asking|answering)\s+part(?:y|ies)\s*:\s*(.*)$|^set\s+(?:no\.?|number|#)\s*:\s*(.*)$/i;
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const wordsOf = (s) => (String(s || "").toLowerCase().match(/[a-z0-9]+/g) || []);
const textWords = (s) => (String(s || "").toLowerCase().match(/[a-z]+/g) || []);

/**
 * { titles: [words of each running footer or header line], fields:
 * { propounding, responding, set } } for an exhibit from exhibitsOf.
 * A field or a title that is not there is left out.
 */
export function identityOf(ex) {
  const pages = (ex && ex.pages) || [];
  const fields = {};
  const lines = (ex && ex.lines) || [];
  for (let i = 0; i < lines.length && i < 200; i++) {
    const body = String(lines[i] || "").replace(GUTTER_RE, "").trim();
    const m = body.match(FIELD_RE);
    if (!m) continue;
    const key = m[1] ? (/^(propounding|asking)$/i.test(m[1]) ? "propounding" : "responding") : "set";
    if (fields[key] != null) continue;
    let val = (m[2] != null ? m[2] : m[3] || "").trim();
    if (!val) for (let k = i + 1; k < lines.length && k < i + 3; k++) { const nx = String(lines[k] || "").replace(GUTTER_RE, "").trim(); if (nx) { if (!FIELD_RE.test(nx)) val = nx; break; } }
    let w = wordsOf(val);
    if (key === "set") w = w.map((x) => { const n = NUMBER_WORDS.indexOf(x); return n >= 0 ? String(n) : x.replace(/^0+(?=\d)/, ""); });
    if (w.length) fields[key] = w.join(" ");
  }
  // A running line: three or more words of letters (a page number, a Bates
  // stamp or "Page 3 of 9" is none) at the top two or bottom three lines of
  // at least half the exhibit's pages, two pages at the least.
  const seen = new Map();
  if (pages.length >= 2) {
    for (const pl of pages) {
      const filled = pl.map((l) => String(l || "").replace(GUTTER_RE, "").trim()).filter(Boolean);
      const edge = new Set(filled.slice(0, 2).concat(filled.slice(-3)).map((l) => textWords(l).join(" ")).filter((t) => t.split(" ").length >= 3));
      for (const t of edge) seen.set(t, (seen.get(t) || 0) + 1);
    }
  }
  const titles = [];
  for (const [t, n] of seen) if (n >= 2 && n * 2 >= pages.length) titles.push(t);
  return { titles, fields };
}

function editOne(a, b) {
  // Within one edit (a misread letter), for words of four letters or more.
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
/** Whether two lines of words say the same, a misread letter in a long word aside. */
export function sameWords(x, y) {
  const a = String(x).split(" ").filter(Boolean), b = String(y).split(" ").filter(Boolean);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !editOne(a[i], b[i])) return false;
  return true;
}
/**
 * Whether two exhibits name themselves differently: a caption field both
 * carry says something else, or both have running lines and none of one's
 * is the other's. Then they are different papers whatever their words.
 */
export function namesDiffer(p, q) {
  if (!p || !q) return false;
  for (const k of ["propounding", "responding", "set"]) {
    const a = p.fields && p.fields[k], b = q.fields && q.fields[k];
    if (a != null && b != null && !sameWords(a, b)) return true;
  }
  const A = p.titles || [], B = q.titles || [];
  if (A.length && B.length && !A.some((a) => B.some((b) => sameWords(a, b)))) return true;
  return false;
}

function shared(a, b) {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let n = 0;
  for (const h of small) if (big.has(h)) n++;
  return n;
}

/**
 * The duplicates among `items` ([{ runs: Set, idn (identityOf, optional), … }],
 * in the folder's order); two items whose names differ (namesDiffer) are
 * neither one document nor part of each other:
 *
 *   groups  [{ members: [item index, …], share }] — exhibits that are one
 *           document, the first in the folder's order first; `share` is the
 *           least any member has in common with that first one (0..1);
 *   parts   [{ part, whole, share }] — an exhibit most of which stands inside
 *           a longer one that is not in its group (an excerpt of it);
 *   blank   how many items had too little text to compare.
 */
export function compare(items) {
  const n = items.length;
  const ok = items.map((it) => it.runs && it.runs.size >= MIN_RUNS);
  // Which exhibits hold each run, to nominate pairs without trying them all.
  const owners = new Map();
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    for (const h of items[i].runs) {
      const o = owners.get(h);
      if (o) o.push(i); else owners.set(h, [i]);
    }
  }
  const pairs = new Set();
  for (const o of owners.values()) {
    if (o.length < 2 || o.length > COMMON) continue;
    for (let a = 0; a < o.length; a++) for (let b = a + 1; b < o.length; b++) pairs.add(o[a] * n + o[b]);
  }
  const parent = items.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const same = new Map(); // "a,b" -> share, the pairs that are one document
  const partial = [];
  for (const key of pairs) {
    const a = Math.floor(key / n), b = key % n;
    if (namesDiffer(items[a].idn, items[b].idn)) continue; // two papers that read alike
    const A = items[a].runs, B = items[b].runs;
    const both = shared(A, B);
    const jaccard = both / (A.size + B.size - both);
    if (jaccard >= SAME) {
      same.set(a + "," + b, jaccard);
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
      continue;
    }
    const inSmall = both / Math.min(A.size, B.size);
    if (inSmall >= PART) {
      const [part, whole] = A.size <= B.size ? [a, b] : [b, a];
      partial.push({ part, whole, share: inSmall });
    }
  }
  const byRoot = new Map();
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    const r = find(i);
    if (!byRoot.has(r)) byRoot.set(r, []);
    byRoot.get(r).push(i);
  }
  const groups = [];
  for (const members of byRoot.values()) {
    if (members.length < 2) continue;
    const first = members[0];
    let share = 1;
    for (const m of members.slice(1)) {
      let s = same.get(first + "," + m);
      if (s == null) { const both = shared(items[first].runs, items[m].runs); s = both / (items[first].runs.size + items[m].runs.size - both); }
      if (s < share) share = s;
    }
    groups.push({ members, share });
  }
  groups.sort((x, y) => x.members[0] - y.members[0]);
  const parts = partial
    .filter((p) => find(p.part) !== find(p.whole))
    .sort((x, y) => x.whole - y.whole || x.part - y.part);
  return { groups, parts, blank: ok.filter((v) => !v).length };
}

/** "identical text" or "about 87% the same": how a share is said. */
export function shareText(share) {
  if (share >= 0.995) return "identical text";
  return `about ${Math.round(share * 100)}% the same`;
}
/** "PDF p. 12" or "PDF pp. 12–20". */
export function pagesText(from, to) {
  if (from == null) return "";
  return to != null && to !== from ? `PDF pp. ${from}–${to}` : `PDF p. ${from}`;
}
/**
 * The list as text, for the clipboard: one block a document, the copy to
 * read first, then the ones that repeat it. `nameOf(item)` names an
 * exhibit's document.
 */
export function listText(items, result, nameOf) {
  const say = (i) => {
    const it = items[i];
    return `Ex. ${it.ident} to ${nameOf(it)}${it.from != null ? ` (${pagesText(it.from, it.to)})` : ""}`;
  };
  const out = [];
  for (const g of result.groups) {
    out.push(say(g.members[0]));
    for (const m of g.members.slice(1)) out.push(`  same as: ${say(m)}`);
    out.push(`  ${shareText(g.share)}`, "");
  }
  for (const p of result.parts) out.push(`${say(p.part)}`, `  is part of: ${say(p.whole)} (${Math.round(p.share * 100)}% of it is there)`, "");
  return out.join("\n").trimEnd() + (out.length ? "\n" : "");
}
