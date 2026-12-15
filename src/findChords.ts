// Finding chords for a riff (v3.5c). Per bar, or per half bar where the riff
// clearly changes there, the chord of the key whose notes fit the riff best.
// Long notes and notes on the beat count more. The key itself is not guessed:
// the chords come from the block's key, like everywhere in chord help.

import { chordSteps } from "./chords";
import { OWN, type Progression, type ProgressionChord } from "./progressions";
import type { MusicalKey } from "./settings";

/** A note of the riff: its MIDI number, where it starts and how long it is, in beats. */
export interface RiffNote {
  note: number;
  beat: number;
  length: number;
  velocity: number;
}

const BEATS_PER_BAR = 4;
/** A half-bar split must fit this much better than one chord for the bar. */
const SPLIT_GAIN = 1.25;
/** Notes outside the chord count against it, this much. */
const OUTSIDE_WEIGHT = 0.4;
/** Small nudges toward the chords most songs lean on (I, IV, V, vi), to break near-ties. */
const PRIOR = [0.06, 0, 0, 0.03, 0.04, 0.02, -0.04];

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** How much each pitch class sounds in the window [from, to): length heard there, more for notes that start on a beat. */
export function pitchWeights(notes: readonly RiffNote[], from: number, to: number, loopBeats: number): number[] {
  const weights = new Array<number>(12).fill(0);
  for (const n of notes) {
    // A note running past the loop end goes on at the start.
    for (const shift of [0, -loopBeats]) {
      const start = n.beat + shift;
      const overlap = Math.min(to, start + n.length) - Math.max(from, start);
      if (overlap <= 0) continue;
      const onset = start >= from && start < to;
      const onBeat = onset && Math.abs(start - Math.round(start)) < 1e-6;
      const downbeat = onBeat && Math.round(start) % BEATS_PER_BAR === 0;
      const accent = 1 + (onBeat ? 0.5 : 0) + (downbeat ? 0.5 : 0);
      weights[mod12(n.note)] += overlap * accent * Math.max(0.1, n.velocity);
    }
  }
  return weights;
}

/** The pitch classes of the triad on `degree` of `key`: root, third, fifth. */
function triad(key: MusicalKey, degree: number): number[] {
  const steps = chordSteps(key.scale);
  return [0, 2, 4].map((i) => mod12(key.root + steps[(degree + i) % 7]));
}

/** How well the triad on `degree` fits pitch weights: its notes count (the root most), the rest counts against it. */
export function fit(weights: readonly number[], key: MusicalKey, degree: number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  const [root, third, fifth] = triad(key, degree);
  const inside = 1.2 * weights[root] + weights[third] + weights[fifth];
  const outside = total - weights[root] - weights[third] - weights[fifth];
  return (inside - OUTSIDE_WEIGHT * outside) / total + PRIOR[degree];
}

/** The best chord for some pitch weights, with its score; null when nothing sounds. */
function best(weights: readonly number[], key: MusicalKey): { degree: number; score: number } | null {
  if (weights.every((w) => w === 0)) return null;
  let top = { degree: 0, score: -Infinity };
  for (let degree = 0; degree < 7; degree++) {
    const score = fit(weights, key, degree);
    if (score > top.score) top = { degree, score };
  }
  return top;
}

/**
 * Chords for a riff over a loop of `loopBeats`, from the key's own chords:
 * one per bar, or two where the halves clearly want different chords. A bar
 * without notes keeps the chord before it (the first: I). Null when the riff
 * has no notes at all.
 */
export function findChords(notes: readonly RiffNote[], key: MusicalKey, loopBeats: number): Progression | null {
  if (notes.length === 0) return null;
  const chords: ProgressionChord[] = [];
  let last = 0;
  const add = (degree: number, beats: number) => {
    chords.push({ degree, seventh: false, beats });
    last = degree;
  };
  for (let bar = 0; bar * BEATS_PER_BAR < loopBeats; bar++) {
    const from = bar * BEATS_PER_BAR;
    const beats = Math.min(BEATS_PER_BAR, loopBeats - from);
    const whole = best(pitchWeights(notes, from, from + beats, loopBeats), key);
    if (!whole) {
      add(last, beats);
      continue;
    }
    const half = beats / 2;
    const a = best(pitchWeights(notes, from, from + half, loopBeats), key);
    const b = best(pitchWeights(notes, from + half, from + beats, loopBeats), key);
    const split = a && b && a.degree !== b.degree && (a.score + b.score) / 2 > whole.score * SPLIT_GAIN;
    if (split) {
      add(a.degree, half);
      add(b.degree, half);
    } else {
      add(whole.degree, beats);
    }
  }
  return { name: OWN, chords };
}
