// separate-statement.js — a separate statement's facts read out of its export
// as a table (text-reader.js, "FACT TABLE").
//
// The owner (2026-12-13), of a "separate statement table view. Parse the UMF
// columns into a sortable grid with fact, evidence, and response, and filter
// to 'Disputed' only": "do it".
//
// PDF-Linker folds each row of a separate statement's ruled grid into one
// export line of cells behind pipes (`_fold_ruled_rows`):
//
//    3  | 15. Plaintiff took possession … Evidence: Marsh Decl., ¶ 4. | 15. Undisputed. | … |
//
// with a `| --- | --- |` rule row after the FIRST row of each page's grid,
// whether that row is the header or not. This module reads those lines and
// nothing else: the header's words say which column is the fact, the
// response and the reply; a row with no number of its own is the row
// before's, run over a page; the fact's evidence is cut from it at
// "Evidence:" or at the first record cite; and the response's opening words
// say whether the fact is disputed. Nothing is inferred beyond that: a
// response that opens with neither word reads "Unclear", never a guess.
//
// Pure: no DOM. The text is the export's own (pseudonyms), so everything here
// reads shapes (a capitalised word before "Decl."), never a name.

/** A line's table cells, or null where it is no table row. The gutter number, if any, is dropped. */
export function rowCells(line) {
  const m = /^\s*(?:\d{1,2}\s{2,})?(\|.*\|)\s*$/.exec(String(line || ""));
  if (!m) return null;
  return m[1].slice(1, -1).split("|").map((c) => c.trim());
}
/** True for the rule row PDF-Linker writes under a page's first row. */
export function isRuleRow(cells) {
  return !!cells && cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

const HEADER_WORD_RE = /\bfacts?\b|\bevidence\b|\brespon[sd]|\breply\b|\bundisputed\b|\bdisputed\b|\bissues?\b|^(?:no\.?|#|number)$/i;
// A number column's heading: "No.", "#", "UMF", "Fact No.", "Undisputed
// Material Fact No.". A bare "Fact" or "Facts" heads the facts themselves
// (owner, 2026-12-17: a statement headed "No. | Fact | Supporting Evidence"
// showed every fact blank, its fact column read as a second number column).
const NUMBER_HEAD_RE = /^(?:no\.?|#|number|(?:umf|uf|amf|pamf|damf|ssuf|issue)\s*(?:no\.?|#|number)?|(?:(?:the\s+)?(?:moving\s+party'?s\s+|opposing\s+party'?s\s+)?(?:(?:additional|undisputed|disputed)\s+)?(?:material\s+)?facts?)\s*(?:no\.?|#|number))$/i;
const LEAD_NUMBER_RE = /^(\d{1,4})\s*[.):]\s*/;
const BARE_NUMBER_RE = /^(\d{1,4})\s*[.):]?$/;

/**
 * True where the cells are a table's header: every cell that says anything
 * names a column, and none is a sentence, a cite or a numbered fact (a
 * response run over a row says "Evidence:" too).
 */
export function isHeaderRow(cells) {
  if (!cells || !cells.length) return false;
  const said = cells.filter((c) => c);
  if (!said.length) return false;
  return said.every((c) => c.length <= 200 && HEADER_WORD_RE.test(c)
    && (NUMBER_HEAD_RE.test(c) || !/\d|[:;¶§]|[.?!](?:\s|$)/.test(c)));
}

/**
 * What each column holds, from a header's words: "number", "fact" (the fact
 * and, in most statements, its evidence), "evidence", "response", "reply",
 * or "other". With no header the columns are read by their count, as Cal.
 * Rules of Court, rule 3.1350(h) lays them out: fact, response, reply.
 */
export function columnRoles(header, width) {
  const n = header ? header.length : width;
  if (!header) {
    const base = ["fact", "response", "reply"];
    return Array.from({ length: n }, (_x, i) => base[i] || "other");
  }
  const roles = header.map((h) => {
    const t = h.replace(/\s+/g, " ").trim();
    if (NUMBER_HEAD_RE.test(t)) return "number";
    // Where two headings were read into one cell ("Moving Party's Undisputed
    // Material Opposing Party's Response and Fact and Supporting Evidence",
    // the owner's 2026-12-17 statement), the one it opens with is the
    // column's: that cell holds the facts, its response column empty.
    const at = (re) => { const m = re.exec(t); return m ? m.index : Infinity; };
    const first = [["reply", at(/\breply\b/i)], ["response", at(/respon[sd]/i)], ["fact", at(/\bfacts?\b|\bissues?\b|\bundisputed\b/i)]]
      .reduce((a, b) => (b[1] < a[1] ? b : a));
    if (first[1] < Infinity) return first[0];
    if (/\bevidence\b/i.test(t)) return "evidence";
    return "other";
  });
  // One of each: a second "response" is the reply, a second "fact" is other.
  const seen = new Set();
  return roles.map((r) => {
    if (r === "other" || !seen.has(r)) { seen.add(r); return r; }
    if (r === "response" && !seen.has("reply")) { seen.add("reply"); return "reply"; }
    return "other";
  });
}

// Where a fact's supporting evidence starts when no "Evidence:" says so: the
// first record cite that opens a sentence or a parenthetical. The shapes are
// PDF-Linker's sources (`_xr_sources`): a declaration or deposition by
// surname, either way round, and an exhibit.
const EVIDENCE_LABEL_RE = /(?:^|[\s(])((?:supporting\s+)?evidence(?:\s+in\s+support(?:\s+thereof)?)?\s*:\s*)/i;
const CITE_START_RE = new RegExp(
  "(?:[A-Z][A-Za-z'’-]+\\s+(?:(?:Supp(?:l|lemental)?\\.?|Reply|Further)\\s+)?(?:Declaration|Decl\\.?|Dec\\.|Deposition|Depo\\.?|Dep\\.)(?![A-Za-z])"
  + "|(?:Declaration|Decl\\.|Deposition|Depo\\.)\\s+of\\s+[A-Z]"
  + "|(?:Exhibits?|Exhs?\\.|Exs?\\.)\\s*[\"“]?[A-Z0-9])", "g");

/** A fact cell cut into { fact, evidence }; the evidence is "" where nothing marks it. */
export function splitEvidence(text) {
  const s = String(text || "").trim();
  const lab = EVIDENCE_LABEL_RE.exec(s);
  if (lab) {
    const at = lab.index + lab[0].length - lab[1].length;
    const fact = s.slice(0, at).replace(/[\s(]+$/, "");
    if (fact) return { fact, evidence: s.slice(at + lab[1].length).trim() };
  }
  CITE_START_RE.lastIndex = 0;
  let m;
  while ((m = CITE_START_RE.exec(s))) {
    const before = s.slice(0, m.index);
    // A sentence's end (or an opening parenthesis after one) stands before it.
    const lead = /([.?!]["”’)]*)\s+((?:\(|\[)?(?:see,?\s+(?:e\.g\.,?\s+)?)?)$/i.exec(before);
    if (!lead) continue;
    const at = before.length - lead[2].length;
    const fact = s.slice(0, at).trim();
    if (!fact) continue;
    return { fact, evidence: s.slice(at).trim() };
  }
  return { fact: s, evidence: "" };
}

export const STATUS = ["disputed", "partial", "objection", "unclear", "none", "qualified", "undisputed"];
export const STATUS_WORDS = {
  disputed: "Disputed", partial: "Disputed in part", objection: "Objection", unclear: "Unclear",
  none: "No response", qualified: "Undisputed, qualified", undisputed: "Undisputed",
};
/** The filter a status is counted under: "disputed", "undisputed" or "other". */
export function statusGroup(status) {
  if (status === "disputed" || status === "partial") return "disputed";
  if (status === "undisputed" || status === "qualified") return "undisputed";
  return "other";
}
const UNDISPUTED_LEAD_RE = /^(?:undisputed|not\s+disputed|no\s+dispute|admitted?|uncontested|not\s+contested|agreed)\b/i;
const DISPUTED_LEAD_RE = /^(?:disputed?|denied|deny|denies|contested|controverted)\b/i;
const OBJECTION_LEAD_RE = /^(?:objections?|objected)\b/i;
const IN_PART_RE = /\bin\s+part\b|\bpartially\b|\bpartly\b/i;
const A_DISPUTE_RE = /(?<!un)(?<!not\s)\bdisputed?\b|\bdenied\b|\bdenies\b/i;
const A_QUALIFIER_RE = /\bbut\b|\bexcept\b|\bhowever\b|\bimmaterial\b|\birrelevant\b|\bobjections?\b|\bto\s+the\s+extent\b/i;

/**
 * How a response answers its fact, by its opening words alone: one of STATUS.
 * "Undisputed that …. Disputed that …" is "partial"; "Undisputed, but
 * immaterial" is "qualified"; a response opening with neither word is
 * "unclear".
 */
export function responseStatus(text) {
  const s = String(text || "").replace(LEAD_NUMBER_RE, "").replace(/^[\s"“(]+/, "")
    .replace(/^(?:[A-Za-z.'’-]+\s+){0,4}?(?:response|reply)\s*:\s*/i, "") // "Response: DISPUTED IN PART."
    .replace(/^(?:this|the)\s+fact\s+is\s+/i, "");
  if (!s) return "none";
  const lead = s.slice(0, 80);
  if (/^partially\s+disputed|^partly\s+disputed|^disputed\s+in\s+part|^undisputed\s+in\s+part|^admitted\s+in\s+part|^denied\s+in\s+part/i.test(lead)) return "partial";
  if (UNDISPUTED_LEAD_RE.test(lead)) {
    const rest = s.replace(UNDISPUTED_LEAD_RE, "");
    if (IN_PART_RE.test(rest.slice(0, 40)) || A_DISPUTE_RE.test(rest)) return "partial";
    return A_QUALIFIER_RE.test(rest) ? "qualified" : "undisputed";
  }
  if (DISPUTED_LEAD_RE.test(lead)) {
    const rest = s.replace(DISPUTED_LEAD_RE, "");
    if (IN_PART_RE.test(rest.slice(0, 40)) || /\bundisputed\b|\bnot\s+disputed\b/i.test(rest)) return "partial";
    return "disputed";
  }
  if (OBJECTION_LEAD_RE.test(lead)) {
    if (/\bundisputed\b|\bnot\s+disputed\b/i.test(s)) return A_DISPUTE_RE.test(s) ? "partial" : "qualified";
    return A_DISPUTE_RE.test(s) ? "disputed" : "objection";
  }
  return "unclear";
}

const join = (a, b) => (a && b ? a + " " + b : a || b || "");
const foldHead = (cells) => cells.map((c) => c.replace(/\s+/g, " ").trim().toLowerCase()).join("|");

/**
 * The separate statement in `pages` ([{ lines }], an export's pages or one
 * member's), or null where they hold no such table:
 *
 *   { sections: [{ header: [string] | null, roles: [string] }],
 *     rows: [{ id, n, section, page, fact, evidence, response, reply, status }],
 *     hasResponse, hasReply }
 *
 * `n` is the fact's number (null where the row prints none), `page` the index
 * into `pages` of the line the row starts on, and `status` is the response's
 * (responseStatus). A statement needs two numbered rows: one row of pipes is
 * some other table.
 */
export function parseStatement(pages) {
  return parseTableStatement(pages) || parseLabelledStatement(pages) || parseTableStatement(boxGridPages(pages));
}

// ── A statement drawn with box lines ───────────────────────────────────────
//
// The owner (2026-12-17), of his own opposition statement, which had no
// table: "yes" (to a reader for it). Where PDF-Linker reads a grid's ruling
// as box lines rather than folding its rows, the export draws it:
//
//        ──────┬──────────────────────────┬──────────────────
//     5   No.  │  Moving Party's Undisputed │ Opposing Parties' Response
//              │  Facts and Evidence        │ and Supporting Evidence
//        ──────┼──────────────────────────┼──────────────────
//     6   1.   │ Plaintiff alleges …        │ Undisputed.
//
// boxGridPages rewrites each row of such a grid as the line of cells the
// folded grid would have been ("| 1. | Plaintiff alleges … | Undisputed. |"),
// page by page, so parseTableStatement reads it as it reads the other. The
// export of such a statement is ragged, and each raggedness is met here:
//   - a grid whose number and fact share one column ("4. Monarch …" left of
//     the bar) gets its number column back, and a row narrower than the
//     header it stands under is filled out on the right;
//   - a row the export wrote with no bars at all, between plain rules, is a
//     row where it opens with the next number ("45. Brimley …"), its text
//     the fact;
//   - text between two grids that is no such row (a response run onto a page
//     drawn without its bars) goes on in the column the row before ended in.
//     Text after the last grid (the signature, the proof of service) and
//     before a new header (the lead-in to the additional facts) is dropped.
// Nothing before the first grid is read: a caption's bars open no grid.

const BOX_RULE_RE = /^[\s─━═┬┼┴┌┐└┘├┤╤╪╧╞╡]+$/;
const BOX_BAR = /[│┃]/;
/** The line without its gutter: PDF-Linker writes four columns ("12  ") before the page's text. */
const unGutter = (l) => { const s = String(l || ""); return /^[ \d]{2}  /.test(s) ? s.slice(4) : /^\s*\d{0,2}\s*$/.test(s) ? "" : s.replace(/^\s{0,4}/, ""); };
const joinWrap = (a, b) => (!a ? b : !b ? a : /[-–]$/.test(a) ? a + b : a + " " + b);

/** `pages` with every box-drawn grid row written as a folded row of cells; null where none is drawn. */
export function boxGridPages(pages) {
  const list = pages || [];
  let joints = 0;
  for (const p of list) for (const l of (p && p.lines) || []) if (/┼/.test(l)) joints++;
  if (joints < 2) return null;
  let open = false, started = false, width = 0, lastN = null, lastCol = -1, pending = [];
  let row = null; // { cols: [[line, …], …], page }
  let bare = null; // lines of a barless block: [text, …]
  const out = list.map(() => []);
  const emit = (pi, cells) => {
    const w = Math.max(width, cells.length);
    const c = cells.concat(Array(Math.max(0, w - cells.length)).fill(""));
    out[pi].push("| " + c.map((x) => x.replace(/\|/g, "/").replace(/\s+/g, " ").trim()).join(" | ") + " |");
  };
  const flushPending = (pi, header) => {
    if (!header && pending.length && lastCol >= 0) {
      const cells = Array(Math.max(width, lastCol + 1)).fill("");
      cells[lastCol] = pending.join(" ");
      emit(pi, cells);
    }
    pending = [];
  };
  const endRow = () => {
    if (!row) return;
    const r = row; row = null;
    let cells = r.cols.map((ls) => ls.reduce(joinWrap, ""));
    if (!cells.some((c) => c.trim())) return;
    // A wide first column holds the number with the fact: split them.
    if (r.wide) {
      const m = /^\s*(\d{1,4})\s*[.)]\s+(.*)$/.exec(cells[0]);
      cells = [m ? m[1] + "." : "", m ? m[2] : cells[0], ...cells.slice(1)];
    }
    const header = isHeaderRow(cells.map((c) => c.trim()));
    if (header) width = cells.length;
    flushPending(r.page, header);
    const nm = BARE_NUMBER_RE.exec(cells[0].trim());
    if (nm) lastN = Number(nm[1]);
    // The column the row ended in: where its last line said something.
    lastCol = r.lastCol + (r.wide ? 1 : 0);
    emit(r.page, cells);
    started = true;
  };
  const endBare = (pi) => {
    if (!bare) return;
    const text = bare.reduce(joinWrap, "").trim(); bare = null;
    if (!text) return;
    const m = /^(\d{1,4})\s*[.)]\s+(\S.*)$/.exec(text);
    if (m && lastN != null && Number(m[1]) === lastN + 1) {
      flushPending(pi, false);
      lastN = Number(m[1]);
      const cells = [m[1] + ".", m[2]];
      lastCol = 1;
      emit(pi, cells);
    } else if (started) pending.push(text);
  };
  list.forEach((p, pi) => {
    for (const raw of (p && p.lines) || []) {
      const body = unGutter(raw);
      const t = body.trim();
      if (!t) continue;
      if (BOX_RULE_RE.test(t) && /─/.test(t)) {
        if (/[┬┼]/.test(t)) {
          endRow(); endBare(pi);
          open = true;
          const parts = body.split(/[┬┼]/);
          row = { cols: [], page: pi, lastCol: -1, wide: parts[0].replace(/^\s+/, "").length > 9 };
        } else {
          // ┴, a page's frame or a barless block's rule: the row ends.
          endRow(); endBare(pi);
          if (/[┴┘└]/.test(t)) open = false;
        }
        continue;
      }
      if (open && BOX_BAR.test(body)) {
        if (!row) row = { cols: [], page: pi, lastCol: -1, wide: body.split(BOX_BAR)[0].trim().length > 9 || body.split(BOX_BAR)[0].length > 10 };
        const parts = body.split(BOX_BAR);
        parts.forEach((x, i) => { const v = x.trim(); if (!row.cols[i]) row.cols[i] = []; if (v) row.cols[i].push(v); });
        for (let i = parts.length - 1; i >= 0; i--) if (parts[i].trim()) { row.lastCol = i; break; }
        continue;
      }
      // A page's number stands alone after its last rule; inside a block it is the block's (a pin cite's "9" wrapped).
      if (!started || (!bare && PAGE_NUMBER_RE.test(t))) continue;
      endRow();
      open = false;
      if (!bare) bare = [];
      bare.push(t);
    }
    endRow();
    endBare(pi);
  });
  return list.map((p, pi) => ({ ...p, lines: out[pi] }));
}

// ── A statement typed as running text ──────────────────────────────────────
//
// The owner (2026-12-16), of a case whose statements had no Fact table: not
// every statement is a ruled grid. Many are typed fact after fact, each part
// behind a label of its own, and PDF-Linker writes those as plain lines:
//
//    5  UNDISPUTED MATERIAL FACT NO. 1:
//    6  Harrowgate contracted to renovate the Property on March 3, 2025.
//    7  SUPPORTING EVIDENCE: Wrenfield Decl., ¶ 4.
//    8  PLAINTIFF'S RESPONSE AND SUPPORTING EVIDENCE:
//    9  Undisputed.
//
// parseLabelledStatement reads those labels: a fact's ("[Undisputed]
// [Material] Fact No. N", "UMF N", "Additional Material Fact No. N", a party's
// name before any of them), "[Supporting] Evidence", "Response" and "Reply"
// (a party's name before either). A line between them belongs to the part the
// last label opened. After a response, a line opening with the next number
// ("2. …") starts the next fact, for statements that number their facts bare.
// An "Issue No. N" heading ends the fact before it and starts none. A line
// every page repeats (the running title, the case number) and a bare page
// number are set aside. It is a statement only where two facts carry a
// response or evidence label: a brief whose line opens "UMF No. 4" is none.

const GUTTER_RE = /^\s*\d{1,2}(?:\s{2,}|$)/;
// A party's name before a label ends in a possessive: "Moving Party's",
// "Defendant Acme Corp.'s", "Plaintiffs'". Anything else before it ("Plaintiff
// disputes Fact No. 3") is a sentence, not a label.
const PARTY_LEAD = "(?:(?:the\\s+)?(?:[A-Za-z.&,-]+\\s+){0,4}?[A-Za-z.&-]+(?:['’]s|s['’])\\s+)?";
const FACT_LABEL_RE = new RegExp("^" + PARTY_LEAD + "(additional\\s+)?(?:(?:undisputed|disputed)\\s+)?(?:material\\s+)?facts?\\s*(?:no\\.?|number|#)\\s*(\\d{1,4})\\b\\s*[:.)\\-–—]?\\s*(.*)$", "i");
const FACT_ABBREV_RE = /^(?:(?:moving|opposing)\s+party'?s\s+)?((?:[PD]?A|PA|DA)MF|[PD]?UMF|SSUF|UF|AF)\s*(?:no\.?|#)?\s*(\d{1,4})\b\s*[:.)\-–—]?\s*(.*)$/i;
const EVIDENCE_LINE_RE = new RegExp("^" + PARTY_LEAD + "(?:supporting\\s+)?evidence(?:\\s+in\\s+support(?:\\s+thereof)?)?\\s*(?::\\s*(.*)|$)", "i");
const RESPONSE_LINE_RE = new RegExp("^" + PARTY_LEAD + "respon[sc]e(?:\\s+(?:and|&)\\s+(?:supporting\\s+)?evidence)?(?:\\s+to\\s+[^:]{0,60})?\\s*(?::\\s*(.*)|$)", "i");
const REPLY_LINE_RE = new RegExp("^" + PARTY_LEAD + "reply(?:\\s+(?:and|&)\\s+(?:supporting\\s+)?evidence)?(?:\\s+to\\s+[^:]{0,60})?\\s*(?::\\s*(.*)|$)", "i");
const ISSUE_LINE_RE = /^(?:issue|cause\s+of\s+action|claim)\s+(?:no\.?\s*)?(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\b/i;
const ADDITIONAL_HEAD_RE = /^(?=.*\bADDITIONAL\b)(?=.*\bFACTS?\b)[^a-z]*$/;
const PAGE_NUMBER_RE = /^[-–—\s]*(?:page\s+)?\d{1,4}(?:\s+of\s+\d{1,4})?[-–—\s]*$/i;
const BARE_FACT_RE = /^(\d{1,4})\s*[.)]\s+(\S.*)$/;
const lineText = (l) => String(l || "").replace(GUTTER_RE, "").replace(/\s+/g, " ").trim();
const foldRun = (t) => t.toLowerCase().replace(/\d+/g, "#");

/** The statement in `pages` typed as labelled running text (above), or null: the shape parseStatement returns. */
export function parseLabelledStatement(pages) {
  const list = pages || [];
  // What every page repeats: a running title or footer, not a part of a fact.
  const onPages = new Map();
  for (const p of list) {
    const seen = new Set();
    for (const l of (p && p.lines) || []) { const t = lineText(l); if (t) seen.add(foldRun(t)); }
    for (const t of seen) onPages.set(t, (onPages.get(t) || 0) + 1);
  }
  const running = (t) => list.length >= 3 && (onPages.get(foldRun(t)) || 0) >= Math.max(3, Math.ceil(list.length / 2));
  const sections = [];
  const rows = [];
  let row = null, field = null, sec = -1, lastN = null, labelled = 0;
  const newSection = () => { sections.push({ header: null, roles: new Set(["fact"]) }); sec = sections.length - 1; lastN = null; };
  const put = (f, text) => {
    if (!row || !text) return;
    const had = row[f];
    row[f] = !had ? text : /[A-Za-z]-$/.test(had) && /^[a-z]/.test(text) ? had.slice(0, -1) + text : had + " " + text;
  };
  const close = () => { if (row && (row.evidence || row.response || row.reply)) labelled++; row = null; field = null; };
  const open = (n, additional, text, pi) => {
    close();
    if (sec < 0 || (additional && !sections[sec].additional) || (lastN != null && n === 1 && lastN > 1)) {
      newSection();
      sections[sec].additional = !!additional;
    }
    row = { n, section: sec, page: pi, fact: "", evidence: "", response: "", reply: "" };
    rows.push(row);
    lastN = n;
    field = "fact";
    put("fact", text);
  };
  list.forEach((p, pi) => {
    for (const raw of (p && p.lines) || []) {
      const t = lineText(raw);
      if (!t || PAGE_NUMBER_RE.test(t) || running(t) || /^\|/.test(t)) continue;
      let m;
      if ((m = FACT_LABEL_RE.exec(t))) { open(Number(m[2]), !!m[1], m[3], pi); continue; }
      if ((m = FACT_ABBREV_RE.exec(t))) { open(Number(m[2]), /A/i.test(m[1].replace(/^[PD]/i, "").charAt(0)), m[3], pi); continue; }
      if (ISSUE_LINE_RE.test(t)) { close(); continue; }
      if (ADDITIONAL_HEAD_RE.test(t) && /[A-Z]{3}/.test(t)) { close(); newSection(); sections[sec].additional = true; continue; }
      if (!row) continue;
      if ((m = EVIDENCE_LINE_RE.exec(t)) && field !== "response" && field !== "reply") { field = "evidence"; sections[sec].roles.add("evidence"); put("evidence", m[1] || ""); continue; }
      if ((m = REPLY_LINE_RE.exec(t))) { field = "reply"; sections[sec].roles.add("reply"); put("reply", m[1] || ""); continue; }
      if ((m = RESPONSE_LINE_RE.exec(t))) { field = "response"; sections[sec].roles.add("response"); put("response", m[1] || ""); continue; }
      if ((field === "response" || field === "reply") && (m = BARE_FACT_RE.exec(t)) && Number(m[1]) === (lastN || 0) + 1) { open(Number(m[1]), false, m[2], pi); continue; }
      put(field, t);
    }
  });
  close();
  if (rows.length < 2 || labelled < 2 || labelled * 2 < rows.length) return null;
  const hasResponse = sections.some((s) => s.roles.has("response"));
  const hasReply = sections.some((s) => s.roles.has("reply"));
  const out = rows.map((r, i) => {
    // No "Evidence" label: the fact's evidence is cut from it as a cell's is.
    const cut = r.evidence ? { fact: r.fact, evidence: r.evidence } : splitEvidence(r.fact);
    const answered = sections[r.section].roles.has("response");
    return { id: i, n: r.n, section: r.section, page: r.page, fact: cut.fact, evidence: cut.evidence, response: r.response, reply: r.reply, status: answered ? responseStatus(r.response) : null };
  });
  const ORDER = ["number", "fact", "evidence", "response", "reply"];
  return { sections: sections.map((s) => ({ header: null, roles: ORDER.filter((x) => x === "number" || s.roles.has(x)) })), rows: out, hasResponse, hasReply };
}

/** A statement's ruled grid, as PDF-Linker folds it into lines of cells (top of the file), or null. */
function parseTableStatement(pages) {
  const sections = [];
  const rows = [];
  let sec = -1, last = null, lastN = null;
  const startSection = (header, width) => {
    sections.push({ header, roles: columnRoles(header, width) });
    sec = sections.length - 1;
    lastN = null;
  };
  (pages || []).forEach((p, pi) => {
    const lines = (p && p.lines) || [];
    for (let li = 0; li < lines.length; li++) {
      const cells = rowCells(lines[li]);
      if (!cells || isRuleRow(cells)) continue;
      if (isHeaderRow(cells)) {
        // The header Word repeats on every page is the same section going on.
        const cur = sections[sec];
        if (!cur || !cur.header || foldHead(cur.header) !== foldHead(cells)) startSection(cells, cells.length);
        last = null;
        continue;
      }
      if (sec < 0 || sections[sec].roles.length !== cells.length) {
        // A table with no header, or one whose columns changed.
        const cur = sections[sec];
        if (!cur || cur.roles.length !== cells.length) { startSection(null, cells.length); last = null; }
      }
      const roles = sections[sec].roles;
      const cell = (role) => { const i = roles.indexOf(role); return i >= 0 ? cells[i] : ""; };
      // The row's number: its own column's, else the one its fact opens with.
      let n = null, fact = cell("fact");
      // The number column: the one headed so, else an unheaded one holding a
      // bare number ("|  | Undisputed Material Facts | …" over "| 1. | …").
      let numCol = roles.indexOf("number");
      if (numCol < 0) numCol = roles.findIndex((r, i) => r === "other" && BARE_NUMBER_RE.test(cells[i]));
      if (numCol >= 0) {
        const m = BARE_NUMBER_RE.exec(cells[numCol]);
        if (m) n = Number(m[1]);
        else {
          // The fact's opening words slid into the number's cell ("42 Monarch
          // Overland's current"): taken where the number is the next one.
          const w = /^(\d{1,4})\s*[.):]?\s+(\S.*)$/.exec(cells[numCol]);
          if (w && lastN != null && Number(w[1]) === lastN + 1) { n = lastN + 1; fact = join(w[2], fact); if (roles.includes("fact")) cells[roles.indexOf("fact")] = fact; }
        }
      } else {
        const m = LEAD_NUMBER_RE.exec(fact);
        // "3." inside a fact's own list is under the count; the next fact is
        // over it, and near it: a row run over a page can open on a year
        // ("2026. Evidence: …"), which no response beside it repeats.
        if (m) {
          const k = Number(m[1]);
          const echoed = roles.some((r, i) => (r === "response" || r === "reply") && Number((LEAD_NUMBER_RE.exec(cells[i]) || [])[1]) === k);
          if (lastN == null ? k <= 999 || echoed : k === 1 || (k > lastN && (k - lastN <= 20 || echoed))) n = k;
        }
      }
      if (n == null && last) {
        // No number of its own: the row before's, run on (over a page, or a
        // cell's second paragraph).
        last.factCell = join(last.factCell, fact);
        last.evidenceCell = join(last.evidenceCell, cell("evidence"));
        last.response = join(last.response, cell("response"));
        last.reply = join(last.reply, cell("reply"));
        last.cells = last.cells.map((c, i) => join(c, cells[i]));
        continue;
      }
      if (n != null && lastN != null && n === 1 && lastN > 1 && numCol < 0 && last && last.section === sec) {
        // The count starts again under the same header: the additional facts.
        sections.push({ header: sections[sec].header, roles });
        sec = sections.length - 1;
      }
      if (n != null && numCol < 0) fact = fact.replace(LEAD_NUMBER_RE, "");
      last = { n, section: sec, page: pi, factCell: fact, evidenceCell: cell("evidence"), response: cell("response"), reply: cell("reply"), cells: cells.slice(), numCol };
      rows.push(last);
      if (n != null) lastN = n;
    }
  });
  if (rows.filter((r) => r.n != null).length < 2) return null;
  sections.forEach((s, si) => { const fixed = factColumnFix(s, rows.filter((r) => r.section === si)); if (fixed) s.roles = fixed; });
  for (const r of rows) {
    const roles = sections[r.section].roles;
    if (!roles.fixed) continue;
    const cell = (role) => { const i = roles.indexOf(role); return i >= 0 ? r.cells[i] || "" : ""; };
    r.factCell = r.n != null ? cell("fact").replace(LEAD_NUMBER_RE, "") : cell("fact");
    r.evidenceCell = cell("evidence"); r.response = cell("response"); r.reply = cell("reply");
  }
  const hasResponse = sections.some((s) => s.roles.includes("response"));
  const hasReply = sections.some((s) => s.roles.includes("reply"));
  const strip = (r, text) => {
    // A response or reply that repeats its fact's number ("15. Undisputed.").
    const m = LEAD_NUMBER_RE.exec(text);
    return m && r.n != null && Number(m[1]) === r.n ? text.replace(LEAD_NUMBER_RE, "") : text;
  };
  const out = rows.map((r, i) => {
    const hasEvidenceCol = sections[r.section].roles.includes("evidence");
    const cut = hasEvidenceCol ? { fact: r.factCell, evidence: r.evidenceCell } : splitEvidence(r.factCell);
    const response = strip(r, r.response), reply = strip(r, r.reply);
    const answered = sections[r.section].roles.includes("response");
    return { id: i, n: r.n, section: r.section, page: r.page, fact: cut.fact, evidence: cut.evidence, response, reply, status: answered ? responseStatus(response) : null };
  });
  return { sections: sections.map((s) => ({ header: s.header, roles: s.roles })), rows: out, hasResponse, hasReply };
}

/**
 * A section's roles mended where its fact column holds nothing but numbers
 * (owner, 2026-12-17: "all the facts in Defendant's separate statement are
 * blank"), or null where it needs none. The facts are then in the first
 * column after that one that is no evidence, response or reply; with no
 * header naming them, the columns after the number are read by count as
 * rule 3.1350(h) lays them out. A section whose facts are mostly there is
 * left as its header has it.
 */
function factColumnFix(sec, rows) {
  const roles = sec.roles;
  const numbered = rows.filter((r) => r.n != null);
  if (!numbered.length) return null;
  const fi = roles.indexOf("fact");
  const blank = numbered.filter((r) => !(fi >= 0 ? String(r.cells[fi] || "").replace(LEAD_NUMBER_RE, "").trim() : "")).length;
  if (blank * 2 <= numbered.length) return null;
  const said = (i) => numbered.filter((r) => String(r.cells[i] || "").replace(LEAD_NUMBER_RE, "").trim().length > 3).length * 2 > numbered.length;
  const nums = new Set(numbered.map((r) => r.numCol).filter((i) => i >= 0));
  const out = roles.slice();
  if (fi >= 0 && !said(fi)) { out[fi] = "number"; nums.add(fi); }
  const from = Math.max(fi, ...nums) + 1;
  if (!sec.header) {
    // The column after the facts is their evidence where its cells open
    // with a cite and not with a response's word.
    const cites = (i) => numbered.filter((r) => { const c = String(r.cells[i] || "").replace(LEAD_NUMBER_RE, "").replace(/^[\s(]*(?:see,?\s+)?/i, ""); CITE_START_RE.lastIndex = 0; const m = CITE_START_RE.exec(c); return m && m.index === 0 && responseStatus(c) === "unclear"; }).length * 2 > numbered.length;
    const base = from + 1 < out.length && cites(from + 1) ? ["fact", "evidence", "response", "reply"] : ["fact", "response", "reply"];
    for (let i = from, k = 0; i < out.length; i++, k++) out[i] = base[k] || "other";
  } else {
    const at = out.findIndex((r, i) => i >= from && (r === "other" || r === "number") && said(i));
    if (at < 0) return null;
    out[at] = "fact";
  }
  if (!out.includes("fact") || !said(out.indexOf("fact"))) return null;
  out.fixed = true;
  return out;
}

/** How many rows stand under each filter: { all, disputed, undisputed, other }. */
export function statusCounts(rows) {
  const c = { all: rows.length, disputed: 0, undisputed: 0, other: 0 };
  for (const r of rows) if (r.status) c[statusGroup(r.status)] += 1;
  return c;
}

const fold = (s) => String(s || "").toLowerCase();
/**
 * The rows to show: those under `group` ("all", "disputed", "undisputed",
 * "other") that hold every word of `query`, in the order `sort` says —
 * { by: "order" | "n" | "status" | "fact" | "evidence" | "response" | "reply" | "briefs",
 * dir: 1 | -1 }. "order" is the statement's own; every other order falls
 * back to it, so equal rows stay as the statement has them. `textOf(row,
 * field)` gives the text a row is searched and sorted by (the screen's, where
 * it shows the real names); the row's own by default. `only(row)`, where
 * given, is one more test a row must pass, and `briefsOf(row)` the number the
 * "briefs" order sorts by (how many brief pages cite the fact: fact-cites.js).
 */
export function viewRows(rows, { group = "all", query = "", sort = { by: "order", dir: 1 }, textOf = (r, f) => r[f], only = null, briefsOf = () => 0 } = {}) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const FIELDS = ["fact", "evidence", "response", "reply"];
  let out = rows.filter((r) => {
    if (group !== "all" && (!r.status || statusGroup(r.status) !== group)) return false;
    if (only && !only(r)) return false;
    if (!words.length) return true;
    const hay = fold((r.n != null ? r.n + " " : "") + FIELDS.map((f) => textOf(r, f)).join(" "));
    return words.every((w) => hay.includes(w));
  });
  const by = sort && sort.by, dir = sort && sort.dir === -1 ? -1 : 1;
  if (by && by !== "order") {
    const val = (r) => {
      if (by === "n") return r.n == null ? Infinity : r.n;
      if (by === "status") return r.status ? STATUS.indexOf(r.status) : STATUS.length;
      if (by === "briefs") return briefsOf(r);
      return fold(textOf(r, by));
    };
    const cmp = (a, b) => {
      const x = val(a), y = val(b);
      // An empty cell sorts last whichever way the column runs.
      if (typeof x === "string" && !x !== !y) return x ? -1 : 1;
      if (x < y) return -dir;
      if (x > y) return dir;
      return a.id - b.id;
    };
    out = out.slice().sort(cmp);
  } else if (dir === -1) out = out.slice().reverse();
  return out;
}

// ── A row's evidence, linked to the pages PDF-Linker bookmarked ─────────────
//
// `Cited Pages.json` (cited-pages.js) lists every record cite PDF-Linker read
// in the statement's PDF, with the row it stands in ("UMF 12"), the cite as
// written (`raw`) and, where it was placed, the PDF and page (`to`). A cite
// is linked where its words stand in the row's text as the screen shows it.

/** The store's cites for row `n` of the statement whose PDF is `pdfName`. */
export function rowCites(cites, pdfName, n) {
  if (n == null || !pdfName) return [];
  const label = "UMF " + n;
  return (cites || []).filter((c) => c.from === pdfName && c.label === label);
}
const flat = (s) => String(s || "").replace(/\s+/g, " ");
/**
 * Where `cites` stand in `text`: [{ start, end, cites: [cite, …] }] in order,
 * never overlapping. One cite as written can name several places ("¶¶ 4, 7"
 * is two records with one `raw`): they share a span, the first placed one
 * leading. A `raw` that stands twice is taken where it first stands free.
 */
export function citeSpans(text, cites) {
  const hay = flat(text);
  if (hay.length !== String(text || "").length) return []; // the text is not single-spaced: places would not hold
  const byRaw = new Map();
  for (const c of cites || []) {
    const raw = flat(c.raw).trim();
    if (!raw) continue;
    if (!byRaw.has(raw)) byRaw.set(raw, []);
    byRaw.get(raw).push(c);
  }
  const spans = [];
  // The longest first, so "Marsh Decl., ¶ 5, Ex. 3" is not cut by "Ex. 3".
  for (const raw of [...byRaw.keys()].sort((a, b) => b.length - a.length)) {
    let from = 0;
    for (;;) {
      const at = hay.indexOf(raw, from);
      if (at < 0) break;
      const end = at + raw.length;
      if (!spans.some((s) => at < s.end && end > s.start)) {
        const list = byRaw.get(raw).slice().sort((a, b) => (a.to ? 0 : 1) - (b.to ? 0 : 1));
        spans.push({ start: at, end, cites: list });
        break;
      }
      from = at + 1;
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}
