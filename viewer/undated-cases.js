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
/** The eCourt case id in a case page's address, or "". */
export function caseIdOfLink(url) {
  const m = String(url || "").match(/^https:\/\/[^/]*lacourt\.org\/ecourt\/ecms\/case\?(?:[^#]*&)?id=(\d+)/i);
  return m ? m[1] : "";
}

/** The list as kept: [{ caseNumber, kind, added, url, done }], bad entries dropped. */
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
    out.push({ caseNumber, kind: KINDS.some((k) => k.id === c.kind) ? c.kind : "", added: +c.added || 0, url: caseIdOfLink(c.url) ? String(c.url) : "", done: +c.done || 0 });
  }
  return out;
}

/**
 * Add a case: { list, error }. `error` says why not (said in the form).
 * A case already listed is not added twice; its kind is updated.
 */
export function addCase(list, { caseNumber, kind, url }, now = Date.now()) {
  const n = normCaseNumber(caseNumber);
  if (!n) return { list, error: "That is not a case number. Type it as eCourt shows it, e.g. 24STCV01234." };
  if (url && !caseIdOfLink(url)) return { list, error: "The eCourt address is not a case page's. Open the case in eCourt and copy its address, or leave it empty." };
  const had = list.find((c) => c.caseNumber === n);
  if (had) return { list, error: `${n} is already on the list.` };
  return { list: [...list, { caseNumber: n, kind: kind || "", added: now, url: url || "", done: 0 }], error: "" };
}

/** The cases for E-Court Suite to look up (the sheet file's `cases`): not done, each with its id where a link gives one. */
export function casesForFile(list) {
  return list.filter((c) => !c.done).map((c) => {
    const o = { caseNumber: c.caseNumber, kind: c.kind || "" };
    const id = caseIdOfLink(c.url);
    if (id) o.caseId = id;
    return o;
  });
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
  if (st === "signin") return { name: "", state: "signin", papers: [], hearing: "", url, note: "eCourt wants you to sign in. Sign in, then press Look up again." };
  if (st === "notfound" || st === "several" || st === "nosearch") {
    const why = st === "several" ? "eCourt's search found more than one case for that number"
      : st === "nosearch" ? "E-Court Suite found no search box on eCourt to use"
        : "eCourt's search did not find it";
    return { name: "", state: "missing", papers: [], hearing: "", url, note: `${why}. Check the number, or link the case's eCourt page.` };
  }
  if (st !== "ok") return { name: "", state: "failed", papers: [], hearing: "", url, note: `eCourt could not be read for it${lookup.why ? ` (${lookup.why})` : ""}. Look up again in a while.` };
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
