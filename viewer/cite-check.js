// cite-check.js — record cites that name an exhibit, a paragraph or a page the
// evidence does not have (text-reader.js, "CITED PAGES"; cited-pages.js).
//
// The owner (2026-12-13), of "Record-cite checker. Flag a brief's cite to
// 'Ex. 7' or '¶ 12' when that exhibit or paragraph doesn't exist in the
// evidence": "do the rest".
//
// Nothing here reads a document. `Cited Pages.json` (cited-pages.js) already
// lists every record cite PDF-Linker read in the folder's separate statements
// and briefs, and what it knows of every PDF: the exhibit covers, the page
// numbers each page prints, where its numbered paragraphs start and (since
// PDF-Linker wrote `paraLast`) the highest paragraph starting on each page.
// A cite is checked only where its SOURCE is known (the operator's match, or
// the one file or outline entry named for it, as PDF-Linker's `_xr_auto_range`
// finds it, of which `autoRange` is a port); a source nobody has found is the
// match list's business, not a finding. And a finding says what the source
// DOES have, so a cover or a number PDF-Linker could not read is seen for
// what it is. `sure` is false where that is the likelier story.

import { matchKeys, matchRange, locatorText, joinLabels } from "./cited-pages.js";

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const fold = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const stemOf = (name) => String(name).replace(/\.[^.\\/]*$/, "");
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const KIND_WORDS = {
  decl: /\bdeclaration\b|\bdecl\b|\bdec\b/,
  depo: /\bdeposition\b|\bdepo\b|\bdep\b|\btranscript\b/,
};
/** True where a file name or outline title names the source `key` (PDF-Linker's `_xr_title_names`). */
export function titleNames(title, key) {
  const parts = String(key).split("|");
  if (!has(KIND_WORDS, parts[0]) || parts.length < 2) return false;
  const folded = fold(title);
  if (!KIND_WORDS[parts[0]].test(folded)) return false;
  if (!new RegExp("\\b" + escRe(parts[1]) + "\\b").test(folded)) return false;
  const supp = parts[2] || "";
  const got = { supp: /\bsupp(?:l|lemental)?\b/.test(folded), reply: /\breply\b/.test(folded), further: /\bfurther\b/.test(folded) };
  if (supp) return !!got[supp];
  return !(got.supp || got.further);
}
/**
 * Where a declaration or a deposition stands, read off the folder alone:
 * { file, rng } or null unless exactly one place answers (PDF-Linker's
 * `_xr_auto_range`, less its bare-exhibit arm, which `check` asks itself).
 */
export function autoRange(key, files) {
  const numbering = String(key).startsWith("depo") ? "printed" : "auto";
  const named = Object.keys(files).filter((name) => titleNames(stemOf(name), key));
  if (named.length === 1) return { file: named[0], rng: { start: 0, end: files[named[0]].pages - 1, numbering } };
  if (named.length) return null;
  const spots = [];
  for (const [name, info] of Object.entries(files)) {
    const outline = info.outline || [];
    outline.forEach(([lvl, title, page], i) => {
      if (!titleNames(title, key)) return;
      let end = info.pages - 1;
      for (const [lvl2, , page2] of outline.slice(i + 1)) if (lvl2 <= lvl && page2 > page) { end = page2 - 1; break; }
      spots.push({ file: name, rng: { start: Math.max(0, page), end, numbering } });
    });
  }
  return spots.length === 1 ? spots[0] : null;
}

const identOrder = (a, b) => {
  const na = /^\d+$/.test(a), nb = /^\d+$/.test(b);
  if (na && nb) return Number(a) - Number(b);
  if (na !== nb) return na ? -1 : 1;
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
};
/** Numbers as a filing writes a list of them: "1–3, 44–46". */
export function runs(nums) {
  const sorted = [...new Set(nums)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    out.push(j > i ? `${sorted[i]}–${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return out.join(", ");
}
function coversIn(info, lo, hi) {
  const out = {};
  for (const [ident, pages] of Object.entries(info.exhibits || {})) {
    const here = pages.filter((p) => p >= lo && p <= hi);
    if (here.length) out[ident] = here;
  }
  return out;
}
const exhibitList = (idents) => (idents.length ? (idents.length === 1 ? "Ex. " : "Exs. ") + [...idents].sort(identOrder).join(", ") : "");
const sourceName = (c) => (c.key === "ex" ? "" : c.source || "");
const citeName = (c) => [sourceName(c), locatorText(c)].filter(Boolean).join(", ");

/**
 * The cites that name what the evidence does not have, one finding for each
 * missing thing: { id, kind ("exhibit", "para", "page"), name (the cite, as
 * "Marsh Decl., ¶ 12"), why (what was looked for and what is there), sure,
 * file (the source's PDF, or null), cites: [the store's cites that name it] },
 * the sure ones first, then in the order the cites stand.
 *
 * `cites` is the store's cites as the matches leave them (`withMatches`).
 */
export function check(store, matches, cites) {
  const files = store.files || {};
  const found = new Map();
  const add = (id, c, make) => {
    if (!found.has(id)) found.set(id, { id, ...make(), cites: [] });
    found.get(id).cites.push(c);
  };
  const anyCover = (but) => Object.entries(files).some(([name, info]) => name !== but && Object.keys(info.exhibits || {}).length > 0);
  const holdersOf = (ident, but) => Object.keys(files).filter((name) => name !== but && has(files[name].exhibits || {}, String(ident)));
  const everyIdent = (but) => [...new Set(Object.entries(files).filter(([name]) => name !== but).flatMap(([, info]) => Object.keys(info.exhibits || {})))];

  for (const c of cites || []) {
    // Where the source stands: the operator's match, else the folder's one answer.
    let where = null, exact = false;
    const key = matchKeys(c).find((k) => has(matches || {}, k));
    if (key) {
      where = matchRange(matches[key], files);
      if (!where) continue; // the match names a file the folder no longer holds
      exact = key.includes("#"); // the match IS the exhibit: it exists
    } else if (c.key === "ex") {
      if (c.exhibit == null) continue;
      const holders = holdersOf(c.exhibit, c.from);
      if (holders.length > 1) continue; // two files hold one: which is meant is not ours to say
      if (!holders.length) {
        const all = everyIdent(c.from);
        add("ex#" + c.exhibit, c, () => ({
          kind: "exhibit", name: `Ex. ${c.exhibit}`, file: null, sure: all.length > 0,
          why: all.length
            ? `No PDF in the folder has an Exhibit ${c.exhibit} cover sheet. The exhibits found: ${exhibitList(all)}.`
            : `No PDF in the folder has an Exhibit ${c.exhibit} cover sheet, and no exhibit cover was read in any of them.`,
        }));
        continue;
      }
      where = { file: holders[0], rng: { start: 0, end: files[holders[0]].pages - 1, numbering: "auto" } };
    } else {
      where = autoRange(c.key, files);
      if (!where || where.file === c.from) continue;
    }
    let { file } = where;
    let info = files[file];
    let lo = Math.max(0, Number(where.rng.start) || 0);
    let hi = Math.min(where.rng.end == null ? info.pages - 1 : Number(where.rng.end), info.pages - 1);
    if (lo > hi) continue;
    let isExhibit = exact || !!where.rng.exhibit;
    const cover = where.rng.cover !== false;

    // The exhibit: one cover in the source's pages, else (exhibits filed
    // apart) the one other file holding that cover, as PDF-Linker places it.
    if (c.exhibit != null && !isExhibit) {
      const here = coversIn(info, lo, hi);
      const mine = here[String(c.exhibit)] || [];
      if (mine.length > 1) continue;
      if (mine.length === 1) {
        let end = hi;
        for (const ps of Object.values(here)) for (const p of ps) if (p > mine[0] && p - 1 < end) end = p - 1;
        lo = mine[0]; hi = end; isExhibit = true;
      } else {
        const apart = c.key === "ex" ? [] : holdersOf(c.exhibit, c.from).filter((name) => name !== file);
        if (apart.length > 1) continue;
        if (apart.length === 1) {
          file = apart[0]; info = files[file];
          const got = coversIn(info, 0, info.pages - 1);
          const at = got[String(c.exhibit)];
          if (at.length !== 1) continue;
          let end = info.pages - 1;
          for (const ps of Object.values(got)) for (const p of ps) if (p > at[0] && p - 1 < end) end = p - 1;
          lo = at[0]; hi = end; isExhibit = true;
        } else {
          const src = sourceName(c);
          const mineList = Object.keys(here);
          const sure = mineList.length > 0 || anyCover(c.from);
          add(c.key + "#" + c.exhibit, c, () => ({
            kind: "exhibit", name: [src, `Ex. ${c.exhibit}`].filter(Boolean).join(", "), file, sure,
            why: `No Exhibit ${c.exhibit} cover sheet in ${file}${c.key === "ex" ? "" : ", or in any other PDF of the folder"}. `
              + (mineList.length ? `It has ${exhibitList(mineList)}.` : sure ? "No exhibit cover was read in it." : "No exhibit cover was read in any PDF of the folder."),
          }));
          continue;
        }
      }
    }
    if (c.kind === "exhibit") continue;

    if (c.kind === "para") {
      if (!Array.isArray(info.paraLast)) continue; // a list from before PDF-Linker wrote it
      // A declaration's own paragraphs end where its first exhibit starts.
      let end = hi;
      if (!isExhibit) for (const ps of Object.values(coversIn(info, lo + 1, hi))) for (const p of ps) if (p - 1 < end) end = p - 1;
      const lasts = info.paraLast.filter(([page]) => page >= lo && page <= end).map(([, num]) => num);
      if (!lasts.length) continue;
      const last = Math.max(...lasts);
      if (c.n <= last) continue;
      add([c.key, c.exhibit, "para", c.n].join("#"), c, () => ({
        kind: "para", name: citeName(c), file, sure: true,
        why: `The last numbered paragraph read in ${isExhibit ? "that exhibit" : file} is ¶ ${last}.`,
      }));
      continue;
    }

    if (c.kind !== "page" || c.to) continue;
    const numbering = where.rng.numbering || "auto";
    const printed = info.printed || [];
    const first = lo + (isExhibit && cover ? 1 : 0);
    const nums = [];
    let unread = 0, hits = 0;
    for (let p = lo; p <= Math.min(hi, printed.length - 1); p++) {
      const got = printed[p] || [];
      if (got.includes(c.n)) hits++;
      if (got.length) nums.push(...got); else if (p >= first) unread++;
    }
    if (hits) continue; // printed twice, or placed since: not a missing page
    const id = [c.key, c.exhibit, "page", c.n].join("#");
    const in_ = isExhibit ? "that exhibit" : file;
    if (numbering !== "count" && nums.length) {
      add(id, c, () => ({
        kind: "page", name: citeName(c), file, sure: unread === 0,
        why: `No page of ${in_} prints ${c.n}. It prints ${runs(nums)}${unread ? `, and ${unread} page${unread === 1 ? " prints" : "s print"} no number that was read` : ""}.`,
      }));
    } else if (numbering !== "printed") {
      const count = hi - first + 1;
      if (c.n <= count) continue;
      add(id, c, () => ({
        kind: "page", name: citeName(c), file, sure: true,
        why: `${isExhibit ? "That exhibit" : file} has ${count} page${count === 1 ? "" : "s"}${isExhibit && cover ? " after its cover sheet" : ""}.`,
      }));
    }
  }
  const list = [...found.values()];
  return list.filter((f) => f.sure).concat(list.filter((f) => !f.sure));
}

/** Who cites a finding: [{ from, fromPage, labels: "UMF 3, 7" }], a row for each citing document. */
export function citedBy(finding) {
  const by = new Map();
  for (const c of finding.cites) {
    if (!by.has(c.from)) by.set(c.from, { from: c.from, fromPage: c.fromPage, labels: [] });
    const e = by.get(c.from);
    if (c.label && !e.labels.includes(c.label)) e.labels.push(c.label);
  }
  return [...by.values()].map((e) => ({ from: e.from, fromPage: e.fromPage, labels: joinLabels(e.labels) }));
}
/** One cite's identity across two readings of the store (the Fact table marks a flagged cite by it). */
export const citeId = (c) => [c.from, c.fromPage, c.raw, c.key, c.exhibit, c.kind, c.n].join("\u0000");
/** { citeId: finding } for every cite a finding speaks for. */
export function findingByCite(findings) {
  const map = new Map();
  for (const f of findings) for (const c of f.cites) map.set(citeId(c), f);
  return map;
}
