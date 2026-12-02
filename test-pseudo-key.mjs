// Node-runnable tests for the pseudonym key reader (viewer/pseudo-key.js).
// Run: node test-pseudo-key.mjs
//
// The rules are DeAnonymize.bas's and the Claude extension's; the checks here
// are the ones a wrong reading would silently break: columns by header name,
// keeps dropped, the pinned tab out of the reversal, an ambiguous fake retired,
// case mirrored, possessives carried, and the forward direction a save uses.

import {
  parseKey, compile, translate, translateRuns, compileForward, forwardRuns,
  compileReals, compileFakes, findReals, mirrorCase, caseShape, applyCase, isKeyFileName, keySignature, sameCaseKey,
  compileTypeahead, endingReal, swapsOnSpace, findRealSpans, findRealSpansFrom, foldGaps, buildMatcher, buildFindMatcher,
  wordFakesOf, isWordFake, keyCellKind, contactValue, boundRows, compilePinnedFakes, capOnlyReal, streetWord,
  nameWordPairs, nameWordsForward, nameWordsBack, nameWordClashes,
} from "./viewer/pseudo-key.js";
import { findRealsInPlain, fakeFor } from "./viewer/textdoc.js";

let fails = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) {
    console.log(`        got : ${JSON.stringify(got)}`);
    console.log(`        want: ${JSON.stringify(want)}`);
    fails++;
  }
}

const HEADERS = ["Category", "Real Value", "Replacement", "Context", "Status", "Source", "Occurrences"];
const sheet = (name, rows) => ({ name, rows: [HEADERS].concat(rows) });
const keyOf = (rows, extra) => parseKey([sheet("Pseudonym Key", rows)].concat(extra || []), "pseudonym_key.xlsx");

console.log("parseKey");
const key = keyOf([
  ["person", "Helen Rasho", "Ingrid Strangeways", "…", "", "spreadsheet", 12],
  ["person-token", "Rasho", "Strangeways", "…", "", "spreadsheet", 30],
  ["entity", "Cal", "no", "", "", "", 0],
  ["entity", "Labor", "never", "", "", "", 0],
  ["entity", "Alder Law, P.C.", "[Law]", "", "", "", 0],
  ["person-token", "Ardeshirpour- Zartoshti", "Sedgwick-Linford", "", "alt spelling", "spreadsheet", 1],
  ["person-token", "Ardeshirpour-Zartoshti", "Sedgwick-Linford", "", "", "spreadsheet", 4],
  ["person", "Angela White", "Marlow Kestrel", "", "", "prescan", 2],
  ["person", "Angie White", "Marlow Kestrel", "", "", "prescan", 1],
]);
// "[Law]" on "Alder Law, P.C." keeps only PART of the value — PDF-Linker fakes
// "Alder" around it (`_pn_bracket_keep`) — so it is no keep of the whole and
// the row stays, marked, as an instruction (see "control words" below).
check("keeps dropped, counted", [key.dropped.keeps, key.dropped.controls], [2, 1]);
check("pairs: the alt row does not own, the ambiguous fake is retired", key.pairs.map((p) => p.fake + ">" + p.real).sort(),
  ["Ingrid Strangeways>Helen Rasho", "Sedgwick-Linford>Ardeshirpour-Zartoshti", "Strangeways>Rasho"]);
check("ambiguous count", key.dropped.ambiguous, 1);
check("hint is the most-used applied real", key.hint, "Rasho");
check("sheet named", key.sheet, "Pseudonym Key");
check("warn carries every real, alt spellings included", key.warn.length, 7);

const colOrder = parseKey([{ name: "Key", rows: [["Replacement", "Real Value"], ["Strangeways", "Rasho"]] }]);
check("columns by header name, any order", colOrder.pairs, [{ fake: "Strangeways", real: "Rasho" }]);

const pinned = parseKey([
  sheet("Pseudonym Key", [["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 3]]),
  sheet("Pinned (never in text)", [["person", "John Doe", "Yorke Deverell", "", "", "", 0], ["person", "Helen Rasho", "Other Fake", "", "", "", 0]]),
]);
check("pinned rows reverse nothing", pinned.pairs, [{ fake: "Ingrid Strangeways", real: "Helen Rasho" }]);
check("pinned rows still forward-map, and the applied fake wins", pinned.warn.map((w) => w.real + ">" + w.fake), ["Helen Rasho>Ingrid Strangeways", "John Doe>Yorke Deverell"]);
// The stand-ins Word's macro cannot turn back: the pinned sheet's, less an
// OCR fix's (its Replacement is the text's own reading) and one the applied
// sheet reverses too.
{
  const pk = parseKey([
    sheet("Pseudonym Key", [["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 3]]),
    sheet("Pinned (never in text)", [["person", "John Doe", "Yorke Deverell", "", "", "", 0], ["ocr-fix", "Rasbo", "Rasho", "", "", "ocr-fix", 0], ["person", "Helen R.", "Ingrid Strangeways", "", "", "", 0]]),
  ]);
  const pf = compilePinnedFakes(pk);
  check("compilePinnedFakes: the pinned stand-in, not an OCR fix's reading nor one the applied sheet reverses",
    [...pf.map.entries()], [["yorke deverell", "John Doe"]]);
  pf.rx.lastIndex = 0;
  check("…matched where it stands", pf.rx.test("Signed by Yorke Deverell today."), true);
  check("…and none without a pinned sheet", compilePinnedFakes(keyOf([["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 3]])), null);
}

const poss = keyOf([["person", "Zachary's", "John's", "", "", "", 1]]);
check("a possessive row derives its bare form", poss.pairs.map((p) => p.fake + ">" + p.real).sort(), ["John's>Zachary's", "John>Zachary"]);

console.log("translate");
const c = compile(key);
check("longest first, case mirrored", translate(c, "INGRID STRANGEWAYS sued. Strangeways lost; ingrid strangeways.").text,
  "HELEN RASHO sued. Rasho lost; helen rasho.");
check("possessive carried", translate(c, "Strangeways's brief and STRANGEWAYS'S reply").text, "Rasho's brief and RASHO'S reply");
check("whole words only", translate(c, "Strangewaysx").text, "Strangewaysx");
check("a name wrapped over a gutter line still matches", translate(c, "Ingrid\n 3  Strangeways").count, 1);
check("a space run matches too", translate(c, "Ingrid   Strangeways").text, "Helen Rasho");
check("runs", translateRuns(c, "Dear Strangeways, hi"), [{ t: "text", s: "Dear " }, { t: "swap", from: "Strangeways", to: "Rasho" }, { t: "text", s: ", hi" }]);
check("no key: one text run", translateRuns(compile(null), "abc"), [{ t: "text", s: "abc" }]);
check("a value in both cases is left as stored", mirrorCase("McDonald", "Cross River Bank, LLC"), "Cross River Bank, LLC");
check("caseShape", ["ABC", "abc", "Abc Def", "McD"].map(caseShape), ["upper", "lower", "title", "title"]);

// The casing rules of the extension's src/pseudo.js (#331–#334): the key's
// caption spelling of a real value never lands in a sentence in capitals.
console.log("case: the fake's case, never the key's caps");
check("text with capitals of its own is ordinary text",
  ["McDonald", "Cross River Bank, LLC", "Bank of Zenith", "McALLISTER", "JOHN MacDONALD", "JOHN DOE's", "ÉMILE", "Émile"].map(caseShape),
  ["title", "title", "title", "upper", "upper", "upper", "upper", "title"]);
check("titling keeps small words small and leaves a value in both cases alone",
  ["BANK OF AMERICA", "THE BANK OF NEW YORK", "smith and jones", "MCCARTHY", "MACK", "Bank of America", "Ludwig van Beethoven"].map((v) => applyCase("title", v)),
  ["Bank of America", "The Bank of New York", "Smith and Jones", "McCarthy", "Mack", "Bank of America", "Ludwig van Beethoven"]);
check("a caption's spelling with a small letter in it is still a shout",
  ["CHRISTOPHER McALLISTER", "JOHN MacDONALD", "JANE DeMARCO", "JOHN SMITH, Jr.", "JOHN SMITH, an individual", "ACME HOLDINGS OF CALIFORNIA, Inc.", "IBM Credit Corp", "NASA Ames"].map((v) => applyCase("title", v)),
  ["Christopher McAllister", "John MacDonald", "Jane DeMarco", "John Smith, Jr.", "John Smith, an individual", "Acme Holdings of California, Inc.", "IBM Credit Corp", "NASA Ames"]);
check("suffixes, O' names and accented letters",
  ["JOHN SMITH III", "HENRY FORD VIII", "MARY O'BRIEN", "MARY O’BRIEN", "D'ANGELO SMITH'S", "JOSÉ GARCÍA", "ÉMILE ZOLA", "ZACHARY CODERRE's"].map((v) => applyCase("title", v)),
  ["John Smith III", "Henry Ford VIII", "Mary O'Brien", "Mary O’Brien", "D'Angelo Smith's", "José García", "Émile Zola", "Zachary Coderre's"]);
{
  const cc = compile({ pairs: [
    { real: "ZACHARY CODERRE", fake: "Quenby McAllister" },
    { real: "CROSS RIVER BANK, LLC", fake: "Zenith Holdings, LLC" },
    { real: "BANK OF AMERICA", fake: "Bank of Calderon" },
    { real: "MCDONALD", fake: "DeVane" },
    { real: "CHRISTOPHER McALLISTER", fake: "Cardington Claverhouse" },
    { real: "JANE DeMARCO, an individual", fake: "Brimley Claverhouse" },
  ] });
  check("a fake with capitals of its own still reads as prose",
    ["Quenby McAllister moved.", "Zenith Holdings, LLC answered.", "Bank of Calderon paid.", "DeVane's motion"].map((t) => translate(cc, t).text),
    ["Zachary Coderre moved.", "Cross River Bank, LLC answered.", "Bank of America paid.", "McDonald's motion"]);
  check("…while the fake's shout and its quiet carry across",
    ["QUENBY McALLISTER, Plaintiff,", "bank of calderon"].map((t) => translate(cc, t).text),
    ["ZACHARY CODERRE, Plaintiff,", "bank of america"]);
  check("a shouted real with a small letter, in a sentence",
    translate(cc, "Plaintiffs Cardington Claverhouse and Brimley Claverhouse (Plaintiffs) filed this action.").text,
    "Plaintiffs Christopher McAllister and Jane DeMarco, an individual (Plaintiffs) filed this action.");
  check("…and in a caption", translate(cc, "CARDINGTON CLAVERHOUSE, Plaintiff").text, "CHRISTOPHER MCALLISTER, Plaintiff");
  check("…and wrapped down a column over a gutter number", translate(cc, "Cardington\n 3  Claverhouse").text, "Christopher\n 3  McAllister");
}
{
  const cp = compile({ pairs: [{ real: "ZACHARY CODERRE's", fake: "John Doe's" }, { real: "ZACHARY CODERRE", fake: "John Doe" }] });
  check("a possessive row is cased from the fake, its 's the text's own",
    ["John Doe's motion", "John Doe’s motion", "JOHN DOE'S MOTION", "JOHN DOE's motion", "john doe's"].map((t) => translate(cp, t).text),
    ["Zachary Coderre's motion", "Zachary Coderre’s motion", "ZACHARY CODERRE'S MOTION", "ZACHARY CODERRE'S motion", "zachary coderre's"]);
}
{
  // An acronym's capitals are its spelling, not a shout: PDF-Linker writes its
  // fake in capitals too, and "TRUENORTH's" in prose came back "ABC'S".
  const ca = compile({ pairs: [{ real: "ABC", fake: "TRUENORTH" }] });
  check("an acronym's 's stays as typed; a caption's shouted 's stays shouted",
    ["TRUENORTH's motion", "TRUENORTH’s motion", "TRUENORTH'S MOTION"].map((t) => translate(ca, t).text),
    ["ABC's motion", "ABC’s motion", "ABC'S MOTION"]);
  const fa = compileForward(keyOf([["business", "ABC", "TRUENORTH", "", "replaced", "spreadsheet", 1]]));
  check("…and the other way, through the forward lookup",
    ["ABC's", "ABC'S"].map((t) => fakeFor(fa, t)), ["TRUENORTH's", "TRUENORTH'S"]);
  const cn = compile({ pairs: [{ real: "Zachary Coderre", fake: "John Doe" }] });
  check("…while a name the key spells in prose case still reads as shouted",
    translate(cn, "JOHN DOE's motion").text, "ZACHARY CODERRE'S motion");
}
{
  const cs = compile({ pairs: [{ real: "U.S.A., INC.", fake: "SILVERGATE., INC." }, { real: "CROSS RIVER BANK, LLC", fake: "Zenith Bank, Llc" }] });
  check("a word the fake shares with the real is spelled the way the fake spells it",
    ["SILVERGATE., Inc. moved.", "Silvergate., Inc.'s motion", "SILVERGATE., INC.", "silvergate., inc.", "Zenith Bank, Llc"].map((t) => translate(cs, t).text),
    ["U.S.A., Inc. moved.", "U.S.A., Inc.'s motion", "U.S.A., INC.", "u.s.a., inc.", "Cross River Bank, Llc"]);
  check("…and the typed-name prompt reads it the other way", mirrorCase("U.S.A., Inc.", "SILVERGATE., INC."), "Silvergate., Inc.");
}

// A Markdown file — My-Macros' export of a Word draft — writes a name among
// marks claude.ai renders away and the reader shows as written.
console.log("markdown: a name among Markdown's marks");
{
  const cm = compile({ pairs: [
    { real: "Helen Rasho", fake: "Ingrid Strangeways" },
    { real: "Rasho", fake: "Strangeways" },
    { real: "Pat O'Neil", fake: "Quinn O'Dell" },
    { real: "helen@x.com", fake: "ingrid_s@mail.org" },
    { real: "OPAL DOVE, an individual", fake: "QUARRY FINCH, an individual" },
  ] });
  const tr = (t) => translate(cm, t).text;
  check("emphasis opening or closing inside a name, its marks where they stood",
    ["*Ingrid* Strangeways moved.", "**Ingrid Strangeways** moved.", "_Ingrid Strangeways_ moved.", "*Strangeways*'s brief"].map(tr),
    ["*Helen* Rasho moved.", "**Helen Rasho** moved.", "_Helen Rasho_ moved.", "*Rasho*'s brief"]);
  check("a caption's bold name with the rest of its row outside the bold", tr("**QUARRY FINCH**, an individual"), "**Opal Dove, an individual**");
  check("a tracked change inside a name", ["Ingrid{++ ++}Strangeways", "Ingrid {--Smith--}Strangeways"].map(tr),
    ["Helen{++ ++}Rasho", "Helen {--Smith--}Rasho"]);
  check("an escaped character in a value", tr("write ingrid\\_s@mail.org"), "write helen@x.com");
  check("a name a struck line wraps, its strike marks where they stood (textdoc.js strikeRuns)",
    tr("~~paid by Ingrid~~\n~~Strangeways on Friday~~"), "~~paid by Helen~~\n~~Rasho on Friday~~");
  check("…and inside one line's strike", tr("~~Ingrid Strangeways paid~~"), "~~Helen Rasho paid~~");
  check("either quote mark, written the way the text writes it", ["Quinn O’Dell said", "Quinn O'Dell said"].map(tr), ["Pat O’Neil said", "Pat O'Neil said"]);
  check("an underscore joining words still makes one word; an escaped asterisk is an asterisk",
    ["Strangeways_Decl.pdf", "x_Strangeways", "\\*Strangeways\\* stays"].map(tr), ["Strangeways_Decl.pdf", "x_Strangeways", "\\*Rasho\\* stays"]);
  const src = "The *Ingrid* Strangeways motion; **QUARRY FINCH**, an individual; Quinn O’Dell{++ ++}said; ~~Ingrid~~\n~~Strangeways~~ paid.";
  check("the runs give the file back byte for byte",
    translateRuns(cm, src).map((r) => (r.t === "text" ? r.s : r.from)).join(""), src);
  const fw = compileForward({ warn: [{ real: "Helen Rasho", fake: "Ingrid Strangeways" }, { real: "Pat O'Neil", fake: "Quinn O'Dell" }] });
  check("a save fakes a real name standing among the marks",
    forwardRuns(fw, "*Helen* Rasho and Pat O’Neil").filter((r) => r.t === "swap").map((r) => r.from + ">" + r.to),
    ["Helen>Ingrid", "Rasho>Strangeways", "Pat O’Neil>Quinn O’Dell"]);
  check("…and the leak reading sees it", findReals(compileReals({ warn: [{ real: "Helen Rasho", fake: "Ingrid Strangeways" }] }), "**Helen** Rasho").map((w) => w.real), ["Helen Rasho"]);
}

console.log("forward");
const f = compileForward(key);
check("real → fake for a save", forwardRuns(f, "Plaintiff HELEN RASHO and Rasho's counsel"),
  [{ t: "text", s: "Plaintiff " }, { t: "swap", from: "HELEN RASHO", to: "INGRID STRANGEWAYS" }, { t: "text", s: " and " }, { t: "swap", from: "Rasho's", to: "Strangeways's" }, { t: "text", s: " counsel" }]);
check("the alt spelling forwards too", forwardRuns(f, "Ardeshirpour- Zartoshti")[0].to, "Sedgwick-Linford");
check("the kept value is not a real to forward", forwardRuns(f, "Cal Labor").length, 1);
check("findReals distinct, first seen", findReals(compileReals(key), "Rasho, Rasho, Helen Rasho").map((w) => w.real), ["Rasho", "Helen Rasho"]);

// The other side of the same question: which PSEUDONYMS stand in a text. A
// keep on a value the run faked is work only a run can undo, and this is what
// says whether it did.
console.log("compileFakes: which pseudonyms stand");
{
  const rx = compileFakes(key);
  check("the fakes standing, distinct and first seen",
    findReals(rx, "Strangeways wrote; Ingrid Strangeways signed; Strangeways filed.").map((w) => w.fake),
    ["Strangeways", "Ingrid Strangeways"]);
  check("a possessive is the same pseudonym",
    findReals(rx, "Strangeways' declaration").map((w) => w.fake), ["Strangeways"]);
  check("wrapped at the margin, gutter number and all, it is still standing",
    findReals(rx, "Ingrid\n 9  Strangeways").map((w) => w.fake), ["Ingrid Strangeways"]);
  check("a text with no pseudonym in it", findReals(rx, "the moving papers say nothing").length, 0);
  check("the real name standing in the clear is not a pseudonym standing",
    findReals(rx, "Helen Rasho appeared").length, 0);
  check("no key, nothing to match", findReals(compileFakes(null), "anything").length, 0);
}

console.log("identity");
check("file name", [isKeyFileName("pseudonym_key.xlsx"), isKeyFileName("pseudonym key (2).xlsx"), isKeyFileName("x.xlsx")], [true, true, false]);
check("signature is order-free", keySignature(key) === keySignature({ pairs: key.pairs.slice().reverse() }), true);
const grown = keyOf([
  ["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 12],
  ["person-token", "Rasho", "Strangeways", "", "", "", 30],
  ["person-token", "Ardeshirpour-Zartoshti", "Sedgwick-Linford", "", "", "", 4],
  ["person", "New Party", "Fresh Fake", "", "", "", 1],
]);
check("a re-run's key is the same case", sameCaseKey(key, grown), true);
check("another case is not", sameCaseKey(key, keyOf([["person", "A B", "C D", "", "", "", 1]])), false);

// ---- the as-you-type prompt --------------------------------------------------
console.log("typeahead");
{
  const ahead = compileTypeahead(key);
  check("longest real first", ahead[0].real.length >= ahead[ahead.length - 1].real.length, true);
  const whole = endingReal(ahead, "Plaintiff Helen Rasho");
  check("the name just typed is offered, with its fake", whole && [whole.real, whole.fake, whole.matched, whole.partial], ["Helen Rasho", "Ingrid Strangeways", "Helen Rasho", false]);
  const two = compileTypeahead(keyOf([["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 2], ["person-token", "Helen", "Ingrid", "", "", "", 2]]));
  const first = endingReal(two, "Plaintiff Helen");
  check("a real that opens a longer one is partial", first && [first.real, first.partial], ["Helen", true]);
  check("…and the longer one, once finished, is whole", (endingReal(two, "Plaintiff Helen Rasho") || {}).partial, false);
  check("space swaps a whole name and not a partial", [swapsOnSpace(whole), swapsOnSpace(first), swapsOnSpace(null)], [true, false, false]);
  const kept = compileTypeahead(keyOf([["person-token", "Helen", "Ingrid", "", "", "", 2]]), ["Helen Rasho"]);
  check("a real that opens a KEPT value is partial too", (endingReal(kept, "Helen") || {}).partial, true);
  {
    // The openings are read off the values themselves rather than by scanning
    // them all per real, so what counts as an opening is pinned: a word edge
    // inside a LONGER value, and nothing else.
    const edges = compileTypeahead(keyOf([
      ["person-token", "Helen", "Ingrid", "", "", "", 2],       // opens "Helen Rasho"
      ["person-token", "Helena", "Ingrida", "", "", "", 2],     // does NOT: "helena rasho" is another name
      ["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 2],
      ["entity", "Cross-River", "Alder-Vale", "", "", "", 2],   // a non-word edge that is not a space
      ["entity", "Cross-River Bank", "Alder-Vale Trust", "", "", "", 2],
    ]));
    const partial = Object.fromEntries(edges.map((w) => [w.real, w.partial]));
    check("openings: a word edge inside a longer value, and nothing else",
      [partial["Helen"], partial["Helena"], partial["Helen Rasho"], partial["Cross-River"], partial["Cross-River Bank"]],
      [true, false, false, true, false]);
  }
  check("a possessive rides the swap", (endingReal(ahead, "and Rasho's") || {}).fake, "Strangeways's");
  check("nothing at the end, nothing offered", endingReal(ahead, "Plaintiff Helen Rasho alleges"), null);
  check("inside a longer word, nothing", endingReal(ahead, "Rashomon Rasho, and Grasho"), null);
  check("the match is case-insensitive and reports what was typed", (endingReal(ahead, "HELEN RASHO") || {}).matched, "HELEN RASHO");
}

// ---- a name wrapped across numbered lines ----------------------------------
console.log("across lines");
{
  const c = compile(key), f = compileForward(key), r = compileReals(key);
  const wrapped = " 8  Plaintiff Ingrid\n 9  Strangeways moved.";
  const runs = translateRuns(c, wrapped);
  check("a fake wrapped over a gutter number is one name, shown as two pieces", runs.filter((x) => x.t === "swap").map((x) => x.from + ">" + x.to), ["Ingrid>Helen", "Strangeways>Rasho"]);
  check("the gutter number stays in the text between the pieces", runs.map((x) => x.t === "text" ? x.s : "*"), [" 8  Plaintiff ", "*", "\n 9  ", "*", " moved."]);
  check("each piece knows the whole", runs.filter((x) => x.t === "swap").map((x) => [x.whole.from, x.whole.to, x.piece, x.pieces]), [["Ingrid\n 9  Strangeways", "Helen Rasho", 0, 2], ["Ingrid\n 9  Strangeways", "Helen Rasho", 1, 2]]);
  check("a blank numbered line between the halves is crossed too", translateRuns(c, "Ingrid\n 9\n10  Strangeways").filter((x) => x.t === "swap").map((x) => x.to), ["Helen", "Rasho"]);
  check("a real wrapped the same way is written as its fake, line by line, the number kept", forwardRuns(f, "Helen\n 5  Rasho appeared").map((x) => x.t === "swap" ? x.to : x.s).join(""), "Ingrid\n 5  Strangeways appeared");
  check("case is read across the gap", translateRuns(c, "INGRID\n 9  STRANGEWAYS").filter((x) => x.t === "swap").map((x) => x.to), ["HELEN", "RASHO"]);
  const three = compileForward(keyOf([["entity", "Cross River Bank", "Thornfield", "", "", "", 1]]));
  check("word counts that differ: the whole replacement on the first line, nothing on the next", forwardRuns(three, "at Cross River\n 9  Bank today").map((x) => x.t === "swap" ? "[" + x.to + "]" : x.s).join(""), "at [Thornfield]\n 9  [] today");
  check("a number inside prose is not a gutter: no gap there, only the surname token", translateRuns(c, "Ingrid 9 Strangeways").filter((x) => x.t === "swap").map((x) => x.from), ["Strangeways"]);
  check("a wrapped real is found with its span", findRealSpans(r, "x Helen\n 5  Rasho y").map((x) => [x.start, x.end, x.real]), [[2, 17, "Helen Rasho"]]);
  check("foldGaps reads the gap as a space", foldGaps("Helen\n 5  Rasho"), "Helen Rasho");
}

// ---- a name wrapped inside a column ---------------------------------------------
//
// A caption's left-hand column wraps a name with the other column between its
// halves: "…; and QUARRY     )  Case No.", then "OPALRIDGE DOVEWOOD CASCADIA,"
// under it. The gap reading could not cross the ")" and the case number, so
// the name stood in its fake.
console.log("\ninside a column");
{
  const k = keyOf([
    ["person", "Jonathan Avery Smith Walker", "Quarry Opalridge Dovewood Cascadia", "", "", "", 5],
    ["person-token", "Walker", "Cascadia", "", "", "", 9],
    ["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 12],
  ]);
  const c = compile(k);
  const show = (t) => translateRuns(c, t).map((x) => x.t === "swap" ? "[" + x.from + ">" + x.to + "]" : x.s).join("");
  const swaps = (t) => translateRuns(c, t).filter((x) => x.t === "swap").map((x) => x.from + ">" + x.to + (x.whole ? " " + x.piece + "/" + x.pieces : ""));
  const L = (n, a, b) => String(n).padStart(2) + "  " + a.padEnd(50) + b;
  const caption = [
    L(10, "INGRID STRANGEWAYS, an individual; and QUARRY", ")  Case No.: 25STCV59720"),
    L(11, "OPALRIDGE DOVEWOOD CASCADIA, an", ")"),
    L(12, "individual,", ")  COMPLAINT FOR:"),
  ].join("\n");
  check("a caption's ')' column between the halves: one name, a piece per line",
    swaps(caption), ["INGRID STRANGEWAYS>HELEN RASHO", "QUARRY>JONATHAN 0/2", "OPALRIDGE DOVEWOOD CASCADIA>AVERY SMITH WALKER 1/2"]);
  check("…the other column, the line break and the number stay as they stand",
    translateRuns(c, caption).map((x) => x.t === "swap" ? x.from : x.s).join(""), caption);
  check("…the whole name rides on each piece",
    translateRuns(c, caption).filter((x) => x.whole).map((x) => foldGaps(x.whole.from)), ["QUARRY OPALRIDGE DOVEWOOD CASCADIA", "QUARRY OPALRIDGE DOVEWOOD CASCADIA"]);
  check("…counted once", translate(c, caption).count, 2);
  check("a box's bar between the halves",
    swaps(" 4  Plaintiff Quarry            │ Case No.\n 5  Opalridge Dovewood Cascadia,  │"), ["Quarry>Jonathan 0/2", "Opalridge Dovewood Cascadia>Avery Smith Walker 1/2"]);
  check("a wide blank before the other column",
    swaps(" 4  Plaintiff Quarry                Case No. 1\n 5  Opalridge Dovewood Cascadia,"), ["Quarry>Jonathan 0/2", "Opalridge Dovewood Cascadia>Avery Smith Walker 1/2"]);
  check("a name wrapped in the RIGHT-hand column, its rest under it there",
    swaps(L(4, "INGRID STRANGEWAYS,", ")  Plaintiff QUARRY") + "\n" + L(5, "", ")  OPALRIDGE DOVEWOOD CASCADIA")),
    ["INGRID STRANGEWAYS>HELEN RASHO", "QUARRY>JONATHAN 0/2", "OPALRIDGE DOVEWOOD CASCADIA>AVERY SMITH WALKER 1/2"]);
  const two = L(4, "the left column runs to Quarry", "Ingrid Strangeways said") + "\n" + L(5, "Opalridge Dovewood Cascadia went", "so on the right");
  check("the other column's name between the pieces is swapped where it stands",
    show(two), two.replace("Quarry", "[Quarry>Jonathan]").replace("Ingrid Strangeways", "[Ingrid Strangeways>Helen Rasho]").replace("Opalridge Dovewood Cascadia", "[Opalridge Dovewood Cascadia>Avery Smith Walker]"));
  const J = (n, a, b) => String(n).padStart(2) + "  " + a.padEnd(36) + "  " + b;
  check("a page in two columns two spaces apart, the lines beside it starting there too",
    swaps([J(4, "the left column ends on a Quarry", "the right column"), J(5, "Opalridge Dovewood Cascadia went on", "runs down here"), J(6, "and the left column goes on", "and so on")].join("\n")),
    ["Quarry>Jonathan 0/2", "Opalridge Dovewood Cascadia>Avery Smith Walker 1/2"]);
  check("two spaces after a full stop are no column: only the surname token",
    swaps(" 4  He sued Quarry  and others\n 5  Opalridge Dovewood Cascadia said."), ["Cascadia>Walker"]);
  // The case number's side is empty on the first half's line: only the ")"
  // stands there. The line is still a column — the ")" is between the name
  // and the line under it.
  check("only the ')' beside the first half: still a column",
    swaps([L(10, "INGRID STRANGEWAYS, an individual; and QUARRY", ")"), L(11, "OPALRIDGE DOVEWOOD CASCADIA, an", ")  Case No.: 25STCV59720")].join("\n")),
    ["INGRID STRANGEWAYS>HELEN RASHO", "QUARRY>JONATHAN 0/2", "OPALRIDGE DOVEWOOD CASCADIA>AVERY SMITH WALKER 1/2"]);
  check("…a box's bar the same", swaps(" 4  and Quarry                     │\n 5  Opalridge Dovewood Cascadia,   │ Case No."),
    ["Quarry>Jonathan 0/2", "Opalridge Dovewood Cascadia>Avery Smith Walker 1/2"]);
  check("down three lines of a column",
    swaps([L(10, "QUARRY", ")  Case"), L(11, "OPALRIDGE DOVEWOOD", ")  No."), L(12, "CASCADIA, an", ")  1")].join("\n")),
    ["QUARRY>JONATHAN 0/3", "OPALRIDGE DOVEWOOD>AVERY SMITH 1/3", "CASCADIA>WALKER 2/3"]);
  check("a blank numbered line between the halves is passed over",
    swaps([L(10, "and QUARRY", ")  Case"), "11", L(12, "OPALRIDGE DOVEWOOD CASCADIA", ")")].join("\n")),
    ["QUARRY>JONATHAN 0/2", "OPALRIDGE DOVEWOOD CASCADIA>AVERY SMITH WALKER 1/2"]);
  check("the rest indented past the column's start is not its rest",
    swaps([L(10, "and QUARRY", ")  Case"), L(11, "        OPALRIDGE DOVEWOOD CASCADIA", ")")].join("\n")), ["CASCADIA>WALKER"]);
  check("the rest in the other column is not its rest",
    swaps([L(10, "and QUARRY", ")  Case"), L(11, "", ")  OPALRIDGE DOVEWOOD CASCADIA")].join("\n")), ["CASCADIA>WALKER"]);
  check("the plain wrap is read as it always was",
    translateRuns(c, " 8  Plaintiff Ingrid\n 9  Strangeways moved.").map((x) => x.t === "text" ? x.s : "*"), [" 8  Plaintiff ", "*", "\n 9  ", "*", " moved."]);
  check("a forward pass not asked to is not read in columns",
    forwardRuns(compileForward(k), L(10, "and Jonathan", ")  Case") + "\n" + L(11, "Avery Smith Walker, an", ")")).filter((x) => x.t === "swap").map((x) => x.to), ["Cascadia"]);
  // A name swapped earlier on a line moves everything after it on that line,
  // the ")" with it: the column the ")" draws is followed by the mark, not by
  // where the mark happens to stand.
  check("the column a ')' draws is followed by the ')', wherever a swap has moved it",
    swaps(" 4  INGRID STRANGEWAYS, an individual,   )  Plaintiff QUARRY\n 5  and others,                 )  OPALRIDGE DOVEWOOD CASCADIA"),
    ["INGRID STRANGEWAYS>HELEN RASHO", "QUARRY>JONATHAN 0/2", "OPALRIDGE DOVEWOOD CASCADIA>AVERY SMITH WALKER 1/2"]);
}

// ---- a REAL name wrapped inside a column: the leak, and the save ---------------
//
// The same column, the other way: a real name the run missed, wrapped down a
// caption's left-hand column. The marks read the text with the run's fakes,
// the keeps and the cited names blanked out of it, so the column is read off
// the text as it stands (`layout`), and a blank where a fake was is no column.
console.log("\na real name inside a column");
{
  const k = keyOf([
    ["person", "Jonathan Avery Smith Walker", "Quarry Opalridge Dovewood Cascadia", "", "", "", 5],
    ["person-token", "Walker", "Cascadia", "", "", "", 9],
    ["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 12],
  ]);
  const r = compileReals(k), f = compileForward(k);
  const L = (n, a, b) => String(n).padStart(2) + "  " + a.padEnd(50) + b;
  const caption = [
    L(10, "Ingrid Strangeways, an individual; and Jonathan", ")  Case No.: 25STCV59720"),
    L(11, "Avery Smith Walker, an", ")"),
    L(12, "individual,", ")  COMPLAINT FOR:"),
  ].join("\n");
  const spans = (t, o) => findRealSpans(r, t, o).map((h) => [h.real, h.ranges.map(([a, b]) => t.slice(a, b))]);
  check("without columns, only the surname token is a leak", spans(caption), [["Walker", ["Walker"]]]);
  const lone = [L(10, "Ingrid Strangeways and Jonathan", ")"), L(11, "Avery Smith Walker, an", ")  Case No.")].join("\n");
  check("a real name with only the ')' beside its first half is one leak", spans(lone, { columns: true }).map((x) => x[0]), ["Jonathan Avery Smith Walker"]);
  check("with columns, the whole name, a piece per cell",
    spans(caption, { columns: true }), [["Jonathan Avery Smith Walker", ["Jonathan", "Avery Smith Walker"]]]);
  const h = findRealSpans(r, caption, { columns: true })[0];
  check("…its start and end take in the other column between the pieces",
    [caption.slice(h.start, h.start + 8), caption.slice(h.end - 6, h.end), caption.slice(h.start, h.end).includes("Case No.")], ["Jonathan", "Walker", true]);
  check("findReals reads it the same way", findReals(r, caption, { columns: true }).map((w) => w.real), ["Jonathan Avery Smith Walker"]);
  // The fake on the first line blanked to spaces, as the marks and the save
  // read the page: the blank is the matcher's, the column is the file's.
  const fakeAt = caption.indexOf("Ingrid Strangeways");
  const blanked = caption.slice(0, fakeAt) + " ".repeat(18) + caption.slice(fakeAt + 18);
  check("read off the layout, a blanked fake moves no column",
    spans(blanked, { layout: caption }), [["Jonathan Avery Smith Walker", ["Jonathan", "Avery Smith Walker"]]]);
  // A blank where a fake stood is not a column of its own: "Jonathan" before
  // a fake, the rest of the name at the start of the next line, is two things.
  const before = " 4  signed by Jonathan Ingrid Strangeways and\n 5  Avery Smith Walker came";
  const fk = before.indexOf("Ingrid");
  const gone = before.slice(0, fk) + " ".repeat(18) + before.slice(fk + 18);
  check("a fake blanked out of the reading is no column to cross",
    spans(gone, { layout: before }), [["Walker", ["Walker"]]]);
  check("…though the same text read as its own layout would have cut one there",
    spans(gone, { columns: true }).map((x) => x[0]), ["Jonathan Avery Smith Walker"]);
  const kept = caption.replace("Jonathan", "\u0000".repeat(8));
  check("a kept word blanked at the end of the cell is no name crossing out of it", spans(kept, { layout: caption }), [["Walker", ["Walker"]]]);
  check("a handful at a time, the same names in the same places",
    (() => {
      const text = [caption, caption, caption].join("\n");
      const all = findRealSpans(r, text, { columns: true }).map((x) => x.ranges.join(";"));
      const got = [];
      for (let at = 0; ;) {
        const { spans: s, next } = findRealSpansFrom(r, text, at, 1, { columns: true });
        for (const x of s) got.push(x.ranges.join(";"));
        if (next < 0) break;
        at = next;
      }
      return [got.length, JSON.stringify(got) === JSON.stringify(all)];
    })(), [3, true]);
  const fw = forwardRuns(f, caption, { layout: caption }).map((x) => x.t === "swap" ? x.to : x.s).join("");
  check("the save writes it as its fake, a piece per cell, the other column where it stands",
    fw, caption.replace("Ingrid Strangeways", "Ingrid Strangeways").replace("Jonathan", "Quarry").replace("Avery Smith Walker", "Opalridge Dovewood Cascadia"));
  check("…and nothing of the name is left for the reals to find", findReals(r, fw, { columns: true }).map((w) => w.real), []);
  const both = caption + "\n 4  Helen Rasho signed.";
  check("columnsOnly: the names down a column and nothing else",
    forwardRuns(f, both, { layout: both, columnsOnly: true }).filter((x) => x.t === "swap").map((x) => x.from + ">" + x.to),
    ["Jonathan>Quarry", "Avery Smith Walker>Opalridge Dovewood Cascadia"]);
}

// ---- a key of thousands of names -------------------------------------------------
//
// One alternation over every value was two disasters at a few thousand of
// them: half a megabyte of pattern, which the engine accepts and then refuses
// to RUN (thrown the first time anything is matched against it, which was
// inside the first document opened, so the file never opened at all), and,
// where it did run, an attempt per name at every word of the document. The
// values are filed under their first word now. What they find may not change.
console.log("\na key of thousands of names");
{
  const names = ["Helen Rasho", "Marcus Delacroix", "Cross River Bank", "Rasho", "Quillmark LLC", "Ingrid Strangeways"];
  const filler = [];
  for (let i = 0; i < 4000; i++) filler.push(`Alder Vale Holdings ${i}`);
  const values = names.concat(filler);
  const big = buildMatcher(values);
  const text = "  Plaintiff Helen Rasho and Cross River Bank's agent, Alder Vale Holdings 3712, met Marcus Delacroix.\n"
    + " 7  Ingrid\n 8  Strangeways signed for Quillmark LLC, and Rasho left.";
  const found = [];
  big.lastIndex = 0;
  for (let m; (m = big.exec(text));) { found.push(m[0]); if (m.index === big.lastIndex) big.lastIndex++; }
  check("a key of four thousand names matches instead of throwing",
    found, ["Helen Rasho", "Cross River Bank's", "Alder Vale Holdings 3712", "Marcus Delacroix", "Ingrid\n 8  Strangeways", "Quillmark LLC", "Rasho"]);
  check("…the longest name at a place still wins over the short one inside it",
    found.includes("Helen Rasho") && !found.includes("Rasho Rasho"), true);
  check("…test answers, and leaves no place behind it",
    [big.test("about Marcus Delacroix today"), big.test("nobody here"), big.lastIndex], [true, false, 0]);
  check("…and a replace over it covers every match",
    "Helen Rasho met Marcus Delacroix".replace(big, (m) => "·".repeat(m.length)),
    "··········· met ················");
  // The same answers a single regex gives, name for name: the small matcher
  // over the same values is one regex, so the two can be compared directly.
  const small = buildMatcher(names);
  const lines = [
    "Helen Rasho signed", "Rasho alone", "Cross River Bank's demand", "no names at all here",
    "Marcus Delacroix and Helen Rasho", "Ingrid\n 4  Strangeways wrapped", "Quillmark LLC, Rasho",
  ];
  const run = (rx, s) => { const out = []; rx.lastIndex = 0; for (let m; (m = rx.exec(s));) { out.push(m.index + ":" + m[0]); if (m.index === rx.lastIndex) rx.lastIndex++; } return out; };
  check("indexed by first word, it answers as one regex over each value does",
    lines.map((l) => run(big, l).filter((x) => !/Alder/.test(x))), lines.map((l) => run(small, l)));
  {
    // A WALK over a long text, which is what reading a document is: the words
    // are read once across it, not once per name found, and what comes out is
    // what a matcher of one value at a time gives.
    const long = Array.from({ length: 400 }, (_, i) =>
      ` ${(i % 28) + 1}  Plaintiff Helen Rasho and Marcus Delacroix met Cross River Bank about Alder Vale Holdings ${i}.`).join("\n");
    const found = run(big, long);
    check("a walk over four hundred lines finds every name",
      [found.length, found.filter((x) => /Helen Rasho/.test(x)).length], [1600, 400]);
    check("…and the walk agrees with a one-value matcher throughout",
      found.filter((x) => !/Alder/.test(x)), run(small, long));
  }
  {
    // And what it costs. A key's names begin with all sorts of words, so the
    // word in front of the reader picks out a handful to try: the work is the
    // document's length, not the document times the key. (The shape above —
    // four thousand names all beginning "Alder" — is the one that cannot be
    // told apart by a first word, and it is the slow one by construction.)
    const spread = [];
    for (let i = 0; i < 4000; i++) spread.push(`Vendor${i} Holdings ${i}`);
    const wide = buildMatcher(spread.concat(["Helen Rasho"]));
    const page = Array.from({ length: 28 }, (_, l) =>
      ` ${l + 1}  Plaintiff Helen Rasho alleges that Vendor${l * 7} Holdings ${l * 7} signed the guaranty and has not paid.`).join("\n");
    const doc = Array.from({ length: 150 }, () => page).join("\n");
    const t = Date.now();
    const hits = run(wide, doc);
    const ms = Date.now() - t;
    check("a hundred and fifty pages under a key of four thousand names", hits.length, 150 * 28 * 2);
    check("…read in well under a second", ms < 900, true);
    if (ms >= 900) console.log(`        (it took ${ms} ms)`);
  }
}


// ---- the matcher, against a matcher of one value at a time -----------------------
//
// buildMatcher indexes the values by their first word and tries only the few
// filed under the word in front of it. What it must give back is what ONE
// alternation over every value gave: the leftmost match, and at the same place
// the longest value. A matcher of a single value is still one plain regex, so
// a walk made of those — leftmost, then longest, then on past it — is the
// oracle, built from nothing but the same public function.
console.log("\nthe matcher, value by value");
{
  const oracle = (values, text) => {
    const each = values.map((v) => ({ v, rx: buildMatcher([v]) }));
    const out = [];
    let at = 0;
    for (;;) {
      let best = null;
      for (const { rx } of each) {
        rx.lastIndex = at;
        const m = rx.exec(text);
        if (!m) continue;
        if (!best || m.index < best.index || (m.index === best.index && m[0].length > best[0].length)) best = m;
      }
      if (!best) return out;
      out.push(best.index + ":" + best[0]);
      at = best.index + (best[0].length || 1);
    }
  };
  const walk = (rx, text) => {
    const out = [];
    rx.lastIndex = 0;
    for (let m; (m = rx.exec(text));) {
      out.push(m.index + ":" + m[0]);
      if (m.index === rx.lastIndex) rx.lastIndex++;
    }
    return out;
  };

  const VALUES = [
    "Helen", "Helen Rasho", "Helena Rasho", "Rasho", "Rasho's", "Cross-River Bank",
    "Alder Law, P.C.", "O'Brien", "Deverell5", "quenby3@postbox9.org", "Strangeways Ltd",
    "McDonald", "Cal", "ANGELA WHITE", "Ardeshirpour- Zartoshti", "'Quoted Name'",
  ];
  const TEXTS = [
    "Plaintiff Helen Rasho and Helen alone, with Helena Rasho elsewhere.",
    "HELEN RASHO sued; helen rasho answered; Helen   Rasho replied.",
    "Helen\n 4  Rasho wrapped over the gutter, and Cross-River\n 5  Bank did too.",
    "Rasho's brief, RASHO'S reply, and Rasho’s motion.",
    "Served at quenby3@postbox9.org by Deverell5 of Alder Law, P.C.",
    "O'Brien and McDonald for Strangeways Ltd; Cal is short.",
    "'Quoted Name' opened the matter, then Helen Rasho closed it.",
    "Nothing here but ordinary words about a guaranty.",
    "Rashox is not Rasho, and Helenas are not Helen.",
    "Ardeshirpour- Zartoshti signed, as did Ardeshirpour-Zartoshti.",
    "Helen Rasho Helen Rasho Helen Rasho back to back.",
    "  ",
  ];
  const big = buildMatcher(VALUES);
  let same = 0, diff = 0;
  for (const t of TEXTS) {
    const got = walk(big, t), want = oracle(VALUES, t);
    if (JSON.stringify(got) === JSON.stringify(want)) same++;
    else { diff++; check(`same answers on ${JSON.stringify(t.slice(0, 40))}`, got, want); }
  }
  check("every text reads the same as a walk of one-value matchers", [same, diff], [TEXTS.length, 0]);

  // …and on a key too big to have been one alternation at all.
  const many = VALUES.slice();
  for (let i = 0; i < 3000; i++) many.push(`Party ${i} Holdings`);
  const huge = buildMatcher(many);
  const text = "Party 1742 Holdings served Helen Rasho, and Party 2 Holdings' agent replied.";
  check("a key of three thousand reads the same", walk(huge, text), oracle(many, text));
  check("…and finds nothing where there is nothing", walk(huge, "a quiet line with no names in it"), []);
  check("test and replace agree with it",
    [huge.test("about Helen Rasho today"), huge.test("nobody here"),
     "Helen Rasho met Party 7 Holdings".replace(huge, (m) => "·".repeat(m.length))],
    [true, false, "··········· met ················"]);
}

// ---- reading a document in handfuls ----------------------------------------------
//
// A Word export has no page headers, so the whole of it is ONE page: read a
// page at a time it is never put down, and the reader holds the thread until
// the browser offers to kill it. Read in handfuls it can stop anywhere, and
// what it finds may not change for being read that way.
console.log("\nin handfuls");
{
  const k = keyOf([
    ["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 9],
    ["person-token", "Rasho", "Strangeways", "", "", "", 9],
    ["entity", "Cross River Bank", "Alder Vale Trust", "", "", "", 9],
  ]);
  const reals = compileReals(k);
  const text = Array.from({ length: 200 }, (_, i) =>
    ` ${(i % 28) + 1}  Helen Rasho and Cross River Bank and Rasho again, line ${i}.`).join("\n");
  const whole = findRealSpans(reals, text);
  const byHand = [];
  let at = 0, rounds = 0;
  for (;;) {
    const { spans, next } = findRealSpansFrom(reals, text, at, 7);
    byHand.push(...spans);
    rounds++;
    if (next < 0) break;
    at = next;
  }
  check("a handful at a time finds what one pass finds", byHand, whole);
  check("…and it took more than one handful to do it", rounds > 10, true);
  check("…a handful of one works too", (() => {
    const one = []; let a = 0;
    for (;;) { const r = findRealSpansFrom(reals, text, a, 1); one.push(...r.spans); if (r.next < 0) break; a = r.next; }
    return one.length;
  })(), whole.length);
  check("no key, no text: nothing and nowhere to carry on from",
    [findRealSpansFrom(null, text, 0, 5), findRealSpansFrom(reals, "", 0, 5)],
    [{ spans: [], next: -1 }, { spans: [], next: -1 }]);
}

// ---- a value carrying a RUN of blank ------------------------------------------
//
// A key holds what the run captured, and what the run captured is sometimes a
// name standing in two columns of a caption or wrapped at the margin: "Set"
// and "Hepworth" a line break and fifty-two spaces apart. Every space in a
// value used to become a gap of its own, and a gap is a `+` over whitespace —
// so a dozen of them in a row reading ONE run of blank is every way of cutting
// that run into a dozen pieces. Each extra space quadrupled the work, and the
// operator's key held one that took the sweep two minutes on one declaration.
console.log("\na value carrying a run of blank");
{
  const k = keyOf([
    ["person", "Real Name", "Set    Hepworth", "", "", "", 9],
    ["person", "Other Name", "Quenby Vale", "", "", "", 9],
  ]);
  const fakes = compileFakes(k);
  const names = (t) => findReals(fakes, t).map((w) => w.real);
  check("the run is a gap: the words one space apart", names("the matter was Set Hepworth on Tuesday"), ["Real Name"]);
  check("…any run of blank between them", names("the matter was Set      Hepworth on Tuesday"), ["Real Name"]);
  check("…and a line break with the gutter number after it",
    names("the matter was Set\n 9  Hepworth on Tuesday"), ["Real Name"]);
  check("a value whose OWN run holds a line break reads the same",
    findReals(compileFakes(keyOf([["person", "R", "Set\n            Hepworth", "", "", "", 9]])),
      "the matter was Set Hepworth on Tuesday").map((w) => w.real), ["R"]);
  check("a word that is not the value is still not found", names("the matter was Set Quenby on Tuesday"), []);
  check("…and the other value still is", names("Quenby Vale appeared"), ["Other Name"]);

  // The guard: a page of pleading paper whose blank columns stand right after
  // the value's first word — the shape that made it exponential.
  const page = ("15  the matter was Set                          | CASE NO. 24STZV98883\n").repeat(200);
  const deep = compileFakes(keyOf([["person", "R", "Set        Hepworth", "", "", "", 9]]));
  const t0 = Date.now();
  findReals(deep, page);
  const ms = Date.now() - t0;
  check(`eight spaces in the value read a page of columns in ${ms} ms, not seconds`, ms < 500, true);
}

// ---- the find bar's matcher, and Match case ----------------------------------
console.log("find matcher");
{
  const hits = (rx, s) => (s.match(rx) || []);
  const text = "The Court held. COURT OF APPEAL. the court below.";
  check("case is ignored by default", hits(buildFindMatcher(["court"]), text), ["Court", "COURT", "court"]);
  check("Match case finds only what is written that way", hits(buildFindMatcher(["Court"], { caseSensitive: true }), text), ["Court"]);
  check("…for every needle, the fake's face included", hits(buildFindMatcher(["Rasho", "Melbury"], { caseSensitive: true }), "Rasho, RASHO, Melbury, melbury"), ["Rasho", "Melbury"]);
  check("a phrase still reads across a numbered line under Match case", hits(buildFindMatcher(["Superior Court"], { caseSensitive: true }), "the Superior\n 3  Court held"), ["Superior\n 3  Court"]);
  check("part of a word is found either way", hits(buildFindMatcher(["our"], { caseSensitive: true }), "Court, OUR court"), ["our", "our"]);
  check("nothing to look for, no matcher", buildFindMatcher(["  "], { caseSensitive: true }), null);
}

console.log("a fake that is an ordinary word");
{
  // An older PDF-Linker cut "We" for the surname "Dax" off the front of a
  // longer name's fake, and composed "Ilse Dax" -> "Delacroix We" from it.
  const k = keyOf([
    ["person-token", "Dax", "We", "…", "", "document", 9],
    ["person", "Ilse Dax", "Delacroix We", "…", "", "spreadsheet", 4],
    ["person-token", "Ilse", "Delacroix", "…", "", "spreadsheet", 4],
  ]);
  check("retired from the display, and said", [k.pairs.some((p) => p.fake === "We"), k.wordFakes, k.dropped.words],
    [false, [{ fake: "We", real: "Dax" }], 1]);
  const t = translate(compile(k), "We respectfully submit that we and Delacroix We agree.").text;
  check("every 'we' reads as written; the composed name still reverses whole", t, "We respectfully submit that we and Ilse Dax agree.");
  check("…and a real name typed is still written as the key says", forwardRuns(compileForward(k), "Dax signed.").filter((r) => r.t === "swap").map((r) => r.to), ["We"]);
  // A key parsed and kept in the library before the rule: its pairs carry the word.
  const old = { ...k, wordFakes: undefined, pairs: k.pairs.concat([{ fake: "We", real: "Dax" }]) };
  check("a key kept from before is guarded too", [wordFakesOf(old), translate(compile(old), "we agree").text], [[{ fake: "We", real: "Dax" }], "we agree"]);
  check("an ordinary key has none", wordFakesOf(keyOf([["person", "Helen Rasho", "Ingrid Strangeways", "", "", "", 1]])), []);
  // "YE", PDF-Linker's draw for a two-letter acronym, is no word a filing uses.
  const ye = keyOf([["short-name", "QM", "YE", "…", "", "document", 3]]);
  check("an acronym's fake \"YE\" stays in the key and reverses",
    [ye.pairs.some((p) => p.fake === "YE"), wordFakesOf(ye), translate(compile(ye), "YE filed.").text], [true, [], "QM filed."]);
  check("…and a real surname \"Ye\" is marked",
    findRealSpans(compileReals(keyOf([["person-token", "Ye", "Marchetti", "…", "", "spreadsheet", 2]])), "Ye signed.").length, 1);
}

console.log("a fake that is an abbreviation a filing writes (CA, Re)");
{
  // An older PDF-Linker drew the acronym "SH" of "Sentinel Highland, LLC" off
  // its fake "Cobalt Arclight, LLC", so "SH" -> "CA"; and a set of initials
  // "JJ" -> "RE". Reversed case-blind, every state code read "SH" and every
  // "Re:" read "JJ" (the owner, 2026-11-24).
  const k = keyOf([
    ["entity", "Sentinel Highland, LLC", "Cobalt Arclight, LLC", "…", "", "spreadsheet", 3],
    ["short-name", "SH", "CA", "…", "", "document", 2],
    ["person", "J.J.", "R.E.", "…", "", "document", 1],
    ["short-name", "JJ", "RE", "…", "", "document", 1],
  ]);
  check("retired from the display, and said", [k.pairs.some((p) => /^(CA|RE|R\.E\.)$/.test(p.fake)), k.wordFakes.map((w) => w.fake).sort()],
    [false, ["CA", "R.E.", "RE"]]);
  const t = translate(compile(k), "Re: Motion. Los Angeles, CA 90012. Cobalt Arclight, LLC signed.").text;
  check("the state code and Re: read as written; the company still reverses", t, "Re: Motion. Los Angeles, CA 90012. Sentinel Highland, LLC signed.");
  check("isWordFake: abbreviations and words, never a surname", ["CA", "c.a.", "Re", "LLC", "we", "Arclight", "QX", "Ko", "DOB: 03/12/1961", "CA-1234"].map(isWordFake),
    [true, true, true, true, true, false, false, false, false, false]);
}

// ---- control words in the Replacement cell ---------------------------------------
//
// The key's Replacement column takes the worksheet's control words: the
// operator types "~Rasho" over a misspelling's stand-in, "*Strangeways" over a
// scan error's, "phrase", "(Cross River Bank)", "[Law]", and the cell sits in
// the key until the next full run. Read as pseudonyms, a save wrote "~Rasho"
// for "Rashoe" — the canonical real name, inside a pseudonym span that the
// marks and the save's last check never look into. PDF-Linker reads every one
// of them as no binding (`_pn_key_reverse_pairs`), and so does the reader now:
// a whole-value keep is dropped, every other instruction keeps its real MARKED
// and is never reversed, forwarded or offered.
console.log("control words in the Replacement cell");
{
  const kinds = (cells, real) => cells.map((c) => keyCellKind(c, real));
  check("no, n and never keep the whole value", kinds(["no", "N", " never "], "Rashoe"), ["keep", "keep", "keep"]);
  check("yes, y and phrase are instructions", kinds(["yes", "Y", "PHRASE"], "Rashoe"), ["control", "control", "control"]);
  check("a misspelling, the old alias mark, a scan error, a durable one",
    kinds(["~Rasho", "=Rasho", "*Strangeways", "**Strangeways", "~", "*David {said}"], "Rashoe"),
    ["control", "control", "control", "control", "control", "control"]);
  check("Excel's error text, and any cell opening with #", kinds(["#NAME?", "#SPILL!", "#GETTING_DATA", "#4"], "Rashoe"),
    ["control", "control", "control", "control"]);
  check("a phrase part, in the value or not", kinds(["(Cross River Bank)", "(Lakeshore)"], "Cross River Bank Tower"), ["control", "control"]);
  check("keep-specs: the whole value kept is a keep, a part kept is an instruction",
    kinds(["[Alder Law, P.C.]", "{Alder} [Law, P.C.]", "[Law]", "{Law}", "[Alder] Law", "Alder {Law}"], "Alder Law, P.C."),
    ["keep", "keep", "control", "control", "control", "control"]);
  check("a keep-spec naming text the value does not hold is no pseudonym either",
    kinds(["[Lawyer]", "Quill {Esq}"], "Alder Law, P.C."), ["control", "control"]);
  // `_pn_keep_spec_parts` hands the cut the [bracketed] parts first and the
  // {braced} ones after, whatever order they were typed in; taken as typed,
  // "{Law}" went first, took the "Law" of "Law Firm", and "[Law Firm]" was no
  // longer in what was left — a value PDF-Linker keeps whole, marked here.
  check("brackets are cut before braces, as PDF-Linker cuts them",
    kinds(["{Law} [Law Firm]", "[Law Firm] {Law}", "{Law} [Firm]"], "Law Firm Law"), ["keep", "keep", "control"]);
  check("a pseudonym is a pseudonym, brackets inside a name or not",
    kinds(["Strangeways", "Ingrid Strangeways", "Smith (Jr.)", "Deverell5", "quenby3@postbox9.org", "O'Hara-Vale"], "Rashoe"),
    ["fake", "fake", "fake", "fake", "fake", "fake"]);
  check("an empty cell is nothing", keyCellKind("  ", "Rashoe"), "");

  const k = keyOf([
    ["person", "Helen Rasho", "Ingrid Strangeways", "", "replaced", "spreadsheet", 12],
    ["person-token", "Rasho", "Strangeways", "", "replaced", "spreadsheet", 30],
    ["person-token", "Helen", "Ingrid", "", "replaced", "spreadsheet", 14],
    ["person-token", "Rashoe", "~Rasho", "", "leaked", "document", 1],
    ["person", "Helen Rashoe", "~Helen Rasho", "", "leaked", "document", 1],
    ["person-token", "Rasbo", "*Rasho", "", "leaked", "document", 1],
    ["entity", "Cross River Bank Tower", "(Cross River Bank)", "", "replaced", "", 2],
    ["person", "Odile Varnum", "#NAME?", "", "replaced", "", 2],
    ["person-token", "Quillon", "n", "", "replaced", "", 2],
    ["entity", "Alder Law, P.C.", "Alder {Law}", "", "replaced", "", 2],
    ["person", "Dana Okafor", "phrase", "", "replaced", "", 2],
    ["person", "Rashoe's", "~Rasho's", "", "leaked", "document", 1],
  ]);
  check("only the pseudonyms reverse", k.pairs.map((p) => p.fake + ">" + p.real).sort(),
    ["Ingrid Strangeways>Helen Rasho", "Ingrid>Helen", "Strangeways>Rasho"]);
  check("the keep is dropped, the instructions counted", [k.dropped.keeps, k.dropped.controls], [1, 8]);
  check("every instruction's real is still bound, with no fake and the cell as `control`",
    k.warn.filter((w) => w.control).map((w) => [w.real, w.fake, w.control]),
    [["Rashoe", "", "~Rasho"], ["Helen Rashoe", "", "~Helen Rasho"], ["Rasbo", "", "*Rasho"],
      ["Cross River Bank Tower", "", "(Cross River Bank)"], ["Odile Varnum", "", "#NAME?"],
      ["Alder Law, P.C.", "", "Alder {Law}"], ["Dana Okafor", "", "phrase"], ["Rashoe's", "", "~Rasho's"]]);
  check("the kept value binds nothing", k.warn.some((w) => w.real === "Quillon"), false);
  // A row bound in the possessive binds the bare name too, and one holding an
  // instruction is no exception: skipped, "Rashoe" standing on its own beside
  // "Rashoe's" was bound nowhere — not marked, not refused, written by a save
  // without a word — while a key kept from before still marked it.
  const poss = keyOf([["person", "Zachary's", "~Zackary's", "", "leaked", "", 1]]);
  check("a possessive instruction binds the bare name too, with no fake and the same instruction",
    poss.warn.map((w) => [w.real, w.fake, w.control]), [["Zachary's", "", "~Zackary's"], ["Zachary", "", "~Zackary's"]]);
  check("…which is marked standing on its own, and owns nothing to reverse",
    [findRealSpans(compileReals(poss), "Zachary filed; Zachary's brief follows.").map((h) => h.matched), poss.pairs.length],
    [["Zachary", "Zachary's"], 0]);
  check("…and nothing is written for either",
    forwardRuns(compileForward(poss), "Zachary filed; Zachary's brief follows.").filter((r) => r.t === "swap").length, 0);
  check("…nor derived where the key already binds the bare name",
    keyOf([["person", "Zachary's", "~Zackary's", "", "leaked", "", 1], ["person-token", "Zachary", "Pellam", "", "replaced", "", 3]]).warn
      .map((w) => [w.real, w.fake, w.control || ""]),
    [["Zachary's", "", "~Zackary's"], ["Zachary", "Pellam", ""]]);

  // A KEEP ON AN E-MAIL ADDRESS OR A WEBSITE IS NOT HONOURED. `_pn_load_key`
  // asks `_pn_contact_value` of the real first: "no", "n", "never" or a
  // keep-spec there drops the row and the run fakes the value afresh. Read as
  // a keep, the reader dropped it too, and a leaked address stood unmarked and
  // was saved without a word.
  check("a keep on an e-mail address or a website other than .gov is an instruction",
    [keyCellKind("n", "hrasho@quillmark-law.com"), keyCellKind("no", "www.quillmark-law.com"),
      keyCellKind("never", "https://quillmark-law.com/team"), keyCellKind("[hrasho@quillmark-law.com]", "hrasho@quillmark-law.com"),
      keyCellKind("no", "quillmark-law.com"), keyCellKind("no", "clerk@courts.ca.gov"), keyCellKind("No", "mail.google.com")],
    ["control", "control", "control", "control", "control", "control", "control"]);
  check("…a .gov site, a listed host and the court form's own address stay keeps",
    [keyCellKind("no", "www.courts.ca.gov"), keyCellKind("n", "https://leginfo.legislature.ca.gov/faces"),
      keyCellKind("never", "scholar.google.com"), keyCellKind("no", "www.lacourt.org"), keyCellKind("no", "my.lacourt.org"),
      keyCellKind("no", "ADRCivil@LACourt.ca.gov"), keyCellKind("no", "https://scra.dmdc.osd.mil/scra/"), keyCellKind("no", "www.lawhelpcalifornia.org")],
    ["keep", "keep", "keep", "keep", "keep", "keep", "keep", "keep"]);
  check("…as does a head naming no host, and every keep on anything else",
    [keyCellKind("no", "http://www"), keyCellKind("no", "https://"), keyCellKind("n", "Rashoe"), keyCellKind("no", "Marcus"),
      keyCellKind("[Alder Law, P.C.]", "Alder Law, P.C.")],
    ["keep", "keep", "keep", "keep", "keep"]);
  check("…the spellings with a dot missing are websites too, never a citation's \"Com.\"",
    [contactValue("www kaldorlaw com"), contactValue("wwwkaldorlaw.com"), contactValue("www.kaldorlawcom"), contactValue("kaldorlaw com"),
      contactValue("Cal. Coastal Com"), contactValue("dot com")],
    ["website", "website", "website", "website", "", ""]);
  // (Each answer here is `_pn_contact_value`'s own, run on the same values.)
  check("…and an address's host with its dot lost before com is still an address; one with no handle is neither",
    [contactValue("hrasho@quillmark-lawcom"), contactValue("h rasho@quillmark-law. com"), contactValue("@quillmark-law.com"), contactValue("firm.com]")],
    ["e-mail address", "e-mail address", "", ""]);
  const kc = keyOf([
    ["email", "hrasho@quillmark-law.com", "n", "", "leaked", "detector", 1],
    ["url", "www.quillmark-law.com", "no", "", "leaked", "detector", 1],
    ["url", "www.courts.ca.gov", "no", "", "replaced", "detector", 1],
  ]);
  check("…so the row is kept, marked and refused, never written; the .gov keep is dropped",
    [kc.dropped.keeps, kc.dropped.controls, kc.warn.map((w) => [w.real, w.fake, w.control])],
    [1, 2, [["hrasho@quillmark-law.com", "", "n"], ["www.quillmark-law.com", "", "no"]]]);
  const kcText = "Write to hrasho@quillmark-law.com or see www.quillmark-law.com and www.courts.ca.gov today.";
  check("…where it stands in the clear",
    [findRealSpans(compileReals(kc), kcText).map((h) => h.matched), forwardRuns(compileForward(kc), kcText).filter((r) => r.t === "swap").length],
    [["hrasho@quillmark-law.com", "www.quillmark-law.com"], 0]);

  // The save: what the verifier's sentence wrote before was "~Rasho and
  // *Rasho met #Name? at (Cross River Bank)…". Now nothing is written for any
  // of them, and every one is still there to be marked and refused.
  const text = "Rashoe and Rasbo met Odile Varnum at Cross River Bank Tower; Quillon and Dana Okafor of Alder Law, P.C. agreed with Rasho.";
  const out = forwardRuns(compileForward(k), text);
  check("a save writes no instruction, and fakes only the pseudonyms",
    out.filter((r) => r.t === "swap").map((r) => r.from + ">" + r.to), ["Rasho>Strangeways"]);
  check("every instruction's real stands to be marked; the kept one is not marked",
    findReals(compileReals(k), text).map((w) => w.real + (w.control ? " [" + w.control + "]" : "")),
    ["Rashoe [~Rasho]", "Rasbo [*Rasho]", "Odile Varnum [#NAME?]", "Cross River Bank Tower [(Cross River Bank)]",
      "Dana Okafor [phrase]", "Alder Law, P.C. [Alder {Law}]", "Rasho"]);
  check("on screen, the word 'phrase' and a stray '~Rasho' are only what they say",
    translate(compile(k), "the phrase used; ~Rasho; n of section 2").text, "the phrase used; ~Rasho; n of section 2");
  check("an instruction is no pseudonym standing", findReals(compileFakes(k), "~Rasho said phrase").length, 0);

  // HALF SCRUBBED. "Helen" is bound and "Helen Rashoe" holds an instruction:
  // read through its own shorter word, the save wrote "Ingrid Rashoe", and with
  // the longer name gone from the text nothing was left to mark or refuse.
  const fw = compileForward(k);
  check("a name holding an instruction is never written through its shorter words",
    forwardRuns(fw, "Helen Rashoe signed; Helen wrote; HELEN RASHOE'S reply").map((r) => r.t === "swap" ? "[" + r.to + "]" : r.s).join(""),
    "Helen Rashoe signed; [Ingrid] wrote; HELEN RASHOE'S reply");
  check("…and is marked whole", findReals(compileReals(k), "Helen Rashoe signed").map((w) => w.real), ["Helen Rashoe"]);

  const ahead = compileTypeahead(k);
  check("nothing offers an instruction as you type", ahead.filter((e) => !e.fake).length, 0);
  check("…and an instruction typed out is offered nothing", endingReal(ahead, "Plaintiff Rashoe"), null);
  check("…and the shorter name it opens is partial, so Space types on toward it", (endingReal(ahead, "Plaintiff Helen") || {}).partial, true);

  // Which wins where one value has both: the applied sheet over the pinned,
  // and on one sheet the instruction, typed over that value's stand-in.
  const both = parseKey([
    sheet("Pseudonym Key", [
      ["person-token", "Rashoe", "Strangeways", "", "replaced", "", 2],
      ["person", "Rashoe", "~Rasho", "", "leaked", "", 1],
      ["person", "Vela Quist", "~Vela Quiste", "", "leaked", "", 1],
    ]),
    sheet("Pinned (never in text)", [["person", "Vela Quist", "Marlow Kestrel", "", "", "", 0], ["person", "Odile Varnum", "phrase", "", "", "", 0]]),
  ]);
  check("one sheet: the instruction stands; applied over pinned either way",
    both.warn.map((w) => [w.real, w.fake, w.control || "", w.pinned]),
    [["Rashoe", "", "~Rasho", false], ["Vela Quist", "", "~Vela Quiste", false], ["Odile Varnum", "", "phrase", true]]);
  check("…and nothing of either is forwarded", forwardRuns(compileForward(both), "Rashoe, Vela Quist, Odile Varnum").filter((r) => r.t === "swap").length, 0);

  // A key parsed before this rule and kept in the library: its pairs and its
  // warning rows carry the instruction as the fake, and its `dropped` has no
  // `controls` count. It answers as a fresh parse.
  const old = {
    ...k,
    dropped: { keeps: 0, ambiguous: 0, words: 0, pinned: 0 },
    pairs: k.pairs.concat([{ fake: "~Rasho", real: "Rashoe" }, { fake: "phrase", real: "Dana Okafor" }, { fake: "#NAME?", real: "Odile Varnum" }]),
    warn: [
      { real: "Rasho", fake: "Strangeways", pinned: false },
      { real: "Rashoe", fake: "~Rasho", pinned: false },
      { real: "Dana Okafor", fake: "phrase", pinned: false },
      { real: "Quillon", fake: "n", pinned: false },
    ],
  };
  check("a key kept from before: no instruction reverses",
    translate(compile(old), "~Rasho and the phrase and #NAME?").text, "~Rasho and the phrase and #NAME?");
  check("…none is written", forwardRuns(compileForward(old), "Rashoe and Dana Okafor and Quillon").filter((r) => r.t === "swap").length, 0);
  check("…the instructions' reals are still marked, the old keep is not",
    findReals(compileReals(old), "Rashoe and Dana Okafor and Quillon").map((w) => [w.real, w.fake, w.control]),
    [["Rashoe", "", "~Rasho"], ["Dana Okafor", "", "phrase"]]);
  check("…nothing is offered or counted as a pseudonym standing",
    [compileTypeahead(old).map((e) => e.real), findReals(compileFakes(old), "~Rasho phrase n").length], [["Rasho"], 0]);
  check("…while a key this build parsed is taken as it stands, its count saying so",
    [typeof k.dropped.controls, typeof old.dropped.controls], ["number", "undefined"]);
  // …and its ordinary-word fakes, where "n" or "yes" typed over a stand-in was
  // listed as one, and the reader's toast told the operator a full run would
  // give "Quillon" a stand-in in place of "n".
  check("a key kept from before names no instruction as an ordinary-word fake",
    wordFakesOf({ ...old, wordFakes: [{ fake: "n", real: "Quillon" }, { fake: "yes", real: "Odile Varnum" }, { fake: "We", real: "Dax" }] }),
    [{ fake: "We", real: "Dax" }]);
  check("…and a fresh parse lists none", keyOf([
    ["person-token", "Quillon", "n", "", "replaced", "", 2],
    ["person", "Odile Varnum", "yes", "", "replaced", "", 2],
    ["person-token", "Dax", "We", "", "", "document", 9],
  ]).wordFakes, [{ fake: "We", real: "Dax" }]);
}

// A redacted copy's NAME is asked whether a bound value still stands in it
// (redact.scrubbedStem), and a name is a few words, not a page: the question
// is put to the rows themselves. They must be the rows the warning matcher is
// built from, or the name is checked against a different key from the page.
console.log("the bound values as rows");
{
  const k = keyOf([
    ["person", "Helen Rasho", "Ingrid Strangeways", "", "replaced", "spreadsheet", 12],
    ["person-token", "Rashoe", "~Rasho", "", "leaked", "document", 1],
    ["person-token", "Quillon", "n", "", "replaced", "", 2],
    ["person-token", "And", "Ferris", "", "", "document", 3],
  ]);
  check("every value the key binds, an instruction with no fake; the keep and the common word out",
    boundRows(k).map((w) => [w.real, w.fake, w.control || ""]),
    [["Helen Rasho", "Ingrid Strangeways", ""], ["Rashoe", "", "~Rasho"]]);
  check("…which is what the warning matcher finds",
    findReals(compileReals(k), "Helen Rasho, Rashoe, Quillon and And").map((w) => w.real),
    boundRows(k).map((w) => w.real));
  // A key kept from before its control cells were read carries the instruction
  // as the fake; it answers as a fresh parse.
  const old = { pairs: [], warn: [{ real: "Rashoe", fake: "~Rasho", pinned: false }, { real: "Quillon", fake: "n", pinned: false }],
    dropped: { keeps: 0, ambiguous: 0, words: 0, pinned: 0 } };
  check("a key kept from before: the instruction is no fake, the old keep binds nothing",
    boundRows(old).map((w) => [w.real, w.fake, w.control || ""]), [["Rashoe", "", "~Rasho"]]);
}

console.log("a one-word real PDF-Linker leaves in lower case (Never Fake Words.txt)");
{
  // A party's bare word as PDF-Linker writes it: an entity-token, cap-only by
  // its Category. And the same word on a row with no token Category, cap-only
  // because the word is on PDF-Linker's never-fake list.
  const text = "Provision breached the provision. PROVISION's notice; the provision's term.";
  for (const [label, cat] of [["entity-token row", "entity-token"], ["listed word, entity row", "entity"]]) {
    const k = keyOf([
      ["entity", "Provision Holdings, LLC", "Dawnfield Holdings, LLC", "", "replaced", "spreadsheet", 1],
      [cat, "Provision", "Dawnfield", "", "replaced", "spreadsheet", 2],
    ]);
    check(`${label}: cap-only`, capOnlyReal(k.warn.find((w) => w.real === "Provision")), true);
    check(`${label}: the save fakes it capitalised, never in lower case`,
      forwardRuns(compileForward(k), text).map((r) => (r.t === "swap" ? r.to : r.s)).join(""),
      "Dawnfield breached the provision. DAWNFIELD'S notice; the provision's term.");
    check(`${label}: the warning marks only the capitalised ones`,
      findRealSpans(compileReals(k), text).map((s) => s.matched), ["Provision", "PROVISION's"]);
    const ahead = compileTypeahead(k);
    check(`${label}: typing "provision" offers nothing`, endingReal(ahead, "the provision"), null);
    check(`${label}: typing "Provision" offers its fake`, (endingReal(ahead, "says Provision") || {}).fake, "Dawnfield");
    check(`${label}: the plain-text reading takes only the capitalised one`,
      findRealsInPlain(compileForward(k), [{ node: null, text: "the provision of Provision" }]).map((h) => [h.matched, h.fake]),
      [["Provision", "Dawnfield"]]);
  }
  // A surname is on no list, and a person row is matched in any case as before.
  const p = keyOf([["person", "Rasho", "Strangeways", "", "replaced", "spreadsheet", 1]]);
  check("a person row that is no word is matched in any case",
    findRealSpans(compileReals(p), "rasho and Rasho").length, 2);
  // A value of two words is matched in any case, its words ordinary or not.
  const b = keyOf([["entity", "Cross River Bank", "Heddle Ford Bank", "", "replaced", "spreadsheet", 1]]);
  check("a multi-word real is matched in any case", findRealSpans(compileReals(b), "cross river bank").length, 1);
}

console.log("a shout in the key's real that its own fake does not make");
{
  // PDF-Linker writes a real acronym's fake word in capitals too: "ABC Supply
  // Company" goes out as "TRUENORTH Hartland Company". So "ACME" against a
  // title-case "Meadowgate" is a capitals slip in the key.
  const k = keyOf([
    ["entity", "ACME Cobalt Company", "Meadowgate Cobalt Company", "", "replaced", "spreadsheet", 3],
    ["entity", "ABC Supply Company", "TRUENORTH Hartland Company", "", "replaced", "spreadsheet", 3],
  ]);
  const c = compile(k);
  check("a title-case fake reads its real in title case",
    translate(c, "Meadowgate Cobalt Company sued.").text, "Acme Cobalt Company sued.");
  check("…and a caption still shouts it",
    translate(c, "MEADOWGATE COBALT COMPANY").text, "ACME COBALT COMPANY");
  check("…and the text's own shout of the word is kept",
    translate(c, "MEADOWGATE Cobalt Company").text, "ACME Cobalt Company");
  check("the save writes the fake a slipped key's real stands for",
    fakeFor(compileForward(k), "Acme Cobalt Company"), "Meadowgate Cobalt Company");
  const lab = keyOf([["person", "Odalys Pellingrove DOB", "Murchison Dorrington Oxmoor", "", "replaced", "spreadsheet", 1]]);
  check("a code under four letters keeps its capitals whatever its fake",
    translate(compile(lab), "Murchison Dorrington Oxmoor").text, "Odalys Pellingrove DOB");
  check("an acronym the key's fake also shouts keeps its capitals",
    translate(c, "TRUENORTH Hartland Company and Truenorth Hartland Company").text,
    "ABC Supply Company and ABC Supply Company");
}

console.log("a row PDF-Linker marks full name only");
{
  // A word of a party's name the run never faked on its own: it reverses,
  // and nothing marks, writes or offers it.
  const k = keyOf([
    ["entity", "Provision Holdings, LLC", "Dawnfield Holdings, LLC", "", "replaced", "spreadsheet", 2],
    ["entity-token", "Provision", "Dawnfield", "", "full name only", "spreadsheet", 2],
    ["person-token", "Pellew", "Balfour", "", "no match", "spreadsheet", 0],
  ]);
  check("a bare fake still reverses", translate(compile(k), "Dawnfield sued.").text, "Provision sued.");
  check("the bare word is not marked as a real left standing",
    findRealSpans(compileReals(k), "Provision 4 applies.").length, 0);
  check("…nor written as its fake", fakeFor(compileForward(k), "Provision"), null);
  check("…nor offered as you type", compileTypeahead(k).some((e) => e.real === "Provision"), false);
  check("the full name and a live bare surname still are",
    findRealSpans(compileReals(k), "Provision Holdings, LLC and Pellew").length, 2);
}

console.log("a street's name word, read off the address rows");
{
  // PDF-Linker keys an address as a whole and fakes only its street name, so
  // the key holds no row for the word: the reader reads it off the row.
  const k = keyOf([
    ["address", "123 Cordovale Blvd, Los Angeles, CA 90028", "123 Marjoram BLVD, Los Angeles, CA 90028", "", "replaced", "regex", 1],
    ["address", "4500 W. Halvorsen Boulevard", "4500 Linden Boulevard", "", "replaced", "regex", 1],
  ]);
  check("the bare street word reverses, capitalised",
    translate(compile(k), "Marjoram Boulevard frontage.").text, "Cordovale Boulevard frontage.");
  check("…and in capitals", translate(compile(k), "MARJORAM BLVD LP").text, "CORDOVALE BLVD LP");
  check("…never in lower case: the word of the language", translate(compile(k), "the marjoram in the garden").text, "the marjoram in the garden");
  check("an older run's fake that dropped the directional", translate(compile(k), "West of Linden.").text, "West of Halvorsen.");
  check("…display only: nothing written or refused by it", fakeFor(compileForward(k), "Cordovale"), null);
  check("the whole address still reverses", translate(compile(k), "123 Marjoram BLVD, Los Angeles, CA 90028").text, "123 Cordovale BLVD, Los Angeles, CA 90028");
  check("streetWord reads the one word changed", streetWord("9 S. Pellam Ave", "9 S. Quillfeather Ave"), { real: "Pellam", fake: "Quillfeather" });
  check("…and nothing where two words changed", streetWord("9 Pacific Coast Hwy", "9 Buckthorn Hwy"), null);
  check("…a numbered street's ordinal", streetWord("100 S 5th St", "100 S Chestnut St"), { real: "5th", fake: "Chestnut" });
  check("…and one with no house number", streetWord("S 5th St", "Hawthorn St"), { real: "5th", fake: "Hawthorn" });
  const fifth = keyOf([["address", "100 S 5th St, Pasadena, CA 91101", "100 S Chestnut St, Pasadena, CA 91101", "", "replaced", "regex", 1]]);
  check("a bare numbered street's stand-in reverses to its ordinal", translate(compile(fifth), "the Chestnut St gate").text, "the 5th St gate");
  const two = keyOf([
    ["address", "9 Pellam Ave", "9 Quillfeather Ave", "", "replaced", "regex", 1],
    ["address", "12 Trevanion Ave", "12 Quillfeather Ave", "", "replaced", "regex", 1],
  ]);
  check("two streets on one stand-in: neither", translate(compile(two), "Quillfeather Ave").text, "Quillfeather Ave");
}

// A real host is not standing where it heads or ends a LONGER host: the
// court's own www.courts.ca.gov is another site from a key's "www.courts.ca"
// (the owner, 2026-10-30), while the host alone, or with a path, still is.
{
  const host = compileReals({ warn: [{ real: "www.courts.ca", fake: "www.postbriar.org" }] });
  const found = (t) => findRealSpans(host, t).map((h) => h.matched);
  check("a host inside a longer host: not standing", found("See www.courts.ca.gov/forms.htm today."), []);
  check("…nor under one", found("Visit forms.www.courts.ca today."), []);
  check("the host alone: standing", found("Forms are at www.courts.ca."), ["www.courts.ca"]);
  check("…with its path: standing", found("See www.courts.ca/forms now."), ["www.courts.ca"]);
  check("a name is not a host", findRealSpans(compileReals({ warn: [{ real: "Helen Rasho", fake: "Ingrid Strangeways" }] }), "Helen Rasho.gov").map((h) => h.matched), ["Helen Rasho"]);
}

// A name's words in a FILE NAME (nameWordPairs): a key binding "Corwin
// Ashdale" and no "Ashdale" alone gave "Ashdale Reply" no fake (the owner,
// 2026-11-05). Each word of a multi-word row lends its fake's word in the same
// place; a word two rows fake two ways is a clash, never paired.
{
  console.log("nameWordPairs");
  const k = keyOf([
    ["person", "Corwin Ashdale", "Tobias Wrenfield", "", "", "spreadsheet", 4],
    ["person", "Mara Vantreece", "Jolene Fenwick", "", "", "spreadsheet", 2],
    ["person", "Dov Vantreece", "Rhett Holloway", "", "", "spreadsheet", 2],
    ["entity", "Helix Dynamics, Inc.", "Norvane Systems, Inc.", "", "", "spreadsheet", 3],
    ["person", "Ann Lee Brook", "Kim Moss", "", "", "spreadsheet", 1],
  ]);
  const w = nameWordPairs(k);
  check("a surname alone", nameWordsForward(w, "Ashdale Reply"), "Wrenfield Reply");
  check("…a given name, in capitals, possessive", nameWordsForward(w, "CORWIN'S Reply"), "TOBIAS'S Reply");
  check("a word on the never-fake list: capitalised only", [nameWordsForward(w, "Helix Reply"), nameWordsForward(w, "helix reply")], ["Norvane Reply", "helix reply"]);
  check("…the same word in both (Inc.) untouched", nameWordsForward(w, "Inc. Reply"), "Inc. Reply");
  check("a row whose words do not line up lends none", nameWordsForward(w, "Brook Reply"), "Brook Reply");
  check("a surname faked two ways is a clash, not paired", [nameWordsForward(w, "Vantreece Reply"), nameWordClashes(w, "Vantreece Reply")], ["Vantreece Reply", ["Vantreece"]]);
  check("back, for the name shown", nameWordsBack(w, "Wrenfield Reply"), "Ashdale Reply");
  check("…a fake on the never-fake list is not turned back", nameWordsBack(w, "Systems Reply"), "Systems Reply");
  check("no key, nothing", nameWordsForward(nameWordPairs(null), "Ashdale Reply"), "Ashdale Reply");
}

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
