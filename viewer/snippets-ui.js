// Text blocks: the picker's window (snippets.html). What a block is, how its
// blanks fill and what a search finds are snippets.js's; this file draws
// them and hands the filled block on.
//
// THE KEYS. Type to find a block (↑ ↓ move), Enter goes to the first blank
// still empty, Enter in a blank to the next, and Enter with none empty
// inserts. Ctrl+Enter inserts from anywhere, blanks or not (an empty blank
// goes in as [Its name], to be seen in the draft). Esc closes the window.
//
// WHERE IT GOES. In PDF+ the main process copies the block (plain text, and
// HTML for Word's italics and paragraphs), puts this window away and pastes
// into the program that was in front (window.pdfplusNative.blocksInsert).
// Anywhere else (the PWA, or a PDF+ older than the picker running a newer
// checkout's files) it is copied and the window says to press Ctrl+V.
//
// WHAT IS KEPT, all in localStorage so every PDF+ window reads the same: the
// blocks (LIBRARY_KEY; until the owner changes one, the placeholders), the
// hearing last chosen, and for each hearing the blanks typed for it
// (VALUES_KEY), so a party's name typed once fills the next block of the
// same hearing and never another case's. The text reader leaves each case's
// parties there too (roster.js ROSTER_KEY, read off a caption when the case
// folder is open): a blank named for a role is filled from them, and every
// other blank offers them as it is typed in.
//
// TENTATIVE SKELETONS (snippets.js, "Tentative skeletons") are blocks of the
// group Skeleton that are always in the library. The one for the hearing
// chosen is listed first, and opened at #skeleton (PDF+'s skeleton key) the
// window starts on them, so that key and Enter is the whole insert.

import * as S from "./snippets.js";
import * as RO from "./roster.js";

const $ = (id) => document.getElementById(id);
const native = (() => { try { return window.pdfplusNative || (window.opener && window.opener.pdfplusNative) || null; } catch { return null; } })();
const HEARING_KEY = "pdfplusSnippetHearing";

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

let lib = loadLibrary();
let hearings = loadHearings();
let hearing = null;     // the entry chosen, or null
let shown = [];         // the blocks listed, as searched
let current = null;     // the block in front
let fields = [];        // its blanks: { name, key, def, value, from }
let editing = null;     // the block in the editor (null: a new one)

function loadLibrary() {
  const raw = read(S.LIBRARY_KEY);
  return S.withSkeletons(raw == null ? { blocks: S.PLACEHOLDER_BLOCKS } : raw);
}
function saveLibrary() {
  lib = S.normalizeLibrary(lib);
  return write(S.LIBRARY_KEY, JSON.stringify(lib));
}
function loadHearings() {
  try { const l = JSON.parse(read(S.HEARINGS_KEY) || "[]"); return Array.isArray(l) ? l.filter((e) => e && typeof e.key === "string") : []; } catch { return []; }
}
/** The parties of the hearing's case, as the text reader read them off a caption ([] for none, or no hearing). */
function loadParties() {
  return hearing && hearing.caseNumber ? RO.rosterFor(read(RO.ROSTER_KEY) || "{}", hearing.caseNumber) : [];
}
function loadTyped() {
  try { return JSON.parse(read(S.VALUES_KEY) || "{}") || {}; } catch { return {}; }
}

// ---- The hearing ------------------------------------------------------------

function drawHearings() {
  const sel = $("hearing");
  sel.textContent = "";
  const none = document.createElement("option");
  none.value = "";
  none.textContent = hearings.length ? "No hearing (type every blank)" : "No hearings (link the sheet on Home)";
  sel.appendChild(none);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (const e of hearings) {
    if (e.date && e.date < today.getTime() - 7 * 86400000) continue;
    const o = document.createElement("option");
    o.value = e.key;
    o.textContent = S.hearingLabel(e);
    sel.appendChild(o);
  }
  const want = read(HEARING_KEY) || "";
  sel.value = [...sel.options].some((o) => o.value === want) ? want : "";
  hearing = hearings.find((e) => e.key === sel.value) || null;
}
$("hearing").addEventListener("change", () => {
  hearing = hearings.find((e) => e.key === $("hearing").value) || null;
  write(HEARING_KEY, hearing ? hearing.key : "");
  // On the skeletons as the key left them: the new hearing's own comes up.
  drawList(!onSkeletons());
});

// ---- The list ---------------------------------------------------------------

const onSkeletons = () => $("q").value.trim().toLowerCase() === S.SKELETON_QUERY;

function drawList(keep) {
  // The hearing's own skeleton ahead of the others, wherever skeletons show.
  shown = S.skeletonFirst(S.search(lib.blocks, $("q").value), hearing ? S.skeletonFor(hearing.motion) : "");
  const list = $("list");
  list.textContent = "";
  const grouped = !$("q").value.trim();
  let group = null;
  for (const b of shown) {
    if (grouped && b.group !== group) {
      group = b.group;
      const g = document.createElement("div");
      g.className = "group";
      g.textContent = group || "Other";
      list.appendChild(g);
    }
    const it = document.createElement("div");
    it.className = "item";
    it.setAttribute("role", "option");
    it.dataset.id = b.id;
    const n = document.createElement("span"); n.className = "n"; n.textContent = b.name; it.appendChild(n);
    if (b.abbr) { const a = document.createElement("span"); a.className = "a"; a.textContent = b.abbr; it.appendChild(a); }
    it.title = grouped || !b.group ? b.name : `${b.group}: ${b.name}`;
    it.addEventListener("click", () => { show(b); focusNext(true); });
    it.addEventListener("dblclick", () => insert(true));
    list.appendChild(it);
  }
  if (!shown.length) {
    const p = document.createElement("div");
    p.className = "nothing";
    p.textContent = lib.blocks.length ? "No block matches." : "No blocks yet. New block writes the first.";
    list.appendChild(p);
  }
  const still = keep && current && shown.find((b) => b.id === current.id);
  show(still || shown[0] || null);
}

function markCurrent() {
  for (const it of $("list").querySelectorAll(".item")) {
    const on = !!current && it.dataset.id === current.id;
    it.classList.toggle("on", on);
    it.setAttribute("aria-selected", on ? "true" : "false");
    if (on) it.scrollIntoView({ block: "nearest" });
  }
}

// ---- The block in front -----------------------------------------------------

/** The line naming the case's parties and the names each blank offers; returns the parties. */
function drawParties() {
  const parties = loadParties();
  const line = $("parties"), dl = $("party-names");
  line.hidden = !parties.length;
  line.textContent = parties.length ? RO.rosterLine(parties) : "";
  dl.textContent = "";
  for (const c of RO.rosterChoices(parties)) {
    const o = document.createElement("option");
    o.value = c.value; o.label = c.label;
    dl.appendChild(o);
  }
  return parties;
}

function show(b) {
  current = b || null;
  markCurrent();
  const parties = drawParties();
  const box = $("fields");
  box.textContent = "";
  $("insert").disabled = $("copy").disabled = $("edit").disabled = !current;
  $("none").hidden = !!current;
  if (!current) {
    fields = [];
    $("none").textContent = lib.blocks.length ? "Nothing to show for that search." : "Your blocks go here. Press New block to write one, or Settings to import a file of them.";
    $("preview").textContent = "";
    return;
  }
  fields = S.startValues(current.text, { hearing, typed: S.typedFor(loadTyped(), hearing ? hearing.key : ""), given: RO.rosterValues(parties) });
  const FROM = { hearing: "from the sheet", typed: "typed before", caption: "from the caption", block: "the block's own", day: "today" };
  fields.forEach((f, i) => {
    const id = "f" + i;
    const lab = document.createElement("label");
    lab.htmlFor = id; lab.textContent = f.name; lab.title = f.name;
    const cell = document.createElement("div"); cell.className = "cell";
    const inp = document.createElement("input");
    inp.type = "text"; inp.id = id; inp.value = f.value; inp.autocomplete = "off"; inp.spellcheck = false;
    // Who is moving is not the caption's to say: the parties are offered, not filled.
    if (parties.length && f.from !== "hearing" && f.from !== "day") inp.setAttribute("list", "party-names");
    const from = document.createElement("span"); from.className = "from"; from.textContent = FROM[f.from] || "";
    inp.addEventListener("input", () => { f.value = inp.value; f.from = "typed"; from.textContent = ""; drawPreview(); });
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (!focusNext(false, i)) insert(true);
    });
    cell.append(inp, from);
    box.append(lab, cell);
  });
  drawPreview();
}

// The first blank still empty (after `from`, then from the top): focused.
function focusNext(orSearch, from = -1) {
  const order = [...fields.keys()].filter((i) => i > from).concat([...fields.keys()].filter((i) => i <= from));
  const at = order.find((i) => !String(fields[i].value).trim());
  if (at == null) { if (orSearch) $("q").focus(); return false; }
  $("f" + at).focus();
  return true;
}

const A = "\u0001", Z = "\u0002";
function drawPreview() {
  const vals = {};
  for (const f of fields) vals[f.key] = f.value;
  const out = S.fill(current.text, vals, { mark: [A, Z] });
  let html = out.html.split(A).join('<span class="val">').split(Z).join("</span>");
  for (const n of out.missing) {
    const t = `[${n}]`.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    html = html.split(t).join(`<span class="gap">${t}</span>`);
  }
  $("preview").innerHTML = html; // fill() escaped the block's text and every value
}

function filled() {
  const vals = {};
  for (const f of fields) vals[f.key] = f.value;
  return S.fill(current.text, vals);
}

function status(text, tone = "") {
  const s = $("status");
  s.textContent = text;
  s.className = "status" + (tone ? " " + tone : "");
}

async function copyHere(out) {
  try {
    if (window.ClipboardItem && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([out.text], { type: "text/plain" }), "text/html": new Blob([out.html], { type: "text/html" }) })]);
    } else await navigator.clipboard.writeText(out.text);
    return true;
  } catch { return false; }
}

function closeWindow() {
  if (native && native.blocksClose) native.blocksClose().catch(() => window.close());
  else window.close();
}

/** Insert (`paste`) or Copy the block in front, its blanks as they stand. */
async function insert(paste) {
  if (!current) return;
  const out = filled();
  write(S.VALUES_KEY, JSON.stringify(S.rememberValues(loadTyped(), hearing ? hearing.key : "", fields)));
  const gaps = out.missing.length ? ` ${out.missing.length === 1 ? "One blank is" : out.missing.length + " blanks are"} still empty.` : "";
  if (native && native.blocksInsert) {
    let r = null;
    try { r = await native.blocksInsert({ text: out.text, html: out.html, paste: !!paste }); } catch { r = null; }
    if (r && r.copied) {
      if (!paste) return status("Copied." + gaps, gaps ? "warn" : "");
      if (r.pasted) return; // the window has been put away
      status("Copied. Press Ctrl+V in your draft." + gaps, gaps ? "warn" : "");
      setTimeout(closeWindow, 1400);
      return;
    }
  }
  if (await copyHere(out)) status((paste ? "Copied. Press Ctrl+V in your draft." : "Copied.") + gaps, gaps ? "warn" : "");
  else status("The block could not be copied. Select it below and press Ctrl+C.", "bad");
}

$("insert").addEventListener("click", () => insert(true));
$("copy").addEventListener("click", () => insert(false));
$("q").addEventListener("input", () => drawList(false));
$("q").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (!shown.length) return;
    const at = current ? shown.findIndex((b) => b.id === current.id) : -1;
    show(shown[Math.max(0, Math.min(shown.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]);
  } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    if (current && !focusNext(false)) insert(true);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    if (!$("editor").hidden) return view("pick");
    if (!$("prefs").hidden) return view("pick");
    closeWindow();
  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    if (!$("pick").hidden) insert(true);
    else if (!$("editor").hidden) saveBlock();
  }
});

function view(which) {
  for (const v of ["pick", "editor", "prefs"]) $(v).hidden = v !== which;
  if (which === "pick") { status(""); $("q").focus(); $("q").select(); }
}

// ---- The editor -------------------------------------------------------------

function openEditor(b) {
  editing = b;
  $("editor-head").textContent = b ? "Edit block" : "New block";
  $("e-name").value = b ? b.name : "";
  $("e-group").value = b ? b.group : (current ? current.group : "");
  $("e-abbr").value = b ? b.abbr : "";
  $("e-text").value = b ? b.text : "";
  $("e-delete").hidden = !b;
  $("e-status").textContent = "";
  const dl = $("groups");
  dl.textContent = "";
  for (const g of [...new Set(lib.blocks.map((x) => x.group).filter(Boolean))].sort()) { const o = document.createElement("option"); o.value = g; dl.appendChild(o); }
  drawEditorFields();
  view("editor");
  $("e-name").focus();
}
function drawEditorFields() {
  const f = S.fieldsOf($("e-text").value).map((x) => x.name);
  $("e-fields").textContent = f.length ? "Blanks in this block: " + f.join(", ") + "." : "This block has no blanks.";
}
$("e-text").addEventListener("input", drawEditorFields);

function saveBlock() {
  const taken = new Set(lib.blocks.filter((x) => x !== editing).map((x) => x.id));
  const b = S.normalizeBlock({ id: editing ? editing.id : "", name: $("e-name").value, group: $("e-group").value, abbr: $("e-abbr").value, text: $("e-text").value }, taken);
  if (!b) { $("e-status").textContent = "A block needs a name and some text."; return; }
  const clash = b.abbr && lib.blocks.find((x) => x !== editing && x.abbr === b.abbr);
  if (clash) { $("e-status").textContent = `"${clash.name}" already has the short name ${b.abbr}.`; return; }
  const at = editing ? lib.blocks.indexOf(editing) : -1;
  if (at >= 0) lib.blocks[at] = b; else lib.blocks.push(b);
  if (!saveLibrary()) { $("e-status").textContent = "The block could not be saved (PDF+'s storage is full or switched off)."; return; }
  $("q").value = "";
  current = lib.blocks.find((x) => x.id === b.id);
  view("pick");
  drawList(true);
}
$("e-save").addEventListener("click", saveBlock);
$("e-cancel").addEventListener("click", () => view("pick"));
// Asked on the button itself: no dialog (safeDialogs, and a dialog under an
// always-on-top window is lost behind it).
let deleteArmed = 0;
$("e-delete").addEventListener("click", () => {
  if (!editing) return;
  if (Date.now() - deleteArmed > 4000) {
    deleteArmed = Date.now();
    $("e-delete").textContent = "Press again to delete";
    setTimeout(() => { $("e-delete").textContent = "Delete block"; }, 4000);
    return;
  }
  deleteArmed = 0;
  $("e-delete").textContent = "Delete block";
  lib.blocks = lib.blocks.filter((x) => x !== editing);
  // A built-in skeleton deleted is noted, or the next window would bring it back.
  lib = S.skeletonRemoved(lib, editing.id);
  saveLibrary();
  current = null;
  view("pick");
  drawList(false);
});
$("new").addEventListener("click", () => openEditor(null));
$("edit").addEventListener("click", () => { if (current) openEditor(current); });

// ---- Settings ---------------------------------------------------------------

async function drawPrefs() {
  const can = !!(native && native.blocksSettings);
  $("p-native").hidden = !can;
  if (!can) return;
  let s = null;
  try { s = await native.blocksSettings(); } catch { s = null; }
  if (!s) { $("p-native").hidden = true; return; }
  $("p-key").checked = !!s.keyOn;
  $("p-key-name").textContent = s.key;
  $("p-skeleton-key").textContent = s.skeletonKey ? ` (and the tentative skeletons with ${s.skeletonKey})` : "";
  const note = $("p-key-note");
  note.className = "hint" + (s.keyOn && !s.keyWorks ? " warn" : "");
  note.textContent = s.keyOn && !s.keyWorks
    ? `Another program has ${s.key}, so it does not open this window. The Text blocks button on Home still does.`
    : "It works while PDF+ is open. Switched off, the Text blocks button on Home still opens this window.";
  $("p-paste").checked = !!s.paste;
  $("p-paste").disabled = !s.canPaste;
  if (!s.canPaste) $("p-paste-note").textContent = "Pasting for you is for Windows. Here Insert copies the block and you press Ctrl+V in your draft.";
}
const setPref = async (p) => { try { await native.blocksSet(p); } catch { /* shown as it is */ } drawPrefs(); };
$("p-key").addEventListener("change", () => setPref({ keyOn: $("p-key").checked }));
$("p-paste").addEventListener("change", () => setPref({ paste: $("p-paste").checked }));
$("settings").addEventListener("click", () => { $("p-status").textContent = ""; drawPrefs(); view("prefs"); });
$("p-done").addEventListener("click", () => view("pick"));

$("p-export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([S.exportText(lib)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = S.LIBRARY_FILE;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  $("p-status").textContent = `${lib.blocks.length} block${lib.blocks.length === 1 ? "" : "s"} written to ${S.LIBRARY_FILE} in Downloads.`;
});
$("p-import").addEventListener("click", () => { $("p-file").value = ""; $("p-file").click(); });
$("p-file").addEventListener("change", async () => {
  const f = $("p-file").files[0];
  if (!f) return;
  let text = "";
  try { text = await f.text(); } catch { text = ""; }
  if (!S.isLibraryText(text)) { $("p-status").textContent = `${f.name} is not a file of text blocks.`; return; }
  // The placeholders are not the owner's: an import onto them alone replaces them.
  const mine = read(S.LIBRARY_KEY) == null ? { blocks: lib.blocks.filter((b) => b.group === S.SKELETON_GROUP), removed: lib.removed } : lib;
  const r = S.mergeLibraries(mine, text);
  if (!r.added && !r.replaced) { $("p-status").textContent = `${f.name} holds no block with a name and text.`; return; }
  lib = r.lib;
  saveLibrary();
  drawList(false);
  $("p-status").textContent = `${r.added} added, ${r.replaced} replaced.`;
});
// Asked on the button itself, like Delete: it undoes the owner's edits.
let restoreArmed = 0;
$("p-restore").addEventListener("click", () => {
  if (Date.now() - restoreArmed > 4000) {
    restoreArmed = Date.now();
    $("p-restore").textContent = "Press again to restore";
    setTimeout(() => { $("p-restore").textContent = "Restore the skeletons"; }, 4000);
    return;
  }
  restoreArmed = 0;
  $("p-restore").textContent = "Restore the skeletons";
  lib = S.restoreSkeletons(lib);
  saveLibrary();
  drawList(false);
  $("p-skeleton-status").textContent = `The ${S.SKELETON_BLOCKS.length} skeletons are as PDF+ ships them.`;
});

// Another window changed the blocks or the hearings: this one follows.
window.addEventListener("storage", (e) => {
  if (e.key === S.LIBRARY_KEY && $("editor").hidden) { lib = loadLibrary(); drawList(true); }
  if (e.key === S.HEARINGS_KEY) { hearings = loadHearings(); drawHearings(); show(current); }
  // A case folder just opened in the reader: its parties, unless a blank is being typed in.
  if (e.key === RO.ROSTER_KEY && !$("pick").hidden && !(document.activeElement && document.activeElement.closest && document.activeElement.closest("#fields")) && !fields.some((f) => f.from === "typed" && !S.typedFor(loadTyped(), hearing ? hearing.key : "")[f.key])) show(current);
});

// PDF+'s skeleton key opens (or turns) the window to #skeleton.
function atSkeletons() {
  if (location.hash !== "#skeleton") return false;
  try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the hash stays */ }
  $("q").value = S.SKELETON_QUERY;
  return true;
}
// A step of the Motion guide (motion-guide-ui.js openBlock) opens (or turns)
// the window to #find=<a block's short name>: that block is in front, on the
// hearing the guide is on, its blanks ready.
function atFind() {
  const m = /^#find=(.*)$/.exec(location.hash);
  if (!m) return false;
  let find = "";
  try { find = decodeURIComponent(m[1]); } catch { find = ""; }
  try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the hash stays */ }
  hearings = loadHearings();
  drawHearings();
  $("q").value = find.slice(0, 120);
  return true;
}
window.addEventListener("hashchange", () => { if (atSkeletons() || atFind()) { view("pick"); drawList(false); } });

drawHearings();
if (!atSkeletons()) atFind();
drawList(false);
view("pick");
