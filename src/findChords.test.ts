import { describe, expect, it } from "vitest";
import { findChords, pitchWeights, type RiffNote } from "./findChords";
import type { MusicalKey } from "./settings";

const C_MAJOR = { root: 0, scale: "major" as const };
const A_MINOR_PENTA = { root: 9, scale: "minor-pentatonic" as const };

/** Notes from [midi, beat, length]. */
const riff = (...notes: [number, number, number][]): RiffNote[] => notes.map(([note, beat, length]) => ({ note, beat, length, velocity: 1 }));
const degrees = (notes: RiffNote[], key: MusicalKey = C_MAJOR, beats = 16) => findChords(notes, key, beats)?.chords.map((c) => [c.degree, c.beats]);

describe("findChords", () => {
  it("finds nothing without notes", () => {
    expect(findChords([], C_MAJOR, 16)).toBeNull();
  });

  it("picks a chord per bar from the arpeggios of C G Am F", () => {
    const notes = riff(
      [60, 0, 1], [64, 1, 1], [67, 2, 1], [64, 3, 1], // C E G E
      [67, 4, 1], [71, 5, 1], [74, 6, 1], [71, 7, 1], // G B D B
      [69, 8, 1], [72, 9, 1], [76, 10, 1], [72, 11, 1], // A C E C
      [65, 12, 1], [69, 13, 1], [72, 14, 1], [69, 15, 1], // F A C A
    );
    expect(degrees(notes)).toEqual([[0, 4], [4, 4], [5, 4], [3, 4]]);
    expect(findChords(notes, C_MAJOR, 16)?.name).toBe("Own");
  });

  it("lets long notes on the beat outweigh passing notes", () => {
    // A long C on the downbeat, a quick D and B passing: still C.
    const notes = riff([60, 0, 3], [62, 3, 0.25], [71, 3.5, 0.25], [64, 3.75, 0.25]);
    expect(degrees(notes, C_MAJOR, 4)).toEqual([[0, 4]]);
  });

  it("splits a bar in two when the halves clearly want different chords", () => {
    const halves = riff([60, 0, 2], [64, 0, 2], [65, 2, 2], [69, 2, 2]); // C E | F A
    expect(degrees(halves, C_MAJOR, 4)).toEqual([[0, 2], [3, 2]]);
    // Only a hint of change (a passing F): one chord.
    expect(degrees(riff([60, 0, 2], [64, 0, 2], [67, 2, 1.5], [65, 3.5, 0.5]), C_MAJOR, 4)).toEqual([[0, 4]]);
  });

  it("keeps the chord before for a bar without notes, I for the first", () => {
    const notes = riff([67, 4, 2], [71, 5, 1], [74, 6, 2]); // bar 1 empty, bar 2 G
    expect(degrees(notes, C_MAJOR, 12)).toEqual([[0, 4], [4, 4], [4, 4]]);
  });

  it("uses a pentatonic key's full scale", () => {
    const notes = riff([69, 0, 2], [72, 2, 2], [62, 4, 2], [65, 6, 2], [74, 6, 2]); // A C | D F
    expect(degrees(notes, A_MINOR_PENTA, 8)).toEqual([[0, 4], [3, 4]]);
  });

  it("counts a note running past the loop end at the start", () => {
    const w = pitchWeights(riff([60, 3, 2]), 0, 4, 4);
    expect(w[0]).toBeCloseTo(1 * 1.5 + 1); // 1 beat from its start on beat 4 (accented), 1 beat wrapped to the start
  });
});
