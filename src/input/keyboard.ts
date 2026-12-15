// Turns a key press into an app action. Pure, so the key map can be tested.
// In drum mode the 4x4 keys play pads; in piano mode the middle rows are a
// piano keyboard, as in GarageBand's Musical Typing, and the number keys
// pick the instrument; C turns chord help on and off,
// V follows the chord guide.

import { INSTRUMENT_IDS, type InstrumentId } from "../instruments";

export type Mode = "drums" | "piano";

export type Action =
  | { type: "pad"; padId: string }
  | { type: "note"; offset: number }
  | { type: "octave"; delta: number }
  | { type: "instrument"; instrument: InstrumentId }
  | { type: "chords" }
  | { type: "follow" }
  | { type: "mode" }
  | { type: "select"; padId: string }
  | { type: "record" }
  | { type: "play" }
  | { type: "dropLast" }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "metronome" }
  | { type: "beats" }
  | { type: "delete" }
  | { type: "tempo"; delta: number }
  | { type: "transpose"; semitones: number };

export interface KeyPress {
  code: string;
  repeat: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** Piano keys and their note, in semitones above the lowest C on screen. */
export const PIANO_KEYS: { code: string; label: string; offset: number }[] = [
  ["KeyA", "A"], ["KeyW", "W"], ["KeyS", "S"], ["KeyE", "E"], ["KeyD", "D"], ["KeyF", "F"], ["KeyT", "T"],
  ["KeyG", "G"], ["KeyY", "Y"], ["KeyH", "H"], ["KeyU", "U"], ["KeyJ", "J"], ["KeyK", "K"], ["KeyO", "O"],
  ["KeyL", "L"], ["KeyP", "P"], ["Semicolon", ";"],
].map(([code, label], offset) => ({ code, label, offset }));

const PIANO_OFFSET_BY_CODE = new Map(PIANO_KEYS.map((k) => [k.code, k.offset]));

/** In piano mode 1–9 and 0 pick the instruments, in menu order. */
export const INSTRUMENT_KEYS: { code: string; label: string; instrument: InstrumentId }[] = INSTRUMENT_IDS.map((instrument, i) => {
  const digit = String((i + 1) % 10);
  return { code: `Digit${digit}`, label: digit, instrument };
});

const INSTRUMENT_BY_CODE = new Map(INSTRUMENT_KEYS.map((k) => [k.code, k.instrument]));

export function actionForKey(
  key: KeyPress,
  padIdForCode: (code: string) => string | undefined,
  mode: Mode = "drums",
): Action | null {
  // Ctrl+Z (Cmd+Z on a Mac) undoes; other browser and system shortcuts (Ctrl+R, Cmd+W, ...) are left alone.
  if (key.ctrlKey || key.metaKey || key.altKey) {
    const undo = key.code === "KeyZ" && !key.shiftKey && !key.altKey && (key.ctrlKey || key.metaKey);
    return undo ? { type: "undo" } : null;
  }

  // Holding an arrow keeps changing the tempo; holding anything else does nothing.
  if (key.code === "ArrowUp" || key.code === "ArrowDown") {
    const step = key.shiftKey ? 10 : 1;
    return { type: "tempo", delta: key.code === "ArrowUp" ? step : -step };
  }
  if (key.repeat) return null;

  // Left and right transpose every note in the loop a semitone, or an octave with Shift.
  if (key.code === "ArrowLeft" || key.code === "ArrowRight") {
    const step = key.shiftKey ? 12 : 1;
    return { type: "transpose", semitones: key.code === "ArrowRight" ? step : -step };
  }

  switch (key.code) {
    case "Space":
      return { type: "record" };
    case "Enter":
    case "NumpadEnter":
      return { type: "play" };
    case "Backspace":
      return { type: "dropLast" };
    case "Delete":
      return { type: "delete" };
    case "Escape":
      return { type: "clear" };
    case "KeyM":
      return { type: "metronome" };
    case "Tab":
      return { type: "mode" };
    case "KeyB":
      return { type: "beats" };
  }

  if (mode === "piano") {
    const offset = PIANO_OFFSET_BY_CODE.get(key.code);
    if (offset !== undefined) return { type: "note", offset };
    if (key.code === "KeyZ") return { type: "octave", delta: -1 };
    if (key.code === "KeyX") return { type: "octave", delta: 1 };
    if (key.code === "KeyC") return { type: "chords" };
    if (key.code === "KeyV") return { type: "follow" };
    const instrument = INSTRUMENT_BY_CODE.get(key.code);
    return instrument ? { type: "instrument", instrument } : null;
  }

  // Shift+pad key selects the pad to change its sound.
  const padId = padIdForCode(key.code);
  if (!padId) return null;
  return key.shiftKey ? { type: "select", padId } : { type: "pad", padId };
}
