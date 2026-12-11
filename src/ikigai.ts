// The ikigai note: four circles of entries, four overlaps, one sentence in the centre. The note IS the
// data. Its `##` headings name the circles, each bullet under one is an entry, and an entry belongs
// to every circle it is written under, word for word. These functions read the note and change only
// the lines they own, so the prompts, a diagram, or anything else written there stays byte for byte.
// Pure, no Obsidian imports.

export type CircleId = "love" | "needs" | "good" | "paid";
export type OverlapId = "passion" | "mission" | "vocation" | "profession";
export type OverlapField = "both" | "words";

export interface Circle {
  id: CircleId;
  /** The heading a new note gets. Existing notes are matched by `match`, so emoji and wording can change. */
  heading: string;
  label: string;
  short: string;
  emoji: string;
  /** Obsidian's theme colour for this circle (`--color-<colour>`). */
  colour: "red" | "green" | "blue" | "yellow";
}

export const CIRCLES: readonly Circle[] = [
  { id: "love", heading: "❤️ What I love", label: "What you love", short: "Love", emoji: "❤️", colour: "red" },
  { id: "needs", heading: "🌍 What the world needs", label: "What the world needs", short: "Needs", emoji: "🌍", colour: "green" },
  { id: "good", heading: "🛠 What I'm good at", label: "What you're good at", short: "Good at", emoji: "🛠", colour: "blue" },
  { id: "paid", heading: "💰 What I can be paid for", label: "What you can be paid for", short: "Paid for", emoji: "💰", colour: "yellow" },
];

export interface Overlap {
  id: OverlapId;
  name: string;
  circles: readonly [CircleId, CircleId];
  /** The rest of its heading: "what I love + what I'm good at". */
  meaning: string;
  /** What it is, and what it lacks without the other two circles, in a line. */
  explain: string;
}

export const OVERLAPS: readonly Overlap[] = [
  {
    id: "passion", name: "Passion", circles: ["love", "good"], meaning: "what I love + what I'm good at",
    explain: "What you love and do well. Satisfying, but on its own nobody may need it or pay for it.",
  },
  {
    id: "mission", name: "Mission", circles: ["love", "needs"], meaning: "what I love + what the world needs",
    explain: "What you love that the world needs. Full of purpose, but it may not pay or use your skills.",
  },
  {
    id: "vocation", name: "Vocation", circles: ["needs", "paid"], meaning: "what the world needs + what I can be paid for",
    explain: "What the world needs and will pay for. Useful and steady, but you may not love it or be good at it yet.",
  },
  {
    id: "profession", name: "Profession", circles: ["good", "paid"], meaning: "what I'm good at + what I can be paid for",
    explain: "What you're good at and paid for. Comfortable, but it can feel empty without love or a need behind it.",
  },
];

export const circleById = (id: CircleId): Circle => CIRCLES.find((c) => c.id === id) as Circle;
export const overlapById = (id: OverlapId): Overlap => OVERLAPS.find((o) => o.id === id) as Overlap;

export const MEET_HEADING = "Where they meet";
export const IKIGAI_HEADING = "🎯 My ikigai";
export const IKIGAI_PLACEHOLDER = "*One sentence, where all four meet.*";
const FIELD_LABEL: Record<OverlapField, string> = { both: "In both lists", words: "In my words" };

export const DEFAULT_PROMPTS: Record<CircleId, string[]> = {
  love: [
    "What makes you lose track of time?",
    "With a free Saturday and no obligations, what would you do?",
    "What pulled at you as a child that still does?",
    "What do you read, watch or talk about just for fun?",
  ],
  needs: [
    "What problems make you angry or sad?",
    "Who do you want to help, and with what?",
    "What do people come to you about?",
    "If you could change one thing, what would it be?",
  ],
  good: [
    "What do people ask you to help with?",
    "What comes easily to you that others find hard?",
    "What have you been praised for, or paid for, before?",
    "Which skills have you built on purpose?",
  ],
  paid: [
    "What have you been paid to do?",
    "What would someone pay you for today?",
    "What's in demand where you live or work?",
    "What could you sell, teach or consult on?",
  ],
};

/** A couple of made-up entries per circle, to show the kind of thing that goes there. "Fixing
 *  things" is in three, to show how one entry in several circles makes the overlaps. */
export const EXAMPLES: Record<CircleId, string[]> = {
  love: ["Cooking for friends", "Fixing things", "Long walks"],
  needs: ["Lonely neighbours visited", "Affordable repairs", "Clear explanations"],
  good: ["Fixing things", "Explaining things simply", "Organising people"],
  paid: ["Fixing things", "Teaching", "Bookkeeping"],
};

/** The guided fill's steps: each circle, then the overlaps, then the centre. */
export type GuideStep = { kind: "circle"; id: CircleId } | { kind: "overlaps" } | { kind: "centre" };
export const GUIDE_STEPS: readonly GuideStep[] = [
  ...CIRCLES.map((c): GuideStep => ({ kind: "circle", id: c.id })),
  { kind: "overlaps" },
  { kind: "centre" },
];

/** Whether nothing has been written yet: no entries, no overlap words, no sentence. */
export const isBlank = (doc: IkigaiDoc): boolean =>
  CIRCLES.every((c) => !doc.entries[c.id].length) && OVERLAPS.every((o) => !doc.overlaps[o.id].words && !doc.overlaps[o.id].both) && !doc.ikigai;

/** Entries from the circles before `id` in the guide's order that aren't in `id` yet: "also here?". */
export function earlierEntries(doc: IkigaiDoc, id: CircleId): string[] {
  const before = CIRCLES.slice(0, CIRCLES.findIndex((c) => c.id === id)).map((c) => c.id);
  const here = new Set(doc.entries[id].map(norm));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const cid of before) {
    for (const e of doc.entries[cid]) {
      const k = norm(e);
      if (here.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push(e);
    }
  }
  return out;
}

/** Entries a circle needs before it counts as filled. */
export const FILLED_AT = 3;

export interface FillProgress {
  circles: { id: CircleId; entries: number; filled: boolean }[];
  circlesFilled: number;
  overlapsWritten: number;
  sentence: boolean;
  /** Everything written: four filled circles, four overlaps in your words, the sentence. */
  done: boolean;
  /** "2 of 4 circles filled · 1 of 4 overlaps · no sentence yet". */
  line: string;
}

/** How far the ikigai is filled in: what a season review checks before deciding to keep the plugin. */
export function fillProgress(doc: IkigaiDoc, filledAt = FILLED_AT): FillProgress {
  const circles = CIRCLES.map((c) => {
    const entries = new Set(doc.entries[c.id].map(norm).filter(Boolean)).size;
    return { id: c.id, entries, filled: entries >= filledAt };
  });
  const circlesFilled = circles.filter((c) => c.filled).length;
  const overlapsWritten = OVERLAPS.filter((o) => doc.overlaps[o.id].words.trim()).length;
  const sentence = !!doc.ikigai.trim();
  const done = circlesFilled === 4 && overlapsWritten === 4 && sentence;
  const line = done
    ? "Filled in: four circles, four overlaps and the sentence"
    : `${circlesFilled} of 4 circles filled · ${overlapsWritten} of 4 overlaps · ${sentence ? "sentence written" : "no sentence yet"}`;
  return { circles, circlesFilled, overlapsWritten, sentence, done, line };
}

// ── Reading ────────────────────────────────────────────────────────────────────────────────────────

export interface Entry {
  text: string;
  /** Line of the bullet, and one past its last continuation (indented) line. */
  line: number;
  end: number;
}

export interface IkigaiDoc {
  entries: Record<CircleId, string[]>;
  /** What each entry serves (pillars, goals, projects), by its `norm` key: every copy's, together. */
  serves: Record<string, string[]>;
  overlaps: Record<OverlapId, Record<OverlapField, string>>;
  ikigai: string;
  /** Whether the note has each circle's section; a note without any is not an ikigai note yet. */
  has: Record<CircleId, boolean>;
}

interface Heading { line: number; level: number; text: string }
interface Section { start: number; end: number }

const split = (text: string): { lines: string[]; eol: string } => ({
  lines: text.split(/\r?\n/),
  eol: text.includes("\r\n") ? "\r\n" : "\n",
});

/** Headings outside frontmatter and fenced code. */
function headingsOf(lines: string[]): Heading[] {
  const out: Heading[] = [];
  let i = 0;
  if (lines[0] === "---") {
    i = 1;
    while (i < lines.length && lines[i] !== "---") i++;
    i++;
  }
  let fence: string | null = null;
  for (; i < lines.length; i++) {
    const t = lines[i];
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(t);
    if (f) {
      if (fence === null) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      continue;
    }
    if (fence !== null) continue;
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(t);
    if (h) out.push({ line: i, level: h[1].length, text: h[2] });
  }
  return out;
}

/** What a `##` heading is: a circle, the overlaps, the centre, or something of the user's own. */
function kindOf(text: string): CircleId | "meet" | "ikigai" | null {
  const t = text.toLowerCase();
  if (t.includes("where they meet")) return "meet";
  if (t.includes("ikigai")) return "ikigai";
  if (t.includes("paid")) return "paid";
  if (t.includes("good at")) return "good";
  if (t.includes("world needs") || t.includes("needs")) return "needs";
  if (t.includes("love")) return "love";
  return null;
}

/** The section under the first level-2 heading of a kind, to the next heading of level 1 or 2. */
function sectionOf(lines: string[], kind: CircleId | "meet" | "ikigai"): Section | null {
  const hs = headingsOf(lines);
  const i = hs.findIndex((h) => h.level === 2 && kindOf(h.text) === kind);
  if (i < 0) return null;
  const next = hs.slice(i + 1).find((h) => h.level <= 2);
  return { start: hs[i].line, end: next ? next.line : lines.length };
}

/** The `###` overlap section inside "Where they meet". */
function overlapSection(lines: string[], id: OverlapId): Section | null {
  const meet = sectionOf(lines, "meet");
  if (!meet) return null;
  const name = overlapById(id).name.toLowerCase();
  const hs = headingsOf(lines).filter((h) => h.line > meet.start && h.line < meet.end);
  const i = hs.findIndex((h) => h.level === 3 && h.text.toLowerCase().startsWith(name));
  if (i < 0) return null;
  const next = hs.slice(i + 1).find((h) => h.level <= 3);
  return { start: hs[i].line, end: next ? next.line : meet.end };
}

const BULLET = /^([-*+])\s(?:\[.\]\s)?(.*)$/;
const PLACEHOLDER = /^[-*+]\s*$/;

/** A circle's entries, and its empty `- ` placeholder bullets (the template's, kept for hand-editing). */
function entriesIn(lines: string[], sec: Section): { items: Entry[]; placeholders: number[] } {
  const items: Entry[] = [];
  const placeholders: number[] = [];
  let fence = false;
  for (let i = sec.start + 1; i < sec.end; i++) {
    const t = lines[i];
    if (/^\s{0,3}(`{3,}|~{3,})/.test(t)) { fence = !fence; continue; }
    if (fence) continue;
    if (PLACEHOLDER.test(t)) { placeholders.push(i); continue; }
    const m = BULLET.exec(t);
    if (!m || !m[2].trim()) continue;
    let end = i + 1;
    while (end < sec.end && /^[ \t]+\S/.test(lines[end])) end++;
    items.push({ text: m[2].trim(), line: i, end });
    i = end - 1;
  }
  return { items, placeholders };
}

const FIELD_RE: Record<OverlapField, RegExp> = {
  both: /^\s*[*_]{0,2}in both lists\s*:?\s*[*_]{0,2}\s*:?\s?(.*)$/i,
  words: /^\s*[*_]{0,2}in my words\s*:?\s*[*_]{0,2}\s*:?\s?(.*)$/i,
};

const isIkigaiPlaceholder = (t: string) => /^[*_]\s*one sentence/i.test(t.trim());

export function parse(text: string): IkigaiDoc {
  const { lines } = split(text);
  const entries = {} as Record<CircleId, string[]>;
  const has = {} as Record<CircleId, boolean>;
  const serves: Record<string, string[]> = {};
  for (const c of CIRCLES) {
    const sec = sectionOf(lines, c.id);
    has[c.id] = sec !== null;
    entries[c.id] = [];
    for (const e of sec ? entriesIn(lines, sec).items : []) {
      const { text: t, serves: s } = splitServes(e.text);
      // Kept even if only a field is left, so positions match the bullets the writers count.
      entries[c.id].push(t);
      if (s.length) {
        const k = norm(t);
        serves[k] = [...new Set([...(serves[k] ?? []), ...s])];
      }
    }
  }
  const overlaps = {} as Record<OverlapId, Record<OverlapField, string>>;
  for (const o of OVERLAPS) {
    const sec = overlapSection(lines, o.id);
    const v: Record<OverlapField, string> = { both: "", words: "" };
    if (sec) {
      for (let i = sec.start + 1; i < sec.end; i++) {
        for (const f of ["both", "words"] as OverlapField[]) {
          const m = FIELD_RE[f].exec(lines[i]);
          if (m && !v[f]) v[f] = m[1].trim();
        }
      }
    }
    overlaps[o.id] = v;
  }
  let ikigai = "";
  const sec = sectionOf(lines, "ikigai");
  if (sec) {
    const body = lines.slice(sec.start + 1, sec.end).filter((t) => t.trim() && !isIkigaiPlaceholder(t));
    ikigai = body.join(" ").trim();
  }
  return { entries, serves, overlaps, ikigai, has };
}

export const isIkigaiNote = (doc: IkigaiDoc): boolean => CIRCLES.some((c) => doc.has[c.id]);

// ── What an entry serves ───────────────────────────────────────────────────────────────────────────
//
// An entry can name what it serves, in a Dataview inline field at the end of its bullet:
//   - Computer networking [serves:: Knowledge, [[Network engineer]]]
// A pillar is a plain name; a goal or a project is a link. The field is not part of the entry's
// text, so it never stops an entry matching its copies in the other circles.

const SERVES_RE = /\s*\[serves::\s*((?:[^[\]]|\[\[[^\]]*\]\])*)\]\s*$/i;

/** A bullet's text, and what its `[serves:: …]` field names. */
export function splitServes(raw: string): { text: string; serves: string[] } {
  const m = SERVES_RE.exec(raw);
  if (!m) return { text: raw.trim(), serves: [] };
  return { text: raw.slice(0, m.index).trim(), serves: servesList(m[1]) };
}

/** "Knowledge, [[A, B]], [[C|see]]" → ["Knowledge", "[[A, B]]", "[[C|see]]"]: commas inside links don't split. */
export function servesList(v: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (v.startsWith("[[", i)) { depth++; cur += "[["; i++; continue; }
    if (v.startsWith("]]", i) && depth) { depth--; cur += "]]"; i++; continue; }
    if (v[i] === "," && !depth) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
    cur += v[i];
  }
  if (cur.trim()) out.push(cur.trim());
  return [...new Set(out)];
}

/** The field to end a bullet with, or "" for nothing served. */
export const servesField = (serves: readonly string[]): string => (serves.length ? ` [serves:: ${serves.join(", ")}]` : "");

/** What an entry serves, by its text. */
export const servesOf = (doc: IkigaiDoc, text: string): string[] => doc.serves[norm(text)] ?? [];

/** A served thing's name for showing: a link's alias or note name, a pillar as written. */
export function servedName(s: string): string {
  const m = /^\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]$/.exec(s.trim());
  if (!m) return s.trim();
  return (m[2] ?? m[1].split("/").pop() ?? m[1]).trim();
}

/** The link target of a served thing, or null for a plain name (a pillar). */
export function servedLink(s: string): string | null {
  const m = /^\[\[([^\]|]*)(?:\|[^\]]*)?\]\]$/.exec(s.trim());
  return m ? m[1].trim() : null;
}

/** Everything served, each with the entries serving it (once each, as first written), most served first. */
export function servedBy(doc: IkigaiDoc): { serves: string; entries: string[] }[] {
  const by = new Map<string, { serves: string; entries: string[]; keys: Set<string> }>();
  for (const c of CIRCLES) {
    for (const e of doc.entries[c.id]) {
      const k = norm(e);
      for (const s of doc.serves[k] ?? []) {
        const id = norm(servedName(s));
        const row = by.get(id) ?? { serves: s, entries: [], keys: new Set<string>() };
        if (!row.keys.has(k)) { row.keys.add(k); row.entries.push(e); }
        by.set(id, row);
      }
    }
  }
  return [...by.values()]
    .map(({ serves, entries }) => ({ serves, entries }))
    .sort((a, b) => b.entries.length - a.entries.length || servedName(a.serves).localeCompare(servedName(b.serves)));
}

// ── Matching ───────────────────────────────────────────────────────────────────────────────────────

/** How entries are compared across circles: case, accents, punctuation and spacing don't count, and
 *  a wikilink counts as the text it shows. */
export function norm(s: string): string {
  return splitServes(s).text
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The circles an entry is written under. */
export function circlesOf(doc: IkigaiDoc, text: string): CircleId[] {
  const k = norm(text);
  return CIRCLES.filter((c) => doc.entries[c.id].some((e) => norm(e) === k)).map((c) => c.id);
}

/** Entries written under every one of the given circles, once each, as first written. */
export function sharedBy(doc: IkigaiDoc, ids: readonly CircleId[]): string[] {
  if (!ids.length) return [];
  const sets = ids.map((id) => new Set(doc.entries[id].map(norm)));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of doc.entries[ids[0]]) {
    const k = norm(e);
    if (!k || seen.has(k) || !sets.every((s) => s.has(k))) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}

export const suggestionsFor = (doc: IkigaiDoc, id: OverlapId): string[] => sharedBy(doc, overlapById(id).circles);
export const inAllFour = (doc: IkigaiDoc): string[] => sharedBy(doc, CIRCLES.map((c) => c.id));

// ── Writing ────────────────────────────────────────────────────────────────────────────────────────

/** One line of text: what a bullet or a field can hold. */
export const oneLine = (s: string): string => s.replace(/\s*[\r\n]+\s*/g, " ").trim();

const join = (lines: string[], eol: string) => lines.join(eol);

/** A missing section goes before "Where they meet" (or the centre, or at the end), after a blank line. */
function insertSection(lines: string[], heading: string, body: string[], before: ("meet" | "ikigai")[]): Section {
  let at = lines.length;
  for (const k of before) {
    const s = sectionOf(lines, k);
    if (s) { at = s.start; break; }
  }
  const block = [`## ${heading}`, "", ...body, ""];
  if (at === lines.length) {
    while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
    lines.push("", ...block);
    return { start: lines.length - block.length, end: lines.length };
  }
  lines.splice(at, 0, ...block);
  return { start: at, end: at + block.length };
}

function circleSection(lines: string[], id: CircleId): Section {
  return sectionOf(lines, id) ?? insertSection(lines, circleById(id).heading, [], ["meet", "ikigai"]);
}

export function addEntry(text: string, id: CircleId, value: string): string {
  const v = oneLine(value);
  if (!v) return text;
  const { lines, eol } = split(text);
  const sec = circleSection(lines, id);
  const { items, placeholders } = entriesIn(lines, sec);
  if (placeholders.length && (!items.length || placeholders[0] > items[items.length - 1].line)) {
    lines[placeholders[0]] = `- ${v}`;
  } else if (items.length) {
    lines.splice(items[items.length - 1].end, 0, `- ${v}`);
  } else {
    let at = sec.end;
    while (at - 1 > sec.start && lines[at - 1].trim() === "") at--;
    // A blank line first, so a bullet after the prompts callout isn't read as part of it.
    const add = lines[at - 1].trim() === "" ? [`- ${v}`] : ["", `- ${v}`];
    lines.splice(at, 0, ...add);
  }
  return join(lines, eol);
}

/** The `index`-th entry of a circle, as `parse` lists them. */
function entryAt(lines: string[], id: CircleId, index: number): Entry | null {
  const sec = sectionOf(lines, id);
  return sec ? entriesIn(lines, sec).items[index] ?? null : null;
}

/** Removes an entry and its indented lines. The last one leaves the `- ` placeholder behind. */
export function removeEntry(text: string, id: CircleId, index: number): string {
  const { lines, eol } = split(text);
  const e = entryAt(lines, id, index);
  if (!e) return text;
  const sec = sectionOf(lines, id) as Section;
  const others = entriesIn(lines, sec).items.length - 1;
  const hasPlaceholder = entriesIn(lines, sec).placeholders.length > 0;
  lines.splice(e.line, e.end - e.line, ...(others === 0 && !hasPlaceholder ? ["- "] : []));
  return join(lines, eol);
}

export function renameEntry(text: string, id: CircleId, index: number, value: string): string {
  const v = oneLine(value);
  if (!v) return text;
  const { lines, eol } = split(text);
  const e = entryAt(lines, id, index);
  if (!e) return text;
  const m = /^([-*+]\s(?:\[.\]\s)?)/.exec(lines[e.line]);
  const kept = splitServes(e.text).serves;
  const { text: t, serves } = splitServes(v);
  lines[e.line] = `${m ? m[1] : "- "}${t}${servesField(serves.length ? serves : kept)}`;
  return join(lines, eol);
}

/** Sets what an entry serves, on every copy of it, so all its circles agree. */
export function setServes(text: string, entry: string, serves: readonly string[]): string {
  const k = norm(entry);
  const list = [...new Set(serves.map((s) => s.trim()).filter(Boolean))];
  const { lines, eol } = split(text);
  for (const c of CIRCLES) {
    const sec = sectionOf(lines, c.id);
    if (!sec) continue;
    for (const e of entriesIn(lines, sec).items) {
      const { text: t } = splitServes(e.text);
      if (norm(t) !== k) continue;
      const m = /^([-*+]\s(?:\[.\]\s)?)/.exec(lines[e.line]);
      lines[e.line] = `${m ? m[1] : "- "}${t}${servesField(list)}`;
    }
  }
  return join(lines, eol);
}

/** Renames an entry everywhere it is written, so it stays in the same circles. */
export function renameEverywhere(text: string, from: string, value: string): string {
  const k = norm(from);
  let out = text;
  for (const c of CIRCLES) {
    const doc = parse(out);
    doc.entries[c.id].forEach((e, i) => {
      if (norm(e) === k) out = renameEntry(out, c.id, i, value);
    });
  }
  return out;
}

/** Puts an entry in a circle, or takes it out, matching by `norm`. */
export function setMembership(text: string, entry: string, id: CircleId, inCircle: boolean): string {
  const k = norm(entry);
  const doc = parse(text);
  const at = doc.entries[id].findIndex((e) => norm(e) === k);
  if (inCircle) return at >= 0 ? text : addEntry(text, id, splitServes(entry).text + servesField(doc.serves[k] ?? splitServes(entry).serves));
  let out = text;
  // Take out every copy, last first so the indexes stay right.
  const idx = doc.entries[id].map((e, i) => (norm(e) === k ? i : -1)).filter((i) => i >= 0).reverse();
  for (const i of idx) out = removeEntry(out, id, i);
  return out;
}

/** Moves an entry from one circle to another (with what it serves); already in the other, it just leaves. */
export function moveEntry(text: string, entry: string, from: CircleId, to: CircleId): string {
  if (from === to) return text;
  return setMembership(setMembership(text, entry, to, true), entry, from, false);
}

export function setOverlap(text: string, id: OverlapId, field: OverlapField, value: string): string {
  const v = oneLine(value);
  const { lines, eol } = split(text);
  const o = overlapById(id);
  if (!sectionOf(lines, "meet")) insertSection(lines, MEET_HEADING, [], ["ikigai"]);
  let sec = overlapSection(lines, id);
  if (!sec) {
    const meet = sectionOf(lines, "meet") as Section;
    let at = meet.end;
    while (at - 1 > meet.start && lines[at - 1].trim() === "") at--;
    const block = ["", `### ${o.name} — ${o.meaning}`, "", `*${FIELD_LABEL.both}:* `, `*${FIELD_LABEL.words}:* `];
    lines.splice(at, 0, ...block);
    const added = overlapSection(lines, id);
    // It was written just above; if it still can't be found, leave the note as it was.
    if (!added) return text;
    sec = added;
  }
  const line = `*${FIELD_LABEL[field]}:* ${v}`;
  for (let i = sec.start + 1; i < sec.end; i++) {
    if (FIELD_RE[field].test(lines[i])) {
      lines[i] = line;
      return join(lines, eol);
    }
  }
  // No line for this field yet: after the other field's line, or under the heading.
  const other: OverlapField = field === "both" ? "words" : "both";
  let at = sec.start + 1;
  for (let i = sec.start + 1; i < sec.end; i++) if (FIELD_RE[other].test(lines[i])) at = field === "both" ? i : i + 1;
  if (at === sec.start + 1) lines.splice(at, 0, "", line);
  else lines.splice(at, 0, line);
  return join(lines, eol);
}

export function setIkigai(text: string, value: string): string {
  const v = oneLine(value);
  const { lines, eol } = split(text);
  let sec = sectionOf(lines, "ikigai");
  if (!sec) sec = insertSection(lines, IKIGAI_HEADING, [IKIGAI_PLACEHOLDER], []);
  const body: number[] = [];
  let placeholder = -1;
  for (let i = sec.start + 1; i < sec.end; i++) {
    if (!lines[i].trim()) continue;
    if (isIkigaiPlaceholder(lines[i])) placeholder = i;
    else body.push(i);
  }
  if (body.length) {
    // The sentence replaces what was there; an emptied centre keeps no line, nor the blank before it.
    lines.splice(body[0], body[body.length - 1] - body[0] + 1, ...(v ? [v] : []));
    if (!v && body[0] > 0 && lines[body[0] - 1].trim() === "" && (lines[body[0]] ?? "").trim() === "") lines.splice(body[0] - 1, 1);
  } else if (v) {
    const at = placeholder >= 0 ? placeholder + 1 : sec.start + 1;
    lines.splice(at, 0, "", v);
  }
  return join(lines, eol);
}

// ── A new note ─────────────────────────────────────────────────────────────────────────────────────

export function noteTemplate(prompts: Record<CircleId, string[]> = DEFAULT_PROMPTS): string {
  const out: string[] = [
    "# 🎯 Ikigai",
    "",
    "Your reason for being: where what you love, what the world needs, what you're good at and what you can be paid for all meet.",
    "",
    "One entry per bullet. **An entry belongs to every circle it's written under, word for word**, which is how the overlaps are found.",
    "",
  ];
  for (const c of CIRCLES) {
    out.push(`## ${c.heading}`, "", "> [!question]- Prompts");
    for (const p of prompts[c.id] ?? []) out.push(`> - ${p}`);
    out.push("", "- ", "");
  }
  out.push(`## ${MEET_HEADING}`, "");
  for (const o of OVERLAPS) out.push(`### ${o.name} — ${o.meaning}`, "", `*${FIELD_LABEL.both}:* `, `*${FIELD_LABEL.words}:* `, "");
  out.push(`## ${IKIGAI_HEADING}`, "", IKIGAI_PLACEHOLDER, "");
  return out.join("\n");
}
