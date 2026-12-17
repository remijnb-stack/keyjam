// The looper's state and timing rules, free of Web Audio and the DOM so it
// can be tested on its own. Every method that depends on the clock takes
// `now` (in seconds, the audio clock) as an argument.
//
// Positions are kept in beats, not seconds, so a recorded loop keeps its
// shape when the tempo changes. A layer holds drum hits and synth notes;
// a note also has a length, from pressing its key to letting go.

import type { InstrumentId } from "../instruments";
import type { Progression } from "../progressions";
import type { MusicalKey } from "../settings";
import { DEFAULT_INSTRUMENTS, type Instruments, type LayerSounds, layerSounds, type SynthSettings } from "../synthSettings";

export const BEATS_PER_BAR = 4;
/** Quantize and edit grid: 4 steps per beat = 1/16 notes. */
export const STEPS_PER_BEAT = 4;
export const COUNT_IN_BEATS = BEATS_PER_BAR;
export const MIN_BPM = 40;
export const MAX_BPM = 240;
export const LOOP_BAR_OPTIONS = [1, 2, 4, 8, 16] as const;
export type LoopBars = (typeof LOOP_BAR_OPTIONS)[number];
export const MIN_VELOCITY = 0.05;

/** Small gap between a key press and beat 0, so the first sound is never scheduled in the past. */
const START_DELAY = 0.05;
/** An unquantized hit this many beats before the first downbeat still counts as the downbeat. */
const EARLY_TOLERANCE = 1 / 8;
/** The shortest note kept with quantize off, in beats (a 1/32 note). */
const MIN_NOTE_LENGTH = 1 / 8;
const HISTORY_LIMIT = 100;
const GRID_EPSILON = 1e-6;

export interface Hit {
  pad: string;
  /** Position inside the loop, 0 <= beat < loop length in beats. */
  beat: number;
  /** First loop cycle this hit plays back in. Cycles before it heard it live. */
  firstCycle: number;
  /** Volume, MIN_VELOCITY..1. */
  velocity: number;
}

export interface Note {
  /** The instrument that played it (keys 1–0 in piano mode); its layer keeps that instrument's sound as it was. */
  sound: InstrumentId;
  /** MIDI note number (60 is middle C). */
  note: number;
  /** Where it starts inside the loop, 0 <= beat < loop length in beats. */
  beat: number;
  /** How long it sounds, in beats; at most the loop length. */
  length: number;
  /** First loop cycle this note plays back in. */
  firstCycle: number;
  velocity: number;
}

/** What a layer (or the take being recorded) holds. */
export interface Recording {
  hits: Hit[];
  notes: Note[];
}

export interface Layer extends Recording {
  id: number;
  name: string;
  /** The sound of each instrument its notes use, as it was when they went in. */
  sounds: LayerSounds;
  muted: boolean;
  soloed: boolean;
}

/** What a placed block in the song adds to each of its sounds (v3d): pitch in semitones (pads), and effect sends added to the sound's own. */
export interface SoundFx {
  pitch: number;
  drive: number;
  reverb: number;
  delay: number;
}

export type LoopEvent =
  | { kind: "pad"; pad: string; beat: number; velocity: number; fx?: SoundFx }
  | {
      kind: "note";
      sound: InstrumentId;
      /** The sound it plays: its layer's copy of the instrument's settings. */
      settings: SynthSettings;
      note: number;
      beat: number;
      length: number;
      velocity: number;
      /** A fade over the note: its volume goes from `from` to `to` (times velocity) over its length. */
      ramp?: { from: number; to: number };
      /** Effects of the placed block it's in; its pitch is already in `note`. */
      fx?: SoundFx;
    }
  | { kind: "click"; accent: boolean; beat: number };

/** A key held down while recording: becomes a note when it's let go. */
interface HeldNote {
  sound: InstrumentId;
  note: number;
  /** Beat it was pressed at, counted from the first downbeat (not wrapped into the loop). */
  from: number;
  velocity: number;
}

export type LoopPosition =
  | { kind: "countIn"; beatsLeft: number }
  | { kind: "loop"; beat: number; cycle: number };

/** A loop as it is saved: no transport state, no history. */
export interface SavedLoop {
  bpm: number;
  bars: LoopBars;
  quantize: boolean;
  metronome: boolean;
  nextNumber: number;
  layers: {
    name: string;
    muted: boolean;
    soloed: boolean;
    hits: { pad: string; beat: number; velocity: number }[];
    notes: { sound: InstrumentId; note: number; beat: number; length: number; velocity: number }[];
    /** The sound of each instrument the notes use. Loops saved before this, and beats, have none: they take the instruments' sounds when loaded. */
    sounds?: LayerSounds;
  }[];
  /** The chord progression the guide shows (v3.5b); loops saved before have none. */
  progression?: Progression | null;
}

interface Snapshot {
  layers: Layer[];
  progression: Progression | null;
  bars: LoopBars;
  nextNumber: number;
  /** Only before a beat was picked: what picking it changed besides the layers. */
  beforeBeat?: { bpm: number; metronome: boolean; key: MusicalKey; putBack?: () => void };
  /** Only before a transpose: the piano's key, which moved along with the notes. */
  keyBefore?: MusicalKey;
}

/** The lowest and highest MIDI note a transpose may move a note to. */
const MIN_NOTE = 0;
const MAX_NOTE = 127;

/** The grid step a beat position falls in (nearest 1/16), within a loop of `steps`. */
export function stepOf(beat: number, steps: number): number {
  return Math.round(beat * STEPS_PER_BEAT) % steps;
}

/** How far a hit sits from its grid step, in steps (-0.5..0.5). 0 means on the grid. */
export function offGrid(beat: number): number {
  const steps = beat * STEPS_PER_BEAT;
  const off = steps - Math.round(steps);
  return Math.abs(off) < GRID_EPSILON ? 0 : off;
}

/**
 * Where a note sits in the grid: the step it starts in (nearest 1/16) and how
 * many steps it covers, at least one. A note may run past the loop end and wrap.
 */
export function noteSteps({ beat, length }: { beat: number; length: number }, steps: number): { start: number; steps: number } {
  return { start: stepOf(beat, steps), steps: Math.max(1, Math.round(length * STEPS_PER_BEAT)) };
}

/** Whether a note on the grid covers `step`, counting the piece that wraps to the start. */
function covers(span: { start: number; steps: number }, step: number, loopSteps: number): boolean {
  return (step - span.start + loopSteps) % loopSteps < span.steps;
}

/** Whether a layer (or take) holds nothing: no hits and no notes. */
export function isEmpty({ hits, notes }: Readonly<Recording>): boolean {
  return hits.length + notes.length === 0;
}

/**
 * A saved loop whose layers all have their sounds: a layer without a sound for
 * an instrument it uses (saved before layers kept sounds, or a beat) gets the
 * instrument's sound from `instruments`.
 */
export function withLayerSounds(loop: SavedLoop, instruments: Instruments): SavedLoop {
  return {
    ...loop,
    layers: loop.layers.map((layer) => ({ ...layer, sounds: layerSounds(layer.sounds, layer.notes, (id) => instruments[id]) })),
  };
}

const clampVelocity = (v: number) => Math.min(1, Math.max(MIN_VELOCITY, v));

const copyLayers = (layers: Layer[]): Layer[] =>
  layers.map((layer) => ({
    ...layer,
    hits: layer.hits.map((hit) => ({ ...hit })),
    notes: layer.notes.map((note) => ({ ...note })),
    sounds: { ...layer.sounds },
  }));

export class Looper {
  bpm = 90;
  bars: LoopBars = 2;
  quantize = true;
  metronome = true;
  /**
   * Each instrument's sound right now, as the player set it up. A layer
   * copies it for an instrument when that instrument's first notes go in.
   */
  soundNow: (id: InstrumentId) => SynthSettings = (id) => DEFAULT_INSTRUMENTS[id];

  private layerList: Layer[] = [];
  /** The chord progression the guide shows, or null. */
  private chordProgression: Progression | null = null;
  /** The layer being recorded, or null when not recording. */
  private take: Recording | null = null;
  /** Keys held down while recording, by an id the caller chooses (a key or a finger). */
  private held = new Map<string, HeldNote>();
  /** Audio time of beat 0 of the first cycle; null while stopped. */
  private startTime: number | null = null;
  /** Ids are never reused, so the editor never confuses an old layer with a new one. */
  private nextId = 1;
  /** Number in the next layer's name; starts over after a clear. */
  private nextNumber = 1;
  private history: Snapshot[] = [];
  /** Consecutive edits with the same key (one drag on one hit) share one undo step. */
  private lastEditKey: string | null = null;

  get running(): boolean {
    return this.startTime !== null;
  }

  get recording(): boolean {
    return this.take !== null;
  }

  get layers(): readonly Layer[] {
    return this.layerList;
  }

  get progression(): Progression | null {
    return this.chordProgression;
  }

  /** Sets or removes the chord progression; one undo step, refused while recording. */
  setProgression(progression: Progression | null): boolean {
    if (this.take !== null) return false;
    this.remember();
    this.chordProgression = progression;
    return true;
  }

  get layerCount(): number {
    return this.layerList.length;
  }

  /** What has been recorded so far in the take, or null when not recording. */
  get takeRecording(): Readonly<Recording> | null {
    return this.take;
  }

  get loopBeats(): number {
    return this.bars * BEATS_PER_BAR;
  }

  get loopSteps(): number {
    return this.loopBeats * STEPS_PER_BEAT;
  }

  /** Loop length can only change while there is nothing in the loop: no take, and every layer empty. */
  get canChangeBars(): boolean {
    return this.take === null && this.layerList.every(isEmpty);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  layer(id: number): Layer | undefined {
    return this.layerList.find((layer) => layer.id === id);
  }

  /** Whether a layer is heard: with any layer soloed, only soloed layers play. */
  audible(layer: Layer): boolean {
    return this.layerList.some((l) => l.soloed) ? layer.soloed : !layer.muted;
  }

  beatAt(time: number): number {
    if (this.startTime === null) return 0;
    return ((time - this.startTime) * this.bpm) / 60;
  }

  timeAt(beat: number): number {
    if (this.startTime === null) return 0;
    return this.startTime + (beat * 60) / this.bpm;
  }

  position(now: number): LoopPosition | null {
    if (this.startTime === null) return null;
    const beat = this.beatAt(now);
    if (beat < 0) {
      return { kind: "countIn", beatsLeft: Math.min(COUNT_IN_BEATS, Math.ceil(-beat)) };
    }
    const cycle = Math.floor(beat / this.loopBeats);
    return { kind: "loop", beat: beat - cycle * this.loopBeats, cycle };
  }

  // Transport and recording

  /**
   * Space. Stopped: count in one bar, then play and record.
   * Playing: start recording a new layer right away.
   * Recording: keep the take as a layer and keep playing.
   */
  toggleRecord(now: number): void {
    if (this.take !== null) {
      this.commitTake(now);
      return;
    }
    if (this.startTime === null) {
      this.startTime = now + START_DELAY + (COUNT_IN_BEATS * 60) / this.bpm;
    }
    this.take = { hits: [], notes: [] };
  }

  /** Enter. Start playing at once (no count-in), or stop, keeping any take. */
  togglePlay(now: number): void {
    if (this.startTime === null) {
      this.startTime = now + START_DELAY;
      return;
    }
    this.commitTake(now);
    this.startTime = null;
  }

  /** A pad was played at `time` (audio clock). While recording, it is added to the take. */
  hit(pad: string, time: number): void {
    if (this.take === null || this.startTime === null) return;
    const raw = this.beatAt(time);
    let beat = this.quantize ? Math.round(raw * STEPS_PER_BEAT) / STEPS_PER_BEAT : raw;
    if (beat < 0) {
      if (raw < -EARLY_TOLERANCE) return; // played during the count-in
      beat = 0;
    }
    const cycle = Math.floor(beat / this.loopBeats);
    this.take.hits.push({
      pad,
      beat: beat - cycle * this.loopBeats,
      firstCycle: cycle + 1,
      velocity: 1,
    });
  }

  /**
   * A synth key was pressed at `time` (audio clock). While recording, it
   * becomes a note when `noteOff` is called with the same `key`.
   */
  noteOn(key: string, sound: InstrumentId, note: number, time: number, velocity = 1): void {
    if (this.take === null || this.startTime === null) return;
    const from = this.beatAt(time);
    if (from < -EARLY_TOLERANCE) return; // played during the count-in
    this.held.set(key, { sound, note, from: Math.max(0, from), velocity });
  }

  /** The key pressed with `noteOn` was let go at `time`. */
  noteOff(key: string, time: number): void {
    const held = this.held.get(key);
    if (!held) return;
    this.held.delete(key);
    this.addNote(held, this.beatAt(time));
  }

  /** Backspace. Drop the take being recorded, or else the last layer. */
  dropLast(): void {
    if (this.take !== null) {
      this.take = null;
      this.held.clear();
    } else if (this.layerList.length > 0) {
      this.remember();
      this.layerList.pop();
    }
  }

  /** Escape. Stop and forget everything (Ctrl+Z brings the layers back). */
  clear(): void {
    if (this.layerList.length > 0) this.remember();
    this.layerList = [];
    this.take = null;
    this.held.clear();
    this.startTime = null;
    this.nextNumber = 1;
  }

  setBpm(bpm: number, now: number): void {
    const next = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
    if (this.startTime !== null) {
      const beat = this.beatAt(now);
      this.startTime = now - (beat * 60) / next;
    }
    this.bpm = next;
  }

  setBars(bars: LoopBars): void {
    if (this.canChangeBars) this.bars = bars;
  }

  // Layers

  /** + Layer. Adds an empty layer to fill in the grid, and returns its id; not while recording. */
  addLayer(): number | null {
    if (this.take !== null) return null;
    this.remember();
    return this.pushLayer({ hits: [], notes: [] });
  }

  toggleMute(id: number): void {
    const layer = this.layer(id);
    if (layer) layer.muted = !layer.muted;
  }

  toggleSolo(id: number): void {
    const layer = this.layer(id);
    if (layer) layer.soloed = !layer.soloed;
  }

  deleteLayer(id: number): void {
    if (!this.layer(id)) return;
    this.remember();
    this.layerList = this.layerList.filter((layer) => layer.id !== id);
  }

  /**
   * Gives a layer the sounds its instruments have now, for the notes it
   * holds. One undo step; false when there is nothing to change.
   */
  useSoundsNow(id: number): boolean {
    const layer = this.layer(id);
    if (!layer || !this.soundsChanged(layer)) return false;
    this.remember();
    layer.sounds = layerSounds(undefined, layer.notes, this.soundNow);
    return true;
  }

  /** Whether an instrument the layer's notes use sounds different now than in the layer. */
  soundsChanged(layer: Layer): boolean {
    const now = layerSounds(undefined, layer.notes, this.soundNow);
    return JSON.stringify(now) !== JSON.stringify(layerSounds(layer.sounds, layer.notes, this.soundNow));
  }

  /** The sound a layer's note of `id` plays. */
  soundOf(layer: Layer, id: InstrumentId): SynthSettings {
    return layer.sounds[id] ?? this.soundNow(id);
  }

  /** Clicking a grid cell: removes the pad's hits in that 1/16 step, or adds one at full volume. */
  toggleStep(id: number, pad: string, step: number): void {
    const layer = this.layer(id);
    if (!layer) return;
    this.remember();
    const inCell = (hit: Hit) => hit.pad === pad && stepOf(hit.beat, this.loopSteps) === step;
    if (layer.hits.some(inCell)) {
      layer.hits = layer.hits.filter((hit) => !inCell(hit));
    } else {
      layer.hits.push({ pad, beat: step / STEPS_PER_BEAT, firstCycle: 0, velocity: 1 });
    }
  }

  /** Changes the volume of the pad's hits in a 1/16 step. One drag is one undo step. */
  changeVelocity(id: number, pad: string, step: number, delta: number): void {
    const layer = this.layer(id);
    if (!layer) return;
    const hits = layer.hits.filter((hit) => hit.pad === pad && stepOf(hit.beat, this.loopSteps) === step);
    if (hits.length === 0) return;
    this.remember(`velocity:${id}:${pad}:${step}`);
    for (const hit of hits) hit.velocity = clampVelocity(hit.velocity + delta);
  }

  /**
   * Draws a note of `sound` at `step`, `steps` long at full volume, and
   * returns its length in steps. It stops at the loop end and at the next
   * note on the same row of the same instrument. Returns null when that row
   * and instrument already cover the cell. Lengthening it in the same drag
   * (setNoteLength) is the same undo step.
   */
  placeNote(id: number, sound: InstrumentId, note: number, step: number, steps: number): number | null {
    const layer = this.layer(id);
    if (!layer || this.findNote(layer, sound, note, step)) return null;
    this.remember(`note-length:${id}:${sound}:${note}:${step}`);
    const placed: Note = { sound, note, beat: step / STEPS_PER_BEAT, length: 0, firstCycle: 0, velocity: 1 };
    layer.notes.push(placed);
    layer.sounds[sound] ??= { ...this.soundNow(sound) };
    return this.fitLength(layer, placed, step, steps);
  }

  /** Clicking a note: removes the note of `sound` on that row covering `step`. */
  removeNote(id: number, sound: InstrumentId, note: number, step: number): void {
    const { layer, found } = this.noteIn(id, sound, note, step);
    if (!layer || !found) return;
    this.remember();
    layer.notes = layer.notes.filter((n) => n !== found);
  }

  /**
   * Dragging a note's right edge: makes the note covering `step` `steps` long,
   * at least one step, up to the loop end and the next note on its row. Returns
   * its new length in steps. One drag is one undo step.
   */
  setNoteLength(id: number, sound: InstrumentId, note: number, step: number, steps: number): number | null {
    const { layer, found } = this.noteIn(id, sound, note, step);
    if (!layer || !found) return null;
    const { start } = noteSteps(found, this.loopSteps);
    this.remember(`note-length:${id}:${sound}:${note}:${start}`);
    return this.fitLength(layer, found, start, steps);
  }

  /** Changes the volume of the note covering `step`. One drag is one undo step. */
  changeNoteVelocity(id: number, sound: InstrumentId, note: number, step: number, delta: number): void {
    const { found } = this.noteIn(id, sound, note, step);
    if (!found) return;
    this.remember(`note-velocity:${id}:${sound}:${note}:${noteSteps(found, this.loopSteps).start}`);
    found.velocity = clampVelocity(found.velocity + delta);
  }

  // Transpose

  /**
   * Whether every synth note can move `semitones` and stay within MIDI 0–127.
   * Never while recording.
   */
  canTranspose(semitones: number): boolean {
    if (this.take !== null) return false;
    return this.layerList.every((layer) =>
      layer.notes.every((n) => n.note + semitones >= MIN_NOTE && n.note + semitones <= MAX_NOTE),
    );
  }

  /**
   * Moves every synth note in the loop `semitones` up (or down), muted layers
   * too; drum hits stay. Returns `keyNow` with its root moved along, or null
   * when refused (recording, or a note would leave MIDI 0–127). Transposes
   * back to back are one undo step, which also brings back the key.
   */
  transpose(semitones: number, keyNow: MusicalKey): MusicalKey | null {
    if (semitones === 0 || !this.canTranspose(semitones)) return null;
    this.remember("transpose", undefined, { ...keyNow });
    for (const layer of this.layerList) for (const note of layer.notes) note.note += semitones;
    return { root: (((keyNow.root + semitones) % 12) + 12) % 12, scale: keyNow.scale };
  }

  /** Ends a run of merged edits, so the next drag gets its own undo step. */
  endEdit(): void {
    this.lastEditKey = null;
  }

  /**
   * Ctrl+Z. Puts the layers back as they were before the last change. Undoing
   * a picked beat also brings back the tempo (in time) and metronome; undoing
   * a picked beat or a transpose returns the piano's key from before.
   * Otherwise it returns null.
   */
  undo(now: number): MusicalKey | null {
    const snapshot = this.history.pop();
    if (!snapshot) return null;
    this.layerList = snapshot.layers;
    this.chordProgression = snapshot.progression;
    this.bars = snapshot.bars;
    this.nextNumber = snapshot.nextNumber;
    this.lastEditKey = null;
    const before = snapshot.beforeBeat;
    if (!before) return snapshot.keyBefore ?? null;
    this.setBpm(before.bpm, now);
    this.metronome = before.metronome;
    before.putBack?.();
    return before.key;
  }

  // Saving

  exportLoop(): SavedLoop {
    return {
      bpm: this.bpm,
      bars: this.bars,
      quantize: this.quantize,
      metronome: this.metronome,
      nextNumber: this.nextNumber,
      layers: this.layerList.map((layer) => ({
        name: layer.name,
        muted: layer.muted,
        soloed: layer.soloed,
        hits: layer.hits.map(({ pad, beat, velocity }) => ({ pad, beat, velocity })),
        notes: layer.notes.map(({ sound, note, beat, length, velocity }) => ({ sound, note, beat, length, velocity })),
        sounds: layerSounds(layer.sounds, layer.notes, this.soundNow),
      })),
      ...(this.chordProgression ? { progression: this.chordProgression } : {}),
    };
  }

  /** Replaces everything with a saved loop (already checked), stopped. */
  importLoop(saved: SavedLoop): void {
    this.bpm = saved.bpm;
    this.bars = saved.bars;
    this.quantize = saved.quantize;
    this.metronome = saved.metronome;
    this.nextNumber = saved.nextNumber;
    this.layerList = this.layersFrom(saved);
    this.chordProgression = saved.progression ?? null;
    this.take = null;
    this.held.clear();
    this.startTime = null;
    this.history = [];
    this.lastEditKey = null;
  }

  /**
   * Picking a beat: replaces the layers, tempo, loop length and metronome
   * (not quantize). Playing, it keeps the beat in the bar; stopped, it starts
   * at once. `keyNow` is the piano's key, which undo hands back; undo also
   * calls `putBack`, for anything else picking the beat changed (its effects).
   */
  replaceLoop(saved: SavedLoop, now: number, keyNow: MusicalKey, putBack?: () => void): void {
    if (this.take !== null) return;
    this.remember(null, { bpm: this.bpm, metronome: this.metronome, key: { ...keyNow }, putBack });
    this.layerList = this.layersFrom(saved);
    // A beat without a progression keeps the one there is.
    if (saved.progression) this.chordProgression = saved.progression;
    this.bars = saved.bars;
    this.metronome = saved.metronome;
    this.nextNumber = saved.nextNumber;
    this.setBpm(saved.bpm, now);
    if (this.startTime === null) this.startTime = now + START_DELAY;
  }

  // Playback

  /** One pass of the loop as it sounds now (audible layers, no metronome), sorted by beat: for exporting. */
  loopEvents(): LoopEvent[] {
    const playing = this.layerList.filter((layer) => this.audible(layer));
    const events: LoopEvent[] = [
      ...playing.flatMap((l) => l.hits.map(({ pad, beat, velocity }) => ({ kind: "pad" as const, pad, beat, velocity }))),
      ...playing.flatMap((l) =>
        l.notes.map(({ sound, note, beat, length, velocity }) => ({
          kind: "note" as const,
          sound,
          settings: this.soundOf(l, sound),
          note,
          beat,
          length,
          velocity,
        })),
      ),
    ];
    return events.sort((a, b) => a.beat - b.beat);
  }

  /** Everything that should sound in the beat range [from, to), sorted by beat. */
  eventsBetween(from: number, to: number): LoopEvent[] {
    const events: LoopEvent[] = [];
    if (this.startTime === null || to <= from) return events;

    for (let beat = Math.ceil(from); beat < to; beat++) {
      if (beat < 0) {
        if (beat >= -COUNT_IN_BEATS) {
          events.push({ kind: "click", accent: beat === -COUNT_IN_BEATS, beat });
        }
      } else if (this.metronome) {
        events.push({ kind: "click", accent: beat % BEATS_PER_BAR === 0, beat });
      }
    }

    const playing = this.layerList.filter((layer) => this.audible(layer));
    const hits = playing.flatMap((layer) => layer.hits);
    const notes = playing.flatMap((layer) => layer.notes.map((note) => ({ note, settings: this.soundOf(layer, note.sound) })));
    if (this.take !== null) {
      hits.push(...this.take.hits);
      // The take plays the instruments as they sound now; it keeps that when it becomes a layer.
      notes.push(...this.take.notes.map((note) => ({ note, settings: this.soundNow(note.sound) })));
    }

    const length = this.loopBeats;
    const lastCycle = Math.floor(to / length);
    for (let cycle = Math.max(0, Math.floor(from / length)); cycle <= lastCycle; cycle++) {
      for (const hit of hits) {
        if (cycle < hit.firstCycle) continue;
        const beat = cycle * length + hit.beat;
        if (beat >= from && beat < to) {
          events.push({ kind: "pad", pad: hit.pad, beat, velocity: hit.velocity });
        }
      }
      for (const { note: n, settings } of notes) {
        if (cycle < n.firstCycle) continue;
        const beat = cycle * length + n.beat;
        if (beat >= from && beat < to) {
          events.push({ kind: "note", sound: n.sound, settings, note: n.note, beat, length: n.length, velocity: n.velocity });
        }
      }
    }

    return events.sort((a, b) => a.beat - b.beat);
  }

  /** Ends the take at `now`; keys still held become notes up to now. */
  private commitTake(now: number): void {
    for (const held of this.held.values()) this.addNote(held, this.beatAt(now));
    this.held.clear();
    if (this.take !== null && !isEmpty(this.take)) {
      this.remember();
      this.pushLayer(this.take);
    }
    this.take = null;
  }

  /** Adds a layer with the next name, holding `content`, and returns its id. */
  private pushLayer(content: Recording): number {
    const id = this.nextId++;
    const sounds = layerSounds(undefined, content.notes, this.soundNow);
    this.layerList.push({ id, name: `Layer ${this.nextNumber++}`, ...content, sounds, muted: false, soloed: false });
    return id;
  }

  /** Adds a held key, let go at beat `to`, to the take as a note. */
  private addNote(held: HeldNote, to: number): void {
    if (this.take === null) return;
    const step = 1 / STEPS_PER_BEAT;
    const raw = Math.max(0, to - held.from);
    const start = this.quantize ? Math.round(held.from / step) * step : held.from;
    const length = this.quantize ? Math.max(step, Math.round(raw / step) * step) : Math.max(MIN_NOTE_LENGTH, raw);
    const cycle = Math.floor(start / this.loopBeats);
    this.take.notes.push({
      sound: held.sound,
      note: held.note,
      beat: start - cycle * this.loopBeats,
      length: Math.min(length, this.loopBeats),
      firstCycle: cycle + 1,
      velocity: held.velocity,
    });
  }

  /** A layer, and its note of `sound` on row `note` covering grid `step`, if any. */
  private noteIn(id: number, sound: InstrumentId, note: number, step: number): { layer?: Layer; found?: Note } {
    const layer = this.layer(id);
    return { layer, found: layer && this.findNote(layer, sound, note, step) };
  }

  /** The note of `sound` on row `note` that covers grid `step`, if any. */
  private findNote(layer: Layer, sound: InstrumentId, note: number, step: number): Note | undefined {
    return layer.notes.find(
      (n) => n.sound === sound && n.note === note && covers(noteSteps(n, this.loopSteps), step, this.loopSteps),
    );
  }

  /** Sets a note starting at grid step `start` to `steps` long, within the loop and before the next note on its row. */
  private fitLength(layer: Layer, target: Note, start: number, steps: number): number {
    let limit = this.loopSteps - start;
    for (const n of layer.notes) {
      if (n === target || n.sound !== target.sound || n.note !== target.note) continue;
      const next = noteSteps(n, this.loopSteps).start;
      if (next > start) limit = Math.min(limit, next - start);
    }
    const fitted = Math.min(limit, Math.max(1, Math.round(steps)));
    target.length = fitted / STEPS_PER_BEAT;
    return fitted;
  }

  /** New layers from a saved loop, heard from the first pass. */
  private layersFrom(saved: SavedLoop): Layer[] {
    return saved.layers.map((layer) => ({
      id: this.nextId++,
      name: layer.name,
      muted: layer.muted,
      soloed: layer.soloed,
      hits: layer.hits.map((hit) => ({ ...hit, firstCycle: 0 })),
      notes: layer.notes.map((note) => ({ ...note, firstCycle: 0 })),
      sounds: layerSounds(layer.sounds, layer.notes, this.soundNow),
    }));
  }

  /** Saves the layers before a change, for undo. Edits sharing `key` back to back save once. */
  private remember(key: string | null = null, beforeBeat?: Snapshot["beforeBeat"], keyBefore?: MusicalKey): void {
    if (key !== null && key === this.lastEditKey) return;
    this.lastEditKey = key;
    this.history.push({ layers: copyLayers(this.layerList), progression: this.chordProgression, bars: this.bars, nextNumber: this.nextNumber, beforeBeat, keyBefore });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }
}
