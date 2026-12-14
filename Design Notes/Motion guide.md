# Motion guide (`viewer/motion-guide.js`, `viewer/motion-guide.html`, `desktop/main.js` "Motion guide")

The owner (2026-12-13): "I want to build a tool that helps me stay on target
with different motion types. I would select the motion type, and it would
have a step by step approach for that type of motion. It would ask me if
specific things are at issue and lead to different steps if they are. This
would integrate with my boilerplate paragraphs, and with my subject matter
guides I build with Claude." No generative AI in it, as with the Text blocks:
a guide is a list the owner keeps, and the tool only shows the part of it his
answers lead to.

- **A guide** is `{ id, name, for, text }`. `text` is an outline, the form
  he edits and the form a file holds: `- ` a step, `? ` a question, deeper
  indent puts a line under the one above, `no:` starts a question's No steps
  (`yes:` goes back), `block:` names text blocks, `guide:` a title and, after
  a bar, an address. Any other line is the note of the item above
  (`parseOutline`). An outline was chosen over a form of boxes because he
  can read it whole, paste it, and have a Claude chat write one from a
  subject matter guide (`FORMAT_HELP`, Settings' "Copy the form", which
  holds nothing of a case).
- **Essentials in the steps, the rest in a side panel** (the owner,
  2026-12-14: "it should have the essentials in the step by step, but
  shouldn't seek to be all inclusive. Instead there should be a side panel
  of other scenarios both generic, like late papers, and specific to that
  motion type. That way, I don't have to click through a bunch of issues
  that don't come up, but I also have a convenient list of issues and
  boilerplate at my fingertips"). A line `+ Title` is a SCENARIO (`kind:
  "extra"`): it is never among the steps (`rows` skips it) and is listed in
  the window's right-hand panel (`scenarioList`, `drawSide`): this motion's,
  then every motion's, which are the scenarios of the guide whose `for` is
  `ANY_FOR` (`ANY_GUIDE`, "Every motion (scenarios)", listed last, never a
  hearing's guide; one of the same words as the motion's own is shown
  once). A scenario's text blocks, and those of its steps, show on it
  without marking it. Its round button marks it as at issue for the hearing
  (`setOn`, the state's `on`): its steps then show under it, are ticked like
  any step, and count in the progress; taken off, its ticks are kept. The
  panel has a search (`findScenarios`; S, Enter marks the first found, Esc
  goes back) and can be put away (`SIDE_KEY`); the button says how many are
  at issue. It is a column of the guide's own window, not a window over it.
  The starters were cut to match: no question among their steps
  (`test-motion-guide.mjs` 8), what was a question is a scenario. A `?`
  question still works for a guide the owner writes with one.
- **`no:`** belongs to the nearest question above it that is indented LESS
  than it (so it stands among that question's steps); only where there is
  none, to a question at its own indent.
- **A step's id is its words'** (`hash`, a second step of the same words
  gets `-2`), so editing the lines around a step keeps its tick and editing
  its wording clears it. A tick under an answer since taken back is kept and
  not counted (`rows` shows only what the answers lead to).
- **What shows** (`rows`): a question's steps appear once it is answered,
  the chosen branch only; a question under a question is asked only then. An
  answered question counts as done (`progress`). After a tick or an answer
  the row held is the next one still open below (`act`).
- **Kept by hearing** (`STATE_KEY`, `stateKey` = the picker's hearing key
  and the guide's id; `keepState`, the newest 300): two cases on the same
  kind of motion never share a tick. With no hearing chosen the guide still
  works, under a key of its own. The hearings and the hearing chosen are the
  Text blocks picker's (`HEARINGS_KEY`, `pdfplusSnippetHearing`), so a block
  opened from a step fills from the same case; Home's button names the
  hearing held on Home, as the picker's does.
- **Which guide** (`guideFor`): the hearing's motion as the sheet words it
  picks a skeleton (`snippets.js skeletonFor`), and the guide whose `for` is
  that skeleton is the hearing's, else the one for "Other motion". A guide
  chosen by hand for a hearing is remembered for it (`PICK_KEY`).
- **The starters** (`STARTER_GUIDES`, one for each skeleton) are stand-ins:
  what to look at, in an order that is a guess, built from shared opening and
  closing steps. They state no law (`test-motion-guide.mjs` 8: no case, no
  section, no three-digit number) and every block they name is one PDF+
  ships (the placeholders' and skeletons' short names). Like the skeletons
  they are always in the library until edited or deleted (`withStarters`,
  `guideRemoved`, `restoreStarters`); the window says "Starter steps" over
  one still as shipped (`isUnchangedStarter`). The owner has not confirmed
  any of their content.
- **A step's block** (`blockFor`: short name, id, then name) is the picker's
  to fill and insert: `openBlocks(find)` opens it at `#find=<short name>`
  (`snippets-ui.js atFind`), which types that into its search and reads the
  hearing again. A block no one has is said on the step and in the editor's
  count, never hidden.
- **A step's guide** opens only a web address (`isWebTarget`), by
  `window.open`, which the desktop shim sends to `openExternal`: a claude.ai
  page goes to a Chrome window of its own. One with no address is shown
  dashed, "(no link yet)". A file on disk is not opened.
- **A step's Claude skill** (`skill: name`, or `skill: name | what to say`;
  `skillRef`, `skillPrompt`). The owner (2026-12-13), of where his subject
  matter guides live: "In Claude (skills or project files)", in his Claude
  project "Draft Tentative Rulings". The chip copies what to say ("Use the
  cite-worksheet skill." unless the line gives its own words) and opens his
  Claude project, whose address he pastes once in Settings (`CLAUDE_KEY`;
  `claudeAddress` takes a claude.ai page only, else a new chat). PDF+ types
  nothing into Claude and sends nothing of a case: he pastes. The starters'
  closing steps name three of his skills (cite-worksheet,
  record-verification, chat-proofread) as a guess at where they fall.
- **What is stored** (`forStorage`): a starter still as shipped is left out
  of localStorage, so a later PDF+'s wording of it reaches him; an edited
  one, his own guides and `removed` are kept.
- **In PDF+** (`desktop/main.js`): `Control+Alt+G` (`applyGuideKey`,
  settings.json `guideKey`, on unless false), `openGuide` a narrow window at
  the right edge, NOT on top unless `guideOnTop` is true (it stays open
  beside the draft, unlike the picker), not a document window, closed with
  the last of those. For the picker's paste it steps aside
  (`guideStepAside`: minimized, then `showInactive` once the paste is sent),
  since the picker pastes into whatever takes the front when it is put away
  and the guide, clicked a moment before, would be that.
- **Not tested on Windows here:** the step-aside and whether the paste then
  lands in Word. If it lands nowhere, the block is still on the clipboard.

Tests: `test-motion-guide.mjs` (pure), `test-motion-guide-screen.mjs` (the
window in Chromium), `test-desktop.mjs` 11e.
