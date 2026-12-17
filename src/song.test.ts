import { describe, expect, it } from "vitest";
import type { SavedLoop } from "./looper/looper";
import { DEFAULT_INSTRUMENTS } from "./synthSettings";
import {
  copy,
  emptySong,
  fits,
  move,
  parseSong,
  place,
  recordLength,
  remove,
  resize,
  songBars,
  songEvents,
  SongPlayer,
  fadeAt,
  setPlacement,
  toggleMute,
  toggleSolo,
  trackAudible,
} from "./song";

/** A one-bar block: a kick on every beat, and a note of two beats from beat 3. */
const kicks: SavedLoop = {
  bpm: 120,
  bars: 1,
  quantize: true,
  metronome: true,
  nextNumber: 2,
  layers: [
    {
      name: "Layer 1",
      muted: false,
      soloed: false,
      hits: [0, 1, 2, 3].map((beat) => ({ pad: "kick", beat, velocity: 1 })),
      notes: [{ sound: "bass", note: 40, beat: 3, length: 2, velocity: 1 }],
    },
  ],
};
const blocks = [{ id: 7, loop: kicks }];

describe("placing blocks", () => {
  it("snaps to whole bars inside 16 bars, and never overlaps on one track", () => {
    const song = emptySong();
    expect(place(song, 7, 0, 0, 4)?.id).toBe(1);
    expect(place(song, 7, 0, 3, 2)).toBeNull(); // overlaps bar 3
    expect(place(song, 7, 1, 3, 2)?.id).toBe(2); // another track is fine
    expect(place(song, 7, 0, 4, 2)?.id).toBe(3); // right after
    expect(fits(song, 0, 15, 2)).toBe(false);
    expect(fits(song, 4, 0, 1)).toBe(false);
    expect(fits(song, 0, 0.5, 1)).toBe(false);
    expect(songBars(song)).toBe(6);
  });

  it("moves, repeats (resizes), copies and removes", () => {
    const song = emptySong();
    const a = place(song, 7, 0, 0, 1)!;
    const b = place(song, 7, 0, 4, 1)!;
    expect(resize(song, a.id, 5)).toBe(false); // runs into b
    expect(resize(song, a.id, 4)).toBe(true);
    expect(move(song, b.id, 0, 2)).toBe(false);
    expect(move(song, b.id, 2, 2)).toBe(true);
    expect(copy(song, b.id, 2, 3)).toMatchObject({ block: 7, track: 2, bar: 3, bars: 1 });
    expect(remove(song, a.id)).toBe(true);
    expect(song.placements.map((p) => p.bar)).toEqual([2, 3]);
  });

  it("gives a recording the shortest block length that covers the drag and fits", () => {
    expect(recordLength(0, 1)).toBe(1);
    expect(recordLength(0, 3)).toBe(4);
    expect(recordLength(0, 9)).toBe(16);
    expect(recordLength(12, 8)).toBe(4); // only 4 bars left
    expect(recordLength(15, 3)).toBe(1);
  });

  it("mutes and solos tracks", () => {
    const song = emptySong();
    toggleMute(song, 1);
    expect(trackAudible(song, 1)).toBe(false);
    toggleSolo(song, 2);
    expect([0, 1, 2, 3].map((t) => trackAudible(song, t))).toEqual([false, false, true, false]);
  });
});

describe("the song's sounds", () => {
  it("repeats a block over the bars it covers, cutting the last pass and its notes at the end", () => {
    const song = emptySong();
    place(song, 7, 0, 2, 2); // bars 3 and 4: song beats 8..16
    const events = songEvents(song, blocks, DEFAULT_INSTRUMENTS);
    const pads = events.filter((e) => e.kind === "pad").map((e) => e.beat);
    expect(pads).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
    const notes = events.filter((e) => e.kind === "note");
    expect(notes.map((e) => [e.beat, e.kind === "note" && e.length])).toEqual([
      [11, 2],
      [15, 1], // the last note stops at the end of the placement
    ]);
  });

  it("leaves out muted tracks, muted layers, missing blocks and the excluded placement", () => {
    const song = emptySong();
    const a = place(song, 7, 0, 0, 1)!;
    place(song, 7, 1, 1, 1);
    place(song, 99, 2, 2, 1);
    toggleMute(song, 1);
    expect(songEvents(song, blocks, DEFAULT_INSTRUMENTS).filter((e) => e.kind === "pad")).toHaveLength(4);
    expect(songEvents(song, blocks, DEFAULT_INSTRUMENTS, a.id)).toEqual([]);
    const muted = { ...kicks, layers: [{ ...kicks.layers[0], muted: true }] };
    expect(songEvents(song, [{ id: 7, loop: muted }], DEFAULT_INSTRUMENTS)).toEqual([]);
  });

  it("reads a saved song back, dropping what doesn't fit or has no block", () => {
    const song = emptySong();
    place(song, 7, 0, 0, 2);
    toggleSolo(song, 3);
    expect(parseSong(JSON.parse(JSON.stringify(song)), new Set([7]))).toEqual(song);
    const broken = parseSong(
      {
        nextId: 1,
        placements: [
          { id: 4, block: 7, track: 0, bar: 0, bars: 2 },
          { id: 5, block: 7, track: 0, bar: 1, bars: 2 }, // overlaps
          { id: 6, block: 8, track: 1, bar: 0, bars: 2 }, // no such block
          { id: 7, block: 7, track: 1, bar: 15, bars: 2 }, // past the end
          "x",
        ],
      },
      new Set([7]),
    );
    expect(broken.placements.map((p) => p.id)).toEqual([4]);
    expect(broken.nextId).toBe(5);
  });
});

describe("key, volume and fades of a placed block", () => {
  it("starts as made, and keeps settings in range with the fades fitting together", () => {
    const song = emptySong();
    const p = place(song, 7, 0, 0, 2)!; // 8 beats
    expect(p).toMatchObject({ transpose: 0, volume: 1, fadeIn: 0, fadeOut: 0 });
    setPlacement(song, p.id, { transpose: 20, volume: 3, fadeIn: 3.4 });
    expect(p).toMatchObject({ transpose: 12, volume: 1.5, fadeIn: 3 });
    setPlacement(song, p.id, { fadeOut: 7 }); // the fade in gives way
    expect(p).toMatchObject({ fadeIn: 1, fadeOut: 7 });
    setPlacement(song, p.id, { fadeIn: 4 }); // now the fade out does
    expect(p).toMatchObject({ fadeIn: 4, fadeOut: 4 });
    resize(song, p.id, 1); // shorter: the fades shrink to fit
    expect(p.fadeIn + p.fadeOut).toBeLessThanOrEqual(4);
  });

  it("a copy takes the settings along", () => {
    const song = emptySong();
    const p = place(song, 7, 0, 0, 1)!;
    setPlacement(song, p.id, { transpose: 5, volume: 0.5 });
    expect(copy(song, p.id, 1, 0)).toMatchObject({ transpose: 5, volume: 0.5 });
  });

  it("fades rise from silence and fall to it", () => {
    const p = { bars: 1, fadeIn: 2, fadeOut: 2 };
    expect([0, 1, 2, 3, 4].map((b) => fadeAt(p, b))).toEqual([0, 0.5, 1, 0.5, 0]);
    expect(fadeAt({ bars: 1, fadeIn: 0, fadeOut: 0 }, 2)).toBe(1);
  });

  it("moves notes with the key, and scales and ramps sounds with volume and fades", () => {
    const song = emptySong();
    const p = place(song, 7, 0, 0, 1)!;
    setPlacement(song, p.id, { transpose: -2, volume: 0.5, fadeOut: 2 });
    const events = songEvents(song, blocks, DEFAULT_INSTRUMENTS);
    expect(events.filter((e) => e.kind === "pad").map((e) => e.velocity)).toEqual([0.5, 0.5, 0.5, 0.25]);
    // The note from beat 3 is cut at the end (beat 4) and fades from 0.5 to 0 over it.
    expect(events.find((e) => e.kind === "note")).toEqual({
      kind: "note",
      sound: "bass",
      settings: DEFAULT_INSTRUMENTS.bass,
      note: 38,
      beat: 3,
      length: 1,
      velocity: 0.5,
      ramp: { from: 0.5, to: 0 },
    });
  });

  it("moves drums and notes with pitch, and hands the effects to every sound", () => {
    const song = emptySong();
    const p = place(song, 7, 0, 0, 1)!;
    setPlacement(song, p.id, { pitch: 3, transpose: 2, drive: 0.4, reverb: 2 });
    expect(p).toMatchObject({ pitch: 3, drive: 0.4, reverb: 1, delay: 0 });
    const fx = { pitch: 3, drive: 0.4, reverb: 1, delay: 0 };
    const events = songEvents(song, blocks, DEFAULT_INSTRUMENTS);
    expect(events[0]).toEqual({ kind: "pad", pad: "kick", beat: 0, velocity: 1, fx });
    expect(events.find((e) => e.kind === "note")).toMatchObject({ note: 45, fx });
    setPlacement(song, p.id, { pitch: 0, drive: 0, reverb: 0 });
    expect(songEvents(song, blocks, DEFAULT_INSTRUMENTS)[0]).not.toHaveProperty("fx");
  });

  it("reads placements from before v3c as made", () => {
    const read = parseSong({ placements: [{ id: 1, block: 7, track: 0, bar: 0, bars: 1 }] }, new Set([7]));
    expect(read.placements[0]).toMatchObject({ transpose: 0, volume: 1, fadeIn: 0, fadeOut: 0, pitch: 0, drive: 0, reverb: 0, delay: 0 });
  });
});

describe("song player", () => {
  const events = () => {
    const song = emptySong();
    place(song, 7, 0, 0, 1);
    place(song, 7, 1, 2, 1);
    return songEvents(song, blocks, DEFAULT_INSTRUMENTS);
  };

  it("plays the song over and over from the bar it starts at", () => {
    const player = new SongPlayer();
    player.bpm = 60;
    player.playSong(events(), 3, 0, 8); // 3 bars, from bar 3 (song beat 8)
    expect(player.songBeat(player.timeAt(0))).toBe(8);
    expect(player.songBeat(player.timeAt(5))).toBe(1);
    const pads = player.eventsBetween(0, 12).filter((e) => e.kind === "pad").map((e) => e.beat);
    // Bar 3 now (beats 0-3), then bar 1 (4-7), bar 2 is empty, then bar 3 again.
    expect(pads).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(player.eventsBetween(12, 16).filter((e) => e.kind === "pad").map((e) => e.beat)).toEqual([12, 13, 14, 15]);
  });

  it("plays one stretch of the song in time with a recording, silent during the count-in", () => {
    const player = new SongPlayer();
    player.bpm = 60;
    player.metronome = true;
    player.play(events(), 8, 4, 10); // bar 3 only, beat 0 at 10 s
    expect(player.songBeat(9)).toBeNull();
    expect(player.eventsBetween(-4, 0)).toEqual([]);
    const first = player.eventsBetween(0, 1);
    expect(first).toContainEqual({ kind: "click", accent: true, beat: 0 });
    expect(first).toContainEqual({ kind: "pad", pad: "kick", beat: 0, velocity: 1 });
    expect(player.eventsBetween(4, 5)).toContainEqual({ kind: "pad", pad: "kick", beat: 4, velocity: 1 });
  });

  it("keeps its place when the tempo changes", () => {
    const player = new SongPlayer();
    player.bpm = 60;
    player.playSong(events(), 3, 0);
    const now = player.timeAt(2);
    player.setBpm(120, now);
    expect(player.beatAt(now)).toBeCloseTo(2);
    expect(player.timeAt(4) - now).toBeCloseTo(1);
  });
});

describe("sounds in the song", () => {
  it("plays each note with its layer's sound, and the instrument's only for a layer without one", () => {
    const organ = { ...DEFAULT_INSTRUMENTS.bass, sound: "organ" as const };
    const loop = (sounds?: SavedLoop["layers"][number]["sounds"]): SavedLoop => ({
      bpm: 120,
      bars: 1,
      quantize: true,
      metronome: false,
      nextNumber: 2,
      layers: [
        { name: "Bass", muted: false, soloed: false, hits: [], notes: [{ sound: "bass", note: 40, beat: 0, length: 1, velocity: 1 }], ...(sounds ? { sounds } : {}) },
      ],
    });
    const song = emptySong();
    place(song, 1, 0, 0, 1);
    place(song, 2, 1, 0, 1);
    const events = songEvents(song, [{ id: 1, loop: loop({ bass: organ }) }, { id: 2, loop: loop() }], DEFAULT_INSTRUMENTS);
    expect(events.map((e) => e.kind === "note" && e.settings.sound)).toEqual(["organ", DEFAULT_INSTRUMENTS.bass.sound]);
  });
});
