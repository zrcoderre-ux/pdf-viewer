# Visual design (`pwa/app-web.css`, the last block; `viewer/viewer.css` and `viewer/text-reader.css` tokens)

The owner (2026-11-24): "Do a professionalism upgrade. I am trying to make it
look more like a professionally designed legal product, and less like it was
vibecoded." The rules below are the system; a new Home surface follows them
rather than picking its own colour or shape.

- **Colour says state, and only four states.** In progress is the accent,
  done is `--c-ok`, wants a look is `--c-warn` (`--c-warn-fill` where filled),
  wrong is `--c-bad` (`--c-bad-fill`). Everything else is a neutral. Claude's
  runs use the same four as PDF-Linker's: a running Claude run is the accent,
  not Claude's orange, so "going" reads the same in every column.
- **A status is a dot and words**, not a tinted capsule (`.ci-status::before`).
  The words take the state's colour only for warn, off and running; a
  finished or idle folder is neutral text with a green or grey dot.
- **Filled means a problem.** Briefing chips stay as the owner chose (solid
  for late, missing or personal-service only; outlined when filed), on the
  same radius as every other tag. The summary's filters are neutral buttons;
  the ones that want attention carry a coloured dot, not a coloured outline.
- **Shapes.** `--r-xs` 4px for tags and chips, `--r-sm` 6px for buttons,
  `--r-md` 8px for panels, menus and dialogs. No 999px capsules on Home.
  Every button in a section head, the summary and a selected case's tools is
  `--h-ctl` (28px) tall.
- **Type.** Section heads in sentence case at 15px semibold; the day heading
  is the one place for small capitals. Numbers are tabular everywhere.
- **Selection** is a 3px accent bar and a wash, never a ring; a case folder
  still in Downloads keeps its bar in the warning colour.
- **One palette across the app.** The accent (`#185fa5` light, `#5aaaf0` dark,
  `#2a74c4` as a fill) is set in all three stylesheets, and the text reader's
  chrome uses the shell's neutrals instead of its old Chrome-viewer greys.
- **Navy, after Workup Search** (the owner, 2026-12-17: "I am not satisfied
  with the current black and grey color scheme for dark mode", take Workup
  Search's colours "but maintain the alternating color/shading on cases";
  then "same for light mode"). Dark is navy grounds (`#111a24` page, `#172130`
  cards, `#0d1620` sidebar) with steel-blue text (`#d8e7f4`, `#9dbfdb`,
  `#6d8fac`); light is cool blue-grey (`#f0f4f8` page, `#1c2b3a` ink,
  `#c9d6e4` rules). The tokens are restated in the LAST block of
  `pwa/app-web.css`, and in the `:root` blocks of `viewer/viewer.css` and
  `viewer/text-reader.css`. Every other hearing row keeps its wash
  (`--c-row-alt`), now blue and a little stronger than the grey one, which
  all but vanished on the navy. The state colours did not move.
  Light mode's sidebar is navy too (`#1c2b3a`), as Workup Search's is (the
  owner, 2026-12-17: "yes"): the dark tokens restated on `.home-tree` alone.
- **IBM Plex, bundled** (the owner, 2026-12-17, picking option 3 of six
  mockups: "go with 3"). The interface is IBM Plex Sans and case numbers and
  code are IBM Plex Mono, in place of the system fonts (Segoe UI and Cascadia
  Mono on Windows). The files are in `viewer/fonts` (Latin subset, woff2, OFL
  1.1 in `OFL.txt`) with `viewer/fonts/plex.css`, which every viewer page and
  `pwa/index.html` link before their own stylesheet; the desktop app has no
  network, so nothing is fetched. Every stack keeps the old system fonts
  behind Plex, so a page or a script-injected panel that lacks `plex.css` (a
  panel on a web page, the Chrome extension's popup) still looks as before.
  The text reader's document font is the reader's own setting and did not
  change; Plex was added to its font list. The others mocked up were Inter,
  Source Sans 3, Atkinson Hyperlegible Next and Public Sans.
- **The Hearings section's sizes and three colours** (the owner's spec,
  2026-12-18): the title 20px semibold, content 14px, column headers, tags
  and second lines 12px; light `--c-text-3` #5f7d98 → #4a6780 (on Home);
  dark `--c-day-band` #142131 → #22364a; dark tool-button borders #3d5269
  (`--c-tool-line`). See `Home hearings.md`, "The hearing list reworked".
