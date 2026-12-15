import { describe, expect, it } from "vitest";
import { encodeWav, foldTail, ringOutLength } from "./wav";

describe("foldTail", () => {
  it("adds what rings past the loop's end to its start", () => {
    const render = Float32Array.from([1, 2, 3, 4, 0.5, 0.25]);
    expect([...foldTail(render, 4)]).toEqual([1.5, 2.25, 3, 4]);
  });

  it("wraps a tail longer than the loop around more than once", () => {
    expect([...foldTail(Float32Array.from([1, 1, 1, 1, 1]), 2)]).toEqual([3, 2]);
  });
});

describe("ringOutLength", () => {
  it("keeps the song and its tail up to the last sound in any channel", () => {
    const left = Float32Array.from([1, 1, 0.5, 0, 0, 0]);
    const right = Float32Array.from([1, 1, 0, 0, 0.2, 0]);
    expect(ringOutLength([left, right], 2)).toBe(5);
    expect(ringOutLength([left], 2)).toBe(3);
  });

  it("never cuts into the song itself", () => {
    expect(ringOutLength([new Float32Array(6)], 4)).toBe(4);
  });
});

describe("encodeWav", () => {
  it("writes a 16-bit PCM header and interleaved, clipped samples", () => {
    const wav = encodeWav([Float32Array.from([0, 1, -1]), Float32Array.from([0.5, 2, -0.5])], 48000);
    const view = new DataView(wav);
    const text = (at: number) => String.fromCharCode(...new Uint8Array(wav, at, 4));
    expect([text(0), text(8), text(12), text(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(view.getUint32(4, true)).toBe(wav.byteLength - 8);
    expect(view.getUint16(22, true)).toBe(2); // channels
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(40, true)).toBe(3 * 2 * 2);
    const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));
    expect(samples).toEqual([0, 16384, 32767, 32767, -32768, -16384]);
  });
});
