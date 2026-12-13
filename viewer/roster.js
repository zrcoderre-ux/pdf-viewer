// The party roster: a case's parties and their roles, read once off the
// caption of a filing and handed to the Text blocks picker, so a blank called
// Plaintiff or Defendant is filled and every other blank offers the parties'
// names. The owner (2026-12-13), of "Party name roster. Pull each case's
// parties and roles from the caption once, then feed the text-block fields
// automatically": "do the rest".
//
// No model reads anything: a caption is read by its shape. After the court's
// line, the left-hand side of the caption (the text before its column of ")",
// its box's bar, or the gap before the case number's column) is one run of
// names closed by role words: "A, an individual, Plaintiff, vs. B, INC., a
// California corporation; and DOES 1 to 50, inclusive, Defendants."
//
// The text reader builds it (text-reader.js, THE PARTY ROSTER) from the pages
// as it shows them, the real names, and keeps it in localStorage by the case
// number, beside the blanks typed for a hearing (snippets.js VALUES_KEY). It
// is never written into the case folder. Every name in it is one the key
// binds (it was read back through the key), so wherever the key is applied
// to a draft the name is faked like any other.
//
// Pure; tested in node by test-roster.mjs.

import { caseNumbersIn } from "./hearing-sheet.js";

export const ROSTER_KEY = "pdfplusRosters";
export const ROSTER_SEEN_KEY = "pdfplusRosterSeen";
// How many cases' rosters are kept (the newest).
export const ROSTERS_MAX = 300;
// How far under the court's line a caption is looked for.
const CAPTION_LINES = 45;

const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

const COURT_RE = /\b(?:SUPERIOR|MUNICIPAL|DISTRICT|BANKRUPTCY)\s+COURT\b|\bCOURT\s+OF\s+(?:APPEAL|CALIFORNIA)\b/i;
// The lines under the court's that say where it sits, not who is suing.
const VENUE_RE = /^(?:(?:IN\s+AND\s+)?FOR\s+THE\s+)?(?:COUNTY\s+OF\b|CITY\s+AND\s+COUNTY\b|STATE\s+OF\b)|\b(?:DISTRICT|DIVISION|COURTHOUSE|BRANCH|JUDICIAL\s+CENTER|JUSTICE\s+CENTER)\s*$|\bDISTRICT\s+OF\s+[A-Z]|\bUNLIMITED\b|\bLIMITED\s+(?:CIVIL|JURISDICTION)\b/i;

// The roles a caption names, as the roster calls them.
const ROLES = [
  ["Cross-Complainant", "cross[-\\s]*complainants?"],
  ["Cross-Defendant", "cross[-\\s]*defendants?"],
  ["Real Party in Interest", "real\\s+part(?:y|ies)\\s+in\\s+interest"],
  ["Plaintiff", "plaintiffs?"],
  ["Defendant", "defendants?"],
  ["Petitioner", "petitioners?"],
  ["Respondent", "respondents?"],
  ["Claimant", "claimants?"],
  ["Appellant", "appellants?"],
  ["Intervenor", "interven[eo]rs?"],
];
const ROLE_SRC = ROLES.map((r) => r[1]).join("|");
// A role word where a caption labels a side: after a comma or at a line's
// start, and closed by a comma, a period, a semicolon or the line's end (so
// "Plaintiff's notice" and "Defendant Acme" in a title are not labels).
const ROLE_RE = new RegExp(`(?:^|[,;]\\s*|\\s)(${ROLE_SRC})(?:\\s*(?:and|/|,)\\s*(?:${ROLE_SRC}))*\\s*(?:[,.;:]|$|(?=\\s+(?:vs?\\.?|versus)(?:\\s|$)))`, "gi");
const roleName = (word) => {
  const w = clean(word);
  const hit = ROLES.find((r) => new RegExp(`^(?:${r[1]})$`, "i").test(w));
  return hit ? hit[0] : "";
};
const isPlural = (word) => /(?:s|ies\s+in\s+interest)$/i.test(clean(word));

// What can follow a comma and still be the same party's name.
const SUFFIX_RE = /^(?:inc|incorporated|llc|l\.l\.c|llp|l\.l\.p|lp|l\.p|ltd|limited|corp|corporation|co|company|n\.a|na|pc|p\.c|apc|a\.p\.c|plc|pllc|jr|sr|ii|iii|iv|m\.d|md|esq|ph\.d|d\.d\.s|trustee|inclusive)\.?$/i;
// A party's description, which is not its name: ", an individual", ", a
// California corporation", ", individually and as trustee of …".
const DESCRIPTOR_RE = /,?\s+(?:an?|the)\s+(?:[\w.'&-]+\s+){0,6}?(?:individual|corporation|company|partnership|entity|association|trust|district|agency|municipality|organization|proprietorship|cooperative|bank|form\s+unknown|person|minor|llc|llp)\b[^,;]*/gi;
const CAPACITY_RE = /,?\s+(?:individually|in\s+(?:his|her|their|its)\s+(?:individual|official)\s+capacit(?:y|ies))\b[^;]*/gi;
const DOES_RE = /(?:,|;)?\s*(?:and\s+)?\b(?:does|roes|moes|doe\s+defendants)\s+(?:\d+|one|i)\b[^;]*/gi;
const ET_AL_RE = /,?\s*\bet\.?\s+al\b\.?,?/gi;

// ---- The caption's left-hand side ---------------------------------------------

const stripGutter = (line) => String(line || "").replace(/^ ?\d{1,2}(?=\s{2}|\s*$)/, (m) => " ".repeat(m.length));
const BAR_RE = /[│┃|]/;

/** Where the caption's right-hand column starts where nothing is drawn between the two: the column most lines' second cell starts at, or -1. */
function gapColumn(lines) {
  const at = new Map();
  for (const l of lines) {
    const m = /\S(\s{3,})(?=\S)/.exec(l.replace(/^\s+/, (s) => s));
    if (!m || !l.slice(0, m.index + 1).trim()) continue;
    const col = m.index + 1 + m[1].length;
    at.set(col, (at.get(col) || 0) + 1);
  }
  let best = -1, n = 0;
  for (const [col, c] of at) {
    let near = 0;
    for (const [o, oc] of at) if (Math.abs(o - col) <= 2) near += oc;
    if (near > n || (near === n && col < best)) { best = col; n = near; }
  }
  return n >= 2 ? best : -1;
}

/** A caption line's left-hand cell: before its ")" or its box's bar, else before the right-hand column. */
function leftCell(line, col) {
  let l = line.replace(/^(\s*)[│┃|]/, "$1 ");
  const paren = l.search(/\)(?=\s|$)/);
  if (paren >= 0 && !l.slice(0, paren).includes("(")) return l.slice(0, paren);
  const bar = l.search(BAR_RE);
  if (bar >= 0) return l.slice(0, bar);
  if (col > 0) {
    const lead = l.search(/\S/);
    if (lead >= col - 2) return "";
    if (l.length > col && /\s/.test(l[col - 1] || " ")) l = l.slice(0, col);
    // A cell that starts short of the column most start at.
    const gap = /\S\s{3,}(?=\S)/.exec(l);
    if (gap && gap.index + 1 > col - 12) l = l.slice(0, gap.index + 1);
  }
  return l;
}

/**
 * The caption on a page: { left, text } — its left-hand side as one run of
 * text, and every line of it whole (the case number is on the right) — or
 * null where the page has no court's line.
 */
export function captionOf(lines) {
  const ls = (lines || []).map(stripGutter);
  const court = ls.findIndex((l) => COURT_RE.test(l));
  if (court < 0) return null;
  let from = court + 1;
  while (from < ls.length && from < court + 6 && (!ls[from].trim() || VENUE_RE.test(ls[from].trim()) || COURT_RE.test(ls[from]))) from++;
  const body = ls.slice(from, from + CAPTION_LINES);
  const drawn = body.filter((l) => /\)\s*(?:\S.*)?$/.test(l) && !l.slice(0, l.search(/\)/)).includes("(")).length >= 3 || body.filter((l) => BAR_RE.test(l)).length >= 3;
  const col = drawn ? -1 : gapColumn(body);
  const left = [];
  const whole = [];
  let closed = false;
  for (const l of body) {
    whole.push(l);
    const cell = clean(leftCell(l, col).replace(/[_─━═-]{4,}/g, " "));
    if (/\bAND\s+RELATED\s+CROSS/i.test(cell)) break;
    if (cell) left.push(cell);
    // The side that closes a caption: a role word ending in a period.
    if (new RegExp(`(?:${ROLE_SRC})\\s*\\.\\s*$`, "i").test(cell)) { closed = true; break; }
    // …or the rule under it, once a side has been named.
    if (/^\s*[_─━═-]{8,}/.test(l) && left.some((c) => new RegExp(`\\b(?:${ROLE_SRC})\\b`, "i").test(c))) break;
  }
  return { left: left.join(" "), text: whole.join("\n"), closed };
}

// ---- Names ----------------------------------------------------------------------

const KEEP_CAPS = new Set(["LLC", "LLP", "LP", "PC", "APC", "PLC", "PLLC", "NA", "USA", "US", "II", "III", "IV", "VI", "VII", "MD", "DDS", "FSB", "HOA"]);
const SMALL = new Set(["of", "the", "and", "for", "in", "a", "an", "at", "by", "on", "to", "de", "la", "del", "dba", "aka", "fka", "nka", "as", "or"]);
const LOWER = new Set(["dba", "aka", "fka", "nka"]);

function caseWord(w, first) {
  // Only a word in capitals is recased: one already written "McDonald" or "eBay" is the party's own.
  if (!/[A-Z]/.test(w) || /[a-z]/.test(w)) return w;
  const bare = w.replace(/[^A-Za-z]/g, "");
  if (KEEP_CAPS.has(bare) || /\d/.test(w)) return w;
  // Initials and dotted abbreviations: "N.A.", "U.S.", "J.".
  if (/^(?:[A-Z]\.){1,4}$/.test(w)) return w;
  // No vowel: an abbreviation ("BMW", "HSBC"), kept.
  if (bare.length >= 2 && bare.length <= 5 && !/[AEIOUY]/.test(bare)) return w;
  const low = w.toLowerCase();
  if (LOWER.has(bare.toLowerCase())) return low;
  if (!first && SMALL.has(low)) return low;
  return low.replace(/(^|[-'’/&(])([a-z])/g, (m, p, c) => p + c.toUpperCase()).replace(/^Mc([a-z])(?=[a-z]{3,})/, (m, c) => "Mc" + c.toUpperCase());
}

/** A name written in capitals as a ruling writes it: "QUARROW MOTORS, INC." → "Quarrow Motors, Inc." A name in mixed case is left as written. */
export function nameCase(name) {
  const n = clean(name);
  if (!n || /[a-z]{2}/.test(n.replace(/\b(?:and|of|the|dba|aka|fka|an?)\b/g, ""))) return n;
  return n.split(" ").map((w, i) => caseWord(w, i === 0)).join(" ");
}

/** The parties named in one side's run of text, descriptions and Does left out. */
export function namesIn(segment, { plural = false } = {}) {
  let s = " " + clean(segment);
  s = s.replace(DOES_RE, ";").replace(ET_AL_RE, ";").replace(DESCRIPTOR_RE, ";").replace(CAPACITY_RE, ";");
  const out = [];
  for (const piece of s.split(";")) {
    // "A, B, and C": commas part the names, except before what is still the same name (", INC.").
    const parts = [];
    for (const raw of piece.split(/,\s*(?:and\s+)?/i)) {
      const p = clean(raw).replace(/^(?:and|&)\s+/i, "");
      if (!p) continue;
      if (parts.length && SUFFIX_RE.test(p)) parts[parts.length - 1] += ", " + p; else parts.push(p);
    }
    for (const p of parts) {
      // "JOHN ROE and JANE ROE": a lower-case "and" between names in capitals parts
      // them; "AND" in capitals only on a side named in the plural whose name ends
      // in no company's word ("SMITH AND WESSON, INC." stays one).
      const caps = !/[a-z]/.test(p.replace(/\band\b/g, ""));
      let bits = [p];
      if (caps && /\s+and\s+/.test(p)) bits = p.split(/\s+and\s+/);
      else if (caps && plural && /\s+AND\s+/.test(p) && !SUFFIX_RE.test(p.split(/[\s,]+/).pop() || "")) bits = p.split(/\s+AND\s+/);
      else if (!caps && plural && /\s+and\s+/.test(p) && !SUFFIX_RE.test(p.split(/[\s,]+/).pop() || "")) bits = p.split(/\s+and\s+/);
      for (const b of bits) {
        const name = clean(b).replace(/^[,.:\s]+|[,:\s]+$/g, "");
        if (name.length < 2 || !/[A-Za-z]/.test(name) || /^(?:vs?\.?|versus|inclusive)$/i.test(name)) continue;
        out.push(name);
      }
    }
  }
  return out;
}

/**
 * The parties of a caption's left-hand side: [{ name, role, as }] in the
 * order they stand. `name` is as a ruling writes it (nameCase), `as` as the
 * caption wrote it; `role` is one of ROLES' names. A party named on a side
 * with two roles ("Plaintiffs and Cross-Defendants") takes the first.
 */
export function partiesOf(left) {
  const text = clean(left);
  const out = [];
  let at = 0;
  ROLE_RE.lastIndex = 0;
  for (let m; (m = ROLE_RE.exec(text));) {
    const lead = m[0].length - m[0].replace(/^[,;\s]+/, "").length;
    const seg = text.slice(at, m.index + lead).replace(/^\s*(?:vs?\.?|versus)(?=\s|,|$)[\s,]*/i, "");
    at = m.index + m[0].length;
    const role = roleName(m[1]);
    if (!role) continue;
    for (const as of namesIn(seg, { plural: isPlural(m[1]) })) {
      const name = nameCase(as);
      if (!out.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.role === role)) out.push({ name, role, as });
    }
  }
  return out;
}

/**
 * The roster a page's caption gives: { caseNumber, parties }, or null where
 * the page has no caption naming a party on each of two sides.
 */
export function rosterOfPage(lines) {
  const cap = captionOf(lines);
  if (!cap) return null;
  const parties = partiesOf(cap.left);
  if (new Set(parties.map((p) => p.role)).size < 2) return null;
  const nos = caseNumbersIn(cap.text);
  return { caseNumber: nos[0] || "", parties };
}

/** The better of two rosters of one case: the one naming more parties (a later filing's caption says "et al."); the newer on a tie. */
export function betterRoster(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return b.parties.length >= a.parties.length ? b : a;
}

// ---- What is kept ---------------------------------------------------------------

const caseKey = (n) => String(n || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function normalizeParties(list) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const name = clean(p && p.name).slice(0, 200), role = clean(p && p.role).slice(0, 40);
    if (name && role && out.length < 60) out.push({ name, role });
  }
  return out;
}

/** The rosters kept ({ [case number]: { at, parties } }) from what was stored. */
export function parseRosters(raw) {
  let d = raw;
  if (typeof d === "string") { try { d = JSON.parse(d); } catch { d = null; } }
  const out = {};
  for (const [k, v] of Object.entries(d && typeof d === "object" ? d : {})) {
    const parties = normalizeParties(v && v.parties);
    if (caseKey(k) && parties.length) out[caseKey(k)] = { at: Number(v.at) || 0, parties };
  }
  return out;
}

/** `roster` kept under its case number, the newest ROSTERS_MAX cases; a roster naming fewer parties than the one kept does not replace it. */
export function keepRoster(store, roster, now = Date.now()) {
  const out = parseRosters(store);
  const key = caseKey(roster && roster.caseNumber);
  const parties = normalizeParties(roster && roster.parties);
  if (!key || !parties.length) return out;
  const had = out[key];
  out[key] = had && had.parties.length > parties.length ? { at: now, parties: had.parties } : { at: now, parties };
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1].at - a[1].at).slice(0, ROSTERS_MAX));
}

/** The parties kept for a case number, [] where none are. */
export function rosterFor(store, caseNumber) {
  const r = parseRosters(store)[caseKey(caseNumber)];
  return r ? r.parties : [];
}

// ---- What the picker fills ------------------------------------------------------

/** "A", "A and B", "A, B, and C". */
export function joinNames(names) {
  const n = names.filter(Boolean);
  if (n.length <= 2) return n.join(" and ");
  return n.slice(0, -1).join(", ") + ", and " + n[n.length - 1];
}

/**
 * The blanks a roster fills, by the names a block may call them:
 * { plaintiff, plaintiffs, defendant, … } → the side's names joined. Only a
 * blank named for a role is filled; who is moving is not the caption's to say.
 */
export function rosterValues(parties) {
  const out = {};
  for (const [role] of ROLES) {
    const names = (parties || []).filter((p) => p.role === role).map((p) => p.name);
    if (!names.length) continue;
    const key = role.toLowerCase();
    const v = joinNames(names);
    for (const k of new Set([key, key + "s", key.replace(/-/g, " "), key.replace(/-/g, " ") + "s", key.replace(/-/g, ""), key.replace(/-/g, "") + "s", key.replace(/y in interest$/, "ies in interest")])) out[k] = v;
  }
  return out;
}

/** What every other blank offers: each party ({ value, label: its role }), then each side of two or more as one. */
export function rosterChoices(parties) {
  const out = [];
  const seen = new Set();
  const add = (value, label) => { if (value && !seen.has(value)) { seen.add(value); out.push({ value, label }); } };
  for (const p of parties || []) add(p.name, p.role);
  for (const [role] of ROLES) {
    const names = (parties || []).filter((p) => p.role === role).map((p) => p.name);
    if (names.length > 1) add(joinNames(names), role + "s");
  }
  return out;
}

/** One line saying who is in the roster: "Plaintiff: A · Defendants: B and C". */
export function rosterLine(parties) {
  const bits = [];
  for (const [role] of ROLES) {
    const names = (parties || []).filter((p) => p.role === role).map((p) => p.name);
    if (names.length) bits.push(`${role}${names.length > 1 ? "s" : ""}: ${joinNames(names)}`);
  }
  return bits.join(" · ");
}
