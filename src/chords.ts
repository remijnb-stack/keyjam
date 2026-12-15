// Chord help: in chord mode the white piano keys play whole chords of the
// chosen key instead of single notes. `A S D F G H J` are the degrees I to
// vii, `K L ;` are I ii iii an octave up. Every chord sits within one octave
// (inversions where needed), so moving from chord to chord stays smooth.

import { ROOTS, SCALE_BY_ID, type ScaleId } from "./scales";
import type { MusicalKey } from "./settings";

/** The white keys on screen (semitones above the lowest C), in order: degree 0 is I, 7 is I an octave up. */
export const CHORD_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];

/** A chord to play: its name and its notes, in semitones above the lowest C on screen. */
export interface Chord {
  name: string;
  notes: number[];
}

/** The seven-note scale chords are built from. A pentatonic scale borrows the full scale it comes from. */
export function chordSteps(scale: ScaleId): number[] {
  const source = scale === "minor-pentatonic" ? "minor" : scale;
  return SCALE_BY_ID.get(source)!.steps;
}

/** The degree a white key plays (0 = I … 9 = iii up), or null for a black key or one outside the piano. */
export function degreeAt(offset: number): number | null {
  const degree = CHORD_OFFSETS.indexOf(offset);
  return degree === -1 ? null : degree;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** What a chord is called after its root (C, F♯ …), from the semitones from its root to its other notes. */
function chordName(root: number, third: number, fifth: number, seventh: number | null): string {
  const triad = third === 3 && fifth === 6 ? "dim" : third === 3 ? "m" : fifth === 8 ? "aug" : "";
  let suffix = triad;
  if (seventh !== null) {
    if (triad === "dim") suffix = seventh === 9 ? "dim7" : "m7♭5";
    else if (triad === "m") suffix = seventh === 11 ? "m(maj7)" : "m7";
    else suffix = seventh === 11 ? "maj7" : "7";
  }
  return ROOTS[root] + suffix;
}

/**
 * The chord on `degree` (0 = I … 6 = vii, 7–9 the first three an octave up)
 * of `key`: three notes, or four for a seventh chord. Notes are folded into
 * the octave from the lowest C on screen, the upper degrees one octave higher.
 */
export function chordFor(key: MusicalKey, degree: number, seventh = false): Chord {
  const steps = chordSteps(key.scale);
  const stepAt = (i: number) => key.root + steps[i % 7] + 12 * Math.floor(i / 7);
  const base = degree % 7;
  const tones = [0, 2, 4, ...(seventh ? [6] : [])].map((i) => stepAt(base + i));
  const [, third, fifth, sev] = tones.map((t) => t - tones[0]);
  const up = degree >= 7 ? 12 : 0;
  return {
    name: chordName(mod12(tones[0]), third, fifth, seventh ? sev : null),
    notes: tones.map((t) => mod12(t) + up).sort((a, b) => a - b),
  };
}
