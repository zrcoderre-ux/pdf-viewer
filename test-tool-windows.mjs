// Browser test for the text reader's Tools menu and tool windows
// (viewer/text-reader.js "TOOLS MENU", "TOOL WINDOWS"; viewer/tool-window.html).
// The owner (2026-12-14): "All the new tools are cluttering the top bar", and
// of the panels the tools opened over the page: "These should probably be new
// windows not overlays."
//
//   1. the bar has one Tools button; its menu lists the tools the folder has
//      something for, and a tool chosen shuts the menu;
//   2. a tool opens in a window of its own, the grid in it, none over the page;
//   3. it works there: a key rules a row, the ruling is kept in the case
//      folder, the number shows the objection in the reader behind;
//   4. Esc and a click in the reader leave the window alone; the tool's
//      button again brings the window forward and does not close it;
//   5. Esc in the window, the tool's Close, and the window's own close each
//      close the tool and bring its panel home, to open again;
//   6. the reader going takes the window with it;
//   7. with "Open tools in their own window" off, the tool opens over the page.
//
// Run: node test-tool-windows.mjs   (from the repo root). Needs Playwright
// (/opt/node-tools), Chromium (/opt/pw-browsers/chromium), python3 with
// openpyxl (the key) and a free port in 8200-8260; exits 0 with SKIP where
// any is missing. Every word is invented.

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
for (let p = 8200; p <= 8260; p++) if (await portFree(p)) { port = p; break; }
if (!port) skip("no free port in 8200-8260");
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
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, toolWindows: true });
  const base = context.pages().length; // the profile's own blank page
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  context.on("page", (p) => p.on("pageerror", (e) => errors.push("window: " + e.message)));
  const open = async () => {
    await page.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
    await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
    await page.evaluate(async ({ DOCS, keyBytes }) => {
      const top = await navigator.storage.getDirectory();
      try { await top.removeEntry("Case Tool Windows", { recursive: true }); } catch { /* none yet */ }
      const dir = await top.getDirectoryHandle("Case Tool Windows", { create: true });
      const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
      await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
      const text = await dir.getDirectoryHandle("Text Files", { create: true });
      for (const [name, body] of Object.entries(DOCS)) await put(text, name, body);
      window.__case = dir;
      await window.__textReaderAdoptFolder(dir);
    }, { DOCS, keyBytes: Array.from(KEY_BYTES) });
    await page.waitForFunction(() => !document.getElementById("obj-btn").hidden, null, { timeout: 15000 });
    await page.evaluate(() => window.__textReaderOpenDoc("Complaint.txt"));
    await page.waitForFunction(() => /Marchetti/.test(document.getElementById("pages").textContent), null, { timeout: 15000 });
  };
  await open();
  const kept = () => page.evaluate(async () => {
    try { return JSON.parse(await (await (await window.__case.getFileHandle("Objection Rulings.json")).getFile()).text()); } catch { return null; }
  });
  const home = () => page.evaluate(() => { const p = document.getElementById("obj-pop"); return !!p && p.ownerDocument === document && p.parentNode === document.body; });
  const openTool = async () => {
    const [win] = await Promise.all([context.waitForEvent("page", { timeout: 15000 }), page.evaluate(() => document.getElementById("obj-btn").click())]);
    await win.waitForSelector("#obj-pop .ob-row", { timeout: 15000 });
    return win;
  };

  console.log("1. the Tools menu");
  check("the bar has no button for a tool", await page.locator("#toolbar #obj-btn, #toolbar #ss-btn").count(), 0);
  check("Screenshot is on the bar, after Print", await page.evaluate(() => document.getElementById("print-btn").nextElementSibling.id), "shot-btn");
  check("the menu is shut", await page.locator("#tools-menu").isHidden(), true);
  await page.locator("#tools-menu-btn").click();
  check("it lists what the folder has something for", await page.locator("#tools-menu button:visible").allTextContents(), ["⚖ Objections", "🏛 Judicial notice", "🧾 Attorney fees", "📌 Notes"]);
  check("the first is held, for the keyboard", await page.evaluate(() => document.activeElement.id), "obj-btn");
  await page.keyboard.press("Escape");
  check("Esc shuts it", [await page.locator("#tools-menu").isHidden(), await page.locator("#tools-menu-btn").getAttribute("aria-expanded")], [true, "false"]);

  console.log("2. a tool in a window of its own");
  await page.locator("#tools-menu-btn").click();
  let [win] = await Promise.all([context.waitForEvent("page", { timeout: 15000 }), page.locator("#tools-menu #obj-btn").click()]);
  await win.waitForSelector("#obj-pop .ob-row", { timeout: 15000 });
  check("the menu shut behind it", await page.locator("#tools-menu").isHidden(), true);
  check("the window is the app's tool page, named for the tool", [new URL(win.url()).pathname, await win.title()], ["/viewer/tool-window.html", "Objections"]);
  check("nothing over the page", await page.locator("#obj-pop").count(), 0);
  check("the grid fills the window", await win.evaluate(() => { const r = document.getElementById("obj-pop").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width) === innerWidth, Math.round(r.height) === innerHeight]; }), [0, 0, true, true]);
  check("the window wears the reader's theme", await win.evaluate(() => document.documentElement.getAttribute("data-theme")), await page.evaluate(() => document.documentElement.getAttribute("data-theme")));
  check("a row is held, for the keys", await win.evaluate(() => document.activeElement.classList.contains("ob-row") && document.activeElement.dataset.id), "1");

  console.log("3. it works there");
  await win.keyboard.press("o");
  await win.waitForFunction(() => document.querySelector("#obj-pop .ob-count").textContent === "1 of 4 ruled on");
  await page.waitForTimeout(400);
  check("the ruling is kept in the case folder", (await kept()).docs[OBJ].rulings["1"].ruling, "overruled");
  await win.keyboard.press("Enter");
  await page.waitForFunction((n) => new RegExp("Objections to Marchetti").test(document.getElementById("doc-title").textContent), null, { timeout: 15000 });
  check("Enter shows the objection in the reader, the window still open", [win.isClosed(), await win.locator("#obj-pop .ob-row").count()], [false, 4]);
  await page.locator("#theme-toggle").click();
  check("the theme, switched in the reader, reaches the window", await win.evaluate(() => document.documentElement.getAttribute("data-theme")), "light");
  await page.locator("#theme-toggle").click();

  console.log("4. the reader leaves it alone");
  await page.bringToFront();
  await page.keyboard.press("Escape");
  await page.mouse.click(700, 500);
  await page.waitForTimeout(200);
  check("Esc and a click in the reader", [win.isClosed(), await win.locator("#obj-pop .ob-row").count()], [false, 4]);
  await page.evaluate(() => document.getElementById("obj-btn").click());
  await page.waitForTimeout(200);
  check("its button again does not close it", [win.isClosed(), await win.locator("#obj-pop .ob-row").count(), context.pages().length - base], [false, 4, 2]);

  console.log("5. closing it");
  await win.bringToFront();
  await win.locator("#obj-pop .ob-row").first().focus();
  await Promise.all([win.waitForEvent("close"), win.keyboard.press("Escape").catch(() => {})]); // the window goes under the key
  check("Esc in the window closes the tool; the panel is home, hidden and empty", [await home(), await page.locator("#obj-pop").isHidden(), await page.locator("#obj-pop > *").count()], [true, true, 0]);
  win = await openTool();
  check("open again, with the ruling", await win.locator("#obj-pop .ob-count").textContent(), "1 of 4 ruled on");
  await Promise.all([win.waitForEvent("close"), win.locator("#obj-pop .ob-btns button", { hasText: "Close" }).click().catch(() => {})]);
  check("its Close does the same", [await home(), await page.locator("#obj-pop").isHidden()], [true, true]);
  win = await openTool();
  await win.close();
  await page.waitForFunction(() => document.getElementById("obj-pop") && document.getElementById("obj-pop").hidden);
  check("the window's own close does the same", [await home(), await page.locator("#obj-pop > *").count()], [true, 0]);
  win = await openTool();
  check("and it opens again after that", await win.locator("#obj-pop .ob-row").count(), 4);

  console.log("6. the reader going takes the window with it");
  await Promise.all([win.waitForEvent("close"), open()]);
  check("no window left", context.pages().length - base, 1);

  console.log("7. over the page, where the windows are switched off");
  await page.locator("#tools-menu-btn").click();
  check("the switch is on", await page.locator("#tools-own-window").isChecked(), true);
  await page.locator("#tools-own-window").uncheck();
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.getElementById("obj-btn").click());
  await page.waitForSelector("#obj-pop .ob-row");
  await page.waitForTimeout(300);
  check("no window; the grid is over the page, under the Tools button", [context.pages().length - base, await page.evaluate(() => { const r = document.getElementById("obj-pop").getBoundingClientRect(), b = document.getElementById("tools-menu-btn").getBoundingClientRect(); return r.top >= b.bottom && r.width > 400; })], [1, true]);
  await page.keyboard.press("Escape");
  check("Esc shuts it, as it did", await page.locator("#obj-pop").isHidden(), true);
  await page.reload();
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder);
  check("the switch is kept", await page.evaluate(() => document.getElementById("tools-own-window").checked), false);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
