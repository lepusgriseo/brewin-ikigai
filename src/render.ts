// The browser side of the image export: the theme's colours as plain values, and an SVG drawn to PNG.

import type { Palette } from "./exportImage";

/** A CSS colour or variable as the browser resolves it ("rgb(…)"), read off a hidden element. */
function resolve(prop: "color" | "font-family", value: string): string {
  const probe = activeDocument.body.createDiv({ cls: "brewin-ikigai-probe" });
  probe.style.setProperty(prop, value);
  const out = getComputedStyle(probe).getPropertyValue(prop);
  probe.remove();
  return out.trim();
}

/** The theme in use now, written out for an image file. */
export function themePalette(): Palette {
  const c = (v: string) => resolve("color", `var(${v})`);
  return {
    background: c("--background-primary"),
    panel: c("--background-secondary"),
    border: c("--background-modifier-border"),
    text: c("--text-normal"),
    muted: c("--text-muted"),
    accent: c("--text-accent"),
    font: resolve("font-family", "var(--font-interface)") || "sans-serif",
    circles: { love: c("--color-red"), needs: c("--color-green"), good: c("--color-blue"), paid: c("--color-yellow") },
  };
}

/** SVG text → PNG bytes, at `scale` times its size so it stays sharp on a phone. */
export async function svgToPng(svg: string, width: number, height: number, scale: number): Promise<ArrayBuffer> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok();
      img.onerror = () => fail(new Error("The diagram couldn't be drawn."));
      img.src = url;
    });
    const canvas = createEl("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas to draw on.");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The image couldn't be made.");
    return await blob.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}
