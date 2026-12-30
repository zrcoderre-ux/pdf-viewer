// Bookmarks renamed and deleted in the Bookmarks panel, before a save.
//
// The owner (2026-12-29): "I should be able to edite the names of bookmarks by
// right clicking on them", "or delete them", "ctr+z should work to undo an
// accidental deletion". An edit is kept beside the comments (annotations.js)
// until Save writes it into the PDF (pdf-edit.js, applyBookmarkEdits), so Undo
// takes it back and closing the document asks about it.
//
// The edits are { titles: { place: { title, was } }, gone: { place: { was } } }
// or null for none. A place is a bookmark's position in the FILE's outline
// ("2.0" is the first bookmark under the third), which no edit moves; `was` is
// its title in the file. Pure: no DOM.

const of = (edits) => ({ titles: { ...((edits && edits.titles) || {}) }, gone: { ...((edits && edits.gone) || {}) } });
const orNull = (e) => (Object.keys(e.titles).length || Object.keys(e.gone).length ? e : null);

/** The edits with the bookmark at `place` named `title`; its own title back takes the edit off. */
export function renamed(edits, place, was, title) {
  const e = of(edits);
  if (title === was) delete e.titles[place]; else e.titles[place] = { title, was };
  return orNull(e);
}

/** The edits with the bookmark at `place`, and what is under it, taken out. */
export function deleted(edits, place, was) {
  const e = of(edits);
  for (const m of [e.titles, e.gone]) for (const k of Object.keys(m)) if (k === place || k.startsWith(place + ".")) delete m[k];
  e.gone[place] = { was };
  return orNull(e);
}

/** pdf.js's outline as the panel shows it: [{ place, was, title, item, items }]. */
export function shownOutline(outline, edits) {
  const { titles, gone } = of(edits);
  const walk = (items, prefix) => (items || []).map((item, i) => ({ item, place: prefix + i })).filter(({ place }) => !gone[place])
    .map(({ item, place }) => ({
      place, item, was: item.title || "",
      title: titles[place] ? titles[place].title : item.title || "",
      items: walk(item.items, place + "."),
    }));
  return walk(outline, "");
}

/** How many bookmarks stand under one of shownOutline's rows. */
export function countUnder(row) { return row.items.reduce((n, r) => n + 1 + countUnder(r), 0); }
