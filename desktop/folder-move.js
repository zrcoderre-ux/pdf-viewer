"use strict";

// Moving a case folder on the disk, for Home's drag onto a folder (main.js,
// "pdfplus:move-folder"; pwa/app-web.js, moveCase). The owner (2026-12-14):
// "the moving issue is still not resolved. And I can manually move them with
// file explorer, so it is app specific". A page can only move a folder file by
// file through Chrome (viewer/case-move.js), and Chrome's move() refused files
// on his computer that File Explorer moved; so PDF+ moves the folder as File
// Explorer does, by renaming it, which on one drive is one step and moves
// everything or nothing.
//
// The page is never told a path and names none. It puts a marker file of a
// name made for this one move into the folder and into the target, and
// main.js finds the two places by those markers (folder-place.js). This file
// is the move between two paths so found. Plain node; test-folder-move.mjs.

const fsp = require("node:fs/promises");
const path = require("node:path");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Errors that pass on Windows (a scanner or the indexer holding a file a moment). */
const PASSING = new Set(["EPERM", "EBUSY", "EACCES", "ENOTEMPTY"]);
const RETRY_MS = [150, 600];

async function exists(p) { try { await fsp.lstat(p); return true; } catch { return false; } }

/** rename, asked again after each of RETRY_MS where the error may pass. */
async function renameSoon(from, to, { rename = fsp.rename, pause = wait } = {}) {
  for (let k = 0; ; k++) {
    try { await rename(from, to); return; }
    catch (e) {
      if (!PASSING.has(e && e.code) || k >= RETRY_MS.length) throw e;
      await pause(RETRY_MS[k]);
    }
  }
}

/** Every file under `dir`, as paths from it (["Text Files", "a.txt"]), and its folders, deepest last. */
async function listing(dir, at = []) {
  const files = [], dirs = [];
  for (const e of await fsp.readdir(path.join(dir, ...at), { withFileTypes: true })) {
    if (e.isDirectory()) {
      dirs.push([...at, e.name]);
      const sub = await listing(dir, [...at, e.name]);
      files.push(...sub.files); dirs.push(...sub.dirs);
    } else files.push([...at, e.name]);
  }
  return { files, dirs };
}

const inside = (child, parent) => {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/**
 * Move folder `src` into folder `target` (both absolute paths):
 *   { ok: true, moved: files or -1 (the folder went whole, uncounted), left }
 *   { ok: false, refused: why nothing moved }
 *   { ok: false, stayed: [paths in the folder], moved, code }  some files would not go
 * Where `target` has no folder of that name the folder is renamed there, one
 * step. Where it has one (a move stopped part-way left it) or the rename is
 * refused, each file is renamed across into it, never over a file already
 * there (refused before anything moves), and the emptied folder taken away.
 * Across drives a file is copied, with its times, and then removed.
 */
async function moveFolderOnDisk(src, target, { skip = [], rename = fsp.rename, pause = wait } = {}) {
  if (!path.isAbsolute(src) || !path.isAbsolute(target)) return { ok: false, refused: "no place" };
  if (inside(target, src)) return { ok: false, refused: "a folder cannot be moved into itself or a folder inside it" };
  const name = path.basename(src);
  const dest = path.join(target, name);
  if (path.resolve(path.dirname(src)) === path.resolve(target)) return { ok: false, refused: `it is already in ${path.basename(target)}` };
  const opts = { rename, pause };
  const skipped = new Set(skip);
  let whole = null;
  if (!(await exists(dest))) {
    try { await renameSoon(src, dest, opts); return { ok: true, moved: -1, left: false }; }
    catch (e) { whole = e; }   // file by file, which says which file it is
  }
  const { files, dirs } = await listing(src);
  const go = files.filter((f) => !(f.length === 1 && skipped.has(f[0])));
  for (const f of go) {
    if (await exists(path.join(dest, ...f))) return { ok: false, refused: `${path.basename(target)} already has ${name}/${f.join("/")}` };
  }
  await fsp.mkdir(dest, { recursive: true });
  for (const d of dirs) await fsp.mkdir(path.join(dest, ...d), { recursive: true });
  const stayed = [];
  let code = "";
  for (const f of go) {
    const from = path.join(src, ...f), to = path.join(dest, ...f);
    try {
      try { await renameSoon(from, to, opts); }
      catch (e) {
        if (!e || e.code !== "EXDEV") throw e;
        // Another drive: a copy with its times, then the original taken away.
        await fsp.copyFile(from, to, fsp.constants.COPYFILE_EXCL);
        try { const st = await fsp.stat(from); await fsp.utimes(to, st.atime, st.mtime); } catch { /* today's date */ }
        try { await fsp.unlink(from); } catch (e2) { await fsp.unlink(to).catch(() => {}); throw e2; }
      }
    } catch (e) { stayed.push(f.join("/")); code = code || (e && e.code) || "error"; }
  }
  if (stayed.length) return { ok: false, stayed, moved: go.length - stayed.length, code: code || (whole && whole.code) || "" };
  for (const s of skipped) await fsp.unlink(path.join(src, s)).catch(() => {});
  for (const d of [...dirs].sort((a, b) => b.length - a.length)) await fsp.rmdir(path.join(src, ...d)).catch(() => {});
  let left = false;
  try { await fsp.rmdir(src); } catch { left = true; }
  return { ok: true, moved: go.length, left };
}

module.exports = { moveFolderOnDisk, renameSoon, RETRY_MS };
