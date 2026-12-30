// Browser test for the panels' widths (viewer/viewer.js panelWidths,
// measureBookmarksFit, applyPanelWidth). The owner (2026-12-17): "way to much
// of the bookmark panel is empty space". Bookmarks fits its longest title
// (180-360px); every other panel keeps the width it was dragged to; a drag is
// kept for the panel it was made on; a double-click on the edge undoes it.
// Pages (2026-12-29: "Page thumbnails are enormous") stands one 120px
// thumbnail wide until it is dragged, and then more to a row, none bigger.
//
// Run: node test-panel-widths.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium)
// and a free port in 8130-8199 for python3's http.server; exits 0 with SKIP
// where any is missing.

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

let srv = null, browser = null;
async function run() {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  try {
    const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(srv.base + "/viewer/viewer.html");
    await page.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
    // The Pages panel dragged wide in an earlier session, before panels had
    // widths of their own.
    await page.evaluate(() => new Promise((r) => chrome.storage.local.set({ thumbPanelWidth: 800 }, r)));
    await page.reload();
    await page.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
    const load = (titles, name) => page.evaluate(async ({ titles, name }) => {
      const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
      const { setOutlineBranch } = await import("/viewer/pdf-edit.js");
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      for (let i = 0; i < 3; i++) pdf.addPage([612, 792]).drawText("Page " + (i + 1), { x: 72, y: 700, size: 12, font });
      setOutlineBranch(pdf, [[1, titles[0], 1], ...titles.slice(1).map((t, i) => [2, t, 1 + (i % 3)])], titles[0]);
      const f = new File([await pdf.save()], name, { type: "application/pdf" });
      await window.__pdfViewerLoadLocal(f);
    }, { titles, name });
    const width = () => page.evaluate(() => Math.round(document.getElementById("thumbnail-panel").getBoundingClientRect().width));
    const open = (name) => page.evaluate((n) => document.querySelector(`#side-rail .rail-btn[data-panel="${n}"]`).click(), name);

    await load(["Exhibits", ...Array.from({ length: 20 }, (_, i) => "Exhibit " + (i + 1)), "Exh A", "Exh B"], "Short.pdf");
    await page.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper").length === 3, null, { timeout: 20000 });

    const thumbs = () => page.evaluate(() => {
      const r = [...document.querySelectorAll("#panel-pages .thumb-item canvas")].map((c) => c.getBoundingClientRect());
      return { sizes: [...new Set(r.map((b) => `${Math.round(b.width)}x${Math.round(b.height)}`))], rows: new Set(r.map((b) => Math.round(b.top))).size };
    });

    console.log("1. Pages one small thumbnail wide, whatever the old shared width; dragged, more to a row");
    await open("pages");
    await page.waitForTimeout(300);
    check("Pages panel at 168px", await width(), 168);
    check("three 120px thumbnails, one to a row", await thumbs(), { sizes: ["120x155"], rows: 3 });
    const grip = await page.evaluate(() => { const r = document.getElementById("thumb-resize").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 200 }; });
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await page.mouse.move(grip.x - 632, grip.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    check("dragged to 800px", await width(), 800);
    check("still 120px, all in one row", await thumbs(), { sizes: ["120x155"], rows: 1 });

    console.log("2. Bookmarks fits its short titles");
    await open("bookmarks");
    await page.waitForSelector("#panel-bookmarks .bookmark-item");
    await page.waitForTimeout(300);
    const w = await width();
    truthy(`Bookmarks narrow (${w}px)`, w >= 180 && w <= 200);
    const clipped = await page.evaluate(() => [...document.querySelectorAll("#panel-bookmarks .bookmark-item")].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent));
    check("no title clipped", clipped, []);

    console.log("3. back to Pages: its own width again");
    await open("pages");
    await page.waitForTimeout(300);
    check("Pages panel at 800px", await width(), 800);

    console.log("4. a long title widens Bookmarks to the cap, and ends in an ellipsis");
    const long = "Declaration of Dana Whitaker in Support of the Reply to the Opposition to the Motion for Summary Judgment";
    await load(["Exhibits", "Exhibit 1", "Exhibit 2 with a longer name", long], "Long.pdf");
    await page.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper").length === 3, null, { timeout: 20000 });
    await open("bookmarks");
    await page.waitForSelector("#panel-bookmarks .bookmark-item");
    await page.waitForTimeout(300);
    check("Bookmarks at its 360px cap", await width(), 360);

    console.log("5. a drag on Bookmarks is kept for Bookmarks alone; a double-click undoes it");
    const edge = await page.evaluate(() => { const r = document.getElementById("thumb-resize").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 200 }; });
    await page.mouse.move(edge.x, edge.y);
    await page.mouse.down();
    await page.mouse.move(edge.x - 100, edge.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    check("Bookmarks dragged to 460px", await width(), 460);
    await open("pages");
    await page.waitForTimeout(200);
    check("Pages still 800px", await width(), 800);
    await open("bookmarks");
    await page.waitForTimeout(200);
    check("Bookmarks still 460px", await width(), 460);
    const saved = await page.evaluate(() => new Promise((r) => chrome.storage.local.get({ panelWidths: null }, (o) => r(o.panelWidths))));
    check("saved by panel", saved, { pages: 800, bookmarks: 460 });
    await page.dispatchEvent("#thumb-resize", "dblclick");
    await page.waitForTimeout(200);
    check("double-click: fitted again", await width(), 360);
    check("no page errors", errors, []);
    await page.screenshot({ path: process.env.SHOT || "/tmp/bm.png" });
  } finally {
    if (browser) await browser.close();
    if (srv) srv.stop();
  }
}
await run();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
