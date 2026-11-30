# Brewin Ikigai

Find your ikigai in Obsidian: what you love, what the world needs, what you're good at and what you can be paid for, as a Venn diagram you can tap, with the overlaps worked out for you.

## How it works

- **Open Ikigai** (ribbon target icon, or the command) shows the diagram.
  - Tap a circle to add to it.
  - Tap an overlap (passion, mission, vocation, profession) to see what's in both of its circles and write what it means to you.
  - Tap the centre to write your ikigai in one sentence.
- **Each entry can be in more than one circle.** The *Also in* buttons put it in the others. An entry written under two circles is in their overlap: that's how the overlaps are found. The overlap statements and the centre sentence are always your own words.
- **Add to a circle** (command) adds an entry without opening the diagram.

## Your data is one plain note

Everything lives in one markdown note: `Ikigai.md` by default, or any path set in the plugin's settings. You can read and edit it without the plugin.

- Each circle is a `##` heading, recognised by its wording (*love*, *world needs*, *good at*, *paid for*). Your own emoji and phrasing are fine.
- Every bullet under a circle is an entry.
- An entry belongs to every circle it's written under, word for word. Case, punctuation and spacing don't count.
- `## Where they meet` has a `###` heading per overlap, each with an *In both lists:* line and an *In my words:* line.
- The `## … ikigai` section holds the sentence.

The plugin changes only those lines, through `vault.process`. Anything else in the note stays exactly as you wrote it: prompts, a diagram, notes to yourself. If the note doesn't exist, the plugin offers to create it.

## Settings

- **Ikigai note:** where the note lives.
- **Prompts:** the questions shown with each circle, one per line.

## Vault access

Ikigai reads and writes one note, the one in its settings, and nothing else in the vault.

## Installing

In Obsidian, open *Settings → Community plugins → Browse* and search for **Brewin Ikigai**. Until it
is listed there, install it from this repository with [BRAT](https://github.com/TfTHacker/obsidian42-brat),
or copy `main.js`, `manifest.json` and `styles.css` from the latest release into
`<vault>/.obsidian/plugins/brewin-ikigai/` and enable it.

## Building

```sh
npm install
npm test        # the note reader/writer
npm run build   # main.js
```

Works on desktop and mobile. On a phone it gives you 44 px targets, 16 px inputs, and room for Obsidian's floating navigation bar.
