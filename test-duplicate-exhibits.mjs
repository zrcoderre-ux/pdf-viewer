// Tests for the duplicate exhibit finder (viewer/duplicate-exhibits.js;
// text-reader.js "DUPLICATE EXHIBITS"). The owner (2026-12-13): "Flag when
// the same document is attached to several declarations, so you read it
// once."
//
//   1. which lines are an exhibit's label alone (`coverIdent`);
//   2. an export cut into its exhibits (`exhibitsOf`);
//   3. the same paper under two declarations is one group, whatever its
//      label, its gutter numbers or a few misread words;
//   4. an excerpt is part of the longer copy, not the same document;
//   5. different papers, and an exhibit with no text, are in no row;
//   6. the list as copied (`listText`).
//
// Run: node test-duplicate-exhibits.mjs   (from the repo root). Every word is invented.

import * as DE from "./viewer/duplicate-exhibits.js";
import { parseExport } from "./viewer/textdoc.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

console.log("1. an exhibit's label alone on its line");
check("EXHIBIT A", DE.coverIdent("EXHIBIT A"), "A");
check("quoted, indented", DE.coverIdent('                 EXHIBIT "12"'), "12");
check("curly quotes", DE.coverIdent("Exhibit “B”"), "B");
check("behind a gutter number", DE.coverIdent("14                    EXHIBIT C"), "C");
check("with a description", DE.coverIdent("EXHIBIT 4 - Lease Agreement"), "4");
check("abbreviated", DE.coverIdent("Exh. AA"), "AA");
check("a sentence is not one", DE.coverIdent("Exhibit 3 hereto is a true and correct copy of the lease."), null);
check("a letter then words is not one", DE.coverIdent("Exhibit A to the Declaration of Dana Whitaker"), null);
check("a cite in a line is not one", DE.coverIdent("as shown in Exhibit A"), null);
check("an empty line", DE.coverIdent(""), null);

// Invented papers, long enough to compare.
const words = (seed, n) => {
  const pool = ["lease", "tenant", "premises", "notice", "rent", "month", "landlord", "deposit", "repair", "term", "clause", "party", "written", "days", "shall", "upon", "agree", "unit", "meter", "garage", "signed", "parcel", "ledger", "invoice", "balance", "paid", "owed", "april", "june", "amount"];
  let x = seed;
  const out = [];
  for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; out.push(pool[x % pool.length] + (x % 7 === 0 ? String(x % 90) : "")); }
  return out;
};
const asLines = (ws, per = 9, gutter = false) => {
  const lines = [];
  for (let i = 0; i < ws.length; i += per) lines.push((gutter ? String((lines.length % 28) + 1).padStart(2) + "  " : "") + ws.slice(i, i + per).join(" "));
  return lines;
};
const page = (n, lines) => [`====== Page ${n} ======`, ...lines].join("\n");
const LEASE = words(7, 520), LEDGER = words(99, 400), LETTER = words(31, 300);

const DECL_ONE = [
  page(1, asLines(words(1, 200), 9, true)),
  page(2, ["", "", "                    EXHIBIT A", ""]),
  page(3, asLines(LEASE.slice(0, 260))),
  page(4, asLines(LEASE.slice(260))),
  page(5, ["14                  EXHIBIT B"]),
  page(6, asLines(LEDGER)),
].join("\n") + "\n";
// The same lease as Exhibit 3, set on numbered lines and a few words misread;
// pages 2-3 of it only as Exhibit 5; a letter nothing repeats; a photograph.
const misread = LEASE.map((w, i) => (i % 60 === 17 ? w + "x" : w));
const DECL_TWO = [
  page(1, asLines(words(2, 180), 9, true)),
  page(2, ['EXHIBIT "3"']),
  page(3, asLines(misread.slice(0, 250), 8, true)),
  page(4, asLines(misread.slice(250), 8, true)),
  page(5, ["Exhibit 4: Letter"]),
  page(6, asLines(LETTER)),
  page(7, ["EXHIBIT 5"]),
  page(8, asLines(LEDGER.slice(150, 330))),
  page(9, ["EXHIBIT 6"]),
  page(10, ["[DID NOT OCR]"]),
].join("\n") + "\n";

console.log("2. an export cut into its exhibits");
const one = DE.exhibitsOf(parseExport(DECL_ONE).pages), two = DE.exhibitsOf(parseExport(DECL_TWO).pages);
check("the first declaration's", one.map((e) => [e.ident, e.at, e.count]), [["A", 1, 3], ["B", 4, 2]]);
check("the second's", two.map((e) => [e.ident, e.at, e.count]), [["3", 1, 3], ["4", 4, 2], ["5", 6, 2], ["6", 8, 2]]);
check("the label is not the exhibit's text", one[0].lines.some((l) => /EXHIBIT/.test(l)), false);
const banner = DE.exhibitsOf(parseExport([page(1, ["EXHIBIT A", "first page words"]), page(2, ["EXHIBIT A", "second page words"]), page(3, ["EXHIBIT B", "other"])].join("\n")).pages);
check("a banner on every page is one exhibit", banner.map((e) => [e.ident, e.count, e.lines.length]), [["A", 2, 2], ["B", 1, 1]]);
check("no label, no exhibit", DE.exhibitsOf(parseExport(page(1, asLines(LEASE))).pages), []);

console.log("3-5. what repeats");
const items = [];
for (const [name, list] of [["Declaration One", one], ["Declaration Two", two]]) for (const e of list) items.push({ doc: name, ident: e.ident, from: e.at + 1, to: e.at + e.count, runs: DE.runsOf(e.lines) });
const res = DE.compare(items);
const tag = (i) => `${items[i].doc} ${items[i].ident}`;
check("the lease is one group", res.groups.map((g) => g.members.map(tag)), [["Declaration One A", "Declaration Two 3"]]);
check("…mostly the same, not identical", res.groups[0].share > 0.6 && res.groups[0].share < 0.995, true);
check("the ledger's excerpt is part of the ledger", res.parts.map((p) => [tag(p.part), tag(p.whole)]), [["Declaration Two 5", "Declaration One B"]]);
check("…nearly all of it there", res.parts[0].share > 0.95, true);
check("the photograph was not compared", res.blank, 1);
const exact = DE.compare([{ runs: DE.runsOf(asLines(LEASE)) }, { runs: DE.runsOf(asLines(LETTER)) }, { runs: DE.runsOf(asLines(LEASE, 5, true)) }, { runs: DE.runsOf(asLines(LEASE, 12)) }]);
check("three copies, however the lines break", exact.groups, [{ members: [0, 2, 3], share: 1 }]);
check("different papers share nothing", DE.compare([{ runs: DE.runsOf(asLines(LEASE)) }, { runs: DE.runsOf(asLines(LETTER)) }]), { groups: [], parts: [], blank: 0 });
// Printed words many exhibits share nominate no pair by themselves.
const form = words(5, 60);
const many = [];
for (let k = 0; k < 45; k++) many.push({ runs: DE.runsOf(asLines(form.concat(words(1000 + k, 300)))) });
check("a form's printed words do not make its copies one", DE.compare(many).groups, []);

console.log("5b. two papers alike but for their caption and footer");
// The owner (2026-12-16): two plaintiffs' discovery responses, "substantially
// identical besides the caption and the footer", were listed as one document.
const BODY = words(77, 900);
const responses = (who, set, footer, slip = false) => {
  const pages = [];
  const cap = ["PROPOUNDING PARTY:     Defendant ORVILLE FREIGHT LLC", `RESPONDING PARTY:      Plaintiff ${who}`, `SET NO.:               ${set}`, "", "Responding Party objects to each request as overbroad."];
  for (let k = 0; k < 6; k++) {
    const body = asLines(BODY.slice(k * 150, (k + 1) * 150), 9, true);
    const foot = slip && k === 2 ? footer.replace("RESPONSES", "RESP0NSES").replace("INTERROGATORIES", "INTERROGATORIFS") : footer;
    pages.push(page(k + 2, (k === 0 ? cap : []).concat(body, ["", `- ${k + 1} -`, foot])));
  }
  return pages;
};
const footerFor = (who, set) => `PLAINTIFF ${who}'S RESPONSES TO SPECIAL INTERROGATORIES, SET ${set}`;
const declA = [page(1, ["EXHIBIT A"]), ...responses("MARGO TELLER", "ONE", footerFor("MARGO TELLER", "ONE")),
  page(8, ["EXHIBIT B"]), ...responses("RUFUS TELLER", "ONE", footerFor("RUFUS TELLER", "ONE"))].join("\n") + "\n";
const declB = [page(1, ["EXHIBIT 1"]), ...responses("MARGO TELLER", "1", footerFor("MARGO TELLER", "ONE"), true),
  page(8, ["EXHIBIT 2"]), ...responses("MARGO TELLER", "TWO", footerFor("MARGO TELLER", "TWO"))].join("\n") + "\n";
const disc = [];
for (const [name, text] of [["Decl A", declA], ["Decl B", declB]]) for (const e of DE.exhibitsOf(parseExport(text).pages)) disc.push({ doc: name, ident: e.ident, runs: DE.runsOf(e.lines), idn: DE.identityOf(e) });
const dtag = (i) => `${disc[i].doc} ${disc[i].ident}`;
check("the caption's fields are read", disc[0].idn.fields, { propounding: "defendant orville freight llc", responding: "plaintiff margo teller", set: "1" });
check("the footer is read, not the page number", disc[0].idn.titles, ["plaintiff margo teller s responses to special interrogatories set one"]);
check("without the names the words alone would pair them all", DE.compare(disc.map((d) => ({ runs: d.runs }))).groups.map((g) => g.members.length), [4]);
const dres = DE.compare(disc);
check("only the same plaintiff's same set is one document (a misread footer and SET NO. 1 for ONE too)", dres.groups.map((g) => g.members.map(dtag)), [["Decl A A", "Decl B 1"]]);
check("…and no other pair is part of another", dres.parts, []);
check("a sentence is no caption field", DE.identityOf({ lines: ["Responding Party objects to this request."], pages: [] }).fields, {});
check("one edit in a long word is a misreading", [DE.sameWords("responses set one", "resp0nses set one"), DE.sameWords("set one", "set two")], [true, false]);

console.log("6. the list as copied");
check("share as words", [DE.shareText(1), DE.shareText(0.874)], ["identical text", "about 87% the same"]);
check("pages as words", [DE.pagesText(3, 3), DE.pagesText(3, 9), DE.pagesText(null)], ["PDF p. 3", "PDF pp. 3–9", ""]);
check("the list", DE.listText(items, { groups: [{ members: [0, 2], share: 1 }], parts: [{ part: 4, whole: 1, share: 0.97 }] }, (it) => it.doc),
  "Ex. A to Declaration One (PDF pp. 2–4)\n  same as: Ex. 3 to Declaration Two (PDF pp. 2–4)\n  identical text\n\nEx. 5 to Declaration Two (PDF pp. 7–8)\n  is part of: Ex. B to Declaration One (PDF pp. 5–6) (97% of it is there)\n");
check("nothing found, nothing copied", DE.listText(items, { groups: [], parts: [] }, (it) => it.doc), "");

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
