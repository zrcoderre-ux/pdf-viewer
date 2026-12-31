// Viewer entry point. Renders the PDF with PDF.js, ingests text from every
// page into the citation linker, runs document-wide detection (so supra
// references can be resolved across pages), then places clickable overlays
// on each page's link layer.

// The hosted-page `chrome.*` shim must be installed before anything below reads
// chrome.storage; an import is evaluated before this module's own body.
import "./web-shim.js";
import * as pdfjsLib from "../pdfjs/build/pdf.mjs";
import {
  resetDocument,
  ingestPage,
  runDetection,
  placeLinksForPage,
  documentPages,
  rectsForSpans,
  getAuthorities,
  findAllCitations,
  hasCaseCitation,
} from "./citation-linker.js";
import { createToaPanel } from "./toa.js";
import {
  attachHighlightHandlers,
  setMarkupSink,
  markupSelection,
  selectionByPage,
  clearBoxSelPreview,
} from "./highlights.js";
import { buildEditedPdf, applyPagePlan, stampBates, stampHeaderFooter, stampWatermark, splitPdf, appendImagesAsPages, fillForm, inspectDocument, buildRedactedPdf } from "./pdf-edit.js";
import * as Annots from "./annotations.js";
import { hasComment, saysOf, saysMore, restOf, passageOf, joinPieces, commentsText } from "./comment-copy.js";
import { renamed, deleted, shownOutline, countUnder } from "./bookmark-edits.js";
import { quadBox } from "./annot-pdf.js";
import { findTextBlocks, fontStyleFromName } from "./pdf-text-edit.js";
import { hydrateIcons, setIcon, icon } from "./icons.js";
import { toggleMenu, closeMenus, contextMenu, toast, dialogOpen, menuIsOpen, promptDialog, openDialog } from "./ui.js";
import { documentKey } from "./ocr-store.js";
import { createFind, barsBottom } from "./find.js";
import { createCompare } from "./compare-marks.js";
import { createRecordLinks } from "./record-links.js";
import { segmentsOf, readPage, exhibitsOf, exhibitAt, pageNumbersOf } from "./exhibit-cites.js";
import { printDocument } from "./print.js";
import { createFeatures } from "./features.js";
import { pickSignature, pickImage } from "./signature.js";

// Built at the end of this module, once everything they reach is defined.
let RecordLinks = null;
let Find = null;
let Twin = null;          // this PDF open twice side by side: the other viewer of it (twin-view.js)
let Compare = null;       // Side by side's Compare, this viewer's half (compare-marks.js)
let pagesTextReady = false; // every page's text is in its layer (its own, or recognized)
let Features = null;
import { extractTitle, citationShortForm, extractPartVolume, appendPartVol } from "./footer-naming.js";
import {
  registerEntry,
  unregisterEntry,
  onCollisionUpdate,
  computeDisplayForThisTab,
} from "./disambiguation.js";
import {
  getOverride,
  setOverride,
  onOverrideChange,
  resolveNaming,
} from "./naming-override.js";
import {
  pageNeedsOcr,
  pageTextIsGarbled,
  invisibleTextGarbled,
  sparseText,
  pageIsScan,
  ocrPageToTextLayer,
  resetOcr,
  openOcrDocument,
  remapOcrPages,
  rememberOcrFor,
} from "./ocr.js";
import * as PK from "./pseudo-key.js";
import { parseXlsx } from "./xlsx-read.js";
import { keyLibrary, storeKey, fillKeySelect, keyIds } from "./key-library.js";
import * as RD from "./redact.js";
import { autoScroll } from "./autoscroll.js";
import { pageRotation } from "./rotation.js";
import { fontDocument, fontCanvas, renderPageOnto, pageOutputScale, watchPixelRatio } from "./pdf-fonts.js";
import { repairTextLayer } from "./text-layer.js";
import { fetchPdf } from "./web-pdf.js";
import { placePlainUrls } from "./plain-urls.js";
import { stashFile } from "./split-view.js";
import { createTwin } from "./twin-view.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL(
  "pdfjs/build/pdf.worker.mjs"
);

const params = new URLSearchParams(location.search);
const fileUrl = params.get("file");
// True when this document was opened from disk rather than read off the web:
// file:// in the extension, or a File handed to loadLocalFile by the app. Such
// a document is already named — the naming rules exist for PDFs read before
// download — so it keeps its filename (see keepSourceName) and it's editable.
// Set on the app's local-open path, hence `let`.
let isLocalDocument = /^file:/i.test(fileUrl || "");

const filenameEl  = document.getElementById("filename");
const statusEl    = document.getElementById("status");
const linkCountEl = document.getElementById("link-count");
const providerEl  = document.getElementById("provider");
const namingModeEl = document.getElementById("naming-mode");
const pagesEl     = document.getElementById("pages");
const zoomInEl    = document.getElementById("zoom-in");
const zoomOutEl   = document.getElementById("zoom-out");
const downloadEl  = document.getElementById("download");
const openOriginalEl = document.getElementById("open-original");
const ocrRunEl    = document.getElementById("ocr-run");
const saveEditsEl = document.getElementById("save-edits");
const combineEl   = document.getElementById("combine-pdfs");
const organizeEl  = document.getElementById("organize-pages");
const batesEl     = document.getElementById("bates-number");
const headerFooterEl = document.getElementById("headerfooter-btn");
const watermarkEl = document.getElementById("watermark-btn");
const splitEl     = document.getElementById("split-btn");
const imagesEl    = document.getElementById("images-btn");
// The tools panel's collapse toggle (now at the head of the top bar).
const toolsRailCollapseEl = document.getElementById("tools-rail-collapse");
const zoomLevelEl = document.getElementById("zoom-level");
const zoomPresetsEl = document.getElementById("zoom-presets");
const highlightToggleEl = document.getElementById("highlight-toggle");
const rectSelectToggleEl = document.getElementById("rect-select-toggle");
const cropSelectEl = document.getElementById("crop-select");
const cropBarEl    = document.getElementById("crop-bar");
const cropResetEl  = document.getElementById("crop-reset");
const cropDoneEl   = document.getElementById("crop-done");
const pageIndicatorEl  = document.getElementById("page-indicator");
const pageInputEl      = document.getElementById("page-input");
const pageTotalEl      = document.getElementById("page-total");
const redactToggleEl  = document.getElementById("redact-toggle");
const redactBarEl     = document.getElementById("redact-bar");
const findRedactEl    = document.getElementById("find-redact");
const redactMarkEl    = document.getElementById("redact-mark");
const redactKeyEl     = document.getElementById("redact-key");
const redactLoadKeyEl = document.getElementById("redact-load-key");
const redactKeyInputEl = document.getElementById("redact-key-input");
const redactScanEl    = document.getElementById("redact-scan");
const redactStateEl   = document.getElementById("redact-state");
const redactDpiEl     = document.getElementById("redact-dpi");
const redactClearEl   = document.getElementById("redact-clear");
const redactSaveEl    = document.getElementById("redact-save");
const redactDoneEl    = document.getElementById("redact-done");

let currentScale = 1.5;
let totalLinks = 0;
// pageNumber -> PDF page height in points; used to map screen highlight rects
// into PDF coordinates when saving an edited copy.
const pageHeightPtsByNum = new Map();
// …and the page's OWN box in user space ([x0 y0 x1 y1] as the PDF states it),
// which is what a redaction box is clamped to. Not the same thing as the size
// above: that is the size the page is DISPLAYED at, and a page carrying
// /Rotate 90 is displayed 792 wide while still being 612 wide in the
// coordinates a stored box lives in.
const pageUserBoxByNum = new Map();
// pageNumber -> the display viewport the page was last rendered with. Highlight
// geometry converts through it rather than through scale alone, because a
// rotated page's layer pixels no longer line up with PDF points axis-for-axis.
const pageViewportByNum = new Map();
let pdfDoc = null;
let provider = "lexis";
let citationRepo = {};
// Shared Table of Authorities panel (off when the user disables it in Options).
const toaPanel = createToaPanel({
  providerLabel: (p) => (p === "westlaw" ? "Westlaw" : "Lexis+"),
  // Sit just below the fixed toolbar (claude.ai keeps the default top).
  top: "calc(var(--toolbar-height, 48px) + 8px)",
  // The heading and file name of the list the panel copies or saves.
  title: () => document.title.replace(/ — PDF Viewer$/, ""),
});
// The Options page's exception list — the sites that never get citation links —
// governs this viewer too, through the URL the PDF was served from. A site on
// that list is a site the reader has said not to link on, and the Table of
// Authorities is nothing but a list of those links: a document served by an
// excepted site therefore gets neither. Loaded as a classic script from
// viewer.html, so the matcher here is the same one the background worker, the
// Options page, and the web content script use.
const SiteRules = window.CitationSiteRules || null;
let linkingSuppressed = false;   // this PDF came from an excepted site
let toaOptionOn = false;         // the Options checkbox, on its own
// The panel is shown only when the option is on AND linking is allowed here.
const applyToaEnabled = () => {
  toaPanel.setEnabled(toaOptionOn && !linkingSuppressed);
  document.getElementById("toa-item")?.setAttribute("aria-checked", String(toaOptionOn));
};
// The More menu's Table of Authorities item: the same switch as the Options
// page's checkbox, for the app, which has no Options page. Applied here as
// well as stored, since not every host answers storage.onChanged.
function toggleToa() {
  toaOptionOn = !toaOptionOn;
  chrome.storage.sync.set({ toaEnabledPdf: toaOptionOn });
  applyToaEnabled();
  if (linkingSuppressed) { if (toaOptionOn) toast("Citation links are off for this document's site, so there is no table to show."); return; }
  if (toaOptionOn && pdfDoc) toaPanel.render(getAuthorities(citationRepo, provider), provider);
}
// OCR runs on scanned pages only when enabled. Default is manual (the toolbar
// "OCR" button); the auto-OCR option flips the default to on.
let ocrEnabled = false;
let ocrFailureShown = false;        // one "could not be recognized" toast per document
let ocrFailedPages = 0;             // pages the recognizer could not read, this document
let ocrAsked = false;               // Recognize text was clicked and its outcome is not yet said
let ocrOutcome = "";                // what OCR last did on this document, in a sentence
let scanHintShown = false;          // one "this page is a scan" toast per document
const ocrProgressEl = document.getElementById("ocr-progress");
let ocrProgressOwner = null;        // the render showing the OCR progress chip
// Raw bytes of the loaded PDF, stashed during loadAndRender so the Download
// button doesn't have to re-fetch from the server. eCMS-style URLs are slow
// and sometimes single-use; the second fetch failing was the source of the
// occasional "Failed to fetch" alert from the Download handler.
let pdfBytes = null;
// AbortController for the in-flight renderAllPages loop. The Download handler
// aborts before saving so PDF.js stops chewing through pages the user is no
// longer waiting on. Checking signal.aborted between pages is enough — we
// don't try to interrupt mid-page (one getPage/render is already in flight).
let renderAbort = null;
// Promise that resolves once renderAllPages has had a chance to extract the
// footer-derived title (after pages 1–2). The Download handler awaits this
// so a click during early rendering still gets the smart filename. Resolves
// whether or not a title was actually found — caller falls back gracefully.
let footerTitleResolved = null;
let _resolveFooterTitle = null;
// Rectangle-select tool: when on, a left-drag sweeps a marquee box instead of
// a flowing text selection. Alt+drag does the same regardless of this toggle.
let rectSelectMode = false;
// Selectable-text region (the crop tool): {left,right,top,bottom} as fractions
// of the page [0,1], or null for the whole page. Persisted across documents.
let selectionRegion = null;
let cropMode = false;
// Random id for this document's PDF-history entry, so the session can update
// its final name later without storing (or keying on) the document URL.
let currentHistoryId = null;
// Filename resolved from the server's Content-Disposition header, if any.
// This wins over any URL-derived guess (e-court URLs like
// "/PublicCaseAccess/CaseDocument?docId=123" don't carry a usable name).
let serverFilename = null;

// True once the user has manually edited the filename via the toolbar's
// click-to-rename affordance. Suppresses programmatic overwrites from later
// footer extraction or Content-Disposition reads — once you've named it,
// it stays named. Reset on each new PDF load.
let userOverrodeName = false;

// User preference for filename source. Two layers:
//   globalNamingMode  — the user's default, set in popup/options page.
//                       Lives in chrome.storage.sync.
//   perDocOverride    — per-document override, set via the toolbar
//                       dropdown. Keyed by file URL in chrome.storage.session.
//                       Survives a tab reload, dies when Chrome closes.
//   namingMode        — effective mode, derived as perDocOverride ?? the
//                       default for this document ("source" for one opened
//                       from disk, otherwise globalNamingMode). This is what
//                       all the rendering logic reads.
// When the user has not set a per-doc override, the toolbar mirrors the
// global; setting one in the toolbar is what creates the override — and, for
// a document opened from disk, is what lets the naming rules touch its name
// at all.
let globalNamingMode = "source";
let perDocOverride = null;
let namingMode = "source";
// True while the document's own filename must be shown exactly as it is — the
// case for a PDF opened from disk, until the user picks a mode for it in the
// toolbar dropdown. See resolveNaming in naming-override.js for the reasoning.
let keepSourceNameAsIs = isLocalDocument;

// Recompute the effective mode / suppression and report whether either
// changed. Called from anywhere a layer above might have updated.
function resolveEffectiveNamingMode() {
  const { mode, keepSourceName } = resolveNaming({
    isLocalDocument,
    perDocOverride,
    globalNamingMode,
  });
  if (mode === namingMode && keepSourceName === keepSourceNameAsIs) return false;
  namingMode = mode;
  keepSourceNameAsIs = keepSourceName;
  // Whether the raw filename gets run through the naming rules just changed,
  // so the cached source name has to be derived again.
  if (sourceRawName) sourceDisplayName = computeSourceDisplay(sourceRawName);
  return true;
}

// Footer extraction is run regardless of namingMode (so flipping the
// toggle is instant, no re-render needed). Cached here:
//   { displayName, canonical, target, party } | null
// Populated by tryResolveFooterTitle when pages 1-2 are done. Consumed
// by applyNamingMode and the cross-tab collision listener.
let footerExtraction = null;

// Source-derived display name (URL-based or Content-Disposition). Cached
// so we can switch back to it when namingMode flips from "footer" to
// "source" without re-running anything.
let sourceDisplayName = "";
// Raw source filename (extension stripped), kept so the source name can be
// recomputed when the "apply naming rules to source" option toggles.
let sourceRawName = "";
// When true, the source filename is run through the same name-altering rules
// as footer titles; when false (default), the raw source name is shown as-is.
let alterSource = false;
// True when the last computeSourceDisplay recognized a document *type* from the
// source filename (via the footer/type engine). Lets applyNamingMode treat a
// typed source name as a strong signal for the "best of both" fallback.
let sourceHasType = false;

// Derive the source display name from the raw filename, honoring alterSource.
// With alterSource on, first try the smart type engine (recognizes Decl. /
// Motion / Opposition / Demurrer / etc. from the filename itself); fall back to
// the general title cleanup for anything it doesn't classify.
function computeSourceDisplay(rawNoExt) {
  sourceHasType = false;
  if (!rawNoExt) return "PDF";
  // Opened from disk → show the filename it already has, untouched.
  if (keepSourceNameAsIs) return rawNoExt;
  if (alterSource) {
    const parsed = extractTitle(rawNoExt.replace(/[_]+/g, " "));
    if (parsed.canonical) {
      sourceHasType = true;
      return parsed.canonical;
    }
    return simplifyName(rawNoExt) || rawNoExt || "PDF";
  }
  return rawNoExt || "PDF";
}

// Best-effort filename derived purely from the URL. Used as fallback only.
//
// E-court URLs vary wildly — sometimes the real .pdf filename is the last
// path segment ("/.../Britton_Decl.pdf"), sometimes it's hidden in a query
// param ("?file=Britton_Decl.pdf&id=123"), and sometimes the path ends in a
// generic route ("/PublicCaseAccess/CaseDocument") with the docId in the
// query. We try, in order:
//   1. A .pdf-looking token anywhere in the path or query string.
//   2. The last non-empty path segment (even without an extension), as long
//      as it doesn't look like a server-side script name (.aspx/.php/.jsp).
//   3. Empty string — caller falls back to "document".
function filenameFromUrl(url) {
  if (!url) return "";
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return decodeURIComponent(url.split("/").pop().split("?")[0] || "");
  }

  // 1. Scan path AND every query-string value for a .pdf-looking token.
  //    A token is a run of non-/?&= characters ending in .pdf (case-insens).
  const haystacks = [parsed.pathname];
  for (const [, v] of parsed.searchParams) haystacks.push(v);
  const pdfRe = /([^\/\\?&=#]+\.pdf)(?:[?#]|$)/i;
  for (const h of haystacks) {
    let decoded;
    try { decoded = decodeURIComponent(h); } catch { decoded = h; }
    const m = pdfRe.exec(decoded);
    if (m) return m[1];
  }

  // 2. Last non-empty path segment, even without an extension. Skip
  //    obvious server-side script names — those won't make a good filename
  //    and the user would rather see "document" than "CaseDocument.aspx".
  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length) {
    let last;
    try { last = decodeURIComponent(segments[segments.length - 1]); }
    catch { last = segments[segments.length - 1]; }
    if (last && !/\.(aspx|asp|php|jsp|do|cgi|html?)$/i.test(last)) {
      return last;
    }
  }

  return "";
}

// Parse a filename out of a Content-Disposition header value. Handles both
// the modern RFC 5987 `filename*=UTF-8''...` form and the legacy
// `filename="..."` form. Returns "" if nothing usable is found.
function filenameFromContentDisposition(headerValue) {
  if (!headerValue) return "";
  // RFC 5987 extended form takes priority — it's how non-ASCII names are sent.
  const ext = /filename\*\s*=\s*([^;]+)/i.exec(headerValue);
  if (ext) {
    let v = ext[1].trim();
    // Format: charset'language'percent-encoded-value
    const m = /^([^']*)'[^']*'(.*)$/.exec(v);
    if (m) {
      try {
        return decodeURIComponent(m[2].replace(/^"|"$/g, ""));
      } catch {
        return m[2].replace(/^"|"$/g, "");
      }
    }
    return v.replace(/^"|"$/g, "");
  }
  const basic = /filename\s*=\s*("([^"]*)"|([^;]+))/i.exec(headerValue);
  if (basic) {
    return (basic[2] || basic[3] || "").trim();
  }
  return "";
}

// Strip anything that would make a filename invalid on Windows/macOS, and
// make sure it ends in .pdf.
function sanitizePdfFilename(name) {
  if (!name) return "document.pdf";
  let n = name.replace(/[\\/:*?"<>|\r\n]+/g, "_").trim();
  if (!/\.pdf$/i.test(n)) n += ".pdf";
  return n;
}

// --- Footer title extraction --------------------------------------------
//
// California court filings (and most court filings generally) repeat the
// document title in a running footer on every page — e.g.
//     REPLY TO PLAINTIFF'S SEPARATE STATEMENT OF GENUINE DISPUTES
// This is gold for filename recovery when the URL and Content-Disposition
// header are both useless (e-court does this a lot). We extract it by:
//
//   1. Looking at the bottom ~15% of pages 1 and 2.
//   2. Grouping text items into visual lines by y-coordinate.
//   3. Keeping lines that are mostly UPPERCASE and reasonably long.
//   4. Picking the line that appears in BOTH pages' footer regions (the
//      running footer), or — failing that — the longest uppercase line on
//      page 1's footer.
//
// We deliberately ignore page numbers, attorney block info, and bates
// stamps because they're either short, mixed case, or vary page-to-page.

// Group PDF.js text items into lines by their y position. Returns an
// array of {y, text} sorted top-to-bottom in PDF coordinates (smaller y
// = bottom of page in PDF.js item transform).
function groupItemsIntoLines(items) {
  // PDF.js item.transform is [a, b, c, d, e, f] where (e, f) is position.
  // We bin items by f (y) within a small tolerance. Items with empty/
  // whitespace-only text are skipped.
  const rows = [];
  const tol = 2; // pixels of vertical tolerance for "same line"
  for (const it of items) {
    const t = (it.str || "").trim();
    if (!t) continue;
    const y = it.transform ? it.transform[5] : 0;
    const x = it.transform ? it.transform[4] : 0;
    let row = rows.find(r => Math.abs(r.y - y) <= tol);
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ x, text: it.str });
  }
  // Within each row, sort items left-to-right and join. We avoid inserting
  // a space when the next item starts with punctuation that "hugs" the
  // preceding word (apostrophes, commas, periods) — court PDFs commonly
  // emit "Plaintiff" and "'s" as separate text items.
  return rows.map(r => {
    r.items.sort((a, b) => a.x - b.x);
    let text = "";
    let lastEnd = -Infinity;
    for (const it of r.items) {
      const t = it.text;
      const startsWithHugger = /^['’,.;:!?)]/.test(t);
      const endsWithOpener = /[(\[]$/.test(text);
      if (text && it.x - lastEnd > 5 && !startsWithHugger && !endsWithOpener) {
        text += " ";
      }
      text += t;
      lastEnd = it.x + (t.length * 4); // rough; only used for spacing
    }
    return { y: r.y, text: text.replace(/\s+/g, " ").trim() };
  }).filter(r => r.text);
}

// Return the lines that fall within the bottom `bottomFrac` of the page,
// in normalized form suitable for comparison.
function footerLines(textContent, viewport, bottomFrac = 0.18) {
  const pageHeight = viewport ? viewport.height : 0;
  if (!pageHeight) return [];
  // PDF.js text item y is in PDF coordinates: (0,0) is bottom-left, so
  // "footer" means SMALL y values. The viewport height in user-space units
  // matches the coordinate system of item.transform[5] when no scale is
  // applied to getTextContent (which is the default).
  const cutoff = pageHeight * bottomFrac;
  const all = groupItemsIntoLines(textContent.items || []);
  return all.filter(r => r.y < cutoff);
}

// A California pleading's caption box (page 1) prints the document's real title
// in the right column, next to the party block. The footer running-title can
// disagree with it (e.g. a declaration in support of an opposition often shows
// only "OPPOSITION …" in the footer), so we read the caption separately.
// A line is caption *metadata* (judge, hearing, case number, filed dates) — not
// the title — if it starts with one of these; caption-box borders/numbers are
// junk to skip.
const CAPTION_META = /^(?:case\s+no|hon\b|honorable|dept\b|department|judge\b|hearing\b|trial\b|time\b|date\b|res\.?\s*id|reservation|assigned|electronically|exempt|reserved|action\s+filed|[a-z.]{2,}\s+filed\b)/i;
const CAPTION_JUNK = /^[\d)(.,\s|:_-]+$/;
function captionTitle(textContent, viewport) {
  const items = textContent && textContent.items;
  if (!items || !viewport) return "";
  const W = viewport.width, H = viewport.height;
  if (!W || !H) return "";
  // Right column, upper-middle of the page (where the caption title sits).
  const right = items.filter((i) =>
    i.str && i.str.trim() &&
    i.transform[4] > W * 0.47 && i.transform[5] > H * 0.30 && i.transform[5] < H * 0.93);
  if (!right.length) return "";
  const byY = new Map();
  for (const it of right) {
    const y = Math.round(it.transform[5]);
    if (!byY.has(y)) byY.set(y, []);
    byY.get(y).push(it);
  }
  const ys = [...byY.keys()].sort((a, b) => b - a); // top → bottom
  const lines = ys
    .map((y) => byY.get(y).sort((a, b) => a.transform[4] - b.transform[4])
      .map((i) => i.str).join(" ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // The caption title sits BELOW the case number (which sits below any court-
  // header fragment — "…CALIFORNIA", "…ANGELES" — that spilled into the right
  // column). Anchor on the "Case No." line when present; otherwise just skip
  // leading metadata/junk from the top.
  let start = 0;
  const caseIdx = lines.findIndex((l) => /^case\s+no/i.test(l));
  if (caseIdx >= 0) start = caseIdx + 1;
  const title = [];
  for (let i = start; i < lines.length; i++) {
    const l = lines[i];
    if (CAPTION_JUNK.test(l)) continue;                     // box borders / stray numbers
    if (CAPTION_META.test(l)) { if (title.length) break; else continue; } // metadata: skip lead-in, stop after title
    title.push(l);
  }
  return title.join(" ").replace(/\s+/g, " ").trim();
}

// The user's rule: if "Declaration" precedes "Motion" in the caption title, the
// document IS a declaration (in support of whatever it follows), regardless of
// the footer or source name. Generalized so a *trailing* supporting declaration
// (e.g. a demurrer's "…; Declaration of Elsa Larsen") doesn't misfire: the
// caption's FIRST document-type word must be "declaration".
function captionSaysDeclaration(text) {
  if (!text) return false;
  const m = text.search(/\b(?:declaration|motion|opposition|demurrer|reply|petition|complaint|memorandum|notice|objection|request|order|stipulation|answer|brief|application)\b/i);
  if (m < 0) return false;
  return /^declaration\b/i.test(text.slice(m));
}

// The user's rule: a caption that LEADS with "Notice of …" in a short document
// (< 4 pages) is just the procedural notice, not the underlying motion/etc.
// Returns the notice name ("Notice of Motion", "Notice of Hearing", …) or null.
// Leading-only (first document-type word is "notice") so an opposition that
// merely mentions "notice of motion" isn't misread as a notice.
const CAP_TITLE_WORD = /\b(?:declaration|motion|opposition|demurrer|reply|petition|complaint|memorandum|notice|objection|request|order|stipulation|answer|brief|application)\b/i;
const NOTICE_TC_CONNECTORS = new Set(["a","an","the","and","or","of","to","for","in","on","at","by","re"]);
function captionNoticeName(text) {
  if (!text) return null;
  const m = text.search(CAP_TITLE_WORD);
  if (m < 0) return null;
  const head = text.slice(m);
  const nm = head.match(/^notice\s+of\s+([a-z][a-z\s'.]*?)(?=\s+(?:and|to|for|on|upon|re|regarding|that|pursuant)\b|[;,()]|$)/i);
  if (!nm) return null;
  const phrase = nm[1].trim().split(/\s+/).map((w, i) => {
    const l = w.toLowerCase();
    return i > 0 && NOTICE_TC_CONNECTORS.has(l) ? l : (l ? l[0].toUpperCase() + l.slice(1) : "");
  }).join(" ");
  return phrase ? `Notice of ${phrase}` : null;
}

// A line is a plausible title if it's mostly uppercase letters, has a
// reasonable length, and doesn't look like a page number or attorney info.
function looksLikeTitle(text) {
  if (!text) return false;
  const t = text.trim();
  if (t.length < 12 || t.length > 200) return false;
  // Reject lines that are mostly digits/punctuation (page numbers, dates).
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters.length < 8) return false;
  // Reject lines with more than two lowercase letters in a row — running
  // footers in court filings are written in caps. ("Plaintiff's" has one
  // lowercase 's', which is fine; "Page 3 of 7" has many.)
  const lowerRuns = t.match(/[a-z]{3,}/g);
  if (lowerRuns && lowerRuns.length > 0) return false;
  // Reject obvious page-number patterns.
  if (/^\s*(page\s+)?\d+\s*(of\s+\d+)?\s*$/i.test(t)) return false;
  return true;
}

// Normalize a line for cross-page comparison. We strip whitespace entirely
// (so "PLAINTIFF 'S" matches "PLAINTIFF'S"), drop trailing page-number
// suffixes, and uppercase. Aggressive normalization is fine because we
// only use this for matching, not display.
function normalizeLine(text) {
  return text
    .replace(/\s*[-–—]?\s*page\s+\d+(\s+of\s+\d+)?\s*$/i, "")
    .replace(/\s+/g, "")
    .toUpperCase();
}

// Pick the best title from page 1's footer, optionally cross-checked
// against page 2's footer for a running-footer match. Returns "" if
// nothing plausible is found.
//
// Multi-line footer support: court filings sometimes wrap the document
// title across two or three lines in the footer ("DECLARATION OF
// DANIEL FISHER ... IN" / "SUPPORT OF PLAINTIFF'S OPPOSITION ..."). We
// detect adjacent title-candidate lines by their vertical proximity and
// concatenate them in reading order before returning. Without this, the
// rule engine sees only the first line and mis-classifies multi-line
// titles (e.g. a declaration ISO opposition gets classified as bare
// "Decl." because the "IN SUPPORT OF" clause is on the next line).
function chooseTitleFromFooters(page1Lines, page2Lines) {
  if (page1Lines.length === 0) return "";
  // Two-stage filtering:
  //   1. PERMISSIVE per-line filter: drop obvious junk (page numbers,
  //      lines with long lowercase runs that mark attorney/address text)
  //      but keep short or borderline lines that might be a continuation
  //      of a wrapped title on the next line.
  //   2. Group adjacent lines into multi-line title candidates.
  //   3. STRICT per-group filter: only keep groups that look like a
  //      whole title (proper length, mostly letters, etc).
  //
  // Filtering only with the strict predicate before grouping was the old
  // behavior; it dropped the second line of wrapped titles when that line
  // independently failed the heuristic (e.g. "SUPPORT OF PLAINTIFF'S
  // OPPOSITION..." can in some PDFs be split across more than one item).
  const permissive = page1Lines.filter(l => couldBeTitleLine(l.text));
  const grouped = groupAdjacentTitleLines(permissive);
  const cands1 = grouped.filter(g => looksLikeTitle(g.text));
  if (cands1.length === 0) return "";
  // Build a normalized array from page 2 for matching. We use containment
  // (substring either way) so that minor variations between pages — extra
  // case caption text, a page-number tail, soft hyphenation — don't break
  // the match.
  const page2Norms = (page2Lines || []).map(l => normalizeLine(l.text));
  function isRunning(line) {
    const n = normalizeLine(line.text);
    if (n.length < 12) return false;
    return page2Norms.some(p2 => p2.includes(n) || n.includes(p2));
  }
  const matched = cands1
    .filter(isRunning)
    .sort((a, b) => b.text.length - a.text.length);
  if (matched.length) return matched[0].text;
  // Fallback: longest plausible (grouped) title on page 1's footer alone.
  cands1.sort((a, b) => b.text.length - a.text.length);
  return cands1[0].text;
}

// Permissive per-line predicate. Lets through anything that could be a
// fragment of a wrapped title — even short fragments that look like
// "IN" or "SUPPORT OF" by themselves. Used BEFORE grouping, where the
// goal is to keep title pieces together; the strict `looksLikeTitle`
// check runs on the assembled group instead.
//
// Reject only obvious non-titles:
//   - Empty / very short non-letter lines (page numbers, dates).
//   - Lines with prose-shaped lowercase runs ≥ 4 chars (attorney text,
//     address blocks, narrative). Court-filing titles are all-caps;
//     the only common lowercase in them is "'s" possessives.
function couldBeTitleLine(text) {
  if (!text) return false;
  const t = text.trim();
  if (!t) return false;
  // Need at least 2 letters somewhere.
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters.length < 2) return false;
  // Long lowercase runs disqualify (4+ chars = real word in prose).
  if (/[a-z]{4,}/.test(t)) return false;
  // Pure page-number / date lines.
  if (/^\s*(page\s+)?\d+\s*(of\s+\d+)?\s*$/i.test(t)) return false;
  return true;
}

// Group title-candidate lines that appear vertically adjacent in the
// footer band into multi-line title strings. Returns an array of
// { y, text } objects, where text may be a space-joined combination
// of multiple adjacent lines.
//
// Input lines come in arbitrary order from the line-extraction step.
// We sort by y descending (top-of-band first, since PDF y grows upward)
// and walk the sorted list, accumulating runs of lines whose y-gap is
// less than `maxGap` PDF units — that gap threshold is a multiple of
// typical line height for 10–12pt text.
//
// "Adjacent" here means visually close, not strictly consecutive in the
// page's text-item order. Two title lines from different footers (e.g.
// a page-number line between them) would not be grouped because they'd
// have a larger gap or would fail the looksLikeTitle filter and be
// excluded upstream.
function groupAdjacentTitleLines(lines) {
  if (lines.length === 0) return [];
  const maxGap = 20; // PDF units — ~1.5x line height at 12pt
  const sorted = [...lines].sort((a, b) => b.y - a.y); // top→bottom
  const groups = [];
  let cur = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curLine = sorted[i];
    const gap = prev.y - curLine.y; // positive because sorted desc
    if (gap >= 0 && gap <= maxGap) {
      cur.push(curLine);
    } else {
      groups.push(cur);
      cur = [curLine];
    }
  }
  groups.push(cur);
  return groups.map(g => ({
    y: g[0].y, // y of top line — used for sorting if needed
    text: g.map(l => l.text).join(" ").replace(/\s+/g, " ").trim(),
  }));
}

// ========== PDF Name Simplifier Logic (from pdf-renamer extension) ==========

// Words that stay lowercase (unless first, last, or after a break)
const LOWERCASE_WORDS = new Set([
  // Articles
  'a', 'an', 'the',
  // Coordinating conjunctions (FANBOYS)
  'for', 'and', 'nor', 'but', 'or', 'yet', 'so',
  // Prepositions of 4 letters or fewer
  'as', 'at', 'by', 'from', 'in', 'into', 'like', 'near', 'of', 'off',
  'on', 'onto', 'out', 'over', 'past', 'per', 'plus', 'than', 'thru',
  'till', 'to', 'up', 'upon', 'via', 'with', 'amid', 'anti', 're'
]);

// Protected acronyms — always rendered in their canonical form regardless
// of position. These are TRUE ACRONYMS / INITIALISMS whose canonical form
// is all-caps (each letter stands for a word, or the form is conventionally
// styled in caps).
const PROTECTED_ACRONYMS = new Map([
  ['fac',  'FAC'],  ['sac', 'SAC'],   ['tac',  'TAC'],  ['ceqa', 'CEQA'],
  ['cd',   'CD'],   ['ceo', 'CEO'],   ['iied', 'IIED'], ['llc',  'LLC'],
  ['llp',  'LLP'],  ['lp',  'LP'],    ['lllp', 'LLLP'], ['pc',   'PC'],
  ['gp',   'GP'],   ['feha','FEHA'],  ['iso',  'ISO'],  ['msj',  'MSJ'],
]);

// Graphical abbreviations whose canonical form is NOT all-caps — e.g. "Inc."
// is short for "Incorporated", not an initialism. These take their canonical
// form by default, BUT if the surrounding input is overall mixed-case and the
// user wrote the token in all-caps, we honor that intent and keep all-caps.
// (If the whole input is all-caps, all-caps carries no information, so we
// still emit canonical.)
const PROTECTED_ABBREVIATIONS = new Map([
  ['inc', 'Inc.'],
  ['mts', 'MtS'],
]);

// Statute-code DOTTED forms (Bluebook / CSM long-form-ish). These are
// contraction-style abbreviations like Inc. — each one truncates a single
// English word, not an initialism. They appear as part of phrases like
// "Civ. Code", "Code Civ. Proc.", "Bus. & Prof. Code", "Pen. Code § 273.5".
//
// Behavior parallels PROTECTED_ABBREVIATIONS: render canonical mixed-case
// by default, BUT if the surrounding input is mixed-case and the user wrote
// the token in all-caps, honor that intent.
//
// Match condition: the bare token (period stripped) must be in this map
// AND the original token must have ended with a period in the raw input.
// The trailing period is the signal that this is the contraction form
// rather than the all-caps initialism form (CCP, BPC, CIV-as-standalone).
const STATUTE_CODE_DOTTED_FORMS = new Map([
  ['civ',      'Civ.'],
  ['pen',      'Pen.'],
  ['evid',     'Evid.'],
  ['bus',      'Bus.'],
  ['prof',     'Prof.'],
  ['fam',      'Fam.'],
  ['gov',      'Gov.'],
  ['govt',     'Govt.'],
  ['saf',      'Saf.'],
  ['lab',      'Lab.'],
  ['prob',     'Prob.'],
  ['veh',      'Veh.'],
  ['welf',     'Welf.'],
  ['inst',     'Inst.'],
  ['corp',     'Corp.'],
  ['ins',      'Ins.'],
  ['rev',      'Rev.'],
  ['tax',      'Tax.'],
  ['educ',     'Educ.'],
  ['elec',     'Elec.'],
  ['fin',      'Fin.'],
  ['agric',    'Agric.'],
  ['agr',      'Agr.'],
  ['harb',     'Harb.'],
  ['nav',      'Nav.'],
  ['mil',      'Mil.'],
  ['vet',      'Vet.'],
  ['cont',     'Cont.'],
  ['contract', 'Contract.'],
  ['res',      'Res.'],
  ['util',     'Util.'],
  ['sts',      'Sts.'],
  ['hy',       'Hy.'],
  ['unemp',    'Unemp.'],
  ['wat',      'Wat.'],
  ['com',      'Com.'],
  ['proc',     'Proc.'],   // for "Code Civ. Proc."
]);

// Returns true if the raw input contains both meaningful upper and lower
// case letters — i.e. it's not "ALL CAPS" or "all lowercase" overall.
// Used to decide whether the user typing a single token in all-caps within
// a title carries intent (mixed-case context: yes) or is just the ambient
// style (all-caps context: no).
function isMixedCase(raw) {
  if (!raw) return false;
  const hasUpper = /[A-Z]/.test(raw);
  const hasLower = /[a-z]/.test(raw);
  return hasUpper && hasLower;
}

// Returns true if `bare` (already stripped of surrounding punctuation) was
// written entirely in uppercase letters in the raw input. Looks the word up
// via rawCasingMap (entries are objects with .original and .hadTrailingPeriod).
function wasOriginallyAllCaps(bare, rawCasingMap) {
  if (!rawCasingMap) return false;
  const entry = rawCasingMap.get(bare.toLowerCase());
  if (!entry) return false;
  const original = entry.original;
  return /^[^a-z]*$/.test(original) && /[A-Z]/.test(original);
}

// Returns true if `bare` was followed by a period in the raw input. Used by
// the dotted-statute-code rule, which fires only on the contraction form
// (Civ. Code) and not the bare initialism (CIV used standalone). The
// pipeline's pre-cleanup strips trailing periods from the whole string, so
// toTitleCase can't see the period directly — we stash this fact in the
// raw casing map at parse time.
function hadTrailingPeriodInRaw(bare, rawCasingMap) {
  if (!rawCasingMap) return false;
  const entry = rawCasingMap.get(bare.toLowerCase());
  return entry ? entry.hadTrailingPeriod : false;
}

// Returns true if a token looks like a dotted acronym: L.A., U.S.A., F.E.H.A.
function isDottedAcronym(tok) {
  if (tok.length < 2) return false;
  for (let i = 0; i < tok.length; i++) {
    if (i % 2 === 0) { if (!/[a-zA-Z]/.test(tok[i])) return false; }
    else             { if (tok[i] !== '.') return false; }
  }
  return true;
}

// Statute-code abbreviations from code-tables.js. Pulled in so a token like
// "BPC" or "CCP" inside a title is recognized as an acronym even when it's
// not in PROTECTED_ACRONYMS. This list is authoritative for legal codes.
const STATUTE_CODE_ACRONYMS = new Set([
  'bpc', 'com', 'civ', 'ccp', 'corp', 'edc', 'elec', 'evid', 'fam', 'fin',
  'fgc', 'fac', 'gov', 'hnc', 'hsc', 'ins', 'lab', 'mvc', 'pen', 'prob',
  'pcc', 'prc', 'puc', 'rtc', 'shc', 'uic', 'veh', 'wat', 'wic',
]);

// Doubled-letter pairs that DON'T signal an acronym in short words because
// they appear in common English words: "all"/"ill", "see"/"fee", "off"/"puff",
// "too", "add"/"odd", "egg", "ass"/"miss". We treat any other doubled letter
// in a short (≤5) token as an acronym signal — AA, BB, HH, JJ, KK, MM, NN,
// PP, RR, TT, VV, WW, XX, ZZ, plus CC, II, UU which are vanishingly rare in
// short English words. (Note: TT could appear in "putt"/"butt"/"matt" but
// those are uncommon enough that flagging them in a legal-doc title is
// acceptable; if it becomes an issue, add 'tt' here.)
const COMMON_ENGLISH_DOUBLES = new Set(['oo', 'ee', 'll', 'ss', 'dd', 'gg', 'ff']);

// Heuristic acronym detector — returns true if the token looks like an
// acronym based on its letter shape alone (i.e. without needing to see how
// it was capitalized in the input). Operates on the bare letters only;
// caller has already stripped surrounding punctuation.
//
// `wasAllCapsInRaw` is an optional flag: true when the token appeared in
// all-caps in the original input. Used by tier 4 (doubled-letter rule),
// which is too noisy on its own but solid when paired with positive
// all-caps evidence.
//
// Intentionally conservative: every rule here is one where the false-
// positive rate against ordinary English words is near zero. Order matters
// only for explanatory purposes; any hit returns true.
function looksLikeAcronymByShape(bare, wasAllCapsInRaw = false) {
  if (!bare || bare.length < 2) return false;
  const lower = bare.toLowerCase();

  // Tier 1: known statute-code acronym. Zero false positives by definition.
  if (STATUTE_CODE_ACRONYMS.has(lower)) return true;

  // Tier 2: short all-consonant token (≤5 letters, no a/e/i/o/u/y).
  // English words need vowels — this catches MSJ, MTS, BPC, MTD, PLF, etc.
  // "y" is counted as a vowel here so "TRY", "DRY", "WHY", "SKY", "FLY"
  // are excluded.
  if (bare.length <= 5 && /^[bcdfghjklmnpqrstvwxz]+$/i.test(bare)) {
    return true;
  }

  // Tier 3: mixed-case shape like MtS, PhD, McD, IoT — an uppercase letter,
  // one or two lowercase letters, then more uppercase. Essentially never
  // a real English word. Requires at least one uppercase on each side of
  // the lowercase island.
  if (/^[A-Z]+[a-z]{1,2}[A-Z]+$/.test(bare)) return true;

  // Tier 4: short token (≤5 letters) containing a doubled letter that
  // isn't one of the common English doublers — AND the user wrote it in
  // all-caps. The doubled-letter signal alone is too noisy: short common
  // English words are full of doubled rare letters ("apple", "happy",
  // "funny", "kitty", "dizzy", "hurry"). Pairing it with all-caps writing
  // gives positive evidence the user meant it as an acronym (e.g. "AAA",
  // "NAACP", "AAPL"). Without all-caps evidence we'd corrupt every
  // "Apple" in a title to "APPLE".
  if (wasAllCapsInRaw && bare.length <= 5) {
    for (let i = 0; i < bare.length - 1; i++) {
      const a = bare[i].toLowerCase();
      const b = bare[i + 1].toLowerCase();
      if (a === b && /[a-z]/.test(a) && !COMMON_ENGLISH_DOUBLES.has(a + b)) {
        return true;
      }
    }
  }

  return false;
}

// Build a map of lowercase-word → { original, hadTrailingPeriod } from the
// raw input. Used so that when a heuristic fires on a token in toTitleCase,
// we can preserve the user's original casing (MtS stays MtS) instead of
// forcing all-caps, AND so we can detect whether the user wrote the token
// with a trailing period in the raw input — needed because the pipeline's
// pre-cleanup strips trailing periods from the whole string, which means
// toTitleCase can't tell if "Proc" originally had a period or not.
//
// Words encountered multiple times keep the FIRST occurrence's casing —
// good enough for filenames where one casing dominates.
function buildRawCasingMap(raw) {
  const map = new Map();
  // Tokenize on the same rules as toTitleCase: words are runs of letters
  // (with possible internal periods/hyphens). We capture each token along
  // with whether it had a trailing period in the raw input.
  const tokens = raw.split(/[\s_]+/);
  for (const tok of tokens) {
    if (!tok) continue;
    // Look for the bare letter-run by stripping leading/trailing non-alpha,
    // and check whether the trailing punctuation included a period.
    const m = tok.match(/^([^a-zA-Z0-9]*)([a-zA-Z0-9.]+?)([^a-zA-Z0-9]*)$/);
    if (!m) continue;
    const trailRaw = m[3];
    const bareWithInternalDots = m[2];
    // Separate the trailing period from the bare word for our purposes.
    const trailingPeriod = bareWithInternalDots.endsWith('.');
    const bare = trailingPeriod
      ? bareWithInternalDots.slice(0, -1)
      : bareWithInternalDots;
    if (!bare || !/[a-zA-Z]/.test(bare)) continue;
    const key = bare.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        original: bare,
        hadTrailingPeriod: trailingPeriod || trailRaw.includes('.'),
      });
    }
  }
  return map;
}

// Returns true if the token ends with a break that forces the next word to capitalize
function endsWithBreak(tok) {
  if (!tok) return false;
  const last = tok[tok.length - 1];
  if (last === ':') return true;
  if (last === '\u2014' || last === '\u2013') return true; // em/en dash
  if (tok.endsWith('--')) return true;
  return false;
}

function toTitleCase(str, rawCasingMap, rawInputIsMixedCase) {
  const tokens = str.split(/(\s+)/);
  const wordTokens = tokens.filter(t => !/^\s+$/.test(t) && t.length > 0);
  const totalWords = wordTokens.length;
  let wordIndex = 0;
  let capitalizeNext = true; // always capitalize first word

  return tokens.map(tok => {
    if (/^\s+$/.test(tok) || tok.length === 0) return tok;

    wordIndex++;
    const isFirst = wordIndex === 1;
    const isLast  = wordIndex === totalWords;

    // Dotted acronym — preserve exactly
    if (isDottedAcronym(tok)) {
      capitalizeNext = endsWithBreak(tok);
      return tok;
    }

    // Strip leading/trailing punctuation
    const leadMatch  = tok.match(/^[^a-zA-Z0-9]*/);
    const trailMatch = tok.match(/[^a-zA-Z0-9]*$/);
    const lead  = leadMatch  ? leadMatch[0]  : '';
    const trail = trailMatch ? trailMatch[0] : '';
    const bare  = tok.slice(lead.length, tok.length - trail.length);

    if (!bare) {
      capitalizeNext = endsWithBreak(tok);
      return tok;
    }

    // Check for connective hyphen
    const afterConnectiveHyphen = lead.endsWith('-') && !isFirst;

    const acronymKey = bare.toLowerCase();

    // True acronym (canonical form is all-caps): always emit canonical.
    if (PROTECTED_ACRONYMS.has(acronymKey)) {
      capitalizeNext = endsWithBreak(tok);
      return lead + PROTECTED_ACRONYMS.get(acronymKey) + trail;
    }

    // Graphical abbreviation (canonical form is NOT all-caps, e.g. "Inc.").
    // Default to canonical, BUT honor an explicit all-caps writing of the
    // token when the surrounding input is mixed-case (so the user's
    // all-caps choice carries intent rather than being ambient style).
    if (PROTECTED_ABBREVIATIONS.has(acronymKey)) {
      const canonical = PROTECTED_ABBREVIATIONS.get(acronymKey);
      const userWentAllCaps =
        rawInputIsMixedCase && wasOriginallyAllCaps(bare, rawCasingMap);
      capitalizeNext = endsWithBreak(tok);
      return lead + (userWentAllCaps ? bare.toUpperCase() : canonical) + trail;
    }

    // Statute-code DOTTED form (Bluebook/CSM short form, e.g. "Civ.",
    // "Pen.", "Bus.", "Veh."). These are contraction-style abbreviations,
    // not initialisms — canonical form is mixed-case. Two conditions to
    // fire: bare token (lowercased) is in the map AND the user wrote the
    // token with a trailing period in the RAW input. We can't just check
    // `trail` because Step 1 of simplifyName strips trailing periods from
    // the whole string before toTitleCase runs — so a "Proc." at the end
    // arrives here as "Proc" with no trail. The hadTrailingPeriodInRaw
    // helper consults the casing map (built from raw, before cleanup).
    //
    // The trailing period is what distinguishes the contraction form
    // ("Civ." in "Civ. Code") from the all-caps initialism form ("CIV"
    // used standalone, which gets caught by the heuristic detector below).
    // Same all-caps-intent override as PROTECTED_ABBREVIATIONS.
    if (
      STATUTE_CODE_DOTTED_FORMS.has(acronymKey) &&
      hadTrailingPeriodInRaw(bare, rawCasingMap)
    ) {
      const canonical = STATUTE_CODE_DOTTED_FORMS.get(acronymKey);
      const userWentAllCaps =
        rawInputIsMixedCase && wasOriginallyAllCaps(bare, rawCasingMap);
      capitalizeNext = endsWithBreak(tok);
      // canonical already includes its trailing period. Strip ours from
      // `trail` to avoid emitting "Civ.." — but preserve any other
      // trailing chars (comma, paren) that came after the period.
      const trailWithoutFirstPeriod = trail.replace('.', '');
      const replacement = userWentAllCaps
        ? bare.toUpperCase() + '.'
        : canonical;
      return lead + replacement + trailWithoutFirstPeriod;
    }

    // Heuristic acronym detection. If the token's letter shape says it's
    // an acronym, preserve the user's original casing if we have it
    // (so "MtS" stays "MtS"); otherwise default to all-caps. We also
    // pass through whether the user wrote this token in all-caps WITHIN
    // a mixed-case context — tier 4 (doubled-letter rule) needs that as
    // positive evidence to avoid mis-flagging words like "apple" or
    // "funny". An all-caps token in an all-caps document carries no
    // signal (it's just ambient style), so we don't count it.
    const userWroteAllCapsIntent =
      rawInputIsMixedCase && wasOriginallyAllCaps(bare, rawCasingMap);
    if (looksLikeAcronymByShape(bare, userWroteAllCapsIntent)) {
      const entry = rawCasingMap && rawCasingMap.get(acronymKey);
      const out = (entry && entry.original) || bare.toUpperCase();
      capitalizeNext = endsWithBreak(tok);
      return lead + out + trail;
    }

    let shouldCap;
    if (isFirst || isLast) {
      shouldCap = true;
    } else if (capitalizeNext) {
      shouldCap = true;
    } else if (afterConnectiveHyphen) {
      shouldCap = false;
    } else if (LOWERCASE_WORDS.has(bare.toLowerCase())) {
      shouldCap = false;
    } else {
      shouldCap = true;
    }

    capitalizeNext = endsWithBreak(tok);

    const cased = shouldCap
      ? bare[0].toUpperCase() + bare.slice(1).toLowerCase()
      : bare.toLowerCase();

    return lead + cased + trail;
  }).join('');
}

function countMatches(str, pattern) {
  return (str.match(pattern) || []).length;
}

// Special handler for "Declaration of [Name] In Support of X" → "[Last Name] Decl. ISO X"
// The format should be: "Declaration of [Blank Blank] In Support of X" → "Blank Decl. ISO X"
// where the name kept is the last word before "In" (hyphenated names count as one word)
function handleDeclaration(s) {
  // Match "Declaration of [Name] In Support of X" or "Declaration of [Name] ISO X"
  const declMatch = s.match(/\bDeclaration of\s+(.+?)\s+(?:In Support of|ISO)\s+(.+)$/i);
  if (!declMatch) return null;
  
  const namePart = declMatch[1].trim();
  const isoPart = declMatch[2].trim();
  
  // Extract the last word before "In" - split by spaces but treat hyphens as part of the word
  const nameWords = namePart.split(/\s+/);
  const lastName = nameWords[nameWords.length - 1];
  
  // Return formatted: "[LastName] Decl. ISO [X]"
  return `${lastName} Decl. ISO ${isoPart}`;
}

// Strip a trailing isolated "V" (a standalone single letter, optionally with a
// period) left over from a "v." case caption in the source filename — e.g.
// "Amended Complaint V" → "Amended Complaint", "Request for Dismissal V" →
// "Request for Dismissal". Only removed when it's its own word at the very end;
// a "V" inside or attached to a word (e.g. "TV", "Vol") is left untouched.
function stripTrailingIsolatedV(name) {
  return String(name || "").replace(/\s+[Vv]\.?$/, "").trimEnd();
}

function simplifyName(raw) {
  return stripTrailingIsolatedV(simplifyNameCore(raw));
}

function simplifyNameCore(raw) {
  let s = raw;

  // Check for Declaration pattern first, before any transformations
  const declResult = handleDeclaration(s);
  if (declResult) return declResult;

  // Notice of Non-Opposition is its own document type — must short-circuit
  // before the Opposition rules in Step 6/7 collapse it to "Opposition".
  // Match against a normalized copy of the raw input (underscores/hyphens
  // → spaces) so this fires on filenames like
  // "Notice_of_Non_Opposition_to_MSJ.pdf" as well as footer titles like
  // "NOTICE OF NON-OPPOSITION TO PLAINTIFF'S MOTION".
  const nonOppNorm = raw.replace(/[_\-]+/g, ' ');
  if (/\bNotice\s+of\s+Non\s*Opposition\b/i.test(nonOppNorm)) {
    return 'Notice of Non-Opposition';
  }

  // Normalize for pre-checks (underscores → spaces) without mutating s yet
  const rawNorm = raw.replace(/[_\-]+/g, ' ');

  // Detect special acronyms in raw input before cleanup can corrupt them
  const hasMtSRaw = /\bMtS\b/.test(rawNorm) || /\bMotion\s+to\s+Strike\b/i.test(rawNorm);
  const hasISORaw = /\bISO\b/.test(rawNorm);

  // Build a casing map from the raw input BEFORE any normalization.
  // toTitleCase consults this so that when its heuristic detector flags a
  // word as an acronym, we can preserve the user's original casing
  // (e.g. "MtS" stays "MtS" rather than becoming "MTS").
  const rawCasingMap = buildRawCasingMap(raw);
  // Whether the raw input contains both upper and lowercase letters. Used
  // to decide whether the user's all-caps writing of a graphical
  // abbreviation (e.g. "INC" within "Apple INC Annual Report") is
  // intentional or just ambient style.
  const rawInputIsMixedCase = isMixedCase(raw);

  // Step 1: Basic cleanup
  s = s.replace(/[_\-]+/g, ' ');
  s = s.replace(/[^a-zA-Z. ]/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
  if (!s) return 'document';

  // Step 2: Title case (handles acronym protection, last-word cap, post-colon cap)
  s = toTitleCase(s, rawCasingMap, rawInputIsMixedCase);

  // Step 3: Remove consecutive duplicate words
  s = s.replace(/\b(\w+(?:\.\w+)*) \1\b/gi, '$1');
  s = s.replace(/\b(\w+(?:\.\w+)*) \1\b/gi, '$1');

  // Step 4: Phrase abbreviations (before repeat-word and override checks).
  // "Mot." is treated as a synonym for "Motion" so abbreviated CSM-style
  // captions like "Mot. for Summary Judgment" collapse the same way as
  // "Motion for Summary Judgment".
  s = s.replace(/\b(?:Motion|Mot\.) for Summary Judgment\b/gi, 'MSJ');
  s = s.replace(/\b(?:Motion|Mot\.) to Strike\b/gi, 'MtS');

  const hasMtS = hasMtSRaw || /\bMtS\b/.test(s);

  // Step 5: "In Support of" → "ISO". "Supp." is treated as a synonym for
  // "Support" so CSM short forms like "in supp. of" / "ISO" come out the
  // same as the long form. The bare "in support" (no "of") variant is also
  // kept for titles that elide the connector. Note: \b after "Supp." would
  // fail because "." is a non-word char with another non-word char (space
  // or end of string) on the other side — so we use a lookahead instead.
  s = s.replace(/\bIn Sup(?:port|p\.)\s+Of\b/gi, 'ISO');
  s = s.replace(/\bIn Sup(?:port|p\.)(?=\s|$)/gi, 'ISO');

  const hasISO = hasISORaw || /\bISO\b/.test(s);

  // Step 5b: Drop the "Memorandum of Points (and) Authorities ISO" prefix
  // entirely. By this point, "In Support of" / "In Supp. of" has already
  // been collapsed to "ISO" by Step 5, so we only need to match against
  // the ISO form. The "and" connector is optional because Step 1 strips
  // "&" (so "Points & Authorities" survives as "Points Authorities"),
  // while spelled-out "and" is preserved.
  //
  // Leading-word variants accepted: Memorandum, Mem., Memo., Mem, Memo.
  // The alternation is ordered longest-first so "Memorandum" wins over
  // "Memo" when both could match (regex alternation is left-to-right
  // first-match, not longest-match). Bare "Memo"/"Mem" forms are safe
  // against partial-match-of-Memorandum because the regex requires
  // \s+ immediately after, which "Memorandum" doesn't satisfy at "Memo".
  s = s.replace(
    /\b(?:Memorandum|Memo\.|Mem\.|Memo|Mem)\s+of\s+Points\s+(?:and\s+)?Authorities\s+ISO(?:\s+|$)/gi,
    ''
  ).trim();
  // Edge case: if the input was ONLY the prefix (e.g. "Memorandum of
  // Points and Authorities in Support" with no following object), the
  // line above leaves an empty string. Restore something sensible.
  if (!s) return 'Memo. P. & A.';

  // Step 5c: A Response to Petition is the opposition to it (owner,
  // 2026-12-22), so it reads as one below.
  if (!/\bReply\b/i.test(s)) s = s.replace(/\bResponses? to (?=(?:[A-Za-z.]+ ){0,4}?Petition\b)/i, 'Opposition to ');

  // Step 6: Repeat-word overrides
  const replyCount      = countMatches(s, /\bReply\b/gi);
  const oppositionCount = countMatches(s, /\bOpposition\b/gi);
  const motionCount     = countMatches(s, /\bMotion\b/gi);

  if (replyCount > 1)      return hasMtS ? 'MtS Reply'      : 'Reply';
  if (oppositionCount > 1) return hasMtS ? 'MtS Opposition' : 'Opposition';
  if (motionCount > 1)     return 'Motion';

  // Step 7: Single-occurrence whole-name overrides
  if (/\bReply\b/i.test(s))                 return hasMtS ? 'MtS Reply'      : 'Reply';
  if (!hasISO && /\bOpposition\b/i.test(s)) return hasMtS ? 'MtS Opposition' : 'Opposition';

  // Step 8: Word/phrase abbreviations
  s = s.replace(/\bDeclaration\b/gi, 'Decl.');
  s = s.replace(/\bEvidentiary Objections\b/gi, 'Evid. Objs.');

  if (hasISO) {
    s = s.replace(/\bMotion\b/gi, 'Mot.');
    s = s.replace(/\bOpposition\b/gi, 'Opp.');
  }

  // Step 9: Party abbreviations — possessives first (more specific)
  s = s.replace(/\bPlaintiffs['']s?\b/gi, "Plfs.'");
  s = s.replace(/\bPlaintiffs\b/gi, 'Plfs.');
  s = s.replace(/\bPlaintiff['']s\b/gi, "Plf.'s");
  s = s.replace(/\bPlaintiff\b/gi, 'Plf.');

  s = s.replace(/\bDefendants['']s?\b/gi, "Defs.'");
  s = s.replace(/\bDefendants\b/gi, 'Defs.');
  s = s.replace(/\bDefendant['']s\b/gi, "Def.'s");
  s = s.replace(/\bDefendant\b/gi, 'Def.');

  // Step 10: Final cleanup
  s = s.replace(/\s+/g, ' ').trim();

  return s;
}

// Convert an extracted title to a sensible filename using the PDF renamer logic
function filenameFromTitle(title) {
  if (!title) return "";
  return simplifyName(title);
}

// Page-level holder of extracted footer lines, populated during render.
const _footerByPage = new Map();

// Per-page structure used to build "copy with citation" record references:
//   lineRows: pleading line-number rows [{y0, y1, num}] (fractions of page height)
//   paraCandidates: numbered-paragraph markers [{y, num, left}] (fractions)
// Captured at render time before applySelectableArea clears any span text.
const pageStructures = new Map();
// Doc-wide sequential paragraph markers [{page, y, num}], assembled after render.
// Non-empty (length >= 3) means the document numbers its paragraphs, so a
// reference cites the paragraph (¶ 9) instead of page:line.
let docParagraphs = [];
// Offset from PDF page index to the page number PRINTED on the page, i.e.
// printedPage = pdfIndex + printedPageOffset. Detected from a footer/header slot
// whose numbers increment by exactly 1 per page. null → cite the PDF index.
let printedPageOffset = null;
// The page-1 caption title (right-column document title), captured at render.
let pageOneCaptionTitle = "";
// A name derived from the page-1 caption (a leading Declaration, or a short-doc
// "Notice of …") that wins over BOTH footer and source naming.
let captionOverrideName = null;
// This document's part/volume designator ("Vol. 2", "Part 1"), read from the
// caption or footer band. Appended to whatever display name wins, so multi-
// volume filings stay distinct on screen AND in the downloaded filename.
let docPartVol = null;
// True once we've established this document is only the procedural notice.
// A "Notice of Motion (and Motion)" title normally names as "Motion", but the
// document is only the notice pages unless it cites at least one CASE or runs
// more than 8 pages. Statute/rule boilerplate doesn't count — a bare notice
// routinely recites "pursuant to CCP § 1005"; only a memorandum cites cases.
let docIsBareNotice = false;

// Single source of truth for "show this name everywhere visible to the
// user." Updates the toolbar filename element AND the browser tab title
// (which the user sees in the tab strip and window title bar).
//
// `raw` is anything filename-shaped: a URL last-segment, a Content-
// Disposition value, or a footer-extracted title. Pass through as-is —
// the pipeline strips .pdf, normalizes punctuation, and applies the
// abbreviation rules. If the input is empty/null we fall back to "PDF"
// so the UI never goes blank.
//
// `definitive` (default true) means the source is high-quality and
// `serverFilename` should be updated so the Download button reuses it.
// Pass false for low-quality sources like URL-derived names: the toolbar
// and tab title get updated for visibility, but serverFilename stays
// null so the Download button can prefer a better source (Content-
// Disposition read at click time, etc).
//
// `origin` (default "source") tags where the name came from. The
// namingMode preference gates which origin "wins" the display: when
// "source" is selected, footer-origin updates are cached but don't
// overwrite the visible name; when "footer" is selected, source-origin
// updates feed the cache so flipping the toggle keeps working.
function setDisplayName(raw, { definitive = true, origin = "source" } = {}) {
  // Once the user has manually renamed the document via click-to-edit,
  // their choice is the most-definitive source. Programmatic callers
  // (footer extraction, Content-Disposition reads) should not overwrite
  // it. Non-definitive callers (URL fallback) are already filtered out
  // by their own callers when serverFilename is set; we belt-and-suspenders
  // here too.
  if (userOverrodeName) return;
  let display;
  if (!raw) {
    display = fileUrl ? "PDF" : "(no file)";
  } else {
    // Strip .pdf before simplifying so the pipeline doesn't treat ".pdf"
    // as a meaningful token.
    const withoutExt = String(raw).replace(/\.pdf$/i, "");
    if (origin === "source") {
      sourceRawName = withoutExt;
      display = computeSourceDisplay(withoutExt);
    } else {
      display = simplifyName(withoutExt) || withoutExt || "PDF";
    }
    if (definitive) serverFilename = display;
  }
  // Cache by origin so applyNamingMode can swap between them later.
  if (origin === "source") sourceDisplayName = display;
  // Whether this update is visible depends on the active naming mode.
  // For "source" mode, only source-origin updates are visible. For
  // "footer" mode, footer-origin updates win — but if footer extraction
  // hasn't happened yet, fall back to the source name so the toolbar
  // isn't empty during loading.
  const visible = (namingMode === "footer" && origin === "footer")
               || (namingMode === "source" && origin === "source");
  if (visible) {
    paintDisplayName(display);
  } else if (namingMode === "footer" && origin === "source" && !footerExtraction) {
    // Footer mode but no footer result yet → show source as a placeholder.
    paintDisplayName(display);
  }
}

// Low-level paint: update toolbar + tab title to the given display name.
// THE NAME A PRINT IS SAVED UNDER is the document's title, and the title
// carries " — PDF Viewer", which is not part of any filename anybody wants.
// For the length of the print it is the document's own name — and the SHELL's
// too, where the viewer is an iframe in the hosted app and a print is a print
// of the shell. Both are put back afterwards. (The reader does the same.)
let titleBeforePrint = null;
window.addEventListener("beforeprint", () => {
  const name = (filenameEl && filenameEl.textContent || "").replace(/\.pdf$/i, "").trim();
  if (!name) return;
  titleBeforePrint = { self: document.title, top: null, had: false };
  document.title = name;
  try {
    if (window.top !== window && window.top.document) {
      titleBeforePrint.top = window.top.document.title;
      titleBeforePrint.had = true;
      window.top.document.title = name;
    }
  } catch { /* another origin above us: its own title stands */ }
});
window.addEventListener("afterprint", () => {
  if (!titleBeforePrint) return;
  document.title = titleBeforePrint.self;
  if (titleBeforePrint.had) { try { window.top.document.title = titleBeforePrint.top; } catch { /* gone */ } }
  titleBeforePrint = null;
});

// Used by setDisplayName and by applyNamingMode (which doesn't re-run
// the simplification pipeline — the name is already simplified).
function paintDisplayName(display) {
  filenameEl.textContent = display;
  document.title = display
    ? `${display} — PDF Viewer`
    : "PDF Viewer";
  // Keep the history's "final name" in step with whatever we actually show,
  // whether that's the source name, the footer name, a disambiguated name,
  // or (via the rename flow) a manual revision.
  recordFinalName(display);
}

// Persist the currently-displayed name as the history entry's final name, so
// the log records which name we ended up using — not just the cases where the
// user manually revised it. No-ops until logPdfHistory has created this
// session's entry (that initial log captures the name itself).
function recordFinalName(name) {
  if (!currentHistoryId) return;
  chrome.storage.local.get({ pdfHistory: [] }, ({ pdfHistory }) => {
    const idx = pdfHistory.findIndex(e => e.id === currentHistoryId);
    if (idx === -1) return;
    if (pdfHistory[idx].finalName === name) return;
    pdfHistory[idx].finalName = name;
    chrome.storage.local.set({ pdfHistory });
  });
}

// Recompute the visible name from the currently-active mode. Called
// when namingMode changes (storage listener), when footer extraction
// resolves, and when a sibling tab's session entry changes (collision).
async function applyNamingMode() {
  if (userOverrodeName) return;
  // A document opened from disk keeps the name it arrived with: no footer
  // title, no caption override, no part/volume suffix, no disambiguation
  // against sibling tabs. Only a deliberate pick in the toolbar dropdown
  // lifts this.
  if (keepSourceNameAsIs) {
    const asIs = sourceRawName || sourceDisplayName;
    if (asIs) {
      paintDisplayName(asIs);
      serverFilename = asIs;
    }
    return;
  }
  // A caption that leads with "Declaration" is authoritative — it wins over both
  // footer and source, regardless of the selected naming mode.
  if (captionOverrideName) {
    const n = appendPartVol(captionOverrideName, docPartVol);
    paintDisplayName(n);
    serverFilename = n;
    return;
  }
  // "Best of both": the selected mode is the preference, but if its signal is
  // weak (no recognized document type) we fall back to the other source when it
  // DID recognize a type — whichever is closer to a real name wins. Final
  // fallback is the cleaned source filename.
  const footerTyped = !!(footerExtraction && footerExtraction.canonical);
  const preferFooter = namingMode === "footer";

  const useFooter = async () => {
    const disambiguated = await computeDisplayForThisTab();
    return disambiguated || footerExtraction.displayName;
  };

  let name = null;
  if (preferFooter) {
    if (footerTyped) name = await useFooter();
    else if (sourceHasType && sourceDisplayName) name = sourceDisplayName; // typed source beats an untyped footer
    else if (footerExtraction && footerExtraction.displayName) name = footerExtraction.displayName;
    else if (sourceDisplayName) name = sourceDisplayName;
  } else {
    if (sourceHasType && sourceDisplayName) name = sourceDisplayName;
    else if (footerTyped) name = await useFooter();                        // typed footer beats an untyped source
    else if (sourceDisplayName) name = sourceDisplayName;
    else if (footerExtraction && footerExtraction.displayName) name = footerExtraction.displayName;
  }

  if (name) {
    // The document's own part/volume designator rides along on every naming
    // path (footer, disambiguated, source fallback) so the display name and
    // the download filename always carry it — and never lose it when a
    // sibling tab closes. appendPartVol refuses to double-append when the
    // chosen name already ends with the designator.
    name = appendPartVol(name, docPartVol);
    paintDisplayName(name);
    serverFilename = name;
  }
}

// Initial display from the URL. Marked non-definitive because URL-derived
// names are often UUIDs or query-string slugs — we want a real name from
// Content-Disposition or the footer to override this without the Download
// button preferring this one.
setDisplayName(filenameFromUrl(fileUrl), { definitive: false });

// Read stored prefs and any saved citation_repo.json.
chrome.storage.sync.get(
  { provider: "lexis", namingMode: "source", toaEnabledPdf: false, autoOcr: false, alterSource: false,
    citationSiteExceptions: SiteRules ? SiteRules.DEFAULT_EXCEPTIONS : [] },
  async ({ provider: storedProvider, namingMode: storedNamingMode, toaEnabledPdf, autoOcr, alterSource: storedAlterSource,
           citationSiteExceptions }) => {
    provider = storedProvider;
    providerEl.value = provider;
    linkingSuppressed = !!SiteRules &&
      SiteRules.isExceptedDocument(fileUrl, citationSiteExceptions);
    toaOptionOn = !!toaEnabledPdf;
    applyToaEnabled();
    if (autoOcr) { ocrEnabled = true; markOcrActive(); }
    alterSource = !!storedAlterSource;
    // Recompute any source name derived before the preference loaded.
    if (sourceRawName) sourceDisplayName = computeSourceDisplay(sourceRawName);
    globalNamingMode = storedNamingMode === "footer" ? "footer" : "source";
    // Look up any per-document override for this exact PDF URL.
    perDocOverride = await getOverride(fileUrl);
    resolveEffectiveNamingMode();
    // Toolbar dropdown mirrors the effective mode regardless of whether
    // that came from the global or an override — the user sees what's
    // active, not where it came from.
    if (namingModeEl) namingModeEl.value = namingMode;
    // Re-paint with the loaded mode now in effect. If a URL-derived name
    // was already set above, this picks the right one to display.
    applyNamingMode();
    chrome.storage.local.get({ citationRepo: {}, textSelectionRegion: null }, ({ citationRepo: r, textSelectionRegion }) => {
      citationRepo = r || {};
      selectionRegion = normalizeRegion(textSelectionRegion);
      loadAndRender();
    });
  }
);

providerEl.addEventListener("change", () => {
  provider = providerEl.value;
  chrome.storage.sync.set({ provider });
  if (pdfDoc) renderAllPages();
});

// Reflect that OCR is active for this document (manual run or auto-OCR option).
function markOcrActive() {
  if (!ocrRunEl) return;
  ocrRunEl.setAttribute("aria-pressed", "true");
  ocrRunEl.title = "OCR is on for this document — click to see what it did";
}
// What OCR did, kept for the button: it stays pressed for the document, and a
// click on it says this again (or how far the reading has got).
function setOcrOutcome(text) {
  ocrOutcome = text;
  if (ocrRunEl) ocrRunEl.title = `OCR is on: ${text.charAt(0).toLowerCase()}${text.slice(1)} — click to see this again`;
}
function sayOcrStatus() {
  const chip = ocrProgressEl && !ocrProgressEl.hidden ? ocrProgressEl.querySelector(".op-text").textContent : "";
  toast(chip || (ocrOutcome ? `${ocrOutcome}.` : "OCR is on for this document; its pages are still being prepared."), { timeout: 6000 });
}

// Manual OCR: recognize scanned pages on demand, then re-render so the text
// layer, citation links, and Table of Authorities pick up the OCR'd text.
if (ocrRunEl) {
  ocrRunEl.addEventListener("click", () => {
    // Already on (clicked before, the auto-OCR option, or a scan read on an
    // earlier visit): the click says where it stands, where it said nothing.
    if (ocrEnabled) { sayOcrStatus(); return; }
    ocrEnabled = true;
    ocrAsked = true;
    markOcrActive();
    // Said at once: the pages are rebuilt and each is checked for text before
    // the first one is read, and on a long document that is seconds of nothing.
    showOcrStage(OCR_STARTING, "Starting OCR…", 0);
    if (pdfDoc) renderAllPages();
  });
}

// ── Editing: save edits into the file (downloaded / local documents only) ───
//
// A document opened from disk — file:// in the extension, or handed in via
// __pdfViewerLoadLocal in the app — is EDITABLE IN PLACE: Save writes back to
// the same file (through its handle in the app, else the save picker). A web
// PDF you are only viewing can be commented on and edited just the same, but
// its first save is a Save As: the picker asks where the copy goes, and from
// then on the viewer is working on that copy — which is how Acrobat treats a
// document it did not open from disk. Download stays for the untouched
// original.
let editingAllowed = false;
let localFileHandle = null; // FileSystemFileHandle for in-place save, if provided
// The file on disk as this viewer last read or wrote it: its stamp (size and
// time, "" where unknown) and a hash of its bytes. A save in place is made only
// over that file (pdfOnDisk): PDF-Linker REPLACES a PDF of the case folder when
// it adds its text layer, links and bookmarks, or marks a page DID NOT OCR or
// TEXT CORRECTED, and the copy opened before, written over it, wiped all that.
let pdfDisk = null; // { key, sha: Promise<string> }

function setEditingEnabled(on) {
  editingAllowed = on;
  if (saveEditsEl) saveEditsEl.hidden = false;
  if (downloadEl) downloadEl.hidden = on; // Save stands in for Download once the file is yours
  if (saveEditsEl) {
    const label = saveEditsEl.querySelector("span");
    if (label) label.textContent = on ? "Save" : "Save as…";
    saveEditsEl.title = on
      ? "Save your changes into the PDF (Ctrl+S)"
      : "Save a copy of this PDF with your changes (Ctrl+S)";
  }
}
// A file:// document in the extension is already a local/downloaded file.
setEditingEnabled(isLocalDocument);

/** Everything on screen that belongs in the file: the annotation set. */
function annotationSaveData() {
  if (finishBookmarkRename) finishBookmarkRename();
  Annots.finishEditing();
  return Annots.saveData();
}

// Write bytes to the document. Order of preference:
//   1. inPlace + a writable file handle (the app) → overwrite the same file.
//   2. the Save-file picker (lets the user choose / overwrite).
//   3. a normal blob download.
// With `inPlace`, the picker is a Save As of THE document: the file it names
// becomes the one this viewer saves to from then on.
async function writeOutPdf(bytes, suggestedName, { inPlace = false, decided = null } = {}) {
  let name = /\.pdf$/i.test(suggestedName) ? suggestedName : `${suggestedName}.pdf`;
  // A document that arrived password-protected goes back out protected; the
  // viewer itself works on the opened (decrypted) bytes.
  if (inPlace) bytes = await Features.protectForSave(bytes);
  const blob = new Blob([bytes], { type: "application/pdf" });

  if (inPlace && localFileHandle && localFileHandle.createWritable) {
    // ONLY OVER THE FILE OPENED. Changed on disk since (a PDF-Linker run, most
    // likely), the file is not written over unasked.
    let choice = decided, disk = null;
    if (!choice) {
      disk = await pdfOnDisk();
      choice = disk.same ? "overwrite" : await askStaleWrite(disk);
    }
    if (!choice) { statusEl.textContent = "Not saved."; toast("Not saved — the file on disk is left as it is.", { timeout: 6000 }); return false; }
    if (choice === "reopen") { await reopenFromDisk(disk); return false; }
    if (choice === "copy") name = copyName(name);
    else {
      try {
        if (localFileHandle.requestPermission) {
          const perm = await localFileHandle.requestPermission({ mode: "readwrite" });
          if (perm !== "granted") throw new Error("write permission denied");
        }
        const writable = await localFileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        await notePdfWritten(localFileHandle, bytes);
        return true;
      } catch (e) {
        if (e && e.name === "AbortError") return false;
        // fall through to the picker / download
      }
    }
  }

  if (window.showSaveFilePicker) {
    try {
      let handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }],
      });
      // The picker pointed at the document's own file (the extension's first
      // Save of a file:// document is one): over a file that changed since it
      // was opened, the same question.
      const over = await pickedOverChanged(handle);
      if (over) {
        const choice = await askStaleWrite(over, { picked: true });
        if (!choice) { statusEl.textContent = "Not saved."; return false; }
        if (choice === "reopen") { await reopenFromDisk(over); return false; }
        if (choice === "copy") {
          handle = await window.showSaveFilePicker({
            suggestedName: copyName(name),
            types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }],
          });
          if (await pickedOverChanged(handle)) {
            statusEl.textContent = "Not saved.";
            toast("Not saved — that is the changed file again; choose another name.", { kind: "error", timeout: 6000 });
            return false;
          }
        }
      }
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      if (inPlace) { adoptSavedFile(handle); await notePdfWritten(handle, bytes); }
      return true;
    } catch (e) {
      if (e && e.name === "AbortError") return false; // user cancelled
      // otherwise fall through to the download path
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

// The name of the document's own file: its handle's, else the file:// URL's.
function openDocFileName() {
  if (localFileHandle && localFileHandle.name) return localFileHandle.name;
  if (/^file:/i.test(fileUrl || "")) {
    try { return decodeURIComponent(new URL(fileUrl).pathname.split("/").pop() || ""); } catch { return ""; }
  }
  return "";
}
function copyName(name) { return name.replace(/(\.pdf)?$/i, "") + " (my changes).pdf"; }
function fileStamp(f) { return f ? f.size + "|" + f.lastModified : ""; }
/** What was just written through `handle` is the file this viewer holds from now on. */
async function notePdfWritten(handle, bytes) {
  let key = "";
  try { const f = await handle.getFile(); if (f.size === bytes.byteLength) key = fileStamp(f); } catch { /* unknown: hashed at the next save */ }
  pdfDisk = { key, sha: documentKey(bytes.slice(0)) };
}
/**
 * The document's file against the one this viewer opened or last wrote →
 * { same } | { gone } | { changed, file, bytes, key, sha }. By its stamp first;
 * read and hashed only where that moved. A file that cannot be read now reads
 * as the same: the save goes on as it always did.
 */
async function pdfOnDisk() {
  const h = localFileHandle;
  if (!h || !h.getFile || !pdfDisk) return { same: true };
  let f;
  try { f = await h.getFile(); } catch (e) { return e && e.name === "NotFoundError" ? { gone: true } : { same: true }; }
  const key = fileStamp(f);
  if (pdfDisk.key && key === pdfDisk.key) return { same: true };
  let bytes;
  try { bytes = new Uint8Array(await f.arrayBuffer()); } catch { return { same: true }; }
  const sha = await documentKey(bytes);
  if (sha === (await pdfDisk.sha)) { pdfDisk.key = key; return { same: true }; }
  return { changed: true, file: f, bytes, key, sha };
}
/** A file the Save picker named that is the document's own and is not what was opened → as pdfOnDisk's `changed`; else null. */
async function pickedOverChanged(handle) {
  if (!handle || !pdfDisk || !handle.getFile) return null;
  const own = openDocFileName();
  if (!own || handle.name !== own) return null;
  let f;
  try { f = await handle.getFile(); } catch { return null; }
  if (!f.size) return null; // a new file the picker has just made
  const bytes = new Uint8Array(await f.arrayBuffer());
  const sha = await documentKey(bytes);
  if (sha === (await pdfDisk.sha)) return null;
  return { changed: true, file: f, bytes, key: fileStamp(f), sha, handle };
}
/**
 * Asked before the document's file, changed on disk, is written over →
 * "reopen", "copy", "overwrite", or null (Cancel, Esc). For a file no longer
 * there, a copy or nothing.
 */
function askStaleWrite(disk, { picked = false } = {}) {
  const name = (disk && disk.file && disk.file.name) || openDocFileName() || "This PDF";
  return new Promise((resolve) => {
    if (disk && disk.gone) {
      openDialog({
        title: "This PDF is not where it was",
        icon: "alert",
        sub: `${name} is no longer where it was opened from.`,
        actions: [
          { label: "Cancel", value: null },
          { label: "Save as a copy…", kind: "primary", value: "copy" },
        ],
        onClose: (v) => resolve(v || null),
      });
      return;
    }
    const at = disk && disk.file ? new Date(disk.file.lastModified).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
    openDialog({
      title: "This PDF changed on disk",
      icon: "alert",
      sub: `${name} was changed on disk after you opened it${at ? ` (${at})` : ""}${picked ? ", or is another file of the same name" : ""} — PDF-Linker replaces a PDF when it adds its text layer, links and bookmarks, and marks pages DID NOT OCR or TEXT CORRECTED. Saving the copy you opened over it would wipe those.`,
      body: "<p>Save as a copy: keep the copy outside the case folder, or PDF-Linker reads it as another document.</p>",
      actions: [
        { label: "Cancel", value: null, left: true },
        { label: "Overwrite it", kind: "danger", value: "overwrite", id: "stale-overwrite" },
        { label: "Save as a copy…", value: "copy", id: "stale-copy" },
        { label: "Reopen the new file (drop my changes)", kind: "primary", value: "reopen", id: "stale-reopen" },
      ],
      onClose: (v) => resolve(v || null),
    });
  });
}
/** The document read again as it now stands on disk; what was unsaved is dropped. */
async function reopenFromDisk(disk) {
  // Open twice side by side, the other viewer reads it again with this one.
  const beside = Twin && Twin.window(), wasSecond = !!beside && Twin.isSecond();
  try { await reopenThis(disk); } finally {
    if (beside) {
      try {
        const there = beside.__pdfTwin;
        Twin.adopt(beside, wasSecond);
        there.adopt(window, !wasSecond);
        await there.takeDocument(Twin, null, Twin.share());
      } catch (e) { console.warn("[pdf-viewer] side by side:", e); }
    }
  }
}
async function reopenThis(disk) {
  const name = (disk && disk.file && disk.file.name) || openDocFileName() || "The PDF";
  if (disk && disk.handle && disk.file) await loadLocalFile(disk.file, disk.handle);
  else if (localFileHandle && disk && disk.file) await loadLocalFile(disk.file, localFileHandle);
  else if (localFileHandle) await loadLocalFile(await localFileHandle.getFile(), localFileHandle);
  else await loadAndRender();
  toast(`Showing ${name} as it now stands on disk; your unsaved changes were dropped.`, { timeout: 7000 });
}

// After a Save As, the saved file is the document: later saves go to it.
function adoptSavedFile(handle) {
  const wasEditable = editingAllowed;
  localFileHandle = handle;
  setEditingEnabled(true);
  if (!wasEditable && handle && handle.name) {
    const shown = handle.name.replace(/\.pdf$/i, "");
    userOverrodeName = true;
    serverFilename = shown;
    paintDisplayName(shown);
  }
}

// Save: the annotation set (and any rotation on screen) into the file.
// `badLayer` ({ set, clear }, 0-based pages) also marks or unmarks pages as
// having a bad text layer (no control of this viewer sets it now; the text
// reader's PDF pane does, through markBadLayerInBytes).
async function saveEditedPdf({ badLayer = null, said = "Saved" } = {}) {
  if (!saveEditsEl) return false;
  if (!pdfBytes) { statusEl.textContent = "PDF not loaded yet."; return false; }
  saveEditsEl.disabled = true;
  try {
    statusEl.textContent = "Saving…";
    const report = {};
    let edited = await buildEditedPdf({
      srcBytes: pdfBytes.slice(0),
      annotations: annotationSaveData(),
      report,
      badLayer,
    });
    if (report.covered) {
      toast(`${report.covered} edited paragraph${report.covered === 1 ? "'s" : "s'"} old text could not be found in the file's text (it may be drawn as shapes) and was painted over instead.`, { timeout: 8000 });
    }
    if (report.bookmarksMissed) {
      toast(`${report.bookmarksMissed} bookmark change${report.bookmarksMissed === 1 ? "" : "s"} could not be written: the PDF's own list of bookmarks reads differently.`, { kind: "error", timeout: 8000 });
    }
    // Rotation the user applied on screen is part of "my edits" too, so Save
    // writes it into the file rather than leaving the page sideways on disk.
    const rotated = pageRotation.any();
    if (rotated) edited = await applyRotationToBytes(edited, pageRotation.deltas());
    const ok = await writeOutPdf(edited, sanitizePdfFilename(serverFilename || "document"), { inPlace: true });
    if (ok) {
      // Reload from what was written: the annotations are now the file's own,
      // and the rotation is in the pages. OCR'd pages follow their pages.
      await reloadEditedBytes(edited, rotated ? rotationPlan(pageRotation.deltas()) : null, { keepPlace: true });
      Annots.markSaved();
      window.dispatchEvent(new Event("pdfviewer:saved")); // the text reader's PDF mode listens (pmSavedPdf)
      toast(said, { kind: "success", timeout: said === "Saved" ? undefined : 9000 });
    }
    statusEl.textContent = "";
    return ok;
  } catch (e) {
    console.error("[pdf-viewer] save failed:", e);
    statusEl.textContent = "Save failed.";
    toast(`Save failed: ${e.message || e}`, { kind: "error", timeout: 6000 });
    return false;
  } finally {
    saveEditsEl.disabled = false;
    syncUndoButtons();
  }
}

// Insert from file: merges other PDFs into this one, at the end or after the
// page on screen, and the result becomes the document.
async function combinePdfs() {
  if (!combineEl) return;
  if (!pdfBytes) { statusEl.textContent = "PDF not loaded yet."; return; }
  const files = await pickFiles({ multiple: true, accept: { "application/pdf": [".pdf"] }, description: "PDF" });
  if (!files || !files.length) return;
  const where = await Features.askInsertPosition(`Insert ${files.length === 1 ? `“${files[0].name}”` : `${files.length} files`}`);
  if (!where) return;
  combineEl.disabled = true;
  try {
    statusEl.textContent = "Combining…";
    const appendBytes = [];
    for (const f of files) appendBytes.push(await Features.openableBytes(new Uint8Array(await f.arrayBuffer())));
    const edited = await buildEditedPdf({
      srcBytes: pdfBytes.slice(0),
      annotations: annotationSaveData(),
      appendBytes,
      insertAt: where.at,
    });
    const ok = await writeOutPdf(edited, saveNameForDoc(), { inPlace: true });
    if (ok) {
      await reloadEditedBytes(edited);
      toast(`Inserted ${files.length} file${files.length === 1 ? "" : "s"}`, { kind: "success" });
    }
    statusEl.textContent = "";
  } catch (e) {
    console.error("[pdf-viewer] combine failed:", e);
    statusEl.textContent = "Combine failed.";
    toast("Combine failed — is one of the files password-protected or damaged?", { kind: "error" });
  } finally {
    combineEl.disabled = false;
  }
}

// Files from the user: the File System Access picker where there is one, a
// plain <input type=file> where there is not. Resolves an array of File.
function pickFiles({ multiple = false, accept = {}, description = "Files" } = {}) {
  if (window.showOpenFilePicker) {
    return window.showOpenFilePicker({ multiple, types: [{ description, accept }] })
      .then((hs) => Promise.all(hs.map((h) => h.getFile())))
      .catch((e) => { if (e && e.name === "AbortError") return null; throw e; });
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = multiple;
    input.accept = Object.entries(accept).flatMap(([mime, exts]) => [mime, ...exts]).join(",");
    input.addEventListener("change", () => resolve(input.files ? [...input.files] : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

if (saveEditsEl) saveEditsEl.addEventListener("click", () => saveEditedPdf());
if (combineEl)   combineEl.addEventListener("click", combinePdfs);

// Toolbar naming-mode dropdown writes a per-document override. The
// override is keyed by file URL and lives in chrome.storage.session, so
// it survives tab reload but dies on browser close. The override always
// wins over the global default; setOverride(fileUrl, null) clears it,
// but since the dropdown has no "use default" option that path is only
// reachable programmatically.
if (namingModeEl) {
  namingModeEl.addEventListener("change", async () => {
    const v = namingModeEl.value === "footer" ? "footer" : "source";
    perDocOverride = v;
    await setOverride(fileUrl, v);
    if (resolveEffectiveNamingMode()) {
      // Picking a mode for a local document lifts the "keep the on-disk name"
      // suppression, so this document joins the registry (or leaves it).
      syncDisambiguationEntry();
      applyNamingMode();
    }
  });
}

// React to override changes from other surfaces (e.g. a duplicate tab
// open on the same URL). The toolbar mirrors the new value.
onOverrideChange(fileUrl, (newOverride) => {
  perDocOverride = newOverride;
  if (resolveEffectiveNamingMode()) {
    if (namingModeEl) namingModeEl.value = namingMode;
    syncDisambiguationEntry();
    applyNamingMode();
  } else if (namingModeEl && namingModeEl.value !== namingMode) {
    namingModeEl.value = namingMode;
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.provider) {
    provider = changes.provider.newValue;
    providerEl.value = provider;
    if (pdfDoc) renderAllPages();
  }
  if (area === "sync" && changes.namingMode) {
    const v = changes.namingMode.newValue;
    globalNamingMode = v === "footer" ? "footer" : "source";
    // Only re-paint if no per-doc override is hiding the global change.
    if (!perDocOverride && resolveEffectiveNamingMode()) {
      if (namingModeEl) namingModeEl.value = namingMode;
      applyNamingMode();
    }
  }
  if (area === "sync" && changes.alterSource) {
    alterSource = !!changes.alterSource.newValue;
    // Recompute the source name and re-show it if source naming is active.
    if (!userOverrodeName && sourceRawName) {
      sourceDisplayName = computeSourceDisplay(sourceRawName);
      if (namingMode === "source") {
        serverFilename = sourceDisplayName;
        paintDisplayName(sourceDisplayName);
      }
    }
  }
  if (area === "local" && changes.citationRepo) {
    citationRepo = changes.citationRepo.newValue || {};
    if (pdfDoc) renderAllPages();
  }
  if (area === "sync" && changes.toaEnabledPdf) {
    toaOptionOn = changes.toaEnabledPdf.newValue !== false;
    applyToaEnabled();
    // Re-show with the current document's authorities without a full re-render.
    if (toaOptionOn && !linkingSuppressed && pdfDoc) {
      toaPanel.render(getAuthorities(citationRepo, provider), provider);
    }
  }
  // Excepting a site takes its links down right away on the web; a PDF it
  // served is no different, and the table goes with them. Taking the exception
  // off puts both back. Either way the link layers are built by a render, so
  // that is what re-runs.
  if (area === "sync" && changes.citationSiteExceptions) {
    const next = !!SiteRules &&
      SiteRules.isExceptedDocument(fileUrl, changes.citationSiteExceptions.newValue || []);
    if (next !== linkingSuppressed) {
      linkingSuppressed = next;
      applyToaEnabled();
      if (pdfDoc) renderAllPages();
      else updateLinkCount();
    }
  }
  if (area === "sync" && changes.autoOcr && changes.autoOcr.newValue && !ocrEnabled) {
    ocrEnabled = true;
    markOcrActive();
    if (pdfDoc) renderAllPages();
  }
});

// Cross-tab disambiguation: when another viewer tab registers a doc with
// the same canonical type, recompute and re-paint our display name. Only
// matters in "footer" mode — source-mode names are file-derived and
// disambiguation doesn't apply.
onCollisionUpdate((newDisplay) => {
  if (userOverrodeName) return;
  if (namingMode !== "footer") return;
  if (!newDisplay) return;
  paintDisplayName(newDisplay);
  serverFilename = newDisplay;
});

// Best-effort cleanup when the tab is closing so we don't leave a stale
// session entry around. (sweepStale runs on register too, so this is
// belt-and-suspenders.)
window.addEventListener("beforeunload", () => {
  unregisterEntry();
});

// Reset per-document state before rendering a new PDF (whether it arrived by
// URL fetch or as a local file). Shared by loadAndRender and loadLocalFile.
function resetForNewDocument() {
  // Another document: no longer one PDF open twice (twin-view.js).
  if (Twin) Twin.unlink();
  // New PDF -> drop the previous document's comments and markup (and their
  // undo history). renderAllPages also runs on zoom, where they are kept;
  // hence clearing here, not there.
  Annots.clear();
  docInfo = null;
  docAttachments = [];
  docSecurity = null;
  sourceBytes = null;
  pdfDisk = null;
  if (Find) Find.reset();
  if (Compare) Compare.clear();
  pagesTextReady = false;
  // …and with it every proposed redaction, and the span text they were found
  // in. A box belongs to the page it was drawn on, and this is another page.
  RD.clearRedactions();
  pageSpans.clear();
  updateRedactState();
  // New document → drop cached OCR boxes and tear down the recognizer worker.
  // (Deliberately here and not in renderAllPages, which also runs on zoom —
  // the per-page OCR cache is what makes zoom cheap, so it must survive zoom.)
  resetOcr();
  ocrFailureShown = false;
  ocrFailedPages = 0;
  ocrOutcome = "";
  scanHintShown = false;
  // New document → forget the previous one's per-page word counts, which are
  // what auto-scroll paces itself by.
  autoScroll.resetDocument();
  // New document → in one column it opens at its left edge (scrollX 0),
  // where a pleading's line numbers are.
  Object.assign(sideways, { mid: 0, edge: "start" });
  inkLeft.numbered.clear();
  inkLeft.text.clear();
  // Clear stashed bytes from any prior PDF. If the new load fails, the
  // Download button has nothing stale to save.
  pdfBytes = null;
  // Fresh document → fresh chance for footer/header extraction to win.
  userOverrodeName = false;
  // Allow thumbnails and bookmarks to re-render for the new document, and drop
  // any organize-mode state / cached thumbnails from the previous document.
  thumbsRendered = false;
  resetOrganizeState();
  pageRotation.resetDocument();
  exitFormMode();
  thumbDataUrlCache.clear();
  if (panelBookmarksEl) { finishBookmarkRename = null; bookmarkOutline = null; panelBookmarksEl.innerHTML = ""; delete panelBookmarksEl.dataset.loaded; bookmarksFit = null; }
  if (tabBookmarksEl)   tabBookmarksEl.hidden = true;
  switchTab("pages");
  // Drop any cached footer result from a previously-loaded PDF in this
  // tab and clear our session-registry entry. The new doc will register
  // its own entry once the footer pass completes; until then we don't
  // want stale collision data influencing other tabs.
  footerExtraction = null;
  _footerByPage.clear();
  pageStructures.clear();
  docParagraphs = [];
  exhibitPlan = null;
  printedPageOffset = null;
  pageOneCaptionTitle = "";
  captionOverrideName = null;
  docPartVol = null;
  docIsBareNotice = false;
  unregisterEntry();
}

// What pdf-lib reads out of the document on open (inspectDocument): its /Info,
// its attachments, and — the reason it is read at all — the annotations the
// comment tools can edit. Those are drawn by the annotation layer from then
// on, so pdf.js is told not to paint them (annotationStorage noView): the
// canvas and the layer would otherwise each draw one.
let docInfo = null;         // { title, author, … } from /Info
let docAttachments = [];    // [{ id, name, size, desc, page? }]
let docSecurity = null;     // { needsPassword, password, permissions, … } when it arrived encrypted
let docBadLayer = new Set(); // 1-based pages the file marks as having a bad text layer (pdf-edit.js, BAD_LAYER_KEY)
let sourceBytes = null;     // the file exactly as it came (Download hands out this)
// Past this size the parse is skipped: the document still opens and shows its
// annotations (pdf.js paints them), they just are not editable.
const INSPECT_MAX_BYTES = 120 * 1024 * 1024;

async function inspectAndImport() {
  let found = null;
  if (pdfBytes && pdfBytes.byteLength <= INSPECT_MAX_BYTES) {
    try { found = await inspectDocument(pdfBytes); } catch (e) { console.warn("[pdf-viewer] inspect failed:", e); }
  }
  docInfo = found ? found.info : null;
  docAttachments = found ? found.attachments : [];
  docHasForm = !!(found && found.hasForm);
  docBadLayer = found && found.badLayer ? found.badLayer : new Set();
  const list = found ? found.annotations : [];
  try {
    for (const a of list) if (a.origRef) pdfDoc.annotationStorage.setValue(a.origRef, { noView: true, noPrint: true });
  } catch (e) { console.warn("[pdf-viewer] could not hide imported annotations:", e); }
  Annots.load(list);
  updateFormMenuItem();
  syncAttachmentsRail();
}

// Resolve the document's display/download name from page text alone — no
// rendering. Reads the footer band of pages 1–2 and the page-1 caption via
// getTextContent (which executes in the PDF.js worker, independent of whether
// this iframe is visible), then runs the same title-resolution the render loop
// uses. Called early in renderBytes so hidden background tabs name themselves
// without waiting to be shown. Safe to run again during the render pass.
async function resolveNameEarly() {
  try {
    _footerByPage.clear();
    pageOneCaptionTitle = "";
    const last = Math.min(2, pdfDoc.numPages);
    for (let pn = 1; pn <= last; pn++) {
      const page = await pdfDoc.getPage(pn);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      _footerByPage.set(pn, footerLines(textContent, viewport));
      if (pn === 1) pageOneCaptionTitle = captionTitle(textContent, viewport);
    }
    tryResolveFooterTitle();
    // Bare-notice check. A title that resolved to "Motion" via a "Notice of
    // Motion" form stays "Motion" only if the document cites at least one CASE
    // or runs more than 8 pages; otherwise it's just the notice pages and
    // names "Notice of Motion". Statute/rule recitals ("pursuant to CCP
    // § 1005") don't count. The scan reads page text via the worker
    // (hidden-tab safe) and stops at the first case cite — a real combined
    // motion hits one within its first few memorandum pages.
    if (footerExtraction && footerExtraction.canonical === "Motion" &&
        /\bnotice\s+of\s+motion\b/i.test(footerExtraction.raw || "") &&
        pdfDoc.numPages <= 8) {
      docIsBareNotice = !(await documentHasCaseCitation());
      if (docIsBareNotice) tryResolveFooterTitle(); // re-resolve; applyParsedTitle downgrades
    }
  } catch (e) {
    // Non-fatal: the render loop will retry name resolution once it runs.
    console.warn("[pdf-viewer] early name resolution failed:", e);
  }
}

// True if any page of the current document contains a detectable CASE
// citation. Statutes/rules/CACI are ignored (see the bare-notice rule). Scans
// page-by-page and short-circuits on the first hit, so citation-rich
// documents bail out fast.
async function documentHasCaseCitation() {
  for (let pn = 1; pn <= pdfDoc.numPages; pn++) {
    const page = await pdfDoc.getPage(pn);
    const tc = await page.getTextContent();
    let txt = "";
    for (const it of tc.items) {
      if (typeof it.str === "string") txt += it.str + (it.hasEOL ? "\n" : " ");
    }
    try {
      if (findAllCitations(txt).some((c) => c.kind === "case")) return true;
    } catch { /* keep scanning */ }
  }
  return false;
}

// Render a PDF from raw bytes. `sourceName`, when given (local files know their
// filename directly), seeds the source-mode display name.
async function renderBytes(buf, { sourceName } = {}) {
  if (sourceName) setDisplayName(sourceName);
  // Stash a copy for the Download handler. PDF.js takes ownership of the
  // buffer it's handed (some versions transfer it), so we keep our own.
  sourceBytes = buf.slice(0);
  pdfBytes = buf.slice(0);
  // Pages OCR'd on an earlier visit are saved under a hash of these bytes;
  // hashing runs alongside the parse.
  const ocrSaved = openOcrDocument(pdfBytes);
  // The document's fonts go into a document of their own (pdf-fonts.js), and
  // so every page of it is drawn on one of that document's canvases.
  const loadingTask = pdfjsLib.getDocument({ data: buf, ownerDocument: fontDocument() });
  // A password-protected document asks for its password; a wrong one asks
  // again, and Cancel leaves the viewer empty with a line saying why.
  let typedPassword = "";
  loadingTask.onPassword = (update, reason) => {
    const retry = reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD;
    Features.askPassword({ retry, name: filenameEl.textContent }).then((pw) => {
      if (pw == null) { loadingTask.destroy(); return; }
      typedPassword = pw;
      update(pw);
    });
  };
  try {
    pdfDoc = await loadingTask.promise;
  } catch (e) {
    if (e && (e.name === "PasswordException" || /destroyed|password/i.test(e.message || ""))) {
      statusEl.textContent = "";
      Features.showLocked();
      throw Object.assign(new Error("This document needs its password to open."), { quiet: true });
    }
    throw e;
  }
  // Encrypted (with or without an open password): everything that writes the
  // file works on the plain bytes, and a save puts the protection back.
  const opened = await Features.openEncrypted(pdfBytes, typedPassword);
  if (opened) { pdfBytes = opened.bytes; docSecurity = opened.security; }
  syncSecurityTools();
  // The annotations the tools can edit, the form, the attachments and /Info,
  // before the first paint, so nothing is drawn twice.
  await inspectAndImport();
  // Resolve the document's name from its text BEFORE rendering. getTextContent
  // runs in the PDF.js Web Worker, so it completes even when this viewer lives
  // in a hidden (display:none) iframe — where Chrome suspends canvas rendering
  // and rAF. This is what lets every open tab show its real name (and download
  // under it) without being clicked. The later render pass re-runs the same
  // resolution once geometry is real; it's idempotent.
  await resolveNameEarly();
  // A scan OCR'd before opens with its text back, without the button — the
  // saved pages are shown, not recognized again.
  if (await ocrSaved && !ocrEnabled) { ocrEnabled = true; markOcrActive(); }
  statusEl.textContent = `Rendering ${pdfDoc.numPages} pages…`;
  // Fit width / fit page are measured against this document's first page.
  if (zoomMode) {
    pageViewportByNum.clear();
    try { pageViewportByNum.set(1, (await pdfDoc.getPage(1)).getViewport({ scale: 1 })); } catch { /* guess */ }
    currentScale = scaleForMode(zoomMode) || currentScale;
  }
  await renderAllPages();
  statusEl.textContent = "";
  updatePageIndicator();
  syncZoomLabel();
  if (thumbnailPanelEl.classList.contains("open")) refreshOpenPanel();
}

async function loadAndRender() {
  if (!fileUrl) {
    statusEl.textContent = "No file specified.";
    return;
  }
  resetForNewDocument();
  try {
    statusEl.textContent = "Downloading…";
    // Fetch the PDF ourselves (instead of letting PDF.js fetch by URL) so we
    // can read the Content-Disposition header. Many sites — including
    // e-court systems — serve PDFs from URLs that don't contain the real
    // filename and only expose it via this header. Using `credentials:
    // include` ensures session cookies are sent, matching what the user's
    // browser would do for the original link. A link that answers with a web
    // page (SharePoint's viewer, a sign-in page) is not handed to pdf.js,
    // which would only say "Invalid PDF structure" (web-pdf.js).
    const got = await fetchPdf(fileUrl, fetch);
    if (got.notPdf) { openAsTheSiteServesIt(got.resp); return; }
    const resp = got.resp;

    const cd = resp.headers.get("Content-Disposition");
    const fromHeader = filenameFromContentDisposition(cd);
    if (fromHeader) {
      // Updates filenameEl, document.title, and serverFilename — see
      // setDisplayName for the contract.
      setDisplayName(fromHeader);
    }

    const buf = got.buf;
    // A file:// document: what Save's picker is checked against, should it be
    // pointed at this same file (pickedOverChanged).
    if (isLocalDocument) pdfDisk = { key: "", sha: documentKey(new Uint8Array(buf).slice(0)) };
    await renderBytes(buf);
    window.dispatchEvent(new Event("pdfviewer:loaded"));
  } catch (err) {
    if (!err.quiet) {
      console.error(err);
      statusEl.textContent = "Error: " + err.message;
      toast(`Could not open the PDF: ${err.message}`, { kind: "error", timeout: 8000 });
    }
  }
}

// The link answered with a web page rather than a PDF, even after asking
// SharePoint for the file itself. In the extension the tab goes on to the link
// with the bypass token, so the site shows it the way it does without the
// viewer (its own viewer, or its sign-in page) instead of an error; the hosted
// app cannot go around itself, so it says what came back.
function openAsTheSiteServesIt(resp) {
  const type = ((resp && resp.headers.get("Content-Type")) || "").split(";")[0].trim();
  const what = type ? `a ${type} page` : "something other than a PDF";
  if (location.protocol === "chrome-extension:" && /^https?:/i.test(fileUrl)) {
    statusEl.textContent = `This link served ${what}, not the PDF file. Opening it the way the site shows it…`;
    const sep = fileUrl.includes("?") ? "&" : "?";
    location.replace(fileUrl + sep + "citationlinker=skip");
    return;
  }
  statusEl.textContent = `Error: this link served ${what}, not a PDF file.`;
  toast(`Could not open the PDF: the link served ${what}, not a PDF file.`, { kind: "error", timeout: 8000 });
}

// Render a local File object directly (no network). Used by the PWA shell when
// a PDF is opened from disk (OS file handler, Open button, or drag-and-drop),
// so cross-origin/CORS never enters the picture. Exposed on window for the
// web glue; unused (but harmless) inside the extension.
async function loadLocalFile(file, handle) {
  if (!file) return;
  resetForNewDocument();
  // A local/downloaded file → editable. Keep the writable handle (if the app
  // provided one) so Save can overwrite the same file in place.
  localFileHandle = handle || null;
  setEditingEnabled(true);
  // Opened from disk, exactly like a file:// document in the extension: the
  // name it already has is the name it keeps.
  isLocalDocument = true;
  resolveEffectiveNamingMode();
  if (namingModeEl) namingModeEl.value = namingMode;
  try {
    statusEl.textContent = "Reading…";
    // Copy into a Uint8Array created in THIS realm. When the viewer runs in an
    // iframe (the PWA's tab bar), the File is handed in from the parent window,
    // so file.arrayBuffer() returns a parent-realm ArrayBuffer that PDF.js's
    // cross-realm instanceof checks would reject. A same-realm byte copy is
    // always accepted.
    const ab = await file.arrayBuffer();
    const bytes = new Uint8Array(ab.byteLength);
    bytes.set(new Uint8Array(ab));
    pdfDisk = { key: handle ? fileStamp(file) : "", sha: documentKey(bytes.slice(0)) };
    await renderBytes(bytes, { sourceName: file.name });
    window.dispatchEvent(new Event("pdfviewer:loaded")); // side by side looks whether the other side is this same PDF
  } catch (err) {
    if (!err.quiet) {
      console.error(err);
      statusEl.textContent = "Error: " + err.message;
      toast(`Could not open the PDF: ${err.message}`, { kind: "error", timeout: 8000 });
    }
  }
}
window.__pdfViewerLoadLocal = loadLocalFile;

// Whether this tab holds changes that are not in the file yet — the PWA shell
// asks before closing a tab, and a reload or a closed window is warned below.
window.__pdfViewerHasUnsaved = () => Annots.hasUnsaved();
// …and Save, as the button does, true where it was written: the text reader's
// Re-run PDF-Linker saves every PDF open in its PDF mode before the run.
window.__pdfViewerSave = () => saveEditedPdf();
window.addEventListener("beforeunload", (e) => {
  // The copy of a PDF open twice leaves the asking to the viewer it came from.
  if (Annots.hasUnsaved() && !(Twin && Twin.isSecond())) { e.preventDefault(); e.returnValue = ""; }
});

// Re-render at the current zoom. The PWA tab shell calls this when a tab that
// was loaded while hidden (display:none, so overlays landed with zero geometry)
// is first shown, so citation links / highlights / form fields get correct
// positions. Naming already resolved during the hidden render — this is only
// about overlay geometry.
window.__pdfViewerReflow = () => { if (pdfDoc) renderAllPages(); };

// The PWA shell moves a tab into a window of its own by opening the document
// again there, so it asks what to open and where the reader was: the file
// this viewer saves to (after a Save As, not the one it was opened from) and
// the page on screen. A document goes to its new window as it stands on disk,
// which is why the shell only moves one with nothing unsaved.
window.__pdfViewerSource = () => ({ handle: localFileHandle, page: pdfDoc ? visiblePageNumber() : 0 });
window.__pdfViewerGoToPage = (pn) => goToPage(pn);
// The document on screen as a file, for a second copy of it side by side: the
// bytes this viewer works on (opened, where the file has a password), its
// unsaved comments following through the link (twin-view.js). Null with none.
window.__pdfViewerCopy = () => (pdfBytes && pdfDoc
  ? { name: openDocFileName() || `${serverFilename || filenameEl.textContent || "document"}.pdf`, handle: localFileHandle, file: new File([pdfBytes.slice(0)], openDocFileName() || `${serverFilename || "document"}.pdf`, { type: "application/pdf" }), page: visiblePageNumber() }
  : null);

// The text reader's PDF mode (text-reader.js, "PDF mode") drives the viewer
// it embeds through these: how many pages there are and whether each page's
// text is in yet (a find waits on it), Find opened on a match of a given page,
// and auto-scroll carried from the end of one PDF into the next.
window.__pdfViewerPageCount = () => (pdfDoc ? pdfDoc.numPages : 0);
window.__pdfViewerVisiblePage = () => (pdfDoc ? visiblePageNumber() : 0);
window.__pdfViewerFind = (q, opts, dir, pn) => (Find ? Find.openAt(q, opts, dir, pn) : 0);
window.__pdfViewerFindQuery = () => (Find && Find.isOpen() ? Find.current() : null);
window.__pdfViewerAutoScroll = { on: () => autoScroll.isEnabled(), resume: () => autoScroll.resume(), pause: () => autoScroll.pause() };

// Test hook: build the citation for the current selection (used by e2e checks).
window.__pdfViewerBuildCitation = () => buildCitationReference();

// The PWA shell calls this before tearing down a tab's iframe. Removing an
// iframe discards its document WITHOUT firing beforeunload, so without this
// explicit hook the closed tab's registry entry would linger in the shared
// sessionStorage and keep influencing sibling tabs' disambiguation.
window.__pdfViewerUnregister = () => { try { unregisterEntry(); } catch { /* ok */ } };

// ── Side by side ─────────────────────────────────────────────────────────────
// A second PDF beside this one, in a viewer of its own (split-view.js). The
// page holding this viewer lays the two out and sets __pdfSplitHost on it:
// PDF mode in the text reader, the app's tab, or split.html. A viewer in a tab
// of its own (the extension) has no host, so it moves to split.html with its
// PDF: by address, or a dropped file kept in IndexedDB on the way. The page is
// left as any page is left, so unsaved changes are asked about first
// (beforeunload above).
const splitToggleEl = document.getElementById("split-toggle");
async function toggleSideBySide() {
  const host = window.__pdfSplitHost;
  if (host) { host.toggle(); return; }
  if (window.top !== window) { toast("Side by side is not available here.", { kind: "error" }); return; }
  const to = new URL("split.html", location.href);
  if (fileUrl) to.searchParams.set("file", fileUrl);
  else if (pdfBytes) {
    try {
      const file = localFileHandle ? await localFileHandle.getFile() : new File([pdfBytes.slice(0)], serverFilename || "document.pdf", { type: "application/pdf" });
      await stashFile({ file, handle: localFileHandle || null });
      to.searchParams.set("stash", "1");
    } catch (e) {
      toast(`Could not open side by side: ${e.message || e}`, { kind: "error" });
      return;
    }
  }
  location.assign(to.href);
}
if (splitToggleEl) splitToggleEl.addEventListener("click", toggleSideBySide);
// The host says whether the split is open, and whether this is its second side.
// Side by side a page wider than its half stands with its blank left margin
// out, not its words (inkLeft, by the sideways hold).
// A half too narrow for the numbers and the whole line is zoomed out to fit
// them (fitInkSoon).
const inkLeft = { split: false, numbered: new Map(), text: new Map() };
window.__pdfViewerSplitShown = (on, second, side = "right") => {
  if (inkLeft.split !== !!on) {
    inkLeft.split = !!on;
    // The viewer may be told before the hold below it has been set up.
    try { holdSideways(); fitInkSoon(); } catch { /* held when the pages land */ }
  }
  if (!splitToggleEl) return;
  splitToggleEl.setAttribute("aria-pressed", String(!!on));
  splitToggleEl.title = !on ? "Side by side — open a second PDF beside this one"
    : `Side by side — show another PDF on the ${side === "left" ? "left" : "right"}, or close side by side`;
};

async function renderAllPages() {
  // Cancel any previous in-flight render (zoom-while-rendering, or Download
  // clicked mid-render). The signal is checked between pages and passes; we
  // don't try to interrupt a single getPage()/render() that's already running.
  if (renderAbort) renderAbort.abort();
  renderAbort = new AbortController();
  const { signal } = renderAbort;

  // Fresh footer-title promise. The Download handler awaits this if the
  // user clicks before pages 1–2 have rendered. It always resolves (never
  // rejects) — if no title is found, callers fall back to Content-Disposition
  // or the URL-derived name.
  footerTitleResolved = new Promise((res) => { _resolveFooterTitle = res; });

  // Auto-scroll must not run while #pages is empty — the document height
  // collapses to nothing, which would read as "reached the end".
  autoScroll.beginRender();

  pagesTextReady = false;
  forgetPageDrawing();
  Annots.detachAll();
  // A smooth jump still under way was headed among the old pages, and the
  // sideways hold is asked once a frame while the pages land.
  sideways.jump = false;
  holdWhileBuilding(signal);
  // A rebuild that puts the reader back (a zoom, a rotation: restoreScroll)
  // holds the column at its old height while the pages are rebuilt, so the
  // window is not dropped to the top of the document in the moment #pages is
  // empty, before the page being read is back to be scrolled to.
  const holdHeight = restoreScroll ? pagesEl.offsetHeight : 0;
  pagesEl.style.minHeight = holdHeight ? `${holdHeight}px` : "";
  pagesEl.innerHTML = "";
  measurePageWidths();
  totalLinks = 0;
  _footerByPage.clear();
  pageStructures.clear();

  resetDocument({ repo: citationRepo, provider });
  if (RecordLinks) RecordLinks.reset();

  // Pass 1a: every page, in place and sized, drawn as it nears the screen.
  // We hold per-page DOM refs so the passes below can fill the right divs.
  const pageRefs = [];
  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      if (signal.aborted) return;
      const refs = await buildPageShell(pageNum);
      if (signal.aborted) return;
      attachPageTools(refs);
      pageRefs.push(refs);
    }
  } finally {
    // Landed, abandoned or stopped by a page that failed to load: the hold's
    // frame loop ends and the observer is back.
    if (sideways.building === signal) { sideways.building = null; watchSideways(); }
    if (holdHeight && !signal.aborted) pagesEl.style.minHeight = "";
  }
  // Every page in place, the column as wide as it will be: held once more.
  // A page being read that fits the room is held at the left edge from here,
  // as at a new document, so a zoom past the room or a room narrowed past it
  // keeps its left edge in view and puts its right side out.
  holdSideways();
  if (sidewaysHeld()) {
    const read = pageWrapperFor(visiblePageNumber());
    if (read && read.getBoundingClientRect().width <= sidewaysRoom().width + 1) sideways.edge = "start";
  }
  if (Find) Find.pagesRebuilt();
  if (Compare) Compare.pagesRebuilt();
  // The whole document is on screen and measurable, text or not.
  autoScroll.endRender();

  // Pass 1b: each page's text. A page with its own text gets it now; a scan
  // waiting on OCR is recognized after, the page nearest the one being read
  // first, while the rest of the document stays on screen around it.
  let footerPassDone = false;
  const footerPass = () => {
    // Capture the footer band of the first two pages so we can detect a
    // running-footer title. We only look at those — that's enough signal
    // and avoids slowing renders of long documents.
    const [p1, p2] = pageRefs;
    if (footerPassDone || !p1 || !p1.textContent || (p2 && !p2.textContent)) return;
    footerPassDone = true;
    for (const refs of [p1, p2]) {
      if (refs && refs.textContent && refs.viewport) {
        _footerByPage.set(refs.pageNumber, footerLines(refs.textContent, refs.viewport));
      }
    }
    if (p1.viewport) pageOneCaptionTitle = captionTitle(p1.textContent, p1.viewport);
    tryResolveFooterTitle();
    logPdfHistory();
    // Whether or not a title was found, the footer pass is now complete.
    // Unblock any Download handler that's waiting.
    if (_resolveFooterTitle) { _resolveFooterTitle(); _resolveFooterTitle = null; }
  };

  const ocrQueue = [];
  for (const refs of pageRefs) {
    if (signal.aborted) return;
    if (ocrAsked) showOcrStage(signal, `Checking which pages need OCR · page ${refs.pageNumber} of ${pageRefs.length}`, (refs.pageNumber - 1) / pageRefs.length);
    refs.textContent = await refs.page.getTextContent();
    if (signal.aborted) return;
    // Which pages Recognize text reads (ocr.js): next to no text; an
    // INVISIBLE text layer too garbled to be the page's words (read instead;
    // text drawn visibly garbled is left, its picture no better); or a scrap
    // of text, an e-filing stamp, over a picture covering the page (read, the
    // stamp kept). The operator list is asked only where the text has garbled
    // characters at all.
    const garbled = pageTextIsGarbled(refs.textContent) && (await invisibleTextGarbled(refs.page, pdfjsLib.OPS));
    if (signal.aborted) return;
    // A page marked as having a BAD TEXT LAYER (the text reader's PDF pane)
    // is read from its picture whatever Recognize text is set to: the owner
    // said the words it shows are right and the words under them are not.
    if (docBadLayer.has(refs.pageNumber)) { refs.keepText = null; refs.textContent = null; ocrQueue.push(refs); continue; }
    if (ocrEnabled) {
      if (pageNeedsOcr(refs.textContent) || garbled) { refs.keepText = null; refs.textContent = null; ocrQueue.push(refs); continue; }
      if (sparseText(refs.textContent) && (await pageIsScan(refs.page, pdfjsLib.OPS))) {
        if (signal.aborted) return;
        refs.keepText = refs.textContent; refs.textContent = null; ocrQueue.push(refs); continue;
      }
    }
    refs.pageWrapper.classList.toggle("no-text", pageNeedsOcr(refs.textContent) || garbled);
    await pageTextFromPdf(refs);
    footerPass();
  }
  if (signal.aborted) return;
  if (Find) Find.pagesRebuilt();
  if (Compare) Compare.pagesRebuilt();

  if (!ocrQueue.length && ocrEnabled) {
    // No page is a scan: said, or the pressed button is the only sign that
    // anything was asked. A toast only where Recognize text was clicked.
    if (ocrAsked || ocrProgressOwner === OCR_STARTING) hideOcrProgress(ocrProgressOwner);
    if (!ocrOutcome) setOcrOutcome("Every page already has text, so nothing was recognized");
    if (ocrAsked) {
      ocrAsked = false;
      toast("Every page of this document already has text — there was nothing to recognize.", { timeout: 6000 });
    }
  }
  if (ocrQueue.length) {
    const total = ocrQueue.length;
    const failedBefore = ocrFailedPages;
    try {
      while (ocrQueue.length) {
        const here = visiblePageNumber();
        let pick = 0;
        for (let i = 1; i < ocrQueue.length; i++) {
          if (Math.abs(ocrQueue[i].pageNumber - here) < Math.abs(ocrQueue[pick].pageNumber - here)) pick = i;
        }
        const [refs] = ocrQueue.splice(pick, 1);
        showOcrProgress(signal, total - ocrQueue.length - 1, total, refs.pageNumber);
        await pageTextFromOcr(refs);
        if (signal.aborted) return;
        footerPass();
        if (Find) Find.pagesRebuilt();
        if (Compare) Compare.pagesRebuilt();
      }
    } finally {
      hideOcrProgress(signal);
    }
    // Every queued page was read (a render cut short returned above).
    const failed = ocrFailedPages - failedBefore, read = total - failed;
    setOcrOutcome(`Text recognized on ${read} of ${pageRefs.length} page${pageRefs.length === 1 ? "" : "s"}` +
      (failed ? `; ${failed} could not be read` : "") +
      (read + failed < pageRefs.length ? "; the rest already had text" : ""));
    if (ocrAsked) {
      ocrAsked = false;
      toast(`${ocrOutcome}.`, { kind: failed ? "error" : "success", timeout: 6000 });
    }
  }
  footerPass();
  pagesTextReady = true;

  // The linker reads the document in page order, whichever order the pages
  // were read in.
  for (const refs of pageRefs) {
    ingestPage(refs.pageNumber, refs.textContent, { italicFontNames: refs.italicFontNames });
  }
  // Page structures (line numbers, paragraph markers) likewise.
  const structures = [...pageStructures].sort((a, b) => a[0] - b[0]);
  pageStructures.clear();
  for (const [pn, st] of structures) pageStructures.set(pn, st);

  // Assemble the doc-wide numbered-paragraph sequence from the per-page markers
  // captured during render — used to decide page:line vs ¶ references.
  finalizeReferenceStructure();

  // Pass 2: run document-wide detection (resolves supra across pages).
  const totalCites = runDetection();
  void totalCites;
  // Bare-notice re-check (post-render authority): the early worker-side scan
  // can't see OCR'd text, so re-test with the full ingested document. A
  // "Notice of Motion (and Motion)" of 8 pages or fewer with no case citation
  // renames to "Notice of Motion" here.
  if (!docIsBareNotice &&
      footerExtraction && footerExtraction.canonical === "Motion" &&
      /\bnotice\s+of\s+motion\b/i.test(footerExtraction.raw || "") &&
      pdfDoc && pdfDoc.numPages <= 8 && !hasCaseCitation()) {
    docIsBareNotice = true;
    tryResolveFooterTitle();
  }

  // A document served by an excepted site is left unlinked, and with nothing
  // linked there is no table to list: the panel is emptied rather than filled.
  // Detection still ran above — the smart filename is drawn from the same pass.
  if (linkingSuppressed) {
    if (toaPanel) toaPanel.render([], provider);
  } else {
    // Feed the Table of Authorities panel (deduped authorities for this doc).
    if (toaPanel) toaPanel.render(getAuthorities(citationRepo, provider), provider);

    // Pass 3: place links on each page — the page being read first and the
    // rest outward from it, handing the thread back between pages once a few
    // milliseconds have gone. Done in one sitting, page order, a long brief
    // held the thread for seconds, and a page scrolled to in that time stayed
    // blank until the last page had its links.
    const here = visiblePageNumber();
    const order = [...pageRefs].sort((a, b) =>
      Math.abs(a.pageNumber - here) - Math.abs(b.pageNumber - here) || a.pageNumber - b.pageNumber);
    let slice = performance.now();
    for (const refs of order) {
      if (signal.aborted) return;
      if (performance.now() - slice > 12) {
        await new Promise((r) => setTimeout(r, 0));
        if (signal.aborted) return;
        slice = performance.now();
      }
      totalLinks += placeLinksForPage(
        refs.pageNumber, refs.textLayerDiv, refs.linkLayerDiv
      );
    }
  }

  if (signal.aborted) return;
  // The record cites of a party's brief, where a host reads them.
  if (RecordLinks) RecordLinks.place(pageRefs);

  // (The selection handlers, comments and redaction boxes were attached with
  // each page in pass 1a. After a zoom every layer is rebuilt from scratch,
  // but comments and redactions live in PDF coordinates, so attaching them
  // simply redraws them onto the new pages.)
  updateLinkCount();
}

// Extract and set the filename from the document footer. Whether this
// actually becomes the visible name depends on the namingMode preference:
// in "footer" mode it replaces the source-derived name; in "source" mode
// (the default) the extraction is still cached for the disambiguation
// registry but isn't shown.
// Extract the footer title from the cached footer-band text on pages 1-2,
// run it through the rule engine, cache the structured result, register
// it for cross-tab disambiguation, and re-paint if footer mode is active.
//
// Runs regardless of the user's naming-mode preference, because:
//   1. The structured result (canonical/target/party) is needed for the
//      disambiguation registry — sibling tabs need to know we exist even
//      if we're displaying our source name.
//   2. Flipping the toggle from "source" to "footer" should be instant,
//      not require re-rendering pages 1-2.
// Reject OCR-garbage footer titles so we fall back to the (clean) source name.
// On scanned / clerk-stamped PDFs the footer band sometimes yields gibberish —
// "c ,-/z!h 1 1 iUwN4QT", "I!%$(! $%#1 ...", run-together OCR words like
// "ANDINSTALLMENTPAYMENTS", or form codes like "SCLAC CIV 298 Rev." — that
// never make good document names. Signals:
//   1. letters are too small a share of the text (symbol/digit noise);
//   2. an implausibly long unbroken alphabetic run (merged OCR words; real
//      legal words top out around 16 chars);
//   3. too few vowels among the letters (consonant-soup OCR / form codes).
function looksLikeGibberishTitle(title) {
  const t = String(title || "").trim();
  const nonSpace = t.replace(/\s/g, "");
  if (!nonSpace) return true;
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters.length / nonSpace.length < 0.55) return true;
  const longestRun = (t.match(/[A-Za-z]+/g) || [])
    .reduce((mx, w) => Math.max(mx, w.length), 0);
  if (longestRun > 20) return true;
  if (letters.length >= 6) {
    const vowels = (letters.match(/[aeiou]/gi) || []).length;
    if (vowels / letters.length < 0.30) return true;
  }
  return false;
}

// Build footerExtraction from a parsed title + its raw text, register it for
// cross-tab disambiguation, and repaint. `source` labels the tooltip.
function applyParsedTitle(parsed, rawTitle, source) {
  // Bare notice: a "Notice of Motion (and Motion)" title parses to "Motion",
  // but when the document has been found to be only the procedural notice
  // (no case citation and ≤ 8 pages) it names as "Notice of Motion". Applied
  // here — the choke point every (re-)resolution passes through — so later
  // re-renders can't flip the name back to "Motion".
  if (parsed.canonical === "Motion" && docIsBareNotice &&
      /\bnotice\s+of\s+motion\b/i.test(rawTitle || "")) {
    parsed = { ...parsed, canonical: "Notice of Motion" };
  }
  let displayName;
  if (parsed.canonical) {
    displayName = parsed.canonical;
  } else {
    const withoutExt = rawTitle.replace(/\.pdf$/i, "");
    displayName = simplifyName(withoutExt) || withoutExt || "PDF";
  }
  footerExtraction = {
    displayName,
    canonical: parsed.canonical,
    target: parsed.target,
    party: parsed.party,
    partyLabel: parsed.partyLabel,
    partyName: parsed.partyName,
    partVol: docPartVol,
    raw: rawTitle,
  };
  syncDisambiguationEntry();
  // The tooltip explains where a displayed footer/caption name came from. A
  // document keeping its on-disk name isn't showing one, so it doesn't get it.
  if (!keepSourceNameAsIs) {
    filenameEl.title = `Title recovered from document ${source}: ${rawTitle}`;
  }
  applyNamingMode();
}

// Publish (or withhold) this document's footer identity in the cross-tab
// disambiguation registry. A document keeping its on-disk name isn't displaying
// a canonical name, so it must not push a sibling tab into qualifying its own.
// Called whenever the extraction or the suppression changes.
function syncDisambiguationEntry() {
  if (keepSourceNameAsIs) { unregisterEntry(); return; }
  const e = footerExtraction;
  if (!e || !e.canonical) return;
  registerEntry({
    canonical: e.canonical,
    target: e.target,
    party: e.party,
    partyLabel: e.partyLabel,
    partyName: e.partyName,
    partVol: e.partVol,
  });
}

function tryResolveFooterTitle() {
  const p1 = _footerByPage.get(1) || [];
  const p2 = _footerByPage.get(2) || [];

  // Part/volume designator ("VOLUME 1 OF 3", "Part II") from the caption or the
  // footer band. Computed before any branch below so every naming path —
  // caption override, footer title, source fallback — carries it.
  const footerBandText = [...p1, ...p2].map((l) => l.text || "").join(" ");
  docPartVol = extractPartVolume(pageOneCaptionTitle) || extractPartVolume(footerBandText);

  // Caption override (highest priority): a page-1 caption whose title leads with
  // "Declaration" (before any "Motion") IS a declaration — regardless of the
  // footer running title (which often shows only the opposition/motion it
  // supports) or the source filename. Guarded by a real declarant name so a
  // stray caption read can't misfire.
  if (pageOneCaptionTitle && captionSaysDeclaration(pageOneCaptionTitle)) {
    const capParsed = extractTitle(pageOneCaptionTitle);
    if (capParsed.canonical && /\bDecl\.?/.test(capParsed.canonical)) {
      captionOverrideName = capParsed.canonical; // wins over footer AND source
      applyParsedTitle(capParsed, pageOneCaptionTitle, "caption");
      return;
    }
  }

  // Short-document notice: a caption that leads with "Notice of …" in a document
  // under 4 pages is just the procedural notice — not the underlying motion — so
  // name it as the notice, overriding footer/source (and the usual
  // "Notice of Motion → Motion" collapse, which only holds for the full motion).
  if (pageOneCaptionTitle && pdfDoc && pdfDoc.numPages < 4) {
    const noticeName = captionNoticeName(pageOneCaptionTitle);
    if (noticeName) {
      captionOverrideName = noticeName;
      applyParsedTitle({ canonical: noticeName }, pageOneCaptionTitle, "caption");
      return;
    }
  }

  // Amended-complaint ordinal from the caption: a complaint's caption states
  // whether it's the First/Second/Third Amended Complaint even when the footer
  // or source say only "Complaint" / "Amended Complaint". When the caption's own
  // document type is an amended complaint (FAC/SAC/TAC), use it. (This only
  // fires when the caption IS a complaint — a demurrer/opposition "… to First
  // Amended Complaint" parses to Demurrer/Opposition, not FAC.)
  if (pageOneCaptionTitle) {
    const capParsed = extractTitle(pageOneCaptionTitle);
    if (capParsed.canonical === "FAC" || capParsed.canonical === "SAC" || capParsed.canonical === "TAC") {
      captionOverrideName = capParsed.canonical;
      applyParsedTitle(capParsed, pageOneCaptionTitle, "caption");
      return;
    }
  }

  // A footer line that begins with the word "Type" — ignoring any leading
  // punctuation, e.g. "(TYPE OR PRINT NAME)" — is a fillable signature-block
  // label. It marks this as a blank Judicial Council / court form rather than
  // a real filing, so we don't try to derive a title from it: fall back to the
  // source name.
  //
  // We scan the raw footer LINES rather than the single chosen title because
  // the form's running title (e.g. the repeated "MEMORANDUM OF COSTS
  // (SUMMARY)" band on an MC-010) would otherwise win and mask the label.
  const isTypeLabel = (l) => /^[^A-Za-z]*type\b/i.test((l.text || "").trim());
  if (p1.some(isTypeLabel) || p2.some(isTypeLabel)) return;

  const rawTitle = chooseTitleFromFooters(p1, p2);
  if (!rawTitle) return;

  // OCR-garbage footer text, or a blank Word template placeholder, is not a
  // real title — fall back to the source name rather than display nonsense.
  if (looksLikeGibberishTitle(rawTitle)) return;
  if (/^pleading title\b/i.test(rawTitle.trim())) return;

  // New rule engine first — produces structured output we can disambiguate
  // against sibling tabs. Falls back to the legacy simplifyName-only flow
  // when the new engine can't identify a document type (covers exotic
  // titles like cover-page memo headings that don't follow the canonical
  // motion/decl/complaint vocabulary).
  // New rule engine; applyParsedTitle falls back to simplifyName for exotic
  // titles the engine can't classify, and handles register/repaint.
  applyParsedTitle(extractTitle(rawTitle), rawTitle, "footer");
}

function logPdfHistory() {
  if (!fileUrl) return;
  // The document URL is intentionally NOT recorded. Each opened PDF gets a
  // random in-memory id so this session can update its finalName later
  // (rename / naming-mode change); it is not derived from or tied to the URL.
  currentHistoryId = (crypto.randomUUID && crypto.randomUUID()) ||
    String(Date.now()) + Math.random().toString(36).slice(2);
  const entry = {
    id:          currentHistoryId,
    sourceTitle: sourceDisplayName || "",
    // The filename as the server sent it (extension stripped), kept beside
    // the display name so the history shows what the source-naming rules did
    // — the same raw/derived pair the footer columns already carry. The two
    // are identical while "apply naming rules to the source" is off.
    sourceRaw:   sourceRawName || "",
    footerName:  footerExtraction ? (footerExtraction.displayName || "") : "",
    footerTitle: footerExtraction ? (footerExtraction.raw || "") : "",
    finalName:   filenameEl.textContent || "",
    timestamp:   new Date().toISOString(),
  };
  chrome.storage.local.get({ pdfHistory: [] }, ({ pdfHistory }) => {
    pdfHistory.unshift(entry);
    if (pdfHistory.length > 500) pdfHistory.length = 500;
    chrome.storage.local.set({ pdfHistory });
  });
}

function updateLinkCount() {
  // Zero links because the reader excepted this site reads as a failure to
  // detect anything unless the toolbar says which it was.
  if (linkingSuppressed) {
    linkCountEl.textContent = "Citation links off for this site";
    return;
  }
  const providerLabel = provider === "lexis" ? "Lexis+" : "Westlaw";
  linkCountEl.textContent = totalLinks > 0
    ? `${totalLinks} citation${totalLinks === 1 ? "" : "s"} · ${providerLabel}`
    : "";
  linkCountEl.title = totalLinks > 0 ? `${totalLinks} citations linked to ${providerLabel}` : "";
}

// The page the reader is on: the wrapper whose midpoint is closest to the
// middle of the window. Drives the page indicator, and is what "This page"
// means to the rotate tool.
function visiblePageNumber() {
  const wrappers = pagesEl.querySelectorAll(".page-wrapper");
  if (!wrappers.length) return 1;
  const mid = window.scrollY + window.innerHeight / 2;
  let closest = 1, minDist = Infinity;
  wrappers.forEach((w, i) => {
    const rect = w.getBoundingClientRect();
    const pageMid = window.scrollY + rect.top + rect.height / 2;
    const dist = Math.abs(pageMid - mid);
    if (dist < minDist) { minDist = dist; closest = i + 1; }
  });
  return closest;
}

function updatePageIndicator() {
  if (!pdfDoc || !pageIndicatorEl) return;
  const total = pdfDoc.numPages;
  pageTotalEl.textContent = total;
  pageInputEl.style.width = `${Math.max(2, String(total).length) + 2}ch`;
  // While the reader is typing a page number, scrolling must not overwrite it.
  if (document.activeElement !== pageInputEl) pageInputEl.value = visiblePageNumber();
}

document.addEventListener("scroll", updatePageIndicator, { passive: true });

// The page number in the toolbar doubles as a go-to-page field: type a number,
// Enter jumps there (clamped to the document), Escape or leaving the field puts
// back the page actually on screen.
pageInputEl.addEventListener("focus", () => pageInputEl.select());
pageInputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const n = parseInt(pageInputEl.value, 10);
    if (pdfDoc && Number.isFinite(n)) {
      const pn = Math.min(Math.max(n, 1), pdfDoc.numPages);
      scrollToPage(pn, { smooth: false });
    }
    pageInputEl.blur();
  } else if (e.key === "Escape") {
    e.preventDefault();
    pageInputEl.blur();
  }
});
pageInputEl.addEventListener("blur", updatePageIndicator);

// Overlay clickable elements for the PDF's own link annotations (external URLs
// and internal go-to-page links), so the document's native hyperlinks work here
// the way they do in Acrobat. `viewport` is the display viewport (current zoom);
// convertToViewportRectangle maps the annotation's PDF-space rect to layer px.
const LINK_ANNOTATION_TYPE = 2; // pdfjsLib.AnnotationType.LINK
async function placeNativeLinksForPage(page, viewport, layerDiv) {
  let annots;
  try {
    annots = await page.getAnnotations({ intent: "display" });
  } catch {
    return;
  }
  for (const a of annots) {
    if (!a || a.annotationType !== LINK_ANNOTATION_TYPE || !a.rect) continue;
    const hasUrl = typeof a.url === "string" && a.url;
    const hasDest = a.dest != null;
    if (!hasUrl && !hasDest) continue; // skip links with no navigable target
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
    const left = Math.min(x1, x2), top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1), height = Math.abs(y2 - y1);
    if (width < 1 || height < 1) continue;
    const el = document.createElement("a");
    el.className = "pdf-link";
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    if (hasUrl) {
      el.href = a.url;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
      el.title = a.url;
    } else {
      el.href = "#";
      el.title = "Go to linked page";
      const dest = a.dest;
      el.addEventListener("click", async (e) => {
        e.preventDefault();
        const pn = await destToPageNum(dest);
        if (pn) scrollToPage(pn);
      });
    }
    layerDiv.appendChild(el);
  }
}

// ── drawing the pages that are looked at ──
//
// Every page used to be DRAWN as the document opened, one after the other,
// and every canvas kept: a three-hundred-page brief was three hundred bitmaps
// (well over a gigabyte at 150%), and its citation links — which need only
// the text layers — waited for the last of them, twenty seconds in. The pass
// over the pages (renderAllPages) now builds each page's box, text, links and
// highlights as it did, and leaves its canvas empty; the bitmap is drawn when
// the page comes within DRAW_MARGIN of the screen and handed back when it
// goes further than that. A page ON the screen is drawn at once; the ones
// only near it wait until nothing on screen is still drawing, and then go one
// at a time, nearest first and below before above — the order the reading
// wants them in (pdf.js serves its asks in the order they come).
//
// What this does to a print: a page far from the screen prints as its box,
// with its text layer and nothing drawn. Printing from here is for looking at
// the page in front of you, which is always drawn.
const DRAW_MARGIN = 1200; // px beyond the screen a page is drawn ahead and kept drawn
// A page's bitmap is drawn in the screen's own pixels — devicePixelRatio of
// them to the CSS pixel, which is the display's scaling times the browser's
// zoom — and shown at its own size over that ratio (pageOutputScale, in
// pdf-fonts.js, shared with the text reader's PDF pane). Drawn one to the CSS
// pixel, as it used to be, the bitmap was stretched to fit on any window not
// at exactly 1×, and every word on the page came out soft beside Acrobat.
const pagesOnScreen = new Set(); // page wrappers some part of which is on screen
const pagesToDraw = new Set();   // near the screen and not drawn yet
let drawingOnScreen = 0;         // draws in flight for pages on screen
let drawingAhead = 0;            // …and for pages only near it (at most one)
// The viewport itself as the root (`root: document`), so the margin holds in
// the hosted app too, where the viewer is an iframe and an implicit root
// would clip the margin away at the iframe's edge.
const pageNearObserver = new IntersectionObserver((entries) => {
  for (const en of entries) {
    const w = en.target;
    if (!en.isIntersecting) { pagesOnScreen.delete(w); releasePageBitmap(w); continue; }
    // On screen, margin aside — read off the report itself, since the order
    // two observers report in is not promised.
    const r = en.boundingClientRect, rb = en.rootBounds;
    if (rb && r.bottom > rb.top + DRAW_MARGIN && r.top < rb.bottom - DRAW_MARGIN) pagesOnScreen.add(w);
    if (!w.__drawn && !w.__task) pagesToDraw.add(w);
  }
  pumpPageDraws();
}, { root: document, rootMargin: `${DRAW_MARGIN}px 0px` });
// …and which of them are on it, followed as they scroll onto it.
const pageSeenObserver = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (en.isIntersecting) pagesOnScreen.add(en.target); else pagesOnScreen.delete(en.target);
  }
  pumpPageDraws();
}, { root: document });

function watchPageForDrawing(wrapper) {
  pageNearObserver.observe(wrapper);
  pageSeenObserver.observe(wrapper);
}
/** Every page let go of: the pages are about to be built again (a zoom, a new document). */
function forgetPageDrawing() {
  pageNearObserver.disconnect();
  pageSeenObserver.disconnect();
  for (const w of pagesEl.querySelectorAll(".page-wrapper")) releasePageBitmap(w);
  pagesOnScreen.clear();
  pagesToDraw.clear();
}
/** Start what may start: every page on screen, then — with none of those still drawing — the nearest one waiting. */
function pumpPageDraws() {
  for (const w of [...pagesToDraw]) {
    if (!w.isConnected) { pagesToDraw.delete(w); continue; }
    if (pagesOnScreen.has(w)) { pagesToDraw.delete(w); drawPage(w, true); }
  }
  if (drawingOnScreen || drawingAhead || !pagesToDraw.size) return;
  const num = (w) => Number(w.dataset.pageNumber);
  let lo = Infinity, hi = -Infinity;
  for (const w of pagesOnScreen) { lo = Math.min(lo, num(w)); hi = Math.max(hi, num(w)); }
  let best = null, bestD = Infinity;
  for (const w of pagesToDraw) {
    const n = num(w);
    const d = !isFinite(lo) ? n : n > hi ? n - hi : n < lo ? lo - n + 0.5 : 0;
    if (d < bestD) { bestD = d; best = w; }
  }
  pagesToDraw.delete(best);
  drawPage(best, false);
}
async function drawPage(w, seen) {
  const d = w.__draw;
  if (!d || w.__drawn || w.__task) return;
  if (seen) drawingOnScreen++; else drawingAhead++;
  const canvas = w.querySelector("canvas");
  try {
    const s = pageOutputScale(d.viewport);
    canvas.width = Math.floor(d.viewport.width * s);
    canvas.height = Math.floor(d.viewport.height * s);
    // Its CSS size is its bitmap's over the ratio, so each bitmap pixel lands
    // on one of the screen's; the box it sits in is white past its edge.
    canvas.style.width = `${canvas.width / s}px`;
    canvas.style.height = `${canvas.height / s}px`;
    w.__drawnAt = window.devicePixelRatio || 1;
    // Annotations the comment tools own are drawn by the annotation layer; the
    // storage mode lets pdf.js skip exactly those (noView, set on open) and
    // paint every other annotation — form fields, links, stamps from other
    // programs — as usual.
    const annotationMode = pdfjsLib.AnnotationMode.ENABLE_STORAGE;
    const transform = s === 1 ? null : [s, 0, 0, s, 0, 0];
    const task = renderPageOnto(d.page, canvas, { viewport: d.viewport, annotationMode, transform });
    w.__task = task;
    try {
      await task.promise;
      if (w.__task === task) w.__drawn = true;
    } catch (e) {
      if (!(e && e.name === "RenderingCancelledException")) console.warn(e);
    } finally {
      if (w.__task === task) w.__task = null;
    }
  } finally {
    if (seen) drawingOnScreen--; else drawingAhead--;
    pumpPageDraws();
  }
}
/**
 * A page gone far from the screen: its bitmap is dropped (the wrapper keeps
 * its size, so nothing moves) and pdf.js is told it may let go of what it
 * decoded for it — a scanned page's image is fifteen megabytes whatever the
 * size it was drawn at.
 */
function releasePageBitmap(w) {
  pagesToDraw.delete(w);
  const task = w.__task;
  w.__task = null;
  if (task) { try { task.cancel(); } catch { /* done */ } }
  const canvas = w.querySelector("canvas");
  if (canvas && (canvas.width || canvas.height)) canvas.width = canvas.height = 0;
  w.__drawn = false;
  const page = w.__draw && w.__draw.page;
  if (!page) return;
  // It refuses while a render is still winding down; asked again a moment on.
  let done = false;
  try { done = page.cleanup(); } catch { done = true; }
  if (!done) setTimeout(() => { if (!w.__drawn && !w.__task) { try { page.cleanup(); } catch { /* gone */ } } }, 1000);
}
/**
 * The ratio changes when the window goes to a screen of another scaling or the
 * browser's zoom is changed, and every page drawn at the old one is drawn again
 * at the new: those on screen at once, the rest as pumpPageDraws takes them.
 */
function redrawForPixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  for (const w of pagesEl.querySelectorAll(".page-wrapper")) {
    if (!(w.__drawn || w.__task) || w.__drawnAt === dpr) continue;
    const task = w.__task;
    w.__task = null;
    if (task) { try { task.cancel(); } catch { /* done */ } }
    w.__drawn = false;
    pagesToDraw.add(w);
  }
  pumpPageDraws();
}
watchPixelRatio(redrawForPixelRatio);

// A page's box and every layer in it, sized and in place, with its bitmap
// drawn when it nears the screen. No text yet: that is pageTextFromPdf's or
// pageTextFromOcr's job, so a scan being recognized shows every page at once
// and fills in their text as it goes.
async function buildPageShell(pageNumber) {
  const page = await pdfDoc.getPage(pageNumber);
  // The rotate tool's angle rides on top of the page's own /Rotate, so a page
  // that already ships sideways turns from where it actually sits. PDF.js takes
  // an absolute rotation, hence the sum.
  const rotationDelta = pageRotation.delta(pageNumber);
  const viewport = page.getViewport({
    scale: currentScale,
    rotation: (((page.rotate + rotationDelta) % 360) + 360) % 360,
  });
  pageViewportByNum.set(pageNumber, viewport);
  // We use a scale=1 viewport for footer math so coordinates match the
  // PDF user-space units that page.getTextContent() returns by default.
  // Deliberately NOT rotated: getTextContent() reports user space whichever way
  // the page is being displayed, so footer/caption math must stay in that frame.
  const userSpaceViewport = page.getViewport({ scale: 1 });
  // Remember the page height in PDF points so on-screen highlight rects can be
  // converted to PDF coordinates when saving an edited copy.
  pageHeightPtsByNum.set(pageNumber, userSpaceViewport.height);
  {
    const [bx0, by0, bx1, by1] = page.view || [0, 0, userSpaceViewport.width, userSpaceViewport.height];
    pageUserBoxByNum.set(pageNumber, { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 });
  }

  const wrapper = document.createElement("div");
  wrapper.className = "page-wrapper";
  wrapper.dataset.pageNumber = String(pageNumber);
  wrapper.style.width  = `${viewport.width}px`;
  wrapper.style.height = `${viewport.height}px`;
  notePageWidth(pageNumber, viewport.width);

  // Empty until the page comes near the screen (drawPage): a canvas with no
  // size holds no bitmap, and the wrapper's own size holds the page's place.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 0;
  wrapper.appendChild(canvas);

  const textLayerDiv = document.createElement("div");
  textLayerDiv.className = "textLayer";
  textLayerDiv.style.width  = `${viewport.width}px`;
  textLayerDiv.style.height = `${viewport.height}px`;
  // PDF.js >= 3 requires --scale-factor on the textLayer container (or any
  // ancestor) so its internal glyph-positioning math matches the rendered
  // viewport. Without this, selection rectangles drift away from the painted
  // text and Ctrl+C copies the wrong characters. Newer 4.x also reads
  // --total-scale-factor; setting both is forward-compatible.
  textLayerDiv.style.setProperty("--scale-factor", String(viewport.scale));
  textLayerDiv.style.setProperty("--total-scale-factor", String(viewport.scale));
  wrapper.appendChild(textLayerDiv);

  // Comments and markup (annotations.js). Above the text layer; the layer
  // itself takes no pointer events (text selection runs straight through it)
  // except while a drawing tool is on, and each annotation takes its own.
  const annotLayerDiv = document.createElement("div");
  annotLayerDiv.className = "annotLayer";
  wrapper.appendChild(annotLayerDiv);

  // Custom selection tint. The native ::selection is made transparent (see CSS)
  // and we paint the selection ourselves here as solid rects with the layer's
  // translucency applied once — so overlapping text spans don't stack into
  // darker patches. Sits above highlights, like a real selection.
  const selectionLayerDiv = document.createElement("div");
  selectionLayerDiv.className = "selectionLayer";
  selectionLayerDiv.style.width  = `${viewport.width}px`;
  selectionLayerDiv.style.height = `${viewport.height}px`;
  wrapper.appendChild(selectionLayerDiv);

  // Proposed redactions. Above the selection so a box is never hidden by one,
  // and translucent (see the CSS) so the words underneath stay readable until
  // the copy is saved — a proposal you cannot read is a proposal you cannot
  // check.
  const redactLayerDiv = document.createElement("div");
  redactLayerDiv.className = "redactLayer";
  redactLayerDiv.style.width  = `${viewport.width}px`;
  redactLayerDiv.style.height = `${viewport.height}px`;
  wrapper.appendChild(redactLayerDiv);

  const linkLayerDiv = document.createElement("div");
  linkLayerDiv.className = "linkLayer";
  // A citation "underline" is the bottom border of the box over the citation,
  // so the border has to move to whichever edge is under the text now. What
  // decides that is the tool's own rotation, not the page's total angle: a page
  // that ships with /Rotate 90 already renders its text horizontally, and only
  // turning it further stands the text on its side.
  if (rotationDelta) linkLayerDiv.dataset.rotation = String(rotationDelta);
  wrapper.appendChild(linkLayerDiv);

  // Separate layer for the PDF's OWN hyperlinks (link annotations), kept apart
  // from the citation overlay so the two never clobber each other.
  const pdfLinkLayerDiv = document.createElement("div");
  pdfLinkLayerDiv.className = "linkLayer pdfLinkLayer";
  wrapper.appendChild(pdfLinkLayerDiv);

  // Interactive form-field overlay (populated only in form-fill mode).
  const formLayerDiv = document.createElement("div");
  formLayerDiv.className = "formLayer";
  wrapper.appendChild(formLayerDiv);

  pagesEl.appendChild(wrapper);
  applyRestoreScroll(pageNumber, wrapper);

  // The bitmap is drawn when the page comes near the screen, not here.
  wrapper.__draw = { page, viewport };
  watchPageForDrawing(wrapper);

  // Make the PDF's own hyperlinks clickable (PDF.js paints their visuals but
  // doesn't wire up clicks unless we overlay them ourselves).
  await placeNativeLinksForPage(page, viewport, pdfLinkLayerDiv);

  // In form-fill mode, (re)build the editable field overlays for this page —
  // this also runs on zoom re-renders, prefilled from any in-progress edits.
  if (formMode) await renderFormOverlaysForPage(page, viewport, formLayerDiv);

  return {
    pageNumber, page, displayViewport: viewport, rotationDelta,
    textContent: null, textLayerDiv, linkLayerDiv, pdfLinkLayerDiv, annotLayerDiv,
    redactLayerDiv,
    pageWrapper: wrapper, viewport: userSpaceViewport,
    italicFontNames: new Set(),
  };
}

// The page's own text, laid out by PDF.js.
async function pageTextFromPdf(refs) {
  const textLayer = new pdfjsLib.TextLayer({
    textContentSource: refs.textContent,
    container: refs.textLayerDiv,
    viewport: refs.displayViewport,
  });
  await textLayer.render();
  // A tab opened behind another lays its text out with no size (text-layer.js).
  repairTextLayer(textLayer, refs.textContent.items);
  finishPageText(refs);
}

// No usable PDF.js text layer (scan / image-only export). Recognize the page
// and synthesize both the textLayer spans and a textContent-shaped object so
// the linker, highlights, and footer naming work unchanged. ocrPageToTextLayer
// caches per page, so this only OCRs once even though renderAllPages re-runs
// on every zoom.
async function pageTextFromOcr(refs) {
  refs.pageWrapper.classList.add("ocr-running");
  const keep = refs.keepText || null;
  try {
    // A stamp over a scan: the stamp's own text first, as PDF.js lays it out,
    // then the recognizer's reading of the rest beside it.
    if (keep) {
      const textLayer = new pdfjsLib.TextLayer({ textContentSource: keep, container: refs.textLayerDiv, viewport: refs.displayViewport });
      await textLayer.render();
      repairTextLayer(textLayer, keep.items);
    }
    const read = await ocrPageToTextLayer({
      page: refs.page,
      pageNumber: refs.pageNumber,
      displayScale: refs.displayViewport.scale,
      userHeight: refs.viewport.height,
      userWidth: refs.viewport.width,
      rotation: refs.rotationDelta,
      textLayerDiv: refs.textLayerDiv,
      setStatus: null, // the progress chip says which pages are being read
      keep,
    });
    refs.textContent = keep ? { ...keep, items: [...keep.items, { str: "", hasEOL: true }, ...read.items] } : read;
  } catch (e) {
    // One page the recognizer could not read leaves that page without text;
    // the rest of the document is still read.
    console.warn(`[pdf-viewer] OCR failed on page ${refs.pageNumber}:`, e);
    refs.textLayerDiv.textContent = "";
    refs.textContent = keep || { items: [] };
    if (keep) {
      try { const tl = new pdfjsLib.TextLayer({ textContentSource: keep, container: refs.textLayerDiv, viewport: refs.displayViewport }); await tl.render(); repairTextLayer(tl, keep.items); } catch { /* the page keeps no text */ }
    }
    ocrFailedPages++;
    if (!ocrFailureShown) {
      ocrFailureShown = true;
      toast(`Text could not be recognized on page ${refs.pageNumber}.`, { kind: "error", timeout: 6000 });
    }
  } finally {
    refs.pageWrapper.classList.remove("ocr-running");
  }
  finishPageText(refs);
}

// OCR progress: a chip over the page area while scanned pages are read. The
// render that shows it owns it, so a render cut short by a zoom does not hide
// the chip the next render has just put up.
function showOcrProgress(owner, done, total, pageNumber) {
  showOcrStage(owner,
    `Recognizing text (OCR) · reading page ${pageNumber} · ${done} of ${total} page${total === 1 ? "" : "s"} done`,
    done / total);
}
// The chip with any line and bar: what stands before the first page is read
// (Recognize text just clicked; the pages being checked for text).
const OCR_STARTING = {};
function showOcrStage(owner, text, share) {
  ocrProgressOwner = owner;
  if (!ocrProgressEl) return;
  ocrProgressEl.hidden = false;
  ocrProgressEl.querySelector(".op-text").textContent = text;
  ocrProgressEl.querySelector(".op-bar > i").style.width = `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`;
}
function hideOcrProgress(owner) {
  if (owner !== ocrProgressOwner) return;
  ocrProgressOwner = null;
  if (ocrProgressEl) ocrProgressEl.hidden = true;
}

function finishPageText(refs) {
  const { pageNumber, textLayerDiv } = refs;
  guardSelection(textLayerDiv);

  // Capture line-number / paragraph-marker positions for citation references
  // BEFORE applySelectableArea clears any span text (line numbers, cropped-out
  // margins). Reads the intact text layer.
  capturePageReference(pageNumber, textLayerDiv);
  capturePageSpans(pageNumber, textLayerDiv);

  applySelectableArea(textLayerDiv);
  updateCropOverlay(refs.pageWrapper);
  // Web addresses written out in the text, linked where the PDF has no link
  // of its own over them (after applySelectableArea, so none is linked in a
  // margin cropped away).
  placePlainUrls(textLayerDiv, refs.pdfLinkLayerDiv);
  refs.italicFontNames = italicFontNamesFor(refs.page, refs.textContent);
}

// Everything on a page that works without its text: the selection handlers,
// comments, and redaction boxes. Attached as soon as the page is built, so a
// page can be commented on while OCR is still reading the document.
function attachPageTools(refs) {
  attachHighlightHandlers(
    refs.pageNumber, refs.pageWrapper, refs.textLayerDiv,
    () => Annots.markupKind(), () => rectSelectMode,
    (text, rects) => redactMode ? [{ label: "Mark for redaction", icon: "redact", action: () => redactClientRects(refs.pageNumber, rects, text) }] : [],
  );
  Annots.attachPage(refs.pageNumber, refs.pageWrapper, refs.annotLayerDiv);
  // Redactions are stored in PDF points, so a zoom (which rebuilds every
  // layer from scratch) repaints them onto the same words at the new scale.
  RD.attachAreaDrag({
    pageNumber: refs.pageNumber,
    pageWrapper: refs.pageWrapper,
    getActive: () => redactMode && redactMark === "area",
    onBox: addAreaRedaction,
  });
  repaintRedactionsOnPage(refs.pageNumber);
}

// ── Keeping a drag-selection where the pointer is ──
//
// A text layer is spans floating in an empty box. When a drag passes over the
// box between spans — the gap between two words, the margin — the browser has
// no text under the pointer and extends the selection to the END of the
// layer: a drag across half a line selected the rest of the page, and a
// highlight made from it covered everything. pdf.js's own viewer answers this
// with an "end of content" block that follows the selection's moving end, so
// empty space always resolves to the point the drag has reached. The same is
// done here for every page.
const textLayerEnds = new Map(); // textLayer div -> its endOfContent div
let prevSelRange = null;
let blankPressEvent = null; // the last press in a page's blank space, which the viewer took
function guardSelection(textLayerDiv) {
  const end = document.createElement("div");
  end.className = "endOfContent";
  textLayerDiv.appendChild(end);
  textLayerEnds.set(textLayerDiv, end);
  textLayerDiv.addEventListener("mousedown", (e) => {
    // (A press in the page's blank space is the viewer's own: see below.)
    if (e.button !== 0 || e === blankPressEvent) return;
    textLayerDiv.classList.add("selecting");
    document.body.classList.add("text-dragging");
  });
}
// Called for every page's layer on each click and selection change, so a layer
// already at rest is left untouched: moving its block (even to where it already
// stands) or writing its style dirties the layer's layout, and on a three-
// hundred-page document that was a third of a second of relayout per click —
// the pages on screen waited behind it to be drawn.
function resetTextLayerEnd(end, div) {
  if (div.lastChild === end && !end.style.width && !end.style.height && !div.classList.contains("selecting")) return;
  if (div.lastChild !== end) div.appendChild(end);
  end.style.width = "";
  end.style.height = "";
  div.classList.remove("selecting");
}
document.addEventListener("pointerup", () => {
  document.body.classList.remove("text-dragging");
  for (const [div, end] of textLayerEnds) resetTextLayerEnd(end, div);
  prevSelRange = null;
});
window.addEventListener("blur", () => {
  for (const [div, end] of textLayerEnds) resetTextLayerEnd(end, div);
  prevSelRange = null;
});
document.addEventListener("selectionchange", () => {
  for (const div of textLayerEnds.keys()) if (!div.isConnected) textLayerEnds.delete(div);
  const sel = document.getSelection();
  // A caret is not a selection being made: nothing to guard.
  if (!sel || sel.rangeCount === 0 || (sel.isCollapsed && !document.body.classList.contains("text-dragging"))) {
    for (const [div, end] of textLayerEnds) resetTextLayerEnd(end, div);
    prevSelRange = null;
    return;
  }
  const range = sel.getRangeAt(0);
  for (const [div, end] of textLayerEnds) {
    if (range.intersectsNode(div)) div.classList.add("selecting");
    else resetTextLayerEnd(end, div);
  }
  const modifyStart = prevSelRange && (range.compareBoundaryPoints(Range.END_TO_END, prevSelRange) === 0 ||
    range.compareBoundaryPoints(Range.START_TO_END, prevSelRange) === 0);
  let anchor = modifyStart ? range.startContainer : range.endContainer;
  if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode;
  const layer = anchor && anchor.parentElement && anchor.parentElement.closest(".textLayer");
  const end = layer && textLayerEnds.get(layer);
  if (end && anchor.parentElement) {
    end.style.width = layer.style.width;
    end.style.height = layer.style.height;
    anchor.parentElement.insertBefore(end, modifyStart ? anchor : anchor.nextSibling);
  }
  prevSelRange = range.cloneRange();
});

// ── A selection begun on a link ──
//
// A citation link, and a link the PDF carries itself, is a box laid over the
// words it names, above the text layer, so a press there lands on the link and
// not on the text: a drag begun on a cited case selected nothing at all, and
// in a brief the citations are a good share of the page. A press on a link
// that moves now selects from the word under it, as a drag begun anywhere else
// on the page does; a press that stays put is still a click on the link.
const LINK_DRAG_PX = 4;

// The place in a page's text under a point, or null off the text layers.
function caretAtPoint(x, y) {
  let node = null, offset = 0;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (p) { node = p.offsetNode; offset = p.offset; }
  } else if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    if (r) { node = r.startContainer; offset = r.startOffset; }
  }
  if (!node) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  const layer = el && el.closest(".textLayer");
  if (!layer || !pagesEl.contains(layer)) return null;
  // Over the space between words the point finds the end-of-content block,
  // which guardSelection keeps just after where the drag has reached.
  if (el.classList.contains("endOfContent")) {
    return { node: el.parentNode, offset: Array.prototype.indexOf.call(el.parentNode.childNodes, el) };
  }
  return { node, offset };
}

pagesEl.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || e.altKey || e.shiftKey || e.ctrlKey || e.metaKey) return;
  const link = e.target.closest && e.target.closest(".linkLayer a");
  if (!link) return;
  const mode = document.body.classList;
  if (mode.contains("annot-drawing") || mode.contains("rect-select-mode") ||
      mode.contains("crop-mode") || mode.contains("redact-area-mode")) return;
  // The link has no text of its own for the browser to start a selection in,
  // and a selection it started would fight the one made here. What a press
  // would otherwise do still happens: the old selection goes, and so does the
  // focus from a box in the top bar.
  e.preventDefault();
  window.getSelection()?.removeAllRanges();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  window.focus();
  const x0 = e.clientX, y0 = e.clientY;
  let start = null, dragged = false;
  const onMove = (ev) => {
    if (!dragged) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < LINK_DRAG_PX) return;
      dragged = true;
      // From here it is a selection: the links stand aside (see the CSS), so
      // the point finds the words under them.
      document.body.classList.add("text-dragging");
    }
    const sel = window.getSelection();
    if (!sel) return;
    if (!start) {
      start = caretAtPoint(x0, y0) || caretAtPoint(ev.clientX, ev.clientY);
      if (!start) return;
      sel.collapse(start.node, start.offset);
    }
    const cur = caretAtPoint(ev.clientX, ev.clientY);
    if (cur) sel.setBaseAndExtent(start.node, start.offset, cur.node, cur.offset);
  };
  const onUp = () => {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", onUp, true);
    if (!dragged) return;
    // The click that ends a drag is not a click on the link.
    const swallow = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    window.addEventListener("click", swallow, true);
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
  };
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", onUp, true);
});

// A scan has no text to select until it is recognized. A drag over one while
// OCR is off says so once, with the button that reads it.
pagesEl.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || ocrEnabled || scanHintShown || !ocrRunEl) return;
  const wrapper = e.target.closest && e.target.closest(".page-wrapper.no-text");
  if (!wrapper || Annots.currentTool() || redactMode || rectSelectMode || cropMode) return;
  const x0 = e.clientX, y0 = e.clientY;
  const onUp = (ev) => {
    document.removeEventListener("mouseup", onUp, true);
    if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < LINK_DRAG_PX || ocrEnabled || scanHintShown) return;
    scanHintShown = true;
    toast("This page is a scanned image, so it has no text to select until it is recognized.", {
      timeout: 9000,
      action: { label: "Recognize text", run: () => ocrRunEl.click() },
    });
  };
  document.addEventListener("mouseup", onUp, true);
});

// ── A press in a page's blank space ──
//
// A text layer is spans floating in an empty box, and a press that lands on
// the box (the margin, the gap between two lines, the space after a short
// line), on the page's own box or canvas, or on the grey around the pages has
// no word under it. The browser put the caret at an arbitrary place in the
// layer, and the pointer moving at all from there (a click that wobbled two
// pixels, the click meant to dismiss a selection) selected from it to wherever
// the drag resolved: often the rest of the page, or the whole of it.
//
// So a plain left press there, in plain reading (the Redact tool marking text
// and the markup tools too), is the viewer's. Until the pointer has moved
// LINK_DRAG_PX it is a click: it drops the selection, leaving the caret where
// the browser's own press would have left it (none off the text), and selects
// nothing. Past that it is a drag, and nothing is selected until the pointer
// is over a word: the selection begins at the browser's caret where the
// pointer first is over one, and ends at the browser's caret wherever the
// pointer is over one after that, staying put while it is over blank space.
// Between the two it takes what the PDF wrote between them, as any selection
// does: on a page written in reading order, only text the pointer passed
// over; on one written out of it (a footer before the body, a header or a
// caption after it, two columns), all that lies between in the file's order:
// a drag begun beyond a running header or footer crosses it first and starts
// there (Design Notes/Editor.md, "Written order").
// Near the window's top or bottom edge the pages scroll under it, and the
// selection is read again where the pointer then is.
//
// Everything else is the browser's, as it was: a press on a word, a link or a
// comment, any press with Shift, Ctrl, Meta or Alt, any other button, and
// every press while presenting, organizing, drawing, box-selecting, cropping
// or redacting an area.
const viewerContainerEl = document.getElementById("viewer-container");
const toolbarEl = document.getElementById("toolbar");
// Within this many px of the window's edge, and past it, a blank drag scrolls
// the pages at about the pace of Chromium's own drag-selection: 0.85px a
// frame (at 60 frames a second) for every pixel into the band. (Chromium's,
// for a drag begun on a word on select.pdf, ran 460-770px a second held 15px
// into the band and 2,700-3,500 held 60px in, with the machine's load.)
const DRAG_EDGE_PX = 20;
const DRAG_WALK_PX = 2;

// Whether a press's target is a page's blank space or the grey around them
// (under a document shorter than the window, and in the strip under the last
// page, that grey is <body> or <html>: see the listener below).
function isBlankTarget(t) {
  if (!t || !t.classList) return false;
  if (t === pagesEl || t === viewerContainerEl || t === document.body || t === document.documentElement) return true;
  const p = t.parentElement;
  if (!p || !pagesEl.contains(p)) return false;
  if (t.classList.contains("page-wrapper")) return true;
  if (p.classList.contains("page-wrapper")) return t.tagName === "CANVAS" || t.classList.contains("textLayer");
  return t.classList.contains("endOfContent") && p.classList.contains("textLayer");
}

// Whether an element is one of the pages' words (a span of a text layer).
function isWordEl(el) {
  return !!el && el.tagName === "SPAN" && !!el.closest(".textLayer") && pagesEl.contains(el);
}
// The browser's caret at a window point over one of the pages' words, or null
// over anything else.
function caretOnWord(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!isWordEl(el)) return null;
  // On a span's top pixel row Chromium's hit test finds the word but its
  // caret reads the start of the span, so a drag that came onto a line from
  // above began at the line's first word. Read the caret up to 2px inside.
  const r = el.getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
  x += Math.sign(cx - x) * Math.min(2, Math.abs(cx - x));
  y += Math.sign(cy - y) * Math.min(2, Math.abs(cy - y));
  const c = caretAtPoint(x, y);
  return c && c.node.nodeType === Node.TEXT_NODE && el.contains(c.node) ? c : null;
}

function onBlankPress(e) {
  if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
  const mode = document.body.classList;
  if (mode.contains("presenting") || mode.contains("organize-mode") || mode.contains("annot-drawing") ||
      mode.contains("rect-select-mode") || mode.contains("crop-mode") || mode.contains("redact-area-mode")) return;
  if (!isBlankTarget(e.target)) return;
  // No selection of the browser's begins, and guardSelection is not armed.
  e.preventDefault();
  blankPressEvent = e;
  // What the press would otherwise do still happens: the focus leaves a box
  // in the top bar, and the selection goes.
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  window.focus();
  const sel = window.getSelection();
  const at = caretAtPoint(e.clientX, e.clientY);
  if (sel) { if (at) sel.collapse(at.node, at.offset); else sel.removeAllRanges(); }
  blankDrag(e.clientX, e.clientY);
}
viewerContainerEl.addEventListener("mousedown", onBlankPress, true);
// The grey outside #viewer-container is <body> (or <html>): under a document
// shorter than the window, and the strip under the last page. The browser's
// press there anchored at the last page's text, and a drag from there up
// onto the page took the whole of it. A press on the window's own scrollbar
// has <html> for its target too, and is left alone.
document.addEventListener("mousedown", (e) => {
  if (e.target !== document.body && e.target !== document.documentElement) return;
  const room = document.documentElement;
  if (e.clientX >= room.clientWidth || e.clientY >= room.clientHeight) return;
  onBlankPress(e);
}, true);

let endBlankDrag = null; // the drag below that is under way
function blankDrag(x0, y0) {
  if (endBlankDrag) endBlankDrag(); // (one whose button came up out of hearing)
  const sel = window.getSelection();
  let dragged = false, anchor = null, last = null, raf = 0, stamp = 0;
  // Where the pointer was last read, in the document (the pages may scroll),
  // and the word it was over there.
  let prev = { x: x0 + window.scrollX, y: y0 + window.scrollY }, prevWord = null;
  // The selection's end where the pointer is: over a word, the browser's caret
  // there; over blank space, where it was. The two edges are read along the
  // pointer's way, every DRAG_WALK_PX, on the one word under it alone: the
  // drag begins where the pointer came onto the first word it is over (not
  // where the move happened to land, a letter or two in), and a move from a
  // word out into blank space ends the selection at that word's edge. A word
  // crossed between two moves, and never under the pointer when a move landed,
  // is not taken. A point past the window's edge, or over the toolbar, is read
  // at the nearest place the pages show. After a scroll (`still`), only where
  // the pointer is.
  const extend = (still = false) => {
    if (!sel || !last) return;
    const room = document.documentElement;
    const W = room.clientWidth, H = room.clientHeight;
    const top = toolbarEl ? Math.max(0, toolbarEl.getBoundingClientRect().bottom) : 0;
    const at = (x, y) => ({ x: Math.max(0, Math.min(W - 1, x)), y: Math.max(Math.min(top + 1, H - 1), Math.min(H - 1, y)) });
    const sx = window.scrollX, sy = window.scrollY;
    const p = at(last.x, last.y), q = still ? p : at(prev.x - sx, prev.y - sy);
    prev = { x: last.x + sx, y: last.y + sy };
    const el = document.elementFromPoint(p.x, p.y);
    const word = isWordEl(el) ? el : null;
    const was = prevWord;
    prevWord = word;
    // From (ax, ay) toward (bx, by): the last point still on `w`.
    const edge = (w, ax, ay, bx, by) => {
      const n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / DRAG_WALK_PX)));
      let e = { x: ax, y: ay };
      for (let k = 1; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
        if (document.elementFromPoint(x, y) !== w) break;
        e = { x, y };
      }
      return e;
    };
    let f = null;
    if (word) {
      f = caretOnWord(p.x, p.y);
      // (A zoom mid-drag rebuilds the pages: the drag begins again where it is.)
      if (f && (!anchor || !anchor.node.isConnected)) {
        const e = edge(word, p.x, p.y, q.x, q.y);
        anchor = caretOnWord(e.x, e.y) || f;
      }
    } else if (anchor && was && was.isConnected) {
      const e = edge(was, q.x, q.y, p.x, p.y);
      f = caretOnWord(e.x, e.y);
    }
    if (!f || !anchor) return;
    try { sel.setBaseAndExtent(anchor.node, anchor.offset, f.node, f.offset); } catch { /* the page was rebuilt under the drag */ }
  };
  const follow = (now) => {
    raf = 0;
    if (!last) return;
    const dt = stamp ? Math.min(100, now - stamp) : 1000 / 60;
    stamp = now;
    const room = document.documentElement;
    const W = room.clientWidth, H = room.clientHeight;
    const speed = (into) => Math.min(240, (0.85 * into * dt) / (1000 / 60));
    const dx = last.x > W - DRAG_EDGE_PX ? speed(last.x - (W - DRAG_EDGE_PX)) : last.x < DRAG_EDGE_PX ? -speed(DRAG_EDGE_PX - last.x) : 0;
    const dy = last.y > H - DRAG_EDGE_PX ? speed(last.y - (H - DRAG_EDGE_PX)) : last.y < DRAG_EDGE_PX ? -speed(DRAG_EDGE_PX - last.y) : 0;
    if (!dx && !dy) { stamp = 0; return; }
    window.scrollBy(dx, dy); // (the scroll listener reads the selection again)
    raf = requestAnimationFrame(follow);
  };
  // The pages scrolled under a still pointer (the edge above, the wheel).
  const onScroll = () => { if (dragged) extend(true); };
  const onMove = (ev) => {
    if (!(ev.buttons & 1)) { end(); return; } // the button came up out of the page's hearing
    if (!dragged) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < LINK_DRAG_PX) return;
      dragged = true;
      // From here it is a selection: whatever floats over the words stands
      // aside (see the CSS), the selection bar too, so a point finds the
      // words under it.
      document.body.classList.add("text-dragging", "blank-dragging");
    }
    last = { x: ev.clientX, y: ev.clientY };
    extend();
    if (!raf) { stamp = 0; raf = requestAnimationFrame(follow); }
  };
  const end = () => {
    if (endBlankDrag === end) endBlankDrag = null;
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", end, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("blur", end);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = null;
    if (dragged) document.body.classList.remove("text-dragging", "blank-dragging");
  };
  endBlankDrag = end;
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", end, true);
  window.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("blur", end);
}

// Which of a page's fonts are italic. The text layer is no help here — PDF.js
// gives its spans only a generic fallback family ("serif") — so posture has to
// come from the font object PDF.js resolved during render: `italic` when it
// worked the posture out itself, and otherwise the font's own name, which is
// how italic faces are labeled in practice ("ABCDEF+TimesNewRomanPS-ItalicMT",
// "Garamond-Oblique", "TimesNewRoman,It").
//
// This is what lets the citation linker see that a later "Market Lofts" is set
// in italics, and so is a reference to the case cited in full earlier.
const ITALIC_FONT_NAME_RE = /italic|oblique|(?:^|[-_,+])it(?:al)?(?:mt)?$/i;

function italicFontNamesFor(page, textContent) {
  const italic = new Set();
  const styles = textContent && textContent.styles;
  if (!styles) return italic;
  for (const fontName of Object.keys(styles)) {
    let font = null;
    try {
      if (page.commonObjs.has(fontName)) font = page.commonObjs.get(fontName);
    } catch {
      font = null;
    }
    if (!font) continue;
    if (font.italic === true) { italic.add(fontName); continue; }
    // Subset-embedded fonts carry a six-letter "ABCDEF+" tag before the name.
    const name = String(font.name || "").replace(/^[A-Z]{6}\+/, "");
    const substituted = String(font.systemFontInfo?.css || "");
    if (ITALIC_FONT_NAME_RE.test(name) || ITALIC_FONT_NAME_RE.test(substituted)) {
      italic.add(fontName);
    }
  }
  return italic;
}

// Limit which text is selectable. If the user has drawn a selectable-text region
// (the crop tool), clear the text of spans whose center falls outside it — they
// stay visible on the canvas but can't be selected or swept into a selection.
// With no region set, fall back to the automatic line-number-column heuristic.
function applySelectableArea(textLayerDiv) {
  if (!selectionRegion) { excludeLineNumberColumn(textLayerDiv); return; }
  const W = textLayerDiv.offsetWidth || 1;
  const H = textLayerDiv.offsetHeight || 1;
  const { left, right, top, bottom } = selectionRegion;
  for (const s of textLayerDiv.querySelectorAll("span")) {
    if (!s.textContent) continue;
    const cx = (s.offsetLeft + s.offsetWidth / 2) / W;
    const cy = (s.offsetTop + s.offsetHeight / 2) / H;
    if (cx < left || cx > right || cy < top || cy > bottom) s.textContent = "";
  }
}

// Pleadings print line numbers (1–28) down the left margin. Those number spans
// sit between the body-text spans in DOM order, so a drag-selection over the
// body sweeps them in too — the selection appears to jump to "the numbers on
// the side." `user-select: none` does NOT prevent this: a selection range that
// spans across such a span still includes its text. So instead we clear the
// text of the number spans in the (invisible) text layer — the numbers stay
// visible because they're painted on the page canvas, they just no longer
// contribute any selectable/copyable text. Conservative detection: only a tall
// left-margin column of many bare 1–2 digit numbers, i.e. line numbering, not
// ordinary content.
// Detect the pleading line-number column and return its spans as
// [{s, left, top, height, num}] in reading order, or [] if this page has no
// such column. Conservative: only a tall left-margin column of many bare 1–2
// digit numbers counts, so ordinary content is never mistaken for line numbers.
// Shared by the selection-exclusion clearing and the citation-reference capture.
function detectLineNumberSpans(textLayerDiv) {
  const spans = textLayerDiv.querySelectorAll("span");
  if (spans.length < 8) return [];
  const width = textLayerDiv.offsetWidth || 1;
  const height = textLayerDiv.offsetHeight || 1;
  if (!textLayerDiv.offsetHeight) return []; // no layout (hidden tab) — skip
  // Candidate line-number spans: a bare 1–2 digit number in the left quarter of
  // the page (line numbers hug the left, but the exact inset varies by doc).
  const leftZone = width * 0.25;
  const cand = [];
  for (const s of spans) {
    const t = (s.textContent || "").trim();
    if (!/^\d{1,2}$/.test(t)) continue;
    const left = s.offsetLeft;
    if (left > leftZone) continue;
    cand.push({ s, left, top: s.offsetTop, height: s.offsetHeight, num: parseInt(t, 10) });
  }
  if (cand.length < 8) return [];
  // Find the largest cluster of candidates that share a left position (±16px,
  // which absorbs the offset between left/right-aligned single- vs double-digit
  // numbers). That cluster is the line-number column.
  cand.sort((a, b) => a.left - b.left);
  let best = [], group = [];
  for (const c of cand) {
    if (group.length && c.left - group[0].left > 16) {
      if (group.length > best.length) best = group;
      group = [];
    }
    group.push(c);
  }
  if (group.length > best.length) best = group;
  if (best.length < 8) return [];
  // The column must run down most of the page to be line numbering, not a stray
  // cluster of numbers.
  let minTop = Infinity, maxTop = -Infinity;
  for (const c of best) {
    if (c.top < minTop) minTop = c.top;
    if (c.top > maxTop) maxTop = c.top;
  }
  if (maxTop - minTop < height * 0.4) return [];
  best.sort((a, b) => a.top - b.top);
  return best;
}

function excludeLineNumberColumn(textLayerDiv) {
  // Clear the text of the line-number spans (they stay visible on the canvas)
  // so a selection dragged across them can't include the numbers.
  for (const c of detectLineNumberSpans(textLayerDiv)) c.s.textContent = "";
}

// Capture per-page structure for "copy with citation": the pleading line-number
// rows and any numbered-paragraph markers, as fractions of page height/width so
// they survive zoom re-renders. Must run BEFORE applySelectableArea clears span
// text. A no-op on hidden tabs (no layout) — re-runs on reflow.
function capturePageReference(pageNumber, textLayerDiv) {
  const H = textLayerDiv.offsetHeight;
  const W = textLayerDiv.offsetWidth || 1;
  if (!H) return;

  const lineSpans = detectLineNumberSpans(textLayerDiv);
  const lineRows = lineSpans.map((c) => ({
    y0: c.top / H,
    y1: (c.top + (c.height || 0)) / H,
    num: c.num,
  }));

  // Numbered-paragraph markers: a span that starts with "N." / "N)" (a small
  // integer), sitting to the right of the line-number column (body text, not the
  // margin). We keep raw candidates here; finalizeReferenceStructure validates
  // them into a sequential run across the whole document.
  const lineColRight = lineSpans.length
    ? Math.max(...lineSpans.map((c) => c.left + (c.s.offsetWidth || 0)))
    : 0;
  // Where the page's ink starts, for the sideways hold side by side: the
  // margin numbers' left edge on pleading paper (whatever is printed left of
  // them, a firm's name up the margin or a watermark, is not counted), else
  // the leftmost text.
  let textLeft = Infinity, textRight = -Infinity;
  const pagePts = (px) => px / (currentScale || 1);
  const paraCandidates = [];
  // Printed page-number candidates from the top and bottom margins. Each records
  // its number, band, and x-fraction; finalizeReferenceStructure finds the slot
  // whose numbers increment by 1 per page (the real page number).
  const pageNumCands = [];
  const pieces = []; // the page's words but its line numbers, for its exhibit label (exhibit-cites.js)
  for (const s of textLayerDiv.querySelectorAll("span")) {
    const t = (s.textContent || "").trim();
    const left = s.offsetLeft;
    const yFrac = s.offsetTop / H;
    if (t && left >= 0 && left < textLeft) textLeft = left;
    // The right end as drawn (PDF.js stretches a span to its glyphs' width).
    if (t) {
      const w = s.getBoundingClientRect().width, r = left + w;
      if (r > textRight) textRight = r;
      if (left > lineColRight) pieces.push({ t, x: left / H, y: yFrac, w: w / H, h: s.offsetHeight / H });
    }

    const pm = t.match(/^(\d{1,3})[.)](?:\s|$)/);
    if (pm && left > lineColRight + 4 && left <= W * 0.5) {
      paraCandidates.push({ y: yFrac, num: parseInt(pm[1], 10), left: left / W });
    }

    // Page number: only in the top ~12% or bottom ~15% margin, and never in the
    // far-left line-number column (a bottom line number would masquerade as one).
    if ((yFrac < 0.12 || yFrac > 0.85) && left > lineColRight + 4) {
      const n = pageNumberFromText(t);
      if (n != null) pageNumCands.push({ band: yFrac < 0.5 ? "t" : "b", x: left / W, num: n });
    }
  }

  const segs = segmentsOf(pieces);
  // A page number whose words are spans of their own ("Page" "3").
  const margins = segs.filter((g) => g.y0 < 0.12 || g.y0 > 0.85)
    .map((g) => ({ band: g.y0 < 0.5 ? "t" : "b", x: (g.x0 * H) / W, num: pageNumberFromText(g.t) })).filter((c) => c.num != null);
  pageStructures.set(pageNumber, { lineRows, paraCandidates, pageNumCands, exhibit: readPage(segs, lineRows.length > 0), margins });
  exhibitPlan = null;
  const right = Number.isFinite(textRight) ? pagePts(textRight) : null;
  noteInkLeft(pageNumber,
    lineSpans.length && right != null ? { left: pagePts(Math.min(...lineSpans.map((c) => c.left))), right } : null,
    Number.isFinite(textLeft) ? { left: pagePts(textLeft), right } : null);
}

// Pull a page number out of a margin token. Accepts a bare integer, "Page N",
// a dash-wrapped "- N -", or "N of M". Returns null if the token isn't one.
function pageNumberFromText(t) {
  let m;
  if ((m = t.match(/^(\d{1,4})$/))) return parseInt(m[1], 10);
  if ((m = t.match(/^page\s+(\d{1,4})\b/i))) return parseInt(m[1], 10);
  if ((m = t.match(/^[-–—]\s*(\d{1,4})\s*[-–—]$/))) return parseInt(m[1], 10);
  if ((m = t.match(/^(\d{1,4})\s+of\s+\d{1,4}$/i))) return parseInt(m[1], 10);
  return null;
}

// After all pages render, stitch the per-page paragraph-marker candidates into
// one document-wide sequential run (1, 2, 3, …). Stray numbered list items are
// filtered out by requiring consecutive numbering within a shared left indent.
function finalizeReferenceStructure() {
  // Printed page numbers are independent of paragraph numbering — resolve them
  // first so the early return below (documents with no numbered paragraphs)
  // doesn't skip them.
  printedPageOffset = pageOffset([...pageStructures]);
  docParagraphs = paragraphRun([...pageStructures]);
  readOutlineMarks();
}

/** The longest run of numbered paragraphs over `structures` ([page, structure]), or [] where there is none of three. */
function paragraphRun(structures) {
  const all = [];
  for (const [page, st] of structures) {
    for (const c of st.paraCandidates) all.push({ page, y: c.y, num: c.num, left: c.left });
  }
  if (all.length < 3) return [];

  // Bucket by left indent (paragraph numbers share a column; a stray "1." in an
  // indented sub-list sits at a different x). Try each bucket; keep the longest
  // consecutive +1 run found in any of them.
  const buckets = new Map();
  for (const c of all) {
    const key = Math.round(c.left / 0.03);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(c);
  }

  let best = [];
  for (const group of buckets.values()) {
    group.sort((a, b) => (a.page - b.page) || (a.y - b.y));
    let cur = [];
    for (const c of group) {
      if (cur.length && c.num === cur[cur.length - 1].num + 1) cur.push(c);
      else {
        if (cur.length > best.length) best = cur;
        cur = [c];
      }
    }
    if (cur.length > best.length) best = cur;
  }

  return best.length >= 3
    ? best.map((c) => ({ page: c.page, y: c.y, num: c.num }))
    : [];
}

// Determine the printed-page offset: find the margin slot (band + x position)
// whose numbers satisfy printedNum == pdfPage + offset for a single constant
// offset across at least two pages. Only a real page number increments by 1 per
// page, so this rejects case numbers, years, and bottom line numbers (all
// constant, hence a non-constant offset). The offset extrapolates to pages whose
// number wasn't detected (e.g. an unnumbered first page).
function pageOffset(structures) {
  // slotKey -> Map<offset, Set<pdfPage>>
  const slots = new Map();
  for (const [page, st] of structures) {
    for (const c of st.pageNumCands || []) {
      const key = `${c.band}:${Math.round(c.x / 0.08)}`;
      const offset = c.num - page;
      if (!slots.has(key)) slots.set(key, new Map());
      const byOffset = slots.get(key);
      if (!byOffset.has(offset)) byOffset.set(offset, new Set());
      byOffset.get(offset).add(page);
    }
  }

  let bestCoverage = 1, bestOffset = null;
  for (const byOffset of slots.values()) {
    for (const [offset, pagesSet] of byOffset) {
      // A valid page number is positive on every page it labels.
      let valid = true;
      for (const p of pagesSet) if (p + offset < 1) { valid = false; break; }
      if (valid && pagesSet.size > bestCoverage) {
        bestCoverage = pagesSet.size;
        bestOffset = offset;
      }
    }
  }
  return bestOffset != null && bestCoverage >= 2 ? bestOffset : null;
}

// ── The exhibits attached to the paper being read (exhibit-cites.js) ────────
//
// A passage copied from an exhibit is cited to the exhibit and its page; one
// from the paper's own pages is cited by the paper's own paragraphs and page
// numbers, whatever numbered list or footer an exhibit carries. Worked out at
// the first copy and kept until a page's text or the bookmarks change.
let exhibitPlan = null; // { exhibits, paragraphs, offset, numbers: Map }
const outlineMarks = new WeakMap(); // pdfDoc -> [{ title, page, level }]
async function readOutlineMarks() {
  const doc = pdfDoc;
  if (!doc || outlineMarks.has(doc)) return;
  outlineMarks.set(doc, []);
  const out = [];
  const walk = async (items, level) => {
    for (const it of items || []) {
      // PDF-Linker's branch of cited places: "Ex. C" there is a cited page.
      if (level === 0 && it.title === "Cited") continue;
      if (out.length > 3000 || pdfDoc !== doc) return;
      const page = await destToPageNum(it.dest);
      if (page) out.push({ title: it.title || "", page, level });
      await walk(it.items, level + 1);
    }
  };
  try { await walk(await doc.getOutline(), 0); } catch { return; }
  outlineMarks.set(doc, out);
  if (pdfDoc === doc) exhibitPlan = null;
}
function planExhibits(isDecl) {
  if (exhibitPlan && exhibitPlan.isDecl === isDecl) return exhibitPlan;
  const all = [...pageStructures].sort((a, b) => a[0] - b[0]);
  const exhibits = exhibitsOf(new Map(all.map(([p, st]) => [p, st.exhibit])), pdfDoc ? pdfDoc.numPages : 0, outlineMarks.get(pdfDoc) || [], isDecl);
  const body = exhibits.length ? all.filter(([p]) => !exhibitAt(exhibits, p)) : null;
  const offset = body ? pageOffset(body) : printedPageOffset;
  return (exhibitPlan = {
    isDecl, exhibits, offset,
    paragraphs: body ? paragraphRun(body) : docParagraphs,
    numbers: new Map(exhibits.map((x) => [x, pageNumbersOf(x,
      (p) => { const st = pageStructures.get(p); return st ? [...st.pageNumCands, ...st.margins] : []; },
      (p) => { const st = pageStructures.get(p); return st ? st.exhibit.stamps : []; }, offset)])),
  });
}

// The page number as printed on the page (falls back to the PDF index).
function printedPage(pdfIndex) {
  return pdfIndex + (printedPageOffset ?? 0);
}

// Repaint the custom selection tint from the live browser selection. Because
// the native ::selection is transparent, this is what the user actually sees.
// We paint the selection's client rects as solid divs into each page's
// selectionLayer (which applies the translucency once), so overlapping spans
// never darken. Wrapped so a failure can never leave the page in a bad state.
function repaintSelectionOverlay() {
  const layers = pagesEl.querySelectorAll(".selectionLayer");
  for (const l of layers) l.replaceChildren();

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  // Only paint selections that live inside the rendered pages (ignore
  // selections in form inputs, the toolbar, etc.).
  if (!sel.anchorNode || !pagesEl.contains(sel.anchorNode)) return;

  const wrappers = pagesEl.querySelectorAll(".page-wrapper");
  const boxes = [];
  for (const w of wrappers) {
    const layer = w.querySelector(".selectionLayer");
    if (layer) boxes.push({ layer, rect: w.getBoundingClientRect() });
  }
  if (!boxes.length) return;

  for (let i = 0; i < sel.rangeCount; i++) {
    for (const cr of glyphRects(sel.getRangeAt(i))) {
      const cx = cr.left + cr.width / 2;
      const cy = cr.top + cr.height / 2;
      const hit = boxes.find(({ rect }) =>
        cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom);
      if (!hit || pageSized(cr, hit.rect)) continue;
      const d = document.createElement("div");
      d.className = "selection-rect";
      d.style.left   = `${cr.left - hit.rect.left}px`;
      d.style.top    = `${cr.top - hit.rect.top}px`;
      d.style.width  = `${cr.width}px`;
      d.style.height = `${cr.height}px`;
      hit.layer.appendChild(d);
    }
  }
}

// The client rects of a selected range that can be glyphs: none of no size,
// and none that is a text layer's end-of-content block (guardSelection), which
// while a drag is under way is the size of the whole layer and stands just
// after the drag's moving end: once the end resolved past it (a drag let go
// of in the margin, in a column's gutter, between pages) the block was inside
// the selection, and painted, it turned the whole page blue under a drag that
// had taken one line.
function glyphRects(range) {
  const ends = new Set();
  for (const end of textLayerEnds.values()) {
    if (!end.isConnected || !range.intersectsNode(end)) continue;
    const b = end.getBoundingClientRect();
    ends.add(`${b.left},${b.top},${b.width},${b.height}`);
  }
  return [...range.getClientRects()].filter((cr) => cr.width > 0.5 && cr.height > 0.5 &&
    !ends.has(`${cr.left},${cr.top},${cr.width},${cr.height}`));
}
// Whether a client rect is more than a quarter of the page `box` both ways,
// which a line of text never is: a layer or a canvas swept up by a selection
// that crosses a page, or the block above at a size from before a zoom. (So
// is a watermark's or a stamp's text turned across the page, whose box is the
// square around it: it is not painted, and not marked for redaction.)
function pageSized(cr, box) {
  return cr.height > box.height * 0.25 && cr.width > box.width * 0.25;
}

// selectionchange fires rapidly while dragging — coalesce to one repaint per
// animation frame, and never let a paint error break selection.
let _selectionRaf = 0;
document.addEventListener("selectionchange", () => {
  if (_selectionRaf) return;
  _selectionRaf = requestAnimationFrame(() => {
    _selectionRaf = 0;
    try { repaintSelectionOverlay(); } catch { /* keep selection working */ }
    try { updateCitePopover(); } catch { /* keep selection working */ }
  });
});

// =====================================================================
// Copy with citation
//
// Appends a record-citation parenthetical to the copied text, so a passage
// pasted into a brief carries its own pin cite. The parenthetical names the
// document (short form of the resolved title) and the location:
//   • pleading paper → page & line numbers   "(Mot. at p. 6:3-6.)"
//   • numbered ¶s    → paragraph number       "(Doe Decl. ¶ 9.)"
//   • an exhibit     → exhibit and its page   "(Doe Decl., Ex. C, at p. 3.)"
// A small button appears next to any text selection inside the pages; clicking
// it copies "{selected text} {parenthetical}" to the clipboard.
// =====================================================================

// The selection toolbar: a small bar under any text selected on a page, with
// the markup tools and the two copies (plain, and with its record citation) —
// Acrobat's quick-actions bar, and the old "Copy with citation" button's home.
const citePopover = document.createElement("div");
citePopover.id = "cite-popover";
citePopover.className = "sel-toolbar";
citePopover.setAttribute("role", "toolbar");
citePopover.setAttribute("aria-label", "Selection");
citePopover.hidden = true;
const COPY_TITLE = "Copy";
const CITE_TITLE = "Copy the selected text with a record citation appended";
let copyBtn, citeBtn; // titled with Ctrl+C by applyCtrlC, whichever has it
{
  const btn = (ic, title, action, text = "") => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = text ? "sel-btn text" : "sel-btn";
    b.title = title;
    b.setAttribute("aria-label", title);
    b.innerHTML = icon(ic, { size: 16 }) + (text ? `<span>${text}</span>` : "");
    // Don't let pressing a button collapse the page selection before we read it.
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", action);
    return b;
  };
  const sep = () => { const d = document.createElement("span"); d.className = "sel-sep"; return d; };
  citePopover.append(
    btn("highlighter", "Highlight (H)", () => { markupSelection("highlight"); hideCitePopover(); }),
    btn("underline", "Underline (U)", () => { markupSelection("underline"); hideCitePopover(); }),
    btn("strikethrough", "Strikethrough (K)", () => { markupSelection("strikeout"); hideCitePopover(); }),
    btn("message", "Comment: highlight the selection and add a note to it", () => { hideCitePopover(); commentOnSelection(); }),
    sep(),
    copyBtn = btn("copy", COPY_TITLE, async () => { const t = (window.getSelection() || "").toString(); const ok = await writeClipboard(t); flashStatus(ok ? "Copied" : "Copy failed"); hideCitePopover(); }),
    citeBtn = btn("quote", CITE_TITLE, copyWithCitation, "Cite"),
  );
}
document.body.appendChild(citePopover);
// A plain press on the bar's own padding or a separator, between its buttons,
// drops the selection and begins none. The bar stands 8px under the
// selection's last word, where a click to dismiss it lands, and the browser's
// press there began a selection in the bar, which hangs off <body> after the
// pages: a 2-3px wobble took everything from the selection's end to the end of
// the document. The buttons keep the selection (their own mousedown, above),
// and a drag begun on a word that strays onto the bar is no press on it.
citePopover.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target !== citePopover && !e.target.classList.contains("sel-sep")) return;
  e.preventDefault();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  window.getSelection()?.removeAllRanges();
});

function hideCitePopover() { citePopover.hidden = true; }

// Show the bar just below the end of the current selection, if that selection
// lives inside the rendered pages. Repositioned on selectionchange and on
// scroll so it tracks the passage. A markup tool turns the selection into
// markup by itself, and the redaction tool marks it, so neither needs the bar.
function updateCitePopover() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed ||
      !sel.anchorNode || !pagesEl.contains(sel.anchorNode) ||
      Annots.markupKind() || redactMode || Annots.currentTool()) {
    hideCitePopover();
    return;
  }
  const rects = sel.getRangeAt(sel.rangeCount - 1).getClientRects();
  let last = null;
  for (const r of rects) if (r.width > 0.5 && r.height > 0.5) last = r;
  if (!last) { hideCitePopover(); return; }
  citePopover.hidden = false;
  const w = citePopover.offsetWidth || 200;
  const left = Math.min(last.right - w / 2, window.innerWidth - w - 8);
  let top = last.bottom + 8;
  if (top + 40 > window.innerHeight) top = Math.max(8, rects[0].top - 44);
  citePopover.style.left = `${Math.max(8, left)}px`;
  citePopover.style.top = `${Math.max(8, top)}px`;
}

// Keep the bar glued to the selection as the page scrolls.
document.addEventListener("scroll", () => { if (!citePopover.hidden) updateCitePopover(); }, { passive: true });

// Right-click on selected text: the same actions as a menu.
document.addEventListener("contextmenu", (e) => {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.anchorNode || !pagesEl.contains(sel.anchorNode)) return;
  if (!e.target.closest || !e.target.closest(".page-wrapper") || e.altKey) return;
  e.preventDefault();
  const text = sel.toString();
  hideCitePopover();
  contextMenu(e.clientX, e.clientY, [
    { label: "Copy", icon: "copy", kbd: ctrlCCites ? "" : "Ctrl C", action: () => writeClipboard(text) },
    { label: "Copy with citation", icon: "quote", kbd: ctrlCCites ? "Ctrl C" : "", action: copyWithCitation },
    { label: ctrlCCites ? "Make Ctrl+C a regular copy" : "Make Ctrl+C copy with citation", icon: "keyboard", action: () => setCtrlC(!ctrlCCites) },
    "-",
    { label: "Highlight", icon: "highlighter", action: () => markupSelection("highlight") },
    { label: "Underline", icon: "underline", action: () => markupSelection("underline") },
    { label: "Strikethrough", icon: "strikethrough", action: () => markupSelection("strikeout") },
    { label: "Add note to selection", icon: "message", action: commentOnSelection },
    "-",
    { label: "Mark for redaction", icon: "redact", action: () => { if (redactCurrentSelection()) { updateRedactState(); if (!redactMode) setRedactMode(true); } } },
    ...(RecordLinks && RecordLinks.canConnect() ? [{ label: "Link this record cite to a PDF…", icon: "link", action: () => RecordLinks.connect(text) }] : []),
    { label: "Find in document", icon: "search", action: () => Find.open(text.replace(/\s+/g, " ").trim().slice(0, 200)) },
  ]);
}, true);

// The TEXT LAYER mark (pdf-edit.js, BAD_LAYER_KEY) is set from the text
// reader's side-by-side PDF pane only, where the page's text and its picture
// stand together (owner, 2026-11-25: "remove the text layer is bad from pdf
// mode, where I cannot actually see it"). A marked page is still read from
// its picture here (the render loop), and a save keeps the mark.

// A comment on a passage: the passage highlighted, and its note open to type in.
function commentOnSelection() {
  const a = markupSelectionThen("highlight");
  if (!a) return;
  Annots.select(a.id);
  Annots.openComment(a.id);
}

function markupSelectionThen(kind) {
  const parts = selectionByPage();
  let made = null;
  for (const p of parts) made = Annots.createMarkup(p.pageNumber, p.rects, kind, p.text) || made;
  window.getSelection()?.removeAllRanges();
  return made;
}

// Box select's "Mark for redaction": the marquee's glyph rects become boxes,
// and the words under them are marked wherever else they stand.
function redactClientRects(pageNumber, rects, text) {
  const label = String(text || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (storeBoxesFromClientRects(pageNumber, rects, { kind: "text", label: label || "boxed text" })) {
    repaintRedactionsOnPage(pageNumber);
    toastSpread(label, spreadTextMark(label));
    updateRedactState();
  }
}

const copiedSays = (ref) => `Copied ${ref.parenthetical}${ref.note ? ` (${ref.note})` : ""}`;
function citedText(ref) {
  return ref.text ? `${ref.text} ${ref.parenthetical}` : ref.parenthetical;
}

// ── Ctrl+C: the regular copy, or the copy with its citation ─────────────────
// The owner's choice (2026-12-25), kept as `ctrlCCopies` in chrome.storage.sync
// ("text", the default, or "cite") and changed from the More menu, the
// right-click menu on a selection, or the extension's Options page. It is the
// `copy` event that is answered, not the key, so Cmd+C and the browser's own
// Copy follow it too and the clipboard is written without asking permission.
// Either way plain text alone goes on the clipboard, as the Copy button puts
// it: the browser's own copy also carries the text layer's HTML, whose type is
// transparent.
const CTRL_C_KEY = "ctrlCCopies";
let ctrlCCites = false;
function applyCtrlC(value) {
  ctrlCCites = value === "cite";
  const say = (b, title, on) => { b.title = on ? `${title} (Ctrl+C)` : title; b.setAttribute("aria-label", b.title); };
  say(copyBtn, COPY_TITLE, !ctrlCCites);
  say(citeBtn, CITE_TITLE, ctrlCCites);
  for (const b of document.querySelectorAll("#more-menu [data-ctrl-c]")) b.setAttribute("aria-checked", String((b.dataset.ctrlC === "cite") === ctrlCCites));
}
function setCtrlC(cites) {
  const value = cites ? "cite" : "text";
  applyCtrlC(value);
  chrome.storage.sync.set({ [CTRL_C_KEY]: value });
  flashStatus(cites ? "Ctrl+C now copies with the citation" : "Ctrl+C is now a regular copy");
}
chrome.storage.sync.get({ [CTRL_C_KEY]: "text" }, (s) => applyCtrlC(s[CTRL_C_KEY]));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes[CTRL_C_KEY]) applyCtrlC(changes[CTRL_C_KEY].newValue);
});
// In the app each document is its own page, and the shim's onChanged does not
// carry a synced setting between them: the browser's storage event does.
window.addEventListener("storage", (e) => {
  if (e.key !== CTRL_C_KEY || e.storageArea !== localStorage) return;
  try { applyCtrlC(JSON.parse(e.newValue)); } catch { applyCtrlC("text"); }
});
for (const b of document.querySelectorAll("#more-menu [data-ctrl-c]")) b.addEventListener("click", () => {
  closeMenus();
  setCtrlC(b.dataset.ctrlC === "cite");
});
document.addEventListener("copy", (e) => {
  // A field's own text (a comment, the find box, writeClipboard's fallback) is the browser's to copy.
  if (e.defaultPrevented || !e.clipboardData || typingTarget(e.target)) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.anchorNode || !pagesEl.contains(sel.anchorNode)) return;
  const ref = ctrlCCites ? buildCitationReference() : null;
  const text = ref ? citedText(ref) : sel.toString();
  if (!text) return;
  e.preventDefault();
  e.clipboardData.setData("text/plain", text);
  flashStatus(ref ? copiedSays(ref) : ctrlCCites ? "Copied without a citation: the place on the page could not be read" : "Copied");
  hideCitePopover();
});

async function copyWithCitation() {
  const ref = buildCitationReference();
  if (!ref) { flashStatus("Select some text first"); return; }
  const ok = await writeClipboard(citedText(ref));
  flashStatus(ok ? copiedSays(ref) : "Copy failed");
  hideCitePopover();
}

// A short message that needs no answer: a toast at the foot of the window.
function flashStatus(msg) {
  if (!msg) return;
  toast(msg, { timeout: 2600 });
}

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for contexts where the async clipboard API is unavailable.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch { return false; }
  }
}

// Build the citation for the current selection, or null if there's nothing
// citable. Returns { text, parenthetical }.
function buildCitationReference() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed ||
      !sel.anchorNode || !pagesEl.contains(sel.anchorNode)) return null;
  const text = sel.toString().replace(/\s+/g, " ").trim();

  // Map the selection's client rects onto pages, recording the vertical band
  // (as a fraction of page height) that the selection covers on each page.
  const wrapInfo = [];
  for (const w of pagesEl.querySelectorAll(".page-wrapper")) {
    wrapInfo.push({ page: Number(w.dataset.pageNumber), rect: w.getBoundingClientRect() });
  }
  const bands = new Map(); // page -> { top, bottom } fractions
  for (let i = 0; i < sel.rangeCount; i++) {
    for (const cr of glyphRects(sel.getRangeAt(i))) {
      const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
      const hit = wrapInfo.find(({ rect }) =>
        cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom);
      if (!hit || hit.rect.height <= 0 || pageSized(cr, hit.rect)) continue;
      // Bands are fractions down the page as the PAGE is written, not as it is
      // currently displayed — the line-number rows they get compared against
      // come from the text layer, which PDF.js lays out in the page's own
      // frame however the page is turned. Mapping the selection back through
      // the viewport is what puts the two in the same frame; on an upright
      // page it reduces to the plain fraction below.
      const vp = pageViewportByNum.get(hit.page);
      let t, b;
      if (vp) {
        const { pageHeight, pageY } = vp.rawDims;
        const top = pageY + pageHeight;
        const [, ya] = vp.convertToPdfPoint(cr.left - hit.rect.left, cr.top - hit.rect.top);
        const [, yb] = vp.convertToPdfPoint(cr.right - hit.rect.left, cr.bottom - hit.rect.top);
        t = (top - Math.max(ya, yb)) / pageHeight;
        b = (top - Math.min(ya, yb)) / pageHeight;
      } else {
        t = (cr.top - hit.rect.top) / hit.rect.height;
        b = (cr.bottom - hit.rect.top) / hit.rect.height;
      }
      // A selection that crosses a page boundary engulfs the next page's
      // full-size canvas / overlay layers, whose rects would otherwise report a
      // whole-page band. Real text-line rects are a small fraction of page
      // height, so drop anything tall enough to be a page-sized element.
      if (b - t > 0.25) continue;
      const cur = bands.get(hit.page);
      if (!cur) bands.set(hit.page, { top: t, bottom: b });
      else { cur.top = Math.min(cur.top, t); cur.bottom = Math.max(cur.bottom, b); }
    }
  }
  if (bands.size === 0) return null;
  const pages = [...bands.keys()].sort((a, b) => a - b);

  const shownName = (filenameEl.textContent || sourceDisplayName || "").trim();
  let shortForm = citationShortForm(shownName);
  // A name that says nothing of what the paper is ("20260114 filing"): what
  // its own footer or caption says.
  if (shortForm === shownName && footerExtraction && footerExtraction.canonical) {
    const own = citationShortForm(footerExtraction.canonical);
    if (own !== footerExtraction.canonical) shortForm = own;
  }

  // The passage's pages by exhibit (null: the paper's own pages).
  const plan = planExhibits(/\bDecl\.$/.test(shortForm));
  const groups = [];
  for (const p of pages) {
    const ex = exhibitAt(plan.exhibits, p), last = groups[groups.length - 1];
    if (last && last.ex === ex) last.pages.push(p); else groups.push({ ex, pages: [p] });
  }
  let source = shortForm, counted = false;
  const parts = groups.map(({ ex, pages: on }) => {
    if (!ex) {
      // Numbered paragraphs take precedence over page:line when the document has
      // them (declarations, complaints) — that's how those documents are pin-cited.
      const loc = plan.paragraphs.length >= 3
        ? paragraphLocator(bands, on, plan.paragraphs)
        : lineLocator(bands, on, (p) => p + (plan.offset ?? 0));
      return { sep: " ", str: loc.kind === "para" ? loc.str : `at ${loc.str}` };
    }
    // A declaration filed inside a motion's PDF is what attaches its exhibits.
    if (!plan.isDecl && ex.declarant && groups[0].ex) source = `${ex.declarant} Decl.`;
    const numberOf = plan.numbers.get(ex), inside = on.filter((p) => numberOf(p).num != null);
    if (inside.some((p) => numberOf(p).counted)) counted = true;
    const at = inside.length ? `, at ${lineLocator(bands, inside, (p) => numberOf(p).num).str}` : "";
    return { sep: ", ", str: `Ex. ${ex.ident}${at}` };
  });
  const parenthetical = `(${source}${parts[0].sep}${parts.map((x) => x.str).join("; ")}.)`;
  return { text, parenthetical, note: counted ? "the exhibit prints no page number here, so its pages were counted" : "" };
}

// Paragraph locator: the ¶ number(s) the selection spans, from the doc-wide
// sequential marker list. A selection belongs to the last paragraph whose
// marker starts at or above its start.
function paragraphLocator(bands, pages, docParagraphs) {
  const firstPage = pages[0], lastPage = pages[pages.length - 1];
  const start = { page: firstPage, y: bands.get(firstPage).top };
  const end = { page: lastPage, y: bands.get(lastPage).bottom };
  const atOrAbove = (m, pos) =>
    m.page < pos.page || (m.page === pos.page && m.y <= pos.y + 0.006);

  let startNum = null, endNum = null;
  for (const m of docParagraphs) {
    if (atOrAbove(m, start)) startNum = m.num;
    if (atOrAbove(m, end)) endNum = m.num;
  }
  if (startNum == null) startNum = docParagraphs[0].num; // selection precedes ¶ 1
  if (endNum == null || endNum < startNum) endNum = startNum;
  const str = startNum === endNum ? `¶ ${startNum}` : `¶¶ ${startNum}-${endNum}`;
  return { kind: "para", str };
}

// Page:line locator. Uses the captured line-number rows; falls back to a
// page-only cite for pages without pleading line numbers.
function lineLocator(bands, pages, printed = printedPage) {
  const tol = 0.004;
  const per = pages.map((p) => {
    const st = pageStructures.get(p);
    const band = bands.get(p);
    if (!st || !st.lineRows.length) return { page: p, start: null, end: null };
    const hit = st.lineRows.filter((r) => r.y1 >= band.top - tol && r.y0 <= band.bottom + tol);
    if (!hit.length) return { page: p, start: null, end: null };
    const nums = hit.map((r) => r.num);
    return { page: p, start: Math.min(...nums), end: Math.max(...nums) };
  });

  // Page numbers in the cite are the ones PRINTED on the page.
  const firstPage = printed(pages[0]);
  const lastPage = printed(pages[pages.length - 1]);
  if (!per.some((x) => x.start != null)) {
    // No line numbers anywhere in the selection — cite the page(s) alone.
    const str = firstPage === lastPage ? `p. ${firstPage}` : `pp. ${firstPage}-${lastPage}`;
    return { kind: "page", str };
  }

  if (firstPage === lastPage) {
    const x = per[0];
    if (x.start == null) return { kind: "page", str: `p. ${firstPage}` };
    const lines = x.start === x.end ? `${x.start}` : `${x.start}-${x.end}`;
    return { kind: "line", str: `p. ${firstPage}:${lines}` };
  }

  const first = per[0], last = per[per.length - 1];
  const startStr = first.start != null ? `${printed(first.page)}:${first.start}` : `${printed(first.page)}`;
  const endStr = last.end != null ? `${printed(last.page)}:${last.end}` : `${printed(last.page)}`;
  return { kind: "line", str: `pp. ${startStr}-${endStr}` };
}

// ── Sideways: in one column, a zoomed page holds its place between the rails ─
//
// A page zoomed wider than the room (the window less the tools rail on the
// left, the side rail and any open panel on the right, and a margin beside
// each) stands at the room's left edge at scrollX 0 and is scrolled to
// sideways, with the window as the scroller, until its right edge meets the
// side rail or the panel (viewer.css, #pages-end). Opening or closing the
// panel, dragging its edge, collapsing the rail and resizing the window change
// the room, and a zoom the page; a scrollX kept in pixels then points at
// another part of the page. So in one column the view remembers which part of
// the column is in the middle of the room (mid: how far it is from the
// column's left edge, where every page wider than the room stands, in the
// pages' own units, so a page of another width landing or a zoom does not move
// it), or that the reader is at its left or right edge (edge), and puts that
// back whenever a width changes. Only a sideways scroll made while the widths
// stood still is the reader's, and moves it. Two pages side by side, and a
// presentation, are not held (sidewaysHeld). viewerContainerEl is declared
// with the blank-press handling above.
// jump: a smooth jump to a page is under way: the hold waits for its end
//   (scrollend), since any scroll write stops a smooth scroll short, and
//   takes the view it ends on.
// building: the signal of a rebuild whose pages are still landing
//   (holdWhileBuilding).
// presenting: from a presentation's zoom to the one it ends with; leaving
//   it, the layout before it is put back only after its class comes off.
// sig, x: the widths and the scrollX the view was last held at.
const sideways = { mid: 0, edge: null, jump: false, building: null, presenting: false, sig: "", x: 0 };
function sidewaysHeld() {
  return pageLayout === "single" && !sideways.presenting && !document.body.classList.contains("presenting");
}
/** The room, in viewport x: inside the container's reserves, which are fixed to the window. */
function sidewaysRoom() {
  const cs = getComputedStyle(viewerContainerEl);
  const left = viewerContainerEl.getBoundingClientRect().left + window.scrollX + parseFloat(cs.paddingLeft);
  const right = document.documentElement.clientWidth - parseFloat(cs.paddingRight);
  return { left, right, mid: (left + right) / 2, width: right - left };
}
/**
 * The column, in viewport x: from the left edge of #pages, which is the
 * room's at scrollX 0, as wide as the room or the widest page (two side by
 * side, the widest pair), which stands at that edge.
 */
function sidewaysColumn() {
  const pr = pagesEl.getBoundingClientRect();
  return { left: pr.left, width: Math.max(pr.width, pageWidths.w) };
}
function sidewaysSig(room, col) {
  return `${Math.round(room.left)}|${Math.round(room.width)}|${Math.round(col.width)}`;
}
function sidewaysMax() {
  const s = document.scrollingElement || document.documentElement;
  return Math.max(0, s.scrollWidth - s.clientWidth);
}
/**
 * Side by side, where the "start" edge is: each viewer has half the window,
 * and a page wider than its half at scrollX 0 has its words cut off at the
 * right while the blank margin left of a pleading's line numbers is shown.
 * So the page is moved over until its ink starts at the room's left edge
 * (INK_PAD short of it), or until its right edge is in, whichever comes
 * first: what is cut is the left margin, never the numbers. The ink's left
 * is the document's: the least over its pages with margin numbers, or over
 * every page where none has them (inkLeft, from capturePageReference; in the
 * pages' own units). 0 outside a split and until a page's text has landed.
 */
const INK_PAD = 8;
/** The document's ink, in page units: { left, right }, or null until a page's text is in. */
function inkSpan() {
  const from = inkLeft.numbered.size ? inkLeft.numbered : inkLeft.text;
  if (!from.size) return null;
  let left = Infinity, right = -Infinity;
  for (const v of from.values()) { left = Math.min(left, v.left); right = Math.max(right, v.right); }
  return right > left ? { left, right } : null;
}
function sidewaysStart() {
  if (!inkLeft.split) return 0;
  const ink = inkSpan();
  if (!ink) return 0;
  const left = ink.left * currentScale - INK_PAD;
  return Math.max(0, Math.min(sidewaysMax(), Math.round(left)));
}
/** A page's ink as its text landed: the start is held again where it moved. */
function noteInkLeft(pn, numbered, text) {
  const was = sidewaysStart();
  // A page rebuilt at another zoom measures its ink a point or so apart (the
  // layer's pixels), which is no reason to fit again over the reader's zoom.
  const before = inkSpan();
  if (numbered == null) inkLeft.numbered.delete(pn); else inkLeft.numbered.set(pn, numbered);
  if (text == null) inkLeft.text.delete(pn); else inkLeft.text.set(pn, text);
  if (inkLeft.split && sideways.edge === "start" && sidewaysStart() !== was) holdSideways();
  const after = inkSpan();
  const moved = !before !== !after || (after && (Math.abs(after.left - before.left) > 3 || Math.abs(after.right - before.right) > 3));
  if (inkLeft.split && moved) fitInkSoon();
}
/**
 * Side by side, a half too narrow for the margin numbers and the whole line
 * is zoomed out until they fit, INK_PAD inside each side (the owner,
 * 2026-12-16: "zoom out in that case"). The zoom the reader chose is kept in
 * inkFit.base and is what is remembered (localStorage is not written for the
 * fit); the view is the lesser of it and the fit, asked again whenever the
 * half's width changes, a document's ink is known, or the split opens or
 * closes, so a wider half zooms back in as far as the reader's own zoom and
 * a closed split puts that zoom back. A zoom the reader makes meanwhile is
 * theirs (setZoom clears base) and stands until the half next changes width.
 * A fit mode already fits the whole page and is left alone.
 */
const inkFit = { base: null, timer: 0 };
function fitInkSoon() {
  clearTimeout(inkFit.timer);
  inkFit.timer = setTimeout(fitInk, 120);
}
function fitInk() {
  if (!pdfDoc || zoomMode || sideways.presenting || document.body.classList.contains("presenting")) return;
  const base = inkFit.base ?? currentScale;
  let want = base;
  const ink = inkLeft.split ? inkSpan() : null;
  if (ink) {
    const room = availableSize().w - 2 * INK_PAD;
    const fit = Math.floor((room / (ink.right - ink.left)) * 1000) / 1000;
    if (fit > 0) want = Math.max(ZOOM_MIN, Math.min(base, fit));
  }
  if (Math.abs(want - currentScale) < 0.005) return;
  inkFit.base = want < base - 0.0005 ? base : null;
  // A fit is made to show the numbers to the lines' end, so it stands there.
  if (ink && sidewaysHeld()) sideways.edge = "start";
  setZoom(want, { fit: true });
}
window.addEventListener("resize", () => { if (inkLeft.split || inkFit.base != null) fitInkSoon(); });
/** The view at scrollX `left` taken as the one to hold. */
function takeSideways(left, room, col) {
  sideways.mid = (room.mid + left - window.scrollX - col.left) / currentScale;
  const start = sidewaysStart();
  // Left of the start is the reader's own look at the margin, and is kept.
  sideways.edge = Math.abs(left - start) <= 1 ? "start" : left >= sidewaysMax() - 1 ? "end" : null;
}
/** Put the remembered part of the column back in the middle of the room, or at its edge. */
function holdSideways() {
  // An app tab opened behind another is display:none and has no widths yet;
  // it is held when it is first shown (the container's size changes then).
  if (!sidewaysHeld() || sideways.jump || !document.documentElement.clientWidth) return;
  const room = sidewaysRoom();
  const col = sidewaysColumn();
  sideways.sig = sidewaysSig(room, col);
  if (col.width > room.width + 1) {
    const max = sidewaysMax();
    const want = sideways.edge === "start" ? sidewaysStart() : sideways.edge === "end" ? max
      : Math.max(0, Math.min(max, Math.round(window.scrollX + col.left + sideways.mid * currentScale - room.mid)));
    // Sideways only: the vertical place is the reader's, and auto-scroll
    // tells its own writes from the reader's by it.
    if (Math.abs(window.scrollX - want) >= 1) window.scrollTo({ left: want, behavior: "instant" });
  }
  sideways.x = window.scrollX;
}
/** The view as it stands taken as the one to hold. */
function readSideways(room = sidewaysRoom(), col = sidewaysColumn()) {
  sideways.sig = sidewaysSig(room, col);
  sideways.x = window.scrollX;
  if (col.width > room.width + 1) takeSideways(window.scrollX, room, col);
}
/** A sideways scroll: where the widths have not moved, it is the reader's. */
function noteSideways() {
  if (!sidewaysHeld() || sideways.jump) return;
  const room = sidewaysRoom();
  const col = sidewaysColumn();
  // The browser clamps scrollX when the widths shrink, or while a refit takes
  // the box away (refitSoon): not the reader.
  if (sidewaysSig(room, col) !== sideways.sig || document.body.classList.contains("refitting")) { holdSideways(); return; }
  if (Math.abs(window.scrollX - sideways.x) > 1) readSideways(room, col);
}
document.addEventListener("scroll", () => { if (Math.abs(window.scrollX - sideways.x) > 1) noteSideways(); }, { passive: true });
// A smooth jump that has ended, landed or cut short, is where the view is
// held from: a width change on the way is not held.
document.addEventListener("scrollend", () => {
  if (!sideways.jump) { noteSideways(); return; }
  sideways.jump = false;
  if (sidewaysHeld() && document.documentElement.clientWidth) readSideways();
});
// The room (the panel opening, closing or dragged, the rail collapsing) and
// the window (a resize, a classic scroll bar) change the container's content
// box.
const sidewaysWatch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => holdSideways());
function watchSideways() {
  if (sidewaysWatch) sidewaysWatch.observe(viewerContainerEl);
}
watchSideways();
/**
 * While a rebuild lands its pages they grow the container every frame, and
 * the observer would ask the hold after each frame's layout. So it rests
 * until the rebuild is over (renderAllPages) or abandoned with none after it,
 * and the hold is asked once a frame instead, before the frame's layout.
 */
function holdWhileBuilding(signal) {
  sideways.building = signal;
  if (sidewaysWatch) sidewaysWatch.disconnect();
  const tick = () => {
    if (sideways.building !== signal) return;
    if (signal.aborted) { sideways.building = null; watchSideways(); return; }
    holdSideways();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// --- Zoom ---
//
// A zoom rebuilds every page at the new scale, so the reading position is
// carried across it: the page on screen and how far down it the window was
// (restoreScroll, applied the moment that page is rebuilt); in one column the
// sideways place is the hold's (holdSideways, above). Fit width and fit page
// are modes rather than numbers — they are worked out again when the window
// or the panels change size.
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6];
const ZOOM_MIN = 0.25, ZOOM_MAX = 6;
let zoomMode = null;          // "fit-width" | "fit-page" | null
let pendingZoomMode = null;   // a mode chosen before any document was open
let restoreScroll = null;     // { pn, frac, xfrac } for the rebuild in flight
let pageLayout = "single";    // "single" | "two" | "two-cover"

function availableSize() {
  const cont = document.getElementById("viewer-container");
  const cs = getComputedStyle(cont);
  const w = cont.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = window.innerHeight - (parseFloat(cs.paddingTop) || 0) - 24;
  return { w: Math.max(100, w), h: Math.max(100, h) };
}
function scaleForMode(mode) {
  if (!pdfDoc) return null;
  const pn = pageViewportByNum.size ? visiblePageNumber() : 1;
  const vp = pageViewportByNum.get(pn) || pageViewportByNum.get(1);
  const baseW = vp ? vp.width / vp.scale : 612;
  const baseH = vp ? vp.height / vp.scale : 792;
  const { w, h } = availableSize();
  const perPage = pageLayout === "single" ? w : (w - 14) / 2;
  const s = mode === "fit-page" ? Math.min(perPage / baseW, h / baseH) : perPage / baseW;
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.floor(s * 1000) / 1000));
}

function toolbarHeightPx() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--toolbar-height")) || 52;
}
function captureScroll() {
  if (!pdfDoc || !pagesEl.children.length) return null;
  const pn = visiblePageNumber();
  const w = pageWrapperFor(pn);
  if (!w) return null;
  const r = w.getBoundingClientRect();
  return { pn, frac: (toolbarHeightPx() + 14 - r.top) / (r.height || 1), xfrac: (window.innerWidth / 2 - r.left) / (r.width || 1) };
}
/** Called as each page is rebuilt: the one the reader was on is put back where it was. */
function applyRestoreScroll(pageNumber, wrapper) {
  if (!restoreScroll || restoreScroll.pn !== pageNumber) return;
  const rs = restoreScroll;
  restoreScroll = null;
  const r = wrapper.getBoundingClientRect();
  // One column: down to the place on the page; sideways, the hold.
  if (sidewaysHeld()) {
    window.scrollTo({ top: window.scrollY + r.top + rs.frac * r.height - toolbarHeightPx() - 14, behavior: "auto" });
    holdSideways();
    return;
  }
  window.scrollTo({
    top: window.scrollY + r.top + rs.frac * r.height - toolbarHeightPx() - 14,
    left: Math.max(0, window.scrollX + r.left + rs.xfrac * r.width - window.innerWidth / 2),
    behavior: "auto",
  });
}

function syncZoomLabel() {
  // While the reader is typing a zoom, nothing overwrites it.
  if (zoomLevelEl && document.activeElement !== zoomLevelEl) zoomLevelEl.value = `${Math.round(currentScale * 100)}%`;
  for (const b of document.querySelectorAll("#zoom-menu [data-zoom]")) {
    const z = b.dataset.zoom;
    const on = zoomMode ? z === zoomMode : Math.abs(Number(z) - currentScale) < 0.001;
    b.setAttribute("aria-checked", String(on));
  }
}

function setZoom(newScale, { mode = null, fit = false } = {}) {
  zoomMode = mode;
  // The side by side fit (fitInk) is not the reader's zoom and is not remembered.
  if (!fit) {
    inkFit.base = null;
    try { localStorage.setItem("pdfViewerZoom", mode || String(newScale)); } catch { /* ok */ }
  }
  const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(newScale * 1000) / 1000));
  if (!pdfDoc) { currentScale = next; pendingZoomMode = mode; syncZoomLabel(); return; }
  if (Math.abs(next - currentScale) < 0.001 && pagesEl.children.length) { syncZoomLabel(); return; }
  restoreScroll = captureScroll();
  currentScale = next;
  syncZoomLabel();
  renderAllPages();
}
function setZoomMode(mode) {
  const s = scaleForMode(mode);
  if (s == null) { pendingZoomMode = mode; zoomMode = mode; syncZoomLabel(); return; }
  setZoom(s, { mode });
}
function stepZoom(dir) {
  const cur = currentScale;
  const next = dir > 0 ? ZOOM_STEPS.find((z) => z > cur + 0.001) : [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001);
  setZoom(next || (dir > 0 ? ZOOM_MAX : ZOOM_MIN));
}
zoomInEl.addEventListener("click",  () => stepZoom(1));
zoomOutEl.addEventListener("click", () => stepZoom(-1));
zoomPresetsEl.addEventListener("click", () => toggleMenu(document.getElementById("zoom-menu"), zoomPresetsEl, { align: "center" }));
// The zoom in the toolbar doubles as a field, the way the page number does:
// type a percentage ("150", "150%"), Enter applies it (held to 25–600%),
// Escape or leaving the field puts back the zoom in force. A typed zoom is a
// number, so it ends a fit mode.
zoomLevelEl.addEventListener("focus", () => zoomLevelEl.select());
zoomLevelEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const pct = parseFloat(String(zoomLevelEl.value).replace(/[%\s]/g, ""));
    if (Number.isFinite(pct) && pct > 0) setZoom(pct / 100);
    zoomLevelEl.blur();
  } else if (e.key === "Escape") {
    e.preventDefault();
    zoomLevelEl.blur();
  }
});
zoomLevelEl.addEventListener("blur", syncZoomLabel);
for (const b of document.querySelectorAll("#zoom-menu [data-zoom]")) {
  b.setAttribute("role", "menuitemradio");
  b.addEventListener("click", () => {
    const z = b.dataset.zoom;
    if (z === "fit-width" || z === "fit-page") setZoomMode(z); else setZoom(Number(z));
  });
}
// The last zoom is the next document's zoom.
try {
  const z = localStorage.getItem("pdfViewerZoom");
  if (z === "fit-width" || z === "fit-page") { zoomMode = z; pendingZoomMode = z; }
  else if (z && Number(z) > 0) currentScale = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Number(z)));
} catch { /* ok */ }

// Ctrl + wheel (and a trackpad pinch, which arrives as one) zooms the pages,
// not the window. Rebuilding every page per notch would stall, so the label
// follows the wheel and the pages follow a beat after it stops.
let wheelZoomTimer = 0, wheelTarget = null;
window.addEventListener("wheel", (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  if (!pdfDoc) return;
  const base = wheelTarget ?? currentScale;
  const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022));
  wheelTarget = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, base * factor));
  if (zoomLevelEl && document.activeElement !== zoomLevelEl) zoomLevelEl.value = `${Math.round(wheelTarget * 100)}%`;
  clearTimeout(wheelZoomTimer);
  wheelZoomTimer = setTimeout(() => { const t = wheelTarget; wheelTarget = null; setZoom(t); }, 220);
}, { passive: false });

// Fit modes follow the window and the panels. Until the refit timer fires
// the page is the old fit for the new room, and meanwhile (body.refitting) the
// scroll width ends at the widest page's right edge, as it does without the
// box (viewer.css), so the page slides under the panel for those frames and
// the box adds no sideways scroll bar (a window narrowed past the old fit has
// the window's own until the refit). In one column the place clamped
// meanwhile is not the reader's (noteSideways): a refit that changes no zoom
// puts the held place back as the box returns.
let fitTimer = 0;
function refitSoon() {
  if (!zoomMode || !pdfDoc) return;
  document.body.classList.add("refitting");
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => {
    document.body.classList.remove("refitting");
    const s = scaleForMode(zoomMode);
    if (s && Math.abs(s - currentScale) > 0.004) setZoom(s, { mode: zoomMode });
    else holdSideways();
  }, 200);
}
window.addEventListener("resize", refitSoon);
{
  // The panels opening or closing changes the room the pages have.
  let lastPanels = "";
  new MutationObserver(() => {
    const k = `${document.body.classList.contains("thumbs-open")}|${document.body.classList.contains("tools-collapsed")}`;
    if (k !== lastPanels) { lastPanels = k; refitSoon(); }
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
}

// Previous / next page.
function goToPage(pn) {
  if (!pdfDoc) return;
  scrollToPage(Math.max(1, Math.min(pdfDoc.numPages, pn)), { smooth: false });
}
const pagePrevEl = document.getElementById("page-prev");
const pageNextEl = document.getElementById("page-next");
if (pagePrevEl) pagePrevEl.addEventListener("click", () => goToPage(visiblePageNumber() - (pageLayout === "single" ? 1 : 2)));
if (pageNextEl) pageNextEl.addEventListener("click", () => goToPage(visiblePageNumber() + (pageLayout === "single" ? 1 : 2)));

// Page display: one column, or two pages side by side (with or without the
// cover page alone, the way a bound brief opens).
//
// The pages' width, which the scroll width reaches past by the side rail and
// any open panel (viewer.css, #pages-end): the widest page, or two side by
// side the widest left page and the widest right page with the 14px gap
// between them, which is what the grid's max-content columns come to.
const pageWidths = { one: 0, left: 0, right: 0, w: 0 };
const pagesEndEl = document.getElementById("pages-end");
function notePageWidth(pn, w) {
  // The cover alone sits in the right-hand column.
  const c = (pageLayout === "two-cover") === (pn % 2 === 1) ? "right" : "left";
  pageWidths[c] = Math.max(pageWidths[c], w);
  pageWidths.one = Math.max(pageWidths.one, w);
  setPagesWidth();
}
function setPagesWidth() {
  const w = pageLayout === "single" ? pageWidths.one : pageWidths.left + 14 + pageWidths.right;
  if (w !== pageWidths.w) { pageWidths.w = w; pagesEndEl.style.width = `calc(${w}px + var(--right-cur))`; }
}
/** Again from the pages in the column: a rebuild, or a layout switch moving them between the columns. */
function measurePageWidths() {
  Object.assign(pageWidths, { one: 0, left: 0, right: 0 });
  for (const w of pagesEl.querySelectorAll(":scope > .page-wrapper")) notePageWidth(Number(w.dataset.pageNumber), parseFloat(w.style.width) || 0);
  setPagesWidth();
}
function setPageLayout(layout) {
  pageLayout = layout === "two" || layout === "two-cover" ? layout : "single";
  pagesEl.classList.toggle("two-up", pageLayout !== "single");
  pagesEl.classList.toggle("cover", pageLayout === "two-cover");
  measurePageWidths();
  for (const b of document.querySelectorAll("#more-menu [data-layout]")) b.setAttribute("aria-checked", String(b.dataset.layout === pageLayout));
  try { localStorage.setItem("pdfViewerLayout", pageLayout); } catch { /* ok */ }
  if (zoomMode) refitSoon();
}
for (const b of document.querySelectorAll("#more-menu [data-layout]")) b.addEventListener("click", () => {
  const pn = visiblePageNumber();
  const was = pageLayout;
  setPageLayout(b.dataset.layout);
  requestAnimationFrame(() => scrollToPage(pn, { smooth: false }));
  // Into one column, at the left edge, as a new document opens.
  if (was !== "single" && pageLayout === "single") requestAnimationFrame(() => { sideways.edge = "start"; holdSideways(); });
});
try { setPageLayout(localStorage.getItem("pdfViewerLayout") || "single"); } catch { setPageLayout("single"); }

// --- Click-to-rename for the toolbar filename ---
//
// Clicking the filename swaps it for an <input>; Enter or blur saves the
// new name, Escape cancels. The saved name becomes serverFilename, so the
// next Download uses it verbatim — no re-running through simplifyName,
// since the user's intent is "use exactly what I typed."
//
// Once the user has saved a name, userOverrodeName locks setDisplayName
// against later programmatic overwrites (footer extraction, Content-
// Disposition reads on a slow connection). The lock resets when a new
// PDF loads.
//
// Sanitization happens at download time via sanitizePdfFilename, so the
// user can type whatever they want here — illegal chars get cleaned at
// the boundary. Newlines and tabs are stripped on save just to keep the
// UI sane.
//
// A document opened from disk through a handle (the app: PDF+, the PWA) is a
// FILE, and the name is the file's: the rename renames it on disk
// (renameOnDisk). Before, only the label and the next Save As's suggestion
// changed, and the file kept its old name. A web PDF still only takes the name
// for its first save.
function startRename() {
  if (filenameEl.dataset.editing === "1") return;
  filenameEl.dataset.editing = "1";

  const current = filenameEl.textContent || "";
  const input = document.createElement("input");
  input.type = "text";
  input.id = "filename-input";
  input.value = current;
  input.spellcheck = false;
  input.autocomplete = "off";

  // Size the input to roughly fit the current text, with a sensible floor
  // and ceiling so it doesn't crowd the rest of the toolbar.
  input.size = Math.max(12, Math.min(60, current.length + 2));

  let committed = false;
  function commit(save) {
    if (committed) return;
    committed = true;
    const newName = save
      ? input.value.replace(/[\r\n\t]+/g, " ").trim()
      : current;
    // Empty save → treat as cancel (revert). Friendlier than blanking out
    // the name and falling back to "document".
    const finalName = (save && newName) ? newName : current;
    input.replaceWith(filenameEl);
    filenameEl.textContent = finalName;
    delete filenameEl.dataset.editing;
    if (save && newName && newName !== current) {
      userOverrodeName = true;
      serverFilename = finalName;  // already sanitized lightly above
      document.title = `${finalName} — PDF Viewer`;
      filenameEl.title = "Click to rename (overridden by you)";
      // Persist the user's revision as the entry's final name so it appears
      // in the history. (commit() sets filenameEl.textContent directly rather
      // than going through paintDisplayName, so record it explicitly here.)
      recordFinalName(finalName);
      if (localFileHandle) renameOnDisk(finalName, current);
    }
  }

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit(true); }
    else if (e.key === "Escape") { e.preventDefault(); commit(false); }
  });
  input.addEventListener("blur", () => commit(true));

  filenameEl.replaceWith(input);
  input.focus();
  input.select();
}

// The name typed, as the name of the document's file: what Windows refuses in
// a name made spaces (never underscores), no dot or space at the end, and the
// file's own extension kept ("Reply" → "Reply.pdf", "Reply.pdf" left so).
function diskNameFor(typed, fileName) {
  const ext = (/\.[^.\\/]+$/.exec(fileName || "") || [".pdf"])[0];
  let stem = String(typed).replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim();
  if (stem.toLowerCase().endsWith(ext.toLowerCase())) stem = stem.slice(0, -ext.length);
  stem = stem.replace(/[. ]+$/, "");
  return stem ? stem + ext : "";
}

// The document's file renamed to the name in the toolbar, in its own folder
// and never over another file: Chromium's move() refuses a name that is taken
// where it has no write grant on the folder (a file handle has none), and
// PDF+'s bridge refuses one always. It is called straight from the Enter or
// the click that ended the edit, because Chromium lets a file handle rename
// only with the user's gesture fresh. The shell is told first, while the
// handle is still the file it remembers, so Home's Recent follows the file
// (__appRenamingFile). Not renamed, the name goes back to the file's.
async function renameOnDisk(shown, was) {
  const h = localFileHandle;
  const to = diskNameFor(shown, h.name);
  const back = (why) => {
    if (localFileHandle !== h) return; // another document since
    filenameEl.textContent = was;
    serverFilename = was;
    document.title = `${was} — PDF Viewer`;
    filenameEl.title = "Click to rename";
    recordFinalName(was);
    toast(`Not renamed: ${why}`, { kind: "error", timeout: 8000 });
  };
  if (!to) { back("that is not a name a file can have."); return; }
  if (to === h.name) return;
  if (typeof h.move !== "function") { back("this browser cannot rename the file. Save as… writes a copy under the new name."); return; }
  let after = null;
  try { after = window.top !== window && window.top.__appRenamingFile ? await window.top.__appRenamingFile(h) : null; } catch { after = null; }
  // A PDF of a case folder a text reader has open, paired with an export:
  // the reader renames it, and the export with it, so the two still pair
  // (text-reader.js renamePdfHere). Its reasons are said here.
  const paired = await renameThroughReader(h, shown);
  if (paired) {
    if (!paired.ok) {
      if (localFileHandle !== h) return;
      filenameEl.textContent = was;
      serverFilename = was;
      document.title = `${was} — PDF Viewer`;
      filenameEl.title = "Click to rename";
      recordFinalName(was);
      return;
    }
    const nh = paired.handle || h;
    try { if (after) await after(nh); } catch { /* Recent keeps the old entry */ }
    if (localFileHandle !== h) return;
    localFileHandle = nh;
    const shownNow = nh.name.replace(/\.pdf$/i, "");
    filenameEl.textContent = shownNow;
    serverFilename = shownNow;
    document.title = `${shownNow} — PDF Viewer`;
    filenameEl.title = "Click to rename";
    recordFinalName(shownNow);
    return;
  }
  const wasFile = h.name;
  try {
    await h.move(to);
  } catch (e) {
    const name = e && e.name;
    back(name === "InvalidModificationError" ? `a file named “${to}” is already in that folder.`
      : name === "NotFoundError" ? "the file is no longer where it was opened from."
        : name === "NotAllowedError" ? "the browser did not allow it. Try the rename again."
          : (e && e.message) || String(e));
    return;
  }
  try { if (after) await after(h); } catch { /* Recent keeps the old entry */ }
  // A reader with this folder open goes on under the new name.
  for (const w of readerWindows()) { try { await w.__textReaderPdfRenamed(h, wasFile); } catch { /* an older reader, or gone */ } }
  if (localFileHandle !== h) return;
  const shownNow = h.name.replace(/\.pdf$/i, "");
  filenameEl.textContent = shownNow;
  serverFilename = shownNow;
  document.title = `${shownNow} — PDF Viewer`;
  filenameEl.title = "Click to rename";
  recordFinalName(shownNow);
  toast(`Renamed the file to ${h.name}.`, { timeout: 4000 });
}

/**
 * The text readers this viewer can reach — PDF mode's own (its parent), a
 * split view's beside it, the app's other tabs — asked in turn, nearest
 * first, to rename the file as one of their case folder's PDFs with its
 * export (__textReaderRenamePdf). The first that holds the file answers
 * { ok, why, handle }; null where none does, and the file is renamed alone.
 */
function readerWindows() {
  const out = [], seen = new Set();
  const visit = (w, depth) => {
    if (!w || seen.has(w) || depth > 4) return;
    seen.add(w);
    try { if (w !== window && typeof w.__textReaderRenamePdf === "function") out.push(w); } catch { return; /* another origin */ }
    let n = 0;
    try { n = w.frames.length; } catch { return; }
    for (let i = 0; i < n; i++) { let c = null; try { c = w.frames[i]; } catch { /* gone */ } visit(c, depth + 1); }
  };
  // Up the chain first, so PDF mode's own reader is asked before any other.
  for (let w = window.parent; w && w !== window; w = w.parent) {
    try { if (typeof w.__textReaderRenamePdf === "function" && !seen.has(w)) { out.push(w); seen.add(w); } } catch { break; }
    if (w === w.parent) break;
  }
  try { visit(window.top, 0); } catch { /* none */ }
  // A window opened for a record cite: the reader that opened it.
  try { if (window.top.opener) visit(window.top.opener.top, 0); } catch { /* none, or gone */ }
  return out;
}
async function renameThroughReader(h, shown) {
  const say = (msg, o = {}) => toast(msg, { kind: o.error ? "error" : undefined, timeout: o.ms || (o.error ? 8000 : 5000) });
  for (const w of readerWindows()) {
    try {
      const r = await w.__textReaderRenamePdf(h, shown, { say });
      if (r) return r;
    } catch { /* that reader could not answer: ask the next */ }
  }
  return null;
}

filenameEl.addEventListener("click", startRename);
if (!filenameEl.title) filenameEl.title = "Click to rename";

// The Highlight button (and every other [data-tool] button) is wired by
// annotations.js: the markup tools read their state through
// Annots.markupKind() on each mouseup, so a toggle takes effect at once.

// Rectangle-select tool toggle. Same guard rationale as the highlight toggle:
// skip if the button is absent so the rest of the listeners still wire up. The
// body class drives the crosshair cursor; the mode getter is read live by the
// per-page marquee handler in highlights.js.
if (rectSelectToggleEl) {
  rectSelectToggleEl.addEventListener("click", () => {
    rectSelectMode = !rectSelectMode;
    rectSelectToggleEl.setAttribute("aria-pressed", String(rectSelectMode));
    document.body.classList.toggle("rect-select-mode", rectSelectMode);
  });
}

// ── Redaction: a flattened copy with what must go blacked out ───────────────
//
// The rule is in redact.js, and it is the whole reason this is not "draw a
// black rectangle and save": a rectangle over text leaves the text in the
// file. So a redacted copy is a NEW document made of page images with the
// boxes painted into the pixels — no text layer, no annotations, no fonts, no
// metadata — and the document the viewer has open is never written.
//
// What is marked comes from two places. The pseudonym key is the baseline:
// PDF-Linker scrubbed this matter's exports by that key, and run over the
// PDF's own text it says where every real value it binds STANDS on the page.
// The hand adds the rest — a drag over text, or a drag over an area for a
// signature, a photograph, a scanned exhibit the text layer cannot name.
//
// Until the copy is saved every box is a PROPOSAL, drawn translucent with the
// words still legible under it, and one click takes a box back off.

let redactMode = false;          // the tool is on
let redactMark = "text";         // what a drag marks: "text" | "area"
let redactKey = null;            // the chosen key, parsed
let redactFwd = null;            // …compiled real → fake, for the copy's name
let redactReals = null;          // …compiled to find where the reals stand
let redactSaving = false;
// pageNumber -> the page's text-layer span TEXTS, taken before
// applySelectableArea empties any of them. The crop tool and the line-number
// heuristic clear span text to keep it out of selections, but a name is no
// less printed on the page for being unselectable, so the key is run over
// what the page actually says.
//
// Only the text is kept here, and only because it is about to be thrown away.
// Reading it costs nothing (no layout), which matters: this runs for every
// page of every document on every zoom, whether or not anything is ever
// redacted. The geometry — which does cost a layout read per span — is taken
// once, at the moment a scan needs it, and not before.
const pageSpans = new Map();

function capturePageSpans(pageNumber, textLayerDiv) {
  const out = [];
  for (const s of textLayerDiv.querySelectorAll("span")) out.push(s.textContent || "");
  pageSpans.set(pageNumber, out);
}

// The page's spans as redact.js wants them: the text each one holds and where
// it sits, in layer pixels. Called with the page's text already restored, so an
// emptied span measures as the words it prints rather than as nothing.
function pageSpanBoxes(textLayerDiv, texts) {
  const base = textLayerDiv.getBoundingClientRect();
  const spans = textLayerDiv.querySelectorAll("span");
  const out = [];
  for (let i = 0; i < spans.length; i++) {
    const r = spans[i].getBoundingClientRect();
    out.push({
      text: texts && texts[i] != null ? texts[i] : (spans[i].textContent || ""),
      left: r.left - base.left, top: r.top - base.top,
      width: r.width, height: r.height,
    });
  }
  return out;
}

function pageWrapperFor(pageNumber) {
  return pagesEl.querySelector(`.page-wrapper[data-page-number="${pageNumber}"]`);
}

function repaintRedactionsOnPage(pageNumber) {
  const wrapper = pageWrapperFor(pageNumber);
  if (!wrapper) return;
  RD.repaintRedactionsForPage(pageNumber, wrapper.querySelector(".redactLayer"),
    pageViewportByNum.get(pageNumber), {
      // A box taken back off is off the page as well as out of the count: one
      // box is several rectangles where it wrapped, and repainting the page is
      // what takes the rest of them with it.
      onRemove: () => { repaintRedactionsOnPage(pageNumber); updateRedactState(); },
    });
}

function repaintAllRedactions() {
  for (const w of pagesEl.querySelectorAll(".page-wrapper")) {
    repaintRedactionsOnPage(Number(w.dataset.pageNumber));
  }
}

// Screen rectangles (client space) → the boxes that get stored, in PDF points.
// Merged into lines first, padded by a point so a glyph's descender or its
// antialiased edge doesn't survive along the border, then held inside the page.
//
// `unlessCovered`: boxes already on the page cover these, so nothing is added
// and the answer is false (not null, which is "could not be placed").
function storeBoxesFromClientRects(pageNumber, clientRects, meta, { unlessCovered = false } = {}) {
  const wrapper = pageWrapperFor(pageNumber);
  const vp = pageViewportByNum.get(pageNumber);
  if (!wrapper || !vp) return null;
  const base = wrapper.getBoundingClientRect();
  const local = [];
  for (const cr of clientRects) {
    if (cr.width <= 0.5 || cr.height <= 0.5) continue;
    local.push({ x: cr.left - base.left, y: cr.top - base.top, w: cr.width, h: cr.height });
  }
  const userBox = pageUserBoxByNum.get(pageNumber);
  if (!userBox) return null;
  const out = [];
  for (const r of RD.mergeRects(local, 2)) {
    const [x1, y1] = vp.convertToPdfPoint(r.x, r.y);
    const [x2, y2] = vp.convertToPdfPoint(r.x + r.w, r.y + r.h);
    const box = RD.clampRect(RD.padRect({
      x: Math.min(x1, x2), y: Math.min(y1, y2),
      w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
    }, 1), userBox);
    if (box) out.push(box);
  }
  if (!out.length) return null;
  if (unlessCovered && RD.coveredBy(RD.redactionsFor(pageNumber), out)) return false;
  return RD.addRedaction(pageNumber, out, meta);
}

// An area drag: the box itself, whatever is under it. This is the tool for a
// signature, a photograph, a stamp, or a scanned page whose text layer knows
// nothing — the cases the key can say nothing about.
function addAreaRedaction(pageNumber, box) {
  const wrapper = pageWrapperFor(pageNumber);
  if (!wrapper) return;
  const base = wrapper.getBoundingClientRect();
  const rect = {
    left: base.left + box.left, top: base.top + box.top,
    width: box.width, height: box.height,
  };
  if (storeBoxesFromClientRects(pageNumber, [rect], { kind: "area", label: "this area" })) {
    repaintRedactionsOnPage(pageNumber);
    updateRedactState();
  }
}

// A drag over text: what the selection covers, page by page. A selection can
// run across a page break, so each of the range's rectangles is filed under
// whichever page it sits on and the pages are marked separately.
function redactCurrentSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return 0;
  const range = sel.getRangeAt(0);
  if (!pagesEl.contains(range.commonAncestorContainer)) return 0;
  const label = sel.toString().replace(/\s+/g, " ").trim().slice(0, 120);
  const pages = [...pagesEl.querySelectorAll(".page-wrapper")].map((w) => ({
    pageNumber: Number(w.dataset.pageNumber), box: w.getBoundingClientRect(),
  }));
  const byPage = new Map();
  let wide = false;
  for (const cr of glyphRects(range)) {
    const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    const hit = pages.find((p) => cx >= p.box.left && cx <= p.box.right &&
                                  cy >= p.box.top && cy <= p.box.bottom);
    if (!hit) continue;
    // A rect the size of the page is a layer or a canvas the selection swept
    // up, not a line: marked, it blacked out the page.
    if (pageSized(cr, hit.box)) { wide = true; continue; }
    if (!byPage.has(hit.pageNumber)) byPage.set(hit.pageNumber, []);
    byPage.get(hit.pageNumber).push(cr);
  }
  let added = 0;
  for (const [pageNumber, rects] of byPage) {
    if (storeBoxesFromClientRects(pageNumber, rects, { kind: "text", label })) {
      repaintRedactionsOnPage(pageNumber);
      added++;
    }
  }
  if (added) {
    sel.removeAllRanges();
    toastSpread(label, spreadTextMark(label));
  }
  // Text turned across the page (a watermark, a stamp) has a box that size
  // too, and is left unmarked: said, so it is not taken for marked. The
  // selection goes too, as after a mark: its turned text is not tinted
  // (pageSized), and kept, every later mouseup in Redact (text), a click on
  // the toolbar's background or a button among them, said it again.
  if (wide && turnedTextIn(range)) {
    toast("Text turned across the page (a watermark or a stamp) was not marked from the selection: mark it with Area.", { timeout: 9000 });
    sel.removeAllRanges();
  }
  return added;
}
// Whether a range takes in a span of text whose own box is more than a
// quarter of its page both ways.
function turnedTextIn(range) {
  for (const layer of pagesEl.querySelectorAll(".page-wrapper > .textLayer")) {
    if (!range.intersectsNode(layer)) continue;
    const box = layer.parentElement.getBoundingClientRect();
    for (const sp of layer.querySelectorAll("span")) {
      const t = sp.firstChild;
      if (t && t.nodeType === Node.TEXT_NODE && t.data.trim() && range.intersectsNode(t) &&
          pageSized(sp.getBoundingClientRect(), box)) return true;
    }
  }
  return false;
}

// The key, over the whole document: every place a real value stands.
//
// The page's own spans are read back in first. applySelectableArea may have
// emptied some of them (the pleading gutter, anything outside a crop region) and
// a range over an empty span has no rectangle — so the text is restored, the
// geometry taken, and the page put back exactly as it was. A name is no less
// printed for being unselectable, and a redaction that skipped it would be a
// name left standing in a copy made to hide it.
function scanForKeyValues() {
  if (!redactReals) { statusEl.textContent = "Choose a pseudonym key first."; return; }
  RD.clearRedactions("key");
  const { found, missed } = sweepPages((text, map, measured) =>
    // …a name wrapped down a column included, read off the page as it is
    // LAID OUT (redact.columnNamesOver): a caption drawn a line at a time
    // across its columns has the other column between its halves in the
    // order the page was drawn in.
    RD.columnNamesOver(
      PK.findRealSpans(redactReals, text).map((hit) => ({ label: hit.real, parts: [RD.spanRangeFor(map, hit.start, hit.end)], keys: RD.charKeys(map, hit.start, hit.end) })),
      measured, (lay) => PK.findColumnSpans(redactReals, lay.text, lay.text)),
  { kind: "key" });
  updateRedactState();
  statusEl.textContent = found
    ? `Marked ${found} value${found === 1 ? "" : "s"} the key binds` +
      (missed ? `; ${missed} could not be placed on the page.` : ".")
    : "The key binds nothing that stands in this document.";
}

function toastSpread(label, n) {
  if (!n) return;
  toast(`“${label}” also marked in ${n} other place${n === 1 ? "" : "s"} in this document. Click a box to take it back off.`, { kind: "success", timeout: 5000 });
}

// Words marked by hand in one place are marked everywhere they stand in the
// document (redact.phraseHits: any case, whole words, a line break where the
// phrase has a space). A name blacked out on page 3 and readable on page 9 is
// not redacted. Places already under a box are not marked twice, so the count
// is the places this added.
function spreadTextMark(label) {
  const phrase = RD.spreadPhrase(label);
  if (!phrase) return 0;
  const { found } = sweepPages((text, map) =>
    RD.phraseHits(text, phrase).map((h) => ({ label: phrase, parts: [RD.spanRangeFor(map, h.start, h.end)] })),
  { kind: "text", unlessCovered: true });
  return found;
}

// Every page's text, read as the sweep reads it, and each place `namesOn`
// finds there ([{ label, parts }]) marked as `kind`.
//
// The page's own spans are read back in first. applySelectableArea may have
// emptied some of them (the pleading gutter, anything outside a crop region) and
// a range over an empty span has no rectangle — so the text is restored, the
// geometry taken, and the page put back exactly as it was. A name is no less
// printed for being unselectable, and a redaction that skipped it would be a
// name left standing in a copy made to hide it.
function sweepPages(namesOn, { kind, unlessCovered = false }) {
  let found = 0, missed = 0;
  for (const wrapper of pagesEl.querySelectorAll(".page-wrapper")) {
    const pageNumber = Number(wrapper.dataset.pageNumber);
    const textLayerDiv = wrapper.querySelector(".textLayer");
    const texts = pageSpans.get(pageNumber);
    if (!textLayerDiv || !texts || !texts.length) continue;
    const spans = textLayerDiv.querySelectorAll("span");
    // Put the emptied spans back for the length of the measurement.
    const emptied = [];
    texts.forEach((t, i) => {
      const el = spans[i];
      if (el && el.textContent !== t) { emptied.push(i); el.textContent = t; }
    });
    let added = 0;
    try {
      const measured = pageSpanBoxes(textLayerDiv, texts);
      const { text, map } = RD.pageTextFromSpans(measured);
      // A name's rectangles on screen, from its pieces of the page's spans
      // ({ startSpan, startOffset, endSpan, endOffset }); null where a piece
      // cannot be placed.
      const rectsOf = (parts) => {
        const rects = [];
        for (const r of parts) {
          const a = r && spans[r.startSpan], b = r && spans[r.endSpan];
          const an = a && a.firstChild, bn = b && b.firstChild;
          if (!an || !bn) return null;
          const range = document.createRange();
          try {
            range.setStart(an, Math.max(0, Math.min(r.startOffset, an.length || 0)));
            range.setEnd(bn, Math.max(0, Math.min(r.endOffset, bn.length || 0)));
          } catch { return null; }
          rects.push(...range.getClientRects());
        }
        return rects;
      };
      for (const n of namesOn(text, map, measured)) {
        const rects = rectsOf(n.parts);
        if (!rects || !rects.length) { missed++; continue; }
        const r = storeBoxesFromClientRects(pageNumber, rects, { kind, label: n.label }, { unlessCovered });
        if (r) { found++; added++; }
        else if (r === null) missed++;
      }
    } finally {
      for (const i of emptied) if (spans[i]) spans[i].textContent = "";
    }
    if (added || kind === "key") repaintRedactionsOnPage(pageNumber);
  }
  return { found, missed };
}

function updateRedactState() {
  const { boxes, pages } = RD.redactionCount();
  if (redactStateEl) redactStateEl.textContent = RD.countLabel(boxes, pages);
  if (redactSaveEl) redactSaveEl.disabled = !boxes || redactSaving;
  if (redactClearEl) redactClearEl.disabled = !boxes || redactSaving;
  if (redactScanEl) redactScanEl.disabled = !redactReals || redactSaving;
}

function setRedactKey(parsed) {
  redactKey = parsed || null;
  redactFwd = redactKey ? PK.compileForward(redactKey) : null;
  redactReals = redactKey ? PK.compileReals(redactKey) : null;
  updateRedactState();
}

async function loadRedactKeyFromFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const wb = await parseXlsx(bytes);
  if (!PK.sheetsLookLikeKey(wb.sheets)) {
    throw new Error(`${file.name} has no "Real Value" / "Replacement" header — not a pseudonym key.`);
  }
  const id = storeKey(PK.parseKey(wb.sheets, file.name), "");
  fillKeySelect(redactKeyEl, id);
  setRedactKey(keyLibrary()[id]);
  statusEl.textContent = `Key loaded: ${PK.keyTitle(redactKey)} — ${redactKey.warn.length} bound value${redactKey.warn.length === 1 ? "" : "s"}.`;
}

async function pickRedactKey() {
  if (window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({
        types: [{ description: "Pseudonym key", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }],
      });
      await loadRedactKeyFromFile(await h.getFile());
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return;
      if (!/picker|not allowed|SecurityError/i.test(String(e))) {
        statusEl.textContent = String(e.message || e);
        return;
      }
    }
  }
  if (redactKeyInputEl) redactKeyInputEl.click();
}

function setRedactMode(on) {
  redactMode = on;
  if (on) {
    // One drag, one tool. The other drag tools go quiet so nothing fights over
    // the mouse, exactly as the crop tool does when it opens.
    pageRotation.close();
    if (cropMode) setCropMode(false);
    if (Annots.currentTool()) Annots.setTool(null);
    if (rectSelectMode) {
      rectSelectMode = false;
      if (rectSelectToggleEl) rectSelectToggleEl.setAttribute("aria-pressed", "false");
      document.body.classList.remove("rect-select-mode");
    }
  }
  if (redactToggleEl) redactToggleEl.setAttribute("aria-pressed", String(on));
  if (redactBarEl) redactBarEl.hidden = !on;
  if (findRedactEl) findRedactEl.hidden = !on;
  document.body.classList.toggle("redact-mode", on);
  document.body.classList.toggle("redact-area-mode", on && redactMark === "area");
  updateRedactState();
  // The key is the baseline, so opening the tool with one in hand and nothing
  // marked sweeps the document at once: what the key binds is already proposed
  // before the first drag, and the hand starts from there rather than from a
  // blank page. Re-opening the tool over work already done leaves it alone.
  if (on && redactReals && !RD.redactionCount().boxes) scanForKeyValues();
}

// A page's bytes, rendered at the saving resolution with its boxes painted in.
// The black goes on AFTER the page is drawn and BEFORE the pixels are encoded,
// which is the whole trick: what was under a box was never in this image.
async function renderRedactedPage(pageNumber, scale) {
  const page = await pdfDoc.getPage(pageNumber);
  const delta = pageRotation.delta(pageNumber);
  const rotation = (((page.rotate + delta) % 360) + 360) % 360;
  const vp = page.getViewport({ scale, rotation });
  const pts = page.getViewport({ scale: 1, rotation });
  // Where the PDF's fonts are (pdf-fonts.js); read back as a JPEG, never shown.
  const canvas = fontCanvas(Math.max(1, Math.round(vp.width)), Math.max(1, Math.round(vp.height)));
  const ctx = canvas.getContext("2d");
  // A page with no background of its own would encode as black otherwise.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvasContext: ctx,
    viewport: vp,
    annotationMode: pdfjsLib.AnnotationMode.ENABLE_STORAGE,
  }).promise;
  ctx.fillStyle = "#000000";
  for (const box of RD.redactionsFor(pageNumber)) {
    for (const r of box.rects) {
      const [x1, y1, x2, y2] = vp.convertToViewportRectangle([r.x, r.y, r.x + r.w, r.y + r.h]);
      // Outward to whole pixels: half a pixel of a letter left showing along an
      // edge is half a letter more than a redaction may leave.
      const x = Math.floor(Math.min(x1, x2)), y = Math.floor(Math.min(y1, y2));
      ctx.fillRect(x, y, Math.ceil(Math.max(x1, x2)) - x, Math.ceil(Math.max(y1, y2)) - y);
    }
  }
  const bytes = await canvasBytes(canvas, "image/jpeg", 0.92);
  canvas.width = canvas.height = 0; // let the bitmap go before the next page
  return { bytes, format: "jpg", widthPts: pts.width, heightPts: pts.height };
}

function canvasBytes(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error("The page could not be rendered to an image.")); return; }
      blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
    }, type, quality);
  });
}

// The name the document is known by here, before the key touches it.
function currentDocumentName() {
  if (serverFilename) return serverFilename;
  const raw = filenameFromUrl(fileUrl) || "document";
  return computeSourceDisplay(raw.replace(/\.pdf$/i, "")) || raw;
}

async function saveRedactedCopy() {
  if (!pdfDoc) { statusEl.textContent = "PDF not loaded yet."; return; }
  const { boxes } = RD.redactionCount();
  if (!boxes) { statusEl.textContent = "Nothing is marked for redaction."; return; }
  redactSaving = true;
  updateRedactState();
  try {
    const dpi = parseInt(redactDpiEl && redactDpiEl.value, 10) || 200;
    const scale = dpi / 72;
    const total = pdfDoc.numPages;
    const pages = [];
    // EVERY page, not only the marked ones. A copy that kept its unmarked
    // pages as they were would carry a text layer on those pages, and a
    // document that is searchable everywhere except over the black boxes tells
    // a reader exactly where to look and hands them the rest of it besides.
    for (let pn = 1; pn <= total; pn++) {
      statusEl.textContent = `Redacting page ${pn} of ${total}…`;
      pages.push(await renderRedactedPage(pn, scale));
      // Let the tab breathe between pages — a long document is a long loop.
      await new Promise((r) => setTimeout(r, 0));
    }
    statusEl.textContent = "Writing the redacted copy…";
    const bytes = await buildRedactedPdf({ pages });
    // Forward through the key so the copy carries the pseudonymized name — or
    // a neutral one, where a bound value would still stand in it
    // (redact.scrubbedStem) — and never in place: this save has no path to the
    // open file at all.
    const name = sanitizePdfFilename(RD.redactedName(currentDocumentName(), {
      forward: redactFwd ? (t) => PK.translate(redactFwd, t).text : null,
      rows: redactKey ? PK.boundRows(redactKey) : [],
    }));
    const ok = await writeOutPdf(bytes, name);
    statusEl.textContent = ok
      ? `Saved ${name} — ${boxes} box${boxes === 1 ? "" : "es"} blacked out, no text layer, no metadata.`
      : "";
  } catch (e) {
    console.error("[pdf-viewer] redaction failed:", e);
    statusEl.textContent = "Redaction failed: " + (e && e.message ? e.message : e);
  } finally {
    redactSaving = false;
    updateRedactState();
  }
}

if (redactToggleEl) redactToggleEl.addEventListener("click", () => setRedactMode(!redactMode));
if (redactDoneEl)   redactDoneEl.addEventListener("click", () => setRedactMode(false));
if (redactMarkEl) redactMarkEl.addEventListener("change", () => {
  redactMark = redactMarkEl.value === "area" ? "area" : "text";
  document.body.classList.toggle("redact-area-mode", redactMode && redactMark === "area");
});
if (redactKeyEl) redactKeyEl.addEventListener("change", () => {
  setRedactKey(redactKeyEl.value ? keyLibrary()[redactKeyEl.value] : null);
  // A key chosen is a key meant to be used: the document is swept at once.
  if (redactKeyEl.value) scanForKeyValues();
});
if (redactLoadKeyEl) redactLoadKeyEl.addEventListener("click", pickRedactKey);
if (redactKeyInputEl) redactKeyInputEl.addEventListener("change", async () => {
  const f = redactKeyInputEl.files && redactKeyInputEl.files[0];
  redactKeyInputEl.value = "";
  if (!f) return;
  try { await loadRedactKeyFromFile(f); scanForKeyValues(); }
  catch (e) { statusEl.textContent = String(e.message || e); }
});
if (redactScanEl)  redactScanEl.addEventListener("click", scanForKeyValues);
if (redactClearEl) redactClearEl.addEventListener("click", () => {
  RD.clearRedactions();
  repaintAllRedactions();
  updateRedactState();
  statusEl.textContent = "Every box taken back off.";
});
if (redactSaveEl) redactSaveEl.addEventListener("click", saveRedactedCopy);

// A drag over text marks it. The mouseup is taken on the document rather than
// per page because a selection can cross a page break, and both halves of it
// are the same decision.
document.addEventListener("mouseup", () => {
  if (!redactMode || redactMark !== "text") return;
  // The selection is only final after the browser has finished settling it.
  setTimeout(() => {
    if (!redactMode || redactMark !== "text") return;
    if (redactCurrentSelection()) updateRedactState();
  }, 0);
});

// The most recent key is offered as soon as the viewer opens, so a case folder
// already shown to the text reader needs no second trip to the file picker.
{
  const lib = keyLibrary();
  const ids = keyIds(lib);
  fillKeySelect(redactKeyEl, ids[0] || "");
  if (ids.length) setRedactKey(lib[ids[0]]);
  updateRedactState();
}

// ── Crop tool: user-defined selectable-text region ──────────────────────────
// The user toggles the tool on and drags a box; text outside the box becomes
// non-selectable (see applySelectableArea). The region is saved and reused for
// every document until changed or reset — a reliable, user-controlled answer to
// margin line numbers (and anything else) leaking into selections.

// Validate a stored region; return null (whole page) if malformed.
function normalizeRegion(r) {
  if (!r || typeof r !== "object") return null;
  let { left, right, top, bottom } = r;
  if (![left, right, top, bottom].every((v) => typeof v === "number" && v >= 0 && v <= 1)) return null;
  if (right - left < 0.02 || bottom - top < 0.02) return null;
  return { left, right, top, bottom };
}

// Draw (or remove) the dashed region indicator on a page wrapper.
function updateCropOverlay(wrapper) {
  let box = wrapper.querySelector(".crop-region");
  if (!cropMode || !selectionRegion) {
    if (box) box.remove();
    return;
  }
  if (!box) {
    box = document.createElement("div");
    box.className = "crop-region";
    wrapper.appendChild(box);
  }
  const { left, right, top, bottom } = selectionRegion;
  box.style.left = `${left * 100}%`;
  box.style.top = `${top * 100}%`;
  box.style.width = `${(right - left) * 100}%`;
  box.style.height = `${(bottom - top) * 100}%`;
}

function updateAllCropOverlays() {
  for (const w of pagesEl.querySelectorAll(".page-wrapper")) updateCropOverlay(w);
}

function saveSelectionRegion() {
  chrome.storage.local.set({ textSelectionRegion: selectionRegion });
}

// Re-render so spans get their text back, then re-apply the current region.
async function reapplySelectableArea() {
  await renderAllPages();
  updateAllCropOverlays();
}

function setCropMode(on) {
  cropMode = on;
  if (on) {
    // Both bars sit in the same strip under the toolbar.
    pageRotation.close();
    if (redactMode) setRedactMode(false);
    // Turn off the other drag tools so their marquees don't fight the crop drag.
    if (Annots.currentTool()) Annots.setTool(null);
    if (rectSelectMode) {
      rectSelectMode = false;
      if (rectSelectToggleEl) rectSelectToggleEl.setAttribute("aria-pressed", "false");
      document.body.classList.remove("rect-select-mode");
    }
  }
  if (cropSelectEl) cropSelectEl.setAttribute("aria-pressed", String(on));
  document.body.classList.toggle("crop-mode", on);
  if (cropBarEl) cropBarEl.hidden = !on;
  updateAllCropOverlays();
}

if (cropSelectEl) cropSelectEl.addEventListener("click", () => setCropMode(!cropMode));
if (cropDoneEl)   cropDoneEl.addEventListener("click", () => setCropMode(false));
if (cropResetEl)  cropResetEl.addEventListener("click", async () => {
  selectionRegion = null;
  saveSelectionRegion();
  statusEl.textContent = "Selectable area reset to the full page.";
  await reapplySelectableArea();
});

// Marquee drag to define the region (only while the crop tool is active).
let _cropMarquee = null;
function ensureCropMarquee() {
  if (_cropMarquee) return _cropMarquee;
  _cropMarquee = document.createElement("div");
  _cropMarquee.id = "crop-marquee";
  document.body.appendChild(_cropMarquee);
  return _cropMarquee;
}
pagesEl.addEventListener("mousedown", (e) => {
  if (!cropMode || e.button !== 0) return;
  const wrapper = e.target.closest(".page-wrapper");
  if (!wrapper) return;
  e.preventDefault();
  // Document coordinates (pageX/pageY) + an absolutely-positioned marquee, so
  // the box stays over the same content if the page is scrolled mid-drag.
  const startX = e.pageX, startY = e.pageY;
  const box = ensureCropMarquee();
  box.style.display = "block";
  const paint = (x1, y1) => {
    box.style.left = `${Math.min(startX, x1)}px`;
    box.style.top = `${Math.min(startY, y1)}px`;
    box.style.width = `${Math.abs(x1 - startX)}px`;
    box.style.height = `${Math.abs(y1 - startY)}px`;
  };
  paint(startX, startY);
  const onMove = (ev) => paint(ev.pageX, ev.pageY);
  const onUp = async (ev) => {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", onUp, true);
    box.style.display = "none";
    // The wrapper's DOCUMENT position is scroll-invariant, so the region is
    // computed correctly regardless of any mid-drag scroll.
    const r = wrapper.getBoundingClientRect();
    const docLeft = r.left + window.scrollX, docTop = r.top + window.scrollY;
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const region = {
      left:   clamp((Math.min(startX, ev.pageX) - docLeft) / r.width),
      right:  clamp((Math.max(startX, ev.pageX) - docLeft) / r.width),
      top:    clamp((Math.min(startY, ev.pageY) - docTop) / r.height),
      bottom: clamp((Math.max(startY, ev.pageY) - docTop) / r.height),
    };
    const norm = normalizeRegion(region);
    if (!norm) { statusEl.textContent = "Draw a larger box to set the text area."; return; }
    selectionRegion = norm;
    saveSelectionRegion();
    statusEl.textContent = "Selectable area set.";
    await reapplySelectableArea();
  };
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", onUp, true);
});

// Download saves the original PDF to the user's Downloads folder. We trigger
// a regular browser download by creating an <a download> pointing at a blob
// built from the bytes we already fetched during initial load.
//
// Design intent: clicking Download means "save this file with the smart name
// and stop doing anything else." We use the cached bytes (no second fetch)
// and abort the in-flight render loop so PDF.js stops chewing through pages
// the user isn't waiting on. If the click lands before pages 1–2 have
// rendered (so the footer-derived filename isn't ready yet), we wait briefly
// for that pass to complete, then save with the better name.
downloadEl.addEventListener("click", async () => {
  if (!fileUrl) return;
  try {
    // If we haven't even fetched the bytes yet (Download clicked during the
    // initial fetch), fall back to a fresh fetch. This is the rare path.
    if (!pdfBytes) {
      statusEl.textContent = "Preparing download…";
      const got = await fetchPdf(fileUrl, fetch);
      if (got.notPdf) throw new Error("the link did not serve a PDF file");
      const resp = got.resp;
      // If we still don't have a server-derived name, take this fetch's
      // Content-Disposition before we discard the response.
      if (!serverFilename) {
        const headerName = filenameFromContentDisposition(
          resp.headers.get("Content-Disposition")
        );
        if (headerName) setDisplayName(headerName);
      }
      pdfBytes = got.buf;
    }

    // Wait briefly for the footer-title pass to complete if it hasn't yet.
    // The user explicitly chose "wait for the better name" over "save
    // immediately with whatever's available." Cap at 3s so a slow or
    // unusual PDF can't hang the download — past the timeout, we save
    // with whatever name is currently set.
    //
    // Important: we wait BEFORE aborting. If we aborted first, the render
    // loop would bail at the next signal check and never reach the footer
    // pass — so the promise we're waiting on would never resolve.
    if (footerTitleResolved) {
      statusEl.textContent = "Preparing download…";
      await Promise.race([
        footerTitleResolved,
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    }

    // Now stop the citation pipeline. Pages 1–2 have rendered (or the
    // 3s budget elapsed); we don't need pages 3+, link detection, or
    // link placement to finish. The user wants the file, not the links.
    // (Unless there are unsaved comments: then the tab stays open, and so
    // does its rendering.)
    if (renderAbort && !Annots.hasUnsaved()) renderAbort.abort();

    // Pick the best source name from this priority chain:
    //   1. serverFilename — already-simplified name set by setDisplayName
    //      (footer extraction or Content-Disposition pass).
    //   2. Name guessed from the URL.
    //   3. Literal "document".
    let chosen;
    if (serverFilename) {
      chosen = serverFilename; // already reflects the naming settings
    } else {
      const raw = filenameFromUrl(fileUrl) || "document";
      chosen = computeSourceDisplay(raw.replace(/\.pdf$/i, "")) || raw;
    }
    const filename = sanitizePdfFilename(chosen);

    // Build a blob from the cached bytes. .slice(0) so we don't transfer
    // ownership of pdfBytes — a subsequent Download click should still work.
    const blob = new Blob([(sourceBytes || pdfBytes).slice(0)], { type: "application/pdf" });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    statusEl.textContent = "";
    // Comments not saved yet stay on screen: the tab is not closed under them.
    if (Annots.hasUnsaved() || !fileUrl) {
      toast("Downloaded the original. Use Save as… to keep your changes.", { timeout: 5000 });
      return;
    }

    // Autoclose the viewer tab. The download is a separate Chrome
    // transaction by the time a.click() returns (the blob's been handed
    // off), so closing immediately doesn't cancel it. We try window.close()
    // first because it doesn't require the tabs permission, but Chrome
    // blocks it on tabs that weren't script-opened — which includes our
    // most common entry path (DNR redirect from a clicked PDF link). The
    // chrome.tabs.remove fallback always works since the tabs permission
    // is granted in manifest.json.
    //
    // We don't revokeObjectURL here on purpose: the tab going away tears
    // down the blob with it, so the usual 60s setTimeout cleanup would
    // never fire anyway. No leak.
    setTimeout(() => {
      window.close();
      // If window.close() was blocked, we'll still be here a tick later.
      chrome.tabs.getCurrent((tab) => {
        if (tab && tab.id != null) chrome.tabs.remove(tab.id);
      });
    }, 150);  // brief delay lets the user see "Downloaded." before the tab vanishes
  } catch (err) {
    console.error("Download failed:", err);
    statusEl.textContent = "Download failed: " + err.message;
    alert("Download failed: " + err.message);
  }
});

// Open in Chrome's built-in PDF viewer (no citation links). Useful when the
// user wants to print, fill a form, or use Chrome's PDF features. The
// extension's DNR rule will redirect again if the URL goes through the address
// bar, so we use #__nolink in the hash to bypass — the rule's regexFilter
// doesn't match URLs containing that fragment.
//
// Simpler: just window.open the file URL with a query that signals "skip our
// viewer". We add it via a tab navigation that bypasses our redirect by going
// through chrome.tabs API... but that needs a permission we don't have here.
// Easiest practical answer: open the original URL in a new tab and tell the
// user to use Chrome's "Always open PDFs in Adobe" or temporarily disable the
// extension. For now we just navigate to the file URL — Chrome's redirect
// will catch it again, but at least the user has the URL.
openOriginalEl.addEventListener("click", () => {
  if (!fileUrl) return;
  // Append the bypass token. The background script's high-priority allow
  // rule matches URLs containing this token and skips redirect, so the URL
  // opens in Chrome's built-in PDF viewer.
  const sep = fileUrl.includes("?") ? "&" : "?";
  const bypassUrl = fileUrl + sep + "citationlinker=skip";
  window.open(bypassUrl, "_blank");
});
syncZoomLabel();

// ── The page panel (right): thumbnails, bookmarks, comments, attachments ────
//
// An icon rail down the right edge switches the panel beside it, the way
// Acrobat's right-hand pane does. Clicking the open panel's icon again closes
// it. Thumbnails are drawn as they scroll into view, so a three-hundred-page
// document opens its panel at once.

const thumbnailToggleEl = document.getElementById("thumbnail-toggle");
const thumbnailPanelEl  = document.getElementById("thumbnail-panel");
const panelPagesEl      = document.getElementById("panel-pages");
const panelBookmarksEl  = document.getElementById("panel-bookmarks");
const panelCommentsEl   = document.getElementById("panel-comments");
const panelAttachmentsEl = document.getElementById("panel-attachments");
const commentsListEl    = document.getElementById("comments-list");
const commentsFilterEl  = document.getElementById("comments-filter");
const commentsCopyEl    = document.getElementById("comments-copy");
const commentsBadgeEl   = document.getElementById("comments-badge");
const attachmentsToggleEl = document.getElementById("attachments-toggle");
const panelTitleEl      = document.getElementById("panel-title");
const panelCloseEl      = document.getElementById("panel-close");
const tabPagesEl        = document.getElementById("tab-pages");
const tabBookmarksEl    = document.getElementById("tab-bookmarks");
const THUMB_SCALE = 0.15;
const PANELS = { pages: panelPagesEl, bookmarks: panelBookmarksEl, comments: panelCommentsEl, attachments: panelAttachmentsEl };
const PANEL_TITLES = { pages: "Pages", bookmarks: "Bookmarks", comments: "Comments", attachments: "Attachments" };
let activePanel = "pages";
// Each panel keeps its own width (the owner, 2026-12-17: "way to much of the
// bookmark panel is empty space", the Bookmarks list of short exhibit names
// standing at the width the Pages panel had been dragged to). A panel the
// reader has dragged keeps that width (`panelWidths`, saved by panel); one
// never dragged takes the width saved before panels had their own
// (`thumbPanelWidth`), except Bookmarks, which fits its longest title
// (`bookmarksFit`, within BOOKMARKS_FIT_MIN..MAX; a longer one ends in "…" and
// shows whole on hover). A double-click on the edge gives the open panel its
// own width back. Pages never dragged stands one thumbnail wide
// (PAGES_PANEL_WIDTH), whatever the old shared width was; dragged wider, its
// thumbnails stay THUMB_WIDTH and stand more to a row.
const panelWidths = {};
let legacyPanelWidth = null;
let bookmarksFit = null;
const BOOKMARKS_FIT_MIN = 180, BOOKMARKS_FIT_MAX = 360;
// The width a page is pictured at in the Pages panel, whatever the panel's
// (the owner, 2026-12-29: "Page thumbnails are enormous. Not really thumbnails
// at all" — they filled the panel however wide it had been dragged).
const THUMB_WIDTH = 120;
const PAGES_PANEL_WIDTH = 168; // one thumbnail, its padding and a scroll bar
const PANEL_DEFAULT_WIDTH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--thumb-panel-width")) || 232;
function panelWidthFor(name) {
  if (panelWidths[name]) return panelWidths[name];
  if (name === "bookmarks") return bookmarksFit || PANEL_DEFAULT_WIDTH;
  if (name === "pages") return PAGES_PANEL_WIDTH;
  return legacyPanelWidth || PANEL_DEFAULT_WIDTH;
}
// The width the bookmarks' longest title needs, measured on the open panel
// with every title at its natural width; null where the panel shows nothing
// to measure (closed, or a document with no bookmarks).
function measureBookmarksFit() {
  const items = panelBookmarksEl.querySelectorAll(".bookmark-item");
  const box = thumbnailPanelEl.getBoundingClientRect();
  if (!items.length || !box.width) return null;
  panelBookmarksEl.classList.add("measuring");
  let right = 0;
  for (const b of items) right = Math.max(right, b.getBoundingClientRect().right);
  panelBookmarksEl.classList.remove("measuring");
  const pad = parseFloat(getComputedStyle(panelBookmarksEl).paddingRight) || 0;
  // Room for a scroll bar the list may need, whether or not it has one now.
  const need = Math.ceil(right - box.left + pad + 14);
  return Math.max(BOOKMARKS_FIT_MIN, Math.min(BOOKMARKS_FIT_MAX, need));
}
// Puts the open panel at its width; a fit mode follows the change.
function applyPanelWidth() {
  if (activePanel === "bookmarks" && !panelWidths.bookmarks && bookmarksFit == null && panelBookmarksEl.dataset.loaded
      && thumbnailPanelEl.classList.contains("open")) bookmarksFit = measureBookmarksFit();
  const before = getComputedStyle(document.documentElement).getPropertyValue("--thumb-panel-width").trim();
  const w = setThumbPanelWidth(panelWidthFor(activePanel));
  if (before !== `${w}px` && document.body.classList.contains("thumbs-open")) refitSoon();
}

let thumbsRendered = false;
const thumbObserver = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    thumbObserver.unobserve(en.target);
    drawThumb(en.target);
  }
}, { root: panelPagesEl, rootMargin: "400px 0px" });

async function drawThumb(item) {
  const pn = Number(item.dataset.page);
  if (!pdfDoc || item.__drawn) return;
  item.__drawn = true;
  try {
    const page = await pdfDoc.getPage(pn);
    const rotation = (((page.rotate + pageRotation.delta(pn)) % 360) + 360) % 360;
    const base = page.getViewport({ scale: 1, rotation });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = page.getViewport({ scale: (THUMB_WIDTH / base.width) * dpr, rotation });
    const canvas = item.querySelector("canvas");
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    canvas.style.aspectRatio = `${base.width} / ${base.height}`;
    await renderPageOnto(page, canvas, { viewport: vp }).promise; // by way of the fonts' document (pdf-fonts.js)
  } catch { item.__drawn = false; }
}

async function renderThumbnails() {
  if (!pdfDoc || thumbsRendered) return;
  thumbsRendered = true;
  thumbObserver.disconnect();
  panelPagesEl.innerHTML = "";
  for (let pn = 1; pn <= pdfDoc.numPages; pn++) {
    const vp = pageViewportByNum.get(pn);
    const item = document.createElement("div");
    item.className = "thumb-item";
    item.dataset.page = pn;
    item.tabIndex = 0;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 0;
    canvas.style.width = `${THUMB_WIDTH}px`;
    canvas.style.aspectRatio = vp ? `${vp.width} / ${vp.height}` : "8.5 / 11";
    const label = document.createElement("span");
    label.className = "thumb-label";
    label.textContent = pn;
    item.appendChild(canvas);
    item.appendChild(label);
    item.addEventListener("click", () => scrollToPage(pn));
    item.addEventListener("keydown", (e) => { if (e.key === "Enter") scrollToPage(pn); });
    panelPagesEl.appendChild(item);
    thumbObserver.observe(item);
  }
  updateActiveThumbnail();
}

function scrollToPage(pn, { smooth = true } = {}) {
  const wrappers = pagesEl.querySelectorAll(".page-wrapper");
  const target = wrappers[pn - 1];
  if (!target) return;
  // One column: a smooth jump up or down is waited for until it ends
  // (scrollend), since a scroll write by the sideways hold would stop it
  // short; one that does not move vertically has no end to wait for.
  const held = sidewaysHeld();
  if (held && smooth && "onscrollend" in window) {
    const s = document.scrollingElement || document.documentElement;
    const top = window.scrollY + target.getBoundingClientRect().top - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
    sideways.jump = Math.abs(Math.max(0, Math.min(top, s.scrollHeight - s.clientHeight)) - window.scrollY) >= 1;
  }
  target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  // Where it lands sideways is the view held from there (a hidden app tab
  // has no widths to read); while a rebuild is landing its pages, the place
  // held before it is put back instead, as for a page not landed yet.
  if (held && !smooth && !sideways.building && document.documentElement.clientWidth) readSideways();
}

function updateActiveThumbnail() {
  if (!pdfDoc || !thumbnailPanelEl.classList.contains("open") || activePanel !== "pages") return;
  const activePage = visiblePageNumber();
  panelPagesEl.querySelectorAll(".thumb-item").forEach((el) => {
    const on = Number(el.dataset.page) === activePage;
    if (on === el.classList.contains("active")) return;
    el.classList.toggle("active", on);
    if (on) {
      const pr = panelPagesEl.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (r.top < pr.top || r.bottom > pr.bottom) el.scrollIntoView({ block: "nearest" });
    }
  });
}

let _thumbScrollRaf = 0;
document.addEventListener("scroll", () => {
  if (_thumbScrollRaf) return;
  _thumbScrollRaf = requestAnimationFrame(() => { _thumbScrollRaf = 0; updateActiveThumbnail(); });
}, { passive: true });

// Resolve a PDF.js outline destination to a 1-based page number.
async function destToPageNum(dest) {
  if (!dest) return null;
  try {
    const resolved = typeof dest === "string"
      ? await pdfDoc.getDestination(dest)
      : dest;
    if (!resolved || resolved[0] == null) return null;
    // A page given by NUMBER rather than by reference (some producers write
    // [3 /XYZ …], which pdf.js hands through as it stands): 0-based, as a
    // remote destination counts.
    if (Number.isInteger(resolved[0])) return resolved[0] >= 0 && resolved[0] < pdfDoc.numPages ? resolved[0] + 1 : null;
    const pageIndex = await pdfDoc.getPageIndex(resolved[0]);
    return pageIndex + 1;
  } catch {
    return null;
  }
}

function buildBookmarkTree(rows, container) {
  for (const row of rows) {
    const { item } = row;
    const btn = document.createElement("button");
    btn.className = "bookmark-item";
    btn.dataset.place = row.place;
    btn.textContent = row.title || "(untitled)";
    btn.title = row.title;
    btn.addEventListener("click", async () => {
      const pn = await destToPageNum(item.dest);
      if (pn) scrollToPage(pn);
      else if (item.url) window.open(item.url, "_blank", "noopener");
    });
    btn.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const n = countUnder(row);
      contextMenu(e.clientX, e.clientY, [
        { label: "Rename", icon: "pencil", action: () => renameBookmark(row, btn) },
        "-",
        { label: n ? `Delete, with the ${n} under it` : "Delete", icon: "trash", danger: true, action: () => deleteBookmark(row, n) },
      ]);
    });
    container.appendChild(btn);
    if (row.items.length) {
      const children = document.createElement("div");
      children.className = "bookmark-children";
      buildBookmarkTree(row.items, children);
      container.appendChild(children);
    }
  }
}

// Renaming and deleting bookmarks (bookmark-edits.js): on screen at once, in
// the file at the next save, undone with Ctrl+Z as a comment is.
let bookmarkOutline = null;      // pdf.js's outline of the document, as in the file
let bookmarkEditsShown = null;   // the edits the list was last drawn with
let finishBookmarkRename = null; // ends the rename being typed, keeping it
function renameBookmark(row, btn) {
  if (!Features.guard("modify")) return;
  if (finishBookmarkRename) finishBookmarkRename();
  if (!btn.isConnected) btn = panelBookmarksEl.querySelector(`.bookmark-item[data-place="${row.place}"]`);
  if (!btn) return;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "bookmark-rename";
  input.value = row.title;
  input.setAttribute("aria-label", "Bookmark name");
  let over = false;
  const end = (keep) => {
    if (over) return;
    over = true;
    finishBookmarkRename = null;
    const title = input.value.trim();
    input.replaceWith(btn);
    // An emptied name is no name: the bookmark keeps the one it had.
    if (keep && title && title !== row.title) Annots.setBookmarkEdits(renamed(Annots.getBookmarkEdits(), row.place, row.was, title));
  };
  finishBookmarkRename = () => end(true);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); end(true); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); }
  });
  input.addEventListener("blur", () => end(true));
  btn.replaceWith(input);
  input.focus();
  input.select();
}
function deleteBookmark(row, under) {
  if (!Features.guard("modify")) return;
  if (finishBookmarkRename) finishBookmarkRename();
  const before = Annots.getBookmarkEdits();
  const edits = deleted(before, row.place, row.was);
  Annots.setBookmarkEdits(edits);
  toast(under ? `Deleted “${row.title || "(untitled)"}” and the ${under} under it` : `Deleted “${row.title || "(untitled)"}”`, {
    timeout: 6000,
    // The bookmarks as they stood, whatever was marked on the pages since; not
    // once they were edited again or saved, where Ctrl+Z is the way back.
    action: { label: "Undo", run: () => { if (Annots.getBookmarkEdits() === edits) Annots.setBookmarkEdits(before); } },
  });
}
function drawBookmarks() {
  const top = panelBookmarksEl.scrollTop;
  bookmarkEditsShown = Annots.getBookmarkEdits();
  const rows = shownOutline(bookmarkOutline, bookmarkEditsShown);
  panelBookmarksEl.innerHTML = "";
  if (!rows.length) { panelEmpty(panelBookmarksEl, "bookmark", "This document has no bookmarks."); return; }
  buildBookmarkTree(rows, panelBookmarksEl);
  panelBookmarksEl.scrollTop = top;
}

function panelEmpty(el, ic, text) {
  el.innerHTML = `<div class="panel-empty">${icon(ic, { size: 26 })}<div></div></div>`;
  el.querySelector(".panel-empty div").textContent = text;
}

async function loadBookmarks() {
  if (!pdfDoc || panelBookmarksEl.dataset.loaded) return;
  panelBookmarksEl.dataset.loaded = "1";
  const doc = pdfDoc;
  const outline = await doc.getOutline();
  if (doc !== pdfDoc) return; // another document was opened meanwhile
  finishBookmarkRename = null;
  bookmarkOutline = outline || [];
  drawBookmarks();
  if (!bookmarkOutline.length) return;
  bookmarksFit = null;
  if (activePanel === "bookmarks") applyPanelWidth();
}

// Kept for the code that still speaks in the old tab names.
function switchTab(tab) { showPanel(tab, { open: thumbnailPanelEl.classList.contains("open") }); }

function showPanel(name, { open = true } = {}) {
  activePanel = PANELS[name] ? name : "pages";
  for (const [k, el] of Object.entries(PANELS)) if (el) el.hidden = k !== activePanel;
  if (panelTitleEl) panelTitleEl.textContent = organizeMode && activePanel === "pages" ? "Organize pages" : PANEL_TITLES[activePanel];
  thumbnailPanelEl.classList.toggle("open", open);
  document.body.classList.toggle("thumbs-open", open);
  for (const b of document.querySelectorAll("#side-rail .rail-btn")) b.setAttribute("aria-pressed", String(open && b.dataset.panel === activePanel));
  if (tabPagesEl) tabPagesEl.classList.toggle("active", activePanel === "pages");
  if (tabBookmarksEl) tabBookmarksEl.classList.toggle("active", activePanel === "bookmarks");
  if (open) applyPanelWidth();
}

async function openPanel(name) {
  if (organizeMode && name !== "pages") await exitOrganize();
  showPanel(name, { open: true });
  try { chrome.storage.local.set({ sidePanel: name }); } catch { /* ok */ }
  await refreshOpenPanel();
}
async function closePanel() {
  if (organizeMode) await exitOrganize();
  showPanel(activePanel, { open: false });
  try { chrome.storage.local.set({ sidePanel: null }); } catch { /* ok */ }
}
async function refreshOpenPanel() {
  if (!thumbnailPanelEl.classList.contains("open")) return;
  switch (activePanel) {
    case "pages": if (!organizeMode) await renderThumbnails(); updateActiveThumbnail(); break;
    case "bookmarks": await loadBookmarks(); break;
    case "comments": renderCommentsPanel(); break;
    case "attachments": renderAttachments(); break;
  }
}

for (const b of document.querySelectorAll("#side-rail .rail-btn")) {
  b.addEventListener("click", () => {
    const open = thumbnailPanelEl.classList.contains("open") && activePanel === b.dataset.panel;
    if (open) closePanel(); else openPanel(b.dataset.panel);
  });
}
if (panelCloseEl) panelCloseEl.addEventListener("click", closePanel);
chrome.storage.local.get({ sidePanel: null }, ({ sidePanel }) => {
  if (sidePanel && PANELS[sidePanel] && sidePanel !== "attachments") openPanel(sidePanel);
});

// Comments: the list follows the annotation set, a beat behind it.
let _commentsTimer = 0;
let commentsKind = "all"; // the list's filter: all, comments, highlights (annotations.js, listed)
function renderCommentsPanel() {
  Annots.renderComments(commentsListEl, commentsFilterEl ? commentsFilterEl.value : "", commentsKind);
  syncCommentsCopy();
}

// ── Copying the comments ─────────────────────────────────────────────────────
//
// The Comments panel's Copy button: the PDF's name, then each comment listed
// that says something (a highlight alone is left out; owner, 2026-12-30)
// with its page and lines, its highlighted words and what it says
// (comment-copy.js). The page and lines are the ones a copy with citation
// gives (lineLocator): as printed on the page.
function commentsToCopy() {
  return Annots.listed(commentsFilterEl ? commentsFilterEl.value : "", commentsKind).filter(hasComment);
}
function syncCommentsCopy() {
  if (!commentsCopyEl) return;
  const n = commentsToCopy().length;
  const some = commentsFilterEl && commentsFilterEl.value.trim();
  commentsCopyEl.hidden = !n;
  commentsCopyEl.innerHTML = `${icon("copy", { size: 14 })}<span></span>`;
  commentsCopyEl.querySelector("span").textContent = `Copy ${some ? `the ${n} shown` : n === 1 ? "the comment" : `all ${n} comments`}`;
}
/** The words standing under a markup's quads, off the page's text layer. */
function textUnder(a) {
  const wrapper = pageWrapperFor(a.page), vp = pageViewportByNum.get(a.page);
  const layer = wrapper && wrapper.querySelector(".textLayer");
  if (!layer || !vp) return "";
  const base = wrapper.getBoundingClientRect();
  const spans = [...layer.querySelectorAll("span")]
    .filter((s) => s.firstChild && s.firstChild.nodeType === Node.TEXT_NODE)
    .map((s) => ({ node: s.firstChild, r: s.getBoundingClientRect() }));
  const pieces = [], range = document.createRange(), taken = new Set();
  for (const q of a.quads) {
    const [x1, y1, x2, y2] = vp.convertToViewportRectangle(quadBox(q));
    const box = { left: base.left + Math.min(x1, x2), right: base.left + Math.max(x1, x2), top: base.top + Math.min(y1, y2), bottom: base.top + Math.max(y1, y2) };
    spans.forEach(({ node, r }, i) => {
      if (r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom) return;
      let run = null;
      for (let c = 0; c < node.length; c++) {
        range.setStart(node, c); range.setEnd(node, c + 1);
        const g = range.getBoundingClientRect();
        const x = (g.left + g.right) / 2, y = (g.top + g.bottom) / 2, key = `${i}:${c}`;
        if (!g.width || taken.has(key) || x < box.left || x > box.right || y < box.top || y > box.bottom) { run = null; continue; }
        taken.add(key);
        if (!run) pieces.push(run = { text: "", left: g.left, right: g.right, top: g.top, bottom: g.bottom });
        run.text += node.data[c];
        run.left = Math.min(run.left, g.left); run.right = Math.max(run.right, g.right);
        run.top = Math.min(run.top, g.top); run.bottom = Math.max(run.bottom, g.bottom);
      }
    });
  }
  return joinPieces(pieces);
}
/** Where a comment is: "p. 5:3-6", or "p. 5" on a page without line numbers; the PDF's own page beside it where the printed number is another. */
function whereOf(parts) {
  if (parts.length > 1 && printedPage(parts[0].page) > 0) {
    const str = lineLocator(new Map(parts.map((p) => [p.page, bandOf(p)])), parts.map((p) => p.page)).str;
    return printedPage(parts[0].page) === parts[0].page ? str : `${str} (PDF pp. ${parts[0].page}-${parts[parts.length - 1].page})`;
  }
  const a = parts[0];
  const str = pageViewportByNum.get(a.page) && printedPage(a.page) > 0 ? lineLocator(new Map([[a.page, bandOf(a)]]), [a.page]).str : "";
  if (!str) return `PDF p. ${a.page}`;
  return printedPage(a.page) === a.page ? str : `${str} (PDF p. ${a.page})`;
}
/** How far down its page a comment runs, as lineLocator takes it. */
function bandOf(a) {
  const vp = pageViewportByNum.get(a.page);
  const boxes = a.quads ? a.quads.map(quadBox) : [a.rect];
  const { pageHeight, pageY } = vp.rawDims;
  let top = (pageY + pageHeight - Math.max(...boxes.map((b) => b[3]))) / pageHeight;
  let bottom = (pageY + pageHeight - Math.min(...boxes.map((b) => b[1]))) / pageHeight;
  // A sticky note's icon is as tall as two lines: the line at its middle.
  if (a.type === "note") top = bottom = (top + bottom) / 2;
  return { top, bottom };
}
/** A comment as it is copied: a passage running over a page break whole, though each page has a mark of its own. */
function copyEntry(a) {
  const read = a.quads ? textUnder(a) : "";
  const rest = a.quads ? Annots.all().filter((b) => restOf(a, b, read)) : [];
  const parts = [a, ...rest].sort((x, y) => x.page - y.page);
  return {
    type: a.type, author: a.author, says: saysOf(a), where: whereOf(parts),
    passage: rest.length ? parts.map((p) => (p === a ? read : textUnder(p))).join(" ") : passageOf(a.quote, read),
  };
}
async function copyComments(list, { alone = false } = {}) {
  if (!list.length || !Features.guard("copy")) return;
  // The lines and the words come off the pages, which a long document is still laying out.
  if (!pagesTextReady) { flashStatus("The pages are still being read. Copy again in a moment."); return; }
  const name = saveNameForDoc();
  const entries = list.map(copyEntry).filter((e) => alone || saysMore(e));
  if (!entries.length) { flashStatus("These highlights have no comments to copy"); return; }
  const ok = await writeClipboard(commentsText(name, entries, Annots.getAuthor()));
  flashStatus(ok ? `Copied ${alone && !saysMore(entries[0]) ? "the passage" : entries.length === 1 ? "1 comment" : `${entries.length} comments`} from ${name}` : "Copy failed");
}
if (commentsCopyEl) commentsCopyEl.addEventListener("click", () => copyComments(commentsToCopy()));
function syncCommentsBadge() {
  const n = Annots.all().filter((a) => a.type !== "link" && a.type !== "textedit").length;
  if (commentsBadgeEl) { commentsBadgeEl.hidden = !n; commentsBadgeEl.textContent = n > 99 ? "99+" : String(n); }
}
Annots.onChange((what = {}) => {
  syncCommentsBadge();
  syncUndoButtons();
  syncSaveButton();
  if (bookmarkOutline && Annots.getBookmarkEdits() !== bookmarkEditsShown) drawBookmarks();
  if (what.text) return; // typing in a note: the list catches up on the next change
  if (activePanel !== "comments" || !thumbnailPanelEl.classList.contains("open")) return;
  clearTimeout(_commentsTimer);
  _commentsTimer = setTimeout(renderCommentsPanel, what.selection ? 0 : 120);
});
if (commentsFilterEl) commentsFilterEl.addEventListener("input", renderCommentsPanel);
for (const b of document.querySelectorAll("#comments-kind button")) b.addEventListener("click", () => {
  commentsKind = b.dataset.kind;
  for (const x of document.querySelectorAll("#comments-kind button")) x.setAttribute("aria-pressed", String(x === b));
  renderCommentsPanel();
});

// Attachments: files embedded in the PDF, saved out on a click.
function syncAttachmentsRail() {
  if (attachmentsToggleEl) attachmentsToggleEl.hidden = !docAttachments.length;
  if (!docAttachments.length && activePanel === "attachments" && thumbnailPanelEl.classList.contains("open")) openPanel("pages");
}
function renderAttachments() {
  panelAttachmentsEl.innerHTML = "";
  if (!docAttachments.length) { panelEmpty(panelAttachmentsEl, "paperclip", "This document has no attachments."); return; }
  for (const att of docAttachments) {
    const b = document.createElement("button");
    b.className = "attachment-item";
    b.innerHTML = `${icon("file", { size: 18 })}<span class="att-name"></span><span class="att-size"></span>${icon("download", { size: 16 })}`;
    b.querySelector(".att-name").textContent = att.name + (att.page ? ` · p. ${att.page}` : "");
    b.querySelector(".att-size").textContent = att.size != null ? formatSize(att.size) : "";
    b.title = att.desc || `Save ${att.name}`;
    b.addEventListener("click", () => Features.saveAttachment(att));
    panelAttachmentsEl.appendChild(b);
  }
}
function formatSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

// ── Organize pages: reorder / rotate / delete / extract ─────────────────────
//
// Turns the Pages panel into an editor. Changes are collected into a page
// "plan" (order + per-page rotation; omitted pages are deletions) and applied
// only on "Apply & Save": current highlights are baked into the file first,
// then the plan is applied with pdf-lib (which carries each page's annotations
// along), and the viewer reloads from the result. Extract writes the checked
// pages to a *new* file, leaving the current document untouched.
const organizeBarEl = document.getElementById("organize-bar");
const orgApplyEl    = document.getElementById("org-apply");
const orgExtractEl  = document.getElementById("org-extract");
const orgResetEl    = document.getElementById("org-reset");
const orgDoneEl     = document.getElementById("org-done");

let organizeMode = false;
let pagePlan = [];             // [{ id, srcIndex(0-based), rotate(0/90/180/270) }]
const organizeSel = new Set(); // plan-entry ids checked for extract
const thumbDataUrlCache = new Map(); // srcIndex -> dataURL
let _planSeq = 0;
let _dragId = null;

function saveNameForDoc() {
  return sanitizePdfFilename(serverFilename || "document");
}

async function bakeCurrentEdits() {
  // Comments and markup → annotations in the bytes, so page moves, rotations
  // and stamps carry them along with their pages.
  return buildEditedPdf({ srcBytes: pdfBytes.slice(0), annotations: annotationSaveData() });
}

async function buildThumbCache() {
  if (!pdfDoc) return;
  for (let i = 0; i < pdfDoc.numPages; i++) {
    if (thumbDataUrlCache.has(i)) continue;
    const page = await pdfDoc.getPage(i + 1);
    const vp = page.getViewport({ scale: THUMB_SCALE * 2 });
    const c = fontCanvas(Math.round(vp.width), Math.round(vp.height)); // where the PDF's fonts are (pdf-fonts.js)
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    thumbDataUrlCache.set(i, c.toDataURL());
    c.width = c.height = 0;
  }
}

function ctrlBtn(glyph, title, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "org-ctrl" + (glyph === "trash" ? " danger" : "");
  b.innerHTML = icon(glyph, { size: 14 });
  b.title = title;
  b.setAttribute("aria-label", title);
  b.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
  return b;
}

function updateOrganizeButtons() {
  if (orgExtractEl) orgExtractEl.disabled = organizeSel.size === 0;
}

function renderOrganizeList() {
  panelPagesEl.innerHTML = "";
  pagePlan.forEach((entry, idx) => {
    const item = document.createElement("div");
    item.className = "thumb-item organize";
    item.draggable = true;
    item.dataset.id = String(entry.id);

    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.className = "org-check";
    chk.checked = organizeSel.has(entry.id);
    chk.title = "Check to include in Extract";
    chk.addEventListener("click", (e) => e.stopPropagation());
    chk.addEventListener("change", () => {
      if (chk.checked) organizeSel.add(entry.id); else organizeSel.delete(entry.id);
      updateOrganizeButtons();
    });

    const box = document.createElement("div");
    box.className = "org-thumb-box";
    const img = document.createElement("img");
    img.className = "org-thumb";
    img.src = thumbDataUrlCache.get(entry.srcIndex) || "";
    img.style.transform = `rotate(${entry.rotate}deg)`;
    box.appendChild(img);

    const label = document.createElement("span");
    label.className = "thumb-label";
    label.textContent = entry.srcIndex + 1 === idx + 1
      ? `${idx + 1}`
      : `${idx + 1} · was ${entry.srcIndex + 1}`;

    const controls = document.createElement("div");
    controls.className = "org-controls";
    controls.append(
      ctrlBtn("arrow-up", "Move up", () => moveEntry(idx, -1)),
      ctrlBtn("arrow-down", "Move down", () => moveEntry(idx, 1)),
      ctrlBtn("rotate-cw", "Rotate 90°", () => rotateEntry(idx)),
      ctrlBtn("trash", "Delete page", () => deleteEntry(idx)),
    );

    item.append(chk, box, label, controls);

    item.addEventListener("dragstart", (e) => {
      _dragId = entry.id;
      item.classList.add("dragging");
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    });
    item.addEventListener("dragend", () => { _dragId = null; item.classList.remove("dragging"); });
    item.addEventListener("dragover", (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "move"; });
    item.addEventListener("drop", (e) => {
      e.preventDefault();
      if (_dragId != null && _dragId !== entry.id) reorderPlan(_dragId, entry.id);
    });

    panelPagesEl.appendChild(item);
  });
  updateOrganizeButtons();
}

function moveEntry(idx, dir) {
  const j = idx + dir;
  if (j < 0 || j >= pagePlan.length) return;
  [pagePlan[idx], pagePlan[j]] = [pagePlan[j], pagePlan[idx]];
  renderOrganizeList();
}

function rotateEntry(idx) {
  pagePlan[idx].rotate = (pagePlan[idx].rotate + 90) % 360;
  renderOrganizeList();
}

function deleteEntry(idx) {
  if (pagePlan.length <= 1) { statusEl.textContent = "A document must keep at least one page."; return; }
  const [removed] = pagePlan.splice(idx, 1);
  organizeSel.delete(removed.id);
  renderOrganizeList();
}

function reorderPlan(dragId, targetId) {
  const from = pagePlan.findIndex((p) => p.id === dragId);
  if (from < 0) return;
  const [moved] = pagePlan.splice(from, 1);
  const to = pagePlan.findIndex((p) => p.id === targetId);
  pagePlan.splice(to < 0 ? pagePlan.length : to, 0, moved);
  renderOrganizeList();
}

function resetPlanToIdentity() {
  pagePlan = [];
  organizeSel.clear();
  for (let i = 0; i < (pdfDoc ? pdfDoc.numPages : 0); i++) {
    // Rotation the user already applied on screen starts the plan where they
    // left it — the organize thumbnails are unrotated renders, so the plan's
    // angle is what turns them, and Apply writes the same angle either way.
    pagePlan.push({ id: ++_planSeq, srcIndex: i, rotate: pageRotation.delta(i + 1) });
  }
}

function resetOrganizeState() {
  organizeMode = false;
  if (organizeBarEl) organizeBarEl.hidden = true;
  if (organizeEl) organizeEl.setAttribute("aria-pressed", "false");
  document.body.classList.remove("organize-mode");
  pagePlan = [];
  organizeSel.clear();
}

async function enterOrganize() {
  if (!pdfDoc || organizeMode) return;
  // Open the panel WITHOUT the normal thumbnail render — that runs async and
  // would interleave with the organize list we build below.
  showPanel("pages", { open: true });
  if (panelTitleEl) panelTitleEl.textContent = "Organize pages";
  statusEl.textContent = "Preparing pages…";
  await buildThumbCache();
  resetPlanToIdentity();
  organizeMode = true;
  if (organizeBarEl) organizeBarEl.hidden = false;
  if (organizeEl) organizeEl.setAttribute("aria-pressed", "true");
  document.body.classList.add("organize-mode");
  renderOrganizeList();
  statusEl.textContent = "";
}

async function exitOrganize() {
  resetOrganizeState();
  thumbsRendered = false;
  panelPagesEl.innerHTML = "";
  if (panelTitleEl) panelTitleEl.textContent = PANEL_TITLES[activePanel];
  if (thumbnailPanelEl.classList.contains("open") && activePanel === "pages") await renderThumbnails();
}

// Reload the viewer from freshly-edited bytes, refreshing pages, highlights,
// and thumbnails while leaving the display name/naming choice intact.
// `plan`, when the edit moved or turned pages, is the page plan it applied, so
// OCR'd pages follow their page (see remapOcrPages); without one, every page is
// where it was.
// `fromTwin`: the other viewer of a PDF open twice changed it (twin-view.js); a
// page turned on screen only stays turned, unless the plan moved the pages.
async function reloadEditedBytes(out, plan = null, { keepPlace = false, fromTwin = false } = {}) {
  if (plan) remapOcrPages(plan);
  const pn = keepPlace ? visiblePageNumber() : null;
  const y = keepPlace ? window.scrollY : 0;
  // Turned pages change height, so the place is the page and how far down it
  // the window was, put back as that page is rebuilt (rerenderKeepingPlace).
  const place = keepPlace && plan ? captureScroll() : null;
  resetOrganizeState();
  // The bytes we're about to load already carry whatever rotation was pending,
  // so keeping the view angles would turn every page a second time.
  if (!fromTwin || plan) pageRotation.clear();
  thumbDataUrlCache.clear();
  thumbsRendered = false;
  panelPagesEl.innerHTML = "";
  // The document on disk keeps the protection it had; the viewer goes on
  // working on the plain bytes, so the security survives the reload.
  const security = docSecurity;
  const src = sourceBytes;
  // The bookmarks are read again from the new bytes (refreshOpenPanel, below);
  // the list on screen stands until then.
  bookmarkOutline = null;
  delete panelBookmarksEl.dataset.loaded;
  restoreScroll = place;
  await renderBytes(out.slice(0));
  if (security && !docSecurity) docSecurity = security;
  if (src && !editingAllowed) sourceBytes = src;
  syncSecurityTools();
  // Same pages, same sizes: back to the same spot. Turned pages change
  // height, so then it is back to the same page.
  if (keepPlace && pn) {
    if (plan) {
      if (!place || restoreScroll === place) scrollToPage(pn, { smooth: false });
      restoreScroll = null;
    } else window.scrollTo(0, y);
  }
  if (thumbnailPanelEl.classList.contains("open")) refreshOpenPanel();
  if (Twin && !fromTwin) Twin.reloaded(plan);
}

async function applyOrganize() {
  if (!organizeMode || !pdfBytes) return;
  if (orgApplyEl) orgApplyEl.disabled = true;
  try {
    statusEl.textContent = "Applying page changes…";
    const baked = await bakeCurrentEdits();
    const plan = pagePlan.map((p) => ({ srcIndex: p.srcIndex, rotate: p.rotate }));
    const out = await applyPagePlan({ srcBytes: baked, plan });
    const ok = await writeOutPdf(out, saveNameForDoc(), { inPlace: true });
    if (ok) { await reloadEditedBytes(out, plan); statusEl.textContent = "Saved."; }
    else statusEl.textContent = "";
  } catch (e) {
    console.error("[pdf-viewer] organize failed:", e);
    statusEl.textContent = "Page changes failed.";
  } finally {
    if (orgApplyEl) orgApplyEl.disabled = false;
  }
}

async function extractSelectedPages() {
  const sel = pagePlan.filter((p) => organizeSel.has(p.id));
  if (!sel.length) { statusEl.textContent = "No pages checked to extract."; return; }
  if (!pdfBytes) return;
  if (orgExtractEl) orgExtractEl.disabled = true;
  try {
    statusEl.textContent = "Extracting…";
    const baked = await bakeCurrentEdits();
    const out = await applyPagePlan({
      srcBytes: baked,
      plan: sel.map((p) => ({ srcIndex: p.srcIndex, rotate: p.rotate })),
    });
    const ok = await writeOutPdf(out, `${saveNameForDoc()} (extract).pdf`);
    statusEl.textContent = ok ? `Extracted ${sel.length} page${sel.length === 1 ? "" : "s"}.` : "";
  } catch (e) {
    console.error("[pdf-viewer] extract failed:", e);
    statusEl.textContent = "Extract failed.";
  } finally {
    if (orgExtractEl) orgExtractEl.disabled = false;
  }
}

if (organizeEl) organizeEl.addEventListener("click", () => {
  if (organizeMode) exitOrganize(); else enterOrganize();
});
if (orgApplyEl)   orgApplyEl.addEventListener("click", applyOrganize);
if (orgExtractEl) orgExtractEl.addEventListener("click", extractSelectedPages);
if (orgResetEl)   orgResetEl.addEventListener("click", () => { resetPlanToIdentity(); renderOrganizeList(); });
if (orgDoneEl)    orgDoneEl.addEventListener("click", exitOrganize);

// ── Bates numbering ─────────────────────────────────────────────────────────
const batesModalEl    = document.getElementById("bates-modal");
const batesPrefixEl   = document.getElementById("bates-prefix");
const batesStartEl    = document.getElementById("bates-start");
const batesDigitsEl   = document.getElementById("bates-digits");
const batesPositionEl = document.getElementById("bates-position");
const batesPreviewEl  = document.getElementById("bates-preview");
const batesCancelEl   = document.getElementById("bates-cancel");
const batesApplyEl    = document.getElementById("bates-apply");

function batesDigits() { return Math.min(12, Math.max(1, parseInt(batesDigitsEl.value, 10) || 6)); }
function batesStart()  { const n = parseInt(batesStartEl.value, 10); return Number.isFinite(n) && n >= 0 ? n : 1; }

function updateBatesPreview() {
  if (!batesPreviewEl) return;
  batesPreviewEl.textContent = `${batesPrefixEl.value || ""}${String(batesStart()).padStart(batesDigits(), "0")}`;
}

function openBatesModal() {
  if (!pdfBytes || !batesModalEl) return;
  updateBatesPreview();
  batesModalEl.hidden = false;
}
function closeBatesModal() { if (batesModalEl) batesModalEl.hidden = true; }

async function applyBates() {
  if (!pdfBytes) { statusEl.textContent = "PDF not loaded yet."; return; }
  if (batesApplyEl) batesApplyEl.disabled = true;
  try {
    statusEl.textContent = "Adding Bates numbers…";
    const baked = await bakeCurrentEdits();
    const out = await stampBates({
      srcBytes: baked,
      prefix: batesPrefixEl.value || "",
      start: batesStart(),
      digits: batesDigits(),
      position: batesPositionEl.value || "br",
    });
    const ok = await writeOutPdf(out, saveNameForDoc(), { inPlace: true });
    if (ok) { closeBatesModal(); await reloadEditedBytes(out); statusEl.textContent = "Saved."; }
    else statusEl.textContent = "";
  } catch (e) {
    console.error("[pdf-viewer] bates failed:", e);
    statusEl.textContent = "Bates numbering failed.";
  } finally {
    if (batesApplyEl) batesApplyEl.disabled = false;
  }
}

if (batesEl)       batesEl.addEventListener("click", openBatesModal);
if (batesCancelEl) batesCancelEl.addEventListener("click", closeBatesModal);
if (batesApplyEl)  batesApplyEl.addEventListener("click", applyBates);
if (batesModalEl)  batesModalEl.addEventListener("click", (e) => { if (e.target === batesModalEl) closeBatesModal(); });
[batesPrefixEl, batesStartEl, batesDigitsEl].forEach((el) => {
  if (el) el.addEventListener("input", updateBatesPreview);
});

// Generic "stamp then save in place and reload" runner shared by the
// header/footer and watermark tools.
async function runStampAndSave(makeBytes, busyMsg, applyBtn) {
  if (!pdfBytes) { statusEl.textContent = "PDF not loaded yet."; return false; }
  if (applyBtn) applyBtn.disabled = true;
  try {
    statusEl.textContent = busyMsg;
    const baked = await bakeCurrentEdits();
    const out = await makeBytes(baked);
    const ok = await writeOutPdf(out, saveNameForDoc(), { inPlace: true });
    if (ok) { await reloadEditedBytes(out); statusEl.textContent = "Saved."; }
    else statusEl.textContent = "";
    return ok;
  } catch (e) {
    console.error("[pdf-viewer] stamp failed:", e);
    statusEl.textContent = "Stamp failed.";
    return false;
  } finally {
    if (applyBtn) applyBtn.disabled = false;
  }
}

// ── Header / footer ─────────────────────────────────────────────────────────
const hfModalEl  = document.getElementById("hf-modal");
const hfCancelEl = document.getElementById("hf-cancel");
const hfApplyEl  = document.getElementById("hf-apply");
const hfInputs = {
  hl: document.getElementById("hf-hl"), hc: document.getElementById("hf-hc"), hr: document.getElementById("hf-hr"),
  fl: document.getElementById("hf-fl"), fc: document.getElementById("hf-fc"), fr: document.getElementById("hf-fr"),
};
function openHfModal()  { if (pdfBytes && hfModalEl) { hfModalEl.hidden = false; hfInputs.hl?.focus(); } }
function closeHfModal() { if (hfModalEl) hfModalEl.hidden = true; }
async function applyHeaderFooter() {
  const slots = {};
  let any = false;
  for (const k of Object.keys(hfInputs)) {
    const v = hfInputs[k] ? hfInputs[k].value.trim() : "";
    if (v) { slots[k] = v; any = true; }
  }
  if (!any) { statusEl.textContent = "Enter header or footer text first."; return; }
  const ok = await runStampAndSave(
    (baked) => stampHeaderFooter({ srcBytes: baked, slots }),
    "Adding header/footer…", hfApplyEl,
  );
  if (ok) closeHfModal();
}
if (headerFooterEl) headerFooterEl.addEventListener("click", openHfModal);
if (hfCancelEl)     hfCancelEl.addEventListener("click", closeHfModal);
if (hfApplyEl)      hfApplyEl.addEventListener("click", applyHeaderFooter);
if (hfModalEl)      hfModalEl.addEventListener("click", (e) => { if (e.target === hfModalEl) closeHfModal(); });

// ── Watermark ───────────────────────────────────────────────────────────────
const wmModalEl    = document.getElementById("watermark-modal");
const wmTextEl     = document.getElementById("wm-text");
const wmSizeEl     = document.getElementById("wm-size");
const wmOpacityEl  = document.getElementById("wm-opacity");
const wmColorEl    = document.getElementById("wm-color");
const wmDiagonalEl = document.getElementById("wm-diagonal");
const wmCancelEl   = document.getElementById("wm-cancel");
const wmApplyEl    = document.getElementById("wm-apply");
const WM_COLORS = { gray: [0.5, 0.5, 0.5], red: [0.8, 0.1, 0.1], blue: [0.1, 0.3, 0.8], black: [0, 0, 0] };
function openWmModal()  { if (pdfBytes && wmModalEl) { wmModalEl.hidden = false; wmTextEl?.focus(); } }
function closeWmModal() { if (wmModalEl) wmModalEl.hidden = true; }
async function applyWatermark() {
  const text = wmTextEl ? wmTextEl.value.trim() : "";
  if (!text) { statusEl.textContent = "Enter watermark text first."; return; }
  const fontSize = Math.min(200, Math.max(8, parseInt(wmSizeEl.value, 10) || 60));
  const opacity = Math.min(1, Math.max(0.01, (parseInt(wmOpacityEl.value, 10) || 15) / 100));
  const color = WM_COLORS[wmColorEl.value] || WM_COLORS.gray;
  const diagonal = !!(wmDiagonalEl && wmDiagonalEl.checked);
  const ok = await runStampAndSave(
    (baked) => stampWatermark({ srcBytes: baked, text, fontSize, opacity, color, diagonal }),
    "Adding watermark…", wmApplyEl,
  );
  if (ok) closeWmModal();
}
if (watermarkEl) watermarkEl.addEventListener("click", openWmModal);
if (wmCancelEl)  wmCancelEl.addEventListener("click", closeWmModal);
if (wmApplyEl)   wmApplyEl.addEventListener("click", applyWatermark);
if (wmModalEl)   wmModalEl.addEventListener("click", (e) => { if (e.target === wmModalEl) closeWmModal(); });

// ── Split into multiple PDFs ────────────────────────────────────────────────
const splitModalEl   = document.getElementById("split-modal");
const splitModeEl    = document.getElementById("split-mode");
const splitChunkEl   = document.getElementById("split-chunk");
const splitChunkRow  = document.getElementById("split-chunk-row");
const splitRangesEl  = document.getElementById("split-ranges");
const splitRangesRow = document.getElementById("split-ranges-row");
const splitSummaryEl = document.getElementById("split-summary");
const splitCancelEl  = document.getElementById("split-cancel");
const splitApplyEl   = document.getElementById("split-apply");

// Consecutive-index groups of at most `n` pages: [[0,1],[2,3],[4]] for n=2.
function chunkGroups(total, n) {
  const size = Math.max(1, Math.floor(n) || 1);
  const groups = [];
  for (let i = 0; i < total; i += size) {
    const g = [];
    for (let k = i; k < Math.min(i + size, total); k++) g.push(k);
    groups.push(g);
  }
  return groups;
}

// Parse "1-3, 5, 8-" into 0-based index groups (one group per token). An open
// end ("8-") runs to the last page; an open start ("-3") starts at page 1.
function parseRanges(str, total) {
  const groups = [];
  for (const tokRaw of String(str || "").split(",")) {
    const tok = tokRaw.trim();
    if (!tok) continue;
    let a, b;
    if (tok.includes("-")) {
      const [s, e] = tok.split("-");
      a = s.trim() === "" ? 1 : parseInt(s, 10);
      b = e.trim() === "" ? total : parseInt(e, 10);
    } else {
      a = b = parseInt(tok, 10);
    }
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    a = Math.max(1, Math.min(total, a));
    b = Math.max(1, Math.min(total, b));
    if (a > b) [a, b] = [b, a];
    const idx = [];
    for (let p = a; p <= b; p++) idx.push(p - 1);
    if (idx.length) groups.push(idx);
  }
  return groups;
}

function splitGroups() {
  const total = pdfDoc ? pdfDoc.numPages : 0;
  const mode = splitModeEl ? splitModeEl.value : "chunks";
  if (mode === "single") return chunkGroups(total, 1);
  if (mode === "ranges") return parseRanges(splitRangesEl ? splitRangesEl.value : "", total);
  return chunkGroups(total, parseInt(splitChunkEl ? splitChunkEl.value : "1", 10));
}

function updateSplitUi() {
  const mode = splitModeEl ? splitModeEl.value : "chunks";
  if (splitChunkRow)  splitChunkRow.hidden  = mode !== "chunks";
  if (splitRangesRow) splitRangesRow.hidden = mode !== "ranges";
  const n = splitGroups().length;
  if (splitSummaryEl) splitSummaryEl.textContent = n ? `${n} file${n === 1 ? "" : "s"}` : "—";
  if (splitApplyEl) splitApplyEl.disabled = n === 0;
}

function partName(base, indices) {
  const first = indices[0] + 1;
  const last = indices[indices.length - 1] + 1;
  const span = first === last ? `p${first}` : `p${first}-${last}`;
  return `${base} ${span}.pdf`;
}

function openSplitModal() {
  if (!pdfBytes || !splitModalEl) return;
  updateSplitUi();
  splitModalEl.hidden = false;
}
function closeSplitModal() { if (splitModalEl) splitModalEl.hidden = true; }

async function applySplit() {
  if (!pdfBytes) { statusEl.textContent = "PDF not loaded yet."; return; }
  const groups = splitGroups();
  if (!groups.length) { statusEl.textContent = "Nothing to split — check your ranges."; return; }
  // Ask for the destination folder FIRST, while the click's user activation is
  // still fresh (the pdf-lib work below is async and would consume it).
  if (splitApplyEl) splitApplyEl.disabled = true;
  try {
    const base = saveNameForDoc().replace(/\.pdf$/i, "");
    let dirHandle = null;
    let useFolder = false;
    if (window.showDirectoryPicker) {
      try {
        dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
        useFolder = true;
      } catch (e) {
        if (e && e.name === "AbortError") { statusEl.textContent = ""; return; }
      }
    }
    statusEl.textContent = "Splitting…";
    const baked = await bakeCurrentEdits();
    const parts = await splitPdf({ srcBytes: baked, groups });
    if (!parts.length) { statusEl.textContent = "Nothing to split."; return; }
    let written = 0;
    for (const part of parts) {
      const name = partName(base, part.indices);
      const blob = new Blob([part.bytes], { type: "application/pdf" });
      if (useFolder && dirHandle) {
        const fh = await dirHandle.getFileHandle(name, { create: true });
        const w = await fh.createWritable();
        await w.write(blob);
        await w.close();
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = name; a.click();
        URL.revokeObjectURL(url);
      }
      written++;
    }
    closeSplitModal();
    statusEl.textContent = useFolder
      ? `Saved ${written} file${written === 1 ? "" : "s"} to the folder.`
      : `Downloaded ${written} file${written === 1 ? "" : "s"}.`;
  } catch (e) {
    console.error("[pdf-viewer] split failed:", e);
    statusEl.textContent = "Split failed.";
  } finally {
    if (splitApplyEl) splitApplyEl.disabled = false;
  }
}

if (splitEl)       splitEl.addEventListener("click", openSplitModal);
if (splitCancelEl) splitCancelEl.addEventListener("click", closeSplitModal);
if (splitApplyEl)  splitApplyEl.addEventListener("click", applySplit);
if (splitModalEl)  splitModalEl.addEventListener("click", (e) => { if (e.target === splitModalEl) closeSplitModal(); });
[splitModeEl, splitChunkEl, splitRangesEl].forEach((el) => {
  if (el) el.addEventListener("input", updateSplitUi);
});

// ── Add images as pages ─────────────────────────────────────────────────────
function loadImageEl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

// Normalize an image File to bytes pdf-lib can embed. JPEG/PNG pass through
// untouched (no re-encode, no quality loss); anything else the browser can
// decode (WebP, GIF, BMP…) is drawn to a canvas and exported as PNG.
async function normalizeImageFile(file) {
  const ab = await file.arrayBuffer();
  const type = (file.type || "").toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg") return { bytes: new Uint8Array(ab), format: "jpg" };
  if (type === "image/png") return { bytes: new Uint8Array(ab), format: "png" };
  const url = URL.createObjectURL(new Blob([ab], { type: type || "application/octet-stream" }));
  try {
    const img = await loadImageEl(url);
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0);
    const pngBlob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    if (!pngBlob) return null;
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), format: "png" };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function addImagesAsPages() {
  if (!pdfBytes) return;
  const files = await pickFiles({ multiple: true, description: "Images", accept: { "image/*": [".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"] } });
  if (!files || !files.length) return;
  if (imagesEl) imagesEl.disabled = true;
  try {
    statusEl.textContent = "Adding images…";
    const images = [];
    for (const f of files) {
      const norm = await normalizeImageFile(f);
      if (norm) images.push(norm);
    }
    if (!images.length) { statusEl.textContent = "No usable images."; return; }
    const baked = await bakeCurrentEdits();
    const out = await appendImagesAsPages({ srcBytes: baked, images });
    const ok = await writeOutPdf(out, saveNameForDoc(), { inPlace: true });
    if (ok) {
      await reloadEditedBytes(out);
      const n = images.length;
      statusEl.textContent = `Added ${n} image page${n === 1 ? "" : "s"} at the end.`;
    } else statusEl.textContent = "";
  } catch (e) {
    console.error("[pdf-viewer] add images failed:", e);
    statusEl.textContent = "Adding images failed.";
  } finally {
    if (imagesEl) imagesEl.disabled = false;
  }
}

if (imagesEl) imagesEl.addEventListener("click", addImagesAsPages);

// ── Tools rail collapse ──────────────────────────────────────────────────────
// Collapse the left-margin tools rail to an icon-only strip (Acrobat-style),
// reclaiming horizontal space. The state is persisted so it sticks across docs
// and app updates.
function applyToolsCollapsed(on) {
  document.body.classList.toggle("tools-collapsed", on);
  if (toolsRailCollapseEl) {
    toolsRailCollapseEl.setAttribute("aria-expanded", String(!on));
    toolsRailCollapseEl.title = on ? "Expand the tools panel" : "Collapse the tools panel";
  }
}
// A narrow window starts with the rail collapsed so the page keeps its room;
// expanding it there lasts until the window crosses the width again.
const NARROW_RAIL = 1100;
let railPref = false;   // the stored choice for wide windows
let railNarrowOverride = null;
const isNarrow = () => window.innerWidth < NARROW_RAIL;
function syncToolsRail() {
  applyToolsCollapsed(isNarrow() ? (railNarrowOverride ?? true) : railPref);
}
if (toolsRailCollapseEl) {
  toolsRailCollapseEl.addEventListener("click", () => {
    const on = !document.body.classList.contains("tools-collapsed");
    if (isNarrow()) {
      railNarrowOverride = on;
    } else {
      railPref = on;
      try { chrome.storage.local.set({ toolsRailCollapsed: on }); } catch { /* ok */ }
    }
    applyToolsCollapsed(on);
  });
  let wasNarrow = isNarrow();
  window.addEventListener("resize", () => {
    if (isNarrow() === wasNarrow) return;
    wasNarrow = isNarrow();
    railNarrowOverride = null;
    syncToolsRail();
  });
  syncToolsRail();
  try {
    chrome.storage.local.get({ toolsRailCollapsed: false }, (s) => { railPref = !!s.toolsRailCollapsed; syncToolsRail(); });
  } catch { /* ok */ }
}

// ── Light / dark theme ────────────────────────────────────────────────────────
// The viewer defaults to dark; data-theme="light" on <html> flips it to light.
// The choice is stored in localStorage (read synchronously by a tiny <head>
// script so light mode doesn't flash dark on load). localStorage works in both
// the extension page and the hosted PWA, so no chrome.storage round-trip needed.
const themeToggleEl = document.getElementById("theme-toggle");
function applyTheme(theme) {
  const light = theme === "light";
  document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
  if (themeToggleEl) {
    setIcon(themeToggleEl.querySelector("[data-icon]") || themeToggleEl, light ? "moon" : "sun");
    themeToggleEl.title = light ? "Switch to dark mode" : "Switch to light mode";
  }
}
// Reflect whatever the pre-paint <head> script already applied.
let currentTheme = "dark";
try { if (localStorage.getItem("pdfViewerTheme") === "light") currentTheme = "light"; } catch { /* ok */ }
if (themeToggleEl) {
  applyTheme(currentTheme);
  themeToggleEl.addEventListener("click", () => {
    currentTheme = currentTheme === "light" ? "dark" : "light";
    applyTheme(currentTheme);
    try { localStorage.setItem("pdfViewerTheme", currentTheme); } catch { /* ok */ }
  });
}
// Switched elsewhere (Home's ☀/🌙, another tab or window): follow it at once.
window.addEventListener("storage", (e) => {
  if (e.key !== "pdfViewerTheme") return;
  currentTheme = e.newValue === "light" ? "light" : "dark";
  applyTheme(currentTheme);
});

// ── Fill form ───────────────────────────────────────────────────────────────
// Renders editable HTML controls over the PDF's AcroForm fields. Edits are kept
// in `formValues` (keyed by field name) so they survive zoom re-renders; on save
// they're written back with pdf-lib's form API, optionally flattened.
const fillFormEl   = document.getElementById("fill-form");
const formBarEl    = document.getElementById("form-bar");
const formSaveEl   = document.getElementById("form-save");
const formFlattenEl = document.getElementById("form-flatten");
const formCancelEl = document.getElementById("form-cancel");

let formMode = false;
let docHasForm = false;
const formValues = new Map(); // fieldName -> string | boolean | string[]
const WIDGET_ANNOTATION_TYPE = 20; // pdfjsLib.AnnotationType.WIDGET

function updateFormMenuItem() {
  if (fillFormEl) fillFormEl.hidden = !docHasForm;
}

async function renderFormOverlaysForPage(page, viewport, layerDiv) {
  layerDiv.innerHTML = "";
  let annots;
  try {
    annots = await page.getAnnotations({ intent: "display" });
  } catch {
    return;
  }
  for (const a of annots) {
    if (!a || a.annotationType !== WIDGET_ANNOTATION_TYPE || !a.fieldName || !a.rect) continue;
    if (a.fieldType === "Btn" && a.pushButton) continue; // action buttons have no value
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
    const left = Math.min(x1, x2), top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1), height = Math.abs(y2 - y1);
    if (width < 2 || height < 2) continue;
    const name = a.fieldName;
    const stored = formValues.has(name) ? formValues.get(name) : undefined;
    let ctrl = null;

    if (a.fieldType === "Tx") {
      ctrl = a.multiLine ? document.createElement("textarea") : document.createElement("input");
      if (!a.multiLine) ctrl.type = "text";
      const cur = stored !== undefined ? stored : (a.fieldValue || "");
      ctrl.value = cur == null ? "" : String(cur);
      if (a.maxLen) ctrl.maxLength = a.maxLen;
      ctrl.style.fontSize = `${Math.max(8, Math.min(height * 0.7, 16))}px`;
      ctrl.addEventListener("input", () => formValues.set(name, ctrl.value));
    } else if (a.fieldType === "Btn" && a.checkBox) {
      ctrl = document.createElement("input");
      ctrl.type = "checkbox";
      const cur = stored !== undefined ? stored : !!(a.fieldValue && a.fieldValue !== "Off");
      ctrl.checked = !!cur;
      ctrl.addEventListener("change", () => formValues.set(name, ctrl.checked));
    } else if (a.fieldType === "Btn" && a.radioButton) {
      ctrl = document.createElement("input");
      ctrl.type = "radio";
      ctrl.name = `radio-${name}`;
      ctrl.value = a.buttonValue == null ? "" : String(a.buttonValue);
      const sel = stored !== undefined ? stored : a.fieldValue;
      ctrl.checked = sel != null && String(sel) === ctrl.value;
      ctrl.addEventListener("change", () => { if (ctrl.checked) formValues.set(name, ctrl.value); });
    } else if (a.fieldType === "Ch" && a.options && a.options.length) {
      ctrl = document.createElement("select");
      if (a.multiSelect) ctrl.multiple = true;
      const cur = stored !== undefined ? stored : a.fieldValue;
      const curArr = Array.isArray(cur) ? cur.map(String) : (cur != null ? [String(cur)] : []);
      for (const opt of a.options) {
        const o = document.createElement("option");
        o.value = String(opt.exportValue);
        o.textContent = String(opt.displayValue != null ? opt.displayValue : opt.exportValue);
        if (curArr.includes(o.value)) o.selected = true;
        ctrl.appendChild(o);
      }
      ctrl.addEventListener("change", () => {
        formValues.set(name, ctrl.multiple
          ? Array.from(ctrl.selectedOptions).map((o) => o.value)
          : ctrl.value);
      });
    }
    if (!ctrl) continue;

    ctrl.classList.add("form-field");
    ctrl.style.left = `${left}px`;
    ctrl.style.top = `${top}px`;
    ctrl.style.width = `${width}px`;
    ctrl.style.height = `${height}px`;
    if (a.readOnly) ctrl.disabled = true;
    layerDiv.appendChild(ctrl);
  }
}

async function populateAllFormOverlays() {
  const wrappers = pagesEl.querySelectorAll(".page-wrapper");
  for (let i = 0; i < wrappers.length; i++) {
    const layer = wrappers[i].querySelector(".formLayer");
    if (!layer) continue;
    const page = await pdfDoc.getPage(i + 1);
    await renderFormOverlaysForPage(page, page.getViewport({ scale: currentScale }), layer);
  }
}

function clearAllFormOverlays() {
  for (const l of pagesEl.querySelectorAll(".formLayer")) l.innerHTML = "";
}

async function enterFormMode() {
  if (!docHasForm || formMode) return;
  pageRotation.close(); // shares the strip under the toolbar with the form bar
  formMode = true;
  formValues.clear();
  document.body.classList.add("form-mode");
  if (formBarEl) formBarEl.hidden = false;
  statusEl.textContent = "Fill the form fields, then Save.";
  await populateAllFormOverlays();
}

function exitFormMode() {
  formMode = false;
  document.body.classList.remove("form-mode");
  if (formBarEl) formBarEl.hidden = true;
  clearAllFormOverlays();
  formValues.clear();
}

async function saveFilledForm(flatten) {
  if (!formMode || !pdfBytes) return;
  if (formSaveEl) formSaveEl.disabled = true;
  if (formFlattenEl) formFlattenEl.disabled = true;
  try {
    statusEl.textContent = flatten ? "Flattening form…" : "Saving form…";
    const values = Object.fromEntries(formValues);
    const baked = await bakeCurrentEdits();
    const out = await fillForm({ srcBytes: baked, values, flatten });
    const ok = await writeOutPdf(out, saveNameForDoc(), { inPlace: true });
    if (ok) {
      exitFormMode();
      await reloadEditedBytes(out); // recomputes docHasForm + refreshes pages
      statusEl.textContent = flatten ? "Form flattened and saved." : "Form saved.";
    } else statusEl.textContent = "";
  } catch (e) {
    console.error("[pdf-viewer] form save failed:", e);
    statusEl.textContent = "Form save failed.";
  } finally {
    if (formSaveEl) formSaveEl.disabled = false;
    if (formFlattenEl) formFlattenEl.disabled = false;
  }
}

if (fillFormEl)   fillFormEl.addEventListener("click", enterFormMode);
if (formSaveEl)   formSaveEl.addEventListener("click", () => saveFilledForm(false));
if (formFlattenEl) formFlattenEl.addEventListener("click", () => saveFilledForm(true));
if (formCancelEl) formCancelEl.addEventListener("click", exitFormMode);

// Drag the panel's left edge to resize it; each panel keeps its own width
// (panelWidths, by activePanel).
// --thumb-panel-width drives both the panel and the content offset; persist it
// across sessions.
//
// The panel's right edge is pinned beside the side rail, so its width is that
// edge's x minus the pointer's x. Measured from the window's right edge it
// would also count the side rail and a classic scrollbar, and a grab with no
// move would widen the panel by 48 to 63px. The gap between the pointer and
// the panel's edge at the grab is kept for the whole drag, so a grab anywhere
// on the 8px handle moves nothing until the pointer does; and the right edge
// is read on every move, so the edge stays under the pointer even if the
// window or its scrollbar changes mid-drag.
const thumbResizeEl = document.getElementById("thumb-resize");
function setThumbPanelWidth(px) {
  const w = Math.max(100, Math.min(px, Math.round(window.innerWidth * 0.6)));
  document.documentElement.style.setProperty("--thumb-panel-width", `${w}px`);
  return w;
}
chrome.storage.local.get({ thumbPanelWidth: null, panelWidths: null }, ({ thumbPanelWidth, panelWidths: saved }) => {
  if (thumbPanelWidth) legacyPanelWidth = thumbPanelWidth;
  if (saved && typeof saved === "object") {
    for (const k of Object.keys(PANELS)) if (Number(saved[k]) > 0) panelWidths[k] = Number(saved[k]);
  }
  setThumbPanelWidth(panelWidthFor(activePanel));
  if (thumbnailPanelEl.classList.contains("open")) applyPanelWidth();
});
if (thumbResizeEl) {
  thumbResizeEl.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    thumbResizeEl.setPointerCapture(e.pointerId);
    // A fit mode follows the panel's width too, but once, when the drag ends:
    // a refit on every move started a rebuild at each pause, and the next one
    // read the page in view from a column still filling, so a long document
    // landed on page 1. Until then `refitting` keeps the old fit from bringing
    // a sideways scroll bar with it (refitSoon).
    const fitting = !!(zoomMode && pdfDoc);
    if (fitting) document.body.classList.add("refitting");
    const w0 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--thumb-panel-width"));
    const gap = thumbnailPanelEl.getBoundingClientRect().right - e.clientX - w0;
    let w = null;
    // The capture outlives the panel being hidden mid-drag (Ctrl+L's
    // presentation mode, or a second finger on the Pages button), and a hidden
    // panel's box is all zeros. Measuring from that would shrink the panel to
    // its 100px minimum and save it, so moves are skipped while it has no box.
    const onMove = (ev) => {
      const r = thumbnailPanelEl.getBoundingClientRect();
      if (!r.width) return;
      w = setThumbPanelWidth(r.right - ev.clientX - gap);
    };
    // Chrome can release at a point no pointermove reached, so the release is
    // applied too, unless the pointer never left the grab point.
    const onUp = (ev) => { if (w != null || ev.clientX !== e.clientX) onMove(ev); };
    // Losing the capture ends the drag on a release and on a cancelled pointer
    // alike, so no listener is left behind to resize the panel on a later hover.
    // It fires after pointerup, so the release point is in w by then.
    const onEnd = () => {
      thumbResizeEl.removeEventListener("pointermove", onMove);
      thumbResizeEl.removeEventListener("pointerup", onUp);
      thumbResizeEl.removeEventListener("lostpointercapture", onEnd);
      if (w != null) { panelWidths[activePanel] = w; chrome.storage.local.set({ panelWidths: { ...panelWidths } }); }
      if (fitting && w != null && zoomMode && pdfDoc) refitSoon();
      else if (fitting) document.body.classList.remove("refitting");
    };
    thumbResizeEl.addEventListener("pointermove", onMove);
    thumbResizeEl.addEventListener("pointerup", onUp);
    thumbResizeEl.addEventListener("lostpointercapture", onEnd);
  });
  // A double-click gives the open panel its own width back (Bookmarks: fitted
  // to its titles again).
  thumbResizeEl.addEventListener("dblclick", () => {
    delete panelWidths[activePanel];
    if (activePanel === "bookmarks") bookmarksFit = null;
    chrome.storage.local.set({ panelWidths: { ...panelWidths } });
    applyPanelWidth();
  });
}

// ── Auto-scroll ─────────────────────────────────────────────────────────────
// Hands-free reading: the document creeps upward at your reading pace so long
// PDFs don't need constant wheeling. Toolbar button, the floating speed bar,
// and the A / Space / [ / ] / Esc shortcuts all live in autoscroll.js; the
// render pipeline feeds it page text and tells it when layout changed.
autoScroll.init({ pagesEl, status: flashStatus });

// ── Page rotation ───────────────────────────────────────────────────────────
// Sideways scans and landscape exhibits. The angles live in rotation.js (with
// the floating bar and the R / Shift+R shortcuts); what belongs here is the
// part that touches the document: re-rendering the pages at the new angle and,
// when the reader asks for it, writing the rotation into the file.

// Rotate pages in `bytes` by the per-page angles in `deltas`
// (Map<pageNumber, degrees>). Same operation Organize pages applies, so a
// rotation saved from either place lands in the file identically.
function rotationPlan(deltas) {
  const plan = [];
  for (let i = 0; i < pdfDoc.numPages; i++) {
    plan.push({ srcIndex: i, rotate: deltas.get(i + 1) || 0 });
  }
  return plan;
}

async function applyRotationToBytes(bytes, deltas) {
  return applyPagePlan({ srcBytes: bytes, plan: rotationPlan(deltas) });
}

// Re-draw every page at the current angles, then put the reader back on the
// page they were reading — a rotated page changes height, so the old scroll
// offset would land somewhere else in the document.
//
// The place is put back the moment the page being read is rebuilt, as a zoom
// does (restoreScroll), not once the whole render is over: emptying #pages
// drops the window to the top of the document, and the render goes on to read
// every page's text (and OCR a scan's) before it returns, so the old
// scrollToPage at the end left the reader at page 1 for all that time and
// then put them at the top of their page rather than where they were on it
// (the owner, 2026-11-24: "when I use the page rotate button on a single
// page, it moves me back up to the top of the document"). The end still
// catches a render that never rebuilt that page (aborted by another).
async function rerenderKeepingPlace() {
  if (!pdfDoc) return;
  const pn = visiblePageNumber();
  restoreScroll = captureScroll();
  await renderAllPages();
  if (!organizeMode && thumbnailPanelEl.classList.contains("open")) {
    thumbsRendered = false;
    panelPagesEl.innerHTML = "";
    await renderThumbnails();
  }
  if (restoreScroll && restoreScroll.pn === pn) {
    restoreScroll = null;
    scrollToPage(pn, { smooth: false });
  }
  updatePageIndicator();
}

async function saveRotationToFile(deltas) {
  if (!pdfBytes) { statusEl.textContent = "PDF not loaded yet."; return; }
  try {
    statusEl.textContent = "Saving rotation…";
    // The comments go in first, so page rotation carries them along. A web
    // PDF's first save is a Save As (writeOutPdf), and the copy becomes the
    // document from then on.
    const src = await bakeCurrentEdits();
    const out = await applyRotationToBytes(src, deltas);
    const ok = await writeOutPdf(out, saveNameForDoc(), { inPlace: true });
    if (!ok) { statusEl.textContent = ""; return; }
    // Reload from the result so the file and the view agree (and the angles
    // reset to zero).
    await reloadEditedBytes(out, rotationPlan(deltas), { keepPlace: true });
    Annots.markSaved();
    window.dispatchEvent(new Event("pdfviewer:saved"));
    statusEl.textContent = "";
    toast("Rotation saved", { kind: "success" });
  } catch (e) {
    console.error("[pdf-viewer] rotation save failed:", e);
    statusEl.textContent = "Saving the rotation failed.";
  }
}

pageRotation.init({
  status: flashStatus,
  beforeOpen: () => {
    if (cropMode) setCropMode(false);
    if (redactMode) setRedactMode(false);
    if (organizeMode) exitOrganize();
  },
  blocked: () => organizeMode,
  rerender: rerenderKeepingPlace,
  save: saveRotationToFile,
  canSave: () => !!pdfBytes,
  currentPage: visiblePageNumber,
  numPages: () => (pdfDoc ? pdfDoc.numPages : 0),
});

// ══ App wiring ═══════════════════════════════════════════════════════════════
// The pieces built in their own modules, joined to the document here: the
// annotation engine, the document tools, Find, print, the menus, the tools
// panel's search, and the keyboard.

hydrateIcons();

// Which permission each tool needs, when the document's security restricts
// what can be done with it (features.js: allowed / guard).
function permissionFor(tool) {
  if (["edittext", "image", "whiteout", "link"].includes(tool)) return "modify";
  if (["signature", "initials", "typewriter", "check", "cross", "date"].includes(tool)) return "fill";
  return "annotate";
}

Annots.init({
  getViewport: (pn) => pageViewportByNum.get(pn),
  scrollToPage,
  numPages: () => (pdfDoc ? pdfDoc.numPages : 0),
  status: (m) => { if (m) toast(m, { timeout: 2200 }); },
  canUse: (tool) => Features.guard(permissionFor(tool)),
  pickImageFor: (kind) => (kind === "image" ? pickImage() : pickSignature(kind)),
  getTextBlocks: textBlocksForPage,
  sampleTextColor,
  copyComment: (a) => copyComments([a], { alone: true }),
});
setMarkupSink((pn, rects, kind, text) => (Features.guard("annotate") ? Annots.createMarkup(pn, rects, kind, text) : null));

Twin = createTwin({
  Annots,
  hasDoc: () => !!(pdfDoc && pdfBytes),
  bytes: () => pdfBytes,
  file: () => ({
    handle: localFileHandle, disk: pdfDisk, editing: editingAllowed, local: isLocalDocument, security: docSecurity, source: sourceBytes,
    overrode: userOverrodeName, name: serverFilename, shown: filenameEl.textContent,
  }),
  takeFile: (f) => {
    localFileHandle = f.handle;
    pdfDisk = f.disk;
    isLocalDocument = f.local;
    docSecurity = f.security;
    sourceBytes = f.source;
    setEditingEnabled(f.editing);
    syncSecurityTools();
    userOverrodeName = f.overrode;
    serverFilename = f.name;
    if (filenameEl.textContent !== f.shown) paintDisplayName(f.shown);
  },
  reload: (bytes, plan) => reloadEditedBytes(bytes, plan, { keepPlace: true, fromTwin: true }),
});

Features = createFeatures({
  getBytes: () => pdfBytes,
  getSourceBytes: () => sourceBytes,
  getDoc: () => pdfDoc,
  fileName: () => saveNameForDoc(),
  writeOut: writeOutPdf,
  reload: reloadEditedBytes,
  bake: bakeCurrentEdits,
  status: (m) => { statusEl.textContent = m || ""; },
  currentPage: () => visiblePageNumber(),
  numPages: () => (pdfDoc ? pdfDoc.numPages : 0),
  scrollToPage,
  rotations: () => pageRotation.deltas(),
  getInfo: () => docInfo,
  getSecurity: () => docSecurity,
  setSecurity: (sec) => { docSecurity = sec; syncSecurityTools(); },
  pickFiles,
  markSaved: () => Annots.markSaved(),
  getAuthor: () => Annots.getAuthor(),
  setAuthor: (n) => Annots.setAuthor(n),
  getZoom: () => ({ scale: currentScale, mode: zoomMode }),
  // A presentation is not held sideways (sidewaysHeld) from its zoom until
  // the zoom it ends with, the layout before it put back. The widths the hold
  // last saw (sig) are forgotten as it ends: they are from before it and would
  // match again once its layout is back, so a scroll while the pages land
  // would be taken as the reader's. A presentation left before its zoom (Esc
  // within its first 250ms) does not turn the hold off again.
  restoreZoom: async (z) => { Object.assign(sideways, { presenting: false, sig: "" }); if (z.mode) setZoomMode(z.mode); else setZoom(z.scale); },
  presentZoom: async () => { sideways.presenting = document.body.classList.contains("presenting"); const sc = scaleForMode("fit-page"); if (sc) { restoreScroll = captureScroll(); currentScale = sc; syncZoomLabel(); await renderAllPages(); } },
  getLayout: () => pageLayout,
  setLayout: (l) => setPageLayout(l),
});

// In the text reader's PDF mode the reader sets window.__pdfFolderFind on this
// frame, and a find that runs out here goes on into the case folder's next PDF.
Find = createFind({
  pagesEl,
  scrollToPage,
  onEdge: (dir, q) => (typeof window.__pdfFolderFind === "function" ? !!window.__pdfFolderFind(dir, q) : false),
  edgeOn: () => typeof window.__pdfFolderFind === "function" && (typeof window.__pdfFolderFindOn !== "function" || window.__pdfFolderFindOn()),
});

// Side by side's Compare (split-view.js) asks each of its two viewers for its
// text and paints the differences it finds on each: `ready` once every page's
// text is in (a scan still being recognized is not), `read` the pages for
// text-diff.js, `paint`/`show`/`clear` the marks.
Compare = createCompare({ pagesEl, scrollToPage, barsBottom });
RecordLinks = createRecordLinks({ documentPages, rectsForSpans });
// The host asks for the links to be read again: a cite matched to its PDF,
// the links switched on or off for this one (text-reader.js, "RECORD LINKS").
window.__pdfViewerRecordLinks = { refresh: () => RecordLinks.refresh(), shown: () => RecordLinks.shown() };

window.__pdfViewerCompare = {
  ready: () => !!pdfDoc && pagesTextReady,
  read: () => Compare.read(),
  paint: (side, changes) => Compare.paint(side, changes),
  show: (i) => Compare.show(i),
  clear: () => Compare.clear(),
};

// ── Security: which tools show ───────────────────────────────────────────────
function syncSecurityTools() {
  const un = document.getElementById("unprotect-btn");
  const pr = document.getElementById("protect-btn");
  if (un) un.hidden = !docSecurity;
  if (pr) {
    const label = pr.querySelector(".tl");
    if (label) label.textContent = docSecurity ? "Change password…" : "Protect with password…";
  }
}

// Tools that change the document are held to its permissions.
const TOOL_GUARDS = {
  "organize-pages": "assemble", "combine-pdfs": "assemble", "images-btn": "assemble", "split-btn": "assemble",
  "bates-number": "modify", "headerfooter-btn": "modify", "watermark-btn": "modify",
  "fill-form": "fill", "redact-toggle": "modify", "rot-save": "assemble",
};
for (const [id, kind] of Object.entries(TOOL_GUARDS)) {
  document.getElementById(id)?.addEventListener("click", (e) => {
    if (!Features.guard(kind)) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}

// ── The document tools in the panel ──────────────────────────────────────────
const TOOL_ACTIONS = {
  "insert-blank-btn": () => Features.insertBlank(),
  "extract-btn": () => Features.extractPages(),
  "crop-pages-btn": () => Features.cropDialog(),
  "resize-pages-btn": () => Features.resizeDialog(),
  "protect-btn": () => Features.protect(),
  "unprotect-btn": () => Features.unprotect(),
  "sanitize-btn": () => Features.sanitize(),
  "flatten-btn": () => Features.flatten(),
  "pagenum-btn": () => Features.pageNumbers(),
  "export-word-btn": () => Features.exportWord(),
  "export-text-btn": () => Features.exportText(),
  "export-images-btn": () => Features.exportImages(),
  "compress-btn": () => Features.compress(),
  "compare-btn": () => Features.compare(),
  "read-aloud-btn": () => Features.toggleReadAloud(),
  "read-aloud-item": () => Features.toggleReadAloud(),
  "props-item": () => Features.showProperties(),
  "present-item": () => Features.togglePresentation(),
  "shortcuts-item": () => Features.showShortcuts(),
  "toa-item": () => toggleToa(),
  "rename-item": () => startRename(),
};
for (const [id, fn] of Object.entries(TOOL_ACTIONS)) {
  document.getElementById(id)?.addEventListener("click", () => {
    if (!pdfDoc && !/item$/.test(id)) { toast("Open a PDF first."); return; }
    fn();
  });
}

// ── Menus ────────────────────────────────────────────────────────────────────
const docMenuBtn = document.getElementById("doc-menu-btn");
const docMenuEl = document.getElementById("doc-menu");
const moreBtn = document.getElementById("more-btn");
const moreMenuEl = document.getElementById("more-menu");
docMenuBtn?.addEventListener("click", () => toggleMenu(docMenuEl, docMenuBtn));
moreBtn?.addEventListener("click", () => toggleMenu(moreMenuEl, moreBtn, { align: "end" }));
// The naming select lives in the menu; picking from it must not close it.
namingModeEl?.addEventListener("click", (e) => e.stopPropagation());
// "Open in browser viewer" is for a PDF that came from the web.
if (openOriginalEl) openOriginalEl.hidden = !fileUrl;

// ── Print ────────────────────────────────────────────────────────────────────
async function doPrint() {
  if (!pdfDoc) return;
  if (!Features.guard("print")) return;
  const dismiss = toast("Preparing to print…", { timeout: 120000 });
  try {
    const bytes = await bakeCurrentEdits();
    await printDocument({
      bytes,
      rotations: pageRotation.deltas(),
      onProgress: (i, n) => { statusEl.textContent = `Preparing to print… ${i} of ${n}`; },
    });
  } catch (e) {
    console.error("[pdf-viewer] print failed:", e);
    toast(`Print failed: ${e.message || e}`, { kind: "error" });
  } finally {
    if (dismiss) dismiss();
    statusEl.textContent = "";
  }
}
document.getElementById("print-btn")?.addEventListener("click", doPrint);

// ── Undo / redo, and the Save button's "changed" dot ─────────────────────────
const undoBtnEl = document.getElementById("undo-btn");
const redoBtnEl = document.getElementById("redo-btn");
function syncUndoButtons() {
  if (undoBtnEl) undoBtnEl.disabled = !Annots.canUndo();
  if (redoBtnEl) redoBtnEl.disabled = !Annots.canRedo();
}
function syncSaveButton() {
  if (saveEditsEl) saveEditsEl.classList.toggle("dirty", Annots.hasUnsaved());
}
function doUndo() { if (Annots.undo()) syncUndoButtons(); }
function doRedo() { if (Annots.redo()) syncUndoButtons(); }
undoBtnEl?.addEventListener("click", doUndo);
redoBtnEl?.addEventListener("click", doRedo);
syncUndoButtons();

// ── Redact: mark every place a phrase appears ────────────────────────────────
// Each match a box; a place already under one is not marked twice.
function markMatchesForRedaction(matches, label) {
  const byPage = new Map();
  for (const m of matches) {
    const rects = [...m.range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!byPage.has(m.pn)) byPage.set(m.pn, []);
    byPage.get(m.pn).push(rects);
  }
  let n = 0;
  for (const [pn, groups] of byPage) {
    for (const rects of groups) if (storeBoxesFromClientRects(pn, rects, { kind: "text", label }, { unlessCovered: true })) n++;
    repaintRedactionsOnPage(pn);
  }
  updateRedactState();
  return n;
}
document.getElementById("redact-search")?.addEventListener("click", async () => {
  const q = await promptDialog({ title: "Mark text for redaction", message: "Every place this word or phrase appears in the document is marked. Check the marks before saving the redacted copy.", placeholder: "e.g. a name, an account number", confirm: "Mark all", icon: "redact" });
  if (!q || !q.trim()) return;
  const n = markMatchesForRedaction(Find.findAll(q.trim(), { caseSensitive: false }), q.trim());
  toast(n ? `Marked ${n} place${n === 1 ? "" : "s"} for redaction` : `“${q.trim()}” does not appear in the document's text, or is already marked.`, { kind: n ? "success" : "info", timeout: 5000 });
});
// …and from the Find bar, while the Redact tool is on: what Find has found,
// with Find's own Match case and Whole word, is what is marked.
findRedactEl?.addEventListener("click", () => {
  const q = Find.current();
  if (!q) { Find.open(); return; }
  const n = markMatchesForRedaction(Find.findAll(q.query, q), q.query);
  toast(n ? `Marked ${n} match${n === 1 ? "" : "es"} of “${q.query}” for redaction` : `Nothing more to mark: every match of “${q.query}” is already marked, or there is none.`, { kind: n ? "success" : "info", timeout: 5000 });
});

// ── The tools panel: search and collapsible groups ───────────────────────────
const toolFilterEl = document.getElementById("tool-filter");
const toolFilterEmpty = document.getElementById("tool-filter-empty");
function filterTools() {
  const q = (toolFilterEl?.value || "").trim().toLowerCase();
  let any = false;
  for (const group of document.querySelectorAll("#tools-rail .tool-group")) {
    let groupAny = false;
    for (const b of group.querySelectorAll(".tool-btn")) {
      if (b.dataset.forceHidden === "1") continue;
      const text = `${b.querySelector(".tl")?.textContent || ""} ${b.title}`.toLowerCase();
      const hit = !q || q.split(/\s+/).every((w) => text.includes(w));
      b.classList.toggle("filtered-out", !hit);
      b.style.display = hit ? "" : "none";
      if (hit && !b.hidden) groupAny = true;
    }
    group.style.display = groupAny ? "" : "none";
    if (q) group.querySelector(".tool-group-head")?.setAttribute("aria-expanded", "true");
    any = any || groupAny;
  }
  if (toolFilterEmpty) toolFilterEmpty.hidden = any;
  if (!q) restoreGroupState();
}
toolFilterEl?.addEventListener("input", filterTools);
toolFilterEl?.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { toolFilterEl.value = ""; filterTools(); toolFilterEl.blur(); }
  if (e.key === "Enter") {
    const first = [...document.querySelectorAll("#tools-rail .tool-btn")].find((b) => b.style.display !== "none" && !b.hidden);
    if (first) { first.click(); toolFilterEl.blur(); }
  }
});
function restoreGroupState() {
  let closed = [];
  try { closed = JSON.parse(localStorage.getItem("pdfViewerClosedGroups") || "[]"); } catch { closed = []; }
  for (const g of document.querySelectorAll("#tools-rail .tool-group")) {
    g.querySelector(".tool-group-head")?.setAttribute("aria-expanded", String(!closed.includes(g.dataset.group)));
  }
}
for (const g of document.querySelectorAll("#tools-rail .tool-group")) {
  g.querySelector(".tool-group-head")?.addEventListener("click", (e) => {
    const head = e.currentTarget;
    const open = head.getAttribute("aria-expanded") !== "true";
    head.setAttribute("aria-expanded", String(open));
    let closed = [];
    try { closed = JSON.parse(localStorage.getItem("pdfViewerClosedGroups") || "[]"); } catch { closed = []; }
    closed = closed.filter((x) => x !== g.dataset.group);
    if (!open) closed.push(g.dataset.group);
    try { localStorage.setItem("pdfViewerClosedGroups", JSON.stringify(closed)); } catch { /* ok */ }
  });
}
restoreGroupState();

// ── Edit text: the page's paragraphs, and the colour they are printed in ────
async function textBlocksForPage(pn) {
  if (!pdfDoc) return [];
  const page = await pdfDoc.getPage(pn);
  const tc = await page.getTextContent();
  // A font's name reaches this side once the page has been drawn; a page not
  // drawn yet is read through first.
  if (Object.keys(tc.styles).some((f) => !page.commonObjs.has(f))) await page.getOperatorList();
  const fontInfo = (fn) => {
    let f = null;
    try { if (page.commonObjs.has(fn)) f = page.commonObjs.get(fn); } catch { f = null; }
    return fontStyleFromName(f && f.name, { generic: (f && f.fallbackName) || (tc.styles[fn] || {}).fontFamily || "" });
  };
  return findTextBlocks(tc.items, { fontInfo, pageBox: page.view });
}
function sampleTextColor(pn, rect) {
  const w = pageWrapperFor(pn);
  const c = w && w.querySelector("canvas");
  const vp = pageViewportByNum.get(pn);
  if (!c || !c.width || !vp) return null;
  const [ax, ay, bx, by] = vp.convertToViewportRectangle(rect);
  const k = c.width / vp.width;
  const l = Math.max(0, Math.floor(Math.min(ax, bx) * k)), t = Math.max(0, Math.floor(Math.min(ay, by) * k));
  const wd = Math.min(c.width - l, Math.ceil(Math.abs(bx - ax) * k)), ht = Math.min(c.height - t, Math.ceil(Math.abs(by - ay) * k));
  if (wd <= 0 || ht <= 0) return null;
  let data;
  try { data = c.getContext("2d").getImageData(l, t, wd, ht).data; } catch { return null; }
  let best = null, bestSum = 766;
  for (let i = 0; i < data.length; i += 8) {
    const sum = data[i] + data[i + 1] + data[i + 2];
    if (sum < bestSum) { bestSum = sum; best = [data[i], data[i + 1], data[i + 2]]; }
  }
  if (!best || bestSum > 600) return null;
  // Near-black type is black; the darkest pixel of anti-aliased text is not quite.
  if (Math.max(...best) - Math.min(...best) < 40 && bestSum < 210) return [0, 0, 0];
  return best.map((v) => v / 255);
}

// ── Keyboard ─────────────────────────────────────────────────────────────────
function typingTarget(t) {
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}
const TOOL_KEYS = { h: "highlight", u: "underline", k: "strikeout", n: "note", t: "freetext", d: "ink", e: "edittext" };
document.addEventListener("keydown", (e) => {
  if (Features.isPresenting()) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = (e.key || "").toLowerCase();
  if (mod && !e.altKey) {
    if (k === "f") { e.preventDefault(); closeMenus(); Find.open(((window.getSelection() || "") + "").replace(/\s+/g, " ").trim().slice(0, 200)); return; }
    if (k === "p") { e.preventDefault(); doPrint(); return; }
    if (k === "o") {
      // Inside the web app, Open belongs to the app (a new tab per file).
      let open = null;
      try { open = window.top !== window && window.top.__appOpenFile; } catch { /* other origin */ }
      if (open) { e.preventDefault(); open(); }
      return;
    }
    if (k === "s") { e.preventDefault(); if (pdfDoc) saveEditedPdf(); return; }
    if (k === "d" && !e.shiftKey) { e.preventDefault(); if (pdfDoc) Features.showProperties(); return; }
    if (k === "l" && !e.shiftKey) { e.preventDefault(); Features.togglePresentation(); return; }
    if (k === "=" || k === "+") { e.preventDefault(); stepZoom(1); return; }
    if (k === "-" || k === "_") { e.preventDefault(); stepZoom(-1); return; }
    if (k === "0") { e.preventDefault(); setZoomMode("fit-page"); return; }
    if (k === "1") { e.preventDefault(); setZoom(1); return; }
    if (k === "2") { e.preventDefault(); setZoomMode("fit-width"); return; }
    if (!typingTarget(e.target) && !dialogOpen()) {
      if (k === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
      if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); doRedo(); return; }
    }
    return;
  }
  if (typingTarget(e.target) || e.altKey || dialogOpen() || menuIsOpen()) return;
  if (e.key === "?") { e.preventDefault(); Features.showShortcuts(); return; }
  if (!e.shiftKey && TOOL_KEYS[k] && pdfDoc) { e.preventDefault(); Annots.setTool(TOOL_KEYS[k]); return; }
  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !Annots.selected() && pdfDoc) {
    // Left and right turn the page, unless the pages are wider than the
    // window (then they scroll it). The scroll width reaches past the pages
    // by the side rail and any open panel (viewer.css), so the pages' own
    // right edge is asked. In one column they turn the page once the window
    // scrolls no further that way (a held key stops at the edge; the next
    // press turns the page), and the new page keeps the sideways place, so
    // the edge the reader was at stays in view.
    const col = sidewaysColumn();
    const wide = col.left + window.scrollX + col.width > window.innerWidth + 2;
    if (wide) {
      if (!sidewaysHeld() || (e.key === "ArrowRight" ? window.scrollX < sidewaysMax() - 1 : window.scrollX > 1)) return;
      if (e.repeat) { e.preventDefault(); return; }
    }
    e.preventDefault();
    const step = pageLayout === "single" ? 1 : 2;
    const x = window.scrollX;
    goToPage(visiblePageNumber() + (e.key === "ArrowRight" ? step : -step));
    if (wide && Math.abs(window.scrollX - x) >= 1) {
      window.scrollTo({ left: x, behavior: "instant" });
      readSideways();
    }
    return;
  }
  if (e.key === "Escape") {
    if (Find.isOpen()) { Find.close(); return; }
    hideCitePopover();
  }
});

// The selection toolbar steps aside while a tool owns the mouse.
Annots.onChange((what = {}) => { if (what.tool) hideCitePopover(); });

// Drag a PDF onto the viewer (the extension page) to open it here.
document.addEventListener("dragover", (e) => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (!f || !/\.pdf$/i.test(f.name) && f.type !== "application/pdf") return;
  // The hosted app handles drops itself (a tab per file); inside it, leave it.
  if (window.top !== window) return;
  e.preventDefault();
  if (Annots.hasUnsaved() && !confirm("Open another PDF here? Changes not yet saved will be lost.")) return;
  loadLocalFile(f, null);
});
