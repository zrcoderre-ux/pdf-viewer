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
// rather than calling the pair identical.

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
 * count, lines }]. `pages` is textdoc.parseExport's. An exhibit runs from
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
      cur = { ident, at: i, count: 0, lines: [] };
      out.push(cur);
    }
    if (!cur) return;
    cur.count += 1;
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

function shared(a, b) {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let n = 0;
  for (const h of small) if (big.has(h)) n++;
  return n;
}

/**
 * The duplicates among `items` ([{ runs: Set, … }], in the folder's order):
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
