import { describe, expect, it } from "vitest";
import { Looper } from "./looper/looper";
import { cleanName, findBeat, type MyBeat, parseMyBeats, withBeat, withoutBeat } from "./myBeats";
import { DEFAULT_KEY } from "./scales";

const G_MAJOR = { root: 7, scale: "major" as const };

function recordedLoop() {
  const looper = new Looper();
  looper.bpm = 100;
  looper.bars = 1;
  looper.metronome = false;
  looper.toggleRecord(0);
  looper.hit("kick", looper.timeAt(0));
  looper.noteOn("a", "epiano", 55, looper.timeAt(1));
  looper.noteOff("a", looper.timeAt(2));
  looper.toggleRecord(looper.timeAt(3));
  looper.toggleMute(looper.layers[0].id);
  return looper.exportLoop();
}

const beat = (name: string): MyBeat => ({ name, loop: recordedLoop(), key: G_MAJOR });

describe("my beats", () => {
  it("keeps the whole loop with its key, and reads it back unchanged", () => {
    const saved = [beat("Sunday"), beat("Night")];
    const read = parseMyBeats(JSON.stringify(saved));
    expect(read).toEqual(saved);
    expect(read[0].loop).toMatchObject({ bpm: 100, bars: 1, metronome: false });
    expect(read[0].loop.layers[0]).toMatchObject({ name: "Layer 1", muted: true });
  });

  it("saves under an existing name in its place, ignoring case and spaces; a new name goes last", () => {
    const first = withBeat(withBeat([], beat("Sunday")), beat("Night"));
    const changed = { ...beat("  sunday "), key: DEFAULT_KEY };
    const replaced = withBeat(first, changed);
    expect(replaced.map((b) => b.name)).toEqual(["sunday", "Night"]);
    expect(replaced[0].key).toEqual(DEFAULT_KEY);
    expect(findBeat(first, "NIGHT ")?.name).toBe("Night");
    expect(findBeat(first, "Monday")).toBeUndefined();
  });

  it("deletes one by name", () => {
    const beats = [beat("Sunday"), beat("Night")];
    expect(withoutBeat(beats, "sunday").map((b) => b.name)).toEqual(["Night"]);
  });

  it("tidies names: trimmed, single spaces, at most 40 characters", () => {
    expect(cleanName("  my   first  beat ")).toBe("my first beat");
    expect(cleanName("x".repeat(60))).toHaveLength(40);
    expect(cleanName("   ")).toBe("");
  });

  it("drops what's broken and fixes what it can, never trusting storage", () => {
    for (const text of [null, "", "{nope", "{}", '"hi"']) expect(parseMyBeats(text)).toEqual([]);
    const good = beat("Good");
    const read = parseMyBeats(
      JSON.stringify([
        good,
        { name: "No loop", key: G_MAJOR },
        { loop: recordedLoop(), key: G_MAJOR },
        { name: "   ", loop: recordedLoop(), key: G_MAJOR },
        { name: "Bad key", loop: recordedLoop(), key: { root: 15, scale: "dorian" } },
        { name: "good", loop: recordedLoop(), key: G_MAJOR },
        5,
      ]),
    );
    expect(read.map((b) => b.name)).toEqual(["Good", "Bad key"]);
    expect(read[1].key).toEqual(DEFAULT_KEY);
  });
});
