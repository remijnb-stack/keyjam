import { describe, expect, it } from "vitest";
import { INSTRUMENT_IDS } from "./instruments";
import {
  ATTACK_RANGE,
  cleanSynthSettings,
  DEFAULT_INSTRUMENTS,
  defaultSynthSettings,
  fromLogPosition,
  instrumentPatch,
  instrumentRoles,
  RELEASE_RANGE,
  shapePatch,
  toLogPosition,
  toneFactor,
  withSound,
} from "./synthSettings";
import { SYNTH_SOUND_LIST, SYNTH_SOUNDS } from "./synthSounds";

describe("synth settings", () => {
  it("starts every instrument on the sound it's named after, as made", () => {
    for (const id of INSTRUMENT_IDS) {
      expect(DEFAULT_INSTRUMENTS[id].sound, id).toBe(id);
      expect(instrumentPatch(DEFAULT_INSTRUMENTS[id]), id).toEqual(SYNTH_SOUNDS[id].patch);
    }
  });

  it("starts every sound's attack and release inside the slider ranges", () => {
    for (const { id } of SYNTH_SOUND_LIST) {
      const { attack, release } = defaultSynthSettings(id);
      expect(attack, id).toBeGreaterThanOrEqual(ATTACK_RANGE.min);
      expect(attack, id).toBeLessThanOrEqual(ATTACK_RANGE.max);
      expect(release, id).toBeGreaterThanOrEqual(RELEASE_RANGE.min);
      expect(release, id).toBeLessThanOrEqual(RELEASE_RANGE.max);
    }
  });

  it("moves the filter two octaves either way with Tone", () => {
    expect(toneFactor(0)).toBe(0.25);
    expect(toneFactor(0.5)).toBe(1);
    expect(toneFactor(1)).toBe(4);
    const dull = shapePatch(SYNTH_SOUNDS.lead.patch, { ...DEFAULT_INSTRUMENTS.lead, tone: 0 });
    expect(dull.filter).toMatchObject({ from: 1500, to: 600 });
  });

  it("keeps the filter inside what we can hear", () => {
    const bright = shapePatch(SYNTH_SOUNDS.bells.patch, { ...DEFAULT_INSTRUMENTS.bells, tone: 1 });
    expect(bright.filter.from).toBe(20_000);
  });

  it("sets attack and release, and scales the volume around the sound as made", () => {
    const shaped = shapePatch(SYNTH_SOUNDS.pad.patch, { tone: 0.5, attack: 1.5, release: 3, volume: 0.4, drive: 0, reverb: 0, delay: 0 });
    expect(shaped).toMatchObject({ attack: 1.5, release: 3, level: SYNTH_SOUNDS.pad.patch.level / 2 });
  });

  it("adds drive and reverb only when they're turned up", () => {
    const lead = SYNTH_SOUNDS.lead.patch;
    const shaped = shapePatch(lead, { ...DEFAULT_INSTRUMENTS.lead, drive: 0.6, reverb: 0.3, delay: 0.5 });
    expect(shaped).toMatchObject({ drive: 0.6, reverb: 0.3, delay: 0.5 });
    expect(shapePatch(lead, DEFAULT_INSTRUMENTS.lead)).not.toHaveProperty("drive");
    expect(shapePatch(lead, DEFAULT_INSTRUMENTS.lead)).not.toHaveProperty("reverb");
    expect(shapePatch(lead, DEFAULT_INSTRUMENTS.lead)).not.toHaveProperty("delay");
  });

  it("keeps a sound's own distortion apart from the player's Drive", () => {
    const overdrive = SYNTH_SOUNDS["guitar-overdrive"].patch;
    const shaped = shapePatch(overdrive, { ...defaultSynthSettings("guitar-overdrive"), drive: 0.4 });
    expect(shaped).toMatchObject({ distortion: overdrive.distortion, drive: 0.4 });
  });

  it("plays the instrument's chosen sound", () => {
    const guitar = { ...DEFAULT_INSTRUMENTS.bass, sound: "guitar-clean" as const };
    expect(instrumentPatch(guitar).string).toEqual(SYNTH_SOUNDS["guitar-clean"].patch.string);
  });

  it("clamps settings to their ranges, and replaces what isn't a number with the sound as made", () => {
    expect(
      cleanSynthSettings("lead", { sound: "lead", tone: 2, attack: 0, release: 99, volume: -1, drive: 5, reverb: -1, delay: 2 }),
    ).toEqual({
      sound: "lead",
      tone: 1,
      attack: ATTACK_RANGE.min,
      release: RELEASE_RANGE.max,
      volume: 0,
      drive: 1,
      reverb: 0,
      delay: 1,
    });
    const broken = { sound: "marimba" as const, tone: NaN, attack: NaN, release: Infinity, volume: NaN, drive: NaN, reverb: NaN, delay: NaN };
    expect(cleanSynthSettings("pad", broken)).toEqual(defaultSynthSettings("marimba"));
  });

  it("falls back to the instrument's own sound when the sound doesn't exist", () => {
    const unknown = { ...DEFAULT_INSTRUMENTS.organ, sound: "banjo" } as unknown as typeof DEFAULT_INSTRUMENTS.organ;
    expect(cleanSynthSettings("organ", unknown).sound).toBe("organ");
  });
});

describe("switching sounds", () => {
  it("keeps Tone, Volume and the effects, and takes Attack and Release from the new sound", () => {
    const shaped = { sound: "pad" as const, tone: 0.3, attack: 1.2, release: 3, volume: 0.6, drive: 0.2, reverb: 0.5, delay: 0.1 };
    expect(withSound(shaped, "marimba")).toEqual({
      sound: "marimba",
      tone: 0.3,
      attack: SYNTH_SOUNDS.marimba.patch.attack,
      release: SYNTH_SOUNDS.marimba.patch.release,
      volume: 0.6,
      drive: 0.2,
      reverb: 0.5,
      delay: 0.1,
    });
  });

  it("colors each instrument by the sound it plays", () => {
    expect(instrumentRoles(DEFAULT_INSTRUMENTS)).toMatchObject({ bass: "bass", epiano: "keys", lead: "lead" });
    const swapped = { ...DEFAULT_INSTRUMENTS, bass: withSound(DEFAULT_INSTRUMENTS.bass, "guitar-overdrive") };
    expect(instrumentRoles(swapped).bass).toBe("lead");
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
