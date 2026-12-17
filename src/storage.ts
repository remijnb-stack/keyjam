// Saves the kit, the instruments and the last loop in this browser, and reads them back.
// What comes back from storage is checked field by field: anything broken
// or out of range is dropped or replaced by its default, never trusted.

import { parseProgression } from "./progressions";
import { INSTRUMENT_ID_SET, INSTRUMENT_IDS, type InstrumentId, MAX_NOTE, MIN_NOTE } from "./instruments";
import { copyKit, DEFAULT_KIT, type Kit } from "./kit";
import { LOOP_BAR_OPTIONS, MAX_BPM, MIN_BPM, MIN_VELOCITY, BEATS_PER_BAR, type LoopBars, type SavedLoop } from "./looper/looper";
import { cleanSettings, type SoundSettings } from "./sound";
import {
  cleanSynthSettings,
  copyInstruments,
  DEFAULT_INSTRUMENTS,
  defaultSynthSettings,
  type Instruments,
  type LayerSounds,
  type SynthSettings,
} from "./synthSettings";
import { isSynthSound, type SynthSoundId } from "./synthSounds";

const KEY = "keyjam.session.v1";

export interface Session {
  kit: Kit;
  instruments: Instruments;
  loop: SavedLoop | null;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const num = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const velocity = (value: unknown) => Math.min(1, Math.max(MIN_VELOCITY, num(value, 1)));

/** Every pad gets its saved sound if valid, otherwise its default. */
export function parseKit(value: unknown): Kit {
  const kit = copyKit(DEFAULT_KIT);
  if (!isObject(value)) return kit;
  for (const padId of Object.keys(kit)) {
    const saved = value[padId];
    if (!isObject(saved) || typeof saved.sample !== "string") continue;
    const fallback = kit[padId];
    const sound: SoundSettings = {
      sample: saved.sample,
      pitch: num(saved.pitch, fallback.pitch),
      tone: num(saved.tone, fallback.tone),
      length: num(saved.length, fallback.length),
      volume: num(saved.volume, fallback.volume),
      drive: num(saved.drive, fallback.drive),
      reverb: num(saved.reverb, fallback.reverb),
      delay: num(saved.delay, fallback.delay),
    };
    kit[padId] = cleanSettings(sound) ?? fallback;
  }
  return kit;
}

/**
 * Every instrument gets its saved settings, each one checked. Sessions saved
 * before v2e have none, and before v2i no sound: each instrument then plays
 * the sound it's named after.
 */
export function parseInstruments(value: unknown): Instruments {
  const instruments = copyInstruments(DEFAULT_INSTRUMENTS);
  if (!isObject(value)) return instruments;
  for (const id of INSTRUMENT_IDS) {
    const saved = value[id];
    if (isObject(saved)) instruments[id] = parseSynthSettings(id, saved, instruments[id].sound);
  }
  return instruments;
}

/** One instrument's settings, each one checked; `fallback` is the sound when the saved one doesn't exist. */
function parseSynthSettings(id: InstrumentId, saved: Json, fallback: SynthSoundId): SynthSettings {
  const sound = isSynthSound(saved.sound) ? saved.sound : fallback;
  const made = defaultSynthSettings(sound);
  return cleanSynthSettings(id, {
    sound,
    tone: num(saved.tone, made.tone),
    attack: num(saved.attack, made.attack),
    release: num(saved.release, made.release),
    volume: num(saved.volume, made.volume),
    drive: num(saved.drive, made.drive),
    reverb: num(saved.reverb, made.reverb),
    delay: num(saved.delay, made.delay),
  });
}

/**
 * A layer's own sounds, for the instruments its notes use. Layers saved
 * before they kept sounds have none: they get them when the loop is loaded.
 */
function parseLayerSounds(value: unknown, notes: readonly { sound: InstrumentId }[]): LayerSounds | undefined {
  if (!isObject(value)) return undefined;
  const sounds: LayerSounds = {};
  for (const { sound: id } of notes) {
    const saved = value[id];
    if (!sounds[id] && isObject(saved)) sounds[id] = parseSynthSettings(id, saved, DEFAULT_INSTRUMENTS[id].sound);
  }
  return sounds;
}

/** The highest N of layers named "Layer N" (a beat's layers have other names), so new names don't repeat. */
function lastLayerNumber(layers: { name: string }[]): number {
  return Math.max(0, ...layers.map((layer) => Number(/^Layer (\d+)$/.exec(layer.name)?.[1] ?? 0)));
}

export function parseLoop(value: unknown): SavedLoop | null {
  if (!isObject(value) || !Array.isArray(value.layers)) return null;
  const bars = LOOP_BAR_OPTIONS.find((b) => b === value.bars) ?? 2;
  const loopBeats = bars * BEATS_PER_BAR;
  const pads = new Set(Object.keys(DEFAULT_KIT));

  const layers: SavedLoop["layers"] = [];
  for (const layer of value.layers) {
    if (!isObject(layer) || !Array.isArray(layer.hits)) continue;
    const hits = layer.hits.flatMap((hit) => {
      if (!isObject(hit) || typeof hit.pad !== "string" || !pads.has(hit.pad)) return [];
      const beat = num(hit.beat, -1);
      if (beat < 0 || beat >= loopBeats) return [];
      return [{ pad: hit.pad, beat, velocity: velocity(hit.velocity) }];
    });
    // Loops saved before piano mode have no notes.
    const notes = (Array.isArray(layer.notes) ? layer.notes : []).flatMap((n) => {
      if (!isObject(n) || typeof n.sound !== "string" || !INSTRUMENT_ID_SET.has(n.sound)) return [];
      const note = num(n.note, -1);
      const beat = num(n.beat, -1);
      const length = num(n.length, -1);
      if (!Number.isInteger(note) || note < MIN_NOTE || note > MAX_NOTE) return [];
      if (beat < 0 || beat >= loopBeats || length <= 0) return [];
      return [{ sound: n.sound as InstrumentId, note, beat, length: Math.min(length, loopBeats), velocity: velocity(n.velocity) }];
    });
    const sounds = parseLayerSounds(layer.sounds, notes);
    layers.push({
      name: typeof layer.name === "string" ? layer.name.slice(0, 40) : `Layer ${layers.length + 1}`,
      muted: bool(layer.muted, false),
      soloed: bool(layer.soloed, false),
      hits,
      notes,
      ...(sounds ? { sounds } : {}),
    });
  }

  const progression = parseProgression(value.progression);
  return {
    bpm: Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, num(value.bpm, 90)))),
    bars: bars as LoopBars,
    quantize: bool(value.quantize, true),
    metronome: bool(value.metronome, true),
    nextNumber: Math.max(lastLayerNumber(layers) + 1, Math.round(num(value.nextNumber, 1))),
    layers,
    ...(progression ? { progression } : {}),
  };
}

export function parseSession(text: string | null): Session {
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  const saved = isObject(data) ? data : {};
  return { kit: parseKit(saved.kit), instruments: parseInstruments(saved.instruments), loop: parseLoop(saved.loop) };
}

export function loadSession(): Session {
  try {
    return parseSession(localStorage.getItem(KEY));
  } catch {
    return parseSession(null);
  }
}

export function saveSession(kit: Kit, instruments: Instruments, loop: SavedLoop): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ kit, instruments, loop }));
  } catch {
    // Storage unavailable or full: keep playing, just without saving.
  }
}
