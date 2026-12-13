// fact-cites.js — the pages of the briefs that cite a separate statement's
// facts by number (text-reader.js, "FACT TABLE": the Briefs column).
//
// The owner (2026-12-13), of "Fact-to-brief cross-reference. In the fact
// table, show which brief pages argue each UMF, so you can see disputed facts
// nobody discusses": "do the rest".
//
// A brief argues a fact by citing it: "(UMF 12.)", "UMF Nos. 3-5, 7", "SSUF
// ¶ 12", "Separate Statement, Fact No. 4", "AMF 2". This module reads those
// cites out of a brief's export, page by page, and says for each row of a
// statement which pages cite its number. That is all it reads: a brief that
// discusses a fact without citing its number is not found, and nothing is
// inferred from the words of the argument. No model reads anything.
//
// Pure: no DOM. The text is the export's own.

const fold = (name) => String(name || "").replace(/\.(txt(\.LEAK)?|md|markdown)$/i, "").replace(/[_\-]+/g, " ");

// What a file's name says it is. A brief's words are PDF-Linker's
// (`_XR_CITING_RE`, less the separate statement), with the short names a
// folder gives a motion; the others are the papers that are not argument.
const BRIEF_WORD_RE = /memorandum|points\s+and\s+authorities|\bmpa\b|\bp\s*&\s*a\b|\bmotion\b|\bmsj\b|\bmsa\b|\bopposition\b|\bopp\b|\breply\b|\bbrief\b|\bdemurrer\b/i;
const NOT_BRIEF_WORD_RE = /\bdeclarations?\b|\bdecl\b|\bdec\b|proof\s+of\s+service|\bexhibits?\b|compendium|appendix|\bdepo(?:sition)?\b|transcript|\bnotice\s+of\s+lodg|request\s+for\s+judicial|\brjn\b|proposed\s+order|\border\b|\bevidence\b|\bobjections?\b|\bruling\b|\bjudgment\b|\bcomplaint\b|\banswer\b/i;
const SEPARATE_RE = /separate\s+statement|\bssuf\b|\bsumf\b|\bumf\b/i;

/** True where the file named `name` is a separate statement, by its name. */
export function isStatementName(name) { return SEPARATE_RE.test(fold(name)); }
/**
 * True where the file named `name` is read for cites to the facts: not a
 * separate statement, and not a paper its name LEADS with that is no
 * argument (a declaration, an exhibit, an order, objections). "Notice of
 * Motion and Motion; Memorandum; Declaration of …" leads with the motion and
 * is read; "Declaration of … in Support of Motion" is not. A name saying
 * neither is read: a folder names its briefs as it likes.
 */
export function isBriefName(name) {
  const s = fold(name);
  if (SEPARATE_RE.test(s)) return false;
  const not = NOT_BRIEF_WORD_RE.exec(s);
  if (!not) return true;
  const yes = BRIEF_WORD_RE.exec(s);
  return !!yes && yes.index < not.index;
}
/** What a brief is, in a word, from its name: "Reply", "Opposition", "Motion", or "" where it says none. */
export function briefWord(name) {
  const s = fold(name);
  const at = (rx) => { const m = rx.exec(s); return m ? m.index : Infinity; };
  const first = [["Reply", at(/\breply\b/i)], ["Opposition", at(/\bopposition\b|\bopp\b/i)], ["Demurrer", at(/\bdemurrer\b/i)],
    ["Motion", at(/memorandum|points\s+and\s+authorities|\bmpa\b|\bp\s*&\s*a\b|\bmotion\b|\bmsj\b|\bmsa\b|\bbrief\b/i)]]
    .sort((a, b) => a[1] - b[1])[0];
  return first[1] === Infinity ? "" : first[0];
}

// A cite's label. The abbreviations are read as written (capitals), the
// words in any case. One that says "additional" (or opens with the A of
// "AMF") names the opposing party's additional facts.
const ABBR_PLAIN = "UMF|UF|SUF|SUMF|SSUF|SSUMF|SSF|DUF|PUF|DSUF|PSUF|DMF|PMF|DUMF|PUMF|DSSUF|PSSUF|SOF|SSOF|JSUF|MF|SS|DSS|PSS|RSS";
const ABBR_ADD = "AMF|AUF|AUMF|ASUF|ADF|ADMF|AF|PAF|PAMF|PAUF|PAUMF|PADF|DAF|DAMF|DAUF|PSAF|SSAF|SAMF|SAF";
const WORDS = "(?:Separate\\s+Statement|Sep\\.\\s*St(?:mt|atement)?\\.?)(?:\\s+of\\s+(?:Additional\\s+)?(?:(?:Undisputed|Uncontroverted|Disputed)\\s+)?(?:Material\\s+)?Facts)?(?:\\s*,)?(?:\\s+(?:(?:Additional\\s+)?(?:(?:Undisputed|Uncontroverted|Disputed)\\s+)?(?:Material\\s+)?Facts?))?"
  + "|(?:Additional\\s+)?(?:(?:Undisputed|Uncontroverted|Disputed)\\s+)?(?:Material\\s+)?Facts?";
const MARK = "(?:\\s*,)?\\s*(?:(?:[Nn]os?\\.?|[Nn]umbers?|#|¶{1,2})\\s*)?";
const LABEL_RE = new RegExp("(?<![A-Za-z])(?:((?:" + ABBR_ADD + ")s?)|((?:" + ABBR_PLAIN + ")s?)|(" + WORDS.replace(/([A-Z])([a-z]+)/g, (_m, a, b) => "[" + a + a.toLowerCase() + "]" + b) + "))(?![A-Za-z])" + MARK + "(?=\\d)", "g");
// The numbers behind a label: "12", "3-5", "3 through 5", "3, 5 and 7".
const NUM_RE = /^(\d{1,4})(?!\d)(?![:.]\d)/;
const RANGE_RE = /^\s*(?:-|–|—|\bthrough\b|\bthru\b|\bto\b)\s*(?:(?:Nos?\.?|#)\s*)?(\d{1,4})(?!\d)(?![:.]\d)/i;
const NEXT_RE = /^\s*(?:,\s*(?:and\s+|&\s*)?|;\s*|&\s*|\band\s+)(?:(?:Nos?\.?|#|¶{1,2})\s*)?(\d{1,4})(?!\d)(?![:.]\d)(?=\s*(?:[,;.)\]:]|-|–|—|&|and\b|through\b|thru\b|to\b|$))/i;
const RANGE_MOST = 400; // "1-400" is a range; "3-2019" is not

/**
 * The cites to numbered facts in `text` (a page's, its lines joined):
 * [{ at, label, add, nums: [n, …] }] in order. `label` is the cite's label as
 * written, `add` true where it names the additional facts, and `nums` every
 * number it names, a range's all.
 */
export function findFactCites(text) {
  const s = String(text || "");
  const out = [];
  LABEL_RE.lastIndex = 0;
  let m;
  while ((m = LABEL_RE.exec(s))) {
    const words = m[3] || "";
    // "Fact" alone is a word of the language: it cites only with "No." or a
    // word saying whose fact it is ("Undisputed Fact 12", "Fact No. 12").
    if (words && /^facts?$/i.test(words.trim()) && !/(?:Nos?\.?|Numbers?|#)\s*$/i.test(m[0])) continue;
    let rest = s.slice(m.index + m[0].length);
    const first = NUM_RE.exec(rest);
    if (!first) continue;
    const nums = [];
    const take = (a, b) => { for (let k = a; k <= b; k++) if (!nums.includes(k)) nums.push(k); };
    let n = Number(first[1]), used = first[0].length;
    for (;;) {
      rest = rest.slice(used);
      const r = RANGE_RE.exec(rest);
      const to = r ? Number(r[1]) : 0;
      if (r && to > n && to - n <= RANGE_MOST) { take(n, to); rest = rest.slice(r[0].length); } else take(n, n);
      const next = NEXT_RE.exec(rest);
      if (!next) break;
      n = Number(next[1]); used = next[0].length;
    }
    out.push({ at: m.index, label: (m[1] || m[2] || words).replace(/\s+/g, " ").trim(), add: !!m[1] || /additional/i.test(words), nums });
    LABEL_RE.lastIndex = m.index + m[0].length;
  }
  return out;
}

const GUTTER_RE = /^ ?\d{1,2}(?: {2,}(?=\S)| *$)/;
/** A page's lines as one run of text: the pleading gutter's numbers dropped, a word broken at a line's hyphen left broken. */
export function pageText(lines) {
  return (lines || []).map((l) => String(l).replace(GUTTER_RE, "").trim()).filter(Boolean).join(" ");
}

/**
 * A brief's cites by page: [{ page, number, printed, cites }] for each page
 * of `pages` ([{ number, printed, lines }], an export's) that cites a fact.
 * `page` is the index into `pages`.
 */
export function briefCites(pages) {
  const out = [];
  (pages || []).forEach((p, i) => {
    const text = pageText(p && p.lines);
    if (!/\d/.test(text)) return;
    const cites = findFactCites(text);
    if (cites.length) out.push({ page: i, number: p.number == null ? null : p.number, printed: p.printed || null, cites });
  });
  return out;
}

/**
 * Whether each section of a statement holds the ADDITIONAL facts: [bool].
 * A second section is the additional facts (the count starting again); a
 * statement of one section is, where its header or its file's name says so.
 */
export function sectionsAdditional(st, name) {
  const secs = (st && st.sections) || [];
  return secs.map((sec, i) => {
    if (i > 0) return true;
    if (secs.length > 1) return false;
    const head = sec.header ? sec.header[sec.roles.indexOf("fact")] || "" : "";
    return /\badditional\b/i.test(head) || /\badditional\b/i.test(fold(name));
  });
}

/**
 * For each row of statement `st` (separate-statement.js), the brief pages
 * that cite its number: Map(row id → [{ brief, pages: [{ page, number,
 * printed, labels: ["UMF 12", …] }] }]), the briefs in the order given and
 * the pages in the brief's. `briefs` is [{ name, pages: briefCites(…) }].
 * A cite to the additional facts counts for a row of that section alone, and
 * any other cite for the moving party's facts alone.
 */
export function argued(st, name, briefs) {
  const add = sectionsAdditional(st, name);
  const out = new Map();
  for (const r of (st && st.rows) || []) {
    if (r.n == null) continue;
    const mine = [];
    for (const b of briefs || []) {
      const pages = [];
      for (const p of b.pages || []) {
        const labels = [];
        for (const c of p.cites) {
          if (c.add !== !!add[r.section] || !c.nums.includes(r.n)) continue;
          const l = c.label + " " + r.n;
          if (!labels.includes(l)) labels.push(l);
        }
        if (labels.length) pages.push({ page: p.page, number: p.number, printed: p.printed, labels });
      }
      if (pages.length) mine.push({ brief: b.name, pages });
    }
    if (mine.length) out.set(r.id, mine);
  }
  return out;
}
/** How many pages cite a row, over every brief. */
export function arguedCount(list) {
  return (list || []).reduce((n, b) => n + b.pages.length, 0);
}
