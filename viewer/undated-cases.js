/**
 * Cases on Home with no hearing date, added by their case number.
 *
 * The owner (2026-12-18): "Add the ability to add a case by case number,
 * these are for when tings don't have ahearing date, usually a minor's
 * compromise application or good faith settlement application. It should
 * then pull the case info from ecourt by searching for that case number."
 *
 * PDF+ has no network. The list is kept on this computer (localStorage
 * UNDATED_KEY) and handed to E-Court Suite in "PDF+ Hearings Sheet.json"
 * (`cases`, beside the sheet's hearings); its refresh finds each case in
 * eCourt (by the link where one is known, else eCourt's own search) and
 * writes what it read into "E-Court Briefing Status.json" as `cases`
 * (E-Court's lib/case-status.js, lookupCase). Home's Add case opens
 * LOOKUP_URL so a case just added is read at once. The two files' shapes
 * change only in step with E-Court Suite.
 */

import { isCourtDay } from "./deadlines.js";

export const UNDATED_KEY = "pdfplusUndatedCases";
export const LOOKUP_URL = "https://civil.lacourt.org/#lac-lookup-cases";

/** What a case waits on: the kind E-Court Suite looks for on its docket. */
export const KINDS = [
  { id: "minor", label: "Minor's compromise", short: "Minor's comp." },
  { id: "gfs", label: "Good faith settlement", short: "Good faith settl." },
  { id: "", label: "Other", short: "" },
];
export const kindLabel = (id, short = false) => { const k = KINDS.find((x) => x.id === (id || "")); return k ? (short ? k.short : k.label) : ""; };

// LASC's numbers: 24STCV01234, 23STCP01234, 21STPB01234, and the older BC123456.
const CASE_NO_RE = /^(?:\d{2}[A-Z]{4,6}\d{4,6}|[A-Z][CDFPQST]\d{6})$/;
/** The case number as eCourt writes it (capitals, no spaces or dashes), or "" where it is none. */
export function normCaseNumber(s) {
  const n = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return CASE_NO_RE.test(n) ? n : "";
}
/**
 * An eCourt address as pasted: trimmed of spaces, quotes and angle brackets,
 * "" where it is not on lacourt.org. Any page of the site is taken (the
 * owner, 2026-12-21: a case page's address was refused by the old, narrower
 * check); E-Court Suite reads the case off it.
 */
export function ecourtLink(url) {
  const t = String(url || "").trim().replace(/^[<"'\s]+|[>"'\s]+$/g, "");
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(t) ? t : "https://" + t);
    return /^https?:$/.test(u.protocol) && /(^|\.)lacourt\.org$/i.test(u.hostname) ? u.href : "";
  } catch { return ""; }
}
/**
 * eCourt's own id for the case (not its case number) where the address is the
 * case page as E-Court Suite links it (…/ecourt/ecms/case?id=<n>), else "".
 * Any other address (a caseId= or another page of the case) goes to E-Court
 * Suite whole, which reads the case's id off that page (the owner,
 * 2026-12-21: "the caseid= in the url is not the case number, it is some
 * other number").
 */
export function caseIdOfLink(url) {
  const t = ecourtLink(url);
  const m = t && t.match(/\/ecourt\/ecms\/case\?(?:[^#]*&)?id=(\d+)/i);
  return m ? m[1] : "";
}

/** The motion as typed for an Other case (the owner, 2026-12-21), one line, at most 200 characters. */
export const motionText = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 200);

/** A case's sticky note, as a hearing's is kept: one line (the owner, 2026-12-21: "the ability to write notes just like other cases"). */
export const noteText = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 2000);

/** The list as kept: [{ caseNumber, kind, added, url, done, motion }], bad entries dropped; `motion` only on an Other case. */
export function parseList(text) {
  let a;
  try { a = JSON.parse(String(text || "[]")); } catch { return []; }
  if (!Array.isArray(a)) return [];
  const seen = new Set();
  const out = [];
  for (const c of a) {
    const caseNumber = normCaseNumber(c && c.caseNumber);
    if (!caseNumber || seen.has(caseNumber)) continue;
    seen.add(caseNumber);
    const kind = KINDS.some((k) => k.id === c.kind) ? c.kind : "";
    const o = { caseNumber, kind, added: +c.added || 0, url: ecourtLink(c.url), done: +c.done || 0 };
    if (!kind && motionText(c.motion)) o.motion = motionText(c.motion);
    if (noteText(c.note)) o.note = noteText(c.note);
    out.push(o);
  }
  return out;
}

/**
 * Add a case: { list, error }. `error` says why not (said in the form).
 * A case already listed is not added twice; its kind is updated.
 */
export function addCase(list, { caseNumber, kind, url, motion }, now = Date.now()) {
  const n = normCaseNumber(caseNumber);
  if (!n) return { list, error: "That is not a case number. Type it as eCourt shows it, e.g. 24STCV01234." };
  if (url && !ecourtLink(url)) return { list, error: "That address is not on eCourt (lacourt.org). Copy it from Chrome's address bar on the case's page, or leave it empty." };
  const had = list.find((c) => c.caseNumber === n);
  if (had) return { list, error: `${n} is already on the list.` };
  const c = { caseNumber: n, kind: kind || "", added: now, url: ecourtLink(url), done: 0 };
  // An Other case: the motion as the owner describes it (2026-12-21: "It
  // should let me describe the motion when not set for a hearing and it is
  // \"other\"").
  if (!c.kind && motionText(motion)) c.motion = motionText(motion);
  return { list: [...list, c], error: "" };
}

/**
 * The cases for E-Court Suite to look up (the sheet file's `cases`), each
 * with its id where a link gives one: those not done, and a done one Home
 * holds no answer for (`kept`, rememberLookups), until it has one.
 */
export function casesForFile(list, kept = {}) {
  return list.filter((c) => !c.done || !answers(c, kept[c.caseNumber])).map((c) => {
    const o = { caseNumber: c.caseNumber, kind: c.kind || "" };
    const id = caseIdOfLink(c.url);
    if (id) o.caseId = id;
    // An address naming no id the plain way: E-Court Suite reads it off the page.
    else if (c.url) o.url = c.url;
    return o;
  });
}

/** What the Motion column says: the kind, or for an Other case the motion as described, else the paper eCourt found. */
export function motionOf(c, lookup) {
  if (c.kind) return kindLabel(c.kind);
  if (c.motion) return c.motion;
  return lookup && lookup.petition ? lookup.petition.name : "Other";
}

/** The briefing file's `cases`, by case number. */
export function lookupsOf(data) {
  const out = new Map();
  for (const e of (data && Array.isArray(data.cases) ? data.cases : [])) {
    const n = normCaseNumber(e && e.caseNumber);
    if (n && typeof e === "object") out.set(n, e);
  }
  return out;
}

/** Whether `lookup` is an answer read for this case: found, and not for another eCourt id than its link's. */
const answers = (c, lookup) => !!lookup && lookup.state === "ok"
  && !(caseIdOfLink(c.url) && lookup.caseId && caseIdOfLink(c.url) !== String(lookup.caseId));

/**
 * What eCourt last said of each case, kept on this computer (`kept`:
 * { [caseNumber]: lookup }, changed in place). E-Court Suite drops a case
 * from its file once Home stops listing it, so a case marked done lost its
 * name and went back to "Looking it up on eCourt…" (the owner, 2026-12-23).
 * A case found is remembered; where the file has no answer for it any more,
 * or a later look failed (signed out, not found), what was read stands, and
 * so does the name where a later look read none. A case off the list is
 * forgotten. Returns { lookups, moved }: the answers to use, by case number,
 * and whether `kept` changed.
 */
export function rememberLookups(kept, list, lookups) {
  const out = new Map();
  let moved = false;
  for (const c of list) {
    const was = answers(c, kept[c.caseNumber]) ? kept[c.caseNumber] : null;
    let lk = lookups.get(c.caseNumber);
    if (answers(c, lk)) {
      if (!lk.name && was && was.name) lk = Object.assign({}, lk, { name: was.name });
      if (JSON.stringify(lk) !== JSON.stringify(kept[c.caseNumber])) { kept[c.caseNumber] = lk; moved = true; }
    } else if (was) lk = was;
    if (lk) out.set(c.caseNumber, lk);
  }
  for (const k of Object.keys(kept)) if (!list.some((c) => c.caseNumber === k)) { delete kept[k]; moved = true; }
  return { lookups: out, moved };
}

const md = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${+m[2]}/${+m[3]}` : ""; };

/**
 * How a case's row reads: { name, state: "ok" | "waiting" | "missing" |
 * "signin" | "failed", papers: [{ label, text, tone: "ok" | "warn" | "" }],
 * hearing: "Hearing set 1/15: …" | "", note, url }. `lookup` is the
 * briefing file's entry for the case, or undefined where E-Court Suite has
 * not answered yet, or answered for another eCourt id than a link pasted
 * since (it still reads waiting).
 */
export function caseView(c, lookup) {
  const url = (lookup && lookup.url) || c.url || "";
  if (!lookup || (caseIdOfLink(c.url) && lookup.caseId && caseIdOfLink(c.url) !== String(lookup.caseId))) {
    return { name: "", state: "waiting", papers: [], hearing: "", url, note: "Waiting for E-Court Suite to look it up on eCourt (it needs an eCourt tab open in Chrome)." };
  }
  const st = lookup.state;
  if (st === "signin") return { name: "", state: "signin", papers: [], hearing: "", url, note: "eCourt wants you to sign in. Sign in, then press ⟳ eCourt at the top of Motions." };
  if (st === "notfound" || st === "several" || st === "nosearch") {
    const why = st === "several" ? "eCourt's search found more than one case for that number"
      : st === "nosearch" ? "E-Court Suite found no search box on eCourt to use"
        : "eCourt's search did not find it";
    return { name: "", state: "missing", papers: [], hearing: "", url, note: `${why}. Check the number, or link the case's eCourt page.` };
  }
  if (st !== "ok") return { name: "", state: "failed", papers: [], hearing: "", url, note: `eCourt could not be read for it${lookup.why ? ` (${lookup.why})` : ""}. Try ⟳ eCourt at the top of Motions in a while.` };
  const papers = [];
  const kind = kindLabel(c.kind) && c.kind ? kindLabel(c.kind) : "Application";
  if (lookup.petition) {
    papers.push({ label: c.kind === "minor" ? "Petition" : c.kind === "gfs" ? "Application" : "Filed", text: `Filed ${md(lookup.petition.filed)}`, tone: "ok", title: `${lookup.petition.name}, filed ${md(lookup.petition.filed)}` });
    papers.push(lookup.opposition
      ? { label: "Opposition", text: `Filed ${md(lookup.opposition.filed)}`, tone: "warn", title: `${lookup.opposition.name}, filed ${md(lookup.opposition.filed)}` }
      : { label: "Opposition", text: "None", tone: "", title: "No opposition or objection on the docket since it was filed" });
    if (lookup.opposition) papers.push(lookup.reply
      ? { label: "Reply", text: `Filed ${md(lookup.reply.filed)}`, tone: "ok", title: `${lookup.reply.name}, filed ${md(lookup.reply.filed)}` }
      : { label: "Reply", text: "None", tone: "", title: "No reply on the docket since the opposition" });
  } else {
    papers.push({ label: kind, text: "Not on the docket", tone: "warn", title: `No ${c.kind ? kindLabel(c.kind).toLowerCase() + " " : "minor's compromise or good faith settlement "}paper found on eCourt's docket` });
  }
  const h = (lookup.hearings || [])[0];
  const hearing = h ? `Hearing set ${md(h.day)}: ${h.type}` : "";
  return { name: String(lookup.name || ""), state: "ok", papers, hearing, url, note: "", latest: (lookup.latest || []).map((d) => `${md(d.filed)} ${d.name}`), at: +lookup.at || 0 };
}

const dayOfIso = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0; };
const mdOf = (at) => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()}`; };

/**
 * The day a nonsettling party's motion to contest a good faith settlement is
 * due, with no hearing to count back from (the owner, 2026-12-21: "Mot/Opp/Rep
 * show filed dates only, never due dates"): Code Civ. Proc. § 877.6(a)(2)
 * gives 25 days from the mailing of the notice, application and proposed
 * order (20 from personal service). The docket shows the day the application
 * was filed, not served, so the 25 days are counted from the filing day, the
 * longer period, and a last day that is no court day runs to the next one
 * (Code Civ. Proc. §§ 12, 12a). 0 where no application is on file.
 */
export const GFS_CONTEST_DAYS = 25;
export function gfsContestDue(lookup) {
  const at = dayOfIso(lookup && lookup.petition && lookup.petition.filed);
  if (!at) return 0;
  const d = new Date(at);
  d.setDate(d.getDate() + GFS_CONTEST_DAYS);
  while (!isCourtDay(d)) d.setDate(d.getDate() + 1);
  return d.getTime();
}
const GFS_RULE = "Code Civ. Proc. § 877.6(a)(2): a nonsettling party may move to contest the settlement within 25 days of the application's mailing (20 days of personal service). Counted here from the day it was filed; check the proof of service.";

/**
 * The Mot, Opp and Rep cells of a case's row, as a calendared hearing's
 * cells read (✓ and the day filed, "–" for nothing on file or expected): the
 * petition or application, an opposition or objection since it, a reply
 * after that. With no hearing there is no § 1005 schedule, so the one due
 * date drawn is a good faith settlement's contest period (gfsContestDue), "~"
 * as PDF+'s own worked-out dates are, until it passes; a minor's compromise
 * expects no opposition. With no lookup yet every cell is blank. A petition
 * not found on the docket is "?": the case was read but its paper not told
 * apart.
 */
export function briefCells(lookup, kind, now = Date.now()) {
  const paper = kind === "minor" ? "Petition" : kind === "gfs" ? "Application" : "Moving paper";
  if (!lookup) return [0, 1, 2].map(() => ({ text: "", state: "", title: "" }));
  const cell = (p, label, none) => p
    ? { text: `✓\u2009${md(p.filed)}`, state: "filed", title: `${p.name}, filed ${md(p.filed)}` }
    : { text: "–", state: "", title: none || `No ${label.toLowerCase()} on the docket` };
  let opp = cell(lookup.opposition, "Opposition", lookup.petition ? "No opposition or objection on the docket since it was filed" : "");
  if (!lookup.opposition && lookup.petition && kind === "minor") opp = { text: "–", state: "", title: "No opposition expected on a minor's compromise" };
  if (!lookup.opposition && lookup.petition && kind === "gfs") {
    const due = gfsContestDue(lookup);
    const today = new Date(now).setHours(0, 0, 0, 0);
    opp = due >= today
      ? { text: `~${mdOf(due)}`, state: "", computed: true, title: `A motion to contest it is due by ${mdOf(due)}. ${GFS_RULE}` }
      : { text: "–", state: "", title: `None on the docket, and the time to contest it ran ${mdOf(due)}. ${GFS_RULE}` };
  }
  return [
    lookup.petition ? cell(lookup.petition, paper) : { text: "?", state: "missing", title: `${paper} not found on the docket` },
    opp,
    lookup.opposition ? cell(lookup.reply, "Reply", "No reply on the docket since the opposition") : { text: "–", state: "", title: "No reply expected without an opposition" },
  ];
}

/**
 * How settled a case's papers are, in readiness's words (hearing-sheet.js):
 * "ready" once its moving paper is on file and nothing more is coming (a
 * minor's compromise or an Other case at once; a good faith settlement once
 * an opposition is in or its contest period has run), "opp" while that
 * period runs, "" while eCourt has not been read or the paper is not found.
 */
export function readinessOf(c, lookup, now = Date.now()) {
  if (!lookup || lookup.state !== "ok" || !lookup.petition) return "";
  if (c.kind === "gfs" && !lookup.opposition) {
    const due = gfsContestDue(lookup);
    if (due && due >= new Date(now).setHours(0, 0, 0, 0)) return "opp";
  }
  return "ready";
}

/**
 * A rise in a case's docket count, kept per case (`store`: { [caseNumber]:
 * { docs, adds: [{ at, n, names }] } }) so a new filing is flagged as on a
 * hearing (hearing-sheet.js, newPostings over `docket.adds`). The first count
 * seen is the floor; each rise since adds { at: the lookup's time, n, names:
 * the latest filings' names }. Returns whether the store changed.
 */
export const DOCKET_KEEP_MS = 120 * 86400000;
export function noteDocket(store, caseNumber, lookup, now = Date.now()) {
  if (!lookup || lookup.state !== "ok" || !(lookup.docs >= 0) || typeof lookup.docs !== "number") return false;
  const had = store[caseNumber];
  const at = +lookup.at || now;
  if (!had) { store[caseNumber] = { docs: lookup.docs, adds: [] }; return true; }
  let moved = false;
  const kept = (had.adds || []).filter((a) => a && now - a.at <= DOCKET_KEEP_MS);
  if (kept.length !== (had.adds || []).length) { had.adds = kept; moved = true; }
  if (lookup.docs > had.docs) {
    const n = lookup.docs - had.docs;
    had.adds = [...kept, { at, n, names: (lookup.latest || []).slice(0, n).map((d) => String(d.name || "")) }];
    had.docs = lookup.docs;
    moved = true;
  } else if (lookup.docs < had.docs) { had.docs = lookup.docs; moved = true; }
  return moved;
}
/** The case as one briefing entry for newFilingFlag: its docket's rises, any filing counting. */
export function docketEntry(store, caseNumber) {
  const had = store && store[caseNumber];
  return had && had.adds && had.adds.length ? [{ kind: "motion", onlyMotion: true, docket: { adds: had.adds } }] : [];
}
