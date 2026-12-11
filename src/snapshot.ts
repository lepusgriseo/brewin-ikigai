// Dated snapshots: the ikigai as it stood on a day, kept as its own note, so a season's review can
// see what changed. A snapshot is written in the ikigai note's own format, so `parse` reads it back
// and it stays readable by hand. Pure, no Obsidian imports.

import { CIRCLES, CircleId, IkigaiDoc, IKIGAI_HEADING, MEET_HEADING, OVERLAPS, OverlapId, circleById, norm, servesField } from "./ikigai";

/** A day as YYYY-MM-DD in local time. */
export const localISO = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "2026-12-06" → "2026-Q4". */
export const seasonOf = (iso: string): string => `${iso.slice(0, 4)}-Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;

/** The snapshot note for a day: frontmatter, then the circles, the overlaps and the centre. */
export function snapshotText(doc: IkigaiDoc, iso: string, source: string): string {
  const out = ["---", `snapshot: ${iso}`, `season: ${seasonOf(iso)}`, `of: ${JSON.stringify(`[[${source}]]`)}`, "---", `# Ikigai on ${iso}`, ""];
  for (const c of CIRCLES) {
    out.push(`## ${c.heading}`, "");
    const seen = new Set<string>();
    for (const e of doc.entries[c.id]) {
      const k = norm(e);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(`- ${e}${servesField(doc.serves[k] ?? [])}`);
    }
    if (!seen.size) out.push("- ");
    out.push("");
  }
  out.push(`## ${MEET_HEADING}`, "");
  for (const o of OVERLAPS) {
    const v = doc.overlaps[o.id];
    out.push(`### ${o.name} — ${o.meaning}`, "", `*In both lists:* ${v.both}`.trimEnd(), `*In my words:* ${v.words}`.trimEnd(), "");
  }
  out.push(`## ${IKIGAI_HEADING}`, "", doc.ikigai || "*One sentence, where all four meet.*", "");
  return out.join("\n");
}

/** The snapshot's date from its frontmatter text, or null when it isn't a snapshot. */
export function snapshotDate(fm: Record<string, unknown> | undefined): string | null {
  const v = fm?.snapshot;
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export interface CircleChange {
  id: CircleId;
  then: number;
  now: number;
  added: string[];
  gone: string[];
}

export interface DocChange {
  circles: CircleChange[];
  /** Overlaps whose own words changed: what they said then and now. */
  overlaps: { id: OverlapId; then: string; now: string }[];
  ikigai: { then: string; now: string } | null;
  /** Nothing at all changed. */
  same: boolean;
}

/** What changed from `then` to `now`: entries added and gone per circle, and the words that moved. */
export function compareDocs(then: IkigaiDoc, now: IkigaiDoc): DocChange {
  const uniq = (list: string[]) => {
    const seen = new Map<string, string>();
    for (const e of list) if (!seen.has(norm(e))) seen.set(norm(e), e);
    return seen;
  };
  const circles = CIRCLES.map((c): CircleChange => {
    const a = uniq(then.entries[c.id]);
    const b = uniq(now.entries[c.id]);
    return {
      id: c.id,
      then: a.size,
      now: b.size,
      added: [...b].filter(([k]) => !a.has(k)).map(([, e]) => e),
      gone: [...a].filter(([k]) => !b.has(k)).map(([, e]) => e),
    };
  });
  const overlaps = OVERLAPS.map((o) => ({ id: o.id, then: then.overlaps[o.id].words, now: now.overlaps[o.id].words })).filter((o) => o.then !== o.now);
  const ikigai = then.ikigai !== now.ikigai ? { then: then.ikigai, now: now.ikigai } : null;
  const same = circles.every((c) => !c.added.length && !c.gone.length) && !overlaps.length && !ikigai;
  return { circles, overlaps, ikigai, same };
}

/** "2 added, 1 gone" for a circle, "" when it didn't change. */
export function changeLine(c: CircleChange): string {
  const parts = [c.added.length ? `${c.added.length} added` : "", c.gone.length ? `${c.gone.length} gone` : ""].filter(Boolean);
  return parts.length ? `${circleById(c.id).label}: ${parts.join(", ")}` : "";
}
