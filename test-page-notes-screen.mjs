// Browser test for the text reader's 📌 Notes (viewer/text-reader.js "PAGE
// NOTES", viewer/page-notes.js). The owner (2026-12-13), of "Notes pinned to
// pages. Margin notes in PDF+ that stay with the case folder and collect
// into one list per case": "do the rest".
//
//   1. a case folder shows 📌 Notes, and a page's own 📌; no file is written
//      for looking;
//   2. a note is pinned to the page being read, kept in Page Notes.json in
//      the case folder, in the pseudonyms, and shown in the real names;
//   3. the list holds every note of the case, in the folder's order, and a
//      row goes to its page, in another document too; Copy list;
//   4. PDF mode: the same note on the PDF's page, a note pinned there shown
//      on the text's page, and a row going to the PDF's page;
//   5. the notes are there when the folder is opened again; a note Home asks
//      for (localStorage) is shown; removing the last takes the count off;
//      the Text Files folder opened alone has no button.
//
// Run: node test-page-notes-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3
// with openpyxl (the key) and a free port in 8130-8199; exits 0 with SKIP
// where any is missing. Every word is invented. With NOTES_SHOT=<path> it
// saves a picture of the list there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
function skip(why) { console.log(`SKIP: ${why}`); process.exit(0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
if (!fs.existsSync(CHROME)) skip("Chromium is not installed at " + CHROME);
try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); } catch { skip("python3 with openpyxl is not available"); }
const { chromium } = await import(PW);

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const portFree = (port) => new Promise((resolve) => { const s = net.createServer(); s.once("error", () => resolve(false)); s.once("listening", () => s.close(() => resolve(true))); s.listen(port, "127.0.0.1"); });
let port = 0;
for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8130-8199");
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

// On disk the exports carry the FAKE (Quistrell); the key turns it back on
// screen (Marchetti).
function buildKeyXlsx(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "page-notes-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
rows = json.loads(sys.argv[2])
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in rows: ws.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows)]);
  return fs.readFileSync(out);
}
const KEY_BYTES = buildKeyXlsx([
  ["person", "Orlena Marchetti", "Orlena Quistrell", "", "", "spreadsheet", 6],
  ["person-token", "Marchetti", "Quistrell", "", "", "spreadsheet", 6],
]);
const exportOf = (n, what) => Array.from({ length: n }, (_, k) => `====== Page ${k + 1} ======\n` + Array.from({ length: 40 }, (_, j) => `Page ${k + 1} of the ${what}, line ${j + 1}${j === 3 ? ", signed by Orlena Quistrell" : ""}.`).join("\n")).join("\n") + "\n";
const CASE = "Case Page Notes Screen";
const A = "A Motion.txt", B = "B Quistrell Declaration.txt";

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.NOTES_SHOT ? 2 : 1 })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.addInitScript(() => {
    window.__copied = [];
    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } }); } catch { /* the page's own */ }
  });
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ CASE, A, B, a, b, keyBytes }) => {
    const { PDFDocument, StandardFonts } = await import(new URL("vendor/pdf-lib/pdf-lib.esm.min.js", location.href).href);
    const make = async (n, label) => {
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.TimesRoman);
      for (let k = 1; k <= n; k++) pdf.addPage([612, 792]).drawText(`${label} page ${k}`, { x: 72, y: 700, size: 14, font });
      return pdf.save();
    };
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry(CASE, { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle(CASE, { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    await put(dir, A.replace(/\.txt$/, ".pdf"), await make(4, "Motion"));
    await put(dir, B.replace(/\.txt$/, ".pdf"), await make(3, "Declaration"));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, A, a);
    await put(text, B, b);
    window.__case = dir;
    window.__text = text;
    await window.__textReaderAdoptFolder(dir);
  }, { CASE, A, B, a: exportOf(4, "motion"), b: exportOf(3, "declaration"), keyBytes: Array.from(KEY_BYTES) });
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await page.waitForFunction(() => !document.getElementById("notes-btn").hidden, null, { timeout: 15000 });
  await page.evaluate((A) => window.__textReaderOpenDoc(A), A);
  await page.waitForFunction(() => /Marchetti/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });

  const kept = () => page.evaluate(async () => {
    try { return JSON.parse(await (await (await window.__case.getFileHandle("Page Notes.json")).getFile()).text()); } catch { return null; }
  });
  const settle = async () => { await page.waitForTimeout(350); };
  const toPage = async (k) => { await page.evaluate((k) => { const s = document.querySelectorAll("#pages .tpage")[k - 1]; document.getElementById("stage").scrollTop = s.offsetTop - 20; }, k); await settle(); };
  const head = () => page.locator("#notes-pop .pn-head").evaluate((e) => e.textContent.replace(/Page in view$/, ""));
  const rows = () => page.locator("#notes-pop .pn-row").evaluateAll((els) => els.map((e) => [e.querySelector(".pn-p").textContent, e.querySelector(".pn-t").textContent]));
  const inView = (re) => page.evaluate((src) => {
    const at = [...document.querySelectorAll("#pages .tpage")].find((s) => new RegExp(src).test(s.textContent));
    const r = at ? at.getBoundingClientRect() : null;
    return !!r && r.top < window.innerHeight * 0.5 && r.bottom > 0;
  }, re.source);

  console.log("1. the button, and each page's own");
  check("the button says no count", await page.locator("#notes-btn").textContent(), "📌 Notes");
  await page.waitForFunction(() => { const b = document.querySelector("#pages .tpage .note-page"); return b && !b.hidden; }, null, { timeout: 5000 });
  check("every page has a 📌, none with a note", await page.locator("#pages .tpage .note-page").evaluateAll((els) => els.map((e) => [e.hidden, e.textContent])), Array.from({ length: 4 }, () => [false, "📌"]));
  await toPage(2);
  await page.evaluate(() => document.getElementById("notes-btn").click());
  await page.waitForSelector("#notes-pop .pn-text");
  check("opened on the page being read", await head(), "Pin a note to A Motion, page 2");
  check("no notes yet", await page.locator("#notes-pop .pn-section").textContent(), "No notes in this case yet.");
  check("no file is written for looking", await kept(), null);

  console.log("2. a note, kept in the case folder in the pseudonyms");
  await page.locator("#notes-pop .pn-text").fill("Marchetti signed this, but check the proof of service\nNo date on the signature");
  await page.locator("#notes-pop button.primary").click();
  await settle();
  let file = await kept();
  check("the note, under its export and its PDF page", file && Object.keys(file.docs).map((d) => [d, Object.keys(file.docs[d])]), [[A, ["2"]]]);
  check("…in the pseudonyms", file && file.docs[A][2].text, "Quistrell signed this, but check the proof of service\nNo date on the signature");
  check("no real name in the file", /Marchetti/.test(JSON.stringify(file)), false);
  check("the box still shows what was typed", await page.locator("#notes-pop .pn-text").inputValue(), "Marchetti signed this, but check the proof of service\nNo date on the signature");
  check("the button counts it", await page.locator("#notes-btn").textContent(), "📌 Notes (1)");
  check("the page's own 📌 says so", await page.locator("#pages .tpage .note-page").evaluateAll((els) => els.map((e) => e.textContent)), ["📌", "📌 Note", "📌", "📌"]);
  check("nothing is written into Text Files", await page.evaluate(async () => { const out = []; for await (const [n] of window.__text.entries()) out.push(n); return out.sort(); }), [A, B]);
  // A page's own 📌 opens that page's note; what was being typed elsewhere is kept on the way.
  await page.locator("#pages .tpage").nth(3).locator(".note-page").click();
  await settle();
  check("a page's 📌 opens that page's note", await head(), "Pin a note to A Motion, page 4");
  await page.locator("#notes-pop .pn-text").fill("Exhibit C is cut off");
  await page.keyboard.press("Control+Enter");
  await settle();
  check("Ctrl+Enter saves", (await kept()).docs[A][4].text, "Exhibit C is cut off");
  // Typed and left: closing the list keeps it.
  await page.evaluate((B) => window.__textReaderOpenDoc(B), B);
  await page.waitForFunction(() => /the declaration, line 1\./.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await settle();
  await page.evaluate(() => document.getElementById("notes-btn").click());
  await page.evaluate(() => document.getElementById("notes-btn").click());
  await page.waitForSelector("#notes-pop .pn-text");
  check("the other document's page", await head(), "Pin a note to B Marchetti Declaration, page 1");
  await page.locator("#notes-pop .pn-text").fill("Paragraph 6 lacks foundation");
  await page.keyboard.press("Escape");
  await settle();
  check("closing keeps what was typed", ((await kept()).docs[B] || {})[1] && (await kept()).docs[B][1].text, "Paragraph 6 lacks foundation");

  console.log("3. the list");
  await page.evaluate(() => document.getElementById("notes-btn").click());
  await page.waitForSelector("#notes-pop .pn-row");
  check("the count", await page.locator("#notes-pop .pn-section").textContent(), "Every note in this case (3)");
  check("the documents in the folder's order, in the real names", await page.locator("#notes-pop .pn-name").allTextContents(), ["A Motion", "B Marchetti Declaration"]);
  check("each note by page, in the real names", await rows(), [
    ["p. 2", "Marchetti signed this, but check the proof of service\nNo date on the signature"],
    ["p. 4", "Exhibit C is cut off"],
    ["p. 1", "Paragraph 6 lacks foundation"],
  ]);
  if (process.env.NOTES_SHOT) await page.screenshot({ path: process.env.NOTES_SHOT });
  await page.locator("#notes-pop .pn-row").nth(1).click();
  await page.waitForFunction(() => /Page 4 of the motion/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await page.waitForTimeout(600);
  check("a row opens its document at its page", await inView(/Page 4 of the motion, line 1\./), true);
  check("…and its note", [await head(), await page.locator("#notes-pop .pn-text").inputValue()], ["Note on A Motion, page 4", "Exhibit C is cut off"]);
  await page.locator("#notes-pop .pn-foot button", { hasText: "Copy list" }).click();
  await page.waitForFunction(() => window.__copied.length > 0);
  check("Copy list, in the pseudonyms", (await page.evaluate(() => window.__copied.pop())).split("\n"), [
    "PAGE NOTES",
    "",
    "A Motion",
    "p. 2: Quistrell signed this, but check the proof of service",
    "    No date on the signature",
    "p. 4: Exhibit C is cut off",
    "",
    "B Quistrell Declaration",
    "p. 1: Paragraph 6 lacks foundation",
    "",
  ]);
  check("the note says so", await page.locator("#notes-pop .pn-note").textContent(), "Copied: 3 notes under PAGE NOTES, in the pseudonyms.");
  await page.keyboard.press("Escape");

  console.log("4. PDF mode");
  await toPage(2);
  await page.waitForFunction(() => !document.getElementById("pdf-mode-btn").disabled, null, { timeout: 20000 });
  await page.click("#pdf-mode-btn");
  const shown = async (name, pages) => {
    await page.waitForFunction((n) => { const f = [...document.querySelectorAll("#pdf-mode iframe")].find((x) => !x.hidden); return f && f.title === n; }, name, { timeout: 20000 });
    const fr = await (await page.$(`#pdf-mode iframe[title="${name}"]`)).contentFrame();
    await fr.waitForFunction((k) => document.querySelectorAll("#pages > .page-wrapper").length === k, pages, { timeout: 20000 });
    await fr.waitForTimeout(700);
    return fr;
  };
  let fa = await shown("A Motion.pdf", 4);
  check("the button stays in PDF mode", await page.evaluate(() => !document.getElementById("notes-btn").hidden), true);
  await page.evaluate(() => document.getElementById("notes-btn").click());
  await page.waitForSelector("#notes-pop .pn-text");
  check("the PDF's page carries the text page's note", [await head(), await page.locator("#notes-pop .pn-text").inputValue()], ["Note on A Motion, page 2", "Marchetti signed this, but check the proof of service\nNo date on the signature"]);
  await page.locator("#notes-pop .pn-row").nth(2).click();
  const fb = await shown("B Marchetti Declaration.pdf".replace("Marchetti", "Quistrell"), 3);
  check("a row shows the other PDF at its page", await fb.evaluate(() => window.__pdfViewerVisiblePage()), 1);
  await fb.waitForTimeout(500);
  check("on the note's own page, no other page is offered", await page.locator("#notes-pop .pn-here").isHidden(), true);
  await fb.evaluate(() => window.__pdfViewerGoToPage(3));
  await page.waitForFunction(() => !document.querySelector("#notes-pop .pn-here").hidden, null, { timeout: 5000 });
  await page.locator("#notes-pop .pn-here").click();
  await settle();
  check("pinned to the PDF page in view", await head(), "Pin a note to B Marchetti Declaration, page 3");
  await page.locator("#notes-pop .pn-text").fill("Jurat is missing");
  await page.locator("#notes-pop button.primary").click();
  await settle();
  check("kept under the export, at the PDF's page", (await kept()).docs[B][3].text, "Jurat is missing");
  await page.keyboard.press("Escape");
  await page.click("#pdf-mode-btn");
  await page.waitForFunction(() => !document.body.classList.contains("pdf-mode"), null, { timeout: 10000 });
  await page.waitForFunction(() => /the declaration, line 1\./.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await page.waitForTimeout(700);
  check("…and shown on the text's page", await page.locator("#pages .tpage .note-page").evaluateAll((els) => els.map((e) => e.textContent)), ["📌 Note", "📌", "📌 Note"]);

  console.log("5. opened again; a note Home asks for; the last one removed; the Text Files folder alone");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__case));
  await page.waitForFunction(() => document.getElementById("notes-btn").textContent === "📌 Notes (4)", null, { timeout: 15000 });
  check("the notes are there again", await page.locator("#notes-btn").textContent(), "📌 Notes (4)");
  await page.evaluate((B) => window.__textReaderOpenDoc(B), B);
  await page.waitForFunction(() => /the declaration, line 1\./.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await settle();
  // Home's row: left in localStorage by another page of the app (the storage event).
  const other = await page.context().newPage();
  await other.goto(`http://127.0.0.1:${port}/viewer/page-notes.js`);
  await other.evaluate(({ CASE, A }) => localStorage.setItem("pdfplus.pageNoteGo", JSON.stringify({ folder: CASE, doc: A, page: 4, at: Date.now() })), { CASE, A });
  await page.waitForFunction(() => /Page 4 of the motion/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  // The reader scrolls there smoothly: the page is in view once it has arrived.
  for (let k = 0; k < 40 && !(await inView(/Page 4 of the motion, line 1\./)); k++) await page.waitForTimeout(150);
  check("Home's note is shown at its page", await inView(/Page 4 of the motion, line 1\./), true);
  check("…with its note open", [await head(), await page.locator("#notes-pop .pn-text").inputValue()], ["Note on A Motion, page 4", "Exhibit C is cut off"]);
  check("…and taken once", await page.evaluate(() => localStorage.getItem("pdfplus.pageNoteGo")), null);
  await other.evaluate(({ A }) => localStorage.setItem("pdfplus.pageNoteGo", JSON.stringify({ folder: "Another Case", doc: A, page: 1, at: Date.now() })), { A });
  await page.waitForTimeout(500);
  check("another folder's is left for its reader", await page.evaluate(() => !!localStorage.getItem("pdfplus.pageNoteGo")), true);
  await other.evaluate(() => localStorage.removeItem("pdfplus.pageNoteGo"));
  await other.close();
  for (let k = 0; k < 4; k++) {
    await page.locator("#notes-pop .pn-row").first().click();
    await page.waitForTimeout(700);
    await page.locator("#notes-pop .pn-btns button", { hasText: "Remove note" }).click();
    await settle();
  }
  check("every note removed: the count goes", await page.locator("#notes-btn").textContent(), "📌 Notes");
  check("…and the file holds none", (await kept()).docs, {});
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__text));
  await page.waitForTimeout(1500);
  check("the Text Files folder alone has no button", await page.evaluate(() => document.getElementById("notes-btn").hidden), true);
  check("…and no page 📌", await page.locator("#pages .tpage .note-page").evaluateAll((els) => els.every((e) => e.hidden)), true);
  check("no page error", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
