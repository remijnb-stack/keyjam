import { describe, expect, it } from "vitest";
import { driveCurve } from "./softClip";

describe("drive curve", () => {
  it("leaves silence silent and full scale at full scale, the same both ways", () => {
    const curve = driveCurve(4, 1025);
    expect(curve[512]).toBeCloseTo(0);
    expect(curve[0]).toBeCloseTo(-1);
    expect(curve[1024]).toBeCloseTo(1);
    expect(curve[100]).toBeCloseTo(-curve[924]);
  });

  it("makes quiet sounds louder the more it's driven, which squares loud ones off", () => {
    const quiet = (drive: number) => driveCurve(drive, 1025)[512 + 26]; // input about 0.05
    expect(quiet(2)).toBeGreaterThan(0.05 * 1.8);
    expect(quiet(7)).toBeGreaterThan(quiet(2) * 2);
  });
});
