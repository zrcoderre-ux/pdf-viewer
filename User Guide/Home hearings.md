# Hearings on Home

Home lists your upcoming hearings from your own Excel sheet and shows, for
each one, whether its case is downloaded yet.

## Linking the sheet

Open the settings menu (the sliders button at the right of the tab strip, beside
the light/dark button, while Home is shown) and
choose **Link hearings sheet…**, then pick the workbook (`.xlsx` or `.xlsm`).
**Link Downloads…** is in the same menu. While either still needs setting up,
the button shows an orange dot, and the empty list offers the same button. You link it once. Home reads it again each time you save
it in Excel. If the browser asks for leave to read it again in a later session,
the button reads **Allow hearings sheet**.

The sheet needs a header row with these columns, in any order:

| Column | What Home does with it |
|---|---|
| **Date** | The hearing date. A row left blank takes the date of the row above. |
| **Motion Type** | Shown under the case name. |
| **Case Name** | The case. Its hyperlink to eCourt is the **eCourt** button; a row with no link borrows one from another row of the same case, or from the calendar E-Court Suite reads (the next ten court days). |
| **Date Submitted** | Shown as "Submitted 11/12". |

Fill a row (or its case name cell) **green** when it is done, and **red** when
it is off calendar or you otherwise don't have to work on it. Those rows drop
out of the list. **Show done and off** brings them back, struck through.

A hearing with no case folder says **Not downloaded**. Click that tag to open
the case in eCourt to download it; the row's buttons need not be opened first.
It opens on the case's Documents tab, and E-Court Suite then presses its
**Documents** button there for you.

## Done, Off calendar and On calendar

Each hearing has a **✓ Done** button. It fills the hearing's **Motion Type**
and **Case Name** cells green in your sheet, and a green ✓ appears before the
case name on Home. A done hearing stays on the list until its date has passed.
It no longer says Not downloaded (or Zip in Downloads): there is nothing left to
fetch for it.
Press ✓ again (Not done) to take the green off.

Marking a hearing Done also puts its email subject on the clipboard, ready to
paste: `7/10/2026 - 39STCV16494 - ISLEY COLFAX RADLEY VS FORSYTHE THORNE -
MOTION TO SET ASIDE/VACATE DISMISSAL` (hearing date, case number, the case
name without "et al.", the motion type, all in capitals). A case with no
hearing date leaves the date out and starts at its case number. Not done copies
nothing.

**Off calendar** fills the same two cells red, and the hearing leaves the list.
**Show off calendar** brings those back, with **On calendar** to take the red
off.

**Show previous**, beside it, adds the hearings of the last 60 days under the
upcoming ones, newest first, and scrolls down to them, under a "Previous hearings" heading, each with its
case folder, briefing and buttons as before. Off-calendar ones among them show
only with Show off calendar too. Press it again (**Hide previous**) to put them
away. The counts at the top stay about what is ahead.

If the workbook is open in Excel, Windows won't let anything else write to it.
Home still shows the change, says it is waiting, and writes it into the sheet
as soon as Excel closes the workbook. It doesn't overwrite what you saved in
the meantime.

## Notes

A hearing with a note has a yellow **sticky note** before its case number. On
a hearing with none, an outlined note appears there when you point at the row
or select it; click it to write one. A yellow, filled-in note
means there is one; click it to read or change it, or **Remove note** to take
it out. **Save** (or Ctrl+Enter) writes the note into the case's **Date** cell
in your sheet, where you keep notes by hand. A row whose Date cell holds the
date keeps it in front ("11/20/2026 · Check POS"), so the rows under it keep
their date. While Excel has the workbook open, the note waits, like Off calendar
does.

Anything you type in a Date cell yourself that isn't just a date is also a
note. The hearing keeps the date written above it, or the date the note names
("Continued to 1/5/27").

**Page notes.** Notes you pin to pages in the reader (**📌 Notes**) are kept in
the case folder. A hearing whose folder holds any shows a pin and their count
beside its sticky note; click it, and the note panel lists them under the
hearing's own note, by document and page. Click one to open the case folder at
that page with its note open. Home shows them as the folder keeps them, in the
pseudonyms.

## Download status

Each hearing is matched to its case by the case number, in the case name or in
the eCourt link. When its case folder is found, in Downloads or among the
folders opened in the app, the hearing row *is* that folder:

- A hearing you have marked **Done** whose case folder is **still in
  Downloads** has an amber stripe down its row and a download icon by its
  name: those are the ones left to file. (A case still being worked shows
  none.) Drag the row onto a folder on the left to file it.
- The pill says what PDF-Linker has done in it (Not run yet, Running — ETA …,
  Finished; hover over it for when). Hover over the row for the folder's name and where it is.
- The folder's buttons are on the row: **Word**, **Log to share**,
  **Prioritize** (or its place in PDF-Linker's line with ▲ ▼ ✕) and **Take
  over** when a run stopped part-way.
- Click the row to open the folder in one reader, in a window of its own, so
  Home stays where it is. Clicking it again brings that window forward, and the
  window closes when you close its last tab.

Otherwise the pill says **Zip in Downloads** (not extracted yet) or **Not
downloaded**. If you know the folder is somewhere (you moved it, say), click
the row and pick it: Home keeps that folder as the hearing's from then on. Use
**eCourt** to open the case in eCourt.

Where one of your workups in Workup Search names the case number, the row
also has a **Workup** button (with the count when there are several), right
after eCourt. It opens Workup Search in your browser, searched for the case,
starting Workup Search first if it is not running. PDF+ asks Workup Search,
or its index file when it is not running, so the button shows either way. A
case window's strip has the same button. Only the desktop app shows it.

An **Order Template Input** sheet in Downloads more than two days old does not
count toward Files in Downloads: it is most likely from an earlier motion in
the same case.

A folder is recognised by the case number in its name, or by the Register of
Actions the E-Court Export saves into it. Name case folders with their case
number for the surest match.

## A case's buttons

Each hearing is one line under a header: the sticky note, the case number
(click it to copy it), the case name with at most two tags (more show as
"+N"; LEAKS and a new filing always show), the motion in full, the Mot, Opp
and Rep due dates, PDF-Linker's status and the Claude run. In a narrow window
the header goes and the motion sits under the name again.

**Buttons open only on the cases to work next**: every case *ready* to finish
on the first day that has one, then the next ready cases on later days until
three are open, and the cases waiting only on a reply up to the last day
reached. A case is ready when its briefing is settled: the opposition and reply
are in, or the two court days eCourt may take to post them have passed. An
OSC re default judgment is ready only once default is entered: where E-Court
Suite reports a default not entered, its row says **Default not entered**,
and where a defendant has answered, **Answered: can come off calendar** (use
the row's **Off calendar** button). With fewer than three ready, cases
waiting on a reply fill in. The first ready case's **Open case folder** is
filled in. With a filter on, the rule runs over the hearings listed. Any other
case opens its buttons on a click; hover over it for a small folder button,
or double-click it to open its folder.

The bar holds **Open case folder** (or **Find its folder…**), **eCourt**,
**Claude run**, **Word**, **Log to share**, **Workup**, PDF-Linker's line
controls and **Take over**, with **Done** and **Off calendar** (or **On
calendar**) at the right end. Click a case again or press Escape to close its
bar. Only one case is selected at a time.

**Prioritize** appears only while PDF-Linker is running on the case. Once you
use it, the case keeps its place in line for 24 hours, through any re-run, so
you don't have to press it again; ▲ ▼ ✕ change it at any time.

PDF-Linker's status is spelled out at the right of the row ("Finished", with
when it finished on its hover; "Running — ETA ~4.10PM"): green finished, amber
something to answer or a run that looks stopped, blue (pulsing) running, grey
not run yet.

## The summary and the days

The filters above the list, drawn as a row of tabs, count what needs doing
first (**Not downloaded**, **Briefing not filed**, **Filed late**, **New
filing to download**, **Claude runs going**), then **Ready to work up**,
**To work up**, **Downloaded** and **Done**, each with its count after it.
**Ready to work up** (green dot) lists the cases whose expected papers are all
on file as eCourt reports them, or whose time for them has passed with none:
an opposition and reply in, or none expected. A case whose dates PDF+ worked
out itself (**Check eCourt**) is not counted until eCourt has been checked. Click one to list
only those hearings; the one in use is underlined. Click it again (or **To
work up**) to list them all. Each day's band gives its full date, how many court days away it is
(weekends and court holidays left out; point at it for calendar days), how many are
done and how many wait on a reply ("Monday, December 21 · in 1 court day · 1 of 3
done · 1 waiting on reply"), and stays at the top while you scroll its day. A
day with every case done folds to its band; click it to open it. It stays
open while a case has a new filing, LEAKS, an open note, or its
folder still in Downloads. Three or more court days with no hearings show as
a line ("No hearings listed December 23 to January 8 · 11 court days").

Under the Hearings title, the goal line says which day you are working on
and how many cases remain to stay three court days ahead; the goal day's
band says **Goal**.

A red **LEAKS** tag by the case name means the case folder has a LEAKS.xlsx:
PDF-Linker flagged values for you to answer in its Fix? column. It shows on
the hearing's row and in Case folders, and goes once PDF-Linker removes the
sheet (when no row needs a look). While PDF-Linker is running on the case the
tag is hidden, since the run is still rewriting the sheet; it comes back when
the run finishes (or looks stopped) and the sheet is still there.

## Case folders not on the hearings list

Above the hearings, Home lists only the case folders that match no hearing on
the list: a case whose hearing is past or marked done or off, one not on the
sheet, or one the matching missed. Each says its hearing where the sheet has
one, with the same buttons. A folder whose hearing is marked done or off
calendar is not listed, unless PDF-Linker is running on it. When every folder
is on a hearing, the list is not shown. **Link Downloads…** is in the Hearings heading.

## Folders: moving a case into a folder

The **Folders** list on the left of Home shows Downloads and the folders you
add with **+ Add** (the folders you file cases into). To add several at once,
select them in File Explorer and drop them on the list. Downloads stays at the
top; the folders you added, and the folders inside each, are in alphabetical
order. Click a folder to open it, as in File Explorer.

Drag a case's row (a hearing with its folder, or a row in Case folders) onto a
folder. The folder outlined is the one it goes into: the nearest row to the
pointer, and dropping on a case folder's row files it in the folder that case
folder is in. Hold it over a closed folder to open it. Home asks "Move … into …?" and **Move** moves the whole case folder
there. The hearing keeps its folder, its PDF-Linker status and its buttons
until the hearing date has passed.

Home won't move a folder while PDF-Linker is running on it, while it is open in
a reader tab, or where a file of the same name is already there. If the case is
open in its own window, the bar offers **Close window and move**. After PDF+
restarts, the browser wants your leave again for folders opened before; you can
still drag them, and **Move** asks for it. In PDF+, the folder's Re-run
PDF-Linker launcher is updated to its new place.

## Opposition and reply status

With E-Court Suite 3.49.29 or later, each hearing shows its **Mot**, **Opp**
and **Rep** due dates under those headers, marked as the eCourt case page
colours them:

- "✓ 12/8" green: filed on time;
- "! 12/8" solid red: filed late; "✗ 12/8" solid red: not filed;
- "! 12/8" solid amber: late for electronic service but timely if personally
  served (check the proof of service); only where the motion had to be served
  in 2026, since from 2027 the two dates are the same;
- "12/8" plain: not due yet; "? 12/8" dashed: nothing on file yet, but eCourt
  may not have posted it;
- "~12/8": worked out by PDF+ from the hearing date; eCourt has not been
  checked (a note over the list counts these);
- "–": none expected.

A paper filed late says how late on its hover, in court days ("filed 12/10, 2
court days late").

**Motions with no briefing expected.** A minor's compromise, and any motion
whose type holds a phrase listed under **Motions with no briefing expected…**
in the settings menu ("payment rights", "structured settlement" and "good
faith" to start), expects no opposition or reply: they show "–" unless one is
filed, and the case is ready once the motion is in.

A case with more than one motion set the same day (eCourt and Copy All put
them on one row) shows a line of dates for each, led by the motion's short name
("MSJ", "Demurrer"), and a yellow **⚠ 2 motions** by the case name, as the
eCourt case page does. A motion to strike set with a demurrer is worked up with
it, as on the case page. If you split a day's motions onto rows of their own,
each row shows its own motion.

Hover a date for its filed date as well and when it was last checked. You do
not need to open the case: the extension's hourly refresh (below) keeps every
upcoming hearing up to date, and opening the case in eCourt or its day's agenda
updates it at once too; Home picks it up within seconds. Where the extension has not looked at a hearing yet, Home works the due dates
out itself from the hearing date and shows them with "~" before each and no
✓ or ✗: 16 court days' notice, opposition 9 court
days and reply 5 court days before the hearing (Code Civ. Proc. § 1005(b)); a
summary judgment motion on 81, 20 and 11 days (Code Civ. Proc. § 437c), or, in
an unlawful detainer (a case number with UD in it), on Code Civ. Proc. § 1170.7
and Cal. Rules of Court, rule 3.1351; judicial holidays skipped. Electronic
service is assumed. It adds 2 court days to the notice where the last day to
serve falls in 2026 and nothing where it falls on or after January 1, 2027,
when Assem. Bill No. 540 (Stats. 2026, ch. 263) ends the extension (Code Civ.
Proc. §§ 1005(b), 437c(a)(2), 1010.6(a)(3)); nothing has to be switched over.
These are the
dates E-Court Suite itself uses. They say nothing of what is on file, and the
extension's own answer replaces them as soon as it reports. A row that is not a
motion (a conference, a trial, an order to show cause), an ex parte
application, a motion in limine, a motion for new trial and a petition get no
dates: a dash means the extension has not looked at that hearing yet. The summary line counts hearings
with a paper not filed.

With E-Court Suite 3.49.30 or later the extension also checks by itself: once
an hour on weekdays, 8 AM to 6 PM, it reads the next five court days' agendas in
your open eCourt tab and works out every hearing on them. From 3.49.36 it also
works out every other upcoming hearing on your sheet, however far out (from
each case's Hearings tab: every motion set that day), up to 80 an hour, each
again every three hours, so you need not open each case. A hearing needs its
eCourt link (on the row, or one Home found for it) to be checked this way. The summary line says
when it last checked ("Briefing checked 3:05 PM") or why it could not ("eCourt
sign-in needed", "no eCourt tab open"). **Refresh from eCourt** in the Hearings
heading asks for a check at once: Chrome opens an eCourt tab, the extension
checks, and the tab closes. Open the eCourt agenda once after updating, so the
extension learns your agenda's address. The extension's options page turns the
hourly check off.

### A new filing to download

With E-Court Suite 3.49.42 or later, a blue **New Opp** (or **New Rep**, or
**New filing**) tag by the case name means an Opposition or Reply was posted on
eCourt after the hearing was first checked, and the case folder holds no more
PDFs now than it did when it appeared: you have probably not downloaded it.
Click the tag to open the case in eCourt; the tag goes then, and only then
(downloading a PDF into the folder no longer clears it). Where
the hearing is the case's only motion on calendar, any later filing counts
(an errata, a supplemental brief, a notice), not only the Opposition and
Reply; hover the tag for what was posted and the PDF count then and now.

Each Opposition and each Reply wants a PDF of its own, so if both were posted
and only one PDF was added, the tag stays. Any other filing wants one more PDF
for each time eCourt was found to have new papers, however many docket entries
came at once (a brief, its declaration and its proof of service are three).
Once clicked it does not come back, even if you later delete a PDF. A paper
downloaded before Home ever showed its tag raises none. The summary
line counts these hearings (**New filing to download**). A paper already
on file the first time the extension checked the hearing never raises the tag,
and neither does one that came before the case folder was downloaded. Nor
does a paper that appeared before PDF-Linker's first run in the case folder:
the tag is only for a paper that appeared after you downloaded and ran the
case. A folder PDF-Linker has not run in yet is not held to this.

After pulling E-Court Suite, reload the extension. Its native host writes the
status to **E-Court Briefing Status.json** in Downloads, which Home reads (so
Downloads must be linked).

## The sheet kept up to date from eCourt

With E-Court Suite 3.49.32 or later, you no longer need to paste the agenda.
The extension's hourly check also reads the next **ten court days'** agendas,
and Home writes them into your hearings sheet:

- **New hearing**: added on its day, in the same words, order and layout as
  Copy All and your paste would give it (its date row, blank rows and cell
  styles copied from your sheet), with the case name linked to eCourt.
- **Taken off or continued**: when a case leaves its day's agenda and its
  Hearings tab says why (vacated, taken off calendar, continued to …), its
  Motion Type and Case Name cells turn red, as Off calendar does.
- **Moved**: every upcoming hearing on your sheet, however far out, is also
  checked on its case's Hearings tab (Home writes the list to
  `PDF+ Hearings Sheet.json` in Downloads for the extension; up to 60 cases an
  hour, so a long sheet is covered over a few hours). A hearing continued or
  rescheduled turns red on its old day, which then reads **Moved to Jan 14**
  on Home, and is written under its new day at once, where its row reads
  **Moved from Dec 2**. The new row takes the old row's note with it,
  keeps the Claude run the hearing had when it moved (past the usual week),
  and carries a **Briefing may have reset** flag until you click it: the
  opposition and reply dates now run from the new hearing date. One taken off calendar turns red. The case needs its
  eCourt link (on the row, or one Home found for it) to be checked.
- **Gone with no word why**: nothing changes in the sheet. Home lists it as
  "Check …" with **Off calendar** and **Keep** buttons. Marking it off
  calendar, there or on its own row, takes it off the list: there is no
  longer anything to check.

Changes near at hand are flagged: those within the next three court days, or
within three court days of the latest day you have finished (every hearing on
it Done or off calendar) when you are further ahead. They are listed in
**Calendar changes** at the top of Hearings and in a notification. A change
further out is still written into the sheet, but not listed or announced. The panel starts folded to one line that says how many
changes it holds and when eCourt was read; click the line to open it, and it
stays open until you fold it again. A hearing to check, and changes waiting
to be written or refused, always show under the line, since they need you.
Each change has **Undo**: an added row is taken back out (and not
added again), and a red mark is taken off. Each change shows its motion under the case, and has an **eCourt**
button that opens its case, in the case's Chrome window as a hearing row's
eCourt button does. A Windows notification from PDF+
(and one from E-Court Suite when eCourt's calendar changes) says what changed.
Rows you marked Done or Off calendar, and past days, are never touched. A day
eCourt could not be read (signed out, a failed page) changes nothing.

Home writes the sheet while Excel doesn't have it open. If it is open, the
changes wait ("waiting: … looks open in Excel") and are written once you close
it. **Refresh from eCourt** in the Hearings heading reads eCourt at once.

## Claude runs

With your Claude extension and E-Court Suite 3.49.33 or later (and the
extension let in to E-Court's native host, as for the Claude button below),
each hearing shows its case's latest Claude workflow run in a **Claude**
column at the right of the row, after the folder's status (a row reads in the
order things happen: briefing, the case folder and PDF-Linker, the Claude run):

- the workflow's name;
- under it, the steps done out of the run's steps (**2/7**), coloured as the
  run stands (orange running, green finished, amber held or paused, red
  failed), and a line: **Running step 3**, **Finished** (when, on its hover), **Held:
  usage limit**, **Paused before 4**, **Failed at step 3**, or **Queued**.

It shows the run going now, or else the case's most recent one from the last
week (an older run is usually for an earlier motion in the case); a case with
none shows nothing. If no run ever shows, open the Claude
extension's Options: a line under its Workflows toolbar says whether PDF+'s
Home is getting its runs, and if not, the one command that fixes it.

Hover the column for the run's history, a line per step with its chat and how
long it took, as in the extension's Options. Click it to open the chat the run
last worked in. The summary line counts the runs going now ("Claude runs
going 2": running, queued or held for a usage reset, and moved in the last 12
hours; hover it for each one, including runs whose case isn't on the list). A
run that failed or that you paused isn't counted, and one still listed as
running that hasn't moved in half a day reads **Stalled since …** on its row:
continue or cancel it in the Claude extension's Options.

The extension updates the file whenever a run changes, and every five minutes
while one is going. If a run says running but nothing has come from the
extension in a quarter of an hour, the line reads **No word since …** (is
Chrome open?).

## Setting up a Claude workflow run

In PDF+, each hearing whose case folder Home found has a **Claude** button.
Press it for a menu of your Claude extension's workflows and pick the one to
run: the extension opens in Chrome and sets the run up by itself, with the
hearing date as its run date and the case folder's papers added, exactly as if
you had picked the folder with Choose folder… (only its Text Files go up, the
key is attached, a folder marked LEAKS never uploads, a PDF asks first). Look
it over and press **Save and start this run**. **Choose in the Claude
extension…**, last on the menu, opens its Workflows with the case named for
you to press Create run yourself; it is also what the button does when the
extension has not yet listed its workflows (an older version of it).

PDF+ works out where the folder is on your computer by itself: from the path
its PDF-Linker launcher records, from where it sits in Downloads or a folder on
the Folders list, or by looking for its name under Downloads, Desktop,
Documents, OneDrive and your home folder. It only uses a place where a file of
the folder is there at the same size. If it still can't tell (say, two copies
of the folder), add the folder holding it to the Folders list.

Once, to set it up: pull and reload the Claude extension, then run the E-Court
Suite's `native-host\install.ps1 -ExtensionId <e-court-id> -ExtraExtensionIds
<claude-extension-id>` and restart Chrome.

## Keyboard shortcuts

On Home, with nothing being typed:

| Key | What it does |
|---|---|
| **N** | Holds the next case ready to finish (its briefing settled); with none, the next not done. It is outlined. Pressed again, the one after. |
| **J** or **↓**, **K** or **↑** | Holds the hearing below, or above, past a folded day. |
| **E** | Opens the held hearing's eCourt page, in a Chrome window, as its eCourt button does. |
| **O** or **Enter** | Opens the held hearing's case folder, as Open case folder does (or asks for the folder where there is none). |
| **Esc** | Lets go of the hearing. |

A click on a hearing holds it too, and a held case shows its buttons. With no
hearing held, **E** and **O** take the next case ready to finish. No key marks
a hearing done or off calendar. To switch the keys off, pick **Turn keyboard
shortcuts off** in the settings menu at the right of the tab strip; the same
item turns them on again.

## Find case

**Find case** in the tab strip, or **Ctrl+K** from Home or from any document,
opens a search box. On Home in a wide window it looks like a search field
("Find a case", with Ctrl+K at its end); with a document in front it is a
smaller button, to leave room for the tabs. Type a case number (all or part of it) or a party's name;
several words narrow it, in any order. It searches every hearing on your
sheet, including ones off calendar, already past or hidden by a filter, and
every case folder Home knows.

| In the box | What it does |
|---|---|
| **↑ ↓** | Moves through the results. |
| **Enter**, or a click on a result | Goes to that hearing on Home and holds it, showing it first if the list hid it. **E** and **O** then work on it. |
| **Ctrl+Enter**, or the result's **Folder** button | Opens its case folder, as Open case folder does. |
| The result's **eCourt** button | Opens its eCourt page in the case's Chrome window. |
| **Esc**, or Ctrl+K again | Closes the box. |

A case folder with no hearing on the sheet is listed too, and Enter opens it.
Ctrl+K goes off with the other keys (**Turn keyboard shortcuts off**); the
Find case button always works.

## How long a case took

PDF+ quietly logs the time you spend with each case folder open. Once a
hearing is marked **Done**, its row says how long, twice over: the total, and
the time without text mode, as in **Took 2 h 15 min · 1 h 5 min without text
mode**. Where none of it was in text mode the two are the same, and the row
says the total alone. Hover over it for each day.

The clock runs while the case's window is the PDF+ window you used last, is
not minimized, and you have touched the keyboard or mouse in the last five
minutes in any program, so time typing the ruling in Word with the case open
counts. Going back to Home stops it. Time is counted as text mode while the
case window shows the text, and not while it is in PDF mode. The log stays on
your computer. **Turn off case timing**, in Home's settings menu, stops the
logging and takes the times off the rows.

## Weeks ahead

Under the summary, **Weeks ahead** lays out the next four weeks, Monday to
Friday. Each day says how long its hearings still to work up are expected to
take, with a bar against the heaviest day shown, and each week says its
total. A day outlined in amber and marked **Heavy** is expected to take more
than you usually log in a day. Click a day to jump to it on the list, and
hover over it for the motions behind its figure.

The times come from your own log. Each hearing you mark **Done** teaches its
motion type how long its case folder took, and a motion type weighs the
median of the ones you have done. A type you have not done yet counts as the
median of every motion, and its day's figure starts with **~**. Until a done
hearing has time logged, the days show how many hearings they hold. Done and
off-calendar hearings add nothing. The panel starts folded to its heading,
which still names the heavy days; click **Weeks ahead** to open it, and it
stays open (even after PDF+ restarts) until you click it again.

