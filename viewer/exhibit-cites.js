// exhibit-cites.js — which exhibit a page belongs to, and its page number
// (viewer.js, "Copy with citation").
//
// The owner (2026-12-30): "When copying from a declaration that attaches
// exhibits, the citation that I get from PDF+ should include both the
// declaration and the Exhibit and exhibit page number". So a passage copied
// from an exhibit is cited "(Marsh Decl., Ex. C, at p. 3.)", the house's form,
// where it used to get the last paragraph of the declaration before it.
//
// Read off the page as printed (its label, its page number) and the PDF's own
// bookmarks. See "Design Notes/Exhibit cites.md".
//
// Pure: no DOM.

const Q = "[\"'`´‘’“”″]";
const IDENT = "\\d{1,3}|[A-Z]{1,2}";
const LABEL_RE = new RegExp(
  `^(?:(?:PLAINTIFF|DEFENDANT|PETITIONER|RESPONDENT|Plaintiff|Defendant|Petitioner|Respondent)\\S{0,3}\\s+)?(?:EXHIBIT|Exhibit|EXH?\\.|Exh?\\.)\\s*(?:(?:NO|No)\\.?\\s*)?(?:${Q}\\s*)*(${IDENT})(?![A-Za-z0-9])(?:\\s*${Q})*(.*)$`);
const WORD_ALONE_RE = /^(?:EXHIBIT|Exhibit)(?:\s+(?:NO|No)\.?)?:?$/;
const IDENT_ALONE_RE = new RegExp(`^(?:${Q}\\s*)*(${IDENT})(?:\\s*${Q})*$`);
const STAMP_RE = /^[\s,;:—–-]*(?:(page|pg\.?|p\.)\s*)?0*(\d{1,4})(?:\s+of\s+\d{1,4})?$/i;
const SHORT_STAMP_RE = /^([A-Z]{1,2})\s*[-–]\s*0*(\d{1,4})$/;
const DESC_RE = /^\s*(?:[—–:-]\s*\S.{0,60}|to\s+(?:the\s+)?[A-Z].{0,60})$/;
const SENTENCE_RE = /\b(?:is|are|was|were|shows?|states?|hereto)\b/;
const DECLARES_RE = /\bI, ((?:[A-Z][\w.'’-]*,? ){1,5}[A-Z][\w.'’-]*),? (?:(?:hereby|do) )*(?:declare|state|certify|am|being)\b/;

const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();

/**
 * A page's words as segments [{ t, x0, x1, y0, y1 }] in reading order: pieces
 * ({ t, x, y, w, h }, in fractions of the page) on one line are joined, and
 * parted again where a wide gap stands between them.
 */
export function segmentsOf(pieces) {
  const rows = [];
  for (const p of pieces.filter((q) => q.t.trim() && q.h > 0).sort((a, b) => a.y - b.y)) {
    const mid = p.y + p.h / 2;
    let row = null;
    for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4 && !row; i--) if (Math.abs(rows[i].mid - mid) < 0.5 * Math.min(rows[i].h, p.h)) row = rows[i];
    if (row) row.at.push(p); else rows.push({ mid, h: p.h, at: [p] });
  }
  const out = [];
  for (const row of rows.sort((a, b) => a.mid - b.mid)) {
    let cur = null;
    for (const p of row.at.sort((a, b) => a.x - b.x)) {
      const gap = cur ? p.x - cur.x1 : 0;
      if (cur && gap < 2.2 * p.h) {
        cur.t += (gap > 0.12 * p.h ? " " : "") + p.t;
        cur.x1 = Math.max(cur.x1, p.x + p.w); cur.y0 = Math.min(cur.y0, p.y); cur.y1 = Math.max(cur.y1, p.y + p.h);
      } else out.push(cur = { t: p.t, x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.h });
    }
  }
  for (const s of out) s.t = squash(s.t).replace(/^E ?X ?H ?I ?B ?I ?T\b/, "EXHIBIT");
  return out;
}

/** The exhibit a line of its own labels, and the page number stamped with it: { ident, page, desc } or null. */
export function labelOf(line) {
  const m = squash(line).replace(/^[[(—–-]\s*|\s*[\])—–-]$/g, "").match(LABEL_RE);
  if (!m) return null;
  const rest = m[2].trimEnd();
  if (!rest) return { ident: m[1], page: null, desc: false };
  const st = rest.match(STAMP_RE);
  if (st) return { ident: m[1], page: Number(st[2]), desc: false, sub: !st[1] && /^\s?[-–]\s?\d+$/.test(rest) };
  return DESC_RE.test(rest) && !SENTENCE_RE.test(rest) ? { ident: m[1], page: null, desc: true } : null;
}

/**
 * What a page says of itself: { labels: [{ ident, sheet }], sheet (a cover
 * sheet: the label and little more), stamps: [{ ident, page }], declarant }.
 * `numbered`: pleading paper (its line numbers already left out of `segs`).
 */
export function readPage(segs, numbered = false) {
  const found = [], stamps = [];
  segs.forEach((s, i) => {
    let l = labelOf(s.t);
    if (!l && WORD_ALONE_RE.test(s.t)) {
      const below = segs.slice(i + 1, i + 6).find((b) => b.y0 >= s.y0 + 0.3 * (s.y1 - s.y0) && b.y0 - s.y1 < 3 * (s.y1 - s.y0) && b.x0 < s.x1 && b.x1 > s.x0);
      const id = below && below.t.match(IDENT_ALONE_RE);
      if (id) l = { ident: id[1], page: null, desc: false };
    }
    if (l) found.push({ ...l, y: (s.y0 + s.y1) / 2, len: s.t.length });
    else if (s.y1 < 0.12 || s.y0 > 0.85) { const m = s.t.match(SHORT_STAMP_RE); if (m) stamps.push({ ident: m[1], page: Number(m[2]) }); }
  });
  let chars = 0;
  for (const s of segs) if (s.y0 < 0.9) chars += s.t.length;
  const text = segs.map((s) => s.t).join(" ");
  const said = text.match(DECLARES_RE);
  const out = { labels: [], sheet: false, stamps, declarant: said ? surnameOf(said[1]) : "" };
  // Three exhibits named on one page is a list of them.
  if (new Set(found.map((l) => l.ident)).size > 2) return out;
  for (const l of found) {
    const alone = chars - l.len < 200;
    const sheet = alone && l.y > 0.15 && l.y < 0.8;
    if (!alone && l.y > 0.22 && l.y < 0.8) continue; // in the middle of a page of text
    if (!alone && l.desc && numbered) continue; // a declaration's own list of exhibits
    const ident = sheet && l.sub ? `${l.ident}-${l.page}` : l.ident;
    if (l.page != null && ident === l.ident) stamps.push({ ident, page: l.page });
    out.labels.push({ ident, sheet });
    if (sheet) out.sheet = true;
  }
  return out;
}

function surnameOf(name) {
  const ws = squash(name).replace(/,?\s*(?:Esq|Jr|Sr|M\.?D|Ph\.?D|II|III|IV)\.?$/i, "").replace(/,/g, "").split(" ").filter((w) => !/^[A-Z]\.?$/.test(w));
  const w = ws.length > 1 ? ws[ws.length - 1] : "";
  return /^[A-Z'’-]+$/.test(w) ? w.toLowerCase().replace(/(^|[-'’])[a-z]/g, (c) => c.toUpperCase()) : w;
}

/** A bookmark's meaning: { ident } for an exhibit, { other: true } for a paper of its own (a declaration, a proof of service), or null. */
function outlineMark(title) {
  const t = squash(title);
  const m = t.match(new RegExp(`^(?:EXHIBIT|Exhibit|EXH?\\.|Exh?\\.)\\s*(?:${Q}\\s*)*((?:${IDENT})(?:-\\d{1,3})?)(?![A-Za-z0-9])`));
  if (m) return { ident: m[1] };
  return /^(?:(?:supplemental|supp\.|reply|further)\s+)?(?:declaration|decl\.|affidavit)\s+of\b|^proof\s+of\s+service\b|^\[?proposed\]?\s+(?:order|judgment)\b/i.test(t) && t.length < 120 ? { other: true } : null;
}

// Where an identifier stands in its series: A < B < Z < AA, 2 < 10, A < A-1 < B.
const rank = (id) => { const [a, sub = 0] = id.split("-"); return (/^\d/.test(a) ? Number(a) : [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)) * 1000 + Number(sub); };

/**
 * The labels that are the filing's own exhibits, of `events` ({ page, ident,
 * w }, in page order): the heaviest run that never steps back, in one series
 * (numbers or letters). A contract behind Exhibit C has an "Exhibit A" of its
 * own, and a deposition's sticker says "Exhibit 14" behind Exhibit 3; both are
 * left out, since the set goes on to D and to 4.
 */
function ownSeries(events) {
  let best = { w: 0, run: [] };
  for (const numeric of [true, false]) {
    if (numeric && !events.some((e) => /^\d/.test(e.ident))) continue; // a lone "I" is the letter
    const evs = [];
    for (const e of events) {
      // OCR reads the 1 of a numbered set as I.
      const ident = numeric && e.ident === "I" ? "1" : e.ident;
      if (/^\d/.test(ident) !== numeric) continue;
      const last = evs[evs.length - 1];
      if (last && last.ident === ident) last.w += e.w; else evs.push({ ...e, ident });
    }
    const at = [];
    evs.forEach((e, i) => {
      at[i] = { w: e.w, prev: -1 };
      for (let k = Math.max(0, i - 400); k < i; k++) {
        const ok = evs[k].ident === e.ident || (evs[k].page < e.page && rank(evs[k].ident) < rank(e.ident));
        if (ok && at[k].w + e.w > at[i].w) at[i] = { w: at[k].w + e.w, prev: k };
      }
    });
    let top = -1;
    at.forEach((a, i) => { if (a.w > (top < 0 ? 0 : at[top].w)) top = i; });
    if (top < 0 || at[top].w <= best.w) continue;
    const run = [];
    for (let i = top; i >= 0; i = at[i].prev) run.unshift(evs[i]);
    best = { w: at[top].w, run };
  }
  const out = [];
  for (const e of best.run) if (!out.length || out[out.length - 1].ident !== e.ident) out.push(e);
  return out;
}

/**
 * The exhibits of a PDF: [{ ident, start, end, first, declarant }], pages from
 * 1; `first` is the page counted as the exhibit's page 1 (past its cover
 * sheet), `declarant` the surname in the "I, …, declare" before the set.
 *
 * `pages`: Map page -> readPage's answer. `outline`: [{ title, page, level }].
 * `isDecl`: the PDF is itself one declaration, so a declaration behind an
 * exhibit is that exhibit's; a motion's PDF may carry several declarations,
 * and their exhibits start over at A behind each.
 */
export function exhibitsOf(pages, numPages, outline = [], isDecl = true) {
  const events = [];
  for (const [page, p] of pages) for (const l of p.labels) events.push({ page, ident: l.ident, w: l.sheet ? 3 : 1 });
  const labelled = new Set(events.map((e) => e.ident));
  for (const [page, p] of pages) for (const s of p.stamps) if (labelled.has(s.ident)) events.push({ page, ident: s.ident, w: 1 });
  const marks = outline.map((o) => ({ ...o, ...outlineMark(o.title) })).filter((o) => o.ident || o.other);
  const level = Math.min(...marks.filter((o) => o.ident).map((o) => o.level));
  for (const o of marks) if (o.ident && o.level === level) events.push({ page: o.page, ident: o.ident, w: 5 });
  events.sort((a, b) => a.page - b.page || b.w - a.w);
  if (!events.length) return [];

  // Where a paper of its own begins again: an exhibit set ends there.
  const cuts = new Set(marks.filter((o) => o.other && o.level <= level && o.page > events[0].page).map((o) => o.page));
  if (!isDecl) {
    let from = 0;
    for (const [page, p] of pages) {
      if (!p.declarant) continue;
      const before = events.filter((e) => e.page >= from && e.page < page), next = events.find((e) => e.page >= page);
      if (before.length && next && next.ident === before[0].ident && before[before.length - 1].ident !== next.ident) { cuts.add(page); from = page; }
    }
  }
  const out = [];
  const edges = [1, ...[...cuts].sort((a, b) => a - b), numPages + 1];
  for (let c = 0; c + 1 < edges.length; c++) {
    const [lo, hi] = [edges[c], edges[c + 1] - 1];
    const run = ownSeries(events.filter((e) => e.page >= lo && e.page <= hi));
    if (!run.length) continue;
    let declarant = "";
    for (const [page, p] of pages) if (page >= lo && page < run[0].page && p.declarant) declarant = p.declarant;
    run.forEach((e, i) => {
      const end = i + 1 < run.length ? run[i + 1].page - 1 : hi;
      const p = pages.get(e.page);
      out.push({ ident: e.ident, start: e.page, end, first: p && p.sheet && end > e.page ? e.page + 1 : e.page, declarant });
    });
  }
  return out;
}

/** The exhibit page `page` is in, or null. */
export const exhibitAt = (exhibits, page) => exhibits.find((x) => page >= x.start && page <= x.end) || null;

/**
 * The page numbers of an exhibit: a function page -> { num, counted } (num
 * null on its cover sheet). In turn: the number stamped with the exhibit's
 * label ("Exhibit C, Page 3"); the exhibit's own printed number (a contract's
 * page 3, a deposition excerpt's page 45); the filing's number where it runs
 * on through its exhibits; else counted from the exhibit's first page.
 *
 * `nums(page)`: [{ band, x, num }], the numbers in the page's margins.
 * `stamps(page)`: [{ ident, page }]. `offset`: the filing's own printed number
 * less the PDF's page, or null.
 */
export function pageNumbersOf(ex, nums, stamps, offset) {
  const own = [], running = [], stamped = new Map();
  for (let p = ex.first; p <= ex.end; p++) {
    for (const s of stamps(p) || []) if (s.ident === ex.ident) stamped.set(p, s.page);
    for (const c of nums(p) || []) {
      if (offset != null && c.num === p + offset) running.push(p);
      else own.push({ ...c, page: p });
    }
  }
  let read = stamped.size ? stamped : null;
  if (!read) {
    // One place on the page, its numbers rising by one a page somewhere.
    own.sort((a, b) => (a.band < b.band ? -1 : a.band > b.band ? 1 : a.x - b.x));
    const slots = [];
    for (const c of own) {
      const s = slots[slots.length - 1], last = s && s[s.length - 1];
      if (last && last.band === c.band && c.x - last.x < 0.04) s.push(c); else slots.push([c]);
    }
    let most = 0;
    for (const s of slots) {
      s.sort((a, b) => a.page - b.page);
      const by = new Map(s.map((c) => [c.page, c.num]));
      const kept = new Map([...by].filter(([p, n]) => by.get(p + 1) === n + 1 || by.get(p - 1) === n - 1));
      // An excerpt's lone pages (45, 46, 60) count where they keep rising.
      const rising = [...by.values()].every((n, i, a) => !i || n > a[i - 1]);
      const use = rising && (kept.size || by.size > 2) ? by : kept;
      const seen = new Set(use.values());
      if (seen.size < use.size) continue; // numbered more than once: "p. 2" would be two pages
      if (use.size > most) { most = use.size; read = use; }
    }
  }
  if (!read && running.length) return (p) => (p < ex.first ? { num: null } : { num: p + offset, counted: false });
  const numbered = read ? [...read.keys()].sort((a, b) => a - b) : [];
  return (p) => {
    if (p < ex.first) return { num: null, counted: false };
    if (read) {
      if (read.has(p)) return { num: read.get(p), counted: false };
      // A page without one: what its neighbours make it, where they agree.
      const a = numbered.filter((q) => q < p).pop(), b = numbered.find((q) => q > p);
      const up = a != null ? read.get(a) + p - a : null, down = b != null ? read.get(b) - (b - p) : null;
      if (up != null && (down == null || down >= up)) return { num: up, counted: false };
      if (up == null && down >= 1) return { num: down, counted: false };
    }
    return { num: p - ex.first + 1, counted: true };
  };
}
