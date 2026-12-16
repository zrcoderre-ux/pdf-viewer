// Tests for the evidentiary objection grid (viewer/objections.js;
// text-reader.js "OBJECTIONS"). The owner (2026-12-13), of "List objections by
// number with blank Sustained/Overruled boxes, then export the list in house
// form": "do it".
//
//   1. a table of objections as PDF-Linker exports one (│ cells, ─ rules, its
//      columns each at their own leading, running on over a page break);
//   2. the prose form of rule 3.1354(b) ("Objection Number 1", "Material
//      Objected to:", "Grounds for Objection 1:"), two sets of evidence, and
//      a proposed order that lists the numbers over again;
//   3. a table with a number column and a rule under every row, and a second
//      run from 1;
//   4. objections numbered bare ("1. …"), and a brief that has none;
//   5. the evidence a ruling names, and the grounds a party stated;
//   6. the rulings kept, and the list in house form.
//
// TABLE and PROSE (test-objections-fixtures.mjs) are invented pages as
// PDF-Linker's own page reader wrote them, so the shapes are the export's.
//
// Run: node test-objections.mjs   (from the repo root). Every name is invented.

import * as OB from "./viewer/objections.js";
import { TABLE, PROSE } from "./test-objections-fixtures.mjs";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const pagesOf = (pages) => pages.map((lines) => ({ lines }));

console.log("1. a table as the export draws it");
const t = OB.parseObjections(pagesOf(TABLE));
check("four objections, in the party's numbering", t.map((o) => o.id), ["1", "2", "3", "4"]);
check("each on the page it starts on", t.map((o) => o.page), [0, 0, 0, 1]);
check("the material, its cells joined", t[0].material, "Quistrell Declaration, Paragraph 4: \"I saw the dispatcher sign the release on March 3.\"");
check("the grounds, off their own column", t[0].grounds, "Lacks foundation; lacks personal knowledge. (Evid. Code, sections 403, 702.)");
check("a ground that starts a row above its objection is that objection's", t[2].grounds, "Hearsay. (Evid. Code, section 1200.) Not authenticated. (Evid. Code, section 1401.)");
check("…and not the one before's", t[1].grounds, "Speculation; improper lay opinion. (Evid. Code, section 800.)");
check("the material runs on over the page break", /the letter from the insurer\..*the policy had lapsed\.$/.test(t[2].material), true);
check("the Ruling column's blanks are no one's text", t.some((o) => /Sustained|Overruled|____/.test(o.material + o.grounds)), false);
check("the header is not an objection's text", t.some((o) => /Grounds for Objection|Ruling on the/.test(o.material + o.grounds)), false);
check("the heading names whose evidence", t[0].source, "Quistrell Decl.");
check("the evidence each addresses", t.map((o) => o.evidence), ["Quistrell Decl., ¶ 4", "Quistrell Decl., ¶ 6", "Quistrell Decl., ¶ 9, Ex. C", "Quistrell Decl., ¶ 12"]);
check("the grounds stated, in their order", t.map((o) => o.stated.map((g) => g.id)), [["foundation", "knowledge"], ["speculation", "lay"], ["hearsay", "authentication"], ["hearsay", "relevance"]]);

console.log("1a. a caption boxed with │ ahead of the table");
// The owner, 2026-12-16: the caption's right-hand cell ("Case No.: …"
// through "Complaint Filed: …") was shown as Objection 1's text. Invented.
const CAPTIONED = [[
  " 1  TOMAS VELLACOURT, an individual,   │ Case No.: 24STCV00000",
  " 2                                     │",
  " 3            Plaintiff,               │ Hon. Dana Whitaker  Dept. 99",
  " 4       v.                            │",
  " 5  BRASSWICK HOLDINGS, LLC,           │ PLAINTIFF'S EVIDENTIARY OBJECTIONS",
  " 6                                     │ TO DEFENDANT'S EVIDENCE",
  " 7            Defendant.               │ [Filed concurrently with Opposition]",
  " 8                                     │ Hearing Date: March 2, 2027",
  " 9                                     │ Time: 8:30 a.m.",
  "10                                     │ Complaint Filed: May 1, 2025",
  "    ───────────────────────────────────┴──────────────────────────────",
  "11  ─────────────────────┬─────────────────────────┬──────────────────",
  "12  Material Objected to │ Grounds for Objection   │ Ruling",
  "    ─────────────────────┼─────────────────────────┼──────────────────",
  "13  1. Orsa Decl., ¶ 7.  │ Plaintiff objects to    │ Sustained: ____",
  "14                       │ paragraph 7. Hearsay.   │ Overruled: ____",
  "                         │                         │",
  "15  2. Orsa Decl., ¶ 9.  │ Lacks foundation.       │ Sustained: ____",
  "16                       │                         │ Overruled: ____",
  "    ─────────────────────┴─────────────────────────┴──────────────────",
  "28",
]];
const cap = OB.parseObjections(pagesOf(CAPTIONED));
check("the objections under the caption", cap.map((o) => o.id), ["1", "2"]);
check("the caption is no objection's text", cap.some((o) => /Case No|Hearing Date|Complaint Filed|EVIDENTIARY|VELLACOURT/.test(o.material + o.grounds)), false);
check("Objection 1's grounds are its own", cap[0].grounds, "Plaintiff objects to paragraph 7. Hearsay.");

console.log("2. the prose form");
const p = OB.parseObjections(pagesOf(PROSE));
check("three objections; the proposed order adds none", p.map((o) => o.id), ["1", "2", "3"]);
check("material", p.map((o) => o.material), ["Rennick Declaration, page 3, lines 4-9: \"The driver told me the load had shifted before the trip.\"", "Rennick Declaration, Exhibit 7.", "Ollenburg Deposition, 45:3-46:2."]);
check("grounds; the Court's Ruling line is not among them", p.map((o) => o.grounds), ["Hearsay (Evid. Code, section 1200); lacks foundation (Evid. Code, section 403).", "The exhibit is not authenticated and is irrelevant.", "Argumentative; misstates the testimony."]);
check("each set's heading names its evidence", p.map((o) => o.source), ["Rennick Decl.", "Rennick Decl.", "Ollenburg Depo."]);
check("the evidence each addresses", p.map((o) => o.evidence), ["Rennick Decl., 3:4-9", "Rennick Decl., Ex. 7", "Ollenburg Depo., 45:3-46:2"]);

console.log("3. a number column, a rule under every row, a second run from 1");
const RULED = [[
  "    ────┬──────────────────────────┬─────────────────┬──────────",
  " 1  No. │ Material Objected To     │ Grounds         │ Ruling",
  "    ────┼──────────────────────────┼─────────────────┼──────────",
  " 2  1   │ Marsh Decl., ¶ 3: \"He    │ Hearsay.        │",
  " 3      │ said so.\"                │                 │",
  "    ────┼──────────────────────────┼─────────────────┼──────────",
  " 4  2   │ Marsh Decl., ¶¶ 5-7.     │ Lacks           │",
  " 5      │ Evid. Code section       │ foundation.     │",
  " 6      │ 1200. is not cited there │                 │",
  "    ────┴──────────────────────────┴─────────────────┴──────────",
  " 7  OBJECTIONS TO THE DECLARATION OF PRIYA ANAND, M.D.",
  "    ────┬──────────────────────────┬─────────────────┬──────────",
  " 8  No. │ Material Objected To     │ Grounds         │ Ruling",
  "    ────┼──────────────────────────┼─────────────────┼──────────",
  " 9  1   │ ¶ 4, lines 2 through 6.  │ Improper expert │",
  "10      │                          │ opinion.        │",
  "    ────┴──────────────────────────┴─────────────────┴──────────",
]];
const r = OB.parseObjections(pagesOf(RULED));
check("the second run is its own set", r.map((o) => o.id), ["1", "2", "2:1"]);
check("a number in the text is not an objection", r[1].material, "Marsh Decl., ¶¶ 5-7. Evid. Code section 1200. is not cited there");
check("grounds by the row", r.map((o) => o.grounds), ["Hearsay.", "Lacks foundation.", "Improper expert opinion."]);
check("a heading's declarant, without her degree", r[2].evidence, "Anand Decl., ¶ 4");
check("a paragraph range", r[1].evidence, "Marsh Decl., ¶¶ 5-7");

console.log("4. bare numbers, and a document with no objections");
const BARE = [[
  " 1  DEFENDANT'S EVIDENTIARY OBJECTIONS",
  " 2  1. Okafor Decl., ¶ 2: \"The lease was signed in 2019.\"",
  " 3  Grounds: Secondary evidence rule; hearsay.",
  " 4  2. Okafor Decl., Ex. B.",
  " 5  Grounds: Lacks authentication.",
]];
const b = OB.parseObjections(pagesOf(BARE));
check("read where none is worded \"Objection No.\"", b.map((o) => [o.id, o.material, o.grounds]), [["1", "Okafor Decl., ¶ 2: \"The lease was signed in 2019.\"", "Secondary evidence rule; hearsay."], ["2", "Okafor Decl., Ex. B.", "Lacks authentication."]]);
const BRIEF = [[
  " 1  MEMORANDUM OF POINTS AND AUTHORITIES",
  " 2  Plaintiff's objection to the declaration is without merit. The",
  " 3  objection 1 that Defendant raises was overruled once already.",
  " 4  A. The Lease",
]];
check("a brief has none", OB.parseObjections(pagesOf(BRIEF)), []);
check("a page's footer and the margin numbers are not text", OB.bodyLines(pagesOf([Array.from({ length: 28 }, (_, i) => `${String(i + 1).padStart(2)}  line ${i + 1}`).concat(["    OBJECTIONS TO EVIDENCE - 3"])])).map((l) => l.text).slice(-2), ["line 27", "line 28"]);

console.log("5. the evidence named, and the grounds stated");
check("Declaration of, a full name", OB.sourceLabel("Declaration of Dana Whitaker in Support of the Motion"), "Whitaker Decl.");
check("a suffix is not the surname", OB.sourceLabel("DECLARATION OF HOLLIS BRANDT, JR. FILED"), "Brandt Decl.");
check("a deposition", OB.sourceLabel("Deposition of Lena Castellanos, 12:4"), "Castellanos Depo.");
check("\"the Declaration\" names no one", OB.sourceLabel("See the Declaration at paragraph 4"), "");
check("page and line", OB.evidenceLabel("Castellanos Depo. at 12:4-13:2", ""), "Castellanos Depo., 12:4-13:2");
check("the heading's source where the material names none", OB.evidenceLabel("Paragraph 8, the second sentence", "Whitaker Decl."), "Whitaker Decl., ¶ 8");
check("the party's own cite goes with its ground", OB.statedGrounds("Irrelevant (Evid. Code, §§ 210, 350-351); hearsay."), [{ id: "relevance", label: "Irrelevant", secs: ["210", "350-351"] }, { id: "hearsay", label: "Hearsay", secs: ["1200"] }]);
check("\"authentication\" in passing is not a ground", OB.statedGrounds("Hearsay; counsel's authentication supplies no exception.").map((g) => g.id), ["hearsay"]);

console.log("6. the rulings kept, and the house list");
let store = OB.parseStore("");
const NAME = "Objections to Quistrell Declaration.txt";
store = OB.withRuling(store, NAME, "1", OB.rulingPatch(t[0], {}, "overruled"));
store = OB.withRuling(store, NAME, "3", OB.rulingPatch(t[2], {}, "sustained"));
check("two grounds stated: Sustained ticks neither", OB.rulingOf(store, NAME, "3"), { ruling: "sustained" });
store = OB.withRuling(store, NAME, "3", { grounds: ["hearsay"] });
check("a line in house form", OB.houseLine(t[2], OB.rulingOf(store, NAME, "3")), "Objection 3 (Quistrell Decl., ¶ 9, Ex. C). Sustained. Hearsay. (Evid. Code, § 1200.)");
check("overruled says no ground", OB.houseLine(t[0], OB.rulingOf(store, NAME, "1")), "Objection 1 (Quistrell Decl., ¶ 4). Overruled.");
check("not ruled on: no line", OB.houseLine(t[1], OB.rulingOf(store, NAME, "2")), "");
check("one stated ground is taken with Sustained", OB.rulingPatch({ stated: [{ id: "hearsay" }] }, {}, "sustained"), { ruling: "sustained", grounds: ["hearsay"] });
check("two grounds, the sections in order", OB.groundText(t[0], ["knowledge", "foundation"]), "Lacks personal knowledge; lacks foundation. (Evid. Code, §§ 403, 702.)");
check("a ground with no section prints none", OB.groundText(t[1], ["speculation"]), "Speculation.");
check("a ground the party did not state takes the list's section", OB.groundText(t[1], ["prejudice"]), "Undue prejudice. (Evid. Code, § 352.)");
store = OB.withRuling(store, NAME, "4", { ruling: "part", text: "Sustained as to the quoted statement, which is hearsay (Evid. Code, § 1200); otherwise overruled" });
check("typed words stand in the ground's place, closed", OB.houseLine(t[3], OB.rulingOf(store, NAME, "4")), "Objection 4 (Quistrell Decl., ¶ 12). Sustained in part and overruled in part. Sustained as to the quoted statement, which is hearsay (Evid. Code, § 1200); otherwise overruled.");
store = OB.withRuling(store, NAME, "1", { evidence: "" });
check("an evidence label cleared stays cleared", OB.houseLine(t[0], OB.rulingOf(store, NAME, "1")), "Objection 1. Overruled.");
store = OB.withRuling(store, NAME, "1", { evidence: null });
check("the numbering skips what is not ruled on", OB.houseLines(t, store, NAME), [
  "Objection 1 (Quistrell Decl., ¶ 4). Overruled.",
  "Objection 3 (Quistrell Decl., ¶ 9, Ex. C). Sustained. Hearsay. (Evid. Code, § 1200.)",
  "Objection 4 (Quistrell Decl., ¶ 12). Sustained in part and overruled in part. Sustained as to the quoted statement, which is hearsay (Evid. Code, § 1200); otherwise overruled.",
]);
check("the count", OB.ruledCount(store, NAME, t), 3);
check("the store reads back as written", OB.parseStore(OB.storeText(store)), store);
check("a ruling taken back leaves nothing kept", OB.withRuling(OB.withRuling(OB.parseStore(""), NAME, "2", { ruling: "overruled" }), NAME, "2", { ruling: null }).docs, {});
const docs = [{ name: NAME, title: "Objections to Quistrell Declaration", objections: t }, { name: "P.txt", title: "Plaintiff's Objections", objections: p }];
check("one document ruled on: the label and its lines", OB.houseList(docs, store).split("\n").slice(0, 3), ["EVIDENTIARY OBJECTIONS", "", "Objection 1 (Quistrell Decl., ¶ 4). Overruled."]);
let both = OB.withOption(store, "rest", true);
for (const o of p) both = OB.withRuling(both, "P.txt", o.id, { ruling: "overruled" });
both = OB.withOption(OB.withTitle(both, "P.txt", "Plaintiff's Objections to Defendant's Evidence"), "group", true);
check("two documents: each under its title, the rest said once, runs grouped", OB.houseList(docs, both), [
  "EVIDENTIARY OBJECTIONS",
  "",
  OB.REST_SENTENCE,
  "",
  "Objections to Quistrell Declaration:",
  "",
  "Objection 1 (Quistrell Decl., ¶ 4). Overruled.",
  "Objection 3 (Quistrell Decl., ¶ 9, Ex. C). Sustained. Hearsay. (Evid. Code, § 1200.)",
  "Objection 4 (Quistrell Decl., ¶ 12). Sustained in part and overruled in part. Sustained as to the quoted statement, which is hearsay (Evid. Code, § 1200); otherwise overruled.",
  "",
  "Plaintiff's Objections to Defendant's Evidence:",
  "",
  "Objections 1 through 3. Overruled.",
  "",
].join("\n"));
check("nothing ruled on: nothing to copy", OB.houseList(docs, OB.parseStore("")), "");
check("no line opens on a bare numeral", OB.houseList(docs, both).split("\n").some((l) => /^\d/.test(l)), false);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
