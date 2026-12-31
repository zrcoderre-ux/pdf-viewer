// Browser test for ⫴ Side by side (viewer/split-view.js): a second PDF beside
// the first, each in a viewer of its own —
//   A. the viewer in a page of its own (the extension's tab) moves to
//      split.html with its PDF, and the card opens a file beside it; the
//      divider drags and halves, Scroll together moves both, and the second
//      viewer's own button closes it;
//   B. in the app, a tab's split offers the other tabs, goes and comes back
//      with its tab, and closes with it;
//   C. in the text reader's 📑 PDF mode, the folder's PDFs are offered, the
//      split stays while ‹ › change the PDF on the left and while the text is
//      back;
//   D. one PDF twice (viewer/twin-view.js): the card's This PDF again, in PDF
//      mode — comments, Undo and Save shared by the two, the
//      question about unsaved changes asked once, and the same link where the
//      folder's own ‹ › bring the PDF beside up on the left;
//   E. the same in split.html, for a PDF opened by its address.
//
// Run: node test-side-by-side.mjs        (from the repo root)
//      node test-side-by-side.mjs D E    only those parts, which can run at the same time
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium),
// python3 with openpyxl (to build the key) and a free port in 8130-8199 for
// python3's http.server; exits 0 with SKIP where any is missing. Every name
// in it is invented.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";

function skip(why) { console.log(`SKIP: ${why}`); process.exit(0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
if (!fs.existsSync(CHROME)) skip("Chromium is not installed at " + CHROME);
try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); } catch { skip("python3 with openpyxl is needed to build the key"); }
const { chromium } = await import(PW);

const only = process.argv.slice(2);
const part = (k) => !only.length || only.includes(k);
const GAP = 30;   // split-view.js: the divider's width
let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
  }
}
const truthy = (label, v) => check(label, !!v, true);
const near = (label, got, want, tol = 4) => {
  const ok = Math.abs(got - want) <= tol;
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : ` (got ${got}, want ${want} ± ${tol})`}`);
};

// ── the server ───────────────────────────────────────────────────────────────
function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}
async function waitPort(port, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const ok = await new Promise((resolve) => {
      const c = net.connect(port, "127.0.0.1", () => { c.end(); resolve(true); });
      c.on("error", () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("http.server did not come up on " + port);
}
async function startServer(cwd) {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

// ── the key, as a real .xlsx ────────────────────────────────────────────────
function buildKey(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "side-by-side-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in json.loads(sys.argv[2]): ws.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows)]);
  return fs.readFileSync(out);
}
const KEY_BYTES = buildKey([["person", "Corwin Ashdale", "Tobias Wrenfield", "", "", "spreadsheet", 4]]);
const CASE = "Case Side By Side";
const exportOf = (n, what) => Array.from({ length: n }, (_, k) => `====== Page ${k + 1} ======\n` + Array.from({ length: 50 }, (_, j) => `Page ${k + 1} of the ${what}, line ${j + 1}.`).join("\n")).join("\n") + "\n";
const A_TXT = exportOf(3, "declaration");
const B_TXT = exportOf(2, "letter");

/** PDF bytes made in the page with the vendored pdf-lib: `n` letter pages saying `label page k`. */
async function makePdf(page, n, label) {
  return Buffer.from(await page.evaluate(async ({ n, label }) => {
    const { PDFDocument, StandardFonts } = await import(new URL("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js", location.href).href);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRoman);
    for (let k = 1; k <= n; k++) pdf.addPage([612, 792]).drawText(`${label} page ${k}`, { x: 72, y: 700, size: 14, font });
    return Array.from(await pdf.save());
  }, { n, label }));
}

async function frameOf(page, selector) {
  for (let k = 0; k < 200; k++) {
    const h = await page.$(selector);
    const f = h && (await h.contentFrame());
    if (f) return f;
    await page.waitForTimeout(100);
  }
  return null;
}
const pagesIn = (f, n) => f.waitForFunction((k) => document.querySelectorAll("#pages > .page-wrapper").length === k, n, { timeout: 20000 });
const widthOf = (page, selector) => page.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().width), selector);

// One mark, as the Highlight tool makes it, on page `pn`.
const mark = (f, pn, quote) => f.evaluate(async ({ pn, quote }) => {
  const A = await import(new URL("annotations.js", location.href).href);
  const p = document.querySelectorAll("#pages > .page-wrapper")[pn - 1].getBoundingClientRect();
  window.dispatchEvent(new PointerEvent("pointerdown"));
  A.createMarkup(pn, [{ left: p.left + 60, top: p.top + 80, right: p.left + 200, bottom: p.top + 100, width: 140, height: 20 }], "highlight", quote);
}, { pn, quote });
const quotes = (f) => f.evaluate(async () => (await import(new URL("annotations.js", location.href).href)).all().map((a) => a.quote || a.contents || a.type).sort());
const until = async (f, n) => { for (let k = 0; k < 60; k++) { if ((await quotes(f)).length === n) return true; await f.page().waitForTimeout(100); } return false; };

let site = null, browser = null;
async function run() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "side-by-side-site-"));
  execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), out], { stdio: "ignore" });
  site = await startServer(out);
  browser = await launchBrowser(chromium, CHROME);
  try {
    // The PDFs, written into the site so the viewer can read one by address.
    const ctx0 = await browser.newContext();
    const p0 = await ctx0.newPage();
    await p0.goto(site.base + "/index.html");
    const A_PDF = await makePdf(p0, 3, "Declaration");
    const B_PDF = await makePdf(p0, 2, "Letter");
    await ctx0.close();
    fs.writeFileSync(path.join(out, "A Decl.pdf"), A_PDF);
    fs.writeFileSync(path.join(out, "B Letter.pdf"), B_PDF);

    const half = (1400 - GAP) / 2;
    if (part("A")) {
    console.log("A. a viewer of its own moves to split.html");
    const ctxA = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const pa = await ctxA.newPage();
    const errA = [];
    pa.on("pageerror", (e) => errA.push(e.message));
    pa.on("dialog", (d) => d.accept().catch(() => {}));
    await pa.goto(site.base + "/viewer/viewer.html?file=" + encodeURIComponent("/A Decl.pdf"));
    await pagesIn(pa.mainFrame(), 3);
    await pa.click("#split-toggle");
    await pa.waitForURL(/\/viewer\/split\.html\?file=/, { timeout: 10000 });
    const left = await frameOf(pa, "#stage > iframe:not(.pdf-split-second)");
    await pagesIn(left, 3);
    truthy("the PDF opens again on the left", true);
    await pa.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 10000 });
    truthy("…with the card asking what goes beside it", true);
    check("the left viewer's button is pressed", await left.evaluate(() => document.getElementById("split-toggle").getAttribute("aria-pressed")), "true");
    check("the page wears the PDF's name", await pa.evaluate(() => /A Decl/.test(document.title)), true);
    // The picker of the File System Access API is not one Playwright answers:
    // the plain input it falls back to is.
    await pa.evaluate(() => { window.showOpenFilePicker = undefined; });
    const [chooser] = await Promise.all([pa.waitForEvent("filechooser"), pa.click(".pdf-split-actions .primary")]);
    await chooser.setFiles({ name: "B Letter.pdf", mimeType: "application/pdf", buffer: B_PDF });
    const right = await frameOf(pa, "iframe.pdf-split-second");
    await pagesIn(right, 2);
    truthy("Open a PDF… puts it on the right", true);
    check("…the card gone", await pa.evaluate(() => document.querySelector(".pdf-split-pick").hidden), true);
    near("the left side is half the window", await widthOf(pa, "#stage > iframe:not(.pdf-split-second)"), half, 2);
    near("…and so is the right", await widthOf(pa, "iframe.pdf-split-second"), half, 2);
    check("the right viewer's button switches or closes", await right.evaluate(() => /show another PDF on the right, or close/.test(document.getElementById("split-toggle").title)), true);

    console.log("   the divider");
    const bar = await pa.evaluate(() => { const r = document.querySelector(".pdf-split-bar").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 80 }; });
    await pa.mouse.move(bar.x, bar.y);
    await pa.mouse.down();
    await pa.mouse.move(420, bar.y, { steps: 6 });
    await pa.mouse.up();
    near("dragged to 30%, the left side is 30%", await widthOf(pa, "#stage > iframe:not(.pdf-split-second)"), 420 - GAP / 2, 3);
    await pa.mouse.dblclick(420, bar.y);
    near("double-click halves it again", await widthOf(pa, "#stage > iframe:not(.pdf-split-second)"), half, 2);

    check("the divider holds its buttons whole: none over a PDF or its scroll bar", await pa.evaluate(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      const l = box("#stage > iframe:not(.pdf-split-second)").right, r = box("iframe.pdf-split-second").left;
      return [...document.querySelectorAll(".pdf-split-tools, .pdf-split-tools button")].every((b) => { const x = b.getBoundingClientRect(); return x.left >= l && x.right <= r; });
    }), true);

    console.log("   scroll together");
    await left.evaluate(() => window.scrollTo(0, 0));
    await right.evaluate(() => window.scrollTo(0, 0));
    await pa.waitForTimeout(200);
    await left.evaluate(() => window.scrollTo(0, 400));
    await pa.waitForTimeout(300);
    check("off: the other side stays", await right.evaluate(() => Math.round(window.scrollY)), 0);
    await left.evaluate(() => window.scrollTo(0, 0));
    await pa.waitForTimeout(200);
    await pa.click(".pdf-split-tools button[aria-pressed]");
    check("the link button is on", await pa.evaluate(() => document.querySelector(".pdf-split-tools button[aria-pressed]").getAttribute("aria-pressed")), "true");
    await left.evaluate(() => window.scrollTo(0, 400));
    await pa.waitForFunction(() => document.querySelector("iframe.pdf-split-second").contentWindow.scrollY > 0, null, { timeout: 3000 }).catch(() => {});
    near("on: the right moves as far, page for page", await right.evaluate(() => Math.round(window.scrollY)), 400, 6);
    await right.evaluate(() => window.scrollTo(0, 100));
    await pa.waitForTimeout(400);
    near("…and the other way", await left.evaluate(() => Math.round(window.scrollY)), 100, 6);

    console.log("   swap sides");
    await pa.click(".pdf-split-tools button[aria-pressed]");   // scroll together off again
    await left.evaluate(() => { window.__notReloaded = 1; window.scrollTo(0, 300); });
    await right.evaluate(() => { window.__notReloaded = 1; });
    await pa.waitForTimeout(200);
    const xOf = (s) => pa.evaluate((q) => Math.round(document.querySelector(q).getBoundingClientRect().left), s);
    // A wider left first, so the swap is seen to keep each PDF's width.
    await pa.mouse.move(bar.x, bar.y);
    await pa.mouse.down();
    await pa.mouse.move(840, bar.y, { steps: 6 });
    await pa.mouse.up();
    const LEFT = "#stage > iframe:not(.pdf-split-second)", RIGHT = "iframe.pdf-split-second";
    const wideL = await widthOf(pa, LEFT);
    const wideR = await widthOf(pa, RIGHT);
    const swapA = async () => { await pa.click('.pdf-split-tools button[aria-label^="Swap sides"]'); await pa.waitForTimeout(400); };
    const pagesOf = (s) => pa.evaluate((q) => document.querySelector(q).contentDocument.querySelectorAll("#pages > .page-wrapper").length, s);
    await swapA();
    check("the PDF that was on the right is now the left's, and the other the right's", [await pagesOf(LEFT), await pagesOf(RIGHT)], [2, 3]);
    check("…standing there", [await xOf(LEFT), Math.abs(await xOf(RIGHT) - (wideR + GAP)) <= 2], [0, true]);
    near("each keeps its width", await widthOf(pa, RIGHT), wideL, 2);
    near("…the other too", await widthOf(pa, LEFT), wideR, 2);
    check("neither viewer was reloaded", [await left.evaluate(() => window.__notReloaded), await right.evaluate(() => window.__notReloaded)], [1, 1]);
    near("…the moved one still where it was read", await left.evaluate(() => Math.round(window.scrollY)), 300, 4);
    check("the page wears the name of the PDF now on the left", await pa.evaluate(() => /B Letter/.test(document.title)), true);
    check("the folder button still offers the right", await pa.evaluate(() => document.querySelector('.pdf-split-tools button[aria-label^="Show another PDF"]').title), "Show another PDF on the right");
    await pa.click('.pdf-split-tools button[aria-label^="Show another PDF"]');
    check("…its card beside the PDF now on the left, in place of the other", await pa.evaluate(() => { const p = document.querySelector(".pdf-split-pick"); return [/beside .B Letter.*takes the place of .A Decl/.test(p.querySelector("p").textContent), p.getBoundingClientRect().left > 400]; }), [true, true]);
    await swapA();
    check("swapped again, back as they were, the card put away", [await xOf(LEFT), await widthOf(pa, LEFT) - wideL, await pagesOf(LEFT), await pagesOf(RIGHT), await pa.evaluate(() => [document.querySelector(".pdf-split-pick").hidden, /A Decl/.test(document.title)])], [0, 0, 3, 2, [true, true]]);
    await pa.mouse.dblclick(wideL + 5, bar.y);
    await left.evaluate(() => window.scrollTo(0, 0));

    console.log("   switched from a viewer's own button, without closing");
    await right.click("#split-toggle");
    await pa.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 5000 });
    truthy("the right viewer's button brings the card, the split still open", await pa.evaluate(() => !!document.querySelector("iframe.pdf-split-second") && !!document.querySelector(".pdf-split-bar")));
    check("…saying which PDF it replaces", await pa.evaluate(() => /takes the place of .B Letter/.test(document.querySelector(".pdf-split-card p").textContent)), true);
    await left.click("#split-toggle");
    await pa.waitForFunction(() => document.querySelector(".pdf-split-pick").hidden, null, { timeout: 5000 });
    truthy("a second press puts the card away", true);
    await left.click("#split-toggle");
    await pa.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 5000 });
    const [chooser2] = await Promise.all([pa.waitForEvent("filechooser"), pa.click(".pdf-split-actions .primary")]);
    await chooser2.setFiles({ name: "A Decl.pdf", mimeType: "application/pdf", buffer: A_PDF });
    await pa.waitForFunction(() => { const w = document.querySelector("iframe.pdf-split-second").contentWindow; return w.document.querySelectorAll(".page-wrapper").length === 3; }, null, { timeout: 15000 });
    truthy("…and the PDF picked takes the right side's place", true);
    check("…in the same split", await left.evaluate(() => document.getElementById("split-toggle").getAttribute("aria-pressed")), "true");

    console.log("   closed from the card a viewer's button brings");
    await right.click("#split-toggle");
    await pa.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 5000 });
    await pa.click(".pdf-split-end");
    await pa.waitForFunction(() => !document.querySelector("iframe.pdf-split-second"), null, { timeout: 5000 });
    truthy("the second viewer is gone", true);
    near("the left fills the page again", await widthOf(pa, "#stage > iframe"), 1400, 1);
    check("…its button no longer pressed", await left.evaluate(() => document.getElementById("split-toggle").getAttribute("aria-pressed")), "false");
    await left.click("#split-toggle");
    await pa.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 5000 });
    truthy("the left's button opens the card again", true);
    await pa.click(".pdf-split-actions button:not(.primary)");
    await pa.waitForFunction(() => !document.querySelector(".pdf-split-bar"), null, { timeout: 5000 });
    truthy("…and Close on the card closes the split", true);
    check("no page errors", errA, []);
    await ctxA.close();
    }

    if (part("B")) {
    console.log("B. in the app, a split per tab");
    const ctxB = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const shell = await ctxB.newPage();
    const errB = [];
    shell.on("pageerror", (e) => errB.push(e.message));
    shell.on("dialog", (d) => d.accept().catch(() => {}));
    await shell.goto(site.base + "/index.html");
    await shell.setInputFiles("#file-input", [
      { name: "A Decl.pdf", mimeType: "application/pdf", buffer: A_PDF },
      { name: "B Letter.pdf", mimeType: "application/pdf", buffer: B_PDF },
    ]);
    await shell.waitForFunction(() => document.querySelectorAll("iframe.tab-view").length === 2);
    const tabB = await frameOf(shell, "iframe.tab-view.active");
    await pagesIn(tabB, 2);
    await tabB.click("#split-toggle");
    await shell.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 10000 });
    check("the card offers the other tab", await shell.evaluate(() => [...document.querySelectorAll(".pdf-split-list button span")].map((s) => s.textContent)), ["A Decl"]);
    await shell.click(".pdf-split-list button");
    const besideB = await frameOf(shell, "iframe.pdf-split-second");
    await pagesIn(besideB, 3);
    truthy("…and opens it beside", true);
    near("the tab's own viewer is half the window", await widthOf(shell, "iframe.tab-view.active"), half, 2);
    near("…and so is the one beside it", await widthOf(shell, "iframe.pdf-split-second"), half, 2);
    await shell.click(".tab:not(.active):not(.text)");
    await shell.waitForFunction(() => document.querySelector("iframe.pdf-split-second").classList.contains("pdf-split-away"));
    truthy("another tab: the split goes with its tab", true);
    near("…and that tab fills the window", await widthOf(shell, "iframe.tab-view.active"), 1400, 1);
    await shell.click("#home-tab");
    await shell.click(".tab:not(.active)");
    await shell.waitForFunction(() => document.querySelectorAll("iframe.tab-view.active").length === 1);
    await shell.click(".tab:not(.active)");
    await shell.waitForFunction(() => !document.querySelector("iframe.pdf-split-second").classList.contains("pdf-split-away"));
    truthy("back: it comes back with it", true);
    console.log("   swap sides in the app");
    const label = () => shell.evaluate(() => [document.querySelector(".tab.active .tab-label, .tab.active").textContent.replace(/[×✕]/g, "").trim(), document.title]);
    const had = await label();
    await shell.click('.pdf-split-tools button[aria-label^="Swap sides"]');
    await shell.waitForTimeout(400);
    check("the tab is the PDF now on the left", [/B Letter/.test(had[0]), /A Decl/.test((await label())[0]), /A Decl/.test((await label())[1])], [true, true, true]);
    check("…in the tab's own frame", await shell.evaluate(() => { const f = document.querySelector("iframe.tab-view.active"); return [f.contentDocument.querySelectorAll("#pages > .page-wrapper").length, f.getBoundingClientRect().left, document.querySelectorAll("iframe.tab-view").length]; }), [3, 0, 2]);
    await shell.click(".tab:not(.active):not(.text)");
    near("another tab still fills the window", await widthOf(shell, "iframe.tab-view.active"), 1400, 1);
    check("…both PDFs of the swapped tab out of sight", await shell.evaluate(() => [document.querySelectorAll("iframe.tab-view.active").length, document.querySelector("iframe.pdf-split-second").classList.contains("pdf-split-away")]), [1, true]);
    await shell.click(".tab:not(.active)");
    await shell.waitForFunction(() => !document.querySelector("iframe.pdf-split-second").classList.contains("pdf-split-away"));
    near("…and back beside each other", await widthOf(shell, "iframe.tab-view.active"), half, 2);
    await shell.click(".tab.active .tab-close");
    await shell.waitForFunction(() => !document.querySelector("iframe.pdf-split-second") && !document.querySelector(".pdf-split-bar"), null, { timeout: 5000 });
    truthy("closing the tab closes its split", true);
    check("no page errors in the app", errB, []);
    await ctxB.close();
    }

    if (part("C")) {
    console.log("C. in PDF mode");
    const ctxC = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const rp = await ctxC.newPage();
    const errC = [];
    rp.on("pageerror", (e) => errC.push(e.message));
    rp.on("dialog", (d) => d.accept().catch(() => {}));
    await rp.goto(site.base + "/viewer/text-reader.html");
    await rp.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
    await rp.evaluate(async ({ CASE, A_TXT, B_TXT, A, B, keyBytes }) => {
      const top = await navigator.storage.getDirectory();
      try { await top.removeEntry(CASE, { recursive: true }); } catch { /* none yet */ }
      const dir = await top.getDirectoryHandle(CASE, { create: true });
      const put = async (d, name, data) => { const f = await (await d.getFileHandle(name, { create: true })).createWritable(); await f.write(data); await f.close(); };
      await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
      await put(dir, "A Decl.pdf", new Uint8Array(A));
      await put(dir, "B Letter.pdf", new Uint8Array(B));
      const text = await dir.getDirectoryHandle("Text Files", { create: true });
      await put(text, "A Decl.txt", A_TXT);
      await put(text, "B Letter.txt", B_TXT);
      await window.__textReaderAdoptFolder(dir);
    }, { CASE, A_TXT, B_TXT, A: Array.from(A_PDF), B: Array.from(B_PDF), keyBytes: Array.from(KEY_BYTES) });
    await rp.evaluate(() => window.__textReaderOpenDoc("A Decl.txt"));
    await rp.waitForFunction(() => !document.getElementById("pdf-mode-btn").disabled, null, { timeout: 20000 });
    await rp.click("#pdf-mode-btn");
    const fa = await frameOf(rp, '#pdf-mode iframe[title="A Decl.pdf"]');
    await pagesIn(fa, 3);
    await fa.click("#split-toggle");
    await rp.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 10000 });
    check("the card offers the folder's other PDFs", await rp.evaluate(() => [...document.querySelectorAll(".pdf-split-list button span")].map((s) => s.textContent)), ["B Letter"]);
    await rp.click(".pdf-split-list button");
    const beside = await frameOf(rp, "#pdf-mode iframe.pdf-split-second");
    await pagesIn(beside, 2);
    check("…opened beside, holding the folder's own file to save to", await beside.evaluate(() => window.__pdfViewerSource().handle && window.__pdfViewerSource().handle.name), "B Letter.pdf");
    near("the PDF on the left is half the window", await widthOf(rp, '#pdf-mode iframe[title="A Decl.pdf"]'), half, 2);
    near("…and so is the one beside it", await widthOf(rp, "#pdf-mode iframe.pdf-split-second"), half, 2);
    await rp.click("#pm-next");
    const fb = await frameOf(rp, '#pdf-mode iframe[title="B Letter.pdf"]');
    await pagesIn(fb, 2);
    await rp.waitForFunction(() => !document.querySelector('#pdf-mode iframe[title="B Letter.pdf"]').hidden);
    near("› changes the left, which keeps half the window", await widthOf(rp, '#pdf-mode iframe[title="B Letter.pdf"]'), half, 2);
    check("…and the PDF beside stays", await rp.evaluate(() => !!document.querySelector("#pdf-mode iframe.pdf-split-second") && !document.querySelector(".pdf-split-second").classList.contains("pdf-split-away")), true);
    check("…the new left viewer's button pressed too", await fb.evaluate(() => document.getElementById("split-toggle").getAttribute("aria-pressed")), "true");
    // B is on both sides now, one document: back to A on the left, then swapped.
    await rp.click("#pm-prev");
    await rp.waitForTimeout(400);
    const swapC = async () => { await rp.click('.pdf-split-tools button[aria-label^="Swap sides"]'); await rp.waitForTimeout(500); };
    const bar = () => rp.evaluate(() => [document.getElementById("pm-pick-name").textContent, document.getElementById("pm-where").textContent, document.getElementById("pm-prev").disabled, document.getElementById("pm-next").disabled]);
    const sides = () => rp.evaluate(() => {
      const n = (f) => f.contentDocument.querySelectorAll("#pages > .page-wrapper").length;
      const own = [...document.querySelectorAll("#pdf-mode > iframe:not(.pdf-split-second)")].filter((f) => !f.hidden);
      return [own.length, n(own[0]), Math.round(own[0].getBoundingClientRect().left), n(document.querySelector(".pdf-split-second"))];
    });
    check("before: PDF mode's bar is A's, on the left", [await bar(), await sides()], [["A Decl", "1 of 2", true, false], [1, 3, 0, 2]]);
    await mark(beside, 1, "made before the swap");
    await swapC();
    check("swapped: the bar is B's, now on the left; A is beside", [await bar(), await sides()], [["B Letter", "2 of 2", false, true], [1, 2, 0, 3]]);
    check("…one viewer for B, its unsaved mark kept", [await rp.evaluate(() => document.querySelectorAll('#pdf-mode iframe[title="B Letter.pdf"]').length), (await quotes(beside)).length], [1, 1]);
    check("…Find in the left reads on through the folder, not in the right", await rp.evaluate(() => [document.querySelector('#pdf-mode iframe[title="B Letter.pdf"]').contentWindow, document.querySelector(".pdf-split-second").contentWindow].map((w) => w.__pdfFolderFindOn())), [true, false]);
    await rp.evaluate(() => { document.getElementById("pm-prev").click(); });
    await rp.waitForTimeout(1200);
    check("‹ turns the left, and the right stays", [await bar(), await sides()], [["A Decl", "1 of 2", true, false], [1, 3, 0, 3]]);
    await rp.click("#pm-next");
    await rp.waitForTimeout(400);
    await beside.press("body", "Alt+PageUp");
    await rp.waitForTimeout(400);
    check("Alt+PageUp steps one PDF", (await bar())[0], "A Decl");
    await rp.click("#pm-next");
    await rp.waitForTimeout(400);
    await swapC();
    check("swapped back", [await bar(), await sides()], [["A Decl", "1 of 2", true, false], [1, 3, 0, 2]]);

    console.log("   a PDF from outside the folder");
    await rp.evaluate(() => { window.showOpenFilePicker = undefined; });
    await rp.click('.pdf-split-tools button[aria-label^="Show another PDF"]');
    const [chooserC] = await Promise.all([rp.waitForEvent("filechooser"), rp.click(".pdf-split-actions .primary")]);
    await chooserC.setFiles({ name: "Elsewhere.pdf", mimeType: "application/pdf", buffer: B_PDF });
    await rp.waitForFunction(() => /Elsewhere/.test(document.querySelector(".pdf-split-second").contentDocument.title), null, { timeout: 15000 });
    await rp.waitForTimeout(400);
    await swapC();
    check("swapped, the bar is that PDF's", [await bar(), await sides()], [["Elsewhere", "2 of 3", false, false], [1, 2, 0, 3]]);
    await rp.click("#pm-pick");
    check("…listed after the folder's own, and not one to order", await rp.evaluate(() => [...document.querySelectorAll("#pm-order-panel li")].map((li) => [li.dataset.name, li.draggable, li.classList.contains("current")])), [["A Decl.pdf", true, false], ["B Letter.pdf", true, false], ["Elsewhere.pdf", false, true]]);
    await rp.click("#pm-pick");
    await swapC();
    check("…and leaves the list when it goes back", [await bar(), await sides()], [["A Decl", "1 of 2", true, false], [1, 3, 0, 2]]);
    const beside2 = await frameOf(rp, "#pdf-mode iframe.pdf-split-second");
    await beside2.press("body", "Control+Shift+M");
    await rp.waitForFunction(() => !document.body.classList.contains("pdf-mode"), null, { timeout: 10000 });
    truthy("Ctrl+Shift+M from the PDF beside goes back to the text", true);
    await rp.click("#pdf-mode-btn");
    await rp.waitForFunction(() => document.body.classList.contains("pdf-mode"));
    check("in again, the PDF beside is still there", await rp.evaluate(() => !!document.querySelector("#pdf-mode iframe.pdf-split-second")), true);
    await rp.click(".pdf-split-tools button:last-child");
    await rp.waitForFunction(() => !document.querySelector(".pdf-split-second"), null, { timeout: 5000 });
    truthy("× on the divider closes it", true);
    check("no page errors in the reader", errC, []);
    await ctxC.close();
    }

    if (part("D")) {
    console.log("D. the same PDF on both sides");
    const ctxD = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const dp = await ctxD.newPage();
    const errD = [], asked = [];
    dp.on("pageerror", (e) => errD.push(e.message));
    dp.on("dialog", (d) => { asked.push(d.message()); d.accept().catch(() => {}); });
    await dp.goto(site.base + "/viewer/text-reader.html");
    await dp.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
    await dp.evaluate(async ({ CASE, A_TXT, B_TXT, A, B, keyBytes }) => {
      const top = await navigator.storage.getDirectory();
      const dir = await top.getDirectoryHandle(CASE, { create: true });
      const put = async (d, name, data) => { const f = await (await d.getFileHandle(name, { create: true })).createWritable(); await f.write(data); await f.close(); };
      await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
      await put(dir, "A Decl.pdf", new Uint8Array(A));
      await put(dir, "B Letter.pdf", new Uint8Array(B));
      const text = await dir.getDirectoryHandle("Text Files", { create: true });
      await put(text, "A Decl.txt", A_TXT);
      await put(text, "B Letter.txt", B_TXT);
      await window.__textReaderAdoptFolder(dir);
    }, { CASE, A_TXT, B_TXT, A: Array.from(A_PDF), B: Array.from(B_PDF), keyBytes: Array.from(KEY_BYTES) });
    await dp.evaluate(() => window.__textReaderOpenDoc("A Decl.txt"));
    await dp.waitForFunction(() => !document.getElementById("pdf-mode-btn").disabled, null, { timeout: 20000 });
    await dp.click("#pdf-mode-btn");
    const L = await frameOf(dp, '#pdf-mode iframe[title="A Decl.pdf"]');
    await pagesIn(L, 3);
    const unsaved = (f) => f.evaluate(() => window.__pdfViewerHasUnsaved());

    await mark(L, 1, "made before");
    await L.evaluate(() => window.__pdfViewerGoToPage(2));
    await dp.waitForTimeout(700);
    await L.click("#split-toggle");
    await dp.waitForSelector(".pdf-split-pick:not([hidden]) .pdf-split-again", { timeout: 10000 });
    truthy("the card offers this PDF again", true);
    await dp.click(".pdf-split-again");
    const R = await frameOf(dp, "#pdf-mode iframe.pdf-split-second");
    await pagesIn(R, 3);
    check("a mark not saved yet is on the copy too", await until(R, 1), true);
    await dp.waitForTimeout(700);
    check("…which opens at the page the first is on", await R.evaluate(() => window.__pdfViewerVisiblePage()), 2);
    await R.evaluate(() => window.__pdfViewerGoToPage(3));
    await dp.waitForTimeout(700);
    check("each side keeps a page of its own", [await L.evaluate(() => window.__pdfViewerVisiblePage()), await R.evaluate(() => window.__pdfViewerVisiblePage())], [2, 3]);
    const nameOfDoc = (f) => f.evaluate(() => document.title);
    check("both wear the one name", await nameOfDoc(R), await nameOfDoc(L));

    await mark(R, 3, "made on the right");
    check("a mark made on the right shows on the left", await until(L, 2), true);
    truthy("…drawn on its page", await L.evaluate(() => document.querySelectorAll("#pages > .page-wrapper")[2].querySelectorAll(".annot").length === 1));
    await L.click("#undo-btn");
    check("Undo on the left takes the right's last mark back, on both", [await until(R, 1), (await quotes(L)).length], [true, 1]);
    await R.click("#redo-btn");
    check("…and Redo on the right puts it back on both", [await until(L, 2), (await quotes(R)).length], [true, 2]);

    // A comment being typed on one side is not lost to what is done on the other.
    await R.evaluate(async () => { const A = await import(new URL("annotations.js", location.href).href); A.openComment(A.all().find((a) => a.page === 3).id); });
    await R.waitForSelector(".note-popup textarea");
    await R.fill(".note-popup textarea", "typed on the right");
    await mark(L, 2, "made on the left");
    check("a comment typed on the right and a mark made at once on the left are both kept", [await until(R, 3), (await quotes(L)).length], [true, 3]);
    check("…the comment on both sides", await Promise.all([L, R].map((f) => f.evaluate(async () => (await import(new URL("annotations.js", location.href).href)).all().some((a) => a.contents === "typed on the right")))), [true, true]);

    check("unsaved on both", [await unsaved(L), await unsaved(R)], [true, true]);
    const swapD = async () => { await dp.click('.pdf-split-tools button[aria-label^="Swap sides"]'); await dp.waitForTimeout(500); };
    await swapD();
    check("swapped: still one document, the copy on the left", [await R.evaluate(() => window.frameElement.classList.contains("pdf-split-second")), await L.evaluate(() => window.frameElement.classList.contains("pdf-split-second")), await L.evaluate(() => window.__pdfTwin.on()), await dp.evaluate(() => window.__textReaderPdfUnsaved())], [false, true, true, ["A Decl.pdf"]]);
    await swapD();
    check("Save on the right", await R.evaluate(() => window.__pdfViewerSave()), true);
    await L.waitForFunction(() => !window.__pdfViewerHasUnsaved(), null, { timeout: 15000 }).catch(() => {});
    check("…saves the left's too", [await unsaved(L), await unsaved(R)], [false, false]);
    await pagesIn(L, 3);
    await dp.waitForTimeout(800);
    check("…each still where it was read", [await L.evaluate(() => window.__pdfViewerVisiblePage()), await R.evaluate(() => window.__pdfViewerVisiblePage())], [2, 3]);
    const onDisk = () => dp.evaluate(async ({ CASE }) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(CASE);
      const bytes = new Uint8Array(await (await (await dir.getFileHandle("A Decl.pdf")).getFile()).arrayBuffer());
      const { inspectDocument } = await import(new URL("pdf-edit.js", location.href).href);
      return (await inspectDocument(bytes)).annotations.length;
    }, { CASE });
    check("…all three in the file", await onDisk(), 3);
    await mark(L, 1, "after the save");
    check("then the left again", await until(R, 4), true);
    check("…saved by the left, with nothing said of a file changed on disk", [await L.evaluate(() => Promise.race([window.__pdfViewerSave(), new Promise((r) => setTimeout(() => r("asked"), 8000))])), await onDisk()], [true, 4]);
    await R.waitForFunction(() => !window.__pdfViewerHasUnsaved(), null, { timeout: 15000 }).catch(() => {});
    await dp.waitForTimeout(500);

    await mark(R, 3, "kept by the left");
    await until(L, 5);
    asked.length = 0;
    await dp.click(".pdf-split-tools button:last-child");
    await dp.waitForFunction(() => !document.querySelector(".pdf-split-second"), null, { timeout: 5000 });
    check("closing the copy asks nothing: the other has what is unsaved", [asked, (await quotes(L)).length, await unsaved(L)], [[], 5, true]);
    check("…and saves it", [await L.evaluate(() => window.__pdfViewerSave()), await onDisk()], [true, 5]);

    console.log("   linked where ‹ › bring the PDF beside up on the left");
    await L.click("#split-toggle");
    await dp.click(".pdf-split-list button");
    const R2 = await frameOf(dp, "#pdf-mode iframe.pdf-split-second");
    await pagesIn(R2, 2);
    check("two PDFs are not linked", await R2.evaluate(() => window.__pdfTwin.on()), false);
    await mark(R2, 2, "on the letter");
    await dp.click("#pm-next");
    const L2 = await frameOf(dp, '#pdf-mode iframe[title="B Letter.pdf"]');
    await pagesIn(L2, 2);
    check("the letter on both sides: its unsaved mark is on both", await until(L2, 1), true);
    await mark(L2, 1, "on the letter's left");
    check("…and goes both ways", await until(R2, 2), true);
    await dp.click("#pm-prev");
    await dp.waitForTimeout(500);
    await dp.click('.pdf-split-tools button[aria-label^="Show another PDF"]');
    asked.length = 0;
    await dp.click(".pdf-split-again");
    await dp.waitForFunction(() => { const w = document.querySelector("iframe.pdf-split-second").contentWindow; return w.document.querySelectorAll("#pages > .page-wrapper").length === 3; }, null, { timeout: 15000 });
    await dp.waitForTimeout(500);
    check("another PDF on the right leaves the letter's marks with the letter", [asked, (await quotes(L2)).length, (await quotes(R2)).length], [[], 2, 5]);
    check("no page errors", errD, []);
    await ctxD.close();
    }

    if (part("E")) {
    console.log("E. in split.html, a PDF opened by its address");
    const ctxE = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const ep = await ctxE.newPage();
    const errE = [];
    ep.on("pageerror", (e) => errE.push(e.message));
    ep.on("dialog", (d) => d.accept().catch(() => {}));
    await ep.goto(site.base + "/viewer/split.html?file=" + encodeURIComponent("/A Decl.pdf"));
    await ep.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 15000 });
    const EL = await frameOf(ep, "#stage > iframe:not(.pdf-split-second)");
    await pagesIn(EL, 3);
    // (The card can come up before the PDF has: it is drawn again then.)
    await ep.waitForSelector(".pdf-split-again", { timeout: 10000 });
    await ep.click(".pdf-split-again");
    const ER = await frameOf(ep, "iframe.pdf-split-second");
    await pagesIn(ER, 3);
    await ep.waitForTimeout(500);
    await mark(ER, 1, "by address");
    check("linked with no file on disk to know it by", await until(EL, 1), true);
    check("…and the copy saves as the first does", await ER.evaluate(() => document.querySelector("#save-edits span, #save-btn span")?.textContent), await EL.evaluate(() => document.querySelector("#save-edits span, #save-btn span")?.textContent));
    check("no page errors in split.html", errE, []);
    await ctxE.close();
    }
  } finally {
    if (browser) await browser.close();
    if (site) site.stop();
  }
}
await run();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
