import { App, PluginSettingTab, SettingDefinitionItem, SettingDefinitionPage } from "obsidian";
import { Defs, Heading, group, grouped, heading, note, settingRow } from "./settingDefs";
import { CIRCLES, CircleId, DEFAULT_PROMPTS } from "./ikigai";
import type BrewinIkigaiPlugin from "./main";

export interface IkigaiSettings {
  /** The note the ikigai lives in. */
  notePath: string;
  /** The questions shown with each circle, one per line in settings. */
  prompts: Record<CircleId, string[]>;
  /** The pillars an entry can serve (plain names), offered first under "Serves…". */
  pillars: string[];
  /** Where dated snapshots go; "" for "Ikigai snapshots" beside the note. */
  snapshotsFolder: string;
  /** Feature switches: off hides the feature's buttons and commands; what it wrote stays. */
  servesOn: boolean;
  snapshotsOn: boolean;
  exportOn: boolean;
  /** Offer the guided fill while the note is blank. */
  guideOffer: boolean;
}

const copyPrompts = (p: Record<CircleId, string[]>) =>
  Object.fromEntries(CIRCLES.map((c) => [c.id, [...(p[c.id] ?? [])]])) as Record<CircleId, string[]>;

export const DEFAULT_SETTINGS: IkigaiSettings = {
  notePath: "Ikigai.md",
  prompts: copyPrompts(DEFAULT_PROMPTS),
  pillars: [],
  snapshotsFolder: "",
  servesOn: true,
  snapshotsOn: true,
  exportOn: true,
  guideOffer: true,
};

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
  const pillars = Array.isArray(r.pillars) ? [...new Set(r.pillars.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()))] : [];
  const snapshotsFolder = typeof r.snapshotsFolder === "string" ? r.snapshotsFolder.trim() : "";
  const flag = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  return {
    notePath,
    prompts,
    pillars,
    snapshotsFolder,
    servesOn: flag(r.servesOn, true),
    snapshotsOn: flag(r.snapshotsOn, true),
    exportOn: flag(r.exportOn, true),
    guideOffer: flag(r.guideOffer, true),
  };
}

type Switch = "servesOn" | "snapshotsOn" | "exportOn";

export class IkigaiSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: BrewinIkigaiPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const s = this.plugin.settings;
    const save = async () => {
      await this.plugin.saveSettings();
    };
    const page = (name: string, desc: string, items: Defs, displayValue?: () => string): SettingDefinitionPage => ({
      type: "page",
      name,
      desc,
      ...(displayValue ? { displayValue } : {}),
      items: grouped(items),
    });
    const onlyWhen = (items: Defs, on: () => boolean): Defs => items.map((d) => (d instanceof Heading ? d : { ...d, visible: on }));
    const feature = (key: Switch, title: string, desc: string, switchName: string, switchDesc: string, rest: Defs) => {
      const on = () => s[key];
      const sw = settingRow(switchName, switchDesc, (row) => row.addToggle((t) =>
        t.setValue(s[key]).onChange(async (v) => {
          s[key] = v;
          await save();
          this.update();
        }),
      ));
      return page(title, desc, [sw, ...onlyWhen(rest, on)], () => (on() ? "On" : "Off"));
    };

    const noteRows: Defs = [
      settingRow("Ikigai note", "The note your ikigai lives in, as a path from the vault's top folder. If it isn't there yet, Ikigai offers to create it.", (row) => row.addText((t) =>
        t.setPlaceholder("Ikigai.md").setValue(s.notePath).onChange(async (v) => {
          s.notePath = v.trim() || DEFAULT_SETTINGS.notePath;
          await save();
        }),
      )),
      settingRow("Offer the guided fill", "While the note is blank, the panel offers to walk you through it one circle at a time. The command works either way.", (row) => row.addToggle((t) =>
        t.setValue(s.guideOffer).onChange(async (v) => {
          s.guideOffer = v;
          await save();
        }),
      )),
    ];

    const promptRows: Defs = [note("The questions shown with each circle while you fill it, one per line.")];
    for (const c of CIRCLES) {
      promptRows.push(settingRow(`${c.emoji} ${c.label}`, undefined, (row) => row.addTextArea((t) => {
        t.setValue(s.prompts[c.id].join("\n")).onChange(async (v) => {
          s.prompts[c.id] = v.split("\n").map((x) => x.trim()).filter(Boolean);
          await save();
        });
        t.inputEl.rows = 4;
        t.inputEl.addClass("brewin-ikigai-setting-prompts");
      })));
    }
    promptRows.push(settingRow("Reset the prompts", "Put back the original questions for all four circles.", (row) => row.addButton((b) =>
      b.setButtonText("Reset the prompts").onClick(async () => {
        s.prompts = copyPrompts(DEFAULT_PROMPTS);
        await save();
        this.update();
      }),
    )));

    const servesRows: Defs = [
      heading("Pillars"),
      settingRow("Pillars", "One per line, such as Body, Skills, Knowledge. Offered first when you link an entry. With Brewin Planner installed, its goals and projects are offered too.", (row) => row.addTextArea((t) => {
        t.setPlaceholder("Body\nSkills\nKnowledge").setValue(s.pillars.join("\n")).onChange(async (v) => {
          s.pillars = [...new Set(v.split("\n").map((x) => x.trim()).filter(Boolean))];
          await save();
        });
        t.inputEl.rows = 4;
        t.inputEl.addClass("brewin-ikigai-setting-prompts");
      })),
    ];
    const snapshotRows: Defs = [
      settingRow("Snapshots folder", "Where a dated copy of the diagram goes. Empty: a folder called Ikigai snapshots beside the note.", (row) => row.addText((t) =>
        t.setPlaceholder("Ikigai snapshots").setValue(s.snapshotsFolder).onChange(async (v) => {
          s.snapshotsFolder = v.trim();
          await save();
        }),
      )),
    ];

    const general = [
      page("📄 The note", "Where your ikigai lives, and the guided fill.", noteRows),
      page("❓ Prompts", "The questions shown with each circle.", promptRows),
    ];
    const features = [
      feature("servesOn", "🧭 What entries serve", "Link an entry to a pillar, a goal or a project.", "What entries serve", "The Serves chips under each entry and the list in the centre. Off, the [serves:: …] fields stay in the note.", servesRows),
      feature("snapshotsOn", "🕰 Snapshots", "A dated copy of the diagram, to compare season with season.", "Snapshots", "The 🕰 button and the snapshot command. Off, snapshot notes are kept.", snapshotRows),
      feature("exportOn", "🖼 Image export", "The diagram as a picture for a review.", "Image export", "The image button and its command. The picture is saved where your attachments go, its embed copied to the clipboard.", []),
    ];
    return [group("General", general), group("Features", features)];
  }
}
