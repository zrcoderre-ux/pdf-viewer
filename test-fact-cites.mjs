// Tests for the brief pages that cite a separate statement's facts
// (viewer/fact-cites.js; text-reader.js "FACT TABLE", the Briefs column). The
// owner (2026-12-13), of "Fact-to-brief cross-reference. In the fact table,
// show which brief pages argue each UMF, so you can see disputed facts nobody
// discusses": "do the rest".
//
//   1. which of a folder's files are briefs, by their names;
//   2. a cite to numbered facts: its label, its numbers, a range, a list;
//   3. what is no cite;
//   4. a brief's cites by page, over a pleading gutter and a line's end;
//   5. each row's brief pages; the additional facts apart from the moving
//      party's; the sort and the filter the table takes from them.
//
// Run: node test-fact-cites.mjs   (from the repo root). Every name is invented.

import * as FC from "./viewer/fact-cites.js";
import * as SS from "./viewer/separate-statement.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const cites = (s) => FC.findFactCites(s).map((c) => [c.label, c.add, c.nums]);

console.log("1. which files are briefs");
{
  const brief = (n) => FC.isBriefName(n);
  check("the motion, the opposition and the reply", ["Memorandum of Points and Authorities.txt", "Opposition to Motion for Summary Judgment.txt", "Reply.txt", "MSJ.txt", "Reply_Brief.txt"].map(brief), [true, true, true, true, true]);
  check("a separate statement is none, a reply one neither", ["Separate Statement in Opposition.txt", "Reply Separate Statement.txt", "Response to SSUF.txt"].map(brief), [false, false, false]);
  check("nor a declaration, exhibits, objections or an order", ["Declaration of Dana Melbury in Support of Motion.txt", "Exhibits to Opposition.txt", "Objections to Evidence.txt", "Proposed Order on Motion.txt", "Request for Judicial Notice.txt"].map(brief), [false, false, false, false, false]);
  check("a notice of motion carrying a declaration leads with the motion", brief("Notice of Motion and Motion; Memorandum; Declaration of Dana Melbury.txt"), true);
  check("a name saying neither is read", brief("Harrowgate v. Pellgrave 03.txt"), true);
  check("a quarantined export's name", brief("Opposition.txt.LEAK"), true);
  check("what a brief is, in a word", ["Reply Brief.txt", "Opposition to Motion.txt", "Memorandum of Points and Authorities.txt", "Demurrer.txt", "Harrowgate 03.txt"].map(FC.briefWord), ["Reply", "Opposition", "Motion", "Demurrer", ""]);
}

console.log("2. a cite to numbered facts");
{
  check("one fact", cites("The lease ended in May. (UMF 12.)"), [["UMF", false, [12]]]);
  check("Nos., a range and a list", cites("It was not renewed (UMF Nos. 3-5, 7 and 9.)"), [["UMF", false, [3, 4, 5, 7, 9]]]);
  check("through, and an en dash", cites("See SSUF 14 through 16; UF 20–22."), [["SSUF", false, [14, 15, 16]], ["UF", false, [20, 21, 22]]]);
  check("a paragraph sign", cites("(SSUF ¶ 12; DSS ¶¶ 4, 6.)"), [["SSUF", false, [12]], ["DSS", false, [4, 6]]]);
  check("the additional facts", cites("Pellgrave tendered payment. (AMF 2; PAMF Nos. 4-5.)"), [["AMF", true, [2]], ["PAMF", true, [4, 5]]]);
  check("in words", cites("Undisputed Material Facts 14 through 16. Additional Material Fact No. 3. undisputed fact no. 11"), [["Undisputed Material Facts", false, [14, 15, 16]], ["Additional Material Fact", true, [3]], ["undisputed fact", false, [11]]]);
  check("the separate statement by name", cites("See Separate Statement, Fact No. 4; Sep. Stmt. No. 6; Separate Statement of Undisputed Material Facts Nos. 1, 2, and 3."), [["Separate Statement, Fact", false, [4]], ["Sep. Stmt.", false, [6]], ["Separate Statement of Undisputed Material Facts", false, [1, 2, 3]]]);
  check("a plural's s, and an ampersand", cites("UMFs 8 & 9"), [["UMFs", false, [8, 9]]]);
  check("a number named twice is one", cites("UMF 3, 3-4"), [["UMF", false, [3, 4]]]);
}

console.log("3. what is no cite");
{
  check("a reporter's volume is no fact of the list", cites("(UMF 3; 14 Cal.App.4th 100.) UMF 5, 22 Cal.4th 9"), [["UMF", false, [3]], ["UMF", false, [5]]]);
  check("fact, the word", cites("The fact 3 people came is undisputed. In fact 12 were there. (Fact 7.)"), []);
  check("…but Fact No. is one", cites("Fact No. 7; Facts Nos. 8 & 9"), [["Fact", false, [7]], ["Facts", false, [8, 9]]]);
  check("a page and line is no fact", cites("SS 12:3"), []);
  check("a statute, a section, a label inside a word", cites("CCP 437c. Section 12. BUMF 3. UMFA 4"), []);
  check("a backwards range is a number and no range", cites("UMF 9-2"), [["UMF", false, [9]]]);
  check("a year after a range is not run through", cites("UMF 3-2019")[0][2], [3]);
}

console.log("4. a brief's cites by page");
{
  const pages = [
    { number: 1, printed: null, lines: [" 1  MEMORANDUM OF POINTS AND AUTHORITIES", " 2  Harrowgate moves for summary judgment."] },
    { number: 2, printed: "1", lines: [" 1  Harrowgate finished the work. (UMF", " 2  2.) Payment came due and none was made. (UMF Nos. 5-", " 3  6.)"] },
    { number: 3, printed: "2", lines: ["12  No lien was challenged (UMF 7)."] },
  ];
  const got = FC.briefCites(pages);
  check("the pages that cite, by their place and their numbers", got.map((p) => [p.page, p.number, p.printed]), [[1, 2, "1"], [2, 3, "2"]]);
  check("a cite broken over a line's end is read", got[0].cites.map((c) => c.nums), [[2], [5, 6]]);
  check("the gutter's number is not the fact's", got[1].cites.map((c) => c.nums), [[7]]);
  check("a page's text, the gutter dropped", FC.pageText([" 1  One", " 2  two.", "28"]), "One two.");
}

console.log("5. each row's brief pages");
{
  const HEAD = "| MOVING PARTY'S UNDISPUTED MATERIAL FACTS AND SUPPORTING EVIDENCE | OPPOSING PARTY'S RESPONSE AND SUPPORTING EVIDENCE |";
  const st = SS.parseStatement([{ lines: [HEAD, "| --- | --- |",
    "| 1. The contract was signed. Evidence: Ex. A. | 1. Undisputed. |",
    "| 2. The work was finished. Evidence: Ex. B. | 2. Disputed. |",
    "| 3. Payment came due. Evidence: Ex. C. | 3. Disputed. |",
    "| 1. Payment was tendered. Evidence: Ex. D. | 1. Disputed. |",
    "| 2. It was refused. Evidence: Ex. E. | 2. Undisputed. |"] }]);
  const page = (i, text) => ({ number: i + 1, printed: null, lines: [text] });
  const briefs = [
    { name: "Motion.txt", pages: FC.briefCites([page(0, "No cite here."), page(1, "(UMF 1, 2.)"), page(2, "(UMF 2.) And again (UMF 2).")]) },
    { name: "Opposition.txt", pages: FC.briefCites([page(0, "(UMF 2; AMF 1.)")]) },
    { name: "Reply.txt", pages: FC.briefCites([page(0, "Nothing by number.")]) },
  ];
  const got = FC.argued(st, "Opposition Separate Statement.txt", briefs);
  const brief = (id) => (got.get(id) || []).map((b) => [b.brief, b.pages.map((p) => p.number)]);
  check("a fact, by brief and page", brief(1), [["Motion.txt", [2, 3]], ["Opposition.txt", [1]]]);
  check("a page citing a fact twice is one page", got.get(1)[0].pages[1].labels, ["UMF 2"]);
  check("a fact one brief cites", brief(0), [["Motion.txt", [2]]]);
  check("a fact no brief cites", [got.has(2), brief(2)], [false, []]);
  check("AMF 1 is the additional facts' 1, UMF 1 the moving party's", [brief(3), brief(4), got.get(3)[0].pages[0].labels], [[["Opposition.txt", [1]]], [], ["AMF 1"]]);
  check("how many pages cite a row", [FC.arguedCount(got.get(1)), FC.arguedCount(got.get(2))], [3, 0]);
  check("which sections are the additional facts", FC.sectionsAdditional(st, "x.txt"), [false, true]);
  const one = SS.parseStatement([{ lines: ["| OPPOSING PARTY'S ADDITIONAL MATERIAL FACTS AND SUPPORTING EVIDENCE | MOVING PARTY'S RESPONSE |", "| --- | --- |", "| 1. Payment was tendered. | 1. Disputed. |", "| 2. It was refused. | 2. Disputed. |"] }]);
  check("a statement of the additional facts alone, by its header", [FC.sectionsAdditional(one, "x.txt"), [...FC.argued(one, "x.txt", briefs).keys()]], [[true], [0]]);
  check("…or by its file's name", FC.sectionsAdditional(SS.parseStatement([{ lines: ["| 1. A. | 1. Disputed. |", "| 2. B. | 2. Disputed. |"] }]), "Statement of Additional Facts.txt"), [true]);
  const uncited = (r) => r.n != null && !got.has(r.id);
  check("the disputed facts no brief cites", SS.viewRows(st.rows, { group: "disputed", only: uncited }).map((r) => r.id), [2]);
  check("sorted by brief pages, the uncited first", SS.viewRows(st.rows, { sort: { by: "briefs", dir: 1 }, briefsOf: (r) => FC.arguedCount(got.get(r.id)) }).map((r) => r.id), [2, 4, 0, 3, 1]);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
