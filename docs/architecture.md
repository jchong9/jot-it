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
| `src/store` | Courses and notes as files, with earlier versions and deleted notes |
| `src/server` | Lets the computer version reach `notes/`, on this computer only |
| `src/web` | Everything on screen, one folder for each kind of thing |

`src/core` never touches files, the network or the screen. `tests/unit/structure.test.ts`
checks which folder may use which. Don't name a folder in `src` "notes": live reload skips it.

Markers such as `::` and `!` can be changed in Settings, so code reads the user's
`Markup` and never looks for fixed symbols.

## Storage

```
notes/
  markup.json         your markers, once customized
  BIO 201/
    Notes.md          one long note, or several
    images/           pictures, shrunk if they are large
    course.json       dismissed gaps
    practice.json     the last result for each practice card
    .history/         earlier versions of each note
  .trash/             deleted notes and courses
  .sync.json          what last matched when syncing
```

Names starting with a dot stay on the device. The rest of these are synced, and any other
file you put in the folder is left alone.

`src/store/store.ts` holds every rule about these files. It works through a small
`Disk` interface: `src/server/nodeDisk.ts` uses real files on a computer, and
`src/store/browserDisk.ts` uses IndexedDB on a phone. Screens call `src/web/data/api.ts`,
which reaches the store through the local server or, on a phone, directly.

Small things, such as the last open note and the GitHub token, are remembered in the
browser's `localStorage` and never synced.

## Saving a note

```mermaid
flowchart LR
  type["You type"] --> pause["Wait for a pause,<br>3 seconds at most"] --> check{"File still as<br>last read?"}
  check -->|yes| write["Keep an earlier version<br>if due, then save"]
  check -->|no| merge{"Do the edits<br>overlap?"}
  merge -->|no| both["Combine them"] --> check
  merge -->|yes| ask["Ask which<br>to keep"]
```

- `src/web/data/saver.ts` decides when to save and tries again after a failure.
  `src/web/data/noteFile.ts` combines edits and settles conflicts.
- Every save names the version it replaces, so a change from another window,
  program or sync is never overwritten unseen.
- A changed file is written in full and then swapped in, so a crash can't leave half a note.
- An earlier version is kept at most every 5 minutes, up to 100 for each note.
- A note with unsaved text stays open until it can be saved.

## Deleting a note

Deleting moves a note or course to `.trash`, under a name that holds when it was
deleted and where it came from. **Settings > Deleted notes** restores it, under a new name if
its own is taken, or deletes it permanently along with its earlier versions.
Nothing is removed from the trash by itself. `src/store/trash.ts` looks after that folder.

## Syncing

Each device has its own full copy and works without a connection. Devices never
talk to each other, only to a private GitHub repository, straight from the browser.
A sync runs:

- when the app opens, and about 5 seconds after a save
- every 30 seconds while the app is visible
- when you leave the app, return to it or come back online

It first saves what you are typing. Then, for each file, it compares three versions:
this device's, the repository's, and the one from when they last matched.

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
| Deleted on one, unchanged on the other | It moves to the other device's `.trash` |
| Dismissed gaps, practice results, on both | Combined item by item |
| `markup.json` or an image, on both | The repository's version is used |

Uploads are one commit and never forced. If another device got there first, the
sync starts over from its version. After 5 tries it waits for the next sync. Deleting permanently clears only one
device's trash: other devices and the repository's history may still have the note.

`src/web/state/useSyncing.ts` decides when to sync, `src/web/data/syncer.ts` runs one at a
time, `src/core/sync/sync.ts` compares and combines, and only `src/web/data/github.ts`
knows about GitHub.

## Publishing the phone app

Every push to `main` runs the type check and unit tests, then publishes the phone version to GitHub
Pages (`.github/workflows/phone.yml`). It holds only the app, never any notes. `src/web/sw.js`
keeps a full copy of the app on the phone, so it opens offline.

## Adding to it

| To add | Where |
|---|---|
| Something in the Insert menu | `src/web/inserts/index.ts` |
| A code block that is drawn, like `mermaid` | `src/web/reading/codeBlocks.ts` |
| A study screen | `STUDY_SCREENS` in `src/web/state/useNavigation.ts`, then `src/web/screens/StudyScreens.tsx` |
| A file saved and synced with each course | `src/core/sync/courseData.ts` |
| Something this device remembers | `remembered` in `src/web/data/remembered.ts` |
