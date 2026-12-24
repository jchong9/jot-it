# UX audit

2026-12-23. Method: used every screen at computer and phone size with a sample
course written the way notes really get written: mostly unmarked, some questions
open, some thoughts cut off. Also read the interface code.

**Main finding:** the app relies on you knowing its symbols. Notes without them
are left out of the overview, and nothing on screen says so or helps you catch up.

## High: gets in the way of the app's purpose

| # | Problem | Fix | Status |
|---|---|---|---|
| 1 | **Answering a question is hidden knowledge.** You must know to type `::` after it or put bullets below. Nothing on screen says so, and Enter just starts an unrelated line. | Enter after a question starts its answer. Open questions show **Add answer**. | Fixed |
| 2 | An answer typed after `::` is highlighted as part of the question, in both Write and Read. | Highlight only the question. | Fixed |
| 3 | **The overview ignores everything that isn't a key point.** A lecture with a page of notes says "No key points marked", a dead end. Questions and their answers never appear. | Choose what to show: key points, questions, definitions, tables and code, other notes. Lectures with nothing marked offer their other notes. | Fixed |
| 4 | Building an overview afterwards means finding each line in the note again. | **Make key point** on any note in the overview. | Fixed |
| 5 | Gaps sends you to the note and back for every item, even for a one-line answer. | Answer and define right in the list. | Fixed |

## Medium: slows you down or loses your place

| # | Problem | Fix | Status |
|---|---|---|---|
| 6 | Switching between Write and Read jumps to the top of the note. | Keep the place, and the cursor if you only peeked. | Fixed |
| 7 | "In notes" in the overview has no way back, and returning starts at the top. | **Back to overview**, at the same place. Same for Gaps. | Fixed |
| 8 | The Read/Write button names where it goes, not where you are. | Show both, with the current one marked. | Fixed |
| 9 | There is no button for unfinished thoughts; you have to know `???`. | **Unfinished** button. | Fixed |
| 10 | Phone: the toolbar opens on New lecture, used once per class. Key point is cut off and Question is out of sight. | Once a note has a lecture, New lecture moves to the end. | Fixed |
| 11 | Phone: choosing a lecture opens the keyboard over it, even just to read. | Open the keyboard only when you tap the text or fix a gap. | Fixed |
| 12 | Phone: the note's name is cut to "No…", and the course isn't shown at all. | Shorter menu button; course above the note's name. | Fixed |
| 13 | Fix puts the line at the very top edge, without what came before it. | Center it. | Fixed |
| 14 | Tapping an undefined link explains what to type instead of doing it. | **Define it** button. | Fixed |

## Low: polish

| # | Problem | Fix | Status |
|---|---|---|---|
| 15 | "In notes" is invisible on a computer until you hover. | Always show it. | Fixed |
| 16 | Gaps opens with an option about weaker hints, before the gaps. | Move it below the list. | Fixed |
| 17 | Customize, a one-time setting, takes toolbar space. | Move it to Manage. | Fixed |
| 18 | Delete sits right beside Rename and looks the same. The menu stays open when you click elsewhere. | Separate it, color it, and close the menu. | Fixed |
| 19 | Changing course from Overview or Gaps throws you into Write. | Stay on the same screen. | Fixed |
| 20 | In Read, a lecture's date is as loud as its title. | Quieter date. | Fixed |
| 21 | Overview and Gaps run into the list of notes below them. | Add space between. | Fixed |

## Found while checking the fixes

| # | Problem | Fix | Status |
|---|---|---|---|
| 22 | A lone `-` under any line turned that line into a large heading while typing. | Underlined headings are off; use Heading or `##`. | Fixed |
| 23 | The Gaps count left out a question you had just chosen to leave open. | It counts once you move on. | Fixed |

## Second round: search and map

Same method, after adding both: a sparse course, a full one (7 lectures, 31
concepts) and an empty one, at computer and phone size.

| # | Problem | Fix | Status |
|---|---|---|---|
| 24 | **A hyphen in a concept such as "B-tree" crashed the map.** A custom marker with a hyphen, such as `->`, crashed the whole app. | Handle any symbol. | Fixed |
| 25 | Any crash left an empty page. | Say what happened, that saved notes are safe, and offer to reload. | Fixed |
| 26 | The whole map was too small to read. | Tighter layout. If it still can't be read, as on a phone, open on the best-connected concept, with **Show all**. | Fixed |
| 27 | Nothing explained solid and dashed lines, and the option for dashed ones was far from them. | A key on the map that is also the option. | Fixed |
| 28 | Phone: a concept's details squeezed the map to a sliver, or covered the concept you tapped in the list. | Hide the rest while details are open; keep the concept in view. | Fixed |
| 29 | `[[ ]]` and `::` showed in the map's list and details. | Show plain words. | Fixed |
| 30 | Lines in a concept's details didn't look like they could be opened. | Show where each leads, in link blue. | Fixed |
| 31 | Phone: **Courses** hid Overview, Map, Gaps and Search behind a name that didn't suggest them. | Renamed **Menu**. | Fixed |
| 32 | Opening a result left you to spot the line on a full page. | The line is briefly shaded. | Fixed |
| 33 | In Read, the sidebar didn't follow which lecture you scrolled to. | It does. | Fixed |
| 34 | Searching again meant clearing the last search first. | It is selected, ready to type over. | Fixed |
| 35 | Escape stopped closing a concept's details once you had defined it there. | It closes. | Fixed |

## Third round: short names, and every screen again

After making "BST" and "Binary search tree" one concept. 26 screens at computer
and phone size, with an eight-lecture course, a sparse one and a nearly empty one.

| # | Problem | Fix | Status |
|---|---|---|---|
| 36 | **Changing course kept the last note's scroll position**, so a note could open in the middle with lecture 1 marked. | Fixed, and each note now opens where you left it. | Fixed |
| 37 | **Phone: a deleted note or course couldn't be recovered.** The message pointed to a folder a phone can't open. | **Undo** after deleting, on every device. | Fixed |
| 38 | **The overview said "No notes in this lecture yet"** for lectures with only definitions. | Say so, and point to the glossary. | Fixed |
| 39 | A link such as `[[BST]]` stayed undefined with "Binary search tree" already defined. | **It's short for …** in the link's card, Gaps and the map. Offered only when the initials match. | Fixed |
| 40 | "DFS" and "Depth-first search", defined separately, looked unrelated. | The same button on the map joins them. | Fixed |
| 41 | A typing mistake in search found nothing. | **Did you mean …?**, using words from your notes. | Fixed |
| 42 | Going to Read near the end of a note marked the previous lecture. | Mark the one your cursor is in. | Fixed |
| 43 | Phone: after finding a concept on the map, the keyboard covered its details. | Put the keyboard away. | Fixed |
| 44 | Phone: gaps were thin to tap, and wrapped buttons didn't line up. | Taller, and aligned. | Fixed |
| 45 | Lectures opened in full in one course's overview could also open in another's. | Each course starts fresh. | Fixed |
| 46 | "Back to search" stayed on screen while arranging. | Hidden until you're done. | Fixed |
| 47 | Concepts showed through the map's key. | Solid background. | Fixed |

## Fourth round: other names, dark mode, small phones and tablets

27 screens in five setups: a computer in light and in dark, a phone in dark, a
very small phone (320 px wide) and a tablet. A script also measured the contrast
of all text, and looked for anything wider than the screen.

| # | Problem | Fix | Status |
|---|---|---|---|
| 48 | **No dark mode.** | Follows your device, or choose under Manage. Printing stays black on white, and diagrams keep a light background. | Fixed |
| 49 | **"Hash map" and "Hash table" were separate concepts.** | `Hash table (aka hash map) ::`, or **Add another name** on the map, or **Another name for…** on an undefined link. | Fixed |
| 50 | **The Find panel (Ctrl or Cmd+F) was scrambled**, with tiny lowercase labels. | Laid out in rows, in plain words. | Fixed |
| 51 | **Tablet: a concept's details squeezed the map to a strip.** | Details go below the map, as on a phone. | Fixed |
| 52 | Tablet: buttons were sized for a mouse. | Bigger on every touch screen. | Fixed |
| 53 | Small phone: "Saved" cut the note's name to one letter. | Only problems are shown there. | Fixed |
| 54 | Small phone: the map's key and zoom buttons overlapped. | Zoom by pinching; **Show all** stays. | Fixed |
| 55 | Scrolling a concept's details took **Close** out of reach. | It stays at the top. | Fixed |
| 56 | Brackets on highlighted lines and code fences were too faint. | Darker. | Fixed |
| 57 | To-do items showed a bullet and a checkbox in Read. | Only the checkbox. | Fixed |
| 58 | The new list for choosing a concept started on the first one, so it was easy to save the wrong one. | Starts empty. | Fixed |

## Fifth round: menus and live checks

| # | Problem | Fix | Status |
|---|---|---|---|
| 59 | Customize markup: problems appeared only after saving. | Each marker says what is wrong as you type, beside its example. | Fixed |
| 60 | Customize markup: one clash removed every example. | Each example depends only on its own marker. | Fixed |
| 61 | Course and note names were checked only after saving. | Checked as you type. | Fixed |
| 62 | **Manage** mixed settings for the whole app with renaming and deleting one note. | Settings has its own place at the bottom of the sidebar. Manage names the note and course it changes. | Fixed |
| 63 | Overview, Map, Practice and Gaps looked like notes in the sidebar. | Grouped as four buttons under the course. | Fixed |

## Trade-off to watch

After a question, Enter starts its answer. To carry on with other notes, press
Enter twice, the same as ending a list. If that slows you down in lectures,
Enter could go back to a plain new line, leaving **Add answer** for later.

## Not fixed here

- If two concepts share a name in brackets, it means the first one defined.
- The drawn map can't be used from the keyboard. **By lecture** has the same concepts and can.
- Not tested with a screen reader or on a real phone.
