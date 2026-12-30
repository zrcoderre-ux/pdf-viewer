// form-pages.js — a page typed out by hand (✎ Use my text) that is a court
// form: PDF-Linker writes it on the form's own blank, filled from the typed
// text, and keeps that text. This is the switch between the two.
//
// The choice is a file of its own, `Form Page Choices.json`, beside
// PDF-Linker's `Edited Pages.json` in the folder's do-not-share subfolder:
//   { "pages": [{ "pdf": "Complaint.pdf", "page": 3, "show": "mine" }] }
// A page not listed is written on the form. PDF-Linker reads it
// (`_kept_form_choices`) on its next full run and never writes it. The two
// notes below are PDF-Linker's own words in the page's header
// (`_KEPT_FORM_NOTE`, `_KEPT_FORM_OFF_NOTE`); they change only together.

export const CHOICES_FILE = "Form Page Choices.json";
export const EDITED_FILE = "Edited Pages.json";
const ON_RE = /; LAID ON ITS FORM'S BLANK \(([^)]*)\)/;
const OFF_RE = /; NOT LAID ON ITS FORM'S BLANK, by your choice \(([^)]*)\)/;

/** { form, shown: "form" | "mine" } where the page's header says the library has its form; else null. */
export function formOfPage(page) {
  const h = String((page && (page.review || page.header)) || "");
  const off = OFF_RE.exec(h);
  if (off) return { form: off[1], shown: "mine" };
  const on = ON_RE.exec(h);
  return on ? { form: on[1], shown: "form" } : null;
}
/** The rows of `Form Page Choices.json`'s text ([] where there is none). */
export function parseChoices(text) {
  try {
    const rows = JSON.parse(text).pages;
    return Array.isArray(rows) ? rows.filter((r) => r && typeof r.pdf === "string" && Number.isInteger(r.page)) : [];
  } catch { return []; }
}
const same = (r, pdf, page) => r.pdf.toLowerCase() === String(pdf).toLowerCase() && r.page === page;
/** What the page is to be written from on the next run: "form" or "mine". */
export function choiceOf(rows, pdf, page) {
  return (rows || []).some((r) => same(r, pdf, page) && r.show === "mine") ? "mine" : "form";
}
/** The rows with this page's choice set. */
export function withChoice(rows, pdf, page, show) {
  const rest = (rows || []).filter((r) => !same(r, pdf, page));
  return show === "mine" ? rest.concat([{ pdf, page, show }]) : rest;
}
export const choicesText = (rows) => JSON.stringify({ about: "Pages written as you typed them rather than on their form's blank. PDF+ writes this; PDF-Linker reads it.", pages: rows }, null, 1) + "\n";
/** The PDF a page of an export was kept for, from `Edited Pages.json`'s text: by the PDF where it is known, else by the export. "" where none is. */
export function keptPdf(text, entry) {
  let rows;
  try { rows = JSON.parse(text).pages; } catch { return ""; }
  if (!Array.isArray(rows) || !entry) return "";
  const eq = (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
  const doc = String(entry.doc || "").replace(/\.LEAK$/i, "");
  const at = rows.filter((r) => r && r.page === entry.page);
  const hit = at.find((r) => eq(r.pdf, entry.pdf)) || at.find((r) => eq(String(r.export || "").replace(/\.LEAK$/i, ""), doc));
  return hit ? hit.pdf : "";
}
/** The export a row's page was kept from, from `Edited Pages.json`'s text; "" where it does not say. */
export function keptExport(text, row) {
  try {
    const hit = JSON.parse(text).pages.find((r) => same(r, row.pdf, row.page));
    return hit ? String(hit.export || "").replace(/\.LEAK$/i, "") : "";
  } catch { return ""; }
}
