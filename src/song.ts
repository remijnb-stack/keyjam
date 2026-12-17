// A project's song: blocks placed on four tracks of a timeline up to 16 bars
// long, and the player that plays it. A placed block starts on a whole bar and
// covers whole bars; when it covers more bars than the block is long, the block
// repeats (the last pass cut off at the end). Blocks on one track never
// overlap; blocks on different tracks sound together.
//
// Positions are in beats from the start of the song ("song beats"), four per bar.

import { BEATS_PER_BAR, type LoopEvent, type SavedLoop, type SoundFx } from "./looper/looper";
import type { Instruments } from "./synthSettings";

export const SONG_BARS = 16;
export const TRACK_COUNT = 4;
/** Block lengths, in bars: also what a recording in the song can be. */
export const BLOCK_BARS = [1, 2, 4, 8, 16] as const;

export interface Placement {
  id: number;
  /** The id of the block it plays. */
  block: number;
  /** 0..TRACK_COUNT-1 */
  track: number;
  /** First bar, 0-based. */
  bar: number;
  /** How many bars it covers, at least 1. */
  bars: number;
  /** Semitones its notes move, -12..12; drums stay. */
  transpose: number;
  /** 0..MAX_VOLUME, 1 as made. */
  volume: number;
  /** Beats it takes to rise from silence at its start, and to fall to silence at its end; 0 for none. */
  fadeIn: number;
  fadeOut: number;
  /** Semitones everything moves, drums too, -12..12; the timing stays. */
  pitch: number;
  /** 0..1, added to each sound's own Drive, Reverb and Delay. */
  drive: number;
  reverb: number;
  delay: number;
}

/** What can be set on a placed block, in the side bar. */
export type PlacementSettings = Pick<Placement, "transpose" | "volume" | "fadeIn" | "fadeOut" | "pitch" | "drive" | "reverb" | "delay">;

export const TRANSPOSE_RANGE = 12;
export const MAX_VOLUME = 1.5;
export const DEFAULT_SETTINGS: PlacementSettings = { transpose: 0, volume: 1, fadeIn: 0, fadeOut: 0, pitch: 0, drive: 0, reverb: 0, delay: 0 };

/** A placement's settings, without where it is. */
export function settingsOf(p: PlacementSettings): PlacementSettings {
  const { transpose, volume, fadeIn, fadeOut, pitch, drive, reverb, delay } = p;
  return { transpose, volume, fadeIn, fadeOut, pitch, drive, reverb, delay };
}

export interface Track {
  muted: boolean;
  soloed: boolean;
}

export interface Song {
  placements: Placement[];
  tracks: Track[];
  nextId: number;
}

export function emptySong(): Song {
  return { placements: [], tracks: Array.from({ length: TRACK_COUNT }, () => ({ muted: false, soloed: false })), nextId: 1 };
}

export function copySong(song: Song): Song {
  return { placements: song.placements.map((p) => ({ ...p })), tracks: song.tracks.map((t) => ({ ...t })), nextId: song.nextId };
}

/** How long the song is, in bars: up to the end of its last block. 0 when empty. */
export function songBars(song: Song): number {
  return Math.max(0, ...song.placements.map((p) => p.bar + p.bars));
}

/** Whether `bars` bars from `bar` on `track` are inside the timeline and free (`ignore` doesn't count). */
export function fits(song: Song, track: number, bar: number, bars: number, ignore?: number): boolean {
  if (!Number.isInteger(track) || track < 0 || track >= TRACK_COUNT) return false;
  if (!Number.isInteger(bar) || !Number.isInteger(bars) || bar < 0 || bars < 1 || bar + bars > SONG_BARS) return false;
  return song.placements.every((p) => p.id === ignore || p.track !== track || p.bar + p.bars <= bar || bar + bars <= p.bar);
}

/** Places a block; null when it doesn't fit there. */
export function place(song: Song, block: number, track: number, bar: number, bars: number): Placement | null {
  if (!fits(song, track, bar, bars)) return null;
  const placed = { id: song.nextId++, block, track, bar, bars, ...DEFAULT_SETTINGS };
  song.placements.push(placed);
  return placed;
}

export function placement(song: Song, id: number): Placement | undefined {
  return song.placements.find((p) => p.id === id);
}

/** Moves a placed block to another bar or track; false when it doesn't fit there. */
export function move(song: Song, id: number, track: number, bar: number): boolean {
  const p = placement(song, id);
  if (!p || !fits(song, track, bar, p.bars, id)) return false;
  p.track = track;
  p.bar = bar;
  return true;
}

/** Makes a placed block cover `bars` bars (it repeats past its own length); false when that doesn't fit. */
export function resize(song: Song, id: number, bars: number): boolean {
  const p = placement(song, id);
  if (!p || !fits(song, p.track, p.bar, bars, id)) return false;
  p.bars = bars;
  Object.assign(p, cleanSettings(p, p));
  return true;
}

/** Settings made valid for a placement: whole semitones in range, fades that fit in it together. */
function cleanSettings(p: Pick<Placement, "bars">, s: PlacementSettings): PlacementSettings {
  const beats = p.bars * BEATS_PER_BAR;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  const transpose = Math.round(clamp(s.transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE));
  const volume = clamp(s.volume, 0, MAX_VOLUME);
  const fadeIn = Math.round(clamp(s.fadeIn, 0, beats));
  const fadeOut = Math.round(clamp(s.fadeOut, 0, beats - fadeIn));
  const pitch = Math.round(clamp(s.pitch, -TRANSPOSE_RANGE, TRANSPOSE_RANGE));
  return { transpose, volume, fadeIn, fadeOut, pitch, drive: clamp(s.drive, 0, 1), reverb: clamp(s.reverb, 0, 1), delay: clamp(s.delay, 0, 1) };
}

/**
 * Changes a placed block's key, volume or fades. Out-of-range values are
 * brought in range; a fade in leaves room for the fade out by shortening it,
 * and the other way round. False when there's no such placement.
 */
export function setPlacement(song: Song, id: number, change: Partial<PlacementSettings>): boolean {
  const p = placement(song, id);
  if (!p) return false;
  const next = { ...p, ...change };
  const beats = p.bars * BEATS_PER_BAR;
  // The fade being set wins; the other one gives way.
  if (change.fadeIn !== undefined) next.fadeOut = Math.min(next.fadeOut, beats - Math.min(beats, Math.max(0, next.fadeIn)));
  if (change.fadeOut !== undefined) next.fadeIn = Math.min(next.fadeIn, beats - Math.min(beats, Math.max(0, next.fadeOut)));
  Object.assign(p, cleanSettings(p, next));
  return true;
}

/** How loud a placed block is `beat` beats into it, from its fades: 0..1. */
export function fadeAt(p: Pick<Placement, "bars" | "fadeIn" | "fadeOut">, beat: number): number {
  const beats = p.bars * BEATS_PER_BAR;
  let gain = 1;
  if (p.fadeIn > 0) gain = Math.min(gain, beat / p.fadeIn);
  if (p.fadeOut > 0) gain = Math.min(gain, (beats - beat) / p.fadeOut);
  return Math.min(1, Math.max(0, gain));
}

/** Places a copy of a placed block somewhere else; null when it doesn't fit there. */
export function copy(song: Song, id: number, track: number, bar: number): Placement | null {
  const p = placement(song, id);
  const placed = p ? place(song, p.block, track, bar, p.bars) : null;
  if (p && placed) Object.assign(placed, settingsOf(p));
  return placed;
}

export function remove(song: Song, id: number): boolean {
  const before = song.placements.length;
  song.placements = song.placements.filter((p) => p.id !== id);
  return song.placements.length < before;
}

/** Removes every placement of a block (when the block is deleted). */
export function removeBlockFrom(song: Song, block: number): void {
  song.placements = song.placements.filter((p) => p.block !== block);
}

export function toggleMute(song: Song, track: number): void {
  const t = song.tracks[track];
  if (t) t.muted = !t.muted;
}

export function toggleSolo(song: Song, track: number): void {
  const t = song.tracks[track];
  if (t) t.soloed = !t.soloed;
}

/** With any track soloed only soloed tracks play; otherwise every track that isn't muted. */
export function trackAudible(song: Song, track: number): boolean {
  const t = song.tracks[track];
  if (!t) return false;
  return song.tracks.some((x) => x.soloed) ? t.soloed : !t.muted;
}

/**
 * How many bars a recording gets when the player drags over `dragged` bars from
 * `bar`: the shortest block length that covers them and still fits in the
 * timeline, or else the longest that fits.
 */
export function recordLength(bar: number, dragged: number): number {
  const room = SONG_BARS - bar;
  const fitting = BLOCK_BARS.filter((b) => b <= room);
  return fitting.find((b) => b >= dragged) ?? fitting[fitting.length - 1] ?? 1;
}

/**
 * Every sound of the song, by song beat: each placed block's audible layers on
 * an audible track, repeated over the bars it covers. Notes stop at the end of
 * their placement and move with its key; everything follows its volume and
 * fades (a note that spans part of a fade gets a ramp). `exclude` leaves one
 * placement out (the one being recorded, which the looper plays). A note plays
 * its layer's sound; `instruments` is only for a layer that has none yet.
 */
export function songEvents(
  song: Song,
  blocks: readonly { id: number; loop: SavedLoop }[],
  instruments: Instruments,
  exclude?: number,
): LoopEvent[] {
  const events: LoopEvent[] = [];
  for (const p of song.placements) {
    if (p.id === exclude || !trackAudible(song, p.track)) continue;
    const block = blocks.find((b) => b.id === p.block);
    if (!block) continue;
    const loopBeats = block.loop.bars * BEATS_PER_BAR;
    const fx: SoundFx | undefined =
      p.pitch || p.drive || p.reverb || p.delay ? { pitch: p.pitch, drive: p.drive, reverb: p.reverb, delay: p.delay } : undefined;
    const withFx = <T extends LoopEvent>(event: T): T => (fx ? { ...event, fx } : event);
    const start = p.bar * BEATS_PER_BAR;
    const end = (p.bar + p.bars) * BEATS_PER_BAR;
    const soloing = block.loop.layers.some((l) => l.soloed);
    const layers = block.loop.layers.filter((l) => (soloing ? l.soloed : !l.muted));
    for (let offset = start; offset < end; offset += loopBeats) {
      for (const layer of layers) {
        for (const hit of layer.hits) {
          const beat = offset + hit.beat;
          const velocity = hit.velocity * p.volume * fadeAt(p, beat - start);
          if (beat < end && velocity > 0) events.push(withFx({ kind: "pad", pad: hit.pad, beat, velocity }));
        }
        for (const n of layer.notes) {
          const settings = layer.sounds?.[n.sound] ?? instruments[n.sound];
          const beat = offset + n.beat;
          const note = n.note + p.transpose + p.pitch;
          if (beat >= end || note < 0 || note > 127) continue;
          const length = Math.min(n.length, end - beat);
          const from = fadeAt(p, beat - start);
          const to = fadeAt(p, beat - start + length);
          const velocity = n.velocity * p.volume;
          if (velocity <= 0 || (from === 0 && to === 0)) continue;
          events.push(
            withFx(
              from === to
                ? { kind: "note", sound: n.sound, settings, note, beat, length, velocity: velocity * from }
                : { kind: "note", sound: n.sound, settings, note, beat, length, velocity, ramp: { from, to } },
            ),
          );
        }
      }
    }
  }
  return events.sort((a, b) => a.beat - b.beat);
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const int = (value: unknown, fallback: number) => (typeof value === "number" && Number.isInteger(value) ? value : fallback);

/** A song read back from storage: placements of blocks that exist, that fit, in order; broken ones are dropped. */
export function parseSong(value: unknown, blockIds: ReadonlySet<number>): Song {
  const song = emptySong();
  if (!isObject(value)) return song;
  if (Array.isArray(value.tracks)) {
    song.tracks.forEach((track, i) => {
      const saved = (value.tracks as unknown[])[i];
      if (!isObject(saved)) return;
      track.muted = saved.muted === true;
      track.soloed = saved.soloed === true;
    });
  }
  let maxId = 0;
  for (const entry of Array.isArray(value.placements) ? value.placements : []) {
    if (!isObject(entry)) continue;
    const id = int(entry.id, -1);
    const block = int(entry.block, -1);
    const track = int(entry.track, -1);
    const bar = int(entry.bar, -1);
    const bars = int(entry.bars, -1);
    if (id < 1 || placement(song, id) || !blockIds.has(block) || !fits(song, track, bar, bars)) continue;
    // Placements saved before v3c have no key, volume or fades.
    const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
    const settings = cleanSettings(
      { bars },
      {
        transpose: num(entry.transpose, 0),
        volume: num(entry.volume, 1),
        fadeIn: num(entry.fadeIn, 0),
        fadeOut: num(entry.fadeOut, 0),
        pitch: num(entry.pitch, 0),
        drive: num(entry.drive, 0),
        reverb: num(entry.reverb, 0),
        delay: num(entry.delay, 0),
      },
    );
    song.placements.push({ id, block, track, bar, bars, ...settings });
    maxId = Math.max(maxId, id);
  }
  song.nextId = Math.max(maxId + 1, int(value.nextId, 1));
  return song;
}

/** Waits this long before the first beat, so nothing is booked in the past. */
const START_DELAY = 0.05;

/**
 * Plays song beats `from` to `from + length` over and over, on the audio
 * clock. It speaks the scheduler's language, like the looper: beats count from
 * when it started (negative before that), and `eventsBetween` hands out the
 * sounds due in a stretch of them.
 */
export class SongPlayer {
  bpm = 90;
  /** Clicks on every beat, an accent on each bar. */
  metronome = false;
  private events: LoopEvent[] = [];
  private from = 0;
  private length = 0;
  /** The song beat heard at internal beat 0, minus `from`. */
  private shift = 0;
  private startTime: number | null = null;

  get running(): boolean {
    return this.startTime !== null;
  }

  /**
   * Starts playing. `events` are by song beat; only those from `from` up to
   * `from + length` play. `first` is the song beat heard at `startTime`.
   */
  play(events: LoopEvent[], from: number, length: number, startTime: number, first = from): void {
    this.events = events;
    this.from = from;
    this.length = length;
    this.shift = first - from;
    this.startTime = startTime;
  }

  /** Starts the whole song at once, from song beat `first`. */
  playSong(events: LoopEvent[], bars: number, now: number, first = 0): void {
    this.play(events, 0, bars * BEATS_PER_BAR, now + START_DELAY, first);
  }

  /** New sounds after an edit, keeping the place. */
  setEvents(events: LoopEvent[], length = this.length): void {
    this.events = events;
    this.length = length;
  }

  stop(): void {
    this.startTime = null;
  }

  beatAt(time: number): number {
    if (this.startTime === null) return 0;
    return ((time - this.startTime) * this.bpm) / 60;
  }

  timeAt(beat: number): number {
    if (this.startTime === null) return 0;
    return this.startTime + (beat * 60) / this.bpm;
  }

  setBpm(bpm: number, now: number): void {
    if (this.startTime !== null) this.startTime = now - (this.beatAt(now) * 60) / bpm;
    this.bpm = bpm;
  }

  /** The song beat heard at `now`, or null when stopped or before the start. */
  songBeat(now: number): number | null {
    if (this.startTime === null || this.length <= 0) return null;
    const beat = this.beatAt(now);
    if (beat < 0) return null;
    return this.from + mod(beat + this.shift, this.length);
  }

  /** The sounds (and clicks) due from internal beat `start` up to `end`, at internal beats. Nothing before beat 0. */
  eventsBetween(start: number, end: number): LoopEvent[] {
    const out: LoopEvent[] = [];
    if (this.length <= 0) return out;
    const lo = Math.max(0, start);
    if (end <= lo) return out;
    for (const event of this.events) {
      const rel = event.beat - this.from;
      if (rel < 0 || rel >= this.length) continue;
      const base = rel - this.shift;
      for (let beat = base + Math.ceil((lo - base) / this.length) * this.length; beat < end; beat += this.length) {
        out.push({ ...event, beat });
      }
    }
    if (this.metronome) {
      for (let beat = Math.ceil(lo); beat < end; beat++) {
        const at = mod(beat + this.shift, this.length) + this.from;
        out.push({ kind: "click", accent: at % BEATS_PER_BAR === 0, beat });
      }
    }
    return out.sort((a, b) => a.beat - b.beat);
  }
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}
