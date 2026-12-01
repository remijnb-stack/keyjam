import { describe, expect, it } from "vitest";
import { Looper } from "./looper/looper";
import { deleteBeat, type MyBeat, parseMyBeats, putBeat } from "./myBeats";

function beat(name: string, bpm = 100): MyBeat {
  const looper = new Looper();
  looper.bpm = bpm;
  looper.bars = 1;
  const id = looper.addLayer()!;
  looper.toggleStep(id, "kick", 0);
  looper.placeNote(id, "bass", 36, 4, 2);
  looper.toggleMute(id);
  return { name, loop: looper.exportLoop(), key: { root: 2, scale: "minor" } };
}

describe("my beats", () => {
  it("adds a beat at the end, and replaces one saved under the same name in place", () => {
    let beats = putBeat([], beat("Groove"));
    beats = putBeat(beats, beat("Other"));
    beats = putBeat(beats, beat("Groove", 120));
    expect(beats.map((b) => `${b.name} ${b.loop.bpm}`)).toEqual(["Groove 120", "Other 100"]);
  });

  it("trims the name, and treats names that differ only in case as the same", () => {
    let beats = putBeat([], beat("  Groove  "));
    beats = putBeat(beats, beat("groove", 120));
    expect(beats.map((b) => `${b.name} ${b.loop.bpm}`)).toEqual(["groove 120"]);
  });

  it("deletes a beat by name", () => {
    const beats = putBeat(putBeat([], beat("A")), beat("B"));
    expect(deleteBeat(beats, "A").map((b) => b.name)).toEqual(["B"]);
  });

  it("reads back what it saved: layers, mute, tempo, loop length and key", () => {
    const saved = [beat("Groove")];
    const [read] = parseMyBeats(JSON.stringify(saved));
    expect(read.name).toBe("Groove");
    expect(read.key).toEqual({ root: 2, scale: "minor" });
    expect(read.loop).toMatchObject({ bpm: 100, bars: 1 });
    expect(read.loop.layers[0]).toMatchObject({ name: "Layer 1", muted: true });
    expect(read.loop.layers[0].hits).toEqual([{ pad: "kick", beat: 0, velocity: 1 }]);
    expect(read.loop.layers[0].notes).toEqual([{ sound: "bass", note: 36, beat: 1, length: 0.5, velocity: 1 }]);
  });

  it("drops broken entries and fixes a broken key", () => {
    const good = beat("Good");
    const text = JSON.stringify([
      null,
      { name: "No loop" },
      { name: "", loop: good.loop, key: good.key },
      { name: "Bad key", loop: good.loop, key: { root: 99, scale: "blues" } },
      good,
      { ...good }, // the same name twice: the first one wins
    ]);
    const beats = parseMyBeats(text);
    expect(beats.map((b) => b.name)).toEqual(["Bad key", "Good"]);
    expect(beats[0].key).toEqual({ root: 9, scale: "minor-pentatonic" });
  });

  it("reads nothing from missing or broken storage", () => {
    expect(parseMyBeats(null)).toEqual([]);
    expect(parseMyBeats("{oops")).toEqual([]);
    expect(parseMyBeats(JSON.stringify({ not: "a list" }))).toEqual([]);
  });
});
