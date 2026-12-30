// Test for copying the comments on a PDF: the pure half
// (viewer/comment-copy.js), then in Chromium the Comments panel's Copy button
// and a comment's right-click menu on a pleading page (viewer/viewer.js,
// "Copying the comments"): the PDF's name, the printed page and lines, the
// highlighted words and the comment.
//
// Run: node test-comment-copy.mjs   (from the repo root)
//
// The browser half needs Playwright, Chromium and a free port in 8130-8199;
// it is skipped where any is missing. SHOT=<file.png> saves a picture.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import * as C from "./viewer/comment-copy.js";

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

console.log("--- the text ---");
const hl = { type: "highlight", where: "p. 5:3-6", passage: "the lease\nwas  signed", says: "By whom?\nNo date.", author: "Sam" };
check("a highlight and its comment", C.entryText(hl, "Sam"), "p. 5:3-6\n“the lease was signed”\nComment: By whom?\nNo date.");
check("someone else's is named", C.entryText(hl, "Lee").split("\n")[2], "Comment (Sam): By whom?");
check("a highlight without one", C.entryText({ ...hl, says: "" }), "p. 5:3-6\n“the lease was signed”");
check("a note that only repeats the passage", C.entryText({ ...hl, says: "the lease was signed" }), "p. 5:3-6\n“the lease was signed”");
check("a sticky note", C.entryText({ type: "note", where: "p. 2", says: "Check" }), "p. 2\nComment: Check");
check("a strike says it is one", C.entryText({ ...hl, type: "strikeout", says: "" }).split("\n")[0], "p. 5:3-6 (struck through)");
check("the name, then each", C.commentsText("Motion.pdf", [{ where: "p. 1", says: "A" }, { where: "p. 2", says: "B" }]), "Motion.pdf\n\np. 1\nComment: A\n\np. 2\nComment: B");
check("what can be copied", [{ type: "highlight", quads: [[]] }, { type: "note", contents: "" }, { type: "note", contents: "x" }, { type: "freetext", text: "x" }, { type: "ink" }, { type: "link", contents: "x" }].map(C.copyable), [true, false, true, true, false, false]);
check("the button's: only what says something", [{ type: "highlight", quads: [[]] }, { type: "highlight", quads: [[]], contents: "x" }, { type: "note", contents: "x" }].map(C.hasComment), [false, true, true]);
check("a note repeating its passage says nothing more", [C.saysMore({ passage: "the lease", says: "the  lease" }), C.saysMore(hl)], [false, true]);
const mark = (page, quote, contents = "") => ({ type: "highlight", quads: [[]], page, quote, contents });
check("the other half of a passage over a page break", C.restOf(mark(2, "one two", "x"), mark(1, "one two"), "two"), true);
check("the same words marked on the next page are their own", C.restOf(mark(2, "one two", "x"), mark(1, "one two"), "one two"), false);
check("the selection where both say the same", C.passageOf("the lease", "the le ase"), "the lease");
check("the page's own words where the file kept none", C.passageOf("", "the lease"), "the lease");
check("a selection over a page break: this page's part", C.passageOf("the lease was signed on May 2 by both", "on May 2 by both"), "on May 2 by both");
const long = "word ".repeat(200).trim();
check("a long passage whole, though the file kept 500 characters", C.passageOf(long.slice(0, 500), long), long);
const p = (text, left, right, top = 0) => ({ text, left, right, top, bottom: top + 10 });
check("a word drawn in pieces is one word", C.joinPieces([p("Al", 0, 10), p("ice", 10.4, 22), p("left", 26, 40), p("early", 0, 20, 12)]), "Alice left early");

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
  const v = await context.newPage();
  const errors = [];
  v.on("pageerror", (e) => errors.push(e.message));
  await v.goto(`http://127.0.0.1:${port}/viewer/viewer.html`);
  await v.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
  await v.evaluate(async () => {
    const { PDFDocument, StandardFonts, PDFString, PDFName } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRoman);
    // A cover sheet, then a pleading whose pages are numbered 1, 2, 3.
    pdf.addPage([612, 792]).drawText("Cover sheet", { x: 250, y: 500, size: 14, font });
    for (let n = 1; n <= 3; n++) {
      const page = pdf.addPage([612, 792]);
      for (let l = 1; l <= 28; l++) {
        const y = 742 - l * 24;
        page.drawText(String(l), { x: 50, y, size: 12, font });
        page.drawText(`Page ${n} line ${l} says the lease was signed.`, { x: 90, y, size: 12, font });
      }
      page.drawText(String(n), { x: 303, y: 30, size: 12, font });
    }
    // Two marks another program made on page 2 of the pleading: no words kept with them.
    const page = pdf.getPage(2), y = (l) => 742 - l * 24;
    const quads = [];
    for (const l of [4, 5]) quads.push(90, y(l) + 10, 330, y(l) + 10, 90, y(l) - 3, 330, y(l) - 3);
    const mk = (o) => pdf.context.register(pdf.context.obj({ Type: "Annot", F: 4, C: [1, 1, 0], ...o }));
    const refs = [
      mk({ Subtype: "Highlight", Rect: [90, y(5) - 3, 330, y(4) + 10], QuadPoints: quads, Contents: PDFString.of("Compare the declaration."), T: PDFString.of("Opposing Counsel") }),
      mk({ Subtype: "Text", Rect: [560, y(20) - 5, 580, y(20) + 15], Contents: PDFString.of("Exhibit missing?"), Name: "Comment" }),
    ];
    page.node.set(PDFName.of("Annots"), pdf.context.obj(refs));
    const h = await (await navigator.storage.getDirectory()).getFileHandle("Smith Decl.pdf", { create: true });
    const w = await h.createWritable(); await w.write(await pdf.save()); await w.close();
    await window.__pdfViewerLoadLocal(await h.getFile(), h);
  });
  await v.waitForFunction(() => document.querySelectorAll("#pages .textLayer span").length > 170, null, { timeout: 20000 });
  await v.waitForTimeout(800);
  const clip = () => v.evaluate(() => navigator.clipboard.readText());

  console.log("--- in the viewer ---");
  // Highlights alone: the button is not there for them.
  await v.evaluate(async () => {
    const A = await import("/viewer/annotations.js");
    window.__A = A;
    const [x, y] = [A.all().find((a) => a.quads), 742 - 10 * 24];
    A.load([...A.all(), { ...x, id: "bare", origRef: null, contents: "", quote: "", quads: [[90, y + 10, 330, y + 10, 90, y - 3, 330, y - 3]], rect: [90, y - 3, 330, y + 10] }]);
  });
  // A comment of the reader's own, on page 1 of the pleading, lines 3-4.
  const span = (t) => v.locator("#pages .textLayer span", { hasText: t }).first();
  await span("Page 1 line 3 ").scrollIntoViewIfNeeded();
  const a = await span("Page 1 line 3 ").boundingBox(), b = await span("Page 1 line 4 ").boundingBox();
  await v.mouse.move(a.x + 1, a.y + a.height / 2);
  await v.mouse.down();
  await v.mouse.move(b.x + 40, b.y + b.height / 2, { steps: 6 });
  await v.mouse.move(b.x + b.width - 0.5, b.y + b.height / 2, { steps: 6 });
  await v.mouse.up();
  await v.click('#cite-popover button[title*="omment"]');
  await v.keyboard.type("Hearsay as to the signature.");
  await v.keyboard.press("Escape");
  await v.click("#comments-toggle");
  await v.waitForTimeout(400);
  check("the button counts them", (await v.locator("#comments-copy").innerText()).trim(), "Copy all 3 comments");
  await v.click("#comments-copy");
  await v.waitForTimeout(300);
  const MINE = "p. 1:3-4 (PDF p. 2)\n“Page 1 line 3 says the lease was signed. Page 1 line 4 says the lease was signed.”\nComment: Hearsay as to the signature.";
  const THEIRS = "p. 2:4-5 (PDF p. 3)\n“Page 2 line 4 says the lease was signed. Page 2 line 5 says the lease was signed.”\nComment (Opposing Counsel): Compare the declaration.";
  check("every comment, in page order", await clip(), ["Smith Decl.pdf", MINE, THEIRS, "p. 2:20 (PDF p. 3)\nComment: Exhibit missing?"].join("\n\n"));
  if (process.env.SHOT) await v.screenshot({ path: process.env.SHOT });
  const shown = async (k) => { await v.click(`#comments-kind [data-kind=${k}]`); await v.waitForTimeout(150); return [await v.locator(".comment-card").count(), await v.locator("#comments-copy").isVisible()]; };
  check("the filter: comments", await shown("comments"), [3, true]);
  check("…highlights with none, and nothing to copy", await shown("highlights"), [1, false]);
  if (process.env.SHOT) await v.screenshot({ path: process.env.SHOT.replace(/\.png$/, " (highlights).png") });
  check("…everything", await shown("all"), [4, true]);
  await v.click("#zoom-in");
  await v.waitForTimeout(1500);
  await v.click("#comments-copy");
  await v.waitForTimeout(300);
  check("the same at another zoom", (await clip()).includes(THEIRS), true);

  await v.fill("#comments-filter", "hearsay");
  await v.waitForTimeout(200);
  check("searched, the button says how many", (await v.locator("#comments-copy").innerText()).trim(), "Copy the 1 shown");
  await v.click("#comments-copy");
  await v.waitForTimeout(300);
  check("only those shown", await clip(), `Smith Decl.pdf\n\n${MINE}`);

  await span("Page 2 line 4 ").scrollIntoViewIfNeeded();
  await span("Page 2 line 4 ").click({ button: "right" });
  await v.locator("button", { hasText: "Copy with page and comment" }).click();
  await v.waitForTimeout(300);
  check("one, from its right-click menu", await clip(), `Smith Decl.pdf\n\n${THEIRS}`);
  await span("Page 2 line 10 ").click({ button: "right" });
  await v.locator("button", { hasText: /^Copy with page$/ }).click();
  await v.waitForTimeout(300);
  check("a highlight alone, from its own menu only", await clip(), "Smith Decl.pdf\n\np. 2:10 (PDF p. 3)\n“Page 2 line 10 says the lease was signed.”");

  // One passage over a page break: a mark a page, the comment on the second.
  await v.evaluate(() => {
    const A = window.__A, x = A.all().find((a) => a.quads), L = (l) => 742 - l * 24;
    const m = (id, page, l, contents) => ({ ...x, id, page, origRef: null, author: "", contents, quote: "Page 1 line 28 says the lease was signed. 1 Page 2 line 1 says the lease was signed.", quads: [[90, L(l) + 10, 330, L(l) + 10, 90, L(l) - 3, 330, L(l) - 3]], rect: [90, L(l) - 3, 330, L(l) + 10] });
    A.load([m("p1", 2, 28, ""), m("p2", 3, 1, "Runs over.")]);
  });
  await v.fill("#comments-filter", "");
  await v.waitForTimeout(400);
  await v.click("#comments-copy");
  await v.waitForTimeout(300);
  check("a passage over a page break, whole", await clip(), "Smith Decl.pdf\n\npp. 1:28-2:1 (PDF pp. 2-3)\n“Page 1 line 28 says the lease was signed. Page 2 line 1 says the lease was signed.”\nComment: Runs over.");
  await v.evaluate(() => { const A = window.__A; A.load(A.all().filter((a) => !a.contents)); });
  await v.waitForTimeout(400);
  check("nothing but highlights: no button", await v.locator("#comments-copy").isVisible(), false);
  check("no page errors", errors, []);
} catch (e) {
  fails++; console.log("  FAIL  " + (e.stack || e));
} finally {
  if (browser) await browser.close().catch(() => {});
  srv.kill();
}
done();
