# Architecture

Jot It turns Markdown course notes into an overview, a concept map, practice cards
and a list of gaps. The notes are the only source of truth: every study screen is
worked out from them, and nothing uses an LLM.

## How the parts fit

```mermaid
flowchart TD
  subgraph computer [Computer]
    cs["Screens<br>src/web"] --> sv["Local server<br>src/server"] --> cst["Note store<br>src/store"] --> cf[("notes/ folder")]
  end
  subgraph phone [Phone, installed web page]
    ps["Screens<br>src/web, same code"] --> pst["Note store<br>src/store, same code"] --> pf[("Browser storage<br>IndexedDB")]
  end
  cs <-->|sync| gh[("Private GitHub<br>repository")]
  ps <-->|sync| gh
```

| Folder | Holds |
|---|---|
| `src/core/parse` | What a note's text means: lectures, concepts, thoughts, tables |
| `src/core/study` | Gaps, overview, search, map, practice cards |
| `src/core/edit` | Changes to a note's text, such as moving a section |
| `src/core/sync` | Combining two devices' copies |
| `src/store` | Courses and notes as files, with earlier versions and trash |
| `src/server` | Lets the computer version reach `notes/`, on this computer only |
| `src/web` | Everything on screen, one folder for each kind of thing |

`src/core` never touches files, the network or the screen. `tests/unit/structure.test.ts`
checks which folder may use which. Don't name a folder in `src` "notes": live reload skips it.

Markers such as `::` and `!` can be changed in Settings, so code reads the user's
`Markup` and never looks for fixed symbols.

## What is saved

```
notes/
  markup.json         your markers, once customized
  BIO 201/
    Notes.md          one long note, or several
    images/
    course.json       dismissed gaps
    practice.json     practice results
    .history/         earlier versions      (stays on this device)
  .trash/             deleted notes         (stays on this device)
  .sync.json          what last matched     (stays on this device)
```

Files are written in full and then swapped in, so a crash can't leave half a note.

## Syncing

Each device has its own full copy and works without a connection. Devices never
talk to each other, only to the private repository. A sync runs when the app opens,
about 5 seconds after you stop typing, every 30 seconds while it is open, and when
you leave it or come back online. For each file it compares three versions: this
device's, the repository's, and the one from when they last matched.

```mermaid
flowchart LR
  read["Read this device<br>and the repository"] --> compare["Compare with<br>the last match"]
  compare --> apply["Bring in and<br>combine changes"] --> upload["Upload what<br>is new here"]
  upload -->|another device got there first| read
  upload -->|accepted| done["Remember<br>this match"]
```

| Changed on | Result |
|---|---|
| One side | The other side gets it |
| Both, in different places | Both changes are kept |
| Both, on the same lines | Both versions stay in the note, marked unfinished |
| Edited on one, deleted on the other | The edit is kept |
| Dismissed gaps, practice results | Combined item by item |
| `markup.json` or an image, on both | The repository's version is used |

Uploads are one commit and never forced. If another device got there first, the
sync starts over from its version. Only `src/web/data/github.ts` knows about GitHub.

## Adding to it

| To add | Where |
|---|---|
| Something in the Insert menu | `src/web/inserts/index.ts` |
| A code block that is drawn, like `mermaid` | `src/web/reading/codeBlocks.ts` |
| A study screen | `STUDY_SCREENS` in `src/web/state/useNavigation.ts`, then `src/web/screens/StudyScreens.tsx` |
| A file saved and synced with each course | `src/core/sync/courseData.ts` |
| Something this device remembers | `remembered` in `src/web/data/remembered.ts` |
