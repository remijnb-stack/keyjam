import { describe, expect, it } from "vitest";
import { cOf, envelopeAt, frequency, isBlack, noteName, OCTAVES, PATCHES, SYNTH_SOUNDS } from "./instruments";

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
    expect(SYNTH_SOUNDS).toHaveLength(10);
    expect(new Set(SYNTH_SOUNDS.map((s) => s.id)).size).toBe(10);
  });

  it("starts each instrument inside its octave range", () => {
    for (const { id } of SYNTH_SOUNDS) {
      const { start, min, max } = OCTAVES[id];
      expect(min).toBeLessThanOrEqual(start);
      expect(start).toBeLessThanOrEqual(max);
    }
  });

  it("keeps every partial below the Nyquist frequency of a 44.1 kHz device, up to the top key on a phone", () => {
    for (const { id } of SYNTH_SOUNDS) {
      // The phone shows two octaves and the C above them.
      const top = frequency(cOf(OCTAVES[id].max) + 24);
      const ratio = Math.max(...PATCHES[id].oscillators.map((o) => o.ratio));
      expect(top * ratio, id).toBeLessThan(22_050);
    }
  });
});

describe("envelopeAt", () => {
  const patch = { ...PATCHES.pad, attack: 0.5, decay: 0.3, sustain: 0.6 };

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
    expect(envelopeAt(PATCHES.pluck, 5)).toBeCloseTo(0, 6);
  });
});
