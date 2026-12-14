// Browser test for the text reader's ⚖ Objections (viewer/text-reader.js
// "OBJECTIONS", viewer/objections.js). The owner (2026-12-13), of "List
// objections by number with blank Sustained/Overruled boxes, then export the
// list in house form": "do it".
//
//   1. a case folder shows ⚖ Objections, and the grid lists the document
//      named for objections a row each, in the real names;
//   2. a box rules a row; one stated ground is taken with Sustained, and two
//      wait to be ticked; the keys rule the row in front;
//   3. the rulings are kept in Objection Rulings.json in the case folder, in
//      the pseudonyms, a name typed into the grid included;
//   4. Copy rulings is the house list, in the pseudonyms, the unruled skipped;
//   5. the number shows the objection in the document;
//   6. the rulings are there when the folder is opened again; Overrule the
//      rest and its Undo; the Text Files folder opened alone has no button.
//
// Run: node test-objections-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3
// with openpyxl (the key) and a free port in 8130-8199; exits 0 with SKIP
// where any is missing. Every word is invented. With OBJ_SHOT=<path> it saves
// a picture of the grid there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import { TABLE, PROSE } from "./test-objections-fixtures.mjs";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
function skip(why) { console.log(`SKIP: ${why}`); process.exit(0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
if (!fs.existsSync(CHROME)) skip("Chromium is not installed at " + CHROME);
try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); } catch { skip("python3 with openpyxl is not available"); }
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
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

// On disk the exports carry the FAKES (Quistrell, Rennick); the key turns
// them back on screen (Marchetti, Lindqvist).
function buildKeyXlsx(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "objections-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
rows = json.loads(sys.argv[2])
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in rows: ws.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows)]);
  return fs.readFileSync(out);
}
const KEY_BYTES = buildKeyXlsx([
  ["person", "Orlena Marchetti", "Orlena Quistrell", "", "", "spreadsheet", 6],
  ["person-token", "Marchetti", "Quistrell", "", "", "spreadsheet", 6],
  ["person-token", "Lindqvist", "Rennick", "", "", "spreadsheet", 4],
]);
const exportOf = (pages) => pages.map((lines, i) => [`====== Page ${i + 1} ======`, ...lines].join("\n")).join("\n") + "\n";
const OBJ = "Defendants Objections to Quistrell Declaration.txt";
const OBJ2 = "Plaintiffs Objections to Evidence.txt";
const DOCS = {
  "Complaint.txt": "====== Page 1 ======\n 1  Orlena Quistrell alleges as follows.\n",
  [OBJ]: exportOf(TABLE),
  [OBJ2]: exportOf(PROSE),
};

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.OBJ_SHOT ? 2 : 1 })).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__copied = [];
    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } }); } catch { /* the page's own */ }
  });
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ DOCS, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry("Case Objections Screen", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Objections Screen", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    for (const [name, body] of Object.entries(DOCS)) await put(text, name, body);
    window.__case = dir;
    window.__text = text;
    await window.__textReaderAdoptFolder(dir);
  }, { DOCS, keyBytes: Array.from(KEY_BYTES) });
  await page.waitForFunction(() => !document.getElementById("obj-btn").hidden, null, { timeout: 15000 });
  await page.evaluate(() => window.__textReaderOpenDoc("Complaint.txt"));
  await page.waitForFunction(() => /Marchetti/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });

  const kept = () => page.evaluate(async () => {
    try { return JSON.parse(await (await (await window.__case.getFileHandle("Objection Rulings.json")).getFile()).text()); } catch { return null; }
  });
  const settle = async () => { await page.waitForTimeout(250); };
  const row = (n) => page.locator(`#obj-pop .ob-row[data-id="${n}"]`);
  const boxes = (n) => row(n).locator(".ob-check").evaluateAll((els) => els.map((e) => e.getAttribute("aria-checked")));

  console.log("1. the grid");
  await page.evaluate(() => document.getElementById("obj-btn").click());
  await page.waitForSelector("#obj-pop .ob-row");
  check("the document named for objections is the one shown", await page.locator("#obj-pop .ob-doc").inputValue(), OBJ);
  check("a row for each objection", await page.locator("#obj-pop .ob-row .ob-go").allTextContents(), ["1", "2", "3", "4"]);
  check("nothing ruled on yet", await page.locator("#obj-pop .ob-count").textContent(), "0 of 4 ruled on");
  check("the evidence in the real names", await row(1).locator(".ob-ev").inputValue(), "Marchetti Decl., ¶ 4");
  check("the material in the real names", /^Marchetti Declaration, Paragraph 4: "I saw the dispatcher/.test(await row(1).locator(".ob-mat .ob-text").textContent()), true);
  check("the grounds asserted", await row(1).locator(".ob-grd .ob-text").textContent(), "Lacks foundation; lacks personal knowledge. (Evid. Code, sections 403, 702.)");
  check("every box blank", await boxes(1), ["false", "false", "false"]);
  check("no file is written for looking", await kept(), null);

  console.log("2. ruling");
  await row(1).locator(".ob-check").nth(1).click();
  await settle();
  check("Overruled is ticked", await boxes(1), ["false", "true", "false"]);
  check("the count moves", await page.locator("#obj-pop .ob-count").textContent(), "1 of 4 ruled on");
  await row(3).focus();
  await page.keyboard.press("s");
  await settle();
  check("S sustains the row in front", await boxes(3), ["true", "false", "false"]);
  check("two grounds stated: neither is ticked for him", await row(3).locator(".ob-chip").evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute("aria-pressed")])), [["Hearsay", "false"], ["Lacks authentication", "false"]]);
  await page.keyboard.press("1");
  await settle();
  check("1 ticks the first ground, and the line it will print shows", await row(3).locator(".ob-said").getAttribute("placeholder"), "Hearsay. (Evid. Code, § 1200.)");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("p");
  await settle();
  check("↓ then P: the next row, in part", await boxes(4), ["false", "false", "true"]);
  await row(4).locator(".ob-said").fill("Sustained as to what everyone agreed, which is hearsay (Evid. Code, § 1200); otherwise overruled");
  await row(4).locator(".ob-said").press("Tab");
  await settle();
  await row(3).locator(".ob-ev").fill("Marchetti Decl., ¶ 9 (the insurer's letter)");
  await row(3).locator(".ob-ev").press("Tab");
  await settle();
  if (process.env.OBJ_SHOT) await page.screenshot({ path: process.env.OBJ_SHOT });

  console.log("3. kept in the case folder, in the pseudonyms");
  const file = await kept();
  check("the rulings", file && file.docs[OBJ].rulings, {
    1: { ruling: "overruled" },
    3: { ruling: "sustained", grounds: ["hearsay"], evidence: "Quistrell Decl., ¶ 9 (the insurer's letter)" },
    4: { ruling: "part", text: "Sustained as to what everyone agreed, which is hearsay (Evid. Code, § 1200); otherwise overruled" },
  });
  check("no real name in the file", /Marchetti|Lindqvist/.test(JSON.stringify(file)), false);
  check("nothing is written into Text Files", await page.evaluate(async () => { const out = []; for await (const [n] of window.__text.entries()) out.push(n); return out.sort(); }), Object.keys(DOCS).sort());

  console.log("4. Copy rulings");
  await page.locator("#obj-pop button.primary").click();
  await page.waitForFunction(() => window.__copied.length > 0);
  check("the house list, the unruled skipped, in the pseudonyms", (await page.evaluate(() => window.__copied.pop())).split("\n"), [
    "EVIDENTIARY OBJECTIONS",
    "",
    "Objection 1 (Quistrell Decl., ¶ 4). Overruled.",
    "Objection 3 (Quistrell Decl., ¶ 9 (the insurer's letter)). Sustained. Hearsay. (Evid. Code, § 1200.)",
    "Objection 4 (Quistrell Decl., ¶ 12). Sustained in part and overruled in part. Sustained as to what everyone agreed, which is hearsay (Evid. Code, § 1200); otherwise overruled.",
    "",
  ]);
  check("the note says so", await page.locator("#obj-pop .ob-note").textContent(), "Copied: 3 lines under EVIDENTIARY OBJECTIONS, in the pseudonyms.");

  console.log("5. the other document, and the objection in its place");
  await page.locator("#obj-pop .ob-doc").selectOption(OBJ2);
  await page.waitForFunction(() => document.querySelectorAll("#obj-pop .ob-row").length === 3);
  check("its rows", await page.locator("#obj-pop .ob-row .ob-ev").evaluateAll((els) => els.map((e) => e.value)), ["Lindqvist Decl., 3:4-9", "Lindqvist Decl., Ex. 7", "Ollenburg Depo., 45:3-46:2"]);
  await page.locator("#obj-pop .ob-doc").selectOption(OBJ);
  await page.waitForFunction(() => document.querySelectorAll("#obj-pop .ob-row").length === 4);
  await row(4).locator(".ob-go").click();
  await page.waitForFunction(() => /Everyone/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  check("the document is opened at the objection's page", await page.evaluate(() => {
    const secs = [...document.querySelectorAll("#pages .tpage")];
    const at = secs.find((s) => /Everyone/.test(s.textContent));
    const r = at ? at.getBoundingClientRect() : null;
    return !!r && r.top < window.innerHeight && r.bottom > 0;
  }), true);

  console.log("6. opened again; Overrule the rest; the Text Files folder alone");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__case));
  await page.waitForTimeout(1200);
  if (await page.locator("#obj-pop").isHidden()) await page.evaluate(() => document.getElementById("obj-btn").click());
  await page.waitForSelector("#obj-pop .ob-row");
  check("the rulings are there", [await boxes(1), await boxes(3), await boxes(4)], [["false", "true", "false"], ["true", "false", "false"], ["false", "false", "true"]]);
  check("the typed evidence, in the real names", await row(3).locator(".ob-ev").inputValue(), "Marchetti Decl., ¶ 9 (the insurer's letter)");
  check("the first row not ruled on is in front", await page.evaluate(() => document.activeElement.dataset.id), "2");
  await page.locator("#obj-pop .ob-btns button", { hasText: "Overrule the rest" }).click();
  await page.waitForFunction(() => /overruled\./.test(document.querySelector("#obj-pop .ob-note").textContent));
  check("the one left is overruled", await page.locator("#obj-pop .ob-count").textContent(), "4 of 4 ruled on");
  await page.locator("#obj-pop .ob-note button").click();
  await page.waitForFunction(() => /Taken back/.test(document.querySelector("#obj-pop .ob-note").textContent));
  check("Undo takes it back", [await page.locator("#obj-pop .ob-count").textContent(), await boxes(2)], ["3 of 4 ruled on", ["false", "false", "false"]]);
  await settle();
  check("…in the file too", Object.keys((await kept()).docs[OBJ].rulings), ["1", "3", "4"]);
  await page.keyboard.press("Escape");
  check("Esc shuts the grid", await page.locator("#obj-pop").isHidden(), true);
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__text));
  await page.waitForTimeout(1500);
  check("no button on the Text Files folder", await page.evaluate(() => document.getElementById("obj-btn").hidden), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
