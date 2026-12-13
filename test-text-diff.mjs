// Node-runnable test for viewer/text-diff.js: Side by side's Compare — words
// not lines, a word hyphenated at a line's end, pleading paper's margin
// numbers and running footers left out, the patience split of long documents,
// and what a change carries for the list and the marks.
//
// Run: node test-text-diff.mjs   (from the repo root). Every name is invented.

import { wordKey, furniture, wordsOf, matchSequences, editsOf, compareDocuments } from "./viewer/text-diff.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
  }
}

/** A page of plain text with no geometry: one piece. */
const plain = (pn, raw) => ({ pn, raw, w: 0, h: 0, pieces: null });
/**
 * A letter page (612 by 792) from lines of text: each line a piece at the
 * body's left edge, `opts.numbered` putting a margin number before each as a
 * piece of its own, `opts.footer` a centred line in the bottom margin.
 */
function page(pn, lines, { numbered = false, footer = "", top = 80, pitch = 24 } = {}) {
  let raw = "";
  const pieces = [];
  const put = (text, x, y, w) => { pieces.push({ s: raw.length, e: raw.length + text.length, x, y, w, h: 12 }); raw += text + "\n"; };
  lines.forEach((line, i) => {
    const y = top + i * pitch;
    if (numbered) put(String(i + 1), 40, y, 12);
    if (line) put(line, 100, y, Math.min(440, line.length * 6));
  });
  if (footer) put(footer, 250, 750, footer.length * 6);
  return { pn, raw, w: 612, h: 792, pieces };
}
const texts = (r) => r.changes.map((c) => [c.kind, c.a.text, c.b.text]);

console.log("words");
check("quotes, dashes and ligatures compare plain", [wordKey("“"), wordKey("’"), wordKey("—"), wordKey("ﬁled")], ['"', "'", "-", "filed"]);
check("a hyphen inside a word is not compared", wordKey("well-known"), "wellknown");
check("words and punctuation are separate", wordsOf([plain(1, "Rule 3.1113(d), U.S. don’t § 437c")]).map((t) => t.key),
  ["Rule", "3.1113", "(", "d", ")", ",", "U.S", ".", "don't", "§", "437c"]);
check("a word hyphenated at the line end is whole", wordsOf([plain(1, "the judg-\nment is entered")]).map((t) => t.key), ["the", "judgment", "is", "entered"]);
check("…and compares equal to the hyphenated compound either way",
  [wordsOf([plain(1, "a well-\nknown rule")]).map((t) => t.key), wordsOf([plain(1, "a well-known rule")]).map((t) => t.key)],
  [["a", "wellknown", "rule"], ["a", "wellknown", "rule"]]);
check("a dash before a capital at the line end is left", wordsOf([plain(1, "granted -\nThe")]).map((t) => t.key), ["granted", "-", "The"]);
{
  // "Plain" and "tiff" in two fonts, the second standing where the first ends.
  const raw = "Plaintiff moves";
  const pg = { pn: 1, raw, w: 612, h: 792, pieces: [{ s: 0, e: 5, x: 100, y: 80, w: 30, h: 12 }, { s: 5, e: 15, x: 130, y: 80, w: 60, h: 12 }] };
  check("a word cut by a font change is one word", wordsOf([pg]).map((t) => [t.key, t.s, t.e]), [["Plaintiff", 0, 9], ["moves", 10, 15]]);
  // …but a margin number glued to the line in the text, standing apart, is not.
  const pg2 = { pn: 1, raw: "1The", w: 612, h: 792, pieces: [{ s: 0, e: 1, x: 40, y: 80, w: 8, h: 12 }, { s: 1, e: 4, x: 100, y: 80, w: 20, h: 12 }] };
  check("pieces standing apart are separate words", wordsOf([pg2]).map((t) => t.key), ["1", "The"]);
}

console.log("the diff");
const seq = (s) => s.split(" ");
check("equal sequences: no edits", editsOf(seq("a b c"), seq("a b c")), []);
check("an insertion", editsOf(seq("a b c"), seq("a b x c")), [{ a0: 2, a1: 2, b0: 2, b1: 3 }]);
check("a removal", editsOf(seq("a b x c"), seq("a b c")), [{ a0: 2, a1: 3, b0: 2, b1: 2 }]);
check("a replacement", editsOf(seq("a b c d"), seq("a x y d")), [{ a0: 1, a1: 3, b0: 1, b1: 3 }]);
check("from nothing, and to nothing", [editsOf([], seq("a b")), editsOf(seq("a b"), [])], [[{ a0: 0, a1: 0, b0: 0, b1: 2 }], [{ a0: 0, a1: 2, b0: 0, b1: 0 }]]);
{
  // Long enough that the exact solver is not asked for the whole: 3,000
  // words a side, common words repeated and a unique one every tenth.
  const base = [];
  for (let i = 0; i < 3000; i++) base.push(i % 10 === 0 ? `u${i}` : ["the", "court", "of", "and", "motion", "is", "to", "a", "in"][i % 9]);
  const b = base.slice();
  b.splice(2500, 3);                       // three words out
  b.splice(1205, 0, "hereby", "orders");   // two in
  b[40] = "Defendant";                     // one changed
  const t0 = Date.now();
  const edits = editsOf(base, b);
  check("three edits found across 3,000 words", edits, [
    { a0: 40, a1: 41, b0: 40, b1: 41 },
    { a0: 1205, a1: 1205, b0: 1205, b1: 1207 },
    { a0: 2500, a1: 2503, b0: 2502, b1: 2502 },
  ]);
  check("…quickly", Date.now() - t0 < 2000, true);
  const pairs = matchSequences(base, b);
  check("matched pairs rise and are equal", pairs.every(([i, j], k) => base[i] === b[j] && (k === 0 || (i > pairs[k - 1][0] && j > pairs[k - 1][1]))), true);
  // Two long documents with nothing in common: reported whole, at once.
  const x = Array.from({ length: 4000 }, (_, i) => `x${i % 7}`), y = Array.from({ length: 4000 }, (_, i) => `y${i % 5}`);
  const t1 = Date.now();
  check("nothing in common: one edit, the whole", editsOf(x, y), [{ a0: 0, a1: 4000, b0: 0, b1: 4000 }]);
  check("…quickly", Date.now() - t1 < 2000, true);
  // A block moved: the pairs still never cross, and every unmatched word is in an edit.
  const moved = [...base.slice(0, 500), ...base.slice(1000, 1500), ...base.slice(500, 1000), ...base.slice(1500)];
  const me = editsOf(base, moved);
  check("a moved block is removed in one place and added in the other", [me.length, me.reduce((n, e) => n + (e.a1 - e.a0), 0), me.reduce((n, e) => n + (e.b1 - e.b0), 0)], [2, 500, 500]);
}

console.log("two documents");
{
  const a = [plain(1, "The motion is GRANTED. Defendant shall file an\nanswer within 20 days."), plain(2, "IT IS SO ORDERED.")];
  const b = [plain(1, "The motion is GRANTED in part. Defendant shall\nfile an answer within 30 days. IT IS SO"), plain(2, "ORDERED.")];
  const r = compareDocuments(a, b);
  check("text that only moved to another line or page is no change", texts(r), [["added", "", "in part"], ["changed", "20", "30"]]);
  check("words out and in", [r.stats.removed, r.stats.added, r.stats.aWords, r.stats.bWords], [1, 3, 16, 18]);
  check("an addition marks only the right, and stands on the left where it falls",
    [r.changes[0].a.spans, r.changes[0].a.at, r.changes[0].b.spans, r.changes[0].a.page, r.changes[0].b.page],
    [[], { pn: 1, s: 21, e: 22 }, [{ pn: 1, s: 22, e: 29 }], 1, 1]);
  check("the words round a change", [r.changes[1].before, r.changes[1].after], ["Defendant shall file an answer within", "days. IT IS SO ORDERED"]);
  const same = compareDocuments(a, a);
  check("a document against itself: nothing", [same.changes, same.stats.removed, same.stats.added], [[], 0, 0]);
  check("capitals count", texts(compareDocuments([plain(1, "the Court finds")], [plain(1, "the court finds")])), [["changed", "Court", "court"]]);
  check("edits a word apart are one change", texts(compareDocuments([plain(1, "by the Court on its motion")], [plain(1, "by this court on its motion")])), [["changed", "the Court", "this court"]]);
  check("…with each edit marked by itself", compareDocuments([plain(1, "by the Court of Appeal on")], [plain(1, "by this Court of Appeals on")]).changes.map((c) => [c.a.spans, c.b.spans]),
    [[[{ pn: 1, s: 3, e: 6 }, { pn: 1, s: 16, e: 22 }], [{ pn: 1, s: 3, e: 7 }, { pn: 1, s: 17, e: 24 }]]]);
  check("a removal at the very end stands on the last word of the other side",
    compareDocuments([plain(1, "one two three")], [plain(1, "one two")]).changes.map((c) => [c.kind, c.a.text, c.b.at]), [["removed", "three", { pn: 1, s: 4, e: 7 }]]);
}

console.log("page furniture");
{
  const body = ["Plaintiff Corwin Ashdale moves for an order", "compelling further responses to the", "first set of special interrogatories.", "", "The motion is opposed by Defendant", "Wrenfield Supply, Inc. on the ground", "that the responses were complete.", "", "The Court has read the papers and", "rules as follows."];
  // The second version has a sentence put in near the top, so every line after
  // it stands beside a later margin number, and the last two lines go over to
  // the next page; its footer is the same footer.
  const longer = [body[0], body[1], body[2], "", "The motion was filed on notice.", ...body.slice(3)];
  const a = [page(1, body, { numbered: true, footer: "- 1 -" }), page(2, ["IT IS SO ORDERED."], { numbered: true, footer: "- 2 -" })];
  const b = [page(1, longer.slice(0, 10), { numbered: true, footer: "- 1 -" }), page(2, [...longer.slice(10), "IT IS SO ORDERED."], { numbered: true, footer: "- 2 -" })];
  // Fewer than eight numbers on a page are not a column: fill the margins.
  for (const pg of [...a, ...b]) {
    const have = pg.pieces.filter((pc) => pc.x === 40).length;
    for (let k = have; k < 12; k++) { pg.pieces.push({ s: pg.raw.length, e: pg.raw.length + String(k + 1).length, x: 40, y: 80 + k * 24, w: 12, h: 12 }); pg.raw += String(k + 1) + "\n"; }
    pg.pieces.sort((p, q) => p.y - q.y || p.x - q.x);
  }
  const skip = furniture(a);
  check("the margin numbers and the footer are furniture", skip.map((s) => [...s].map((i) => a[0].raw && null).length), [13, 13]);
  check("…and nothing else", [...skip[0]].every((i) => /^(\d{1,2}|- 1 -)$/.test(a[0].raw.slice(a[0].pieces[i].s, a[0].pieces[i].e))), true);
  const r = compareDocuments(a, b);
  check("only the sentence put in is a change", texts(r), [["added", "", "The motion was filed on notice."]]);
  check("the furniture left out is counted", [r.stats.aSkipped, r.stats.bSkipped], [26, 26]);
  const all = compareDocuments(a, b, { ignoreFurniture: false });
  check("with everything compared the numbers read as changes", all.changes.length > 3, true);
  // A footer that most pages repeat, digits aside, is furniture; a line in
  // the bottom margin that only one page has is text.
  const foot = (n, extra) => page(n, ["Text of page " + n + "."], { footer: extra || `Ashdale v. Wrenfield – Order – Page ${n}` });
  const docs = [foot(1), foot(2), foot(3, "A last line set low on the page")];
  check("a running footer is furniture; a low line of text is not", furniture(docs).map((s) => s.size), [1, 1, 0]);
  check("a lone page number is furniture on a one-page document", furniture([page(1, ["Only page."], { footer: "Page 1 of 1" })]).map((s) => s.size), [1]);
  check("a few figures at the left are not a numbered margin", furniture([page(1, ["12", "7", "Total"].map((t) => t))]).map((s) => s.size), [0]);
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
