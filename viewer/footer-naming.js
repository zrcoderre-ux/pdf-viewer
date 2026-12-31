// Footer-derived document naming.
//
// Public API:
//   extractTitle(rawFooter) -> { canonical, target, party, raw }
//   disambiguate(entries)   -> Map<entryId, displayName>
//
// canonical:  bare default ("Motion", "Demurrer", "Opposition", "Complaint",
//             "Reply", "Smith Decl. ISO Mot.", ...).
// target:     short form of the doc being responded to, captured for use
//             during disambiguation only ("Mot.", "Demurrer", "SAC", ...).
// party:      case-caption plaintiff from a "X v. Y" tail, used only as a
//             Complaint disambiguator.
//
// Pipeline (order matters, comments below explain why):
//   1. Normalize whitespace & quote characters.
//   2. Capture caption party from "X v. Y" tail, strip the tail.
//   3. Strip case-number noise and trailing descriptive damages blobs.
//   4. Handle "Notice of Motion and Motion ..." prefix — strip it so the
//      Motion rule sees the real motion. A bare "Notice of Motion ..."
//      (no "and Motion") is its own document type and is preserved.
//   5. Walk the RULES list to identify the document type. Rules examine
//      the FULL (still-noisy) string and self-confine their target
//      extraction. Outermost wrapper always wins.
//
// Type identification happens BEFORE party stripping. Earlier attempts
// stripped party up front but the lazy bare-possessive pattern walked
// past document-type words like Opposition/Demurrer to find the next 's.
// Type-rule regexes don't care about party labels — they anchor on the
// document-type keywords directly — so stripping isn't actually needed.
//
// Rule order (outermost wrapper first):
//   Self-titled (Errata/Ruling/etc.) > Response to Objections > Objection >
//   Declaration > Order > Proof of Service > RJN > Separate Statement >
//   Evidence > Notice of Non-Opposition > Reply > Opposition > Demurrer >
//   Notice of Motion > Ex Parte > Motion > Petition > Answer >
//   Cross-Complaint > Amended Complaint > Complaint > MPA
//
// Notice of Motion comes BEFORE Motion because "Notice of Motion for X"
// contains "Motion for X" as a substring — the Motion rule would otherwise
// misfire on the inner reference. The "Notice of Motion AND Motion ..."
// form was already collapsed to plain "Motion ..." in step 4.
//
// Insurance: if input mentioned DECLARATION/DECL. but a non-declaration
// rule matched, recover a "Decl." label rather than mislabel.

// === normalization helpers ===

// Document-type keywords used to resolve ambiguous glued possessives. When
// "PLAINTIFFS'SEPARATE" is split, the apostrophe could be read as either
// "PLAINTIFF'S EPARATE" (possessive 's) or "PLAINTIFFS' SEPARATE" (plural
// possessive s') \u2014 only the reading that yields a real type keyword is right.
const GLUE_KEYWORDS =
  "separate|statement|opposition|objections?|declarations?|demurrer|complaint|" +
  "motion|reply|evidence|exhibits?|compendium|request|responses?|memorandum|" +
  "petition|notice";

function normalize(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201F\u2033]/g, '"')
    // PDF extraction sometimes floats the possessive apostrophe away from its
    // word: "DEFENDANT ' S MOTION" / "PLAINTIFFS ' OBJECTIONS". Reattach it
    // before the glued-word repairs below.
    .replace(/(\w)\s+(')\s*(?=s\b)/gi, "$1$2")
    .replace(/(s)\s+(')(?!\w)/gi, "$1$2")
    // Repair run-together words from PDF text extraction that drops spaces \u2014
    // they otherwise defeat the \b-anchored type keywords below.
    //   "PLAINTIFFS'SEPARATE"   \u2192 "PLAINTIFFS' SEPARATE"    (plural possessive
    //     glued to a type keyword; must run before the 's split, which would
    //     otherwise misread it as "PLAINTIFFS'S EPARATE")
    //   "PLAINTIFF'SOPPOSITION" \u2192 "PLAINTIFF'S OPPOSITION"  (glued possessive;
    //     only split before an UPPERCASE letter so names like O'Sullivan/D'Souza
    //     are left intact)
    //   "YUDECLARATION"         \u2192 "YU DECLARATION"          (name glued to type)
    //   "INSUPPORT OF"          \u2192 "IN SUPPORT OF"
    .replace(new RegExp(`(s')(?=(?:${GLUE_KEYWORDS})\\b)`, "gi"), "$1 ")
    .replace(/('s)(?=[A-Z])/gi, "$1 ")
    // Split a document-type word glued to the preceding word, e.g.
    // "AMENDEDCOMPLAINT" -> "AMENDED COMPLAINT", "YUDECLARATION" -> "YU
    // DECLARATION". Only these specific type words (none is a substring of an
    // ordinary word), and only when a letter precedes them.
    .replace(/([A-Za-z])(declarations?|complaint|opposition|demurrer|memorandum|petition|stipulation|objection)\b/gi, "$1 $2")
    .replace(/\bin(support|opposition|reply)\b/gi, "in $1")
    .replace(/\bto(defendants?|plaintiffs?)\b/gi, "to $1")
    .replace(/\bjudicialnotice\b/gi, "judicial notice")
    // OCR reads the "I" of "ISO" as a lowercase L.
    .replace(/\blso\b/gi, "iso")
    // "EX-PART" / "EX PART" typo for "ex parte".
    .replace(/\bex[\s-]+parte?\b/gi, "ex parte")
    .replace(/\s+/g, " ")
    .trim();
}

// A declaration listed after a semicolon is a *supporting* document within a
// multi-document filing (e.g. "Opposition to Motion; Declaration of Smith").
// It isn't the primary document, so drop such declaration clauses and let the
// filing be named from the primary document instead. The first clause (the
// primary document) is always kept \u2014 a standalone "Declaration of X" with no
// preceding semicolon is untouched, so it still names as a declaration.
function stripSupportingDeclaration(s) {
  if (!s.includes(";")) return s;
  const isDecl = (p) => /\bdeclaration\b|\bdecl\./i.test(p);
  const kept = s.split(";").filter((p, i) => i === 0 || !isDecl(p));
  const out = kept.join(";").replace(/[;\s]+$/, "").trim();
  return out || s;
}

// Generational suffixes and post-nominal credentials that are never the
// surname. Without this, "Declaration of Gregory Wayne Walton II" yields the
// surname "II" ("Ii Decl.") instead of "Walton".
const NAME_TAIL_NOISE = new Set([
  "jr", "sr", "ii", "iii", "iv", "v", "vi",
  "esq", "esquire", "mscj", "phd", "md", "jd", "llm", "cpa",
  // Trailing verbs that ride along when the ISO clause is phrased
  // "Declaration of Donna Forte FILED in support of ..." — "Filed" would
  // otherwise be taken as the surname.
  "filed", "submitted", "offered", "lodged",
]);

// Capitalize each hyphen-separated segment; "SMITH" → "Smith",
// "GARCIA-LOPEZ" → "Garcia-Lopez". Picks the surname as the last *real* token,
// skipping trailing generational suffixes ("II"), credentials ("MSCJ", "Esq."),
// lone initials, and OCR noise (stray digits/single letters).
function titleCaseLastWord(name) {
  const parts = name.trim().split(/\s+/);
  while (parts.length > 1) {
    const bare = parts[parts.length - 1].replace(/[.,]/g, "").toLowerCase();
    if (bare === "" || /^\d+$/.test(bare) || bare.length === 1 || NAME_TAIL_NOISE.has(bare)) {
      parts.pop();
    } else {
      break;
    }
  }
  let last = parts[parts.length - 1] || "";
  // A middle initial glued to the surname by dropped whitespace
  // ("DEBORAH R.TOGA" → token "R.TOGA") — strip the leading initial.
  last = last.replace(/^[A-Za-z]\.(?=[A-Za-z]{2,})/, "");
  return last
    .split("-")
    .map(seg => seg ? seg[0].toUpperCase() + seg.slice(1).toLowerCase() : "")
    .join("-");
}

const LOWER_CONNECTORS = new Set([
  "a","an","the","and","or","but","for","nor","yet","so",
  "as","at","by","in","of","off","on","per","to","up","via","with",
]);
function titleCasePhrase(s) {
  return s.trim().split(/\s+/).map((w, i) => {
    const lower = w.toLowerCase();
    if (i > 0 && LOWER_CONNECTORS.has(lower)) return lower;
    return lower ? lower[0].toUpperCase() + lower.slice(1) : "";
  }).join(" ");
}

// Captured "Motion to/for X" phrases can end at a truncated footer line or
// just before an ", in the alternative" clause, leaving a dangling connector
// ("Summary Judgment or", "Request for Production of"). Trim the dangle.
function trimTrailingConnectors(s) {
  return s.replace(/(?:\s+(?:or|and|of|to|in|for|the|a|an))+\s*$/i, "");
}

// === step 2: caption party capture ===
//
// "...Hopkins v. Bright Tutors LLC, et al" → party = "Hopkins".
// Both sides of v. need uppercase first letter (so lowercase prose "v" doesn't trip).
// We take the LAST v.-match in the string — case captions are at the tail.
function capturePartyFromCaptionTail(s) {
  // A declaration is named after its declarant, never the case caption — and a
  // declarant's middle initial "V." ("Paul V. Carelli") looks exactly like a
  // caption "v." connector, which would wrongly truncate the name. So skip
  // caption-party capture entirely for declarations.
  if (/\bdecl(?:aration|\.)\s+of\b/i.test(s)) return { stripped: s, party: null };
  // [Vv]\. for the connector — case captions use either V. or v.
  // Surrounding tokens require uppercase first letter so lowercase prose
  // "guns v cars" doesn't trip.
  const matches = [...s.matchAll(/\b([A-Z][A-Za-z'-]+)\s+[Vv]s?\.?\s+[A-Z][A-Za-z'-]+/g)];
  if (matches.length === 0) return { stripped: s, party: null };
  const m = matches[matches.length - 1];
  const party = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  const stripped = s.slice(0, m.index).replace(/[,\s]+$/, "").trim();
  // A v.-match at (or near) the head of the string isn't a trailing case
  // caption — it's the document's own first words ("PLAINTIFFS V SARKISYAN
  // ... REPLY BRIEF ..."). Stripping would delete the whole title, so keep it.
  if (!stripped) return { stripped: s, party };
  return { stripped, party };
}

// === step 3: noise stripping ===

function stripCaseNumberNoise(s) {
  // Leading California case number token, e.g. "25STCV32877 ..." or
  // "30STCV12345 ..." printed at the top of a caption — strip it so it doesn't
  // become the leading word of the name.
  s = s.replace(/^\s*\d{2}[A-Z]{2,6}\d{3,}\b\s*/i, "").trim();
  // "CASE NO. 30STCV12345" → strip from here to end.
  s = s.replace(/\bcase\s+(?:no\.?|number)\s+\S.*$/i, "").trim();
  // Trailing comma-laden descriptive blobs like "for compensatory, punitive,
  // and liquidated damages, injunctive relief, and civil penalties". Anchored
  // on damages-vocabulary openers so we don't strip "Motion for Summary Judgment".
  s = s.replace(/\bfor\s+(?:damages|compensatory|punitive|liquidated|injunctive|civil\s+penalties|monetary|equitable|declaratory)\b[^.]*$/i, "").trim();
  // Law-firm boilerplate printed in the footer band alongside the title:
  // "THOMPSONHINELLP ATTORNEYS ATLAW LOSANGELES NOTICE OF RULING ...".
  // Drop the firm token + "ATTORNEYS AT LAW"; a glued "LOSANGELES" is the
  // same boilerplate's city line (a real caption spells "Los Angeles" with
  // the space, so it's left alone).
  s = s.replace(/\b\S+\s+attorneys?\s+at\s*law\b/gi, " ");
  s = s.replace(/\blosangeles\b/gi, " ");
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/[,.\s]+$/, "").trim();
  return s;
}

// === step 4: "Notice of Motion ... and Motion ..." prefix collapse ===
//
// A "Notice of Motion" whose footer also contains the phrase "and Motion" is
// the combined notice+motion filing, so it's really a Motion. Strip the
// "Notice of Motion ... and " lead-in (up to the "and" before that Motion) so
// the Motion rule sees the actual motion. This fires whether "and Motion"
// immediately follows "Notice of Motion" ("Notice of Motion and Motion to X")
// or trails other words ("Notice of Motion for Summary Judgment and Motion for
// Adjudication"). A bare "Notice of Motion for X" with no "and Motion" is left
// alone — it's its own procedural-notice type.
//
// Accepts an optional leading party possessive in the same step so the
// bare-possessive party-strip never sees this construction. Eliminates a
// class of misfires where the lazy 's regex walked past Motion words.
function stripNoticeOfMotionAndMotion(s) {
  return s.replace(
    /^(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?notice\s+of\s+motion\b[\s\S]*?\band\s+(?=motion\b)/i,
    ""
  );
}

// === filing-party capture (non-destructive) ===
//
// Looks at the leading possessive on the string and returns the filing
// party as a single display label. Examples:
//
//   "Plaintiff's Complaint"                  → "Plaintiff"
//   "Plaintiff John Doe's Opposition"        → "Plaintiff"
//   "Defendant Pacific Insurance's Demurrer" → "Defendant"
//   "Receiver's Opposition"                  → "Receiver"
//   "Creditco's Motion"                      → "Creditco"
//
// Returns null when nothing party-shaped is at the front. The result is
// used only as a disambiguation qualifier — when two documents of the
// same type collide and the user needs to tell them apart.
//
// Non-destructive: doesn't modify the input string. The type rules
// anchor on document-type keywords directly, so the leading possessive
// stays in place for them.
//
// Implementation notes:
// - When a standard procedural role (Plaintiff/Defendant/etc.) leads,
//   the ROLE is the label even when a name follows it: "Plaintiff John
//   Doe's Opposition" names as "Plaintiff's Opposition", never "John
//   Doe's Opposition". The one place a real person's name IS wanted —
//   declarations ("Doe Decl. ISO Opp.") — takes it from the
//   declarant-name rules, not from this label.
// - The name that followed the role is NOT discarded: it's returned as
//   `name` and used as a deeper disambiguation fallback. When multiple
//   same-role parties file the same document type (two plaintiffs, two
//   oppositions), the role label can't tell them apart — their names can
//   ("Jordan Avery's Opposition" / "Jane Roe's Opposition").
// - When the leading possessive is not a recognized role at all
//   ("Receiver's", "Creditco's"), use the captured phrase as-is.
// - The bare-possessive pattern is lazy and could in principle walk
//   past document-type keywords to find an 's later in the string;
//   guard against that with looksLikeDocTypeKeyword.
//
// Returns { label, name } or null.

const KNOWN_ROLES_RE = new RegExp(
  "^(?:" +
  "plaintiffs?|defendants?|petitioners?|respondents?|" +
  "cross-?plaintiffs?|cross-?defendants?|cross-?complainants?|cross-?respondents?|" +
  "counter-?plaintiffs?|counter-?defendants?|counter-?claimants?|" +
  "third-?party\\s+plaintiffs?|third-?party\\s+defendants?" +
  ")\\b",
  "i"
);

function capturePartyLabel(s) {
  // Pattern 1: "{KnownRole} {Name}'s ..." — the ROLE is the label; the name
  // rides along separately as the deeper disambiguation fallback.
  const labeledWithName = s.match(
    /^(plaintiffs?|defendants?|petitioners?|respondents?|cross-?plaintiffs?|cross-?defendants?|cross-?complainants?|cross-?respondents?|counter-?plaintiffs?|counter-?defendants?|counter-?claimants?|third-?party\s+plaintiffs?|third-?party\s+defendants?)\s+([a-z][a-z\s.'&,-]*?)(?:'s|(?<=s)')(?=\s|$)/i
  );
  if (labeledWithName) {
    const name = labeledWithName[2].trim();
    return {
      label: titleCasePartyLabel(labeledWithName[1]),
      name: name ? titleCasePartyLabel(name) : null,
    };
  }

  // Pattern 2: "{KnownRole}'s ..." — the role itself; no name available.
  const roleOnly = s.match(
    /^(plaintiffs?|defendants?|petitioners?|respondents?|cross-?plaintiffs?|cross-?defendants?|cross-?complainants?|cross-?respondents?|counter-?plaintiffs?|counter-?defendants?|counter-?claimants?|third-?party\s+plaintiffs?|third-?party\s+defendants?)(?:'s|')(?=\s|$)/i
  );
  if (roleOnly) {
    return { label: titleCasePartyLabel(roleOnly[1]), name: null };
  }

  // Pattern 3: bare leading possessive — not a recognized role label,
  // so the captured phrase IS the party label. Covers "Receiver's",
  // "Trustee's", "Creditco's", "Pacific Insurance's", etc. Guard against
  // greedy backtracking onto document-type keywords.
  const bare = s.match(/^([a-z][a-z\s.'&,-]+?)(?:'s|(?<=s)')(?=\s|$)/i);
  if (bare) {
    const candidate = bare[1].trim();
    if (looksLikeDocTypeKeyword(candidate)) return null;
    return { label: titleCasePartyLabel(candidate), name: null };
  }

  return null;
}

function looksLikeDocTypeKeyword(phrase) {
  // Searched ANYWHERE in the candidate, not just at its head: the lazy
  // bare-possessive pattern can walk across a whole title to a later
  // possessive ("Supplemental Declaration of A. Moore in Support of
  // Defendants' Reply" → candidate is everything before "Defendants'"),
  // and such a walk always swallows a document-type word on the way.
  return /\b(?:opposition|reply|motion|petition|declarations?|decl|demurrer|complaint|notice|memorandum|memo|brief|answer|application|objections?|responses?|evidence|errata|statement|request|ex\s+parte)\b/i.test(phrase);
}

// Title-case a party label. Preserves common short-form corporate
// suffixes in all-caps (LLC, Inc, Co, etc.). Hyphens preserved.
function titleCasePartyLabel(name) {
  // Acronyms that are conventionally all-caps in legal writing. "Corp",
  // "Inc", "Co", "Ltd" are title-case in practice ("Acme Corp."), so we
  // let normal title-casing handle them.
  const SHORT_UPPER = new Set(["llc","llp","lllp","lp","pc","gp","plc","na"]);
  return name.split(/\s+/).map((tok, i) => {
    const stripped = tok.replace(/\.+$/, "");
    const lower = stripped.toLowerCase();
    const hadDot = tok.endsWith(".");
    if (SHORT_UPPER.has(lower)) return lower.toUpperCase() + (hadDot ? "." : "");
    if (i > 0 && LOWER_CONNECTORS.has(lower)) return lower;
    return tok
      .split("-")
      .map(seg => seg ? seg[0].toUpperCase() + seg.slice(1).toLowerCase() : "")
      .join("-");
  }).join(" ");
}

// === step 5: type identification rules ===

// A "Response to Petition" is the opposition to a petition (owner, 2026-12-22:
// "treat Response to Petition as an Opposition"), however the petition is
// qualified ("Response to Verified Petition …", "Respondent's Response to
// First Amended Petition …"). A response to an OSC or to objections is not.
const RESPONSE_TO_PETITION_RE = /\bresponses?\s+to\s+(?:[a-z][a-z.'&,-]*\s+){0,4}?petition\b/i;
export function isResponseToPetition(s) {
  return RESPONSE_TO_PETITION_RE.test(s || "");
}

// Declaration name extraction.
//   "Declaration of [First] [Middle?] [Last]" — captures up to ISO clause
//   or punctuation; last token in the captured slice is the surname.
//   "[Last] Declaration" or "[Last] Decl[.]"
function lastNameFromOf(s) {
  // Accept the abbreviated "Decl. of {name}" (common in filenames) as well as
  // the spelled-out "Declaration of {name}".
  const m = s.match(
    /\b(?:declaration|decl\.?)\s+of\s+([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'\-.]*(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'\-.]*)*?)(?=\s+(?:in\s+support(?:\s+of)?|in\s+supp\.?|i\/?s\/?o|iso)\b|\s*[,.]|$)/i
  );
  if (!m) return null;
  return titleCaseLastWord(m[1]);
}
function lastNameFromNameDecl(s) {
  const m = s.match(/\b([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'\-.]*)\s+decl(?:aration|\.?)\b/i);
  if (!m) return null;
  return titleCaseLastWord(m[1]);
}

// What an objection objects to, as a short label — so an objection is named for
// what it is ("Obj. to RJN"), not collapsed to the objected-to document. Checks
// a declaration first (its clause can contain other type words), then the
// distinctive support docs, then the motion/opposition family.
function objectionTarget(s) {
  const m = /objections?\s+(?:to|re:?)\s+(.+)$/i.exec(s);
  if (!m) return null;
  const rest = m[1];
  if (/\bdeclaration\b|\bdecl\.?\b/i.test(rest)) {
    const last = lastNameFromOf(rest) || lastNameFromNameDecl(rest);
    return last ? `${last} Decl.` : "Decl.";
  }
  if (/\brequest\s+for\s+judicial\s+notice\b|\breq\.?\s+for\s+judicial\s+notice\b|\brjn\b/i.test(rest)) return "RJN";
  if (/\bevidence\b/i.test(rest))                 return "Evidence";
  // The opposing party's Statement of Additional Undisputed Material Facts —
  // more specific than a plain Separate Statement, so checked first.
  if (/\bseparate\s+statement\s+of\s+[a-z\s]*\badditional\b[a-z\s]*\bmaterial\s+facts\b/i.test(rest)) return "AUMF";
  if (/\bseparate\s+statement\b/i.test(rest))     return "Separate Statement";
  if (/\bdemurrer\b/i.test(rest))                 return "Demurrer";
  if (/\bex\s+parte\s+application\b/i.test(rest)) return "Ex Parte App.";
  if (isResponseToPetition(rest))                 return "Opp.";
  if (/\bpetition\b|\bpet\.?\b/i.test(rest))      return "Pet.";
  if (/\bmotion\b|\bmot\.?\b/i.test(rest))        return "Mot.";
  if (/\bopposition\b|\bopp\.?\b/i.test(rest))    return "Opp.";
  if (/\breply\b/i.test(rest))                    return "Reply";
  if (/\bcomplaint\b/i.test(rest))                return "Compl.";
  return null;
}

// Detect what's being supported by an ISO clause.
// "...ISO Plaintiff's Opposition to Motion..." → "opposition" (outermost wins).
//
// Accepts loose ISO connectors: "in support of" (canonical), "in support"
// (missing "of" — seen in real footers), "in supp." / "in supp",
// "i/s/o", "iso". Without one of these, no ISO target is detected.
function detectISOTarget(s) {
  const m = s.match(/(?:in\s+support(?:\s+of)?|in\s+supp\.?|i\/?s\/?o|iso)\b(.*)$/i);
  if (!m) return null;
  const tail = m[1].toLowerCase();
  if (/\breply\b/.test(tail))                       return "reply";
  if (/\bopposition\b|\bopp\.?\b/.test(tail) || isResponseToPetition(tail)) return "opposition";
  if (/\bex\s+parte\s+application\b/.test(tail))    return "exparte";
  if (/\brjn\b|\brequest\s+for\s+judicial\s+notice\b|\breq\.?\s+for\s+judicial\s+notice\b/.test(tail)) return "rjn";
  // MSJ/MSA are the ubiquitous shorthands for a summary-judgment/adjudication
  // motion ("COMPENDIUM OF EVIDENCE ISO MSJ").
  if (/\bmotion\b|\bmot\.?\b|\bmsj\b|\bmsa\b/.test(tail)) return "motion";
  if (/\bpetition\b|\bpet\.?\b/.test(tail))         return "petition";
  // Checked after motion so "ISO Demurrer and Motion to Strike" keeps its
  // established "ISO Mot." form; fires only for a demurrer-only support doc.
  if (/\bdemurrer\b/.test(tail))                    return "demurrer";
  return null;
}

// Self-titled procedural documents: the footer IS the name — no target, no
// response structure to parse. Each entry is [test-regex, canonical]. All are
// anchored to the head of the title (past an optional party possessive) except
// "Notice of Hearing on …", which OCR noise routinely buries mid-string.
const SELF_TITLED = [
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(?:amended\s+)?notice\s+of\s+errata\b/i, "Notice of Errata"],
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?errata\b/i, "Errata"],
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?notice\s+of\s+ruling\b/i, "Notice of Ruling"],
  [/^\s*notice\s+of\s+association\s+of\s+(?:counsel|attorneys?)\b/i, "Notice of Association of Counsel"],
  [/\bnotice\s+of\s+hearing\s+on\b/i, "Notice of Hearing"],
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?case\s+management\s+statement\b/i, "Case Management Statement"],
  [/^\s*certificate\s+of\s+mailing\b/i, "Certificate of Mailing"],
  [/^\s*certificate\s+of\s+electronic\s+service\b/i, "Certificate of Electronic Service"],
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?memorandum\s+of\s+costs\b/i, null],  // Summary/Worksheet resolved below
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?responses?\s+to\s+(?:an\s+)?order\s+to\s+show\s+cause\b/i, "Response to Order to Show Cause"],
  [/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?trial\s+brief\b/i, "Trial Brief"],
];

const RULES = [
  // 0. Self-titled procedural documents. Before everything else because their
  // titles freely mention other type keywords ("NOTICE OF ERRATA RE:
  // PLAINTIFF'S EVIDENCE IN OPPOSITION TO ... MOTION ..." is an errata notice,
  // not an Opposition — a footer shape that used to be the single biggest
  // source of spurious "Opposition" labels).
  {
    name: "self-titled",
    test(s) {
      for (const [re, canonical] of SELF_TITLED) {
        if (!re.test(s)) continue;
        if (canonical) return { canonical };
        // Memorandum of Costs: "(SUMMARY)" vs "(WORKSHEET)" variants.
        return {
          canonical: /\bworksheet\b/i.test(s)
            ? "Memorandum of Costs Worksheet"
            : "Memorandum of Costs Summary",
        };
      }
      // "GENERAL ORDER RE X" — keep the subject; a bare "General Order" label
      // would collide across the many standing orders courts issue.
      const go = s.match(/^\s*general\s+order\s+re:?\s+(.+)$/i);
      if (go) return { canonical: `General Order re ${titleCasePhrase(go[1])}` };
      return null;
    },
  },

  // 0.2. Response to evidentiary objections — the objecting party's opponent
  // defending its evidence. NOT an Objection (and must precede that rule: the
  // objection rule's lazy possessive would happily swallow "Defendant's
  // Response to Plaintiff's" and misfire on the "Objections" that follows).
  {
    name: "response-to-objections",
    test(s) {
      if (!/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(?:supplemental\s+)?responses?\s+to\b/i.test(s)) return null;
      if (!/\bobjections?\b/i.test(s)) return null;
      const evid =
        /\bevidentiary\s+objections?\b/i.test(s) ||
        /\bobjections?\s+to\s+(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?evidence\b/i.test(s);
      return { canonical: evid ? "Response to Evid. Objs." : "Response to Objs." };
    },
  },

  // 0.5. Objection — its own document type. Names the objection for what it is
  // and captures WHAT it objects to, so it never collapses to that thing (an
  // "Objection to Request for Judicial Notice" is "Obj. to RJN", not "RJN"; an
  // "Objection to Anderson Declaration" is "Obj. to Anderson Decl.", not
  // "Anderson Decl."). Must precede every rule for the objected-to type
  // (declaration, RJN, evidence, motion, demurrer, opposition, …). Allows a
  // leading party possessive — singular ("Defendant's") or plural
  // ("Defendants'") — and the "Evidentiary Objections" phrasing, which
  // objects to evidence by definition even when no "to …" clause follows
  // ("PLAINTIFF'S EVIDENTIARY OBJECTIONS ISO OPPOSITION TO MSJ" is an
  // objection to the movant's evidence, never an Opposition).
  {
    name: "objection",
    test(s) {
      if (!/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(?:evidentiary\s+)?objections?\b/i.test(s)) return null;
      let target = objectionTarget(s);
      if (!target && /\bevidentiary\s+objections?\b/i.test(s)) target = "Evidence";
      return { canonical: target ? `Obj. to ${target}` : "Objection" };
    },
  },

  // 1. Declaration ISO {Reply | Opposition | Motion | Petition}
  {
    name: "decl-iso",
    test(s) {
      if (!/\bdeclaration\b|\bdecl\.?\b/i.test(s)) return null;
      const iso = detectISOTarget(s);
      if (!iso) return null;
      const last = lastNameFromOf(s) || lastNameFromNameDecl(s);
      if (!last) return null;
      const suffix = {
        reply:      "Decl. ISO Reply",
        opposition: "Decl. ISO Opp.",
        motion:     "Decl. ISO Mot.",
        petition:   "Decl. ISO Pet.",
        exparte:    "Decl. ISO Ex Parte App.",
        rjn:        "Decl. ISO RJN",
        demurrer:   "Decl. ISO Demurrer",
      }[iso];
      return { canonical: `${last} ${suffix}` };
    },
  },

  // 2. Bare Declaration (no ISO clause)
  {
    name: "decl-bare",
    test(s) {
      if (!/\bdeclaration\b|\bdecl\.?\b/i.test(s)) return null;
      const last = lastNameFromOf(s) || lastNameFromNameDecl(s);
      if (!last) return null;
      return { canonical: `${last} Decl.` };
    },
  },

  // 2.2. Court orders. Must precede Reply/Opposition/Demurrer/Motion because an
  // order's title references the underlying motion ("[PROPOSED] ORDER RE …
  // MOTION"). Only fires when "order" is the document's own leading type.
  {
    name: "order",
    test(s) {
      if (!/^\s*(?:\[?\s*proposed\s*\]?\s*)?order\b/i.test(s)) return null;
      const proposed = /\bproposed\b/i.test(s) || /^\s*\[/.test(s);
      if (/\border\s+of\s+dismissal\b/i.test(s)) {
        return { canonical: proposed ? "Proposed Order" : "Order of Dismissal" };
      }
      return { canonical: proposed ? "Proposed Order" : "Order" };
    },
  },

  // 2.3. Proof of service. Precedes the motion/notice rules so a "PROOF OF
  // SERVICE RE NOTICE OF MOTION …" is named for what it is, not the motion.
  {
    name: "proof-of-service",
    test(s) {
      if (!/\bproof\s+of\s+service\b/i.test(s)) return null;
      return { canonical: "Proof of Service" };
    },
  },

  // 2.4. Request for dismissal (distinct from a request for judicial notice or
  // for entry of default judgment).
  {
    name: "request-for-dismissal",
    test(s) {
      if (!/\brequest\s+for\s+dismissal\b/i.test(s)) return null;
      return { canonical: "Request for Dismissal" };
    },
  },

  // 2.5. Request for Judicial Notice — a procedural support doc, like a
  // Declaration. Must come before Reply/Opposition/Motion/Demurrer
  // because an RJN ISO clause mentions those types but isn't them.
  //
  // Recognized forms (all collapse to "RJN"):
  //   "Request for Judicial Notice"
  //   "Req for Judicial Notice"   / "Req. for Judicial Notice"
  //   "RJN"
  //
  // Canonical:
  //   bare              → "RJN"
  //   "...ISO Opp..."   → "RJN ISO Opp."
  //   "...ISO Mot..."   → "RJN ISO Mot."
  //   (same suffix map as Declaration)
  //
  // Target captured for disambiguation: same deeper-target form as Reply's
  // "Opp. to Demurrer" / "Opp. to Mot." etc. — so two colliding RJNs ISO
  // Oppositions can be told apart by what their oppositions oppose.
  {
    name: "rjn",
    test(s) {
      const isRjn =
        /\brjn\b/i.test(s) ||
        /\brequest\s+for\s+judicial\s+notice\b/i.test(s) ||
        /\breq\.?\s+for\s+judicial\s+notice\b/i.test(s);
      if (!isRjn) return null;

      const iso = detectISOTarget(s);
      let canonical = "RJN";
      if (iso && iso !== "rjn") {
        // An RJN supports another doc, not another RJN. If detectISOTarget
        // returned "rjn" the footer is malformed; stay bare.
        const suffix = {
          reply:      "ISO Reply",
          opposition: "ISO Opp.",
          motion:     "ISO Mot.",
          petition:   "ISO Pet.",
          exparte:    "ISO Ex Parte App.",
          demurrer:   "ISO Demurrer",
        }[iso];
        canonical = `RJN ${suffix}`;
      }

      // Deeper target: when the RJN supports an Opposition, what does
      // the opposition oppose? Mirrors the Reply rule's logic.
      let target = null;
      const isoMatch = s.match(/(?:in\s+support(?:\s+of)?|in\s+supp\.?|i\/?s\/?o|iso)\b(.*)$/i);
      if (isoMatch) {
        const tail = isoMatch[1];
        // "ISO Opp. to {X}" or "ISO Opposition to {X}"
        const oppToX = /\b(?:opposition|opp\.?)\s+(?:to|of)\s+(.+)$/i.exec(tail);
        if (oppToX) {
          const deepest = oppToX[1];
          if (/\bdemurrer\b/i.test(deepest))                    target = "Opp. to Demurrer";
          else if (/\bex\s+parte\s+application\b/i.test(deepest)) target = "Opp. to Ex Parte App.";
          else if (/\bpetition\b/i.test(deepest))               target = "Opp. to Pet.";
          else if (/\bmotion\b/i.test(deepest))                 target = "Opp. to Mot.";
          else                                                  target = "Opp.";
        }
      }

      return { canonical, target };
    },
  },

  // 2.7. Separate Statement — a procedural support doc that accompanies
  // a Motion for Summary Judgment (and similar discovery motions),
  // listing material facts. Several forms (most-specific first):
  //
  //   "...Separate Statement of Additional [...] Material Facts"   → AUMF
  //   "...Separate Statement in Opposition..."                     → UMF
  //   "Response(s) to ... Separate Statement of UMF"               → UMF
  //   "Separate Statement in Reply…"                               → Reply Separate Statement
  //   bare "Separate Statement"                                    → Separate Statement
  //
  // AUMF (Statement of Additional Undisputed Material Facts) is what the
  // opposing party files to introduce new facts. The "Additional" anchor
  // distinguishes it from a plain responsive UMF.
  //
  // UMF covers both phrasings of the responsive document: "Separate
  // Statement in Opposition to MSJ" (the opposing party's responsive
  // statement, addressing each of the moving party's facts) and
  // "Response(s) to [Party's] Separate Statement of UMF" (the same
  // document under a different name convention). They're functionally
  // identical so both collapse to UMF.
  //
  // The moving party's ORIGINAL filing — "Separate Statement of
  // Undisputed Material Facts in Support of MSJ" with no "in Opposition"
  // or "Response to" anchor — stays as bare "Separate Statement"
  // (per user preference: only responsive ones get short forms).
  //
  // Must precede Reply/Opposition/Motion in rule order because the
  // footer contains those keywords but the doc is none of them.
  {
    name: "separate-statement",
    test(s) {
      if (!/\bseparate\s+statement\b/i.test(s)) return null;

      // AUMF: "Separate Statement of [...] Additional [...] Material Facts".
      // The "Additional" word must appear inside the SS-of-Material-Facts
      // phrase, not anywhere in the footer — otherwise unrelated mentions
      // of "additional" elsewhere would trip the rule. Checked first
      // because AUMF footers often also contain "in Opposition" /
      // "in Support of Opposition" which would otherwise match UMF.
      if (/\bseparate\s+statement\s+of\s+[a-z\s]*\badditional\b[a-z\s]*\bmaterial\s+facts\b/i.test(s)) {
        return { canonical: "AUMF" };
      }

      // UMF: "Separate Statement in Opposition" (the standard responsive
      // form; "of [Disputed] [Material] Facts" may intervene) or "Response(s)
      // to ... Separate Statement of UMF" (the same document under a
      // different name convention). Both produce UMF.
      //
      // But the "Response to UMF" check must NOT swallow the reply-stage
      // document: when the MOVING party responds to the opposition's separate
      // statement ("GM'S RESPONSE TO PLAINTIFF'S SEPARATE STATEMENT OF
      // DISPUTED MATERIAL FACTS ISO OPPOSITION ..."), that's a Reply Separate
      // Statement. The referenced statement tells the two apart: "undisputed
      // material facts" is the movant's original; "disputed facts" / "in
      // opposition" is the opposition's responsive statement.
      if (/\bresponses?\s+to\b[\s\S]*\bseparate\s+statement\s+of\s+[a-z\s]*\bundisputed\s+material\s+facts\b/i.test(s)) {
        return { canonical: "UMF" };
      }
      if (/\b(?:reply|responses?)\s+to\b[\s\S]*\bseparate\s+statement\b/i.test(s) &&
          (/\bdisputed\b/i.test(s) || /\bin\s+opposition\b/i.test(s))) {
        return { canonical: "Reply Separate Statement" };
      }
      if (/\bseparate\s+statement\s+(?:of\s+[a-z\s]*\bfacts\s+)?in\s+opposition\b/i.test(s)) {
        return { canonical: "UMF" };
      }

      // Reply variant (still has its own canonical).
      if (/\bseparate\s+statement\s+in\s+reply\b/i.test(s)) {
        return { canonical: "Reply Separate Statement" };
      }

      // Bare "Separate Statement" (the moving party's original).
      return { canonical: "Separate Statement" };
    },
  },

  // 2.9. Evidence (a/k/a Compendium of Evidence) filed in support of a motion or
  // opposition — its own document type, NOT the opposition/motion it supports.
  // Mirrors the RJN rule's ISO-suffix handling. Must precede Reply/Opposition/
  // Motion because "Evidence in Support of Opposition" contains those words.
  {
    name: "evidence",
    test(s) {
      if (!/\bevidence\b/i.test(s) && !/\bcompendium\s+of\s+exhibits\b/i.test(s)) return null;
      // Only when evidence is the document's own type: it leads the title
      // (optionally "[party's] Compendium of Evidence" — a "Compendium of
      // Exhibits" is the same animal under another name), or it's the thing
      // being submitted "in support of" something.
      const leads = /^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(?:compendium\s+of\s+)?(?:evidence|exhibits)\b/i.test(s)
                 || /\b(?:evidence|exhibits)\s+in\s+support\b/i.test(s);
      if (!leads) return null;
      // "Evidence in Opposition to [Motion]" carries no ISO connector but is
      // the same thing as "Evidence ISO Opp." — evidence submitted with the
      // opposition. Recognizing it keeps it distinct from the Opposition
      // brief itself.
      const iso = detectISOTarget(s) ||
        (/\b(?:evidence|exhibits)\s+in\s+opposition\b/i.test(s) ? "opposition" : null);
      const suffix = iso && {
        reply:      "ISO Reply",
        opposition: "ISO Opp.",
        motion:     "ISO Mot.",
        petition:   "ISO Pet.",
        exparte:    "ISO Ex Parte App.",
        demurrer:   "ISO Demurrer",
      }[iso];
      return { canonical: suffix ? `Evidence ${suffix}` : "Evidence" };
    },
  },

  // 2.95. Notice of Non-Opposition — announces that nobody opposed a motion.
  // Contains the word "opposition" (and usually "motion"), but is neither;
  // must precede both rules.
  {
    name: "non-opposition",
    test(s) {
      if (!/\bnotice\s+of\s+(?:non[\s-]*opposition|no\s+opposition)\b/i.test(s)) return null;
      return { canonical: "Notice of Non-Opposition" };
    },
  },

  // 3. Reply — must precede Opposition since Reply contains "Opposition to ...".
  {
    name: "reply",
    test(s) {
      if (!/\breply\b/i.test(s)) return null;
      // What's after "reply to / in support of"? That's what's being replied to.
      const afterReply = /\breply\s+(?:to|in\s+support(?:\s+of)?|in\s+supp\.?|i\/?s\/?o|iso)\s+(.+)$/i.exec(s);
      if (!afterReply) return { canonical: "Reply", target: null };
      const inner = afterReply[1];

      // Most common: "Reply to [Party's] Opposition to [Motion/Petition/Demurrer/Ex Parte App]"
      const oppInner = /\b(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?opposition\s+(?:to|of)\s+(.+)$/i.exec(inner)
        || (isResponseToPetition(inner) && /\bresponses?\s+to\s+(.+)$/i.exec(inner));
      if (oppInner) {
        const deepest = oppInner[1];
        // Order: demurrer/ex-parte are specific; motion last.
        if (/\bdemurrer\b/i.test(deepest))                    return { canonical: "Reply", target: "Opp. to Demurrer" };
        if (/\bex\s+parte\s+application\b/i.test(deepest))    return { canonical: "Reply", target: "Opp. to Ex Parte App." };
        if (/\bpetition\b/i.test(deepest))                    return { canonical: "Reply", target: "Opp. to Pet." };
        if (/\bmotion\b/i.test(deepest))                      return { canonical: "Reply", target: "Opp. to Mot." };
        return { canonical: "Reply", target: "Opp." };
      }

      // Direct: "Reply in support of Motion to X" (no opposition layer).
      if (/\bdemurrer\b/i.test(inner))                 return { canonical: "Reply", target: "Demurrer" };
      if (/\bex\s+parte\s+application\b/i.test(inner)) return { canonical: "Reply", target: "Ex Parte App." };
      if (/\bpetition\b/i.test(inner))                 return { canonical: "Reply", target: "Pet." };
      if (/\bmotion\b/i.test(inner))                   return { canonical: "Reply", target: "Mot." };
      return { canonical: "Reply", target: null };
    },
  },

  // 4. Opposition (with target = what's opposed)
  {
    name: "opposition",
    test(s) {
      if (isResponseToPetition(s) && !/\bopposition\b/i.test(s)) return { canonical: "Opposition", target: "Pet." };
      if (!/\bopposition\b/i.test(s)) return null;
      // "Opposition to [Party's] [Motion/Petition/Demurrer/Ex Parte App]" —
      // allow the intervening party possessive.
      const m = /\bopposition\s+(?:to|of)\s+(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(.+)$/i.exec(s);
      let target = null;
      if (m) {
        const inner = m[1];
        // Order matters: check ex parte BEFORE motion/petition because
        // "ex parte application" doesn't contain the word "motion" but
        // an "ex parte motion" does. Demurrer is unique and goes first.
        if (/\bdemurrer\b/i.test(inner))           target = "Demurrer";
        else if (/\bex\s+parte\s+application\b/i.test(inner)) target = "Ex Parte App.";
        else if (/\bpetition\b/i.test(inner))      target = "Pet.";
        else if (/\bmotion\b|\bmsj\b|\bmsa\b/i.test(inner)) target = "Mot.";
      }
      return { canonical: "Opposition", target };
    },
  },

  // 5. Demurrer (covers "Notice of Demurrer and Demurrer" wrapper).
  // Target captures "to [Party's] [N] Amended Complaint" or "to [Party's] SAC/FAC/TAC/Answer".
  {
    name: "demurrer",
    test(s) {
      if (!/\bdemurrer\b/i.test(s)) return null;
      let target = null;
      let tm = s.match(
        /\bto\s+(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(?:the\s+)?(first|second|third|1st|2nd|3rd)\s+amended\s+(cross-?\s?)?complaint\b/i
      );
      if (tm) {
        const ord = tm[1].toLowerCase();
        target = (ord === "first" || ord === "1st") ? "FAC"
               : (ord === "second" || ord === "2nd") ? "SAC"
               : "TAC";
        // "…to Second Amended CROSS-Complaint" → SACC, not SAC.
        if (tm[2]) target += "C";
      } else {
        tm = s.match(/\bto\s+(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(sacc|facc|tacc|sac|fac|tac|answer)\b/i);
        if (tm) {
          target = tm[1].toUpperCase() === "ANSWER" ? "Answer" : tm[1].toUpperCase();
        }
      }
      return { canonical: "Demurrer", target };
    },
  },

  // 6. Bare Notice of Motion (the "and Motion ..." form was collapsed in step 4).
  // Must come BEFORE the Motion rule, otherwise "Notice of Motion for Summary
  // Judgment" matches the Motion rule on the "motion for" substring inside.
  // Captures target = which motion this notice is for.
  {
    name: "notice-of-motion",
    test(s) {
      if (!/\bnotice\s+of\s+motion\b/i.test(s)) return null;
      let target = null;
      const toM  = s.match(/\bnotice\s+of\s+motion\s+to\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/i);
      const forM = s.match(/\bnotice\s+of\s+motion\s+for\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/i);
      if (toM)       target = "Mot. to "  + titleCasePhrase(trimTrailingConnectors(toM[1].trim()));
      else if (forM) target = "Mot. for " + titleCasePhrase(trimTrailingConnectors(forM[1].trim()));
      // A "Notice of Motion" IS the motion for naming purposes — the filed
      // document is the notice+motion. (Confirmed across the naming history:
      // every "Notice of Motion …" the user kept was named "Motion".)
      return { canonical: "Motion", target };
    },
  },

  // 7. Ex Parte Application — must precede Motion because "ex parte
  // application for X" / "to X" structurally overlaps with Motion forms.
  // Like Motion, all variants collapse to "Ex Parte Application"; the
  // "to X"/"for X" form is captured as target for disambiguation only.
  {
    name: "ex-parte",
    test(s) {
      if (!/\bex\s+parte\s+application\b/i.test(s)) return null;
      let target = null;
      // "ex parte application to/for X" with the same target-capture
      // strategy as Motion. The LAST occurrence in the string wins.
      const toMs  = [...s.matchAll(/\bex\s+parte\s+application\s+to\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/gi)];
      const forMs = [...s.matchAll(/\bex\s+parte\s+application\s+for\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/gi)];
      const all = [...toMs.map(m => ({ m, kind: "to" })), ...forMs.map(m => ({ m, kind: "for" }))];
      all.sort((a, b) => b.m.index - a.m.index);
      if (all.length) {
        const winner = all[0];
        target = (winner.kind === "to" ? "Ex Parte App. to " : "Ex Parte App. for ")
               + titleCasePhrase(trimTrailingConnectors(winner.m[1].trim()));
      }
      return { canonical: "Ex Parte Application", target };
    },
  },

  // 8. Motion — collapses to bare "Motion". Target = "Mot. to X" / "Mot. for X"
  // for disambiguation. Uses the LAST "motion to/for X" in the string because
  // the doc's own type usually comes after wrapper noise.
  {
    name: "motion",
    test(s) {
      if (!/\bmotion\b/i.test(s)) return null;
      const toMs  = [...s.matchAll(/\bmotion\s+to\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/gi)];
      const forMs = [...s.matchAll(/\bmotion\s+for\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/gi)];
      const all = [...toMs.map(m => ({ m, kind: "to" })), ...forMs.map(m => ({ m, kind: "for" }))];
      all.sort((a, b) => b.m.index - a.m.index);
      let target = null;
      if (all.length) {
        const winner = all[0];
        target = (winner.kind === "to" ? "Mot. to " : "Mot. for ")
               + titleCasePhrase(trimTrailingConnectors(winner.m[1].trim()));
      }
      return { canonical: "Motion", target };
    },
  },

  // 8. Petition — parallels Motion.
  {
    name: "petition",
    test(s) {
      if (!/\bpetition\b/i.test(s)) return null;
      const toMs  = [...s.matchAll(/\bpetition\s+to\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/gi)];
      const forMs = [...s.matchAll(/\bpetition\s+for\s+([a-z][a-z\s']+?)(?:\s+in\b|\s*[,.;]|\s*$)/gi)];
      const all = [...toMs.map(m => ({ m, kind: "to" })), ...forMs.map(m => ({ m, kind: "for" }))];
      all.sort((a, b) => b.m.index - a.m.index);
      let target = null;
      if (all.length) {
        const winner = all[0];
        target = (winner.kind === "to" ? "Pet. to " : "Pet. for ")
               + titleCasePhrase(trimTrailingConnectors(winner.m[1].trim()));
      }
      return { canonical: "Petition", target };
    },
  },

  // 8.7. Answer — "ANSWER TO COMPLAINT" is the answer, not the complaint it
  // responds to. Must precede the Complaint catchall.
  {
    name: "answer",
    test(s) {
      if (!/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?(?:verified\s+|amended\s+)*answer\b/i.test(s)) return null;
      return { canonical: "Answer" };
    },
  },

  // 8.8. Cross-complaints — their own pleading, never the Complaint. Amended
  // ones get the standard California acronyms (FACC/SACC/TACC), paralleling
  // FAC/SAC/TAC below. Must precede both amended-complaint (whose regex
  // doesn't see the "cross-" in between) and the Complaint catchall.
  {
    name: "cross-complaint",
    test(s) {
      if (!/\bcross-?\s?complaint\b/i.test(s)) return null;
      if (/\b(?:third|3rd)\s+amended\s+cross-?\s?complaint\b/i.test(s))  return { canonical: "TACC" };
      if (/\b(?:second|2nd)\s+amended\s+cross-?\s?complaint\b/i.test(s)) return { canonical: "SACC" };
      if (/\b(?:first|1st)\s+amended\s+cross-?\s?complaint\b/i.test(s))  return { canonical: "FACC" };
      return { canonical: "Cross-Complaint" };
    },
  },

  // 9. Amended complaints — FAC/SAC/TAC are their own canonical name.
  // Must come before the bare Complaint rule.
  {
    name: "amended-complaint",
    test(s) {
      if (/\b(?:third|3rd)\s+amended\s+complaint\b/i.test(s))  return { canonical: "TAC" };
      if (/\b(?:second|2nd)\s+amended\s+complaint\b/i.test(s)) return { canonical: "SAC" };
      if (/\b(?:first|1st)\s+amended\s+complaint\b/i.test(s))  return { canonical: "FAC" };
      return null;
    },
  },

  // 9.5. Amendment to a complaint (e.g. correcting a fictitious/incorrect name)
  // is NOT the complaint itself — must precede the Complaint catchall.
  {
    name: "amendment-to-complaint",
    test(s) {
      if (!/\bamendment\s+to\s+(?:the\s+)?complaint\b/i.test(s)) return null;
      return { canonical: "Amendment to Complaint" };
    },
  },

  // 10. Complaint (catchall — runs after FAC/SAC/TAC).
  {
    name: "complaint",
    test(s) {
      if (!/\bcomplaint\b/i.test(s)) return null;
      return { canonical: "Complaint" };
    },
  },

  // 11. Bare Memorandum of Points and Authorities. Last on purpose: an MPA
  // "ISO Motion" or "in Opposition to X" already resolved to Motion/Opposition
  // via the earlier rules; only a title that names nothing else lands here.
  {
    name: "mpa",
    test(s) {
      if (!/\bmemorandum\s+of\s+points\s+(?:and|&)\s+authorities\b/i.test(s)) return null;
      return { canonical: "Memorandum of Points and Authorities" };
    },
  },
];

// === main extractor ===

export function extractTitle(raw) {
  const result = {
    canonical: null,
    target: null,
    party: null,          // case-caption party ("Hopkins" from "X v. Y")
    partyLabel: null,     // filing-party role/label ("Plaintiff", "Receiver", "Creditco")
    partyName: null,      // named filer behind a role ("Jordan Avery" from "Plaintiff Jordan Avery's")
    raw: raw || "",
  };
  if (!raw) return result;

  let s = normalize(raw);
  // Drop a declaration that trails a semicolon — it's a supporting document,
  // not the primary one this filing should be named after. Done before sRaw is
  // captured so the "recover a Decl." insurance below doesn't re-introduce it.
  s = stripSupportingDeclaration(s);
  const sRaw = s;  // for the post-match insurance check

  // 2. Caption party (and strip the tail).
  const cap = capturePartyFromCaptionTail(s);
  s = cap.stripped;
  result.party = cap.party;

  // 3. Case-number / damages-blob noise.
  s = stripCaseNumberNoise(s);

  // 4. Collapse "Notice of Motion and Motion ..." prefix.
  s = stripNoticeOfMotionAndMotion(s);

  // 4.5 Capture filing-party label from the head of the string. Done
  // non-destructively — the type rules anchor on document-type keywords
  // and don't care about the leading possessive, so we leave it in place.
  const pl = capturePartyLabel(s);
  if (pl) {
    result.partyLabel = pl.label;
    result.partyName = pl.name;
  }

  // 5. Walk type rules.
  let matched = null;
  for (const rule of RULES) {
    const r = rule.test(s);
    if (r) { matched = r; break; }
  }
  if (matched) {
    result.canonical = matched.canonical;
    if (matched.target) result.target = matched.target;
  }

  // Insurance: if input contained DECLARATION/DECL. but we matched a
  // non-declaration rule, the declaration rules' name regex must have
  // failed. Recover a bare "{Last} Decl." rather than mislabeling.
  if (
    result.canonical &&
    !/\bDecl\.?/.test(result.canonical) &&
    /\b(?:declaration|decl\.?)\b/i.test(sRaw)
  ) {
    const last = lastNameFromOf(sRaw) || lastNameFromNameDecl(sRaw);
    if (last) {
      result.canonical = `${last} Decl.`;
      result.target = null;
    }
  }

  return result;
}

// === citation short form ===
//
// A name that LEADS with "Opposition" is one whatever it opposes (owner,
// 2026-12-31: "it should abbreviate Opposition as Opp. when I use copy with
// citations"): "Opposition to RJN", "Opposition to Motion to Exclude
// Evidence". Another paper's word before it ("Notice of Opposition", "Doe
// Decl. ISO Opp.") or behind it ("Opposition Evidence",
// "Opposition - Doe Decl.") is that paper.
const OPP_WORD_RE = /\b(?:oppositions?|opp(?:os?|'?n|’n)?s?)(?![a-z'’])\.?/i;
const OTHER_PAPER_RE = /\b(?:decl|declarations?|affidavit|rjn|request|objs?|objections?|statement|umf|aumf|evidence|compendium|appendix|exhibits?|ex|reply|notice|proof|order|ruling|response|iso|support)\b/i;
export function leadsWithOpposition(name) {
  const s = String(name || "").replace(/_+/g, " ");
  const m = OPP_WORD_RE.exec(s);
  if (!m || OTHER_PAPER_RE.test(s.slice(0, m.index))) return false;
  const rest = s.slice(m.index + m[0].length);
  return /^\s*(?:to|re|and|&)\b/i.test(rest) || !OTHER_PAPER_RE.test(rest);
}

// Turn a resolved display name (what the toolbar/tab shows — e.g. "Motion",
// "Opposition to Demurrer", "Doe Decl. ISO Opp.", "Pacific Insurance's
// Demurrer", "FAC", "Hopkins Complaint") into the abbreviated form a lawyer
// would use in a record citation's signal parenthetical:
//
//   "Motion"                → "Mot."
//   "Opposition to Demurrer"→ "Opp."
//   "Doe Decl. ISO Opp."    → "Doe Decl."   (declarant kept, ISO clause dropped)
//   "FAC"                   → "FAC"
//   "Hopkins Complaint"     → "Compl."
//
// The party qualifier is intentionally dropped for most types (a single-motion
// record cites just "Mot."), but a declaration IS named after its declarant, so
// that name is preserved. Order matters: the checks resolve the PRIMARY document
// type first, before any inner reference (a Reply's name mentions the Opposition
// it answers; an Objection's name mentions the Declaration it targets).
export function citationShortForm(name) {
  const s = (name || "").trim();
  if (!s) return "Doc.";
  if (leadsWithOpposition(s)) return "Opp.";

  // Response to (evidentiary) objections — before the Objection check, whose
  // keywords its display name contains.
  if (/^\s*(?:[a-z][a-z\s.'&,-]+?(?:'s|s')\s+)?responses?\s+to\b/i.test(s) &&
      /\bobjs?\.|\bobjections?\b/i.test(s)) {
    return "Resp. to Objs.";
  }
  if (/\bresponse\s+to\s+order\s+to\s+show\s+cause\b/i.test(s)) return "Resp. to OSC";

  // Objection — its display form is "Obj. to {target}" (or "Objection to …"),
  // which may contain another type word (Decl., RJN, Evidence), so it must be
  // caught before those rules.
  if (/\bobjections?\b/i.test(s) || /^\s*obj\.\s/i.test(s)) return "Obj.";

  // Short procedural notice ("Notice of Ruling", "Notice of Opposition"): the
  // document IS the notice. (A "Notice of Motion" has already collapsed to
  // "Motion" upstream, so it never reaches here.)
  if (/^\s*notice\s+of\b/i.test(s)) return "Notice";

  // Declaration — "{Last} Decl." / "{Last} Decl. ISO …". Keep the declarant and
  // drop the ISO suffix; that named short cite ("Doe Decl.") is the whole point.
  const decl = s.match(/([A-Z][A-Za-z'’.\-]*)\s+Decl\b\.?/);
  if (decl) return `${decl[1]} Decl.`;

  // Amended complaints (and cross-complaints) keep their acronym.
  const amended = s.match(/^\s*(FACC|SACC|TACC|FAC|SAC|TAC)\b/);
  if (amended) return amended[1];

  // Cross-complaints — before the plain Complaint check, whose keyword their
  // name contains.
  if (/\bcross-?complaint\b/i.test(s)) return "Cross-Compl.";

  // Separate-statement family.
  if (/^\s*AUMF\b/.test(s)) return "AUMF";
  if (/^\s*UMF\b/.test(s)) return "UMF";
  if (/\bseparate\s+statement\b/i.test(s)) return "Sep. Stmt.";

  // Request for judicial notice.
  if (/\bRJN\b/.test(s) || /\brequest\s+for\s+judicial\s+notice\b/i.test(s)) return "RJN";

  // Evidence (a/k/a Compendium of Evidence) — before Reply/Opposition, whose
  // words appear in "Evidence ISO Opp.".
  if (/\bevidence\b/i.test(s)) return "Evid.";

  // Reply before Opposition (a Reply's name names the Opposition it answers).
  if (/\breply\b/i.test(s)) return "Reply";
  if (/\bopposition\b|\bopp\.?\b/i.test(s) || isResponseToPetition(s)) return "Opp.";

  if (/\bdemurrer\b/i.test(s)) return "Demurrer";
  if (/\bex\s+parte\b/i.test(s)) return "Ex Parte App.";

  // Motion — display collapses "Notice of Motion" and "Mot. to X" to a Motion.
  if (/\bmotion\b|\bmot\.?\b/i.test(s)) return "Mot.";
  if (/\bpetition\b|\bpet\.?\b/i.test(s)) return "Pet.";

  if (/\bamendment\s+to\s+(?:the\s+)?complaint\b/i.test(s)) return "Am. to Compl.";
  if (/\bcomplaint\b/i.test(s)) return "Compl.";
  if (/\banswer\b/i.test(s)) return "Answer";
  if (/\bproof\s+of\s+service\b/i.test(s)) return "POS";
  if (/\brequest\s+for\s+dismissal\b/i.test(s)) return "Req. for Dismissal";
  if (/\bmemorandum\s+of\s+points\s+(?:and|&)\s+authorities\b/i.test(s)) return "MPA";
  if (/\btrial\s+brief\b/i.test(s)) return "Trial Br.";
  if (/\border\b/i.test(s)) return "Order";

  // Nothing recognized — the name is already concise, so cite it verbatim.
  return s;
}

// === part / volume designators ===
//
// Multi-volume filings (evidence appendices, compendia, multi-part motions)
// print their designator in the caption or footer: "VOLUME 1 OF 3", "Vol. II",
// "PART TWO". Two volumes of the same filing share type, target, AND party, so
// the disambiguation ladder can't tell them apart — the designator can, and it
// also belongs in the download filename so the saved files stay distinct.

const _WORD_NUMS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

// Strict small-roman parser (I..XXXIX). Returns null for anything malformed
// ("IIX") so a stray letter run can't read as a number.
function romanToInt(s) {
  const vals = { i: 1, v: 5, x: 10, l: 50 };
  const up = s.toLowerCase();
  let total = 0, prev = 0;
  for (let i = up.length - 1; i >= 0; i--) {
    const v = vals[up[i]];
    if (!v) return null;
    if (v < prev) total -= v; else { total += v; prev = v; }
  }
  if (total < 1 || total > 39) return null;
  // Round-trip check rejects non-canonical forms like "IIX" or "VV".
  const canon = (n) => {
    const table = [[10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
    let out = "";
    for (const [v, sym] of table) while (n >= v) { out += sym; n -= v; }
    return out;
  };
  return canon(total) === up ? total : null;
}

// Find a part/volume designator in caption or footer text. Returns the
// normalized short form ("Vol. 2", "Part 1") or null. The number may be
// arabic, roman ("II"), or a word ("TWO"); an optional "of N" tail is
// accepted and ignored. "Part"/"Pt." require the number immediately after
// (bar an optional "No.") so prose like "granted in part" never matches.
export function extractPartVolume(raw) {
  if (!raw) return null;
  const re = /\b(vol(?:ume)?s?|pt|part)\s*\.?\s*(?:no\.?\s*)?(\d{1,3}|[ivxl]{1,7}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi;
  let m;
  while ((m = re.exec(String(raw))) !== null) {
    const numTok = m[2].toLowerCase();
    let n;
    if (/^\d+$/.test(numTok)) n = parseInt(numTok, 10);
    else if (_WORD_NUMS[numTok] != null) n = _WORD_NUMS[numTok];
    else n = romanToInt(numTok);
    if (n == null || n < 1) continue;
    const label = /^p/i.test(m[1]) ? "Part" : "Vol.";
    return `${label} ${n}`;
  }
  return null;
}

// Append a part/volume designator to a display name, refusing to double-append
// when the name already ends with it (the designator can arrive via more than
// one path: disambiguate() output, the footer displayName, a re-opened file
// whose source name kept the suffix).
export function appendPartVol(name, partVol) {
  if (!name) return name || "";
  if (!partVol) return name;
  const esc = partVol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(?:^|\\s)${esc}$`).test(name)) return name;
  return `${name} ${partVol}`;
}

// === disambiguation ===
//
// Input:  entries — each { id, canonical, target, party, partyLabel }
//   canonical:  bare document type ("Opposition", "Demurrer", ...)
//   target:     what the doc is responding to ("Mot.", "Demurrer", "SAC", ...)
//   party:      case-caption plaintiff ("Hopkins") — Complaint disambiguator
//   partyLabel: filing-party label ("Receiver", "Pacific Insurance", "Plaintiff")
//
// Output: Map<id, displayName>
//
// Unique canonicals stay bare. For colliding groups, the algorithm walks
// a ladder from cheapest qualifier to most-detailed, stopping when the
// group is fully unique:
//
//   Level 1: target only           → "Demurrer to SAC" / "Opposition to Demurrer"
//   Level 2: partyLabel only       → "Receiver's Opposition" / "Plaintiff's Demurrer"
//   Level 3: target + partyLabel   → "Receiver's Opposition to Ex Parte App."
//   Level 4: partyName only        → "Jordan Avery's Opposition" (multiple
//            same-role filers — two plaintiffs — need their names)
//   Level 5: target + partyName    → "Jordan Avery's Opposition to Mot."
//
// Levels 4–5 use the named filer captured behind a role possessive
// ("Plaintiff Jordan Avery's …"); entries without one fall back to their
// partyLabel at those levels.
//
// An entry with neither target nor partyLabel stays bare at every level
// (no info to add). If two such entries collide, they remain visually
// identical — there's no synthetic suffix and the user must rename manually.
//
// Declarations and FAC/SAC/TAC have their own disambiguation already
// baked into their canonical names (last name + ISO suffix; ordinal
// prefix); they stay as-is.
//
// Complaints use a different model: the case-caption party (from the
// "X v. Y" tail) is the natural disambiguator, not the filing-party
// label. Most Complaints are filed by "Plaintiff" with no name, which
// makes partyLabel useless, but the case caption is reliable.

const TYPES_WITH_LADDER = new Set([
  "Demurrer", "Motion", "Petition", "Notice of Motion",
  "Opposition", "Reply", "Ex Parte Application",
  "Separate Statement", "Reply Separate Statement",
  "AUMF", "UMF",
  "Answer", "Cross-Complaint", "Trial Brief",
  "Notice of Non-Opposition", "Notice of Errata", "Errata",
  "Response to Evid. Objs.", "Response to Objs.",
  "Response to Order to Show Cause",
  "Memorandum of Points and Authorities",
]);

// True if this canonical participates in the iterative disambiguation
// ladder. RJN variants (e.g. "RJN ISO Opp.") aren't enumerated above
// because the suffix varies with the supported doc type — but they all
// follow the ladder.
function hasLadder(canonical) {
  if (TYPES_WITH_LADDER.has(canonical)) return true;
  if (canonical === "RJN") return true;
  if (canonical.startsWith("RJN ISO ")) return true;
  if (canonical === "Objection" || canonical.startsWith("Obj. to ")) return true;
  if (canonical === "Evidence" || canonical.startsWith("Evidence ISO ")) return true;
  return false;
}

// Format an entry given a level + a type. Returns the display name string.
function formatAtLevel(e, level) {
  const c = e.canonical;
  // Levels 4-5 qualify by the named filer; entries without one keep their role
  // label so a named plaintiff can still separate from an unnamed one.
  const nameLbl = e.partyName || e.partyLabel;
  switch (level) {
    case 0: // bare canonical
      return c;
    case 1: // target only
      return formatWithTarget(c, e.target) || c;
    case 2: // partyLabel only
      return e.partyLabel ? `${possessive(e.partyLabel)} ${c}` : c;
    case 3: // target + partyLabel
      {
        const withT = formatWithTarget(c, e.target);
        if (withT && e.partyLabel) return `${possessive(e.partyLabel)} ${withT}`;
        if (withT) return withT;
        if (e.partyLabel) return `${possessive(e.partyLabel)} ${c}`;
        return c;
      }
    case 4: // partyName only
      return nameLbl ? `${possessive(nameLbl)} ${c}` : c;
    case 5: // target + partyName
      {
        const withT = formatWithTarget(c, e.target);
        if (withT && nameLbl) return `${possessive(nameLbl)} ${withT}`;
        if (withT) return withT;
        if (nameLbl) return `${possessive(nameLbl)} ${c}`;
        return c;
      }
  }
  return c;
}

// Type-specific "{canonical} + {target}" formatting. Returns null when
// the target isn't usable for this type.
function formatWithTarget(canonical, target) {
  if (!target) return null;
  switch (canonical) {
    case "Demurrer":          return `Demurrer to ${target}`;
    case "Opposition":        return `Opposition to ${target}`;
    case "Reply":             return `Reply to ${target}`;
    case "Notice of Motion":  return `Notice of ${target}`;
    case "Motion":            return target;  // target already starts with "Mot."
    case "Petition":          return target;  // target already starts with "Pet."
    case "Ex Parte Application": return target;  // already starts with "Ex Parte App."
  }
  // RJN variants: target is the deeper "Opp. to X" form. Append it to
  // the canonical so "RJN ISO Opp." becomes "RJN ISO Opp. to Demurrer".
  if (canonical === "RJN" || canonical.startsWith("RJN ISO ")) {
    // Strip a trailing period before appending, then re-add for tidiness.
    const base = canonical.replace(/\.$/, "");
    return `${base} to ${target.replace(/^Opp\.\s+to\s+/, "")}`;
  }
  return null;
}

// Possessive form. "Receiver" → "Receiver's"; "Pacific Insurance" → "Pacific Insurance's";
// "James" → "James's"; "Jones" → "Jones's" (CMS style — we don't try to
// detect "ends in s" and switch to bare apostrophe for NAMES). Plural role
// labels are the exception: "Defendants" → "Defendants'", never "Defendants's".
function possessive(s) {
  if (/(?:^|\s|-)(?:plaintiffs|defendants|petitioners|respondents|complainants|claimants|intervenors)$/i.test(s)) {
    return `${s}'`;
  }
  return `${s}'s`;
}

export function disambiguate(entries) {
  const out = new Map();
  const groups = new Map();
  for (const e of entries) {
    if (!e.canonical) { out.set(e.id, ""); continue; }
    if (!groups.has(e.canonical)) groups.set(e.canonical, []);
    groups.get(e.canonical).push(e);
  }

  for (const [canonical, group] of groups) {
    // A document's own part/volume designator is always part of its name —
    // "Evidence ISO Opp. Vol. 2" is that document's identity, colliding or not,
    // so the name (and the downloaded file) never changes when a sibling tab
    // opens or closes.
    if (group.length === 1) {
      out.set(group[0].id, appendPartVol(canonical, group[0].partVol));
      continue;
    }

    // Part/volume first: two volumes of the same filing share type, target,
    // AND party — the ladder can't tell them apart, but "Vol. 1"/"Vol. 2" can.
    const pvNames = group.map((e) => appendPartVol(canonical, e.partVol));
    if (group.some((e) => e.partVol) && new Set(pvNames).size === pvNames.length) {
      group.forEach((e, i) => out.set(e.id, pvNames[i]));
      continue;
    }

    // Special cases that don't use the ladder.
    if (/\bDecl\.?\b/.test(canonical) ||
        ["FAC", "SAC", "TAC", "FACC", "SACC", "TACC"].includes(canonical)) {
      for (const e of group) out.set(e.id, appendPartVol(canonical, e.partVol));
      continue;
    }
    if (canonical === "Complaint") {
      for (const e of group) {
        out.set(e.id, appendPartVol(e.party ? `${e.party} Complaint` : "Complaint", e.partVol));
      }
      continue;
    }

    if (!hasLadder(canonical)) {
      // No known disambiguator — leave bare.
      for (const e of group) out.set(e.id, appendPartVol(canonical, e.partVol));
      continue;
    }

    // Walk the ladder. At each level, format every entry; if the result
    // is unique across the group, commit. Otherwise advance to the next
    // level. Level 0 (bare) is skipped — we're here because the group
    // collides on the bare form. Levels 4-5 swap the role label for the
    // named filer, separating multiple same-role parties (two plaintiffs).
    let chosenLevel = 5;  // fallback if nothing makes it unique
    for (let level = 1; level <= 5; level++) {
      const names = group.map(e => formatAtLevel(e, level));
      if (new Set(names).size === names.length) {
        chosenLevel = level;
        break;
      }
    }
    for (const e of group) {
      out.set(e.id, appendPartVol(formatAtLevel(e, chosenLevel), e.partVol));
    }
  }
  return out;
}
