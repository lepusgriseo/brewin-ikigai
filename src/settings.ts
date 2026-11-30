import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import { Defs, grouped, heading, note, settingRow } from "./settingDefs";
import { CIRCLES, CircleId, DEFAULT_PROMPTS } from "./ikigai";
import type BrewinIkigaiPlugin from "./main";

export interface IkigaiSettings {
  /** The note the ikigai lives in. */
  notePath: string;
  /** The questions shown with each circle, one per line in settings. */
  prompts: Record<CircleId, string[]>;
}

const copyPrompts = (p: Record<CircleId, string[]>) =>
  Object.fromEntries(CIRCLES.map((c) => [c.id, [...(p[c.id] ?? [])]])) as Record<CircleId, string[]>;

export const DEFAULT_SETTINGS: IkigaiSettings = { notePath: "Ikigai.md", prompts: copyPrompts(DEFAULT_PROMPTS) };

/** Saved settings with anything missing or malformed replaced by the default. */
export function cleanSettings(raw: unknown): IkigaiSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<IkigaiSettings>;
  const prompts = copyPrompts(DEFAULT_PROMPTS);
  if (r.prompts && typeof r.prompts === "object") {
    for (const c of CIRCLES) {
      const v = (r.prompts as Record<string, unknown>)[c.id];
      if (Array.isArray(v)) prompts[c.id] = v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim());
    }
  }
  const notePath = typeof r.notePath === "string" && r.notePath.trim() ? r.notePath.trim() : DEFAULT_SETTINGS.notePath;
  return { notePath, prompts };
}

export class IkigaiSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: BrewinIkigaiPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const defs: Defs = [];

    defs.push(settingRow("Ikigai note", "The note your ikigai lives in, as a path from the vault's top folder. If it isn't there yet, Ikigai offers to create it.", (s) => s.addText((t) =>
        t
          .setPlaceholder("Ikigai.md")
          .setValue(this.plugin.settings.notePath)
          .onChange(async (v) => {
            this.plugin.settings.notePath = v.trim() || DEFAULT_SETTINGS.notePath;
            await this.plugin.saveSettings();
          }),
      )));

    defs.push(heading("Prompts"));
    defs.push(note("The questions shown with each circle while you fill it, one per line."));
    for (const c of CIRCLES) {
      defs.push(settingRow(`${c.emoji} ${c.label}`, undefined, (s) => s.addTextArea((t) => {
        t.setValue(this.plugin.settings.prompts[c.id].join("\n")).onChange(async (v) => {
          this.plugin.settings.prompts[c.id] = v.split("\n").map((x) => x.trim()).filter(Boolean);
          await this.plugin.saveSettings();
        });
        t.inputEl.rows = 4;
        t.inputEl.addClass("brewin-ikigai-setting-prompts");
      })));
    }
    defs.push(settingRow("Reset the prompts", "Put back the original questions for all four circles.", (s) => s.addButton((b) =>
      b.setButtonText("Reset the prompts").onClick(async () => {
        this.plugin.settings.prompts = copyPrompts(DEFAULT_PROMPTS);
        await this.plugin.saveSettings();
        this.update();
      }),
    )));
    return grouped(defs);
  }
}
