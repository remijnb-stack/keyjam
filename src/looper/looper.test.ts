import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENTS } from "../synthSettings";
import { Looper, MIN_VELOCITY, noteSteps, offGrid, type SavedLoop, stepOf } from "./looper";

// At 60 BPM one beat is one second, which keeps the arithmetic readable.
// Recording from a stop at time 0 counts in one bar: beat 0 falls at 4.05 s.
const DOWNBEAT = 4.05;

function recordingLooper(bars: 1 | 2 | 4 = 2): Looper {
  const looper = new Looper();
  looper.bpm = 60;
  looper.bars = bars;
  looper.toggleRecord(0);
  return looper;
}

const pads = (looper: Looper, from: number, to: number) =>
  looper.eventsBetween(from, to).filter((e) => e.kind === "pad");

describe("count-in", () => {
  it("counts down one bar before the loop starts", () => {
    const looper = recordingLooper();
    expect(looper.position(0)).toEqual({ kind: "countIn", beatsLeft: 4 });
    expect(looper.position(DOWNBEAT - 2.5)).toEqual({ kind: "countIn", beatsLeft: 3 });
    expect(looper.position(DOWNBEAT)).toEqual({ kind: "loop", beat: 0, cycle: 0 });
  });

  it("clicks four times with an accent on the first, even with the metronome off", () => {
    const looper = recordingLooper();
    looper.metronome = false;
    expect(looper.eventsBetween(-5, 0.5)).toEqual([
      { kind: "click", accent: true, beat: -4 },
      { kind: "click", accent: false, beat: -3 },
      { kind: "click", accent: false, beat: -2 },
      { kind: "click", accent: false, beat: -1 },
    ]);
  });

  it("ignores pads played during the count-in", () => {
    const looper = recordingLooper();
    looper.hit("kick", DOWNBEAT - 2);
    looper.toggleRecord(DOWNBEAT + 1);
    expect(looper.layerCount).toBe(0);
  });

  it("counts a hit just before the downbeat as the downbeat", () => {
    const looper = recordingLooper();
    looper.quantize = false;
    looper.hit("kick", DOWNBEAT - 0.1);
    expect(pads(looper, 8, 16)).toEqual([{ kind: "pad", pad: "kick", beat: 8, velocity: 1 }]);
  });
});

describe("recording", () => {
  it("quantizes to 1/16 notes and plays the hit back from the next cycle", () => {
    const looper = recordingLooper();
    looper.hit("snare", DOWNBEAT + 1.1);
    expect(pads(looper, 0, 8)).toEqual([]); // already heard live
    expect(pads(looper, 8, 16)).toEqual([{ kind: "pad", pad: "snare", beat: 9, velocity: 1 }]);
  });

  it("keeps the exact timing when quantize is off", () => {
    const looper = recordingLooper();
    looper.quantize = false;
    looper.hit("snare", DOWNBEAT + 1.1);
    const [event] = pads(looper, 8, 16);
    expect(event.beat).toBeCloseTo(9.1);
  });

  it("moves a late hit at the end of the loop to the start, without playing it twice", () => {
    const looper = recordingLooper(1);
    looper.hit("kick", DOWNBEAT + 3.95); // rounds to beat 4 = next cycle's downbeat
    expect(pads(looper, 4, 8)).toEqual([]);
    expect(pads(looper, 8, 12)).toEqual([{ kind: "pad", pad: "kick", beat: 8, velocity: 1 }]);
  });

  it("keeps a take as a layer and keeps playing", () => {
    const looper = recordingLooper();
    looper.hit("kick", DOWNBEAT);
    looper.toggleRecord(DOWNBEAT + 2);
    expect(looper.recording).toBe(false);
    expect(looper.running).toBe(true);
    expect(looper.layerCount).toBe(1);
  });

  it("doesn't keep an empty take", () => {
    const looper = recordingLooper();
    looper.toggleRecord(DOWNBEAT + 2);
    expect(looper.layerCount).toBe(0);
  });

  it("records overdubs as separate layers", () => {
    const looper = recordingLooper();
    looper.hit("kick", DOWNBEAT);
    looper.toggleRecord(DOWNBEAT + 8);
    looper.toggleRecord(DOWNBEAT + 8.5); // already playing: no count-in
    looper.hit("hat", DOWNBEAT + 9);
    looper.toggleRecord(DOWNBEAT + 12);
    expect(looper.layerCount).toBe(2);
    expect(pads(looper, 16, 24)).toEqual([
      { kind: "pad", pad: "kick", beat: 16, velocity: 1 },
      { kind: "pad", pad: "hat", beat: 17, velocity: 1 },
    ]);
  });

  it("ignores pads while not recording", () => {
    const looper = new Looper();
    looper.togglePlay(0);
    looper.hit("kick", 1);
    expect(looper.layerCount).toBe(0);
  });
});

describe("transport", () => {
  it("starts playing at once without a count-in", () => {
    const looper = new Looper();
    looper.bpm = 60;
    looper.togglePlay(0);
    expect(looper.position(0.05)).toEqual({ kind: "loop", beat: 0, cycle: 0 });
  });

  it("keeps the take when stopping while recording", () => {
    const looper = recordingLooper();
    looper.hit("kick", DOWNBEAT);
    looper.togglePlay(DOWNBEAT + 1);
    expect(looper.running).toBe(false);
    expect(looper.layerCount).toBe(1);
  });

  it("ticks every beat with an accent on each bar, unless the metronome is off", () => {
    const looper = recordingLooper(1);
    expect(looper.eventsBetween(3, 5)).toEqual([
      { kind: "click", accent: false, beat: 3 },
      { kind: "click", accent: true, beat: 4 },
    ]);
    looper.metronome = false;
    expect(looper.eventsBetween(3, 5)).toEqual([]);
  });

  it("keeps the current beat when the tempo changes", () => {
    const looper = recordingLooper();
    const now = DOWNBEAT + 3;
    looper.setBpm(120, now);
    expect(looper.beatAt(now)).toBeCloseTo(3);
    expect(looper.beatAt(now + 1)).toBeCloseTo(5);
  });

  it("keeps the tempo within 40-240 BPM", () => {
    const looper = new Looper();
    looper.setBpm(500, 0);
    expect(looper.bpm).toBe(240);
    looper.setBpm(5, 0);
    expect(looper.bpm).toBe(40);
  });
});

describe("drop last and clear", () => {
  it("drops the take being recorded first, then the last layer", () => {
    const looper = recordingLooper();
    looper.hit("kick", DOWNBEAT);
    looper.toggleRecord(DOWNBEAT + 8);
    looper.toggleRecord(DOWNBEAT + 9);
    looper.hit("hat", DOWNBEAT + 9);

    looper.dropLast();
    expect(looper.recording).toBe(false);
    expect(looper.layerCount).toBe(1);

    looper.dropLast();
    expect(looper.layerCount).toBe(0);
  });

  it("clear stops and forgets everything", () => {
    const looper = recordingLooper();
    looper.hit("kick", DOWNBEAT);
    looper.clear();
    expect(looper.running).toBe(false);
    expect(looper.recording).toBe(false);
    expect(looper.layerCount).toBe(0);
  });
});

describe("loop length", () => {
  it("can only change while nothing is recorded", () => {
    const looper = recordingLooper();
    looper.setBars(4);
    expect(looper.bars).toBe(2); // a take is in progress

    looper.clear();
    looper.setBars(4);
    expect(looper.bars).toBe(4);
  });
});

/** A playing 1-bar loop at 60 BPM with one recorded layer: kick on beat 0, snare on beat 2. */
function loopWithLayer(): Looper {
  const looper = recordingLooper(1);
  looper.hit("kick", DOWNBEAT);
  looper.hit("snare", DOWNBEAT + 2);
  looper.toggleRecord(DOWNBEAT + 3.5);
  return looper;
}

const padsIn = (looper: Looper, from: number, to: number) =>
  pads(looper, from, to).map((e) => (e.kind === "pad" ? `${e.pad}@${e.beat}` : ""));

describe("layers", () => {
  it("names layers in order and starts over after a clear", () => {
    const looper = loopWithLayer();
    looper.toggleRecord(DOWNBEAT + 4);
    looper.hit("hat", DOWNBEAT + 5);
    looper.toggleRecord(DOWNBEAT + 7);
    expect(looper.layers.map((l) => l.name)).toEqual(["Layer 1", "Layer 2"]);

    looper.clear();
    looper.toggleRecord(100);
    looper.hit("kick", 100 + 4.05);
    looper.toggleRecord(100 + 5);
    expect(looper.layers.map((l) => l.name)).toEqual(["Layer 1"]);
  });

  it("silences a muted layer at once", () => {
    const looper = loopWithLayer();
    const [layer] = looper.layers;
    looper.toggleMute(layer.id);
    expect(pads(looper, 4, 8)).toEqual([]);
    looper.toggleMute(layer.id);
    expect(padsIn(looper, 4, 8)).toEqual(["kick@4", "snare@6"]);
  });

  it("plays only soloed layers while any layer is soloed", () => {
    const looper = loopWithLayer();
    looper.toggleRecord(DOWNBEAT + 4);
    looper.hit("hat", DOWNBEAT + 5);
    looper.toggleRecord(DOWNBEAT + 7);
    const [first, second] = looper.layers;

    looper.toggleSolo(second.id);
    expect(padsIn(looper, 8, 12)).toEqual(["hat@9"]);
    looper.toggleSolo(second.id);
    looper.toggleMute(first.id);
    expect(padsIn(looper, 8, 12)).toEqual(["hat@9"]);
  });

  it("keeps playing the take being recorded, whatever is soloed", () => {
    const looper = loopWithLayer();
    looper.toggleSolo(looper.layers[0].id);
    looper.toggleRecord(DOWNBEAT + 4);
    looper.hit("hat", DOWNBEAT + 5);
    expect(padsIn(looper, 8, 12)).toEqual(["kick@8", "hat@9", "snare@10"]);
  });

  it("deletes any layer, not just the last", () => {
    const looper = loopWithLayer();
    looper.toggleRecord(DOWNBEAT + 4);
    looper.hit("hat", DOWNBEAT + 5);
    looper.toggleRecord(DOWNBEAT + 7);
    looper.deleteLayer(looper.layers[0].id);
    expect(looper.layers.map((l) => l.name)).toEqual(["Layer 2"]);
  });
});

describe("editing a layer", () => {
  it("adds a hit at full volume in an empty cell; it plays on the next pass", () => {
    const looper = loopWithLayer();
    const id = looper.layers[0].id;
    looper.toggleStep(id, "hat", 6); // step 6 = beat 1.5
    expect(padsIn(looper, 4, 8)).toEqual(["kick@4", "hat@5.5", "snare@6"]);
  });

  it("removes the pad's hit from a filled cell", () => {
    const looper = loopWithLayer();
    looper.toggleStep(looper.layers[0].id, "snare", 8);
    expect(padsIn(looper, 4, 8)).toEqual(["kick@4"]);
  });

  it("finds off-grid hits in their nearest cell", () => {
    const looper = recordingLooper(1);
    looper.quantize = false;
    looper.hit("snare", DOWNBEAT + 1.1); // nearest step 4
    looper.toggleRecord(DOWNBEAT + 3);
    const layer = looper.layers[0];
    expect(stepOf(layer.hits[0].beat, looper.loopSteps)).toBe(4);
    expect(offGrid(layer.hits[0].beat)).toBeCloseTo(0.4);
    looper.toggleStep(layer.id, "snare", 4);
    expect(layer.hits).toEqual([]);
  });

  it("treats a hit at the end of the loop as part of the first cell", () => {
    expect(stepOf(3.95, 16)).toBe(0);
  });

  it("changes the volume of a hit, within 5–100%", () => {
    const looper = loopWithLayer();
    const id = looper.layers[0].id;
    looper.changeVelocity(id, "kick", 0, -0.5);
    expect(pads(looper, 4, 5)).toEqual([{ kind: "pad", pad: "kick", beat: 4, velocity: 0.5 }]);
    looper.changeVelocity(id, "kick", 0, -2);
    expect(looper.layers[0].hits[0].velocity).toBe(MIN_VELOCITY);
    looper.changeVelocity(id, "kick", 0, 5);
    expect(looper.layers[0].hits[0].velocity).toBe(1);
  });

  it("ignores volume changes on empty cells", () => {
    const looper = loopWithLayer();
    looper.changeVelocity(looper.layers[0].id, "hat", 3, -0.5);
    looper.undo(0); // only the recording itself is in the history
    expect(looper.layerCount).toBe(0);
  });
});

describe("undo (Ctrl+Z)", () => {
  it("undoes grid edits one at a time", () => {
    const looper = loopWithLayer();
    const id = looper.layers[0].id;
    looper.toggleStep(id, "hat", 2);
    looper.toggleStep(id, "kick", 0);
    looper.undo(0);
    expect(padsIn(looper, 4, 8)).toEqual(["kick@4", "hat@4.5", "snare@6"]);
    looper.undo(0);
    expect(padsIn(looper, 4, 8)).toEqual(["kick@4", "snare@6"]);
  });

  it("undoes one whole drag on a hit's volume in one step", () => {
    const looper = loopWithLayer();
    const id = looper.layers[0].id;
    looper.changeVelocity(id, "kick", 0, -0.1);
    looper.changeVelocity(id, "kick", 0, -0.1);
    looper.endEdit();
    looper.changeVelocity(id, "kick", 0, -0.1);
    looper.undo(0);
    expect(looper.layers[0].hits[0].velocity).toBeCloseTo(0.8);
    looper.undo(0);
    expect(looper.layers[0].hits[0].velocity).toBe(1);
  });

  it("brings back a deleted layer, a dropped layer and a cleared loop", () => {
    const looper = loopWithLayer();
    looper.deleteLayer(looper.layers[0].id);
    looper.undo(0);
    expect(looper.layerCount).toBe(1);

    looper.dropLast();
    looper.undo(0);
    expect(looper.layerCount).toBe(1);

    looper.clear();
    looper.setBars(4);
    looper.undo(0);
    expect(looper.layerCount).toBe(1);
    expect(looper.bars).toBe(1); // the layers' own loop length comes back too
  });

  it("removes a just-recorded layer", () => {
    const looper = loopWithLayer();
    looper.undo(0);
    expect(looper.layerCount).toBe(0);
    expect(looper.canUndo).toBe(false);
  });
});

describe("notes", () => {
  const notes = (looper: Looper, from: number, to: number) =>
    looper.eventsBetween(from, to).filter((e) => e.kind === "note");

  it("records a note from pressing the key to letting go, and plays it back from the next cycle", () => {
    const looper = recordingLooper();
    looper.noteOn("key:KeyA", "lead", 60, DOWNBEAT + 1.02);
    looper.noteOff("key:KeyA", DOWNBEAT + 2.48);
    expect(notes(looper, 0, 8)).toEqual([]); // already heard live
    expect(notes(looper, 8, 16)).toEqual([{ kind: "note", sound: "lead", settings: DEFAULT_INSTRUMENTS.lead, note: 60, beat: 9, length: 1.5, velocity: 1 }]);
  });

  it("keeps the exact start and length when quantize is off, with a shortest length", () => {
    const looper = recordingLooper();
    looper.quantize = false;
    looper.noteOn("a", "bass", 36, DOWNBEAT + 1.1);
    looper.noteOff("a", DOWNBEAT + 1.6);
    looper.noteOn("b", "bass", 38, DOWNBEAT + 3);
    looper.noteOff("b", DOWNBEAT + 3.01);
    const [first, second] = notes(looper, 8, 16);
    expect(first).toMatchObject({ beat: expect.closeTo(9.1), length: expect.closeTo(0.5) });
    expect(second).toMatchObject({ beat: 11, length: 1 / 8 });
  });

  it("gives a quick tap one 1/16 note when quantized", () => {
    const looper = recordingLooper();
    looper.noteOn("a", "lead", 60, DOWNBEAT);
    looper.noteOff("a", DOWNBEAT + 0.05);
    expect(notes(looper, 8, 16)).toEqual([{ kind: "note", sound: "lead", settings: DEFAULT_INSTRUMENTS.lead, note: 60, beat: 8, length: 0.25, velocity: 1 }]);
  });

  it("plays chords: each key is its own note", () => {
    const looper = recordingLooper();
    for (const [id, note] of [["a", 60], ["b", 64], ["c", 67]] as const) looper.noteOn(id, "lead", note, DOWNBEAT);
    for (const id of ["a", "b", "c"]) looper.noteOff(id, DOWNBEAT + 1);
    expect(notes(looper, 8, 9).map((e) => e.kind === "note" && e.note)).toEqual([60, 64, 67]);
  });

  it("ends notes still held when the take is kept", () => {
    const looper = recordingLooper();
    looper.noteOn("a", "bass", 36, DOWNBEAT + 6);
    looper.toggleRecord(DOWNBEAT + 7);
    expect(looper.layers[0].notes).toEqual([{ sound: "bass", note: 36, beat: 6, length: 1, firstCycle: 1, velocity: 1 }]);
    looper.noteOff("a", DOWNBEAT + 7.5); // nothing more happens
    expect(looper.layers[0].notes).toHaveLength(1);
  });

  it("keeps a take with only notes, and never makes a note longer than the loop", () => {
    const looper = recordingLooper(1);
    looper.noteOn("a", "lead", 60, DOWNBEAT + 1);
    looper.noteOff("a", DOWNBEAT + 11);
    looper.toggleRecord(DOWNBEAT + 12);
    expect(looper.layers[0].notes[0]).toMatchObject({ beat: 1, length: 4 });
  });

  it("ignores notes played during the count-in or while not recording", () => {
    const looper = recordingLooper();
    looper.noteOn("a", "lead", 60, DOWNBEAT - 2);
    looper.noteOff("a", DOWNBEAT + 1);
    looper.toggleRecord(DOWNBEAT + 2);
    looper.noteOn("b", "lead", 60, DOWNBEAT + 3);
    looper.noteOff("b", DOWNBEAT + 4);
    expect(looper.layerCount).toBe(0);
  });

  it("silences notes of a muted layer, and undo brings notes back", () => {
    const looper = recordingLooper();
    looper.noteOn("a", "lead", 60, DOWNBEAT);
    looper.noteOff("a", DOWNBEAT + 1);
    looper.toggleRecord(DOWNBEAT + 2);
    const id = looper.layers[0].id;
    looper.toggleMute(id);
    expect(notes(looper, 8, 16)).toEqual([]);
    looper.toggleMute(id);
    looper.deleteLayer(id);
    looper.undo(0);
    expect(notes(looper, 8, 16)).toHaveLength(1);
  });
});

describe("one pass of the loop, for exporting", () => {
  it("lists the hits and notes of the layers you hear, by beat, without the metronome", () => {
    const looper = recordingLooper();
    looper.hit("snare", DOWNBEAT + 2);
    looper.noteOn("a", "bass", 36, DOWNBEAT + 1);
    looper.noteOff("a", DOWNBEAT + 1.5);
    looper.toggleRecord(DOWNBEAT + 3);
    looper.toggleRecord(DOWNBEAT + 3);
    looper.hit("kick", DOWNBEAT + 4);
    looper.toggleRecord(DOWNBEAT + 5);
    expect(looper.loopEvents()).toEqual([
      { kind: "note", sound: "bass", settings: DEFAULT_INSTRUMENTS.bass, note: 36, beat: 1, length: 0.5, velocity: 1 },
      { kind: "pad", pad: "snare", beat: 2, velocity: 1 },
      { kind: "pad", pad: "kick", beat: 4, velocity: 1 },
    ]);
    looper.toggleMute(looper.layers[1].id);
    expect(looper.loopEvents().map((e) => e.beat)).toEqual([1, 2]);
  });
});

describe("loading a beat", () => {
  const A_MINOR = { root: 9, scale: "minor" as const };
  const beat = (): SavedLoop => ({
    bpm: 120,
    bars: 4,
    quantize: false,
    metronome: false,
    nextNumber: 1,
    layers: [
      { name: "Kick", muted: false, soloed: false, hits: [{ pad: "kick", beat: 0, velocity: 1 }], notes: [] },
      { name: "Bass", muted: false, soloed: false, hits: [], notes: [{ sound: "bass", note: 33, beat: 6, length: 1, velocity: 0.8 }] },
    ],
  });

  it("replaces the layers, tempo, loop length and metronome, keeps quantize, and starts playing at once", () => {
    const looper = new Looper();
    looper.replaceLoop(beat(), 10, A_MINOR);
    expect(looper).toMatchObject({ running: true, bpm: 120, bars: 4, metronome: false, quantize: true });
    expect(looper.layers.map((l) => l.name)).toEqual(["Kick", "Bass"]);
    expect(looper.position(10.05)).toEqual({ kind: "loop", beat: 0, cycle: 0 });
    expect(looper.eventsBetween(0, 8)).toEqual([
      { kind: "pad", pad: "kick", beat: 0, velocity: 1 },
      { kind: "note", sound: "bass", settings: DEFAULT_INSTRUMENTS.bass, note: 33, beat: 6, length: 1, velocity: 0.8 },
    ]);
  });

  it("switches while playing without losing the beat in the bar", () => {
    const looper = new Looper();
    looper.bpm = 60;
    looper.togglePlay(-0.05); // beat 0 at time 0
    looper.replaceLoop(beat(), 5.5, A_MINOR); // halfway through beat 2 of bar 2
    expect(looper.position(5.5)).toEqual({ kind: "loop", beat: 5.5, cycle: 0 });
    expect(looper.position(6)).toEqual({ kind: "loop", beat: 6.5, cycle: 0 }); // 120 BPM from here
    expect(looper.eventsBetween(5.5, 7).map((e) => e.kind)).toEqual(["note"]);
  });

  it("starts layers recorded after a beat at Layer 1", () => {
    const looper = new Looper();
    looper.bpm = 60;
    looper.replaceLoop(beat(), -0.05, A_MINOR);
    looper.toggleRecord(0);
    looper.hit("hat-closed", 1);
    looper.toggleRecord(2);
    expect(looper.layers.map((l) => l.name)).toEqual(["Kick", "Bass", "Layer 1"]);
  });

  it("keeps each layer's mute and solo, as an own beat was saved", () => {
    const looper = new Looper();
    const saved = beat();
    saved.layers[0].muted = true;
    saved.layers[1].soloed = true;
    looper.replaceLoop(saved, 0, A_MINOR);
    expect(looper.layers.map((l) => [l.muted, l.soloed])).toEqual([[true, false], [false, true]]);
  });

  it("can't be picked while recording", () => {
    const looper = recordingLooper();
    looper.replaceLoop(beat(), 1, A_MINOR);
    expect(looper).toMatchObject({ bpm: 60, bars: 2, layerCount: 0, recording: true });
  });

  it("undo brings back the loop before, with its tempo, loop length, metronome and key, in time", () => {
    const looper = loopWithLayer(); // 60 BPM, 1 bar, playing
    const C_MAJOR = { root: 0, scale: "major" as const };
    looper.replaceLoop(beat(), DOWNBEAT + 6, C_MAJOR);
    expect(looper.undo(DOWNBEAT + 7)).toEqual(C_MAJOR);
    expect(looper).toMatchObject({ bpm: 60, bars: 1, metronome: true, running: true });
    expect(looper.layers.map((l) => l.name)).toEqual(["Layer 1"]);
    // At 120 BPM, beat 6 + 2 = 8 is the downbeat; back at 60 BPM it goes on from there.
    expect(looper.position(DOWNBEAT + 8)).toEqual({ kind: "loop", beat: 1, cycle: 2 });
  });

  it("undo puts back what else picking the beat changed, once", () => {
    const looper = loopWithLayer();
    let putBack = 0;
    looper.replaceLoop(beat(), DOWNBEAT + 6, A_MINOR, () => putBack++);
    expect(putBack).toBe(0);
    looper.undo(DOWNBEAT + 7);
    looper.undo(DOWNBEAT + 7);
    expect(putBack).toBe(1);
  });

  it("leaves tempo and metronome alone when undoing anything else", () => {
    const looper = loopWithLayer();
    looper.replaceLoop(beat(), DOWNBEAT + 6, A_MINOR);
    looper.setBpm(100, DOWNBEAT + 7);
    looper.metronome = true;
    looper.deleteLayer(looper.layers[0].id);
    expect(looper.undo(DOWNBEAT + 7)).toBeNull();
    expect(looper).toMatchObject({ bpm: 100, bars: 4, metronome: true });
    expect(looper.layers.map((l) => l.name)).toEqual(["Kick", "Bass"]);
  });
});

describe("adding an empty layer (+ Layer)", () => {
  it("adds an empty layer with the next name and returns its id", () => {
    const looper = loopWithLayer();
    const id = looper.addLayer();
    expect(id).not.toBeNull();
    expect(looper.layers.map((l) => l.name)).toEqual(["Layer 1", "Layer 2"]);
    const layer = looper.layer(id!)!;
    expect(layer.hits).toEqual([]);
    expect(layer.notes).toEqual([]);
    expect(layer.muted).toBe(false);
    expect(layer.soloed).toBe(false);
  });

  it("works while stopped, and the empty layer can be filled from the grid", () => {
    const looper = new Looper();
    const id = looper.addLayer()!;
    looper.toggleStep(id, "kick", 0);
    expect(looper.layer(id)!.hits).toHaveLength(1);
  });

  it("does nothing while recording", () => {
    const looper = recordingLooper();
    expect(looper.addLayer()).toBeNull();
    expect(looper.layerCount).toBe(0);
  });

  it("is one undo step", () => {
    const looper = new Looper();
    looper.addLayer();
    looper.undo(0);
    expect(looper.layerCount).toBe(0);
    expect(looper.canUndo).toBe(false);
    expect(looper.addLayer()).not.toBeNull();
    expect(looper.layers[0].name).toBe("Layer 1");
  });

  it("is kept when saved and loaded", () => {
    const looper = new Looper();
    looper.addLayer();
    const copy = new Looper();
    copy.importLoop(looper.exportLoop());
    expect(copy.layers.map((l) => l.name)).toEqual(["Layer 1"]);
  });

  it("leaves the loop length free while every layer is empty", () => {
    const looper = new Looper();
    const id = looper.addLayer()!;
    looper.setBars(4);
    expect(looper.bars).toBe(4);

    looper.toggleStep(id, "kick", 0);
    looper.setBars(1);
    expect(looper.bars).toBe(4);

    looper.toggleStep(id, "kick", 0); // empty again
    looper.setBars(1);
    expect(looper.bars).toBe(1);
  });
});

/** A stopped 1-bar loop (16 steps) with one empty layer, for drawing notes. */
function emptyLayer(): { looper: Looper; id: number } {
  const looper = new Looper();
  looper.bars = 1;
  const id = looper.addLayer()!;
  return { looper, id };
}

const notesOf = (looper: Looper, id: number) =>
  looper.layer(id)!.notes.map((n) => `${n.sound}:${n.note}@${n.beat}+${n.length}`);

describe("drawing notes in the grid", () => {
  it("places a note at full volume with the given length in steps", () => {
    const { looper, id } = emptyLayer();
    expect(looper.placeNote(id, "bass", 36, 4, 4)).toBe(4);
    expect(notesOf(looper, id)).toEqual(["bass:36@1+1"]);
    expect(looper.layer(id)!.notes[0].velocity).toBe(1);
  });

  it("plays a placed note at once while the loop plays", () => {
    const { looper, id } = emptyLayer();
    looper.bpm = 60;
    looper.togglePlay(0); // beat 0 at 0.05 s
    looper.placeNote(id, "lead", 60, 2, 2);
    expect(looper.eventsBetween(0, 4).filter((e) => e.kind === "note")).toEqual([
      { kind: "note", sound: "lead", settings: DEFAULT_INSTRUMENTS.lead, note: 60, beat: 0.5, length: 0.5, velocity: 1 },
    ]);
  });

  it("stops a placed note at the loop end", () => {
    const { looper, id } = emptyLayer();
    expect(looper.placeNote(id, "lead", 60, 14, 4)).toBe(2);
    expect(notesOf(looper, id)).toEqual(["lead:60@3.5+0.5"]);
  });

  it("stops a placed note at the next note on the same row of the same instrument", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 6, 1);
    looper.placeNote(id, "bass", 60, 3, 1); // another instrument: no limit
    looper.placeNote(id, "lead", 62, 3, 1); // another row: no limit
    expect(looper.placeNote(id, "lead", 60, 2, 8)).toBe(4);
  });

  it("doesn't place a note on a cell its row and instrument already cover", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 0, 4);
    expect(looper.placeNote(id, "lead", 60, 2, 4)).toBeNull();
    expect(looper.placeNote(id, "pad", 60, 2, 4)).toBe(4); // another instrument may share the cell
    expect(looper.layer(id)!.notes).toHaveLength(2);
  });

  it("removes a note by clicking any cell of it", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 4, 4);
    looper.placeNote(id, "pad", 60, 4, 4);
    looper.removeNote(id, "lead", 60, 6);
    expect(notesOf(looper, id)).toEqual(["pad:60@1+1"]);
  });

  it("changes a note's length from its right edge, up to the loop end and the next note", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 4, 4);
    looper.placeNote(id, "lead", 60, 10, 2);
    expect(looper.setNoteLength(id, "lead", 60, 4, 2)).toBe(2);
    expect(looper.setNoteLength(id, "lead", 60, 4, 9)).toBe(6);
    expect(looper.setNoteLength(id, "lead", 60, 4, 0)).toBe(1); // at least one cell
    expect(looper.setNoteLength(id, "lead", 60, 10, 20)).toBe(6);
    expect(notesOf(looper, id)).toEqual(["lead:60@1+0.25", "lead:60@2.5+1.5"]);
  });

  it("changes a note's volume within 5–100%", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 4, 4);
    looper.changeNoteVelocity(id, "lead", 60, 7, -0.3);
    expect(looper.layer(id)!.notes[0].velocity).toBeCloseTo(0.7);
    looper.changeNoteVelocity(id, "lead", 60, 4, -5);
    expect(looper.layer(id)!.notes[0].velocity).toBe(MIN_VELOCITY);
  });

  it("finds a recorded note that wraps past the loop end in both its pieces", () => {
    const looper = recordingLooper(1);
    looper.noteOn("a", "bass", 36, DOWNBEAT + 3);
    looper.noteOff("a", DOWNBEAT + 5); // 2 beats from beat 3: wraps to beat 1
    looper.toggleRecord(DOWNBEAT + 6);
    const id = looper.layers[0].id;
    expect(noteSteps(looper.layers[0].notes[0], 16)).toEqual({ start: 12, steps: 8 });
    expect(looper.placeNote(id, "bass", 36, 2, 1)).toBeNull(); // in the wrapped piece
    looper.removeNote(id, "bass", 36, 1);
    expect(looper.layers[0].notes).toEqual([]);
  });

  it("places an off-grid note's cell by its nearest step", () => {
    expect(noteSteps({ beat: 1.1, length: 0.3 }, 16)).toEqual({ start: 4, steps: 1 });
    expect(noteSteps({ beat: 3.9, length: 1 }, 16)).toEqual({ start: 0, steps: 4 });
  });

  it("undoes placing and lengthening in one drag as one step", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 0, 4);
    looper.setNoteLength(id, "lead", 60, 0, 1);
    looper.setNoteLength(id, "lead", 60, 0, 3);
    looper.endEdit();
    looper.setNoteLength(id, "lead", 60, 0, 6);
    looper.endEdit();
    looper.undo(0);
    expect(notesOf(looper, id)).toEqual(["lead:60@0+0.75"]);
    looper.undo(0);
    expect(notesOf(looper, id)).toEqual([]);
  });

  it("undoes one drag on a note's volume in one step, and a removal in another", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 0, 4);
    looper.endEdit();
    looper.changeNoteVelocity(id, "lead", 60, 0, -0.1);
    looper.changeNoteVelocity(id, "lead", 60, 1, -0.1);
    looper.endEdit();
    looper.removeNote(id, "lead", 60, 0);
    looper.undo(0);
    expect(looper.layer(id)!.notes[0].velocity).toBeCloseTo(0.8);
    looper.undo(0);
    expect(looper.layer(id)!.notes[0].velocity).toBe(1);
  });

  it("locks the loop length once a note is drawn", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 0, 4);
    looper.setBars(4);
    expect(looper.bars).toBe(1);
  });
});

describe("transpose", () => {
  const A_MINOR = { root: 9, scale: "minor" as const };

  function loopWithNotes(): { looper: Looper; id: number; other: number } {
    const looper = new Looper();
    const id = looper.addLayer()!;
    looper.placeNote(id, "bass", 45, 0, 4);
    looper.placeNote(id, "lead", 69, 4, 2);
    looper.toggleStep(id, "kick", 0);
    const other = looper.addLayer()!;
    looper.placeNote(other, "pad", 57, 0, 8);
    looper.toggleMute(other);
    looper.endEdit();
    return { looper, id, other };
  }

  const notesOf = (looper: Looper) => looper.layers.map((layer) => layer.notes.map((n) => n.note));

  it("moves every note, muted layers too, and leaves drum hits alone", () => {
    const { looper } = loopWithNotes();
    expect(looper.transpose(2, A_MINOR)).toEqual({ root: 11, scale: "minor" });
    expect(notesOf(looper)).toEqual([[47, 71], [59]]);
    expect(looper.layers[0].hits.map((hit) => hit.pad)).toEqual(["kick"]);
  });

  it("moves the root along, round the octave", () => {
    const { looper } = loopWithNotes();
    expect(looper.transpose(-12, A_MINOR)).toEqual(A_MINOR);
    expect(looper.transpose(5, { root: 9, scale: "major" })).toEqual({ root: 2, scale: "major" });
  });

  it("undoes transposes back to back in one step, and returns the key from before", () => {
    const { looper } = loopWithNotes();
    looper.transpose(1, A_MINOR);
    looper.transpose(1, { root: 10, scale: "minor" });
    looper.transpose(12, { root: 11, scale: "minor" });
    expect(looper.undo(0)).toEqual(A_MINOR);
    expect(notesOf(looper)).toEqual([[45, 69], [57]]);
  });

  it("starts a new undo step after another edit", () => {
    const { looper, id } = loopWithNotes();
    looper.transpose(1, A_MINOR);
    looper.toggleStep(id, "hat", 2);
    looper.transpose(1, { root: 10, scale: "minor" });
    expect(looper.undo(0)).toEqual({ root: 10, scale: "minor" });
    expect(notesOf(looper)).toEqual([[46, 70], [58]]);
  });

  it("refuses a step that would push a note past MIDI 0–127", () => {
    const { looper } = loopWithNotes();
    expect(looper.canTranspose(127 - 69)).toBe(true);
    expect(looper.canTranspose(127 - 69 + 1)).toBe(false);
    expect(looper.canTranspose(-45)).toBe(true);
    expect(looper.canTranspose(-46)).toBe(false);
    expect(looper.transpose(-46, A_MINOR)).toBeNull();
    expect(notesOf(looper)).toEqual([[45, 69], [57]]);
  });

  it("only moves the root when there are no notes", () => {
    const looper = new Looper();
    expect(looper.transpose(3, A_MINOR)).toEqual({ root: 0, scale: "minor" });
  });

  it("is refused while recording", () => {
    const { looper } = loopWithNotes();
    looper.toggleRecord(0);
    expect(looper.canTranspose(1)).toBe(false);
    expect(looper.transpose(1, A_MINOR)).toBeNull();
  });
});

describe("chord progression", () => {
  const pop = { name: "Pop", chords: [0, 4, 5, 3].map((degree) => ({ degree, seventh: false, beats: 4 })) };

  it("is set and removed as undo steps, and saved with the loop", () => {
    const looper = new Looper();
    expect(looper.progression).toBeNull();
    expect(looper.exportLoop().progression).toBeUndefined();
    looper.setProgression(pop);
    expect(looper.exportLoop().progression).toEqual(pop);
    looper.setProgression(null);
    expect(looper.progression).toBeNull();
    looper.undo(0);
    expect(looper.progression).toEqual(pop);
    looper.undo(0);
    expect(looper.progression).toBeNull();
  });

  it("comes back with a saved loop, and stays when a beat without one is picked", () => {
    const looper = new Looper();
    looper.importLoop({ ...looper.exportLoop(), progression: pop });
    expect(looper.progression).toEqual(pop);
    looper.replaceLoop({ ...looper.exportLoop(), progression: undefined }, 0, { root: 0, scale: "major" });
    expect(looper.progression).toEqual(pop);
  });

  it("can't change while recording", () => {
    const looper = new Looper();
    looper.toggleRecord(0);
    expect(looper.setProgression(pop)).toBe(false);
    expect(looper.progression).toBeNull();
  });
});

describe("each layer keeps its own sounds", () => {
  const organ = { ...DEFAULT_INSTRUMENTS.lead, sound: "organ" as const };
  const settingsOf = (events: ReturnType<Looper["eventsBetween"]>) =>
    events.flatMap((e) => (e.kind === "note" ? [e.settings.sound] : []));

  function looperWith(sounds: Record<string, typeof organ>): Looper {
    const looper = recordingLooper();
    looper.soundNow = (id) => sounds[id] ?? DEFAULT_INSTRUMENTS[id];
    return looper;
  }

  it("keeps the sound an instrument had when its layer was recorded, after the instrument changes", () => {
    const sounds: Record<string, typeof organ> = {};
    const looper = looperWith(sounds);
    looper.noteOn("a", "lead", 60, DOWNBEAT);
    looper.noteOff("a", DOWNBEAT + 1);
    looper.toggleRecord(DOWNBEAT + 2); // Layer 1: lead as made
    sounds.lead = organ;
    looper.toggleRecord(DOWNBEAT + 2); // a new take, with lead now an organ
    looper.noteOn("b", "lead", 64, DOWNBEAT + 3);
    looper.noteOff("b", DOWNBEAT + 4);
    expect(settingsOf(looper.eventsBetween(8, 12))).toEqual([DEFAULT_INSTRUMENTS.lead.sound, "organ"]);
    looper.toggleRecord(DOWNBEAT + 5);
    expect(looper.layers.map((l) => l.sounds.lead?.sound)).toEqual([DEFAULT_INSTRUMENTS.lead.sound, "organ"]);
    expect(settingsOf(looper.loopEvents())).toEqual([DEFAULT_INSTRUMENTS.lead.sound, "organ"]);
  });

  it("gives a layer the instruments' sounds of now, as one undo step", () => {
    const sounds: Record<string, typeof organ> = {};
    const looper = looperWith(sounds);
    looper.noteOn("a", "lead", 60, DOWNBEAT);
    looper.noteOff("a", DOWNBEAT + 1);
    looper.toggleRecord(DOWNBEAT + 2);
    const layer = looper.layers[0];
    expect(looper.soundsChanged(layer)).toBe(false);
    expect(looper.useSoundsNow(layer.id)).toBe(false);
    sounds.lead = organ;
    expect(looper.soundsChanged(layer)).toBe(true);
    expect(looper.useSoundsNow(layer.id)).toBe(true);
    expect(looper.layers[0].sounds.lead).toEqual(organ);
    looper.undo(0);
    expect(looper.layers[0].sounds.lead).toEqual(DEFAULT_INSTRUMENTS.lead);
  });

  it("draws a note with the layer's sound for that instrument, or the instrument's sound of now", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 0, 1);
    looper.soundNow = (i) => (i === "lead" || i === "bass" ? { ...organ } : DEFAULT_INSTRUMENTS[i]);
    looper.placeNote(id, "lead", 62, 2, 1);
    looper.placeNote(id, "bass", 40, 4, 1);
    expect(looper.layer(id)!.sounds).toEqual({ lead: DEFAULT_INSTRUMENTS.lead, bass: organ });
  });

  it("saves the sounds of the instruments a layer uses, and fills in missing ones when loading", () => {
    const { looper, id } = emptyLayer();
    looper.placeNote(id, "lead", 60, 0, 1);
    const saved = looper.exportLoop();
    expect(saved.layers[0].sounds).toEqual({ lead: DEFAULT_INSTRUMENTS.lead });

    const old = { ...saved, layers: saved.layers.map(({ sounds: _, ...layer }) => layer) };
    const next = new Looper();
    next.soundNow = () => organ;
    next.importLoop(old);
    expect(next.layers[0].sounds).toEqual({ lead: organ });
    next.importLoop(saved);
    expect(next.layers[0].sounds).toEqual({ lead: DEFAULT_INSTRUMENTS.lead });
  });
});
