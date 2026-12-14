// Motion guide: the window (motion-guide.html). What a guide is, how its
// outline reads and what a hearing's ticks lead to are motion-guide.js's;
// this file draws them.
//
// THE KEYS. ↑ ↓ move the row held; Space or Enter ticks a step (and moves to
// the next thing still to do); Y and N answer a question (the same key again
// takes the answer back); B opens the row's text block in the Text blocks
// picker, on this hearing, ready to insert; G opens the row's subject matter
// guide; C copies what to say for the row's Claude skill and opens the
// owner's Claude project; S goes to the side panel's search (Enter there
// marks the first scenario found as at issue, Esc comes back); E edits the
// steps; Esc closes the window.
//
// WHAT IS KEPT, all in localStorage so every PDF+ window reads the same: the
// guides (GUIDES_KEY; the starters until the owner changes one), and for each
// hearing and guide what is ticked and answered (STATE_KEY). The hearings are
// the ones Home leaves the Text blocks picker (snippets.js HEARINGS_KEY), and
// the hearing chosen is the picker's too, so a block opened from a step fills
// from the same case.
//
// A STEP'S BLOCK is opened in the picker (PDF+: openBlocks with the block's
// short name; elsewhere a pop-up), which fills its blanks and puts it into
// the draft. A STEP'S GUIDE with an address is opened as any link is (a
// claude.ai page in a Chrome window of its own, desktop/main.js).

import * as G from "./motion-guide.js";
import * as S from "./snippets.js";

const $ = (id) => document.getElementById(id);
const native = (() => { try { return window.pdfplusNative || (window.opener && window.opener.pdfplusNative) || null; } catch { return null; } })();
const HEARING_KEY = "pdfplusSnippetHearing";
// The guide last chosen for each hearing, where it is not the sheet's own.
const PICK_KEY = "pdfplusMotionGuidePick";

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let lib = loadGuides();
let hearings = loadHearings();
let blocks = loadBlocks();
let hearing = null;   // the entry chosen, or null
let guide = null;     // the guide in front
let items = [];       // its outline
let state = { done: [], ans: {} };
let shown = [];       // the rows showing
let at = 0;           // the row held
let editing = null;   // the guide in the editor (null: a new one)

function loadGuides() { return G.withStarters(read(G.GUIDES_KEY) || { guides: [] }); }
function saveGuides() { lib = G.normalizeGuides(lib); return write(G.GUIDES_KEY, JSON.stringify(G.forStorage(lib))); }
function loadHearings() {
  try { const l = JSON.parse(read(S.HEARINGS_KEY) || "[]"); return Array.isArray(l) ? l.filter((e) => e && typeof e.key === "string") : []; } catch { return []; }
}
function loadBlocks() {
  const raw = read(S.LIBRARY_KEY);
  return S.withSkeletons(raw == null ? { blocks: S.PLACEHOLDER_BLOCKS } : raw).blocks;
}
function loadPicks() { try { const p = JSON.parse(read(PICK_KEY) || "{}"); return p && typeof p === "object" ? p : {}; } catch { return {}; } }

function status(text, tone = "") {
  const s = $("status");
  s.textContent = text;
  s.className = "status" + (tone ? " " + tone : "");
}

// ---- The hearing and the guide ------------------------------------------------

function drawHearings() {
  const sel = $("hearing");
  sel.textContent = "";
  sel.appendChild(new Option(hearings.length ? "No hearing" : "No hearings (link the sheet on Home)", ""));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (const e of hearings) {
    if (e.date && e.date < today.getTime() - 7 * 86400000) continue;
    sel.appendChild(new Option(S.hearingLabel(e), e.key));
  }
  const want = read(HEARING_KEY) || "";
  sel.value = [...sel.options].some((o) => o.value === want) ? want : "";
  hearing = hearings.find((e) => e.key === sel.value) || null;
}

function drawGuides() {
  const sel = $("guide");
  sel.textContent = "";
  for (const g of G.sortGuides(lib.guides)) sel.appendChild(new Option(g.name, g.id));
  if (!lib.guides.length) sel.appendChild(new Option("No guides (New guide writes one)", ""));
}

/** The guide a hearing starts on: the one chosen for it before, else the sheet's motion's own, else the one in front. */
function guideOf(h) {
  const picked = h ? loadPicks()[h.key] : "";
  return lib.guides.find((g) => g.id === picked) || (h && G.guideFor(lib.guides, h.motion)) || (guide && lib.guides.find((g) => g.id === guide.id)) || G.sortGuides(lib.guides)[0] || null;
}

function choose(g, keepRow) {
  guide = g || null;
  $("guide").value = guide ? guide.id : "";
  items = guide ? G.parseOutline(guide.text) : [];
  state = guide ? G.stateFor(read(G.STATE_KEY), G.stateKey(hearing ? hearing.key : "", guide.id)) : { done: [], ans: {} };
  draw(keepRow ? at : -1);
}

$("hearing").addEventListener("change", () => {
  hearing = hearings.find((e) => e.key === $("hearing").value) || null;
  write(HEARING_KEY, hearing ? hearing.key : "");
  choose(guideOf(hearing), false);
  // The keys are the rows' again, not the list's just chosen from.
  $("rows").focus();
});
$("guide").addEventListener("change", () => {
  const g = lib.guides.find((x) => x.id === $("guide").value) || null;
  // Remembered for the hearing only where it is not the one its motion picks.
  if (hearing && g) {
    const picks = loadPicks();
    const own = G.guideFor(lib.guides, hearing.motion);
    if (own && own.id === g.id) delete picks[hearing.key]; else picks[hearing.key] = g.id;
    write(PICK_KEY, JSON.stringify(Object.fromEntries(Object.entries(picks).slice(-G.STATE_MAX))));
  }
  choose(g, false);
  $("rows").focus();
});

function keep() {
  if (!guide) return;
  write(G.STATE_KEY, JSON.stringify(G.keepState(read(G.STATE_KEY), G.stateKey(hearing ? hearing.key : "", guide.id), state)));
}

// ---- The rows -----------------------------------------------------------------

function openBlock(ref) {
  const b = G.blockFor(blocks, ref);
  const find = b ? (b.abbr || b.name) : ref;
  write(HEARING_KEY, hearing ? hearing.key : "");
  if (native && native.openBlocks) { native.openBlocks(find).catch(() => {}); return; }
  const w = 860, h = 600;
  const win = window.open(new URL("snippets.html", location.href).href + "#find=" + encodeURIComponent(find), "pdfplus-text-blocks", `popup,width=${w},height=${h}`);
  if (!win) status("The Text blocks window was blocked. Allow pop-ups for this app.", "warn"); else win.focus();
}
function openGuideLink(r) {
  if (!G.isWebTarget(r.target)) { status(`"${r.title}" has no address yet. Edit steps, and write it after a bar: guide: ${r.title} | https://…`, "warn"); return; }
  window.open(r.target, "_blank", "noopener");
}

/** A step's Claude skill: what to say is copied, and the owner's Claude project opened for him to paste it. */
async function openSkill(r) {
  const say = G.skillPrompt(r);
  let ok = false;
  try { await navigator.clipboard.writeText(say); ok = true; } catch { ok = false; }
  window.open(G.claudeAddress(read(G.CLAUDE_KEY)), "_blank", "noopener");
  status(ok ? `Copied "${say.length > 60 ? say.slice(0, 57) + "…" : say}". Paste it in the Claude chat.` : `It could not be copied. In the Claude chat, type: ${say}`, ok ? "" : "warn");
}

/** The chips of a step, a question or a scenario: its text blocks, its guides, its Claude skills. */
function chipsOf(it, before) {
  const chips = el("div", "chips");
  const press = (c, then) => c.addEventListener("click", (e) => { e.stopPropagation(); if (before) before(); then(); });
  for (const ref of it.blocks) {
    const b = G.blockFor(blocks, ref);
    const c = el("button", "chip" + (b ? "" : " missing"), b ? `Insert: ${b.name}` : `No block "${ref}" yet`);
    c.type = "button";
    c.title = b ? `Open this text block in the picker, on this hearing, ready to insert (B)` : `No text block has the short name or name "${ref}". Opens the picker to write or find it; or change this line in Edit steps`;
    press(c, () => openBlock(ref));
    chips.appendChild(c);
  }
  for (const g of it.guides) {
    const web = G.isWebTarget(g.target);
    const c = el("button", "chip" + (web ? "" : " nolink"), web ? `Guide: ${g.title}` : `${g.title} (no link yet)`);
    c.type = "button";
    c.title = web ? `Open ${g.target} (G)` : "Say where this guide opens in Edit steps: guide: Title | https://…";
    press(c, () => openGuideLink(g));
    chips.appendChild(c);
  }
  for (const k of it.skills) {
    const c = el("button", "chip skill", `Claude: ${k.name}`);
    c.type = "button";
    c.title = `Copies "${G.skillPrompt(k)}" and opens your Claude project (Settings says which), for you to paste it there (C)`;
    press(c, () => openSkill(k));
    chips.appendChild(c);
  }
  return chips;
}

/** One step or question as a row. `on`: { hold, tick, answer } for what a click does. */
function rowEl(r, depth, on) {
  const it = r.item;
  const row = el("div", `row ${it.kind}${r.done ? " done" : ""}`);
  row.setAttribute("role", "listitem");
  row.dataset.id = it.id;
  row.style.paddingLeft = 9 + depth * 22 + "px";
  const mark = el("span", "mark", it.kind === "ask" ? "?" : "✓");
  mark.setAttribute("aria-hidden", "true");
  const main = el("div", "main");
  main.appendChild(el("div", "words", it.text));
  if (it.note) main.appendChild(el("div", "note", it.note));
  main.appendChild(chipsOf(it, on.hold));
  row.append(mark, main);
  if (it.kind === "ask") {
    const yn = el("div", "yn");
    for (const v of ["yes", "no"]) {
      const b = el("button", r.answer === v ? "on" : "", v === "yes" ? "Yes" : "No");
      b.type = "button";
      b.setAttribute("aria-pressed", r.answer === v ? "true" : "false");
      b.addEventListener("click", (e) => { e.stopPropagation(); on.answer(v); });
      yn.appendChild(b);
    }
    row.appendChild(yn);
    if (on.hold) row.addEventListener("click", on.hold);
  } else {
    row.setAttribute("aria-checked", r.done ? "true" : "false");
    row.addEventListener("click", on.tick);
  }
  return row;
}

/** Every motion's scenarios, for a guide that is not itself the every-motion guide. */
function anyItems() {
  const any = G.anyGuide(lib.guides);
  return any && guide && any.id !== guide.id ? G.parseOutline(any.text) : [];
}

/** The rows drawn again; the row held is `want` (-1: the first still to do). */
function draw(want = at) {
  shown = guide ? G.rows(items, state) : [];
  const p = G.progress(items, state, anyItems());
  if (want < 0) want = p.open ? shown.findIndex((x) => x.item.id === p.open.item.id) : 0;
  at = Math.max(0, Math.min(shown.length - 1, want));
  $("count").textContent = guide ? (G.progressLabel(p) || "No steps yet.") : "";
  $("bar").style.width = p.total ? Math.round((100 * p.done) / p.total) + "%" : "0";
  $("bar").className = p.total && p.done >= p.total ? "all" : "";
  $("starter").hidden = !guide || !G.isUnchangedStarter(guide);
  $("edit").disabled = $("reset").disabled = !guide;
  document.title = guide ? `Motion guide: ${guide.name}` : "Motion guide";
  const box = $("rows");
  box.textContent = "";
  if (!guide) { box.appendChild(el("div", "nothing", "No guide yet. Press New guide to write one, or Settings to import a file of them.")); drawSide(); return; }
  shown.forEach((r, i) => {
    const row = rowEl(r, r.depth, { hold: () => hold(i), tick: () => act(i, "tick"), answer: (v) => act(i, v) });
    if (i === at) row.classList.add("on");
    box.appendChild(row);
  });
  if (!shown.length) box.appendChild(el("div", "nothing", guide.for === G.ANY_FOR
    ? "This guide holds the scenarios shown beside every motion's guide. Edit steps changes them."
    : "This guide has no steps. Edit steps writes them."));
  const on = box.querySelector(".row.on");
  if (on) on.scrollIntoView({ block: "nearest" });
  drawSide();
}

// ---- The side panel: other scenarios -------------------------------------------
//
// What comes up only in some cases (the outline's "+" lines): this motion's
// own, then every motion's. Each is listed with its text blocks at hand. The
// round button marks one as at issue for this hearing: its steps then show
// under it, to be ticked, and count toward the hearing's progress.

const SIDE_KEY = "pdfplusMotionGuideSide";
let scen = [];   // the scenarios listed, as searched

function sideAct(change) {
  status("");
  state = change(state);
  keep();
  draw(at);
}

function drawSide() {
  const side = $("side");
  const want = read(SIDE_KEY) !== "off";
  side.hidden = !want || !guide;
  $("side-toggle").setAttribute("aria-pressed", want ? "true" : "false");
  $("side-toggle").disabled = !guide;
  const all = guide ? G.scenarioList(items, anyItems(), state) : [];
  const onCount = all.filter((x) => x.on).length;
  $("side-toggle").textContent = onCount ? `Scenarios (${onCount} at issue)` : "Scenarios";
  if (side.hidden) return;
  scen = G.findScenarios(all, $("sq").value);
  const box = $("scen");
  const top = box.scrollTop;
  box.textContent = "";
  let group = null;
  for (const x of scen) {
    const g = x.any ? "Any motion" : guide.for === G.ANY_FOR ? "Every motion" : "This motion";
    if (g !== group) { group = g; box.appendChild(el("div", "group", g)); }
    const it = x.item;
    const wrap = el("div", "scen" + (x.on ? " on" : ""));
    wrap.dataset.id = it.id;
    const head = el("div", "scen-head");
    const flag = el("button", "flag", x.on ? "!" : "+");
    flag.type = "button";
    flag.setAttribute("aria-pressed", x.on ? "true" : "false");
    flag.title = x.on ? "At issue for this hearing. Press to take it off (its ticks are kept)" : "Mark as at issue for this hearing: its steps show here, to tick";
    const toggle = (e) => { if (e) e.stopPropagation(); sideAct((st) => G.setOn(st, it.id)); };
    flag.addEventListener("click", toggle);
    const main = el("div", "main");
    main.appendChild(el("div", "words", it.text));
    if (it.note) main.appendChild(el("div", "note", it.note));
    // Its blocks, and those of its steps while they are not showing: at hand without marking it.
    const own = { blocks: it.blocks.slice(), guides: it.guides, skills: it.skills };
    if (!x.on) for (const sub of G.allItems(it.items)) for (const b of sub.blocks) if (!own.blocks.includes(b)) own.blocks.push(b);
    main.appendChild(chipsOf(own, null));
    head.append(flag, main);
    if (x.on && x.rows.length) head.appendChild(el("span", "tally", `${x.rows.filter((r) => r.done).length}/${x.rows.length}`));
    head.addEventListener("click", toggle);
    wrap.appendChild(head);
    if (x.on) for (const r of x.rows) {
      wrap.appendChild(rowEl(r, r.depth + 1, {
        hold: null,
        tick: () => sideAct((st) => G.tick(st, r.item.id)),
        answer: (v) => sideAct((st) => G.answer(st, r.item.id, v)),
      }));
    }
    box.appendChild(wrap);
  }
  if (!scen.length) box.appendChild(el("div", "nothing", all.length ? "No scenario matches." : "No scenarios yet. In Edit steps, a line starting with + is one."));
  box.scrollTop = top;
}
$("sq").addEventListener("input", drawSide);
$("sq").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); if (scen[0]) sideAct((st) => G.setOn(st, scen[0].item.id)); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); $("sq").value = ""; drawSide(); $("rows").focus(); }
});
$("side-toggle").addEventListener("click", () => { write(SIDE_KEY, read(SIDE_KEY) === "off" ? "on" : "off"); drawSide(); });

function hold(i) {
  at = Math.max(0, Math.min(shown.length - 1, i));
  [...$("rows").querySelectorAll(".row")].forEach((r, n) => r.classList.toggle("on", n === at));
  const on = $("rows").querySelector(".row.on");
  if (on) on.scrollIntoView({ block: "nearest" });
}

/** A row ticked ("tick") or answered ("yes"/"no"); the row then held is the next still to do after it. */
function act(i, what) {
  const r = shown[i];
  if (!r) return;
  status("");
  const id = r.item.id;
  if (r.item.kind === "ask") {
    if (what !== "yes" && what !== "no") return hold(i);
    state = G.answer(state, id, what);
  } else {
    if (what !== "tick") return hold(i);
    state = G.tick(state, id);
  }
  keep();
  const next = G.rows(items, state);
  const me = next.findIndex((x) => x.item.id === id);
  // Something was done: on to the next open row below (else the first open one). Undone: stay.
  let to = me;
  if (next[me] && next[me].done) {
    const below = next.findIndex((x, n) => n > me && !x.done);
    to = below >= 0 ? below : (next.findIndex((x) => !x.done) >= 0 ? next.findIndex((x) => !x.done) : me);
  }
  draw(to);
}

// Asked on the button itself: no dialog (one under an on-top window is lost behind it).
function armed(btn, label, again, then) {
  let t = 0;
  btn.addEventListener("click", () => {
    if (Date.now() - t > 4000) {
      t = Date.now();
      btn.textContent = again;
      setTimeout(() => { btn.textContent = label; }, 4000);
      return;
    }
    t = 0;
    btn.textContent = label;
    then();
  });
}
armed($("reset"), "Start over", "Press again to clear", () => { state = { done: [], ans: {} }; $("sq").value = ""; keep(); draw(-1); status("Every tick and answer cleared."); });

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (e.target && e.target.id === "sq") return; // the search's own
    e.preventDefault();
    if (!$("steps").hidden) return closeWindow();
    return view("steps");
  }
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !$("editor").hidden) { e.preventDefault(); return saveGuide(); }
  if ($("steps").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.tagName === "SELECT" || t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
  if (t && t.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) return;
  const r = shown[at];
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === "ArrowDown" || k === "j") { e.preventDefault(); hold(at + 1); }
  else if (k === "ArrowUp" || k === "k") { e.preventDefault(); hold(at - 1); }
  else if (k === "Home") { e.preventDefault(); hold(0); }
  else if (k === "End") { e.preventDefault(); hold(shown.length - 1); }
  else if (k === " " || k === "Enter") { e.preventDefault(); if (r && r.item.kind === "step") act(at, "tick"); }
  else if (k === "y" || k === "n") { e.preventDefault(); if (r && r.item.kind === "ask") act(at, k === "y" ? "yes" : "no"); }
  else if (k === "b") { e.preventDefault(); if (r && r.item.blocks.length) openBlock(r.item.blocks[0]); }
  else if (k === "g") { e.preventDefault(); if (r && r.item.guides.length) openGuideLink(r.item.guides.find((x) => G.isWebTarget(x.target)) || r.item.guides[0]); }
  else if (k === "c") { e.preventDefault(); if (r && r.item.skills.length) openSkill(r.item.skills[0]); }
  else if (k === "s") { e.preventDefault(); if (read(SIDE_KEY) === "off") { write(SIDE_KEY, "on"); drawSide(); } $("sq").focus(); $("sq").select(); }
  else if (k === "e") { e.preventDefault(); if (guide) openEditor(guide); }
});

function closeWindow() {
  if (native && native.guideClose) native.guideClose().catch(() => window.close());
  else window.close();
}

function view(which) {
  for (const v of ["steps", "editor", "prefs"]) $(v).hidden = v !== which;
  if (which === "steps") { status(""); $("rows").focus(); }
}

// ---- The editor ---------------------------------------------------------------

function drawFor(value) {
  const sel = $("e-for");
  sel.textContent = "";
  sel.appendChild(new Option("No kind of motion (chosen by hand)", ""));
  for (const b of S.SKELETON_BLOCKS) sel.appendChild(new Option(b.name, b.id));
  sel.value = [...sel.options].some((o) => o.value === value) ? value : "";
}
function openEditor(g) {
  editing = g;
  $("editor-head").textContent = g ? "Edit steps" : "New guide";
  $("e-name").value = g ? g.name : "";
  drawFor(g ? g.for : "");
  $("e-text").value = g ? g.text : "- The first step\n? A question, answered Yes or No\n  - A step the answer Yes leads to\n  no:\n  - A step the answer No leads to\n+ Something that comes up only in some cases\n  - A step for when it does\n";
  $("e-delete").hidden = !g;
  $("e-status").textContent = "";
  drawEditorCount();
  view("editor");
  (g ? $("e-text") : $("e-name")).focus();
}
function drawEditorCount() {
  const all = G.allItems(G.parseOutline($("e-text").value));
  const steps = all.filter((x) => x.kind === "step").length, extras = all.filter((x) => x.kind === "extra").length, asks = all.length - steps - extras;
  const missing = [...new Set(all.flatMap((x) => x.blocks).filter((r) => !G.blockFor(blocks, r)))];
  $("e-count").textContent = `${steps} step${steps === 1 ? "" : "s"}, ${asks} question${asks === 1 ? "" : "s"}, ${extras} scenario${extras === 1 ? "" : "s"}.` + (missing.length ? ` No text block is called ${missing.map((m) => `"${m}"`).join(", ")}.` : "");
}
$("e-text").addEventListener("input", drawEditorCount);
// Tab indents in the outline, as it does in any editor of one.
$("e-text").addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;
  e.preventDefault();
  const t = $("e-text");
  const a = t.value.lastIndexOf("\n", t.selectionStart - 1) + 1;
  if (e.shiftKey) { if (t.value.startsWith("  ", a)) { const s = t.selectionStart, n = t.selectionEnd; t.setRangeText("", a, a + 2); t.setSelectionRange(Math.max(a, s - 2), Math.max(a, n - 2)); } }
  else { const s = t.selectionStart, n = t.selectionEnd; t.setRangeText("  ", a, a); t.setSelectionRange(s + 2, n + 2); }
  drawEditorCount();
});

function saveGuide() {
  const taken = new Set(lib.guides.filter((x) => x !== editing).map((x) => x.id));
  const g = G.normalizeGuide({ id: editing ? editing.id : "", name: $("e-name").value, for: $("e-for").value, text: $("e-text").value }, taken);
  if (!g) { $("e-status").textContent = "A guide needs a name and at least one step."; return; }
  const clash = lib.guides.find((x) => x !== editing && x.name.toLowerCase() === g.name.toLowerCase());
  if (clash) { $("e-status").textContent = `Another guide is already called ${clash.name}.`; return; }
  const i = editing ? lib.guides.indexOf(editing) : -1;
  if (i >= 0) lib.guides[i] = g; else lib.guides.push(g);
  if (!saveGuides()) { $("e-status").textContent = "The guide could not be saved (PDF+'s storage is full or switched off)."; return; }
  drawGuides();
  view("steps");
  choose(lib.guides.find((x) => x.id === g.id), !!editing);
}
$("e-save").addEventListener("click", saveGuide);
$("e-cancel").addEventListener("click", () => view("steps"));
armed($("e-delete"), "Delete guide", "Press again to delete", () => {
  if (!editing) return;
  lib = G.guideRemoved(lib, editing.id);
  saveGuides();
  guide = null;
  drawGuides();
  view("steps");
  choose(guideOf(hearing), false);
});
$("new").addEventListener("click", () => openEditor(null));
$("edit").addEventListener("click", () => { if (guide) openEditor(guide); });

// ---- Settings -----------------------------------------------------------------

async function drawPrefs() {
  const can = !!(native && native.guideSettings);
  $("p-native").hidden = !can;
  if (!can) return;
  let s = null;
  try { s = await native.guideSettings(); } catch { s = null; }
  if (!s) { $("p-native").hidden = true; return; }
  $("p-key").checked = !!s.keyOn;
  $("p-key-name").textContent = s.key;
  $("p-top").checked = !!s.onTop;
  const note = $("p-key-note");
  note.className = "hint" + (s.keyOn && !s.keyWorks ? " warn" : "");
  note.textContent = s.keyOn && !s.keyWorks
    ? `Another program has ${s.key}, so it does not open this window. The Motion guide button on Home still does.`
    : "It works while PDF+ is open. Switched off, the Motion guide button on Home still opens this window.";
}
const setPref = async (p) => { try { await native.guideSet(p); } catch { /* shown as it is */ } drawPrefs(); };
$("p-key").addEventListener("change", () => setPref({ keyOn: $("p-key").checked }));
$("p-top").addEventListener("change", () => setPref({ onTop: $("p-top").checked }));
$("p-claude").addEventListener("change", () => {
  const raw = $("p-claude").value.trim();
  const ok = !raw || G.claudeAddress(raw) !== G.CLAUDE_DEFAULT || raw === G.CLAUDE_DEFAULT;
  if (ok) write(G.CLAUDE_KEY, raw);
  $("p-claude-status").textContent = !raw ? "A new chat opens." : ok ? "Kept." : "That is not a claude.ai page, so a new chat opens.";
});
$("settings").addEventListener("click", () => { $("p-claude").value = read(G.CLAUDE_KEY) || ""; $("p-claude-status").textContent = ""; for (const id of ["p-status", "p-format-status", "p-restore-status"]) $(id).textContent = ""; drawPrefs(); view("prefs"); });
$("p-done").addEventListener("click", () => view("steps"));

$("p-export").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([G.exportGuides(lib)], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url; a.download = G.GUIDES_FILE;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  $("p-status").textContent = `${lib.guides.length} guide${lib.guides.length === 1 ? "" : "s"} written to ${G.GUIDES_FILE} in Downloads.`;
});
$("p-import").addEventListener("click", () => { $("p-file").value = ""; $("p-file").click(); });
$("p-file").addEventListener("change", async () => {
  const f = $("p-file").files[0];
  if (!f) return;
  let text = "";
  try { text = await f.text(); } catch { text = ""; }
  const inc = G.readGuidesText(text);
  if (!inc.length) { $("p-status").textContent = `${f.name} holds no guide: each one starts with a line "# Its name" and has steps under it.`; return; }
  const r = G.mergeGuides(lib, inc);
  lib = r.lib;
  saveGuides();
  drawGuides();
  choose(guideOf(hearing), false);
  $("p-status").textContent = `${r.added} added, ${r.replaced} replaced.`;
});
$("p-format").addEventListener("click", async () => {
  let ok = false;
  try { await navigator.clipboard.writeText(G.FORMAT_HELP); ok = true; } catch { ok = false; }
  $("p-format-status").textContent = ok ? "Copied. Paste it into the chat." : "It could not be copied.";
});
armed($("p-restore"), "Restore the starter guides", "Press again to restore", () => {
  lib = G.restoreStarters(lib);
  saveGuides();
  drawGuides();
  choose(guideOf(hearing), false);
  $("p-restore-status").textContent = `The ${G.STARTER_GUIDES.length} starter guides are as PDF+ ships them.`;
});

// Another window changed the guides, the blocks, the hearings, the hearing
// chosen (Home's button, the picker) or this hearing's ticks: this one follows.
window.addEventListener("storage", (e) => {
  if (e.key === G.GUIDES_KEY && $("editor").hidden) { lib = loadGuides(); drawGuides(); choose(guide && lib.guides.find((g) => g.id === guide.id) || guideOf(hearing), true); }
  if (e.key === S.LIBRARY_KEY) { blocks = loadBlocks(); draw(); }
  if (e.key === S.HEARINGS_KEY || e.key === HEARING_KEY) {
    const was = hearing ? hearing.key : "";
    hearings = loadHearings();
    drawHearings();
    if ((hearing ? hearing.key : "") !== was) choose(guideOf(hearing), false);
  }
  if (e.key === G.STATE_KEY && guide) { state = G.stateFor(read(G.STATE_KEY), G.stateKey(hearing ? hearing.key : "", guide.id)); draw(); }
});
// PDF+'s key pressed with the window open: the hearing Home last named.
window.addEventListener("focus", () => {
  const want = read(HEARING_KEY) || "";
  if (want !== (hearing ? hearing.key : "") && [...$("hearing").options].some((o) => o.value === want)) {
    $("hearing").value = want;
    hearing = hearings.find((x) => x.key === want) || null;
    choose(guideOf(hearing), false);
  }
});

drawHearings();
drawGuides();
choose(guideOf(hearing), false);
view("steps");
