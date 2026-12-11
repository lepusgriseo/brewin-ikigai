import { test } from "node:test";
import assert from "node:assert/strict";
import { addEntry, noteTemplate, parse, setIkigai } from "../src/ikigai.ts";
import { ikigaiSvg, wrap } from "../src/exportImage.ts";

const PALETTE = {
  background: "#111", panel: "#222", border: "#333", text: "#eee", muted: "#999", accent: "#f80", font: "Inter, sans-serif",
  circles: { love: "#e33", needs: "#3a3", good: "#36e", paid: "#db2" },
};

test("wrap keeps lines under the limit and words whole", () => {
  assert.deepEqual(wrap("one two three four", 9), ["one two", "three", "four"]);
  assert.deepEqual(wrap("supercalifragilistic x", 5), ["supercalifragilistic", "x"]);
  assert.deepEqual(wrap("", 10), []);
});

test("the picture holds every entry once, the sentence, and escapes what it writes", () => {
  let t = addEntry(noteTemplate(), "love", "Cooking <for> friends & family");
  t = addEntry(t, "good", "cooking <for> friends & family");
  t = setIkigai(t, "Feeding people well.");
  const { svg, height } = ikigaiSvg(parse(t), PALETTE, "2026-12-06");
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="900"'));
  assert.ok(svg.includes("Cooking &lt;for&gt; friends &amp; family"));
  assert.ok(!svg.includes("<for>"));
  assert.ok(svg.includes("Feeding people well."));
  assert.ok(svg.includes("Passion · 1"));
  assert.ok(height > 900);
});
