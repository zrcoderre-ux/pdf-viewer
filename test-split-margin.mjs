// Browser test for where a PDF stands sideways in ⫴ Side by side
// (viewer.js, sidewaysStart): a page wider than its half is moved over so
// the blank margin left of a pleading's line numbers is what is cut, never
// the numbers, and the words at the right are in where the margin allows;
// a half too narrow for both is zoomed out to fit them (fitInk), and back.
//
// Run: node test-split-margin.mjs   (from the repo root)
//
// Needs Playwright (/opt/node-tools), Chromium (/opt/pw-browsers/chromium)
// and a free port in 8130-8199 for python3's http.server; exits 0 with SKIP
// where any is missing. Every name in it is invented.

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
const near = (label, got, want, tol = 4) => {
  const ok = Math.abs(got - want) <= tol;
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : ` (got ${got}, want ${want} ± ${tol})`}`);
};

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
async function startServer(cwd) {
  let port = 0;
  for (let p = 8130; p <= 8199; p++) if (await portFree(p)) { port = p; break; }
  if (!port) skip("no free port in 8130-8199");
  const proc = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd, stdio: "ignore" });
  await waitPort(port);
  return { base: `http://127.0.0.1:${port}`, stop: () => { try { proc.kill("SIGTERM"); } catch { /* gone */ } } };
}


/**
 * A pleading page made with the vendored pdf-lib: margin numbers 1-28 whose
 * left edge is at x = 54, body text from 90 to the right margin, and
 * (`firm`) a firm's name printed up the margin left of the numbers.
 * `plain` is a letter instead: no numbers, text from x = 100.
 */
async function makePdf(page, { firm = false, plain = false } = {}) {
  return Buffer.from(await page.evaluate(async ({ firm, plain }) => {
    const { PDFDocument, StandardFonts, degrees } = await import(new URL("/viewer/vendor/pdf-lib/pdf-lib.esm.min.js", location.href).href);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.TimesRoman);
    for (let k = 1; k <= 2; k++) {
      const pg = pdf.addPage([612, 792]);
      for (let n = 1; n <= 28; n++) {
        const y = 740 - n * 24;
        if (!plain) pg.drawText(String(n), { x: 54, y, size: 12, font });
        pg.drawText(`Line ${n} of page ${k} runs to the right margin of the sheet and ends here.`, { x: plain ? 100 : 90, y, size: 12, font });
      }
      if (firm) pg.drawText("WRENFIELD ASHDALE LLP 400 INVENTED STREET", { x: 30, y: 200, size: 8, font, rotate: degrees(90) });
    }
    return Array.from(await pdf.save());
  }, { firm, plain }));
}
async function frameOf(page, selector) {
  for (let k = 0; k < 200; k++) {
    const h = await page.$(selector);
    const f = h && (await h.contentFrame());
    if (f) return f;
    await page.waitForTimeout(100);
  }
  return null;
}
const pagesIn = (f, n) => f.waitForFunction((k) => document.querySelectorAll("#pages > .page-wrapper").length === k, n, { timeout: 20000 });

/** Where a viewer stands sideways, and where its margin numbers and its text's right end are on the screen. */
const stand = (f) => f.evaluate(() => {
  const spans = [...document.querySelectorAll("#pages > .page-wrapper .textLayer span")];
  // The viewer empties the margin numbers' spans so a selection leaves them out (applySelectableArea).
  const nums = spans.filter((s) => s.textContent === "" && s.offsetLeft < 80);
  const body = spans.filter((s) => /^Line \d/.test(s.textContent.trim()));
  const min = (a, k) => Math.round(Math.min(...a.map((s) => s.getBoundingClientRect()[k])));
  const max = (a, k) => Math.round(Math.max(...a.map((s) => s.getBoundingClientRect()[k])));
  const cs = getComputedStyle(document.getElementById("viewer-container"));
  const roomLeft = Math.round(document.getElementById("viewer-container").getBoundingClientRect().left + window.scrollX + parseFloat(cs.paddingLeft));
  const roomRight = Math.round(document.documentElement.clientWidth - parseFloat(cs.paddingRight));
  const page = document.querySelector("#pages > .page-wrapper").getBoundingClientRect();
  const s = document.scrollingElement;
  return {
    x: Math.round(window.scrollX), max: Math.round(s.scrollWidth - s.clientWidth), roomLeft, roomRight,
    numsLeft: nums.length ? min(nums, "left") : null, bodyLeft: body.length ? min(body, "left") : null,
    bodyRight: body.length ? max(body, "right") : null, pageRight: Math.round(page.right), pageWidth: Math.round(page.width),
  };
});
const settled = async (page, f, want) => {
  await f.waitForFunction((w) => Math.abs(window.scrollX - w) <= 2, want, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(250);
};

let site = null, browser = null;
async function run() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "split-margin-site-"));
  execFileSync("bash", [path.join(REPO, "pwa", "build-site.sh"), out], { stdio: "ignore" });
  site = await startServer(out);
  browser = await launchBrowser(chromium, CHROME);
  try {
    const ctx0 = await browser.newContext();
    const p0 = await ctx0.newPage();
    await p0.goto(site.base + "/index.html");
    const PLEADING = await makePdf(p0, { firm: true });
    const LETTER = await makePdf(p0, { plain: true });
    await ctx0.close();
    fs.writeFileSync(path.join(out, "A Motion.pdf"), PLEADING);

    const open = async (width, zoom) => {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const pg = await ctx.newPage();
      const errs = [];
      pg.on("pageerror", (e) => errs.push(e.message));
      pg.on("dialog", (d) => d.accept().catch(() => {}));
      await pg.addInitScript((z) => { try { localStorage.setItem("pdfViewerZoom", z); } catch { /* ok */ } }, String(zoom));
      await pg.goto(site.base + "/viewer/viewer.html?file=" + encodeURIComponent("/A Motion.pdf"));
      await pagesIn(pg.mainFrame(), 2);
      return { ctx, pg, errs };
    };
    const beside = async (pg, bytes, name) => {
      await pg.evaluate(() => { window.showOpenFilePicker = undefined; });
      const [chooser] = await Promise.all([pg.waitForEvent("filechooser"), pg.click(".pdf-split-actions .primary")]);
      await chooser.setFiles({ name, mimeType: "application/pdf", buffer: bytes });
      const right = await frameOf(pg, "iframe.pdf-split-second");
      await pagesIn(right, 2);
      await right.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper .textLayer span").length > 20, null, { timeout: 10000 });
      return right;
    };

    console.log("A. alone, a page wider than the window still opens at its left edge");
    {
      const { ctx, pg, errs } = await open(900, 1.5);
      await pg.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper .textLayer span").length > 20, null, { timeout: 10000 });
      await pg.waitForTimeout(300);
      const a = await stand(pg.mainFrame());
      truthy("the page is wider than its room", a.pageWidth > a.roomRight - a.roomLeft);
      check("…and stands at scrollX 0", a.x, 0);
      check("no page errors", errs, []);
      await ctx.close();
    }

    console.log("B. side by side, the page wider than its half by less than its left margin");
    {
      // 100%: a 612px page in a half of 697px less the rails.
      const { ctx, pg, errs } = await open(1400, 1);
      await pg.click("#split-toggle");
      await pg.waitForURL(/\/viewer\/split\.html\?file=/, { timeout: 10000 });
      const left = await frameOf(pg, "#stage > iframe:not(.pdf-split-second)");
      await pagesIn(left, 2);
      await left.waitForFunction(() => document.querySelectorAll("#pages > .page-wrapper .textLayer span").length > 20, null, { timeout: 10000 });
      const right = await beside(pg, LETTER, "B Letter.pdf");
      await pg.waitForTimeout(600);
      let a = await stand(left);
      if (a.pageWidth <= a.roomRight - a.roomLeft) {
        // The rails left the page room at this width: narrow the left side until it has none.
        const bar = await pg.evaluate(() => { const r = document.querySelector(".pdf-split-bar").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 80 }; });
        await pg.mouse.move(bar.x, bar.y); await pg.mouse.down(); await pg.mouse.move(600, bar.y, { steps: 6 }); await pg.mouse.up();
        await pg.waitForTimeout(600);
        a = await stand(left);
      }
      truthy("the page is wider than its half", a.pageWidth > a.roomRight - a.roomLeft);
      truthy("it is moved over", a.x > 0);
      truthy("…the margin numbers still in", a.numsLeft >= a.roomLeft);
      truthy("…and the words' right end in", a.bodyRight <= a.roomRight);
      truthy("…the page's own right edge with them, where the margin allowed", a.x === a.max ? a.pageRight <= a.roomRight + 1 : a.numsLeft - a.roomLeft <= 9);

      const dragTo = async (x) => {
        const b = await pg.evaluate(() => { const r = document.querySelector(".pdf-split-bar").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 80 }; });
        await pg.mouse.move(b.x, b.y); await pg.mouse.down(); await pg.mouse.move(x, b.y, { steps: 6 }); await pg.mouse.up();
        await pg.waitForTimeout(900);
      };
      const zoomOf = (f) => f.evaluate(() => Math.round(parseFloat(document.getElementById("zoom-level").value)));

      console.log("   the reader's own sideways place is kept");
      await left.evaluate(() => window.scrollTo({ left: 0, behavior: "instant" }));
      await pg.waitForTimeout(300);
      await dragTo(680);
      const kept = await stand(left);
      truthy("(the page still wider than its side)", kept.pageWidth > kept.roomRight - kept.roomLeft);
      check("…at the reader's zoom", await zoomOf(left), 100);
      truthy("scrolled back to the margin, a dragged divider does not take it away", kept.numsLeft - kept.roomLeft > 20);

      console.log("   too narrow for the numbers and the whole line: zoomed out to fit them");
      await dragTo(430);
      const n = await stand(left);
      const z = await zoomOf(left);
      truthy(`zoomed out (${z}%)`, z < 100 && z > 25);
      truthy("…the margin numbers in", n.numsLeft >= n.roomLeft);
      truthy("…and the lines' right end in", n.bodyRight <= n.roomRight + 1);
      near("…the lines filling the half, numbers to end", (n.bodyRight - n.numsLeft) / (n.roomRight - n.roomLeft - 16), 1, 0.03);
      check("the zoom remembered is still the reader's", await left.evaluate(() => localStorage.getItem("pdfViewerZoom")), "1");

      console.log("   wider again: back to the reader's zoom");
      await dragTo(680);
      check("100% again", await zoomOf(left), 100);

      console.log("   a zoom the reader makes in a narrow half stands");
      await dragTo(430);
      const z2 = await zoomOf(left);
      // The toolbar is too narrow to show the button: clicked as the menu's would be.
      await left.evaluate(() => document.getElementById("zoom-in").click());
      await pg.waitForTimeout(900);
      const z3 = await zoomOf(left);
      truthy(`zoomed in from ${z2}% to ${z3}%, and it stays`, z3 > z2);
      check("…remembered as the reader's", await left.evaluate(() => Number(localStorage.getItem("pdfViewerZoom")) * 100), z3);
      // Back to the reader's 100% for what follows.
      await left.evaluate(() => { localStorage.setItem("pdfViewerZoom", "1"); });
      await dragTo(680);
      await left.evaluate(() => { const z = document.getElementById("zoom-level"); z.focus(); z.value = "100"; z.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
      await pg.waitForTimeout(900);

      console.log("   the PDF beside it, with no margin numbers, starts at its text");
      await pg.waitForTimeout(400);
      const bar3 = await pg.evaluate(() => { const r = document.querySelector(".pdf-split-bar").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 80 }; });
      await pg.mouse.move(bar3.x, bar3.y); await pg.mouse.down(); await pg.mouse.move(800, bar3.y, { steps: 6 }); await pg.mouse.up();
      await pg.waitForTimeout(600);
      const r = await stand(right);
      truthy("its page is wider than its side", r.pageWidth > r.roomRight - r.roomLeft);
      near("its text stands 8px inside the room", r.bodyLeft - r.roomLeft, 8, 2);

      console.log("   closed while zoomed out, the page is back at the reader's zoom and its left edge");
      await dragTo(430);
      truthy("(zoomed out before closing)", (await zoomOf(left)) < 100);
      await pg.click(".pdf-split-tools button:last-child");
      await pg.waitForFunction(() => !document.querySelector("iframe.pdf-split-second"), null, { timeout: 5000 });
      await pg.waitForTimeout(1200);
      const back = await stand(left);
      check("scrollX is 0 again", back.x, 0);
      check("…at 100% again", await zoomOf(left), 100);
      check("no page errors", errs, []);
      await ctx.close();
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (site) site.stop();
  }
}
await run().catch((e) => { fails++; console.error(e); });
console.log(fails ? `\n${fails} failed, ${passes} passed` : `\nall ${passes} passed`);
process.exit(fails ? 1 : 0);
