# PDF mode (`text-reader.js`, "PDF mode")

**📑 PDF mode** (`#pdf-mode-btn`, Ctrl+Shift+M) shows the case folder's PDFs in
the PDF viewer in the reader's own tab, and the same button goes back to the
text. The code is the "PDF mode" section of `viewer/text-reader.js`, after
`openPdfInTab`; the test is `test-pdf-mode.mjs`.

## A viewer frame per PDF

Each PDF opened is `viewer.html` in an iframe under `#pdf-mode`, handed the
file and its folder handle through `__pdfViewerLoadLocal`, as the app's shell
hands a PDF to a tab. So every tool works, and Save writes the folder's file
in place with the viewer's own check against a newer copy. `pmFrames` keeps
the frames by PDF name: switching PDFs or going back to the text hides a
frame without closing it, so its page, zoom and unsaved changes are kept. At
most `PM_FRAMES_MAX` (8) are open; the one shown longest ago with nothing
unsaved is closed to make room. A new folder (`pmTakeList`, when
`folderPdfs` is another array) drops the old frames, after asking if any of
them has unsaved changes.

- **Hidden by `visibility`, not `display`.** A `display: none` viewer has no
  size, so its overlays are measured at zero. Even with `visibility: hidden`,
  Chromium was seen putting a hidden frame back at its top, so `pmShow`
  records each frame's scroll as it hides it and puts it back when it shows it
  again without a page.
- **Auto-scroll.** A hidden frame's auto-scroll is paused
  (`autoScroll.pause()`). `autoscroll.js` fires `autoscroll-end` on the
  frame's window when it reaches the end. PDF mode opens the next PDF on that
  event and calls `autoScroll.resume()` there. The reader's own auto-scroll
  stands down while PDF mode is on (`autoRunning` checks `pdfModeOn`).
- **Keys.** A capture `keydown` on the reader's window keeps the reader's
  shortcuts from acting on the hidden text and hands focus back to the frame.
  The frame gets a capture listener of its own for Ctrl+Shift+M and
  Alt+PageUp/PageDown.

## A finished case opens in PDF mode

`pdfModeIfSettled` enters PDF mode by itself when a case folder is opened
whose last run finished over an hour ago with no leaks: the owner's
decision of Nov 2, since by then the text has been reviewed and what is
left is reading the PDFs. The rule is Home's (`case-folders.js`,
`opensInPdfMode` over `folderStatus`, `SETTLED_MS`): a DONE stamp newer than
any ETA marker and older than the hour, no worksheet (any name `LK.isLeaksName`
takes, mapped to `LEAKS.xlsx` for `folderStatus`) and no export held as
`.LEAK` (`folderDocs`' `quarantined`). Every run rewrites DONE, a
`--fix-leaks` run included, so the hour counts from the run that left the
folder clean. A DONE stamp written overnight, 9:00 PM to before 8:00 AM local
time (`finishedOvernight`, `OVERNIGHT_FROM`/`OVERNIGHT_UNTIL`, read off the
stamp file's time), keeps the folder on the text however long ago it was: no
one has reviewed an overnight run's text, and the owner does one final review
of it. It is read off the folder as it stands when it is opened.

**…except a draft to read** (`freshDraft`, `noteDraftSeen`,
`textReader.draftsSeen`; 2026-11-03). The owner: "exception to the existing
auto open in pdf mode rule. If there is a new or edited md. file, open to it
in text mode, with side by side turned off." A My-Macros Markdown draft has no
PDF, and one written after the folder settled is the new work in it. Where
`opensInPdfMode` holds, `pdfModeIfSettled` first asks `freshDraft(st.at)`: a
`.md` in `folderDocs` written after the DONE stamp whose `lastModified` is not
the one the reader last showed it at. The reader records that time, per
folder (`stateFolder`), whenever it reads a draft from disk to open it
(`openFileTail`) and after it writes one (`writeInPlace`). So a draft the
operator has read, or saved from the reader, does not pull the folder out of
PDF mode again until My-Macros rewrites it. The newest such draft is opened
(`openFolderDoc`) and side by side shut with `setSideBySide(false, { remember:
false })`, the stored setting untouched. A draft from before the run is not
new: there were no records before this rule, and an older draft would
otherwise have kept every folder holding one out of PDF mode. The exception
stands only where the folder would have opened in PDF mode. A folder that
opens on the text anyway (within the hour, with leaks, overnight) opens on its
export as before. The record keeps the last 60 folders. Test:
`test-pdf-mode.mjs` section 10b (a draft after the stamp, side by side off and
still stored on, opened again once read, rewritten and opened on it again, a
draft from before the run, a folder not yet settled).

It runs only where a case folder is OPENED: the reader's Open case folder
(`openFolder`, not when the folder picked is the one already open), and the
shell's `openCaseFolder` (Home's button and its Case folders rows), which
passes `{ caseFolder: true }` as `__textReaderLoadLocal`'s fourth argument.
A tab brought over from another window carries its folder without it, and
opens on the text. Only a folder open in full (`folderOpen`, not a light
attach or a Text Files folder) with PDFs, and only while it is still the
folder open after the look. Tests: `test-case-folders.mjs` (the rule) and
`test-pdf-mode.mjs` section 10 (the clock moved on in the page, and a
fixed-offset time zone putting the stamp at a chosen hour).

## Continuous scroll

`pmWire` listens for `wheel` on each frame's window. Wheel turned past either
end of the document (`PM_OVERSCROLL` px, within 700 ms) opens the next PDF at
page 1, or the previous one at its foot. The pill `#pm-edge` shows the next
PDF's name while the wheel is turning. The listener is not passive: for a
moment after a switch (`pmQuietUntil`) it uses up the rest of the wheel's
movement, so the new PDF does not scroll straight back out of where it
landed.

## Find through the folder

`find.js`'s `createFind` takes `onEdge(dir, query)` and `edgeOn()`. When a
step would run off either end of this document's matches, or there are none,
the viewer asks `window.__pdfFolderFind`, which only the reader sets.
`pmFolderFind` goes through the folder from the current PDF in that
direction. For each PDF it reads the text on the reader's side (`pmPdfText`:
pdf.js `getTextContent`, joined as the text layer joins it and folded by
`find.js`'s `normalize`). It opens the first PDF with a match, waits for that
page's text layer (`pmTextReady`), and calls `Find.openAt` (through
`__pdfViewerFind`) to stand on the page's first match, or its last when going
back. If no other PDF has a match, it comes back round to this one. A page
with no text is read from the viewer's saved OCR (`ocr-store.js`, by the
bytes' SHA-256), so a scan is found once the viewer has recognized it.
`pmText` caches each PDF's text by size and modified time. `pmFindSummary`
counts the matches through the folder for the top bar whenever the viewer's
find input changes.

## Only while the folder is read on

Going on from one PDF into the next, by wheel, by auto-scroll or by Find,
happens only while ↕ Read folder on (`settings.reel`) is on (`pmFolderOn`).
The frame's `__pdfFolderFindOn` hook gives the viewer's `edgeOn` that
answer, so with the setting off the viewer's Find goes round its own matches
as it does outside PDF mode. The reader's own Find follows the same setting
(`findFolderWide`): off, `scanFindFolder` does not read the folder as you
type, `findRest` and `findCombined` are empty, so Enter and › stay in the
document, and the bar says "this document only". Replace all is not a search
and keeps its reach: `replaceAllEverywhere` asks `findRest({ all: true })`,
and `awaitFolderScan` reads the folder for it with `scanFindFolder({ all:
true })`. Turning the toggle restarts an open find.

## Back to the text

`exitPdfMode` reads the shown frame's page and calls `pmBackToText`. That
finds the text page whose `PS.pdfPageOf` is the nearest at or before it,
among the pages `pdfSources` matches to that PDF, opening the PDF's export
(`pdfForName`) if the document on screen has none. A PDF whose file changed
while PDF mode was on (saved in the viewer) is dropped from `pdfCache` and
`pdfSizes`, and `refreshPdf` reads it again. The theme is read back from
`localStorage`, since the viewer can change it.

## The case folder's name in PDF mode (2026-11-20)

The owner: "I should be able to see the case folder name in pdf mode." The
status bar that names the folder in the text is hidden in PDF mode, so the
controls now open with it: `#pm-folder` ("📁 <folder>", the whole name on
hover, cut with an ellipsis past 320px), set by `pmFolderShow` on entering
PDF mode and whenever the PDF in front changes. `test-pdf-mode.mjs` (1).

## The case tools in PDF mode (2026-12-16)

The owner: "A lot of these tools would be useful in PDF Mode. Ideally I work
in PDF mode, using Text mode only for psudonymization." The Tools menu used to
keep only Notes in PDF mode (`body.pdf-mode #tools-menu > :not(#notes-btn)`);
every tool is offered there now, and each goes to the PDF instead of the text:

- **A row going to a page** (a fact's number, an objection's or a request's
  number, an attorney-fee objection, a duplicate exhibit, a brief's page in
  the Fact table) calls `goToExportPage(d, i)`: export `d`'s page `i`, read
  for its `PS.pdfPageOf` (a banner page takes the next numbered page's, as a
  note does), shown in its PDF through `pmShowPdf`. The export's pages are
  read by the file's stamp (`exportPagesMemo`), so the text is never opened
  behind the PDF. An export with no PDF among PDF mode's says so in a toast.
- **A link to a PDF's page** (a placed cite, Cited pages' "from" link, ↗ PDF)
  goes through `openPdfSrcInTab`, which in PDF mode shows the PDF here among
  the folder's (`pmShowPdf`) rather than in a tab of its own.
- **Above the PDF.** The PDF's frame stands at z-index 45; the Tools menu (40)
  and a tool shown over the page (36) were under it, so the menu opened out of
  sight there (Notes, at 60, was not). In PDF mode they stand at 55.
- In text mode nothing changed: each still goes to the text.

`test-tools-pdf-mode-screen.mjs`.
