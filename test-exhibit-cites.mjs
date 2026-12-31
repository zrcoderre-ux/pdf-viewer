// Test for the citation of a passage copied from an exhibit: the pure half
// (viewer/exhibit-cites.js), then in Chromium an invented declaration with
// exhibits, copied from with Copy with citation (viewer/viewer.js).
//
// Run: node test-exhibit-cites.mjs   (from the repo root)
//
// The browser half needs Playwright, Chromium and a free port in 8130-8199;
// it is skipped where any is missing. SHOT=<file.png> saves a picture.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import * as X from "./viewer/exhibit-cites.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) console.log(`        got : ${JSON.stringify(got)}\n        want: ${JSON.stringify(want)}`);
}
function done() {
  console.log(`\nPASSED: ${passes}   FAILURES: ${fails}`);
  process.exit(fails ? 1 : 0);
}

console.log("--- a label ---");
const L = (t) => { const l = X.labelOf(t); return l && [l.ident, l.page]; };
check("labels", ["EXHIBIT A", 'Exhibit "3"', "EXHIBIT “C”", "EXHIBIT 4 - Lease", "Ex. B", "PLAINTIFF'S EXHIBIT 7", "Exhibit A to the Declaration of Ann Marsh"].map(L), [["A", null], ["3", null], ["C", null], ["4", null], ["B", null], ["7", null], ["A", null]]);
check("with a page", ["Exhibit C, Page 3", "Exhibit C - Page 3 of 9", "EXHIBIT 2 004", "Ex. C-12"].map(L), [["C", 3], ["C", 3], ["2", 4], ["C", 12]]);
check("sentences", ["Exhibit 3 hereto is a true and correct copy", "Exhibit A.", "Exhibits A and B", "Exhibit A is the lease", "attached as Exhibit A", "EXHIBITION"].map(L), [null, null, null, null, null, null]);

console.log("--- a page ---");
const seg = (t, y, x = 0.3) => ({ t, x0: x, x1: x + 0.01 * t.length, y0: y, y1: y + 0.015 });
const body = (n = 20) => Array.from({ length: n }, (_, i) => seg("Tenant shall pay the rent on the first of each month.", 0.2 + i * 0.03, 0.1));
const R = (segs, num) => { const p = X.readPage(segs, num); return [p.labels.map((l) => l.ident).join(), p.sheet]; };
check("a cover sheet", R([seg("EXHIBIT A", 0.45)]), ["A", true]);
check("the word over its letter", R([seg("EXHIBIT", 0.45), seg("“B”", 0.48, 0.32)]), ["B", true]);
check("letter-spaced", X.segmentsOf([{ t: "E X H I B I T", x: 0.3, y: 0.4, w: 0.2, h: 0.02 }, { t: "A", x: 0.52, y: 0.4, w: 0.01, h: 0.02 }]).map((s) => s.t), ["EXHIBIT A"]);
check("a banner on a page of text", R([seg("Exhibit C", 0.03), ...body()]), ["C", false]);
check("named in the middle of a page of text", R([...body(), seg("Exhibit C", 0.5)]), ["", false]);
check("a list of exhibits", R([seg("Exhibit A - Lease", 0.1), seg("Exhibit B - Notice", 0.13), seg("Exhibit C - Ledger", 0.16)]), ["", false]);
check("a sub-exhibit's sheet", R([seg("EXHIBIT A-1", 0.45)]), ["A-1", true]);
check("the declarant", X.readPage([seg("I, ANN B. MARSH, declare as follows:", 0.2)]).declarant, "Marsh");

console.log("--- the exhibits ---");
const none = { labels: [], sheet: false, stamps: [], declarant: "" };
const cover = (ident) => ({ ...none, labels: [{ ident, sheet: true }], sheet: true });
const banner = (ident) => ({ ...none, labels: [{ ident, sheet: false }] });
const doc = (...ps) => new Map(ps.map((p, i) => [i + 1, p]));
const E = (pages, outline, isDecl) => X.exhibitsOf(pages, pages.size, outline, isDecl).map((e) => `${e.ident} ${e.start}-${e.end} from ${e.first}${e.declarant ? " " + e.declarant : ""}`);
check("cover sheets", E(doc(none, none, cover("A"), none, none, cover("B"), none)), ["A 3-5 from 4", "B 6-7 from 7"]);
check("banners on every page", E(doc(none, banner("1"), banner("1"), banner("2"), banner("2"))), ["1 2-3 from 2", "2 4-5 from 4"]);
check("a contract's own Exhibit A behind Exhibit C", E(doc(none, cover("B"), none, cover("C"), none, cover("A"), none, cover("D"), none)), ["B 2-3 from 3", "C 4-7 from 5", "D 8-9 from 9"]);
check("a deposition sticker behind Exhibit 3", E(doc(none, cover("3"), none, banner("14"), cover("4"), none)), ["3 2-4 from 3", "4 5-6 from 6"]);
check("numbers behind letters", E(doc(none, cover("A"), none, cover("1"), none, cover("B"), none)), ["A 2-5 from 3", "B 6-7 from 7"]);
check("OCR's I in a numbered set", E(doc(none, cover("I"), none, cover("2"), none, cover("3"), none)), ["1 2-3 from 3", "2 4-5 from 5", "3 6-7 from 7"]);
check("by the bookmarks alone", E(doc(none, none, none, none), [{ title: "Exhibit A — Lease", page: 2, level: 0 }, { title: "Exhibit B", page: 4, level: 0 }]), ["A 2-3 from 2", "B 4-4 from 4"]);
check("a proof of service behind the last", E(doc(none, cover("A"), none, none), [{ title: "Exhibit A", page: 2, level: 0 }, { title: "Proof of Service", page: 4, level: 0 }]), ["A 2-3 from 3"]);
const I = (d) => ({ ...none, declarant: d });
check("a motion with two declarations, each from A", E(doc(none, I("Marsh"), cover("A"), none, cover("B"), none, I("Reed"), cover("A"), none), [], false), ["A 3-4 from 4 Marsh", "B 5-6 from 6 Marsh", "A 8-9 from 9 Reed"]);
check("a declaration that is an exhibit", E(doc(I("Marsh"), cover("A"), I("Reed"), cover("B"), none), [], true), ["A 2-3 from 3 Marsh", "B 4-5 from 5 Marsh"]);
check("none", E(doc(none, none)), []);

console.log("--- its page numbers ---");
const ex = { ident: "C", start: 10, first: 11, end: 15 };
const N = (byPage, offset = null, stamps = {}, x = ex) => { const f = X.pageNumbersOf(x, (p) => [].concat(byPage[p] ?? []).map((n) => (typeof n === "number" ? { band: "b", x: 0.5, num: n } : n)), (p) => stamps[p] || [], offset); return Array.from({ length: x.end - x.start + 1 }, (_, i) => { const g = f(x.start + i); return g.num == null ? "-" : g.num + (g.counted ? "?" : ""); }).join(" "); };
check("its own", N({ 11: 1, 12: 2, 13: 3, 14: 4, 15: 5 }), "- 1 2 3 4 5");
check("one not read", N({ 11: 1, 12: 2, 14: 4, 15: 5 }), "- 1 2 3 4 5");
check("a deposition excerpt", N({ 12: 45, 13: 46, 14: 60, 15: 61 }), "- 44 45 46 60 61");
check("the filing's, running on", N({ 11: 11, 12: 12, 13: 13 }, 0), "- 11 12 13 14 15");
check("its own over the filing's", N({ 11: [11, { band: "t", x: 0.8, num: 1 }], 12: [12, { band: "t", x: 0.8, num: 2 }] }, 0), "- 1 2 3 4 5");
check("none printed: counted", N({}), "- 1? 2? 3? 4? 5?");
check("stamped with the exhibit", N({ 11: 7, 12: 8 }, null, { 11: [{ ident: "C", page: 1 }], 12: [{ ident: "C", page: 2 }] }), "- 1 2 3 4 5");
check("two papers each from 1: counted", N({ 11: 1, 12: 2, 13: 1, 14: 2, 15: 3 }), "- 1? 2? 3? 4? 5?");

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
if (!fs.existsSync(PW) || !fs.existsSync(CHROME)) { console.log("SKIP the browser half: no Playwright or Chromium"); done(); }
const { chromium } = await import(PW);
const portFree = (port) => new Promise((resolve) => {
  const s = net.createServer();
  s.once("error", () => resolve(false));
  s.once("listening", () => s.close(() => resolve(true)));
  s.listen(port, "127.0.0.1");
});
let port = 0;
for (let n = 8130; n <= 8199 && !port; n++) if (await portFree(n)) port = n;
if (!port) { console.log("SKIP the browser half: no free port"); done(); }
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
let browser = null;
try {
  await new Promise((r) => setTimeout(r, 1200));
  browser = await launchBrowser(chromium, CHROME);
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.SHOT ? 2 : 1, permissions: ["clipboard-read", "clipboard-write"] });
  const errors = [];
  async function open(name, withCopies = true) {
    const v = await context.newPage();
    v.on("pageerror", (e) => errors.push(e.message));
    await v.goto(`http://127.0.0.1:${port}/viewer/viewer.html`);
    await v.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
    await v.evaluate(async ({ name, withCopies }) => {
      const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.TimesRoman);
      const put = (page, t, x, y, size = 12) => page.drawText(t, { x, y, size, font });
      const pleading = (n, lines) => {
        const page = pdf.addPage([612, 792]);
        for (let l = 1; l <= 28; l++) { put(page, String(l), 50, 742 - l * 24); if (lines[l]) put(page, lines[l], 90, 742 - l * 24); }
        put(page, String(n), 303, 30);
      };
      // Pages 1-2: the declaration, four numbered paragraphs.
      pleading(1, { 2: "DECLARATION OF ANN MARSH", 6: "I, Ann Marsh, declare as follows:", 8: "1.  I manage the building.", 10: "2.  A true copy of the lease is attached as Exhibit A.", 12: "Exhibit B is the notice, and Exhibit C the ledger." });
      pleading(2, { 2: "3.  The tenant paid no rent in May.", 4: "4.  I served the notice myself." });
      if (withCopies) {
        const cover = (id) => put(pdf.addPage([612, 792]), `EXHIBIT ${id}`, 260, 420, 20);
        // Pages 3-7: Exhibit A, a lease numbered 1-4 with ten numbered terms.
        cover("A");
        for (let n = 1; n <= 4; n++) {
          const page = pdf.addPage([612, 792]);
          for (let l = 0; l < 3; l++) put(page, `${(n - 1) * 3 + l + 1}.  Lease page ${n} term ${l + 1} binds the tenant.`, 72, 680 - l * 40);
          put(page, `Page ${n} of 4`, 280, 40);
        }
        // Pages 8-9: Exhibit B, one page with no number.
        cover('"B"');
        put(pdf.addPage([612, 792]), "Notice to pay rent or quit.", 72, 600);
        // Pages 10-12: Exhibit C, deposition pages 45-46 with line numbers.
        cover("C");
        for (const n of [45, 46]) {
          const page = pdf.addPage([612, 792]);
          put(page, String(n), 520, 750);
          for (let l = 1; l <= 25; l++) { put(page, String(l), 60, 720 - l * 25); put(page, `Answer ${n} line ${l} of the witness.`, 110, 720 - l * 25); }
        }
      }
      const h = await (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
      const w = await h.createWritable(); await w.write(await pdf.save()); await w.close();
      await window.__pdfViewerLoadLocal(await h.getFile(), h);
    }, { name, withCopies });
    await v.waitForFunction((n) => document.querySelectorAll("#pages .textLayer").length >= n && [...document.querySelectorAll("#pages .textLayer")].every((t) => t.querySelector("span")), withCopies ? 12 : 2, { timeout: 20000 });
    await v.waitForTimeout(1000);
    return v;
  }
  // Selects from the span with `a` to the end of the span with `b` and builds its citation.
  const cite = (v, a, b = a) => v.evaluate(([a, b]) => {
    const spans = [...document.querySelectorAll("#pages .textLayer span")];
    const f = (t) => spans.find((s) => s.firstChild && s.firstChild.nodeType === 3 && s.textContent.includes(t));
    const r = document.createRange();
    r.setStart(f(a).firstChild, 0); r.setEnd(f(b).firstChild, f(b).textContent.length);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const ref = window.__pdfViewerBuildCitation();
    return ref.parenthetical + (ref.note ? " *" : "");
  }, [a, b]);

  console.log("--- copied from a declaration with exhibits ---");
  const v = await open("Marsh Decl.pdf");
  check("the declaration's own paragraph", await cite(v, "paid no rent"), "(Marsh Decl. ¶ 3.)");
  check("Exhibit A, the lease's page 2", await cite(v, "Lease page 2 term 1"), "(Marsh Decl., Ex. A, at p. 2.)");
  check("over two of its pages", await cite(v, "Lease page 2 term 3", "Lease page 3 term 1"), "(Marsh Decl., Ex. A, at pp. 2-3.)");
  check("Exhibit B, no page number: counted, and said", await cite(v, "Notice to pay"), "(Marsh Decl., Ex. B, at p. 1.) *");
  check("Exhibit C, a transcript's page and lines", await cite(v, "Answer 45 line 3 ", "Answer 45 line 6 "), "(Marsh Decl., Ex. C, at p. 45:3-6.)");
  check("over its pages", await cite(v, "Answer 45 line 24", "Answer 46 line 2 "), "(Marsh Decl., Ex. C, at pp. 45:24-46:2.)");
  check("from the declaration into Exhibit A", await cite(v, "served the notice", "Lease page 1 term 1"), "(Marsh Decl. ¶ 4; Ex. A, at p. 1.)");
  check("a cover sheet", await cite(v, "EXHIBIT A"), "(Marsh Decl., Ex. A.)");
  const span = v.locator("#pages .textLayer span", { hasText: "Lease page 2 term 1" }).first();
  await span.scrollIntoViewIfNeeded();
  await v.evaluate(() => getSelection().removeAllRanges());
  await v.bringToFront();
  await v.waitForTimeout(600); // the page scrolled to is drawn, and its text layer in place
  const b = await span.boundingBox();
  await v.mouse.move(b.x + 1, b.y + b.height / 2);
  await v.mouse.down();
  await v.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await v.mouse.move(b.x + b.width - 0.5, b.y + b.height / 2, { steps: 5 });
  await v.mouse.up();
  await v.locator("#cite-popover button", { hasText: "Cite" }).click();
  await v.waitForTimeout(300);
  if (process.env.SHOT) await v.screenshot({ path: process.env.SHOT });
  check("the Cite button's copy", await v.evaluate(() => navigator.clipboard.readText()), "4. Lease page 2 term 1 binds the tenant. (Marsh Decl., Ex. A, at p. 2.)");

  console.log("--- other papers ---");
  const m = await open("Motion to Compel.pdf");
  check("a declaration inside a motion's PDF is named", await cite(m, "Lease page 2 term 1"), "(Marsh Decl., Ex. A, at p. 2.)");
  const plain = await open("Reed Decl.pdf", false);
  check("a declaration without exhibits, as before", await cite(plain, "paid no rent"), "(Reed Decl. ¶ 3.)");
  const opp = await open("Opposition to RJN.pdf", false);
  check("an Opposition", await cite(opp, "paid no rent"), "(Opp. ¶ 3.)");
  check("no page errors", errors, []);
} catch (e) {
  fails++; console.log("  FAIL  " + (e.stack || e));
} finally {
  if (browser) await browser.close().catch(() => {});
  srv.kill();
}
done();
