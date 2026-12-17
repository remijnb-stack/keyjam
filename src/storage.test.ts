import { describe, expect, it } from "vitest";
import { DEFAULT_KIT } from "./kit";
import { Looper } from "./looper/looper";
import { parseLoop, parseSession } from "./storage";
import { DEFAULT_INSTRUMENTS, RELEASE_RANGE } from "./synthSettings";

function recordedLooper(): Looper {
  const looper = new Looper();
  looper.bpm = 60;
  looper.bars = 1;
  looper.toggleRecord(0);
  looper.hit("kick", 4.05);
  looper.hit("snare", 6.05);
  looper.noteOn("key:KeyA", "bass", 36, 5.05);
  looper.noteOff("key:KeyA", 5.55);
  looper.toggleRecord(7.5);
  return looper;
}

describe("saving and loading", () => {
  it("round-trips the kit and the loop", () => {
    const looper = recordedLooper();
    const [layer] = looper.layers;
    looper.toggleMute(layer.id);
    looper.changeVelocity(layer.id, "kick", 0, -0.5);
    const kit = { ...DEFAULT_KIT, kick: { sample: "BD2575", pitch: -3, tone: 0.4, length: 0.5, volume: 0.9, drive: 0.3, reverb: 0.2, delay: 0.4 } };

    const session = parseSession(JSON.stringify({ kit, loop: looper.exportLoop() }));
    expect(session.kit.kick).toEqual(kit.kick);
    expect(session.kit.snare).toEqual(DEFAULT_KIT.snare);

    const restored = new Looper();
    restored.importLoop(session.loop!);
    expect(restored.bpm).toBe(60);
    expect(restored.bars).toBe(1);
    expect(restored.layers).toHaveLength(1);
    expect(restored.layers[0]).toMatchObject({ name: "Layer 1", muted: true, soloed: false });
    expect(restored.layers[0].hits).toEqual([
      { pad: "kick", beat: 0, velocity: 0.5, firstCycle: 0 },
      { pad: "snare", beat: 2, velocity: 1, firstCycle: 0 },
    ]);
    expect(restored.layers[0].notes).toEqual([{ sound: "bass", note: 36, beat: 1, length: 0.5, velocity: 1, firstCycle: 0 }]);
    expect(restored.running).toBe(false);
    expect(restored.canUndo).toBe(false);
  });

  it("numbers new layers after the restored ones", () => {
    const restored = new Looper();
    restored.importLoop(parseSession(JSON.stringify({ loop: recordedLooper().exportLoop() })).loop!);
    restored.toggleRecord(0);
    restored.hit("hat", restored.timeAt(1));
    restored.toggleRecord(restored.timeAt(2));
    expect(restored.layers.map((l) => l.name)).toEqual(["Layer 1", "Layer 2"]);
  });

  it("numbers new layers after the last \"Layer N\", not after a beat's named layers", () => {
    const layers = [{ name: "Kick", hits: [] }, { name: "Layer 3", hits: [] }, { name: "Bass", hits: [] }];
    expect(parseLoop({ layers, nextNumber: 1 })?.nextNumber).toBe(4);
    expect(parseLoop({ layers: [{ name: "Kick", hits: [] }], nextNumber: 1 })?.nextNumber).toBe(1);
    expect(parseLoop({ layers: [{ name: "Kick", hits: [] }], nextNumber: 5 })?.nextNumber).toBe(5);
  });

  it("starts fresh from nothing, broken JSON or the wrong shape", () => {
    for (const text of [null, "", "{nope", "[]", '"hi"', '{"kit": 5, "loop": "x"}']) {
      const session = parseSession(text);
      expect(session.kit).toEqual(DEFAULT_KIT);
      expect(session.loop).toBeNull();
    }
  });

  it("drops what doesn't fit and clamps what's out of range", () => {
    const session = parseSession(
      JSON.stringify({
        kit: { kick: { sample: "nope" }, snare: { sample: "SD0000", pitch: 99, tone: "loud" }, ghost: { sample: "CP" } },
        loop: {
          bpm: 999,
          bars: 3,
          layers: [
            {
              name: "Mine",
              hits: [
                { pad: "kick", beat: 1, velocity: 7 },
                { pad: "ghost", beat: 1 },
                { pad: "snare", beat: 9 },
                { pad: "snare", beat: -1 },
                "junk",
              ],
            },
            "junk",
          ],
        },
      }),
    );
    expect(session.kit.kick).toEqual(DEFAULT_KIT.kick);
    expect(session.kit.snare).toEqual({ ...DEFAULT_KIT.snare, sample: "SD0000", pitch: 12 });
    expect(session.kit).not.toHaveProperty("ghost");
    expect(session.loop).toMatchObject({ bpm: 240, bars: 2 });
    expect(session.loop!.layers).toEqual([
      { name: "Mine", muted: false, soloed: false, hits: [{ pad: "kick", beat: 1, velocity: 1 }], notes: [] },
    ]);
  });

  it("keeps only notes that fit", () => {
    const session = parseSession(
      JSON.stringify({
        loop: {
          bars: 1,
          layers: [
            {
              name: "Tune",
              hits: [],
              notes: [
                { sound: "lead", note: 64, beat: 1.5, length: 9, velocity: 0.5 },
                { sound: "kazoo", note: 64, beat: 1, length: 1 },
                { sound: "bass", note: 36.5, beat: 1, length: 1 },
                { sound: "bass", note: 200, beat: 1, length: 1 },
                { sound: "bass", note: 36, beat: 4, length: 1 },
                { sound: "bass", note: 36, beat: 1, length: 0 },
              ],
            },
          ],
        },
      }),
    );
    expect(session.loop!.layers[0].notes).toEqual([{ sound: "lead", note: 64, beat: 1.5, length: 4, velocity: 0.5 }]);
  });

  it("gives sounds saved before the effects none of them", () => {
    const session = parseSession(
      JSON.stringify({
        kit: { kick: { sample: "BD2575", pitch: 0, tone: 1, length: 1, volume: 1 } },
        instruments: { lead: { tone: 0.5, attack: 0.01, release: 0.3, volume: 0.8 } },
      }),
    );
    expect(session.kit.kick).toMatchObject({ drive: 0, reverb: 0, delay: 0 });
    expect(session.instruments.lead).toMatchObject({ drive: 0, reverb: 0, delay: 0 });
  });

  it("keeps each instrument's settings, checked, and defaults for the rest", () => {
    const session = parseSession(
      JSON.stringify({
        instruments: {
          pad: { tone: 0.2, attack: 1.5, release: 3, volume: 0.6, drive: 0.1, reverb: 0.7, delay: 0.25 },
          lead: { tone: 7, attack: "slow", release: -1 },
          kazoo: { tone: 0 },
          bass: "loud",
        },
      }),
    );
    // Saved before v2i, without a sound: the instrument plays the sound it's named after.
    expect(session.instruments.pad).toEqual({ sound: "pad", tone: 0.2, attack: 1.5, release: 3, volume: 0.6, drive: 0.1, reverb: 0.7, delay: 0.25 });
    expect(session.instruments.lead).toEqual({ ...DEFAULT_INSTRUMENTS.lead, tone: 1, release: RELEASE_RANGE.min });
    expect(session.instruments.bass).toEqual(DEFAULT_INSTRUMENTS.bass);
    expect(session.instruments).not.toHaveProperty("kazoo");
  });

  it("keeps the sound each instrument plays, and falls back to its own sound for one that doesn't exist", () => {
    const session = parseSession(
      JSON.stringify({
        instruments: {
          epiano: { sound: "guitar-muted", tone: 0.4, attack: 0.002, release: 0.05, volume: 0.7 },
          organ: { sound: "banjo", tone: 0.6 },
        },
      }),
    );
    expect(session.instruments.epiano).toEqual({
      sound: "guitar-muted",
      tone: 0.4,
      attack: 0.002,
      release: 0.05,
      volume: 0.7,
      drive: 0,
      reverb: 0,
      delay: 0,
    });
    expect(session.instruments.organ).toEqual({ ...DEFAULT_INSTRUMENTS.organ, tone: 0.6 });
  });

  it("round-trips the instruments as saved", () => {
    const instruments = { ...DEFAULT_INSTRUMENTS, lead: { sound: "supersaw" as const, tone: 0.7, attack: 0.01, release: 0.5, volume: 0.9, drive: 0.2, reverb: 0.4, delay: 0 } };
    expect(parseSession(JSON.stringify({ instruments })).instruments).toEqual(instruments);
  });

  it("gives sessions saved before the instrument settings the instruments as made", () => {
    expect(parseSession(JSON.stringify({ kit: {} })).instruments).toEqual(DEFAULT_INSTRUMENTS);
  });

  it("keeps a layer's sounds for the instruments its notes use, each one checked", () => {
    const note = { sound: "lead", note: 60, beat: 0, length: 1, velocity: 1 };
    const loop = parseLoop({
      layers: [
        { name: "A", hits: [], notes: [note], sounds: { lead: { sound: "organ", tone: 9 }, bass: { sound: "organ" } } },
        { name: "B", hits: [], notes: [note] },
      ],
    });
    expect(loop?.layers[0].sounds).toEqual({ lead: { ...DEFAULT_INSTRUMENTS.organ, tone: 1 } });
    expect(loop?.layers[1]).not.toHaveProperty("sounds");
  });
});
