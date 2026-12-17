// Browser test for the selection pop-up's Keep phrase… (text-reader.js
// showFlagPop, showKeepMenu's `phrase` target). The owner: "when I highlight
// multiple words while one of them is already faked or flagged it doesn't let
// me add a keep for the phrase." "Santa Monica" where the key fakes "Monica"
// (a party's given name): the pop-up's Keep… is about the faked word alone,
// and keeping that would unfake the party; Keep phrase… keeps the words
// together (`never: Santa Monica`), and the word alone stays faked. The same
// for a phrase holding a flagged word.
//
// Run: node test-keep-phrase.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium),
// python3 with openpyxl (to build the key) and a free port in 8130-8199 for
// python3's http.server; exits 0 with SKIP where any is missing. Every name
// in it is invented.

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
function buildKey(rows) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "keep-phrase-")), "pseudonym_key.xlsx");
  const py = `
import json, sys, openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Pseudonym Key"
ws.append(["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"])
for r in json.loads(sys.argv[2]): ws.append(r)
wb.save(sys.argv[1])
`;
  execFileSync("python3", ["-I", "-c", py, out, JSON.stringify(rows)]);
  return fs.readFileSync(out);
}

// ── the document ─────────────────────────────────────────────────────────────
const KEY_BYTES = buildKey([["person", "Monica Delvane", "Wilbraham Pentreath", "", "", "spreadsheet", 1],
  ["person-token", "Monica", "Wilbraham", "", "", "spreadsheet", 1]]);
const CASE = "Case Keep Phrase";
const A = "====== Page 1 ======\nPlaintiff Wilbraham Pentreath lives in Santa Wilbraham, California.\nLater Wilbraham called from Palo Ruscombe.\n";

let srv = null, browser = null;
async function newReader() {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const page = await context.newPage();
  const log = { errors: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) log.errors.push("console: " + m.text()); });
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(srv.base + "/viewer/text-reader.html");
  await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await page.evaluate(async ({ CASE, A, keyBytes }) => {
    const top = await navigator.storage.getDirectory();
    try { await top.removeEntry(CASE, { recursive: true }); } catch { /* none yet */ }
    const dir = await top.getDirectoryHandle(CASE, { create: true });
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    await put(dir, "pseudonym_key.xlsx", new Uint8Array(keyBytes));
    const text = await dir.getDirectoryHandle("Text Files", { create: true });
    await put(text, "A Note.txt", A);
    await window.__textReaderAdoptFolder(dir);
  }, { CASE, A, keyBytes: Array.from(KEY_BYTES) });
  await page.evaluate(() => { const t = document.getElementById("reel-toggle"); if (t && t.checked) { t.checked = false; t.dispatchEvent(new Event("change")); } });
  await page.evaluate(() => window.__textReaderOpenDoc("A Note.txt"));
  await page.waitForFunction(() => document.querySelectorAll("#pages .tpage .page-body .pn").length > 0);
  await page.waitForTimeout(800);
  return { context, page, log, close: () => context.close() };
}
// Select the text from `a` through `b` (each the first time it stands), across the page's nodes.
const select = (p, a, b) => p.evaluate(({ a, b }) => {
  const body = document.querySelector("#pages .page-body");
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let t; (t = walker.nextNode());) nodes.push(t);
  const flat = nodes.map((t) => t.data).join("");
  const s = flat.indexOf(a), e = flat.indexOf(b, s) + b.length;
  if (s < 0 || e < s) return null;
  const at = (i) => { let n = 0; for (const t of nodes) { if (i <= n + t.data.length) return [t, i - n]; n += t.data.length; } return null; };
  const r = document.createRange();
  r.setStart(...at(s));
  r.setEnd(...at(e));
  const sel = document.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  return r.toString();
}, { a, b });
const pop = (p) => p.evaluate(() => ({
  shown: !document.getElementById("flag-pop").hidden,
  keep: !document.getElementById("flag-pop-keep").hidden,
  phrase: !document.getElementById("flag-pop-keep-phrase").hidden,
}));
const menu = (p) => p.evaluate(() => ({
  shown: !document.getElementById("keep-menu").hidden,
  value: document.getElementById("keep-menu-value").textContent,
  here: !document.getElementById("keep-menu-here").hidden,
  fakeIt: !document.getElementById("keep-menu-fake-it").hidden,
}));
const keptWords = (p) => p.evaluate(() => [...document.querySelectorAll("#pages .pn.kept")].map((s) => s.dataset.real));

async function run() {
  srv = await startServer();
  browser = await launchBrowser(chromium, CHROME);
  try {
    const r = await newReader();
    const p = r.page;
    console.log("1. a phrase holding a faked word is offered a keep of its own");
    check("selected", await select(p, "Santa", "Monica,"), "Santa Monica,");
    await select(p, "Santa", "Monica");
    await p.waitForTimeout(400);
    const p1 = await pop(p);
    check("the pop-up up, with Keep… and Keep phrase…", [p1.shown, p1.keep, p1.phrase], [true, true, true]);
    await p.evaluate(() => document.getElementById("flag-pop-keep-phrase").click());
    await p.waitForTimeout(200);
    const m1 = await menu(p);
    check("the menu is about the whole phrase", [m1.shown, m1.value], [true, "Santa Monica"]);
    check("…offering neither here-only nor fake-it", [m1.here, m1.fakeIt], [false, false]);
    await p.evaluate(() => document.getElementById("keep-menu-never").click());
    await p.waitForTimeout(400);
    check("the faked word alone is not kept", await keptWords(p), []);
    const flags = await p.evaluate(() => document.getElementById("keeps-list").textContent);
    truthy("the phrase is on the list: " + flags.replace(/\s+/g, " ").slice(0, 200), /Santa Monica/.test(flags));

    console.log("2. a phrase holding a flagged word");
    await select(p, "Ruscombe", "Ruscombe");
    await p.waitForTimeout(400);
    await p.evaluate(() => document.getElementById("flag-pop-btn").click());
    await p.waitForTimeout(600);
    await select(p, "Palo", "Ruscombe");
    await p.waitForTimeout(400);
    const p2 = await pop(p);
    check("Keep phrase… is offered", [p2.shown, p2.phrase], [true, true]);

    console.log("3. words with nothing faked or flagged are not asked");
    await select(p, "lives", "in");
    await p.waitForTimeout(400);
    check("no Keep phrase…", (await pop(p)).phrase, false);
    check("no page errors", r.log.errors, []);
    await r.close();
  } finally {
    await browser.close();
    srv.stop();
  }
  console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} passed`);
  process.exit(fails ? 1 : 0);
}
await run();
