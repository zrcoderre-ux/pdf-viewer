// Leftover check: the window (markers.html). What counts as a leftover is
// markers.js's; this file reads the draft, lists what was found and keeps
// the owner's two lists.
//
// WHERE THE DRAFT COMES FROM. The clipboard: the owner copies the draft in
// Word or in the Claude chat and presses the key. In PDF+ the main process
// reads the clipboard (window.pdfplusNative.checkRead: its text, and its
// HTML, which is where Word says what is highlighted). Anywhere else (the
// PWA) the browser's clipboard is asked on a press of Check again, and a
// paste into the window (Ctrl+V) is checked wherever this runs. The window
// reads again each time it comes to the front, so the key pressed again
// after a fix checks the new copy.
//
// A CLICK ON A FIND copies its words, for Word's Find (Ctrl+F, Ctrl+V). The
// window does not then check its own copy: `lent` is what it last put on
// the clipboard.
//
// WHAT IS KEPT, in localStorage: the owner's markers (CUSTOM_KEY) and the
// texts never to flag (IGNORE_KEY). Never the draft.

import * as M from "./markers.js";
import * as S from "./snippets.js";

const $ = (id) => document.getElementById(id);
const native = (() => { try { return window.pdfplusNative || (window.opener && window.opener.pdfplusNative) || null; } catch { return null; } })();
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

let draft = null;   // { text, html } last checked
let lent = "";      // what a click on a find last copied
let keyName = "Ctrl+Alt+J";

const custom = () => { const raw = read(M.CUSTOM_KEY); return raw == null ? M.DEFAULT_CUSTOM.slice() : M.normalizeList(raw); };
const ignore = () => M.normalizeList(read(M.IGNORE_KEY) || "[]", 2000);
function libraryFields() {
  const raw = read(S.LIBRARY_KEY);
  const lib = raw == null ? S.normalizeLibrary({ blocks: S.PLACEHOLDER_BLOCKS }) : S.normalizeLibrary(raw);
  // The placeholders' blanks count too: a block of his may use the same names.
  return M.fieldNames(lib.blocks.concat(S.PLACEHOLDER_BLOCKS), S.fieldsOf);
}

/** The highlighted runs of a copy's HTML (Word: mso-highlight; a page: <mark>, a yellow background). */
function highlightsOf(html) {
  const h = String(html || "");
  if (!h || h.length > 6000000 || !/mso-highlight|<mark\b|background/i.test(h)) return [];
  let doc = null;
  try { doc = new DOMParser().parseFromString(h, "text/html"); } catch { return []; }
  if (!doc || !doc.body) return [];
  const lit = new Map();
  const isLit = (el) => {
    if (!el || el === doc.body || el.nodeType !== 1) return false;
    if (lit.has(el)) return lit.get(el);
    const own = el.getAttribute("style") || "";
    // An element that says its own background is not highlighted even inside one that is.
    const v = el.tagName === "MARK" || M.styleHighlights(own) || (!/mso-highlight|background/i.test(own) && isLit(el.parentElement));
    lit.set(el, v);
    return v;
  };
  const pieces = [];
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const block = n.parentElement && n.parentElement.closest("p,div,li,td,th,h1,h2,h3,h4,h5,h6");
    pieces.push({ text: n.nodeValue.replace(/\s+/g, " "), highlighted: isLit(n.parentElement), block });
  }
  // A paragraph's end ends a run.
  const cut = [];
  pieces.forEach((p, i) => { if (i && p.block !== pieces[i - 1].block) cut.push({ text: "x", highlighted: false }); cut.push(p); });
  return M.highlightRuns(cut);
}

function status(text, tone = "") {
  const s = $("status");
  s.textContent = text;
  s.className = "status" + (tone ? " " + tone : "");
}

function draw() {
  const list = $("finds");
  list.textContent = "";
  const v = $("verdict"), c = $("checked");
  if (!draft || !draft.text.trim()) {
    v.textContent = "Leftover check";
    v.className = "verdict";
    $("kinds").textContent = "";
    c.textContent = draft ? "Nothing is copied, or what is copied is not text." : "";
    c.className = "checked" + (draft ? " warn" : "");
    $("how").hidden = false;
    return;
  }
  $("how").hidden = true;
  const r = M.scan(draft.text, { fields: libraryFields(), custom: custom(), ignore: ignore(), highlights: highlightsOf(draft.html) });
  // "9 leftovers" large, what they are beneath.
  const [head, kinds = ""] = M.summary(r).split(": ");
  v.textContent = kinds ? head : head.replace(/\.$/, "") + ".";
  $("kinds").textContent = kinds.replace(/^./, (ch) => ch.toUpperCase());
  v.className = "verdict " + (r.finds.length ? "some" : "ok");
  const words = `${r.words.toLocaleString("en-US")} word${r.words === 1 ? "" : "s"}`;
  const short = r.words < 40;
  c.className = "checked" + (short ? " warn" : "");
  c.textContent = short
    ? `Only ${words} were copied: “${M.opening(draft.text, 60)}”. To check the whole draft, select all of it and copy.`
    : `Checked ${words} you copied, starting “${M.opening(draft.text)}”` + (r.ignored ? ` · ${r.ignored} never flagged` : "");
  c.title = short ? "" : M.opening(draft.text, 400);
  for (const f of r.finds) {
    const row = document.createElement("div");
    row.className = "find";
    row.setAttribute("role", "listitem");
    row.tabIndex = 0;
    row.title = "Click to copy these words, then Ctrl+F and Ctrl+V in your draft to go to them";
    const kind = document.createElement("span"); kind.className = "kind"; kind.textContent = f.label;
    const never = document.createElement("button"); never.className = "never"; never.textContent = "Never flag this";
    never.title = `Leave “${f.text}” out of every check from now on (Settings brings it back)`;
    const ctx = document.createElement("div"); ctx.className = "ctx";
    const mark = document.createElement("mark"); mark.textContent = f.text;
    ctx.append(f.before, mark, f.after);
    row.append(kind, never, ctx);
    const lend = () => lendText(f.text, row);
    row.addEventListener("click", (e) => { if (e.target !== never) lend(); });
    row.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === row) { e.preventDefault(); e.stopPropagation(); lend(); } });
    never.addEventListener("click", () => {
      write(M.IGNORE_KEY, JSON.stringify(M.normalizeList(ignore().concat(f.text), 2000)));
      draw();
      status(`“${f.text}” will not be flagged again.`);
    });
    list.appendChild(row);
  }
}

async function lendText(text, row) {
  let ok = false;
  if (native && native.checkCopy) { try { ok = !!(await native.checkCopy(text)); } catch { ok = false; } }
  if (!ok) { try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; } }
  if (!ok) return status("Those words could not be copied.", "bad");
  lent = text;
  for (const r of $("finds").querySelectorAll(".find.copied")) r.classList.remove("copied");
  row.classList.add("copied");
  status("Copied. In your draft press Ctrl+F, then Ctrl+V.");
}

/** The clipboard as it stands: { text, html }, or null where it cannot be read. */
async function readClipboard(asked) {
  if (native && native.checkRead) {
    try { const r = await native.checkRead(); if (r) return { text: String(r.text || ""), html: String(r.html || "") }; } catch { /* the browser's, below */ }
  }
  if (!asked) return null; // a browser reads the clipboard only on a press
  try {
    if (navigator.clipboard.read) {
      let text = "", html = "";
      for (const it of await navigator.clipboard.read()) {
        if (it.types.includes("text/plain")) text = await (await it.getType("text/plain")).text();
        if (it.types.includes("text/html")) html = await (await it.getType("text/html")).text();
      }
      return { text, html };
    }
    return { text: await navigator.clipboard.readText(), html: "" };
  } catch { return null; }
}

/** Read and check. `asked`: the owner pressed for it (else the window came to the front). */
async function check(asked) {
  const got = await readClipboard(asked);
  if (!got) {
    if (asked) status("The clipboard could not be read here. Press Ctrl+V in this window instead.", "warn");
    if (!draft) draw();
    return;
  }
  // Its own copy of a find, or the draft it already shows: nothing new.
  if (!asked && draft && (got.text === draft.text || (lent && got.text === lent))) return;
  if (lent && got.text === lent && draft) { status("What is copied now is the words you clicked. Copy your draft again to check it."); return; }
  draft = got;
  status("");
  draw();
  $("finds").scrollTop = 0;
}

function closeWindow() {
  if (native && native.checkClose) native.checkClose().catch(() => window.close());
  else window.close();
}

function view(which) {
  for (const v of ["main", "prefs"]) $(v).hidden = v !== which;
}

$("again").addEventListener("click", () => check(true));
document.addEventListener("paste", (e) => {
  if (!$("prefs").hidden) return;
  const d = e.clipboardData;
  if (!d) return;
  e.preventDefault();
  draft = { text: d.getData("text/plain") || "", html: d.getData("text/html") || "" };
  status("");
  draw();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    if (!$("prefs").hidden) return donePrefs();
    closeWindow();
  } else if (e.key === "Enter" && !$("main").hidden && !e.defaultPrevented && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    check(true);
  }
});
window.addEventListener("focus", () => { if ($("prefs").hidden) check(false); });
window.addEventListener("storage", (e) => { if ((e.key === S.LIBRARY_KEY || e.key === M.CUSTOM_KEY || e.key === M.IGNORE_KEY) && $("prefs").hidden) draw(); });

// ---- Settings ---------------------------------------------------------------

async function nativeSettings() {
  if (!(native && native.checkSettings)) return null;
  try { return await native.checkSettings(); } catch { return null; }
}
async function drawPrefs() {
  $("p-custom").value = custom().join("\n");
  const ig = ignore();
  $("p-ignore-note").textContent = ig.length ? "Press × to have one flagged again." : "Nothing yet. \"Never flag this\" on a find adds it here.";
  const box = $("p-ignore");
  box.textContent = "";
  for (const t of ig) {
    const chip = document.createElement("span"); chip.className = "chip";
    const s = document.createElement("span"); s.textContent = t; s.title = t;
    const x = document.createElement("button"); x.textContent = "×"; x.title = `Flag “${t}” again`; x.setAttribute("aria-label", `Flag ${t} again`);
    x.addEventListener("click", () => { write(M.IGNORE_KEY, JSON.stringify(ignore().filter((v) => v !== t))); drawPrefs(); });
    chip.append(s, x);
    box.appendChild(chip);
  }
  const s = await nativeSettings();
  $("p-native").hidden = !s;
  if (!s) return;
  $("p-key").checked = !!s.keyOn;
  $("p-key-name").textContent = s.key;
  const note = $("p-key-note");
  note.className = "hint" + (s.keyOn && !s.keyWorks ? " warn" : "");
  note.textContent = s.keyOn && !s.keyWorks
    ? `Another program has ${s.key}, so it does not open this window. The Leftover check button on Home still does.`
    : "It works while PDF+ is open. Switched off, the Leftover check button on Home still opens this window.";
}
function donePrefs() {
  write(M.CUSTOM_KEY, JSON.stringify(M.normalizeList($("p-custom").value)));
  view("main");
  draw();
}
// Kept as it is typed: the list is redrawn from what is kept.
$("p-custom").addEventListener("input", () => write(M.CUSTOM_KEY, JSON.stringify(M.normalizeList($("p-custom").value))));
$("p-key").addEventListener("change", async () => { try { await native.checkSet({ keyOn: $("p-key").checked }); } catch { /* shown as it is */ } drawPrefs(); });
$("settings").addEventListener("click", () => { drawPrefs(); view("prefs"); });
$("p-done").addEventListener("click", donePrefs);

(async () => {
  const s = await nativeSettings();
  if (s && s.key) { keyName = s.key; $("how-key").textContent = keyName; }
  else $("how-press").textContent = "Press Check again below.";
  view("main");
  draw();
  check(false);
})();
