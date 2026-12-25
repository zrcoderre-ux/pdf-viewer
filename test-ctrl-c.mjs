// Browser test for Ctrl+C in the PDF viewer (viewer/viewer.js, "Ctrl+C: the
// regular copy, or the copy with its citation"): it copies the text as it
// stands until the More menu makes it copy the record citation too, the choice
// reaches a document open beside this one and is kept for the next one opened,
// the right-click menu turns it back, and a field's own text is copied as it is.
//
// Run: node test-ctrl-c.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and
// a free port in 8130-8199 for python3's http.server; exits 0 with SKIP where
// any is missing. With SHOT=<file.png> it also saves a picture of the menu.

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
async function startServer() {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

const TEXT = "The lease was signed on May 2 by both parties.";
let srv = null, browser = null;
try {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const errors = [];
  async function open() {
    const v = await context.newPage();
    v.on("pageerror", (e) => errors.push(e.message));
    await v.goto(srv.base + "/viewer/viewer.html");
    await v.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
    await v.evaluate(async (text) => {
      const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.TimesRoman);
      pdf.addPage([612, 792]).drawText(text, { x: 72, y: 600, size: 12, font });
      const h = await (await navigator.storage.getDirectory()).getFileHandle("Motion to Compel.pdf", { create: true });
      const w = await h.createWritable(); await w.write(await pdf.save()); await w.close();
      await window.__pdfViewerLoadLocal(await h.getFile(), h);
    }, TEXT);
    await v.waitForFunction(() => /lease/.test(document.querySelector("#pages .textLayer")?.textContent || ""), null, { timeout: 20000 });
    await v.waitForTimeout(500);
    return v;
  }
  const line = (v) => v.locator("#pages .textLayer span", { hasText: "lease" }).first();
  async function press(v) {
    await v.bringToFront();
    const b = await line(v).boundingBox();
    await v.mouse.move(b.x + 1, b.y + b.height / 2);
    await v.mouse.down();
    await v.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
    await v.mouse.move(b.x + b.width - 0.5, b.y + b.height / 2, { steps: 5 });
    await v.mouse.up();
    await v.evaluate(() => navigator.clipboard.writeText("before"));
    await v.keyboard.press("Control+c");
    await v.waitForTimeout(150);
    return v.evaluate(async () => {
      const items = await navigator.clipboard.read();
      return { text: await navigator.clipboard.readText(), types: items.flatMap((i) => [...i.types]) };
    });
  }
  const ticked = (v) => v.evaluate(() => [...document.querySelectorAll("#more-menu [data-ctrl-c]")].filter((b) => b.getAttribute("aria-checked") === "true").map((b) => b.dataset.ctrlC));
  const PLAIN = { text: TEXT, types: ["text/plain"] };

  console.log("--- the regular copy, until told otherwise ---");
  const a = await open(), b = await open();
  check("the text alone, and no HTML", await press(a), PLAIN);
  check("the menu says so", await ticked(a), ["text"]);

  console.log("--- the copy with its citation ---");
  await a.click("#more-btn");
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  await a.click("#more-menu [data-ctrl-c=cite]");
  const cited = await press(a);
  console.log(`        ${cited.text}`);
  check("the text, then its citation", cited.text.startsWith(TEXT + " (") && / at p\. 1\.\)$/.test(cited.text), true);
  check("plain text alone", cited.types, ["text/plain"]);
  await a.evaluate(() => navigator.clipboard.writeText("before"));
  await press(a);
  check("the Cite button names the key", await a.locator("#cite-popover button", { hasText: "Cite" }).getAttribute("title"), "Copy the selected text with a record citation appended (Ctrl+C)");
  check("the same as the Cite button's", await a.evaluate(async () => {
    [...document.querySelectorAll("#cite-popover button")].find((x) => x.textContent === "Cite").click();
    await new Promise((r) => setTimeout(r, 200));
    return navigator.clipboard.readText();
  }), cited.text);
  check("a document already open follows", (await press(b)).text, cited.text);
  const c = await open();
  check("one opened later too", [(await press(c)).text, await ticked(c)], [cited.text, ["cite"]]);

  console.log("--- a field's own text ---");
  await c.fill("#tool-filter", "stamp");
  await c.focus("#tool-filter");
  await c.keyboard.press("Control+a");
  await c.keyboard.press("Control+c");
  await c.waitForTimeout(150);
  check("copied as it is", await c.evaluate(() => navigator.clipboard.readText()), "stamp");

  console.log("--- back, from the right-click menu ---");
  await press(b);
  await line(b).click({ button: "right" });
  await b.click("#ctx-menu-dyn button:has-text('Make Ctrl+C a regular copy')");
  check("the text alone again", await press(b), PLAIN);
  check("…everywhere", await press(a), PLAIN);
  check("no page errors", errors, []);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (srv) srv.stop();
}

console.log("\n" + "=".repeat(60));
console.log(`PASSED: ${passes}   FAILURES: ${fails}`);
process.exit(fails ? 1 : 0);
