// Tests for renaming and deleting bookmarks in the Bookmarks panel
// (viewer/bookmark-edits.js; applyBookmarkEdits in viewer/pdf-edit.js; the
// panel's right-click menu in viewer/viewer.js). The owner (2026-12-29): "I
// should be able to edite the names of bookmarks by right clicking on them",
// "or delete them", "ctr+z should work to undo an accidental deletion".
//
// Run: node test-bookmark-edits.mjs   (from the repo root)
//
// The first part needs Node only. The browser part needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a free port in
// 8130-8199 for python3's http.server; it is skipped where any is missing.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import { PDFDocument, PDFName, PDFNumber, PDFHexString } from "./viewer/vendor/pdf-lib/pdf-lib.esm.min.js";
import { applyBookmarkEdits, setOutlineBranch } from "./viewer/pdf-edit.js";
import { renamed, deleted, shownOutline, countUnder } from "./viewer/bookmark-edits.js";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";

function skip(why) { console.log(`SKIP: ${why}`); process.exit(fails ? 1 : 0); }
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
async function startServer(cwd = REPO) {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}


// ── the edits, and the writer ────────────────────────────────────────────────
const N = (n) => PDFName.of(n);
/** The outline as [title, count, children], every link checked on the way. */
function outlineOf(doc) {
  const look = (r) => doc.context.lookup(r);
  const root = look(doc.catalog.get(N("Outlines")));
  if (!root) return null;
  const kids = (parent) => {
    const out = [];
    let ref = parent.get(N("First")), prev = null;
    while (ref) {
      const it = look(ref);
      if (String(it.get(N("Prev")) || "") !== String(prev || "")) throw new Error("a wrong Prev");
      const c = it.get(N("Count"));
      out.push([it.get(N("Title")).decodeText(), c ? c.asNumber() : 0, kids(it)]);
      prev = ref;
      ref = it.get(N("Next"));
    }
    if (String(parent.get(N("Last")) || "") !== String(prev || "")) throw new Error("a wrong Last");
    return out;
  };
  return [root.get(N("Count")).asNumber(), kids(root)];
}
async function sample() {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 4; i++) doc.addPage([612, 792]);
  setOutlineBranch(doc, [[1, "Motion", 1]], "Motion");
  setOutlineBranch(doc, [[1, "Exhibits", 2], [2, "Exhibit A", 2], [3, "Page two", 3], [2, "Exhibit B", 4]], "Exhibits");
  setOutlineBranch(doc, [[1, "Proof of service", 4]], "Proof of service");
  return doc;
}
{
  console.log("A. the edits");
  let e = renamed(null, "1.0", "Exhibit A", "Lease");
  check("a rename", e, { titles: { "1.0": { title: "Lease", was: "Exhibit A" } }, gone: {} });
  check("its own name back is no edit", renamed(e, "1.0", "Exhibit A", "Exhibit A"), null);
  check("deleting its parent takes the rename off", deleted(e, "1", "Exhibits"), { titles: {}, gone: { 1: { was: "Exhibits" } } });
  const rows = shownOutline([{ title: "x" }, { title: "y", items: [{ title: "a", items: [{ title: "b" }] }, { title: "c" }] }], { titles: { "1.1": { title: "C", was: "c" } }, gone: { 0: { was: "x" } } });
  check("shown", [rows.length, rows[0].place, rows[0].items.map((r) => r.title), countUnder(rows[0])], [1, "1", ["a", "C"], 3]);

  console.log("B. the writer");
  let doc = await sample();
  check("as made", outlineOf(doc), [3, [["Motion", 0, []], ["Exhibits", -2, [["Exhibit A", -1, [["Page two", 0, []]]], ["Exhibit B", 0, []]]], ["Proof of service", 0, []]]]);
  const dest = (d) => String(d.context.lookup(d.context.lookup(d.catalog.get(N("Outlines"))).get(N("First"))).get(N("Dest")));
  const before = dest(doc);
  check("nothing missed", applyBookmarkEdits(doc, renamed(renamed(null, "0", "Motion", "Demurrer — § 430.10"), "1.0.0", "Page two", "Signature page")), 0);
  check("renamed at two depths, counts as they were", outlineOf(doc), [3, [["Demurrer — § 430.10", 0, []], ["Exhibits", -2, [["Exhibit A", -1, [["Signature page", 0, []]]], ["Exhibit B", 0, []]]], ["Proof of service", 0, []]]]);
  check("still goes where it went", dest(doc), before);
  doc = await PDFDocument.load(await doc.save());
  const objects = doc.context.enumerateIndirectObjects().length;
  applyBookmarkEdits(doc, deleted(null, "1.0", "Exhibit A"));
  check("a branch out, its neighbours joined", outlineOf(doc), [3, [["Demurrer — § 430.10", 0, []], ["Exhibits", -1, [["Exhibit B", 0, []]]], ["Proof of service", 0, []]]]);
  check("its two objects left the file", objects - doc.context.enumerateIndirectObjects().length, 2);
  doc = await sample();
  applyBookmarkEdits(doc, renamed(deleted(deleted(null, "0", "Motion"), "1.1", "Exhibit B"), "2", "Proof of service", "POS"));
  check("two out and one renamed: places are the file's", outlineOf(doc), [2, [["Exhibits", -1, [["Exhibit A", -1, [["Page two", 0, []]]]]], ["POS", 0, []]]]);
  doc = await sample();
  const ex = doc.context.lookup(doc.context.lookup(doc.context.lookup(doc.catalog.get(N("Outlines"))).get(N("First"))).get(N("Next")));
  ex.set(N("Count"), PDFNumber.of(2));
  applyBookmarkEdits(doc, deleted(null, "1.0", "Exhibit A"));
  check("an open branch stays open, and the root counts it", outlineOf(doc).flat()[0] === 4 && outlineOf(doc)[1][1][1], 1);
  doc = await sample();
  check("a title that is not there is left alone and counted", [applyBookmarkEdits(doc, renamed(deleted(null, "0", "Reply"), "7", "Motion", "x")), outlineOf(doc)[1].length], [2, 3]);
  applyBookmarkEdits(doc, deleted(deleted(deleted(null, "0", "Motion"), "1", "Exhibits"), "2", "Proof of service"));
  check("the last one out takes the outline with it", outlineOf(doc), null);
}

if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
if (!fs.existsSync(CHROME)) skip("Chromium is not installed at " + CHROME);
const { chromium } = await import(PW);


let srv = null, browser = null, shot = 0;
async function run() {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  try {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(srv.base + "/viewer/viewer.html");
    await page.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
    // A document with a file behind it, so Save writes in place.
    await page.evaluate(async () => {
      const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
      const { setOutlineBranch } = await import("/viewer/pdf-edit.js");
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      for (let i = 0; i < 4; i++) pdf.addPage([612, 792]).drawText("Page " + (i + 1), { x: 72, y: 700, size: 12, font });
      setOutlineBranch(pdf, [[1, "Motion", 1]], "Motion");
      setOutlineBranch(pdf, [[1, "Exhibits", 2], [2, "Exhibit A", 2], [2, "Exhibit B", 3]], "Exhibits");
      setOutlineBranch(pdf, [[1, "Proof of service", 4]], "Proof of service");
      const dir = await navigator.storage.getDirectory();
      const h = await dir.getFileHandle("Marks.pdf", { create: true });
      const w = await h.createWritable();
      await w.write(await pdf.save());
      await w.close();
      window.__h = h;
      await window.__pdfViewerLoadLocal(await h.getFile(), h);
    });
    const pagesUp = () => page.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper").length === 4, null, { timeout: 20000 });
    await pagesUp();
    await page.click('#side-rail .rail-btn[data-panel="bookmarks"]');
    await page.waitForSelector("#panel-bookmarks .bookmark-item");
    const names = () => page.evaluate(() => [...document.querySelectorAll("#panel-bookmarks .bookmark-item")].map((b) => b.textContent));
    const dirty = () => page.evaluate(() => window.__pdfViewerHasUnsaved());
    const menu = async (name, pick) => {
      await page.click(`#panel-bookmarks .bookmark-item:text-is("${name}")`, { button: "right" });
      await page.waitForSelector("#ctx-menu-dyn:not([hidden])");
      if (process.env.SHOT && name === "Exhibits" && !shot++) await page.screenshot({ path: process.env.SHOT });
      if (pick) await page.click(`#ctx-menu-dyn .menu-item:has-text("${pick}")`);
    };
    const ALL = ["Motion", "Exhibits", "Exhibit A", "Exhibit B", "Proof of service"];

    console.log("1. rename");
    await menu("Exhibit A", "Rename");
    check("the name is there to type over", await page.evaluate(() => [document.activeElement.className, document.activeElement.value, document.activeElement.selectionEnd]), ["bookmark-rename", "Exhibit A", 9]);
    await page.keyboard.type("Lease (Ex. A)");
    await page.keyboard.press("Enter");
    check("renamed", await names(), ["Motion", "Exhibits", "Lease (Ex. A)", "Exhibit B", "Proof of service"]);
    check("not saved yet", await dirty(), true);
    await menu("Exhibit B", "Rename");
    await page.keyboard.type("zzz");
    await page.keyboard.press("Escape");
    check("Esc keeps the old name", (await names())[3], "Exhibit B");
    await menu("Exhibit B", "Rename");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Enter");
    check("an emptied name keeps the old one", (await names())[3], "Exhibit B");

    console.log("2. delete, and Ctrl+Z");
    await menu("Exhibits", "Delete, with the 2 under it");
    check("the branch is gone", await names(), ["Motion", "Proof of service"]);
    await page.keyboard.press("Control+z");
    check("Ctrl+Z: back, the rename kept", await names(), ["Motion", "Exhibits", "Lease (Ex. A)", "Exhibit B", "Proof of service"]);
    await page.keyboard.press("Control+z");
    check("Ctrl+Z again: the rename undone", await names(), ALL);
    check("nothing to save", await dirty(), false);
    await page.keyboard.press("Control+y");
    await page.keyboard.press("Control+y");
    check("Ctrl+Y twice: both again", await names(), ["Motion", "Proof of service"]);
    await page.keyboard.press("Control+z");
    await menu("Motion", "Delete");
    await page.click(".toast:last-child .toast-action");
    check("the message's Undo", (await names()).length, 5);

    console.log("3. a bookmark still goes to its page after a deletion");
    await menu("Motion", "Delete");
    await page.click('#panel-bookmarks .bookmark-item:text-is("Proof of service")');
    await page.waitForFunction(() => window.scrollY > 1500);
    passes++;

    console.log("4. Ctrl+S with a rename still being typed");
    await menu("Exhibit B", "Rename");
    await page.keyboard.type("Notice (Ex. B)");
    await page.keyboard.press("Control+s");
    await page.waitForFunction(() => !window.__pdfViewerHasUnsaved(), null, { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector("#save-edits")?.disabled !== true && document.getElementById("panel-bookmarks").dataset.loaded, null, { timeout: 20000 });
    await page.waitForTimeout(300);
    const want = ["Exhibits", "Lease (Ex. A)", "Notice (Ex. B)", "Proof of service"];
    check("the Bookmarks panel still open, with the names", [await names(), await page.evaluate(() => !document.getElementById("panel-bookmarks").hidden)], [want, true]);
    const onDisk = await page.evaluate(async () => {
      const pdfjs = await import("/pdfjs/build/pdf.mjs");
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await (await window.__h.getFile()).arrayBuffer()) }).promise;
      const flat = (l) => l.flatMap((o) => [o.title, ...flat(o.items)]);
      return flat(await doc.getOutline());
    });
    check("in the file, as pdf.js reads it", onDisk, want);

    console.log("5. after the save, the list can be edited again");
    await menu("Exhibits", "Delete, with the 2 under it");
    await page.keyboard.press("Control+z");
    check("deleted and undone", await names(), want);
    check("no page errors", errors, []);
  } finally {
    if (browser) await browser.close();
    if (srv) srv.stop();
  }
}
await run();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
