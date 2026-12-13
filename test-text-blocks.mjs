// Browser test for the Text blocks picker (viewer/snippets.html,
// snippets-ui.js): the placeholders listed until the owner writes a block; a
// block found by its short name; its blanks filled from the hearing Home left
// and from what is typed; Enter walking the empty blanks and then inserting;
// the filled block on the clipboard as text and as HTML; a typed blank
// remembered for that hearing and never offered to another; a block written,
// changed and deleted; and a file of blocks imported.
//
// Run: node test-text-blocks.mjs   (from the repo root)
//      SHOT=path.png node test-text-blocks.mjs   also saves a picture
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

let port = 0;
for (let p = 8130; p < 8200; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8130-8199");
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
let browser = null;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "text-blocks-"));
try {
  await waitPort(port);
  browser = await launchBrowser(chromium, CHROME);
  const context = await browser.newContext({ viewport: { width: 860, height: 600 }, deviceScaleFactor: process.env.SHOT ? 2 : 1, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const URL_ = `http://127.0.0.1:${port}/viewer/snippets.html`;
  const DAY = new Date(); DAY.setHours(0, 0, 0, 0); DAY.setDate(DAY.getDate() + 2);
  const hearings = [
    { key: "25STCV12345|" + DAY.getTime() + "|demurrer", caseName: "Acme Corp. v. Globex, Inc.", caseNumber: "25STCV12345", motion: "Demurrer", date: DAY.getTime() },
    { key: "24STCV00777|" + DAY.getTime() + "|motion to strike", caseName: "Doe v. Roe", caseNumber: "24STCV00777", motion: "Motion to strike", date: DAY.getTime() },
  ];
  await page.goto(URL_);
  await page.evaluate((h) => { localStorage.clear(); localStorage.setItem("pdfplusSnippetHearings", JSON.stringify(h)); localStorage.setItem("pdfplusSnippetHearing", h[0].key); }, hearings);
  await page.reload();
  await page.waitForSelector("#list .item");
  const names = () => page.$$eval("#list .item .n", (els) => els.map((e) => e.textContent));
  const fieldsNow = () => page.$$eval("#fields .cell", (cells) => cells.map((c) => [c.previousElementSibling.textContent, c.querySelector("input").value, c.querySelector(".from").textContent]));
  const clip = () => page.evaluate(async () => {
    const out = { text: await navigator.clipboard.readText(), html: "" };
    for (const it of await navigator.clipboard.read()) if (it.types.includes("text/html")) out.html = await (await it.getType("text/html")).text();
    return out;
  });

  console.log("1. the picker as it opens");
  const SK = 10; // the built-in tentative skeletons, always listed
  check("the placeholders, until a block is written, and the skeletons", [(await names()).filter((n) => /placeholder/.test(n)).length, (await names()).length], [5, 5 + SK]);
  check("the search box has the keys", await page.evaluate(() => document.activeElement.id), "q");
  check("the hearing Home left is chosen", await page.$eval("#hearing", (s) => s.selectedOptions[0].textContent.replace(/^\w+ \d+ · /, "")), "25STCV12345 · Acme Corp. v. Globex, Inc. · Demurrer");

  console.log("2. a block by its short name, its blanks");
  await page.fill("#q", "lsdem");
  check("the one block", await names(), ["Demurrer (placeholder)"]);
  check("blanks: the hearing's filled, the block's offer, the rest empty", await fieldsNow(), [["Moving party", "", ""], ["Pleading", "Complaint", "the block's own"], ["Opposing party", "", ""], ["Motion", "Demurrer", "from the sheet"], ["Hearing date", await page.evaluate((d) => new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }), DAY.getTime()), "from the sheet"]]);
  check("an empty blank shows in the preview as [its name]", await page.$$eval("#preview .gap", (els) => els.map((e) => e.textContent)), ["[Moving party]", "[Opposing party]"]);
  await page.keyboard.press("Enter");
  check("Enter goes to the first empty blank", await page.evaluate(() => document.activeElement.previousElementSibling === null && document.activeElement.closest(".cell").previousElementSibling.textContent), "Moving party");
  await page.keyboard.type("Globex, Inc.");
  await page.keyboard.press("Enter");
  check("…and on to the next", await page.evaluate(() => document.activeElement.closest(".cell").previousElementSibling.textContent), "Opposing party");
  await page.keyboard.type("Acme Corp.");
  check("the preview reads as the draft will, one period after Corp.", await page.$eval("#preview p:last-child", (p) => p.textContent.replace(/ set for .*$/, "")), "Globex, Inc. demurs to the Complaint of Acme Corp. The hearing on the Demurrer is");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => /Copied/.test(document.getElementById("status").textContent));
  const c1 = await clip();
  check("none empty: Enter inserts; the text", c1.text.split("\n\n")[1].replace(/ set for .*$/, " set for …"), "Globex, Inc. demurs to the Complaint of Acme Corp. The hearing on the Demurrer is set for …");
  check("…and paragraphs for Word", (c1.html.match(/<p>/g) || []).length, 2);
  check("where there is no PDF+ to paste, it says to", await page.$eval("#status", (s) => s.textContent), "Copied. Press Ctrl+V in your draft.");

  console.log("3. typed blanks are the hearing's own");
  await page.fill("#q", "lsmts");
  check("the next block of the same hearing has the parties", (await fieldsNow()).slice(0, 3), [["Moving party", "Globex, Inc.", "typed before"], ["Pleading", "Complaint", "typed before"], ["Opposing party", "Acme Corp.", "typed before"]]);
  await page.selectOption("#hearing", hearings[1].key);
  check("another hearing has none of them", (await fieldsNow()).map((f) => f[1]), ["", "Complaint", ""]);
  await page.fill("#q", "lsmsj");
  check("…and its own case in the blanks", (await fieldsNow()).slice(2), [["Case name", "Doe v. Roe", "from the sheet"], ["Case number", "24STCV00777", "from the sheet"]]);
  await page.selectOption("#hearing", "");
  check("no hearing: every blank is typed", (await fieldsNow()).map((f) => f[1]), ["", "", "", ""]);
  await page.keyboard.press("Control+Enter");
  await page.waitForFunction(() => /still empty/.test(document.getElementById("status").textContent));
  check("Ctrl+Enter inserts with blanks empty, and says so", await page.$eval("#status", (s) => s.textContent), "Copied. Press Ctrl+V in your draft. 4 blanks are still empty.");
  check("…italics for Word, the stars gone from the text", [/<i>\[Case name\]<\/i>/.test((await clip()).html), /\*/.test((await clip()).text)], [true, false]);

  console.log("4. a block written, changed and deleted");
  await page.click("#new");
  await page.fill("#e-name", "Sanctions request");
  await page.fill("#e-group", "Boilerplate");
  await page.fill("#e-abbr", "LS Dem");
  await page.fill("#e-text", "{{Moving party}} requests sanctions of {{Amount|$0}} against {{Opposing party}}.");
  check("its blanks are listed as it is written", await page.$eval("#e-fields", (p) => p.textContent), "Blanks in this block: Moving party, Amount, Opposing party.");
  await page.click("#e-save");
  check("a short name another block has is refused", await page.$eval("#e-status", (s) => s.textContent), '"Demurrer (placeholder)" already has the short name lsdem.');
  await page.fill("#e-abbr", "bpsanc");
  await page.click("#e-save");
  await page.waitForSelector("#pick:not([hidden])");
  check("saved, and in front", await page.$eval("#list .item.on .n", (e) => e.textContent), "Sanctions request");
  check("the placeholders stay beside it", (await names()).length, 6 + SK);
  await page.click("#edit");
  await page.fill("#e-name", "Sanctions");
  await page.keyboard.press("Control+Enter");
  await page.waitForSelector("#pick:not([hidden])");
  check("renamed", (await names()).includes("Sanctions") && !(await names()).includes("Sanctions request"), true);
  await page.reload();
  await page.waitForSelector("#list .item");
  check("kept across a restart", (await names()).includes("Sanctions"), true);
  await page.fill("#q", "bpsanc");
  await page.click("#edit");
  await page.click("#e-delete");
  check("Delete asks once more", await page.$eval("#e-delete", (b) => b.textContent), "Press again to delete");
  await page.click("#e-delete");
  await page.waitForSelector("#pick:not([hidden])");
  check("deleted", (await names()).includes("Sanctions"), false);

  console.log("5. a file of blocks");
  const file = path.join(tmp, "PDF+ Text Blocks.json");
  fs.writeFileSync(file, JSON.stringify({ blocks: [{ name: "Demurrer (placeholder)", group: "Legal standard", abbr: "lsdem", text: "My own demurrer standard for {{Moving party}}." }, { name: "Good cause", group: "Boilerplate", text: "Good cause appearing." }] }));
  const bad = path.join(tmp, "Not blocks.json");
  fs.writeFileSync(bad, "{\"hello\":1}");
  await page.click("#settings");
  check("no PDF+: the key and paste settings are not offered", await page.$eval("#p-native", (d) => d.hidden), true);
  await page.setInputFiles("#p-file", bad);
  await page.waitForFunction(() => document.getElementById("p-status").textContent);
  check("a file that is not blocks is refused", await page.$eval("#p-status", (s) => s.textContent), "Not blocks.json is not a file of text blocks.");
  await page.setInputFiles("#p-file", file);
  await page.waitForFunction(() => /added/.test(document.getElementById("p-status").textContent));
  check("same name replaced, the rest added", await page.$eval("#p-status", (s) => s.textContent), "1 added, 1 replaced.");
  await page.click("#p-done");
  await page.fill("#q", "lsdem");
  check("the imported text is the block's", await page.$eval("#preview", (p) => p.textContent), "My own demurrer standard for [Moving party].");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#settings").then(() => page.click("#p-export"))]);
  check("Export names the file with spaces", dl.suggestedFilename(), "PDF+ Text Blocks.json");

  console.log("6. tentative skeletons");
  await page.click("#p-done");
  await page.selectOption("#hearing", hearings[0].key);
  await page.fill("#q", "");
  const groupNames = async (g) => page.$$eval("#list > *", (els, g) => { const out = []; let on = false; for (const e of els) { if (e.classList.contains("group")) on = e.textContent === g; else if (on && e.classList.contains("item")) out.push(e.querySelector(".n").textContent); } return out; }, g);
  check("a group of their own, the hearing's motion first", (await groupNames("Skeleton")).slice(0, 2), ["Demurrer", "Demurrer with Motion to Strike"]);
  check("kept through the import onto the placeholders", (await groupNames("Skeleton")).length, SK);
  await page.goto(URL_ + "#skeleton");
  await page.waitForSelector("#list .item");
  check("the skeleton key: only the skeletons, the hearing's in front", [(await names()).length, await page.$eval("#list .item.on .n", (e) => e.textContent)], [SK, "Demurrer"]);
  check("its blanks are filled, so Enter is the whole insert", await fieldsNow(), [["Moving role", "Defendant", "the block's own"], ["Opposing role", "Plaintiff", "the block's own"]]);
  if (process.env.SHOT_SKELETON) await page.screenshot({ path: process.env.SHOT_SKELETON });
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => /Copied/.test(document.getElementById("status").textContent));
  const c6 = await clip();
  check("the sections, in order", c6.text.split("\n\n").filter((p) => /^[A-Z ]+(:|$)/.test(p)).map((p) => p.replace(/:.*/, "")), ["NATURE OF PROCEEDINGS", "BACKGROUND", "REQUEST FOR JUDICIAL NOTICE", "LEGAL STANDARD", "ANALYSIS", "CONCLUSION"]);
  check("the disposition line second, and last", [c6.text.split("\n\n")[1], c6.text.split("\n\n").pop()], ["The Demurrer is [ ].", "The Demurrer is [ ]."]);
  check("NATURE OF PROCEEDINGS bold in Word", /<p><b>NATURE OF PROCEEDINGS:<\/b> Hearing on Demurrer\.<\/p>/.test(c6.html), true);
  await page.selectOption("#hearing", hearings[1].key);
  check("another hearing: its own skeleton comes up", await page.$eval("#list .item.on .n", (e) => e.textContent), "Motion to Strike");
  await page.evaluate(() => { location.hash = ""; });
  await page.evaluate(() => { location.hash = "#skeleton"; });
  await page.waitForFunction(() => document.getElementById("q").value === "skeleton");
  check("the key pressed with the window open turns it to them", await page.$eval("#list .item.on .n", (e) => e.textContent), "Motion to Strike");
  await page.click("#edit");
  await page.fill("#e-text", "**NATURE OF PROCEEDINGS:** Hearing on Motion to Strike.\n\nMY OWN SECTION");
  await page.click("#e-save");
  await page.waitForSelector("#pick:not([hidden])");
  await page.reload();
  await page.waitForSelector("#list .item");
  await page.fill("#q", "skmts");
  check("a skeleton edited is the owner's, across a restart", await page.$eval("#preview", (p) => p.textContent), "NATURE OF PROCEEDINGS: Hearing on Motion to Strike.MY OWN SECTION");
  await page.fill("#q", "skfees");
  await page.click("#edit");
  await page.click("#e-delete");
  await page.click("#e-delete");
  await page.waitForSelector("#pick:not([hidden])");
  await page.reload();
  await page.waitForSelector("#list .item");
  check("one deleted stays deleted", (await groupNames("Skeleton")).includes("Motion for Attorney Fees"), false);
  await page.click("#settings");
  await page.click("#p-restore");
  check("Restore asks once more", await page.$eval("#p-restore", (b) => b.textContent), "Press again to restore");
  await page.click("#p-restore");
  check("…and says what it did", await page.$eval("#p-skeleton-status", (s) => s.textContent), "The 10 skeletons are as PDF+ ships them.");
  await page.click("#p-done");
  check("the deleted one is back", (await groupNames("Skeleton")).includes("Motion for Attorney Fees"), true);
  await page.fill("#q", "skmts");
  check("the edited one as shipped", /MY OWN SECTION/.test(await page.$eval("#preview", (p) => p.textContent)), false);
  await page.fill("#q", "good cause");
  check("the owner's own blocks untouched", await names(), ["Good cause"]);

  console.log("7. no errors");
  check("the page logged none", errors, []);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
