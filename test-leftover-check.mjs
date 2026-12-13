// Browser test for the Leftover check window (viewer/markers.html,
// markers-ui.js): what it says with nothing copied; a draft pasted into it
// (text, and Word's HTML for what is highlighted) listed find by find with
// the words round each; a click copying a find's words for Word's Find and
// the window not then checking its own copy; "Never flag this" and Settings
// bringing it back; the owner's own markers; a clean draft; a copy too short
// to be the whole draft.
//
// Run: node test-leftover-check.mjs   (from the repo root)
//      SHOT=path.png node test-leftover-check.mjs   also saves a picture
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and
// a free port in 8130-8199 for python3's http.server; exits 0 with SKIP where
// any is missing. Every name in it is invented.

import { spawn } from "node:child_process";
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

const DRAFT = [
  "TENTATIVE RULING",
  "The demurrer of Globex, Inc. to the First Amended Complaint of Acme Corp. is SUSTAINED with leave to amend. Acme Corp. is to file an amended pleading by January 11, 2027 [DATE CHECK].",
  "BACKGROUND",
  "Acme Corp. filed this action on XX/XX/2026 against Globex, Inc. and [Opposing party] for breach of contract. (Compl., ¶ TK.) The contract \"[was] signed\" in Article XX of the lease [citation].",
  "ANALYSIS",
  "A demurrer tests the sufficiency of the pleading. [cite] Globex argues the second cause of action is uncertain ( ). The opposition does not address the point, and the fee request is unsupported.",
  "Moving party is ordered to give notice. Dated: Click or tap to enter a date.",
].join("\n\n");
const HTML = "<html><body><!--StartFragment-->" + DRAFT.split("\n\n").map((p) => "<p class=MsoNormal>" + p.replace("the fee request is unsupported", "<span style='background:yellow;mso-highlight:yellow'>the fee request</span><span style='mso-highlight:yellow'> is unsupported</span>") + "</p>").join("") + "<!--EndFragment--></body></html>";

let port = 0;
for (let p = 8130; p < 8200; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8130-8199");
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
let browser = null;
try {
  await waitPort(port);
  browser = await launchBrowser(chromium, CHROME);
  const context = await browser.newContext({ viewport: { width: 480, height: 760 }, deviceScaleFactor: process.env.SHOT ? 2 : 1, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/viewer/markers.html`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector("#how:not([hidden])");
  const text = (sel) => page.$eval(sel, (e) => e.textContent);
  const finds = () => page.$$eval("#finds .find", (rows) => rows.map((r) => [r.querySelector(".kind").textContent, r.querySelector("mark").textContent]));
  const paste = (t, h = "") => page.evaluate(([t, h]) => {
    const d = new DataTransfer();
    d.setData("text/plain", t);
    if (h) d.setData("text/html", h);
    document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
  }, [t, h]);

  console.log("1. nothing copied yet");
  check("it says how", (await text("#how")).replace(/\s+/g, " ").includes("Copy your draft, then check it."), true);
  check("no PDF+: the step names the button, not a key", await text("#how-press"), "Press Check again below.");
  check("nothing listed", await finds(), []);

  console.log("2. a draft pasted in");
  await paste(DRAFT, HTML);
  await page.waitForSelector("#finds .find");
  check("each leftover, in the draft's order", await finds(), [
    ["Bracketed note", "[DATE CHECK]"], ["XX", "XX"], ["XX", "XX"], ["Unfilled blank", "[Opposing party]"], ["TK / TBD", "TK"],
    ["Bracketed note", "[cite]"], ["Empty brackets", "( )"], ["Highlighted", "the fee request is unsupported"], ["Word placeholder", "Click or tap to enter a date."],
  ]);
  check("the head counts them", (await text("#verdict")) + ": " + (await text("#kinds")), "9 leftovers: 1 unfilled blank, 1 empty brackets, 2 bracketed notes, 1 Word placeholder, 1 TK / TBD, 2 XX, 1 highlighted.");
  check("…and says what was checked", (await text("#checked")).replace(/^Checked \d+ words/, "Checked N words"), "Checked N words you copied, starting “TENTATIVE RULING The demurrer of Globex, Inc. to the First Amended Complaint of Acme…”");
  check("the words round a find", await page.$eval("#finds .find .ctx", (c) => c.textContent.slice(-53)), "an amended pleading by January 11, 2027 [DATE CHECK].");
  check("the ruling's own brackets and Article XX are not listed", (await finds()).some((f) => /was|citation/.test(f[1])) || (await finds()).filter((f) => f[0] === "XX").length !== 2, false);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  console.log("3. a click copies a find's words for Find");
  await page.click("#finds .find:nth-child(6)");
  await page.waitForFunction(() => /Copied/.test(document.getElementById("status").textContent));
  check("on the clipboard", await page.evaluate(() => navigator.clipboard.readText()), "[cite]");
  check("the window says what to press", await text("#status"), "Copied. In your draft press Ctrl+F, then Ctrl+V.");
  await page.click("#again");
  await page.waitForFunction(() => /you clicked/.test(document.getElementById("status").textContent));
  check("Check again does not check its own copy", [(await finds()).length, await text("#status")], [9, "What is copied now is the words you clicked. Copy your draft again to check it."]);

  console.log("4. Check again reads the clipboard");
  await page.evaluate(() => navigator.clipboard.writeText("The demurrer is sustained. Moving party is ordered to give notice of this ruling, and the hearing set for that day is vacated. " + "The court finds the pleading sufficient. ".repeat(6)));
  await page.click("#again");
  await page.waitForFunction(() => /Nothing left over/.test(document.getElementById("verdict").textContent));
  check("a clean draft", [await text("#verdict"), await page.$eval("#verdict", (v) => v.className), await finds()], ["Nothing left over.", "verdict ok", []]);
  await page.evaluate(() => navigator.clipboard.writeText("is due [DATE CHECK]"));
  await page.keyboard.press("Enter");
  await page.waitForSelector("#finds .find");
  check("Enter checks too; a copy too short to be the draft is said", await text("#checked"), "Only 4 words were copied: “is due [DATE CHECK]”. To check the whole draft, select all of it and copy.");

  console.log("5. never flag this, and back");
  await paste("See [UMF] and [UMF] and date check and ZZZ. " + "The court finds the pleading sufficient. ".repeat(8));
  await page.waitForFunction(() => document.querySelectorAll("#finds .find").length === 3);
  check("before", await finds(), [["Bracketed note", "[UMF]"], ["Bracketed note", "[UMF]"], ["Your marker", "date check"]]);
  await page.hover("#finds .find");
  await page.click("#finds .find .never");
  check("both of them go, and are counted", [await finds(), /2 never flagged/.test(await text("#checked"))], [[["Your marker", "date check"]], true]);
  await page.click("#settings");
  check("no PDF+: the key is not offered", await page.$eval("#p-native", (d) => d.hidden), true);
  check("Settings lists it and the markers PDF+ starts with", [await page.$$eval("#p-ignore .chip span", (s) => s.map((e) => e.textContent)), await page.$eval("#p-custom", (t) => t.value)], [["[UMF]"], "DATE CHECK"]);
  await page.fill("#p-custom", "zzz\n\n zzz \nPIN CITE");
  await page.click("#p-ignore .chip button");
  await page.click("#p-done");
  check("flagged again, with the owner's own markers in place of the first", await finds(), [["Bracketed note", "[UMF]"], ["Bracketed note", "[UMF]"], ["Your marker", "ZZZ"]]);
  await page.reload();
  await page.click("#settings");
  check("the markers are kept across a restart", await page.$eval("#p-custom", (t) => t.value), "zzz\nPIN CITE");
  check("the draft is not: nothing of it is stored", await page.evaluate(() => Object.keys(localStorage).sort().join(",") + "|" + /UMF|date check/.test(JSON.stringify(localStorage))), "pdfplusMarkerCustom,pdfplusMarkerIgnore|false");

  console.log("6. a blank of the owner's own block");
  await page.evaluate(() => localStorage.setItem("pdfplusSnippets", JSON.stringify({ blocks: [{ name: "Fees", text: "{{Fee claimant}} seeks fees." }] })));
  await page.click("#p-done");
  await paste("[Fee claimant] seeks fees from [the tenant].");
  await page.waitForSelector("#finds .find");
  check("[its name] is an unfilled blank; another bracket is not", await finds(), [["Unfilled blank", "[Fee claimant]"]]);

  console.log("7. no errors");
  check("the page logged none", errors, []);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
