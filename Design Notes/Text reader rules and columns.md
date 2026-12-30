# Text reader: rule glyphs and columns

### Rule glyphs drawn as boxes (`viewer/rules.js`)

PDF-Linker writes a page's line art into its export as box-drawing glyphs,
which read as a box only in a monospace font at single spacing. `rules.js`
re-derives, on every page fill and every line-restructuring edit, a set of
spans over each line's rule glyphs: a line with vertical bars becomes
`.line.rl` (`display: table-row`; its `.lt` `display: contents`) holding
`.rc` cells split at `.rb` bar cells (one pixel wide, filled to the row's
height), consecutive lines whose bar offsets agree (measured on the whole
line, gutter included — a numbered row and its unnumbered continuation
agree) share one anonymous table, and a line whose offsets differ from the
row above is `.rt` (`display: table`, its own columns) so two stacked boxes
never share columns. A line of nothing but rules is `.rr`, half a line tall;
a `─` run is `.rh`, a line at its own width, or `.rc.hf` when it is a whole
cell, a line across the cell — until its page is set on its column grid, when
a fitted row is a table of its own (`.fit`) and a run is drawn where the grid
puts its ends (`.rg`; "A straight rule in the file is straight on the page",
below). Every span carries the glyph as its text and no
`data-fake`, so `serializeNodes` and the clipboard are unchanged (pinned in
`test-textdoc.mjs`); `ruleParts` / `ruleShape` in `textdoc.js` are the pure
half. `undress` runs first on each pass and touches only lines that carry a
rule span, so the editor's caret text node on any other line is never
replaced.

What the table layout cannot do is done by `fitRuleRows` at the end of each
layout pass. (Since the owner asked for every straight rule to be straight in
both views, the grid is the PAGE's, not a stack's, and `ruleGrid` is gone:
`pageGrid`, "A straight rule in the file is straight on the page", below. What
follows is the stack it replaced, for the wobble it was built for.) A box's
rows were squared up as a STACK — every consecutive rule
row, not only the run whose bars fall at the same offsets — against one
column grid (`ruleGrid`, pure, `test-rules.mjs`). Bar offsets within three
characters of each other are one column, never two of one row's own, and
each column is set far enough right for every cell that ends there. Without
it the art's own wobble shows: a notice line too long for its box pushes
that row's closing bar a character or two out, and that row, measured alone,
was drawn at its own width — and side by side, where every line is
positioned on its own, at its own left as well. The stack takes one left
edge there and each row the height of the gap to the row below, so its bars
meet the next row's. `test-rules.html` reads the geometry back out of a page
in both views.

A box never widens its sheet (still so; the page grid tightens its columns
before it draws a page's rules smaller, below). It used to (the line-lock rule, applied to
boxes), and since `#pages` is `width: max-content` with every sheet centred
in it, one wide table in an exhibit set put every other page of the document
off centre in a column thousands of pixels wide. `fitWide` draws a box wider
than its paper smaller instead: the rows' `.lt` (`display: contents`) take
one percentage font size, so only the cells shrink and the numbered margin
keeps its size, and the stack is squared up again at that size; the first
cell's indent (`indentBoxRow`, below) shrinks by the same factor
(`--box-fit` on the `.lt`), or the first pass falls short of the margin by
the indent's share and three passes do not make it up. Up to three passes
(the one-pixel bars do not shrink). Not on the grid: a matched sheet
is the PDF page's width and each row is at its PDF row's size. Every stack is
measured before any is written (`planStack` / `applyStack`), so a pass costs
a handful of layouts rather than one per box. The fit is redone when the
paper's width changes (`applyPageWidthNow`, which runs after the layout pass
on a zoom or resize) and for the pages `shapePages` has just fitted, whose
type may have given. `fitRuleRows` takes the column, a page, a page's body,
or a list of them.

### Columns laid out with spaces (`viewer/columns.js`)

The same character grid lays a page's columns out with SPACES: a Westlaw
printout's right-hand column, a caption's case number and causes of action, a
filing stamp, a centred heading, an indent. In a proportional font a space is
about half an average character, so a column began wherever the text to its
left ended — ragged where the page is straight. `textdoc.columnCuts` says
where a line's spaces cut it between columns: after each gap of `COLUMN_GAP`
(3) spaces or more, or a two-space gap landing on a column two lines around
it begin at (`columnBands`), so a sentence's double space is never a column.
`lineIndent` says how deep its text stands from the body margin: its leading
spaces off pleading paper; on pleading paper, where the margin is `origin`
characters in (the narrowest number's prefix, a box row's included) and a numbered line's spaces
are all its number's (`GUTTER_RE`, drawn in the hidden `.gs`), `start + lead −
origin` — so a centred heading, "Plaintiff," under the party's name, and a
line of the caption's right-hand column alone on its number stand where the
export set them (they used to fall back to the margin with the number's
spaces). `columnWidths` gives each cell its width from past the indent. All
pure, tested in `test-textdoc.mjs`.

`dressColumns(body)` runs in `dressBody` after `dressLines`, after a replace
(`settleBody`, the next hit kept by text offset), and 400 ms after typing
stops (`recolumnSoon`, the caret kept by text offset when anything moved). The
grid's character is the reader font's average, measured on canvas
(`charWidth` → `--col-n`, with the font's space as `--col-sp-n`, both in ems).
An indented line gets `.lt.ci` with `--ind` (grid characters in) and `--lead`
(its own spaces, which stay drawn) and a `text-indent` making up the
difference — no element, since most indented lines are nothing else. Each
piece before a column gap is a `.cc` (`inline-block`, `white-space: pre`,
`min-width` of `--cols` grid characters, a two-character right padding), its
gap's spaces in a `.cg` that takes no width and no height out of the editor
(on the grid a line's leading is in pixels, which a sizeless span still stood
on, dropping the line's text below its number). Cells are measured in the
page's BODY type, `--body-em` (a registered `<length>` property, so `1em` on
`.page-body` reaches every line as pixels): a line set in its own row's size
keeps the page's columns. A line already dressed as its text says is left as
it is (`dressedAs`), and a line with no run of spaces and no indent is passed
over on its `textContent` without serializing it. `rules.js` takes the cells
off a line carrying rule glyphs before wrapping the glyphs, and box rows
(`.rl`) never get cells. A box row's FIRST cell is still set in where the
export indents it (`indentBoxRow`, after the rows are counted for `origin`):
`.rc.ci` with `--ind` and `--lead` from `lineIndent`, drawn as a
`padding-left` of `--ind` grid characters with the `--lead` spaces an
unnumbered row opens with taken back off by `text-indent`. A numbered row's
spaces are its number's, so "Plaintiff," under the party's name, "vs." and
"Defendants." stood flush against the side of the caption box however far in
the export set them. Padding, not `text-indent`, so an empty first cell (a box
the export draws in from the margin) and a rule across its cell take it too:
an indented `.hf` draws its line over its content box only, and `needOf`
(`fitStacks`) counts its padding, since a cell is never narrower than that and
a row that is its own table (`.rt`) would push its bar out past the stack's.
Off the grid and on numbered pages beside the PDF; an unnumbered page beside
the PDF places a box row by its own left instead (below). Once its page is set
on its column grid, every text cell of a box row is set in this way, written
by `fitRuleRows` in px (`padsOf`: as far past the bar before it as the file
has it, the first cell from the margin), which overrides `.ci` until the
row's cells are made again — "A straight rule in the file is straight on the
page", below. Checked in
`test-rules.html` ("a caption on numbered paper"). A line with a column gap is `.line.cols`:
`shapePages` reads those unwrapped (`.cols-measure`, every page at once in
`columnCaps`) and starts the page's fit no larger than its widest column line
fits across the paper, since a wrapped column comes back at the left margin.

`columnCuts` cuts at a gap of 3+ spaces always; at 2 where two lines begin at
that column; at 1 where the line stands beside a SECOND column — since a
justified left-hand column runs right up to it. Both are read per line from
`columnBands(lines)`: a column is where lines begin (text start, or after a
3+ gap, counted from the page's edge), and it runs down the lines that begin
at it, across `COLUMN_REACH` (3) lines or fewer that do not, and stops; a run
of two lines or more covers every line from its first to its last (`stops`,
column → the run's lines). It is a second column there (`second`) with
`COLUMN_FIRM` (3) lines, `COLUMN_FIRM_AT` (12) in or further, and text on both
sides of it on one of them at least. A form's columns are pieces of its page
— the box beside the caption, the party boxes beside a signature — and lines
that only START at a column are an indent, not a column beside another. They
used to be counted down the whole page (`columnStops`, `hasFirmColumn`), and
on the 49 Judicial Council forms in the user's templates (145 pages through
`pdftotext -layout`) that cut prose at a single space 652 times
("ATTORNEY OR PARTY | WITHOUT ATTORNEY", the caption run across the checkbox
items' column 18 thirty lines below); by bands, 8, the cuts at 3+ spaces
(2,313) unchanged. `dressColumns` builds the bands over every line in page
order (a plain line, which begins nothing, still counts for distance) and
reads a plain line only where its own band has a second column. No cut falls inside a span
(`atoms`: the line's pseudonym and spot-keep spans, from `spanRanges` in
columns.js) — `splitAt` splits text nodes only, so a cut inside a name put the
whole name in a cell sized for the characters before the cut, and side by side
squeezed it to a smear.

A JUSTIFIED page in two columns (the user's contract terms: a left-hand
column filling its width, the second at 62) reaches its second column with a
space or two on most lines, and those begin nothing there; the run is only the
lines that fall short of it. Its first three lines were above the first such
line, so out of the band, and were drawn as one line, the right-hand column
straight on from the left. So a second column's band now runs on past its run
(`columnBands`, the `close` of a run): over each line, one at a time, that
LANDS on it — text at the column, one or two spaces before it, text before
those — where the column is TIGHT (a line of its run comes within
`COLUMN_TIGHT`, 4, of it, or a line inside the run lands on it), and over a
line within `reach` that begins a character either side of it (an OCR'd page
sets the column a character off on some lines). A blank line, or one that
does not land, ends it. A form's box, whose labels stand well clear of their
column, is not tight, so the prose beside it is not cut on a space that
happens to fall there; landings PAST the ends do not make a column tight
either, since one line of prose beside a box can put a word on its column by
chance (tested both ways in `test-textdoc.mjs`).

Off the PDF's grid the cells' widths on the font's AVERAGE character did not
hold such a page: a justified left-hand piece runs up to its column, and
capitals run half as wide again, so each piece overran its cell by its own
amount and pushed its own line's right-hand column on — ragged, and run into
the left. Each SECOND column is now placed for the font (`textdoc.placeColumns`,
pure; `columns.alignColumns`): columns within `COLUMN_SNAP` (2) of each other
are one, a line's cut a character either side of one is on it, and the column
stands at the same place down every line beside it — its place on the grid,
or the widest text to its left plus a gutter of `COLUMN_GUTTER` (4) grid
characters, whichever is further, but no further than `COLUMN_STRETCH` (1.5)
times its place on the grid (a line far past that pushes only itself). Every
other place on such a line keeps its grid distance from the column before it,
so a gap or an indent in the right-hand column moves with it; a third column
is placed past the second the same way. The widths are the pieces' own, read
off the font on a canvas (`textEm`, cached per font; a name as it is shown,
the gap's spaces left out, a line the PDF set apart at its own size), so a
pass costs no layout: about a millisecond for a page, where reading them off
the page cost five. `dressColumns` places a page as it dresses it, and
`shapePages` places the pages it fits (after their line sizes, which
`applyPdfTypeSizes` sets there) and the trailer's page it leaves to flow.
The places are written in the page's body type, `--cx` on a cell (its width)
and `--ind-x` on an indented line (where its text begins), both under `.cx`,
which `.page-body:not(.fixed)` reads, so the fit to the paper scales them and
side by side ignores them. A line or cell placed before and not now is put
back on the grid (`unplace`), and `undressColumns` takes the place off with
the cells. `test-columns.html` checks the straight column, the gutter with a
line of capitals beside it, the page set smaller, and a line put back.

Side by side, a page whose every line has both halves begins no line anywhere
but the margin, so `pdfsync.charGrid` had no two lines four columns apart to
fit and the page fell back to `.rowleft`, ragged as above. `pdfRows` kept, on
a row whose halves share a baseline, where each half after the first begins
(`breaks`), and the grid's pairs took a two-column line's right-hand half
too. Both are gone since the form look (below, "A form beside its PDF looks
like the PDF"): the grid's pairs are every piece of type a line carries
(`pdfsync.lineItems`), the right-hand half among them, and `pdfRows` keeps
each row's items in place of its breaks. That page gets a grid, and its
right-hand column stands where the PDF prints it.

The grid unit is `--col-u`: in the flowing view and on pleading paper,
`--col-n` × `--body-em`; side by side `--body-em` is the PDF's body type at the
grid's scale (`--grid-em`, written with the grid). Pleading paper keeps all of
it there: every line starts at the body margin.

A page with NO numbers side by side is set on the export's own grid read back
off the PDF (`pdfsync.charGrid`): for each piece of type a matched line
carries (`rowLayout` returns `rowOf`; `matchItems` finds the items of the
line's row and of the rows beside it in the line, `pdfsync.lineItems`), a pair
(the column the piece begins at, the item's x) — a box row's pieces too, not
one a checkbox leads or one glued to the text before it — fitted Theil–Sen
(median slope over pairs 4+ columns apart, then median intercept) to { x0,
unit } in PDF units; no grid with fewer than two pairs 4+ columns in, a slope
outside 1.5–15 pt, or under 60% of the pairs within 1.5 units. Until the form
look the pairs were each line's first word against its row's left, and a page
of boxes (CM-010's first, SUM-100) had too few of them for a grid. With one (`.cgrid`, `--grid-col` =
unit × scale): every line's left is x0, its indent and cells are in the
grid's unit, so a right-hand column stands where the PDF prints it on every
line; a box row (`.rl`, not cut into columns) is set in by what its leading
spaces fall short of the grid. Without (`.rowleft`): each line at its row's
left as before, its leading spaces cancelled by a negative `text-indent` — the
row's left IS where its text begins, and the spaces on top of it set every
indented line in twice as far. On every grid page a cell whose text runs wider
than its cell (the reader's font set at the PDF's size runs wide) is held to
it by `columns.fitCells`: where the text fits in the blank before the next
column's text a space short of it (`min-width` less one space), it keeps its
own width over the cell's margin and `width` = `min-width` holds the column;
past that it is squeezed into that blank (`scaleX`, no narrower than
`CELL_SQUEEZE_MIN`, 0.75; past the floor `width` is what the squeezed text and
a space need, which pushes the column). Measured and written for the pages
near the reading before the existing slide-back and line squeeze; every cell
with a `width` or a transform is let out before it is measured, and
`clearMatched` undoes both. `test-columns.html` checks each case in a page.

Two more fixes made a two-column page stand where its PDF does. `pdfRows`
keeps an item out of a row when it shares no baseline with anything in it (by
1 pt or 0.15 of the type) and stands a gutter (1.5 × the type) from all of
it: the halves are set to their own leading and sat a few points apart, close
enough for the superscript tolerance to make them one row, which left one of
the export's two lines nothing to match. And `spreadTops` / `holdWithin` take
`spans` ([from, to) in the export's characters, per line): a line clears only
the lines it stands under, by more than `SPAN_SLOP` (3) characters or half the
shorter line, so the halves are never one line pushed under the other — that
push ran the page a third again past its PDF.

The cells are wrappers with no `data-fake`: serialization, Find, the LEAKS
walk and every offset into the page are unchanged. Cost: about 2.5 ms per
two-column page at open, about 0.4 ms per pleading page.

### A drag down a column takes that column (`text-reader.js`, `applyColSel`, `colSelSkips`)

The owner, of a permit's box whose right-hand cell is OCR noise: "I should be
able to select the gibberish text on the right side of the line without it
selecting the left. That is part of what the column should achieve." Each line
is one block, its columns pieces of it (`.rc` cells of a box row, `.cc` cells
and the bare run after the last of them), so the browser's drag from one row's
right-hand cell to a row further down took everything between in the text's
order, every left-hand cell included. A selection is one range, and Chrome
holds one range at a time, so the range cannot leave the left of each row out;
what it paints and copies can.

A left press on a line of two pieces or more (`linePieces`: each cell its own
piece, empty or not; each run of the line's other nodes that carries text; a
box's bars and a rule's runs none) notes the column it is in (`columnAt`: from
that piece's left to the next piece's on the line). Once the drag leaves the
line, `applyColSel` takes, on every line of the page, the pieces that begin in
that span (less 0.6 em, for a cell a character off); a line it takes whole is
left alone, and the others are `.cs-line`, their taken pieces `.cs-pick`. A
run of bare text it does not take (the run after a line's last `.cc`, a
paragraph left of the column) is wrapped in a `.cs-wrap` span for as long as
the column stands, since the stylesheet can reach an element and not a text
node; `clearColSel` unwraps it. The stylesheet makes every child of a cut
line's `.lt` but the taken ones `user-select: none`.

Chrome honours `user-select: none` only in text that cannot be edited: in the
editable page it painted those cells and Backspace deleted them. So the pieces
left out are `-webkit-user-modify: read-only` as well, and the column's own
pieces stay editable. Measured in Chromium with a two-cell table in a
`plaintext-only` host: every line read-only (the column too) held the drag
inside the cell it began in, whether set before the press or during the drag,
and so did a taken cell made `read-write` inside a read-only line (it becomes
an editing host of its own); only the left-out pieces read-only, set before
the press or once the drag left the line, gave the column. That is why the
column is cut only when the drag leaves its line: a drag along one line, or a
click, is the browser's own, and a click's caret is where it always was.

The range still runs through the text left out, so the browser's own edits
over it are refused (`COLSEL_EDIT`): typing, Enter and Tab, a paste, a drop
and any other `beforeinput` (window capture listeners), and a strike,
comment, flag or phrase (each checks `colSel`); the selection pop-up is not
shown over it. Backspace and Delete (Ctrl with them too) and a cut, after its
copy, go to `deleteColSel` instead (the owner: "I should also be able to cut
or backspace the selected text without it affecting the other columns"). It
plans, while the column stands, each taken piece's stretches of text inside
the range (a name it reaches into whole, as a strike takes it; the gap's
spaces and the bars and rule runs never), then takes one undo step, lets the
column go and deletes them. A CELL with text after it on its line (the next
column, the box's closing bar) is made up to its width with as many spaces
as the file's characters taken out of it, a name counted as its pseudonym,
appended to its `.cg` (a `.cc`) or its end (a `.rc`): every column after it
keeps its offset in the file, so `columnCuts` cuts the line where it did and
the box row keeps its bars. A piece at the end of its line takes the line's
trailing spaces with it. A line the column takes whole stays, empty, so the
rows beside keep their places. The page then settles as after a keystroke,
by an `input` event on the body (lines, names, columns, dirty, citations). A copy reads the page as before
(`copyOfBody`) with the text left out added to its skips (`colSelSkips`,
beside the numbered margin's): every text node `inColSel` does not take, a
taken cell's gap unless the piece after it is taken too, the bars and rule
runs, and the line break of a line it takes nothing of, so the column comes
away a line a row with no blank line for a rule between. A swap or a shown
name wholly inside a left-out stretch is dropped, or clipText would write it
in. The browser's own copy (no key) skips unselectable text by itself.

The column lets go (`clearColSel`) on the next left press on the pages, on a
selection that changes its anchor or collapses (Ctrl+A, Find, typing
elsewhere), on Ctrl+A, and on a window resize, which can lay the page's cells
out again. A right press keeps it, for the menu's Copy, and so do presses on
the pop-up and the toolbar. Only the page the press was on is cut: a drag on
into the next page takes that page's lines whole. The ⇄ Raw sheet is one
`<pre>` with no pieces and is not cut. Tested in `test-column-select.mjs`
(a box's right-hand cell under a name, a page in two columns laid out with
spaces, either column, a drag along one line, typing and a strike refused,
Backspace in the box, Delete of the left-hand column and a cut of the
right-hand one, each read back from the saved file, Ctrl+Z, a click and
Ctrl+A after).

### The numbers never move on the grid (`pdfsync.spreadTops`)

`spreadTops(tops, box, fixed)` keeps lines from landing on each other; with
`fixed` (a pleading page's numbered lines) those lines are never moved, and the
lines between two of them are held above the next — spread evenly between
them where they cannot all have their room. On a numbered page the room a
line needs is its TYPE size, not `LINE_BOX` × it: a caption's single-spaced
lines between two numbers are set a type size apart, and a box apiece pushed
each a few points down into the next — and every number after them, until the
numbers down the side were out of step with the PDF's and two stood crowded
together where the push ran out. `holdWithin` takes the same room, or it
pulled the caption back up past its numbers from the foot. Tested in
`test-pdfsync.mjs`.

**…and so does a born-digital page off pleading paper** (`applyMatchedLayout`,
the `clear` it hands `spreadTops` and `holdWithin`; 2026-10-24, the public
contracts batch). Its rows are where the PDF sets its type, and its lines
cleared a `LINE_BOX` apiece all the same: an AIR commercial lease sets its
10-point type 11.5 points apart, 1.15 of it, and each line was pushed half a
point below the one above it, until the foot of the page stood 25 points out
of register with the PDF beside it. The layout audit counted 509 lines out of
register in that lease's first twelve pages, and 466 in a residential lease
set the same way. A line now clears its type size, so a line the PDF prints
closer under the one above than its type is still pushed clear, and a line
the PDF spaces at its type or more stands on its row. A SCAN's lines still
clear their box: its rows are an OCR layer's, sized a line at a time
(`scanLayout`). The line's own box (`boxes`, its CSS line height) and the
sheet's foot (`room`) are unchanged. Measured on the batch's audit (43
documents, twelve pages each at most): lines out of register 509 to 0 on the
AIR lease, 466 to 103 on the residential one, 4,279 to 2,233 over the batch,
most of the rest on scans; words found within 40 points of their PDF word
93.4% to 96.5%. Lines
whose type boxes cross went 51 to 48: eight pairs no longer do, and five now
do where the PDF stacks them closer than a type size of the line above (a
logo's words read by OCR, a form's label under its value).

**…and the lines between them take ONE size** (`pdfsync.evenHalfLines`,
called in `applyMatchedLayout` before the boxes are taken; 2026-10-22). A line
between two numbers used to take its PDF row's own height, and a filer who
crams a sentence into a half line often prints it smaller, so one line of a
paragraph came out half the size of the lines around it, beside the PDF and
on the grid with the pane shut. The owner: "When sentences are tightly packed,
it is choosing to shrink some of the lines, it should not. It should shrink
things uniformly, if needed."

The first answer raised every line between the first and last number to the
body size and, where a gap could not then hold its lines, took the WHOLE
page's type down by the factor the tightest gap needed. A page with a
single-spaced footnote in 8 point (three lines to a gap, raised to 12) was
drawn at two thirds of its PDF's size, every line of it; and a numbered line
kept the body size whatever its row printed, so a footnote's numbered lines
stood half again the size of the lines between them. The owner: "PDF+ is now
displaying the text file font smaller than the pdf size, and the inconsistent
sizing of the text per line remains, although unlike before it seems to be
happening on the numbered lines, rather than between them."

Now (same day): a numbered line takes its own row's size as a half line does
(`numberedRowOf`, read before the sizes are, within `typeSizes`' fifth of the
body still the body). The lines between the first and last number that the
PDF prints under the body size are read in RUNS of consecutive such lines (an
empty line, or one at the body size or over, ends a run; a line no PDF row
was found for, `unread`, standing between two of a run's lines is of it):

- A run that carries a numbered line, or stands in a gap wider than a pitch
  and a half (a picture over several numbers, its small print between them),
  is type the PDF sets small: ONE size for the run, its median, numbered
  lines and half lines alike.
- A run wholly between two consecutive numbers is a line or two crammed into
  a half line: it takes the body size, or as near it as its gap holds beside
  the lines already in it (the sum of their type sizes, as `spreadTops`
  clears them), and never less than its own.

Nothing is ever taken under the PDF's own size, and nothing outside a run
changes: a heading set larger, a stamp above line 1, a footer under the last
number keep their own size. Tests: `test-pdfsync.mjs` ("a half line the PDF
prints small…", "a footnote down the numbers…"), `test-even-half-lines.mjs`
(the body at the PDF's 12 point beside a crammed gap; a footnote's numbered
lines and half line in one size, its PDF's 8 point).

### A picture's words: lines the PDF's text does not carry (`rowLayout`'s `spread`)

The owner: "rarely, PDFs will have pictures in them, this throws off the
spacing, sometimes to the point of dragging text off screen", and "in side by
side it is adding a large amount of white at the end of the PDF, making the
PDF appear longer than the text document. When in PDF mode, this extra white
disappears." A picture's words are in the export (PDF-Linker's OCR of it) and
not in the PDF's text layer, which has only the image. Such a line matches no
row, and `rowLayout` stacked it a pitch under the line before: fourteen lines
of a pasted email pushed every line under the picture down the page and out
of line with the PDF, and enough of them ran past the foot, where the page
grew to hold them (`p.h`) and the PDF's sheet was held open to the same
height (`minHeight`, so the two columns stay one box): 700 to 950 pixels of
white under a 491-pixel PDF page. On pleading paper the same came of lines
under line 28 (offGridTops stacks them off the last number).

Now a run of unmatched lines that a pitch apiece would run past the next
matched line is spread between the two, from under the line above's box (its
type × `lineBox`); one above the first matched line from the top of the page;
one under the last, where `height` is passed, down to the foot (the page's
top margin up from the bottom, an inch at most; the blank lines closing the
page are not counted). Each carries `spread`, its room, and the reader sets
its type to fit it (`spread / LINE_BOX`, no smaller than `SPREAD_FLOOR`, 0.3,
of its size) and its box to no more than it, and no less than its type. On pleading paper the lines under the
last number the PDF does not print are set smaller alike to fit between it
and the foot, a footer the PDF prints keeping its row (`applyMatchedLayout`,
the numbered branch).

At the floor these lines used to stand closer than their type (their box held
to `spread`) rather than move a line the PDF prints or grow the page. Since
2026-10-23 they never do: the owner, of lines drawn through each other on a
caption page, "It should never make lines overlap like this. the PDF never
actually looks like that." Their floor is lower than the page's fit
(`SPREAD_FLOOR`, 0.3 against `MIN_FIT`'s 0.5), so a picture's words fit their
room in all but the extreme case, and past it a line's box is never less than
its type: it pushes the lines under it down, and `holdWithin` brings the
page's lines up to make room, a little out of register — sixty lines in the
inch under the PDF's last line is the test of it. Tests: `test-pdfsync.mjs`
("a picture's lines are spread…"), `test-picture-lines.mjs` (inside, above
and below a picture, sixty lines at the foot, and pleading paper: every
printed line on its row but in the sixty-line case, no line on top of
another, the page the paper's height, no white under the PDF page side by
side).

### No line on top of another on pleading paper (`pdfsync.fitRuns`)

The owner, of a caption page beside its PDF, the party block's four lines
drawn over each other between lines 14 and 17 and the causes of action beside
them printed through each other: "It should never make lines overlap like
this. the PDF never actually looks like that." The export puts more lines
between two numbers than the PDF does there (a caption's column wrapped a line
deeper, a half line on the wrong number), and `spreadTops`, holding the
numbers fixed, shared the space between them evenly at less than each line's
room: lines a few points apart in 12-point type. `evenHalfLines` stops short
of that (a crammed line is raised to the body size only as far as its gap
holds, and never taken under its own size), so it could not prevent it.

Now `fitRuns(tops, clear, fixed)`, called in `applyMatchedLayout` after
`evenHalfLines` and before `spreadTops`, finds each run of lines between two
numbered lines (and above the first, from the top of the page) whose type
sizes add up to more than the space under the numbered line above leaves, and
takes that run's type down alike, by the factor that fits it, no further than
`FIT_FLOOR` (0.4). Only that run changes: the numbers do not move, and no
other line on the page is taken down. On a numbered page a line's `clear` is
now its type whatever its `spread`, so the lines under line 28 the PDF does
not print are pushed down rather than overlapped. This overrides "nothing is
ever taken under the PDF's own size" (above) for the lines that cannot stand
clear of each other at it.

**…counting only the lines that stand over each other** (`spans` on a
numbered page too; `fitRuns`, `spreadTops`' runs, `stackRun`, `runFits`).
The first `fitRuns` stacked every line of a run one under another, and a
caption's two columns are lines side by side: the party block's half lines
and the causes of action the export writes between them ("2. QUANTUM MERUIT;
AND", "3. FORECLOSURE OF") are four lines in one gap but two deep, and were
taken down to half their size, and "ROCKHAVEN ENTERPRISES, INC." with them
(the owner: "The caption involves all the same size text, yet is being
shrunk"). Now a numbered page's lines carry their `spans` (where the line's
text stands across the export's characters, its gutter number aside), and a
line clears only the lines it stands over: in the run, the numbered line
above it (a line beside it starts level with it, as the second column does),
and the numbered line below (a line beside it may stand level with it).
`spreadTops` holds and stacks a run the same way, and `fitRuns` finds the
largest factor the run fits at by search (to the thousandth, never more than
fits). A numbered line with nothing after its number holds no room
(`bare`): its number is in the margin.

**A single-spaced block at the PDF's own spacing** (`pdfsync.ownRowTops`,
`--gn-shift`; `test-own-row-spacing.mjs`; the owner, 2026-11-24: yes to "use
the PDF's own row spacing there"). A proof of service set its 13-point
paragraphs at 14 points' leading on 22-point paper, so the export wrote a line
at each number and one between most of them; held at the numbers and the half
lines, each line had 11 points and `fitRuns` took the block down to 0.7 of the
PDF's size (9.2 pt for 13). Now, where `fitRuns` would take a run between two
numbers down and every line of it holding room has its own PDF row by its
words (`alignLines`, with no window round its number: a block drifts more
than half a pitch from its numbers by its foot, and the row nearest a slot
there is the line above's), set at least most of a line under the one before,
the run's lines stand on those rows' tops, the PDF's leading, at their size.
The block is decided whole: a run beside one so placed whose lines also have
their rows joins it, and a run that would then stand over a line left on its
slot is left on its numbers, so no line stands on another. Lines side by side
(a caption's two columns, rows level) are no block and are left to `fitRuns`.
The margin numbers stay on the grid: a numbered line moved to its row carries
`--gn-shift`, the distance back to its slot, and its number is drawn there.
The plan keeps the shifts (`gnShift`) through both of its cached paths.

**…and a caption's `)` side is no type** (`typeTextOf` in `text-reader.js`;
2026-10-28). The owner, of a complaint whose caption is boxed by a column of
`)`s: "The PDF does not have these weird sizing inconsistencies. And the
counts should be in line with one another." The export put three of the
caption's rows between lines 14 and 15 (") 2. QUANTUM MERUIT; AND",
"ROCKHAVEN ENTERPRISES, INC., a California ) 3. FORECLOSURE OF", and line 14
itself, nothing but its `)`), and each row's span ran through the `)` column,
so every row stood over every other and the party block and the causes of
action were no longer two columns. Line 14's `)` also held a line's room, so
the three were stacked a type size apiece into one pitch, and `fitRuns` took
the two under it to half their size. Now a line's span and its room are read
off its text with the side `)` (the `.rb.paren` bar rules.js draws it as) a
space: a row of the right-hand column alone stands over the right-hand column
only, and a line holding only its `)` holds no room (`bare`), as a numbered
line with nothing after its number does. Test: `test-caption-side.mjs` (the
owner's caption: all of it at the PDF's 12 point, the causes of action at one
left, no line on top of another).

### A pleading line's size is its first piece's, its face only where the face covers it (`pdfsync.firstPieceSize`, `faceCovers`)

The owner, of the same caption page: "I am still getting incorrect sizing
variation (as well as misjudge bolding", and "the bold is being mistakenly
applied accros the entire line. Only the name of the Firm is bold up toop,
not edgcombe w. slyaton. nothing in the party cpation box is bold in the pdf".

A pleading line took its ROW's size (`numberedRowOf`: the row at its number,
or the one its words matched), and a caption line carries two of the PDF's
rows: the attorney block and the court's e-filing stamp beside it, a party
and a cause of action. Where the stamp's row stood nearer the number's height,
the line took the stamp's 9 point and "S. SAUNDERSON EDGERTON" was drawn
smaller than the name under it. Now the line's pieces are found first
(`matchItems`, the margin's numbers left out, the same pieces `planCells`
reads the faces off) and its size is its FIRST piece's (`firstPieceSize`, the
first not glued to the text before it); the row's height only where no piece
was found.

And a line took the face most of its FOUND pieces were set in, for the whole
line, so what no piece was found for took it too: the firm's name in bold
and the clerk's name beside it (a pseudonym in the export, the real name in
the PDF, so never found) bold with it. Now a line is drawn in a bold or
italic face only where the pieces in that face cover 80% of its characters
(`faceCovers`); otherwise the line is upright and regular and each run in
bold or italics carries its own (`faceRuns`, unchanged). A box row's cells
keep their own faces as before. Tests: `test-caption-faces.mjs` (the attorney
block beside a stamp, line 1's stamp nearer the number than the block; the
party block beside the causes of action, single-spaced between the numbers:
all of it at the PDF's 12 point, the firm bold and the clerk's name not, the
stamp's italic line italic and the e-mail beside it not, nothing in the
caption box bold, no line on top of another), `test-pdfsync.mjs`. Tests: `test-pdfsync.mjs` ("no line over another
on pleading paper"), `test-even-half-lines.mjs` case 2 (two half lines
crammed into one gap: those two in one smaller size, every other line at the
PDF's 12 point, none on top of another).

### Measured against thirty public filings (`audit/layout-audit.mjs`, 2026-10-23)

The owner, of the layout so far: "Pull all of these pdfs and use them to perform
tests to improve the results. Run pdf-linker on them to get the text files and
then try to match the formatting." Thirty public California filings (born-digital
pleadings in Times, Century Schoolbook, Georgia and Calibri; GdPicture and
Tesseract OCR'd scans; scans stored upside down; tables of authorities) were run
through PDF-Linker, and each export opened beside its PDF in the reader by
`audit/layout-audit.mjs`, which grades what the reader DRAWS against what the
PDF PRINTS word by word, read by PyMuPDF (`audit/layout-truth.py`, a reading
that shares nothing with the reader's pdf.js): lines drawn over each other,
words off the PDF's size by more than 15%, bold or italics the PDF does not set
(or misses), lines more than 6 points off their row, text past the PDF's
right margin, pages taller than their paper. Over the first twelve pages of each
(about 91,000 words), the first full pass (after the size changes below were
already in) counted 49 overlaps, 153 words off size, 17 / 229 bold drawn / missed,
3 / 554 italics drawn / missed, 957 lines off their rows, 275 past the margin and
2 pages grown, with 79,000 words found where the PDF prints them; the second, 39,
148, 8 / 44, 3 / 71, 693, 48 and 0, with 84,400 found. The changes:

- **A page's items where the page SHOWS them** (`readPdfGridNow`, the viewport's
  transform). A scan stored upside down and shown upright by /Rotate 180 had its
  items read in the page's own frame: its last line read as its first, its lines
  laid from the foot of the sheet up and past it. A whole Proposition 65
  complaint of such pages: 156 lines off their rows, 98 past the margin; now 16
  and 14. (`test-scan-layout.mjs`, the upside-down case.)
- **A scan is known by its invisible text too** (`hiddenTextShare`, render mode 3
  or 7 in the page's operator list; `SYMBOL_FACE_RE` takes GdPicture's
  "GdPictureOCRFont"): an OCR layer in a font that calls itself a face was laid
  out by its OCR's 21-point line heights, every line 360 points too wide.
- **A scan's one size fits its longest line that is no runaway** (`scanTypeSize`:
  within an eighth of the 85th percentile's, a fiftieth to spare): sized to the
  85th percentile, the longest sixth of a justified page's lines ran a
  twentieth past the margin.
- **Bold and italic read off the font PROGRAM** (`pdfsync.fontProgramFace`: OS/2
  weight and selection, head macStyle, the name table's subfamily), where pdf.js
  keeps it: the reader's PDFs open with `fontExtraProperties`, and `noteFaces`
  reads each font once and lets go of its program. A printer's PDF names its
  fonts "CIDFont+F1"…"F4" with descriptor flags of nothing, and they are Times
  New Roman, Bold, Italic: 140 words missed bold and 168 italic on one brief, now
  7 and 2. And Monotype's short names ("TimesNewRomanBdMS", "…ItMS",
  "…BdItMS") are read as bold and italic (`pdfFace`).
- **A pleading line's row by its WORDS** (`pdfsync.nearRows`, before
  `numberedRowOf`'s slot): in a single-spaced block the row at a half line's
  slot is as often the next line's, and none of the line's pieces were found in
  it.
- **The margin numbers told by the page's own number column** (`left`,
  `geom.numberRight`), and the document's body margin the one MOST pages begin
  at (`pdfsync.docBodyLeft`, to two points, the lesser on a tie) rather than a
  median: two pages read, one beginning at 104 and one at 140, made a margin of
  122, and every piece of the first page's text at 104 was taken for a margin
  number — its italics, bold and size lost with it. Twenty-three italic misses on
  one demurrer's caption, now none.
- **Each run on a pleading line at its own size** (`pdfsync.faceRuns`' `em`,
  `columns.putFace`): the attorney's 12-point name, the 9-point "State Bar #"
  after it and the clerk's 7-point stamp beside them, each in its own; only on
  pleading paper (a form's pieces are placed at their sizes already).
- **Five per cent, not twenty, is "the body size" on a born-digital page**
  (`TYPE_SLACK`): its sizes are its fonts', not an OCR's, and a proof of service
  in 10 point under a 12-point body was drawn at 12. A scan is set in one size
  anyway.
- **A line of rule glyphs holds no room** (`RULE_ONLY_RE`, `bare`): a signature
  line is a stroke, and counted as a line of type it took the name under it to
  half its size.
- **Spans in the FILE's columns on pleading paper**: a numbered line's text
  stands after its number and the spaces the file writes after it (`.gutter`),
  a half line's after its own spaces. Counted from the text alone, the two
  were two grids, "City Attorney" (a half line at column 49) and "WAYNE K.
  SNODGRASS" (line 20, at 0 of its own) stood side by side, and neither moved
  off the other.

The audit itself: `node audit/layout-audit.mjs CASE_FOLDER [--pages 1-12]
[--doc TEXT] [--out FILE.json] [--lines]` over a folder PDF-Linker has run on
(its `pdf_linker.log` names each PDF's export); each export is read in an
origin-private folder of its own with its PDF and the key, side by side. The
report names real text and stays on the machine. Residuals: lines on pleading
paper stand on their numbers where the PDF sets a single-spaced block at its
own leading, a few points off (by design: the numbers come first; since
2026-11-24 a block that could not stand there at its size stands on the PDF's
rows instead: "A single-spaced block at the PDF's own spacing", below); a page whose
export PDF-Linker scrambled (a four-column service list on a leaning scan)
cannot be drawn better than its export.

### A scan in one size (`pdfsync.scanLayout`, `scanPage`, `scanTypeSize`)

The owner, of a scanned AIR lease page beside its PDF (its header: "REVIEW:
201 word(s) of this page's OCR layer were CORRECTED to this run's own
reading"): lines a third of a page apart, runs of others crushed to a few
pixels between them, every line in a size of its own and run off the right
edge — "When it creates this level of spacing issues, and font size problems,
it ceases to be useful."

A scan's text is an OCR layer: its words are sized by each line's box,
ascenders to descenders (well over the type the scan prints), a line at a
time, and a leaning page's rows come apart and run together. Where the export
is the run's own reading of the page, half its lines share too few words with
any row to be matched, or are matched a few rows off. `rowLayout` took every
match as it came, and the lines between two matches too close together were
spread into what room was left (the picture's-words rule above) at a fraction
of their size.

A page is a SCAN (`scanPage`) where most of its PDF's characters are set in a
font that names no face (`ocrLayerPage`, the test `formTypeOver` already made,
kept per page in `info.scans` as the grid is read), or where its export
header's REVIEW clause names its "OCR layer" — the one way to know a scan
whose OCR layer is set in a face of its own (Acrobat's invisible text). Not a
scanned court form read in its blank's type: its rows are the blank's.

Such a page (not numbered) is laid out by `scanLayout` instead of
`rowLayout`:

- ONE SIZE for every line: `scanTypeSize`, the size the page's longer lines
  (the 85th percentile of those of 24 characters or more, measured in the
  reader's face) fit across the PDF's text in, no more than a tenth over the
  document's body size; and `scanLayout` takes it down further, alike, where
  the page's leading cannot hold it (its box at 0.9 of the leading).
- The page's LEADING is read off the whole page: the PDF's printed block, its
  first row to its last, over the export's lines (a blank line half a line),
  so a few matches in the wrong place cannot set it.
- ANCHORS: the longest chain of matches (a dynamic programme over them) each
  within a sixth of the block (or four lines) of where the even leading puts
  it, each pair leaving the lines between them at least 0.9 of their box and
  no more than half again the leading (plus half a line). The PDF's first and
  last printed rows anchor the page's first and last lines where they agree
  with the chain, so a page with no anchor worth the name is set evenly from
  the PDF's first printed line to its last.
- Between two anchors the lines are spaced evenly, a blank line half a line
  (none where that would leave the text lines less than their room). Above
  the first and under the last, at the leading, closer where it would run off
  the paper. An anchor stands at its row's left, the rest at the margin, as
  in `rowLayout`; only anchors' rows are handed on (`rowOf`), so the page's
  character grid is read off lines that are where they are said to be.
- No pieces cut or placed, no faces (an OCR layer has none): the page is set
  as a poor scan is.

A numbered scan keeps its numbers' grid and takes the one size alone
(`scanTypeSize`, unless the numbers are the paper's own, `geom.scan`, which
keeps the document's body type as before); the flowing view
(`applyPdfTypeSizes`) gives a scan's lines no sizes of their own either.
Tests: `test-pdfsync.mjs` ("a scan's lines stand a line apart…": a match
eight rows off is no anchor, one size, the size the leading holds, nothing
matched set evenly), `test-scan-layout.mjs` (the reader: one size, no line
crushed and no gap of several, first and last on their rows, nothing past
the PDF's right margin, the paper's height; a born-digital page unchanged).

**A scanned page of a ruled TABLE** (`scanTypeSize`, `scanLayout`, the
`room` of a rule line). The owner, of a scanned exhibit's four-column table
of violations beside its PDF: "The text words are much smaller than the
pdf." Measured on a table of that shape (8-point cells on a 9-point
leading, ruled all round, its page number at the foot): set at 2.46 px where
the born-digital copy of the same page is set at 4.97, half the PDF's type.
Four things set it apart from a page of prose:
- **Its rows are no evidence of the type's size.** `scanTypeSize` fitted
  the page's longer lines across the PDF's text, and a table's rows are its
  longest lines: a hundred and fifty characters of cells padded to their
  bars, where the reader lays a box on the page's character grid, its bars
  at the PDF's rules (rules.js), whatever its type. A line carrying a box
  glyph is left out of the measure. The type is the page's body size, as a
  page with fewer than three lines to measure is.
- **A rule takes no line.** `scanLayout` counted each rule (and a row of
  empty cells) a line of text, a table ran a line taller for each, and its
  lines were matched to the scan's rows with their bars, which no row
  carries. A line of nothing but box glyphs is now a blank line (half a
  line), and lines are matched by their words alone, so each row of the
  table anchors where the scan prints it. The room a blank line is handed is
  what it takes (`u * step`, half a step), and the reader's `room` for a
  scan's rule-only line is that room, not a box at its type: given a box, a
  table's rules pushed every row under them down a line.
- **The page's white is no leading.** The leading was the printed block's
  height over the export's lines, and a table half a page long with its
  page number at the foot gave a leading of 32 points: no line of the table
  stood near enough to where that put it to anchor, and the table was spaced
  evenly down to the foot. Where that span is more than half again the
  scan's own leading (the median step between two printed rows), the scan's
  own is used.
- **The page number stands at the foot.** The page's last line, matched to
  the scan's last printed row, stands at that row: no anchor reaches across
  the white above it, and it was set under the table.

Measured after: 4.93 px (the PDF's 8 points less the OCR's own reading),
each row of the table on its scan row, and the page number at the foot.
`test-scan-layout.mjs` ("a scanned page of a ruled table").

**A scanned table whose cells lean** (`scanLayout`'s scan leading). The
owner, of a scanned invoice table (five unruled columns, thirty rows, a
total and the page number at the foot) beside its PDF: "The viewer shows
this chart as way too small" — the table at half the PDF's size, its rows
packed into the top half of the page. A scan's OCR reads each cell a point
or two above or below the one before it, and two pieces on baselines more
than a seventh of their height apart and a gutter apart across are two rows
(`pdfRows`, for a page set in two columns): each cell was a row of its own.
The scan's own leading, the median step between one row's top and the
next's, was then the step between two cells of one line, a point or two;
the leading held the type only at the floor (`minFit`, half), and the
anchors were spaced at it. It is now read down each COLUMN of type: every
piece of every row (its items; a row with none by its left), grouped by
where it begins across (within a row's height), each piece's step to the
next below it in its column (more than 0.6 of a row's height), and the
LOWER QUARTILE of those steps, since a ruled table's cells wrap a few lines
at its leading and most of a column's steps can be the gaps between its
rows. A leaning row's cells are each in a column of their own, so the lean
never reaches the step. A synthetic copy, each cell a point lower than the
one before: 6.5 points (a point and a half: 4.1) where the straight scan is
8.3; now 8.3 at either, every row on its scan row. `test-pdfsync.mjs` ("a
leaning scan's table") and `test-scan-layout.mjs` ("a scanned invoice
table").

### A form beside its PDF looks like the PDF (`placePages`, `columns.placeLine`, `pdfsync.lineItems`, `pdfFace`)

The owner, in chat: "I want to use PDF viewer to compensate. Even if the
underlying text file has a wider row, I want PDF viewer to show me something
that looks as much like the pdf as possible. The underlying text file can
deviate as needed, so long as it is not misleading or confusing to the claude
model reading it." And, of everything here: "Line numbering is still
paramount in the text file and in the viewer." So the export stays laid out
for a model to read, and the reader, side by side, is what looks like the
form — without ever moving a line. Every export line is still one line, in
its order, on its own row: a piece of it moves ACROSS and takes its own size,
never up or down, and a smaller piece sits on the line's baseline, not on the
baseline of the row the PDF printed it on. Pleading paper is neither cut nor
placed: its lines stand on their numbers in the reader's own type, and take
the PDF's weight and slant alone, run by run (below).

**A checkbox is one piece, in both views** (`textdoc.checkboxRanges`,
`checkboxState`; `columns.dressCheckboxes`). PDF-Linker writes a box as
`[   ]`, `[ X ]` or `[ ? ]` (`[ ]`, `[X]`, `[?]` in older exports). The empty
one's three spaces are `COLUMN_GAP`, so the columns cut inside it — on CIV-110
"(TYPE OR PRINT NAME OF [   ] ATTORNEY" drew as "[" … "]ATTORNEY", and
"[   ] Plaintiff/Petitioner [   ] Defendant/Respondent" put a "[" at the end of
one cell and "] Plaintiff/Petitioner [" in the next. A mark is an atom of
`columnCuts` now, whoever asks (`columnBands`, the char grid's pairs, the
cells), so no cut and no column begins inside one. `dressColumns` wraps each
mark, on every line, a box row's too, in a `.cb` span (its state in
`data-cb`: `x`, `?`, none for empty) before anything is cut, and the
stylesheet draws it as a square 0.74 em on a side at the line's own type size,
from the baseline to about a capital's height, an X or a ? in it. The mark's
characters stay underneath, transparent: the box takes exactly the room its
text does, so every width worked out from the text (the cells' grid,
`placeColumns`, a prefix side by side) is the box's, and the span carries no
`data-fake`, so a save, a copy, Find and the LEAKS walk read the mark as they
always did. It is an inline-block, so no line wraps through it, and NOT
`contenteditable=false` like the rule spans: in the editor (`body.editing`)
the mark is drawn as the text it is, to be typed into — an X typed into a box
makes it a ticked box on the next pass, and a mark typed into something else
is text again (re-derived on every pass, like the rule spans). Tested in
`test-textdoc.mjs` and `test-columns.html`, in both views.

**A form banner holds no box, and an older mark beside a new one is the
OCR's** (`textdoc.isFormBanner`, `checkboxRanges`, `dressCheckboxes`,
2026-10-30). PDF-Linker's note heading a form page ends "1 unreadable
([ ? ])]", naming the state it counted, and the reader drew a box in the
banner. And on a scanned form the OCR's own reading of a printed box, "[ ]"
or "[X]", stood beside the five-character mark PDF-Linker wrote for that box
and was drawn as a second one. Both are text now: a line that is a form
banner (`[fillable …]`, `[printed …]`) is given no box, and on a line that
carries a five-character mark the three-character spellings are not marks;
an older export, which writes only the three-character ones, is drawn as
before. PDF-Linker now drops those readings itself on a recognised page
(its *Court forms filled with ink* notes, "…and the OCR's reading of a box's
outline is not text"); this covers an export it wrote before that. The
owner reported the shapes "[ X ] _]" and "CJ [   ]", which are PDF-Linker's
to fix and are not marks here either way.

**Each piece where the PDF prints it, at its own size** (`pdfsync.rowItemsNear`,
`lineItems`; `text-reader.js`, `planCells`, `placePages`; `columns.placeLine`,
`lineMap`). pdf.js hands a page's text over as ITEMS, a run of type each — a
new one wherever the form leaves a gap or changes face — and a line's text
carries them in order. `pdfRows` keeps each row's items (with the item's font
id); a matched line's candidates are its row's and those of every row whose
span down the page overlaps it that no other line was matched to, less any
standing over one of its own across the page (a line above or below) — the
export writes CIV-110's "causes of … [   ] Plaintiff/Petitioner" as one line,
and the PDF prints the labels two points lower, a row of their own.
`lineItems` finds each item in what the line SHOWS (the real names, as the
PDF prints them; `lineMap` carries a place on screen to its place in the file,
under the fakes) by its first words, up to three, in order after the last one
found, so two items that open alike are told apart; where its text begins (its
"(" of "(date):" where the line has it too) and at what x; and where its piece
begins — the same place, or a checkbox a space before it, since the PDF draws
the box and its item is the label. A piece begins only after a space and never
inside a pseudonym or a spot keep: an item glued to the text before it (a
superscript, a link inside its parentheses) is marked `glued`, counts for the
line's face and begins nothing; an item of a row beside the line has to be
found by four letters or more. On CIV-110's first page it finds 133 pieces on
63 rows, every one where it belongs. The page's char grid is fitted from the
same pieces (above), so a page of boxes whose every line begins at the margin
— CM-010's first page, SUM-100 — has a grid now, and its boxes stand on it.

The line is cut wherever a piece begins (`planCells` writes the cuts on the
line as `__grid`, { text, cuts }; `dressColumns` adds them to the column cuts
while the line is the text they were planned for, `gridCuts`) — so a label the
export joins to the text before it with ONE space is a cell of its own (CIV-110
line 46: the 7-point footnote and, after a single space, the 9-point "Attorney
or party without attorney for" printed at 353.6). `placeLine` gives each cell
the min-width that puts the piece after it at its place (so `fitCells` still
squeezes a piece too wide for its room, unchanged), its own size and its own
face where they are not the line's; the piece after the last cut is no cell,
so the line takes ITS size and face on its `.lt` (the `.line`'s box, which the
spacing down the page is worked out from, stays the row's — `spreadTops` and
`holdWithin` get the same sizes as before), and the first piece is placed by
the line's own left. A piece no item claims (PDF-Linker's notes, a word the
run changed) keeps the grid's place: on the export's grid read off the PDF
(`.cgrid`) its column there, on a page without one the reader's grid on from
the piece before. Sizes: a piece's item's own, the line's within a fifth of
it — and the line's here is its ROW's own height, not the page's body that
`typeSizes` takes a row within a fifth of to be. A piece standing at the PDF's
x and drawn at a size not the PDF's is a width not the PDF's: SUM-100's body
is about 7.5 points, its 9-point "(For proof of service of this summons, use
Proof of Service of Summons (form POS-010).)" was drawn at 7.5 and came out
with gaps between its pieces.

A page laid on pleading numbers is not cut, faced or placed (`planCells` runs
only off the numbers), and nothing here touches `tops`. Checked in
`test-form-look.mjs` (the real reader, both PDFs made in the page): a form
page's lines read back in their order, stand down the page in it, and each is
one line high with every piece on its baseline; a pleading page's numbered
lines stand exactly at `pleadingGeometry`'s line tops. Against origin/main the
pleading's 28 numbered tops are the same to the last digit, and on seven forms
brought to the reading a page at a time — CIV-110 (115 lines), POS-010 (119),
CM-010 (214), SUM-100 (86), MC-011 (247, its numbered fourth page among them),
PLD-050 (69) and LASC CIV 109 (330) — every line's top, line height and order
is the same.

**The PDF's own face** (`pdfsync.pdfFace`, `faceKey`; `text-reader.js`,
`noteFaces`, `mostFace`, `boxCellFaces`). pdf.js's text content says only which
of three families a font falls in (`styles[fontName].fontFamily`: serif,
sans-serif, monospace); its NAME ("QZRSCC+Arial-BoldMT") is on the font object
pdf.js loads to draw the page, in `page.commonObjs`, and the weight and slant
are read off that name — pdf.js's own `bold`/`italic` are set only on a font it
put a system face in for. The page in the pane is normally drawn before its
grid is read, which loads its fonts; where it has not been, the page's
operator list is asked for once (`getOperatorList`, 4–76 ms of worker time a
page measured cold on six Judicial Council forms, the first page of a
document dearest; it was never needed opening those six), and each font id is
asked about once, kept on the PDF's reading (`info.faces`, since a PDF told to
put down what it holds lets its fonts go). The name maps to faces the machine
may have: Arial, Helvetica, Liberation Sans (cut to Arial's widths), Arimo,
then sans-serif; Times New Roman, Times, Liberation Serif, Tinos, serif;
Courier New, Courier, Liberation Mono, Cousine, monospace; a face a filing is
commonly set in (Calibri, Cambria, Garamond, Century Schoolbook, Book Antiqua…)
first where the machine may have it. A line takes the face most of what it
carries is set in (not its matched row's alone: CIV-110's caption line is three
of the PDF's rows, and was matched to "FOR COURT USE ONLY", in bold italics);
a box row's cell (`.rc`) takes its own where it differs, and every other run
of the line set otherwise takes its own in a wrapper (below). No face for
a symbol font (Wingdings' "o" is a box), an OCR layer's GlyphLessFont or a
Type 3 font: the type is in the scan, and a line carrying no face is not cut
or placed either — an OCR's words, and the reader's own face, as before.
(Since "A scanned form in its blank's type", below, a scan of a court form
PDF-Linker holds the blank of takes the blank's type instead.) A line
the PDF does not print keeps the reader's face, as the flowing view does.
Widths are kept per FONT (`textEm` keyed by weight, slant and family) and a
faced line or cell carries its face's own space as `--col-sp-n`, which its
indent and `fitCells` read.

**Bold and italic, run by run** (`pdfsync.faceRuns`, `columns.faceLine`,
`.fc`; `pdfsync.numberedRowOf`, `planCells` with `place` false). The owner,
in chat, asked for per-run faces on every matched page, pleading paper
included, having weighed a Markdown export against it and kept the exports
plain text: PDF-Linker's scrub, the key's round trip and leak scans, and this
reader's character grid all read plain lines, and the PDF beside the export
already carries the faces. Until then a face was a CELL's: a form line was
cut at each PDF item and each cell took its item's face, so a face that
changes in the middle of a word (a name in italics and its "'s", a footnote's
number) was lost in the piece before it, and a pleading line, never cut at
the PDF's items, had no face at all. Now the faces are the RUNS'. `faceRuns`
turns the items `lineItems` finds in a line, glued or not, into runs in file
offsets: each from its item's text to the next found item's, or to the end of
its own text where the next is more than two characters further on (an item
the line does not carry between them) or there is none, that end moved to the
nearer edge of a word it would fall inside, since pdf.js's spacing and the
export's differ by a character here and there and a face that stops a letter
short of a word's end reads worse than one that runs a letter long; a run
never begins or ends inside a pseudonym or a spot keep (one beginning inside
begins after it, which keeps the face before it), and one whose face is not
known is left out. `faceLine` wraps each run set otherwise than its line in a
`.fc` span carrying that face, INSIDE whatever holds the run (a cell, a
cell's gap): the wrapper holds text, pseudonym spans, spot keeps and checkbox
marks and never a cell, so the columns' arithmetic — the cells' widths side
by side — never sees it, and a line carrying a rule glyph keeps the line's
face throughout, since `dressRules` reads its glyphs off top-level text
nodes. The wrappers carry no `data-fake` and are re-derived on every pass
like the cells (`lt.__faced` keys the text and the runs, so a line faced as
its runs say is left exactly as it is); `undressColumns` strips them before
a line is cut again, `spanRanges` reads through them, `unplaceLine` takes
them off, and since facing moves text nodes `placePages` and `unplacePage`
put the caret back by its offset, as a recut does, and never while an input
method is composing. A box row's cells still carry their faces themselves:
`rules.js` makes the cells afresh on every pass. On a numbered page the row
for each line is its number's row, the row its words were matched to
(`offGridTops`, which now says which row), or the row at its half line
(`numberedRowOf`, which `pdfIndents` reads too), the margin's own numbers
left out of the pieces (`matchItems`' `skip`: a "12" in the body would be
found for one, and the line's real pieces, looked for past it, never found);
`planCells` with `place` false cuts and places nothing, and its faces carry
no family, which `putFace` reads as the weight and slant alone, a regular one
written explicitly so a regular run inside a bold line reads regular. So a
pleading's lines stand on their numbers in the reader's own type and at their
row's size, bold where the PDF is bold and italic where it is italic, and
`placePages` no longer gates on a page having lefts. The PDF's family was NOT
applied on pleading paper at first: the owner asked for bold and italics, and
a family change was thought to move a caption's space-laid columns.

**…and in the PDF's family** (`planCells` with `place` false; 2026-10-28).
The owner, of a complaint in Times beside its text in the reader's Georgia at
the PDF's point size: "I think the font is slightly bigger in the text than in
the pdf." Georgia runs about an eighth wider than Times and stands taller in
its lowercase, so the text read as larger type, its long lines ran past the
sheet's edge ("…Wyndham Jocelyn, D") and a caption's parties across their `)`
side. Now a pleading page's faces carry their family as a form's do, and a
line no piece of the PDF was found for (a stamp read off its picture, a line
the PDF does not print) takes the face most of the page's items are set in,
upright and regular, so no line stands in the reader's type among the PDF's.
The caption's columns did not move: its rows are a box on the page's grid
(rules.js), measured after the faces are on. A scan still has no face (its
OCR layer's GlyphLessFont), and keeps the reader's. Test:
`test-pleading-face.mjs` (the reader set to DejaVu Serif, standing in for
Georgia, which the test machine lacks; a PDF in Times: the body and caption in
Times, each line ending within six points of the PDF's, no party against its
side — on the code before, the lines ran 65 to 85 points long). Measured on the two
test pages: the form's pieces where they were to the pixel, the pleading's
28 tops unchanged, both pages planned in a few milliseconds. Residuals: an OCR
layer's type has no face (GlyphLessFont), so a scan takes none; an item
`lineItems` does not find (its first words not in the line) leaves its text
in the face of the run before it. Tested in `test-pdfsync.mjs` (`faceRuns`,
`numberedRowOf`, `offGridTops`' rows), `test-columns.html` (a run's wrapper
inside a cell; a numbered line's faces alone, nothing placed) and
`test-form-look.mjs` (the form's "Clerk" in italics with its glued ", by"
regular; the pleading's heading and party in bold and one word of its body
in italics, nothing moved, and the runs kept with the pane shut, since a
matched page keeps its side-by-side look there).

**A box's bars on the PDF's grid** (`rules.ruleGrid`'s `place`, `planStack`,
`needOnGrid`, `.gridfit`; since the page grid, `pageGrid`'s `place`,
`solvePage`, `needOnGrid` and `.fit`, the same rules for every row of the
page). On a page laid on the export's grid read off the PDF
(`.cgrid`, `body.__charGrid` in px) a bar the file sets at column c is the
PDF's rule at x0 + c × unit, to within half a character, so each column of
bars is set there at the least: the box is the PDF's box, however little of it
its text fills. Measured there, a cell needs its TEXT and a space, not the
spaces it ends with: in the PDF's own face at 9-point bold those ran wider than
the grid's characters and pushed CIV-110's notice past the PDF's rule. And a
`white-space: pre` table cell is never narrower than its text and those spaces,
whatever width it is given, so such a row is a fixed table (`.gridfit`) at the
width its cells and bars add up to, the spaces running on unseen.

There each row's first bar stands at its OWN column (`ruleGrid`'s `heads`): a
stack of rule rows is often two boxes, one under the other's side —
SUM-100's notice under the court's box, the case number's box under that —
and the one lead every row shares in the flowing sheet stood the notice's
left side under the court box's, 259 px in, and its right side off the
sheet, once SUM-100 had a grid. (The flowing sheet shared one lead until the
page grid: there it drew SUM-100's notice 88 px in, under the court box, and
now each row's first bar stands at its own column in both views.) No column is placed more than a character
(`slack`, the grid's unit) past the furthest right the PDF prints type on the
page (`reach`, `__charGrid.right`: a form's number and its page count end at
the right margin, where its boxes do): the grid is a fit and runs a little
wide at the far side of the page (PLD-050's right side stood 8 px past the
PDF's rule), and PDF-Linker widens a box to hold a notice in small type, so
the bar its text pushes out stands far past the PDF's rule on the grid
(SUM-100's, 37 px, off the sheet). A form whose type stops a little short of
its box's side keeps the grid's place (LASC CIV 109's table, 5 points). And a
stack whose every row the layout slid back into its indent before its box
was fitted (its `─` runs, at their glyphs' own width, ran past the sheet)
has no record of where its rows were laid; on the grid it now stands at the
left they were slid to and is squared up there (MC-011's TOTAL boxes, whose
sides missed their own top and foot by 47 px, on origin/main as well). A
slid row's top is still the one the layout wrote, so it is made as tall as
the gap to the next row like any other, and the box's sides meet.

Measured against the PDF's rules (read off its operator list for the
measuring, at 0.9837 px a point), left to right, px: CIV-110's caption 35,
389, 567 against 35.4, 389.5, 566.6 (it was ~461 px wide against the PDF's
~532, its inner column ~355 px in against ~389); SUM-100's notice 32, 565
against 35.6, 566.6, its court box 430, 565 against 424.5, 566.6, its case
number's 358, 565 against 357, 566.6; MC-011's SHORT TITLE box 35, 391, 567
against 35, 390, 567 (origin/main 36, 266, 403), its TOTAL boxes 483, 566
against 483, 567 (origin/main: their sides 436 to 501 and 483 to 549, no box
square); CM-010's 32, 216, 386, 567 against 35, 221, 390, 567; LASC CIV 109's
second page 32, 94, 197, 499, 565 against 35, 97, 195, 496, 567 (origin/main:
no grid, bars ragged to the sheet's edge); PLD-050's 33, 391, 566 against 35,
390, 567. Off the grid, and on pleading paper, a box is its cells' own as
before. Tested in `test-rules.mjs` and `test-rules.html`.

Refused: reading the rules off the operator list (`constructPath` and
rectangle ops) to set the bars exactly. It costs the page's operator list
(4–76 ms of worker time a page, on top of the draw's own) and a walk of the
transforms to bring each path to the page, and the grid, held to the page's
type, already lands within 5 px of the PDF's rules on these forms, most of
them within 2 — and a form's drawn rectangles are not always the boxes the
export drew (a widget's own frame, a shaded band).
Also refused: moving a piece up or down to the row the PDF printed it on (the
line rule), and a face on pleading paper (laid on its numbers; Times beside
Georgia would read closer, but nothing about the numbered margin is to move).
Not done yet: the text inside a drawn box's cells is not cut into pieces — a
box row is a table, and its cells take the PDF's faces but keep the export's
spaces — so CM-010's case-type list, inside its box, stands narrower than the
PDF's three columns, and SUM-100's "SUMMONS", in the first cell of a row of
the court's box, is set small. (Where a cell's text BEGINS is the grid's
since the page grid — as far past its bar as the file sets it — so "SUMMONS"
now stands over its column rather than at the cell's left.) Cutting a cell
would go through `fitRuleRows`' measuring as well as `placeLine`.

Costs, measured in Chromium on CIV-110, POS-010, SUM-100, MC-011, CM-010,
LASC CIV 109 and PLD-050, every page brought to the reading in turn: finding
the pieces, fitting the grid on them and planning them (`matchItems`,
`charGrid`, `planCells`) 3.5–10 ms a page, the first page of a session (the
code and the faces new) counted in, 2–4 ms on a warm page — on top of the
page's existing `rowLayout`, 20–40 ms on these dense forms; the placing pass
(`placePages`) 1.5–6.5 ms a page a pass, the most the first time a page is
cut by its PDF's items (`dressColumns` again). The fonts' operator list was
asked for no time on any of them. `window.__textReaderFormLook()` reports
these. Fitting a laid page's boxes (`fitRuleRows`) is 1–37 ms a page, almost
all of it the browser laying the page's tables out again once their widths
are written — measuring every cell's text on the grid (`needOnGrid`) is
0.6 ms for CIV-110's 103 cells, 1.3 ms for LASC CIV 109's 251 — and stays
within 9 ms of origin/main's on the same page either way (CIV-110's
first 9.4 against 3.8, CM-010's 22.5 against 15.8, LASC CIV 109's second
36.6 against 27.7; MC-011's third 9.2 against 19.4, SUM-100 10.8 against
11.8): a page laid on the grid now has boxes to fit where origin/main left
it ragged.

**A piece is found in the text it is cut in** (`matchItems`, `planCells`).
The owner, in chat: "The grid layout should never cause extra space between
letters in a single word." A line the file numbers carries its gutter number
in front of its text (`.gutter`, then `.lt`), and the pieces were found in the
whole line's `textContent` — gutter and all — while the cuts and places are
offsets into `.lt` (`lineMap`). On a numbered page that is laid by its
numbers this never mattered (placePages leaves it alone), but a numbered
export beside a PDF whose margin numbers are not text (drawn, or a layer
without them) is laid by its words like a form, and every cut stood the
gutter's width early: "Mari|gold", "Pla|intiff", "Sep|tem|ber", each piece
placed and sized on its own, with a gap where the PDF's next piece began.
`matchItems` now reads `.lt`'s text (`shown`), and `planCells` and the line's
lead (in the plan and in `placePages`) read the same. `test-form-look.mjs`
holds a pleading whose PDF has no numbers in its text and splits two lines'
words into pieces: no gap between a word's letters, no cell ending inside a
word.

**The margin numbers hang in the margin on a page laid by its words.** A
numbered line is two grid tracks, the gutter's (`--body-x`, the PDF's body
margin) and the text's. On a page whose PDF's numbers could not be read, each
line is laid at its PDF row's left, which is where the row's TEXT begins, so
the gutter track was drawn from there: the number in the body and the text a
whole margin (57 px at a 480 px page) further in. Standing every line the
gutter's width to the left of its row fixed that and broke the margin on a
page laid row by row (`.rowleft`), where each line has its own row's left:
an indented paragraph took its number in with it, so the numbers jumped
right line by line. Now (`p.gut`, `rowInd` in the write pass): on a `.cgrid`
page every line has the grid's one left, its indent being the file's spaces
on the grid, and the line stands the gutter's width left of it; on a
`.rowleft` page the line stays at the page's left, its number in the
margin's one column, and its text is set in by the row's indent past the
margin through `.pind` / `--pdf-ind`, as a pleading's own indents are. The
spill pass passes such pages by (the squeeze brings an overrunning line
back). `test-form-look.mjs` checks both on pleadings whose PDFs have no
numbers in their text: the text where the PDF prints it, an indented
paragraph set in, every number in one column.

**Only a piece the PDF sets apart is put where the PDF puts it**
(`pdfsync.standApart`, `APART_EM`). The owner, in chat: "It shouldn't
exaggerate spaces between words. Indentation should be reserved for the
beginning of a sentence. Currently it is causing visual gaps between words
that don't appear in the pdfs." A PDF sets a line of prose in several items
wherever its face changes, a kerning run breaks or a justified line's words
are spread; each was a piece set at its item's x, so wherever the reader's
font ran a hair narrower than the PDF's, a gap opened between two words, and
the file layout (`autoLayPage`) wrote those gaps as spaces. Now a found item
starts a piece only where the PDF leaves a gap of at least one type height
(a column's) after the item before it: `planCells` places only those (the
line's first piece always), the rest following the word before them a space
on; `autoLayPage` writes only those, so a line's spaces between words are the
file's own; and the character grid (`charGrid`'s pairs) is read only off
those, a justified line's spread words being no evidence of where the file's
characters fall. And `pdfRows` joins two items that touch on the page, in one
size, without a space in the row's text: a word set as "Plain" "tiff" is one
word, or the line it is shares no word with its row and is matched to none
(a superscript against its word keeps its space). `test-form-look.mjs` holds
a justified line (word spaces of 0.8 type heights) and checks no two words a
space apart in the file are drawn more than a wide space apart. (Since "A
scanned form in its blank's type", below, `planCells` also places an item set
in another size than the one before it, `sizeSteps`; the file's spaces and the
character grid still go by `standApart` alone.)

**A pleading's caption: the attorney block at the margin, the clerk's stamp
at the right** (`pdfsync.captionAlign`, `.cap-r`, `.cap-split`). The owner:
"The law firm name, attorneys, emails, address, phone numbers are always left
aligned. But frequently PDF viewer is mistakenly heavily indenting them.
Likewise, the stamp in the top right is always right aligned." On a numbered
page that is its PDF's first, the lines above the court's title are read by
their words: one carrying a filing stamp's (Electronically FILED, Superior
Court of California, Clerk of Court, Deputy, By, a date and time …) is the
stamp's and stands against the right margin; one whose last column (after
`COLUMN_GAP` spaces) is the stamp's carries both, the attorney's words at the
margin and the stamp's at the right (a flex row, `space-between`); every other
is the attorney block's, flush at the margin. None takes an indent off the
PDF's rows: the stamp is printed over the same heights, and the row nearest a
number was as often its as the line's (`pdfIndents` read "TEASDALE-VANE LAW"
off the stamp's row, 270 px in). A lone clerk's name ("Edgecombe W. Slayton,")
is the stamp's too where it stands over the stamp's line of the clerk's
office ("Executive Officer/Clerk of Court"), as a stamp sets it: a person's
name alone (`PERSON_RE`), with nothing an attorney's line carries (`SBN`, an
email, a phone, a firm's LLP — `ATTORNEY_RE`). `test-form-look.mjs`
prints a stamp on the sample pleading, its second line at line 2's very
height with the firm's name under it. And `docBodyLeft` counts a PDF's rows
read as well as its numbers in what it keeps its answer by: a poor scan's
margin, read before any row had arrived, was kept as none for good.

**…and laid on the paper's numbers** (`scanGeom`, `geom.scan`). The owner,
next: "The added numbers from number lines are not uniformly spaced with the
half spaces baked in." Laid by its words, each line stood on whatever row of
the scan its words matched, so the numbers ran unevenly and a half line stood
wherever the OCR had put it. Such a page now takes the numbered path with a
grid of its own: `scanGeom` fits line 1's top and the pitch (`slotFit`) to the
rows the page's numbered lines' words matched (`rowLayout`), else pleading
paper's own (line 1 an inch down, 28 lines to an inch from the foot); every
number then stands a pitch below the last (`slotTops`), a half line halfway
between its two, with no line pulled onto the scan's rows (`offGridTops`
passed by), every line in the document's type, no face, and no indent but the
file's own spaces (`pdfIndents` passed by). `test-form-look.mjs` puts three
lines of each such test PDF a few points off the pitch and checks every
number a pitch below the last. The grid is kept on the paper (`PAPER_MARGIN`,
an inch): line 1 between half an inch and two inches down, and the pitch no
more than leaves the last line's foot an inch above the page's — the owner,
"The pleading goes too far down, it also needs an inch of margin at the
bottom" — checked in the same test.

**…and run down the length of it** (`SCAN_FIT_MIN`, and `rows` read but
empty). The owner: "The number lines should place the numbers through the
length of the text page, with margins at the top and bottom. I just had one
where the 1-28 only went halfway down the page, despite the page matching the
pdf size." A single-spaced filing numbered by # Number lines has a number on
every row of the scan, so `slotFit` read single spacing off those rows and the
28 numbers stopped halfway down the sheet. A fit whose pitch is under
`SCAN_FIT_MIN` (95%) of the paper's own (line 1 to an inch above the foot, in
28 lines) is now dropped for the paper's grid, so the numbers run from the top
margin to the bottom one. The same holds for a scan with no text layer at all,
which was laid flowing at the reader's leading and also stopped part of the
way down: it now takes the paper's grid too, its body at the paper's inch
(`geom.bodyX`) because no margin can be read from it. `test-form-look.mjs` lays
both (a scan's rows 12 points apart, and a PDF with no text) and checks line 1
within two inches of the top and line 28 within an inch and two lines of the
foot (before the fix: 286 px short on the single-spaced scan). That file's
poor-scan checks now read only the open document's page out of the reel.
(Both are superseded by the grid two paragraphs down: `SCAN_FIT_MIN` and the
inch under line 28 are gone, the paper's own grid is `paperGrid`, and the
margin at the foot is at least half an inch.)

**…numbered where the scan prints each line, and laid on those numbers**
(`pdfsync.paperGrid`, `numberPage`, `scanGeom`). The owner, in turn: "Adding
the numbers shouldnt move the text. It should only add the number margins";
then, of the numbers drawn apart from the lines (a column of their own, the
lines laid by their words), "It also doesn't work using backspace to try to
move a line up a level, instead it bring other lines down"; "the number
spacing leave too much space at the bottom of the page"; and of a caption page
whose numbers stopped at 23 (its lines matched to none of the scan's rows, it
flowed at the reader's leading in a sheet the PDF page's size, cut off at the
foot). The cause of all four was that # Number lines numbered a scan's lines
in order, with no regard to where they are printed, so laying them on the
numbers moved the text. Now, with the PDF beside the page, `numberPage` numbers
a scan whose PDF prints no numbers as text on `paperGrid`: line 1 about an
inch down (`PAPER_TOP`), 24 points a line (`PAPER_PITCH`, or the double
spacing the rows keep), line 1's top moved by up to half a line so the rows
stand on lines (and between two, on half lines, at a small cost so a
double-spaced page takes lines), and line 28's slot ending at least half an
inch (`PAPER_FOOT`) above the foot. Each line takes the number within a third
of a line of where it is printed, else it is a half line (a single-spaced
scan's every other line; claimed by the nearest number whatever its distance,
it was drawn a row up). The layout lays such a page on the same grid
(`scanGeom` takes `paperGrid`, or a file's own numbering where its line 1 is
another row of the paper's pitch), as any numbered page: every line on its
number or halfway between, each set in where its PDF row is (`pdfIndents`;
under `SCAN_INDENT_MIN`, six points, is a scan's skew and flush), all of 1 to
28 on the page whatever matched, and Backspace moves a line up half a line
with the run below up behind it. The drawn column (`marginNums`,
`.own-margin`) is gone. **✕ Remove numbers** (`unnumberPage`, `.unnum-page`,
offered on a numbered page whose PDF prints no numbers as text,
`pdfPrintsNumbers`) takes them out as one undo step: each line's text kept
with any indent past the number's two spaces, a half line's four spaces off,
the bare numbers at the foot gone. `test-form-look.mjs` presses # Number lines
on three scans' exports without numbers (double-spaced, double-spaced with
three rows off the pitch, single-spaced) and checks every line within a
quarter line of the baseline its PDF prints it on, 1 to 28 at one pitch with
line 28 between half an inch and an inch above the foot, ✕ Remove numbers
giving the lines back, and Backspace moving a line up half a line and none
down; `test-pdfsync.mjs` pins `paperGrid`.

**…at the scan's own line spacing, the numbers never squeezed**
(`paperGrid`'s pitch search, `SCAN_FOOT`, `holdWithin`'s `fixed`). The owner:
"the line spacing is still coming up a bit short", and "The space betwene the
numbers is not consistent. It needs to be". A scanned page is its paper a
little enlarged or shrunk, so 24 points a line put the scan's line 28 well
before the paper's; and a page with lines under 28 (a footer) stacked them a
pitch apart past the foot, where `holdWithin` brought them back up and took 28,
27 and the numbers above up with them. `paperGrid` now reads the pitch off the
rows (20 to 30 points by tenths, each scored by the share of a line its rows
stand off a line or half line, so a finer grid gains nothing by being fine; 24
on a tie, and 24 with the half inch under 28 where fewer than `SCAN_ROWS_MIN`
rows over ten lines' height say otherwise), and a grid read off the scan is
kept only so line 28's top stands `SCAN_FOOT` above the foot. `holdWithin`
takes the page's `fixed` lines and never moves one; a run it would bring up
over the fixed line above it is left where it was. And on a scan the lines
above line 1 and under the last number go on the rows that print them
(`offGridTops`, as on any numbered page; the half lines between numbers still
go halfway), set in where those rows are. `test-form-look.mjs` adds a scan at
25.4 points a line with a three-line footer under 28; `test-pdfsync.mjs` pins
the pitch read off an enlarged and a shrunk scan and `holdWithin` with fixed
lines.

**…but only where the numbers run as a margin does** (`marginRuns`). The
owner, of an exhibit's invoice: "some of the text is being pushed up off the
page", "it seems to just be this page". Three lines opening with a number make
a page `numbered` (`pageIsNumbered`), and the invoice had them: a "25" of its
days, a "1" and an "8" and a "3" of its quantities. With no margin numbers in
its PDF it took the path above, its "1" stood at line 1 an inch down, and the
forty lines the file has before it were crowded over the page's top. The path
is now taken only where at least `MARGIN_RUN_MIN` (5) numbers climb down the
page (`numberChain`) and they are at least half of the numbers from 1 to the
highest; any other numbered page is laid by its words as before.
`test-stray-numbers.mjs` lays such an invoice beside its PDF and checks every
line stands on the page, in order (before: the first 22 lines over the top).

**A numbered page whose PDF's numbers are no text is a poor scan, set in the
document's type** (`poorScan`, in the plan's rows path). The owner: "when I
use the add number margins button, it should apply the same font used
elsewhere in that document, rather than attempt to base it on the pdf. The
fact that the numbers didn't come through indicates that page was not a good
scan." Such a page (numbered in the file, by # Number lines or by hand, and
no `geom` read off its PDF) is laid by its words as before — each line on the
row it matched, its indent where that row starts — but every line takes the
document's body type (`base`) and no cells: no size, weight, slant or piece
from the OCR's reading of the scan, whose sizes come out a line at a time.
`test-form-look.mjs` checks every line of such a page in one size and the
reader's own face.

What the export could do better, for the reader and for the model: two pieces
the form prints apart written three spaces apart or more (today a few are
joined by one — the reader cuts them where the PDF's items begin, but the
model reads them as one phrase); a label not written on the line of a
footnote set two points higher in a smaller size (CIV-110 line 46 — the line
rule keeps it on that line, at its own size); a box drawn at the PDF's width,
its small type wrapped to fit it, rather than the box widened for its text
(SUM-100's notice: its closing bar, and the court box's above it, at a column
the grid puts 37 px past the PDF's rule — the reader holds it to the page's
type). And what the reader cannot recover from the PDF's text: an AcroForm
field's value — a filled field is a widget annotation, not text content.
`page.getAnnotations()` gives each widget's `fieldValue` (or a checkbox's
`exportValue` and on/off state) and its `rect`, so a value could be placed
where the form prints it; the export carries PDF-Linker's reading of the same
field, and the reader shows the export.

### A scanned form in its blank's type (`form-templates.js`, `formTypeOver`, `build-form-templates.mjs`)

The owner, in chat: "Use the forms in pdf-linker form templates in PDF+ such
that it knows the correct font size and spacing for those forms." Everything
above makes a form page look like its PDF from what the PDF says of its
type, and a scan says nothing: its text is an OCR layer over a picture, in
Tesseract's GlyphLessFont, which `pdfFace` reads as no face, so its lines
were neither cut nor placed nor faced; and its sizes are the recogniser's,
whole points set line by line (on a Tesseract scan of a filled CIV-110, the
6-point "NAME:" read 8, sized with the 9-point name typed after it).

A Judicial Council form is the same labels at the same places in the same
type on every copy, and PDF-Linker keeps the blanks (`Form Templates/`) and
reads a scan against them (`_template_recognise`). `form-templates.js` is that
recognition, ported, asked of the page the reader lays out: the page states
the form's id (the footer read bottom up, else the header's right half;
`formKey` folds a scan's slips, `keyNear` takes one letter of the prefix
misread), a revision the footer prints is within two edits of the blank's,
the blank's label words FIT the scan's (`fitWords`: a scale and an offset per
axis, least squares over words reading exactly alike and unique on both
sides, at least four, the scale within 0.85–1.15, an anchor past 6 points
dropped once), and under that fit 60% of the blank's label words, eight at
least, have a scan word standing on them reading the same within the slip
rule (`matchShare`, `wordSlip`). A page with no id it can read, after a
recognised page of the same PDF, is tried as that form's next page at 40%,
seeded with the page before's fit. The constants are PDF-Linker's.

What the recognition hands the reader is the blank's TYPE (`formItems`): the
blank's own text items — read by the pdf.js this repo pins, so they are the
items a born-digital copy of the form gives `lineItems` — carried onto the
scan by the fit, each with its size and with its font as a face of its own
on the PDF's reading (`tpl:<file>#<n>` in `info.faces`); the OCR's words that
stand on one of the blank's printed runs (overlapping half the narrower,
centred within its height) give way to it, unless they stand in a text field
and do not read as the run's words (a value typed over a word a field
prints); words in a checkbox's widget are the box or its mark and go (the
export carries the state); every other word — a typed value, a stamp, a note
— is kept as read, in runs of the item it came from, and a run standing in a
text field whose /DA names a size takes that size and face on its own
baseline. Asked by `readPdfGridNow` (`formTypeOver`), before `pdfRows`, of a
page that is an OCR layer: twenty words at least, and 80% of its characters
in a font with no face (`FORM_OCR_SHARE`) — a court's e-filing stamp is set
over a scan in a face of its own and must not keep the page from its blank,
and passes through `formItems` untouched (`isOcr`), never resized to a field
it stands in; a born-digital form with a picture OCR'd on it is the PDF's own
type and must not have the blank's laid over it. So the rows are the form's
rows and every pass downstream (planCells, faceRuns, the char grid,
spreadTops) reads a recognised scan as it reads a born-digital form. The PDF
pane's own text layer is pdf.js's and is untouched. Measured on the Tesseract
scan of CIV-110 (shrunk 3% and moved 12 and 18 points): recognised at a share
of 0.94 in 16 ms, the fit 0.967 / 0.969 against 0.97, 776 OCR words down to
155 items, the stray readings left a ">", a "+" and the footer's link (which
the blank prints in a button's appearance, not its text).

A value typed a few points after its label is under a type height after it,
so not apart (`standApart`), and was drawn as part of the label's piece at
the label's 6 points; the field prints it at 9. A change of SIZE is not a
word space, so `planCells` now also places an item set in a size a fifth or
more off the one before it (`pdfsync.sizeSteps`, typeSizes' tolerance) — on a
born-digital form too, where a flattened value beside its label is the same
case. The file's spaces (`autoLayPage`) and the character grid still go by
`standApart` alone.

The data is `viewer/form-templates/`: one JSON per blank (its faces, and per
page that names its form: the form, every key it states, its revision, its
items `[str, x, top, w, h, face, inField]`, its text fields with their /DA
size and face, its checkboxes) and `index.json` (form key → files, and each
blank's checksum), 1 MB for PDF-Linker's 65 blanks, 148 template pages —
the same pages, ids, keys and revisions PDF-Linker's `_template_library`
indexes, checked page by page when this was built. One blank is an
agency's, the IRS's W-9, whose number is no court form id: a page keys on an
agency number only where it states it as its own, in the footer as "Form W-9
(Rev. 10-2018)" or at the top left on a line of its own (`agencyFormId`, and
the `left` lines `idBands` makes of the left half's items alone, since the
id shares its baseline with the title beside it), as PDF-Linker's
`_form_page_ids` does. The unlawful detainer set (December 2026) brought two
more id shapes, both read as PDF-Linker reads them: an attachment's letter
against its number (UD-110H, UD-110P) and one form under two ids
("DISC-003/UD-106", `formIdPair`), which keys under both.
`build-form-templates.mjs`
makes it from `../PDF-Linker/Form Templates` (or a folder named); the reader
fetches `index.json` once and a blank the first time a page names its form,
and a build without the folder reads every page as before. A blank added to
or revised in PDF-Linker's folder reaches PDF+ only when the script is run
again and its output committed: `test-form-templates.mjs` fails, naming the
blank, while the folder beside the checkout holds one the data does not (by
checksum), and skips that check where there is no PDF-Linker checkout beside
it. A form PDF-Linker's `form_templates` setting points at outside its
committed folder is not seen.

Residuals, stated: a value typed in a field whose /DA says size 0 (auto) keeps
the OCR's size; an OCR word garbled past the slip rule on a label outside the
fields gives way to the blank all the same (it is the label's ink), and one
inside a field is kept beside the blank's word; a stamp or note standing on a
label's ink outside every field gives way too. Tests: `test-form-templates.mjs`
(form keys and footers; every blank recognised as itself at the identity fit
and as no other page; a synthetic scan — moved, shrunk, sizes rounded, label
words misread, values typed — in the blank's sizes and faces, its rows the
blank's height; a page that only names a form, a form footed with another's
id, and an older revision refused; POS-040's page 2 with its id lost,
recognised after page 1 and not alone; a stamp in its own face over the
scan passed through; the data against PDF-Linker's folder)
and `test-form-scan.mjs` (a real Tesseract scan of a filled CIV-110 in the
reader, with the library and with it blocked: without, no line in the form's
face; with, the lines in Arial, placed, the heading bold at 1.5 times the
6-point label, the typed case number and the name after its label at their
fields' 9 points).

**A layer set in word pieces, and one drawn invisibly in a named face
(2026-11-24)** (`FT.joinPieces`, `FT.piecedLayer`; `formTypeOver`'s `page`).
The owner's filed CIV-100 was drawn in the reader's Times, its rules out of
line and its case number on two lines, while PDF-Linker's export of it read
"1. [ X ] THE CLERK" and "[ X ] te" for "Note". Its pages were the scan
traced into vector outlines under a filer's invisible ArialMT layer that set
each word in pieces ("Re", "q", "u", "est "), each sized to its own ink. Two
things kept it from its blank here. No piece was a label word, so `fitWords`
found no anchors: `readPdfGridNow` now joins each word's touching pieces
(same font, one baseline, the next starting where the last ends, never across
the space that ends a word's last piece) before anything reads the page's
items, on a page whose worded items are mostly two letters or fewer
(`piecedLayer`: 0.6 of 40 or more); a word takes its middle piece's height and
baseline, since the union of pieces sized to their ink stood a line and a
half tall. Any other page's items are the same list. And `ocrLayerPage` asks
for a font that names no face, which Arial does: `formTypeOver` now also
takes a page drawn invisibly (`hiddenTextShare` at `FORM_OCR_SHARE`, the test
`scanPage` already made) and counts all its items the OCR's. PDF-Linker joins
the pieces the same way (`_join_ocr_word_pieces`). Tests:
`test-form-templates.mjs` (a CIV-110 scan in pieces recognised as no form,
and as CIV-110 page 1 joined; a word-an-item layer left as it is).

### A straight rule in the file is straight on the page (`rules.pageGrid`, `fitRuleRows`)

The owner, in chat: "Where the raw text has straight lines, those lines
should still be straight in the viewer. Like a form box, or a separate
statement. Parallel and perpendicular lines should still be parallel and
perpendicular. Also, this should remain true even when using side by side
view."

In the file a rule is straight because every glyph of it stands at one
character column. Eight Judicial Council forms (CIV-110, SUM-100, MC-011,
CM-010, PLD-050, LASC CIV 109, POS-010, MC-350EX) and a separate statement
on pleading paper, made into exports by PDF-Linker and read back out of the
reader in both views (52 pages), showed where they were not:

- the separate statement drew each rule between two facts in two halves at
  different heights — the half before the divider an inline run on the
  text's middle, the half after a whole cell's line on the row's — and side
  by side its divider jumped 23 px at every rule row (the rule row's first
  cell was measured with its `─` glyphs at their own width);
- a box's side stepped a pixel wherever a row with more bars met one with
  fewer (CIV-110 under its caption, PLD-050, MC-350EX): each bar is a cell a
  pixel wide, and every cell after one was as wide as its columns, so each
  bar before a column pushed it a pixel;
- a divider or signature line drew at its glyphs' width — 226 px past
  CIV-110's box flowing, wrapping onto a second line of its own; 32 px past
  it side by side;
- separate boxes down one column of the file stood wherever their own rows
  put them (MC-011's amounts, from 480 to 690 px);
- flowing, a stack of two boxes, one under the other's side, shared one lead
  (SUM-100's notice drawn 88 px in, under the court box);
- beside a PDF whose grid could not be read (`.rowleft`, LASC CIV 109's first
  and fourth pages), the rows were ragged and ran off the sheet.

Every rule glyph of a page — its boxes' rows, and its lines of nothing but
`─` runs (after the margin number, a numbered one too) — is now set on ONE
column grid (`pageGrid`, pure, `test-rules.mjs`): a column of the file is one
x on the page, whichever row, box or rule line a glyph of it stands in. The
columns are the bars' offsets and the runs' free ends (a run opening just
past a bar is drawn from it, one ending at a bar to it); offsets within
`RULE_COL_SLOP` (3) of the FIRST of a column are that column (counted from
the first, so a run of near offsets does not chain into one), never two of
one row's own. Each column stands at its place on the page's character grid
— `(offset − origin) × unit`, the unit the reader's average character in the
page's body type (`--col-n` × `--body-em`) and `origin` the margin number's
characters on pleading paper; side by side on a `.cgrid` page the export's
grid read off the PDF; on a `.rowleft` page the export's columns spread
across where the PDF's type stands, its first character where the type
begins and its last where it ends (`typeGrid`, from the `__typeBox`
applyMatchedLayout writes off the PDF's rows) — and further right only where
a cell's text needs it, and then that column's whole way down the page. A
cell needs its room PAST the bar before it, so a bar stands at its column
whatever number of bars come before it in its row. Each column moves on to
the screen's next whole pixel (`snap`, from where the page stands on the
screen and `devicePixelRatio`): fractional widths drew one row's bar two
device pixels wide and its neighbours' one.

Each row is a table of its own then (`.fit`, `table-layout: fixed`, where the
flowing sheet's rows shared anonymous tables) at exactly the widths the grid
gives; the cell after the last bar takes whatever the table has over, since a
table fixed at a width its columns miss by a sixty-fourth of a pixel shares
the difference out among them, the bars too. Each text cell is set where the
file sets it — as far past the bar before it as the file has it, its own
opening spaces taken back off (`padsOf`: a `padding-left` and a negative
`text-indent`; the first cell from the margin, as `indentBoxRow` sets it
before a fit) — so a centred label is centred, and its need is its text from
there, up to its last character and a space (`needOnGrid`). Every `─` run in
a cell of runs and spaces, and in a line of nothing but runs, is drawn where
the grid puts its ends (`.rg`: background layers, a hairline each at the
middle of the row, the glyphs at no size): from the bar it opens on, to the
bar it ends at, and a free end at its column — over a bar's own pixel where a
bar of another row stands in that column, so a divider under a box ends
where the box does. A rule line's glyphs take no room and no height (a glyph
of no size still stood a line's leading about the baseline, and the line grew
by half of one), so it never wraps; the layout's spill and squeeze
(text-reader.js) pass over such lines.

Side by side on a page with no numbers every rule line is given the page's
one left (the grid's), and each row of a box is as tall as the gap to the
row below it, as before. A flowing sheet whose rules run wider than its paper
tightens its grid first, down to `GRID_MIN` (0.5) of the page's — the columns
closer, the type the page's own, the boxes nearer their text, as the stacks
drew them — and only past that draws the rules' type smaller (`fitWide`, as
before); the grid on a page laid on its PDF is the PDF's and does not give,
so there a box whose text would push it off the sheet has the text in its
cells set smaller, no smaller than `BOX_TYPE_MIN` (0.6) (LASC CIV 109's table,
set in the reader's font, ran a column past its sheet). `body.__rules` says
what grid a page was set on.

Read back the same way, every bar down its column, every row's runs against
one another and their corners, every run against the bar beside it and every
column across the page agree on all 52 pages in both views, the bars to a
twentieth of a pixel and each on a whole pixel of the screen.
`test-straight-rules.mjs` (the real reader, both PDFs made in the page) holds
a form page and a separate statement on pleading paper to the same, and
passes at a device pixel ratio of 2 as well. Against origin/main no line of
the 52 pages moved up or down side by side. Flowing, a page's type is sized
now without rule glyphs drawn at their own width — a divider wrapping onto a
line of its own held a form's type down — so most form pages are set a
little larger, and a box row is one height whatever it carries.

Not changed: side by side, a rule line the PDF prints no text on is laid by
the line spacing from the line above it (`pdfsync.rowLayout`), so where the
PDF sets the next row closer than that the rule is drawn over that row's text
(MC-011, the underline under item 11b across 11c). Straight, and in its
order in the file, but on the wrong side of the text; laying it between its
neighbours instead would move the lines under it on every such page. (Since
2026-10-30, at the owner's direction, it is changed: "pdf viewer should never
have lines go through text unless it is a strike though… It should be either
above or below the text, like it is in raw" — see "No line through text but a
strike", below.)

**No line through text but a strike** (`HAIR_RULE_RE`, `HAIR_ROOM`,
text-reader.js; `pdfsync.rowLayout`; the owner, 2026-10-30). A line of nothing
but horizontal runs (a signature line, an underline; no box's bar or corner on
it) held no room beside the PDF (`bare`), so the lines either side closed over
it and its hairline, drawn at the middle of its own box, went through whatever
stood there: the owner's cross-complaint drew its signature line through the
name typed under it, where the block under the line was a picture read by OCR
(its lines spread, `spread`). Such a line is now a hairline in a thin slot of
its own, `HAIR_ROOM` (0.3) of the body type, and clears and is cleared by
that, so it stands in a gap; and where the PDF has no row for it, rowLayout
lays it under the type of the line the export writes it after (where an
underline is) rather than a pitch down on the next line. `audit/layout-audit.mjs`
counts `through`: a hairline of a rule line across another line's type, read
where each run is drawn. Measured: the cross-complaint's shape rebuilt from
invented text, 1 before and 0 after; the eight blank forms of the fixture
folder, no change but for the better (three pages no longer grown past their
paper, register 52 to 49). Left: MC-010's foot, where the form's print-button
labels are taken down to 2.7 points to fit the paper, still crosses at the
default window width (not at a wider one).

**…a table's rule between its rows too** (`pdfsync.HAIR_RULE_RE`, one
definition, read by text-reader.js; 2026-10-30). The rule above was read only
of a line of plain horizontal runs, "no box's bar or corner on it", and a
table's rule between two rows carries a junction wherever a column's rule
crosses it ("───┼───", "───┬───"). The owner's service list (a pleading page
whose two-column table PDF-Linker writes with such rules) drew each row rule
through the first line of the row under it ("the strike through fix didn't
work"), every line after it one rule's room too high. A rule line is now any
line of box-drawing glyphs alone with a horizontal run of two or more on it,
junctions and corners included; a line of bars alone ("│   │") is the
column's and not one. Its thin slot leaves the column's bars unbroken: the
junction's bar is drawn the height of that slot, between the bars of the rows
on either side. Measured: the service list's shape rebuilt from invented
text, `through` 3 before and 0 after, its rows back on the PDF's.

**A caption's `)` side is a bar** (`textdoc.captionParens`, `rules.js`
`dressLines` and `markParen`; owner's request, 2026-10-22). Pleading paper
boxes the parties with a column of `)`s and an underscore line under them,
the case number and title beyond. In the reader's font that column followed
each line's left-hand words, and the closing `___)` row put its `)` wherever
its underscores ended. `captionParens` reads the page's lines as the file
writes them (one pass in `dressLines`, which now serializes every line before
dressing any: the side is a column of the page, not of a line). A side `)`
follows a space or an underscore and is followed by a space or the line's end,
and stands within 2 characters of one column on 3+ consecutive lines. Every
row of the side takes the first row's column as its `rk`, so a `)` a run's
text pushed a character over is still a row of the same table and not `.rt`.
`markParen` wraps that `)` (the `k`th of the line, counted off its text
nodes, since the file's offsets are the fakes' and the screen holds real
names) as a `.rb.paren` bar, and on the foot row the underscores before it
as an `.rh` run (a `.hf` cell) with the bar `data-v="up"`. From there it is
a box row like any `│` row: `.rl`, columns.js leaves it alone, fitRuleRows
sets it on the grid. A line carrying box glyphs keeps its glyphs' reading and
is never read for a `)` side. Tests: `test-textdoc.mjs` ("caption parens"),
`test-caption-parens.mjs` (numbered and plain: one column, the foot, the file
read back unchanged).

**Beside its PDF a caption's `)` side stands where the PDF draws the box**
(`text-reader.js` `captionSideX`, `body.__capSide`; `rules.js` `sideOf`,
`closeCell`; 2026-11-13). The owner, of a declaration's caption side by side:
"there is too much empty white space between the parites and the verticle line
and not enough space on the right margin. it is cut off right after SERVICE
before "OF" … PERSONAL reads as PERSON", and the reader should be laid out for
the real names, which is how the owner reads. Two things put the side about
35 points right of the PDF's line. The export writes the `)` where its own
characters fall (the fakes it holds run longer than the names the PDF prints),
and the side stood at that column on the reader's grid. And the caption's foot,
the underscores before the closing `)`, was measured as type: the cell held the
spaces a line between two numbers opens with as well as the run, so it was not
`.hf`, and the underscores, wider than the grid's character, pushed the side
out for the whole caption. Now `planCells` reads, for each caption row, the x
of the first piece of the PDF found past the bar; the page takes the least of
them as where the PDF begins its right-hand column (`__capSide`, px from the
sheet's left); `sideOf` places the side's column so the text past it begins
there (the column's nearest lead from the file taken off). The side still
moves right where a party's line needs it (the reader's type runs a few
percent wider than the PDF's), and then the right-hand text's lead is cut by
the same amount, down to one grid character, so it still begins where the PDF
begins it. A foot cell of spaces and an underscore run is `.hf` and needs no
room. And beside a PDF, `fitWide` counts the text past a box's last bar too, so
text that would still run off the sheet is drawn smaller rather than clipped.
Flowing pages are unchanged but for the foot. Test: `test-caption-box-side.mjs`
(the export's side at column 52 and at 64; the bar at the PDF's side or just
clear of the parties, the right-hand column on the sheet and starting as far
past the bar as the PDF starts it).

**A caption's two sides are columns under ✎ Edit** (`textdoc.captionEdit`;
text-reader.js `captionKey`, `captionReflowSoon`, `captionSides`,
`captionCaretIn`, `placeCaptionCaret`; owner's request, 2026-10-23: "When it
recognizes a caption box, it should treat that like a column, and prevent
moving of the case no or causes of action from moving the party captions and
visa vera"). A caption row is one line of the file, so Enter among the parties
(`enterAtCaret`) carried the case number down with them, and a party typed
longer pushed its `)` off the side's column (three characters and
`captionParens` no longer read the row as the side's). Now the caption's rows
are two columns of slots, as a column box's are (`reflowBox`, which this
mirrors): the parties' (every row but the foot) and the right side's (every
row, the foot's included). Enter breaks a cell into the next slot of its
column, which moves down as far as its first empty slot; Backspace at a
cell's head takes one indent space off (past the margin on the left, past
`CAPTION_RIGHT_LEAD`'s two on the right, as `unindentAtCaret` does), else
joins the cell to the slot above and brings the column below up as far as its
first empty slot, and does nothing on the column's first slot; Delete at a
cell's end brings the next slot up; typing sets the row's `)` back on the
side's column (120 ms after the keystroke) and wraps what outgrows the cell
word by word down the column — in front of the next slot's text where that
opens in lower case, else the column moving down. The right side's width is
the page's widest line outside the caption, never under `CAPTION_RIGHT_MIN`
(30). A column needing a slot more gets a row above the foot: on pleading paper
the empty numbered line under the caption, the foot moved down onto it, else
a line between numbers (four spaces where a number stands). Rows whose cells
did not change are left as the file has them, so a slipped `)` elsewhere in
the caption stays where it was. On any page, not only ✓ Use my text: the side
is read off the drawn bars (`captionSides`: each `.rb.paren`'s offset in the
page's file text, the side's column from the row's `data-rk`), so typing
that has already moved a `)` is still read against the column it belongs in.
A party's empty cell on pleading paper has no text node (its spaces are the
gutter's), so the caret is put in the `.rc` itself (`placeCaptionCaret`) and
read back at the `)` (`captionCaretIn`); what is typed there opens the cell
(`typedEmpty`, noted at `beforeinput`), not the far end of the spaces. Each
key edit is one undo step (`snapshot`), typing is undone with its keystrokes,
and every edit is a rebuild of the page from its text (`rebuildFromLines`).
Not covered: a paste of several lines into a caption cell still goes down the
page as lines (`insertLinesAtCaret`). Tests: `test-textdoc.mjs` ("caption
edit"), `test-caption-parens.mjs` (Enter, Backspace and typing in each
column, numbered and plain).

**…and a caption whose side is ruled, not braced** (`TD.captionRules`,
`ruleCaptionAt` in `text-reader.js`; 2026-12-16). The owner, of a separate
statement's caption under ✎ Edit: "Pressing enter here should only move the
party caption down without breaking up the border at all. like a column."
Where the PDF draws the caption's side as a right angle (a rule down from the
first caption row and one across from the margin to its foot), PDF-Linker
writes a `│` on each row and a foot of `─`s closed by `┘` under it
(`_realign_rule_block` keeps them in one column). Neither box path read it:
`isBoxRow` wants two `│` a row, and `openBoxAround` wants a rule whose ends
are both `─` or its joints matching the rows' bars, and this foot ends at the
corner. So Enter was the browser's: the whole row broke, the title column went
down with the parties, and the `│` came apart. `captionRules` reads it as
`captionParens` reads a `)` side (the rows over such a foot with one `│` and no
other rule glyph, at least `CAPTION_RULE_MIN` (2) of them at the corner's
column, a row belonging by its one `│` wherever typing pushed it), and
`captionEdit` edits it as it edits a brace caption, writing `│` and the `┘`
foot where a brace caption has `)` (`rowGlyph`, `footGlyph`). The reader reads
the side off the text, not off drawn `.rb.paren` bars: `captionKey` and the
typing path fall back to `ruleCaptionAt` where the caret's row has no `)` bar,
after `boxKey` has declined it. Test: `test-caption-rules.mjs` (an invented
separate statement caption on pleading paper: Enter, Backspace and typing in
each column, every row one `│` in one column, the corner under them).

