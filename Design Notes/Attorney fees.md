# Attorney fees

**🧾 Attorney fees: a fee motion's billing entries, the objections to them
matched beside, and an Excel sheet to rule in** (`viewer/fee-review.js`,
`viewer/fee-sheet.js`, `viewer/xlsx-make.js`; text-reader.js, "ATTORNEY
FEES"; `test-fee-review.mjs`, `test-fee-sheet.mjs`,
`test-fee-review-screen.mjs`, `test-fee-review-fixtures.mjs`). The owner,
2026-12-13: "I also want a tool for reviewing attorney fee motions. Ideally
one that can make an excel sheet and match up objections with billing hour
records". No model reads anything: every step is a rule over the export's
text, and nothing is ruled for the reader.

- **The button** is shown with a case folder open (never on the Text Files
  folder alone, since the sheet is written into the case folder). The panel
  reads every export of the folder once (`feeScan`, kept by each file's
  stamp) and lists the ones that hold entries or objections, each with a tick
  for **Billing records** and one for **Objections**.
- **What a bill looks like in an export** (measured: five invented bills and
  two oppositions made as PDFs and run through PDF-Linker; their pages are
  the fixtures). PDF-Linker folds a table's rows into one line of cells behind
  pipes, drawn or not (a bill with no line on it comes out that way too), or
  draws │ between cells with a wrapped cell a line a row. Three things it
  does that the reader allows for: a **No.** column's numbers go into the
  margin as line numbers and the cell is left empty (`gutter`); two columns
  set close are run together in one cell under a header that names both
  ("Atty Description", "Hours Amount"); and a bill's summary of timekeepers
  comes out as rows with no date.
- **Rows** (`exportItems`, `readRows`). A header is a short row whose cells
  name columns (`rolesOf`, `headerOf`: date, timekeeper, description, hours,
  rate, amount, number, objection, cut), a cell that names two giving both in
  order. Under a header each cell goes to its column, and a cell that holds
  two is cut by shape (`place`): figures off its ends, initials off its
  front. With no header the cells are read by shape alone (`numbersByShape`:
  three figures where hours × rate is the amount; one figure beside the hours
  is the rate where each timekeeper's stays the same while the hours change,
  else the amount: `settleMoney`). A row with no date and no figures is the
  row before's, run on (over a page too, under the header the bill repeats);
  one with figures and no date is a total or a summary and is left out. A
  line of text that opens on a numeric date and ends on figures is a row of
  an undrawn table, and the short lines right under it run it on.
- **Entries** (`parseBilling`): a row with a date and hours or an amount.
  Initials are named in full where the bill says whose they are ("Dana
  Whitaker (DW)"). A rate the row does not print is the amount over the
  hours, else the one the bill's summary gives the timekeeper, else none (the
  sheet then takes the one typed on its Timekeepers sheet). A number column
  counts as entry numbers only where every entry has one and no two share it.
- **Objections** (`parseFeeObjections`). Three kinds: a table's row with
  words in its objection column; a sentence of the brief that names a date or
  an entry number ("Entry Nos. 7 and 8", "Entries 17-18") and speaks of
  billing or states a ground, its ground taken from the next sentence where
  it has none of its own; and a general one, a sentence that asks a
  percentage or an across-the-board cut on a stated ground and names no
  entry. Each carries the dates, entry numbers, timekeeper, hours and quoted
  words it gives, the grounds its words state (`FEE_GROUNDS`: twelve
  categories, for sorting; the party's words are kept beside them) and what
  it asks be taken off where it says (`askOf`).
- **Matching** (`matchObjections`). An objection stands beside an entry only
  where what it says picks out ONE entry and nothing it says is against that
  entry:
  - by entry number, where the bill prints numbers, one entry has that
    number, and a date the row gives beside it is that entry's. A table's
    plain "No." column is the objection's own count, not the bill's, unless
    its header says entry, item, line or row;
  - by date: of the entries on that date, the ones left once the timekeeper
    (`sameTimekeeper`: the same words, initials, or a surname with given
    names that do not disagree), the hours and the description it gives are
    held against them (`wordsHeld`: a description fits at six in ten of its
    words, is against the entry under three in ten of three or more). One
    left is the match, and `by` names what agreed. A table's row may rest on
    its date alone where the day has one entry; a brief's sentence needs the
    timekeeper, the hours or quoted words to agree too, since briefs name
    dates for other reasons, and hours in a sentence that are no entry's rule
    nothing out (they may be a total or the cut asked).
  An objection naming several dates or numbers is taken one at a time. Every
  other objection is left open with the reason and the entries it could be:
  two entries alike are never chosen between.
- **The documents it starts from** (`defaultPicks`): as objections, the ones
  that hold a table of them and the ones named opposition, objections or
  response that hold any; as the bill, the other documents with three entries
  or more, the longest first, a second copy of a bill already taken left out
  (`overlap`: same date, hours and description for half its entries). Two
  ticked bills that overlap that much are warned of: the hours are counted
  twice.
- **The sheet** (`reviewSheets`, written by `xlsx-make.js`, a from-scratch
  writer of inline strings, numbers and formulas with a few named styles; no
  value is stored for a formula and the workbook asks to be calculated on
  opening). `Attorney Fees Review.xlsx`, in the case folder, never over a
  sheet already there (`freeName`: the rulings typed into it are in it):
  - **Entries**: a row an entry, with the objections matched (each with its
    number, document and page), their grounds, the reduction asked, how each
    was matched; then **Ruling** (a pick-list: Allow, Reduce, Strike; empty
    allows the entry as billed), **Hours left if reduced**, and by formula
    the hours allowed, rate allowed, fees claimed and fees allowed.
  - **Objections to match**: the open ones, with why and the entries each
    could be. An entry's number typed in the last column shows that
    objection's words on the entry's row ("Matched by hand", an INDEX/MATCH).
  - **Timekeepers**: the rate claimed, a cell for the rate allowed (empty: as
    claimed), hours and fees claimed and allowed by SUMIF.
  - **Summary**: hours and lodestar as filed and as allowed, the sum of the
    amounts the bill prints (so a bill whose arithmetic is off shows), a cell
    for an across-the-board reduction and one for a multiplier, the counts.
  The cells to fill are shaded. Checked by having LibreOffice calculate a
  ruled copy (`test-fee-sheet.mjs`, 3).
- **Real names.** The panel shows what the pages show (`objShown`), and a
  screenshot fakes it with the rest of the chrome. The sheet is the exports'
  own text, so the pseudonyms, as every file the reader writes is; the
  document names in it are the exports' names.

Residual, and stated. Read on invented bills only: no real billing record has
been seen, and a layout PDF-Linker writes some other way (a scan's OCR set in
no columns; a date cell wrapped over two lines in a │ table; a bill that
gives a date once for several entries) will lose entries or run them
together, so the panel's count of entries and hours is to be held against the
bill's own total before the sheet is relied on. A timekeeper run together
with the description is cut off only as initials. An objection that names an
entry by its amount alone is not matched. Excel itself was not run: the sheet
was read by openpyxl and calculated by LibreOffice.
