// PDF+ — the Lexis pane's half in the window: its toolbar, its divider, and
// the place the Lexis page is laid over (lexis-pane.js, in the main process,
// holds the page). main.js puts this script into the shell alone (index.html).
//
// THE PAGE LIES OVER THIS ONE. A WebContentsView is drawn above everything
// here, whatever its z-index, so whatever the shell shows in that place (the
// Tools menu, the update card, a question) would stand behind it unseen.
// `place` looks several times a second at what is on top there and, where
// something of the shell's is, puts the Lexis page out of sight until it goes.
(() => {
  "use strict";
  const n = window.pdfplusNative;
  if (!n || !n.lexis) return;
  const L = n.lexis;
  const AT_KEY = "pdfplusLexisAt";           // the pane's share of the window
  const LEAST = 0.2, MOST = 0.75;
  const LOOK_MS = 120;
  const clamp = (v) => Math.min(MOST, Math.max(LEAST, Number.isFinite(v) ? v : 0.5));
  let at = 0.5;
  try { at = clamp(parseFloat(localStorage.getItem(AT_KEY))); } catch { /* halves */ }

  const SVG = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    back: SVG('<path d="m15 18-6-6 6-6"/>'),
    forward: SVG('<path d="m9 18 6-6-6-6"/>'),
    reload: SVG('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
    find: SVG('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'),
    browser: SVG('<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
    minimize: SVG('<path d="M5 19h14"/>'),
    lexis: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M15 9h3M15 13h3"/>'),
    smaller: SVG('<path d="M5 12h14"/>'),
    larger: SVG('<path d="M5 12h14M12 5v14"/>'),
    close: SVG('<path d="M18 6 6 18M6 6l12 12"/>'),
  };
  const CSS = `
    body.lexis-on #tab-views { right: calc(var(--lexis-w, 50vw) + 8px); }
    #lexis-pane { position: absolute; top: var(--tabstrip-h); right: 0; bottom: 0; width: var(--lexis-w, 50vw); display: flex; flex-direction: column; background: var(--c-page); border-left: 1px solid var(--c-border); }
    #lexis-pane[hidden], #lexis-split[hidden] { display: none; }
    #lexis-split { position: absolute; top: var(--tabstrip-h); bottom: 0; right: var(--lexis-w, 50vw); width: 8px; cursor: col-resize; touch-action: none; background: var(--c-app); }
    #lexis-split:hover, .lexis-dragging #lexis-split { background: var(--c-accent); }
    .lexis-dragging iframe { pointer-events: none !important; }
    .lx-bar { flex: none; display: flex; align-items: center; gap: 2px; height: 38px; padding: 0 6px; background: var(--c-app); border-bottom: 1px solid var(--c-border); color: var(--c-text); font-size: 12.5px; }
    .lx-bar button { flex: none; height: 28px; min-width: 28px; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
    .lx-bar button:hover:not(:disabled), .lx-bar button:focus-visible { background: color-mix(in srgb, var(--c-text) 12%, transparent); outline: none; }
    .lx-bar button:disabled { opacity: .35; cursor: default; }
    .lx-tabs { flex: none; display: flex; align-items: center; gap: 2px; height: 34px; padding: 0 6px; background: var(--c-app); border-bottom: 1px solid var(--c-border); }
    .lx-list { display: flex; gap: 2px; min-width: 0; }
    .lx-tab { flex: 0 1 auto; width: 170px; min-width: 46px; height: 26px; display: flex; align-items: center; border-radius: 7px; color: var(--c-text-2); font-size: 12px; }
    .lx-tab:hover { background: color-mix(in srgb, var(--c-text) 8%, transparent); }
    .lx-tab.front { background: color-mix(in srgb, var(--c-text) 15%, transparent); color: var(--c-text); }
    .lx-tabs button { border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; border-radius: 6px; height: 26px; }
    .lx-tab .lx-pick { flex: 1; min-width: 0; padding: 0 2px 0 9px; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .lx-tab.loading .lx-pick { font-style: italic; }
    .lx-tab .lx-shut, .lx-tabs .lx-new { flex: none; width: 24px; padding: 0; display: grid; place-items: center; }
    .lx-tab .lx-shut { height: 20px; width: 20px; margin-right: 3px; }
    .lx-tab .lx-shut svg { width: 12px; height: 12px; }
    .lx-tabs .lx-shut:hover, .lx-tabs .lx-new:hover, .lx-tabs button:focus-visible { background: color-mix(in srgb, var(--c-text) 18%, transparent); outline: none; }
    .lx-title { flex: 1; min-width: 0; padding: 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--c-text-2); }
    .lx-bar .lx-zoom { min-width: 44px; font-variant-numeric: tabular-nums; }
    .lx-find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; }
    .lx-find[hidden] { display: none; }
    .lx-find input { flex: 1; min-width: 40px; height: 26px; padding: 0 8px; border: 1px solid var(--c-border); border-radius: 6px; background: var(--c-page); color: inherit; font: inherit; }
    .lx-find span { flex: none; color: var(--c-text-2); font-variant-numeric: tabular-nums; }
    .lx-hole { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; color: var(--c-text-2); font-size: 13px; }
    @media (max-width: 1100px) { .lx-bar .lx-word { display: none; } }
  `;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function start() {
    const style = el("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    const pane = el("section");
    pane.id = "lexis-pane";
    pane.hidden = true;
    pane.setAttribute("aria-label", "Lexis");
    const bar = el("div", "lx-bar");
    const btn = (what, title, word) => {
      const b = el("button");
      b.type = "button";
      b.title = title;
      b.setAttribute("aria-label", title);
      b.dataset.lexis = what;
      b.innerHTML = ICONS[what];
      if (word) b.appendChild(el("span", "lx-word", word));
      b.addEventListener("click", () => (what === "find" ? openFind() : what === "minimize" ? minimize(true) : L.do({ what })));
      return b;
    };
    const back = btn("back", "Back (Alt+Left)"), forward = btn("forward", "Forward (Alt+Right)");
    const title = el("span", "lx-title");
    title.setAttribute("role", "status");
    const find = el("form", "lx-find");
    find.hidden = true;
    const findBox = el("input");
    findBox.type = "text";
    findBox.placeholder = "Find on this Lexis page";
    findBox.setAttribute("aria-label", findBox.placeholder);
    const findCount = el("span");
    find.append(findBox, findCount);
    const actual = el("button", "lx-zoom", "100%");
    actual.type = "button";
    actual.dataset.lexis = "actual";
    actual.title = "Back to 100% (Ctrl+0)";
    actual.addEventListener("click", () => L.do({ what: "actual" }));
    bar.append(back, forward, btn("reload", "Reload (F5)"), title, find,
      btn("smaller", "Smaller (Ctrl and −, or Ctrl and the mouse wheel)"), actual, btn("larger", "Larger (Ctrl and +, or Ctrl and the mouse wheel)"),
      btn("find", "Find on this page (Ctrl+F)"),
      btn("browser", "Open this page in Chrome", "Open in Chrome"),
      btn("minimize", "Minimize: the document takes the whole window, and Lexis keeps its tabs"),
      btn("close", "Close Lexis, every tab"));
    const hole = el("div", "lx-hole");
    // The tabs over the bar: one in front, the rest behind it with their pages.
    const strip = el("div", "lx-tabs"), list = el("div", "lx-list");
    list.setAttribute("role", "tablist");
    const plus = el("button", "lx-new");
    plus.type = "button";
    plus.dataset.lexis = "new-tab";
    plus.innerHTML = ICONS.larger;
    plus.title = "New Lexis tab (Ctrl+T)";
    plus.setAttribute("aria-label", plus.title);
    plus.addEventListener("click", () => L.do({ what: "new-tab" }));
    strip.append(list, plus);
    const cells = new Map();   // tab id → its cell, kept so a click is never lost to a redraw
    function drawTabs(tabs) {
      for (const [id, c] of cells) if (!tabs.some((t) => t.id === id)) { c.remove(); cells.delete(id); }
      for (const t of tabs) {
        let c = cells.get(t.id);
        if (!c) {
          c = el("div", "lx-tab");
          const pick = el("button", "lx-pick"), shut = el("button", "lx-shut");
          pick.type = shut.type = "button";
          pick.setAttribute("role", "tab");
          shut.innerHTML = ICONS.close;
          shut.title = "Close this tab (Ctrl+W)";
          shut.setAttribute("aria-label", shut.title);
          pick.addEventListener("click", () => L.do({ what: "tab", tab: t.id }));
          shut.addEventListener("click", () => L.do({ what: "close-tab", tab: t.id }));
          c.addEventListener("auxclick", (e) => { if (e.button === 1) L.do({ what: "close-tab", tab: t.id }); });
          c.append(pick, shut);
          cells.set(t.id, c);
          list.append(c);
        }
        const name = tabName(t.title);
        c.firstChild.textContent = name;
        c.firstChild.title = name;
        c.firstChild.setAttribute("aria-selected", String(t.front));
        c.classList.toggle("front", t.front);
        c.classList.toggle("loading", t.loading);
      }
    }
    /** A page's title without Lexis's own name; before it has one, what was
     *  searched for (its address, main.js). */
    function tabName(t) {
      t = String(t || "");
      if (/^https:/.test(t)) { try { t = new URL(t).searchParams.get("pdsearchterms") || ""; } catch { t = ""; } }
      return t.replace(/\s*[-–|]\s*Lexis(\+|Nexis|\b).*$/i, "").trim() || "Lexis";
    }
    pane.append(strip, bar, hole);
    const split = el("div");
    split.id = "lexis-split";
    split.hidden = true;
    split.title = "Drag to make one side wider; double-click to halve";
    document.body.append(split, pane);

    // Minimized: the pages stay as they are, out of sight, and a button in
    // the window's strip brings them back.
    let mini = false;
    const chip = el("button", "strip-btn text");
    chip.id = "lexis-restore";
    chip.type = "button";
    chip.hidden = true;
    chip.innerHTML = ICONS.lexis;
    const chipText = el("span");
    chip.append(chipText);
    chip.addEventListener("click", () => minimize(false));
    const newWindow = document.getElementById("new-window");
    if (newWindow) newWindow.before(chip); else document.getElementById("tabstrip").append(chip);
    function minimize(on) {
      mini = on;
      place();
      if (on) { try { document.querySelector("iframe.tab-view.active").focus(); } catch { /* no document */ } }
    }
    // A PDF opened side by side takes the half Lexis had (the owner,
    // 2026-12-30: "that should minimize the open Lexis tab by default"): said
    // by viewer/split-view.js, from the shell's own split or a tab's.
    window.addEventListener("pdf-side-by-side", () => { if (open && !mini) minimize(true); });
    function drawChip() {
      chip.hidden = !(open && mini) || document.body.classList.contains("home-open");
      const n = (state.tabs || []).length;
      chipText.textContent = n > 1 ? `Lexis (${n})` : "Lexis";
      chip.title = n > 1 ? `Show Lexis again, with its ${n} tabs` : "Show Lexis again";
    }

    let open = false, front = 0, state = {}, dragging = false, sent = "";

    // ── the setting, and the pane without a link, in the strip's Tools menu ──
    const menu = document.getElementById("strip-tools-menu");
    if (menu) {
      const item = el("button", "link-btn");
      item.innerHTML = ICONS.lexis;
      item.appendChild(el("span", "", "Lexis beside the page"));
      item.id = "lexis-open";
      item.setAttribute("role", "menuitem");
      item.title = "Open Lexis+ in a pane beside the document";
      item.addEventListener("click", () => L.do({ what: "open" }));
      const row = el("label", "stm-check");
      row.title = "On: a Lexis link in a document opens beside it, in PDF+. Off: it opens in Chrome";
      const box = el("input");
      box.type = "checkbox";
      box.id = "lexis-links";
      row.append(box, " Open Lexis links beside the page");
      row.addEventListener("click", (e) => e.stopPropagation()); // ticking leaves the menu open
      box.addEventListener("change", async () => { box.checked = (await L.setting(box.checked)) !== false; });
      L.setting().then((on) => { box.checked = on !== false; }).catch(() => {});
      menu.append(item, row);
    }

    // ── where the page goes ──
    const shownHere = () => open && !mini && !document.body.classList.contains("home-open");
    function covered(r) {
      for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const fy of [0.01, 0.1, 0.3, 0.5, 0.75, 0.99]) {
        const t = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        if (t && !pane.contains(t)) return true;
      }
      return false;
    }
    function place() {
      const on = shownHere();
      drawChip();
      if (pane.hidden === on) {
        pane.hidden = split.hidden = !on;
        document.body.classList.toggle("lexis-on", on);
      }
      const r = hole.getBoundingClientRect();
      const visible = on && !dragging && !state.error && !covered(r);
      const p = { x: r.left, y: r.top, width: r.width, height: r.height, visible };
      const key = JSON.stringify(p);
      if (key === sent) return;
      sent = key;
      L.place(p);
    }
    const layOut = () => { document.documentElement.style.setProperty("--lexis-w", `${(at * 100).toFixed(2)}vw`); place(); };
    layOut();
    setInterval(() => { if (open) place(); }, LOOK_MS);
    window.addEventListener("resize", place);

    // The pane belongs to the documents: on Home it is put away, and a Lexis
    // link then goes to the browser rather than to a pane nobody sees.
    const tellReady = () => {
      const home = document.body.classList.contains("home-open");
      L.ready(!home);
      const item = document.getElementById("lexis-open");
      if (item) item.hidden = home;
      place();
    };
    new MutationObserver(tellReady).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    tellReady();

    split.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      split.setPointerCapture(e.pointerId);
      dragging = true;
      document.body.classList.add("lexis-dragging");
      const move = (ev) => { at = clamp((innerWidth - ev.clientX) / (innerWidth || 1)); layOut(); };
      const done = () => {
        dragging = false;
        document.body.classList.remove("lexis-dragging");
        for (const [k, f] of [["pointermove", move], ["pointerup", done], ["pointercancel", done]]) split.removeEventListener(k, f);
        try { localStorage.setItem(AT_KEY, String(at)); } catch { /* not kept */ }
        place();
      };
      split.addEventListener("pointermove", move);
      split.addEventListener("pointerup", done);
      split.addEventListener("pointercancel", done);
    });
    split.addEventListener("dblclick", () => { at = 0.5; try { localStorage.setItem(AT_KEY, "0.5"); } catch { /* not kept */ } layOut(); });

    // ── find ──
    let asked = "";
    function openFind() { find.hidden = false; title.hidden = true; findBox.focus(); findBox.select(); }
    function shutFind() { find.hidden = true; title.hidden = false; findCount.textContent = ""; asked = ""; L.do({ what: "find", text: "" }); }
    function doFind(backward) {
      const text = findBox.value.trim();
      if (!text) { findCount.textContent = ""; L.do({ what: "find", text: "" }); return; }
      L.do({ what: "find", text, back: backward, fresh: text !== asked });
      asked = text;
    }
    find.addEventListener("submit", (e) => e.preventDefault());
    findBox.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); doFind(e.shiftKey); }
      else if (e.key === "Escape") { e.preventDefault(); shutFind(); }
    });

    L.onState((s) => {
      if (!s.open) { open = mini = false; state = {}; if (!find.hidden) shutFind(); place(); return; }
      open = true;
      if (s.raise) mini = false;
      if (s.tabs) {
        const at = (s.tabs.find((t) => t.front) || {}).id;
        if (front !== at && !find.hidden) shutFind();   // what is looked for is one page's
        front = at;
        drawTabs(s.tabs);
      }
      state = s;
      back.disabled = !s.back;
      forward.disabled = !s.forward;
      if (s.zoom) actual.textContent = `${s.zoom}%`;
      title.textContent = s.note || (s.loading ? "Loading Lexis…" : s.title || "Lexis");
      title.title = s.note || s.title || "";
      hole.textContent = s.error || "Lexis is behind what is open here. It comes back when that closes.";
      if (s.find) openFind();
      if (s.found) findCount.textContent = s.found.of ? `${s.found.at} of ${s.found.of}` : "None";
      place();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
