import { describe, expect, it } from "vitest";
import { PAD_BY_CODE } from "../kit";
import { actionForKey, type KeyPress } from "./keyboard";

const press = (code: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  code,
  repeat: false,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...extra,
});

const action = (key: KeyPress, mode: "drums" | "piano" = "drums") =>
  actionForKey(key, (code) => PAD_BY_CODE.get(code)?.id, mode);

describe("actionForKey", () => {
  it("plays the pad under each key of the 4x4 grid", () => {
    expect(action(press("KeyZ"))).toEqual({ type: "pad", padId: "kick" });
    expect(action(press("KeyC"))?.type).toBe("pad");
    expect(action(press("KeyV"), "piano")).toEqual({ type: "follow" });
    expect(action(press("KeyV"))?.type).toBe("pad");
    expect(action(press("KeyQ"))).toEqual({ type: "pad", padId: "hat-closed" });
    expect(action(press("Digit1"))).toEqual({ type: "pad", padId: "cymbal" });
  });

  it("selects a pad with Shift+key", () => {
    expect(action(press("KeyZ", { shiftKey: true }))).toEqual({ type: "select", padId: "kick" });
  });

  it("maps the looper controls", () => {
    expect(action(press("Space"))).toEqual({ type: "record" });
    expect(action(press("Enter"))).toEqual({ type: "play" });
    expect(action(press("Backspace"))).toEqual({ type: "dropLast" });
    expect(action(press("Delete"))).toEqual({ type: "delete" });
    expect(action(press("Escape"))).toEqual({ type: "clear" });
    expect(action(press("KeyM"))).toEqual({ type: "metronome" });
  });

  it("changes the tempo by 1, or 10 with Shift, also while held", () => {
    expect(action(press("ArrowUp"))).toEqual({ type: "tempo", delta: 1 });
    expect(action(press("ArrowDown", { shiftKey: true }))).toEqual({ type: "tempo", delta: -10 });
    expect(action(press("ArrowUp", { repeat: true }))).toEqual({ type: "tempo", delta: 1 });
  });

  it("transposes a semitone with ← →, or an octave with Shift, in both modes, not while held", () => {
    expect(action(press("ArrowRight"))).toEqual({ type: "transpose", semitones: 1 });
    expect(action(press("ArrowLeft", { shiftKey: true }))).toEqual({ type: "transpose", semitones: -12 });
    expect(action(press("ArrowLeft"), "piano")).toEqual({ type: "transpose", semitones: -1 });
    expect(action(press("ArrowRight", { repeat: true }))).toBeNull();
  });

  it("ignores held keys, so a pad doesn't machine-gun", () => {
    expect(action(press("KeyZ", { repeat: true }))).toBeNull();
    expect(action(press("Space", { repeat: true }))).toBeNull();
  });

  it("undoes with Ctrl+Z or Cmd+Z, also held", () => {
    expect(action(press("KeyZ", { ctrlKey: true }))).toEqual({ type: "undo" });
    expect(action(press("KeyZ", { metaKey: true }))).toEqual({ type: "undo" });
    expect(action(press("KeyZ", { ctrlKey: true, repeat: true }))).toEqual({ type: "undo" });
    expect(action(press("KeyZ", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("leaves browser shortcuts alone", () => {
    expect(action(press("KeyR", { ctrlKey: true }))).toBeNull();
    expect(action(press("KeyW", { metaKey: true }))).toBeNull();
  });

  it("opens and closes the Beats block with B, in drum and piano mode", () => {
    expect(action(press("KeyB"))).toEqual({ type: "beats" });
    expect(action(press("KeyB"), "piano")).toEqual({ type: "beats" });
    expect(action(press("KeyB", { repeat: true }))).toBeNull();
  });

  it("ignores keys without a job", () => {
    expect(action(press("KeyP"))).toBeNull();
  });
});

describe("piano mode", () => {
  it("plays notes on the middle rows, as in Musical Typing", () => {
    expect(action(press("KeyA"), "piano")).toEqual({ type: "note", offset: 0 });
    expect(action(press("KeyW"), "piano")).toEqual({ type: "note", offset: 1 });
    expect(action(press("KeyK"), "piano")).toEqual({ type: "note", offset: 12 });
    expect(action(press("Semicolon"), "piano")).toEqual({ type: "note", offset: 16 });
  });

  it("moves the octave with Z and X instead of playing pads", () => {
    expect(action(press("KeyZ"), "piano")).toEqual({ type: "octave", delta: -1 });
    expect(action(press("KeyX"), "piano")).toEqual({ type: "octave", delta: 1 });
    expect(action(press("KeyB"), "piano")).toEqual({ type: "beats" });
  });

  it("turns chord help on and off with C, and Shift still plays a key (a seventh chord in chord mode)", () => {
    expect(action(press("KeyC"), "piano")).toEqual({ type: "chords" });
    expect(action(press("KeyC"))?.type).toBe("pad");
    expect(action(press("KeyV"), "piano")).toEqual({ type: "follow" });
    expect(action(press("KeyV"))?.type).toBe("pad");
    expect(action(press("KeyA", { shiftKey: true }), "piano")).toEqual({ type: "note", offset: 0 });
  });

  it("keeps the looper keys, and Tab switches between drums and piano", () => {
    expect(action(press("Space"), "piano")).toEqual({ type: "record" });
    expect(action(press("KeyM"), "piano")).toEqual({ type: "metronome" });
    expect(action(press("Tab"), "piano")).toEqual({ type: "mode" });
    expect(action(press("Tab"))).toEqual({ type: "mode" });
  });

  it("picks the instrument with 1–9 and 0, instead of playing pads", () => {
    expect(action(press("Digit1"), "piano")).toEqual({ type: "instrument", instrument: "bass" });
    expect(action(press("Digit2"), "piano")).toEqual({ type: "instrument", instrument: "lead" });
    expect(action(press("Digit9"), "piano")).toEqual({ type: "instrument", instrument: "sub" });
    expect(action(press("Digit0"), "piano")).toEqual({ type: "instrument", instrument: "acid" });
    expect(action(press("Digit1", { repeat: true }), "piano")).toBeNull();
  });

  it("doesn't restart a held note", () => {
    expect(action(press("KeyA", { repeat: true }), "piano")).toBeNull();
  });
});
