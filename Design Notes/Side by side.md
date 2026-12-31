# Side by side (`viewer/split-view.js`)

The viewer's **Side by side** button (`#split-toggle`, `toggleSideBySide` in
`viewer.js`) puts a second PDF to the right of the one on screen. The code is
`viewer/split-view.js`, shared by every page that holds a viewer; the test is
`test-side-by-side.mjs`; the user's page is *Two PDFs side by side* in
`User Guide/Viewer features.md`.

## A second viewer, not a second document

The viewer owns its window: the toolbar, the tools rail and the side rail are
`position: fixed`, the window scrolls (body owns scroll, propagated to the
viewport), and fit width, page turns, the sideways scroll and every overlay
read `window.innerWidth`, `window.scrollY` and the scroll width. Two documents
in one viewer would mean undoing all of that. So each side is `viewer.html`
in a frame of its own, with every tool, its own Save and its own unsaved
changes, and the page that holds the frames lays them out. The viewer knows
only two things: `window.__pdfSplitHost`, which its host sets and the button
calls (`toggle()`), and `window.__pdfViewerSplitShown(open)`, which
the host calls to press the button and say what it does.

## The hosts

`createSplit({ stage, scope, primary, choices, choicesLabel, wire, onLoad,
onChange, exchange })` makes one split. `attach(w)` hands a viewer window the host hook
and a scroll listener; the host calls it for every viewer it puts on the left.

- **PDF mode** (`text-reader.js`, `pmSplit`). `stage` and `scope` are
  `#pdf-mode`, so every frame of the folder is narrowed, whichever is shown;
  `pmMakeFrame` attaches each. `choices` is the folder's PDFs but the one
  shown. `wire` gives the frame beside PDF mode's keys (Ctrl+Shift+M,
  Alt+PageUp/PageDown). It is not in `pmFrames`: `pmShow` never hides it, and
  the wheel past its end, its auto-scroll and its Find stay in its own PDF.
  Its unsaved changes are owed like a PDF mode frame's (`pmSplitUnsaved`:
  `beforeunload`, the toast on the way back to the text), Re-run PDF-Linker
  saves it only when it is the folder's own file (`isSameEntry` against the
  folder's handle), and `exitPdfMode` re-reads it for the PDF pane if it saved
  a folder PDF (`pmSplitRec`, its stamp from `onLoad`). The reader's capture
  `keydown` stands down on the card (`.pdf-split-pick`), which is in the
  reader's own document.
- **The app's tab** (`pwa/app-web.js`, `splitFor`). One split per PDF tab,
  made when the tab is fed; `scope` is the tab's own frame and `stage` is
  `#tab-views`, which every tab shares, so each split's frame and divider are
  hidden by `setVisible(false)` (visibility, not display: a viewer out of
  display measures its overlays at zero) whenever its tab is not the one
  shown or Home is open (`updateChrome`). `choices` is the other PDF tabs, by
  their file as it is on disk (`tabChoice`; "as saved" where the tab holds
  changes). `tabHasUnsaved` counts the split's, so closing the tab and moving
  it to a window ask about it; a moved tab arrives without its split.
- **`split.html`** (`split.js`). The extension's viewer is a tab of its own
  with nothing around it, so `toggleSideBySide` moves it: to
  `split.html?file=<address>`, or with `?stash=1` after putting the dropped
  File (and its handle, if any) in IndexedDB (`stashFile`, `takeStash`; both
  are structured-cloneable, and it is one slot, so a cancelled move leaves
  only one behind). The left frame opens the PDF again and the split opens at
  once. The move is an ordinary navigation, so the viewer's `beforeunload`
  asks about unsaved changes. The page takes the left document's title, which
  is what a print is named after. `split.html`, `split.js` and
  `split-view.js` are in the manifest's web-accessible resources like the
  rest of the viewer's files.

## Layout

`scope` wears `pdf-split-on` and `--pdf-split-at` (a percentage of `stage`).
The injected stylesheet (`CSS`, `addStyle`) narrows `scope`'s frames, or
`scope` itself when it is a frame, to the left of the divider, and sets the
second frame and the card to its right. They are `!important` because each
host already places its frames with `inset: 0; width: 100%` (PDF mode's by
id). A frame is a replaced box and does not stretch between `left` and
`right`: its width and height are given, or it is 300 by 150. The divider
(`.pdf-split-bar`, `GAP`, 30px) is as wide as its buttons, which used to
stand over the left PDF's scroll bar (the owner, 2026-12-29: "the side by side
pdf tools overlap the scoll bar"). They were not moved right instead: the
right PDF's line numbers stand 8px from its edge (`INK_PAD`). It drags with pointer capture; while it is held,
`pdf-split-dragging` takes pointer events off every frame of the stage so the
pointer is not lost to one. Double-click halves. The fraction is kept in
`localStorage` (`pdfSplitAt`), between 0.2 and 0.8. Each viewer refits on its
own resize, as it does for a window.

## Where a page stands sideways (`sidewaysStart` in `viewer.js`)

The owner, 2026-12-16: "side by side in pdf mode should automatically adjust
the positioning so that no words are cut off, moving the pdf over such that
it is the white margin, to the left of the pleading numbers that is cut off
(any watermark or letters in that margin can be cut off, but not the margin
numbers themselves)."

Each viewer has half the window, so at a zoom that is not a fit the page is
wider than its room, and at scrollX 0 (where a new document stands, edge
"start" of the sideways hold) the words at the right were out while the blank
left margin was in. In a split (`inkLeft.split`, set by
`__pdfViewerSplitShown`, so both sides and every host) the "start" edge is
`sidewaysStart()` instead of 0: the page is moved over until its ink is
`INK_PAD` (8px) inside the room's left edge, or until its right edge is in
(the scroll's end), whichever comes first. So the left margin is cut only as
far as the right side needs, and never past the numbers; a half too narrow
for numbers and words both is zoomed out (below).

- **The ink's left** is the document's, not the page's, so the view does not
  move sideways from page to page: the least left edge of the margin numbers
  over the pages that have them (`detectLineNumberSpans`, already read by
  `capturePageReference`; a firm's name up the margin or a watermark left of
  them is not counted), or, where no page has them, of every page's text.
  Kept in page units in `inkLeft.numbered` / `inkLeft.text`, emptied at a new
  document, filled as each page's text lands (`noteInkLeft`, which holds
  again where the start moved), so a scan's is known once it is recognized.
  An exhibit behind a pleading whose text starts left of the pleading's
  numbers is cut there; the reader scrolls.
- **Too narrow for both: zoomed out** (`fitInk`, `inkFit`). The owner, the
  same day, of a half too narrow for the numbers and the whole line: "zoom
  out in that case." The ink's right is the rightmost text over the same
  pages. Where the ink (left to right, `INK_PAD` each side) is wider than the
  half, the view is zoomed to fit it, standing at the start; the reader's
  zoom is kept in `inkFit.base` and the view is the lesser of it and the fit,
  asked again when the half's width changes (the frame's `resize`), when the
  ink moves by more than 3 points (a rebuild at another zoom measures it a
  point apart, which must not undo a reader's zoom), and when the split opens
  or closes, so a wider half and a closed split go back to the reader's zoom.
  The fit is never written to `localStorage` (`setZoom`'s `fit`); any zoom
  the reader makes clears `base` and stands until the half next changes
  width. Fit width and fit page are left alone.
- **The reader's own place wins.** A sideways scroll to anywhere but the
  start is held as before (`takeSideways`), the far left included, so a
  reader who went back to look at the margin is not moved again by the
  divider. Outside a split the start is 0, as it was. A fit zoom never has a
  page wider than its room.

The test is `test-split-margin.mjs`.

## The card

`begin()` opens the split at once with the card (`.pdf-split-pick`) where the
second viewer will be: the host's choices, then **Open a PDF…**. A handle
from `showOpenFilePicker` where there is one, so Save writes in place; a
plain `<input type=file>` where there is not (and in the tests, which cannot
answer the File System Access picker). The divider's folder button brings
the card back over a PDF already there; loading another asks first if that
one is unsaved, then reuses its viewer (`__pdfViewerLoadLocal` again, after
`__pdfViewerUnregister`). Close on an empty card closes the split.

A viewer's own Side by side button, pressed while the split is open, brings
the card too (`pressed()`, the host's `toggle`), rather than closing as it
once did. The owner, 2026-12-16: "I should be able to switch which pdf is in
the side by side withouth aving to first close side by side." Over a PDF
already shown, the card says which one it replaces, marks it in the list
("on the right now"), and carries **Close side by side** (`.pdf-split-end`);
a second press puts the card away (`cancelCard`). The divider's × still
closes at once. The left side is not switched here: PDF mode's ‹ › do that,
and in the app and `split.html` the left is the tab's own PDF. (Swap sides puts
either PDF on the right, where the card can replace it.)

A record cite opens its PDF beside with no card (`show`; "Record links.md").

## The same PDF twice (`viewer/twin-view.js`)

The owner, 2026-12-30: "I should be able to open a second copy of a pdf in
side by side mode (for cases where I want to look at different parts of the
same pdf side by side". The card's first choice is **This PDF again**
(`.pdf-split-again`, `loadCopy`), in every host. It opens at the page the
first is on, from the bytes the first viewer holds (`__pdfViewerCopy`), so a
PDF opened from a link or behind a password needs neither again.

Two viewers of one file would be rival copies of it: the second one saved
finds the file changed on disk, and overwriting drops what the first saved.
So the two are linked as one document (`window.__pdfTwin` in each):

- **Annotations.** The whole set, its undo history and whether it is unsaved
  go to the other side 60 ms after a change (`share`, `takeShared` in
  `annotations.js`). Both hold the same bytes, so an `origRef` means the same
  annotation in each. Before anything is done in one viewer (`pointerdown`,
  `keydown`, `focus`, captured on the window) the other is settled: a text box
  or note still being typed there is finished and sent, so the two never
  change the set at the same time.
- **The bytes.** Everything that writes the document reads it back through
  `reloadEditedBytes`, which hands them on (`Twin.reloaded`) with the handle,
  the on-disk stamp and the name; the other side reads them in place, keeping
  its page. What arrives meanwhile waits its turn (`inTurn`). A document
  reopened from disk after the "changed on disk" question goes over too.
- **Each side's own:** page, zoom, pages turned on screen only, Find,
  proposed redactions.
- **Unsaved changes are asked about once.** The split's `hasUnsaved` is false
  while its viewer is a copy, and the copy's `beforeunload` stands down: the
  first viewer has everything. `unlink` (another PDF opened in either, the
  split closed) sends what is pending first.
- **Linked however it came about.** A viewer says when it has read a document
  (`pdfviewer:loaded`), and `relink` links the two sides where their handles
  are one file: PDF mode's ‹ › reaching the PDF already beside, a record
  cite into its own PDF. Not where both have unsaved changes, or one has and
  the bytes differ; Save's own question is for that. The same file in two
  tabs of the app is not linked.

The tests are parts D and E of `test-side-by-side.mjs`.

## Swap sides

The owner, 2026-12-17: "Add a button that flops the right and left
positionining of the two pdfs open side by side." And on 2026-12-31, of that
button moving only where each stood: "it should be a complete flip, with the
controls for the origianl pdf now controling the pdf on the left side." So the
divider's ⇄ (`swap()`) trades the two sides' ROLES, and nothing on screen or
in the code is "flipped" afterwards: the left is always the host's PDF, the
right always the second viewer, whatever swaps came before.

- **What moves.** The two frames keep their places in the page (a moved
  iframe reloads) and trade the class `pdf-split-second`, so each PDF keeps
  its page, zoom, sideways place, tools, Find and unsaved changes; `at`
  becomes `1 - at`, so each keeps its width too. The card is put away. A
  comparison on screen is made again (red is the left, green the right).
- **The host's `exchange(now, was)`** takes the second viewer as its own and
  answers what the one it had shows. No answer, no swap. The button is off
  until there are two PDFs, and does nothing while either is loading.
  - *PDF mode* (`pmExchange`): the frame goes into `pmFrames` under its
    folder name and `pmAt` stands on it, so the bar's name and count, ‹ ›, the
    list, Find through the folder, scrolling on, 🔗 Record cites and the page
    notes are the left PDF's. `pmWire` and `recordHostOn` are on both
    viewers and ask which side they are on as they are used. The PDF may be
    open already in a frame out of sight: that one goes, its unsaved changes
    first handed over (`__pdfTwin.link`); where both hold changes the swap is
    refused with a message.
  - *A PDF from outside the folder* is stood in `pmList` after the one it
    changed places with (`guest`): ‹ › step off it and back, the list names it
    after the folder's own and it cannot be ordered. It takes no page notes,
    and Re-run PDF-Linker does not save it. It leaves the list when it is
    swapped back, or with the folder.
  - *The app's tab*: `tab.iframe`, `handle` and `file` change, so the tab's
    name, a print's name, a move to a new window and closing the split (which
    leaves the PDF on the left) all follow. *`split.html`*: the page's title.
- One PDF on both sides swaps the same way; the link between the two
  (`twin-view.js`) does not change.

## Scroll together

Off by default. Every attached viewer and the second one report `scroll`;
`last` keeps each window's last `scrollY`. With the link on, a scroll of the
left or right viewer moves the other by the same distance in pages: times the
ratio of the two `.page-wrapper` heights at mid-screen, so documents at
different zooms keep page for page. The position it moved the other to is
kept in `expect`, and the scroll event that comes back from it is recognized
and not passed on. In PDF mode the left viewer changes with ‹ ›; the first
scroll seen from a new one (`lastLeft`) is its landing, a new starting point,
not a scroll to pass on.

## Compare

The divider's Compare button (`compare()` in `split-view.js`) marks what the
PDF on the right removes, adds or changes in the text of the one on the left.
Three files, and the tests are `test-text-diff.mjs` (node) and
`test-compare.mjs` (browser, two versions of an invented order on pleading
paper).

- **`viewer/text-diff.js`**, pure. `compareDocuments(pagesA, pagesB)` takes
  each document as `[{ pn, raw, w, h, pieces }]` and returns the changes
  (`kind`, each side's `text`, `page`, `spans` to paint and `at` to stand on,
  and the words `before` and `after`) and the counts.
  - *Words, not lines* (`wordsOf`, `wordKey`): two versions break their lines
    and pages in different places. A word a font change cut into two pieces
    is one word only where the second piece stands where the first ends (a
    margin number glued to its line in the text is not); "judg-" at a line's
    end with a lower-case word opening the next is "judgment"; a hyphen
    inside a word is not compared, so the compound reads the same hyphenated
    at the line end or not; quotes, dashes and ligatures compare plain.
    Capitals count.
  - *Furniture* (`furniture`): eight or more one- or two-digit numbers by
    themselves in the left eighth of a page are its numbered margin; a line
    whose middle is in the top 6% or bottom 8.5% of the page is furniture
    when it is a page number, or when half the pages (two at least) carry it
    with its digits blanked. A low line only one page has is text. Left out
    of both sides by default; the list's checkbox compares them
    (`pdfSplitCompareAll` in `localStorage`).
  - *The diff* (`matchSequences`): common prefix and suffix, then patience
    anchors (words standing once in each stretch, in their longest common
    order), then each stretch with no anchor solved exactly (`lcs`) up to
    `DP_MAX` cells, and one past that reported whole. Anchors come FIRST even
    where the exact solver could take the stretch: the longest common
    subsequence of two paragraphs that changed places threads through every
    "the" and "of" they share (97 edits in the test's moved block, against
    two). The work is an explicit stack, not recursion.
  - *Tidying* (`editsOf`): a run of equal words shorter than the edits on
    both sides of it joins them; an insertion or removal between text that
    repeats is slid to start after a sentence's end. `compareDocuments` then
    groups edits two words apart or less into one change to step through,
    each edit still painted by itself.
- **`viewer/compare-marks.js`**, in each viewer (`window.__pdfViewerCompare`:
  `ready`, `read`, `paint`, `show`, `clear`). It reads the text layers, as
  Find does (`indexTextLayer`, so recognized scans are in), with each text
  node's box on its page for the furniture test. A place is a page number and
  an offset into that page's joined text, which is what lets
  `pagesRebuilt()` put the marks back after a zoom. Marks are Ranges under
  `::highlight(compare-removed | compare-added | compare-current)`; nothing
  is added to the page or the PDF. `ready()` is `pagesTextReady` in
  `viewer.js`: false from a new document or a rebuild until every page's
  text, recognized ones included, is in.
- **`split-view.js`** waits for both viewers to be ready, runs the diff in
  the host's realm (the pages are plain objects), hands each viewer its
  side, and draws the bar (`.pdf-split-compare`, over the foot of the
  wider half, the right one when they are equal, so it covers neither scroll
  bar; the frames keep their size). `go(i)` shows the change in both viewers and
  records where it left each in `expect`, so Scroll together does not pass
  the jump on. A comparison is of two particular viewer windows: PDF mode's
  ‹ › putting another PDF on the left ends it at the next step
  (`stillThese`), and loading another PDF on the right ends it at once.

