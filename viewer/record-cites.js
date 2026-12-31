// record-cites.js — the RECORD cites of a brief as links ("Marsh Decl., ¶ 5",
// "Ex. 3, p. 12", "Okafor Depo. 45:3-10"): where each stands in the brief's
// own text, and the PDF and page it names (text-reader.js, "RECORD LINKS";
// record-links.js draws them in the PDF viewer).
//
// The owner (2026-12-30): "I want to add the ability to hyperlink record
// citations in PDF+. Then, when clicked, they could be opened in either a new
// window or side by side. I could manually connect the record cite format to
// the correct pdf when it is not obvious. This function should be limited to
// the parties briefs (I don't want to accidentally link references in
// exhibits themselves)".
//
// The grammar is PDF-Linker's `find_record_cites` with each cited place's own
// span, and with more forms: this one only draws links, so a form it reads
// and PDF-Linker does not costs nothing but a bookmark. The KEYS are
// PDF-Linker's ("decl|marsh", "depo|okafor|supp", "ex", "abbr|coe"), so a
// match kept in `Cite Matches.json` speaks for the links and the bookmarks
// alike; where a cite lands is `locate` (cited-pages.js), the port of
// PDF-Linker's. A key of this module's own, "text|…", is a form the operator
// named by hand; no cite PDF-Linker reads carries it, so its runs pass it by.
//
// Pure: no DOM.

import { locate, exhibitRange, matchKeys, matchRange, locatorText } from "./cited-pages.js";
import { autoRange, titleNames } from "./cite-check.js";

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const foldKey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();

// ── which documents, and which of their pages ───────────────────────────────

const BRIEF_RE = /separate\s+statement|\bssuf\b|\bsumf\b|memorandum|points\s+and\s+authorities|\bmpa\b|\bp\s*&\s*a\b|\bmotions?\b|\bmsj\b|\bmsa\b|\bopposition\b|\bopp[on]?\b|\breply\b|\bbrief\b|\bdemurrer\b|\bresponse\b|\bpetition\b/i;
const EVIDENCE_RE = /\bdeclarations?\b|\bdecls?\b|\bdec\b|\baffidavit\b|proof\s+of\s+service|\bexhibits?\b|\bexs?\b|compendium|appendix|\bdepo(?:sition)?\b|transcript|\bnotice\s+of\s+(?:lodg|ruling|entry|errata)|request\s+for\s+judicial|\brjn\b|proposed\s+order|\border\b|\bevidence\b|\bobjections?\b|\bruling\b|\bjudgment\b|\bcomplaint\b|\banswer\b/i;
// "Reply Declaration of …", "Motion Exhibits": evidence, whatever leads.
const EVIDENCE_PAIR_RE = /\b(?:reply|opposition|opp|motion|response|supplemental|msj|msa)\s+(?:declarations?|decls?|dec|affidavit|exhibits?|exs?|compendium|appendix|evidence|transcript|rjn)\b/i;
/**
 * True where a file's name says it is a party's brief or separate statement:
 * the name LEADS with one. A declaration in support of a motion, exhibits, an
 * order and a pleading are not; nor is a name that says neither (the reader's
 * switch turns the links on for one by hand).
 */
export function isPartyBrief(name) {
  const s = String(name || "").replace(/\.pdf$/i, "").replace(/[_\-–—]+/g, " ");
  const yes = BRIEF_RE.exec(s);
  if (!yes || EVIDENCE_PAIR_RE.test(s)) return false;
  const not = EVIDENCE_RE.exec(s);
  return !not || yes.index < not.index;
}

/** The key of "(Opp. at 5)": the opposition brief. PDF-Linker reads no such cite. */
export const OPP_KEY = "brief|opp";
/** Whether a file's name says it is an opposition brief, not a reply to one, its separate statement or a notice that there is none. */
export function isOpposition(name) {
  if (!isPartyBrief(name)) return false;
  const s = String(name).replace(/\.pdf$/i, "").replace(/[_\-–—]+/g, " ");
  const m = /\b(?:opposition|opp[on]?)\b/i.exec(s);
  return !!m && !/\b(?:motions?|msj|msa|reply|demurrer|petition|response)\b|\bnon?\s+$/i.test(s.slice(0, m.index)) && !/separate\s+statement|\bss?u?m?f\b/i.test(s);
}
/** The folder's one opposition, or null: two are the reader's to choose between. */
export function oppositionOf(files) {
  const all = Object.keys(files).filter(isOpposition);
  return all.length === 1 ? all[0] : null;
}
// The last page of the brief itself, before what is attached to it, so its
// "p. 5" is not an exhibit's.
function briefEnd(info) {
  const at = [...Object.values(info.exhibits || {}).flat(), ...(info.outline || []).filter(([, title]) => /^(?:exhibit|declaration)$/.test(outlineKind(title))).map(([, , page]) => page)].filter((p) => p > 0);
  return at.length ? Math.min(...at) - 1 : info.pages - 1;
}

const COVER_RE = /^\W*(?:PLAINTIFF|DEFENDANT|PETITIONER|RESPONDENT)?\S{0,3}\s*(?:EXHIBIT|ATTACHMENT)\s+(?:NO\.?\s*)?["“'‘]?(?:\d{1,3}|[A-Z]{1,2})\b/i;
const DECLARES_RE = /(?:^|\n)[ \t]*(?:\d{1,2}[ \t]+)?I,[ \t]+[A-Z][\w.'’\- \t]{2,60},[\s\d]+(?:hereby\s+)?(?:declare|state|certify)\b/;
const HEADED_RE = /(?:^|\n)[ \t]*(?:\d{1,2}[ \t]+)?(?:(SUPPLEMENTAL|REPLY|FURTHER)\s+)?DECLARATION\s+OF\s+([A-Z][A-Za-z.'’\-]*(?:[ \t]+[A-Z][A-Za-z.'’\-]*){0,3})/;
const SENTENCE_RE = /\b(?:is|are|was|were|be|does|do|did|should|must|cannot|can|may|fails?|lacks?|shows?|establish(?:es)?|contradicts?|supports?|has|have)\b/i;
const words = (s) => s.split(/\s+/).filter(Boolean).length;
/** What a bookmark says starts at its page: "exhibit", "declaration", "brief", or "". A brief's own heading about a declaration says none. */
export function outlineKind(title) {
  const t = squash(title);
  if (!t || words(t) > 14 || SENTENCE_RE.test(t)) return "";
  if (/^(?:exhibits?|exh?\.|attachment|compendium|appendix)(?:\s|$)/i.test(t)) return "exhibit";
  if (/^(?:(?:supplemental|supp\.|reply|further)\s+)?(?:declaration|decl\.|affidavit)\s+of\b/i.test(t)) return "declaration";
  if (words(t) <= 6 && /\b(?:declaration|decl\.?|affidavit)$/i.test(t)) return "declaration";
  if (/^(?:\[?proposed\]?\s+(?:order|judgment)|proof\s+of\s+service|request\s+for\s+judicial\s+notice)\b/i.test(t)) return "declaration";
  if (/^(?:notice\s+of\s+motion|memorandum|points\s+and\s+authorities|separate\s+statement|(?:\w+['’]s?\s+)?(?:opposition|reply|motion)\s+(?:to|in|for)\b)/i.test(t)) return "brief";
  return "";
}
/**
 * The pages of a brief's PDF that are NOT the brief: [bool per page, true =
 * attached]. A brief is often filed as one PDF with its declarations and
 * exhibits behind it, and nothing in those is linked.
 *
 * From an exhibit's cover (as PDF-Linker found it, as its bookmark names it,
 * or a page saying "EXHIBIT 3" and little more) everything to the end is
 * attached: an exhibit may itself be somebody's brief. From a declaration
 * (its bookmark, or the page where "I, …, declare" opens a line) it is
 * attached until a bookmark opens a brief again. `forced`: the operator turned
 * the links on for this PDF, which may be a declaration by design, so only
 * exhibits are left out.
 */
export function attachedPages(texts, info = null, { forced = false } = {}) {
  const n = texts.length;
  const at = Array.from({ length: n }, () => "");
  const put = (p, kind) => { if (p >= 0 && p < n && at[p] !== "exhibit") at[p] = kind; };
  for (const [, title, page] of (info && info.outline) || []) {
    const kind = outlineKind(title);
    if (kind && (kind !== "brief" || !at[page])) put(page, kind);
  }
  for (const pages of Object.values((info && info.exhibits) || {})) for (const p of pages) put(p, "exhibit");
  texts.forEach((t, p) => {
    if (DECLARES_RE.test(t)) put(p, "declaration");
    const plain = squash(String(t || "").replace(/(?:^|\n)[ \t]*\d{1,2}[ \t]*(?=\n|$)/g, "\n"));
    if (plain.length < 200 && COVER_RE.test(plain)) put(p, "exhibit");
  });
  const out = [];
  let state = "";
  for (let p = 0; p < n; p++) {
    if (at[p] && state !== "exhibit" && !(forced && at[p] === "declaration")) state = at[p] === "brief" ? "" : at[p];
    out.push(!!state);
  }
  return out;
}

/**
 * The declarations standing in a brief's own PDF, off its pages' words, for
 * one with no bookmark: [[page, "Declaration of Sean Quarle"]]. The page is the
 * one titled so at its top, or where "I, Sean Quarle, declare" opens a line;
 * the two on facing pages are one.
 */
export function declarationsIn(texts) {
  const out = [];
  texts.forEach((t, p) => {
    t = String(t || "");
    const top = HEADED_RE.exec(t.slice(0, 600));
    const says = DECLARES_RE.exec(t);
    const name = says ? /I,\s+([^,]+),/.exec(says[0])[1] : top && p ? top[2] : "";
    if (!name) return;
    const supp = (top && top[1]) || "";
    const title = squash(`${supp} Declaration of ${name}`);
    const last = out[out.length - 1];
    const sur = (s) => foldKey(s).split(" ").pop();
    if (last && last[0] >= p - 1 && sur(last[1]) === sur(title)) return;
    out.push([p, title]);
  });
  return out;
}

// ── the grammar ─────────────────────────────────────────────────────────────

// Space between a source's own words: a line's end included (a brief wraps its
// cites), a page's end not. Its page may follow over one page's end.
const WS = "[^\\S\\f]";
const NAME_WORD = "[A-Z][A-Za-z'’-]+";
const NAME = `(?:${NAME_WORD}|[A-Z]\\.)(?:${WS}+(?:${NAME_WORD}|[A-Z]\\.|de|del|la|van|von|der)){0,3}`;
const SUPP = `(?<supp>(?:Supp(?:l|lemental)?\\.?|SUPPLEMENTAL|Reply|REPLY|Further|FURTHER)${WS}+)?`;
const DECL = "(?:Declaration|DECLARATION|Decl\\.?|DECL\\.?|Dec\\.|Affidavit|Aff\\.)";
const DEPO = "(?:Deposition|DEPOSITION|Depo\\.?|DEPO\\.?|Dep\\.)";
const DEPO_TAIL = `(?:${WS}+(?:Transcript|Trans\\.|Tr\\.))?(?:,?${WS}+Vol(?:ume|\\.)?${WS}*(?:\\d{1,2}|[IVX]{1,4})\\b)?`;
const KIND = `(?:(?<decl>${DECL})|(?<depo>${DEPO})${DEPO_TAIL})`;
// A name after its kind stops before the word that opens the place cited.
const NOT_NAME = "(?!(?:[Ee]xh?s?|EXH?S?|[Ee]xhibits?|EXHIBITS?|Tr|Trans|Transcript|Vol|Volume|Paras?|Paragraphs?|Pages?|Pgs?|Lines?|Sections?|Attachment|Tab|At)\\b)";
const NAME_AFTER = `${NOT_NAME}(?:${NAME_WORD}|[A-Z]\\.)(?:${WS}+${NOT_NAME}(?:${NAME_WORD}|[A-Z]\\.|de|del|la|van|von|der)){0,3}`;
const OPP_RE = /(?<![A-Za-z.])(?:Opposition|OPPOSITION|(?:Opp|OPP)(?:o|O|['’]?n|['’]?N)?\b\.?)(?![A-Za-z'’])/g;
/** Whether `at` stands inside parentheses opened on the text just before it. */
function inParens(text, at) {
  let depth = 0;
  for (let i = at - 1; i >= 0 && at - i < 600; i--) {
    if (text[i] === ")") depth++;
    else if (text[i] === "(" && depth-- === 0) return true;
  }
  return false;
}
const EX_WORD = "(?:[Ee]xhibits?|EXHIBITS?|Exhs?\\.?|Exs?\\.?)";
const IDENT = "[\"“‘']?(?<ident>\\d{1,3}|[A-Z]{1,2})\\b[\"”’']?";
const rx = (src, flags = "") => new RegExp(src, flags);
const TRAILING_RE = rx(`(?<![A-Za-z])(?<name>${NAME})${WS}+${SUPP}${KIND}(?![A-Za-z])`, "g");
const LEADING_RE = rx(`(?<![A-Za-z])${SUPP}${KIND}${WS}+(?:of|OF)${WS}+(?<name>${NAME_AFTER})`, "g");
// "Decl. Quarle, Exh. G": the kind first and no "of", so only shortened.
const INVERTED_RE = rx(`(?<![A-Za-z])${SUPP}(?:(?<decl>Decl\\.?|DECL\\.?|Dec\\.|Aff\\.)|(?<depo>Depo\\.?|DEPO\\.?|Dep\\.))${WS}+(?<name>${NAME_AFTER})`, "g");
const BARE_EX_RE = rx(`(?<![A-Za-z])${EX_WORD}${WS}*${IDENT}`, "g");
const ABBR_RE = rx(`(?<![A-Za-z.])(?<abbr>[A-Z]{2,5})(?=,?[ \\t]+(?:${EX_WORD}[ \\t]*["“]?[A-Z0-9]|¶|pp?\\.[ \\t]*\\d)|[ \\t]+\\d)`, "g");
// Capitals a filing writes before a number that are no record of the case.
const ABBR_STOP = new Set(("OPP OPPO OPPN UMF AMF UF AUF SS SSUF SSUMF SUF SUMF UMFS PUF DUF PAF PMF DMF RSS CCP CRC CACI BAJI USC CFR ID NO NOS DOES "
  + "ROES MSJ MSA TAC FAC SAC AND OR THE OF TO IN AT ON BY FOR PP EX EXH LLC LLP INC APP CAL SUPP FED CIV CODE PEN EVID SEC CEB WL LOC "
  + "RULE CA LA SBN DEPT VS PM AM PST PDT PAGE LINE LINES PART").split(" "));
const LEAD_STOP = new Set(("See Also Cf Compare The And But In At On By Of For To Per Id Ibid Exhibit Exhibits Ex Exh Plaintiff Defendant "
  + "Plaintiffs Defendants Supp Supplemental Reply Further Evidence Fact Facts Undisputed Disputed Declaration Decl Deposition Depo "
  + "This That His Her Their Its Such Each Any No").split(" "));
const isLeadStop = (w) => LEAD_STOP.has(w.replace(/\.$/, "")) || LEAD_STOP.has(w.charAt(0) + w.slice(1).toLowerCase());

const SEP_RE = /[\s"”’)(]*(?:[,;]\s*)?(?:(?:and|at)\s+)?/y;
const LOC_EX_RE = rx(`${EX_WORD}\\s*${IDENT}`, "y");
const MORE_EX_RE = /\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|[-–—]\s*|through\s+)["“‘']?(?<ident>\d{1,3}|[A-Z]{1,2})\b["”’']?(?=\s*(?:[,;.)\]:]|and\b|&|[-–—]|at\b|to\b|of\b|$))/y;
const NUM_LIST = "(?<n>\\d{1,4})(?<more>(?:\\s*(?:[-–—]|,|&|and)\\s*\\d{1,4}(?![:\\dA-Za-z]))*)";
const LOC_PARA_RE = rx(`(?:¶{1,2}|(?:paragraphs?|paras?\\.?|pars?\\.)(?![A-Za-z]))\\s*${NUM_LIST}`, "iy");
const LOC_LINE_RE = /(?:pp?\.\s*)?(?<n>\d{1,4}):\d{1,2}(?:\s*[-–—]\s*(?:(?<to>\d{1,4}):)?\d{1,2})?/y;
const LOC_PAGE_RE = rx(`(?:pp?\\.|pages?(?![A-Za-z])|pgs?\\.)\\s*${NUM_LIST}`, "iy");
const LOC_BARE_RE = /(?<n>\d{1,4})(?![:\dA-Za-z])(?!\.\d)/y;
// "Marsh Decl. 5", "Marsh Decl. 5, 7-9": a declaration's bare numbers.
const LOC_NUMS_RE = rx(`${NUM_LIST}(?![:\\dA-Za-z])(?!\\.\\d)`, "y");
const MORE_NUM_RE = /(?<sep>[-–—]|,|&|and)\s*(?<n>\d{1,4})/g;
const OF_LEAD = "\\s*,?\\s*(?:to|of|attached\\s+to)\\s+(?:the\\s+)?";
const OF_LEADING_RE = rx(`${OF_LEAD}${SUPP}${KIND}\\s+of\\s+(?<name>${NAME})`, "y");
const OF_TRAILING_RE = rx(`${OF_LEAD}(?<name>${NAME})\\s+${SUPP}${KIND}(?![A-Za-z])`, "y");
// What an "Id." may be standing for besides a record cite.
const OTHER_CITE_RE = /\b(?:UMFs?|SSUF|SUF|AMF|UF|AUF|DUF|PUF|supra|Fact\s+Nos?\.?)\b|\bv\.\s|§/g;
const ID_RE = /(?<![A-Za-z])(?:Id\.|Ibid\.?)/g;

const sticky = (re, text, at) => { re.lastIndex = at; return re.exec(text); };
function surnameOf(name) {
  const ws = name.trim().split(/\s+/).filter(Boolean);
  while (ws.length && isLeadStop(ws[0])) ws.shift();
  const left = ws.filter((w) => !/^[A-Z]\.$/.test(w));
  return left.length ? left[left.length - 1] : "";
}
function sourceOf(name, kindIsDecl, suppText) {
  const sur = surnameOf(name).replace(/['’]s$/, "");
  if (!sur || isLeadStop(sur)) return null;
  let supp = foldKey(suppText);
  supp = { supplemental: "supp", suppl: "supp" }[supp] || supp;
  const shown = /^[A-Z'’-]+$/.test(sur) ? sur.charAt(0) + sur.slice(1).toLowerCase() : sur;
  return {
    sur,
    key: (kindIsDecl ? "decl|" : "depo|") + foldKey(sur) + (supp ? "|" + supp : ""),
    source: shown + " " + (supp ? supp.charAt(0).toUpperCase() + supp.slice(1) + ". " : "") + (kindIsDecl ? "Decl." : "Depo."),
  };
}
/** The pattern of a form the operator named by hand: its words as written, whatever space stands between them. */
export function phraseRe(text) {
  const ws = squash(text).split(" ").filter(Boolean).map((w) => escRe(w).replace(/['’‘]/g, "['’‘]").replace(/["“”]/g, "[\"“”]"));
  return ws.length ? new RegExp(`(?<![A-Za-z0-9])${ws.join("\\s+")}(?![A-Za-z0-9])`, "g") : null;
}
function sourcesOf(text, phrases) {
  const found = [];
  for (const p of phrases || []) {
    const re = phraseRe(p.text);
    // "Opp" named by a double-click on "Opp. 13:20-22": the period is the
    // short form's own, and the page comes after it (the owner, 2026-12-31:
    // "currently it does not include the page").
    const short = /(?:^|[^A-Za-z])[A-Za-z'’]{1,5}$/.test(p.text);
    if (re) for (const m of text.matchAll(re)) found.push({ key: p.key, source: p.text, exhibit: null, start: m.index, end: m.index + m[0].length + (short && text[m.index + m[0].length] === "." ? 1 : 0), bare: !!p.bare, hand: true, loose: true });
  }
  for (const re of [TRAILING_RE, LEADING_RE, INVERTED_RE]) {
    for (const m of text.matchAll(re)) {
      const src = sourceOf(m.groups.name, !!m.groups.decl, m.groups.supp);
      if (!src) continue;
      // The surname's own start: a sentence's opening word is not the cite.
      const start = re === TRAILING_RE ? m.index + m[0].indexOf(m.groups.name) + m.groups.name.lastIndexOf(src.sur) : m.index;
      found.push({ key: src.key, source: src.source, exhibit: null, start, end: m.index + m[0].length, ...(re === INVERTED_RE ? { loose: true } : {}) });
    }
  }
  for (const m of text.matchAll(BARE_EX_RE)) {
    found.push({ key: "ex", source: "Ex.", exhibit: m.groups.ident.toUpperCase(), start: m.index, end: m.index + m[0].length, plural: /^(?:exhibits|exhs|exs)/i.test(m[0]) });
  }
  // The owner, 2026-12-31: "recognize Opp. inside a parenthesis as an
  // abbreviation for Opposition".
  for (const m of text.matchAll(OPP_RE)) {
    if (inParens(text, m.index)) found.push({ key: OPP_KEY, source: "Opp.", exhibit: null, start: m.index, end: m.index + m[0].length });
  }
  for (const m of text.matchAll(ABBR_RE)) {
    if (!ABBR_STOP.has(m.groups.abbr)) found.push({ key: "abbr|" + m.groups.abbr.toLowerCase(), source: m.groups.abbr, exhibit: null, start: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => (b.hand ? 1 : 0) - (a.hand ? 1 : 0) || a.start - b.start || b.end - a.end);
  const out = [];
  for (const s of found) {
    if (out.some((o) => o.hand && s.start < o.end && s.end > o.start)) continue;
    out.push(s);
  }
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  let last = -1;
  return out.filter((s) => (s.start < last ? false : ((last = s.end), true)));
}
/**
 * The locators read in turn from `pos`: { got: [{ kind, n, exhibit, start,
 * end }], end, exhibit }. A place's span is its own words; the caller gives
 * the first one the source's.
 */
function locatorsFrom(text, pos, limit, exhibit, { plural = false, open = null, paras = false } = {}) {
  const got = [];
  let exAt = open; // where an exhibit named and not yet pushed starts
  let near = null; // the pages just cited, where a paragraph after them is
  const push = (kind, n, start, end, thru = n) => {
    if (kind === "page") near = { n: near ? near.n : n, to: thru, exhibit };
    got.push({ kind, n, exhibit, start: exAt == null ? start : exAt, end, ...(kind === "para" && near && near.exhibit === exhibit ? { near: { n: near.n, to: near.to } } : {}) });
    exAt = null;
  };
  const moreExhibits = () => {
    for (;;) {
      const m = sticky(MORE_EX_RE, text, pos);
      if (!m || m.index + m[0].length > limit) return;
      if (exAt != null) { got.push({ kind: "exhibit", n: null, exhibit, start: exAt, end: pos }); }
      exhibit = m.groups.ident.toUpperCase();
      exAt = m.index + m[0].search(/["“‘']?(?:\d{1,3}|[A-Z]{1,2})\b["”’']?$/);
      pos = m.index + m[0].length;
    }
  };
  if (plural) moreExhibits();
  while (pos < limit) {
    const sep = sticky(SEP_RE, text, pos);
    const at = sep ? pos + sep[0].length : pos;
    const gap = text.slice(pos, at);
    if (gap.split("\f").length > 2) break; // a page left out between
    let m = sticky(LOC_EX_RE, text, at);
    // "…, and Exhibit D to the Okafor Declaration": another source's.
    if (m && got.length && (sticky(OF_LEADING_RE, text, at + m[0].length) || sticky(OF_TRAILING_RE, text, at + m[0].length))) break;
    if (m && at + m[0].length <= limit) {
      if (exAt != null) got.push({ kind: "exhibit", n: null, exhibit, start: exAt, end: pos });
      exhibit = m.groups.ident.toUpperCase();
      exAt = at;
      pos = at + m[0].length;
      if (/^(?:exhibits|exhs|exs)/i.test(m[0])) moreExhibits();
      continue;
    }
    const list = (kind, re) => {
      m = sticky(re, text, at);
      if (!m) return false;
      const end = at + m[0].length;
      const moreAt = end - m.groups.more.length;
      const nums = [{ n: Number(m.groups.n), start: at }];
      for (const x of m.groups.more.matchAll(MORE_NUM_RE)) {
        if (!/[-–—]/.test(x.groups.sep)) nums.push({ n: Number(x.groups.n), start: moreAt + x.index + x[0].length - x.groups.n.length });
      }
      nums.forEach((v, i) => {
        let stop = end;
        if (i + 1 < nums.length) stop = v.start + text.slice(v.start, nums[i + 1].start).replace(/(?:\s|,|&|and)+$/, "").length;
        push(kind, v.n, v.start, stop, Math.max(...m[0].match(/\d+/g).map(Number)));
      });
      pos = end;
      return true;
    };
    if (list("para", LOC_PARA_RE)) continue;
    m = sticky(LOC_LINE_RE, text, at);
    if (m) {
      const end = at + m[0].length;
      push("page", Number(m.groups.n), at, end);
      pos = end;
      continue;
    }
    if (list("page", LOC_PAGE_RE)) continue;
    // A bare number is a page only straight after the source, an exhibit or a
    // comma or "at", never past a bracket, a year, a line's own number
    // ("12." opening the next row) or a number alone on its line (the page's).
    // Straight after a declaration's name it is a paragraph, "at 5" aside (the
    // owner, 2026-12-31: "(Decl. [Name]¶ [paragraph number]) and ([Name] Decl.
    // [paragraph number]) as equivalents").
    m = sticky(LOC_BARE_RE, text, at);
    const straight = !got.length ? /^(?:\s+|\s*,\s*|\s*,?\s*at\s+)$/.test(gap) : got[got.length - 1].kind === "page" && /^(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*,?\s*at\s+)$/.test(gap);
    if (m && straight && !/^(?:19|20)\d\d$/.test(m[0]) && !(/\n/.test(gap) && /^(?:\.(?:\s|$)|[ \t]*(?:\n|$))/.test(text.slice(at + m[0].length, at + m[0].length + 40)))) {
      if (paras && !got.length && exhibit == null && !/at/.test(gap) && list("para", LOC_NUMS_RE)) continue;
      push("page", Number(m.groups.n), at, at + m[0].length);
      pos = at + m[0].length;
      continue;
    }
    break;
  }
  if (exAt != null) got.push({ kind: "exhibit", n: null, exhibit, start: exAt, end: pos });
  return { got, end: pos, exhibit };
}

/**
 * The record cites of `text`, in order, one for each cited place: { key,
 * source, exhibit, kind ("para", "page", "exhibit", or "whole" for a
 * hand-named form with no page), n, raw (the cite as written), start, end
 * (this place's own words), from, to (the whole cite's) }.
 *
 * `phrases`: the forms named by hand ([{ key, text, bare }], `phrasesOf`).
 * `others`: spans of the legal citations on the text ([start, end]), so an
 * "Id." is given to the record only where the last thing cited was the
 * record. An abbreviation counts only where the text cites it twice, unless it
 * is one of `known` (keys the operator has matched).
 */
export function findRecordCites(text, { phrases = [], others = [], known = null } = {}) {
  text = String(text || "");
  const sources = sourcesOf(text, phrases);
  const cites = [];
  const spans = []; // each cite whole: { from, to, src, exhibit, last }
  let taken = -1;
  sources.forEach((src, si) => {
    if (src.start < taken) return;
    let limit = text.length;
    for (const later of sources.slice(si + 1, si + 40)) if (later.key !== "ex" || src.key === "ex") { limit = later.start; break; }
    let { key, source } = src;
    let r;
    if (src.key === "ex") {
      r = locatorsFrom(text, src.end, limit, src.exhibit, { plural: src.plural, open: src.start });
      // "Exhibit C to the Marsh Declaration[, ¶ 4]": the declaration's own.
      const of = sticky(OF_LEADING_RE, text, r.end) || sticky(OF_TRAILING_RE, text, r.end);
      if (of) {
        const s = sourceOf(of.groups.name, !!of.groups.decl, of.groups.supp);
        if (s) {
          key = s.key; source = s.source;
          const at = r.end + of[0].length;
          r.got[r.got.length - 1].end = at;
          // "…, p. 4" after it is the exhibit's page, "…, ¶ 4" the declaration's.
          const next = sources.find((x) => x.start >= at && x.key !== "ex");
          const more = locatorsFrom(text, at, next ? next.start : text.length, r.exhibit);
          for (const g of more.got) r.got.push(g.kind === "para" ? { ...g, exhibit: null } : g);
          r.end = more.got.length ? more.end : at;
        }
      }
    } else r = locatorsFrom(text, src.end, limit, null, { paras: src.key.startsWith("decl|") });
    const got = r.got;
    if (!got.length) {
      if (!src.bare) return;
      got.push({ kind: "whole", n: null, exhibit: null, start: src.start, end: src.end });
    }
    // "Marsh Decl., Ex. C": the declaration and its exhibit are two places,
    // each its own link (the owner, 2026-12-31: "only the Exh. G. part had any
    // link").
    if (src.key !== "ex" && got[0].exhibit != null) got.unshift({ kind: "whole", n: null, exhibit: null, start: src.start, end: src.end });
    got[0].start = src.start;
    const to = Math.max(r.end, src.end);
    taken = to;
    const raw = squash(text.slice(src.start, to));
    for (const g of got) cites.push({ key, source, exhibit: g.exhibit, kind: g.kind, n: g.n, ...(g.near ? { near: g.near } : {}), ...(src.loose ? { loose: true } : {}), raw, start: g.start, end: g.end, from: src.start, to });
    spans.push({ loose: src.loose, from: src.start, to, key, source, exhibit: r.exhibit, own: got.some((g) => g.kind === "para" && g.exhibit == null), last: cites[cites.length - 1] });
  });
  const counts = new Map();
  for (const c of cites) if (c.key.startsWith("abbr|")) counts.set(c.key, (counts.get(c.key) || new Set()).add(c.from));
  const real = (key) => !key.startsWith("abbr|") || counts.get(key).size >= 2 || !!(known && known(key));

  // "Id., ¶ 6": the last thing cited, where that was the record.
  const marks = [
    ...spans.filter((s) => real(s.key)).map((s) => ({ at: s.to, from: s.from, rec: s })),
    ...others.map(([a, b]) => ({ at: b, from: a })),
    ...[...text.matchAll(OTHER_CITE_RE)].map((m) => ({ at: m.index + m[0].length, from: m.index })),
  ].sort((a, b) => a.at - b.at);
  const ids = [];
  let mi = 0, lastMark = null;
  for (const m of text.matchAll(ID_RE)) {
    while (mi < marks.length && marks[mi].at <= m.index) lastMark = marks[mi++];
    if (!lastMark || !lastMark.rec) continue;
    const rec = lastMark.rec;
    const idEnd = m.index + m[0].length;
    const next = sources.find((s) => s.start >= idEnd && s.key !== "ex");
    const r = locatorsFrom(text, idEnd, next ? next.start : text.length, null);
    const to = Math.max(idEnd, r.end);
    const raw = squash(text.slice(m.index, to));
    const base = { key: rec.key, source: rec.source, ...(rec.loose ? { loose: true } : {}), raw, from: m.index, to };
    if (!r.got.length) ids.push({ ...base, exhibit: rec.last.exhibit, kind: rec.last.kind, n: rec.last.n, start: m.index, end: idEnd });
    // An "Id." for an exhibit is for its paragraphs too (the owner,
    // 2026-12-30: "the latter pilcrows also refer to that exhibit's
    // paragraphs, not the declaration itself"). Only after a cite that gave
    // the declaration's own paragraph ("Marsh Decl., ¶ 5, Ex. A") does a ¶
    // with no page before it go on with the declaration.
    else r.got.forEach((g, i) => ids.push({ ...base, exhibit: g.exhibit != null ? g.exhibit : g.kind === "para" && !g.near && rec.own ? null : rec.exhibit, kind: g.kind, n: g.n, ...(g.near ? { near: g.near } : {}), start: i ? g.start : m.index, end: g.end }));
    lastMark = { at: to, from: m.index, rec: { ...rec, exhibit: ids[ids.length - 1].exhibit, own: r.got.length ? ids.slice(-r.got.length).some((d) => d.kind === "para" && d.exhibit == null) : rec.own, last: ids[ids.length - 1] } };
  }
  // An "Id." cite's own exhibit was read as a bare one: the "Id." has it.
  const inId = (c) => ids.some((d) => c.from >= d.from && c.from < d.to);
  return cites.filter((c) => real(c.key) && !inId(c)).concat(ids).sort((a, b) => a.start - b.start);
}

// ── the forms named by hand ─────────────────────────────────────────────────

/** The hand-named forms kept among the matches: [{ key, text, bare }]. */
export function phrasesOf(matches) {
  return Object.entries(matches || {}).filter(([k, m]) => k.startsWith("text|") && m && m.text).map(([key, m]) => ({ key, text: m.text, bare: !!m.bare }));
}
export const phraseKey = (text) => "text|" + squash(text).toLowerCase();
const NUMBERED_RE = /\b(?:tab|vol|volume|attachment|appendix|schedule|item|part|no|nos|supp|set)\.?$/i;
/**
 * The form a selected cite is written in: { text, bare }, its page, paragraph
 * or line left off ("Pltf. Compendium at 45" is "Pltf. Compendium"), kept
 * whole where the number is the thing's own name ("Tab 4"). `bare`: the words
 * link where no page follows them too.
 */
export function formOf(selected) {
  const s = squash(selected).replace(/^[\s([,;]+/, "").replace(/[\s)\],;]+$/, "").replace(/\.$/, (d, i, all) => (/\b[A-Za-z]{1,5}\.$/.test(all) ? d : ""));
  const m = /^(.*?[^\s,;(])[\s,;(]*(?:\bat\s+)?(?:(?:¶{1,2}|pp?\.|pages?\b|pgs?\.|paras?\.?|paragraphs?)\s*)?\d{1,4}(?::\d{1,2})?(?:\s*(?:[-–—,&]|and)\s*\d{1,4}(?::\d{1,2})?)*$/i.exec(s);
  if (!m || NUMBERED_RE.test(m[1])) return { text: s, bare: true };
  return { text: m[1].replace(/\s+at$/i, ""), bare: /\d/.test(m[1]) };
}

// ── where a cite goes ───────────────────────────────────────────────────────

/** The key of one cited page or paragraph corrected by hand (a whole exhibit has its own, "decl|marsh#C"): "decl|marsh@para 3", "decl|marsh#C@page 4". Links only: PDF-Linker reads no such key. */
export const placeKey = (c) => (c.kind === "whole" || c.kind === "exhibit" ? null : `${c.key}${c.exhibit != null ? "#" + c.exhibit : ""}@${c.kind}${c.n == null ? "" : " " + c.n}`);
/**
 * The page paragraph `n` starts on in `rng`, by `info` where a page of it
 * starts paragraphs on both sides of `n`, or at it: { page, sure }. Unsure,
 * the page is the last one starting a lower number, or null.
 */
export function paraPage(info, rng, n, exhibit = null) {
  const tops = new Map(info.paraTops || info.paraLast || []);
  let lo = rng.start || 0, hi = rng.end == null ? info.pages - 1 : rng.end;
  if (exhibit != null && !rng.exhibit) {
    const at = exhibitRange(info, exhibit, lo, hi);
    if (!at) return { page: null, sure: false };
    [lo, hi] = at;
  }
  const on = (info.paragraphs || []).filter(([p, low]) => p >= lo && p <= hi && low <= n && tops.has(p) && tops.get(p) >= n);
  return on.length === 1 ? { page: on[0][0], sure: true } : { page: null, sure: false };
}
const MARK_RE = /^\W*(?:(?:plaintiff|defendant|petitioner|respondent)\S{0,3}\s+)?(?:exhibit|exh?\b\.?)\s*(?:no\.?\s*)?["“”'‘’(]*(\d{1,3}|[A-Za-z]{1,2})(?![A-Za-z0-9'’])["“”'‘’)]*\s*(.*)$/i;
/** The exhibit a bookmark's title says starts at its page ("Exhibit A", "Ex. 3 - Lease"), or null. A heading about one ("Exhibit A Is Hearsay") says none. */
export function markedExhibit(title) {
  const m = MARK_RE.exec(squash(title));
  if (!m) return null;
  const [, ident, rest] = m;
  if (/^[a-z]/.test(ident)) return null; // "Exhibit to the …"
  // "Exhibit A: …" is a label; run on without a mark it may be a sentence, and
  // a list or a range names no one page.
  if (rest && !/^[-–—:.|]\s/.test(rest) && (SENTENCE_RE.test(rest) || (ident.length === 2 && !/\d/.test(ident)))) return null;
  if (/^(?:[-–—,&]|and|to|through)\s*(?:\d{1,3}|[A-Z]{1,2})(?![A-Za-z0-9])/.test(rest)) return null;
  return ident.toUpperCase();
}
/**
 * The pages of `exhibit` by the PDF's bookmarks, inside `lo`–`hi`: [first,
 * last], or null where no one bookmark names it there. It ends before the
 * next bookmark of its level or above, or the next exhibit's start.
 */
export function bookmarkRange(info, exhibit, lo, hi) {
  const outline = (info && info.outline) || [];
  const at = outline.map(([lvl, title, page], i) => ({ lvl, page, i, id: markedExhibit(title) })).filter((e) => e.id != null && e.page >= lo && e.page <= hi);
  let mine = at.filter((e) => e.id === String(exhibit));
  const top = Math.min(...mine.map((e) => e.lvl));
  mine = mine.filter((e) => e.lvl === top); // its pages, bookmarked under it
  if (new Set(mine.map((e) => e.page)).size !== 1) return null;
  const { page: start, i } = mine[0];
  let end = hi;
  const next = outline.slice(i + 1).find(([lvl, , page]) => lvl <= top && page > start);
  if (next) end = Math.min(end, next[2] - 1);
  for (const e of at) if (e.id !== String(exhibit) && e.page > start) end = Math.min(end, e.page - 1);
  for (const ps of Object.values(info.exhibits || {})) for (const p of ps) if (p > start) end = Math.min(end, p - 1);
  return [start, Math.max(start, end)];
}
/**
 * Where `cite` (of the PDF `citing`) goes: { file, page (0-based), exact, how
 * ("match", "auto") }, or null where its source is not known. `exact` false:
 * the source is known and the cited page, paragraph or exhibit was not found
 * in it; `page` is where the source starts. `own`: { file: PDF+'s own reading of
 * it (pdf-facts.js) }, asked for a paragraph or an exhibit the list does not
 * settle; `unsure` in the answer says one would help. The operator's match is asked
 * first, as PDF-Linker asks it (`_xr_place`); then the folder. `inside`: the
 * declarations in the citing PDF itself (`declarationsIn`), for one neither a
 * PDF's name nor a bookmark gives.
 */
export function place(cite, store, matches, citing, own = {}, inside = []) {
  const at = placeBySource(cite, store, matches, citing, own, inside);
  // A source named by hand, or written kind first ("Decl. Quarle, Exh. G"),
  // where the exhibit is not found by it: as the exhibit is found with no
  // source named, which is how it was before (the owner, 2026-12-31: "I
  // manually added the link to "Decl. O’Bryan" but that broke the link to
  // "Exh. G."").
  if (!cite.loose || cite.exhibit == null || (at && (at.exact || at.unsure))) return at;
  const alone = placeBySource({ ...cite, key: "ex" }, store, matches, citing, own, inside);
  return alone && (alone.exact || alone.unsure || !at) ? alone : at;
}
function placeBySource(cite, store, matches, citing, own, inside) {
  const files = (store && store.files) || {};
  const land = (file, rng, how) => {
    const info = files[file];
    // No cover sheet was read for the exhibit: the PDF's bookmarks (the owner,
    // 2026-12-30: "if the source pdf has bookmarks, it can try to match the
    // bookmark as a fallback"), as listed, or as they are now.
    if (cite.exhibit != null && !rng.exhibit) {
      const lo = rng.start || 0, hi = rng.end == null ? info.pages - 1 : rng.end;
      const at = !exhibitRange(info, cite.exhibit, lo, hi) && (bookmarkRange(info, cite.exhibit, lo, hi) || bookmarkRange(own[file], cite.exhibit, lo, hi));
      if (at) {
        // Its first page is a cover sheet where next to nothing was read on
        // it, else "p. 1" is that page itself.
        const cover = !own[file] || (own[file].sparse || []).includes(at[0]);
        const got = land(file, { ...rng, start: at[0], end: at[1], exhibit: true, cover }, how);
        return own[file] || cite.kind === "exhibit" ? got : { ...got, unsure: true };
      }
    }
    // Not found: where the exhibit starts, else the source.
    const begin = () => {
      const at = cite.exhibit != null && !rng.exhibit && [info, own[file]].map((i) => i && exhibitRange(i, cite.exhibit, rng.start || 0, rng.end == null ? i.pages - 1 : rng.end)).find(Boolean);
      return at ? at[0] : Math.min(rng.start || 0, info.pages - 1);
    };
    let page = cite.kind === "whole" ? Math.min(rng.start || 0, info.pages - 1) : locate(info, rng, cite);
    // PDF-Linker lists no paragraphs for a page starting fewer than three,
    // so ¶ 3 of a declaration can be missing, or put on the page before.
    // "pp. 4–6, ¶ 1": in those pages, or at the first of them.
    if (cite.kind === "para" && cite.near) {
      const at = (n) => locate(info, rng, { ...cite, kind: "page", n });
      const first = at(cite.near.n);
      if (first != null) {
        const last = Math.max(first, at(cite.near.to) ?? first);
        const seen = [info, own[file]].map((i) => i && paraPage(i, { ...rng, start: first, end: last, exhibit: true }, cite.n)).find((g) => g && g.sure);
        return { file, page: seen ? seen.page : first, exact: true, how, ...(seen || own[file] ? {} : { unsure: true }) };
      }
    }
    if (cite.kind === "para" && !paraPage(info, rng, cite.n, cite.exhibit).sure) {
      const got = own[file] && paraPage(own[file], rng, cite.n, cite.exhibit);
      if (got && got.sure) page = got.page;
      else if (!own[file]) return { file, page: page == null ? Math.min(rng.start || 0, info.pages - 1) : page, exact: page != null, how, unsure: true };
    } else if (page == null && cite.exhibit != null) {
      if (own[file]) page = locate(own[file], rng, cite);
      else return { file, page: Math.min(rng.start || 0, info.pages - 1), exact: false, how, unsure: true };
    }
    return page == null ? { file, page: begin(), exact: false, how } : { file, page, exact: true, how };
  };
  // The exhibits of a declaration standing in a larger PDF come after its own
  // pages, which its bookmark, or the pages given by hand, may end at: on to
  // the next declaration.
  const behind = (file, rng, how) => {
    const info = files[file];
    if (cite.exhibit == null || rng.exhibit || rng.end == null || rng.end >= info.pages - 1) return null;
    const starts = cite.key === OPP_KEY ? [] : [...(info.outline || []).filter(([, title]) => outlineKind(title) === "declaration").map(([, , page]) => page), ...(file === citing ? inside.map(([page]) => page) : [])].filter((p) => p > rng.end);
    const got = land(file, { ...rng, end: starts.length ? Math.min(...starts) - 1 : info.pages - 1 }, how);
    return got.exact || got.unsure ? got : null;
  };
  const one = placeKey(cite);
  if (one && has(matches || {}, one) && files[matches[one].file]) {
    const m = matches[one];
    return { file: m.file, page: Math.min(Math.max(1, m.start || 1), files[m.file].pages) - 1, exact: true, how: "place" };
  }
  const key = matchKeys(cite).find((k) => has(matches || {}, k));
  if (key) {
    const got = matchRange(matches[key], files);
    if (!got) return null;
    // A brief's own page 13 before one of an exhibit attached to it.
    if (key.startsWith("text|") && !matches[key].end && cite.kind === "page" && isPartyBrief(got.file)) {
      const its = land(got.file, { ...got.rng, end: Math.max(got.rng.start, briefEnd(files[got.file])) }, "match");
      if (its.exact) return its;
    }
    if (key === OPP_KEY && !matches[key].end) got.rng.end = Math.max(got.rng.start, briefEnd(files[got.file]));
    const at = land(got.file, key.includes("#") ? { ...got.rng, exhibit: true } : got.rng, "match");
    // The match's pages leave this cite out, and the whole PDF is the source
    // by its name: a match made to reach one paragraph must not lose the rest
    // (the owner, 2026-12-30: "it broke the other links").
    if (at.exact || key.includes("#")) return at;
    const more = behind(got.file, got.rng, "match");
    if (more) return more;
    if (!titleNames(got.file.replace(/\.pdf$/i, ""), cite.key)) return at;
    const all = land(got.file, { ...got.rng, start: 0, end: files[got.file].pages - 1 }, "match");
    return all.exact || all.unsure ? all : at;
  }
  const holders = (but) => Object.keys(files).filter((f) => !but.includes(f) && has(files[f].exhibits || {}, String(cite.exhibit)));
  const marked = (f) => !!files[f] && !!bookmarkRange(files[f], cite.exhibit, 0, files[f].pages - 1);
  const markers = (but) => Object.keys(files).filter((f) => !but.includes(f) && marked(f));
  const whole = (file) => ({ start: 0, end: files[file].pages - 1, numbering: "auto" });
  if (cite.key === "ex") {
    if (cite.exhibit == null) return null;
    const got = holders([citing]);
    if (got.length === 1) return land(got[0], whole(got[0]), "auto");
    // None apart, and the brief's own PDF carries it behind the brief.
    if (!got.length && files[citing] && has(files[citing].exhibits || {}, String(cite.exhibit))) return land(citing, whole(citing), "auto");
    // No cover sheet anywhere: the one PDF bookmarked with it, the same way.
    if (got.length) return null;
    const by = markers([citing]);
    if (by.length === 1) return land(by[0], whole(by[0]), "auto");
    if (!by.length && marked(citing)) return land(citing, whole(citing), "auto");
    return null;
  }
  const opp = cite.key === OPP_KEY && oppositionOf(files);
  let src = opp ? { file: opp, rng: { start: 0, end: briefEnd(files[opp]), numbering: "auto" } } : autoRange(cite.key, files);
  if (!src && files[citing]) {
    const mine = inside.filter(([, title]) => titleNames(title, cite.key));
    if (mine.length === 1) {
      const next = inside.find(([page]) => page > mine[0][0]);
      src = { file: citing, rng: { start: mine[0][0], end: next ? next[0] - 1 : files[citing].pages - 1, numbering: "auto" } };
    }
  }
  if (!src) return null;
  const at = land(src.file, src.rng, "auto");
  if (at.exact || cite.exhibit == null) return at;
  const more = behind(src.file, src.rng, "auto");
  if (more) return more;
  // The declaration holds no such exhibit: exhibits filed apart.
  let apart = holders([citing, src.file]);
  if (!apart.length) apart = markers([citing, src.file]);
  if (apart.length === 1) { const other = land(apart[0], whole(apart[0]), "auto"); if (other.exact) return other; }
  return at;
}
/** A cite's name in words: "Marsh Decl., ¶ 5", "Ex. 3, p. 12", "Pltf. Compendium". */
export function citeName(c) {
  if (c.kind === "whole") return c.source;
  return [c.key === "ex" ? "" : c.source, locatorText(c)].filter(Boolean).join(", ");
}
