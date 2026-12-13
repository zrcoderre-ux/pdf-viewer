# Text blocks (`viewer/snippets.js`, `viewer/snippets.html`, `desktop/main.js` "Text blocks")

The owner (2026-12-13), of "your LS/BP blocks with fill-in fields (party
names, motion type) that insert with one key": "yes", and asked where the
blocks go, "Both Word and the Claude chat". No generative AI: a block is the
owner's own text and a blank is filled with what the owner typed or what the
hearings sheet says.

**Why PDF+ and not a Word macro or the Claude extension.** The blocks go into
two programs, so the picker is a window that comes up over whichever is in
front and hands the block to it. PDF+ is already open all day, and it is the
one program that knows each hearing's case name, case number, motion and day.

- **A block** is `{ id, name, abbr, group, text }`. In the text `{{Name}}` is
  a blank, `{{Name|value}}` offers a value, and `*words*` are italic in Word
  (a star hard against a word each side, on one line, so `* * *` is left
  alone). The same name twice is one blank, whatever its capitals
  (`fieldsOf`).
- **Filling** (`fill`) returns plain text and HTML (paragraphs, `<br>`,
  `<i>`), every value escaped. A blank left empty goes in as `[Its name]`,
  never dropped, and is named in `missing`. A value ending in a period loses
  it where the block's own period follows ("Acme Corp." then "."), also
  behind a closing star.
- **What a hearing fills** (`FROM_HEARING`, `autoValue`): Case name (the
  sheet's cell without its case number, `hearingEntry`), Case number, Motion
  or Motion type, Hearing date in words (`longDate`). `{{Today}}` is today.
  Home leaves the picker the hearings in localStorage (`noteBlockHearings`,
  `HEARINGS_KEY`: not off calendar, from a week back), because the picker
  cannot read the sheet, and names the hearing open on Home when its button
  is pressed.
- **Typed blanks are the hearing's own** (`rememberValues`, `typedFor`,
  `VALUES_KEY`): what was typed for a hearing fills the next block of that
  hearing, the newest 60 hearings kept. With no hearing chosen nothing is
  kept, so a party's name never crosses to another case. What was typed wins
  over the sheet's wording (the sheet may say "Dem"); today's date is never
  remembered (`startValues`).
- **The search** (`search`): a short name typed whole is first, so "lsdem"
  and Enter is one block; then a short name's start, a name's start, word
  starts in any order (the group's words count), the name holding it, the
  text holding it.
- **The library** is in localStorage (`LIBRARY_KEY`), so every PDF+ window
  reads it. Until the owner saves or imports a block it is
  `PLACEHOLDER_BLOCKS`, stand-ins that state no law and cite nothing
  (`test-snippets.mjs` checks that). Export writes `PDF+ Text Blocks.json`;
  Import merges by id or name (`mergeLibraries`), and onto the placeholders
  alone it replaces them.
- **The keys** (`snippets-ui.js`): type, ↑ ↓, Enter to the first empty
  blank, Enter to the next, Enter with none empty inserts; Ctrl+Enter inserts
  from anywhere; Esc closes. Delete is asked for on the button itself: a
  dialog under an always-on-top window is lost behind it.
- **In PDF+** (`desktop/main.js`): `Control+Alt+B` is a `globalShortcut`
  while PDF+ runs (`applyBlocksKey`; where another program holds it,
  `keyWorks` is false and Settings says so). `openBlocks` makes the picker
  new each time, small, on top, on the screen the pointer is on, and it is
  destroyed when put away, so a hidden one never keeps PDF+ running. It is
  not a document window: files Windows hands over never go to it
  (`documentWindows`). Insert (`pdfplus:blocks-insert`) writes the clipboard
  in the main process (Electron 45's `clipboard.write([new ClipboardItem])`,
  text and HTML), and only for the picker itself puts it away and pastes:
  on Windows it is minimized before it is hidden, which hands the front back
  to the program behind, and Ctrl+V is sent by Windows' script host
  (`pressPaste`, PowerShell `SendKeys`), since Electron cannot type into
  another program. Any other page of the app gets the copy and nothing more.
  Both the key and the paste are settings (`blocksKey`, `blocksPaste` in
  settings.json, on unless false; the picker's Settings). Paste is Windows
  only.
- **Elsewhere** (the PWA, or an older PDF+ running a newer checkout's files)
  the picker is a pop-up, the block is copied with `navigator.clipboard`, and
  the window says to press Ctrl+V.
- **Not tested on Windows here:** the focus going back to Word and the
  Ctrl+V. `test-desktop.mjs` 11c switches paste off (it would paste into the
  test's own window) and checks the picker, its settings and the copy. If
  the paste lands nowhere, switch it off in Settings and press Ctrl+V.

## Tentative skeletons (`SKELETON_BLOCKS`)

The owner (2026-12-13), of "Tentative skeleton by motion type. Insert the
empty section headings for a demurrer, MSJ, and the others in one key. This
is a template, not drafted text": do it. Still no generative AI: a skeleton
is fixed text with `[ ]` where the owner writes.

- **A skeleton is a block** of the group `Skeleton`, so finding, filling,
  inserting, editing, export and import are the picker's own. Ten ship:
  demurrer, motion to strike, the two combined, summary judgment, summary
  adjudication, special motion to strike, compel arbitration, attorney fees,
  set aside default, and "Other motion", which takes its name from the
  hearing's `{{Motion}}`.
- **The sections** are the owner's order: the bold NATURE OF PROCEEDINGS
  line, the disposition line, BACKGROUND (its three paragraphs as frames),
  REQUEST FOR JUDICIAL NOTICE, EVIDENTIARY OBJECTIONS (only where the motion
  has evidence; one row in his list form), LEGAL STANDARD, ANALYSIS,
  CONCLUSION (the disposition line again, word for word). A combined
  demurrer and motion to strike has DEMURRER and MOTION TO STRIKE in place
  of ANALYSIS. Roman-numeral headings stand only where the kind of motion
  fixes them (a special motion to strike's three; two `[Subject]` headings
  on summary judgment). The colon after NATURE OF PROCEEDINGS and the frames'
  wording are a guess at his form, his to correct in the editor.
- **They state no law** (`test-snippets.mjs` 10): no case, no section
  number. The objection row's "(Evid. Code, § [ ].)" is his list form with
  the section left out.
- **Always in the library** (`withSkeletons`, called by the picker's
  `loadLibrary`), unlike the placeholders, which an import replaces. One the
  owner edits is saved under its id and is his from then on (a later PDF+
  never overwrites it). One he deletes is named in the library's `removed`
  (`skeletonRemoved`), or the next window would bring it back. Settings'
  "Restore the skeletons" (`restoreSkeletons`, asked twice on the button)
  puts all ten back as shipped and clears `removed`.
- **The hearing's own first** (`skeletonFor`, `skeletonFirst`): the sheet's
  motion wording picks the skeleton ("Dem", "MSJ", "anti-SLAPP"; a motion to
  strike or tax costs is "Other motion", never the pleading motion), and
  that one is listed ahead of the other skeletons wherever skeletons show.
- **One key** (`desktop/main.js` `SKELETON_KEY`, Ctrl+Alt+T): `openBlocks(true)`
  opens the picker at `#skeleton`, which types `SKELETON_QUERY` into the
  search, so only the skeletons are listed and the hearing's is in front. The
  two role blanks offer "Defendant" and "Plaintiff" (the house's filings
  sentence names roles), so no blank is empty and Enter inserts. With the
  picker already open the key changes only the hash (`hashchange`,
  `atSkeletons`). The one Settings switch covers both keys.
- **Bold and underline** (`BOLD_RE`, `UNDER_RE` in `fill`): `**words**` and
  `__words__`, for the one bold heading and the underlined roman-numeral
  titles. Bold is read before italics; a run of underscores (a signature
  line) is left alone. Plain text drops the marks.
- **Not tested here:** `test-desktop.mjs` does not run in the cloud
  container (its first step fails before any change), so Ctrl+Alt+T itself
  is unproven; 11c's checks were updated for the new settings field and list.

## The party roster (`viewer/roster.js`, text-reader.js "THE PARTY ROSTER")

The owner (2026-12-13), of "Party name roster. Pull each case's parties and
roles from the caption once, then feed the text-block fields automatically":
"do the rest". No generative AI: a caption is read by its shape.

- **Reading a caption** (`captionOf`, `partiesOf`, `rosterOfPage`). After the
  court's line and the lines saying where it sits, the caption's left-hand
  side is taken line by line: before its column of `)`, before its box's bar,
  or, where nothing is drawn, before the column the right-hand cells start at
  (`gapColumn`). That run is cut at the role words standing as labels
  (Plaintiff, Defendant, Petitioner, Respondent, Cross-Complainant,
  Cross-Defendant, Claimant, Appellant, Intervenor, Real Party in Interest: a
  role word closed by a comma, a period or "vs."), and each side's names are
  parted at `;`, at commas (", INC." and the like stay with their name) and
  at "and". A description (", a California corporation", ", individually and
  as trustee of …"), the Does and "et al." are left out. A page counts only
  where two sides are named. The case number is read off the caption's lines
  (`caseNumbersIn`).
- **Names as a ruling writes them** (`nameCase`): a name in capitals is set
  in ordinary case ("Quarrow Motors, Inc."), LLC and the like, dotted
  initials and a short word with no vowel kept in capitals. A name already in
  mixed case is left as written.
- **Which caption, and once** (`noteRoster`). When a case folder is open
  with ITS OWN key (`keyAnswersFlags`), the first two pages of each document
  (not the combined file, not a quarantined export, at most 80) are read as
  the screen shows them, the real names, and the caption naming the most
  parties is taken, since a later filing says "et al.". A caption with
  another case number does not join it. The folder is read again only when
  its list of documents changes (`ROSTER_SEEN_KEY`, by the folder's id).
  Without the key nothing is read: the export's stand-ins would be taken for
  the parties.
- **Where it is kept** (`keepRoster`, `ROSTER_KEY`): in localStorage under
  the real case number, the newest 300 cases, beside the hearings and the
  typed blanks, which hold real names already. A roster naming fewer parties
  never replaces a fuller one. Nothing is written into the case folder or
  Text Files, so nothing of it is uploaded with the exports. Every name in it
  came back through the key, so it is a name the key binds: where a draft
  goes to Claude, the Claude extension fakes it like any other.
- **In the picker** (`rosterValues`, `rosterChoices`, `startValues`'s
  `given`): for the hearing chosen, by its case number, a blank named for a
  role ({{Plaintiff}}, {{Defendants}}, {{Cross-complainant}}) is filled with
  that side's names joined ("A and B", "A, B, and C") and marked "from the
  caption"; what was typed for the hearing still wins, and a caption's value
  is not remembered as typed. Who is moving is not the caption's to say, so
  {{Moving party}} and every other blank the sheet does not fill offer the
  parties as a list under the box (each party, then each side of two or more
  as one). A line over the blanks names the roster.
- **Not read:** a caption with no court's line; an uppercase "AND" between
  two parties on a side named in the singular; a three-letter abbreviation
  with a vowel in capitals ("ABC" becomes "Abc"). The blank can be typed over.

Tests: `test-roster.mjs` (pure), `test-roster-screen.mjs` (a case folder in
the reader, then the picker).

Tests: `test-snippets.mjs` (pure), `test-text-blocks.mjs` (the picker in
Chromium), `test-desktop.mjs` 11c.
