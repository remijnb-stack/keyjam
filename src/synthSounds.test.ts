import { describe, expect, it } from "vitest";
import { cOf, frequency, INSTRUMENT_IDS } from "./instruments";
import { fitOctave, isSynthSound, madeSound, SOUND_GROUPS, SYNTH_SOUND_LIST, SYNTH_SOUNDS } from "./synthSounds";

describe("synth sounds", () => {
  it("has a sound named after each instrument, for it to play at first", () => {
    for (const id of INSTRUMENT_IDS) expect(isSynthSound(madeSound(id)), id).toBe(true);
    expect(SYNTH_SOUNDS[madeSound("epiano")].name).toBe("E-piano");
  });

  it("has the ten sounds added in v2i, each in its group", () => {
    const added = {
      "Clean guitar": "guitar",
      "Muted guitar": "guitar",
      "Overdrive guitar": "guitar",
      "808 bass": "bass",
      "Reese bass": "bass",
      Supersaw: "lead",
      Melodica: "lead",
      Brass: "chords",
      Marimba: "mallets",
      Kalimba: "mallets",
    };
    for (const [name, group] of Object.entries(added)) {
      expect(SYNTH_SOUND_LIST.find((s) => s.name === name)?.group, name).toBe(group);
    }
  });

  it("has two variants of each of the first ten sounds, listed right after it in its group", () => {
    const variants = {
      bass: ["Round bass", "Wobble bass"],
      sub: ["Dub sub", "Square sub"],
      acid: ["Square acid", "Driven acid"],
      lead: ["Square lead", "Screaming lead"],
      pluck: ["Soft pluck", "Glass pluck"],
      epiano: ["Bright e-piano", "Tremolo e-piano"],
      organ: ["Rock organ", "Bubble organ"],
      pad: ["Sweep pad", "Air pad"],
      strings: ["Pizzicato strings", "Slow strings"],
      bells: ["Music box", "Tubular bells"],
    } as const;
    const names = SYNTH_SOUND_LIST.map((s) => s.name);
    for (const [id, [first, second]] of Object.entries(variants)) {
      const original = SYNTH_SOUNDS[id as keyof typeof variants];
      const at = names.indexOf(original.name);
      expect(names.slice(at + 1, at + 3), id).toEqual([first, second]);
      for (const name of [first, second]) {
        expect(SYNTH_SOUND_LIST.find((s) => s.name === name)?.group, name).toBe(original.group);
      }
    }
    expect(SYNTH_SOUND_LIST).toHaveLength(40);
  });

  it("keeps the names of the first ten sounds", () => {
    const names = ["Bass", "Lead", "E-piano", "Organ", "Pad", "Strings", "Pluck", "Bells", "Sub bass", "Acid bass"];
    expect(INSTRUMENT_IDS.map((id) => SYNTH_SOUNDS[madeSound(id)].name)).toEqual(names);
  });

  it("names every sound once, and shows every group", () => {
    expect(new Set(SYNTH_SOUND_LIST.map((s) => s.name)).size).toBe(SYNTH_SOUND_LIST.length);
    for (const group of SOUND_GROUPS) expect(SYNTH_SOUND_LIST.some((s) => s.group === group.id), group.name).toBe(true);
  });

  it("colors the guitars by what they're for: chords clean and muted, lead overdriven", () => {
    expect(SYNTH_SOUNDS["guitar-clean"].role).toBe("keys");
    expect(SYNTH_SOUNDS["guitar-muted"].role).toBe("keys");
    expect(SYNTH_SOUNDS["guitar-overdrive"].role).toBe("lead");
  });

  it("makes every sound out of oscillators or a plucked string", () => {
    for (const { id, patch } of SYNTH_SOUND_LIST) {
      expect(patch.oscillators.length > 0 || patch.string !== undefined, id).toBe(true);
    }
  });

  it("starts each sound inside its octave range", () => {
    for (const { id, octaves } of SYNTH_SOUND_LIST) {
      expect(octaves.min, id).toBeLessThanOrEqual(octaves.start);
      expect(octaves.start, id).toBeLessThanOrEqual(octaves.max);
    }
  });

  it("keeps every partial below the Nyquist frequency of a 44.1 kHz device, up to the top key on a phone", () => {
    for (const { id, octaves, patch } of SYNTH_SOUND_LIST) {
      // The phone shows two octaves and the C above them.
      const top = frequency(cOf(octaves.max) + 24);
      const ratio = Math.max(1, ...patch.oscillators.map((o) => o.ratio));
      expect(top * ratio, id).toBeLessThan(22_050);
    }
  });

  it("keeps a wobbling filter below the Nyquist frequency and above the lowest notes' rumble", () => {
    for (const { id, patch } of SYNTH_SOUND_LIST) {
      if (!patch.wobble) continue;
      const widest = Math.max(patch.filter.from, patch.filter.to) * 2 ** patch.wobble.depth;
      const narrowest = Math.min(patch.filter.from, patch.filter.to) / 2 ** patch.wobble.depth;
      expect(widest, id).toBeLessThan(22_050);
      expect(narrowest, id).toBeGreaterThan(20);
    }
  });

  it("keeps every tremolo between still and silent", () => {
    for (const { id, patch } of SYNTH_SOUND_LIST) {
      if (!patch.tremolo) continue;
      expect(patch.tremolo.depth, id).toBeGreaterThan(0);
      expect(patch.tremolo.depth, id).toBeLessThanOrEqual(1);
    }
    expect(SYNTH_SOUNDS["epiano-tremolo"].patch.tremolo).toBeDefined();
    expect(SYNTH_SOUNDS["bass-wobble"].patch.wobble).toBeDefined();
  });

  it("knows which ids are sounds", () => {
    expect(isSynthSound("guitar-clean")).toBe(true);
    expect(isSynthSound("banjo")).toBe(false);
    expect(isSynthSound("toString")).toBe(false);
    expect(isSynthSound(3)).toBe(false);
  });
});

describe("fitOctave", () => {
  it("keeps the octave when the new sound goes there", () => {
    expect(fitOctave(2, "reese")).toBe(2);
    expect(fitOctave(3, "guitar-clean")).toBe(3);
  });

  it("moves to where the new sound starts when it doesn't", () => {
    // A bass in octave 2 switched to the marimba (octaves 3 to 5).
    expect(fitOctave(2, "marimba")).toBe(SYNTH_SOUNDS.marimba.octaves.start);
    expect(fitOctave(6, "bass-808")).toBe(SYNTH_SOUNDS["bass-808"].octaves.start);
  });
});
