## Text reader for PDF-Linker's exports

PDF-Linker scrubs a case's filings into `Text Files/*.txt` and writes
`pseudonym_key.xlsx`, the real↔fake map. The **text reader**
(`viewer/text-reader.html`) reads those exports the way this viewer reads a
PDF — and puts the real names back **on screen only**. Open it from the
toolbar popup (**📝 Open text reader**), or open a `.txt` in the installed
app, which routes it to the reader tab.

- **A whole matter in one pick (the installed app).** PDF-Linker leaves a case
  in one shape: the folder holds `pseudonym_key.xlsx`, the PDFs, `LEAKS.xlsx`
  and — where the run made one — `Combined Text.txt`, with the exports
  themselves in a **Text Files** subfolder under it. So the app opens the
  **folder**, not the files: **📁 Case folder** on the tab strip, or the button
  on the empty page with nothing open yet. **One pick, one tab.** The combined
  file where the run made one — it *is* every export, in one document — else
  the first export, and it comes up with the case folder already attached: its
  key in force, its PDFs matched, its worksheet and flagged list to hand,
  because the folder is handed to the reader with the document instead of
  being asked for afterwards. The rest of the matter is inside that one
  reader, which is where it belongs: every export is listed in its Documents
  panel and built ahead of the click, the folder reads **on** so the next one
  hangs under the last as the page reaches it, the leak walk steps out of one
  document and into the next by itself, and Find reads the whole folder. A tab
  per export gave none of that — forty readers each compiling the same key,
  each knowing only its own document, and the tab strip to hunt through for
  whichever file the walk had just named. **Files still open as files**,
  by every route they ever did: the **+** tab and the empty page's own click
  (a multi-select picker), a drop anywhere on the window, and the system's
  own "open with" — `.pdf`, `.txt` and a quarantined `.txt.LEAK` alike. A
  folder picked with no exports in it offers the file picker rather than
  leaving a dead end.
- **My-Macros' Markdown export opens the same way.** The re-anonymized `.md`
  My-Macros writes from a Word draft is in its pseudonyms, like an export, so
  the reader opens it as it opens a `.txt` — from the picker, a drop, or the
  app's "open with" — and puts the real values from the key over the
  pseudonyms on screen. It is drawn as a Word document: Times New Roman at
  12 points on an 8.5-inch page with an inch of margin each side, its
  headings, bold and italics, bulleted and numbered lists, quotations,
  links, and tracked changes and comments (`{++ ++}`, `{-- --}`, `{>> <<}`)
  drawn as Word draws them, and the Markdown marks (`#`, `**`, `-`) out of
  sight. The page keeps its proportions in a narrower window, so each line
  breaks where it would in Word. The file is unchanged underneath: with
  **✎ Edit** on, the marks show again, dimmed, so what you type goes in
  among them. A table is left as written.
  Save writes it back to the same `.md`, in its pseudonyms — except the
  values you have **kept**: with **✎ Edit** on, Save writes each kept value
  as itself in place of the pseudonym the run wrongly put there, so the fix
  is in the file, not only on screen (no PDF-Linker run will rewrite a `.md`
  to do it later). A `.md` in the case folder or its Text Files folder is
  listed in **Documents** with the exports, in name order and tagged **MD**;
  click it to open it. It is read on its own: **Read folder on** passes it
  over, going from one export to the next. It is not PDF-Linker's and has no
  PDF, so it is renamed where it is saved, not from the top bar.
- **The tools stand down the left margin.** The reading, pseudonym, review and
  PDF tools are in a **Tools** panel on the left — the same rail the PDF viewer
  carries — in labelled groups: *Reading* (font, size, leading, width, line
  lock), *Pseudonyms* (key, mark and its colour and intensity, show fakes, key terms),
  *Review* (flag a real value, the LEAKS worksheet, auto-scroll) and *PDF*
  (side by side, PDF pages). The top bar keeps only the document's own
  actions — open a file or a case folder, Edit, Save — and the settings that
  belong to the window: the citation provider, **§ Authorities** and the
  theme. **Tools** at the head of the rail collapses it to an icon
  strip and back, and that choice is remembered.
- **A document's name is shown in the real names** with a case folder's key
  attached: the tab, the name in the top bar, the status bar, the
  **Documents** list and the reel's dividers put its pseudonyms back, as the
  pages do. The file on disk keeps its pseudonyms. *Show fakes* shows the
  names as the files have them, and a screenshot or a print is titled in the
  pseudonyms.
- **Rename a document from its name in the top bar**, as in the PDF viewer:
  click the name, type, and press Enter (Esc leaves it). Here the file itself
  is renamed in the case folder, and its PDF with it, so the two still pair
  and PDF-Linker's next run writes the export under the new name instead of a
  second one beside it. The export takes the name in its pseudonyms (a real
  name typed is written as its fake, as PDF-Linker names an export); the PDF
  takes it in the real names, as PDF-Linker leaves PDFs. A rename is refused,
  with the reason, while the document has unsaved edits, while PDF-Linker is
  running, while pages of it are marked for the next run (⊘ Did not OCR,
  ↻ OCR This Page, ✎ Use my text) or LEAKS.xlsx has rows on it, where the
  name is taken, and for `Combined Text.txt` or a quarantined `.txt.LEAK`.
- **Pages, in your font.** Each `====== Page N ======` block is laid out as a
  sheet, with the printed page number and any REVIEW clause on its label. A
  page numbered down its margin — pleading paper — is laid out as one: the
  numbers stand in a **ruled margin** of their own, a vertical rule and a gap
  between them and the body, and each numbered line hangs under its number
  so a wrapped continuation never crosses the rule. Pick the font (Georgia,
  Times, Charter, Palatino, system sans, Arial, Verdana, Courier, Consolas, or
  any installed family by name), size and leading. **There is no page width to
  set:** the sheet is 8.5 inches of paper and nothing the reader does moves
  it. Those are
  **remembered as the defaults**: the font and leading chosen once are what
  every text file opens in from then on — set them in the reader's Tools panel
  or under Options → "Text reader — default font and leading", and every open
  reader tab follows at once. Display only: the text file itself is never
  changed. Light and dark chrome follow the viewer's own theme toggle.
- **Zoom magnifies the page, the way a PDF does.** **Ctrl+wheel**,
  **Ctrl+plus/minus** and the **Zoom** buttons draw the page **larger**, and
  nothing on it moves or changes size in relation to it: the layout at 200% is
  the layout at 100% under a magnifying glass — the same words on the same
  lines, in the same places on the paper — and what no longer fits the window
  is scrolled to. A PDF gives you no way to reflow its text when you zoom, and
  neither does this. **Ctrl+0** puts the page back to its own size, and the
  percentage between the **Zoom** buttons is a field: type a number ("150" or
  "150%") and press **Enter** for that zoom, from 25% to 500%; **Escape** or
  clicking away puts back the zoom in force. The
  gesture is caught before the browser can scale the whole window — toolbar,
  tools panel, status bar — which is the part nobody wanted bigger, and a
  trackpad pinch is added up and spent a step at a time. The scale is applied
  in the page's own pixels rather than as a picture blown up, so the type is
  drawn at its real size and stays sharp at any magnification, and everything
  the reader measures goes on being measured in one space.
- **The page you are reading stays on the screen.** Zooming, Side by side,
  the font, the leading, a panel or a bar opening, the window resized, a page
  fitted or laid on the PDF's grid as the reading comes near it, a page shown
  from its PDF — each of these lays pages out again, and every page above the
  reading that changes height used to move the reading with it, a zoom on
  page 12 leaving you on page 11 or 14. The line at the top of the window is
  noted as you scroll and held there while the pages settle, the PDF pane
  following it side by side. Scrolling, a jump to a word, and auto-scroll
  each take the scroll back at once.
- **A page is a page.** Each sheet takes the **shape of the PDF page it came
  from** — its proportions at whatever width you are reading at — so an export
  reads as the document it was filed as instead of a stack of notes: a caption
  page half the height of the one after it, a short exhibit page a strip, a
  banner page a band. The words are untouched: they flow as they always did,
  in your font at your size, and it is the paper under them that changes. A
  floor, never a ceiling — a page whose text wants more room than the shape
  gives it (a large reading size against a dense page) grows, because the
  words come first. Nothing is read from a PDF until the pane is opened, so
  until then the document's prevailing shape stands in, and US Letter portrait
  behind that; a landscape exhibit reads portrait until its PDF is opened and
  takes its own shape the moment the sizes land.
- **The paper never gives; the type does.** The sheet is a page — 8.5 inches
  at 96 to the inch, or the stage where that is narrower, since a page that
  will not fit the screen is no use — and **zooming makes the type bigger and
  the paper not at all.** **Nothing leaves the paper**, either: a numbered
  line is never wrapped (its tail would fall on a screen line with no number,
  one line off from the PDF), so it runs past its column — and is **cut where
  the sheet ends** rather than painted out over the gap beside it. Cut, not
  shrunk: one runaway line does not take the whole page's type down with it.
  What widened the page for such a line was **Line lock**, and that is why it
  is gone.
- **The shape is a ceiling: the type gives way, not the page.** A page whose
  words want more room than its PDF page gave them — the reading size is
  yours, and the filing was set in whatever it was set in — is **drawn
  smaller** until they fit, the way the PDF itself is at that zoom: the
  **largest** size that holds the page, searched for, so a dense page whose
  long lines wrap at the reading size is taken down only until they stop
  wrapping and the words fill the sheet, not halved to the floor. A page shown
  from its PDF (⇄ PDF) or as the file has it (⇄ Raw) keeps its fit, and
  comes back at that size. Display
  only: the file is one size. **The fit is measured at the default size, not
  at the size you have zoomed to** — measured at the zoomed size it would take
  back exactly what the zoom had just added, and zooming in would do nothing —
  so at the default every page holds its words, and from there zooming in
  makes them bigger and lets the page run on past the foot of the paper. The
  floor is half that size; past it the page grows instead, because a sheet the
  right shape with nothing legible on it is no use.
- **The PDF's own type sizes, where they are known.** On a page the PDF sets
  in more than one size — an order's caption, a heading, an exhibit's small
  print, a footnote — each line takes **its own row's size**, as a multiple of
  the body size, so the page reads with the filing's own shape to it while the
  words still flow in your font at your size. Pleading paper is one size down
  its column and is left alone. This needs the PDF's text layer, which is read
  when the pane is first opened, so a document read without ever opening the
  pane is set in one size throughout.
- **The export's own trailer is clipped beside the PDF.** PDF-Linker ends an
  export with a `====== Authorities cited (public verification links) ======`
  rule and a line per authority. It is part of the file — it round-trips, it
  saves, it is translated under the key like everything else — and no part of
  the filed document, and the PDF beside it has no such page. While the pane
  is open those lines are hidden, so the last sheet keeps the shape the rest
  of them hold; with the pane closed they are shown, and the page carrying
  them is left to flow rather than have the filing squeezed to make room for
  the links. Hidden, never removed: a save still writes it.
- **The boxes are drawn, whatever the font.** PDF-Linker draws a page's
  line art — a court form's caption box, a pleading's caption divider, a
  section rule, an underline — into its export with the box-drawing glyphs
  (`─`, `│`, the corners and tees), which is a box only in a monospace font at
  single spacing: any other font puts one column's bars at different places on
  different lines, and any leading cuts a vertical rule into a stack of short
  strokes. The reader draws the box instead. A line carrying bars is laid out
  as a row of cells split at its bars, so a bar column is one unbroken line
  down the page in Georgia at any leading exactly as in Consolas; a line that
  is nothing but rules (a box's top, a divider) is a hairline at half a line's
  height. **A line straight in the file is straight on the page, in both
  views**: every rule a page draws — its boxes, its dividers, its signature
  lines, a separate statement's grid — is set on one grid of the file's
  character columns, so a column of the file is one place across the page.
  A box's sides run straight down however many inner bars its rows carry, the
  two halves of a separate statement's row rule meet at its divider on one
  line, a divider under a box spans the box rather than running off the page
  (or wrapping onto a line of its own), boxes down a form's right margin
  stand one over another, and a box under another's side keeps its own left
  edge. The glyphs stay underneath — a save and a copy read exactly what the
  file says, and the bars are located in the file's own text, so a row whose
  real name is longer than its fake is still a row of the same box. A box
  never wraps — a wrapped cell is a box with a hole in it — and it **never
  widens its sheet** either: where a page's rules are wider than its paper
  their columns are first drawn closer together, and only past that are they
  **drawn smaller** until they end at the page's right margin, the numbered
  margin beside them left at its own size. (A sheet widened for one wide
  table put every other page in the document off centre, in a column as wide
  as that table, with the stage scrolled sideways into grey.) Side by side
  the grid is the PDF's own, every line is positioned on its own, and after
  every layout pass each box's rows are given one left edge and made as tall
  as the gap to the next row so the bars meet — the box is a box there too,
  standing on the PDF's rules; a box whose text in the reader's font would
  push it off the sheet has that text set a little smaller instead.
  **Text inside a box keeps the export's indent**: on pleading
  paper "Plaintiff," under the party's name, "vs." and "Defendants." used to
  stand flush against the side of the caption box; they now stand as far in
  as the export sets them, on the same grid as the page's other indented
  lines, in the reading view and side by side, and a label the export centres
  in its cell is centred in it. A box or a rule the export draws in from the
  margin is drawn that far in too, and a box drawn smaller to fit its paper
  takes its indents down with it.
- **A caption boxed with `)`s is a box too.** A pleading's cover page often
  closes the parties' side of its caption with a `)` on every line and an
  underscore line under the parties. Where three or more lines in a row carry
  a `)` at the same column, the reader draws that column as the box's right
  side, straight down every row whatever the names' widths, and the
  underscore line as its foot. The file is unchanged: the `)`s and
  underscores are still there underneath (⇄ Raw shows them), and a save
  writes them as they were. A `)` closing a parenthetical, such as
  "(SBN 123456)", is never read as a side.
- **Under ✎ Edit, the two sides of such a caption are columns.** Editing the
  parties never moves the case number or the causes of action, and editing
  those never moves the parties. Enter starts a new row in that column alone
  (its rows below move down into the column's first empty row, and the box
  grows a row above its underscore line when there is none — on pleading paper
  the empty numbered line under the caption is taken for it). Backspace at the
  start of a cell takes one space of its indent off first, then joins it to
  the row above in the same column; Delete at the end of a cell brings the
  column's next row up. A party's name typed past the `)` wraps its last word
  onto the next row of the parties' side, and the `)` stays in its column. This
  works on every page, not only ✓ Use my text pages, and Ctrl+Z takes each
  edit back.
- **Columns stand where the export put them, whatever the font.** A
  two-column page — a Westlaw printout, a caption with the case number beside
  the parties, the clerk's filing stamp beside the attorney block — reaches the
  export as one character grid, its second column held apart by a run of
  spaces. That is a layout only in a monospace font: in Georgia a space is
  about half as wide as a letter, so the right-hand column used to begin
  wherever the text to its left happened to end, a different place on every
  line, and indents and centred headings drew at half their depth. The reader
  now lays the grid out in the font it is reading in: a gap of three spaces or
  more (or two, where the lines around it begin a column at the same place)
  starts a column, every column stands at its own place on every line,
  an indent is as deep as the export made it, and a sentence's double space is
  left alone. A left-hand piece too wide for its share of the grid — capitals
  run wide — pushes only its own line's right-hand column on, by a small
  margin, and never runs into it. **A page set in two columns reads as two
  columns.** Its right-hand column stands at one place on every line beside
  it, set out past the widest line of the left-hand column with a gutter of
  four characters' width, so a justified left column or a page in capitals no
  longer runs into the column beside it or leaves it ragged. The lines of a
  justified column that reach the right-hand one with a single space or two
  are split there too, above and below the lines that fall short of it, and a
  column an OCR'd page sets a character off on some lines is still one column.
  A page in columns is set no larger than its widest column line fits across
  the paper, so a column never wraps back to the left margin. On pleading paper the columns are counted from the body margin,
  and a numbered line now keeps its indent too — the spaces after the number
  used to be dropped with the number, so a centred heading sat at the margin
  and a line of the caption's right-hand column alone on its number (a cause
  of action, "DEMAND FOR JURY TRIAL") fell back to the left side of the page.
  The caption's columns hold side by side as well, measured in the PDF's body
  type, so the list of causes of action stands in one column down the caption
  there too. Side by side, a page whose every line has both columns takes its
  grid from where the PDF prints the right-hand halves, so that column stands
  where the PDF has it instead of wherever each left-hand line ends. Display only: the spaces are all still there, and a save, a copy, Find and
  the LEAKS walk read exactly what the file says. In the editor the gaps' own
  spaces are drawn, so what is typed into one is seen, and a line is laid out
  again once the typing stops.
- **A drag down a column takes that column.** Press in one column of a
  page in columns — a cell of a drawn box, or a column the export lays out
  with spaces — and drag down off that line: the selection takes that column
  on every line it passes, and none of the text beside it, so the right-hand
  cell of a permit's box comes away without the name and address in the
  left-hand one. It paints the column alone, and a copy, a cut's copy or a
  drag carries it a line a row, without the box's bars or a blank line for a
  rule between rows. A line that runs across both columns is taken where it
  begins in the column and passed over where it begins left of it. A drag
  along one line, or one begun on a line of a single piece, is the browser's
  own, across the columns. In ✎ Edit, **Backspace**, **Delete** or **Ctrl+X**
  takes the column's selected text out of each line and nothing beside it: a
  name it reaches into goes whole, the box's bars stay, and a cell with
  something after it on its line is filled out with spaces to its width, so
  the next column (or the box's closing bar) stays where it was, in the file
  as on the screen. A line the column takes all of stays as an empty line.
  One Ctrl+Z puts it all back. Typing, a paste, a strike, a comment or a flag
  over such a selection is refused with a word (the range underneath still
  runs through the cells it leaves out); click to type. The next click,
  Ctrl+A or a selection made any other way lets it go.
- **A form looks like its PDF.** A checkbox PDF-Linker writes as `[   ]`,
  `[ X ]` or `[ ? ]` is drawn as a box at its line's type size — ticked with an
  X, or a ? where the run could not tell — and is never cut in half by the
  columns, in the reading view and side by side; in the editor it is the
  text it is, to type an X into. Side by side, each piece of a form's line
  stands where the PDF prints it, at its own size and in the PDF's face (a
  form set in Arial reads as Arial, its headings bold, "(date):" in italics),
  even where the export joins two pieces with a single space; a box's sides
  stand on the PDF's rules to within a character, and two boxes, one under
  the other's side, each where the PDF draws it. Every line of the file is
  still one line, in its order, on its own row — a piece moves across, never
  up or down — and pleading paper is laid on its numbers as before. On every
  page beside its PDF, pleading paper included, each run of the text is bold
  where the PDF's is bold and italic where it is italic, a face that changes
  in the middle of a word too (a case name in italics and its "'s"). Pleading
  paper is drawn in the PDF's own typeface too (a complaint set in Times
  reads as Times, whatever font the reader is set to), so its lines end where
  the PDF's do; it is still laid on its numbers and nothing on it moves, and a
  line on it the PDF does not print takes the face most of the page is set in.
  Elsewhere a line the PDF does not print (PDF-Linker's own notes) keeps the
  reader's font, and a scan's OCR layer has no face to take —
  except a scan of a court form PDF-Linker keeps the blank of (its `Form
  Templates` folder: the Judicial Council and Los Angeles forms there). Such a
  page is recognised against its blank, as PDF-Linker recognises it, and drawn
  in the form's own type: each label at the size and in the face the form
  prints it, its rows the form's rows, and a value typed in one of the form's
  fields at the size that field sets it in, even a few points after its label.
  Display only: a save, a copy, Find and the LEAKS walk read exactly what the
  file says.
- **Print what you see — in its pseudonyms.** **🖨 Print** (Ctrl+P) sends the
  pages as they are shown to the browser's print dialog, where "Save as PDF"
  keeps a copy: the font and leading in force, the drawn boxes, the pseudonym
  marks, one sheet per printed page, each sheet at its screen width and the
  lot scaled to the paper so nothing re-wraps. The chrome around the pages and
  the citation underlines are left off. **The names are the one thing the
  printout does not take from the screen.** A printout leaves the room, so a
  print does to the pages what a save does to the file: the forward pass over
  every page — the values kept for the case and the spot keeps left exactly as
  they read — and then the pseudonyms on show, whichever way *Show fakes*
  sits. Paper and PDF carry the scrubbed copy without anyone having to
  remember. A name the key has no pseudonym for yet — an instruction such as
  `~Rasho` or `phrase` typed over its stand-in in the key — is printed as
  █████, the whole name behind it, and a message once the dialog closes names
  it. **A page shown as its PDF page prints its text.** ⇄ PDF (and ⊘
  Did not OCR, which turns the page to its PDF page) shows the filing, which
  nothing scrubbed, so a print puts the page's own text back in its place —
  run through the key like every other page, fitted to the paper — and the PDF
  page never prints; the swap is still there when the dialog closes. The
  document itself is not touched: the pages go back as they were
  when the dialog closes, nothing is written, and a real name standing unfaked
  is still standing and still orange, to be dealt with before a save.
- **Screenshot the window, for the design.** **📷 Screenshot** saves the
  whole reader window as it stands — toolbar, panels, bars, the PDF pane and
  the pages — as a PNG in Downloads, named after the document and the time.
  It is a picture of the screen for looking at the layout, not a copy of the
  document. **It is taken in the pseudonyms**, whichever way *Show fakes*
  sits: a screenshot is made to be shown to somebody, so for the moment of
  the capture every real name the key binds that is on screen is shown as
  its fake — on the pages (names the run missed included), in the bars and
  panels, in the Find box, and over the PDF in the pane, where each name is
  covered with its fake (a name wrapped inside a caption's column there is
  covered half on each line). A name the key holds only an instruction for is
  covered with █████ in all of those places, and the message after the
  picture names it. A name you flagged as spotted unfaked has no fake yet,
  so it is covered with █████ too: in the Flagged panel's list when it is
  open, on the pages, in the bars and the Find box, and over the PDF — with a
  key open or none — and the message counts them. Over the PDF, anything
  that can carry a name that cannot be read is covered too: every picture on
  the page (a scanned page is covered whole, a letterhead or an exhibit where
  it stands) and every filled form field or typed note, each as a grey box;
  and a PDF page whose words had not finished loading, or whose words are
  drawn as shapes under an OCR layer, is left out of the picture whole. The
  message counts both. But a PDF page with no name on either side is taken
  as it stands, pictures and all: its text page has no pseudonym, no real
  name and no flagged name on it, and nothing in the PDF's own text is a
  name the key holds. A scanned page counts as read only through its text
  page, so one that reads [DID NOT OCR], or has next to no words, is still
  covered. A page shown ⇄ Raw is
  read whole, like the page itself, so
  a name wrapped down a caption's column is faked or covered as one name. The
  flag pop-up and the keep menu are taken off the screen for the picture and
  come back after it; the bar warning that PDF-Linker is running keeps its
  faked text until the picture is taken, a message that comes up meanwhile is
  in the pseudonyms, and a save or a flag is refused until the screen is back.
  The values kept for the case, the spot keeps and the parties of cited
  decisions read as they stand, as in the print. The screen
  goes back the moment the picture is taken; nothing is written. A PDF page
  with no text (a scan) cannot be read for names and keeps them. A PDF page
  whose text does not stand over the page as it is drawn — so that a cover
  would land somewhere other than the name — is left out of the picture
  whole, white with a line saying why, and the toast counts it. So is a PDF
  page with a name on it whose text runs sideways, upside down or at a slant
  of more than a degree on screen — a portrait page turned in Acrobat, a stamp
  up the margin — since the names in such text cannot all be found: it is left
  out rather than shown with one half covered. Take that page from the export
  beside it. (A scan's slight lean, under a degree, is read along its lines and
  covered name by name.) A name that stands only in a PDF annotation — a
  typed-on note, a filled-in form field — is drawn on the page but is not in
  its text, and is **not** covered: check such a page, or take it from the
  export. In the
  extension the tab is taken directly; in the hosted app the browser asks to
  share this tab, keeps one frame and stops, and the names change only once
  the share is allowed.
- **Copy what the file says — in its pseudonyms.** **Ctrl+C**, the right-click
  Copy, **Ctrl+X** in ✎ Edit and a drag of the selected text all carry the
  passage as the *file* has it, whichever way *Show fakes* sits: every name as
  its pseudonym, a name the run missed included, and plain text only (the
  page's formatting stays behind with the names it used to hide). The values
  kept for the case, the spot keeps and the parties of cited decisions go as
  they stand, as a save leaves them — and a cited decision stays cited even
  where your selection stops before its year and reporter, since each page is
  read whole first. Half a name selected goes as its whole pseudonym; a
  selection across pages comes away with a line break between them, and
  without the margin numbers. A toast says the copy is in the pseudonyms,
  and names any name the key holds no pseudonym for yet (an instruction in
  its Replacement cell), which goes as █████, as in the print. Inside the reader the copy
  comes back as you saw it: pasted into a page the real names return (and are
  marked as pseudonyms again), and pasted into Find it is what the screen
  showed. A cut works as the browser's own: in ✎ Edit it takes the selection
  away (one undo step; only the first page's part of a selection that runs
  onto the next), and read-only it does nothing. A drag carries the
  pseudonyms wherever you press inside the selection — on a word, past the
  end of a line, in the space under the text, on a citation link or a picture
  the selection takes in; a link or picture outside the selection drags as
  itself — except a citation link built from real names the file holds as
  pseudonyms (*Citations linked*, below), which does not drag at all. The PDF —
  in the pane and on
  a page swapped for its PDF page — is the filing itself and still copies as
  it reads.
- **Citations linked.** The same detector the PDF viewer runs underlines every
  case, statute, rule, regulation and CACI instruction and links it to Lexis+
  or Westlaw (the provider setting is shared), with the **§ Authorities**
  panel listing them once. A cite that wraps onto a numbered line is read
  across the gutter number, as `pdf_linker.py` reads it. **Under Match PDF
  grid the links are off.** An underline is a strip measured off the line it
  sits under, and the grid moves that line — against a body it has shifted,
  and again as each PDF's sizes arrive — so the strips land beside the words
  as often as under them. The authorities are still read, so **§ Authorities**
  fills as always and a cite opened from the panel opens the same page; the
  status bar says the links are off, and they come back the moment the grid
  does. Side by side without the grid leaves every line where it flows, so
  there the links are drawn and are right. **A citation whose parties the
  file holds as pseudonyms** — this case's own prior appeal, say, which
  PDF-Linker fakes like the caption — is linked as the screen reads it: with
  *Show fakes* off its address and its panel entry carry the real names, so a
  click looks up the real decision. That address stays on this machine: the
  link does not drag, its right-click menu (with *Copy link address*) does
  not open, and a copy or drag of its entry in **§ Authorities** puts nothing
  on the clipboard; a toast says why each time. Turn *Show fakes* on to take
  it as the file has it. A published decision's link, whose names the file
  carries too, drags and copies as before.
- **A name wrapped across lines is one name.** A pseudonym or a real value
  whose halves sit on two numbered lines — the line break, the next line's
  gutter number and any blank line between — is matched as one: the reader
  shows the real name half on each line (the tooltip names the whole), a
  wrapped real is one leak, and a save writes the fake line by line with
  the numbers untouched. A name wrapped inside a COLUMN — a caption's
  party name with the `)` and the case number beside its first half, or a
  name at the end of a line of a page set in two columns — is read the same
  way, half on each line and the other column left where it stands: a
  pseudonym shows the real name, and a real name standing in the clear is
  marked orange as one leak (both halves), walked to, kept or faked like any
  other, and written as its fake piece by piece when you save. A real name that should stay — a cited decision
  bearing a party's surname — is **kept** from the orange mark itself:
  right-click it (or select it and take **Keep…**), and *keep in this case*
  or *never fake it* leaves it as it stands, on save and on PDF-Linker's
  next run, the same keep a wrongly faked pseudonym takes. The same
  right-click offers **Fake it**, the names bar's answer: every occurrence of
  the name is written as its pseudonym on the next save. It reaches a name
  the walk has gone past, or one it does not stop on because the LEAKS
  worksheet has a row for it. A name the key binds only on its **Pinned
  (never in text)** sheet (a party no export named when the key was
  written) is written as that sheet's pseudonym too, and the save says so in
  red: Word's DeAnonymize macro reads the Pseudonym Key sheet alone, so run
  PDF-Linker — it moves the row there — before that export goes out.
- **Real names from the key.** **Open case folder** picks the matter's folder
  and takes only `pseudonym_key.xlsx` and the exports out of it (a
  `*.txt.LEAK` quarantined by PDF-Linker's leak gate is listed too, marked,
  and opened first — it is the one to read). The reader **remembers every case
  folder it is shown**, so a document opened on its own afterwards — from the
  file picker, a drop, or the installed app's file handler — is matched to the
  folder it sits in (its own folder, or the one above `Text Files`) and that
  folder's key is attached automatically; where the browser wants the folder
  re-authorised first, a bar offers it in one click, and a file from a folder
  the reader has never seen gets an offer to open it once — **and the picker
  opens where the file is**, so the case folder is already on screen and the
  pick is one click. (A page cannot walk up from a file to the folder holding
  it: the browser hands over a file and nothing above it, which is why the
  first folder is picked at all. After that it is remembered.) **Picking the
  Text Files folder by mistake is caught**: it is where the exports are, so it
  looks like the place, and everything that makes a case folder one — the key,
  the PDFs, the worksheet, the flagged list — is the level above. The reader
  says so in the bar at the top, **and the bar stays up for as long as Text
  Files is the folder open** (opening its documents no longer takes it down,
  and a Text Files folder found for a file opened on its own puts it up too);
  its button opens the picker inside Text Files, one level below the folder to
  choose. **Nothing the case is owed is written into Text Files** — it is the
  folder that is uploaded, and PDF-Linker never reads it there: Ctrl+S leaves
  `New Real Values.txt` and `LEAKS.xlsx` unwritten and says so, and the
  Flagged panel's Save does the same rather than open a picker. What you flag
  meanwhile is kept, and goes with you: open the case folder above and the
  list is that folder's, written by the next save. A `New Real Values.txt` or
  `LEAKS.xlsx` an earlier version left in Text Files is named in the bar, to
  be **deleted, not moved up**: that version wrote the list there out of one
  list every case's Text Files folder shared, so it may name other cases'
  values, and moved up it would write over the case folder's own. The reader
  does not read it in; flag or keep again in the case folder what this case
  needs, and give any answer in the stray worksheet again in the case
  folder's own. A file from Text Files opened on its own attaches the case
  folder above it whenever the reader knows that folder. Every fake is shown
  as its real value in the case the fake was written in, **lightly
  highlighted**, and hovering shows the pseudonym underneath. A one-word real
  that PDF-Linker leaves unfaked in lower case — a party's bare word that is
  ordinary English, like "Provision" — is faked, marked and offered only where
  it is capitalised, as PDF-Linker does: the "provision" of a contract is left
  alone. A word PDF-Linker never faked on its own (its key row says `full
  name only`, such as the "Provision" of a party called Provision Holdings
  whose papers use the word in prose) still reads back as the real name
  where its fake stands, but is never marked, saved as a fake or offered as
  you type. **Every fake is shown as its real value wherever it stands, a
  case name included.** PDF-Linker fakes inside case names too — both parties
  of a trial-court case, this case's own prior appeal, your party in a
  related federal cite, a writ's real party in interest — and each reads
  back, highlighted like any other name. (The reader used to leave a fake
  standing inside anything shaped like a cited decision, which left those
  showing the stand-ins.) The one thing to know: if a published decision's
  party really is named the same as one of this case's stand-ins, the real
  name shows over it, highlighted; PDF-Linker keeps the authorities a folder
  cites out of its stand-ins, and names the place in its log when a re-run
  cannot.
  The highlight's **colour and intensity** are yours to set (the swatch and
  slider beside "Mark pseudonyms", or under Options), and are remembered like
  the font — **written the moment you choose them.** Every reading setting is
  kept in two places: the local copy, written at once and the one the next
  session opens from, and the synced copy the Options page and a second tab
  read, written a beat after the dragging stops. The synced store takes 120
  writes a minute and rejects the rest, and a colour is chosen by DRAGGING: a
  write per pixel spent that quota in the first second, so the colour finally
  settled on was the one most likely to be refused — on screen for the
  session, yellow again the next morning. Each copy carries when it was
  written and the newer one wins, so a synced write the browser refuses cannot
  undo the choice, and a colour set in Options while the reader was closed
  still arrives. **Mark pseudonyms** turns the highlight and the hover off;
  **Show fakes** shows the document as it is on disk. The key is read the way
  `DeAnonymize.bas` and the Claude extension read it: columns by header name,
  operator keeps skipped, alt spellings forward-only, an ambiguous fake
  retired, the pinned tab out of the reversal. **A control word typed over a
  pseudonym in the key is not a pseudonym.** `~Rasho`, `*Rasho`, `phrase`,
  `(Cross River Bank)`, `[Law]` or Excel's `#NAME?` in a Replacement cell is
  an instruction for PDF-Linker's next full run, and the reader reads it as
  PDF-Linker does: it is never shown in place of a name or written into a
  file, and the real value it stands against is still marked orange where it
  stands in the clear. The names bar and the right-click menu say what the key
  holds for it instead of offering **Fake it**. A save that would write it —
  you answered it `yes` on the LEAKS worksheet, say — is refused with a
  message saying why: the next click of **Re-run PDF-Linker** gives it a
  stand-in (with a full run, where that is what it takes), and until then
  you retype it, or keep that one where it stands
  (right-click it: **Keep just this one**). A longer name holding an
  instruction is left whole, never written as a stand-in for one of its words
  with the rest in the clear, wrapped down a caption's column or not. A print,
  a screenshot or a copy shows such a name as █████ (see those, above). (A
  `no`, `n` or `never`, or a bracket around the whole value, is a keep, as
  before — except on an e-mail address or a website not ending in .gov, which
  PDF-Linker fakes whatever is typed against it: there the keep is an
  instruction like the rest, and the address stays marked until the run.) A
  row bound in the possessive holding an instruction (`Rashoe's` over
  `~Rasho's`) marks the bare name too. **A pseudonym that is an
  ordinary word is shown as written.** An older PDF-Linker could cut a
  surname's stand-in down to a word ("We"), and nothing in the text says which
  "we" the run wrote, so the reader used to paint the surname over every "we"
  in the case. It now leaves those words as they are, says so in the status
  bar and in a message naming the pair, and keeps writing the name as the key
  says when you type it. A full PDF-Linker run gives the name a stand-in of
  its own (current PDF-Linker repairs such a key as it reads it): delete
  `PDF-Linker Run Record.json` from the folder, and the next click of
  **Re-run PDF-Linker** does one. (An update to PDF-Linker makes that click a
  full run only when the update changes how exports are written.)
  The last few keys are
  remembered, so a lone `.txt` can be read under a key already loaded. A real
  name from the key standing **unfaked** in an export is counted in the status
  bar and underlined — that is a leak the run missed. **The names of decided
  cases are not.** Most of what a key matches in a brief belongs to the
  decisions it cites, not to the matter: a pleading names Slaybaugh, Semole
  and Renoir a dozen times each, and a key that binds a surname of this case
  which happens to be one of theirs used to mark every one of them, burying
  the leak that matters under a page of orange. A case **name** carrying the
  **citation** that makes it one — a year in parentheses, a volume and
  reporter, or *supra*, and the short form "Semole, supra" with it — is read
  as a decision, and a bound value standing inside it is that decision's
  party. So is the **short cite with no *supra***, which PDF-Linker protects
  too: the party's name, a comma, then the volume and reporter of the
  decision's own cite and a pin or page — "(Jones, 30 Cal.App.5th at p. 5.)",
  "(Jones, 30 Cal.App.5th at pp. 5-6)" — and the Style Manual's "(Jones, at
  p. 5)" where it stands as a citation (after "(", ";" or a signal such as
  *See*). Only the name is spared, never the words of the sentence before it;
  a name before a bare number ("Jones, 2019", "DOES 1", a docket, a date) is
  not, nor one citing this case's own record ("(Jones Decl., at p. 3)"). So
  is a matter named with no *v.* — "In re Marriage of Hartwell (2008) …",
  "Estate of Bowles …", "Conservatorship of …" — a writ's real party in
  interest in its parentheses ("Rasho v. Superior Court (Quillmark) (2019)
  …"), a federal or spaced reporter ("500 F. Supp. 2d 100 (N.D. Cal. 2007)",
  "30 Cal. App. 5th 1"), a name wrapped onto the next line, and a name that
  closes a page whose year opens the next. Not this case's **own caption**
  recited with a year ("In this action, Wrenfield v. Quarrow Motors (2025)"):
  where both sides are the parties the key was built from, it is no decision,
  as PDF-Linker reads it, and its names are marked and faked. It is not marked, and **the save writes no pseudonym over it**, which
  is what would have put out a citation to a case that does not exist. That
  was the classic **keep**, made automatic. The citation is the whole test: a
  caption has no reporter, so "Rasho v. Quillmark, Defendant" at the head of a
  pleading is still a leak — the one that matters most. **The count opens a
  bar over the text**, the same one the LEAKS worksheet gets: counting them is
  not finding them, and on a forty-page export they are wherever they are.
  Clicking it (or **Alt+L**, with **Shift** for the one before) goes to each
  in the order they stand in the document, marks it, and gives the decisions
  as buttons — **keep just this one**, **keep in this case**, **never fake it
  anywhere**, **fake it**, or leave it for now, which the save leaves as it
  stands until you decide. The buttons and the arrows are one row at the top
  of the bar that holds still from one name to the next, as the worksheet's
  does; between documents the decisions go out of sight and › stays where it
  was. Under them the bar
  says which of how many, and the page and line it stands on, and the walk
  wraps at the end. Where the case folder has no `LEAKS.xlsx` that is the
  whole review: the key is attached, the names it binds are underlined, and
  this walks them one at a time. Where the worksheet's own bar is up, this one
  sits under it. **And it walks the folder, not the document.** The marks read
  the document that is open; the folder holds the other forty, and a name left
  in the clear in one of them is exactly as much of a leak. Once a document
  has been read, the rest of the folder is **swept** on idle — each export
  read once, under the same key, past the same keeps, the names of cited
  decisions spared as on the page — and the count says what they are carrying.
  Step past the last name here and the reader **opens the next document that
  has one** and goes on there; a document with none of its own still steps
  into the folder. The sweep is thrown away whenever the key or the keeps
  move, being an answer about them, and a document that has been saved is
  struck from it once nothing undecided is left in it. **fake it** is the
  other half of the bar: the keeps answer the names that must stay, and this
  answers the ones that must go. **The save fakes only what has been decided.**
  The name is settled, the walk stops offering it, and the next save writes
  the pseudonym. By value and not by place, since a save fakes every
  occurrence of a name alike. The count says how many are settled and waiting
  on the save, the bar counts what has been answered here, and the settling
  is remembered for the case, closing the tab included — through keeps taken
  on other names. With a case folder open the save writes the pseudonym
  wherever the name still stands in the folder, asking first before it
  writes a document you have not opened. Choosing another case's key, or
  forgetting the folder, puts the settling away until the folder is opened
  again. Where there IS a worksheet the bar above
  the text is still the way through its rows; this steps what is standing in
  the text, which is not the same list (a worksheet is one row per value, and
  a value leaks wherever it leaks).
- **A warning while PDF-Linker is running on the folder.** A run leaves an
  `ETA ~6.04PM (6 of 13).txt` file in the case folder while it works and
  replaces it with `DONE 6.12PM.txt` when it finishes. Open an export while
  the ETA file is there and a red bar under the toolbar says so, with the
  estimate: the run is rewriting the exports, and then the key and LEAKS.xlsx,
  so what you are reading may be replaced under you and anything you save
  before it finishes can be overwritten. **×** puts the bar away; it comes back
  with the next document you open while the run is still going. While it is
  up the reader looks at the folder again every half minute and whenever you
  come back to the window, and when the run ends the bar says so (with its
  DONE time, or that it stopped without one) and offers **Read the folder
  again**, which reloads the key, the worksheet and the PDFs and reopens the
  document as the run left it. That bar stays up until you do (or put it
  away), since until then the reader is still holding the key from before the
  run. A run that crashed leaves its ETA file behind
  until the next run clears it; the bar then adds how long ago the file was
  last updated (the run rewrites it after every PDF), and `pdf_linker.log`
  says whether anything is still going. The reader can only look while it
  holds the case folder, so a file opened on its own, with no folder known,
  gets no warning.
- **▶ Re-run PDF-Linker, from the reader.** With a case folder open, the
  toolbar's **▶ Re-run PDF-Linker** saves everything first (every document
  you changed, the flags, keeps and LEAKS answers, and any PDF changed in PDF
  mode), then starts the folder's own `Re-run PDF-Linker` launcher, exactly
  as a double-click in the folder does, and closes the folder (in the app,
  its tab). **Set it up once per computer:** double-click
  `Register Reader Button.bat` in the PDF-Linker folder (no administrator
  rights; run it again if Python or PDF-Linker moves). The first time you
  press the button, Chrome asks whether to open PDF-Linker: say **Open**, and
  tick "Always allow" to stop it asking. If a save does not go through,
  nothing runs and the folder stays open. If PDF-Linker does not start within
  a minute and a half (the computer is not set up, or Chrome's question was
  declined), the reader says so and the folder stays open, everything saved:
  double-click `Re-run PDF-Linker` in the folder instead. A launcher written
  by a PDF-Linker from before the button does not say where its folder is, so
  the first time, double-click it yourself; the run writes it afresh.
- **🩺 Diagnose a page.** When a page reads badly and the PDF looks fine, the
  page header's **🩺 Diagnose** asks PDF-Linker why, through the same link as
  Re-run (set up the same way) and without starting a run. **Page report**
  shows what the PDF page carries and what PDF-Linker decided about it: its
  pictures and their resolution, each text layer (font, drawn or invisible,
  size), PDF-Linker's marks on the page, every OCR decision with the numbers
  behind it, what was dropped as a second reading, and the export's reading.
  Every letter is shown as a or A and every digit as 9, so nothing real is in
  it: **Copy report** and paste it into a chat, or upload `PDF-Linker Page
  Report.txt`, which it also writes into the case folder. Where the words
  themselves matter, list in the box what must not leave (a name, an address,
  one a line, as the PDF spells it; what you select on the page before
  opening it is put there for you) and press **Copy page for diagnosis**:
  PDF-Linker writes that page alone into the do-not-share subfolder, each line
  holding one of them blanked across the page and everything else kept, both
  text layers included. It looks for each name in the PDF's text and, with
  Tesseract, in the printed page itself, word by word, so a name the
  page's own OCR misread is still found. It says which pieces it could not
  find, and if Tesseract could not run. Open the copy and look before you
  send it.
- **Nothing is saved over what a run changed.** When you come back to the
  window, or open an export, the reader looks at the case folder's key and
  LEAKS.xlsx; where a PDF-Linker run (or Excel) has changed them since the
  reader read them and the run has finished, the reader reads the folder
  again by itself where you have nothing unsaved; with something unsaved,
  the same bar says what changed and offers **Read the folder again**. Until
  you do, Save writes nothing under the old key (a name
  the run has since faked would go back into the file real), LEAKS.xlsx is
  not saved over answers typed in Excel since, and a worksheet the run
  removed is not put back — your answers stay remembered in the meantime. An
  export the run rewrote is not written over by a save with nothing in it,
  and a file opened on its own that changed, or was renamed `.txt.LEAK`, is
  not written back through its old name. A LEAKS.xlsx you dropped or loaded
  by hand while a case folder is open is never saved into the case folder,
  whatever its name: the save says it is not this case folder's worksheet
  and keeps your answers (load the file itself with 📂 to save into it).
  **New Real Values.txt** keeps the
  lines already in it that the reader did not write — a page list such as
  `did not ocr: Exhibit A.pdf | pages 3-5, 9`, or a line you typed into the
  file by hand — after the reader's own, under a comment that says so; a
  note PDF-Linker wrote over lines it put back (a keep it could not record,
  one carried for this case) stays over them; a value you withdraw leaves
  the file at the next save even where another browser put it there; and a
  page line PDF-Linker set aside (`# did not ocr: …`, the PDF's pages no
  longer matching its export) is not written back to apply — mark the page
  again once the next full run has written the export again.
- **The key, term by term.** **🗝 Key terms** in the tools panel (or a click
  on the pseudonym count in the status bar, or a right click on a highlighted
  name in the text, which opens it on that name where it stands beside the
  keep menu; a left click on a name is an ordinary click) puts a bar over the text that
  walks the pseudonym key as it stands on the page. A **term** is one row of
  the key — its real name and the pseudonym the file carries, however the case
  is written — and the terms come in the order each first appears; the list on
  the bar names every one with how many times it stands and what you have
  answered it (keep, never, phrase, or answered for any other answer), and
  picking one goes to it. **Term ‹ ›** (Alt+J, Shift+Alt+J back) goes to the next term's first
  appearance; **Appearance ‹ ›** (Alt+K, Shift+Alt+K back) goes to the place the
  current term next stands, round to its first after its last, a name wrapped
  across two lines being one place. The bar says which appearance of how many,
  which term of how many, and the page and line; the term is underlined
  wherever it stands and the one in front is marked solidly. It opens on the
  first name at the top of the window, so it starts where you are reading. It
  walks the pages on screen — this document, and with the folder read on, what
  hangs under it — and only the pseudonyms: the names the run left in the
  clear are the names walk's (Alt+L).
  **The bar answers each term as the Leaks bar answers a row:** **yes**
  (leave it a pseudonym), **no** (keep the name as it stands in this case),
  **never** (in every case), **phrase** (fake it whole), or type an answer
  (a new pseudonym for it, ~CORRECT SPELLING, *CORRECT TEXT or [part to
  keep]) and press Enter. Each answer moves on to the next term — except where
  you opened the bar (or moved it) by clicking a name in the text: then the
  answer stays on that name, since you came to answer that one. Step on by
  hand (Term or Appearance ‹ ›, Alt+J/K, the term list) and the answers after
  that move on again. No and never
  take effect on screen at once. Phrase and a typed answer go to PDF-Linker
  in New Real Values.txt, are listed in the Flagged panel (× withdraws one),
  and are put in by the next Re-run PDF-Linker, which does a full run where
  a new pseudonym has to replace one the files already carry. A
  `*CORRECT TEXT` answer (a scan error) is also written into the text at
  once, as a Leaks row's is (below).
- **The LEAKS worksheet, row by row, in the text.** PDF-Linker's leak triage
  is `LEAKS.xlsx` in the case folder: one row per flagged value with a
  **Fix?** cell to answer, and PDF-Linker reads the cells back. The
  reader attaches the folder's worksheet when the folder is opened (or **⚠
  Leaks** loads one; a dropped `LEAKS.xlsx` attaches too) and works it **one
  row at a time**: the current row stands in a bar above the text — value,
  type, file and page:line, both Context quotes with the value bolded, the
  Notes — and the text **opens the row's own document and scrolls to its page
  and line**, the value marked wherever it stands (the occurrence the bar went
  to strongest). The page stays editable underneath, and side by side the PDF
  follows as it always does. **yes / no / never / phrase** are buttons, in
  one row at the top of the bar with the walk's own (‹ ›, Next unanswered,
  Find in text, Save), and that row holds still: the row's value, Context
  and notes are under it at whatever length they run, so each button stays
  where it was as you click through. Anything else the cell takes — the
  replacement, `~CORRECT SPELLING`,
  `*CORRECT TEXT` (`**` in every folder), a `[part to keep]` — is typed and
  applied with Enter; **Alt+Y**, **Alt+N**, **Alt+↑/↓** work from the page.
  **A `*` answer is written into the text the moment you give it**, as a
  page you typed out with ✎ Use my text is: the correct text replaces the
  value wherever it stands as a whole word, in each spot's own capitals
  ("SMLTH" becomes "SMITH"), on the pages on screen and in every export of
  the folder the row names, and the files are saved there and then, with
  the answer in `LEAKS.xlsx`. A correct text the key fakes goes into the
  file as its pseudonym. Ctrl+Z puts the text back. The next Re-run
  PDF-Linker still reads the answer: it corrects the PDF's own OCR text and
  the original copy, and keeps the correction in the key, so every later
  full run writes the export the same way. Accepting a `*` PDF-Linker
  pre-filled writes it in the same way.
  **A row PDF-Linker answered for you is still a row to answer.** Where the
  sheet arrives with a `~value`, or a `*value` its Notes say it pre-filled,
  already in its Fix? cell — its own reading that this value is a
  misspelling or a scan error of that one — the review stops on it
  exactly as it stops on an empty cell, and the bar says whose reading it is.
  The suggestion is usually right, which is why it is pre-filled; when it is
  wrong it is wrong in the way that matters most, since a `~Martin` over a
  real "Marin" writes a real name into the file as though it had been checked.
  **accept** (**Alt+A**) takes it as it stands and the row stops coming back;
  typing anything else overwrites it. An acceptance writes nothing to the
  workbook — the cell already says it — so it is remembered in the reader,
  beside the unsaved decisions, and a save does not clear it; nor is it ever
  counted among the answers "not yet saved", and once a run has applied it
  and its row has gone, it is let go without a word. **Re-run PDF-Linker
  waits until every one is reviewed**: with one still unaccepted, it says how
  many and opens the review at the first, since the run would apply them as
  they stand. (A launcher double-clicked in the folder does not ask.) A decision moves
  you to the next row still to answer; the **Leaks** tab lists every row with
  its state and jumps to any of them. A `no` or `never` on a value the key
  binds is mirrored as one of the reader's keeps, so the orange mark goes and
  a save of the document leaves the value as it stands. A `yes` or `phrase`
  on one is the names bar's **fake it**: the save writes its pseudonym, the
  walk stops offering it and the ⚠ count calls it settled, whether the cell
  was answered here or arrived in the sheet that way. It used to count for
  nothing in the reader, and since the walk does not stop on a name the
  worksheet has a row for, the name was answered on the worksheet and never
  in the walk: every save left it in the file and warned it was `not yet
  reviewed`. Clearing the cell makes the name undecided again. **A save of the
  document writes the worksheet too**: the rows answered while reading a
  document are decisions about that document, and a decision left in the
  browser is one PDF-Linker's next run will not see, so **Save** (or Ctrl+S)
  carries them along with it — in place, through the worksheet's own handle or
  the case folder's, and where there is neither the save says they are still
  unwritten rather than opening a picker. Otherwise they are remembered until
  **Save LEAKS.xlsx** (Ctrl+Shift+S) writes them **into the same workbook in
  place** — only the Fix? cells change; every other part of the file, the
  Context quotes, the column widths and the dropdown come back byte for byte,
  and the file is read back before it is written — after which a click of
  **Re-run PDF-Linker** applies them to the files. **An unsaved answer is remembered with
  the row it answers**, its value, its file and the Context sentence it was
  quoted from, and goes back on that value wherever a run of PDF-Linker has
  since sorted it, never on whatever now stands in its old row — nor on
  another case's row for the same word: a `no` on Jordan the country in one
  case is not a `no` on Jordan the plaintiff in another, even where both
  worksheets were opened on their own beside a `Complaint.txt`, or file the
  word under "4 files". The sentence is the one the document had, so an
  answer given elsewhere in it since (which changes the export's version of
  the sentence) does not lose yours. An answer whose value has gone, or is now found in
  other files or quoted from another sentence, is discarded, and the toast on
  opening the folder or the worksheet says how many were, so you can answer
  them again. Answers an older reader remembered by row number only are
  discarded the same way, and said once. The folder's toast also says how
  many answers are only in the reader and not yet saved, "every row answered"
  included. A `yes` here is never also flagged into `New Real Values.txt`.
- **Every row still to answer is orange before the review reaches it.** Only
  the row in front used to be marked, so a name the worksheet was already
  asking about stood unmarked until the review got there, and flagging it on
  the way was wasted work (and handed PDF-Linker a value it had raised
  itself). Now each value with a row still to answer is marked wherever it
  stands, in a lighter orange with a dashed underline; the row in front keeps
  its stronger mark. A value wrapped inside a caption's column is marked half
  on each line, and the review stands on both halves rather than saying the
  value is not in the document. The marks show whenever a worksheet is attached, with the
  bar open or closed. A value answered **yes** (or **phrase**) turns **red**
  wherever it stands and stays red until PDF-Linker's next run fakes it, so
  you can see it has been answered; one answered no or never goes unmarked. A
  name the key binds is left to the key's own orange. Selecting one of these
  values on its own does not flag it (🚩 on, or Ctrl+Shift+F): the pop-up says
  the worksheet has a row for it, and **Answer its row…** opens that row in
  the bar without moving the text. A selection with more than the value in it
  is still flagged whole.
- **And through a document in the order the rows stand in it.** PDF-Linker
  writes one row per **value**, so the worksheet's own order is the order the
  values were first found — which sent a review to page 4, then page 31, then
  back to page 9, for no reason that means anything on the page. The walk
  takes a document's rows by **where they stand in it** (the page and line of
  the Where cell) instead, so a review reads a page and finishes with it. The
  **‹ ›** buttons and **Alt+↑/↓** follow the same order, not the sheet's; a
  row whose Where names no place — a sentinel, a tally — comes after the rows
  that do. The **Leaks** tab still lists the worksheet in its own order, that
  being what it is a list of.
- **‹ goes back the way you came.** A decision takes the review to the next
  row still to answer, which is often not the next row down the page: the rows
  between are answered, or the walk wraps to the top of the document or goes
  on to the next one. So **‹** (and **Alt+↑**) goes back to the row you were
  on before — after a decision, the row you just answered — and not to
  whatever row stands before the new one, which was often a row still to
  answer in another document. Press it again to go further back over the rows
  you have been through. **›** (**Alt+↓**) goes forward again over what ‹
  went back over, as a browser's Back and Forward do. Where there is nothing
  to retrace (the worksheet just opened, or you have gone all the way back)
  they step along the document as before. While the names bar is finishing a
  page, ‹ takes you back to the row just answered.
- **Instance ‹ › goes through every place the value stands.** **Row ‹ ›**
  moves from one row's value to the next; **Instance ‹ ›** (**Alt+,** and
  **Alt+.**, the keys with ‹ and › on them) stays on the row and takes the
  text to the next or the previous place its value stands, round at either
  end, the strong mark moving with it. The bar says which instance of how
  many and the page and line it is at. A decision made there is the row's,
  whichever instance you are looking at. The names bar has the same pair:
  **Name ‹ ›** walks every name the key binds standing in the clear, whichever
  name it is; **Instance ‹ ›** walks only the name in front, through its own
  places in the clear, so you can see each one before **keep in this case**,
  **never fake it anywhere** or **fake it** answers all of them at once. Both
  step the pages on screen: this document, and with the folder read on, what
  hangs under it. With both bars up, the keys step whichever walk put the
  mark where it is.
- **A review goes through the folder one document at a time.** A row stands
  in a document — its File cell — and the rows are worked **document by
  document**: every row standing in the document in front is reached before
  any row of the next one, undecided first, so a decision keeps you where you
  are and the review moves on only when that document has nothing left. The
  bar says how many of the undecided rows are in the document in front. A
  value that leaked into several documents is still **one row and one
  decision**, made in the first of them. This is what lets a case folder of
  hundreds of text files be answered at all: the reader holds the document in
  front of you and reads the next one **only once you have finished this
  one** — never the folder at once, which is what used to take the tab down.
  (Under two dozen exports it keeps working further ahead, as it always has;
  there is nothing to protect you from in a folder that small.)
- **And a page is finished before the review leaves it.** The worksheet is one
  row per value; the orange on the page is every name the key binds that the
  run left in the clear, and most of those have no row. A review that answered
  a page's last row and moved on left them standing on a page just read. So
  **where you have opened the names bar yourself** (the count in the status
  bar, or **Alt+L**), a decision that would take the review **off** a page — to
  a later page, to another document, or to the end of the worksheet — first
  stands on each name still in the clear there, and on any page it would pass
  over on its way to the next row, in the names bar with its own buttons
  (**keep just this one**, **keep in this case**, **never fake it anywhere**,
  **fake it**). The bar says how many are left on the page and that the
  worksheet's next row comes after; when the page has none left the review
  goes on to that row. **With the names bar down the review never opens it for
  this**: the orange is the reader's own finding, not the worksheet's, and a
  decision goes straight on to the next row. **skip** leaves a name for the
  status bar's walk. Closing the names bar leaves the rest of the page and
  goes on to the worksheet's next row, and the review stops on no more names
  until you open the bar again. Opening another document closes the names bar
  as it always has, so once the review moves into the next document it stops
  on names there only after you open the bar in it. Not stopped on: a name the
  worksheet has a row for — that row is where it gets answered — and the red
  flagged values, which are answers already given. Moving by hand (‹ ›,
  Alt+↑/↓, the Leaks tab, **next open**) never stops; only a decision does. A
  Word export is one page, so its names come up when the review leaves the
  document.
- **A case of thousands of leaks, under a key of thousands of names, opens and
  answers.** The reader builds one matcher out of every name in the key, and it
  used to look for them the way you would with a list in your hand: at every
  word of the document, try every name. A key of a few thousand names then cost
  a couple of seconds *per page* — and the reader reads a whole document
  whenever it opens one, marks the text, or saves, which is why the tab would
  not scroll, would not answer a button, and was eventually offered up for
  killing. The names are filed under their first word now, so the word in front
  of the reader picks out the handful that could stand there: a hundred and
  fifty pages under a key of three thousand names went from 13.6 seconds to
  18 milliseconds, finding exactly the same names. (Past about three and a half
  thousand names the old matcher was also simply too big for the browser to
  run, and said so only when the first document was opened — which is why the
  file never appeared and the screen went back to asking for one. That is gone
  with it.) Around it, the things that were done again on every
  keystroke are done once: the marks over the text are scanned when the text,
  the key, the flags or the keeps move and not when you answer a row (and then
  a beat later, like the citation underlines); the keeps are indexed rather
  than searched, so the five hundredth `no` costs what the first did; a file
  name is matched through the key once rather than once per document in the
  folder; and the Leaks list is written on rather than rebuilt. On a case of
  200 exports of 150 pages, 2,500 leak rows and a key of 4,000 names: the first
  document opens in under two seconds where it used to take 17 or fail
  outright, and ten decisions take under a second and a half where they took
  nineteen. The two long passes the reader makes over a whole document — the
  marks over the text, and building the next document before you reach it — are
  cut against the browser's own clock now, so neither holds the page: nothing
  is read ahead while you are still answering rows, and a document left
  half-built is picked up where it stopped rather than started again. Sitting
  still after opening a document cost two freezes of over a second each; it
  costs none. If something does go wrong, the bar at the bottom now says so
  instead of the reader quietly stopping where it stood.
- **Nothing is read ahead until you start a review.** The reader used to begin
  reading, parsing and building the document your first undecided leak stands
  in — and opening that document's PDF — the moment a worksheet was attached,
  whether or not you had opened the review. Open a seven-page declaration in a
  folder of forty-eight documents and the tab would stop answering within
  seconds, for work you had not asked for and could not see. It waits for
  **⚠ Leaks** now: with the bar closed the reader does nothing but show you the
  document in front of you.
- **When something does hold the page, it says what.** The heavy passes name
  themselves, and a pass that holds the thread for more than a couple of
  seconds puts that in the bar at the bottom — "the reader held the page for
  4.2 seconds — reading the marks over the text" — so a slow reader can be
  asked where instead of guessed at. And if a pass never comes back at all —
  the page stops answering and the browser offers to kill it — the name is
  written down before the work starts, so the NEXT time the reader opens it
  says what it died in the middle of. A freeze you had to kill still tells you
  what it was. That message stands in the bar across the top until you dismiss
  it — not a toast that flashes past behind the document — and its button puts
  the line on the clipboard.
- **The marks give up rather than hold the page.** Reading the names over a
  document is the most expensive thing the reader does. It now stops for
  breath between handfuls of names rather than between pages — a Word export
  has no page breaks in it at all, so "a page at a time" was the whole file in
  one go — and if it has spent more than eight seconds on one document it stops
  altogether, says so in the bar, and leaves the words on the page. The next
  document gets a fresh start.
- **The pages a leak stands on are drawn before you reach them.** Every page
  a review will visit is named in the worksheet's rows before it gets to any
  of them, so with a worksheet attached the reader goes and gets them: the
  rows are read in the order the review will actually reach them, each row's
  PDF is opened, and its own page is drawn into a bitmap held ready. A page
  coming into view is painted from that bitmap at once, where a **Loading…**
  box used to stand, and pdf.js draws the sharp one over it a moment later.
  Only a window of pages is held (twelve), and the window moves with the
  review: what it leaves behind is closed, and nothing at all is held while
  the PDF side is put away. The **exports** the rows name are read ahead the
  same way, each held against the file it came from (name, size and
  modification time), so an export written since, by a save here or another
  run of PDF-Linker, is read again rather than remembered wrongly. **The PDFs
  behind them are closed again as the review walks past them** — a PDF holds
  its bytes, its pages and the line grid read off every one of them, and a
  folder of three hundred of them cannot all be open at once.
- **`Combined Text.txt` brings its PDFs with it.** The combined file PDF-Linker
  writes into the case folder is listed first among the documents, and its
  members — the `# Documents in this file:` list on its first page, in
  order — are each matched to their own PDF: the case folder's through the
  key, or PDFs picked by hand (**⇄ PDF pages… → Pick PDFs…**, or a drop),
  several at once, each matched to its member by name through the key and,
  where no name settles it, by the order the file lists them. The status bar
  says which members still have no PDF.
- **Editable — once you say so — and the file never learns the real names.**
  A document opens **protected**: reading, selecting and flagging can never
  nudge a character into it. **✎ Edit** lifts that for the document in front
  of you, **Ctrl+Z** and **Ctrl+Y** undo and redo through the reader's own
  history (the browser's cannot survive the pseudonym rewrites) — the
  decisions too, in their place among the edits: a flag, a phrase, a value
  taken off the Flagged list, a keep, a "fake it" and a LEAKS answer (the
  review goes back to that row) are each one step, and the toast names what
  was undone. An undo moves back only what that decision moved, so a value
  the case folder's list brought in since stands. ⊘ Did not OCR and ↻ OCR
  This Page are undone as page edits, as before — and **Save**
  (Ctrl+S) writes the text back to the same file. With a case folder open,
  moving to another document keeps your edits: the one you leave stays
  unsaved, and the same Save writes it (see *Every document you change stays
  unsaved*, below). A
  pseudonym span always writes its **fake**; a real name typed in is marked
  as its pseudonym as soon as the caret leaves it. **Only the name typed** —
  or pasted, or put in by Replace: typing on a page used to mark every real
  name standing in it, so a word added on line 1 marked line 2's missed name
  and turned a cited decision's party into a pseudonym, a citation to a case
  that does not exist. Now a name the page already had is left for the
  review, wherever the typing was and whatever an Enter moved, and a cited
  decision's party is never marked, typed or not (a citation pasted whole keeps
  its names). A party marked at the Space prompt before the rest of its
  citation was typed goes back to the name as typed once the citation is
  whole, and the toast says so; Ctrl+Z puts the mark back. After a save, what
  the file holds counts as already there. A
  real name the key binds that is standing in the clear and **not yet
  decided** is left exactly as it stands (see *A save before the review is
  over*, below); the save refuses outright rather than write one you **did**
  say to fake. Deleting a marked name deletes the fake. That check reads the
  **pages** of the file, not PDF-Linker's page headers: a page you transcribed
  comes back from a run under a header ending "this page's text layer is the
  operator's transcription", and with a key that binds "Operator" every save
  of that document used to be refused over a word that no page shows, Find
  cannot find and nobody can retype.
- **Every document you change stays unsaved until Save, and Save writes them
  all.** With a case folder open, opening another document never asks you to
  discard anything — from the Documents list, the find walk, Replace walking
  on, the reel, a LEAKS row or the names walk. The document you leave keeps
  its edits, unsaved: the Documents list tags it **unsaved** — a label: a
  click on it opens the document, as a click on the row does, and the **×**
  after it drops that document's edits, after asking (the file stays as it
  is) — and opening it again, or the reel hanging it, brings them back. **Save** (Ctrl+S) writes every unsaved
  document of the folder at once, each in place through its own file, after
  reading every one for a real name it must not write — one failure writes
  nothing. The status bar counts them (`● 3 documents unsaved — Save writes
  them all`), its tooltip lists each one, and closing the tab asks first.
  **Every decision is unsaved too, and the same Save writes it:** flags,
  keeps and phrases (`New Real Values.txt`, including the last flag
  withdrawn), the pages marked ⊘ Did not OCR, ↻ OCR This Page or ✎ Use my
  text, LEAKS answers (`LEAKS.xlsx`), a Master Keep removal the workbook
  would not take at the time, and a name you said to **fake** — remembered
  for the case now, not just the session, and written as its pseudonym in
  every document of the folder where it still stands (Save asks first before
  writing a document you have not opened). The **Flagged** panel lists those
  names, each with a **×** that withdraws the decision: no save writes it
  from then on (what one has written stays written), and where it still
  stands in the clear it is yours to decide again. **A file written since your edits
  began is never written over.** If PDF-Linker or another window wrote it,
  the save names it and keeps your version unsaved, and opening it says so
  and offers **Take the disk's version** — there is deliberately no "write
  over it", which could put back names PDF-Linker has faked since — and the
  save the names walk and the LEAKS review make on the way out of a document
  is written the same way (a document it cannot write holds the walk there,
  and says why; it never goes to a Save picker or a download). Leaving the
  case folder with documents unsaved asks first: **OK** saves them all and
  goes on; **Cancel** saves nothing and asks next whether to leave without
  saving — the edits are dropped, and a page on screen goes back to what its
  file reads — or to stay. A file opened on its own, outside a case folder,
  asks "Discard unsaved edits?" as it always did; once its folder is opened,
  it is one of the folder's documents like the rest.
- **The numbers are the paper.** On a numbered page the line numbers are
  fixed and the text moves between them. **Enter** sends the text after the
  caret down into the next numbered slot, and the slot below takes what was
  there, on down until an empty slot absorbs the shift — with no empty slot
  left, the last line's text lands on a new unnumbered line at the foot of
  the page, so nothing is lost. **Backspace** at the start of a line joins it
  to the line above and pulls the run below up a slot; **Delete** at the end
  of a line is the same join from the other side; a **paste of several lines
  goes in as one edit** — its first line typed where the caret stands, the
  rest laid into the slots below in a single pass, the text below moving
  down once. So where the export left line 7 empty and the PDF has text on it,
  click line 7 and type: the file gets ` 7  ` and your text, and PDF-Linker's
  next run reads it as line 7. **A selection across lines** deletes as in any
  editor — Backspace, Delete, Ctrl+X, typing or a paste over it takes the
  selected text and joins what is left of the last line to the first — but the
  numbers stay: each line keeps its number, and the text below comes up as
  Backspace brings it up. The numbers never take a keystroke. A
  **Ctrl+Backspace** at the head of a numbered line's text, or a
  **Ctrl+Delete** at its end, joins the lines as Backspace and Delete do
  rather than deleting a word across the number (within the line they delete
  a word as usual).
- **The documents with leaks in them are ready before you open them.** Open a
  case folder with a `LEAKS.xlsx` in it and the reader starts getting the
  documents its rows name — whichever document you came in on, and whether or
  not you ever click them in the list. Each is read, parsed and its pages
  **built off the page**, in the order the review will actually reach them
  (the row in front, the undecided rows after it, then the rest), and opening
  one is then putting those pages up rather than making them. The **Documents**
  tab marks the ones that are ready and says how many (`3 of 3 with leaks
  ready to open`).
- **And which of them is still carrying a real value.** A document with a name
  the key binds standing unfaked in it, or a flagged value the next run has
  yet to reach, wears a **⚠** beside its name in the **Documents** tab, and
  its tooltip says how many of each. The status bar already counted what the
  rest of the folder was carrying, but a number does not say *which* of the
  forty it is, and the Documents tab is where the next one is chosen. The
  documents on the page are counted from the marks over them — which know the
  edits the file has not been given yet, and the names the walk has settled —
  and the rest from the folder sweep, which reads each file's own text. Where
  the marks are off (a document they cost too much on) the file's own
  reading stands.
  Gradually, and within a budget: one document at a time, in idle time, each
  built in slices of pages, so the building never stands between you and the
  page you are reading. How many are held is what fits — up to six of them and
  four hundred pages between them, which on a case of ordinary exports is
  every document with a leak in it and on a case of long ones is the next two
  or three. **A document of more than two hundred pages is never held**: that
  is the combined file, and holding it is what takes the tab down. What the
  window has passed is let go of, furthest from the row in front first. A key
  loaded or changed drops them all (their pages carry that key's translation);
  a keep decided since, or the pseudonym toggle flipped since, is put right as
  the document goes up rather than built again.
- **Opening a document with its PDF beside it does not lock the page.** The
  two columns are matched page by page — each text page laid on its PDF
  page's own grid — and that matching asks for a pass over the whole document
  every time anything about the PDF side changes. Each of a document's PDF
  pages reports its size as it is opened, and its line grid lands later
  still, so a seventy-page complaint asked for **a hundred and forty passes**,
  each laying out two thousand lines against the grid: the best part of two
  seconds in which the page answered nothing, and a single stretch of a full
  second inside it. The asks are now collected and answered **once a frame** —
  eight passes for that complaint instead of a hundred and forty — the pane is
  read once per pass rather than once per page, and a line already standing
  where the pass would put it is left alone. The same complaint now blocks
  **0.6 s in no stretch longer than 0.18 s**, and scrolling it with the PDF
  alongside blocks nothing at all. The columns line up exactly as before:
  every page matched, the two sheets the same width, no drift between them.
- **A long export keeps answering while you edit it.** A paste used to be
  typed in line by line, and each of those lines pushed the page's text down
  a slot and then had the whole document re-read after it — the counts, the
  matched layout, the line lock, the citations and the highlights, over every
  page. A block of thirty lines pasted out of the PDF into a two-hundred-page
  export locked the reader up for **twenty-two seconds**; the same paste now
  takes **thirteen milliseconds**, and puts the same text in the same slots
  with the same underlines on it. Two things got it there: the paste is one
  pass and one re-read instead of one per line, and the **citation underlines
  settle a beat after the edit rather than with it** — the scan has to read
  the whole document, since a short form ("*Ibid.*", an italicized name)
  means what the cite before it means, wherever on the way that cite stands,
  and doing that between keystrokes is what made a long document feel stuck.
  A page's underlines are rewritten only where they have actually changed,
  so an edit on one page no longer throws away and redraws every link in the
  file — which is what made the reader slower the longer you stayed in it.
- **The pseudonym at the caret.** Finish typing a real value the key binds
  and a prompt at the caret names its pseudonym — the Claude extension's
  as-you-type correction, for the page. **Space** marks it as an autocorrect
  (the real name stays on screen, the fake goes underneath and into the
  file, and the space lands after it); **→** marks it without the space;
  **Esc** leaves it as typed — on the page and in the file. Press it for a
  name that belongs to a cited decision in a form the reader does not
  recognise as a citation (a short cite with no *supra*, "(Jones, 30
  Cal.App.5th at p. 5.)", is recognised now and needs no Esc: its name is
  spared wherever it stands, however it got there): the save leaves that
  name where it stands, keeps it orange and names it in red as not yet
  reviewed, for you to decide. (A name
  you have already said to fake is written as its pseudonym everywhere, this
  one included.) Every name you press Esc on is kept so, however many there
  are on the page — two short cites in a row, each Esc'd, both keep their
  names — and each goes with its text when you type or paste anywhere
  earlier on the page (on its own line ahead of it too, a paste of several
  lines included), push lines down with Enter (at the head of its own line,
  or between it and the words before it), join lines with Backspace or
  Delete, print or take a screenshot. Change the name itself (type over its
  letters, or type a different name where it stood) and it is no longer the
  one you pressed Esc on: it is offered again, and marked if you leave it.
  Delete it — its line, a selection or a Ctrl+X that takes it — and the Esc
  goes with it: the same name typed afterwards, anywhere on the page, is a
  name you typed, offered and marked like any other. **Cut it and paste it
  back** — or copy it and paste a second copy — within the reader, and the
  pasted name is Esc'd where it lands, as it was where it came from (text
  pasted from anywhere else is new text, offered and marked). Should an edit
  move it in a way the reader cannot follow — a deletion of text that
  repeats what stands beside the name, say the first of two "(Jones, …)"
  selected through to just before the second, which the reader cannot tell
  from a deletion that took the second — the reader does not guess and does
  not drop it: every place the name may now stand in the text that edit
  moved is left as typed, and the save says so in red, naming it — check
  each, and retype one that is this case's own to have it offered again. Ctrl+Z and Ctrl+Y
  keep it so: an undo puts the names you pressed Esc on back with the text
  they stand in, so a short cite deleted by mistake and brought back with
  Ctrl+Z still keeps its name. A real that opens a longer name in the key
  ("Helen" beside "Helen Rasho"), or a kept one, is never space-marked: the
  space types on, and the whole name is offered the moment it is finished. A name typed and
  left is marked by the reader on its own once the caret has moved off it —
  clicked away, moved with the arrow keys, or the page left for the Find box
  or a button — whichever page it was typed on.
- **A name you type never goes into the file as itself, however quickly you
  save.** Ctrl+S the instant a name is typed — the caret still at its end, a
  moment before the reader would have marked it, or the name broken over two
  lines — and the save writes its pseudonym all the same, and the caret stays
  where you were typing (unless you pressed Esc on it: see above). It used to
  write the real name and call it "not yet reviewed". A name pasted across a
  line break stays orange until the save writes it whole, rather than having
  its surname marked on its own. A party you typed and then typed on into a
  citation ("See Jones v. Smith (2019) 30 Cal.App.5th 1.") goes back to the
  name: before anything is written when the citation is finished before you
  save, and on the next save when you saved halfway ("See Jones", Ctrl+S,
  then the rest of the citation). A name the key holds only an instruction
  for (no pseudonym yet) is not written at all: the save stops and names it,
  every time you save, until you retype it or keep it. **Undo and redo keep
  all of this.** Ctrl+Z after a save that marked the names you typed takes
  that marking off — they show as typed again — and the next save writes them
  as pseudonyms again; a refused save undone refuses again; a party saved
  before its citation was finished still goes back to the name once the
  citation is, whatever was undone in between; and a name typed before the key
  was loaded is written as its pseudonym once it is. The names the run left
  in the clear are still yours to decide — the save leaves those where they
  stand and says so — and a deletion next to one of them does not make it
  "typed": deleting text that repeats what stands beside a name the file
  already had (a parenthetical deleted from just before "(Jones agreed.)")
  leaves that name as the file had it, named in red as not yet reviewed.
- **A row that cannot be located says so, once, and keeps saying it.** A LEAKS
  row names the **PDF** the value was found in; the review has to open that
  PDF's **text export**, and the two names do not always agree. A stem ending
  in an abbreviation's own full stop — `Payee Supp. Decl. ISO Pet..pdf` — is
  written one dot shorter in the export beside it, and under an exact-stem
  match the row's document was simply not in the folder. The review then read
  whatever was open instead and reported the value missing from a document the
  row had never named. Two things now: a name differing from its export in
  **nothing but punctuation** still finds it (asked only after the exact stem,
  and only where exactly one export answers — an ambiguous name still gets no
  answer, because pointing the review at the wrong file is worse than pointing
  it at none); and the reason a value could not be marked is **one sentence in
  the bar**, where it stays while the row is being decided, naming every
  document in play. It used to be two toasts, of which the second overwrote
  the first before it could be read. Where the export really has lost the
  value — a page of corrupt OCR deleted since the run, say — the bar says
  that: *is not in <export>, where the row puts it (p.6:14); <PDF> still has
  it; the export does not.*
- **Ctrl+F reads the whole case folder, not the open document.** The browser's
  own find reads what is in the page, and what is in the page is this document
  — with the folder read on, not even all of it, since the reel sheds its far
  end to stay scrollable. A matter is forty exports, and *where does this name
  appear* is a question about the matter. So Find is the reader's own: a bar
  under the toolbar, every hit in this document marked and the one in front
  marked solidly, **Enter** for the next and **Shift+Enter** for the one
  before — and when this document runs out the walk **opens the next export
  that has one** and stands on its first hit, round the folder from wherever
  it was started and back again. The bar says which hit of how many is in
  front, where it stands, and how many are in how many other documents.
  The other documents are counted **page by page, as a page on screen
  reads**: never a page header, a DOCUMENT banner or a margin number, and
  never a phrase across a page break — so the count is what Replace all
  replaces plus what it leaves standing. A document hung on the reel is
  counted once, on the page. `Combined Text.txt` is counted apart (`·
  Combined Text.txt: 6, left to PDF-Linker`): PDF-Linker writes it again from
  the exports.
  **Find finds what the screen shows.** The query is looked for as typed:
  in this document as it reads, and in every other export as it would read
  if the walk opened it. With the real names on screen, the other exports
  are read **through the key**: the files carry the pseudonyms, so each is
  searched with its fakes turned back to the names, and a name standing in
  the clear in one export and faked in another is found in both. **With
  Show fakes on, a real name is found only where it stands unfaked** (a
  leak, or a value kept where it stands), and with it off a pseudonym is
  found only where the key leaves it standing. A hit on the other face
  would mark text that does not say what was typed. Esc closes; 🔍 Find in
  the tools rail opens it over whatever is selected.
- **Replace, under Find (Ctrl+H).** **Replace…** on the find bar, or
  **Ctrl+H**, opens a second row: what to put in place of the hit.
  **Replace** (or Enter in that box) replaces the hit in front and stands on
  the next, and › opens the next document with a hit and goes on there (the
  one left keeps its edits). **Replace all, with a case folder open, replaces
  every hit in the folder**: the pages on screen and every other export that
  has one. It reads the folder for the question first, then prepares each
  document off the screen in turn (the replace row says which, and **Esc**
  or **Stop** ends it with nothing changed), and then asks once, naming the
  documents on screen and off, what will be left standing, and the real names
  the replacement carries. **Nothing is written by the bar**: every changed
  document is unsaved until you save, and **Ctrl+S writes them all**. (It
  used to replace on screen only and leave the rest of the folder alone, on
  purpose; that was reversed at the owner's direction.) A replace is an edit
  like typing: one step of the undo history — **Replace all is one Ctrl+Z**,
  however many pages and documents it touched, and that step stays in the
  history when you open another document — and a real name typed as the
  replacement is marked as a pseudonym, so the file carries the fake. One
  Ctrl+Z, or **↶ Undo replace in folder** in the replace row (the last three
  replaces in the folder), puts every document back wherever it is by then:
  one saved since becomes unsaved again with its old text, and a save writes
  it only where the file still reads exactly what the reader wrote; one
  changed since the replace — edited and saved on top of it, say — is left as
  it is, and named. Where none of the replace's documents is on screen to be
  seen coming back, or one of them has been saved since, Ctrl+Z (and Ctrl+Y)
  asks first, as ↶ does, and the toast always says what was put back. In a
  box of the find bar, Ctrl+Z is the box's own undo: it takes back the letter
  typed there, not the replace. `Combined Text.txt`
  is never replaced in — it is counted, and PDF-Linker writes it again from
  the exports; with it open, Replace all stays in it. Without a case folder
  open in full (a file on its own, or a folder attached for one file's key),
  Replace all replaces on the pages on screen only, and says so. It works on
  a protected document and leaves it protected. **A
  pseudonym is replaced whole or not at all.** Find "Helen Rasho" and the
  name is replaced; find "Rasho" inside a span that fakes "Helen Rasho" as one
  name and that hit is left standing, and the bar says so, because what would
  remain is half a real name with no fake to write in its place. A value kept
  where it stands is treated the same way. On pleading paper the line numbers
  never move: a phrase wrapped across numbered lines loses its words on both
  lines, and the replacement goes where the phrase began.
- **Match case.** The checkbox on the find bar (or **Alt+C** in either box)
  finds only what is written in the same capitals: "Court" and not "court"
  or "COURT". It holds for the rest of the folder too, which is searched
  through the key, because the key writes each pseudonym in the capitals of
  the name it stands for. Replace and Replace all follow it. It is off when a
  reader opens, and off, case is ignored.
- **Flag what the run missed — and un-flag what it got wrong.** The point of
  reading the real names is to spot the ones that are *not* marked. Select
  such a name and flag it from the pop-up beside it (or Ctrl+Shift+F). **With
  many to flag, turn flagging on**: **🚩 Flag real value** in the tools panel
  is a switch, and while it is lit every name you select with the mouse — a
  drag or a double-click — is flagged as you let go, with no button in
  between. The selection shows red while it is on. A selection with a
  question to it (a passage, a pseudonym, the orange name alone, a value kept
  where it stands or by the Master Keep) is not flagged; it stays selected
  with the pop-up asking. **Nor is a party of a cited decision** — "Kremerman"
  in "Kremerman v. Ford Motor Co. (2019) 30 Cal.App.5th 1": a flag hands
  PDF-Linker the name as one of this case's own parties, and where the
  decision's other side is this case's party already (Ford, in a case against
  Ford), or both sides are flagged, its next run takes the citation for this
  case's own caption and renames the published decision. The pop-up says so,
  and its own 🚩 Flag flags the name only if you press it, for a name that
  really is this case's own; Ctrl+Shift+F refuses it outright and says why.
  Click the button again to turn it off; it is never
  on when a reader opens. **A value flagged already is marked red the moment
  you flag it**, everywhere it stands, so you can see it is done as you read
  on. Select it again and the pop-up says it is flagged already (and does not
  offer the flag); a word of a longer flagged name says which name it is part
  of. With 🚩 on, letting go over either flags nothing again: the selection
  stays, with the pop-up saying so. The
  **Flagged** panel collects them and **Save list to case folder** writes `New
  Real Values.txt` beside the key, which PDF-Linker reads on its next run
  as if each line had been given with `--term`. **A flag needs no full
  re-run.** The value is the operator's own instruction, so nothing has to
  re-read the PDFs to find it: double-clicking **Re-run PDF-Linker** in the
  case folder scrubs it straight into the `.txt` exports and writes its row
  into the key, reopening no PDF where nothing else in the folder needs the
  full run (a new or changed document, an updated PDF-Linker: the launcher
  decides, and `pdf_linker.log` says which it did). That launcher sits beside
  `pseudonym_key.xlsx` whether or not the folder still has a `LEAKS.xlsx` to
  triage; the older **Apply Fixes** launcher is retired, and PDF-Linker
  removes it from a folder it runs on. **A name the run half
  faked is flagged whole.** Where the run faked one word of a name and missed
  the rest — "Rosa" in the clear beside "Delgado" faked, or beside "Delgado"
  standing orange — select the whole name and flag it: the selection is
  flagged as the real names read ("Rosa Delgado", never the fake), the red
  mark goes on the words standing in the clear and not on the pseudonym, and
  the pop-up still offers to keep the faked or orange word if that was the
  mistake. Only a selection that is nothing but a pseudonym, or nothing but
  the orange name, is refused: the first is faked already, and the second is
  the names bar's question (fake it, or keep it). A word of the name already
  faked means the export carries its fake, so that flag takes a full run —
  **Re-run PDF-Linker** does one for it — and the reader says so. **A flag the
  run has answered comes off the list.** The flag is a job: this name
  is in the clear, fake it. When the key comes back with the name in it — the
  folder opened after a run, a key chosen by hand — the job is done, and the
  value is dropped from the **Flagged** panel (the reader says which), takes
  its red mark off the text, and stops being handed over in the next `New Real
  Values.txt` — and a `New Real Values.txt` on disk still listing it from
  before the run does not bring it back. **Only the case's own key answers
  them**: the one read from the folder's `pseudonym_key.xlsx`, or one loaded
  (**Load key…**, a key dropped on its own or with a PDF or a workbook) or
  chosen in the Key list while the folder is open (with no folder open, while
  the lone document whose list it is is open). The key in hand stays when a
  folder with no key file — or one Excel is holding — is opened, and the
  documents read under it as before, but another case's key that happens to
  bind the same name takes none of this folder's flags off; the reader says so
  where it mentions the key (not in a Text Files folder, whose case folder is
  the one to open), and loading the case's own key with **Load key…** takes
  them off — or, where the folder's key file could not be read, closing it in
  Excel and opening the folder again. A key dropped together with an export
  (a `.txt` or `.LEAK` document), and the key offered when the reader
  starts, belong to no folder until loaded or chosen like that: use **Load
  key…** with it (choosing the key already shown in the list does nothing; to
  go through the list, choose "(no key)" and back — never another key, which
  would take off every flag it binds — though "(no key)" also puts the
  case's **fake it** answers away until the folder is opened again). **Every case folder keeps
  a list of its own, even where two folders share a name** (two clients'
  "Opposition"; every case's "Text Files"): the reader knows each folder by
  itself, not by its name, so a keep taken in one is never read into the
  other, where it could leave that case's own party unmarked and hand its run
  a `no:` for the name. A list an earlier version kept under the bare name is
  given to the folder whole only where that version last wrote it into this
  very folder (its `New Real Values.txt` is still what was written) and no
  other folder of the name is known here. Where no other folder of the name is
  known but that cannot be shown — a list never written, or its file spent by
  a PDF-Linker run — its flags (and their phrases) are read into the folder,
  since a flag in the wrong case only fakes one more name, and its keeps and
  page lines are held aside. Where two folders of the name are known, or it is
  a Text Files folder's (whose one list every case shared), all of it is held
  aside. The reader says so once, naming every value it held, to be flagged or
  kept again — even when another folder is opened before it can, or the page
  is reloaded: the notice waits for the next message, and names the folder
  it means ("the “Smith Opposition” folder you opened"), whichever folder is
  open when it shows. **Opening another
  folder while one is still being read** (a synced drive can take seconds)
  leaves each folder's list, key and
  documents its own: the folder you opened last is the one whose key and list
  are in hand, and a file you opened on its own is not opened after all if
  another folder was opened while its case folder was being read (open it
  again). Until the new folder's own document is up, the
  one on screen is still the last folder's: a keep or flag taken in it goes
  into its own folder's list, or, once the new folder's list is in hand, is
  refused and said; Ctrl+S is refused while the folder is being read ("save
  again in a moment"); and nothing typed into it is marked with the new
  folder's key. Answer Cancel to the "Discard unsaved edits?" the new
  folder's document asks as it opens, and the last folder's document stays on
  screen that way — not saved, marked or decided in under the other case's
  key — until you open it again from its own case folder (where a name typed
  in the meantime is left as it stands and named in red by the save, not
  written as its pseudonym).
  Lone documents of one file name from different cases still share
  one list; a key chosen with one of them open answers them all. A flag kept
  for want of the case's key is only asked about again; a flag taken off
  wrongly could let the name ship. The whole value has to be in the key: a key
  that binds "David" has not
  pseudonymized a flagged "David W. Slayton",
  half of which would still be standing, and a value **kept** is not in the
  key's forward side at all — both stay flagged. **But a red mark never
  stands over a pseudonym.** The red mark says *this value is standing in the
  clear and the next run has yet to fake it*, and wherever the text on screen
  is a pseudonym the run has already faked it: the file carries the fake, and
  the real name is painted over it for reading only. So the marks read the
  page with the pseudonyms blanked — the same reading that finds the names in
  the clear — and a flagged "David W. Slayton" is marked where it really
  stands and not where the key's "David" has already been swapped out
  underneath it. (Selecting a pseudonym and flagging it was already refused
  for the same reason.) **Several words that go together are a phrase.**
  Select them — "Cross River Bank", where the key fakes or marks "River" on
  its own, a phrase around a value already flagged, or words flagged already
  as they stand — and the pop-up offers **Phrase** beside Flag. A value of
  several words already on the **Flagged** panel can be made one there too,
  without finding it again: its **+ phrase** tag makes it a phrase, and the
  lit **phrase** tag makes it an ordinary flag again. It is PDF-Linker's own `phrase`: the words
  faked **whole**, as one name, a keep on one of them notwithstanding (a
  `never: River` would otherwise ride through inside the bank's fake). It is
  read as the real names read, a pseudonym in it as the name it stands for,
  joins the **Flagged** panel tagged *phrase*, and is written into `New Real
  Values.txt` as `phrase: Cross River Bank`. Where the phrase stands in the
  clear, a save **holds it whole** — it does not fake the one word the key
  knows, which would leave "Cross Zed Bank" and nothing for the text-only
  pass to find — and the orange mark on the word inside gives way to the
  phrase's red one. Where a word of it is already faked in the file —
  anywhere in the document, not only where it was selected — the export
  carries that fake, so it takes a full run — **Re-run PDF-Linker** does one
  for it — and the reader says so. The opposite mistake, a value
  that should never have been faked (a word of a cited decision's name,
  usually), is **right-clicked**: "Keep in this case" is PDF-Linker's `no`,
  "Never fake it anywhere" its `never`. The keep takes effect in the reader
  **at once** — every occurrence loses its highlight and shows a dotted
  underline, the tooltip says the file still carries the fake, and a save
  neither rewrites the kept value to its fake nor refuses over it — and goes
  into the same file as a `no: VALUE` / `never: VALUE` line, which PDF-Linker
  reads as the worksheet's own decision on the run that actually restores the
  files. The **Flagged** panel lists both kinds, each withdrawable. **A save
  of the document writes the list too.** The flags and keeps are half of the
  same decision the document carries — a value kept is a value that save left
  standing — so a **Save** (or Ctrl+S) that finds the list changed since it
  was last written puts it into the case folder with the document and says so
  in the same line. Without a folder there is nowhere to put it, and the save
  says that instead of opening a picker nobody asked for — and so it does with
  the Text Files folder open, which is not the case folder. **A list that has
  not been written is a closing prompt.** The flags and keeps are remembered
  here whatever happens, so closing the tab loses nothing — but remembered
  here is not handed over: PDF-Linker reads `New Real Values.txt` in the case
  folder and nothing else. While what is in the panel differs from what was
  last written, the panel says so and closing the tab asks first (the same
  prompt an unsaved document raises — the one on screen or any document of
  the folder edited and left — and an unsaved LEAKS decision, a name you said
  to fake that no save has written yet anywhere in the folder, a Master Keep
  removal still owed, or a real name standing in the clear; the browser's own
  dialog is all a page gets, and which it is, the panels and the status bar
  say).
- **A keep the case already carries out asks nothing of PDF-Linker.** A keep
  says *do not fake this value*, and what that costs depends on what the files
  already say. Where the run faked it, a file carries the pseudonym and only
  PDF-Linker can put the real name back: the keep has to reach the case folder
  and the run has to happen. Where the value **stands in the clear**, nothing
  faked it — there is nothing to un-fake, the files already read the way the
  keep wants them to, and handing it over would ask a run to do what has
  already been done. So that keep stays in the reader. It is not written into
  `New Real Values.txt`, it does not make the list one the case folder is owed,
  it raises no closing prompt, and the whole of its effect is the one that was
  wanted: the value stops being marked. The **Flagged** panel tags it *already
  so* rather than *this case*.
- **A keep PDF-Linker has applied is not handed over again.** PDF-Linker reads
  `New Real Values.txt`, puts each keep on the master workbook's KEEP sheet,
  and takes the line out of the file (deleting the file once nothing is left).
  The reader used to go on holding the keep and write it into the file again on
  every save — so a keep you had since emptied or deleted on the master came
  back on the next run, again and again. Now, when the folder is opened and
  before the file is written, a keep whose line the reader wrote and the file
  no longer carries is taken off the case's list. If the master workbook is
  attached and does not keep it (you removed it there, or the run could not
  record it), the reader says so by name — it is not sent again, and you can
  keep it again if it should stand. If the workbook is remembered but the
  browser wants your leave to read it again (or it could not be read), the
  reader says the keep could not be checked against it: allow the workbook,
  look for the value there, and keep it again if it is not. A line still in
  the file is still owed: PDF-Linker leaves a keep there, under a `#` note,
  when it could not write the master (Excel holding it) and when a typed
  `--fix-leaks` left it waiting for the full run (a click of Re-run
  PDF-Linker does that run for it instead), and the reader writes it again with the
  rest. Only the folder the line was written into counts: a copy of the case
  under the same name keeps a list of its own, so a keep taken in one is never
  read into the other, nothing is taken as applied there, and a run on the
  copy spends its line in the copy alone. A
  list the Flagged panel saves through the save picker or a download, because
  the folder refused it, is a copy outside the folder: the reader says so,
  and goes on counting the folder's own file as still to write until it can
  write it (or you point the picker at that very file). A keep you withdraw
  (its ×, *It is a pseudonym after all*) after it was written is not read back
  in from the file when the folder is next opened; your next Save takes it
  out of the file. A keep you take again is a new decision and is handed
  over. With the case open in two reader tabs, a
  keep withdrawn in one comes off the other at once, and a keep taken in one is
  read back in from the file even where the other tab, opened before it, has
  since stored its own list — but a Save from that other tab still writes its
  own list, so take a case's decisions in one tab.
- **And it writes each document as it leaves it.** Deciding a document's names
  is a save's worth of work: the names settled are written as their
  pseudonyms, the keeps taken go into `New Real Values.txt`, a worksheet row
  answered on the way goes into `LEAKS.xlsx`. None of it used to happen, so
  the walk moved on and left a document still carrying real values with
  nothing on screen to say so — the count and the bar are about the document
  now in front. The save happens on the way out, and **the ⚠ Leaks worksheet
  review does the same**: its rows are walked a document at a time too, and
  the rows answered in one are written before the next is opened.
  **Only after a decision, though.** Stepping past a name, skipping one,
  pressing ‹ to look back at a row — none of that is a decision, and a
  document nobody decided anything in is left exactly as it stands, bytes and
  timestamp and all. What counts is a name answered (kept, or *fake it*) or a
  Fix? cell written.
  And **a save that does not happen holds the review**: the standing assertion
  refusing, or a file that would not be written, is exactly the moment not to
  move on. The bar stays where it is and says why. In a case folder this save
  is written as every save there is: in place, never over a file PDF-Linker
  or another window has written since the edits began, and never to a Save
  picker or Downloads.
- **The walk does not stop at the end of a document.** The names standing in
  the clear are a folder's worth of work, and the bar over the text used to go
  down the moment the open document ran out of them — leaving the walk to be
  picked up again from the count in the status bar, at the other end of the
  window, once per document. It stays up now: answer the last name here and
  the walk opens the next export that has one and stands on its first, and ›
  does the same from the bar. Where the decision just taken threw the folder's
  reading away — a keep is a question about every export, so it does — the bar
  says the folder is being read and goes on by itself the moment it answers.
  And it goes round the folder in reading order, the document *after* this one
  first, rather than back to the top of the list each time.
- **And it does not walk the folder on its own.** Two readings say where the
  names are, and they are not the same reading: the marks answer for the
  document open — they know the spot keeps taken in it, the names the walk has
  settled, and the edits the file has not been given yet — while the folder
  sweep answers for the files on disk, which know none of that. Where the two
  disagreed about a document, the walk landed there, found nothing and went
  straight out again; and since opening a document does not change what the
  sweep read, the row that sent it there was still there the next time round.
  Two such documents and the reader clicked between them as fast as files
  open — at the *end* of a review, when every document that really was carrying
  a name had been answered and the rows left over were exactly the ones the
  page disagreed with. The page's own reading is kept and honoured now: a
  document it has read and found nothing standing in is not offered as a stop
  again until the key or the folder moves, and the **⚠** in **Documents** goes
  on saying what that file itself carries. A document whose reading has not
  landed yet is not called empty at all — the bar says it is being read and
  waits, rather than leaving a document nobody read. One whose marks cannot run
  (a document they cost too much on) has no answer to give
  either way, so the walk stops there and says so. And a run of documents
  opened one after another with nothing found in any of them stops at eight,
  whatever the reason. Stepping the walk by hand is never a runaway and none of
  it applies: › goes where › says it goes.
- **And the question is the case's, not the document's.** A keep applies to
  every export in the folder, so "was it faked?" is asked of every export in
  the folder: a pseudonym standing in one of the other forty is a name the next
  run is the only thing that can restore, whatever the document on screen
  happens to say. The folder sweep already reads each export once to find the
  names standing in the clear; the same reading writes down which pseudonyms
  stand, and that index — an answer about what the run wrote, which taking a
  keep does not change — is kept across decisions and rebuilt only when the key
  or the folder's list of documents moves. One document that will not open is
  enough to withhold it: a missing file reads as "this pseudonym stands
  nowhere", which is the one wrong answer that costs a name.
- **Until the folder has been read, a keep is owed.** A keep taken before the
  sweep has answered is tagged *checking* and goes into the list like any
  other, because a keep wrongly held back is a name the run never restores and
  nothing ever says so. When the reading finishes it is settled — or left owed,
  if a pseudonym turned up. The move toward *already so* is the only one that
  needs evidence, and it is never made for a keep already written into
  `New Real Values.txt`: that line is PDF-Linker's now, and a run leaving a
  value alone that was already standing costs nothing. Two other things keep a
  value on the list whatever the folder says: **Never fake it anywhere**
  reaches the next matter through the file and nowhere else, and a value
  PDF-Linker has itself raised on `LEAKS.xlsx` has a row waiting on an answer,
  which is where it gets answered. With no case folder open there is nothing
  to sweep, and the open document is the whole of the case the reader can see.
- **A keep stays visible.** A value kept is a decision, and with the orange
  mark gone (it is not a leak any more) nothing used to say so — the name read
  like any other word, and a page read a week later gave no sign which names
  had been left alone on purpose. Every kept value standing in the clear now
  carries the **same dotted mark a kept pseudonym** does, counted in the status
  bar ("3 kept values standing as they read"), for the rest of the session and
  every session after: the keeps themselves are remembered per case. Marked
  where the key binds something in it, which is where a keep means anything — a
  master workbook carries the settled decisions of every other matter too
  ("Court", "Clerk", "County"), and nothing in this case was going to fake
  those. The test is CONTAINS, not equals: the workbook keeps "David W.
  Slayton" where the key binds "David", and that keep is worth seeing exactly
  because the "David" inside it would otherwise have been faked. (Masking is
  untouched and still covers every keep; only the marks are narrowed.)
- **The master workbook, where it is holding something.** PDF-Linker keeps one
  workbook across every matter, whose KEEP sheet is every value you have ever
  said to leave alone. Attached here, those keeps are in force in this case
  too — but **only the ones the key binds are identified or shown**. A keep
  exists to stop a value being faked, and a value this key does not bind was
  never going to be: "Court", "Clerk", "County" and a hundred names from other
  matters do no work here, and listing them would bury the handful that do.
  The panel says what the workbook is **holding against the key in this
  document** and keeps the total as a tooltip; the marks over the text are the
  same handful; and the blanking that protects a keep from the forward pass is
  narrowed to them as well, which takes an alternation over hundreds of values
  out of every save and every repaint.
- **The master workbook is set up once.** Choose it once with **Load master
  workbook…** in the Flagged panel (or drop it on the window) and the reader
  remembers where it is: from then on it is read every time the reader opens,
  read again whenever you come back to the window after a PDF-Linker run has
  changed it, and written in place when you take a value off the Master Keep.
  The setup asks the browser for leave to read **and** write the file, so a
  later removal goes straight to it. In the installed app the browser keeps
  that leave; in a browser tab it may ask again after a restart, in a bar at the
  top (and on the panel's **Allow** button) — choose **Allow on every visit**
  and it does not ask again. If the file has been moved or deleted, the reader
  says so rather than going on without its keeps. The extension's reader and
  the installed app are set up separately.
- **Taking a value off the Master Keep.** A master keep that is wrong for this
  case stops the value being faked. A keep you made in this case that
  PDF-Linker has since applied and put on the Master Keep is listed and
  marked here too, though the key no longer names it, so it can always be
  taken back; and the **×** on a keep of this case that the attached
  workbook also holds asks to take it off the Master Keep as well. Click the **×** beside it in that list,
  select it in the text and press **Remove from Master Keep**, or right-click
  it and choose **Remove from the Master Keep**. After you confirm, the reader
  stops keeping it at once: where it stands unfaked it is marked orange, ready
  to fake and save. The workbook is changed too, if it was attached with
  **Load master workbook…** or dropped on the window: that row's Fix? cell on
  the KEEP sheet is emptied (the row and its history stay, nothing else in the
  file is touched), so PDF-Linker's next run fakes it as well. A workbook
  opened as a copy is not changed, and the reader says the value is off for
  this session only; it stays off when the reader reads the workbook again.
  One Excel is holding open (or one the browser would not let the reader
  write) is not changed yet: the removal is owed, the status bar counts it,
  and the next Save writes it once the workbook can be written. **Your own
  keeps of the value go with it**, from every entry point: PDF-Linker puts
  every keep it is handed back on the Master Keep, so a case that still kept
  the value — any case the reader remembers, the open folder's
  `New Real Values.txt`, or another case folder's — would have put the row
  straight back on its next run. The confirm names the cases and the files;
  the value comes off those cases' keeps at once, and Save takes its line out
  of the open folder's file (with nothing in it, where nothing else is left —
  opening the folder again before you save does not read it back in).
  Another case folder's file is
  changed at once, with the master, where the reader still holds that folder
  and the browser lets it write there. Where it cannot (a folder opened in an
  earlier session, or moved since), the confirm and the toast name it:
  **open that folder in the reader and Save before PDF-Linker runs there**,
  or the run puts the value back on the Master Keep. Opened, its line is not
  read back in, and Save takes it out.
- **Or keep it at one place only.** Both of those keeps are decisions about a
  *value*, and neither fits the name on every document: the Clerk's own
  signature block. Fake the "David" of *David W. Slayton* and the pseudonym
  standing there also stands for a party's "David" — which tells the reader
  the party is a David too. Keep "David" for the whole case and every David
  in it comes back. So the menu's third, narrowest choice is **Keep just this
  one (here only)**: *this* occurrence reads as itself, and every other
  occurrence of the value goes on being faked. It is an edit, not an
  instruction for the next run — the value stands in the clear at that place,
  the save writes it as it reads, the orange leak mark leaves it alone and the
  save's own assertion lets it through, all at that place only. A name wrapped
  over two numbered lines is kept whole, both halves together. An **unfaked**
  real name takes the same choice from its own right-click, which is how one
  occurrence is left as it stands without keeping the value everywhere.
  Kept spots are marked with the same dotted underline a kept pseudonym
  carries, are listed under **Flagged** with their page (click to go to one,
  **×** to fake it there after all), ride along with **undo and redo**, and are
  **remembered per document**, so reopening the export finds them again — which
  is what keeps the reader from reading the value as a leak the next time. They
  go nowhere near `New Real Values.txt`: a place in one file is not something
  PDF-Linker's value-level rules can be told, so a re-run of PDF-Linker, which
  writes the exports again from the PDFs, fakes it once more.
- **⇄ Raw — the page as the file has it, in the page's place.** Everything
  the reader does is a view: the fakes are shown as the **real** names, the
  lines are laid out as sheets, the margin numbers get a ruled gutter, the
  citations are underlined. That is the point of it — and it is the reason it
  is worth being able to see what is actually *in* the file, because what goes
  to the court, to PDF-Linker and to anyone the export is handed to is the
  bytes, not the view, and the two are meant to differ in exactly one way: the
  file carries the pseudonyms. **⇄ Raw** on a page's label, between **⊘ Did
  not OCR** and **⇄ PDF**, works the way ⇄ PDF does: the page is replaced, in
  the reader, by its own text — fixed-pitch, wrapping off as a plain editor
  opens it, with the page header, the margin numbers and the spacing exactly
  as they sit on disk, and the pseudonyms as PDF-Linker wrote them. It is not
  a rendering of the file but the same text a save writes, built the same
  way, so on a page nobody has edited it *is* the disk, character for
  character; a line longer than the sheet scrolls rather than wraps. **⇄ Text**
  puts the page back. The page's text is hidden, not removed, and still saves.
  Where the page and the disk differ it says so: the corner reads *The file
  with your unsaved edits* while there are edits to write, and a real name
  from the key standing in the text (one the run missed) carries the same
  orange mark it has on the page. One view of a page at a time: ⇄ Raw on a
  page showing its PDF page takes the PDF page off (and out of the remembered
  swaps), and ⇄ PDF takes the raw text off. Beside the PDF the page leaves
  the grid while it is raw, at the height it stood at, with its PDF page held
  level beside it. A raw page prints and screenshots in its pseudonyms like
  every other. It is not remembered: reopening the document shows its text. A
  document with no page headers (a Word export) has no page label and so no
  ⇄ Raw.
  **With ✎ Edit on, the raw text takes typing**, and what you type is the
  file: a pseudonym typed reads as its real name once you are back on the
  page, and a real name the key binds is written as its pseudonym, as it is
  when typed on the page. On pleading paper a **margin number typed with
  one space after it** ("9 37. Oakenshaw…") is set back in its column
  (" 9  37. Oakenshaw…"), as the export writes it, so the page still reads it
  as line 9 — only a number from 1 to 28 that takes its place in the numbers
  climbing down the page, never a paragraph number in the text. The raw text
  shows it set back once the caret leaves it, and opening ⇄ Raw on a page
  whose file already has such a line, then going back to ⇄ Text, sets it back
  too (an edit to save). **Move the 1 or the 28 and the margin follows:**
  type the 1 (or the page's last number) onto another line and every number
  between the two ends is laid again evenly between them, in the raw text at
  once; the end you did not move stays on its line. Each line of text takes
  the number nearest where it now stands, a line that falls between two
  numbers is a half line, and a number no line takes is a bare one. Above a
  moved 1 and below a moved 28 nothing is numbered. The number already on
  the line need not be deleted first: "28 17  text" or "2817  text" is the
  28 typed onto line 17, and the 17 goes. Typing into line 1's or
  line 28's text moves nothing, and Ctrl+Z straight after takes the
  respacing back. The page header (and a combined file's banner) is
  PDF-Linker's and takes no edit. The page catches up a moment after you stop
  typing, and at once when you click away, press ⇄ Text or save; Ctrl+Z inside
  the sheet takes back a keystroke, and Ctrl+Z on the page takes back the
  whole burst of typing.
- **A flag does not rearrange the page.** Flagging a value, or keeping a
  wrongly faked one, used to open the Documents / Flagged panel to show the
  list growing. Flagging is done *while reading*, often several in a row, and
  having the page narrow and re-lay itself each time — the PDF pane with it —
  is the reading interrupted to be told what the toast already said. The panel
  now switches to **Flagged** if it is open and stays shut if it is not. What a
  decision needs is not to be shown but not to be lost, and that is the save
  prompt's job: the Save button lights, the status bar names what is waiting,
  and closing the tab asks before it goes.
- **💾 Save is lit whenever a save would do something.** Flagging a value the
  run missed, keeping one it wrongly faked, answering a row of the LEAKS
  worksheet — each is a decision that lives in the browser until it is written
  into the case folder, and none of them touches the text. Save used to stay
  greyed out over a whole review's worth of them, so the button said there was
  nothing to save when there was, and you had to press **✎ Edit** to get at it.
  It now lights for any of them, the status bar names what is waiting
  (`● New Real Values.txt to write`), and such a save writes **only** those —
  the document's own bytes and timestamp are left alone, since its text never
  changed. **With a case folder open, one Save writes all of it**: every
  document you have changed (on screen, or edited and left), every document
  where a name you said to fake still stands, the decision files, and a
  Master Keep removal still owed — `● 3 documents unsaved · New Real
  Values.txt and LEAKS.xlsx to write · 2 decided names to write as pseudonyms
  (in 4 documents) — Save writes it all`, with each item on its own line in
  the tooltip. Off-screen work shows its progress in the status bar (`Saving…
  D Proof of Service (3 of 5) — Esc stops`; Esc stops it before anything is
  written), and the toast says first any document that was not written
  (changed on disk since, or refused by the file system — the others are
  written), then the documents written, in the Documents list's order and six
  at most by name ("…, and 34 more").
  **And a name you have said to fake is a save that would do something too.**
  A real value the run left unfaked and the walk settled with **fake it** is
  rewritten by the save on its own, and the file is written whether or not a
  character was typed. Save is lit by those names, and the status bar counts
  them (`● 3 decided names to write as pseudonyms — Save does it`), so there
  is no pressing **✎ Edit** and changing nothing just to get at the button.
  Values **kept**, the ones kept where they stand, and the parties of cited
  decisions are not counted, because the save does not touch them either.
  **A save before the review is over fakes nothing you have not decided.** It
  used to write every orange name as its pseudonym, looked at or not, so a
  save mid-review answered "fake" for every name the walk had not reached —
  a party's surname in a citation included. Now a name nobody has decided on
  (not kept, not settled with **fake it**) is left in the file exactly as it
  stood, and the save **warns** in red, by name: `⚠ 3 real names not yet
  reviewed were NOT faked — …; step through them from the ⚠ count, decide
  each, and save again.` Everything else — your edits, the decisions taken so
  far, the folder's lists — is written as usual. The ⚠ count and the names
  bar say the same thing: *undecided — the save leaves it as it stands*.
  Where the marks are off for a document (too expensive to read), nothing on
  it can be decided, so a save there fakes none of its names and says so.
  **The save reads the page as the orange marks do.** It used to read the
  text with the run's fakes standing in it, so it disagreed with the marks
  two ways: a real name that is a word of a fake (`Volunteers` inside a fake
  `Volunteers of Columbia`) was warned about as unreviewed though nothing on
  the page marked it, and once decided it was written into the middle of the
  fake; and an orange name beside a fake in a citation (`Volunteers v.
  Quillmark Corp. (2019) …`) read to the save as a cited decision's party and
  was left standing, still orange, after you had said to fake it. Now what
  is orange is what the save writes once decided, the run's fakes are never
  written into, and a name you said to fake that the save still cannot write
  is named in red rather than left silently.
  **Closing on one you have not decided does not ask.** Nothing is lost by
  the close: the name is still in the file, marked orange again the next time
  the document is opened, and a save would not have written it. The close
  used to ask anyway, as a reminder, but the prompt said there were unsaved
  changes when there were none. A name you said to fake and have not saved
  yet is owed, and closing on it still asks. Switching documents never asks:
  the walk moves from export to export by design.
- **The case folder read on, without a combined file.** A case is one filing in
  pieces, and `Combined Text.txt` is the file you read when you want the case
  rather than the motion — but somebody has to have built it, it is stale the
  moment one export is re-run, and a save of it writes every document at once.
  **↕ Read folder on** (the PDF group, on by default, remembered) is that
  reading without that file: as the foot of the open document comes into view
  the **next export in the Documents list** is read and hung underneath it,
  with a divider naming it and an **Open on its own** button, and so on down
  the folder. Nothing is combined on disk and nothing is written that you did
  not edit. **Turned off, a search ends where the document does too:** Find
  counts and steps through this document only (Replace all still replaces
  through the whole folder, as before, and says so); turned back on, Find
  reads the rest of the folder again.
  **It reads both ways.** The export you open is rarely the first paper in the
  case, so coming back up to the head of the reel hangs the export **before**
  it above, and so on back up the folder. Reading back is asked for rather than
  assumed — a document opens at its own first page, and the papers behind it
  are pulled in when the reading comes up the column, not the moment it opens.
  The reading itself does not move while they arrive: pages going in above the
  window would push it down, so the scroll is put back by exactly the height
  that went in. Going up is the more expensive direction — a page is named by
  its place in one page list, and a document hung above renumbers every page
  below it, the sections, the spot keeps and the undo history with them — so a
  document is never hung above while the leak review, the names walk or the
  redaction check is open, each of which is holding page numbers of its own.
  Everything that already knew how to put several documents beside one page
  list goes on working, because the pages ARE one list: the PDF pane matches
  each document to its own PDF through the key, the citation underlines and the
  Authorities panel run across the whole reel, and the leak review walks it.
  **The document you are reading is the one you are looking at** — the status
  bar, the Documents list, the spot keeps and the file a save adopts all follow
  the reading line across a divider. A save writes **every document you edited,
  each to its own file under its own name**, and names them; one you scrolled
  past and did not type in is not rewritten, so reading forty documents does
  not put forty timestamps through a review that changed one line of one of
  them. The reel never runs off a `Combined Text.txt` (that file is every other
  document over again, and is a reel already), and it stops after 25 documents
  in all, either end — a page of a long export is not free, and a folder can
  hold three hundred — saying so, with the next one a click away in the list.
  **The margin numbers are evenly spaced.** Where the PDF is not beside the
  page (or the page is on ✓ Use my text), a line between two numbers is kept,
  but it no longer pushes those two numbers apart: every number in the
  document is given the same room, enough for the fullest one. With no line
  between any two numbers, that is one row; once any number has a line under
  it, every number is two rows from the next.
  The **numbered margin is the boundary**: nothing the grid does puts a line
  left of it. A PDF carries margin furniture the export has not — the firm
  printed down the side, a seal, a stamp — and the body's margin is the one
  its rows share, not the leftmost thing on the page. One margin serves the
  whole document, so the numbers stand in a single straight column down it.
  **A caption box starts at that margin too**, and its column of bars runs
  straight down: a box is drawn as a table rather than on the numbered grid,
  and beside a PDF it used to take the reader's own gutter instead of the
  PDF's margin — the one page with a box on it drawn out over its own line
  numbers while every other line sat at the margin. **And the numbers stand
  one on top of the other**, in the flowing page as beside the PDF: the
  caption box's numbered rows had their numbers, and the margin's rule, a
  little to the right of the rest; and a page set smaller to fit its paper
  had its margin a little to the left of the next page's. The margin and
  the numbers' right edge are at one place on every line of every page.

  **A file opened on its own brings its whole folder, unless that crashed
  last time.** Where the reader knows the case folder a file sits in, opening
  that file adopts the folder as **Open case folder** does: the key, the
  flagged values, the LEAKS worksheet, the list of exports, the sweep, the
  reel and the PDFs matched by name. If a session **went down with a whole
  folder open**, the next file comes in on its own instead — the folder's
  **pseudonym key**, **flagged values** and **LEAKS worksheet** and nothing
  else — and the offer bar asks before reading the rest. **Read the whole
  folder** (there, or under the Documents list) brings it in and makes it the
  default again; if it goes down again, the reader is back to asking.

  The folder sweep — which reads every other export in the case for names
  standing in the clear — **is proportional to the folder, not to the key**.
  A key value holding a run of blank between its words (a name the run
  captured standing in two columns of a caption, or wrapped at the margin)
  used to be read as one gap per space, which on a page of columns quadrupled
  in cost with each space: eight of them took two seconds a page, and one
  export took **two minutes** and hung the tab. A run of blank is one gap.

  **Forget this folder** (under the Documents list) lets go of the case
  folder and reads whatever you open on its own: no sweep of the other
  exports, nothing read ahead, no reel reading on, no PDFs matched by name.
  **The key stays attached**, so the marks stand. The folder is not remembered
  either, so opening a file from it does not bring it back — **Open case
  folder** does, whenever you want it again.

  In a **big case folder** (more than two dozen exports) it stops at 8: there
  every document has a PDF behind it, and a review holds every page of the
  reel live. It also stops at **600 pages** however few documents that is,
  since twenty-five hundred-page exhibit sets are not the same reel as
  twenty-five proofs of service.
  The status bar says where the reel stands: `3 of 5 on the reel`, and where it
  has read the folder out at one end or both.
- **Auto-scroll in pages per minute, not a pixel speed.** **↓ Auto-scroll** (or
  **A**) creeps the document so you stop reaching for the wheel, and what you
  set is **pages per minute** — **[** and **]** by 0.1 at a time, remembered.
  The pixels follow from the page: each page's own rendered **height** sets the
  speed under the reading line, so every page crosses it in the same time. The
  zoom, the leading, the page width and the PDF grid then take care of
  themselves — they change the pixels a page takes, the height is measured in
  those pixels, and the pace stays put. Speeds ease over about half a second
  between pages, so a page boundary is not a gear change.
  **A scroll of your own is not a stop.** Reading is not one-directional — a
  name checked three lines back, a wheel notch that overshoots — so a wheel,
  a drag, a scroll key or the PDF pane pulling the text along beside it all
  **suspend** the creep and it picks up on its own about a second after the
  scrolling settles, from wherever you left the page. **Space** is the pause
  that sticks. It also holds still for anything you are in the middle of: a
  selection you are holding, a keep menu or a swap popup over the text, the
  LEAKS or names review (both put the text at a row and ask about that row),
  and the redaction tool — and that hold does not time out, it waits for the
  work to be put down. At the foot of the document it stops and stays armed,
  so Space reads on from wherever you scroll back to. The mode is **sticky**:
  turn it on and the next document opens already moving.
  Motion is sub-pixel. At a reading pace this is ten or twenty pixels a
  second, and `scrollTop` only moves in whole ones, which at that speed
  ratchets; the whole pixels go to `scrollTop` and the remainder is carried by
  a transform on the page column, snapped to the **device** pixel grid so the
  type is never left resampled onto a half pixel.
- **The rest of the reading tools from the PDF viewer.** **Shift + Space**
  opens the citation under the pointer, or every citation in the selection, in
  background tabs, as on a PDF; the theme toggle and the Authorities panel are
  the viewer's own. The side panels open from a rail of icons down
  the right edge, as a PDF's page thumbnails, bookmarks and comments do:
  🗂 Documents, 📄 Pages, 🚩 Flagged, ⚠ Leaks and 💬 Comments, each with its
  count. A button opens its panel beside the rail and the lit one (or the
  panel's **×**) closes it. The panel stays closed until it has something to
  show, and remembers whether it was open and which one.
- **The PDF it came from, beside the text or swapped into it.** PDF-Linker
  leaves the PDF in the case folder under its real name and names the export
  for the same stem scrubbed, so the reader finds the pair by running each
  PDF's name forward through the key (a `Combined Text.txt` is matched member
  by member off its banners); where nothing matches — a lone file, a folder
  with no key — **⇄ PDF pages…** offers **Pick PDF…**, and a dropped `.pdf`
  is taken the same way. A pane with nothing to show **says which of the
  three things is missing**, since "no PDF matches" read as a matching
  failure when usually there was nothing to match: no case folder open means
  no PDFs at all (and the pane offers to open one), no key means the names
  cannot be compared — a PDF keeps its real name and the export is named for
  the same stem scrubbed, so only the key can tell that
  `Rasho v Quillmark - MTC.pdf` is `Strangeways v Melbury - MTC.txt` — and
  with PDFs and a key in hand it says the names simply do not meet. The
  suffixes are never the difficulty: `.pdf`, `.txt` and `.txt.LEAK` all come
  off before the comparison, and a combined file's 21 members match their 21
  PDFs by name through the key. The PDF is read only when it is first shown.
  **⇔ Side by side** opens the PDF in a pane beside the text, one PDF page per
  text page, scrolling together — and each text page laid out on **its PDF
  page's own geometry**: the same width and height, label and all, and, where
  the PDF's text layer carries the pleading numbers down its margin, every
  numbered line at its number's own height, the body starting at the PDF's text
  margin, the leading the PDF's pitch, so **line 7 stands beside line 7**.
  The grid used to be a second switch, on the reasoning that a reader opening
  the pane to check one name does not want the document re-set around them. It
  is one control now: a pane whose pages do not line up with the pages beside
  them is half of what the second column is for, and reaching for another
  switch to get the other half was a step between the reader and the thing they
  opened the pane to do. **Closing the pane keeps the look.** A page with a PDF
  matched to it stays laid on that PDF page's geometry, in the PDF's own faces
  and sizes, with the pane shut: Side by side adds the second column and
  nothing else. An export with no PDF matched flows in the reader's own font,
  as it always did. **The right margin is the PDF's**: a line on the grid ends
  where the PDF's type does (the document's furthest-right type, or the page's
  where it prints further, and never a margin wider than the left one), and a
  line that runs longer in the reader's font is squeezed inside it rather than
  out to the paper's edge.
  One thing the grid costs, and it is worth knowing: the **citation underlines
  are off on a document laid on its PDF**, being strips measured off lines the
  grid has moved — now with the pane shut as well as open. The **§ Authorities**
  panel still lists every authority in the document and its links still open,
  and the status bar says so. What follows describes the grid.
  **The sheet is never wider than the page you are set to.** The scale comes
  from the type — the PDF's body drawn at the reading size — and on a filing
  set in large type, or at a large reading size, that asked for a sheet half
  again as wide as the page you chose and a document you had to scroll
  sideways to read. Your width caps it: past that the page is drawn at your
  own width and the scale follows the sheet, so the grid inside it still lands
  on the PDF, and the status bar says so.
  **The top margin is the PDF's, not the export's.** PDF-Linker writes a
  page's top margin as blank lines above its first line, and those used to be
  stacked at the head of the sheet a line's height apiece, pushing line 1 and
  everything under it down the page — a band of white above the text that the
  PDF beside it does not have — while the blank lines under the last line
  grew the sheet past its PDF page. An empty line (no words, no margin number)
  now takes no room on the grid, so the first line stands where the PDF's
  does and the two sheets are the same height. A page with no grid to lay
  its lines on (a scan with no text layer) hides those leading blank lines
  while the pane is open — they are still in the file and still saved — and
  starts its text where the PDF's first printed line is, or an inch down
  where the PDF cannot say.
  **A line too long for the page comes back onto it.** The reader's font is
  not the filing's, and the same characters set in it run a little wider than
  the column the PDF gave them; past the sheet's edge they are gone, and the
  sheet no longer grows past the width you chose. Where the row has blank
  space **in front of** the text — the indent the PDF put it at — the line
  slides back into it, by what it overruns or by what the indent has to give,
  whichever is less. Its top never moves, so it still stands beside its own
  row; the indent is what gives. **Whatever is still past the edge after that
  is narrowed, never cut**: the line is drawn squeezed across by what it
  overruns, in its own type and at its own height, the way pdf.js fits its
  text layer to the page — so pleading paper, whose lines all start at the
  body margin and have no indent to give, ends every line at the sheet's edge
  with its last words still on it.
  **A page wider than its column stays centred.** Zoomed in, or side by side
  on a narrow window, the page is scrolled to sideways — and each column now
  remembers where its middle is and puts it back whenever a width changes
  (zooming, the find bar, the grid landing, the window), where it used to keep
  a pixel position that drifted the page off to one side. A sideways scroll
  you make yourself is what moves that middle.
  **The grid follows the reading.** A page's line grid is read, and its lines
  laid on it, for the page the reading is on and the page either side —
  never the whole PDF at once, which on a long exhibit set or a combined file
  was work and memory the tab could go down under. A page keeps its placement
  once it has had it; one the reading has not reached yet stands at its PDF
  page's own size with its lines flowing, and is laid on its grid as the
  reading comes to it. Every page, laid or not, is its PDF page's height, and
  footer lines under the last numbered line (the page number, the document's
  title) go to the rows the PDF prints them on rather than running the sheet
  past the foot of the paper. **One scale for every page of a filing.** The scale is
  the PDF's body type drawn at the reading size, and the body was read off
  each page on its own — so an exhibit's **title page**, which carries
  "EXHIBIT A" and nothing else, was drawn to put a 36-point heading at fifteen
  pixels: a quarter-size sheet with the PDF beside it shrunk to match, and any
  two pages of one filing at two sizes wherever their type differed. The body
  is read over the **whole PDF** now. A title page is the size of the pages
  around it and shows a large heading on it, the way the PDF does. **And the
  two columns are boxes, not just pages.** A page's height comes from the same
  arithmetic the bitmap is drawn by, so a height rounded one way and a canvas
  rounded the other cannot put a pixel between them — a pixel a page is a
  centimetre by the fortieth, one column sliding under the other with nothing
  visibly wrong on either. Where a line pushed past the PDF's own foot makes
  the text page taller than its PDF page (an export's footer or stamp below
  the last numbered line), **the slot grows with it** rather than the columns
  parting; the bitmap keeps its size and the box is held open under it. The
  page labels are levelled to the taller of the two for the same reason, and
  measured afresh each time: a label that wraps (a REVIEW clause on a narrow
  sheet) used to hold its pair a line out of step every other time the layout
  ran, and for good once the wrap went away. A document the reel has put down
  keeps its pages at their PDF pages' size, beside slots of the same width, so
  the columns stay level past it. **The PDF page is drawn in your screen's own
  pixels**, the fix the PDF viewer had first: on a scaled screen (125%, 150%,
  a browser zoom) its bitmap is shown at exactly its own size, where a rounded
  size had the browser resample some pages and leave others sharp; it is drawn
  again when the window moves to a screen of another scaling or the zoom
  changes, where it used to stay stretched until it happened to be redrawn;
  and a Retina screen zoomed past 150% is no longer held at three times. **A
  text page with no PDF page keeps the pane level with it.** A combined file
  always has two kinds: its own list of the documents in it, at the top, and a
  banner page before each member. Each of those used to stand beside a stub of
  a slot — a 580px contents page against a 16px strip, a 148px banner page
  against 30px — so the two columns were out of step from the first page and
  ran three thousand pixels apart over a case's worth of documents: the PDF
  never sat beside the text being read, whichever side was scrolled. Such a
  slot now takes its text page's own height and its own anchor, nothing to
  show but the same amount of it, and the contents page's slot says what it
  is. The columns sit level to within a pixel at every scroll position, from
  either side. A page with no numbers (an exhibit, a letter, an order) is laid
  out on the PDF's printed **rows** instead: each text line is matched to the
  row carrying its words and takes its top and left, so paragraphs and
  headings sit where the PDF's do. **The size is the zoom, and the PDF's type
  sets the text's.** A page is a page: the type keeps its own spacing at any
  size, the way a PDF does. The reading size is the size of the *body* type —
  the PDF's body drawn at that size fixes the scale, and the sheet, the grid,
  the margins and the PDF page beside it are all drawn at it, so the two are
  one size to the eye at any zoom without a hand adjustment — and where the
  PDF's type varies, each line takes its own row's size: a heading larger, a
  footnote or an exhibit's small print smaller, so a page of tight rows fits
  them. (The leading setting has no say here; the PDF's rows are the leading.)
  Setting the size up **grows both sheets** instead of pushing the lines
  together. A page too wide for its pane runs past the edge with a horizontal
  scroll bar under it, and a line too long for the PDF's own column is never
  wrapped either: the sheets widen by what the longest one needs. Each pane
  scrolls sideways on its own — the text sheet is wider and its margins are
  not the PDF's. **Never on top of itself:** where the PDF's own rows sit
  closer than a line of type is tall (a scan's text layer, a signature under
  its rule) the line is pushed down to clear the one above, a line out of
  register with the PDF and legible — reading the text beats lining it up.
  **On pleading paper the numbers never move:** a numbered line stays at its
  number's height whatever stands between it and the one above, and the
  caption's single-spaced lines between two numbers clear each other by their
  type size, as the PDF sets them. (They used to be given a whole line's box
  apiece, which pushed each one a few points down into the next and the
  numbers with them, until the numbers down the side were out of step with the
  PDF's and two of them stood crowded together where the push ran out.) Lines
  with no room between two numbers share the space evenly. **Only the numbers
  in their order count**: a number the OCR misread out of its order (line 17
  read as 11) used to pin its line at the wrong height and cram every line
  from there to it into the space above, leaving the rest of the page empty;
  a number out of order, or past the last one the PDF's margin carries, is now
  laid out like an unnumbered line, by its words, and the page stands line
  for line beside its PDF.
  **A page with no numbers stands where the PDF prints it, columns and all.**
  An exhibit, a letter, a Westlaw printout is matched to the PDF's printed
  rows, and the export's character grid is read back off the PDF: where each
  line's text begins in characters, against where its row begins on the page,
  gives the grid's left edge and the width of one of its characters there. Every
  line is set on that grid, so an indent, a centred heading, a signature block
  and a two-column page's right-hand column stand where the PDF prints them —
  the right-hand column straight down the page, including the half of a line
  whose left-hand column runs up to it with a single space between. A column
  covers only the lines it runs down: a form's box beside its caption, or the
  party boxes beside a signature, say nothing about the prose above and below
  them, and an indent that several lines share (a form's checkbox items, an
  address block) is not a column at all. A piece of
  a line wider than its place in the reader's font is drawn at its own width
  wherever the blank before the next column has room for it, a space to spare,
  and nothing moves. Only a piece that would run into the next column's text is
  drawn narrower, by just what it would overrun, rather than push its column
  along — and never below three quarters of its width: a real name much longer
  than its fake takes the room it needs and moves the column over, a space
  clear of it, instead of being drawn with its letters on top of each other. A
  name is never cut between columns, even where one of its words happens to
  begin where the page's second column does. A page that gives no grid (no line begins
  anywhere but the margin) keeps each line at its own row's left, its leading
  spaces no longer added on top. The two halves of a two-column page are set to
  their own leading, a few points apart, and are now two rows and two lines that
  stand beside each other rather than one pushed under the other: the page no
  longer runs a third again past its PDF. The
  two panes scroll together, anchored on each page's first printed line. **The
  PDF's text is selectable and copies**, in the pane and on a swapped-in page:
  drag from the margin, from the space before a word, or let go after the
  period — every point snaps to the nearest character on its own row, so the
  clipboard carries the passage under the pointer and never the line numbers
  down the side (they are blanked in the text layer, as the PDF viewer blanks
  them); a double click takes the word, a triple the row. A click or a drag
  begun on the pane's grey, around and between the pages, or on a page's
  label above it, selects nothing (it used to start at some page's first word
  and take everything above the line the drag reached). Display only — the
  layout lifts when the pane closes; remembered. **The members' PDFs open one
  at a time, in the order the file lists them.** A combined export names two
  dozen documents, each with a PDF of its own, and asking for them all as the
  pane is built meant two dozen files read whole, parsed, every page measured
  and its text read for the line grid, all at once and all competing, before a
  single page could be looked at — about a second and a half on a 21-document
  case before anything was drawn, now a quarter of one. They go through a
  queue: one document at a time, the first member's pages ready while the
  twenty-first waits its turn, and whatever the reader has actually scrolled
  to **jumps ahead of the rest** (a page coming into view moves its PDF, and
  the reading of its grid, to the front). A page is worth seeing before it is
  worth aligning, so each PDF's line grid is read after the documents already
  waiting, and the pane re-aligns as it lands. With it off, a page whose text
  is not worth reading (an exhibit the OCR mangled) is **swapped**: the **⇄
  PDF** button on the page's label shows the PDF page in the text's place, the
  rest staying text, and **⇄ PDF pages…** takes a run — `5, 12-18` — of the
  export's own page numbers. The swapped text is hidden, not removed: a save
  still writes it, and ⇄ Text puts it back. Swaps are remembered per document
  by PDF page number. Rendered pages are dropped as they scroll far out of
  view, so a long PDF costs no more than the pages in reach.

- **⊘ Did not OCR strips a page's text for good.** Where ⇄ PDF hides a
  mangled page's text and still saves it, **⊘ Did not OCR** on the page's
  label (beside ⇄ Raw and ⇄ PDF) takes the text out and writes one line in
  its place,
  `[DID NOT OCR]`, so whoever reads the export next is told the page is there
  and its text is not, instead of being handed the noise. The page header
  stays, and so does PDF-Linker's *Authorities cited* list when it is the
  last page that is stripped. A page stripped while it shows its text turns
  to its PDF page (as ⇄ PDF would), since the mark is all its text now says;
  side by side the PDF page is beside it already, and a page shown raw stays
  raw. It is an edit like any other: Ctrl+Z puts the text back, on screen
  again rather than under the PDF page, and 💾 Save writes it.
  **And PDF-Linker is told, so the page stays stripped.** A full PDF-Linker
  run rebuilds every export from its PDF, so on its own the strip lasted until
  the next run, which OCR'd the page again and wrote the noise back. The page
  now also goes on `New Real Values.txt`, as a line `did not ocr: FILE | page
  N` — FILE is the PDF's name where the reader knows it (the side-by-side
  pane's own match) and the export's otherwise, N the PDF page — and 💾 Save
  writes it with the document. PDF-Linker's next run (a click of **Re-run
  PDF-Linker**) marks the page in the PDF itself, never OCRs it again, and exports it as
  `[DID NOT OCR]` under a header saying so; the line is spent from the file
  as the mark lands. The Flagged panel lists the pages waiting to be handed
  over, and a page comes off that list when Ctrl+Z puts its text back or
  when an export PDF-Linker wrote shows it as its own. The list is read off
  the pages, so a reload, an undo or another session's save cannot leave it
  saying something the text does not.
  **…and ↻ OCR This Page undoes it.** On a page that already reads
  `[DID NOT OCR]` the same button reads **↻ OCR This Page**, in red, so a page
  with no text in it stands out down the document. Where the strip
  is the reader's own and its line never reached the case folder, the page's
  text comes straight back (one undo step; Ctrl+Z strips it again), and shown,
  where the strip had turned the page to its PDF page. Otherwise
  PDF-Linker may already have marked the page in its PDF, so the page goes on
  `New Real Values.txt` as `ocr again: FILE | page N`: PDF-Linker takes the
  mark off and its next full run reads the page again and exports its text.
  Until then the page still reads `[DID NOT OCR]`, the button shows the
  request as made (**✓ OCR This Page**), and a second click withdraws it. The
  Flagged panel lists these pages too, and a page comes off that list once an
  export shows it read again.

- **The Pages tab: every page, and ⊘ Did not OCR on several at once.** The
  side panel's **Pages** tab (beside Documents) is the PDF viewer's Pages
  panel for a text export: a **small picture of every page**, two to a row,
  with its label under it, and a tag where it reads **DID NOT OCR**, is asked to be **OCR'd
  again**, or is handed over as **Use my text**. Where the export's PDF is
  matched, the picture is that PDF page, so a scan the OCR made nothing of is
  plain at a glance; where none is, it is the text page drawn small. A click
  on a page goes to it, and the page you are reading is ringed as you scroll.
  A reel or a `Combined Text.txt` lists each document under its own name.
  **Drag over the pages that did not OCR** to tick them: press on one and
  drag onto another, and every page between is ticked; hold the drag past the
  top or foot of the list, or turn the wheel while you hold it, and the list
  scrolls on with the ticks following, so a run longer than the panel is one
  drag. A new drag starts the ticks again; **Ctrl+drag** (⌘ on a Mac) adds a
  run to the ones you have, **Shift+click** ticks a run from the last page,
  and a page's box (or **Ctrl+click**) ticks one. **Clear** unticks them all;
  there is no tick-everything, since a document that did not OCR from end to
  end is one not to run at all. **⊘ Did not OCR** at the head of the list
  strips every ticked page as the label button strips one: `[DID NOT OCR]` in
  its place, each page turned to its PDF page, each put on
  `New Real Values.txt` by 💾 Save. It is one step: Ctrl+Z puts every page
  back, and ↻ OCR This Page on any one of them puts that page's own text back.
  A ticked page that already reads `[DID NOT OCR]` is passed over. The
  pictures are blurred while 📷 Screenshot takes its picture, since its fakes
  cannot reach into them.

- **Margin numbers the OCR missed are put back.** On a scanned pleading the
  OCR loses some of the numbers down the margin: a line comes out with no
  number, an empty numbered line comes out blank or not at all, a 12 comes
  out as `l2`, or as another number out of its order. Where a page carries at
  least half of its numbers (and eight or more), the reader takes the missing
  ones for an OCR defect and puts them back as the file is opened: between
  two numbers it read, one to a line where the lines match the numbers
  missing, as bare numbers where no line stands for them, and `l2`, `I7` or a
  number out of order put right; above the first number and below the last,
  on the lines that stand against them, to the number the document's pages
  run to (28 on California pleading paper). Where it cannot tell which line a
  number belongs to — a caption's single-spaced lines between two numbers —
  it leaves the page as the OCR wrote it, since a number on the wrong line is
  worse than one missing. The numbers put back are in *italics* in the margin
  and a toast says how many; the file has them once you save, and closing
  without saving loses nothing (they are put back again next time). A page you
  hand over with ✎ Use my text is saved with them, so the text PDF-Linker is
  told to use is the text in the file.

- **The margin numbers stay out of a selection.** On pleading paper the line
  numbers are not selectable: drag across several lines and only the text is
  highlighted, and a copy is the passage without a number on a line of its own
  between every two. Press in the margin, on a number or beside it, to start
  the selection at the start of that line's text and drag from there, down the
  margin for whole lines; hold past the top or foot of the window and it
  scrolls. A double click on a number selects that line's text, Shift+click on
  one extends the selection to the start of its line, and in ✎ Edit a click on
  a number puts the caret at the start of the line.

- **✎ Use my text hands PDF-Linker a page you transcribed.** Beside ⊘ Did not
  OCR, for the other answer to a mangled page: the OCR was bad, so you type
  the page's text in by hand until it says what the page says, and the text
  is to replace what the PDF carries. A full PDF-Linker run rebuilds every
  export from its PDF, so on its own the transcription lasted until the next
  run, which read the bad text layer again and wrote it back over your work.
  **✎ Use my text** puts the page on `New Real Values.txt` as `text
  corrected: FILE | page N | sum …`, FILE and N as for a DID NOT OCR line, and
  💾 Save writes it with the document. PDF-Linker's next run (or **Apply
  Fixes**) reads the page out of the export you saved, puts the real names
  back where the export carries their pseudonyms (through the folder's own
  key), and KEEPS that text, in `Edited Pages.json` in the folder's
  do-not-share subfolder. From then on every run writes the page's export
  from your text under a header saying TEXT CORRECTED, faked with that run's
  names, so a name you flag later is faked there too; and no OCR pass reads
  the page again. Where the page is a scan it also writes the text into the
  PDF as the page's text layer, word by word where the old layer put its
  words; a page of printed type, or a PDF open in another program, keeps
  what the PDF has, and your text still stands for the page in the export.
  ↻ OCR This Page or ⊘ Did not OCR on the page drops the kept text, and
  pressing ✎ again after a new edit replaces it. If the PDF is replaced, or
  pages are added or taken out, the kept text is not used on the page that
  now stands there: the run says so, and puts the text in `Edited Pages Not
  Applied.txt` for you to put back. The **sum** is the
  page's text as you last saved it: PDF-Linker applies the line only where
  the export's page still reads that way, so a line that outlived its text
  (the page typed over and not saved, or the export rewritten since) never
  writes the wrong text into the PDF — it stays in the file, and the page is
  saved and marked again. A save moves that sum only where it wrote the page
  over the text the line was made on, or where you pressed ✎ since: after a
  run that could not apply the line rewrote the export from the OCR, saving
  the document (even with nothing typed on that page) no longer hands the
  OCR's reading over as yours — put your text back on the page and press ✎
  again. A line on the page shaped like PDF-Linker's own page heading
  ("====== Page 3 ======", pasted back with a page) stops the hand-over until
  you take it out; a ruled line of your own ("= = = = =") is part of the
  page. Not offered on Combined Text.txt: hand the page over from its own
  export. A transcription a run could not apply is kept in
  `Edited Pages Not Applied.txt` in the case folder before that run rewrites
  its export. The button reads **✓ Use my text** while the request stands, a
  second click withdraws it, ⊘ Did not OCR on the page withdraws it too, and
  it is off on a page that reads `[DID NOT OCR]`. ⊘ Did not OCR stays for the
  page you cannot read, or that is not worth the typing.
  **Beside its PDF, a ✓ Use my text page's file is laid out as the PDF lays
  it out.** The file is what PDF-Linker writes into the PDF, so on those pages
  the reader rewrites it to match: every margin number in its column, each
  line on the number the PDF prints it beside, its indent where the PDF sets
  it, and the gap before a column where the PDF puts it (prose keeps its one
  space). It happens as the page is laid out, under ✎ Edit, as an edit to
  save — ⇄ Raw shows it, and Ctrl+Z puts the page back. **Your own edits
  win:** a line you change after that, on the page or in ⇄ Raw — an indent
  taken out, a line moved — is kept exactly as you typed it, and the layout
  never touches it again. A line already where the PDF has it is left alone,
  so a page that matches its PDF looks the same when you press the button.
  **A page you typed out that is a court form comes out on the form.** Where
  PDF-Linker's library has the form's blank, its next run writes the page on
  that blank, with its boxes and lines, filled from your text; anything you
  typed that has no place on the form is listed under it. Your text is kept
  as you typed it. **↺ Show my text**, in the page's label, has the next run
  write your text instead, and **↺ Show the UD-100 form** goes back. A second
  click before the run withdraws it.
  Only the start of a line (its indent) and a column the PDF sets well apart
  are moved; the spaces between words are left as you have them.
  **⊞ Column box** (in the tools rail) keeps two columns apart on a ✓ Use my
  text page — a cover page's parties beside its causes of action. Select the
  lines, starting where the divider is to go, and press it: the lines become a
  box drawn in rules, each keeping its number. Type in either column and the
  other never moves: words that outgrow a column wrap onto its next row (the
  box grows at its foot), Enter starts a new row in that column alone, and
  Backspace at the start of a cell joins it to the cell above. **Drag the
  divider, or the box's right edge, to size the columns** (the pointer turns
  to ⟷ over a rule): the text that no longer fits wraps down its column. ⇄ Raw
  shows the box as PDF-Linker writes a form's, and Ctrl+Z takes it off.
  **The same keys work in any table on any page**, a table ruled only between
  its columns included: Enter and Backspace move only the text of the column
  the caret is in, and the column lines never break.
  **☐ Checkbox** appears in the toolbar while the caret is on a ✓ Use my
  text page. Press it and a checkbox is written where the caret is, as
  PDF-Linker writes a form's (`[   ]`); with ✎ Edit off it is drawn as a box.
  With the caret on a box already, the same button ticks it (`[ X ]`) or
  clears a ticked one, and nothing on the line moves. Ctrl+Z takes each back.
  **│ Line and ─ Line draw a column or a row's rule** on a ✓ Use my text
  page; both appear in the toolbar beside ☐ Checkbox. Press one (it stays lit
  until you press it again or Esc) and drag on the page: │ Line down where a
  column is to divide, ─ Line across between two lines. A vertical line drawn
  through a box or table adds a column there, top to foot, the box no wider:
  a word the line would cut goes into the right-hand column, and the text the
  narrower column no longer holds wraps down it. Drawn on lines of text it
  draws **only the line**: a │ down those lines at that column, no rule
  across and no sides, and the two sides of it are columns all the same, as
  ⊞ Column box's are (two lines or more: typing wraps within its column,
  Enter and Backspace keep to it, and the line drags to size them). The last
  column is open at the right, so text there runs on rather than wrapping. A
  ─ line you drew just over or under the lines makes it the full box instead,
  that line its top or foot, so draw lines one after another to build a table
  of as many columns as you need. A horizontal line
  between two rows of a box rules it across there; each row of the table then
  keeps to itself, Enter and wrapping moving a column's text down only as far
  as the next rule. The lines are written into the file in rules, as
  PDF-Linker writes a form's (⇄ Raw shows them), so each new column takes
  typing, Enter, Backspace and a drag of its rule as any box's does. A column
  is never drawn narrower than six characters. Ctrl+Z takes each line back.
  **Drag a drawn line's end to make it longer or shorter.** With │ Line
  off, point at the bottom of the line on its last row (the cursor turns to
  an up-down arrow) and drag down: every line it reaches is divided at the
  line's column. Drag it back up and the rows let go are plain lines again.
  The top end drags the same way. A line is never left on fewer than two
  rows, and it stops at a rule or a box. **Drag it onto another drawn line,
  or up against one, and the two become one line**, the other's rows moved
  to the column of the one you dragged.
  **A column's line stays whole.** A row whose │ was pushed out of line by
  typing is still a row of its box: Enter and wrapping move a column's text
  down one row at a time, over no row, and the next edit in the box sets
  such a row back on the line where its text fits. A **|** typed from the
  keyboard on a row of a box, or on the line just over or under one, becomes
  the line's │ and is set at its column.
  **▦ Table puts in a table as a word processor does**, for a page whose OCR
  is past mending and easier to type out again; it sits beside the line
  buttons on a ✓ Use my text page. Put the caret where the table goes, press
  ▦ Table and pick its rows and columns off the grid. The table is drawn
  across the page's text with equal columns, a rule between every two rows;
  on a blank numbered line its rows take that line and the blank ones under
  it, each keeping its number. **Tab goes to the next cell** (on along the
  row, then the next row), **Shift+Tab back**, and **Tab in the last cell adds
  a row**. Text typed in a cell wraps within it, the row growing to hold it;
  Enter starts a new line in that cell; drag a rule to size a column, and │
  Line or ─ Line to split one. Ctrl+Z takes the table off.
  **Backspace at the start of an indented line takes the indent off first,
  one space a press,** and leaves the line on its number until the indent is
  gone; the Backspace after that moves it up to the half line above, as
  before. (Shift+Tab takes the indent back to the stop before it, four spaces
  at a time.) An indent beside the PDF that comes from the PDF rather than
  from spaces in the file comes off in one press. Ctrl+Z steps back through
  each.
  **While a page reads ✓ Use my text, your spacing stands.** Pressing the
  button changes nothing on screen. From then on, a line you edit on that
  page is placed only by its own spaces: the reader stops moving its columns
  to suit the font, and beside the PDF it stops setting the line's pieces
  where the PDF prints them, so a line you line up or indent with spaces stays
  where you put it. Its size, its place down the page, and every line you have
  not touched look as they did. The page remembers which lines are yours when
  the document is opened again; withdraw the request and they are laid out as
  any line is.
  Clicking ✎ Use my text also turns ✎ Edit on, so you can type straight
  away; withdrawing the request leaves ✎ Edit as it is.
  **Half lines between margin numbers.** On a numbered page every number has
  a half line under it. Enter on line 1 moves the text after the cursor to
  1.5 (between 1 and 2), and a second Enter to line 2; Backspace at the start
  of line 2 moves it back to 1.5, and a second Backspace joins it to line 1.
  An empty half line is not in the file and takes no room.
  Beside the PDF, each line starts where the PDF starts the text at its own
  slot: line 5 where the PDF's line 5 does, a half line where the PDF's row
  between 5 and 6 does. That is display only; the file keeps its line numbers
  and spacing. **A half line the PDF crams in smaller type is set in the
  page's size** (or as near it as its gap holds), and type the PDF sets small
  down the page, a footnote, is set in one size, the PDF's, its numbered
  lines and the lines between them alike. Nothing is drawn smaller than the
  PDF prints it — except that **no line is ever drawn on top of another**:
  where the lines the export puts between two numbers cannot all stand there
  at their size (a caption's party block a line deeper than the PDF prints
  it), those lines are set smaller, alike, until they fit. Lines side by side
  (the party block and the causes of action beside it) do not count against
  each other. A line beside the clerk's stamp takes the size of its own text,
  not the stamp's, and a line is bold or italic only where the PDF sets
  nearly all of it so: the firm's name in bold leaves the stamp beside it
  plain. A picture's words,
  which the export has and the PDF's text does not, are fitted into the
  picture's room, so they move no other line and the page stays the size of
  its PDF page; where even very small type will not fit them, the lines
  around them give way rather than have them drawn through each other.
  **A scanned page is set in one size.** Where the PDF's text is an OCR
  layer over a scan (or the page header's REVIEW note says the run corrected
  the page's OCR layer), the OCR's line-by-line sizes and positions are not
  trusted: every line is set in one size, the size the page's lines fit
  across the PDF's text in, and the lines are spaced evenly down the page,
  held where the PDF prints them only at the lines whose match agrees with
  the rest. A scanned court form PDF-Linker has the blank of is still drawn
  in the blank's type.
  **# Number lines** puts pleading paper's margin numbers (1–28) on a page
  whose export has none (a scan whose OCR missed the margin). With the PDF
  open beside it, each line goes on the number the PDF prints it at, and a
  line between two numbers becomes a half line — on a scan whose PDF prints
  no numbers as text, on pleading paper's own lines (line 1 about an inch
  down, 24 points a line, line 28 at least half an inch above the foot)
  fitted to where the scan prints its text, so the text stays where it is;
  otherwise the lines are numbered in order. Either way the numbers run 1 to
  28. Numbering a page turns **✓ Use my text** on for it, so PDF-Linker's next
  run keeps the numbers rather than rebuilding the page from the PDF.
  **✕ Remove numbers** on such a page takes them out again. Ctrl+Z takes
  either back (undoing the numbering turns ✓ Use my text off with it); Save
  writes them.
  **Tab indents.** On an editable page (and in ⇄ Raw), Tab puts in spaces to
  the next stop of four and Shift+Tab takes them back; with several lines
  selected, each is indented or outdented by one stop. Ctrl+Z takes it back.
  **To find them:** the Flagged panel lists every page on ✓ Use my text in
  the case; click one to go to it (its document is opened first where it is
  not the one on screen). In the Pages tab, such a page is tagged *Use my
  text*.
  **A page you type over is handed over by itself.** Where you have typed over
  two words or more on a page (corrected, put in or taken out, counted against
  the page as it read before your first keystroke on it), 💾 Save puts it on
  the list as the button would, and the save's message names the page. One
  word is not enough: a single correction is what a flag or a `*` fix is for.
  ⊘ Did not OCR is never swept in: a page that reads `[DID NOT OCR]`, a page
  on the Did not OCR or OCR This Page list, and a page you strip, put back or
  take a strip back on (Ctrl+Z) are never handed over on that account, and
  typing done before the strip does not count. Click **✓ Use my text** on a
  page to take it back off the list; for the rest of the session the save
  will not hand that page over again by itself (the button still does).

- **Comment on the text as you would on the PDF.** Select a passage and press
  **💬 Comment** (in the box beside the selection, in the Tools panel, or
  **C**), type the comment, and **Save comment** (Ctrl+Enter). The passage is
  shaded yellow, the page's label counts its comments (**💬 1**), and the
  **Comments** tab lists every comment in the document; click a shaded
  passage, the count or a row of the list to read the comment, **Edit** it or
  **Delete** it. Comments need no ✎ Edit: they are not the document's text.
  **💾 Save** writes them into the export, after its last page, under
  `====== Comments (not part of the document) ======`, one line a comment:
  `[c1] Page 3, on "the passage": what it says [id rdc-…]` (the same shape
  the My-Macros Markdown export gives a Word document's comments), so a model
  reading the export sees each comment beside the passage it is about. **A
  real name in a comment is written as its pseudonym**, as one typed on the
  page is, and shown as the real name here; a name the key binds that cannot
  be written as one stops the save the same way.
  **Your name goes on your comments.** A new comment's box has a **Your
  name** field; what you type there is the PDF viewer's **Your name on
  comments** (Document properties) too, one setting for both, and stays
  filled for the next comment. The comment's line ends `[by Your Name]`
  before its id, the box and the Comments tab show it, and PDF-Linker puts it
  on the PDF as the comment's author. It is written as you typed it, never
  as a pseudonym, even where a party shares a word of it. For PDF-Linker to
  keep it in the export, and to write your name on the comments you make in
  the PDF viewer, set the same name as `comment_author` in
  `pdf_linker.config`; a comment by anyone else is exported without its
  author.
  **A comment outlives the next run.** A full PDF-Linker run rebuilds every
  export from its PDF, so the comment is kept where the run reads: in the
  PDF. Its next run (or the text-only pass) puts each new comment on the PDF
  as a comment on that passage, a highlight carrying the comment's text with
  the real names in it (the PDF is never pseudonymized), or a note at the top
  of the page where the passage cannot be matched on the PDF page; a comment
  you changed is changed there, and one you deleted is taken off. Every run
  after writes the PDF's comments back into the export, so the comment stays
  in the text file run after run. Comments made on the PDF in the PDF viewer
  come into the export the same way, and a comment made here can be read,
  changed or deleted in the PDF viewer. Not on `Combined Text.txt`, which
  PDF-Linker writes again from the exports: there its documents' comments
  are shown, and made on each document's own export.

- **Mark words the PDF strikes through.** A strike drawn through printed
  words is lost when a page is read as text, an OCR's reading above all, and
  the words then read as if they still counted. Select the struck words and
  press **S̶ Strike** (in the Tools panel or the box beside the selection),
  **Ctrl+Shift+X**, or **K** while the document is protected. The words show
  struck through here, and **💾 Save** writes them into the text file as
  `~~like this~~`, Markdown's strikethrough, which any reader of the file,
  Claude included, takes as struck. Press it again on struck words to take
  the strike off; Ctrl+Z takes back either. A selection over two lines strikes
  each line's words, and one across a caption's two columns strikes each
  column's. A selection that reaches into a name takes the whole name.
  **A strike outlives the next run.** PDF-Linker's next run puts a strikeout
  on those words in the PDF (as it keeps your comments there), and every run
  after writes them back as struck. It does the same, on its own, for words
  the PDF already strikes through: a strikeout made in the PDF viewer (K), or
  a line drawn through printed type in a PDF made from Word or a web page. It
  marks a drawn line only when it is sure: never on a scanned page (strike
  those here), and never an underline, a table's border or a rule that runs
  past the words. A strike you take off here comes off the PDF, and one the
  PDF draws is no longer written struck. Not on `Combined Text.txt`, which
  PDF-Linker writes again from the exports.

- **Open the PDF in a tab of its own.** **↗ Open PDF in new tab** (the PDF
  group of the Tools panel) opens the PDF of the page you are reading in the
  PDF viewer, alone, without its text export, at that page: the filing
  itself, to read, comment on, mark up or save as the viewer does. It saves to
  the case folder's own PDF (and warns first if PDF-Linker has replaced the
  file since it was opened). In the app the PDF opens as a tab beside the
  reader's; in Chrome, as a browser tab of its own. The button is lit once a
  PDF is matched to the export: the case folder's own, or one picked under
  ⇄ PDF pages…. On a page with no PDF (a cover, a document of a reel with
  none), it opens the first PDF the export has, at its first page.

- **PDF mode: the case folder's PDFs with every PDF tool.** **📑 PDF mode**
  in the top bar puts the PDF viewer in the text's place, in the same tab, on
  the PDF of the page you are reading and at that page — comments and markup,
  Fill & Sign, edit text, organize pages, redact, OCR, Save, every tool the
  viewer has. Press it again (it reads **📝 Text mode** while PDF mode is on),
  or **Ctrl+Shift+M**, and the text comes back at the page the PDF was on,
  opening that PDF's export if it is another document.
  - **A finished case opens in PDF mode.** A case folder whose last
    PDF-Linker run finished more than an hour ago, with no LEAKS.xlsx in it
    and no export held as `.LEAK`, opens straight into PDF mode — from Home
    (Open case folder, or a row of the Case folders list) or from the
    reader's own Open case folder. The toast says so; **📝 Text mode** goes to
    the text. A folder still within the hour, with leaks to answer, or with a
    run going opens on the text as before — and so does one whose run
    finished overnight (9:00 PM to before 8:00 AM), so its text gets one final
    review. **A new draft comes first:** where a Markdown draft (`.md`) in the
    folder was written or edited since that run, and you have not read it in
    the reader since, the folder opens on the draft instead, in text mode with
    side by side off (for that opening only: your side-by-side setting is kept
    for the exports). Once you have read it, or saved it from the reader, the
    folder goes back to opening in PDF mode, until My-Macros writes the draft
    again.

  While it is on:
  - **Switch PDFs** with **‹ ›** or the list in the top bar (**Alt+PageUp** /
    **Alt+PageDown**). Each PDF opened stays open, at its page and zoom and
    with any unsaved changes, until the case folder changes; Save writes the
    folder's own file in place.
  - **Continuous scroll.** Keep scrolling past the last page and the next PDF
    comes up at its first page; scroll back up past the first page and the one
    before comes up at its last. Auto-scroll that reaches the end of one PDF
    carries on at the top of the next.
  - **Search the folder.** The viewer's Find (**Ctrl+F**) reads every PDF of
    the folder: past the last match in this PDF, **›** (or Enter) opens the
    next PDF that has one and stands on it, and **‹** goes back the same way.
    The top bar counts the matches through the folder ("“lien”: 14 in 5 PDFs
    of 12"). A scanned page is searched by the words the viewer recognized
    the last time it was opened. A search open in the reader's own Find is
    carried in.
  - **Two side by side.** The viewer's **Side by side** button (the two
    columns beside Find) puts a second PDF to the right: the same PDF again,
    to read two parts of it at once, another of the folder's PDFs, picked from the card, or any file. It stays while ‹ ›
    change the PDF on the left and while the text is back, until it is
    closed (× on the bar between them, or the button again); Scroll together
    on that bar moves both. See *Two PDFs side by side* under Viewer
    features. The PDF beside is not part of the folder's reading: scrolling
    past its end, its auto-scroll and its Find stay in it.
  - **Both follow ↕ Read folder on** (the PDF group of the Tools panel).
    Turned off, each PDF ends where it ends: scrolling and auto-scroll stop at
    its last page, and Find searches this PDF only, going round it rather
    than on. The reader's own Find does the same with it off: this document
    only.

- **Redact the PDF from beside the export.** With the pane open, **▬ Redact
  PDF** (the PDF group of the Tools panel) marks the case folder's own PDF and
  saves a flattened copy with what has to go blacked out. It is the same
  redaction the PDF viewer does, in the place the folder is actually worked:
  the export and the PDF are the same filing seen twice, and the reader
  already has the folder open, the key loaded and the PDF matched to the
  export, so nothing has to be opened in another tab and handed the key a
  second time. Opening the tool with a key loaded **sweeps at once**: every
  real value the key binds is proposed wherever it stands in the PDF — over
  **every page of it**, including the pages the export has no text for and the
  pages nobody will scroll to, because a copy is the whole document. It is the
  PDF's own text that is read, never the export's: the export was scrubbed and
  the PDF is the file that was not. And it is the reader's reading of the key
  — a value you have **kept** is one the review has already said is not this
  matter's to hide, so a sweep does not propose it. Anything the key cannot
  reach you mark by hand on the pages in the pane: **the text** a drag covers,
  or **an area** for a signature, a photograph, an exhibit stamp. Every box is
  a proposal — translucent, the words legible under it, dashed where the key
  proposed it and solid where you drew it, and a click takes one back off.
  **Save redacted copy** writes a new file and never the PDF in the folder;
  what it writes is not the document with rectangles on it but page images
  with the boxes painted into the pixels, carrying no text layer, no
  annotations and no metadata — the rule and the reasons are under
  [Redaction](Redaction.md) above, unchanged. A `Combined Text.txt` shows a
  document per member, each with a PDF of its own, so the boxes are filed per
  PDF and the save writes **one copy per PDF that carries any**, each named
  through the key. Boxes outlast the document on screen — hopping between a
  folder's exports is how a folder is read — and are dropped when the case
  folder changes or you press Clear.

- **A long export opens in one go.** A `Combined Text.txt` carrying a whole
  case — a thousand pages, every citation in them underlined and every name
  from the key put back — is laid out, linked and highlighted in one pass,
  without Chrome offering to stop the page. Three things had made the open
  cost the square of the document's length rather than its length: the
  citation detector looked for a `", et al."` before each `v.` by scanning
  everything before it, and found the start of each line by scanning back
  over the line breaks it had already joined; the reader measured every page
  again for each citation on it, and drew each underline between two
  measurements, so the browser laid the whole document out again for every
  page; and a page's own `querySelector` walked that page's whole subtree,
  once per page, to find a button on it. Each is now done once, a window or a
  carried position rather than a scan, and every measurement is taken before
  the first underline is drawn. A thousand-page export that took half a
  minute opens in about four seconds, with byte-identical underlines, links,
  Table of Authorities, pseudonyms and counts. `node test-long-export-scan.mjs`
  holds the detector's cost to the document's length.

The decisions live in `viewer/textdoc.js` (the page model, the DOM-to-disk
walk, the values file), `viewer/pseudo-key.js` (the key, a port of the
Claude extension's `src/pseudo.js`) and `viewer/pdfsync.js` (which PDF an
export came from, page ranges, where "the same place" is in two scroll
boxes), with `viewer/xlsx-read.js` reading the workbook;
`viewer/leaks.js` (the LEAKS worksheet: rows by header, what a Fix? cell
means, where a row points) and `viewer/xlsx-write.js` (the Fix? cells
written back into the same workbook, every other part copied through);
`node test-textdoc.mjs`, `node test-pseudo-key.mjs`, `node test-pdfsync.mjs`,
`node test-xlsx-read.mjs`, `node test-xlsx-write.mjs`, `node test-rules.mjs`
and `node test-leaks.mjs` cover them, and `node test-long-export-scan.mjs`
covers what a long export costs to scan. `test-rules.html`, opened over http,
reads the drawn boxes' geometry back out of a page, and `test-columns.html`
where a two-column line's pieces stand side by side.

## The Tools menu, and a tool's own window

The case tools below (Fact table, Objections, Judicial notice, Attorney fees, Cited pages, Duplicate exhibits, Notes) and **📷 Screenshot** are under **🧰 Tools** in the top bar. The menu lists a tool only where the case folder has something for it, and the Tools button carries a dot while Cited pages or Duplicate exhibits has something to look at.

Each tool opens in a window of its own, which you can put beside the text or on the other screen. The window remembers its size and place. The text stays in reach behind it: a click on an objection's number or a fact's cite still goes there in the reader. Close the window, press **Esc** in it, or press the tool's Close to close the tool; choosing the tool again in the menu brings its window forward. Closing the reader's tab closes its tools' windows.

To have the tools open over the page as they used to, untick **Open tools in their own window** at the foot of the Tools menu.

## Fact table

Where a document on screen is a separate statement, **▦ Fact table** lays its facts out as a table: the fact, its evidence, the response's status, the response and the reply, each in a column of its own. **Disputed** shows only the facts the response disputes, outright or in part; the search box shows the rows holding every word typed, in any column; a click on a heading sorts by it, a second click reverses it and a third puts the statement's own order back. A fact's number goes to that fact in the text. A cite PDF-Linker placed in a PDF is a link that opens that PDF at the cited page; one it could not place is underlined in dots, and is matched under 🔖 Cited pages. The status is read from the response's opening words only ("Undisputed", "Disputed", "Objection"); a response that opens with none of them reads Unclear. A copy out of the table is written in the pseudonyms. The table needs the statement's grid to be ruled in the PDF (read either as rows of cells or as box lines), or each part of a fact to stand behind a label of its own ("Undisputed Material Fact No. 1", "Supporting Evidence", "Response").

With the case folder open, the table has a **Briefs** column: for each fact, the pages of the folder's briefs that cite it by number ("UMF 12", "UMF Nos. 3-5", "SSUF ¶ 12", "AMF 2"), a brief a line. A page opens that brief's PDF there in a new tab. A disputed fact no brief cites reads **No brief cites it**, and **Not in a brief** shows only the facts no brief cites; pressed together with **Disputed**, it shows the disputed facts nobody discusses. The Briefs heading sorts by how many pages cite a fact, the uncited first. Nothing reads the argument itself: a brief that discusses a fact without citing its number is not listed. The separate statements, declarations, exhibits, objections and orders are not read as briefs, and a brief is read as its file was last saved.

## Duplicate exhibits

Where the same document is attached to a case folder's papers more than once, **⧉ Duplicate exhibits** appears in the Tools menu with how many repeat. It lists each one with the copy to read first and the exhibits that are the same as it, and, separately, an exhibit that is part of a longer one (an excerpt). Each row says how much of the text is the same. Click an exhibit to go to its first page; **↗ PDF** opens its PDF there; **Copy list** copies the list in the pseudonyms.

It compares the words of the text files, by rule. An exhibit with no text (a photograph, a page not read) cannot be compared, and two papers filled in on one printed form can read as mostly the same.

## Cited pages

PDF-Linker bookmarks each PDF at the pages the folder's separate statements and briefs cite: a **Cited** branch in the PDF's bookmarks, one entry per citing document, and under it one per cited page ("p. 45 (UMF 4, 7)"). A cite it cannot place is never guessed. With the case folder open, **🔖 Cited pages** lists the sources it could not place, each with the cites as written. Pick the PDF a source is, the PDF pages it runs from and to, and how its pages are numbered, then **Match**: the bookmarks are written into that PDF at once, and the match is kept for every later run. **Remove** takes a match back.

**Cites to what is not there.** The same button checks every cite against what its source holds, and its **⚠** counts the ones that fail: a cite to an exhibit with no cover sheet in the declaration or in any other PDF of the folder ("Marsh Decl., Ex. C"; "Ex. 7"), to a paragraph past the declaration's last numbered one ("¶ 12" where it ends at ¶ 6), or to a page the source does not print or is too short to hold (page 90 of a deposition excerpt that prints 1 and 44 to 46). Each line says what the source does have and who cites it; the citing document's name opens it at the cite. A cite whose source has not been found is not judged, only listed to match. Where PDF-Linker read no exhibit cover at all, or not every page's number, the finding sits apart under **Not found, and may only be unread**. Matching an exhibit to its PDF takes its finding away. In the **▦ Fact table** a flagged cite is underlined in a red wave and says why on hover. The paragraph check needs a folder PDF-Linker has run in full since this was added; nothing is read by a model.

## Record cites as links

In PDF mode, the record cites in a party's brief or separate statement ("Marsh Decl., ¶ 5", "Ex. 3, p. 12", "Okafor Depo. 45:3-10") are links. Click one and the cited page opens **side by side**; Ctrl+click opens it in a **new window**. Right-click a link to pick either, or to change what a plain click does.

- A **solid** underline goes to the cited page. A **dashed** one goes to the right PDF, but the cited page was not found in it. A **dotted** one has no PDF yet: click it, choose the PDF, and every cite to that source is linked, now and later.
- "Decl. Marsh¶ 5", "Marsh Decl. ¶ 5" and "Marsh Decl. 5" are the same cite, even mixed in one brief. "Marsh Decl. at 5" is page 5.
- "Opp." in parentheses ("(Opp. at 5.)") is the folder's Opposition. With more than one opposition in the folder, click the link once to choose.
- In "(Decl. Marsh, Exh. G.)" the declaration and the exhibit are separate links. A declaration attached behind the brief is found there.
- An exhibit with no cover sheet PDF+ can read is found by its bookmark, if the PDF has one ("Exhibit A", "Ex. 3 - Lease").
- To correct one link, right-click it, choose **Choose another PDF for this cite…**, and turn to the right page in that PDF: its number is filled in for you, or type one. **Only Marsh Decl., ¶ 3** changes that cite alone; **Every cite to Marsh Decl.** changes the whole source, and asks for all of its pages.
- For a cite PDF+ does not recognize ("Pltf. Compendium at 45"), select it, right-click and choose **Link this record cite to a PDF…**.
- Only PDFs named as a motion, opposition, reply, separate statement or the like are linked, and never the declarations and exhibits attached behind them. **🔗 Record cites** in the top bar turns the links on or off for the PDF shown.
- The folder needs a full PDF-Linker run first, since that is what reads each PDF's pages, paragraphs and exhibits. A PDF you rename or add after that run can still be chosen; PDF+ reads it itself. Renaming a PDF keeps its links.
- A brief's cites can go to any PDF in the folder, declarations and exhibits included. Those PDFs just get no links of their own.

## Page notes

With the case folder open, **📌 Notes** pins a note to the page you are reading, in the text or in PDF mode (the button stays on the bar there). Type the note and press **Save** (or Ctrl+Enter); closing the list keeps what you typed. Each page label in the text has its own 📌, which reads **📌 Note** where the page carries one and opens that page's note.

Under the box is every note of the case, by document and page. Click one to go to its page and open its note; **Page in view** moves the box to the page you have since scrolled to. **Copy list** puts the notes on the clipboard under `PAGE NOTES`, a line each ("p. 4: the note").

The notes are kept in `Page Notes.json` in the case folder, so they stay with the folder when it is moved. They are filed under the document and the PDF's page number, so the text and PDF mode show the same note. The list shows the names you typed; the file and Copy list hold the pseudonyms. Home lists a hearing's page notes under the hearing's own note.
## Attorney fees

With the case folder open, **🧾 Attorney fees** reads the folder's documents for a fee motion's billing entries and for the objections to them, and matches the two. The panel lists each document that holds either, with a tick for **Billing records** and one for **Objections**; it starts with the bill ticked once (a second copy of the same bill is left unticked, so no hour is counted twice) and the opposition's papers ticked. The line at the top gives the entries, hours and fees as filed, and how many objections were matched. Nothing is drafted or ruled for you: the entries and objections are found by their shape in the text.

Each entry is a row: its date, timekeeper, hours, rate, description, and the objections matched to it. An objection is put beside an entry only where what it says picks out that one entry: the bill's entry number, or a date together with the timekeeper, the hours or the words of the description. Hover an objection to see what it was matched by. The objections that pick out no one entry (a general request for a percentage cut, a date with no entry, two entries that fit equally) are listed under **To match by hand**, each with the reason. An entry's or objection's number shows it in its document.

**Save Excel sheet** writes `Attorney Fees Review.xlsx` into the case folder:

- **Entries**: a row for each entry with its objections, their grounds and the reduction asked, then a **Ruling** cell (pick Allow, Reduce or Strike; left empty, the entry is allowed as billed) and **Hours left if reduced**. The hours allowed, rate allowed, fees claimed and fees allowed are formulas, so they follow your rulings.
- **Objections to match**: the unmatched objections. Type an entry's number in the last column and the objection shows on that entry's row.
- **Timekeepers**: each timekeeper's rate claimed, a cell for the rate allowed (empty means as claimed), and hours and fees claimed and allowed.
- **Summary**: hours and the lodestar as filed and as allowed, a cell for an across-the-board reduction and one for a multiplier.

The shaded cells are the ones to fill in. The sheet is written in the pseudonyms, as every file the reader writes is, and a sheet already in the folder is never written over: a second save is named `Attorney Fees Review 2.xlsx`. Check the panel's hours and fees against the bill's own total before relying on the sheet; a bill laid out in a way the reader does not know can lose entries.

## Objections

With the case folder open, **⚖ Objections** lists a document's numbered evidentiary objections in a grid: the number, the evidence each addresses, the material objected to, the grounds asserted, and a box each for **Sustained**, **Overruled** and **In part**. The document named for objections is shown first; choose any other export at the top. Nothing is drafted for you: the objections are found by their shape, a table drawn with ruled columns or the form "Objection Number 1 / Material Objected to: / Grounds for Objection:", and a table with no drawn rules is not read.

Tick a box to rule. On a sustained row the grounds the party stated appear as buttons; tick the one the ruling rests on (a single stated ground is ticked for you), or add one with **+ ground**. The line under them shows what will print, and words typed there print instead: a ground not on the list, or one sentence of explanation. The box at the head of the row is the evidence as the list will name it ("Vega Decl., ¶ 6"); it is read off the objection and can be typed over or cleared. On a row the keys **S**, **O** and **P** rule, **X** clears, **1**-**9** tick a ground, the arrows move, and **Enter** (or the number) shows the objection in its document.

**Copy rulings** puts the section on the clipboard in the ruling's list form, the objections not ruled on skipped:

```
EVIDENTIARY OBJECTIONS

Objection 1 (Vega Decl., ¶ 4). Overruled.
Objection 4 (Vega Decl., ¶ 6). Sustained. Lacks foundation. (Evid. Code, § 403.)
```

Where the party cited an Evidence Code section with a ground, that section prints; otherwise the list's own does, and a ground with no one section (speculation, argumentative) prints none. Two options: one line for a run of objections ruled alike ("Objections 5 through 9. Overruled."), and, on summary judgment, one sentence that the objections left unruled need no ruling. Where more than one document carries rulings, each set is headed by its title, which the box at the top right changes. **Overrule the rest** overrules every row not yet ruled on, with an Undo.

The rulings are kept in `Objection Rulings.json` in the case folder as you make them. The grid shows real names as the pages do; the file and the copy carry the pseudonyms, as every copy from the reader does.

## Judicial notice

With the case folder open, **🏛 Judicial notice** lists what a request for judicial notice asks the Court to notice, a row an item: the party's own number, exhibit or letter, what the item is, the basis the request states for it, and a box each for **Granted**, **Denied** and **In part**. The document named for judicial notice (or "RJN") is shown first; choose any other export at the top. Nothing is drafted for you: the items are found by their shape, a list that follows the words "judicial notice" by number ("1. …"), by exhibit ("Exhibit A: …") or by letter. A request that lists nothing is one row. A request drawn as a table is not read.

Tick a box to rule. On a granted row the Evidence Code provisions the request cites appear as buttons (section 452's subdivisions, section 453, section 451's); tick the one the grant rests on (a single cited provision is ticked for you), or add one with **+ basis**. On a denied row the buttons are two reasons, neither with a cite. The line under them shows what will print, and words typed there print instead. The box at the head of the row is what the item is called in the list ("Ex. B, Grant Deed"); it is read off the request and can be typed over or cleared. On a row the keys **G**, **D** and **P** rule, **X** clears, **1**-**9** tick a button, the arrows move, and **Enter** (or the number) shows the item in its document.

**Copy rulings** puts the section on the clipboard in list form, the items not ruled on skipped:

```
REQUEST FOR JUDICIAL NOTICE

Request 1 (Ex. A, Complaint). Granted. (Evid. Code, § 452, subd. (d).)
Request 3. Denied. Not relevant to the disposition of the motion.
```

A request keyed by exhibit prints "Exhibit A (Grant Deed). Granted. …". Two options: one line for a run of items ruled alike ("Requests 1 through 4. Granted. (Evid. Code, § 452, subd. (d).)"), and a closing sentence that notice reaches the documents' existence and legal effect, not the truth of what they recite. Where more than one request carries rulings, each set is headed by its title, which the box at the top right changes. **Grant the rest** grants every row not yet ruled on, with an Undo.

The rulings are kept in `Judicial Notice Rulings.json` in the case folder as you make them. The grid shows real names as the pages do; the file and the copy carry the pseudonyms, as every copy from the reader does.
