# Judicial notice

**🏛 Judicial notice: a request for judicial notice ruled on in a grid, and
the rulings copied out in list form** (`viewer/judicial-notice.js`;
text-reader.js, "JUDICIAL NOTICE"; `test-judicial-notice.mjs`,
`test-judicial-notice-screen.mjs`, `test-judicial-notice-fixtures.mjs`). The
owner, 2026-12-13, of "Request for judicial notice grid. Like the objection
grid, list each RJN item with Granted/Denied and export it in your list
form": "do the rest". It is the Objections grid (`Design Notes/Objections.md`)
turned to a request, and what that file says of the button, the file kept,
real names and the keys holds here unless said otherwise. No model reads
anything.

- **Shared with Objections.** `bodyLines` (objections.js) reads the export's
  lines; the popup `#jn-pop` wears the Objections grid's classes, and the
  style rules name both popups (`:is(#obj-pop, #jn-pop)`); `objShown`,
  `objKept`, `objDocs` and `showObjection` in text-reader.js serve both. The
  stores are separate files and separate modules: a ruling's fields differ.
- **Reading** (`parseRequests`). Nothing is an item before the document says
  "judicial notice" (the caption's counsel block is numbered lines too). The
  list is then tried three ways and the one that finds the most items is
  taken: by number in strict order from 1 ("1.", "(1)", "Request No. 1"), by
  exhibit ("Exhibit A: …"; an exhibit named again inside its own item is
  text), by letter in strict order from A. A lone "1." or "A." is not a list.
  The list ends at "Dated:", a memorandum, a declaration, a proposed order,
  or (number and exhibit lists) an all-caps ARGUMENT heading or a roman
  numeral. Where no list is found, the sentence after "judicial notice of"
  is one row (`kind: "whole"`, id `all`). Ids: the number, `x:<exhibit>`,
  `l:<letter>`.
- **The basis** (`statedBases`). An item's text turns to its basis at
  "Judicial notice is proper under …", "The Court may take …", "Pursuant to
  Evidence Code …" and the like (`BASIS_TURN_RE`, `MID_BASIS_RE`). The
  provisions read are Evidence Code sections 451, 452 and 453 with a
  subdivision in parentheses ("section 452, subdivisions (c) and (d)",
  "§ 452(d)"); a bare 452 names none, because the ruling says which
  subdivision it rests on. An item citing none takes the ones the request
  cites anywhere. Each provision's subject (`BASES`, the buttons' words) was
  read on 2026-12-13.
- **What an item is called** (`noticeLabel`): the exhibit it is attached as
  (left out where the item is keyed by exhibit), then the document's name up
  to its first detail (a comma, "filed", "recorded", "dated", "attached"), at
  most nine words. A guess in an input; typed over it is kept, cleared it
  prints none.
- **Ruling** (`rulingPatch`). Granted takes the one provision the item
  states; two or more wait. Denied offers two reasons (`REASONS`), neither
  with a cite: the authority for a denial is the attorney's to type. In part
  offers both. Typed words print in place of both.
- **The list** (`houseLine`, `houseLines`, `houseList`): "Request 2 (Ex. B,
  Grant Deed). Granted. (Evid. Code, § 452, subd. (c).)", "Exhibit A (Grant
  Deed). Granted. …" where the party keys by exhibit, "The request (…).
  Granted. …" for a request that lists nothing; under `REQUEST FOR JUDICIAL
  NOTICE`. The house style gives the objection list's form in terms and for
  judicial notice says only that the request is ruled on first and that
  noticed material goes to existence and legal effect, never truth; this
  form is the objection list's carried over, and the second half is the
  `limit` option's sentence (`LIMIT_SENTENCE`, off by default, printed after
  the lines where an item is granted). The `group` option is the Objections
  one.
- **Kept** in `Judicial Notice Rulings.json` in the case folder: `{ format,
  options, docs: { <export name>: { title, rulings: { <id>: { ruling, bases,
  reason, text, label } } } } }`.

Residual, and stated. A request drawn as a table is not read. A request
whose items are unnumbered paragraphs is read as one row. An item's label is
a guess. A memorandum that precedes the list and numbers its own points from
1 after the words "judicial notice" would be read as the list. Rulings are
keyed by the export's name and the item's id, as Objections' are.
