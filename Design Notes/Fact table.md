# Fact table

**▦ Fact table: a separate statement's facts as a table** (`viewer/separate-statement.js`;
text-reader.js, "FACT TABLE"; `test-separate-statement.mjs`,
`test-separate-statement-screen.mjs`). The owner, 2026-12-13, of a "separate
statement table view. Parse the UMF columns into a sortable grid with fact,
evidence, and response, and filter to 'Disputed' only": "do it". No model reads
anything: every step below is a rule over the export's text.

- **What is read.** PDF-Linker folds each row of a separate statement's ruled
  grid into ONE export line of cells behind pipes (`_fold_ruled_rows`), padded
  so the bars line up, with a `| --- |` rule row under the first row of each
  page's grid, header or not. `rowCells` reads such a line (its gutter number
  dropped); the rule row is set aside. A statement whose table the page does
  not rule is not written that way and has no table here.
- **The columns** (`columnRoles`). A header row is one whose every cell names
  a column and none is a sentence, a cite or a numbered fact (`isHeaderRow`: a
  response run over a row says "Evidence:" too). Its words say what each
  column is: "reply" first, then "response", then "fact" (or "issue",
  "undisputed"), then "evidence", and a short "No." a number column. With no
  header the columns are read by count, as Cal. Rules of Court, rule 3.1350(h)
  lays them out: fact, response, reply. The header Word repeats on each page
  starts nothing; a different header, or the count starting again at 1, starts
  a second section (the opposing party's additional facts), shown as "part 2".
- **The rows** (`parseStatement`). A row's number is its number column's, else
  the "N." its fact opens with, taken only where it goes on from the count: a
  "3." inside a fact's own list is under it, and a row run over a page that
  opens "2026. Evidence: …" is far over it with no response repeating it. A
  row with no number of its own is joined to the row before, cell by cell. A
  response or reply that repeats its fact's number is shown without it. Two
  numbered rows make a statement; a spreadsheet exhibit's table is none.
- **The evidence** (`splitEvidence`). Cut from the fact at "Evidence:" /
  "Supporting Evidence:", else at the first record cite that opens a sentence
  or a parenthetical (a declaration or deposition by surname, either way
  round, or an exhibit: the shapes of PDF-Linker's `_xr_sources`). An exhibit
  named inside the fact's own sentence is the fact. Where nothing marks it the
  Evidence cell is empty and the fact is whole. The response keeps its own
  evidence in its cell.
- **The status** (`responseStatus`), by the response's opening words alone:
  Undisputed, Undisputed, qualified ("but immaterial", an objection with it),
  Disputed, Disputed in part ("Undisputed that …. Disputed that …"),
  Objection (alone), No response, and Unclear for a response that opens with
  neither word. Never a guess from the argument. The filters count Disputed
  (outright and in part), Undisputed (with or without a qualification) and
  Other. The foot of the table says how the status was read.
- **The view** (`viewRows`). A filter, a search (every word, in any column,
  over the text as the screen shows it, so by a real name), and a sort by a
  heading: up, down, then the statement's own order again. Status sorts the
  disputed first. Equal rows stay in the statement's order; an empty cell is
  last either way. A fact's number goes to its page in the text.
- **The cites** (`rowCites`, `citeSpans`). `Cited Pages.json` (Cited pages)
  lists each record cite of the statement's PDF with its row ("UMF 12"), the
  cite as written and, where placed, the PDF and page its `Cited` bookmark
  stands on, the matches made in 🔖 Cited pages included (`citedNow`). A cite
  whose words stand in a cell is a link there: it opens that PDF in a new tab
  at the page (`openPdfSrcInTab`). One cite naming two places ("¶ 7; Ex. B")
  links the first and offers the second beside it. A placed cite the cell does
  not hold as written (the PDF broke it over a line; Show fakes is on) is
  offered under the Evidence cell. An unplaced one is underlined in dots.
- **Real names.** The table shows what the pages show: `PK.translateRuns`
  over each cell, each real name a span carrying its pseudonym. A copy out of
  the table is written in the pseudonyms, a row's cells apart by tabs, and the
  cite links that name a source are left out of it; a screenshot fakes the
  table with the rest of the chrome (`swapChrome`). Nothing is written to any
  file.

Residual, and stated. The table is read from the document as last opened or
saved, so an edit typed since is not in it until then. Two sections that
number their facts alike share their cites' labels, so a placed cite the text
does not hold may be offered on both rows of that number. A statement with no
ruled grid, or one PDF-Linker could not fold into cells, shows no button.
