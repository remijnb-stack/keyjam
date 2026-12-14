import { describe, expect, it } from "vitest";
import { type Beat, BEATS, beatLoop, beatSlug, beatTitle, currentSends, withSends } from "./beats";
import { DEFAULT_KIT, type Kit } from "./kit";
import { SCALE_BY_ID } from "./scales";
import { DEFAULT_INSTRUMENTS } from "./synthSettings";
import { parseLoop } from "./storage";
import { madeSound, SYNTH_SOUNDS } from "./synthSounds";

const A_MINOR = { root: 9, scale: "minor" as const };

const oneBar = (layers: Beat["layers"], swing?: Beat["swing"]): Beat => ({
  genre: "Test",
  variant: 1,
  bpm: 120,
  bars: 1,
  key: A_MINOR,
  swing,
  layers,
});

const hitsOf = (beat: Beat) => beatLoop(beat).layers.flatMap((layer) => layer.hits);
const notesOf = (beat: Beat) => beatLoop(beat).layers.flatMap((layer) => layer.notes);

describe("turning a beat into a loop", () => {
  it("places a hit per character, loud, normal or soft, one 1/16 note apart", () => {
    const beat = oneBar([{ name: "Kick", pads: { kick: "X.x. o... .... ...9" } }]);
    expect(hitsOf(beat)).toEqual([
      { pad: "kick", beat: 0, velocity: 1 },
      { pad: "kick", beat: 0.5, velocity: 0.7 },
      { pad: "kick", beat: 1, velocity: 0.4 },
      { pad: "kick", beat: 3.75, velocity: 0.9 },
    ]);
  });

  it("repeats a pattern shorter than the loop", () => {
    const beat = { ...oneBar([{ name: "Kick", pads: { kick: "X..." } }]), bars: 2 as const };
    expect(hitsOf(beat).map((hit) => hit.beat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("plays rolls: two hits in a step, or a 1/16 triplet across two steps", () => {
    const beat = oneBar([{ name: "Hats", pads: { "hat-closed": "r... t... .... ...." } }]);
    expect(hitsOf(beat).map((hit) => hit.beat)).toEqual([0, 0.125, 1, 1 + 1 / 6, 1 + 2 / 6]);
  });

  it("holds a note with -, plays chords with +, and makes notes softer with a suffix", () => {
    const beat = oneBar([
      { name: "Bass", sound: "bass", notes: "A1 - - . A3+C4:o . . . . . . . . . . F#2" },
    ]);
    expect(notesOf(beat)).toEqual([
      { sound: "bass", note: 33, beat: 0, length: 0.75, velocity: 1 },
      { sound: "bass", note: 57, beat: 1, length: 0.25, velocity: 0.4 },
      { sound: "bass", note: 60, beat: 1, length: 0.25, velocity: 0.4 },
      { sound: "bass", note: 42, beat: 3.75, length: 0.25, velocity: 1 },
    ]);
  });

  it("swings every second 1/16 or 1/8 note later, notes too", () => {
    const sixteenths = oneBar(
      [
        { name: "Hats", pads: { "hat-closed": "xxxx" } },
        { name: "Bass", sound: "bass", notes: ". A1 . . . . . . . . . . . . . ." },
      ],
      { note: 16, percent: 60 },
    );
    expect(hitsOf(sixteenths).slice(0, 4).map((hit) => hit.beat)).toEqual([0, 0.3, 0.5, 0.8]);
    const [note] = notesOf(sixteenths);
    expect(note.beat).toBeCloseTo(0.3);
    expect(note.length).toBeCloseTo(0.2);

    const eighths = oneBar([{ name: "Hats", pads: { "hat-closed": "x.x." } }], { note: 8, percent: 66 });
    expect(hitsOf(eighths)[1].beat).toBeCloseTo(0.66);
  });

  it("names the layers after the parts and starts the next recording at Layer 1, metronome off", () => {
    const loop = beatLoop(
      oneBar([
        { name: "Kick", pads: { kick: "X..." } },
        { name: "Chords", sound: "organ", notes: "A3 . . ." },
      ]),
    );
    expect(loop).toMatchObject({ bpm: 120, bars: 1, metronome: false, nextNumber: 1 });
    expect(loop.layers.map((layer) => layer.name)).toEqual(["Kick", "Chords"]);
    expect(loop.layers.every((layer) => !layer.muted && !layer.soloed)).toBe(true);
  });

  it("refuses patterns that don't fit", () => {
    expect(() => beatLoop(oneBar([{ name: "Kick", pads: { kick: "X.." } }]))).toThrow();
    expect(() => beatLoop(oneBar([{ name: "Kick", pads: { kick: "X..?" } }]))).toThrow();
    expect(() => beatLoop(oneBar([{ name: "Bass", sound: "bass", notes: "- . . ." }]))).toThrow();
    expect(() => beatLoop(oneBar([{ name: "Bass", sound: "bass", notes: "H2 . . ." }]))).toThrow();
  });
});

describe("the built-in beats", () => {
  const byGenre = (genre: string) => BEATS.filter((beat) => beat.genre === genre);
  const soundsOf = (beat: Beat) => new Set(beat.layers.flatMap((layer) => ("sound" in layer ? [layer.sound] : [])));

  it("has three of each of the eight genres, with a title to show on hover", () => {
    expect(BEATS.map(beatTitle)).toEqual([
      "House 1", "House 2", "House 3",
      "Techno 1", "Techno 2", "Techno 3",
      "Hip-hop 1", "Hip-hop 2", "Hip-hop 3",
      "Trap 1", "Trap 2", "Trap 3",
      "Electro 1", "Electro 2", "Electro 3",
      "Breakbeat 1", "Breakbeat 2", "Breakbeat 3",
      "Reggae 1 – One drop", "Reggae 2 – Rockers", "Reggae 3 – Steppers",
      "Dub 1 – One drop", "Dub 2 – Rockers", "Dub 3 – Steppers",
    ]);
    expect(beatSlug(BEATS[19])).toBe("reggae-2-rockers");
    expect(beatSlug(BEATS[6])).toBe("hip-hop-1");
  });

  it("plays each genre at its own tempo", () => {
    const tempos = Object.fromEntries(BEATS.map((beat) => [beat.genre, beat.bpm]));
    expect(tempos).toEqual({ House: 124, Techno: 130, "Hip-hop": 90, Trap: 140, Electro: 125, Breakbeat: 130, Reggae: 152, Dub: 72 });
    for (const genre of Object.keys(tempos)) expect(new Set(byGenre(genre).map((beat) => beat.bpm)).size).toBe(1);
  });

  it("each comes out of the loop check unchanged, so it loads like a saved loop", () => {
    for (const beat of BEATS) {
      const loop = beatLoop(beat);
      expect(parseLoop(JSON.parse(JSON.stringify(loop))), beatTitle(beat)).toEqual(loop);
    }
  });

  it("writes every bar between | with sixteen 1/16 notes", () => {
    for (const beat of BEATS) {
      for (const layer of beat.layers) {
        const patterns = "pads" in layer ? Object.values(layer.pads) : [layer.notes];
        for (const pattern of patterns) {
          for (const bar of pattern.split("|")) {
            const steps = "pads" in layer ? bar.replace(/\s/g, "").length : bar.trim().split(/\s+/).length;
            expect(steps, `${beatTitle(beat)}, ${layer.name}: "${bar}"`).toBe(16);
          }
        }
      }
    }
  });

  it("lasts 2 bars, or 4 for a longer chord progression, in a key the piano has", () => {
    for (const beat of BEATS) {
      expect([2, 4], beatTitle(beat)).toContain(beat.bars);
      expect(Number.isInteger(beat.key.root) && beat.key.root >= 0 && beat.key.root < 12, beatTitle(beat)).toBe(true);
      expect(SCALE_BY_ID.has(beat.key.scale), beatTitle(beat)).toBe(true);
    }
  });

  it("has a named layer per part, drums on pads that exist and notes of one instrument", () => {
    const pads = new Set(Object.keys(DEFAULT_KIT));
    for (const beat of BEATS) {
      const names = beat.layers.map((layer) => layer.name);
      expect(new Set(names).size, beatTitle(beat)).toBe(names.length);
      for (const layer of beat.layers) {
        if ("pads" in layer) {
          expect(["Kick", "Snare/Clap", "Hats", "Percussion"], beatTitle(beat)).toContain(layer.name);
          for (const pad of Object.keys(layer.pads)) expect(pads.has(pad), `${beatTitle(beat)}: ${pad}`).toBe(true);
        } else {
          expect(["Bass", "Chords", "Acid"], beatTitle(beat)).toContain(layer.name);
        }
      }
    }
  });

  it("keeps every note inside its instrument's octaves", () => {
    for (const beat of BEATS) {
      for (const { sound, note } of beatLoop(beat).layers.flatMap((layer) => layer.notes)) {
        const octave = Math.floor(note / 12) - 1;
        const { min, max } = SYNTH_SOUNDS[madeSound(sound)].octaves;
        expect(octave >= min && octave <= max, `${beatTitle(beat)}: ${sound} ${note}`).toBe(true);
      }
    }
  });

  it("brings drums, a bass and the agreed chords, and no lead to leave room for the player", () => {
    const agreed: Record<string, string[][]> = {
      House: [["organ", "bass"]],
      Techno: [["acid"]],
      "Hip-hop": [["epiano", "bass"]],
      Trap: [["sub", "bells"]],
      Reggae: [["epiano", "bass"]],
      Dub: [["epiano", "sub"]],
      Electro: [["bass", "strings"], ["bass", "pad"], ["acid", "strings"], ["acid", "pad"]],
      Breakbeat: [["bass", "strings"], ["bass", "pad"], ["acid", "strings"], ["acid", "pad"]],
    };
    for (const beat of BEATS) {
      const sounds = [...soundsOf(beat)].sort();
      expect(agreed[beat.genre].map((pair) => [...pair].sort()), beatTitle(beat)).toContainEqual(sounds);
      expect(beat.layers.some((layer) => layer.name === "Kick"), beatTitle(beat)).toBe(true);
    }
  });

  it("calls the classic reggae drum styles by name", () => {
    expect(byGenre("Reggae").map((beat) => beat.style)).toEqual(["One drop", "Rockers", "Steppers"]);
  });

  it("drops the one drop's kick on beat 3 only, rockers on 1 and 3, steppers on every beat", () => {
    const kicks = (beat: Beat) =>
      [...new Set(beatLoop(beat).layers.flatMap((l) => l.hits).filter((h) => h.pad === "kick").map((h) => h.beat % 4))].sort();
    const [oneDrop, rockers, steppers] = byGenre("Reggae");
    expect(kicks(oneDrop)).toEqual([2]);
    expect(kicks(rockers)).toEqual([0, 2]);
    expect(kicks(steppers)).toEqual([0, 1, 2, 3]);
  });

  it("puts trap's clap on beat 3, for its half-time feel", () => {
    for (const beat of byGenre("Trap")) {
      const claps = beatLoop(beat).layers.flatMap((l) => l.hits).filter((h) => h.pad === "clap");
      expect(claps.length, beatTitle(beat)).toBeGreaterThan(0);
      expect(claps.every((h) => h.beat % 4 === 2), beatTitle(beat)).toBe(true);
    }
  });

  it("leaves the effects alone, except in Dub, which echoes", () => {
    for (const beat of BEATS) expect(beat.effects !== undefined, beatTitle(beat)).toBe(beat.genre === "Dub");
    for (const beat of byGenre("Dub")) {
      const pads = new Set(beatLoop(beat).layers.flatMap((l) => l.hits.map((h) => h.pad)));
      const sounds = soundsOf(beat);
      const { pads: padSends = {}, instruments = {} } = beat.effects!;
      expect(Object.values(padSends).some((s) => (s.delay ?? 0) > 0), beatTitle(beat)).toBe(true);
      // Only on what the beat plays, and the bass stays dry.
      for (const pad of Object.keys(padSends)) expect(pads.has(pad), `${beatTitle(beat)}: ${pad}`).toBe(true);
      for (const sound of Object.keys(instruments)) expect(sounds.has(sound as never), `${beatTitle(beat)}: ${sound}`).toBe(true);
      expect(instruments).not.toHaveProperty("sub");
      for (const s of [...Object.values(padSends), ...Object.values(instruments)]) {
        for (const amount of Object.values(s)) expect(amount).toBeGreaterThan(0), expect(amount).toBeLessThanOrEqual(1);
      }
    }
  });

  it("drops dub's kick on beat 3 for the one drop, like reggae's", () => {
    const [oneDrop] = byGenre("Dub");
    const kicks = beatLoop(oneDrop).layers.flatMap((l) => l.hits).filter((h) => h.pad === "kick");
    expect(kicks.map((h) => h.beat % 4)).toEqual([2, 2]);
  });
});

describe("a beat's effects", () => {
  const effects = { pads: { rim: { delay: 0.5, reverb: 0.3 } }, instruments: { epiano: { delay: 0.4 } } };

  it("sets only the sends it names, and leaves the sound otherwise as it was", () => {
    const kit: Kit = { ...DEFAULT_KIT, rim: { ...DEFAULT_KIT.rim, pitch: 3, delay: 0.1 } };
    const set = withSends(kit, DEFAULT_INSTRUMENTS, effects);
    expect(set.kit.rim).toEqual({ ...kit.rim, delay: 0.5, reverb: 0.3 });
    expect(set.kit.kick).toBe(kit.kick);
    expect(set.instruments.epiano).toEqual({ ...DEFAULT_INSTRUMENTS.epiano, delay: 0.4 });
    expect(kit.rim.delay).toBe(0.1);
  });

  it("can put back what it changed", () => {
    const kit: Kit = { ...DEFAULT_KIT, rim: { ...DEFAULT_KIT.rim, delay: 0.1, reverb: 0.2 } };
    const before = currentSends(kit, DEFAULT_INSTRUMENTS, effects);
    expect(before).toEqual({ pads: { rim: { delay: 0.1, reverb: 0.2 } }, instruments: { epiano: { delay: 0 } } });
    const set = withSends(kit, DEFAULT_INSTRUMENTS, effects);
    const back = withSends(set.kit, set.instruments, before);
    expect(back.kit).toEqual(kit);
    expect(back.instruments).toEqual(DEFAULT_INSTRUMENTS);
  });

  it("skips pads that don't exist", () => {
    expect(withSends(DEFAULT_KIT, DEFAULT_INSTRUMENTS, { pads: { kazoo: { delay: 1 } } }).kit).not.toHaveProperty("kazoo");
  });
});
