// Browser test for the margin respaced from its ends in a page shown ⇄ Raw
// (viewer/text-reader.js: commitRaw, respaceRaw; textdoc.respaceMargin): the
// last number typed onto another line, or the 1, moves that end of the margin
// there and the numbers between the two ends are laid again evenly, in the
// sheet at once and on the page; the caret stays in the sheet, typing on goes
// where it was, a save writes it, Ctrl+Z in the sheet takes the respacing back, and
// typing into line 1's text moves nothing.
//
// Run: node test-raw-respace.mjs   (from the repo root)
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
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "raw-edit-")), "pseudonym_key.xlsx");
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
  ["person-token", "Ashdale", "Wrenfield", "", "", "spreadsheet", 4],
]);

const CASE = "Case Respace";
const num = (n, t) => String(n).padStart(2) + (t ? "  " + t : "");
// Pleading paper numbered in order: seventeen lines of text, then bare numbers to 28.
const PAGE = Array.from({ length: 28 }, (_, k) => num(k + 1, k < 17 ? "Line " + "abcdefghijklmnopq"[k] + "." : ""));
const A = ["====== Page 1 ======", ...PAGE, "====== Page 2 ======", "Nothing else."].join("\n") + "\n";

let srv = null, browser = null;
async function newReader({ edit = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const log = { errors: [], toasts: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) log.errors.push("console: " + m.text()); });
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(srv.base + "/viewer/text-reader.html");
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ CASE, A, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry(CASE, { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle(CASE, { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, "A Complaint.txt", A);
    window.__case = dir;
    await window.__textReaderAdoptFolder(dir);
  }, { CASE, A, keyBytes: Array.from(KEY_BYTES) });
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await page.evaluate((n) => window.__textReaderOpenDoc(n), "A Complaint.txt");
  await page.waitForFunction(() => document.querySelectorAll("#pages .tpage .page-body").length > 0);
  await page.waitForTimeout(800);
  if (edit) { await page.evaluate(() => document.getElementById("edit-toggle").click()); await page.waitForTimeout(200); }
  return { context, page, log, close: () => context.close() };
}
const fileText = (page) => page.evaluate(async () => {
  const t = await window.__case.getDirectoryHandle("Text Files");
  return (await (await t.getFileHandle("A Complaint.txt")).getFile()).text();
});
const screenText = (page, i) => page.evaluate((i) => [...document.querySelectorAll("#pages .tpage")[i].querySelectorAll(".page-body .line")]
  .map((l) => (l.querySelector(".lt") || l).textContent).join("\n"), i);
const rawText = (page, i) => page.evaluate((i) => document.querySelectorAll("#pages .tpage")[i].querySelector(".raw-sheet .raw-text").textContent, i);
const toggleRaw = (page, i) => page.evaluate((i) => document.querySelectorAll("#pages .tpage")[i].querySelector(".page-label .raw-page").click(), i);
/** The caret in page `i`'s raw sheet, just after the first `what`. */
const caretAfter = (page, i, what) => page.evaluate(({ i, what }) => {
  const pre = document.querySelectorAll("#pages .tpage")[i].querySelector(".raw-sheet .raw-text");
  pre.focus();
  const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const k = n.data.indexOf(what);
    if (k >= 0) { const r = document.createRange(); r.setStart(n, k + what.length); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; }
  }
  return false;
}, { i, what });
async function save(page) {
  await page.keyboard.press("Control+s");
  await page.waitForTimeout(400);
  await page.waitForFunction(() => !/^Saving/.test(document.getElementById("st-dirty").textContent), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
}

/** The first `what` in page `i`'s raw sheet selected, to be typed over. */
const selectIn = (page, i, what) => page.evaluate(({ i, what }) => {
  const pre = document.querySelectorAll("#pages .tpage")[i].querySelector(".raw-sheet .raw-text");
  pre.focus();
  const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const k = n.data.indexOf(what);
    if (k >= 0) { const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + what.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; }
  }
  return false;
}, { i, what });
const body = (t) => t.split("\n").slice(1);
async function run() {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  try {
    console.log("1. the last number typed onto the last line of text");
    {
      const r = await newReader();
      const p = r.page;
      await toggleRaw(p, 0);
      await p.waitForTimeout(200);
      truthy("the 17 selected", await selectIn(p, 0, "17  Line q."));
      await selectIn(p, 0, "17");
      await p.keyboard.type("28", { delay: 10 });
      await p.waitForTimeout(700);
      const got = body(await rawText(p, 0));
      check("the sheet runs 1 to 28 again, a number a line", got.map((l) => parseInt(l, 10)), Array.from({ length: 28 }, (_, k) => k + 1));
      check("the first line still on 1, the last line of text on 28", [got[0], got[27]], [" 1  Line a.", "28  Line q."]);
      const on = got.filter((l) => /Line/.test(l)).map((l) => parseInt(l, 10));
      check("every line of text kept, in order", got.filter((l) => /Line/.test(l)).map((l) => l.slice(4)), PAGE.slice(0, 17).map((l) => l.slice(4)));
      check("…spread evenly: a line or two apart, never more", [...new Set(on.slice(1).map((n, k) => n - on[k]))].sort(), [1, 2]);
      check("the caret is still in the sheet", await p.evaluate(() => document.activeElement && document.activeElement.classList.contains("raw-text")), true);
      // Typing on goes onto the line the number was typed on, and moves nothing again.
      await p.keyboard.type("X", { delay: 10 });
      await p.waitForTimeout(700);
      const then = body(await rawText(p, 0));
      check("typing on stands on that line", then[27], "28  XLine q.");
      check("…and the numbers stay", then.slice(0, 27), got.slice(0, 27));
      check("the page is the sheet's", (await screenText(p, 0)).split("\n").filter(Boolean).length, 17);
      await save(p);
      check("the save writes the margin as respaced", (await fileText(p)).split("\n").slice(1, 29), then);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("2. the 1 typed onto the third line");
    {
      const r = await newReader();
      const p = r.page;
      await toggleRaw(p, 0);
      await p.waitForTimeout(200);
      await selectIn(p, 0, " 3");
      await p.keyboard.type(" 1", { delay: 10 });
      await p.waitForTimeout(700);
      const got = body(await rawText(p, 0));
      check("the lines above it are unnumbered", got.slice(0, 3), ["    Line a.", "    Line b.", " 1  Line c."]);
      check("the numbers run 1 to 28 under them", got.slice(2).map((l) => parseInt(l, 10)), Array.from({ length: 28 }, (_, k) => k + 1));
      check("the last number still the last line", got[got.length - 1], "28");
      // Ctrl+Z in the sheet: the page's step, the number typed with it.
      await p.keyboard.press("Control+z");
      await p.waitForTimeout(700);
      check("Ctrl+Z in the sheet takes the respacing back", body(await rawText(p, 0)), PAGE);
      check("…on the page too", (await screenText(p, 0)).split("\n").slice(0, 3), ["Line a.", "Line b.", "Line c."]);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("2b. 28 typed in front of the number already on the line");
    {
      const r = await newReader();
      const p = r.page;
      await toggleRaw(p, 0);
      await p.waitForTimeout(200);
      await caretAfter(p, 0, "Line p.\n");
      await p.keyboard.type("28 ", { delay: 10 });
      await p.waitForTimeout(700);
      const got = body(await rawText(p, 0));
      check("the old number goes and the numbers run 1 to 28", got.map((l) => parseInt(l, 10)), Array.from({ length: 28 }, (_, k) => k + 1));
      check("the last line of text on 28, nothing under it", [got[27], got.length], ["28  Line q.", 28]);
      check("no page errors", r.log.errors, []);
      await r.close();
    }
    console.log("3. typing into line 1 moves nothing");
    {
      const r = await newReader();
      const p = r.page;
      await toggleRaw(p, 0);
      await p.waitForTimeout(200);
      await caretAfter(p, 0, "Line a.");
      await p.keyboard.type(" More.", { delay: 10 });
      await p.waitForTimeout(700);
      check("only the line typed in changed", body(await rawText(p, 0)), [" 1  Line a. More.", ...PAGE.slice(1)]);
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
