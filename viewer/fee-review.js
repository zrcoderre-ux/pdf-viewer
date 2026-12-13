// fee-review.js — a fee motion's billing records read into entries, the
// opposition's objections to them read beside, and the two matched up
// (text-reader.js, "ATTORNEY FEES"; the sheet is written by fee-sheet.js).
//
// The owner (2026-12-13): "I also want a tool for reviewing attorney fee
// motions. Ideally one that can make an excel sheet and match up objections
// with billing hour records".
//
// No model reads anything here. Everything is a rule over the export
// PDF-Linker wrote, which draws a bill's table one of two ways:
//
//    | 01/08/2024 | Dana Whitaker | Review complaint … | 3.50 | $550.00 | $1,925.00 |
//
// (each row folded into one line of cells behind pipes, a `| --- |` row under
// the first), or with │ between the cells and ─ rules, a cell's wrapped lines
// a row each. A row that opens on a date and carries hours or an amount is a
// billing entry; a row with words in an objection column is an objection; a
// sentence of a brief that names a date or an entry number and speaks of
// billing is one too.
//
// An objection is put beside an entry only where what it says picks out ONE
// entry and contradicts nothing about it (matchObjections). Every other
// objection is left for the operator, with the reason and the entries it
// could be. Nothing is guessed.
//
// Pure: no DOM. The text is the export's own, so the pseudonyms.

import { GUTTER_RE, TRAILER_RE, COMMENTS_RE, pageIsNumbered } from "./textdoc.js";

const tidy = (s) => String(s == null ? "" : s).replace(/~~/g, "").replace(/\s+/g, " ").trim();
const join = (a, b) => (a && b ? a + " " + b : a || b || "");

// ---- dates ---------------------------------------------------------------------

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH_RX = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const monthOf = (word) => {
  const w = String(word).toLowerCase().replace(/\.$/, "");
  const i = MONTHS.findIndex((m) => m === w || (w.length >= 3 && m.startsWith(w)) || (w === "sept" && m === "september"));
  return i + 1;
};
const fullYear = (y) => (y >= 100 ? y : y < 70 ? 2000 + y : 1900 + y);
const pad = (n) => String(n).padStart(2, "0");
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function iso(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= DAYS_IN[m - 1])) return "";
  if (y != null && !(y >= 1970 && y <= 2099)) return "";
  return `${y == null ? "----" : y}-${pad(m)}-${pad(d)}`;
}
// One pattern, in the order the alternatives must be tried: a numeric date,
// ISO, "8 January 2024" / "8-Jan-24", then "January 8, 2024" with the days a
// sentence lists before the year ("February 12 and 13, 2024").
const DATE_RE = new RegExp(
  "(?<![\\d/.-])(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4}|\\d{2})(?![\\d/-])"
  + "|(?<![\\d/-])(\\d{4})-(\\d{2})-(\\d{2})(?![\\d/-])"
  + "|(?<![\\d/.-])(\\d{1,2})[\\s-](" + MONTH_RX + ")[\\s-,]+(\\d{4}|\\d{2})(?!\\d)"
  + "|(?<![A-Za-z])(" + MONTH_RX + ")\\s+(\\d{1,2}(?:st|nd|rd|th)?(?:\\s*(?:,|and|&|through|-|–)\\s*(?:and\\s+)?\\d{1,2}(?:st|nd|rd|th)?(?![\\d/.]))*)(?:,?\\s+(\\d{4})(?!\\d))?", "gi");

/**
 * Every date written in `text`: [{ iso, start, end }], `iso` "2024-01-08",
 * or "-----01-08" (no year before the dash) where the text gives none. "February 12 and 13, 2024" is
 * two dates on one span.
 */
export function findDates(text) {
  const s = String(text || "");
  const out = [];
  DATE_RE.lastIndex = 0;
  let m;
  while ((m = DATE_RE.exec(s))) {
    const at = { start: m.index, end: m.index + m[0].length };
    if (m[1]) {
      const d = iso(fullYear(Number(m[4])), Number(m[1]), Number(m[3]));
      if (d) out.push({ iso: d, ...at });
    } else if (m[5]) {
      const d = iso(Number(m[5]), Number(m[6]), Number(m[7]));
      if (d) out.push({ iso: d, ...at });
    } else if (m[8]) {
      const d = iso(fullYear(Number(m[10])), monthOf(m[9]), Number(m[8]));
      if (d) out.push({ iso: d, ...at });
    } else if (m[11]) {
      const mo = monthOf(m[11]);
      if (!mo) continue;
      const y = m[13] ? Number(m[13]) : null;
      // "May 5" with no year is a date only where the month is spelled as one.
      if (y == null && /^may$/i.test(m[11]) && !/\d(?:st|nd|rd|th)?\s*$/.test(m[12])) continue;
      const days = m[12].match(/\d{1,2}/g) || [];
      const range = /through|-|–/.test(m[12]) && days.length === 2 && Number(days[1]) > Number(days[0]) && Number(days[1]) - Number(days[0]) <= 31;
      const list = range ? Array.from({ length: Number(days[1]) - Number(days[0]) + 1 }, (_x, i) => Number(days[0]) + i) : days.map(Number);
      for (const day of list) { const d = iso(y, mo, day); if (d) out.push({ iso: d, ...at }); }
    }
  }
  return out;
}
/** The date a cell opens with: { iso, rest } (the cell's text after it), or null. */
export function leadDate(cell) {
  const s = tidy(cell);
  const d = findDates(s).find((x) => x.start === 0 && !x.iso.startsWith("----"));
  return d ? { iso: d.iso, rest: s.slice(d.end).replace(/^[\s,;:–-]+/, "") } : null;
}
/** "2024-01-08" → "01/08/2024". */
export const usDate = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? `${d.slice(5, 7)}/${d.slice(8)}/${d.slice(0, 4)}` : /^----/.test(d) ? `${d.slice(5, 7)}/${d.slice(8)}` : "");
/** "2024-01-08" → the day's serial number in an Excel sheet (1900 date system). */
export function excelSerial(d) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || "");
  return m ? Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(1899, 11, 30)) / 86400000) : null;
}

// ---- numbers -------------------------------------------------------------------

const NUM_RE = /^\(?\$?\s?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?\)?$/;
/** A cell that is one number ("3.50", "$1,925.00", ".5", "(150.00)", "2.5 hrs"): { v, money, dec }, or null. */
export function numberOf(cell) {
  let s = tidy(cell).replace(/\s*(?:hours?|hrs?\.?|\/\s*h(?:ou)?r\.?)$/i, "");
  if (!s || !/\d/.test(s) || !NUM_RE.test(s)) return null;
  const neg = /^\(.*\)$/.test(s);
  const money = /\$/.test(s) || /,\d{3}/.test(s);
  s = s.replace(/[()$,\s]/g, "");
  const v = Number(s);
  if (!isFinite(v)) return null;
  return { v: neg ? -v : v, money, dec: /\./.test(s) };
}
const near = (a, b) => Math.abs(a - b) <= Math.max(0.011, Math.abs(b) * 0.0005);

// ---- the columns a header names ---------------------------------------------------

const NUMBER_HEAD_RE = /^(?:no\.?|nos\.?|#|number|num\.?|id|(?:item|entry|line|row|ref\.?)(?:\s*(?:no\.?|nos\.?|#|number|id))?)$/i;
const ENTRY_REF_HEAD_RE = /item|entry|line|row|ref/i;
const ROLE_WORDS = [
  ["date", /\bdate\b/i],
  ["timekeeper", /\b(?:time\s?keeper|tkpr|attorney|atty\.?|biller|billed\s+by|professional|initials?|staff|employee|lawyer|name|person|user|worked\s+by)\b/i],
  ["cut", /\b(?:reduc\w*|disallow\w*|deduct\w*|adjust\w*|cut|write[\s-]?off|should\s+be|proposed\s+(?:hours|time|amount))\b/i],
  ["objection", /\b(?:objections?|grounds?|bas[ie]s|reasons?|comments?|issues?|problems?|defects?|position|challenge|response)\b/i],
  ["description", /\b(?:description|narrative|services?|tasks?|activity|activities|work\s+performed|details?|explanation|notes?|matter)\b/i],
  ["rate", /\brate\b/i],
  ["hours", /\b(?:hours?|hrs?\.?|time|qty\.?|quantity|duration|units?)\b/i],
  ["amount", /\b(?:amount|total|fees?|value|charges?|extended|sum|billed)\b/i],
];
/** The columns a header cell names, in the order its words name them: ["timekeeper", "description"]. */
export function rolesOf(cell) {
  const t = tidy(cell);
  if (!t) return [];
  if (NUMBER_HEAD_RE.test(t)) return ["number"];
  const found = [];
  let rest = t;
  for (const [role, rx] of ROLE_WORDS) {
    const m = rx.exec(rest);
    if (!m) continue;
    found.push({ role, at: m.index });
    // A word is one column's: "Hours Billed" is the hours, not an amount too.
    rest = rest.slice(0, m.index) + " ".repeat(m[0].length) + rest.slice(m.index + m[0].length);
    if (role === "cut" || role === "objection") break; // "Requested Reduction (hours)" is one column
    if (role === "hours" && /\bbilled\b|\bworked\b|\bclaimed\b/i.test(rest)) rest = rest.replace(/\b(?:billed|worked|claimed)\b/gi, (w) => " ".repeat(w.length));
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.role);
}
/** The header a row of cells is, [[role, …] per cell], or null where the row is no header. */
export function headerOf(cells) {
  const said = (cells || []).filter((c) => tidy(c));
  if (said.length < 2) return null;
  if (said.some((c) => tidy(c).length > 48 || leadDate(c) || (numberOf(c) && numberOf(c).dec) || /[.?!;]\s/.test(tidy(c)))) return null;
  const roles = cells.map(rolesOf);
  const flat = roles.flat();
  const kinds = new Set(flat);
  if (kinds.size < 2 || said.filter((c) => rolesOf(c).length).length < Math.ceil(said.length * 0.6)) return null;
  if (!(kinds.has("date") || kinds.has("number")) || !(kinds.has("hours") || kinds.has("amount") || kinds.has("description") || kinds.has("objection"))) return null;
  return roles;
}

// ---- the export's lines as table rows and text ---------------------------------

const BAR_RE = /[│┃]/;
const BOX_RULE_RE = /^[\s─━┬┼┴├┤┌┐└┘│┃�]*[─━]{3,}[\s─━┬┼┴├┤┌┐└┘│┃�]*$/;
const PIPE_ROW_RE = /^\s*(?:(\d{1,3})\s{1,})?(\|.*\|)\s*$/;
const BOX_ROW_RE = /^\s*(?:(\d{1,3})\s{1,})?([│┃].*)$/;
const PLAIN_DATE_RE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\s/;
const isPipeRule = (cells) => cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));

/**
 * The pages' lines in order as [{ kind, page, … }]: "row" (a table row:
 * `cells`, and `gutter`, the margin number the export wrote before it),
 * "rule" (a table's ruled line), "text" (`text`, the pleading margin's number
 * off) and "blank". A box-drawn row's wrapped lines are one row: within the
 * lines between two rules a new row starts where the block's leading column
 * (the first one its first line fills) is filled again.
 */
export function exportItems(pages) {
  const out = [];
  let box = null; // { lead, row } while inside a box-drawn block
  let plain = null; // the line of an undrawn table the lines under it run on
  const closeBox = () => { box = null; };
  for (let pi = 0; pi < (pages || []).length; pi++) {
    const lines = (pages[pi] && pages[pi].lines) || [];
    const numbered = pageIsNumbered(lines);
    for (const raw of lines) {
      const line = String(raw == null ? "" : raw);
      if (TRAILER_RE.test(line) || COMMENTS_RE.test(line)) return out;
      let m;
      if ((m = PIPE_ROW_RE.exec(line))) {
        closeBox();
        plain = null;
        const cells = m[2].slice(1, -1).split("|").map(tidy);
        if (isPipeRule(cells)) out.push({ kind: "rule", page: pi });
        else out.push({ kind: "row", page: pi, cells, gutter: m[1] ? Number(m[1]) : null });
        continue;
      }
      const body = numbered ? line.replace(GUTTER_RE, "") : line;
      if (BOX_RULE_RE.test(body)) { closeBox(); plain = null; out.push({ kind: "rule", page: pi }); continue; }
      if ((m = BOX_ROW_RE.exec(line)) && BAR_RE.test(line)) {
        let parts = m[2].split(BAR_RE).map(tidy);
        parts = parts.slice(1, /[│┃]\s*$/.test(m[2]) ? -1 : undefined);
        plain = null;
        if (!parts.some((c) => c)) continue; // a spacer line between two rows
        const lead = parts.findIndex((c) => c);
        if (box && box.row.cells.length === parts.length && !parts[box.lead]) {
          box.row.cells = box.row.cells.map((c, i) => join(c, parts[i]));
        } else {
          const row = { kind: "row", page: pi, cells: parts, gutter: null };
          out.push(row);
          box = { lead: box && box.row.cells.length === parts.length ? box.lead : lead, row };
        }
        continue;
      }
      closeBox();
      const t = body.trim();
      // A bill's line set in columns with no table drawn: it opens on a date
      // and ends on its figures, and the lines right under it run it on.
      if (PLAIN_DATE_RE.test(t) && peelNumbers(t).tail.length) {
        plain = { kind: "row", page: pi, cells: t.split(/\s{2,}/).map(tidy), gutter: null };
        out.push(plain);
        continue;
      }
      if (plain && t && plain.page === pi && t.length <= 120 && !SKIP_ROW_RE.test(t) && !peelNumbers(t).tail.length && !/[.?!]\s+[A-Z]/.test(t)) {
        const at = plain.cells.reduce((best, c, i) => (c.length > plain.cells[best].length ? i : best), 0);
        plain.cells[at] = join(plain.cells[at], t);
        continue;
      }
      plain = null;
      out.push(t ? { kind: "text", page: pi, text: t } : { kind: "blank", page: pi });
    }
  }
  return out;
}

// ---- a row read as a billing entry (or an objection to one) --------------------

const INITIALS_RE = /^([A-Z]{2,4}|[A-Z]\.(?:\s?[A-Z]\.){1,3})(?=\s|$)/;
const SKIP_ROW_RE = /^(?:sub-?\s?totals?|totals?|grand\s+total|balance|summary|timekeeper\s+summary|fees?\s+(?:sub)?total|total\s+(?:fees|hours|due|amount)|costs?|expenses?|disbursements?|page\s+\d)/i;

/** A merged cell's leading numbers / trailing numbers peeled off: { head: [num], text, tail: [num] }. */
function peelNumbers(text) {
  const words = tidy(text).split(" ").filter(Boolean);
  const head = [], tail = [];
  while (words.length > 1) { const n = numberOf(words[0]); if (!n || !(n.dec || n.money)) break; head.push(n); words.shift(); }
  while (words.length) {
    let w = words[words.length - 1], unit = 0;
    if (/^(?:hours?|hrs?\.?)$/i.test(w) && words.length > 1) { w = words[words.length - 2]; unit = 1; }
    const n = numberOf(w);
    if (!n || !(n.dec || n.money)) break;
    tail.unshift(n);
    words.length -= 1 + unit;
  }
  return { head, text: words.join(" "), tail };
}
/** Hours, a rate and an amount picked out of a row's numbers where no header says which is which. */
function numbersByShape(nums) {
  const got = { hours: null, rate: null, amount: null, money: null };
  const vals = nums.map((n) => n.v);
  for (let i = 0; i < vals.length; i++) for (let j = 0; j < vals.length; j++) for (let k = 0; k < vals.length; k++) {
    if (i === j || j === k || i === k || got.hours != null) continue;
    if (vals[i] > 0 && vals[i] <= 24 && vals[j] >= 20 && near(vals[i] * vals[j], vals[k])) { got.hours = vals[i]; got.rate = vals[j]; got.amount = vals[k]; }
  }
  if (got.hours != null) return got;
  const hi = nums.findIndex((n) => !n.money && n.v >= 0 && n.v <= 24);
  if (hi >= 0) got.hours = nums[hi].v;
  const rest = nums.filter((_n, i) => i !== hi);
  if (rest.length === 1) got.money = rest[0].v; // a rate or an amount: settled over the whole bill (settleMoney)
  else if (rest.length >= 2) { const s = rest.map((n) => n.v).sort((a, b) => a - b); got.rate = s[0]; got.amount = s[s.length - 1]; }
  return got;
}

/**
 * Every table row of `pages` that opens on a date or continues one that
 * does, read as { page, n, ref, date, timekeeper, hours, rate, amount,
 * description, objection, cut }:
 *
 *   n          the number the row prints for itself (its number column, or
 *              the margin number PDF-Linker took that column for), else null
 *   ref        true where the header calls that number an entry's ("Entry
 *              No.", "Item"), so an objection's row names the bill's entry
 *   hours, rate, amount   numbers, or null where the row prints none
 *
 * and `people`: [{ name, initials, rate }] read off lines such as "Dana
 * Whitaker (DW) … $550.00/hr". A header says which column is which
 * (rolesOf), two columns the export ran together included ("Atty
 * Description", "Hours Amount"); with no header the cells are read by their
 * shape. A row with no date and no figures is the row before's, run on.
 */
export function readRows(pages) {
  const items = exportItems(pages);
  const rows = [];
  const people = new Map();
  const notePerson = (text) => {
    const s = tidy(text);
    const nm = /((?:[A-Z][\w'’-]+\.?\s+){1,3}[A-Z][\w'’-]+)\s*\(([A-Z]{2,4})\)/.exec(s);
    const rate = /\$\s?(\d{2,4}(?:,\d{3})*(?:\.\d\d)?)\s*(?:\/\s*h(?:ou)?r\b|per\s+hour|an\s+hour|hourly)/i.exec(s);
    if (!nm && !rate) return;
    const name = nm ? nm[1] : (/^((?:[A-Z][\w'’-]+\.?\s+){1,3}[A-Z][\w'’-]+)/.exec(s) || [])[1];
    if (!name || /^(?:Total|Timekeeper|Attorney|Hours|Rate)\b/.test(name)) return;
    const p = people.get(name) || { name, initials: "", rate: null };
    if (nm) p.initials = nm[2];
    if (rate && p.rate == null) p.rate = Number(rate[1].replace(/,/g, ""));
    people.set(name, p);
  };
  let header = null, last = null;
  const useRow = (it) => {
    const cells = it.cells;
    const aligned = header && header.length === cells.length;
    const got = { page: it.page, n: null, ref: false, date: "", timekeeper: "", hours: null, rate: null, amount: null, money: null, description: "", objection: "", cut: "" };
    const texts = []; // [{ roles, text }] still to place
    let dateCol = -1;
    for (let c = 0; c < cells.length && dateCol < 0; c++) if (leadDate(cells[c])) dateCol = c;
    const refHead = aligned && header.some((r, c) => r[0] === "number" && ENTRY_REF_HEAD_RE.test(header.text[c] || ""));
    if (dateCol < 0) {
      // No date: a row run on from the one before, an objection keyed to an
      // entry number alone, a total, or something else's row.
      const flat = tidy(cells.join(" "));
      const numCol = aligned ? header.findIndex((r) => r[0] === "number") : -1;
      const objCol = aligned ? header.findIndex((r) => r.includes("objection")) : -1;
      const num = numCol >= 0 ? /^(\d{1,4})\.?$/.exec(cells[numCol]) : null;
      if (num && objCol >= 0 && cells[objCol]) {
        got.n = Number(num[1]); got.ref = refHead;
        header.forEach((r, c) => { if (c !== numCol) place(got, r, cells[c]); });
        rows.push((last = got));
        return;
      }
      if (SKIP_ROW_RE.test(flat) || cells.some((c) => { const n = numberOf(c) || peelNumbers(c).tail[0]; return n && (n.dec || n.money); })) {
        notePerson(flat);
        last = null;
        return;
      }
      if (last && it.page - last.endPage <= 1 && (last.cutAt == null || it.page > last.cutAt)) {
        last.cutAt = null;
        if (aligned) header.forEach((r, c) => { if (cells[c] && r.some((x) => x === "description" || x === "objection")) place(last, r.filter((x) => x === "description" || x === "objection"), cells[c]); });
        else last.description = join(last.description, flat);
        last.endPage = it.page;
      }
      return;
    }
    if (aligned) {
      header.forEach((r, c) => {
        if (r[0] === "number") { const m = /^(\d{1,4})\.?$/.exec(cells[c]); if (m) got.n = Number(m[1]); return; }
        place(got, r, cells[c]);
      });
      if (got.n == null && it.gutter != null && header.some((r) => r[0] === "number")) got.n = it.gutter;
      got.ref = refHead;
    } else {
      // No header over these cells: the date, then the cells by their shape.
      const d = leadDate(cells[dateCol]);
      got.date = d.iso;
      const before = cells.slice(0, dateCol).map(tidy).filter(Boolean);
      if (before.length === 1 && /^\d{1,4}\.?$/.test(before[0])) got.n = parseInt(before[0], 10);
      const nums = [];
      const after = [d.rest].concat(cells.slice(dateCol + 1)).map(tidy).filter(Boolean);
      for (const c of after) {
        const n = numberOf(c);
        if (n) { nums.push(n); continue; }
        const p = peelNumbers(c);
        nums.push(...p.head, ...p.tail);
        if (p.text) texts.push(p.text);
      }
      Object.assign(got, numbersByShape(nums));
      if (texts.length >= 2 && texts[0].length <= 32 && texts[0].split(" ").length <= 4 && !/[.;:]\s|[.;:]$/.test(texts[0].replace(/\b[A-Z]\./g, ""))) got.timekeeper = texts.shift();
      else if (texts.length) { const m = INITIALS_RE.exec(texts[0]); if (m && texts[0].length > m[0].length) { got.timekeeper = m[1]; texts[0] = texts[0].slice(m[0].length).trim(); } }
      // The longest is the work done; one after it that words a ground is the objection.
      if (texts.length) {
        const at = texts.reduce((best, t, i) => (t.length > texts[best].length ? i : best), 0);
        const tailObj = texts.length > 1 && feeGrounds(texts[texts.length - 1]).length ? texts.length - 1 : -1;
        const descAt = tailObj === at ? 0 : at;
        got.description = texts[descAt];
        if (tailObj >= 0 && tailObj !== descAt) got.objection = texts.slice(descAt + 1).join(" ");
      }
    }
    got.endPage = it.page;
    rows.push((last = got));
  };
  /** A cell's text put where its header's roles say, a merged cell cut by its shape. */
  function place(got, roles, cell) {
    let text = tidy(cell);
    if (!text || !roles.length) return;
    const numeric = (r) => r === "hours" || r === "rate" || r === "amount";
    let rs = roles.slice();
    if (rs[0] === "date") {
      const d = leadDate(text);
      if (d) { if (!got.date) got.date = d.iso; text = d.rest; }
      rs.shift();
      if (!rs.length || !text) return;
    }
    if (rs.length === 1 && !numeric(rs[0])) { setText(got, rs[0], text); return; }
    if (rs.every(numeric)) {
      const nums = text.split(/\s+/).map(numberOf).filter(Boolean);
      const whole = numberOf(text);
      const list = whole ? [whole] : nums;
      if (list.length === rs.length) list.forEach((n, i) => { if (got[rs[i]] == null) got[rs[i]] = n.v; });
      else if (list.length === 1) { const r = rs.includes("hours") && !list[0].money && list[0].v <= 24 ? "hours" : rs[rs.length - 1]; if (got[r] == null) got[r] = list[0].v; }
      return;
    }
    // Words and figures in one cell: the figures off its ends, the words between.
    const p = peelNumbers(text);
    const lead = [], trail = [];
    while (rs.length && numeric(rs[0])) lead.push(rs.shift());
    while (rs.length && numeric(rs[rs.length - 1])) trail.unshift(rs.pop());
    if (lead.length && p.head.length === lead.length) lead.forEach((r, i) => { if (got[r] == null) got[r] = p.head[i].v; });
    else if (p.head.length) p.text = join(p.head.map((n) => String(n.v)).join(" "), p.text);
    if (trail.length && p.tail.length === trail.length) trail.forEach((r, i) => { if (got[r] == null) got[r] = p.tail[i].v; });
    else if (trail.length && p.tail.length === 1) { const r = trail.includes("hours") && !p.tail[0].money && p.tail[0].v <= 24 ? "hours" : trail[trail.length - 1]; if (got[r] == null) got[r] = p.tail[0].v; }
    let words = p.text;
    if (!words) return;
    if (rs.length === 1) { setText(got, rs[0], words); return; }
    if (rs[0] === "timekeeper") {
      const m = INITIALS_RE.exec(words);
      if (m && words.length > m[0].length) { setText(got, "timekeeper", m[1]); words = words.slice(m[0].length).trim(); }
      rs = rs.slice(1);
    }
    setText(got, rs.includes("description") ? "description" : rs[0], words);
  }
  function setText(got, role, text) {
    if (role === "timekeeper") got.timekeeper = join(got.timekeeper, text);
    else if (role === "description" || role === "objection" || role === "cut") got[role] = join(got[role], text);
  }
  for (const it of items) {
    if (it.kind === "row") {
      const h = headerOf(it.cells);
      if (h) {
        // The header a bill repeats on each page starts nothing new.
        if (!header || header.map((r) => r.join("+")).join("|") !== h.map((r) => r.join("+")).join("|")) last = null;
        header = h;
        header.text = it.cells;
        continue;
      }
      useRow(it);
      continue;
    }
    if (it.kind === "text") {
      notePerson(it.text);
      if (last && it.page === last.endPage) last.cutAt = it.page; // text under a table ends its last row; the next page's running head does not
    }
  }
  settleMoney(rows);
  for (const r of rows) { delete r.money; delete r.endPage; delete r.cutAt; r.description = tidy(r.description); r.objection = tidy(r.objection); r.cut = tidy(r.cut); r.timekeeper = tidy(r.timekeeper); }
  return { rows, people: [...people.values()] };
}
/**
 * A row's one figure beside its hours, where no header said whether it is the
 * rate or the amount: the rate where each timekeeper's figure stays the same
 * while the hours change, else the amount.
 */
function settleMoney(rows) {
  const open = rows.filter((r) => r.money != null);
  if (!open.length) return;
  const by = new Map();
  for (const r of open) { const k = r.timekeeper || ""; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  let rateLike = 0, amountLike = 0;
  for (const list of by.values()) {
    const figures = new Set(list.map((r) => r.money)), hours = new Set(list.map((r) => r.hours));
    if (list.length >= 2 && hours.size >= 2) { if (figures.size === 1) rateLike += 1; else amountLike += 1; }
  }
  const asRate = rateLike > 0 && amountLike === 0;
  for (const r of open) { if (asRate) r.rate = r.money; else r.amount = r.money; }
}

// ---- the billing entries ---------------------------------------------------------

const initialsOf = (name) => (String(name).match(/\b[A-Z]/g) || []).join("");
/**
 * The billing entries in a document's pages: { entries, people }. An entry
 * is a row with a date and hours or an amount: { page, n, date, timekeeper,
 * hours, rate, amount, description, rateFrom }. A timekeeper written as
 * initials is named in full where the bill says whose they are ("Dana
 * Whitaker (DW)"). A rate the row does not print is the amount over the
 * hours (`rateFrom` "amount"), else the one the bill's own summary gives the
 * timekeeper ("summary"), else null.
 */
export function parseBilling(pages) {
  const { rows, people } = readRows(pages);
  const byInitials = new Map(people.filter((p) => p.initials).map((p) => [p.initials, p]));
  const entries = [];
  for (const r of rows) {
    if (!r.date || (r.hours == null && r.amount == null)) continue;
    const who = byInitials.get(r.timekeeper.replace(/[.\s]/g, ""));
    const timekeeper = who ? who.name : r.timekeeper;
    let rate = r.rate, rateFrom = rate != null ? "bill" : "";
    if (rate == null && r.amount != null && r.hours > 0) { rate = Math.round((r.amount / r.hours) * 100) / 100; rateFrom = "amount"; }
    if (rate == null) { const p = people.find((x) => x.name === timekeeper && x.rate != null); if (p) { rate = p.rate; rateFrom = "summary"; } }
    entries.push({ page: r.page, n: r.n, date: r.date, timekeeper, hours: r.hours, rate, amount: r.amount, description: r.description, rateFrom });
  }
  // A number column that only counts the page's lines is no entry number.
  const nums = entries.map((e) => e.n).filter((n) => n != null);
  if (nums.length !== entries.length || new Set(nums).size !== nums.length) for (const e of entries) e.n = null;
  return { entries, people };
}

// ---- what an objection says is wrong --------------------------------------------

export const FEE_GROUNDS = [
  { id: "block", label: "Block billing", rx: /block[\s-]*bill|lump(?:ed|s|ing)?\b/i },
  { id: "vague", label: "Vague", rx: /vague|ambiguous|(?:insufficient|inadequate)(?:ly)?\s+(?:descri|detail)|lacks?\s+(?:any\s+)?detail|nondescript|unintelligible/i },
  { id: "clerical", label: "Clerical or administrative", rx: /clerical|secretarial|administrative|ministerial|overhead|non-?\s?legal/i },
  { id: "duplicative", label: "Duplicative", rx: /duplicat|redundan|double[\s-]*bill|overstaff|multiple\s+(?:attorneys|timekeepers|billers)|both\s+attorneys/i },
  { id: "excessive", label: "Excessive", rx: /excessive|unreasonabl[ey]|inflated|padd(?:ed|ing)\b|too\s+much\s+time|inefficien|unnecessar/i },
  { id: "unrelated", label: "Unrelated or unsuccessful work", rx: /unrelated|not\s+related|not\s+incurred|(?:other|another|different|separate)\s+(?:matter|case|action|lawsuit)|unsuccessful|did\s+not\s+prevail|apportion/i },
  { id: "travel", label: "Travel", rx: /\btravel/i },
  { id: "conference", label: "Internal conference", rx: /intra-?\s?office|inter-?\s?office|internal\s+(?:conference|meeting|communication|discussion)/i },
  { id: "redacted", label: "Redacted", rx: /redact/i },
  { id: "rate", label: "Hourly rate", rx: /hourly\s+rate|billing\s+rate|rate\s+(?:is|was|of)\b[^.]{0,40}(?:excessive|unreasonable|high)/i },
  { id: "increment", label: "Billing increments", rx: /quarter[\s-]*hour|minimum\s+(?:billing\s+)?increment|increments?\s+of/i },
  { id: "feemotion", label: "Fee motion work", rx: /fees[\s-]+on[\s-]+fees|(?:fee|fees)\s+motion\b/i },
];
/** The grounds a party's words state, in the order they stand: [{ id, label }]. */
export function feeGrounds(text) {
  const s = String(text || "");
  const found = [];
  for (const g of FEE_GROUNDS) { const m = g.rx.exec(s); if (m) found.push({ id: g.id, label: g.label, at: m.index }); }
  return found.sort((a, b) => a.at - b.at).map(({ id, label }) => ({ id, label }));
}
/** What the objection asks be taken off, where it says: "1.5 hours", "20%", "strike", else "". */
export function askOf(text, cut = "") {
  const c = tidy(cut);
  const hrs = (v) => `${v} hour${Number(v) === 1 ? "" : "s"}`;
  if (c) { const n = numberOf(c); return n && !n.money ? hrs(n.v) : c; }
  const s = String(text || "");
  let m;
  if ((m = /(?:reduc\w*|cut|deduct\w*|disallow\w*)\s+(?:by|of)\s+(\d+(?:\.\d+)?|\.\d+)\s*(hours?|hrs?\.?|%|percent)/i.exec(s))) return /^(?:%|percent)$/i.test(m[2]) ? `${m[1]}%` : hrs(m[1]);
  if ((m = /(\d+(?:\.\d+)?)\s*(?:%|percent)/i.exec(s))) return `${m[1]}%`;
  if (/\bstri(?:ke|cken)\b|disallowed?\s+in\s+(?:its|their)\s+entirety|in\s+(?:its|their)\s+entirety|denied\s+in\s+full/i.test(s)) return "strike";
  return "";
}

// ---- a brief's sentences ---------------------------------------------------------

const ABBREV_END_RE = /(?:\b(?:Mr|Ms|Mrs|Dr|No|Nos|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Inc|Esq|Cal|Civ|Proc|Ex|Exh|Exs|Decl|Depo|Dep|vs?|pp?|cf|subd|St|Jr|Sr)|\b[A-Z])\.$/;
/** `text` cut into sentences: [{ text, start }]. */
export function sentencesOf(text) {
  const s = String(text || "");
  const out = [];
  let from = 0;
  const cut = /[.?!]["”’)\]]*\s+(?=["“(\[]?[A-Z0-9])/g;
  let m;
  while ((m = cut.exec(s))) {
    const end = m.index + m[0].length;
    const piece = s.slice(from, end).trim();
    if (ABBREV_END_RE.test(piece.replace(/["”’)\]]+$/, ""))) continue;
    if (piece) out.push({ text: piece, start: from });
    from = end;
  }
  const rest = s.slice(from).trim();
  if (rest) out.push({ text: rest, start: from });
  return out;
}
const BILL_WORD_RE = /\bbill(?:ed|ing|s)?\b|\bentr(?:y|ies)\b|\bhours?\b|\btime\b|\bcharg(?:ed|es?|ing)\b|\binvoic|\brecorded\b|\bclaim(?:ed|s)?\b/i;
const REF_RE = /\b(?:entr(?:y|ies)|items?|line\s+items?)\s*(?:nos?\.?|numbers?|#)?\s*((?:\d{1,4}(?:\s*(?:-|–|through|thru|to)\s*\d{1,4})?)(?:\s*(?:,\s*and|,|and|&)\s*\d{1,4}(?:\s*(?:-|–|through|thru|to)\s*\d{1,4})?)*)/gi;
const HOURS_IN_RE = /(?<![\d.,$])(\d{1,3}(?:\.\d{1,2})?|\.\d{1,2})\s*(?:hours?|hrs?\.?)(?![A-Za-z])/gi;
const GENERAL_RE = /\d+(?:\.\d+)?\s*(?:%|percent)|across[\s-]the[\s-]board/i;
/** The entry numbers a sentence names: "Entry Nos. 7 and 8", "Entries 17-18". */
export function entryRefs(text) {
  const out = [];
  REF_RE.lastIndex = 0;
  let m;
  while ((m = REF_RE.exec(String(text || "")))) {
    for (const part of m[1].split(/\s*(?:,\s*and|,|and|&)\s*/)) {
      const r = /^(\d{1,4})(?:\s*(?:-|–|through|thru|to)\s*(\d{1,4}))?$/.exec(part.trim());
      if (!r) continue;
      const a = Number(r[1]), b = r[2] ? Number(r[2]) : a;
      if (b >= a && b - a <= 200) for (let k = a; k <= b; k++) if (!out.includes(k)) out.push(k);
    }
  }
  return out;
}

const NAME_NOISE_RE = /^(?:mr|ms|mrs|dr|esq|jr|sr|ii|iii|the|and|of|llp|llc|pc|apc|inc)$/;
const nameWords = (s) => String(s || "").toLowerCase().replace(/[^a-z\s'’-]/g, " ").split(/\s+/).filter((w) => w && !NAME_NOISE_RE.test(w));
/**
 * True where two ways of writing a timekeeper can be one person: the same
 * words, one's initials, or a surname the other's name ends with ("Whitaker",
 * "D. Whitaker" and "DW" against "Dana Whitaker").
 */
export function sameTimekeeper(a, b) {
  const x = tidy(a), y = tidy(b);
  if (!x || !y) return false;
  if (x.toLowerCase() === y.toLowerCase()) return true;
  const ix = x.replace(/[.\s]/g, ""), iy = y.replace(/[.\s]/g, "");
  const caps = (s) => /^[A-Z]{2,4}$/.test(s);
  if (caps(ix) && !caps(iy)) return initialsOf(y) === ix;
  if (caps(iy) && !caps(ix)) return initialsOf(x) === iy;
  if (caps(ix) && caps(iy)) return ix === iy;
  const wx = nameWords(x), wy = nameWords(y);
  if (!wx.length || !wy.length) return false;
  const lx = wx[wx.length - 1], ly = wy[wy.length - 1];
  if (lx !== ly || lx.length < 2) return false;
  // The same surname: the given names must not disagree ("D." fits "Dana").
  const gx = wx.slice(0, -1), gy = wy.slice(0, -1);
  if (!gx.length || !gy.length) return true;
  return gx[0][0] === gy[0][0] && (gx[0].length === 1 || gy[0].length === 1 || gx[0] === gy[0]);
}

/**
 * The objections to billing entries in a document's pages. `timekeepers` is
 * the names the bill's entries carry, so a sentence that names one is read
 * as naming it. → [{ kind, page, n, ref, dates, refs, timekeeper, hours,
 * description, text, grounds, ask }]:
 *
 *   kind   "row" (a table row with words in its objection column), "brief" (a
 *          sentence that names a date or an entry number and speaks of
 *          billing or states a ground) or "general" (one that asks a
 *          reduction across the bill and names no entry)
 *   dates  the dates it names (ISO; "-----03-05" where it gives no year)
 *   refs   the bill's entry numbers it names
 *   hours  the hours it states, a row's one or a sentence's several
 */
export function parseFeeObjections(pages, { timekeepers = [] } = {}) {
  const out = [];
  const { rows } = readRows(pages);
  for (const r of rows) {
    if (!r.objection) continue;
    out.push({
      kind: "row", page: r.page, n: r.n, ref: r.ref, dates: r.date ? [r.date] : [], refs: r.n != null && r.ref ? [r.n] : [],
      timekeeper: r.timekeeper, hours: r.hours != null ? [r.hours] : [], description: r.description, text: r.objection,
      grounds: feeGrounds(r.objection), ask: askOf(r.objection, r.cut),
    });
  }
  // The brief: the lines that are no table, run together a block at a time.
  const items = exportItems(pages);
  const surnames = [];
  for (const t of timekeepers) { const w = nameWords(t); const last = w[w.length - 1]; if (last && last.length >= 3 && !surnames.some((s) => s.word === last)) surnames.push({ word: last, name: t }); }
  let block = [], rowAt = out.length;
  const flush = () => {
    if (!block.length) return;
    let text = "";
    const marks = []; // [{ at, page }]
    for (const b of block) { marks.push({ at: text.length, page: b.page }); text += (text ? " " : "") + b.text; }
    block = [];
    const pageAt = (at) => { let p = marks[0].page; for (const mk of marks) { if (mk.at <= at) p = mk.page; else break; } return p; };
    const sents = sentencesOf(text);
    for (let i = 0; i < sents.length; i++) {
      const s = sents[i].text;
      const next = i + 1 < sents.length ? sents[i + 1].text : "";
      const prev = i > 0 ? sents[i - 1].text : "";
      const dates = [...new Set(findDates(s).map((d) => d.iso))];
      const refs = entryRefs(s);
      const own = feeGrounds(s);
      if (dates.length || refs.length) {
        if (!BILL_WORD_RE.test(s) && !own.length) continue;
        // Its ground may stand in the sentence after it ("Such secretarial work is not recoverable.").
        const lean = !own.length && next && !findDates(next).length && !entryRefs(next).length && feeGrounds(next).length ? next : "";
        const said = lean ? s + " " + lean : s;
        const hours = [];
        HOURS_IN_RE.lastIndex = 0;
        let m;
        while ((m = HOURS_IN_RE.exec(s))) hours.push(Number(m[1]));
        const quotes = [];
        const q = /["“]([^"”]{4,400})["”]/g;
        while ((m = q.exec(s))) quotes.push(m[1]);
        const who = surnames.filter((x) => new RegExp("(?<![A-Za-z])" + x.word.replace(/[^a-z]/g, ".") + "(?![A-Za-z])", "i").test(s));
        out.push({
          kind: "brief", page: pageAt(sents[i].start), n: null, ref: false, dates, refs,
          timekeeper: who.length === 1 ? who[0].name : "", hours, description: quotes.join(" "), text: said,
          grounds: feeGrounds(said), ask: askOf(said),
        });
        continue;
      }
      if (GENERAL_RE.test(s) && (own.length || feeGrounds(prev).length) && /reduc|cut|disallow|deduct|discount|haircut|den(?:y|ied)/i.test(s + " " + prev)) {
        const said = own.length ? s : prev + " " + s;
        out.push({ kind: "general", page: pageAt(sents[i].start), n: null, ref: false, dates: [], refs: [], timekeeper: "", hours: [], description: "", text: said, grounds: feeGrounds(said), ask: askOf(s) });
      }
    }
  };
  for (const it of items) {
    if (it.kind === "text") block.push(it);
    else flush();
  }
  flush();
  // In the document's order: a table's rows where they stand among the sentences.
  return out.map((o, i) => ({ o, i })).sort((a, b) => a.o.page - b.o.page || (a.i < rowAt) - (b.i < rowAt) || a.i - b.i).map((x) => x.o);
}

// ---- matching ---------------------------------------------------------------------

const STOP = new Set("a an and the of to for with in on at by re from regarding concerning as or is was be".split(" "));
const words = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
/** How much of `quoted`'s words `description` holds, 0 to 1 (0 where `quoted` says nothing). */
export function wordsHeld(quoted, description) {
  const q = [...new Set(words(quoted))];
  if (!q.length) return 0;
  const d = new Set(words(description));
  return q.filter((w) => d.has(w)).length / q.length;
}
const sameHours = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005;

/**
 * The entries of `entries` ([{ id, n, date, timekeeper, hours, description }])
 * each objection picks out. → { pairs: [{ objection, entry, by }], open:
 * [{ objection, why, could: [entry id] }] }, `objection` an index into
 * `objections`. An objection that names several dates or entry numbers is
 * taken a date or a number at a time.
 *
 * An entry is the objection's only where:
 *   - it names the bill's entry number, the bill prints numbers, one entry
 *     has that number, and a date the objection gives beside it is that
 *     entry's; or
 *   - it gives a date, and of the entries on that date exactly one is left
 *     once the timekeeper, the hours and the description it gives are held
 *     against them (a description fits where the entry holds six in ten of
 *     its words, and is against it where it holds fewer than three in ten).
 *     A table's row may rest on its date alone where that day has one entry;
 *     a sentence of a brief needs the timekeeper, the hours or quoted words
 *     to agree as well, since a brief names dates for other reasons.
 * `by` names what agreed.
 */
export function matchObjections(entries, objections) {
  const pairs = [], open = [];
  const numbered = entries.some((e) => e.n != null);
  const byDate = new Map();
  for (const e of entries) { if (!byDate.has(e.date)) byDate.set(e.date, []); byDate.get(e.date).push(e); }
  const ids = (list) => list.map((e) => e.id);
  (objections || []).forEach((o, oi) => {
    const fail = (why, could = []) => open.push({ objection: oi, why, could: ids(could) });
    const hit = (entry, by) => { if (!pairs.some((p) => p.objection === oi && p.entry === entry.id)) pairs.push({ objection: oi, entry: entry.id, by }); };
    const refs = o.refs || [];
    if (refs.length && (numbered || !(o.dates || []).length)) {
      if (!numbered) { fail(`It names entry ${refs.join(", ")}, and the billing records print no entry numbers.`); return; }
      for (const n of refs) {
        const got = entries.filter((e) => e.n === n);
        if (!got.length) { fail(`No entry is numbered ${n}.`); continue; }
        if (got.length > 1) { fail(`More than one entry is numbered ${n}.`, got); continue; }
        if (o.kind === "row" && o.dates.length === 1 && got[0].date !== o.dates[0]) { fail(`Entry ${n} is dated ${usDate(got[0].date)}; the objection says ${usDate(o.dates[0])}.`, got); continue; }
        hit(got[0], "entry number");
      }
      return;
    }
    if (!(o.dates || []).length) {
      if (o.kind === "row" && o.n != null) {
        const got = numbered ? entries.filter((e) => e.n === o.n) : [];
        fail(`Its row gives a number (${o.n}) and no date, and its header does not say the number is the bill's.`, got);
      } else fail("It names no entry.");
      return;
    }
    for (let date of o.dates) {
      if (date.startsWith("----")) {
        // No year given: the bill's, where only one year has that day.
        const years = [...new Set(entries.filter((e) => e.date.slice(5) === date.slice(5)).map((e) => e.date.slice(0, 4)))];
        if (years.length !== 1) { fail(years.length ? `It gives ${usDate(date)} with no year, and the bill has that day in ${years.join(" and ")}.` : `No entry is dated ${usDate(date)}.`); continue; }
        date = years[0] + date.slice(4);
      }
      let pool = byDate.get(date) || [];
      if (!pool.length) { fail(`No entry is dated ${usDate(date)}.`); continue; }
      const by = ["date"];
      if (o.timekeeper) {
        const kept = pool.filter((e) => sameTimekeeper(o.timekeeper, e.timekeeper));
        if (!kept.length) { fail(`No entry dated ${usDate(date)} is ${o.timekeeper}'s.`, pool); continue; }
        pool = kept; by.push("timekeeper");
      }
      if ((o.hours || []).length) {
        const kept = pool.filter((e) => o.hours.some((h) => sameHours(h, e.hours)));
        if (!kept.length) {
          // A sentence's hours may be a total, or the cut it asks: no entry is ruled out by them.
          if (o.kind === "row") { fail(`No entry dated ${usDate(date)}${o.timekeeper ? " by " + o.timekeeper : ""} is for ${o.hours.join(" or ")} hours.`, pool); continue; }
        } else { pool = kept; by.push("hours"); }
      }
      if (words(o.description).length >= 2) {
        const scored = pool.map((e) => ({ e, s: wordsHeld(o.description, e.description) }));
        const fits = scored.filter((x) => x.s >= 0.6);
        if (fits.length) { pool = fits.length === 1 || fits.every((x) => x.s === fits[0].s) ? fits.map((x) => x.e) : fits.filter((x) => x.s === Math.max(...fits.map((y) => y.s))).map((x) => x.e); by.push("description"); }
        else if (words(o.description).length >= 3 && scored.every((x) => x.s < 0.3)) { fail(`The work it describes is not what the ${pool.length === 1 ? "entry" : "entries"} dated ${usDate(date)}${o.timekeeper ? " by " + o.timekeeper : ""} describe${pool.length === 1 ? "s" : ""}.`, pool); continue; }
      }
      if (pool.length > 1) { fail(`${pool.length} entries dated ${usDate(date)} fit what it says.`, pool); continue; }
      if (by.length === 1 && o.kind !== "row") { fail(`It gives the date ${usDate(date)} and nothing else of the entry (no timekeeper, hours or quoted words).`, pool); continue; }
      hit(pool[0], by.length === 1 ? "date (the only entry that day)" : by.join(", "));
    }
  });
  return { pairs, open };
}

/**
 * How many of `b`'s entries `a` also holds (same date, hours and
 * description), as a share of `b`: two copies of one bill are near 1.
 */
export function overlap(a, b) {
  if (!b.length) return 0;
  const key = (e) => `${e.date}|${e.hours}|${words(e.description).join(" ")}`;
  const have = new Set(a.map(key));
  return b.filter((e) => have.has(key(e))).length / b.length;
}

const NAME_SAYS_OPPOSITION_RE = /oppos|object|response\s+to/i;
/**
 * The documents to start from, of a folder's ([{ name, entries, objections }],
 * each read by parseBilling and parseFeeObjections): { bills: [name],
 * oppositions: [name] }. The objections are the documents that hold a table
 * of them, and the ones named as an opposition or objections that hold any.
 * The bills are the other documents with three entries or more, the longest
 * first, a second copy of a bill already taken left out (overlap), so no
 * hour is counted twice.
 */
export function defaultPicks(docs) {
  const oppositions = (docs || []).filter((d) => d.objections.some((o) => o.kind === "row") || (d.objections.length && NAME_SAYS_OPPOSITION_RE.test(d.name)));
  const bills = [];
  const rest = (docs || []).filter((d) => !oppositions.includes(d) && d.entries.length >= 3).sort((a, b) => b.entries.length - a.entries.length);
  for (const d of rest) if (!bills.some((b) => overlap(b.entries, d.entries) >= 0.5)) bills.push(d);
  const inOrder = (list) => (docs || []).filter((d) => list.includes(d)).map((d) => d.name);
  return { bills: inOrder(bills), oppositions: inOrder(oppositions) };
}

/**
 * Several documents' entries and objections as one review:
 *
 *   bills        [{ name, label, entries, people }]   (parseBilling, a document each)
 *   oppositions  [{ name, label, objections }]        (parseFeeObjections)
 *
 * → { entries, objections, pairs, open, timekeepers }, the entries numbered
 * 1… in the bills' order (`id`; `doc` the bill's label), the objections
 * numbered the same way, and `timekeepers` [{ name, rate, rates }] in the
 * order the bills first name them (`rate` the one rate the entries carry,
 * null where they carry several or none).
 */
export function buildReview(bills, oppositions) {
  const entries = [], objections = [];
  for (const b of bills || []) for (const e of b.entries) entries.push({ ...e, id: entries.length + 1, doc: b.label || b.name, file: b.name });
  for (const o of oppositions || []) for (const x of o.objections) objections.push({ ...x, id: objections.length + 1, doc: o.label || o.name, file: o.name });
  const { pairs, open } = matchObjections(entries, objections);
  const timekeepers = [];
  for (const e of entries) {
    const name = e.timekeeper || NO_TIMEKEEPER;
    let t = timekeepers.find((x) => x.name === name);
    if (!t) timekeepers.push((t = { name, rate: null, rates: [] }));
    if (e.rate != null && !t.rates.includes(e.rate)) t.rates.push(e.rate);
  }
  for (const t of timekeepers) t.rate = t.rates.length === 1 ? t.rates[0] : null;
  return { entries, objections, pairs, open, timekeepers };
}
export const NO_TIMEKEEPER = "(timekeeper not read)";

/** The review in a line of figures: { entries, hours, fees, objections, matched, open, objected }. */
export function reviewCounts(review) {
  const hours = review.entries.reduce((n, e) => n + (e.hours || 0), 0);
  const fees = review.entries.reduce((n, e) => n + (e.hours != null && e.rate != null ? e.hours * e.rate : e.amount || 0), 0);
  const openSet = new Set(review.open.map((x) => x.objection));
  const matched = new Set(review.pairs.map((p) => p.objection));
  return {
    entries: review.entries.length, hours: Math.round(hours * 100) / 100, fees: Math.round(fees * 100) / 100,
    objections: review.objections.length, matched: [...matched].filter((i) => !openSet.has(i)).length, open: openSet.size,
    objected: new Set(review.pairs.map((p) => p.entry)).size,
  };
}
