import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addEntry, circlesOf, inAllFour, isIkigaiNote, norm, noteTemplate, parse, removeEntry, renameEntry,
  renameEverywhere, setIkigai, setMembership, setOverlap, suggestionsFor,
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
