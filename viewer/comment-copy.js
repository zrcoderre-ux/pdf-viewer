// comment-copy.js
//
// The comments on a PDF, written out to paste somewhere else: the PDF's name,
// then for each comment the page and lines it is on, the words highlighted and
// what the comment says (owner, 2026-12-29). Pure: no DOM, no storage. The
// Comments panel's Copy button and a comment's right-click menu use it
// (viewer.js, "Copying the comments"), which reads the words and the lines off
// the page.

const TYPE_WORDS = {
  underline: "underlined", strikeout: "struck through", ink: "drawing", square: "rectangle", circle: "ellipse",
  line: "line", arrow: "arrow", stamp: "stamp", symbol: "mark", image: "image", whiteout: "whiteout",
};
const oneLine = (s) => String(s || "").replace(/\s+/g, " ").trim();
const squash = (s) => String(s || "").replace(/\s+/g, "");
const note = (s) => String(s || "").replace(/\r\n?/g, "\n").trim();

/** What a comment says: a text box's own words, else its note. */
export function saysOf(a) {
  if (a.type === "freetext") return [note(a.text), note(a.contents)].filter((x, i, l) => x && l.indexOf(x) === i).join("\n");
  return note(a.contents);
}

/** Whether `a` is a comment for the Copy button: one that says something. A highlight alone is not (owner, 2026-12-30). */
export function hasComment(a) {
  return copyable(a) && !!saysOf(a);
}

/** Which of the list's filters `a` comes under besides All: "comments" (it says something), "highlights" (marked words with no comment), or neither. */
export function kindOf(a) {
  return hasComment(a) ? "comments" : a.quads ? "highlights" : "";
}

/** Whether a comment's own menu can copy it: marked words, or something said. */
export function copyable(a) {
  if (!a || a.type === "link" || a.type === "textedit") return false;
  return !!a.quads || !!saysOf(a);
}

/**
 * The words a markup is on. `quote` is the selection it was made from, cut at
 * 500 characters and, for a selection across a page break, the whole of it on
 * each page's markup; `read` is what stands under it on its own page. The
 * selection is the cleaner reading, so it wins where the two say the same.
 */
export function passageOf(quote, read) {
  const q = oneLine(quote), r = oneLine(read);
  if (!q || !r) return q || r;
  const sq = squash(q), sr = squash(r);
  if (q.length >= 499) return sr.length > sq.length * 0.9 ? r : q;
  return sq.includes(sr) && sr.length < sq.length * 0.9 ? r : q;
}

/** Whether an entry's note says more than the passage it is on: some programs put the highlighted words there. */
export function saysMore(e) {
  return !!note(e.says) && squash(e.says) !== squash(e.passage);
}

/**
 * Whether markup `b` is the rest of `a`'s passage on the page beside it: one
 * selection across a page break makes a markup a page, each keeping the whole
 * selection as its quote, and the comment goes on one. `read` is what stands
 * under `a`: where that is all of the quote, `b` is a mark of its own on the
 * same words.
 */
export function restOf(a, b, read) {
  if (!a.quads || !b.quads || a === b || a.type !== b.type || Math.abs(a.page - b.page) !== 1 || saysOf(b)) return false;
  if (!a.quote || a.quote !== b.quote) return false;
  return a.quote.length >= 499 || squash(read).length < squash(a.quote).length;
}

/**
 * Pieces of text in reading order, [{ text, left, right, top, bottom }], as one
 * line: a space between two only where the page shows one, so a word the PDF
 * drew in pieces stays whole.
 */
export function joinPieces(pieces) {
  let out = "", last = null;
  for (const p of pieces) {
    if (last) {
      const gap = Math.max(p.left - last.right, last.left - p.right, p.top - last.bottom, last.top - p.bottom);
      const size = Math.min(p.bottom - p.top, last.bottom - last.top);
      // Back to the left on the next line, however close the lines stand.
      if (gap > size * 0.12 || p.left < last.left) out += " ";
    }
    out += p.text;
    last = p;
  }
  return oneLine(out);
}

/** One comment: { where, passage, says, type, author }; `me`: the reader's own name, never written. */
export function entryText(e, me = "") {
  const lines = [];
  const kind = TYPE_WORDS[e.type];
  lines.push(e.where + (kind ? ` (${kind})` : ""));
  const passage = oneLine(e.passage), says = note(e.says);
  if (passage) lines.push(`“${passage}”`);
  if (saysMore(e)) {
    const by = oneLine(e.author);
    lines.push(`Comment${by && by !== oneLine(me) ? ` (${by})` : ""}: ${says}`);
  }
  return lines.join("\n");
}

/** The whole copy: the PDF's name, then its comments, a blank line between. */
export function commentsText(name, entries, me = "") {
  return [name, ...entries.map((e) => entryText(e, me))].join("\n\n");
}
