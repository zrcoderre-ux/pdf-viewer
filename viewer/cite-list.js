// cite-list.js
//
// The list of a brief's authorities, written out for a Lexis check: every
// case and statute the citation linker found, once, in California Style
// Manual form, with the pages each case was cited to.
//
// Pure: no DOM, no chrome. The detection is citation-linker.js's and is not
// touched; this file only says how a detected authority is WRITTEN. A cite's
// key is the linker's identity for it ("CCP § 430.41(a)", "Smith v. Jones
// (2015) 800 F.3d 100") and stays what everything else keys on; the form here
// is what a person reads and pastes.
//
//   csmForm(kind, key, matchText)  one authority in Style Manual form
//   enrich(auths, cites, text)     add .label and .pins to a table's entries
//   listText(auths, opts)          the whole list as plain text
//
// Nothing here is generative: a table of abbreviations and a few patterns.

// The linker's code prefixes, as the Style Manual abbreviates each code
// (§ 2:8). The same forms, less their periods, are code-tables.js's Lexis
// search prefixes.
export const CSM_CODE = {
  BPC: "Bus. & Prof. Code",
  CIV: "Civ. Code",
  CCP: "Code Civ. Proc.",
  COM: "Cal. U. Com. Code",
  CORP: "Corp. Code",
  EDC: "Ed. Code",
  ELEC: "Elec. Code",
  EVID: "Evid. Code",
  FAM: "Fam. Code",
  FIN: "Fin. Code",
  FGC: "Fish & G. Code",
  FAC: "Food & Agr. Code",
  GOV: "Gov. Code",
  HNC: "Harb. & Nav. Code",
  HSC: "Health & Saf. Code",
  INS: "Ins. Code",
  LAB: "Lab. Code",
  MVC: "Mil. & Vet. Code",
  PEN: "Pen. Code",
  PROB: "Prob. Code",
  PCC: "Pub. Contract Code",
  PRC: "Pub. Resources Code",
  PUC: "Pub. Util. Code",
  RTC: "Rev. & Tax. Code",
  SHC: "Sts. & Hy. Code",
  UIC: "Unemp. Ins. Code",
  VEH: "Veh. Code",
  WAT: "Wat. Code",
  WIC: "Welf. & Inst. Code",
};

// "430.41(a)" -> ["430.41", "(a)", ""]; "437c(p)(2)" -> ["437c", "(p)(2)", ""].
const SECTION_RE = /^(\d[\w.\-]*?)((?:\s*\([^()]{1,6}\))+)?(\s.*)?$/;

/** A California code key ("CCP § 430.41(a)") in Style Manual form, or null where the key is not one. */
export function csmStatute(key) {
  const m = /^([A-Z]+)\s*§\s*(.+)$/.exec(String(key || ""));
  if (!m || !CSM_CODE[m[1]]) return null;
  const code = CSM_CODE[m[1]];
  const s = SECTION_RE.exec(m[2].trim());
  if (!s) return `${code}, § ${m[2].trim()}`;
  const subd = s[2] ? `, subd. ${s[2].replace(/\s+/g, "")}` : "";
  return `${code}, § ${s[1]}${subd}${s[3] || ""}`;
}

// A reporter whose name already says which court decided the case: the
// official California reports and the United States Supreme Court's. Any
// other reporter's cite carries its court in the parenthetical with the year
// ("(9th Cir. 2015)", "(N.D.Cal. 1994)", "(Tex. 2010)").
const COURT_IN_REPORTER_RE = /^\d+\s+(?:Cal\.|U\.S\.\s|S\.Ct\.|L\.Ed\.)/;
// "(9th Cir. 2015)", "(C.D. Cal. Mar. 3, 2019)" -> the court before the year.
const COURT_PAREN_RE = /\(([^()]{2,40}?)\s+(?:[A-Z][a-z]{2,8}\.?\s+\d{1,2},\s+)?((?:17|18|19|20)\d\d)\)/;

/** A court as the Style Manual sets it: a district court closed up ("C.D.Cal."), the rest as written. */
export function csmCourt(court) {
  let c = String(court || "").replace(/\s+/g, " ").trim().replace(/,$/, "");
  // "C.D. Cal." -> "C.D.Cal.", "S.D. N.Y." -> "S.D.N.Y.", "D. Ariz." -> "D.Ariz."
  if (/^(?:[NSEWCM]\.)?D\.\s/.test(c)) c = c.replace(/\s+/g, "");
  return c;
}

/**
 * A case in Style Manual form. The linker's key is already "Name (year) vol
 * Rptr. page"; what it leaves out is the court of a decision whose reporter
 * does not name one, which is read back off the cite as the document wrote it.
 */
export function csmCase(key, matchText) {
  const k = String(key || "");
  const m = /^(.*)\((\d{4})\)\s+(\d+\s+\S.*)$/.exec(k);
  if (!m || COURT_IN_REPORTER_RE.test(m[3])) return k;
  const p = COURT_PAREN_RE.exec(String(matchText || ""));
  if (!p || p[2] !== m[2]) return k;
  const court = csmCourt(p[1]);
  if (!/[A-Za-z]/.test(court)) return k;
  return `${m[1]}(${court} ${m[2]}) ${m[3]}`;
}

/** One authority in Style Manual form: `key` as the linker made it, `matchText` the cite as written. */
export function csmForm(kind, key, matchText) {
  if (kind === "case") return csmCase(key, matchText);
  if (kind === "statute") return csmStatute(key) || String(key || "");
  return String(key || "");
}

// ── the pages a case is cited to ────────────────────────────────────────────

const PAGE = String.raw`\d{1,5}(?:\s*[-–]\s*\d{1,5})?`;
// After a full cite's first page: ", 318", ", 318, 320-321", ", 966-967".
// A number that opens a parallel cite ("12, 44 Cal.Rptr.3d 7") is a volume.
const FULL_PINS_RE = new RegExp(String.raw`^((?:\s*,\s*(?:pp?\.\s*)?${PAGE}(?!\d)(?!\s+[A-Z][A-Za-z0-9.&' ]{1,20}?\s\d))+)`);
// After a short form: ", supra, 39 Cal.3d at p. 318", " at pp. 318-320, 322".
const SHORT_PINS_RE = new RegExp(String.raw`^,?\s*(?:supra,?\s*)?(?:\d+\s+[A-Z][A-Za-z0-9.&' ]{1,24}?\s+)?at\s+(?:pp?\.\s*)?(${PAGE}(?:\s*,\s*${PAGE})*)(?!\d)`);

function pageTokens(s) {
  const out = [];
  const re = new RegExp(PAGE, "g");
  let m;
  while ((m = re.exec(s))) out.push(m[0].replace(/\s*[-–]\s*/, "-"));
  return out;
}

/**
 * The pages one occurrence of a case cites it to, read off the text around
 * it: after the first page of a full cite, after "at p." of a short one.
 */
export function pinsOf(cite, text) {
  if (!cite || cite.kind !== "case" || !cite.span || typeof text !== "string") return [];
  const [s, e] = cite.span;
  // The reporter cite of a full cite: the linker's own, else the key's tail
  // ("In re Marriage of Brown (1976) 15 Cal.3d 838" carries none of its own).
  const tail = cite.isSupra ? null : /\)\s+(\d+\s+\S.*\s\d+)$/.exec(cite.key || "");
  const rc = /^(\d+)\s+.*?\s(\d+)$/.exec(cite.reporterCite || (tail && tail[1]) || "");
  if (rc) {
    const here = text.slice(s, e + 80);
    // The reporter as the document spaced it ("2 Cal. 4th 962").
    const at = new RegExp(String.raw`\b${rc[1]}\s+[A-Za-z][A-Za-z0-9.&' ]{1,24}?\s+${rc[2]}\b`).exec(here);
    if (at && at.index <= e - s) {
      const m = FULL_PINS_RE.exec(here.slice(at.index + at[0].length));
      return m ? pageTokens(m[1]) : [];
    }
  }
  const m = SHORT_PINS_RE.exec(text.slice(e, e + 90));
  return m ? pageTokens(m[1]) : [];
}

function pinOrder(a, b) {
  const x = parseInt(a, 10), y = parseInt(b, 10);
  return x - y || a.length - b.length || a.localeCompare(b);
}

/**
 * Give each entry of a table of authorities (`{ key, kind, url }`, one a
 * key) its Style Manual form as `.label` and, for a case, the pages the
 * document cites it to as `.pins`, read from every occurrence in `cites`
 * (findAllCitations' answer over `text`). Returns `auths`.
 */
export function enrich(auths, cites, text) {
  const byKey = new Map();
  for (const a of auths || []) byKey.set(a.key, a);
  const full = new Map();
  const pins = new Map();
  for (const c of cites || []) {
    if (!byKey.has(c.key)) continue;
    // The full cite's own words say the court; a short form's do not.
    if (!full.has(c.key) || (c.reporterCite && !full.get(c.key).reporterCite)) full.set(c.key, c);
    if (c.kind !== "case") continue;
    let set = pins.get(c.key);
    if (!set) pins.set(c.key, (set = new Set()));
    for (const p of pinsOf(c, text)) set.add(p);
  }
  for (const a of auths || []) {
    const c = full.get(a.key);
    a.label = csmForm(a.kind, a.key, c && c.matchText);
    if (a.kind === "case") a.pins = [...(pins.get(a.key) || [])].sort(pinOrder);
  }
  return auths;
}

/** The form an entry is listed under: its own label, else worked out from the key alone. */
export function labelOf(a) {
  return (a && a.label) || csmForm(a && a.kind, a && a.key, "");
}

// ── the list ────────────────────────────────────────────────────────────────

export const LIST_GROUPS = [
  ["case", "Cases"],
  ["statute", "Statutes"],
  ["regulation", "Regulations"],
  ["guidance", "Administrative Guidance"],
  ["rule", "Rules"],
  ["caci", "Jury Instructions"],
];

// A table files "In re Marriage of Brown" under Marriage.
function caseSortKey(label) {
  return label.replace(/^(?:In re|Ex parte)\s+/i, "");
}

/** Order within a group: cases by name, statutes by code then section, numbers as numbers. */
export function listOrder(kind) {
  const num = { numeric: true, sensitivity: "base" };
  if (kind === "case") return (a, b) => caseSortKey(labelOf(a)).localeCompare(caseSortKey(labelOf(b)), undefined, num);
  if (kind === "statute") {
    // California codes first, then the rest (federal titles, named acts).
    const rank = (a) => (csmStatute(a.key) ? 0 : 1);
    return (a, b) => rank(a) - rank(b) || labelOf(a).localeCompare(labelOf(b), undefined, num);
  }
  return (a, b) => labelOf(a).localeCompare(labelOf(b), undefined, num);
}

/**
 * A case with a name the reader may not carry off the page (`veiled`: the
 * text reader shows a real name the file holds as a pseudonym) is listed by
 * its reporter cite alone, which is all a lookup needs.
 */
function withoutName(label) {
  const m = /\((?:[^()]*\s)?\d{4}\)\s+\d+\s+\S.*$/.exec(label);
  return m ? m[0] : null;
}

/** One line of the list: the Style Manual form, a case's pin pages after it. */
export function listLine(a) {
  let label = labelOf(a);
  if (a.veiled) {
    const bare = a.kind === "case" ? withoutName(label) : null;
    if (!bare) return null;
    label = bare;
  }
  const pins = a.kind === "case" && a.pins && a.pins.length ? `, ${a.pins.join(", ")}` : "";
  return label + pins;
}

/**
 * The whole list as plain text: a heading, then each group under its name,
 * one authority a line. `opts.title` names the document; `opts.boxes` puts a
 * box to tick in front of each line.
 */
export function listText(auths, opts = {}) {
  const lines = [];
  const all = auths || [];
  let withheld = 0;
  const head = opts.title ? `Authorities to check: ${opts.title}` : "Authorities to check";
  lines.push(head);
  for (const [kind, name] of LIST_GROUPS) {
    const items = all.filter((a) => a.kind === kind).sort(listOrder(kind));
    const rows = [];
    for (const a of items) {
      const line = listLine(a);
      if (line == null) { withheld++; continue; }
      if (a.veiled) withheld++;
      rows.push((opts.boxes ? "[ ] " : "") + line);
    }
    if (!rows.length) continue;
    lines.push("", `${name} (${rows.length})`, ...rows);
  }
  if (withheld) {
    lines.push("", `${withheld} citation${withheld === 1 ? " is" : "s are"} listed without the parties' names, which this file holds as pseudonyms.`);
  }
  return lines.join("\n") + "\n";
}

/** How many authorities the list holds, in words for a button or a toast. */
export function listCount(auths) {
  const n = (auths || []).length;
  return `${n} authorit${n === 1 ? "y" : "ies"}`;
}
