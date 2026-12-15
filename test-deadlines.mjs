// Tests for the briefing deadlines Home works out itself (viewer/deadlines.js)
// for a hearing E-Court Suite has not reported: the court-day calendar, the
// schedules, which rows of the sheet are briefed motions, the entries the
// row's chips are drawn from, and how late a late paper is.
//
// Run: node test-deadlines.mjs   (from the repo root). Every name is invented.
//
// The dates in part 2 are what E-Court Suite's own engine
// (lacourt-ecourt-suite/lib/deadlines.js) gave on 2026-12-15, with the two
// court days for electronic service ending for service from January 1, 2027
// (Assem. Bill No. 540, Stats. 2026, ch. 263): this module is a port of it and
// must keep saying what it says. Where that repo is checked
// out beside this one, part 6 compares the two over four years of court days.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isCourtDay, addCD, classifyMotion, isBriefedMotion, scheduleFor, computedBriefings, courtDaysLate } from "./viewer/deadlines.js";
import { briefingChips, computedBriefingsFor, hasLatePaper } from "./viewer/hearing-sheet.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const day = (y, m, d) => new Date(y, m - 1, d).getTime();
const iso = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ofIso = (s) => { const [y, m, d] = s.split("-").map(Number); return day(y, m, d); };

console.log("1. court days");
check("a weekend is not one", [isCourtDay(new Date(2026, 11, 12)), isCourtDay(new Date(2026, 11, 13)), isCourtDay(new Date(2026, 11, 14))], [false, false, true]);
check("judicial holidays: Christmas, New Year's, Lincoln's Birthday, Cesar Chavez Day, Juneteenth, Native American Day, the day after Thanksgiving",
  [[2026, 12, 25], [2027, 1, 1], [2027, 2, 12], [2027, 3, 31], [2027, 6, 18], [2027, 9, 24], [2027, 11, 26]].map(([y, m, d]) => isCourtDay(new Date(y, m - 1, d))), [false, false, false, false, false, false, false]);
check("Columbus Day is a court day", isCourtDay(new Date(2027, 9, 11)), true);
check("court days counted back over a holiday weekend", iso(addCD(new Date(2027, 0, 4), -2).getTime()), "2026-12-30");

console.log("2. the schedules, as E-Court Suite's engine gives them");
// [hearing, motion (electronic), opposition, reply] under § 1005(b); then § 437c; then § 1170.7 / rule 3.1351.
const PINNED = [
  ["2026-12-21", "2026-11-23", "2026-12-08", "2026-12-14", "2026-09-29", "2026-12-01", "2026-12-10", "2026-12-14", "2026-12-18", "2026-12-21"],
  ["2027-01-08", "2026-12-11", "2026-12-24", "2026-12-31", "2026-10-15", "2026-12-18", "2026-12-28", "2026-12-30", "2027-01-07", "2027-01-08"],
  ["2027-02-16", "2027-01-21", "2027-02-01", "2027-02-05", "2026-11-24", "2027-01-27", "2027-02-05", "2027-02-11", "2027-02-11", "2027-02-16"],
  ["2027-07-06", "2027-06-10", "2027-06-22", "2027-06-28", "2027-04-16", "2027-06-16", "2027-06-25", "2027-07-01", "2027-07-02", "2027-07-06"],
  ["2027-11-29", "2027-11-02", "2027-11-12", "2027-11-18", "2027-09-09", "2027-11-09", "2027-11-18", "2027-11-24", "2027-11-24", "2027-11-29"],
];
for (const row of PINNED) {
  const h = ofIso(row[0]);
  const three = (s) => [iso(s.motionDue), iso(s.oppDue), iso(s.replyDue)];
  check(`a hearing ${row[0]}: an ordinary motion, a summary judgment motion, and one in an unlawful detainer`,
    [three(scheduleFor("Hearing on Motion to Compel Further Responses", h, "25STCV00001")), three(scheduleFor("Hearing on Motion for Summary Judgment", h, "25STCV00001")), three(scheduleFor("Hearing on Motion for Summary Judgment", h, "25STUD00001"))],
    [row.slice(1, 4), row.slice(4, 7), row.slice(7, 10)]);
}
check("personal service: two court days later than electronic", iso(scheduleFor("Demurrer", ofIso("2026-12-21"), "").motionDuePersonal), "2026-11-25");
{
  // Electronic service's two court days end with service on January 1, 2027.
  // The test is the last day to serve, never today's date.
  const m = (title, h) => { const s = scheduleFor(title, ofIso(h), "25STCV00001"); return [iso(s.motionDue), iso(s.motionDuePersonal), s.eExt]; };
  check("the last day to serve in 2026 keeps the two court days", m("Demurrer", "2027-01-26"), ["2026-12-29", "2026-12-31", true]);
  check("the next hearing day's falls in 2027: nothing added", m("Demurrer", "2027-01-27"), ["2027-01-04", "2027-01-04", false]);
  check("a summary judgment motion's 81 days cross over later", [m("MSJ", "2027-03-25"), m("MSJ", "2027-03-26")], [["2026-12-30", "2026-12-31", true], ["2027-01-04", "2027-01-04", false]]);
  const words = (h) => computedBriefings({ date: ofIso(h), motion: "Demurrer", caseNumber: "25STCV00001" })[0].rule;
  check("the hover's rule says which it is", [/plus 2 court days for electronic service/.test(words("2027-01-26")), /adds nothing from January 1, 2027/.test(words("2027-01-27")), /plus 2/.test(words("2027-01-27"))], [true, true, false]);
}
check("only a summary judgment motion changes in an unlawful detainer", iso(scheduleFor("Motion to Compel", ofIso("2026-12-21"), "25STUD00001").oppDue), "2026-12-08");

console.log("3. which rows are briefed motions");
check("the rule each runs on", ["Motion to Seal Exhibits to Defendant's Motion for Summary Judgment", "Motion to Compel in Support of Motion for Summary Judgment", "MSJ", "Motion for Attorney Fees", "Motion to Tax Costs", "Motion for Reconsideration", "Motion for New Trial"].map(classifyMotion),
  ["standard", "standard", "msj", "fees", "costs", "recon", "new_trial"]);
check("motions, however the row names them", ["Hearing on Motion to Compel Arbitration", "Demurrer - with Motion to Strike", "MSJ", "MTC further responses", "Hearing on Application for Writ of Attachment", "Motion for Reconsideration", "Hearing on Motion to Continue Trial", "Motion for Determination of Good Faith Settlement", "Hearing on Motion to Com...", "Defendant's Motion to Quash Service of Summons", "Special Motion to Strike", "Joinder to Motion to Compel"].map(isBriefedMotion), Array(12).fill(true));
check("not motions: no dates", ["Case Management Conference", "Order to Show Cause Re: Dismissal", "Order to Show Cause Re: D...", "OSC Re: Default Judgment", "Final Status Conference", "Jury Trial", "Non-Jury Trial", "Trial Setting Conference", "Post-Mediation Status Conference", "Informal Discovery Conference", "", "Something else", "Hearing on ..."].map(isBriefedMotion), Array(13).fill(false));
check("no hearing-keyed schedule: ex parte, in limine, new trial, JNOV, vacating the judgment", ["Hearing on Ex Parte Application to Continue Trial", "Hearing on Motion in Limine No. 3", "Hearing on Motion for New Trial", "Motion for JNOV", "Motion to Vacate Judgment"].map(isBriefedMotion), Array(5).fill(false));
check("a petition may be the case's pleading, which the sheet cannot say: no dates", ["Petition to Confirm Minor's Compromise", "Hearing on Petition to Compel Arbitration", "Hearing on Verified Petition for Writ of Mandate"].map(isBriefedMotion), [false, false, false]);

console.log("4. the entries a row's chips are drawn from");
const hg = { caseNumber: "25STCV12345", date: ofIso("2026-12-21"), motion: "Hearing on Demurrer - with Motion to Strike; Hearing on Motion for Summary Judgment", mark: "" };
const got = computedBriefings(hg);
check("one entry per schedule: the demurrer's, the summary judgment motion's", got.map((e) => [e.motionType, e.kind, e.computed, e.day, iso(e.motion.due), iso(e.opp.due), iso(e.reply.due)]),
  [["Demurrer - with Motion to Strike", "motion", true, "2026-12-21", "2026-11-23", "2026-12-08", "2026-12-14"], ["Motion for Summary Judgment", "motion", true, "2026-12-21", "2026-09-29", "2026-12-01", "2026-12-10"]]);
check("two motions on one schedule share an entry", computedBriefings({ date: ofIso("2026-12-21"), motion: "Hearing on Motion to Compel Deposition; Hearing on Motion to Compel Further Responses" }).map((e) => e.motionType), ["Motion to Compel Deposition; Motion to Compel Further Responses"]);
check("a conference beside a motion: only the motion", computedBriefings({ date: ofIso("2026-12-21"), motion: "Case Management Conference; Hearing on Motion to Quash" }).map((e) => e.motionType), ["Motion to Quash"]);
check("no motion, or no date: none", [computedBriefings({ date: ofIso("2026-12-21"), motion: "Case Management Conference" }), computedBriefings({ motion: "Demurrer" }), computedBriefings(null)], [[], [], []]);
check("off calendar or done: none", [computedBriefingsFor({ ...hg, mark: "off" }), computedBriefingsFor({ ...hg, mark: "done" })], [[], []]);
const chips = briefingChips(got[0]);
check("drawn plain: no ✓ or ✗, since nothing is known of what is on file", chips.map((c) => [c.label, c.state, c.mark, c.due, c.computed]), [["Mot", "pending", "", "Due 11/23", true], ["Opp", "pending", "", "Due 12/8", true], ["Rep", "pending", "", "Due 12/14", true]]);
check("…and the hover says where the date came from", /worked out from the hearing date/.test(chips[1].title) && /not known until E-Court Suite reports/.test(chips[1].title), true);
check("…the rule named for the row's hover", [/§ 1005\(b\)/.test(got[0].rule), /§ 437c/.test(got[1].rule), /§ 1170\.7/.test(computedBriefings({ caseNumber: "25STUD00009", date: ofIso("2026-12-21"), motion: "MSJ" })[0].rule)], [true, true, true]);

console.log("5. a paper filed late");
check("court days late: the next court day is 1, over a weekend still 1, over a holiday too", [courtDaysLate(day(2026, 12, 8), day(2026, 12, 9)), courtDaysLate(day(2026, 12, 11), day(2026, 12, 14)), courtDaysLate(day(2026, 12, 24), day(2026, 12, 28)), courtDaysLate(day(2026, 12, 8), day(2026, 12, 15))], [1, 1, 1, 5]);
check("…on time, early or unknown: 0", [courtDaysLate(day(2026, 12, 8), day(2026, 12, 8)), courtDaysLate(day(2026, 12, 8), day(2026, 12, 1)), courtDaysLate(day(2026, 12, 8), null)], [0, 0, 0]);
const slot = (state, due, filed, note = "") => ({ due, filed, state, note, manual: false });
const lateEntry = { caseNumber: "25STCV12345", day: "2026-12-21", motionType: "Demurrer", kind: "motion", motion: slot("filed", day(2026, 11, 23), day(2026, 11, 20)), opp: slot("late", day(2026, 12, 8), day(2026, 12, 10)), reply: slot("pending", day(2026, 12, 14), null), at: 1 };
const lc = briefingChips(lateEntry);
check("the late chip's hover says how late", [lc[1].state, lc[1].lateBy, /filed 12\/10, 2 court days late/.test(lc[1].title), lc[0].lateBy], ["late", 2, true, 0]);
check("a hearing with a paper filed late", [hasLatePaper([lateEntry]), hasLatePaper([{ ...lateEntry, opp: slot("filed", day(2026, 12, 8), day(2026, 12, 8)) }])], [true, false]);
check("…not one merely unfiled, an OSC, or dates Home worked out", [hasLatePaper([{ ...lateEntry, opp: slot("missing", day(2026, 12, 8), null, "Not Filed") }]), hasLatePaper([{ kind: "osc", osc: { text: "x", state: "warn" } }]), hasLatePaper(got)], [false, false, false]);

console.log("6. against E-Court Suite's engine, where it is checked out beside this repo");
{
  const here = path.dirname(fileURLToPath(import.meta.url));
  const theirs = ["../E-Court", "../e-court"].map((d) => path.join(here, d, "lacourt-ecourt-suite/lib/deadlines.js")).find((p) => fs.existsSync(p));
  if (!theirs) console.log("  SKIP  E-Court Suite is not checked out beside this repo");
  else {
    new Function(fs.readFileSync(theirs, "utf8"))();
    const E = globalThis.LACourtDeadlines;
    const ms = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    let bad = 0, n = 0;
    for (let d = new Date(2026, 0, 1); d < new Date(2030, 0, 1); d.setDate(d.getDate() + 1)) {
      if (E.isCourtDay(d) !== isCourtDay(d)) bad++;
      if (!E.isCourtDay(d)) continue;
      n++;
      const h = new Date(d);
      const pairs = [
        [scheduleFor("Hearing on Motion to Compel", h.getTime(), "25STCV00001"), [E.stdMotion(h, "electronic"), E.stdMotion(h, "personal"), E.stdOpp(h), E.stdReply(h)]],
        [scheduleFor("Hearing on Motion for Summary Judgment", h.getTime(), "25STCV00001"), [E.msjMotion(h, "electronic"), E.msjMotion(h, "personal"), E.msjOpp(h), E.msjReply(h)]],
        [scheduleFor("Hearing on Motion for Summary Judgment", h.getTime(), "25STUD00001"), [E.udMsjMotion(h, "electronic"), E.udMsjMotion(h, "personal"), E.udMsjOpp(h), E.udMsjReply(h)]],
      ];
      for (const [g, w] of pairs) if (!g || g.motionDue !== ms(w[0]) || g.motionDuePersonal !== ms(w[1]) || g.oppDue !== ms(w[2]) || g.replyDue !== ms(w[3])) bad++;
    }
    check(`every court day of four years (${n > 900 ? "over 900" : n}): the same holidays and the same dates`, bad, 0);
    const titles = ["Motion to Seal Exhibits to Defendant's Motion for Summary Judgment", "Motion for Attorney Fees and Costs", "Motion to Strike or Tax Costs", "Renewed Motion to Compel", "Motion for Judgment Notwithstanding the Verdict", "Demurrer"];
    check("…and the same rule for a title", titles.map(classifyMotion), titles.map(E.classifyMotion));
  }
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
