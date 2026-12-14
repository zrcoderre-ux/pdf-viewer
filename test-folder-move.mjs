// Tests for the move PDF+ itself makes of a case folder (desktop/folder-move.js),
// as File Explorer makes one: the folder renamed into its new place whole; a
// folder a move stopped part-way left there filled, never over a file; a
// folder Windows will not rename moved file by file; a file that will not go
// named while the rest go; and never into itself.
//
// Run: node test-folder-move.mjs   (from the repo root). Node only; it builds
// a small tree in the temp folder. Every name in it is invented.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { moveFolderOnDisk, RETRY_MS } = require("./desktop/folder-move.js");

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

const top = fs.mkdtempSync(path.join(os.tmpdir(), "folder-move-"));
const tree = (d) => {
  const out = {};
  for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) out[e.name] = e.isDirectory() ? tree(path.join(d, e.name)) : fs.readFileSync(path.join(d, e.name), "utf8");
  return out;
};
let n = 0;
function fresh() {
  const base = path.join(top, String(++n));
  const dl = path.join(base, "Downloads"), filed = path.join(base, "Filed");
  const acme = path.join(dl, "25STCV12345 ACME");
  fs.mkdirSync(path.join(acme, "Text Files"), { recursive: true });
  fs.mkdirSync(filed, { recursive: true });
  fs.writeFileSync(path.join(acme, "Demurrer.pdf"), "%PDF demurrer");
  fs.writeFileSync(path.join(acme, "Re-run PDF-Linker.bat"), "@echo off");
  fs.writeFileSync(path.join(acme, "Text Files", "Demurrer.txt"), "the export");
  return { dl, filed, acme };
}
const WHOLE = { "25STCV12345 ACME": { "Demurrer.pdf": "%PDF demurrer", "Re-run PDF-Linker.bat": "@echo off", "Text Files": { "Demurrer.txt": "the export" } } };
const refuse = (code) => Object.assign(new Error(code), { code });

try {
  console.log("1. the folder renamed into its new place, whole");
  let t = fresh();
  fs.writeFileSync(path.join(t.acme, "marker.tmp"), "x");
  let res = await moveFolderOnDisk(t.acme, t.filed, { skip: ["marker.tmp"] });
  fs.rmSync(path.join(t.filed, "25STCV12345 ACME", "marker.tmp"));
  check("what it says", res, { ok: true, moved: -1, left: false });
  check("everything there, nothing left", [tree(t.filed), tree(t.dl)], [WHOLE, {}]);

  console.log("2. a folder a move stopped part-way left there is filled");
  t = fresh();
  fs.mkdirSync(path.join(t.filed, "25STCV12345 ACME"));
  fs.renameSync(path.join(t.acme, "Demurrer.pdf"), path.join(t.filed, "25STCV12345 ACME", "Demurrer.pdf"));
  fs.writeFileSync(path.join(t.acme, "marker.tmp"), "x");
  res = await moveFolderOnDisk(t.acme, t.filed, { skip: ["marker.tmp"] });
  check("the rest moved, the marker not", [res, tree(t.filed), tree(t.dl)], [{ ok: true, moved: 2, left: false }, WHOLE, {}]);

  console.log("3. never over a file already there");
  t = fresh();
  fs.mkdirSync(path.join(t.filed, "25STCV12345 ACME", "Text Files"), { recursive: true });
  fs.writeFileSync(path.join(t.filed, "25STCV12345 ACME", "Text Files", "Demurrer.txt"), "another export");
  res = await moveFolderOnDisk(t.acme, t.filed);
  check("refused, saying which", res, { ok: false, refused: "Filed already has 25STCV12345 ACME/Text Files/Demurrer.txt" });
  check("…and nothing moved", [Object.keys(tree(t.acme)).length, tree(t.filed)["25STCV12345 ACME"]["Text Files"]["Demurrer.txt"]], [3, "another export"]);

  console.log("4. a folder Windows will not rename whole goes file by file");
  t = fresh();
  const waits = [];
  let asks = 0;
  const noWhole = async (from, to) => { if (from === t.acme) { asks++; throw refuse("EPERM"); } return fs.promises.rename(from, to); };
  res = await moveFolderOnDisk(t.acme, t.filed, { rename: noWhole, pause: async (ms) => { waits.push(ms); } });
  check("asked again first, then every file moved", [asks, waits, res, tree(t.filed), tree(t.dl)], [3, RETRY_MS, { ok: true, moved: 3, left: false }, WHOLE, {}]);

  console.log("5. a file that will not go is named, and the rest go");
  t = fresh();
  const held = async (from, to) => { if (from === t.acme || path.basename(from) === "Demurrer.pdf") throw refuse("EBUSY"); return fs.promises.rename(from, to); };
  res = await moveFolderOnDisk(t.acme, t.filed, { rename: held, pause: async () => {} });
  check("what it says", res, { ok: false, stayed: ["Demurrer.pdf"], moved: 2, code: "EBUSY" });
  check("the file is where it was, and nowhere else", [tree(t.dl), "Demurrer.pdf" in tree(t.filed)["25STCV12345 ACME"]], [{ "25STCV12345 ACME": { "Demurrer.pdf": "%PDF demurrer", "Text Files": {} } }, false]);
  res = await moveFolderOnDisk(t.acme, t.filed);
  check("asked again once it is free, the move finishes", [res, tree(t.filed), tree(t.dl)], [{ ok: true, moved: 1, left: false }, WHOLE, {}]);

  console.log("6. another drive: copied with its time, then taken away");
  t = fresh();
  const when = new Date("2026-03-04T05:06:07Z");
  fs.utimesSync(path.join(t.acme, "Demurrer.pdf"), when, when);
  const cross = async () => { throw refuse("EXDEV"); };
  res = await moveFolderOnDisk(t.acme, t.filed, { rename: cross, pause: async () => {} });
  check("everything there, nothing left", [res, tree(t.filed), tree(t.dl)], [{ ok: true, moved: 3, left: false }, WHOLE, {}]);
  check("…the file's own date kept", fs.statSync(path.join(t.filed, "25STCV12345 ACME", "Demurrer.pdf")).mtime.toISOString(), when.toISOString());

  console.log("7. never into itself, nor where it already is");
  t = fresh();
  check("into itself", (await moveFolderOnDisk(t.acme, t.acme)).refused, "a folder cannot be moved into itself or a folder inside it");
  check("into a folder inside it", (await moveFolderOnDisk(t.acme, path.join(t.acme, "Text Files"))).refused, "a folder cannot be moved into itself or a folder inside it");
  check("where it already is", (await moveFolderOnDisk(t.acme, t.dl)).refused, "it is already in Downloads");
  check("a path that is none", (await moveFolderOnDisk("ACME", t.filed)).refused, "no place");
  check("…and left where it was", tree(t.dl), WHOLE);
} finally {
  fs.rmSync(top, { recursive: true, force: true });
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
