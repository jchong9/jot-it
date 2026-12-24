# Jot It: Plan

Status: 2026-12-24. Milestone 1 (Write) is built, with computer science
extras, a phone version and sync. Milestones 2 (Organize), 3 (Map) and
4 (Practice) are built, and so is search.

## Problem

Notes written during the term are hard to organize by finals, and some thoughts
were never finished. This app is where you write the notes, and it organizes
them as you go:

1. Write freely, in one long note per course or one note per lecture.
2. See which thoughts are incomplete while you can still fix them.
3. Get an overview of each course's important points, for reading.
4. Practice with questions built from your notes.
5. Explore how concepts connect on an interactive map.

No LLM, no paid services, no accounts. The same notes always give the same output.

## Decided

- Notes are **written in the app**. Importing from Apple Notes is not needed for now.
- Long course notes and single-lecture notes must both work.
- Studying needs both **practice** and **overviews**.
- An interactive map or tree of connected concepts is wanted.

## Assumptions

- One user, with a computer and a phone.
- Notes are typed text. Handwriting comes later, if at all.

## What it can and can't do without an LLM

| Can do | Can't do |
|---|---|
| Organize notes by course, lecture and concept | Rewrite notes in better prose |
| Flag thoughts that *look* unfinished | Know that an explanation is wrong |
| Connect concepts that you define, link or mention together | Discover a relationship you never wrote down |
| Collect your key points and definitions | Write new explanations |

## The app

Five views of the same notes. Nothing is filed by hand twice.

```
┌ Courses ───────┬ BIO 201   [Write] Overview  Map  Practice  Gaps 3 ┐
│ BIO 201        │ # Lecture 4: Enzymes                  2026-09-21  │
│   L3 Transport │ ## Inhibition                                     │
│   L4 Enzymes   │ Competitive inhibitor :: binds the [[active site]]│
│   L5 Energy    │ ! More substrate overcomes it                     │
│ CHEM 110       │ Non-competitive: ???                 ← unfinished │
│ + New course   │                                                   │
└────────────────┴───────────────────────────────────────────────────┘
```

### Write

- Saves automatically.
- **New lecture** adds a heading with the next number and today's date. In a
  long note, each `# ` heading starts a new lecture; no splitting is needed.
  A note with no `# ` heading counts as one lecture.
- Toolbar buttons insert the markup, so it need not be memorized. No keyboard
  shortcuts for now.
- **Defining a term makes it a concept.** Link concept, or typing `[[`, suggests
  every concept in the course. Hovering over a link shows its meaning. Links to
  terms with no definition look dashed and grey.
- **Multi-part notes:** bullets and indented lines directly below a marked line
  belong to it, shown by a colored bar. A blank line or plain text ends it. A
  bullet can carry its own marker. Overview, cards and gaps use the whole block.

| You type | Meaning | Used in |
|---|---|---|
| `Term :: meaning` | Definition; creates a concept | Overview, map, practice |
| `Long name (LN, aka other name) :: meaning` | The same, with other names that mean the same concept everywhere | Overview, map, search, practice |
| `[[Term]]` | Link to a concept | Map |
| `! text` | Key point | Overview, practice |
| `? text` | Open question | Gaps |
| `? question :: answer` | Answered question | Practice |
| `TODO`, `TBD`, `???` | Unfinished | Gaps |

An unfinished marker highlights the rest of its line, which says what is missing.

Every marker can be changed under **Settings > Customize markup**, with an option to ignore
capitals. The choice applies to all courses and is saved in `notes/markup.json`.
Gaps, overview, map and practice must read these settings, never fixed symbols.
Changing a marker does not rewrite existing notes.

All markup is optional, but unmarked notes give a sparse map and few cards.

### Computer science extras

**Insert** adds code, formulas, comparison tables, an algorithm template,
diagrams (Mermaid text) and images. Tables are filled in as a grid, never typed as
Markdown; tap one in a note to edit it. They are still saved as Markdown. **Read** shows them properly; Write shows the
text behind them. Markup symbols inside code and formulas are ignored. Blanks in
the algorithm template use your unfinished marker, so they become gaps.

### Phone and sync

- The phone version is the same app, installed from a web page. It stores notes
  in the phone's browser and works offline. Setup: [phone-setup.md](phone-setup.md).
- Devices sync through a private GitHub repository. Only `src/web/data/github.ts`
  knows about GitHub, so another service could replace it.
- Each sync compares this device, the repository, and how both looked when they
  last matched. Separate edits are combined. If both devices changed the same
  lines, both versions are kept and marked unfinished. An edit beats a deletion.
- Uploads are all-or-nothing and never forced.
- Dismissed gaps (`course.json`) and practice results (`practice.json`) are
  combined item by item. Anything else stored later must also be added to
  `isNotesFile`, with a rule for combining two versions.

### Headings and arranging

- **Headings belong in the notes**, not the overview. The overview is built from
  the notes, so it follows their headings and order.
- **Heading** turns a line into a section heading (`##`) inside a lecture.
- **Arrange** lists the note's lectures, sections and thoughts, to drag or step up
  and down. A heading takes its whole section along. Moves can be undone.
- Places that would change what other notes belong to are not offered. Lecture
  numbers are not changed by moving.

### Map

```
        [Lecture 4: Enzymes]
          /        |       \
  (active site)─(inhibitor)  (Vmax)
        \                     /
         └──(substrate)──────┘──[Lecture 3: Transport]
```

Two layouts of the same data:

- **By lecture:** a collapsible outline of lectures and their concepts. Best for structure.
- **Connections:** concepts joined across lectures. Best for connections. Cytoscape.js
  handles drawing, zooming and dragging; `core/layout.ts` places the concepts, so
  the same notes always give the same picture.

| Connection | Drawn when | Line |
|---|---|---|
| Belongs to | A lecture defines the concept | Thin |
| Linked | A line about one concept contains `[[another]]` | Solid |
| Named together | A definition or thought names both, without a link | Dashed |

- Click a concept to see its definition, where it appears, its neighbors and the
  lines that connect them; click through to the exact line in the note.
- Drag, zoom, find a concept, and filter by lecture.
- A concept that is linked but never defined appears hollow, is listed as a gap,
  and can be defined from the map.
- Concepts with no connections are listed, as prompts to think about where they fit.
- Colors show how practice went: blue is not practiced, green is got, half green is
  partly done, and orange with a border is missed. One missed card makes a concept
  orange. A key with counts picks out each group. The colors are worked out from
  `practice.json`, so nothing else is saved.
- Matching ignores capitals and simple plurals. It uses whole words only, so
  "ion" does not match "function".
- A thought naming more than five concepts is treated as a list and connects nothing.
- Opens on one course. "Mentioned" lines can be hidden if it gets crowded.

### Search

Searches every course, the open one first. Every word must appear in the same
thought or the headings above it, in any order. Part words, plurals, accents,
code and symbols such as `O(1)` all work. Definitions of the term come first.
Results open at their line, with a way back.

### Overview

Notes by lecture and heading, in the order they were written, then an A–Z
glossary, then remaining gaps. You choose what to show: key points, questions
with answers, definitions, tables/code/images, and other notes. Any other note can
be made a key point there. Key points and definitions link to their source.
A key point ending in `:` brings along the table, code, formula or picture below it. If a term is defined twice, both definitions are shown.
Prints cleanly or saves as a PDF.

### Practice

| Source | Card |
|---|---|
| `Term :: meaning` | Term to meaning, or reversed |
| `? question :: answer` | Question to answer |
| `! key point` containing a defined concept | Fill in the blank |

Reveal the answer, then mark "Got it" or "Missed it". Missed cards come first,
then unseen, then oldest, in rounds of up to 20. Practice a lecture, a course, or
one concept and its neighbors. Editing a card's text resets its history; moving
it or adding a link does not.

- A term defined twice is one card with both meanings. Every name of a term is
  hidden when the card asks for it.
- Unfinished definitions and unanswered questions are not cards. Key points that
  name no concept are listed, so you can add one.
- Going to your notes from a card, even to fix it, keeps your place in the round.
- Results are saved in each course's `practice.json`. When two devices differ,
  the latest result for each card is kept.

### Gaps

Each flag says which rule fired, and can be dismissed. Dismissals are remembered
by wording, so a flag returns if the line is reworded. A question is answered by
bullets below it (Enter starts one) or by `:: answer`; a follow-up question is not
an answer. **Answer** and **Define** write into the note from the list; **Fix**
opens the line. Problems found in use are tracked in [audit.md](audit.md).

- **On by default:** `TODO`/`TBD`/`???`; an open question; a heading with nothing
  under it; a definition with no meaning; a linked concept with no definition; a
  line ending in `...` or a dangling word such as "because".
- **Optional hints:** a very short section; a missing lecture number.

Flags stay off the line being typed, so they don't interrupt writing.

## Approaches considered

| Approach | For | Against |
|---|---|---|
| **A. Local web app, notes saved as Markdown files (recommended)** | Everything in one place; notes remain readable without the app | You start it on your computer |
| B. Browser-only, notes in browser storage | Nothing to run | Clearing browser data can erase your notes |
| C. Obsidian plus plugins | Editor and graph already exist | Practice, gaps and overview need separate plugins; not open source |

If the aim is only to have a tool by finals, C is quickest. A gives one tool
shaped to this workflow.

## Tech stack

| Job | Choice |
|---|---|
| Language | TypeScript on Node 24 (already installed) |
| Screens | React + Vite |
| Editor | CodeMirror, used directly |
| Font | Atkinson Hyperlegible Next, bundled so the app works offline |
| Map | Cytoscape.js for the web; the outline is plain HTML |
| Saving files | Small Hono server, bound to `127.0.0.1` only |
| Reading Markdown | `unified`, `remark-parse`, `remark-gfm`, plus our own markup rules |
| Showing Markdown | `react-markdown` (raw HTML stays disabled) |
| Search | Our own (`core/search.ts`); word indexes miss symbols and part words |
| Checking saved data | `zod` |
| Formulas | `katex`, through `remark-math` and `rehype-katex` |
| Code colors | `@codemirror/language-data` when writing, `rehype-highlight` when reading |
| Diagrams | `mermaid`, loaded only when a note has one |
| Phone storage | IndexedDB, built into browsers |
| Combining edits | `node-diff3` |
| Tests | `vitest`; Playwright for one end-to-end check |
| PDF | Browser print, no library |

**No database.** Notes are the only source of truth. Overview, map, gaps and
cards are recomputed from them, so they can't fall out of date.

### Dependency check (npm registry, 2026-12-23)

All are free and open source. This checks license, version and usage; it is not
a security audit. Commit the lockfile and run `npm audit` after installing.

| Package | Version | License | Downloads/week |
|---|---|---|---|
| cytoscape | 3.35.1 | MIT | 31M |
| @codemirror/lang-markdown | 6.5.3 | MIT | 9.5M |
| @codemirror/autocomplete | 6.20.4 | MIT | 25M |
| mermaid | 13.0.0 | MIT | 31M |
| katex | 0.19.1 | MIT | 52M |
| remark-math | 6.0.0 | MIT | 15M |
| rehype-katex | 7.0.1 | MIT | 12M |
| rehype-highlight | 7.0.2 | MIT | 4.6M |
| @codemirror/language-data | 6.5.2 | MIT | 4.2M |
| node-diff3 | 4.0.0 | MIT | 1.5M |
| unist-util-visit | 5.2.0 | MIT | 125M |
| fake-indexeddb (tests only) | 6.2.9 | Apache-2.0 | 16M |
| typescript | 7.1.2 | Apache-2.0 | 492M |
| react | 19.3.1 | MIT | 298M |
| vite | 8.4.5 | MIT | 323M |
| hono | 5.0.5 | MIT | 127M |
| @hono/node-server | 2.1.13 | MIT | 116M |
| unified | 11.0.5 | MIT | 105M |
| remark-parse | 11.0.0 | MIT | 95M |
| remark-gfm | 4.0.1 | MIT | 82M |
| react-markdown | 10.1.0 | MIT | 63M |
| zod | 4.6.7 | MIT | 502M |
| vitest | 5.1.2 | MIT | 210M |
| @playwright/test | 1.66.1 | Apache-2.0 | 132M |

## Structure

```
note-organizer/
  docs/       this plan, the audit, phone setup
  samples/    made-up courses for `npm run demo`
  public/     icons, and what runs before the page is drawn
  src/
    core/     the rules, with no file, network or screen access
      parse/      what a note's text means: lines, blocks, concepts, lectures, tables
      study/      gaps, overview, search, map, practice cards
      edit/       changes to a note's text: moving, filling a gap
      sync/       combining two devices' copies, and what is saved with a course
    store/    notes as files, on a computer or in a phone's browser
    server/   lets the computer version reach notes/
    web/      what you see
      App.tsx     puts the pieces together
      state/      open notes, moving between screens, course data, naming and deleting
      data/       reading, saving and syncing notes, and what this device remembers
      editor/     the writing area: markup, links, tables, pictures
      inserts/    the Insert menu
      reading/    a note as it reads, and code blocks that are drawn
      screens/    arrange, overview, gaps, search, map, practice
      dialogs/    windows that open over the app
      shell/      sidebar, header, toolbar, notices
      styles/     one file for each of the above
  tests/
    unit/       rules, storage, saving, and which folder may use which
    browser/    the whole app, at computer and phone sizes
  dist/       what a build makes, git-ignored
  notes/      your data, git-ignored
    BIO 201/          folder and file names are what you typed
      Notes.md        one long note, or several files
      images/         pictures used in the notes
      .history/       earlier versions of each note
      course.json     dismissed gaps
      practice.json   your practice results
    markup.json       your markers, once customized
    .sync.json        what was last synced
    .trash/           deleted notes and courses
```

### Adding to it

- **Something in the Insert menu:** add it to the list in `src/web/inserts/index.ts`.
  `textInsert` covers anything that writes text; others get the editor to work with.
- **A code block that is drawn**, as `mermaid` is: write a component that takes the
  block's text, and list it in `src/web/reading/codeBlocks.ts`.
- **A study screen:** name it in `STUDY_SCREENS` (`src/web/state/useNavigation.ts`),
  which puts it in the sidebar. The type check then asks for it in
  `src/web/screens/StudyScreens.tsx`.
- **A file saved with each course:** list it in `src/core/sync/courseData.ts` with how
  to combine two copies. Storing, syncing and removing it follow from that.
- **Something this device remembers:** use `remembered` from `src/web/data/remembered.ts`.

`tests/unit/structure.test.ts` fails if a folder uses one it shouldn't, or if files
need each other in a circle. Don't name a folder in `src` "notes": live reload skips it.

## Data safety rules

- Save to a temporary file, then swap it in, so a crash can't leave half a note.
- Keep recent versions of each note for undoing mistakes.
- If a file was changed outside the app, ask before overwriting it.
- `notes/` is git-ignored, so back it up separately (Time Machine, for example).

## Milestones

Each one is usable by itself.

1. **Write (built).** Courses, editor, autosave, lecture list.
   *Done when* notes survive a restart and long and short notes both list
   their lectures correctly.
2. **Organize (built).** Markup, gaps and overview.
   *Done when* a sample course gives the expected results, with a test for each
   rule, and fixing a gap removes it from the list.
3. **Map (built).** Tree and web layouts, concept details, filters.
   *Done when* a sample course draws the expected connections and clicking a
   concept opens its line in the note.
4. **Practice and finals (built).** Cards, search and printing.
   *Done when* missed cards come back first and the overview prints cleanly.

## Risks

- **A crowded map is decoration, not help.** Start with one course, with filters
  and hideable "mentioned" lines. Test with a full-size sample course.
- **Markup may slow you down in lectures.** Everything is optional while typing;
  a selected line can be marked later with one click.
- **False gap flags.** Tune the rules on real notes; every flag can be dismissed.

## Not in the first version

Apple Notes import, LLM features, sharing, note encryption, handwriting,
audio, editing by dragging lines on the map.
