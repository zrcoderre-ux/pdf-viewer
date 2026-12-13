// Browser test for the Motion guide window (viewer/motion-guide.html,
// motion-guide-ui.js): the guide a hearing's motion picks; steps ticked by
// click and by key; a question answered, its steps appearing, the answer
// taken back; ticks kept for one hearing and never shown for another; a
// step's text block opened in the picker on that block and that hearing; a
// subject matter guide's link opened; a guide edited, written new, deleted;
// a file of guides imported; the starters restored.
//
// Run: node test-motion-guide-screen.mjs   (from the repo root)
//      SHOT=path.png node test-motion-guide-screen.mjs   also saves a picture
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and
// a free port in 8200-8269 for python3's http.server; exits 0 with SKIP where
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

let port = 0;
for (let p = 8200; p < 8270; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8200-8269");
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
let browser = null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "motion-guide-"));
try {
  await waitPort(port);
  browser = await launchBrowser(chromium, CHROME);
  const context = await browser.newContext({ viewport: { width: 460, height: 860 }, deviceScaleFactor: process.env.SHOT ? 2 : 1, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const URL_ = `http://127.0.0.1:${port}/viewer/motion-guide.html`;
  const DAY = new Date(); DAY.setHours(0, 0, 0, 0); DAY.setDate(DAY.getDate() + 2);
  const hearings = [
    { key: "25STCV12345|" + DAY.getTime() + "|demurrer", caseName: "Acme Corp. v. Globex, Inc.", caseNumber: "25STCV12345", motion: "Demurrer", date: DAY.getTime() },
    { key: "24STCV00777|" + DAY.getTime() + "|dem", caseName: "Doe v. Roe", caseNumber: "24STCV00777", motion: "Dem", date: DAY.getTime() },
    { key: "24STCV00888|" + DAY.getTime() + "|msj", caseName: "Quarrow v. Lindqvist", caseNumber: "24STCV00888", motion: "MSJ", date: DAY.getTime() },
  ];
  await page.goto(URL_);
  await page.evaluate((h) => { localStorage.clear(); localStorage.setItem("pdfplusSnippetHearings", JSON.stringify(h)); localStorage.setItem("pdfplusSnippetHearing", h[0].key); }, hearings);
  await page.reload();
  await page.waitForSelector("#rows .row");
  const words = () => page.$$eval("#rows .row", (els) => els.map((e) => e.querySelector(".words").textContent));
  const held = () => page.$eval("#rows .row.on .words", (e) => e.textContent);
  const done = () => page.$$eval("#rows .row.done .words", (els) => els.map((e) => e.textContent));
  const count = () => page.$eval("#count", (e) => e.textContent);
  const guideName = () => page.$eval("#guide", (s) => s.selectedOptions[0].textContent);
  const row = (text) => page.locator("#rows .row", { has: page.locator(".words", { hasText: new RegExp("^" + text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$") }) });

  console.log("1. the window as it opens");
  check("the hearing Home left", await page.$eval("#hearing", (s) => s.selectedOptions[0].textContent.replace(/^\w+ \d+ · /, "")), "25STCV12345 · Acme Corp. v. Globex, Inc. · Demurrer");
  check("its motion's guide", await guideName(), "Demurrer");
  check("every starter guide offered", await page.$$eval("#guide option", (o) => o.length), 10);
  const first = await words();
  check("the top-level steps and questions, no step under an unanswered question", [first[0], first.includes("Is a statute of limitations raised?"), first.includes("Address the limitations argument for each cause of action it reaches")], ["Confirm the papers on file: moving papers, opposition, reply", true, false]);
  check("nothing done yet", [await count(), await done()], [`0 of ${first.length}`, []]);
  check("the first row is held", await held(), first[0]);
  check("it says these are starter steps", await page.$eval("#starter", (e) => !e.hidden), true);

  console.log("2. ticking and answering");
  await row(first[0]).click();
  check("a click ticks, and the next thing to do is held", [await done(), await held(), await count()], [[first[0]], first[1], `1 of ${first.length}`]);
  await page.keyboard.press("n");
  check("N answers No: counted, and with no steps for No nothing is added", [await count(), (await words()).length, await held()], [`2 of ${first.length}`, first.length, "Insert the tentative's skeleton"]);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("y");
  check("Y changes it to Yes: its step appears and is held", [(await words())[2], await held(), await count()], ["Decide whether to consider it, and say so in the ruling", "Decide whether to consider it, and say so in the ruling", `2 of ${first.length + 1}`]);
  await page.keyboard.press("Space");
  check("Space ticks the step held", [(await done()).length, await held()], [3, "Insert the tentative's skeleton"]);
  await row("Is the meet and confer declaration on file?").locator(".yn button", { hasText: "No" }).click();
  check("a No with steps of its own shows them", (await words()).includes("Decide what follows from the missing declaration"), true);
  await row("Is the meet and confer declaration on file?").locator(".yn button", { hasText: "No" }).click();
  check("the same answer again takes it back", [(await words()).includes("Decide what follows from the missing declaration"), await row("Is the meet and confer declaration on file?").evaluate((r) => r.classList.contains("done"))], [false, false]);
  await row("Is any part of it sustained or granted?").locator(".yn button", { hasText: "Yes" }).click();
  await row("Is leave to amend at issue?").locator(".yn button", { hasText: "Yes" }).click();
  check("a question under a question, then its step, indented under both", await row("Decide leave to amend for each cause of action, and the time to amend").evaluate((r) => r.style.paddingLeft), "53px");

  console.log("3. kept for this hearing, never another");
  const mine = await done();
  await page.selectOption("#hearing", hearings[1].key);
  check("another demurrer starts clean", [await guideName(), await done()], ["Demurrer", []]);
  await page.selectOption("#hearing", hearings[2].key);
  check("a hearing on another motion turns to its guide", [await guideName(), (await words()).includes("Build the Fact table from the separate statements (the reader's Fact table)")], ["Motion for Summary Judgment", true]);
  await page.selectOption("#hearing", hearings[0].key);
  check("back: its ticks and answers", await done(), mine);
  await page.reload();
  await page.waitForSelector("#rows .row");
  check("…and after the window is closed and opened", await done(), mine);
  check("opened again, the first thing still to do is held", await held(), "Insert the tentative's skeleton");
  await page.selectOption("#guide", { label: "Other motion" });
  await page.selectOption("#hearing", hearings[1].key);
  await page.selectOption("#hearing", hearings[0].key);
  check("a guide chosen by hand for a hearing is remembered for it", await guideName(), "Other motion");
  await page.selectOption("#guide", { label: "Demurrer" });

  console.log("4. a step's text block and guide");
  check("the block by its name", await row("Insert the tentative's skeleton").locator(".chip").allTextContents(), ["Insert: Demurrer"]);
  const [picker] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("b")]);
  await picker.waitForSelector("#list .item");
  check("B opens the picker on that block", [await picker.$eval("#q", (q) => q.value), await picker.$$eval("#list .item .n", (els) => els.map((e) => e.textContent))], ["skdem", ["Demurrer"]]);
  check("…on this hearing", await picker.$eval("#hearing", (s) => s.value), hearings[0].key);
  await picker.close();
  check("a guide with no address says so", await row("Insert the legal standard").locator(".chip.nolink").allTextContents(), ["Your subject matter guide for this motion (no link yet)"]);

  console.log("5. the steps edited");
  await page.keyboard.press("e");
  check("E opens the editor on the guide", [await page.$eval("#editor", (v) => !v.hidden), await page.$eval("#e-name", (i) => i.value), await page.$eval("#e-for", (s) => s.value)], [true, "Demurrer", "sk-dem"]);
  const mineText = "- Confirm the papers on file: moving papers, opposition, reply\n- Read my notes\n  guide: Demurrer notes | https://claude.ai/project/0000\n  block: nosuch\n  skill: cite-worksheet\n? Is uncertainty a ground?\n  - Address uncertainty\n";
  await page.fill("#e-text", mineText);
  check("the count, and a block no one has", await page.$eval("#e-count", (p) => p.textContent), '3 steps, 1 question. No text block is called "nosuch".');
  await page.keyboard.press("Control+Enter");
  check("saved: the new steps, and a tick on a step whose words stayed is kept", [await words(), await done()], [["Confirm the papers on file: moving papers, opposition, reply", "Read my notes", "Is uncertainty a ground?"], ["Confirm the papers on file: moving papers, opposition, reply"]]);
  check("no longer called starter steps", await page.$eval("#starter", (e) => e.hidden), true);
  check("the missing block is said on the step", await row("Read my notes").locator(".chip.missing").allTextContents(), ['No block "nosuch" yet']);
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await row("Read my notes").locator(".chip", { hasText: "Guide:" }).click();
  check("a guide's link is opened", await page.evaluate(() => window.__opened), ["https://claude.ai/project/0000"]);
  check("…and clicking a chip did not tick the step", (await done()).includes("Read my notes"), false);

  await page.evaluate(() => { window.__opened = []; });
  await row("Read my notes").locator(".chip.skill").click();
  await page.waitForFunction(() => /Paste it/.test(document.getElementById("status").textContent));
  check("a Claude skill: what to say is copied and a new chat opened", [await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => window.__opened)], ["Use the cite-worksheet skill.", ["https://claude.ai/new"]]);
  await page.click("#settings");
  await page.fill("#p-claude", "https://example.com/project/1");
  await page.$eval("#p-claude", (i) => i.dispatchEvent(new Event("change")));
  check("an address that is not Claude's is not kept", [await page.$eval("#p-claude-status", (x) => x.textContent), await page.evaluate(() => localStorage.getItem("pdfplusMotionGuideClaude"))], ["That is not a claude.ai page, so a new chat opens.", null]);
  await page.fill("#p-claude", "https://claude.ai/project/0000");
  await page.$eval("#p-claude", (i) => i.dispatchEvent(new Event("change")));
  await page.click("#p-done");
  await page.evaluate(() => { window.__opened = []; });
  await row("Read my notes").locator(".mark").click();
  await row("Read my notes").locator(".mark").click();
  await page.keyboard.press("c");
  await page.waitForFunction(() => /Paste it/.test(document.getElementById("status").textContent));
  check("with his project's address kept, C opens it", await page.evaluate(() => window.__opened), ["https://claude.ai/project/0000"]);
  check("what is stored is only what is his: the one edited starter", await page.evaluate(() => JSON.parse(localStorage.getItem("pdfplusMotionGuides")).guides.map((g) => g.id)), ["mg-dem"]);

  console.log("6. a new guide, a file of guides, the starters restored");
  await page.click("#new");
  await page.fill("#e-name", "Motion to Compel Further Responses");
  await page.fill("#e-text", "- List each request at issue\n? Is a separate statement filed?\n  no:\n  - Decide what follows\n");
  await page.click("#e-save");
  check("written, and in front", [await guideName(), await words()], ["Motion to Compel Further Responses", ["List each request at issue", "Is a separate statement filed?"]]);
  const file = path.join(tmp, "guides.txt");
  fs.writeFileSync(file, "# Motion to Compel Further Responses\n- List each request at issue\n- A step from the file\n\n# Motion for Protective Order\n- One step\n");
  await page.click("#settings");
  await page.setInputFiles("#p-file", file);
  await page.waitForFunction(() => document.getElementById("p-status").textContent !== "");
  check("imported: the same name replaced, another added", await page.$eval("#p-status", (s) => s.textContent), "1 added, 1 replaced.");
  const bad = path.join(tmp, "notes.txt");
  fs.writeFileSync(bad, "just some notes\n");
  await page.setInputFiles("#p-file", bad);
  await page.waitForFunction(() => /holds no guide/.test(document.getElementById("p-status").textContent));
  check("a file with no guide is refused", /^notes\.txt holds no guide/.test(await page.$eval("#p-status", (s) => s.textContent)), true);
  await page.click("#p-format");
  await page.waitForFunction(() => document.getElementById("p-format-status").textContent !== "");
  check("the form for a Claude chat is copied, and holds nothing of a case", await page.evaluate(async () => { const t = await navigator.clipboard.readText(); return [t.startsWith("A PDF+ motion guide is plain text"), /Acme|Globex|25STCV/.test(t)]; }), [true, false]);
  await page.click("#p-restore");
  await page.click("#p-restore");
  check("Restore says what it did", await page.$eval("#p-restore-status", (s) => s.textContent), "The 10 starter guides are as PDF+ ships them.");
  await page.click("#p-done");
  check("the owner's own guides are kept", await page.$$eval("#guide option", (o) => o.map((x) => x.textContent).filter((n) => /Compel Further|Protective/.test(n))), ["Motion for Protective Order", "Motion to Compel Further Responses"]);
  await page.selectOption("#guide", { label: "Demurrer" });
  check("the edited starter is as shipped again", [await page.$eval("#starter", (e) => !e.hidden), (await words()).includes("Read my notes")], [true, false]);
  await page.selectOption("#guide", { label: "Motion for Protective Order" });
  await page.click("#edit");
  await page.click("#e-delete");
  await page.click("#e-delete");
  check("deleted: gone, and the hearing's own guide is in front", [await page.$$eval("#guide option", (o) => o.some((x) => x.textContent === "Motion for Protective Order")), await guideName()], [false, "Demurrer"]);
  await page.click("#reset");
  await page.click("#reset");
  check("Start over clears this hearing's ticks", [await done(), await page.$eval("#status", (s) => s.textContent)], [[], "Every tick and answer cleared."]);

  if (process.env.SHOT) {
    await row("Confirm the papers on file: moving papers, opposition, reply").click();
    await page.keyboard.press("y");
    await page.keyboard.press("Space");
    await page.keyboard.press("Space");
    await page.keyboard.press("Space");
    await page.keyboard.press("y");
    await page.screenshot({ path: process.env.SHOT });
  }

  console.log("7. no errors");
  check("the page logged none", errors, []);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
