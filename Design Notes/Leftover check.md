# Leftover check (`viewer/markers.js`, `viewer/markers.html`, `desktop/main.js` "Leftover check")

The owner (2026-12-13), of "Before you finish, scan your draft in Word for
"[ ]", "XX", "TK", or unfilled fields": do it. No generative AI: the check
is a list of patterns, and it says what it found and nothing about whether
the draft is right.

**Why the clipboard.** He drafts in Word and in the Claude chat, and PDF+
can read neither. So the draft is what he copied there (Ctrl+A, Ctrl+C), and
the check, like the Text blocks picker, is a window of PDF+'s that comes up
over the program in front on one key. PDF+ does not press Ctrl+A and Ctrl+C
in the other program for him: sent to Word, they leave the whole draft
selected under his next keystroke. A .docx is not read from disk either: the
draft in Word may not be saved, and a ruling in the chat is no file.

- **What is a leftover** (`scan`, one find a place, the earlier start and
  then the kind higher in this list winning an overlap):
  - `field`: `{{Name}}` still in braces, or `[Name]` where a block of the
    Text blocks library has a blank of that name (`fieldNames`; `fill` in
    `snippets.js` writes an empty blank that way). The placeholders' blank
    names count beside the owner's.
  - `empty`: `[ ]`, `[___]`, `[?]`, `( )`, `(??)`.
  - `note`: a bracket that opens with a drafter's word, whatever its
    capitals (`NOTE_START_RE`: date check, check, cite, verify, confirm,
    insert, add, fix, pin, need, placeholder …), or any bracket all in
    capitals with two letters or more and no digit: `[DATE CHECK]`,
    `[RECORD]`.
  - `word`: what Word leaves where a field was never filled or broke
    ("Click or tap here to enter text.", "Error! Reference source not
    found.", `«Merge field»`).
  - `custom`: the owner's own list, a whole word whatever its capitals
    (`DEFAULT_CUSTOM` is "DATE CHECK" until he changes it).
  - `tk`: TK, TBD, TODO, FIXME, in capitals, standing alone.
  - `xx`: XX, XXX or xxx standing alone or against digits and signs
    ("$XX", "XX/XX/2026").
  - `blank`: three underscores or more, two question marks or more.
  - `highlight`: text still highlighted. Word's copy says so in its HTML
    (`mso-highlight`, a yellow `background`; `styleHighlights`), and
    `markers-ui.js` reads the runs off the parsed HTML (`highlightsOf`,
    `highlightRuns`); each is placed at its next standing in the text.
- **What is not.** A ruling's own brackets: `[T]he`, `[the vehicle]`,
  `[citation]`, `[Citations.]`, `[sic]`, `[PROPOSED]` (`BRACKET_OK`),
  `[¶]`, `[fn. omitted]`, and a capitals bracket with a digit (`[EXHIBIT
  7]`, `[UMF 12]`), which is a record cite more often than a note. "Article
  XX", "Title XXX", "Vol. XX" are Roman numerals (`ROMAN_LEAD_RE`).
  "citation" is not "cite".
- **Never flag this** (`IGNORE_KEY`): a find's exact words, left out of
  every later check and counted in the head ("2 never flagged"); Settings
  lists them and brings one back. It is the answer to a false find, since
  the patterns cannot know a party is called "TK Holdings".
- **The window** (`markers-ui.js`): the count large, the kinds beneath, then
  what was checked ("Checked 2,431 words you copied, starting …"), so a copy
  of the wrong thing is seen. Under 40 words it says the copy is too short
  to be the draft. Each find is shown in the words of its own line. A click
  on one copies its words for Word's Find (Ctrl+F, Ctrl+V); `lent` is that
  copy, which the window never then checks as a draft. Enter or Check again
  reads the clipboard; a paste into the window (Ctrl+V) is checked wherever
  it runs; Esc closes.
- **Nothing of the draft is kept.** Only the owner's markers (`CUSTOM_KEY`)
  and the never-flagged texts are in localStorage; `test-leftover-check.mjs`
  checks that.
- **In PDF+** (`desktop/main.js`): `Control+Alt+J` is a `globalShortcut`
  while PDF+ runs (`applyCheckKey`; where another program holds it,
  `keyWorks` is false and Settings says so; settings.json's `checkKey`, on
  unless false). J because Word has no Ctrl+Alt+J: Ctrl+Alt+M is its
  comment, K its AutoFormat, L its list number. `openCheck` makes the
  window narrow, on top, at the right edge of the screen the pointer is on,
  so the draft stays readable beside it; pressed again it brings the one
  window forward and has it read again (it reads on every focus). The
  clipboard is read in the main process (`pdfplus:check-read`, text and
  HTML) and only for that window: no other page of the app is handed what
  the owner copied. It is not a document window (`documentWindows`) and it
  closes with the last of those, so it never keeps PDF+ running by itself.
- **Elsewhere** (the PWA) the window is a pop-up; a browser reads the
  clipboard only on a press, so Check again or Ctrl+V starts it.
- **Not tested on Windows here:** what Word puts on the clipboard for a
  highlight (the test uses the `mso-highlight` spans Word is known to
  write), and the key against Word itself.

Tests: `test-markers.mjs` (pure), `test-leftover-check.mjs` (the window in
Chromium), `test-desktop.mjs` 11d.
