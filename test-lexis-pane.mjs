// Browser test for the Lexis pane (desktop/lexis-pane.js, lexis-shell.js): a
// Lexis link opened from a document shows beside it, in a session of its own.
// Lexis is a stand-in here (the session's https answered by this test), so
// this says nothing of the real site: Design Notes/Lexis pane.md.
//
// Run: node test-lexis-pane.mjs     (as test-desktop.mjs; needs the same)
//      SHOTS=<folder> also writes pictures of the window

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP = path.join(REPO, "desktop");
const PW = process.env.PLAYWRIGHT_MODULE || "/opt/node-tools/node_modules/playwright/index.mjs";
function skip(why) { console.log(`SKIP: ${why}`); process.exit(process.env.PDFPLUS_REQUIRE_TEST ? 1 : 0); }
if (!fs.existsSync(PW)) skip("Playwright is not installed at " + PW);
let ELECTRON;
try { ELECTRON = createRequire(path.join(DESKTOP, "package.json"))("electron"); } catch { skip("Electron is not installed"); }
if (typeof ELECTRON !== "string" || !fs.existsSync(ELECTRON)) skip("Electron's binary is not installed");
if (process.platform === "linux" && !process.env.DISPLAY && !process.env.PDFPLUS_UNDER_XVFB) {
  const r = spawnSync("xvfb-run", ["-a", "-s", "-screen 0 1500x950x24", process.execPath, ...process.argv.slice(1)], { stdio: "inherit", env: { ...process.env, PDFPLUS_UNDER_XVFB: "1" } });
  if (r.error) skip("no display, and xvfb-run is not installed");
  process.exit(r.status ?? 1);
}
const { _electron: electron } = await import(pathToFileURL(PW).href);

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) console.log(`        got : ${JSON.stringify(got)}\n        want: ${JSON.stringify(want)}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 10000) {
  const t0 = Date.now();
  for (;;) {
    let v;
    try { v = await fn(); } catch { v = undefined; }
    if (v || Date.now() - t0 > ms) return v;
    await sleep(60);
  }
}
function pdfWith(text) {
  const content = `BT /F1 18 Tf 60 700 Td (${text}) Tj ET`;
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  return Buffer.from(out + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`, "latin1");
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pdfplus-lexis-"));
const profile = path.join(tmp, "profile"), downloads = path.join(tmp, "Downloads");
fs.mkdirSync(downloads);
const brief = path.join(tmp, "Opening Brief.pdf");
fs.writeFileSync(brief, pdfWith("People v. Anderson \\(1972\\) 6 Cal.3d 628"));
const ENV = { ...process.env, PDFPLUS_USER_DATA: profile };
const SWITCHES = process.platform === "linux" ? ["--no-sandbox"] : [];
let app = null, win = null;
const errors = [];

async function launch() {
  app = await electron.launch({ executablePath: ELECTRON, args: [DESKTOP, ...SWITCHES, brief], cwd: DESKTOP, env: ENV });
  await app.evaluate(({ app, shell, dialog, session }, downloads) => {
    app.setPath("downloads", downloads);
    globalThis.__opened = []; globalThis.__asked = []; globalThis.__seen = [];
    shell.openExternal = async (u) => { globalThis.__opened.push(u); };
    dialog.showMessageBox = async (...a) => { const o = a.find((x) => x && x.buttons); globalThis.__asked.push(o.detail || o.message); return { response: 1 }; };
    session.fromPartition("persist:lexis").protocol.handle("https", (req) => {
      const u = new URL(req.url);
      globalThis.__seen.push(u.host + u.pathname);
      if (u.pathname === "/go-away") return new Response("", { status: 302, headers: { location: "https://elsewhere.example/" } });
      if (u.pathname === "/broken") throw new Error("no");
      if (u.pathname === "/file.pdf" || u.pathname === "/file.exe") return new Response("x", { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="Anderson${u.pathname.slice(5)}"` } });
      const t = u.searchParams.get("pdsearchterms") || u.pathname;
      return new Response(`<!doctype html><title>${t} - Lexis+</title><body style="font:17px Georgia;margin:32px;background:#fff"><h2>${t}</h2><p>Stand-in for a Lexis page. capital capital capital</p>
        <a id=same href="/case/2">Next case</a> <a id=tab target=_blank href="/case/3">In a tab</a> <a id=out href="https://elsewhere.example/x">Elsewhere</a>`,
      { headers: { "content-type": "text/html" } });
    });
  }, downloads);
  win = await app.firstWindow();
  win.on("pageerror", (e) => errors.push(e.message));
  await win.waitForLoadState("load");
  await until(() => win.evaluate(() => document.querySelectorAll("#tabs .tab").length === 1));
}
/** The Lexis view of the first window: its bounds, whether it shows, its page. */
const view = () => app.evaluate(({ BrowserWindow, session }) => {
  const ses = session.fromPartition("persist:lexis");
  const all = BrowserWindow.getAllWindows()[0].contentView.children.filter((c) => c.webContents && c.webContents.session === ses);
  const v = all.find((c) => c.getVisible()) || all[0];
  return v ? { b: v.getBounds(), on: v.getVisible(), url: v.webContents.getURL(), title: v.webContents.getTitle(), loading: v.webContents.isLoading() } : null;
});
const inLexis = (code) => app.evaluate(({ webContents, session }, code) => {
  const ses = session.fromPartition("persist:lexis");
  const all = webContents.getAllWebContents().filter((c) => c.session === ses);
  return (globalThis.__front && all.find((c) => c.id === globalThis.__front) || all[0]).executeJavaScript(code, true);
}, code);
const main = () => app.evaluate(() => ({ opened: globalThis.__opened.splice(0), asked: globalThis.__asked.splice(0) }));
const frame = async () => (await win.waitForSelector("iframe.tab-view.active", { state: "attached" })).contentFrame();
const press = (what) => win.click(`[data-lexis="${what}"]`);
const at = (p) => until(async () => { const v = await view(); return v && !v.loading && v.url.includes(p) && v; });
async function shot(name) {
  if (!process.env.SHOTS) return;
  await sleep(500);
  spawnSync("import", ["-window", "root", path.join(process.env.SHOTS, name + ".png")]);
}

try {
  await launch();
  console.log("1. A citation clicked in the PDF opens beside it");
  const f = await frame();
  const sel = 'a[href*="plus.lexis.com"]';
  await f.waitForSelector(sel, { state: "attached", timeout: 20000 });
  await f.evaluate((s) => document.querySelector(s).click(), sel);
  let v = await at("plus.lexis.com/search");
  check("the case's own search, in the pane", !!v && /Anderson|628/.test(decodeURIComponent(v.url)), true);
  v = await until(async () => { const x = await view(); return x.on && x; });
  check("…shown, and nothing sent to the browser", [!!v, await main()], [true, { opened: [], asked: [] }]);
  const lay = await win.evaluate(() => {
    const h = document.querySelector(".lx-hole").getBoundingClientRect(), t = document.getElementById("tab-views").getBoundingClientRect();
    return { hole: { x: Math.round(h.x), y: Math.round(h.y), width: Math.round(h.width), height: Math.round(h.height) }, docEnds: t.right, share: h.width / innerWidth };
  });
  check("…over the place kept for it", v.b, lay.hole);
  check("…the document narrowed to its left, half and half", [lay.docEnds <= lay.hole.x, Math.abs(lay.share - 0.5) < 0.02], [true, true]);
  check("the title is on its bar", await until(() => win.evaluate(() => /Lexis\+$/.test(document.querySelector(".lx-title").textContent))), true);
  await shot("Lexis pane beside a brief");

  console.log("2. The pane is walled off");
  check("no bridge, no Node, no way to the app's files", await inLexis(`(async () => [typeof pdfplusNative, typeof require, await fetch("pdfplus://app/index.html").then(() => "read", () => "refused")])()`), ["undefined", "undefined", "refused"]);
  check("the app itself still has no network", await win.evaluate(() => fetch("https://plus.lexis.com/").then(() => "read", () => "refused")), "refused");
  await inLexis(`document.getElementById("out").click()`);
  await sleep(400);
  check("a link off Lexis is asked about, and the page stays", [await main(), (await view()).url.includes("plus.lexis.com/search")], [{ opened: [], asked: ["https://elsewhere.example/x"] }, true]);
  await inLexis(`location.href = "/go-away"; 1`);
  await sleep(500);
  check("…a redirect off it too", (await main()).asked, ["https://elsewhere.example/"]);
  check("…and neither was ever fetched", await app.evaluate(() => globalThis.__seen.filter((s) => /elsewhere/.test(s))), []);

  console.log("3. Its buttons");
  await inLexis(`document.getElementById("same").click()`);
  check("a Lexis link is followed in place", !!(await at("/case/2")), true);
  await inLexis(`location.href = "/case/3"; 1`);
  await at("/case/3");
  await until(() => win.evaluate(() => !document.querySelector('[data-lexis="back"]').disabled));
  await press("back");
  check("Back", !!(await at("/case/2")), true);
  await until(() => win.evaluate(() => !document.querySelector('[data-lexis="forward"]').disabled));
  await press("forward");
  check("Forward", !!(await at("/case/3")), true);
  await press("browser");
  await sleep(200);
  check("Open in Chrome", await main(), { opened: ["https://plus.lexis.com/case/3"], asked: [] });
  await press("find");
  await win.fill(".lx-find input", "capital");
  await win.press(".lx-find input", "Enter");
  check("Find counts", await until(() => win.evaluate(() => document.querySelector(".lx-find span").textContent)), "1 of 3");
  await win.press(".lx-find input", "Enter");
  check("…and steps", await until(() => win.evaluate(() => document.querySelector(".lx-find span").textContent === "2 of 3")), true);
  await win.press(".lx-find input", "Escape");
  await inLexis(`location.href = "/file.pdf"; 1`);
  check("a document Lexis delivers is saved to Downloads", await until(() => fs.existsSync(path.join(downloads, "Anderson.pdf"))), true);
  await inLexis(`location.href = "/file.exe"; 1`);
  await sleep(500);
  check("…a program is not", fs.readdirSync(downloads), ["Anderson.pdf"]);
  await inLexis(`location.href = "/broken"; 1`);
  check("a page that fails says so", await until(() => win.evaluate(() => /did not load/.test(document.querySelector(".lx-hole").textContent))), true);
  check("…in sight", await until(async () => !(await view()).on), true);
  await press("back");
  check("…and comes back", await until(async () => (await view()).on), true);

  console.log("4. What the shell opens over it is seen");
  await win.click("#strip-tools");
  const under = await win.evaluate(() => { const m = document.getElementById("strip-tools-menu").getBoundingClientRect(), h = document.querySelector(".lx-hole").getBoundingClientRect(); return m.right > h.left && m.bottom > h.top; });
  if (under) check("the Tools menu puts it out of sight", await until(async () => !(await view()).on), true);
  await win.keyboard.press("Escape");
  await win.evaluate(() => { const d = document.createElement("div"); d.id = "x"; d.style.cssText = "position:fixed;inset:20%;background:#456;z-index:99"; document.body.append(d); });
  check("a card over the middle does", await until(async () => !(await view()).on), true);
  await win.evaluate(() => document.getElementById("x").remove());
  check("…and it returns after", await until(async () => (await view()).on), true);
  await win.click("#home-tab");
  check("Home puts it away", await until(async () => !(await view()).on), true);
  await win.click("#tabs .tab");
  check("…the document brings it back", await until(async () => (await view()).on), true);
  const bar = await win.locator("#lexis-split").boundingBox();
  const wide = (await view()).b.width;
  await win.mouse.move(bar.x + 4, bar.y + 300);
  await win.mouse.down();
  await win.mouse.move(bar.x + 154, bar.y + 300, { steps: 4 });
  await win.mouse.up();
  check("the divider makes it narrower", await until(async () => { const x = await view(); return x.on && Math.abs(wide - x.b.width - 150) < 6; }), true);

  console.log("4b. Zoom, and scrolling");
  const mouse = (type, x, y, o = {}) => app.evaluate(({ webContents, session }, e) => {
    const c = webContents.getAllWebContents().find((w) => w.session === session.fromPartition("persist:lexis"));
    c.focus(); c.sendInputEvent(e);
  }, { type, x: Math.round(x), y: Math.round(y), button: "left", clickCount: 1, ...o });
  const pct = () => win.evaluate(() => document.querySelector(".lx-zoom").textContent);
  const wide0 = await inLexis("innerWidth");
  await press("smaller"); await press("smaller");
  check("− twice", await until(async () => (await pct()) === "80%" && (await inLexis("innerWidth")) > wide0 * 1.2), true);
  await inLexis(`location.href = "https://signin.lexisnexis.com/case/9"; 1`);
  await at("/case/9");
  check("…kept on Lexis's other host", await until(async () => (await inLexis("innerWidth")) > wide0 * 1.2), true);
  await app.evaluate(({ webContents, session }) => { webContents.getAllWebContents().find((w) => w.session === session.fromPartition("persist:lexis")).emit("zoom-changed", {}, "in"); });
  check("Ctrl and the wheel", await until(async () => (await pct()) === "90%"), true);
  await mouse("keyDown", 0, 0, { keyCode: "=", modifiers: ["control"] });
  check("Ctrl +", await until(async () => (await pct()) === "100%"), true);
  // A page's own bars, dragged; then one that hides what does not fit.
  const drag = async (x0, y0, x1, y1) => {
    await mouse("mouseDown", x0, y0);
    for (let i = 1; i <= 5; i++) { await mouse("mouseMove", x0 + (x1 - x0) * i / 5, y0 + (y1 - y0) * i / 5, { modifiers: ["leftButtonDown"] }); await sleep(20); }
    await mouse("mouseUp", x1, y1);
  };
  const [iw, ih] = await inLexis(`document.body.insertAdjacentHTML("beforeend", '<div id=big style="width:2000px;height:4000px;background:linear-gradient(90deg,#fff,#89a)"></div>'); [innerWidth, innerHeight]`);
  await sleep(200);
  await drag(iw - 6, 50, iw - 6, 250);
  await drag(60, ih - 6, 200, ih - 6);
  check("both scroll bars drag", await until(async () => { const [x, y] = await inLexis("[scrollX, scrollY]"); return x > 100 && y > 100; }), true);
  await inLexis(`scrollTo(0, 0); document.documentElement.style.overflowX = document.body.style.overflowX = "hidden"; 1`);
  check("a page that hides its overflow is given a bar", await until(() => inLexis(`document.documentElement.hasAttribute("data-pdfplus-scroll") || document.body.hasAttribute("data-pdfplus-scroll")`)), true);
  await sleep(200);
  await drag(60, ih - 6, 200, ih - 6);
  check("…that drags", await until(async () => (await inLexis("Math.max(scrollX, document.body.scrollLeft)")) > 100), true);
  await shot("Lexis pane with zoom");
  await inLexis(`document.documentElement.removeAttribute("style"); document.body.removeAttribute("style"); for (const e of [document.documentElement, document.body]) e.removeAttribute("data-pdfplus-scroll"); 1`);
  await inLexis(`document.body.innerHTML = '<div id=app style="height:100vh;width:100%;overflow:hidden"><div style="width:1400px;height:100%">wide</div></div>'; 1`);
  check("so is a box that is the whole page", await until(() => inLexis(`document.getElementById("app").hasAttribute("data-pdfplus-scroll")`)), true);
  await inLexis(`document.querySelector("#app div").style.width = "50%"; 1`);
  check("…and not once it fits", await until(() => inLexis(`!document.getElementById("app").hasAttribute("data-pdfplus-scroll")`)), true);

  console.log("5. Tabs, Westlaw, and the setting");
  const open = (...urls) => f.evaluate((us) => { for (const u of us) window.open(u, "_blank", "noopener"); }, urls);
  const tabs = () => win.evaluate(() => [...document.querySelectorAll(".lx-tab")].map((t) => (t.classList.contains("front") ? "*" : "") + t.querySelector(".lx-pick").textContent));
  const tabsAre = (want) => until(async () => JSON.stringify(await tabs()) === JSON.stringify(want)).then(async (ok) => (ok ? want : tabs()));
  const shown = () => app.evaluate(({ BrowserWindow, session }) => BrowserWindow.getAllWindows()[0].contentView.children.filter((c) => c.webContents && c.webContents.session === session.fromPartition("persist:lexis") && c.getVisible()).map((c) => new URL(c.webContents.getURL()).pathname));
  const first = await tabs();
  check("one tab so far, in front", [first.length, first[0][0]], [1, "*"]);
  const one = first[0].slice(1);
  await open("https://plus.lexis.com/a", "https://plus.lexis.com/b");
  check("two links at once take a tab each, the first in front", await tabsAre([one, "*/a", "/b"]), [one, "*/a", "/b"]);
  check("…one page showing, and none in the browser", [await until(async () => (await shown()).join() === "/a"), (await main()).opened], [true, []]);
  await shot("Lexis pane with tabs");
  await win.click('.lx-tab:nth-child(3) .lx-pick');
  check("a tab clicked comes to the front", [await tabsAre([one, "/a", "*/b"]), await until(async () => (await shown()).join() === "/b")], [[one, "/a", "*/b"], true]);
  await open("https://plus.lexis.com/a");
  check("a link already open goes to its tab", await tabsAre([one, "*/a", "/b"]), [one, "*/a", "/b"]);
  await app.evaluate(({ webContents }) => { globalThis.__front = webContents.getAllWebContents().find((c) => c.getURL() === "https://plus.lexis.com/a").id; });
  await inLexis(`document.getElementById("tab").click()`);
  check("a link Lexis opens in a new tab gets one", await tabsAre([one, "/a", "/b", "*/case/3"]), [one, "/a", "/b", "*/case/3"]);
  await win.click(".lx-tab:nth-child(4) .lx-shut");
  check("a tab closed, its neighbour takes the front", await tabsAre([one, "/a", "*/b"]), [one, "/a", "*/b"]);
  await app.evaluate(({ webContents }) => { const c = webContents.getAllWebContents().find((c) => c.getURL() === "https://plus.lexis.com/b"); c.focus(); for (const type of ["keyDown", "keyUp"]) c.sendInputEvent({ type, keyCode: "Tab", modifiers: ["control"] }); });
  check("Ctrl+Tab goes round", await tabsAre(["*" + one, "/a", "/b"]), ["*" + one, "/a", "/b"]);
  await win.click(".lx-tab:nth-child(2) .lx-shut");
  check("one behind is closed where it is", await tabsAre(["*" + one, "/b"]), ["*" + one, "/b"]);
  await press("new-tab");
  check("+ opens Lexis's first page", await until(async () => (await tabs()).length === 3 && (await shown()).join() === "/"), true);
  await press("minimize");
  const full = () => win.evaluate(() => document.getElementById("tab-views").getBoundingClientRect().right === innerWidth);
  check("Minimize gives the document the whole window", [await until(async () => (await shown()).length === 0), await full()], [true, true]);
  check("…a button in the strip saying what is kept", await win.evaluate(() => { const b = document.getElementById("lexis-restore"); return [b.offsetWidth > 0, b.textContent]; }), [true, "Lexis (3)"]);
  await shot("Lexis pane minimized");
  await win.click("#lexis-restore");
  check("…which brings it back, tabs and all", [await until(async () => (await shown()).join() === "/"), (await tabs()).length, await full()], [true, 3, false]);
  check("…and goes", await win.evaluate(() => document.getElementById("lexis-restore").offsetWidth), 0);
  await press("minimize");
  await until(async () => (await shown()).length === 0);
  await open("https://plus.lexis.com/b");
  check("a citation clicked while minimized brings it back", await until(async () => (await shown()).join() === "/b"), true);
  await f.evaluate(() => [...document.querySelectorAll("button")].find((b) => /side by side/i.test(b.title + b.getAttribute("aria-label")) ).click());
  await win.waitForSelector(".pdf-split-card");
  check("Side by side's card leaves Lexis there", (await shown()).join(), "/b");
  await win.evaluate(() => { window.showOpenFilePicker = async () => { const d = await navigator.storage.getDirectory(); const h = await d.getFileHandle("Other.pdf", { create: true }); const w = await h.createWritable(); await w.write(await (await fetch("data:application/pdf;base64," + window.__pdf)).arrayBuffer()); await w.close(); return [h]; }; });
  await win.evaluate((b) => { window.__pdf = b; }, pdfWith("The other brief").toString("base64"));
  await win.click(".pdf-split-card .primary");
  check("a PDF opened side by side minimizes it", await until(async () => (await shown()).length === 0 && await full()), true);
  await until(() => win.evaluate(() => /Other/.test(document.querySelector(".pdf-split-second").contentDocument.title)));
  await shot("Side by side with Lexis minimized");
  await win.click("#lexis-restore");
  check("…and its button still brings it back beside the two", await until(async () => (await shown()).join() === "/b"), true);
  await win.click('.pdf-split-tools [aria-label="Close side by side"]');
  const many = Array.from({ length: 9 }, (_, i) => "https://plus.lexis.com/m" + i);
  await open(...many);
  await sleep(500);
  check("nine at once go to the browser", [(await main()).opened.length, (await tabs()).length], [9, 3]);
  await open("https://1.next.westlaw.com/x");
  await sleep(400);
  check("Westlaw still goes to the browser", (await main()).opened, ["https://1.next.westlaw.com/x"]);
  await open("https://plus.lexis.com.example.org/x");
  await sleep(400);
  check("a look-alike host is not Lexis", await main(), { opened: [], asked: ["https://plus.lexis.com.example.org/x"] });
  await press("close");
  check("Close takes it away", await until(async () => (await view()) === null && await win.evaluate(() => document.getElementById("tab-views").getBoundingClientRect().right === innerWidth)), true);
  await win.click("#strip-tools");
  await shot("Tools menu with the Lexis switch");
  await win.click("#lexis-links");
  await win.keyboard.press("Escape");
  await open("https://plus.lexis.com/off");
  await sleep(500);
  check("switched off, a link goes to the browser", [(await main()).opened, await view()], [["https://plus.lexis.com/off"], null]);
  await win.click("#strip-tools");
  await win.click("#lexis-links");
  await win.click("#lexis-open");
  check("Tools opens it without a link", !!(await at("https://plus.lexis.com/")), true);
  await sleep(300);

  console.log("6. The sign-in is kept, and the window closes");
  await app.evaluate(async ({ session }) => {
    const { cookies } = session.fromPartition("persist:lexis"); // (the stand-in's own Set-Cookie is not kept: it is no real server)
    await cookies.set({ url: "https://plus.lexis.com/", name: "who", value: "signedin", secure: true, expirationDate: Date.now() / 1000 + 9999 });
    await cookies.set({ url: "https://plus.lexis.com/", name: "brief", value: "1", secure: true }); // no end given: for this run alone
    await cookies.flushStore();
  });
  const shut = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); }).catch(() => {});
  check("closing the window quits PDF+, pane and all", await Promise.race([shut.then(() => true), sleep(8000).then(() => false)]), true);
  await launch();
  check("the cookie is there after a restart", await app.evaluate(async ({ session }) => (await session.fromPartition("persist:lexis").cookies.get({ name: "who" })).map((c) => c.value)), ["signedin"]);
  check("…one Lexis sets for the session alone is not", await app.evaluate(async ({ session }) => (await session.fromPartition("persist:lexis").cookies.get({ name: "brief" })).length), 0);
  check("no page errors", errors, []);
} catch (e) {
  fails++;
  console.log("  FAIL  " + (e && e.stack || e));
}
try { await app.close(); } catch { /* gone */ }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
