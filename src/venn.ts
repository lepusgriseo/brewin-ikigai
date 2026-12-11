// The Venn diagram: four circles you tap to open, a label in each overlap and one in the centre.
// Theme colours only (styles.css), so it reads in light and dark. Each overlap's tap area is at least
// 100×54 in a 400-wide drawing: 44 px tall at the 330 px a phone draws it.

import { CIRCLES, CircleId, IkigaiDoc, OVERLAPS, OverlapId, inAllFour, suggestionsFor } from "./ikigai";
import { pillWidth } from "./exportImage";

export type Region = { kind: "circle"; id: CircleId } | { kind: "overlap"; id: OverlapId } | { kind: "centre" };

export const sameRegion = (a: Region, b: Region): boolean =>
  a.kind === b.kind && (a.kind === "centre" || (a as { id: string }).id === (b as { id: string }).id);

const NS = "http://www.w3.org/2000/svg";
const R = 96;
const CENTRE: Record<CircleId, [number, number]> = { love: [200, 118], good: [118, 200], needs: [282, 200], paid: [200, 282] };
/** Where each circle's name sits: in the part of it no other circle covers. */
const LABEL: Record<CircleId, { x: number; y: number; lines: string[] }> = {
  love: { x: 200, y: 50, lines: ["What you love"] },
  good: { x: 62, y: 190, lines: ["Good", "at"] },
  needs: { x: 338, y: 190, lines: ["World", "needs"] },
  paid: { x: 200, y: 338, lines: ["Paid for"] },
};
const PILL: Record<OverlapId, [number, number]> = { passion: [146, 146], mission: [254, 146], vocation: [254, 254], profession: [146, 254] };

function el<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = activeDocument.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent.appendChild(e);
  return e;
}

/**
 * Names an SVG element with a <title> as its first child: the SVG way to give it an accessible name,
 * shown as the browser's own tooltip. Not aria-label, which sends Obsidian's tooltip code (written
 * for HTML elements) into an SVG element and throws.
 */
function titled<T extends SVGElement>(e: T, label: string): T {
  const t = el(e, "title");
  t.textContent = label;
  return e;
}

/** A focusable, tappable group: Enter and Space work like a tap. */
function button(parent: Element, cls: string, label: string, pressed: boolean, onPick: () => void): SVGGElement {
  const g = titled(el(parent, "g", { class: cls, role: "button", tabindex: 0, "aria-pressed": String(pressed) }), label);
  g.addEventListener("click", onPick);
  g.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick();
    }
  });
  return g;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function drawVenn(parent: HTMLElement, doc: IkigaiDoc, selected: Region, onPick: (r: Region) => void): SVGSVGElement {
  const svg = titled(el(parent, "svg", { viewBox: "0 0 400 400", class: "brewin-ikigai-venn", role: "group" }), "Ikigai diagram");
  const related = new Set<CircleId>(
    selected.kind === "overlap" ? OVERLAPS.find((o) => o.id === selected.id)!.circles : selected.kind === "centre" ? CIRCLES.map((c) => c.id) : [],
  );

  for (const c of CIRCLES) {
    const n = doc.entries[c.id].length;
    const on = selected.kind === "circle" && selected.id === c.id;
    const cls = `brewin-ikigai-region brewin-ikigai-c-${c.id}${on ? " is-selected" : ""}${related.has(c.id) ? " is-related" : ""}`;
    const g = button(svg, cls, `${c.label}, ${count(n, "entry", "entries")}`, on, () => onPick({ kind: "circle", id: c.id }));
    g.dataset.circle = c.id;
    const [cx, cy] = CENTRE[c.id];
    el(g, "circle", { cx, cy, r: R, class: "brewin-ikigai-circle" });
  }
  // Names and counts sit above the circles but never take a tap.
  for (const c of CIRCLES) {
    const n = doc.entries[c.id].length;
    const { x, y, lines } = LABEL[c.id];
    lines.forEach((line, i) => (el(svg, "text", { x, y: y + i * 18, class: "brewin-ikigai-label" }).textContent = line));
    el(svg, "text", { x, y: y + lines.length * 18, class: "brewin-ikigai-label brewin-ikigai-count" }).textContent =
      n ? count(n, "entry", "entries") : "empty";
  }

  for (const o of OVERLAPS) {
    const shared = suggestionsFor(doc, o.id).length;
    const written = !!(doc.overlaps[o.id].words || doc.overlaps[o.id].both);
    const on = selected.kind === "overlap" && selected.id === o.id;
    const [x, y] = PILL[o.id];
    const g = button(
      svg,
      `brewin-ikigai-pill${on ? " is-selected" : ""}${shared || written ? " has-items" : ""}`,
      `${o.name}: ${count(shared, "shared entry", "shared entries")}${written ? ", written" : ""}. ${o.explain}`,
      on,
      () => onPick({ kind: "overlap", id: o.id }),
    );
    const label = shared ? `${o.name} · ${shared}` : o.name;
    const w = pillWidth(label, 13);
    // 54 tall: still 44 px when a phone draws the diagram 330 wide.
    el(g, "rect", { x: x - Math.max(50, w / 2 + 6), y: y - 27, width: Math.max(100, w + 12), height: 54, class: "brewin-ikigai-hit" });
    el(g, "rect", { x: x - w / 2, y: y - 14, width: w, height: 28, rx: 14, class: "brewin-ikigai-pill-bg" });
    el(g, "text", { x, y: y + 5, class: "brewin-ikigai-pill-text" }).textContent = label;
  }

  const on = selected.kind === "centre";
  const all = inAllFour(doc).length;
  const g = button(
    svg,
    `brewin-ikigai-pill brewin-ikigai-centre${on ? " is-selected" : ""}${doc.ikigai ? " has-items" : ""}`,
    `Your ikigai${doc.ikigai ? ", written" : ", not written yet"}${all ? `, ${count(all, "entry", "entries")} in all four` : ""}`,
    on,
    () => onPick({ kind: "centre" }),
  );
  el(g, "rect", { x: 148, y: 173, width: 104, height: 54, class: "brewin-ikigai-hit" });
  el(g, "rect", { x: 160, y: 185, width: 80, height: 30, rx: 15, class: "brewin-ikigai-pill-bg" });
  el(g, "text", { x: 200, y: 205, class: "brewin-ikigai-pill-text" }).textContent = doc.ikigai ? "Ikigai ✓" : "Ikigai";
  return svg;
}
