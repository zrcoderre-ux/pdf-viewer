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

Tests: `test-snippets.mjs` (pure), `test-text-blocks.mjs` (the picker in
Chromium), `test-desktop.mjs` 11c.
