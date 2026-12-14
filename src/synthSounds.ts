// The synth sounds an instrument can play, as library.ts holds the samples a
// pad can play: each with its name, the group it shows under in the Sound
// block, what it's for (its color), the octaves it sounds good in, and how
// it's made. They're all made in the browser, so there's nothing to download.

import type { InstrumentId, Patch, SoundRole } from "./instruments";

export type SoundGroup = "bass" | "lead" | "chords" | "guitar" | "mallets";

/** In the order the Sound block shows them. */
export const SOUND_GROUPS: { id: SoundGroup; name: string }[] = [
  { id: "bass", name: "Bass" },
  { id: "lead", name: "Lead" },
  { id: "chords", name: "Chords" },
  { id: "guitar", name: "Guitar" },
  { id: "mallets", name: "Mallets" },
];

interface SoundDefinition {
  name: string;
  group: SoundGroup;
  role: SoundRole;
  /**
   * The lowest C on the piano when the sound is picked, as an octave number
   * (C4 = middle C), and how far the octave can move. The top of the range
   * keeps the highest partial below the Nyquist frequency, also with the
   * phone's two octaves on screen.
   */
  octaves: { start: number; min: number; max: number };
  patch: Patch;
}

/** Saws at full pitch, each this many cents out of tune. */
function saws(detunes: number[], level: number): Patch["oscillators"] {
  return detunes.map((detune) => ({ type: "sawtooth", detune, ratio: 1, level }));
}

// Within a group, in the order the Sound block lists them. The first ten are
// the sounds the instruments play at first, under the same ids.
const DEFINITIONS = {
  // A plucky, round bass: saw and square, with a filter that closes after the attack.
  bass: {
    name: "Bass",
    group: "bass",
    role: "bass",
    octaves: { start: 2, min: 1, max: 3 },
    patch: {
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
  },
  // A deep sub bass: a sine, with an octave above so small speakers still give a hint of it.
  sub: {
    name: "Sub bass",
    group: "bass",
    role: "bass",
    octaves: { start: 1, min: 1, max: 2 },
    patch: {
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
  },
  // A squelchy acid bass: one saw through a resonant filter that sweeps down on every note.
  acid: {
    name: "Acid bass",
    group: "bass",
    role: "bass",
    octaves: { start: 2, min: 1, max: 3 },
    patch: {
      oscillators: [{ type: "sawtooth", detune: 0, ratio: 1, level: 0.9 }],
      filter: { from: 3200, to: 260, time: 0.2, q: 14 },
      attack: 0.003,
      decay: 0.25,
      sustain: 0.6,
      release: 0.08,
      level: 0.25,
    },
  },
  // A deep 808 bass: a sine that drops into the note with a thump, a little driven so small speakers still give a hint of it.
  "bass-808": {
    name: "808 bass",
    group: "bass",
    role: "bass",
    octaves: { start: 1, min: 1, max: 2 },
    patch: {
      oscillators: [{ type: "sine", detune: 0, ratio: 1, level: 1 }],
      pitchDrop: { semitones: 12, time: 0.07 },
      distortion: 0.25,
      filter: { from: 2400, to: 1400, time: 0.2, q: 0.5 },
      attack: 0.002,
      decay: 2.5,
      sustain: 0.3,
      release: 0.25,
      level: 0.62,
    },
  },
  // A Reese bass: two saws a little out of tune with each other, so the low end slowly churns; for breakbeat and drum & bass.
  reese: {
    name: "Reese bass",
    group: "bass",
    role: "bass",
    octaves: { start: 1, min: 1, max: 3 },
    patch: {
      oscillators: [
        { type: "sawtooth", detune: -16, ratio: 1, level: 0.5 },
        { type: "sawtooth", detune: 16, ratio: 1, level: 0.5 },
        { type: "sine", detune: 0, ratio: 1, level: 0.3 },
      ],
      filter: { from: 1100, to: 800, time: 0.3, q: 2 },
      attack: 0.005,
      decay: 0.4,
      sustain: 0.9,
      release: 0.15,
      level: 0.32,
    },
  },
  // A bright lead: two saws detuned against each other for a wide, singing sound.
  lead: {
    name: "Lead",
    group: "lead",
    role: "lead",
    octaves: { start: 4, min: 3, max: 6 },
    patch: {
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
  },
  // A short pluck: the filter snaps shut and the note dies away, even while held.
  pluck: {
    name: "Pluck",
    group: "lead",
    role: "lead",
    octaves: { start: 4, min: 3, max: 6 },
    patch: {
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
  },
  // A supersaw: seven saws spread out of tune, for a huge, wide trance or house lead.
  supersaw: {
    name: "Supersaw",
    group: "lead",
    role: "lead",
    octaves: { start: 4, min: 3, max: 6 },
    patch: {
      oscillators: saws([-26, -15, -7, 0, 7, 15, 26], 0.2),
      filter: { from: 8000, to: 5000, time: 0.4, q: 0.7 },
      attack: 0.008,
      decay: 0.4,
      sustain: 0.8,
      release: 0.35,
      level: 0.38,
    },
  },
  // A melodica: a reedy square and saw with a breath of air and a slight wobble; for dub and reggae melodies.
  melodica: {
    name: "Melodica",
    group: "lead",
    role: "lead",
    octaves: { start: 4, min: 3, max: 5 },
    patch: {
      oscillators: [
        { type: "square", detune: 0, ratio: 1, level: 0.45 },
        { type: "sawtooth", detune: 3, ratio: 1, level: 0.3 },
      ],
      noise: { level: 0.08 },
      filter: { from: 2000, to: 3000, time: 0.15, q: 1.2 },
      attack: 0.03,
      decay: 0.2,
      sustain: 0.9,
      release: 0.08,
      level: 0.3,
      vibrato: { rate: 5.5, depth: 6, delay: 0.3 },
    },
  },
  // A soft electric piano: a round sine with a short, bright "tine" on top, dying away while held.
  epiano: {
    name: "E-piano",
    group: "chords",
    role: "keys",
    octaves: { start: 4, min: 2, max: 5 },
    patch: {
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
  },
  // A drawbar organ: sines at the octaves and the fifth, full volume while held, with a gentle vibrato.
  organ: {
    name: "Organ",
    group: "chords",
    role: "keys",
    octaves: { start: 4, min: 2, max: 5 },
    patch: {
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
  },
  // A warm pad: three detuned saws that swell in slowly while the filter opens.
  pad: {
    name: "Pad",
    group: "chords",
    role: "keys",
    octaves: { start: 3, min: 2, max: 5 },
    patch: {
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
  },
  // A string section: two saws, a soft bow-like attack and a vibrato that comes in after a moment.
  strings: {
    name: "Strings",
    group: "chords",
    role: "keys",
    octaves: { start: 4, min: 2, max: 5 },
    patch: {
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
  },
  // A brass section: saws whose filter opens with a "bwah" on every note, and a vibrato that comes in late.
  brass: {
    name: "Brass",
    group: "chords",
    role: "keys",
    octaves: { start: 3, min: 2, max: 5 },
    patch: {
      oscillators: [
        { type: "sawtooth", detune: -6, ratio: 1, level: 0.5 },
        { type: "sawtooth", detune: 6, ratio: 1, level: 0.5 },
      ],
      filter: { from: 500, to: 2600, time: 0.12, q: 1.5 },
      attack: 0.04,
      decay: 0.5,
      sustain: 0.8,
      release: 0.15,
      level: 0.3,
      vibrato: { rate: 5, depth: 6, delay: 0.4 },
    },
  },
  // A clean electric guitar: a plucked string that rings on and dies away, also while held.
  "guitar-clean": {
    name: "Clean guitar",
    group: "guitar",
    role: "keys",
    octaves: { start: 3, min: 2, max: 4 },
    patch: {
      oscillators: [],
      string: { level: 1, decay: 3.5, brightness: 0.6 },
      filter: { from: 5000, to: 3200, time: 0.4, q: 0.7 },
      attack: 0.002,
      decay: 2,
      sustain: 1,
      release: 0.3,
      level: 0.7,
    },
  },
  // A muted guitar: the hand rests on the strings, so each pluck is a short, dull chop; the reggae skank.
  "guitar-muted": {
    name: "Muted guitar",
    group: "guitar",
    role: "keys",
    octaves: { start: 3, min: 2, max: 4 },
    patch: {
      oscillators: [],
      string: { level: 1, decay: 0.3, brightness: 0.35 },
      noise: { level: 0.15, decay: 0.01 },
      filter: { from: 3000, to: 1800, time: 0.1, q: 0.8 },
      attack: 0.002,
      decay: 0.3,
      sustain: 1,
      release: 0.05,
      level: 0.6,
    },
  },
  // An overdriven guitar: a bright string driven hard into distortion, through a speaker-like filter; it sings on while held.
  "guitar-overdrive": {
    name: "Overdrive guitar",
    group: "guitar",
    role: "lead",
    octaves: { start: 3, min: 2, max: 4 },
    patch: {
      oscillators: [],
      string: { level: 1, decay: 6, brightness: 0.75 },
      distortion: 0.5,
      filter: { from: 3500, to: 3000, time: 0.2, q: 1 },
      attack: 0.002,
      decay: 1,
      sustain: 1,
      release: 0.2,
      level: 0.28,
    },
  },
  // Bells: sines at a bell's out-of-tune partials; the high ones die away first.
  bells: {
    name: "Bells",
    group: "mallets",
    role: "lead",
    octaves: { start: 5, min: 3, max: 5 },
    patch: {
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
  },
  // A marimba: a soft mallet on a wooden bar, whose overtones (two octaves up and more) die away fast.
  marimba: {
    name: "Marimba",
    group: "mallets",
    role: "lead",
    octaves: { start: 4, min: 3, max: 5 },
    patch: {
      oscillators: [
        { type: "sine", detune: 0, ratio: 1, level: 0.9 },
        { type: "sine", detune: 0, ratio: 4, level: 0.3, decay: 0.2 },
        { type: "sine", detune: 0, ratio: 9.9, level: 0.1, decay: 0.05 },
      ],
      noise: { level: 0.12, decay: 0.012 },
      filter: { from: 9000, to: 9000, time: 0.1, q: 0.5 },
      attack: 0.002,
      decay: 1,
      sustain: 0,
      release: 0.3,
      level: 0.45,
    },
  },
  // A kalimba: a thumb-plucked metal tine, round and soft, with a quick, slightly out-of-tune "ting" at the start.
  kalimba: {
    name: "Kalimba",
    group: "mallets",
    role: "lead",
    octaves: { start: 4, min: 3, max: 5 },
    patch: {
      oscillators: [{ type: "sine", detune: 0, ratio: 5.9, level: 0.2, decay: 0.08 }],
      string: { level: 0.9, decay: 1.8, brightness: 0.15 },
      filter: { from: 7000, to: 7000, time: 0.1, q: 0.5 },
      attack: 0.002,
      decay: 1.5,
      sustain: 1,
      release: 0.4,
      level: 0.8,
    },
  },
} satisfies Record<string, SoundDefinition>;

export type SynthSoundId = keyof typeof DEFINITIONS;

export interface SynthSound extends SoundDefinition {
  id: SynthSoundId;
}

/** Every sound, by id. */
export const SYNTH_SOUNDS = Object.fromEntries(
  Object.entries(DEFINITIONS).map(([id, definition]) => [id, { id, ...definition }]),
) as Record<SynthSoundId, SynthSound>;

/** Every sound, in the order the Sound block lists them within a group. */
export const SYNTH_SOUND_LIST: SynthSound[] = Object.values(SYNTH_SOUNDS);

export function isSynthSound(id: unknown): id is SynthSoundId {
  return typeof id === "string" && Object.hasOwn(DEFINITIONS, id);
}

/** The sound an instrument plays at first, and again after Reset: the one it's named after. */
export function madeSound(instrument: InstrumentId): SynthSoundId {
  return instrument;
}

/**
 * The piano's octave after switching to `sound`: it stays where it was if
 * the sound goes there, otherwise it moves to where the sound starts.
 */
export function fitOctave(octave: number, sound: SynthSoundId): number {
  const { start, min, max } = SYNTH_SOUNDS[sound].octaves;
  return octave >= min && octave <= max ? octave : start;
}
