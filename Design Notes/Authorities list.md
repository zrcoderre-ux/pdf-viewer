# The authorities list for a Lexis check (`viewer/cite-list.js`)

The Table of Authorities panel (`viewer/toa.js`) lists every case and statute
a document cites, once, in California Style Manual form, and its foot copies
or saves that list: one authority a line, each case followed by the pages the
document cites it to. Nothing in it is generative: a table of code
abbreviations and a few patterns over what the citation linker already found.

## What is whose

- **Detection is `citation-linker.js`'s and is not touched.** A cite's `key`
  ("CCP § 430.41(a)", "Smith v. Jones (2015) 800 F.3d 100") stays the identity
  everything keys on: links, the citation repo, the chat page's memory.
  `cite-list.js` only says how an authority is WRITTEN.
- `csmStatute` turns a California code key into "Code Civ. Proc., § 430.41,
  subd. (a)" off `CSM_CODE`, the Style Manual's abbreviation for each of the
  linker's code prefixes (the same forms, less their periods, as
  `LEXIS_SEARCH_PREFIX` in `code-tables.js`). A key that is not a California
  code (a U.S.C. title, a regulation, a rule of court, CACI) is listed as the
  linker keyed it.
- `csmCase` leaves a case's key as it is (already "Name (year) vol Rptr.
  page") except where the reporter does not name the court: then the court is
  read back off the cite as the document wrote it and put in the parenthetical
  with the year, a district court closed up ("(C.D.Cal. 2015)"). A cite with
  no court on the page gets none invented.
- `pinsOf` reads the pages one occurrence cites a case to: after the first
  page of a full cite (in either order of year and reporter), and after "at
  p." of a short form. A number that opens a parallel cite ("12, 44
  Cal.Rptr.3d 7") is a volume, not a page. `enrich` gathers them from every
  occurrence onto the table's entry (`.label`, `.pins`).

## Where it is fed

- The PDF viewer: `getAuthorities` (`citation-linker.js`) enriches from the
  document's text. The viewer's More menu has a **Table of Authorities** item
  (`toggleToa`), the same switch as the Options page's checkbox, because the
  app has no Options page. The viewer's menus are stacked above the panel so
  that item can switch it off again.
- The text reader: `authorityTable` enriches from the text the pages show and
  marks an entry `veiled` where its link is built from a real name the file
  holds as a pseudonym (`veiledUrls`). **The list never carries such a name:**
  `listLine` writes a veiled case by its reporter cite alone ("(2019) 40
  Cal.App.5th 200, 210"), which is all a lookup needs, and the list says how
  many were written that way. The heading and file name come from the
  document's name on disk (the scrubbed stem), never `shownDocName`, which
  gives the real names back.
- The chat page's panel gets no text to enrich from; `labelOf` works the form
  out from the key alone, so its statutes read in Style Manual form too.

## The list

`listText` writes a heading, then each group under its name with its count:
cases by name ("In re" not counted), California codes before federal titles,
sections ordered as numbers. **Copy list** puts it on the clipboard; **Save
list** downloads `Authorities to check - <document>.txt` with a box to tick a
line. The file's name has spaces, never underscores.

## Not done

- "Id." and "ibid." pins are not gathered: the linker does not report them.
- The code abbreviations were taken from the repo's own Lexis table and the
  Style Manual's usage as known; the federal court forms were checked against
  a published copy of the manual's examples.

Tests: `test-cite-list.mjs` (pure), `test-cite-list-screen.mjs` (the reader
and the PDF viewer in Chromium).
