// Tests for the judicial notice grid (viewer/judicial-notice.js;
// text-reader.js "JUDICIAL NOTICE"). The owner (2026-12-13), of "Request for
// judicial notice grid. Like the objection grid, list each RJN item with
// Granted/Denied and export it in your list form": "do the rest".
//
//   1. a request that numbers its items, a memorandum after it;
//   2. one that lists them by exhibit; one by letter; one that lists nothing;
//      a brief that is no request;
//   3. the basis a party states, and what an item is called;
//   4. the rulings kept, and the list.
//
// Run: node test-judicial-notice.mjs   (from the repo root). Every name is invented.

import * as JN from "./viewer/judicial-notice.js";
import { NUMBERED, EXHIBITS, ONE } from "./test-judicial-notice-fixtures.mjs";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const pagesOf = (pages) => pages.map((lines) => ({ lines }));

console.log("1. numbered items");
const n = JN.parseRequests(pagesOf(NUMBERED));
check("four items; the caption's \"1.\" and the memorandum's are none", n.map((o) => o.id), ["1", "2", "3", "4"]);
check("keyed by number", n.map((o) => o.kind), ["number", "number", "number", "number"]);
check("the item, its lines joined", n[0].material, "The Complaint filed in Quistrell v. Halvorsen Freight, Inc., Los Angeles Superior Court Case No. 21STZV04512, a true and correct copy of which is attached as Exhibit A. (Evid. Code, § 452, subd. (d).)");
check("the basis is cut from the item where it turns to it", [n[1].material, n[1].basis], ["A true and correct copy of the Grant Deed recorded on March 3, 2020 in the Official Records of Los Angeles County, attached as Exhibit B.", "Judicial notice is proper under Evidence Code section 452, subdivisions (c) and (h)."]);
check("what each is called", n.map((o) => o.label), ["Ex. A, Complaint", "Ex. B, Grant Deed", "", "Ex. C, Minute Order"]);
check("the basis each cites; one that cites none takes the request's", n.map((o) => o.stated), [["452d"], ["452c", "452h"], ["452c", "452d", "452h", "453"], ["452d"]]);
check("the memorandum is not the last item's text", /MEMORANDUM|may notice/.test(n[3].material + n[3].basis), false);

console.log("2. by exhibit, by letter, a single sentence, and a brief");
const x = JN.parseRequests(pagesOf(EXHIBITS));
check("two exhibits; the proposed order adds none", x.map((o) => [o.id, o.key, o.kind]), [["x:1", "1", "exhibit"], ["x:2", "2", "exhibit"]]);
check("an exhibit named again in its own item is its text", x[1].material, "Declaration of Tobias Rennick filed in the prior action, which is attached hereto as Exhibit 2.");
check("the exhibit is not said twice", x.map((o) => o.label), ["Notice of Ruling", "Declaration of Tobias Rennick"]);
check("the request's one basis", x.map((o) => o.stated), [["452d"], ["452d"]]);
const LETTERS = [[
  " 1  REQUEST FOR JUDICIAL NOTICE",
  " 2  Defendant asks the Court to take judicial notice of:",
  " 3  A. The Judgment entered in Marsh v. Anand, attached as Exhibit 1.",
  " 4  B. Los Angeles Municipal Code section 12.21.",
  " 5  Dated: June 9, 2026",
]];
const l = JN.parseRequests(pagesOf(LETTERS));
check("lettered", l.map((o) => [o.id, o.label]), [["l:A", "Ex. 1, Judgment"], ["l:B", "Los Angeles Municipal Code section 12.21"]]);
const w = JN.parseRequests(pagesOf(ONE));
check("a request that lists nothing is one row", w.map((o) => [o.id, o.kind, o.label, o.stated]), [["all", "whole", "Ex. A, First Amended Complaint", ["452d"]]]);
check("…its text what follows \"judicial notice of\"", w[0].material, "the First Amended Complaint filed in this action on May 1, 2026, attached as Exhibit A. (Evid. Code, § 452, subd. (d).)");
const BRIEF = [[
  " 1  MEMORANDUM OF POINTS AND AUTHORITIES",
  " 2  1. The lease was signed in 2019.",
  " 3  2. Plaintiff's objection is without merit.",
]];
check("a brief that never says the words has none", JN.parseRequests(pagesOf(BRIEF)), []);

console.log("3. the basis stated, and the cite");
check("subdivisions in a run", JN.statedBases("Evidence Code section 452, subdivisions (c), (d), and (h)"), ["452c", "452d", "452h"]);
check("the short form, and 453", JN.statedBases("Evid. Code, §§ 452(d), 453"), ["452d", "453"]);
check("452 with no subdivision names none", JN.statedBases("Evidence Code section 452"), []);
check("a number that is no section", JN.statedBases("judicial notice of the 452 pages of the record"), []);
check("another code's subdivision is not read", JN.statedBases("Code Civ. Proc., § 430.30, subd. (a)"), []);
check("one subdivision", JN.basisText(["452d"]), "(Evid. Code, § 452, subd. (d).)");
check("two, in order", JN.basisText(["452h", "452c"]), "(Evid. Code, § 452, subds. (c), (h).)");
check("two sections", JN.basisText(["453", "452d"]), "(Evid. Code, §§ 452, subd. (d), 453.)");
check("none ticked", JN.basisText([]), "");
check("a certified copy", JN.noticeLabel("A certified copy of the Abstract of Judgment, recorded May 5, 2021 (Exhibit D)"), "Ex. D, Abstract of Judgment");
check("a long run of words is no name", JN.noticeLabel("The legislative history of the statute as it stood when the parties signed the agreement at issue here in this case"), "");

console.log("4. the rulings kept, and the list");
const NAME = "Defendants Request for Judicial Notice.txt";
let store = JN.parseStore("");
store = JN.withRuling(store, NAME, "1", JN.rulingPatch(n[0], {}, "granted"));
check("one basis stated is taken with Granted", JN.rulingOf(store, NAME, "1"), { ruling: "granted", bases: ["452d"] });
store = JN.withRuling(store, NAME, "2", JN.rulingPatch(n[1], {}, "granted"));
check("two stated: neither is ticked", JN.rulingOf(store, NAME, "2"), { ruling: "granted" });
store = JN.withRuling(store, NAME, "2", { bases: ["452c"] });
store = JN.withRuling(store, NAME, "3", { ...JN.rulingPatch(n[2], {}, "denied"), reason: "irrelevant" });
check("a granted line", JN.houseLine(n[0], JN.rulingOf(store, NAME, "1")), "Request 1 (Ex. A, Complaint). Granted. (Evid. Code, § 452, subd. (d).)");
check("a denied line says why, and cites nothing", JN.houseLine(n[2], JN.rulingOf(store, NAME, "3")), "Request 3. Denied. Not relevant to the disposition of the motion.");
check("not ruled on: no line", JN.houseLine(n[3], JN.rulingOf(store, NAME, "4")), "");
check("Granted again drops a denial's reason", JN.withRuling(store, NAME, "3", JN.rulingPatch(n[2], JN.rulingOf(store, NAME, "3"), "granted")).docs[NAME].rulings["3"], { ruling: "granted" });
check("typed words stand in the cite's place, closed", JN.houseLine(n[3], { ruling: "part", text: "Granted as to the order's existence; denied as to the findings it recites" }), "Request 4 (Ex. C, Minute Order). Granted in part and denied in part. Granted as to the order's existence; denied as to the findings it recites.");
check("a label cleared stays cleared", JN.houseLine(n[0], { ruling: "granted", label: "" }), "Request 1. Granted.");
check("by exhibit", JN.houseLine(x[0], { ruling: "granted", bases: ["452d"] }), "Exhibit 1 (Notice of Ruling). Granted. (Evid. Code, § 452, subd. (d).)");
check("by letter", JN.houseLine(l[1], { ruling: "granted", bases: ["452b"] }), "Request B (Los Angeles Municipal Code section 12.21). Granted. (Evid. Code, § 452, subd. (b).)");
check("the request that lists nothing", JN.houseLine(w[0], { ruling: "granted", bases: ["452d"] }), "The request (Ex. A, First Amended Complaint). Granted. (Evid. Code, § 452, subd. (d).)");
check("the list skips what is not ruled on", JN.houseLines(n, store, NAME), [
  "Request 1 (Ex. A, Complaint). Granted. (Evid. Code, § 452, subd. (d).)",
  "Request 2 (Ex. B, Grant Deed). Granted. (Evid. Code, § 452, subd. (c).)",
  "Request 3. Denied. Not relevant to the disposition of the motion.",
]);
check("the count", JN.ruledCount(store, NAME, n), 3);
check("the store reads back as written", JN.parseStore(JN.storeText(store)), store);
check("a ruling taken back leaves nothing kept", JN.withRuling(JN.withRuling(JN.parseStore(""), NAME, "2", { ruling: "denied" }), NAME, "2", { ruling: null }).docs, {});
const docs = [{ name: NAME, title: "Defendants Request for Judicial Notice", items: n }, { name: "P.txt", title: "Plaintiffs Request", items: x }];
check("one request ruled on: the label and its lines", JN.houseList(docs, store).split("\n").slice(0, 3), [JN.SECTION_LABEL, "", "Request 1 (Ex. A, Complaint). Granted. (Evid. Code, § 452, subd. (d).)"]);
let both = store;
for (const o of x) both = JN.withRuling(both, "P.txt", o.id, JN.rulingPatch(o, {}, "granted"));
both = JN.withOption(JN.withOption(JN.withTitle(both, "P.txt", "Plaintiff's Request for Judicial Notice"), "group", true), "limit", true);
check("two requests: each under its title, runs grouped, the limit said once", JN.houseList(docs, both), [
  "REQUEST FOR JUDICIAL NOTICE",
  "",
  "Defendants Request for Judicial Notice:",
  "",
  "Request 1 (Ex. A, Complaint). Granted. (Evid. Code, § 452, subd. (d).)",
  "Request 2 (Ex. B, Grant Deed). Granted. (Evid. Code, § 452, subd. (c).)",
  "Request 3. Denied. Not relevant to the disposition of the motion.",
  "",
  "Plaintiff's Request for Judicial Notice:",
  "",
  "Exhibits 1 and 2. Granted. (Evid. Code, § 452, subd. (d).)",
  "",
  JN.LIMIT_SENTENCE,
  "",
].join("\n"));
check("nothing granted: the limit is not said", JN.houseList(docs, JN.withOption(JN.withRuling(JN.parseStore(""), NAME, "1", { ruling: "denied" }), "limit", true)).includes(JN.LIMIT_SENTENCE), false);
check("nothing ruled on: nothing to copy", JN.houseList(docs, JN.parseStore("")), "");
check("no line opens on a bare numeral", JN.houseList(docs, both).split("\n").some((s) => /^\d/.test(s)), false);
check("a document's name", ["Defendants Request for Judicial Notice.txt", "RJN ISO Demurrer.txt", "Opposition.txt"].map(JN.nameSaysNotice), [true, true, false]);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
