// Tests for what is read of a PDF the list of cited pages does not name, and
// for one renamed since (viewer/pdf-facts.js). The owner (2026-12-30):
// "Currently none of the declarations appear in the options of pdfs to link".
//
// Run: node test-pdf-facts.mjs   (from the repo root). Every name is invented.

import * as F from "./viewer/pdf-facts.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const page = (lines, { foot = null, head = null, gutter = true } = {}) => ({
  width: 612, height: 792,
  items: [
    ...lines.map((str, i) => ({ str, x: 108, y: 110 + i * 24, w: 200, h: 12 })),
    ...(gutter ? Array.from({ length: 28 }, (_, i) => ({ str: String(i + 1), x: 60, y: 110 + i * 24, w: 10, h: 12 })) : []),
    ...(foot ? [{ str: foot, x: 300, y: 770, w: 10, h: 12 }] : []),
    ...(head ? [{ str: head, x: 540, y: 40, w: 10, h: 12 }] : []),
  ],
});
const facts = F.readFacts([
  page(["DECLARATION OF DANA MARSH", "I, Dana Marsh, declare:", "1. I am the owner.", "2. The roof leaked."], { foot: "1" }),
  page(["and went on leaking.", "3. I wrote on March", "12. It was cold."], { foot: "- 2 -" }),
  page(["EXHIBIT A"], { gutter: false }), page(["Exhibit A — the letter"], { gutter: false }), page(["Exhibit 3 hereto is a true copy"], { gutter: false }),
  page(["Q. And then?"], { head: "45" }),
], [[1, "Declaration", 0]]);
console.log("1. a PDF read here");
check("its pages", facts.pages, 6);
check("the numbers it prints, foot or corner, a line number none", facts.printed, [[1], [2], [], [], [], [45]]);
check("where its paragraphs start", facts.paragraphs, [[0, 1], [1, 3]]);
check("an exhibit's cover, its later banner and a sentence no cover", facts.exhibits, { A: [2] });
check("nothing said of the last paragraph", "paraLast" in facts, false);

console.log("2. a PDF renamed since the run");
const files = { "doc1.pdf": { pages: 2, stat: [500, 1.7e18] }, "doc2.pdf": { pages: 3, stat: [600, 1.7e18] }, "Motion.pdf": { pages: 9, stat: [700, 1.7e18] } };
const names = F.renamedFiles(files, [{ name: "Marsh Decl.pdf", size: 500, mtime: 1.7e12 }, { name: "Motion.pdf", size: 700, mtime: 1.7e12 }, { name: "New.pdf", size: 900, mtime: 1.7e12 }]);
check("found by its size", names, { "doc1.pdf": "Marsh Decl.pdf" });
check("two of one size and time: neither", F.renamedFiles(files, [{ name: "a.pdf", size: 500, mtime: 1.7e12 }, { name: "b.pdf", size: 500, mtime: 1.7e12 }]), {});
const got = F.withNewNames({ format: 1, files, cites: [{ key: "ex", from: "Motion.pdf", to: { file: "doc1.pdf", page: 1 } }] }, { "decl|marsh": { file: "doc1.pdf" } }, names);
check("the list and the matches follow", [Object.keys(got.store.files), got.store.cites[0].to.file, got.matches["decl|marsh"].file], [["Marsh Decl.pdf", "doc2.pdf", "Motion.pdf"], "Marsh Decl.pdf", "Marsh Decl.pdf"]);

console.log("3. the names kept beside the matches");
check("renamed twice, still by its listed name", F.noteRename(F.noteRename({}, "doc1.pdf", "B.pdf", true), "B.pdf", "C.pdf", true), { "doc1.pdf": "C.pdf" });
check("…and back again: nothing kept", F.noteRename({ "doc1.pdf": "C.pdf" }, "C.pdf", "doc1.pdf", true), {});
check("a PDF the list never named: nothing kept", F.noteRename({}, "x.pdf", "y.pdf", false), {});
check("a later run's list has the new name: it goes", F.liveRenames({ "doc1.pdf": "Motion.pdf", "gone.pdf": "z.pdf", "doc2.pdf": "Q.pdf" }, files), { "doc2.pdf": "Q.pdf" });
const named = { "Marsh Decl.pdf": { pages: 5, outline: [] }, "Okafor Depo.pdf": { pages: 9, outline: [] } };
const pin = (was, now) => F.pinnedByRename(["decl|marsh", "depo|okafor", "ex"], named, {}, was, now);
check("a source found by the old name is matched to the new", [pin("Marsh Decl.pdf", "Tab 3.pdf"), pin("Okafor Depo.pdf", "Lodged.pdf")], [{ "decl|marsh": { file: "Tab 3.pdf", start: 1, numbering: "auto" } }, { "depo|okafor": { file: "Lodged.pdf", start: 1, numbering: "printed" } }]);
check("…not where the new name still says it, or says another's", [pin("Marsh Decl.pdf", "Declaration of Dana Marsh.pdf"), pin("Marsh Decl.pdf", "Pell Decl.pdf")], [{}, {}]);
check("one PDF read twice", [F.sameDocument({ pages: 2, outline: [[1, "A", 0]] }, { pages: 2, outline: [[1, "A", 1]] }), F.sameDocument({ pages: 2, outline: [] }, { pages: 2, outline: [] })], [true, false]);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
