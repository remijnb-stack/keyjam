import { describe, expect, it } from "vitest";
import { formatSeconds, formatTone } from "./instrument";

describe("instrument sliders", () => {
  it("shows short times in ms and long ones in seconds", () => {
    expect(formatSeconds(0.002)).toBe("2 ms");
    expect(formatSeconds(0.35)).toBe("350 ms");
    expect(formatSeconds(1.2)).toBe("1.2 s");
  });

  it("shows Tone around the instrument as made", () => {
    expect(formatTone(0.5)).toBe("0%");
    expect(formatTone(0.7)).toBe("+40%");
    expect(formatTone(0.2)).toBe("−60%");
  });
});
