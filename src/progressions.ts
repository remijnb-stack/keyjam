// Chord progressions as a guide (v3.5b). A block can have one progression:
// chords written as degrees of the block's key (0 = I … 6 = vii), each a
// number of beats long. It doesn't play anything itself: the guide above the
// piano shows which chord is now, and with *Follow* every chord key plays it.
// Written in degrees, a progression follows the key when it changes or the
// loop is transposed.

import { chordFor, chordSteps } from "./chords";
import type { ScaleId } from "./scales";
import type { MusicalKey } from "./settings";

export interface ProgressionChord {
  /** 0 = I … 6 = vii. */
  degree: number;
  seventh: boolean;
  /** How long it lasts, in beats, before the loop shortens or repeats it. */
  beats: number;
}

export interface Progression {
  /** The name of a built-in progression, or "Own" once a chord was changed or it was found from a riff. */
  name: string;
  chords: ProgressionChord[];
}

/** A built-in progression: one chord per bar. */
export interface ProgressionPreset {
  name: string;
  family: "major" | "minor";
  degrees: number[];
  seventh?: boolean;
}

export const OWN = "Own";

export const PRESETS: ProgressionPreset[] = [
  { name: "Pop", family: "major", degrees: [0, 4, 5, 3] },
  { name: "Fifties", family: "major", degrees: [0, 5, 3, 4] },
  { name: "Sensitive", family: "major", degrees: [5, 3, 0, 4] },
  { name: "Rock", family: "major", degrees: [0, 3, 4, 3] },
  { name: "Jazz", family: "major", degrees: [1, 4, 0, 0], seventh: true },
  { name: "Canon", family: "major", degrees: [0, 4, 5, 2, 3, 0, 3, 4] },
  { name: "Epic", family: "minor", degrees: [0, 5, 2, 6] },
  { name: "Andalusian", family: "minor", degrees: [0, 6, 5, 4] },
  { name: "Rise", family: "minor", degrees: [0, 5, 6, 0] },
  { name: "Deep", family: "minor", degrees: [0, 3] },
  { name: "Reggae", family: "minor", degrees: [0, 3, 0, 4] },
  { name: "Dark", family: "minor", degrees: [0, 3, 5, 4] },
];

/** Major or minor: which progressions fit a scale. Minor pentatonic counts as minor. */
export function familyOf(scale: ScaleId): "major" | "minor" {
  return scale === "major" ? "major" : "minor";
}

/** The built-in progressions that fit a key. */
export function presetsFor(key: MusicalKey): ProgressionPreset[] {
  const family = familyOf(key.scale);
  return PRESETS.filter((p) => p.family === family);
}

export function fromPreset(preset: ProgressionPreset): Progression {
  return { name: preset.name, chords: preset.degrees.map((degree) => ({ degree, seventh: preset.seventh ?? false, beats: 4 })) };
}

/** A chord of the progression where it falls in a loop. */
export interface Slot {
  degree: number;
  seventh: boolean;
  start: number;
  beats: number;
}

/**
 * Lays a progression over a loop of `loopBeats` beats. Too long for the loop,
 * every chord gets shorter so the whole progression fits once; shorter than
 * the loop, it repeats (the last time cut off at the loop's end).
 */
export function layOut(progression: Progression, loopBeats: number): Slot[] {
  const total = progression.chords.reduce((sum, c) => sum + c.beats, 0);
  if (total <= 0) return [];
  const scale = Math.min(1, loopBeats / total);
  const slots: Slot[] = [];
  for (let start = 0; start < loopBeats - 1e-9; ) {
    for (const { degree, seventh, beats } of progression.chords) {
      if (start >= loopBeats - 1e-9) break;
      const length = Math.min(beats * scale, loopBeats - start);
      slots.push({ degree, seventh, start, beats: length });
      start += length;
    }
  }
  return slots;
}

/** The slot playing at `beat` (wrapped into the loop), or -1 if there are none. */
export function slotAt(slots: readonly Slot[], beat: number, loopBeats: number): number {
  if (slots.length === 0) return -1;
  const b = ((beat % loopBeats) + loopBeats) % loopBeats;
  const i = slots.findIndex((s) => b >= s.start - 1e-9 && b < s.start + s.beats - 1e-9);
  return i === -1 ? slots.length - 1 : i;
}

/**
 * The progression with one slot changed to another chord. The chords become
 * the slots as laid out over the loop, so only that slot changes, and the
 * progression is the player's own from then on.
 */
export function withSlot(progression: Progression, loopBeats: number, index: number, degree: number): Progression {
  const slots = layOut(progression, loopBeats);
  return {
    name: OWN,
    chords: slots.map((s, i) => ({ degree: i === index ? degree : s.degree, seventh: s.seventh, beats: s.beats })),
  };
}

/** The chord's Roman numeral in the key: upper case for major, lower case for minor, ° for diminished. */
export function roman(key: MusicalKey, degree: number): string {
  const numerals = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const steps = chordSteps(key.scale);
  const at = (i: number) => steps[i % 7] + 12 * Math.floor(i / 7);
  const third = at(degree + 2) - at(degree);
  const fifth = at(degree + 4) - at(degree);
  const n = numerals[degree % 7];
  if (third === 4) return n;
  return fifth === 6 ? `${n.toLowerCase()}°` : n.toLowerCase();
}

/** "Am F C G": the chord names of a progression in a key. */
export function chordNames(progression: Pick<Progression, "chords">, key: MusicalKey): string {
  return progression.chords.map((c) => chordFor(key, c.degree, c.seventh).name).join(" ");
}

/** A progression read back from storage, or null when it's missing or broken. */
export function parseProgression(value: unknown): Progression | null {
  if (typeof value !== "object" || value === null) return null;
  const { name, chords } = value as Record<string, unknown>;
  if (!Array.isArray(chords)) return null;
  const clean = chords.flatMap((c) => {
    if (typeof c !== "object" || c === null) return [];
    const { degree, seventh, beats } = c as Record<string, unknown>;
    if (typeof degree !== "number" || !Number.isInteger(degree) || degree < 0 || degree > 6) return [];
    if (typeof beats !== "number" || !Number.isFinite(beats) || beats <= 0 || beats > 64) return [];
    return [{ degree, seventh: seventh === true, beats }];
  });
  if (clean.length === 0 || clean.length > 64) return null;
  return { name: typeof name === "string" ? name.slice(0, 40) : OWN, chords: clean };
}
