# The Lexis pane

The owner (2026-12-30): "Would it be possible to add a browser window in the
chat, so that I could pull up a case on lexis in a side by side view" (the
"chat" being PDF+). Asked about a small first version, he said yes.

`desktop/lexis-pane.js` (main process) holds the page; `desktop/lexis-shell.js`
(injected into `index.html` alone, after `shim.js`) draws the toolbar and the
divider and says where the page goes. Both are PDF+'s own program, so a change
reaches the owner only through an update, never through his checkout.

## Why a view, not a frame

An iframe would put Lexis in the app's own session and under its CSP, and
sites like it commonly refuse to be framed. A `WebContentsView` is a page of
its own, drawn over the window. The cost: **it is above everything the shell
draws, whatever the z-index.** So `place` samples what is on top in the pane's
area every 120 ms and hides the view while anything of the shell's (the Tools
menu, the update card) is there, during a divider drag (the view would take
the pointer), on an error (so the message is seen), and on Home.

## What is let through

- The session is `persist:lexis`: its own cookies, kept on disk, no preload,
  no Node. `lockDownSession` still shuts the app's own session off the network.
- The page shown is only `https` on `lexis.com` / `lexisnexis.com`
  (`isLexisUrl`): checked on navigation, redirect, new window, and in
  `onBeforeRequest`. Anything else goes through `openExternal`, which asks.
  **A sign-in that goes through another company's page (a court's single
  sign-on) is therefore stopped**, with the question; if the owner's does, its
  host has to be added to `LEXIS_HOST`.
- What the page loads for itself may come from any `https` host. A list of
  Lexis's own content hosts was not guessed at: one missing would break the
  page with no sign of why.
- `guardContents` is not applied to its pages (`owns`), and its windows are
  not document windows.
- The user agent is Electron's own; nothing is disguised.

## Which links

`openExternal` offers every trusted link to `take`. One from a document window
opens there; one from a case tool's own window, in the document window last in
front; one from Text blocks, Motion guide or the Leftover check goes to the
browser, since those stand over Word. Up to eight within 200 ms (Open all,
Shift+Space) take a tab each, the first in front; more all go to the browser
(`TOGETHER_MOST`), each tab being a whole Lexis page in memory. With Home in front, or the setting off
(`settings.json` `lexisPane`), the browser too.

A window Lexis opens blank or by posting a form (its print and delivery) is
let open, in the same session and rules. A download goes to Downloads if it is
a document (`SAVEABLE`).

## Tabs

The owner (2026-12-30): "add tabs to the in app lexis screen, so I can have a
few open at once (but only one that is actually taking up half the screen."
Each tab is a `WebContentsView` of its own, all of them children of the window
and one visible (`toFront`), so a tab left keeps its page and place. A link
opens a new tab unless a tab was opened for that same address (`asked`), which
then comes forward; a link Lexis itself opens in a new tab gets one, behind
where it was middle-clicked. Closing the last closes the pane. Tabs are not
kept over a restart.

**Minimize** (the owner, the same day: "temporarily hide it from taking up
half the screen without closing it and its tabs") is the shell's alone: the
pages are hidden, not told, so they keep running, and `#lexis-restore` in the
strip brings them back. A link opened meanwhile does too (`raise`).
A PDF opened side by side minimizes it ("that should minimize the open Lexis
tab by default"): `split-view.js`'s `load` says `pdf-side-by-side` to the top
window, whichever page holds the split. Not on the card alone, which may be
cancelled; and closing the split does not bring Lexis back.

## Zoom, and a page wider than the pane

The owner (2026-12-30), after trying it on the real site: the page "works, but
it doesn't let me adjust the zoom or move a lateral or horizontal" scroll bar.

- Electron does nothing with Ctrl and the wheel; it says `zoom-changed` and
  leaves it to the app, which had not listened. The bar now has − 100% + too.
  The zoom is one number for the pane (`settings.json` `lexisZoom`), put back
  on every page, since Chromium keeps one per host.
- The divider and the page's vertical bar work; dragging the divider
  "revealed the right side vertical scroll". So Lexis was wider than the pane
  and hid what ran past its side. `LET_SCROLL` lets the page, or a box nearly
  as big as it, scroll sideways where it hides an overflow; run on load, on a
  change of width or zoom, and every 2 s, as Lexis fills pages in late. Which
  of Lexis's boxes does the hiding has not been seen: if a bar is still
  missing, ask the owner for a picture of the page (a case is public).

## Not seen on the real site

The cloud session cannot reach Lexis. Its sign-in page did load in the Claude
desktop app's browser pane on the owner's computer, and the owner
(2026-12-30) says the real site works in PDF+'s. Not known: being signed in
here and in Chrome at once; whether the sign-in outlives a restart (a cookie
Lexis sets for the session alone does not, tested); printing and delivery.
`test-lexis-pane.mjs` answers Lexis's addresses itself.
