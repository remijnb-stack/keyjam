// The player's own beats: the whole loop as it was (layers, mute and solo,
// tempo, loop length, metronome) with the piano's key, under a name. Kept in
// this browser apart from the session; anything read back is checked field
// by field, like the session is.

import type { SavedLoop } from "./looper/looper";
import { type MusicalKey, parseKey } from "./settings";
import { parseLoop } from "./storage";

const KEY = "keyjam.beats.v1";
export const MAX_NAME_LENGTH = 40;

export interface MyBeat {
  name: string;
  loop: SavedLoop;
  key: MusicalKey;
}

/** A name as it's kept: trimmed, single spaces, at most 40 characters. Empty means no name. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH).trim();
}

const sameName = (a: string, b: string) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();

export function findBeat(beats: readonly MyBeat[], name: string): MyBeat | undefined {
  return beats.find((beat) => sameName(beat.name, name));
}

/** Adds a beat at the end, or replaces the one with the same name where it is. */
export function withBeat(beats: readonly MyBeat[], beat: MyBeat): MyBeat[] {
  const named = { ...beat, name: cleanName(beat.name) };
  return findBeat(beats, beat.name) ? beats.map((b) => (sameName(b.name, beat.name) ? named : b)) : [...beats, named];
}

export function withoutBeat(beats: readonly MyBeat[], name: string): MyBeat[] {
  return beats.filter((beat) => !sameName(beat.name, name));
}

/** Own beats from stored text; broken entries and repeated names are dropped. */
export function parseMyBeats(text: string | null): MyBeat[] {
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const beats: MyBeat[] = [];
  for (const entry of data) {
    if (typeof entry !== "object" || entry === null) continue;
    const { name, loop, key } = entry as Record<string, unknown>;
    const clean = typeof name === "string" ? cleanName(name) : "";
    const parsed = parseLoop(loop);
    if (!clean || !parsed || findBeat(beats, clean)) continue;
    beats.push({ name: clean, loop: parsed, key: parseKey(key) });
  }
  return beats;
}

export function loadMyBeats(): MyBeat[] {
  try {
    return parseMyBeats(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

/** False when the browser wouldn't store them (private window, storage full). */
export function saveMyBeats(beats: readonly MyBeat[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(beats));
    return true;
  } catch {
    return false;
  }
}
