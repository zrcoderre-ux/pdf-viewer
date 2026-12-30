// twin-view.js
//
// One PDF open twice, side by side (split-view.js, "This PDF again"): two
// viewers, one document. Each reads its own part, at its own zoom, and what is
// done to the document in one is done in the other: a comment, a markup, an
// edited paragraph or a renamed bookmark shows in both, Undo goes back
// through both sides' work in the order it was done, and a save by either is
// the save of both. Without that the two would be rival copies of one file,
// and the second one saved would write over what the first had saved.
//
// Both hold the same bytes, so the set of annotations (annotations.js, share
// and takeShared) means the same in either; it is handed over whole, a moment
// after it changes. Whatever writes the document and reads it back
// (reloadEditedBytes: Save, pages moved or turned, forms, Bates numbers) hands
// over the new bytes. The page, the zoom, the turning of pages on screen, the
// search and proposed redactions stay each viewer's own.
//
// The other viewer is a window of the same origin (`window.__pdfTwin`). The
// link ends when either opens another PDF or goes; the one left keeps what was
// unsaved as its own.

const SEND_MS = 60;

/**
 * This viewer's half.
 *   Annots    annotations.js
 *   hasDoc    () → a document is on screen
 *   bytes     () → the document's (plain) bytes
 *   file      () → what the viewer knows of its file: the handle a Save writes to, its stamp, its name
 *   takeFile  (file) → the same, from the other viewer
 *   reload    (bytes, plan) → the document read again from new bytes, in place
 */
export function createTwin({ Annots, hasDoc, bytes, file, takeFile, reload }) {
  let other = null;      // the other viewer's window
  let second = false;    // this is the copy, the other the one it was opened from
  let taking = false;    // what changes now came from the other side: not sent back
  let timer = 0;
  let queue = Promise.resolve();   // what the other side sends, one at a time
  let waiting = 0;                 // …how much of it is not in yet
  let epoch = 0;                   // the document here: what was sent for an earlier one is dropped

  function peer() {
    if (!other) return null;
    try { if (!other.closed && other.__pdfTwin) return other.__pdfTwin; } catch { /* gone */ }
    other = null;
    second = false;
    return null;
  }

  Annots.onChange((e) => {
    // A document read in (load) is not an edit: `reloaded` tells of that one.
    if (taking || (e && e.load) || !peer()) return;
    clearTimeout(timer);
    timer = setTimeout(flush, SEND_MS);
  });
  /** What was changed here, over there now. */
  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    const p = peer();
    if (p) p.take(Annots.share());
  }
  function takeSet(state) {
    clearTimeout(timer);
    timer = 0;
    taking = true;
    try { Annots.takeShared(state); } finally { taking = false; }
  }
  /** Run in turn: at once where nothing is waiting (a document being read again is waited for). */
  function inTurn(fn) {
    const mine = epoch;
    if (!waiting) {
      const r = fn();
      if (!r) return Promise.resolve();
      waiting++;
      queue = Promise.resolve(r);
    } else {
      waiting++;
      queue = queue.then(() => (mine === epoch ? fn() : null));
    }
    queue = queue.catch((e) => console.warn("[pdf-viewer] side by side:", e)).then(() => { waiting--; });
    return queue;
  }
  function sameBytes(a, b) {
    if (!a || !b || a.byteLength !== b.byteLength) return false;
    for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  const api = {
    /** The other viewer is there. */
    on: () => !!peer(),
    /** …and this is the copy: the other answers for what is unsaved. */
    isSecond: () => !!peer() && second,
    window: () => (peer() ? other : null),
    hasDoc,
    hasUnsaved: () => Annots.hasUnsaved(),
    bytes,
    file,
    share: () => Annots.share(),
    /** The set of annotations as the other side has it. */
    take: (state) => inTurn(() => takeSet(state)),
    /** The document as the other side now has it, its file with it. */
    takeDocument(from, plan = null, state = null) {
      return inTurn(async () => {
        takeFile(from.file());
        const b = from.bytes();
        if (sameBytes(b, bytes())) { if (state) takeSet(state); return; }
        // The annotations come with the bytes. Copied into an array of this
        // window's own: PDF.js refuses another's.
        clearTimeout(timer);
        timer = 0;
        const mine = new Uint8Array(b.byteLength);
        mine.set(b);
        await reload(mine, plan);
      });
    },
    /** This viewer has read its document again from bytes it changed. */
    reloaded(plan) {
      const p = peer();
      if (p) p.takeDocument(api, plan);
    },
    /**
     * The person has turned to the other viewer: what is being typed here is
     * finished and sent, so it is not laid over what they do there.
     */
    settle() {
      if (!peer()) return;
      Annots.settle();
      flush();
    },
    adopt(w, isSecond) { other = w; second = isSecond; },
    /** This viewer goes, or opens another PDF: the other has everything first, and stays as it is. */
    unlink() {
      const p = peer();
      if (!p) return;
      Annots.settle();
      flush();
      other = null;
      second = false;
      if (p.window() === window) p.unlink();
      epoch++;
    },
    /**
     * The viewer `w` shows the same PDF as this one: the two are one document
     * from here on. `w` is the copy. False, and nothing linked, where both hold
     * changes, or one does and they were read from different versions of the
     * file: Save's own question about a file changed on disk is for that.
     */
    async link(w, { newest = window } = {}) {
      let there = null;
      try { there = w.__pdfTwin; } catch { there = null; }
      if (!there || w === window || !hasDoc() || !there.hasDoc()) return false;
      if (peer() && other === w) return true;
      const mine = Annots.hasUnsaved(), theirs = there.hasUnsaved();
      if (mine && theirs) return false;
      if ((mine || theirs) && !sameBytes(bytes(), there.bytes())) return false;
      api.unlink();
      there.unlink();
      const from = mine || (!theirs && newest === window) ? api : there;
      const to = from === api ? there : api;
      api.adopt(w, false);
      there.adopt(window, true);
      await to.takeDocument(from, null, from.share());
      return true;
    },
  };

  // Before anything is done here, the other side is settled.
  for (const type of ["pointerdown", "keydown", "focus"]) {
    window.addEventListener(type, () => { const p = peer(); if (p) p.settle(); }, true);
  }
  window.__pdfTwin = api;
  return api;
}
