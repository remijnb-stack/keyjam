import { describe, expect, it } from "vitest";
import { chordFor, chordSteps, degreeAt } from "./chords";

const C_MAJOR = { root: 0, scale: "major" as const };
const A_MINOR = { root: 9, scale: "minor" as const };
const A_MINOR_PENTA = { root: 9, scale: "minor-pentatonic" as const };

const names = (key: typeof C_MAJOR | typeof A_MINOR | typeof A_MINOR_PENTA, seventh = false) =>
  Array.from({ length: 10 }, (_, d) => chordFor(key, d, seventh).name);

describe("chords", () => {
  it("builds the seven chords of a major key, and the first three again", () => {
    expect(names(C_MAJOR)).toEqual(["C", "Dm", "Em", "F", "G", "Am", "Bdim", "C", "Dm", "Em"]);
  });

  it("builds the chords of a minor key", () => {
    expect(names(A_MINOR)).toEqual(["Am", "Bdim", "C", "Dm", "Em", "F", "G", "Am", "Bdim", "C"]);
  });

  it("takes a pentatonic key's chords from the scale it comes from", () => {
    expect(chordSteps("minor-pentatonic")).toEqual(chordSteps("minor"));
    expect(names(A_MINOR_PENTA)).toEqual(names(A_MINOR));
  });

  it("names seventh chords", () => {
    expect(names(C_MAJOR, true).slice(0, 7)).toEqual(["Cmaj7", "Dm7", "Em7", "Fmaj7", "G7", "Am7", "Bm7♭5"]);
  });

  it("keeps every chord within one octave from the lowest C, the upper three an octave up", () => {
    for (let d = 0; d < 10; d++) {
      const { notes } = chordFor(A_MINOR, d, true);
      const low = d >= 7 ? 12 : 0;
      for (const n of notes) expect(n >= low && n < low + 12).toBe(true);
    }
    expect(chordFor(A_MINOR, 0).notes).toEqual([0, 4, 9]); // Am as C E A
    expect(chordFor(C_MAJOR, 4).notes).toEqual([2, 7, 11]); // G as D G B
    expect(chordFor(C_MAJOR, 7).notes).toEqual([12, 16, 19]);
    expect(chordFor(C_MAJOR, 0, true).notes).toEqual([0, 4, 7, 11]);
  });

  it("plays a chord on each white key and none on the black keys", () => {
    expect([0, 2, 4, 5, 7, 9, 11, 12, 14, 16].map(degreeAt)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const black of [1, 3, 6, 8, 10, 13, 15]) expect(degreeAt(black)).toBeNull();
  });
});
