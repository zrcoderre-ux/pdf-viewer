// objections.js — a case folder's evidentiary objections read into a grid, each
// ruled Sustained or Overruled, and the rulings written out as the list a
// tentative ruling carries (text-reader.js, "OBJECTIONS").
//
// The owner (2026-12-13), of "Evidentiary objection grid. List objections by
// number with blank Sustained/Overruled boxes, then export the list in house
// form": "do it". House form (the ruling house style): "Objections are ruled on
// in list form: number, ruling, ground, code cite. 'Objection 4. Sustained.
// Lacks foundation. (Evid. Code, § 403.)' Each ruling names the evidence it
// addresses …, keyed to the objecting party's own numbering; where some
// objections are not ruled on the numbering skips."
//
// No model reads anything here: the objections are found by their shape in
// the export PDF-Linker wrote. California Rules of Court, rule 3.1354(b) gives
// written objections two shapes, and both are read:
//
//   - a table, which the export draws with │ between its cells and ─ rules
//     ("Material Objected to │ Grounds for Objection │ Ruling"), its cells
//     wrapped a line a row and running on over a page break;
//   - prose: "Objection Number 1", "Material Objected to: …", "Grounds for
//     Objection 1: …".
//
// A table set in columns with no drawn rule at all is not read (stated in
// Design Notes/Objections.md).
//
// Everything here works on the export's own text, so on the pseudonyms: the
// reader shows them as the real names, and what it copies out is the
// pseudonyms again, as every copy from the reader is. The rulings are kept in
// `Objection Rulings.json` in the case folder, which holds numbers, rulings
// and that same pseudonymized text and never a real name the key binds.

import { GUTTER_RE, TRAILER_RE, pageIsNumbered } from "./textdoc.js";

export const RULINGS_FILE = "Objection Rulings.json";
export const FORMAT = 1;
export const RULINGS = ["sustained", "overruled", "part"];
export const RULING_WORDS = { sustained: "Sustained", overruled: "Overruled", part: "Sustained in part and overruled in part" };
export const SECTION_LABEL = "EVIDENTIARY OBJECTIONS";
// Code of Civil Procedure section 437c, subdivision (q): on summary judgment
// or adjudication the court "need rule only on those objections to evidence
// that it deems material to its disposition of the motion".
export const REST_SENTENCE = "The Court rules only on the objections material to the disposition of the motion. (Code Civ. Proc., § 437c, subd. (q).)";

// The grounds a ruling is offered, each with the Evidence Code section the
// list cites for it where the objecting party cited none beside it. Each
// section was read on the day this was written (2026-12-13): § 1200 (the
// hearsay rule), § 403 (the proponent's burden on a preliminary fact), § 702
// (personal knowledge), §§ 210 and 350 (relevant evidence; none else is
// admissible), § 800 (a lay witness's opinion), § 801 (an expert's), § 1401
// (authentication of a writing), §§ 1521 and 1523 (the secondary evidence
// rule; oral testimony of a writing's content), § 352 (undue prejudice). A
// ground with no section is one the Evidence Code has no one section for; it
// prints with the party's own cite, or none.
export const GROUNDS = [
  { id: "hearsay", label: "Hearsay", rx: /hearsay/i, secs: ["1200"] },
  { id: "foundation", label: "Lacks foundation", rx: /foundation/i, secs: ["403"] },
  { id: "knowledge", label: "Lacks personal knowledge", rx: /personal\s+knowledge/i, secs: ["702"] },
  { id: "relevance", label: "Irrelevant", rx: /irrelevan|relevan(?:ce|t)/i, secs: ["210", "350"] },
  { id: "speculation", label: "Speculation", rx: /speculat/i, secs: [] },
  { id: "lay", label: "Improper lay opinion", rx: /(?:lay|improper)\s+opinion/i, secs: ["800"] },
  { id: "expert", label: "Improper expert opinion", rx: /expert\s+opinion/i, secs: ["801"] },
  { id: "legal", label: "Improper legal conclusion", rx: /legal\s+conclusion/i, secs: [] },
  { id: "authentication", label: "Lacks authentication", rx: /(?:lacks?|lack\s+of|not|im?properly|insufficient(?:ly)?)\s+(?:been\s+)?(?:properly\s+)?authenticat|unauthenticated/i, secs: ["1401"] },
  { id: "secondary", label: "Secondary evidence rule", rx: /secondary\s+evidence|best\s+evidence/i, secs: ["1521", "1523"] },
  { id: "prejudice", label: "Undue prejudice", rx: /prejudic/i, secs: ["352"] },
  { id: "argumentative", label: "Argumentative", rx: /argumentative/i, secs: [] },
  { id: "conclusory", label: "Conclusory", rx: /conclusory/i, secs: [] },
  { id: "vague", label: "Vague and ambiguous", rx: /vague|ambiguous/i, secs: [] },
  { id: "misstates", label: "Misstates the evidence", rx: /misstates?|mischaracteriz/i, secs: [] },
];
const GROUND_BY_ID = new Map(GROUNDS.map((g) => [g.id, g]));
export const groundOf = (id) => GROUND_BY_ID.get(id) || null;

// ---- the export's lines -------------------------------------------------------

const BAR_RE = /[│┃]/;
const RULE_RE = /^[\s─━┬┼┴├┤┌┐└┘│┃]*[─━]{3,}[\s─━┬┼┴├┤┌┐└┘│┃]*$/;
const tidy = (s) => String(s || "").replace(/~~/g, "").replace(/\s+/g, " ").trim();

/**
 * The pages' lines with the pleading margin's numbers off, and a full
 * pleading page's footer (what stands under its last numbered line) left out:
 * → [{ page, text }], `page` the index into `pages`.
 */
export function bodyLines(pages) {
  const out = [];
  for (let i = 0; i < (pages || []).length; i++) {
    const lines = (pages[i] && pages[i].lines) || [];
    const numbered = pageIsNumbered(lines);
    let lastAt = -1, lastNum = 0;
    if (numbered) {
      lines.forEach((l, k) => { const m = String(l).match(GUTTER_RE); if (m) { lastAt = k; lastNum = parseInt(m[1], 10); } });
    }
    for (let k = 0; k < lines.length; k++) {
      let t = String(lines[k]);
      if (TRAILER_RE.test(t)) return out;
      if (numbered) {
        if (lastNum >= 25 && k > lastAt) break; // the footer
        const m = t.match(GUTTER_RE);
        if (m) t = t.slice(m[0].length);
      }
      out.push({ page: i, text: t });
    }
  }
  return out;
}

// ---- whose evidence, and which part of it ---------------------------------------

const NAME_STOP = /^(?:in|and|or|filed|submitted|attached|dated|re|iso|offered|to|is|are|at|on|the|as|for|by|with|which|that|paragraphs?|paras?|pars?|exhibits?|exh?s?|page|pages|p|pp|lines?|¶+|§+)$/i;
const NAME_TAIL = /^(?:jr|sr|ii|iii|iv|esq|md|m\.d|phd|ph\.d|dds|cpa)\.?$/i;
const SOURCE_RE = /\b(D(?:eclaration|ECLARATION)|Decl\.|D(?:eposition|EPOSITION)(?:\s+T(?:estimony|ESTIMONY))?|Depo\.|A(?:ffidavit|FFIDAVIT)|T(?:estimony|ESTIMONY))\s+(?:of|OF)\s+((?:[A-Z][\w.'’-]*,?\s*){1,6})/;
const SHORT_SOURCE_RE = /\b([A-Z][\w'’-]+)\s+(Declaration|Decl\.|Deposition|Depo\.)(?!\s+of\b)/g;
const NOT_A_NAME = /^(?:the|this|that|said|same|a|an|supplemental|reply|opposition|moving|attached|foregoing|above|entire|his|her|their|its|see|and|or|in|of)$/i;
const capWord = (w) => (w.length > 1 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w);
/** "Declaration of DANA WHITAKER in Support" → "Whitaker Decl."; "" where the text names none. */
export function sourceLabel(text) {
  const s = String(text || "");
  const m = s.match(SOURCE_RE);
  if (m) {
    const words = [];
    for (const raw of m[2].trim().split(/\s+/)) {
      const w = raw.replace(/[,;:]+$/, "");
      if (!w || NAME_STOP.test(w.replace(/\.$/, ""))) break;
      words.push(w);
      if (/[,;:]$/.test(raw) && !NAME_TAIL.test(w)) break;
    }
    while (words.length > 1 && NAME_TAIL.test(words[words.length - 1])) words.pop();
    if (words.length) {
      const last = capWord(words[words.length - 1].replace(/[.'’]+$/, ""));
      return `${last} ${/^Depo/i.test(m[1]) || /^Testimony/i.test(m[1]) ? "Depo." : "Decl."}`;
    }
  }
  SHORT_SOURCE_RE.lastIndex = 0;
  let sm;
  while ((sm = SHORT_SOURCE_RE.exec(s))) {
    if (!NOT_A_NAME.test(sm[1])) return `${capWord(sm[1])} ${/^Depo/i.test(sm[2]) ? "Depo." : "Decl."}`;
  }
  return "";
}

const listOf = (s) => s.replace(/\s*(?:[-–—]|through|thru|to)\s*/gi, "-").replace(/\s*(?:,\s*and|,|and|&)\s*/gi, ", ").trim();
/**
 * The evidence an objection addresses, short enough for a ruling's list:
 * "Whitaker Decl., ¶ 4, Ex. 18". `source` is what the heading above the
 * objection named, used where the material names no declarant of its own.
 */
export function evidenceLabel(material, source = "") {
  const s = String(material || "");
  const parts = [];
  const who = sourceLabel(s) || source || "";
  if (who) parts.push(who);
  const para = s.match(/(?:¶+|\bParagraphs?|\bParas?\.?|\bPars?\.)\s*(\d+(?:\s*(?:[-–—]|through|thru|to|,\s*and|,|and|&)\s*\d+)*)/i);
  if (para) { const l = listOf(para[1]); parts.push(`${/[-,]/.test(l) ? "¶¶" : "¶"} ${l}`); }
  const span = s.match(/\b(\d{1,4}):(\d{1,2})\s*(?:[-–—]|through|to)\s*(?:(\d{1,4}):)?(\d{1,2})\b/);
  const lines = span ? null : s.match(/\b(?:page|p\.)\s*(\d{1,4}),?\s*lines?\s*(\d{1,2})(?:\s*(?:[-–—]|through|to)\s*(\d{1,2}))?/i);
  const one = span || lines ? null : s.match(/\b(?:p\.|page|at)\s*(\d{1,4}):(\d{1,2})\b/i);
  if (span) parts.push(span[3] && span[3] !== span[1] ? `${span[1]}:${span[2]}-${span[3]}:${span[4]}` : `${span[1]}:${span[2]}-${span[4]}`);
  else if (lines) parts.push(`${lines[1]}:${lines[2]}${lines[3] ? "-" + lines[3] : ""}`);
  else if (one) parts.push(`${one[1]}:${one[2]}`);
  const ex = s.match(/\b(?:Exhibits?|Exhs?\.|Exs?\.)\s*["“]?([A-Z]{1,3}|\d{1,4})\b/);
  if (ex) parts.push(`Ex. ${ex[1]}`);
  return parts.join(", ");
}

// ---- the grounds a party stated ---------------------------------------------------

const EVID_RE = /Evid(?:ence|\.)?\s*Code,?\s*(?:§+|sections?|secs?\.?)\s*(\d+(?:\.\d+)?(?:\s*(?:,\s*and|,|and|&|[-–—]|through)\s*(?:§+\s*)?\d+(?:\.\d+)?)*)/gi;
function sectionsIn(text) {
  const out = [];
  EVID_RE.lastIndex = 0;
  let m;
  while ((m = EVID_RE.exec(text))) {
    for (const piece of m[1].replace(/§+/g, "").replace(/\s*(?:[-–—]|through)\s*/gi, "-").split(/\s*(?:,\s*and|,|and|&)\s*/i)) {
      const p = piece.trim();
      if (p && !out.includes(p)) out.push(p);
    }
  }
  return out;
}
/**
 * The grounds a party's "Grounds for Objection" names, in the order it names
 * them: → [{ id, label, secs }], `secs` the Evidence Code sections the party
 * cited with that ground (what stands between it and the next ground), else
 * the list's own.
 */
export function statedGrounds(text) {
  const s = String(text || "");
  const found = [];
  for (const g of GROUNDS) {
    const m = s.match(g.rx);
    if (m) found.push({ g, at: m.index });
  }
  found.sort((a, b) => a.at - b.at);
  return found.map((f, i) => {
    const theirs = sectionsIn(s.slice(f.at, i + 1 < found.length ? found[i + 1].at : s.length));
    return { id: f.g.id, label: f.g.label, secs: theirs.length ? theirs : f.g.secs.slice() };
  });
}

// ---- reading the objections ---------------------------------------------------------

const CELL_START_RE = /^(?:Objection\s*(?:No\.?|Number|Num\.?|#)?\s*)?(\d{1,3})\s*[.):]\s*(.*)$/i;
const CELL_WORD_START_RE = /^Objection\s*(?:No\.?|Number|Num\.?|#)?\s*(\d{1,3})\b\s*[.):\-–—]?\s*(.*)$/i;
const NUM_CELL_RE = /^(?:Objection\s*(?:No\.?|Number|Num\.?|#)?\s*)?(\d{1,3})\s*[.):]?$/i;
const PROSE_START_RE = /^\s*(?:EVIDENTIARY\s+)?OBJECTION\s*(?:NO\.?|NUMBER|NUM\.?|#)?\s*(\d{1,3})\s*(?:[:.)\-–—]+\s*(.*))?$/i;
const BARE_START_RE = /^\s*(\d{1,3})\.\s+(\S.*)$/;
const GROUNDS_LBL_RE = /^\s*(?:(?:Grounds?|Bas[ie]s)(?:\s+(?:for|of)\s+(?:the\s+)?Objections?)?(?:\s*(?:No\.?|Number|#)?\s*\d{1,3})?\s*[:.\-–—]|Objections?\s*:)\s*(.*)$/i;
const MATERIAL_LBL_RE = /^\s*(?:(?:Material|Evidence|Statements?|Testimony)\s+Objected\s+to|Objectionable\s+(?:Material|Statements?|Evidence|Testimony))\s*[:.\-–—]?\s*(.*)$/i;
const RULING_LBL_RE = /^\s*(?:(?:The\s+)?Court['’]?s?\s+)?Ruling(?:\s+on\s+(?:the\s+)?Objection)?(?:\s*(?:No\.?|Number|#)?\s*\d{1,3})?\s*[:.\-–—]|^\s*[\[(_☐□\s]*\]?\s*Sustained\s*[:_\])]|^\s*Sustained\s*$|^\s*Overruled\s*[:_]/i;
const MID_GROUNDS_RE = /\s(?:Grounds?|Bas[ie]s)(?:\s+(?:for|of)\s+(?:the\s+)?Objections?)?(?:\s*(?:No\.?|Number|#)?\s*\d{1,3})?\s*:\s/i;
const HEADING_RE = /\bOBJECTIONS?\s+TO\b/i;
const END_RE = /^\s*Dated?\s*:|Respectfully\s+submitted/i;
const ORDER_RE = /^\s*\[?\s*PROPOSED\s*\]?\s+ORDER\b|^\s*IT\s+IS\s+SO\s+ORDERED/i;

function roleOf(text) {
  const t = tidy(text).toLowerCase();
  if (!t) return null;
  if (/^(?:no\.?|#|number|obj(?:ection)?\.?\s*(?:no\.?|#|number))$/.test(t)) return "num";
  if (/ruling|sustain|overrul/.test(t)) return "ruling";
  if (/ground|basis|bases/.test(t)) return "grounds";
  if (/response|reply/.test(t)) return "response";
  if (/material|evidence|objection|statement|testimony|declaration/.test(t)) return "material";
  return null;
}
function defaultRoles(n) {
  if (n >= 4) return ["num", "material", "grounds", "ruling"].concat(new Array(n - 4).fill(null));
  return ["material", "grounds", "ruling"].slice(0, n);
}
/** The roles a table's first rows give its columns, or null where they are not a header. */
function headerRoles(rows) {
  if (!rows.length || rows.length > 4) return null;
  const n = Math.max(...rows.map((r) => r.length));
  const cols = [];
  for (let c = 0; c < n; c++) cols.push(tidy(rows.map((r) => r[c] || "").join(" ")));
  if (cols.some((c) => c.length > 60 || CELL_START_RE.test(c))) return null;
  const roles = cols.map(roleOf);
  if (!roles.some((r) => r === "material" || r === "grounds" || r === "ruling")) return null;
  for (const want of ["material", "grounds"]) {
    if (roles.includes(want)) continue;
    const at = roles.findIndex((r) => r == null);
    if (at >= 0) roles[at] = want;
  }
  return roles;
}

/**
 * Each paragraph of a table's Grounds column (`cells`: a run of filled cells,
 * ended by an empty one or a rule) given to the objection it answers: the
 * last one that started at or above the paragraph's first row, or the next
 * one where that starts within two rows below it and the last one's own
 * material has already ended. A paragraph above the first objection goes to
 * it only from within two rows and inside the same drawn table: a caption
 * boxed with │ ("Case No.: … Hearing Date: … Complaint Filed: …" in its
 * right-hand cell) is a table read with no header, and its right-hand column
 * stood where a Grounds column stands and was given whole to Objection 1.
 */
function assignGrounds(tabled, cells) {
  const blocks = [];
  let open = null;
  for (const c of cells) {
    if (c.rule || !c.text) { open = null; continue; }
    if (!open || open.seg !== c.seg) blocks.push((open = { row: c.row, seg: c.seg, tbl: c.tbl, text: [] }));
    open.text.push(c.text);
  }
  for (const b of blocks) {
    let prev = null, next = null;
    for (const o of tabled) {
      if (o.row <= b.row) prev = o;
      else { next = o; break; }
    }
    if (prev && prev.seg !== b.seg && next && next.seg === b.seg && next.row - b.row <= 2) prev = null;
    const near = next && next.seg === b.seg && next.row - b.row <= 2;
    const to = near && (!prev || b.row > prev.matEnd) ? next : prev || (near && next.tbl === b.tbl ? next : null);
    if (to) to.grounds += (to.grounds ? " " : "") + b.text.join(" ");
  }
}

/**
 * The objections in a document's pages ({ lines } each, as textdoc.readExport
 * gives them): → [{ id, n, set, page, material, grounds, source, evidence,
 * stated }]. `page` is the index of the page the objection starts on; `id`
 * is its number, with its set in front ("2:1") where the document numbers a
 * second run from 1; `stated` is statedGrounds of its grounds.
 */
export function parseObjections(pages) {
  const lines = bodyLines(pages);
  let found = readLines(lines, false);
  // A document that numbers its objections bare ("1. Whitaker Decl., ¶ 4 …")
  // is read that way only where it words none of them "Objection No. 1".
  if (found.length < 2) {
    const bare = readLines(lines, true);
    if (bare.length > found.length) found = bare;
  }
  return found;
}

function readLines(lines, bare) {
  const out = [];
  let table = null, roles = null, cur = null, field = "material", lastN = 0, set = 1, source = "";
  // A table's rows in their order through the document, and the Grounds
  // column's cells with the row each stands on: the columns of a table ruled
  // only between its columns are each written at their own leading, so a
  // ground's first line can stand a row above the objection it answers
  // (assignGrounds). `seg` counts the headings and prose objections between
  // tables, which a ground never crosses.
  // `tbl` counts the drawn tables, so a paragraph above the first objection
  // is never taken from another table (a boxed caption's).
  let rowAt = 0, seg = 0, tbl = 0;
  const cells = [], tabled = [];
  const start = (n, page, mode, fresh) => {
    // The party's own numbering, in its order: the next few numbers, or a
    // second run from 1 where a table or a heading has just opened one. A
    // number anywhere else is the text's ("Evid. Code section / 1200.").
    if (!(n >= 1)) return false;
    if (lastN && n === 1 && fresh) set += 1;
    else if (lastN ? !(n > lastN && n <= lastN + 5) : !fresh && n > 5) return false;
    lastN = n;
    cur = { id: set > 1 ? `${set}:${n}` : String(n), n, set, page, mode, material: "", grounds: "", source };
    if (mode === "table") { cur.row = rowAt; cur.matEnd = rowAt; cur.seg = seg; cur.tbl = tbl; tabled.push(cur); } else seg += 1;
    out.push(cur);
    field = "material";
    return true;
  };
  const add = (key, text) => { if (cur && text) cur[key] += (cur[key] ? " " : "") + text; };
  let fresh = true; // nothing read yet under the heading or table header last met
  const row = (rowCells, page) => {
    const r = roles || defaultRoles(rowCells.length);
    const numCol = r.indexOf("num"), matCol = r.indexOf("material"), grdCol = r.indexOf("grounds");
    let mat = matCol >= 0 ? rowCells[matCol] || "" : "";
    if (numCol >= 0) {
      const m = (rowCells[numCol] || "").match(NUM_CELL_RE);
      if (m) start(parseInt(m[1], 10), page, "table", fresh);
    } else {
      const m = mat.match(CELL_WORD_START_RE) || mat.match(CELL_START_RE);
      if (m && start(parseInt(m[1], 10), page, "table", fresh)) mat = m[2] || "";
    }
    fresh = false;
    if (grdCol >= 0) cells.push({ row: rowAt, seg, tbl, text: (rowCells[grdCol] || "").trim() });
    if (cur && cur.mode === "table" && mat) { add("material", mat); cur.matEnd = rowAt; }
    rowAt += 1;
  };
  const settleHeader = (page) => {
    const pending = table.pending;
    table.pending = null;
    const got = headerRoles(pending.map((p) => p.cells));
    if (got) { roles = got; fresh = true; return; }
    for (const p of pending) row(p.cells, p.page);
  };
  for (const { page, text } of lines) {
    if (RULE_RE.test(text)) {
      if (table && table.pending) settleHeader(page);
      if (/[┴└┘]/.test(text) && !/[┼├┤]/.test(text)) table = null; // its last rule
      else if (!table || /[┬┌┐]/.test(text)) { table = { pending: [] }; tbl += 1; } // its first: a header may follow
      cells.push({ row: rowAt, seg, rule: true });
      continue;
    }
    if (BAR_RE.test(text)) {
      const cells = text.split(BAR_RE).map((c) => c.trim());
      if (!table) { table = { pending: [] }; tbl += 1; }
      if (table.pending) {
        table.pending.push({ cells, page });
        if (table.pending.length > 4) settleHeader(page);
      } else row(cells, page);
      continue;
    }
    if (!text.trim()) continue;
    if (table) { if (table.pending) settleHeader(page); table = null; }
    if (ORDER_RE.test(text)) break; // a proposed order lists the numbers over again
    if (END_RE.test(text)) { cur = null; continue; }
    let m;
    if ((m = text.match(PROSE_START_RE)) && start(parseInt(m[1], 10), page, "prose", fresh || lastN > 0)) {
      fresh = false;
      takeProse(m[2] || "");
      continue;
    }
    if (HEADING_RE.test(text) && (!cur || cur.mode === "table" || text === text.toUpperCase())) {
      const who = sourceLabel(text);
      if (who) source = who;
      cur = null;
      fresh = true;
      seg += 1;
      continue;
    }
    if (bare && (m = text.match(BARE_START_RE)) && parseInt(m[1], 10) === (fresh && lastN ? 1 : lastN + 1) && start(parseInt(m[1], 10), page, "prose", fresh)) {
      fresh = false;
      takeProse(m[2]);
      continue;
    }
    if (!cur || cur.mode !== "prose") {
      // A heading that names the evidence without the word "objection".
      if (!cur && text === text.toUpperCase()) { const who = sourceLabel(text); if (who) source = who; }
      continue;
    }
    if (RULING_LBL_RE.test(text)) { field = "skip"; continue; }
    if ((m = text.match(MATERIAL_LBL_RE))) { field = "material"; takeProse(m[1]); continue; }
    if ((m = text.match(GROUNDS_LBL_RE))) { field = "grounds"; add("grounds", m[1].trim()); continue; }
    takeProse(text);
  }
  function takeProse(text) {
    const t = String(text || "").trim();
    if (!t || field === "skip") return;
    if (RULING_LBL_RE.test(t)) { field = "skip"; return; }
    const mid = field === "material" ? t.match(MID_GROUNDS_RE) : null;
    if (mid) {
      add("material", t.slice(0, mid.index).trim());
      field = "grounds";
      add("grounds", t.slice(mid.index + mid[0].length).trim());
      return;
    }
    add(field, t);
  }
  assignGrounds(tabled, cells);
  return out
    .map((o) => {
      const material = tidy(o.material), grounds = tidy(o.grounds);
      return { id: o.id, n: o.n, set: o.set, page: o.page, material, grounds, source: o.source, evidence: evidenceLabel(material, o.source), stated: statedGrounds(grounds) };
    })
    .filter((o) => o.material || o.grounds);
}

// ---- the rulings kept --------------------------------------------------------------

/** The store read from `Objection Rulings.json`'s text ({ format, options, docs } always). */
export function parseStore(text) {
  const empty = { format: FORMAT, options: {}, docs: {} };
  let data;
  try { data = JSON.parse(text); } catch { return empty; }
  if (!data || typeof data !== "object" || data.format !== FORMAT) return empty;
  return {
    format: FORMAT,
    options: data.options && typeof data.options === "object" ? data.options : {},
    docs: data.docs && typeof data.docs === "object" ? data.docs : {},
  };
}
export function storeText(store) {
  return JSON.stringify({ format: FORMAT, options: store.options || {}, docs: store.docs || {} }, null, 1) + "\n";
}
const cleanRuling = (r) => {
  const out = {};
  if (r && RULINGS.includes(r.ruling)) out.ruling = r.ruling;
  if (r && Array.isArray(r.grounds) && r.grounds.length) out.grounds = r.grounds.filter((g) => GROUND_BY_ID.has(g));
  if (out.grounds && !out.grounds.length) delete out.grounds;
  if (r && typeof r.text === "string" && r.text.trim()) out.text = r.text.trim();
  if (r && typeof r.evidence === "string") out.evidence = r.evidence.trim(); // "" is an answer: no label
  return out;
};
/** What is kept for objection `id` of document `name` ({} where nothing). */
export function rulingOf(store, name, id) {
  const d = store && store.docs && store.docs[name];
  return (d && d.rulings && d.rulings[id]) || {};
}
/** `store` with `patch` laid over objection `id` of document `name`; an entry left saying nothing is dropped. */
export function withRuling(store, name, id, patch) {
  const docs = { ...(store.docs || {}) };
  const d = { ...(docs[name] || {}), rulings: { ...((docs[name] && docs[name].rulings) || {}) } };
  const merged = { ...d.rulings[id], ...patch };
  for (const k of Object.keys(merged)) if (merged[k] == null) delete merged[k];
  const next = cleanRuling(merged);
  if (Object.keys(next).length) d.rulings[id] = next; else delete d.rulings[id];
  if (Object.keys(d.rulings).length || d.title) docs[name] = d; else delete docs[name];
  return { ...store, docs };
}
export function withTitle(store, name, title) {
  const docs = { ...(store.docs || {}) };
  const d = { ...(docs[name] || { rulings: {} }) };
  if (title && title.trim()) d.title = title.trim(); else delete d.title;
  if (Object.keys(d.rulings || {}).length || d.title) docs[name] = d; else delete docs[name];
  return { ...store, docs };
}
export function withOption(store, key, on) {
  const options = { ...(store.options || {}) };
  if (on) options[key] = true; else delete options[key];
  return { ...store, options };
}
/** A row's ruling moved to `ruling` ("" clears it): one stated ground is taken with Sustained, none kept with Overruled. */
export function rulingPatch(obj, kept, ruling) {
  if (!ruling) return { ruling: null };
  if (ruling === "overruled") return { ruling, grounds: null };
  const had = kept && kept.grounds && kept.grounds.length ? kept.grounds : null;
  return { ruling, grounds: had || (obj.stated.length === 1 ? [obj.stated[0].id] : null) };
}
/** How many of `objections` carry a ruling in `store`. */
export function ruledCount(store, name, objections) {
  return (objections || []).filter((o) => RULINGS.includes(rulingOf(store, name, o.id).ruling)).length;
}

// ---- the list a ruling carries -------------------------------------------------------

const numOrder = (a, b) => parseFloat(a) - parseFloat(b) || String(a).localeCompare(String(b));
const lowerFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
const closed = (s) => (/[.!?)”"]$/.test(s) ? s : s + ".");
/**
 * The ground and its code cite as the list prints them, from the grounds
 * ticked: "Hearsay; lacks foundation. (Evid. Code, §§ 403, 1200.)". The
 * sections are the objecting party's where it cited any with that ground
 * (`obj.stated`), else the list's own. "" where none is ticked.
 */
export function groundText(obj, ids) {
  const picked = (ids || []).map((id) => ((obj && obj.stated) || []).find((s) => s.id === id) || (GROUND_BY_ID.has(id) ? { ...GROUND_BY_ID.get(id) } : null)).filter(Boolean);
  if (!picked.length) return "";
  const words = picked.map((g, i) => (i ? lowerFirst(g.label) : g.label)).join("; ");
  const secs = [];
  for (const g of picked) for (const s of g.secs || []) if (!secs.includes(s)) secs.push(s);
  secs.sort(numOrder);
  return `${words}.${secs.length ? ` (Evid. Code, ${secs.length > 1 || /-/.test(secs[0]) ? "§§" : "§"} ${secs.join(", ")}.)` : ""}`;
}
/** What follows "Objection N" for a ruling: " Sustained. Lacks foundation. (Evid. Code, § 403.)". */
export function rulingTail(obj, kept) {
  const k = kept || {};
  if (!RULINGS.includes(k.ruling)) return "";
  const said = k.text ? closed(k.text) : k.ruling === "overruled" ? "" : groundText(obj, k.grounds);
  return ` ${RULING_WORDS[k.ruling]}.${said ? " " + said : ""}`;
}
/** The evidence label a row prints: what was typed for it (even nothing), else what was read. */
export function evidenceOf(obj, kept) {
  return kept && typeof kept.evidence === "string" ? kept.evidence : obj.evidence || "";
}
/** One objection's line: "Objection 4 (Vega Decl., ¶ 6). Sustained. Lacks foundation. (Evid. Code, § 403.)"; "" where it is not ruled on. */
export function houseLine(obj, kept) {
  const tail = rulingTail(obj, kept);
  if (!tail) return "";
  const ev = evidenceOf(obj, kept);
  return `Objection ${obj.n}${ev ? ` (${ev})` : ""}.${tail}`;
}
/**
 * A document's rulings as lines, in the party's numbering, the ones not
 * ruled on skipped. With `group`, a run of two or more consecutive
 * objections ruled in the same words is one line ("Objections 5 through
 * 9. Overruled."), which names no evidence.
 */
export function houseLines(objections, store, name, { group = false } = {}) {
  const out = [];
  const rows = (objections || []).map((o) => ({ o, tail: rulingTail(o, rulingOf(store, name, o.id)) }));
  for (let i = 0; i < rows.length; i++) {
    const { o, tail } = rows[i];
    if (!tail) continue;
    let j = i;
    if (group) while (j + 1 < rows.length && rows[j + 1].tail === tail && rows[j + 1].o.set === o.set && rows[j + 1].o.n === rows[j].o.n + 1) j++;
    if (j > i) {
      out.push(`Objections ${o.n} ${j === i + 1 ? "and" : "through"} ${rows[j].o.n}.${tail}`);
      i = j;
    } else out.push(houseLine(o, rulingOf(store, name, o.id)));
  }
  return out;
}
/**
 * The whole section for a ruling: the label, then each document's rulings
 * (under its title where more than one document carries any), then, with
 * the `rest` option and an objection left unruled, the one sentence that the
 * rest need no ruling. `docs` is [{ name, title, objections }]. "" where
 * nothing is ruled on.
 */
export function houseList(docs, store) {
  const opt = (store && store.options) || {};
  const blocks = [];
  let unruled = 0;
  for (const d of docs || []) {
    const lines = houseLines(d.objections, store, d.name, { group: !!opt.group });
    if (lines.length) blocks.push({ d, lines });
    unruled += (d.objections || []).length - ruledCount(store, d.name, d.objections);
  }
  if (!blocks.length) return "";
  const out = [SECTION_LABEL, ""];
  if (opt.rest && unruled) out.push(REST_SENTENCE, "");
  for (const b of blocks) {
    if (blocks.length > 1) out.push(`${titleOf(store, b.d)}:`, "");
    out.push(...b.lines, "");
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join("\n") + "\n";
}
/** A document's title in the list: what was typed for it, else its own. */
export function titleOf(store, d) {
  const kept = store && store.docs && store.docs[d.name];
  return (kept && kept.title) || d.title || d.name;
}

/** Whether a folder document's name says it carries objections. */
export function nameSaysObjections(name) {
  return /objection/i.test(String(name || ""));
}
