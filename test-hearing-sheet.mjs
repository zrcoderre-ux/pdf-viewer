// Tests for Home's Hearings list (viewer/hearing-sheet.js): the owner's
// hearings workbook read for its Date, Motion Type, Case Name and Date
// Submitted columns, the green (done) and red (off calendar) marks off each
// row's fill, the eCourt link off the case name's hyperlink, and each hearing
// matched to its case folder by case number (or, without one, by name).
//
// Run: node test-hearing-sheet.mjs   (from the repo root)
//
// The browser part (Home's list in the site pwa/build-site.sh assembles, over
// an OPFS stand-in for Downloads) needs Playwright (/opt/node-tools), Chromium
// (/opt/pw-browsers/chromium) and a free port in 8130-8199, and is skipped
// where any is missing. Every name and number in it is invented.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as caseLib from "./viewer/case-folders.js";
import { scheduleFor } from "./viewer/deadlines.js";
import { removeCalendarRow } from "./viewer/calendar-sync.js";
import { makeZip } from "./viewer/zip.js";
import { zipEntries, readEntry } from "./viewer/xlsx-read.js";
import {
  readHearings, parseStyles, caseNumbersIn, caseNumberOfUrl, markOfColor, serialToDate, textToDate, headerColumns,
  hyperlinkOfFormula, dateNote, namesMatch, parseBriefing, briefingFor, briefingChips, otherMotions, otherMotionsChip, BRIEFING_FILE, parseBriefingFile, refreshText, markHearing, looseFileCounts, placeMatches, findPlace, placeText, placeStale, PLACE_STALE_MS, upcoming, dayText, daysAway, daysAwayText, shortDate, dayLongText, dayRelText, hearingForPlace, nameWords,
  fillEcourtLinks, ecourtUrlOf, briefingsFor, motionTag, caseWindowUrl, caseWindowKey,
  pdfCountAt, logPdfCount, newPostings, newFilingFlag, homeKeyAction, hearingToWork, HOME_KEYS, caseSearch,
  emailSubject, readiness, openHearings, noBriefingExpected, courtDaysTo, goalDay, goalText, courtDayGap, parseNoBriefing, setNoBriefingPhrases, NO_BRIEFING_DEFAULT,
} from "./viewer/hearing-sheet.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
  }
}
const day = (y, m, d) => new Date(y, m - 1, d).getTime();
const NOW = new Date(2026, 10, 18, 10, 0).getTime();

console.log("1. case numbers");
check("year-first and legacy", caseNumbersIn("25STCV12345 ACME v. Roe; BC654321"), ["25STCV12345", "BC654321"]);
check("spaced and dashed, lower case", caseNumbersIn("Doe 25 stcv 12345 / 24-STLC-01234"), ["25STCV12345", "24STLC01234"]);
check("not inside a longer word", caseNumbersIn("X25STCV12345Y"), []);
check("off an eCourt link", caseNumberOfUrl("https://civil.lacourt.org/ecourt/ecms/case?id=99&caseNumber=25STCV12345"), "25STCV12345");
check("a link with no number", caseNumberOfUrl("https://civil.lacourt.org/ecourt/ecms/case?id=99"), "");

console.log("2. the marks");
check("Excel's Good fill is done", markOfColor("FFC6EFCE"), "done");
check("standard green is done", markOfColor("FF00B050"), "done");
check("light green is done", markOfColor("FF92D050"), "done");
check("red is off", markOfColor("FFFF0000"), "off");
check("Excel's Bad fill is off", markOfColor("FFFFC7CE"), "off");
check("yellow is neither", markOfColor("FFFFFF00"), "");
check("orange is neither", markOfColor("FFFFC000"), "");
check("grey is neither", markOfColor("FFD9D9D9"), "");
check("white is neither", markOfColor("FFFFFFFF"), "");
check("theme green lightened 60% is still done", markOfColor("70AD47", 0.5999938962981048), "done");

console.log("3. dates and headers");
check("serial 46346 is Nov 20, 2026", serialToDate(46346), day(2026, 11, 20));
check("the 1904 system", serialToDate(44884, true), day(2026, 11, 20));
check("11/20/2026", textToDate("11/20/2026", NOW), day(2026, 11, 20));
check("11/20/26", textToDate("11/20/26", NOW), day(2026, 11, 20));
check("1/8 with no year, in November, is next January", textToDate("1/8", NOW), day(2027, 1, 8));
check("Friday, November 20, 2026", textToDate("Friday, November 20, 2026", NOW), day(2026, 11, 20));
check("not a date", textToDate("TBD", NOW), 0);
check("the four columns", headerColumns(["Date", "Motion Type", "Case Name", "Date Submitted"]), { date: 0, motion: 1, caseName: 2, submitted: 3 });
check("in another order, with a blank first", headerColumns(["", "Case Name", "Date", "Motion", "Submitted"]), { date: 2, motion: 3, caseName: 1, submitted: 4 });
check("HYPERLINK formula", hyperlinkOfFormula('HYPERLINK("https://civil.lacourt.org/ecourt/ecms/case?id=7","Doe")'), "https://civil.lacourt.org/ecourt/ecms/case?id=7");

console.log("4. a workbook");
const shared = ["Hearings", "Date", "Motion Type", "Case Name", "Date Submitted",
  "Demurrer", "25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE",
  "MSJ", "24STCV00777 Doe v. Globex", "Motion to Compel", "Jane Doe v. Initech Corp.",
  "Motion to Strike", "23STCV04444 Roe v. Umbrella", "Fee Motion", "BC654321 Smith v. Wayne", "11/25/2026", "TBD",
  "Check POS", "20STCV02020 Note v. Case", "Continued to 12/4/2026", "21STCV03030 Moved v. Later"];
const si = shared.map((s) => `<si><t>${s.replace(/&/g, "&amp;")}</t></si>`).join("");
// Fills: 0 none, 1 gray125, 2 Good green (rgb), 3 red (rgb), 4 theme accent6 tinted, 5 yellow.
// cellXfs: 0 default, 1 date (14), 2 green, 3 red, 4 theme green, 5 green date, 6 yellow.
const styles = `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor theme="9" tint="0.59999389629810485"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill></fills>
<cellXfs count="7"><xf numFmtId="0" fillId="0"/><xf numFmtId="14" fillId="0" applyNumberFormat="1"/><xf numFmtId="0" fillId="2"/>
<xf numFmtId="0" fillId="3"/><xf numFmtId="0" fillId="4"/><xf numFmtId="14" fillId="2"/><xf numFmtId="0" fillId="5"/></cellXfs></styleSheet>`;
const c = (ref, v, { s = 0, t = null, f = null } = {}) =>
  `<c r="${ref}"${s ? ` s="${s}"` : ""}${t ? ` t="${t}"` : ""}>${f ? `<f>${f}</f>` : ""}<v>${v}</v></c>`;
const S = (i) => shared.indexOf(i);
const sheet1 = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>
<row r="1">${c("A1", S("Hearings"), { t: "s" })}</row>
<row r="2">${c("A2", S("Date"), { t: "s" })}${c("B2", S("Motion Type"), { t: "s" })}${c("C2", S("Case Name"), { t: "s" })}${c("D2", S("Date Submitted"), { t: "s" })}</row>
<row r="3">${c("A3", 46346, { s: 1 })}${c("B3", S("Demurrer"), { t: "s" })}${c("C3", S("25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE"), { t: "s" })}</row>
<row r="4">${c("B4", S("MSJ"), { t: "s" })}${c("C4", S("24STCV00777 Doe v. Globex"), { t: "s", s: 2 })}${c("D4", 46338, { s: 5 })}</row>
<row r="5">${c("A5", 46347, { s: 1 })}${c("B5", S("Motion to Compel"), { t: "s" })}<c r="C5" t="str"><f>HYPERLINK("https://civil.lacourt.org/ecourt/ecms/case?id=555&amp;caseNumber=26STCV09999","Jane Doe v. Initech Corp.")</f><v>Jane Doe v. Initech Corp.</v></c></row>
<row r="6">${c("A6", 46348, { s: 3 })}${c("B6", S("Motion to Strike"), { t: "s", s: 3 })}${c("C6", S("23STCV04444 Roe v. Umbrella"), { t: "s", s: 3 })}</row>
<row r="7" s="4" customFormat="1">${c("A7", S("11/25/2026"), { t: "s" })}${c("B7", S("Fee Motion"), { t: "s" })}${c("C7", S("BC654321 Smith v. Wayne"), { t: "s" })}</row>
<row r="8">${c("A8", 46300, { s: 1 })}${c("B8", S("Demurrer"), { t: "s", s: 6 })}${c("C8", S("Jane Doe v. Initech Corp."), { t: "s" })}</row>
<row r="9">${c("A9", S("Check POS"), { t: "s" })}${c("B9", S("MSJ"), { t: "s" })}${c("C9", S("20STCV02020 Note v. Case"), { t: "s" })}</row>
<row r="10">${c("A10", S("Continued to 12/4/2026"), { t: "s" })}${c("B10", S("Demurrer"), { t: "s" })}${c("C10", S("21STCV03030 Moved v. Later"), { t: "s" })}</row>
</sheetData><hyperlinks><hyperlink ref="C3" r:id="rId1"/><hyperlink ref="C4" r:id="rId2"/></hyperlinks></worksheet>`;
const sheet1Rels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://civil.lacourt.org/ecourt/ecms/case?id=111" TargetMode="External"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://civil.lacourt.org/ecourt/ecms/case?id=222" TargetMode="External"/></Relationships>`;
const sheet2 = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1">${c("A1", S("Date"), { t: "s" })}${c("B1", S("Case Name"), { t: "s" })}</row>
<row r="2">${c("A2", 46346, { s: 1 })}${c("B2", S("23STCV04444 Roe v. Umbrella"), { t: "s" })}</row></sheetData></worksheet>`;
const workbook = `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><sheets>
<sheet name="Calendar" sheetId="1" r:id="rId1"/><sheet name="Old" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>`;
const wbRels = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="x/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="x/styles" Target="styles.xml"/></Relationships>`;
const bytes = await makeZip([
  { name: "xl/workbook.xml", data: workbook },
  { name: "xl/_rels/workbook.xml.rels", data: wbRels },
  { name: "xl/sharedStrings.xml", data: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${si}</sst>` },
  { name: "xl/styles.xml", data: styles },
  { name: "xl/worksheets/sheet1.xml", data: sheet1 },
  { name: "xl/worksheets/_rels/sheet1.xml.rels", data: sheet1Rels },
  { name: "xl/worksheets/sheet2.xml", data: sheet2 },
]);
const { hearings, sheets } = await readHearings(bytes, NOW);
check("the visible sheet only", sheets, ["Calendar"]);
check("eight hearings under the header", hearings.length, 8);
const h = (row) => hearings.find((x) => x.row === row);
check("row 3: date, motion, number, link, no mark", (({ date, motion, caseNumber, url, mark }) => ({ date, motion, caseNumber, url, mark }))(h(3)),
  { date: day(2026, 11, 20), motion: "Demurrer", caseNumber: "25STCV12345", url: "https://civil.lacourt.org/ecourt/ecms/case?id=111", mark: "" });
check("row 4: the date above it, submitted, green", (({ date, submitted, mark, url }) => ({ date, submitted, mark, url }))(h(4)),
  { date: day(2026, 11, 20), submitted: day(2026, 11, 12), mark: "done", url: "https://civil.lacourt.org/ecourt/ecms/case?id=222" });
check("row 5: the HYPERLINK formula's link and its caseNumber", [h(5).url, h(5).caseNumber],
  ["https://civil.lacourt.org/ecourt/ecms/case?id=555&caseNumber=26STCV09999", "26STCV09999"]);
check("row 6: red is off", h(6).mark, "off");
check("row 7: the row's own theme-green fill, a date typed as text", [h(7).mark, h(7).date, h(7).caseNumber], ["done", day(2026, 11, 25), "BC654321"]);
check("row 8: a yellow cell is no mark", h(8).mark, "");
check("row 9: words in the Date cell are a note; the date is the one above", [h(9).note, h(9).date], ["Check POS", h(8).date]);
check("row 10: a note naming a date keeps it", [h(10).note, h(10).date], ["Continued to 12/4/2026", day(2026, 12, 4)]);
check("a plain date is no note", [h(3).note, h(7).note], ["", ""]);
check("dates in words are no note", ["Fri, Nov 20, 2026", "November 20th", "11/20", "TBD", "Check POS 11/20"].map(dateNote), ["", "", "", "TBD", "Check POS 11/20"]);

{
  // The owner (2026-12-18): a band at the foot of Home read "4785 · all 4
  // done". A number no date could be is no date, and the rows under it with
  // none of their own stay with it.
  const odd = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1">${c("A1", S("Date"), { t: "s" })}${c("B1", S("Case Name"), { t: "s" })}</row>
<row r="2">${c("A2", 46346, { s: 1 })}${c("B2", S("23STCV04444 Roe v. Umbrella"), { t: "s" })}</row>
<row r="3">${c("A3", 4785, { s: 2 })}${c("B3", S("Jane Doe v. Initech Corp."), { t: "s", s: 2 })}</row>
<row r="4">${c("B4", S("BC654321 Smith v. Wayne"), { t: "s", s: 2 })}</row></sheetData></worksheet>`;
  const b = await makeZip([
    { name: "xl/workbook.xml", data: workbook.replace(/<sheet name="Old"[^>]*\/>/, "") },
    { name: "xl/_rels/workbook.xml.rels", data: wbRels },
    { name: "xl/sharedStrings.xml", data: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${si}</sst>` },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: odd },
  ]);
  const hs = (await readHearings(b, NOW)).hearings;
  check("a number no date could be: No date, the number kept, no note", hs.map((x) => [x.row, x.date, x.dateText, x.dateCell, x.note]),
    [[2, day(2026, 11, 20), "", "", ""], [3, 0, "No date", "4785", ""], [4, 0, "No date", "4785", ""]]);
  const dated = odd.replace(`${c("A3", 4785, { s: 2 })}`, `${c("A3", 4785, { s: 5 })}`);
  const b2 = await makeZip([
    { name: "xl/workbook.xml", data: workbook.replace(/<sheet name="Old"[^>]*\/>/, "") },
    { name: "xl/_rels/workbook.xml.rels", data: wbRels },
    { name: "xl/sharedStrings.xml", data: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${si}</sst>` },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: dated },
  ]);
  const h3 = (await readHearings(b2, NOW)).hearings.find((x) => x.row === 3);
  check("styled as a date: the date Excel shows, 1913", [h3.dateText, h3.dateCell], ["No date", "Wednesday, February 5, 1913"]);
}

console.log("4b. Done, Off calendar and On calendar, written into the sheet");
/** Each cell's mark in a row of sheet 1, by column letter: { A: "done" | "off" | "", … }. */
async function cellMarks(b, rowN) {
  const u8 = b instanceof Uint8Array ? b : new Uint8Array(await b.arrayBuffer());
  const ents = zipEntries(u8);
  const part = async (n) => readEntry(u8, ents.find((e) => e.name === n));
  const st = parseStyles(await part("xl/styles.xml"));
  const row = new RegExp(`<row r="${rowN}"[^>]*>([\\s\\S]*?)</row>`).exec(await part("xl/worksheets/sheet1.xml"))[1];
  const out = {};
  for (const m of row.matchAll(/<c r="([A-Z]+)\d+"(?:[^>]*?\ss="(\d+)")?/g)) {
    const f = st[Number(m[2] || 0)] && st[Number(m[2] || 0)].fill;
    out[m[1]] = f ? markOfColor(f.hex, f.tint) : "";
  }
  return out;
}
const after = async (b) => (await readHearings(b, NOW)).hearings;
const at = (list, row) => list.find((x) => x.row === row);
const offBytes = await markHearing(bytes, h(3), "off");
let list = await after(offBytes);
check("Off calendar: the row reads as off", at(list, 3).mark, "off");
check("…its date still a date, its link still its link", [at(list, 3).date, at(list, 3).url], [h(3).date, h(3).url]);
check("…no other row changed", list.filter((x) => x.row !== 3).map((x) => x.mark), hearings.filter((x) => x.row !== 3).map((x) => x.mark));
const onBytes = await markHearing(offBytes, at(list, 3), "");
list = await after(onBytes);
check("On calendar: the red is off again", at(list, 3).mark, "");
check("…and the date is still a date", at(list, 3).date, h(3).date);
list = await after(await markHearing(bytes, h(6), ""));
check("On calendar on a row marked red by hand", at(list, 6).mark, "");
list = await after(await markHearing(bytes, h(4), "off"));
check("Off calendar over a green row", at(list, 4).mark, "off");
// The owner: Done turns "the hearing type and case name cells green"; Off calendar "only those cells red".
check("Off calendar: the Motion Type and Case Name cells only", await cellMarks(offBytes, 3), { A: "", B: "off", C: "off" });
const doneBytes = await markHearing(bytes, h(3), "done");
check("Done: the Motion Type and Case Name cells green, and only they", await cellMarks(doneBytes, 3), { A: "", B: "done", C: "done" });
check("…the row reads as done, its date still a date", [at(await after(doneBytes), 3).mark, at(await after(doneBytes), 3).date], ["done", h(3).date]);
check("Done over Off calendar: green where it was red", await cellMarks(await markHearing(offBytes, h(3), "done"), 3), { A: "", B: "done", C: "done" });
check("Not done: the green off again", await cellMarks(await markHearing(doneBytes, h(3), ""), 3), { A: "", B: "", C: "" });
check("Off calendar over a row green by hand: the green elsewhere in the row taken off", await cellMarks(await markHearing(bytes, h(4), "off"), 4), { B: "off", C: "off", D: "" });
list = await after(await markHearing(bytes, h(8), "off"));
check("Off calendar on a row with a yellow highlight", at(list, 8).mark, "off");
const yellowBack = await after(await markHearing(await markHearing(bytes, h(8), "off"), h(8), ""));
check("…On calendar again leaves the yellow motion cell as it was", at(yellowBack, 8).mark, "");
list = await after(await markHearing(bytes, h(7), "off"));
check("Off calendar on a row styled green as a whole", at(list, 7).mark, "off");
let moved = null;
try { await markHearing(bytes, { ...h(3), caseName: "Nobody v. Nothing" }, "off"); } catch (e) { moved = e.message; }
check("a row no longer in the sheet is refused", moved, "the row for Nobody v. Nothing is no longer in the sheet");
check("a row found by its case and date where it moved", (await after(await markHearing(bytes, { ...h(5), row: 99 }, "off"))).find((x) => x.row === 5).mark, "off");
// A workbook with no red anywhere gets one added.
const noRed = await makeZip([
  { name: "xl/workbook.xml", data: workbook.replace('<sheet name="Old" sheetId="2" state="hidden" r:id="rId2"/>', "") },
  { name: "xl/_rels/workbook.xml.rels", data: wbRels },
  { name: "xl/sharedStrings.xml", data: `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${si}</sst>` },
  { name: "xl/styles.xml", data: styles.replace('<fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FF0000FF"/></patternFill></fill>') },
  { name: "xl/worksheets/sheet1.xml", data: sheet1 },
  { name: "xl/worksheets/_rels/sheet1.xml.rels", data: sheet1Rels },
]);
const noRedOff = await markHearing(noRed, (await after(noRed)).find((x) => x.row === 3), "off");
check("a sheet with no red of its own gets one", at(await after(noRedOff), 3).mark, "off");

console.log("5. matching a hearing to its folder");
check("a folder named by its number", placeMatches(h(3), { name: "25STCV12345 ACME v Roe" }), true);
check("a folder named another number", placeMatches(h(3), { name: "25STCV12346 ACME v Roe" }), false);
check("a folder whose Register of Actions carries the number", placeMatches(h(3), { name: "ACME demurrer", numbers: ["25STCV12345"] }), true);
const noNum = { caseName: "Jane Doe v. Initech Corp.", caseNumber: "" };
check("no number: the folder's words in the case name", placeMatches(noNum, { name: "Doe Initech" }), true);
check("…one word is not enough", placeMatches(noNum, { name: "Doe" }), false);
check("…a word the case name lacks", placeMatches(noNum, { name: "Doe Globex" }), false);
check("…a folder with a number the sheet does not give: by its words", placeMatches(noNum, { name: "24STCV00777 Doe Initech" }), true);
// On 0.2.88 a folder named for its parties matched no hearing that had a number.
check("a hearing with a number, a folder named for its parties", placeMatches(h(3), { name: "ACME v Roe" }), true);
check("…a folder named for one party and the motion", placeMatches(h(3), { name: "ACME Demurrer" }), true);
check("…another case's party with the motion is not it", placeMatches(h(3), { name: "Globex Demurrer" }), false);
check("…nor a folder carrying another case's number, whatever its words", placeMatches(h(3), { name: "25STCV99999 ACME v Roe" }), false);
check("…nor a short word alone", placeMatches({ caseName: "Roe v. Doe", motion: "", caseNumber: "25STCV12345" }, { name: "Roe" }), false);
check("…nor a loose Register of Actions for a case the sheet numbers not", placeMatches(noNum, { name: "Register of Actions 24STCV00777.pdf" }), false);
// The ruling email's subject, copied on Done (the owner, 2026-12-22).
{
  const at = new Date(2026, 6, 10).getTime();
  check("subject: the owner's example", emailSubject({ date: at, caseNumber: "39STCV16494", caseName: "Isley Colfax Radley vs Forsythe Thorne, et al.", motion: "Motion to Set Aside/Vacate Dismissal" }),
    "7/10/2026 - 39STCV16494 - ISLEY COLFAX RADLEY VS FORSYTHE THORNE - MOTION TO SET ASIDE/VACATE DISMISSAL");
  check("subject: the number the case name leads with is not repeated, v. is VS", emailSubject({ date: at, caseNumber: "BC654321", caseName: "BC654321 Smith v. Wayne et al", motion: "Hearing on Demurrer" }),
    "7/10/2026 - BC654321 - SMITH VS WAYNE - DEMURRER");
  check("subject: an initial V is not VS", emailSubject({ date: at, caseNumber: "25STCV12345", caseName: "Ann V Roe vs. Globex", motion: "MSJ" }),
    "7/10/2026 - 25STCV12345 - ANN V ROE VS GLOBEX - MSJ");
  check("subject: a case with no hearing date starts at its number", emailSubject({ undated: {}, named: true, date: 0, caseNumber: "26STCP00011", caseName: "In re Jane Doe", motion: "Minor's compromise" }),
    "26STCP00011 - IN RE JANE DOE - MINOR'S COMPROMISE");
  check("subject: …and with no name read, nor a motion, its number alone", emailSubject({ undated: {}, named: false, date: 0, caseNumber: "26STCP00011", caseName: "Looking it up on eCourt…", motion: "Other" }), "26STCP00011");
}
check("filler words left out", nameWords("ACME HOLDINGS, LP, et al. vs TAYLOR ROE 25STCV12345"), ["acme", "holdings", "taylor", "roe"]);
const places = [
  { name: "25STCV12345.zip", kind: "zip" },
  { name: "Register of Actions 25STCV12345.pdf", kind: "file" },
  { name: "25STCV12345 ACME", kind: "folder" },
];
check("a folder ahead of a zip and loose files", findPlace(h(3), places).kind, "folder");
check("a zip ahead of loose files", findPlace(h(3), places.slice(0, 2)).kind, "zip");
check("none", findPlace(h(6), places), null);
const DAY = 86400000;
// A folder left from an earlier motion in the same case (the owner, 2026-12-02).
{
  const nowS = new Date(2026, 11, 2, 18).getTime();
  const next = { caseName: "ACME v. Roe", caseNumber: "25STCV12345", date: new Date(2026, 11, 10).getTime() };
  check("a folder last written in March is no place of a December hearing", placeStale(next, new Date(2026, 2, 12).getTime(), nowS), true);
  check("…one written last week is", placeStale(next, nowS - 7 * DAY, nowS), false);
  check("…59 days back still is", placeStale(next, nowS - 59 * DAY, nowS), false);
  check("…61 days back is not", placeStale(next, nowS - 61 * DAY, nowS), true);
  check("…no time read says nothing", placeStale(next, 0, nowS), false);
  const past = { ...next, date: nowS - 30 * DAY };
  check("a past hearing is measured from its own day", placeStale(past, nowS - 80 * DAY, nowS), false);
  check("…and a folder two months before it is not its", placeStale(past, nowS - 95 * DAY, nowS), true);
  check("the window is 60 days", PLACE_STALE_MS, 60 * DAY);
  const said = placeText(null, { name: "ACME v Roe", at: new Date(2026, 2, 12).getTime() });
  check("the older folder is named on the hover", said.text === "Not downloaded" && said.title.includes("ACME v Roe") && said.title.includes("earlier motion"), true);
}
check("an Order Template Input sheet from today counts", looseFileCounts("Order_Template_Input_25STCV12345.xlsx", NOW - 3600000, NOW), true);
check("…one two days old still does", looseFileCounts("Order_Template_Input_25STCV12345 (1).xlsx", NOW - 2 * DAY, NOW), true);
check("…one older is left over from an earlier motion in the case", looseFileCounts("Order_Template_Input_25STCV12345.xlsx", NOW - 2 * DAY - 60000, NOW), false);
check("…as is one whose time could not be read", looseFileCounts("Order_Template_Input_25STCV12345.xlsx", 0, NOW), false);
check("any other loose file counts, however old", looseFileCounts("Register of Actions 25STCV12345.pdf", NOW - 30 * DAY, NOW), true);
check("said: not downloaded", placeText(null).text, "Not downloaded");
check("said: downloaded", [placeText({ name: "x", kind: "folder" }).text, placeText({ name: "x", kind: "folder" }).tone], ["Downloaded", "ok"]);

console.log("5b. the briefing E-Court Suite reports");
const bday = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const slot = (state, note = "", extra = {}) => ({ due: day(2026, 11, 1), filed: state === "filed" || state === "late" ? day(2026, 11, 2) : null, state, note, manual: false, ...extra });
const entries = parseBriefing(JSON.stringify({ version: 1, entries: [
  { caseNumber: "25STCV12345", day: bday(2026, 11, 20), motionType: "Demurrer", kind: "motion", motion: slot("filed"), opp: slot("late"), reply: slot("missing", "Not Filed"), at: 1 },
  { caseNumber: "25STCV12345", day: bday(2026, 11, 20), motionType: "Motion to Strike", kind: "motion", motion: slot("filed"), opp: slot("pending"), reply: slot("pending"), at: 2 },
  { caseNumber: "23STCV04444", day: bday(2026, 11, 22), motionType: "OSC Re: Default Judgment", kind: "osc", osc: { text: "⚠ Default Not Entered", state: "warn" }, at: 3 },
  { caseNumber: "bad" }, { day: "2026-11-20" },
] }));
check("the file's entries, the malformed left out", entries.length, 3);
check("not that file: none", [parseBriefing("not json"), parseBriefing("{}")], [[], []]);
check("a hearing's entry by case and day", briefingFor({ caseNumber: "23STCV04444", date: day(2026, 11, 22) }, entries).kind, "osc");
check("two motions that day: the one its Motion Type names", [briefingFor({ caseNumber: "25STCV12345", date: day(2026, 11, 20), motion: "Demurrer" }, entries).motionType, briefingFor({ caseNumber: "25STCV12345", date: day(2026, 11, 20), motion: "Motion to Strike Portions" }, entries).motionType], ["Demurrer", "Motion to Strike"]);
check("…another day, or no case number: none", [briefingFor({ caseNumber: "25STCV12345", date: day(2026, 11, 21) }, entries), briefingFor({ caseNumber: "", date: day(2026, 11, 20) }, entries)], [null, null]);
const chips = briefingChips(entries[0]);
check("chips as the case page colours them", chips.map((c) => [c.label, c.state, c.mark]), [["Mot", "filed", "✓"], ["Opp", "late", "!"], ["Rep", "missing", "✗"]]);
check("…each with its due date to show under it", chips.map((c) => c.due), ["Due 11/1", "Due 11/1", "Due 11/1"]);
check("…none where the file gives none; an OSC has none", [briefingChips({ kind: "motion", motion: slot("filed", "", { due: null }) })[0].due, briefingChips(entries[2])[0].due], ["", undefined]);
check("…each one's hover says what and when", [chips[1].title, chips[2].title], ["Opposition: filed late, due 11/1, filed 11/2, 1 court day late", "Reply: not filed, due 11/1"]);
check("not posted yet is unsure, not missing", briefingChips({ kind: "motion", opp: slot("filed"), reply: slot("pending", "Not Posted Yet") }).map((c) => [c.state, c.mark]), [["filed", "✓"], ["unposted", "?"]]);
{
  // The owner, 2026-11-26: no opposition on file, no reply expected, on any motion.
  const rep = (opp, reply) => briefingChips({ kind: "motion", motionType: "Motion to Compel", motion: slot("filed"), opp, reply }).map((c) => c.label);
  check("no opposition filed: no Rep chip for a reply past its date", [rep(slot("missing", "Not Filed"), slot("missing", "Not Filed")), rep(slot("missing"), slot("pending", "Not Posted Yet")), rep(null, slot("missing", "Not Filed")), rep(slot("pending", "Not Posted Yet"), slot("missing"))], [["Mot", "Opp"], ["Mot", "Opp"], ["Mot"], ["Mot", "Opp"]]);
  check("…a reply not yet due keeps its plain chip", rep(slot("pending"), slot("pending")), ["Mot", "Opp", "Rep"]);
  check("…and a reply actually filed still shows", rep(slot("missing", "Not Filed"), slot("filed")), ["Mot", "Opp", "Rep"]);
  check("…once the opposition is filed, a missing reply is flagged again", [rep(slot("filed"), slot("missing", "Not Filed")), rep(slot("late"), slot("missing", "Not Filed"))], [["Mot", "Opp", "Rep"], ["Mot", "Opp", "Rep"]]);
}
check("timely only if served personally", briefingChips({ kind: "motion", motion: slot("personal") })[0].state, "personal");
check("a paper picked by hand says so", briefingChips({ kind: "motion", opp: slot("filed", "", { manual: true }) })[0].title.endsWith("(picked by hand in E-Court Suite)"), true);
{
  // The owner, 2026-11-25: a minor's compromise petition expects no opposition.
  const mc = (opp, motionType = "Petition to Confirm Minor's Compromise") => briefingChips({ kind: "motion", motionType, motion: slot("filed"), opp, reply: slot("missing", "Not Filed") }).map((c) => c.label);
  check("a minor's compromise: no Opp or Rep chip with no opposition filed", [mc(slot("missing", "Not Filed")), mc(slot("pending")), mc(null), mc(slot("missing"), "PetitiontoApproveCompromiseofDisputedClaimforMinororPersonwithaDisability")], [["Mot"], ["Mot"], ["Mot"], ["Mot"]]);
  check("…but both once an opposition is on file", mc(slot("filed")), ["Mot", "Opp", "Rep"]);
  check("…and an ordinary motion, or a 998 offer to compromise, keeps its Opp (no Rep with no opposition filed)", [mc(slot("missing"), "Motion to Compel"), mc(slot("missing"), "Motion to Tax Costs re Offer to Compromise")], [["Mot", "Opp"], ["Mot", "Opp"]]);
}
{
  // The other motions set in the case (E-Court Suite's otherMotions), synthetic.
  const om = [{ caption: "Motion for Summary Judgment", day: "3/4/27", iso: "2027-03-04" }, { caption: "Motion to Compel Further Responses to Form Interrogatories, Set One", day: "1/12/27", iso: "2027-01-12" }, { caption: "Demurrer", day: "12/1/26", iso: "2026-12-01" }];
  const row = [{ day: "2026-12-16", otherMotions: om }, { day: "2026-12-16", otherMotions: om.concat([{ caption: "Motion to  Strike", iso: "2026-12-16" }, { caption: "OSC Re: Default Judgment", iso: "2026-12-30" }]) }];
  const list = otherMotions(row, "2026-12-14");
  check("other motions set in the case: soonest first, once each, none past or on the row's own day", list.map((m) => [m.day, m.caption]), [["12/30", "OSC Re: Default Judgment"], ["1/12/27", "Motion to Compel Further Responses to Form Interrogatories, Set One"], ["3/4/27", "Motion for Summary Judgment"]]);
  check("…several are counted on the chip and listed on its hover", [otherMotionsChip(list).text, otherMotionsChip(list).title.split("\n").length], ["Also set: 3 motions", 4]);
  check("…one is named, cut where long", [otherMotionsChip(list.slice(0, 1)).text, otherMotionsChip(list.slice(1, 2)).text], ["Also set: OSC Re: Default Judgment 12/30", "Also set: Motion to Compel Further Response… 1/12/27"]);
  check("…none, or an entry from before E-Court Suite listed them: no chip", [otherMotionsChip(otherMotions([{ day: "2026-12-16", otherMotions: [] }], "2026-12-14")), otherMotionsChip(otherMotions([{ day: "2026-12-16" }], "2026-12-14"))], [null, null]);
}
check("an OSC is one chip", briefingChips(entries[2]).map((c) => [c.label, c.state, c.mark]), [["Defaults", "missing", "!"]]);
check("an OSC with only Does left is amber, not red", briefingChips({ kind: "osc", osc: { text: "ⓘ Only Does not dismissed: Does 1 through 20", state: "note" } }).map((c) => [c.label, c.state, c.mark, c.title]), [["Defaults", "personal", "!", "ⓘ Only Does not dismissed: Does 1 through 20"]]);
{
  const dcOsc = briefingChips({ kind: "osc", osc: { text: "⚠ Default Not Entered", state: "warn" }, defaultConflict: { label: "Motion to Vacate Default", day: "12/14/26", iso: "2026-12-14", caption: "Motion to Set Aside/Vacate Default" } });
  check("an OSC with a motion to vacate set adds a red Vacate chip, its date under it", dcOsc.map((c) => [c.label, c.state, c.mark, c.due || ""]), [["Defaults", "missing", "!", ""], ["Vacate", "missing", "!", "Set 12/14"]]);
  check("…its hover names the motion", dcOsc[1].title.includes("Motion to Set Aside/Vacate Default"), true);
  const dcMot = briefingChips({ kind: "motion", motion: slot("filed"), defaultConflict: { label: "OSC Re: Default Judgment", iso: "2026-12-04", caption: "Order to Show Cause Re: Default Judgment" } });
  check("the motion to vacate's row names the OSC", dcMot.map((c) => c.label), ["Mot", "OSC DJ"]);
  check("no conflict, no extra chip", briefingChips({ kind: "motion", motion: slot("filed"), defaultConflict: null }).length, 1);
}
check("the file's name", BRIEFING_FILE, "E-Court Briefing Status.json");

console.log("1b2. several motions the same day, as E-Court works them");
{
  // The owner (2026-11-20): "Look at how e-court handles multiple motions on the
  // same day and make sure that a similar approach works for pdf home page".
  const D = day(2026, 12, 4);
  const ent = (motionType, at = 1) => ({ caseNumber: "25STCV12345", day: "2026-12-04", motionType, key: "25STCV12345|2026-12-04|" + motionType.toLowerCase().replace(/[^a-z0-9]+/g, ""), kind: "motion", motion: slot("filed"), at });
  const es = [ent("Demurrer - without Motion to Strike"), ent("Motion for Summary Judgment"), { ...ent("Motion for Summary Judgment", 5), opp: slot("late") }];
  const one = { caseNumber: "25STCV12345", date: D, motion: "Demurrer - without Motion to Strike Motion for Summary Judgment" };
  check("one row (Copy All's): every motion of the day, the newest report of each", briefingsFor(one, es, [one]).map((e) => [e.motionType, e.at]), [["Demurrer - without Motion to Strike", 1], ["Motion for Summary Judgment", 5]]);
  check("…a motion the row does not name (since dropped) left off", briefingsFor({ ...one, motion: "Demurrer" }, es, null).map((e) => e.motionType), ["Demurrer - without Motion to Strike"]);
  check("…the owner's abbreviations count", briefingsFor({ ...one, motion: "MSJ" }, es, null).map((e) => e.motionType), ["Motion for Summary Judgment"]);
  check("…a row naming none of them shows them all", briefingsFor({ ...one, motion: "Hearing" }, es, null).length, 2);
  const dem = { caseNumber: "25STCV12345", date: D, motion: "Demurrer" };
  const msj = { caseNumber: "25STCV12345", date: D, motion: "MSJ" };
  const mts = { caseNumber: "25STCV12345", date: D, motion: "Motion to Strike (not Initial Pleading)" };
  const rows = [dem, msj, mts];
  check("rows split by hand: each row its own motion", [dem, msj].map((h) => briefingsFor(h, es, rows).map((e) => e.motionType)), [["Demurrer - without Motion to Strike"], ["Motion for Summary Judgment"]]);
  check("…a motion to strike beside the demurrer shares the demurrer's (as the case page folds it in)", briefingsFor(mts, es, rows).map((e) => e.motionType), ["Demurrer - without Motion to Strike"]);
  check("…a row with no motion of its own reported: none", briefingsFor({ caseNumber: "25STCV12345", date: D, motion: "Motion to Compel" }, es, [dem, msj, { caseNumber: "25STCV12345", date: D, motion: "Motion to Compel" }]).length, 0);
  const bare = { caseNumber: "25STCV12345", date: D, motion: "Hearing" };
  check("…one row and one entry left over pair up", briefingsFor(bare, [ent("Demurrer"), ent("Motion to Compel Arbitration")], [dem, bare]).map((e) => e.motionType), ["Motion to Compel Arbitration"]);
  {
    // One MJOP, one row, reported under two captions (the owner, 2026-12-23).
    const mjop = { caseNumber: "25STCV12345", date: D, motion: "Motion for Judgment on the Pleadings" };
    const whole = "Motion for Judgment on the Pleadings";
    const shown = (...types) => briefingsFor(mjop, types.map((t, i) => ent(t, i + 1)), [mjop]).map((e) => e.motionType);
    check("one motion, its caption cut off on the agenda: one", ["Motion for Judgment on the Pl...", "Motion for Judgment on the…", "Motion for Judgment on the", "Motion for Judgment on the Plead"].map((t) => [shown(t, whole), shown(whole, t)]), Array(4).fill([[whole], [whole]]));
    check("…worded without its \"the\", or glued: the newest", [shown(whole, "Motion for Judgment on Pleadings"), shown(whole, "Motion forJudgment on thePleadings")], [["Motion for Judgment on Pleadings"], ["Motion forJudgment on thePleadings"]]);
    check("…with its papers run on after it: one", shown(whole + "; Memorandum of Points and Authorities", whole), [whole]);
    check("…a cut caption alone still shows", shown("Motion for Judgment on the Pl..."), ["Motion for Judgment on the Pl..."]);
    const mtc = { ...mjop, motion: "Motion to Compel" };
    check("…two motions one of whose captions opens the other's stay two", briefingsFor(mtc, [ent("Motion to Compel"), ent("Motion to Compel Arbitration")], [mtc]).length, 2);
    check("…each wording tagged MJOP", [whole, "Motion for Judgment on Pleadings", "Motion for Judgment on the Pl...", "Motion for Judgment on the..."].map(motionTag), ["MJOP", "MJOP", "MJOP", "MJOP"]);
  }
  check("tags", ["Motion for Summary Judgment", "Demurrer - without Motion to Strike", "Hearing on Motion to Compel Further Discovery Responses", "Motion to Strike or Tax Costs"].map(motionTag), ["MSJ", "Demurrer", "Compel Discovery", "Tax costs"]);
}

console.log("1c. an eCourt link for a hearing the sheet gives none");
{
  // The owner (2026-11-20): "I'm noticing some hearings missing ecourt buttons".
  const hs = [
    { caseNumber: "25STCV12345", url: "https://civil.lacourt.org/ecourt/ecms/case?id=111" },
    { caseNumber: "25stcv12345", url: "" },
    { caseNumber: "24STCV00777", url: "" },
    { caseNumber: "26STCV09999", url: "" },
    { caseNumber: "22STCV05555", url: "" },
    { caseNumber: "", url: "" },
  ];
  const cal = { days: [{ day: "2026-11-23", rows: [
    { caseText: "24STCV00777 Doe v. Globex", url: "https://civil.lacourt.org/ecourt/ecms/case?id=222" },
    { caseText: "26STCV09999 Jane Doe v. Initech", caseNumber: "26STCV09999", caseId: "333", url: "" },
    { caseText: "22STCV05555 Vance v. Stark", url: "chrome-extension://x/case?id=5" },
  ] }] };
  check("filled: another row of the case, then the calendar's link or its case id", fillEcourtLinks(hs, cal), 3);
  check("…each from where it says", hs.map((h) => [ecourtUrlOf(h), h.ecourtFrom || ""]), [
    ["https://civil.lacourt.org/ecourt/ecms/case?id=111", ""],
    ["https://civil.lacourt.org/ecourt/ecms/case?id=111", "sheet"],
    ["https://civil.lacourt.org/ecourt/ecms/case?id=222", "ecourt"],
    ["https://civil.lacourt.org/ecourt/ecms/case?id=333", "ecourt"],
    ["", ""],
    ["", ""],
  ]);
  check("…the sheet's own link left as it is", [hs[1].url, hs[2].url], ["", ""]);
  check("no calendar: only another row of the case", [fillEcourtLinks(hs, null), ecourtUrlOf(hs[2])], [1, ""]);
}
{
  // One Chrome window a case: its links carry the case (E-Court Suite reads it).
  const hg = { caseNumber: " 24stcv00777 ", caseName: "Doe v. Globex" };
  check("case window: keyed on the case number", caseWindowKey(hg), "24STCV00777");
  check("…else the case name", caseWindowKey({ caseName: "Doe  v. Globex" }), "DOE V. GLOBEX");
  check("…marked on the link", caseWindowUrl("https://civil.lacourt.org/ecourt/ecms/case?id=111", hg), "https://civil.lacourt.org/ecourt/ecms/case?id=111#pdfplus-case=24STCV00777");
  check("…a link's own fragment kept after it", caseWindowUrl("https://claude.ai/chat/abc#x=1", hg), "https://claude.ai/chat/abc#pdfplus-case=24STCV00777&then=x%3D1");
  check("…the case's run chats named, newest few, their own fragment off", caseWindowUrl("https://civil.lacourt.org/ecourt/ecms/case?id=111", hg, ["https://claude.ai/chat/aaa#x", "https://claude.ai/chat/aaa", "https://example.com/chat/z", "https://claude.ai/code/bbb"]), "https://civil.lacourt.org/ecourt/ecms/case?id=111#pdfplus-case=24STCV00777&chat=https%3A%2F%2Fclaude.ai%2Fchat%2Faaa&chat=https%3A%2F%2Fclaude.ai%2Fcode%2Fbbb");
  check("…no case: the link as it was", caseWindowUrl("https://claude.ai/chat/abc", {}), "https://claude.ai/chat/abc");
  check("…from Not downloaded: docs=1 for E-Court Suite's Documents button", caseWindowUrl("https://civil.lacourt.org/ecourt/ecms/case?id=111#x", hg, [], { docs: true }), "https://civil.lacourt.org/ecourt/ecms/case?id=111#pdfplus-case=24STCV00777&docs=1&then=x");
  check("…not a web link: as it was", caseWindowUrl("mailto:a@example.com", hg), "mailto:a@example.com");
}
const rAt = new Date(2026, 10, 18, 9, 5).getTime();
check("the last check, off the file", parseBriefingFile(JSON.stringify({ entries: [], refresh: { at: rAt, state: "done", cases: 12, how: "hourly" } })).refresh.cases, 12);
check("…none in an older file", parseBriefingFile(JSON.stringify({ entries: [] })).refresh, null);
check("said: checked, when", refreshText({ at: rAt, state: "done", cases: 12 }, NOW).text, "Briefing checked " + new Date(rAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
check("said: a sign-in wanted, as a warning", [refreshText({ at: rAt, state: "failed", reason: "signin" }, NOW).text, refreshText({ at: rAt, state: "failed", reason: "signin" }, NOW).tone], ["Briefing not checked: eCourt sign-in needed", "warn"]);
check("said: no eCourt tab open", refreshText({ at: rAt, state: "skipped", reason: "notab" }, NOW).text, "Briefing not checked: no eCourt tab open");
check("said: checking", refreshText({ at: rAt, state: "running" }, NOW).tone, "run");

console.log("6. the list");
check("upcoming, unmarked, by date", upcoming(hearings, NOW).map((x) => x.row), [3, 5, 10]);
check("every one from today on", upcoming(hearings, NOW, { all: true }).map((x) => x.row), [3, 4, 5, 6, 7, 10]);
check("days said", [dayText(day(2026, 11, 18), NOW), dayText(day(2026, 11, 19), NOW), dayText(day(2027, 1, 8), NOW).includes("2027")], ["Today", "Tomorrow", true]);
check("how far off a day is, for its heading", [daysAwayText(day(2026, 11, 18), NOW), daysAwayText(day(2026, 11, 19), NOW), daysAwayText(day(2026, 11, 20), NOW), daysAwayText(day(2026, 11, 17), NOW), daysAwayText(day(2026, 11, 15), NOW), daysAway(day(2026, 12, 18), NOW)], ["", "", "in 2 days", "yesterday", "3 days ago", 30]);
check("a day band's date and how far off it is, in sentence case", [dayLongText(day(2026, 11, 23), NOW), dayLongText(day(2027, 1, 8), NOW).includes("2027"), dayRelText(day(2026, 11, 18), NOW), dayRelText(day(2026, 11, 19), NOW), dayRelText(day(2026, 11, 20), NOW)], ["Monday, November 23", true, "today", "tomorrow", "in 2 court days"]);
check("…ahead in court days, the weekend and Thanksgiving left out; behind, or on a day the court is closed, in days", [dayRelText(day(2026, 11, 23), NOW), dayRelText(day(2026, 11, 30), NOW), dayRelText(day(2026, 11, 23), day(2026, 11, 20)), dayRelText(day(2026, 11, 21), NOW), dayRelText(day(2026, 11, 26), NOW), dayRelText(day(2026, 11, 15), NOW), dayRelText(day(2926, 11, 18), NOW).endsWith(" days"), dayRelText(day(2026, 11, 23) + 3600000, NOW)], ["in 3 court days", "in 6 court days", "in 1 court day", "in 3 days", "in 8 days", "3 days ago", true, "in 3 court days"]);

// The owner's spec (2026-12-18): buttons open only on the cases to work
// next, by what is done and what is fully briefed. Today is Friday, December 18.
console.log("6a. which cases open, and the goal line");
{
  const T = new Date(2026, 11, 18, 10, 0).getTime();
  const D = (m, d) => day(2026, m, d);
  const slot = (o) => ({ due: D(12, 10), filed: null, state: "pending", note: "", manual: false, ...o });
  const filed = slot({ filed: D(12, 9), state: "filed" });
  const motion = (opp, reply, motionType = "Demurrer") => ({ kind: "motion", motionType, motion: filed, opp, reply });
  check("reply Not Posted Yet, opposition filed: waiting on reply", readiness([motion(filed, slot({ note: "Not Posted Yet" }))], T).state, "reply");
  check("reply Not Filed, opposition filed: ready", readiness([motion(filed, slot({ note: "Not Filed", state: "missing" }))], T).state, "ready");
  check("opposition Not Filed: ready (no reply expected)", readiness([motion(slot({ note: "Not Filed", state: "missing" }), slot({ state: "pending" }))], T).state, "ready");
  check("opposition not due: waiting on opposition", readiness([motion(slot(), slot())], T).state, "opp");
  check("opposition and reply in: ready", readiness([motion(filed, filed)], T), { state: "ready", check: false });
  // The owner (2026-12-18): "If default is not entered a default judgment is not ready to work up".
  const osc = (state) => ({ kind: "osc", motionType: "OSC Re: Default Judgment", osc: { text: "", state } });
  check("an OSC re default judgment, default not entered: not ready", readiness([osc("warn")], T), { state: "default", check: false });
  check("…every named defendant in default: ready", readiness([osc("ok")], T).state, "ready");
  check("…only Does left: ready", readiness([osc("note")], T).state, "ready");
  check("…a motion the same day does not make it ready", readiness([osc("warn"), motion(filed, filed)], T).state, "default");
  check("…never opened by the rule", openHearings([{ date: T + 86400000, state: "default" }], T).size, 0);
  // …and "if it is answered it can come off calendar".
  check("…answered: not ready, and flagged to come off calendar", readiness([osc("answered")], T), { state: "default", check: false, answered: true });
  check("…its chip says Answered, in red", briefingChips({ kind: "osc", osc: { text: "⚠ Answered 12/1: can come off calendar", state: "answered" } }).map((c) => [c.label, c.state]), [["Answered", "missing"]]);
  check("…the goal line counts it as waiting on default", goalText([{ date: T + 86400000, state: "default" }], T).text, "Nothing ready to finish · 1 waiting on default");
  check("good faith settlement, no opposition filed: ready", readiness([motion(slot(), slot(), "Motion for Determination of Good Faith Settlement")], T).state, "ready");
  check("good faith settlement, opposition filed, reply not due: waiting on reply", readiness([motion(filed, slot(), "Motion for Determination of Good Faith Settlement")], T).state, "reply");
  check("several motions: the least ready (a good faith motion set with a demurrer waits on the demurrer's reply)", readiness([motion(slot(), slot(), "Good Faith Settlement"), motion(filed, slot())], T).state, "reply");
  const calc = (oppDue, replyDue) => ({ kind: "motion", computed: true, motionType: "Demurrer", motion: slot({ due: D(11, 20) }), opp: slot({ due: oppDue }), reply: slot({ due: replyDue }) });
  check("calculated dates only, reply due more than two court days ago: ready, Check eCourt", readiness([calc(D(12, 7), D(12, 14))], T), { state: "ready", check: true });
  check("…reply due two court days ago: still waiting on reply", readiness([calc(D(12, 7), D(12, 16))], T), { state: "reply", check: false });
  check("…opposition due yesterday: waiting on opposition", readiness([calc(D(12, 17), D(12, 23))], T).state, "opp");
  check("no briefing at all (an OSC every defendant of which is in default, a type with no schedule): ready", [readiness([], T).state, readiness([{ kind: "osc", osc: { state: "ok" } }], T).state], ["ready", "ready"]);
  check("a CCP 998 offer to compromise is not on the no-briefing list", noBriefingExpected("Motion to Tax Costs re CCP 998 Offer to Compromise"), false);
  check("…a minor's compromise and a transfer of payment rights are", [noBriefingExpected("Petition to Approve Compromise of Minor's Claim"), noBriefingExpected("Petition for Approval of Transfer of Payment Rights"), noBriefingExpected("Structured-Settlement transfer")], [true, true, true]);
  check("…an empty list keeps the minor's compromise only", [noBriefingExpected("Good faith settlement", []), noBriefingExpected("Petition to Confirm Minor's Compromise", [])], [false, true]);
  check("the setting: one phrase a line, the defaults where never set, an empty list kept", [parseNoBriefing(null), parseNoBriefing(" good  faith \n\n payment rights "), parseNoBriefing("")], [NO_BRIEFING_DEFAULT, ["good faith", "payment rights"], []]);
  check("briefingChips: an unopposed good faith motion shows no Opp or Rep", briefingChips(motion(slot({ note: "Not Filed", state: "missing" }), slot({ note: "Not Filed", state: "missing" }), "Motion for Good Faith Settlement")).map((c) => c.label), ["Mot"]);
  setNoBriefingPhrases([]);
  check("…unless the setting no longer names it", briefingChips(motion(slot({ note: "Not Filed", state: "missing" }), slot({ state: "pending" }), "Motion for Good Faith Settlement")).map((c) => c.label), ["Mot", "Opp"]);
  setNoBriefingPhrases(NO_BRIEFING_DEFAULT);

  const rowsOf = (spec) => spec.map(([m, d, state, mark = ""]) => ({ date: D(m, d), state, mark, id: `${m}/${d} ${state}${mark ? " " + mark : ""}` }));
  const opened = (rows) => rows.filter((h) => openHearings(rows, T).has(h)).map((h) => h.id);
  {
    const rows = rowsOf([[12, 21, "ready", "done"], [12, 21, "reply"], [12, 21, "reply"], [12, 22, "ready"], [12, 22, "opp"], [12, 23, "ready"], [12, 23, "ready"], [12, 23, "ready"]]);
    rows[6].id += " b"; rows[7].id += " c"; rows[2].id += " b";
    check("Dec 21 one done, two waiting on reply; Dec 22 one ready, one on opposition; Dec 23 three ready", opened(rows), ["12/21 reply", "12/21 reply b", "12/22 ready", "12/23 ready", "12/23 ready b"]);
  }
  check("Dec 21 four ready, Dec 22 one ready: all four on Dec 21, Dec 22 closed", opened(rowsOf([[12, 21, "ready"], [12, 21, "ready"], [12, 21, "ready"], [12, 21, "ready"], [12, 22, "ready"]])).length, 4);
  {
    const later = rowsOf([[12, 22, "ready", "done"]]).concat([{ date: day(2027, 1, 11), state: "ready", mark: "", id: "1/11" }, { date: day(2027, 1, 12), state: "ready", mark: "", id: "1/12" }]);
    check("Dec 22 all done, next hearings Jan 11 and 12: those open", opened(later), ["1/11", "1/12"]);
  }
  check("no ready case: the two waiting on reply open, not the one on opposition", opened(rowsOf([[12, 21, "reply"], [12, 22, "opp"], [12, 23, "reply"]])), ["12/21 reply", "12/23 reply"]);
  check("done, off calendar and past hearings never open by the rule", opened(rowsOf([[12, 17, "ready"], [12, 21, "ready", "off"], [12, 21, "ready", "done"]])), []);

  const G = (rows, now = T) => goalDay(rows, now);
  check("goal day: Dec 23", G(rowsOf([[12, 21, "ready"], [12, 22, "ready"], [12, 23, "ready"]])), D(12, 23));
  check("…nothing set Dec 23 to Jan 10: Jan 11", G(rowsOf([[12, 21, "ready"], [12, 22, "ready"]]).concat([{ date: day(2027, 1, 11), mark: "" }])), day(2027, 1, 11));
  check("…today Thursday, Dec 24: Dec 30, skipping Christmas", G(rowsOf([[12, 28, "ready"], [12, 29, "ready"], [12, 30, "ready"]]), new Date(2026, 11, 24, 9).getTime()), D(12, 30));
  { const g = courtDayGap(D(12, 22), day(2027, 1, 11)); check("a gap line: December 23 to January 8, 11 court days (holidays and weekends left out)", [g.count, g.fromText, g.toText], [11, "December 23", "January 8"]); }
  check("…two days running have none between them", courtDayGap(D(12, 21), D(12, 22)).count, 0);
  check("court days to a day: 1 for the next court day", [courtDaysTo(D(12, 21), T), courtDaysTo(D(12, 23), T), courtDaysTo(D(12, 18), T)], [1, 3, 0]);
  const text = (rows, now = T, hours) => goalText(rows, now, hours).text;
  check("goal line, behind the goal", text(rowsOf([[12, 21, "ready"], [12, 21, "reply"], [12, 22, "ready"], [12, 22, "ready"], [12, 22, "ready"], [12, 23, "ready"]])),
    "Working on Monday, December 21 · 1 court day ahead · 4 cases to reach your goal · 1 waiting on reply");
  check("…with the hours where Weeks ahead knows every type", text(rowsOf([[12, 21, "ready"], [12, 22, "ready"], [12, 23, "ready"]]), T, (l) => (l.length === 2 ? "9 hours" : "")),
    "Working on Monday, December 21 · 1 court day ahead · 2 cases, about 9 hours to reach your goal");
  check("…at the goal", text(rowsOf([[12, 21, "ready", "done"], [12, 23, "ready"]])), "Working on Wednesday, December 23 · 3 court days ahead");
  check("…met, the next hearing after a gap", text(rowsOf([[12, 22, "ready", "done"]]).concat([{ date: day(2027, 1, 11), state: "ready", mark: "" }])).replace(/, 2027/, ""), "Working on Monday, January 11 · next day with hearings");
  check("…on today's hearings", text(rowsOf([[12, 18, "ready"], [12, 18, "ready"], [12, 23, "ready"]])), "Working on today\u2019s hearings · 2 cases to reach your goal");
  check("…only waiting cases left", text(rowsOf([[12, 21, "reply"], [12, 22, "reply"], [12, 22, "reply"]])), "Nothing ready to finish · 3 waiting on reply");
  check("…nothing left", text(rowsOf([[12, 21, "ready", "done"]])), "Every hearing listed is done");
}
// The owner (2026-12-13): hotkeys to "jump to the next hearing, open its
// E-Court page, or open its folder without the mouse".
{
  const act = (key, mods = {}, where = { list: true }) => homeKeyAction({ key, ...mods }, where);
  check("Home's keys: N, J K and the arrows, E, O and Enter", ["n", "N", "j", "k", "ArrowDown", "ArrowUp", "e", "o", "Enter"].map((k) => act(k)), ["work", "work", "down", "up", "down", "up", "ecourt", "open", "open"]);
  check("…no other key, and none with Ctrl, Alt or the Windows key (Ctrl+O opens a file, Ctrl+N a window)", [act("x"), act(" "), act("F5"), act("o", { ctrlKey: true }), act("n", { ctrlKey: true }), act("e", { altKey: true }), act("j", { metaKey: true })], ["", "", "", "", "", "", ""]);
  check("…none while typing", ["n", "e", "o", "Enter", "ArrowDown"].map((k) => act(k, {}, { field: true, list: true })), ["", "", "", "", ""]);
  check("…Enter on a button is that button's press, on a hearing opens it", [act("Enter", {}, { button: true }), act("Enter", {}, { button: true, hearing: true, list: true }), act("e", {}, { button: true })], ["", "open", "ecourt"]);
  check("…the arrows scroll anything else they are pressed in", [act("ArrowDown", {}, { list: false }), act("j", {}, { list: false })], ["", "down"]);
  const list = [{ date: day(2026, 11, 18), mark: "done" }, { date: day(2026, 11, 18) }, { date: day(2026, 11, 19), mark: "off" }, { date: day(2026, 11, 20) }, { date: day(2026, 11, 10) }];
  check("the next hearing still to work: not done, not off, not past; round again after the last", [hearingToWork(list, -1, NOW), hearingToWork(list, 1, NOW), hearingToWork(list, 3, NOW), hearingToWork(list, 4, NOW)], [1, 3, 1, 1]);
  const ready = [{ date: day(2026, 11, 18), state: "opp" }, { date: day(2026, 11, 19), state: "ready" }, { date: day(2026, 11, 20), state: "reply" }, { date: day(2026, 11, 23), state: "ready" }, { date: day(2026, 11, 23), state: "ready", mark: "done" }];
  check("…N holds the next READY case, round again after the last", [hearingToWork(ready, -1, NOW), hearingToWork(ready, 1, NOW), hearingToWork(ready, 3, NOW)], [1, 3, 1]);
  check("…with none ready, the next not done", hearingToWork([{ date: day(2026, 11, 19), state: "reply", mark: "done" }, { date: day(2026, 11, 19), state: "opp" }], -1, NOW), 1);
  check("…none where every one is done", [hearingToWork([{ mark: "done" }, { mark: "off" }], -1, NOW), hearingToWork([], -1, NOW)], [-1, -1]);
  check("…and the keys are listed for the help", HOME_KEYS.length >= 4 && HOME_KEYS.every((k) => k.keys && k.does), true);
}
// The owner (2026-12-13) approved "a search box (Ctrl+K) that jumps to any
// case by number or party name".
{
  const E = [
    { kind: "hearing", number: "25STCV12345", name: "25STCV12345 ACME v. Roe", motion: "Demurrer", date: day(2026, 11, 20) },
    { kind: "hearing", number: "24STCV00777", name: "Doe v. Globex", motion: "MSJ", date: day(2026, 11, 19), folder: "24STCV00777 Hooli papers" },
    { kind: "hearing", number: "24STCV00777", name: "Doe v. Globex", motion: "Motion to Compel", date: day(2026, 11, 9) },
    { kind: "hearing", number: "BC654321", name: "Smith v. Peña", motion: "Fee Motion", date: day(2026, 11, 18), mark: "off" },
    { kind: "folder", number: "23STCV04444", name: "23STCV04444 Roe v. Initech" },
    { kind: "folder", number: "", name: "Case Zeta" },
  ];
  const find = (q, max) => caseSearch(E, q, NOW, max).map((e) => (e.kind === "folder" ? e.name : `${e.number} ${e.motion}`));
  check("find a case: nothing typed lists them as Home would, the hearings to come first, off calendar after, then the past, then folders", find(""),
    ["24STCV00777 MSJ", "25STCV12345 Demurrer", "BC654321 Fee Motion", "24STCV00777 Motion to Compel", "23STCV04444 Roe v. Initech", "Case Zeta"]);
  check("…by case number, whole, in part, spaced or dashed, in any capitals", [find("25STCV12345"), find("25stcv"), find("25-stcv 12345"), find("54321")],
    [["25STCV12345 Demurrer"], ["25STCV12345 Demurrer"], ["25STCV12345 Demurrer"], ["BC654321 Fee Motion"]]);
  check("…a number finds every hearing of its case, the one to come first", find("777"), ["24STCV00777 MSJ", "24STCV00777 Motion to Compel"]);
  check("…by a party's name, a hearing before a folder", find("roe"), ["25STCV12345 Demurrer", "23STCV04444 Roe v. Initech"]);
  check("…accents aside", find("pena"), ["BC654321 Fee Motion"]);
  check("…every word typed must fit, in any order; the motion's words too", [find("globex doe"), find("doe msj"), find("doe demurrer")], [["24STCV00777 MSJ", "24STCV00777 Motion to Compel"], ["24STCV00777 MSJ"], []]);
  check("…by its case folder's name", find("hooli"), ["24STCV00777 MSJ"]);
  check("…a word's start before the inside of one", find("ze"), ["Case Zeta"]);
  check("…no more than asked for, and none for a word in no case", [find("", 2).length, find("zzz")], [2, []]);
}
check("Date Submitted said short", [shortDate(day(2026, 11, 12), NOW), shortDate(day(2025, 11, 12), NOW)], ["11/12", "11/12/25"]);
check("a folder's hearing: the next one for its case", hearingForPlace(hearings, { name: "Jane Doe Initech", numbers: ["26STCV09999"] }, NOW).row, 5);
check("…else the latest past one", hearingForPlace(hearings, { name: "Doe Initech", numbers: ["99STCV99999"] }, NOW).row, 8);

console.log("6b. a new filing posted, and the case folder's PDFs not up");
{
  const H = 3600000, T = NOW;
  const log = [{ at: T - 10 * H, count: 4 }, { at: T - 2 * H, count: 5 }];
  check("the count at a moment: the last logged at or before it", [pdfCountAt(log, T - 11 * H), pdfCountAt(log, T - 5 * H), pdfCountAt(log, T)], [null, 4, 5]);
  check("logged only where it changed", [logPdfCount(log, 5, T).length, logPdfCount(log, 6, T).slice(-1)[0]], [2, { at: T, count: 6 }]);
  check("trimmed, the newest before the cut kept", logPdfCount([{ at: T - 100 * 86400000, count: 1 }, { at: T - 90 * 86400000, count: 2 }], 3, T).map((e) => e.count), [2, 3]);
  const slot = (seen) => ({ due: T, filed: T - 86400000, state: "filed", note: "", ...(seen ? { seen } : {}) });
  const ent = (o) => ({ caseNumber: "25STCV12345", day: "2026-11-20", kind: "motion", motion: slot(), opp: null, reply: null, ...o });
  check("an opposition on file before E-Court Suite knew the hearing is no posting", newPostings([ent({ opp: slot() })]), []);
  check("an opposition and a reply, each a posting wanting a PDF", newPostings([ent({ opp: slot(T - 5 * H), reply: slot(T - H) })]).map((p) => [p.want, p.what, p.short]), [[1, ["Opposition"], ["Opp"]], [1, ["Reply"], ["Rep"]]]);
  check("…both found in one look want two", newPostings([ent({ opp: slot(T - H), reply: slot(T - H) })]).map((p) => p.want), [2]);
  check("…a posting already settled is left out", newPostings([ent({ opp: slot(T - 5 * H), reply: slot(T - H) })], T - 3 * H).map((p) => p.what), [["Reply"]]);
  const docket = { count: 9, adds: [{ at: T - 5 * H, n: 3, names: ["Opposition to Demurrer", "Declaration of J. Doe", "Proof of Service"] }, { at: T - H, n: 1, names: ["Notice of Errata"] }] };
  check("the docket's rises count only where the hearing is the only motion on calendar", newPostings([ent({ docket })]), []);
  check("…there, each rise is a posting wanting one PDF, the opposition it brought counted once", newPostings([ent({ docket, onlyMotion: true, opp: slot(T - 5 * H) })]).map((p) => [p.want, p.what, p.short]),
    [[1, ["Opposition", "Declaration of J. Doe", "Proof of Service"], ["Opp"]], [1, ["Notice of Errata"], ["filing"]]]);
  const flagOf = (entries, lg, since, newest) => { const f = newFilingFlag(entries, lg, since, newest); return f && (f.missing ? [f.missing, f.before, f.now, f.short] : ["settled", f.settled]); };
  check("an opposition posted, the folder no fuller since: flagged", flagOf([ent({ opp: slot(T - H) })], log), [1, 5, 5, ["Opp"]]);
  check("…downloaded (the count went up): settled at the posting", flagOf([ent({ opp: slot(T - 5 * H) })], log), ["settled", T - 5 * H]);
  check("…opposition downloaded, reply posted since and not: one short", flagOf([ent({ opp: slot(T - 5 * H), reply: slot(T - H) })], log), [1, 5, 5, ["Rep"]]);
  check("…both posted, one PDF since: one short", flagOf([ent({ opp: slot(T - 12 * H + H * 3), reply: slot(T - 12 * H + H * 3) })], log), [1, 4, 5, ["Opp", "Rep"]]);
  check("…a posting before Home knew the folder: the folder came with it", flagOf([ent({ opp: slot(T - 20 * H) })], log), ["settled", T - 20 * H]);
  check("…no folder count at all: nothing", newFilingFlag([ent({ opp: slot(T - H) })], []), null);
  // The owner (2026-12-07): "base it on when the first run ran. I don't want an update that there is a new document Dince december 1st when I just downloaded the documents today".
  check("…an opposition that appeared before the folder's first run: no flag", newFilingFlag([ent({ opp: slot(T - H) })], log, 0, T - H / 2), null);
  check("…one that appeared after the first run: flagged", flagOf([ent({ opp: slot(T - H) })], log, 0, T - 2 * H), [1, 5, 5, ["Opp"]]);
  check("…the first run after the opposition, before the reply: the reply alone", flagOf([ent({ opp: slot(T - 2 * H), reply: slot(T - H) })], log, 0, T - 1.5 * H), [1, 5, 5, ["Rep"]]);
  check("…no run yet: nothing left out", flagOf([ent({ opp: slot(T - H) })], log, 0, 0), [1, 5, 5, ["Opp"]]);
  const stamp = "2026-12-07 09:15:02,120 [INFO] Run started for folder: C:\\Downloads\\25STCV12345 ACME (provider=westlaw)\n";
  check("the first run is the log's first Run started line", [caseLib.firstRunStart("2026-12-07 09:15:01,000 [INFO] something\n" + stamp + stamp.replace("2026-12-07 09", "2026-12-08 11")), caseLib.firstRunStart("no such line")], [new Date(2026, 11, 7, 9, 15, 2, 120).getTime(), 0]);
}

// ---- the list on Home -----------------------------------------------------------

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
const portFree = (port) => new Promise((resolve) => {
  const srv = net.createServer();
  srv.once("error", () => resolve(false));
  srv.once("listening", () => srv.close(() => resolve(true)));
  srv.listen(port, "127.0.0.1");
});
async function startServer(cwd) {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) return null;
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd, stdio: "ignore" });
  for (let k = 0; k < 80; k++) {
    const up = await new Promise((resolve) => { const s = net.connect(port, "127.0.0.1", () => { s.end(); resolve(true); }); s.on("error", () => resolve(false)); });
    if (up) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

/** A one-sheet workbook of `rows` ({ date (ms) or note (words in the Date cell), motion, name, link?, fill? "green" | "red" }), as Excel writes one. */
async function workbookOf(rows) {
  const strs = [];
  const S = (t) => { let i = strs.indexOf(t); if (i < 0) { i = strs.length; strs.push(t); } return i; };
  const serial = (at) => { const d = new Date(at); return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86400000; };
  const xs = { green: 2, red: 3 };
  let body = `<row r="1"><c r="A1" t="s"><v>${S("Date")}</v></c><c r="B1" t="s"><v>${S("Motion Type")}</v></c><c r="C1" t="s"><v>${S("Case Name")}</v></c><c r="D1" t="s"><v>${S("Date Submitted")}</v></c></row>`;
  const links = [], rels = [];
  rows.forEach((r, i) => {
    const n = i + 2, st = xs[r.fill] || 0;
    const dateCell = r.note ? `<c r="A${n}" t="s"${st ? ` s="${st}"` : ""}><v>${S(r.note)}</v></c>` : `<c r="A${n}" s="${st || 1}"><v>${serial(r.date)}</v></c>`;
    body += `<row r="${n}">${dateCell}<c r="B${n}" t="s"${st ? ` s="${st}"` : ""}><v>${S(r.motion)}</v></c><c r="C${n}" t="s"${st ? ` s="${st}"` : ""}><v>${S(r.name)}</v></c></row>`;
    if (r.link) { links.push(`<hyperlink ref="C${n}" r:id="rId${n}"/>`); rels.push(`<Relationship Id="rId${n}" Type="h" Target="${r.link.replace(/&/g, "&amp;")}" TargetMode="External"/>`); }
  });
  const ns = `xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
  return makeZip([
    { name: "xl/workbook.xml", data: `<workbook ${ns}><sheets><sheet name="Hearings" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<Relationships><Relationship Id="rId1" Type="w" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: "xl/sharedStrings.xml", data: `<sst>${strs.map((t) => `<si><t>${t}</t></si>`).join("")}</sst>` },
    { name: "xl/styles.xml", data: `<styleSheet><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF92D050"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill></fills><cellXfs count="4"><xf numFmtId="0" fillId="0"/><xf numFmtId="14" fillId="0"/><xf numFmtId="14" fillId="2"/><xf numFmtId="14" fillId="3"/></cellXfs></styleSheet>` },
    { name: "xl/worksheets/sheet1.xml", data: `<worksheet ${ns}><sheetData>${body}</sheetData>${links.length ? `<hyperlinks>${links.join("")}</hyperlinks>` : ""}</worksheet>` },
    { name: "xl/worksheets/_rels/sheet1.xml.rels", data: `<Relationships>${rels.join("")}</Relationships>` },
  ]);
}

async function browserPart() {
  if (!fs.existsSync(PW) || !fs.existsSync(CHROME)) { console.log("\n(SKIP the app: Playwright or Chromium is missing)"); return; }
  const { chromium } = await import(PW);
  const { launchBrowser } = await import("./browser-for-tests.mjs");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "hearings-site-"));
  execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), out], { stdio: "ignore" });
  const site = await startServer(out);
  if (!site) { console.log("\n(SKIP the app: no free port in 8130-8199)"); return; }
  const browser = await launchBrowser(chromium, CHROME);
  try {
    const app = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
    const shell = await app.newPage();
    const errors = [];
    shell.on("pageerror", (e) => errors.push(e.message));
    await shell.goto(site.base + "/index.html");

    console.log("7. Home before the sheet is linked");
    await shell.waitForFunction(() => !document.getElementById("hearings").hidden, null, { timeout: 10000 });
    check("it offers to link the sheet", await shell.textContent("#hearings-link"), "Link hearings sheet…");
    check("…and says what it will list", (await shell.textContent("#hearing-list")).startsWith("Link your Excel sheet"), true);

    console.log("8. the sheet and Downloads linked");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const inDays = (n) => today.getTime() + n * 86400000 + 3600000; // an hour past midnight: a DST day is still that day
    const sheetBytes = [...new Uint8Array(await (await workbookOf([
      { date: inDays(2), motion: "Demurrer", name: "25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE", link: "https://civil.lacourt.org/ecourt/ecms/case?id=111" },
      { note: "Check POS", motion: "MSJ", name: "24STCV00777 Doe v. Globex", link: "https://civil.lacourt.org/ecourt/ecms/case?id=222" },
      { date: inDays(3), motion: "Motion to Compel", name: "26STCV09999 Jane Doe v. Initech", link: "https://civil.lacourt.org/ecourt/ecms/case?id=333" },
      { date: inDays(3), motion: "Motion to Strike", name: "23STCV04444 Roe v. Umbrella", fill: "green" },
      { date: inDays(4), motion: "Fee Motion", name: "BC654321 Smith v. Wayne", fill: "red" },
      { date: inDays(5), motion: "Demurrer", name: "22STCV05555 Vance v. Stark" },
      { date: inDays(-3), motion: "Demurrer", name: "21STCV01111 Past v. Gone" },
    ])).arrayBuffer())];
    await shell.evaluate(async ({ sheetBytes }) => {
      const top = await navigator.storage.getDirectory();
      for (const n of ["Downloads", "Elsewhere", "Hearings.xlsx"]) { try { await top.removeEntry(n, { recursive: true }); } catch { /* none yet */ } }
      const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
      const dl = await top.getDirectoryHandle("Downloads", { create: true });
      const acme = await dl.getDirectoryHandle("25STCV12345 ACME", { create: true });
      await put(acme, "Demurrer.pdf", "%PDF-1.4 stand-in");
      await put(acme, "DONE 2.40PM.txt", "");
      await put(dl, "22STCV05555.zip", "zip stand-in");
      // An Order Template Input sheet from an earlier motion in Doe v. Globex,
      // three days old (OPFS writes now, so its time is given back older).
      await put(dl, "Order_Template_Input_24STCV00777.xlsx", "xlsx stand-in");
      const realGetFile = FileSystemFileHandle.prototype.getFile;
      FileSystemFileHandle.prototype.getFile = async function () {
        const f = await realGetFile.apply(this, arguments);
        if (this.name === "Opposition from March.pdf") return new File([f], f.name, { lastModified: Date.now() - 270 * 86400000 });
        return this.name === "Order_Template_Input_24STCV00777.xlsx" ? new File([f], f.name, { lastModified: Date.now() - 3 * 86400000 }) : f;
      };
      // The folder of an earlier motion in Vance v. Stark, nothing written in
      // it for nine months: no place of this hearing, whose zip is (placeStale).
      const vance = await dl.getDirectoryHandle("22STCV05555 Vance", { create: true });
      await put(vance, "Opposition from March.pdf", "%PDF-1.4 stand-in");
      // A case folder no hearing on the list claims, and one whose hearing is marked done.
      const zeta = await dl.getDirectoryHandle("Case Zeta", { create: true });
      await put(zeta, "Complaint.pdf", "%PDF-1.4 stand-in");
      const umbrella = await dl.getDirectoryHandle("23STCV04444 Umbrella", { create: true });
      await put(umbrella, "Strike.pdf", "%PDF-1.4 stand-in");
      // A folder opened here, named by no case number: its Register of Actions carries it.
      const elsewhere = await top.getDirectoryHandle("Elsewhere", { create: true });
      const doe = await elsewhere.getDirectoryHandle("Initech compel", { create: true });
      await put(doe, "Register of Actions 26STCV09999.pdf", "%PDF-1.4 stand-in");
      await put(top, "Hearings.xlsx", new Uint8Array(sheetBytes));
      const sheet = await top.getFileHandle("Hearings.xlsx");
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open("pdfviewer-folders", 1);
        req.onupgradeneeded = () => { req.result.createObjectStore("folders", { keyPath: "key" }); req.result.createObjectStore("places"); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      await new Promise((resolve) => {
        const tx = db.transaction(["places", "folders"], "readwrite");
        tx.objectStore("places").put(dl, "downloads");
        tx.objectStore("places").put(sheet, "hearings");
        tx.objectStore("folders").put({ key: "k1", name: doe.name, handle: doe, when: Date.now() - 60000 });
        tx.oncomplete = resolve;
      });
      db.close();
      window.__opened = [];
      window.open = (url) => { window.__opened.push(url); return null; };
      // No row keeps its buttons open here (part 8 turns that on and off), so
      // the click is tried on every row.
      window.__noPin = true;
      window.dispatchEvent(new Event("focus"));
    }, { sheetBytes });
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-item").length === 5, null, { timeout: 10000 });
    const rows = () => shell.$$eval("#hearing-list .hearing-item", (bs) => bs.map((b) => ({
      name: b.querySelector(".ri-name").textContent, where: b.querySelector(".ci-where").textContent, status: b.querySelector(".ci-status").textContent,
    })));
    // A case's buttons open under it once it is selected (a click on the row).
    const pick = async (row) => { if (!(await row.evaluate((r) => r.classList.contains("selected")))) await row.locator(".ci-case").click(); await row.locator(".hearing-tools").waitFor({ timeout: 5000 }); };
    let got = await rows();
    check("the hearings from today on, by date, the one off calendar left out", got.map((r) => r.name.slice(0, 11)), ["25STCV12345", "24STCV00777", "26STCV09999", "23STCV04444", "22STCV05555"]);
    check("a case downloaded says what PDF-Linker has done in it; the rest where the case stands", got.map((r) => r.status.replace(/^Finished .*/, "Finished")),
      ["Finished", "Not downloaded", "Not run yet", "Not run yet", "Zip in Downloads"]);
    check("the one done carries a ✓, and only it", await shell.$$eval("#hearing-list .hearing-row", (rs) => rs.map((r) => !!r.querySelector(".ci-done-mark"))), [false, false, false, true, false]);
    check("no row shows buttons until it is selected", await shell.$$eval("#hearing-list .ci-done, #hearing-list .ci-ecourt, #hearing-list .ci-cal", (bs) => bs.length), 0);
    const roeRow = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("23STCV04444"))');
    await pick(roeRow);
    check("…selected, the done one's Done button is pressed", await roeRow.locator(".ci-done").getAttribute("aria-pressed"), "true");
    check("…the buttons say what they do", await roeRow.locator(".hearing-tools").evaluate((t) => [...t.querySelectorAll("button")].map((b) => b.textContent.trim()).filter(Boolean).slice(0, 3)), ["Open case folder", "Not done", "Off calendar"]);
    check("…with no Add note and no Ruling button among them (the owner, 2026-12-14)", await roeRow.locator(".hearing-tools").evaluate((t) => [...t.querySelectorAll("button")].filter((b) => /note|ruling/i.test(b.textContent + " " + (b.getAttribute("aria-label") || ""))).length), 0);
    check("…only that row has them", await shell.$$eval("#hearing-list .hearing-tools", (t) => t.length), 1);
    await shell.keyboard.press("Escape");
    check("…and Escape closes them", await shell.$$eval("#hearing-list .hearing-tools", (t) => t.length), 0);
    // The owner (2026-12-04): "lets switch back to defualt off, on on click.
    // For the cases 3 days ahead keep the buttons on, until they are marked
    // done, then hid them unless clicked". Here every dated hearing is near.
    {
      const nameRow = (n) => shell.locator(`#hearing-list .hearing-row:has(.ri-name:has-text("${n}"))`);
      const pinnedNames = () => shell.$$eval("#hearing-list .hearing-row.pinned", (rs) => rs.map((r) => [r.querySelector(".ri-name").textContent.slice(0, 11), !!r.querySelector(".hearing-tools")]));
      const sel = () => shell.$$eval("#hearing-list .hearing-row.selected .ri-name", (n) => n.map((x) => x.textContent.slice(0, 11)));
      const st = await nameRow("22STCV05555").locator(".ci-status").boundingBox();
      await shell.mouse.move(st.x + 10, st.y + st.height / 2, { steps: 3 });
      await shell.mouse.move(st.x - 200, st.y + st.height / 2, { steps: 3 });
      await shell.waitForTimeout(450);
      check("resting the pointer on a case opens nothing: a click does", await sel(), []);
      await shell.evaluate(() => { window.__noPin = false; window.dispatchEvent(new Event("focus")); });
      await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-row.pinned").length > 0, null, { timeout: 10000 });
      // The owner's spec (2026-12-18): open only on the cases the open rule
      // picks (hearing-sheet.js, openHearings, tested above), off each row's
      // readiness; never on the one done.
      const near = await shell.evaluate(async () => {
        const lib = await import("./viewer/hearing-sheet.js");
        const rows = [...document.querySelectorAll("#hearing-list .hearing-row")].map((r) => ({ date: r.__hg.date, mark: r.__hg.mark, state: r.__ready, num: r.querySelector(".ci-num").textContent }));
        const open = lib.openHearings(rows, Date.now());
        return rows.filter((r) => open.has(r)).map((r) => r.num);
      });
      check("a hearing coming up keeps its buttons open without a click where the open rule picks it; not the one done",
        [await pinnedNames(), near.includes("23STCV04444")], [near.map((n) => [n, true]), false]);
      if (near.length) {
        await nameRow(near[0]).locator(".ci-case").click({ position: { x: 4, y: 4 } });
        check("…a click does not close them", [await nameRow(near[0]).locator(".hearing-tools").count(), await sel()], [1, []]);
      }
      await nameRow("23STCV04444").locator(".ci-case").click();
      check("…the one done opens on a click, beside them", [await sel(), await shell.$$eval("#hearing-list .hearing-tools", (t) => t.length)], [["23STCV04444"], near.length + 1]);
      await nameRow("23STCV04444").locator(".ci-case").click();
      check("…and closes on another", [await sel(), await shell.$$eval("#hearing-list .hearing-tools", (t) => t.length)], [[], near.length]);
      await nameRow("23STCV04444").locator(".ci-case").click();
      await shell.keyboard.press("Escape");
      check("…Escape closes the one clicked open, not the ones always open", [await sel(), await shell.$$eval("#hearing-list .hearing-tools", (t) => t.length)], [[], near.length]);
      await shell.evaluate(() => { window.__noPin = true; window.dispatchEvent(new Event("focus")); });
      await shell.waitForFunction(() => !document.querySelector("#hearing-list .hearing-row.pinned"), null, { timeout: 10000 });
      check("…and with the open bars turned off, none open", await shell.$$eval("#hearing-list .hearing-tools", (t) => t.length), 0);
      await shell.mouse.move(5, 5);
    }
    check("…an Order Template Input sheet three days old is no sign of Doe v. Globex", got[1].status, "Not downloaded");
    check("…nor is the folder of a motion nine months back the case's: its zip is where it stands", [got[4].status, await shell.$$eval("#hearing-list .hearing-item", (bs) => /^Case folder:/m.test(bs[4].title))], ["Zip in Downloads", false]);
    // The owner (2026-11-24): the motion a tag on the name's line, the case folder's name on the hover.
    const folderOf = (i) => shell.$$eval("#hearing-list .hearing-item", (bs, i) => (bs[i].title.match(/^Case folder: (.*)$/m) || [])[1] || "", i);
    check("the motion in its own column", await shell.$$eval("#hearing-list .hearing-item", (bs) => bs.map((b) => (b.querySelector(".ci-motion") || {}).textContent)), ["Demurrer", "MSJ", "Motion to Compel", "Motion to Strike", "Demurrer"]);
    // The owner's spec (2026-12-18): the motion a column of its own, beside the name, never cut; one header names the columns.
    // The table needs the Hearings section 960px wide (a 1200px window with the Folders list beside it stacks).
    await shell.setViewportSize({ width: 1600, height: 1000 }); await shell.waitForTimeout(300);
    check("…right of the name on every row, one left edge down the list, whole", await shell.$$eval("#hearing-list .hearing-item", (bs) => [bs.every((b) => { const m = b.querySelector(".ci-motion"), c = b.querySelector(".ci-main"); return m.getBoundingClientRect().left >= c.getBoundingClientRect().right - 1 && m.scrollWidth <= m.clientWidth; }), new Set(bs.map((b) => Math.round(b.querySelector(".ci-motion").getBoundingClientRect().left))).size]), [true, 1]);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);
    check("…under a header naming the columns once", await shell.$$eval("#hearing-list .hearing-cols", (h) => [h.length, h[0] && [...h[0].children].map((c) => c.textContent).filter(Boolean)]), [1, ["Case number", "Case", "Motion", "Mot", "Opp", "Rep", "Status"]]);
    check("…and nothing under the name that the row does not need", [got[0].where, got[2].where], ["", ""]);
    check("…a folder in Downloads, by its name (on the hover)", await folderOf(0), "25STCV12345 ACME");
    check("…a folder opened elsewhere, by its Register of Actions", await folderOf(2), "Initech compel");
    check("grouped under their days", await shell.$$eval("#hearing-list .hearing-day", (d) => d.length), 3);
    check("the summary: what needs doing first", await shell.$$eval("#hearings-summary .hs-pill", (x) => x.map((e) => e.textContent)), ["Not downloaded 2", "To work up 4", "Downloaded 2", "Done 1"]);
    // The owner (2026-11-24): "Turn them into pills that filter the list".
    await shell.click("#hearings-summary .hs-pill:has-text('Not downloaded')");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-item").length === 2, null, { timeout: 10000 });
    check("a count clicked: only the hearings it counts", (await rows()).map((r) => r.name.slice(0, 11)), ["24STCV00777", "22STCV05555"]);
    check("…its pill pressed", await shell.$$eval("#hearings-summary .hs-pill.active", (x) => x.map((e) => e.textContent)), ["Not downloaded 2"]);
    await shell.click("#hearings-summary .hs-pill:has-text('Not downloaded')");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-item").length === 5, null, { timeout: 10000 });
    check("…clicked again, every hearing", (await rows()).length, 5);
    await shell.click("#hearings-summary .hs-pill:has-text('Done')");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-item").length === 1, null, { timeout: 10000 });
    await shell.click("#hearings-summary .hs-pill:has-text('To work up')");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-item").length === 5, null, { timeout: 10000 });
    check("…and to work up shows them all", (await rows()).length, 5);
    // The days: how far off, how many; and every other case a shade apart.
    check("each day says how far off, how many and how many done, in sentence case", await shell.$$eval("#hearing-list .hearing-day", (d) => d.map((e) => [...e.querySelectorAll(".hd-more")].map((x) => x.textContent).filter((t) => !/waiting on reply/.test(t)))), [[dayRelText(inDays(2), Date.now()), "2 hearings"], [dayRelText(inDays(3), Date.now()), "1 of 2 done"], [dayRelText(inDays(5), Date.now()), "1 hearing"]]);
    check("…the full date, not in capitals", await shell.$$eval("#hearing-list .hearing-day .hd-day", (d) => d.map((e) => [/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}(, \d{4})?$/.test(e.textContent), getComputedStyle(e).textTransform])), [[true, "none"], [true, "none"], [true, "none"]]);
    check("…every other case shaded, from the top of each day", await shell.$$eval("#hearing-list .hearing-row", (rs) => rs.map((r) => r.classList.contains("alt"))), [false, true, false, true, false]);
    // The owner (2026-11-20): "there is now more room for the pdf linker
    // status, so lets make them full size again. Also you can cut off any case
    // name that runs too long to avoid anything being pushed off the edge."
    const acmePill = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE")) .ci-status');
    check("PDF-Linker's status in its words, whole", await acmePill.evaluate((p) => [p.textContent === "Finished" && /^PDF-Linker's last run finished at /.test(p.title), p.scrollWidth <= p.clientWidth, p.getBoundingClientRect().width > 60]), [true, true, true]);
    // Whether every row fits its width, and, with one row's name made very
    // long (set and measured at once, before any redraw), that the name is cut
    // short with an ellipsis and its status still whole.
    // The owner (2026-11-20): "Update the home screen to show whether there is a LEAKS SHEET in the folder".
    const leaksIn = (on) => shell.evaluate(async (on) => {
      const acme = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("25STCV12345 ACME");
      if (on) { const w = await (await acme.getFileHandle("LEAKS.xlsx", { create: true })).createWritable(); await w.write("x"); await w.close(); }
      else await acme.removeEntry("LEAKS.xlsx");
      window.dispatchEvent(new Event("focus"));
    }, on);
    const badges = () => shell.$$eval("#hearing-list .hearing-row", (rs) => rs.filter((r) => r.querySelector(".ci-leaks-chip")).map((r) => r.querySelector(".ci-num").textContent));
    check("no LEAKS sheet, no badge", await badges(), []);
    await leaksIn(true);
    await shell.waitForFunction(() => !!document.querySelector("#hearing-list .ci-leaks-chip"), null, { timeout: 10000 });
    check("a LEAKS sheet in the case folder: a LEAKS badge on its hearing's row", await badges(), ["25STCV12345"]);
    {
      // The owner (2026-12-22): "make LEAKS a clickable button that opens the case folder in pdf+".
      let asked = "";
      const said = (d) => { asked = d.message(); d.dismiss().catch(() => {}); };
      shell.on("dialog", said);
      await shell.locator("#hearing-list .ci-leaks-chip").click();
      await shell.waitForTimeout(800);
      shell.off("dialog", said);
      // The fixture folder holds no exports, so opening it asks: the sign it was opened.
      check("LEAKS on a hearing's row opens its case folder in PDF+", asked.startsWith("No text exports in 25STCV12345 ACME"), true);
      check("…without opening the row's buttons", await shell.locator('#hearing-list .hearing-row:has(.ci-leaks-chip)').evaluate((r) => r.classList.contains("selected") || r.classList.contains("pinned") ? "pinned-or-selected:" + r.classList.contains("selected") : "closed"), await shell.locator('#hearing-list .hearing-row:has(.ci-leaks-chip)').evaluate((r) => r.classList.contains("pinned") ? "pinned-or-selected:false" : "closed"));
    }
    await leaksIn(false);
    await shell.waitForFunction(() => !document.querySelector("#hearing-list .ci-leaks-chip"), null, { timeout: 10000 });
    check("…gone with the sheet", await badges(), []);
    const fits = () => shell.evaluate((longName) => {
      const fit = () => [...document.querySelectorAll("#hearing-list .hearing-row")].every((r) => {
        const box = r.getBoundingClientRect();
        return [...r.querySelectorAll(".hearing-item > *")].every((c) => { const b = c.getBoundingClientRect(); return b.width === 0 || b.right <= box.right + 0.5; });
      });
      const before = fit();
      const row = [...document.querySelectorAll("#hearing-list .hearing-row")].find((r) => /25STCV12345 ACME/.test(r.textContent));
      const name = row.querySelector(".ci-case"), pill = row.querySelector(".ci-status");
      const was = name.textContent;
      name.textContent = longName;
      const out = { before, cut: name.scrollHeight > name.clientHeight + 1, lines: Math.round(name.clientHeight / parseFloat(getComputedStyle(name).lineHeight)), after: fit(), pillWhole: pill.scrollWidth <= pill.clientWidth };
      name.textContent = was;
      return out;
    }, "A VERY LONG CASE NAME FOR A CONSOLIDATED MATTER WITH MANY PARTIES AND CROSS-COMPLAINANTS AND INTERVENORS, LLC vs EVERY OTHER PARTY TO IT");
    const fit = await fits();
    check("every row fits its width", fit.before, true);
    // The owner (2026-11-24): the name wraps before it is cut short.
    check("a case name too long: two lines, then cut short", [fit.cut, fit.lines], [true, 2]);
    check("…and nothing pushed off the edge, the status still whole", [fit.after, fit.pillWhole], [true, true]);
    const buttons = async () => {
      const out = [];
      const n = await shell.locator("#hearing-list .hearing-row").count();
      for (let i = 0; i < n; i++) {
        const row = shell.locator("#hearing-list .hearing-row").nth(i);
        await pick(row);
        out.push(await row.evaluate((r) => ({ ecourt: !!r.querySelector(".hearing-tools .ci-ecourt"), open: r.querySelector(".hearing-tools .ht-open").textContent })));
      }
      await shell.keyboard.press("Escape");
      return out;
    };
    check("selected: eCourt where the sheet links the case; Open where its folder is found, else Find its folder", await buttons(),
      [{ ecourt: true, open: "Open case folder" }, { ecourt: true, open: "Find its folder…" }, { ecourt: true, open: "Open case folder" }, { ecourt: false, open: "Open case folder" }, { ecourt: false, open: "Find its folder…" }]);

    console.log("9. Case folders: only the folders no hearing on the list claims, above the hearings");
    const caseNames = () => shell.$$eval("#case-list .case-item .ri-name", (x) => x.map((e) => e.textContent).sort());
    await shell.waitForFunction(() => !document.getElementById("case-folders").hidden && document.querySelectorAll("#case-list .case-item").length === 1, null, { timeout: 10000 });
    // The owner: "cases that are done and off don't need to be shown in the Case Folders rows".
    check("Case Zeta only: the folder whose hearing is done is on that hearing's row", await caseNames(), ["Case Zeta"]);
    check("the list stands above the hearings", await shell.evaluate(() => !!(document.getElementById("case-folders").compareDocumentPosition(document.getElementById("hearings")) & Node.DOCUMENT_POSITION_FOLLOWING)), true);
    check("the sheet and Downloads links are in the settings menu", await shell.evaluate(() => !!document.querySelector("#home-settings-menu #case-downloads") && !!document.querySelector("#home-settings-menu #hearings-link")), true);
    await shell.click("#home-settings");
    check("…which opens on its button", await shell.isVisible("#home-settings-menu #hearings-link"), true);
    await shell.keyboard.press("Escape");
    check("…and closes on Escape", await shell.isVisible("#home-settings-menu"), false);

    console.log("9a. the bar: no open buttons; PDF from images in the strip");
    check("the bar holds the title only, not drawn; its settings in the strip", await shell.evaluate(() => [!!document.querySelector(".home-top #open-file, .home-top #open-case, .home-top #combine-files, .home-top #images-to-pdf, .home-top button"), !!document.querySelector("#tabstrip #home-settings"), document.querySelector(".home-top").getBoundingClientRect().height <= 1]), [false, true, true]);
    check("PDF from images is in the strip's Tools menu, shut until its button is pressed", await shell.evaluate(() => { const b = document.querySelector("#tabstrip #strip-tools-menu #images-to-pdf"), m = document.getElementById("strip-tools-menu"); const was = m.hidden; document.getElementById("strip-tools").click(); const open = !m.hidden && b.getBoundingClientRect().width > 0; document.getElementById("strip-tools").click(); return [!!b, was, open, m.hidden, [...m.querySelectorAll("button")].map((x) => x.id)]; }), [true, true, true, true, ["text-blocks", "motion-guide", "leftover-check", "images-to-pdf"]]);

    console.log("9a2. Check for updates by the theme button; PDF+'s version, app files and how Home works in the foot");
    // As an older PDF+'s shim did: its box at the end of Home's main column.
    await shell.evaluate(() => {
      const box = document.createElement("section");
      box.className = "pdfplus-about";
      box.innerHTML = '<div class="pa-row"><span class="pa-version">PDF+ 0.2.99</span><button class="link-btn pa-check">Check for updates</button><span class="pa-status"></span></div><div class="pa-update" hidden><div class="pa-head">PDF+ 0.3.0 is available.</div><button class="pa-get">Download and install</button></div><div class="pa-source"><div class="pa-row"><span>App files:</span></div></div>';
      document.querySelector("#dropzone .home-inner").appendChild(box);
    });
    // The owner (2026-12-18): "change check for updates into a [simple] icon
    // next to the dark/light mode button, and move all the appfiles stuff back
    // down to the bottom".
    await shell.waitForFunction(() => !!document.querySelector("#home-foot .pdfplus-about"), null, { timeout: 5000 });
    check("PDF+'s version and app files in the foot, its own Check for updates link not shown there", await shell.evaluate(() => { const v = (sel) => { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; }; return [v("#home-foot .pa-version"), v("#home-foot .pa-source"), v("#home-foot .pa-check"), !document.querySelector(".home-inner > .pdfplus-about"), document.getElementById("home-updates").getBoundingClientRect().height]; }), [true, true, false, true, 0]);
    check("Check for updates: an icon just before the theme button, the version on its hover", await shell.evaluate(() => { const b = document.getElementById("strip-updates"); return [!b.hidden && b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().width <= 34, b.innerText.trim(), b.getAttribute("aria-label"), b.nextElementSibling && b.nextElementSibling.id, /^Check for updates \(PDF\+ 0\.2\.99\)/.test(b.title)]; }), [true, "", "Check for updates", "home-theme", true]);
    // A shim that put it at the top (this release's): taken down to the foot.
    await shell.evaluate(() => { document.getElementById("home-updates").appendChild(document.querySelector(".pdfplus-about")); });
    await shell.waitForFunction(() => !!document.querySelector("#home-foot .pdfplus-about"), null, { timeout: 5000 }).catch(() => {});
    check("…from the top as well", await shell.evaluate(() => [!!document.querySelector("#home-foot .pdfplus-about"), !document.querySelector("#home-updates .pdfplus-about")]), [true, true]);
    await shell.evaluate(() => { window.__checked = 0; document.querySelector(".pdfplus-about .pa-check").addEventListener("click", () => { window.__checked++; document.querySelector(".pdfplus-about .pa-status").textContent = "PDF+ is up to date."; }); });
    await shell.click("#strip-updates");
    await shell.waitForFunction(() => !document.getElementById("shell-toast").hidden, null, { timeout: 5000 });
    check("the icon presses PDF+'s own Check for updates, and what it says comes as a toast", [await shell.evaluate(() => window.__checked), await shell.textContent("#shell-toast")], [1, "PDF+ is up to date."]);
    await shell.evaluate(() => { document.querySelector(".pdfplus-about .pa-update").hidden = false; });
    await shell.waitForFunction(() => !!document.querySelector("#home-updates .pdfplus-about"), null, { timeout: 5000 });
    check("…a release found: its card at the top of Home, without the version line or the app files", await shell.evaluate(() => { const v = (sel) => { const e = document.querySelector(sel); return !!e && e.getClientRects().length > 0; }; return [v("#home-updates .pa-update"), v("#home-updates .pa-version"), v("#home-updates .pa-source")]; }), [true, false, false]);
    await shell.evaluate(() => { document.querySelector(".pdfplus-about .pa-update").hidden = true; });
    await shell.waitForFunction(() => !!document.querySelector("#home-foot .pdfplus-about"), null, { timeout: 5000 });
    check("…closed: back in the foot", await shell.evaluate(() => document.getElementById("home-updates").getBoundingClientRect().height), 0);
    check("…with How Home's lists work", await shell.evaluate(() => !!document.querySelector("#home-foot .home-more")), true);
    await shell.setViewportSize({ width: 1920, height: 1000 }); await shell.waitForTimeout(300);
    const foot = await shell.evaluate(() => { const r = document.getElementById("home-foot").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.bottom)]; });
    check("…at the bottom left corner", [foot[0] < 40, foot[1] > 900], [true, true]);
    await shell.click("#home-foot .home-more summary");
    const panel = await shell.evaluate(() => { const b = document.querySelector("#home-foot .home-more-body").getBoundingClientRect(); return [Math.round(b.left), b.width > 400]; });
    check("the help opens as a panel beside the sidebar", [panel[0] >= 268, panel[1]], [true, true]);
    await shell.keyboard.press("Escape");
    check("…and Escape closes it", await shell.evaluate(() => document.querySelector("#home-foot .home-more").open), false);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);

    console.log("9b. Home as a workspace, on a large monitor");
    await shell.setViewportSize({ width: 2560, height: 1400 }); await shell.waitForTimeout(400);
    const lay = await shell.evaluate(() => {
      const xs = (sel) => [...document.querySelectorAll(sel)].map((e) => Math.round(e.getBoundingClientRect().left));
      const tree = document.getElementById("folder-tree").getBoundingClientRect();
      const hear = document.getElementById("hearings").getBoundingClientRect();
      const cases = document.getElementById("case-folders").getBoundingClientRect();
      return {
        name: parseFloat(getComputedStyle(document.querySelector("#hearing-list .ci-case")).fontSize),
        // The name of a row done stands after its ✓.
        names: new Set([...document.querySelectorAll("#hearing-list .ci-case")].filter((e) => !e.closest(".ri-name").querySelector(".ci-done-mark")).map((e) => Math.round(e.getBoundingClientRect().left))).size,
        nums: new Set(xs("#hearing-list .ci-num")).size,
        rightMargin: Math.round(window.innerWidth - hear.right),
        chips: new Set(xs("#hearing-list .ci-status-col")).size,
        sidebar: [Math.round(tree.left), Math.round(tree.top), Math.round(tree.height) >= 1300],
        beside: cases.left > hear.right && Math.abs(cases.top - hear.top) < 40,
      };
    });
    check("the case names read at 14px (the owner's spec, 2026-12-18: three sizes, 14px for what a row says)", lay.name, 14);
    check("case numbers, names and the status each in one column", [lay.nums, lay.names, lay.chips], [1, 1, 1]);
    check("a margin left on the right", lay.rightMargin >= 64, true);
    check("the Folders list runs the window's height from its left edge", [lay.sidebar[0], lay.sidebar[2]], [0, true]);
    check("Case folders beside Hearings, where the screen has room", lay.beside, true);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);

    console.log("10. eCourt, and a case folder's buttons on its hearing's row");
    await pick(shell.locator("#hearing-list .hearing-row:nth-of-type(4)"));
    await shell.click("#hearing-list .hearing-row:nth-of-type(4) .ci-ecourt");
    check("eCourt opens the sheet's link, marked with its case", await shell.evaluate(() => window.__opened), ["https://civil.lacourt.org/ecourt/ecms/case?id=222#pdfplus-case=24STCV00777"]);
    // The owner: a click on a case not downloaded "should let me try to locate the file".
    await shell.evaluate(async () => {
      const top = await navigator.storage.getDirectory();
      const papers = await (await top.getDirectoryHandle("Elsewhere", { create: true })).getDirectoryHandle("Globex papers", { create: true });
      const w = await (await papers.getFileHandle("MSJ.pdf", { create: true })).createWritable(); await w.write("%PDF msj"); await w.close();
      const acme = await (await top.getDirectoryHandle("Downloads")).getDirectoryHandle("25STCV12345 ACME");
      window.__picks = [acme, papers];
      window.showDirectoryPicker = async () => window.__picks.shift();
    });
    const doeLoc = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("24STCV00777 Doe v. Globex"))');
    await pick(doeLoc);
    await doeLoc.locator(".ht-open").click();
    await shell.waitForFunction(() => /is not 24STCV00777 Doe v\. Globex's folder/.test(document.getElementById("shell-toast").textContent), null, { timeout: 10000 });
    check("a click on it asks for its folder; one carrying another case's number is refused", await shell.textContent("#shell-toast"), "25STCV12345 ACME is not 24STCV00777 Doe v. Globex's folder: it carries 25STCV12345, not 24STCV00777.");
    check("…and eCourt is not opened by the click", await shell.evaluate(() => window.__opened.length), 1);
    await doeLoc.locator(".hearing-item").dblclick();
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("24STCV00777") && r.querySelector(".hearing-item").title.includes("Case folder: Globex papers")), null, { timeout: 10000 });
    check("the folder picked is that hearing's, whatever its name", [/^Case folder: Globex papers$/m.test(await doeLoc.locator(".hearing-item").getAttribute("title")), await doeLoc.locator(".ci-status").textContent()], [true, "Not run yet"]);
    check("…its buttons under it, still selected", await doeLoc.locator(".hearing-tools .ci-done").count(), 1);
    // Prioritize is offered on a run going: one starts in ACME.
    const etaIn = (on) => shell.evaluate(async (on) => {
      const acme = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("25STCV12345 ACME");
      if (on) { const w = await (await acme.getFileHandle("ETA ~6.04PM (1 of 2).txt", { create: true })).createWritable(); await w.close(); }
      else await acme.removeEntry("ETA ~6.04PM (1 of 2).txt");
      window.dispatchEvent(new Event("focus"));
    }, on);
    await pick(shell.locator("#hearing-list .hearing-row:nth-of-type(3)"));
    check("no Prioritize on a case whose run is not going", await shell.$$eval("#hearing-list .hearing-row:nth-of-type(3) .ci-line-add", (b) => b.length), 0);
    await etaIn(true);
    await shell.waitForSelector("#hearing-list .hearing-row:nth-of-type(3) .ci-line-add", { timeout: 10000 });
    await shell.click("#hearing-list .hearing-row:nth-of-type(3) .ci-line-add");
    await shell.waitForFunction(() => document.querySelector("#hearing-list .hearing-row:nth-of-type(3) .ci-place"), null, { timeout: 10000 });
    check("Prioritize on the hearing puts its folder first in line", await shell.textContent("#hearing-list .hearing-row:nth-of-type(3) .ci-place"), "1st");
    await etaIn(false);
    await shell.waitForFunction(() => /^Finished\b/.test(document.querySelector("#hearing-list .hearing-row:nth-of-type(3) .ci-status").textContent), null, { timeout: 10000 });
    check("…and it keeps its place once the run is no longer going", await shell.textContent("#hearing-list .hearing-row:nth-of-type(3) .ci-place"), "1st");
    check("…written into the folder", await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const f = await (await (await dl.getDirectoryHandle("25STCV12345 ACME")).getFileHandle("PDF-Linker Priority.json")).getFile();
      return JSON.parse(await f.text()).rank;
    }), 1);

    console.log("10b. keyboard shortcuts: the next hearing, its eCourt page, its folder");
    {
      const held = () => shell.$$eval("#hearing-list .hearing-row", (rs) => rs.map((r) => r.classList.contains("kb-cursor")).indexOf(true));
      const numOf = (i) => shell.$$eval("#hearing-list .hearing-row", (rs, i) => rs[i].querySelector(".ci-num").textContent, i);
      const key = async (k) => { await shell.keyboard.press(k); await shell.waitForTimeout(60); };
      // Where N goes, as the open rule has it (hearing-sheet.js, hearingToWork
      // off each row's readiness, tested above): the next ready case, else the
      // next not done.
      const want = (from) => shell.evaluate(async (from) => {
        const lib = await import("./viewer/hearing-sheet.js");
        const rows = [...document.querySelectorAll("#hearing-list .hearing-row")].filter((r) => r.__hg && !r.hidden).map((r) => ({ date: r.__hg.date, mark: r.__hg.mark, state: r.__ready }));
        return lib.hearingToWork(rows, from, Date.now());
      }, from);
      await shell.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__opened.length = 0; window.__asked = 0; window.showDirectoryPicker = async () => { window.__asked++; throw new DOMException("no", "AbortError"); }; });
      await key("Escape");
      check("no hearing is held to begin with", await held(), -1);
      await key("Enter");
      check("…and Enter on nothing opens nothing", [await shell.evaluate(() => window.__asked), await shell.evaluate(() => window.__opened.length)], [0, 0]);
      let w = await want(-1);
      await key("n");
      check("N holds the next case ready to finish (else the next not done)", [await held(), w >= 0], [w, true]);
      w = await want(await held());
      await key("n");
      check("…N again the next one", await held(), w);
      await key("Escape"); await key("j"); await key("j"); await key("j"); await key("ArrowDown");
      check("…J and ↓ step down a hearing each, onto the done one too", [await held(), await numOf(3)], [3, "23STCV04444"]);
      w = await want(3);
      await key("n");
      check("…N passes over the one done", [await held() === w, await numOf(w) !== "23STCV04444"], [true, true]);
      w = await want(await held());
      await key("n");
      if (process.env.SHOT_DIR) { await shell.evaluate(() => { window.__noPin = false; window.dispatchEvent(new Event("focus")); }); await shell.waitForSelector("#hearing-list .hearing-row.pinned"); await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with a hearing held by the keyboard.png") }); await shell.evaluate(() => { window.__noPin = true; window.dispatchEvent(new Event("focus")); }); await shell.waitForFunction(() => !document.querySelector("#hearing-list .hearing-row.pinned")); }
      check("…and starts again from the top after the last", await held(), w);
      for (let i = 0; i < 5; i++) await key("k");
      await key("ArrowUp");
      check("…K and ↑ stop at the top", await held(), 0);
      await key("e");
      check("E opens the held hearing's eCourt page, as its button does (a Chrome window of its own, marked with its case)", await shell.evaluate(() => window.__opened), [await shell.evaluate(() => { const r = document.querySelector("#hearing-list .hearing-row.kb-cursor"); return r.__hg.url + "#pdfplus-case=" + r.__hg.caseNumber; })]);
      await key("j"); await key("j"); await key("j"); await key("j");
      await key("e");
      await shell.waitForFunction(() => /^No eCourt link for/.test(document.getElementById("shell-toast").textContent), null, { timeout: 5000 });
      check("…and says so on a hearing with no link", [await shell.textContent("#shell-toast"), await shell.evaluate(() => window.__opened.length)], ["No eCourt link for 22STCV05555.", 1]);
      await key("o");
      await shell.waitForFunction(() => window.__asked === 1, null, { timeout: 5000 });
      check("O opens the held hearing's folder: one not downloaded is asked for, as its button asks", await shell.evaluate(() => window.__asked), 1);
      await key("Enter");
      await shell.waitForFunction(() => window.__asked === 2, null, { timeout: 5000 });
      check("…Enter too", await shell.evaluate(() => window.__asked), 2);
      await key("Control+e");
      check("…Ctrl+E is not Home's", await shell.evaluate(() => window.__opened.length), 1);
      await shell.evaluate(() => { const i = document.createElement("input"); i.id = "kb-probe"; document.body.appendChild(i); i.focus(); });
      await key("n"); await key("e");
      check("a key typed into a field is typed, not acted on", [await shell.$eval("#kb-probe", (i) => i.value), await held(), await shell.evaluate(() => window.__opened.length)], ["ne", 4, 1]);
      await shell.evaluate(() => document.getElementById("kb-probe").remove());
      await key("Escape");
      check("Esc lets go of the hearing", await held(), -1);
      w = await want(-1);
      await key("e");
      check("with none held, E takes the next case ready to finish", [await held(), await shell.evaluate(() => window.__opened.length)], [w, 2]);
      // Held by a key, a closed case opens its buttons, as a click does.
      check("…its buttons open with it", await shell.locator("#hearing-list .hearing-row").nth(w).locator(".hearing-tools").count(), 1);
      await shell.locator("#hearing-list .hearing-row").nth(2).locator(".ci-case").click();
      check("a click holds the hearing clicked, and its buttons open as before", [await held(), await shell.locator("#hearing-list .hearing-row").nth(2).locator(".hearing-tools").count()], [2, 1]);
      await shell.evaluate(() => document.activeElement && document.activeElement.blur());
      // "make it a setting I can turn off"
      await shell.click("#home-settings");
      check("the settings menu offers to turn the keys off, and lists them", await shell.$eval("#home-keys-toggle", (b) => [b.textContent, /N: the next case ready to finish/.test(b.title), /E: open its eCourt page/.test(b.title)]), ["Turn keyboard shortcuts off", true, true]);
      await shell.click("#home-keys-toggle");
      await shell.waitForFunction(() => !document.querySelector("#hearing-list .kb-cursor"), null, { timeout: 5000 });
      await shell.waitForTimeout(500);
      await shell.evaluate(() => document.activeElement && document.activeElement.blur());
      await key("n"); await key("e"); await key("o");
      check("off: no key holds or opens anything", [await held(), await shell.evaluate(() => window.__opened.length), await shell.evaluate(() => window.__asked), await shell.evaluate(() => localStorage.getItem("pdfplusHomeKeysOff"))], [-1, 2, 2, "1"]);
      await shell.locator("#hearing-list .hearing-row").nth(0).locator(".ci-case").click();
      check("…a click still opens a case's buttons, and holds nothing", [await shell.locator("#hearing-list .hearing-row").nth(0).locator(".hearing-tools").count(), await held(), /Keyboard:/.test(await shell.locator("#hearing-list .hearing-row").nth(0).locator(".ht-open").getAttribute("title"))], [1, -1, false]);
      await shell.click("#home-settings");
      check("…and the menu offers to turn them on", await shell.$eval("#home-keys-toggle", (b) => b.textContent), "Turn keyboard shortcuts on");
      await shell.click("#home-keys-toggle");
      await shell.waitForTimeout(500);
      await shell.evaluate(() => document.activeElement && document.activeElement.blur());
      await key("n");
      check("on again: N holds the first hearing to work, and its buttons say their keys", [await held(), await shell.evaluate(() => localStorage.getItem("pdfplusHomeKeysOff"))], [0, null]);
      await key("Escape");
      await shell.evaluate(() => { window.__opened.length = 1; });
    }

    console.log("10c. Find case (Ctrl+K): any case by number or party name");
    {
      const held = () => shell.evaluate(() => { const r = document.querySelector("#hearing-list .hearing-row.kb-cursor"); return r ? r.querySelector(".ci-num").textContent : ""; });
      const open = () => shell.evaluate(() => !!document.querySelector("dialog.case-switch-dialog[open]"));
      const found = () => shell.$$eval(".case-switch-dialog .cs-row", (rs) => rs.map((r) => (r.querySelector(".cs-num").textContent + " " + r.querySelector(".cs-name").textContent).trim()));
      const settle = () => shell.waitForFunction(() => /^Enter:|^No case/.test(document.querySelector(".case-switch-dialog .cs-foot").textContent), null, { timeout: 10000 });
      const ask = async (q) => { await shell.keyboard.press("Control+k"); await shell.waitForSelector("dialog.case-switch-dialog[open]"); await settle(); await shell.keyboard.type(q); await shell.waitForTimeout(60); };
      await shell.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__opened.length = 0; window.__asked = 0; });
      check("Find case stands in the strip, and says its key", await shell.$eval("#tabstrip #case-switch", (b) => [b.getAttribute("aria-label"), / \(Ctrl\+K\)$/.test(b.title), b.previousElementSibling.id]), ["Find a case", true, "open-case-tab"]);
      // On Home in a wide window it is drawn as a search field, its key at
      // the right end; narrower, or a document in front, the plain button.
      check("…on Home, wide: a search field saying Find a case, Ctrl+K at its end", await shell.$eval("#case-switch", (b) => [b.innerText.replace(/\s+/g, " ").trim(), Math.round(b.getBoundingClientRect().width) >= 200, getComputedStyle(b).borderTopWidth]), ["Find a case Ctrl+K", true, "1px"]);
      check("…its middle on the line of Case folder's", await shell.evaluate(() => { const m = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top + r.height / 2; }; return Math.abs(m("case-switch") - m("open-case-tab")) <= 0.5; }), true);
      {
        const vp = shell.viewportSize();
        await shell.setViewportSize({ width: 900, height: vp.height });
        check("…below 1000px: the icon and Find case", await shell.$eval("#case-switch", (b) => b.innerText.replace(/\s+/g, " ").trim()), "Find case");
        await shell.setViewportSize(vp);
      }
      await ask("");
      check("Ctrl+K opens the box, the keyboard in it", await shell.evaluate(() => document.activeElement === document.querySelector(".case-switch-dialog input")), true);
      check("…nothing typed: the hearings to come first, in Home's own order", (await found()).slice(0, 2).map((t) => t.split(" ")[0]), await shell.$$eval("#hearing-list .hearing-row .ci-num", (ns) => ns.slice(0, 2).map((n) => n.textContent)));
      check("…a hearing off calendar, one past and a folder with no hearing are all there", await shell.evaluate(() => { const t = document.querySelector(".case-switch-dialog .cs-list").textContent; return [/Smith v\. Wayne/.test(t), /Past v\. Gone/.test(t), /Case Zeta/.test(t)]; }), [true, true, true]);
      await shell.keyboard.type("n");
      check("…a letter typed in it is typed: N holds nothing", [await shell.$eval(".case-switch-dialog input", (i) => i.value), await held()], ["n", ""]);
      await shell.keyboard.press("Escape");
      check("…Esc closes it", await open(), false);
      await ask("stark");
      check("a party's name finds the case", await found(), ["22STCV05555 Vance v. Stark"]);
      await shell.keyboard.press("Enter");
      await shell.waitForFunction(() => !!document.querySelector("#hearing-list .hearing-row.kb-cursor"), null, { timeout: 10000 });
      check("…Enter goes to its hearing on Home and holds it; nothing is opened", [await open(), await held(), await shell.evaluate(() => window.__asked), await shell.evaluate(() => window.__opened.length)], [false, "22STCV05555", 0, 0]);
      await shell.keyboard.press("o");
      await shell.waitForFunction(() => window.__asked === 1, null, { timeout: 5000 });
      check("…and Home's keys act on it from there: O asks for its folder", await shell.evaluate(() => window.__asked), 1);
      await ask("05555 demurrer");
      await shell.keyboard.press("Control+Enter");
      await shell.waitForFunction(() => window.__asked === 2, null, { timeout: 5000 });
      check("a case number, and Ctrl+Enter: its folder at once, as its row's button opens it", [await open(), await shell.evaluate(() => window.__asked)], [false, 2]);
      await ask("wayne");
      check("a hearing off calendar, not on the list, is found", [await found(), /Off calendar/.test(await shell.textContent(".case-switch-dialog .cs-sub")), await shell.$$eval("#hearing-list .hearing-row.mark-off", (x) => x.length)], [["BC654321 Smith v. Wayne"], true, 0]);
      await shell.keyboard.press("Enter");
      await shell.waitForFunction(() => { const r = document.querySelector("#hearing-list .hearing-row.kb-cursor"); return !!r && r.classList.contains("mark-off"); }, null, { timeout: 10000 });
      check("…and Enter shows it on the list and holds it", [await held(), await shell.textContent("#hearings-all")], ["BC654321", "Hide off calendar"]);
      await ask("gone");
      await shell.keyboard.press("Enter");
      await shell.waitForFunction(() => { const r = document.querySelector("#hearing-list .hearing-row.kb-cursor"); return !!r && r.querySelector(".ci-num").textContent === "21STCV01111"; }, null, { timeout: 10000 });
      check("a hearing already past: shown under Show previous, and held", [await held(), await shell.textContent("#hearings-past")], ["21STCV01111", "Hide previous"]);
      // The mouse: the strip's button, a result's own buttons, a click on a result.
      await shell.click("#case-switch");
      await shell.waitForSelector("dialog.case-switch-dialog[open]");
      await settle();
      await shell.keyboard.type("777");
      await shell.waitForTimeout(60);
      if (process.env.SHOT_DIR) { await shell.keyboard.press("Backspace"); await shell.keyboard.press("Backspace"); await shell.keyboard.press("Backspace"); await shell.keyboard.type("doe"); await shell.waitForTimeout(100); await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Find case.png") }); await shell.keyboard.press("Backspace"); await shell.keyboard.press("Backspace"); await shell.keyboard.press("Backspace"); await shell.keyboard.type("777"); await shell.waitForTimeout(60); }
      await shell.locator(".case-switch-dialog .cs-row").first().locator(".cs-btns button", { hasText: "eCourt" }).click();
      check("the strip's button opens it too; a result's eCourt button opens the case's eCourt page, in its case's window", [await open(), await shell.evaluate(() => window.__opened)], [false, ["https://civil.lacourt.org/ecourt/ecms/case?id=222#pdfplus-case=24STCV00777"]]);
      await shell.click("#case-switch");
      await shell.waitForSelector("dialog.case-switch-dialog[open]");
      await settle();
      await shell.keyboard.type("jane initech");
      await shell.waitForTimeout(60);
      check("…its folder's name is said where it is not the case's", /Folder: Initech compel/.test(await shell.textContent(".case-switch-dialog .cs-sub")), true);
      await shell.locator(".case-switch-dialog .cs-row").first().locator(".cs-name").click();
      await shell.waitForFunction(() => { const r = document.querySelector("#hearing-list .hearing-row.kb-cursor"); return !!r && r.querySelector(".ci-num").textContent === "26STCV09999"; }, null, { timeout: 10000 });
      check("…a click on a result goes to its hearing", [await open(), await held()], [false, "26STCV09999"]);
      await ask("zzz");
      check("no case: it says so", [await found(), /^No case matches/.test(await shell.textContent(".case-switch-dialog .cs-foot"))], [[], true]);
      await shell.keyboard.press("Control+k");
      check("…and Ctrl+K again closes it", await open(), false);
      // Ctrl+K is one of Home's keys: off with them, the button left.
      await shell.click("#home-settings");
      check("the settings item lists Ctrl+K with Home's keys", await shell.$eval("#home-keys-toggle", (b) => /Ctrl\+K: find any case/.test(b.title)), true);
      await shell.click("#home-keys-toggle");
      await shell.waitForFunction(() => !document.querySelector("#hearing-list .kb-cursor"), null, { timeout: 5000 });
      await shell.waitForTimeout(500);
      await shell.keyboard.press("Control+k");
      await shell.waitForTimeout(150);
      check("keyboard shortcuts off: Ctrl+K opens nothing, and the button no longer names it", [await open(), await shell.$eval("#case-switch", (b) => /Ctrl\+K/.test(b.title))], [false, false]);
      check("…nor does the search field's hint", await shell.$eval("#case-switch", (b) => [/Ctrl\+K/.test(b.innerText), b.querySelector(".cs-hint").hidden]), [false, true]);
      await shell.click("#case-switch");
      await shell.waitForSelector("dialog.case-switch-dialog[open]");
      await settle();
      await shell.keyboard.type("acme");
      await shell.waitForTimeout(60);
      await shell.keyboard.press("Enter");
      await shell.waitForFunction(() => !document.querySelector("dialog.case-switch-dialog"), null, { timeout: 5000 });
      await shell.waitForTimeout(300);
      check("…the button still finds a case and goes to it, in view, with nothing held", [await held(), await shell.evaluate(() => { const r = [...document.querySelectorAll("#hearing-list .hearing-row")].find((x) => x.querySelector(".ci-num").textContent === "25STCV12345"); const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= window.innerHeight; })], ["", true]);
      await shell.click("#home-settings");
      await shell.click("#home-keys-toggle");
      await shell.waitForTimeout(500);
      // As the next parts expect the list: off calendar and previous hidden, nothing held.
      await shell.click("#hearings-all");
      await shell.click("#hearings-past");
      await shell.waitForFunction(() => !document.querySelector("#hearing-list .hearing-past-head") && !document.querySelector("#hearing-list .hearing-row.mark-off"), null, { timeout: 10000 });
      await shell.evaluate(() => { document.activeElement && document.activeElement.blur(); });
      await shell.keyboard.press("Escape");
      await shell.evaluate(() => { window.__opened.length = 1; });
    }

    console.log("11. Show off calendar");
    check("the button counts them", await shell.textContent("#hearings-all"), "Show off calendar (1)");
    await shell.click("#hearings-all");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-item").length === 6, null, { timeout: 10000 });
    got = await rows();
    check("red says Off calendar", got.filter((r) => /Off/.test(r.status)).map((r) => r.status), ["Off calendar"]);
    check("…set apart", await shell.$$eval("#hearing-list .hearing-row.mark-off", (x) => x.length), 1);
    await shell.waitForFunction(() => document.querySelectorAll("#case-list .case-item").length === 1, null, { timeout: 10000 });
    check("the Case folders list unchanged", await caseNames(), ["Case Zeta"]);

    console.log("11b. Show previous: the hearings already past");
    // The owner (2026-11-20): "Add a button for showing previous motions next to the off calendar button".
    check("beside Show off calendar, counting the past ones", await shell.evaluate(() => { const b = document.getElementById("hearings-past"); return [b.hidden, b.textContent, b.previousElementSibling && b.previousElementSibling.id]; }), [false, "Show previous (1)", "hearings-all"]);
    check("…none shown until pressed", await shell.$$eval("#hearing-list .hearing-past-head", (x) => x.length), 0);
    await shell.click("#hearings-past");
    await shell.waitForFunction(() => !!document.querySelector("#hearing-list .hearing-past-head"), null, { timeout: 10000 });
    check("pressed: under the upcoming ones, a heading, then the past hearing", await shell.evaluate(() => {
      const kids = [...document.getElementById("hearing-list").children];
      const at = kids.findIndex((k) => k.classList.contains("hearing-past-head"));
      const after = kids.slice(at + 1).filter((k) => k.classList.contains("hearing-row")).map((k) => k.querySelector(".ci-num").textContent);
      const before = kids.slice(0, at).filter((k) => k.classList.contains("hearing-row")).length;
      return [before > 0, after];
    }), [true, ["21STCV01111"]]);
    check("…and the button says Hide", await shell.textContent("#hearings-past"), "Hide previous");
    // The owner (2026-11-20): "Show previous doesn't seem to do anything" — they came under every upcoming hearing, out of sight.
    await shell.waitForTimeout(900);
    check("…brought into view, and lit", await shell.evaluate(() => { const h = document.querySelector("#hearing-list .hearing-past-head"); const b = h.getBoundingClientRect(); return [b.top >= -1 && b.top < window.innerHeight, h.classList.contains("flash")]; }), [true, true]);
    check("…the summary still counts only what is ahead", /To work up/.test(await shell.textContent("#hearings-summary")) && !/To work up 5/.test(await shell.textContent("#hearings-summary")), true);
    await shell.click("#hearings-past");
    await shell.waitForFunction(() => !document.querySelector("#hearing-list .hearing-past-head"), null, { timeout: 10000 });
    check("pressed again: gone", await shell.textContent("#hearings-past"), "Show previous (1)");
    // The owner (2026-12-18): with all three header buttons showing, at 1200
    // and 1400px no button's words wrap out of its box and the goal line,
    // on its own row under the title, is not cut off.
    {
      const vp = shell.viewportSize();
      for (const width of [1200, 1400]) {
        await shell.setViewportSize({ width, height: vp.height }); await shell.waitForTimeout(300);
        check(`the Hearings header at ${width}px: three buttons each on one line, the goal line whole`, await shell.evaluate(() => {
          const btns = ["briefing-refresh", "hearings-all", "hearings-past"].map((id) => document.getElementById(id));
          const g = document.getElementById("hearings-goal");
          return [btns.every((b) => !b.hidden), btns.every((b) => b.scrollHeight <= b.clientHeight), !g.hidden && g.scrollWidth <= g.clientWidth];
        }), [true, true, true]);
      }
      await shell.setViewportSize(vp); await shell.waitForTimeout(300);
    }

    console.log("12. every folder on a hearing: no Case folders list");
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      await dl.removeEntry("Case Zeta", { recursive: true });
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => document.getElementById("case-folders").hidden, null, { timeout: 10000 });
    check("the list is hidden", await shell.evaluate(() => document.getElementById("case-folders").hidden), true);

    console.log("13. a sticky note on every row: filled where the Date cell has a note");
    const doeRow = '#hearing-list .hearing-row:has(.ri-name:has-text("24STCV00777 Doe v. Globex"))';
    const doe = shell.locator(doeRow);
    check("every row has one", await shell.$$eval("#hearing-list .hearing-row", (rs) => rs.every((r) => r.querySelectorAll(".ci-note").length === 1)), true);
    check("filled only on Doe v. Globex", await shell.$$eval("#hearing-list .ci-note.has", (x) => x.map((n) => n.closest(".hearing-row").querySelector(".ri-name").textContent.includes("Doe v. Globex"))), [true]);
    const opened = (await shell.evaluate(() => window.__opened.length));
    await doe.locator(".ci-note").click();
    check("a click opens the note under the row, to read and change", await shell.evaluate(() => { const n = [...document.querySelectorAll(".hearing-note")].find((x) => !x.hidden); return n ? n.querySelector("textarea").value : null; }), "Check POS");
    check("…and opens nothing else", await shell.evaluate(() => window.__opened.length), opened);
    await doe.locator(".ci-note").click();
    check("a second click closes it", await shell.evaluate(() => [...document.querySelectorAll(".hearing-note")].every((x) => x.hidden)), true);
    // An empty note shows on the row under the pointer or selected, and the
    // row's labelled buttons carry one too (it was drawn at opacity 0 always).
    const vance = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("Vance v. Stark"))');
    await shell.mouse.move(5, 5);
    const shown = () => vance.locator(".ci-note").evaluate((n) => +getComputedStyle(n).opacity > 0.5);
    for (let k = 0; k < 20 && (await shown()); k++) await new Promise((r) => setTimeout(r, 50));
    check("an empty note is not drawn on a row at rest", await shown(), false);
    await vance.locator(".ci-case").hover();
    for (let k = 0; k < 20 && !(await shown()); k++) await new Promise((r) => setTimeout(r, 50));
    check("…and is under the pointer", await shown(), true);
    await vance.locator(".ci-case").click();
    await doe.locator(".ci-case").click();
    await doe.locator(".ci-note").click();
    check("…which opens the note", await shell.evaluate(() => { const n = [...document.querySelectorAll(".hearing-note")].find((x) => !x.hidden); return n ? n.querySelector("textarea").value : null; }), "Check POS");
    if (process.env.SHOT_DIR) await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with a note open.png") });
    await doe.locator(".ci-note").click();
    check("…and closes it", await shell.evaluate(() => [...document.querySelectorAll(".hearing-note")].every((x) => x.hidden)), true);
    await doe.locator(".ci-case").click();
    // A note written on a row that has none, then taken off again.
    const bare = shell.locator('#hearing-list .hearing-row:not(.mark-off):has(.ci-note:not(.has))').first();
    const bareName = (await bare.locator(".ri-name").getAttribute("title"));
    const noteOf = async (name) => {
      const bytes = await shell.evaluate(async () => [...new Uint8Array(await (await (await (await navigator.storage.getDirectory()).getFileHandle("Hearings.xlsx")).getFile()).arrayBuffer())]);
      const h = (await readHearings(new Uint8Array(bytes))).hearings.find((x) => x.caseName === name);
      return h ? [h.note, new Date(h.date).getDate()] : null;
    };
    const dayBefore = (await noteOf(bareName))[1];
    await bare.locator(".ci-note").click();
    await shell.locator(".hearing-note:not([hidden]) textarea").fill("Tentative posted");
    await shell.locator(".hearing-note:not([hidden]) .note-save").click();
    for (let k = 0; k < 100 && (await noteOf(bareName))[0] !== "Tentative posted"; k++) await new Promise((r) => setTimeout(r, 100));
    check("Save writes it into the sheet's Date cell, the date kept", await noteOf(bareName), ["Tentative posted", dayBefore]);
    await shell.waitForFunction((n) => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.querySelector(".ri-name").title === n && r.querySelector(".ci-note.has")), bareName, { timeout: 10000 });
    check("…and the note fills in", true, true);
    await shell.locator(`#hearing-list .hearing-row:has(.ci-note.has) .ri-name[title="${bareName}"]`).first().locator("xpath=ancestor::*[contains(@class,'hearing-row')]").locator(".ci-note").click();
    await shell.locator(".hearing-note:not([hidden]) .note-remove").click();
    for (let k = 0; k < 100 && (await noteOf(bareName))[0] !== ""; k++) await new Promise((r) => setTimeout(r, 100));
    check("Remove note takes it out, the date as it was", await noteOf(bareName), ["", dayBefore]);

    console.log("14. Off calendar and On calendar, written into the sheet");
    const sheetNow = async () => {
      const bytes = await shell.evaluate(async () => [...new Uint8Array(await (await (await (await navigator.storage.getDirectory()).getFileHandle("Hearings.xlsx")).getFile()).arrayBuffer())]);
      return (await readHearings(new Uint8Array(bytes))).hearings.find((x) => x.caseName.startsWith("24STCV00777"));
    };
    await pick(doe);
    check("the row offers Off calendar", await doe.locator(".ci-cal").getAttribute("aria-label"), "Off calendar");
    await doe.locator(".ci-cal").click();
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("24STCV00777") && r.querySelector(".ci-cal").getAttribute("aria-label") === "On calendar"), null, { timeout: 10000 });
    check("the sheet's row is filled red", (await sheetNow()).mark, "off");
    check("…its note and link kept", [(await sheetNow()).note, (await sheetNow()).url], ["Check POS", "https://civil.lacourt.org/ecourt/ecms/case?id=222"]);
    check("the row says Off calendar", await doe.locator(".ci-status").textContent(), "Off calendar");
    // Excel holding the workbook: the write is refused.
    await shell.evaluate(() => {
      window.__realWritable = FileSystemFileHandle.prototype.createWritable;
      FileSystemFileHandle.prototype.createWritable = async function () { if (this.name === "Hearings.xlsx") throw new DOMException("The file is in use", "NoModificationAllowedError"); return window.__realWritable.apply(this, arguments); };
    });
    await doe.locator(".ci-cal").click();
    await shell.waitForFunction(() => /waiting to be written/.test(document.getElementById("hearings-summary").textContent), null, { timeout: 10000 });
    check("while Excel holds it: shown on calendar here, and said to be waiting", [await doe.locator(".ci-cal").getAttribute("aria-label"), await doe.locator(".ci-status.waiting").count() === 1], ["Off calendar", true]);
    check("…the sheet not yet changed", (await sheetNow()).mark, "off");
    await shell.evaluate(() => { FileSystemFileHandle.prototype.createWritable = window.__realWritable; window.dispatchEvent(new Event("focus")); });
    await shell.waitForFunction(() => !/waiting to be written/.test(document.getElementById("hearings-summary").textContent), null, { timeout: 10000 });
    check("once Excel lets go, the next look writes it: the red is off", (await sheetNow()).mark, "");

    console.log("14b. Done: a ✓ here, the Motion Type and Case Name cells green in the sheet");
    const vanceRow = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("22STCV05555 Vance v. Stark"))');
    const vanceNow = async () => {
      const bytes = await shell.evaluate(async () => [...new Uint8Array(await (await (await (await navigator.storage.getDirectory()).getFileHandle("Hearings.xlsx")).getFile()).arrayBuffer())]);
      return (await readHearings(new Uint8Array(bytes))).hearings.find((x) => x.caseName.startsWith("22STCV05555"));
    };
    await pick(vanceRow);
    check("the row offers Done", await vanceRow.locator(".ci-done").getAttribute("aria-label"), "Done");
    await shell.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = async (t) => { window.__copied.push(t); }; });
    await vanceRow.locator(".ci-done").click();
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("22STCV05555") && r.querySelector(".ci-done-mark")), null, { timeout: 10000 });
    check("…a ✓ before its name, and it stays listed", [await vanceRow.locator(".ci-done-mark").count(), await vanceRow.locator(".ci-done").getAttribute("aria-pressed")], [1, "true"]);
    const vanceCopied = await shell.evaluate(() => window.__copied);
    check("…its email subject on the clipboard", vanceCopied.length === 1 && / - 22STCV05555 - VANCE VS STARK( - |$)/.test(vanceCopied[0]) && /^\d{1,2}\/\d{1,2}\/\d{4} - /.test(vanceCopied[0]) ? "ok" : vanceCopied, "ok");
    check("…and the toast says so", /Subject copied: /.test(await shell.locator("#shell-toast").textContent()), true);
    // No ruling panel any more (the owner, 2026-12-18: "Cut the ruling feature").
    check("…and nothing is asked for under the row", await shell.$$eval("#hearing-list .hearing-ruling, #hearing-list .ci-rulings-chip, #hearing-list .ci-ruling", (x) => x.length), 0);
    // Its day, every hearing on it done, folds to its band (nothing open under the row holds it now): opened to reach the row.
    if (await shell.$("#hearing-list .hearing-day.folded")) { await shell.click("#hearing-list .hearing-day.folded"); await vanceRow.waitFor({ state: "visible", timeout: 5000 }); }
    if (!(await vanceRow.locator(".hearing-tools").count())) { await vanceRow.locator(".ci-case").click(); await vanceRow.locator(".hearing-tools").waitFor({ timeout: 5000 }); }
    check("…the sheet's row reads as done", (await vanceNow()).mark, "done");
    check("…its Zip in Downloads pill gone: a done case says nothing of being downloaded", await vanceRow.locator(".ci-status").isVisible(), false);
    await vanceRow.locator(".ci-done").click();
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("22STCV05555") && !r.querySelector(".ci-done-mark")), null, { timeout: 10000 });
    check("pressed again: not done, here and in the sheet", [await vanceRow.locator(".ci-done-mark").count(), (await vanceNow()).mark], [0, ""]);
    check("…and the pill back", await vanceRow.locator(".ci-status").textContent(), "Zip in Downloads");

    console.log("14c. the briefing E-Court Suite reports, on each hearing's row");
    const iso = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const st = (state, note = "", due = -2) => ({ due: inDays(due), filed: state === "filed" || state === "late" ? inDays(-3) : null, state, note, manual: false });
    const putBriefing = (entries, refresh = null) => shell.evaluate(async ({ entries, refresh }) => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const w = await (await dl.getFileHandle("E-Court Briefing Status.json", { create: true })).createWritable();
      await w.write(JSON.stringify({ version: 1, written: Date.now(), refresh, entries })); await w.close();
      window.dispatchEvent(new Event("focus"));
    }, { entries, refresh });
    const acmeRowB = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("25STCV12345 ACME"))');
    const doeRowB = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("24STCV00777 Doe"))');
    const janeRowB = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("26STCV09999 Jane Doe"))');
    // The owner's spec (2026-12-18): a cell a paper under Mot, Opp and Rep, each
    // its DUE date with a mark: "✓ 12/8" filed, "12/8" not due, "? 12/8" not
    // posted yet, "✗ 12/8" missing, "! 12/8" late, "~12/8" worked out, "–" none.
    const chipsOf = (row) => row.locator(".ci-brief .bc").evaluateAll((cs) => cs.map((c) => [c.textContent.replace(/\u2009/g, " "), (c.className.match(/st-(\w+)/) || [])[1] || "none"]));
    const md = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed", "", -12), opp: st("filed", "", -6), reply: st("missing", "Not Filed"), at: Date.now() },
      { caseNumber: "24STCV00777", day: iso(inDays(2)), motionType: "MSJ", key: "b", kind: "motion", motion: st("filed"), opp: st("pending", "Not Posted Yet"), reply: null, at: Date.now() },
    ]);
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-brief:not(.computed) .bc:not(.bc-none)").length >= 5, null, { timeout: 15000 });
    check("each hearing's Motion, Opposition and Reply: a cell each, the due date and a mark", await chipsOf(acmeRowB), [[`✓ ${md(inDays(-12))}`, "filed"], [`✓ ${md(inDays(-6))}`, "filed"], [`✗ ${md(inDays(-2))}`, "missing"]]);
    check("…an opposition not posted yet is unsure, not missing, and no reply expected is a dash", await chipsOf(doeRowB), [[`✓ ${md(inDays(-2))}`, "filed"], [`? ${md(inDays(-2))}`, "unposted"], ["–", "none"]]);
    // The owner (2026-11-20): "It should also show the time of most recent update".
    check("…when it was last updated, first in the briefing's hover and on each cell's, not in the row", [/^Last updated \d{1,2}:\d\d\s?[AP]M\n/.test(await acmeRowB.locator(".ci-brief").getAttribute("title")), /Last updated /.test(await acmeRowB.locator(".ci-brief .bc").first().getAttribute("title")), await acmeRowB.locator(".ci-brief-at").count()], [true, true, 0]);
    const dueOf = (ms) => shell.evaluate((ms) => { const d = new Date(ms); return `Due ${d.getMonth() + 1}/${d.getDate()}`; }, ms);
    check("…a paper missing boxed, one filed with no box", await acmeRowB.locator(".ci-brief .bc").evaluateAll((cs) => cs.map((c) => getComputedStyle(c).borderTopColor === "rgba(0, 0, 0, 0)")), [true, true, false]);
    check("…an unposted one dashed", await doeRowB.locator(".ci-brief .bc").nth(1).evaluate((c) => getComputedStyle(c).borderTopStyle), "dashed");
    check("…and the cells whole in their column", await shell.$$eval("#hearing-list .ci-brief", (bs) => bs.every((b) => b.scrollWidth <= b.clientWidth + 0.5)), true);
    // The owner (2026-12-13): the opposition and reply due dates from the hearing
    // date. A hearing the extension has not reported shows them worked out
    // (viewer/deadlines.js), "~" before each, and says where they came from.
    {
      const want = scheduleFor("Motion to Compel", inDays(3), "26STCV09999");
      check("…a hearing the extension has not reported: its due dates worked out from the hearing day, ~ before each", await chipsOf(janeRowB),
        [[`~${md(want.motionDue)}`, "pending"], [`~${md(want.oppDue)}`, "pending"], [`~${md(want.replyDue)}`, "pending"]]);
      check("…and the hover says PDF+ worked them out and how to get the rest", [await janeRowB.locator(".ci-brief").evaluate((b) => b.classList.contains("computed")), /Worked out by PDF\+ from the hearing date under Code Civ\. Proc\. § 1005\(b\)/.test(await janeRowB.locator(".ci-brief").getAttribute("title")), /Refresh from eCourt/.test(await janeRowB.locator(".ci-brief").getAttribute("title"))], [true, true, true]);
      check("…a note above the list says what ~ means", /~ dates are calculated; eCourt has not been checked for \d+ hearings?\./.test(await shell.textContent("#hearings-calc")), true);
      check("…a row done or off calendar gets none", await shell.$$eval("#hearing-list .hearing-row", (rs) => rs.filter((r) => r.querySelector(".ci-done-mark") || r.classList.contains("off")).every((r) => !r.querySelector(".ci-brief.computed"))), true);
    }
    await shell.setViewportSize({ width: 2560, height: 1400 }); await shell.waitForTimeout(300);
    check("…the briefing in one column down the list, whatever the status beside it", await shell.$$eval("#hearing-list .ci-brief", (bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().left))).size), 1);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);
    check("…and the summary counts the briefing not filed", /Briefing not filed 1/.test(await shell.textContent("#hearings-summary")), true);
    // A motion to vacate the default with an OSC Re: Default Judgment set in the same case (E-Court Suite's defaultConflict).
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed", "", -12), opp: st("filed", "", -6), reply: st("missing", "Not Filed"), defaultConflict: { label: "OSC Re: Default Judgment", day: "", iso: iso(inDays(9)), caption: "Order to Show Cause Re: Default Judgment" }, at: Date.now() },
      { caseNumber: "24STCV00777", day: iso(inDays(2)), motionType: "MSJ", key: "b", kind: "motion", motion: st("filed"), opp: st("pending", "Not Posted Yet"), reply: null, at: Date.now() },
    ]);
    await shell.waitForSelector("#hearing-list .ci-brief-wide .ci-chip", { timeout: 15000 });
    const setWant = (await dueOf(inDays(9))).replace(/^Due/, "Set");
    check("a default-judgment OSC set in the same case: a red chip across the briefing, its date in it", await acmeRowB.locator(".ci-brief-wide .ci-chip").evaluateAll((cs) => cs.map((c) => [c.querySelector(".cc-label").textContent, c.className.includes("st-missing"), c.querySelector(".cc-due").textContent])), [["OSC DJ !", true, setWant]]);
    check("…every chip whole in its column", await shell.$$eval("#hearing-list .ci-brief", (bs) => bs.every((b) => { const c = b.getBoundingClientRect(); return [...b.querySelectorAll(".ci-chip, .bc")].every((x) => x.getBoundingClientRect().right <= c.right + 0.5); })), true);
    if (process.env.SHOT_DIR) await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with a default conflict chip.png") });
    // Other motions set in the same case on other days (E-Court Suite's otherMotions): a quiet chip by the name.
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed", "", -12), opp: st("filed", "", -6), reply: st("pending"), otherMotions: [{ caption: "Motion to Compel Further Discovery Responses", iso: iso(inDays(23)) }, { caption: "Motion for Summary Judgment", iso: iso(inDays(75)) }, { caption: "Motion to Strike", iso: iso(inDays(-3)) }], at: Date.now() },
      { caseNumber: "24STCV00777", day: iso(inDays(2)), motionType: "MSJ", key: "b", kind: "motion", motion: st("filed"), opp: st("pending", "Not Posted Yet"), reply: null, otherMotions: [{ caption: "Motion to Seal", iso: iso(inDays(30)) }], at: Date.now() },
    ]);
    await shell.waitForSelector("#hearing-list .ci-also-chip", { timeout: 15000 });
    check("other motions set in the case: counted by the name, the past one left out, each listed on the hover", [await acmeRowB.locator(".ci-also-chip").textContent(), (await acmeRowB.locator(".ci-also-chip").getAttribute("title")).split("\n").slice(1).map((l) => l.replace(/^• \S+\s+/, ""))], ["Also set: 2 motions", ["Motion to Compel Further Discovery Responses", "Motion for Summary Judgment"]]);
    check("…a single one is named on the chip", /^Also set: Motion to Seal \d+\/\d+/.test(await doeRowB.locator(".ci-also-chip").textContent()), true);
    check("…and a hearing with none reported has no chip", await janeRowB.locator(".ci-also-chip").count(), 0);
    if (process.env.SHOT_DIR) await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with other motions set in a case.png") });
    // Two motions the same day, on one row as Copy All writes it: a line of cells each, led by its tag, and a badge.
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer - without Motion to Strike", key: "a", kind: "motion", motion: st("filed"), opp: st("filed"), reply: st("missing", "Not Filed"), at: Date.now() },
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer to Cross-Complaint", key: "a2", kind: "motion", motion: st("filed"), opp: st("pending"), reply: null, at: Date.now() },
      { caseNumber: "24STCV00777", day: iso(inDays(2)), motionType: "MSJ", key: "b", kind: "motion", motion: st("filed"), opp: st("pending", "Not Posted Yet"), reply: null, at: Date.now() },
    ]);
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-brief-tag").length === 2, null, { timeout: 15000 });
    check("two motions the same day: a line of cells a motion, each led by its tag", [await acmeRowB.locator(".ci-brief-tag").allTextContents(), (await chipsOf(acmeRowB)).map((c) => c[0].replace(/ .*/, ""))],
      [["Demurrer", "Demurrer"], ["✓", "✓", "✗", "✓", md(inDays(-2)), "–"]]);
    check("…and a badge by the name, as the case page's", await acmeRowB.locator(".ci-motions-chip").textContent(), "⚠ 2 motions");
    check("…a case with one motion: as before, no tag, no badge", [await doeRowB.locator(".ci-brief-tag").count(), await doeRowB.locator(".ci-motions-chip").count()], [0, 0]);
    check("…every cell whole in its column", await shell.$$eval("#hearing-list .ci-brief", (bs) => bs.every((b) => { const c = b.getBoundingClientRect(); return [...b.querySelectorAll(".bc, .ci-chip")].every((x) => x.getBoundingClientRect().right <= c.right + 0.5); })), true);
    await shell.setViewportSize({ width: 1600, height: 900 }); await shell.waitForTimeout(400);
    check("…and, on a wide screen, the cells of every row start in one line", await shell.$$eval("#hearing-list .ci-brief", (bs) => new Set(bs.map((b) => b.querySelector(".bc")).filter(Boolean).map((x) => Math.round(x.getBoundingClientRect().left))).size), 1);
    check("…whole there too", await shell.$$eval("#hearing-list .ci-brief", (bs) => bs.every((b) => { const c = b.getBoundingClientRect(); return [...b.querySelectorAll(".bc, .ci-chip")].every((x) => x.getBoundingClientRect().right <= c.right + 0.5); })), true);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);
    // The case page works the reply out again: it is in.
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed"), opp: st("filed"), reply: st("filed"), at: Date.now() },
    ]);
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .ci-brief .bc.st-filed")].length >= 3 && !document.querySelector("#hearing-list .ci-brief-tag"), null, { timeout: 15000 });
    const due2 = md(inDays(-2));
    check("updated: the file written again, the row says so on the next look", await chipsOf(acmeRowB), [[`✓ ${due2}`, "filed"], [`✓ ${due2}`, "filed"], [`✓ ${due2}`, "filed"]]);
    check("…and the count goes", /briefing not filed/.test(await shell.textContent("#hearings-summary")), false);
    // The owner (2026-12-13): "flag late papers on Home". An opposition filed two days after its date.
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed", "", -20), opp: { due: inDays(-9), filed: inDays(-7), state: "late", note: "", manual: false }, reply: st("pending", "", 1), at: Date.now() },
      { caseNumber: "24STCV00777", day: iso(inDays(2)), motionType: "MSJ", key: "b", kind: "motion", motion: st("filed"), opp: st("filed"), reply: st("missing", "Not Filed"), at: Date.now() },
    ]);
    await shell.waitForFunction(() => /Filed late/.test(document.getElementById("hearings-summary").textContent), null, { timeout: 15000 });
    check("a paper filed late: counted in the summary, apart from one not filed", [/Filed late 1/.test(await shell.textContent("#hearings-summary")), /Briefing not filed 1/.test(await shell.textContent("#hearings-summary"))], [true, true]);
    check("…its cell red, the hover saying how many court days late", [await chipsOf(acmeRowB), /court days? late/.test(await acmeRowB.locator(".ci-brief .bc").nth(1).getAttribute("title"))], [[[`✓ ${md(inDays(-20))}`, "filed"], [`! ${md(inDays(-9))}`, "late"], [md(inDays(1)), "pending"]], true]);
    if (process.env.SHOT_DIR) await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with a late paper and worked out dates.png") });
    await shell.locator("#hearings-summary .hs-pill", { hasText: "Filed late" }).click();
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-row").length === 1, null, { timeout: 10000 });
    check("…the pill shows only those hearings", await shell.$$eval("#hearing-list .hearing-row .ri-name", (ns) => ns.map((n) => n.textContent.slice(0, 11))), ["25STCV12345"]);
    await shell.locator("#hearings-summary .hs-pill", { hasText: "Filed late" }).click();
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-row").length > 1, null, { timeout: 10000 });
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed"), opp: st("filed"), reply: st("filed"), at: Date.now() },
    ]);
    await shell.waitForFunction(() => !/Filed late/.test(document.getElementById("hearings-summary").textContent), null, { timeout: 15000 });

    console.log("14d. the background refresh, and Refresh briefing");
    await putBriefing([
      { caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed"), opp: st("filed"), reply: st("filed"), at: Date.now() },
    ], { at: Date.now(), state: "done", cases: 9, how: "hourly" });
    await shell.waitForFunction(() => /Briefing checked/.test(document.getElementById("hearings-summary").textContent), null, { timeout: 15000 });
    check("the summary says when E-Court Suite last checked", await shell.$eval("#hearings-summary .hs-refresh", (e) => [e.textContent.startsWith("Briefing checked "), /9 hearings on the next five court days/.test(e.title)]), [true, true]);
    await putBriefing([], { at: Date.now(), state: "failed", reason: "signin", how: "hourly" });
    await shell.waitForFunction(() => /sign-in needed/.test(document.getElementById("hearings-summary").textContent), null, { timeout: 15000 });
    check("…and when it could not: eCourt sign-in needed, as a warning", await shell.$eval("#hearings-summary .hs-refresh", (e) => [e.textContent, e.classList.contains("tone-warn")]), ["Briefing not checked: eCourt sign-in needed", true]);
    const before = await shell.evaluate(() => window.__opened.length);
    await shell.click("#briefing-refresh");
    check("Refresh briefing opens the eCourt page E-Court Suite answers", (await shell.evaluate(() => window.__opened)).slice(before), ["https://civil.lacourt.org/#lac-refresh-briefing"]);

    console.log("14d2. a new filing posted, and the case folder's PDFs not up");
    const filingChip = () => acmeRowB.locator(".ci-newfiling-chip");
    const acmePut = (name, data) => shell.evaluate(async ({ name, data }) => {
      const acme = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getDirectoryHandle("25STCV12345 ACME");
      if (data == null) await acme.removeEntry(name);
      else { const w = await (await acme.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); }
      window.dispatchEvent(new Event("focus"));
    }, { name, data });
    const acmeEntry = (o) => ({ caseNumber: "25STCV12345", day: iso(inDays(2)), motionType: "Demurrer", key: "a", kind: "motion", motion: st("filed"), opp: st("filed"), reply: st("missing", "Not Filed"), at: Date.now(), ...o });
    await putBriefing([acmeEntry({})]);
    await shell.waitForTimeout(1500);
    check("an opposition on file since before: no flag", await filingChip().count(), 0);
    await putBriefing([acmeEntry({ opp: { ...st("filed"), seen: Date.now() } })]);
    await shell.waitForFunction(() => !!document.querySelector("#hearing-list .ci-newfiling-chip"), null, { timeout: 15000 });
    check("an opposition posted since, the folder no fuller: flagged by the name", [await filingChip().textContent(), /held 1 PDF then and holds 1 now/.test(await filingChip().getAttribute("title"))], ["New Opp", true]);
    check("…and counted in the summary", /New filing to download 1/.test(await shell.textContent("#hearings-summary")), true);
    check("…apart from the Downloads marker", await acmeRowB.locator(".ci-dl-chip").count(), 0);
    // The owner (2026-12-01): "the new filing button should open ecourt when
    // clicked, and only then disappear".
    await acmePut("Opposition.pdf", "%PDF-1.4 stand-in");
    await shell.waitForFunction(() => /holds 2 now/.test(document.querySelector("#hearing-list .ci-newfiling-chip")?.title || ""), null, { timeout: 15000 });
    check("a PDF downloaded into the folder: the tag stays until clicked", await filingChip().textContent(), "New Opp");
    const openedNf = await shell.evaluate(() => window.__opened.length);
    await filingChip().click();
    await shell.waitForFunction(() => !document.querySelector("#hearing-list .ci-newfiling-chip"), null, { timeout: 15000 });
    check("…a click opens the case in eCourt, and only then the tag goes", (await shell.evaluate(() => window.__opened)).slice(openedNf).map((u) => /^https:\/\/civil\.lacourt\.org\//.test(u)), [true]);
    await acmePut("Opposition.pdf", null);
    await shell.waitForTimeout(1500);
    check("…and does not come back when a PDF is taken out later", await filingChip().count(), 0);
    // The owner (2026-12-07): "base it on when the first run ran".
    const seenOld = Date.now() - 5000;
    const p2 = (n, w = 2) => String(n).padStart(w, "0");
    const d0 = new Date();
    await acmePut("pdf_linker.log", `${d0.getFullYear()}-${p2(d0.getMonth() + 1)}-${p2(d0.getDate())} ${p2(d0.getHours())}:${p2(d0.getMinutes())}:${p2(d0.getSeconds())},${p2(d0.getMilliseconds(), 3)} [INFO] Run started for folder: Downloads/25STCV12345 ACME (provider=westlaw)\n`);
    await shell.waitForTimeout(1500);
    await putBriefing([acmeEntry({ reply: { ...st("filed"), seen: seenOld } })]);
    await shell.waitForTimeout(2500);
    check("a reply that appeared before the folder's first run: no flag", await filingChip().count(), 0);
    await acmePut("pdf_linker.log", null);
    await shell.waitForTimeout(1200);
    const later = Date.now();
    await putBriefing([acmeEntry({ opp: { ...st("filed"), seen: later - 60000 }, reply: { ...st("filed"), seen: later }, onlyMotion: true, docket: { count: 12, adds: [{ at: later, n: 2, names: ["Reply to Opposition", "Notice of Errata"] }] } })]);
    await shell.waitForFunction(() => !!document.querySelector("#hearing-list .ci-newfiling-chip"), null, { timeout: 15000 });
    check("the only motion on calendar: a reply and another filing posted", [await filingChip().textContent(), /Notice of Errata/.test(await filingChip().getAttribute("title"))], ["New Rep", true]);
    const openedNf2 = await shell.evaluate(() => window.__opened.length);
    await filingChip().click();
    await shell.waitForFunction(() => !document.querySelector("#hearing-list .ci-newfiling-chip"), null, { timeout: 15000 });
    check("…a click clears it, opening the case in eCourt", [await filingChip().count(), (await shell.evaluate(() => window.__opened)).length - openedNf2], [0, 1]);
    check("…in Chrome, not as a tab of PDF+", await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length), 0);
    await putBriefing([acmeEntry({ opp: st("filed"), reply: st("filed") })]);
    // The owner (2026-12-18): a filter for "cases that are completly ready to
    // work up, all antiicapted briefs have been filed" — by eCourt's report,
    // not by dates PDF+ worked out.
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearings-summary .hs-pill")].some((p) => /^Ready to work up/.test(p.textContent)), null, { timeout: 15000 });
    check("Ready to work up: counts the case with every paper on file, and no case on worked-out dates", await shell.$eval("#hearings-summary .hs-ready", (p) => p.textContent), "Ready to work up 1");
    await shell.locator("#hearings-summary .hs-ready").click();
    await shell.waitForFunction(() => document.querySelector("#hearings-summary .hs-ready")?.getAttribute("aria-pressed") === "true", null, { timeout: 15000 });
    if (process.env.SHOT_DIR) { await shell.evaluate(() => window.scrollTo(0, 0)); await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home filtered to Ready to work up.png") }); }
    check("…clicked: only that case listed, the filter underlined", [await shell.$$eval("#hearing-list .hearing-row .ci-num", (x) => x.map((e) => e.textContent)), await shell.$eval("#hearings-summary .hs-ready", (p) => getComputedStyle(p).borderBottomWidth)], [["25STCV12345"], "2px"]);
    await shell.locator("#hearings-summary .hs-ready").click();
    await shell.waitForFunction(() => document.querySelector("#hearings-summary .hs-ready")?.getAttribute("aria-pressed") === "false", null, { timeout: 15000 });

    console.log("14e. a Claude workflow run for the case, from PDF+");
    const acmeC = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("25STCV12345 ACME"))');
    await pick(acmeC);
    check("in a browser there is no Claude button: no path to give", await shell.$$eval("#hearing-list .ci-claude", (b) => b.length), 0);
    // As PDF+'s bridge answers where a folder is.
    await shell.evaluate(() => {
      window.pdfplusNative = { folderPath: async (req) => { window.__asked = req; return "C:\\Users\\Clerk\\Downloads\\" + [...req.chain].join("\\"); } };
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-claude").length > 0, null, { timeout: 15000 });
    const claudeOnAcme = await acmeC.locator(".ci-claude").getAttribute("aria-label");
    await pick(shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("22STCV05555"))'));
    const claudeOnVance = await shell.$$eval('#hearing-list .hearing-row', (rs) => rs.filter((r) => /22STCV05555/.test(r.textContent)).map((r) => !!r.querySelector(".ci-claude")));
    check("in PDF+, a Claude button on each hearing that carries its folder", [claudeOnAcme, claudeOnVance], ["Claude run", [false]]);
    await pick(acmeC);
    const opened0 = await shell.evaluate(() => window.__opened.length);
    await acmeC.locator(".ci-claude").click();
    await shell.waitForFunction((n) => window.__opened.length > n, opened0, { timeout: 10000 });
    const req = await shell.evaluate(async () => JSON.parse(await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getFileHandle("Claude Run Request.json")).getFile()).text()));
    check("the request left in Downloads: the case, its hearing, the folder and its place", [req.version, req.caseNumber, req.motion, req.hearingDate === iso(inDays(2)), req.folderName, req.folderPath], [1, "25STCV12345", "Demurrer", true, "25STCV12345 ACME", "C:\\Users\\Clerk\\Downloads\\25STCV12345 ACME"]);
    check("…and its eCourt page, so the run's chats open in the case's window", /^https:\/\/civil\.lacourt\.org\/ecourt\//.test(req.ecourtUrl || ""), true);
    check("…the place asked of PDF+ by the folder's own file", await shell.evaluate(() => [window.__asked.root, window.__asked.chain, typeof window.__asked.launcher.size]), ["Downloads", ["25STCV12345 ACME"], "number"]);
    check("claude.ai opened with the marker only, never the case", (await shell.evaluate(() => window.__opened)).slice(opened0), ["https://claude.ai/#cum-pdfplus-run"]);
    check("…with no workflow named where the Claude extension lists none", req.workflowId, undefined);
    // The owner (2026-11-20): "change the claude run button to a drop down menu
    // that lets me select the workflow to run".
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const w = await (await dl.getFileHandle("Claude Run Status.json", { create: true })).createWritable();
      await w.write(JSON.stringify({ version: 1, written: Date.now(), runs: [], workflows: [{ id: "wf-bench", name: "Bench memo" }, { id: "wf-tent", name: "Tentative ruling" }, { id: "bad id/1", name: "Nope" }] }));
      await w.close();
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForTimeout(1500);
    await pick(acmeC);
    await acmeC.locator(".ci-claude").click();
    await shell.waitForSelector(".ci-word-menu", { timeout: 5000 });
    check("the Claude button opens a menu of the extension's workflows, and the old way last", await shell.$$eval(".ci-word-menu .ci-word-item", (xs) => xs.map((x) => x.textContent)), ["Bench memo", "Tentative ruling", "Choose in the Claude extension…"]);
    const openedWf = await shell.evaluate(() => window.__opened.length);
    await shell.locator(".ci-word-menu .ci-word-item", { hasText: "Tentative ruling" }).click();
    await shell.waitForFunction((n) => window.__opened.length > n, openedWf, { timeout: 10000 });
    const req2 = await shell.evaluate(async () => JSON.parse(await (await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).getFileHandle("Claude Run Request.json")).getFile()).text()));
    check("…the one picked goes in the request, with the case and its date", [req2.workflowId, req2.workflowName, req2.caseNumber, req2.hearingDate === iso(inDays(2))], ["wf-tent", "Tentative ruling", "25STCV12345", true]);
    check("…and the menu closes", await shell.$$eval(".ci-word-menu", (m) => m.length), 0);
    await shell.evaluate(async () => { await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).removeEntry("Claude Run Status.json"); window.dispatchEvent(new Event("focus")); });
    // The owner (2026-12-12): "Add the ability in settings to hide the Claude run buttons."
    await pick(acmeC);
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-claude").length > 0, null, { timeout: 15000 });
    await shell.click("#home-settings");
    check("the settings menu offers to hide the Claude runs", await shell.$eval("#claude-buttons-toggle", (b) => [b.hidden, b.textContent, getComputedStyle(b).display !== "none"]), [false, "Hide Claude runs", true]);
    await shell.click("#claude-buttons-toggle");
    await shell.waitForFunction(() => !document.querySelectorAll("#hearing-list .ci-claude").length, null, { timeout: 15000 });
    check("…a press takes them off every hearing, and the menu closes", [await shell.$$eval("#hearing-list .ci-claude", (b) => b.length), await shell.$eval("#home-settings-menu", (m) => m.hidden), await shell.evaluate(() => document.getElementById("hearing-list").classList.contains("has-claude"))], [0, true, false]);
    await shell.evaluate(() => window.dispatchEvent(new Event("focus")));
    await shell.waitForTimeout(800);
    check("…and they stay off at the next look", await shell.$$eval("#hearing-list .ci-claude", (b) => b.length), 0);
    await shell.click("#home-settings");
    check("…the menu then offers to show them", await shell.$eval("#claude-buttons-toggle", (b) => b.textContent), "Show Claude runs");
    await shell.click("#claude-buttons-toggle");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-claude").length > 0, null, { timeout: 15000 });
    check("…and a second press puts them back", await shell.evaluate(() => localStorage.getItem("pdfplusHideClaudeRun")), null);
    await shell.evaluate(() => { delete window.pdfplusNative; });

    console.log("14f. the calendar E-Court Suite read, written into the sheet, with Undo");
    const putCalendar = (calendar) => shell.evaluate(async (calendar) => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const w = await (await dl.getFileHandle("E-Court Briefing Status.json", { create: true })).createWritable();
      await w.write(JSON.stringify({ version: 1, written: Date.now(), refresh: null, entries: [], calendar })); await w.close();
      window.dispatchEvent(new Event("focus"));
    }, calendar);
    const sheetRows = async () => {
      const bytes = await shell.evaluate(async () => [...new Uint8Array(await (await (await (await navigator.storage.getDirectory()).getFileHandle("Hearings.xlsx")).getFile()).arrayBuffer())]);
      return (await readHearings(new Uint8Array(bytes))).hearings;
    };
    // Changes are flagged three court days past the latest finished day (the
    // owner, 2026-12-28): day 3 finished, so day 5's is, whatever today is.
    const editSheet = async (pick, edit) => {
      const name = "Hearings.xlsx";
      const now = await shell.evaluate(async (n) => [...new Uint8Array(await (await (await (await navigator.storage.getDirectory()).getFileHandle(n)).getFile()).arrayBuffer())], name);
      const row = (await readHearings(new Uint8Array(now))).hearings.find(pick);
      const out = [...await edit(new Uint8Array(now), row)];
      await shell.evaluate(async ([n, b]) => { const w = await (await (await navigator.storage.getDirectory()).getFileHandle(n)).createWritable(); await w.write(new Uint8Array(b)); await w.close(); window.dispatchEvent(new Event("focus")); }, [name, out]);
      await shell.waitForTimeout(1500);
    };
    const setSheetMark = (num, mark) => editSheet((h) => h.caseNumber === num, (b, row) => markHearing(b, row, mark));
    await setSheetMark("26STCV09999", "done");
    const NEWURL = "https://civil.lacourt.org/ecourt/ecms/case?id=777";
    await putCalendar({ at: Date.now(), windowDays: 10, days: [
      { day: iso(inDays(2)), state: "ok", rows: [
        { motion: "Demurrer", caseText: "25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE", caseId: "111", url: "https://civil.lacourt.org/ecourt/ecms/case?id=111" },
        { motion: "MSJ", caseText: "24STCV00777 Doe v. Globex", caseId: "222", url: "https://civil.lacourt.org/ecourt/ecms/case?id=222" }] },
      { day: iso(inDays(3)), state: "ok", rows: [
        { motion: "Motion to Compel", caseText: "26STCV09999 Jane Doe v. Initech", caseId: "333", url: "https://civil.lacourt.org/ecourt/ecms/case?id=333" },
        { motion: "Motion to Strike", caseText: "23STCV04444 Roe v. Umbrella", caseNumber: "23STCV04444", caseId: "444" },
        { motion: "Motion to Quash Service of Summons", caseText: "26STCV07070 NEW v. ARRIVAL", caseId: "777", url: NEWURL }] },
      { day: iso(inDays(4)), state: "failed" },
      { day: iso(inDays(5)), state: "ok", rows: [] }],
      gone: [{ day: iso(inDays(5)), caseText: "22STCV05555 Vance v. Stark", caseNumber: "22STCV05555", reason: "off", status: "Not Held - Vacated by Court" }] });
    for (let k = 0; k < 150 && !(await sheetRows()).some((h) => h.caseName === "26STCV07070 NEW v. ARRIVAL"); k++) await new Promise((r) => setTimeout(r, 100));
    let rowsNow = await sheetRows();
    const added = rowsNow.find((h) => h.caseName === "26STCV07070 NEW v. ARRIVAL");
    check("the new hearing written into the sheet, on its day, linked to eCourt", added ? [iso(added.date), added.motion, added.url, added.mark] : null, [iso(inDays(3)), "Motion to Quash Service of Summons", NEWURL, ""]);
    check("the vacated one marked off calendar (red)", rowsNow.find((h) => h.caseName === "22STCV05555 Vance v. Stark").mark, "off");
    check("the rows already there left as they were", rowsNow.filter((h) => h.caseName !== "26STCV07070 NEW v. ARRIVAL").length, 7);
    // Folded to one line until opened (the owner, 2026-12-18), the changes counted on it.
    await shell.waitForFunction(() => !document.getElementById("calendar-changes").hidden && document.querySelector("#calendar-changes .cal-toggle"), null, { timeout: 15000 });
    check("Calendar changes starts folded: one line, the changes counted, Clear beside it (not inside)", await shell.$eval("#calendar-changes", (b) => { const t = b.querySelector(".cal-toggle"); const c = b.querySelector(".cal-clear"); return [t.tagName, t.getAttribute("aria-expanded"), t.querySelector(".cal-count").textContent, b.querySelectorAll(".cal-item").length, !!c && !t.contains(c), /^· from eCourt, /.test(b.querySelector(".cal-when").textContent)]; }), ["BUTTON", "false", "· 2 changes", 0, true, true]);
    await shell.locator("#calendar-changes .cal-toggle").click();
    await shell.waitForFunction(() => !document.getElementById("calendar-changes").hidden && document.querySelectorAll("#calendar-changes .cal-item").length >= 2, null, { timeout: 15000 });
    check("…a click opens it, and that is kept", [await shell.$eval("#calendar-changes .cal-toggle", (b) => b.getAttribute("aria-expanded")), await shell.evaluate(() => localStorage.getItem("pdfplusCalendarShut"))], ["true", "0"]);
    check("each change listed at the top of Hearings", await shell.$$eval("#calendar-changes .cal-item .cal-text", (x) => x.map((t) => t.textContent.replace(/,.*$/, "").replace(/ \(.*$/, "").replace(/:.*$/, ""))).then((l) => l.sort()), ["Added 26STCV07070 NEW v. ARRIVAL", "Off calendar " + new Date(inDays(5)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).split(",")[0]].sort());
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("NEW v. ARRIVAL")), null, { timeout: 15000 });
    check("…and the new hearing is on the list", true, true);
    // The owner (2026-11-24): "the calendar changes should come with their own links to those cases in e-court".
    // The owner (2026-11-24): "calendar changes should show the motion type".
    check("each change shows its motion, under the case", await shell.$$eval("#calendar-changes .cal-item", (ps) => ps.map((p) => p.querySelector(".cal-main .cal-motion")?.textContent || "").sort()), ["Demurrer", "Motion to Quash Service of Summons"]);
    const addedLink = shell.locator("#calendar-changes .cal-item.k-added .cal-ecourt");
    check("a change carries its case's eCourt link", await addedLink.count(), 1);
    await addedLink.click();
    check("…which opens the case's eCourt page in its case's window", (await shell.evaluate(() => window.__opened)).slice(-1)[0], NEWURL + "#pdfplus-case=26STCV07070");
    // A row of the sheet with no link of its own gets eCourt's from the calendar read.
    // Roe v. Umbrella's row has no link in the sheet; the calendar read has its case id.
    check("the fixture's Roe v. Umbrella row has no link of its own", rowsNow.find((h) => h.caseName === "23STCV04444 Roe v. Umbrella").url, "");
    const fillRow = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("23STCV04444"))');
    await fillRow.locator(".ci-case").click();
    await fillRow.locator(".hearing-tools").waitFor({ timeout: 5000 });
    check("a hearing the sheet does not link still has its eCourt button", await fillRow.locator(".hearing-tools .ci-ecourt").count(), 1);
    check("…which says where its link came from", /E-Court Suite read from eCourt's calendar/.test(await fillRow.locator(".hearing-tools .ci-ecourt").getAttribute("title")), true);
    await fillRow.locator(".hearing-tools .ci-ecourt").click();
    check("…and opens the case's eCourt page", (await shell.evaluate(() => window.__opened)).slice(-1)[0], "https://civil.lacourt.org/ecourt/ecms/case?id=444#pdfplus-case=23STCV04444");
    await shell.keyboard.press("Escape");
    // The owner (2026-11-20): "Change the still in download symbol to only show up after I mark the item done".
    check("a case still in Downloads but not done: no marker (it is still being worked)", await acmeRowB.evaluate((r) => [r.classList.contains("in-downloads"), !!r.querySelector(".ci-dl-chip")]), [false, false]);
    const roeRowB = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("23STCV04444"))');
    check("…one marked done and still in Downloads: marked, to be filed", await roeRowB.evaluate((r) => [r.classList.contains("in-downloads"), !!r.querySelector(".ci-dl-chip")]), [true, true]);
    check("…one not in Downloads is not", await janeRowB.evaluate((r) => r.classList.contains("in-downloads")), false);
    // The owner (2026-12-17): the Folders list only "when there is a tentative marked done that is still in downloads".
    // …and with none, the whole sidebar goes, its foot moved under the hearings (the owner, same day).
    const foldersUp = () => shell.evaluate(() => { const t = document.getElementById("folder-tree"), f = document.getElementById("home-foot"); return [!!t.getClientRects().length, !!f.getClientRects().length && !!f.querySelector(".home-more"), f.parentElement === t ? "sidebar" : f.parentElement.className]; });
    check("a done case still in Downloads: the Folders sidebar is up, its foot in it", await foldersUp(), [true, true, "sidebar"]);
    if (process.env.SHOT_DIR) {
      // The owner's look at the Dec 18 follow-up: both themes, three widths, the Folders sidebar up.
      const vp0 = shell.viewportSize();
      const calWas = await shell.evaluate(() => localStorage.getItem("pdfplusCalendarShut"));
      await shell.evaluate(() => { localStorage.setItem("pdfplusCalendarShut", "1"); const t = document.getElementById("shell-toast"); if (t) t.hidden = true; window.dispatchEvent(new Event("focus")); });
      await shell.waitForFunction(() => document.querySelector("#calendar-changes .cal-toggle")?.getAttribute("aria-expanded") === "false", null, { timeout: 15000 });
      for (const theme of ["dark", "light"]) {
        await shell.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        for (const width of [1200, 1400, 1600]) {
          await shell.setViewportSize({ width, height: 900 }); await shell.waitForTimeout(400);
          await shell.evaluate(() => window.scrollTo(0, 0));
          console.log(`  shot ${theme} ${width}: the list starts ${await shell.evaluate(() => Math.round(document.getElementById("hearing-list").getBoundingClientRect().top))}px down`);
          await shell.screenshot({ path: path.join(process.env.SHOT_DIR, `Home ${width} ${theme}.png`) });
        }
      }
      await shell.evaluate((v) => { document.documentElement.removeAttribute("data-theme"); localStorage.setItem("pdfplusCalendarShut", v); window.dispatchEvent(new Event("focus")); }, calWas);
      await shell.setViewportSize(vp0); await shell.waitForTimeout(300);
    }
    await pick(roeRowB);
    await roeRowB.locator(".ci-done").click();
    await shell.waitForFunction(() => document.querySelector(".home-app").classList.contains("no-folders"), null, { timeout: 10000 });
    check("…none: the sidebar goes, its foot under the hearings", await foldersUp(), [false, true, "home-main"]);
    // The owner (2026-12-17): "Now it is too left centered".
    const margins = () => shell.evaluate(() => { const h = document.getElementById("hearings").getBoundingClientRect(), f = document.getElementById("home-foot").getBoundingClientRect(); const sb = window.innerWidth - document.documentElement.clientWidth; return [Math.abs(h.left - (window.innerWidth - sb - h.right)) <= 2, Math.abs(f.left - h.left) <= 2]; });
    check("…the hearings centred in the window, the foot under them", await margins(), [true, true]);
    const vp = shell.viewportSize();
    await shell.setViewportSize({ width: 2560, height: 1400 }); await shell.waitForTimeout(300);
    check("…on a wide monitor too", await margins(), [true, true]);
    await shell.setViewportSize(vp); await shell.waitForTimeout(300);
    await shell.click("#home-foot .home-more summary");
    check("…where the help opens in place, in the page", await shell.evaluate(() => { const b = document.querySelector("#home-foot .home-more-body").getBoundingClientRect(), h = document.getElementById("hearings").getBoundingClientRect(); return [getComputedStyle(document.querySelector("#home-foot .home-more-body")).position, b.top >= h.bottom]; }), ["static", true]);
    await shell.click("#home-foot .home-more summary");
    if (process.env.SHOT_DIR) await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home without the Folders sidebar.png"), fullPage: true });
    await roeRowB.locator(".ci-done").click();
    await shell.waitForFunction(() => !document.querySelector(".home-app").classList.contains("no-folders") && [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("23STCV04444") && r.querySelector(".ci-dl-chip")), null, { timeout: 10000 });
    check("…marked done again: back, the foot with it", await foldersUp(), [true, true, "sidebar"]);
    await shell.keyboard.press("Escape");
    // The owner (2026-12-13), of the time logged for each case: "display how long it took after I mark finished".
    await shell.evaluate(() => {
      const d = new Date(), k = (n) => { const x = new Date(d.getTime() - n * 86400000); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
      localStorage.setItem("pdfplusCaseTime", JSON.stringify({ v: 1, cases: {
        "23STCV04444 Umbrella": { days: { [k(1)]: 2400, [k(0)]: 5700 }, text: { [k(0)]: 4200 }, last: Date.now() },
        "25STCV12345 ACME": { days: { [k(0)]: 3600 }, last: Date.now() },
      } }));
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-took").length > 0, null, { timeout: 15000 });
    check("a hearing marked done says how long its case folder took", await roeRowB.locator(".ci-took").textContent(), "Took 2 h 15 min · 1 h 5 min without text mode");
    check("…the days on its hover", /^2 h 15 min with 23STCV04444 Umbrella open in PDF\+ over 2 days \(/.test(await roeRowB.locator(".ci-took").getAttribute("title")), true);
    check("…one not done says nothing, whatever is logged", await acmeRowB.locator(".ci-took").count(), 0);
    check("…and its Downloads marker is as it was", await roeRowB.locator(".ci-dl-chip").count(), 1);
    // The owner (2026-12-22): with Claude runs on the case, from the first run to Done (viewer/motion-time.js).
    const spansBefore = await shell.evaluate(() => localStorage.getItem("pdfplusMotionSpans"));
    check("Done pressed noted its moment for the motion", await shell.evaluate(() => Object.entries(JSON.parse(localStorage.getItem("pdfplusMotionSpans")).spans).filter(([k, s]) => k.startsWith("23STCV04444|") && s.done > Date.now() - 600000).length), 1);
    await shell.evaluate(() => {
      const st = JSON.parse(localStorage.getItem("pdfplusMotionSpans"));
      const [k, s] = Object.entries(st.spans).find(([key]) => key.startsWith("23STCV04444|"));
      s.runs = { "run-1": s.done - 3 * 3600000 };
      st.spans = { [k]: s };
      localStorage.setItem("pdfplusMotionSpans", JSON.stringify(st));
      window.dispatchEvent(new Event("focus"));
    });
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .ci-took")].some((t) => t.textContent.includes("Took 3 h")), null, { timeout: 15000 });
    check("…with a Claude run on the case: from the first run to Done", await roeRowB.locator(".ci-took").textContent(), "Took 3 h");
    check("…the hover says so, and the time logged in PDF+", /^3 h from the first Claude run \(.*\nWith the case open in PDF\+: 2 h 15 min · 1 h 5 min without text mode\.$/s.test(await roeRowB.locator(".ci-took").getAttribute("title")), true);
    await shell.evaluate((v) => { localStorage.setItem("pdfplusMotionSpans", v); window.dispatchEvent(new Event("focus")); }, spansBefore);
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .ci-took")].some((t) => t.textContent.includes("without text mode")), null, { timeout: 15000 });
    if (process.env.SHOT_DIR) await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with the time a done case took.png") });
    // The owner (2026-12-13): the weeks ahead, weighed by the time logged per motion type (viewer/workload.js).
    // Folded to its one line until opened (the owner, 2026-12-18).
    await shell.waitForFunction(() => !document.getElementById("weeks-ahead").hidden && document.querySelector("#weeks-ahead .wa-head"), null, { timeout: 15000 });
    check("Weeks ahead starts folded: its heading and the heavy days, no grid", [await shell.$eval("#weeks-ahead .wa-head", (b) => b.getAttribute("aria-expanded")), await shell.$$eval("#weeks-ahead .wa-grid", (x) => x.length), await shell.$$eval("#weeks-ahead .wa-sum", (x) => x.length), await shell.evaluate(() => localStorage.getItem("pdfplusWorkloadShut"))], ["false", 0, 1, null]);
    await shell.locator("#weeks-ahead .wa-head").click();
    await shell.waitForSelector("#weeks-ahead .wa-grid", { timeout: 15000 });
    check("…a click opens it, and that is kept", [await shell.$eval("#weeks-ahead .wa-head", (b) => b.getAttribute("aria-expanded")), await shell.evaluate(() => localStorage.getItem("pdfplusWorkloadShut"))], ["true", "0"]);
    await shell.waitForFunction(() => !document.getElementById("weeks-ahead").hidden && /from 1 done/.test(document.querySelector("#weeks-ahead .wa-basis").textContent), null, { timeout: 15000 });
    check("Weeks ahead: the done hearing teaches its motion type its folder's time", await shell.$eval("#weeks-ahead .wa-basis", (e) => e.textContent), "Median time per motion, from 1 done: Strike 2 h 15 min");
    check("…kept by folder and hearing day, for when the hearing has left the list", await shell.evaluate(() => Object.entries(JSON.parse(localStorage.getItem("pdfplusWorkload")).samples).map(([k, v]) => [k.split("|")[0], v.tags, v.minutes, v.without])), [["23STCV04444 Umbrella", ["Strike"], 135, 65]]);
    check("…four weeks of five days", await shell.$$eval("#weeks-ahead .wa-week", (ws) => ws.map((w) => w.querySelectorAll(".wa-day").length)), [5, 5, 5, 5]);
    const openOnSheet = (await sheetRows()).filter((h) => h.date && !h.mark && h.date >= new Date().setHours(0, 0, 0, 0) && [1, 2, 3, 4, 5].includes(new Date(h.date).getDay()) && h.date < new Date().setHours(0, 0, 0, 0) + 21 * 86400000).length;
    check("…every weekday hearing still to work counted on its day", await shell.$$eval("#weeks-ahead .wa-day", (ds) => ds.reduce((a, d) => a + (Number((d.title.match(/(\d+) to work up/) || d.title.match(/: (\d+) hearings?\.(?!.*past)/) || [0, 0])[1]) || 0), 0)), openOnSheet);
    check("…each weighing the median of every motion until its own type is done", await shell.$$eval("#weeks-ahead .wa-day:not(.empty):not(.past):not(.alldone) .wa-day-load", (xs) => xs.every((x) => /^~?\d+ h( \d+ min)?$|^~?\d+ min$/.test(x.textContent))), true);
    const dayCell = shell.locator("#weeks-ahead .wa-day:not(:disabled)").first();
    const dayOf = await dayCell.getAttribute("data-day");
    check("…a day's cell names a day heading on the list", await shell.$$eval("#hearing-list .hearing-day", (hs, k) => hs.some((h) => h.dataset.day === k), dayOf), true);
    if (process.env.SHOT_DIR) {
      // A fuller picture: more motion types done, a usual day's work logged, and a heavier week.
      await shell.evaluate(() => {
        const d = new Date(), k = (n) => { const x = new Date(d.getTime() - n * 86400000); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
        const st = JSON.parse(localStorage.getItem("pdfplusWorkload"));
        const add = (name, n, tags, minutes) => { st.samples[`${name}|${k(n)}`] = { tags, minutes, without: minutes, day: k(n) }; };
        add("24STCV01010 Hooli", 9, ["Demurrer"], 55); add("24STCV02020 Stark", 12, ["Demurrer"], 75); add("23STCV03030 Wayne", 15, ["MSJ"], 200);
        add("23STCV04040 Wonka", 20, ["MSJ"], 260); add("25STCV05050 Soylent", 22, ["Compel"], 40); add("25STCV06060 Tyrell", 25, ["Quash Service"], 50);
        localStorage.setItem("pdfplusWorkload", JSON.stringify(st));
        const log = JSON.parse(localStorage.getItem("pdfplusCaseTime"));
        log.cases["Earlier work"] = { days: { [k(3)]: 9000, [k(4)]: 10800, [k(5)]: 7200, [k(6)]: 9600, [k(7)]: 8400 }, last: Date.now() };
        localStorage.setItem("pdfplusCaseTime", JSON.stringify(log));
        window.dispatchEvent(new Event("focus"));
      });
      await shell.waitForFunction(() => /from 7 done/.test(document.querySelector("#weeks-ahead .wa-basis").textContent), null, { timeout: 15000 });
      await shell.screenshot({ path: path.join(process.env.SHOT_DIR, "Home with the weeks ahead.png") });
      await shell.evaluate(() => { const log = JSON.parse(localStorage.getItem("pdfplusCaseTime")); delete log.cases["Earlier work"]; localStorage.setItem("pdfplusCaseTime", JSON.stringify(log)); });
    }
    await shell.locator("#weeks-ahead .wa-head").click();
    await shell.waitForFunction(() => !document.querySelector("#weeks-ahead .wa-grid"), null, { timeout: 15000 });
    check("…shut by its heading, the heavy days still said, and kept shut", [await shell.$eval("#weeks-ahead .wa-head", (b) => b.getAttribute("aria-expanded")), await shell.$$eval("#weeks-ahead .wa-sum", (x) => x.length), await shell.evaluate(() => localStorage.getItem("pdfplusWorkloadShut"))], ["false", 1, "1"]);
    await shell.locator("#weeks-ahead .wa-head").click();
    await shell.waitForSelector("#weeks-ahead .wa-grid", { timeout: 15000 });
    check("…and open again", await shell.evaluate(() => localStorage.getItem("pdfplusWorkloadShut")), "0");
    await shell.click("#home-settings");
    check("the settings menu turns case timing off", await shell.$eval("#case-time-toggle", (b) => [b.hidden, b.textContent]), [false, "Turn off case timing"]);
    await shell.click("#case-time-toggle");
    await shell.waitForFunction(() => !document.querySelectorAll("#hearing-list .ci-took").length, null, { timeout: 15000 });
    check("…off, no row says a time, and what was logged is kept", [await shell.$$eval("#hearing-list .ci-took", (x) => x.length), await shell.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("pdfplusCaseTime")).cases).length)], [0, 2]);
    await shell.click("#home-settings");
    check("…the menu then offers to turn it on", await shell.$eval("#case-time-toggle", (b) => b.textContent), "Turn on case timing");
    await shell.click("#case-time-toggle");
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-took").length > 0, null, { timeout: 15000 });
    check("…and on again, the time is back", await roeRowB.locator(".ci-took").textContent(), "Took 2 h 15 min · 1 h 5 min without text mode");
    // Undo: the row taken back out, and not added again on the next look.
    await shell.locator("#calendar-changes .cal-item.k-added button", { hasText: "Undo" }).click();
    for (let k = 0; k < 100 && (await sheetRows()).some((h) => h.caseName === "26STCV07070 NEW v. ARRIVAL"); k++) await new Promise((r) => setTimeout(r, 100));
    check("Undo takes the added row out of the sheet", (await sheetRows()).some((h) => h.caseName === "26STCV07070 NEW v. ARRIVAL"), false);
    await shell.evaluate(() => window.dispatchEvent(new Event("focus")));
    await shell.waitForTimeout(1500);
    check("…and the next look does not add it again", (await sheetRows()).some((h) => h.caseName === "26STCV07070 NEW v. ARRIVAL"), false);
    check("…the list says it was undone", await shell.$$eval("#calendar-changes .cal-item.k-added.undone", (x) => x.length), 1);
    await shell.locator("#calendar-changes .cal-item.k-off button", { hasText: "Undo" }).click();
    for (let k = 0; k < 100 && (await sheetRows()).find((h) => h.caseName === "22STCV05555 Vance v. Stark").mark; k++) await new Promise((r) => setTimeout(r, 100));
    check("Undo of an off calendar takes the red off", (await sheetRows()).find((h) => h.caseName === "22STCV05555 Vance v. Stark").mark, "");
    // The owner (2026-11-20): "Let's also add detection for when the hearing
    // date has moved". Home hands E-Court the sheet's hearings; E-Court says one
    // moved, on a day it did not read.
    await setSheetMark("26STCV09999", "");
    const listed = await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      try { return JSON.parse(await (await (await dl.getFileHandle("PDF+ Hearings Sheet.json")).getFile()).text()).hearings; } catch { return null; }
    });
    check("Home hands E-Court the sheet's hearings to check", !!listed && listed.some((h) => h.caseId === "333" && h.caseNumber === "26STCV09999"), true);
    const farDay = iso(inDays(40));
    // The owner (2026-12-13, the continuance tracker): its note goes with it.
    {
      const jane = shell.locator('#hearing-list .hearing-row:not(.mark-off):has(.ri-name[title*="Jane Doe v. Initech"])').first();
      await jane.locator(".ci-note").click();
      await shell.locator(".hearing-note:not([hidden]) textarea").fill("Sur-reply due 12/1");
      await shell.locator(".hearing-note:not([hidden]) .note-save").click();
      for (let k = 0; k < 100 && (await sheetRows()).find((h) => h.caseNumber === "26STCV09999").note !== "Sur-reply due 12/1"; k++) await new Promise((r) => setTimeout(r, 100));
    }
    await putCalendar({ at: Date.now(), windowDays: 10, days: [], gone: [
      { day: iso(inDays(3)), caseId: "333", caseNumber: "26STCV09999", caseText: "26STCV09999 Jane Doe v. Initech", motion: "Motion to Compel", reason: "moved", status: "Not Held - Continued - Stipulation", newDay: farDay, from: "sheet" }] });
    for (let k = 0; k < 150 && !(await sheetRows()).some((h) => h.caseNumber === "26STCV09999" && iso(h.date) === farDay); k++) await new Promise((r) => setTimeout(r, 100));
    rowsNow = await sheetRows();
    const janeOld = rowsNow.find((h) => h.caseNumber === "26STCV09999" && iso(h.date) === iso(inDays(3)));
    const janeNew = rowsNow.find((h) => h.caseNumber === "26STCV09999" && iso(h.date) === farDay);
    check("a hearing moved past the ten days: its old row marked red", janeOld && janeOld.mark, "off");
    check("…and written under its new day, linked", janeNew ? [janeNew.motion, janeNew.url] : null, ["Motion to Compel", "https://civil.lacourt.org/ecourt/ecms/case?id=333"]);
    check("…its note carried to the new row, which keeps its day", janeNew ? janeNew.note : null, "Sur-reply due 12/1");
    check("…and left on the old one", janeOld && janeOld.note, "Sur-reply due 12/1");
    await shell.waitForFunction(() => [...document.querySelectorAll("#calendar-changes .cal-item .cal-text")].some((t) => /^Moved /.test(t.textContent)), null, { timeout: 15000 });
    check("…listed as a move", await shell.$$eval("#calendar-changes .cal-item .cal-text", (x) => x.filter((t) => /^Moved /.test(t.textContent)).length), 1);
    check("…once, on the day it left: the row written forty days out is not flagged", await shell.$$eval("#calendar-changes .cal-item.k-added:not(.undone)", (x) => x.length), 0);
    await shell.evaluate(() => { const b = [...document.querySelectorAll("#hearing-list-toggle, #hearings-show-off, button")].find((x) => /^Show off calendar$/.test(x.textContent.trim())); if (b) b.click(); });
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .ci-status")].some((p) => /^Moved to /.test(p.textContent)), null, { timeout: 15000 });
    check("the old row says where it went", await shell.$$eval("#hearing-list .ci-status", (ps) => ps.filter((p) => /^Moved to /.test(p.textContent)).length), 1);
    check("…the new one where it came from", await shell.$$eval("#hearing-list .ci-where", (ws) => ws.some((w) => /Moved from /.test(w.textContent))), true);
    const resetChips = () => shell.$$eval("#hearing-list .hearing-row .ci-reset-chip", (cs) => cs.map((c) => [c.textContent, /Jane Doe v\. Initech/.test(c.closest(".hearing-row").querySelector(".ri-name").title), c.closest(".hearing-row").classList.contains("mark-off")]));
    check("the new row flags that the briefing schedule may have reset; the old row does not", await resetChips(), [["Briefing may have reset", true, false]]);
    check("…its hover says from when to when", /Continued from .+ to .+Code Civ\. Proc\. § 1005\(b\)/.test(await shell.locator("#hearing-list .ci-reset-chip").getAttribute("title")), true);
    if (process.env.SHOT_CONTINUED) { await shell.locator("#hearing-list .ci-reset-chip").scrollIntoViewIfNeeded(); await shell.screenshot({ path: process.env.SHOT_CONTINUED }); }
    await shell.locator("#hearing-list .ci-reset-chip").click();
    await shell.waitForFunction(() => !document.querySelector("#hearing-list .ci-reset-chip"), null, { timeout: 10000 });
    check("…a click says it was checked, and it stays gone", (await (async () => { await shell.evaluate(() => window.dispatchEvent(new Event("focus"))); await shell.waitForTimeout(1500); return resetChips(); })()).length, 0);
    await shell.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Hide off calendar$/.test(x.textContent.trim())); if (b) b.click(); });
    // Not flagged, the far row has no Undo on Home: taken out here for what follows.
    await editSheet((h) => h.caseNumber === "26STCV09999" && iso(h.date) === farDay, (b, row) => removeCalendarRow(b, row));
    for (const kind of ["off"]) {
      const undo = shell.locator(`#calendar-changes .cal-item.k-${kind}:not(.undone) button`, { hasText: "Undo" }).first();
      if (await undo.count()) await undo.click();
      await shell.waitForTimeout(800);
    }
    rowsNow = await sheetRows();
    check("…both undone: the new row out, the red off", [rowsNow.some((h) => h.caseNumber === "26STCV09999" && iso(h.date) === farDay), rowsNow.find((h) => h.caseNumber === "26STCV09999").mark], [false, ""]);
    // Gone from its day's agenda with no word why: a hearing to check. The
    // owner (2026-11-24): "if I then click off calendar, that should remove it
    // from calendar changes as there is no longer a conflict".
    await putCalendar({ at: Date.now(), windowDays: 10, days: [
      { day: iso(inDays(2)), state: "ok", rows: [{ motion: "Demurrer", caseText: "25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE", caseId: "111", url: "https://civil.lacourt.org/ecourt/ecms/case?id=111" }] }], gone: [] });
    const heldItem = shell.locator("#calendar-changes .cal-item.k-held", { hasText: "Doe v. Globex" });
    await heldItem.waitFor({ timeout: 15000 });
    check("a hearing gone from the agenda is listed to check, with Off calendar, Keep and eCourt", await heldItem.locator("button").allTextContents(), ["eCourt", "Off calendar", "Keep"]);
    // Folded, what needs a decision still shows; an ordinary change does not.
    await shell.locator("#calendar-changes .cal-toggle").click();
    await shell.waitForFunction(() => document.querySelector("#calendar-changes .cal-toggle")?.getAttribute("aria-expanded") === "false", null, { timeout: 15000 });
    check("Calendar changes folded: the hearing to check still shows, an added hearing does not", [await heldItem.count(), await shell.$$eval("#calendar-changes .cal-item:not(.k-held)", (x) => x.length), /^· \d+ changes?$/.test(await shell.textContent("#calendar-changes .cal-count"))], [1, 0, true]);
    await shell.locator("#calendar-changes .cal-toggle").click();
    await shell.waitForFunction(() => document.querySelector("#calendar-changes .cal-toggle")?.getAttribute("aria-expanded") === "true", null, { timeout: 15000 });
    await heldItem.locator(".cal-ecourt").click();
    check("…its eCourt link opens the case", (await shell.evaluate(() => window.__opened)).slice(-1)[0], "https://civil.lacourt.org/ecourt/ecms/case?id=222#pdfplus-case=24STCV00777");
    const doeCal = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("24STCV00777"))');
    const toggleCal = async () => {
      await doeCal.waitFor({ timeout: 15000 });
      await pick(doeCal);
      await doeCal.locator(".hearing-tools .ci-cal").click();
    };
    await toggleCal();
    await shell.waitForFunction(() => ![...document.querySelectorAll("#calendar-changes .cal-item.k-held")].some((p) => p.textContent.includes("Doe v. Globex")), null, { timeout: 15000 });
    check("marked off calendar on its row: no longer listed", await heldItem.count(), 0);
    await shell.keyboard.press("Escape");
    await shell.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Show off calendar/.test(x.textContent.trim())); if (b) b.click(); });
    await toggleCal();
    await heldItem.waitFor({ timeout: 15000 });
    check("…taken back on calendar: listed again", await heldItem.count(), 1);
    await shell.keyboard.press("Escape");
    await shell.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Hide off calendar$/.test(x.textContent.trim())); if (b) b.click(); });
    await heldItem.locator("button", { hasText: "Off calendar" }).click();
    await shell.waitForFunction(() => ![...document.querySelectorAll("#calendar-changes .cal-item.k-held")].some((p) => p.textContent.includes("Doe v. Globex")), null, { timeout: 15000 });
    check("…and its own Off calendar takes it off the list too", await heldItem.count(), 0);
    for (let k = 0; k < 100 && (await sheetRows()).find((h) => h.caseNumber === "24STCV00777").mark !== "off"; k++) await new Promise((r) => setTimeout(r, 100));
    check("…the row marked red in the sheet", (await sheetRows()).find((h) => h.caseNumber === "24STCV00777").mark, "off");
    // Put back on calendar for what follows; decided there, it is not listed again.
    await shell.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Show off calendar/.test(x.textContent.trim())); if (b) b.click(); });
    await toggleCal();
    for (let k = 0; k < 100 && (await sheetRows()).find((h) => h.caseNumber === "24STCV00777").mark; k++) await new Promise((r) => setTimeout(r, 100));
    await shell.waitForTimeout(800);
    check("…put back on calendar after its own Off calendar: not listed again", await heldItem.count(), 0);
    await shell.keyboard.press("Escape");
    await shell.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /^Hide off calendar$/.test(x.textContent.trim())); if (b) b.click(); });
    await putCalendar(null);

    console.log("14g. Claude workflow runs, from the Claude extension's file: a column on the case's row");
    const putRuns = (data) => shell.evaluate(async (data) => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      if (data == null) { try { await dl.removeEntry("Claude Run Status.json"); } catch { /* none */ } }
      else { const w = await (await dl.getFileHandle("Claude Run Status.json", { create: true })).createWritable(); await w.write(JSON.stringify(data)); await w.close(); }
      window.dispatchEvent(new Event("focus"));
    }, data);
    check("no file: no Claude column", await shell.evaluate(() => document.getElementById("hearing-list").classList.contains("has-runs")), false);
    await putRuns({ version: 1, written: Date.now(), runs: [
      { id: "r1", name: "25STCV12345 ACME — 11/20/26", template: "Tentative ruling", caseNumber: "25STCV12345", status: "running", phase: "awaiting-reply", progress: "Step 2 of 3 · Chat B — waiting for Claude", step: 2, total: 3, at: Date.now() - 60000, url: "https://claude.ai/chat/aaa",
        steps: [{ label: "1", chat: "Chat A", state: "done", ms: 252000 }, { label: "2", chat: "Chat B", state: "here" }, { label: "3", chat: "Chat A", state: "todo" }] },
      { id: "r0", name: "25STCV12345 ACME — earlier", caseNumber: "25STCV12345", status: "done", progress: "Finished all 3 steps", step: 3, total: 3, at: Date.now() - 7200000, finishedAt: Date.now() - 7200000 },
      { id: "r2", name: "Somebody Else v. Nobody", template: "Bench memo", caseNumber: "", status: "waiting", held: "usage limit", progress: "Step 1 of 4", step: 1, total: 4, at: Date.now() - 600000 },
      { id: "r3", name: "Old v. Failed", caseNumber: "", status: "error", error: "no reply", progress: "Step 2 of 4", step: 2, total: 4, at: Date.now() - 3 * 86400000 },
      { id: "r4", name: "Left v. Behind", caseNumber: "", status: "running", progress: "Step 1 of 2", step: 1, total: 2, at: Date.now() - 4 * 86400000 },
    ] });
    await shell.waitForFunction(() => document.getElementById("hearing-list").classList.contains("has-runs"), null, { timeout: 15000 });
    const runCellOf = acmeRowB.locator(".ci-run");
    // The owner (2026-11-20): "replace the lights with the number out of blank like a fraction" … "Also the name of the run … of the workflow".
    check("the case's newest run: its workflow, the steps done as a fraction, and the step it is on", [await runCellOf.locator(".cr-name").textContent(), await runCellOf.locator(".cr-frac").textContent(), await runCellOf.locator(".cr-line").textContent(), await runCellOf.locator(".cr-seg").count()], ["Tentative ruling", "1/3", "Running step 2", 0]);
    check("…hover tells its history, a line a step", /1 · Chat A — done, 4m 12s\n2 · Chat B — running now\n3 · Chat A — to come/.test(await runCellOf.getAttribute("title")), true);
    // The owner (2026-11-20): "thinking chronologically, the order should go briefing status, download status/pdf linker status, run status".
    await shell.setViewportSize({ width: 1600, height: 1000 }); await shell.waitForTimeout(300);
    check("in the order things happen: briefing, the folder's status, the Claude run", await acmeRowB.evaluate((r) => ["ci-brief", "ci-status-col", "ci-run"].map((c) => Math.round(r.querySelector("." + c).getBoundingClientRect().left)).every((x, i, a) => !i || x > a[i - 1])), true);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);
    check("…and that an earlier run exists", /1 earlier run for this case/.test(await runCellOf.getAttribute("title")), true);
    await shell.setViewportSize({ width: 2560, height: 1300 }); await shell.waitForTimeout(400);
    check("other rows keep the column empty, so it lines up", await shell.$$eval("#hearing-list .ci-run", (xs) => [xs.filter((x) => x.classList.contains("has")).length, new Set(xs.map((x) => Math.round(x.getBoundingClientRect().left))).size]), [1, 1]);
    await shell.setViewportSize({ width: 1200, height: 1000 }); await shell.waitForTimeout(300);
    check("the summary counts the runs going, the one on no hearing too; not one failed, nor one left days ago", await shell.textContent("#hearings-summary .hs-claude"), "Claude runs going 2");
    // The owner (2026-12-13): "The hide claude runs button should also hide the run status".
    await shell.click("#home-settings");
    await shell.click("#claude-buttons-toggle");
    await shell.waitForFunction(() => !document.getElementById("hearing-list").classList.contains("has-runs"), null, { timeout: 15000 });
    check("Hide Claude runs takes the run status off Home: no column, no run in a row, no count of runs going", [await shell.$$eval("#hearing-list .ci-run.has", (x) => x.length), await shell.$$eval("#hearings-summary .hs-claude", (x) => x.length)], [0, 0]);
    await shell.evaluate(() => window.dispatchEvent(new Event("focus")));
    await shell.waitForTimeout(800);
    check("…and it stays off at the next look", [await shell.evaluate(() => document.getElementById("hearing-list").classList.contains("has-runs")), await shell.$$eval("#hearings-summary .hs-claude", (x) => x.length)], [false, 0]);
    await shell.click("#home-settings");
    await shell.click("#claude-buttons-toggle");
    await shell.waitForFunction(() => document.getElementById("hearing-list").classList.contains("has-runs") && !!document.querySelector("#hearings-summary .hs-claude"), null, { timeout: 15000 });
    check("…Show Claude runs puts it back", [await shell.$$eval("#hearing-list .ci-run.has", (x) => x.length), await shell.textContent("#hearings-summary .hs-claude")], [1, "Claude runs going 2"]);
    await shell.keyboard.press("Escape");
    const opened1 = await shell.evaluate(() => window.__opened.length);
    await runCellOf.click();
    check("a click opens the chat it last worked in", (await shell.evaluate(() => window.__opened)).slice(opened1), ["https://claude.ai/chat/aaa#pdfplus-case=25STCV12345"]);
    check("…and does not select the row", await acmeRowB.evaluate((r) => r.classList.contains("selected")), false);
    await putRuns({ version: 1, written: Date.now(), runs: [
      { id: "r1", name: "25STCV12345 ACME — 11/20/26", caseNumber: "25STCV12345", status: "done", progress: "Finished all 3 steps", step: 3, total: 3, at: Date.now(), finishedAt: new Date().setHours(15, 10, 0, 0),
        steps: [{ label: "1", state: "done" }, { label: "2", state: "done" }, { label: "3", state: "done" }] }] });
    await shell.waitForFunction(() => /Finished/.test((document.querySelector("#hearing-list .ci-run.has .cr-line") || {}).textContent || ""), null, { timeout: 15000 });
    check("finished: just Finished, when on the hover, all its steps done", [await runCellOf.locator(".cr-line").textContent(), /^Finished 3:10 PM\.$/m.test(await runCellOf.getAttribute("title")), await runCellOf.locator(".cr-frac").textContent(), await runCellOf.locator(".cr-name").count()], ["Finished", true, "3/3", 0]);
    // The owner (2026-11-20): "It should show in the home page the status of the
    // current or most recent claude run for each case (but only if there was one)".
    const fiveDaysAgo = new Date(Date.now() - 5 * 86400000).setHours(15, 10, 0, 0);
    await putRuns({ version: 1, written: Date.now(), runs: [
      { id: "r9", name: "24STCV00777 Doe — 11/13/26", caseNumber: "24STCV00777", status: "done", progress: "Finished all 2 steps", step: 2, total: 2, at: fiveDaysAgo, finishedAt: fiveDaysAgo,
        steps: [{ label: "1", state: "done" }, { label: "2", state: "done" }] }] });
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .ci-run.has").length === 1 && /Finished/.test(document.querySelector("#hearing-list .ci-run.has .cr-line").textContent) && /24STCV00777 Doe/.test(document.querySelector("#hearing-list .ci-run.has").title), null, { timeout: 15000 });
    const wantDay = await shell.evaluate((at) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" }), fiveDaysAgo);
    check("a case's last run, days ago: on its row, with the day", [await doeRowB.locator(".ci-run").getAttribute("title").then((t) => new RegExp("^Finished " + wantDay, "m").test(t)), await acmeRowB.locator(".ci-run.has").count()], [true, 0]);
    await putRuns(null);
    await shell.waitForFunction(() => !document.getElementById("hearing-list").classList.contains("has-runs"), null, { timeout: 15000 });
    check("the file gone: the column goes", true, true);

    console.log("15. the Folders list: drag a case onto a folder to move it there");
    check("Downloads stands on the list once linked", await shell.$$eval("#tree-list .tree-node.root .tree-name", (x) => x.map((e) => e.textContent)), ["Downloads"]);
    await shell.evaluate(async () => {
      const top = await navigator.storage.getDirectory();
      try { await top.removeEntry("Filed", { recursive: true }); } catch { /* none */ }
      const filed = await top.getDirectoryHandle("Filed", { create: true });
      await filed.getDirectoryHandle("November", { create: true });
      const db = await new Promise((resolve, reject) => { const req = indexedDB.open("pdfviewer-folders", 1); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      await new Promise((resolve) => { const tx = db.transaction("places", "readwrite"); tx.objectStore("places").put([filed], "treeRoots"); tx.oncomplete = resolve; });
      db.close();
    });
    // Its age is this page's doing (getFile above), so it goes before a reload would make it new.
    await shell.evaluate(async () => { await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads")).removeEntry("22STCV05555 Vance", { recursive: true }); });
    await shell.reload();
    await shell.waitForFunction(() => document.querySelectorAll("#tree-list .tree-node.root").length === 2, null, { timeout: 10000 });
    await shell.waitForFunction(() => !document.getElementById("weeks-ahead").hidden && document.querySelector("#weeks-ahead .wa-head"), null, { timeout: 15000 });
    check("Weeks ahead opened is still open after a reload", [await shell.$eval("#weeks-ahead .wa-head", (b) => b.getAttribute("aria-expanded")), await shell.$$eval("#weeks-ahead .wa-grid", (x) => x.length)], ["true", 1]);
    check("…and a folder added beside it", await shell.$$eval("#tree-list .tree-node.root .tree-name", (x) => x.map((e) => e.textContent)), ["Downloads", "Filed"]);
    await shell.click('#tree-list .tree-node:has(.tree-name:text-is("Filed"))');
    await shell.waitForFunction(() => [...document.querySelectorAll("#tree-list .tree-name")].some((e) => e.textContent === "November"), null, { timeout: 10000 });
    check("a click opens a folder, as File Explorer's do", await shell.$$eval("#tree-list .tree-name", (x) => x.map((e) => e.textContent)), ["Downloads", "Filed", "November"]);
    await shell.waitForFunction(() => document.querySelectorAll("#hearing-list .hearing-row.draggable").length >= 2, null, { timeout: 10000 });
    const acmeRow = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("25STCV12345 ACME HOLDINGS, LP vs TAYLOR ROE"))');
    check("a hearing that carries its folder can be dragged; one that has none cannot", await shell.$$eval("#hearing-list .hearing-row", (rs) => rs.filter((r) => /24STCV00777|22STCV05555/.test(r.textContent)).map((r) => r.draggable)), [true, false]);
    // PDF+ makes the move itself where it can find the two places (desktop/
    // folder-move.js). A stand-in for it here: asked first, with a marker in
    // each folder and no path; it cannot place them, so the page's own move goes on.
    await shell.evaluate(() => {
      window.__moveAsked = null;
      window.__nativeWas = window.pdfplusNative;
      window.pdfplusNative = { ...(window.pdfplusNative || {}), moveFolder: async (req) => {
        const top = await navigator.storage.getDirectory();
        const has = async (d) => { try { await d.getFileHandle(req.marker.name); return true; } catch { return false; } };
        const acme = await (await top.getDirectoryHandle("Downloads")).getDirectoryHandle("25STCV12345 ACME");
        const nov = await (await top.getDirectoryHandle("Filed")).getDirectoryHandle("November");
        window.__moveAsked = { name: /^PDF\+ move [0-9a-f-]{36}\.tmp$/.test(req.marker.name), size: req.marker.size === req.marker.name.length, from: req.from, into: req.into, marked: [await has(acme), await has(nov)] };
        return { ok: false, unplaced: true };
      } };
    });
    await acmeRow.dragTo(shell.locator('#tree-list .tree-node:has(.tree-name:text-is("November"))'));
    await shell.waitForSelector("#move-bar:not([hidden])", { timeout: 5000 });
    check("the move bar asks first", await shell.textContent("#move-bar .mb-text"), "Move “25STCV12345 ACME” into Filed › November?");
    check("…at the case dragged, not the foot of Home", await shell.evaluate(() => {
      const bar = document.getElementById("move-bar").getBoundingClientRect();
      const row = [...document.querySelectorAll("#hearing-list .hearing-row")].find((r) => r.textContent.includes("25STCV12345 ACME")).getBoundingClientRect();
      const under = Math.abs(bar.top - row.bottom) <= 8, over = Math.abs(row.top - bar.bottom) <= 8;
      return [under || over, Math.abs(bar.left - row.left) <= 2 || bar.right >= window.innerWidth - 10];
    }), [true, true]);
    await shell.click("#move-bar .mb-go");
    await shell.waitForFunction(() => /^Moved /.test(document.querySelector("#move-bar .mb-text").textContent), null, { timeout: 15000 });
    check("it says it moved", (await shell.textContent("#move-bar .mb-text")).startsWith("Moved “25STCV12345 ACME” into November"), true);
    check("PDF+ was asked to make the move first: a marker in each folder, where each may be, no path", await shell.evaluate(() => { const a = window.__moveAsked; if (window.__nativeWas === undefined) delete window.pdfplusNative; else window.pdfplusNative = window.__nativeWas; return a; }),
      { name: true, size: true, from: [{ root: "Downloads", chain: ["25STCV12345 ACME"] }, { root: "Downloads", chain: ["25STCV12345 ACME"] }, { root: "25STCV12345 ACME", chain: [] }], into: [{ root: "Filed", chain: ["November"] }, { root: "November", chain: [] }], marked: [true, true] });
    check("on disk: out of Downloads, into Filed › November, every file with it", await shell.evaluate(async () => {
      const top = await navigator.storage.getDirectory();
      const names = async (d) => { const out = []; for await (const [n] of d.entries()) out.push(n); return out.sort(); };
      const dl = await top.getDirectoryHandle("Downloads");
      const nov = await (await top.getDirectoryHandle("Filed")).getDirectoryHandle("November");
      return { dl: (await names(dl)).includes("25STCV12345 ACME"), moved: await names(await nov.getDirectoryHandle("25STCV12345 ACME")) };
    }), { dl: false, moved: ["DONE 2.40PM.txt", "Demurrer.pdf", "PDF-Linker Priority.json"] });
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-item")].some((b) => b.title.includes("(in November)")), null, { timeout: 15000 });
    const moved = (await acmeRow.locator(".hearing-item").getAttribute("title")).match(/^Case folder: (.*)$/m)[1];
    check("the hearing still carries its folder, at its new place", moved, "25STCV12345 ACME (in November)");
    await pick(acmeRow);
    check("…with its status and its buttons", [/^Finished\b/.test(await acmeRow.locator(".ci-status").textContent()), await acmeRow.locator(".ci-line").count()], [true, 1]);
    check("…and the case folder shows in the list, closed", await shell.$$eval("#tree-list .tree-node.leaf .tree-name", (x) => x.map((e) => e.textContent)), ["25STCV12345 ACME"]);
    await shell.waitForSelector("#move-bar", { state: "hidden", timeout: 8000 });
    check("a move that went closes its own message", await shell.$eval("#move-bar", (b) => b.hidden), true);

    console.log("15b. several folders at once, dropped from File Explorer");
    // A drop from the computer hands its folders as handles; the test hands
    // the same through a stand-in for the browser's DataTransfer.
    await shell.evaluate(async () => {
      const top = await navigator.storage.getDirectory();
      const mk = async (n) => { try { await top.removeEntry(n, { recursive: true }); } catch { /* none */ } return top.getDirectoryHandle(n, { create: true }); };
      const a = await mk("Judge A"), b = await mk("Judge B");
      const filed = await top.getDirectoryHandle("Filed");
      const file = await top.getFileHandle("Hearings.xlsx");
      const item = (h) => ({ kind: "file", getAsFileSystemHandle: async () => h });
      const ev = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "dataTransfer", { value: { types: ["Files"], items: [item(a), item(b), item(filed), item(file)], files: [] } });
      document.getElementById("folder-tree").dispatchEvent(ev);
    });
    await shell.waitForFunction(() => document.querySelectorAll("#tree-list .tree-node.root").length === 4, null, { timeout: 10000 });
    check("each folder dropped is on the list, once", await shell.$$eval("#tree-list .tree-node.root .tree-name", (x) => x.map((e) => e.textContent)), ["Downloads", "Filed", "Judge A", "Judge B"]);
    check("…and it says so", await shell.textContent("#shell-toast"), "Added 2 folders: Judge A, Judge B. Filed was on the list already. 1 file left out (only folders go on the list).");
    check("…no tab opened for the file dropped with them", await shell.evaluate(() => document.querySelectorAll("iframe.tab-view").length), 0);
    // The owner (2026-12-02): "the folders in PDF+ should be in alaphabetical order".
    await shell.evaluate(async () => {
      const top = await navigator.storage.getDirectory();
      try { await top.removeEntry("Appeals", { recursive: true }); } catch { /* none */ }
      const ap = await top.getDirectoryHandle("Appeals", { create: true });
      const ev = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "dataTransfer", { value: { types: ["Files"], items: [{ kind: "file", getAsFileSystemHandle: async () => ap }], files: [] } });
      document.getElementById("folder-tree").dispatchEvent(ev);
    });
    await shell.waitForFunction(() => document.querySelectorAll("#tree-list .tree-node.root").length === 5, null, { timeout: 10000 });
    check("the folders added are listed by name, whenever added; Downloads first", await shell.$$eval("#tree-list .tree-node.root .tree-name", (x) => x.map((e) => e.textContent)), ["Downloads", "Appeals", "Filed", "Judge A", "Judge B"]);
    await shell.click('#tree-list .tree-node.root:has(.tree-name:text-is("Appeals")) .tree-remove');
    await shell.waitForFunction(() => document.querySelectorAll("#tree-list .tree-node.root").length === 4, null, { timeout: 10000 });
    check("…and ✕ takes off the one it is on", await shell.$$eval("#tree-list .tree-node.root .tree-name", (x) => x.map((e) => e.textContent)), ["Downloads", "Filed", "Judge A", "Judge B"]);

    console.log("16. a move refused while a run goes in the folder");
    await shell.evaluate(async () => {
      const top = await navigator.storage.getDirectory();
      const init = await (await top.getDirectoryHandle("Elsewhere")).getDirectoryHandle("Initech compel");
      const w = await (await init.getFileHandle("ETA ~6.04PM (1 of 3).txt", { create: true })).createWritable(); await w.close();
      window.dispatchEvent(new Event("focus"));
    });
    const initRow = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("26STCV09999 Jane Doe v. Initech"))');
    await shell.waitForFunction(() => [...document.querySelectorAll("#hearing-list .hearing-row")].some((r) => r.textContent.includes("26STCV09999") && /Running/.test(r.textContent)), null, { timeout: 15000 });
    await initRow.dragTo(shell.locator('#tree-list .tree-node:has(.tree-name:text-is("Filed"))'));
    await shell.waitForSelector("#move-bar:not([hidden])", { timeout: 5000 });
    await shell.click("#move-bar .mb-go");
    await shell.waitForFunction(() => /was not moved/.test(document.querySelector("#move-bar .mb-text").textContent), null, { timeout: 10000 });
    check("it says why", await shell.textContent("#move-bar .mb-text"), "“Initech compel” was not moved: PDF-Linker is running on it: wait for the run to finish.");
    check("…and the folder is where it was", await shell.evaluate(async () => { try { await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Elsewhere")).getDirectoryHandle("Initech compel"); return true; } catch { return false; } }), true);

    console.log("17. a folder no hearing claims: link its eCourt page, add it to the calendar; kept after its hearing goes off calendar");
    // The owner (2026-12-11): "Folder in Downloads but not on docket keeps
    // disappearing from PDF+ when I run pdf linker" ("when the run
    // finishes"), and "it should give the option to add it to calendar and
    // to link the ecourt page for that case".
    await shell.evaluate(async () => {
      const dl = await (await navigator.storage.getDirectory()).getDirectoryHandle("Downloads");
      const om = await dl.getDirectoryHandle("Case Omega", { create: true });
      const w = await (await om.getFileHandle("Complaint.pdf", { create: true })).createWritable(); await w.write("%PDF-1.4 stand-in"); await w.close();
      window.dispatchEvent(new Event("focus"));
    });
    const omega = shell.locator('#case-list .case-row:has(.ri-name:text-is("Case Omega"))');
    await omega.waitFor({ timeout: 15000 });
    check("its row offers Link eCourt page and Add to calendar", await omega.locator("button.ci-ecourt").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label"))), ["Link eCourt page", "Add to calendar"]);
    await omega.locator(".ci-ecourt-link").click();
    await shell.fill(".home-form-dialog input[name=url]", "https://example.com/case?id=909");
    await shell.click(".home-form-dialog .hf-ok");
    check("an address that is not the court's is refused, the form still up", /not an address on lacourt\.org/.test(await shell.textContent(".home-form-dialog .hf-say")), true);
    const OMEGA_URL = "https://civil.lacourt.org/ecourt/ecms/case?id=909";
    await shell.fill(".home-form-dialog input[name=url]", OMEGA_URL);
    await shell.click(".home-form-dialog .hf-ok");
    await shell.waitForFunction(() => { const r = [...document.querySelectorAll("#case-list .case-row")].find((x) => x.textContent.includes("Case Omega")); return r && r.querySelector('.ci-ecourt[aria-label="eCourt"]'); }, null, { timeout: 10000 });
    const openedBefore = await shell.evaluate(() => { window.__opened = window.__opened || []; window.open = (url) => { window.__opened.push(url); return null; }; return window.__opened.length; });
    await omega.locator('.ci-ecourt[aria-label="eCourt"]').click();
    check("linked: the row's eCourt button opens the page", await shell.evaluate((n) => window.__opened.slice(n).map((u) => String(u).split("#")[0]), openedBefore), [OMEGA_URL]);
    await omega.locator(".ci-cal-add").click();
    check("Add to calendar: the form carries the folder's link", await shell.inputValue(".home-form-dialog input[name=url]"), OMEGA_URL);
    await shell.click(".home-form-dialog .hf-ok");
    check("…no date: said, nothing written", await shell.textContent(".home-form-dialog .hf-say"), "Pick the hearing date.");
    await shell.fill(".home-form-dialog input[name=day]", iso(inDays(6)));
    await shell.fill(".home-form-dialog input[name=caseText]", "27STCV00042 Omega v. Sigma");
    await shell.fill(".home-form-dialog input[name=motion]", "Demurrer");
    await shell.click(".home-form-dialog .hf-ok");
    const omegaHearing = async () => (await sheetRows()).find((h) => h.caseName === "27STCV00042 Omega v. Sigma");
    for (let k = 0; k < 150 && !(await omegaHearing()); k++) await new Promise((r) => setTimeout(r, 100));
    const oh = await omegaHearing();
    check("the sheet has its row: the day, the motion, the link", oh && [iso(oh.date), oh.motion, oh.url, oh.mark], [iso(inDays(6)), "Demurrer", OMEGA_URL, ""]);
    const omegaRow = shell.locator('#hearing-list .hearing-row:has(.ri-name:has-text("27STCV00042"))');
    await omegaRow.waitFor({ timeout: 15000 });
    await shell.waitForFunction(() => ![...document.querySelectorAll("#case-list .case-item .ri-name")].some((e) => e.textContent === "Case Omega"), null, { timeout: 10000 });
    check("the folder is its hearing's now, whatever its name", /Case Omega/.test(await omegaRow.locator(".hearing-item").getAttribute("title")), true);
    check("the form is gone", await shell.locator(".home-form-dialog").count(), 0);
    // Off calendar: the hearing leaves the list, and the folder, written in
    // today, is back in Case folders rather than nowhere.
    await pick(omegaRow);
    await omegaRow.locator(".ci-cal").click();
    await omega.waitFor({ timeout: 15000 });
    check("its hearing off calendar: the folder worked in today is listed, with its hearing said", /Hearing .*Demurrer \(off calendar\)/.test(await omega.locator(".ci-where").textContent()), true);
    check("no page errors", errors, []);
  } finally {
    await browser.close();
    site.stop();
    fs.rmSync(out, { recursive: true, force: true });
  }
}
await browserPart();

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
