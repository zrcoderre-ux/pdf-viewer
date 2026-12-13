// Node-runnable: the party roster (viewer/roster.js). Every caption here is
// invented: no party, firm or case number is from a processed document.
//   node test-roster.mjs
import * as R from "./viewer/roster.js";
import * as S from "./viewer/snippets.js";

let failed = 0;
function check(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) console.log("  ok  " + name);
  else { failed++; console.log("  FAIL " + name + "\n     got  " + g + "\n     want " + w); }
}
const names = (r, role) => (r ? r.parties.filter((p) => p.role === role).map((p) => p.name) : null);

console.log("a caption boxed with ) on pleading paper");
const PAREN = [
  " 1  DANA WHITAKER (SBN 123456)",
  " 2  Attorneys for Plaintiff",
  " 3                SUPERIOR COURT OF THE STATE OF CALIFORNIA",
  " 4                      COUNTY OF LOS ANGELES",
  " 5  TOBIAS WRENFIELD, an individual,       )  Case No. 23STCV01234",
  " 6                                         )",
  " 7                Plaintiff,               )  PLAINTIFF'S NOTICE OF MOTION",
  " 8        vs.                               )  (Hon. Dana Whitaker)",
  " 9  QUARROW MOTORS, INC., a California     )  Date:  January 5, 2027",
  "10  corporation; and DOES 1 to 50,         )  Dept.: 15",
  "11  inclusive,                             )",
  "12                Defendants.              )",
  "13  _______________________________________)",
  "14  TO ALL PARTIES AND THEIR ATTORNEYS OF RECORD: Defendant will move.",
];
let r = R.rosterOfPage(PAREN);
check("the case number", r && r.caseNumber, "23STCV01234");
check("the plaintiff, as a ruling writes it", names(r, "Plaintiff"), ["Tobias Wrenfield"]);
check("the defendant, its description and the Does left out", names(r, "Defendant"), ["Quarrow Motors, Inc."]);
check("nothing under the caption is read", r.parties.length, 2);

console.log("several parties a side, half lines, no comma after Plaintiff");
const pad = (s, n) => s + " ".repeat(Math.max(1, n - s.length));
const L = (num, left, right = "") => (num ? String(num).padStart(2) + "  " : "    ") + pad(left, 44) + ")" + (right ? "  " + right : "");
const MANY = [
  " 8                SUPERIOR COURT OF THE STATE OF CALIFORNIA",
  " 9         FOR THE COUNTY OF LOS ANGELES, CENTRAL DISTRICT",
  "10",
  L(11, "COBALT CAL ORION, a", "CASE NO: 24STCV04321"),
  L(null, "California corporation,", "COMPLAINT FOR:"),
  L(12, ""),
  L(null, "                    Plaintiff", "1. BREACH OF WRITTEN"),
  L(13, ""),
  L(null, "          vs.", "    CONTRACT;"),
  L(14, ""),
  L(null, "ROCKHAVEN ENTERPRISES, INC., a California", "3. FORECLOSURE OF"),
  L(15, "corporation; EASTMARK YARROWVALE, LLC, a", "    MECHANIC'S LIEN"),
  L(null, "California limited liability company; EVERLINE"),
  L(16, "FALCON, LLC, a California limited"),
  L(null, "liability company; and DOES 1 to 50,"),
  L(17, "inclusive,"),
  L(null, "                    Defendants."),
];
r = R.rosterOfPage(MANY);
check("the case number", r && r.caseNumber, "24STCV04321");
check("the plaintiff", names(r, "Plaintiff"), ["Cobalt Cal Orion"]);
check("three defendants", names(r, "Defendant"), ["Rockhaven Enterprises, Inc.", "Eastmark Yarrowvale, LLC", "Everline Falcon, LLC"]);

console.log("no ) and no box: the case number's column is a gap away");
const GAP = [
  "SUPERIOR COURT OF THE STATE OF CALIFORNIA",
  "COUNTY OF LOS ANGELES",
  "",
  "MARLOW KESTREL and JUNE KESTREL,          Case No.: 25STCV00077",
  "",
  "          Plaintiffs,                     DEMURRER TO COMPLAINT",
  "",
  "     v.                                   Hearing Date: March 3, 2027",
  "                                          Dept.: 15",
  "HALVERSEN AND PIKE, LLP; ORSON TELLWRIGHT,",
  "M.D., an individual, et al.,",
  "",
  "          Defendants.",
  "",
  "Defendant Orson Tellwright demurs.",
];
r = R.rosterOfPage(GAP);
check("two plaintiffs parted at a lower-case and", names(r, "Plaintiff"), ["Marlow Kestrel", "June Kestrel"]);
check("a firm's AND kept, a doctor's M.D. kept, et al. dropped", names(r, "Defendant"), ["Halversen and Pike, LLP", "Orson Tellwright, M.D."]);
check("the case number off the right-hand column", r.caseNumber, "25STCV00077");

console.log("a box drawn with bars, mixed case, a petition");
const BOX = [
  "SUPERIOR COURT OF CALIFORNIA, COUNTY OF LOS ANGELES",
  "│ Wren Hollow Homeowners Association,      │ Case No. 24STCP00912          │",
  "│                Petitioner,               │                               │",
  "│      vs.                                 │ PETITION FOR WRIT OF MANDATE  │",
  "│ City of Larkmoor, a municipal            │                               │",
  "│ corporation; Larkmoor Planning           │                               │",
  "│ Commission,                              │                               │",
  "│                Respondents.              │                               │",
];
r = R.rosterOfPage(BOX);
check("the petitioner, left as written", names(r, "Petitioner"), ["Wren Hollow Homeowners Association"]);
check("two respondents", names(r, "Respondent"), ["City of Larkmoor", "Larkmoor Planning Commission"]);

console.log("what is not a caption");
check("a page with no court's line", R.rosterOfPage(["Plaintiff, vs. Defendant.", "TOBIAS WRENFIELD, Plaintiff."]), null);
check("one side only", R.rosterOfPage(["SUPERIOR COURT OF CALIFORNIA", "In re the Estate of ODELL MARCHBANK,", "Decedent."]), null);
check("a title's Defendant is no label", R.partiesOf("DEFENDANT QUARROW MOTORS' NOTICE OF MOTION"), []);

console.log("names");
check("capitals to a ruling's case", R.nameCase("BANK OF THE WESTMARCH, N.A."), "Bank of the Westmarch, N.A.");
check("Mc, O', a hyphen, dba", R.nameCase("SEAN MCALLISTER-O'BRIEN DBA TIDEWATER AUTO"), "Sean McAllister-O'Brien dba Tidewater Auto");
check("an abbreviation with no vowel kept", R.nameCase("HXW HOLDINGS LLC"), "HXW Holdings LLC");
check("mixed case left alone", R.nameCase("eVantage Systems, Inc."), "eVantage Systems, Inc.");
check("a list by commas", R.namesIn("ADA FENWICK, BRAM FENWICK, and CORVIN LOWE, JR."), ["ADA FENWICK", "BRAM FENWICK", "CORVIN LOWE, JR."]);
check("individually and as trustee", R.namesIn("ADA FENWICK, individually and as trustee of the Fenwick Trust; BRAM FENWICK"), ["ADA FENWICK", "BRAM FENWICK"]);
check("two roles on a side: the first", R.partiesOf("ADA FENWICK, Plaintiff and Cross-Defendant, vs. CORVIN LOWE, Defendant and Cross-Complainant.").map((p) => p.role), ["Plaintiff", "Defendant"]);

console.log("what is kept");
let store = R.keepRoster("", { caseNumber: "23stcv01234", parties: [{ name: "A", role: "Plaintiff" }, { name: "B", role: "Defendant" }, { name: "C", role: "Defendant" }] }, 1000);
check("kept by its case number", R.rosterFor(store, "23STCV01234").length, 3);
store = R.keepRoster(store, { caseNumber: "23STCV01234", parties: [{ name: "A", role: "Plaintiff" }, { name: "B", role: "Defendant" }] }, 2000);
check("a later caption naming fewer (et al.) does not replace it", R.rosterFor(store, "23 STCV 01234").length, 3);
check("no case number: nothing kept", Object.keys(R.keepRoster("", { caseNumber: "", parties: [{ name: "A", role: "Plaintiff" }] })).length, 0);
check("another case's is not this one's", R.rosterFor(store, "25STCV00077"), []);

console.log("what the picker fills");
const parties = R.rosterFor(store, "23STCV01234");
const vals = R.rosterValues(parties);
check("Plaintiff", vals.plaintiff, "A");
check("Defendants, joined", vals.defendants, "B and C");
check("three joined", R.joinNames(["A", "B", "C"]), "A, B, and C");
check("the choices: each party, then a side of two as one", R.rosterChoices(parties).map((c) => c.value), ["A", "B", "C", "B and C"]);
check("the line", R.rosterLine(parties), "Plaintiff: A · Defendants: B and C");
const f = S.startValues("{{Plaintiff}} sues {{Defendants}}. {{Moving party}} moves. {{Case number}}", { hearing: { caseNumber: "23STCV01234" }, typed: { defendants: "B only" }, given: vals });
check("a role's blank from the caption", [f[0].value, f[0].from], ["A", "caption"]);
check("what was typed wins", [f[1].value, f[1].from], ["B only", "typed"]);
check("who is moving is not the caption's to say", [f[2].value, f[2].from], ["", ""]);
check("the sheet's blank is the sheet's", f[3].from, "hearing");
const kept = S.rememberValues({}, "k", f, 5);
check("a caption's value is not kept as typed", kept.k.values, { defendants: "B only" });

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
