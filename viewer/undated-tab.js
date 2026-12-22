/**
 * The cases with no hearing date, kept in a tab of the hearings workbook of
 * their own (the owner, 2026-12-22, asked where they should go in the Excel
 * sheet: "A tab of their own"). The tab is "No hearing date", one row a
 * case under a header row:
 *
 *   Case Number | Case Name | Motion | Note | Done | eCourt
 *
 * Motion is the kind's name ("Minor's compromise", "Good faith settlement")
 * or, for an Other case, the motion as described; Done is the day it was
 * marked done, empty while it is open; eCourt the address pasted for it.
 * Case Name is what eCourt gave, written for the owner to read; it is not
 * read back (E-Court Suite reads it again).
 *
 * The header has no "Date" column, so the hearings reader (hearing-sheet.js,
 * readHearings, which wants Date and Case Name) passes the tab by.
 *
 * Pure: bytes and objects in, bytes and objects out (test-undated-cases.mjs).
 * The tab is written whole each time, so formatting the owner gives its
 * cells does not survive a write; every other part of the workbook is copied
 * through untouched (xlsx-write.js, replaceParts).
 */

import { zipEntries, readEntry, parseSharedStrings } from "./xlsx-read.js";
import { replaceParts, cellRef, escapeXmlText } from "./xlsx-write.js";
import { parseSheetCells, parseRels, relsPartOf, attrOf, serialToDate } from "./hearing-sheet.js";
import { KINDS, normCaseNumber, motionText, noteText, ecourtLink } from "./undated-cases.js";

export const TAB_NAME = "No hearing date";
export const TAB_HEADERS = ["Case Number", "Case Name", "Motion", "Note", "Done", "eCourt"];
const TAB_WIDTHS = [16, 44, 30, 50, 12, 50];
const NEW_PART = "xl/worksheets/sheetPdfPlusUndated.xml";
const NEW_RID = "rIdPdfPlusUndated";
const WS_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet";
const WS_CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml";

const dayText = (at) => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
function dayOfText(t) {
  const m = String(t || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return 0;
  const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
  return new Date(y, +m[1] - 1, +m[2]).getTime();
}
const kindOfMotion = (t) => { const k = KINDS.find((x) => x.id && x.label.toLowerCase() === String(t || "").trim().toLowerCase()); return k ? k.id : ""; };

/**
 * The tab's rows ({ caseNumber, caseName, motion, note, done, url }, newest
 * added first, as Home lists them), from `list` (undated-cases.js parseList) and each
 * case's name as eCourt gave it (`names`: caseNumber -> name).
 */
export function tabRows(list, names = new Map()) {
  // As Home lists them: the newest added first.
  return [...(list || [])].sort((a, b) => (b.added || 0) - (a.added || 0)).map((c) => ({
    caseNumber: c.caseNumber,
    caseName: names.get(c.caseNumber) || "",
    motion: c.kind ? (KINDS.find((k) => k.id === c.kind) || {}).label || "" : c.motion || "",
    note: c.note || "",
    done: c.done ? dayText(c.done) : "",
    url: c.url || "",
  }));
}
/** What the tab says, for telling whether it changed: every column but Case Name. */
export function tabKey(rows) {
  return rows ? JSON.stringify(rows.map((r) => [r.caseNumber, r.motion, r.note, r.done, r.url])) : "";
}

/** Where the tab is: { part, rid } or null. */
async function findTab(text) {
  const wb = await text("xl/workbook.xml");
  const rels = parseRels(await text("xl/_rels/workbook.xml.rels"));
  for (const m of wb.matchAll(/<sheet\s[^>]*\/?>/g)) {
    if ((attrOf(m[0], "name") || "").trim().toLowerCase() !== TAB_NAME.toLowerCase()) continue;
    const rid = attrOf(m[0], "r:id");
    let target = rid && rels.get(rid);
    if (!target) return null;
    target = target.startsWith("/") ? target.slice(1) : target.startsWith("xl/") ? target : "xl/" + target;
    return { part: target, rid };
  }
  return null;
}
const opener = (data) => {
  const entries = zipEntries(data);
  const byName = new Map(entries.map((e) => [e.name, e]));
  return async (name) => { const e = byName.get(name); return e ? readEntry(data, e) : ""; };
};

/**
 * The tab's rows ({ caseNumber, caseName, motion, note, done, url }, as
 * tabRows writes them), or null where the workbook has no such tab. Rows
 * with no case number are passed by; a case twice counts once.
 */
export async function readUndatedTab(data) {
  if (data && typeof data.arrayBuffer === "function" && !(data instanceof Uint8Array)) data = new Uint8Array(await data.arrayBuffer());
  const text = opener(data);
  const tab = await findTab(text);
  if (!tab) return null;
  const xml = await text(tab.part);
  const wb = await text("xl/workbook.xml");
  const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(wb);
  const { cells, maxRow } = parseSheetCells(xml, parseSharedStrings(await text("xl/sharedStrings.xml")), new Map());
  const val = (r, c) => { const x = cells.get(`${r},${c}`); return x ? x : null; };
  const str = (r, c) => { const x = val(r, c); return x ? String(x.v).trim() : ""; };
  // The header row: the one naming Case Number (the first 10 rows), else row 1.
  let head = 0;
  const cols = TAB_HEADERS.map((_, i) => i);
  for (let r = 0; r <= Math.min(maxRow, 9); r++) {
    const row = Array.from({ length: 20 }, (_, c) => str(r, c).toLowerCase());
    const at = row.indexOf("case number");
    if (at < 0) continue;
    head = r;
    TAB_HEADERS.forEach((h, i) => { cols[i] = row.indexOf(h.toLowerCase()); });
    break;
  }
  const out = [], seen = new Set();
  for (let r = head + 1; r <= maxRow; r++) {
    const caseNumber = normCaseNumber(str(r, cols[0]));
    if (!caseNumber || seen.has(caseNumber)) continue;
    seen.add(caseNumber);
    // Done: a day typed or kept as a date, or any word ("x", "yes") at all.
    const d = cols[4] >= 0 ? val(r, cols[4]) : null;
    let done = "";
    if (d && String(d.v).trim()) {
      const num = Number(d.v);
      done = d.t !== "s" && d.t !== "inlineStr" && d.t !== "str" && Number.isFinite(num) && num > 20000 && num < 80000 ? dayText(serialToDate(num, date1904)) : String(d.v).trim();
    }
    out.push({
      caseNumber,
      caseName: cols[1] >= 0 ? str(r, cols[1]) : "",
      motion: cols[2] >= 0 ? str(r, cols[2]) : "",
      note: cols[3] >= 0 ? noteText(str(r, cols[3])) : "",
      done,
      url: cols[5] >= 0 ? ecourtLink(str(r, cols[5])) : "",
    });
  }
  return out;
}

/**
 * The list with the tab's word taken (the owner edited it in Excel): its
 * cases in its order, each keeping what the list alone knows of it (when it
 * was added); a case the tab no longer has is gone. Done is the day in the
 * cell, the day the list had where the cell names none, else `now`.
 */
export function listFromTab(rows, list, now = Date.now(), { merge = false } = {}) {
  const had = new Map((list || []).map((c) => [c.caseNumber, c]));
  const inTab = new Set(rows.map((r) => r.caseNumber));
  // Merged (the tab met for the first time on this computer): the list's
  // own cases the tab lacks are kept too, after the tab's.
  const extra = merge ? (list || []).filter((c) => !inTab.has(c.caseNumber)) : [];
  return rows.map((r, i) => {
    const old = had.get(r.caseNumber);
    const kind = kindOfMotion(r.motion);
    const c = { caseNumber: r.caseNumber, kind, added: old ? old.added : now - i, url: r.url, done: 0 };
    if (r.done) c.done = dayOfText(r.done) || (old && old.done) || now;
    if (!kind && motionText(r.motion) && r.motion.toLowerCase() !== "other") c.motion = motionText(r.motion);
    if (r.note) c.note = r.note;
    return c;
  }).concat(extra);
}

function sheetXml(rows) {
  const cell = (r, c, t) => (t ? `<c r="${cellRef(r, c)}" t="inlineStr"><is><t xml:space="preserve">${escapeXmlText(t)}</t></is></c>` : "");
  const lines = [`<row r="1">${TAB_HEADERS.map((h, c) => cell(1, c, h)).join("")}</row>`];
  rows.forEach((x, i) => {
    const r = i + 2;
    lines.push(`<row r="${r}">${[x.caseNumber, x.caseName, x.motion, x.note, x.done, x.url].map((t, c) => cell(r, c, t)).join("")}</row>`);
  });
  const cols = TAB_WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${lines.join("")}</sheetData></worksheet>`;
}

/**
 * The workbook with the tab written as `rows` (tabRows): its part replaced
 * where the tab is there, else a new sheet added at the end of the workbook
 * (workbook.xml, its rels and [Content_Types].xml each given one line).
 */
export async function writeUndatedTab(data, rows) {
  if (data && typeof data.arrayBuffer === "function" && !(data instanceof Uint8Array)) data = new Uint8Array(await data.arrayBuffer());
  const text = opener(data);
  const xml = sheetXml(rows || []);
  const tab = await findTab(text);
  if (tab) return replaceParts(data, { [tab.part]: xml });
  let wb = await text("xl/workbook.xml");
  let rels = await text("xl/_rels/workbook.xml.rels");
  let ct = await text("[Content_Types].xml");
  if (!wb || !rels || !ct) throw new Error("xlsx: the workbook has no sheet list to add the tab to");
  const ids = [...wb.matchAll(/<sheet\s[^>]*\/?>/g)].map((m) => +attrOf(m[0], "sheetId") || 0);
  const sheetId = Math.max(0, ...ids) + 1;
  // The prefix the workbook's root gives the relationships namespace (r,
  // almost always); where the root declares none (openpyxl declares it on
  // each sheet), the new sheet declares its own.
  const root = (wb.match(/<workbook\b[^>]*>/) || [""])[0];
  const pfx = (root.match(/xmlns:(\w+)="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships"/) || [])[1];
  const sheetTag = `<sheet${pfx ? "" : ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'} name="${escapeXmlText(TAB_NAME)}" sheetId="${sheetId}" ${pfx || "r"}:id="${NEW_RID}"/>`;
  if (/<\/sheets>/.test(wb)) wb = wb.replace(/<\/sheets>/, sheetTag + "</sheets>");
  else throw new Error("xlsx: the workbook has no sheet list to add the tab to");
  rels = rels.replace(/<\/Relationships>/, `<Relationship Id="${NEW_RID}" Type="${WS_TYPE}" Target="worksheets/sheetPdfPlusUndated.xml"/></Relationships>`);
  ct = ct.replace(/<\/Types>/, `<Override PartName="/${NEW_PART}" ContentType="${WS_CT}"/></Types>`);
  return replaceParts(data, { "xl/workbook.xml": wb, "xl/_rels/workbook.xml.rels": rels, "[Content_Types].xml": ct }, { add: { [NEW_PART]: xml } });
}

/**
 * What to do at a look: { adopt, write }. `tab` the tab's rows (null where
 * there is none), `mine` the list's rows (tabRows), `said` the tabKey last
 * written or read. The tab changed in Excel and the list did not: adopt it.
 * The list changed (or there is no tab yet and there are cases): write it.
 * Both changed: the list's is written (a case added or marked in PDF+ is not
 * lost; an edit made in Excel at the same time is). A tab met with nothing
 * said yet (a first look on this computer, or a workbook made elsewhere) is
 * merged: its rows, then the list's own cases it lacks (`merge`).
 */
export function tabPlan(tab, mine, said) {
  const tk = tabKey(tab), mk = tabKey(mine);
  if (!tab) return { adopt: false, write: mine.length > 0 };
  if (!said && tk !== mk) return { adopt: true, merge: true, write: false };
  if (tk === mk) return { adopt: false, write: JSON.stringify(tab.map((r) => r.caseName)) !== JSON.stringify(mine.map((r) => r.caseName)) && mine.some((r) => r.caseName) };
  if (mk === said) return { adopt: true, write: false };
  return { adopt: false, write: true };
}
