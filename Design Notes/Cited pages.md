# Cited pages

**🔖 Cited pages: a cite's source matched to its PDF, and bookmarked at
once** (`viewer/cited-pages.js`; text-reader.js, "CITED PAGES";
`setOutlineBranch` and `setCitedBranchInBytes` in `pdf-edit.js`;
`test-cited-pages.mjs`, `test-cited-screen.mjs`). The owner, 2026-12-12: "add
bookmarks in PDFs to pages that are cross listed on other PDFs. So for
instance on a separate statement, it would add bookmarks to the evidence
wherever the evidence falls to any page that got cited. … And then in PDF+
there would be a way for me to manually match the cite format to the pdf",
and, asked whether a match should wait for the next run: "PDF+ writing them
is preferable I think, because it is faster".

PDF-Linker's full run reads the folder's separate statements and briefs for
record cites, bookmarks the ones it can place under a top-level `Cited`
branch in each cited PDF, and lists every cite in `Cited Pages.json` in the
folder's do-not-share subfolder, with what it knows of every PDF's pages
(printed page numbers, paragraph starts, exhibit covers). Its side is in
pdf-linker's `Design Notes/Cited pages.md`.

- **The button.** With a case folder open the reader looks in each
  subfolder for `Cited Pages.json` (`readCitedIn`; the do-not-share
  subfolder's name is a PDF-Linker setting, so it is found by the file).
  Where there is one, 🔖 Cited pages is shown, with the number of sources
  still to match. No list, no button.
- **A source at a time** (`openGroups`). An unplaced source is one row
  ("Okafor Depo."), with how many cites name it, who cites it and up to
  three of the cites as written. Where the source itself is placed and one
  of its exhibits is not, the row is that exhibit ("Marsh Decl., Ex. C").
  The operator picks the PDF, the PDF pages it runs from and to (blank: the
  whole file), and how a cited page is found: printed page numbers, else
  count; printed only (a deposition's default, since an excerpt's page 45 is
  not its 45th sheet); or count from the first page, after a cover sheet for
  an exhibit unless unticked.
- **Match** (`setCitedMatch`) writes `Cite Matches.json` beside the list
  FIRST, so a PDF that cannot be written now is still bookmarked by
  PDF-Linker's next full run, then the `Cited` branch of every PDF the match
  moves a cite into or out of (`filesChanged`). The PDF is read fresh and
  written back whole, as the bad-text-layer mark is; one whose page count is
  not the list's has changed since the run and is refused. The note says
  how many of the source's cites were bookmarked and that the rest name a
  page not found there; those stay listed. Remove takes a match back and its
  bookmarks out.
- **One branch, two writers.** `locate` and `citedBranch` are ports of
  PDF-Linker's `_xr_locate` and `_xr_branch`, and `withMatches` reads the
  list the way its next run will, so the bookmarks written here are the ones
  that run finds already right: `test-cited-pages.mjs`, with pdf-linker
  beside this repo, runs its pass, makes a match here and pins that the
  next pass does not write the PDF again. Each writer replaces the whole
  branch, found by its title, and touches no other bookmark;
  `setOutlineBranch` leaves a branch that already reads the same alone.
  PDF-Linker never writes the matches and the reader never writes the list.
  The two files' shapes, `BRANCH` and the titles change only together.
- Real names: a cite names real people, so both files stay in the
  do-not-share subfolder and nothing of them is written to an export.

Residual, and stated. A bookmark written here changes the PDF, so the next
▶ Re-run PDF-Linker reads it as changed and does the full run, as after any
edit made in PDF mode. A cite form PDF-Linker's grammar does not read is in
no list and cannot be matched here. PDF mode's Bookmarks panel shows the
branch when the PDF is next loaded.

**⚠ Cites to an exhibit, a paragraph or a page the evidence does not have**
(`viewer/cite-check.js`; text-reader.js `citedFindings`, `citedFindingRow`;
`test-cite-check.mjs`, `test-cite-check-screen.mjs`). The owner, 2026-12-13,
of "Record-cite checker. Flag a brief's cite to 'Ex. 7' or '¶ 12' when that
exhibit or paragraph doesn't exist in the evidence": "do the rest".

- **Read off the list alone.** `check` opens no document: it asks
  `Cited Pages.json` what each PDF has (`exhibits`, `printed`, and
  `paraLast`, the HIGHEST paragraph number starting on each page, which
  PDF-Linker writes since this; `paragraphs` keeps the lowest, which places a
  cite). A list from before `paraLast` says nothing of paragraphs until the
  folder's next full run; PDF-Linker reads again any file whose entry lacks
  it.
- **Only where the source is known.** The operator's match, else the one
  file or outline entry named for it (`autoRange`, a port of PDF-Linker's
  `_xr_auto_range`; a bare exhibit is the one other file holding its cover).
  No source, two candidates, a match whose file is gone, or the citing
  document itself: nothing is said, and the cite stays in the match list.
- **What is flagged.** An exhibit with no cover in the source's pages and
  none in any other PDF (exhibits filed apart are found as PDF-Linker finds
  them; a bare "Ex. 7" no PDF holds); a paragraph past the last read in the
  declaration's own pages, which end at its first exhibit cover, an
  exhibit's paragraphs its own; an unplaced page its source does not print,
  or, where the range prints no numbers, past its count. One finding for
  each missing thing, every cite of it beneath, and a missing exhibit's
  pages and paragraphs are not flagged again. A cite to ¶ 12 of a
  declaration ending at ¶ 6 is still bookmarked on ¶ 6's page, as
  `_xr_locate` places it; the finding is what says it is wrong.
- **Sure or not.** Each finding says what the source does have. `sure` is
  false where the likelier story is a cover or a number that was not read:
  no exhibit cover read in any PDF, or a page in the range printing no
  number. Those are listed apart and count in the button's ⚠ all the same.
- **Where it shows.** The button's "⚠ n", the popup's sections above the
  sources to match (a citing document in the folder opens at the cite's
  page), and the Fact table, where a flagged cite carries a red wavy
  underline and the reason (`ssMissing`, by `citeId`). A `key#exhibit`
  match means the exhibit exists, so matching it clears its finding.

Residual, and stated. Paragraph numbers are read only on pleading-paper
pages (`_detect_paragraph_anchors`), so a declaration on plain paper is not
checked for paragraphs. An exhibit with numbered paragraphs but no cover
sheet raises a declaration's last paragraph and can hide a bad cite. A cite
form the grammar does not read is in no list and is not checked.
