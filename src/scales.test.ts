import { describe, expect, it } from "vitest";
import { placeInKey } from "./scales";

const place = (notes: number[], root: number, scale: Parameters<typeof placeInKey>[2]) =>
  notes.map((note) => placeInKey(note, root, scale));

describe("placeInKey", () => {
  it("finds C major's white keys, with C as the root in every octave", () => {
    expect(place([60, 61, 62, 63, 64, 65, 66, 67, 69, 71, 72], 0, "major")).toEqual([
      "root", "out", "in", "out", "in", "in", "out", "in", "in", "in", "root",
    ]);
    expect(placeInKey(36, 0, "major")).toBe("root");
  });

  it("knows the minor scale and the minor pentatonic", () => {
    // A minor: A B C D E F G
    expect(place([57, 59, 60, 61, 62, 64, 65, 67, 68], 9, "minor")).toEqual([
      "root", "in", "in", "out", "in", "in", "in", "in", "out",
    ]);
    // A minor pentatonic: A C D E G
    expect(place([57, 59, 60, 62, 64, 65, 67], 9, "minor-pentatonic")).toEqual(["root", "out", "in", "in", "in", "out", "in"]);
  });

  it("works for notes below the root", () => {
    expect(placeInKey(55, 7, "major")).toBe("root"); // G3 in G major
    expect(placeInKey(54, 7, "major")).toBe("in"); // F♯3
  });
});
