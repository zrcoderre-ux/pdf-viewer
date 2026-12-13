// judicial-notice.js — a request for judicial notice read into a grid, each
// item ruled Granted or Denied, and the rulings written out as the list a
// tentative ruling carries (text-reader.js, "JUDICIAL NOTICE").
//
// The owner (2026-12-13), of "Request for judicial notice grid. Like the
// objection grid, list each RJN item with Granted/Denied and export it in
// your list form": "do the rest". It is objections.js's twin and shares that
// file's reading of an export's lines (`bodyLines`); the house form is the
// objection list's, turned to a request: the party's own number or exhibit,
// what the item is, the ruling, and the Evidence Code subdivision a grant
// rests on. "Request 2 (Ex. B, Grant Deed). Granted. (Evid. Code, § 452,
// subd. (c).)"
//
// No model reads anything here: the items are found by their shape in the
// export PDF-Linker wrote. A request lists what it asks the court to notice
// one of three ways, and each is read:
//
//   - numbered: "1. The Complaint filed in … attached as Exhibit A." (also
//     "(1)", "Request No. 1", "Item 1");
//   - by exhibit: "Exhibit A: Grant Deed recorded …";
//   - lettered: "A. …", "(a) …".
//
// A request that lists nothing (one sentence asking notice of one document)
// is one row, the request itself. A request drawn as a table is not read
// (stated in Design Notes/Judicial notice.md).
//
// Everything here works on the export's own text, so on the pseudonyms: the
// reader shows them as the real names, and what it copies out is the
// pseudonyms again. The rulings are kept in `Judicial Notice Rulings.json`
// in the case folder, which holds numbers, rulings and that same
// pseudonymized text and never a real name the key binds.

import { bodyLines } from "./objections.js";

export const RULINGS_FILE = "Judicial Notice Rulings.json";
export const FORMAT = 1;
export const RULINGS = ["granted", "denied", "part"];
export const RULING_WORDS = { granted: "Granted", denied: "Denied", part: "Granted in part and denied in part" };
export const SECTION_LABEL = "REQUEST FOR JUDICIAL NOTICE";
// The ruling house style: noticed material "may be referred to for its
// existence and legal effect …, never for the truth of the facts recited
// inside it". Printed after the list where the option is ticked and a
// request is granted.
export const LIMIT_SENTENCE = "The Court takes judicial notice of the existence and legal effect of these documents, not of the truth of the facts recited in them.";

// What a grant may rest on. Each subdivision's subject was read on the day
// this was written (2026-12-13): Evidence Code section 452 (notice that may
// be taken), subdivisions (a) through (h); section 451 (notice that shall be
// taken), subdivisions (a) through (f); section 453 (notice of a section 452
// matter shall be taken on a party's request, with notice to the adverse
// party and enough information furnished). The labels are for the grid's
// buttons; the list prints the cite alone.
const BASIS_LIST = [
  ["452", "a", "Law of any state; resolutions and private acts"],
  ["452", "b", "Regulations and legislative enactments"],
  ["452", "c", "Official acts"],
  ["452", "d", "Court records"],
  ["452", "e", "Rules of court"],
  ["452", "f", "Foreign law"],
  ["452", "g", "Common knowledge"],
  ["452", "h", "Not reasonably subject to dispute"],
  ["453", "", "Notice on request"],
  ["451", "a", "California and federal law"],
  ["451", "b", "Published regulations"],
  ["451", "c", "State Bar and Judicial Council rules"],
  ["451", "d", "Federal rules of procedure"],
  ["451", "e", "Meaning of English words"],
  ["451", "f", "Universally known facts"],
];
export const BASES = BASIS_LIST.map(([sec, sub, label]) => ({ id: sec + sub, sec, sub, label, chip: `§ ${sec}${sub ? `(${sub})` : ""} ${label}` }));
const BASIS_BY_ID = new Map(BASES.map((b) => [b.id, b]));
export const basisOf = (id) => BASIS_BY_ID.get(id) || null;

// Why a request is denied. Neither carries a cite of the list's: the
// authority for a denial is the attorney's to supply in the row's line.
export const REASONS = [
  { id: "irrelevant", label: "Irrelevant", text: "Not relevant to the disposition of the motion." },
  { id: "improper", label: "Not a proper subject", text: "Not a proper subject of judicial notice." },
];
const REASON_BY_ID = new Map(REASONS.map((r) => [r.id, r]));
export const reasonOf = (id) => REASON_BY_ID.get(id) || null;

const tidy = (s) => String(s || "").replace(/~~/g, "").replace(/\s+/g, " ").trim();

// ---- the basis a party stated -----------------------------------------------------

const SEC_RE = /\b(45[123])\b/g;
const SUBS_RE = /^(?:\s*,)?\s*(?:subd(?:ivision)?s?\.?\s*)?((?:\(\s*[a-h]\s*\)(?:\s*(?:,\s*and|,\s*or|,|and|or|&)\s*)?)+)/i;
/**
 * The Evidence Code judicial notice provisions a text cites, in its order:
 * → ["452d", "452h", "453"]. "section 452, subdivisions (c) and (d)",
 * "§ 452(d)", "sections 452 and 453" are read; a 452 with no subdivision
 * names none (the ruling says which one it rests on).
 */
export function statedBases(text) {
  const s = String(text || "");
  const out = [];
  if (!/Evid|judicial\s+notice|§|section/i.test(s)) return out;
  SEC_RE.lastIndex = 0;
  let m;
  while ((m = SEC_RE.exec(s))) {
    const before = s.slice(Math.max(0, m.index - 40), m.index);
    if (!/(?:§+|sections?|secs?\.?|Code,?|and|,|or|&)\s*$/i.test(before)) continue;
    const subs = s.slice(m.index + 3).match(SUBS_RE);
    if (subs) {
      for (const l of subs[1].matchAll(/\(\s*([a-h])\s*\)/gi)) {
        const id = m[1] + l[1].toLowerCase();
        if (BASIS_BY_ID.has(id) && !out.includes(id)) out.push(id);
      }
    } else if (m[1] === "453" && !out.includes("453")) out.push("453");
  }
  return out;
}

// ---- what an item is --------------------------------------------------------------

const EX_REF_RE = /\b(?:Exhibits?|Exhs?\.|Exs?\.)\s*["“]?([A-Z]{1,3}|\d{1,4})\b/;
const LEAD_RE = /^(?:(?:Exhibits?|Exhs?\.|Exs?\.)\s*["“]?(?:[A-Z]{1,3}|\d{1,4})["”]?\s*(?:is|are|[:.,\-–—])?\s*)?(?:(?:an?|the)\s+)?(?:(?:true\s+and\s+correct|certified|conformed|file[- ]stamped|endorsed)[\s,]+(?:and\s+)?)*(?:cop(?:y|ies)\s+of\s+)?(?:(?:an?|the)\s+)?/i;
const CUT_RE = /\s*(?:[,;:(]|\.\s|\s[-–—]\s|\s(?:filed|recorded|dated|entered|issued|signed|executed|served|adopted|published|in\s+the\s+(?:matter|case|action|above)|in\s+this\s+(?:matter|case|action)|attached|which|that|a\s+true|is\s+attached|are\s+attached|on\s+(?:or\s+about\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December))\b)/i;
/**
 * What an item is, short enough for a ruling's list: "Ex. B, Grant Deed".
 * The exhibit it is attached as (left out where the item is keyed by its
 * exhibit already), then the document's name up to the first detail. A
 * guess; "" where the item names neither.
 */
export function noticeLabel(material, { exhibitKeyed = false } = {}) {
  const s = tidy(material);
  const parts = [];
  const ex = s.match(EX_REF_RE);
  if (ex && !exhibitKeyed) parts.push(`Ex. ${ex[1]}`);
  let rest = s.replace(LEAD_RE, "");
  const cut = rest.search(CUT_RE);
  if (cut >= 0) rest = rest.slice(0, cut);
  rest = rest.replace(/[.\s"“”]+$/, "").trim();
  const words = rest.split(/\s+/).filter(Boolean);
  if (words.length && words.length <= 9 && rest.length <= 70 && /[A-Za-z]{3}/.test(rest) && !/^(?:Exhibits?|Exhs?\.|Exs?\.)\s|^(?:facts?|following|documents?|records?)$/i.test(rest)) parts.push(rest[0].toUpperCase() + rest.slice(1));
  return parts.join(", ");
}

// ---- reading the items -------------------------------------------------------------

const NOTICE_RE = /judicial\s+notice/i;
const NUM_START_RE = /^\s*(?:(?:Request|Item|Document|Matter)\s*(?:No\.?|Number|#)?\s*)?\(?(\d{1,3})\s*[.):]\s*(.*)$/i;
const WORD_NUM_START_RE = /^\s*(?:Request|Item)\s*(?:No\.?|Number|#)?\s*(\d{1,3})\s*[.):\-–—]?\s*(.*)$/i;
const EX_START_RE = /^\s*(?:Exhibit|Exh?\.)\s*["“]?([A-Z]{1,2}|\d{1,3})["”]?\s*(?:[:.)\-–—]|is\b)\s*(.*)$/i;
const LET_START_RE = /^\s*(?:\(([A-Za-z])\)|([A-Z])[.)])\s+(\S.*)$/;
const END_RE = /^\s*Dated?\s*:|Respectfully\s+submitted|^\s*\[?\s*PROPOSED\s*\]?\s+ORDER\b|^\s*IT\s+IS\s+SO\s+ORDERED|^\s*(?:MEMORANDUM\s+OF\s+POINTS|POINTS\s+AND\s+AUTHORITIES|DECLARATION\s+OF|PROOF\s+OF\s+SERVICE)\b/;
const HEAD_END_RE = /^\s*(?:ARGUMENT|DISCUSSION|LEGAL\s+(?:STANDARD|AUTHORITY|ARGUMENT)|INTRODUCTION|CONCLUSION|AUTHORITY)\s*$|^\s*(?:I{2,3}|IV|V|VI{0,3}|IX|X)\.\s+[A-Z]/;
// Where an item's own text turns to why it may be noticed.
const BASIS_TURN_RE = /^\s*(?:Judicial\s+notice\s+(?:of|is)|This\s+(?:document|exhibit|record|request)\s+is|These\s+(?:documents|exhibits|records)\s+are|(?:The\s+)?(?:Court|court)\s+may\s+take|Pursuant\s+to\s+(?:Evid|Cal(?:ifornia|\.)\s+Evid)|Under\s+(?:Evid|Cal(?:ifornia|\.)\s+Evid)|Basis\s*:|Grounds?\s*:|Authority\s*:)/;
const MID_BASIS_RE = /(?<=[.”"]\s)(?=(?:Judicial\s+notice\s+(?:of|is)|This\s+(?:document|exhibit|record)\s+is|(?:The\s+)?(?:Court|court)\s+may\s+take|Pursuant\s+to\s+(?:Evid|Cal)|Under\s+(?:Evid|Cal))\b)/;
const letterAt = (n) => String.fromCharCode(64 + n);

function readMode(lines, mode) {
  const out = [];
  let cur = null, field = "material", last = 0, seen = false, prev = "";
  const exSeen = new Set();
  const open = (label, n, page, text) => {
    cur = { key: label, n, page, material: "", basis: "" };
    out.push(cur);
    field = "material";
    take(text);
  };
  const take = (text) => {
    const t = String(text || "").trim();
    if (!t || !cur) return;
    if (field === "material") {
      if (BASIS_TURN_RE.test(t) && cur.material) { field = "basis"; cur.basis = t; return; }
      const parts = t.split(MID_BASIS_RE);
      if (parts.length > 1) {
        cur.material += (cur.material ? " " : "") + parts[0].trim();
        field = "basis";
        cur.basis = parts.slice(1).join("").trim();
        return;
      }
    }
    cur[field] += (cur[field] ? " " : "") + t;
  };
  for (const { page, text } of lines) {
    if (!seen) {
      // Nothing before the request's own words is an item: the caption's
      // counsel block and the notice's "TO ALL PARTIES" are numbered lines too.
      if (NOTICE_RE.test(prev + " " + text)) seen = true;
      prev = text;
      if (!seen) continue;
    }
    if (!text.trim() || /[│┃]/.test(text)) continue;
    if (out.length && (END_RE.test(text) || (mode !== "letter" && HEAD_END_RE.test(text)))) break;
    let m;
    if (mode === "number") {
      m = text.match(WORD_NUM_START_RE) || text.match(NUM_START_RE);
      if (m && parseInt(m[1], 10) === last + 1) { last += 1; open(String(last), last, page, m[2]); continue; }
    } else if (mode === "exhibit") {
      m = text.match(EX_START_RE);
      if (m && !exSeen.has(m[1].toUpperCase())) { exSeen.add(m[1].toUpperCase()); last += 1; open(m[1].toUpperCase(), last, page, m[2]); continue; }
    } else if (mode === "letter") {
      m = text.match(LET_START_RE);
      if (m && (m[1] || m[2]).toUpperCase() === letterAt(last + 1)) { last += 1; open(letterAt(last), last, page, m[3]); continue; }
    }
    take(text);
  }
  return out;
}

/** The request's own sentence where it lists nothing: what follows "judicial notice of". */
function wholeRequest(lines) {
  let text = "", page = -1, on = false;
  for (const l of lines) {
    if (on && (END_RE.test(l.text) || HEAD_END_RE.test(l.text))) break;
    if (!l.text.trim() || /[│┃]/.test(l.text)) continue;
    if (!on) {
      // The words can wrap ("judicial / notice of"): read from the line they end on.
      const joined = text + " " + l.text;
      const m = joined.match(/judicial\s+notice\s+of\s+(?:the\s+following\s*(?:documents?|matters?|records?|facts?)?\s*:?\s*)?(.*)$/i);
      text = l.text;
      if (m && !/^\s*[A-Z\s']+$/.test(l.text)) { on = true; page = l.page; text = m[1]; }
      continue;
    }
    if (BASIS_TURN_RE.test(l.text) && /[.”"]$/.test(text.trim())) break;
    text += " " + l.text;
    if (text.length > 900) break;
  }
  text = tidy(text);
  return on && text.length > 12 ? { page, text } : null;
}

/**
 * The items a request for judicial notice lists, in a document's pages
 * ({ lines } each, as textdoc.readExport gives them): → [{ id, key, kind, n,
 * page, material, basis, label, stated }]. `kind` is how the party keys its
 * items ("number", "exhibit", "letter", or "whole" for a request that lists
 * nothing); `key` is the party's own number, exhibit or letter; `stated` is
 * the Evidence Code bases the item cites, else the ones the request cites
 * anywhere.
 */
export function parseRequests(pages) {
  const lines = bodyLines(pages);
  let best = [], kind = "";
  for (const mode of ["number", "exhibit", "letter"]) {
    const got = readMode(lines, mode).filter((o) => tidy(o.material) || tidy(o.basis));
    // A lone "A." or "1." is a heading as often as a list; a lone exhibit is a request.
    if (got.length > best.length && (got.length > 1 || mode === "exhibit")) { best = got; kind = mode; }
  }
  const all = [];
  let on = false;
  for (const l of lines) { if (!on && NOTICE_RE.test(l.text)) on = true; if (on) all.push(l.text); }
  const everywhere = statedBases(tidy(all.join(" "))).sort((x, y) => BASES.indexOf(BASIS_BY_ID.get(x)) - BASES.indexOf(BASIS_BY_ID.get(y)));
  if (!best.length) {
    const w = wholeRequest(lines);
    if (!w) return [];
    const own = statedBases(w.text);
    return [{ id: "all", key: "", kind: "whole", n: 1, page: w.page, material: w.text, basis: "", label: noticeLabel(w.text), stated: own.length ? own : everywhere }];
  }
  return best.map((o) => {
    const material = tidy(o.material), basis = tidy(o.basis);
    const own = statedBases(material + " " + basis);
    return {
      id: (kind === "exhibit" ? "x:" : kind === "letter" ? "l:" : "") + o.key, key: o.key, kind, n: o.n, page: o.page, material, basis,
      label: noticeLabel(material, { exhibitKeyed: kind === "exhibit" }), stated: own.length ? own : everywhere,
    };
  });
}

// ---- the rulings kept --------------------------------------------------------------

/** The store read from `Judicial Notice Rulings.json`'s text ({ format, options, docs } always). */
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
  if (r && Array.isArray(r.bases)) { const b = r.bases.filter((x) => BASIS_BY_ID.has(x)); if (b.length) out.bases = b; }
  if (r && typeof r.reason === "string" && REASON_BY_ID.has(r.reason)) out.reason = r.reason;
  if (r && typeof r.text === "string" && r.text.trim()) out.text = r.text.trim();
  if (r && typeof r.label === "string") out.label = r.label.trim(); // "" is an answer: no label
  return out;
};
/** What is kept for item `id` of document `name` ({} where nothing). */
export function rulingOf(store, name, id) {
  const d = store && store.docs && store.docs[name];
  return (d && d.rulings && d.rulings[id]) || {};
}
/** `store` with `patch` laid over item `id` of document `name`; an entry left saying nothing is dropped. */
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
/**
 * A row's ruling moved to `ruling` ("" clears it). Granted takes the one
 * basis the request states (two or more wait to be ticked) and drops a
 * denial's reason; Denied drops the bases.
 */
export function rulingPatch(item, kept, ruling) {
  if (!ruling) return { ruling: null };
  if (ruling === "denied") return { ruling, bases: null };
  const had = kept && kept.bases && kept.bases.length ? kept.bases : null;
  return { ruling, bases: had || (item.stated.length === 1 ? [item.stated[0]] : null), reason: ruling === "granted" ? null : (kept && kept.reason) || null };
}
/** How many of `items` carry a ruling in `store`. */
export function ruledCount(store, name, items) {
  return (items || []).filter((o) => RULINGS.includes(rulingOf(store, name, o.id).ruling)).length;
}

// ---- the list a ruling carries -------------------------------------------------------

const closed = (s) => (/[.!?)”"]$/.test(s) ? s : s + ".");
/**
 * The cite a grant rests on, from the bases ticked: "(Evid. Code, § 452,
 * subds. (c), (d).)", "(Evid. Code, §§ 452, subd. (d), 453.)". "" where
 * none is ticked.
 */
export function basisText(ids) {
  const bySec = new Map();
  for (const id of ids || []) {
    const b = BASIS_BY_ID.get(id);
    if (!b) continue;
    if (!bySec.has(b.sec)) bySec.set(b.sec, []);
    if (b.sub && !bySec.get(b.sec).includes(b.sub)) bySec.get(b.sec).push(b.sub);
  }
  const secs = [...bySec.keys()].sort();
  if (!secs.length) return "";
  const parts = secs.map((sec) => {
    const subs = bySec.get(sec).sort();
    return sec + (subs.length ? `, ${subs.length > 1 ? "subds." : "subd."} ${subs.map((x) => `(${x})`).join(", ")}` : "");
  });
  return `(Evid. Code, ${secs.length > 1 ? "§§" : "§"} ${parts.join(", ")}.)`;
}
/** What follows the item's name for a ruling: " Granted. (Evid. Code, § 452, subd. (d).)". */
export function rulingTail(item, kept) {
  const k = kept || {};
  if (!RULINGS.includes(k.ruling)) return "";
  const reason = k.ruling !== "granted" && k.reason && REASON_BY_ID.has(k.reason) ? REASON_BY_ID.get(k.reason).text : "";
  const cite = k.ruling !== "denied" ? basisText(k.bases) : "";
  const said = k.text ? closed(k.text) : [reason, cite].filter(Boolean).join(" ");
  return ` ${RULING_WORDS[k.ruling]}.${said ? " " + said : ""}`;
}
/** The label a row prints: what was typed for it (even nothing), else what was read. */
export function labelOf(item, kept) {
  return kept && typeof kept.label === "string" ? kept.label : item.label || "";
}
/** How the list names an item, in the party's own keying: "Request 2", "Exhibit B", "Request C". */
export function itemName(item) {
  return item.kind === "exhibit" ? `Exhibit ${item.key}` : `Request ${item.key}`;
}
/** One item's line: "Request 2 (Ex. B, Grant Deed). Granted. (Evid. Code, § 452, subd. (c).)"; "" where it is not ruled on. */
export function houseLine(item, kept) {
  const tail = rulingTail(item, kept);
  if (!tail) return "";
  const label = labelOf(item, kept);
  if (item.kind === "whole") return `The request${label ? ` (${label})` : ""}.${tail}`;
  return `${itemName(item)}${label ? ` (${label})` : ""}.${tail}`;
}
/**
 * A document's rulings as lines, in the party's order, the ones not ruled
 * on skipped. With `group`, a run of two or more neighbouring items ruled
 * in the same words is one line ("Requests 1 through 4. Granted. (Evid.
 * Code, § 452, subd. (d).)"), which names no document.
 */
export function houseLines(items, store, name, { group = false } = {}) {
  const out = [];
  const rows = (items || []).map((o) => ({ o, tail: rulingTail(o, rulingOf(store, name, o.id)) }));
  for (let i = 0; i < rows.length; i++) {
    const { o, tail } = rows[i];
    if (!tail) continue;
    let j = i;
    if (group && o.kind !== "whole") while (j + 1 < rows.length && rows[j + 1].tail === tail) j++;
    if (j > i) {
      out.push(`${o.kind === "exhibit" ? "Exhibits" : "Requests"} ${o.key} ${j === i + 1 ? "and" : "through"} ${rows[j].o.key}.${tail}`);
      i = j;
    } else out.push(houseLine(o, rulingOf(store, name, o.id)));
  }
  return out;
}
/** A document's title in the list: what was typed for it, else its own. */
export function titleOf(store, d) {
  const kept = store && store.docs && store.docs[d.name];
  return (kept && kept.title) || d.title || d.name;
}
/**
 * The whole section for a ruling: the label, then each document's rulings
 * (under its title where more than one document carries any), then, with
 * the `limit` option and a request granted, the one sentence on what the
 * notice reaches. `docs` is [{ name, title, items }]. "" where nothing is
 * ruled on.
 */
export function houseList(docs, store) {
  const opt = (store && store.options) || {};
  const blocks = [];
  let granted = 0;
  for (const d of docs || []) {
    const lines = houseLines(d.items, store, d.name, { group: !!opt.group });
    if (lines.length) blocks.push({ d, lines });
    granted += (d.items || []).filter((o) => ["granted", "part"].includes(rulingOf(store, d.name, o.id).ruling)).length;
  }
  if (!blocks.length) return "";
  const out = [SECTION_LABEL, ""];
  for (const b of blocks) {
    if (blocks.length > 1) out.push(`${titleOf(store, b.d)}:`, "");
    out.push(...b.lines, "");
  }
  if (opt.limit && granted) out.push(LIMIT_SENTENCE, "");
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join("\n") + "\n";
}

/** Whether a folder document's name says it is a request for judicial notice. */
export function nameSaysNotice(name) {
  return /judicial\s*notice|\bRJN\b|(?:^|[^A-Za-z])RJN(?:[^A-Za-z]|$)/i.test(String(name || ""));
}
