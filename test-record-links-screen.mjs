// Browser test for a brief's record cites as links in PDF mode (text-reader.js
// "RECORD LINKS", record-links.js, record-cites.js, citation-linker.js
// documentPages/rectsForSpans, split-view.js show). The owner (2026-12-30):
// "hyperlink record citations in PDF+ … opened in either a new window or side
// by side. I could manually connect the record cite format to the correct pdf
// when it is not obvious … limited to the parties briefs".
//
//   1. a motion's record cites are links, a wrapped one on both its lines and
//      not over the line number between them; its attached declaration and
//      exhibit, and a declaration filed apart, have none;
//   2. a click opens the cited page side by side, a second one turns it;
//   3. Ctrl+click opens a window, used again for the next cite to that PDF;
//   4. a cite with no PDF asks for one, and links every cite to it;
//      the box offers every PDF of the folder, the declarations too, one
//      renamed or added since PDF-Linker's run (owner, 2026-12-30);
//   5. a form the grammar does not read is named by hand;
//   6. the switch turns one PDF's links off and on, kept over a reload;
//  7b. one cite corrected by hand moves alone (owner, 2026-12-30: "changing
//      specific links that are incorrect corrupts the rest");
//  7c. "opens at PDF page" follows the page turned to in that PDF, and a page
//      typed stands (owner, 2026-12-30);
//  7d. "(Decl. Quistrell, Exh. 1.)", both behind the brief: a link each, and
//      the name linked by hand leaves the exhibit's (owner, 2026-12-31);
//   8. a PDF renamed in the viewer or outside PDF+ keeps its links, now and
//      on the next opening (owner, 2026-12-30: "links need to update when a
//      pdf name is changed");
//   7. a zoom draws them again over their words; the menu changes the click.
//
// Run: node test-record-links-screen.mjs   (from the repo root). Needs
// Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium) and a
// free port in 8130-8199; exits 0 with SKIP where any is missing. Every word
// is invented. With RECORD_SHOT=<path> it saves pictures there.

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

const SUB = "Original Text (real names - do not share)";
const MOTION = "A Motion for Summary Judgment.pdf", DECL = "B Marsh Decl ISO Motion.pdf", DEPO = "C Lodged Transcript.pdf", LATE = "D Wexley Decl.pdf", OPP = "E Opposition to MSJ.pdf";
// The declaration as the run knew it, renamed since; LATE was added since.
const OLD = "Doc 17.pdf";
const STORE = {
  format: 1, branch: "Cited", cites: [],
  files: {
    [MOTION]: { pages: 4, printed: [], paragraphs: [], exhibits: { 1: [3] }, outline: [] },
    [OLD]: { pages: 5, printed: [], paragraphs: [[0, 1], [0, 2], [1, 3], [2, 5], [2, 6]], exhibits: { C: [3] }, outline: [] },
    [DEPO]: { pages: 4, printed: [[1], [44], [45], [46]], paragraphs: [], exhibits: {}, outline: [] },
  },
};
const PAGES = {
  [MOTION]: [
    ["MEMORANDUM OF POINTS AND AUTHORITIES", "The notice was sent in March. (Marsh Decl., ¶ 5.) It was", "received the same week. (Id., Ex. C, p. 1; Okafor Depo.", "45:3-10.) See Aguilar v. Atlantic Richfield Co. (2001)", "25 Cal.4th 826, 850. (Pltf. Lodging at 46.) The roof was", "never finished. (Marsh Decl.,", "¶ 3; Ex. Z.)", "", "", ""],
    ["Again, the notice is not disputed. (Pltf. Lodging at 44.)", "Okafor agrees. (Okafor Depo. 46:1-9.)", "So does Wexley. (Wexley Decl., ¶ 2.)", "The bid was late. (Decl. Quistrell, Exh. 1.)", "Nobody says it was not. (Opp. at 2; Decl. Marsh¶ 5; Marsh Decl. 6.)", "", "", "", "", "", ""],
    ["DECLARATION OF LEE QUISTRELL", "I, Lee Quistrell, declare:", "1. I have read the Marsh Decl., ¶ 5.", "", "", "", "", "", "", ""],
    ["EXHIBIT 1", "Marsh Decl., ¶ 6"],
  ],
  [DECL]: [["DECLARATION OF DANA MARSH", "1. As I say in the Marsh Decl., ¶ 5."], ["3. Third"], ["5. Fifth"], ["EXHIBIT C"], ["Exhibit C page two"]],
  [LATE]: [["DECLARATION OF LEE WEXLEY", "1. I am a roofer."], ["2. It leaked."]],
  [OPP]: [["OPPOSITION"], ["2"]],
  [DEPO]: [["1"], ["44"], ["45"], ["46"]],
};

const browser = await launchBrowser(chromium, CHROME);
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: process.env.RECORD_SHOT ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  page.on("pageerror", (e) => errors.push(e.message));
  const url = `http://127.0.0.1:${port}/viewer/text-reader.html`;
  const start = async (make) => {
    await page.goto(url);
    await page.waitForFunction(() => !!window.__textReaderAdoptFolder && !!window.__textReaderOpenDoc);
    await page.evaluate(async ({ STORE, SUB, PAGES, make, OLD, DECL }) => {
      const top = await navigator.storage.getDirectory();
      if (make) {
        const { PDFDocument, StandardFonts } = await import("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js");
        try { await top.removeEntry("Case Record Links", { recursive: true }); } catch { /* none yet */ }
        const dir = await top.getDirectoryHandle("Case Record Links", { create: true });
        const put = async (d, name, data) => { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); };
        const text = await dir.getDirectoryHandle("Text Files", { create: true });
        for (const [name, pages] of Object.entries(PAGES)) {
          const pdf = await PDFDocument.create();
          const font = await pdf.embedFont(StandardFonts.TimesRoman);
          for (const lines of pages) {
            const p = pdf.addPage([612, 792]);
            lines.forEach((l, i) => {
              if (lines.length >= 8) p.drawText(String(i + 1), { x: 60, y: 700 - i * 24, size: 12, font });
              if (l) p.drawText(l, { x: 108, y: 700 - i * 24, size: 13, font });
            });
          }
          const bytes = await pdf.save();
          await put(dir, name, bytes);
          if (name === DECL) STORE.files[OLD].stat = [bytes.length, 1];
          else if (STORE.files[name]) STORE.files[name].stat = [bytes.length, 1];
          // Paired with an export only for the motion: the rest are renamed alone.
          if (name === Object.keys(PAGES)[0]) await put(text, name.replace(/\.pdf$/, ".txt"), pages.map((l, i) => `====== Page ${i + 1} ======\n${l.map((t, k) => `${String(k + 1).padStart(2)}  ${t}`).join("\n")}`).join("\n") + "\n");
        }
        await put(await dir.getDirectoryHandle(SUB, { create: true }), "Cited Pages.json", JSON.stringify(STORE));
      }
      window.__case = await top.getDirectoryHandle("Case Record Links");
      await window.__textReaderAdoptFolder(window.__case);
      await window.__textReaderOpenDoc(Object.keys(PAGES)[0].replace(/\.pdf$/, ".txt"));
    }, { STORE, SUB, PAGES, make, OLD, DECL });
    await page.waitForFunction(() => !document.getElementById("pdf-mode-btn").disabled, null, { timeout: 20000 });
    await page.click("#pdf-mode-btn");
  };
  const frameOf = async (sel) => {
    const el = await page.waitForSelector(sel, { timeout: 20000, state: "attached" });
    const fr = await el.contentFrame();
    await fr.waitForFunction(() => window.__pdfViewerCompare && window.__pdfViewerCompare.ready(), null, { timeout: 20000 });
    await fr.waitForTimeout(500);
    return fr;
  };
  // Each cite once: its place in words, its state, its boxes.
  const links = (fr) => fr.evaluate(() => {
    const out = new Map();
    for (const a of document.querySelectorAll("a.record-link")) {
      const n = Number(a.closest(".page-wrapper").dataset.pageNumber || [...document.querySelectorAll(".page-wrapper")].indexOf(a.closest(".page-wrapper")) + 1);
      const k = `${n} ${a.dataset.state} ${a.title.replace(/\. (?:Click|Right).*$/, "")}`;
      out.set(k, (out.get(k) || 0) + 1);
    }
    return [...out.keys()];
  });
  const under = (fr, title) => fr.evaluate((title) => [...document.querySelectorAll("a.record-link")].filter((a) => a.title.startsWith(title)).map((a) => {
    const r = a.getBoundingClientRect();
    const x = r.left + 2, x2 = r.right - 2, y = r.top + r.height / 2;
    const at = (px) => { a.style.pointerEvents = "none"; const all = document.elementsFromPoint(px, y).find((e) => e.closest(".textLayer") && e.tagName === "SPAN"); a.style.pointerEvents = ""; return all ? all.textContent : ""; };
    return [at(x), at(x2)];
  }), title);
  const click = (fr, title, o = {}) => fr.locator(`a.record-link[title^="${title}"]`).first().click(o);
  const second = async () => frameOf("iframe.pdf-split-second");
  const pageOf = (fr) => fr.evaluate(() => window.__pdfViewerVisiblePage());
  const shot = async (n) => { if (process.env.RECORD_SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.RECORD_SHOT.replace(/\.png$/, ` ${n}.png`) }); } };

  await start(true);
  let brief = await frameOf(`#pdf-mode iframe[title="${MOTION}"]`);

  console.log("1. the brief's record cites, and nothing else's");
  await brief.waitForSelector('a.record-link[title^="Wexley Decl., ¶ 2: "]', { state: "attached", timeout: 10000 }).catch(() => {});
  check("each cite, where it goes", await links(brief), [
    `1 placed Marsh Decl., ¶ 5: ${DECL}, PDF page 3`,
    `1 placed Marsh Decl., Ex. C, p. 1: ${DECL}, PDF page 5`,
    "1 open Okafor Depo., p. 45: its PDF is not known",
    `1 placed Marsh Decl., ¶ 3: ${DECL}, PDF page 2`,
    `1 partial Marsh Decl., Ex. Z: not found in ${DECL}, which opens at PDF page 1`,
    "2 open Okafor Depo., p. 46: its PDF is not known",
    `2 placed Wexley Decl., ¶ 2: ${LATE}, PDF page 2`,
    `2 placed Quistrell Decl.: ${MOTION}, PDF page 3`,
    `2 placed Quistrell Decl., Ex. 1: ${MOTION}, PDF page 4`,
    `2 placed Opp., p. 2: ${OPP}, PDF page 2`,
    `2 placed Marsh Decl., ¶ 5: ${DECL}, PDF page 3`,
    `2 placed Marsh Decl., ¶ 6: ${DECL}, PDF page 3`,
  ]);
  check("a wrapped cite: a box a line, none on the line number", (await under(brief, "Marsh Decl., ¶ 3")).map(([a, b]) => [a.slice(0, 5), b.slice(0, 5)]), [["never", "never"], ["¶ 3; ", "¶ 3; "]]);
  check("the case cited keeps its own link", await brief.locator('a.citation-link[data-kind="case"]').count() > 0, true);
  check("the switch counts what is to match", await page.locator("#pm-record").textContent(), "🔗 Record cites (2 to match)");
  await shot("links");

  console.log("2. side by side");
  await click(brief, "Marsh Decl., ¶ 5");
  let side = await second();
  check("the declaration beside, at the page", await pageOf(side), 3);
  check("no links in the declaration", await links(side), []);
  await shot("side by side");
  await click(brief, "Marsh Decl., Ex. C");
  await page.waitForTimeout(600);
  check("a second cite turns it", await pageOf(side), 5);

  console.log("3. a new window");
  const [win] = await Promise.all([ctx.waitForEvent("page"), click(brief, "Marsh Decl., ¶ 5", { modifiers: ["Control"] })]);
  await win.waitForFunction(() => window.__pdfViewerVisiblePage && window.__pdfViewerVisiblePage() === 3, null, { timeout: 20000 }).catch(() => {});
  check("the window is at the page", await pageOf(win), 3);
  const before = ctx.pages().length;
  await click(brief, "Marsh Decl., ¶ 3", { modifiers: ["Control"] });
  await win.waitForFunction(() => window.__pdfViewerVisiblePage() === 2, null, { timeout: 5000 }).catch(() => {});
  check("the next cite to it uses the same window", [await pageOf(win), ctx.pages().length - before], [2, 0]);
  await win.close();

  console.log("4. a cite with no PDF");
  await click(brief, "Okafor Depo., p. 45");
  check("asks which", await page.locator("#record-pop b").first().textContent(), "Which PDF is Okafor Depo.?");
  check("every PDF of the folder is offered", await page.locator("#record-pop .cp-file option").allTextContents(), ["Choose its PDF…", MOTION, DECL, DEPO, LATE, OPP]);
  await shot("choose");
  await page.locator("#record-pop .cp-file").selectOption(DEPO);
  await page.locator("#record-pop button.primary").click();
  await page.waitForFunction(() => document.getElementById("record-pop").hidden, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  check("every cite to it is linked", (await links(brief)).filter((l) => /Okafor/.test(l)), [`1 placed Okafor Depo., p. 45: ${DEPO}, PDF page 3`, `2 placed Okafor Depo., p. 46: ${DEPO}, PDF page 4`]);
  check("nothing left to match", await page.locator("#pm-record").textContent(), "🔗 Record cites");
  await click(brief, "Okafor Depo., p. 45");
  await page.waitForTimeout(1500);
  side = await second();
  check("…and opens beside, over the declaration", await pageOf(side), 3);

  console.log("5. a form named by hand");
  await brief.evaluate(() => {
    const span = [...document.querySelectorAll(".textLayer span")].find((s) => /Pltf\. Lodging at 46/.test(s.textContent));
    const t = span.firstChild, i = t.data.indexOf("Pltf.");
    const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + "Pltf. Lodging at 46".length);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const b = r.getBoundingClientRect();
    span.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: b.left + 5, clientY: b.top + 5, button: 2 }));
  });
  await brief.getByText("Link this record cite to a PDF…").click();
  check("its words, the page left off", await page.locator("#record-pop input[type=text]").inputValue(), "Pltf. Lodging");
  await page.locator("#record-pop input[type=text]").press("End");
  await page.keyboard.type("x"); await page.keyboard.press("Backspace");
  check("typing goes to the box", await page.locator("#record-pop input[type=text]").inputValue(), "Pltf. Lodging");
  await page.locator("#record-pop .cp-file").selectOption(DEPO);
  await page.locator("#record-pop .cp-how").selectOption("printed");
  await shot("by hand");
  await page.locator("#record-pop button.primary").click();
  await page.waitForFunction(() => document.getElementById("record-pop").hidden, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  check("linked on both pages", (await links(brief)).filter((l) => /Lodging/.test(l)), [`1 placed Pltf. Lodging, p. 46: ${DEPO}, PDF page 4`, `2 placed Pltf. Lodging, p. 44: ${DEPO}, PDF page 2`]);

  console.log("6. the switch, and what is kept");
  const all = await links(brief);
  await page.click("#pm-record");
  check("off: none", [await links(brief), await page.locator("#pm-record").getAttribute("aria-pressed")], [[], "false"]);
  await start(false);
  brief = await frameOf(`#pdf-mode iframe[title="${MOTION}"]`);
  check("still off after a reload", await links(brief), []);
  await page.click("#pm-record");
  check("on: the matches made are kept", await links(brief), all);

  console.log("7. zoom, and the click's own way");
  await brief.evaluate(() => document.getElementById("zoom-in").click());
  await brief.waitForTimeout(2500);
  check("the same links after a zoom", await links(brief), all);
  check("…over their words", (await under(brief, "Marsh Decl., ¶ 3")).map(([a, b]) => [a.slice(0, 5), b.slice(0, 5)]), [["never", "never"], ["¶ 3; ", "¶ 3; "]]);
  await click(brief, "Marsh Decl., ¶ 5", { button: "right" });
  await shot("menu");
  await brief.getByText("Make a click open a new window").click();
  const [win2] = await Promise.all([ctx.waitForEvent("page"), click(brief, "Marsh Decl., ¶ 5")]);
  await win2.waitForFunction(() => window.__pdfViewerVisiblePage && window.__pdfViewerVisiblePage() === 3, null, { timeout: 20000 }).catch(() => {});
  check("a plain click opens a window now", await pageOf(win2), 3);
  await win2.close();

  console.log("7b. one cite corrected");
  await click(brief, "Marsh Decl., ¶ 3", { button: "right" });
  await brief.getByText("Choose another PDF for this cite…").click();
  check("that cite alone, by default, at the page it opens now", [await page.locator("#record-pop input[name=record-scope]:checked").getAttribute("value"), await page.locator("#record-pop .cp-file").inputValue(), await page.locator("#record-pop .cp-start").inputValue(), await page.locator("#record-pop .cp-how").isVisible()], ["one", DECL, "2", false]);
  await page.locator("#record-pop .cp-start").fill("4");
  await shot("one cite");
  await page.locator("#record-pop button.primary").click();
  await page.waitForFunction(() => document.getElementById("record-pop").hidden, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const fixed = all.map((l) => (/¶ 3/.test(l) ? l.replace("PDF page 2", "PDF page 4") : l));
  check("it moves, and no other link does", await links(brief), fixed);
  all.splice(0, all.length, ...fixed);

  console.log("7d. a declaration behind the brief, and its exhibit");
  await brief.evaluate(() => window.__pdfViewerGoToPage(2));
  await click(brief, "Quistrell Decl.: ", { button: "right" });
  await brief.getByText("Open side by side", { exact: true }).click();
  await page.waitForTimeout(1500);
  const there = [await pageOf(await second())];
  await click(brief, "Quistrell Decl., Ex. 1: ", { button: "right" });
  await brief.getByText("Open side by side", { exact: true }).click();
  await page.waitForTimeout(1500);
  check("each part of the cite opens its own page", [...there, await pageOf(await second())], [3, 4]);
  await shot("declaration and exhibit");
  await brief.evaluate(() => {
    const span = [...document.querySelectorAll(".textLayer span")].find((s) => /Decl\. Quistrell/.test(s.textContent));
    const t = span.firstChild, i = t.data.indexOf("Decl.");
    const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + "Decl. Quistrell".length);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const b = r.getBoundingClientRect();
    span.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: b.left + 5, clientY: b.top + 5, button: 2 }));
  });
  await brief.getByText("Link this record cite to a PDF…").click();
  await page.locator("#record-pop .cp-file").selectOption(MOTION);
  await page.locator("#record-pop .cp-start").fill("3");
  await page.locator("#record-pop .cp-end").fill("3");
  await page.locator("#record-pop button.primary").click();
  await page.waitForFunction(() => document.getElementById("record-pop").hidden, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  check("the name linked by hand leaves its exhibit's link", (await links(brief)).filter((l) => /Quistrell/.test(l)), [`2 placed Decl. Quistrell: ${MOTION}, PDF page 3`, `2 placed Decl. Quistrell, Ex. 1: ${MOTION}, PDF page 4`]);
  all.splice(0, all.length, ...await links(brief));

  await brief.evaluate(() => {
    const span = [...document.querySelectorAll(".textLayer span")].find((s) => /Opp\. at 2/.test(s.textContent));
    const t = span.firstChild, i = t.data.indexOf("Opp");
    const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 3);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const b = r.getBoundingClientRect();
    span.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: b.left + 5, clientY: b.top + 5, button: 2 }));
  });
  await brief.getByText("Link this record cite to a PDF…").click();
  await page.locator("#record-pop .cp-file").selectOption(OPP);
  await page.locator("#record-pop button.primary").click();
  await page.waitForFunction(() => document.getElementById("record-pop").hidden, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  check("“Opp” linked by hand takes in the page after it", (await links(brief)).filter((l) => /Opp\b/.test(l) && !/Quistrell/.test(l)), [`2 placed Opp, p. 2: ${OPP}, PDF page 2`]);
  all.splice(0, all.length, ...await links(brief));

  console.log("7c. the page follows the PDF being looked through");
  const pageBox = page.locator("#record-pop .cp-start");
  const turn = async (n) => { await (await second()).evaluate((n) => window.__pdfViewerGoToPage(n), n); await page.waitForTimeout(700); return pageBox.inputValue(); };
  await click(brief, "Marsh Decl., ¶ 5", { button: "right" });
  await brief.getByText("Open side by side", { exact: true }).click();
  await second();
  await (await second()).evaluate(() => window.__pdfViewerGoToPage(4));
  await page.waitForTimeout(500);
  await click(brief, "Marsh Decl., ¶ 5", { button: "right" });
  await brief.getByText("Choose another PDF for this cite…").click();
  check("the page the PDF beside is on", await pageBox.inputValue(), "4");
  check("…and each one turned to", [await turn(2), await turn(5)], ["2", "5"]);
  await brief.evaluate(() => window.__pdfViewerGoToPage(2));
  await page.waitForTimeout(500);
  check("the brief's own pages are not taken", await pageBox.inputValue(), "5");
  await pageBox.fill("3");
  check("a page typed stands", await turn(1), "3");
  await pageBox.fill("");
  check("…until the box is emptied", await turn(4), "4");
  await page.locator("#record-pop input[value=source]").check();
  check("the whole source's first page is never filled in so", await turn(2), "");
  await page.locator("#record-pop button", { hasText: "Cancel" }).click();

  console.log("8. a PDF renamed: its links follow");
  await click(brief, "Marsh Decl., ¶ 5", { button: "right" });
  await brief.getByText("Make a click open side by side").click();
  const pmTo = async (name) => { await page.evaluate((n) => { document.getElementById("pm-pick").click(); [...document.querySelectorAll("#pm-order-panel li")].find((o) => o.dataset.name === n).click(); }, name); return frameOf(`#pdf-mode iframe[title="${name}"]`); };
  const renameIn = async (fr, to) => { await fr.click("#filename"); await page.keyboard.press("Control+A"); await page.keyboard.type(to); await page.keyboard.press("Enter"); await page.waitForTimeout(1200); };
  const NEW = "Tab 3.pdf";
  await renameIn(await pmTo(DECL), "Tab 3");
  brief = await pmTo(MOTION);
  check("every link to it goes to the new name", (await links(brief)).filter((l) => /Marsh/.test(l)), all.filter((l) => /Marsh/.test(l)).map((l) => l.replace(DECL, NEW)));
  await click(brief, "Marsh Decl., ¶ 5");
  await page.waitForTimeout(1500);
  check("…and opens it", await pageOf(await second()), 3);
  await renameIn(await pmTo(DEPO), "Volume One");
  await start(false);
  brief = await frameOf(`#pdf-mode iframe[title="${MOTION}"]`);
  await brief.waitForSelector('a.record-link[title^="Wexley Decl., ¶ 2: "]', { state: "attached", timeout: 10000 }).catch(() => {});
  check("all still there on the next opening, the matches made by hand too", await links(brief), all.map((l) => l.replace(DECL, NEW).replace(DEPO, "Volume One.pdf")));
  // Renamed outside PDF+.
  await page.evaluate(async () => { const h = await window.__case.getFileHandle("Volume One.pdf"); await h.move("Volume 1 of 2.pdf"); });
  await start(false);
  brief = await frameOf(`#pdf-mode iframe[title="${MOTION}"]`);
  await brief.waitForSelector('a.record-link[title*="Volume 1 of 2"]', { state: "attached", timeout: 10000 }).catch(() => {});
  check("…and after a rename outside PDF+", (await links(brief)).filter((l) => /Okafor/.test(l)), all.filter((l) => /Okafor/.test(l)).map((l) => l.replace(DEPO, "Volume 1 of 2.pdf")));
  check("no page errors", errors, []);
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
