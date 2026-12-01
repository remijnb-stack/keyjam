# Handoff: v2.5 Beats

Ready-made beats to pick from (House 1, 2, 3, Techno 1, 2, 3, …) that load as
editable layers, plus saving your own. Every decision below was agreed with the
user in a planning session. Build it; don't reopen these decisions.

**Talk to the user in Dutch.** Code, comments, README, ROADMAP and commits stay
in English, in the plain, short style the README and ROADMAP already use.

**This is a working note.** Delete this file before opening the PR. Write
the plan into `docs/ROADMAP.md` (see "Order of work"). It must not ship.

## What to build

Two phases, two PRs, in this order. Do v2.5a first. v2.5b is its own PR
afterwards.

### v2.5a: Beats

- **24 built-in beats**: House, Techno, Hip-hop (boom bap), Trap, Electro,
  Breakbeat, Reggae, Dub × 3 variants.
  - Variant 1 = basic, 2 = how the genre usually sounds, 3 = fuller or a variant.
  - For Reggae and Dub the three are the classic drum styles: **1 One drop,
    2 Rockers, 3 Steppers**.
  - Each beat has a title shown on hover, e.g. "Reggae 2 – Rockers".
- **Picking a beat replaces the whole loop**: all layers, plus tempo, loop
  length, metronome and the piano's root and scale.
  - `Ctrl+Z` brings back the previous loop with all of those.
  - Quantize is left as it is.
- **A layer per part, with a name** instead of "Layer N": `Kick`,
  `Snare/Clap`, `Hats` (closed and open together, they choke), `Percussion`
  (congas, cowbell, maracas, clave, …), `Bass`, `Chords`.
  - Not every beat has every part. Dub has no Percussion, and techno may have
    an `Acid` layer instead of `Chords`.
  - Layers you record after loading are named "Layer 1", "Layer 2", … as now.
- **Editing**: drum layers are edited per hit in the existing grid editor. Bass
  and chord layers can only be muted, deleted, or replaced by recording a new
  one. No piano roll: that stays on the roadmap under "Later".
- **Instruments**: drums + a bass line + where it fits a chord or stab layer.
  **No lead melodies**, so there's room for the player. Agreed pairings:
  - House: Organ stabs + Bass
  - Techno: Acid bass
  - Hip-hop: E-piano + Bass
  - Trap: Sub bass + Bells (short repeated chord motif, not a melody)
  - Reggae: Organ skank on the offbeats + Bass
  - Dub: Sub bass + an occasional Organ stab
  - Electro and Breakbeat: your call within these rules (e.g. Bass or Acid
    bass + Pad or Strings stabs)
- **Kit stays the player's.** Beats only place hits on the existing 16 pads
  (`src/kit.ts`) and never change samples. The 16 pads cover all genres, so
  don't add pads. If a beat truly can't work without a new pad, ask the user
  first: every pad is a key on the 4×4 grid.
- **Tempo per genre**: House 124, Techno 130, Hip-hop 90, Trap 140 (half-time
  feel: clap/snare on beat 3), Electro 125, Breakbeat 130, Reggae 76, Dub
  70 BPM.
- **Loop length**: 2 bars by default, 4 where a chord progression needs it.
- **Key**: each beat is written in a root + scale. Loading it sets the piano's
  root and scale. The scale must be one of `major`, `minor`,
  `minor-pentatonic` (`src/scales.ts`).
- **Timing beyond the 1/16 grid is baked into the beat**: swing (hip-hop,
  reggae, dub) and trap hat rolls (1/32, triplets) sit just off the grid. The
  editor already shows off-grid hits with a marker. Hits the player adds land
  on the grid, which is accepted.
- **Accents**: hits vary in velocity (e.g. softer hats between beats). Notes
  can vary too.
- **Dub echo is written into the pattern**: repeated snare/rim hits (and organ
  stab notes) that get softer. Keyjam has no delay effect and none gets added
  now.
- **Playback**:
  - If the loop is playing, switch at once without stopping and stay in time.
  - If stopped, the beat starts playing right away, with no count-in.
  - While recording, beats can't be picked: the buttons are disabled.
- **UI**:
  - A **Beats** block in the side bar, like the Sound block, opened with the
    `B` key or a **Beats** button and closed with ✕ or `Esc`.
  - One row per genre with buttons `[1] [2] [3]`; a "My beats" section comes
    in v2.5b.
  - On a phone, the Beats button sits below the pads with loop length,
    quantize and Clear, and the block opens below.
  - `B` is free in both drum and piano mode (`src/input/keyboard.ts`).
  - Add `B` to the key help in `src/ui/view.ts` (~line 173) and to the README.

### v2.5b: My beats

- **Save as beat** (in the Beats block) saves the **whole loop as it is now**:
  every layer including the player's own recordings, mute and solo, tempo,
  loop length, metronome and root + scale. Not the kit, not the instrument
  shaping (Tone, Attack, …).
- The player names it. Saving under an existing name asks to overwrite. ✕
  deletes one after a confirm (`confirm()` is already used for "Reset kit").
- Own beats are listed under the built-in ones and load exactly like them
  (replace the loop, undo, playback as above).
- Stored only in this browser, under a separate localStorage key (e.g.
  `keyjam.beats.v1`). Anything read back is checked field by field, like
  `src/storage.ts` does.

### Not now (put under "Later" in the ROADMAP)

- A **Swing** knob for all of Keyjam
- A real **echo/delay** effect
- The piano roll is already listed under v2 "Later"
- Sharing beats as a file is already listed ("Save to a file and share")

## Where it hooks into the code

Read `README.md` → Development for the file map. Points that matter here:

- **Loop model**: `src/looper/looper.ts`. `Hit`, `Note`, `Layer` and
  `SavedLoop` are near the top.
  - A built-in beat can become a `SavedLoop` plus a `MusicalKey`
    (`src/settings.ts`), and a "my beat" is the same shape plus a name. One
    load path then serves both.
  - Loaded hits and notes need `firstCycle: 0` so they play at once.
- **`importLoop` (line 390) can't be reused as is**: it stops playback and
  wipes the undo history. Add a load method that does `remember()` first,
  replaces layers, bpm, bars and metronome, and keeps the transport running
  in time.
  - `setBpm` (line 301) shows how to keep the position when the tempo changes.
  - Bars can change mid-play here, so recompute `startTime` so the position
    stays sensible.
  - In `main.ts`, call `resync()` (line 309) afterwards so look-ahead events
    from the old loop are cancelled.
- **Undo** (`Snapshot` line 100, `remember` line 506, `undo` line 361) only
  stores layers, bars and nextNumber today.
  - Undoing a beat load must also restore bpm, metronome and root + scale.
    Ordinary edits must **not** start reverting tempo, so store those only for
    beat loads (optional fields).
  - Root + scale live in `main.ts` (`musicalKey`, saved with `saveKey`), not
    in the looper. Pick a clean way to restore them. This is a design call for
    you, not the user.
- **Esc** (`main.ts` `case "clear"`, line 379) closes the editor, then the
  Sound block, then clears the loop. The Beats block slots into that chain
  before clearing.
- **Side bar**: `src/ui/view.ts` line 261 builds `side` from the Sound,
  instrument and Layers panels. Add the Beats panel there, as its own file
  like `src/ui/layers.ts`.
- **Setting the key**: `main.ts` line 97 shows what changing root and scale
  involves (`saveKey` + `view.piano.showKey`).
- **Note ranges**: keep each instrument's notes inside its `OCTAVES` range in
  `src/instruments.ts` (sub: octaves 1–2, bass/acid: 1–3, organ/epiano: 2–5,
  bells: 3–5; `MIN_NOTE`/`MAX_NOTE` bound everything).
- **Validation for free**: a generated beat should come out of `parseLoop`
  (`src/storage.ts`) unchanged. Make that a test for all 24.

A suggested data format (your call): a pure module `src/beats.ts` with
readable step strings per pad (e.g. `"X...x...X...x..."`, with `X` loud,
`x` normal, `o` soft, `.` rest), a per-beat swing amount, and short note
lists. Also a pure function that turns a beat into the loop data, tested on
its own. Twenty-four readable patterns are easier for the user to review than
raw beat numbers.

## Order of work

1. Add a **v2.5: Beats** section to `docs/ROADMAP.md` with v2.5a and v2.5b as
   checklists (match the existing style). Add the Swing knob and the echo
   effect under "Later".
2. Build v2.5a test-first at the seams: the beat data and conversion, the
   looper's load and undo, and the `B` key. Run `npm run check` (type-check +
   vitest), as CI does on every PR.
3. **Let the user listen before the PR.**
   - Render all 24 beats as WAV files using Keyjam's own export path
     (`exportWav` in `src/main.ts` line 173, `AudioEngine.render` in
     `src/audio/engine.ts` line 258). Do this in headless Chromium via
     Playwright against `npm run dev`; it's pre-installed, so don't install
     it.
   - Audio starts only after a key press. Press a key first, or launch with
     `--autoplay-policy=no-user-gesture-required`.
   - One pass is only ~4 s, so repeat it about 4× per file so there's
     something to judge.
   - Name files like `house-1.wav`, `reggae-2-rockers.wav`. Send them all in
     **one** SendUserFile call. Don't commit them.
   - Fix what the user rejects, then re-render only those.
4. Update `README.md`: a short "Beats" section and the `B` key. Then delete
   this handoff file and open the PR for v2.5a (the user agreed to this plan),
   using the `pr` skill. Merging to `main` publishes the site.
5. Then v2.5b as a separate PR, the same way, without the WAV step.

Small calls left to you, keeping in line with the existing UI:
- whether "Save as beat" is disabled on an empty loop
- whether the Beats and Sound blocks can be open at once
- how the name is asked for
- the order of own beats

## Branch and setup

This file and the project skills (`.claude/skills/`, Matt Pocock's set) are
on branch `claude/sleepy-franklin-af02dv`. `main` doesn't have the skills yet.

If your session started on another branch, `git fetch origin
claude/sleepy-franklin-af02dv && git merge --no-edit FETCH_HEAD`. If the Skill
tool then doesn't list a skill below, read `.claude/skills/<name>/SKILL.md`
and follow it by hand.

## Suggested skills

- `tdd`: red-green-refactor at the seams named above.
- `run`: drive the app in Playwright to see the Beats block working, and for
  the WAV renders.
- `codebase-design`: for the undo + root/scale restore design point, if it
  gets tangled.
- `code-review`: review the branch before opening the PR.
- `pr`: write the PR body.
- (`implement` can only be started by the user, as `/implement`.)
