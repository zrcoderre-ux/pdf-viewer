// Tests for the record-cite checker (viewer/cite-check.js; text-reader.js
// "CITED PAGES"). The owner (2026-12-13), of "Flag a brief's cite to 'Ex. 7'
// or '¶ 12' when that exhibit or paragraph doesn't exist in the evidence":
// "do the rest".
//
//   1. where a source stands (`autoRange`, the port of PDF-Linker's);
//   2. an exhibit the source does not have, and one filed apart that it does;
//   3. a paragraph past the declaration's last, its exhibits' own apart;
//   4. a page the source does not print or is too short to hold;
//   5. what is never flagged: a source nobody found, two candidates, a list
//      from before `paraLast`;
//   6. WITH PDF-Linker beside this repo (../pdf-linker, PyMuPDF): its pass
//      over a folder, read here. Skipped where either is missing.
//
// Run: node test-cite-check.mjs   (from the repo root). Every name is invented.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as CP from "./viewer/cited-pages.js";
import * as CC from "./viewer/cite-check.js";

const REPO = path.dirname(fileURLToPath(import.meta.url));
let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

const SS = "Separate Statement of Undisputed Facts.pdf";
const DECL = "Declaration of Dana Marsh.pdf";
const DEPO = "Deposition of Lena Okafor.pdf";
const APART = "Compendium of Exhibits.pdf";
// A declaration: ¶¶ 1-6 on two pages, Ex. A (cover + 3 sheets), Ex. B (cover
// + 1 sheet whose own numbered paragraphs run to 40).
const FILES = () => ({
  [SS]: { pages: 3, printed: [[1], [2], [3]], paragraphs: [], paraLast: [], exhibits: {}, outline: [] },
  [DECL]: { pages: 8, printed: [[1], [2], [], [], [], [], [], []], paragraphs: [[0, 1], [1, 4], [7, 1]], paraLast: [[0, 3], [1, 6], [7, 40]], exhibits: { A: [2], B: [6] }, outline: [] },
  [DEPO]: { pages: 4, printed: [[1], [44], [45], [46]], paragraphs: [], paraLast: [], exhibits: {}, outline: [] },
  [APART]: { pages: 6, printed: [[], [], [], [], [], []], paragraphs: [], paraLast: [], exhibits: { 3: [0], 4: [3] }, outline: [] },
});
let seq = 0;
const cite = (key, source, kind, n, exhibit = null, more = {}) => ({ key, source, exhibit, kind, n, raw: `${source} cite ${++seq}`, from: SS, fromPage: 2, label: "UMF " + seq, to: null, ...more });
const marsh = (kind, n, exhibit, more) => cite("decl|marsh", "Marsh Decl.", kind, n, exhibit, more);
const okafor = (n, more) => cite("depo|okafor", "Okafor Depo.", "page", n, null, more);
const bare = (kind, n, exhibit, more) => cite("ex", "Ex.", kind, n, exhibit, more);
const run = (cites, matches = {}, files = FILES()) => {
  const store = { format: 1, files, cites };
  return CC.check(store, matches, CP.withMatches(store, matches));
};
const brief = (fs_) => fs_.map((f) => [f.kind, f.name, f.sure, f.cites.length]);

console.log("1. where a source stands");
check("the one file named for it", CC.autoRange("decl|marsh", FILES()), { file: DECL, rng: { start: 0, end: 7, numbering: "auto" } });
check("a deposition is read by printed pages", CC.autoRange("depo|okafor", FILES()).rng.numbering, "printed");
check("a supplemental declaration is not the declaration", CC.titleNames("Supplemental Declaration of Dana Marsh", "decl|marsh"), false);
check("…and is its own source", CC.titleNames("Supplemental Declaration of Dana Marsh", "decl|marsh|supp"), true);
check("two files named for it: neither", CC.autoRange("decl|marsh", { ...FILES(), "Marsh Decl ISO Reply.pdf": { pages: 2 } }), null);
{
  const files = { "Evidence.pdf": { pages: 20, exhibits: {}, outline: [[1, "Declaration of Dana Marsh", 4], [2, "Exhibit A", 8], [1, "Declaration of Sam Ito", 12]] } };
  check("an outline entry titled for it, to the next of its level", CC.autoRange("decl|marsh", files), { file: "Evidence.pdf", rng: { start: 4, end: 11, numbering: "auto" } });
}
check("numbers as a list", CC.runs([46, 1, 44, 45, 45, 3, 2]), "1–3, 44–46");

console.log("2. an exhibit the evidence does not have");
{
  const got = run([marsh("exhibit", null, "A"), marsh("page", 2, "C"), marsh("exhibit", null, "C"), marsh("page", 1, "3")]);
  check("Ex. C is flagged once, with both cites; A and the one filed apart are not", brief(got), [["exhibit", "Marsh Decl., Ex. C", true, 2]]);
  check("…and it says what the declaration has", got[0].why, `No Exhibit C cover sheet in ${DECL}, or in any other PDF of the folder. It has Exs. A, B.`);
  check("…and where it stands", got[0].file, DECL);
}
{
  const got = run([bare("exhibit", null, "7"), bare("page", 2, "3"), bare("exhibit", null, "A")]);
  check("a bare Ex. 7 no PDF holds", brief(got), [["exhibit", "Ex. 7", true, 1]]);
  check("…with the exhibits the folder has", got[0].why, "No PDF in the folder has an Exhibit 7 cover sheet. The exhibits found: Exs. 3, 4, A, B.");
}
{
  const files = FILES();
  for (const f of Object.values(files)) f.exhibits = {};
  const got = run([bare("exhibit", null, "7"), marsh("exhibit", null, "C")], {}, files);
  check("no cover read anywhere: said, and not called sure", brief(got), [["exhibit", "Ex. 7", false, 1], ["exhibit", "Marsh Decl., Ex. C", false, 1]]);
}
check("an exhibit the operator matched exists", run([marsh("page", 2, "C")], { "decl|marsh#C": { file: APART, start: 1, end: 3, exhibit: true } }), []);
check("an exhibit's cover in two files is not ours to call", run([bare("exhibit", null, "3")], {}, { ...FILES(), "Lodged.pdf": { pages: 2, printed: [], exhibits: { 3: [0] }, outline: [] } }), []);

console.log("3. a paragraph past the last");
{
  const got = run([marsh("para", 5), marsh("para", 6), marsh("para", 12), marsh("para", 12), marsh("para", 30, "B"), marsh("para", 41, "B")]);
  check("¶ 12 once for both cites, and ¶ 41 of the exhibit", brief(got), [["para", "Marsh Decl., ¶ 12", true, 2], ["para", "Marsh Decl., Ex. B, ¶ 41", true, 1]]);
  check("the declaration's own paragraphs end before its exhibits", got[0].why, `The last numbered paragraph read in ${DECL} is ¶ 6.`);
  check("an exhibit's are its own", got[1].why, "The last numbered paragraph read in that exhibit is ¶ 40.");
  check("who cites it", CC.citedBy(got[0]), [{ from: SS, fromPage: 2, labels: got[0].cites.map((c) => c.label).join(", ").replace(", UMF ", ", ") }]);
}
{
  const files = FILES();
  delete files[DECL].paraLast;
  check("a list from before paraLast says nothing of paragraphs", run([marsh("para", 12)], {}, files), []);
  files[DECL].paraLast = [];
  check("no numbered paragraph read: nothing said", run([marsh("para", 12)], {}, files), []);
}

console.log("4. a page the source does not have");
{
  const got = run([okafor(45), okafor(90), okafor(30)]);
  check("pages 90 and 30 of an excerpt that prints 1, 44-46", brief(got), [["page", "Okafor Depo., p. 90", true, 1], ["page", "Okafor Depo., p. 30", true, 1]]);
  check("…with what it prints", got[0].why, `No page of ${DEPO} prints 90. It prints 1, 44–46.`);
}
{
  const files = FILES();
  files[DEPO].printed = [[1], [], [45], [46]];
  const got = run([okafor(44)], {}, files);
  check("a page with no number read: said, and not sure", [got[0].sure, got[0].why], [false, `No page of ${DEPO} prints 44. It prints 1, 45–46, and 1 page prints no number that was read.`]);
}
{
  const got = run([marsh("page", 3, "A"), marsh("page", 4, "A"), marsh("page", 2, "3")]);
  check("an exhibit of three sheets has no page 4", brief(got), [["page", "Marsh Decl., Ex. A, p. 4", true, 1]]);
  check("…counted after its cover", got[0].why, "That exhibit has 3 pages after its cover sheet.");
}
check("a matched range is the one read", brief(run([okafor(45), okafor(46)], { "depo|okafor": { file: DEPO, start: 1, end: 3, numbering: "printed" } })), [["page", "Okafor Depo., p. 46", true, 1]]);

console.log("5. what is never flagged");
check("a source nobody has found", run([cite("decl|pruitt", "Pruitt Decl.", "para", 99), cite("decl|pruitt", "Pruitt Decl.", "exhibit", null, "Z")]), []);
check("a match whose file is gone", run([marsh("para", 99)], { "decl|marsh": { file: "Gone.pdf" } }), []);
check("the citing document itself", run([cite("decl|marsh", "Marsh Decl.", "para", 99, null, { from: DECL })]), []);
{
  const got = run([marsh("para", 12), marsh("exhibit", null, "C"), okafor(90)]);
  const by = CC.findingByCite(got);
  check("each flagged cite is found by its identity", got.map((f) => by.get(CC.citeId({ ...f.cites[0] })) === f), [true, true, true]);
}

console.log("6. PDF-Linker's own pass over a folder");
const LINKER = path.join(REPO, "..", "pdf-linker");
let canRun = fs.existsSync(path.join(LINKER, "pdf_linker.py"));
if (canRun) { try { execFileSync("python3", ["-c", "import fitz"], { stdio: "ignore" }); } catch { canRun = false; } }
if (!canRun) console.log("  SKIP  PDF-Linker or PyMuPDF is not here");
else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cite-check-"));
  const py = `
import sys, json, logging
sys.path.insert(0, ${JSON.stringify(LINKER)})
import fitz, pdf_linker as P
from pathlib import Path
d = Path(${JSON.stringify(dir)})
def pleading(doc, lines, stamp):
    pg = doc.new_page(width=612, height=792)
    for n in range(1, 29):
        pg.insert_text((50, 80 + n * 23), str(n), fontsize=10)
    for row, text in lines:
        pg.insert_text((110, 80 + row * 23), text, fontsize=11)
    pg.insert_text((303, 770), str(stamp), fontsize=10)
ss = fitz.open()
pg = ss.new_page(width=612, height=792)
rows = ["Marsh Decl., ¶ 5; Ex. A, p. 2.", "Marsh Decl., ¶ 12.", "Marsh Decl., Ex. C.", "Marsh Decl., Ex. A, p. 9.", "Ex. 7."]
for i, text in enumerate(rows):
    y = 100 + i * 60
    pg.insert_text((72, y), f"{i + 1}.", fontsize=11)
    pg.insert_text((110, y), "A fact.", fontsize=11)
    pg.insert_text((330, y), text, fontsize=11)
ss.save(str(d / "Separate Statement of Undisputed Facts.pdf")); ss.close()
decl = fitz.open()
pleading(decl, [(3, "1. I am the property manager."), (6, "2. I keep the records."), (9, "3. The lease is attached.")], 1)
pleading(decl, [(3, "4. Rent was due monthly."), (6, "5. No rent was paid in March."), (9, "6. I sent a notice.")], 2)
for ident, sheets in (("A", 3), ("B", 1)):
    cover = decl.new_page(width=612, height=792)
    cover.insert_text((250, 396), "EXHIBIT " + ident, fontsize=20)
    for i in range(sheets):
        pg = decl.new_page(width=612, height=792)
        pg.insert_text((72, 200), f"Sheet {i + 1} of the exhibit.")
decl.save(str(d / "Declaration of Dana Marsh.pdf")); decl.close()
pdfs = [d / "Separate Statement of Undisputed Facts.pdf", d / "Declaration of Dana Marsh.pdf"]
P._cited_pages_pass(d, pdfs, logging.getLogger("t"))
print(str(P._cited_dir(d) / P._CITED_FILE))
`;
  const storePath = execFileSync("python3", ["-c", py], { encoding: "utf8" }).trim().split("\n").pop();
  const store = CP.parseStore(fs.readFileSync(storePath, "utf8"));
  check("the list carries where each page's paragraphs end", store.files[DECL].paraLast, [[0, 3], [1, 6]]);
  const got = CC.check(store, {}, CP.withMatches(store, {}));
  check("the four cites to what is not there, and no other", got.map((f) => [f.kind, f.name, f.sure, f.cites.map((c) => c.label).join()]), [
    ["para", "Marsh Decl., ¶ 12", true, "UMF 2"],
    ["exhibit", "Marsh Decl., Ex. C", true, "UMF 3"],
    ["page", "Marsh Decl., Ex. A, p. 9", true, "UMF 4"],
    ["exhibit", "Ex. 7", true, "UMF 5"],
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
