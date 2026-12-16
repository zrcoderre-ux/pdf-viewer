// Browser test for a caption whose side the file writes in RULES — a `│` down
// each row and a `─…┘` foot, as PDF-Linker writes a caption the PDF draws as a
// right angle (textdoc.captionRules, captionEdit; text-reader.js captionKey,
// ruleCaptionAt). The owner, of a separate statement's caption under ✎ Edit:
// "Pressing enter here should only move the party caption down without
// breaking up the border at all. like a column." Enter, Backspace and typing
// in one column move that column's text only; every `│` stays in its column
// and the corner under it.
//
// Run: node test-caption-rules.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium)
// and a free port in 8130-8199 for python3's http.server; exits 0 with SKIP
// where any is missing. Every name in it is invented.

import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}
async function startServer() {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
  for (let t = 0; t < 80; t++) {
    const up = await new Promise((resolve) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); resolve(true); }); c.on("error", () => resolve(false)); });
    if (up) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

// A separate statement's caption on pleading paper: the title column opens
// above the parties, the parties' block has empty rows, a half line, and the
// foot runs from the margin to the corner.
const BAR = 54;
const row = (num, left, right = "") => {
  const head = num ? String(num).padStart(2) + "  " : "    ";
  return (head + left).padEnd(BAR) + "│" + (right ? " " + right : "");
};
const NUMBERED = [
  "====== Page 1 ======",
  " 1  DANA WHITAKER (SBN 123456)",
  " 2  Attorneys for Defendants",
  " 3              SUPERIOR COURT OF THE STATE OF CALIFORNIA",
  " 4                     COUNTY OF LOS ANGELES",
  " 5",
  row(6, "", "Case No.: 25STZV00001"),
  row(7, "", "Judge: Hon. Dana Whitaker"),
  row(8, "       Plaintiffs,", "DEFENDANTS' SEPARATE STATEMENT"),
  row(9, "vs.", "OF UNDISPUTED MATERIAL FACTS"),
  row(10, "", "IN SUPPORT OF MOTION FOR"),
  row(11, "QUILLON HARBOR, INC.; VESTRY ROW, INC. and DOES 1", "SUMMARY JUDGMENT"),
  row(0, "through 10, inclusive,"),
  row(12, "", ""),
  row(13, "       Defendants.", "Date:  January 5, 2027"),
  row(14, "", "Dept.: 15"),
  "    " + "─".repeat(BAR - 4) + "┘",
  "15      Pursuant to California Rules of Court, rule 3.1350, Defendants submit",
  "16  the following Separate Statement.",
].join("\n") + "\n";

async function load(page, text) {
  await page.evaluate((t) => window.__textReaderLoadLocal(new File([t], "Statement.txt", { type: "text/plain" }), null), text);
  await page.waitForFunction(() => document.querySelectorAll("#pages .tpage .page-body .line").length > 3);
  await page.waitForTimeout(1200);
}

const srv = await startServer();
const browser = await chromium.launch({ executablePath: CHROME });
try {
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.base + "/viewer/text-reader.html");
  await page.waitForFunction(() => !!window.__textReaderLoadLocal);
  await load(page, NUMBERED);
  await page.click("#edit-toggle");
  await page.waitForTimeout(300);
  const cols = () => page.evaluate(async () => {
    const TD = await import("/viewer/textdoc.js");
    const t = [...document.querySelectorAll("#pages .tpage .page-body > .line")].map((l) => TD.serializeNodes(l));
    const sides = TD.captionRules(t);
    const left = [], right = [], at = new Set();
    let bars = 0, feet = 0;
    t.forEach((l, k) => {
      const s = sides[k];
      if (!s) return;
      at.add(s.at);
      if (s.under) { feet++; return; }
      bars += (l.match(/│/g) || []).length;
      left.push(l.slice(0, s.at).replace(/^ ?\d{1,2}(?= |$)/, "").trim());
      right.push(l.slice(s.at + 1).trim());
    });
    return { left, right, at: at.size, rows: left.length, bars, feet, text: t };
  });
  const caretAt = (what, after = 0) => page.evaluate(([w, a]) => {
    const body = document.querySelector("#pages .tpage .page-body");
    const tw = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const k = n.data.indexOf(w);
      if (k < 0) continue;
      const rg = document.createRange(); rg.setStart(n, k + a); rg.collapse(true);
      body.focus(); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      return true;
    }
    return false;
  }, [what, after]);
  const was = await cols();
  check("the caption read as two columns, one side, one foot", [was.at, was.rows, was.feet], [1, 10, 1]);
  console.log("Enter among the parties");
  await caretAt("VESTRY ROW");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  if (process.env.SHOT) { await page.evaluate(() => { const s = getSelection(); s.removeAllRanges(); }); await page.screenshot({ path: process.env.SHOT, clip: { x: 0, y: 0, width: 1300, height: 760 } }); }
  let now = await cols();
  check("the party's words go down their column, into its empty row", now.left,
    ["", "", "Plaintiffs,", "vs.", "", "QUILLON HARBOR, INC.;", "VESTRY ROW, INC. and DOES 1", "through 10, inclusive,", "Defendants.", ""]);
  check("…the title column not moved", now.right, was.right);
  check("…every row still one │, all in one column, the corner under them", [now.bars, now.rows, now.at, now.feet], [now.rows, 10, 1, 1]);
  check("…the body under the caption untouched", now.text.slice(-2), was.text.slice(-2));
  await page.keyboard.type("x");
  await page.waitForTimeout(500);
  check("…the caret on the row it went to", (await cols()).left[6], "xVESTRY ROW, INC. and DOES 1");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(500);
  now = await cols();
  // The join brings the column below up as far as its first empty row, as a
  // column box's and a `)` caption's do.
  check("Backspace at the party's head: joined back to the row above, in its column", now.left,
    ["", "", "Plaintiffs,", "vs.", "", "QUILLON HARBOR, INC.; VESTRY ROW, INC. and DOES 1", "through 10, inclusive,", "Defendants.", "", ""]);
  check("…the title column never moved", now.right, was.right);
  console.log("Enter in the title column");
  await caretAt("OF UNDISPUTED");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  const t2 = await cols();
  check("that column alone moves down", t2.right.slice(0, 5), ["Case No.: 25STZV00001", "Judge: Hon. Dana Whitaker", "DEFENDANTS' SEPARATE STATEMENT", "", "OF UNDISPUTED MATERIAL FACTS"]);
  check("…the parties not moved", t2.left.slice(0, 9), now.left.slice(0, 9));
  check("…the side one column, the corner under it", [t2.bars, t2.at, t2.feet], [t2.rows, 1, 1]);
  console.log("typing past the side");
  await caretAt("DOES 1", 6);
  await page.keyboard.type(" and ROE 2 and ROE 3", { delay: 15 });
  await page.waitForTimeout(700);
  const t3 = await cols();
  check("the party's words wrap down their column, the side where it stood", [t3.at, t3.bars === t3.rows, t3.left.some((l) => /ROE 3/.test(l)), t3.right.slice(0, 3)], [1, true, true, t2.right.slice(0, 3)]);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.stop();
}
console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
