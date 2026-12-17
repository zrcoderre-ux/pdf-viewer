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
  not rule is not written that way: one typed as labelled running text is
  read as below ("A statement typed as running text"); any other has no
  table here.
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
- **The briefs** (`viewer/fact-cites.js`; `ssReadBriefs`, the Briefs column;
  `test-fact-cites.mjs`, `test-fact-briefs-screen.mjs`). The owner,
  2026-12-13, of "Fact-to-brief cross-reference. In the fact table, show
  which brief pages argue each UMF, so you can see disputed facts nobody
  discusses": "do the rest". With a case folder open, each of its exports
  that is a brief is read for cites to numbered facts and the column lists,
  a brief a line, the pages citing the row's number; a page opens the
  brief's PDF there (`ssOpenBrief`; its export in the reader where it has no
  PDF). A disputed row no brief cites says "No brief cites it"; Not in a
  brief filters to the uncited rows inside the status filter chosen, and the
  heading sorts by how many pages cite a row.
  - *Which file is a brief* (`isBriefName`): not a separate statement (by
    name, or one that parses as one), and not a paper its name LEADS with
    that is no argument (declaration, exhibit, deposition, order, objections,
    RJN: PDF-Linker's `_XR_NOT_CITING_RE` and a few more). "Notice of Motion
    and Motion; Memorandum; Declaration of …" leads with the motion and is
    read. A name saying neither is read, since a folder names its briefs as
    it likes. PDF-Linker's own list of citing files is not used: its
    `Cited Pages.json` holds record cites and stops at "UMF" on purpose
    (`_XR_ABBR_STOP`), so this reads the exports itself and no format
    changes.
  - *What a cite is* (`findFactCites`): a label, then numbers. Labels: the
    abbreviations in capitals (UMF, UF, SSUF, SUF, DSS, PSS, SS … and AMF,
    AUF, PAMF … for the additional facts), or words in any case
    ("Undisputed Material Fact", "Separate Statement, Fact No."); bare
    "Fact" only before "No.". Numbers: one, a range ("3-5", "3 through 5",
    all of it, never backwards or over 400 wide), a list ("3, 5 and 7"), a
    list's number taken only where a delimiter follows it, so "(UMF 3; 14
    Cal.App.4th 100)" is fact 3 alone. "12:3" is a page and line. A cite
    broken over a line's end is read (`pageText` drops the gutter numbers
    and joins the lines).
  - *Which row* (`argued`, `sectionsAdditional`): a cite to the additional
    facts counts for a row of the statement's second section alone (or of a
    one-section statement whose header or file name says "additional"), any
    other for the moving party's alone.
  - Read when the table is opened, each brief again only where its file's
    stamp has changed (`ssBriefs.memo`); a document with unsaved edits in
    the store is read from there. A brief's name is shown as the reader
    shows names and copied as the file has it.

Residual, and stated. The table is read from the document as last opened or
saved, so an edit typed since is not in it until then. Two sections that
number their facts alike share their cites' labels, so a placed cite the text
does not hold may be offered on both rows of that number. The Briefs column
finds a cite, not an argument: a brief that discusses a fact without its
number, by "id." or by a label not listed is not found, and a party's own
label for its additional facts that does not say so ("PMF 3") counts for the
moving party's fact of that number. The grammar was written from the common
California forms with no filing to measure it on. A statement with no
ruled grid, or one PDF-Linker could not fold into cells, shows no button.

## The folder's statements, on screen or not (2026-12-16)

The owner: "I am not seeing the Fact table tool in text mode either", with an
MSJ case open. The button was offered only for a statement among the pages on
screen (`ssShownStatements`), and with ↕ Read folder the reel puts a document
there only as the reading reaches it; so with the motion open the case's
statement had no table. Now `ssReadStatements` reads every export of the
folder for one (once the folder is read, beside Duplicate exhibits, each kept
by its file's stamp), and `ssStatements` lists the folder's statements in its
order, the copy on screen standing for its document since it carries any
unsaved edit. A fact's number in a statement not on screen opens its document
at the page (`ssGoToFact`); in PDF mode it shows the statement's PDF there
(PDF mode.md, "The case tools in PDF mode"). `test-tools-pdf-mode-screen.mjs`.

## A statement typed as running text (2026-12-16)

The owner, of a case whose statements still had no Fact table: "the
Plaintiff's Seperate Statement includes the contents of Defendants too". Not
every statement is a ruled grid; many are typed fact after fact, each part
behind a label, which PDF-Linker writes as plain lines. `parseStatement` now
tries the grid (`parseTableStatement`), then `parseLabelledStatement`:

- **Labels**, each opening its line: a fact's ("[Undisputed] [Material] Fact
  No. N", "UMF N", "AMF N", "Additional Material Fact No. N"), "[Supporting]
  Evidence", "Response [and Supporting Evidence] [to …]" and "Reply". A
  party's name may stand before any of them only as a possessive ("Moving
  Party's", "Plaintiffs'", "Defendant Acme Corp.'s"), so "Plaintiff disputes
  Fact No. 3" is a sentence, not a fact. A line between labels belongs to the
  part the last one opened.
- **Bare numbers.** After a response or reply, a line opening with the next
  number ("2. …") starts the next fact; a response's own list ("1. Undisputed
  that …") does not, its numbers not going on from the count.
- **Set aside:** an "Issue No. N" (or cause of action) heading, which ends the
  fact before it; a line half the pages repeat (three or more), the running
  title or case number; a bare page number. An all-capitals heading naming
  additional facts, a fact label saying "additional", or the count starting
  again at 1 starts the next part.
- **Evidence** with no label is cut from the fact as a cell's is
  (`splitEvidence`).
- **A statement** only where two facts, and half of them, carry an evidence,
  response or reply label: a brief whose lines open "UMF No. 4" is none.

Written blind, from the common forms: the owner's own statement had not been
seen when it landed. `test-separate-statement.mjs` (8).

## Blank facts, and a statement drawn with box lines (2026-12-17)

The owner sent the three statements of an MSJ case (pseudonymized exports):
"all the facts in Defendant's separate statement are blank", and then "yes" to
a reader for his own opposition statement, which had no table.

- **Blank facts** (PR 174). PDF-Linker had read the moving party's two
  headings into one cell ("Moving Party's Undisputed Material Opposing
  Party's Response and Fact and Supporting Evidence"), and `columnRoles`
  asked for "response" before "fact", so the facts' column was taken as the
  response and no column held facts. A heading naming more than one column now
  takes the one it OPENS with. Also: bare "Fact" heads the facts (it matched
  the number heading); "Undisputed Material Fact No." heads the numbers; an
  unheaded column of bare numbers is the number column; a section whose fact
  column holds only numbers takes its facts from the next column
  (`factColumnFix`); "Evidence in Support:" cuts the evidence; a response
  behind its label ("Response: DISPUTED IN PART") reads as its word; a fact
  whose words slid into the number's cell ("42 Monarch …") keeps the number
  where it is the next one.
- **Box lines** (`boxGridPages`). Where PDF-Linker reads a grid's ruling as box
  characters (`│`, `┬ ┼ ┴`) rather than folding its rows, each grid row is
  rewritten as the pipe line the folded grid would have been, page by page,
  and `parseTableStatement` reads that; it is tried only after the other two
  readers find nothing, and only where two `┼` stand. The owner's export was
  ragged and each raggedness is met: a grid whose number shares the fact's
  column gets its number column back; a row narrower than its header is filled
  out on the right; a block with no bars between plain rules is a row where it
  opens with the next number; other text between two grids (a response run
  onto a page drawn without bars) goes on in the column the row before ended
  in; text after the last grid, and before a new header, is dropped; a caption's
  bars open no grid. On his statement: 37 facts with the responses and 46
  additional facts, none blank. Known misses: a response glued into the fact
  cell by the export ("… alleges that Undisputed.") reads as the fact's words,
  and that row as No response.
