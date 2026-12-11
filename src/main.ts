import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { AddModal } from "./addModal";
import { CircleId, FillProgress, IkigaiDoc, circleById, fillProgress, noteTemplate, parse, setMembership } from "./ikigai";
import { localISO, snapshotText } from "./snapshot";
import { ikigaiSvg } from "./exportImage";
import { svgToPng, themePalette } from "./render";
import { IkigaiSettingTab, IkigaiSettings, cleanSettings } from "./settings";
import { IkigaiStore } from "./store";
import { IkigaiView, VIEW_TYPE } from "./view";

export default class BrewinIkigaiPlugin extends Plugin {
  settings!: IkigaiSettings;
  store!: IkigaiStore;
  /** The note as last read, for the api (which notes call synchronously). */
  private latest: IkigaiDoc | null = null;

  /**
   * Read-only, for notes: `app.plugins.plugins["brewin-ikigai"].api.progress()` from dataviewjs, as
   * the season review does to decide whether the plugin earns its place.
   */
  readonly api = {
    version: 1,
    /** How far the ikigai is filled in, or null when there's no note. */
    progress: (): FillProgress | null => (this.latest ? fillProgress(this.latest) : null),
  };

  private async readLatest(): Promise<void> {
    const text = await this.store.read();
    this.latest = text === null ? null : parse(text);
  }

  async onload(): Promise<void> {
    this.settings = cleanSettings(await this.loadData());
    this.store = new IkigaiStore(this.app, () => this.settings.notePath, () => this.settings.snapshotsFolder);

    this.registerView(VIEW_TYPE, (leaf: WorkspaceLeaf) => new IkigaiView(leaf, this));
    this.addRibbonIcon("target", "Ikigai", () => void this.openView());
    this.addCommand({ id: "open", name: "Open Ikigai", callback: () => void this.openView() });
    this.addCommand({
      id: "add",
      name: "Add to a circle",
      callback: () => new AddModal(this.app, (text, circles) => this.add(text, circles)).open(),
    });
    this.addCommand({
      id: "guide",
      name: "Fill it in, one circle at a time",
      callback: () => void this.openView().then(() => {
        const v = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]?.view;
        if (v instanceof IkigaiView) v.startGuide();
      }),
    });
    this.addCommand({
      id: "snapshot",
      name: "Take a dated snapshot",
      checkCallback: (checking) => {
        if (!this.settings.snapshotsOn) return false;
        if (!checking) void this.snapshot();
        return true;
      },
    });
    this.addCommand({
      id: "export-image",
      name: "Export the diagram as an image",
      checkCallback: (checking) => {
        if (!this.settings.exportOn) return false;
        if (!checking) void this.exportImage();
        return true;
      },
    });
    this.addCommand({ id: "open-note", name: "Open the Ikigai note", callback: () => void this.openNote() });
    this.addSettingTab(new IkigaiSettingTab(this.app, this));
    this.app.workspace.onLayoutReady(() => void this.readLatest());
    this.registerEvent(this.app.vault.on("modify", (f) => {
      if (f.path === this.store.path) void this.readLatest();
    }));
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** The Ikigai view, in a tab of the main area: it's a place you work in, not a sidebar glance. */
  async openView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    void workspace.revealLeaf(leaf);
  }

  async openNote(): Promise<void> {
    const f = this.store.file();
    if (!f) {
      new Notice(`Ikigai: there's no note at ${this.store.path} yet. Open Ikigai to create it.`);
      return;
    }
    await this.app.workspace.getLeaf("tab").openFile(f);
  }

  openSettings(): void {
    const setting = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
    setting?.open();
    setting?.openTabById(this.manifest.id);
  }

  async add(text: string, circles: CircleId[]): Promise<void> {
    if (!this.store.file()) await this.store.create(noteTemplate(this.settings.prompts));
    const next = await this.store.update((t) => circles.reduce((acc, id) => setMembership(acc, text, id, true), t));
    if (next === null) {
      new Notice("Ikigai: couldn't find the note to save to.");
      return;
    }
    new Notice(`Added to ${circles.map((id) => circleById(id).short.toLowerCase()).join(" and ")}.`);
    this.refreshViews();
  }

  /** Today's snapshot of the ikigai, in its own note; the same day's is written over. */
  async snapshot(): Promise<string | null> {
    const text = await this.store.read();
    if (text === null) {
      new Notice(`Ikigai: there's no note at ${this.store.path} yet.`);
      return null;
    }
    const iso = localISO();
    const source = this.store.path.replace(/\.md$/i, "").split("/").pop() ?? "Ikigai";
    const path = await this.store.saveSnapshot(iso, snapshotText(parse(text), iso, source));
    new Notice(`Snapshot taken: ${path}`);
    this.refreshViews();
    return path;
  }

  /**
   * The ikigai as a PNG in the vault (where attachments go, beside the note), for a season review.
   * Drawn in the theme you're using now; its embed link goes to the clipboard.
   */
  async exportImage(): Promise<string | null> {
    const text = await this.store.read();
    if (text === null) {
      new Notice(`Ikigai: there's no note at ${this.store.path} yet.`);
      return null;
    }
    const iso = localISO();
    const { svg, width, height } = ikigaiSvg(parse(text), themePalette(), iso);
    const png = await svgToPng(svg, width, height, 2);
    const path = await this.app.fileManager.getAvailablePathForAttachment(`Ikigai ${iso}.png`, this.store.path);
    const file = await this.app.vault.createBinary(path, png);
    const embed = `![[${this.app.metadataCache.fileToLinktext(file, "", true)}]]`;
    try {
      await navigator.clipboard.writeText(embed);
      new Notice(`Saved ${file.path}. Its embed is on the clipboard: paste it into the season review.`);
    } catch {
      new Notice(`Saved ${file.path}.`);
    }
    return file.path;
  }

  refreshViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const v = leaf.view;
      if (v instanceof IkigaiView) void v.reload(true);
    }
  }
}
