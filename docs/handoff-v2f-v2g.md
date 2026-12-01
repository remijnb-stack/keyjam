# Handoff: compose by hand in the layer grid (v2f + v2g)

> Temporary file for handing work to the next session. Delete it in the v2g pull request, so it never stays on `main`.

## Goal for this session

Build two new keyjam versions, one after the other, each as its own pull request:

- **v2f, compose with the mouse**: start a layer without recording, beat numbers above the grid, and hear a sound when you place it.
- **v2g, notes in the grid**: edit piano notes in the layer grid the same way drum hits are edited now.

The design was settled with the user in a grilling session. Everything they agreed to is below. Do not ask about it again; ask only about things that are not covered here.

The user writes Dutch, so reply in Dutch. Everything in the repo stays English, as it is now: UI text, README, roadmap, commits and PR text. The button is **+ Layer**, not "+ Laag".

## Where things are now (read these first)

- `README.md`, the Development section, gives a map of the code. `docs/ROADMAP.md` shows how versions are planned and written up.
- `src/looper/looper.ts` holds the model.
  - `Layer` has both `hits` and `notes`.
  - `toggleStep` and `changeVelocity` are the drum-grid edits.
  - `remember(key)` merges one drag into one undo step.
  - `canChangeBars` is false as soon as any layer exists.
  - `stepOf` and `offGrid` give a hit's grid step and how far it sits off the grid.
- `src/ui/editor.ts` is the grid. It has one row per pad and one column per 1/16, with pointer, drag and wheel handling. It has no beat-number header.
- `src/ui/layers.ts` draws the layer cards. A card opens the grid only if `layer.hits.length > 0`, so a card with only notes can't be opened. The header holds the **⤓ WAV** button.
- `src/main.ts` wires the handlers.
  - `editor.toggle` calls `looper.toggleStep` only. There is **no sound preview** today.
  - Also look at `setMode` (Drums | Piano, `Tab`), the piano handlers, and `edit()`.
- `src/ui/piano.ts`: on a computer the piano is one row from C up to the E an octave higher (17 semitones), starting at `cOf(octave)`. Keys are coloured with `placeInKey` from `src/scales.ts`.
- `src/instruments.ts` has `OCTAVES` (per-sound range), `soundRole` (bass/keys/lead colour), `noteName` and `isBlack`.
- `src/storage.ts` already accepts layers with no hits and no notes, so an empty layer saves as it is.
- Tests run with Vitest and sit next to their sources. `npm run check` type-checks and runs the tests.

## Agreed design

### Unchanged

- The drum grid keeps its behaviour: click to toggle a hit, drag or scroll for volume. The one addition is the sound preview listed under v2f.
- The grid stays at 1/16, with 4 cells per beat.

### v2f: compose with the mouse

1. A **+ Layer** button in the Layers side bar header, next to **⤓ WAV**.
   - It creates an empty layer named "Layer N" (the usual numbering) and opens it in the grid, in the current mode.
   - It works when the loop is stopped or playing. It is disabled while recording.
2. An empty layer stays until the user deletes it with ✕. It is saved like any other layer, and creating it is one undo step.
3. The loop length (1/2/4 bars) can still be changed while **every layer is empty**. Today it locks as soon as any layer exists.
4. **Beat numbers** `1 2 3 4` per bar sit above the grid, on the first cell of each beat. This applies to both the drum grid and the piano grid.
5. **Sound preview**: clicking an empty cell plays that sound once, at full volume. In v2f this is a drum pad; in v2g it is the note.

### v2g: notes in the grid

**View**

6. The grid follows the Drums | Piano mode (`Tab` or the switch at the top). In piano mode the open layer is shown with piano rows instead of pad rows. Columns and playhead are the same. There is no separate piano-roll window.
7. **Rows** are the same 17 semitones as the on-screen piano, highest at the top. They move with the octave (◀ ▶ or `Z`/`X`, per instrument).
   - Colours follow the piano: in-scale rows bright, the root yellow, out-of-scale rows dimmed but usable.
   - Each row label shows the note name (C4, D♯4 …) and the key that plays it (`A`, `W` …).
8. **Notes outside the 17 rows**: show **▲ n** at the top or **▼ n** at the bottom. The grid does not jump to them.

**Instrument**

9. A placed note gets the **currently selected instrument**, as in live playing. One layer can hold several instruments.
10. Notes of **other instruments** in the layer are drawn faint, in their role colour, and can't be clicked. To edit them, the user selects that instrument. A click on an empty-for-this-instrument cell under a faint note adds a note.

**Placing and editing**

11. **Placing**: press on an empty cell and drag right to set the length.
    - A plain click uses the length of the last note placed.
    - That length starts at 1 beat. It is kept for the session only, not saved.
12. **A note is one bar spanning cells**:
    - Clicking anywhere on the bar removes it.
    - Dragging up or down on the bar changes the volume, as with drum hits.
    - Dragging the **right edge** makes it longer or shorter.
    - Moving a note to another beat or pitch is **not** in scope. To move one, remove it and place it again.
13. Drawing and lengthening stop at the loop end. Lengthening also stops at the next note on the same row of the same instrument, so notes don't overlap.
    - Recorded notes that wrap past the loop end show as two pieces, as on the layer cards.
14. **Treated like drum hits**:
    - New notes start at full volume.
    - `Ctrl+Z` undoes, and one drag (volume or length) is one undo step.
    - Changes are heard at once while the loop plays.
    - Notes are saved and included in the WAV export.
    - Off-grid notes (recorded with quantize off) sit in the nearest cell with a marker line, like off-grid hits.
15. Cards with **only notes** now open the grid as well.

### Roadmap

Add v2f and v2g to `docs/ROADMAP.md` in the existing style. Add these under "Later": triplets/swing, a 1/32 grid, moving notes, and the grid on the phone.

The phone doesn't have to be good at this yet. The grid must still work there, but making it touch-friendly is later.

## How to work

- Do v2f first and finish it, then v2g. Each gets its own commit history and PR, titled in the repo's existing style, for example `v2f: …`.
- Keep the model logic in `looper.ts`, free of the DOM, and test it there. Test-first works well for:
  - the new layer;
  - the bars lock;
  - adding, removing and changing the length and volume of notes;
  - clamping at the loop end and at the next note;
  - undo merging.
- Update `README.md` (Layers section, plus the piano notes that say notes "can't be edited yet") and `docs/ROADMAP.md` in the same PR as the code.
- Commit and push to the branch this session's instructions name. Only open a PR when the user asks. Merging to `main` publishes the site to GitHub Pages.
- Check that `npm run check` passes. Look at the change in the real app, desktop width, before calling it done.

## Suggested skills

- `tdd`: for the `looper.ts` changes in both versions.
- `run`: to launch the app with Vite and check the grid, + Layer, the preview and the piano rows in a browser.
- `code-review`: on each version before it's handed over.
- `pr`: when the user asks for the pull request.
- `/implement` (user-invoked): this document can serve as its spec, one version at a time.
