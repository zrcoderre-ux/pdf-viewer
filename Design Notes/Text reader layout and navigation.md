# Text reader: layout and navigation

### A PDF's SIZE, not just how many there are

Counting documents cannot tell a folder of pleadings from a folder of scanned
exhibits. A scan is forty megabytes a file, and what it costs while it is open
is far more than that: the bytes, the worker's parse of them, and — the large
one — every page that has been DRAWN, since pdf.js decodes a page's image at
the resolution it was scanned at (fifteen megabytes for a letter page at 300
dpi) whatever size the canvas it goes into. Measured in Chromium over four
19 MB / 100-page scans, rendering a hundred pages and never handing them back
costs 677 MB; handing each back as it goes costs 62 MB.

So, past the window above:

- **A budget of bytes.** `pdfBytes` remembers what each PDF weighed (kept
  after it is closed, like `pdfSizes`), `pdfSize` guesses an unopened one at
  the heaviest seen in this folder, and `pdfsInUse` takes the window in
  priority order — on screen, then the worksheet's next pages, then what the
  reading is near — stopping at `PDF_BYTES` (48 MB), with the first always let
  in since a document cannot be read without its PDF. `trimPdfs` keeps the
  `PDF_HELD` spares only while the budget still holds, so a folder of scans
  holds none and a folder of pleadings holds three as before. A folder of
  40 MB exhibit sets ends up with ONE PDF open while it is read.
- **A cap on pages drawn at once** (`DRAWN_MAX`, 6). The observer's margin
  normally keeps three or four, but reading fast down a long document leaves
  more behind than it lets go of — fourteen, measured. `noteDrawn` counts them
  oldest-first and gives back the oldest ones nothing is looking at, never one
  on screen and never one being drawn again.
- **Pages handed back to pdf.js** (`releasePage` → `page.cleanup()`). It
  refuses, by answering false, while a page is still drawing, so a page that
  will not go joins `pagesToRelease` and is asked again when the scrolling
  settles. `releasePagesIn` hands back every page a box is holding before the
  box is thrown away — a pane rebuilt at every document is otherwise the whole
  case kept a page at a time — and `readPdfGridNow` hands each page back as
  soon as it has read its text, since the grid reads every page of the PDF.
  `trimPdfs` also tells an open PDF with nothing of its own on screen to put
  down what it was holding (`pdf.cleanup()`), swallowing the refusal it
  answers with while a page is drawing.
- **A reel ceiling in PAGES** (`REEL_MAX_PAGES`, 600) beside the one in
  documents: twenty-five one-page proofs of service and twenty-five
  hundred-page exhibit sets are not the same reel. `reelTrim` now sheds
  between TWO members as well, which is where two two-hundred-page documents
  live.

Measured over four 38 MB / 200-page scans read end to end: peak 1335 MB → 1163
MB and two PDFs open → one; over six 34 MB files: 898 MB → 644 MB and six open
→ two. `__textReaderPdfQueue` reports the bytes against the budget and the
pages drawn against the cap; `__textReaderReel` reports what the reel is
carrying.

### Side by side, drawn in the order it is looked at

Measured in Chromium against a generated case folder — a 300-page pleading
export and its PDF, a 100-page 38 MB scanned exhibit, and forty 8-page filings
with a `Combined Text.txt` naming them all — with side by side on. Five things
stood between the reader and the PDF page they had scrolled to:

1. **The PDFs' fonts relaid the whole text column.** pdf.js loads a PDF's
   fonts as FontFaces into `document.fonts`, and Chrome answers any change to
   that set (a font added as a page is first drawn, the fonts removed by
   `cleanup()` and `destroy()`) by laying out every line of the document again
   — sixty thousand layout objects on the combined file, a third of a second
   each time. Every hop to another member's PDF, and every trim that told a
   PDF off the screen to put its fonts down, paid it. pdf.js now gets a hidden
   same-origin iframe's document as its `ownerDocument` (`viewer/pdf-fonts.js`,
   `fontDocument`, shared with the viewer): the fonts go into THAT set, and a
   page is drawn on a canvas of that document and copied onto the pane's
   (`renderPageOnto`). Checked pixel for pixel against a plain render,
   embedded and non-embedded fonts, in the hosted page and in the unpacked
   extension. **Every pdf.js `page.render` must draw on a canvas of that
   document** — on one of the page's own, a font embedded in the PDF is not
   found and its text comes out in a fallback (27,000 pixels of difference on
   a one-page test; see "Things to know").
2. **A new pdf.js worker per PDF.** `getDocument` starts (and `destroy`
   ends) a worker for every document it opens unless handed one: two
   megabytes of script compiled into a new thread, 95 ms an open. One
   `PDFWorker` is shared (`sharedPdfWorker`), 4 ms an open.
3. **The pages beside the screen were drawn before the page on it.** Every
   slot within `PDF_MARGIN` asked at once, in DOM order, and pdf.js serves
   in order: a jump to page 50 of the scan decoded pages 48 and 49 first.
   A slot ON screen now draws at once and one only near it waits its turn
   (`drawTurn`, `DRAW_AHEAD` = 1, nearest first, below before above). Whether
   a slot is on screen comes from the observers, never from a layout read:
   the pane and inline observers' own entries (`entryOnScreen`, since the
   order two observers report in is not promised) and `screenObserver`. And
   `releaseCanvas` now clears `data-want`: the mark outlived the release, and
   `fitSlot` redraws every slot carrying it, so a resize redrew every page the
   reading had ever passed.
4. **What could wait did not.** The measuring and the grid queued behind a
   PDF's open ran while the page on screen was still drawing, and the sizes
   landing laid the whole document out again first (400 ms on the 300-page
   export). Those jobs are `later`: while a page on screen is drawing
   (`drawingSeen`) the queue runs only opens (`nextPdfJob`), up to
   `DRAW_WAIT_MAX`. The measuring is a job per batch of 32, so a thousand-page
   PDF no longer holds the queue while another PDF's page waits to be opened,
   and `sizeSlotsFor` asks for the layout pass only where a slot's height
   actually changed.
5. **`fitSlot` opened a PDF to size a slot.** The layout pass fits every slot,
   and a slot whose page size was not known opened its PDF to find out — on
   the combined file, all forty PDFs queued at once (70+ jobs), each opened
   and closed again by `trimPdfs`, with the page on screen behind them. A slot
   nobody has asked to see now stands at the folder's paper
   (`pageRatioGuess`) until its PDF is opened for a reason of its own.

Two smaller ones: the PDF matching an export's own name is asked for before
its text is built (`openPdfAhead`), so the worker starts and the file is read
during the build (about 90 ms on the 300-page export); and `pdfTrimSoon` runs
at most every half second WHILE the reading moves instead of half a second
after it stops — with opens now cheap, reading straight down the combined
file without pausing held all forty PDFs open until the scroll stopped (41
open → 11 at most, 6 or 7 once it settles).

| side by side | before | after |
|---|---|---|
| 300-page export, first PDF page drawn | 2,592 ms | 1,510 ms |
| 300-page export, jump to a page | 86–94 ms | 25–37 ms |
| 38 MB scan, jump to a page | 1,043–1,259 ms | 351–382 ms |
| combined file of 40, jump to a page | 814–980 ms | 35–88 ms |

A scanned page's 350 ms is now the page itself: pdf.js 4.6 decoding a
300-dpi JPEG in its own worker.

### The PDF viewer draws what is looked at (`viewer.js`, `viewer.css`)

The viewer used to DRAW every page as a document opened, one after the other,
and keep every canvas: a 300-page brief was 300 bitmaps (well over a gigabyte
at 150%), and its citation links — which need only the text layers — waited
for the last of them. `renderAllPages` now builds each page's box, text layer,
links and highlights as before and leaves its canvas empty (0 × 0, so it holds
no bitmap; the wrapper's own size holds the page's place). Two observers with
the viewport as their root (`root: document`, so the margin also holds inside
the hosted app's iframe) draw a page when it comes within `DRAW_MARGIN` of the
screen and hand its bitmap back, with `page.cleanup()`, when it goes further.
A page on screen is drawn at once; the ones only near it wait until nothing on
screen is drawing and go one at a time, nearest first (`pumpPageDraws`).

The consequence the operator agreed to: **a print carries only the pages near
the screen drawn**; the rest print as their boxes. Printing from the viewer is
for looking at the page in front of you, which is always drawn.

Drawing late made the font problem above the viewer's too: a page far into a
document drawing with a font nothing before it used (an exhibit set in another
face) walked all 300 text layers — a 360 ms hold on the first visit to such a
page. The viewer opens its PDF into the same fonts' document
(`pdf-fonts.js`), so its page canvases, the thumbnails, the thumbnail cache,
the redacted copy and OCR's recognition image are all drawn by way of it.

`.page-wrapper` also takes `content-visibility: auto`: it carries its own
width and height, so a skipped page keeps its size, and a page is not painted
until it comes near the screen. The screen is byte-identical, a print carries
the same pages, and everything that floats over a page hangs off `<body>`, so
the containment has nothing to clip.

| PDF viewer | before | after |
|---|---|---|
| 300-page brief, page 1 drawn | 0.34–0.41 s | 0.40–0.47 s |
| 300-page brief, every page set up (links placed) | 17.3–19.7 s | 3.2–3.4 s |
| 100-page 38 MB scan, every page set up | 39.4 s | 1.3 s |
| 300-page brief, bitmaps held after opening | 300 | 2 |
| a jump to a page bringing new fonts, longest hold | 495 ms | none |

A jump to a far page of a SCAN now costs that page's decode (under a second
at 300 dpi), where before every page had been decoded up front.

What is left, largest first: opening a long export in the reader still holds
the thread about a second (300 pages) — the text is laid out once without the
pane and again beside it; and a scanned page's decode is pdf.js 4.6's own JPEG
decoder.

### Nothing holds the thread while pages wait to be drawn (`viewer.js`, `citation-linker.js`)

A page's bitmap is drawn on the main thread, so anything that holds the
thread holds the drawing. Profiled on a 300-page brief at 2×, two did:

- **The selection guard** (`resetTextLayerEnd`). Every click and every
  `selectionchange` put each page's `endOfContent` block back with
  `appendChild`, even where it already stood last — 300 text layers
  re-laid-out, about 300 ms each time, and the pages a jump had just brought
  on screen waited behind it. A layer already at rest is now left untouched.
- **Placing the citation links** (Pass 3 of `renderAllPages`). `rectsForRange`
  rebuilt the page's span text, haystack and offset map for every citation,
  and each overlay written between two measurements made the browser lay the
  page out again: four seconds in one unbroken loop, during which a page
  scrolled to stayed blank. `placeLinksForPage` now builds the page's index
  once (`textLayerIndex`), measures every citation before writing any overlay,
  and Pass 3 goes outward from the page being read, handing the thread back
  every 12 ms. `rectsForRange` still builds its own index when called without
  one, and how it matches a citation to the DOM is unchanged.

| PDF viewer, 300-page brief at 2× | before | after |
|---|---|---|
| a jump into the document, until the pages on screen are drawn | 270–400 ms | 100–150 ms |
| every page's links placed | 6.2–6.7 s | 2.1–2.6 s |
| `rectsForRange`, main-thread time over the open | 3.7 s | 0.09 s |

### The page is drawn in the screen's own pixels (`viewer.js`)

A page's canvas used to be sized to the page's CSS size, one bitmap pixel to
the CSS pixel, whatever the window's `devicePixelRatio` — the display's scaling
times the browser's zoom for the site. On any window not at exactly 1× (a
Retina or 150%-scaled screen, or a window zoomed to 110%) the browser stretched
that bitmap to fit, and every word on the page came out soft beside Acrobat.
The thumbnails and the text reader's page pane already drew at the ratio; the
viewer's own pages never had. `drawPage` now sizes the canvas at the page's
size times the ratio (`pageOutputScale`), shows it at the page's CSS size, and
has pdf.js draw through a matching `transform`. Past `MAX_PAGE_PIXELS`
(4096 × 4096, 64 MB of bitmap) the ratio is let down toward 1, never below it:
a page at 600% on a Retina screen would otherwise be a quarter of a gigabyte.
When the ratio changes — the window goes to a screen of another scaling, or the
browser's zoom is changed — every page drawn at the old one is drawn again
(`redrawForPixelRatio`).

The extension and the installed app draw the same bitmap at the same ratio,
checked pixel for pixel in Chromium; the app's iframe changes nothing. Chrome
keeps a zoom per site, though, so the two windows can sit at different ratios
on the same screen, and before this the one not at 1× was the soft one.

Measured in Chromium on a Letter page at 150% (918 CSS px wide); edge contrast
is the mean step in brightness between neighbouring screen pixels over the
type, and falls as type blurs:

| ratio | bitmap width before → after | edge contrast before → after |
|---|---|---|
| 1 | 918 → 918 | 8.86 → 8.86 (unchanged) |
| 1.25 | 918 → 1147 | 6.04 → 7.33 |
| 1.5 | 918 → 1377 | 5.05 → 5.83 |
| 2 | 918 → 1836 | 3.66 → 5.14 |

### Side by side: one size beside its PDF page, drawn in the screen's own pixels (`text-reader.js`)

Two things let a text page and its PDF page stand at different sizes, and three
let the PDF page come out soft.

**The labels were levelled against themselves.** A text page's label can wrap
(a REVIEW clause on a narrow sheet) where the slot's "PDF p. N" does not, so
`applyMatchedLayout` levels the two to the taller. It read each label's height
with whatever height the pass before had written still on it: a slot label
levelled up read back as tall as it was made, the next pass found the pair equal
and took the levelling off, and the pass after put it back — every other pass a
line's height out of step. Once the wrap went away (a wider window, a zoom), the
stale height was the taller one and was handed across for good. Each pass now
clears what it set, reads both labels at their own heights with
`getBoundingClientRect` (a pixel rounded away per page drifts the columns), and
levels from there.

**A label holds its buttons** (`.page-label { display: flow-root }`, 2026-10-22).
The page's buttons (⇄ PDF, ⇄ Raw, ⊘ Did not OCR, ✎ Use my text, # Number
lines…) float right, and on a narrow sheet (side by side, a small window) they
wrap. The label did not contain its floats, so the wrapped row hung below it,
under the page: on a page shown ⇄ Raw the sheet's "The file with your unsaved
edits" line covered ⇄ Text, the button that turns Raw off. Now the label grows
to hold them, and the levelling above keeps its PDF page's label level with it.
Test: `test-raw-edit.mjs` case 4.

**…in one row** (`.page-tools`, 2026-11-02). Floated one by one, the buttons
that did not fit beside a long REVIEW note dropped to a row of their own, #
Number lines most often. They are now held in one span, `.page-tools`, put
FIRST in the label (`lab.prepend`, before the label's words) and floated right
as one flex row (`row-reverse`, so ⇄ PDF, the first built, stays at the
right; `nowrap`; the buttons' own floats and margins off, `gap` between).
Being first, the row stands on the label's first line and the words wrap
beside it to the left. 💬 n (`paintComments`) joins the row, last and so
leftmost. Every query for a button is a descendant one (`.page-label
.num-page`), so the wrapper changes none of them.

**A shed page was pinned at the wrong height, beside a slot of the wrong
width.** `shedMember` took the page off the grid (`clearMatched`) and THEN read
the height to pin, which was whatever its text came to flowing off the grid; and
`applyMatchedLayout`, which passes over shed pages, sent their slots back to the
pane's own width, which differs from the page's wherever the two columns differ
or the reader is zoomed. The height is now read before the grid comes off, and a
shed page's slot takes the page's width and, like a slot with no PDF page, the
page's pinned height (cleared again when the page is built back).

Measured in Chromium, a pleading with REVIEW clauses on two pages, and a reel of
four ten-page filings:

| side by side | before | after |
|---|---|---|
| narrow window, a REVIEW page (text / PDF height) | 498 / 482 | 498 / 498 |
| the window widened again | 561 / 530 | 530 / 530 |
| then zoomed in a step | 580 / 611 | 580 / 580 |
| reel of four, pairs of different size | 30 of 40 (a legal page pinned at 2,475 beside 906) | 0 of 40 |

**The PDF page in the screen's own pixels.** The pane drew at
`devicePixelRatio` already, but showed the bitmap at the page's CSS size. Where
that size times the ratio is not a whole number (most sizes, at any ratio but a
whole one), the bitmap lands on a pixel more or fewer than it has and the
browser resamples the whole page to fit; which pages that hits depends on where
each falls on the screen's grid. The ratio was also held to 3, and a page drawn
before the ratio changed (the window moved to a screen of another scaling, the
zoom changed) stayed drawn at the old one until it happened to be drawn again.
`drawPage` and `paintWarm` now size the canvas through `sizeCanvas`: the bitmap
at `pageOutputScale` (moved to `pdf-fonts.js` and shared with the viewer, so the
pixel cap is the viewer's 4096 × 4096 rather than a ratio of 3), shown at
exactly `canvas.width / scale`, never taller than the box. The box — the sheet —
is the page's height rounded, the arithmetic the text page beside it is given,
so the two columns still agree to the pixel. `watchPixelRatio` (also shared)
redraws every slot drawn or being drawn when the ratio changes.

| ratio | before | after |
|---|---|---|
| 1.1 | 2 pages of 10 shown resampled | 0 of 10 |
| 1.25 | 1 of 10 | 0 of 10 |
| 1.5 | 5 of 10 | 0 of 10 |
| 1.75 | 10 of 10 | 0 of 10 |
| 1 → 2, a 602 px page already drawn | bitmap 602 × 779, stretched 2× | redrawn at 1204 × 1558 |

"Resampled" is the screen's copy of the page differing from the bitmap at every
whole-pixel offset. **Measure this in a real screen's scaling, not an emulated
one:** Playwright's `deviceScaleFactor` (headless shell) snaps a canvas to whole
CSS pixels rather than to the screen's, so a canvas sized exactly right still
shows resampled there, and one sized wrong can look fine. Launch Chromium in its
new headless mode (`channel: "chromium"`) with `--force-device-scale-factor` and
a `--window-size`, and a one-pixel checkerboard canvas shows whole-pixel
placement the way a 125% Windows screen does.

**A pair the same height is anchored at one place in it** (`pdfGeometry`,
2026-11-03). The sync maps each column by its pages' ANCHORS, a page's span
running from its anchor to the next page's (`PS.anchorGeometry`). A text page's
anchor is its first line with text on it (`firstLineOffset`), a PDF page's its
first text item (`pdfFirstLine`, `info.lines`). Beside an exhibit slip sheet,
an export page that did not OCR (blank, so anchored at its top) and a PDF page
whose only text is "Exhibit “A”" under a picture (anchored at its foot), the
PDF's span for the page before took in nearly the whole slip sheet as well:
through that page the PDF ran ahead, 310 px by its foot on a letter page, and
snapped back at the seam. The owner saw it as pages of different sizes growing
worse with scrolling, and ⊘ Did not OCR on the slip sheet putting the page
before right. A PDF page the same height as its text page (every page laid
beside its PDF page; within a pixel) now takes the text page's own anchor, as
a blank slot already did, so the pair scrolls box to box. The PDF's first line
is the anchor only where the two differ in height. Test:
`test-reel-sync.mjs`, the slip sheet case.

### Side by side across the reel's seams (`matchReelGaps`)

The owner, in chat: "Side by side is not keeping the height of the text and
pdf the same", "some of the text is being pushed up off the page", and "They
are not lining up at the top as they should."

With ↕ Read folder on, the divider hung between two documents (`reelDivider`)
stood in the text column alone. Every page under it stood about 50 px lower
than its PDF page. `syncScroll` holds the two columns level at each page's first
line and moves them in proportion between first lines, so the pair was level
only with a first line at the top of the screen: anywhere else near a seam the
text stood up to a divider's height above its PDF page, and at the foot of the
folder the pane ran out of room first and the last pages stayed out of step for
good. With Read folder off there is no divider, which is why only some files
showed it.

`applyMatchedLayoutNow` now ends with `matchReelGaps`: the first slot of each
document takes, as its top margin, the gap the text column has above that
document's first page (divider and its margins together), measured each pass,
so a divider that wraps in a narrow window is matched too. A slot's top margin
collapses with the bottom margin of the slot above, so the margin given is the
gap. `test-reel-sync.mjs` scrolls a three-document reel down and back up at two
widths and finds no page more than a pixel off its PDF page (before: 50 px off
at every seam, and at the foot of the folder).

### The wheel moves both columns in one frame (`onSyncWheel`, `wheelStep`)

The owner, in chat: "There is a significant delay for scroll syncing.
Scrolling down is not scrolling both down at the same time."

Left to the browser, a wheel scrolls the column under the mouse on the
compositor's thread, at once; the other column follows only when the scroll
event reaches the page's thread, a frame later at best and as long as whatever
else is running at worst (laying a page on its grid, drawing a PDF page, the
reel hanging a document: 50-70 ms holds on a three-document test folder, longer
on scans). Side by side, a vertical wheel over either column is now taken
(`preventDefault`) and both are moved from one `requestAnimationFrame`: the
column under the mouse eased toward the wheel's goal (`WHEEL_EASE` of what is
left each frame; a step of `WHEEL_SNAP` px or less, a trackpad's, taken whole,
as is every step under prefers-reduced-motion), the other synced to it by
`syncScroll(…, true)` before the frame is drawn. A move made by someone else
between frames (the reel putting the scroll back after hanging a document
above) carries the wheel's place and goal with it. Left to the browser:
sideways and Shift wheels, Ctrl/⌘+wheel (the zoom), a wheel over a box that
scrolls on its own inside the column (`scrollsOwnWay`), and everything with
side by side off. Keys, scroll bars and auto-scroll still go by the scroll
event.

Headless Chromium scrolls on the main thread, so it never shows the old lag;
`test-reel-sync.mjs` checks that the wheel is taken side by side and not
otherwise, that every page stays level while the wheel turns over either
column, that Ctrl+wheel still zooms, and that wheeling up from the last
document still hangs the earlier ones above.

### The grid is the page's, not the pane's (`gridOn`, `docBodyRight`)

The owner, in chat: "The text file should keep the side by side look, even
when side by side is off", "I like the side by side font better", and "Pdf
viewer removes any margin on the right side of the text file. It shouldn't.
it should have the same margin as the pdf."

**With the pane shut.** `gridOn()` was `sbsOn && !pdfPane.hidden`; it is now
true for any document with a PDF matched (or with the pane open, as before).
`applyMatchedLayoutNow` keeps `on` (the pane is up: slots to fit, labels to
level, blank and shed slots to hold) apart from `grid` (pages to lay): with
the pane shut a page's plan carries no slot, and every slot write is behind
`p.slot`. A swapped page (its PDF page shown in its place) is never laid.
`gridNear` and `readPdfGrid` ask for the grid on `gridOn()` rather than the
pane, so a document opened with Side by side off opens its PDF and reads its
grid near the reading as the pane would; `openPdfAhead` runs either way. With
no slots, the measured sizes landing (`sizeSlotsFor`) re-lay only where a
matched page was laid at another shape than the one measured
(`sec.__laidRatio`). The Authorities trailer is hidden on a matched page
(`.tpage.matched .line.trailer`), as it is beside the pane. Cost: the
citation underlines are off wherever the grid is (placeCitations), now with
the pane shut too; an export with no PDF matched keeps them and flows as
before. `test-form-look.mjs` checks the pane shut keeps every piece's face,
place and row (scaled to the wider page), and a document opened with the pane
already shut is laid on its PDF.

**The right margin.** A line on the grid was `right: 0` — out to the paper's
edge, so a line that ran long in the reader's font filled the margin before
it was squeezed. Each plan now carries `bodyR`, where the page's lines end:
the largest of the document's margin (`pdfsync.docBodyRight`, the median of
each read page's furthest-right type, `bodyRightOf`), this page's own furthest
right (a form number out at the edge is never squeezed short of where its PDF
prints it), and the page width less the left margin (a caption or signature
page of short lines ends its type well inside the margin). The write pass
sets `--body-r` on the body (`clearMatched` takes it off), and
`.page-body.fixed .line:not(.rl):not(.rr)` ends there; the squeeze below then
fits an overrunning line inside it. Ruled boxes keep the page's rule grid.
Tested in `test-pdfsync.mjs` and `test-form-look.mjs`.

### The numbered margin is the boundary

A pleading's PDF carries furniture its export does not: the firm's name
printed down the left margin, a seal, a filing stamp. Each of those is a ROW
like any other to `pdfRows`, and each begins further left than the body does.
`rowLayout` took the page's margin to be `Math.min` of every row's left — so
one sideways firm name put the body's margin out in the furniture, and every
line the reader had to place itself (a line the export carries that the page's
rows do not match, which on a scrubbed export is many) was drawn out there
with it, left of the numbered margin.

The numbered margin is the outer boundary of anything the grid does, and it
should be straight down the page and the same on every page. So:

- `bodyLeftOf` reads the margin the rows SHARE — the left most of them begin
  at, to the nearest few points — instead of the least left of any of them.
- `docBodyLeft` takes one margin for the WHOLE PDF, from its pages' read
  geometries (`pleadingGeometry.bodyX`, which already ignores anything at or
  left of the numbers) or from the rows where none has been read. `--body-x`
  and the layout's floor both come from it, so the numbers stand in one column
  down the document rather than wandering a point or two a page with the
  measurement.
- `rowLayout` holds every line at that floor, matched or not, and the spill
  pass — which slides a too-long line back into the blank in front of it —
  gives back the indent and not a pixel more.

Measured in Chromium on a pleading whose PDF has the firm printed down the
margin and whose export has lines the rows do not match: the text column
started 36 px into the left margin and now starts at the body margin, with
real indents still indented.

**…and the caption box obeys it too.** The first page of a pleading is the
one page with a box on it, and it went on being drawn out over the line
numbers after the rest of the page had come back to the margin. A box row is
not the numbered grid: `rules.js` makes it a TABLE, and the cell standing in
for the gutter is sized in the stylesheet — to `--gutter-w`, the reader's own
gutter, which on the PDF's grid is not the margin. So every ordinary line
began at `--body-x` and the box began 55 px to the left of it, with the
numbered rule jogging out to meet it and the line numbers drawn inside the
box.

The cell takes `--body-x` itself now, a plain width in the page's own pixels:

- Not `calc(var(--body-x) - 1.1em)` with the first cell's padding making up
  the rest, which is what the numbered grid does. The two ems are different
  sizes — the gutter is set at `0.8em` so the numbers are smaller than the
  text — so the padding never gave back what the width took, and a box
  squared up that way landed a pixel or two out, which down a caption is a
  visible step in its side. The first cell's padding goes to zero instead.
- The rule and the number keep their places INSIDE the cell: the rule drawn
  as a hairline `1.1em` in from its right edge, where the grid's own gutter
  margin puts it, and the number `1.6em` — so the numbered margin runs
  straight down past the box, and `gutter-off` (which sets the gutter at the
  text's own size) still moves both together.

Measured on the same pleading, its caption page: the box's first character
stood at x = 23.5 against the body's 70.9 and its bar column stepped between
261 and 265 down the page, with the numbered rule at 15.4 beside the rest of
the page's 64.4. It now starts at 70.9 like every other line, its bar column
is one value, and the rule is 64.4 on every line of the page.

**…and off the grid, the numbers stand one on top of the other.** The
flowing page had the same box rows with the old geometry: the gutter cell
`--gutter-w` wide with the rule as its right border and the number half an
em in from it, where every grid line has the rule a margin further in (a
table cell takes no margin). On a caption page the numbers of the box rows
stood 13 px right of the rest and the rule jogged out with them. The cell
draws what the grid's gutter does in both views now (the hairline and the
padding above, no longer only on `.fixed`), and the box's first cell has no
padding of its own. And the margin is measured in a unit of its own,
`--gutter-em`: the reading size off the grid, which no page's `--fit` to its
paper changes, so the rule and the numbers' right edge stand at one place on
every page of the document (a page fitted to 0.525 had its numbers 9 px left
of the next page's and its text 18 px); the PDF's body type at the grid's
scale beside it. The numbers are set in the page's body type
(`--body-em`), never a line's own, so a line set larger or smaller keeps its
number in line. They were eight tenths of it and grey (`#9aa0a6`); the owner
found them smaller than the PDF's and hard to see, so they were set at the
body type's full size in the text's colour; then "slightly too big"
(2026-11-17), so they are nine tenths of it, still in the text's colour
(`test-margin-pitch.mjs` section 1). The rule beside them stays grey.
**…and a box row's number is set at the top of its cell (2026-12-08)**, as a
plain line's gutter, a block, sets it. A box row is a table and its number a
table cell on the row's baseline: while the numbers were the text's size the
two placements coincided; set smaller, a box row's number stood 2 px lower
than the numbers above and below the box, making a box moved the numbers it
took in (`test-free-page.mjs` section 10), and beside the PDF the pages a
long document levels by its numbers came out of level scrolling back up
(`test-long-document.mjs`, "…and back up"). Both had failed on main since
the nine-tenths change.

**…and a line between two numbers that nothing placed stands on the half
line** (`pdfsync.betweenTops`, after `offGridTops` in `applyMatchedLayoutNow`;
2026-10-24). `slotTops` stacks an unnumbered line a pitch under the number
above it, which is the next number's own slot, and a line with words is then
moved to the PDF row that prints them. A table's RULE has no words: on a
compendium's ruled exhibit list every rule was drawn through the row under it,
half a line low, and read as a strike through "A", "Complaint filed by…" and
the rest (the owner: "the new strike capability is misplacing boxes" — the
file carried no `~~` at all, and the reader before the strike work drew it the
same way). A run of unnumbered lines between two numbered ones, none of it
matched to a row, that would reach the next number's slot is spread evenly in
the gap between the two; one alone lands on the half line, where the PDF draws
the rule. A line whose words matched a row keeps that row, and a run that fits
a pitch apart above the next number (numbers missing between) is left. Tests:
`test-pdfsync.mjs` ("a rule between two numbers stands on the half line").

**…and only the numbers in their order are the grid.** A numbered line is
`fixed` at its number's height (`slotTops`, `spreadTops`), so the number has to
be right. On an OCR'd pleading it is not always: line 17 read as 11 pinned its
line up at line 11's height, `spreadTops` and `holdWithin` squeezed every line
from 3 to 17 into the space above it, the page below stood empty, and the
unnumbered lines around it could not be matched to their PDF rows either
(`offGridTops` takes a match only between the numbered lines either side, and
"11" stood below them). Measured on a generated pleading with that one misread
and four numbers missing: lines 3-17 drawn 13 px apart against the PDF's 25.
`applyMatchedLayoutNow` now keeps a number only where it is in
`textdoc.numberChain` (the longest run climbing down the page, ties to the run
that steps with the lines) and not past `geom.last`, the last number the PDF's
own margin carries; any other is laid out as an unnumbered line, by its words.
The same page lays out line for line beside its PDF. The numbers themselves are
put back as the export is read (`readExport`, Text reader.md), so this matters
where too few were read to put any back.

### One pitch down the margin off the grid (`slotLines`, `slotRows`)

Off the grid (no PDF beside the page, or a ✓ Use my text page) a numbered
page's lines flow, and an unnumbered line between two numbers took a row of
its own, so that pair of numbers stood twice as far apart as the rest. The
owner: a line between the numbers is fine, but the spacing should be
consistent throughout. `slotLines(body)` (from `dressBody`, and over every
page in `afterTextChange`) marks each numbered line and the unnumbered lines
under it, up to the next number, as one slot (`data-slot`: "row" on each line
that takes a row, "seam" on a box's rule; `--slot-used` the slot's rows, on
each row); the lines after the last number (a footer) and the trailer are in
none. `slotRows()` puts the rows of the fullest slot of any numbered page on
screen on `#pages` as `--slot-rows`, and the CSS pads each slot to it, so
every number of the document stands the same distance from the next: one
row, or two once any number has a line under it. The padding is shared
among the slot's rows (`margin-bottom` of `--slot-rows / --slot-used - 1`
rows under each), not put under its last line: with one slot of three rows
anywhere, a lone half line stood a third of the way from its number to the
next, and the owner asked that it "split the difference more" (2026-11-17,
`test-margin-pitch.mjs` section 4). Lines in a slot do not wrap, as a
numbered line does not. A row of a ruled box (`.line.rl`, a table row) is
made taller instead of given a margin, so its bars stretch and the box stays
closed (`test-straight-rules.mjs` caught the gap). None of it applies on the grid (`.tpage.matched`,
`.page-body.fixed`), where the PDF places the numbers. A page fitted to the
paper (`shapePages`) is fitted with the padding, so a page whose pitch doubled
is set smaller. `test-margin-pitch.mjs` (Chromium) pins it, a box down numbered lines included.

**A rule is no row** (`isSeam` in `slotLines`; the stylesheet's
`.line.rr:not(.num)` on a numbered page off the grid; 2026-10-24). The owner:
"Adding columns can mess with the number margins, protect the numbers from
that … Not just adding, but also adjusting within them." ⊞ Column box writes
its rules over and under the box as lines of their own, and the one under it
stands between two numbers: counted as a line of its slot, a box over lines 1
to 5 made `--slot-rows` 2, and every number on every numbered page of the
document stood two rows from the next (22 px to 45 px apart, measured); the top
rule, before line 1, pushed that page's numbers half a line below every other
page's; and a box grown by a row between two numbers, its foot rule under it,
took the document to three rows. An unnumbered line of nothing but rules is
now no row of its slot: `slotLines` leaves it out of `--slot-used` and pads the
slot under its last ROW instead (a rule after it stands on the seam below the
padding, a box's last row stretched down to it), and the stylesheet takes its
half line back with a negative `margin-bottom` (a box's rule is a table, which
no `height` makes shorter than its content), its cells set at the top so the
row is exactly that half line (on their baselines, a cell of no size beside one
of the text's size made it 16 px rather than 11), and `translateY` a quarter
line up draws its hairline on the seam. Beside the PDF and on the grid the PDF
places the numbers, as before. A box that needs a row where no empty numbered
line is left still takes a half line (`reflowBox`'s `addRow`), as any line
typed between two numbers does, and the pitch is two rows from then on.
`test-free-page.mjs` (section 10) checks that making the box and typing that
wraps down its column move no margin number.

### A condensed transcript's sheet reads as the file has it (`headerSaysCondensed`)

The owner, of an exhibit packet holding a deposition printed four pages to the
sheet: "It mistakenly applies the 1-28 line number, the raw becomes extremely
wide, and the text view in the pdf reader shows basically a single blurry
line." PDF-Linker now writes such a sheet as its four pages one after another,
each under its "Page N" heading with its own line numbers 1-25, and says so in
the page's header ("— NOTE: CONDENSED TRANSCRIPT: 4 pages printed on this
one …"; PDF-Linker's *Condensed transcripts*). The page still opens with
margin numbers, so the reader took it for pleading paper three ways:

- On the grid (`applyMatchedLayoutNow`) the PDF page's geometry is its left
  column's numbers, and `numberChain` kept one run of 1-25 of the four: those
  lines were pinned to the left column's rows and the other seventy-five laid
  "by their words" between them, crammed and drawn over each other (measured:
  lines standing 70 px ABOVE the line before them).
- Off it, the heading between line 25 of one page and line 1 of the next was a
  line in line 25's slot (`slotLines`), the slot two rows, and `slotRows` pads
  every slot of every numbered page on screen to the fullest one: the whole
  document went double spaced.
- `readExport` counted the sheet's 25s in `pleadingLast`, so a document whose
  only other numbered page was a pleading page ran "to 25", and numbers past
  25 on it read as misreadings.

`TD.headerSaysCondensed(page)` reads the header, and the sheet is read a line a
row, as the file has it (since set as its boxes, the next section; still off the grid
and unslotted): `buildPages` marks its section and body `condensed`;
`applyMatchedLayoutNow` takes it off the grid (`clearMatched`, as a swapped page
is), so it flows beside its PDF page and away from it; `slotLines` slots none
of it; `readExport` puts nothing back in its margin and `pleadingLast` leaves
it out; and # Number lines and ✕ Remove numbers are not offered on it (its
numbers are its four pages' own). A pleading page beside it is laid as before.
PDF-Linker locates a line of the sheet on its deposition page ("p.78 (printed
p.31):22"), and every line number stands four times on the sheet, so the
LEAKS walk (`locateLeak`) also weighs the "Page N" heading over a hit
(`condensedPageOf`) against the Where cell's printed page: without it a row
on page 32's line 5 was marked on page 30's. `test-condensed-page.mjs`
(Chromium) and `test-textdoc.mjs` pin it.

### …and is set as the sheet prints it (`dressQuads`)

The owner, 2026-12-02: "PDF+ text view does not properly show 4 quadrant
deposition pages. I want it to display them so that they look like the 4
quadrant pdf (the underlying text file can stay the same, PDF linker
correctly paginates them." A line a row, the sheet was one column of a hundred
lines, four times the height of its PDF page and nothing like it.

The file is not touched and neither is the DOM's order. `TD.condensedBoxes`
reads the page's lines as PDF-Linker wrote them: the lines over the boxes, each
box from its "Page N" heading (or, the heading misread, from where the numbers
start again at the top, the unnumbered lines over the restart its own) to the
next, and the lines under the last number. `TD.condensedPlan` gives each line
a column and a row; `dressQuads` (in `dressBody`, and again in
`afterTextChange`, so a line typed into a box moves the rest) writes them as
`grid-column`/`grid-row` on the lines and marks the body `quads`, a two-column
grid. The lines are still the body's own children in the file's order, so a
save, a copy, Find, the LEAKS walk (`condensedPageOf` walks back to the
heading), strikes and an edit read the page as they did. The lines over and
under the boxes span both columns, centred, their padding collapsed (it
centred them over one box's column). Line 1 of two boxes side by side stands
on one row.

**The order.** The file's order is the deposition's, and the header does not
say where a box stands. The default is the reporters' own: down the left
column, then the right (the owner's sheet: 30 top left, 31 under it, 32 top
right). Where the sheet's PDF page has been read (`applyMatchedLayoutNow`,
`quadOrderFromPdf`), `TD.condensedOrder` reads its rows: the row holding two
headings says "down" ("Page 30 … Page 32") or "across" ("Page 30 … Page 31"),
and headings each alone on a row say "stack" (one column). A sheet printed
across with no PDF open, or a scan whose headings the OCR did not read, is
set down.

**The fit.** A box is half the paper wide and its numbered lines are never
wrapped, so the sheet's type is capped where its widest box line fits its
column (`quadCaps`, measured before `columnCaps`, which does not apply to a
`quads` body: a column line inside a box was measured against the whole paper
and took the sheet to the floor). The floor is `QUAD_MIN_FIT` (0.25, not
`MIN_FIT`'s 0.5): beside the PDF the page is narrow and two boxes of sixty
characters want the small type the reporter used. The margin numbers shrink
with the sheet's type (`--gutter-em: var(--body-em)`), unlike a pleading
page's. The sheet still flows off the PDF's grid; it now comes out about the
PDF page's height. `test-condensed-page.mjs` and `test-textdoc.mjs` pin it.
**Residual.** Six boxes to a sheet are set three to a column, never three
columns. A sheet with fewer than two boxes read stays a line a row.

### The hold: a key value carrying a run of blank

This is the one that took the tab down. The breadcrumb finally named it:

    Forsythe Decl..txt took 120518 ms to read for names in the clear (271 KB)
    — looking for the pseudonyms the run wrote

That step is `findReals(fakesRx, text)`: which of the key's pseudonyms stand
in this document. `altFor` builds a value's pattern by writing each SPACE in
it as a gap — and a gap is itself `(?:[ \t]|\r?\n<gutter>)+`, a `+` over
whitespace. So a value carrying a RUN of blank became a chain of those
quantifiers reading one run of blank between the same two words, which is
every way of cutting that run into that many pieces.

Measured on a page of pleading paper whose columns put a wide blank right
after the value's first word:

| spaces in the value | one page |
| --- | --- |
| 1 | 1 ms |
| 2 | 2 ms |
| 4 | 18 ms |
| 8 | 2,062 ms |

Each extra space roughly QUADRUPLES it. A key holds what the run captured,
and what the run captured is sometimes a name standing in two columns of a
caption or wrapped at the margin — the operator's key held `"Set"` and
`"Hepworth"` a line break and fifty-two spaces apart. Eight was two seconds;
fifty-two never finishes.

A run of blank is now ONE gap, which is what `fold` has always done on the
other side of the question — it reads every run as a single space before
looking a match up — so the two sides finally agree. The same change goes
through `buildFindMatcher` and `compileTypeahead`, which had the same chain,
and `buildMatcher` trims its values so one with a space in front of it is
still filed under its first word rather than falling to the loose alternation
the index exists to avoid.

It fixes a quiet wrong answer as well: a run holding a LINE BREAK was left in
the pattern as a literal newline, so such a value only ever matched text
broken in the very same place — which is to say, almost never. Three of the
new tests in `test-pseudo-key.mjs` fail on the old code for that reason
alone, before the timing guard does.

Measured on the operator's own declaration (238 KB) with a key the size of
theirs: the step ran **19 ms**, and the whole reading is linear in the key
again — 50 values 11 ms, 343 values 19 ms, 1,101 values 50 ms.

### The walk clicking through documents on its own

Reported from a real review: clicking through the real names standing unfaked,
and **towards the end** the reader starts opening one document after another by
itself, as fast as files open.

TWO READINGS say where the names are, and they are not the same reading. The
marks on the PAGE (`scanPassNow` → `leakHits`) answer for the document open:
they know the spot keeps taken in it, the names the walk has settled, and the
edits the file has not been given yet. The folder SWEEP (`sweepFolder` →
`sweep.rows`) answers for the FILES on disk, which know none of that — a
`keepRangeHere` in particular is one occurrence in one document and is not in
`maskKept`, so the file goes on carrying that name and the sweep goes on
counting it.

The walk read "what is here" off the first and "where next" off the second:

    stepLeak → no live hits → jumpToDoc(rest[0]) → leakJump = true
    renderLeakStatus → leakJump && no leaks → stepLeak → jumpToDoc(rest[0]) → …

`restOfFolder` leaves out the document that is open, so a document whose row
the page disagrees with is offered again the moment the walk is somewhere else.
Nothing broke the circuit: opening a document does not move `reals`, `keeps`,
`folderDocs` or `flagged`, so `sweepStale()` stays false and the row that sent
the walk there is still there next time round. Two such documents and it
ping-pongs between them for ever. It shows up at the END of a walk because by
then every document that really was carrying a name has been answered, and the
rows left over are exactly the ones the page disagrees with.

A second path drove the same loop faster: `renderLeakStatus` is called by the
SWEEP as well as by the paint, and between a document opening and its own paint
landing, `leakHits` still holds the document just LEFT — hanging off pages that
are gone, so `liveLeaks()` is empty. A sweep finishing in that window took that
for "nothing here" and sent the walk out of a document it had never read.

The decision is now one pure, tested place — `leaks.walkStops` and
`leaks.walkStep` (`test-leaks.mjs`, "the walk from one document to the next") —
and it is made off BOTH readings:

- The page's own verdict is kept (`pageEmpty`, written by the paint beside
  `scannedDocs`) and honoured: a document it has read and found nothing live in
  is not offered as a stop again. Held only as long as the question it answers —
  a new key or a new folder drops it, a keep deliberately does not, since a keep
  only ever takes a name OUT of the clear. The **⚠** in Documents still reports
  what the file itself carries; that is the honest place for it.

The two readings were also made of different TEXT, which is where most of the
disagreement came from, and which left documents marked **⚠** that the walk
found nothing in. The page blanks every pseudonym span and every spot keep
before it looks for names; the sweep read the raw file. So a key whose real
"Jones" is a word of another name's fake ("Mary Jones") found a leak in every
"Mary Jones" on disk, and a name kept just where it stood went on being counted
for as long as the file carried it. The sweep now reads each file through
`textdoc.clearReading` — page by page, as `buildBody` gets it: the fakes
`translateRuns` finds and the document's stored spot keeps blanked to spaces as
`flatten` blanks them, the case keeps masked, cited decisions' parties spared,
and every occurrence counted as the page counts them. The flagged values are
counted over the same text. The open document's spot keeps are part of the
sweep's stamp (`spotsSig`, by content, since the list is rebuilt on every
edit), so keeping a name here re-reads the folder's answer about it.

The SAVE read a third text, and disagreed with the marks the same two ways. It
read each page off `serializeHeld` with the run's fakes standing in it and
only the spot keeps held, so a real that is a word of a fake ("Volunteers" in a
fake "Volunteers of Columbia") was a name it found and the page never marked:
undecided, it was named in the "not yet reviewed" warning, which no walk could
step to; decided, the forward pass wrote a pseudonym into the middle of the
fake. And `citedNameSpans` over the text with the fakes in could read an orange
name and the fake beside it as a cited decision ("Volunteers v. Quillmark Corp.
(2019) …"), which the save spares: a name the page marked and the walk had
settled stayed in the file and stayed orange, out of the walk, save after save,
with nothing said. `serializeHeld` now returns the fakes' places too (`pns`),
and the save, the print and the warning read the page through `diskReading`
(text-reader.js): the fakes and spot keeps blanked to spaces as `flatten`
blanks them, cited names found in that, matches read off it
(`standingSpans`), and the forward pass run with those blanks as NULs so no
swap reaches into a fake. A settled name still standing once the pass is done
is named in the save's toast rather than left silently.
- A document whose own reading has not landed is not called empty at all
  (`readHere()`: `paintedSeq === docSeq`). The bar says it is being read and
  waits, rather than leaving a document nobody read.
- A document whose marks cannot run — one they gave up on
  (`marksCanRead()`) — has no answer to give either way, so the walk stops and
  says so. `giveUpOnMarks` tells a waiting walk directly, rather than leaving
  it on a bar that says "reading".
- And a run of documents opened one after another with nothing found in any of
  them stops at `WALK_BOUNCE_LIMIT` (8), whatever the reason: a disagreement
  nobody has thought of yet cannot walk the folder on its own.
- Stepping by hand is never a runaway, and none of it applies (`auto: false`):
  › goes where › says it goes.

A document that will not open is no longer left with `leakJump` set either —
`openFolderDoc` says whether it opened, and `jumpToDoc` stands the walk down
and stops offering that document rather than waiting on one that is not coming.

### The LEAKS review finishes a page before leaving it

The worksheet walk and the names walk were two lists that never met: the
worksheet is one row per VALUE, the orange is every key name standing in the
clear, and most of the orange has no row. Answering a page's last row moved the
review on and left that orange behind, to be found later from the status bar
(whose walk keeps its own place, `leakStep`, nowhere near the page just read).

Now `decideLeak` / `acceptLeak` go on through `advanceLeak`, not `goToLeak`.
`pageSweepFor` asks `leaks.sweepSpan` (pure, tested) which pages the move
leaves behind — the page in front and any passed over on the way to the next
row's page; the rest of the document for another document or for the end of
the worksheet; nothing for the same page, an unknown page, or a row further up
— and if live orange stands there, the names bar is walked over it first
(`goSweepStop` sets `leakStep` and calls `stepLeak`, so the bar and its buttons
are the ordinary ones). `decideName`, `fakeName` and **skip** hand back to
`continuePageSweep`, which takes the next name after a cursor kept as
[page index, text offset] — so a rescan replacing `leakHits` mid-sweep does not
lose the place — and `finishPageSweep` goes to `nextUndecided` from the row
that started it. Passed over: names with a worksheet row (answered there) and
flagged values (already answered). `goToLeak` by any other road cancels the
sweep. `rowHere` holds the worksheet row's own occurrence, since `leakHere` is
shared with the names walk.

Only a names bar the operator opened stops the review: `pageSweepFor` returns
null while `namesBar` is hidden, so with the bar down a decision goes straight
to `goToLeak` and the review never puts the bar up for a sweep (the sweep's
old `opened` flag, which put back down a bar the sweep had opened, went with
that). **×** on the names bar during a sweep closes the bar and then
`finishPageSweep`s on to the worksheet's next row, so the review stops on no
more names until the bar is opened again (`leaksFromCount`, Alt+L). `goToLeak`
dropping a sweep re-renders the bar, which is up, so its count stops reading
"left on page N".

### Opening ONE FILE is not opening its folder

A file opened on its own used to bring its whole folder with it: the reader
finds the folder it sits in among the ones it remembers, adopts it, and from
that moment every pass the folder makes possible is running — the sweep
reading every other export for names in the clear, the documents built ahead,
the reel hanging the next export under this one, the folder's PDFs matched by
name and opened, their line grids read. On a folder with something expensive
in it, the file the operator actually asked for is the one thing that is not
the trouble, and they never get as far as saying so.

So adoption comes in two weights. `adoptFolder(h, { light: true })` takes the
pseudonym key, the flagged values and the LEAKS worksheet — what belongs to
the CASE rather than to the document, and what the marks and the review need —
and stops: `scanFolder` collects no documents and no PDFs, so none of the
passes that run off them exist. `attachKeyForFile`, which is what a file
opened on its own goes through, takes that weight. "Open case folder" is still
the whole folder, and the Documents tab says which happened and offers **Read
the whole folder** when it was the light one.

Driven in Chromium over the operator's own 244 KB declaration and a 343-
binding key built from the names it carries: the whole folder lists 19
documents; the light attach lists none, holds the key and the worksheet, and
records no long task at all.

### Letting go of the case folder

Everything the reader does BESIDES the document in front of it hangs off
having a folder: the sweep that reads every other export for names in the
clear, the documents built ahead of a review, the reel hanging the next export
under this one, the PDFs matched by name. That is what a case folder is for —
and it is also every pass that can take a folder's worth of work on a file the
reader has not seen yet. Short of closing the tab there was no way to say
"this one file, and nothing else".

`forgetFolder` (the button under the Documents list) drops the folder and
everything read from it or through it, and KEEPS THE KEY: the marks are the
reason to use this reader at all, and they belong to the key, which the key
library holds. A reel of several documents collapses to the one being read,
since there is no longer anywhere to read on to. The folder is FORGOTTEN as
well as dropped (`forgetDir`) — the reader re-attaches a remembered folder as
soon as a file from it is opened, so one merely dropped would be back on the
next document.

### Only the folder's own key takes its flags off (`keyFolder`)

The key in hand outlives the folder it was read from. A folder with no
`pseudonym_key.xlsx` — or one whose key Excel is holding — leaves whatever key
was in hand where it was, usually the last case's, and the documents read
under it. That part is unchanged. What was wrong was the flags: adoption names
the folder, reads its key, then its flagged list, and compiles, and
`dropFlagsNowFaked` took off every flag the key in hand fakes. Under the last
case's key that is a name of THIS case which that case's run happened to fake:
nothing has faked it here, and the flag was the only thing still asking for
it. The merge of the folder's own `New Real Values.txt` on disk
(`TD.fakeFor(fwd, v)`) kept the same names out of the list, silently.

Three earlier designs moved the key itself — put it down, recalled the
folder's from the library, claimed a dropped one — and each round of checks
found the display moved with it somewhere main's did not (a folder whose key
Excel holds losing its own case's key, a newer key swapped for an older one).
So this one moves nothing but WHO MAY ANSWER THE FLAGS. The key in hand, what
the documents read in, the key library (`storeKey`), every key-attach path and
every toast but the note below are main's.

`keyFolder` records the flag list the key in hand belongs to, by the name the
list is stored under (`valuesStoreKey()`, the flag store's own identity):

- adoption reading the folder's key file sets it to that folder (`own`, taken
  as adoption names the folder, so an adoption overtaken by another still
  files its key as its own folder's and not the later one's — and, since
  "An adoption overtaken by another" below, puts neither that key nor its
  list in hand, and files the key under its own folder's name);
- a key loaded by hand (Load key…, a key dropped ON ITS OWN or with a PDF or
  a workbook) or chosen in the Key list sets it to the list open at that
  moment (`handOwner`): the case folder's, or with no folder open the lone
  document's, or none with nothing open;
- a key dropped TOGETHER WITH an export (`.txt`/`.LEAK`) belongs to none: the
  drop loads the key first and opens the export after, while the folder open
  is still the last one, and the export may bring its own folder in. A PDF
  or a LEAKS or master workbook brings no folder in, so a key dropped with
  one is loaded by hand into the folder open, as one dropped alone is;
- adoption that finds no key file, or cannot read it, leaves it where it was —
  another folder, or none;
- the key offered at start belongs to none (it is initialised so, and boot
  calls `setKey` directly).

`TD.keyAnswersFlags(keyFolder, list)` — true only for a non-empty owner equal
to the list — gates `dropFlagsNowFaked` (against `valuesStoreKey()`, beside its
`flagsFor` check) and the on-disk merge (against the adopting folder's `own`,
the folder whose file it is). Where it says no, the flags simply stay: a flag
left on the list never exposes a name, it is only asked about again; a flag
wrongly taken off can let one ship.

The one visible change: where the key is already being spoken of —
adoption's "No pseudonym_key.xlsx" line (which, with a key in hand, now says
the documents read under it rather than "in their fakes") and its "could not
be read" line, the lone-file attach's summary toast and its ask-first offer
bar (which no longer calls the key "the folder's"), and "Key loaded" —
`notOwnKeyNote` adds one sentence when a folder is open and the key in hand is
not its own: none of the flags there come off under it, and loading the
case's own key with Load key… takes them off. It points at the case's OWN key,
not the key in hand: loading the key in hand by Load key… would make another
case's key the folder's. Where the folder's key file could not be read, the
remedy it names is that file read again — closed in Excel (or a damaged one
replaced) and the folder opened again — since Load key… on a file Excel is
holding fails the same way; and it adds the full stop an error message without
one lacks. Adoption, and the lone-file attach after it (on the `found` that
adoption returns), leave it out where the folder picked looks like the Text
Files subfolder (`looksLikeTextFiles`): there the remedy is the folder above,
which `openFolder`'s offer bar already says, and a key loaded into it would own
the one list every case's Text Files folder shares. (Since "Each folder is
itself" below, each Text Files folder has a list of its own, and the offer bar
is put up by adoption, `offerFolderAbove`, whichever way the folder came.)
Without the note each of these toasts and the offer line is main's word for
word.

Left as they are, on purpose (each keeps a flag main would have dropped,
never the other way):

- The key offered at start belongs to no list. In a new session a folder whose
  key file Excel is holding keeps its flags under the library's key, even when
  that key is the same case's, until the key is loaded by hand; so does a lone
  document opened under it.
- A key dropped together with the open folder's own export is nobody's until
  loaded or chosen by hand. Choosing it again in the Key list does nothing — a
  select fires no change for the option already chosen — so it is Load key…
  with that key. The detour through the list is "(no key)" and back, never
  another key: choosing a key with the folder open makes it the folder's and
  takes off every flag it binds, and choosing the first again does not put
  them back. "(no key)" also clears this session's names-bar "fake it" answers
  (`setKey(null)` resets `settled`); Load key… with the same case's key keeps
  them.
- After "Let go of the folder" the key keeps its owner, the folder: the lone
  document's own list is not answered until a key is chosen with it open.
- The identity is the folder's NAME, as the flag store's is: two case folders
  of one name share one list and one owner, exactly as they share the list. So
  does every case's Text Files folder (`textReader.values.Text Files`). (No
  longer: the store and the owner are the folder's own id now, and a KEEP
  shared this way was found to let a name ship — see "Each folder is itself"
  below.) A lone document's list is stored by its FILE name, so lone documents
  of one name from different cases (`Motion.txt`, `Complaint.txt`) share one
  list, and a key chosen while one was open answers the others too — as on
  main, which shares the list the same way. A key loaded with no folder open
  could have belonged to none; `handOwner` gives it the lone document's list
  instead, so that a lone document's flags can still come off under its case's
  key.

Measured in Chromium on PWA builds of main and of this change. A probe for
this design (19 scenarios: key-less B after A by Open case folder, through its
`New Real Values.txt`, as a lone file and ask-first; B's key file locked after
A, after B itself, and in the next session; B's own key loaded or chosen by
hand; a key dropped alone and with B's export; B with its own key; lone
files; overlapping adoptions; Let go) and the 22 probes of the earlier rounds
(195 scenarios): in all 214 the key shown, the Key list's choice and the
document text are main's, and no flag main kept is lost. What differs is
flags kept that main took off — Case A's key binding the invented "Jane Roe"
no longer takes B's flag off, by any path — and the toasts and offer line
above. A key from B's own case loaded or chosen by hand in B, and B's own key
file, take the flag off exactly as main does.

Measured again after the note was reworded and left out of the Text Files
folder: the probe, now 21 scenarios with the Text Files subfolder and a flat
key-less export folder picked after A (the toast there is main's word for
word, the key and the text main's), and the parity probe's 38 scenarios
seeded both ways (214 steps). The key shown, the Key list and its options, the
library and the document text match main at every step, and no flag main kept
is lost. One status line differs: two adoptions overlapping with no document
open, where main's drop repainted the marks (`paintHighlights`), which starts
the folder sweep, and the sweep counted Case A's "Jane Roe" standing in B's
export. Dropping nothing, the branch has not swept yet when the probe looks;
the paint of the first document opened sweeps in both.

Measured a third time after the note was left out of the lone-file attach in a
Text Files folder and the unreadable-key remedy reworded: the parity probe's 56
scenarios and its 69 later ones (PWA tabs among them), each seeded both ways.
The lone-file toast and the ask-first offer line from a remembered Text Files
folder are main's word for word, and so is the toast of a Text Files folder
picked in a new PWA tab; the "could not be read" line of a key that is not a
zip reads with its full stop. Key, Key list, library and document text match
main throughout; the status line of the overlapping adoptions above, and the
note's longer toast, are the only other differences.

### Each folder is itself: its state is kept by its id (`dirIdFor`)

Everything the reader keeps for a case folder — the flagged list, the keeps,
the phrases, the page lists, what was last written (`valuesSavedKey`), the
spot keeps, the swapped pages, the unsaved LEAKS answers — was kept in
`localStorage` under the folder's bare NAME, and the remembered folders in
IndexedDB were put under the name too. The paragraph above left that as it
was on purpose, on the ground that a flag shared by two same-named folders
only asks again. A KEEP does the opposite. Measured in Chromium over two
folders called Opposition under two clients: a `no` on Okafor in the first
was read into the second, where Okafor is the plaintiff. `keyLessKeeps` took
him out of the forward side, so the orange mark on the name standing in the
clear went; Ctrl+S wrote the export with it unrefused; and the second case's
`New Real Values.txt` was written `no: Okafor`, which its next run obeys —
the real name stays in its exports from then on. The store put by name had
its own half of it: the folder remembered was whichever of the two was opened
last, and a file from the other, opened on its own, found no case folder.

So each folder gets an id, kept beside its handle in the `dirs` store, and is
found again by asking the stored handles whether one IS the folder
(`isSameEntry`) — only those of its name, the same entry having the same name,
so it costs a read or two of IndexedDB and a call or two per adoption.
`stateFolder()` is the id while a folder is open, and every key above is built
on it (`valuesStoreKey`, `valuesSavedKey`, `spotKeyFor`, `PS.swapStoreKey`,
`leaksStoreKey` through `leaks.store`); `keyFolder` and `flagsFor`, which hold
`valuesStoreKey()`, follow with it, so only a key read from or chosen in THIS
folder answers its flags. The id begins with `/folder/`: no file or folder
name holds a "/", so it can never be read as a lone document's list (kept by
its file name, as before) nor as a name an older build used, and a name's keys
and an id's can be told apart by prefix (`TD.folderStateMoves`).

A record is `{ handle, role }`. `"case"` is offered to a file opened on its
own (`caseFolderFor`). `"text"` is a Text Files folder, kept for its id and
never remembered as a case folder (below). `"forgotten"` is a folder let go of
(`forgetFolder`, `forgetDir`): before, forgetting deleted the entry and the
list survived under the name; deleting an id would lose the list the next time
the folder is opened, so the record stays and is only not offered — nor is a
Text Files folder inside it, in its place: let go means the file on its own.
An older build's entry, a bare handle under the name, is given an id the first
time the store is read (`readDirRecords`), as a case folder. `dirIdFor` runs
one call at a time, or two adoptions of a folder never seen would each mint it
an id and split its state. Without IndexedDB there is no id, and the name is
the key, as it was.

**Moving an older build's state (`adoptLegacyState`, `TD.legacyStateHold`).**
A list under "Opposition" was every Opposition's, so it cannot simply be given
to the first one opened. It moves to the id only where the reader kept the
text it last wrote AND the folder's `New Real Values.txt` is that text — the
list was last written into this very folder — and no other folder of the name
is known here (`sameName`, counting this one). Anything else — a list never
written, two of the name known, the file different, or no file (a run spends
it, and whose run cannot be told) — and the state is HELD ASIDE: moved to
`textReader.held.*`, read by nothing, and said once in the adoption's toast
with what it held, so the operator flags or keeps again what the case still
needs. A held keep costs a right-click; a keep read into the wrong case let a
name ship. The documents' spot keeps, swaps and LEAKS answers move or are held
with the list.

The first version of this moved a list never written on the count alone
(`sameName === 1` and no saved text). The count is no evidence for that
build's state: it remembered folders by name, one handle per name, so the
first folder of a name opened after the upgrade always counts one, whichever
client's it is. Measured in Chromium: an older build's `Opposition` list
holding `no: Okafor`, never written, with that build remembering client B's
Opposition, moved into B's on the first open; B's plaintiff lost his orange
mark, and Ctrl+S wrote `no: Okafor` into B's `New Real Values.txt` and the
export with the name standing. Now the list is held aside and the toast names
Okafor. Where its file is still what was written, the list was last written
into this folder, and that file is merged into its list on adoption anyway;
what the list gained after that write, in whichever folder of the name was
open, still comes with it — the residual of a rule that can only read the
file.

A Text Files folder's list is NEVER moved, written or not: every case's Text
Files folder had the one name, so `textReader.values.Text Files` was every
case's flags and keeps, and that build's store could hold only one Text Files
handle, so `sameName` was one by construction. Moved under one Text Files
folder's id, it was carried up into that case folder's list
(`carryUpTextFiles`) and written by the next save where PDF-Linker reads it —
measured, another case's `no: Okafor` took the mark off this case's plaintiff
and reached its file. It is held aside, and the toast says to flag or keep
again in the case folder above.

**…but not the flags, where one folder of the name is known
(`TD.legacyListSplit`).** Holding the whole list held its flags with its keeps,
and the ordinary state after a run is a list that "differs": a run spends
`New Real Values.txt` once it has applied it. So for an operator who had
flagged, saved and run PDF-Linker, the first open after the upgrade gave
"differs" even where only one folder of the name had ever existed, and every
flag went to `textReader.held.*` with the keeps. Measured in Chromium, an
older build's list of six flags, its file spent: none of the six names was
marked, and Ctrl+S wrote no `New Real Values.txt`, where main kept all six
marked and wrote them on the next save. The two halves of a list fail in
opposite directions: a keep or a page line read into the wrong case takes the
orange mark off a real name and hands its run a `no:`; a flag read into the
wrong case only fakes one more name there (a phrase only joins a flag's
words). So where `sameName` is one ("unwritten", "differs") the flags and
their phrases are merged into the folder's list (`TD.mergeStoredLists`, so a
list the id already keeps loses nothing) and only the keeps and page lines
are held; the record of what that build last wrote is held with them, so the
next save writes the file. Where the file matches, all of it moves, merged the
same way. Where two folders of the name are known, or it is a Text Files
folder's, all of it is still held: no one folder can be told from another, and
copying the flags into each folder of the name as it opens was judged more
machinery than it is worth — the residual is flags to give again by hand.

**What was held is said, every value of it, and said whatever happens before
the toast.** The note named four values, and nothing in the reader reads the
held list, so the rest were lost to the operator; it names them all now
(flags, `no:`/`never:` keeps, and page lines by document and page). And it
was one variable, `listNote`, which the next adoption set to its own note: an
adoption overtaken by another (A opened, its key slow, B opened meanwhile)
returned before its toast, B's adoption cleared the note, and the next time A
opened there was nothing left to move — measured, only the two "Key loaded…"
toasts, the list under `textReader.held.values.Smith Opposition`, and A
reopened said nothing. A reload between the move and the toast (which comes
only after the key and the worksheet are read) lost it the same way. Now
`adoptLegacyState` and `carryUpTextFiles` queue their notes in storage
(`queueListNote`, `textReader.listNotes`) in the same step as the move, and
only the toast that says them takes them off (`listNoteOnce`) — whichever
folder's toast that is; each note names its folder.

…and says nothing of "this" folder, since the toast that says it may be
another's. The final review found `adoptLegacyState`'s note naming its folder
only in its opening words, then calling it "this folder" twice: with A's
adoption overtaken by B's (`u2-unsaid.mjs`: A's key slow to read, B opened
meanwhile), B's "Key loaded: Lee Opposition" toast went on "…held aside, not
read into this folder… Its 2 flags are read into this folder's list", where
the flags had gone into "Smith Opposition"'s list and B held nothing of them —
pointing the operator at the wrong case. Every place the note speaks of the
folder it moved now says "the “Smith Opposition” folder you opened" (and "that
folder's list" after it), which is true under any folder's toast; where two
folders share the name, the one opened is the one it means. The reason clause
does the same ("the “X” folder you opened already keeps one of its own", "…
holds a case's exports, not the case", "…is not the New Real Values.txt in
the “X” folder you opened"). `carryUpTextFiles` already named both folders.
Measured in Chromium: the same steps now read "…held aside, not read into the
“Smith Opposition” folder you opened… Its 2 flags are read into that folder's
list" under B's toast.

Left as they are: a lone document's list is still kept by its FILE name, so
lone `Motion.txt`s of two cases share one (no case folder is open, so nothing
is written for it without a picker). A Text Files folder's spot keeps and
swaps stay under its own id when its case folder takes its list up: a spot
keep left behind is a real value marked again, never one let through.

Measured in Chromium (Playwright, OPFS folders): two remembered folders called
Opposition each adopted from its own file opened alone; a keep in one leaves
Okafor marked in the other, its save warns and writes no `New Real Values.txt`;
forgotten and opened again, the folder's keep is there under the same id; an
older build's list moves where its folder is the one of the name and its file
matches, and is held aside, and said once, where two are known or the file
differs (and, since the paragraph above, where it was never written, and for
a Text Files folder always).

**An adoption overtaken by another (`adoptFolderNow`).** Adoption takes the
folder's list name (`own`) as it names the folder, and reads its key, its
`New Real Values.txt` and its worksheet with awaits between. When another
folder is opened meanwhile — a file of case A opened on its own, A's key slow
to read on a synced drive, and Open case folder used on case B — the folder
open, `valuesStoreKey()` and `persistValues()` are B's by the time A's
adoption reaches its list. The id change read the list from `own` but still
put it in hand and wrote it back under the folder open: A's `no: Okafor` was
installed as B's list and saved under B's id. B opened again on its own showed
its plaintiff unmarked, and Ctrl+S wrote `no: Okafor` into B's
`New Real Values.txt`. Main read the list by the open folder's NAME, so
between folders of two names it never crossed; with ids it crossed between any
two. The same happened, on main too, when the takeover came while A's own
`New Real Values.txt` was being read: the merge ran on the list then in hand,
which was B's.

Now the folder's file is read first, and only then, with nothing more to wait
on, is the adoption asked whether its folder is still the one open
(`dirHandle === h` and `valuesStoreKey() === own`). If not, it puts nothing in
hand and writes nothing: the adoption that took over installs its own list,
and A's list stays where it is stored, its file merged the next time A is
opened. Nor does an adoption overtaken while its worksheet is read attach it:
attached then it would be kept under the folder open (`leaks.store`). Measured
in Chromium: two adoptions started together with A's key read slowed, the lone
file of A with Open case folder on B, and the takeover landing during A's file
read — each time B's stored list holds nothing of A's, B's Okafor is marked,
and B's later save writes no keep for him; A's worksheet, read slowly, is not
attached while B is open.

**…and what that left open (a review of it).** The paragraph above claimed an
overtaken adoption "puts nothing in hand and writes nothing". It asked only
before the list, and the list was not the only thing that crossed. Each of
these was reproduced in Chromium on that build and on main alike:

- *The key.* `loadKeyFromBytes` ran after the key file's read with nothing
  asked: A's key, read slowly while Open case folder was used on B, was put
  in hand over B's and filed in the Key list under `folderName`, by then B's.
  B's Brief read its pseudonyms as plain text, the status bar said "Key: Lee
  Opposition" over A's bindings, and " Okafor testified." typed into B's
  Brief was saved as "Pemberly testified." — A's pseudonym, which no row of
  B's key reverses. Now `gone()` (`dirHandle !== h` or `valuesStoreKey() !==
  own`) is asked after EVERY wait in `adoptFolderNow` — the folder listed,
  the older build's state moved, the key file read, and again once the key is
  parsed (`loadKeyFromBytes`'s `still`) — and an overtaken adoption returns
  `found.overtaken` with nothing more put in hand. The key is filed under the
  adopting folder's own name (`h.name`).
- *The callers.* `attachKeyForFile` returns false for an overtaken adoption,
  and `openFileNow` then opens a file of the overtaken folder only where the
  folder open holds it: a lone file of A whose folder B overtook used to open
  anyway, under B's key. `openFolderNow`, `readWholeFolder` and
  `readFolderAfterRun` stop where it is overtaken; the adoption that took over
  opens its own document.
- *The list in hand, written under the new folder's id.* Adoption names its
  folder first and puts that folder's list in hand only once it has been
  read, so in between `valuesStoreKey()` is the new folder's while the list in
  hand is still the last one's, and `persistValues()` wrote it there whoever
  called it: a keep taken in A's Brief still on screen; A's folder sweep
  ending while B was still listed (`refreshKeepLocality` settling a pending
  keep); A's worksheet parse finishing after B was opened (`attachLeaksNow`
  laying answers back and mirroring keeps). Each time B's stored list became
  A's — B's plaintiff unmarked, `no: Okafor` and A's flags written into B's
  `New Real Values.txt` by B's next save. Now `persistValues` writes the list
  where it was READ from (`flagsFor`); `listAway()` (a list in hand that is
  not the folder open's) keeps `refreshKeepLocality` from reading it against
  the folder open and `saveValuesFile` from writing it into that folder;
  `attachLeaks` takes the adoption's `still` and lays nothing back once its
  parse ends in another folder.
- *The document on screen.* Until the new folder's own document is up, the
  one on screen is the last folder's, and four things took it for the
  new folder's. A keep or flag taken in it once the new folder's list was in
  hand — B's worksheet being read, on a synced drive for seconds — went into
  B's list (`no: Okafor` again, by "Keep in this case" on the Okafor standing
  in A's Brief): `docListAway()` (the list in hand is not the one the
  document's folder keeps) now refuses `setKeep`, `flagSelection` and
  `phraseSelection`, and says so. A save of it wrote a name typed into it as
  B's pseudonym ("Thackeray testified." in A's file): the save refuses while
  any folder is being read (`adopting`, held by `adoptFolder`, `openFolder`
  and `openFile` until the new document is up) and wherever the document on
  screen was opened in another case folder than the one open (`spotsFolder`
  against `stateFolder()`) — which is also the state the second "Discard
  unsaved edits?" of an opening leaves when it is declined. And the
  converter and the Space prompt marked a typed name with the key in hand;
  marked so, it was B's pseudonym in A's text, and when A's document was next
  read under A's key it stood there as plain text and went to the file with
  nothing said. They wait now while `keyAway()` (either of the save's two
  conditions). A spot keep is the document's own and is kept under the folder
  the document was opened in (`spotsFolder`, set by `openText`, by
  `openFolderNow` and the bar's Attach key as they take the document into the
  folder, and by `forgetFolder`), not the folder open: "Keep just this one"
  on Okafor in A's Brief while B was read landed on B's Brief.txt, and B's
  plaintiff was unmarked and left in the clear by every save.

Measured in Chromium, each failing on the build before and passing after: A's
key slowed with Open case folder on B (B's export carries only B's
pseudonyms); a lone file of A with B opened meanwhile (not opened; B's Brief
up); a keep in A's Brief while B's key is read (A's list holds it, B's
nothing); A's sweep ending while B is listed slowly, and A's worksheet parsed
after B opened (B's stored list stays B's own, with its own flag); a spot keep
in A's Brief while B is read; a save of A's Brief while B's worksheet is read
(refused); a keep and a flag on A's Brief while B's worksheet is read
(refused, B's list empty, B's Okafor orange); A's edited Brief kept over B's
opening by Cancel (the save refused, A's file untouched).

Left as it is: a document kept on screen that way and then opened again from
its own folder is rebuilt under its key (`retranslate`), which takes the page
as it stands for its own text (`__built`), so a name typed into it meanwhile
is not written as its pseudonym but left and named in red, as after any key
change. A lone document — opened with no folder — kept on screen that way
over a folder opened meanwhile still reads, marks and saves under the key in
hand, as a lone document always has (a key chosen with one open answers it);
a keep or flag taken in it is refused, since the list in hand is the
folder's.

### Nothing the case is owed is written into Text Files (`textFolderOpen`)

The Text Files folder is the one uploaded to the drafting model, and
PDF-Linker reads `New Real Values.txt` from the case folder and nowhere else
(`_pn_reader_file_text`); a copy in Text Files it skips as a tool artifact, so
it is neither applied nor ever removed. With Text Files picked as the folder,
`saveValuesFile` wrote the list into it on every Ctrl+S and `markValuesSaved`
recorded it as handed over. Measured: the witness flagged was in `Text
Files/New Real Values.txt` after one save, and the case folder held nothing.
The file can hold real names the exports do not: a `phrase:` line over a
pseudonym writes the faked word's real name, an owed `no:` its real value.
The warning that should have stopped it was taken down by the first document
the folder opened (`openFileNow`'s `hideKeyOffer`), and a Text Files folder
remembered by name — every case's under the one name — was re-adopted for a
file opened on its own with only "Text Files · 1 document, key attached."

Now, while `textFolderOpen()` (the folder adoption read as Text Files, by
`looksLikeTextFiles`, or merely named so):

- `saveValuesFile` writes nothing, marks nothing saved and puts up no picker
  (one opens where it was last, which is that folder); the Ctrl+S toast says
  the list is still unwritten and why, the way the no-folder save does, and
  the Flagged panel says where it goes. A save that wrote nothing at all now
  leads with "Nothing saved" (it read "Saved the flagged list is still
  unwritten", in the no-folder save too). `saveLeaks` writes neither through
  the folder nor through a worksheet handle inside it — an earlier version's
  copy, which adoption attaches like any other.
- The offer bar (`offerFolderAbove`) is put up by adoption itself, whichever
  way the folder came — Open case folder, a remembered one for a lone file,
  the app's own pick — and stays while it is the folder open; a case folder
  adopted takes it down. It names a `New Real Values.txt` or `LEAKS.xlsx` an
  earlier version left there. Its button opens the picker INSIDE the folder (a
  child handle cannot open its parent), so it says to step up one level.
- A `New Real Values.txt` found in a Text Files folder is not read into its
  list (this build writes none there, so it is an earlier version's, written
  from the one list every Text Files folder shared), and the bar says to
  DELETE it and flag or keep again in the case folder what the case needs.
  The first version merged it into the folder's list, as adoption does with
  a case folder's file, and told the operator to move it up. Measured: a
  stray file holding `no: Okafor` went up with the list into the case folder
  (`carryUpTextFiles`), took the orange mark off that case's plaintiff, and
  was written into its `New Real Values.txt` by the next Ctrl+S; moved up by
  hand, it would have written over the case's own file with other cases'
  values. A stray `LEAKS.xlsx` is to be deleted too, its answers given again
  in the case folder's own worksheet: moved up, it would write over the one
  PDF-Linker last wrote there.
- The list made meanwhile is kept under the Text Files folder's own id, and
  when its case folder is adopted, the Text Files folder found in it
  (`isSameEntry`) gives its list up into the case's (`carryUpTextFiles`,
  `TD.mergeStoredLists`, nothing lost, the case's own winning), said in the
  toast; the next save writes it where PDF-Linker reads it. That list holds
  only what was flagged or kept while this build had that folder open: an
  earlier version's shared list and stray file are never read into it (the
  bullet above, and "Moving an older build's state").
- A Text Files folder is remembered as `"text"`, never as a case folder
  (`rememberDir`, and adoption once it has read the folder), and
  `caseFolderFor` takes a case folder holding the file before any Text Files
  folder — an older build's, remembered as a case folder by its name, too. A
  Text Files folder is the answer only where no case folder above it is
  known, and adoption then says what it is; one that wants re-authorising
  offers the folder above rather than "its key".

`scanFolder` counts a PDF even on a light attach (`anyPdf`), since having PDFs
is one of the things that make a case folder one: a key-less older-layout
folder read light no longer reads as Text Files and has its saves refused.

Measured in Chromium: a remembered Text Files folder, a file opened alone,
one flag, Ctrl+S — the bar up and still up after a second document, nothing
written into Text Files or the case folder, the Flagged panel's Save refused
without a picker; the bar's button, the case folder picked, the flag there,
and Ctrl+S writing it into the case folder's `New Real Values.txt`. Open case
folder on Text Files: the bar survives the first document and names the stray
file; a handle-less LEAKS attach and a stray `LEAKS.xlsx` are never written
there. With the case folder and its Text Files both remembered by an older
build, a file opened alone adopts the case folder.

**The folder's order** (`viewer/doc-order.js`; text-reader.js, "THE FOLDER'S
ORDER": `moveFolderDoc`, `moveFolderPdf`, `takeFolderOrder`,
`reelFollowOrder`, `pmRenderOrder`; `test-doc-order.mjs`). The owner,
2026-11-05: "Add the ability to rearrange the documents in the case folder,
with a drag and drop and up and down arrows in pdf viewer for both PDF mode
and Text mode. This would change the order in which they are displayed and
when they appear when using continuous scroll. These preferences should
outlast the current session." The order is the one `folderDocs` (the
Documents list, ‹ › and the reel) and `folderPdfs` (PDF mode's list, ‹ ›,
scrolling on and auto-scroll) are held in, so everything that walked them by
name walks them in the order set. Each Documents row is draggable and has ↑ ↓
(shown on hover or focus); the button naming PDF mode's PDF opens the same
list of PDFs, placed on the body (inside the bar, the PDF's frame stood over
it), closed by Escape whether the keys are in the reader or the frame
(`pmKey`). A move in one list is carried to the other (`carryOrder`, through
`exportForName`/`pdfForName`): an export and its PDF stand at the same place,
and a PDF or export with no partner stays behind the one it stood behind. The
combined file stays first and is not moved. Both lists are rearranged IN
PLACE, since every cache keyed on the list itself (the name sweep, Find's
folder read) holds for any order of the same documents; the name matcher is
dropped, since a matcher may break a tie by the order it was given. A reel on
screen whose documents no longer follow one another in the new order is
hung again from the document being read, at the page being read
(`reelFollowOrder`), unless it holds unsaved edits, when the order holds
from the next document opened, and a toast says so. The order is kept per
folder (`stateFolder`) in localStorage (`textReader.docOrder`, the last 60
folders) and applied as the folder is read (`applyOrder`): a name the folder
no longer has is dropped, a document the order does not name (a new filing)
goes after the ones it does, in name order.

**One list of PDFs in PDF mode** (`pmToggleOrder`, `pmRenderOrder`,
`pmPickRow`). The owner, 2026-12-28: "The current PDF selection tab is
redundant with the pdf order tab. I can already use the re-order tab to select
the pdf, So we can consolidate the two." The drop-down (`#pm-pick`, a select)
and the ⇅ button beside it are one button, still `#pm-pick`, showing the PDF
on screen. Its list opens a PDF on a click, and closes, as the drop-down did; a
drag or ↑ ↓ reorders and leaves it open. It keeps a drop-down's keys: the
arrows, Home, End, a name's first letter and Enter. A click on the PDF closes
it, read off the window's blur since the click is the frame's own. PDFs that
are not the folder's own (picked under ⇄ PDF pages…) are listed without the
drag and ↑ ↓.

**A reorder drag is no file drop** (`dragHasFiles` in `pwa/app-web.js`, the
reader's own `body.dragging`; `test-drop-overlay.mjs`). The owner,
2026-12-17: "Get rid of drop to open in a new tab for reorganizing the order
of pdfs." The shell's "Drop to open in a new tab" cover, and the reader's own
drop mark, came on for any drag over the window, a row of the folder's order
or a page being moved included. Both now come on only for a drag whose
DataTransfer carries `Files`, a file from outside the app; a drag of a row
carries text alone, so the document stays uncovered while it is put in order.

### A form's zero-led row numbers are no margin (`GUTTER_RE`, `pageIsNumbered`; 2026-12-15)

A closing disclosure numbers the rows of its summary tables "01" to "19" down
each column. PDF-Linker writes a pleading margin number right-aligned and never
zero-led (`f"{num:>2}"`), and since 2026-12-08 reads such a column as the
form's own rows, no gutter (PDF-Linker's *Public contracts batch three*). The
reader still did: `GUTTER_RE` took " 04" for a margin number, three of them
made the page `numbered`, and the grid pinned each row to the number's slot.
The page's second run of "01" … stacked on its first, the rows between were
squeezed into a blank half page, and the numbers stood in the gutter. Measured
by the layout audit on the six-page disclosure: overlaps 96 -> 3, text through
a rule 44 -> 2, words matched to the PDF 1,946 -> 2,422 of 2,458 (page 4 alone
49 -> 441 of 445).

`GUTTER_RE` now reads a number with a leading zero as no gutter, and
`pageIsNumbered` reads a page with three or more zero-led row numbers
(`ZERO_LED_ROW_RE`) as no pleading paper, so the same form's "10" … "19" are
its rows too. Over 9,564 export pages of the contracts and samples batches the
answer changed on three: the disclosure's two table pages and an OCR'd chart
whose axis digits had made it "numbered". The three overlaps left are a lone
row number on a line of its own set against the heading under it.
