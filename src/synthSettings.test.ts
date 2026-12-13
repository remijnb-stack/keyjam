import { describe, expect, it } from "vitest";
import { PATCHES, SYNTH_SOUNDS } from "./instruments";
import {
  ATTACK_RANGE,
  cleanSynthSettings,
  DEFAULT_INSTRUMENTS,
  defaultSynthSettings,
  fromLogPosition,
  RELEASE_RANGE,
  shapePatch,
  toLogPosition,
  toneFactor,
} from "./synthSettings";

describe("synth settings", () => {
  it("leaves every instrument as it was made by default", () => {
    for (const { id } of SYNTH_SOUNDS) {
      expect(shapePatch(PATCHES[id], DEFAULT_INSTRUMENTS[id]), id).toEqual(PATCHES[id]);
    }
  });

  it("starts every instrument's attack and release inside the slider ranges", () => {
    for (const { id } of SYNTH_SOUNDS) {
      const { attack, release } = defaultSynthSettings(id);
      expect(attack).toBeGreaterThanOrEqual(ATTACK_RANGE.min);
      expect(attack).toBeLessThanOrEqual(ATTACK_RANGE.max);
      expect(release).toBeGreaterThanOrEqual(RELEASE_RANGE.min);
      expect(release).toBeLessThanOrEqual(RELEASE_RANGE.max);
    }
  });

  it("moves the filter two octaves either way with Tone", () => {
    expect(toneFactor(0)).toBe(0.25);
    expect(toneFactor(0.5)).toBe(1);
    expect(toneFactor(1)).toBe(4);
    const dull = shapePatch(PATCHES.lead, { ...DEFAULT_INSTRUMENTS.lead, tone: 0 });
    expect(dull.filter).toMatchObject({ from: 1500, to: 600 });
  });

  it("keeps the filter inside what we can hear", () => {
    const bright = shapePatch(PATCHES.bells, { ...DEFAULT_INSTRUMENTS.bells, tone: 1 });
    expect(bright.filter.from).toBe(20_000);
  });

  it("sets attack and release, and scales the volume around the instrument as made", () => {
    const shaped = shapePatch(PATCHES.pad, { tone: 0.5, attack: 1.5, release: 3, volume: 0.4, drive: 0, reverb: 0, delay: 0 });
    expect(shaped).toMatchObject({ attack: 1.5, release: 3, level: PATCHES.pad.level / 2 });
  });

  it("adds drive and reverb only when they're turned up", () => {
    const shaped = shapePatch(PATCHES.lead, { ...DEFAULT_INSTRUMENTS.lead, drive: 0.6, reverb: 0.3, delay: 0.5 });
    expect(shaped).toMatchObject({ drive: 0.6, reverb: 0.3, delay: 0.5 });
    expect(shapePatch(PATCHES.lead, DEFAULT_INSTRUMENTS.lead)).not.toHaveProperty("drive");
    expect(shapePatch(PATCHES.lead, DEFAULT_INSTRUMENTS.lead)).not.toHaveProperty("reverb");
    expect(shapePatch(PATCHES.lead, DEFAULT_INSTRUMENTS.lead)).not.toHaveProperty("delay");
  });

  it("clamps settings to their ranges, and replaces what isn't a number with the default", () => {
    expect(cleanSynthSettings("lead", { tone: 2, attack: 0, release: 99, volume: -1, drive: 5, reverb: -1, delay: 2 })).toEqual({
      tone: 1,
      attack: ATTACK_RANGE.min,
      release: RELEASE_RANGE.max,
      volume: 0,
      drive: 1,
      reverb: 0,
      delay: 1,
    });
    expect(
      cleanSynthSettings("pad", { tone: NaN, attack: NaN, release: Infinity, volume: NaN, drive: NaN, reverb: NaN, delay: NaN }),
    ).toEqual(defaultSynthSettings("pad"));
  });
});

describe("log sliders", () => {
  it("spreads the range evenly in ratio", () => {
    expect(fromLogPosition(0, 0.002, 2)).toBeCloseTo(0.002);
    expect(fromLogPosition(0.5, 0.002, 2)).toBeCloseTo(0.0632, 3);
    expect(fromLogPosition(1, 0.002, 2)).toBeCloseTo(2);
  });

  it("goes back to the same position", () => {
    for (const position of [0, 0.25, 0.6, 1]) {
      expect(toLogPosition(fromLogPosition(position, 0.02, 4), 0.02, 4)).toBeCloseTo(position);
    }
  });

  it("stays on the slider for values outside it", () => {
    expect(toLogPosition(0.0001, 0.02, 4)).toBe(0);
    expect(toLogPosition(100, 0.02, 4)).toBe(1);
  });
});
