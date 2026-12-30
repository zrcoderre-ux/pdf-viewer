// Browser test for the text reader's Pages tab (viewer/text-reader.js,
// "the Pages tab"). The owner (2026-12-29): "Page thumbnails are enormous. Not
// really thumbnails at all". The pictures are 110px, two to a row, and a drag
// over them ticks the pages between in reading order, along a row as down it.
//
// Run: node test-pages-tab-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a
// free port in 8130-8199; exits 0 with SKIP where any is missing. Every word
// is invented. With PAGES_SHOT=<path> it saves a picture of the tab there.

import { spawn } from "node:child_process";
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


const exportOf = (n, what) => Array.from({ length: n }, (_, k) => `====== Page ${k + 1} ======\n` + Array.from({ length: 40 }, (_, j) => `Page ${k + 1} of the ${what}, line ${j + 1}.`).join("\n")).join("\n") + "\n";
const CASE = "Case Pages Tab Screen";
const A = "A Motion.txt", B = "B Declaration.txt";

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.PAGES_SHOT ? 2 : 1 })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ CASE, A, B, a, b }) => {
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
    await put(dir, A.replace(/\.txt$/, ".pdf"), await make(9, "Motion"));
    await put(dir, B.replace(/\.txt$/, ".pdf"), await make(3, "Declaration"));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, A, a);
    await put(text, B, b);
    window.__case = dir;
    window.__text = text;
    await window.__textReaderAdoptFolder(dir);
  }, { CASE, A, B, a: exportOf(9, "motion"), b: exportOf(3, "declaration") });
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await page.evaluate((A) => window.__textReaderOpenDoc(A), A);
  await page.waitForFunction(() => document.querySelectorAll("#pages .tpage").length >= 9, null, { timeout: 15000 });
  await page.evaluate(() => { if (document.getElementById("side-pages").hidden || document.body.classList.contains("side-hidden")) document.getElementById("tab-pages").click(); });
  await page.waitForFunction(() => [...document.querySelectorAll("#pages-list .pr-thumb")].slice(0, 6).filter((t) => t.querySelector("img")).length === 6, null, { timeout: 15000 });

  console.log("1. small pictures, two to a row");
  const at = await page.locator("#pages-list .page-row").evaluateAll((els) => els.slice(0, 9).map((e) => { const r = e.querySelector(".pr-thumb").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: Math.round(r.width), h: Math.round(r.height), bottom: r.bottom }; }));
  check("each 110px wide, in a page's shape", [...new Set(at.map((r) => `${r.w}x${r.h}`))], ["110x142"]);
  check("two to a row", at.slice(0, 4).map((r) => [at.findIndex((q) => q.x === r.x), at.findIndex((q) => q.y === r.y)]), [[0, 0], [1, 0], [0, 2], [1, 2]]);
  if (process.env.PAGES_SHOT) await page.screenshot({ path: process.env.PAGES_SHOT });

  console.log("2. a drag ticks the pages between, along a row and down");
  const picked = () => page.locator("#pages-list .page-row").evaluateAll((els) => els.map((e, i) => e.classList.contains("picked") ? i + 1 : 0).filter(Boolean));
  const drag = async (a, b) => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.waitForTimeout(80);
    await page.mouse.up();
    await page.waitForTimeout(80);
    return picked();
  };
  check("page 1 to page 2, along the row", await drag(at[0], at[1]), [1, 2]);
  check("page 2 to page 3, back to the row below", await drag(at[1], at[2]), [2, 3]);
  check("page 1 to page 5, down two rows", await drag(at[0], at[4]), [1, 2, 3, 4, 5]);
  check("page 1 to just under page 4: the gap reads as page 4", await drag(at[0], { x: at[3].x, y: at[3].bottom + 4 }), [1, 2, 3, 4]);
  await page.evaluate(() => document.getElementById("pages-clear").click());
  await page.mouse.click(at[3].x, at[3].y);
  await page.waitForTimeout(600);
  check("a click ticks nothing", await picked(), []);
  check("...and goes to the page", await page.evaluate(() => { const r = document.querySelectorAll("#pages .tpage")[3].getBoundingClientRect(); return r.top > 0 && r.top < 300; }), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill("SIGTERM");
}
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
