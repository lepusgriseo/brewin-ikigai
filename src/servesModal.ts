// "Serves…": pick what an entry serves. Pillars come from settings; goals and projects from Brewin
// Planner when it's installed (its read-only `api`). Anything typed that matches none of them can be
// used as a plain name, the way a pillar is written.

import { App, SuggestModal, TFile } from "obsidian";

export interface ServesOption {
  kind: "pillar" | "goal" | "project" | "typed";
  /** What goes in the field: a plain name, or a link. */
  value: string;
  label: string;
}

interface PlannerApi {
  goals?: () => { open: { goal: { path: string; name: string } }[]; other: { goal: { path: string; name: string } }[] };
  projects?: () => { path: string; name: string; status: string | null }[];
}

const KIND_LABEL: Record<ServesOption["kind"], string> = { pillar: "Pillar", goal: "Goal", project: "Project", typed: "New" };

/** Goals and projects from Brewin Planner, or nothing when it isn't there (or is older). */
export function plannerOptions(app: App, notePath: string): ServesOption[] {
  const plugins = (app as unknown as { plugins?: { plugins?: Record<string, { api?: PlannerApi } | undefined> } }).plugins?.plugins;
  const api = plugins?.["brewin-tasks"]?.api;
  const out: ServesOption[] = [];
  const link = (path: string, name: string) => {
    const f = app.vault.getAbstractFileByPath(path);
    return `[[${f instanceof TFile ? app.metadataCache.fileToLinktext(f, notePath, true) : name}]]`;
  };
  try {
    const g = api?.goals?.();
    for (const row of [...(g?.open ?? []), ...(g?.other ?? [])]) out.push({ kind: "goal", value: link(row.goal.path, row.goal.name), label: row.goal.name });
  } catch {
    /* an older Planner: no goals */
  }
  try {
    for (const p of api?.projects?.() ?? []) if (p.status !== "done") out.push({ kind: "project", value: link(p.path, p.name), label: p.name });
  } catch {
    /* an older Planner: no projects */
  }
  return out;
}

export class ServesModal extends SuggestModal<ServesOption> {
  constructor(app: App, private options: ServesOption[], private taken: readonly string[], private onPick: (o: ServesOption) => void) {
    super(app);
    this.setPlaceholder("What does it serve? A pillar, a goal or a project…");
    this.modalEl.addClass("brewin-ikigai-serves-modal");
    this.setInstructions([
      { command: "↵", purpose: "to link" },
      { command: "esc", purpose: "to cancel" },
    ]);
  }

  getSuggestions(query: string): ServesOption[] {
    const q = query.trim().toLowerCase();
    const free = this.options.filter((o) => !this.taken.includes(o.value));
    const hits = q ? free.filter((o) => o.label.toLowerCase().includes(q)) : free;
    const exact = this.options.some((o) => o.label.toLowerCase() === q);
    if (q && !exact) hits.push({ kind: "typed", value: query.trim(), label: query.trim() });
    return hits.slice(0, 60);
  }

  renderSuggestion(o: ServesOption, el: HTMLElement): void {
    el.addClass("brewin-ikigai-serves-option");
    el.createSpan({ cls: `brewin-ikigai-serves-kind is-${o.kind}`, text: KIND_LABEL[o.kind] });
    el.createSpan({ text: o.kind === "typed" ? `Use “${o.label}”` : o.label });
  }

  onChooseSuggestion(o: ServesOption): void {
    this.onPick(o);
  }
}
