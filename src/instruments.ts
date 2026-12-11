// The synth sounds you play in piano mode, and the notes on the piano.
// Notes are MIDI numbers: 60 is middle C (C4), one step is a semitone.

export type SynthSound = "bass" | "lead" | "epiano" | "organ" | "pad" | "strings" | "pluck" | "bells" | "sub" | "acid";

/** What a sound is for; it picks the sound's color on screen. */
export type SoundRole = "bass" | "keys" | "lead";

/** In menu order; keys 1–9 and 0 pick them in this order in piano mode. */
export const SYNTH_SOUNDS: { id: SynthSound; name: string; role: SoundRole }[] = [
  { id: "bass", name: "Bass", role: "bass" },
  { id: "lead", name: "Lead", role: "lead" },
  { id: "epiano", name: "E-piano", role: "keys" },
  { id: "organ", name: "Organ", role: "keys" },
  { id: "pad", name: "Pad", role: "keys" },
  { id: "strings", name: "Strings", role: "keys" },
  { id: "pluck", name: "Pluck", role: "lead" },
  { id: "bells", name: "Bells", role: "lead" },
  { id: "sub", name: "Sub bass", role: "bass" },
  { id: "acid", name: "Acid bass", role: "bass" },
];

export const SYNTH_SOUND_IDS = new Set<string>(SYNTH_SOUNDS.map((s) => s.id));

const ROLE_BY_SOUND = new Map(SYNTH_SOUNDS.map((s) => [s.id, s.role]));

export function soundRole(sound: SynthSound): SoundRole {
  return ROLE_BY_SOUND.get(sound) ?? "lead";
}

/**
 * The lowest C on the piano for each sound, as an octave number (C4 = middle C), and its range.
 * The top of the range keeps the highest partial of every sound below the
 * Nyquist frequency, also with the phone's two octaves on screen.
 */
export const OCTAVES: Record<SynthSound, { start: number; min: number; max: number }> = {
  bass: { start: 2, min: 1, max: 3 },
  lead: { start: 4, min: 3, max: 6 },
  epiano: { start: 4, min: 2, max: 5 },
  organ: { start: 4, min: 2, max: 5 },
  pad: { start: 3, min: 2, max: 5 },
  strings: { start: 4, min: 2, max: 5 },
  pluck: { start: 4, min: 3, max: 6 },
  bells: { start: 5, min: 3, max: 5 },
  sub: { start: 1, min: 1, max: 2 },
  acid: { start: 2, min: 1, max: 3 },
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

export const PATCHES: Record<SynthSound, Patch> = {
  // A plucky, round bass: saw and square, with a filter that closes after the attack.
  bass: {
    oscillators: [
      { type: "sawtooth", detune: 0, ratio: 1, level: 0.6 },
      { type: "square", detune: 0, ratio: 1, level: 0.35 },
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
      { type: "sawtooth", detune: -8, ratio: 1, level: 0.5 },
      { type: "sawtooth", detune: 8, ratio: 1, level: 0.5 },
    ],
    filter: { from: 6000, to: 2400, time: 0.3, q: 1 },
    attack: 0.006,
    decay: 0.25,
    sustain: 0.65,
    release: 0.2,
    level: 0.34,
  },
  // A soft electric piano: a round sine with a short, bright "tine" on top, dying away while held.
  epiano: {
    oscillators: [
      { type: "sine", detune: 0, ratio: 1, level: 0.8 },
      { type: "sine", detune: 0, ratio: 2, level: 0.3, decay: 0.8 },
      { type: "triangle", detune: 0, ratio: 4, level: 0.12, decay: 0.12 },
    ],
    filter: { from: 5000, to: 2500, time: 0.5, q: 0.5 },
    attack: 0.003,
    decay: 1.8,
    sustain: 0.15,
    release: 0.35,
    level: 0.36,
  },
  // A drawbar organ: sines at the octaves and the fifth, full volume while held, with a gentle vibrato.
  organ: {
    oscillators: [
      { type: "sine", detune: 0, ratio: 0.5, level: 0.35 },
      { type: "sine", detune: 0, ratio: 1, level: 0.6 },
      { type: "sine", detune: 0, ratio: 2, level: 0.4 },
      { type: "sine", detune: 0, ratio: 3, level: 0.2 },
      { type: "sine", detune: 0, ratio: 4, level: 0.25 },
    ],
    filter: { from: 7000, to: 7000, time: 0.1, q: 0.5 },
    attack: 0.008,
    decay: 0.1,
    sustain: 1,
    release: 0.06,
    level: 0.17,
    vibrato: { rate: 6.2, depth: 8, delay: 0 },
  },
  // A warm pad: three detuned saws that swell in slowly while the filter opens.
  pad: {
    oscillators: [
      { type: "sawtooth", detune: -14, ratio: 1, level: 0.35 },
      { type: "sawtooth", detune: 0, ratio: 1, level: 0.35 },
      { type: "sawtooth", detune: 14, ratio: 1, level: 0.35 },
    ],
    filter: { from: 500, to: 2200, time: 1.2, q: 2 },
    attack: 0.5,
    decay: 1,
    sustain: 0.85,
    release: 1.2,
    level: 0.33,
  },
  // A string section: two saws, a soft bow-like attack and a vibrato that comes in after a moment.
  strings: {
    oscillators: [
      { type: "sawtooth", detune: -10, ratio: 1, level: 0.5 },
      { type: "sawtooth", detune: 10, ratio: 1, level: 0.5 },
    ],
    filter: { from: 2500, to: 3200, time: 0.6, q: 0.7 },
    attack: 0.18,
    decay: 0.5,
    sustain: 0.9,
    release: 0.45,
    level: 0.28,
    vibrato: { rate: 5.5, depth: 12, delay: 0.35 },
  },
  // A short pluck: the filter snaps shut and the note dies away, even while held.
  pluck: {
    oscillators: [
      { type: "sawtooth", detune: 0, ratio: 1, level: 0.6 },
      { type: "square", detune: 5, ratio: 1, level: 0.3 },
    ],
    filter: { from: 4500, to: 250, time: 0.18, q: 3 },
    attack: 0.002,
    decay: 0.35,
    sustain: 0,
    release: 0.12,
    level: 0.45,
  },
  // Bells: sines at a bell's out-of-tune partials; the high ones die away first.
  bells: {
    oscillators: [
      { type: "sine", detune: 0, ratio: 1, level: 0.6 },
      { type: "sine", detune: 0, ratio: 2.76, level: 0.3, decay: 0.9 },
      { type: "sine", detune: 0, ratio: 5.4, level: 0.18, decay: 0.35 },
      { type: "sine", detune: 0, ratio: 8.93, level: 0.1, decay: 0.15 },
    ],
    filter: { from: 12000, to: 12000, time: 0.1, q: 0.5 },
    attack: 0.002,
    decay: 2.2,
    sustain: 0,
    release: 1,
    level: 0.38,
  },
  // A deep sub bass: a sine, with an octave above so small speakers still give a hint of it.
  sub: {
    oscillators: [
      { type: "sine", detune: 0, ratio: 1, level: 0.9 },
      { type: "triangle", detune: 0, ratio: 2, level: 0.25 },
    ],
    filter: { from: 1200, to: 600, time: 0.1, q: 0.7 },
    attack: 0.004,
    decay: 0.4,
    sustain: 0.85,
    release: 0.12,
    level: 0.5,
  },
  // A squelchy acid bass: one saw through a resonant filter that sweeps down on every note.
  acid: {
    oscillators: [{ type: "sawtooth", detune: 0, ratio: 1, level: 0.9 }],
    filter: { from: 3200, to: 260, time: 0.2, q: 14 },
    attack: 0.003,
    decay: 0.25,
    sustain: 0.6,
    release: 0.08,
    level: 0.25,
  },
};
