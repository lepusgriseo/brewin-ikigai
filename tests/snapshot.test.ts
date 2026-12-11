import { test } from "node:test";
import assert from "node:assert/strict";
import { addEntry, noteTemplate, parse, setIkigai, setOverlap, setServes } from "../src/ikigai.ts";
import { changeLine, compareDocs, seasonOf, snapshotDate, snapshotText } from "../src/snapshot.ts";

test("a snapshot is an ikigai note: parse reads back what it was taken from", () => {
  let t = addEntry(noteTemplate(), "love", "Gardening");
  t = addEntry(t, "good", "Gardening");
  t = setServes(t, "Gardening", ["Body"]);
  t = setOverlap(t, "passion", "words", "Growing things for people");
  t = setIkigai(t, "Feeding a street from one allotment.");
  const doc = parse(t);
  const snap = snapshotText(doc, "2026-12-06", "Ikigai");
  assert.ok(snap.startsWith("---\nsnapshot: 2026-12-06\nseason: 2026-Q4\nof: \"[[Ikigai]]\"\n---"));
  const back = parse(snap);
  assert.deepEqual(back.entries, doc.entries);
  assert.deepEqual(back.serves, doc.serves);
  assert.deepEqual(back.overlaps, doc.overlaps);
  assert.equal(back.ikigai, doc.ikigai);
});

test("compareDocs: added and gone per circle, changed words, and nothing when nothing moved", () => {
  const then = parse(addEntry(addEntry(noteTemplate(), "love", "Chess"), "love", "Running"));
  let t = addEntry(addEntry(noteTemplate(), "love", "running"), "love", "Pottery");
  t = setIkigai(t, "Making cups people use.");
  const c = compareDocs(then, parse(t));
  assert.deepEqual(c.circles[0], { id: "love", then: 2, now: 2, added: ["Pottery"], gone: ["Chess"] });
  assert.equal(changeLine(c.circles[0]), "What you love: 1 added, 1 gone");
  assert.equal(changeLine(c.circles[1]), "");
  assert.deepEqual(c.ikigai, { then: "", now: "Making cups people use." });
  assert.equal(c.same, false);
  assert.equal(compareDocs(then, then).same, true);
});

test("seasons and snapshot dates", () => {
  assert.equal(seasonOf("2027-01-01"), "2027-Q1");
  assert.equal(seasonOf("2026-09-30"), "2026-Q3");
  assert.equal(snapshotDate({ snapshot: "2026-12-06" }), "2026-12-06");
  assert.equal(snapshotDate({ snapshot: "soon" }), null);
  assert.equal(snapshotDate(undefined), null);
});
