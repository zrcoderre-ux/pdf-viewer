// Tests for the motion guide (viewer/motion-guide.js): an outline read into
// steps and questions, the rows a hearing's answers lead to, ticks and
// answers kept by hearing, the guides kept, exported, read back and merged,
// the guide a hearing's motion picks, the block a step names, and the
// starter guides (every one reads, names blocks PDF+ ships, states no law).
//
// Run: node test-motion-guide.mjs   (from the repo root). Every name is invented.

import * as G from "./viewer/motion-guide.js";
import { PLACEHOLDER_BLOCKS, SKELETON_BLOCKS, withSkeletons } from "./viewer/snippets.js";

let fails = 0, passes = 0;
function check(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passes++; else fails++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) { console.log(`        got : ${JSON.stringify(got)}`); console.log(`        want: ${JSON.stringify(want)}`); }
}

console.log("1. an outline");
const T = `stray line before any step
- Read the papers
  Both sides.
  More of the note.
  block: lsdem, bpmc
  Guide: Demurrer notes | https://claude.ai/project/abc
  guide: Loose notes
  skill: cite-worksheet
  Claude: record-verification | Audit this draft against the papers.
? Is a motion to strike set with it?
  - Use the combined skeleton
    block: skdms
  ? Are punitive damages at issue?
    - Address them
  - Rule on both
  no:
  - Use the demurrer's own
- Finish
\t- A sub-step
- Finish`;
const O = G.parseOutline(T);
check("top level: step, question, step, step", O.map((x) => x.kind), ["step", "ask", "step", "step"]);
check("a step's note, its lines kept", O[0].note, "Both sides.\nMore of the note.");
check("its blocks", O[0].blocks, ["lsdem", "bpmc"]);
check("its guides, with and without an address", O[0].guides, [{ title: "Demurrer notes", target: "https://claude.ai/project/abc" }, { title: "Loose notes", target: "" }]);
check("its Claude skills, with and without words of its own", O[0].skills, [{ name: "cite-worksheet", prompt: "" }, { name: "record-verification", prompt: "Audit this draft against the papers." }]);
check("what is copied for each", O[0].skills.map(G.skillPrompt), ["Use the cite-worksheet skill.", "Audit this draft against the papers."]);
check("the Claude page opened: his project, never another site", ["https://claude.ai/project/abc", " https://claude.ai/chat/x ", "https://claude.ai/", "https://example.com/project/abc", "http://claude.ai/project/abc", "", null].map(G.claudeAddress), ["https://claude.ai/project/abc", "https://claude.ai/chat/x", G.CLAUDE_DEFAULT, G.CLAUDE_DEFAULT, G.CLAUDE_DEFAULT, G.CLAUDE_DEFAULT, G.CLAUDE_DEFAULT]);
check("a question's Yes steps", O[1].yes.map((x) => x.text), ["Use the combined skeleton", "Are punitive damages at issue?", "Rule on both"]);
check("a question under a question", O[1].yes[1].yes.map((x) => x.text), ["Address them"]);
check("its No steps", O[1].no.map((x) => x.text), ["Use the demurrer's own"]);
check("a block on a step under a question", O[1].yes[0].blocks, ["skdms"]);
check("a tab indents: a sub-step", O[2].items.map((x) => x.text), ["A sub-step"]);
check("the same words twice: two ids", O[2].id !== O[3].id && O[3].id === O[2].id + "-2", true);
check("an id is the words', so a line edited elsewhere keeps its tick", G.parseOutline("- New first\n" + T)[1].id, O[0].id);
check("a bare address is its own title", G.guideRef("https://claude.ai/x"), { title: "https://claude.ai/x", target: "https://claude.ai/x" });
check("what opens: a web page only", ["https://claude.ai/x", "http://a.b", "file:///c:/x", "C:\\x.docx", "javascript:alert(1)", ""].map(G.isWebTarget), [true, true, false, false, false, false]);
check("no: at the question's own indent is forgiven", G.parseOutline("? Q\n  - a\nno:\n  - b")[0].no.map((x) => x.text), ["b"]);
check("yes: goes back", G.parseOutline("? Q\n  no:\n  - b\n  yes:\n  - a")[0].yes.map((x) => x.text), ["a"]);
check("no: belongs to the question whose steps it stands among", (() => { const q = G.parseOutline("? Q1\n  ? Q2\n    - a\n  no:\n  - b")[0]; return [q.no.map((x) => x.text), q.yes[0].no.length]; })(), [["b"], 0]);
check("nothing: nothing", G.parseOutline(""), []);
check("every item", G.allItems(O).length, 10);

console.log("2. the rows the answers lead to");
const text = (st) => G.rows(O, st).map((r) => "  ".repeat(r.depth) + r.item.text);
check("unanswered: the question, not its steps", text({}), ["Read the papers", "Is a motion to strike set with it?", "Finish", "  A sub-step", "Finish"]);
let st = G.answer({}, O[1].id, "yes");
check("Yes: its steps, and the question under it", text(st), ["Read the papers", "Is a motion to strike set with it?", "  Use the combined skeleton", "  Are punitive damages at issue?", "  Rule on both", "Finish", "  A sub-step", "Finish"]);
st = G.answer(st, O[1].yes[1].id, "yes");
check("…answered Yes in turn", text(st).includes("    Address them"), true);
check("No: the other steps", text(G.answer(st, O[1].id, "no")), ["Read the papers", "Is a motion to strike set with it?", "  Use the demurrer's own", "Finish", "  A sub-step", "Finish"]);
check("the same answer again takes it back", G.answer(st, O[1].id, "yes").ans[O[1].id], undefined);
st = G.tick(st, O[0].id);
check("a tick", G.rows(O, st)[0].done, true);
check("…turned over", G.rows(O, G.tick(st, O[0].id))[0].done, false);
const p = G.progress(O, st);
check("how far: a question answered counts as done", [p.done, p.total, p.steps, p.asks], [3, 9, 7, 2]);
check("the first thing still to do", p.open.item.text, "Use the combined skeleton");
check("as it is said", [G.progressLabel(p), G.progressLabel({ done: 4, total: 4 }), G.progressLabel({ done: 0, total: 0 })], ["3 of 9", "All 4 done", ""]);
check("a tick under an answer taken back is not counted, and is kept", (() => { const s = G.tick(st, O[1].yes[0].id); const back = G.answer(s, O[1].id, ""); return [G.progress(O, back).done, G.progress(O, G.answer(back, O[1].id, "yes")).done]; })(), [1, 4]);
check("a state is cleaned", G.normalizeState({ done: ["a", "a", 7], ans: { q: "yes", r: "maybe" } }), { done: ["a"], ans: { q: "yes" } });

console.log("2b. scenarios: beside the steps, shown once at issue");
const SC = G.parseOutline("- Essential one\n+ Late paper\n  block: bplate\n  - Decide whether to consider it\n  ? Was leave asked?\n    - Rule on it\n- Essential two\n+ Uncertainty\n  A note.\n  - Address it\n    block: lsunc");
const ANY = G.parseOutline("+ Late paper\n  - The generic one\n+ Sanctions requested\n  - Decide sanctions");
check("a scenario is not among the steps", G.rows(SC, {}).map((r) => r.item.text), ["Essential one", "Essential two"]);
check("the scenarios, their notes and blocks", G.scenarios(SC).map((x) => [x.text, x.note, x.blocks]), [["Late paper", "", ["bplate"]], ["Uncertainty", "A note.", []]]);
let ss = {};
check("listed: this motion's, then every motion's, one of the same words once", G.scenarioList(SC, ANY, ss).map((x) => [x.item.text, x.any, x.on]), [["Late paper", false, false], ["Uncertainty", false, false], ["Sanctions requested", true, false]]);
check("not at issue: nothing counted", [G.progress(SC, ss, ANY).total, G.progress(SC, ss, ANY).done], [2, 0]);
ss = G.setOn(ss, G.scenarios(SC)[0].id);
check("at issue: its steps show, a question under it too", G.scenarioList(SC, ANY, ss)[0].rows.map((r) => r.item.text), ["Decide whether to consider it", "Was leave asked?"]);
check("…and count", G.progress(SC, ss, ANY).total, 4);
ss = G.tick(G.setOn(ss, G.scenarios(ANY)[1].id), G.scenarios(ANY)[1].items[0].id);
check("an every-motion scenario at issue counts, its tick too", [G.progress(SC, ss, ANY).total, G.progress(SC, ss, ANY).done, ss.on.length], [5, 1, 2]);
check("the first thing to do is a step of the list, not a scenario's", G.progress(SC, ss, ANY).open.item.text, "Essential one");
ss = G.setOn(ss, G.scenarios(ANY)[1].id);
check("taken off: not counted, its tick kept for if it comes back", [G.progress(SC, ss, ANY).total, ss.done.length, G.isOn(ss, G.scenarios(ANY)[1].id)], [4, 1, false]);
check("ticks and answers keep what is at issue", [G.tick(ss, "x").on.length, G.answer(ss, "q", "yes").on.length], [1, 1]);
check("found by a word of the title, a step, a note or a block", ["late", "consider", "note", "lsunc", "sanct dec", "zzz"].map((q) => G.findScenarios(G.scenarioList(SC, ANY, {}), q).map((x) => x.item.text)), [["Late paper"], ["Late paper"], ["Uncertainty"], ["Uncertainty"], ["Sanctions requested"], []]);
check("a state with only a scenario at issue is kept", Object.keys(G.keepState({}, "k", G.setOn({}, "x1"))), ["k"]);

console.log("3. kept by hearing");
const K1 = G.stateKey("25STCV00001|1|demurrer", "mg-dem"), K2 = G.stateKey("25STCV00002|1|demurrer", "mg-dem");
let store = G.keepState({}, K1, st, 1000);
check("one hearing's ticks", G.stateFor(JSON.stringify(store), K1).done, [O[0].id]);
check("…are never another's", G.stateFor(store, K2), { done: [], ans: {} });
check("no hearing has a key of its own", G.stateKey("", "mg-dem"), "-::mg-dem");
check("Start over leaves no entry", Object.keys(G.keepState(store, K1, { done: [], ans: {} })), []);
let many = {};
for (let i = 0; i < G.STATE_MAX + 5; i++) many = G.keepState(many, "h" + i, { done: ["x"] }, i);
check("the newest kept", [Object.keys(many).length, "h0" in many, ("h" + (G.STATE_MAX + 4)) in many], [G.STATE_MAX, false, true]);

console.log("4. the guides kept");
const lib = G.normalizeGuides({ guides: [{ id: "a", name: "  My  guide ", for: "sk-dem", text: "- One\r\n- Two  \n\n" }, { id: "a", name: "Second", text: "? Q" }, { name: "", text: "- x" }, { name: "No steps", text: "just words" }, null] });
check("named, with a step; the rest left out", lib.guides.map((g) => [g.name, g.for, g.text]), [["My guide", "sk-dem", "- One\n- Two"], ["Second", "", "? Q"]]);
check("ids are unique", new Set(lib.guides.map((g) => g.id)).size, 2);
const file = G.exportGuides(lib);
check("the file: plain text", file, "# My guide\nfor: sk-dem\n\n- One\n- Two\n\n# Second\n\n? Q\n");
check("read back", G.readGuidesText("\uFEFFnotes above\r\n" + file).map((g) => [g.name, g.for, G.parseOutline(g.text).length]), [["My guide", "sk-dem", 2], ["Second", "", 1]]);
check("a file with no guide", G.readGuidesText("- a step with no name over it\n# Name only"), []);
const m = G.mergeGuides(lib, G.readGuidesText("# my GUIDE\n- One\n- Three\n# Third\n- x"));
check("merged: the same name replaces and keeps its id and motion, another is added", [m.added, m.replaced, m.lib.guides.map((g) => g.name), m.lib.guides[0].id, m.lib.guides[0].for], [1, 1, ["my GUIDE", "Second", "Third"], "a", "sk-dem"]);
check("…and a tick on a step whose words did not change holds", G.parseOutline(m.lib.guides[0].text)[0].id, G.parseOutline(lib.guides[0].text)[0].id);
check("every exported starter reads back as it was", G.readGuidesText(G.exportGuides({ guides: G.STARTER_GUIDES })).map((g) => g.text), G.STARTER_GUIDES.map((g) => g.text));

console.log("5. the starters, always there");
const W = G.withStarters({ guides: [] });
check("all of them", W.guides.map((g) => g.id), G.STARTER_GUIDES.map((g) => g.id));
check("one for every skeleton, and the every-motion guide last", G.STARTER_GUIDES.map((g) => g.for), SKELETON_BLOCKS.map((b) => b.id).concat("any"));
const edited = G.withStarters({ guides: [{ id: "mg-dem", name: "Demurrer", for: "sk-dem", text: "- Mine" }] });
check("one the owner edited is his", [edited.guides.find((g) => g.id === "mg-dem").text, G.isUnchangedStarter(edited.guides.find((g) => g.id === "mg-dem")), G.isUnchangedStarter(W.guides[0])], ["- Mine", false, true]);
const gone = G.guideRemoved(W, "mg-dem");
check("one he deleted stays gone", [G.withStarters(gone).guides.some((g) => g.id === "mg-dem"), gone.removed], [false, ["mg-dem"]]);
check("his own deleted is just gone", G.guideRemoved(lib, "a").removed, undefined);
const back = G.restoreStarters({ guides: edited.guides.concat({ id: "own", name: "Own", text: "- x" }), removed: ["mg-mts"] });
const kept = G.forStorage({ guides: edited.guides.concat({ id: "own", name: "Own", text: "- x" }), removed: ["mg-mts"] });
check("stored: only what is his (an edited starter, his own, what he deleted)", [kept.guides.map((g) => g.id), kept.removed], [["mg-dem", "own"], ["mg-mts"]]);
check("…so the rest are a later PDF+'s wording when read back", G.withStarters(kept).guides.filter((g) => G.isUnchangedStarter(g)).length, G.STARTER_GUIDES.length - 2);
check("restore: as shipped, his own kept", [G.isUnchangedStarter(back.guides.find((g) => g.id === "mg-dem")), back.guides.some((g) => g.id === "mg-mts"), back.guides.some((g) => g.id === "own"), back.removed], [true, true, true, undefined]);

console.log("6. the guide a hearing's motion picks");
const pick = (mo) => (G.guideFor(W.guides, mo) || { id: null }).id;
check("by the sheet's wording", ["Demurrer", "Dem - with Motion to Strike", "MSJ", "Motion for Summary Adjudication", "Special Motion to Strike (anti-SLAPP)", "Motion to Compel Arbitration", "Motion for Attorney Fees", "Motion to Set Aside Default", "Motion to Tax Costs", ""].map(pick),
  ["mg-dem", "mg-dem-mts", "mg-msj", "mg-msa", "mg-slapp", "mg-arb", "mg-fees", "mg-setaside", "mg-other", null]);
check("his own guide for a motion wins where the starter is deleted", G.guideFor(G.guideRemoved(W, "mg-dem").guides.concat({ id: "x", name: "X", for: "sk-dem", text: "- a" }), "Demurrer").id, "x");
check("the every-motion guide is never a hearing's, and is listed last", [G.anyGuide(W.guides).id, G.sortGuides(W.guides).pop().id, ["Demurrer", "anything", "any"].map(pick).includes("mg-any")], ["mg-any", "mg-any", false]);
check("none for that motion: the Other motion guide", G.guideFor(G.guideRemoved(W, "mg-dem").guides, "Demurrer").id, "mg-other");

console.log("7. the block a step names");
const blocks = withSkeletons({ blocks: PLACEHOLDER_BLOCKS }).blocks;
check("by short name, id, or name", ["lsdem", "LS Dem", "ph-bp-notice", "demurrer (placeholder)", "nothing", ""].map((r) => (G.blockFor(blocks, r) || { id: null }).id), ["ph-ls-demurrer", "ph-ls-demurrer", "ph-bp-notice", "ph-ls-demurrer", null, null]);

console.log("8. the starters read, name blocks PDF+ ships, and state no law");
for (const g of G.STARTER_GUIDES) {
  const all = G.allItems(G.parseOutline(g.text));
  const lines = g.text.split("\n").filter((l) => l.trim());
  // Every line is a step, a question, a branch, a block or a guide: none fell to a note by a slip of the indent.
  check(`${g.name}: every line is read as what it is`, all.filter((x) => x.note).map((x) => x.note), []);
  check(`${g.name}: its lines are all items or named lines`, lines.length, all.length + all.reduce((n, x) => n + (x.blocks.length ? 1 : 0) + x.guides.length + x.skills.length, 0) + lines.filter((l) => /^\s*(yes|no):$/.test(l)).length);
  check(`${g.name}: every block is one PDF+ ships`, all.flatMap((x) => x.blocks).filter((r) => !G.blockFor(blocks, r)), []);
  if (g.for !== G.ANY_FOR) check(`${g.name}: opens with its own skeleton`, all.flatMap((x) => x.blocks)[0], SKELETON_BLOCKS.find((b) => b.id === g.for).abbr);
  // The owner, 2026-12-14: the steps are the essentials, with nothing to click through; the rest are scenarios.
  check(`${g.name}: no question among the steps, and scenarios beside them`, [G.rows(G.parseOutline(g.text), {}).filter((r) => r.item.kind === "ask").length, G.scenarios(G.parseOutline(g.text)).length > 0], [0, true]);
  check(`${g.name}: every scenario has a step`, G.scenarios(G.parseOutline(g.text)).filter((x) => !x.items.length).map((x) => x.text), []);
  check(`${g.name}: no case, no section, no number of a statute or rule`, /§|\bv\.\s|\bCal\.|\bCode\b|\bCCP\b|\bCRC\b|\brule\s+\d|\d{3,}/i.test(g.text), false);
  check(`${g.name}: no question without a step under it`, all.filter((x) => x.kind === "ask" && !x.yes.length && !x.no.length).map((x) => x.text), []);
  check(`${g.name}: says attorney fees`, /attorney'?s'? fees|attorneys fees/i.test(g.text), false);
}
check("the form handed to a Claude chat reads as a guide", G.readGuidesText(G.FORMAT_HELP.split("\n").filter((l) => !/^(A PDF\+|Rules:|spaces of|question's|by its|it opens|sk-|Keep each|decide,)/.test(l)).join("\n")).map((g) => [g.name, g.for, G.allItems(G.parseOutline(g.text)).length]), [["Name of the motion", "sk-other", 8]]);

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
