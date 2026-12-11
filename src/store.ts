// The one note everything lives in. Changes go through vault.process, which hands back what it wrote,
// so the view re-reads that, never the metadata cache, which can lag a write by a moment.

import { App, TFile, normalizePath } from "obsidian";
import { notesIn } from "./notesIn";
import { snapshotDate } from "./snapshot";

export interface SnapshotFile {
  path: string;
  date: string;
}

export class IkigaiStore {
  constructor(private app: App, private pathSetting: () => string, private snapshotsSetting: () => string = () => "") {}

  /** Where snapshots go: the setting, or "Ikigai snapshots" beside the note. */
  get snapshotsFolder(): string {
    const set = this.snapshotsSetting().trim().replace(/^\/+|\/+$/g, "");
    if (set) return normalizePath(set);
    const dir = this.path.includes("/") ? this.path.slice(0, this.path.lastIndexOf("/")) : "";
    return normalizePath(`${dir ? dir + "/" : ""}Ikigai snapshots`);
  }

  /** Snapshots just written, until the metadata cache has read them (it lags a write). */
  private written = new Map<string, string>();

  /** Snapshot notes (with a `snapshot:` date), newest first. */
  snapshots(): SnapshotFile[] {
    const out: SnapshotFile[] = [];
    for (const f of notesIn(this.app, this.snapshotsFolder)) {
      const date = snapshotDate(this.app.metadataCache.getFileCache(f)?.frontmatter) ?? this.written.get(f.path) ?? null;
      if (date) out.push({ path: f.path, date });
    }
    return out.sort((a, b) => b.date.localeCompare(a.date) || b.path.localeCompare(a.path));
  }

  async readPath(path: string): Promise<string | null> {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof TFile ? this.app.vault.read(f) : null;
  }

  /** Writes the day's snapshot: a new note, or the same day's one again. Returns its path. */
  async saveSnapshot(iso: string, text: string): Promise<string> {
    const folder = this.snapshotsFolder;
    const path = normalizePath(`${folder}/Ikigai ${iso}.md`);
    const f = this.app.vault.getAbstractFileByPath(path);
    this.written.set(path, iso);
    if (f instanceof TFile) {
      await this.app.vault.process(f, () => text);
      return path;
    }
    if (!this.app.vault.getAbstractFileByPath(folder)) {
      try {
        await this.app.vault.createFolder(folder);
      } catch {
        /* made meanwhile */
      }
    }
    await this.app.vault.create(path, text);
    return path;
  }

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
