// The ten instruments you play in piano mode, the notes on the piano, and how
// a synth sound is made (a Patch). Notes are MIDI numbers: 60 is middle C
// (C4), one step is a semitone. Which sound each instrument plays is up to
// the player, as a pad's sample is: see synthSounds.ts for the sounds.

/** The instruments on keys 1–9 and 0, named after the sound each plays at first. */
export type InstrumentId = "bass" | "lead" | "epiano" | "organ" | "pad" | "strings" | "pluck" | "bells" | "sub" | "acid";

/** In menu order; keys 1–9 and 0 pick them in this order in piano mode. */
export const INSTRUMENT_IDS: InstrumentId[] = ["bass", "lead", "epiano", "organ", "pad", "strings", "pluck", "bells", "sub", "acid"];

export const INSTRUMENT_ID_SET = new Set<string>(INSTRUMENT_IDS);

/** What a sound is for; it picks the sound's color on screen. */
export type SoundRole = "bass" | "keys" | "lead";

export const MIN_NOTE = 12; // C0
export const MAX_NOTE = 108; // C8

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** MIDI note of the C in an octave: C4 is 60. */
export function cOf(octave: number): number {
  return 12 * (octave + 1);
}

/** "C4", "F♯3", ... */
export function noteName(note: number): string {
  return `${NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}

/** Black keys: C♯, D♯, F♯, G♯, A♯. */
export function isBlack(note: number): boolean {
  return [1, 3, 6, 8, 10].includes(note % 12);
}

export function frequency(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/**
 * How a synth sound is made: oscillators, a plucked string and noise, mixed,
 * optionally driven into distortion, then through a low-pass filter (which
 * can wobble) and a volume envelope (which can have a tremolo).
 */
export interface Patch {
  oscillators: {
    type: OscillatorType;
    /** cents */
    detune: number;
    /** Frequency as a multiple of the note's: 2 is an octave up, 0.5 an octave down. */
    ratio: number;
    level: number;
    /** If set, this oscillator fades out in about this many seconds (a bright attack, a bell's partials). */
    decay?: number;
  }[];
  /**
   * A plucked string, worked out in the browser (see audio/string.ts): it
   * rings for about `decay` seconds, also while held, as a real string does.
   * `brightness` 0..1 is how sharp the pluck is: a thumb at 0, a pick at 1.
   */
  string?: { level: number; decay: number; brightness: number };
  /** White noise mixed in: breath, or the click of a mallet. Fades out in about `decay` seconds if set. */
  noise?: { level: number; decay?: number };
  /**
   * Distortion built into the sound, 0..1, before the filter (as an amp in
   * front of a speaker): the same curve as the player's Drive, which comes
   * after the filter and adds to it.
   */
  distortion?: number;
  /** The pitch starts `semitones` higher and falls to the note in about `time` seconds: an 808's thump. */
  pitchDrop?: { semitones: number; time: number };
  /** Filter cutoff in Hz: starts at `from` and moves to `to` in about `time` seconds. */
  filter: { from: number; to: number; time: number; q: number };
  /** Envelope times in seconds; sustain is a share of full volume. */
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  level: number;
  /** Wobbles the pitch by `depth` cents, `rate` times a second, fading in over `delay` seconds. */
  vibrato?: { rate: number; depth: number; delay: number };
  /** Moves the filter cutoff `depth` octaves up and down from where it is, `rate` times a second: a wobble or a slow sweep. */
  wobble?: { rate: number; depth: number };
  /** Moves the volume up and down, `rate` times a second; at `depth` 1 it dips to silence, at 0 it stays still. */
  tremolo?: { rate: number; depth: number };
  /** Effects the player added, 0..1: saturation, and how much goes to the reverb and the delay. None when left out. */
  drive?: number;
  reverb?: number;
  delay?: number;
}

/**
 * The volume envelope, as a share of the peak, `elapsed` seconds after the
 * note started and while it is held: a straight attack, then a fall towards
 * the sustain level (as Web Audio's setTargetAtTime, with decay / 3 as its
 * time constant).
 */
export function envelopeAt(patch: Patch, elapsed: number): number {
  if (elapsed <= 0) return 0;
  if (elapsed < patch.attack) return elapsed / patch.attack;
  return patch.sustain + (1 - patch.sustain) * Math.exp(-(elapsed - patch.attack) / (patch.decay / 3));
}

/**
 * The tremolo as a gain that a sine moves: it sits at `base` and swings
 * `swing` up and down, so the volume goes between 1 - depth and 1.
 */
export function tremoloGain(depth: number): { base: number; swing: number } {
  return { base: 1 - depth / 2, swing: depth / 2 };
}
