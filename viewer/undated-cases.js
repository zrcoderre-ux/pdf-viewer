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

/** The cases for E-Court Suite to look up (the sheet file's `cases`): not done, each with its id where a link gives one. */
export function casesForFile(list) {
  return list.filter((c) => !c.done).map((c) => {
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

/**
 * The Mot, Opp and Rep cells of a case's row, as a calendared hearing's
 * cells read (✓ and the day filed, "–" for nothing on file): the petition or
 * application, an opposition or objection since it, a reply after that. With
 * no lookup yet every cell is blank. A petition not found on the docket is
 * "?": the case was read but its paper not told apart.
 */
export function briefCells(lookup, kind) {
  const paper = kind === "minor" ? "Petition" : kind === "gfs" ? "Application" : "Moving paper";
  if (!lookup) return [0, 1, 2].map(() => ({ text: "", state: "", title: "" }));
  const cell = (p, label, none) => p
    ? { text: `✓\u2009${md(p.filed)}`, state: "filed", title: `${p.name}, filed ${md(p.filed)}` }
    : { text: "–", state: "", title: none || `No ${label.toLowerCase()} on the docket` };
  return [
    lookup.petition ? cell(lookup.petition, paper) : { text: "?", state: "missing", title: `${paper} not found on the docket` },
    cell(lookup.opposition, "Opposition", lookup.petition ? "No opposition or objection on the docket since it was filed" : ""),
    lookup.opposition ? cell(lookup.reply, "Reply", "No reply on the docket since the opposition") : { text: "–", state: "", title: "No reply expected without an opposition" },
  ];
}
