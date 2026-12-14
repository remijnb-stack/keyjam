import { describe, expect, it } from "vitest";
import { frequency } from "../instruments";
import { pluckedString } from "./string";

/** The period in samples, found where the sound best matches itself shifted (autocorrelation). */
function measuredPeriod(samples: Float32Array, expected: number): number {
  const from = Math.round(expected * 20);
  const span = Math.round(expected * 40);
  const correlation = (lag: number) => {
    let sum = 0;
    for (let i = from; i < from + span; i++) sum += samples[i] * samples[i + lag];
    return sum;
  };
  let best = Math.round(expected);
  for (let lag = Math.floor(expected * 0.9); lag <= Math.ceil(expected * 1.1); lag++) {
    if (correlation(lag) > correlation(best)) best = lag;
  }
  // Between whole samples: fit a parabola through the peak and its neighbours.
  const [a, b, c] = [correlation(best - 1), correlation(best), correlation(best + 1)];
  return best + (a - c) / (2 * (a - 2 * b + c));
}

const rms = (samples: Float32Array, from: number, length: number) =>
  Math.sqrt(samples.slice(from, from + length).reduce((sum, x) => sum + x * x, 0) / length);

describe("plucked string", () => {
  it("is in tune, within 2 cents, from a low E on a guitar to a high C", () => {
    for (const sampleRate of [44_100, 48_000]) {
      for (const note of [40, 52, 64, 69, 76, 84]) {
        const hz = frequency(note);
        const samples = pluckedString(sampleRate, hz, 1, { decay: 4, brightness: 0.6 });
        const period = measuredPeriod(samples, sampleRate / hz);
        const cents = 1200 * Math.log2(sampleRate / period / hz);
        expect(Math.abs(cents), `note ${note} at ${sampleRate} Hz`).toBeLessThan(2);
      }
    }
  });

  it("starts at full scale and dies away over its decay time", () => {
    const rate = 48_000;
    const samples = pluckedString(rate, frequency(57), 2, { decay: 1, brightness: 0.6 });
    const window = rate / 50;
    expect(Math.max(...samples.slice(0, 1000).map(Math.abs))).toBeCloseTo(1, 5);
    const start = rms(samples, 0, window);
    expect(rms(samples, rate * 0.2, window) / start).toBeGreaterThan(0.05);
    expect(rms(samples, rate * 1, window) / start).toBeLessThan(0.003);
  });

  it("rings longer with a longer decay", () => {
    const rate = 44_100;
    const at = (decay: number) => rms(pluckedString(rate, 220, 1, { decay, brightness: 0.5 }), rate * 0.5, 2000);
    expect(at(3)).toBeGreaterThan(at(0.5) * 10);
  });

  it("ends in silence, so a held note never clicks off", () => {
    const samples = pluckedString(44_100, 110, 0.5, { decay: 8, brightness: 1 });
    expect(samples).toHaveLength(22_050);
    expect(samples[samples.length - 1]).toBe(0);
  });

  it("sounds the same every time", () => {
    const options = { decay: 2, brightness: 0.3 };
    expect(pluckedString(44_100, 330, 0.1, options)).toEqual(pluckedString(44_100, 330, 0.1, options));
  });
});
