import { describe, expect, it } from "vitest";
import {
  DELAY_FEEDBACK,
  delaySeconds,
  delayTailSeconds,
  driveCurve,
  driveMakeup,
  effectSend,
  MAX_DELAY_SECONDS,
  REVERB_SECONDS,
  reverbImpulse,
} from "./effects";

describe("drive", () => {
  it("bends the sound more as the amount rises", () => {
    // Value at a quiet input (a quarter of full scale), relative to the peak.
    const quiet = (amount: number) => {
      const curve = driveCurve(amount, 1025);
      return curve[640] / curve[1024];
    };
    expect(quiet(0.1)).toBeLessThan(0.4);
    expect(quiet(0.5)).toBeGreaterThan(quiet(0.1));
    expect(quiet(1)).toBeGreaterThan(0.95);
  });

  it("stays symmetric, silent at silence, and at most full scale", () => {
    for (const amount of [0.1, 0.5, 1]) {
      const curve = driveCurve(amount, 1025);
      expect(curve[512]).toBeCloseTo(0);
      expect(curve[0]).toBeCloseTo(-curve[1024]);
      expect(Math.max(...curve.map(Math.abs))).toBeLessThanOrEqual(1);
    }
  });

  it("turns a driven sound down to make up for it being louder", () => {
    expect(driveMakeup(0)).toBe(1);
    expect(driveMakeup(0.5)).toBeLessThan(driveMakeup(0.2));
    expect(driveMakeup(1)).toBeCloseTo(0.4);
    expect(driveCurve(1, 1025)[1024]).toBeCloseTo(0.4);
  });
});

describe("reverb", () => {
  const [left, right] = reverbImpulse(8000);
  const rms = (data: Float32Array, from: number, to: number) =>
    Math.sqrt(data.slice(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from));

  it("rings for the room's length, in stereo", () => {
    expect(left.length).toBe(Math.round(REVERB_SECONDS * 8000));
    expect(right.length).toBe(left.length);
    expect(left).not.toEqual(right);
  });

  it("dies away", () => {
    const tenth = left.length / 10;
    expect(rms(left, tenth * 9, tenth * 10)).toBeLessThan(rms(left, 0, tenth) / 100);
  });

  it("sounds the same every time", () => {
    expect(reverbImpulse(8000)[0]).toEqual(left);
  });

  it("sends nothing at 0 and all of the sound at 1", () => {
    expect(effectSend(0)).toBe(0);
    expect(effectSend(1)).toBe(1);
  });
});

describe("delay", () => {
  it("echoes a dotted eighth after the sound", () => {
    expect(delaySeconds(60)).toBe(0.75);
    expect(delaySeconds(120)).toBe(0.375);
  });

  it("stays inside the delay line at the slowest tempos", () => {
    expect(delaySeconds(20)).toBe(MAX_DELAY_SECONDS);
  });

  it("lets the echoes die away to -60 dB", () => {
    const tail = delayTailSeconds(120);
    const echoes = tail / delaySeconds(120);
    expect(DELAY_FEEDBACK ** echoes).toBeLessThanOrEqual(0.001);
    expect(DELAY_FEEDBACK ** (echoes - 1)).toBeGreaterThan(0.001);
  });
});
