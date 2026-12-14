// Ready-made beats to start from: eight genres, three of each. Picking one
// replaces the loop (Looper.replaceLoop) and sets the piano's key. Beats only
// place hits on the player's own pads and play the synth instruments; they
// never change which samples the kit plays or how. The one exception is
// effects: a beat that needs them (Dub) sets the Reverb and Delay of the pads
// and instruments it uses, and undo puts them back.
//
// Beats are written to be read and changed by hand:
// - Drums: one character per 1/16 note. `X` loud, `x` normal, `o` soft,
//   `1`–`9` 10–90% (echoes that die away), `.` rest. `r` is a 1/32 roll (two
//   soft hits in the step), `t` a 1/16 triplet (three soft hits across this
//   step and the next, which stays `.`). Spaces and `|` are only for reading.
// - Notes: one word per 1/16 note. A note (`A1`, `F#2`, `Bb1`) or a chord
//   (`A3+C4+E4`) starts there, `-` holds it one more 1/16, `.` rests. `:x`,
//   `:o` or `:1`–`:9` after a note makes it softer. `|` is only for reading.
// - A pattern shorter than the loop repeats.
// - Swing moves every second 1/16 (or 1/8) note later: 50% is straight, 66%
//   a triplet feel. It is baked into the timing, just off the grid.

import { MIN_NOTE, MAX_NOTE, type InstrumentId } from "./instruments";
import type { Kit } from "./kit";
import { type LoopBars, type SavedLoop, BEATS_PER_BAR, STEPS_PER_BEAT } from "./looper/looper";
import type { MusicalKey } from "./settings";
import type { Instruments } from "./synthSettings";

export type PartName = "Kick" | "Snare/Clap" | "Hats" | "Percussion" | "Bass" | "Chords" | "Acid";

export type BeatLayer =
  | { name: PartName; pads: Record<string, string> }
  | { name: PartName; sound: InstrumentId; notes: string };

export interface Beat {
  genre: string;
  /** 1 basic, 2 how the genre usually sounds, 3 fuller or a variant. */
  variant: 1 | 2 | 3;
  /** The drum style, where a genre has classic ones (Reggae). */
  style?: string;
  bpm: number;
  bars: LoopBars;
  key: MusicalKey;
  /** Where the second 1/16 (or 1/8) of each pair lands, in % of the pair. */
  swing?: { note: 8 | 16; percent: number };
  layers: BeatLayer[];
  /** Reverb and Delay the beat sets on pads and instruments, where its sound depends on them (Dub). */
  effects?: BeatEffects;
}

/** How much of a sound goes to the reverb and the delay, 0..1. */
export interface Sends {
  reverb?: number;
  delay?: number;
}

export interface BeatEffects {
  pads?: Record<string, Sends>;
  instruments?: Partial<Record<InstrumentId, Sends>>;
}

/** The kit and instruments with `effects` set; everything else stays as it was. */
export function withSends(kit: Kit, instruments: Instruments, effects: BeatEffects): { kit: Kit; instruments: Instruments } {
  const next = { kit: { ...kit }, instruments: { ...instruments } };
  for (const [pad, sends] of Object.entries(effects.pads ?? {})) {
    if (next.kit[pad]) next.kit[pad] = { ...next.kit[pad], ...sends };
  }
  for (const [sound, sends] of Object.entries(effects.instruments ?? {}) as [InstrumentId, Sends][]) {
    next.instruments[sound] = { ...next.instruments[sound], ...sends };
  }
  return next;
}

/** The sends `effects` would change, as they are now: what undo puts back. */
export function currentSends(kit: Kit, instruments: Instruments, effects: BeatEffects): BeatEffects {
  const pick = (from: Sends, sends: Sends): Sends =>
    Object.fromEntries(Object.keys(sends).map((name) => [name, from[name as keyof Sends]]));
  return {
    pads: Object.fromEntries(Object.entries(effects.pads ?? {}).flatMap(([pad, sends]) => (kit[pad] ? [[pad, pick(kit[pad], sends)]] : []))),
    instruments: Object.fromEntries(
      (Object.entries(effects.instruments ?? {}) as [InstrumentId, Sends][]).map(([sound, sends]) => [sound, pick(instruments[sound], sends)]),
    ),
  };
}

const LEVELS: Record<string, number> = { X: 1, x: 0.7, o: 0.4 };
for (let digit = 1; digit <= 9; digit++) LEVELS[String(digit)] = digit / 10;
const ROLL_VELOCITY = 0.5;
/** Hits of a roll, in beats after its step: a 1/32 roll, or a 1/16 triplet over two steps. */
const ROLLS: Record<string, number[]> = { r: [0, 1 / 8], t: [0, 1 / 6, 2 / 6] };

const PITCH_CLASSES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "Reggae 2 – Rockers", "House 1". */
export function beatTitle(beat: Beat): string {
  return `${beat.genre} ${beat.variant}${beat.style ? ` – ${beat.style}` : ""}`;
}

/** "reggae-2-rockers", "hip-hop-1": for file names. */
export function beatSlug(beat: Beat): string {
  return [beat.genre, String(beat.variant), beat.style ?? ""]
    .join(" ")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-");
}

/** The beat as a loop to load, with a named layer per part. Throws on a pattern that doesn't fit. */
export function beatLoop(beat: Beat): SavedLoop {
  const steps = beat.bars * BEATS_PER_BAR * STEPS_PER_BEAT;
  const swing = (b: number) => swung(b, beat.swing);
  return {
    bpm: beat.bpm,
    bars: beat.bars,
    quantize: true,
    metronome: false,
    nextNumber: 1,
    layers: beat.layers.map((layer) => {
      const where = `${beatTitle(beat)}, ${layer.name}`;
      const hits =
        "pads" in layer
          ? Object.entries(layer.pads).flatMap(([pad, pattern]) =>
              drumHits(fill(pattern.replace(/[\s|]/g, "").split(""), steps, where)).map((hit) => ({
                pad,
                beat: swing(hit.beat),
                velocity: hit.velocity,
              })),
            )
          : [];
      const notes =
        "notes" in layer
          ? synthNotes(fill(layer.notes.split(/\s+/).filter((word) => word && word !== "|"), steps, where), where).map((n) => {
              const start = swing(n.beat);
              return { sound: layer.sound, note: n.note, beat: start, length: swing(n.beat + n.length) - start, velocity: n.velocity };
            })
          : [];
      return { name: layer.name, muted: false, soloed: false, hits, notes };
    }),
  };
}

/** Repeats a pattern to fill the loop's 1/16 steps. */
function fill<T>(pattern: T[], steps: number, where: string): T[] {
  if (pattern.length === 0 || steps % pattern.length !== 0) {
    throw new Error(`${where}: ${pattern.length} steps don't fill a loop of ${steps}`);
  }
  return Array.from({ length: steps / pattern.length }, () => pattern).flat();
}

function drumHits(steps: string[]): { beat: number; velocity: number }[] {
  return steps.flatMap((char, step) => {
    const at = step / STEPS_PER_BEAT;
    if (char === ".") return [];
    if (char in LEVELS) return [{ beat: at, velocity: LEVELS[char] }];
    if (char in ROLLS) return ROLLS[char].map((after) => ({ beat: at + after, velocity: ROLL_VELOCITY }));
    throw new Error(`Unknown drum step "${char}"`);
  });
}

function synthNotes(words: string[], where: string): { note: number; beat: number; length: number; velocity: number }[] {
  const notes: { note: number; beat: number; length: number; velocity: number }[] = [];
  /** The notes started by the last note word, while `-` holds them. */
  let held: typeof notes = [];
  words.forEach((word, step) => {
    const beat = step / STEPS_PER_BEAT;
    if (word === "-") {
      if (held.length === 0) throw new Error(`${where}: "-" holds no note at step ${step}`);
      for (const n of held) n.length += 1 / STEPS_PER_BEAT;
      return;
    }
    held = [];
    if (word === ".") return;
    const [chord, level = "X"] = word.split(":");
    const velocity = LEVELS[level];
    if (velocity === undefined) throw new Error(`${where}: unknown volume "${level}"`);
    for (const name of chord.split("+")) {
      held.push({ note: midiNote(name, where), beat, length: 1 / STEPS_PER_BEAT, velocity });
    }
    notes.push(...held);
  });
  return notes;
}

/** "A1" → 33, "F#2" → 42, "Bb1" → 34. */
function midiNote(name: string, where: string): number {
  const match = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!match) throw new Error(`${where}: "${name}" is not a note`);
  const [, letter, accidental, octave] = match;
  const note = 12 * (Number(octave) + 1) + PITCH_CLASSES[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
  if (note < MIN_NOTE || note > MAX_NOTE) throw new Error(`${where}: "${name}" is out of range`);
  return note;
}

/** Moves a position (in beats) for swing: the first half of each pair stretches, the second shrinks. */
function swung(beat: number, swing: Beat["swing"]): number {
  if (!swing) return beat;
  const pair = swing.note === 16 ? 2 / STEPS_PER_BEAT : 1;
  const share = swing.percent / 100;
  const start = Math.floor(beat / pair) * pair;
  const p = (beat - start) / pair;
  return start + pair * (p <= 0.5 ? p * 2 * share : share + (p - 0.5) * 2 * (1 - share));
}

// The beats. Chords are written once per genre, as the notes to play together.

const FOUR = "X... X... X... X...";
const BACKBEAT = ".... X... .... X...";

// House: four on the floor, claps on 2 and 4, open hats on the off-beats, organ stabs over an off-beat bass.
const Am7 = "A3+C4+E4+G4";
const Fmaj7 = "F3+A3+C4+E4";
const Dm7 = "A3+C4+D4+F4";
const Em7 = "G3+B3+D4+E4";
const A_MINOR: MusicalKey = { root: 9, scale: "minor" };
const houseStabs = (c: string) => `${c} - . ${c} . . ${c} . . . ${c} - . . . .`;

const HOUSE: Beat[] = [
  {
    genre: "House",
    variant: 1,
    bpm: 124,
    bars: 2,
    key: A_MINOR,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT } },
      { name: "Hats", pads: { "hat-open": "..x. ..x. ..x. ..x." } },
      { name: "Bass", sound: "bass", notes: ". . A1 - . . A1 - . . A1 - . . A1 - | . . D2 - . . D2 - . . D2 - . . D2 -" },
      { name: "Chords", sound: "organ", notes: `${Am7} - . . . . . . . . ${Am7} - . . . . | ${Dm7} - . . . . . . . . ${Dm7} - . . . .` },
    ],
  },
  {
    genre: "House",
    variant: 2,
    bpm: 124,
    bars: 2,
    key: A_MINOR,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT } },
      { name: "Hats", pads: { "hat-closed": "o..x o..x o..x o..x", "hat-open": "..x. ..x. ..x. ..x." } },
      { name: "Bass", sound: "bass", notes: ". . A1 - . . A2 . . . A1 - . . G1 A1 | . . D2 - . . D3 . . . D2 - . . C2 D2" },
      { name: "Chords", sound: "organ", notes: `. . . ${Am7} . . ${Am7} . . . ${Am7} - . . . . | . . . ${Dm7} . . ${Dm7} . . . ${Dm7} - . . . .` },
    ],
  },
  {
    genre: "House",
    variant: 3,
    bpm: 124,
    bars: 4,
    key: A_MINOR,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      {
        name: "Snare/Clap",
        pads: {
          clap: BACKBEAT,
          snare: ".... .... .... .... | .... .... .... .... | .... .... .... .... | .... .... .... oxxX",
        },
      },
      { name: "Hats", pads: { "hat-closed": "o..x o..x o..x o..x", "hat-open": "..x. ..x. ..x. ..x." } },
      {
        name: "Percussion",
        pads: { "conga-high": "..x. ...o ..x. .x..", "conga-low": "x... ..x. .... x...", maracas: ".o.o .o.o .o.o .o.o" },
      },
      {
        name: "Bass",
        sound: "bass",
        notes:
          ". . A1 - . . A2 . . . A1 - . . G1 A1 | . . F1 - . . F2 . . . F1 - . . G1 F1 | " +
          ". . D2 - . . D3 . . . D2 - . . C2 D2 | . . E2 - . . E1 . . . E2 - . . G1 A1",
      },
      { name: "Chords", sound: "organ", notes: [Am7, Fmaj7, Dm7, Em7].map(houseStabs).join(" | ") },
    ],
  },
];

// Techno: a driving four on the floor and an acid line in 1/16 notes, accents on the soft notes' neighbours.
const F_MINOR_PENTATONIC: MusicalKey = { root: 5, scale: "minor-pentatonic" };

const TECHNO: Beat[] = [
  {
    genre: "Techno",
    variant: 1,
    bpm: 130,
    bars: 2,
    key: F_MINOR_PENTATONIC,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT } },
      { name: "Hats", pads: { "hat-open": "..x. ..x. ..x. ..x." } },
      { name: "Acid", sound: "acid", notes: "F1 . F2 . F1 . F1 . Eb2 . F1 . C2 . F1 ." },
    ],
  },
  {
    genre: "Techno",
    variant: 2,
    bpm: 130,
    bars: 2,
    key: F_MINOR_PENTATONIC,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT } },
      { name: "Hats", pads: { "hat-closed": "xo.. xo.. xo.. xo..", "hat-open": "..x. ..x. ..x. ..x." } },
      { name: "Percussion", pads: { rim: "...x ..x. ...x .x.." } },
      {
        name: "Acid",
        sound: "acid",
        notes:
          "F1 F1:o F2 F1:o . F1 Ab1 F1:o C2 . F1 Eb2 F1:o . F2 F1:x | " +
          "F1 F1:o F2 F1:o . F1 Bb1 F1:o C2 . Eb2 F2 F1:o . C2 Eb2",
      },
    ],
  },
  {
    genre: "Techno",
    variant: 3,
    bpm: 130,
    bars: 2,
    key: F_MINOR_PENTATONIC,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT, snare2: ".... .... .... .... | .... .... .... ..oo" } },
      { name: "Hats", pads: { "hat-closed": "xo.x xo.x xo.x xo.x", "hat-open": "..X. ..X. ..X. ..X." } },
      {
        name: "Percussion",
        pads: { "tom-low": "..x. .... .x.. ....", "tom-high": ".... ..x. .... ...x", rim: "...x .... ..x. ...." },
      },
      {
        name: "Acid",
        sound: "acid",
        notes:
          "F1 F2:o F1:x Ab1:o F1:x . C2 F1:o Eb2:x F1:o F2 . F1:x Bb1:o C2:x F1:o | " +
          "F1 F2:o F1:x Ab1:o F1:x . Eb2 F1:o F2:x Ab2:o F2 . Eb2:x C2:o Bb1:x Ab1:o",
      },
    ],
  },
];

// Hip-hop (boom bap): a swung kick and snare, soft electric piano chords and a bass that follows the kick.
const Dm9 = "F3+A3+C4+E4";
const Gm7 = "F3+Bb3+D4+G4";
const Bbmaj7 = "F3+A3+D4+Bb4";
const Am7hh = "G3+C4+E4+A4";
const D_MINOR: MusicalKey = { root: 2, scale: "minor" };
const BOOM_BAP_SWING = { note: 16, percent: 58 } as const;
const BOOM_BAP_KICK = "X... ...X ..X. .... | X... ..X. ..X. ...x";
const BOOM_BAP_SNARE = ".... X..o .... X... | .... X... .o.. X..o";
const BOOM_BAP_HATS = { "hat-closed": "x.o. x.oo x.o. x...", "hat-open": ".... .... .... ..o." };
const keysPart = (c: string) => `${c} - - - - - . ${c}:o - . ${c}:x - - - - .`;

const HIP_HOP: Beat[] = [
  {
    genre: "Hip-hop",
    variant: 1,
    bpm: 90,
    bars: 2,
    key: D_MINOR,
    swing: BOOM_BAP_SWING,
    layers: [
      { name: "Kick", pads: { kick: "X... .... ..X. .... | X... ...x ..X. ...." } },
      { name: "Snare/Clap", pads: { snare: BACKBEAT } },
      { name: "Hats", pads: { "hat-closed": "x.o. x.o. x.o. x.o." } },
      { name: "Bass", sound: "bass", notes: "D2 - - - - - . . . . D2 - . . C2 . | G1 - - - - - . G1 . . G1 - . . A1 ." },
      {
        name: "Chords",
        sound: "epiano",
        notes: `${Dm9} - - - - - - . . . ${Dm9}:x - - - . . | ${Gm7} - - - - - - . . . ${Gm7}:x - - - . .`,
      },
    ],
  },
  {
    genre: "Hip-hop",
    variant: 2,
    bpm: 90,
    bars: 2,
    key: D_MINOR,
    swing: BOOM_BAP_SWING,
    layers: [
      { name: "Kick", pads: { kick: BOOM_BAP_KICK } },
      { name: "Snare/Clap", pads: { snare: BOOM_BAP_SNARE } },
      { name: "Hats", pads: BOOM_BAP_HATS },
      { name: "Bass", sound: "bass", notes: "D2 - - . . . . D2 . . D2 - F2 - E2 . | Bb1 - - . . . Bb1 . . . Bb1 - A1 - C2 ." },
      { name: "Chords", sound: "epiano", notes: `${keysPart(Dm9)} | ${keysPart(Bbmaj7)}` },
    ],
  },
  {
    genre: "Hip-hop",
    variant: 3,
    bpm: 90,
    bars: 4,
    key: D_MINOR,
    swing: BOOM_BAP_SWING,
    layers: [
      { name: "Kick", pads: { kick: BOOM_BAP_KICK } },
      { name: "Snare/Clap", pads: { snare: BOOM_BAP_SNARE } },
      { name: "Hats", pads: BOOM_BAP_HATS },
      { name: "Percussion", pads: { maracas: "..o. ..x. ..o. ..x.", rim: ".... .... ...o ...." } },
      {
        name: "Bass",
        sound: "bass",
        notes:
          "D2 - - . . . . D2 . . D2 - F2 - E2 . | G1 - - . . . G1 . . . G1 - Bb1 - A1 . | " +
          "Bb1 - - . . . . Bb1 . . Bb1 - D2 - C2 . | A1 - - . . . A1 . . . A1 - C2 - E2 .",
      },
      { name: "Chords", sound: "epiano", notes: [Dm9, Gm7, Bbmaj7, Am7hh].map(keysPart).join(" | ") },
    ],
  },
];

// Trap: half-time, so the clap lands on beat 3. Busy hats with rolls, a sub bass that follows the kick, and a short bell motif.
const CmBells = "G4+C5+Eb5";
const AbBells = "Ab4+C5+Eb5";
const FmBells = "F4+Ab4+C5";
const BbBells = "F4+Bb4+D5";
const C_MINOR: MusicalKey = { root: 0, scale: "minor" };
const bellMotif = (c: string) => `${c} . . ${c}:o . . ${c} . . . ${c}:o . . . . .`;
const TRAP_KICK = "X... ...X ..X. .... | X... .... ..X. .X..";
const TRAP_CLAP = ".... .... X... ....";

const TRAP: Beat[] = [
  {
    genre: "Trap",
    variant: 1,
    bpm: 140,
    bars: 2,
    key: C_MINOR,
    layers: [
      { name: "Kick", pads: { kick: "X... .... ..X. .... | X... ..X. .... ...." } },
      { name: "Snare/Clap", pads: { clap: TRAP_CLAP } },
      { name: "Hats", pads: { "hat-closed": "x.x. x.x. x.x. x.x. | x.x. x.x. x.x. rrrr" } },
      { name: "Bass", sound: "sub", notes: "C2 - - - - - - - - - C2 - - - - . | Ab1 - - - - - Ab1 - - - - - - - - ." },
      { name: "Chords", sound: "bells", notes: `${bellMotif(CmBells)} | ${bellMotif(AbBells)}` },
    ],
  },
  {
    genre: "Trap",
    variant: 2,
    bpm: 140,
    bars: 2,
    key: C_MINOR,
    layers: [
      { name: "Kick", pads: { kick: TRAP_KICK } },
      { name: "Snare/Clap", pads: { clap: TRAP_CLAP, snare2: ".... .... X... .... | .... .... X... ..o." } },
      {
        name: "Hats",
        pads: {
          "hat-closed": "x.x. x... x.x. xxrr | x.x. x.xx x.x. t.t.",
          "hat-open": ".... ..o. .... .... | .... .... .... ....",
        },
      },
      { name: "Bass", sound: "sub", notes: "C2 - - - - - - G1 - - Bb1 - - - - . | C2 - - - - - - - - - Eb2 - - G1 - ." },
      { name: "Chords", sound: "bells", notes: `${bellMotif(CmBells)} | ${bellMotif(AbBells)}` },
    ],
  },
  {
    genre: "Trap",
    variant: 3,
    bpm: 140,
    bars: 4,
    key: C_MINOR,
    layers: [
      { name: "Kick", pads: { kick: TRAP_KICK } },
      { name: "Snare/Clap", pads: { clap: TRAP_CLAP, snare2: ".... .... X... .... | .... .... X... .o.o" } },
      { name: "Hats", pads: { "hat-closed": "x.x. t.x. x.x. t.t. | x.x. x.xx t.t. rrrr" } },
      { name: "Percussion", pads: { rim: ".... ..o. .... o... | ..o. .... .... ..o." } },
      {
        name: "Bass",
        sound: "sub",
        notes:
          "C2 - - - - - - G1 - - Bb1 - - - - . | Ab1 - - - - - - - - - Ab1 - - C2 - . | " +
          "F1 - - - - - - F2 - - F1 - - - - . | Bb1 - - - - - - - - - Bb1 - - D2 - .",
      },
      { name: "Chords", sound: "bells", notes: [CmBells, AbBells, FmBells, BbBells].map(bellMotif).join(" | ") },
    ],
  },
];

// Electro: a syncopated 808 kick, claps on 2 and 4, cowbell and toms, a bouncing bass and string stabs.
const EmStrings = "E3+G3+B3";
const CStrings = "E3+G3+C4";
const AmStrings = "E3+A3+C4";
const BmStrings = "D3+F#3+B3";
const E_MINOR: MusicalKey = { root: 4, scale: "minor" };
const ELECTRO_KICK = "X... ..X. ..X. .... | X... ..X. ..X. .X..";
const electroStabs = (c: string) => `${c} - . . . . ${c} - . . ${c} - - - . .`;
const longChord = (c: string) => `${c} - - - - - - - - - - - - - - .`;

const ELECTRO: Beat[] = [
  {
    genre: "Electro",
    variant: 1,
    bpm: 125,
    bars: 2,
    key: E_MINOR,
    layers: [
      { name: "Kick", pads: { kick: "X... ..X. ..X. ...." } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT } },
      { name: "Hats", pads: { "hat-closed": "x.x. x.x. x.x. x.x." } },
      { name: "Bass", sound: "bass", notes: "E2 . E2 . . . E3 . . . E2 . D2 . . . | C2 . C2 . . . C3 . . . C2 . D2 . . ." },
      { name: "Chords", sound: "strings", notes: `${EmStrings} - - - . . . . . . . . . . . . | ${CStrings} - - - . . . . . . . . . . . .` },
    ],
  },
  {
    genre: "Electro",
    variant: 2,
    bpm: 125,
    bars: 2,
    key: E_MINOR,
    layers: [
      { name: "Kick", pads: { kick: ELECTRO_KICK } },
      { name: "Snare/Clap", pads: { snare: BACKBEAT, clap: BACKBEAT } },
      { name: "Hats", pads: { "hat-closed": "xoxo xoxo xoxo xoxo" } },
      {
        name: "Percussion",
        pads: {
          cowbell: "..x. .... ..x. ..x. | ..x. .... ..x. ....",
          "tom-high": ".... .... .... .... | .... .... ..x. x...",
          "tom-low": ".... .... .... .... | .... .... .... ..x.",
        },
      },
      { name: "Bass", sound: "bass", notes: "E2 E2 . E3 . E2 . E2 . . E2 E3 . D2 . E2 | C2 C2 . C3 . C2 . C2 . . D2 D3 . D2 . B1" },
      { name: "Chords", sound: "strings", notes: `${electroStabs(EmStrings)} | ${electroStabs(CStrings)}` },
    ],
  },
  {
    genre: "Electro",
    variant: 3,
    bpm: 125,
    bars: 4,
    key: E_MINOR,
    layers: [
      { name: "Kick", pads: { kick: ELECTRO_KICK } },
      { name: "Snare/Clap", pads: { clap: BACKBEAT, snare2: ".... .... .... .... | .... .... .... ..oo" } },
      { name: "Hats", pads: { "hat-closed": "x.xo x.xo x.xo x.xo" } },
      {
        name: "Percussion",
        pads: { cowbell: "..x. .... ..x. ..x.", "conga-high": "..x. .x.. ..x. ....", "conga-low": ".... ...x .... x.x." },
      },
      {
        name: "Bass",
        sound: "acid",
        notes:
          "E2 E2 . E3 . E2 . E2 . . E2 E3 . D2 . E2 | C2 C2 . C3 . C2 . C2 . . C2 C3 . B1 . C2 | " +
          "A1 A1 . A2 . A1 . A1 . . A1 A2 . G1 . A1 | B1 B1 . B2 . B1 . B1 . . D2 D3 . B1 . D2",
      },
      { name: "Chords", sound: "pad", notes: [EmStrings, CStrings, AmStrings, BmStrings].map(longChord).join(" | ") },
    ],
  },
];

// Breakbeat: a broken kick and snare with ghost notes at a fast tempo, a rolling bass, and pad chords or string stabs.
const Gm = "G3+Bb3+D4";
const Eb = "G3+Bb3+Eb4";
const Cm = "G3+C4+Eb4";
const Dm = "F3+A3+D4";
const G_MINOR: MusicalKey = { root: 7, scale: "minor" };
const BREAK_KICK = "X.X. .... ..X. .... | X... ..X. ..X. ....";
const BREAK_SNARE = ".... X..o .o.. X..o | .... X... .o.. X.o.";
const BREAK_HATS = {
  "hat-closed": "x.xo x.xo x.xo x.x. | x.xo x.xo x.xo x...",
  "hat-open": ".... .... .... .... | .... .... .... ..x.",
};
const breakStabs = (c: string) => `${c} - . ${c} - . . . . . ${c} - - - . .`;

const BREAKBEAT: Beat[] = [
  {
    genre: "Breakbeat",
    variant: 1,
    bpm: 130,
    bars: 2,
    key: G_MINOR,
    layers: [
      { name: "Kick", pads: { kick: "X... .... ..X. .... | X... .... ..X. ..X." } },
      { name: "Snare/Clap", pads: { snare: BACKBEAT } },
      { name: "Hats", pads: { "hat-closed": "x.x. x.x. x.x. x.x." } },
      { name: "Bass", sound: "bass", notes: "G1 - . . . . . . . . G1 - . . Bb1 - | Eb2 - . . . . . . . . Eb2 - . . F2 -" },
      { name: "Chords", sound: "pad", notes: `${longChord(Gm)} | ${longChord(Eb)}` },
    ],
  },
  {
    genre: "Breakbeat",
    variant: 2,
    bpm: 130,
    bars: 2,
    key: G_MINOR,
    layers: [
      { name: "Kick", pads: { kick: BREAK_KICK } },
      { name: "Snare/Clap", pads: { snare: BREAK_SNARE } },
      { name: "Hats", pads: BREAK_HATS },
      { name: "Bass", sound: "bass", notes: "G1 - . G1 . . G2 . . G1 . G1 Bb1 - . F1 | Eb2 - . Eb2 . . Bb1 . . Eb2 . Eb2 D2 - . F1" },
      { name: "Chords", sound: "pad", notes: `${longChord(Gm)} | ${longChord(Eb)}` },
    ],
  },
  {
    genre: "Breakbeat",
    variant: 3,
    bpm: 130,
    bars: 4,
    key: G_MINOR,
    layers: [
      { name: "Kick", pads: { kick: BREAK_KICK } },
      { name: "Snare/Clap", pads: { snare: BREAK_SNARE } },
      { name: "Hats", pads: BREAK_HATS },
      { name: "Percussion", pads: { maracas: "..x. ..x. ..x. ..x.", "conga-high": "..x. ..o. ..x. .x..", "conga-low": ".... .x.. .... x..." } },
      {
        name: "Bass",
        sound: "bass",
        notes:
          "G1 - . G1 . . G2 . . G1 . G1 Bb1 - . F1 | Eb2 - . Eb2 . . Bb1 . . Eb2 . Eb2 D2 - . Bb1 | " +
          "C2 - . C2 . . C3 . . C2 . C2 Eb2 - . D2 | D2 - . D2 . . D3 . . D2 . D2 F2 - . A1",
      },
      { name: "Chords", sound: "strings", notes: [Gm, Eb, Cm, Dm].map(breakStabs).join(" | ") },
    ],
  },
];

// Reggae, counted fast (152 BPM): the drop lands on beat 3, an electric piano skanks on 2 and 4 over a
// round bass that rests on the 1, with the three classic drum styles.
const G = "G3+B3+D4";
const C = "G3+C4+E4";
const D = "F#3+A3+D4";
const G_MAJOR: MusicalKey = { root: 7, scale: "major" };
const REGGAE_SWING = { note: 8, percent: 62 } as const;
const skank = (c: string) => `. . . . ${c} - . . . . . . ${c} - . .`;
const pickupSkank = (c: string) => `. . . . ${c} - . . . . . . ${c} - ${c}:o .`;
const DROP = ".... .... X... ....";

const REGGAE: Beat[] = [
  {
    genre: "Reggae",
    variant: 1,
    style: "One drop",
    bpm: 152,
    bars: 4,
    key: G_MAJOR,
    swing: REGGAE_SWING,
    layers: [
      { name: "Kick", pads: { kick: DROP } },
      { name: "Snare/Clap", pads: { rim: DROP } },
      { name: "Hats", pads: { "hat-closed": "x.o. x.o. x.o. x.o." } },
      {
        name: "Bass",
        sound: "bass",
        notes:
          ". . . . G1 - - - . . B1 - D2 - - . | . . . . G1 - - . G1 - . . E2 - D2 - | " +
          ". . . . C2 - - - . . E2 - G2 - - . | . . . . C2 - - . A1 - . . B1 - D2 -",
      },
      { name: "Chords", sound: "epiano", notes: [G, G, C, C].map(skank).join(" | ") },
    ],
  },
  {
    genre: "Reggae",
    variant: 2,
    style: "Rockers",
    bpm: 152,
    bars: 4,
    key: G_MAJOR,
    swing: REGGAE_SWING,
    layers: [
      { name: "Kick", pads: { kick: "X... .... X... ...." } },
      { name: "Snare/Clap", pads: { rim: DROP, snare: ".... .... .... ..o." } },
      { name: "Hats", pads: { "hat-closed": "x.o. x.o. x.o. x...", "hat-open": ".... .... .... ..x." } },
      {
        name: "Bass",
        sound: "bass",
        notes:
          "G1 - . G1 . . B1 - D2 - . . B1 - A1 - | C2 - . C2 . . E2 - G2 - . . E2 - D2 - | " +
          "D2 - . D2 . . F#2 - A2 - . . F#2 - E2 - | C2 - . C2 . . E2 - G2 - . . B1 - A1 -",
      },
      { name: "Chords", sound: "epiano", notes: [G, C, D, C].map(pickupSkank).join(" | ") },
    ],
  },
  {
    genre: "Reggae",
    variant: 3,
    style: "Steppers",
    bpm: 152,
    bars: 4,
    key: G_MAJOR,
    swing: REGGAE_SWING,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { snare: `${DROP} | ${DROP} | ${DROP} | .... .... X... x.xX` } },
      { name: "Hats", pads: { "hat-closed": "x... x... x... x...", "hat-open": "..x. ..x. ..x. ..x." } },
      { name: "Percussion", pads: { "conga-high": ".... ..x. .... ..x.", "conga-low": "..o. .... ..o. ...." } },
      {
        name: "Bass",
        sound: "bass",
        notes:
          "G1 - - . G1 - - . B1 - - . A1 - - . | C2 - - . C2 - - . E2 - - . D2 - - . | " +
          "D2 - - . D2 - - . F#2 - - . E2 - - . | C2 - - . C2 - - . B1 - - . A1 - - .",
      },
      { name: "Chords", sound: "epiano", notes: [G, C, D, C].map(skank).join(" | ") },
    ],
  },
];

// Dub: reggae taken apart and put in an echo chamber. Counted slow (72 BPM),
// unlike Reggae, so the delay's dotted eighth lands where a dub echo does,
// over half a second after the rim, the snare or the skank. A deep sub bass
// stays dry; the drums and chords drift off into the delay and the reverb.
const AM = "A3+C4+E4";
const DM = "A3+D4+F4";
const EM = "G3+B3+E4";
const DUB_SWING = { note: 16, percent: 60 } as const;
/** One skank on beat 2 or 4 lets the echoes fill the rest of the bar. */
const lateSkank = (c: string) => `. . . . . . . . . . . . ${c} - . .`;

const DUB: Beat[] = [
  {
    genre: "Dub",
    variant: 1,
    style: "One drop",
    bpm: 72,
    bars: 2,
    key: A_MINOR,
    swing: DUB_SWING,
    layers: [
      { name: "Kick", pads: { kick: DROP } },
      { name: "Snare/Clap", pads: { rim: DROP } },
      { name: "Hats", pads: { "hat-closed": "x.o. x.o. x.o. x.o." } },
      {
        name: "Bass",
        sound: "sub",
        notes: ". . A1 - - - . . C2 - E2 - D2 - C2 - | . . D2 - - - . . F2 - A1 - - . C2 -",
      },
      { name: "Chords", sound: "epiano", notes: `${skank(AM)} | ${lateSkank(DM)}` },
    ],
    effects: {
      pads: { rim: { delay: 0.55, reverb: 0.35 } },
      instruments: { epiano: { delay: 0.45, reverb: 0.3 } },
    },
  },
  {
    genre: "Dub",
    variant: 2,
    style: "Rockers",
    bpm: 72,
    bars: 2,
    key: A_MINOR,
    swing: DUB_SWING,
    layers: [
      { name: "Kick", pads: { kick: "X... .... X... ...." } },
      { name: "Snare/Clap", pads: { rim: DROP, snare: ".... .... .... ..o. | .... .... .... X..." } },
      { name: "Hats", pads: { "hat-closed": "x.o. x.o. x.o. x...", "hat-open": ".... .... .... ..x." } },
      {
        name: "Bass",
        sound: "sub",
        notes: "A1 - . A1 . . C2 - E2 - . . C2 - B1 - | D2 - . D2 . . F2 - A2 - . . F2 - E2 -",
      },
      { name: "Chords", sound: "epiano", notes: `${pickupSkank(AM)} | ${skank(DM)}` },
    ],
    effects: {
      pads: { rim: { delay: 0.5, reverb: 0.35 }, snare: { delay: 0.65, reverb: 0.45 }, "hat-open": { delay: 0.3 } },
      instruments: { epiano: { delay: 0.45, reverb: 0.3 } },
    },
  },
  {
    genre: "Dub",
    variant: 3,
    style: "Steppers",
    bpm: 72,
    bars: 2,
    key: A_MINOR,
    swing: DUB_SWING,
    layers: [
      { name: "Kick", pads: { kick: FOUR } },
      { name: "Snare/Clap", pads: { snare: `${DROP} | .... .... X... x.xX` } },
      { name: "Hats", pads: { "hat-closed": "x... x... x... x...", "hat-open": "..x. ..x. ..x. ..x." } },
      { name: "Percussion", pads: { "conga-high": ".... ..x. .... ..x.", "conga-low": "..o. .... ..o. ...." } },
      {
        name: "Bass",
        sound: "sub",
        notes: "A1 - - . A1 - - . C2 - - . B1 - - . | D2 - - . D2 - - . F2 - - . E2 - - .",
      },
      { name: "Chords", sound: "epiano", notes: `${skank(AM)} | ${skank(EM)}` },
    ],
    effects: {
      pads: { snare: { delay: 0.55, reverb: 0.45 }, "hat-open": { delay: 0.35 }, "conga-high": { delay: 0.3, reverb: 0.25 } },
      instruments: { epiano: { delay: 0.5, reverb: 0.35 } },
    },
  },
];

/** Every built-in beat, by genre, in the order the Beats block shows them. */
export const BEATS: Beat[] = [...HOUSE, ...TECHNO, ...HIP_HOP, ...TRAP, ...ELECTRO, ...BREAKBEAT, ...REGGAE, ...DUB];
