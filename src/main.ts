import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { AddModal } from "./addModal";
import { CircleId, circleById, noteTemplate, setMembership } from "./ikigai";
import { IkigaiSettingTab, IkigaiSettings, cleanSettings } from "./settings";
import { IkigaiStore } from "./store";
import { IkigaiView, VIEW_TYPE } from "./view";

export default class BrewinIkigaiPlugin extends Plugin {
  settings!: IkigaiSettings;
  store!: IkigaiStore;

  async onload(): Promise<void> {
    this.settings = cleanSettings(await this.loadData());
    this.store = new IkigaiStore(this.app, () => this.settings.notePath);

    this.registerView(VIEW_TYPE, (leaf: WorkspaceLeaf) => new IkigaiView(leaf, this));
    this.addRibbonIcon("target", "Ikigai", () => void this.openView());
    this.addCommand({ id: "open", name: "Open Ikigai", callback: () => void this.openView() });
    this.addCommand({
      id: "add",
      name: "Add to a circle",
      callback: () => new AddModal(this.app, (text, circles) => this.add(text, circles)).open(),
    });
    this.addCommand({ id: "open-note", name: "Open the Ikigai note", callback: () => void this.openNote() });
    this.addSettingTab(new IkigaiSettingTab(this.app, this));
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

  refreshViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const v = leaf.view;
      if (v instanceof IkigaiView) void v.reload(true);
    }
  }
}
