// Fixtures for test-fee-review.mjs, test-fee-sheet.mjs and
// test-fee-review-screen.mjs: invented billing records and oppositions as
// PDF-Linker's own page reader wrote them (the PDFs were made for this, run
// through PDF-Linker, and the exports' pages copied here), so the shapes are
// the export's. Every name, matter and figure is invented.
//
//   GRID        a bill drawn as a full grid with a No. column: each row one
//               line of cells behind pipes, the entry numbers taken into the
//               margin
//   INVOICE     an invoice with no table drawn: the export ran two columns
//               together twice ("Atty Description", "Hours Amount"), the
//               timekeepers are initials, and a summary names them and
//               their rates
//   COLUMNS     a bill ruled between its columns only: │ cells, a wrapped
//               description a line a row
//   OPPOSITION  an opposition: sentences that name entries by date, then a
//               table of objections by date, timekeeper and hours
//   CHART       objections keyed to the bill's entry numbers, in sentences
//               and in a table

export const GRID = [
 [
  "            EXHIBIT A",
  "            Oakmont Redwood LLP — Billing Records, Matter 2024-0117",
  "    | No.  | Date       | Timekeeper      | Description                                                                                                                  | Hours | Rate    | Amount |",
  "    | --- | --- | --- | --- | --- | --- | --- |",
  " 1  |      | 01/08/2024 | Dana Oakmont    | Review complaint and exhibits; telephone conference with client regarding litigation strategy; draft litigation hold letter. | 3.50  | $550.00 | $1,925.00 |",
  " 2  |      | 01/09/2024 | Dana Oakmont    | Draft answer and affirmative defenses.                                                                                       | 2.20  | $550.00 | $1,210.00 |",
  " 3  |      | 01/09/2024 | Luis Redwood    | Research statute of limitations for breach of written contract.                                                              | 1.80  | $375.00 | $675.00 |",
  " 4  |      | 01/10/2024 | Mira Castell    | Calendar response deadline; file and serve answer; organize pleadings binder.                                                | 1.00  | $150.00 | $150.00 |",
  " 5  |      | 01/16/2024 | Luis Redwood    | Draft first set of special interrogatories and requests for production.                                                      | 4.10  | $375.00 | $1,537.50 |",
  " 6  |      | 01/16/2024 | Dana Oakmont    | Review and revise discovery requests.                                                                                        | 0.90  | $550.00 | $495.00 |",
  " 7  |      | 01/22/2024 | Dana Oakmont    | Office conference with L. Redwood regarding discovery plan.                                                                  | 0.50  | $550.00 | $275.00 |",
  " 8  |      | 01/22/2024 | Luis Redwood    | Office conference with D. Oakmont regarding discovery plan.                                                                  | 0.50  | $375.00 | $187.50 |",
  " 9  |      | 02/05/2024 | Dana Oakmont    | Prepare for and attend case management conference; travel to and from courthouse.                                            | 3.00  | $550.00 | $1,650.00 |",
  "10  |      | 02/12/2024 | Luis Redwood    | Review plaintiff's document production (1,240 pages).                                                                        | 6.50  | $375.00 | $2,437.50 |",
  "11  |      | 02/13/2024 | Luis Redwood    | Continue review of plaintiff's document production; prepare privilege log.                                                   | 5.75  | $375.00 | $2,156.25 |",
  "12  |      | 02/20/2024 | Mira Castell    | Scan and index plaintiff's production; update file.                                                                          | 2.50  | $150.00 | $375.00 |",
  "13  |      | 03/04/2024 | Dana Oakmont    | Draft motion for summary judgment.                                                                                           | 7.80  | $550.00 | $4,290.00 |",
  "14  |      | 03/05/2024 | Dana Oakmont    | Draft motion for summary judgment.                                                                                           | 6.40  | $550.00 | $3,520.00 |",
  "15  |      | 03/05/2024 | Luis Redwood    | Draft separate statement of undisputed material facts.                                                                       | 5.20  | $375.00 | $1,950.00 |",
  "16  |      | 03/11/2024 | Dana Oakmont    | Attention to file.                                                                                                           | 1.20  | $550.00 | $660.00 |",
  "17  |      | 03/18/2024 | Dana Oakmont    | Review opposition to motion for summary judgment; draft reply brief; emails with client.                                     | 8.00  | $550.00 | $4,400.00 |",
  "18  |      | 04/02/2024 | Dana Oakmont    | Prepare for and attend hearing on motion for summary judgment.                                                               | 4.00  | $550.00 | $2,200.00 |",
  "19  |      | 04/15/2024 | Luis Redwood    | Draft memorandum of costs and motion for attorney fees.                                                                      | 3.60  | $375.00 | $1,350.00 |",
  "20  |      | 04/16/2024 | Dana Oakmont    | Review and revise motion for attorney fees; draft declaration.                                                               | 2.40  | $550.00 | $1,320.00 |",
  "    |      |            |                 | TOTAL                                                                                                                        | 70.85 |         | $32,763.75 |"
 ]
];

export const INVOICE = [
 [
  "OAKMONT REDWOOD LLP — INVOICE 10442",
  "",
  "| Date | Atty Description | Hours Amount |",
  "| --- | --- | --- |",
  "| 01/08/24 | DO Review complaint and exhibits; telephone conference with client regarding litigation strategy; draft litigation hold letter. | 3.50 1,925.00 |",
  "| 01/09/24 | DO Draft answer and affirmative defenses. | 2.20 1,210.00 |",
  "| 01/09/24 | LB Research statute of limitations for breach of written contract. | 1.80 675.00 |",
  "| 01/10/24 | MC Calendar response deadline; file and serve answer; organize pleadings binder. | 1.00 150.00 |",
  "| 01/16/24 | LB Draft first set of special interrogatories and requests for production. | 4.10 1,537.50 |",
  "| 01/16/24 | DO Review and revise discovery requests. | 0.90 495.00 |",
  "| 01/22/24 | DO Office conference with L. Redwood regarding discovery plan. | 0.50 275.00 |",
  "| 01/22/24 | LB Office conference with D. Oakmont regarding discovery plan. | 0.50 187.50 |",
  "| 02/05/24 | DO Prepare for and attend case management conference; travel to and from courthouse. | 3.00 1,650.00 |",
  "| 02/12/24 | LB Review plaintiff's document production (1,240 pages). | 6.50 2,437.50 |",
  "| 02/13/24 | LB Continue review of plaintiff's document production; prepare privilege log. | 5.75 2,156.25 |",
  "| 02/20/24 | MC Scan and index plaintiff's production; update file. | 2.50 375.00 |",
  "| 03/04/24 | DO Draft motion for summary judgment. | 7.80 4,290.00 |",
  "| 03/05/24 | DO Draft motion for summary judgment. | 6.40 3,520.00 |",
  "| 03/05/24 | LB Draft separate statement of undisputed material facts. | 5.20 1,950.00 |",
  "| 03/11/24 | DO Attention to file. | 1.20 660.00 |",
  "| 03/18/24 | DO Review opposition to motion for summary judgment; draft reply brief; emails with client. | 8.00 4,400.00 |",
  "| 04/02/24 | DO Prepare for and attend hearing on motion for summary judgment. | 4.00 2,200.00 |",
  "| 04/15/24 | LB Draft memorandum of costs and motion for attorney fees. | 3.60 1,350.00 |",
  "| 04/16/24 | DO Review and revise motion for attorney fees; draft declaration. | 2.40 1,320.00 |",
  "| Timekeeper Summary |  |  |",
  "| Dana Oakmont (DO) Partner 39.90 hrs |  | $550.00/hr $21,945.00 |",
  "| Luis Redwood (LB) Associate 27.45 hrs |  | $375.00/hr $10,293.75 |",
  "| Mira Castell (MC) Paralegal 3.50 hrs |  | $150.00/hr $525.00 |",
  "|  |  | Total Fees: $32,763.75 |"
 ]
];

export const COLUMNS = [
 [
  " Exhibit B",
  "┌────────────┬──────────┬─────────────────────────────────────────────────────────────┬──────┬────────────┐",
  "│ Date       │ Initials │ Services Rendered                                           │ Time │ Value      │",
  "├────────────┼──────────┼─────────────────────────────────────────────────────────────┼──────┼────────────┤",
  "│ 01/08/2024 │ DO       │ Review complaint and exhibits; telephone conference         │ 3.50 │ 1,925.00   │",
  "│            │          │ with client regarding litigation strategy; draft litigation │      │            │",
  "│            │          │ hold letter.                                                │      │            │",
  "│ 01/09/2024 │ DO       │ Draft answer and affirmative defenses.                      │ 2.20 │ 1,210.00   │",
  "│            │          │                                                             │      │            │",
  "│ 01/09/2024 │ LB       │ Research statute of limitations for breach of written       │ 1.80 │ 675.00     │",
  "│            │          │ contract.                                                   │      │            │",
  "│ 01/10/2024 │ MC       │ Calendar response deadline; file and serve answer;          │ 1.00 │ 150.00     │",
  "│            │          │ organize pleadings binder.                                  │      │            │",
  "│ 01/16/2024 │ LB       │ Draft first set of special interrogatories and requests     │ 4.10 │ 1,537.50   │",
  "│            │          │ for production.                                             │      │            │",
  "│ 01/16/2024 │ DO       │ Review and revise discovery requests.                       │ 0.90 │ 495.00     │",
  "│            │          │                                                             │      │            │",
  "│ 01/22/2024 │ DO       │ Office conference with L. Redwood regarding discovery        │ 0.50 │ 275.00     │",
  "│            │          │ plan.                                                       │      │            │",
  "│ 01/22/2024 │ LB       │ Office conference with D. Oakmont regarding discovery        │ 0.50 │ 187.50     │",
  "│            │          │ plan.                                                       │      │            │",
  "│ 02/05/2024 │ DO       │ Prepare for and attend case management                      │ 3.00 │ 1,650.00   │",
  "│            │          │ conference; travel to and from courthouse.                  │      │            │",
  "│ 02/12/2024 │ LB       │ Review plaintiff's document production (1,240 pages).       │ 6.50 │ 2,437.50   │",
  "│            │          │                                                             │      │            │",
  "│ 02/13/2024 │ LB       │ Continue review of plaintiff's document production;         │ 5.75 │ 2,156.25   │",
  "│            │          │ prepare privilege log.                                      │      │            │",
  "│ 02/20/2024 │ MC       │ Scan and index plaintiff's production; update file.         │ 2.50 │ 375.00     │",
  "│            │          │                                                             │      │            │",
  "│ 03/04/2024 │ DO       │ Draft motion for summary judgment.                          │ 7.80 │ 4,290.00   │",
  "│            │          │                                                             │      │            │",
  "│ 03/05/2024 │ DO       │ Draft motion for summary judgment.                          │ 6.40 │ 3,520.00   │",
  "│            │          │                                                             │      │            │",
  "│ 03/05/2024 │ LB       │ Draft separate statement of undisputed material facts.      │ 5.20 │ 1,950.00   │",
  "│            │          │                                                             │      │            │",
  "│ 03/11/2024 │ DO       │ Attention to file.                                          │ 1.20 │ 660.00     │",
  "│            │          │                                                             │      │            │",
  "│ 03/18/2024 │ DO       │ Review opposition to motion for summary judgment;           │ 8.00 │ 4,400.00   │",
  "│            │          │ draft reply brief; emails with client.                      │      │            │",
  "│ 04/02/2024 │ DO       │ Prepare for and attend hearing on motion for                │ 4.00 │ 2,200.00   │",
  "│            │          │ summary judgment.                                           │      │            │",
  "│ 04/15/2024 │ LB       │ Draft memorandum of costs and motion for attorney           │ 3.60 │ 1,350.00   │",
  "│            │          │ fees.                                                       │      │            │",
  "│ 04/16/2024 │ DO       │ Review and revise motion for attorney fees; draft           │ 2.40 │ 1,320.00   │",
  "│            │          │ declaration.                                                │      │            │",
  "└────────────┴──────────┴─────────────────────────────────────────────────────────────┴──────┴────────────┘"
 ]
];

export const OPPOSITION = [
 [
  "PLAINTIFF'S OPPOSITION TO DEFENDANT'S MOTION FOR ATTORNEY FEES",
  "",
  "Defendant seeks fees for clerical tasks. For example, on January 10, 2024, paralegal Mira Castell billed",
  "1.00 hour to \"calendar response deadline; file and serve answer; organize pleadings binder.\" Such",
  "secretarial work is not recoverable.",
  "",
  "The entry dated 3/11/2024 (\"Attention to file\") is hopelessly vague and should be stricken in its entirety.",
  "",
  "Defendant's counsel also engaged in pervasive block billing, which prevents the Court from assessing",
  "the reasonableness of the time claimed. Plaintiff requests a 20 percent across-the-board reduction.",
  "",
  "The 6.50 hours and 5.75 hours Mr. Redwood billed on February 12 and 13, 2024 to review a modest",
  "document production are excessive.",
  "",
  "EXHIBIT 1 — PLAINTIFF'S OBJECTIONS TO SPECIFIC BILLING ENTRIES",
  "",
  "| Date | Timekeeper | Hours | Description | Objection |",
  "| --- | --- | --- | --- | --- |",
  "| 1/8/2024 | Oakmont | 3.50 | Review complaint and exhibits; telephone conference with client regarding litigation strategy; draft litigation hold letter. | Block billing; includes clerical task (litigation hold letter). |",
  "| 1/10/2024 | Castell | 1.00 | Calendar response deadline; file and serve answer; organize pleadings binder. | Clerical work not compensable. |",
  "| 1/22/2024 | Oakmont | 0.50 | Office conference with L. Redwood regarding discovery plan. | Duplicative intra-office conference; both attorneys billed. |",
  "| 1/22/2024 | Redwood | 0.50 | Office conference with D. Oakmont regarding discovery plan. | Duplicative intra-office conference. |",
  "| 2/5/2024 | Oakmont | 3.00 | Prepare for and attend case management conference; travel to and from courthouse. | Travel time should not be billed at full rate. Reduce by 1.5 hours. |",
  "| 2/12/2024 | Redwood | 6.50 | Review plaintiff's document production (1,240 pages). | Excessive. |",
  "| 2/13/2024 | Redwood | 5.75 | Continue review of plaintiff's document production; prepare privilege log. | Excessive; block billing. |",
  "| 2/20/2024 | Castell | 2.50 | Scan and index plaintiff's production; update file. | Clerical. |",
  "| 3/4/2024 | Oakmont | 7.80 | Draft motion for summary judgment. | Excessive; duplicative of 3/5/2024 entry. |",
  "| 3/5/2024 | Oakmont | 6.40 | Draft motion for summary judgment. | Excessive. |",
  "| 3/11/2024 | Oakmont | 1.20 | Attention to file. | Vague. |",
  "| 3/18/2024 | Oakmont | 8.00 | Review opposition to motion for summary judgment; draft reply brief; emails with client. | Block billing. |",
  "| 05/01/2024 | Oakmont | 2.00 | Prepare for trial. | Not incurred in this action. |",
  "| 03/05/2024 |  |  | Draft motion | Excessive time on summary judgment papers. |"
 ]
];

export const CHART = [
 [
  "   Plaintiff objects to Entry Nos. 7 and 8 as duplicative conferences. Entries 17-18 reflect block billing.",
  "   Entry 9 includes non-compensable travel.",
  "┌───────────┬────────────┬────────┬───────┬────────────────────────────────────────────────────┬─────────────────────┐",
  "│ Entry No. │ Date       │ Biller │ Time  │ Plaintiff's Objection                              │ Requested Reduction │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 1         │ 01/08/2024 │ DO     │ 3.50  │ Block billing. The entry lumps three tasks so the  │ 1.0                 │",
  "│           │            │        │       │ time on each cannot be told.                       │                     │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 4         │ 01/10/2024 │ MC     │ 1.00  │ Clerical tasks are overhead and not recoverable.   │ 1.00                │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 12        │ 02/20/2024 │ MC     │ 2.50  │ Clerical.                                          │ 2.50                │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 13        │ 03/04/2024 │ DO     │ 7.80  │ Excessive for a simple motion.                     │ 3.0                 │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 14        │ 03/05/2024 │ DO     │ 6.40  │ Excessive; duplicative of the prior day.           │ 6.40                │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 16        │ 03/11/2024 │ DO     │ 1.20  │ Vague.                                             │ 1.20                │",
  "├───────────┼────────────┼────────┼───────┼────────────────────────────────────────────────────┼─────────────────────┤",
  "│ 23        │ 06/01/2024 │ DO     │ 2.00  │ No such work was necessary.                        │ 2.0                 │",
  "└───────────┴────────────┴────────┴───────┴────────────────────────────────────────────────────┴─────────────────────┘"
 ]
];
