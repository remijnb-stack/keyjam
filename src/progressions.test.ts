import { describe, expect, it } from "vitest";
import { chordNames, fromPreset, layOut, parseProgression, PRESETS, presetsFor, roman, slotAt, withSlot } from "./progressions";

const C_MAJOR = { root: 0, scale: "major" as const };
const A_MINOR_PENTA = { root: 9, scale: "minor-pentatonic" as const };
const preset = (name: string) => fromPreset(PRESETS.find((p) => p.name === name)!);

describe("progressions", () => {
  it("offers six major ones in a major key and six minor ones otherwise", () => {
    expect(presetsFor(C_MAJOR).map((p) => p.name)).toEqual(["Pop", "Fifties", "Sensitive", "Rock", "Jazz", "Canon"]);
    expect(presetsFor(A_MINOR_PENTA)).toHaveLength(6);
    expect(presetsFor(A_MINOR_PENTA).every((p) => p.family === "minor")).toBe(true);
  });

  it("names the chords in the key", () => {
    expect(chordNames(preset("Pop"), C_MAJOR)).toBe("C G Am F");
    expect(chordNames(preset("Epic"), A_MINOR_PENTA)).toBe("Am F C G");
    expect(chordNames(preset("Jazz"), C_MAJOR)).toBe("Dm7 G7 Cmaj7 Cmaj7");
  });

  it("writes Roman numerals by chord quality", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => roman(C_MAJOR, d))).toEqual(["I", "ii", "iii", "IV", "V", "vi", "vii°"]);
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => roman(A_MINOR_PENTA, d))).toEqual(["i", "ii°", "III", "iv", "v", "VI", "VII"]);
  });

  it("gives each chord a bar in a 4-bar loop, and repeats it in 8 bars", () => {
    expect(layOut(preset("Pop"), 16).map((s) => [s.degree, s.start, s.beats])).toEqual([[0, 0, 4], [4, 4, 4], [5, 8, 4], [3, 12, 4]]);
    const eight = layOut(preset("Pop"), 32);
    expect(eight).toHaveLength(8);
    expect(eight[4]).toMatchObject({ degree: 0, start: 16 });
  });

  it("makes the chords shorter when the loop is shorter than the progression", () => {
    expect(layOut(preset("Pop"), 8).map((s) => [s.start, s.beats])).toEqual([[0, 2], [2, 2], [4, 2], [6, 2]]);
    expect(layOut(preset("Canon"), 4).every((s) => s.beats === 0.5)).toBe(true);
  });

  it("repeats a two-chord progression and cuts it off at the loop end", () => {
    expect(layOut(preset("Deep"), 16).map((s) => s.degree)).toEqual([0, 3, 0, 3]);
    expect(layOut({ name: "x", chords: [{ degree: 0, seventh: false, beats: 12 }] }, 16).map((s) => s.beats)).toEqual([12, 4]);
  });

  it("finds the chord playing at a beat", () => {
    const slots = layOut(preset("Pop"), 16);
    expect([0, 3.9, 4, 15.99, 16, 20].map((b) => slotAt(slots, b, 16))).toEqual([0, 0, 1, 3, 0, 1]);
    expect(slotAt([], 0, 16)).toBe(-1);
  });

  it("changes one slot and makes the progression the player's own", () => {
    const changed = withSlot(preset("Deep"), 16, 2, 5);
    expect(changed.name).toBe("Own");
    expect(changed.chords.map((c) => c.degree)).toEqual([0, 3, 5, 3]);
  });

  it("reads a saved progression back, dropping what's broken", () => {
    expect(parseProgression(null)).toBeNull();
    expect(parseProgression({ name: "Pop", chords: [] })).toBeNull();
    expect(parseProgression({ name: "Pop", chords: [{ degree: 9, beats: 4 }, { degree: 1, beats: 2, seventh: true }] })).toEqual({
      name: "Pop",
      chords: [{ degree: 1, seventh: true, beats: 2 }],
    });
  });
});
