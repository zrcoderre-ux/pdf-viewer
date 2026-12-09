// Browser test for ✓ Use my text (viewer/text-reader.js: setFree,
// markOwnLines; columns.js `.own`): pressing it changes nothing on screen,
// away from the PDF or beside it; spaces typed into a line then move that
// line's text and no other, its size and its place down the page untouched;
// the lines typed in are remembered when the document is opened again;
// withdrawing it makes the page an ordinary one; pressing it turns ✎ Edit on;
// ☐ Checkbox shows in the toolbar on such a page and writes, ticks and clears
// a box; and the Flagged panel's list goes to each page on it.
//
// Run: node test-free-page.mjs   (from the repo root)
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
async function startServer() {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

// ── the key, as a real .xlsx ────────────────────────────────────────────────
// On disk the exports carry the FAKES; the key turns them back on screen.
// "Ashdale" is bound on its own, so a name typed as "Ashdale" is offered.
function buildKey(rows, pinned = []) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "free-page-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
head = ["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"]
ws.append(head)
for r in json.loads(sys.argv[2]): ws.append(r)
pinned = json.loads(sys.argv[3])
if pinned:
    p = wb.create_sheet("Pinned (never in text)")
    p.append(head)
    for r in pinned: p.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows), JSON.stringify(pinned)]);
  return fs.readFileSync(out);
}
const KEY_BYTES = buildKey([
  ["person", "Corwin Ashdale", "Tobias Wrenfield", "", "", "spreadsheet", 4],
]);

const CASE = "Case Free";
const A = [
  "====== Page 1 ======",
  " 1  DECLARATION OF TOBIAS WRENFIELD",
  " 2  Name                    Amount           Date",
  " 3  Tobias Wrenfield        $1,200           May 4",
  " 4  End.",
  "====== Page 2 ======",
  " 1  Name                    Amount           Date",
  " 2  Other                   $5               June 1",
].join("\n") + "\n";

// A form page with no margin numbers: beside its PDF each piece of a line is
// set where the PDF prints it — the correction ✓ Use my text lifts.
const C = [
  "====== Page 1 ======",
  "Name                    Amount           Date",
  "Tobias Wrenfield        $1,200           May 4",
  "Other                   $5               June 1",
].join("\n") + "\n";

// A pleading page whose PDF indents its paragraphs and carries no margin
// numbers in its text, and an export of it typed by hand and laid out badly:
// line 2's indent missing, line 6's number one space off its text and its
// indent missing, lines 10 to 12 a number too low (D_ROWS is what the PDF
// prints on each line, and where).
const D_ROWS = [
  ["COMPLAINT FOR DAMAGES", 72], ["1. Plaintiff is an individual residing in", 108], ["the County of Sample.", 72],
  ["2. Defendant is a corporation doing", 108], ["business in the County of Sample.", 72], ["3. Plaintiff applied for an apartment", 108],
  ["with Defendant in the spring.", 72], ["4. Defendant refused the application", 108], ["without giving a reason.", 72],
  ["5. Plaintiff then asked for the reason", 108], ["in writing.", 72], ["6. Defendant did not answer.", 108],
];
const D = [
  "====== Page 1 ======",
  " 1  COMPLAINT FOR DAMAGES",
  " 2  1. Plaintiff is an individual residing in",
  " 3  the County of Sample.",
  " 4        2. Defendant is a corporation doing",
  " 5  business in the County of Sample.",
  "6 3. Plaintiff applied for an apartment",
  " 7  with Defendant in the spring.",
  " 8        4. Defendant refused the application",
  " 9  without giving a reason.",
  "10",
  "11        5. Plaintiff then asked for the reason",
  "12  in writing.",
  "13        6. Defendant did not answer.",
].join("\n") + "\n";
// …and what it is to be once laid out as its PDF.
const D_LAID = [
  " 1  COMPLAINT FOR DAMAGES", " 2        1. Plaintiff is an individual residing in", " 3  the County of Sample.",
  " 4        2. Defendant is a corporation doing", " 5  business in the County of Sample.", " 6        3. Plaintiff applied for an apartment",
  " 7  with Defendant in the spring.", " 8        4. Defendant refused the application", " 9  without giving a reason.",
  "10        5. Plaintiff then asked for the reason", "11  in writing.", "12        6. Defendant did not answer.", "13",
];

// A complaint's cover page: the parties down the left, the causes of action
// down the right, set apart by spaces.
const E = [
  "====== Page 1 ======",
  " 1  QUILLON BRAKESMAN, an individual,        COMPLAINT FOR:",
  " 2  Plaintiff,                                1. Breach of contract",
  " 3       v.                                   2. Fraud",
  " 4  ORVELLE HOLDINGS, INC.,",
  " 5  Defendant.",
  " 6",
  " 7",
  " 8  Plaintiff alleges:",
].join("\n") + "\n";

// A second document, long enough that its last page is well off the screen.
const B = Array.from({ length: 6 }, (_, k) => `====== Page ${k + 1} ======\n` + Array.from({ length: 40 }, (_, j) => `Brief page ${k + 1}, line ${j + 1}.`).join("\n")).join("\n") + "\n";

let srv = null, browser = null;
async function openReader(page) {
  await page.evaluate((n) => window.__textReaderOpenDoc(n), "A Decl.txt");
  await page.waitForFunction(() => document.querySelectorAll("#pages .tpage .page-body").length > 0);
  await page.waitForTimeout(800);
}
async function newReader() {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const log = { errors: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) log.errors.push("console: " + m.text()); });
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(srv.base + "/viewer/text-reader.html");
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ CASE, A, B, C, D, E, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry(CASE, { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle(CASE, { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, "A Decl.txt", A);
    await put(text, "B Brief.txt", B);
    await put(text, "C Form.txt", C);
    await put(text, "D Plead.txt", D);
    await put(text, "E Cover.txt", E);
    window.__case = dir;
    await window.__textReaderAdoptFolder(dir);
  }, { CASE, A, B, C, D, E, keyBytes: Array.from(KEY_BYTES) });
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await openReader(page);
  await page.evaluate(() => document.getElementById("edit-toggle").click());
  await page.waitForTimeout(200);
  return { context, page, log, close: () => context.close() };
}
/** Everything a reader sees of page `i`: each line's place, size and face, and the page's height. */
const look = (page, i) => page.evaluate((i) => {
  const sec = document.querySelectorAll("#pages .tpage")[i];
  const box = sec.getBoundingClientRect();
  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    h: r1(box.height),
    lines: [...sec.querySelectorAll(".page-body > .line")].map((l) => {
      const r = l.getBoundingClientRect(), lt = l.querySelector(".lt"), cs = getComputedStyle(lt);
      return [l.textContent, r1(r.left - box.left), r1(r.top - box.top), r1(r.height), cs.fontSize, cs.fontFamily, lt.style.transform || ""];
    }),
  };
}, i);
/** The x of the first `what` on line `k` of page `i`. */
const xOf = (page, i, k, what) => page.evaluate(({ i, k, what }) => {
  const lt = document.querySelectorAll("#pages .tpage")[i].querySelectorAll(".page-body > .line")[k].querySelector(".lt");
  const w = document.createTreeWalker(lt, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) { const at = n.data.indexOf(what); if (at >= 0) { const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + 1); return r.getBoundingClientRect().left; } }
  return NaN;
}, { i, k, what });
/** The caret just before the first `what` on line `k` of page `i`. */
const caretBefore = (page, i, k, what) => page.evaluate(({ i, k, what }) => {
  const body = document.querySelectorAll("#pages .tpage")[i].querySelector(".page-body");
  const lt = body.querySelectorAll(":scope > .line")[k].querySelector(".lt");
  const w = document.createTreeWalker(lt, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) { const at = n.data.indexOf(what); if (at >= 0) { const r = document.createRange(); r.setStart(n, at); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); body.focus(); return true; } }
  return false;
}, { i, k, what });
const own = (page, i) => page.evaluate((i) => [...document.querySelectorAll("#pages .tpage")[i].querySelectorAll(".page-body > .line")].map((l) => l.classList.contains("own")), i);
const isFree = (page, i) => page.evaluate((i) => document.querySelectorAll("#pages .tpage")[i].querySelector(".page-body").classList.contains("free"), i);
const fixClick = (page, i) => page.evaluate((i) => document.querySelectorAll("#pages .tpage")[i].querySelector(".page-label .fix-page").click(), i);

async function run() {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  try {
    console.log("1. pressing ✎ Use my text changes nothing on screen");
    {
      const r = await newReader();
      const p = r.page;
      const before = [await look(p, 0), await look(p, 1)];
      await fixClick(p, 0);
      await p.waitForTimeout(900);
      check("the page is on the list", await isFree(p, 0), true);
      check("…and looks exactly as it did, line for line", await look(p, 0), before[0]);
      check("…and so does the page after it", await look(p, 1), before[1]);
      check("no line is the operator's yet", (await own(p, 0)).some(Boolean), false);
      console.log("2. spaces typed into a line move its text, and no other line");
      const amount = await xOf(p, 0, 1, "Amount");
      const was = await xOf(p, 0, 2, "$1,200");
      truthy("caret placed", await caretBefore(p, 0, 2, "$1,200"));
      await p.keyboard.type("    ", { delay: 20 });
      await p.waitForTimeout(1200);
      check("the line typed in is the operator's own, and only it", await own(p, 0), [false, false, true, false]);
      const now = await xOf(p, 0, 2, "$1,200");
      truthy(`its text moved right by the spaces typed (${was.toFixed(1)} → ${now.toFixed(1)})`, now - was > 8);
      check("the line above did not move", await xOf(p, 0, 1, "Amount"), amount);
      const after = await look(p, 0);
      check("…nor did the others, nor their size or face", after.lines.filter((_, k) => k !== 2), before[0].lines.filter((_, k) => k !== 2));
      check("the line keeps its size and face", after.lines[2].slice(4), before[0].lines[2].slice(4));
      console.log("3. withdrawn, the page is an ordinary one again");
      await fixClick(p, 0);
      await p.waitForTimeout(900);
      check("off the list", await isFree(p, 0), false);
      check("no line marked", (await own(p, 0)).some(Boolean), false);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("4. reopened, the page is still on the list and its own lines still its own; pressing it turns ✎ Edit on");
    {
      const r = await newReader();
      const p = r.page;
      await fixClick(p, 0);
      await p.waitForTimeout(300);
      await caretBefore(p, 0, 2, "$1,200");
      await p.keyboard.type("  ", { delay: 20 });
      await p.waitForTimeout(600);
      await p.keyboard.press("Control+s");
      await p.waitForTimeout(1500);
      await openReader(p);
      check("on the list on reopening", await isFree(p, 0), true);
      check("…the line typed in still the operator's own", await own(p, 0), [false, false, true, false]);
      truthy("reopened protected", await p.evaluate(() => !document.body.classList.contains("editing")));
      await fixClick(p, 1);
      await p.waitForTimeout(300);
      truthy("✎ Use my text turns ✎ Edit on", await p.evaluate(() => document.body.classList.contains("editing") && document.querySelectorAll("#pages .page-body")[1].isContentEditable));
      await fixClick(p, 1);
      await p.waitForTimeout(300);
      truthy("…and withdrawing it leaves ✎ Edit on", await p.evaluate(() => document.body.classList.contains("editing")));
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("5. beside its PDF: pressing it changes nothing; a line typed in moves alone");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate(async () => {
        const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.TimesRoman);
        const pages = [
          ["DECLARATION OF TOBIAS WRENFIELD", "Name                    Amount           Date", "Tobias Wrenfield        $1,200           May 4", "End."],
          ["Name                    Amount           Date", "Other                   $5               June 1"],
        ];
        for (const lines of pages) {
          const pg = pdf.addPage([612, 792]);
          lines.forEach((t, k) => {
            const y = 792 - (100 + k * 24);
            pg.drawText(String(k + 1), { x: 40, y, size: 12, font });
            pg.drawText(t, { x: 72, y, size: 12, font });
          });
        }
        const f = new File([await pdf.save()], "A Decl.pdf", { type: "application/pdf" });
        await window.__textReaderPickPdfs([f]);
      });
      const sbs = await p.$("#sbs-toggle");
      if (!(await sbs.evaluate((b) => document.body.classList.contains("sbs") || b.getAttribute("aria-pressed") === "true"))) await sbs.click();
      await p.waitForFunction(() => !!document.querySelector("#pages .tpage.matched"), null, { timeout: 15000 });
      await p.waitForTimeout(1500);
      const before = await look(p, 0);
      await fixClick(p, 0);
      await p.waitForTimeout(1500);
      check("on the grid, the page looks exactly as it did", await look(p, 0), before);
      const amount = await xOf(p, 0, 1, "Amount");
      const was = await xOf(p, 0, 2, "$1,200");
      await caretBefore(p, 0, 2, "$1,200");
      await p.keyboard.type("    ", { delay: 20 });
      await p.waitForTimeout(1500);
      const now = await xOf(p, 0, 2, "$1,200");
      truthy(`its text moved right by the spaces typed (${was.toFixed(1)} → ${now.toFixed(1)})`, now - was > 4);
      check("the line above did not move", await xOf(p, 0, 1, "Amount"), amount);
      const after = await look(p, 0);
      check("…its place down the page and its size are the PDF's still", after.lines[2].slice(2, 5), before.lines[2].slice(2, 5));
      check("…and the page is the PDF page's size", after.h, before.h);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("6. a form beside its PDF: an ordinary line's pieces stay where the PDF prints them; a line typed in on a ✓ Use my text page moves with its spaces");
    for (const fixed of [false, true]) {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "C Form.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("Amount"));
      await p.waitForTimeout(600);
      await p.evaluate(async () => {
        const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.Helvetica);
        const pg = pdf.addPage([612, 792]);
        [["Name", "Amount", "Date"], ["Tobias Wrenfield", "$1,200", "May 4"], ["Other", "$5", "June 1"]].forEach((row, k) => {
          const y = 792 - (100 + k * 20);
          row.forEach((t, j) => pg.drawText(t, { x: [72, 250, 420][j], y, size: 11, font }));
        });
        const f = new File([await pdf.save()], "C Form.pdf", { type: "application/pdf" });
        await window.__textReaderPickPdfs([f]);
      });
      const sbs = await p.$("#sbs-toggle");
      if (!(await sbs.evaluate((b) => document.body.classList.contains("sbs") || b.getAttribute("aria-pressed") === "true"))) await sbs.click();
      await p.waitForFunction(() => !!document.querySelector("#pages .tpage.matched .page-body.fixed"), null, { timeout: 15000 });
      await p.waitForTimeout(1500);
      if (fixed) {
        const before = await look(p, 0);
        await fixClick(p, 0);
        await p.waitForTimeout(1500);
        // The file is laid out as the PDF lays the form out (autoLayPage): the
        // pieces stand where they stood, and the file's columns are one column
        // each down the page, where the PDF's are.
        const after = await look(p, 0);
        check("✓ Use my text: every piece stands where it stood, at its size, in its face",
          { h: after.h, lines: after.lines.map((l) => l.slice(1)) }, { h: before.h, lines: before.lines.map((l) => l.slice(1)) });
        // (Read as the file has it — ⇄ Raw, the pseudonyms as written — not as shown.)
        await p.evaluate(() => document.querySelectorAll("#pages .tpage")[0].querySelector(".page-label .raw-page").click());
        await p.waitForTimeout(300);
        const disk = await p.evaluate(() => document.querySelectorAll("#pages .tpage")[0].querySelector(".raw-sheet .raw-text").textContent.split("\n").slice(1));
        await p.evaluate(() => document.querySelectorAll("#pages .tpage")[0].querySelector(".page-label .raw-page").click());
        await p.waitForTimeout(1200);
        const colsOf = (re) => [...new Set(disk.map((t) => t.search(re)).filter((c) => c > 0))];
        check("…and the file's second column is one column down the page", colsOf(/(?<=\s{3})\S/).length, 1);
      }
      const face = () => p.evaluate(() => { const lt = document.querySelectorAll("#pages .page-body > .line")[1].querySelector(".lt"); const cs = getComputedStyle(lt); return [cs.fontFamily, cs.fontSize]; });
      const faceWas = await face();
      const was = await xOf(p, 0, 1, "$1,200");
      const other = await xOf(p, 0, 2, "$5");
      await caretBefore(p, 0, 1, "$1,200");
      await p.keyboard.type("        ", { delay: 20 });
      await p.waitForTimeout(1500);
      const now = await xOf(p, 0, 1, "$1,200");
      if (fixed) check("✓ Use my text: the line typed in keeps the PDF's face and size", await face(), faceWas);
      if (fixed) truthy(`✓ Use my text: the piece moved right by the spaces typed (${was.toFixed(1)} → ${now.toFixed(1)})`, now - was > 8);
      else truthy(`ordinary page: the piece stays where the PDF prints it (${was.toFixed(1)} → ${now.toFixed(1)})`, Math.abs(now - was) < 1);
      check(`${fixed ? "✓ Use my text" : "ordinary page"}: the line below did not move`, await xOf(p, 0, 2, "$5"), other);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("8. typed into ⇄ Raw on a ✓ Use my text page laid on its PDF, side by side off: the page is the typing back as text");
    for (const beside of [false, true]) {
      const r = await newReader();
      const p = r.page;
      await p.evaluate(async () => {
        const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.TimesRoman);
        for (const lines of [["DECLARATION OF TOBIAS WRENFIELD", "Name                    Amount           Date", "Tobias Wrenfield        $1,200           May 4", "End."], ["Name                    Amount           Date", "Other                   $5               June 1"]]) {
          const pg = pdf.addPage([612, 792]);
          lines.forEach((t, k) => { const y = 792 - (100 + k * 24); pg.drawText(String(k + 1), { x: 40, y, size: 12, font }); pg.drawText(t, { x: 72, y, size: 12, font }); });
        }
        await window.__textReaderPickPdfs([new File([await pdf.save()], "A Decl.pdf", { type: "application/pdf" })]);
      });
      const sbs = await p.$("#sbs-toggle");
      const on = await sbs.evaluate((b) => b.getAttribute("aria-pressed") === "true");
      if (on !== beside) await sbs.click();
      await p.waitForFunction(() => !!document.querySelector("#pages .tpage.matched"), null, { timeout: 15000 });
      await p.waitForTimeout(1200);
      await fixClick(p, 0);
      await p.waitForTimeout(900);
      await p.evaluate(() => document.querySelectorAll("#pages .tpage")[0].querySelector(".page-label .raw-page").click());
      await p.waitForTimeout(300);
      const placed = await p.evaluate(() => {
        const pre = document.querySelectorAll("#pages .tpage")[0].querySelector(".raw-sheet .raw-text");
        if (!pre || !pre.isContentEditable) return false;
        pre.focus();
        const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const k = n.data.indexOf("End.");
          if (k >= 0) { const rg = document.createRange(); rg.setStart(n, k + 4); rg.collapse(true); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); return true; }
        }
        return false;
      });
      truthy(`side by side ${beside ? "on" : "off"}: caret placed in the raw sheet`, placed);
      await p.keyboard.type(" Signed.", { delay: 10 });
      await p.waitForTimeout(100);
      await p.evaluate(() => document.querySelectorAll("#pages .tpage")[0].querySelector(".page-label .raw-page").click());
      await p.waitForTimeout(1000);
      const text = await p.evaluate(() => [...document.querySelectorAll("#pages .tpage")[0].querySelectorAll(".page-body > .line")].map((l) => (l.querySelector(".lt") || l).textContent).join("\n"));
      truthy(`side by side ${beside ? "on" : "off"}: back as text, the page is what was typed (${JSON.stringify(text.split("\n").pop())})`, /End\. Signed\.$/.test(text));
      await p.evaluate(() => document.querySelectorAll("#pages .tpage")[0].querySelector(".page-label .raw-page").click());
      await p.waitForTimeout(300);
      truthy(`side by side ${beside ? "on" : "off"}: …and ⇄ Raw again shows it`, await p.evaluate(() => /End\. Signed\./.test(document.querySelectorAll("#pages .tpage")[0].querySelector(".raw-sheet .raw-text").textContent)));
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("9. a ✓ Use my text pleading laid on its PDF: its file laid out as the PDF lays it out, and a line typed by hand stays as typed");
    for (const beside of [false, true]) {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "D Plead.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("COMPLAINT"));
      await p.waitForTimeout(600);
      await p.evaluate(async (rows) => {
        const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.TimesRoman);
        const pg = pdf.addPage([612, 792]);
        rows.forEach(([t, x], k) => pg.drawText(t, { x, y: 792 - (100 + k * 24), size: 12, font }));
        await window.__textReaderPickPdfs([new File([await pdf.save()], "D Plead.pdf", { type: "application/pdf" })]);
      }, D_ROWS);
      const sbs = await p.$("#sbs-toggle");
      if ((await sbs.evaluate((b) => b.getAttribute("aria-pressed") === "true")) !== beside) await sbs.click();
      await p.waitForFunction(() => !!document.querySelector("#pages .tpage.matched .page-body.fixed"), null, { timeout: 15000 });
      await p.waitForTimeout(1200);
      const raw = async () => {
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(300);
        const lines = await p.evaluate(() => document.querySelector("#pages .tpage .raw-sheet .raw-text").textContent.split("\n").slice(1));
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(1500);
        return lines;
      };
      const side = `side by side ${beside ? "on" : "off"}`;
      // (Opened, its one-space margin number is read as the margin's, as the
      // numbers OCR missed are put back: restoreMarginNumbers.)
      const typedIn = D.split("\n").slice(1, -1);
      typedIn[5] = " 6  3. Plaintiff applied for an apartment";
      check(`${side}: before ✓ Use my text the file is as typed, its one-space number read as line 6`, await raw(), typedIn);
      await fixClick(p, 0);
      await p.waitForTimeout(2000);
      check(`${side}: pressed, the file is laid out as its PDF — numbers, each line on its number, indents`, await raw(), D_LAID);
      truthy(`${side}: …as an edit to save`, await p.evaluate(() => /unsaved|Save/.test(document.getElementById("st-dirty").textContent)));
      // A line's indent taken out by hand, in ⇄ Raw: it stays out.
      await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
      await p.waitForTimeout(300);
      const placed = await p.evaluate(() => {
        const pre = document.querySelector("#pages .tpage .raw-sheet .raw-text");
        pre.focus();
        const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const k = n.data.indexOf(" 4        2. Defendant");
          if (k >= 0) { const rg = document.createRange(); rg.setStart(n, k + 4); rg.setEnd(n, k + 10); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); return true; }
        }
        return false;
      });
      if (placed) await p.keyboard.press("Delete");
      await p.waitForTimeout(100);
      await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
      await p.waitForTimeout(2000);
      const want = D_LAID.slice();
      want[3] = " 4  2. Defendant is a corporation doing";
      check(`${side}: an indent taken out by hand stays out, the rest still laid out`, placed && await raw(), want);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("10. a column box on a ✓ Use my text cover page: the causes of action typed in without moving the parties");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "E Cover.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("COMPLAINT"));
      await p.waitForTimeout(600);
      await fixClick(p, 0);
      await p.waitForTimeout(600);
      const raw = async () => {
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(250);
        const lines = await p.evaluate(() => document.querySelector("#pages .tpage .raw-sheet .raw-text").textContent.split("\n").slice(1));
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(400);
        return lines;
      };
      // Lines 1 to 5 selected, from where COMPLAINT FOR begins.
      const selected = await p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        const ls = body.querySelectorAll(":scope > .line");
        const find = (lt, what) => { const w = document.createTreeWalker(lt, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const k = n.data.indexOf(what); if (k >= 0) return [n, k]; } return null; };
        const a = find(ls[0].querySelector(".lt"), "COMPLAINT"), b = find(ls[4].querySelector(".lt"), "Defendant.");
        if (!a || !b) return false;
        const rg = document.createRange(); rg.setStart(a[0], a[1]); rg.setEnd(b[0], b[1] + 10);
        body.focus(); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); return true;
      });
      truthy("lines 1 to 5 selected", selected);
      // Where each margin number stands on the page: a box's rules are drawn on
      // the seams between rows, and no number moves for them (slotLines, "A
      // rule is no row").
      const numberTops = () => p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        const top = body.getBoundingClientRect().top;
        return [...body.querySelectorAll(":scope > .line > .gutter .gn")].map((g) => g.textContent.trim() + "@" + Math.round(g.getBoundingClientRect().top - top));
      });
      const unboxed = await numberTops();
      await p.click("#colbox-btn");
      await p.waitForTimeout(600);
      check("…and making the box moves no margin number", await numberTops(), unboxed);
      const boxed = await raw();
      check("the lines made a box: a rule over and under, the parties in the left column, the causes of action in the right", boxed.slice(0, 7).map((l) => { const k = l.search(/[│┌└]/); return l.slice(0, k) + l.slice(k).replace(/ +│/g, " │").replace(/│ +/g, "│ ").replace(/─+/g, "─"); }), [
        "┌─┬─┐",
        " 1  │ QUILLON BRAKESMAN, an individual, │ COMPLAINT FOR: │",
        " 2  │ Plaintiff, │ 1. Breach of contract │",
        " 3  │ v. │ 2. Fraud │",
        " 4  │ ORVELLE HOLDINGS, INC., │ │",
        " 5  │ Defendant. │ │",
        "└─┴─┘",
      ].map((l) => (l.startsWith("┌") || l.startsWith("└") ? "    " + l : l)));
      const ruled = await p.evaluate(() => document.querySelectorAll("#pages .tpage .page-body > .line.rl").length);
      truthy(`…drawn as a ruled box (${ruled} rows)`, ruled >= 5);
      // Typed at the end of "1. Breach of contract": the words that outgrow
      // the column wrap onto its next rows; 2. Fraud moves down whole; the
      // left column does not move.
      await p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) { const k = n.data.indexOf("of contract"); if (k >= 0) { const rg = document.createRange(); rg.setStart(n, k + 11); rg.collapse(true); body.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); return; } }
      });
      await p.keyboard.type(" and of the covenant of good faith", { delay: 15 });
      await p.waitForTimeout(800);
      check("…typing that wraps down a column moves no margin number either", await numberTops(), unboxed);
      const typed = await raw();
      const right = (l) => { const b = [...l].map((c, k) => (c === "│" ? k : -1)).filter((k) => k >= 0); return b.length >= 3 ? l.slice(b[1] + 1, b[2]).trim() : null; };
      const left = (l) => { const b = [...l].map((c, k) => (c === "│" ? k : -1)).filter((k) => k >= 0); return b.length >= 3 ? l.slice(b[0] + 1, b[1]).trim() : null; };
      const rows = typed.filter((l) => l.split("│").length >= 4);
      check("typed in the right column: its text wraps down the column, 2. Fraud whole on a row of its own", rows.map(right).filter(Boolean).join(" | "),
        "COMPLAINT FOR: | 1. Breach of contract | and of the covenant | of good faith | 2. Fraud");
      check("…the left column as it was", rows.map(left).filter(Boolean), ["QUILLON BRAKESMAN, an individual,", "Plaintiff,", "v.", "ORVELLE HOLDINGS, INC.,", "Defendant."]);
      check("…every rule straight: each row's │ where the box's top rule puts its joints", [...new Set(typed.filter((l) => /[│┌└]/.test(l)).map((l) => [...l].map((c, k) => ("│┌┐┬└┘┴".includes(c) ? k : -1)).filter((k) => k >= 0).join(",")))].length, 1);
      check("…and line 8 still line 8", typed.find((l) => l.includes("Plaintiff alleges")).slice(0, 4), " 8  ");
      // Enter at the head of 2. Fraud: a row of its own, a blank row above it,
      // in that column only; Backspace there joins it back.
      await p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) { const k = n.data.indexOf("2. Fraud"); if (k >= 0) { const rg = document.createRange(); rg.setStart(n, k); rg.collapse(true); body.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); return; } }
      });
      await p.keyboard.press("Enter");
      await p.waitForTimeout(500);
      const entered = (await raw()).filter((l) => l.split("│").length >= 4);
      check("Enter in a cell: the column alone moves down a row", [entered.map(right).join(" | "), entered.map(left).filter(Boolean).length],
        ["COMPLAINT FOR: | 1. Breach of contract | and of the covenant | of good faith |  | 2. Fraud", 5]);
      await p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) { const k = n.data.indexOf("2. Fraud"); if (k >= 0) { const rg = document.createRange(); rg.setStart(n, k); rg.collapse(true); body.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(rg); return; } }
      });
      await p.keyboard.press("Backspace");
      await p.waitForTimeout(500);
      const back = (await raw()).filter((l) => l.split("│").length >= 4);
      check("Backspace at the head of a cell: joined to the cell above in its column, never across the box", back.map(right).join(" | "),
        "COMPLAINT FOR: | 1. Breach of contract | and of the covenant | of good faith | 2. Fraud | ");
      // The divider dragged five characters left: every rule of the box moves
      // with it, straight down the box, and the left column's text that no
      // longer fits wraps down its column.
      const joints = (ls) => ls.filter((l) => /^ *┌/.test(l)).map((l) => [...l].map((c, k) => ("┌┬┐".includes(c) ? k : -1)).filter((k) => k >= 0))[0];
      const before = await raw();
      const was = joints(before);
      const grab = await p.evaluate(() => {
        const row = [...document.querySelectorAll("#pages .tpage .page-body > .line.rl")].find((l) => l.textContent.includes("Plaintiff,"));
        const bars = row.querySelectorAll(".rb");
        const a = bars[1].getBoundingClientRect(), z = bars[bars.length - 1].getBoundingClientRect(), o = bars[0].getBoundingClientRect();
        return { x: a.left + a.width / 2 + 3, y: a.top + a.height / 2, unit: (z.left - o.left) }; // a few pixels off the hairline, as a hand lands
      });
      const unit = grab.unit / (was[2] - was[0]);
      await p.mouse.move(grab.x, grab.y);
      await p.mouse.down();
      await p.mouse.move(grab.x - 2.5 * unit, grab.y, { steps: 3 });
      await p.mouse.move(grab.x - 5 * unit, grab.y, { steps: 3 });
      await p.mouse.up();
      await p.waitForTimeout(600);
      const after = await raw();
      check("the divider dragged five characters left: the box's rule moved five columns", joints(after), [was[0], was[1] - 5, was[2]]);
      check("…every row's rules straight under it", [...new Set(after.filter((l) => /[│┌└]/.test(l)).map((l) => [...l].map((c, k) => ("│┌┐┬└┘┴".includes(c) ? k : -1)).filter((k) => k >= 0).join(",")))].length, 1);
      check("…the left column's text all there, wrapped where it no longer fits", after.filter((l) => l.split("│").length >= 4).map(left).filter(Boolean).join(" "), "QUILLON BRAKESMAN, an individual, Plaintiff, v. ORVELLE HOLDINGS, INC., Defendant.");
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(400);
      check("…and Ctrl+Z puts the divider back", joints(await raw()), was);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("11. ☐ Checkbox in the toolbar on a ✓ Use my text page: a box written at the caret, ticked and cleared");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "E Cover.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("COMPLAINT"));
      await p.waitForTimeout(600);
      const shown = () => p.evaluate(() => !document.getElementById("checkbox-btn").hidden);
      const fileLine = () => p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        return [...body.querySelectorAll(":scope > .line")][7].textContent;
      });
      truthy("caret placed on an ordinary page", await caretBefore(p, 0, 7, "Plaintiff"));
      await p.waitForTimeout(100);
      check("…and the button is not in the toolbar", await shown(), false);
      await fixClick(p, 0);
      await p.waitForTimeout(600);
      await caretBefore(p, 0, 7, "Plaintiff");
      await p.waitForTimeout(100);
      check("on a ✓ Use my text page it is", await shown(), true);
      await p.click("#checkbox-btn");
      await p.waitForTimeout(400);
      check("pressed: an empty box written at the caret, a space after it", await fileLine(), " 8  [   ] Plaintiff alleges:");
      await p.keyboard.type("A", { delay: 20 });
      await p.waitForTimeout(300);
      check("…the caret after it", await fileLine(), " 8  [   ] APlaintiff alleges:");
      await p.keyboard.press("Backspace");
      await p.waitForTimeout(300);
      await caretBefore(p, 0, 7, "[");
      await p.click("#checkbox-btn");
      await p.waitForTimeout(400);
      check("pressed on the box: ticked, the line's width the same", await fileLine(), " 8  [ X ] Plaintiff alleges:");
      await p.evaluate(() => document.getElementById("edit-toggle").click());
      await p.waitForTimeout(400);
      check("with ✎ Edit off it is drawn as a ticked box", await p.evaluate(() => document.querySelectorAll('#pages .page-body .cb[data-cb="x"]').length), 1);
      await caretBefore(p, 0, 7, "[");
      await p.click("#checkbox-btn");
      await p.waitForTimeout(400);
      check("pressed again (it turns ✎ Edit back on): cleared", await fileLine(), " 8  [   ] Plaintiff alleges:");
      truthy("…and ✎ Edit is on", await p.evaluate(() => document.body.classList.contains("editing")));
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(400);
      check("Ctrl+Z ticks it again", await fileLine(), " 8  [ X ] Plaintiff alleges:");
      await fixClick(p, 0);
      await p.waitForTimeout(600);
      check("withdrawn, the page takes the button off the toolbar", await shown(), false);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("12. │ Line and ─ Line on a ✓ Use my text page: lines drawn into the file make three columns, ruled across, only the lines drawn");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "E Cover.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("COMPLAINT"));
      await p.waitForTimeout(600);
      const shown = () => p.evaluate(() => !document.getElementById("vline-btn").hidden && !document.getElementById("hline-btn").hidden);
      await caretBefore(p, 0, 7, "Plaintiff");
      await p.waitForTimeout(100);
      check("on an ordinary page neither button is in the toolbar", await p.evaluate(() => document.getElementById("vline-btn").hidden && document.getElementById("hline-btn").hidden), true);
      await fixClick(p, 0);
      await p.waitForTimeout(600);
      await caretBefore(p, 0, 7, "Plaintiff");
      await p.waitForTimeout(100);
      check("on a ✓ Use my text page both are", await shown(), true);
      const raw = async () => {
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(250);
        const lines = await p.evaluate(() => document.querySelector("#pages .tpage .raw-sheet .raw-text").textContent.split("\n").slice(1));
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(400);
        return lines;
      };
      // Where a word stands on screen: its first character's left, its line's middle.
      const wordAt = (what) => p.evaluate((what) => {
        const body = document.querySelector("#pages .tpage .page-body");
        const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const k = n.data.indexOf(what);
          if (k < 0) continue;
          const rg = document.createRange(); rg.setStart(n, k); rg.setEnd(n, k + 1);
          const b = rg.getBoundingClientRect();
          return { x: b.left, y: b.top + b.height / 2 };
        }
        return null;
      }, what);
      const drag = async (a, b) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 }); await p.mouse.move(b.x, b.y, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(600); };
      // A row of a line drawn alone: no │ at its sides, its first cell past the margin number.
      const cells = (l) => l.split("│").map((x, q) => (q ? x : x.replace(/^(?: ?\d{1,2} {2}| {4})/, "")).trim());
      // A vertical line down lines 1 to 5, just left of COMPLAINT FOR.
      await p.click("#vline-btn");
      check("pressed, │ Line is lit", await p.evaluate(() => document.getElementById("vline-btn").getAttribute("aria-pressed")), "true");
      const c1 = await wordAt("COMPLAINT"), d1 = await wordAt("Defendant.");
      await drag({ x: c1.x - 4, y: c1.y }, { x: c1.x - 4, y: d1.y });
      const one = await raw();
      check("a vertical line down lines of text: the line alone, two columns of them", one.filter((l) => l.includes("│")).map(cells).slice(0, 3),
        [["QUILLON BRAKESMAN, an individual,", "COMPLAINT FOR:"], ["Plaintiff,", "1. Breach of contract"], ["v.", "2. Fraud"]]);
      // A second, down the box just left of "of contract": a third column (its
      // last column open at the right, so nothing in it wraps).
      const c2 = await wordAt("of contract");
      const foot = await wordAt("Defendant.");
      await drag({ x: c2.x - 3, y: c2.y }, { x: c2.x - 3, y: foot.y });
      check("…no rule across and no sides drawn", [one.some((l) => /[─┌┐└┘├┤┬┴┼]/.test(l)), one.filter((l) => l.includes("│")).every((l) => (l.match(/│/g) || []).length === 1)], [false, true]);
      const two = await raw();
      check("a second vertical line through the box: a third column, every row split there", two.filter((l) => l.includes("│")).map(cells).slice(0, 3),
        [["QUILLON BRAKESMAN, an individual,", "COMPLAINT", "FOR:"], ["Plaintiff,", "1. Breach", "of contract"], ["v.", "2. Fraud", ""]]);
      const straight = (ls) => [...new Set(ls.filter((l) => /[│┌└├]/.test(l)).map((l) => [...l].map((c, k) => ("│┌┐┬└┘┴├┤┼".includes(c) ? k : -1)).filter((k) => k >= 0).join(",")))];
      check("…every rule of it straight: two lines, top to foot", [straight(two).length, straight(two)[0].split(",").length], [1, 2]);
      truthy("…drawn ruled", (await p.evaluate(() => document.querySelectorAll("#pages .tpage .page-body > .line.rl").length)) >= 5);
      // ─ Line between the rows of lines 2 and 3.
      await p.click("#hline-btn");
      check("─ Line takes over from │ Line", await p.evaluate(() => [document.getElementById("vline-btn").getAttribute("aria-pressed"), document.getElementById("hline-btn").getAttribute("aria-pressed")]), ["false", "true"]);
      const v = await wordAt("v."), pl = await wordAt("Plaintiff,");
      const gapY = (pl.y + v.y) / 2;
      await drag({ x: pl.x, y: gapY }, { x: pl.x + 200, y: gapY });
      const three = await raw();
      const k2 = three.findIndex((l) => l.includes("Plaintiff,"));
      check("a horizontal line between two rows: a rule across the box there, joining its columns", [/^ *─+┼─+┼─+$/.test(three[k2 + 1]), three[k2 + 2].includes("v.")], [true, true]);
      check("…the box's rules still straight", straight(three).length, 1);
      // Enter at "of": its column moves down within its own row, never past the rule.
      await caretBefore(p, 0, k2, "of");
      await p.keyboard.press("Escape");
      await p.keyboard.press("Enter");
      await p.waitForTimeout(500);
      const four = await raw();
      const rule = four.findIndex((l) => /┼/.test(l));
      check("Enter above the drawn rule: the column moves down a row above it, the row under it as it was", [cells(four[rule - 1]), cells(four[rule + 1])], [["", "", "of contract"], ["v.", "2. Fraud", ""]]);
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(400);
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(400);
      check("Ctrl+Z twice takes back the Enter and the horizontal line", (await raw()).join("\n"), two.join("\n"));
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("12b. the end of a line drawn alone dragged: longer, shorter, from the foot and from the top");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "E Cover.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("COMPLAINT"));
      await p.waitForTimeout(600);
      await fixClick(p, 0);
      await p.waitForTimeout(600);
      await caretBefore(p, 0, 0, "QUILLON");
      await p.waitForTimeout(100);
      const raw = async () => {
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(250);
        const lines = await p.evaluate(() => document.querySelector("#pages .tpage .raw-sheet .raw-text").textContent.split("\n").slice(1));
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(400);
        return lines;
      };
      const wordAt = (what) => p.evaluate((what) => {
        const body = document.querySelector("#pages .tpage .page-body");
        const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const k = n.data.indexOf(what);
          if (k < 0) continue;
          const rg = document.createRange(); rg.setStart(n, k); rg.setEnd(n, k + 1);
          const b = rg.getBoundingClientRect();
          return { x: b.left, y: b.top + b.height / 2 };
        }
        return null;
      }, what);
      const drag = async (a, b) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 }); await p.mouse.move(b.x, b.y, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(500); };
      // Where the │ of line `k` (0-based) stands: its lower or upper half.
      const barAt = (k, low) => p.evaluate(({ k, low }) => {
        const line = document.querySelectorAll("#pages .tpage .page-body > .line")[k];
        const b = line.querySelector(".rb").getBoundingClientRect(), r = line.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: low ? r.bottom - 3 : r.top + 3 };
      }, { k, low });
      const lineY = (k) => p.evaluate((k) => { const r = document.querySelectorAll("#pages .tpage .page-body > .line")[k].getBoundingClientRect(); return r.top + r.height / 2; }, k);
      const barred = (ls) => ls.map((l, k) => (l.includes("│") ? k : -1)).filter((k) => k >= 0);
      const straight = (ls) => new Set(ls.filter((l) => l.includes("│")).map((l) => l.indexOf("│"))).size;
      // A line down lines 1 and 2, then │ Line off.
      await p.click("#vline-btn");
      const c1 = await wordAt("COMPLAINT"), c2 = await wordAt("1. Breach");
      await drag({ x: c1.x - 4, y: c1.y }, { x: c1.x - 4, y: c2.y });
      await p.click("#vline-btn");
      check("a line down two lines", barred(await raw()), [0, 1]);
      // Its foot dragged down to line 5.
      const f = await barAt(1, true);
      await drag(f, { x: f.x, y: await lineY(4) });
      const longer = await raw();
      check("the foot dragged down: the line runs to there, straight, each line cut at it", [barred(longer), straight(longer), longer[2].split("│").map((x, q) => (q ? x : x.slice(4)).trim()), longer[4].split("│")[0].trim()],
        [[0, 1, 2, 3, 4], 1, ["v.", "2. Fraud"], "5   Defendant."]);
      check("…the margin numbers kept", longer.slice(0, 5).map((l) => l.slice(0, 4)), [" 1  ", " 2  ", " 3  ", " 4  ", " 5  "]);
      // …and back up to line 3.
      const f2 = await barAt(4, true);
      await drag(f2, { x: f2.x, y: await lineY(2) });
      const shorter = await raw();
      check("the foot dragged up: the rows let go are lines of text again", [barred(shorter), shorter[3], shorter[4]], [[0, 1, 2], " 4  ORVELLE HOLDINGS, INC.,", " 5  Defendant."]);
      // Ctrl+Z: the longer line; its top dragged down a line.
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(400);
      check("Ctrl+Z takes the drag back", (await raw()).join("\n"), longer.join("\n"));
      const t = await barAt(0, false);
      await drag(t, { x: t.x, y: await lineY(1) });
      check("the top dragged down: shorter from the top", barred(await raw()), [1, 2, 3, 4]);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("13. ▦ Table on a ✓ Use my text page: rows × columns off the grid, typed in, Tab from cell to cell");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "E Cover.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 1 && document.querySelector("#pages .page-body").textContent.includes("COMPLAINT"));
      await p.waitForTimeout(600);
      await fixClick(p, 0);
      await p.waitForTimeout(600);
      const raw = async () => {
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(250);
        const lines = await p.evaluate(() => document.querySelector("#pages .tpage .raw-sheet .raw-text").textContent.split("\n").slice(1));
        await p.evaluate(() => document.querySelector("#pages .tpage .page-label .raw-page").click());
        await p.waitForTimeout(400);
        return lines;
      };
      const cells = (l) => { const b = [...l].map((c, k) => (c === "│" ? k : -1)).filter((k) => k >= 0); return b.slice(0, -1).map((x, j) => l.slice(x + 1, b[j + 1]).trim()); };
      // The caret on line 6, blank.
      await p.evaluate(() => {
        const body = document.querySelector("#pages .tpage .page-body");
        const lt = body.querySelectorAll(":scope > .line")[5].querySelector(".lt");
        const rg = document.createRange(); rg.selectNodeContents(lt); rg.collapse(false);
        body.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(rg);
      });
      await p.waitForTimeout(150);
      check("the button is in the toolbar", await p.evaluate(() => !document.getElementById("table-btn").hidden), true);
      await p.click("#table-btn");
      check("pressed: the grid opens", await p.evaluate(() => !document.getElementById("table-pick").hidden), true);
      const cellBox = (rr, cc) => p.evaluate(({ rr, cc }) => { const b = document.querySelector(`#table-pick .table-pick-grid > span[data-r="${rr}"][data-c="${cc}"]`).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, { rr, cc });
      const pick = await cellBox(1, 2);
      await p.mouse.move(pick.x, pick.y, { steps: 3 });
      check("…the pointer over it names the table", await p.evaluate(() => document.querySelector("#table-pick .table-pick-size").textContent), "2 × 3 table");
      await p.mouse.click(pick.x, pick.y);
      await p.waitForTimeout(600);
      check("…clicked: the grid closes", await p.evaluate(() => document.getElementById("table-pick").hidden), true);
      const made = await raw();
      check("a 2 × 3 table put in on lines 6 and 7, a rule over, between and under", made.slice(5, 10).map((l) => l.slice(0, 5)), ["    ┌", " 6  │", "    ├", " 7  │", "    └"]);
      check("…line 8 still line 8", made.find((l) => l.includes("Plaintiff alleges")).slice(0, 4), " 8  ");
      // ⇄ Raw took the caret: back into the first cell with a click.
      const first = await p.evaluate(() => { const c = document.querySelectorAll("#pages .tpage .page-body > .line")[6].querySelector(".rc"); const b = c.getBoundingClientRect(); return { x: b.left + 8, y: b.top + b.height / 2 }; });
      await p.mouse.click(first.x, first.y);
      await p.waitForTimeout(150);
      await p.keyboard.type("Exhibit", { delay: 15 });
      await p.keyboard.press("Tab");
      await p.keyboard.type("Objection", { delay: 15 });
      await p.keyboard.press("Tab");
      await p.keyboard.type("Ruling", { delay: 15 });
      await p.keyboard.press("Tab");
      await p.keyboard.type("A", { delay: 15 });
      await p.keyboard.press("Shift+Tab");
      await p.keyboard.type(" here", { delay: 15 });
      await p.waitForTimeout(500);
      const typed = await raw();
      check("typed with Tab between: a cell each, Tab at a row's end to the next row, Shift+Tab back to the row above's last", [cells(typed[6]), cells(typed[8])], [["Exhibit", "Objection", "Ruling here"], ["A", "", ""]]);
      // From the "A" cell to the last, then Tab: a row added.
      const aCell = await p.evaluate(() => { const c = document.querySelectorAll("#pages .tpage .page-body > .line")[8].querySelector(".rc"); const b = c.getBoundingClientRect(); return { x: b.left + 8, y: b.top + b.height / 2 }; });
      await p.mouse.click(aCell.x, aCell.y);
      await p.waitForTimeout(150);
      await p.keyboard.press("Tab");
      await p.keyboard.press("Tab");
      await p.keyboard.press("Tab");
      await p.keyboard.type("B", { delay: 15 });
      await p.waitForTimeout(500);
      const grown = await raw();
      check("Tab in the last cell: a row added under it, ruled off, the caret in its first cell", [grown[9].slice(0, 5), cells(grown[10]), grown[11].slice(0, 5)], ["    ├", ["B", "", ""], "    └"]);
      const straight = (ls) => new Set(ls.filter((l) => /[│┌└├]/.test(l)).map((l) => [...l].map((c, k) => ("│┌┐┬├┤┼└┘┴".includes(c) ? k : -1)).filter((k) => k >= 0).join(","))).size;
      check("…every rule straight", straight(grown), 1);
      check("Tab on an ordinary line still indents", await (async () => { await caretBefore(p, 0, grown.findIndex((l) => l.includes("Plaintiff alleges")), "Plaintiff"); await p.keyboard.press("Tab"); await p.waitForTimeout(300); return (await raw()).find((l) => l.includes("Plaintiff alleges")).includes("    Plaintiff"); })(), true);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("7. the Flagged panel's list goes to each ✓ Use my text page, in whichever document it is");
    {
      const r = await newReader();
      const p = r.page;
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "B Brief.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 6);
      await p.waitForTimeout(600);
      await fixClick(p, 4);
      await p.waitForTimeout(300);
      await p.evaluate((n) => window.__textReaderOpenDoc(n), "A Decl.txt");
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 2);
      await p.waitForTimeout(600);
      check("the list names the page", await p.evaluate(() => [...document.querySelectorAll("#text-fixed-list li")].map((li) => li.textContent)), ["B Brief — page 5"]);
      await p.evaluate(() => document.querySelector("#text-fixed-list li").click());
      await p.waitForFunction(() => document.querySelectorAll("#pages .tpage").length === 6, null, { timeout: 8000 });
      await p.waitForTimeout(1200);
      const at = await p.evaluate(() => {
        const stage = document.getElementById("stage");
        const box = stage.getBoundingClientRect();
        const r = document.querySelectorAll("#pages .tpage")[4].getBoundingClientRect();
        return { top: Math.round(r.top - box.top), h: Math.round(box.height) };
      });
      truthy(`the document opened at page 5, its head in view (top ${at.top} of ${at.h})`, at.top >= -2 && at.top < at.h / 2);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
  } finally {
    await browser.close();
    srv.stop();
  }
  console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
  process.exit(fails ? 1 : 0);
}
await run();
