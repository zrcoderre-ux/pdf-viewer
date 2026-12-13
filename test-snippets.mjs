// Tests for the text blocks (viewer/snippets.js): a block's blanks, filling
// them, what a hearing fills, the search, the library kept, merged and
// exported, and the typed blanks remembered by hearing.
//
// Run: node test-snippets.mjs   (from the repo root). Every name is invented.

import { fieldsOf, fill, longDate, hearingEntry, hearingEntries, hearingLabel, autoValue, startValues, normalizeLibrary, normalizeBlock, isLibraryText, exportText, mergeLibraries, search, rememberValues, typedFor, PLACEHOLDER_BLOCKS, VALUES_MAX, LIBRARY_FILE, SKELETON_BLOCKS, SKELETON_GROUP, withSkeletons, skeletonRemoved, restoreSkeletons, skeletonFor, skeletonFirst, isBuiltInSkeleton } from "./viewer/snippets.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}
const NOW = new Date(2026, 11, 13, 9, 0).getTime();
const DAY = new Date(2026, 11, 14).getTime();

console.log("1. a block's blanks");
const T = "{{Moving party}} demurs to the {{ Pleading | Complaint }} of {{Opposing party}}. {{moving  PARTY}} filed it. {{}} {{ }}";
check("in order, once each, whatever the capitals", fieldsOf(T).map((f) => f.name), ["Moving party", "Pleading", "Opposing party"]);
check("the value a blank offers", fieldsOf(T).map((f) => f.def), ["", "Complaint", ""]);
check("a later offer fills an earlier blank that had none", fieldsOf("{{A}} {{A|x}}"), [{ name: "A", key: "a", def: "x" }]);
check("no blanks", fieldsOf("Plain text {single} braces."), []);

console.log("2. filling");
const f1 = fill("{{Moving party}} demurs to the {{Pleading|Complaint}} of {{Opposing party}}.\r\n\r\nSee *{{Case name}}*.", { "moving PARTY": "Acme Corp.", Pleading: "First Amended Complaint", "case name": "Acme v. Globex" });
check("the text, a blank left empty standing as [its name]", f1.text, "Acme Corp. demurs to the First Amended Complaint of [Opposing party].\n\nSee Acme v. Globex.");
check("…and named", f1.missing, ["Opposing party"]);
check("the same for Word: paragraphs and italics", f1.html, "<p>Acme Corp. demurs to the First Amended Complaint of [Opposing party].</p><p>See <i>Acme v. Globex</i>.</p>");
check("an offered value is not used unless it is in the blank", fill("{{P|Complaint}}", {}).text, "[P]");
check("a typed value is escaped for Word", fill("{{A}}", { A: "<b>R&D</b>" }).html, "<p>&lt;b&gt;R&amp;D&lt;/b&gt;</p>");
check("a row of stars is not italics", fill("a\n* * *\nb 5 * 3 * 2", {}).text, "a\n* * *\nb 5 * 3 * 2");
check("a line break inside a paragraph", fill("a\nb", {}).html, "<p>a<br>b</p>");
check("a value's last period and the sentence's are one", fill("of {{A}}. {{A}} and {{B}}... *{{A}}*.", { A: "Acme Corp.", B: "x." }).text, "of Acme Corp. Acme Corp. and x... Acme Corp.");
check("one blank named twice is filled twice", fill("{{A}} and {{a}}", { A: "x" }).text, "x and x");

console.log("3. what a hearing fills");
const H = hearingEntry({ caseName: "25STCV12345  Acme Corp. v. Globex, Inc.", caseNumber: "25STCV12345", motion: " Demurrer ", date: DAY });
check("the case name without its number", H.caseName, "Acme Corp. v. Globex, Inc.");
check("a number in brackets after the name", hearingEntry({ caseName: "Doe v. Roe (24STCV00777)", caseNumber: "24STCV00777", date: DAY }).caseName, "Doe v. Roe");
check("no case at all: no entry", hearingEntry({ motion: "x" }), null);
check("the day in words", longDate(DAY), "December 14, 2026");
check("no day", longDate(0), "");
check("its label", hearingLabel(H), "Dec 14 · 25STCV12345 · Acme Corp. v. Globex, Inc. · Demurrer");
check("blanks it answers", ["Case name", "case number", "Motion type", "Hearing date", "Moving party"].map((n) => autoValue(n, H, NOW)), ["Acme Corp. v. Globex, Inc.", "25STCV12345", "Demurrer", "December 14, 2026", ""]);
check("today", autoValue("Today", null, NOW), "December 13, 2026");
check("no hearing: nothing but the day", autoValue("Case name", null, NOW), "");
check("the list: once each, soonest first", hearingEntries([{ caseName: "B v. C", date: DAY + 86400000 }, { caseName: "A v. B", date: DAY }, { caseName: "A v. B", date: DAY }, {}]).map((e) => e.caseName), ["A v. B", "B v. C"]);

console.log("4. what each blank starts as");
const sv = startValues("{{Moving party}} {{Motion}} {{Pleading|Complaint}} {{Today}} {{Other}}", { hearing: H, typed: { "moving party": "Acme Corp." }, now: NOW });
check("typed before, the hearing, the block's offer, the day, nothing", sv.map((f) => [f.value, f.from]), [["Acme Corp.", "typed"], ["Demurrer", "hearing"], ["Complaint", "block"], ["December 13, 2026", "day"], ["", ""]]);
check("what was typed for this hearing wins over the sheet's wording", startValues("{{Motion}}", { hearing: H, typed: { motion: "Demurrer to the First Amended Complaint" } })[0].value, "Demurrer to the First Amended Complaint");
check("today is never yesterday's", startValues("{{Today}}", { typed: { today: "December 1, 2026" }, now: NOW })[0].value, "December 13, 2026");

console.log("5. the library");
const lib = normalizeLibrary({ blocks: [{ id: "a", name: "  Demurrer  standard ", abbr: "LS Dem", group: "Legal standard", text: "x {{A}}" }, { id: "a", name: "Second", text: "y" }, { name: "", text: "z" }, { name: "No text", text: "  " }, null, 7] });
check("named, with text; the rest left out", lib.blocks.map((b) => b.name), ["Demurrer standard", "Second"]);
check("a short name is lower case, no spaces", lib.blocks[0].abbr, "lsdem");
check("two blocks never share an id", lib.blocks[0].id !== lib.blocks[1].id, true);
check("a bare list is a library too", normalizeLibrary([{ name: "n", text: "t" }]).blocks.length, 1);
check("not a library", [isLibraryText("{nope"), isLibraryText('{"a":1}'), isLibraryText("[]"), isLibraryText('{"blocks":[]}')], [false, false, true, true]);
check("nothing stored: empty", normalizeLibrary(null).blocks, []);
const back = normalizeLibrary(exportText(lib));
check("export and read back", back.blocks, lib.blocks);
check("the file names itself", JSON.parse(exportText(lib)).file, LIBRARY_FILE);
const merged = mergeLibraries(lib, { blocks: [{ name: "demurrer STANDARD", text: "new" }, { name: "Third", text: "t" }] });
check("an import replaces a block of the same name and adds the rest", [merged.added, merged.replaced, merged.lib.blocks.map((b) => b.name + ":" + b.text)], [1, 1, ["demurrer STANDARD:new", "Second:y", "Third:t"]]);
check("…the replaced block keeps its id", merged.lib.blocks[0].id, "a");
check("a block too long is cut, not refused", normalizeBlock({ name: "n".repeat(500), text: "t" }).name.length, 120);

console.log("6. the search");
const blocks = normalizeLibrary({ blocks: [
  { name: "Summary judgment", abbr: "lsmsj", group: "Legal standard", text: "burden" },
  { name: "Demurrer", abbr: "lsdem", group: "Legal standard", text: "pleading" },
  { name: "Meet and confer", abbr: "bpmc", group: "Boilerplate", text: "demurrer conference" },
  { name: "Motion to strike", abbr: "lsmts", group: "Legal standard", text: "strike" },
] }).blocks;
check("nothing typed: all, by group then name", search(blocks, "").map((b) => b.name), ["Meet and confer", "Demurrer", "Motion to strike", "Summary judgment"]);
check("a short name typed whole is first", search(blocks, "lsdem").map((b) => b.name), ["Demurrer"]);
check("the start of a short name", search(blocks, "ls").map((b) => b.name), ["Demurrer", "Motion to strike", "Summary judgment"]);
check("a name before a block that only mentions the word", search(blocks, "demurrer").map((b) => b.name), ["Demurrer", "Meet and confer"]);
check("word starts, in any order", search(blocks, "str mot").map((b) => b.name), ["Motion to strike"]);
check("the group's words count", search(blocks, "boiler").map((b) => b.name), ["Meet and confer"]);
check("nothing found", search(blocks, "zzz"), []);

console.log("7. typed blanks remembered by hearing");
let store = rememberValues({}, H.key, [{ key: "moving party", value: " Acme Corp. ", from: "typed" }, { key: "motion", value: "Demurrer", from: "hearing" }, { key: "today", value: "x", from: "day" }, { key: "other", value: "", from: "" }], NOW);
check("what was typed, not what the hearing or the day gave", typedFor(store, H.key), { "moving party": "Acme Corp." });
store = rememberValues(store, H.key, [{ key: "moving party", value: "", from: "typed" }, { key: "pleading", value: "Complaint", from: "block" }], NOW + 1);
check("a blank emptied is forgotten; another block's blanks are added", typedFor(store, H.key), { pleading: "Complaint" });
check("no hearing chosen: nothing kept, so no name crosses to another case", rememberValues({}, "", [{ key: "moving party", value: "Acme Corp.", from: "typed" }], NOW), {});
check("another hearing has none of it", typedFor(store, "OTHER|0|"), {});
let many = {};
for (let i = 0; i < VALUES_MAX + 5; i++) many = rememberValues(many, "K" + i, [{ key: "a", value: "v", from: "typed" }], NOW + i);
check("the newest hearings are kept", [Object.keys(many).length, "K0" in many, ("K" + (VALUES_MAX + 4)) in many], [VALUES_MAX, false, true]);
check("a store that is not one", rememberValues("junk", "", []), {});

console.log("8. the blocks PDF+ starts with");
const ph = normalizeLibrary({ blocks: PLACEHOLDER_BLOCKS }).blocks;
check("all kept as written", ph.length, PLACEHOLDER_BLOCKS.length);
check("each says it is a placeholder", ph.every((b) => /placeholder/i.test(b.name) && /^\[Placeholder\./.test(b.text)), true);
check("each has a short name of its own", new Set(ph.map((b) => b.abbr)).size, ph.length);
check("none cites anything", ph.some((b) => /§|\bCal\.|\bCode\b|\d{4}\)/.test(b.text)), false);

console.log("9. bold and underlining, for a skeleton's headings");
const marks = fill("**NATURE OF PROCEEDINGS:** Hearing on *Demurrer*.\n\nI. __Protected Activity__\n\nSign: ________ and * * *", {});
check("Word gets them", marks.html, "<p><b>NATURE OF PROCEEDINGS:</b> Hearing on <i>Demurrer</i>.</p><p>I. <u>Protected Activity</u></p><p>Sign: ________ and * * *</p>");
check("the text has no marks, and a signature line stays", marks.text, "NATURE OF PROCEEDINGS: Hearing on Demurrer.\n\nI. Protected Activity\n\nSign: ________ and * * *");

console.log("10. tentative skeletons");
const sks = normalizeLibrary({ blocks: SKELETON_BLOCKS }).blocks;
check("all kept as written, in their group", [sks.length, sks.every((b) => b.group === SKELETON_GROUP && isBuiltInSkeleton(b.id))], [SKELETON_BLOCKS.length, true]);
check("each has a short name of its own, and none a placeholder's", new Set(sks.map((b) => b.abbr).concat(ph.map((b) => b.abbr))).size, sks.length + ph.length);
const ORDER = ["NATURE OF PROCEEDINGS", "BACKGROUND", "REQUEST FOR JUDICIAL NOTICE", "LEGAL STANDARD", "CONCLUSION"];
check("the sections in the owner's order", sks.every((b) => { const t = fill(b.text, {}).text; let at = -1; return ORDER.every((h) => { const i = t.indexOf(h, at + 1); const ok = i > at; at = i; return ok; }); }), true);
check("the disposition line right under NATURE OF PROCEEDINGS, and again as the CONCLUSION, word for word", sks.every((b) => { const ps = fill(b.text, {}).text.split("\n\n"); return /^The .+ is \[ \]/.test(ps[1]) && ps[ps.length - 1] === ps[1] && ps[ps.length - 2] === "CONCLUSION"; }), true);
check("ANALYSIS, or the two sections of a combined matter", sks.map((b) => /\n\nANALYSIS\n\n/.test(b.text) ? "A" : /\n\nDEMURRER\n\n[^]*\n\nMOTION TO STRIKE\n\n/.test(b.text) ? "D+S" : "?").join(" "), "A A D+S A A A A A A A");
check("objections only where there is evidence", sks.filter((b) => !/EVIDENTIARY OBJECTIONS/.test(b.text)).map((b) => b.id), ["sk-dem", "sk-mts", "sk-dem-mts"]);
check("only NATURE OF PROCEEDINGS is bold", sks.every((b) => (fill(b.text, {}).html.match(/<b>[^<]*<\/b>/g) || []).join() === "<b>NATURE OF PROCEEDINGS:</b>"), true);
check("they state no law: no case, no section number, no year", sks.some((b) => /§\s*\d|\bCal\.|\d{4}\)|\bv\.\s/.test(b.text)), false);
check("Enter alone inserts one: every blank but a hearing's has a value offered", sks.every((b) => startValues(b.text, {}).every((f) => f.value || f.key === "motion")), true);
check("the roles as the house writes the filings", fill(sks[0].text, Object.fromEntries(startValues(sks[0].text, {}).map((f) => [f.key, f.value]))).text.includes("Defendant filed a Demurrer. Plaintiff filed an Opposition."), true);
const other = sks.find((b) => b.id === "sk-other");
check("another motion is named from the hearing", fill(other.text, Object.fromEntries(startValues(other.text, { hearing: { motion: "Motion to Compel Further Responses" } }).map((f) => [f.key, f.value]))).text.split("\n\n").slice(0, 2), ["NATURE OF PROCEEDINGS: Hearing on Motion to Compel Further Responses.", "The Motion to Compel Further Responses is [ ]."]);

console.log("11. the skeletons in the library");
const mine = { blocks: [{ id: "x1", name: "Mine", group: "Boilerplate", text: "Mine." }] };
const withSk = withSkeletons(mine);
check("always there, beside the owner's blocks", [withSk.blocks.length, withSk.blocks[0].name], [1 + SKELETON_BLOCKS.length, "Mine"]);
check("adding twice adds none", withSkeletons(withSk).blocks.length, withSk.blocks.length);
const edited = withSkeletons({ blocks: [{ id: "sk-dem", name: "Demurrer", group: SKELETON_GROUP, abbr: "skdem", text: "My own sections." }] });
check("one the owner edited is left as he wrote it", [edited.blocks.find((b) => b.id === "sk-dem").text, edited.blocks.length], ["My own sections.", SKELETON_BLOCKS.length]);
const gone = skeletonRemoved(withSk, "sk-fees");
check("one deleted stays gone", [gone.removed, withSkeletons(JSON.stringify(gone)).blocks.some((b) => b.id === "sk-fees")], [["sk-fees"], false]);
check("…through an import", withSkeletons(mergeLibraries(gone, { blocks: [{ name: "New", text: "New." }] }).lib).blocks.some((b) => b.id === "sk-fees"), false);
check("a block of the owner's deleted is not noted", skeletonRemoved(withSk, "x1").removed, undefined);
const shipped = restoreSkeletons(withSkeletons(JSON.stringify(skeletonRemoved(edited, "sk-fees"))));
check("Restore: as shipped, the deleted one back, the owner's blocks kept", [shipped.blocks.find((b) => b.id === "sk-dem").text === SKELETON_BLOCKS[0].text, shipped.blocks.some((b) => b.id === "sk-fees"), shipped.removed, restoreSkeletons(withSk).blocks[0].name], [true, true, undefined, "Mine"]);
check("the file Export writes carries them", JSON.parse(exportText(withSk)).blocks.length, withSk.blocks.length);

console.log("12. the skeleton for a hearing's motion");
check("by the sheet's wording", ["Demurrer", "Dem", "DEMURRER - WITH MOTION TO STRIKE", "Dem/MTS", "Motion to Strike", "Motion to Strike or Tax Costs", "MSJ", "Motion for Summary Judgment or, in the Alternative, Summary Adjudication", "Motion for Summary Adjudication", "Special Motion to Strike (anti-SLAPP)", "Motion to Compel Arbitration", "Motion to Compel Further Responses", "Motion for Attorney Fees", "Motion for Attorney's Fees", "Motion to Vacate Default", "Motion to Set Aside/Vacate Default Judgment", "Demand for Jury", ""].map(skeletonFor),
  ["sk-dem", "sk-dem", "sk-dem-mts", "sk-dem-mts", "sk-mts", "sk-other", "sk-msj", "sk-msj", "sk-msa", "sk-slapp", "sk-arb", "sk-other", "sk-fees", "sk-fees", "sk-setaside", "sk-setaside", "sk-other", ""]);
const all = search(withSk.blocks, "");
check("it is listed first of the skeletons, the rest where they stood", [skeletonFirst(all, "sk-msj").map((b) => b.id).slice(0, 3), skeletonFirst(all, "sk-msj").length], [["x1", "sk-msj", all[1].id], all.length]);
check("no hearing, or a skeleton deleted: the list as it was", [skeletonFirst(all, "").map((b) => b.id), skeletonFirst(all, "sk-nope").map((b) => b.id)], [all.map((b) => b.id), all.map((b) => b.id)]);
check("the key's search finds the skeletons and nothing else", search(withSk.blocks, "skeleton").length, SKELETON_BLOCKS.length);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
