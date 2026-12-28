# Brewin Ikigai

Find your ikigai in Obsidian: what you love, what the world needs, what you're good at and what you
can be paid for. It's a Venn diagram you can tap, kept in one plain note.

---

## At a glance

- [**The diagram**](#the-diagram): tap a circle to add to it, tap an overlap to say what it means to you.
- [**A guided fill**](#the-guided-fill) that walks you through a blank note, one circle at a time.
- [**What entries serve**](#what-entries-serve): link an entry to a part of your life, a goal or a project.
- [**Snapshots**](#snapshots): keep dated copies and see what changed.
- [**Image export**](#image-export): the whole thing as one picture.

## Installing

In Obsidian, go to *Settings → Community plugins → Browse*, search for **Brewin Ikigai**, then
install and enable it. It works on desktop and mobile.

To install by hand, copy `main.js`, `manifest.json` and `styles.css` from the latest release into
`<vault>/.obsidian/plugins/brewin-ikigai/`.

## Getting started

1. Tap the target icon in the ribbon. If there's no note yet, the plugin offers to create it.
2. Take the guided fill, or tap a circle and add to it.
3. Tap an entry and put it in a second circle with *Also in*. That's how overlaps form.
4. Tap the centre and write your ikigai in one sentence.

---

## Features in more detail

Each section says what the feature is for. Open **More** for the details.

### The diagram

Four circles, their overlaps (passion, mission, vocation, profession) and the centre. Each one can be
tapped.

<details><summary>More</summary>

- An entry written under two circles is in their overlap. The overlap statements and the centre
  sentence are always your own words.
- Each overlap says in a line what it is, and what it lacks without the other two circles.
- **Move an entry:** drag its grip onto a circle, or choose one from its ⋯ menu.
- **Tap an entry** to unfold its other circles and what it serves.
- **Edit an entry** from its ⋯ menu, by right-clicking, or by holding it on a phone.
- A bar per circle shows how filled in it is. Three different entries fill a circle. Tap the bar to
  pick up the guide there.

</details>

### The guided fill

Takes you through each circle with its questions and a few examples, then the overlaps, then your
sentence.

<details><summary>More</summary>

- Offered on a blank note, or started any time with *Fill it in, one circle at a time*.
- What you wrote in earlier circles is offered in the next one (*Also here?*).

</details>

### What entries serve

An entry can name what it serves: a pillar of your life or, with
[Brewin Planner](https://github.com/lepusgriseo/brewin-tasks), one of its goals or projects. The
centre gathers everything served.

<details><summary>More</summary>

Pillars are listed in the settings. The link is written at the end of the bullet, as a Dataview
inline field, on every copy of the entry:

```markdown
- Woodwork [serves:: Body, [[Open a workshop]]]
```

The field is ignored when matching an entry across circles.

</details>

### Snapshots

*Take a dated snapshot* (or 🕰) saves your ikigai as it stands, so you can see later what was added and
dropped.

<details><summary>More</summary>

- Each is a note called `Ikigai YYYY-MM-DD.md`, in an *Ikigai snapshots* folder beside the note, or a
  folder you choose.
- It has the same format as the note, with `snapshot:` and `season:` properties.
- The 🕰 panel lists them and says when this season has none yet.

</details>

### Image export

*Export the diagram as an image* saves a PNG of the diagram, your entries, the overlaps and the
sentence, in your theme's colours.

<details><summary>More</summary>

It's saved with your attachments, and its embed link is copied to the clipboard.

</details>

---

## Settings

- **The note:** where it lives, and whether a blank one offers the guided fill.
- **Prompts:** the questions shown with each circle, one per line.
- **Features**, each with a switch: what entries serve, snapshots, image export. Switching one off
  hides it. What it wrote stays.

---

## Reference

### The note

`Ikigai.md` by default. You can read and edit it without the plugin.

<details><summary>More</summary>

| In the note | Is |
| --- | --- |
| A `##` heading with *love*, *world needs*, *good at* or *paid for* in it | a circle |
| A bullet under a circle | an entry |
| The same words under two circles (case, punctuation and spacing don't count) | one entry in both |
| `## Where they meet`, with a `###` heading per overlap | the overlaps, each with an *In both lists:* and an *In my words:* line |
| `## … ikigai` | the sentence |

The plugin changes only those lines. Everything else in the note stays as you wrote it.

</details>

### Commands

Open Ikigai · Open the Ikigai note · Add to a circle · Fill it in, one circle at a time · Take a dated
snapshot · Export the diagram as an image

### For your own notes

<details><summary>More</summary>

`app.plugins.plugins["brewin-ikigai"].api.progress()` returns `circlesFilled`, `overlapsWritten`,
`sentence`, `done`, and a `line` to show:

```markdown
`$= app.plugins.plugins["brewin-ikigai"]?.api?.progress()?.line`
```

</details>

### Network use

None.

### Vault access

It reads and writes the one note in its settings and its snapshots folder, and saves exported
pictures with your attachments. Goals and projects come from Brewin Planner when it's installed.
Nothing else in the vault is read.

### Building

```bash
npm install
npm test
npm run build
```

MIT licensed.
