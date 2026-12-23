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
import * as T from "./viewer/undated-tab.js";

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
check("cases for the file (a done one with its answer kept left out, id from a link)", U.casesForFile(list, { "23STCV07777": { state: "ok" } }), [{ caseNumber: "24STCV01234", kind: "minor" }, { caseNumber: "25STCV05555", kind: "gfs", caseId: "4242" }]);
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

// The owner, 2026-12-23: a case marked done went back to "Looking it up on eCourt…".
{
  const kept = {}, done = [{ ...list[0], done: 5 }], none = new Map();
  check("done, nothing kept: still asked for, so a name lost comes back", U.casesForFile(done, kept).map((c) => c.caseNumber), ["24STCV01234"]);
  check("an answer is remembered", U.rememberLookups(kept, done, U.lookupsOf({ cases: [ok] })).moved, true);
  check("…then no longer asked for", U.casesForFile(done, kept), []);
  const r2 = U.rememberLookups(kept, done, none);
  check("dropped from E-Court Suite's file: the name and papers stand", [r2.moved, U.caseView(done[0], r2.lookups.get("24STCV01234")).name], [false, ok.name]);
  check("a later look signed out: they stand", U.rememberLookups(kept, done, new Map([["24STCV01234", { caseNumber: "24STCV01234", state: "signin" }]])).lookups.get("24STCV01234").name, ok.name);
  check("a later look with no name keeps the name, takes the rest", (({ name, docs }) => [name, docs])(U.rememberLookups(kept, done, new Map([["24STCV01234", { ...ok, name: "", docs: 9 }]])).lookups.get("24STCV01234")), [ok.name, 9]);
  const relinked = [{ ...done[0], url: "https://civil.lacourt.org/ecourt/ecms/case?id=4242" }];
  check("linked to another eCourt page since: read again", [U.casesForFile(relinked, kept).length, U.rememberLookups(kept, relinked, none).lookups.size], [1, 0]);
  U.rememberLookups(kept, [], none);
  check("off the list: forgotten", kept, {});
}

// Due dates with no hearing (the owner's item 8, 2026-12-21): a good faith
// settlement's contest period, Code Civ. Proc. § 877.6(a)(2), 25 days, to the
// next court day (Code Civ. Proc. §§ 12, 12a).
const gfs = { state: "ok", petition: { name: "Application for Good Faith Settlement", filed: "2026-12-01" }, opposition: null, reply: null };
const dueAt = U.gfsContestDue(gfs);
check("contest due 25 days after filing (12/26 a Saturday: to Monday 12/28)", new Date(dueAt).toDateString(), new Date(2026, 11, 28).toDateString());
check("before then: ~ its due day, waiting on it", [U.briefCells(gfs, "gfs", new Date(2026, 11, 10).getTime()).map((c) => c.text), U.readinessOf({ kind: "gfs" }, gfs, new Date(2026, 11, 10).getTime())], [["✓\u200912/1", "~12/28", "–"], "opp"]);
check("after it: none filed, ready", [U.briefCells(gfs, "gfs", new Date(2026, 11, 29).getTime())[1].text, U.readinessOf({ kind: "gfs" }, gfs, new Date(2026, 11, 29).getTime())], ["–", "ready"]);
check("a minor's compromise expects none, ready at once", [U.briefCells(ok, "minor")[1].title, U.readinessOf({ kind: "minor" }, ok)], ["No opposition expected on a minor's compromise", "ready"]);
check("not read yet: no readiness", U.readinessOf({ kind: "minor" }, undefined), "");
// The new-filing flag's docket rises.
const store = {};
U.noteDocket(store, "24STCV01234", Object.assign({}, ok, { docs: 4, at: 100 }), 100);
check("the first count is the floor", U.docketEntry(store, "24STCV01234"), []);
U.noteDocket(store, "24STCV01234", Object.assign({}, ok, { docs: 5, at: 200, latest: [{ name: "Objection", filed: "2026-12-02" }] }), 200);
check("a rise is a posting", U.docketEntry(store, "24STCV01234"), [{ kind: "motion", onlyMotion: true, docket: { adds: [{ at: 200, n: 1, names: ["Objection"] }] } }]);

// The workbook's tab (the owner, 2026-12-22: "A tab of their own").
{
  const L = [{ caseNumber: "24STCV01234", kind: "minor", added: 1, url: "", done: 0 }, { caseNumber: "23STCV09999", kind: "", motion: "Motion to seal", added: 2, url: "", done: new Date(2026, 11, 22).getTime(), note: "n" }];
  const mine = T.tabRows(L, new Map([["24STCV01234", "DOE V. ROE"]]));
  check("tab rows: newest first, the kind's name or the motion, Done as its day", mine.map((r) => [r.caseNumber, r.caseName, r.motion, r.done]), [["23STCV09999", "", "Motion to seal", "12/22/2026"], ["24STCV01234", "DOE V. ROE", "Minor's compromise", ""]]);
  check("no tab, cases: written", T.tabPlan(null, mine, ""), { adopt: false, write: true });
  check("no tab, no cases: nothing", T.tabPlan(null, [], ""), { adopt: false, write: false });
  const said = T.tabKey(mine);
  const edited = mine.map((r, i) => (i ? { ...r, note: "from Excel" } : r));
  check("the tab changed in Excel: taken", T.tabPlan(edited, mine, said), { adopt: true, write: false });
  check("the list changed here: written", T.tabPlan(mine, edited, T.tabKey(mine)), { adopt: false, write: true });
  check("a tab met first: merged", T.tabPlan(edited, T.tabRows([L[0], { caseNumber: "25STCV05555", kind: "gfs", added: 3 }]), ""), { adopt: true, merge: true, write: false });
  const back = T.listFromTab(edited, L, 9);
  check("taken: its note, the kind read off Motion, Done kept as its day", back.map((c) => [c.caseNumber, c.kind, c.motion || "", c.note || "", c.done, c.added]), [["23STCV09999", "", "Motion to seal", "n", new Date(2026, 11, 22).getTime(), 2], ["24STCV01234", "minor", "", "from Excel", 0, 1]]);
  check("merged keeps the list's own", T.listFromTab(edited, [{ caseNumber: "25STCV05555", kind: "gfs", added: 3, url: "", done: 0 }], 9, { merge: true }).map((c) => c.caseNumber), ["23STCV09999", "24STCV01234", "25STCV05555"]);
}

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
      const ROWS = "#hearing-list .hearing-row.uc-row";
      await page.waitForSelector(ROWS, { timeout: 10000 });
      if (theme === "dark") {
        const file = await page.evaluate(async () => JSON.parse(await (await (await window.__downloads.getFileHandle("PDF+ Hearings Sheet.json")).getFile()).text()));
        check("the file carries the cases", file.cases, [{ caseNumber: "24STCV01234", kind: "minor" }, { caseNumber: "25STCV05555", kind: "gfs" }, { caseNumber: "23STCV09999", kind: "" }]);
        check("…beside the sheet's hearings", file.hearings.map((h) => h.caseId), ["777"]);
        check("the lookup page opened", (await page.evaluate(() => window.__opened)).filter((u) => u === U.LOOKUP_URL).length, 3);
        // The owner (2026-12-22): "just treat \"No hearing date\" like the
        // lowest value on the calendar … we don't need to have a separate stat
        // line or header row for them".
        check("no list of their own: rows of the hearing list", await page.evaluate(() => [!!document.getElementById("undated"), document.querySelectorAll("#hearing-list .hearing-cols").length]), [false, 1]);
        check("the first day band, No hearing date, before the sheet's first day", await page.$$eval("#hearing-list .hearing-day .hd-day", (d) => d.map((e) => e.textContent)).then((d) => [d[0], d.length]), ["No hearing date", 2]);
        check("…its count in the band, in cases", await page.$$eval("#hearing-list .hearing-day", (d) => [...d[0].querySelectorAll(".hd-more")].map((x) => x.textContent)), ["3 cases"]);
        check("…every case under it, then the sheet's hearing", await page.$$eval("#hearing-list .hearing-row", (rs) => rs.map((r) => r.querySelector(".ci-num").textContent)), ["23STCV09999", "25STCV05555", "24STCV01234", "25STCV01234"]);
        const FOLDER_STATUS = await page.locator(ROWS).nth(2).locator(".ci-status").textContent();
        check("the case's folder found: not \"Not downloaded\"", FOLDER_STATUS !== "Not downloaded" && FOLDER_STATUS !== "", true);
        check("LEAKS on the case whose folder has a LEAKS sheet", await page.locator(ROWS).evaluateAll((els) => els.map((e) => !!e.querySelector(".ci-leaks-chip"))), [false, false, true]);
        {
          // The fixture folder holds no exports, so opening it asks (confirm):
          // that question is the sign the case folder was opened.
          let asked = "";
          const said = (d) => { asked = d.message(); d.dismiss().catch(() => {}); };
          page.on("dialog", said);
          await page.locator(ROWS).nth(2).locator(".ci-leaks-chip").click();
          await page.waitForTimeout(800);
          page.off("dialog", said);
          check("LEAKS is a button", await page.locator(ROWS).nth(2).locator(".ci-leaks-chip").getAttribute("role"), "button");
          check("…that opens the case folder in PDF+", asked.startsWith("No text exports in 24STCV01234 Doe Compromise"), true);
        }
        check("the folder is not listed again under Case folders", await page.evaluate(() => [...document.querySelectorAll("#case-list .case-row")].some((e) => /24STCV01234 Doe Compromise/.test(e.textContent))), false);
        const rows = await page.locator(ROWS).evaluateAll((els) => els.map((e) => [e.querySelector(".ci-case").textContent, e.querySelector(".ci-motion").textContent, [...e.querySelectorAll(".ci-brief .bc")].map((s) => s.textContent), e.querySelector(".ci-status").textContent]));
        check("rows as read, in the hearings' columns", rows, [
          ["Name not read from eCourt", "Petition for writ of mandate", ["✓\u200912/1", "–", "–"], "Not downloaded"],
          ["Not found on eCourt", "Good faith settlement", ["", "", ""], "Not found"],
          ["JANE DOE, A MINOR VS RICHARD ROE", "Minor's compromise", ["✓\u200911/3", "✓\u200911/20", "–"], FOLDER_STATUS],
        ]);
        // The open rule, as on the hearings (the owner: buttons on a click,
        // not always): the ready cases first, as the calendar's lowest day.
        check("buttons open on the cases ready, as the open rule says", await page.locator(ROWS).evaluateAll((els) => els.map((e) => e.classList.contains("pinned"))), [true, false, true]);
        await page.locator(ROWS).nth(1).locator(".hearing-item").click();
        await page.waitForTimeout(300);
        check("a click opens a closed case's buttons", await page.locator(ROWS).nth(1).evaluate((e) => [e.classList.contains("selected"), !!e.querySelector(".hearing-tools")]), [true, true]);
        check("…Find its folder…, Link eCourt page, Done and Remove there", await page.locator(ROWS).nth(1).locator(".hearing-tools").evaluate((b) => [!!b.querySelector(".ht-open"), b.querySelector(".ht-open").textContent, !!b.querySelector(".ci-ecourt-link"), !!b.querySelector(".uc-done"), !!b.querySelector(".uc-remove")]), [true, "Find its folder…", true, true, true]);
        check("Claude run and Open case folder on the case with a folder", await page.locator(ROWS).nth(2).locator(".hearing-tools").evaluate((b) => [!!b.querySelector(".ci-claude"), b.querySelector(".ht-open").textContent]), [true, "Open case folder"]);
        // Filters count them (the owner's item 4).
        check("the filters count them", await page.$$eval("#hearings-summary .hs-pill", (ps) => ps.map((p) => p.textContent)), ["Not downloaded 3", "Ready to work up 2", "To work up 4", "Downloaded 1"]);
        await page.locator("#hearings-summary .hs-pill.hs-ok", { hasText: "Downloaded" }).click();
        await page.waitForTimeout(400);
        check("…and Downloaded shows the one downloaded", await page.$$eval("#hearing-list .hearing-row", (rs) => rs.map((r) => r.querySelector(".ci-num").textContent)), ["24STCV01234"]);
        await page.locator("#hearings-summary .hs-pill.hs-ok", { hasText: "Downloaded" }).click();
        await page.waitForTimeout(400);
        // Find case (Ctrl+K) reaches them.
        await page.locator("body").click({ position: { x: 5, y: 5 } });
        await page.keyboard.press("Control+k");
        await page.waitForSelector("dialog.case-switch-dialog[open]");
        await page.keyboard.type("09999");
        await page.waitForTimeout(300);
        check("Find case finds a case with no hearing date", await page.$$eval(".case-switch-dialog .cs-row", (rs) => rs.map((r) => r.querySelector(".cs-num").textContent + " · " + r.querySelector(".cs-sub").textContent)), ["23STCV09999 · No hearing date · Petition for writ of mandate"]);
        await page.keyboard.press("Enter");
        await page.waitForTimeout(500);
        check("…and Enter holds its row", await page.evaluate(() => document.querySelector("#hearing-list .hearing-row.kb-cursor .ci-num")?.textContent), "23STCV09999");
        await page.keyboard.press("j");
        await page.waitForTimeout(200);
        check("J moves to the next, as on the hearings", await page.evaluate(() => document.querySelector("#hearing-list .hearing-row.kb-cursor .ci-num")?.textContent), "25STCV05555");
        await page.keyboard.press("Escape");
        check("only the Other case's motion can be changed", await page.locator(ROWS).evaluateAll((els) => els.map((e) => !!e.querySelector(".uc-motion-edit"))), [true, false, false]);
        await page.locator(ROWS).first().locator(".uc-motion-edit").click();
        await page.fill(".home-form-dialog input[name=motion]", "Motion to seal");
        await page.click(".home-form-dialog .hf-ok");
        await page.waitForTimeout(500);
        check("the motion changed", await page.locator(ROWS).first().locator(".ci-motion").textContent(), "Motion to seal");
        // The sticky note, as a hearing's (the owner, 2026-12-21).
        check("a sticky note on every row, empty", await page.locator(`${ROWS} .ci-note-cell .ci-note`).evaluateAll((els) => els.map((e) => e.classList.contains("has"))), [false, false, false]);
        await page.locator(ROWS).first().locator(".ci-note").click();
        await page.fill("#hearing-list .hearing-note textarea", "Call clerk  re hearing");
        await page.keyboard.press("Control+Enter");
        await page.waitForTimeout(500);
        check("the note saved with the case", await page.evaluate(() => JSON.parse(localStorage.getItem("pdfplusUndatedCases")).find((c) => c.caseNumber === "23STCV09999").note), "Call clerk re hearing");
        check("…and its pad filled in", await page.locator(ROWS).first().locator(".ci-note").evaluate((e) => [e.classList.contains("has"), e.title.split("\n")[0]]), [true, "Note: Call clerk re hearing"]);
        // The workbook's own tab (the owner, 2026-12-22: "A tab of their own").
        const tabNow = () => page.evaluate(async () => { const T = await import("./viewer/undated-tab.js"); return T.readUndatedTab(await window.__sheet.getFile()); });
        await page.waitForTimeout(600);
        check("the cases are in the workbook's No hearing date tab", (await tabNow()).map((r) => [r.caseNumber, r.caseName, r.motion, r.note, r.done]), [
          ["23STCV09999", "", "Motion to seal", "Call clerk re hearing", ""],
          ["25STCV05555", "", "Good faith settlement", "", ""],
          ["24STCV01234", "JANE DOE, A MINOR VS RICHARD ROE", "Minor's compromise", "", ""],
        ]);
        {
          const bytes = await page.evaluate(async () => Array.from(new Uint8Array(await (await window.__sheet.getFile()).arrayBuffer())));
          const fp = path.join(out, "with tab.xlsx");
          fs.writeFileSync(fp, Buffer.from(bytes));
          const seen = execFileSync("python3", ["-I", "-c", "import sys, json, openpyxl\nwb = openpyxl.load_workbook(sys.argv[1])\nws = wb['No hearing date']\nprint(json.dumps([wb.sheetnames, [c.value for c in ws[1]], ws['A2'].value]))", fp]).toString().trim();
          check("…a workbook Excel's own reader opens (openpyxl): the tab after the hearings", JSON.parse(seen), [["Hearings", "No hearing date"], ["Case Number", "Case Name", "Motion", "Note", "Done", "eCourt"], "23STCV09999"]);
        }
        check("…and the hearings sheet still reads its hearing alone", await page.$$eval("#hearing-list .hearing-row:not(.uc-row) .ci-num", (e) => e.map((x) => x.textContent)), ["25STCV01234"]);
        // An edit made in Excel: a note changed there is taken.
        await page.evaluate(async () => {
          const T = await import("./viewer/undated-tab.js");
          const f = await window.__sheet.getFile();
          const rows = await T.readUndatedTab(f);
          rows[1].note = "Typed in Excel";
          const out = await T.writeUndatedTab(new Uint8Array(await f.arrayBuffer()), rows);
          const w = await window.__sheet.createWritable(); await w.write(out); await w.close();
          window.dispatchEvent(new Event("focus"));
        });
        await page.waitForFunction(() => JSON.parse(localStorage.getItem("pdfplusUndatedCases")).some((c) => c.note === "Typed in Excel"), null, { timeout: 10000 });
        await page.waitForTimeout(500);
        check("a note changed in the tab in Excel is taken", await page.locator(ROWS).nth(1).locator(".ci-note").evaluate((e) => e.title.split("\n")[0]), "Note: Typed in Excel");
        check("one eCourt button: the refresh's, ⟳ eCourt", await page.evaluate(() => [!!document.getElementById("undated-lookup"), document.getElementById("briefing-refresh").textContent.trim(), !!document.querySelector("#briefing-refresh svg")]), [false, "eCourt", true]);
        const was = (await page.evaluate(() => window.__opened)).length;
        await page.click("#briefing-refresh");
        await page.waitForTimeout(500);
        check("…which runs the refresh (it looks the cases up too)", (await page.evaluate(() => window.__opened)).slice(was), ["https://civil.lacourt.org/#lac-refresh-briefing"]);
      }
      if (SHOTS) { await page.locator("#hearings").scrollIntoViewIfNeeded(); await page.mouse.move(5, 5); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `No hearing date (${theme}).png`) }); }
      if (theme === "dark") {
        const nums = () => page.locator(`${ROWS} .ci-num`).allTextContents();
        await page.locator(ROWS).nth(2).locator(".uc-done").click();
        await page.waitForTimeout(500);
        await page.waitForTimeout(600);
        check("Done written into the tab as the day", (await page.evaluate(async () => { const T = await import("./viewer/undated-tab.js"); return T.readUndatedTab(await window.__sheet.getFile()); })).find((r) => r.caseNumber === "24STCV01234").done, (() => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; })());
        check("Done: ticked, kept in its place", [await nums(), await page.locator(ROWS).nth(2).evaluate((e) => [e.classList.contains("mark-done"), !!e.querySelector(".ci-done-mark")])], [["23STCV09999", "25STCV05555", "24STCV01234"], [true, true]]);
        // E-Court Suite drops a done case from its file: its name and papers stay.
        await page.evaluate(async () => {
          const fh = await window.__downloads.getFileHandle("E-Court Briefing Status.json");
          const j = JSON.parse(await (await fh.getFile()).text());
          j.cases = j.cases.filter((c) => c.caseNumber !== "24STCV01234"); j.written = Date.now() + 1000;
          const w = await fh.createWritable(); await w.write(JSON.stringify(j)); await w.close();
          window.dispatchEvent(new Event("focus"));
        });
        await page.waitForTimeout(1500);
        check("dropped from E-Court Suite's file once done: its name, papers and eCourt link stay", await page.locator(ROWS).nth(2).evaluate((e) => [e.querySelector(".ci-case").textContent, [...e.querySelectorAll(".ci-brief .bc")].map((x) => x.textContent), e.__hg.url]), ["JANE DOE, A MINOR VS RICHARD ROE", ["✓\u200911/3", "✓\u200911/20", "–"], ok.url]);
        check("…and it is asked for no more", (await page.evaluate(async () => JSON.parse(await (await (await window.__downloads.getFileHandle("PDF+ Hearings Sheet.json")).getFile()).text()))).cases.map((c) => c.caseNumber).includes("24STCV01234"), false);
        check("…its folder still in Downloads: the mark says so", await page.locator(ROWS).nth(2).locator(".ci-dl-chip").count(), 1);
        if (!(await page.locator(ROWS).first().locator(".hearing-tools").count())) { await page.locator(ROWS).first().locator(".ci-num").evaluate((e) => e.closest(".hearing-item").click()); await page.waitForTimeout(200); }
        await page.locator(ROWS).first().locator(".uc-remove").click();
        await page.waitForTimeout(500);
        check("Remove", await nums(), ["25STCV05555", "24STCV01234"]);
        if (!(await page.locator(ROWS).first().locator(".hearing-tools").count())) { await page.locator(ROWS).first().locator(".ci-num").evaluate((e) => e.closest(".hearing-item").click()); await page.waitForTimeout(200); }
        await page.locator(ROWS).first().locator(".uc-remove").click();
        await page.waitForTimeout(500);
        check("a band all done says so, open while the folder waits in Downloads (as a day does)", await page.evaluate(() => { const h = document.querySelector("#hearing-list .hearing-day"); return [h.querySelector(".hd-day").textContent, h.classList.contains("folded"), [...h.querySelectorAll(".hd-more")].map((x) => x.textContent)]; }), ["No hearing date", false, ["all 1 done"]]);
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
