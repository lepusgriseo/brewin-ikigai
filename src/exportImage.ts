// The ikigai as one picture, for a season review: the diagram, then each circle's entries, the
// overlaps in your words and the sentence in the centre. Built as a standalone SVG with the theme's
// colours written in (an image file can't read CSS variables), then drawn to a PNG by the view.
// Pure, no Obsidian imports.

import { CIRCLES, CircleId, IkigaiDoc, OVERLAPS, inAllFour, norm, suggestionsFor } from "./ikigai";

export interface Palette {
  background: string;
  panel: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  font: string;
  circles: Record<CircleId, string>;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Words into lines of at most `max` characters (a long word gets a line of its own). */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= max) line += " " + w;
    else {
      out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  return out;
}

/** A pill wide enough for its label in a monospace font too (the widest case): never under 88. */
export const pillWidth = (label: string, size: number): number => Math.max(88, Math.ceil([...label].length * size * 0.62 + 22));

const R = 96;
const CENTRE: Record<CircleId, [number, number]> = { love: [200, 118], good: [118, 200], needs: [282, 200], paid: [200, 282] };
const LABEL: Record<CircleId, [number, number, string[]]> = {
  love: [200, 50, ["What you love"]],
  good: [62, 192, ["Good", "at"]],
  needs: [338, 192, ["World", "needs"]],
  paid: [200, 338, ["Paid for"]],
};
const PILL: Record<string, [number, number]> = { passion: [146, 146], mission: [254, 146], vocation: [254, 254], profession: [146, 254] };

/** The picture as SVG text, `width` wide, its height as tall as the content needs. */
export function ikigaiSvg(doc: IkigaiDoc, p: Palette, date: string, width = 900): { svg: string; width: number; height: number } {
  const pad = 32;
  const parts: string[] = [];
  const text = (x: number, y: number, s: string, size: number, fill: string, extra = "") =>
    parts.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-family="${esc(p.font)}"${extra}>${esc(s)}</text>`);

  text(pad, pad + 22, "🎯 Ikigai", 26, p.text, ' font-weight="700"');
  text(width - pad, pad + 22, date, 15, p.muted, ' text-anchor="end"');

  // The diagram, 440 wide, centred.
  const scale = 1.1;
  const vx = (width - 400 * scale) / 2;
  const vy = pad + 44;
  parts.push(`<g transform="translate(${vx} ${vy}) scale(${scale})">`);
  for (const c of CIRCLES) {
    const [cx, cy] = CENTRE[c.id];
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${p.circles[c.id]}" fill-opacity="0.18" stroke="${p.circles[c.id]}" stroke-width="2"/>`);
  }
  for (const c of CIRCLES) {
    const [x, y, lines] = LABEL[c.id];
    lines.forEach((l, i) => text(x, y + i * 18, l, 15, p.text, ' text-anchor="middle" font-weight="600"'));
    const n = new Set(doc.entries[c.id].map(norm)).size;
    text(x, y + lines.length * 18, n ? `${n} ${n === 1 ? "entry" : "entries"}` : "empty", 12, p.muted, ' text-anchor="middle"');
  }
  for (const o of OVERLAPS) {
    const [x, y] = PILL[o.id];
    const n = suggestionsFor(doc, o.id).length;
    const label = n ? `${o.name} · ${n}` : o.name;
    const w = pillWidth(label, 13);
    parts.push(`<rect x="${x - w / 2}" y="${y - 14}" width="${w}" height="28" rx="14" fill="${p.background}" fill-opacity="0.92" stroke="${p.border}" stroke-width="1.5"/>`);
    text(x, y + 5, label, 13, n ? p.text : p.muted, ' text-anchor="middle"');
  }
  parts.push(`<rect x="160" y="185" width="80" height="30" rx="15" fill="${p.background}" stroke="${p.accent}" stroke-width="1.5"/>`);
  text(200, 205, doc.ikigai ? "Ikigai ✓" : "Ikigai", 15, p.accent, ' text-anchor="middle" font-weight="700"');
  parts.push("</g>");

  let y = vy + 400 * scale + 24;
  const colW = (width - pad * 2 - 16) / 2;
  const chars = (size: number, w: number) => Math.max(12, Math.floor(w / (size * 0.56)));

  // The four circles, two by two, each a card of its entries.
  const card = (x: number, top: number, w: number, title: string, colour: string | null, lines: string[], size = 14): number => {
    const body: string[] = [];
    for (const l of lines) body.push(...wrap(l, chars(size, w - 28)).map((s, i) => (i ? "   " + s : s)));
    const h = 44 + Math.max(1, body.length) * (size + 6) + 6;
    parts.push(`<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="8" fill="${p.panel}" stroke="${p.border}"/>`);
    if (colour) parts.push(`<rect x="${x}" y="${top}" width="${w}" height="4" rx="2" fill="${colour}"/>`);
    text(x + 14, top + 28, title, 15, p.text, ' font-weight="700"');
    if (!body.length) text(x + 14, top + 28 + size + 12, "—", size, p.muted);
    body.forEach((l, i) => text(x + 14, top + 28 + (i + 1) * (size + 6) + 6, l, size, p.text));
    return h;
  };
  for (let row = 0; row < 2; row++) {
    const pair = CIRCLES.slice(row * 2, row * 2 + 2);
    const hs = pair.map((c, i) => {
      const seen = new Set<string>();
      const list = doc.entries[c.id].filter((e) => !seen.has(norm(e)) && !!seen.add(norm(e))).map((e) => `• ${e}`);
      return card(pad + i * (colW + 16), y, colW, `${c.emoji} ${c.label}`, p.circles[c.id], list);
    });
    y += Math.max(...hs) + 16;
  }

  // The overlaps in your words, then the centre.
  const words = OVERLAPS.map((o) => `${o.name}: ${doc.overlaps[o.id].words || "—"}`);
  y += card(pad, y, width - pad * 2, "Where they meet", null, words) + 16;
  const all = inAllFour(doc);
  const centre = [doc.ikigai || "Not written yet."];
  if (all.length) centre.push(`In all four: ${all.join(", ")}`);
  y += card(pad, y, width - pad * 2, "My ikigai", p.accent, centre, 16) + pad - 16;

  const height = Math.ceil(y);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="${p.background}"/>` +
    parts.join("") +
    "</svg>";
  return { svg, width, height };
}
