// Tests for the cases Home lists with no hearing date, added by number
// (viewer/undated-cases.js; pwa/app-web.js, "Home: cases with no hearing
// date"). The owner (2026-12-18): "Add the ability to add a case by case
// number, these are for when tings don't have ahearing date, usually a
// minor's compromise application or good faith settlement application. It
// should then pull the case info from ecourt by searching for that case number."
//
//   1. the list: numbers read as eCourt writes them, no case twice, a link
//      kept only where it is a case page's;
//   2. what goes to E-Court Suite (`cases`) and how its answer reads;
//   3. Home: Add case writes the number into PDF+ Hearings Sheet.json beside
//      the sheet's hearings, opens the lookup page, and lists the case under
//      No hearing date as E-Court Suite read it; Done and Remove.
//
// Run: node test-undated-cases.mjs   (from the repo root). Part 3 needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium),
// python3 with openpyxl, bash and a free port in 8200-8260, and is skipped
// where any is missing. Every word is invented. With UNDATED_SHOT_DIR=<dir>
// it saves pictures of Home there, dark and light.

import { spawn, execFileSync } from "node:child_process";
import os from "node:os";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as U from "./viewer/undated-cases.js";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = process.env.UNDATED_SHOT_DIR || "";
let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

console.log("1. the list");
check("number tidied", U.normCaseNumber(" 24stcv-01234 "), "24STCV01234");
check("older number", U.normCaseNumber("BC123456"), "BC123456");
check("not a number", U.normCaseNumber("Doe v. Roe"), "");
let r = U.addCase([], { caseNumber: "24stcv01234", kind: "minor" }, 5);
check("added", r, { list: [{ caseNumber: "24STCV01234", kind: "minor", added: 5, url: "", done: 0 }], error: "" });
check("not twice", U.addCase(r.list, { caseNumber: "24STCV01234" }).error, "24STCV01234 is already on the list.");
check("bad number said", !!U.addCase([], { caseNumber: "hello" }).error, true);
check("an address off eCourt refused", !!U.addCase([], { caseNumber: "24STCV01234", url: "https://example.com/case?id=1" }).error, true);
// The owner, 2026-12-21: a case page's address was refused; its caseid= is
// eCourt's own number. Any eCourt address is taken, and one not in the
// case?id= form goes to E-Court Suite whole.
const pasted = " https://civil.lacourt.org/ecourt/ecms/caseView?caseid=555&tab=1 ";
r = U.addCase([], { caseNumber: "24STCV01234", url: pasted });
check("a caseid= address taken", [r.error, r.list[0] && r.list[0].url], ["", "https://civil.lacourt.org/ecourt/ecms/caseView?caseid=555&tab=1"]);
check("…sent whole, no id read off it", U.casesForFile(r.list), [{ caseNumber: "24STCV01234", kind: "", url: "https://civil.lacourt.org/ecourt/ecms/caseView?caseid=555&tab=1" }]);
// The owner's own case page address (2026-12-21): …/ecourt/ecms/case?caseId=<n>.
const real = "https://civil.lacourt.org/ecourt/ecms/case?caseId=1234567";
r = U.addCase([], { caseNumber: "24STCV01234", url: real });
check("his case page address taken, sent whole", [r.error, U.casesForFile(r.list)], ["", [{ caseNumber: "24STCV01234", kind: "", url: real }]]);
check("caseId= is not read as the plain id", U.caseIdOfLink(real), "");
check("the case?id= form gives its id", U.caseIdOfLink("https://civil.lacourt.org/ecourt/ecms/case?formId=279&id=4242"), "4242");
check("no scheme still taken", U.ecourtLink("civil.lacourt.org/ecourt/ecms/case?id=7"), "https://civil.lacourt.org/ecourt/ecms/case?id=7");
check("parse drops junk and doubles", U.parseList(JSON.stringify([{ caseNumber: "24STCV01234", kind: "gfs" }, { caseNumber: "24stcv01234" }, { caseNumber: "x" }, null])).map((c) => c.caseNumber + ":" + c.kind), ["24STCV01234:gfs"]);
check("parse of nothing", U.parseList(null), []);
// The owner, 2026-12-21: describe the motion of an Other case.
r = U.addCase([], { caseNumber: "24STCV01234", kind: "", motion: "  Petition for writ\n of mandate " }, 5);
check("an Other case keeps its motion", [r.list[0].motion, U.motionOf(r.list[0], null)], ["Petition for writ of mandate", "Petition for writ of mandate"]);
check("…a kind's case does not", U.addCase([], { caseNumber: "24STCV01234", kind: "gfs", motion: "x" }).list[0].motion, undefined);
check("…kept through a parse", U.parseList(JSON.stringify(r.list))[0].motion, "Petition for writ of mandate");
check("Other with none: the paper found, else Other", [U.motionOf({ kind: "" }, { petition: { name: "Motion to Seal" } }), U.motionOf({ kind: "" }, null)], ["Motion to Seal", "Other"]);

console.log("2. E-Court Suite's side");
const list = [
  { caseNumber: "24STCV01234", kind: "minor", added: 1, url: "", done: 0 },
  { caseNumber: "25STCV05555", kind: "gfs", added: 2, url: "https://civil.lacourt.org/ecourt/ecms/case?id=4242", done: 0 },
  { caseNumber: "23STCV07777", kind: "", added: 3, url: "", done: 9 },
];
check("cases for the file (done left out, id from a link)", U.casesForFile(list), [{ caseNumber: "24STCV01234", kind: "minor" }, { caseNumber: "25STCV05555", kind: "gfs", caseId: "4242" }]);
const ok = { caseNumber: "24STCV01234", state: "ok", caseId: "999", url: "https://civil.lacourt.org/ecourt/ecms/case?id=999", name: "JANE DOE, a minor vs RICHARD ROE",
  petition: { name: "Petition to Approve Compromise of Minor", filed: "2026-11-03" }, opposition: null, reply: null, hearings: [], latest: [{ name: "Petition to Approve Compromise of Minor", filed: "2026-11-03" }], at: 7 };
check("not answered yet", U.caseView(list[0], undefined).state, "waiting");
let v = U.caseView(list[0], ok);
check("read", [v.state, v.name, v.papers.map((p) => `${p.label}: ${p.text}`)], ["ok", "JANE DOE, a minor vs RICHARD ROE", ["Petition: Filed 11/3", "Opposition: None"]]);
v = U.caseView(list[0], Object.assign({}, ok, { opposition: { name: "Objection", filed: "2026-11-20" }, hearings: [{ type: "Hearing on Petition", day: "2027-01-15" }] }));
check("an opposition and a hearing set", [v.papers.map((p) => `${p.label}: ${p.text}`), v.hearing], [["Petition: Filed 11/3", "Opposition: Filed 11/20", "Reply: None"], "Hearing set 1/15: Hearing on Petition"]);
check("nothing on the docket", U.caseView(list[0], Object.assign({}, ok, { petition: null })).papers.map((p) => `${p.label}: ${p.text}`), ["Minor's compromise: Not on the docket"]);
check("not found", U.caseView(list[0], { caseNumber: "24STCV01234", state: "notfound" }).state, "missing");
check("a link pasted since the look waits for the next", U.caseView(list[1], Object.assign({}, ok, { caseNumber: "25STCV05555", caseId: "1" })).state, "waiting");
check("lookups by number", [...U.lookupsOf({ cases: [ok, { caseNumber: "junk" }] }).keys()], ["24STCV01234"]);

// ---- 3. Home -------------------------------------------------------------
const PW = "/opt/node-tools/node_modules/playwright/index.mjs";
const CHROME = "/opt/pw-browsers/chromium";
let why = "";
if (!fs.existsSync(PW)) why = "Playwright is not installed";
else if (!fs.existsSync(CHROME)) why = "Chromium is not installed";
else { try { execFileSync("python3", ["-I", "-c", "import openpyxl"], { stdio: "ignore" }); } catch { why = "python3 with openpyxl is not available"; } }
const portFree = (p) => new Promise((res) => { const s = net.createServer(); s.once("error", () => res(false)); s.once("listening", () => s.close(() => res(true))); s.listen(p, "127.0.0.1"); });
let port = 0;
if (!why) { for (let p = 8200; p <= 8260; p++) if (await portFree(p)) { port = p; break; } if (!port) why = "no free port"; }
if (why) console.log(`3. SKIP: ${why}`);
else {
  console.log("3. Home");
  const { launchBrowser } = await import("./browser-for-tests.mjs");
  const { chromium } = await import(PW);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "undated-"));
  execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), path.join(out, "site")], { stdio: "ignore" });
  const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: path.join(out, "site"), stdio: "ignore" });
  for (let k = 0; k < 80; k++) {
    const up = await new Promise((res) => { const c = net.connect(port, "127.0.0.1", () => { c.end(); res(true); }); c.on("error", () => res(false)); });
    if (up) break;
    await new Promise((res) => setTimeout(res, 100));
  }
  const sheetPath = path.join(out, "Hearings.xlsx");
  execFileSync("python3", ["-I", "-c", `
import sys, datetime, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Hearings"
ws.append(["Date", "Motion Type", "Case Name", "Date Submitted"])
d = datetime.date.today() + datetime.timedelta(days=2)
ws.append([d, "Demurrer", "25STCV01234 Roe v. Initech", None])
ws.cell(row=2, column=1).number_format = "m/d/yyyy"
ws.cell(row=2, column=3).hyperlink = "https://civil.lacourt.org/ecourt/ecms/case?id=777"
wb.save(sys.argv[1])
`, sheetPath]);
  const SHEET = Array.from(fs.readFileSync(sheetPath));
  const BRIEF = JSON.stringify({ version: 1, written: Date.now(), entries: [], refresh: null, calendar: null,
    cases: [Object.assign({}, ok, { opposition: { name: "Objection to Petition", filed: "2026-11-20" } }), { caseNumber: "25STCV05555", kind: "gfs", state: "notfound", at: 8 },
      { caseNumber: "23STCV09999", kind: "gfs", state: "ok", name: "", at: 9, petition: { name: "Application for Good Faith Settlement", filed: "2026-12-01" }, docs: [], hearings: [] }] });
  const browser = await launchBrowser(chromium, CHROME);
  try {
    for (const theme of ["dark", "light"]) {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript((theme) => {
        window.showOpenFilePicker = async () => [window.__sheet];
        window.showDirectoryPicker = async () => window.__downloads;
        window.__opened = [];
        window.pdfplusNative = { folderPath: async () => "C:\\Users\\Clerk\\Downloads\\x" };
        window.open = (u) => { window.__opened.push(String(u)); return null; };
        try { localStorage.setItem("pdfViewerTheme", theme); } catch { /* ok */ }
      }, theme);
      await page.goto(`http://127.0.0.1:${port}/index.html`);
      await page.waitForSelector("#hearings-link", { state: "attached" });
      await page.evaluate(async ({ SHEET, BRIEF }) => {
        const top = await navigator.storage.getDirectory();
        try { await top.removeEntry("Undated Home", { recursive: true }); } catch { /* none yet */ }
        const root = await top.getDirectoryHandle("Undated Home", { create: true });
        const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
        await put(root, "Hearings.xlsx", new Uint8Array(SHEET));
        const dl = await root.getDirectoryHandle("Downloads", { create: true });
        await put(dl, "E-Court Briefing Status.json", BRIEF);
        // The minor's compromise case's folder in Downloads (matched by its number).
        const cf = await dl.getDirectoryHandle("24STCV01234 Doe Compromise", { create: true });
        await put(cf, "Petition 24STCV01234.pdf", "%PDF-1.4\n%%EOF\n");
        await put(cf, "LEAKS.xlsx", "x");
        window.__sheet = await root.getFileHandle("Hearings.xlsx");
        window.__downloads = dl;
      }, { SHEET, BRIEF });
      await page.evaluate(() => document.getElementById("case-downloads").click());
      await page.waitForTimeout(500);
      await page.evaluate(() => document.getElementById("hearings-link").click());
      await page.waitForSelector(".hearing-row", { timeout: 20000 });
      const add = async (num, kind, motion) => {
        await page.click("#undated-add");
        await page.fill(".home-form-dialog input[name=caseNumber]", num);
        if (theme === "dark" && num === "24stcv01234") check("Motion asked only for Other", await page.locator(".home-form-dialog input[name=motion]").isVisible(), false);
        await page.selectOption(".home-form-dialog select[name=kind]", kind);
        if (motion) await page.fill(".home-form-dialog input[name=motion]", motion);
        await page.click(".home-form-dialog .hf-ok");
        await page.waitForTimeout(700);
      };
      if (theme === "dark") {
        check("No hearing date hidden while empty", await page.locator("#undated").isHidden(), true);
        await page.click("#undated-add");
        await page.fill(".home-form-dialog input[name=caseNumber]", "not one");
        await page.click(".home-form-dialog .hf-ok");
        check("a bad number is said in the form", (await page.locator(".home-form-dialog .hf-say").textContent()).startsWith("That is not a case number"), true);
        await page.click(".home-form-dialog .hf-cancel");
      }
      await add("24stcv01234", "minor");
      await add("25STCV05555", "gfs");
      await add("23STCV09999", "", "Petition for writ of mandate");
      await page.waitForSelector("#undated .uc-row", { timeout: 10000 });
      if (theme === "dark") {
        const file = await page.evaluate(async () => JSON.parse(await (await (await window.__downloads.getFileHandle("PDF+ Hearings Sheet.json")).getFile()).text()));
        check("the file carries the cases", file.cases, [{ caseNumber: "24STCV01234", kind: "minor" }, { caseNumber: "25STCV05555", kind: "gfs" }, { caseNumber: "23STCV09999", kind: "" }]);
        check("…beside the sheet's hearings", file.hearings.map((h) => h.caseId), ["777"]);
        check("the lookup page opened", (await page.evaluate(() => window.__opened)).filter((u) => u === U.LOOKUP_URL).length, 3);
        const FOLDER_STATUS = await page.locator("#undated .uc-row").nth(2).locator(".ci-status").textContent();
        check("the case's folder found: not \"Not downloaded\"", FOLDER_STATUS !== "Not downloaded" && FOLDER_STATUS !== "", true);
        check("LEAKS on the case whose folder has a LEAKS sheet", await page.locator("#undated .uc-row").evaluateAll((els) => els.map((e) => !!e.querySelector(".ci-leaks-chip"))), [false, false, true]);
        {
          // The fixture folder holds no exports, so opening it asks (confirm):
          // that question is the sign the case folder was opened.
          let asked = "";
          const said = (d) => { asked = d.message(); d.dismiss().catch(() => {}); };
          page.on("dialog", said);
          await page.locator("#undated .uc-row").nth(2).locator(".ci-leaks-chip").click();
          await page.waitForTimeout(800);
          page.off("dialog", said);
          check("LEAKS is a button", await page.locator("#undated .uc-row").nth(2).locator(".ci-leaks-chip").getAttribute("role"), "button");
          check("…that opens the case folder in PDF+", asked.startsWith("No text exports in 24STCV01234 Doe Compromise"), true);
          check("…and not the row's buttons", await page.locator("#undated .uc-row").nth(2).evaluate((e) => e.classList.contains("selected")), false);
        }
        check("Claude run on the case with a folder", await page.locator("#undated .uc-row").evaluateAll((els) => els.map((e) => !!e.querySelector(".ci-claude"))), [false, false, true]);
        check("Open case folder on the case with a folder only", await page.locator("#undated .uc-row").evaluateAll((els) => els.map((e) => !!e.querySelector(".uc-open"))), [false, false, true]);
        check("the folder is not listed again under Case folders", await page.evaluate(() => [...document.querySelectorAll("#cases .case-row, #case-list .case-row")].some((e) => /24STCV01234 Doe Compromise/.test(e.textContent))), false);
        const rows = await page.locator("#undated .uc-row").evaluateAll((els) => els.map((e) => [e.querySelector(".uc-num").textContent, e.querySelector(".uc-name").textContent, e.querySelector(".ci-motion").textContent, [...e.querySelectorAll(".ci-brief .bc")].map((s) => s.textContent), e.querySelector(".ci-status").textContent]));
        check("rows as read, in the hearings' columns", rows, [
          ["23STCV09999", "Name not read from eCourt", "Petition for writ of mandate", ["✓\u200912/1", "–", "–"], "Not downloaded"],
          ["25STCV05555", "Not found on eCourt", "Good faith settlement", ["", "", ""], "Not found"],
          ["24STCV01234", "JANE DOE, A MINOR VS RICHARD ROE", "Minor's compromise", ["✓\u200911/3", "✓\u200911/20", "–"], FOLDER_STATUS],
        ]);
        check("only the Other case's motion can be changed", await page.locator("#undated .uc-row").evaluateAll((els) => els.map((e) => !!e.querySelector(".uc-motion-edit"))), [true, false, false]);
        await page.locator("#undated .uc-row").first().locator(".uc-motion-edit").click();
        await page.fill(".home-form-dialog input[name=motion]", "Motion to seal");
        await page.click(".home-form-dialog .hf-ok");
        await page.waitForTimeout(500);
        check("the motion changed", await page.locator("#undated .uc-row").first().locator(".ci-motion").textContent(), "Motion to seal");
        // The sticky note, as a hearing's (the owner, 2026-12-21).
        check("a sticky note on every row, empty", await page.locator("#undated .uc-row .ci-note-cell .ci-note").evaluateAll((els) => els.map((e) => e.classList.contains("has"))), [false, false, false]);
        await page.locator("#undated .uc-row").first().locator(".ci-note").click();
        await page.fill("#undated .uc-note-panel textarea", "Call clerk  re hearing");
        await page.keyboard.press("Control+Enter");
        await page.waitForTimeout(500);
        check("the note saved with the case", await page.evaluate(() => JSON.parse(localStorage.getItem("pdfplusUndatedCases")).find((c) => c.caseNumber === "23STCV09999").note), "Call clerk re hearing");
        check("…and its pad filled in", await page.locator("#undated .uc-row").first().locator(".ci-note").evaluate((e) => [e.classList.contains("has"), e.title.split("\n")[0]]), [true, "Note: Call clerk re hearing"]);
        check("the hearings' column heads", await page.locator("#undated .hearing-cols span").allTextContents(), ["", "Case number", "Case", "Motion", "Mot", "Opp", "Rep", "Status"]);
        check("the hearings' grid", await page.evaluate(() => [getComputedStyle(document.querySelector("#undated .hearing-item")).display, getComputedStyle(document.querySelector("#undated .hearing-item")).gridTemplateColumns === getComputedStyle(document.querySelector("#hearings .hearing-item")).gridTemplateColumns]), ["grid", true]);
        check("in Hearings, above the dated hearings", await page.evaluate(() => { const u = document.getElementById("undated"); return [document.getElementById("hearings").contains(u), !!(u.compareDocumentPosition(document.getElementById("hearing-list")) & Node.DOCUMENT_POSITION_FOLLOWING), !!(u.compareDocumentPosition(document.getElementById("hearings-summary")) & Node.DOCUMENT_POSITION_FOLLOWING)]; }), [true, true, true]);
        check("one eCourt button: the refresh's, ⟳ eCourt", await page.evaluate(() => [!!document.getElementById("undated-lookup"), document.getElementById("briefing-refresh").textContent.trim(), !!document.querySelector("#briefing-refresh svg")]), [false, "eCourt", true]);
        const was = (await page.evaluate(() => window.__opened)).length;
        await page.click("#briefing-refresh");
        await page.waitForTimeout(500);
        check("…which runs the refresh (it looks the cases up too)", (await page.evaluate(() => window.__opened)).slice(was), ["https://civil.lacourt.org/#lac-refresh-briefing"]);
        check("its band counts the cases", await page.locator("#undated-count").textContent(), "3 open");
        check("eCourt button on the case found", await page.locator("#undated .uc-row").nth(2).locator(".ci-ecourt[aria-label=eCourt]").count(), 1);
        check("Link eCourt page on the one not found", await page.locator("#undated .uc-row").nth(1).locator(".ci-ecourt-link").count(), 1);
      }
      if (SHOTS) { await page.locator("#undated").scrollIntoViewIfNeeded(); await page.mouse.move(5, 5); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `No hearing date (${theme}).png`) }); }
      if (theme === "dark") {
        await page.locator("#undated .uc-row").first().locator(".uc-remove").click();
        await page.waitForTimeout(500);
        await page.locator("#undated .uc-row").nth(1).locator(".uc-done").click();
        await page.waitForTimeout(500);
        check("Done goes to the foot", await page.locator("#undated .uc-row .uc-num").allTextContents(), ["25STCV05555", "24STCV01234"]);
        await page.locator("#undated .uc-row").first().locator(".uc-remove").click();
        await page.waitForTimeout(500);
        check("Remove", await page.locator("#undated .uc-row .uc-num").allTextContents(), ["24STCV01234"]);
        await page.locator("#undated .uc-row").first().locator(".uc-remove").click();
        await page.waitForTimeout(500);
        check("hidden once empty", await page.locator("#undated").isHidden(), true);
      }
      check(`no page error (${theme})`, errors, []);
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.kill();
  }
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
