# PDF+, the desktop app (`desktop/`)

PDF+ is the PWA's shell (`pwa/index.html`, `app-web.js`) and the canonical
viewer running in Electron. No shared file was changed to make it: the
differences live in `desktop/main.js`, `preload.js` and `shim.js`, and
`assemble.mjs` copies the shared files into `desktop/app/` the way
`pwa/build-site.sh` copies them for GitHub Pages. A change to `viewer/` or
`pwa/` reaches PDF+ on its next build; nothing in `desktop/` reaches the PWA.
`desktop/README.md` says how to install, run and build it.

## Serving the app

`main.js` registers `pdfplus` as a standard, secure scheme and serves
`pdfplus://app/<path>` from `desktop/app/` (`serve`). A standard scheme is
what gives the pages localStorage, IndexedDB, workers, `fetch` and the File
System Access API; `file://` would not. Every response carries the
Content-Security-Policy in `CSP`; every HTML response gets
`<script src="/__pdfplus/shim.js">` put in right after `<head>`, so the shim
runs before `theme-boot.js` and the page's modules. The service worker is
not copied (`assemble.mjs`): `app-web.js` still tries to register it and
logs a warning, which `test-desktop.mjs` ignores.

The CSP allows scripts only from the app, plus `'wasm-unsafe-eval'` for
Tesseract, and no `'unsafe-eval'`: pdf.js and Tesseract's worker test for
`new Function` and fall back. `test-desktop.mjs` runs OCR and fails on any
CSP refusal in the console, so a feature that needs more shows up there.

## App files from a checkout

`settings.json`'s `appFolder` (set on Home's App files row through a folder
dialog in the main process, never a path from a page) makes `fileFor` serve
the user's checkout in place of `app/`: `/index.html` and the other
`SHELL_FILES` and `/icons/` from `pwa/`, `/viewer/` and `/pdfjs/` from their
folders, and `citation-site-rules.js`, the files `assemble.mjs` copies. Each
prefix is confined to its own folder (`under`), so nothing else in the
checkout is served (`desktop/`, `.git`, `pwa/sw.js`). `shim.js` is always
the installed one.

The source is decided once, at start (`decideSource`), so every window runs
the same files; a change takes effect on Restart PDF+ (`pdfplus:restart`:
`app.relaunch` and `app.exit`). A relaunch cannot be called off once
scheduled, so the restart first asks every window's shell whether any tab
has unsaved changes (`anythingUnsaved`, through `executeJavaScript`) and
does nothing if one has. A chosen folder that fails `folderProblem` at
start is not used: PDF+ runs `app/` and Home shows the reason. Home also
shows the checkout's branch and commit, read from `.git` without git
(`gitHead`), and warns when the checkout's `desktop/package.json` is newer
than the installed version: a pull never replaces PDF+'s own program.

## No network

`lockDownSession` cancels every request that is not to `pdfplus://app/`,
`data:`, `blob:` or `devtools:` (`onBeforeRequest`), below the CSP, so a
window loaded some other way is refused too. Permissions: `fileSystem`,
the clipboard and fullscreen are granted, from the app's origin only, and
the screen share below; nothing else is. The update check (below) is the
one request PDF+ makes, from the main process in a session of its own.

## The reader's screenshot, and downloads

Hosted, the text reader's 📷 Screenshot asks for a screen share of its own
tab (`getDisplayMedia` on the shell's window, `shareThisTab`). Electron
refuses that unless it is answered: `setDisplayMediaRequestHandler` gives
the request its own window's top frame (`{ video: frame.top }`) and nothing
else, with no picker. Before that, Chromium asks a permission: **from
Electron 45 a screen share arrives as `display-capture`**, which is granted,
and a camera or microphone as `media`, which is refused. (Up to Electron 44
a screen share was `media` with an empty `mediaTypes`; the 45 upgrade broke
the screenshot until the handler learned the new name, and
`test-desktop.mjs` is what caught it.) The PNG it saves is a download; `will-download` puts every
download into Downloads under a free name (`freeName`: "name (1).png"),
with no dialog, as Chrome does.

## Links

A link never loads inside the app, but for a Lexis+ link, which opens in a
pane of its own beside the document (`Design Notes/Lexis pane.md`). Three paths lead to `openExternal`, which
opens `http`, `https` and `mailto` links in the default browser, at once for
`TRUSTED_LINK_HOSTS` (Westlaw, Lexis) and after a question for anything else,
and hands PDF-Linker's `pdf-linker:` link (the text reader's Re-run
PDF-Linker, `textdoc.rerunUrl`) to the program Windows registered for it, at
once (`APP_SCHEMES`). Any other scheme is refused:

- `window.open` is wrapped in every frame by `shim.js`. It answers as a
  browser does: a stand-in window object, or `null` for `noopener`. Without
  that, Shift+Space (`shift-space-open.js`, which counts what `window.open`
  hands back) would report every link as a blocked pop-up.
- A clicked `<a href>` to another origin is caught by the shim's `click`
  listener on `window`, after the page's own handlers (one that opens the
  link itself prevents the default, and the shim leaves it alone).
- `setWindowOpenHandler`, `will-navigate` and `will-frame-navigate` in
  `guardContents` are the backstop. **`will-frame-navigate` was not emitted
  for a link clicked in a tab's iframe** in Electron 44 (the navigation went
  ahead and the network block left the frame on an error page), which is why
  the shim's click listener exists.

## Files Windows hands over: `PathFileHandle`

Electron has no `launchQueue`, and nothing can make a real
`FileSystemFileHandle` from a path. So a file on the command line (Open
with; a second launch, forwarded by the single-instance lock) becomes a
`PathFileHandle` in `shim.js`: `kind`, `name`, `getFile`, `createWritable`,
`queryPermission`, `requestPermission`, `isSameEntry`, carried out by the
main process on that one path. The shim feeds these to the shell through a
`launchQueue` of its own, so `app-web.js`'s existing consumer opens them
(a tab, the Recent list) exactly as the PWA's file handler does.

- **Chromium already defines `window.launchQueue`**, and nothing in Electron
  feeds it, so the shim replaces it unconditionally; testing
  `"launchQueue" in window` first left the files unopened.
- **Grants.** The bridge reads and writes only paths the main process was
  given on a command line (`grant`, `isGranted`), kept newest first in
  `opened-files.json` in the profile (500 at most) so Recent works after a
  restart. A page cannot name a path of its own.
- **Writing.** `PathWritable` gathers the writes in memory and sends them at
  `close()`; `main.js` writes beside the file and renames over it, as
  Chrome's File System Access does with its `.crswap` file.
- **Renaming.** `move(name)` renames the file in its folder (the viewer's
  toolbar rename, `Design Notes/Naming.md`) through `pdfplus:rename`, which
  refuses a name that is taken, anything but a plain file name, and a file
  not granted, and moves the grant to the new path.
- **Frames.** The handle is made in the shell's frame and used in a tab's
  iframe, whose `Blob` and `ArrayBuffer` are not the shell's. `toBytes` tells
  them apart by `Object.prototype.toString`, not `instanceof`: the
  `instanceof Blob` test failed on the viewer's Save blob, the write threw,
  and the viewer fell back to the save picker.
- **Stored or sent.** IndexedDB (Recent, the text reader's stores) and
  `postMessage` (a tab moved to a new window) copy a `PathFileHandle` as a
  plain object: its own properties survive, its prototype does not. The shim
  wraps the getters of `IDBRequest.result`, `IDBCursorWithValue.value` and
  `MessageEvent.data` and puts the prototype back on any plain object that
  has `kind: "file"` and a `__pdfplusPath` (`revive`, three levels deep).
- `isSameEntry` against a real handle compares paths through
  `webUtils.getPathForFile` on the handle's file.

Files opened through the app's own pickers, Save As and case folders are
Chromium's real File System Access handles, as in the PWA, and need none of
this; the `fileSystem` permission handler answers their prompts yes.

## File dialogs start where the last one finished

Chrome opens a site's file dialogs where its last one finished; Electron
does not remember (every dialog started in Documents, which OneDrive often
holds). The shim wraps `showOpenFilePicker`, `showSaveFilePicker` and
`showDirectoryPicker` in every frame: unless the page gave its own
`startIn`, the dialog gets the handle the last dialog returned, kept in the
`pdfplus-pickers` IndexedDB store (shared by the shell and every tab, kept
across restarts, one per dialog `id`). The wrapper returns only once that
write has committed (`rememberPicked`): a write left pending was lost when
PDF+ quit right after, and the next start opened where the dialog before
had finished (a Windows CI run caught it). A `PathFileHandle` given as
`startIn` is dropped for the last handle (Chromium refuses a handle it did
not make), and a start that fails (the folder gone) is asked again without
it. The real pickers sit in `window.__pdfplusPickers`, where the test puts a
stand-in dialog; that the real Windows dialog honours `startIn` is
Chromium's, and is not tested here.

## Downloads for Home's Case folders

`pdfplus:downloads-today` answers the shell with the folders in Downloads
that changed since a time it gives, by the folders' own times, names and
times only (`Design Notes/Home case folders.md`). It names no path, and
reads nothing a page could not already list through the Downloads handle
the user linked.

**Restricted folders.** Chromium holds back picking Downloads, the
Desktop, Documents or the home folder ITSELF (`kDontBlockChildren`: a
folder inside one is fine), and Electron asks the app through the session's
`file-system-access-restricted` event. **With no listener the question is
never answered**: the page's `showDirectoryPicker` waits for ever, no
dialog on screen, and every later dialog is refused as "File picker already
active" — which is what linking Downloads for the Case folders list did.
`lockDownSession` answers it: `allow` for Downloads itself (by `pathKey`
against `app.getPath("downloads")`), `deny` for a page not the app's, and
for any other a message box, then `tryAgain` (the dialog again) or `deny`.
`test-desktop.mjs` puts the question as Electron does (14c).

## Windows and closing

The window PDF+ opens at its start (a PDF Windows handed over, or the app on
its own) opens MAXIMIZED: made hidden, maximized, then shown, so the 1280 x
860 it restores to is never seen first (`createWindow`). A window the app opens
itself (New window, a tab pulled out of the strip, a case's own window) opens
maximized the same way (`setWindowOpenHandler` makes it hidden,
`did-create-window` maximizes and shows it), restoring to the size and place
it was opened at; the owner (2026-11-20): "when it opens a new window, it
should be a full sized window". A file arriving in a window already open
leaves it at the size it was given. On Linux it is the
window manager that maximizes, and `xvfb-run` starts none: `test-desktop.mjs`
starts openbox on the display where it is installed (CI installs it) and
passes over that one check where it is not.

An eCourt case page (an `https://civil.lacourt.org/ecourt/…` link: Home's
eCourt button, the open case's strip) opens in a Chrome window of its own:
`openExternal` starts Chrome with `--new-window` (`openInNewChromeWindow`,
Chrome found under Program Files or the user's Local AppData), which a running
Chrome takes into its last-used profile, E-Court Suite's (the owner,
2026-11-20: "clicking e-court should open it in its own window, rather than a
new tab in the current window"). Refresh from eCourt's page (the site's root
with a hash) stays a tab, since it closes itself; with no Chrome found, the
link opens as any other. A Claude chat (`https://claude.ai/chat/…`, and
`/cowork/…`, `/project/…`: Home's Claude column, the chat a case's run last
worked in) opens the same way (the owner, 2026-11-21: "Do the same thing for
the claude runs that you did for ecourt. New window"); the Claude button's
marker page (claude.ai's root with a hash) stays a tab, since the Claude
extension closes it.

One window a case (the owner, 2026-11-24: "a claude tab opened in a case
would open in the same window as the ecourt for the same case (and vice
versa)"). Chrome's command line cannot name a window to open in, so both links
carry their case as a fragment, `#pdfplus-case=<case number>` (the case name
where there is none; a link's own fragment kept after `&then=`), put on by
`caseWindowUrl` in `viewer/hearing-sheet.js`, and E-Court Suite places the tab
(`case-window/background.js` there): it takes the mark off before the page
loads, and moves the tab into the window it last put that case in, if that
window is still open, and brings it forward; the window `--new-window` made,
left empty, closes. No window for the case yet, or it was closed: the tab stays
in its new window, which becomes the case's. The case's window is always
maximized (the owner, 2026-11-24: "the ecourt windows it opens should alwasy
be full size"), when it is made and again when the other link's tab comes in;
`--new-window` reuses Chrome's last window size and `--start-maximized` reaches
only the first window of a Chrome not yet running, so the extension does it. The case -> window map lives in
the extension's session storage, so it starts empty when Chrome restarts, and
a window opened before this change is unknown to it. Without E-Court Suite (or
an older one) every link still opens its own window, the mark left on.

A Claude chat link is any claude.ai page but the root (2026-11-25): a run's
chat can sit at `/code/…` or another address the old `/chat|cowork|project/`
list left out, and such a link opened as a tab of the current window. The run
itself, started from Home's Claude button, carries the case's eCourt page in
`Claude Run Request.json` (`ecourtUrl`): the Claude extension opens the run's
chats in the window that page is open in, else in a window of its own, never
in whichever window was last used (its `runTab`, `caseEcourtWindow`).
And the other way round (2026-11-25: "a later E-court click should open in
that existant window if it is still open" … "Only if that specific case rune
is still open"): an eCourt link also names the case's recent run chats
(`caseWindowUrl`'s `chats`, `&chat=`, from `caseRunChats` over Claude Run
Status.json), and E-Court Suite, with no window kept for the case, puts the
page in the window one of those chats is open in (its `runWindow`); none open,
a window of its own.

New window and a tab pulled out of the strip use `window.open` with the
opener kept; `setWindowOpenHandler` allows app URLs as a window like the
first. Electron shows no dialog for `beforeunload`: the close is simply
refused. `will-prevent-unload` asks instead ("Save and close" / "Close without saving" /
"Cancel"). There is no menu; F12 opens the developer tools.

## Updates

Home's version and **Check for updates** are drawn by the shim
(`updatesOnHome`); the checking is electron-updater's in `main.js`
("Updates"), asked through the bridge and never on its own. It reads
`latest.yml` from the URL in `package.json`'s `build.publish` (written into
the app's `app-update.yml`): the generic provider on
`…/releases/latest/download`, GitHub's link to the newest release's files,
so no API and no tag parsing; the catch is that every release in the
repository is taken for a PDF+ release. `latest.yml` names the installer
and its SHA-512, which electron-updater checks after the download; the
installer is not signed (`publisherName` unset), so no signature check is
made.

Releases are automatic: `release-desktop.yml` runs on every push to `main`
that touches the app. Its `version` job takes `desktop/package.json`'s
version where that is newer than the last `pdfplus-v*` tag, else the last
tag's with the patch one up; `build-desktop.yml`, called with that
`version`, stamps it on the build (`npm version`, not committed) and writes
the release notes (`build/release-notes.md`, the commit subjects since the
last tag), which are what the button shows; `publish` creates the tag on the
merged commit with the release. One run at a time (`concurrency`), so two
merges never compute the same version. `build-desktop.yml` no longer runs
by itself on `main`, which would build the same commit twice.

The installer's file name has no spaces or `+`
(`PDFPlus-Setup-<version>.exe`): GitHub renames such release assets, and
`latest.yml` would then name a file the release does not have.

`autoInstallOnAppQuit` stays on: a downloaded update that was not installed
at once (Cancel on the unsaved-changes question) installs when PDF+ next
closes. The restart follows the download at once (the owner, 2026-12-30; a
five-second count on the button came first until then), and unsaved changes
are asked about once for every window by `pdfplus:update-install`, before
`quitAndInstall`: electron-updater starts the installer first and closes the
windows after, so a Cancel on a window's own close question could not stop
it. `installingUpdate` keeps that question from coming again as the windows
close. `anythingUnsaved` looks into frames inside a tab too, since the
reader's flag leaves out a PDF open in its PDF mode.
`PDFPLUS_UPDATE_CONFIG` points the updater at another
`app-update.yml` (tests; the unpackaged app has none and says so). The
Linux updater wants an AppImage, so the test hands it a stand-in path in
`APPIMAGE`; Windows CI runs the real Windows updater against the test's
local server.

## Packaging

`package.json` pins Electron and electron-builder. The installer is NSIS,
one-click, per user (`perMachine: false`), so it needs no administrator
rights. `electronFuses` turns off `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` and
the inspector switches, and makes the app load only from its asar, checked
against the integrity hash electron-builder embeds. Playwright cannot drive
a packaged build (it needs the inspector), so `test-desktop.mjs` runs the
unpacked app from `desktop/`.

### The taskbar icon: WATCH THIS after the next update

After 0.2.37 (Oct 30, 2026) the taskbar showed Windows' blank page with a
folded corner for PDF+, pinned or running, while the Start menu showed the
icon. `ie4uinit.exe -show` did not fix it; deleting Explorer's icon caches
(`%localappdata%\IconCache.db` and
`%localappdata%\Microsoft\Windows\Explorer\iconcache*`, with Explorer
stopped) and pinning again did.

The icon was not the change: 0.2.35's and 0.2.37's `PDF+.exe` carry
byte-identical icons. But every size electron-builder embeds from
`build/icon.png` (16 to 256) is PNG-compressed, and Windows' shell expects
the small sizes the taskbar draws as BMP (PNG is conventional only at 256).
So it may be a stale cache entry, which the rebuild ended for good, or a
taskbar that cannot read the small PNG frames, which would come back when
an update replaces the exe. The owner chose to wait (Oct 30): **if the
blank taskbar icon returns after an update, it is the format**, and the
fix is a `build/icon.ico` with BMP frames at 16-128 and PNG at 256 (made by
`gen-icon.py`), named in `win.icon` in `package.json`.

## Tests

`test-desktop.mjs` launches the app with Playwright's Electron driver
(`PDFPLUS_USER_DATA` gives it a profile of its own) and covers: a PDF from
the command line opened and saved in place with a sticky note; Recent; the
toolbar rename renaming the file on disk (a taken name refused); a second launch handing its files over; a text export in the reader; the
bridge refusing a file it was not given; no network; links; a handle sent by
`postMessage`; a tab moved to a new window and saved there; OCR under the
CSP; the reader's screenshot in Downloads (and a camera still refused); the
update button against a local stand-in for the releases (up to date, then a
newer release shown with its notes, downloaded and the install, stood in for,
asked about only over unsaved changes); the
unsaved-changes question on close; file dialogs starting where the last one
finished, in every tab and after a restart; and app files from a copy of the
repository (a wrong folder refused, Restart held over unsaved work, the
folder's files run from the next start, nothing outside its app folders
served, a pull taken up at the start after, a broken folder falling back). CI
(`.github/workflows/build-desktop.yml`) runs it on Linux and Windows before
building the installer.
