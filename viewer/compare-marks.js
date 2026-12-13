// compare-marks.js
//
// The viewer's half of Side by side's Compare (split-view.js): this PDF's
// text handed over as its text layers read it, and the differences that come
// back painted on the page.
//
// It reads the same invisible spans Find and text selection run on, so a
// scan that was recognized is compared like any other page, and a difference
// is a DOM Range painted with the CSS Custom Highlight API
// (::highlight(compare-removed) and the rest, in viewer.css) without touching
// the layer. A place in the text is a page number and an offset into that
// page's text as find.js's indexTextLayer joins it, which is what lets the
// marks be put back after the pages are rebuilt (a zoom, a rotation).
//
// The comparing itself is text-diff.js, run by the host over both viewers'
// answers: one viewer knows nothing of the other.

import { indexTextLayer, rawToPoint } from "./find.js";

const NAMES = { left: "compare-removed", right: "compare-added" };
const CURRENT = "compare-current";

export function createCompare({ pagesEl, scrollToPage, barsBottom = () => 0 }) {
  const supported = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";
  let marks = null;        // { side, changes: [{ spans, at }] }
  let current = -1;
  let ranges = [];         // per change: its Ranges on the pages as they stand
  let index = new Map();   // page → { layer, size, ...indexTextLayer }

  function ixOf(pn) {
    const w = pagesEl.querySelector(`.page-wrapper[data-page-number="${pn}"]`);
    const layer = w && w.querySelector(".textLayer");
    if (!layer) return null;
    const cached = index.get(pn);
    if (cached && cached.layer === layer && cached.size === layer.childNodes.length) return cached;
    const ix = { layer, size: layer.childNodes.length, ...indexTextLayer(layer) };
    index.set(pn, ix);
    return ix;
  }

  /** This PDF's pages for text-diff.js: [{ pn, raw, w, h, pieces }]. */
  function read() {
    index = new Map();
    const out = [];
    for (const w of pagesEl.querySelectorAll(":scope > .page-wrapper")) {
      const pn = Number(w.dataset.pageNumber);
      const ix = ixOf(pn);
      const box = w.getBoundingClientRect();
      const pieces = [];
      if (ix) {
        for (const n of ix.nodes) {
          const el = n.node.parentElement;
          const r = el ? el.getBoundingClientRect() : null;
          pieces.push({ s: n.start, e: n.end, x: r ? r.left - box.left : 0, y: r ? r.top - box.top : 0, w: r ? r.width : 0, h: r ? r.height : 0 });
        }
      }
      out.push({ pn, raw: ix ? ix.raw : "", w: box.width, h: box.height, pieces });
    }
    return out;
  }

  function rangeOf(span) {
    const ix = span && ixOf(span.pn);
    if (!ix || span.e <= span.s) return null;
    const a = rawToPoint(ix.nodes, span.s), b = rawToPoint(ix.nodes, span.e - 1);
    if (!a || !b) return null;
    const range = document.createRange();
    try { range.setStart(a.node, a.offset); range.setEnd(b.node, Math.min(b.node.data.length, b.offset + 1)); } catch { return null; }
    return range;
  }

  function build() {
    ranges = marks ? marks.changes.map((c) => (c.spans || []).map(rangeOf).filter(Boolean)) : [];
  }
  function draw() {
    if (!supported) return;
    for (const name of [...Object.values(NAMES), CURRENT]) CSS.highlights.delete(name);
    if (!marks) return;
    const all = ranges.flat();
    if (all.length) CSS.highlights.set(NAMES[marks.side] || NAMES.left, new Highlight(...all));
    const cur = ranges[current];
    if (cur && cur.length) {
      const h = new Highlight(...cur);
      h.priority = 1;
      CSS.highlights.set(CURRENT, h);
    }
  }

  /**
   * Paint one side's differences. `side` is "left" (what the other PDF
   * lacks) or "right" (what this one adds); `changes` is, per change, its
   * `spans` here ([{ pn, s, e }], none where this side has nothing of it) and
   * `at`, the word to stand on to see where it falls.
   */
  function paint(side, changes) {
    marks = { side: side === "right" ? "right" : "left", changes: changes || [] };
    current = -1;
    document.documentElement.dataset.compareSide = marks.side;
    build();
    draw();
  }

  /** Stand on change `i`: drawn in the stronger colour and brought on screen. */
  function show(i) {
    if (!marks || !marks.changes[i]) return false;
    current = i;
    draw();
    const mine = ranges[i] && ranges[i][0];
    const range = mine || rangeOf(marks.changes[i].at);
    const pn = (marks.changes[i].spans && marks.changes[i].spans[0] || marks.changes[i].at || {}).pn;
    const r = range ? range.getBoundingClientRect() : null;
    if (!r || (!r.width && !r.height)) { if (pn) scrollToPage(pn, { smooth: false }); return !!pn; }
    const topBar = Math.max(52 + 60, barsBottom() + 24);
    if (r.top < topBar || r.bottom > window.innerHeight - 90) {
      window.scrollBy({ top: r.top - window.innerHeight / 3, behavior: "instant" });
    }
    if (r.left < 0 || r.right > window.innerWidth) window.scrollBy({ left: r.left - window.innerWidth / 2, behavior: "instant" });
    return true;
  }

  function clear() {
    marks = null;
    current = -1;
    ranges = [];
    delete document.documentElement.dataset.compareSide;
    draw();
    if (supported) for (const name of [...Object.values(NAMES), CURRENT]) CSS.highlights.delete(name);
  }

  return {
    read,
    paint,
    show,
    clear,
    isOn: () => !!marks,
    /** The pages were rebuilt (zoom, rotation): the marks go back on the new layers. */
    pagesRebuilt() { index = new Map(); if (marks) { build(); draw(); } },
  };
}
