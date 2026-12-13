# Page notes

**📌 Notes: a note pinned to a page of a case folder's document, one list for
the case, and the list under the hearing on Home** (`viewer/page-notes.js`;
text-reader.js, "PAGE NOTES"; pwa/app-web.js, "A CASE'S PAGE NOTES";
`test-page-notes.mjs`, `test-page-notes-screen.mjs`,
`test-page-notes-home.mjs`). The owner, 2026-12-13, of "Notes pinned to
pages. Margin notes in PDF+ that stay with the case folder and collect into
one list per case": "do the rest". No model reads or writes anything: a note
is what was typed.

- **Kept** in `Page Notes.json` in the case folder (`storeText`: `{ format,
  docs: { <document>: { <page>: { text, at } } } }`), written at each change,
  one write after another; no file is made for looking, and a document with
  no note left is dropped. Never written into the Text Files folder opened
  alone (`notesOn`, `textFolderOpen`). PDF-Linker reads no JSON of the folder
  as a source, so the file does not make a re-run a full run.
- **What a note is filed under** (`docKey`, `pdfKey`): its document's export
  (the scrubbed name, `.LEAK` off a quarantined one, so a release keeps the
  notes) and the PDF's page number (`PS.pdfPageOf`). The text and PDF mode
  therefore show the same note: PDF mode finds the export of the PDF in front
  (`noteKeyOfPdf`, through `pdfForName`) and asks the viewer frame for its
  page (`__pdfViewerVisiblePage`). A PDF with no export is filed under
  `pdf:` and its name as the reader writes names out (`egressText`). One
  note a page; a second thought is another line of it.
- **The button** (`#notes-btn`) is shown with a case folder open, in the text
  and in PDF mode (the one toolbar button PDF mode keeps besides its own),
  and counts the notes. Its popup is the note of the page being read
  (`noteHere`, `readingPage`), then every note of the case, the documents in
  the folder's order (`PN.list`). A row goes to its page (`goToNote`: the PDF
  at the page in PDF mode, else the export opened at the page) and puts its
  note in the box. The popup stays open while the reading goes on; "Page in
  view" is offered while the page in view is another one
  (`refreshNotesHere`). Closing it, by Esc, Close or a click elsewhere, keeps
  what was typed (`commitNote`): a margin note is not lost to a missed Save.
- **On the page**: each page label of the text carries a 📌
  (`.note-page`, built in `buildPages`, dressed by `dressNotePins` once the
  page is on the stage, since a page built ahead is no document's yet). It
  reads "📌 Note" where the page carries one, and opens that page's note.
  Not printed.
- **Real names.** The box and the list show what was typed (`noteShown`,
  through `objShown`). What is kept and what Copy list puts on the clipboard
  is the pseudonyms (`noteKept`, `egressText`), as every copy from the
  reader is.
- **Copy list** (`listText`): under `PAGE NOTES`, each document's name, then
  "p. 4: the note" a line each, a note's further lines set in under it.
- **Home** (`pageNotesOf`): each hearing whose case folder holds the file
  shows a count beside its sticky note (`.ci-pins`), and the hearing's note
  panel lists the page notes under the hearing's own note, by document and
  page. The hearing's note stays what it was (one line in the sheet's Date
  column); the page notes are the folder's. Home reads the file at most every
  `PAGE_NOTES_MS`, and at once when a reader says it wrote one (a
  `pagenotes` message on the `pdfplus-shell` BroadcastChannel). A row leaves
  `pdfplus.pageNoteGo` in localStorage (`{ folder, doc, page, at }`) and
  opens the case folder; the reader that has that folder takes it once, while
  it is fresh (`takeNoteGo`, at the folder's opening or on the storage
  event), and shows the page with its note open.

Residual, and stated. Home holds no key, so it lists the notes as the file
keeps them, in the pseudonyms. A note is keyed by the export's name and the
PDF's page: a document renamed by a re-run keeps its notes in the file under
the old name, listed but going nowhere, and pages added or removed ahead of a
note leave it on the old number. A page of the text with no PDF page number
(a Word document's export, a Markdown draft) takes no note. A PDF opened by
itself in the viewer, outside a case folder, has no notes button: the PDF
viewer's own sticky notes (written into the PDF) are a different thing and
are not gathered into this list.
