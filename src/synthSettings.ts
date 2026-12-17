// How the player has set up each instrument in piano mode: the sound it
// plays, and its Tone, Attack, Release, Volume, Drive, Reverb and Delay.
// Pure, so the mapping from settings to a synth patch can be tested. Like a
// pad's sound, the settings belong to the instrument; a layer keeps a copy of
// them for the notes it holds (LayerSounds), so recorded notes keep their sound.

import { INSTRUMENT_IDS, type InstrumentId, type Patch, type SoundRole } from "./instruments";
import { isSynthSound, madeSound, SYNTH_SOUNDS, type SynthSoundId } from "./synthSounds";

export interface SynthSettings {
  /** The sound the instrument plays. */
  sound: SynthSoundId;
  /** Brightness, 0..1. 0.5 is the sound as made; each end moves its filter two octaves. */
  tone: number;
  /** Seconds to reach full volume. */
  attack: number;
  /** Seconds it rings on after the key is let go. */
  release: number;
  /** 0..1; 0.8 is the sound as made, so there is a little room to go louder. */
  volume: number;
  /** Saturation, 0..1, on top of the sound; 0 is the sound as made. */
  drive: number;
  /** How much goes to the shared reverb, 0..1. */
  reverb: number;
  /** How much goes to the shared delay (echoes on the beat), 0..1. */
  delay: number;
}

/** Every instrument's settings, by instrument. */
export type Instruments = Record<InstrumentId, SynthSettings>;

/**
 * The sounds a layer plays, by instrument, as they were when its notes went
 * in: changing an instrument afterwards leaves them as they are.
 */
export type LayerSounds = Partial<Instruments>;

/**
 * A layer's sounds for the instruments its notes use: the ones it has, and
 * `now` (the instrument's sound at this moment) for any it doesn't have yet.
 * Sounds of instruments it no longer uses are left out.
 */
export function layerSounds(
  sounds: LayerSounds | undefined,
  notes: readonly { sound: InstrumentId }[],
  now: (id: InstrumentId) => SynthSettings,
): LayerSounds {
  const kept: LayerSounds = {};
  for (const { sound } of notes) kept[sound] ??= { ...(sounds?.[sound] ?? now(sound)) };
  return kept;
}

export const ATTACK_RANGE = { min: 0.002, max: 2 };
export const RELEASE_RANGE = { min: 0.02, max: 4 };
export const DESIGNED_VOLUME = 0.8;
/** Tone moves the filter this many octaves either way. */
const TONE_OCTAVES = 2;
/** The filter stays inside what we can hear. */
const CUTOFF = { min: 30, max: 20_000 };

/** A sound as it was made, without effects. */
export function defaultSynthSettings(sound: SynthSoundId): SynthSettings {
  const { patch } = SYNTH_SOUNDS[sound];
  return { sound, tone: 0.5, attack: patch.attack, release: patch.release, volume: DESIGNED_VOLUME, drive: 0, reverb: 0, delay: 0 };
}

/** Every instrument playing the sound it's named after, as made. */
export const DEFAULT_INSTRUMENTS = Object.fromEntries(
  INSTRUMENT_IDS.map((id) => [id, defaultSynthSettings(madeSound(id))]),
) as Instruments;

export function copyInstruments(instruments: Instruments): Instruments {
  return Object.fromEntries(Object.entries(instruments).map(([id, s]) => [id, { ...s }])) as Instruments;
}

/**
 * Switches an instrument to another sound. Tone, Volume and the effects
 * stay, as they are relative to how a sound was made; Attack and Release are
 * times, so they come from the new sound (a pad's slow swell would smear a
 * marimba).
 */
export function withSound(settings: SynthSettings, sound: SynthSoundId): SynthSettings {
  const made = defaultSynthSettings(sound);
  return { ...settings, sound, attack: made.attack, release: made.release };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const valid = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

/**
 * Keeps settings within their ranges. A sound that doesn't exist becomes the
 * one the instrument is named after; anything that isn't a number falls back
 * to the sound as made.
 */
export function cleanSynthSettings(instrument: InstrumentId, settings: SynthSettings): SynthSettings {
  const sound = isSynthSound(settings.sound) ? settings.sound : madeSound(instrument);
  const made = defaultSynthSettings(sound);
  return {
    sound,
    tone: clamp(valid(settings.tone, made.tone), 0, 1),
    attack: clamp(valid(settings.attack, made.attack), ATTACK_RANGE.min, ATTACK_RANGE.max),
    release: clamp(valid(settings.release, made.release), RELEASE_RANGE.min, RELEASE_RANGE.max),
    volume: clamp(valid(settings.volume, made.volume), 0, 1),
    drive: clamp(valid(settings.drive, made.drive), 0, 1),
    reverb: clamp(valid(settings.reverb, made.reverb), 0, 1),
    delay: clamp(valid(settings.delay, made.delay), 0, 1),
  };
}

/** How much Tone moves the filter: ¼ at 0, unchanged at 0.5, 4× at 1. */
export function toneFactor(tone: number): number {
  return 2 ** (TONE_OCTAVES * (2 * tone - 1));
}

/** A patch with the player's settings applied. */
export function shapePatch(patch: Patch, settings: Omit<SynthSettings, "sound">): Patch {
  const factor = toneFactor(settings.tone);
  const cutoff = (hz: number) => clamp(hz * factor, CUTOFF.min, CUTOFF.max);
  return {
    ...patch,
    filter: { ...patch.filter, from: cutoff(patch.filter.from), to: cutoff(patch.filter.to) },
    attack: settings.attack,
    release: settings.release,
    level: patch.level * (settings.volume / DESIGNED_VOLUME),
    // Left out at 0, so an instrument as made is exactly its patch.
    ...(settings.drive > 0 && { drive: settings.drive }),
    ...(settings.reverb > 0 && { reverb: settings.reverb }),
    ...(settings.delay > 0 && { delay: settings.delay }),
  };
}

/** What each instrument's sound is for, to color its notes. */
export function instrumentRoles(instruments: Instruments): Record<InstrumentId, SoundRole> {
  return Object.fromEntries(INSTRUMENT_IDS.map((id) => [id, SYNTH_SOUNDS[instruments[id].sound].role])) as Record<InstrumentId, SoundRole>;
}

/** An instrument's sound, as the player set it up. */
export function instrumentPatch(settings: SynthSettings): Patch {
  return shapePatch(SYNTH_SOUNDS[settings.sound].patch, settings);
}

/**
 * For sliders over a range that spans several orders of magnitude (2 ms to
 * 2 s): position 0..1 to a value, evenly in ratio, and back.
 */
export function fromLogPosition(position: number, min: number, max: number): number {
  return min * (max / min) ** clamp(position, 0, 1);
}

export function toLogPosition(value: number, min: number, max: number): number {
  return clamp(Math.log(value / min) / Math.log(max / min), 0, 1);
}
