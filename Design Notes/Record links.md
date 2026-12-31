# Record links

**A brief's record cites open the PDF they cite** (`viewer/record-cites.js`,
pure; `viewer/record-links.js`, the overlays; text-reader.js, "RECORD LINKS";
`test-record-cites.mjs`, `test-record-links-screen.mjs`). The owner,
2026-12-30: "I want to add the ability to hyperlink record citations in PDF+.
Then, when clicked, they could be opened in either a new window or side by
side. I could manually connect the record cite format to the correct pdf when
it is not obvious. This function should be limited to the parties briefs (I
don't want to accidentally link references in exhibits themselves)".

- **PDF mode only.** The links are drawn over the PDF's pages in the viewer
  the text reader hosts, on either side of Side by side. The host puts
  `window.__pdfRecordHost` on the viewer's window; a PDF opened by itself has
  no folder to look in and draws nothing. Nothing is written into the PDF.
- **It needs `Cited Pages.json`** ("Cited pages.md"), what a full PDF-Linker
  run knows of each PDF's pages, paragraphs and exhibits. No list, no button.
  A PDF the list does not name is read here (below).
- **Every PDF of the folder can be chosen** (owner, 2026-12-30: "I don't want
  the citations to appear in the Exhibits, not that I don't want to cite to
  the exhibits. Currently none of the declarations appear in the options of
  pdfs to link"). The box used to offer only the PDFs `Cited Pages.json`
  names, so one renamed or added since the last full run was missing. Now
  (`readUnlisted`, `viewer/pdf-facts.js`, `test-pdf-facts.mjs`) a listed name
  the folder no longer has is the unlisted PDF of its very size, and its
  matches follow it to the new name, written back at once; any other unlisted
  PDF is read in PDF+ (pages, printed numbers, paragraphs, exhibit covers,
  bookmarks) behind the opening, or at once when chosen. That reading is
  simpler than PDF-Linker's: no condensed transcripts, and a scan with no text
  layer gives its page count alone. It makes no "not in the evidence" finding
  (`cited.listed`). It lasts the session; the next full run lists the PDF.
- **A PDF renamed keeps its links** (owner, 2026-12-30: "links need to update
  when a pdf name is changed"). `takeNames` moves the list, the matches, the
  switches and the open windows to the new name, and keeps the pair under
  `renamed` in `Cite Matches.json`, since the list on disk is PDF-Linker's and
  still has the old one (PDF-Linker reads `matches` alone; a later run's list
  makes the pair moot, `liveRenames`). A source that was found only by the old
  name ("Marsh Decl.pdf" → "Tab 3.pdf") is matched to the PDF under its new
  one (`pinnedByRename`), unless the new name is another declarant's. A rename
  outside PDF+ is found on the next opening by size, or, where the PDF was
  saved since, by the same bookmarks (`sameDocument`).
- **A PDF renamed alone** (no export pairs with it, as in every folder run with
  `pseudonymized_text = off`) used to leave the reader's list on the old name,
  so the PDF could not be opened from it again. The viewer now tells the
  reader (`__textReaderPdfRenamed`, `pdfRenamedAlone`).
- **A viewer out of sight measures nothing**: links asked for then are drawn
  when it is shown (`shown`, called by `pmShow`).
- **One cite is corrected alone** (owner, 2026-12-30: "I had a declaration
  link that was working fine for exhibits but totally missed paragraph 3 …
  When I pointed it manually at paragraph 3 it broke the other links … it only
  broke some of them"). The box took ¶ 3's page as where the whole declaration
  starts, so what stood before it was lost. It now opens on "Only Marsh Decl.,
  ¶ 3" wherever the source is already found: one PDF page, kept under
  `decl|marsh@para 3` (`placeKey`), links only. A source matched from too late
  a page heals by itself: where its PDF is named for it, a cite outside the
  match's pages is looked for in the whole PDF.
- **"(Decl. O’Quarle, Exh. G.)" is two links** (owner, 2026-12-31: "only the
  Exh. G. part had any link. So I manually added the link to "Decl. O’Bryan"
  but that broke the link to "Exh. G.""). The grammar had no form with the kind
  first and no "of", so the exhibit was read as a bare one; the name linked by
  hand then took the exhibit in as its own, on one link, and looked for it in
  the declaration's pages alone. Now a source's words before its exhibit are a
  link of their own for every form (`whole`), and an exhibit not found by a
  source named by hand or written kind first (`loose`) goes where it goes with
  no source named. "Marsh Decl., Ex. C" with no Marsh known still asks.
- **A declaration's bare number is a paragraph** ("Marsh Decl. 5" is "Decl.
  Marsh¶ 5"; owner, 2026-12-31, "even when used inconsistently in the same
  brief"); "at 5", "p. 5" and "5:3" stay pages. PDF-Linker reads
  both forms the same way since its export version 70, so its `Cited`
  bookmarks match; "Decl. Marsh, Exh. G" is still a bare exhibit there.
- **"Opp." inside parentheses is the Opposition** (owner, 2026-12-31;
  `OPP_KEY`, `oppositionOf`), with "Opp’n" and "Opposition", where a page or an
  exhibit follows. It goes to the one PDF named as an opposition brief, not a
  reply to one or its separate statement; with two it asks. Its pages end
  where its declarations and exhibits begin (`briefEnd`), so "Opp. at 5" is
  not an exhibit's page 5. Links only.
- **A declaration behind the brief, with no bookmark**, is found by its title
  or its "I, …, declare" (`declarationsIn`), in the brief's own PDF only: one
  behind another PDF needs a bookmark or a match. Its exhibits are looked for
  past its bookmark's or its match's end, up to the next declaration
  (`behind`).
- **"Opens at PDF page" follows the page turned to** in the PDF chosen, beside
  the brief, in its own window or in PDF mode (`followPage`; owner,
  2026-12-30). A page typed stands until the box is emptied or another PDF is
  chosen. Only for one cite: a source's first page filled in so is what broke
  the other links.
- **A paragraph PDF-Linker's list leaves unsettled** is asked of PDF+'s own
  reading of the PDF (`paraPage`, `readOwn`, `paraTops`). PDF-Linker lists no
  paragraphs for a page that starts fewer than three unless they carry on from
  the page before, so a declaration's first page with ¶¶ 1 and 2 was not
  listed and ¶ 3 could be lost after it. Links only: the `Cited` bookmarks
  still go by PDF-Linker's reading.
- **Which PDFs** (`isPartyBrief`): the name leads with a brief's or a separate
  statement's word. "Marsh Decl ISO Motion" and "Reply Declaration of Marsh"
  are evidence. 🔗 Record cites turns one PDF on or off by hand
  (`textReader.recordLinks`, kept by folder, only where it differs from the
  name's answer).
- **Which pages** (`attachedPages`): from an exhibit's cover everything to the
  end is left out; from a declaration, until a bookmark opens a brief again. A
  PDF turned on by hand leaves out only exhibits, since it may be a
  declaration on purpose. A cover is a page saying little more than "EXHIBIT
  3", so an exhibit with no cover page behind a brief is still read.
- **The grammar** (`findRecordCites`) is PDF-Linker's `find_record_cites` with
  each cited place's own span and more forms (lists, plural exhibits, "Exhibit
  C to the Marsh Declaration", "Id."). Its keys are PDF-Linker's, so one match
  serves the links and the bookmarks. "Id." is the record's only where the
  last thing cited was a record cite, not a case or a UMF number. A bare
  number is no page where it is a year, opens the next row, or stands alone on
  its line (the page's own number at its foot). "UMF 12" is not linked.
- **"Id." after an exhibit is the exhibit's, its ¶s too** (owner, 2026-12-30:
  "where the Id. points back at an exhibit, the latter pilcrows also refer to
  that exhibit's paragraphs, not the declaration itself (Id. at pp. 4–6, ¶¶
  1–2.)"). One exception, my reading: after "Marsh Decl., ¶ 5, Ex. A", an "Id.,
  ¶ 6" with no page goes on with the declaration's own paragraphs. A paragraph
  after pages (`near`) is looked for in those pages alone, and is the first of
  them where it is not read there. One not found opens at the exhibit's cover.
- **Where a cite goes** (`place`): the operator's match, then the folder
  (`autoRange`, `locate`), never a guess. Solid: placed. Dashed: its PDF is
  known and the page was not found, so it opens where the source starts and
  says so. Dotted: no PDF known, and a click asks for it.
- **An exhibit with no cover sheet read is placed by the PDF's bookmarks**
  (owner, 2026-12-30: "if the source pdf has bookmarks, it can try to match the
  bookmark as a fallback"; `markedExhibit`, `bookmarkRange`). One bookmark
  naming it ("Exhibit A", "Ex. 3 - Lease") in the source's pages, never two and
  never a heading about it; a cover sheet read comes first. "p. 2" counts after
  the bookmarked page where next to nothing was read on it (`sparse`: a cover,
  or a scan with no text layer), else from it. Links only. A bookmark added
  since the list was written is seen for a cite whose PDF is known, on the next
  opening of the folder; a bare "Ex. B" goes by the listed bookmarks.
- **A form named by hand** is a match under `text|<its words>` with `text` and
  `bare` beside the usual fields in `Cite Matches.json`. PDF-Linker reads no
  cite with that key, so it gets links and no bookmarks.
  Its last word's period is taken in where the words were named without it
  ("Opp" for "Opp. 13:20-22", as a double-click selects it; owner, 2026-12-31),
  or the page after it was never read. In a PDF named as a brief, its page is
  looked for before its exhibits'.
- **The boxes** (`rectsForSpans`, citation-linker.js) are found by the
  characters alone, spaces dropped, since the text layer and the joined text
  hold the same ones in the same order. Pleading line numbers are blanked in
  the text read (`marginRanges`) and get no box, so a cite wrapped over a line
  is one cite with a box on each line.
- **Opening.** Side by side by default (`createSplit().show`: the PDF already
  there is only turned to the page); the right-click menu changes what a click
  does (`textReader.recordLinksOpen`); Ctrl+click and the middle button always
  take a window. One window a PDF: the next cite to it turns that window.
  Clicked on the right side, a cite opens on the left.

Not tried on real filings: tested on invented pleading pages with a text
layer. On a scan the links are only as good as its OCR.
