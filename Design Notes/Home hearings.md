# Home's Hearings list (`pwa/app-web.js`, `viewer/hearing-sheet.js`)

The owner (2026-11-18): "I want to change the pdf+ homepage into a central
hub ... integrate my excel sheet where I list the upcoming hearings under
these columns Date, Motion Type, Case Name, Date Submitted. I mark them green
when done and red if they are taken off calendar, or I otherwise don't have to
work on them ... it should attempt to match cases by the case number with
their row in Excel, and should indicate the download status ... It should also
add the corresponding dates from the excel sheet. That way I can tell at a
glance what I have downloaded and what I still need." And: "The cases are all
hyperlinked in the excel sheet, linking to E-court."

## The sheet

Linked once, as Downloads is (**Link hearings sheet…**, `showOpenFilePicker`,
the handle in the `pdfviewer-folders` database, `places` → `"hearings"`).
Read leave only: nothing writes to it. Each look (the case folders' own,
`CASE_RECHECK_MS`, and on focus) reads the File and parses it again only where
its size or time moved (`sheetSeen`), so a save in Excel shows on the next
look. A read that fails keeps the last one and says so (`state: "error"`). An
`.xls` is refused at the pick with a word to save it as `.xlsx`.

`readHearings` (`hearing-sheet.js`) reads the parts `xlsx-read.js` skips: that
reader is a port kept in step with another extension's and reads values only,
so this module uses its zip and shared-string pieces and parses the rest
itself.

- **Which sheets.** Every visible sheet whose first 20 rows hold a header row
  with a **Date** and a **Case Name** column (`headerColumns`: "Date" alone is
  the hearing date; any "submitted" heading is Date Submitted; "motion" the
  Motion Type). Each row under it with a case name is a hearing. A row with
  no date takes the one above it, as a list kept under a date written once
  does; a row with a date and no case name is such a heading.
- **Dates.** A number in a date column is an Excel serial (1900 or 1904
  system, `workbookPr date1904`); text is read as `11/20/2026`, `11/20`,
  `2026-11-20` or `Nov 20, 2026` (`textToDate`), else kept as text and listed
  last.
- **Marks.** The fill of the row's Case Name, Date or Motion Type cell, else
  the row's own style (`<row s= customFormat="1">`): styles.xml's `cellXfs` →
  `fills`, the colour given as rgb, a theme colour (theme1.xml, with its tint)
  or an indexed one. `markOfColor` reads the hue: green (70°–170°) is
  **done**, red or pink (325°–15°, Excel's "Bad" FFC7CE included) is **off**;
  yellow, orange, greys, white and black mean nothing. Conditional formatting
  and table styles are not read: a mark is a fill set on the cell or row.
- **The eCourt link.** The case name's own hyperlink (the sheet's
  `<hyperlinks>` through its rels), or a `HYPERLINK("…")` formula, else any
  other cell's link in the row; http(s) only (`isWebLink`). eCourt's case page
  is keyed by an internal id, not the case number, so the sheet's link is the
  only way Home can open the case. desktop/main.js trusts `civil.lacourt.org`,
  so PDF+ opens it in the browser without asking.
- **Case number.** The first in the case name, else the rest of the row, else
  the link's `caseNumber=` (`caseNumbersIn`: the E-Court extension's two LASC
  forms, spaces or dashes inside the year-first one tolerated).

## Where each case stands

`findPlace` matches a hearing against, in order of preference: the folders the
Case folders list holds (opened here, today's in Downloads), every folder in
Downloads, a zip in Downloads, and loose files in Downloads whose names carry a
case number (`downloadsIndex`: Downloads' own names only, no file opened, read
again every `DOWNLOADS_INDEX_MS`). With a case number, a place matches where
its name carries it, or, for the folders the list has read, one of its files
does (`listingNumbers`; the E-Court Export's "Register of Actions <case
number>.pdf" puts it in every case folder). Without one, by name: every
word of the folder's name that says which case it is (`nameWords`) stands in
the case name, two words at least. A Downloads folder with no case number in
its name is matched by its files only once it is in the Case folders list, since
reading every old folder of Downloads is what Home stopped doing for speed (Home
case folders.md, "In PDF+ only the day's folders are read").

The pill says PDF-Linker's status where a folder is found (below), else **Zip in
Downloads**, **Files in Downloads**, or **Not downloaded**. A click opens the case folder in one
reader, or, not downloaded, the case in eCourt; the **eCourt** button opens it
either way.

**A folder long out of date is an earlier motion's (2026-12-02).** A case comes
back with another motion months later, and the folder of the earlier one still
stands under the same case number. The owner, of a hearing Home called
downloaded ("Open case folder", "Not run yet") on a folder from the March
before: "It might not always be easy to match the motion types. Maybe the
safer course is to check how out of date the earlier files in the existing
folders are?" `placeStale` (`PLACE_STALE_MS`, 60 days): a folder in which no
file Home reads the time of (`lastActivity`: the documents, PDF-Linker's log,
key, worksheet and markers) was written in the 60 days before today, or before
the hearing's own day for one already past, is no place of that hearing.
`hearingItems` sets it aside and looks for the next place (a newer folder, a
zip, loose files), else the hearing is **Not downloaded** with **Find its
folder…**, and the pill's hover names the folder set aside and its date
(`placeText`'s `older`). Sixty days because a hearing continued a month or so
keeps its folder, and anything written in it (a re-run, a draft saved there)
makes it current again. A folder whose times could not be read is never set
aside. **Find its folder** overrides it: a link made in the last 60 days
stands whatever the folder's age; an older link was made for the earlier
motion, so its folder is judged like any other. Zips and loose files are not
aged (the Order Template Input sheet's two days aside). Tests:
`test-hearing-sheet.mjs` part 5 and, in the browser, part 8.

## The list

From today on, unmarked, by date, grouped under their days, at most
`HEARING_ROWS_MAX`; the summary counts the hearings to work up, the downloaded
and the not. **Show done and off** adds the marked rows, set apart and struck
through. Past hearings are not listed.

**An old Order Template Input sheet is no sign (2026-11-18).** The E-Court
Export leaves `Order_Template_Input_<case number>.xlsx` loose in Downloads,
where its Word macro looks for it, and it stays there once that motion is
worked up. The owner: get rid of the Files in Downloads detection for those
"more than 2 days old", since one is most likely left over from a previous
motion in the same case: its case number matches, but it says nothing of this
hearing's papers. `looseFileCounts` (`ORDER_TEMPLATE_RE`, `LOOSE_STALE_MS`):
`downloadsIndex` reads the time of those sheets only, and leaves out one more
than two days old (or one whose time cannot be read). Every other loose file
counts at any age.

## One list: the hearing carries its case folder (2026-11-18)

The owner: "lets integrate the Hearings and Casefolders. Move Casefolder up to
the top, and only if there are some that don't match (ideally this will never
happen) then add the word, log to share and prioritize buttons to the hearings
instead." So a hearing whose case folder is found IS that folder's row:

- `hearingItems` matches every hearing on the list (the unmarked ones from
  today on, or all of them with **Show done and off**) before the folders'
  statuses are read. A Downloads folder it matches that the Case folders list
  did not hold (not today's, not opened here) joins the look's `rows`, so its
  status, place in PDF-Linker's line and run start are read like any other.
- The hearing's pill is PDF-Linker's status (`statusText`), its second line
  names the folder (and a run's start, `runningSub`), its icon is the folder's,
  and it carries the folder's own buttons (`folderControls`: Word, Log to
  share, Prioritize or its place with ▲ ▼ ✕, Take over). Only the first
  hearing of a case carries them, so a case heard twice shows its line
  controls once. A hearing with no folder keeps the pill of where its case
  stands (Not downloaded, Zip in Downloads, Files in Downloads), and one marked
  green or red says Done or Off calendar.
- **Case folders** now stands above the hearings and lists only the folders no
  hearing on the list is matched to (headed "Case folders not on the hearings
  list"): a folder whose hearing is past or marked done or off, one whose case
  is not on the sheet, one the matching missed. Each still says its hearing
  where the sheet has one (`hearingForPlace`: the next for its case, else the
  latest before, "(done)" or "(off calendar)" where marked) and carries an
  **eCourt** button where the sheet links it. It is hidden when there is none,
  and lists every folder, as before, while no sheet is linked.
- PDF-Linker's line is every row in line, not only those the Case folders list
  shows (`line`, `lineShown`), and `rowsShown` holds both lists' rows, so ▲ ▼ ✕
  on a hearing row move the same line.
- The Downloads link moved into the Hearings heading ("Link Downloads…"),
  since the Case folders list may be hidden and Downloads serves the matching.

## Off calendar and On calendar (2026-11-18)

The owner: "Add off calendar and on calendar toggles. These would change the
color of the excel sheet accordingly." Each hearing row carries **Off
calendar** (or, on a row marked off, **On calendar**). `markHearing`
(hearing-sheet.js) rewrites only `xl/styles.xml` and the row's sheet,
copying every other part through (`xlsx-write.js`, `replaceParts`):

- The row is found afresh in the file as it now stands, at its row where its
  case name still stands there, else by case name and date in that sheet;
  neither, and the change is dropped with a word.
- **Off** fills the Date, Motion Type, Case Name and Date Submitted cells (a
  missing one is added, empty), and any other cell of the row already marked,
  with the red the sheet's own off rows use (the first fill `markOfColor`
  reads as off), else a plain FF0000 added once. **On** takes the off fills
  off every cell of the row and off the row's own style, and leaves any other
  fill be (a yellow highlight stays).
- A new cell style is a copy of the cell's own `<xf>` with only `fillId` (and
  `applyFill`) changed, so a date keeps its number format and a link its font;
  an identical style already there is reused.

**Excel holds the file.** Windows refuses another program's write to a
workbook Excel has open. So a toggle is an EDIT, kept in the folders database
(`places` → `"hearingEdits"`) and written at once where it can be
(`writeEdits`, asked for write leave on the click). Refused, it waits: the
list shows the row as marked (`withEdits`, a dashed pill), the summary says
how many changes wait for Excel to close the sheet, and every look (`loadSheet`,
with the leave already given) tries again, applying the change to whatever
Excel saved meanwhile. Tested by refusing `createWritable` and letting it
through.

## Notes in the Date column

The owner: "I sometimes write notes in the date column next to the case. Those
should get an * that expands when clicked." `dateNote`: the Date cell's text is
a note where it holds words beyond a date (month and day names and ordinals
are a date's own words). The row takes the date the note names ("Continued to
1/5/27"), else the one above it, else is listed under "No date"; only a plain
date is passed down to the rows below. The row shows a * after the case name
(inside the row's button, its click its own); a click opens the note under the
row and a second closes it, and which are open survives redraws (`notesOpen`).

A NUMBER in the Date cell that no date could be (outside the serials 20000 to
80000) was shown as it stood: the owner, 2026-12-18, "where the date should go
it says 4785 and then all 4 done". `readHearings` now reads it as `NO_DATE`
("No date"), keeps the number in `dateCell`, and passes that down to the rows
under it with no date of their own, as a date would be, so they stay in one
band; the band's hover names the tab, the row and the number. He could not
find 4785 in the sheet: a cell styled as a date shows it as 2/5/1913, so where
the cell is styled as one the hover gives that date instead. It is not taken as a
note, nor given the date above it: what the number stood for is not known, and
the cases are not moved onto a day they may not belong to.

## Matched by name where a number cannot decide (2026-11-18)

The owner, on 0.2.88: "The consolidation didn't work ... I am still seeing
both the case folder and hearing entries for the same cases ... the word, log
share and prioritize buttons are still only on the case folders." The rule
was by case number alone wherever the sheet's row gave one, so a folder named
for its parties (no number in its name, no Register of Actions in it) matched
no hearing, stayed in Case folders with its buttons, and its hearing said Not
downloaded. Now (`placeMatches`) the numbers decide only where both sides have
one (and a place carrying another case's number is never the case); else the
names do (`namesMatch`): every word of the place's name that says anything
stands in the case name or the motion ("ACME Demurrer"), two of them the case
name's or one of four letters or more. A folder's own filler ("case", "copy",
"new", "motion") is no word. The hover now says the case number read off each
hearing, and on an unmatched folder the numbers it carries, so a miss can be
read off the screen.

## The Folders list: drag a case into a folder (2026-11-18)

The owner: "I want to add the ability to drag and drop them into another
folder straight from the hearings menu. Can you add a file explorer style
folder list to the left side?" And: "They should still remain in the Hearing
list until the hearing date has passed."

- **The list** (`#folder-tree`, left of Home; above it under 960px) holds
  Downloads once linked and the folders added with **+ Add** (handles in
  `places` → `"treeRoots"`, write leave asked at the pick; ✕ takes one off the
  list, nothing on disk changes). Downloads first, then the folders added by
  name, as File Explorer sorts (the owner, 2026-12-02: "the folders in PDF+
  should be in alaphabetical order"); `treeRoots` keeps the order added, and a
  root's place in it (`idx`) keys its open state and is what ✕ removes.
  Folders inside one were already by name (`subfolders`). A folder opens a level at a time on a click;
  one whose name carries a case number is a case folder and opens no further;
  a drop on its row goes to the folder it sits in. Held over a closed folder's
  own row for `SPRING_OPEN_MS`, a drag opens it. Redrawn only where it changed,
  and never under a drag.
- **Aiming the drop (2026-12-03).** The owner: "It is hard to drag and drop
  accurately the cases into the folders on PDF+". Two causes. Chrome's drag
  picture was the whole row, as wide as Home's main column and held where it
  was grabbed, so it lay over the folders list on the left; it is now a small
  chip with the case's name, to the right of the pointer
  (`caseDraggable`, `.case-drag-chip`, `setDragImage`). And only a folder's
  own row took a drop: case folders' rows, the gaps between rows and the
  edges missed, and the row's caret, icon and name each fired a `dragleave`
  that took the outline off and restarted the spring timer. Now the list is
  one target (`treeDropOn`, set on `#tree-list` once): the folder is the row
  nearest the pointer up and down (`treeDropAt`), a case folder's row (and
  "and N more") stands for the nearest folder row above it at a lesser depth
  (each row's `__drop`, set in `renderTreeNow`), and the list ends
  `TREE_DROP_REACH` (8 px) past its first and last rows. Measured in
  Chromium with the functions as written: a drop on a folder's row, on a case
  folder's row under it, in the gap below a row, 4 px below the last row and
  after an 800 ms hold (spring) each went to the folder outlined; 30 px below
  the last row went nowhere.
- **The drag.** A row carrying a case folder (a hearing's, or one in Case
  folders) is `draggable`; dropped on a folder of the list, the move bar asks
  ("Move “…” into Filed › November?"), and **Move** moves it: the click is the
  one write leave is asked on, for the folder, the one holding it and the
  target. The shell's own file-drop overlay stands aside while a case is
  dragged (`caseDrag`).
- **The move** (`viewer/case-move.js`, `moveFolder`). Chrome moves FILES on
  the disk (FileSystemFileHandle.move(), Chrome 111) but not folders (the
  launch left directory moves out; MDN marks Chrome's move() partial), so a
  folder of the same name is made at the target and each file moved into it
  (on one drive, a rename), subfolders the same way, and the emptied folder
  taken away through the folder holding it, or its own remove(), else left
  (and said). Nothing is copied. Refused before anything moves where a file
  would land on another (`collisions`), into the folder itself or one inside
  it, where it already is, while PDF-Linker runs in it or a run looks stopped
  part-way, and while a reader tab holds it (`moveBlocker`, `inReader`). A
  move stopped part-way is finished by dragging it onto the same folder again
  (a same-named folder there is used, not a clash). Opened-here records of
  the folder are pointed at its new place.
- **A file that will not move** (the owner, 2026-12-14: "was only partly moved
  … An operation that depends on state cached in an interface object … I keep
  getting this error"). Those are Chrome's words for a move() the disk
  refused; it does not say why (the cause on his folder was not learned: no
  log of it reaches us). The move used to stop at that file, every time.
  Now (`moveFile`) the file is asked again after each of `MOVE_RETRY_MS`,
  then copied across, the copy checked by its size, and the original taken
  away; where the original cannot be taken away the copy is, so a file is
  never in both places. A copy carries today's date, so PDF-Linker's next
  click on that folder may be a full run. A file that still stays does not
  stop the rest: every other file goes, and the bar names it ("1 of 40 files
  stayed where they were (pseudonym_key.xlsx); … usually open in another
  program … [InvalidStateError]"; `stayed` on the error).
- **PDF+ makes the move itself, as File Explorer does** (the owner, later
  that day: "the moving issue is still not resolved. And I can manually move
  them with file explorer, so it is app specific"). So nothing outside held
  the files: Chrome's move() itself refused them (which file, and why, still
  not learned). In PDF+ the page now asks main.js first (`moveOnDisk`,
  `pdfplus:move-folder`, `desktop/folder-move.js` `moveFolderOnDisk`): the
  folder is renamed into its new place, one step, everything or nothing;
  where a folder of that name is already there (a move stopped part-way) or
  Windows refuses the whole rename, file by file, never over a file, a file
  that stays named; across drives a copy with its times. The page names no
  path: it puts a marker file ("PDF+ move <uuid>.tmp") in the folder and in
  the target and says where each may be, and main.js moves only where each
  marker is at exactly one place (`placeFolder`); else, and in a browser,
  the page's own move is made as before. `folder-move.js` is in
  desktop/package.json's `files`. Test: `test-folder-move.mjs`.
- **"Moved …" goes by itself** after `MOVED_SHOWN_MS` (the owner,
  2026-12-14: "I shouldn't need to close the succesfull removal
  confirmation"), not while the pointer is on it and not where it carries a
  note to read (the launcher, an empty folder left). A move refused or
  stopped part-way stays until closed.
- **The move bar stands at the case** (the owner, 2026-12-14: "change the
  move folder confirmation from the bottom of the Home page to the case"):
  under the row dragged, over it where there is no room, kept on screen
  (`placeMoveBar`, `caseDragRow`, `#move-bar.at-case`). It follows the row on
  scroll while that row is drawn; once Home draws the rows again after a move
  it stays where it stood.
- **PDF-Linker's launcher.** It records the folder's path (the Re-run token,
  and the run's own command line), so a moved folder's Re-run would ask
  PDF-Linker for the old place. In PDF+, main.js answers where the folder now
  is (`pdfplus:folder-path`: the list root's name, the folders from it down,
  and the launcher's name and size, answered only where exactly one place it
  knows fits) and the launcher is rewritten (`retargetLauncher`: the token,
  and every mention of the old path as a whole path, either slash, any case on
  Windows). In a browser the move bar says the launcher still names the old
  place.
- **Still on its hearing's row.** `treeIndex` looks through the list's own
  folders for case folders (each one's folders, and one level further under
  any whose name carries no case number: a folder per judge or month), names
  only, every `TREE_INDEX_MS` and at once after a move; `hearingItems` matches
  them as it matches Downloads, so the hearing keeps its folder, status and
  buttons ("… (in November)") until the hearing has passed.

Tests: `test-case-move.mjs` (the launcher rewrite and the refusals in node;
the move itself over OPFS: a Text Files subfolder with it, a clash refused, a
move finished, a file that will not move, never into itself) and `test-hearing-sheet.mjs` parts 15–16
(the list, a drag onto a folder, the hearing keeping its folder, a move refused
while a run goes).

## Done and off folders, and the room for the name (2026-11-18)

The owner: "cases that are done and off don't need to be shown in the Case
Folders rows", and "the new Hearings section is too narrow, it basically only
shows the case number. Let's switch some of the buttons to icons to add more
room".

- **Case folders** leaves out a folder whose hearing (`hearingForPlace`: the
  next for its case, else the latest) is marked done or off calendar, in the
  sheet or by a toggle still waiting to be written, unless a run is going in
  it (`settledMark`): a run still wants watching.
  **Narrowed 2026-12-11** (Home case folders.md, "A folder no hearing
  claims stays"): a folder written in since is listed too (`folderSettled`).
- **Icons.** Word (`file-word`, with the count where there are several), Log
  to share (`file-text`), Prioritize (`chevrons-up`), Off and On calendar
  (`calendar-x`, `calendar-check`) and eCourt (`external`) are icon buttons
  (`iconise`), each keeping its name as its `aria-label` and the start of its
  hover. Take over keeps its words: it is rare and it ends a run. The tests
  read the labels.
- **Width.** Home's column beside the Folders list is no longer held to 760px
  (`.home-layout` up to 1340px), so the case name has the row.

## Done, two cells, a ✓; the status as a dot; several folders at once (2026-11-18)

- **Done.** The owner: "Add a button for me to indicate that I am done
  (turning the hearing type and case name cells green in the excel sheet (the
  off calendar should turn only those cells red.) There should be a checkmark
  next to it on the home screen indicating it is done." Each hearing row has
  **Done** (`doneButton`, a ✓; pressed again, **Not done**). `markHearing`
  now takes "done", "off" or "": done fills the Motion Type and Case Name
  cells green (the sheet's own green where it has one, else Excel's Light
  Green, 92D050), off fills those same two red, and either takes the other
  mark off the rest of the row and the row's own style; "" takes both off.
  The Date and Date Submitted cells are no longer coloured. A done hearing now
  STAYS listed, with a green ✓ before its name (`ci-done-mark`), until it has
  passed, and its pill says the folder's status as for any other; only one off
  calendar is set aside, behind **Show off calendar** (was Show done and off).
  The summary counts the done. Its folder is on its row, so Case folders never
  lists it.
  A done hearing with no folder found shows no pill at all (the owner: "If a
  case folder is done, remove the not downloaded button"): Not downloaded, Zip
  in Downloads and Files in Downloads say what is still to fetch, and a done
  case needs nothing fetched. One with a folder keeps its PDF-Linker dot.
- **The status as a dot.** The owner: "The finished time takes up too much
  space. It should be much smaller and expand to give that detail when
  pressed." PDF-Linker's status, on a hearing row and in Case folders, is a dot
  in its tone's colour (pulsing for a run going; `compactStatus`), opened to
  its words on a press and closed on a second, kept open across redraws
  (`statusOpen`). Where the case stands (Not downloaded, Zip in Downloads),
  Off calendar and Click to allow keep their words: they are what the row is
  read for. REVERSED 2026-11-20 ("The status in its words again", below): the
  status is spelled out again and `compactStatus` is gone.
- **Several folders at once.** The owner: "Can you make it so that I can
  select multiple folders to add at once? I can't add my entire OneDrive
  folder, because it holds system files." The folder dialog picks one folder,
  and Chrome refuses one holding system folders, but folders dropped on a page
  come as handles (`DataTransferItem.getAsFileSystemHandle`, asked for in the
  drop itself). So the folders selected in File Explorer are dropped on the
  Folders list (`addTreeRoots`): each added once, files and refused ones left
  out and said, and the shell's own file drop stands aside there.

## Find a case's folder from its hearing; the Folders list at the edge (2026-11-18)

- The owner: "Instead of clicking the case name for a not downloaded case
  sending me to e-court (I can use the ecourt button for that) it should let
  me try to locate the file (because I might have just moved it to another
  folder)." A click on a hearing with no folder found (Not downloaded, Zip in
  Downloads, Files in Downloads) asks for its folder (`locateCase`; the
  dialog's id "locate", so it starts where the last was found). The folder
  picked becomes that hearing's LINK, by its case number or else its case
  name's words (`linkKey`), kept in `places` → `"hearingLinks"` for
  HEARING_LINK_KEEP_MS (120 days) and looked at before any matching in
  `hearingItems`, whatever the folder's name. Refused: a folder carrying
  another case's number, and one with no case papers (`isCaseListing`). Then
  it opens as a found case does. A linked folder moved from the Folders list
  keeps its link. eCourt is only the eCourt button now.
- The owner: "move the folders menu to the left a bit more, everything is
  clumped up right now." The Folders list stands at the window's left edge,
  and the rest is centred in the room beside it (up to 1120px).

## Home as a workspace (the design review, 2026-11-19)

The owner asked for "a professional UI design review on the home page ...
what can you do to make it look easier on the eyes and more professional?",
on a large monitor (2560 wide), and then "Do all of it". The findings: sized
for a laptop (13px rows in a 1,120px column, two thirds of the window empty);
the top third a welcome page; colour on everything (yellow and blue icons,
filled date bands, a three-colour summary) so the colours that mean something
did not stand out; secondary text and 55%-opacity icons too faint; a box round
every icon, and controls that moved from row to row; setup links as loud as
the work; the case number glued to the name; a decorative glow. What changed
(pwa/index.html, the "Home as a workspace" block at the end of app-web.css):

- **Layout.** `.home-app`: the Folders list a full-height sidebar against the
  window's edge on its own ground (`--c-app`), sticky; the work area beside it
  (`.home-main`), up to 1,880px, starting at the sidebar. Under 960px the
  sidebar stands above, as before.
- **The bar** (`.home-top`, still `.home-hero` with its `h1`, which PDF+'s
  shim renames): a small logo and title, the four ways to open as plain
  buttons (their descriptions now their hovers), and a settings menu
  (`#home-settings`) holding Link hearings sheet and Link Downloads, with a
  dot while either wants setting up. An empty Hearings list offers the same
  button where it is wanted, and the summary's Downloads note is one. The
  tagline and the "drop files anywhere" line are gone from view (the line
  stays in the page, hidden, for the shim, which rewrites its words).
- **Order.** Hearings first. Where the screen is 1,760px or more and there is
  something to show, Case folders and Recent stand in a 440px column beside
  it (`:has`), the help and PDF+'s update box (which the shim puts before
  `.home-more`, a child of `.home-inner` still) with them.
- **Type.** Sizes scale with the window (`--fs-name` 14–16px,
  `--fs-meta` 12.5–14px, `--fs-label`); secondary text brighter in both
  themes; no background glow.
- **Rows.** The case number in a column of its own (`.ci-num`, fixed width,
  tabular figures) and the name beside it as the sheet has it (`.ci-case`; the
  owner's ALL-CAPS captions are left as written, since a guess at title case
  would get "LLC" and "McDONALD" wrong); the details under the name. The
  buttons are borderless icons in fixed slots (`.ci-actions`: files, line,
  take over, Done, calendar, eCourt), an empty slot keeping its room, so each
  stands in one column down the list. Date headers are a label over a rule,
  with no band. Icons are neutral; colour is for state only (Not downloaded,
  running, done, off calendar, the place in line). In the summary only "not
  downloaded" is coloured.
- ## Opposition and reply status from E-Court Suite (2026-11-19)

The owner: "integrate it with e-court suite so that it can do updates on the
status of oppositions and replies." PDF+ has no network, and eCourt wants the
browser's sign-in, so the E-Court Suite extension is the one that looks. It
already works each hearing's briefing out on its case page and beside each case
on its day's agenda. Since its 3.49.29 it also states each paper as the case
page colours it (its `lib/case-status.js`, `briefingSummary`: filed, late,
missing, personal, pending; "Not Filed" or "Not Posted Yet"; picked by hand),
its service worker keeps the latest per hearing for a week, and its native host
writes them all to `E-Court Briefing Status.json` in Downloads
(`writeBriefingStatus`).

Home reads that file through the linked Downloads each look, again only where
its size or time moved (`readBriefing`), finds each hearing's entry by case
number and day, and, where two motions are set that day, by the words of the
Motion Type (`briefingFor`). It shows Mot, Opp and Rep chips in a column of
their own (`briefingCell`, `briefingChips`): green ✓ filed on time, red ! filed
late, red ✗ not filed, amber ! timely only if personally served, plain not due,
dashed ? not posted yet. An OSC re default judgment is one Defaults chip. A
motion to set aside or vacate the default set in the same case as an OSC re
default judgment (the owner, 2026-11-24) adds one red chip after the row's own,
naming the other hearing with its date under it: "Vacate ! / Set 12/14" on the
OSC's row, "OSC DJ ! / Set 12/4" on the motion's (`defaultConflictChip`, off
the entry's `defaultConflict`, which E-Court Suite 3.49.43+ writes). Each
chip's hover says due and filed dates and when the extension last looked; the
row fades past BRIEFING_STALE_MS (12 h). A hearing the extension has not
reported yet shows a dash whose hover says how to fetch it (the eCourt button,
or the day's agenda). The summary counts the hearings with a paper not filed.
The status now sits in a fixed column too (`.ci-status-col`), so the chips line
up whatever the pill beside them. ## The background refresh, and the bar's buttons (2026-11-19)

- The owner: "Is there a way to add a background refresh?" … "E-court
  typically stays open all day after I log in in the morning. Next 5. hourly
  works". E-Court Suite 3.49.30 checks the next five court days' agendas once
  an hour on weekdays, 8 AM to 6 PM, inside the open eCourt tab (its
  `refresh/run.js`), and writes how it went into the file's `refresh`. Home
  reads it (`parseBriefingFile`) and the summary says it (`refreshText`):
  "Briefing checked 3:05 PM", or a warning: "eCourt sign-in needed", "no eCourt
  tab open", "open the eCourt agenda once" (the extension learns the agenda's
  address from it). **Refresh briefing** in the Hearings heading opens
  `https://civil.lacourt.org/#lac-refresh-briefing` in Chrome (REFRESH_URL),
  in a Chrome window of its own in the desktop app (`NEW_WINDOW_LINK` in
  `desktop/main.js`; the owner, 2026-12-03: "new window"), never a tab of the
  window in front: the extension runs the check in that tab and closes it
  (and so its window) when done, or leaves it open where eCourt wants a
  sign-in. The page is eCourt's front page, never
  the agenda, whose own script would copy the day to the clipboard.
- The owner: "the open a file open a case folder combine files can go ... I
  already have a file opener and a case folder buttons in the tool bar. Also
  Idk if I even need pdf from images, but if I do, we should move it up next to
  the case folder button". The bar holds the title and the settings menu;
  PDF from images (`#images-to-pdf`) is in the tab strip after Case folder. The
  strip's Case folder opens the case in a window of its own while Home is
  showing (Home's own button did), and in the window it is in from a document.

## Room for the name; the sidebar's foot; a Claude run for the case (2026-11-19)

- The owner: names "cut off on the home page pretty early on, while most could
  probably fit the entire case name without moving anything else, just by
  reducing the buffer between them and the status marker". The briefing column
  is as wide as the most chips any hearing shows (`--brief-w`), and takes no room
  where no hearing has any; the status column is 132px and starts at its left
  edge; Case folders stands beside Hearings only from 2200px.
- The owner: "move the check for updates to the bottom left corner. same with
  the app files: and how Home works". `#home-foot`, at the bottom of the Folders
  sidebar, holds PDF+'s version, Check for updates and App files (the shim puts
  `.pdfplus-about` there; `footAbout` moves it there from where an older shim put
  it) and How Home's lists work, which opens as a panel beside the sidebar.
  (Since 2026-12-18 the version, Check for updates and App files stand at the
  top instead; see below.)
- The owner: "Let's add integration with my Claude extension too ... press a
  button to open the options tab and have it automatically bring the hearing date
  and files up for me while I select the workflow run" ... "make sure that I can
  continue using the options page normally too. Also make sure that this new
  method respects all existing safeguards against accidental uploads." A
  **Claude** button (`claudeButton`, `askClaude`) on each hearing that carries
  its folder, in PDF+ only: PDF+'s main process says where the folder is
  (`pdfplus:folder-path`, now also for a folder by its own name, an empty chain,
  checked by one of its files), Home writes `Claude Run Request.json` into
  Downloads (the case, its hearing date, the folder's name and path) and opens
  `https://claude.ai/#cum-pdfplus-run`, the marker only, never the case (main.js
  trusts claude.ai). The Claude extension (its `src/pdfplus-run.js`) opens its
  Options on Workflows with the case named; Create run on a workflow brings the
  folder over through the E-Court Suite's native host (which serves only that
  request's folder, read-only) and into the run's editor through the same door,
  and every check, as Choose folder…: the LEAKS gate, the case-folder split (Text
  Files only, the key attached), the PDF question. Its README says how to set the
  host up for it.

Tests: `test-hearing-sheet.mjs` parts 5b (the
file, the matching, the chips) and 14c (the chips on Home, a dash, the count,
and the file written again updating the row).

Tests: `test-hearing-sheet.mjs` part 9b (at 2560: names at 15px or more,
  numbers, names, Done and eCourt each in one column, the sidebar the window's
  height from its edge, Case folders beside Hearings) and the settings menu
  in part 9. Hearing-row locators match the name with `:has-text`, since the
  number and the name are two spans.

Tests: `test-hearing-sheet.mjs` (the rules in node over a workbook built with
`viewer/zip.js`; the list in the assembled site over an OPFS Downloads).

## Sticky notes, Downloads marked, the drag fixed (2026-11-19)

- **Sticky notes.** The owner: "Change the * to a sticky note icon, and give
  them all one. When it is transparent that means there is not currently a
  note, but by clicking it, I can add a note. When there is a note, it is
  colored in and I can view and edit the note by clicking on it." Every row
  has `.ci-note` (icons.js `sticky-note`, its paper filled `#fde047` with
  `.has`) before the case number; a click opens a panel under the row (in the
  list only while open) with a textarea, Save (Ctrl+Enter), Remove note and
  Cancel. Saving is an edit in the `hearingEdits` queue (an entry with `note`
  rather than `mark`; `isNoteEdit`), written by `setHearingNote`
  (hearing-sheet.js) into the row's Date cell: alone where the cell is blank,
  after the date where it holds one (`"11/20/2026 · Check POS"`,
  `splitNoteLead`, `NOTE_SEP`), so neither the row nor the rows below lose the
  date; `readHearings` reads that form as date + note and passes the date
  down. Removing gives the cell its date back as a serial where its style is
  a date's (`dateToSerial`). The list is not redrawn while a note's textarea
  has focus (`noteEditing`).
- **In Downloads.** The owner: "It should be visually obvious which case
  folders on the hearings table are in the downloads folder." `hearingItems`
  asks Downloads whether it holds each row's folder (`isInDownloads`,
  `FileSystemDirectoryHandle.resolve`); such a row gets `.in-downloads` (an
  amber stripe) and a Downloads chip by the name.
- **The drag.** The owner found today's and tomorrow's cases would not drag
  onto a folder: those are the folders opened here, and after a restart their
  handles want the leave again (`row.locked`), which left them undraggable;
  folders on the Folders list in the same state took no drop. Both now do,
  and the move bar's Move asks the leave (`moveCase` already did). A case open
  in its own window (`caseWindows`) counted as nowhere; `caseWindowHolding`
  finds it and the bar offers Close window and move.
- **A reader bug the calendar's tests found.** `parseSheetCells` matched an
  empty row with attributes (`<row r="4" ht="28" customHeight="1"/>`) as
  opening a row that ran to the NEXT row's `</row>`, so that row's cells were
  read one row up: Done, Off calendar and notes could land on the blank row
  above the case. The row pattern is lazy now. (`xlsx-read.js` has the same
  pattern; it reads only the pseudonym key, which openpyxl writes without
  empty rows, and is kept in step with the Claude extension, so it is left.)

Tests: `test-hearing-sheet.mjs` parts 13 (the sticky note, a note written and
removed) and 14f (In Downloads); `test-calendar-sync.mjs` part 10 (notes).
The sheet kept up to date from eCourt is its own note: Home calendar.md.

## At a glance, and the buttons under the case selected (2026-11-19)

The owner: "I think that it looks too busy and I think it goes too far to the
right. We should free up a margin on the side. ... we need to distinguish
between information that I want ready at a glance for all cases, and buttons
that I want available for the case I am currently working on. For the latter I
could click on the case first to select it, and only then would all the
buttons appear." And: "we can probably change the downloads button to just the
icon."

- **The row** keeps only what is read down the list: the sticky note, number,
  name, ✓, the Downloads icon (`.ci-dl-chip`, an amber disc; the stripe stays),
  motion and folder, the briefing chips, PDF-Linker's status dot, and the
  folder's place in PDF-Linker's line (`.ci-place-glance`, inside the status
  column so the chips stay in one column).
- **Selecting.** A click on the row selects it (`selectHearing`,
  `selectedHearing` by `noteKey`, kept across redraws); its bar
  (`.hearing-tools`, built by `row.__tools`) opens inside the row, under the
  name, with each button labelled (`labelTools` adds the aria-label as words):
  Open case folder / Find its folder…, eCourt, Done, Off/On calendar, Claude
  run, Word, Log to share, the line controls, Take over. A second click or
  Escape closes it; a double click (`e.detail >= 2`) opens the folder. Only
  the selection changes the DOM: no redraw on a click. The old fixed button
  slots (`.ci-actions`, `.s-*`) stay for the Case folders list only.
- **The margin.** The work area keeps 72px on the right and is at most 1560px
  wide (`--work-max`), 2040px where the side column of case folders and Recent
  stands beside Hearings.

**On hover (2026-12-03).** The owner: "What if in pdf pluss, all the buttons
became visable on hover, rather then after a click. That would keep the
simplier design and give me one less click". The row the mouse rests on for
`HOVER_OPEN_MS` (200 ms) is selected, but only over the strip the buttons take
up (`overSpan`: from the bar's indent, 76px, 16px under 960px, for
`HOVER_SPAN_W` = 560px, one size for every row; the owner: "limit the area over
which hover works to the same area that the buttons take up", and "Just pick a
default that is roughly the dimensions of the buttons"), so the chips and the
status column open nothing (`hoverHearings` on `#hearing-list`:
`pointermove` from a mouse that moved, so a redraw under a still pointer
selects nothing; not during a case drag, a note being written, or with a menu
open from the bar). A click still selects (touch, keyboard) and no longer
closes; Escape does. The bar is always under its row (the owner, the same
day: "I prefer the buttons to always be below", after a version that opened
it above the row's line when coming down the list, which kept the row
still). Coming down, the bar closing above the row pointed at pulls that row
up by the bar's height. That is less than the row's own height, so the
pointer stays on the case, in its line or its new bar, and nothing cascades.
Where the page can scroll back by as much, `keepRowPut` does, and the row
does not move at all; at the very top of the page it slides. Test: part 8
(the bar under, the pointer still on the case going down, the row still going
up, and still going down on a page scrolled).

**Open on every case but the done ones (2026-12-04).** The owner: "lets
switch back to defualt off, on on click. For the cases 3 days ahead keep the
buttons on, until they are marked done, then hid them unless clicked". Hover
is gone (`hoverHearings`, `HOVER_OPEN_MS`, `overSpan` and `HOVER_SPAN_W`
removed). The days kept open went from the next three court days to the next
three days after today with hearings on the sheet, and then, the same day:
"Let's simplify, show them on all cases except those that are marked done".
So every hearing not marked done (`buttonsPinned` in `viewer/hearing-sheet.js`)
carries its bar from the start, as a `.pinned` row: a click does not close it,
Escape leaves it, and `selectHearing` never selects it. Marked done, the
redraw that follows closes the bar, and from then on the row opens on a click
(a second click or Escape closes it); a double click opens the folder on any
row. Off-calendar hearings, when listed, keep theirs (On calendar is on it).
`window.__noPin = true` turns the open bars off for tests, and is part of the
list's redraw key.

Tests: `test-hearing-sheet.mjs` parts 8 (no buttons until clicked with the open
bars off, the open bars and the done one, the labels, Escape), 9b (one column for the status, the right
margin) and every part that presses a row's button (`pick` first); the unit
check of `buttonsPinned` sit with `daysAwayText`'s.

## Claude runs on Home (2026-11-19)

The owner: "I'd like to have the dashboard display include the current status
of any claude run going." The Claude extension (`src/pdfplusstatus.js`, wired
in its `background.js`, "PDF+'s Home: the runs") summarizes each run going or
ended in the last 18 hours — its matter (the case folder's name, so the case
number), workflow, the runs list's own progress words, hold or failure, and
the chat it last worked in; nothing it sent or received — and sends it to the
E-Court Suite's native host (`writeClaudeRuns`), which writes
`Claude Run Status.json` into Downloads. It writes on every run change and
every five minutes while one is going.

Home reads it each look (`readClaudeRuns`, again only where it moved;
`viewer/claude-runs.js`: `parseClaudeRuns`, `runsForHearing` by case number,
else the folder's name in the run's, `runState`, `runLine`, `stepLines`).
First a box at the top of Hearings; the owner then: "I was thinking more like
having a simplified version of the options page runs history (for the most
recent run of that case) like what time it finished or what step it was on.
Similar to the E-court motion opposition reply display." So each row has a
**Claude** column beside the briefing (`runCell`, `.ci-run`, shown only where a
row has a run, `has-runs`): the case's newest run as a bar of its steps (the
extension now sends each step's label, chat, state done / here / next / failed
/ todo, and how long it took: `stepsOf` in its `src/pdfplusstatus.js`) and a
line (`runLine`: "Step 3 of 7", "Finished 3:10 PM", "Held: usage limit",
"Failed at step 3"). The hover is the runs list's history a line a step
(`stepLines`); a click opens the chat. The summary counts the runs going,
those on no hearing included. A run "running" in a file older than `QUIET_MS`
(15 minutes) reads "No word since …". Only a claude.ai address is ever opened.

Tests: `test-claude-runs.mjs`; `test-hearing-sheet.mjs` part 14g.

## The Claude button finds the folder's place (2026-11-19)

The owner: "PDF+ could not tell where [case folder] is on this computer ...
it didn't work even when I opened the folder. Second, if it already has the
ability to open the case folder, doesn't it already have the folder location,
or at least have the ability to get that information?"

A page holds a folder by handle and is never told its path. The button had
asked the main process for the case folder by its own name, which it knew
only where the session's permission handler had once named that very folder
(`rememberFolder`), and a case folder in Downloads read through Downloads'
own leave never passes through it. What Home does know is enough to find it,
so `askClaude` now asks with all of it, in order, each believed by the main
process only where one place holds a file of the folder at its size
(`desktop/folder-place.js`, `placeFolder`):

1. the path the folder's PDF-Linker launcher records (`folderLauncher`,
   `folderPathOfToken`), whose last part must be the folder's name;
2. where it sits under Downloads or each folder of the Folders list, asked of
   those folders' handles (`FileSystemDirectoryHandle.resolve`), against
   Downloads' own path or the remembered folders of that name;
3. the hearing's place (`r.root`, `r.chain`);
4. its name, searched for (`findFoldersNamed`: Downloads, Desktop,
   Documents, now also `%OneDrive%` / `%OneDriveCommercial%` and the home
   folder, AppData skipped, four levels, five seconds).

Two places that both pass are no answer. The place found is remembered, as
before. `folder-place.js` is in desktop/package.json's `files`.

Tests: `test-folder-place.mjs` (node, over a temporary tree);
`test-hearing-sheet.mjs` part 14e.

## The status in its words again; long names cut short (2026-11-20)

The owner: "Since the reorganization, there is now more room for the pdf
linker status, so lets make them full size again. Also you can cut off any
case name that runs too long to avoid anything being pushed off the edge."
With the buttons moved under the selected case, the row has the room the dot
was saving. PDF-Linker's status is its words again, on hearing rows and in
Case folders (`compactStatus`, `statusOpen` and the `.compact` styles
removed), with the status itself as the pill's hover. The status column
(`.ci-status-col`) is 290px (230px at 1300px and under), wide enough for
"Finished 11:42 AM · LEAKS.xlsx to answer"; a longer one ends in "…", and the
column clips, so nothing past it moves. A case name that runs long is cut by
`.ci-case`'s ellipsis. `test-hearing-sheet.mjs` (section 8) sets one row's
name very long and checks that it ends in an ellipsis, that every row's cells
stay inside it, and that the status beside it is still whole. (Since 2026-11-24 the name wraps to two lines before it is cut, and the
status column is as wide as its widest row: see "Readability" below.)

### Due dates under Mot, Opp and Rep (2026-11-20)

The owner: "Also expand the Motion Opposition Reply labels to include due
dates underneath." `briefingChips` gives each slot `due` ("Due 11/14", from
the slot's `due` in the briefing file; "" without one, none on an OSC chip),
and `briefingCell` writes the chip as two lines, `.cc-label` over `.cc-due`.
Where any chip of the hearing has a date, every chip of it takes the second
line (a blank one where it has none), so the chips stay one height. A chip is
66px wide (`--brief-w` counts 66 a chip), wide enough for "Due 12/31". The
filed date stays in the hover. `test-hearing-sheet.mjs` checks the dates (part
1 and section 14c) and that each sits under its label inside the chip.

### Date headers as a band (2026-11-20)

The owner: "it might make the hearings home page more readable if we broke up
the colors a bit more, for example, on my calendar sheet the date rows were a
different color" ... "It's just an example. I want a color that makes sense
with this theme." Each date header (`.hearing-day`) is a band of its own: a
slate drawn from the theme's neutrals with a little of its blue
(`--c-day-band`, `--c-day-text`, `--c-day-rule`, one set per theme), ruled
above and below. It was first the accent's own blue, which in the light theme
read too close to the selected row's tint; the slate keeps the two apart. Not
the sheet's colour: the sheet was only the example.

### Light and dark from Home (2026-11-20)

The owner: "How do I switch between light and dark mode?" ... "yes, add it to
home". Home's bar has its own ☀/🌙 (`#home-theme`, `applyHomeTheme` in
app-web.js), left of the settings button. It writes the same
`pdfViewerTheme` the viewer's and the text reader's toggles write, and every
page now follows a change made in another (a `storage` listener in
app-web.js, viewer.js and text-reader.js; before, a viewer tab took a new
theme only when it next loaded). `test-ocr-button.mjs` (7) switches from Home
and from a PDF tab and checks both follow.

### An eCourt link for a row the sheet does not link (2026-11-20)

The owner: "I'm noticing some hearings missing ecourt buttons." The button
came only from the row's own link (a hyperlink on any cell of the row, or a
HYPERLINK formula), so a row typed in or pasted as plain text had none.
`fillEcourtLinks` (hearing-sheet.js), run each look once the briefing file is
read, gives every hearing with no web link of its own and a case number a
`ecourtUrl`: first another row of the sheet with the same case number that is
linked (`ecourtFrom: "sheet"`), then the calendar E-Court Suite read (the
next ten court days): its row's link where it is an lacourt.org address, else
`ECOURT_CASE_URL` + its case id (`"ecourt"`). `url` itself stays the sheet's,
since the calendar sync matches rows by the case id in it. Every place the
button is drawn or opened reads `ecourtUrlOf`, and its hover says where the
link came from. A row beyond the calendar's ten court days, whose case is on
no other linked row, still has none.

### A LEAKS badge by the name (2026-11-20)

The owner: "Update the home screen to show whether there is a LEAKS SHEET in
the folder." `folderStatus` already read LEAKS.xlsx in the folder's top level
(`leaks`), but it reached the row only as "· LEAKS.xlsx to answer" on a
finished or earlier run's status, and not at all while a run went. Now a red
**LEAKS** tag (`leaksChip`, `.ci-leaks-chip`) stands in the name line of a
hearing's row and of a Case folders row whenever `r.status.leaks`, whatever
the run's state (a folder waiting for leave to be read shows none: its files
are not known). `statusText` leaves the words out (the badge says it) but a
LEAKS sheet still turns a finished status amber, and its hover still names
it. Case folders rows now carry the same `.ci-name-line` as hearing rows.
`test-case-folders.mjs` (2, 6) and `test-hearing-sheet.mjs` (8: the sheet put
in and taken out of a hearing's folder) check it.

Since 2026-12-22 the tag is a button (the owner: "make LEAKS a clickable
button that opens the case folder in pdf+"), on every row that shows it: a
hearing's, a case with no hearing date, and a Case folders row. `leaksChip`
takes the row's own opener (the hearing's and the undated case's `openIt`, a
Case folders row's own click), so the tag and the row open the folder the same
way. It stands inside the row's button, so it is a `role=button` span that
keeps its click and double-click to itself: it neither opens the row's
buttons nor counts toward the row's double-click. `test-hearing-sheet.mjs` and
`test-undated-cases.mjs` click it.

### The Claude button picks the workflow (2026-11-20)

The owner: "Let's change the claude run button to a drop down menu that lets
me select the workflow to run. That way it can initiate the full thing for
me, upload the documents and fill in the date I can just hit the save and
start this run button." The Claude extension now lists its workflows (id and
name only, `workflowList` in its src/pdfplusstatus.js) in Claude Run
Status.json, which `parseClaudeRuns` reads (`workflows`, ids checked). The
Claude button (`claudeButton`) opens a menu of them (`openMenu`, the Word
menu's look) and "Choose in the Claude extension…" last; with no list, it goes
straight to the old way. A pick writes `workflowId` and `workflowName` into
Claude Run Request.json (`askClaude(hg, r, wf)`); the extension's Options
presses that workflow's own Create run once a request (`autoCreate`), which
makes a draft and brings the papers and date in through `afterCreate` as
before. Starting the run stays the owner's press. `test-hearing-sheet.mjs`
14e (the menu, the request) and `test-claude-runs.mjs` (the list read) check
it; the extension's side is in its own tests.

### Several motions the same day (2026-11-20)

The owner: "Look at how e-court handles multiple motions on the same day and
make sure that a similar approach works for pdf home page for brief status."
E-Court's case page works each motion set the same day apart, under one day
(`groupWorkableHearings`), keyed by `hearingIdentityKey`, a standalone motion
to strike folded into the day's demurrer, with a "⚠ N motions set <date>"
badge; eCourt's agenda lists a case's motions in ONE row, and Copy All writes
them all into one Motion Type cell. Before, the agenda and the hourly refresh
reported only the row's first motion, and Home took the one entry of a case
and day for every row of it, so a second motion's row showed the first's
briefing.

- E-Court now reports every motion of an agenda row (`parseAgendaJobs`'
  `hearings`, the strike folded in the same way); the agenda page paints its
  first, as before, and reports the rest.
- `briefingsFor(hg, entries, sameDay)` (hearing-sheet.js): one sheet row of
  the case that day gets every entry of it, newest report of each motion, in
  the order the row names them, and only those it names where it names some
  (`motionWords`, abbreviations like MSJ, MTC, MJOP read as their words);
  several rows get one entry each, matched one to one by shared words, a
  motion-to-strike row beside a demurrer row taking the demurrer's, a lone row
  and entry left over pairing up. `briefingFor` is its first.
- One motion reported under two captions is one entry (`oneEntryAMotion`; the
  owner, 2026-12-23: one MJOP shown as "MJOP" and "Judgment on"). E-Court keys
  an entry by its caption, which the agenda cuts ("... on the Pl...") and the
  Hearings tab can run papers on after ("...; Memorandum ..."). A caption cut
  off (`isCutOf`: it ends in "...", on a word like "the", or mid-word) gives
  way to the whole one; one that reads whole but opens another ("Motion to
  Compel", "Motion to Compel Arbitration") stays a motion of its own.
- `briefingCell` draws a line of chips a motion, each led by `motionTag`
  ("MSJ", "Demurrer", "Compel Discovery"); the column widens by the tag
  (`has-multi-brief`) and a row of one motion is indented so every row's chips
  start in one line on a wide screen. The name line carries "⚠ N motions"
  (`.ci-motions-chip`), its hover listing them. The summary's "briefing not
  filed" counts a row where any of its motions has a paper not filed.

Tests: `test-hearing-sheet.mjs` 1b2 (the matcher) and 14c (two lines, tags,
the badge, chips whole and aligned).

### Every case's last Claude run (2026-11-20)

The owner: "It should show in the home page the status of the current or most
recent claude run for each case (but only if there was one)" … "I have yet to
see a single one". The Claude extension sent only runs going or ended in the
last 18 hours, so a case whose run ended yesterday showed nothing; it now also
sends each other matter's most recent run of the last 90 days. Home already
shows the newest run of a case in its Claude column (`runCell`), words an
older finish with its day ("Finished Nov 15, 3:10 PM": `clockText`), and keeps
the column away where no case has one. That none ever showed points at the
file never being written: the extension's Options now says under its
Workflows toolbar whether its last write reached Home or why not (Chrome
refusing it the E-Court host until that host's install.ps1 is given its id,
the usual cause), with Try again. `test-hearing-sheet.mjs` 14g: a run five
days old on its case's row, with the day.

### The Claude column: the workflow, and a fraction for the lights (2026-11-20)

The owner: "replace the lights with the number out of blank like a fraction"
… "Also the name of the run … of the workflow". `runCell` no longer draws a
segment a step (`cr-bar`, `cr-seg` gone): it gives the workflow's name
(`r.template`, `.cr-name`) over a line of the steps done out of the run's
steps (`stepFraction` in claude-runs.js, pauses not counted; from `step` and
`total` where the run sends no steps) in the run's colour (`.cr-frac`) and
its status (`runLine`, whose running wording is now "Running step 2", since
"Step 2 of 3" beside "1/3" read as two counts). The step-by-step history
stays in the hover. `test-claude-runs.mjs` and `test-hearing-sheet.mjs` 14g
check it.

### The row's columns in the order things happen (2026-11-20)

The owner: "thinking chronologically, the order should go briefing status,
download status/pdf linker status, run status." The Claude column now stands
after the folder's status (`statusCol.after(runCell(…))` in renderHearings):
Mot/Opp/Rep, then where the case folder stands and what PDF-Linker did in
it, then the Claude run. `test-hearing-sheet.mjs` 14g checks the order.

### Show previous (2026-11-20)

The owner: "Add a button for showing previous motions next to the off
calendar button." `#hearings-past` stands right after `#hearings-all`, hidden
where the sheet has no hearing in the last `PAST_DAYS` (60). Pressed
(`hearingsPast`), `hearingItems` appends those hearings, newest first, after
the upcoming ones (off-calendar ones only with Show off calendar, as for the
upcoming), and `renderHearings` sets them under a `.hearing-past-head` heading;
each is matched to its folder and drawn as any other row. `all` and `open`
stay the upcoming ones, so the summary, calendar sync and the E-Court list
are as before. `test-hearing-sheet.mjs` 11b. The owner, after: "Show previous
doesn't seem to do anything": they came under every upcoming hearing, out of
sight on a long list. The press now scrolls the heading into view and lights
it for a moment (`.flash`); Hide previous scrolls back to the section's top.

### "Claude runs going" counts only runs moving now (2026-11-20)

The owner: "It says 16 Claude runs going when actually none are going." The
count took every run the extension had not finished or canceled (`isGoing`:
running, queued, held, paused, failed), and since the extension now sends each
case's most recent run, old failed and stalled ones came with them.
`isGoingNow` (claude-runs.js) counts a run as going only where it is running,
queued or held for a usage reset AND has moved within `STALE_MS` (12 hours);
the summary uses it, and `runsForHearing` ranks by it, so a case's newer
finished run is shown over one failed days ago. A run still saying running
(or queued, or held) but not moved in that time reads "Stalled since …" on its
row (`runState`'s `stale`), with the hover saying to continue or cancel it in
the extension. `test-claude-runs.mjs`; `test-hearing-sheet.mjs` 14g (a failed
and a days-old running run in the file, not counted).

### The case's buttons in the strip; the whole-folder ask removed (2026-11-20)

The owner: "Let's add the home page case buttons ecourt claude run word to the
header when the case folder is open" … "Both pdf mode and text mode". While
the tab in front is a case folder's reader (`activeCaseDir`), the tab strip
carries `#case-strip` after its spacer: eCourt (the hearing's link, or one
filled in), Claude run (`claudeButton`, the workflow menu) and Word
(`wordButton`), each only where it has something to open, as on the case's
hearing row. `updateCaseStrip` reads the folder (`readListing`), finds its
hearing in the sheet (`hearingForPlace`: the next, else the latest) and runs
on every `updateChrome` and window focus. The strip is outside the reader, so
it stands in text and PDF mode alike. `test-case-folders.mjs` 7.

And: "remove the open full case folder precaution, it triggers way to often".
The reader's ask (text-reader.js `askBeforeFolder`: after a session that went
down holding a whole folder, the next file came alone with its key and an
offer to "Read the whole folder") is gone; the whole folder comes every time,
an older build's stored flag is cleared, and the note saying what the last
session stopped in stays. `test-folder-save.mjs`.

### A case's Claude runs: the last week only (2026-11-20)

The owner: "For Claude runs, limit them to those from the last week.
Otherwise it usually refers to an earlier motion in that case."
`runsForHearing` (claude-runs.js) keeps a case's run only where it is going
now (`isGoingNow`) or finished, or last moved, within `RECENT_MS` (7 days).
The extension still sends 90 days; the summary's count is unchanged (it only
counts runs going now). `test-claude-runs.mjs`.

### The Downloads marker only once done (2026-11-20)

The owner: "Change the still in download symbol to only show up after I mark
the item done." The `in-downloads` stripe and `.ci-dl-chip` now need
`hg.mark === "done"` as well as `inDl`: a case still being worked belongs in
Downloads; one done and still there is left to file. Dragging a row onto a
folder works as before, marked or not. `test-hearing-sheet.mjs` 14f.

## Readability (2026-11-24)

The owner asked for ideas to make Home more readable, then: "Do all of them
except 8 ... Also, I think adding a sublte color shift between cases would also
help readability." (Idea 8, moving Case folders below Hearings, was refused:
"when it does I want it visable.")

- **The name gets the room.** At 1200px the fixed status (230px) and Claude
  (150px) columns had cut "Doe v. Globex" to "Doe…". `fitColumns` now
  measures, once per redraw and while the list is on screen, the widest
  `.ci-status-col` and `.ci-run.has` at `max-content` (the list's `measuring`
  class), and sets `--status-w` (110 to 290px) and `--run-w` (96 to 210px) on
  the list, so each is still one column down the list. Off screen it measures
  nothing and clears `hearingsShown`, so the next look draws and measures
  again; the CSS defaults are the old widths. `.ci-case` wraps to two lines
  (`-webkit-line-clamp: 2`) before it is cut; the test checks the clamp, not
  an ellipsis. Under 1300px the main column's right margin drops to 32px.
- **The motion is a tag** (`.ci-motion`) in `.ci-title` beside the name, a
  wrapping flex box, so on a narrow row it drops under the name, aligned with
  it. The case folder's name left the line under the name for the row's hover
  ("Case folder: …"); `.ci-where` is hidden when empty (it keeps a case number
  not in the name, Moved from, Submitted and a run's start). Tests read the
  folder from the hover and pick a row by `.ci-num`, since `.ci-where` may be
  empty.
- **Chips.** Larger (`--fs-meta`), a problem filled solid (missing and late
  red, personal amber), a paper in order outlined; brighter green in dark
  mode. Where a row's chips (two or more) all share one due date it is said
  once after them (`.cc-due-once`), and `--brief-w` counts it (`chipsWide`).
- **Done and in Downloads** keeps the stripe and the icon; the row's amber
  tint is gone, since it made a finished row the loudest on the page.
- **Every other case shaded** (`.alt`, `--c-row-alt`, 3.5% white in dark,
  3.5% slate in light), counted from the top of each day so the first row
  under a heading is always plain. Hover and selection win over it.
- **The summary's counts are filter pills** (`hearingFilter`, in the redraw's
  signature): not downloaded, briefing not filed and Claude runs going lead,
  then to work up (no filter), downloaded and done. A pill clicked again, or
  to work up, clears it; a filter whose count falls to 0 clears itself; an
  empty result offers "Show every hearing". The Claude filter shows hearings
  with a run going now (`runsForHearing` + `isGoingNow`); the count still
  includes runs on no hearing.
- **Day headings** say how far off and how many: `daysAway`/`daysAwayText`
  (hearing-sheet.js; "" for today and tomorrow, which `dayText` names, else
  "in N days", "yesterday", "N days ago"; the band says court days since
  2026-12-30, `dayRelText`), counted over the rows shown. Today
  and tomorrow get an accent bar and colour.
- **Fewer icons.** The folder/calendar icon before each hearing is gone (the
  pill says where the folder stands). An empty sticky note is drawn at
  opacity 0 until the row is hovered or selected (opacity, not visibility, so
  it keeps its place and Playwright can still click it); a note that exists,
  is open or is waiting shows as before.
- **No title bar.** `.home-top` (logo and "PDF Viewer", which PDF+'s shim
  renames) stays in the page for the shim and screen readers but is not
  drawn; the theme and settings buttons moved to `#home-strip-tools` in the
  tab strip, shown only while Home is (`updateChrome`). The strip is lifted
  above Home while the settings menu is open so the menu is not painted over,
  and the menu is `app-region: no-drag` in PDF+.

### "Finished", the time on the hover (2026-11-24)

The owner: "The pdf linker run can just show Finished with the date and time
viewable on hover." `statusText` (case-folders.js) says a finished run as
`Finished` plus what is left to answer (" · 2 held as .LEAK"), no time; its
`title` ("PDF-Linker's last run finished at …") is now the pill's hover on
hearing rows and in Case folders, which used to repeat the pill's words. Every
other state says what it said. `test-case-folders.mjs`, `test-hearing-sheet.mjs`.

### A finished Claude run: "Finished", the time on the hover (2026-11-24)

The owner, after the same for PDF-Linker's status: "Same with the Claude
workflow runs." `runLine` (claude-runs.js) says a finished run as `Finished`,
no time; `runCell`'s hover says "Finished <time or day, time>." in place of
"Last moved …" for it. Every other state (running, held, paused, failed,
stalled, canceled) reads as before. `test-claude-runs.mjs`,
`test-hearing-sheet.mjs` 14g.

### No LEAKS badge while a run is going (2026-11-24)

The owner: "Hide the LEAKS warning while PDF Linker is running (so it doesn't
catch my eye and make me think I need to do something when I don't)."
`showsLeaks` (case-folders.js) gates `leaksChip` on hearing rows and in Case
folders: a LEAKS.xlsx, and a state other than `running` or `starting`. A run
that looks stopped (`stalled`) shows it again, as do finished and ran. The
running pill never carried a LEAKS or .LEAK word, so nothing else changed.
`test-case-folders.mjs`.

### The motion tag: always under the name, whole where it fits (2026-11-24)

The owner: "many of the motion types are getting cut off when they actually
have more room", then "for cases with longer names, the motion type gets sent
down below the case name. Lets just standardize that for everyone." The cut
was `.ci-motion`'s `max-width: 260px`, which shortened "Motion for Summary
Judgment or in the Alternative Summary Adjudication" (424px) even on a 1,365px
line; it is now `max-width: 100%`, so the tag shortens only where the name
column itself is narrower. `.ci-title` is a column (`flex-direction: column`):
the name, then the motion on its own line, on every row. The done ✓ moved out
of `.ci-title` to stand before it in `.ri-name`, so it stays beside the name.
`test-hearing-sheet.mjs` 8 checks the tag is under the name, aligned with it,
and whole.


### A new filing to download (2026-11-24)

The owner: "I want an additional flag when the number of PDFs does not
increase following the posting of the Opposition or Reply that were not
previosly posted on E-Court. The goal being that If I had not previsouly
downlaoded them, I would then do so." And: "If no other hearing is pending,
it should be even broader, so that I can capture other types of later filings
that might affect that hearing."

**When a paper appeared is kept by E-Court Suite**, not Home: Home is not
always open when the hourly refresh finds a paper, and a count taken when Home
next opens may already include a download made in between. Its service
worker's store (`lib/briefing-news.js`, `carryNews`, 3.49.42) stamps a slot's
`seen` when a report shows it filed where the last report of the same hearing
did not, and keeps `docket.adds` ({ at, n, names }) for each rise in the case's
docket count (`computeFiledStatus`' `docket`, with `onlyMotion` from
`singleUpcomingMotion`). A paper on file at the first report gets no `seen`, so
upgrading raises nothing.

**The PDF count over time is kept by Home**: `pdfCountLog` in the places store,
by folder name, a `{ at, count }` each time a hearing's matched folder's count
of `*.pdf` (top level) changes (`logPdfCount`, 45 days, the newest before the
cut kept). `pdfCountAt` reads the count at a posting's moment; a posting from
before Home first logged the folder is left out (the folder was downloaded with
it).

**The rule** (`newPostings`, `newFilingFlag` in hearing-sheet.js;
`newFilingFlags` in app-web.js): postings in time order; posting i wants the
folder to hold, now, its count then plus every PDF posting i and later ones
want. An Opposition or Reply wants one each (both found in one look want two).
Where the hearing is the only motion on calendar, each docket rise is a posting
wanting one PDF however many entries it brought (a brief, a declaration and a
proof of service are three entries the owner may file as one download), the
Opposition or Reply it brought counted once. Other hearings pending, only the
Opposition and Reply count, since another filing may be another motion's. On a
tie the later posting is named the short one. Answered before the tag was ever
shown, the moment is kept (`newFilingSettled`, by case number and date), so a
PDF deleted later does not bring the flag back. Done and off rows are not
flagged.

**Shown, it stays until clicked** (the owner, 2026-12-01: "the new filing
button should open ecourt when clicked, and only then disappear"). A flag once
shown is kept (`newFilingShown` in the places store, by hearing, `{ at, flag }`,
45 days), and a later look that finds it answered by the PDF count shows the
kept flag instead, with the count now and `missing` 0. A click opens the case's
eCourt page (`openEcourt`, the same marked link as the eCourt button, so E-Court
Suite puts it in the case's window), settles the hearing (`newFilingSettled` =
the click) and drops the kept flag. A hearing with no eCourt link: the click
only clears it. A newer posting replaces the kept flag with its own.

**The tag** (`newFilingChip`, `.ci-newfiling-chip`): blue, on the name's line,
"New Opp" / "New Rep" / "New Opp, Rep" / "New filing", its hover listing what
was posted (docket titles where the docket rose) and the PDFs then and now; a
click opens the case in eCourt and clears it. It
is apart from the amber Downloads marker, which shows only once a hearing is
marked done. The summary's **with a new filing to download** filters to them.

**Only a paper that appeared after the folder's first run** (the owner,
2026-12-07). First: "The New Opposition flag should only happen if the new
oppostion appeared more recently than the files already in that cases
folder", landed as a comparison with the folder's newest PDF (#105). Then, the
same day: "Maybe instead base it on when the first run ran. I don't want an
update that there is a new document Dince december 1st when I just downloaded
the documents today (and thus had already seen that new update) that is the
scenario I am concerned with, but better to over warn than under warn." The
newest-PDF comparison is gone: it under-warned (any PDF saved later, and
PDF-Linker's full run, which replaces each PDF with its linked copy, answered
a paper never downloaded). `newFilingFlag` takes `firstRun` and leaves out
every posting no later than it; the count rule stands. `firstRunOf` in
app-web.js reads it: the first "Run started for folder:" line of the folder's
`pdf_linker.log` (`firstRunStart` in case-folders.js, the pattern `lastRunStart`
reads), looked for in the log's first 256 KB, which PDF-Linker opens in append
mode so the first line is the first run's. It is read only for a hearing the
count rule would flag or whose flag is being kept, remembered by folder, and a
hearing answered this way is settled at that time. No log, or no such line:
nothing is left out (over-warn). A flag kept from before this rule
(`newFilingShown`) for a paper that appeared before the first run is dropped
and settled. Residual: a log deleted and started again dates the first run to
the later one, so a paper that appeared between is not flagged. Tests: 6b and
14d2.

Residual: a download made before E-Court Suite first sees the paper (eCourt's
Documents tab is a case page, which reports at once, so only a paper fetched
some other way) is counted in the "then", and the flag stands until dismissed.
Tests: `test-hearing-sheet.mjs` 6b (the rule) and 14d2 (the tag, kept after a
PDF lands, a click opening eCourt and clearing it, not back after a PDF is
removed, the broad case).

**No opposition expected on a minor's compromise** (the owner, 2026-11-25).
A petition to approve a minor's (or a person with a disability's) compromise
is the guardian's request for the court's approval, and nobody is expected to
oppose it. `briefingChips` shows only its Mot chip until an opposition is on
file (`isMinorsCompromise`, which reads the Motion Type letters only, as E-Court
Suite's `isMinorsCompromiseMotion` does). E-Court Suite 3.49.46 sends such an
entry with `opp` and `reply` null in the first place; the check here covers
entries written before that. Once an opposition is filed, both chips return,
so the new-filing flag still sees it.

**No opposition filed, no reply expected** (the owner, 2026-11-26: "If no
opposition is filed, then no reply is expected so it doesn't need to be marked
late or missing"). On every motion, `briefingChips` drops the Rep chip when no
opposition is on file and the reply is unfiled and past its date (missing,
late, a note) or the opposition's date has passed with nothing filed. A reply
not yet due keeps its plain chip, a reply actually filed still shows, and the
Opp chip keeps its own late or missing state. E-Court Suite 3.49.47 sends such
an entry with `reply` null once the opposition's date passes, as its widget
already drops the reply (`oppAbsent`); the check here covers older entries.

## Notes findable again (2026-12-07)

The owner: "add back the ability to add notes to cases". Nothing had been
taken out: the sticky note, its panel and `setHearingNote` were all there and
tested (Playwright clicks an element at opacity 0). But the rule that hides an
empty note (`.ci-note:not(.has):not(.open):not(.waiting)`, three `:not`s)
outranked the rule meant to show it on a hovered, selected or pinned row, so
an empty note was never drawn and nothing on the screen said one could be
added. Two changes:

- The row states are now inside the hiding rule itself
  (`.hearing-row:not(:hover):not(.selected):not(.pinned) .ci-note…`), so an
  empty note shows (0.7, 1 under the pointer) on a row hovered, selected or
  with its buttons kept open.
- The row's labelled buttons carried **Add note** / **Edit note**
  (`.ci-note-btn`) until 2026-12-14, when the owner had it taken out ("the
  new add a note feature seems redundant with the existing note feature"):
  the row's own sticky note is the one way to a note. Do not put a second
  note button on the row.

Tests: `test-hearing-sheet.mjs` part 13 (an empty note not drawn at rest,
drawn under the pointer; the sticky note opens and closes the note; no note
button among the row's buttons).

## Hiding the Claude run buttons (2026-12-12)

The owner: "Add the ability in settings to hide the Claude run buttons."

- Home's settings menu carries **Hide Claude run buttons** / **Show Claude run
  buttons** (`#claude-buttons-toggle`), worded for what a press does, and
  offered only where there are such buttons (PDF+, the desktop app:
  `canAskClaude`). Shown is the default.
- The choice is `localStorage` `pdfplusHideClaudeRun` ("1" hidden, absent
  shown; `claudeHidden`), so every PDF+ window reads the same one and a
  window hears another's press over the `storage` event.
- Every place that draws the button asks `showClaudeButton()`, not
  `canAskClaude()`: a hearing's row on Home, and the case window's strip
  (`updateCaseStrip`). A new place that draws one asks the same.
- ~~The Claude column and the "Claude runs going" pill stay.~~ Reversed the
  next day, below: they go with the buttons.

Tests: `test-hearing-sheet.mjs` part 14e (the menu's item and its two
wordings, the buttons off every hearing and still off at the next look, back
on a second press, no item in a browser).

## Keyboard shortcuts for the hearings (2026-12-13)

The owner, of hotkeys to "jump to the next hearing, open its E-Court page, or
open its folder without the mouse": "yes, but keep mouse options too, and make
it a setting I can turn off."

- One hearing is **held** (`heldHearing`, by `noteKey`; `.kb-cursor`, a ring
  on its row, kept across redraws; `holdHearing`). **N** holds the next
  hearing still to work (`hearingToWork`: today or later, neither done nor
  off, round again from the top after the last), **J**/**↓** and **K**/**↑**
  the row below or above, a click the row clicked. **E** opens its eCourt
  page, **O** or **Enter** its case folder; **Esc** lets go. With none held, E
  and O take the next hearing still to work; Enter does nothing (a stray Enter
  must not open a case).
- A key runs the code its button runs: E is `openEcourt(hg)` (so the page
  opens in a Chrome window, the case's own: `caseWindowUrl`), O is the row's
  `openIt` (`row.__open`: the case folder in a window of its own, or
  `locateCase` where there is none). Nothing is opened a second way.
- Which key means what is pure, in `hearing-sheet.js` (`homeKeyAction`,
  `HOME_KEYS` for the help and the settings item's hover). It answers nothing
  for a key with Ctrl, Alt or the Windows key (Ctrl+O and Ctrl+N are the
  shell's), a key typed into a field, Enter on a button that is not a hearing
  (that button's own press), or an arrow pressed outside the Hearings list.
  The handler in `app-web.js` also stands down with a tab in front of Home or
  a dialog open. No key marks a hearing done or off: those write the sheet.
- **Turn keyboard shortcuts off / on** in Home's settings menu
  (`#home-keys-toggle`), `localStorage` `pdfplusHomeKeysOff` ("1" off, absent
  on; `homeKeysOn`), heard by the other PDF+ windows over `storage`. On is the
  default. Off, nothing is held (a click included), no key is taken, and the
  buttons' hovers do not name a key.
- No mouse path changed: every button is where it was.

Tests: `test-hearing-sheet.mjs` part 6 (the keys, the next hearing to work)
and part 10b (each key on Home, a field, the setting off and on).

## Find case: any case by number or party name, on Ctrl+K (2026-12-13)

The owner approved "Quick case switcher. A search box (Ctrl+K) that jumps to
any case by number or party name."

- **Find case** in the tab strip (`#case-switch`), or **Ctrl+K** from Home or
  from a document (`caseSwitchKey`, wired into each tab's frame and split
  beside `newWindowKey`), opens a box (`openCaseSwitch`, a modal `<dialog>`,
  so Home's own keys stand down under it). Ctrl+K again or Esc closes it.
- **What is searched** (`caseSwitchEntries`, from what the last draw of Home
  read, `switchData`): every hearing on the sheet, whether Home lists it now
  or not (off calendar, past, behind a filter pill), and every case folder
  Home knows (opened here, in Downloads, on the Folders list) that no listed
  hearing stands on. A hearing's own folder is searched by its name with it.
  The box asks Home for a fresh draw as it opens, and waits for the first one
  in a window that has not drawn Home yet.
- **The search is pure**, `caseSearch` in `hearing-sheet.js`: every word typed
  must fit the case, in any order, capitals and accents aside; a number's
  dashes and spaces are ignored. Best fit first (the start of the case
  number, inside it, the start of a word of the name, of the folder's name,
  inside either, the start of a word of the motion), equal fits as Home lists
  them: hearings to come soonest first, off calendar after, then the past
  latest first, then folders by name. Twelve results. No fuzzy matching.
- **Enter or a click goes to the hearing on Home** (`showHearingRow`): Home is
  brought in front, the row is held as a click holds it (`holdHearing`),
  scrolled to the middle and lit for a moment (`.switch-hit`). A row the list
  hides is shown first: the filter pill is cleared, and Show off calendar or
  Show previous is switched on for a hearing that needs it. From there Home's
  keys act on it (E, O).
- **Ctrl+Enter, or the result's Folder button, opens the case folder** through
  the row's own `openIt` (`row.__open`), and the result's eCourt button is
  `openEcourt`: nothing is opened a second way. A hearing further back than
  Show previous reaches (`PAST_DAYS`) has no row; its folder is opened where
  `findPlace` finds one, and a toast says which. A folder with no hearing has
  only itself to open (Enter too).
- **Ctrl+K is one of Home's keys** (`HOME_KEYS`): off with Turn keyboard
  shortcuts off, when the strip button no longer names it. The button always
  works. In the text reader K alone strikes a selection; Ctrl+K was free.

Tests: `test-hearing-sheet.mjs` part 6 (`caseSearch`) and part 10c (the box
on Home: the key, the strip button, Enter, Ctrl+Enter, a hidden hearing
shown, the result's buttons, the setting off).

## Due dates worked out on Home, and papers filed late (2026-12-13)

The owner approved "compute the opposition and reply deadlines from the hearing
date … then flag late papers on Home", adding: "look at e-court repo. It
already does some of that." It does nearly all of it: the chips, their due
dates and their late and missing colours above are E-Court Suite's own answer
(`briefingSummary`). Two things were left.

- **A hearing the extension has not reported** showed a dash. It now shows the
  dates alone, worked out from the row's Date and Motion Type
  (`viewer/deadlines.js`, `computedBriefings`; `computedBriefingsFor` in
  hearing-sheet.js leaves out a row off calendar or done). The entries have the
  briefing file's shape with `computed: true`, every paper "pending", so
  `briefingChips` and `briefingCell` draw them as they draw the rest: no mark,
  `.ci-brief.computed` dotted and quieter, never stale, the hover naming the
  rule and saying nothing is known of what is on file. They need no briefing
  file. A reported entry always wins (`briefShown` in app-web.js), and only
  reported entries feed the counts, the ⚠ N motions badge and the new-filing
  flag (`briefingsOf`).
- `deadlines.js` is a PORT of E-Court Suite's `lib/deadlines.js` (court days,
  judicial holidays, the § 1005(b), § 437c and § 1170.7 schedules,
  `classifyMotion`) and of `computeDueDatesFor`'s choice among them. KEEP IN
  SYNC with it. `test-deadlines.mjs` pins dates that engine gave, and, where
  the E-Court repo is checked out beside this one, compares every court day of
  four years.
- **Electronic service's two court days end by themselves** (owner,
  2026-12-15). Assem. Bill No. 540 (Stats. 2026, ch. 263) takes them out of
  Code Civ. Proc. § 1010.6(a)(3) and excludes electronic service in
  §§ 1005(b) and 437c(a)(2), in effect January 1, 2027, with no transition
  clause. `back` in `deadlines.js` (E-Court Suite's `eBack`) decides by the
  day of SERVICE, never today's date: the last day to serve with nothing
  added, where it is in 2027, is the date; where it is in 2026 the two court
  days come off. So a hearing shows the same date whenever it is looked at,
  and nothing is switched. `scheduleFor` says which in `eExt`, and the hover's
  rule words follow it (`ruleWords`). Unsettled, and resolved here toward the
  later date: a hearing in the last days of January 2027 whose last day is
  among the year's first court days could also have been e-served in the last
  two court days of 2026, which the old rule would call short.
- **Which rows get dates** (`isBriefedMotion`): one that leads with Motion,
  Demurrer, Application, Joinder or an abbreviation (MSJ, MTC, …), "Hearing on"
  before it or not; several on one row are split at ";" and share an entry
  where their dates agree. In doubt, none, and the dash stays: a conference,
  trial or OSC; ex parte; in limine; new trial, JNOV and vacating the judgment
  (no hearing-keyed schedule); a petition (a motion in a case with a complaint,
  the pleading in one without, which the sheet cannot tell apart; so a minor's
  compromise gets none either). The sheet has no case type, so an unlawful
  detainer is known only by "UD" in its case number (`UD_CASE_RE`).
- **Late papers.** `briefingChips` adds how late to a late chip's hover
  (`courtDaysLate`, `lateBy`), and the summary has a **with a paper filed
  late** pill and filter (`hasLatePaper`, `briefingLate`, filter key `late`):
  a Mot, Opp or Rep chip in the "late" state. "Not filed" keeps its own pill;
  amber "personal" is not counted.

Tests: `test-deadlines.mjs`; `test-hearing-sheet.mjs` 14c (the worked-out
chips on an unreported row, the late pill, its filter).

## Time per case (2026-12-13)

The owner, of a time-per-matter log kept silently: "yes. And display how long
it took after I mark finished." And then: "Track time spent using text mode
separately. I want both a total number and time without counting text mode".

`viewer/case-time.js` holds the rules; `pwa/app-web.js` ("Home: time per
case") does the looking. Every PDF+ window looks each 15 seconds
(`caseTimeTick`) and credits the time since its last look to the case folder
its front tab reads (`activeCaseDir`), by the folder's name and the local
day, where `shouldCount` says the case is being worked:

- the window is the PDF+ window used last (`pdfplusCaseTimeFront` in
  localStorage, claimed on a focus event and by any look that finds
  `document.hasFocus()`, since the focus may be in a tab's frame). Home used
  after a case window stops that case's clock;
- it is not minimized, the screen is not locked, and a key or the mouse was
  touched in ANY program in the last five minutes. The desktop app answers
  that (`pdfplusNative.activity`, main.js `pdfplus:activity`:
  `powerMonitor.getSystemIdleTime`). The page's own focus was not used as the
  test: the papers are read in PDF+ and the ruling is typed in Word, which
  would have left most of a case's time out. In a browser, or under a desktop
  shell older than the bridge call (App files from a checkout), the window
  must have the focus instead.

A late look (a covered window's timers are held back, the computer slept)
credits two minutes at most. Only the window used last writes, so two
windows never write the log at once.

Text mode apart: the reader says whether it is in PDF mode
(`__textReaderSource().pdfMode`), and a look made while it shows the text
adds to the day's `text` seconds as well as its total. The time without text
mode is the total less that; side by side (the text with its PDF beside it)
is text mode.

The log is `pdfplusCaseTime` in localStorage, shared by every PDF+ window,
never in a case folder and never sent anywhere; a case not touched in 400
days is dropped. It is by FOLDER, so two hearings matched to one folder say
the same time, and time after Done is added.

Nothing shows until a hearing is marked done (in PDF+ or in Excel): its row's
second line then ends "Took 2 h 15 min · 1 h 5 min without text mode"
(the second figure left out where it equals the total: the owner,
2026-12-14, "If the time without text mode is the same as the totaal time,
don't include the separate without text mode time")
(`tookText`, `.ci-took`), each day on the hover; under a minute logged says
nothing. The Downloads marker on a done row is untouched. Home's settings
menu has "Turn off case timing" (`pdfplusCaseTimeOff`): off, nothing is
logged or shown, and what was logged is kept.

## Time per motion from its Claude runs (2026-12-22)

The owner: "if there were any claude runs on that case, the time spent on it
is caluclated as the time between the first claude run and when it was
marked done. When multiple motions overlap in that time, reduce the
estimated time spent on each accordingly, such that I cannot work more than
9 hours a day on the aggregate of all motions."

`viewer/motion-time.js` holds the rules; `pwa/app-web.js` ("Home: time per
motion", `motionTimes`) feeds it on every render of the list.

- **What Home notes** (`pdfplusMotionSpans` in localStorage, by
  `hearingKey`: case number, hearing day, motion). `Claude Run Status.json`
  carries only a case's latest run once a day has passed, and the sheet's
  green says done but not when, so each look notes the runs it sees for a
  hearing (`runsOfHearing`, id and `startedAt`) and when it turned done: the
  moment Done is pressed (`motionMarkDone`), a no-date case's own done time,
  else the first look finding it done after one finding it open (green put
  on in Excel: as late as Home's next look). A hearing first seen already
  done has no done time and keeps the folder's logged figure, so hearings
  done before this change are unchanged. Not done again drops the time.
- **Whose run** (`firstRuns`). Runs match a hearing by case, so two motions
  in a case see each other's: a run is the motion's of its case finished
  first after the run started; two still open share it.
- **The share** (`allocate`). Each motion lies from its first run to Done (a
  listed, on-calendar one not yet done: to now, so it takes its share of
  the overlap). Where k are open at once each gets 1/k. Each local day is
  then held to 9 hours: the day's logged time in case folders with no such
  motion comes off first, and the motions' shares are scaled to what is
  left. Nights and weekends are not left out (not asked): a motion open
  over a night counts up to the cap on each day.
- **The row** says "Took 17 h" (no text-mode figure, which the span has no
  reading of); the hover gives the first run and Done, each day, why it was
  cut, and the folder's logged time. Weeks ahead learns the motion's own
  figure (`whole` in `learn`, not divided among the folder's hearings).
  Case timing off shows neither.

## Weeks ahead (`viewer/workload.js`, `renderWeeksAhead`)

The owner (2026-12-13) asked for a weekly workload view: the upcoming weeks'
hearings weighted by the logged time per motion type, to spot heavy days
early. It is a panel under Calendar changes (`#weeks-ahead`): four weeks,
Monday to Friday (from the coming Monday on a weekend), a cell a day with
the time its hearings still to work are expected to take, a bar against the
heaviest day shown, and the week's total. A click on a day scrolls the list
to that day's heading (`.hearing-day[data-day]`). Its heading shuts it
(`pdfplusWorkloadShut`); shut, the heading still names the heavy days.

Rules over the sheet and the time log, no model:

- **A sample** is a hearing marked done whose case folder has five minutes
  or more in the time log: its motion type and the folder's minutes. Home
  sees a done hearing's folder only while the hearing is listed, so samples
  are kept in localStorage (`pdfplusWorkload`, keyed folder | hearing day),
  written again while the folder's time grows and dropped 400 days after the
  hearing (`learn`). Two done hearings in one folder share its time evenly.
  With case timing off nothing is learnt; what was learnt still weighs.
- **A motion's type** is `motionTag`'s short tag, a cell naming several
  motions ("; " between them) one tag each, its minutes shared evenly
  (`tagsOf`).
- **A type weighs the median** of its samples, so one long matter does not
  move it; a type with no sample weighs the median of every motion, and the
  day's figure carries a "~" (`rates`, `estimate`). The total time is used,
  text mode included. With no sample at all the cells count hearings.
- **Done and off-calendar hearings weigh nothing**; a day already past is
  shown dimmed for the week's shape.
- **Heavy** (`weeksAhead`): the day weighs more than a usual day's logged
  work, the median of the log's days with 30 minutes or more across every
  case, once there are five (`usualDay`). Before that, 1.5 times the median
  hearing day ahead; with no time at all, 1.5 times the median count and two
  hearings more. Fewer than three days ahead are too few to call one heavy
  by comparison. The cell's hover says each type's count, time and how many
  samples it rests on, and why the day is heavy (`dayTitle`); the line under
  the weeks says what the figures rest on (`basisText`).

The estimate is of time logged in PDF+ with the folder open, as the time log
counts it, and is in the same unit as the usual day it is held against.
Tests: `test-workload.mjs`, and the browser part of `test-hearing-sheet.mjs`.

Tests: `test-case-time.mjs` (the rules), `test-case-folders.mjs` part 7 (a
case window's looks, idle, minimized, off, PDF mode, Home in front),
`test-hearing-sheet.mjs` (the done row, the settings item), `test-desktop.mjs`
part 5 (the bridge).

## The other motions set in a case (2026-12-13)

The owner: "Pending motions in a case. Show other motions set in the same case
beyond the 7-day window, so you know the context before you start." This is
not the Claude runs, which stay the last 7 days' only; it is what eCourt has
on calendar.

- E-Court Suite 3.49.53+ reads them off the case's Hearings tab whenever it
  works a hearing's briefing out (its `caseMotionsFor`: future, Scheduled,
  the hearings it works up, folded as the case page folds them, at most 12)
  and writes them on the hearing's entry in the briefing file as
  `otherMotions`: [{ caption, day, iso }], the entry's own day left out (the
  same day's motions are the row's own, "⚠ N motions"). Absent where the tab
  was not read, [] where it shows none. The format changes only in step with
  E-Court Suite's `briefingSummary`.
- `otherMotions(entries, today)` (hearing-sheet.js) takes a row's entries
  (`briefingsOf`) and gives the motions from today on, once each, soonest
  first; `otherMotionsChip` words them: one is named on the chip ("Also set:
  Motion to Seal 1/12/27", cut where long), several are counted ("Also set: 2
  motions") and listed on the hover with their dates.
- Home draws the chip by the case name (`.ci-also-chip`, neutral: it is
  context, not a warning), only on a row neither done nor off calendar. A
  hearing E-Court Suite has not reported (the dates PDF+ works out itself)
  has none: PDF+ cannot see eCourt.
- Not included: hearings E-Court Suite does not work up (conferences, trials,
  ex parte applications, the options page's exclusion terms).

## Ruling history per case (2026-12-13, removed 2026-12-18)

A hearing's ruling, typed in a panel under its row and kept by case in
localStorage (`viewer/rulings.js`, `pdfplusRulings`), with a "2 rulings" chip
on a case that came back. The owner cut the row's Ruling button on
2026-12-14 ("I don't like the Ruling button, lets cut that") and the whole
feature on 2026-12-18: "Cut the ruling feature. I don't need it and it just
makes more work for me." The module, its panel, chip, row text and tests are
gone, and marking a hearing Done asks for nothing. Rulings already typed stay
in localStorage, unread. Do not add a ruling record back on Home.

**A hearing's page notes** (the owner, 2026-12-13). The notes pinned to pages
in the reader are listed under the hearing's own note, with a count beside
the sticky note (`pageNotesOf`, `.ci-pins`): see `Design Notes/Page notes.md`.

### The run status goes too (2026-12-13)

The owner: "The hide claude runs button should also hide the run status."

- The item now reads **Hide Claude runs** / **Show Claude runs** and is
  offered everywhere (a browser has no buttons, but it shows the status).
- Hidden, `hv.runs` is null, so everything drawn from it goes: each row's
  Claude column (`runCell`, `has-runs`), the "Claude runs going" pill and its
  filter (a filter standing on it is dropped). The file is still read
  (`runsSeen`), since the eCourt link names the case's run chats
  (`caseWindowUrl`) and the button's workflow menu comes from it.

Tests: `test-hearing-sheet.mjs` part 14g (no column, no run in a row, no
pill; still so at the next look; back on Show).

## Workup Search's button (`addWorkupButton`; desktop/main.js, "Workup Search")

The owner (2026-12-17): "where there exists a workup search tentative for that
case add a button for it in PDF+ on that case hearing page". A hearing's tools
(and a case window's strip) get a **Workup** button, right after eCourt, where
one or more workups in the owner's Workup Search (repo `workup-search`: app.py
on localhost:54321, its index in `%USERPROFILE%\WorkupSearch\workups_index.db`)
carry the case number; `Workup (n)` where there are several. The page has no
network, so the count is asked of the desktop program (`pdfplus:workup-count`):
the server's own `/search` where it answers `/ping` (as E-Court Suite's
Workups button counts), else the index file read-only through `node:sqlite`
(the case number in a document's text or file name, the Summaries folder left
out, as app.py leaves it out). Checked: Electron 45's Node opens it. A count is
asked once a case per ten minutes (`workupSeen`). The click
(`pdfplus:workup-open`) opens `http://localhost:54321/?q=<case>` in the
default browser, starting `pythonw app.py` from `%USERPROFILE%\Apps\Workup
Search` first if the server is not answering (never `Workup Search.bat`, which
kills every pythonw.exe, PDF-Linker's run included). Only the case number goes,
and only to localhost. The web app has no button. Reading "tentative" as any
workup that names the case: Workup Search indexes the workups, and nothing
there marks a document as a tentative.

Test: `test-workup-button.mjs`.

## The hearing list reworked to the owner's spec (2026-12-18)

The owner sent a written spec ("PDF+ Home hearing list change spec", against
4fe40de). It replaces four earlier decisions, which the spec named: buttons on
every case not done (12/4), the motion under the name (11/24), due dates
under Mot/Opp/Rep labels (11/20) and the small-caps day heading (11/24).

**Which cases open** (`readiness`, `openHearings` in `viewer/hearing-sheet.js`).
A case is *ready* when its opposition is in, or its posting window (two court
days after the due date, `POSTING_DAYS`) has closed with none, and the reply
is in or its window has closed too; *reply* when only the reply can still come;
*waiting* when the opposition can still come. Only reported briefing is read
for "in"; a computed one ("~") is only ever *waiting* or past its window.
Buttons open on the first three ready cases (`OPEN_MIN`), taking every
ready case of the first day that has one, then later days' until three are
open;
reply cases open on every day up to that one; with fewer than three ready,
reply cases fill to three. With a filter on, the rule runs over the matches
only. A case done, off calendar or past opens only on a click. The
first ready case's Open case folder is the filled one (`.ht-open.filled`);
a closed row shows a small folder button on hover or focus
(`.ci-quick-open`), and a double-click still opens the folder.

**Motions with no briefing expected** (`noBriefingExpected`). A minor's
compromise (`isMinorsCompromise`) and any motion type holding one of the
phrases in the settings menu's *Motions with no briefing expected…*
(localStorage `pdfplusNoBriefing`, one phrase a line, empty allowed;
default "payment rights", "structured settlement", "good faith") is
ready once the motion is in, its Opp and Rep show "–" unless an opposition is
on file, and `briefingMissing` does not count them.

**The row** is one grid line under a header row (`.hearing-cols`), with
`--hcols` set in JS from which columns the list has: note 24px, case number
118px (Plex Mono; a click copies it, "Copied X."), case (min 180px; at most
two tags then "+N", LEAKS and a new filing always shown, "Waiting on reply"
and "Check eCourt" neutral tags), motion in full, wrapping (min 140px), Mot,
Opp, Rep 62px each, status, Claude. `.ri-name` is `display: contents` so it
still holds the number and the name for code and tests that read it. Below
960px *of the Hearings section* (a container query, not the window: the
Folders list takes its share) the header goes and the motion returns under
the name; below 560px the row wraps as before. A 1200px window with the
Folders list beside it is stacked; the full table needs about 860px, 950px
with the Claude column.

**Briefing cells** (`briefingCell`): each the DUE date with a mark, a thin
space between (✓ and ✗ are wide; the cell is 62px): "✓ 12/8" green, no box;
"12/8" not due; "? 12/8" dashed; "! 12/8" or "✗ 12/8" solid red; "! 12/8"
solid amber; "~12/8" worked out by PDF+; "–" none expected. A note over the
list says "~ dates are calculated; eCourt has not been checked for N
hearings." An OSC's chips and the default-conflict chip keep their look, with
their date, across the three columns (`.ci-brief-wide`). The "due once"
date after the chips is gone. Two motions the same day: a tag line
(`.ci-brief-tag`) and three cells a motion.

**The button bar**: Open case folder (or Find its folder…, same width),
eCourt (or an empty slot the same width), Claude run, Word, Log to share,
Workup (fills a slot drawn with the bar, so it never moves Done), line
controls, Take over, then Done and Off/On calendar (same width) at the right
end. The bar starts at the case number's left edge.

**Days.** Bands read "Monday, December 21 · in 1 court day · 1 of 3 done ·
1 waiting on reply" (zero parts left out; the count is of court days since
2026-12-30, the owner: "it should show how many court days out a case is",
`dayRelText`, the calendar days on its hover; a day past, a date the court is
closed on, or one over three years off is said in calendar days) and stick to the top while their day
scrolls. A day with every case done folds ("… · all 2 done"), unless a case
has a new filing, LEAKS, an open note, or its folder still in
Downloads; a click, Enter or Space opens it (`unfoldedDays`). Find case,
Weeks ahead and the keys open a folded day first. With the Done filter on
nothing folds. Three or more court days with no hearing between two days
get a line ("No hearings listed December 23 to January 8 · 11 court days",
`courtDayGap`), hidden while a filter is on; its hover gives E-Court Suite's
last refresh.

**The goal line** (`#hearings-goal`, `goalDay`, `goalText`): the goal is
three court days ahead (`GOAL_COURT_DAYS`); the line says what day is being
worked and how many cases remain to reach the goal, with hours only where
Weeks ahead has logged time for every motion type in them. The goal day's
band carries a "Goal" label.

**Keys**: N holds the next ready case (else the next not done); E and O with
nothing held take the first ready case; J and K step over folded days; a held
case shows its buttons. No key marks done or off calendar.

**Type and colour** (Hearings section only): title 20px semibold, content
14px, headers, tags and second lines 12px; light `--c-text-3` #4a6780; dark
day band #22364a; dark tool button borders #3d5269 (`--c-tool-line`).

Readings of mine the owner has not confirmed: the "Waiting on opposition" tag
is left out (a waiting case simply stays closed); the two-tag limit counts
every tag but LEAKS and the new-filing flag; tool buttons are 12px; the spec's
three steps went in one pull request, not three branches. Tests:
`test-hearing-sheet.mjs` part 6a (the rule, the goal line, the gap) and the
browser parts; `test-workup-button.mjs` opens Hooli's buttons with a click.
- The owner, 2026-12-18: "move the check for updates button to the top so I
  don't have to scroll down looking for it" (with the Folders sidebar hidden
  most of the time, its foot sat under the hearings). `#home-updates`, at the
  top of Home's work area above the hearings, holds `.pdfplus-about` (version,
  Check for updates, App files) in one slim line; a release found opens its
  card under it. The shim puts it there, and `footAbout` moves it there from
  `#home-foot` or wherever an older shim put it. How Home's lists work stays in
  `#home-foot`.
- The same day the line cost the hearing list about 50px, and the owner:
  "change check for updates into a [simple] icon next to the dark/light mode
  button, and move all the appfiles stuff back down to the bottom". Check for
  updates is an icon (`#strip-updates`, download icon) just before the theme
  button in Home's strip tools; it presses the shim's own `.pa-check`, its
  hover gives the version, and what the check says (`.pa-status`) comes as a
  toast. The shim's box (version, app files) stands in `#home-foot` again,
  its own link and status hidden there. While a release found shows its card
  (`.pa-update`), `footAbout` moves the whole box up to `#home-updates`,
  where only the card shows, and back to the foot when it closes: the box is
  moved whole, never taken apart, since the shim finds its parts inside it.
  desktop/shim.js is unchanged (it still puts the box in `#home-updates`;
  `footAbout` takes it down).
- 2026-12-21: the card showed at Home's top left, across the window from the
  icon, and the owner: "it should be closer to the button i just clicked".
  `#home-updates` is now a fixed popup (z-index 85, 440px wide) that
  `placeUpdates` sets under `#strip-updates`, right edges lined up, again on
  a resize. Esc or a mousedown outside it adds `.dismissed` (hidden, the box
  left in place), except while `.pa-get` is disabled (downloading,
  installing) or counts down to the restart (`updatesBusy`), since the card
  holds its Cancel; the icon then shows the card again rather than checking.

## "Not downloaded" opens eCourt (2026-12-18)

- The owner: "Click on not downloaded should open e-court without having to
  open the case buttons first". A row's status tag reading **Not downloaded**
  (no case folder, no folder status, not marked done or off, and an eCourt
  link) is a button of its own (`ci-status-link`): a click, or Enter or Space,
  runs `openEcourt` (the case's window, as the eCourt button does) and stops
  there, so the row is neither selected nor its buttons opened, and a double
  click does not open Find its folder. The case NAME keeps the 2026-11-18
  rule above (a click selects, a double click looks for the folder); only the
  tag goes to eCourt. Zip in Downloads and Files in Downloads are left as they
  were: the case is downloaded there, only not extracted. Test:
  `test-not-downloaded-ecourt.mjs`.
- The owner, 2026-12-19: "When I open ecourt with the not downloaded button it
  should automatically trigger the e-court documents button". The tag's link
  carries `&docs=1` in the case-window mark (`caseWindowUrl(…, { docs: true })`;
  the eCourt button's link does not). E-Court Suite's case-window background
  notes the tab, and the first case page it shows with the Documents button
  presses it once, 1.5 s after load, within ten minutes (room for a sign-in).
  That press only opens: where every relevant paper is already open it closes
  nothing (`openOnly`). Needs E-Court Suite 3.49.57 or later.
- The owner, 2026-12-23: "it should open to the documents tab". E-Court Suite
  (3.49.67) sends a `&docs=1` link to the case's Documents tab (`documentsTab`,
  formId 279) as it takes the mark off; the link PDF+ writes did not change.

## Follow-up to the hearing list rework (2026-12-18)

The owner's follow-up spec to the rework above, five fixes; the open rule,
the row and the colours stay as they were.

**The header.** The goal line (`#hearings-goal`) was a flex item beside the
title taking the free space, so `.case-head-btns` shrank: at 1200 and 1400px
with the Folders list open and all three buttons showing, "Refresh from
eCourt", "Hide off calendar" and "Show previous" wrapped to two lines and
spilled out of their 28px boxes, and the goal line was cut with an ellipsis.
The head now wraps (`flex-wrap`), the buttons are `flex: none` at the right
with `white-space: nowrap`, and the goal line is `order: 3; flex: 1 0 100%`,
a row of its own under the title that wraps whole rather than being cut.

**Panels folded to one line.** Weeks ahead now starts folded: `loadShut()`
reads folded unless `pdfplusWorkloadShut` is "0", and its heading stores "0"
on opening and "1" on folding (removing the key, as it did, would fold it
again under the new default). Its folded line is unchanged ("No heavy day",
or the heavy days with the amber dot). Calendar changes gained the same kind
of heading button (`.cal-toggle`, `aria-expanded`; Clear stays a sibling
button, never inside it), kept in `pdfplusCalendarShut` read the same way
(`calShut`) and part of `renderHearings`' signature. Folded, the line reads
"Calendar changes · N changes · from eCourt, 9:05 AM", N counting only what
the fold hides. What needs a decision never folds: hearings to check
(`kind: "held"`), changes waiting to be written and changes refused stay
listed under the line; with only those there is no fold control. At 1400 by
900 with test data the list now starts about 260px down with no calendar
change, 311px with the folded Calendar changes line (511px before).

**Find case as a search field** (`#case-switch`, `index.html`, app-web.css
"Find case as a search field"). Still the button that opens the search
dialog, its id, hover text and handler kept, now with `aria-label` "Find a
case" so the hint is not read as its name. While Home is in front
(`body.home-front`, set in `updateChrome` beside `#home-strip-tools`) in a
window 1000px or wider it is drawn as a field: 220 by 28px, 1px
`--c-border-strong`, `--c-card`, the search icon, "Find a case" in
`--c-text-3` and "Ctrl+K" (11px) at the right end. The hint is hidden in
`caseSwitchTitle` with the key, where the hover text drops it. With a
document in front, or narrower, it is the icon and "Find case" again. The
strip lines its buttons up at the bottom and `.strip-btn` has 3px under it,
so the 28px field has 4px under it to share the 30px buttons' middle.

**Filters drawn as tabs** (`.hs-pill`, edited in place, not overridden):
plain text 32px high on one shared 1px `--c-border-strong` line (the
summary's bottom border), 18px apart; the selected one alone has the 2px
`--c-accent` underline and semibold `--c-text`. The `.hs-warn`/`.hs-claude`
rules no longer set a border colour, which had left a faint underline on
filters not selected. Dots as before. The label leads and the count follows
in `--c-text-3` (`.hs-n`): "Not downloaded 3", "Briefing not filed 1",
"Filed late 1", "New filing to download 2", "Claude runs going 1", "To work
up 4", "Downloaded 3", "Done 1". Wrapped, the shared line runs under the
last line only.

**Ready to work up** (filter `ready`, `.hs-ready`, green dot; the owner,
same day: "Add a filter for cases that are completly ready to work up, all
antiicapted briefs have been filed"), between Claude runs going and To work
up: a hearing not marked, from today on, whose `readiness` is "ready" with
`check` false AND which has briefing E-Court Suite reported
(`briefingsOf`). So a case ready only on dates PDF+ worked out (Check
eCourt) is left out, and so is one with no report at all (`readiness` of no
entries is "ready"). A reported opposition or reply whose posting window
passed with none still counts, since nothing more is coming; that is my
reading of "all anticipated briefs", not confirmed.

**The open rule in the guide** was described wrongly (every ready case of
the last day reached); the code takes every ready case of the first day
that has one, then later days' until three are open. The text was fixed;
`openHearings` was not changed.

Tests (`test-hearing-sheet.mjs`): the header at 1200 and 1400px with all
three buttons (no button's scrollHeight over its clientHeight, the goal
line's scrollWidth not over its clientWidth); Weeks ahead starts folded,
opens on a click and is open after a reload; Calendar changes starts folded
and, folded, still shows a hearing to check but not an added one; the field,
its wording, its middle on Case folder's, the plain button below 1000px, and
the Ctrl+K hint gone with the keys.

## An OSC re default judgment is ready only with default entered (2026-12-18)

The owner: "If default is not entered a default judgment is not ready to
work up", and "if it is answered it can come off calendar". `readiness`
returns state "default" for an OSC entry whose `osc.state` is "warn" (a
named defendant's default not entered) or "answered" (E-Court Suite
3.49.55+: a defendant not in default has an Answer or General Denial on the
docket on or after the operative complaint; `answered: true`). Such a
hearing is never opened by the rule, is not counted by Ready to work up, and
the goal line counts it "waiting on default". Its row carries a neutral tag,
"Default not entered" or "Answered: can come off calendar"; the briefing
chip of an answered one reads "Answered" in red. Nothing is marked off
calendar by itself: the row's Off calendar button does that, since it writes
the sheet. "note" (only Does left) still counts as entered. An OSC E-Court
Suite has not reported is left as it was (ready, no dates): whether default
was entered is not known there.


## Cases with no hearing date, added by number (2026-12-18)

The owner: "Add the ability to add a case by case number, these are for when
tings don't have ahearing date, usually a minor's compromise application or
good faith settlement application. It should then pull the case info from
ecourt by searching for that case number."

- **Add case…** (Hearings head, `addUndatedDialog`) takes the case number,
  what it waits on (Minor's compromise, Good faith settlement, Other) and an
  optional eCourt address. The list is kept on this computer
  (`localStorage` `pdfplusUndatedCases`, `viewer/undated-cases.js`), not in
  the hearings sheet: a row there with no date takes the date above it.
- **E-Court Suite looks it up.** `writeSheetHearings` adds the list to
  `PDF+ Hearings Sheet.json` as `cases` (`casesForFile`: not done; `caseId`
  where a pasted link gives one); with no sheet read, the file's own
  hearings stand. Add case then opens `LOOKUP_URL`
  (`https://civil.lacourt.org/#lac-lookup-cases`), whose tab E-Court Suite
  uses to read only these cases and closes; its hourly refresh reads each
  again every 3 hours. It finds the case by a known id, else eCourt's own
  search, and writes into `E-Court Briefing Status.json` `cases`: the name,
  the latest petition or application of the kind, any opposition or
  objection since and a reply after that, a hearing set, and the latest five
  filings (`lookupCase` in E-Court's `lib/case-status.js`).
- **No hearing date** (`#undated`, above the hearings since 2026-12-21, `renderUndated`,
  `caseView`): each case's number, name, kind and papers; a hearing eCourt
  has set since in amber; the latest filings on hover. eCourt, Link eCourt
  page (where the search did not find it, or before any answer), Done (to
  the foot, no longer looked up) and Remove. The ⟳ eCourt button (Look up again until 2026-12-21, the owner: "a refresh symbol with an ecourt label") asks at once.
- **Not known yet:** eCourt's search page was never seen from here, so the
  search is found on the page (`caseSearchFields`: a field named or
  labelled for the case number, else a search form) and its answer read for
  a case link naming the number. Where it finds nothing the console says
  what it tried (`[LACourt] case lookup`), and a pasted link always works.
  The case's folder is not matched to these rows.

- **Any eCourt address is taken** (the owner, 2026-12-21: a case page's
  address was refused, "but it is a cases page"; "the caseid= in the url is
  not the case number, it is some other number"). `ecourtLink` takes any
  address on lacourt.org; only the `…/ecourt/ecms/case?id=<n>` form gives an
  id here (`caseIdOfLink`), and any other goes to E-Court Suite whole as
  `url`, which fetches it and reads the case's id off the page (3.49.58).
  The owner's address bar shows `…/ecourt/ecms/case?caseId=<n>` ("with a 7
  digit number after (not sure if the number of digits is universal)");
  E-Court Suite 3.49.59 reads the case in that form, any length of number.

- **At the top** (the owner, 2026-12-21: "No hearing dates that I add should
  go to the top, not the bottom"): the No hearing date list stands above
  Hearings, newest added first.

- **Laid out as a calendared hearing** (the owner, 2026-12-21: "update the
  layout so that it matches that of a calendeared hearing"): the same column
  heads and grid (`renderUndated` builds `.hearing-cols` and `.hearing-row`
  rows; the `#hearings` CSS rules are written `:is(#hearings, #undated)`).
  Motion is the kind; Mot/Opp/Rep are `briefCells` (`✓ 11/3` for a paper on
  file, `–` for none, `?` for a petition not told apart on a docket that was
  read, blank before any lookup); Status says No hearing date, Hearing set
  <day>, Looking up, Not found or Sign in to eCourt; the buttons sit under the
  row (eCourt or Link eCourt page; Done and Remove at the right).
  `alignUndated` gives the list the hearings' `--hcols` and one status width,
  the wider of the two, so the columns line up down both lists.
- **The lookup page opens behind** (the owner, 2026-12-21: "The ecourt pop
  up for adding new cases should be like the regular look up again
  (backgrounded)"): the desktop app opens `LOOKUP_URL` in a Chrome window of
  its own (`NEW_WINDOW_LINK` in `desktop/main.js`), as it does Refresh from
  eCourt's, so E-Court Suite's `sendBehind` can put that window behind. It had
  opened as a tab of the Chrome window in front, which `sendBehind` leaves
  alone.
- **Matched to its case folder** (the owner, 2026-12-21: "they should be
  matched with their foulders in downloads"): `undatedPlaces` matches each
  case against the same places a hearing is matched against (`homePlaces`:
  the folders listed, Downloads, the Folders list) with `findPlace` (its case
  number in a folder's name or files, else its name), setting aside a folder
  nothing was written in for two months (`placeStale`, counted from today).
  The Status column then says where the folder stands, as a hearing's pill
  does (PDF-Linker's status, or Not downloaded, which opens eCourt with its
  Documents pressed); while the lookup has not answered it says that instead.
  A matched folder gets Open case folder (and a double-click), Word and Log
  to share, can be dragged, and is no longer listed under Case folders. No
  Find its folder… here: a case with no folder found has none to point.
- **An Other case's motion is described** (the owner, 2026-12-21: "It should
  let me describe the motion when not set for a hearing and it is
  \"other\""): Add case asks for it when Waiting on is Other (the field is
  hidden for the two kinds), kept as `motion` on the list entry
  (`motionText`, one line, 200 characters), shown in the Motion column
  (`motionOf`: the description, else the paper eCourt found, else "Other"),
  and changed by a click on it (`undatedMotionDialog`). It stays on this
  computer: E-Court Suite is not told, and still picks the paper by its own
  rule (my choice, not confirmed).
- **A sticky note on every row** (the owner, 2026-12-21: "No hearing date
  cases should have the ability to write notes just like other cases"): the
  hearing row's own note (pad in the note column, panel under the row, Save,
  Remove note, Ctrl+Enter, Esc), kept as `note` on the list entry
  (`noteText`), since there is no sheet row to write it to; and a matched
  case folder's page notes (`pageNotesOf`) under it, as on a hearing. Not
  the Add note button PR 144 removed.
- **A Claude run** (the owner, 2026-12-21: "The claude run option is missing
  from the no hearing date motions"): a case with a matched folder gets the
  hearing row's Claude run button (`claudeButton`, with the case as a hearing
  would carry it and no date, so the run's hearing date is left blank) and
  its run in the run column (`runCell`, same 7-day rule); `alignUndated` adds
  the run column where only these cases have a run.
- **Inside the section, which is titled Motions** (the owner, 2026-12-21:
  "Instead of its own section, move no hearing dates to the hearings
  section, at the top, above the dated hearings", then "Instead of titling
  it hearings, title it motions"): `#undated` is a block at the top of
  `#hearings`, under its head and above the summary, filters and dated list,
  with a band of its own ("No hearing date", the count open and done, and
  the ⟳ eCourt button). Only the heading's word changed; the ids, the code's
  names and the other wording still say hearings.
- **One eCourt button** (the owner, 2026-12-21: "consolidate the two ecourt
  buttons using the newer refresh logo version"): Refresh from eCourt
  (`#briefing-refresh`) is now ⟳ eCourt in the Motions head and the No hearing
  date band's own button is gone. With hearings on the sheet it writes the
  list beside them and opens the refresh page, whose run looks the cases up
  too (E-Court Suite's `inject` runs `refresh/lookup.js`, forced); with none,
  it opens the lookup page alone (`askLookup`). Shown where either list has
  something.
- **Leak detection and the folder's line** (the owner, 2026-12-21:
  "non calendared cases lack leak detection fix that, and note any other
  differences"): a matched folder's LEAKS chip (`leaksChip`,
  `caseLib.showsLeaks`), its place in PDF-Linker's line (the ordinal by the
  status, `lineControls`, Take over when stalled), Workup
  (`addWorkupButton`), and the eCourt link naming the case's run chats
  (`caseRunChats`), as on a hearing's row. Still different, as listed to
  the owner that day: no Find its folder…, no new-filing flag, no
  "still in Downloads" mark after Done, no time per case, not in the
  filters (Not downloaded, To work up, Ready) or Weeks ahead, not reached
  by Find case or the keyboard keys, buttons always shown (no click to
  open), Done and the note kept on this computer instead of the sheet, and
  Mot/Opp/Rep showing papers filed, never due dates. Since 2026-12-22 every one of these is gone (see "Rows of the hearing
  list", below), but Weeks ahead and the goal line, which weigh days.
- **A case read with no name** says "Name not read from eCourt", never "Not
  found on eCourt", and a name read is shown in capitals, as the sheet's
  names stand (the owner, 2026-12-21: "The reguar case names s are in all
  caps but the added ones are not") (the owner, 2026-12-21: "It says not found on eacourt, but
  it includes an ecourt button that opens right on the correct page").

### Rows of the hearing list, and their own tab of the workbook (2026-12-22)

The owner chose "1-8" of the differences above, then: "just treat \"No
hearing date\" like the lowest value on the calendar. So for example, right
now, the next date that has anything set is Monday, January 4, 2027. So No
hearing date would go before that. That way we don't need to have a
separate stat line or header row for them." And, asked where in the Excel
sheet they should go, "A tab of their own".

- **Items of the hearing list.** `undatedItems` makes each case an item as
  `hearingItems` makes a hearing's (`{ hg, place, r, older, controls, inDl,
  pins }`), its `hg` carrying `undated` (the case as kept), `view`
  (`caseView`), `lookup`, `date: 0` and `dateText: "No hearing date"`; they
  lead `hv.items`, so `renderHearings` draws them as the first day band. The
  old `#undated` block, its count line and its column header are gone, and
  so is `renderUndated`/`alignUndated`. Where the row's code differs, it
  asks `hg.undated`: the briefing cell (`undatedBriefCell`), the Other
  case's motion (click to describe), "Hearing set", the lookup's status
  until eCourt answers, the note (`setHearingNoteText` hands it to the
  list), Done and Remove (`undatedEndButtons`) in place of Done and Off
  calendar, and Link eCourt page where no link is known. `noteKey` is
  `undated:<number>`.
- **What that brings**: Find its folder… (`matchPlace`, now shared with
  `hearingItems`, so a folder picked is kept as for a hearing, keyed by
  case number), the new-filing flag (the docket count's rises, kept per case
  in `pdfplusUndatedDocket`, `noteDocket`/`docketEntry`, through the same
  `newFilingFlag`), the in-Downloads mark after Done and the time per case
  (the row's own code), the filters and their counts (Not downloaded,
  Downloaded, To work up, Ready to work up, Done), Find case (Ctrl+K; ranked
  as today, the lowest day), the keys (N, J/K, E, O), and the open rule
  (buttons on a click; a ready case's open, standing as today in
  `openHearings`). Readiness is `readinessOf`: ready once the paper is on
  file and nothing more is coming. Not in Weeks ahead or the goal line,
  which count days.
- **Due dates with no hearing** (the owner's item 8): the one schedule that
  runs without a hearing is a good faith settlement's, Code Civ. Proc.
  § 877.6(a)(2): a nonsettling party may move to contest it within 25 days
  of the mailing of the notice, application and proposed order (20 of
  personal service). The docket gives the filing day, not the mailing, so
  `gfsContestDue` counts 25 days from filing (the longer period) and rolls a
  non-court day forward (Code Civ. Proc. §§ 12, 12a); Opp shows "~M/D" while
  it runs and "–" once it has, and the case is "opp", not ready, meanwhile.
  A minor's compromise expects no opposition ("–", ready at once); an Other
  case has no rule, so filed dates only. My choices, not confirmed: counting
  from filing, and treating an Other case as ready once its paper is on file.
- **The workbook's own tab** (`viewer/undated-tab.js`): "No hearing date",
  Case Number, Case Name, Motion, Note, Done (the day), eCourt; no Date
  column, so `readHearings` passes it by. `loadSheet` reads it with the
  sheet (`sheetSeen.undatedTab`); at each look `syncUndatedTab` brings it
  and the list together (`tabPlan`, against the key last written or read,
  `pdfplusUndatedTabSaid`): a tab changed in Excel is taken (`listFromTab`),
  a list changed here is written (`writeUndatedTab`, the tab whole: its
  part replaced, or a new sheet added to workbook.xml, its rels and
  [Content_Types].xml), a tab met first is merged; both changed, the list
  wins. A write that fails (Excel holds the file) waits, and the summary
  says "The No hearing date tab is waiting to be written". The list on this
  computer stays the working copy; with no sheet linked it is the only one.
  Formatting given to the tab's cells in Excel does not survive a write.

- **What eCourt said is kept here** (the owner, 2026-12-23: a case marked
  done "has now started to say Looking it up on ecourt... in place of its
  case name"). Home stops listing a done case for E-Court Suite, which then
  drops its answer from the briefing file, and Home had no copy.
  `rememberLookups` keeps the last answer per case (`pdfplusUndatedLookups`,
  through `undatedLookups`): it stands where the file has none, or where a
  later look failed or read no name. `casesForFile` still lists a done case
  with no answer kept, so one that had lost its name gets it back at the
  next refresh and is then left alone. A case linked to another eCourt id is
  read again; one removed from the list is forgotten.

Test: `test-undated-cases.mjs`.

## The email subject, copied on Done (2026-12-22)

- The owner: "when a click done, I want it to add the email subject line to
  my clipboard ... All caps, with spaced hyphens between the parts: HEARING
  DATE - CASE NUMBER - TITLE PLAINTIFF VS TITLE DEFENDANT - MOTION TYPE", the
  date m/d/yyyy, a slash in the motion type kept (the tentative-ruling skill's
  subject). `emailSubject` (`viewer/hearing-sheet.js`) builds it from the row:
  the Case Name cell without the case number the sheet may lead it with and
  without "et al.", "v."/"vs."/"versus" written "VS" (a bare "V" is left: it
  may be an initial); the motion with a leading "Hearing on" and a trailing
  eCourt "ID- n" taken off. `copySubject` (`pwa/app-web.js`) writes it on the
  click itself, before the sheet is written, and the Done toast ends with it.
- A case with no hearing date (my choice, not the owner's): the date part is
  left out, so the subject starts at the case number; a name not read from
  eCourt and the placeholder motion "Other" are left out too.

Test: `test-hearing-sheet.mjs`.

