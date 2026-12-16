# Tools menu and tool windows (`viewer/text-reader.js` "TOOLS MENU", "TOOL WINDOWS"; `viewer/tool-window.html`; `pwa/app-web.js` "The strip's Tools menu")

The owner (2026-12-14): "All the new tools are cluttering the top bar. And the
side bar that many of them create is not distinctive enough from the regular
background." And then, of those panels: "These should probably be new windows
not overlays."

## The menus

- **The reader.** Fact table, Objections, Judicial notice, Attorney fees, Cited
  pages, Duplicate exhibits, Notes and Screenshot each had a toolbar button;
  with a full case folder the bar ran past the window's edge (the toolbar
  scrolls sideways, so the last buttons were simply out of sight). They are
  the SAME buttons, by the same ids, moved into `#tools-menu`, so every
  `$("obj-btn")`, every `hidden` and every label a tool sets works as before.
  The menu stands outside `#toolbar`, which clips what overflows it.
  `syncToolsMenu` (a MutationObserver on the menu) shows "Open a case folder
  for its tools" where none is offered and puts the accent dot on the Tools
  button while Cited pages has `.attention` or Duplicate exhibits is shown. It
  writes `hidden` only on a change: the observer hears its own writes, and an
  unconditional write looped until the tab died.
- **PDF mode** hides the toolbar but for its own controls; it keeps the Tools
  button. Hiding it there left a panel shown over the page hanging from a
  button with no place, over the PDF mode button. Of the menu it kept only
  Notes until 2026-12-16; every tool is offered there now and goes to the PDF
  (`PDF mode.md`, "The case tools in PDF mode").
- **Home's strip.** Text blocks, Motion guide, Leftover check and PDF from
  images are under Tools (`#strip-tools-menu`), same ids. Case folder and Find
  case stay in the strip. The global keys are the desktop app's and untouched.
- A test clicks a tool's button with `document.getElementById(id).click()`
  and reads `.hidden`: Playwright's `locator.click()` and `isHidden()` judge
  by visibility, and a button in a shut menu is never visible.

## A tool in a window of its own

- **The panel is moved, not rebuilt.** `showTool(pop)` (called where a render
  used to set `pop.hidden = false`) opens `tool-window.html`, an empty page of
  the app carrying the reader's stylesheet and `theme-boot.js`, and
  `moveToolIn` appends the panel's element to its body. The listeners travel
  with the nodes and the code goes on running in the reader, on the reader's
  folder, key and stores. `hideTool(pop)` (in each `close…`) and the window's
  own `pagehide` (`toolWindowGone`) bring the element back to the reader's
  body and close the tool. One implementation of each tool, whichever way it
  is shown. A page of its own per tool was refused: each would need the
  folder handle, the key, the unsaved documents and the way back to a page.
- **What a tool's code must mind**, new tools included: the panel's document
  is `toolDoc(pop)`, never `document` (the focused element, the selection); a
  copy goes through `toolClipboard(pop)`, since a window not in front may not
  write the clipboard; the Esc and click-outside that close a panel over the
  page test `!toolInWindow(pop)`; the button calls `toolFront(pop)` first, so
  a second press brings the window forward instead of closing it. A new tool
  adds a line to `TOOL_SPECS` (title, first size, its close) and its button to
  `TOOL_BTN_IDS`.
- **CSS.** `body.tool-window > [role="dialog"]` makes the panel fill the
  window over whatever place and size it has over the page, `!important`
  because the render still writes top, left and max-height inline for the
  page. `.tool-moving` hides the panel while the window loads.
- **Size and place** are kept per tool in `localStorage`
  (`textReaderToolWindowBounds`, written on resize and at close) and asked
  for in `window.open`'s features. The desktop app (`desktop/main.js`,
  `isToolWindowUrl`, `toolWindowBounds`) opens the page at that size with
  `useContentSize`, not maximized as its other windows are, and drops a place
  that is on no screen.
- **Fail open.** A refused window (a popup blocker), one that does not load
  in `TOOL_WIN_WAIT_MS`, or the Tools menu's "Open tools in their own window"
  unticked (`textReaderToolWindows` "0") shows the panel over the page, where
  it now wears an accent ring over a dimmed page so it reads as in front.
  `browser-for-tests.mjs` sets that key for every test context, so the tools'
  own screen tests read the panel in the reader's page; `test-tool-windows.mjs`
  asks for the windows (`{ toolWindows: true }`).
- **Not tested on Windows:** the window's size and place on a second screen,
  and `window.focus()` bringing a tool's window forward. In a browser (not
  the desktop app) a click in a tool's window does not count as a click in
  the reader, so something the reader may only do on a click (a file picker,
  a new tab) can be refused from there; the desktop app has no such rule.

## One Tools menu in the app (2026-12-16)

The owner: "There are now two separate buttons that say Tools" (and "that
predates today"): the strip's Tools, and the reader's 🧰 Tools a row below
it. Inside the app the reader now hides its button and its menu
(`body.shell-tools`, set where `window.top.__appReaderToolsChanged` exists),
and the strip's menu lists the front tab's reader tools under **This case**,
with the "Open case tools in their own window" box, above the app's own under
**PDF+**. On Home or a PDF tab the section is not shown.

- The strip reads the reader's buttons when the menu opens
  (`__textReaderTools`: id, label, title, attention) and presses them there
  (`__textReaderToolPress`), so which tools are offered, their labels and
  what they do are decided in the reader alone; the box goes through
  `__textReaderToolWindows`. The reader's `syncToolsMenu` tells the shell of a
  change (`__appReaderToolsChanged(window)`), which puts the dot on the strip's
  button for Cited pages or Duplicate exhibits wanting a look.
- A tool shown over the page hangs under the reader's toolbar there
  (`toolAnchor`), its button being hidden.
- The reader opened on its own, with no app above it, keeps its own button.
- In a browser, a tool window opened from a click in the strip may be
  refused (the click is not the reader frame's); the panel then opens over
  the page (fail open). The desktop app has no such rule.

`test-strip-tools-screen.mjs`.

## Screenshot back on the bar (2026-12-16)

The owner: "Move screenshot next to print out of tools." 📷 Screenshot is on
the reader's toolbar again, right after 🖨 Print, and is no longer in the
reader's Tools menu or the strip's "This case" section (`__textReaderTools`
lists `TOOL_BTN_IDS` alone). Unlike Print it stays on the bar in PDF mode,
where it was reachable through Tools before.
