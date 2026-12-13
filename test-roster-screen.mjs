// Browser test for the party roster end to end (viewer/roster.js,
// text-reader.js "THE PARTY ROSTER", snippets-ui.js). The owner (2026-12-13),
// of "Party name roster. Pull each case's parties and roles from the caption
// once, then feed the text-block fields automatically": "do the rest".
//
//   1. a case folder opened with its own key leaves the case's parties, in
//      their real names, under the real case number; the fullest caption
//      wins over a later filing's "et al.";
//   2. the Text blocks picker fills a blank named for a role for that case's
//      hearing, offers the parties on the other blanks, and gives another
//      case's hearing none of them;
//   3. the folder is not read again until its documents change;
//   4. a folder with no key leaves nothing (its stand-ins are not parties).
//
// Run: node test-roster-screen.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3 with
// openpyxl (the key) and a free port in 8130-8199; exits 0 with SKIP where
// any is missing. Every word is invented. With SHOT=<path> it saves a picture
// of the picker there.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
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

// On disk the exports carry the FAKES (Quistrell, Norvane, 23STZV09876); the
// key turns them back (Marchetti, Helix, 23STCV01234).
function buildKeyXlsx(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "roster-")), "pseudonym_key.xlsx");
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
  ["entity", "Helix Dynamics, Inc.", "Norvane Systems, Inc.", "", "", "spreadsheet", 4],
  ["entity", "Tidewater Auto Group, LLC", "Brackwell Motor Group, LLC", "", "", "spreadsheet", 3],
  ["case number", "23STCV01234", "23STZV09876", "", "", "spreadsheet", 3],
]);
const COMPLAINT = [
  "====== Page 1 ======",
  " 1  DANA WHITAKER (SBN 123456)",
  " 2  Attorneys for Plaintiff",
  " 3                SUPERIOR COURT OF THE STATE OF CALIFORNIA",
  " 4                      COUNTY OF LOS ANGELES",
  " 5  ORLENA QUISTRELL, an individual,       )  Case No. 23STZV09876",
  " 6                                         )",
  " 7                Plaintiff,               )  COMPLAINT FOR DAMAGES",
  " 8        vs.                               )",
  " 9  NORVANE SYSTEMS, INC., a California    )",
  "10  corporation; BRACKWELL MOTOR GROUP,    )",
  "11  LLC, a California limited liability    )",
  "12  company; and DOES 1 to 50, inclusive,  )",
  "13                Defendants.              )",
  "14  _______________________________________)",
  "15  Plaintiff alleges as follows.",
].join("\n") + "\n";
const DEMURRER = COMPLAINT.split("\n").slice(0, 9).concat([
  " 9  NORVANE SYSTEMS, INC., et al.,         )  DEMURRER TO COMPLAINT",
  "10                Defendants.              )",
  "11  _______________________________________)",
]).join("\n") + "\n";

const browser = await launchBrowser(chromium, CHROME);
try {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderRoster);
  const adopt = (name, docs, keyBytes) => page.evaluate(async ({ name, docs, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry(name, { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle(name, { create: true });
    const put = async (d, n, data) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    if (keyBytes) await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    for (const [n, body] of Object.entries(docs)) await put(text, n, body);
    window.__case = dir;
    await window.__textReaderAdoptFolder(dir);
  }, { name, docs, keyBytes });
  const rosters = () => page.evaluate(() => JSON.parse(localStorage.getItem("pdfplusRosters") || "{}"));

  console.log("1. a case folder with its key");
  await page.evaluate(() => localStorage.clear());
  await adopt("Case Roster Screen", { "Demurrer.txt": DEMURRER, "Complaint.txt": COMPLAINT }, Array.from(KEY_BYTES));
  await page.waitForFunction(() => !!localStorage.getItem("pdfplusRosters"), null, { timeout: 20000 });
  const got = await rosters();
  check("kept under the REAL case number alone", Object.keys(got), ["23STCV01234"]);
  check("the parties in their real names, the fullest caption's", got["23STCV01234"].parties, [
    { name: "Orlena Marchetti", role: "Plaintiff" },
    { name: "Helix Dynamics, Inc.", role: "Defendant" },
    { name: "Tidewater Auto Group, LLC", role: "Defendant" },
  ]);
  check("nothing of it written into the case folder", await page.evaluate(async () => { const n = []; for await (const [k] of window.__case.entries()) n.push(k); return n.sort(); }), ["Text Files", "pseudonym_key.xlsx"]);

  console.log("2. the picker");
  const DAY = new Date(); DAY.setHours(0, 0, 0, 0); DAY.setDate(DAY.getDate() + 2);
  const hearings = [
    { key: "23STCV01234|" + DAY.getTime() + "|demurrer", caseName: "Marchetti v. Helix Dynamics, Inc.", caseNumber: "23STCV01234", motion: "Demurrer", date: DAY.getTime() },
    { key: "24STCV00777|" + DAY.getTime() + "|motion to strike", caseName: "Doe v. Roe", caseNumber: "24STCV00777", motion: "Motion to strike", date: DAY.getTime() },
  ];
  const pick = await context.newPage();
  pick.on("pageerror", (e) => errors.push(e.message));
  await pick.setViewportSize({ width: 860, height: 600 });
  await pick.goto(`http://127.0.0.1:${port}/viewer/snippets.html`);
  await pick.evaluate((h) => {
    localStorage.setItem("pdfplusSnippetHearings", JSON.stringify(h));
    localStorage.setItem("pdfplusSnippetHearing", h[0].key);
    localStorage.setItem("pdfplusSnippets", JSON.stringify({ blocks: [{ id: "t1", name: "Parties", abbr: "par", group: "Test", text: "{{Plaintiff}} sues {{Defendants}}. {{Moving party}} demurs in {{Case number}}." }] }));
  }, hearings);
  await pick.reload();
  await pick.waitForSelector("#list .item");
  await pick.fill("#q", "par"); // the test's block, not the built-in skeletons listed beside it
  const fieldsNow = () => pick.$$eval("#fields .cell", (cells) => cells.map((c) => [c.previousElementSibling.textContent, c.querySelector("input").value, c.querySelector(".from").textContent, c.querySelector("input").getAttribute("list") || ""]));
  check("a role's blank is filled from the caption; who moves is offered, not filled", await fieldsNow(), [
    ["Plaintiff", "Orlena Marchetti", "from the caption", "party-names"],
    ["Defendants", "Helix Dynamics, Inc. and Tidewater Auto Group, LLC", "from the caption", "party-names"],
    ["Moving party", "", "", "party-names"],
    ["Case number", "23STCV01234", "from the sheet", ""],
  ]);
  check("the names offered", await pick.$$eval("#party-names option", (o) => o.map((x) => x.value)), ["Orlena Marchetti", "Helix Dynamics, Inc.", "Tidewater Auto Group, LLC", "Helix Dynamics, Inc. and Tidewater Auto Group, LLC"]);
  check("the line naming them", await pick.$eval("#parties", (p) => p.hidden ? "" : p.textContent), "Plaintiff: Orlena Marchetti · Defendants: Helix Dynamics, Inc. and Tidewater Auto Group, LLC");
  if (process.env.SHOT) { await pick.fill("#f2", "Helix"); await pick.screenshot({ path: process.env.SHOT }); await pick.fill("#f2", ""); }
  await pick.selectOption("#hearing", hearings[1].key);
  check("another case's hearing has none of them", [(await fieldsNow()).map((f) => f[1]), await pick.$eval("#parties", (p) => p.hidden), await pick.$$eval("#party-names option", (o) => o.length)], [["", "", "", "24STCV00777"], true, 0]);
  await pick.selectOption("#hearing", "");
  check("no hearing: none", (await fieldsNow()).map((f) => f[1]), ["", "", "", ""]);
  await pick.close();

  console.log("3. once");
  check("the same folder is not read again", await page.evaluate(() => window.__textReaderRoster()), null);
  await page.evaluate(async (body) => {
    const t = await window.__case.getDirectoryHandle("Text Files");
    const w = await (await t.getFileHandle("Opposition.txt", { create: true })).createWritable(); await w.write(body); await w.close();
    await window.__textReaderAdoptFolder(window.__case);
  }, DEMURRER);
  await page.waitForFunction(() => { try { return /^3:/.test(Object.values(JSON.parse(localStorage.getItem("pdfplusRosterSeen")))[0].sig); } catch { return false; } }, null, { timeout: 20000 });
  check("a new document: read again, the fuller roster kept", (await rosters())["23STCV01234"].parties.length, 3);

  console.log("4. a folder with no key");
  await page.evaluate(() => { localStorage.removeItem("pdfplusRosters"); localStorage.removeItem("pdfplusRosterSeen"); });
  await page.reload();
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderRoster);
  await adopt("Case Roster No Key", { "Complaint.txt": COMPLAINT }, null);
  await page.waitForTimeout(3000);
  check("the stand-ins are not taken for the parties", [await rosters(), await page.evaluate(() => window.__textReaderRoster())], [{}, null]);

  console.log("5. no errors");
  check("the pages logged none", errors, []);
} finally {
  await browser.close().catch(() => {});
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
