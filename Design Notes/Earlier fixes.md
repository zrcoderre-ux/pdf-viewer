## Fixes applied in earlier sessions

All in `viewer/` unless noted. Each fix is documented inline at the call
site — read the comments there for the why, not just the what.

1. **viewer.css** — selection was invisible (and Chrome showed the no-drop
   cursor) because `.textLayer` had `opacity: 0`, which forced its
   `::selection` highlight to 0% alpha too. Replaced with transparent
   `color` + `caret-color`. Also added missing `#hl-ctx-menu` styles (the
   context menu was being created without any CSS).

2. **highlights.js** — right-click menu now offers Copy + Highlight on a
   selection (was Highlight only) and Remove on an existing highlight rect.
   On `mouseup` in normal mode, the same menu auto-appears near the cursor
   if a non-empty selection exists inside the page's textLayer. The
   ✏ Highlight toolbar toggle still bypasses the menu and converts
   selection straight to a highlight.

3. **citation-linker.js — `rectsForRange`** — the original code mapped
   citations to spans via `allSpans[itemRanges[k].itemIndex]`, but PDF.js
   4.x's TextLayer drops/folds/separates items relative to
   `textContent.items` (it emits `<br>` for EOL items, skips zero-length
   items, etc.), so the index mapping drifted further down the page with
   each skipped item. Symptom: links landed paragraphs below the actual
   citation, drift growing with page depth.

   Rewritten to ignore item indices entirely. Concatenates rendered span
   text into `domText` (with a single space inserted between adjacent
   spans — critical for citations that cross line breaks or span splits),
   normalizes whitespace, finds the citation's literal text directly,
   uses the joined-text offset only as a positional hint to pick the
   right occurrence when the same phrase appears more than once.

   Three additional features on top of the rewrite:
   - **Per-page `consumedDomStarts` Set**: when the same citation appears
     N times on a page, each `documentCites` entry binds to a different
     DOM occurrence so all visual occurrences get linked (not just one).
   - **Inter-span space insertion**: see above; lets "Civil Code" +
     "section 3287(a)" across spans match the needle "Civil Code section
     3287(a)" after whitespace normalization.
   - **Distinctive-substring fallback** (`extractDistinctiveSubstring`):
     if the full needle still finds zero matches (unusual whitespace,
     ligatures, soft hyphens), retry with just the section identifier
     (`§ 3287(a)`, `13 Cal.App.5th 1152`, `rule 3.1300(a)`, `9 U.S.C. § 1`,
     etc.). Underline is shorter than ideal but the citation gets linked
     rather than silently dropped.

4. **background.js** — LA Superior Court eCMS exposes both a PDF endpoint
   and an HTML in-portal viewer under `/ecourt/ecms/`; the built-in glob
   `ecms/doc*` matched both, hijacking the HTML viewer. Added
   `buildEcmsImageAllowRule` (priority 100, action `allow`) that lets
   `https://civil.lacourt.org/ecourt/ecms/document/image…` pass through
   unmodified.

5. **viewer.css** — toolbar `position: sticky; top: 0` wasn't sticking
   because `#viewer-container` had its own `overflow: auto`, creating a
   nested scroll context the toolbar couldn't see. Moved scroll to
   `<body>` (`overflow-y: auto`), removed it from the container. Sticky
   behavior now works as originally intended.

6. **web-pdf.js** — SharePoint and OneDrive links ending in `.pdf` (a "Copy
   link" address `…/:b:/r/sites/…/File.pdf?csf=1&web=1&e=…`, or a path with
   `?web=1`) are caught by the `.pdf` redirect rule, but a fetch of them
   answers with SharePoint's own viewer page, which pdf.js reported as
   "Invalid PDF structure"; the browser's own view worked because it
   navigates rather than fetches. `loadAndRender` now reads the link through
   `fetchPdf`: the bytes must carry a `%PDF-` header in their first 1024
   bytes (what pdf.js accepts), a SharePoint answer (by host, or by its
   `MicrosoftSharePointTeamServices`/`SPRequestGuid` header for an
   on-premises farm) is retried at the site's
   `_layouts/15/download.aspx?SourceUrl=<path>` and then as the link with
   `download=1`, and a link that still serves a page sends the tab on to it
   with the bypass token (`openAsTheSiteServesIt`), so the site shows it as it
   would without the extension (its viewer, or its sign-in page). Tests in
   `test-web-pdf.mjs`.

7. **citation-linker.js — `walkBackForName`** — a case cited right after
   another cite's short-name parenthetical, "... 7 Cal.3d 695 (Gensler) and
   Truestone, Inc. v. Simi West Industrial Park II (1984) 163 Cal.App.3d
   715", went unlinked. The walk-back crossed "and" as a name connector,
   read "(Gensler)" as a capitalized name word, and (the corp marker on
   "Inc." licensing bare numbers) ran on to Gensler's "v.", so Truestone's
   span overlapped Gensler's. `endsCitation` now ends the walk at a
   parenthetical, or an "and"/"&", that follows a page number, pincite or
   reporter; one inside a party name ("NBC Subsidiary (KNBC-TV), Inc.",
   "Local 12 (AFL)") still crosses. The same fix went into workup-search's
   `_ends_citation` and the Word macro's `CaseNameLeftEdge`. Tests in
   `test-cite-after-short-name.mjs`.

## Section lists across a subdivision tail, and ranges (2026-12-16)

Only the first section was linked in "(Code Civ. Proc., §§ 430.20, subds.
(a), (b), 431.30, subd. (d).)" and in "(Civ. Code, §§ 4900–4955)". The chain
behind a California cite (`chainSections` in `viewer/citation-linker.js`, now
the one loop for a code-named cite and a carried-over bare one) steps across a
Style Manual subdivision tail (`SUBD_TAIL_RE`) and links the far end of a
range (`RANGE_SEC_RE`). A range is read only under a plural marker and only
for a number that could be a section (three digits, a decimal or a letter).
The tail itself and the sections inside a range are not linked. PDF-Linker's
`find_statute_citations` has the same change. Tests: `test-section-lists.mjs`.

## A list of authorities, one to a line; and Claude's boxed lists (2026-12-16)

In a list of cases one to a line (a Table of Authorities, or a list Claude
sets in a code block), every case whose plaintiff ends in "Inc.", "Corp." or
"LLC" went unlinked when it followed another cite, and the one before it read
as running on into it ("Lumbermens Mutual Casualty Co. (2009) 170
Cal.App.4th 554 Paramount Petroleum Corp."). Detection reads the line break
as a space, and the corp marker on "Inc." licensed the walk-back's bare
numbers, so it crossed the last cite's page number, reporter and volume to
its "v." and the two spans overlapped. `walkBackForName` now ends the walk at
a number that follows `<volume> <reporter>`, or a page number and its comma
(`PAGE_AFTER_REPORTER_RE`); a company's number ("Studio 1220, Inc.") never
follows a reporter. Zach's 62-case list linked 54 before, 62 after. PDF-Linker's
`_walk_back_for_name` has the same gap on one line, though its finder linked
the whole list. Test in `test-citation-linker.mjs`.

On claude.ai, `content/claude-citations.js` skipped everything inside `pre`
and `code`, so a list Claude put in a code block was never linked. Code is no
longer skipped, and a `pre` is one block whatever spans its highlighter
splits it into.

Still only some of a boxed list linked on claude.ai after that. A code block's
highlighter sets each line in a span of its own, with the "\n" in a blank text
node between them, and `acceptText` skipped every blank node, so the lines
ran together ("... 697RND Contractors, Inc. v.") and 5 of 17 linked. A blank
node holding a line break inside a `pre` is now kept, and where the lines are
block-level elements with no "\n" at all (`codeLineOf`), one is put between
them in the scanned text. Test: `test-claude-code-block-cites.mjs`, which
loads the extension into Chromium over a stand-in claude.ai page.

A `<br>` between lines adds no character either, so a list set that way ran
together the same way ("... 536DeCastro"); the walk now puts a line break in
the scanned text at each `<br>`. Same test.

## Rule lists (2026-12-16)

"Rules 3.1300 and 3.1354" linked only 3.1300. A rule cite behind a plural
"rules" (named, conduct or bare) now chains each further dotted rule number
joined by a list connector (`RULE_ADDL_RE`, `chainRules` in
`viewer/citation-linker.js`), each taking the first's rule set (a bare list,
the carry-over or fallback set each number would get on its own). A case cite
behind a comma ("rules 3.1300, 3 Cal.4th 1") and a unit word ("… 5 days") end
the list. PDF-Linker's `find_rule_citations` has the same chain for a named
set. Tests in `test-bare-rule.mjs`.

## A comma after the year, and pin-only cites (2026-12-31)

"Ford Motor Warranty Cases (2017), 11 Cal.App.5th 626" and "City of Sacramento
v. Drew (1989), 207 Cal.App.3d at 1303" were not linked, on claude.ai or by
PDF-Linker. Every pattern wanted the volume straight after "(year)". A "v."
case with a comma there still linked, through the yearless tail, with
"(2000)" read as the end of the defendant's name; a title with no "v." has no
such fallback. The comma is now read (`CSM_YEAR_GAP`). A cite giving a volume
and an "at" page alone (`PIN_TAIL_RE`) takes the key of the same case cited in
full in the text, else is searched by name (`westlawCaseNameUrl`). A name
wrapped at its hyphen is joined in the key (`cleanParty`). Test:
`test-comma-after-year.mjs`. PDF-Linker reads the same forms; a change to what
either reads as a citation is made in both.
