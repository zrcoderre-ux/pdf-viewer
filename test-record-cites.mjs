// Tests for a brief's record cites as links (viewer/record-cites.js). The
// owner (2026-12-30): "hyperlink record citations in PDF+ … limited to the
// parties briefs (I don't want to accidentally link references in exhibits
// themselves)".
//
// Run: node test-record-cites.mjs   (from the repo root). Every name is invented.

import * as R from "./viewer/record-cites.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const read = (s, o) => R.findRecordCites(s, o).map((c) => `${s.slice(c.start, c.end).replace(/\s+/g, " ")} → ${c.key}${c.exhibit != null ? "#" + c.exhibit : ""} ${c.kind}${c.n == null ? "" : " " + c.n}`);

// The first page, paragraph or exhibit cited, past the link its source's name has.
const cited = (s, o) => { const all = R.findRecordCites(s, o); return all.find((c) => c.kind !== "whole") || all[0]; };

console.log("1. the forms, each cited place a link of its own");
check("a declaration, and its exhibit after it", read("(Marsh Decl., ¶ 5; Ex. 3, p. 12.)"), ["Marsh Decl., ¶ 5 → decl|marsh para 5", "Ex. 3, p. 12 → decl|marsh#3 page 12"]);
check("a deposition's pages and lines", read("Okafor Depo. 45:3-10, 46:2-5"), ["Okafor Depo. 45:3-10 → depo|okafor page 45", "46:2-5 → depo|okafor page 46"]);
check("…its transcript and volume named", read("Okafor Dep. Tr. Vol. II, 45:3-46:2"), ["Okafor Dep. Tr. Vol. II, 45:3-46:2 → depo|okafor page 45"]);
check("a list of paragraphs and of exhibits", read("Marsh Supp. Decl. ¶¶ 4, 7-9 and 12, Exs. A and B."), ["Marsh Supp. Decl. ¶¶ 4 → decl|marsh|supp para 4", "7-9 → decl|marsh|supp para 7", "12 → decl|marsh|supp para 12", "Exs. A → decl|marsh|supp#A exhibit", "B → decl|marsh|supp#B exhibit"]);
check("an exhibit TO a declaration is that declaration's", read("Exhibit C to the Marsh Declaration, ¶ 4, and Exhibit “D” to the Declaration of Lee Okafor."), ["Exhibit C to the Marsh Declaration → decl|marsh#C exhibit", "¶ 4 → decl|marsh para 4", "Exhibit “D” to the Declaration of Lee Okafor → decl|okafor#D exhibit"]);
check("a cite wrapped over lines", read("Dana\nMarsh\n   \nDecl.,\n¶ 5."), ["Marsh Decl., ¶ 5 → decl|marsh para 5"]);
check("…and over a page's end, the page's own number no part of it", [read("Marsh Decl.,\n\f\n¶ 5."), read("Marsh Decl.,\n12\n\f\n¶ 5.")], [["Marsh Decl., ¶ 5 → decl|marsh para 5"], []]);
check("…never over a page left out", read("Marsh Decl.,\n\f\n\n\f\n¶ 5."), []);
check("a record's abbreviation, cited twice", [read("(COE 123; COE 125.)"), read("(COE 123.)")], [["COE 123 → abbr|coe page 123", "COE 125 → abbr|coe page 125"], []]);
check("a year, a row's number and a word are no page", read("Ex. 3, 2019. Marsh Decl., ¶ 5\n2. On May 3. Exhibit A, I submit."), ["Ex. 3 → ex#3 exhibit", "Marsh Decl., ¶ 5 → decl|marsh para 5", "Exhibit A → ex#A exhibit"]);
check("a declaration named with no place in it is not linked", read("The Marsh Declaration is inadmissible."), []);

console.log("2. Id.");
check("the record cite before it", read("(Marsh Decl., ¶ 5.) (Id., ¶ 7.) (Id., Ex. C.)"), ["Marsh Decl., ¶ 5 → decl|marsh para 5", "Id., ¶ 7 → decl|marsh para 7", "Id., Ex. C → decl|marsh#C exhibit"]);
check("an exhibit before it: its paragraphs too", read("(Marsh Decl., Ex. A.) (Id. at pp. 4–6, ¶¶ 1–2.) (Id., ¶ 7.)"), ["Marsh Decl. → decl|marsh whole", "Ex. A → decl|marsh#A exhibit", "Id. at pp. 4–6 → decl|marsh#A page 4", "¶¶ 1–2 → decl|marsh#A para 1", "Id., ¶ 7 → decl|marsh#A para 7"]);
check("…with its page, after the declaration's own paragraph as well", read("(Marsh Decl., ¶ 5, Ex. A.) (Id. at pp. 4–6, ¶ 1.)").slice(2), ["Id. at pp. 4–6 → decl|marsh#A page 4", "¶ 1 → decl|marsh#A para 1"]);
check("…a paragraph alone there goes on with the declaration", read("(Marsh Decl., ¶ 5, Ex. A.) (Id., ¶ 6.)").slice(2), ["Id., ¶ 6 → decl|marsh para 6"]);
const law = "(Marsh Decl., ¶ 5.) Roe v. Poe (2017) 1 Cal.5th 1. (Id. at p. 5.)";
check("a case before it: not the record's", read(law, { others: [[20, law.indexOf(" (Id")]] }), ["Marsh Decl., ¶ 5 → decl|marsh para 5"]);
check("…nor a fact's number", read("(Marsh Decl., ¶ 5.) (UMF 4.) (Id. at 3.)"), ["Marsh Decl., ¶ 5 → decl|marsh para 5"]);

console.log("3. a form named by hand");
check("its words, the page left off", ["(Pltf. Compendium at 45.)", "Tab 4", "Jt. App’x 12-14", "Marsh Statement ¶ 4"].map((s) => R.formOf(s)), [{ text: "Pltf. Compendium", bare: false }, { text: "Tab 4", bare: true }, { text: "Jt. App’x", bare: false }, { text: "Marsh Statement", bare: false }]);
const phrases = R.phrasesOf({ "text|pltf. compendium": { file: "C.pdf", text: "Pltf. Compendium" }, "text|tab 4": { file: "T.pdf", text: "Tab 4", bare: true }, "decl|marsh": { file: "M.pdf" } });
check("read wherever it stands", read("Pltf. Compendium at 45; the Pltf. Compendium; Tab 4 shows; Tab 41", { phrases }), ["Pltf. Compendium at 45 → text|pltf. compendium page 45", "Tab 4 → text|tab 4 whole"]);

console.log("4. which PDFs are a party's brief");
const yes = ["Motion for Protective Order.pdf", "Opposition to Motion to Compel Deposition.pdf", "MSJ - MPA.pdf", "Separate Statement.pdf", "Defendant's Reply_Brief.pdf", "Notice of Motion and Motion; Declaration of Marsh.pdf"];
const no = ["Marsh Decl ISO Motion.pdf", "Reply Declaration of Marsh.pdf", "Exhibits to Motion.pdf", "Motion Exhibits.pdf", "Minute Order.pdf", "Proposed Order on Motion.pdf", "Complaint.pdf", "Request for Judicial Notice ISO Demurrer.pdf", "Scan 004.pdf"];
check("briefs", yes.filter((n) => !R.isPartyBrief(n)), []);
check("everything else", no.filter((n) => R.isPartyBrief(n)), []);

console.log("5. what is attached behind a brief is left out");
check("from an exhibit's cover to the end", R.attachedPages(["Motion", "Argument", "EXHIBIT 1", "a letter", "MEMORANDUM"], { outline: [[1, "Memorandum of Points and Authorities", 4]] }), [false, false, true, true, true]);
check("a cover PDF-Linker read", R.attachedPages(["a", "b", "c"], { exhibits: { A: [1] } }), [false, true, true]);
check("from a declaration, until a bookmark opens a brief", R.attachedPages(["Motion", " 1\nI, Dana Marsh, declare:", "x", "Argument"], { outline: [[1, "Memorandum of Points and Authorities", 3]] }), [false, true, true, false]);
check("a brief's own heading about a declaration is no declaration", R.attachedPages(["a", "b"], { outline: [[2, "The Declaration of Dana Marsh Is Inadmissible", 1]] }), [false, false]);
check("the words EXHIBIT 1 in an argument are no cover", R.attachedPages(["Exhibit 1 " + "shows the notice was sent on time. ".repeat(10)]), [false]);
check("turned on by hand, a declaration's own pages are linked", R.attachedPages(["I, Dana Marsh, declare:", "x", "EXHIBIT A"], null, { forced: true }), [false, false, true]);

console.log("6. where a cite goes");
const files = {
  "Marsh Decl.pdf": { pages: 6, printed: [], paragraphs: [[0, 1], [1, 5]], exhibits: { C: [3] }, outline: [] },
  "Transcript Vol 1.pdf": { pages: 3, printed: [[1], [44], [45]], paragraphs: [], exhibits: {}, outline: [] },
  "Compendium.pdf": { pages: 9, printed: [], paragraphs: [], exhibits: { 7: [4] }, outline: [] },
  "Motion.pdf": { pages: 20, printed: [], paragraphs: [], exhibits: { 7: [15], 9: [17] }, outline: [] },
};
const go = (s, matches = {}, o = {}) => { const c = cited(s, o); const p = R.place(c, { files }, matches, "Motion.pdf"); return p && [p.file, p.page, p.exact]; };
check("the file named for it", [go("Marsh Decl., ¶ 6"), go("Marsh Decl., Ex. C, p. 2")], [["Marsh Decl.pdf", 1, true], ["Marsh Decl.pdf", 5, true]]);
check("a page it does not have: its start, and said so", go("Marsh Decl., Ex. C, p. 40"), ["Marsh Decl.pdf", 0, false]);
check("a declaration's exhibit filed apart", go("Marsh Decl., Ex. 7"), ["Compendium.pdf", 4, true]);
check("a bare exhibit: the one other PDF with its cover, else the brief's own", [go("Ex. 7"), go("Ex. 9"), go("Ex. 11")], [["Compendium.pdf", 4, true], ["Motion.pdf", 17, true], null]);
check("no file named for it: asked, not guessed", go("Okafor Depo. 45:3"), null);
check("the operator's match", go("Okafor Depo. 45:3", { "depo|okafor": { file: "Transcript Vol 1.pdf", start: 1, numbering: "printed" } }), ["Transcript Vol 1.pdf", 2, true]);
check("…over what the folder says, and one exhibit's over its source's", [go("Marsh Decl., ¶ 6", { "decl|marsh": { file: "Compendium.pdf", start: 2 } }), go("Ex. 7, p. 2", { "ex#7": { file: "Transcript Vol 1.pdf", numbering: "count", cover: false } })], [["Compendium.pdf", 1, false], ["Transcript Vol 1.pdf", 1, true]]);
check("a form named by hand", go("Pltf. Compendium at 45", { "text|pltf. compendium": { file: "Transcript Vol 1.pdf", text: "Pltf. Compendium" } }, { phrases }), ["Transcript Vol 1.pdf", 2, true]);

console.log("7. one cite corrected, the others left alone");
{ const store = { files: { "Marsh Decl.pdf": { pages: 9, printed: [], paragraphs: [[2, 4]], paraLast: [[2, 8]], exhibits: { C: [5] }, outline: [] } } };
  const own = { "Marsh Decl.pdf": { pages: 9, printed: [], paragraphs: [[0, 1], [1, 3], [2, 4]], paraTops: [[0, 2], [1, 3], [2, 8]], exhibits: {}, outline: [] } };
  const at = (s, m = {}, o = {}) => { const p = R.place(cited(s), store, m, "Motion.pdf", o); return [p.page, p.exact, !!p.unsure]; };
  check("¶ 3, on a page starting too few to be listed: asked of PDF+'s own reading", [at("Marsh Decl., ¶ 3"), at("Marsh Decl., ¶ 3", {}, own)], [[0, false, true], [1, true, false]]);
  check("one the list settles is not asked", at("Marsh Decl., ¶ 5"), [2, true, false]);
  const c = R.findRecordCites("Marsh Decl., ¶ 3")[0];
  check("its own key", [R.placeKey(c), R.placeKey(cited("Marsh Decl., Ex. C, p. 4")), R.placeKey(R.findRecordCites("Ex. C")[0])], ["decl|marsh@para 3", "decl|marsh#C@page 4", null]);
  const one = { [R.placeKey(c)]: { file: "Marsh Decl.pdf", start: 4 } };
  check("corrected alone", [at("Marsh Decl., ¶ 3", one, own), at("Marsh Decl., ¶ 1", one, own), at("Marsh Decl., ¶ 5", one, own), at("Marsh Decl., Ex. C", one, own)], [[3, true, false], [0, true, false], [2, true, false], [5, true, false]]);
  const cut = { "decl|marsh": { file: "Marsh Decl.pdf", start: 4 } };
  check("a source matched from too late a page still finds what stands before it", [at("Marsh Decl., ¶ 1", cut, own), at("Marsh Decl., ¶ 5", cut, own), at("Marsh Decl., Ex. C", cut, own)], [[0, true, false], [2, true, false], [5, true, false]]);
}

console.log("8. an exhibit's own paragraphs");
{ const store = { files: { "Marsh Decl.pdf": { pages: 14, printed: [], paragraphs: [[0, 1]], paraLast: [[0, 9]], exhibits: { A: [2], B: [12] }, outline: [] } } };
  const own = { "Marsh Decl.pdf": { pages: 14, printed: [], paragraphs: [[0, 1], [3, 1], [7, 1], [8, 2]], paraTops: [[0, 9], [3, 3], [7, 1], [8, 4]], exhibits: { A: [2], B: [12] }, outline: [] } };
  const at = (s, k, o = own) => { const p = R.place(R.findRecordCites(s).filter((c) => c.kind !== "whole")[k], store, {}, "Motion.pdf", o); return [p.page, p.exact]; };
  const s = "(Marsh Decl., Ex. A.) (Id. at pp. 4–6, ¶¶ 1, 2, 9.)";
  check("in the pages cited with it, though ¶ 1 stands in the declaration and the exhibit before", [at(s, 1), at(s, 2), at(s, 3)], [[6, true], [7, true], [8, true]]);
  check("not read there: the first page cited", at(s, 4), [6, true]);
  check("with no page: the exhibit's, or its cover where two pages of it number that, never the declaration's", [at("(Marsh Decl., Ex. A.) (Id., ¶ 4.)", 1), at("(Marsh Decl., Ex. A.) (Id., ¶ 3.)", 1)], [[8, true], [2, false]]);
}

console.log("9. an exhibit with no cover sheet read, by the PDF's bookmarks");
{ const T = ["Exhibit A", "EXHIBIT 12", "Ex. 3 - Lease Agreement", "Exh. B: What the roof is", "Exhibit “C” Lease", "Exhibit A (Lease)", "Plaintiff's Exhibit 4"];
  check("titles that name one", T.map(R.markedExhibit), ["A", "12", "3", "B", "C", "A", "4"]);
  check("titles that do not", ["Exhibit A Is Inadmissible Hearsay", "Exhibits A-C", "Exhibit A - C", "Exhibit to the Declaration", "Ex Parte Application", "Example", "Declaration", "Exhibit A and B"].map(R.markedExhibit), Array(8).fill(null));
  const outline = [[1, "Declaration", 0], [1, "Exhibit A - Lease", 2], [2, "Exhibit A, p. 2", 3], [2, "Rent", 4], [1, "Exhibit B", 6], [1, "Proof of Service", 9]];
  const files = { "Marsh Decl.pdf": { pages: 10, printed: [], paragraphs: [], exhibits: {}, outline }, "Motion.pdf": { pages: 5, exhibits: {}, outline: [[1, "Exhibit B Is Hearsay", 2]] } };
  const own = { "Marsh Decl.pdf": { ...files["Marsh Decl.pdf"], sparse: [2] } };
  const at = (s, f = files, o = own) => { const p = R.place(cited(s), { files: f }, {}, "Motion.pdf", o); return p && [p.file, p.page, p.exact, !!p.unsure]; };
  check("a declaration's exhibit, and its pages with and without a cover sheet", [at("Marsh Decl., Ex. A"), at("Marsh Decl., Ex. A, p. 2"), at("Marsh Decl., Ex. B, p. 2")], [["Marsh Decl.pdf", 2, true, false], ["Marsh Decl.pdf", 4, true, false], ["Marsh Decl.pdf", 7, true, false]]);
  check("a page past its end is not guessed", at("Marsh Decl., Ex. B, p. 4"), ["Marsh Decl.pdf", 6, false, false]);
  check("a bare exhibit", at("Ex. B"), ["Marsh Decl.pdf", 6, true, false]);
  check("PDF+'s reading is asked before a page is settled", at("Marsh Decl., Ex. B, p. 2", files, {})[3], true);
  const listed = { ...files, "Marsh Decl.pdf": { ...files["Marsh Decl.pdf"], exhibits: { A: [1] } } };
  check("a cover sheet read comes first", at("Marsh Decl., Ex. A", listed), ["Marsh Decl.pdf", 1, true, false]);
  const twice = { ...files, "Marsh Decl.pdf": { ...files["Marsh Decl.pdf"], outline: [[1, "Exhibit A", 2], [1, "Exhibit A", 5]] } };
  check("two bookmarks of one name: neither", at("Ex. A", twice, {}), null);
  const later = { ...files, "Marsh Decl.pdf": { ...files["Marsh Decl.pdf"], outline: [] } };
  check("a bookmark added since the list was written", at("Marsh Decl., Ex. A", later), ["Marsh Decl.pdf", 2, true, false]);
}

console.log("10. a declaration named with its exhibit, both links (owner, 2026-12-31)");
{ const s = "(Decl. O’Quarle, Exh. G.)";
  check("the kind first and no “of”", read(s), ["Decl. O’Quarle → decl|o quarle whole", "Exh. G → decl|o quarle#G exhibit"]);
  check("…with no comma, a paragraph, a deposition", [read("Decl. O’Quarle Exh. G"), read("Decl. O’Quarle, ¶ 4, Exh. G"), read("Depo. Okafor 45:3")], [["Decl. O’Quarle → decl|o quarle whole", "Exh. G → decl|o quarle#G exhibit"], ["Decl. O’Quarle, ¶ 4 → decl|o quarle para 4", "Exh. G → decl|o quarle#G exhibit"], ["Depo. Okafor 45:3 → depo|okafor page 45"]]);
  check("…never a transcript's own words, a sentence or a name alone", [read("the Dep. Tr. 45:3"), read("in the Decl. The notice, p. 3"), read("see Decl. O’Quarle")], [[], [], []]);
  const pages = ["OPPOSITION", "Argument " + s, " 1\n DECLARATION OF SEAN O’QUARLE", "I, Sean O’Quarle, declare:", "EXHIBIT G", "x", "SUPPLEMENTAL DECLARATION OF LEE MARSH\nI, Lee Marsh, declare:", "EXHIBIT H"];
  const inside = R.declarationsIn(pages);
  check("the declarations in the brief's own PDF", inside, [[2, "Declaration of SEAN O’QUARLE"], [6, "SUPPLEMENTAL Declaration of Lee Marsh"]]);
  const opp = (o = {}) => ({ "Opposition.pdf": { pages: 8, printed: [], paragraphs: [], exhibits: { G: [4], H: [7] }, outline: [], ...o } });
  const own = { "Opposition.pdf": opp()["Opposition.pdf"] };
  const at = (s, { m = {}, files = opp(), i = inside } = {}) => R.findRecordCites(s, { phrases: R.phrasesOf(m) }).map((c) => { const p = R.place(c, { files }, m, "Opposition.pdf", own, i); return p && [p.page, p.exact]; });
  check("found in it, by its words", at(s), [[2, true], [4, true]]);
  check("…by its bookmark, its exhibits bookmarked beside it", at("(O’Quarle Decl., Exh. G.)", { files: opp({ outline: [[1, "Declaration of Sean O’Quarle", 3], [1, "Exhibits", 4]] }), i: [] }), [[3, true], [4, true]]);
  check("another declaration's exhibit is not its own", at("(O’Quarle Decl., Exh. H.)"), [[2, true], [2, false]]);
  check("the declaration not found: its name asks, its exhibit goes where it did", at(s, { i: [] }), [null, [4, true]]);
  const hand = (start, end) => ({ "text|decl. o’quarle": { file: "Opposition.pdf", start, end, text: "Decl. O’Quarle", bare: true } });
  check("its name linked by hand, whatever pages were given: the exhibit's link stays", [at(s, { m: hand(3, 4) }), at(s, { m: hand(3) }), at(s, { m: hand(6), i: [] })], [[[2, true], [4, true]], [[2, true], [4, true]], [[5, true], [4, true]]]);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
