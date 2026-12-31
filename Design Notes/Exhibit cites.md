# Exhibit cites

**Copy with citation names the exhibit a passage is in, and its page**
(`viewer/exhibit-cites.js`, pure; `planExhibits` and `buildCitationReference`
in `viewer.js`; `test-exhibit-cites.mjs`). The owner, 2026-12-30: "When copying
from a declaration that attaches exhibits, the citation that I get from pdf+
should include both the declaration and the Exhibit and exhibit page number".
Before, such a passage got the last numbered paragraph of the declaration.

- **The form** is the house's: "(Marsh Decl., Ex. C, at p. 3.)", with lines
  where the exhibit prints them ("at p. 45:3-6", a transcript). A cover sheet
  is "(Marsh Decl., Ex. C.)". A passage running from the declaration into an
  exhibit names both, parted by a semicolon.
- **Every paper with exhibits**, not declarations alone: "(RJN, Ex. C, …)". In
  a motion's PDF the exhibit is the attached declaration's, named from the
  last "I, Ann Marsh, declare" before the set.
- **Which exhibit** (`readPage`, `exhibitsOf`). A page's label is a line of
  its own ("EXHIBIT C", "Exhibit 3 - Lease", "Exhibit C, Page 3", the word over
  its letter), on a page with little else or near its top or foot; three
  exhibits on one page are a list. A top-level Exhibit bookmark counts too,
  never one under `Cited`. The set is the heaviest run that never steps back
  in one series (`ownSeries`), so a contract's own Exhibit A behind Exhibit C,
  or a deposition sticker 14 behind Exhibit 3, starts nothing once the set
  goes on. A bookmarked declaration or proof of service ends it.
- **Which page number** (`pageNumbersOf`), in turn: the one stamped with the
  exhibit's label; the exhibit's own printed number; the filing's number where
  it runs on through its exhibits; else counted from the first page after the
  cover sheet, and the message at the foot of the window says so. An exhibit
  whose numbers start over (two papers in one) is counted.
- **The paper's own pages** are read without the exhibits: its paragraphs and
  page numbers used to be the document's longest numbered run, which could be
  a lease's behind it.
- Worked out at the first copy, and again after a page's text or the bookmarks
  arrive. The Comments panel's copy still gives the page as before.

Residual: a label only in a picture is read once OCR has run, or by its
bookmark; a nested exhibit behind the LAST exhibit, further along the same
series (Exhibit C behind Exhibit B, with nothing after), reads as the
filing's. Tested on invented PDFs only.

**An Opposition is "Opp."** (`leadsWithOpposition`, `citationShortForm` in
`footer-naming.js`; `test-naming.mjs`). The owner, 2026-12-31: "it should
abbreviate Opposition as Opp. when I use copy with citations from
Opposition". A name leading with Opposition used to be read for what it
opposes ("Opposition to RJN" gave "RJN"), and one with underscores or "Oppo"
was cited whole. Where the shown name says nothing of the paper's kind, the
kind its own footer or caption gives is used (`buildCitationReference`).
