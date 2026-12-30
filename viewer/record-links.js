// record-links.js — a brief's record cites drawn as links over its pages, in
// the PDF viewer (viewer.js). Which cites there are, whether this PDF is a
// party's brief and where each one goes is the HOST's to say: the text
// reader's PDF mode, which knows the case folder (text-reader.js, "RECORD
// LINKS"; record-cites.js). The host puts `window.__pdfRecordHost` on the
// viewer's window:
//
//   read(pages)       [{ page, start, end, from, to, state, title, cite }],
//                     the links to draw, or [] where this PDF is not linked;
//                     `state` is "placed", "partial" (its PDF is known, the
//                     cited page was not found) or "open" (its PDF is not)
//   open(link, how)   the link followed: `how` "side", "window", or "" for
//                     the way the reader has chosen
//   menu(link)        the right-click menu's items (ui.js contextMenu)
//   linked()          whether this PDF's cites are linked
//   connect(text)     words selected on the page named as a record cite
//
// With no host (a PDF opened by itself) nothing is drawn.

import { contextMenu } from "./ui.js";

export function createRecordLinks({ documentPages, rectsForSpans }) {
  let refs = null; // the pages as last built, or null while they are not
  let waiting = false; // asked for while this viewer was hidden
  const host = () => window.__pdfRecordHost || null;

  function draw() {
    if (!refs) return;
    // Behind another PDF nothing can be measured: drawn when it is shown.
    waiting = !window.innerWidth || !document.documentElement.getClientRects().length;
    if (waiting) return;
    for (const r of refs) for (const a of r.linkLayerDiv.querySelectorAll("a.record-link")) a.remove();
    const h = host();
    if (!h) return;
    const pages = documentPages();
    let links = [];
    try { links = h.read(pages) || []; } catch (e) { console.warn("Record links:", e); return; }
    const byPage = new Map();
    for (const l of links) { if (!byPage.has(l.page)) byPage.set(l.page, []); byPage.get(l.page).push(l); }
    for (const r of refs) {
      const mine = byPage.get(r.pageNumber);
      const page = mine && pages.find((p) => p.pageNumber === r.pageNumber);
      if (!page) continue;
      // Every box measured before any is drawn: a write between two
      // measurements lays the page out again for each.
      const rects = rectsForSpans(page, mine, r.textLayerDiv, r.linkLayerDiv);
      mine.forEach((l, i) => { for (const box of rects[i]) r.linkLayerDiv.appendChild(overlay(l, box)); });
    }
  }
  function overlay(l, box) {
    const a = document.createElement("a");
    a.className = "citation-link record-link";
    a.dataset.kind = "record";
    a.dataset.state = l.state;
    a.title = l.title;
    // No address: it opens a file of the case folder, which only the host can
    // reach, and Shift+Space must not take it for a web link.
    a.setAttribute("role", "link");
    a.tabIndex = 0;
    a.draggable = false;
    Object.assign(a.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    const go = (how) => { const h = host(); if (h) h.open(l, how); };
    a.addEventListener("click", (e) => { e.preventDefault(); go(e.ctrlKey || e.metaKey || e.shiftKey ? "window" : ""); });
    a.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); }); // no scroll-anywhere cursor
    a.addEventListener("auxclick", (e) => { if (e.button === 1) { e.preventDefault(); go("window"); } });
    a.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(e.ctrlKey || e.metaKey || e.shiftKey ? "window" : ""); } });
    a.addEventListener("contextmenu", (e) => {
      const sel = window.getSelection();
      const h = host();
      if (!h || (sel && !sel.isCollapsed)) return; // words selected: the selection's own menu
      e.preventDefault();
      e.stopPropagation();
      contextMenu(e.clientX, e.clientY, h.menu(l));
    });
    return a;
  }
  return {
    /** The pages' text is in and their links laid: the record's go over them. */
    place(pageRefs) { refs = pageRefs; draw(); },
    /** The pages are being built again. */
    reset() { refs = null; },
    refresh: draw,
    /** The host has brought this viewer back on screen. */
    shown() { if (waiting) draw(); },
    canConnect() { try { return !!(refs && host() && host().linked()); } catch { return false; } },
    connect(text) { const h = host(); if (h) h.connect(text); },
  };
}
