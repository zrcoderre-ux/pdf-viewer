// Node-runnable tests: the list of a brief's authorities for a Lexis check.
// Run: node test-cite-list.mjs
//
// The citation linker finds the authorities; viewer/cite-list.js says how each
// is WRITTEN: in California Style Manual form, each once, a case with the
// pages the brief cites it to. The Table of Authorities panel shows that form
// and copies or saves the list. Every brief here is invented.

import { findAllCitations } from "./viewer/citation-linker.js";
import {
  csmStatute, csmCase, csmCourt, csmForm, pinsOf, enrich, listText, listLine, labelOf, listOrder,
} from "./viewer/cite-list.js";

let fails = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
    fails++;
  }
}

// A table of authorities off a text, as the viewer and the reader build one.
function tableOf(text) {
  const cites = findAllCitations(text);
  const seen = new Map();
  for (const c of cites) if (!seen.has(c.key)) seen.set(c.key, { key: c.key, kind: c.kind, url: "u:" + c.key });
  return enrich([...seen.values()], cites, text);
}
const labels = (t, kind) => tableOf(t).filter((a) => a.kind === kind).sort(listOrder(kind)).map(labelOf);

console.log("--- a code section in Style Manual form ---");
check("the code's abbreviation and a comma", csmStatute("CCP § 430.10"), "Code Civ. Proc., § 430.10");
check("a subdivision is spelled subd.", csmStatute("CCP § 430.41(a)"), "Code Civ. Proc., § 430.41, subd. (a)");
check("two levels stay together", csmStatute("CCP § 437c(p)(2)"), "Code Civ. Proc., § 437c, subd. (p)(2)");
check("Government Code", csmStatute("GOV § 12940(a)"), "Gov. Code, § 12940, subd. (a)");
check("Business and Professions", csmStatute("BPC § 17200"), "Bus. & Prof. Code, § 17200");
check("Health and Safety", csmStatute("HSC § 1278.5"), "Health & Saf. Code, § 1278.5");
check("Welfare and Institutions", csmStatute("WIC § 300(b)(1)"), "Welf. & Inst. Code, § 300, subd. (b)(1)");
check("Labor", csmStatute("LAB § 1102.5(b)"), "Lab. Code, § 1102.5, subd. (b)");
check("the Commercial Code", csmStatute("COM § 2314"), "Cal. U. Com. Code, § 2314");
check("a federal title is not a California code", csmStatute("42 U.S.C. § 1983"), null);
check("…and is listed as written", csmForm("statute", "42 U.S.C. § 1983"), "42 U.S.C. § 1983");
check("a rule of court is already in form", csmForm("rule", "Cal. Rules of Court, rule 3.1320"), "Cal. Rules of Court, rule 3.1320");

console.log("--- a case in Style Manual form ---");
check("a California case is its key",
  csmCase("Blank v. Kirwan (1985) 39 Cal.3d 311", "Blank v. Kirwan (1985) 39 Cal.3d 311, 318"),
  "Blank v. Kirwan (1985) 39 Cal.3d 311");
check("a circuit court goes in with the year",
  csmCase("Smith v. Jones (2015) 800 F.3d 100", "Smith v. Jones (9th Cir. 2015) 800 F.3d 100, 105"),
  "Smith v. Jones (9th Cir. 2015) 800 F.3d 100");
check("a district court is closed up",
  csmCase("Doe v. Roe (2019) 400 F.Supp.3d 100", "Doe v. Roe (C.D. Cal. 2019) 400 F.Supp.3d 100"),
  "Doe v. Roe (C.D.Cal. 2019) 400 F.Supp.3d 100");
check("the Supreme Court's reporter names its court",
  csmCase("Bell Atlantic Corp. v. Twombly (2007) 550 U.S. 544", "Bell Atlantic Corp. v. Twombly, 550 U.S. 544, 555 (2007)"),
  "Bell Atlantic Corp. v. Twombly (2007) 550 U.S. 544");
check("a California reporter never takes a court",
  csmCase("Garcia v. Lopez (2019) 40 Cal.App.5th 200", "Garcia v. Lopez (Cal. Ct. App. 2019) 40 Cal. App. 5th 200"),
  "Garcia v. Lopez (2019) 40 Cal.App.5th 200");
check("no court on the page, none invented",
  csmCase("Smith v. Jones (2015) 800 F.3d 100", "Smith v. Jones, supra"), "Smith v. Jones (2015) 800 F.3d 100");
check("S.D.N.Y.", csmCourt("S.D. N.Y."), "S.D.N.Y.");
check("a state court is left as written", csmCourt("Tex. Ct. App."), "Tex. Ct. App.");

console.log("--- the pages a case is cited to ---");
{
  const t = "A demurrer tests the pleading. (Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 320-321.) " +
    "Leave is liberally given. (Blank, supra, 39 Cal.3d at p. 319.) The Court of Appeal agreed in " +
    "Aubry v. Tri-City Hospital Dist., 2 Cal. 4th 962, 966-967 (1992). " +
    "(See Doe v. Roe Corp. (2020) 55 Cal.App.5th 100, 110 [270 Cal.Rptr.3d 1]; Aubry, supra, 2 Cal.4th at pp. 970, 972.)";
  const tab = tableOf(t);
  const of = (name) => tab.find((a) => a.key.startsWith(name));
  check("a full cite's pins and a short form's, in page order", of("Blank").pins, ["318", "319", "320-321"]);
  check("a cite written the Bluebook way", of("Aubry").pins, ["966-967", "970", "972"]);
  check("…and listed the Style Manual way", of("Aubry").label, "Aubry v. Tri-City Hospital Dist. (1992) 2 Cal.4th 962");
  check("a parallel cite is not a page", of("Doe").pins, ["110"]);
  check("the line carries the pins", listLine(of("Blank")), "Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 319, 320-321");
}
{
  const t = "(Roe v. Poe (2021) 60 Cal.App.5th 1.) Next sentence, 14 days later.";
  const c = findAllCitations(t)[0];
  check("a cite with no pin has none", pinsOf(c, t), []);
}
{
  const t = "(Roe v. Poe (2021) 60 Cal.App.5th 1, 5; Moe v. Loe (2020) 50 Cal.App.5th 9, 12, 44 Cal.Rptr.3d 7.)";
  const tab = tableOf(t);
  check("a reporter's volume after a comma is not a page", tab.map((a) => a.pins), [["5"], ["12"]]);
}

console.log("--- the list ---");
{
  const brief =
    "Defendant demurs under Code of Civil Procedure section 430.10, subdivision (e). (See also CCP § 430.41(a); " +
    "Code Civ. Proc., §§ 435, 436; Civ. Code § 1717.) A demurrer tests the complaint. " +
    "(Blank v. Kirwan (1985) 39 Cal.3d 311, 318.) Plaintiff cites Smith v. Jones (9th Cir. 2015) 800 F.3d 100, 105 " +
    "and In re Marriage of Brown (1976) 15 Cal.3d 838, 845. (Blank, supra, 39 Cal.3d at p. 320.) " +
    "The claim arises under Government Code section 12965 and 42 U.S.C. § 1983. " +
    "(Cal. Rules of Court, rule 3.1320(g).) Evidence Code sections 452 and 453 allow notice.";
  const tab = tableOf(brief);
  check("the cases, by name", labels(brief, "case"), [
    "Blank v. Kirwan (1985) 39 Cal.3d 311",
    "In re Marriage of Brown (1976) 15 Cal.3d 838",
    "Smith v. Jones (9th Cir. 2015) 800 F.3d 100",
  ]);
  check("the statutes, California codes first, sections as numbers", labels(brief, "statute"), [
    "Civ. Code, § 1717",
    "Code Civ. Proc., § 430.10",
    "Code Civ. Proc., § 430.41, subd. (a)",
    "Code Civ. Proc., § 435",
    "Code Civ. Proc., § 436",
    "Evid. Code, § 452",
    "Evid. Code, § 453",
    "Gov. Code, § 12965",
    "42 U.S.C. § 1983",
  ]);
  check("as text", listText(tab, { title: "Demurrer" }), [
    "Authorities to check: Demurrer",
    "",
    "Cases (3)",
    "Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 320",
    "In re Marriage of Brown (1976) 15 Cal.3d 838, 845",
    "Smith v. Jones (9th Cir. 2015) 800 F.3d 100, 105",
    "",
    "Statutes (9)",
    "Civ. Code, § 1717",
    "Code Civ. Proc., § 430.10",
    "Code Civ. Proc., § 430.41, subd. (a)",
    "Code Civ. Proc., § 435",
    "Code Civ. Proc., § 436",
    "Evid. Code, § 452",
    "Evid. Code, § 453",
    "Gov. Code, § 12965",
    "42 U.S.C. § 1983",
    "",
    "Rules (1)",
    "Cal. Rules of Court, rule 3.1320",
    "",
  ].join("\n"));
  check("saved with a box a line", listText(tab, { boxes: true }).split("\n")[3], "[ ] Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 320");
  check("each authority once", tab.length, new Set(tab.map((a) => a.key)).size);
}

console.log("--- a name the file holds as a pseudonym never leaves in the list ---");
{
  const t = "(Rasho v. Quillmark Holdings (2019) 40 Cal.App.5th 200, 210.) (Blank v. Kirwan (1985) 39 Cal.3d 311.)";
  const tab = tableOf(t);
  tab.find((a) => a.key.startsWith("Rasho")).veiled = true;
  const text = listText(tab);
  check("listed by its reporter cite", text.includes("\n(2019) 40 Cal.App.5th 200, 210\n"), true);
  check("the names are not in the text", /Rasho|Quillmark/.test(text), false);
  check("…and the list says so", text.includes("1 citation is listed without the parties' names"), true);
  check("the other case is untouched", text.includes("Blank v. Kirwan (1985) 39 Cal.3d 311"), true);
}

console.log("\n" + "=".repeat(60));
console.log(`FAILURES: ${fails}`);
process.exit(fails ? 1 : 0);
