// The one note everything lives in. Changes go through vault.process, which hands back what it wrote,
// so the view re-reads that, never the metadata cache, which can lag a write by a moment.

import { App, TFile, normalizePath } from "obsidian";

export class IkigaiStore {
  constructor(private app: App, private pathSetting: () => string) {}

  get path(): string {
    const p = normalizePath(this.pathSetting().trim() || "Ikigai.md");
    return p.toLowerCase().endsWith(".md") ? p : `${p}.md`;
  }

  file(): TFile | null {
    const f = this.app.vault.getAbstractFileByPath(this.path);
    return f instanceof TFile ? f : null;
  }

  async read(): Promise<string | null> {
    const f = this.file();
    return f ? this.app.vault.read(f) : null;
  }

  /** Changes the note in one step and returns the text now in it, or null when there is no note. */
  async update(change: (text: string) => string): Promise<string | null> {
    const f = this.file();
    return f ? this.app.vault.process(f, change) : null;
  }

  async create(text: string): Promise<TFile> {
    const dir = this.path.includes("/") ? this.path.slice(0, this.path.lastIndexOf("/")) : "";
    if (dir && !this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir);
    return this.app.vault.create(this.path, text);
  }
}
