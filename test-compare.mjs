// Browser test for Side by side's Compare (viewer/split-view.js,
// compare-marks.js, text-diff.js): two versions of a proposed order on
// pleading paper, the second with a sentence put in (so every line after it
// stands beside a later margin number and the last lines go over the page), a
// figure changed and a sentence taken out —
//   • the divider's Compare button marks what was removed on the left and
//     what was added on the right, and nothing for the margin numbers or the
//     footers;
//   • the bar steps through the changes, bringing each on screen on both
//     sides, and lists them;
//   • unticking "Ignore line numbers, headers and footers" compares
//     everything; the marks come back after a zoom; closing takes them off.
//
// Run: node test-compare.mjs   (from the repo root). With SHOT=<file.png> it
// also saves a picture of the comparison.
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium)
// and a free port in 8130-8199 for python3's http.server; exits 0 with SKIP
// where any is missing. Every name in it is invented.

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

// ── the two orders ───────────────────────────────────────────────────────────
const V1 = [
  "[PROPOSED] ORDER GRANTING MOTION TO COMPEL",
  "",
  "The motion of Plaintiff Corwin Ashdale to compel further",
  "responses to special interrogatories, set one, came on for",
  "hearing in Department 99. Having read the papers, the Court",
  "rules as follows.",
  "",
  "The motion is GRANTED. Defendant Wrenfield Supply, Inc. shall",
  "serve verified further responses, without objection, to",
  "special interrogatories 4 through 19 within 20 days of this",
  "order.",
  "",
  "The request for monetary sanctions is GRANTED in the amount of",
  "$1,860, payable by Defendant and its counsel of record, jointly",
  "and severally, within 30 days of this order.",
  "",
  "Plaintiff shall give notice.",
  "",
  "IT IS SO ORDERED.",
];
const V2 = [
  ...V1.slice(0, 6),
  "",
  "The motion is GRANTED in part. Defendant Wrenfield Supply, Inc.",
  "shall serve verified further responses, without objection, to",
  "special interrogatories 4 through 19 within 30 days of this",
  "order. The motion is otherwise DENIED.",
  "",
  "The request for monetary sanctions is GRANTED in the amount of",
  "$1,860, payable by Defendant and its counsel of record, jointly",
  "and severally, within 30 days of this order.",
  "",
  "IT IS SO ORDERED.",
];

/** Pleading paper made in the page with the vendored pdf-lib: `perPage` numbered lines a page, a footer on each. */
async function makeOrder(page, lines, perPage) {
  return Buffer.from(await page.evaluate(async ({ lines, perPage }) => {
    const { PDFDocument, StandardFonts } = await import(new URL("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js", location.href).href);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRoman);
    const pages = Math.ceil(lines.length / perPage);
    for (let p = 0; p < pages; p++) {
      const pg = pdf.addPage([612, 792]);
      for (let k = 0; k < perPage; k++) {
        const y = 700 - k * 24;
        pg.drawText(String(k + 1), { x: 50, y, size: 12, font });
        const line = lines[p * perPage + k];
        if (line) pg.drawText(line, { x: 100, y, size: 12, font });
      }
      pg.drawText(`- ${p + 1} -`, { x: 296, y: 40, size: 10, font });
      pg.drawText("[PROPOSED] ORDER", { x: 262, y: 28, size: 10, font });
    }
    return Array.from(await pdf.save());
  }, { lines, perPage }));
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
/** The words a viewer has painted under a highlight name, each stretch as text. */
const marked = (f, name) => f.evaluate((n) => {
  const h = CSS.highlights.get(n);
  return h ? [...h].map((r) => r.toString().replace(/\s+/g, " ").trim()) : [];
}, name);
const barText = (p) => p.evaluate(() => {
  const el = document.querySelector(".pdf-split-compare");
  return el ? [el.querySelector(".pdf-split-cmp-count").textContent, el.querySelector(".pdf-split-cmp-text").textContent.replace(/\s+/g, " ").trim()] : null;
});
const onScreen = (f, name) => f.evaluate((n) => {
  const h = CSS.highlights.get(n);
  const r = h && [...h][0] && [...h][0].getBoundingClientRect();
  return !!r && r.top >= 0 && r.bottom <= window.innerHeight;
}, name);

let site = null, browser = null;
async function run() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "compare-site-"));
  execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), out], { stdio: "ignore" });
  site = await startServer(out);
  browser = await launchBrowser(chromium, CHROME);
  try {
    const ctx0 = await browser.newContext();
    const p0 = await ctx0.newPage();
    await p0.goto(site.base + "/index.html");
    const A_PDF = await makeOrder(p0, V1, 12);
    const B_PDF = await makeOrder(p0, V2, 12);
    await ctx0.close();
    fs.writeFileSync(path.join(out, "Order v1.pdf"), A_PDF);

    const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("dialog", (d) => d.accept().catch(() => {}));
    await page.goto(site.base + "/viewer/split.html?file=" + encodeURIComponent("/Order v1.pdf"));
    const left = await frameOf(page, "#stage > iframe:not(.pdf-split-second)");
    await pagesIn(left, 2);
    await page.waitForSelector(".pdf-split-pick:not([hidden])", { timeout: 10000 });

    console.log("before there is a second PDF");
    await page.click('.pdf-split-tools button[title^="Compare"]');
    check("Compare says to open one", await barText(page), ["", "Open a PDF on the right, then compare."]);
    await page.click('.pdf-split-compare [data-cmp="close"]');
    check("…and its bar closes", await page.evaluate(() => !!document.querySelector(".pdf-split-compare")), false);

    await page.evaluate(() => { window.showOpenFilePicker = undefined; });
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click(".pdf-split-actions .primary")]);
    await chooser.setFiles({ name: "Order v2.pdf", mimeType: "application/pdf", buffer: B_PDF });
    const right = await frameOf(page, "iframe.pdf-split-second");
    await pagesIn(right, 2);

    console.log("the two versions compared");
    await page.click('.pdf-split-tools button[title^="Compare"]');
    await page.waitForFunction(() => /of \d+/.test((document.querySelector(".pdf-split-cmp-count") || {}).textContent || ""), null, { timeout: 20000 });
    check("the button is pressed", await page.evaluate(() => document.querySelector('.pdf-split-tools button[title^="Compare"]').getAttribute("aria-pressed")), "true");
    check("the bar stands inside one half, clear of its scroll bar", await page.evaluate(() => {
      const b = document.querySelector(".pdf-split-compare").getBoundingClientRect();
      return [...document.querySelectorAll("#stage > iframe")].some((f) => { const r = f.getBoundingClientRect(); return b.left >= r.left && b.right <= r.right - 20; });
    }), true);
    check("removed, marked on the left", await marked(left, "compare-removed"), ["20", "Plaintiff shall give notice."]);
    check("added, marked on the right", await marked(right, "compare-added"), ["in part", "30", "The motion is otherwise DENIED."]);
    check("nothing the other way round", [await marked(left, "compare-added"), await marked(right, "compare-removed")], [[], []]);
    check("it stands on the first change", await barText(page), ["1 of 4", "in part"]);
    check("…drawn in the stronger colour on its side", [await marked(left, "compare-current"), await marked(right, "compare-current")], [[], ["in part"]]);
    if (process.env.SHOT) {
      await page.click('.pdf-split-compare [data-cmp="list"]');
      await page.click(".pdf-split-cmp-rows button:nth-child(2)");
      await page.waitForTimeout(400);
      await page.screenshot({ path: process.env.SHOT });
      await page.click('.pdf-split-compare [data-cmp="list"]');
      await page.click('.pdf-split-compare [data-cmp="prev"]');
    }

    console.log("stepping");
    await page.click('.pdf-split-compare [data-cmp="next"]');
    check("Next: the figure changed", await barText(page), ["2 of 4", "20 30"]);
    check("…current on both sides", [await marked(left, "compare-current"), await marked(right, "compare-current")], [["20"], ["30"]]);
    await page.click('.pdf-split-compare [data-cmp="next"]');
    await page.click('.pdf-split-compare [data-cmp="next"]');
    check("the last: a sentence taken out, on the next page", await barText(page), ["4 of 4", "Plaintiff shall give notice."]);
    truthy("…brought on screen on the left", await onScreen(left, "compare-current"));
    check("…and the right has come down to where it would stand", await right.evaluate(() => window.scrollY > 200), true);
    await page.click('.pdf-split-compare [data-cmp="next"]');
    check("Next from the last goes round to the first", (await barText(page))[0], "1 of 4");
    truthy("…back on screen at the top", await onScreen(right, "compare-current"));
    await page.click('.pdf-split-compare [data-cmp="prev"]');
    check("Previous from the first goes to the last", (await barText(page))[0], "4 of 4");

    console.log("the list");
    await page.click('.pdf-split-compare [data-cmp="list"]');
    check("every change, with its page", await page.evaluate(() => [...document.querySelectorAll(".pdf-split-cmp-rows button")].map((b) => [b.querySelector("small").textContent, [...b.querySelectorAll("del, ins")].map((e) => e.tagName + ":" + e.textContent).join(" ")])), [
      ["Added · p. 1", "INS:in part"],
      ["Changed · p. 1", "DEL:20 INS:30"],
      ["Added · p. 1", "INS:The motion is otherwise DENIED."],
      ["Removed · p. 2", "DEL:Plaintiff shall give notice."],
    ]);
    check("the summary", await page.evaluate(() => document.querySelector(".pdf-split-cmp-head span").textContent), "4 changes: 5 words removed, 8 added");
    check("the one stood on is marked", await page.evaluate(() => [...document.querySelectorAll(".pdf-split-cmp-rows button")].findIndex((b) => b.getAttribute("aria-current") === "true")), 3);
    await page.click(".pdf-split-cmp-rows button:nth-child(2)");
    check("a click on a row goes there", await barText(page), ["2 of 4", "20 30"]);

    console.log("the marks after a zoom");
    await right.evaluate(() => document.getElementById("zoom-in").click());   // hidden in a narrow bar, still the button
    await right.waitForFunction(() => window.__pdfViewerCompare.ready(), null, { timeout: 20000 });
    await page.waitForTimeout(300);
    check("the pages rebuilt, the marks back on them", await marked(right, "compare-added"), ["in part", "30", "The motion is otherwise DENIED."]);
    check("…the current one too", await marked(right, "compare-current"), ["30"]);

    console.log("everything compared");
    await page.click(".pdf-split-cmp-head input");
    await page.waitForFunction(() => { const c = document.querySelector(".pdf-split-cmp-head input"); return c && !c.checked && /of \d+/.test(document.querySelector(".pdf-split-cmp-count").textContent); }, null, { timeout: 20000 });
    const all = await page.evaluate(() => document.querySelectorAll(".pdf-split-cmp-rows button").length);
    check("unticked, the margin numbers and footers are compared too: more changes", all > 4, true);
    await page.click(".pdf-split-cmp-head input");
    await page.waitForFunction(() => { const c = document.querySelector(".pdf-split-cmp-head input"); return c && c.checked && /of 4$/.test(document.querySelector(".pdf-split-cmp-count").textContent); }, null, { timeout: 20000 });
    truthy("ticked again, four", true);

    console.log("closing");
    await page.keyboard.press("Escape");
    await page.click('.pdf-split-compare [data-cmp="close"]');
    check("the bar is gone", await page.evaluate(() => !!document.querySelector(".pdf-split-compare")), false);
    check("…the marks off both sides", [await marked(left, "compare-removed"), await marked(right, "compare-added"), await marked(right, "compare-current")], [[], [], []]);
    check("…the button not pressed", await page.evaluate(() => document.querySelector('.pdf-split-tools button[title^="Compare"]').getAttribute("aria-pressed")), "false");

    console.log("a PDF against itself");
    const [again] = await Promise.all([
      page.waitForEvent("filechooser"),
      (async () => { await page.click('.pdf-split-tools button[title^="Show another"]'); await page.click(".pdf-split-actions .primary"); })(),
    ]);
    await again.setFiles({ name: "Order v1 copy.pdf", mimeType: "application/pdf", buffer: A_PDF });
    await right.waitForFunction(() => /Order v1 copy/.test(document.title) && window.__pdfViewerCompare.ready(), null, { timeout: 20000 });
    await page.click('.pdf-split-tools button[title^="Compare"]');
    await page.waitForFunction(() => /No differences/.test((document.querySelector(".pdf-split-cmp-text") || {}).textContent || ""), null, { timeout: 20000 });
    check("no differences", await barText(page), ["", "No differences in the text."]);
    check("…Next and Previous off", await page.evaluate(() => [...document.querySelectorAll('.pdf-split-compare [data-cmp="prev"], .pdf-split-compare [data-cmp="next"]')].map((b) => b.disabled)), [true, true]);
    await page.click('.pdf-split-tools button[title^="Close side"]');
    check("closing the split closes the comparison", await page.evaluate(() => !!document.querySelector(".pdf-split-compare")), false);
    check("no page errors", errs, []);
    await ctx.close();
  } finally {
    if (browser) await browser.close();
    if (site) site.stop();
  }
}
await run();
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
