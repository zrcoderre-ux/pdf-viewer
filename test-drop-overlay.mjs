// Browser test for the shell's drop overlay ("Drop to open in a new tab",
// pwa/app-web.js, and the reader's own body.dragging, viewer/text-reader.js):
// only a drag that carries files raises it. A row dragged to put PDFs or
// pages in order carries none, and must leave the document uncovered
// (owner, 2026-12-17).
//
// Run: node test-drop-overlay.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium)
// and a free port in 8130-8199; exits 0 with SKIP where any is missing.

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
  if (!ok) console.log(`        got : ${JSON.stringify(got)}\n        want: ${JSON.stringify(want)}`);
}
function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}
async function startServer(cwd) {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd, stdio: "ignore" });
  for (let t = 0; t < 80; t++) {
    const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
    if (up) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

// Fire dragenter + dragover on the document, with or without a file, and
// report whether body.dragging went on. Then end the drag.
const probe = (withFile) => {
  const dt = new DataTransfer();
  if (withFile) dt.items.add(new File(["x"], "Invented.pdf", { type: "application/pdf" }));
  else dt.setData("text/plain", "2");
  for (const type of ["dragenter", "dragover"]) document.body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  const on = document.body.classList.contains("dragging");
  document.body.dispatchEvent(new DragEvent("dragleave", { bubbles: true, cancelable: true, dataTransfer: dt }));
  return on;
};

const out = fs.mkdtempSync(path.join(os.tmpdir(), "drop-overlay-site-"));
execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), out], { stdio: "ignore" });
const site = await startServer(out);
const browser = await launchBrowser(chromium);
try {
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(site.base + "/index.html");
  console.log("1. the shell");
  check("a row dragged to reorder raises no overlay", await page.evaluate(probe, false), false);
  check("a file from outside still does", await page.evaluate(probe, true), true);
  console.log("2. the reader");
  await page.goto(site.base + "/viewer/text-reader.html");
  check("a row dragged to reorder marks nothing", await page.evaluate(probe, false), false);
  check("a file from outside still does", await page.evaluate(probe, true), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  site.stop();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
