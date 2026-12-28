// The Ikigai view: the diagram, and a panel for whatever is tapped in it. A circle lists its entries
// (add, edit, remove, and "also in" for the other circles); an overlap shows what is in both of its
// circles and holds two lines of your own; the centre holds the one sentence. Side by side when the
// pane is wide, stacked on a phone.

import { ItemView, Menu, Notice, Platform, TAbstractFile, WorkspaceLeaf, setIcon } from "obsidian";
import {
  CIRCLES, CircleId, EXAMPLES, FILLED_AT, GUIDE_STEPS, IkigaiDoc, OVERLAPS, earlierEntries, fillProgress, isBlank, OverlapField, OverlapId, addEntry, circleById, circlesOf, inAllFour,
  moveEntry, noteTemplate, overlapById, parse, removeEntry, renameEverywhere, servedBy, servedLink, servedName, servesOf, setIkigai,
  setMembership, setOverlap, setServes, suggestionsFor,
} from "./ikigai";
import { AddModal } from "./addModal";
import { addBtn, iconBtn, MoreItem, moreBtn, viewBar } from "./bar";
import { ServesModal, ServesOption, plannerOptions } from "./servesModal";
import { changeLine, compareDocs, localISO, seasonOf } from "./snapshot";
import { Region, drawVenn, sameRegion } from "./venn";
import type BrewinIkigaiPlugin from "./main";
import { runAsync } from "./runAsync";

export const VIEW_TYPE = "brewin-ikigai";

export class IkigaiView extends ItemView {
  private text: string | null = null;
  private doc: IkigaiDoc | null = null;
  private region: Region = { kind: "circle", id: "love" };
  /** The entry whose circles and links are unfolded, by its text. */
  private unfolded: string | null = null;
  /** The entry being edited: its circle and position. */
  private editing: { id: CircleId; index: number } | null = null;
  /** A change made elsewhere while you were typing here waits until you leave the field. */
  private pendingReload = false;
  private focusAdd = false;
  private reloadTimer: number | null = null;
  /** The panel shows snapshots instead of the tapped region. */
  private history = false;
  /** The snapshot being compared with now, by path. */
  private compareWith: string | null = null;
  /** The guided fill's step, or null when it isn't running. */
  private guideStep: number | null = null;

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
    if (this.guideStep !== null) this.guideStep = null;
    if (this.history) {
      this.history = false;
      this.region = r;
      this.editing = null;
      return this.render();
    }
    if (sameRegion(r, this.region)) return;
    this.region = r;
    this.editing = null;
    this.unfolded = null;
    this.render();
  }

  // ── Drawing ──────────────────────────────────────────────────────────────────────────────────────

  private render(): void {
    const root = this.contentEl;
    root.empty();
    const bar = viewBar(root, "Ikigai");
    moreBtn(bar, "More for Ikigai", () => this.moreItems());
    if (this.doc) {
      const here = this.region.kind === "circle" ? [this.region.id] : undefined;
      addBtn(bar, "Add to a circle", () => new AddModal(this.app, (text, circles) => this.write((t) => circles.reduce((acc, id) => setMembership(acc, text, id, true), t)), here).open());
    }

    if (!this.doc) return this.renderMissing(root);

    const body = root.createDiv({ cls: "brewin-ikigai-body" });
    const layout = body.createDiv({ cls: "brewin-ikigai-layout" });
    const figure = layout.createDiv({ cls: "brewin-ikigai-figure" });
    drawVenn(figure, this.doc, this.region, (r) => this.pick(r));
    if (isBlank(this.doc)) figure.createDiv({ cls: "brewin-ikigai-hint", text: "Tap a circle to add to it, an overlap to see what's in both, the centre for your ikigai." });
    this.progressStrip(figure, this.doc);
    const served = this.plugin.settings.servesOn ? servedBy(this.doc) : [];
    if (served.length) {
      const line = figure.createEl("button", { cls: "brewin-ikigai-serves-line", attr: { "aria-label": "What your entries serve: open the centre" } });
      line.createSpan({ cls: "brewin-ikigai-serves-line-label", text: "Serves " });
      line.appendText(served.slice(0, 5).map((r) => `${servedName(r.serves)} (${r.entries.length})`).join(" · ") + (served.length > 5 ? ` · +${served.length - 5}` : ""));
      line.addEventListener("click", () => this.pick({ kind: "centre" }));
    }
    const panel = layout.createDiv({ cls: "brewin-ikigai-panel" });
    if (this.guideStep !== null) return this.renderGuide(panel);
    if (this.history && !this.plugin.settings.snapshotsOn) this.history = false;
    if (isBlank(this.doc) && !this.history && this.plugin.settings.guideOffer) this.guideOffer(panel);
    if (this.history) this.renderHistory(panel);
    else if (this.region.kind === "circle") this.renderCircle(panel, this.region.id);
    else if (this.region.kind === "overlap") this.renderOverlap(panel, this.region.id);
    else this.renderCentre(panel);
  }

  private moreItems(): MoreItem[] {
    const items: MoreItem[] = [];
    if (this.doc) {
      items.push({ title: "Fill it in, one circle at a time", icon: "list-checks", run: () => this.startGuide() });
      if (this.plugin.settings.snapshotsOn) {
        items.push({
          title: this.history ? "Back from the snapshots" : "Snapshots",
          icon: "history",
          run: () => {
            this.guideStep = null;
            this.history = !this.history;
            this.render();
          },
        });
      }
      if (this.plugin.settings.exportOn) items.push({ title: "Export as an image", icon: "image-down", run: () => runAsync(async () => void (await this.plugin.exportImage())) });
      items.push({ title: "Open the note", icon: "file-text", run: () => void this.plugin.openNote() });
    }
    items.push({ title: "Settings", icon: "settings", run: () => this.plugin.openSettings() });
    return items;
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

  private panelHead(panel: HTMLElement, title: string, opts: { swatch?: CircleId; badge?: string; sub?: string }): void {
    const head = panel.createDiv({ cls: "brewin-ikigai-panel-head" });
    if (opts.swatch) head.createSpan({ cls: `brewin-ikigai-swatch brewin-ikigai-c-${opts.swatch}` });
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
    this.panelHead(panel, c.label, { swatch: id, badge: items.length ? String(items.length) : undefined });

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
      this.focusAdd = true;
      await this.write((t) => addEntry(t, id, v));
    };
    btn.addEventListener("click", () => void submit());
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        void submit();
      }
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
      const grip = main.createEl("button", { cls: "clickable-icon brewin-ikigai-icon-btn brewin-ikigai-grip", attr: { "aria-label": `Move “${text}”: drag it onto a circle, or choose one` } });
      setIcon(grip, "grip-vertical");
      this.dragFrom(grip, card, id, text);
      grip.addEventListener("click", (e) => {
        // From the keyboard (no pointer position): under the grip rather than at 0,0.
        const r = grip.getBoundingClientRect();
        this.entryMenu(e.detail === 0 ? { x: r.left, y: r.bottom } : { x: e.clientX, y: e.clientY }, id, index, text, false);
      });
      const open = this.unfolded === text;
      const span = main.createDiv({
        cls: "brewin-ikigai-entry-text",
        attr: { role: "button", tabindex: "0", "aria-expanded": String(open), "aria-label": `${text}: its circles and what it serves` },
      });
      span.createDiv({ text });
      const also = circlesOf(doc, text).filter((o) => o !== id).map(circleById);
      const serves = this.plugin.settings.servesOn ? servesOf(doc, text).map(servedName) : [];
      if (!open && (also.length || serves.length)) {
        const line = span.createDiv({ cls: "brewin-ikigai-entry-line" });
        for (const o of also) {
          const s = line.createSpan({ cls: `brewin-ikigai-entry-also brewin-ikigai-c-${o.id}` });
          s.createSpan({ cls: "brewin-ikigai-swatch" });
          s.createSpan({ text: o.short });
        }
        if (serves.length) line.createSpan({ text: `Serves ${serves.join(", ")}` });
      }
      const unfold = () => {
        this.unfolded = open ? null : text;
        this.render();
      };
      span.addEventListener("click", unfold);
      // Holding does what the ⋯ beside it does, as a right-click does on a computer.
      if (Platform.isPhone) this.onHold(span, (x, y) => this.entryMenu({ x, y }, id, index, text, true));
      span.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (!Platform.isPhone) this.entryMenu({ x: e.clientX, y: e.clientY }, id, index, text, true);
      });
      span.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); unfold(); }
      });
      const more = iconBtn(main, "more-horizontal", `Edit, move or remove “${text}”`, () => {
        const r = more.getBoundingClientRect();
        this.entryMenu({ x: r.left, y: r.bottom }, id, index, text, true);
      }, "brewin-ikigai-icon-btn");
      more.setAttr("aria-haspopup", "menu");
      if (!open) return;
      const inCircles = new Set(circlesOf(doc, text));
      this.circleChips(card, "Also in", id, (o) => inCircles.has(o), (o, on) => void this.write((t) => setMembership(t, text, o, on)));
      if (this.plugin.settings.servesOn) this.servesRow(card, text);
    }
  }

  /** What an entry serves: a chip each (a link opens its note), × to drop one, and "Serves…" to add. */
  private servesRow(parent: HTMLElement, text: string): void {
    const doc = this.doc as IkigaiDoc;
    const serves = servesOf(doc, text);
    const row = parent.createDiv({ cls: "brewin-ikigai-chips brewin-ikigai-serves" });
    row.createSpan({ cls: "brewin-ikigai-chips-label", text: "Serves" });
    for (const s of serves) {
      const chip = row.createSpan({ cls: "brewin-ikigai-served" });
      const link = servedLink(s);
      const name = chip.createSpan({ cls: `brewin-ikigai-served-name${link ? " is-link" : ""}`, text: servedName(s) });
      if (link) {
        name.setAttrs({ role: "link", tabindex: "0", "aria-label": `Open ${servedName(s)}` });
        const open = () => void this.app.workspace.openLinkText(link, this.plugin.store.path, "tab");
        name.addEventListener("click", open);
        name.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
        });
      }
      const x = chip.createEl("button", { cls: "clickable-icon brewin-ikigai-served-x", attr: { "aria-label": `${text} no longer serves ${servedName(s)}` } });
      setIcon(x, "x");
      x.addEventListener("click", () => void this.write((t) => setServes(t, text, serves.filter((v) => v !== s))));
    }
    const add = row.createEl("button", { cls: "brewin-ikigai-chip brewin-ikigai-serves-add", attr: { "aria-label": `What “${text}” serves` } });
    setIcon(add, "plus");
    add.addEventListener("click", () => {
      const options: ServesOption[] = [
        ...this.plugin.settings.pillars.map((p): ServesOption => ({ kind: "pillar", value: p, label: p })),
        ...plannerOptions(this.app, this.plugin.store.path),
      ];
      new ServesModal(this.app, options, serves, (o) => void this.write((t) => setServes(t, text, [...serves, o.value]))).open();
    });
  }

  /** The centre's "What it serves": each pillar, goal or project, with the entries serving it. */
  private renderServed(panel: HTMLElement): void {
    const doc = this.doc as IkigaiDoc;
    const served = servedBy(doc);
    const box = panel.createDiv({ cls: "brewin-ikigai-suggest" });
    box.createDiv({ cls: "brewin-ikigai-section-label", text: `What it serves · ${served.length}` });
    if (!served.length) {
      box.createDiv({ cls: "brewin-ikigai-empty brewin-ikigai-empty-small", text: "Nothing linked yet. Tap an entry, then ＋ beside Serves, to name the pillar, goal or project it's for." });
      return;
    }
    const list = box.createDiv({ cls: "brewin-ikigai-served-list" });
    for (const row of served) {
      const line = list.createDiv({ cls: "brewin-ikigai-served-row" });
      const link = servedLink(row.serves);
      const name = line.createSpan({ cls: `brewin-ikigai-served-name${link ? " is-link" : ""}`, text: servedName(row.serves) });
      if (link) {
        name.setAttrs({ role: "link", tabindex: "0" });
        name.addEventListener("click", () => void this.app.workspace.openLinkText(link, this.plugin.store.path, "tab"));
      }
      line.createSpan({ cls: "brewin-ikigai-served-count", text: `${row.entries.length}` });
      line.createDiv({ cls: "brewin-ikigai-served-entries", text: row.entries.join(" · ") });
    }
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
    panel.createDiv({ cls: "brewin-ikigai-explain", text: o.explain });

    const sug = panel.createDiv({ cls: "brewin-ikigai-suggest" });
    sug.createDiv({ cls: "brewin-ikigai-section-label", text: `In both lists · ${shared.length}` });
    if (shared.length) {
      const row = sug.createDiv({ cls: "brewin-ikigai-chips" });
      for (const s of shared) row.createSpan({ cls: "brewin-ikigai-tag", text: s });
    } else {
      sug.createDiv({
        cls: "brewin-ikigai-empty brewin-ikigai-empty-small",
        text: `Nothing is in both yet. Write an entry under ${a.label.toLowerCase()} and ${b.label.toLowerCase()} and it shows here.`,
      });
    }
    const save = (f: OverlapField) => (v: string) => this.write((t) => setOverlap(t, id, f, v));
    const both = this.field(panel, "The ones that matter", doc.overlaps[id].both, false, "Pick from the list above", save("both"));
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
    this.panelHead(panel, "My ikigai", { sub: "Where all four meet: one sentence." });

    const all = inAllFour(doc);
    const top = panel.createDiv({ cls: "brewin-ikigai-suggest" });
    top.createDiv({ cls: "brewin-ikigai-section-label", text: `In all four circles · ${all.length}` });
    if (all.length) {
      const row = top.createDiv({ cls: "brewin-ikigai-chips" });
      for (const s of all) row.createSpan({ cls: "brewin-ikigai-tag", text: s });
    } else {
      top.createDiv({ cls: "brewin-ikigai-empty brewin-ikigai-empty-small", text: "Nothing is in all four yet. The overlaps below are the way in." });
    }

    const grid = panel.createDiv({ cls: "brewin-ikigai-overlaps" });
    for (const o of OVERLAPS) {
      const words = doc.overlaps[o.id].words;
      const card = grid.createEl("button", { cls: "brewin-ikigai-overlap-card", attr: { "aria-label": `${o.name}: ${words || "not written yet"}` } });
      card.createDiv({ cls: "brewin-ikigai-overlap-name", text: `${o.name} · ${suggestionsFor(doc, o.id).length} shared` });
      card.createDiv({ cls: "brewin-ikigai-overlap-explain", text: o.explain });
      card.createDiv({ cls: `brewin-ikigai-overlap-words${words ? "" : " is-empty"}`, text: words || "Not written yet" });
      card.addEventListener("click", () => this.pick({ kind: "overlap", id: o.id }));
    }

    this.field(panel, "My ikigai", doc.ikigai, true, "One sentence, where all four meet.", (v) => this.write((t) => setIkigai(t, v)));
    if (this.plugin.settings.servesOn) this.renderServed(panel);
  }

  /** Snapshots: take one, see the list, and compare one with now. */
  private renderHistory(panel: HTMLElement): void {
    const doc = this.doc as IkigaiDoc;
    this.panelHead(panel, "Snapshots", { sub: "A dated copy of the diagram, kept as its own note. Take one each season to see how it moves." });
    const snaps = this.plugin.store.snapshots();
    const today = localISO();
    const season = seasonOf(today);
    const row = panel.createDiv({ cls: "brewin-ikigai-row brewin-ikigai-history-actions" });
    const taken = snaps.some((s) => s.date === today);
    const take = row.createEl("button", { cls: "mod-cta brewin-ikigai-btn", text: taken ? "Take it again today" : "Take a snapshot" });
    take.addEventListener("click", () => runAsync(async () => {
      const path = await this.plugin.snapshot();
      if (path) this.compareWith = null;
    }));
    if (!snaps.some((s) => seasonOf(s.date) === season)) {
      panel.createDiv({ cls: "brewin-ikigai-empty brewin-ikigai-empty-small brewin-ikigai-history-nudge", text: `No snapshot in ${season} yet.` });
    }
    if (!snaps.length) {
      panel.createDiv({ cls: "brewin-ikigai-empty", text: `Snapshots go in ${this.plugin.store.snapshotsFolder}. Take the first, then another next season, and this shows what changed.` });
      return;
    }
    const list = panel.createDiv({ cls: "brewin-ikigai-history-list" });
    for (const s of snaps) {
      const on = this.compareWith === s.path;
      const b = list.createEl("button", { cls: `brewin-ikigai-history-row${on ? " is-on" : ""}`, attr: { "aria-pressed": String(on), "aria-label": `Compare ${s.date} with now` } });
      b.createSpan({ cls: "brewin-ikigai-history-date", text: s.date });
      b.createSpan({ cls: "brewin-ikigai-history-season", text: seasonOf(s.date) });
      b.addEventListener("click", () => {
        this.compareWith = on ? null : s.path;
        this.render();
      });
    }
    if (!this.compareWith) return;
    const box = panel.createDiv({ cls: "brewin-ikigai-compare" });
    const path = this.compareWith;
    void this.plugin.store.readPath(path).then((text) => {
      if (text === null || this.compareWith !== path) return;
      const change = compareDocs(parse(text), doc);
      const date = snaps.find((s) => s.path === path)?.date ?? "";
      box.createDiv({ cls: "brewin-ikigai-section-label", text: `Since ${date}` });
      if (change.same) {
        box.createDiv({ cls: "brewin-ikigai-empty brewin-ikigai-empty-small", text: "Nothing has changed since then." });
        return;
      }
      for (const c of change.circles) {
        const card = box.createDiv({ cls: `brewin-ikigai-compare-circle brewin-ikigai-c-${c.id}` });
        const head = card.createDiv({ cls: "brewin-ikigai-compare-head" });
        head.createSpan({ cls: `brewin-ikigai-swatch brewin-ikigai-c-${c.id}` });
        head.createSpan({ text: circleById(c.id).label });
        head.createSpan({ cls: "brewin-ikigai-compare-count", text: c.then === c.now ? `${c.now}` : `${c.then} → ${c.now}` });
        if (!changeLine(c)) card.createDiv({ cls: "brewin-ikigai-compare-same", text: "No change" });
        for (const e of c.added) card.createDiv({ cls: "brewin-ikigai-compare-added", text: `+ ${e}` });
        for (const e of c.gone) card.createDiv({ cls: "brewin-ikigai-compare-gone", text: `− ${e}` });
      }
      for (const o of change.overlaps) {
        const card = box.createDiv({ cls: "brewin-ikigai-compare-circle" });
        card.createDiv({ cls: "brewin-ikigai-compare-head", text: overlapById(o.id).name });
        card.createDiv({ cls: "brewin-ikigai-compare-then", text: `Then: ${o.then || "not written"}` });
        card.createDiv({ cls: "brewin-ikigai-compare-added", text: `Now: ${o.now || "not written"}` });
      }
      if (change.ikigai) {
        const card = box.createDiv({ cls: "brewin-ikigai-compare-circle" });
        card.createDiv({ cls: "brewin-ikigai-compare-head", text: "My ikigai" });
        card.createDiv({ cls: "brewin-ikigai-compare-then", text: `Then: ${change.ikigai.then || "not written"}` });
        card.createDiv({ cls: "brewin-ikigai-compare-added", text: `Now: ${change.ikigai.now || "not written"}` });
      }
    });
  }

  // ── The guided fill ──────────────────────────────────────────────────────────────────────────────

  /** Starts the guided fill at its first step (or the given one). */
  startGuide(step = 0): void {
    this.history = false;
    this.guideStep = Math.max(0, Math.min(GUIDE_STEPS.length - 1, step));
    this.syncGuideRegion();
    this.render();
  }

  /** The diagram lights the circle the guide is on, or the centre at the end. */
  private syncGuideRegion(): void {
    const step = GUIDE_STEPS[this.guideStep ?? 0];
    if (step.kind === "circle") this.region = { kind: "circle", id: step.id };
    else if (step.kind === "centre") this.region = { kind: "centre" };
  }

  private guideOffer(panel: HTMLElement): void {
    const card = panel.createDiv({ cls: "brewin-ikigai-guide-offer" });
    card.createDiv({ cls: "brewin-ikigai-guide-offer-title", text: "New here? Fill it in one circle at a time." });
    card.createDiv({ cls: "brewin-ikigai-sub", text: "Four circles with their questions and an example or two, then the overlaps, then your sentence. About ten minutes; stop whenever you like." });
    const b = card.createEl("button", { cls: "mod-cta brewin-ikigai-btn", text: "Start the guided fill" });
    b.addEventListener("click", () => this.startGuide());
  }

  private renderGuide(panel: HTMLElement): void {
    const doc = this.doc as IkigaiDoc;
    const i = this.guideStep ?? 0;
    const step = GUIDE_STEPS[i];
    panel.addClass("brewin-ikigai-guide");
    const top = panel.createDiv({ cls: "brewin-ikigai-guide-top" });
    top.createSpan({ cls: "brewin-ikigai-guide-count", text: `Step ${i + 1} of ${GUIDE_STEPS.length}` });
    const dots = top.createDiv({ cls: "brewin-ikigai-guide-dots", attr: { "aria-hidden": "true" } });
    GUIDE_STEPS.forEach((s, j) => dots.createSpan({ cls: `brewin-ikigai-guide-dot${j === i ? " is-on" : j < i ? " is-done" : ""}${s.kind === "circle" ? ` brewin-ikigai-c-${s.id}` : ""}` }));

    if (step.kind === "circle") this.guideCircle(panel, step.id);
    else if (step.kind === "overlaps") this.guideOverlaps(panel);
    else {
      this.panelHead(panel, "Where all four meet", { sub: "Read your four overlaps, then try one sentence that holds them. It can change; a rough one beats none." });
      const all = inAllFour(doc);
      if (all.length) {
        const row = panel.createDiv({ cls: "brewin-ikigai-chips" });
        row.createSpan({ cls: "brewin-ikigai-chips-label", text: "In all four" });
        for (const s of all) row.createSpan({ cls: "brewin-ikigai-tag", text: s });
      }
      for (const o of OVERLAPS) {
        const words = doc.overlaps[o.id].words;
        if (words) panel.createDiv({ cls: "brewin-ikigai-guide-recap", text: `${o.name}: ${words}` });
      }
      this.field(panel, "My ikigai", doc.ikigai, true, "One sentence, where all four meet.", (v) => this.write((t) => setIkigai(t, v)));
    }

    const nav = panel.createDiv({ cls: "brewin-ikigai-row brewin-ikigai-guide-nav" });
    const later = nav.createEl("button", { cls: "brewin-ikigai-btn brewin-ikigai-guide-later", text: "Finish later" });
    later.addEventListener("click", () => { this.guideStep = null; this.render(); });
    nav.createDiv({ cls: "brewin-ikigai-guide-spacer" });
    if (i > 0) {
      const back = nav.createEl("button", { cls: "brewin-ikigai-btn", text: "Back" });
      back.addEventListener("click", () => this.startGuide(i - 1));
    }
    const last = i === GUIDE_STEPS.length - 1;
    const nextStep = GUIDE_STEPS[i + 1];
    const next = nav.createEl("button", {
      cls: "mod-cta brewin-ikigai-btn",
      text: last ? "Done" : nextStep.kind === "circle" ? `Next: ${circleById(nextStep.id).short}` : nextStep.kind === "overlaps" ? "Next: the overlaps" : "Next: the centre",
    });
    next.addEventListener("click", () => {
      // Whatever is typed but not added yet goes in first, so Next never loses it.
      const pending = panel.querySelector<HTMLInputElement>(".brewin-ikigai-add input");
      const go = () => (last ? ((this.guideStep = null), (this.region = { kind: "centre" }), this.render()) : this.startGuide(i + 1));
      if (pending && pending.value.trim() && step.kind === "circle") {
        const v = pending.value.trim();
        runAsync(async () => {
          if (!circlesOf(this.doc as IkigaiDoc, v).includes(step.id)) await this.write((t) => addEntry(t, step.id, v));
          go();
        });
      } else go();
    });
  }

  private guideCircle(panel: HTMLElement, id: CircleId): void {
    const doc = this.doc as IkigaiDoc;
    const c = circleById(id);
    panel.addClass(`brewin-ikigai-c-${id}`);
    this.panelHead(panel, c.label, { swatch: id, badge: doc.entries[id].length ? String(doc.entries[id].length) : undefined });
    const prompts = this.plugin.settings.prompts[id] ?? [];
    if (prompts.length) {
      const ul = panel.createEl("ul", { cls: "brewin-ikigai-guide-prompts" });
      for (const p of prompts) ul.createEl("li", { text: p });
    }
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
      this.focusAdd = true;
      await this.write((t) => addEntry(t, id, v));
    };
    btn.addEventListener("click", () => void submit());
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void submit(); }
    });

    const ex = panel.createDiv({ cls: "brewin-ikigai-chips brewin-ikigai-guide-examples" });
    ex.createSpan({ cls: "brewin-ikigai-chips-label", text: "Such as" });
    for (const e of EXAMPLES[id]) ex.createSpan({ cls: "brewin-ikigai-guide-example", text: e });

    const earlier = earlierEntries(doc, id);
    if (earlier.length) {
      const row = panel.createDiv({ cls: "brewin-ikigai-chips brewin-ikigai-guide-also" });
      row.createSpan({ cls: "brewin-ikigai-chips-label", text: "Also here?" });
      for (const e of earlier) {
        const chip = row.createEl("button", { cls: `brewin-ikigai-chip brewin-ikigai-c-${id}`, text: e, attr: { "aria-label": `Add ${e} to ${c.label.toLowerCase()} too` } });
        chip.addEventListener("click", () => void this.write((t) => setMembership(t, e, id, true)));
      }
      panel.createDiv({ cls: "brewin-ikigai-sub brewin-ikigai-guide-why", text: "What you wrote before, offered here too: an entry in two circles is how their overlap is found." });
    }

    const items = doc.entries[id];
    if (items.length) {
      const row = panel.createDiv({ cls: "brewin-ikigai-chips brewin-ikigai-guide-so-far" });
      row.createSpan({ cls: "brewin-ikigai-chips-label", text: "So far" });
      for (const e of items) row.createSpan({ cls: "brewin-ikigai-tag", text: e });
    }
    if (this.focusAdd) {
      this.focusAdd = false;
      input.focus();
    }
  }

  private guideOverlaps(panel: HTMLElement): void {
    const doc = this.doc as IkigaiDoc;
    this.panelHead(panel, "Where they meet", { sub: "Each overlap is what two circles share. Say in a line what each means for you; skip any that's empty." });
    for (const o of OVERLAPS) {
      const [a, b] = o.circles.map(circleById);
      const box = panel.createDiv({ cls: "brewin-ikigai-guide-overlap" });
      box.createDiv({ cls: "brewin-ikigai-guide-overlap-name", text: `${o.name} · ${a.short} + ${b.short}` });
      box.createDiv({ cls: "brewin-ikigai-explain", text: o.explain });
      const shared = suggestionsFor(doc, o.id);
      if (shared.length) {
        const row = box.createDiv({ cls: "brewin-ikigai-chips" });
        for (const s of shared) row.createSpan({ cls: "brewin-ikigai-tag", text: s });
      } else {
        box.createDiv({ cls: "brewin-ikigai-empty brewin-ikigai-empty-small", text: `Nothing in both yet. Back in ${a.short.toLowerCase()} or ${b.short.toLowerCase()}, “Also here?” puts an entry in two circles.` });
      }
      this.field(box, `${o.name} in my words`, doc.overlaps[o.id].words, false, `What ${o.name.toLowerCase()} means for you`, (v) => this.write((t) => setOverlap(t, o.id, "words", v)));
    }
  }

  // ── Moving and editing entries by touch ──────────────────────────────────────────────────────────

  /** Edit, move to another circle, or remove: the menu for holding (phone), right-clicking or the grip. */
  private entryMenu(at: { x: number; y: number }, id: CircleId, index: number, text: string, withEdit: boolean): Menu {
    const doc = this.doc as IkigaiDoc;
    const menu = new Menu();
    if (withEdit) menu.addItem((i) => i.setTitle("Edit").setIcon("pencil").onClick(() => { this.editing = { id, index }; this.render(); }));
    const inCircles = circlesOf(doc, text);
    for (const c of CIRCLES) {
      if (c.id === id) continue;
      menu.addItem((i) =>
        i.setTitle(inCircles.includes(c.id) ? `Leave it only in ${c.label.toLowerCase()}` : `Move to ${c.label.toLowerCase()}`)
          .setIcon("arrow-right")
          .onClick(() => void this.move(text, id, c.id)),
      );
    }
    menu.addSeparator();
    menu.addItem((i) => i.setTitle(`Remove from ${circleById(id).label.toLowerCase()}`).setIcon("trash-2").onClick(() => void this.write((t) => removeEntry(t, id, index))));
    menu.showAtPosition(at);
    return menu;
  }

  private async move(text: string, from: CircleId, to: CircleId): Promise<void> {
    await this.write((t) => moveEntry(t, text, from, to));
    new Notice(`Moved “${text}” to ${circleById(to).label.toLowerCase()}.`);
  }

  /** Calls `fire` when the element is held still for half a second, and swallows the tap after it. */
  private onHold(el: HTMLElement, fire: (x: number, y: number) => void): void {
    let timer: number | null = null;
    let start: { x: number; y: number } | null = null;
    let held = false;
    const cancel = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      start = null;
    };
    el.addEventListener("pointerdown", (e) => {
      held = false;
      start = { x: e.clientX, y: e.clientY };
      timer = window.setTimeout(() => {
        timer = null;
        held = true;
        navigator.vibrate?.(10);
        fire(start?.x ?? e.clientX, start?.y ?? e.clientY);
      }, 500);
    });
    el.addEventListener("pointermove", (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) cancel();
    });
    el.addEventListener("pointerup", cancel);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("click", (e) => {
      if (held) { e.preventDefault(); e.stopPropagation(); held = false; }
    });
  }

  /** Dragging the grip onto a circle of the diagram moves the entry there. */
  private dragFrom(grip: HTMLElement, card: HTMLElement, from: CircleId, text: string): void {
    let ghost: HTMLElement | null = null;
    let target: CircleId | null = null;
    let origin: { x: number; y: number } | null = null;
    const regions = () => Array.from(this.contentEl.querySelectorAll<SVGGElement>(".brewin-ikigai-region[data-circle]"));
    const over = (x: number, y: number): CircleId | null => {
      const hit = activeDocument.elementFromPoint(x, y)?.closest<SVGGElement>(".brewin-ikigai-region[data-circle]");
      return (hit?.dataset.circle as CircleId | undefined) ?? null;
    };
    const end = () => {
      ghost?.remove();
      ghost = null;
      origin = null;
      card.removeClass("is-dragging");
      for (const r of regions()) r.removeClass("is-drop");
    };
    grip.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      origin = { x: e.clientX, y: e.clientY };
      target = null;
      try {
        grip.setPointerCapture(e.pointerId);
      } catch {
        /* no capture for this pointer: the drag still follows it over the grip's own events */
      }
    });
    grip.addEventListener("pointermove", (e) => {
      if (!origin) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 6) return;
        ghost = activeDocument.body.createDiv({ cls: "brewin-ikigai-ghost", text });
        card.addClass("is-dragging");
      }
      ghost.style.left = `${e.clientX + 12}px`;
      ghost.style.top = `${e.clientY + 12}px`;
      target = over(e.clientX, e.clientY);
      for (const r of regions()) r.toggleClass("is-drop", r.dataset.circle === target && target !== from);
    });
    grip.addEventListener("pointerup", (e) => {
      const dragged = !!ghost;
      end();
      if (!dragged) return;
      // A drag is not a click: the grip's menu stays shut.
      grip.addEventListener("click", (c) => { c.stopImmediatePropagation(); c.preventDefault(); }, { once: true, capture: true });
      const to = over(e.clientX, e.clientY);
      if (to && to !== from) void this.move(text, from, to);
    });
    grip.addEventListener("pointercancel", end);
  }

  /**
   * How filled in it is: a bar per circle (three entries fill one), the overlaps and the sentence.
   * The season review keeps the plugin only if this fills up; tapping it resumes the guide where
   * it's needed.
   */
  private progressStrip(parent: HTMLElement, doc: IkigaiDoc): void {
    const p = fillProgress(doc);
    const strip = parent.createEl("button", { cls: `brewin-ikigai-progress${p.done ? " is-done" : ""}`, attr: { "aria-label": `${p.line}.${p.done ? "" : " Continue filling it in."}` } });
    const bars = strip.createDiv({ cls: "brewin-ikigai-progress-bars", attr: { "aria-hidden": "true" } });
    for (const c of p.circles) {
      const bar = bars.createDiv({ cls: `brewin-ikigai-progress-bar brewin-ikigai-c-${c.id}` });
      bar.createDiv({ cls: "brewin-ikigai-progress-fill" }).style.width = `${Math.min(1, c.entries / FILLED_AT) * 100}%`;
    }
    strip.createDiv({ cls: "brewin-ikigai-progress-line", text: p.line });
    if (p.done) return;
    strip.addEventListener("click", () => {
      const firstCircle = p.circles.findIndex((c) => !c.filled);
      this.startGuide(firstCircle >= 0 ? firstCircle : p.overlapsWritten < 4 ? 4 : 5);
    });
  }
}
