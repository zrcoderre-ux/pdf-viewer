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
const NUMBER_HEAD_RE = /^(?:no\.?|#|number|(?:umf|uf|amf|ssuf|fact|issue)\s*(?:no\.?|#|number)?)$/i;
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
    if (/\breply\b/i.test(t)) return "reply";
    if (/respon[sd]/i.test(t)) return "response";
    if (/\bfacts?\b|\bissues?\b|\bundisputed\b/i.test(t)) return "fact";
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
const EVIDENCE_LABEL_RE = /(?:^|[\s(])((?:supporting\s+)?evidence\s*:\s*)/i;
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
  const s = String(text || "").replace(LEAD_NUMBER_RE, "").replace(/^[\s"“(]+/, "").replace(/^(?:this|the)\s+fact\s+is\s+/i, "");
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
      const numCol = roles.indexOf("number");
      if (numCol >= 0) {
        const m = BARE_NUMBER_RE.exec(cells[numCol]);
        if (m) n = Number(m[1]);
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
        continue;
      }
      if (n != null && lastN != null && n === 1 && lastN > 1 && numCol < 0 && last && last.section === sec) {
        // The count starts again under the same header: the additional facts.
        sections.push({ header: sections[sec].header, roles });
        sec = sections.length - 1;
      }
      if (n != null && numCol < 0) fact = fact.replace(LEAD_NUMBER_RE, "");
      last = { n, section: sec, page: pi, factCell: fact, evidenceCell: cell("evidence"), response: cell("response"), reply: cell("reply") };
      rows.push(last);
      if (n != null) lastN = n;
    }
  });
  if (rows.filter((r) => r.n != null).length < 2) return null;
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
