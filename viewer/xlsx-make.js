// xlsx-make.js
//
// A small workbook WRITER: a new .xlsx made from rows of cells, for the one
// sheet PDF+ makes from scratch (fee-sheet.js, the attorney fees review).
// xlsx-write.js is the other thing: it edits cells of a workbook someone else
// wrote and copies the rest through.
//
// What a sheet can carry is what that review needs and no more: text, numbers
// and formulas; a handful of named styles (STYLES); column widths; a frozen
// header row; a filter over the table; and a pick-list on a range of cells.
// Text is written as inline strings (no shared-string table to keep in step),
// so a cell that starts with "=" is still text, and a formula is only ever a
// cell given as { f }. No value is stored for a formula: the workbook asks to
// be calculated when it is opened (`fullCalcOnLoad`), which Excel and
// LibreOffice both do.
//
// Pure but for the platform's CompressionStream (zip.js); tested from Node in
// test-xlsx-make.mjs, and read back there by xlsx-read.js.

import { makeZip } from "./zip.js";
import { cellRef, colLetters, escapeXmlText } from "./xlsx-write.js";

/**
 * The styles a cell can name (`s`). "input" ones are the cells the reader of
 * the sheet types into: filled, so they are seen.
 */
export const STYLES = [
  "plain", "head", "text", "date", "hours", "money", "int",
  "inputText", "inputHours", "inputMoney", "inputPercent", "inputInt",
  "bold", "boldHours", "boldMoney", "note", "title",
];
const STYLE_ID = new Map(STYLES.map((s, i) => [s, i]));

// numFmt ids: 164 date, 165 money, 166 hours, 167 percent.
const xf = ({ font = 0, fill = 0, border = 0, fmt = 0, wrap = false, v = "top", h = "" }) =>
  `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"${fmt ? ' applyNumberFormat="1"' : ""}${font ? ' applyFont="1"' : ""}${fill ? ' applyFill="1"' : ""}${border ? ' applyBorder="1"' : ""} applyAlignment="1"><alignment vertical="${v}"${h ? ` horizontal="${h}"` : ""}${wrap ? ' wrapText="1"' : ""}/></xf>`;
const XFS = {
  plain: xf({}),
  head: xf({ font: 1, fill: 2, border: 1, wrap: true, v: "center" }),
  text: xf({ border: 1, wrap: true }),
  date: xf({ border: 1, fmt: 164, h: "left" }),
  hours: xf({ border: 1, fmt: 166 }),
  money: xf({ border: 1, fmt: 165 }),
  int: xf({ border: 1, fmt: 1, h: "center" }),
  inputText: xf({ border: 1, fill: 3, wrap: true }),
  inputHours: xf({ border: 1, fill: 3, fmt: 166 }),
  inputMoney: xf({ border: 1, fill: 3, fmt: 165 }),
  inputPercent: xf({ border: 1, fill: 3, fmt: 167 }),
  inputInt: xf({ border: 1, fill: 3, fmt: 1, h: "center" }),
  bold: xf({ font: 1 }),
  boldHours: xf({ font: 1, fmt: 166 }),
  boldMoney: xf({ font: 1, fmt: 165 }),
  note: xf({ font: 2 }),
  title: xf({ font: 3 }),
};
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function stylesXml() {
  return HEAD + `<styleSheet xmlns="${NS}">`
    + '<numFmts count="4"><numFmt numFmtId="164" formatCode="mm/dd/yyyy"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="166" formatCode="0.00"/><numFmt numFmtId="167" formatCode="0%"/></numFmts>'
    + '<fonts count="4"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><i/><sz val="10"/><color rgb="FF595959"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="14"/><name val="Calibri"/><family val="2"/></font></fonts>'
    + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7E6E6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${STYLES.length}">${STYLES.map((s) => XFS[s]).join("")}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + "</styleSheet>";
}

const attr = (s) => escapeXmlText(s).replace(/"/g, "&quot;");
/** A sheet name Excel takes: none of []:*?/\, no quote at either end, 31 characters at most. */
export function sheetName(name) {
  const s = String(name || "Sheet").replace(/[\[\]:*?/\\]/g, " ").replace(/^'+|'+$/g, "").replace(/\s+/g, " ").trim().slice(0, 31);
  return s || "Sheet";
}

function cellXml(ref, cell) {
  if (cell == null || cell === "") return "";
  const c = typeof cell === "object" ? cell : { v: cell };
  const id = c.s != null ? STYLE_ID.get(c.s) : null;
  if (c.s != null && id == null) throw new Error("xlsx: no style " + c.s);
  const s = id ? ` s="${id}"` : "";
  if (c.f != null) return `<c r="${ref}"${s}><f>${escapeXmlText(String(c.f).replace(/^=/, ""))}</f></c>`;
  if (c.v == null || c.v === "") return id ? `<c r="${ref}"${s}/>` : "";
  if (typeof c.v === "number") {
    if (!isFinite(c.v)) throw new Error("xlsx: a number cell must be finite (" + ref + ")");
    return `<c r="${ref}"${s}><v>${c.v}</v></c>`;
  }
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapeXmlText(c.v)}</t></is></c>`;
}

function sheetXml(sheet, first) {
  const rows = sheet.rows || [];
  const width = rows.reduce((n, r) => Math.max(n, r ? r.length : 0), 0);
  let x = HEAD + `<worksheet xmlns="${NS}">`;
  if (rows.length && width) x += `<dimension ref="A1:${cellRef(rows.length, width - 1)}"/>`;
  x += `<sheetViews><sheetView workbookViewId="0"${first ? ' tabSelected="1"' : ""}>`;
  if (sheet.freeze) x += `<pane ySplit="${sheet.freeze}" topLeftCell="A${sheet.freeze + 1}" activePane="bottomLeft" state="frozen"/>`;
  x += '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
  if (sheet.cols && sheet.cols.length) {
    x += "<cols>" + sheet.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>";
  }
  x += "<sheetData>";
  rows.forEach((r, i) => {
    const cells = (r || []).map((c, k) => cellXml(cellRef(i + 1, k), c)).join("");
    if (cells) x += `<row r="${i + 1}">${cells}</row>`;
  });
  x += "</sheetData>";
  if (sheet.filter) x += `<autoFilter ref="${attr(sheet.filter)}"/>`;
  const lists = sheet.lists || [];
  if (lists.length) {
    x += `<dataValidations count="${lists.length}">`;
    for (const l of lists) {
      // The choices stand in the formula as one quoted, comma-separated string.
      const choices = l.choices.map((c) => String(c).replace(/[",]/g, " ")).join(",");
      x += `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${attr(l.range)}"${l.prompt ? ` promptTitle="${attr(l.title || "")}" prompt="${attr(l.prompt)}"` : ""}><formula1>&quot;${escapeXmlText(choices)}&quot;</formula1></dataValidation>`;
    }
    x += "</dataValidations>";
  }
  x += '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>';
  if (sheet.landscape) x += '<pageSetup orientation="landscape"/>';
  return x + "</worksheet>";
}

/**
 * The workbook's bytes. `sheets` is [{ name, rows, cols, freeze, filter,
 * lists, landscape }]:
 *
 *   rows     [[cell, …], …]; a cell is null, a string, a number, or
 *            { v, s } / { f, s } (`f` a formula, with or without its "=";
 *            `s` one of STYLES)
 *   cols     the columns' widths, in characters
 *   freeze   how many rows at the top stay put
 *   filter   the range the filter buttons stand over ("A1:T21")
 *   lists    [{ range, choices: [string], title, prompt }]: a pick-list
 */
export async function makeWorkbook(sheets) {
  if (!sheets || !sheets.length) throw new Error("xlsx: a workbook needs a sheet");
  const names = sheets.map((s) => sheetName(s.name));
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) throw new Error("xlsx: two sheets share a name");
  const files = [
    { name: "[Content_Types].xml", data: HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + "</Types>" },
    { name: "_rels/.rels", data: HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: "xl/workbook.xml", data: HEAD + `<workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>` + names.map((n, i) => `<sheet name="${attr(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + '</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>' },
    { name: "xl/_rels/workbook.xml.rels", data: HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: stylesXml() },
  ];
  sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s, i === 0) }));
  const blob = await makeZip(files);
  return new Uint8Array(await blob.arrayBuffer());
}

export { colLetters, cellRef };
