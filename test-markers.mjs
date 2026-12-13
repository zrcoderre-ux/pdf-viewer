// Tests for the leftover check (viewer/markers.js): what counts as a leftover
// in a draft (an unfilled blank, empty brackets, a bracketed note, Word's own
// placeholders, the owner's markers, TK, XX, blank lines, highlighted text)
// and what does not (a ruling's own brackets, a Roman numeral), the words
// shown round a find, and the owner's lists.
//
// Run: node test-markers.mjs   (from the repo root). Every name is invented.

import { scan, summary, opening, contextOf, normalizeList, fieldNames, highlightRuns, styleHighlights, DEFAULT_CUSTOM, KINDS } from "./viewer/markers.js";
import { fieldsOf, fill, PLACEHOLDER_BLOCKS } from "./viewer/snippets.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const pairs = (text, opts) => scan(text, opts).finds.map((f) => [f.kind, f.text]);
const FIELDS = fieldNames(PLACEHOLDER_BLOCKS, fieldsOf);

console.log("1. unfilled blanks");
check("the library's blank names", FIELDS.includes("moving party") && FIELDS.includes("case number"), true);
const filled = fill(PLACEHOLDER_BLOCKS.find((b) => b.id === "ph-bp-notice").text, {}).text;
check("a block inserted with its blank empty", pairs(filled, { fields: FIELDS }), [["note", "[Placeholder. Replace this with your closing paragraph.]"], ["field", "[Moving party]"]]);
check("whatever its capitals and spacing", pairs("By [moving  PARTY] and {{Opposing party}}.", { fields: FIELDS }), [["field", "[moving PARTY]"], ["field", "{{Opposing party}}"]]);
check("a bracket that is no blank of the library is the ruling's own", pairs("Roe said \"[the vehicle] was [s]old\" to Doe.", { fields: FIELDS }), []);

console.log("2. empty brackets");
check("empty, spaced, underscored, questioned", pairs("See [ ] and [] and [___] and [?] and ( ) and (??)."), [["empty", "[ ]"], ["empty", "[]"], ["empty", "[___]"], ["empty", "[?]"], ["empty", "( )"], ["empty", "(??)"]]);

console.log("3. bracketed notes");
check("the marker a deadline carries", pairs("Opposition is due March 3, 2027 [DATE CHECK]."), [["note", "[DATE CHECK]"]]);
check("notes by their first word, whatever the capitals", pairs("Doe argues X. [cite] The court [add cite to Roe decl.] agrees [Confirm: 15 or 16 days?] [need record cite]."),
  [["note", "[cite]"], ["note", "[add cite to Roe decl.]"], ["note", "[Confirm: 15 or 16 days?]"], ["note", "[need record cite]"]]);
check("any bracket all in capitals", pairs("[RECORD] and [NOTE TO SELF] but not [A] or [T]he."), [["note", "[RECORD]"], ["note", "[NOTE TO SELF]"]]);
check("a ruling's own brackets are left alone", pairs("The [PROPOSED] Order, \"teh [sic]\", [citation], [Citations.], [¶], [fn. omitted], [emphasis added], [EXHIBIT 7], [UMF 12]."), []);
check("\"citation\" is not \"cite\"", pairs("[citation omitted] [cites omitted]"), [["note", "[cites omitted]"]]);

console.log("4. what Word leaves");
check("an empty content control, a broken cross-reference, a merge field", pairs("Dated: Click or tap to enter a date.\nSee Error! Reference source not found. and «Case_Number» and Click or tap here to enter text."),
  [["word", "Click or tap to enter a date."], ["word", "Error! Reference source not found."], ["word", "«Case_Number»"], ["word", "Click or tap here to enter text."]]);

console.log("5. the owner's markers");
check("the list PDF+ starts with", DEFAULT_CUSTOM, ["DATE CHECK"]);
check("bare, whatever the capitals; the bracketed one is the note", pairs("due March 3 date check, and [DATE CHECK]"), [["custom", "date check"], ["note", "[DATE CHECK]"]]);
check("his own, as a whole word", pairs("ZZZ here, not in PIZZZA; pin? here", { custom: ["ZZZ", "pin?"] }), [["custom", "ZZZ"], ["custom", "pin?"]]);
check("no markers", pairs("date check", { custom: [] }), []);

console.log("6. TK and XX");
check("TK, TBD, TODO standing alone, in capitals", pairs("Filed on TK. Amount TBD; TODO. Not ATK, tk, or TKO."), [["tk", "TK"], ["tk", "TBD"], ["tk", "TODO"]]);
check("XX alone and against digits", pairs("On XX/XX/2026 Doe paid $XX,XXX at page XX; xxx too. Not XXI or Dixxon."),
  [["xx", "XX"], ["xx", "XX"], ["xx", "XX"], ["xx", "XXX"], ["xx", "XX"], ["xx", "xxx"]]);
check("a Roman numeral behind its lead-in is no leftover", pairs("Article XX, Title XXX, Vol. XX, Exhibit XX and § XX."), []);
check("one find a place: [XX] is the note, not also XX", pairs("See [XX] and [TK]."), [["note", "[XX]"], ["note", "[TK]"]]);

console.log("7. blanks");
check("a run of underscores or question marks", pairs("Signed ______ on ?? at 5__ and why?"), [["blank", "______"], ["blank", "??"]]);

console.log("8. highlighted text");
check("a style that highlights", ["background:yellow;mso-highlight:yellow", "mso-highlight:none", "background: #FFFF00", "background:white", "color:red", "background-color: rgb(255, 255, 0)"].map(styleHighlights), [true, false, true, false, false, true]);
check("neighbouring pieces are one run", highlightRuns([{ text: "The " }, { text: "fee ", highlighted: true }, { text: " " }, { text: "award", highlighted: true }, { text: " stands. " }, { text: "Maybe", highlighted: true }]), ["fee  award", "Maybe"]);
check("placed where it stands, in order", pairs("The fee award stands. The fee award is $500.", { highlights: ["fee award", "fee award"] }).concat(scan("The fee award stands. The fee award is $500.", { highlights: ["fee award", "fee award"] }).finds.map((f) => f.index)),
  [["highlight", "fee award"], ["highlight", "fee award"], 4, 26]);
check("one the text does not hold is still listed", pairs("Plain.", { highlights: ["gone"] }), [["highlight", "gone"]]);

console.log("9. the words round a find, the head, and the lists");
const T = "First line.\nThe opposition was due on XX, and Doe filed nothing before the hearing on the demurrer set in this department for that day.\nLast.";
const f = scan(T).finds[0];
check("on its own line, the far side cut at a word", [f.before, f.after], ["The opposition was due on ", ", and Doe filed nothing before the hearing on the demurrer set in…"]);
check("contextOf at a line's ends", contextOf("ab [ ]\ncd", 3, 6), { before: "ab ", after: "" });
const r = scan("A [ ] B TK C [CITE] D [cite]");
check("counts and the head", [r.counts, summary(r), r.words], [{ empty: 1, tk: 1, note: 2 }, "4 leftovers: 1 empty brackets, 2 bracketed notes, 1 TK / TBD.", 9]);
check("a clean draft", [summary(scan("The demurrer is sustained.")), scan("").finds], ["Nothing left over.", []]);
check("a text never to flag is left out, and counted", [pairs("XX and [CITE] and xx", { ignore: ["xx", "[cite]"] }), scan("XX and [CITE]", { ignore: ["xx", "[cite]"] }).ignored], [[], 2]);
check("the list as kept", normalizeList(" a \n\nB\na\n"), ["a", "B"]);
check("…from what was stored", normalizeList('["x"," y ",3,""]'), ["x", "y", "3"]);
check("a draft's first words", opening("TENTATIVE   RULING\n\nThe demurrer of Acme Corp. is sustained.", 30), "TENTATIVE RULING The demurrer…");
check("every kind has a name", Object.values(KINDS).every(Boolean), true);
check("Windows line ends and hard spaces", pairs("a\r\n[ ]\r\nb"), [["empty", "[ ]"]]);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
