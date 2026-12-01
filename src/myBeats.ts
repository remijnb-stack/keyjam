// The player's own beats: a loop saved under a name with the piano's key,
// loaded like a built-in beat. Kept in this browser under their own key;
// everything read back is checked, as for the session (storage.ts).

import type { SavedLoop } from "./looper/looper";
import { type MusicalKey, parseKey } from "./settings";
import { parseLoop } from "./storage";

const KEY = "keyjam.beats.v1";
/** Longest name kept. */
const MAX_NAME = 40;

export interface MyBeat {
  name: string;
  /** The loop as it was when saved: layers, mute and solo, tempo, loop length, metronome. */
  loop: SavedLoop;
  key: MusicalKey;
}

const cleanName = (name: string) => name.trim().slice(0, MAX_NAME);
const sameName = (a: string, b: string) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();

/** The beat saved under `name` (case doesn't matter), if any. */
export function findBeat(beats: readonly MyBeat[], name: string): MyBeat | undefined {
  return beats.find((b) => sameName(b.name, name));
}

/** Adds a beat at the end, or replaces the one with the same name where it is. The name is trimmed and capped. */
export function putBeat(beats: readonly MyBeat[], beat: MyBeat): MyBeat[] {
  const saved = { ...beat, name: cleanName(beat.name) };
  const at = beats.findIndex((b) => sameName(b.name, saved.name));
  return at < 0 ? [...beats, saved] : beats.map((b, i) => (i === at ? saved : b));
}

/** Removes the beat saved under `name` (case doesn't matter). */
export function deleteBeat(beats: readonly MyBeat[], name: string): MyBeat[] {
  return beats.filter((b) => !sameName(b.name, name));
}

/** Own beats read back from storage; broken ones are dropped, and a name only counts once. */
export function parseMyBeats(text: string | null): MyBeat[] {
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  let beats: MyBeat[] = [];
  for (const item of data) {
    if (typeof item !== "object" || item === null) continue;
    const { name, loop, key } = item as Record<string, unknown>;
    if (typeof name !== "string" || cleanName(name) === "" || findBeat(beats, name)) continue;
    const parsed = parseLoop(loop);
    if (!parsed) continue;
    beats = putBeat(beats, { name, loop: parsed, key: parseKey(key) });
  }
  return beats;
}

/** Own beats saved in this browser; none if storage can't be read. */
export function loadMyBeats(): MyBeat[] {
  try {
    return parseMyBeats(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

/** Saves the list; returns false if the browser wouldn't store it. */
export function saveMyBeats(beats: readonly MyBeat[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(beats));
    return true;
  } catch {
    return false;
  }
}
