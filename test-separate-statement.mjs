// Tests for a separate statement read out of its export as a table
// (viewer/separate-statement.js; text-reader.js "FACT TABLE"). The owner
// (2026-12-13): "Parse the UMF columns into a sortable grid with fact,
// evidence, and response, and filter to 'Disputed' only."
//
//   1. the lines PDF-Linker writes for a ruled row are read as cells, the
//      rule row and a repeated header set aside;
//   2. a header's words name its columns;
//   3. a fact's evidence is cut from it;
//   4. a response's opening words say whether the fact is disputed;
//   5. a whole statement: numbers, a row run over a page, the additional
//      facts as a second section, a number column of its own;
//   6. the filter, the search and the sort;
//   7. a row's cites, and where they stand in its text.
//
// Run: node test-separate-statement.mjs   (from the repo root). Every name is
// invented.

import * as SS from "./viewer/separate-statement.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

const HEAD = " 3  | MOVING PARTY'S UNDISPUTED MATERIAL FACTS AND SUPPORTING EVIDENCE | OPPOSING PARTY'S RESPONSE AND SUPPORTING EVIDENCE |";
const RULE = "| --- | --- |";

console.log("1. a row's cells");
{
  check("a numbered line's cells", SS.rowCells(" 5  | 1. A fact. | 1. Undisputed. |"), ["1. A fact.", "1. Undisputed."]);
  check("a line with no gutter number", SS.rowCells("| a | b | c |"), ["a", "b", "c"]);
  check("an empty cell is kept", SS.rowCells("12  |  | Disputed. |"), ["", "Disputed."]);
  check("prose is no row", [SS.rowCells(" 4  Plaintiff submits the following."), SS.rowCells("| not closed"), SS.rowCells("")], [null, null, null]);
  check("the rule row", [SS.isRuleRow(SS.rowCells(RULE)), SS.isRuleRow(SS.rowCells("| a | --- |"))], [true, false]);
  check("a response run over a row is no header for saying Evidence:", SS.isHeaderRow(["", "and Harrowgate refused it. Evidence: Pellgrave Depo. 90:2."]), false);
  check("a header names columns and numbers nothing", [SS.isHeaderRow(SS.rowCells(HEAD)), SS.isHeaderRow(["1. Plaintiff disputed the fact.", "1. Undisputed."]), SS.isHeaderRow(["No.", "Undisputed Fact", "Evidence"])], [true, false, true]);
}

console.log("2. what each column holds");
{
  check("the rule's two columns", SS.columnRoles(SS.rowCells(HEAD)), ["fact", "response"]);
  check("with the reply", SS.columnRoles(["Moving Party's Undisputed Material Facts and Supporting Evidence", "Opposing Party's Response and Supporting Evidence", "Moving Party's Reply and Supporting Evidence"]), ["fact", "response", "reply"]);
  check("a number column and the evidence apart", SS.columnRoles(["No.", "Undisputed Material Fact", "Supporting Evidence", "Response"]), ["number", "fact", "evidence", "response"]);
  check("the opposing party's own additional facts are facts", SS.columnRoles(["Opposing Party's Additional Material Facts and Supporting Evidence", "Moving Party's Response"]), ["fact", "response"]);
  check("a reply to a response is the reply", SS.columnRoles(["Undisputed Facts", "Response", "Reply to Response"]), ["fact", "response", "reply"]);
  check("no header: read by count", [SS.columnRoles(null, 2), SS.columnRoles(null, 4)], [["fact", "response"], ["fact", "response", "reply", "other"]]);
}

console.log("3. a fact's evidence");
{
  check("at Evidence:", SS.splitEvidence("Quillmark entered the Property on January 3, 2026. Evidence: Rasho Decl., ¶ 4."), { fact: "Quillmark entered the Property on January 3, 2026.", evidence: "Rasho Decl., ¶ 4." });
  check("at Supporting Evidence:", SS.splitEvidence("The lease ended. Supporting Evidence: Ex. 3, p. 12."), { fact: "The lease ended.", evidence: "Ex. 3, p. 12." });
  check("at the first cite opening a sentence", SS.splitEvidence("The notice was mailed on May 2. Melbury Decl., ¶ 2; Ex. A."), { fact: "The notice was mailed on May 2.", evidence: "Melbury Decl., ¶ 2; Ex. A." });
  check("a parenthetical cite", SS.splitEvidence("The notice was mailed on May 2. (Declaration of Dana Melbury, ¶ 2.)"), { fact: "The notice was mailed on May 2.", evidence: "(Declaration of Dana Melbury, ¶ 2.)" });
  check("behind See", SS.splitEvidence("Okafor signed the lease. See Okafor Depo. 45:3-10."), { fact: "Okafor signed the lease.", evidence: "See Okafor Depo. 45:3-10." });
  check("an exhibit named inside the fact's own sentence is the fact", SS.splitEvidence("Okafor signed Exhibit A on May 2."), { fact: "Okafor signed Exhibit A on May 2.", evidence: "" });
  check("nothing marks it", SS.splitEvidence("The lease ended."), { fact: "The lease ended.", evidence: "" });
}

console.log("4. how a response answers");
{
  const st = (...texts) => texts.map((t) => SS.responseStatus(t));
  check("undisputed", st("Undisputed.", "15. This fact is not disputed.", "Admitted.", "Uncontested"), ["undisputed", "undisputed", "undisputed", "undisputed"]);
  check("disputed", st("Disputed. Quillmark gave notice. Evidence: Melbury Decl., ¶ 2.", "16. DISPUTED.", "Denied.", "Dispute. The lease says otherwise."), ["disputed", "disputed", "disputed", "disputed"]);
  check("in part", st("Disputed in part. The date is right.", "Partially disputed.", "Undisputed that the notice was sent. Disputed that it was received.", "Undisputed in part."), ["partial", "partial", "partial", "partial"]);
  check("undisputed with a qualification", st("Undisputed, but immaterial.", "Undisputed for purposes of this motion only; however, the fact is irrelevant.", "Objection: relevance. Undisputed."), ["qualified", "qualified", "qualified"]);
  check("an objection alone, and one with a dispute", st("Objection. Lacks foundation (Evid. Code, § 403).", "Objection: hearsay. Disputed. Melbury Decl., ¶ 2."), ["objection", "disputed"]);
  check("no response, and one that opens with neither word", st("", "  ", "Quillmark lacks information to respond."), ["none", "none", "unclear"]);
  check("the filter each is counted under", ["disputed", "partial", "undisputed", "qualified", "objection", "unclear", "none"].map(SS.statusGroup), ["disputed", "disputed", "undisputed", "undisputed", "other", "other", "other"]);
}

const page = (...lines) => ({ lines });
const PAGES = [
  page(" 1  SEPARATE STATEMENT OF UNDISPUTED MATERIAL FACTS", " 2  Defendant submits the following.", HEAD, RULE,
    " 5  | 1. Rasho took possession of the Property on December 28, 2025. Evidence: Kamen Decl., ¶ 3. | 1. Undisputed. |",
    " 9  | 2. Quillmark entered the Property on January 3, 2026 without notice. Rasho Decl., ¶ 4; Ex. 2, p. 5. | 2. Disputed. Quillmark gave written notice on December 30, 2025. Evidence: Melbury Decl., ¶ 2, |"),
  page(" 1  | Ex. A. |  |".replace("| Ex. A. |  |", "|  | Ex. A. |"), RULE,
    " 3  | 3. The lease ran for a term of five years. The term was: 1. sixty months; 2. renewable once. Evidence: Ex. 1, p. 2. | 3. Undisputed that the term was sixty months. Disputed that it was renewable. |",
    HEAD.replace(" 3  ", " 9  "),
    "11  | 4. No rent was paid after March 2026. | |".replace("| |", "|  |")),
  page(" 1  ADDITIONAL MATERIAL FACTS", " 2  | OPPOSING PARTY'S ADDITIONAL MATERIAL FACTS AND SUPPORTING EVIDENCE | MOVING PARTY'S RESPONSE |", RULE,
    " 4  | 1. Melbury mailed the notice herself. Melbury Decl., ¶ 2. | 1. Objection. Hearsay. |",
    " 6  | 2. The notice was returned unopened. Melbury Decl., ¶ 5. | 2. Quillmark has no knowledge of this. |"),
];

console.log("5. a whole statement");
{
  const st = SS.parseStatement(PAGES);
  check("the facts, by number and page", st.rows.map((r) => [r.section, r.n, r.page]), [[0, 1, 0], [0, 2, 0], [0, 3, 1], [0, 4, 1], [1, 1, 2], [1, 2, 2]]);
  check("a fact without its number or its evidence", [st.rows[0].fact, st.rows[0].evidence], ["Rasho took possession of the Property on December 28, 2025.", "Kamen Decl., ¶ 3."]);
  check("a response without its number", st.rows[0].response, "Undisputed.");
  check("a row run over the page is joined to its row", st.rows[1].response, "Disputed. Quillmark gave written notice on December 30, 2025. Evidence: Melbury Decl., ¶ 2, Ex. A.");
  check("…and its fact is left as it was", [st.rows[1].fact, st.rows[1].evidence], ["Quillmark entered the Property on January 3, 2026 without notice.", "Rasho Decl., ¶ 4; Ex. 2, p. 5."]);
  check("a list inside a fact starts no row", st.rows[2].fact, "The lease ran for a term of five years. The term was: 1. sixty months; 2. renewable once.");
  check("each response's status", st.rows.map((r) => r.status), ["undisputed", "disputed", "partial", "none", "objection", "unclear"]);
  check("the header repeated on a page starts no section; the additional facts do", st.sections.map((s) => s.roles), [["fact", "response"], ["fact", "response"]]);
  check("there are responses and no reply", [st.hasResponse, st.hasReply], [true, false]);
  check("the counts", SS.statusCounts(st.rows), { all: 6, disputed: 2, undisputed: 1, other: 3 });

  const own = SS.parseStatement([page("| No. | Undisputed Material Fact | Supporting Evidence |", RULE, "| 1 | The lease ended. | Ex. 3, p. 12 |", "| 2. | No rent was paid. | Kamen Decl., ¶ 6 |", "|  | It is still owed. | Kamen Decl., ¶ 7 |")]);
  check("a number column and an evidence column of their own", own.rows.map((r) => [r.n, r.fact, r.evidence, r.status]), [[1, "The lease ended.", "Ex. 3, p. 12", null], [2, "No rent was paid. It is still owed.", "Kamen Decl., ¶ 6 Kamen Decl., ¶ 7", null]]);
  check("no response column", [own.hasResponse, own.hasReply], [false, false]);

  const bare = SS.parseStatement([page("| 1. A fact. Evidence: Ex. 1. | 1. Disputed. | 1. The dispute is not genuine. |", RULE, "| 2. Another. | 2. Undisputed. |  |")]);
  check("no header: fact, response, reply", [bare.rows.map((r) => [r.n, r.response, r.reply]), bare.hasReply], [[[1, "Disputed.", "The dispute is not genuine."], [2, "Undisputed.", ""]], true]);

  const same = SS.parseStatement([page("| 1. A fact. | 1. Undisputed. |", "| 2. Another. | 2. Undisputed. |", "| 1. An additional fact. | 1. Disputed. |", "| 2. One more. | 2. Disputed. |")]);
  check("the count starting again is a second section", same.rows.map((r) => [r.section, r.n]), [[0, 1], [0, 2], [1, 1], [1, 2]]);

  const year = SS.parseStatement([page("| 1. Rent was last paid in March | 1. Undisputed. |", "| 2026. Evidence: Kamen Decl., ¶ 9. |  |", "| 2. No rent was paid after. | 2. Disputed. |", "| 40. The lease ended. | 40. Undisputed. |")]);
  check("a row run on that opens with a year is no fact; a far number its response repeats is", year.rows.map((r) => [r.n, r.fact, r.evidence]), [[1, "Rent was last paid in March 2026.", "Kamen Decl., ¶ 9."], [2, "No rent was paid after.", ""], [40, "The lease ended.", ""]]);
  check("a spreadsheet exhibit is no statement", SS.parseStatement([page("| Date | Amount |", RULE, "| May 2 | 400.00 |", "| May 9 | 380.00 |")]), null);
  check("one row of pipes is no statement", SS.parseStatement([page("| 1. A fact. | 1. Undisputed. |")]), null);
  check("a brief is no statement", SS.parseStatement([page(" 1  MEMORANDUM OF POINTS AND AUTHORITIES", " 2  1. Introduction")]), null);
}

console.log("6. the filter, the search and the sort");
{
  const { rows } = SS.parseStatement(PAGES);
  const ids = (opts) => SS.viewRows(rows, opts).map((r) => r.id);
  check("everything, as the statement has it", ids({}), [0, 1, 2, 3, 4, 5]);
  check("disputed only: outright and in part", ids({ group: "disputed" }), [1, 2]);
  check("undisputed, and the rest", [ids({ group: "undisputed" }), ids({ group: "other" })], [[0], [3, 4, 5]]);
  check("a search reads every column, every word", [ids({ query: "notice" }), ids({ query: "NOTICE melbury returned" }), ids({ query: "zebra" })], [[1, 4, 5], [5], []]);
  check("a search within a filter", ids({ group: "disputed", query: "notice" }), [1]);
  check("by status: the disputed first, and back", [ids({ sort: { by: "status", dir: 1 } }), ids({ sort: { by: "status", dir: -1 } })], [[1, 2, 4, 5, 3, 0], [0, 3, 5, 4, 2, 1]]);
  check("by number: the sections' rows together", ids({ sort: { by: "n", dir: 1 } }), [0, 4, 1, 5, 2, 3]);
  check("by evidence: a source's facts together, the empty last either way", [ids({ sort: { by: "evidence", dir: 1 } }), ids({ sort: { by: "evidence", dir: -1 } })], [[2, 0, 4, 5, 1, 3], [1, 5, 4, 0, 2, 3]]);
  check("the statement's own order backwards", ids({ sort: { by: "order", dir: -1 } }), [5, 4, 3, 2, 1, 0]);
  check("sorted by what the screen shows", ids({ sort: { by: "fact", dir: 1 }, textOf: (r, f) => (f === "fact" ? String(9 - r.id) : r[f]) }), [5, 4, 3, 2, 1, 0]);
}

console.log("7. a row's cites");
{
  const PDF = "Separate Statement of Undisputed Facts.pdf";
  const c = (label, raw, to, more = {}) => ({ key: "decl|rasho", source: "Rasho Decl.", exhibit: null, kind: "para", n: 4, from: PDF, label, raw, to, ...more });
  const cites = [
    c("UMF 2", "Rasho Decl., ¶ 4", { file: "Rasho Declaration.pdf", page: 1 }),
    c("UMF 2", "Ex. 2, p. 5", null, { key: "ex", source: "Ex.", exhibit: "2", kind: "page", n: 5 }),
    c("UMF 2", "Melbury Decl., ¶ 2, Ex. A", null, { key: "decl|melbury", n: 2 }),
    c("UMF 2", "Melbury Decl., ¶ 2, Ex. A", { file: "Melbury Declaration.pdf", page: 6 }, { key: "decl|melbury", exhibit: "A", kind: "exhibit", n: null }),
    c("UMF 3", "Ex. 1, p. 2", null),
    c("UMF 2", "Rasho Decl., ¶ 4", { file: "Other.pdf", page: 0 }, { from: "Opposition.pdf" }),
  ];
  const mine = SS.rowCites(cites, PDF, 2);
  check("the row's cites, of this statement only", mine.map((x) => x.raw), ["Rasho Decl., ¶ 4", "Ex. 2, p. 5", "Melbury Decl., ¶ 2, Ex. A", "Melbury Decl., ¶ 2, Ex. A"]);
  check("a row with no number has none", SS.rowCites(cites, PDF, null), []);
  const ev = "Rasho Decl., ¶ 4; Ex. 2, p. 5.";
  check("where they stand in the evidence", SS.citeSpans(ev, mine).map((s) => [ev.slice(s.start, s.end), s.cites.length]), [["Rasho Decl., ¶ 4", 1], ["Ex. 2, p. 5", 1]]);
  const resp = "Disputed. Evidence: Melbury Decl., ¶ 2, Ex. A.";
  const spans = SS.citeSpans(resp, mine);
  check("one cite naming two places is one span, the placed one first", spans.map((s) => [resp.slice(s.start, s.end), s.cites.map((x) => !!x.to)]), [["Melbury Decl., ¶ 2, Ex. A", [true, false]]]);
  check("the longer cite is not cut by a shorter one inside it", SS.citeSpans("Melbury Decl., ¶ 2, Ex. A", [c("UMF 2", "Ex. A", null), c("UMF 2", "Melbury Decl., ¶ 2, Ex. A", null)]).map((s) => [s.start, s.end]), [[0, 25]]);
  check("a cite the text does not hold is nowhere", SS.citeSpans("The lease ended.", mine), []);
}

console.log("8. a statement typed as running text, each part behind its label");
{
  const pg = (lines) => ({ lines: lines.map((l, i) => `${String(i + 1).padStart(2)}  ${l}`) });
  const FOOT = ["PLAINTIFF'S RESPONSE TO SEPARATE STATEMENT", "Case No. 25STCV01234"];
  const pages = [
    pg(["PLAINTIFF'S RESPONSE TO DEFENDANT'S SEPARATE STATEMENT OF UNDISPUTED MATERIAL FACTS",
      "ISSUE NO. 1: The first cause of action fails because no contract was formed.",
      "DEFENDANT'S UNDISPUTED MATERIAL FACT NO. 1:",
      "Harrowgate contracted to renovate the Property on March 3, 2025.",
      "SUPPORTING EVIDENCE:",
      "Wrenfield Decl., ¶ 4; Ex. A.",
      "PLAINTIFF'S RESPONSE AND SUPPORTING EVIDENCE:",
      "Undisputed.",
      "DEFENDANT'S UNDISPUTED MATERIAL FACT NO. 2: Harrowgate completed the work on June 30,",
      "2025.",
      "Supporting Evidence: Wrenfield Decl., ¶ 7.",
      "Plaintiff's Response: Disputed. The roof was never finished. Pellgrave Decl.,", ...FOOT, "1"]),
    pg(["¶ 3.",
      "ISSUE NO. 2: The second cause of action fails for the same reason.",
      "UMF No. 3: Pellgrave inspected the Property on July 2, 2025. Pellgrave Depo. 46:1-9.",
      "Response: Undisputed that an inspection took place. Disputed that it covered the roof.",
      "Reply: The response does not cite evidence.", ...FOOT, "2"]),
    pg(["PLAINTIFF'S ADDITIONAL MATERIAL FACTS",
      "ADDITIONAL MATERIAL FACT NO. 1: Harrowgate never pulled a permit.",
      "Evidence: Pellgrave Decl., ¶ 9.",
      "Response: Objection. Lacks foundation.",
      "ADDITIONAL MATERIAL FACT NO. 2: The city issued a stop-work notice.",
      "Evidence: Ex. 4.",
      "Response: Undisputed.", ...FOOT, "3"]),
  ];
  const st = SS.parseStatement(pages);
  check("it is read", !!st, true);
  check("each fact, its number and its part", st && st.rows.map((r) => [r.n, r.section]), [[1, 0], [2, 0], [3, 0], [1, 1], [2, 1]]);
  check("a fact run over a line is whole", st && st.rows[1].fact, "Harrowgate completed the work on June 30, 2025.");
  check("the evidence behind its label", st && st.rows.map((r) => r.evidence), ["Wrenfield Decl., ¶ 4; Ex. A.", "Wrenfield Decl., ¶ 7.", "Pellgrave Depo. 46:1-9.", "Pellgrave Decl., ¶ 9.", "Ex. 4."]);
  check("a response run over a page, without the running footer or the page number", st && st.rows[1].response, "Disputed. The roof was never finished. Pellgrave Decl., ¶ 3.");
  check("an issue heading is no part of a response", st && st.rows[0].response, "Undisputed.");
  check("each status", st && st.rows.map((r) => r.status), ["undisputed", "disputed", "partial", "objection", "undisputed"]);
  check("the reply", st && [st.hasReply, st.rows[2].reply], [true, "The response does not cite evidence."]);
  check("each fact's page", st && st.rows.map((r) => r.page), [0, 0, 1, 2, 2]);

  const bare = SS.parseStatement([pg([
    "UNDISPUTED MATERIAL FACT NO. 1: The lease began on May 1, 2024.",
    "Evidence: Rasho Decl., ¶ 2.",
    "Response: Undisputed.",
    "2. The tenant paid no rent after June 2024.",
    "Evidence: Rasho Decl., ¶ 5.",
    "Response: Disputed. Melbury Decl., ¶ 3.",
    "3. The landlord served a notice on July 10, 2024.",
    "Evidence: Ex. 3.",
    "Response:",
    "1. Undisputed that a notice was served.",
    "2. Disputed that it was proper.",
  ])]);
  check("after a response, the next number starts the next fact", bare && bare.rows.map((r) => [r.n, r.fact]), [[1, "The lease began on May 1, 2024."], [2, "The tenant paid no rent after June 2024."], [3, "The landlord served a notice on July 10, 2024."]]);
  check("…but a response's own list is the response", bare && bare.rows[2].response, "1. Undisputed that a notice was served. 2. Disputed that it was proper.");

  const brief = SS.parseStatement([pg([
    "Defendant moves for summary judgment. As the moving papers show,",
    "UMF No. 4 establishes that the work was finished, and",
    "UMF No. 5 establishes that payment came due. Plaintiff disputes Fact No. 6",
    "but cites nothing. Evidence shows the roof was finished.",
  ])]);
  check("a brief opening lines with UMF numbers is no statement", brief, null);
  check("a sentence naming a fact is no label", SS.parseStatement([pg([
    "UMF No. 1: The lease began. Evidence: Ex. 1.", "Response: Undisputed.",
    "Plaintiff disputes Fact No. 1 entirely.",
    "UMF No. 2: Rent was due. Evidence: Ex. 2.", "Response: Undisputed.",
  ])]).rows.map((r) => r.n), [1, 2]);
}

console.log("9. a number column beside the facts never leaves them blank");
{
  // The owner (2026-12-17): "all the facts in Defendant's separate statement are blank".
  const grid = (head, rule = "| --- | --- | --- |") => SS.parseStatement([{ lines: [
    ...(head ? [head, rule] : []),
    " 4  | 1. | Ostrava signed the lease on May 2, 2024. | Quellin Decl., ¶ 4. |",
    " 6  | 2. | Ostrava stopped paying rent in June 2025. | Quellin Decl., ¶ 5; Ex. B. |",
    " 8  | 3. | Defendant served a three-day notice. | Ex. C. |",
  ] }]);
  const facts = (st) => st && st.rows.map((r) => [r.n, r.fact, r.evidence]);
  const want = [[1, "Ostrava signed the lease on May 2, 2024.", "Quellin Decl., ¶ 4."], [2, "Ostrava stopped paying rent in June 2025.", "Quellin Decl., ¶ 5; Ex. B."], [3, "Defendant served a three-day notice.", "Ex. C."]];
  check("a column headed Fact is the facts", SS.columnRoles(["No.", "Fact", "Supporting Evidence"]), ["number", "fact", "evidence"]);
  check("Undisputed Material Fact No. heads the numbers", [SS.isHeaderRow(["Undisputed Material Fact No.", "Undisputed Material Fact", "Supporting Evidence"]), SS.columnRoles(["Undisputed Material Fact No.", "Undisputed Material Fact", "Supporting Evidence"])], [true, ["number", "fact", "evidence"]]);
  check("No. | Fact | Supporting Evidence", facts(grid("| No. | Fact | Supporting Evidence |")), want);
  check("# | Fact | Evidence", facts(grid("| # | Fact | Evidence |")), want);
  check("Undisputed Material Fact No. | Undisputed Material Fact | Supporting Evidence", facts(grid("| Undisputed Material Fact No. | Undisputed Material Fact | Supporting Evidence |")), want);
  check("a number column with no heading", facts(grid("|  | Moving Party's Undisputed Material Facts | Supporting Evidence |")), want);
  check("Issue | Facts | Evidence", facts(grid("| Issue | Facts | Evidence |")), want);
  const bare = grid(null);
  check("no header at all: number, fact, evidence", [facts(bare), bare.hasResponse], [want, false]);
  const answered = SS.parseStatement([{ lines: [
    "| 1. | Ostrava signed the lease. | Undisputed. |",
    "| 2. | Ostrava stopped paying rent. | Disputed. Ostrava Decl., ¶ 3. |",
  ] }]);
  check("no header, a number column and a response", answered.rows.map((r) => [r.n, r.fact, r.status]), [[1, "Ostrava signed the lease.", "undisputed"], [2, "Ostrava stopped paying rent.", "disputed"]]);
}

console.log("10. the owner's statements of 2026-12-17 (invented words, their shapes)");
{
  // The moving party's: two headings read into one cell, the response column empty.
  const moving = SS.parseStatement([{ lines: [
    " 1  | | No. | Moving Party’s Undisputed Material Opposing Party’s Response and Fact and Supporting Evidence Supporting Evidence | |",
    "    | --- | --- | --- | --- |",
    " 3  | | 1  | Ostrava alleges a fall on April 4, 2022. Evidence in Support: Complaint, ¶8, RJN Ex. 1. | |",
    "26  | | 2  | Tarrow Holdings did not occupy the property after June 3, 2021.                | |",
    " 2  | |     | Evidence in Support: Quellin Decl., ¶¶ 3-6.                                  | |",
    "    | --- | --- | --- | --- |",
    " 5  | | 3   | Tarrow Holdings ran no business there. Evidence in Support: Quellin Decl., ¶ 7. | |",
  ] }]);
  check("two headings in one cell: the one it opens with", SS.columnRoles(["", "No.", "Moving Party’s Undisputed Material Opposing Party’s Response and Fact and Supporting Evidence Supporting Evidence", ""]), ["other", "number", "fact", "other"]);
  check("the response heading that names the facts is the response", SS.columnRoles(["Opposing Party's Response to Undisputed Material Facts"]), ["response"]);
  check("the moving party's facts, none blank, run over a page", moving.rows.map((r) => [r.n, r.fact, r.evidence]), [
    [1, "Ostrava alleges a fall on April 4, 2022.", "Complaint, ¶8, RJN Ex. 1."],
    [2, "Tarrow Holdings did not occupy the property after June 3, 2021.", "Quellin Decl., ¶¶ 3-6."],
    [3, "Tarrow Holdings ran no business there.", "Quellin Decl., ¶ 7."]]);
  check("an empty response column is no response", moving.hasResponse, false);
  check("a response behind its label", ["Response: DISPUTED IN PART. Defendants do not dispute …", "Response: DISPUTED.", "Defendants' Response: UNDISPUTED."].map(SS.responseStatus), ["partial", "disputed", "undisputed"]);
  const slid = SS.parseStatement([{ lines: [
    "| | No. | Opposing Party's Additional Facts | Response |",
    "| | 41 | Quellin opines the trench was unguarded. | Response: DISPUTED. |",
    "| | 42 Tarrow Holdings’ current | counsel’s name appears on the filing. | Response: DISPUTED IN PART. |",
    "| | 43 | Quellin did not draft his declaration. | Response: UNDISPUTED. |",
  ] }]);
  check("a fact's words slid into the number's cell", slid.rows.map((r) => [r.n, r.fact]), [[41, "Quellin opines the trench was unguarded."], [42, "Tarrow Holdings’ current counsel’s name appears on the filing."], [43, "Quellin did not draft his declaration."]]);
}

console.log("11. a statement drawn with box lines");
{
  // The owner (2026-12-17): his opposition statement, drawn with box lines, had no table.
  const R = (j) => "    ──────" + j + "──────────────────────────────" + j + "──────────────────────";
  const page1 = [
    " 1  QUENBY OSTRAVA,                        │ Case No. 24STZV00000",
    "                Plaintiff,              │ OPPOSITION SEPARATE STATEMENT",
    "    ────────────────────────────────────────┘",
    " 3          The parties' facts and responses follow:",
    R("┬"),
    " 4   No.  │  Moving Party's Undisputed     │ Opposing Parties' Response and",
    "          │  Material Facts and Evidence   │ Supporting Evidence",
    R("┼"),
    " 5   1.   │ Ostrava alleges a fall on      │ Undisputed.",
    "          │ April 4, 2022.                 │",
    R("┼"),
    " 7   2.   │ Tarrow Holdings left the       │ OBJECTION NO. 3",
    "          │ property by June 3, 2021.      │ Disputed. Its discovery responses say",
    " 8        │ Quellin Decl., ¶ 4.            │ July 3, 2021. (PSF 4.) The plans name",
    R("┴"),
    "                                   2",
  ];
  const page2 = [
    "    ────────────────────────────────────────────────────",
    " 1  it as applicant. (PSF 9.)",
    "    ─────────────────────────────────────┬──────────────",
    " 2                                      │ • Exhibit 4 to Wakefield Decl.",
    "    ─────────────────────────────────────┼──────────────",
    " 3  3. Tarrow Holdings ran no            │ Disputed. Work went on",
    "       business there after June 2021.   │ into 2022. (PSF 12.)",
    "       Quellin Decl., ¶ 6.               │",
    "    ─────────────────────────────────────┴──────────────",
    " 5       Plaintiffs submit their own facts:",
    "    ──────┬─────────────────────────────────────────────",
    " 6   No.  │  Opposing Parties' Undisputed Moving Party's Response",
    "          │  Material Facts and Supporting Evidence",
    "    ──────┼─────────────────────────────────────────────",
    " 7   1.   │ Ostrava inspected the site in June 2021.",
    "          │ Ostrava Decl., ¶ 3.",
    "    ──────┴─────────────────────────────────────────────",
  ];
  const page3 = [
    "    ────────────────────────────────────────────────────",
    "    2. Tarrow Holdings never ended its",
    " 1     license.",
    "       Exhibit 1 to Wakefield Decl. – Depo. at 4:2-",
    "       9",
    "    ────────────────────────────────────────────────────",
    " 4  DATED: December 1, 2026         FIRM LLP",
  ];
  const st = SS.parseStatement([{ lines: page1 }, { lines: page2 }, { lines: page3 }]);
  check("two sections: the responses, then the opposing party's own facts", st && st.sections.map((x) => x.roles), [["number", "fact", "response"], ["number", "fact"]]);
  check("the facts, their numbers and pages", st && st.rows.map((r) => [r.section, r.n, r.page, r.fact]), [
    [0, 1, 0, "Ostrava alleges a fall on April 4, 2022."],
    [0, 2, 0, "Tarrow Holdings left the property by June 3, 2021."],
    [0, 3, 1, "Tarrow Holdings ran no business there after June 2021."],
    [1, 1, 1, "Ostrava inspected the site in June 2021."],
    [1, 2, 2, "Tarrow Holdings never ended its license."]]);
  check("a response run onto a page without its bars, and on into the next grid", st && st.rows[1].response, "OBJECTION NO. 3 Disputed. Its discovery responses say July 3, 2021. (PSF 4.) The plans name it as applicant. (PSF 9.) • Exhibit 4 to Wakefield Decl.");
  check("the statuses", st && st.rows.map((r) => r.status), ["undisputed", "disputed", "disputed", null, null]);
  check("evidence cut, a wrap at a hyphen joined", st && st.rows.map((r) => r.evidence), ["", "Quellin Decl., ¶ 4.", "Quellin Decl., ¶ 6.", "Ostrava Decl., ¶ 3.", "Exhibit 1 to Wakefield Decl. – Depo. at 4:2-9"]);
  check("a caption's bars are no grid", SS.boxGridPages([{ lines: page1.slice(0, 4) }]), null);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
