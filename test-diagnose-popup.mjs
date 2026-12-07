// Browser test for the text reader's 🩺 Diagnose pop-up (viewer/text-reader.js
// placeDiagPop, viewer/text-reader.css #diag-pop): it stays in the window. The
// owner (2026-12-06): "The page report feature frequently has the copy report
// and close buttons going off the bottom of the screen and i cannot access
// them". The pop-up opened small under a page's button and was placed once;
// the report and its note then grew it past the bottom of the window.
//
//   1. a long report low on a tall window: Copy report and Close are on screen;
//   2. the same on a short window, where the report is what gives way;
//   3. a window too short for even that: the pop-up itself scrolls to them;
//   4. a short report: the pop-up is its own height, under the toolbar.
//
// Run: node test-diagnose-popup.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a free port in
// 8130-8199; exits 0 with SKIP where any is missing. The report is invented,
// masked as PDF-Linker masks one.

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
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const portFree = (port) => new Promise((resolve) => { const s = net.createServer(); s.once("error", () => resolve(false)); s.once("listening", () => s.close(() => resolve(true))); s.listen(port, "127.0.0.1"); });
let port = 0;
for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8130-8199");
const site = fs.mkdtempSync(path.join(os.tmpdir(), "diag-pop-site-"));
execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), site], { stdio: "ignore" });
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: site, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

const REPORT = Array.from({ length: 400 }, (_, i) => `aaaa ${"9".repeat(1 + (i % 3))}: Aaaaa aaaaaa aa aaa aaaa, 99.9 aa 999.9 (aaaaaaaaa aaaaa Aaaaaaaaa)`).join("\n");
const NOTE = "Every letter is a or A and every digit 9, so nothing real is in it. Also saved as PDF-Linker Page Report.txt in Doe v Roe.";

const browser = await launchBrowser(chromium, CHROME);
let code = 1;
try {
  // The pop-up as the reader leaves it once a report has come back: opened
  // under a button at `top`, then filled. A resize is what places it again
  // from outside the module, as a report arriving does from inside.
  async function shown(width, height, top, report) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
    await page.waitForFunction(() => document.getElementById("diag-close") && document.getElementById("toolbar").offsetHeight > 0);
    const got = await page.evaluate(({ top, report, note }) => {
      const $ = (id) => document.getElementById(id);
      const pop = $("diag-pop");
      $("diag-pop-where").textContent = "🩺 Motion to Compel.pdf, page 3";
      pop.hidden = false;
      pop.style.left = "40px";
      pop.style.top = top + "px";
      $("diag-out").textContent = report;
      $("diag-out").hidden = false;
      $("diag-copy-report").hidden = false;
      $("diag-note").textContent = note;
      window.dispatchEvent(new Event("resize"));
      const box = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      const before = { pop: box(pop), copy: box($("diag-copy-report")), close: box($("diag-close")) };
      // Scroll the pop-up to its end: where it must scroll, the buttons are there.
      pop.scrollTop = pop.scrollHeight;
      const after = { copy: box($("diag-copy-report")), close: box($("diag-close")) };
      return { before, after, toolbar: $("toolbar").offsetHeight, h: window.innerHeight, scrolls: pop.scrollHeight > pop.clientHeight + 1,
        reportScrolls: $("diag-out").scrollHeight > $("diag-out").clientHeight + 1 };
    }, { top, report, note: NOTE });
    await context.close();
    return got;
  }
  const inside = (b, g) => b.top >= g.toolbar && b.bottom <= g.h;

  console.log("1. a long report, opened low on a tall window");
  let g = await shown(1400, 900, 700, REPORT);
  check("the pop-up is inside the window", inside(g.before.pop, g), true);
  check("Copy report is on screen", inside(g.before.copy, g), true);
  check("Close is on screen", inside(g.before.close, g), true);
  check("the report scrolls", g.reportScrolls, true);

  console.log("2. the same on a short window");
  g = await shown(1100, 420, 300, REPORT);
  check("the pop-up is inside the window", inside(g.before.pop, g), true);
  check("Copy report is on screen", inside(g.before.copy, g), true);
  check("Close is on screen", inside(g.before.close, g), true);
  check("the pop-up itself need not scroll", g.scrolls, false);

  console.log("3. a window too short for the pop-up");
  g = await shown(1100, 260, 200, REPORT);
  check("the pop-up is inside the window", g.before.pop.bottom <= g.h, true);
  check("Copy report is reached by scrolling the pop-up", g.after.copy.bottom <= g.h, true);
  check("Close is reached by scrolling the pop-up", g.after.close.bottom <= g.h, true);

  console.log("4. a short report");
  g = await shown(1400, 900, 200, "aaaa 9: Aaaaa");
  check("the pop-up is inside the window", inside(g.before.pop, g), true);
  check("nothing in it scrolls", [g.scrolls, g.reportScrolls], [false, false]);
  check("Close is on screen", inside(g.before.close, g), true);

  console.log(`\n${passes} passed, ${fails} failed`);
  code = fails ? 1 : 0;
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(site, { recursive: true, force: true });
}
process.exit(code);
