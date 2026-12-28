// "Add to a circle": one entry into one or more circles, without opening the diagram.

import { App, Modal } from "obsidian";
import { CIRCLES, CircleId } from "./ikigai";

export class AddModal extends Modal {
  private picked: Set<CircleId>;

  constructor(app: App, private onAdd: (text: string, circles: CircleId[]) => Promise<void>, start: CircleId[] = ["love"]) {
    super(app);
    this.picked = new Set(start);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.modalEl.addClass("brewin-ikigai-window");
    contentEl.addClass("brewin-ikigai", "brewin-ikigai-modal");
    this.titleEl.setText("Add to your ikigai");
    const input = contentEl.createEl("input", {
      type: "text",
      cls: "brewin-ikigai-input",
      attr: { placeholder: "Something you love, are good at…", enterkeyhint: "done", "aria-label": "Entry" },
    });
    const chips = contentEl.createDiv({ cls: "brewin-ikigai-chips" });
    chips.createSpan({ cls: "brewin-ikigai-chips-label", text: "In" });
    const draw = () => {
      chips.querySelectorAll("button").forEach((b) => b.remove());
      for (const c of CIRCLES) {
        const on = this.picked.has(c.id);
        const b = chips.createEl("button", {
          cls: `brewin-ikigai-chip brewin-ikigai-c-${c.id}${on ? " is-on" : ""}`,
          text: c.short,
          attr: { "aria-pressed": String(on) },
        });
        b.addEventListener("click", () => {
          if (on && this.picked.size === 1) return; // at least one circle
          if (on) this.picked.delete(c.id);
          else this.picked.add(c.id);
          draw();
        });
      }
    };
    draw();
    const row = contentEl.createDiv({ cls: "brewin-ikigai-modal-buttons" });
    row.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    const add = row.createEl("button", { cls: "mod-cta", text: "Add" });
    const submit = async () => {
      const v = input.value.trim();
      if (!v) return input.focus();
      await this.onAdd(v, CIRCLES.map((c) => c.id).filter((id) => this.picked.has(id)));
      this.close();
    };
    add.addEventListener("click", () => void submit());
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        void submit();
      }
    });
    window.setTimeout(() => input.focus(), 0);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
