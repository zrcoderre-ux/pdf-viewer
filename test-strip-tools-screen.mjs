// Browser test for ONE Tools menu in the app (pwa/app-web.js "The strip's
// Tools menu", viewer/text-reader.js "ONE TOOLS MENU"). The owner
// (2026-12-16): "There are now two separate buttons that say Tools."
//
//   1. Home: the strip's Tools holds the app's own tools alone;
//   2. a case folder's reader in front: the reader shows no Tools button of
//      its own, and the strip's menu lists its case tools under "This case",
//      above the app's;
//   3. a case tool pressed there opens in the reader;
//   4. a plain PDF tab in front: no case section.
//
// Run: node test-strip-tools-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), bash
// (pwa/build-site.sh) and a free port in 8130-8199; exits 0 with SKIP where
// any is missing. Every word is invented.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import { TABLE } from "./test-objections-fixtures.mjs";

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
const site = fs.mkdtempSync(path.join(os.tmpdir(), "strip-tools-site-"));
try { execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), site], { stdio: "ignore" }); } catch { skip("pwa/build-site.sh did not build the site"); }
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: site, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

const exportOf = (pages) => pages.map((lines, i) => [`====== Page ${i + 1} ======`, ...lines].join("\n")).join("\n") + "\n";
const HEAD = "| MOVING PARTY'S UNDISPUTED MATERIAL FACTS AND SUPPORTING EVIDENCE | OPPOSING PARTY'S RESPONSE AND SUPPORTING EVIDENCE |";
const SS = exportOf([[
  " 1  PLAINTIFF'S SEPARATE STATEMENT IN OPPOSITION TO MOTION FOR SUMMARY JUDGMENT",
  " 3  " + HEAD,
  "| --- | --- |",
  " 5  | 1. Harrowgate Builders contracted to renovate the Property on March 3, 2025. Evidence: Wrenfield Decl., ¶ 4. | 1. Undisputed. |",
  " 8  | 2. Harrowgate completed the work on June 30, 2025. Wrenfield Decl., ¶ 7. | 2. Disputed. The roof was never finished. |",
]]);
const MOTION = exportOf([Array.from({ length: 20 }, (_, j) => `${String(j + 1).padStart(2)}  Line ${j + 1} of the motion.`)]);
const items = (page) => page.evaluate(() => [...document.querySelectorAll("#strip-tools-menu button")].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
const sectionShown = (page) => page.evaluate(() => !document.getElementById("strip-case-tools").hidden);

const browser = await launchBrowser(chromium, CHROME);
try {
  const shell = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errors = [];
  shell.on("pageerror", (e) => errors.push(e.message));
  shell.on("dialog", (d) => d.accept().catch(() => {}));
  await shell.goto(`http://127.0.0.1:${port}/index.html`);
  await shell.waitForFunction(() => typeof window.__appReaderToolsChanged === "function");

  console.log("1. Home");
  await shell.click("#strip-tools");
  check("the app's tools alone", await items(shell), ["Text blocks", "Motion guide", "Leftover check", "PDF from images"]);
  check("no case section", await sectionShown(shell), false);
  await shell.click("#strip-tools");

  console.log("2. a case folder's reader in front");
  // The tools over the page, where the test can read them (the reader in a
  // frame does not get browser-for-tests' own setting).
  await shell.evaluate(() => localStorage.setItem("textReaderToolWindows", "0"));
  // A document first, so the case folder opens in this window as a tab.
  await shell.setInputFiles("#file-input", { name: "Loose Note.txt", mimeType: "text/plain", buffer: Buffer.from(MOTION) });
  await shell.waitForFunction(() => document.querySelectorAll("#tabs [role=tab], #tabs .tab").length >= 1, null, { timeout: 15000 });
  await shell.evaluate(async ({ files, objPages }) => {
    const { PDFDocument } = await import(new URL("viewer/vendor/pdf-lib/pdf-lib.esm.min.js", location.href).href);
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry("Case Strip Tools", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Strip Tools", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    for (const [name, body, n] of files) {
      const pdf = await PDFDocument.create();
      for (let k = 0; k < n; k++) pdf.addPage([612, 792]);
      await put(dir, name.replace(/\.txt$/, ".pdf"), await pdf.save());
      await put(text, name, body);
    }
    window.showDirectoryPicker = async () => dir;
  }, { files: [["A Motion.txt", MOTION, 1], ["B Opposition Separate Statement.txt", SS, 1], ["C Defendants Objections to Quistrell Declaration.txt", exportOf(TABLE), TABLE.length]] });
  await shell.click("#open-case-tab");
  const reader = async () => {
    for (let k = 0; k < 100; k++) {
      for (const f of shell.frames()) {
        if (!/text-reader\.html/.test(f.url())) continue;
        try { if (await f.evaluate(() => /Case Strip Tools/.test(document.getElementById("statusbar")?.textContent || "") || !!window.__textReaderSource?.()?.dir)) return f; } catch { /* loading */ }
      }
      await shell.waitForTimeout(150);
    }
    return null;
  };
  const rf = await reader();
  check("the case folder opened in a reader", !!rf, true);
  await rf.waitForFunction(() => !document.getElementById("ss-btn").hidden && !document.getElementById("obj-btn").hidden, null, { timeout: 20000 });
  check("the reader shows no Tools button of its own", await rf.evaluate(() => getComputedStyle(document.getElementById("tools-menu-btn")).display), "none");
  await shell.click("#strip-tools");
  check("a case section", await sectionShown(shell), true);
  const got = await items(shell);
  check("the case tools first, then the app's", [got.includes("▦ Fact table"), got.includes("⚖ Objections"), !got.includes("📷 Screenshot"), got.slice(-4)], [true, true, true, ["Text blocks", "Motion guide", "Leftover check", "PDF from images"]]);
  check("…headed apart", await shell.evaluate(() => [...document.querySelectorAll("#strip-tools-menu .stm-head")].filter((h) => !h.hidden).map((h) => h.textContent)), ["This case", "PDF+"]);
  check("the own-window box follows the reader's", await shell.evaluate(() => document.getElementById("strip-tools-own").checked), false);

  console.log("3. a case tool pressed there");
  await shell.locator("#strip-case-list button", { hasText: "Fact table" }).click();
  await rf.waitForSelector("#ss-panel tbody td.ss-n", { timeout: 10000 });
  check("the Fact table opens in the reader", await rf.locator("#ss-panel tbody td.ss-n").allTextContents(), ["1", "2"]);
  check("the menu shut", await shell.evaluate(() => document.getElementById("strip-tools-menu").hidden), true);

  console.log("4. Home again");
  await shell.click("#home-tab");
  await shell.click("#strip-tools");
  check("no case section on Home", await sectionShown(shell), false);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
