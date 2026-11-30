// The Ikigai view: the diagram, and a panel for whatever is tapped in it. A circle lists its entries
// (add, edit, remove, and "also in" for the other circles); an overlap shows what is in both of its
// circles and holds two lines of your own; the centre holds the one sentence. Side by side when the
// pane is wide, stacked on a phone.

import { ItemView, Notice, TAbstractFile, WorkspaceLeaf, setIcon } from "obsidian";
import {
  CIRCLES, CircleId, IkigaiDoc, OVERLAPS, OverlapField, OverlapId, addEntry, circleById, circlesOf, inAllFour,
  noteTemplate, overlapById, parse, removeEntry, renameEverywhere, setIkigai, setMembership, setOverlap, suggestionsFor,
} from "./ikigai";
import { Region, drawVenn, sameRegion } from "./venn";
import type BrewinIkigaiPlugin from "./main";
import { runAsync } from "./runAsync";

export const VIEW_TYPE = "brewin-ikigai";

export class IkigaiView extends ItemView {
  private text: string | null = null;
  private doc: IkigaiDoc | null = null;
  private region: Region = { kind: "circle", id: "love" };
  /** The circles a new entry also goes into, chosen under the add box. */
  private alsoIn = new Set<CircleId>();
  /** The entry being edited: its circle and position. */
  private editing: { id: CircleId; index: number } | null = null;
  /** A change made elsewhere while you were typing here waits until you leave the field. */
  private pendingReload = false;
  private focusAdd = false;
  private reloadTimer: number | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: BrewinIkigaiPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE;
  }
  getDisplayText(): string {
    return "Ikigai";
  }
  getIcon(): string {
    return "target";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("brewin-ikigai");
    const onFile = (f: TAbstractFile) => {
      if (f.path === this.plugin.store.path) this.reloadSoon();
    };
    this.registerEvent(this.app.vault.on("modify", onFile));
    this.registerEvent(this.app.vault.on("create", onFile));
    this.registerEvent(this.app.vault.on("delete", onFile));
    this.registerEvent(this.app.vault.on("rename", (f, old) => (f.path === this.plugin.store.path || old === this.plugin.store.path) && this.reloadSoon()));
    this.registerDomEvent(this.contentEl, "focusout", () => {
      window.setTimeout(() => {
        if (this.pendingReload && !this.typing()) void this.reload();
      }, 0);
    });
    await this.reload();
  }

  async onClose(): Promise<void> {
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
  }

  private typing(): boolean {
    const a = activeDocument.activeElement;
    return !!a && this.contentEl.contains(a) && (a.tagName === "INPUT" || a.tagName === "TEXTAREA");
  }

  private reloadSoon(): void {
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      this.reloadTimer = null;
      if (this.typing()) this.pendingReload = true;
      else void this.reload();
    }, 250);
  }

  /** Reads the note again. It redraws only when the note has changed, unless `force` (new settings). */
  async reload(force = false): Promise<void> {
    this.pendingReload = false;
    const text = await this.plugin.store.read();
    if (!force && text !== null && text === this.text && this.contentEl.childElementCount) return;
    this.text = text;
    this.doc = text === null ? null : parse(text);
    this.render();
  }

  /** One change to the note, then a redraw from what was written. */
  private async write(change: (text: string) => string): Promise<void> {
    if (!this.plugin.store.file()) await this.plugin.store.create(noteTemplate(this.plugin.settings.prompts));
    const next = await this.plugin.store.update(change);
    if (next === null) {
      new Notice("Ikigai: couldn't find the note to save to.");
      return;
    }
    this.text = next;
    this.doc = parse(next);
    this.render();
  }

  private pick(r: Region): void {
    if (sameRegion(r, this.region)) return;
    this.region = r;
    this.editing = null;
    this.alsoIn.clear();
    this.render();
  }

  // ── Drawing ──────────────────────────────────────────────────────────────────────────────────────

  private render(): void {
    const root = this.contentEl;
    root.empty();
    const head = root.createDiv({ cls: "brewin-ikigai-head" });
    head.createDiv({ cls: "brewin-ikigai-title", text: "Ikigai" });
    const open = head.createEl("button", { cls: "clickable-icon brewin-ikigai-icon-btn", attr: { "aria-label": "Open the note" } });
    setIcon(open, "file-text");
    open.addEventListener("click", () => void this.plugin.openNote());

    if (!this.doc) return this.renderMissing(root);

    const body = root.createDiv({ cls: "brewin-ikigai-body" });
    const layout = body.createDiv({ cls: "brewin-ikigai-layout" });
    const figure = layout.createDiv({ cls: "brewin-ikigai-figure" });
    drawVenn(figure, this.doc, this.region, (r) => this.pick(r));
    figure.createDiv({
      cls: "brewin-ikigai-hint",
      text: "Tap a circle to add to it, an overlap to see what's in both, the centre for your ikigai.",
    });
    const panel = layout.createDiv({ cls: "brewin-ikigai-panel" });
    if (this.region.kind === "circle") this.renderCircle(panel, this.region.id);
    else if (this.region.kind === "overlap") this.renderOverlap(panel, this.region.id);
    else this.renderCentre(panel);
  }

  private renderMissing(root: HTMLElement): void {
    const box = root.createDiv({ cls: "brewin-ikigai-panel brewin-ikigai-missing" });
    box.createEl("h3", { text: "Start your ikigai" });
    box.createEl("p", { text: `It will live in ${this.plugin.store.path}: one plain note you can also read and edit by hand.` });
    const row = box.createDiv({ cls: "brewin-ikigai-row" });
    const create = row.createEl("button", { cls: "mod-cta brewin-ikigai-btn", text: "Create the note" });
    create.addEventListener("click", () => runAsync(async () => {
      await this.plugin.store.create(noteTemplate(this.plugin.settings.prompts));
      await this.reload();
    }));
    const where = row.createEl("button", { cls: "brewin-ikigai-btn", text: "Choose where" });
    where.addEventListener("click", () => this.plugin.openSettings());
  }

  private panelHead(panel: HTMLElement, title: string, opts: { swatch?: CircleId; badge?: string; sub?: string; emoji?: string }): void {
    const head = panel.createDiv({ cls: "brewin-ikigai-panel-head" });
    if (opts.swatch) head.createSpan({ cls: `brewin-ikigai-swatch brewin-ikigai-c-${opts.swatch}` });
    if (opts.emoji) head.createSpan({ cls: "brewin-ikigai-emoji", text: opts.emoji });
    head.createEl("h3", { text: title });
    if (opts.badge) head.createSpan({ cls: "brewin-ikigai-badge", text: opts.badge });
    if (opts.sub) panel.createDiv({ cls: "brewin-ikigai-sub", text: opts.sub });
  }

  /** Toggle chips for "which other circles", coloured by circle. */
  private circleChips(parent: HTMLElement, label: string, except: CircleId, isOn: (id: CircleId) => boolean, onToggle: (id: CircleId, on: boolean) => void): void {
    const row = parent.createDiv({ cls: "brewin-ikigai-chips" });
    row.createSpan({ cls: "brewin-ikigai-chips-label", text: label });
    for (const c of CIRCLES) {
      if (c.id === except) continue;
      const on = isOn(c.id);
      const chip = row.createEl("button", {
        cls: `brewin-ikigai-chip brewin-ikigai-c-${c.id}${on ? " is-on" : ""}`,
        text: c.short,
        attr: { "aria-pressed": String(on), "aria-label": `${on ? "In" : "Not in"} ${c.label.toLowerCase()}` },
      });
      chip.addEventListener("click", () => onToggle(c.id, !on));
    }
  }

  private renderCircle(panel: HTMLElement, id: CircleId): void {
    const doc = this.doc as IkigaiDoc;
    const c = circleById(id);
    const items = doc.entries[id];
    panel.addClass(`brewin-ikigai-c-${id}`);
    this.panelHead(panel, c.label, { swatch: id, emoji: c.emoji, badge: items.length ? String(items.length) : undefined });

    // Adding comes first, so on a phone the box is in reach above the keyboard.
    const add = panel.createDiv({ cls: "brewin-ikigai-add" });
    const input = add.createEl("input", {
      type: "text",
      cls: "brewin-ikigai-input",
      attr: { placeholder: `Add to ${c.label.toLowerCase()}…`, enterkeyhint: "done", "aria-label": `Add to ${c.label.toLowerCase()}` },
    });
    const btn = add.createEl("button", { cls: "mod-cta brewin-ikigai-btn", text: "Add" });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return input.focus();
      if (circlesOf(this.doc as IkigaiDoc, v).includes(id)) {
        new Notice(`“${v}” is already in ${c.label.toLowerCase()}.`);
        return input.select();
      }
      const also = [...this.alsoIn];
      this.alsoIn.clear();
      this.focusAdd = true;
      await this.write((t) => also.reduce((acc, cid) => setMembership(acc, v, cid, true), addEntry(t, id, v)));
    };
    btn.addEventListener("click", () => void submit());
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        void submit();
      }
    });
    this.circleChips(panel, "Also in", id, (o) => this.alsoIn.has(o), (o, on) => {
      if (on) this.alsoIn.add(o);
      else this.alsoIn.delete(o);
      const keep = input.value;
      this.render();
      const again = this.contentEl.querySelector<HTMLInputElement>(".brewin-ikigai-add input");
      if (again) again.value = keep;
    });

    const prompts = this.plugin.settings.prompts[id] ?? [];
    if (prompts.length) {
      const det = panel.createEl("details", { cls: "brewin-ikigai-prompts" });
      if (!items.length) det.setAttr("open", "");
      det.createEl("summary", { text: "Prompts" });
      const ul = det.createEl("ul");
      for (const p of prompts) ul.createEl("li", { text: p });
    }

    if (!items.length) {
      panel.createDiv({ cls: "brewin-ikigai-empty", text: "Nothing here yet. The prompts are a place to start." });
    }
    const list = panel.createDiv({ cls: "brewin-ikigai-list" });
    items.forEach((text, index) => this.renderEntry(list, id, text, index));

    if (this.focusAdd) {
      this.focusAdd = false;
      input.focus();
    }
  }

  private renderEntry(list: HTMLElement, id: CircleId, text: string, index: number): void {
    const doc = this.doc as IkigaiDoc;
    const card = list.createDiv({ cls: "brewin-ikigai-entry" });
    const main = card.createDiv({ cls: "brewin-ikigai-entry-main" });
    const editing = this.editing?.id === id && this.editing.index === index;
    if (editing) {
      const input = main.createEl("input", { type: "text", cls: "brewin-ikigai-input", attr: { enterkeyhint: "done", "aria-label": "Edit entry" } });
      input.value = text;
      const save = async () => {
        const v = input.value.trim();
        this.editing = null;
        if (!v || v === text) return this.render();
        // Renamed in every circle it's written under, so it stays in the same overlaps.
        await this.write((t) => renameEverywhere(t, text, v));
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void save(); }
        if (e.key === "Escape") { e.preventDefault(); this.editing = null; this.render(); }
      });
      const ok = main.createEl("button", { cls: "mod-cta brewin-ikigai-btn", text: "Save" });
      ok.addEventListener("click", () => void save());
      window.setTimeout(() => input.focus(), 0);
    } else {
      const span = main.createSpan({ cls: "brewin-ikigai-entry-text", text, attr: { role: "button", tabindex: "0", "aria-label": `Edit “${text}”` } });
      const edit = () => { this.editing = { id, index }; this.render(); };
      span.addEventListener("click", edit);
      span.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); edit(); }
      });
    }
    const del = main.createEl("button", { cls: "clickable-icon brewin-ikigai-icon-btn", attr: { "aria-label": `Remove from ${circleById(id).label.toLowerCase()}` } });
    setIcon(del, "trash-2");
    del.addEventListener("click", () => void this.write((t) => removeEntry(t, id, index)));

    const inCircles = new Set(circlesOf(doc, text));
    this.circleChips(card, "Also in", id, (o) => inCircles.has(o), (o, on) => void this.write((t) => setMembership(t, text, o, on)));
  }

  /** A one-line or multi-line field saved when you leave it. */
  private field(parent: HTMLElement, label: string, value: string, multi: boolean, placeholder: string, save: (v: string) => Promise<void>): HTMLInputElement | HTMLTextAreaElement {
    const wrap = parent.createDiv({ cls: "brewin-ikigai-field" });
    wrap.createEl("label", { text: label });
    const input = multi
      ? wrap.createEl("textarea", { cls: "brewin-ikigai-textarea", attr: { rows: "3", placeholder, "aria-label": label } })
      : wrap.createEl("input", { type: "text", cls: "brewin-ikigai-input", attr: { placeholder, enterkeyhint: "done", "aria-label": label } });
    input.value = value;
    const status = wrap.createDiv({ cls: "brewin-ikigai-status" });
    let saved = value;
    const commit = async () => {
      const v = input.value.replace(/\s*\n+\s*/g, " ").trim();
      if (v === saved) return;
      saved = v;
      await save(v);
    };
    input.addEventListener("change", () => void commit());
    if (!multi) {
      input.addEventListener("keydown", (e) => {
        if ((e as KeyboardEvent).key === "Enter") { e.preventDefault(); (input as HTMLInputElement).blur(); }
      });
    }
    input.addEventListener("input", () => status.setText(input.value.trim() === saved ? "" : "Saved when you leave the box"));
    return input;
  }

  private renderOverlap(panel: HTMLElement, id: OverlapId): void {
    const doc = this.doc as IkigaiDoc;
    const o = overlapById(id);
    const [a, b] = o.circles.map(circleById);
    const shared = suggestionsFor(doc, id);
    this.panelHead(panel, o.name, { sub: `${a.label} + ${b.label.toLowerCase()}` });

    const sug = panel.createDiv({ cls: "brewin-ikigai-suggest" });
    sug.createDiv({ cls: "brewin-ikigai-section-label", text: `In both lists · ${shared.length}` });
    if (shared.length) {
      const row = sug.createDiv({ cls: "brewin-ikigai-chips" });
      for (const s of shared) row.createSpan({ cls: "brewin-ikigai-tag", text: s });
    } else {
      sug.createDiv({
        cls: "brewin-ikigai-empty brewin-ikigai-empty-small",
        text: `Nothing is in both yet. Write an entry under ${a.label.toLowerCase()} and ${b.label.toLowerCase()} (the "Also in" buttons do it) and it shows here.`,
      });
    }
    const save = (f: OverlapField) => (v: string) => this.write((t) => setOverlap(t, id, f, v));
    const both = this.field(panel, "In both lists", doc.overlaps[id].both, false, "The ones that matter most", save("both"));
    if (shared.length) {
      const use = panel.createEl("button", { cls: "brewin-ikigai-btn brewin-ikigai-use", text: "Use the list above" });
      use.addEventListener("click", () => {
        both.value = shared.join(", ");
        void save("both")(both.value);
      });
      // Keep the button just under its field.
      both.parentElement?.appendChild(use);
    }
    this.field(panel, "In my words", doc.overlaps[id].words, true, `What ${o.name.toLowerCase()} means for you, in a sentence`, save("words"));
  }

  private renderCentre(panel: HTMLElement): void {
    const doc = this.doc as IkigaiDoc;
    this.panelHead(panel, "My ikigai", { emoji: "🎯", sub: "Where all four meet: one sentence." });

    const all = inAllFour(doc);
    const top = panel.createDiv({ cls: "brewin-ikigai-suggest" });
    top.createDiv({ cls: "brewin-ikigai-section-label", text: `In all four circles · ${all.length}` });
    if (all.length) {
      const row = top.createDiv({ cls: "brewin-ikigai-chips" });
      for (const s of all) row.createSpan({ cls: "brewin-ikigai-tag", text: s });
    } else {
      top.createDiv({ cls: "brewin-ikigai-empty brewin-ikigai-empty-small", text: "Nothing is in all four yet; your four overlaps below are the way in." });
    }

    const grid = panel.createDiv({ cls: "brewin-ikigai-overlaps" });
    for (const o of OVERLAPS) {
      const words = doc.overlaps[o.id].words;
      const card = grid.createEl("button", { cls: "brewin-ikigai-overlap-card", attr: { "aria-label": `${o.name}: ${words || "not written yet"}` } });
      card.createDiv({ cls: "brewin-ikigai-overlap-name", text: `${o.name} · ${suggestionsFor(doc, o.id).length} shared` });
      card.createDiv({ cls: `brewin-ikigai-overlap-words${words ? "" : " is-empty"}`, text: words || "Not written yet" });
      card.addEventListener("click", () => this.pick({ kind: "overlap", id: o.id }));
    }

    this.field(panel, "My ikigai", doc.ikigai, true, "One sentence, where all four meet.", (v) => this.write((t) => setIkigai(t, v)));
  }
}
