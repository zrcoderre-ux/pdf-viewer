# Duplicate exhibits

**⧉ Duplicate exhibits: the same document attached to several declarations**
(`viewer/duplicate-exhibits.js`; text-reader.js, "DUPLICATE EXHIBITS";
`test-duplicate-exhibits.mjs`, `test-duplicate-exhibits-screen.mjs`). The
owner, 2026-12-13, of a list of ideas "still without generative AI":
"Duplicate exhibit finder. Flag when the same document is attached to several
declarations, so you read it once."

Why here and not in PDF-Linker's run: the comparison needs only what the
exports already hold, so it asks nothing of a run, works on every folder
already processed, and adds no file whose shape two programs must keep in
step. Nothing is written anywhere; the list is worked out from the exports
each time the folder is read.

- **Exhibits** (`exhibitsOf`, `coverIdent`). Each export is cut at the pages
  carrying an exhibit label alone on a line ("EXHIBIT A", `Exhibit "3"`,
  "EXHIBIT 4 - Lease"; a pleading gutter number before it is dropped). The
  rule is the strict form of PDF-Linker's cover rule: a digit or one or two
  capitals, then at most a separator and a short description, so a sentence
  ("Exhibit 3 hereto is…") starts nothing. An exhibit runs to the page
  before another label's; the same label on the next page (a banner) is the
  same exhibit; the label lines are not its text. It is this module's own
  reading, not a port, and it reads the label as written (an OCR'd "I" is
  not re-read as 1).
- **Comparison** (`runsOf`, `compare`). An exhibit's words (lower-cased
  letters and digits, gutter numbers out) become the set of its four-word
  runs, hashed. Two exhibits are one document where the runs they share are
  at least `SAME` (0.6) of the runs either has; one is part of the other
  where at least `PART` (0.6) of the shorter one's runs are in the longer.
  Line breaks, margins and labels do not matter; a few misread words cost a
  few runs each. Pairs are nominated by a run they share (a run in more than
  40 exhibits is boilerplate and nominates none), so the pass is not
  quadratic in the folder. An exhibit under `MIN_RUNS` (30) is compared with
  nothing and counted in the popup's note. The exports are the pseudonymized
  text, and one name has one stand-in through a folder, so copies read alike.
- **A paper's own name** (`identityOf`, `namesDiffer`; owner, 2026-12-16:
  two plaintiffs' discovery responses were listed as one document, "may be
  substantially identical besides the caption" "and the footer"). The caption
  is a few lines of many pages, so the words alone cannot part such papers.
  Each exhibit's name for itself is read too: a discovery caption's
  PROPOUNDING PARTY, RESPONDING PARTY and SET NO. (colon required, so
  "Responding Party objects…" is no field; "ONE" and "1" are one set), and
  its running lines (three or more words of letters in the top two or bottom
  three lines of at least half its pages, two at least: a pleading footer's
  title; a page number, "Page 3 of 9" or a Bates stamp is none). Two exhibits
  are neither one document nor part of each other where a field both carry
  differs, or both have running lines and none of one's is the other's. A
  misread letter in a word of four or more does not make a difference
  (`sameWords`), so an OCR slip in one copy's footer does not part two
  copies; "set one" and "set two" are parted. Residual: two papers that name
  themselves alike (no caption fields, no footer, or the same footer) are
  still compared by their words alone.
- **The button** (`scheduleDupes`, `loadDupes`). A second or so after a case
  folder is read (never a folder attached for its key alone, never a Text
  Files folder), every export but the combined file is read (`readDoc`, so
  unsaved edits count), a document at a time between idle slices. The button
  is shown only where something repeats, with the count. Opened after an
  edit, the popup shows the last list and reads the folder again under it.
- **The popup** (`renderDupePop`). Each document attached more than once is
  a block: the first copy in the folder's order to **Read**, the others
  **Same as it**, and how much is the same ("identical text", "about 87% the
  same"). Then **Part of a longer exhibit**: the longer one to read, the
  shorter as part of it. A name goes to the exhibit's first page in the text
  (`goToDupe`: on the reel where it is there, else the document is opened);
  ↗ PDF opens its PDF at that page. Names are shown as the reader shows a
  document's name; **Copy list** writes them in the pseudonyms.

Residual, and stated. An exhibit with no text (a photograph, a page marked
DID NOT OCR) is compared with nothing. A cover the label rule does not read
starts no exhibit, and a paper that prints its own "EXHIBIT A" page inside an
exhibit is cut there. Two different papers filled in on one printed form
share its words and can read as mostly the same, which is why each block
says how much is the same and the popup's note says so. Whole documents
filed twice with no exhibit label are not compared.
