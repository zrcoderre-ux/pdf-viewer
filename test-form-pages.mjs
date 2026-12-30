// Test for viewer/form-pages.js: the switch between a form's blank and the
// operator's own typed text. Run: node test-form-pages.mjs
import assert from "node:assert/strict";
import * as FP from "./viewer/form-pages.js";
import * as TD from "./viewer/textdoc.js";
const said = "====== Page 3 — NOTE: TEXT CORRECTED by hand in the text reader; this page's text is the operator's transcription, kept by PDF-Linker and used on every run";
const on = said + "; LAID ON ITS FORM'S BLANK (UD-100): the printed words are the blank form's and what was filled in is from that transcription ======";
const off = said + "; NOT LAID ON ITS FORM'S BLANK, by your choice (UD-100) ======";
assert.deepEqual(FP.formOfPage({ header: on }), { form: "UD-100", shown: "form" });
assert.deepEqual(FP.formOfPage({ header: off }), { form: "UD-100", shown: "mine" });
assert.equal(FP.formOfPage({ header: said + " ======" }), null);
for (const h of [on, off]) {
  const p = TD.parseExport(h + "\nA line.\n").pages[0];
  assert.ok(TD.headerSaysTextCorrected(p));
  assert.ok(FP.formOfPage(p), "the reader's page keeps the note");
}
let rows = FP.parseChoices("");
assert.equal(FP.choiceOf(rows, "Complaint.pdf", 3), "form");
rows = FP.withChoice(rows, "Complaint.pdf", 3, "mine");
rows = FP.withChoice(rows, "Complaint.pdf", 4, "mine");
rows = FP.parseChoices(FP.choicesText(rows));
assert.equal(FP.choiceOf(rows, "complaint.pdf", 3), "mine");
rows = FP.withChoice(rows, "Complaint.pdf", 3, "form");
assert.equal(FP.choiceOf(rows, "Complaint.pdf", 3), "form");
assert.equal(FP.choiceOf(rows, "Complaint.pdf", 4), "mine");
const kept = JSON.stringify({ pages: [{ pdf: "Complaint.pdf", page: 3, export: "Complaint Quill.txt" }] });
assert.equal(FP.keptPdf(kept, { doc: "Complaint Quill.txt", pdf: "", page: 3 }), "Complaint.pdf");
assert.equal(FP.keptPdf(kept, { doc: "Other.txt", pdf: "complaint.pdf", page: 3 }), "Complaint.pdf");
assert.equal(FP.keptPdf(kept, { doc: "Complaint Quill.txt", pdf: "", page: 4 }), "");
console.log("form-pages: all pass");
