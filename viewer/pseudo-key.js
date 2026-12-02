// pseudo-key.js
//
// The pseudonym key: reading pseudonym_key.xlsx and swapping fakes for real
// values (and back). PDF-Linker scrubs a case's filings and writes the key —
// the real↔fake map — and the text exports carry only the fakes. This module
// is what lets the text reader show the real names ON TOP of that text
// without ever writing them into it.
//
// A port of the decisions in src/pseudo.js of the Claude usage-meter
// extension, which translates claude.ai's pages with the same file. Same
// rules, in the same words where they matter:
//
//   parseKey        key workbook rows → the map. Columns are found by HEADER
//                   NAME, never position (the DeAnonymize.bas rule); an
//                   operator keep in the Replacement cell ("no", "never",
//                   a keep-spec of the whole value) is dropped — but not on
//                   an e-mail address or a website (contactValue) — and every
//                   other control word there ("~V", "*V", "phrase", "(x)",
//                   "#NAME?"…) is an instruction, not a pseudonym: its real
//                   is still marked, never written (keyCellKind); an "alt
//                   spelling" row is forward-only (its fake belongs to the
//                   canonical row); a fake claimed by two canonical reals is
//                   ambiguous and is RETIRED from reversal rather than guessed
//                   at; and the reversible bindings come off the APPLIED
//                   sheet only, never the "Pinned (never in text)" tab — a
//                   pinned row can bind a real the applied sheet binds under a
//                   different fake, and reading both retires the live one.
//   compile / translate / translateRuns   fake → real for DISPLAY. Longest
//                   fake first, whole words only, case-insensitive, and the
//                   real is written in the case the fake was written in. A
//                   name wrapped down a column (a caption's, with the other
//                   column between its halves) is one name (columnHits).
//                   EVERY fake is reversed wherever it stands, a case name
//                   included: this is the matcher PDF-Linker's round trip
//                   reads each export back through (`_rd_*`,
//                   test_round_trip_check.py), so the page shows what that
//                   check proved.
//   compileForward / forwardRuns   real → fake, the direction a SAVE needs:
//                   a real name typed into the reader is written to disk as
//                   its pseudonym, never as itself.
//   compileReals / findReals   which real values stand in a text; boundRows
//                   the same values as rows, for a question asked of a name.
//   All of them read through one scan (hitsFrom); the save and the leak
//   readings ask for the column names with a `layout`, the text as it stands.
//   A one-word real that PDF-Linker would match only where it is capitalised
//   (capOnlyReal: a bare-token row, or a word on its never-fake list) is
//   matched the same way by every reading of the REAL side.
//
// Pure: no DOM. Tested by test-pseudo-key.mjs.

import { isNeverFakeWord } from "./never-fake-words.js";

const KEY_FILE_RE = /^pseudonym[ _-]?key.*\.xlsx$/i;

export function isKeyFileName(name) {
  if (!name) return false;
  const base = String(name).split(/[\\/]/).pop();
  return KEY_FILE_RE.test(base.trim());
}

// Quote-blind as well as case- and space-blind, the way the extension's fold
// is: a key written with "O'Dell" binds the "O’Dell" a Word draft types.
export function fold(s) {
  return String(s == null ? "" : s).trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

function trim(s) {
  return String(s == null ? "" : s).trim();
}

// Header row: the fingerprint is the headers every key layout shares —
// DeAnonymize scans for "real value"/"replacement" by name, and so do we.
export function headerIndex(rows) {
  const lim = Math.min(rows ? rows.length : 0, 8);
  for (let i = 0; i < lim; i++) {
    const cells = (rows[i] || []).map(fold);
    if (cells.indexOf("real value") !== -1 && cells.indexOf("replacement") !== -1) return i;
  }
  return -1;
}

export function sheetsLookLikeKey(sheets) {
  for (const s of sheets || []) if (headerIndex(s && s.rows) !== -1) return true;
  return false;
}

const KEY_SHEET_NAME = "pseudonym key";
const PINNED_SHEET_NAME = "pinned (never in text)";

export function isPinnedSheet(sheet) {
  return fold(sheet && sheet.name) === PINNED_SHEET_NAME;
}

/**
 * The ONE sheet whose rows were APPLIED to the exports, or null: the tab
 * titled "Pseudonym Key" wherever it sits, else the FIRST header-bearing tab
 * that is not the pinned one. One sheet, not "every sheet that isn't the
 * pinned one" — a second tab under any other name would otherwise be read as
 * applied, collide with the live rows, and retire them.
 */
export function appliedSheet(sheets) {
  const withHeader = (sheets || []).filter((s) => headerIndex((s && s.rows) || []) !== -1);
  for (const s of withHeader) if (fold(s && s.name) === KEY_SHEET_NAME) return s;
  for (const s of withHeader) if (!isPinnedSheet(s)) return s;
  return null;
}

// ---- what a Replacement cell IS ----------------------------------------------
//
// The key's Replacement column and the LEAKS worksheet's Fix? column take ONE
// set of control words (PDF-Linker's rule, and leaks.js classifyFix reads the
// worksheet's half of it): the operator answers a leak by typing over the fake
// in the key as readily as in the worksheet, and PDF-Linker's own notes tell
// them to — "~Rasho" over a misspelling's stand-in, "*Rasho" over a scan
// error's, "phrase", "(Cross River Bank)", "[Law]". Until the next full run
// those cells sit in the key where a pseudonym used to be, and `--fix-leaks`
// leaves them there (it refuses a control typed in the key).
//
// This used to know two of them. "no", "never" and a cell wholly bracketed or
// braced were dropped as keeps; EVERY OTHER control was read as the row's
// pseudonym. A save then wrote "~Rasho" for the real "Rashoe" — the canonical
// real name, in the export — and wrapped it in a pseudonym span, which the
// marks and the save's own last check blank: nothing marked it, nothing
// refused it, and the toast counted it as a real name written as its
// pseudonym. "*Rasho" put the corrected real spelling in the file the same
// way, "(Cross River Bank)" the phrase, and "n", "phrase" and "#NAME?" put
// rubbish in it — and on screen every "phrase" in the case read as a party.
//
// So every cell is read the way PDF-Linker reads it back for the reader's own
// text (`_pn_key_reverse_pairs`, whose `control()` is this rule's twin — the
// two must answer alike) and the way `_pn_load_key` applies it:
//
//   keep      "no" / "n" / "never", and a keep-spec whose kept parts are the
//             whole value (`_pn_bracket_keep` → []). The value stays verbatim
//             in every export: the row is dropped, as it always was.
//   control   any other instruction — "yes" / "y", "phrase", a cell opening
//             with ~ * = (a misspelling, a scan error, the old alias mark) or
//             # (Excel's error text where an `=` formula could not be read
//             back: `_PN_XL_ERROR_VALUES`, and the mirror reads any # cell so),
//             a cell wrapped whole in ( ), [ ] or { }, and any cell carrying a
//             [kept] or {kept} part. The run will fake the value (or its
//             unkept rest) under a stand-in it has not drawn yet, so the key
//             holds NO pseudonym for it: the row binds nothing to reverse, to
//             forward or to offer, but its real is still a value the key
//             binds — marked where it stands, and refused by a save that
//             would write it.
//   fake      everything else: a pseudonym.
//
// Never "~V forwarded to V's fake": PDF-Linker gives a misspelling a SLIP of
// the canonical's fake, never the fake itself, since two Real Values on one
// Replacement cannot be reversed. The reader has no slip to give, so the value
// waits for the run. A keep-spec naming text the value does not hold is a
// literal replacement to `_pn_load_key` (it warns that the operator almost
// certainly did not mean one): the reader writes nothing for it, the cell
// being a keep-spec typed wrong far more often than a stand-in — and the text
// around a mistyped bracket is usually the real value copied in.
//
// A KEEP ON AN E-MAIL ADDRESS OR A WEBSITE IS NO KEEP. Every e-mail address
// and every website not ending in .gov is faked, at the owner's direction, and
// `_pn_load_key` asks `_pn_contact_value` of the row's real before it reads a
// keep there: "no", "n", "never" or a keep-spec on such a value is "not
// honoured", the row is dropped and the run fakes the value afresh. Read here
// as a keep, the row was dropped and the address with it — a leaked
// "hrasho@quillmark-law.com" with "n" typed over its stand-in stood in the
// export unmarked, and a save wrote it without a word, a value the next run
// fakes. So a keep on a contact value (`contactValue`, below) is an
// instruction like any other: marked where it stands, refused by a save,
// nothing written for it. "n" made this worse than it was, being read as a
// keep since the cell was first classified; "no", "never" and a whole
// keep-spec had the same gap before that.
const KEY_KEEP_WORDS = new Set(["no", "n", "never"]);
const KEY_CONTROL_WORDS = new Set(["yes", "y", "phrase"]);
const KEY_CONTROL_LEADS = "~*=#";
const KEY_WRAPS = { "(": ")", "[": "]", "{": "}" };
const KEY_KEEP_PART_RE = /\[([^[\]]*)\]|\{([^{}]*)\}/g;
const KEY_HAS_KEEP_PART_RE = /\[[^[\]]*\]|\{[^{}]*\}/;
const KEY_BRACKET_RE = /[[\]{}()]/;
const KEY_FRAG_EDGE_RE = /^[\s,.;:'’"\-–—]+|[\s,.;:'’"\-–—]+$/g;
/**
 * A keep-spec's faked remainder, `_pn_bracket_keep`'s answer: null where the
 * cell holds no [kept] or {kept} part or names one the value does not hold,
 * else the fragments of `real` left once each kept part is cut out — [] where
 * the parts are the whole value.
 *
 * The [bracketed] parts are cut first and the {braced} ones after, in that
 * order whatever order they were typed in, because that is the order
 * `_pn_keep_spec_parts` hands them to the cut: a value holding one part's
 * text twice ("{Law} [Law Firm]" on "Law Firm Law") is cut down to nothing
 * one way and left with a part not found the other, and PDF-Linker's answer —
 * the whole value kept — is the one that stands.
 */
function keepSpecRest(real, cell) {
  const brackets = [], braces = [];
  for (const m of String(cell).matchAll(KEY_KEEP_PART_RE)) {
    const p = (m[1] != null ? m[1] : m[2]).trim();
    if (p) (m[1] != null ? brackets : braces).push(p);
  }
  const parts = brackets.concat(braces);
  if (!parts.length) return null;
  let work = String(real == null ? "" : real);
  for (const p of parts) {
    const i = work.toLowerCase().indexOf(p.toLowerCase());
    if (i < 0) return null;
    work = work.slice(0, i) + "\u0000" + work.slice(i + p.length);
  }
  return work.split("\u0000").map((f) => f.replace(KEY_FRAG_EDGE_RE, "")).filter((f) => /[A-Za-z0-9]/.test(f));
}

// `_pn_contact_value`'s lists and shapes, as PDF-Linker has them: the one
// public address a court's own form prints (`_PN_PUBLIC_EMAILS`), the
// citation hosts its old appendix wrote (`_PN_URL_WHITELIST`, exact), the
// court's and its ADR program's sites with their subdomains
// (`_PN_PUBLIC_HOSTS`), and the url detector's two dotted branches — led by a
// scheme or "www.", or a bare domain on one of its TLDs — plus the spellings
// with a dot missing ("www kaldorlaw com", `_PN_URL_DOTLESS`), read off the
// parse PDF-Linker folds them with. A key cell is short and only a keep is
// asked, so none of it is near a matcher.
const CONTACT_PUBLIC_EMAILS = new Set(["adrcivil@lacourt.ca.gov"]);
const CONTACT_URL_WHITELIST = new Set(["leginfo.legislature.ca.gov", "law.cornell.edu", "scholar.google.com", "google.com"]);
// …and the federal SCRA site and LawHelpCA, which a form prints (PDF-Linker #510).
const CONTACT_PUBLIC_HOSTS = ["lacourt.org", "resolvelawla.com", "scra.dmdc.osd.mil", "lawhelpcalifornia.org"];
const CONTACT_EMAIL_HOST_RE = /^[A-Za-z0-9.\-_]+\.[A-Za-z]{2,}$/;
const CONTACT_EMAIL_COM_RE = /^([A-Za-z0-9][A-Za-z0-9-]*?),?(com|COM)$/;
const CONTACT_URL_LED_RE = /^(?:https?:\/\/|www\.)[^\s<>()"'‘’“”]*[^\s<>()"'‘’“”.,;:!?]$/i;
const CONTACT_URL_BARE_RE = /^[A-Za-z0-9][\w-]*(?:\.[\w-]+)*\.(?:com|net|org|law|gov|mil|edu|us|biz|info)\b(?:\/[^\s<>()"'‘’“”.,;:!?]*)?$/i;
const CONTACT_URL_DOTLESS_RE = /^(https?:\/\/)?(?:(www)(\.|[ \t]|,[ \t]?|))?([A-Za-z0-9][A-Za-z0-9-]*?)(\.|[ \t]|,[ \t]?|)(com|net|org|law|edu|us|biz|info)(\/[^\s<>()"'‘’“”]*[^\s<>()"'‘’“”.,;:!?])?$/i;
const CONTACT_SEP_RE = /^(?:[ \t]|,[ \t]?)$/;
/** `_pn_url_dotless_parts`: { host, tld } of an address printed with a dot missing, or null (a fully dotted one included). */
function dotlessUrl(v) {
  const m = CONTACT_URL_DOTLESS_RE.exec(v);
  if (!m) return null;
  const [, , www, ws = "", host, ts = "", tld] = m;
  if (www && ws === "." && ts === ".") return null;
  const com = tld === "com" || tld === "COM"; // never "Com", a citation's abbreviation
  const sepOrNone = ts === "" || CONTACT_SEP_RE.test(ts);
  const shape = www
    ? (ws === "." ? sepOrNone && com : ts === "." || (sepOrNone && com))
    // No "www": a host with a letter in it, a separator, and "com" — a
    // letterhead's line, which a key cell is the whole of.
    : CONTACT_SEP_RE.test(ts) && com && host.length > 1 && /[A-Za-z]/.test(host) && /[A-Za-z0-9]$/.test(host) && host.toLowerCase() !== "dot";
  return shape ? { host, tld } : null;
}
/**
 * `_pn_contact_value`: "e-mail address" for an address (not the public one),
 * "website" for a URL or bare domain whose host is not .gov or listed and that
 * names a host at all (not `_pn_url_fragmentary`), else "".
 */
export function contactValue(value) {
  const v = String(value == null ? "" : value).split(/\s+/).filter(Boolean).join(" ");
  if (!v) return "";
  const at = v.indexOf("@");
  if (at !== -1 && at === v.lastIndexOf("@")) {
    let h = v.slice(at + 1).replace(/\s+/g, "");
    if (h.indexOf(".") === -1) { const m = CONTACT_EMAIL_COM_RE.exec(h); if (m) h = m[1] + "." + m[2]; }
    if (v.slice(0, at).trim() && CONTACT_EMAIL_HOST_RE.test(h)) {
      return CONTACT_PUBLIC_EMAILS.has(v.normalize("NFKC").replace(/\s+/g, "").toLowerCase()) ? "" : "e-mail address";
    }
  }
  const dotless = dotlessUrl(v);
  if (!dotless && !CONTACT_URL_LED_RE.test(v) && !CONTACT_URL_BARE_RE.test(v)) return "";
  // `_pn_url_host`: the scheme, "www." and any path gone, and what the match
  // carried after the host.
  let host;
  if (dotless) host = (dotless.host + "." + dotless.tld).toLowerCase();
  else {
    const m = /^(?:https?:\/\/)?(?:www\.)?([^/\s?#]+)/i.exec(v);
    host = (m ? m[1] : v).toLowerCase().replace(/[^\w]+$/, "");
  }
  // `_pn_url_fragmentary`: a head naming no host ("http://www", a bare "www").
  const dot = host.lastIndexOf(".");
  const registrable = dot !== -1 && /[^.]/.test(host.slice(0, dot)) && /^[a-z]{2,}$/.test(host.slice(dot + 1));
  if (!registrable) {
    const lead = /^(https?:\/\/)?(www\.)?/i.exec(v);
    const named = /^[^/\s?#]*/.exec(v.slice(lead[0].length))[0];
    const anchored = !!(lead[1] || lead[2]) && /[A-Za-z0-9]/.test(named) && (!!lead[2] || !/^w{1,3}$/i.test(named));
    if (!anchored) return "";
  }
  // `_pn_url_whitelisted`: .gov alone, the listed hosts exactly, the public
  // form's sites with their subdomains.
  if (host === "gov" || host.endsWith(".gov") || CONTACT_URL_WHITELIST.has(host)) return "";
  if (CONTACT_PUBLIC_HOSTS.some((p) => host === p || host.endsWith("." + p))) return "";
  return "website";
}
/** A keep, unless `real` is a value no keep is honoured on (contactValue): then an instruction. */
const keepOn = (real) => (contactValue(real) ? "control" : "keep");

/** What a Replacement cell is to the row whose Real Value is `real`: "keep", "control" or "fake" ("" for an empty cell). */
export function keyCellKind(cell, real) {
  const t = trim(cell);
  if (!t) return "";
  if (KEY_CONTROL_LEADS.indexOf(t[0]) !== -1) return "control";
  // The words are one word each, "phrase" the longest; and a cell with no
  // bracket of any kind in it is a pseudonym from here, which is nearly every
  // row of a key — asked first, so a key of thousands costs a test a row.
  if (t.length <= 6) {
    const f = t.toLowerCase();
    if (KEY_KEEP_WORDS.has(f)) return keepOn(real);
    if (KEY_CONTROL_WORDS.has(f)) return "control";
  }
  if (!KEY_BRACKET_RE.test(t)) return "fake";
  const rest = keepSpecRest(real, t);
  if (rest) return rest.length ? "control" : keepOn(real);
  if (t.length > 1 && KEY_WRAPS[t[0]] === t[t.length - 1]) return "control";
  return KEY_HAS_KEEP_PART_RE.test(t) ? "control" : "fake";
}

const ALT_STATUS = "alt spelling"; // forward-only: fake belongs to the canonical row

// The key's address rows (PDF-Linker's `address` detector and the street and
// fragment terms `register_addresses` adds), whose street word parseKey reads.
const STREET_CATS = new Set(["address", "address_street", "address_fragment"]);
const STREET_DIRS = new Set(["n", "s", "e", "w", "ne", "nw", "se", "sw", "north", "south", "east", "west", "northeast", "northwest", "southeast", "southwest"]);
/**
 * The one word an address row changes, { real, fake }, or null: the words the
 * row's two sides share at either end set aside (the house number, the street
 * type, the City, ST ZIP), one word left on each side — or, on the real side,
 * a directional and the word, an older run having faked the two as one.
 */
export function streetWord(real, fake) {
  const words = (v) => trim(v).split(/\s+/).filter(Boolean);
  const a = words(real), b = words(fake);
  const same = (x, y) => fold(x) === fold(y);
  let i = 0;
  while (i < a.length && i < b.length && same(a[i], b[i])) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && same(a[a.length - 1 - j], b[b.length - 1 - j])) j++;
  let r = a.slice(i, a.length - j), f = b.slice(i, b.length - j);
  if (r.length === 2 && f.length === 1 && STREET_DIRS.has(fold(r[0]).replace(/\.$/, ""))) r = r.slice(1);
  if (r.length !== 1 || f.length !== 1) return null;
  const clean = (w) => w.replace(/[.,;:]+$/, "");
  const rw = clean(r[0]), fw = clean(f[0]);
  // (A numbered street's word is its ordinal, "5th": PDF-Linker gives it a
  // stand-in like any other.)
  if (!(/^\p{L}{3,}$/u.test(rw) || /^\d{1,3}(?:st|nd|rd|th)$/i.test(rw)) || !/^\p{L}{3,}$/u.test(fw)) return null;
  return { real: rw, fake: fw };
}
// Reverse-only: a one-word row PDF-Linker never fakes standing alone — a word
// of a party's name it pruned as the papers' own prose ("Provision" of
// "Provision Holdings, LLC"), refused as a bare name, a judge's bare surname.
// It is in the key so a composed fake reverses word by word, so it stays in
// `pairs`; it is out of `warn` — never marked as a real left standing, never
// written as its fake by a save, never offered as you type — because the run
// never faked the word on its own (the owner's direction, 2026-10-29: what
// PDF-Linker would not fake is not faked here either).
const FULL_NAME_ONLY_STATUS = "full name only";

// A POSSESSIVE is the party's own name, not a second party. Both marks,
// because the spreadsheet exports the straight one and Word the typographic.
const POSS_TAIL_RE = /['’]s$/i;
const POSS_MATCH_RE = /['’][sS]$/;

/**
 * Key workbook → the map. `sheets` is what parseXlsx returns.
 *
 * Returns { name, sheet, rows, pairs, warn, hint, dropped }:
 *   pairs — [{fake, real}] for display reversal, unambiguous APPLIED owners
 *   warn  — [{real, fake, pinned, control?}] every real value the key binds,
 *           with the stand-in to write instead. A real bound on BOTH tabs
 *           keeps the APPLIED fake, whatever order the sheets came in. A row
 *           whose Replacement is an instruction (keyCellKind) has fake "" and
 *           the cell's text as `control`.
 *   dropped — { keeps, controls, ambiguous, words, pinned }: what was set aside.
 */
// The key rows naming the case's own parties (parseKey's `own`): PDF-Linker's
// trusted sources and categories (`_trusted_party_tokens`).
const OWN_SOURCES = new Set(["spreadsheet", "--term"]);
const OWN_CATEGORIES = new Set(["person", "entity", "person-token", "entity-token"]);
export function parseKey(sheets, name) {
  const entries = [];
  let keeps = 0;
  let controls = 0;
  const applied = appliedSheet(sheets);
  for (const sheet of sheets || []) {
    const rows = (sheet && sheet.rows) || [];
    const hi = headerIndex(rows);
    if (hi === -1) continue;
    const pinned = sheet !== applied;
    const heads = (rows[hi] || []).map(fold);
    const realCol = heads.indexOf("real value");
    const fakeCol = heads.indexOf("replacement");
    const statusCol = heads.indexOf("status");
    const occCol = heads.indexOf("occurrences");
    const catCol = heads.indexOf("category");
    const srcCol = heads.indexOf("source");
    for (let i = hi + 1; i < rows.length; i++) {
      const row = rows[i] || [];
      const real = trim(row[realCol]);
      const fake = trim(row[fakeCol]);
      if (!real || !fake) continue;
      const kind = keyCellKind(fake, real);
      if (kind === "keep") {
        keeps++;
        continue;
      }
      // An instruction is no pseudonym (keyCellKind): the row keeps its REAL,
      // which the key still binds, and holds the cell's text as `control` —
      // never as its fake.
      if (kind === "control") controls++;
      const occ = occCol !== -1 ? parseInt(row[occCol], 10) : 0;
      entries.push({
        real,
        cat: catCol !== -1 ? fold(row[catCol]) : "",
        fake: kind === "control" ? "" : fake,
        control: kind === "control" ? fake : "",
        alt: statusCol !== -1 && fold(row[statusCol]) === ALT_STATUS,
        lone: statusCol !== -1 && fold(row[statusCol]) === FULL_NAME_ONLY_STATUS,
        occ: isFinite(occ) && occ > 0 ? occ : 0,
        pinned,
        own: catCol !== -1 && srcCol !== -1 && OWN_SOURCES.has(fold(row[srcCol])) && OWN_CATEGORIES.has(fold(row[catCol])),
        // An OCR fix: its Replacement is the text's own correct reading, not a stand-in.
        ocr: (catCol !== -1 && fold(row[catCol]) === "ocr-fix") || (srcCol !== -1 && fold(row[srcCol]) === "ocr-fix"),
      });
    }
  }

  // A row bound in the POSSESSIVE binds the bare name too: "Zachary's ->
  // John's" means Zachary IS John, so a derived base row is added unless the
  // key already carries one.
  //
  // …and so does one holding an INSTRUCTION ("Rashoe's" over "~Rasho's"): the
  // bare name is the same value, with no fake either, and the row carries the
  // instruction it came from. Skipped, as it was when the cells were first
  // classified, "Rashoe" standing on its own was bound nowhere: not marked,
  // not refused, not named as unreviewed, and a save wrote it without a word
  // — while a key kept in the library from before (warnRows) still derived
  // and marked it, one workbook answering two ways. It owns no fake (`byFake`
  // passes over it), so nothing of reversal moves.
  const haveReal = new Set(entries.map((e) => fold(e.real)));
  const derived = [];
  for (const e of entries) {
    if (!POSS_TAIL_RE.test(e.real)) continue;
    const baseReal = e.real.replace(POSS_TAIL_RE, "");
    const baseFake = e.control ? "" : e.fake.replace(POSS_TAIL_RE, "");
    if (!baseReal || (!e.control && !baseFake) || haveReal.has(fold(baseReal))) continue;
    haveReal.add(fold(baseReal));
    derived.push(e.control
      ? { real: baseReal, cat: e.cat, fake: "", control: e.control, alt: e.alt, lone: e.lone, occ: 0, pinned: e.pinned, ocr: e.ocr }
      : { real: baseReal, cat: e.cat, fake: baseFake, alt: e.alt, lone: e.lone, occ: 0, pinned: e.pinned, ocr: e.ocr });
  }
  for (const d of derived) entries.push(d);

  // Reversal: exactly one row may own each fake. Pinned rows are out of this
  // direction entirely. Alt-spelling rows never own. What is left is the
  // macro's own guard: two CANONICAL rows claiming one fake, and the mapping
  // is retired rather than restored to a coin flip. A row holding an
  // instruction has no fake to own (keyCellKind).
  const byFake = new Map();
  for (const e of entries) {
    if (e.pinned || e.control) continue;
    const k = fold(e.fake);
    if (!byFake.has(k)) byFake.set(k, []);
    byFake.get(k).push(e);
  }
  const pairs = [];
  const wordFakes = [];
  let ambiguous = 0;
  for (const group of byFake.values()) {
    const owners = group.filter((e) => !e.alt);
    // A group that is ALL synthetic promotes one row, exactly as write_key
    // does — a fake with no owner at all would reverse to nothing.
    const own = owners.length ? owners : [group[0]];
    // Ambiguous only when the REALS actually differ (the macro's own test):
    // "GARDELLA" from the caption and "Gardella" from the body are one name
    // and restore identically, since the swap recases from the matched text.
    if (new Set(own.map((e) => fold(e.real))).size > 1) {
      ambiguous++;
      continue;
    }
    const e = own[0];
    if (fold(e.fake) === fold(e.real)) continue; // never map a value onto itself
    // A fake that is itself an ordinary WORD — "We", which an older PDF-Linker
    // cut for a surname off the front of a longer name's fake — is retired
    // from the display like an ambiguous one: nothing in the text says which
    // "we" the run wrote, so reversing it painted the real name over every
    // "we" in the case. The forward direction keeps it (`warn`), so a real
    // name typed is still written as the key says.
    if (isWordFake(e.fake)) { wordFakes.push({ fake: e.fake, real: e.real }); continue; }
    pairs.push({ fake: e.fake, real: e.real });
  }

  // A STREET'S NAME WORD, read off the address rows. PDF-Linker fakes an
  // address's street name and keeps the rest ("123 Sunset Blvd, Los Angeles"
  // -> "123 Marjoram BLVD, Los Angeles"), and writes the whole address as its
  // row, never the word: the key held no "Marjoram", so wherever the street
  // stood without its whole address (no house number, a company named after
  // the building, a draft's passing mention) the reader showed the stand-in
  // in place of the name (the owner, 2026-10-30). The word each such row
  // changes is read off it as a pair of its own: display only (never in
  // `warn`, so nothing is written or refused by it), and only where it is
  // CAPITALISED (`cap`), since a street's stand-in is often a word of the
  // language ("Marjoram", "Maple"). None where a row already owns that fake or
  // two streets would give it two reals. PDF-Linker's round-trip port reads
  // the same (`_rd_street_word_pairs`).
  const owned = new Set(pairs.map((p) => fold(p.fake)));
  for (const w of wordFakes) owned.add(fold(w.fake));
  for (const g of byFake.keys()) owned.add(g);
  const streets = new Map();
  for (const e of entries) {
    if (e.pinned || e.control || e.alt || !STREET_CATS.has(e.cat)) continue;
    const w = streetWord(e.real, e.fake);
    if (!w) continue;
    const k = fold(w.fake);
    if (owned.has(k) || fold(w.fake) === fold(w.real)) continue;
    if (!streets.has(k)) streets.set(k, { fake: w.fake, reals: new Set(), real: w.real });
    streets.get(k).reals.add(fold(w.real));
  }
  for (const v of streets.values()) {
    if (v.reals.size === 1) pairs.push({ fake: v.fake, real: v.real, cap: true });
  }

  // The warning / forward list: every real value the key binds, alt
  // spellings and pinned rows included. A real bound on both tabs takes the
  // APPLIED row's fake.
  //
  // …and a row holding an INSTRUCTION (keyCellKind) is here with no fake and
  // the instruction as `control`: its real is still a value the key binds, so
  // the marks find it and a save that would write it refuses, but nothing
  // forwards it (compileForward) or offers it as you type (compileTypeahead).
  // Where one sheet holds both an instruction and a fake for the same value,
  // the instruction stands: it is what the operator typed last over that
  // row's stand-in, and the fake beside it is the one the next run re-derives.
  const warn = [];
  const seenReal = new Map();
  // A bare-token row carries its Category, which is what makes it cap-only
  // (capOnlyReal); no other row needs one.
  const rowOf = (e) => Object.assign(e.control
    ? { real: e.real, fake: "", pinned: !!e.pinned, control: e.control }
    : { real: e.real, fake: e.fake, pinned: !!e.pinned, ocr: !!e.ocr },
  TOKEN_CATS.has(e.cat) ? { cat: e.cat } : null);
  for (const e of entries) {
    if (e.lone) continue; // never faked alone (FULL_NAME_ONLY_STATUS)
    const k = fold(e.real);
    const at = seenReal.get(k);
    if (at === undefined) {
      seenReal.set(k, warn.length);
      warn.push(rowOf(e));
      continue;
    }
    const w = warn[at];
    if ((w.pinned && !e.pinned) || (w.pinned === !!e.pinned && e.control && !w.control)) warn[at] = rowOf(e);
  }

  // Which CASE this key belongs to, in one value: the real name the exports
  // used most, off the APPLIED rows only.
  let hint = "";
  let hintOcc = -1;
  for (const e of entries) {
    if (!e.pinned && !e.alt && !isCommonReal(e.real) && e.occ > hintOcc) {
      hint = e.real;
      hintOcc = e.occ;
    }
  }

  return {
    name: name || "",
    sheet: (applied && trim(applied.name)) || "",
    rows: entries.length,
    // The case's OWN parties: what the key was built from, the E-Court
    // template ("spreadsheet") and `--term` (New Real Values.txt's lines
    // among them) — PDF-Linker's `_trusted_party_tokens`, which decides when
    // a "X v. Y" recited with a year is this case's caption and not a
    // decision (textdoc.citedNameSpans). An alt spelling is a derived one.
    own: entries.filter((e) => e.own && !e.alt).map((e) => e.real),
    pairs,
    warn,
    hint,
    wordFakes,
    dropped: {
      keeps,
      // Rows whose Replacement is an instruction rather than a pseudonym: in
      // `warn` (marked, refused) and nowhere else.
      controls,
      ambiguous,
      words: wordFakes.length,
      pinned: entries.filter((e) => e.pinned).length,
    },
  };
}

/** What a key is CALLED: the case folder it came out of, else its hint. */
export function keyTitle(key) {
  const k = key || {};
  const folder = trim(k.folder);
  if (folder) return folder;
  const hint = trim(k.hint);
  const name = trim(k.name);
  if (hint && name) return hint + " — " + name;
  return hint || name || "pseudonym key";
}

function pairSet(key) {
  return ((key && key.pairs) || []).map((p) => fold(p.real) + ">" + fold(p.fake));
}

/** A short content signature over the reversal pairs (FNV-1a, order-free). */
export function keySignature(key) {
  const pairs = pairSet(key).sort();
  let h = 2166136261;
  for (const s of pairs) {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 10;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/**
 * Are these the SAME CASE's key — one perhaps refreshed by a re-run that added
 * rows? A re-run only ever grows a key, so the older key's pairs survive into
 * the newer one nearly whole; two different cases share at most incidental
 * bindings.
 */
export function sameCaseKey(a, b) {
  const A = new Set(pairSet(a));
  const B = pairSet(b);
  if (!A.size || !B.length) return false;
  let shared = 0;
  for (const s of B) if (A.has(s)) shared++;
  return shared >= Math.max(3, Math.ceil(Math.min(A.size, B.length) * 0.6));
}

// ---- matching ---------------------------------------------------------------

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A space in a value matches a GAP: any run of spaces, or a line break —
// with the pleading gutter number that opens the next line (" 9  ", or a
// bare " 9" on an empty line) and any blank line between — so a name
// wrapped at the margin, its halves two numbered lines apart, is one name.
// The number is a gutter number only where PDF-Linker writes one: one or
// two digits opening the line, two spaces or the line's end after it.
const GUTTER_TOKEN = "(?: ?\\d{1,2}(?=[ ]{2}|[ ]*\\r?\\n|[ ]*$))?";
const GAP = "(?:[ \\t]|\\r?\\n" + GUTTER_TOKEN + ")+";
// A gap that crosses at least one line, for cutting a match into its lines.
const LINE_GAP_RE = new RegExp("[ \\t]*(?:\\r?\\n" + GUTTER_TOKEN + "[ \\t]*)+", "g");
const GAP_RE = new RegExp(GAP, "g");

// MARKDOWN'S OWN MARKS. My-Macros' Markdown export (and any Markdown) writes
// a name among marks claude.ai renders away and the reader shows as written:
// emphasis that starts or stops inside it ("*Ingrid* Strangeways", a caption's
// "**QUARRY FINCH**, an individual"), a tracked change ("Ingrid{++ ++}Strangeways",
// a deleted "{--Smith--}" between its words), a strike (textdoc.js
// strikeRuns: PDF-Linker strikes a line at a time, so a name a struck line
// wraps is "Ingrid~~" at the end of one line and "~~Strangeways" at the head
// of the next), and the escape before a character Markdown would read as
// markup ("ingrid\_s@mail.org"). A value matches through them: MARK may
// stand wherever a word of the value meets a blank or a mark of punctuation,
// and a mark of punctuation may carry its escape. Every MARK alternative is a
// fixed opening ({, +, *, _, ~), so the run reads in one pass.
const MARK = "(?:[*_]|~~|\\{\\+\\+|\\+\\+\\}|\\{--[^}\\n]{0,200}?--\\})*";
// The same marks in a MATCHED text, to be taken out of it: an escape first
// (its character stays — an escaped "*" is an asterisk), then a tracked
// change, a strike, emphasis, and an underscore standing at a word's edge
// ("ingrid_s" keeps its own).
const MARK_STRIP_RE = /\\([!-\/:-@[-`{-~])|\{--[^}\n]{0,200}?--\}|\{\+\+|\+\+\}|~~|\*+|(?<![A-Za-z0-9\\])_+|_+(?![A-Za-z0-9])/g;
// …and where a matched name is cut for them, so the marks stay in the text
// between its pieces the way a line break and its gutter number do.
const MARK_CUT_RE = /[ \t]*(?:(?<!\\)\*|(?<!\\)~~|(?<![A-Za-z0-9\\])_|(?<!\\)_(?![A-Za-z0-9])|\{\+\+|\+\+\}|\{--[^}\n]{0,200}?--\})+[ \t]*/g;
/** A matched text without Markdown's marks in it: escapes read, emphasis and tracked changes gone. */
export function foldMarks(s) {
  return String(s == null ? "" : s).replace(MARK_STRIP_RE, (m, esc) => (esc != null ? esc : ""));
}
/**
 * The text with every gap read as one space — what a wrapped match looks up
 * as — and Markdown's marks out of it (foldMarks).
 */
export function foldGaps(s) {
  return foldMarks(s).replace(GAP_RE, " ");
}

// A matcher over the key's values. Boundaries are alphanumeric lookarounds
// rather than \b, because a fake can end in a digit ("Deverell5") or hold an
// @ ("quenby3@postbox9.org"), and a space in a value matches a GAP, so a name
// wrapped over a line and its gutter number is still one name.
//
// It used to be ONE alternation over every value, longest first, and for a
// key of a few dozen names that is the right thing. For a key of a few
// thousand it is two disasters at once:
//
//   The pattern is half a megabyte — every space written as a fifty-character
//   gap — and the engine REFUSES one that big. Worse, it refuses it LATE: the
//   pattern is accepted and "Invalid regular expression: too large" is thrown
//   the first time anything is matched against it, which was inside the first
//   document opened. The file simply never opened, and nothing said why.
//
//   And where it did run, it ran at the speed of the whole key. The engine
//   tries alternatives in order at every position it cannot rule out, so a
//   thousand names that begin with a thousand different letters is a thousand
//   attempts per word of the document: four thousand names over a single page
//   of pleading paper measured at 2.4 SECONDS. A document is hundreds of
//   pages, and the reader reads one whenever it opens a file, marks the text
//   or saves — which is a tab that does not scroll and does not answer a
//   button, and a browser that eventually offers to kill the page.
//
// So the values are INDEXED BY THEIR FIRST WORD. A name can only stand where
// its own first word stands: the words of the text are walked once (a plain
// character-class scan, which is the one thing a regex engine does quickly),
// each is looked up in a map, and only the handful of values filed under that
// word — longest first, so the full name still beats its own surname token —
// are tried, each by its own small sticky pattern. The answers are identical;
// the work is proportional to the DOCUMENT rather than to the document times
// the key.

/**
 * One value as a pattern: the blank between its words as a gap, a possessive
 * allowed after it.
 *
 * THE BLANK BETWEEN ITS WORDS, not each space in it. A gap is itself a `+`
 * over whitespace, so a value carrying a RUN of it — "Set" and "Hepworth"
 * twelve spaces apart, which is what a key holds when the run captured a name
 * standing in two columns of a caption, or wrapped at the margin — became a
 * dozen of those quantifiers in a row, and a dozen `+`s reading one run of
 * blank between them is every way of cutting that run into a dozen pieces.
 * Each extra space QUADRUPLED the work: four spaces read a page in 18 ms,
 * eight in two seconds, and the operator's key had one with a line break and
 * fifty-two — the sweep held the tab for two minutes on a single declaration
 * and the browser offered to kill it.
 *
 * One run is one gap, which is also what `fold` has always done on the other
 * side of the question (it reads every run as a single space before looking a
 * match up), so the two now agree. It fixes a quiet wrong answer as well: a
 * run holding a LINE BREAK was left in the pattern as a literal newline, so
 * the value only ever matched text broken in the very same place.
 */
function altFor(v) {
  const t = String(v).trim();
  let out = "";
  let prev = ""; // what came last: "w" a word, "p" a mark of punctuation, "s" a blank
  for (const run of t.match(VALUE_RUN_RE) || []) {
    if (/^\s/.test(run)) {
      out += MARK + GAP + MARK;
      prev = "s";
      continue;
    }
    const word = VALUE_WORD_RE.test(run);
    // Where a word meets punctuation, emphasis may open or close.
    if (prev && prev !== "s" && (prev === "w") !== word) out += MARK;
    out += word ? escapeRe(run) : charPattern(run);
    prev = word ? "w" : "p";
  }
  return out + (POSS_TAIL_RE.test(t) ? "" : "(?:['‘’][sS])?");
}
// A value read as words, blanks and single marks of punctuation.
const VALUE_RUN_RE = /\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu;
const VALUE_WORD_RE = /^[\p{L}\p{N}]/u;
// One mark of punctuation in a value: either quote, straight or curly, and
// Markdown's escape before it allowed.
function charPattern(c) {
  if (/['‘’]/.test(c)) return "\\\\?['‘’]";
  if (/["“”]/.test(c)) return '\\\\?["“”]';
  if (/[!-\/:-@[-`{-~]/.test(c)) return "\\\\?" + escapeRe(c);
  return escapeRe(c);
}
// A value's edges. A word character on the other side makes it part of a
// longer word, and so does an underscore joining one ("Rasho_Helen_Decl"),
// but an underscore on its own is Markdown's emphasis ("_Ingrid_").
const WORD_CLASS = "[A-Za-z0-9]";
const BEFORE = "(?<![A-Za-z0-9]|[A-Za-z0-9]\\\\?_)";
const AFTER = "(?![A-Za-z0-9]|\\\\?_[A-Za-z0-9])";
const LEAD_WORD_RE = new RegExp("^" + WORD_CLASS + "+");
/**
 * A matcher, standing in for a global RegExp over exactly what the readers of
 * one here use: `exec` with `lastIndex`, `test`, and `String.replace` (through
 * Symbol.replace). Leftmost wins, and at the same place the longest value
 * does — which is what the one alternation's own ordering meant.
 */
class Matcher {
  constructor(values) {
    this.byWord = new Map();  // a value's first word, folded → its values, longest first
    const loose = [];         // …and the ones that do not begin with a word character
    for (const v of values) {
      const lead = (String(v).match(LEAD_WORD_RE) || [""])[0].toLowerCase();
      if (!lead) { loose.push(v); continue; }
      // Each value keeps its own small sticky pattern, built here and compiled
      // by the engine only if that word is ever met: a key of thousands is
      // thousands of patterns that mostly cost nothing.
      const entry = { v, rx: stickyOf([altFor(v)]) };
      const list = this.byWord.get(lead);
      if (list) list.push(entry); else this.byWord.set(lead, [entry]);
    }
    // Longest first, which is the ordering the single alternation had: the
    // full name beats its own surname token.
    for (const list of this.byWord.values()) list.sort((a, b) => b.v.length - a.v.length);
    // A value beginning with a punctuation mark cannot be found by the word it
    // starts with, so those few keep an alternation of their own, read the way
    // the whole key used to be.
    this.loose = loose.length ? oneMatcher(loose.sort((a, b) => b.length - a.length).map(altFor)) : null;
    this.words = new RegExp(WORD_CLASS + "+", "g");
    this.lastIndex = 0;
    this.global = true;
    this.reset("");
  }
  reset(text) {
    this.text = text;
    this.from = 0;
    this.words.lastIndex = 0;
    this.looseAt = -1;   // where the loose part's next match stands
    this.looseHit = null;
  }
  exec(text) {
    const s = String(text == null ? "" : text);
    const from = this.lastIndex > 0 ? this.lastIndex : 0;
    // The words are walked ONCE across a whole reading: a walk that started
    // again from here for every name found would read the document over and
    // over, which on a long one is the document squared.
    if (this.text !== s || from < this.from) this.reset(s);
    this.from = from;
    if (from > s.length) { this.lastIndex = 0; return null; }
    if (this.words.lastIndex < from) this.words.lastIndex = from;
    // The loose part, kept the same way: what it found still stands until the
    // walk goes past it.
    if (this.loose && this.looseAt < from) {
      this.loose.lastIndex = from;
      const m = this.loose.exec(s);
      this.looseHit = m;
      this.looseAt = m ? m.index : Infinity;
    }
    let best = null;
    let m;
    while ((m = this.words.exec(s))) {
      const start = m.index;
      if (start < from) continue;
      if (best && start > best.index) break; // nothing further can be leftmost
      const list = this.byWord.get(m[0].toLowerCase());
      if (!list) continue;
      for (const e of list) {
        e.rx.lastIndex = start;
        const hit = e.rx.exec(s);
        if (!hit) continue;
        best = [hit[0]];       // longest value first: the first that fits is the one
        best.index = start;
        best.input = s;
        break;
      }
      if (best) break;
    }
    // The walk stops on the word it matched, so the next reading begins there
    // and passes over it: a match further on is never missed.
    if (best) this.words.lastIndex = best.index;
    const loose = this.looseHit;
    if (loose && (!best || loose.index < best.index || (loose.index === best.index && loose[0].length > best[0].length))) best = loose;
    // The protocol, as a global regex keeps it: past the match, or back to the
    // start when there is none. A zero-length match leaves lastIndex where it
    // is, and the caller moves it on, exactly as it does for a RegExp.
    this.lastIndex = best ? best.index + best[0].length : 0;
    return best;
  }
  test(text) {
    const held = this.lastIndex;
    this.lastIndex = 0;
    const m = this.exec(text);
    this.lastIndex = held;
    return !!m;
  }
  [Symbol.replace](text, replacement) {
    const s = String(text == null ? "" : text);
    const fn = typeof replacement === "function" ? replacement : null;
    let out = "", at = 0;
    this.lastIndex = 0;
    let m;
    while ((m = this.exec(s))) {
      out += s.slice(at, m.index) + (fn ? fn(m[0], m.index, s) : String(replacement));
      at = m.index + m[0].length;
      if (m.index === this.lastIndex) this.lastIndex++;
      if (this.lastIndex > s.length) break;
    }
    this.lastIndex = 0;
    return out + s.slice(at);
  }
}
/** One value, matched only where it is tried: sticky, at a place chosen already. */
function stickyOf(alts) {
  return new RegExp(BEFORE + "(?:" + alts.join("|") + ")" + AFTER, "iy");
}
function oneMatcher(alts) {
  return new RegExp(BEFORE + "(?:" + alts.join("|") + ")" + AFTER, "gi");
}
/**
 * A matcher for FINDING, which is not the same question as matching a name.
 * A name is a whole word — "Lasso" is not found inside "Lassoed" — and that
 * is the whole point of buildMatcher. A search is the opposite: the operator
 * types part of a word on purpose, and a find that only answered on whole
 * words would be a find that misses what is plainly on the page. So: no word
 * boundaries, no possessive, and the spaces still read as gaps, so a phrase
 * wrapped at the margin over a gutter number is found as one phrase. Case is
 * ignored unless `caseSensitive` (the find bar's Match case) asks for it.
 */
export function buildFindMatcher(values, { caseSensitive = false } = {}) {
  const list = (values || []).filter((v) => String(v || "").trim());
  if (!list.length) return null;
  const alts = list.slice().sort((a, b) => b.length - a.length).map((v) => escapeRe(String(v).trim()).replace(/\s+/g, GAP));
  return new RegExp("(?:" + alts.join("|") + ")", caseSensitive ? "g" : "gi");
}

export function buildMatcher(values) {
  // Trimmed, because a value with a space in front of it has no first word to
  // be filed under and would fall to `loose` — the one big alternation the
  // index exists to avoid.
  const list = (values || []).map((v) => (v == null ? "" : String(v).trim())).filter((v) => v);
  if (!list.length) return null;
  // One value is one small pattern, and the reader asks for those by the
  // thousand (the LEAKS row in front, a flagged value): it stays a regex.
  if (list.length === 1) return oneMatcher([altFor(list[0])]);
  return new Matcher(list.slice().sort((a, b) => b.length - a.length));
}

/**
 * The shape a name is written in, read off the text that stands there:
 *   upper  SHOUTED, the whole thing        (a caption, a heading)
 *   lower  quiet, the whole thing          (a slug, a lowercased list)
 *   title  ordinary text — anything else   (prose: "John Doe", but also
 *          "McDonald", "Zenith Holdings, LLC", "Bank of Zenith")
 * `none` is a value with no letters at all (a case number, a phone number).
 *
 * There is no shape that means "keep the replacement as the key stores it":
 * text with capitals of its own inside it is still ordinary text, and the
 * name that replaces it reads as ordinary text too. That was once a fourth
 * shape, `mixed`, and every fake with an internal capital, an "LLC" or an
 * "of" in it put the key's shouted caption spelling into the middle of a
 * sentence. (The extension's src/pseudo.js, #331.)
 */
export function caseShape(s) {
  // A trailing 's is read past: "JOHN DOE's" is still a shout.
  const t = String(s == null ? "" : s).replace(POSS_TAIL_RE, "");
  if (!/\p{L}/u.test(t)) return "none";
  // A caption shouts "McALLISTER" with the c of its Mc/Mac still small; the
  // capitals after it are what say the name is shouted.
  if (t.replace(/\bMa?c(?=[A-Z]{2})/g, (p) => p.toUpperCase()) === t.toUpperCase()) return "upper";
  if (t === t.toLowerCase()) return "lower";
  return "title";
}

const KEEP_UPPER = new Set(
  (
    "usa esq dba aka fka hoa ada eeoc inc " +
    "irs dmv fbi cia epa doj dhs faa atf dea sec fda fcc ftc osha ssa nlrb ibm aol"
  ).split(" ")
);

// A generational suffix — "JOHN SMITH III" is John Smith III, not Iii.
const ROMAN_RE = /^X{0,3}(?:IX|IV|V?I{0,3})$/;

function looksAbbrev(word) {
  const letters = word.replace(/[^\p{L}]/gu, "");
  if (!letters) return false;
  if (letters.length <= 2) return true;
  if (KEEP_UPPER.has(letters.toLowerCase())) return true;
  if (ROMAN_RE.test(letters.toUpperCase())) return true;
  // Accents off for the vowel test: "MÉN" is a word, not an abbreviation.
  const bare = letters.normalize("NFD").replace(/\p{M}/gu, "");
  return letters.length <= 4 && !/[AEIOUY]/i.test(bare);
}

// Letters of any script, with an apostrophe INSIDE the word: "O'Brien" and
// "Coderre's" are one word each, and "JOSÉ" is not split at the É.
const WORD_RE = /\p{L}+(?:['‘’]\p{L}+)*/gu;

// A shouted word that keeps a small letter in its prefix, the way a caption
// writes "McALLISTER", "MacDONALD" or "DeMARCO".
const PREFIX_SHOUT_RE = /^(\p{Lu}\p{Ll}{1,2})(\p{Lu}{2,})$/u;

// Shouted: all capitals ("SMITH"), or capitals after a cased prefix
// ("McALLISTER"). "McDonald", "OneWest" and "Jr" are not.
function isShoutedWord(w) {
  if (w === w.toUpperCase()) return w !== w.toLowerCase();
  return PREFIX_SHOUT_RE.test(w);
}

// The small words a title pass leaves small after the first word: "BANK OF
// AMERICA" reads "Bank of America", not "Bank OF America".
const SMALL_WORDS = new Set("of and the for in on at to by or".split(" "));

function titleWord(w, first) {
  if (!first && SMALL_WORDS.has(w.toLowerCase())) return w.toLowerCase();
  // In an all-caps word there is nothing to read, so the guess is made: an
  // abbreviation keeps its capitals and everything else is titled.
  if (w === w.toUpperCase() && looksAbbrev(w)) return w;
  // "MCDONALD" is McDonald. (Not Mac, which is as often Mack, Macy or Machado.)
  if (/^mc[a-z]{2}/i.test(w)) return "Mc" + w.charAt(2).toUpperCase() + w.slice(3).toLowerCase();
  const p = w.match(PREFIX_SHOUT_RE);
  if (p) return p[1] + p[2].charAt(0) + p[2].slice(1).toLowerCase();
  const out = w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  // "O'BRIEN" is O'Brien: one letter and an apostrophe is a prefix. (A
  // possessive's 's is one letter AFTER the mark, so "SMITH'S" is untouched.)
  return out.replace(/^(\p{L}['‘’])(\p{L})(?=\p{L})/u, (m, a, b) => a + b.toUpperCase());
}

// A value in both cases that is nonetheless a caption's spelling: most of its
// capitalised words are shouted — "JOHN SMITH, Jr.", "CHRISTOPHER McALLISTER",
// "JOHN SMITH, an individual". An abbreviation is no evidence either way
// (prose writes "IBM" too), and neither is a lowercase word.
function mostlyShouted(core) {
  let shouted = 0;
  let prose = 0;
  for (const w of core.match(WORD_RE) || []) {
    if (w === w.toLowerCase()) continue;
    if (!isShoutedWord(w)) prose++;
    else if (!(w === w.toUpperCase() && looksAbbrev(w))) shouted++;
  }
  return shouted > prose;
}

/**
 * Write `value` in `shape`. Titling puts a name into ordinary prose and
 * genuinely re-cases: the key's "ZACHARY CODERRE" reads "Zachary Coderre".
 * A value with both cases in it ("McDonald", "Cross River Bank, LLC") is
 * already written the way prose writes it and is left as it is — unless most
 * of its capitalised words are shouted (mostlyShouted), and then the shouted
 * words are titled and the rest left as written.
 */
export function applyCase(shape, value) {
  const v = String(value == null ? "" : value);
  if (shape === "upper") return v.toUpperCase();
  if (shape === "lower") return v.toLowerCase();
  if (shape === "title") {
    // A possessive row's "CODERRE's" is not a value in both cases.
    const core = v.replace(POSS_TAIL_RE, "");
    const both = core !== core.toUpperCase() && core !== core.toLowerCase();
    if (both && !mostlyShouted(core)) return v;
    let first = true;
    return v.replace(WORD_RE, (w, at) => {
      // An ordinal's letters ("5th", a numbered street's word) are no word
      // to capitalise: "Chestnut" read back as its street wrote "5Th".
      if (at > 0 && /\d/.test(v[at - 1]) && /^(?:st|nd|rd|th)$/i.test(w)) { first = false; return w.toLowerCase(); }
      const out = !both || isShoutedWord(w) ? titleWord(w, first) : w;
      first = false;
      return out;
    });
  }
  return v;
}

/**
 * The replacement in the matched text's own voice: the shape is read off the
 * text and written onto the replacement, every time. And a word the
 * replacement SHARES with the text is spelled as the text spells it —
 * "SILVERGATE., Inc." for "U.S.A., INC." reads "U.S.A., Inc."
 */
export function mirrorCase(sample, value) {
  return mirrorQuotes(sample, sharedWords(sample, applyCase(caseShape(sample), value)));
}

// Quote marks follow the text the way case does (the extension's
// mirrorQuotes): the key's "O'Neil" for a draft's "O’Dell" reads "O’Neil",
// and a curly key value standing for straight text reads straight.
function mirrorQuotes(sample, value) {
  const v = String(value == null ? "" : value);
  if (!/['"‘’“”]/.test(v)) return v;
  const m = String(sample == null ? "" : sample).match(/['"‘’“”]/);
  if (!m) return v;
  if (m[0] === "'" || m[0] === '"') return v.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  let out = "";
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    const opens = i === 0 || /[\s(\[{‘“]/.test(out[i - 1]);
    if (c === "'") out += opens ? "‘" : "’";
    else if (c === '"') out += opens ? "“" : "”";
    else out += c;
  }
  return out;
}

// Every word of `out` that also stands in `sample` (case-blind) takes the
// sample's spelling of it. A trailing 's on the sample is not part of its
// last word.
function sharedWords(sample, out) {
  const spelled = new Map();
  for (const w of String(sample == null ? "" : sample).replace(POSS_TAIL_RE, "").match(WORD_RE) || []) {
    const k = fold(w);
    if (!spelled.has(k)) spelled.set(k, w);
  }
  if (!spelled.size) return out;
  return out.replace(WORD_RE, (w) => (spelled.has(fold(w)) ? spelled.get(fold(w)) : w));
}

// The 's follows the sentence around it: shouted with a shout, quiet with a
// quiet line, otherwise as typed. But an acronym's capitals are its spelling,
// not a shout: where the key itself spells the matched word in capitals
// (`keyText`, the searched side: "TRUENORTH", "PNC"), "TRUENORTH's" in a
// sentence is prose, and reading it as a shout wrote "ABC'S". The 's is then
// kept as typed, so a caption's "TRUENORTH'S" is still "ABC'S". The same rule
// as the extension's src/pseudo.js.
export function casedSuffix(shape, suffix, keyText) {
  if (!suffix) return "";
  if (shape === "upper") return shoutedLetters(String(keyText || "").replace(POSS_TAIL_RE, "")) ? suffix : suffix.toUpperCase();
  if (shape === "lower") return suffix.toLowerCase();
  return suffix;
}

// Ordinary English a key row can end up binding (a harvested token, a one-word
// business short form) but that a person types in NORMAL USE. A real value
// that IS one of these words, standing alone, is left out of the forward
// direction: rewriting "and" on save would wreck the sentence.
const COMMON_WORDS = new Set(
  (
    "a an the and or but nor so if then than as at by for from in into of on onto to with " +
    "without under over is are was were be been being am do does did done has have had " +
    "having will would can could shall should may might must not no yes it its he she they " +
    "them his her their this that these those there here who whom whose which what when " +
    "where why how all any each every some most more less few both other another same such " +
    "only also very just about above below between during before after again further once " +
    "per via etc et al mr mrs ms dr jr sr no. vs v " +
    // The pronouns and the rest of the two-letter words: a fake that is one
    // of them reads as the word wherever it stands (parseKey's wordFakes).
    // Not "ye": no filing uses the word, PDF-Linker draws "YE" for a
    // two-letter acronym, and on this list the pair was retired from the key
    // and "Ye" as a real surname was never marked.
    "i me my mine we us our ours you your yours him hers theirs itself myself " +
    "ourselves yourself themselves am go hi oh ok up"
  ).split(/\s+/)
);

export function isCommonReal(value) {
  const f = fold(value);
  return f.length < 2 || (COMMON_WORDS.has(f) && f.indexOf(" ") === -1);
}

// Letters a court filing writes ON THEIR OWN as an abbreviation: a state's
// postal code ("Los Angeles, CA 90012"), a caption's "Re:", a code's or a
// reporter's short name, a corporate suffix, a title, a street type. An older
// PDF-Linker drew an acronym's stand-in off its company's fake ("Sentinel
// Highland" -> "Cobalt Arclight", so "SH" -> "CA"), and since a fake is
// reversed wherever it stands, case-blind, every state code of the case read
// "SH" and every "Re:" the initials whose stand-in was "RE" (the owner,
// 2026-11-24). Such a stand-in is retired from the display like an ordinary
// word (parseKey's wordFakes): nothing tells the run's "CA" from the state's.
// PDF-Linker draws none now and its full run redraws an older key's; its
// `_PN_STAND_IN_ABBREVS` is this list, pinned to it under node.
export const ABBREV_FAKES = new Set(
  (
    "al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt " +
    "ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc pr " +
    "gu vi as mp " +
    "re cf ibid ex exh vs et al aka dba fka nka fbo no nos pp pg ch sec ss cv cal " +
    "app usc ccp crc ccr cfr evid fam gov lab pen veh civ bus prof hsc wic rpc us " +
    "usa am pm dob ssn tel fax ext po apt ste dept rm esq esqs jr sr ii iii iv vii " +
    "viii ix xi xii dds phd rn cpa jd llm mr mrs ms mx dr hon llc inc lp llp pc plc " +
    "pllc apc corp ltd assn fsb na ad bc sf nyc cc bcc attn atty st rd ave blvd hwy " +
    "ln nw sw osc msj msa rfa rfp rjn poc pos cmc fsc tro ud udc lasc cd ed wd est " +
    "pst pdt"
  ).split(/\s+/).filter(Boolean)
);

/** A fake the display retires: an ordinary word, or an abbreviation's letters (two to five) in a fake with no digit. */
export function isWordFake(value) {
  if (isCommonReal(value)) return true;
  // A fake with a digit is no abbreviation: a date of birth's "DOB: 03/12/1961"
  // spells "dob" in its letters, a docket's "CA-1234" "ca".
  if (/[0-9]/.test(String(value == null ? "" : value))) return false;
  const letters = String(value == null ? "" : value).replace(/[^A-Za-z]/g, "").toLowerCase();
  return letters.length >= 2 && letters.length <= 5 && ABBREV_FAKES.has(letters);
}

// PDF-Linker's bare-token categories (`_PN_TOKEN_CATS`): a word split out of a
// longer name, or a document's one-word short form for one. It never matches
// an occurrence written in lower case there (`_pn_term_is_cap_only`).
const TOKEN_CATS = new Set(["person-token", "entity-token", "short-name"]);

/**
 * Whether a warning row's real is matched only where it is CAPITALISED — an
 * occurrence whose first letter is lower case is no name, so it is neither
 * marked, refused nor written as its fake. PDF-Linker's own rule, so the reader
 * fakes what the run fakes and leaves what the run left: a ONE-word real that
 * is a bare-token row (its Category), or whose word is on PDF-Linker's
 * never-fake list (never-fake-words.js, `Never Fake Words.txt`: English that is
 * no surname, and the vocabulary its bare-token screens refuse). A party's
 * "Provision" is still faked; the "provision" of a contract is not. A value of
 * more than one word is matched in any case, as before.
 */
export function capOnlyReal(row) {
  const real = String((row && row.real) || "").trim();
  if (!real || /\s/.test(real)) return false;
  if (TOKEN_CATS.has(row.cat)) return true;
  return isNeverFakeWord(real.replace(POSS_TAIL_RE, ""));
}
const capOnlySet = (rows) => {
  const out = new Set();
  for (const w of rows) if (capOnlyReal(w)) out.add(fold(w.real));
  return out.size ? out : null;
};
// A match a cap-only real does not take: written with a small first letter.
// `hit` is lookup's (its suffix says which value matched); without one, the
// match is read as a value and as a value's possessive (textdoc's own lookup).
export function capOnlyMiss(compiled, matched, hit) {
  if (!compiled || !compiled.capOnly || !/^\p{Ll}/u.test(matched)) return false;
  const g = foldGaps(matched);
  if (hit) return compiled.capOnly.has(fold(hit.suffix ? g.slice(0, -hit.suffix.length) : g));
  const mp = g.match(POSS_MATCH_RE);
  return compiled.capOnly.has(fold(g)) || (!!mp && compiled.capOnly.has(fold(g.slice(0, -mp[0].length))));
}

/**
 * The key's fakes that are ordinary words, as { fake, real }: retired from the
 * display (parseKey). Read off the pairs as well, for a key parsed and kept in
 * the library before the rule existed.
 *
 * A key kept from before its control cells were read (pairRows, below) took
 * "n", "y" and "yes" typed over a stand-in for fakes that are ordinary words,
 * and the reader's toast named them as stand-ins a full run would replace —
 * "The key fakes “n” for “Quillon”". They are instructions, and are left out.
 */
export function wordFakesOf(key) {
  if (!key) return [];
  const words = Array.isArray(key.wordFakes) && key.wordFakes.length ? key.wordFakes
    : (key.pairs || []).filter((p) => isWordFake(p.fake)).map((p) => ({ fake: p.fake, real: p.real }));
  return readsControls(key) ? words : words.filter((p) => p && keyCellKind(p.fake, p.real) === "fake");
}

// A key parsed before its control cells were read (keyCellKind), and kept in
// the library since — the reader opens a lone file under the last key it was
// given, without the workbook to read again — carries an instruction as a
// row's FAKE: "~Rasho" bound to "Rashoe" in its pairs and its warning rows
// alike. The keys are read through these two, so such a key answers as a
// fresh parse would: the instruction reverses nothing and is never written,
// its real is still marked, and a keep ("n") binds nothing at all. A key this
// parseKey made says so (`dropped.controls` is a number) and is taken as it
// stands; an older one costs one classification a row, on a compile — no
// matcher is touched.
const readsControls = (key) => !!(key && key.dropped && typeof key.dropped.controls === "number");
function pairRows(key) {
  const pairs = (key && key.pairs) || [];
  return readsControls(key) ? pairs : pairs.filter((p) => p && keyCellKind(p.fake, p.real) === "fake");
}
function warnRows(key) {
  if (readsControls(key)) return key.warn || [];
  const out = [];
  for (const w of (key && key.warn) || []) {
    if (!w || w.control || !w.fake) { if (w) out.push(w); continue; }
    const kind = keyCellKind(w.fake, w.real);
    if (kind === "fake") out.push(w);
    else if (kind === "control") out.push({ real: w.real, fake: "", pinned: !!w.pinned, control: w.fake });
  }
  return out;
}

/**
 * Reversal matcher: fake → real. A fake that is an ordinary word is never reversed (wordFakesOf).
 *
 * WHEREVER THE FAKE STANDS, with no reading of what is around it. The reader's
 * pages used a matcher that left a fake standing inside anything shaped like a
 * cited decision's name (textdoc.citedNameSpans), on the theory that the run
 * never fakes there. The run does: a trial-court case's parties, this case's
 * own prior appeal, an operator's party beside a docket, a writ's real party
 * in interest, and every name its own guard reads differently from the
 * reader's. Those pages showed the stand-ins, or half a name ("Redgrave v.
 * Oakhaven Farms LLC"), with nothing over them. PDF-Linker reads every export
 * back through THIS matcher against the original (its round trip) and keeps
 * the authorities its folder cites out of the fake pools, so a fake on the
 * page is the run's; a shape test of the reader's own could only disagree
 * with it (the owner, 2026-11-10: every real value shown where the fake is).
 */
export function compile(key) {
  // (A street's word, `cap`, reverses where it is capitalised only, so an
  // ordinary word may be one: parseKey.)
  const pairs = pairRows(key).filter((p) => p.cap || !isWordFake(p.fake));
  const map = new Map(pairs.map((p) => [fold(p.fake), p.real]));
  const capOnly = new Set(pairs.filter((p) => p.cap).map((p) => fold(p.fake)));
  // The fake as the key spells it, for the casing (keySpelled).
  const spell = new Map(pairs.map((p) => [fold(p.fake), p.fake]));
  const rx = buildMatcher(pairs.map((p) => p.fake));
  return { rx, map, spell, capOnly: capOnly.size ? capOnly : null };
}

/**
 * FORWARD matcher: real → fake, the ReAnonymize direction. Built from the
 * same rows the warning watches (alt spellings included — real→fake is exactly
 * what they are for; keeps and common words excluded), longest real first.
 *
 * A row holding an INSTRUCTION (parseKey's `control`) has no fake, and gets
 * none here: its real is MATCHED, so the matcher stops on it longest first,
 * and maps to nothing, so nothing is written there. Matched rather than left
 * out, because left out it would be read through its own shorter words: the
 * key binding "Helen" to "Ingrid" and holding "~Helen Rasho" over "Helen
 * Rashoe" made a save write "Ingrid Rashoe" — the surname in the clear beside
 * a stand-in, a name half scrubbed that reads as done, and with the longer
 * name gone from the text no mark and no refusal left to say so. The same
 * protection a keep has from being blanked before this side reads the text.
 */
export function compileForward(key) {
  const warn = warnRows(key).filter((w) => !isCommonReal(w.real));
  const map = new Map();
  const spell = new Map();
  for (const w of warn) if (w.fake && !map.has(fold(w.real))) { map.set(fold(w.real), w.fake); spell.set(fold(w.real), w.real); }
  const rx = buildMatcher(warn.map((w) => w.real));
  return { rx, map, spell, capOnly: capOnlySet(warn) };
}

/**
 * The stand-ins only the key's PINNED sheet holds ("Pinned (never in text)":
 * bindings no export carried when the run wrote the key), which DeAnonymize.bas
 * does not read: a draft carrying one keeps the stand-in where the real name
 * should come back. The forward side writes them all the same — a real name
 * typed is never written as itself — and PDF-Linker's next run, finding an
 * export that carries one, moves its row onto the reversal sheet; until then
 * the export is not to go out, and the save says so (text-reader's
 * pinnedNote). An OCR fix's row is left out (its Replacement is the text's
 * own correct reading), and so is a stand-in the applied sheet also reverses.
 * → { rx, map: fold(fake) → real }, or null where there is none.
 */
export function compilePinnedFakes(key) {
  const live = new Set(pairRows(key).map((p) => fold(p.fake)));
  const rows = warnRows(key).filter((w) => w.pinned && w.fake && !w.control && !w.ocr && !isWordFake(w.fake) && !live.has(fold(w.fake)));
  if (!rows.length) return null;
  const map = new Map();
  for (const w of rows) if (!map.has(fold(w.fake))) map.set(fold(w.fake), w.real);
  return { rx: buildMatcher(rows.map((w) => w.fake)), map };
}

/**
 * Every real value the key binds, as rows — `{ real, fake, pinned, control? }`,
 * the instruction rows with no fake — common English left out: the rows the
 * warning matcher below is built from, for a reader that asks its question of
 * a few words rather than of a page (redact.scrubbedStem, a file's name). A key
 * kept from before its control cells were read answers as a fresh parse.
 */
export function boundRows(key) {
  return warnRows(key).filter((w) => !isCommonReal(w.real));
}

/**
 * A NAME'S WORDS IN A FILE NAME (`nameWordPairs`, `nameWordsForward`,
 * `nameWordsBack`). The owner, 2026-11-05: a PDF renamed "Ashdale Reply" in a
 * case whose key binds "Corwin Ashdale" → "Tobias Wrenfield", and no row for
 * "Ashdale" alone, gave its export the real name, "Ashdale Reply.txt": the
 * forward pass binds whole values, and the surname alone is none. "It should
 * keep the pdf real and fake the text file if there is a real value."
 *
 * So for a file NAME only, every row of two words or more lends its words: the
 * real's words and the fake's are read in step where they are as many, and
 * each word that differs is a pair ("Corwin" → "Tobias", "Ashdale" →
 * "Wrenfield"; "Helix Dynamics, Inc." → "Norvane Systems, Inc." lends
 * "Helix" → "Norvane" and "Dynamics" → "Systems", "Inc." being the same
 * word). Never the page's text: what PDF-Linker never faked on its own stays
 * as it is there (FULL_NAME_ONLY_STATUS).
 *
 * Left out: a word of fewer than three letters, a common English word
 * (isCommonReal) — one on the never-fake list is swapped only capitalised; a word already bound as a row
 * of its own (the forward pass has it); a real word that is a fake anywhere in
 * the key, and a fake word that is a real anywhere, so that neither pass can
 * turn the other's work over. A real word two rows give two fakes is a CLASH:
 * not paired, and listed (`clash`) so a name that keeps it is refused rather
 * than written real. → { fwd, rev: Map fold → { to, cap }, clash: Set of folds }.
 */
const NAME_WORD_RE = /^[\p{L}][\p{L}'’-]*[\p{L}]$/u;
function nameWordsOf(value) {
  return String(value || "").split(/\s+/).map((w) => w.replace(/^[("“‘]+|[)"”’,.;:]+$/g, "").replace(/['’]s$/i, "")).filter(Boolean);
}
export function nameWordPairs(key) {
  const empty = { fwd: new Map(), rev: new Map(), clash: new Set() };
  if (!key) return empty;
  const rows = warnRows(key).filter((w) => w && w.real && w.fake && !w.control);
  const realWhole = new Set(), fakeWords = new Set(), realWords = new Set();
  for (const w of rows) {
    realWhole.add(fold(w.real));
    for (const x of nameWordsOf(w.fake)) fakeWords.add(fold(x));
    for (const x of nameWordsOf(w.real)) realWords.add(fold(x));
  }
  for (const p of pairRows(key)) for (const x of nameWordsOf(p.fake)) fakeWords.add(fold(x));
  const fwd = new Map(), rev = new Map(), clash = new Set(), revClash = new Set();
  for (const w of rows) {
    const r = nameWordsOf(w.real), f = nameWordsOf(w.fake);
    if (r.length < 2 || r.length !== f.length) continue;
    for (let i = 0; i < r.length; i++) {
      const rk = fold(r[i]), fk = fold(f[i]);
      if (rk === fk || rk.length < 3 || fk.length < 3) continue;
      if (!NAME_WORD_RE.test(r[i]) || !NAME_WORD_RE.test(f[i])) continue;
      if (isCommonReal(rk) || realWhole.has(rk)) continue;
      if (fakeWords.has(rk) || realWords.has(fk)) continue;
      if (clash.has(rk)) continue;
      const had = fwd.get(rk);
      if (had && fold(had.to) !== fk) { fwd.delete(rk); clash.add(rk); continue; }
      // A word on the never-fake list is English as well as a name ("Helix"):
      // swapped only where it is capitalised, as PDF-Linker matches a one-word
      // real of that list (capOnlyReal). A FAKE on it is never shown back:
      // "Systems" in a name is as likely the word as the stand-in.
      const cap = isNeverFakeWord(r[i]);
      fwd.set(rk, { to: f[i], cap });
      if (isNeverFakeWord(f[i])) continue;
      const back = rev.get(fk);
      if (back && fold(back.to) !== rk) revClash.add(fk);
      else rev.set(fk, { to: r[i], cap: false });
    }
  }
  for (const k of revClash) rev.delete(k);
  for (const [fk, b] of [...rev]) if (!fwd.has(fold(b.to))) rev.delete(fk);
  return { fwd, rev, clash };
}
// A word swapped in the case it stands in: all capitals, all lower case, or
// as the key spells it.
function recaseWord(matched, to) {
  if (matched.length > 1 && matched === matched.toUpperCase() && matched !== matched.toLowerCase()) return to.toUpperCase();
  if (matched === matched.toLowerCase()) return to.toLowerCase();
  return to;
}
function swapNameWords(map, s) {
  if (!map || !map.size || !s) return s;
  return String(s).replace(/[\p{L}][\p{L}'’-]*[\p{L}]/gu, (m) => {
    const poss = /['’]s$/i.exec(m);
    const core = poss ? m.slice(0, -2) : m;
    const e = map.get(fold(core));
    if (!e || (e.cap && !/^\p{Lu}/u.test(core))) return m;
    return recaseWord(core, e.to) + (poss ? poss[0] : "");
  });
}
/** A file name's real words written as their fakes (nameWordPairs). */
export function nameWordsForward(pairs, s) { return swapNameWords(pairs && pairs.fwd, s); }
/** …and back, for the name as it is shown. */
export function nameWordsBack(pairs, s) { return swapNameWords(pairs && pairs.rev, s); }
/** The clashing real words (nameWordPairs) that stand in `s`. */
export function nameWordClashes(pairs, s) {
  if (!pairs || !pairs.clash || !pairs.clash.size) return [];
  const out = [];
  for (const m of String(s || "").match(/[\p{L}][\p{L}'’-]*[\p{L}]/gu) || []) {
    const core = m.replace(/['’]s$/i, "");
    if (pairs.clash.has(fold(core)) && !out.includes(core)) out.push(core);
  }
  return out;
}

/** Warning matcher over the REAL values — common English left out; a row holding an instruction kept in, `control` and all. */
export function compileReals(key) {
  const warn = boundRows(key);
  const map = new Map();
  for (const w of warn) if (!map.has(fold(w.real))) map.set(fold(w.real), w);
  const rx = buildMatcher(warn.map((w) => w.real));
  return { rx, map, capOnly: capOnlySet(warn), hostsWhole: true };
}

// A real value that is a web HOST ("www.courts.ca") standing as the head or
// tail of a LONGER host ("www.courts.ca.gov", "forms.www.courts.ca") is not
// that host standing: it is another site, and the warning called the court's
// own .gov address a real name left unfaked (the owner, 2026-10-30: "It keeps
// flagging www.courts.ca as a leak inside of www.courts.ca.gov"). PDF-Linker
// fakes a host only whole (`_PN_WHOLE_ADDRESS_CATS`), so the place is not one
// it would fake either.
const HOST_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
export function hostRunsOn(text, start, end, value) {
  if (!HOST_RE.test(String(value || "")) || !/[a-z]/i.test(String(value).split(".").pop())) return false;
  return /^\.[a-z0-9]/i.test(text.slice(end, end + 2)) || /[a-z0-9-]\.$/i.test(text.slice(Math.max(0, start - 2), start));
}

/**
 * The same, over the FAKES: which pseudonyms stand in a text.
 *
 * The reverse matcher (`compile`) answers a different question — what a fake
 * should be DISPLAYED as — and it is built from the reversible bindings only,
 * a fake claimed by two reals having been retired from it. This one is built
 * from every warning row the key holds, because what is asked of it is not
 * "whose name is this" but "did the run fake anything here", and a fake two
 * reals share is standing whoever put it there.
 *
 * Paired with findReals, it gives the rows whose fakes stand; a caller wanting
 * the fakes themselves takes `w.fake` and never `w.real`, which is the half
 * an ambiguous fake cannot answer for.
 */
export function compileFakes(key) {
  const warn = warnRows(key).filter((w) => w.fake);
  const map = new Map();
  for (const w of warn) if (!map.has(fold(w.fake))) map.set(fold(w.fake), w);
  const rx = buildMatcher(warn.map((w) => w.fake));
  return { rx, map };
}

// Look a match up in a compiled map, a possessive of a bare value included.
function lookup(compiled, m) {
  const g = foldGaps(m);
  let k = fold(g);
  let mapped = compiled.map.get(k);
  let suffix = "";
  const mp = g.match(POSS_MATCH_RE);
  if (mapped == null) {
    if (mp) {
      k = fold(g.slice(0, -mp[0].length));
      mapped = compiled.map.get(k);
      if (mapped != null) suffix = mp[0];
    }
  } else if (mp && POSS_TAIL_RE.test(mapped)) {
    // A possessive ROW ("INGRID's" -> "ZACHARY CODERRE's") goes the way a bare
    // name with an 's does: the name is cased from the text, the 's is the
    // text's own and not the key's.
    mapped = mapped.replace(POSS_TAIL_RE, "");
    suffix = mp[0];
  }
  if (mapped == null) return null;
  const spelled = compiled.spell ? compiled.spell.get(k) : undefined;
  return spelled ? { mapped, suffix, spelled } : { mapped, suffix };
}

/**
 * The places a match covers, a piece per line: the matched text cut at its
 * line gaps, which stay in the text between (the gutter numbers with them),
 * and at Markdown's marks, which stay there too — "*Ingrid* Strangeways"
 * reads "*Helen* Rasho", its asterisks where they stood.
 * → [[start, end), …] into the text the match was made in.
 */
function lineRanges(start, matched) {
  const cuts = [];
  for (const g of matched.matchAll(LINE_GAP_RE)) cuts.push([g.index, g.index + g[0].length]);
  if (/[*_{+~]/.test(matched)) for (const g of matched.matchAll(MARK_CUT_RE)) cuts.push([g.index, g.index + g[0].length]);
  cuts.sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [a, b] of cuts) {
    if (a > at) out.push([start + at, start + a]);
    at = Math.max(at, b);
  }
  if (at < matched.length) out.push([start + at, start + matched.length]);
  return out;
}

/** The replacement for a match, in the case the match was written in. */
function swapTo(hit, matched) {
  const core = hit.suffix ? matched.slice(0, -hit.suffix.length) : matched;
  const sample = foldGaps(core);
  const shape = caseShape(sample);
  const value = shape === "title" ? keySpelled(hit.mapped, hit.spelled, sample) : hit.mapped;
  return mirrorCase(sample, value) + casedSuffix(shape, hit.suffix, hit.spelled);
}

// A word in capitals: "ACME", "PNC", a caption's "McALLISTER" (isShoutedWord).
// One letter is an initial, no shout.
function shoutedLetters(w) {
  const words = String(w || "").match(WORD_RE) || [];
  return words.join("").length >= 2 && words.every(isShoutedWord);
}

/**
 * The stored value with the shouts the key itself contradicts titled.
 * PDF-Linker writes a fake word in capitals where its real word is in capitals
 * ("ABC Supply Company" goes out as "TRUENORTH Hartland Company"), so a word
 * shouted in the stored value whose counterpart in the key's own searched
 * spelling is NOT shouted — "ACME Cobalt Company" for "Meadowgate Cobalt
 * Company" — is a capitals slip in the key, not an acronym, and in prose it
 * reads "Acme". Word by word, only where the value and the key's spelling have
 * the same number of words, and never where the text itself shouts that word
 * ("MEADOWGATE Cobalt Company"), nor a word under four letters ("DOB"
 * under an older build's pool word "Oxmoor"). titleWord keeps a listed
 * abbreviation.
 * The same rule as DeAnonymize.bas's MatchCasingInPhrase and the extension's
 * src/pseudo.js.
 */
export function keySpelled(value, keyText, sample) {
  const v = String(value == null ? "" : value);
  if (!keyText) return v;
  const kw = String(keyText).trim().split(/\s+/);
  const vw = v.trim().split(/\s+/);
  if (vw.length < 2 || vw.length !== kw.length) return v;
  const sw = String(sample || "").trim().split(/\s+/);
  const aligned = sw.length === vw.length;
  let i = -1;
  return v.replace(/\S+/g, (w) => {
    i++;
    // Under four letters it is a label or a code ("DOB", "SSN", "PMK"), whose
    // fake an older PDF-Linker drew from the pool in title case: kept.
    if (!shoutedLetters(w) || shoutedLetters(kw[i]) || (aligned && shoutedLetters(sw[i]))) return w;
    if ((w.match(WORD_RE) || []).join("").length < 4) return w;
    let first = i === 0;
    return w.replace(WORD_RE, (x) => {
      const out = titleWord(x, first);
      first = false;
      return out;
    });
  });
}

/**
 * A match that crosses lines is one swap PER LINE, and the replacement's
 * words are dealt out to the pieces by the words each piece carried — word
 * for word where the counts agree, else the whole replacement on the first
 * piece and nothing on the rest. Every piece carries `whole`, the match and
 * its replacement entire, for a tooltip or a keep that is about the name and
 * not its half.
 */
function dealOut(swaps, to, matched) {
  if (swaps.length === 1) { swaps[0].to = to; return; }
  const counts = swaps.map((r) => r.from.trim().split(/\s+/).filter(Boolean).length);
  const words = to.split(" ").filter(Boolean);
  const whole = { from: matched, to };
  if (counts.reduce((a, b) => a + b, 0) === words.length) {
    let i = 0;
    swaps.forEach((r, k) => { r.to = words.slice(i, i + counts[k]).join(" "); i += counts[k]; });
  } else swaps.forEach((r, k) => { r.to = k === 0 ? to : ""; });
  swaps.forEach((r, k) => { r.whole = whole; r.piece = k; r.pieces = swaps.length; });
}

// ---- a name wrapped inside a column ------------------------------------------
//
// A caption sets the parties in a column of their own and the case number
// beside them, and the export writes each line of the page as one line of
// text: the left-hand column's words, a ")" or a "│" or a wide blank, then the
// right-hand column's. A name wrapped INSIDE the left-hand column — "…; and
// QUARRY" on one line, "OPALRIDGE DOVEWOOD CASCADIA, an" under it — has the
// rest of its first line between its halves ("     )  Case No.: 25STCV59720",
// the line break, the next gutter number). A gap is not that, so the matcher
// saw two halves no row binds: the fake stood on screen as itself, and a real
// name wrapped the same way was no leak the marks could see or the save could
// fake. A page set in two columns does the same to a name at the end of a line
// of either one.
//
// So a reading that asks for it (`columns`, or a `layout`) also takes each
// line in CELLS: its text cut where a column is drawn — a caption's ")"
// standing in a blank, a box's bar, three spaces or more, or two where a line
// beside it has a column starting at the same place — and a cell that stands
// beside another is read on into the cell under it: the next line's cell in
// the same column (blank lines passed over) that starts no further in than it
// does. A column the export DRAWS — a ")" or a bar — is followed by its mark,
// not by where it stands on the line: a name swapped earlier on one line moves
// everything after it, the mark included. A name found across that seam is one
// name, a piece per cell, and the text between the pieces (the other column,
// the break, the number) stays where it stands, its own names read in it.
//
// The cells are read off the LAYOUT: the text as it stands in the file. A
// reading over text with the fakes, the keeps and the cited names blanked out
// of it would see a wide blank wherever one had been taken out and cut a
// column there; the blanks are the matcher's business, not the page's shape.

const CELL_MARK = "";
const CELL_GUTTER_RE = /^ ?\d{1,2}(?=[ ]{2,}\S|[ ]*$)/;
const CAPTION_PAREN_RE = /(^|[ \t]{2,})\)(?=[ \t]|$)/g;
const CELL_BAR_RE = /[│┃║|]/g;
const CELL_TEXT_RE = /[^ \t]+(?: [^ \t]+)*/g;
const MAY_CUT_RE = /\S(?:[ \t]{2,}|\t)\S|[│┃║|]|^[ \t]*\)/;
// How much further in than the cell above its continuation may start: an
// OCR'd page sets a column a character or two off from line to line.
const CELL_SLACK = 2;
// The most lines one name is read down a column, and the blank lines passed
// over between two of them.
const CELL_CHAIN = 4;
const CELL_BLANKS = 2;

/**
 * A line's cells: [{ from, to, col, rel, edge, sep }], `from` and `to` offsets
 * into the line. `col` is which drawn column the cell stands in (the marks
 * before it on the line), `rel` where it starts within that column (past its
 * mark; from the line's start in the first), and `edge` where the text before
 * it in the same column ends, in the same terms (-1: none). `sep` is the blank
 * before it: "margin", "weak" (two spaces, a column only if a line beside it
 * says so) or "strong". The array's `marked`: whether the line draws a column
 * at all — a ")" or a bar, even with nothing beside it in the other column.
 */
function rawCells(line) {
  let s = line.endsWith("\r") ? line.slice(0, -1) : line;
  const g = s.match(CELL_GUTTER_RE);
  if (g) s = " ".repeat(g[0].length) + s.slice(g[0].length);
  // Most lines are one run of prose: no wide blank, tab or bar past the
  // margin, so one cell at the margin, or none.
  if (!MAY_CUT_RE.test(s)) {
    const from = s.search(/\S/);
    return from < 0 ? [] : [{ from, to: s.trimEnd().length, col: 0, rel: from, edge: -1, sep: "margin" }];
  }
  s = s.replace(CAPTION_PAREN_RE, (all, pre) => pre + CELL_MARK).replace(CELL_BAR_RE, CELL_MARK);
  const cells = [];
  let prev = -1; // where the text before the cell ends
  let col = 0;   // the marks passed
  let base = 0;  // where the column they open begins: just past its mark
  for (const m of s.matchAll(CELL_TEXT_RE)) {
    const from = m.index;
    const head = prev < 0 ? 0 : prev;
    const blank = s.slice(head, from);
    let marks = 0, last = -1;
    for (let k = blank.indexOf(CELL_MARK); k >= 0; k = blank.indexOf(CELL_MARK, k + 1)) { marks++; last = k; }
    if (marks) { col += marks; base = head + last + 1; }
    let sep;
    if (prev < 0 && !marks) sep = "margin";
    else if (marks || blank.length >= 3 || blank.indexOf("\t") >= 0) sep = "strong";
    else sep = "weak";
    cells.push({ from, to: from + m[0].length, col, rel: from - base, edge: marks || prev < 0 ? -1 : prev - base, sep });
    prev = from + m[0].length;
  }
  cells.marked = s.indexOf(CELL_MARK) >= 0;
  return cells;
}

/**
 * Every line's cells, a weak cut kept only where a line next to it has a
 * column starting there too — two spaces after a full stop are not a column.
 */
function pageCells(lines) {
  const raw = lines.map(rawCells);
  const opens = (i, c) => i >= 0 && i < raw.length &&
    raw[i].some((d) => d.sep !== "margin" && d.col === c.col && Math.abs(d.rel - c.rel) <= 1);
  return raw.map((cells, i) => {
    const out = [];
    for (const c of cells) {
      const last = out[out.length - 1];
      if (c.sep === "weak" && last && !opens(i - 1, c) && !opens(i + 1, c)) {
        out[out.length - 1] = Object.assign({}, last, { to: c.to });
      } else out.push(c);
    }
    out.marked = !!cells.marked;
    return out;
  });
}

// The most words any value of a compiled key runs to: a name that crosses out
// of a cell begins no further back in it than that, less one.
const MOST_WORDS = new WeakMap();
function mostWords(compiled) {
  let n = MOST_WORDS.get(compiled);
  if (n == null) {
    n = 1;
    for (const k of compiled.map.keys()) n = Math.max(n, k.split(" ").length);
    MOST_WORDS.set(compiled, n);
  }
  return n;
}
/** Where in `s` its last `n` words begin. */
function lastWordsAt(s, n) {
  let at = s.length;
  for (let k = 0; k < n; k++) {
    let sp = s.lastIndexOf(" ", at - 1);
    if (sp < 0) return 0;
    while (sp > 0 && s[sp - 1] === " ") sp--; // two spaces are one gap
    at = sp;
  }
  while (s[at] === " ") at++;
  return at;
}
// A character the matcher reads as nothing: a blank, or a stretch blanked out
// of the reading (a fake, a keep, a cited name).
function blankAt(text, k) {
  const c = text.charCodeAt(k);
  return c === 32 || c === 9 || c === 0;
}

/**
 * The names the key makes across a column's line breaks, cells off `layout`
 * and words off `text`: [{ ranges, whole, hit, start }], one range per cell
 * the name stands in.
 */
function columnHits(compiled, text, layout) {
  const hits = [];
  if (layout.indexOf("\n") < 0) return hits;
  const reach = mostWords(compiled) - 1;
  if (reach < 1) return hits;
  const lines = layout.split("\n");
  const starts = [];
  for (let i = 0, at = 0; i < lines.length; i++) { starts.push(at); at += lines[i].length + 1; }
  const cells = pageCells(lines);
  const rx = compiled.rx;
  // The cell under `c` (on line `i`): the next line with text, passing over
  // blank ones, and in it the first cell of c's column that starts there.
  const below = (i, c) => {
    for (let j = i + 1, blanks = 0; j < lines.length; j++) {
      if (!cells[j].length) { if (++blanks > CELL_BLANKS) return null; continue; }
      const next = cells[j].find((d) => d.col === c.col && d.rel > c.edge && d.rel <= c.rel + CELL_SLACK);
      return next ? { i: j, c: next } : null;
    }
    return null;
  };
  for (let i = 0; i < lines.length; i++) {
    const row = cells[i];
    // A line that is one cell at the margin is a plain line: its wrap is the
    // gap's, and the plain pass has it. Not where the line draws a column
    // after it — "…; and QUARRY   )" with the case number's side empty on that
    // line: the ")" stands between the name and the line under it.
    if (row.length === 1 && row[0].sep === "margin" && !row.marked) continue;
    for (const cell of row) {
      const chain = [{ i, c: cell }];
      for (let at = chain[0]; chain.length < CELL_CHAIN && (at = below(at.i, at.c));) {
        // A name crosses a seam only between words: where the reading has
        // blanked the end of one cell or the start of the next (a fake, a
        // keep), nothing that crosses there is a name.
        const prev = chain[chain.length - 1];
        if (blankAt(text, starts[prev.i] + prev.c.to - 1) || blankAt(text, starts[at.i] + at.c.from)) break;
        chain.push(at);
      }
      if (chain.length < 2) continue;
      // The column as one text, its cells a line apart, so the gap between
      // the words of a value crosses from one cell into the next. The first
      // cell from as far back as a crossing name can begin, and no further.
      let v = "";
      const parts = chain.map(({ i: li, c }, q) => {
        if (q) v += "\n";
        const p = { abs: starts[li] + c.from, len: c.to - c.from, v: v.length };
        if (!q) {
          const cut = lastWordsAt(text.substr(p.abs, p.len), reach);
          p.abs += cut;
          p.len -= cut;
        }
        v += text.substr(p.abs, p.len);
        return p;
      });
      const end0 = parts[0].v + parts[0].len;
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(v))) {
        if (m.index >= end0) break;
        const end = m.index + m[0].length;
        const hit = end > parts[1].v ? lookup(compiled, m[0]) : null;
        if (hit && !capOnlyMiss(compiled, m[0], hit)) {
          const ranges = parts
            .filter((p) => p.v < end && p.v + p.len > m.index)
            .map((p) => [p.abs + Math.max(m.index, p.v) - p.v, p.abs + Math.min(end, p.v + p.len) - p.v]);
          hits.push({ ranges, whole: m[0], hit, start: ranges[0][0] });
        }
        if (m.index === rx.lastIndex) rx.lastIndex++;
      }
    }
  }
  rx.lastIndex = 0;
  return hits;
}

const overlaps = (a, b) => a.ranges.some(([s, e]) => b.ranges.some(([t, f]) => s < f && t < e));

/**
 * A text's column names, read once per text and kept for the next handful
 * (see findRealSpansFrom): the names in place order, two that share a word
 * keeping the earlier, and their pieces in order for the plain pass to step
 * around.
 */
const COLUMN_MEMO = new WeakMap(); // compiled → { text, layout, cols, pieces }
function columnNames(compiled, text, layout) {
  const memo = COLUMN_MEMO.get(compiled);
  if (memo && memo.text === text && memo.layout === layout) return memo;
  const cols = [];
  for (const c of columnHits(compiled, text, layout).sort((a, b) => a.start - b.start)) {
    if (!cols.some((t) => overlaps(t, c))) cols.push(c);
  }
  const pieces = [];
  for (const c of cols) for (const r of c.ranges) pieces.push(r);
  pieces.sort((a, b) => a[0] - b[0]);
  const out = { text, layout, cols, pieces };
  COLUMN_MEMO.set(compiled, out);
  return out;
}
const NO_COLUMNS = { cols: [], pieces: [] };
/** Whether any of `ranges` shares a character with one of the (sorted, apart) `pieces`. */
function touchesPieces(pieces, ranges) {
  for (const [a, b] of ranges) {
    let lo = 0, hi = pieces.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (pieces[mid][1] <= a) lo = mid + 1; else hi = mid; }
    if (lo < pieces.length && pieces[lo][0] < b) return true;
  }
  return false;
}

/**
 * The names the key makes in `text`, from `from`, in place order, at most
 * `max` of them, and where to carry on from (`next`, -1 once read out):
 * [{ ranges, whole, hit, start }], a range per line or cell the name stands in.
 *
 * ONE READING FOR EVERY DIRECTION, so the screen, the marks and the save agree
 * on what is a name. The plain pass reads the text as it always has; with
 * `columns` (or a `layout`, the text as it stands in the file where `text` has
 * things blanked out of it) the names wrapped down a column are read as well,
 * and a column name takes its words from whatever the plain pass made of them
 * — the longer reading, its surname token being no name of its own there. A
 * column name is handed over where the reading reaches its first piece, and
 * one whose first piece the handful has passed goes out with it rather than be
 * lost between two handfuls. `columnsOnly`: those names alone.
 */
function hitsFrom(compiled, text, from, max, opts) {
  const out = [];
  const rx = compiled.rx;
  const layout = opts && opts.layout != null ? String(opts.layout) : opts && (opts.columns || opts.columnsOnly) ? text : null;
  const { cols, pieces } = layout != null && layout.length === text.length ? columnNames(compiled, text, layout) : NO_COLUMNS;
  let ci = 0;
  while (ci < cols.length && cols[ci].start < from) ci++;
  // `columnsOnly`: the names wrapped down a column and nothing else — for a
  // reading that has the plain names already, off a text of its own (the
  // PDF's text in the order it was drawn; see redact.pageLayoutFromSpans).
  if (opts && opts.columnsOnly) return { hits: cols.slice(ci), next: -1 };
  rx.lastIndex = from > 0 ? from : 0;
  let m;
  while ((m = rx.exec(text))) {
    while (ci < cols.length && cols[ci].start <= m.index) out.push(cols[ci++]);
    const hit = lookup(compiled, m[0]);
    if (hit && !capOnlyMiss(compiled, m[0], hit)
        && !(compiled.hostsWhole && hostRunsOn(text, m.index, m.index + m[0].length, m[0]))) {
      const ranges = lineRanges(m.index, m[0]);
      if (!pieces.length || !touchesPieces(pieces, ranges)) out.push({ ranges, whole: m[0], hit, start: m.index });
    }
    if (m.index === rx.lastIndex) rx.lastIndex++;
    if (out.length >= max) {
      const next = rx.lastIndex;
      while (ci < cols.length && cols[ci].start < next) out.push(cols[ci++]);
      return { hits: out, next };
    }
  }
  while (ci < cols.length) out.push(cols[ci++]);
  return { hits: out, next: -1 };
}

/**
 * Text → runs, the swap made but kept apart from the text around it:
 *   { t: "text", s }                          untouched text
 *   { t: "swap", from, to }                   `from` as it stood in the text,
 *                                             `to` written in its case
 * A single pass — replaced text is never re-scanned. The reader renders a
 * `swap` as a marked span and writes `from` back to disk, which is how the
 * real names live on top of the file and never in it. A name wrapped down a
 * column (`opts`, as hitsFrom takes them) is a swap per piece, with another
 * column's text, and its names, between them.
 */
function runsWith(compiled, text, opts) {
  const out = [];
  if (!text) return out;
  if (!compiled || !compiled.rx) return [{ t: "text", s: text }];
  const places = [];
  const hits = hitsFrom(compiled, text, 0, Infinity, opts).hits;
  for (const h of hits) {
    const swaps = h.ranges.map(([a, b]) => ({ t: "swap", from: text.slice(a, b) }));
    dealOut(swaps, swapTo(h.hit, h.whole), h.whole);
    swaps.forEach((r, k) => places.push({ at: h.ranges[k], run: r }));
  }
  places.sort((a, b) => a.at[0] - b.at[0]);
  let at = 0;
  for (const { at: [a, b], run } of places) {
    if (a > at) out.push({ t: "text", s: text.slice(at, a) });
    out.push(run);
    at = b;
  }
  if (at < text.length) out.push({ t: "text", s: text.slice(at) });
  return out;
}

/**
 * fake → real, as runs. The reader's display: a name wrapped down a column
 * included, and every fake wherever it stands (compile).
 */
export function translateRuns(compiled, text) {
  return runsWith(compiled, text, { columns: true });
}

/**
 * real → fake, as runs. What a save writes. `opts.layout`: the text as it
 * stands in the file, where `text` has the keeps and fakes blanked out of it,
 * so a real name wrapped down a column is written as its fake as well.
 */
export function forwardRuns(compiledForward, text, opts) {
  return runsWith(compiledForward, text, opts);
}

/** Display translation as one string. Returns { text, count }. */
export function translate(compiled, text) {
  const runs = runsWith(compiled, text, { columns: true });
  let count = 0;
  let out = "";
  for (const r of runs) {
    if (r.t === "swap") {
      if (!r.piece) count++; // a name wrapped over lines is one name, however many pieces
      out += r.to;
    } else out += r.s;
  }
  return { text: out, count };
}

/**
 * Which real values stand in `text` — distinct, in first-seen order, each
 * with the fake to write instead. Longest-first matching means a full name
 * standing whole reports once, not once more per surname token. `opts` as
 * hitsFrom takes them.
 */
export function findReals(compiledReals, text, opts) {
  if (!compiledReals || !compiledReals.rx || !text) return [];
  const seen = new Set();
  const out = [];
  for (const h of hitsFrom(compiledReals, text, 0, Infinity, opts).hits) {
    const w = h.hit.mapped;
    if (w && !seen.has(fold(w.real))) {
      seen.add(fold(w.real));
      out.push(w);
    }
  }
  return out;
}

/**
 * Every real value standing in `text`, with where:
 * [{ start, end, matched, real, fake, ranges }], lines crossed included.
 * `ranges` are its pieces, a range per line or cell; `start` and `end` take in
 * whatever stands between them, which for a name wrapped down a column is the
 * other column's text. `opts` as hitsFrom takes them.
 */
export function findRealSpans(compiledReals, text, opts) {
  return findRealSpansFrom(compiledReals, text, 0, Infinity, opts).spans;
}

/**
 * Only the names wrapped down a column, cells off `layout`: [{ start, end,
 * real, ranges }] as findRealSpans gives them, the plain pass not made. For a
 * reading that has already blanked whatever stands plain (the keeps) and wants
 * the rest of its values where they are wrapped down a column.
 */
export function findColumnSpans(compiled, text, layout) {
  if (!compiled || !compiled.rx || !text || layout == null || String(layout).length !== text.length) return [];
  return columnNames(compiled, text, String(layout)).cols.map((h) => {
    const r = h.ranges;
    return { start: r[0][0], end: r[r.length - 1][1], matched: h.whole, real: h.hit.mapped.real, fake: h.hit.mapped.fake, ranges: r };
  });
}

/**
 * The same, a handful at a time: from `from`, at most `max` of them, and where
 * to carry on from — `next`, or -1 once the text is read out.
 *
 * A reader cannot hold the thread for the length of a document. A PDF export
 * is pages and can be read a page at a time; a WORD export has no page headers
 * at all, so the whole of it is one page, and "a page at a time" is the whole
 * document in one go. Reading it in handfuls is what lets the reader put the
 * thread down wherever it has got to.
 */
export function findRealSpansFrom(compiledReals, text, from, max, opts) {
  const spans = [];
  if (!compiledReals || !compiledReals.rx || !text) return { spans, next: -1 };
  const { hits, next } = hitsFrom(compiledReals, text, from, max > 0 ? max : 1, opts);
  for (const h of hits) {
    const w = h.hit.mapped;
    const r = h.ranges;
    spans.push({ start: r[0][0], end: r[r.length - 1][1], matched: h.whole, real: w.real, fake: w.fake, ranges: r });
  }
  return { spans, next };
}

// ---- the as-you-type prompt (the Claude extension's compileTypeahead) ----------

/**
 * Typeahead entries for the as-you-type prompt: the warning's own rows
 * (common English out), longest real first so "Helen Rasho" is offered
 * whole before its surname token, each carrying a regex that matches only
 * at the very END of the text — the word the caret just finished.
 *
 * `partial` marks a real that OPENS a longer real in the same key —
 * "Helen" when the key also binds "Helen Rasho". The space bar cannot tell
 * "Helen" the whole name from "Helen" the first half of one, so it never
 * swaps a partial: the arrow still does, and the space simply types on
 * toward the longer phrase, which is offered whole the moment it is
 * finished.
 */
export function compileTypeahead(key, alsoLonger) {
  const rows = warnRows(key).filter((w) => !isCommonReal(w.real));
  // A row holding an instruction has no pseudonym to offer…
  const warn = rows.filter((w) => w.fake);
  // `alsoLonger`: values not offered themselves (a kept "Helen Rasho") that a
  // shorter real may still be the opening of — "Helen" stays partial. …and
  // its real is one of those: the space bar swapping "Helen" the moment it is
  // typed would leave "Rashoe" to be typed after it in the clear.
  const folded = rows.map((w) => fold(w.real)).concat((alsoLonger || []).map((v) => fold(v)));
  const openings = openingsOf(folded);
  return warn
    .slice()
    .sort((a, b) => b.real.length - a.real.length)
    .map((w) => ({
      real: w.real,
      fake: w.fake,
      partial: openings.has(fold(w.real)),
      // Not offered where it was typed with a small first letter (capOnlyReal).
      cap: capOnlyReal(w),
      // One run of blank is one `\s+`, for the reason altFor gives: a chain of
      // them over a single run is every way of cutting that run up.
      rx: new RegExp("(?<![A-Za-z0-9_])" + escapeRe(String(w.real).trim()).replace(/\s+/g, "\\s+") + (POSS_TAIL_RE.test(w.real) ? "" : "(?:['’][sS])?") + "$", "i"),
    }));
}
// Every folded value that OPENS a longer one at a word edge: "helen" opens
// "helen rasho"; "helena" does not. Asked once per real, it used to be a scan
// of the whole list per real — a key of two thousand names beside a case's
// worth of keeps is four million comparisons, and the reader compiles the key
// again on every decision. The answer is the same read from the other end: a
// value's own word edges are the openings it gives, so they are written down
// once, in one pass over the values.
function openingsOf(all) {
  const out = new Set();
  for (const other of all || []) {
    for (let i = 1; i < other.length; i++) {
      if (!/[a-z0-9_]/i.test(other.charAt(i))) out.add(other.slice(0, i));
    }
  }
  return out;
}

/**
 * The real value `textBefore` ENDS with — the name just typed out, caret
 * hard against its last character — or null. `matched` is the text as the
 * user typed it, which is what the swap must remove and what the fake's
 * casing mirrors. Each test runs against only the tail, so a long page
 * costs the same as a short one per keystroke.
 */
export function endingReal(ahead, textBefore) {
  const t = String(textBefore || "");
  if (!t) return null;
  for (const e of ahead || []) {
    const tail = t.slice(-(e.real.length * 2 + 8));
    const m = e.rx.exec(tail);
    if (m && !(e.cap && /^\p{Ll}/u.test(m[0]))) {
      // "Zachary's" typed against a bare "Zachary" row offers "John's".
      let fake = e.fake;
      const mp = m[0].match(POSS_MATCH_RE);
      if (mp && !POSS_TAIL_RE.test(e.real)) fake = e.fake + mp[0];
      return { real: e.real, fake, matched: m[0], partial: !!e.partial };
    }
  }
  return null;
}

/** Whether the space bar swaps `hit` on its own: a whole name yes, the opening of a longer one no. */
export function swapsOnSpace(hit) {
  return !!hit && !hit.partial;
}
