# PDF+ (desktop app)

PDF+ is the PDF Viewer web app (`pwa/`) installed as a Windows program. It
runs the same shell and the same viewer (`viewer/`, `pdfjs/`), so every
tool, the text reader, case folders, citation links and OCR work as they do
in the web app. What changes is where the app comes from and what it can
reach:

- **Nothing comes from the internet.** The app's files are inside the
  installed program. A new version arrives only when you install one.
- **No network, but for updates you ask for.** PDF+ refuses every request a
  page makes that is not for its own files. Citation links open in your
  normal browser: Westlaw straight away, any other link only
  after PDF+ asks. **One exception, Lexis+:** a Lexis link opens in a pane
  beside the document (below). The one thing PDF+ itself fetches is a newer release,
  and only when you click **Check for updates**.
- **File dialogs start where you left off.** Open, Save As and Open a case
  folder start in the folder the last dialog finished in, across restarts.
- **No browser extensions.** Nothing installed in Chrome can see the
  documents open in PDF+.
- **No permission prompts.** Files and folders you open can be saved without
  the browser asking again, and the text reader's 📷 Screenshot takes the
  PDF+ window without a screen-share prompt. A screenshot goes to Downloads.

## Lexis beside the page

Click a Lexis+ citation in a document and the case opens in a pane on the
right, the document staying on the left. The first time, sign in to Lexis
there: the pane does not share Chrome's sign-in, and how long Lexis keeps you
signed in is up to Lexis. Drag the divider to make one side wider
(double-click: halves). The pane's bar has Back, Forward, Reload, Find
(Ctrl+F), **Open in Chrome** and Close; − and + (or Ctrl and the mouse wheel, Ctrl +, Ctrl −)
change its zoom, which is kept. A Lexis page wider than the pane scrolls
sideways.

Each citation you click takes a tab of its own over the pane, and one tab
shows at a time; the others keep their page and place. Clicking a citation
that is already open goes to its tab. **+** (Ctrl+T) opens a new one, Ctrl+Tab
goes round them, and × or a middle click (Ctrl+W) closes one. **Minimize**
(beside Close) gives the document the whole window and keeps every tab; the
**Lexis** button then in the window's top strip brings them back, and so does
clicking a citation. Opening a PDF side by side minimizes Lexis by itself.
Up to eight
citations opened at once (Open all) take a tab each; more go to Chrome.

**Tools → Open Lexis links beside the page** turns this off, and links open in
Chrome again. **Tools → Lexis beside the page** opens the pane without a link.

The pane shows Lexis and nothing else, and has no access to your documents.
Your Chrome extensions do not run in it.

PDF+ and the web app can be installed side by side. They are separate
programs, with separate settings, saved signatures and Recent lists.

## Installing it

1. Open the repository's **Releases** (on its GitHub page, right-hand side)
   and, under the newest **PDF+** release, download
   `PDFPlus-Setup-<version>.exe`.
2. Run it. It installs for your Windows user only, with no administrator
   rights, into `AppData\Local\Programs`, and adds PDF+ to the Start menu
   and the desktop.
3. Windows SmartScreen may say it protected your PC, because the installer
   is not code-signed: **More info → Run anyway**.

## Updating it

Home's tab strip has a **Check for updates** icon beside the light/dark
button (PDF+'s version is on its hover, and at the bottom of Home with the
app files). Nothing is
asked of GitHub until you click it. When a newer release exists, Home shows
its version and what changed, and **Download and install** fetches it. The
installer is checked against the SHA-512 published with the release before
it runs. Once it is downloaded PDF+ closes at once, installs the update and
opens again. If a document has unsaved changes it asks first: **Cancel**
keeps PDF+ open with nothing lost, the button then reads **Restart and
install**, and the update otherwise installs the next time PDF+ closes.

The button reads this repository's newest release, through GitHub's own
"latest release" link, so it works only while the repository is public. A
private repository needs a GitHub key in the app first; with app files from
your own checkout (below), only PDF+'s own program still needs the button.

PDF+ does not make itself the default app for PDFs, so double-clicking a
PDF still opens it where it opened before. To open a file in PDF+, use its
**Open a file** button, drop files on its window, or right-click a PDF in
Explorer → **Open with → Choose another app**, then **Choose an app on your
PC** and pick `PDF+.exe` in PDF+'s folder under `AppData\Local\Programs`
(after the first time, PDF+ is in the Open with list). Choose **Just once**,
not Always, while you are trying it. A file opened with the button or Open
with is saved straight back to itself and listed in Home's Recent list; a
dropped file asks where to save, as in the web app.

To remove it: Windows Settings → Apps → Installed apps → PDF+ → Uninstall.
Your settings stay in `AppData\Roaming\PDF+` unless you delete that folder.

**Developer tools:** F12, for finding out what went wrong.

## Running from your own copy of the repository

Home's **App files** row sets where the tools, the text reader and the tab
shell come from: **built into PDF+** (the default), or a folder holding your
own checkout of this repository, the one you `git pull` for the Chrome
extension.

1. On Home, click **Use a folder…** and choose the checkout's top folder
   (the one with `pwa`, `viewer` and `pdfjs` in it). A folder without them
   is refused.
2. Click **Restart PDF+**.

From then on, `git pull` and **Restart PDF+** run what you pulled. Nothing
is downloaded and no release is needed, and it works with a private
repository, because your own pull does the fetching. Home shows the folder
with its branch and commit, so you can see which version is running. Restart
waits while a document has unsaved changes.

What a pull does not change is PDF+'s own program: its window, file access,
network lock, update button and the Chromium engine (`desktop/` and
Electron). Those still come only through **Check for updates**, and Home
says so when the folder holds a newer PDF+ than the one installed. If the
folder goes missing or lacks the app's files, PDF+ runs its own files and
Home says why. **Use PDF+'s own** switches back.

## Not yet in this version

- File associations (making PDF+ the default for PDF, text and Markdown
  files).
- Code signing.

## Releases

Releases are automatic. Every change merged into `main` that touches the app
(`desktop/`, `pwa/`, `viewer/`, `pdfjs/`) becomes a new PDF+ release
(`.github/workflows/release-desktop.yml`): the tests run on Linux and
Windows, the installer is built, and a GitHub release tagged
`pdfplus-v<version>` is published with the installer, its blockmap and
`latest.yml`. Its notes are the commit subjects since the last release that
touched the app. Installed copies are offered it the next time someone
clicks **Check for updates**; nothing installs without that click.

The version goes up by one patch number each release (0.2.0, 0.2.1, …). For
a new minor or major version, set it in `desktop/package.json` (in
`desktop/`: `npm version 0.3.0 --no-git-tag-version`, which updates the
lockfile too); the next release takes it. Do not push `pdfplus-v*` tags by
hand. Builds on working branches are kept as their Actions run's artifact,
**PDF+ for Windows**, for 30 days, and are never released.

## How it is built

| File | Purpose |
|------|---------|
| `main.js` | Electron's main process: serves the app from inside itself or from your checkout (`pdfplus://app/`), shuts off the network, locks the pages down (sandboxed, no Node, a Content-Security-Policy), sends links to the browser, reads and writes the files Windows hands over, keeps one instance running, gives the reader's screenshot its own window, checks for and installs updates when asked (electron-updater). |
| `preload.js` | The pages' only bridge to the main process. |
| `shim.js` | Put first into every page by `main.js`: files Windows opens become handles the shell and viewer already know how to use, links leave for the browser, and Home gets the version, the update button and the App files row. Shared files are not changed. |
| `lexis-pane.js`, `lexis-shell.js` | The Lexis pane: the page and its rules, in the main process; its toolbar, divider and place, in the window. |
| `assemble.mjs` | Copies the PWA's shell, `viewer/` and `pdfjs/` into `app/` (not kept in git), as `pwa/build-site.sh` does for GitHub Pages. |
| `package.json` | Electron and electron-builder versions, pinned, and the installer's settings. |
| `gen-icon.py`, `build/icon.png` | The icon: the web app's page with a red plus. |

`.github/workflows/build-desktop.yml` runs `test-desktop.mjs` on Linux and
Windows, then builds the installer, on every push to a working branch that
touches `desktop/`, `pwa/`, `viewer/` or `pdfjs/`; on `main`,
`release-desktop.yml` runs it and publishes the release (above). How the pieces work and why is in
`Design Notes/Desktop app.md`.

To run it from a checkout (Node 22):

```sh
cd desktop
npm ci
npm start              # assembles app/ and opens PDF+
npm run dist           # the installer, in dist/ (on Windows)
cd .. && node test-desktop.mjs
```
