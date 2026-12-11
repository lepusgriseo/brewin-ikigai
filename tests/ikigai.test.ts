import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EXAMPLES, GUIDE_STEPS, OVERLAPS, addEntry, fillProgress, moveEntry, circlesOf, earlierEntries, inAllFour, isBlank, isIkigaiNote, norm, noteTemplate, parse, removeEntry, renameEntry,
  renameEverywhere, servedBy, servedLink, servedName, servesList, servesOf, setIkigai, setMembership, setOverlap, setServes, suggestionsFor,
} from "../src/ikigai.ts";

// A note the way a person keeps it: frontmatter, a diagram, the prompts as callouts, their own
// emoji (💷, not the template's 💰), placeholder bullets, and an aside of their own at the end.
const NOTE = [
  "---",
  'up: "[[Self]]"',
  "---",
  "# 🎯 Ikigai",
  "",
  '<svg viewBox="0 0 400 400"><circle cx="200" cy="118" r="96"/>',
  '<text x="200" y="58">What you love</text></svg>',
  "",
  "## ❤️ What I love",
  "",
  "> [!question]- Prompts",
  "> - What makes you lose track of time?",
  "",
  "- ",
  "",
  "## 🌍 What the world needs",
  "",
  "> [!question]- Prompts",
  "> - Who do you want to help?",
  "",
  "- ",
  "",
  "## 🛠 What I'm good at",
  "",
  "- ",
  "",
  "## 💷 What I can be paid for",
  "",
  "- ",
  "",
  "## Where they meet",
  "",
  "### Passion — what I love + what I'm good at",
  "",
  "*In both lists:* ",
  "*In my words:* ",
  "",
  "### Mission — what I love + what the world needs",
  "",
  "*In both lists:* ",
  "*In my words:* ",
  "",
  "### Vocation — what the world needs + what I can be paid for",
  "",
  "*In both lists:* ",
  "*In my words:* ",
  "",
  "### Profession — what I'm good at + what I can be paid for",
  "",
  "*In both lists:* ",
  "*In my words:* ",
  "",
  "## 🎯 My ikigai",
  "",
  "*One sentence, where all four meet.*",
  "",
  "## Notes to self",
  "",
  "- not an entry: this is my own section",
  "",
].join("\n");

test("parse: an empty note has all four circles and nothing in them; its own sections are ignored", () => {
  const d = parse(NOTE);
  assert.ok(isIkigaiNote(d));
  assert.deepEqual(d.entries, { love: [], needs: [], good: [], paid: [] });
  assert.deepEqual(d.has, { love: true, needs: true, good: true, paid: true });
  assert.equal(d.ikigai, "");
  assert.deepEqual(d.overlaps.passion, { both: "", words: "" });
  assert.ok(!isIkigaiNote(parse("# Shopping\n\n- milk\n")));
});

test("addEntry fills the placeholder first, then adds after the last entry; the rest stays as written", () => {
  let t = addEntry(NOTE, "love", "Baking bread");
  t = addEntry(t, "love", "  Long walks \n with the dog ");
  const d = parse(t);
  assert.deepEqual(d.entries.love, ["Baking bread", "Long walks with the dog"]);
  assert.ok(t.includes("- Baking bread\n- Long walks with the dog\n\n## 🌍"));
  assert.ok(t.includes("> - What makes you lose track of time?\n\n- Baking bread"));
  assert.ok(t.includes('<text x="200" y="58">What you love</text></svg>'));
  assert.equal(addEntry(NOTE, "love", "   "), NOTE); // nothing to add
});

test("an entry written under two circles is in their overlap, matched loosely", () => {
  let t = addEntry(NOTE, "good", "Teaching");
  t = addEntry(t, "good", "Fixing bikes");
  t = addEntry(t, "paid", "fixing bikes.");
  t = addEntry(t, "love", "teaching");
  t = addEntry(t, "needs", "Teaching!");
  t = addEntry(t, "paid", "TEACHING");
  const d = parse(t);
  assert.deepEqual(suggestionsFor(d, "profession"), ["Teaching", "Fixing bikes"]);
  assert.deepEqual(suggestionsFor(d, "passion"), ["teaching"]);
  assert.deepEqual(suggestionsFor(d, "mission"), ["teaching"]);
  assert.deepEqual(suggestionsFor(d, "vocation"), ["Teaching!"]);
  assert.deepEqual(inAllFour(d), ["teaching"]);
  assert.deepEqual(circlesOf(d, "fixing bikes"), ["good", "paid"]);
  assert.equal(norm("[[Café|Café work]] — evenings"), "cafe work evenings");
});

test("removeEntry takes out one entry; the last one leaves the placeholder, so a round trip is exact", () => {
  let t = addEntry(NOTE, "needs", "Clean rivers");
  t = addEntry(t, "needs", "Quiet streets");
  t = removeEntry(t, "needs", 0);
  assert.deepEqual(parse(t).entries.needs, ["Quiet streets"]);
  t = removeEntry(t, "needs", 0);
  assert.equal(t, NOTE);
  assert.equal(removeEntry(NOTE, "needs", 3), NOTE); // no such entry
});

test("an entry's indented lines go with it", () => {
  const t = NOTE.replace("## 🛠 What I'm good at\n\n- \n", "## 🛠 What I'm good at\n\n- Woodwork\n  - chairs, mostly\n- Maps\n");
  assert.deepEqual(parse(t).entries.good, ["Woodwork", "Maps"]);
  const r = removeEntry(t, "good", 0);
  assert.ok(r.includes("## 🛠 What I'm good at\n\n- Maps\n"));
  assert.ok(!r.includes("chairs"));
});

test("renameEntry keeps the bullet; renameEverywhere keeps an entry in all its circles", () => {
  let t = addEntry(NOTE, "love", "Writng");
  t = addEntry(t, "good", "writng");
  t = renameEntry(t, "love", 0, "Writing");
  assert.deepEqual(parse(t).entries.love, ["Writing"]);
  t = renameEverywhere(t, "writng", "Writing");
  assert.deepEqual(parse(t).entries.good, ["Writing"]);
  assert.deepEqual(circlesOf(parse(t), "writing"), ["love", "good"]);
});

test("setMembership adds to or takes out of a circle, and does nothing twice", () => {
  let t = addEntry(NOTE, "love", "Gardening");
  t = setMembership(t, "Gardening", "good", true);
  assert.equal(setMembership(t, "gardening", "good", true), t);
  assert.deepEqual(suggestionsFor(parse(t), "passion"), ["Gardening"]);
  t = setMembership(t, "GARDENING", "good", false);
  assert.deepEqual(parse(t).entries.good, []);
  assert.deepEqual(parse(t).entries.love, ["Gardening"]);
});

test("setOverlap writes one field's line and only that line", () => {
  let t = setOverlap(NOTE, "mission", "words", "Help people\nbreathe cleaner air");
  t = setOverlap(t, "mission", "both", "clean rivers, cycling");
  const d = parse(t);
  assert.deepEqual(d.overlaps.mission, { both: "clean rivers, cycling", words: "Help people breathe cleaner air" });
  assert.deepEqual(d.overlaps.passion, { both: "", words: "" });
  assert.equal(setOverlap(setOverlap(t, "mission", "words", ""), "mission", "both", ""), NOTE);
});

test("setIkigai writes the sentence under the placeholder; clearing it gives the note back exactly", () => {
  const t = setIkigai(NOTE, "Teach people to fix what they own.");
  assert.equal(parse(t).ikigai, "Teach people to fix what they own.");
  assert.ok(t.includes("*One sentence, where all four meet.*\n\nTeach people to fix what they own.\n"));
  assert.equal(parse(setIkigai(t, "Teach people to repair.")).ikigai, "Teach people to repair.");
  assert.equal(setIkigai(t, ""), NOTE);
  assert.ok(t.includes("## Notes to self\n\n- not an entry: this is my own section"));
});

test("missing sections are added in their place, and a note without them still works", () => {
  const bare = "# Mine\n\nSome thoughts.\n";
  let t = addEntry(bare, "paid", "Consulting");
  t = setOverlap(t, "profession", "words", "Consult on what I know");
  t = setIkigai(t, "Help.");
  const d = parse(t);
  assert.deepEqual(d.entries.paid, ["Consulting"]);
  assert.equal(d.overlaps.profession.words, "Consult on what I know");
  assert.equal(d.ikigai, "Help.");
  assert.ok(t.startsWith("# Mine\n\nSome thoughts.\n"));
  assert.ok(t.indexOf("## 💰 What I can be paid for") < t.indexOf("## Where they meet"));
  assert.ok(t.indexOf("## Where they meet") < t.indexOf("## 🎯 My ikigai"));
});

test("headings and bullets in code blocks or frontmatter are not the note's", () => {
  const t = "---\ntitle: ## What I love\n---\n## ❤️ What I love\n\n```md\n- not this\n## What the world needs\n```\n- Swimming\n";
  const d = parse(t);
  assert.deepEqual(d.entries.love, ["Swimming"]);
  assert.equal(d.has.needs, false);
});

test("the template is a note this module reads as four empty circles, and keeps CRLF notes CRLF", () => {
  const d = parse(noteTemplate());
  assert.ok(CIRCLE_IDS.every((id) => d.has[id] && d.entries[id].length === 0));
  const crlf = NOTE.replace(/\n/g, "\r\n");
  const t = addEntry(crlf, "love", "Rowing");
  assert.ok(t.includes("- Rowing\r\n"));
  assert.ok(!/[^\r]\n/.test(t));
});

const CIRCLE_IDS = ["love", "needs", "good", "paid"] as const;

test("an entry can name what it serves; the field never stops it matching its copies", () => {
  let t = addEntry(NOTE, "love", "Baking bread [serves:: Body, [[Open a bakery|Bakery]]]");
  t = addEntry(t, "good", "baking bread");
  const doc = parse(t);
  assert.deepEqual(doc.entries.love, ["Baking bread"]);
  assert.deepEqual(circlesOf(doc, "Baking bread"), ["love", "good"]);
  assert.deepEqual(servesOf(doc, "baking bread"), ["Body", "[[Open a bakery|Bakery]]"]);
  assert.deepEqual(suggestionsFor(doc, "passion"), ["Baking bread"]);
  assert.deepEqual(servedBy(doc).map((s) => [servedName(s.serves), s.entries]), [["Bakery", ["Baking bread"]], ["Body", ["Baking bread"]]]);
  assert.equal(servedLink("[[Open a bakery|Bakery]]"), "Open a bakery");
  assert.equal(servedLink("Body"), null);
});

test("setServes writes every copy; a rename keeps the field; a new copy takes it along", () => {
  let t = addEntry(NOTE, "love", "Teaching");
  t = addEntry(t, "paid", "Teaching");
  t = setServes(t, "teaching", ["Skills", "[[Run a course]]"]);
  assert.ok(t.includes("- Teaching [serves:: Skills, [[Run a course]]]"));
  assert.equal(t.split("[serves::").length - 1, 2);
  t = renameEverywhere(t, "Teaching", "Teaching adults");
  assert.equal(t.split("- Teaching adults [serves:: Skills, [[Run a course]]]").length - 1, 2);
  t = setMembership(t, "Teaching adults", "needs", true);
  assert.deepEqual(parse(t).entries.needs, ["Teaching adults"]);
  assert.equal(t.split("[serves::").length - 1, 3);
  const cleared = setServes(t, "teaching adults", []);
  assert.ok(!cleared.includes("serves::"));
  assert.deepEqual(servesList("A, [[B, C]], [[D|e]], A"), ["A", "[[B, C]]", "[[D|e]]"]);
});

test("the guide: blank notes, its steps, and earlier entries offered for the next circle", () => {
  assert.equal(isBlank(parse(noteTemplate())), true);
  assert.equal(GUIDE_STEPS.length, 6);
  let t = addEntry(noteTemplate(), "love", "Sailing");
  t = addEntry(t, "love", "Baking");
  assert.equal(isBlank(parse(t)), false);
  t = addEntry(t, "needs", "baking");
  assert.deepEqual(earlierEntries(parse(t), "needs"), ["Sailing"]);
  assert.deepEqual(earlierEntries(parse(t), "good"), ["Sailing", "Baking"]);
  assert.deepEqual(earlierEntries(parse(t), "love"), []);
  for (const c of ["love", "needs", "good", "paid"] as const) assert.ok(EXAMPLES[c].length >= 2);
});

test("every overlap explains itself in one line", () => {
  for (const o of OVERLAPS) {
    assert.ok(o.explain.length > 20 && o.explain.length < 120, o.id);
    assert.ok(!o.explain.includes("\n"));
  }
});

test("moveEntry takes an entry to another circle with what it serves, once", () => {
  let t = addEntry(NOTE, "love", "Woodwork [serves:: Body]");
  t = moveEntry(t, "Woodwork", "love", "good");
  let doc = parse(t);
  assert.deepEqual(doc.entries.love, []);
  assert.deepEqual(doc.entries.good, ["Woodwork"]);
  assert.deepEqual(servesOf(doc, "woodwork"), ["Body"]);
  t = addEntry(t, "paid", "Woodwork");
  t = moveEntry(t, "woodwork", "paid", "good");
  doc = parse(t);
  assert.deepEqual(doc.entries.good, ["Woodwork"]);
  assert.deepEqual(doc.entries.paid, []);
  assert.equal(moveEntry(t, "Woodwork", "good", "good"), t);
});

test("fillProgress: a circle is filled at three different entries; done needs everything", () => {
  let t = noteTemplate();
  assert.equal(fillProgress(parse(t)).line, "0 of 4 circles filled · 0 of 4 overlaps · no sentence yet");
  for (const e of ["Rowing", "rowing", "Maps", "Tea"]) t = addEntry(t, "love", e);
  t = setOverlap(t, "passion", "words", "Making maps of rivers I row");
  let p = fillProgress(parse(t));
  assert.deepEqual(p.circles[0], { id: "love", entries: 3, filled: true });
  assert.equal(p.line, "1 of 4 circles filled · 1 of 4 overlaps · no sentence yet");
  for (const c of ["needs", "good", "paid"] as const) for (const e of ["A", "B", "C"]) t = addEntry(t, c, e);
  for (const o of ["mission", "vocation", "profession"] as const) t = setOverlap(t, o, "words", "Something");
  t = setIkigai(t, "Charting rivers for people who row them.");
  p = fillProgress(parse(t));
  assert.equal(p.done, true);
  assert.equal(p.line, "Filled in: four circles, four overlaps and the sentence");
});
