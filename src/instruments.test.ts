import { describe, expect, it } from "vitest";
import { cOf, envelopeAt, frequency, INSTRUMENT_IDS, isBlack, noteName, tremoloGain } from "./instruments";
import { SYNTH_SOUNDS } from "./synthSounds";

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

describe("instruments", () => {
  it("has ten, one for each number key", () => {
    expect(INSTRUMENT_IDS).toHaveLength(10);
    expect(new Set(INSTRUMENT_IDS).size).toBe(10);
  });
});

describe("envelopeAt", () => {
  const patch = { ...SYNTH_SOUNDS.pad.patch, attack: 0.5, decay: 0.3, sustain: 0.6 };

  it("is silent before the note and rises in a straight line during the attack", () => {
    expect(envelopeAt(patch, 0)).toBe(0);
    expect(envelopeAt(patch, -1)).toBe(0);
    expect(envelopeAt(patch, 0.25)).toBeCloseTo(0.5);
  });

  it("peaks at the end of the attack and then falls to the sustain level", () => {
    expect(envelopeAt(patch, 0.5)).toBeCloseTo(1);
    // One time constant (decay / 3) later it has gone 63% of the way down.
    expect(envelopeAt(patch, 0.6)).toBeCloseTo(0.6 + 0.4 * Math.exp(-1));
    expect(envelopeAt(patch, 10)).toBeCloseTo(0.6);
  });

  it("dies away for sounds without sustain", () => {
    expect(envelopeAt(SYNTH_SOUNDS.pluck.patch, 5)).toBeCloseTo(0, 6);
  });
});

describe("tremoloGain", () => {
  it("swings the volume between 1 - depth and 1", () => {
    for (const depth of [0, 0.3, 0.5, 1]) {
      const { base, swing } = tremoloGain(depth);
      expect(base + swing).toBeCloseTo(1);
      expect(base - swing).toBeCloseTo(1 - depth);
    }
  });
});
