// text-diff.js
//
// Compare two documents' words: what the second lacks of the first and what
// it has that the first does not. Pure (no DOM), shared by Side by side's
// Compare (split-view.js), which hands it each viewer's pages as the text
// layer reads them (compare-marks.js) and paints what comes back.
//
// WORDS, NOT LINES. Two versions of a proposed order break their lines and
// pages in different places, so the unit is the word and every run of blank
// is one separator: text that only moved to the next line or page is the
// same text. For the same reason a word hyphenated at a line's end is read
// whole ("judg-" / "ment" is "judgment"), a hyphen inside a word is not part
// of what is compared ("well-known" hyphenated at the line end or not), and
// typographic quotes, dashes and ligatures compare as their plain forms.
// Capitals DO count: "Plaintiff" to "plaintiff" is a change.
//
// PAGE FURNITURE. Pleading paper numbers its lines 1-28 down the margin and
// carries a footer on every page. When the text moves down a line, every
// margin number after it stands between different words, and a page footer
// falls mid-sentence somewhere else: hundreds of differences that are none.
// `furniture()` reads them off where they stand (a column of small whole
// numbers in the left margin; a line in the top or bottom margin that is a
// page number, or that most pages repeat) and they are left out of both
// sides. It is on by default and can be switched off, in which case
// everything on the page is compared.
//
// THE DIFF. Patience first (Bram Cohen's): the words that stand exactly once
// in each side are matched in their longest common order, which splits two
// long documents into short stretches in a pass or two, and each stretch
// small enough is then solved exactly (longest common subsequence). A stretch
// too big for that with no word unique to both is reported whole, as removed
// and added: wrong only in being coarse, never in saying equal text differs.

const FOLD = { "‘": "'", "’": "'", "‚": "'", "‛": "'", "“": '"', "”": '"', "„": '"', "–": "-", "—": "-", "−": "-", "‐": "-", "‑": "-", "­": "" };
const WORD_RE = /[\p{L}\p{N}]+(?:[.'’‘\-‐‑][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
const IS_WORD = /[\p{L}\p{N}]/u;
const PAGE_NO_RE = /^(?:page\s*)?[-–—\s]*\d+[-–—\s]*(?:of\s*\d+)?$/i;

/** The exact solver's ceiling, in cells (a side's words times the other's). */
const DP_MAX = 2_000_000;
/** A stretch shorter than this on either side is solved exactly, with no anchors looked for. */
const ANCHOR_MIN = 12;
/** Edits this few equal words apart are one change to step through. */
const GROUP_GAP = 2;

/** What a word is compared as. */
export function wordKey(text) {
  let out = "";
  for (const ch of String(text).normalize("NFKC")) out += ch in FOLD ? FOLD[ch] : ch;
  return IS_WORD.test(out) ? out.replace(/-/g, "") : out;
}

// ── page furniture ───────────────────────────────────────────────────────────

/**
 * The pieces of each page that are its furniture: margin line numbers and
 * running headers and footers. `pages` is [{ w, h, raw, pieces: [{ s, e, x,
 * y, w, h }] }], a piece being a run of the page's text (raw[s:e]) and where
 * it stands on the page, in the page's own pixels. Returns one Set of piece
 * indexes per page.
 */
export function furniture(pages) {
  const out = pages.map(() => new Set());
  const bandLines = [];   // [{ page, idx: [piece…], text, norm }]
  pages.forEach((pg, p) => {
    const W = pg.w || 0, H = pg.h || 0;
    if (!W || !H || !pg.pieces) return;
    const text = (pc) => pg.raw.slice(pc.s, pc.e).trim();
    // The numbered margin: whole numbers of one or two digits, by themselves,
    // in the left eighth of the page, and enough of them to be a column.
    const nums = [];
    pg.pieces.forEach((pc, i) => {
      if (/^\d{1,2}$/.test(text(pc)) && pc.x + pc.w <= W * 0.125) nums.push(i);
    });
    if (nums.length >= 8) for (const i of nums) out[p].add(i);
    // The top and bottom margins, a line at a time.
    const band = [];
    pg.pieces.forEach((pc, i) => {
      if (!text(pc) || out[p].has(i)) return;
      const mid = pc.y + pc.h / 2;
      if (mid > H * 0.915 || mid < H * 0.06) band.push(i);
    });
    band.sort((a, b) => pg.pieces[a].y - pg.pieces[b].y || pg.pieces[a].x - pg.pieces[b].x);
    let line = null;
    for (const i of band) {
      const pc = pg.pieces[i];
      const mid = pc.y + pc.h / 2;
      if (line && Math.abs(mid - line.mid) <= Math.max(pc.h, line.h) * 0.5) line.idx.push(i);
      else { line = { page: p, idx: [i], mid, h: pc.h }; bandLines.push(line); }
    }
  });
  const seen = new Map();   // a line with its digits blanked → the pages that carry it
  for (const line of bandLines) {
    const pg = pages[line.page];
    line.idx.sort((a, b) => pg.pieces[a].x - pg.pieces[b].x);
    line.text = line.idx.map((i) => pg.raw.slice(pg.pieces[i].s, pg.pieces[i].e).trim()).join(" ").replace(/\s+/g, " ");
    line.norm = line.text.toLowerCase().replace(/\d+/g, "#");
    if (!seen.has(line.norm)) seen.set(line.norm, new Set());
    seen.get(line.norm).add(line.page);
  }
  const need = Math.max(2, Math.ceil(pages.length / 2));
  for (const line of bandLines) {
    if (PAGE_NO_RE.test(line.text) || seen.get(line.norm).size >= need) for (const i of line.idx) out[line.page].add(i);
  }
  return out;
}

// ── words ────────────────────────────────────────────────────────────────────

/**
 * A document's words in reading order: [{ key, pn, s, e, p }], `key` what the
 * word is compared as, raw[s:e] of page `pn` where it stands, `p` the page's
 * index in `pages`. Pieces in `skip` (furniture's answer) are left out.
 */
export function wordsOf(pages, skip = null) {
  const out = [];
  pages.forEach((pg, p) => {
    const raw = pg.raw || "";
    const pieces = pg.pieces && pg.pieces.length ? pg.pieces : [{ s: 0, e: raw.length, x: 0, y: 0, w: 0, h: 0, whole: true }];
    let prev = null;   // the piece the last word came from
    pieces.forEach((pc, i) => {
      if (skip && skip[p] && skip[p].has(i)) return;
      const text = raw.slice(pc.s, pc.e);
      WORD_RE.lastIndex = 0;
      let m, first = true;
      while ((m = WORD_RE.exec(text))) {
        const tok = { key: wordKey(m[0]), pn: pg.pn, s: pc.s + m.index, e: pc.s + m.index + m[0].length, p, word: IS_WORD.test(m[0]) };
        const last = out.length ? out[out.length - 1] : null;
        if (first && last && last.p === p && prev && prev !== pc) {
          const between = raw.slice(last.e, tok.s);
          const lower = pc.y > prev.y + Math.max(prev.h, pc.h) * 0.5;
          // A word a font change cut in two pieces is one word: nothing
          // between them in the text, and the second standing where the
          // first ends.
          if (!between && !lower && last.word && tok.word && last.e === prev.e && pc.x - (prev.x + prev.w) < Math.max(prev.h, pc.h) * 0.25) {
            last.key = wordKey(raw.slice(last.s, tok.e));
            last.e = tok.e;
            first = false;
            continue;
          }
          dehyphenate(out, tok, raw, lower || /\n/.test(between));
        } else if (last && last.p === p) {
          dehyphenate(out, tok, raw, /\n/.test(raw.slice(last.e, tok.s)));
        }
        first = false;
        if (tok.key) out.push(tok);
      }
      prev = pc;
    });
  });
  return out;
}

// "judg-" at a line's end and "ment" opening the next are "judgment": the
// hyphen and the second half are folded into the first, and `tok` is marked
// spent (key null) so its caller drops it.
function dehyphenate(out, tok, raw, broken) {
  if (!broken || !tok.word || out.length < 2) return;
  const hy = out[out.length - 1], head = out[out.length - 2];
  if (hy.key !== "-" || !head.word || head.p !== tok.p || head.e !== hy.s) return;
  if (!/^\p{Ll}/u.test(raw.slice(tok.s, tok.e))) return;
  out.pop();
  head.key = wordKey(raw.slice(head.s, head.e) + raw.slice(tok.s, tok.e));
  head.e = tok.e;
  tok.key = null;
}

// ── the diff ─────────────────────────────────────────────────────────────────

/**
 * The matched pairs of two sequences of comparable values, as [[i, j]…] in
 * rising order: a[i] === b[j], and no two pairs cross.
 */
export function matchSequences(a, b) {
  // Words as small integers: one Map lookup each here, none after.
  const ids = new Map();
  const idOf = (k) => { let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
  const A = Int32Array.from(a, idOf), B = Int32Array.from(b, idOf);
  const pairs = [];
  const stack = [[0, A.length, 0, B.length]];
  while (stack.length) {
    let [a0, a1, b0, b1] = stack.pop();
    while (a0 < a1 && b0 < b1 && A[a0] === B[b0]) { pairs.push([a0++, b0++]); }
    const tail = [];
    while (a0 < a1 && b0 < b1 && A[a1 - 1] === B[b1 - 1]) { tail.push([--a1, --b1]); }
    if (a0 < a1 && b0 < b1) {
      // Anchors first, even where the exact solver could take the stretch:
      // the longest common subsequence of two paragraphs that changed places
      // threads through every "the" and "of" they share, where the anchors
      // keep one paragraph whole and report the other moved.
      const anchors = Math.min(a1 - a0, b1 - b0) >= ANCHOR_MIN ? uniqueAnchors(A, B, a0, a1, b0, b1) : [];
      {
        if (anchors.length) {
          // The stretches between the anchors, pushed last first so they are
          // taken in order; an anchor is the first word of the stretch after
          // it, where the leading run of equal words picks it up. The tail
          // found above belongs after all of them.
          const cuts = [[a0, b0], ...anchors, [a1, b1]];
          if (tail.length) stack.push([tail[tail.length - 1][0], tail[0][0] + 1, tail[tail.length - 1][1], tail[0][1] + 1]);
          for (let k = cuts.length - 2; k >= 0; k--) stack.push([cuts[k][0], cuts[k + 1][0], cuts[k][1], cuts[k + 1][1]]);
          continue;
        }
        // No word of this stretch stands once in both: solved exactly where
        // it is small enough, else reported whole.
        if ((a1 - a0) * (b1 - b0) <= DP_MAX) lcs(A, B, a0, a1, b0, b1, pairs);
      }
    }
    for (let k = tail.length - 1; k >= 0; k--) pairs.push(tail[k]);
  }
  // The stretches were taken in order, each one's pairs rising.
  return pairs;
}

function lcs(A, B, a0, a1, b0, b1, pairs) {
  const n = a1 - a0, m = b1 - b0, w = m + 1;
  const T = Math.min(n, m) < 65535 ? new Uint16Array((n + 1) * w) : new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    const ai = A[a0 + i], row = i * w, below = row + w;
    for (let j = m - 1; j >= 0; j--) {
      T[row + j] = ai === B[b0 + j] ? T[below + j + 1] + 1 : Math.max(T[below + j], T[row + j + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[a0 + i] === B[b0 + j]) { pairs.push([a0 + i, b0 + j]); i++; j++; }
    else if (T[(i + 1) * w + j] >= T[i * w + j + 1]) i++;
    else j++;
  }
}

// The words standing exactly once in each stretch, in their longest common
// order (patience sorting over their places in b).
function uniqueAnchors(A, B, a0, a1, b0, b1) {
  const count = new Map();   // id → [times in a, times in b, place in a, place in b]
  for (let i = a0; i < a1; i++) { const c = count.get(A[i]); if (c) c[0]++; else count.set(A[i], [1, 0, i, -1]); }
  for (let j = b0; j < b1; j++) { const c = count.get(B[j]); if (c) { c[1]++; c[3] = j; } }
  const cand = [];
  for (let i = a0; i < a1; i++) { const c = count.get(A[i]); if (c[0] === 1 && c[1] === 1) cand.push([i, c[3]]); }
  if (!cand.length) return cand;
  const tops = [], back = new Int32Array(cand.length).fill(-1);
  for (let k = 0; k < cand.length; k++) {
    let lo = 0, hi = tops.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cand[tops[mid]][1] < cand[k][1]) lo = mid + 1; else hi = mid; }
    if (lo > 0) back[k] = tops[lo - 1];
    tops[lo] = k;
  }
  const out = [];
  for (let k = tops[tops.length - 1]; k >= 0; k = back[k]) out.push(cand[k]);
  return out.reverse();
}

/** The edits between two sequences: [{ a0, a1, b0, b1 }], a[a0:a1] replaced by b[b0:b1]. */
export function editsOf(a, b) {
  let out = [];
  let i = 0, j = 0;
  for (const [x, y] of [...matchSequences(a, b), [a.length, b.length]]) {
    if (x > i || y > j) out.push({ a0: i, a1: x, b0: j, b1: y });
    i = x + 1; j = y + 1;
  }
  // A few equal words between two larger edits are a coincidence ("of the"
  // inside a rewritten sentence), not text that was kept: the edits round
  // them are one.
  const size = (e) => Math.max(e.a1 - e.a0, e.b1 - e.b0);
  for (let again = true; again;) {
    again = false;
    const next = [];
    for (const e of out) {
      const p = next[next.length - 1];
      if (p && e.a0 - p.a1 < Math.min(size(p), size(e))) { p.a1 = e.a1; p.b1 = e.b1; again = true; }
      else next.push({ ...e });
    }
    out = next;
  }
  // Words only put in, or only taken out, between text that repeats can be
  // cut at more than one place ("X. [A B. X.] A B" or "X. A B. [X. A B.]"):
  // the cut is moved to where a sentence starts.
  const ENDS = new Set([".", ";", ":", "?", "!"]);
  out.forEach((e, k) => {
    const ins = e.a0 === e.a1;
    if (!ins && e.b0 !== e.b1) return;
    const s = ins ? b : a;
    let lo = ins ? e.b0 : e.a0, hi = ins ? e.b1 : e.a1;
    const prevEnd = k ? (ins ? out[k - 1].b1 : out[k - 1].a1) : 0;
    const nextStart = k + 1 < out.length ? (ins ? out[k + 1].b0 : out[k + 1].a0) : s.length;
    while (lo > prevEnd && s[lo - 1] === s[hi - 1]) { lo--; hi--; }   // as far up as it goes
    let best = 0, bestScore = -1;
    for (let d = 0; ; d++) {
      const score = (lo + d === 0 || ENDS.has(s[lo + d - 1]) ? 2 : 0) + (ENDS.has(s[hi + d - 1]) ? 1 : 0);
      if (score >= bestScore) { best = d; bestScore = score; }
      if (hi + d >= nextStart || s[lo + d] !== s[hi + d]) break;
    }
    const move = lo + best - (ins ? e.b0 : e.a0);
    e.a0 += move; e.a1 += move; e.b0 += move; e.b1 += move;
  });
  return out;
}

// ── two documents ────────────────────────────────────────────────────────────

function textOf(pages, words, from, to) {
  let out = "";
  for (let k = from; k < to; k++) {
    const t = words[k], prev = k > from ? words[k - 1] : null;
    if (prev && !(prev.p === t.p && prev.e === t.s)) out += " ";
    out += pages[t.p].raw.slice(t.s, t.e).replace(/\s+/g, " ");
  }
  return out;
}
// Words that follow one another with only blank between are one stretch to paint.
function spansOf(pages, words, from, to) {
  const out = [];
  for (let k = from; k < to; k++) {
    const t = words[k], last = out[out.length - 1];
    if (last && last.p === t.p && !/\S/.test(pages[t.p].raw.slice(last.e, t.s))) last.e = t.e;
    else out.push({ pn: t.pn, p: t.p, s: t.s, e: t.e });
  }
  return out.map(({ pn, s, e }) => ({ pn, s, e }));
}
const CONTEXT = 6;

/**
 * Compare two documents. Each is its pages as compare-marks.js reads them:
 * [{ pn, raw, w, h, pieces }]. Returns
 *   changes  [{ kind: "removed" | "added" | "changed",
 *               a: { text, page, spans: [{ pn, s, e }], at: { pn, s, e } },
 *               b: the same for the second document,
 *               before, after }]
 *            `spans` is what to paint on that side (none on the side a
 *            change takes nothing from), `at` where to stand to see it, and
 *            `before`/`after` the words round it, for a list;
 *   stats    { removed, added, aWords, bWords, aSkipped, bSkipped }: words
 *            out and in, each side's count, and the furniture pieces left out.
 */
export function compareDocuments(pagesA, pagesB, { ignoreFurniture = true } = {}) {
  const skipA = ignoreFurniture ? furniture(pagesA) : null;
  const skipB = ignoreFurniture ? furniture(pagesB) : null;
  const A = wordsOf(pagesA, skipA), B = wordsOf(pagesB, skipB);
  const edits = editsOf(A.map((t) => t.key), B.map((t) => t.key));
  // Edits a word or two apart are one change: "the Court" to "this court" is
  // one thing to look at, not two.
  const groups = [];
  for (const e of edits) {
    const g = groups[groups.length - 1];
    if (g && e.a0 - g.a1 <= GROUP_GAP) { g.a1 = e.a1; g.b1 = e.b1; g.edits.push(e); }
    else groups.push({ a0: e.a0, a1: e.a1, b0: e.b0, b1: e.b1, edits: [e] });
  }
  const at = (words, k) => {
    const t = words[Math.min(k, words.length - 1)];
    return t ? { pn: t.pn, s: t.s, e: t.e } : null;
  };
  let removed = 0, added = 0;
  const changes = groups.map((g) => {
    const aSpans = [], bSpans = [];
    for (const e of g.edits) {
      aSpans.push(...spansOf(pagesA, A, e.a0, e.a1));
      bSpans.push(...spansOf(pagesB, B, e.b0, e.b1));
      for (let k = e.a0; k < e.a1; k++) if (A[k].word) removed++;
      for (let k = e.b0; k < e.b1; k++) if (B[k].word) added++;
    }
    const kind = !bSpans.length ? "removed" : !aSpans.length ? "added" : "changed";
    const ctx = kind === "added" ? [pagesB, B, g.b0, g.b1] : [pagesA, A, g.a0, g.a1];
    return {
      kind,
      a: { text: textOf(pagesA, A, g.a0, g.a1), page: (at(A, g.a0) || {}).pn || 0, spans: aSpans, at: at(A, g.a0) },
      b: { text: textOf(pagesB, B, g.b0, g.b1), page: (at(B, g.b0) || {}).pn || 0, spans: bSpans, at: at(B, g.b0) },
      before: textOf(ctx[0], ctx[1], Math.max(0, ctx[2] - CONTEXT), ctx[2]),
      after: textOf(ctx[0], ctx[1], ctx[3], Math.min(ctx[1].length, ctx[3] + CONTEXT)),
    };
  });
  const count = (skip) => (skip ? skip.reduce((n, s) => n + s.size, 0) : 0);
  return {
    changes,
    stats: {
      removed, added,
      aWords: A.reduce((n, t) => n + (t.word ? 1 : 0), 0), bWords: B.reduce((n, t) => n + (t.word ? 1 : 0), 0),
      aSkipped: count(skipA), bSkipped: count(skipB),
    },
  };
}
