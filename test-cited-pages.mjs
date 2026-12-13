// Tests for the bookmarks at the pages OTHER documents cite
// (viewer/cited-pages.js; pdf-edit.js setCitedBranchInBytes; text-reader.js
// "CITED PAGES"). The owner (2026-12-12): a separate statement cites the
// evidence; each PDF of evidence gets a `Cited` branch at the cited pages.
// PDF-Linker's run places what it can; the reader shows the rest for the
// operator to match to a PDF, and writes that PDF's branch at once.
//
//   1. placing a cite in a file (`locate`), the port of PDF-Linker's;
//   2. the branch's rows and titles (`citedBranch`);
//   3. what is left to match, and what a match places (`openGroups`,
//      `withMatches`);
//   4. the branch written into a PDF beside its own bookmarks, replaced on a
//      second write, taken off again;
//   5. WITH PDF-Linker beside this repo (../pdf-linker, PyMuPDF): a folder
//      its pass has read, a match made here, and the bookmarks this writes
//      are the ones PDF-Linker's next run finds already right (it does not
//      touch the PDF). Skipped where PDF-Linker or PyMuPDF is missing.
//
// Run: node test-cited-pages.mjs   (from the repo root). Every name is invented.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as CP from "./viewer/cited-pages.js";
import { setCitedBranchInBytes } from "./viewer/pdf-edit.js";
import { PDFDocument, PDFName, PDFDict, PDFRef, PDFString, PDFHexString, PDFArray } from "./viewer/vendor/pdf-lib/pdf-lib.esm.min.js";

const REPO = path.dirname(fileURLToPath(import.meta.url));
let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

const INFO = { pages: 10, printed: [[1], [2], [3], [], [], [], [44], [45], [50], []], paragraphs: [[0, 1], [1, 4], [2, 9]], exhibits: { A: [3], B: [6] }, outline: [] };
const cite = (kind, n, exhibit = null, more = {}) => ({ key: "decl|marsh", source: "Marsh Decl.", exhibit, kind, n, ...more });

console.log("1. placing a cite in a file");
{
  const all = { start: 0, end: 9 };
  check("a paragraph lands on the page it starts on", [CP.locate(INFO, all, cite("para", 5)), CP.locate(INFO, all, cite("para", 9)), CP.locate(INFO, all, cite("para", 30))], [1, 2, 2]);
  check("an exhibit's cover, and a page counted after it", [CP.locate(INFO, all, cite("exhibit", null, "A")), CP.locate(INFO, all, cite("page", 2, "A"))], [3, 5]);
  check("past the exhibit's end, or no such exhibit: not placed", [CP.locate(INFO, all, cite("page", 3, "A")), CP.locate(INFO, all, cite("page", 1, "Z"))], [null, null]);
  check("an exhibit that prints page numbers is read by them, never counted", [CP.locate(INFO, all, cite("page", 45, "B")), CP.locate(INFO, all, cite("page", 46, "B"))], [7, null]);
  check("a match by count and by printed page", [CP.locate(INFO, { start: 6, end: 9, numbering: "count" }, cite("page", 2)), CP.locate(INFO, { start: 6, end: 9, numbering: "printed" }, cite("page", 50))], [7, 8]);
  check("an exhibit matched with no cover sheet counts from its first page", [CP.locate(INFO, { start: 3, end: 5, numbering: "count", exhibit: true, cover: false }, cite("page", 2, "A")), CP.locate(INFO, { start: 3, end: 5, numbering: "count", exhibit: true }, cite("page", 2, "A"))], [4, 5]);
}

console.log("2. the branch");
{
  const SS = "Separate Statement.pdf", MPA = "Memorandum.pdf";
  const cites = [
    cite("para", 5, null, { from: SS, label: "UMF 1", to: { file: "D.pdf", page: 1 } }),
    cite("para", 5, null, { from: SS, label: "UMF 2", to: { file: "D.pdf", page: 1 } }),
    cite("page", 2, "A", { from: SS, label: "UMF 1", to: { file: "D.pdf", page: 5 } }),
    cite("para", 5, null, { from: MPA, label: "p. 7", to: { file: "D.pdf", page: 1 } }),
    cite("page", 45, null, { from: SS, label: "UMF 2", to: null }),
    cite("page", 9, null, { from: SS, label: "UMF 3", to: { file: "Other.pdf", page: 0 } }),
  ];
  check("one entry a citing document, one a cited place, the labels joined", CP.citedBranch(cites, "D.pdf"), [
    [1, "Cited", 2], [2, "Memorandum", 2], [3, "¶ 5 (p. 7)", 2],
    [2, "Separate Statement", 2], [3, "¶ 5 (UMF 1, 2)", 2], [3, "Ex. A, p. 2 (UMF 1)", 6]]);
  check("a file nothing lands in has no branch", CP.citedBranch(cites, "None.pdf"), []);
  check("labels past the limit end in …", CP.joinLabels(Array.from({ length: 14 }, (_x, i) => `UMF ${i + 1}`)), "UMF 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, …");
}

console.log("3. what is left to match, and what a match places");
{
  const store = {
    format: 1, files: { "D.pdf": INFO, "T.pdf": { pages: 4, printed: [[1], [44], [45], [46]], paragraphs: [], exhibits: {}, outline: [] } },
    cites: [
      { key: "decl|marsh", source: "Marsh Decl.", exhibit: null, kind: "para", n: 5, raw: "Marsh Decl., ¶ 5", from: "SS.pdf", label: "UMF 1", to: { file: "D.pdf", page: 1, how: "auto" } },
      { key: "decl|marsh", source: "Marsh Decl.", exhibit: "C", kind: "page", n: 2, raw: "Marsh Decl., Ex. C, p. 2", from: "SS.pdf", label: "UMF 1", to: null },
      { key: "depo|okafor", source: "Okafor Depo.", exhibit: null, kind: "page", n: 45, raw: "Okafor Depo. 45:3-10", from: "SS.pdf", label: "UMF 2", to: null },
      { key: "depo|okafor", source: "Okafor Depo.", exhibit: null, kind: "page", n: 99, raw: "Okafor Depo. 99:1", from: "SS.pdf", label: "UMF 3", to: null },
    ],
  };
  const groups = CP.openGroups(store.cites);
  check("an unplaced source is one group, most cited first", groups.map((g) => [g.key, g.name, g.count]), [["depo|okafor", "Okafor Depo.", 2], ["decl|marsh#C", "Marsh Decl., Ex. C", 1]]);
  check("…with its cites as written and who cites it", [groups[0].examples, groups[0].labels], [["Okafor Depo. 45:3-10", "Okafor Depo. 99:1"], ["UMF 2", "UMF 3"]]);
  const matches = { "depo|okafor": { file: "T.pdf", start: 1, numbering: "printed" } };
  const after = CP.withMatches(store, matches);
  check("a match places what it can and leaves the rest unplaced", after.map((c) => c.to && [c.to.file, c.to.page, c.to.how]), [["D.pdf", 1, "auto"], null, ["T.pdf", 2, "match"], null]);
  check("only the matched PDF's bookmarks change", CP.filesChanged(store.cites, after, store.files), ["T.pdf"]);
  check("the group still open is the page the match could not place", CP.openGroups(after, matches).map((g) => [g.key, g.count]), [["decl|marsh#C", 1], ["depo|okafor", 1]]);
  check("a match naming a file that is gone places nothing", CP.withMatches(store, { "depo|okafor": { file: "Gone.pdf" } }).map((c) => !!c.to), [true, false, false, false]);
  const round = CP.parseMatches(CP.matchesText(matches));
  check("the matches file reads back", round, matches);
  check("a store of another format is not read", [CP.parseStore("{\"format\": 9}"), CP.parseStore("nonsense")], [null, null]);
}

// The outline of a PDF as [level, title, 1-based page].
async function outlineOf(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const look = (x) => (x instanceof PDFRef ? doc.context.lookup(x) : x);
  const N = (n) => PDFName.of(n);
  const pageRefs = doc.getPages().map((p) => p.ref.toString());
  const out = [];
  const walk = (parent, level) => {
    let ref = parent.get(N("First"));
    while (ref instanceof PDFRef) {
      const it = look(ref);
      const t = look(it.get(N("Title")));
      const d = look(it.get(N("Dest")));
      out.push([level, t instanceof PDFString || t instanceof PDFHexString ? t.decodeText() : "", d instanceof PDFArray ? pageRefs.indexOf(d.get(0).toString()) + 1 : 0]);
      walk(it, level + 1);
      ref = it.get(N("Next"));
    }
  };
  const root = look(doc.catalog.get(N("Outlines")));
  if (root instanceof PDFDict) walk(root, 1);
  return out;
}

console.log("4. the branch written into a PDF");
{
  const doc = await PDFDocument.create();
  for (let i = 0; i < 6; i++) doc.addPage([612, 792]);
  const plain = await doc.save({ useObjectStreams: false });
  const rows = [[1, "Cited", 2], [2, "Separate Statement", 2], [3, "¶ 5 (UMF 1, 2)", 2], [3, "p. 4 (UMF 3)", 4], [2, "Zeta Brief", 6], [3, "p. 6 (p. 2)", 6]];
  const one = await setCitedBranchInBytes(plain, rows, "Cited");
  check("written into a PDF with no bookmarks", await outlineOf(one), rows);
  check("the same branch again changes nothing", await setCitedBranchInBytes(one, rows, "Cited"), null);
  const two = await setCitedBranchInBytes(one, rows.slice(0, 3), "Cited");
  check("a second write replaces the branch, never adds a second", await outlineOf(two), rows.slice(0, 3));
  const none = await setCitedBranchInBytes(two, [], "Cited");
  check("no rows takes it off", await outlineOf(none), []);
  check("…and a PDF with no such branch is left alone", await setCitedBranchInBytes(plain, [], "Cited"), null);
}

console.log("5. with PDF-Linker: a match made here is what its next run finds");
await (async () => {
  const LINKER = path.join(REPO, "..", "pdf-linker");
  const py = (code, ...args) => execFileSync("python3", ["-W", "ignore", "-c", code, ...args], { cwd: LINKER, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  try { if (!fs.existsSync(path.join(LINKER, "pdf_linker.py"))) throw new Error("no PDF-Linker beside this repo"); py("import fitz, pdf_linker; pdf_linker._cited_pages_pass"); } catch (e) { console.log(`  SKIP: ${String(e.message || e).split("\n")[0]}`); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cited-pages-"));
  const BUILD = `
import sys, logging, json, fitz
sys.path.insert(0, "tests")
import pdf_linker as P, test_cited_pages as T
from pathlib import Path
d = Path(sys.argv[1])
pdfs = T._folder(d) if sys.argv[2] == "build" else sorted(d.glob("*.pdf"))
P._cited_pages_pass(d, pdfs, logging.getLogger("t"))
out = {}
for p in sorted(d.glob("*.pdf")):
    doc = fitz.open(str(p)); out[p.name] = {"toc": [list(e[:3]) for e in doc.get_toc()], "mtime": str(p.stat().st_mtime_ns)}; doc.close()
print(json.dumps({"sub": P._cited_dir(d).name, "pdfs": out}))
`;
  const first = JSON.parse(py(BUILD, dir, "build"));
  const sub = path.join(dir, first.sub);
  const store = CP.parseStore(fs.readFileSync(path.join(sub, CP.CITED_FILE), "utf8"));
  const DEPO = "Lodged Transcript Volume 1.pdf", DECL = "Declaration of Dana Marsh.pdf";
  check("the run left the deposition's cite to be matched", CP.openGroups(store.cites).map((g) => [g.key, g.count]), [["depo|okafor", 1]]);
  check("this reading of the declaration's branch is the one the run wrote", CP.citedBranch(store.cites, DECL), first.pdfs[DECL].toc.slice(3));
  const matches = { "depo|okafor": { file: DEPO, start: 1, numbering: "printed" } };
  const after = CP.withMatches(store, matches);
  check("the match touches the transcript alone", CP.filesChanged(store.cites, after, store.files), [DEPO]);
  const bytes = await setCitedBranchInBytes(new Uint8Array(fs.readFileSync(path.join(dir, DEPO))), CP.citedBranch(after, DEPO), CP.BRANCH);
  fs.writeFileSync(path.join(dir, DEPO), bytes);
  fs.writeFileSync(path.join(sub, CP.MATCHES_FILE), CP.matchesText(matches));
  const mine = fs.statSync(path.join(dir, DEPO), { bigint: true }).mtimeNs.toString();
  const second = JSON.parse(py(BUILD, dir, "again"));
  check("PDF-Linker reads the bookmarks this wrote", second.pdfs[DEPO].toc, [[1, "Cited", 3], [2, "Separate Statement of Undisputed Facts", 3], [3, "p. 45 (UMF 2)", 3]]);
  check("…and its next run finds them right: the PDF is not written again", String(second.pdfs[DEPO].mtime), mine);
  fs.rmSync(dir, { recursive: true, force: true });
})();

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
