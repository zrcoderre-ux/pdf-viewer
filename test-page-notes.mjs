// Tests for page notes (viewer/page-notes.js): a note pinned to a page of a
// case folder's document, kept in `Page Notes.json`, one list for the case.
// The owner (2026-12-13), of "Notes pinned to pages": "do the rest".
//
// Run: node test-page-notes.mjs   (from the repo root). Every word is invented.

import * as PN from "./viewer/page-notes.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

console.log("1. the store");
check("no text is an empty store", PN.parseStore(""), { format: 1, docs: {} });
check("text that is not the file's is an empty store", PN.parseStore("[1, 2]"), { format: 1, docs: {} });
let s = PN.parseStore("");
check("an empty store keeps no file", PN.isEmpty(s), true);
s = PN.withNote(s, "Motion.txt", 4, "  Check the proof of service  \n\n", 1000);
s = PN.withNote(s, "Motion.txt", 12, "Exhibit C is unsigned\nand undated", 2000);
s = PN.withNote(s, "Declaration of Quistrell.txt", 2, "Para 6 has no foundation");
check("a note is kept trimmed, with when it was written", PN.noteOf(s, "Motion.txt", 4), { text: "Check the proof of service", at: 1000 });
check("a note's lines are kept", PN.noteOf(s, "Motion.txt", 12).text, "Exhibit C is unsigned\nand undated");
check("a page with none", PN.noteOf(s, "Motion.txt", 5), null);
check("the count", PN.count(s), 3);
check("the pages of a document that carry one", [...PN.pagesWith(s, "Motion.txt")].sort((a, b) => a - b), [4, 12]);
check("the file reads back as the store", PN.list(PN.parseStore(PN.storeText(s))), PN.list(s));
check("the file names documents and pages in order", Object.keys(JSON.parse(PN.storeText(s)).docs), ["Declaration of Quistrell.txt", "Motion.txt"]);
const before = JSON.stringify(s);
const s2 = PN.withNote(s, "Motion.txt", 4, "");
check("empty text takes the note off", PN.noteOf(s2, "Motion.txt", 4), null);
check("…in a new store", JSON.stringify(s), before);
check("a document's last note going takes the document", Object.keys(PN.withNote(s, "Declaration of Quistrell.txt", 2, "  ").docs), ["Motion.txt"]);
let threw = false;
try { PN.withNote(s, "Motion.txt", 0, "x"); } catch { threw = true; }
check("a note needs a page", threw, true);
check("what cannot be read is left out", PN.parseStore(JSON.stringify({ docs: { "A.txt": { 0: { text: "x" }, 3: { text: "  " }, 5: "plain", x: { text: "y" } }, "B.txt": [] } })), { format: 1, docs: { "A.txt": { 5: { text: "plain" } } } });
check("a long note is cut", PN.cleanText("x".repeat(PN.NOTE_MAX + 50)).length, PN.NOTE_MAX);

console.log("2. names");
check("a quarantined export under the name it will have", PN.docKey("Motion.txt.LEAK"), "Motion.txt");
check("a PDF with no export", PN.pdfKey("Exhibit 4.pdf"), "pdf:Exhibit 4.pdf");
check("…is known as one", [PN.isPdfKey("pdf:Exhibit 4.pdf"), PN.isPdfKey("Motion.txt")], [true, false]);
check("labels", [PN.docLabel("Motion.txt"), PN.docLabel("pdf:Exhibit 4.pdf"), PN.docLabel("Motion.txt.LEAK")], ["Motion", "Exhibit 4", "Motion"]);

console.log("3. the list");
s = PN.withNote(s, "pdf:Exhibit 4.pdf", 1, "Illegible scan");
const order = ["Motion.txt", "Opposition.txt", "Declaration of Quistrell.txt"];
check("the folder's order, then the rest by name; each document's by page", PN.list(s, order).map((n) => [n.doc, n.page]), [
  ["Motion.txt", 4], ["Motion.txt", 12], ["Declaration of Quistrell.txt", 2], ["pdf:Exhibit 4.pdf", 1],
]);
check("no order: by name", PN.list(s).map((n) => n.doc), ["Declaration of Quistrell.txt", "Motion.txt", "Motion.txt", "pdf:Exhibit 4.pdf"]);
check("the list as text", PN.listText(PN.list(s, order)).split("\n"), [
  "PAGE NOTES",
  "",
  "Motion",
  "p. 4: Check the proof of service",
  "p. 12: Exhibit C is unsigned",
  "    and undated",
  "",
  "Declaration of Quistrell",
  "p. 2: Para 6 has no foundation",
  "",
  "Exhibit 4",
  "p. 1: Illegible scan",
  "",
]);
check("no notes, no text", PN.listText([]), "");
check("one line of a note, cut", PN.oneLine("Exhibit C is unsigned\nand undated", 20), "Exhibit C is unsign…");

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
