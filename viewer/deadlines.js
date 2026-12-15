// Briefing deadlines worked out from the hearing date alone, for a hearing
// E-Court Suite has not reported yet.
//
// The owner (2026-12-13) asked for the opposition and reply due dates on Home
// from the hearing date and motion type, and pointed at E-Court Suite, which
// already does it. Where the extension HAS reported a hearing, Home shows its
// answer and nothing here is used: it reads the docket and knows the case type,
// service and what is on file. This module only fills the rows it has said
// nothing of (a hearing typed into the sheet, one past its hourly refresh's
// reach, a morning before eCourt is signed in), with the dates alone.
//
// The calendar, the schedules and classifyMotion are a PORT of E-Court Suite's
// lacourt-ecourt-suite/lib/deadlines.js (and the `DL` copy in its
// lib/case-status.js), and of computeDueDatesFor's choice among them. KEEP IN
// SYNC: a change to a schedule or a judicial holiday there is made here too, so
// Home never shows a date the case page does not. test-deadlines.mjs pins dates
// that engine gave.
//
// Authorities, as that engine states them: Code Civ. Proc. §§ 1005(b), 437c,
// 1170.7, 1010.6; Cal. Rules of Court, rule 3.1351; judicial holidays per Code
// Civ. Proc. § 135 and Gov. Code § 6700.

// ---- court days ---------------------------------------------------------------

const holidayCache = {};
/** California judicial holidays of a year, as "y-m-d" keys (month from 0). Columbus Day is not one. */
export function getHolidays(year) {
  if (holidayCache[year]) return holidayCache[year];
  const h = new Set();
  const obs = (d) => {
    const day = d.getDay();
    if (day === 6) { const f = new Date(d); f.setDate(f.getDate() - 1); return f; } // Sat -> Fri
    if (day === 0) { const m = new Date(d); m.setDate(m.getDate() + 1); return m; } // Sun -> Mon
    return d;
  };
  const fixed = (mo, da) => obs(new Date(year, mo, da));
  const nth = (mo, wd, n) => {
    const d = new Date(year, mo, 1);
    let c = 0;
    while (d.getMonth() === mo) { if (d.getDay() === wd && ++c === n) return d; d.setDate(d.getDate() + 1); }
    return null;
  };
  const last = (mo, wd) => {
    const d = new Date(year, mo + 1, 0);
    while (d.getDay() !== wd) d.setDate(d.getDate() - 1);
    return d;
  };
  const add = (d) => { if (d) h.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`); };

  add(fixed(0, 1));      // New Year's Day
  add(nth(0, 1, 3));     // Martin Luther King Jr. Day: 3rd Monday of January
  add(fixed(1, 12));     // Lincoln's Birthday
  add(nth(1, 1, 3));     // Presidents' Day: 3rd Monday of February
  add(fixed(2, 31));     // Cesar Chavez Day
  add(last(4, 1));       // Memorial Day: last Monday of May
  add(fixed(5, 19));     // Juneteenth
  add(fixed(6, 4));      // Independence Day
  add(nth(8, 1, 1));     // Labor Day: 1st Monday of September
  add(nth(8, 5, 4));     // Native American Day: 4th Friday of September
  add(fixed(10, 11));    // Veterans Day
  const tg = nth(10, 4, 4); add(tg);                                          // Thanksgiving
  if (tg) { const da = new Date(tg); da.setDate(da.getDate() + 1); add(da); } // the day after
  add(fixed(11, 25));    // Christmas
  // Next year's New Year's Day observed on December 31 of this one (Sat -> Fri).
  const nyNext = obs(new Date(year + 1, 0, 1));
  if (nyNext.getFullYear() === year) add(nyNext);

  holidayCache[year] = h;
  return h;
}
export function isCourtDay(d) {
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return false;
  return !getHolidays(d.getFullYear()).has(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
}
export function prevCourtDay(d) { const r = new Date(d); while (!isCourtDay(r)) r.setDate(r.getDate() - 1); return r; }
/** `n` court days from `d` (back for a negative n). */
export function addCD(d, n) {
  const r = new Date(d), step = n >= 0 ? 1 : -1;
  let rem = Math.abs(n);
  while (rem > 0) { r.setDate(r.getDate() + step); if (isCourtDay(r)) rem--; }
  return r;
}
export function addCAL(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

// ---- the schedules ------------------------------------------------------------
// Electronic service added two court days to the notice (former Code Civ.
// Proc. § 1010.6(a)(3)(B)) until Assem. Bill No. 540 (Stats. 2026, ch. 263)
// took them out: § 1010.6(a)(3) now has service complete at transmission with
// nothing added, and §§ 1005(b) and 437c(a)(2) say "excluding electronic
// service". No urgency or operative-date clause, so it is in effect January 1,
// 2027; no transition clause, so (§ 3, nothing retroactive) a paper e-served
// in 2026 keeps its two days. The test is the day of SERVICE, never today's
// date: where the last day to serve with nothing added is in 2027 the paper
// can be e-served that day, and where it is in 2026 the two court days come
// off. Personal service adds nothing. Home shows the electronic date, as the
// case page does. KEEP IN SYNC with E-Court Suite's `eBack` (lib/deadlines.js).
export const ESERVICE_EXT_ENDS = new Date(2027, 0, 1);
/** Court days electronic service adds to a period for a paper served on `served`. */
export const eServiceExtDays = (served) => (served && served < ESERVICE_EXT_ENDS ? 2 : 0);
const back = (d, svc) => prevCourtDay(svc === "electronic" && eServiceExtDays(prevCourtDay(d)) ? addCD(d, -2) : d);

const stdMotion = (h, svc) => back(addCD(h, -16), svc);   // § 1005(b)
const msjMotion = (h, svc) => back(addCAL(h, -81), svc);  // § 437c(a)(2)
const udMsjMotion = (h, svc) => back(addCAL(h, -5), svc); // § 1170.7
const stdOpp = (h) => prevCourtDay(addCD(h, -9));     // § 1005(b)
const msjOpp = (h) => prevCourtDay(addCAL(h, -20));   // § 437c(b)(2)
const udMsjOpp = (h) => prevCourtDay(addCAL(h, -1));  // rule 3.1351(c)
const stdReply = (h) => prevCourtDay(addCD(h, -5));   // § 1005(b)
const msjReply = (h) => prevCourtDay(addCAL(h, -11)); // § 437c(b)(4)
const udMsjReply = (h) => prevCourtDay(h);            // rule 3.1351(b): orally at the hearing

/** A title cut at the clause naming ANOTHER motion ("… in Support of Motion for Summary Judgment"). */
export function stripAncillaryMotionReference(mt) {
  return String(mt || "")
    .replace(/\s+(?:filed\s+)?in\s+(?:support|opposition|connection|conjunction|response|reply|regard|regards|relation)\s+(?:of|to|with)\b.*$/i, " ")
    .replace(/\s+/g, " ").trim();
}
const SEAL_MOTION_RE = /^[^;]{0,40}?\b(?:seal|sealing|unseal|unsealing)\b/i;

/** The rule a motion's deadlines run on: "standard" | "msj" | "new_trial" | "recon" | "fees" | "costs". */
export function classifyMotion(mt) {
  const s = stripAncillaryMotionReference(mt).toLowerCase();
  if (SEAL_MOTION_RE.test(s)) return "standard";
  if (/summary\s+judgment|summary\s+adjudication|\bmsj\b|\bmsa\b/.test(s)) return "msj";
  if (/new\s+trial|\bjnov\b|judgment\s+notwithstanding|vacate\s+(the\s+)?judgment/.test(s)) return "new_trial";
  if (/reconsideration|renewed?\s+motion|\bccp?\s*1008\b|\b1008\b/.test(s)) return "recon";
  if (/attorney'?s?\s+fees|\battorney\s+fee\b|\bfees\s+and\s+costs\b|\b3\.1702\b/.test(s)) return "fees";
  if (/\b(?:strike|tax|taxing)\s+(?:of\s+)?costs\b|\bcosts\b.*\b(?:strike|tax)\b|memorandum\s+of\s+costs|\b3\.1700\b/.test(s)) return "costs";
  return "standard";
}

// ---- which rows of the sheet are briefed motions ------------------------------

const stripHearingOn = (s) => String(s || "").replace(/^\s*hearing\s+on\s+/i, "").trim();
// What a motion is named by at the head of a row's entry (after "Hearing on"),
// the owner's own abbreviations included.
const LEADS_AS_MOTION_RE = /^(?:(?:amended|renewed|joint|unopposed|noticed|special|verified|plaintiff'?s?'?|defendant'?s?'?|cross-(?:complainant|defendant)'?s?'?)\s+)*(?:motions?|demurrers?|demur|application|joinder|msj|msa|mjop|mtc|mts|mtq|anti[-\s]?slapp)\b/i;
// Never a noticed motion on a hearing-keyed schedule, whatever leads it: an ex
// parte application, a motion in limine (the trial judge's), an order to show
// cause.
const NEVER_RE = /\bex\s*parte\b|\bin\s+limine\b|\bmil\b|\border\s+to\s+show\s+cause\b|\bosc\b/i;

/**
 * Whether one motion named on a row is a noticed motion with a schedule keyed
 * to its hearing date: it leads with "Motion", "Demurrer", "Application",
 * "Joinder" or one of the owner's abbreviations ("Hearing on" before it or
 * not). In doubt, no: the row keeps its dash and nothing is shown that the
 * case page might contradict. Left out on purpose:
 *   - a conference, a trial, an order to show cause (no motion leads them; a
 *     "Motion to Continue Trial" is a motion);
 *   - a motion for new trial, JNOV or to vacate the judgment (Code Civ. Proc.
 *     § 659a briefs it off the notice of intention, not the hearing);
 *   - a petition: it is a motion in a case with a complaint and the initiating
 *     pleading in one without (E-Court Suite's docsHaveComplaint), which the
 *     sheet cannot tell apart;
 *   - a caption the agenda cut off ("Hearing on Motion to Com...") is still
 *     read by its lead; one cut before its lead says nothing.
 */
export function isBriefedMotion(part) {
  const t = stripHearingOn(part);
  if (!t || NEVER_RE.test(t) || !LEADS_AS_MOTION_RE.test(t)) return false;
  return classifyMotion(t) !== "new_trial";
}

// An unlawful detainer's case number names its type ("25STUD01234"). The sheet
// has no case-type cell, so this is the only sign of one here; without it a UD
// summary judgment motion shows § 437c's dates until the extension reports it.
const UD_CASE_RE = /^\d{2}[A-Z]{2,4}UD\d/i;

const at0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * One motion's dates off its hearing day: { cat, ud, motionDue,
 * motionDuePersonal, oppDue, replyDue } (local-midnight ms), or null where the
 * motion is not one with a hearing-keyed schedule.
 */
export function scheduleFor(motionType, hearingMs, caseNumber = "") {
  if (!isBriefedMotion(motionType) || !Number.isFinite(hearingMs)) return null;
  const h0 = new Date(hearingMs);
  const h = new Date(h0.getFullYear(), h0.getMonth(), h0.getDate());
  const cat = classifyMotion(stripHearingOn(motionType));
  const msj = cat === "msj";
  const ud = msj && UD_CASE_RE.test(String(caseNumber || "").trim());
  const motionFn = (svc) => (!msj ? stdMotion(h, svc) : ud ? udMsjMotion(h, svc) : msjMotion(h, svc));
  const motionDue = at0(motionFn("electronic")), motionDuePersonal = at0(motionFn("personal"));
  return {
    cat, ud, motionDue, motionDuePersonal,
    // Whether the electronic date carries the two court days (service in 2026).
    eExt: motionDue !== motionDuePersonal,
    oppDue: at0(msj ? (ud ? udMsjOpp(h) : msjOpp(h)) : stdOpp(h)),
    replyDue: at0(msj ? (ud ? udMsjReply(h) : msjReply(h)) : stdReply(h)),
  };
}

// `eExt`: the notice carries two court days for electronic service (2026 service).
const ruleWords = (key, eExt) => {
  const e = eExt
    ? " plus 2 court days for electronic service"
    : " (electronic service adds nothing from January 1, 2027, § 1010.6(a)(3))";
  return {
    std: `Code Civ. Proc. § 1005(b): 16 court days' notice${e}, opposition 9 court days and reply 5 court days before the hearing`,
    msj: `Code Civ. Proc. § 437c: 81 days' notice${e}, opposition 20 days and reply 11 days before the hearing`,
    ud: `Code Civ. Proc. § 1170.7 and Cal. Rules of Court, rule 3.1351 (unlawful detainer): 5 days' notice${e}, a written opposition the court day before the hearing, the reply at it`,
  }[key];
};

/**
 * The briefing entries Home shows for a hearing E-Court Suite has not reported,
 * in the briefing file's own shape (hearing-sheet.js, "the briefing E-Court
 * Suite reports") with `computed: true`: the dates only, every paper "pending",
 * since nothing here knows what is on file. One entry per schedule the row's
 * motions run on (Copy All writes a case's same-day motions into one Motion
 * Type, "; " between them), so a demurrer and a motion to strike share one and
 * a summary judgment motion beside them gets its own. [] where the row names
 * no briefed motion.
 */
export function computedBriefings(hg) {
  if (!hg || !Number.isFinite(hg.date)) return [];
  const d = new Date(hg.date);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parts = String(hg.motion || "").split(/\s*;\s*/).map((p) => p.trim()).filter(Boolean);
  const bySchedule = new Map();
  for (const p of parts) {
    const s = scheduleFor(p, hg.date, hg.caseNumber);
    if (!s) continue;
    const k = [s.motionDue, s.oppDue, s.replyDue].join("|");
    const was = bySchedule.get(k);
    if (was) was.names.push(stripHearingOn(p));
    else bySchedule.set(k, { s, names: [stripHearingOn(p)] });
  }
  const slot = (due) => ({ due, filed: null, state: "pending", note: "", manual: false });
  return [...bySchedule.values()].map(({ s, names }) => {
    const rule = ruleWords(s.ud ? "ud" : s.cat === "msj" ? "msj" : "std", s.eExt);
    return {
      caseNumber: hg.caseNumber || "", day, motionType: names.join("; "), kind: "motion", computed: true, rule,
      motion: slot(s.motionDue), opp: slot(s.oppDue), reply: slot(s.replyDue),
      text: "", at: 0,
    };
  });
}

/** How many court days after its due day a paper was filed (0 where on time or unknown). */
export function courtDaysLate(due, filed) {
  if (!Number.isFinite(due) || !Number.isFinite(filed) || filed <= due) return 0;
  const end = at0(new Date(filed));
  const d = new Date(at0(new Date(due)));
  let n = 0;
  while (d.getTime() < end && n < 400) { d.setDate(d.getDate() + 1); if (isCourtDay(d) || d.getTime() === end) n++; }
  return n;
}
