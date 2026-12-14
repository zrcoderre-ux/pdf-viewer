// Browser test for the text reader's 🏛 Judicial notice (viewer/text-reader.js
// "JUDICIAL NOTICE", viewer/judicial-notice.js). The owner (2026-12-13), of
// "Request for judicial notice grid. Like the objection grid, list each RJN
// item with Granted/Denied and export it in your list form": "do the rest".
//
//   1. a case folder shows 🏛 Judicial notice, and the grid lists the request
//      a row an item, in the real names;
//   2. a box rules a row; one cited provision is taken with Granted, and two
//      wait to be ticked; a denial takes a reason; the keys rule the row;
//   3. the rulings are kept in Judicial Notice Rulings.json in the case
//      folder, in the pseudonyms, and the Objections file is not touched;
//   4. Copy rulings is the list, in the pseudonyms, the unruled skipped;
//   5. the rulings are there when the folder is opened again; Grant the rest
//      and its Undo; the Text Files folder opened alone has no button.
//
// Run: node test-judicial-notice-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3
// with openpyxl (the key) and a free port in 8200-8259; exits 0 with SKIP
// where any is missing. Every word is invented. With JN_SHOT=<path> it saves
// a picture of the grid there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser-for-tests.mjs";
import { NUMBERED, EXHIBITS } from "./test-judicial-notice-fixtures.mjs";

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
for (let p = 8200; p <= 8259; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8200-8259");
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
for (let k = 0; k < 80; k++) {
  const up = await new Promise((r) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); r(true); }); c.on("error", () => r(false)); });
  if (up) break;
  await new Promise((r) => setTimeout(r, 100));
}

// On disk the exports carry the FAKES (Quistrell, Rennick); the key turns
// them back on screen (Marchetti, Lindqvist).
function buildKeyXlsx(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "judicial-notice-")), "pseudonym_key.xlsx");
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
const RJN = "Defendants Request for Judicial Notice.txt";
const RJN2 = "Plaintiffs RJN.txt";
const DOCS = {
  "Complaint.txt": "====== Page 1 ======\n 1  Orlena Quistrell alleges as follows.\n",
  [RJN]: exportOf(NUMBERED),
  [RJN2]: exportOf(EXHIBITS),
};

const browser = await launchBrowser(chromium, CHROME);
try {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.JN_SHOT ? 2 : 1 })).newPage();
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
    try { await top.removeEntry("Case Judicial Notice Screen", { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle("Case Judicial Notice Screen", { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    for (const [name, body] of Object.entries(DOCS)) await put(text, name, body);
    window.__case = dir;
    window.__text = text;
    await window.__textReaderAdoptFolder(dir);
  }, { DOCS, keyBytes: Array.from(KEY_BYTES) });
  await page.waitForFunction(() => !document.getElementById("jn-btn").hidden, null, { timeout: 15000 });
  await page.evaluate(() => window.__textReaderOpenDoc("Complaint.txt"));
  await page.waitForFunction(() => /Marchetti/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });

  const kept = (name = "Judicial Notice Rulings.json") => page.evaluate(async (name) => {
    try { return JSON.parse(await (await (await window.__case.getFileHandle(name)).getFile()).text()); } catch { return null; }
  }, name);
  const settle = async () => { await page.waitForTimeout(250); };
  const row = (n) => page.locator(`#jn-pop .ob-row[data-id="${n}"]`);
  const boxes = (n) => row(n).locator(".ob-check").evaluateAll((els) => els.map((e) => e.getAttribute("aria-checked")));
  const chips = (n) => row(n).locator(".ob-chip").evaluateAll((els) => els.map((e) => [e.textContent, e.getAttribute("aria-pressed")]));

  console.log("1. the grid");
  await page.evaluate(() => document.getElementById("jn-btn").click());
  await page.waitForSelector("#jn-pop .ob-row");
  check("the document named for judicial notice is the one shown", await page.locator("#jn-pop .ob-doc").inputValue(), RJN);
  check("a row for each item", await page.locator("#jn-pop .ob-row .ob-go").allTextContents(), ["1", "2", "3", "4"]);
  check("nothing ruled on yet", await page.locator("#jn-pop .ob-count").textContent(), "0 of 4 ruled on");
  check("what the item is", await row(1).locator(".ob-ev").inputValue(), "Ex. A, Complaint");
  check("the item in the real names", /^The Complaint filed in Marchetti v\. Halvorsen Freight/.test(await row(1).locator(".ob-mat .ob-text").textContent()), true);
  check("the basis stated", await row(2).locator(".ob-grd .ob-text").textContent(), "Judicial notice is proper under Evidence Code section 452, subdivisions (c) and (h).");
  check("an item that states none shows what the request cites", await row(3).locator(".ob-grd .ob-text").textContent(), "Cited by the request: Evid. Code, §§ 452, subds. (c), (d), (h), 453");
  check("every box blank", await boxes(1), ["false", "false", "false"]);
  check("no file is written for looking", await kept(), null);
  check("the grid is laid out as the Objections grid is", await page.evaluate(() => { const p = document.getElementById("jn-pop"); const cs = getComputedStyle(p); return [cs.position, cs.display, p.offsetWidth > 900]; }), ["fixed", "flex", true]);

  console.log("2. ruling");
  await row(1).locator(".ob-check").nth(0).click();
  await settle();
  check("Granted is ticked", await boxes(1), ["true", "false", "false"]);
  check("the one provision cited is taken with it", await chips(1), [["§ 452(d) Court records", "true"]]);
  check("…and the line it will print shows", await row(1).locator(".ob-said").getAttribute("placeholder"), "(Evid. Code, § 452, subd. (d).)");
  check("the count moves", await page.locator("#jn-pop .ob-count").textContent(), "1 of 4 ruled on");
  await row(2).focus();
  await page.keyboard.press("g");
  await settle();
  check("G grants the row in front; two cited, neither ticked for him", await chips(2), [["§ 452(c) Official acts", "false"], ["§ 452(h) Not reasonably subject to dispute", "false"]]);
  await page.keyboard.press("1");
  await settle();
  check("1 ticks the first", await row(2).locator(".ob-said").getAttribute("placeholder"), "(Evid. Code, § 452, subd. (c).)");
  await row(2).locator(".ob-ev").fill("Ex. B, Marchetti Grant Deed");
  await row(2).locator(".ob-ev").press("Tab");
  await settle();
  await row(3).focus();
  await page.keyboard.press("d");
  await settle();
  check("D denies; the reasons are offered", await chips(3), [["Irrelevant", "false"], ["Not a proper subject", "false"]]);
  await page.keyboard.press("1");
  await settle();
  check("…and 1 ticks one", await row(3).locator(".ob-said").getAttribute("placeholder"), "Not relevant to the disposition of the motion.");
  if (process.env.JN_SHOT) await page.screenshot({ path: process.env.JN_SHOT });

  console.log("3. kept in the case folder, in the pseudonyms");
  const file = await kept();
  check("the rulings", file && file.docs[RJN].rulings, {
    1: { ruling: "granted", bases: ["452d"] },
    2: { ruling: "granted", bases: ["452c"], label: "Ex. B, Quistrell Grant Deed" },
    3: { ruling: "denied", reason: "irrelevant" },
  });
  check("no real name in the file", /Marchetti|Lindqvist/.test(JSON.stringify(file)), false);
  check("the Objections file is not made", await kept("Objection Rulings.json"), null);
  check("nothing is written into Text Files", await page.evaluate(async () => { const out = []; for await (const [n] of window.__text.entries()) out.push(n); return out.sort(); }), Object.keys(DOCS).sort());

  console.log("4. Copy rulings");
  await page.locator("#jn-pop button.primary").click();
  await page.waitForFunction(() => window.__copied.length > 0);
  check("the list, the unruled skipped, in the pseudonyms", (await page.evaluate(() => window.__copied.pop())).split("\n"), [
    "REQUEST FOR JUDICIAL NOTICE",
    "",
    "Request 1 (Ex. A, Complaint). Granted. (Evid. Code, § 452, subd. (d).)",
    "Request 2 (Ex. B, Quistrell Grant Deed). Granted. (Evid. Code, § 452, subd. (c).)",
    "Request 3. Denied. Not relevant to the disposition of the motion.",
    "",
  ]);
  check("the note says so", await page.locator("#jn-pop .ob-note").textContent(), "Copied: 3 lines under REQUEST FOR JUDICIAL NOTICE, in the pseudonyms.");
  await page.locator("#jn-pop .ob-doc").selectOption(RJN2);
  await page.waitForFunction(() => document.querySelectorAll("#jn-pop .ob-row").length === 2);
  check("the other request, by exhibit", await page.locator("#jn-pop .ob-row .ob-go").allTextContents(), ["Ex. 1", "Ex. 2"]);
  check("…its names real on screen", await row("x:2").locator(".ob-ev").inputValue(), "Declaration of Tobias Lindqvist");
  await page.locator("#jn-pop .ob-doc").selectOption(RJN);
  await page.waitForFunction(() => document.querySelectorAll("#jn-pop .ob-row").length === 4);

  console.log("5. opened again; Grant the rest; the Text Files folder alone");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__case));
  await page.waitForTimeout(1200);
  if (await page.locator("#jn-pop").isHidden()) await page.evaluate(() => document.getElementById("jn-btn").click());
  await page.waitForSelector("#jn-pop .ob-row");
  check("the rulings are there", [await boxes(1), await boxes(2), await boxes(3)], [["true", "false", "false"], ["true", "false", "false"], ["false", "true", "false"]]);
  check("the typed label, in the real names", await row(2).locator(".ob-ev").inputValue(), "Ex. B, Marchetti Grant Deed");
  check("the first row not ruled on is in front", await page.evaluate(() => document.activeElement.dataset.id), "4");
  await page.locator("#jn-pop .ob-btns button", { hasText: "Grant the rest" }).click();
  await page.waitForFunction(() => /granted\./.test(document.querySelector("#jn-pop .ob-note").textContent));
  check("the one left is granted, on the provision it cites", [await page.locator("#jn-pop .ob-count").textContent(), await chips(4)], ["4 of 4 ruled on", [["§ 452(d) Court records", "true"]]]);
  await page.locator("#jn-pop .ob-note button").click();
  await page.waitForFunction(() => /Taken back/.test(document.querySelector("#jn-pop .ob-note").textContent));
  check("Undo takes it back", [await page.locator("#jn-pop .ob-count").textContent(), await boxes(4)], ["3 of 4 ruled on", ["false", "false", "false"]]);
  await settle();
  check("…in the file too", Object.keys((await kept()).docs[RJN].rulings), ["1", "2", "3"]);
  await page.keyboard.press("Escape");
  check("Esc shuts the grid", await page.locator("#jn-pop").isHidden(), true);
  await page.evaluate(() => document.getElementById("obj-btn").click());
  await page.waitForSelector("#obj-pop .ob-empty, #obj-pop .ob-row");
  check("the Objections grid still opens beside it", await page.evaluate(() => getComputedStyle(document.getElementById("obj-pop")).position), "fixed");
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__textReaderAdoptFolder(window.__text));
  await page.waitForTimeout(1500);
  check("no button on the Text Files folder", await page.evaluate(() => document.getElementById("jn-btn").hidden), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
