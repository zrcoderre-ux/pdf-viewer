# The hearings sheet kept up to date from eCourt (`viewer/calendar-sync.js`, `pwa/app-web.js`)

The owner (2026-11-19): "Looking at the E-court repo notes regarding my
current process for copying the [agenda] into my excel sheet, is there a way
to automate that process? Ideally in a way that can update automatically if a
new case is moved or taken off calendar? (but notifies me it should never do
that silently)" … "I also want it to add to the sheet, for that I want to go
10 days forward." … "The excel is currently open all day, but with these
changes I won't need to have it open all the time."

The process it replaces: the agenda page auto-copies its cleaned rows (Copy
All: Motion Type, Case Name with its eCourt link, a blank row after each), the
owner pastes them into the sheet with a macro that keeps the destination's
look and the link, and the paste advances the agenda a day.

## Where the calendar comes from

E-Court Suite (3.49.32): its hourly background refresh (refresh/run.js) reads
the next ten court days' agendas into the rows Copy All would copy, built by
the one function both now share (`agendaCopyRow`, `calendarDayRows` in
lib/case-status.js), so a row is worded exactly as a paste would word it. It
remembers what it saw; a case seen on a day and no longer on that day's agenda
is looked up on its Hearings tab (`hearingGone`: "off" for vacated / taken off
calendar, "moved" with the next scheduled day for continued / rescheduled,
"unknown" otherwise). The service worker keeps each day's last good read (a
failed or signed-out day never replaces one) and writes it into the briefing
file Home already reads, `E-Court Briefing Status.json`, as `calendar`:

    { at, windowDays, days: [{ day: "YYYY-MM-DD", state: "ok" | "empty" |
      "failed" | "unread", rows: [{ motion, caseText, url, caseId, caseNumber }],
      at }], gone: [{ day, caseId, caseNumber, caseText, motion, reason,
      status, newDay }] }

`parseBriefingFile` passes it through.

## The plan (`planCalendar`)

Each look plans afresh against the sheet as it stands, so a plan that could not
be written is simply made again next look, and one written is a no-op after.
Only days from today on that E-Court read (`ok`, or `empty`: no agenda table)
count. A case is the same case by eCourt's id (the link's `?id=`), else the
case number, else the name (`sameCase`).

- An agenda row with no row of its case that day in the sheet: **add**.
- An unmarked sheet row that day whose case is not on the agenda: **off**
  where `gone` says off or moved; else **held** (listed, never changed).
- Marked rows (done, off) and past days are never touched.

`calendarLog` (the folders database, `places`) records every change and every
decision by its key (`changeKey`: day | id or number or name). A key added
once is never added again: a row the owner deleted by hand, or undid, stays
out. One marked off, kept, or undone is never marked again.

## Writing the rows (`addCalendarRows`)

The layout is learned from the sheet's latest day (`sheetLayout`): whether the
date sits on a row of its own above the cases (`heading`), in the first case's
Date cell (`first`), or in every case's (`every`); the commonest number of
blank rows between two cases of a day and between days; and the rows whose
look to copy (each cell's style index, the row's height): an unmarked case,
the date row, a blank row. A day goes after its last case where the day is in
the sheet, else before the first later day's start, else after the last row
with anything in it. Empty rows in the way at the end are taken over, so a new
day at the end moves nothing. Elsewhere the rows below are moved down
(`shiftRows`: row and cell numbers, the dimension, hyperlinks, merged cells,
conditional formats, validations, the selection and pane, filters, page
breaks); formulas are not rewritten, so a sheet with formulas below (other
than `HYPERLINK`), shared formulas, a drawing or comments refuses rows there
(`shiftBlocker`) and Home says "Not added: … Paste it by hand." An Excel table
(Format as Table) no longer refuses (owner, 2026-11-24): its range lives in a
part of its own (`xl/tables/tableN.xml`, found through the sheet's
`<tablePart r:id>`, `tablePartNames`), and `shiftTable` moves or stretches
every range in it (the table, its filter, its sort) with the rows, as
`shiftRows` moves the sheet; rows added right under a table, or over its empty
last rows, join it (`growTable`; not past a totals row). Undo shrinks it back,
and refuses where it would take out the table's header, totals or last data
row. A table part that cannot be found or read still refuses, as before.
A calculated column's formula is not copied into the new rows.
Text goes in as inline strings, the date as a serial (1900 or 1904 system),
and the Case Name gets a `<hyperlink>` with an external rel (a sheet with no
rels part gets one: `replaceParts`'s `add`). Off is `markHearing(…, "off")`,
the Off calendar button's own writer. Everything is one write, after which
the sheet is read again.

## On Home

`syncCalendar` runs each look after the briefing is read, when the sheet read
cleanly, no mark or note of the owner's waits (`hearingEdits`), and PDF+ may
write the workbook without asking. Without that leave, the list says how many
changes wait, with Allow; with Excel holding the file, that they wait for it
to close. Every change made goes to the toast, a system notification (`calNotify`;
the leave is asked on Refresh from eCourt's click) and the **Calendar changes**
box at the top of Hearings (`renderCalendarChanges`): the last two days'
changes with **Undo** (`undoCalendar`: `removeCalendarRow` takes an added row
out with the blank row above it, and a date row left with no case; an off is
marked "" again), and every held one with **Off calendar** and **Keep**.
Clear takes the made changes off the list.

The owner (2026-12-28): "Limit the calendar changes updates to the next 3
court days (from either the current day, or if I am further ahead the next
three court days from the most recent day that is finished.) To be clear, the
updates should still occur, I just don't need them specifically flagged for me
if they fall further away." `flagThrough` (calendar-sync.js) gives the last
day flagged; the box, the toast and the notification leave out a change past
it (`isFlagged`: its day or the day it moved to), while `planCalendar` and the
log carry every one. A finished day has a Done hearing and no open one; a
later finished day counts though an earlier one is still open, and a row the
calendar added does not unfinish its day, or the change to a finished day
would hide itself. A far hearing to check is logged when found and listed once
its day comes within reach. What waits on Excel or a leave, or was refused, is
said whatever its day, since it stops the sheet being updated. The day is also
written into `PDF+ Hearings Sheet.json` (`flagThrough`), by which E-Court
Suite limits its own notification (`notifyThrough` in its service worker).

The box folds to one line (2026-12-18, `.cal-toggle`, localStorage
`pdfplusCalendarShut`, folded unless "0"): "Calendar changes · N changes ·
from eCourt, …" with Clear at its right end, N the changes the fold hides.
Hearings to check, changes waiting to be written and changes refused are
never folded away; with only those the heading has no fold control. See
Home hearings.md, "Follow-up to the hearing list rework".

The owner (2026-11-24): "the calendar changes should come with their own
links to those cases in e-court and when a case is removed from e-court and
Calendar changes flagges it, if I then click off calendar, that should remove
it from calendar changes as there is no longer a conflcit." Each item now has
an **eCourt** button (`.cal-ecourt`): the link of its sheet row
(`ecourtUrlOf`, found as Off calendar finds it: sheet, case name, date), else
the `url` the log entry now records (added, off and held entries carry `url`
and `caseNumber`), opened through `caseWindowUrl` like a hearing row's eCourt
button. A held item is not listed while its row reads off calendar
(`hg.mark === "off"`, a mark still waiting for Excel included), however it
was marked: the row's own Off calendar button left it listed before, with
only its box button gone. Taken back on calendar, it is listed again unless
it was decided in the box (`resolved`). The box's Off calendar also wrote its
`off` decision into the filtered copy of the log rather than `calLog`, so it
was never saved; it now goes into `calLog`.

The owner (2026-11-24): "calendar changes should show the motion type". Each
item's text and its motion sit in a column (`.cal-main`), the motion under
the case as a hearing row's tag (`.ci-motion.cal-motion`): the log entry's
`motion`, else its sheet row's. **Refresh from eCourt** (was
Refresh briefing) opens `#lac-refresh-briefing`, which now reads the calendar
too.

Tests: `test-calendar-sync.mjs` (the plan; the layout; references moved and
refusals; a day at the end, into a day, between days; Undo; the three date
layouts; notes) and `test-hearing-sheet.mjs` part 14f (in the browser: the file
arrives, the sheet gains the row and the red, the list, Undo, not added again).
Not run here: E-Court Suite's hourly read in real Chrome against eCourt, and
Excel opening a workbook PDF+ wrote rows into (the parts are the ones Excel
itself writes: inline strings, styles by index, hyperlink rels).

## Moves found on the sheet's own hearings (2026-11-20)

The owner: "Let's also add detection for when the hearing date has moved."
A move was found only for a hearing E-Court had seen on a day's agenda (in
the ten court days) that later left it, and its new day was added only once
it came within the ten. Rows from before E-Court kept track, moves to a later
date, and hearings set past the ten were missed.

- **Home hands E-Court the sheet.** Each look, `writeSheetHearings` writes
  `sheetHearingsList` (calendar-sync.js: every unmarked hearing from today on
  with a case id, from its link or `ecourtUrl`, one per case and day) to
  `SHEET_HEARINGS_FILE`, "PDF+ Hearings Sheet.json" in Downloads, only where
  the list changed. E-Court's native host reads it (`readSheetHearings`) into
  the service worker before each refresh run.
- **E-Court checks each on its Hearings tab** (refresh/run.js, `hearingCheck`
  in lib/case-status.js): skipped where that run's agenda shows it on its day;
  else "scheduled" where a hearing of its kind is still Scheduled that day,
  else `hearingGone`'s off / moved + new day / unknown. Off or moved joins
  the calendar's `gone` with `from: "sheet"`. At most 60 Hearings tabs a run,
  the longest unchecked first (`lacSheetChecked`).
- **planCalendar** now also reads a `gone` entry for a day E-Court did not
  read (past the ten, or unread): the sheet's unmarked row of that case and
  day is marked off. And every move with a new day is written under it at once
  (`movedFrom` on the add), wherever the sheet has no row of the case that day
  and the new day is not one E-Court read (that day's agenda adds it). "unknown"
  past the ten changes nothing: there is no agenda to contradict the sheet.
- **Home says it.** The change list words a move "Moved Dec 2 → Jan 14: …";
  the old row's pill reads "Moved to Jan 14" (not Off calendar) and the new
  row's second line "Moved from Dec 2" (`movedOf`, from the calendar log by
  `changeKey`). Undo works on each as before.

Tests: `test-calendar-sync.mjs` part 2 (past the ten: marked, added once, not
where the case is already that day, off, unknown, the list) and
`test-hearing-sheet.mjs` 14f (the list file written, a move 40 days out
written into the sheet, both rows labelled, both undone). E-Court's
`hearingCheck` was checked in node against Hearings-tab rows (moved with a new
day, vacated, still scheduled, none that day). Not run here: the refresh in
real Chrome against eCourt.

## A continued hearing keeps its note, its Claude run, and says its briefing may have reset (2026-12-13)

The owner, to "Continuance tracker. When E-Court shows a hearing moved, carry
your notes and runs to the new date and flag that the briefing schedule may
have reset": "do it". Nothing changed in E-Court Suite: `gone` already says
moved and to when.

- **The note.** `planCalendar` gives a moved hearing's add the old row's note
  (`note`), and `syncCalendar` writes it onto the row just placed
  (`setHearingNote`), in the same write. A hearing continued to a day E-Court
  read comes in on that day's agenda; that add now finds its `gone` entry
  (moved, `newDay` that day) and carries `movedFrom` and the note too. Where
  the new day's row is already in the sheet (typed by hand, or added before
  the move was known), `plan.carries` ties it to the old day once (a log
  entry of kind `carried`, or `carried: true` on the add's own entry), with
  the old row's note where the new row has none of its own. The old row keeps
  its note. A carried note whose words name a date ("Sur-reply due 12/1"),
  going into a Date cell with no date, would put the row under that date
  (`dateNote`), so `setHearingNote`'s `lead` writes the row's own date in
  front of it.
- **The run.** `runsForHearing` takes `movedAt`: a row continued from another
  day also shows the case's run that ended in the week before the move,
  however long ago that now is (`isCarriedRun`; its hover says so). A run
  older than that is still an earlier motion's and stays off, which is what
  the one-week rule was for. `movedAt` is when the old row was marked off,
  else when the new row was written or tied (`movedOf`'s `at`); every caller
  goes through `runsOfHearing`.
- **The flag.** The new row carries "Briefing may have reset" by its name
  (`resetChip`, the motions badge's look) until the row is marked or the
  owner clicks it (`briefChecked` on the log entry). Its hover says from when
  to when and why: opposition and reply dates are counted back from the
  hearing (Code Civ. Proc. § 1005(b)), and E-Court Suite's chips for the row
  are already counted from the new date.

The calendar log is kept 21 days past an entry's day, so the tie lasts as
long as the new row is upcoming.

Tests: `test-calendar-sync.mjs` parts 2, 10 and 11; `test-claude-runs.mjs`
part 2; `test-hearing-sheet.mjs` 14f (the note on both rows, the flag on the
new row only, gone after a click).
