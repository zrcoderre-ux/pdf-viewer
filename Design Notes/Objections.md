# Objections

**⚖ Objections: evidentiary objections ruled on in a grid, and the rulings
copied out in the ruling's list form** (`viewer/objections.js`;
text-reader.js, "OBJECTIONS"; `test-objections.mjs`,
`test-objections-screen.mjs`, `test-objections-fixtures.mjs`). The owner,
2026-12-13, of "Evidentiary objection grid. List objections by number with
blank Sustained/Overruled boxes, then export the list in house form": "do
it". No model reads anything: the objections are found by their shape in the
export.

- **The button** is shown with a case folder open (never on the Text Files
  folder opened alone, `textFolderOpen`, since the rulings are written into
  the folder). The popup's first choice is a document: the ones whose name
  says "objection" first (`nameSaysObjections`), every other export after
  them, so objections inside another paper can be read too. A document with
  rulings kept is marked ●.
- **Reading** (`parseObjections`, over `textdoc.readExport`'s pages). The
  margin numbers and a full pleading page's footer come off (`bodyLines`).
  California Rules of Court, rule 3.1354(b)'s two forms are read:
  - *a table*, as PDF-Linker draws one: │ between cells, ─ rules. The first
    rows after a table's top rule are its header where they are short and
    carry a role word (`headerRoles`: Material / Grounds / Ruling / Response
    / No.); a continuation page's table with no header keeps the last roles.
    An objection starts at its number, in the number column or leading the
    material cell, and only in the party's order (the next few numbers, or 1
    again right under a header or heading: a second set, id `2:1`), so "Evid.
    Code section / 1200." wrapped to a line's start is text. The Grounds
    column is NOT read by the row: a table ruled only between its columns
    has each column at its own leading (pdf-linker
    `tests/test_column_rows.py`, the owner's objections table), so a ground's
    first line can stand a row above its objection. Each paragraph of the
    column (ended by an empty cell or a rule) goes to the last objection that
    started at or above it, or to the next one where that starts within two
    rows and the last one's material has ended (`assignGrounds`). A
    paragraph above the first objection is given to it only from within two
    rows and inside the same drawn table: a caption boxed with │ is read as
    a header-less table, and its right-hand cell ("Case No.: …" through
    "Complaint Filed: …") stood in the Grounds column and was shown as
    Objection 1's text (the owner, 2026-12-16). The Ruling and Response
    columns are dropped.
  - *prose*: "Objection Number 1" (or No., #), then "Material Objected to:",
    "Grounds for Objection 1:" (or "Grounds:", "Objection:"), a "Court's
    Ruling" / "Sustained: ____" line ending the objection. A proposed order
    ends the reading (it lists the numbers over again). Bare "1." numbering
    is tried only where fewer than two worded objections were found.
  A heading "OBJECTIONS TO THE DECLARATION OF …" names whose evidence the
  objections under it address (`sourceLabel`).
- **The evidence a ruling names** (`evidenceLabel`): the declarant or
  deponent off the material, else off the heading, as "Whitaker Decl." /
  "Castellanos Depo.", then the paragraph, page:line and exhibit the material
  opens with. It is a guess shown in an input at the head of the row; typed
  over, the typed label is kept, and cleared it prints none.
- **Grounds** (`GROUNDS`, `statedGrounds`): fifteen grounds found by a word
  in the party's "Grounds" text, each a chip once the row is sustained (or in
  part). One stated ground is ticked with Sustained; two or more wait to be
  ticked, because the ruling says which ground it rests on. The code cite is
  the party's own where it cited an Evidence Code section between that ground
  and the next, else the list's (retrieved 2026-12-13: Evidence Code sections
  1200, 403, 702, 210 and 350, 800, 801, 1401, 1521 and 1523, 352). Speculation,
  legal conclusion, argumentative, conclusory, vague and misstates carry no
  section of the list's. Typed words in the row's line print in place of the
  ticked grounds (a ground not on the list, or the one sentence of
  explanation the house form allows).
- **The list** (`houseLine`, `houseLines`, `houseList`), from the ruling
  house style: "Objection 4 (Vega Decl., ¶ 6). Sustained. Lacks foundation.
  (Evid. Code, § 403.)", keyed to the party's numbering, the ones not ruled
  on skipped, no line opening on a bare numeral. Under `EVIDENTIARY
  OBJECTIONS`; each document under its title where more than one carries a
  ruling. Two options, off by default: a run of consecutive objections ruled
  in the same words as one line ("Objections 5 through 9. Overruled.", which
  names no evidence), and, where an objection is left unruled, the one
  sentence that the rest need no ruling, citing Code of Civil Procedure
  section 437c, subdivision (q) (summary judgment and adjudication only, so
  it is the operator's to tick).
- **Kept** in `Objection Rulings.json` in the case folder (`storeText`:
  `{ format, options, docs: { <export name>: { title, rulings: { <id>: {
  ruling, grounds, text, evidence } } } } }`), written at each change, one
  write after another; no file is made for looking, and an entry that says
  nothing is dropped. PDF-Linker reads no JSON of the folder as a source, so
  the file does not make a re-run a full run.
- **Real names.** The grid shows the export as the pages do (`objShown`,
  through `TD.shownPages` and the key). What is kept and what Copy rulings
  puts on the clipboard is the pseudonyms, as every copy from the reader is:
  the parsed text is the export's own, and anything typed into the grid goes
  through `egressText` first (`objKept`), as the screenshot and print do.
- **Keys**, on a row: S, O, P rule (again clears), X clears, 1-9 tick a
  ground, arrows or J/K move, Enter shows the objection in its document
  (`showObjection`, the page it starts on).

Residual, and stated. A table set in columns with no drawn rule (no │ in the
export) is not read as a table. Where two objections' material starts within
two rows of each other in a column-ruled table, a second ground paragraph of
the first can be given to the second. An evidence label is a guess. A ruling
is keyed by the export's name and the objection's number: a document renamed
by a re-run keeps its rulings in the file under the old name, not shown.
