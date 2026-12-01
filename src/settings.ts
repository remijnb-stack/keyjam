// Settings kept in this browser. Storage can be unavailable (private
// windows, blocked site data), so every read and write fails softly.

import { clampOffset } from "./audio/latency";
import { DEFAULT_KEY, SCALE_BY_ID, type ScaleId } from "./scales";

const OFFSET_KEY = "keyjam.latencyOffsetMs";
const KEY_KEY = "keyjam.key";

/** The piano's root note (0 = C .. 11 = B) and scale. */
export interface MusicalKey {
  root: number;
  scale: ScaleId;
}

/** A key read back from storage: each part checked, the default where it's broken. */
export function parseKey(saved: unknown): MusicalKey {
  if (typeof saved !== "object" || saved === null) return { ...DEFAULT_KEY };
  const { root, scale } = saved as Record<string, unknown>;
  const validRoot = typeof root === "number" && Number.isInteger(root) && root >= 0 && root < 12;
  const validScale = typeof scale === "string" && SCALE_BY_ID.has(scale as ScaleId);
  return { root: validRoot ? root : DEFAULT_KEY.root, scale: validScale ? (scale as ScaleId) : DEFAULT_KEY.scale };
}

export function loadKey(): MusicalKey {
  try {
    return parseKey(JSON.parse(localStorage.getItem(KEY_KEY) ?? "null"));
  } catch {
    return { ...DEFAULT_KEY };
  }
}

export function saveKey(key: MusicalKey): void {
  try {
    localStorage.setItem(KEY_KEY, JSON.stringify(key));
  } catch {
    // Not saved; the key still applies until the page reloads.
  }
}

export function loadOffset(): number {
  try {
    const value = Number(localStorage.getItem(OFFSET_KEY));
    return Number.isFinite(value) ? clampOffset(value) : 0;
  } catch {
    return 0;
  }
}

export function saveOffset(ms: number): void {
  try {
    localStorage.setItem(OFFSET_KEY, String(ms));
  } catch {
    // Not saved; the offset still applies until the page reloads.
  }
}
