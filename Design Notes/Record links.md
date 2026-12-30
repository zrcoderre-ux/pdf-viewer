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
  A PDF added since that run is not offered until the next one.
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
- **Where a cite goes** (`place`): the operator's match, then the folder
  (`autoRange`, `locate`), never a guess. Solid: placed. Dashed: its PDF is
  known and the page was not found, so it opens where the source starts and
  says so. Dotted: no PDF known, and a click asks for it.
- **A form named by hand** is a match under `text|<its words>` with `text` and
  `bare` beside the usual fields in `Cite Matches.json`. PDF-Linker reads no
  cite with that key, so it gets links and no bookmarks.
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
