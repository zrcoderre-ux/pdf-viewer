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
browser, since those stand over Word. Two or more within 200 ms (Open all,
Shift+Space) all go to the browser. With Home in front, or the setting off
(`settings.json` `lexisPane`), the browser too.

A window Lexis opens blank or by posting a form (its print and delivery) is
let open, in the same session and rules. A download goes to Downloads if it is
a document (`SAVEABLE`).

## Not seen on the real site

The cloud session cannot reach Lexis. Its sign-in page did load in the Claude
desktop app's browser pane on the owner's computer. Not tried: a case after
signing in; being signed in here and in Chrome at once; whether the sign-in
outlives a restart (a cookie Lexis sets for the session alone does not);
printing and delivery; and all of it on Windows beyond the CI run.
`test-lexis-pane.mjs` answers Lexis's addresses itself.
