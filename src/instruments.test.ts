import { describe, expect, it } from "vitest";
import { cOf, frequency, isBlack, noteName } from "./instruments";

describe("notes", () => {
  it("numbers notes as MIDI does: C4 (middle C) is 60", () => {
    expect(cOf(4)).toBe(60);
    expect(noteName(60)).toBe("C4");
    expect(noteName(cOf(2) + 6)).toBe("F♯2");
  });

  it("tunes A4 to 440 Hz, an octave up doubles", () => {
    expect(frequency(69)).toBe(440);
    expect(frequency(81)).toBe(880);
  });

  it("knows the black keys", () => {
    expect([60, 61, 62, 63, 64, 65, 66].map(isBlack)).toEqual([false, true, false, true, false, false, true]);
  });
});
