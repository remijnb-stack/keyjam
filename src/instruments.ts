// The synth sounds you play in piano mode, and the notes on the piano.
// Notes are MIDI numbers: 60 is middle C (C4), one step is a semitone.

export type SynthSound = "bass" | "lead";

export const SYNTH_SOUNDS: { id: SynthSound; name: string }[] = [
  { id: "bass", name: "Bass" },
  { id: "lead", name: "Lead" },
];

export const SYNTH_SOUND_IDS = new Set<string>(SYNTH_SOUNDS.map((s) => s.id));

/** The lowest C on the piano for each sound, as an octave number (C4 = middle C), and its range. */
export const OCTAVES: Record<SynthSound, { start: number; min: number; max: number }> = {
  bass: { start: 2, min: 1, max: 3 },
  lead: { start: 4, min: 3, max: 6 },
};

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

/** How a synth sound is made: a few oscillators through a low-pass filter and a volume envelope. */
export interface Patch {
  oscillators: { type: OscillatorType; /** cents */ detune: number; /** octaves up or down */ octave: number; level: number }[];
  /** Filter cutoff in Hz: starts at `from` and moves to `to` in about `time` seconds. */
  filter: { from: number; to: number; time: number; q: number };
  /** Envelope times in seconds; sustain is a share of full volume. */
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  level: number;
}

export const PATCHES: Record<SynthSound, Patch> = {
  // A plucky, round bass: saw and square, with a filter that closes after the attack.
  bass: {
    oscillators: [
      { type: "sawtooth", detune: 0, octave: 0, level: 0.6 },
      { type: "square", detune: 0, octave: 0, level: 0.35 },
    ],
    filter: { from: 2200, to: 450, time: 0.25, q: 4 },
    attack: 0.003,
    decay: 0.3,
    sustain: 0.55,
    release: 0.1,
    level: 0.4,
  },
  // A bright lead: two saws detuned against each other for a wide, singing sound.
  lead: {
    oscillators: [
      { type: "sawtooth", detune: -8, octave: 0, level: 0.5 },
      { type: "sawtooth", detune: 8, octave: 0, level: 0.5 },
    ],
    filter: { from: 6000, to: 2400, time: 0.3, q: 1 },
    attack: 0.006,
    decay: 0.25,
    sustain: 0.65,
    release: 0.2,
    level: 0.34,
  },
};
