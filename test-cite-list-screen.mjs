// Browser test for the list of a brief's authorities for a Lexis check
// (viewer/cite-list.js, the foot of viewer/toa.js's panel, the text reader's
// § Authorities button): the panel lists each authority once in California
// Style Manual form, Copy list puts the list on the clipboard with each case's
// pin pages, and a case whose names the file holds as pseudonyms is copied by
// its reporter cite alone. And the PDF viewer's More menu switches the same
// panel on for a PDF.
//
// Run: node test-cite-list-screen.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium),
// python3 with openpyxl (to build the key) and a free port in 8130-8199 for
// python3's http.server; exits 0 with SKIP where any is missing. The case
// folder is an OPFS directory, as in test-folder-save.mjs. Every name in it is
// invented. With SHOT=<file.png> it also saves a picture of the panel.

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
try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); } catch { skip("python3 with openpyxl is needed to build the key"); }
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
const truthy = (label, v) => check(label, !!v, true);

// ── the server ───────────────────────────────────────────────────────────────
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
async function startServer() {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: REPO, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}

// ── the key, as a real .xlsx ────────────────────────────────────────────────
// On disk the exports carry the FAKES; the key turns them back on screen.
// "Ashdale" is bound on its own, so a name typed as "Ashdale" is offered.
function buildKey(rows, pinned = []) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "typed-cites-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
head = ["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"]
ws.append(head)
for r in json.loads(sys.argv[2]): ws.append(r)
pinned = json.loads(sys.argv[3])
if pinned:
    p = wb.create_sheet("Pinned (never in text)")
    p.append(head)
    for r in pinned: p.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows), JSON.stringify(pinned)]);
  return fs.readFileSync(out);
}
const KEY_BYTES = buildKey([
  ["person", "Corwin Ashdale", "Tobias Wrenfield", "", "", "spreadsheet", 4],
  ["person-token", "Ashdale", "Wrenfield", "", "", "spreadsheet", 4],
  ["entity", "Quarrow Motors", "Brindle Works", "", "", "spreadsheet", 2],
]);

const CASE = "Case List";
// On disk the brief carries the fakes: this case's own prior appeal is
// "Wrenfield v. Brindle Works", shown on screen under the real names.
const BRIEF = [
  "====== Page 1 ======",
  "MEMORANDUM OF POINTS AND AUTHORITIES",
  "Defendant demurs under Code of Civil Procedure section 430.10, subdivision (e).",
  "(See also CCP § 430.41(a); Civ. Code § 1717.)",
  "A demurrer tests the sufficiency of the complaint. (Blank v. Kirwan (1985) 39 Cal.3d 311, 318.)",
  "Leave to amend is liberally granted. (Blank, supra, 39 Cal.3d at p. 320.)",
  "====== Page 2 ======",
  "The federal rule is the same. (Smith v. Jones (9th Cir. 2015) 800 F.3d 100, 105.)",
  "This court said as much on the prior appeal. (Wrenfield v. Brindle Works (2019) 40 Cal.App.5th 200, 210.)",
  "The claim arises under Government Code section 12965. (Cal. Rules of Court, rule 3.1320(g).)",
].join("\n") + "\n";

let srv = null, browser = null;
try {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(srv.base + "/viewer/text-reader.html");
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ CASE, BRIEF, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry(CASE, { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle(CASE, { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, "Demurrer.txt", BRIEF);
    await window.__textReaderAdoptFolder(dir);
  }, { CASE, BRIEF, keyBytes: Array.from(KEY_BYTES) });
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await page.evaluate(() => window.__textReaderOpenDoc("Demurrer.txt"));
  await page.waitForFunction(() => document.querySelectorAll("#pages .tpage .page-body").length > 0);
  await page.waitForTimeout(800);
  if ((await page.getAttribute("#toa-toggle", "aria-pressed")) !== "true") await page.click("#toa-toggle");
  await page.waitForSelector("#__cl_toa .cl-toa-link");
  await page.waitForTimeout(300);

  console.log("--- the panel, in Style Manual form ---");
  const shown = await page.evaluate(() => [...document.querySelectorAll("#__cl_toa .cl-toa-link")].map((a) => a.textContent));
  check("each authority once, cases then statutes then rules", shown, [
    "Ashdale v. Quarrow Motors (2019) 40 Cal.App.5th 200",
    "Blank v. Kirwan (1985) 39 Cal.3d 311",
    "Smith v. Jones (9th Cir. 2015) 800 F.3d 100",
    "Civ. Code, § 1717",
    "Code Civ. Proc., § 430.10",
    "Code Civ. Proc., § 430.41, subd. (a)",
    "Gov. Code, § 12965",
    "Cal. Rules of Court, rule 3.1320",
  ]);
  check("a case's entry says where it is cited",
    await page.evaluate(() => [...document.querySelectorAll("#__cl_toa .cl-toa-link")].find((a) => a.textContent.startsWith("Blank")).title),
    "Cited at pages 318, 320. Open in Lexis+");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  console.log("--- Copy list ---");
  await page.click("#__cl_toa .cl-toa-foot button:has-text('Copy list')");
  await page.waitForFunction(() => /Copied/.test(document.querySelector("#__cl_toa .cl-toa-foot-note").textContent));
  check("the foot says how many", await page.textContent("#__cl_toa .cl-toa-foot-note"), "Copied 8 authorities");
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check("the list on the clipboard", clip.split("\n"), [
    "Authorities to check: Demurrer",
    "",
    "Cases (3)",
    "(2019) 40 Cal.App.5th 200, 210",
    "Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 320",
    "Smith v. Jones (9th Cir. 2015) 800 F.3d 100, 105",
    "",
    "Statutes (4)",
    "Civ. Code, § 1717",
    "Code Civ. Proc., § 430.10",
    "Code Civ. Proc., § 430.41, subd. (a)",
    "Gov. Code, § 12965",
    "",
    "Rules (1)",
    "Cal. Rules of Court, rule 3.1320",
    "",
    "1 citation is listed without the parties' names, which this file holds as pseudonyms.",
    "",
  ]);
  check("no real name of the key's on the clipboard", /Ashdale|Quarrow/.test(clip), false);

  console.log("--- Save list ---");
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#__cl_toa .cl-toa-foot button:has-text('Save list')"),
  ]);
  check("the file's name, in spaces", dl.suggestedFilename(), "Authorities to check - Demurrer.txt");
  const saved = fs.readFileSync(await dl.path(), "utf8");
  check("a box to tick a line", saved.split("\n")[4], "[ ] Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 320");
  check("…and no real name in the file", /Ashdale|Quarrow/.test(saved), false);
  check("no page errors", errors, []);

  // ── the PDF viewer: the More menu switches the panel on ──────────────────
  console.log("--- the PDF viewer ---");
  const vctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const v = await vctx.newPage();
  const verrors = [];
  v.on("pageerror", (e) => verrors.push(e.message));
  await v.goto(srv.base + "/viewer/viewer.html");
  await v.waitForFunction(() => typeof window.__pdfViewerLoadLocal === "function");
  await v.evaluate(async () => {
    const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRoman);
    const lines = [
      "MEMORANDUM OF POINTS AND AUTHORITIES",
      "Defendant demurs under Code of Civil Procedure section 430.10.",
      "A demurrer tests the complaint. (Blank v. Kirwan (1985) 39 Cal.3d 311, 318.)",
      "Leave to amend is liberally granted. (Blank, supra, 39 Cal.3d at p. 320.)",
      "The federal rule is the same. (Smith v. Jones (C.D. Cal. 2015) 100 F.Supp.3d 100, 105.)",
      "The claim arises under Government Code section 12965(b).",
    ];
    const p = pdf.addPage([612, 792]);
    lines.forEach((t, i) => p.drawText(t, { x: 72, y: 700 - i * 24, size: 12, font }));
    const top = await navigator.storage.getDirectory();
    const h = await top.getFileHandle("Demurrer Brief.pdf", { create: true });
    const w = await h.createWritable(); await w.write(await pdf.save()); await w.close();
    await window.__pdfViewerLoadLocal(await h.getFile(), h);
  });
  await v.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper").length === 1, null, { timeout: 20000 });
  await v.waitForTimeout(1500);
  check("the panel is off until asked for",
    await v.evaluate(() => { const el = document.getElementById("__cl_toa"); return !el || el.style.display === "none"; }), true);
  await v.click("#more-btn");
  await v.click("#toa-item");
  await v.waitForSelector("#__cl_toa .cl-toa-link");
  check("the menu item is ticked", await v.getAttribute("#toa-item", "aria-checked"), "true");
  check("the PDF's authorities, in form",
    await v.evaluate(() => [...document.querySelectorAll("#__cl_toa .cl-toa-link")].map((a) => a.textContent)), [
      "Blank v. Kirwan (1985) 39 Cal.3d 311",
      "Smith v. Jones (C.D.Cal. 2015) 100 F.Supp.3d 100",
      "Code Civ. Proc., § 430.10",
      "Gov. Code, § 12965, subd. (b)",
    ]);
  await v.click("#__cl_toa .cl-toa-foot button:has-text('Copy list')");
  await v.waitForFunction(() => /Copied/.test(document.querySelector("#__cl_toa .cl-toa-foot-note").textContent));
  const vclip = await v.evaluate(() => navigator.clipboard.readText());
  check("the PDF's list on the clipboard", vclip.split("\n").slice(2, 5), [
    "Cases (2)",
    "Blank v. Kirwan (1985) 39 Cal.3d 311, 318, 320",
    "Smith v. Jones (C.D.Cal. 2015) 100 F.Supp.3d 100, 105",
  ]);
  await v.click("#more-btn");
  await v.click("#toa-item");
  check("…and off again from the same item",
    await v.evaluate(() => document.getElementById("__cl_toa").style.display), "none");
  check("no viewer errors", verrors, []);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (srv) srv.stop();
}

console.log("\n" + "=".repeat(60));
console.log(`FAILURES: ${fails}`);
process.exit(fails ? 1 : 0);
