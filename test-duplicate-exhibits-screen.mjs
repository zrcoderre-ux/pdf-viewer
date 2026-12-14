// Browser test for the text reader's ⧉ Duplicate exhibits (viewer/text-reader.js
// "DUPLICATE EXHIBITS", viewer/duplicate-exhibits.js). The owner (2026-12-13):
// "Flag when the same document is attached to several declarations, so you
// read it once."
//
//   1. a folder where two declarations attach the same lease, and one an
//      excerpt of the other's ledger, shows ⧉ Duplicate exhibits (2);
//   2. the popup lists the lease with the copy to read first, and the
//      excerpt under the longer exhibit;
//   3. a click on a copy opens its document at the exhibit's page;
//   4. Copy list puts the list on the clipboard;
//   5. a folder where nothing repeats shows no button.
//
// Run: node test-duplicate-exhibits-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a
// free port in 8130-8199; exits 0 with SKIP where any is missing. Every word
// is invented. With DUPES_SHOT=<path> it saves a picture of the popup there.

import { spawn } from "node:child_process";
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

// Invented papers: sentences drawn from a pool by a seeded walk.
const paper = (seed, n, pool) => {
  let x = seed;
  const out = [];
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    const a = pool[x % pool.length];
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out.push(`${i + 1}. ${a} ${pool[x % pool.length].toLowerCase()} Section ${(x % 40) + 1}.`);
  }
  return out;
};
const LEASE_POOL = ["Tenant shall pay the monthly rent on the first day of each month.", "Landlord shall keep the roof and the outer walls in good repair.", "No assignment of this lease is valid without written consent.", "The premises are let for use as a warehouse and for no other use.", "Notice under this lease is given in writing at the address below.", "The deposit is held without interest for the whole of the term.", "Either party may end the term on ninety days written notice."];
const LEDGER_POOL = ["Invoice posted and carried to the balance forward.", "Payment received by check and applied to the oldest charge.", "Late charge assessed under the schedule of fees.", "Credit entered for the returned pallets.", "Balance carried to the next statement.", "Adjustment entered after the quarterly count."];
const LETTER_POOL = ["We write about the loading dock.", "The gate was found open on the morning of the count.", "Please confirm the date of the next inspection.", "Our records show no notice was received.", "We ask for a reply within ten days."];
const LEASE = paper(7, 70, LEASE_POOL), LEDGER = paper(99, 80, LEDGER_POOL), LETTER = paper(31, 40, LETTER_POOL);
const page = (n, lines) => [`====== Page ${n} ======`, ...lines].join("\n");
const numbered = (lines) => lines.map((l, i) => String((i % 28) + 1).padStart(2) + "  " + l);
const ONE = "Declaration of Dana Whitaker ISO Motion for Summary Judgment.txt";
const TWO = "Declaration of Lena Okafor ISO Opposition.txt";
const THREE = "Lodged Compendium of Evidence.txt";
const DOCS = {
  [ONE]: [page(1, numbered(["I, Dana Whitaker, declare:", "1. I keep the records of the warehouse.", "2. A true copy of the lease is attached as Exhibit A.", "3. A true copy of the ledger is attached as Exhibit B."])), page(2, ["", "                         EXHIBIT A"]), page(3, LEASE.slice(0, 35)), page(4, LEASE.slice(35)), page(5, ["                         EXHIBIT B"]), page(6, LEDGER.slice(0, 40)), page(7, LEDGER.slice(40))].join("\n") + "\n",
  [TWO]: [page(1, numbered(["I, Lena Okafor, declare:", "1. I signed the lease attached as Exhibit 1.", "2. Pages of the ledger are attached as Exhibit 2.", "3. My letter is attached as Exhibit 3."])), page(2, ['                         EXHIBIT "1"']), page(3, LEASE.slice(0, 35)), page(4, LEASE.slice(35)), page(5, ['                         EXHIBIT "2"']), page(6, LEDGER.slice(20, 55)), page(7, ['                         EXHIBIT "3"']), page(8, LETTER)].join("\n") + "\n",
  [THREE]: [page(1, ["COMPENDIUM OF EVIDENCE"]), page(2, ["EXHIBIT 12 - Lease"]), page(3, LEASE.slice(0, 35)), page(4, LEASE.slice(35))].join("\n") + "\n",
};
const PLAIN = { [ONE]: [page(1, ["I declare."]), page(2, ["EXHIBIT A"]), page(3, LEASE)].join("\n") + "\n", [TWO]: [page(1, ["I declare."]), page(2, ["EXHIBIT 1"]), page(3, LETTER)].join("\n") + "\n" };

const browser = await launchBrowser(chromium, CHROME);
try {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.DUPES_SHOT ? 2 : 1 });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.goto(`http://127.0.0.1:${port}/viewer/text-reader.html`);
  await pg.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
  await pg.evaluate(async ({ DOCS, PLAIN }) => {
    const top = await navigator.storage.getDirectory();
    const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const make = async (name, docs) => {
      try { await top.removeEntry(name, { recursive: true }); } catch { /* none yet */ }
      const dir = await top.getDirectoryHandle(name, { create: true });
      const text = await dir.getDirectoryHandle("Text Files", { create: true });
      for (const [n, body] of Object.entries(docs)) await put(text, n, body);
      return dir;
    };
    window.__plain = await make("Case Dupes None", PLAIN);
    window.__case = await make("Case Dupes Screen", DOCS);
    await window.__textReaderAdoptFolder(window.__case);
  }, { DOCS, PLAIN });
  await pg.waitForFunction(() => !document.getElementById("dupe-btn").hidden, null, { timeout: 15000 });

  console.log("1. the button counts what repeats");
  check("one lease attached three times, one excerpt", await pg.locator("#dupe-btn").textContent(), "⧉ Duplicate exhibits (2)");

  console.log("2. the popup");
  await pg.evaluate(() => document.getElementById("dupe-btn").click());
  const groups = () => pg.locator("#dupe-pop .de-group").evaluateAll((els) => els.map((g) => [...g.querySelectorAll(".de-member")].map((m) => m.querySelector(".de-lead").textContent + ": " + m.querySelector(".de-go").textContent + " — " + m.querySelector(".de-sub").textContent)));
  const got = await groups();
  check("the lease, the first copy to read", got[0], [
    "Read: Ex. A to Declaration of Dana Whitaker ISO Motion for Summary Judgment — 3 pages, PDF pp. 2–4",
    "Same as it: Ex. 1 to Declaration of Lena Okafor ISO Opposition — 3 pages, PDF pp. 2–4",
    "Same as it: Ex. 12 to Lodged Compendium of Evidence — 3 pages, PDF pp. 2–4",
  ]);
  check("…its text identical", await pg.locator("#dupe-pop .de-group").first().locator("> .de-sub").textContent(), "identical text");
  check("the excerpt under the longer ledger", got[1], [
    "Read: Ex. B to Declaration of Dana Whitaker ISO Motion for Summary Judgment — 3 pages, PDF pp. 5–7",
    "Part of it: Ex. 2 to Declaration of Lena Okafor ISO Opposition — 2 pages, PDF pp. 5–6",
  ]);
  check("the letter is in no row", got.length, 2);
  check("the head counts them", await pg.locator("#dupe-pop .de-head").textContent(), "Duplicate exhibits — 6 exhibits read: 1 attached more than once, 1 part of a longer one");
  if (process.env.DUPES_SHOT) await pg.screenshot({ path: process.env.DUPES_SHOT });

  console.log("4. Copy list");
  await pg.locator("#dupe-pop button.primary").click();
  await pg.waitForFunction(() => /Copied/.test((document.querySelector("#dupe-pop .de-note") || {}).textContent || ""));
  const clip = await pg.evaluate(() => navigator.clipboard.readText());
  check("the list is on the clipboard", clip.split("\n").slice(0, 4), [
    "Ex. A to Declaration of Dana Whitaker ISO Motion for Summary Judgment (PDF pp. 2–4)",
    "  same as: Ex. 1 to Declaration of Lena Okafor ISO Opposition (PDF pp. 2–4)",
    "  same as: Ex. 12 to Lodged Compendium of Evidence (PDF pp. 2–4)",
    "  identical text",
  ]);

  console.log("3. a click goes to the exhibit");
  await pg.locator("#dupe-pop .de-go", { hasText: "Ex. 1 to Declaration of Lena" }).click();
  await pg.waitForFunction(() => [...document.querySelectorAll(".tpage")].some((s) => /EXHIBIT "1"/.test(s.textContent)), null, { timeout: 15000 });
  await pg.waitForTimeout(600);
  check("the popup is shut", await pg.locator("#dupe-pop").isHidden(), true);
  const top = await pg.evaluate(() => {
    const secs = [...document.querySelectorAll(".tpage")].filter((s) => /EXHIBIT "1"/.test(s.textContent));
    if (!secs.length) return null;
    const r = secs[0].getBoundingClientRect();
    return r.top > -5 && r.top < window.innerHeight / 2;
  });
  check("the exhibit's first page is at the top", top, true);

  console.log("5. a folder where nothing repeats");
  await pg.evaluate(() => window.__textReaderAdoptFolder(window.__plain));
  await pg.waitForTimeout(3000);
  check("no button", await pg.evaluate(() => document.getElementById("dupe-btn").hidden), true);
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
