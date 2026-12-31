# Legal Citation Linker — Project Context

A Chrome MV3 extension that intercepts PDF navigations, renders the PDF in a
bundled PDF.js viewer, detects legal citations (CA Bluebook + CSM), and
overlays clickable underlines that link to Westlaw or Lexis+. Faithful port
of an earlier Python script `pdf_linker.py`. The extension folder layout,
build steps, and feature list are in `README.md`; the citation grammar is
documented inline in `citation-linker.js`.

## Architecture in one paragraph

`background.js` uses declarativeNetRequest dynamic rules to redirect PDF URLs
to `viewer/viewer.html`. `viewer.js` loads PDF.js (4.6.82, downloaded by
`fetch-pdfjs.py` into `pdfjs/build/`), renders each page in two passes
(canvas + text layer), then calls into `citation-linker.js` to place
overlays in `linkLayer` and `highlights.js` to wire up text-selection
behaviors. Footer-derived naming is handled by `footer-naming.js` (rule
engine), `disambiguation.js` (cross-tab collision registry over
`chrome.storage.session`), and `naming-override.js` (per-document override).
Provider toggle, naming mode, the websites citation links run on, and extra
URL patterns live in `options.js`, `popup.js`, and the viewer toolbar with
`chrome.storage` (sync for global prefs, session for per-doc overrides and
cross-tab registry, local for the citation repo). `citation-site-rules.js`
holds the site defaults and the match-pattern matcher, shared by the Options
page, the background worker's content-script registration, and the content
script itself. Per-provider URL builders are in `code-tables.js`, which also decides whether
a statute key names federal authority — federal materials search nationally,
since the `jurisdiction=CA` filter that scopes a California statute search
hides them. `viewer/federal-codes.js` holds the tables that classification
runs on (C.F.R. titles for named regulation series, U.S.C. titles for the
federal codes numbered section-for-section with their codification, and the
number and bulletin shapes for IRS revenue rulings).
`content/claude-citations.js` reads a chat page as ONE string (short forms point
back to a full cite in an earlier paragraph, which a per-block scan cannot see)
and keeps a per-URL memory in `viewer/citation-memory.js`, because such a page
unmounts its own messages as the reader scrolls: without it the Table of
Authorities loses cases on the way down the page, and an italicized short name
loses the full cite it refers back to. The memory makes the panel cumulative for
as long as the reader stays on the conversation, and feeds the remembered cases
back into detection as `findAllCitations(text, { priorCases })`. It is cleared
when the app navigates to another conversation (origin + path; a query string or
`#fragment` is the same page), and it outlives a reload: each conversation's
record is written to `chrome.storage.local` under its own key (debounced, plus a
`pagehide` flush) and hydrated on the way back in, with `prunePageIndex()`
holding the stored history to the 40 most recent conversations and a fortnight.

`viewer/shift-space-open.js` is a third shared file — a classic script loaded
both by `viewer.html` and as an all-sites content script — that turns
Shift+Space into a middle click; it finds its targets geometrically (the
selection's rects vs. each link's rects) because our citation overlays are
never inside the selected DOM, and hands the URLs to `background.js`, which is
the only place that can open an unfocused tab (`chrome.tabs.create`,
`active: false`). Two things there are easy to get wrong and are commented at
the call site: the hovered link comes from `a[href]:hover` (the browser's own
hit-test state) rather than tracked mouse coordinates, and an overlay that
paints only part of what it knows — `claude-citations.js` skips citations
scrolled out of their container — registers a source on
`window.__shiftSpaceLinkSources` so a selection still reaches the undrawn ones.
The text reader's citation links are six-pixel strips at the foot of each line
(the text above stays selectable and editable), so each strip carries
`data-text-height`, the height of the line it underlines, and the shortcut
measures it as the whole line fragment for the pointer and the selection. That
contract is a DOM attribute rather than a source, because the extension's copy
of the script, running in the PWA's pages in an isolated world, can't see the
page's own `window`. Without a worker the links open by `window.open`, counted
from each call's answer (not `noopener`, which answers null either way): Chrome
lets a page open one tab per keypress unless the site is allowed pop-ups, and
the toast says so when the rest were blocked.

## Design notes

The detail behind each area is in `Design Notes/`, one file per area, moved word for word from this file. Read the file for the area you are changing; search them by function or file name.

- **[The editor (Acrobat-style tools)](Design%20Notes/Editor.md)** — The PDF viewer's editor: chrome (the top bar's three columns) and tools rail, the comment model (`annotations.js`, `annot-pdf.js`), passwords (`pdf-crypt.js`), Edit text (`pdf-text-edit.js`), Find, Print, link drags, blank-space presses (`blankDrag`) and `repairTextLayer`. Every document tool starts from `bakeCurrentEdits()` so unsaved comments survive, and pdf.js must not draw annotations the model owns.
- **[Page notes](Design%20Notes/Page%20notes.md)** — 📌 Notes in the text reader and PDF mode (`viewer/page-notes.js`): a note pinned to a page of a case folder's document, kept in `Page Notes.json` in the case folder in the pseudonyms, every note of the case in one list going to its page, a 📌 on each page label, and the list under the hearing's own note on Home (`pageNotesOf`).
- **[Attorney fees](Design%20Notes/Attorney%20fees.md)** — 🧾 Attorney fees in the text reader (`viewer/fee-review.js`, `viewer/fee-sheet.js`, `viewer/xlsx-make.js`): a fee motion's billing entries read off the rows PDF-Linker wrote, the opposition's objections (a table's rows, a brief's sentences) put beside the one entry each picks out and otherwise left open with the reason, and `Attorney Fees Review.xlsx` written into the case folder with a Ruling pick-list and formulas for the hours and fees allowed and the lodestar. Rules over the text, no model; the sheet is in the pseudonyms.
- **[Objections](Design%20Notes/Objections.md)** — ⚖ Objections in the text reader (`viewer/objections.js`): a document's numbered evidentiary objections read by their shape in the export (a ruled table, or rule 3.1354's prose form), ruled on in a grid (Sustained, Overruled, In part, the ground ticked), kept in `Objection Rulings.json` in the case folder and copied out in the ruling's list form, in the pseudonyms.
- **[Judicial notice](Design%20Notes/Judicial%20notice.md)** — 🏛 Judicial notice in the text reader (`viewer/judicial-notice.js`): the items a request for judicial notice lists, read by their shape in the export (numbered, by exhibit, lettered, or the one sentence of a request that lists nothing), ruled on in the Objections grid's layout (Granted, Denied, In part, the Evidence Code provision ticked), kept in `Judicial Notice Rulings.json` in the case folder and copied out in list form, in the pseudonyms.
- **[The authorities list for a Lexis check](Design%20Notes/Authorities%20list.md)** — The Table of Authorities panel writes each case and statute in California Style Manual form (`viewer/cite-list.js`: `csmStatute`, `csmCase`), gathers the pages a case is cited to (`pinsOf`, `enrich`), and copies or saves the list (`listText`). Detection is untouched; a case whose names the file holds as pseudonyms is listed by its reporter cite alone (`veiled`). The viewer's More menu switches the panel on.
- **[Cited pages](Design%20Notes/Cited%20pages.md)** — 🔖 Cited pages in the text reader (`viewer/cited-pages.js`): the record cites PDF-Linker could not place, a source at a time, matched to a PDF and bookmarked there at once under `Cited` (`setCitedBranchInBytes`), the match kept in `Cite Matches.json` for every later run. `locate` and `citedBranch` are ports of PDF-Linker's and change only with it. Also the record-cite check (`viewer/cite-check.js`): a cite to an exhibit, a paragraph or a page its source does not have, flagged on the button, in the popup and in the Fact table, read off the list alone.
- **[Exhibit cites](Design%20Notes/Exhibit%20cites.md)** — copy with citation from an exhibit (`viewer/exhibit-cites.js`): which exhibit a page is in, and which page number it is cited by
- **[Record links](Design%20Notes/Record%20links.md)** — a brief's record cites as links in PDF mode (`viewer/record-cites.js`, `viewer/record-links.js`): which PDFs and pages count as a party's brief, the grammar, where a cite goes, side by side or a window, a form named by hand.
- **[Fact table](Design%20Notes/Fact%20table.md)** — ▦ Fact table in the text reader (`viewer/separate-statement.js`): a separate statement's rows, read off the lines of cells PDF-Linker writes, as a table of fact, evidence, status, response and reply. Covers how the columns, row numbers, evidence and status are read (rules over the text, no model), the filter, search and sort, the cites linked to the pages `Cited Pages.json` places them on, a copy written in the pseudonyms, and the Briefs column (`viewer/fact-cites.js`): the pages of the folder's briefs that cite each fact by number, and the disputed facts no brief cites.
- **[Duplicate exhibits](Design%20Notes/Duplicate%20exhibits.md)** — ⧉ Duplicate exhibits in the text reader (`viewer/duplicate-exhibits.js`): every export cut into its exhibits at their label pages and compared by their four-word runs (rules over the text, no model), the ones that are one document or part of a longer one listed with the copy to read first. Nothing is written.
- **[The text reader (`viewer/text-reader.html`)](Design%20Notes/Text%20reader.md)** — `viewer/text-reader.html` over pure `textdoc.js`, `pseudo-key.js` and `xlsx-read.js`: Find/Replace, the ⇄ Raw page view, the Did not OCR, OCR This Page and Use my text lines, 💬 comments kept in the export's block after its last page and in the PDF by PDF-Linker (`commentsBlock`, `paintComments`), words struck through marked ~~so~~ with S̶ Strike and shown struck, kept in the PDF by PDF-Linker (`TD.strikeEdit`, `dressStrikes`), their marks taking no room in any layout (`TD.strikeLayout`), the Pages tab (`renderPagesTab`: pictures of each page, drag-to-tick, `markDidNotOcrPages` for several pages at once), margin numbers the OCR missed put back (`readExport`, `restoreMarginNumbers`), the numbered margin kept out of a selection, the screenshot's fakes, copy, cut and drag in the pseudonyms (`copyOfSelection`, `TD.clipText`), a typed name written as its pseudonym however quickly it is saved (`TD.typedSpans`, one converter wait per page), flagging a name the run half faked (`clearPieces`), flagging by selecting with 🚩 switched on (`setFlagMode`), the LEAKS review walk, its ‹ going back the way the review came (`trailBack`), Instance ‹ › stepping the value in front through where it stands (`stepRowInstance`, `stepNameInstance`), and its rows still to answer marked ahead of it (`pendingSheetRanges`), a name wrapped inside a caption's column (`columnHits`, shown, marked and saved), taking a value off the Master Keep (`withdrawMaster`, every case's own keeps of it with it), a keep PDF-Linker has spent never handed over again (`TD.spendLines`, only in the folder its line was written into: `writtenWhere`), a control word in the key's Replacement cell read as an instruction and never written (`keyCellKind`), its name withheld from a print, a screenshot or a copy (`egressSwaps`), the master workbook attached once and re-read when a run changes it (`restoreMaster`, `refreshMaster`), a warning while PDF-Linker is running on the folder (`checkRun`, from its `ETA …txt` marker), ▶ Re-run PDF-Linker saving everything, starting the folder's launcher through PDF-Linker's `pdf-linker:` link and closing the folder (`rerunLinker`), and scaling fixes (`buildMatcher` by first word). Real names exist only in the page; a save writes the fakes and refuses if a bound real value would reach the file.
- **[Text reader: layout and navigation](Design%20Notes/Text%20reader%20layout%20and%20navigation.md)** — The reader's PDF pane under load (`PDF_BYTES`, `DRAWN_MAX`, `releasePage`, draw order) and the `pdf-fonts.js` font document every `page.render` must draw on; the viewer drawing only near pages, at `devicePixelRatio`; side by side, each pair one size (label levelling, shed pages) and level across the reel's seams (`matchReelGaps`), the wheel moving both columns in one frame (`onSyncWheel`) and the PDF in the screen's own pixels (`sizeCanvas`, `pageOutputScale`); the grid kept with the pane shut (`gridOn`) and the PDF's right margin (`docBodyRight`); the numbered margin, and only the numbers in their order on the grid (`numberChain`); a condensed transcript's sheet (four deposition pages, each its own 1-25) read a line a row, never on the grid or slotted (`headerSaysCondensed`); a key value's blank run read as one gap; the runaway walk (`leaks.walkStep`); light adoption; `forgetFolder`; only the folder's own key takes its flags off (`keyFolder`); each folder's state kept by its own id, not its name (`dirIdFor`); nothing the case is owed written into Text Files (`textFolderOpen`).
- **[Text reader: hangs and freezes](Design%20Notes/Text%20reader%20hangs%20and%20freezes.md)** — Each reader hang and its bound: a PDF closed under a job of the PDF queue never again holding it (`closePdfInfo`, `opListOf`, `PDF_JOB_STALL`), `PAGE_ITEMS_MAX` on a page's text items, `PARTY_WORDS` on the cited-party regex, a one-pass `blankRanges`, and coalesced or deferred layout, grid and citation passes. Also the `localStorage` breadcrumb and console hold lines that name the pass, and the extension's citation script standing down on the reader.
- **[Text reader: rule glyphs and columns](Design%20Notes/Text%20reader%20rules%20and%20columns.md)** — How `viewer/rules.js` draws PDF-Linker's box-drawing glyphs as table rows, a caption's column of `)`s drawn as its box's side (`captionParens`, `markParen`) and its two sides edited as columns, neither moving the other (`captionEdit`, `captionKey`), every rule of a page on one column grid so a line straight in the file is straight on the page in both views (`fitRuleRows`, `pageGrid`, `.rg` runs, `fitWide`), and `viewer/columns.js` sets space-separated columns on a character grid (`textdoc.columnCuts`, `columnBands`, `pdfsync.charGrid`), a second column placed for the font with a gutter (`placeColumns`, `alignColumns`), and a box row's first cell set in where the export indents it (`indentBoxRow`); `spreadTops` keeps numbered lines fixed; small type between the numbers in one size, never under the PDF's (`evenHalfLines`); a picture's words fitted into its room so nothing moves and no white is held under the PDF page (`rowLayout`'s `spread`); no line ever drawn on top of another, a crammed run between two numbers taken down alike, a caption's two columns side by side (`fitRuns`, `spans`); a pleading line's size its first piece's and its bold or italics only where the face covers it (`firstPieceSize`, `faceCovers`); measured against thirty public filings by `audit/layout-audit.mjs` (items where the page shows them, scans by invisible text, faces off the font program, rows by words, runs at their own sizes); a scan set in one size, evenly between the matches that agree (`scanLayout`, `scanPage`, `scanTypeSize`); a form's checkboxes one piece, drawn as boxes (`checkboxRanges`, `dressCheckboxes`); and beside its PDF each piece of a form line at its PDF item's x and size (`pdfsync.lineItems`, `planCells`, `placeLine`), every matched page's runs in the PDF's weight and slant, pleading paper in the reader's own type (`pdfFace`, `pdfsync.faceRuns`, `columns.faceLine`, `numberedRowOf`), and a box's bars on the PDF's grid (`pageGrid`'s place and reach, `.fit`), every export line still one line on its own row; a drag down one column of a box or a page in columns taking that column alone, painted and copied (`applyColSel`, `colSelSkips`); a scanned court form drawn in its blank's type, read off PDF-Linker's `Form Templates` (`form-templates.js`, `formTypeOver`), and a value in another size than its label a piece of its own (`sizeSteps`). The wrapper spans carry no `data-fake`, so serialization is unchanged.
- **[Fixes applied in earlier sessions](Design%20Notes/Earlier%20fixes.md)** — Six older fixes, each explained at its call site: invisible text selection in `viewer.css`, the highlight context menu in `highlights.js`, `rectsForRange` in `citation-linker.js` matching citations by DOM text instead of item index, the eCMS allow rule in `background.js`, the sticky toolbar's scroll container, and SharePoint links that serve a viewer page instead of the PDF (`web-pdf.js`).
- **[Visual design](Design%20Notes/Visual%20design.md)** — The design system Home and the shell are drawn in: four state colours (in progress, done, wants a look, wrong) and neutrals for the rest, a status as a dot and words, filled only for a problem, three radii and one control height, sentence-case heads, and one accent across the shell, the PDF viewer and the text reader.
- **[Naming system (current session)](Design%20Notes/Naming.md)** — How the viewer names documents: source mode or footer mode, with a global default, a per-document override (`naming-override.js`, `resolveNaming()`) and cross-tab disambiguation (`disambiguation.js`). Covers the rule order in `footer-naming.js` (outermost wrapper first) why a PDF opened from disk keeps its own filename, and the toolbar rename renaming the file on disk (`renameOnDisk`).
- **[Saved OCR (`viewer/ocr-store.js`)](Design%20Notes/Saved%20OCR.md)** — `viewer/ocr-store.js` saves each OCR'd page's word boxes in IndexedDB, keyed by a SHA-256 of the document's bytes plus the page number, so a scan is not recognized again. Covers the keep window (`ocrCacheDays`), moving pages after edits (`remapOcrPages`) and `OCR_RECORD_VERSION`; tests in `test-ocr-store.mjs`. Also which pages Recognize text reads: a scan under an e-filing stamp (the stamp kept) and a garbled invisible text layer, never visibly garbled text (`test-ocr-button.mjs`). And a page marked as having a bad text layer by right-click in the text reader's side-by-side PDF pane (`/PDFLinkerBadTextLayer` on its dictionary, `markBadLayerInBytes`): read from its picture here, left out of the reader's screenshot, its only-there LEAKS rows answered no, and rebuilt by PDF-Linker's next run (`test-bad-text-layer.mjs`, `test-reader-bad-layer.mjs`).
- **[Page rotation (`viewer/rotation.js`)](Design%20Notes/Page%20rotation.md)** — `viewer/rotation.js` turns pages on screen and saves the angles through `applyPagePlan`. Covers the display frame versus the page frame (cross between them through the cached viewport, not `currentScale`), citation underlines and OCR spans on turned pages, and why anything reloading edited bytes must call `pageRotation.clear()`. `applyPagePlan` works inside the source document, so bookmarks, page labels, forms and attachments survive a saved rotation, Organize and deletion (`pruneOutline` drops bookmarks to deleted pages; `test-page-plan.mjs`).
- **[Redaction (`viewer/redact.js`, `pdf-edit.buildRedactedPdf`)](Design%20Notes/Redaction.md)** — The Redact tool (`viewer/redact.js`, `buildRedactedPdf`) and its text-reader version: the copy is a fresh raster of every page, carries no metadata and never overwrites the open file. Also covers boxes in PDF user space, the key sweep (a name wrapped down a caption's column read off the page as it is laid out, `pageLayoutFromSpans`), per-PDF stores, geometric drags (`textRectsUnder`), turned pages' text-layer frame and its guard (`layerOnSheet`), sideways text the screenshot leaves out (`sidewaysSpans`), the shortfall check against the export, and the copy's name scrubbed as PDF-Linker scrubs an export's (`scrubbedStem`).
- **[The reel: the case folder read as one document (`text-reader.js`)](Design%20Notes/The%20reel.md)** — How `text-reader.js` reads a case folder as one document: `doc.pages` holds every member's pages and `reel` tracks the members (each with its folder entry `d`, the file it was read from `base`, and `editSeq`). Appending never moves an index, a prepend pays through `reelShift`, there is no reel off a `Combined Text.txt`, saves write one file per member after checking all of them for real values, leaving the reel puts its edits in the store of unsaved documents, a parse built ahead is used only while the file is unchanged, shedding keeps the undo history, spot keeps are filed under the member that owns the page (`spotsListOf`), `REEL_MAX` is 25, and a document past `LONG_DOC_PAGES` (150) is shed by the page, Find, the LEAKS walk and the names walk reading its pages not built off their text and building only the pages they need.
- **[PDF mode (`text-reader.js`, "PDF mode")](Design%20Notes/PDF%20mode.md)** — 📑 PDF mode shows the case folder's PDFs in the full PDF viewer in the reader's own tab (a `viewer.html` frame per PDF, kept with its unsaved changes). Covers continuous scroll from one PDF into the next (wheel past the end, `autoscroll-end`), Find through the folder (`find.js`'s `onEdge`, `pmFolderFind` reading each PDF's text and saved OCR), frames hidden by `visibility` with their scroll put back, the way back to the text at the PDF's page (`pmBackToText`), and a case folder opened whose run finished over an hour ago with no leaks opening in PDF mode unless it finished overnight (`pdfModeIfSettled`, `opensInPdfMode`, `finishedOvernight`).
- **[Side by side (`viewer/split-view.js`)](Design%20Notes/Side%20by%20side.md)** — The viewer's Side by side button: a second `viewer.html` frame to the right, laid out by the page that holds the viewer (`__pdfSplitHost`): PDF mode's stage, the app's tab, or `split.html` for the extension's viewer, which moves there with its PDF (by address, or a dropped file kept in IndexedDB). Covers the `scope` and the CSS that narrows the left frames, the card of choices, the divider, Scroll together in pages (`expect`, `lastLeft`), what each host does with the split's unsaved changes, the same PDF opened twice and kept as one document (`viewer/twin-view.js`), and Compare: the two PDFs' text diffed by the word (`text-diff.js`: patience anchors, margin numbers and running footers left out), each viewer painting its own marks (`compare-marks.js`), a bar to step through the changes and list them.
- **[Unsaved documents and the folder save (`text-reader.js`)](Design%20Notes/Unsaved%20documents%20and%20the%20folder%20save.md)** — With a case folder open, Replace all reaches every export (shadow pages built by the reader's own code in `#shadow-pages`) and leaves each changed document unsaved in the store (`unsavedDocs`); moving between documents never drops an edit; one Save writes every unsaved document and every decision (flags, keeps, LEAKS answers, names to fake, a Master Keep removal), in place, after the standing assertion (over the pages, not PDF-Linker's headers) and a content check (no "write over it"). Covers per-page folder counting (`TD.shownPages`), prepare/confirm/commit, the undo journal and marker, and the experiments; it reverses "the folder is never written from the bar" at the owner's direction.
- **[The reader's auto-scroll (`text-reader.js`, "auto-scroll while reading")](Design%20Notes/Reader%20auto-scroll.md)** — The text reader's auto-scroll: a pace in pages per minute, turned into pixels by each `.tpage`'s measured height; a per-screen speed ceiling; manual scrolling that suspends rather than stops (caught via `autoWritten`; `autoBusy()` holds it); sub-pixel motion snapped to the device grid. `autoRemeasure()` must run when pages move or a document opens.
- **[Keeps that ask nothing of PDF-Linker (`textdoc.keepNeedsRun`)](Design%20Notes/Keeps%20that%20need%20no%20run.md)** — When a keep needs a PDF-Linker run (`textdoc.keepNeedsRun`): a keep on a value already standing in the clear is `local` and is not written to `New Real Values.txt`. Covers the `local` and `pending` states, the folder-wide `caseFakes` index built by `sweepFolder`, and the rule that a keep is settled local only after every export is read.
- **[Home's Case folders list (`pwa/app-web.js`, `viewer/case-folders.js`)](Design%20Notes/Home%20case%20folders.md)** — Home lists the case folders opened in the app (the reader posts `textreader:folder`) and those in a once-linked Downloads folder that are today's (`isToday`, a same-named zip counting), each with PDF-Linker's run status off its ETA and DONE markers, key, log, LEAKS.xlsx and `.LEAK` exports (`folderStatus`); a click opens the whole folder in one reader (`openCaseFolder`), Downloads is re-read only where a folder's names changed (`downloadsSeen`), a run stopped part-way offers Take over (`takeOverRun`), and the rows can be put in PDF-Linker's priority line (Prioritize, ▲ ▼ ✕), each folder's place written into its `PDF-Linker Priority.json` for the run to read (`lineControls`, `liveRank`).
- **[Home's Hearings list (`pwa/app-web.js`, `viewer/hearing-sheet.js`)](Design%20Notes/Home%20hearings.md)** — Home reads the owner's Excel sheet of upcoming hearings, linked once (Date, Motion Type, Case Name, Date Submitted; `readHearings`). It reads the green and red fills as done and off (`markOfColor`, through styles.xml and the theme), takes the eCourt link from the case name's hyperlink, and matches each hearing to its case folder by case number in Downloads or among the folders opened here (`findPlace`, `downloadsIndex`), saying Downloaded, Zip in Downloads or Not downloaded. A hearing whose folder is found carries it: PDF-Linker's status and the folder's Word, Log to share, Prioritize and Take over buttons (`hearingItems`, `folderControls`); Case folders, above, lists only the folders no hearing on the list claims. Off calendar / On calendar write the red fill into the sheet (`markHearing`), waiting while Excel holds the file (`hearingEdits`); words in a Date cell are a note behind a * (`dateNote`). A folder is matched by number where both sides have one, else by name (`namesMatch`). The Folders list on the left takes a case dragged onto it and moves its folder there file by file (`viewer/case-move.js`, `moveFolder`; the launcher rewritten in PDF+, `pdfplus:folder-path`), and the hearing keeps it (`treeIndex`). Done marks a hearing green and keeps it listed with a ✓ (`doneButton`); Done and Off colour only the Motion Type and Case Name cells; PDF-Linker's status is a dot opened on a press (`compactStatus`); folders dropped from File Explorer go on the Folders list together (`addTreeRoots`). A case opened from Home opens in a window of its own (`openCaseWindow`), and the readers' notices reach Home over the `pdfplus-shell` BroadcastChannel. Prioritize is offered on a run going, and Home keeps the line for 24 hours, writing each folder's place again after a finish (`syncLine`); a click on a hearing with no folder asks for it and links it (`locateCase`). Home is laid out as a workspace (a full-height Folders sidebar, a slim bar with a settings menu, Hearings first, type scaled to the window, buttons in fixed columns). Each hearing shows its Motion, Opposition and Reply as E-Court Suite last found them, read from `E-Court Briefing Status.json` in Downloads (`readBriefing`, `briefingFor`, `briefingChips`). E-Court Suite refreshes it hourly in the open eCourt tab; Home says when it last checked (`refreshText`) and Refresh briefing asks for a check at once. A Claude button sets a Claude extension workflow run up for the case (`askClaude`: `Claude Run Request.json` in Downloads, the folder served by E-Court's native host into the run editor's own checks); PDF+'s version, updates and app files, and the help, stand at the sidebar's foot. Each row has a sticky note written into the Date cell (`setHearingNote`), and a folder still in Downloads is marked (`isInDownloads`). A row shows only what is read at a glance; every hearing not marked done shows its labelled buttons under it (`buttonsPinned`); a done one opens them on a click, the page scrolled back where a bar closing above would move the row (`selectHearing`, `keepRowPut`); a double click opens its folder. Each case's newest Claude workflow run shows in a Claude column beside the briefing (its steps as a bar, the step it is on or when it finished) (`viewer/claude-runs.js`, `Claude Run Status.json` through E-Court's native host). The time each case folder is open and worked is logged silently, text mode apart, and a hearing marked done says how long it took (`viewer/case-time.js`, `caseTimeTick`, `tookText`); where Claude runs were made on the case, from its first run to Done, shared with the motions worked meanwhile and 9 hours a day at most (`viewer/motion-time.js`, `motionTimes`). The weeks ahead are weighed by that log: each day's hearings still to work by the median time their motion types took, a heavy day marked (`viewer/workload.js`, `renderWeeksAhead`). Find case (Ctrl+K, `caseSearch`, `openCaseSwitch`) searches every hearing on the sheet and every case folder Home knows. Add case puts a case with no hearing date (a minor's compromise, a good faith settlement) on Home by its number, and E-Court Suite looks it up on eCourt (`viewer/undated-cases.js`); they stand as the list's first day, No hearing date, and are kept in the workbook's own tab of that name (`viewer/undated-tab.js`).
- **[The hearings sheet kept up to date from eCourt (`viewer/calendar-sync.js`)](Design%20Notes/Home%20calendar.md)** — E-Court Suite's hourly refresh reads the next ten court days' agendas as Copy All would copy them and says why a hearing left its day; Home adds the new hearings to the sheet in the sheet's own layout and marks the vacated or continued ones off calendar, never silently: each change is listed with Undo and notified, and one with no word why is only listed (`planCalendar`, `addCalendarRows`, `syncCalendar`).
viewer/case-move.js                      Moving a case folder from Home into a folder of its Folders list, file by file, and its PDF-Linker launcher with it
- **[Text blocks (`viewer/snippets.js`)](Design%20Notes/Text%20blocks.md)** — The owner's standard paragraphs with fill-in blanks (`{{Moving party}}`), found by typing in a picker (`viewer/snippets.html`) that PDF+ opens over any program on Ctrl+Alt+B (`openBlocks`, a `globalShortcut`) and that pastes the filled block into the program in front (`pressPaste`, Windows). Blanks fill from the hearing chosen (`FROM_HEARING`; Home leaves the hearings, `noteBlockHearings`) and from what was typed for that hearing only (`rememberValues`). The key and the paste are settings; the library is in localStorage, placeholders until the owner writes a block. Also the party roster (`viewer/roster.js`): a case's parties and roles read off a caption when its folder is open with its key, filling the blanks named for a role. Tentative skeletons (`SKELETON_BLOCKS`, group Skeleton) are blocks always in the library (`withSkeletons`), the chosen hearing's own first (`skeletonFor`), on Ctrl+Alt+T (`SKELETON_KEY`).
- **[Motion guide (`viewer/motion-guide.js`)](Design%20Notes/Motion%20guide.md)** — The steps of working up one kind of motion, ticked off for a hearing, with Yes/No questions whose answer shows the steps that follow (`parseOutline`, `rows`). The steps are the essentials; what comes up only sometimes is a scenario (`+ `), listed in a side panel with its text blocks, this motion's and every motion's (`scenarioList`, `ANY_GUIDE`), and marked at issue per hearing (`setOn`). A guide is a plain-text outline the owner edits (`- ` step, `? ` question, `+ ` scenario, `no:`, `block:`, `guide:`); ten starters ship (`STARTER_GUIDES`), stand-ins that state no law. A window (`viewer/motion-guide.html`) PDF+ opens on Ctrl+Alt+G (`openGuide`). A step's `block:` opens the Text blocks picker on that block (`#find=`); its `guide:` opens a web address. Ticks are kept by hearing (`STATE_KEY`).
- **[Tools menu and tool windows (`viewer/text-reader.js`, `viewer/tool-window.html`)](Design%20Notes/Tools%20menu%20and%20tool%20windows.md)** — The reader's case tools under one 🧰 Tools button and Home's under the strip's Tools; each reader tool's panel is moved into a window of its own (`showTool`, `hideTool`, `toolDoc`, `toolClipboard`), over the page only where the window is refused or switched off.
- **[The Lexis pane (`desktop/lexis-pane.js`)](Design%20Notes/Lexis%20pane.md)** — PDF+ only: a Lexis+ link opens in a pane beside the document, a `WebContentsView` in a session of its own that can show nothing but Lexis; `desktop/lexis-shell.js` draws its bar and divider and hides it whenever something of the shell's is in its place. Not yet seen on the real site.
- **[Leftover check (`viewer/markers.js`)](Design%20Notes/Leftover%20check.md)** — What a draft still holds that was meant to come out (`scan`: an unfilled blank, empty brackets, a bracketed note, Word's placeholders, the owner's markers, TK, XX, blanks, highlighted text), read off the clipboard since PDF+ can read neither Word nor the Claude chat. A window (`viewer/markers.html`) PDF+ opens on Ctrl+Alt+J (`openCheck`, a `globalShortcut`), narrow and on top at the screen's edge; the clipboard is read in the main process for that window alone (`pdfplus:check-read`). The draft is never stored.
- **[PDF+, the desktop app (`desktop/`)](Design%20Notes/Desktop%20app.md)** — The PWA's shell and the viewer in Electron, with no shared file changed: served from `pdfplus://app/` with a CSP and `shim.js` put first in every page, no network (`lockDownSession`), links to the browser (Westlaw and Lexis at once, others after asking), and files Windows hands over as `PathFileHandle`s fed through the shim's own `launchQueue`, given their methods back after IndexedDB or `postMessage` (`revive`). Read and written only where the main process was given the path (`isGranted`). Also the reader's screenshot (its own window, `setDisplayMediaRequestHandler`), and Home's update button (electron-updater on GitHub's latest release); every merge into `main` that touches the app is released by itself (`release-desktop.yml`). Or Home's App files row runs the tools from the user's own checkout (`appFolder`, `fileFor`), so a git pull and a restart update them.

## Things to know before changing code

- **No browser storage in artifact-style limits here**; this is a real
  Chrome extension. `chrome.storage.sync` for global prefs/patterns,
  `chrome.storage.session` for per-doc overrides and cross-tab
  disambiguation, `chrome.storage.local` for the citation repo.
  Comments live in the document model until saved; they are written into
  the PDF as annotations, never kept in browser storage.
- **PDF.js version is pinned** in `fetch-pdfjs.py` (currently 4.6.82). The
  rectsForRange rewrite specifically works around 4.x TextLayer behavior.
  If upgrading PDF.js, re-verify the placement logic against a long
  document.
- **A PDF's fonts are not in the page's own document** — in the viewer or
  the reader. pdf.js is handed `fontDocument()` (`viewer/pdf-fonts.js`, a
  hidden iframe's document) as `ownerDocument`, so every `page.render` must
  draw on a canvas of that document: `renderPageOnto` for one that is shown
  (it draws there and copies onto yours), `fontCanvas` for one that is read
  back (toBlob, toDataURL, createImageBitmap). A canvas of the page's own
  document renders an embedded font in a fallback. A new render site that
  forgets this looks right on a PDF with system fonts and wrong on one with
  embedded ones — test with both. The text layer (`pdfjsLib.TextLayer`) is
  unaffected: it sets generic families only.
- **The citation-detection layer is a line-by-line port of `pdf_linker.py`**
  and has been validated citation-for-citation. Don't refactor regexes
  without a side-by-side diff against the Python.
- **The footer-naming rule engine is NOT a port** — it's a new design
  derived from a 14-example spec and refined across conversation. Tests
  in `test-naming.mjs` cover 41 extraction cases + 15 disambiguation
  scenarios. Run with `node test-naming.mjs` from the extension root.
  Edit rules with the tests open; new behavior should come with a new
  test case.
- **The legacy `simplifyName` function in viewer.js is still present**
  as a fallback when the new rule engine returns `canonical: null` (for
  exotic cover-page titles outside the canonical vocabulary). Don't
  remove it without auditing what footers it currently saves.
- **Both Westlaw findType=Y and Lexis pdsearchterms expect a bare reporter
  cite**, not the full key. `caseReporterCite` and `disambiguatedLexisTerm`
  in `code-tables.js` extract the right form; see comments there.
- **The extension does not OCR.** PDFs without a text layer get rendered
  (canvas works) but produce no citations, no footer extraction, no
  selectable text. The README documents this. If OCR is needed,
  Tesseract.js (WASM) is the path — render-to-canvas already happens,
  synthesize a text layer from OCR output, feed into existing pipeline.
- The previous session also briefly chased red-herring theories about
  PDF.js's `round()` CSS, `pointer-events` on `.highlightLayer`, and a
  missing `.highlightLayer` CSS rule. The actual fix in each case was
  different from the initial theory — diagnose with DevTools rather than
  jumping to plausible-sounding CSS fixes.

## Known good test cases (use these to spot regressions)

Citation linking:

- "Civil Code sections 3287(a) and 3289(b)" — both should link, with
  distinct underlines.
- "Civil Code" at end of one line / "section 3287(a)" on the next — should
  link (tests inter-span space repair).
- "§ 425.16" mentioned multiple times on one page — every occurrence links.
- "50 United States Code section 3931(b)(1)" — links, keys as
  "50 U.S.C. § 3931(b)(1)", and searches as "50 U.S.C. § 3931". The code
  spelled out is the California Style Manual form; the search drops the
  subdivision, which neither provider indexes as a document of its own.
- Smith v. Jones-style case cites with `(2017) 13 Cal.App.5th 1152` tails —
  link should land on the case name, not somewhere else.
- eCMS `https://civil.lacourt.org/ecourt/ecms/document/image?…` URL — opens
  in the portal's viewer, not in our PDF viewer.
- Direct `.pdf` URL or eCMS PDF endpoint — opens in our PDF viewer with
  citation overlays and selectable text.

Naming (run `node test-naming.mjs` for the full set):

- `Plaintiff's Complaint for Damages` → `Complaint`
- `SECOND AMENDED COMPLAINT` → `SAC`
- `PACIFIC INSURANCE'S NOTICE OF DEMURRER AND DEMURRER TO PLAINTIFF'S SAC` →
  `Demurrer` (target: SAC)
- `Defendant's Reply to Opposition to Motion to Compel Arbitration` →
  `Reply` (target: `Opp. to Mot.`)
- `Notice of Motion and Motion to Compel Arbitration` → `Motion`
- `Notice of Motion for Summary Judgment` → `Notice of Motion`
- `RECEIVER'S OPPOSITION TO DEFENDANTS' EX PARTE APPLICATION` →
  `Opposition` (target: `Ex Parte App.`, partyLabel: `Receiver`)
- `DECLARATION OF OLIVIA BENNETT IN SUPPORT OF PLAINTIFF'S
  OPPOSITION TO ...` → `Bennett Decl. ISO Opp.`
- Two demurrers, one to SAC and one to FAC, open in two tabs → toolbar
  in each tab updates live to `Demurrer to SAC` / `Demurrer to FAC`.
- Three Oppositions (Receiver's to ex parte, Plf's to demurrer, Blue
  Shield's to ex parte) → `Receiver's Opposition` / `Plaintiff's
  Opposition` / `Pacific Insurance's Opposition` (level 2 of the ladder).

## Files

```
manifest.json                        MV3 manifest
background.js                        DNR redirect rules + eCMS exclusion
popup.html / popup.js                Provider toggle + naming mode + legend
options.html / options.js            Web citation sites + URL patterns + naming default
citation-site-rules.js               Site defaults + match-pattern matcher (shared)
viewer/shift-space-open.js           Shift+Space = middle click (viewer, text reader + every site)
fetch-pdfjs.py / .sh                 One-time PDF.js download
build-form-templates.mjs             viewer/form-templates/ made from PDF-Linker's blank court forms (run again when a blank changes)
test-naming.mjs                      Node-runnable rule-engine tests
test-citation-sites.mjs              Node-runnable web-citation-site tests
test-shift-space-open.mjs            Node-runnable Shift+Space tests (stubbed DOM)
test-italic-short-names.mjs          Node-runnable italic short-name linking tests
test-toa-position.mjs                Node-runnable TOA panel position-clamp tests
test-bare-rule.mjs                   Node-runnable bare-rule + rule-set carry-over tests
test-comma-after-year.mjs            Node-runnable: a comma between a case's year and volume, and a cite with an "at" page and no first page
test-page-plan.mjs                   Node-runnable: the page-plan writer keeps the document's bookmarks, page labels and links through a rotation, a reorder, a deletion and a page listed twice
test-page-rotation.mjs               Node-runnable page-rotation geometry + scope tests, text layers turned in both pages
test-rotate-range.mjs                Browser: the rotate tool's Pages… range, and the reader kept on their page through a rotate
test-citation-memory.mjs             Node-runnable per-URL citation-memory tests (stubbed DOM)
test-claude-code-block-cites.mjs      Browser test: a list in a claude.ai code block links case by case
test-section-lists.mjs               Node-runnable chained section-list tests (and / or / & connectors)
test-lead-in-names.mjs               Node-runnable party names opening with State / California / Court, writ real-party short names
test-sentence-openers.mjs            Node-runnable sentence-opening words (Discussing, Citing, However,) kept out of case names
test-cite-after-short-name.mjs       Node-runnable case name after another cite's "(Short name) and" opens on its own first word
test-rules.mjs                       Node-runnable page rule grid tests: one column per column of the file, bars whatever their row's count, runs to their bars and dividers to the box's side
test-straight-rules.mjs              Browser test (Playwright, Chromium, an OPFS case folder): a form page and a separate statement on pleading paper, every straight rule straight, level, meeting and aligned, flowing and side by side; skips without them
test-redact.mjs                      Node-runnable redaction tests: span mapping, sideways spans, box merging, a store per document, and the saved copy read back for text and metadata
test-resize-pages.mjs                Node-runnable Resize pages: the fit, text read back by pdf.js, comments, links and bookmarks moved
test-resize-viewer.mjs               Browser test (Playwright, Chromium): the Resize pages dialog's count and the file saved in place; skips without them
test-case-folders.mjs                Node + browser test (Playwright, Chromium, OPFS): Home's Case folders list, run status, today's in Downloads, a click opening the folder; the browser part skips without them
test-hearing-sheet.mjs               Node + browser test (Playwright, Chromium, OPFS): the hearings workbook (columns, dates, fills, links), matching to case folders, and Home's Hearings list; the browser part skips without them
test-bad-text-layer.mjs              Browser test (Playwright, Chromium): a page marked as having a bad text layer — not offered on the viewer's right-click, the mark read off the PDF, the page read from its picture, the mark taken off; skips without them
test-reader-bad-layer.mjs            Browser test (Playwright, Chromium): the text reader's side-by-side PDF pane marks a page's text layer bad (and takes it off), only-there LEAKS rows answered no, nothing on the text side; skips without them
test-diagnose-popup.mjs              Browser: the text reader's 🩺 Diagnose pop-up stays in the window with a long page report, Copy report and Close on screen
test-ocr-button.mjs                  Browser test (Playwright, Chromium): which pages Recognize text reads — a scan, a scan under an e-filing stamp (kept), a garbled invisible layer (replaced); visibly garbled and ordinary text left; skips without them
test-folder-place.mjs                Node-runnable: where a case folder is for the Claude button (desktop/folder-place.js): the launcher's record, under Downloads or a known folder, a search by name; believed only where its file is there, never two places
test-folder-move.mjs                 Node-runnable: the move PDF+ itself makes of a case folder (desktop/folder-move.js): renamed whole, a part-moved one filled, never over a file, file by file where Windows refuses, another drive
test-case-time.mjs                   Node-runnable: the time logged for each case: when a look counts, text mode apart, what a done hearing says
test-motion-time.mjs                 Node-runnable: a motion's time from its first Claude run to Done: runs and done times noted, which run is whose, the 9-hour share
test-not-downloaded-ecourt.mjs      Browser test: a click on Home's "Not downloaded" tag opens the case in eCourt, the row's buttons left closed
test-workup-button.mjs               Browser test: Home's Workup button where Workup Search names the case, once a case, the click; none in the web app
test-undated-cases.mjs               Node-runnable + browser: cases added by number with no hearing date: the list, what goes to E-Court Suite and how its answer reads, due dates, the workbook tab, the rows of the hearing list (filters, keys, Find case), Done, Remove
test-workload.mjs                    Node-runnable: Home's weeks ahead: what a done hearing teaches its motion type, what a motion weighs, the weeks, heavy days
test-roster.mjs                      Node-runnable: the party roster (a caption's sides read by shape, names cased, the roster kept by case number, the blanks it fills)
test-roster-screen.mjs               Browser test: a case folder's caption read through its key into the roster, the picker's role blanks filled and the parties offered, nothing read without the key
test-snippets.mjs                    Node-runnable: text blocks (blanks, filling, a hearing's values, the search, the library merged and exported, typed blanks kept by hearing)
test-text-blocks.mjs                 Browser test: the Text blocks picker (short names, blanks from the hearing, Enter through the blanks, the copy as text and HTML, a block written and deleted, import and export)
test-motion-guide.mjs                Node-runnable: the motion guide (an outline read, the rows the answers lead to, ticks kept by hearing, the guides exported and merged, the starters: every line read, no law stated)
test-motion-guide-screen.mjs         Browser test: the Motion guide window (a hearing's guide, ticks and answers by click and key, kept by hearing, a step's block in the picker, a guide edited, imported, restored)
test-tool-windows.mjs                Browser test: the reader's Tools menu, a tool in a window of its own (works there, the reader leaves it alone, three ways to close, the reader going), over the page with the switch off
test-markers.mjs                     Node-runnable: the leftover check (each kind of leftover, a ruling's own brackets and Roman numerals left alone, the words round a find, the owner's lists)
test-leftover-check.mjs              Browser test: the Leftover check window (a draft pasted, finds listed, a find copied for Find, never flag this, own markers, nothing of the draft stored)
test-claude-runs.mjs                 Node-runnable: the Claude run status file read, a hearing's runs by case number or folder, each run at a glance (a run gone quiet included)
test-deadlines.mjs                   Node-runnable: the briefing due dates Home works out itself, pinned to E-Court Suite's engine; which rows are briefed motions; court days late
test-calendar-sync.mjs               Node-runnable: the calendar's plan, the sheet's layout read, rows put in (end, into a day, between days) with every reference moved, refusals, Undo, notes in the Date cell
test-case-move.mjs                   Node + browser test (Playwright, Chromium, OPFS): a moved case folder's launcher rewritten, the refusals, and the move itself (file by file, a clash refused, a move finished, never into itself); the browser part skips without them
test-pdf-tab.mjs                     Browser test (Playwright, Chromium, an OPFS case folder): ↗ Open PDF in new tab, as a browser tab and as the app shell's tab, at the page being read; skips without them
test-markdown.mjs                    Browser test (Playwright, Chromium, OPFS): My-Macros' Markdown export opened as a lone file — real values on screen, saved in its pseudonyms; listed in a case folder's Documents, off the reel; in the app too; skips without them
test-side-by-side.mjs                Browser test (Playwright, Chromium, an OPFS case folder): Side by side — the viewer moved to split.html, a file opened beside it, the divider, Scroll together, closing; a split per tab in the app; the folder's PDFs beside PDF mode's; skips without them
test-split-margin.mjs                Browser test (Playwright, Chromium): Side by side — a page wider than its half moved over to its margin numbers, the left margin cut and not the words, a narrow half zoomed out to fit them; skips without them
test-text-diff.mjs                   Node-runnable: Compare's diff — words and line-end hyphens, edits, a moved block, long documents, margin numbers and footers left out, what a change carries
test-compare.mjs                     Browser test (Playwright, Chromium): Compare in Side by side — two versions of an order on pleading paper, the marks on each side, stepping, the list, everything compared, a zoom, closing; skips without them
test-pdf-mode.mjs                    Browser test (Playwright, Chromium, an OPFS case folder): 📑 PDF mode — PDF switching, scrolling and auto-scroll into the next PDF, Find through the folder, back to the text; in the app too; a finished case with no leaks opening in PDF mode; skips without them
test-find-from-here.mjs              Browser test (Playwright, Chromium, OPFS): Ctrl+F opened on page 6 of 10 stands on page 6's first match and counts the whole document, Enter wraps round to page 1, in the PDF viewer and the text reader; skips without them
test-long-document.mjs               Browser test (Playwright, Chromium, an OPFS case folder): a 400-page export among ordinary ones — a few pages built, a jump, back up without the reading jumping, a resize, side by side level, an edit kept and saved byte for byte, Find on pages not built, Replace, and the LEAKS and names walks over it; skips without them
test-reel-sync.mjs                   Browser test (Playwright, Chromium, an OPFS case folder): side by side with Read folder on, every page level with its PDF page across the dividers between documents, down and back up at two widths, the wheel moving both columns together; skips without them
test-stray-numbers.mjs               Browser test (Playwright, Chromium, an OPFS case folder): an exhibit's invoice whose figures open lines is not laid as pleading paper beside a PDF with no margin numbers, every line on the page; skips without them
test-rename-doc.mjs                  Browser test (Playwright, Chromium, an OPFS case folder): renaming a document from the top bar, the export in its pseudonyms and its PDF with it, and its name shown in the real names (in the pseudonyms with Show fakes and in a screenshot); a PDF renamed in the viewer (PDF mode, beside the reader) renaming its export with it; skips without them
test-window-title.mjs                Browser test (Playwright, Chromium, an OPFS case folder): with a case folder open the window title is the folder's name whichever document is on screen (the tab, the desktop window, the taskbar preview); a Text Files folder or a lone document titles it by the document; skips without them
test-shot-pictures.mjs               Browser test (Playwright, Chromium, an OPFS case folder): the 📷 Screenshot over the PDF pane, a red name counted in the real picture — in the page's text (faked), in a picture and a filled form field (covered), under an OCR layer over shapes and on a page whose text was not laid (left out); skips without them
test-strike.mjs                      Browser test (Playwright, Chromium, an OPFS case folder): S̶ Strike writes ~~…~~ (a line, into a name, two lines, two columns), a wrapped struck name shown real, takes it off, Ctrl+Z, PDF-Linker's marks byte for byte; none on Combined Text.txt; skips without them
test-comments.mjs                    Browser test (Playwright, Chromium, an OPFS case folder): 💬 comments made, marked, saved faked, reopened, changed and deleted; PDF-Linker's block byte for byte; none on Combined Text.txt; skips without them
test-redact-spread.mjs               Browser test (Chromium): a hand redaction mark spread over the document and the case folder, and Find standing clear of the Redact bar
test-pdf-columns.html                Browser test: a name wrapped down a caption's column on PDF pages laid out by pdf.js (open over http)
test-bookmark-edits.mjs              Renaming and deleting bookmarks: the writer, and in Chromium the right-click menu, Ctrl+Z and Save
test-comment-copy.mjs                Copying the comments: the text, and in Chromium the panel button and the right-click menu
test-exhibit-cites.mjs               A passage copied from an exhibit: its exhibit and page, pure and in Chromium
test-annot-pdf.mjs                   Node-runnable comment round trips (write, save, read back, edit, flatten) + page tools
test-pdf-crypt.mjs                   Node-runnable cipher vectors + protect/open round trips (+ pikepdf interop when installed)
test-textlayout.mjs                  Node-runnable page reading, Word/text export, Compare diff, Find matching, zip
test-text-layer.mjs                  Node-runnable text layer repair: zero-size spans resized from their items
test-plain-urls.mjs                  Node-runnable address finding (+ Chromium: links placed, on top, opening; the PDF's own link kept); skips the browser part without it
test-pdf-text-edit.mjs               Node-runnable Edit text: content parsing, layout, paragraphs, edits saved and read back
test-flagged-marks.mjs               Browser test (Playwright, Chromium, an OPFS case folder): a value flagged is marked red at once, a selection of it said to be flagged already and not flagged again, a withdrawn flag unmarked at once
test-keep-phrase.mjs                 Browser test (Playwright, Chromium, an OPFS case folder): Keep phrase… in the selection pop-up keeps several words together where one is faked or flagged, the faked word itself left faked
test-review-instances.mjs            Browser test (Playwright, Chromium, an OPFS case folder): Instance ‹ › in the LEAKS bar and the names bar, and Alt+, / Alt+.; skips without them
test-folder-save.mjs                 Browser test (Playwright, Chromium, an OPFS case folder): the folder-wide Replace all and the one Save, keeps PDF-Linker has spent (and still reachable to take off the master), Remove from Master Keep, two reader tabs on one folder, an accepted LEAKS suggestion kept and never counted unsaved; skips without them
test-typed-cites.mjs                 Browser test (Playwright, Chromium, an OPFS case folder): a short cite's party kept however typed, the In re, writ, federal-reporter and page-break cites and the case's own caption, a stand-in only the pinned sheet holds named at the save, Esc'd names through a sliding edit and the reader's own cut and paste, a file's own name not taken for typed, Ctrl+Backspace and the line numbers; skips without them
test-form-templates.mjs              Node-runnable form ids, the fit, every blank recognised as itself, a synthetic scan in its blank's type, the data against PDF-Linker's folder
test-form-scan.mjs                   Browser test (Playwright, Chromium, PyMuPDF, Tesseract): a Tesseract scan of a filled CIV-110 drawn in the form's sizes and faces beside it; skips without them
test-stale-writes.mjs                Browser test (Playwright, Chromium, an OPFS case folder): nothing written over what a run changed — the key, LEAKS.xlsx, New Real Values.txt's other lines and a value read from it and withdrawn, a transcribed page's sum after a run rewrote it, a page line set aside, the folder read again by itself, exports, a lone file, and the PDF viewer's Save — and a worksheet loaded by hand never written into the case folder; skips without them
browser-for-tests.mjs                What the OPFS browser tests launch Chromium through: each context a fresh on-disk profile, since an off-the-record one crashes reading a folder handle back from IndexedDB
viewer/viewer.html                   Viewer shell (toolbar has naming-mode dropdown)
viewer/twin-view.js                  One PDF open twice side by side: comments, Undo and Save shared by its two viewers
viewer/split-view.js                 Side by side: a second viewer frame beside the first, for whichever page hosts the viewer; Compare's bar and list
viewer/text-diff.js                  Compare's diff, pure: words not lines, page furniture left out, patience anchors then an exact solve (test-text-diff.mjs)
viewer/compare-marks.js              Compare's half in each viewer: its text handed over as the text layers read it, the differences painted (CSS Custom Highlight API)
viewer/split.html / .js              The extension's viewer side by side (a viewer in a tab of its own has no host)
viewer/text-reader.html / .js / .css   Text reader for PDF-Linker's exports
viewer/textdoc.js                        Its document model (pure; test-textdoc.mjs)
viewer/run-request.js                    Asking PDF-Linker to run a folder: the reader's Re-run, Home's Take over
viewer/hearing-sheet.js                  Home's Hearings list: the hearings workbook read (columns, dates, fills, links) and each hearing matched to its case folder
viewer/calendar-sync.js                  The hearings sheet kept up to date from eCourt's calendar: the plan (add, off, held), rows written in the sheet's own layout, Undo
viewer/case-time.js                      The time Home logs for each case folder: when a look counts, the log by day, text mode apart, what a done hearing says
viewer/motion-time.js                    A motion's time from its case's first Claude run to Done, shared with motions worked at once, 9 hours a day at most
viewer/undated-cases.js                  Home's cases with no hearing date, added by number: the list, the `cases` E-Court Suite looks up, how its answer reads, a good faith settlement's contest date, readiness, docket rises
viewer/undated-tab.js                    Those cases in the hearings workbook's own "No hearing date" tab: read, written whole, and which way a look syncs
viewer/workload.js                       Home's weeks ahead: each day's hearings weighed by the median logged time of their motion types, heavy days marked
viewer/roster.js                         The party roster: parties and roles read off a caption, kept by case number for the Text blocks picker (pure; test-roster.mjs)
viewer/snippets.js                       Text blocks: a block's blanks, filling them, what a hearing fills, the search, the library (pure; test-snippets.mjs)
viewer/snippets.html / -ui.js / .css     The Text blocks picker: find a block, fill its blanks, insert or copy; its editor and settings
viewer/motion-guide.js                   Motion guide: an outline of steps and questions, the rows a hearing's answers lead to, ticks kept by hearing, the starter guides (pure; test-motion-guide.mjs)
viewer/motion-guide.html / -ui.js / .css The Motion guide window: tick steps, answer questions, open a step's text block or guide; its editor and settings
viewer/tool-window.html                  The empty page a reader tool's window opens on; the reader moves the tool's panel in
viewer/markers.js                        Leftover check: what a draft still holds that was meant to come out (pure; test-markers.mjs)
viewer/markers.html / -ui.js / .css      The Leftover check window: the copied draft read, its leftovers listed, the owner's markers and never-flagged texts
viewer/claude-runs.js                    The Claude extension's workflow runs as Home shows them: the status file read, a hearing's runs, each run at a glance
viewer/deadlines.js                      Briefing due dates from the hearing date (a port of E-Court Suite's lib/deadlines.js; KEEP IN SYNC), for a hearing it has not reported
viewer/columns.js                        Its space-aligned columns laid out on the font's own grid (cuts pure in textdoc.js)
viewer/pdfsync.js                        Its PDF pane: which PDF an export came from, page ranges, scroll sync (pure; test-pdfsync.mjs)
viewer/form-templates.js                 A scanned court form recognised against PDF-Linker's blank, drawn in the form's own type (pure; test-form-templates.mjs, test-form-scan.mjs)
viewer/form-templates/                   The blanks' text, sizes, faces and fields, one JSON each, and index.json (made by build-form-templates.mjs)
viewer/pseudo-key.js                     pseudonym_key.xlsx reader, fake<->real swaps (pure; test-pseudo-key.mjs)
viewer/never-fake-words.js               PDF-Linker's never-fake list, generated by build-never-fake-words.mjs (test-never-fake-words.mjs)
viewer/xlsx-read.js                      Minimal .xlsx reader (pure; test-xlsx-read.mjs)
viewer/xlsx-write.js                     Fix? cells written back into the same .xlsx (pure; test-xlsx-write.mjs)
viewer/leaks.js                          LEAKS.xlsx model for the review bar (pure; test-leaks.mjs)
viewer/web-shim.js                       chrome.* shim for the hosted pages (was inline in viewer.js)
viewer/viewer.css                    Design tokens (dark/light), chrome, page / textLayer / linkLayer / annotLayer styles; body owns scroll
viewer/viewer.js                     PDF.js loader, two-pass renderer (pages drawn as they near the screen), naming plumbing, zoom, panels, saving, app wiring
viewer/pdf-fonts.js                  The document pdf.js loads fonts into, drawing a page by way of it, and the screen-pixel scale it is drawn at (viewer + reader)
viewer/text-layer.js                 pdf.js text layer spans given their size back when laid out in a hidden tab (viewer + reader)
viewer/web-pdf.js                    A link's bytes checked for a PDF; SharePoint asked for the file itself (test-web-pdf.mjs)
viewer/plain-urls.js                 Web addresses written out in a page's text linked where the PDF has no link (test-plain-urls.mjs)
viewer/autoscroll.js                 Auto-scroll: ppm-paced reading scroll + its control bar
viewer/rotation.js                   Page rotation: per-page angles, rotate bar, rotated geometry
viewer/page-ranges.js                Typed page ranges ("3-7, 10"), read and written back: the rotate tool and the text reader's page swap (pure)
viewer/ocr-store.js                  Saved OCR: recognized pages in IndexedDB by file hash, kept N days since last use
viewer/citation-linker.js            Detection + placement + URL resolution
viewer/citation-memory.js            Per-URL memory: cumulative TOA + remembered cases, saved across reloads
viewer/highlights.js                 Selection, markup from a selection, box select
viewer/icons.js                      SVG icon set + [data-icon] hydration
viewer/ui.js                         Menus, context menus, toasts, dialogs
viewer/annotations.js                Comment model on screen: tools, drawing, selection, editing, undo, comments list
viewer/bookmark-edits.js             Bookmarks renamed and deleted in the panel, before a save (test-bookmark-edits.mjs)
viewer/comment-copy.js               The comments written out to paste: PDF name, page and lines, passage, comment (test-comment-copy.mjs)
viewer/exhibit-cites.js              Which exhibit a page belongs to, and its page number (test-exhibit-cites.mjs)
viewer/annot-pdf.js                  Comment model <-> PDF annotations; appearance streams; flatten (test-annot-pdf.mjs)
viewer/features.js                   Document tools (applyEdit): password, pages, crop, numbering, sanitize, flatten, export, compress, compare, properties, presentation
viewer/pdf-crypt.js                  Standard security handler: open RC4/AES, protect AES-256 (test-pdf-crypt.mjs)
viewer/find.js                       Find in document (CSS Custom Highlight API)
viewer/print.js                      Print: every page rendered to an image, then window.print()
viewer/signature.js                  Signature / initials dialog, saved signatures
viewer/textlayout.js                 Lines/paragraphs, .docx and text export, word diff (pure; test-textlayout.mjs)
viewer/zip.js                        Zip writer (deflate-raw via CompressionStream)
viewer/pdf-text-edit.js              Edit text: paragraphs, layout, glyph removal from content streams, new text (pure; test-pdf-text-edit.mjs)
viewer/redact.js                     Redaction: the boxes, a store per document, the copy's name (pure parts; test-redact.mjs)
viewer/key-library.js                The pseudonym keys in storage, shared by the reader and the viewer
viewer/pdf-edit.js                   PDF writing via pdf-lib: comments, page plans, stamps, crop, blank pages, metadata, sanitize, the redacted copy
viewer/footer-naming.js              Footer-title rule engine + iterative disambiguator
viewer/disambiguation.js             Cross-tab collision registry (storage.session)
viewer/naming-override.js            Per-document naming-mode override (storage.session)
viewer/reporters.js                  REPORTERS_RAW port
viewer/statute-codes.js              STATUTE_CODES port
viewer/federal-codes.js              C.F.R. / U.S.C. / named federal codes, rev. ruls.
viewer/code-tables.js                WL / Lexis URL builders
desktop/                             PDF+, the desktop app (Electron): main.js, preload.js, shim.js, assemble.mjs (see desktop/README.md)
test-lexis-pane.mjs                 Electron test: the Lexis pane (a citation opened beside the PDF, walled off, its buttons, what covers it, the setting, sign-in kept), against a stand-in for Lexis
test-desktop.mjs                     Electron test (Playwright): PDF+ opening, saving, Recent, a second launch, the bridge, no network, links, a moved tab, OCR under the CSP, the reader's screenshot, the update button, the Text blocks picker, the Leftover check window, app files from a checkout; skips without them
test-own-row-spacing.mjs             Node + browser test (Playwright, Chromium): a single-spaced block on pleading paper stands on the PDF's own rows at its size, its margin numbers on the grid (pdfsync.ownRowTops); the browser part skips without them
pdfjs/build/pdf.mjs                  PDF.js main module (downloaded)
pdfjs/build/pdf.worker.mjs           PDF.js worker (downloaded)
Design Notes/                        How the code works and why, one file per area (linked above)
User Guide/                          The README's feature pages, one per feature
```
