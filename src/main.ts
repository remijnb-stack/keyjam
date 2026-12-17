import "./style.css";
import { AudioEngine, type Mixer, type PlayingNote } from "./audio/engine";
import { clampOffset, heardTime } from "./audio/latency";
import { Scheduler } from "./audio/scheduler";
import { delayTailSeconds, REVERB_SECONDS } from "./audio/effects";
import { encodeWav, foldTail, ringOutLength } from "./audio/wav";
import { type BeatEffects, beatLoop, currentSends, withSends } from "./beats";
import { cleanName, findBeat, loadMyBeats, saveMyBeats, withBeat, withoutBeat } from "./myBeats";
import { chordFor, degreeAt } from "./chords";
import { findChords } from "./findChords";
import { fromPreset, layOut, PRESETS, type Slot, slotAt, withSlot } from "./progressions";
import { actionForKey, type Action, type Mode } from "./input/keyboard";
import { cOf, INSTRUMENT_IDS, type InstrumentId, type Patch } from "./instruments";
import { copyKit, DEFAULT_KIT, type Kit, PAD_BY_CODE, PAD_BY_ID, PAD_ROWS, PADS } from "./kit";
import { isEmpty, type LoopEvent, Looper, type SavedLoop, type SoundFx, STEPS_PER_BEAT, withLayerSounds } from "./looper/looper";
import { loadChords, loadKey, loadOffset, type MusicalKey, saveChords, saveKey, saveOffset } from "./settings";
import { cleanSettings } from "./sound";
import {
  addBlock,
  firstStore,
  freeName,
  loadProjects,
  nameFree,
  newProject,
  removeBlock,
  removeProject,
  rename,
  saveProjects,
} from "./projects";
import {
  copy as copyPlacement,
  copySong,
  move as movePlacement,
  place,
  placement,
  remove as removePlacement,
  DEFAULT_SETTINGS,
  resize as resizePlacement,
  setPlacement,
  type Song,
  songBars,
  songEvents,
  SongPlayer,
  toggleMute as toggleTrackMute,
  toggleSolo as toggleTrackSolo,
} from "./song";
import { loadSession } from "./storage";
import { cleanSynthSettings, DEFAULT_INSTRUMENTS, instrumentPatch, type SynthSettings, withSound } from "./synthSettings";
import { fitOctave, SYNTH_SOUNDS, type SynthSoundId } from "./synthSounds";
import { download } from "./ui/dom";
import type { SynthParam } from "./ui/instrument";
import type { Param } from "./ui/sound";
import type { SongRange } from "./ui/song";
import { View } from "./ui/view";

const SAVE_DELAY_MS = 400;
/** Seconds rendered past the loop's end for an export, for sounds that ring on (plus the delay's echoes, which follow the tempo). */
const EXPORT_TAIL = 3 + REVERB_SECONDS;
/** How long the note lasts that plays when the player picks a sound. */
const PICK_NOTE_SECONDS = 0.6;

const looper = new Looper();
/** Every project; the first time, the loop from before projects becomes Block 1 of the first one. */
const store = loadProjects(() => firstStore(loadSession(), loadKey()));
/** The open project. Drums and Piano edit its open block. */
let project = store.projects[store.current];
let kit: Kit = project.kit;
/** The sound each instrument plays and how the player shaped it; recorded layers keep their own copy. */
let instruments = project.instruments;
looper.soundNow = (id) => instruments[id];
looper.importLoop(project.blocks[project.open].loop);
looper.bpm = project.bpm;

let engine: AudioEngine | null = null;
let scheduler: Scheduler | null = null;
/** Plays the song (the Song view's timeline), or the rest of it while recording into one block of it. */
const songPlayer = new SongPlayer();
let songScheduler: Scheduler | null = null;
/** Whether the Song view is showing. The keys still play the pads or the piano below it. */
let songView = false;
/** The placed block clicked last, for Delete. */
let selectedPlacement: number | null = null;
/** Where the next recording in the song goes. */
let songRange: SongRange | null = null;
/** The placed block being recorded into, while recording in the song. */
let songRecording: number | null = null;
/** The song as it was before each change, for Ctrl+Z in the Song view. */
let songHistory: Song[] = [];
/** The player's own latency correction for recording, in ms. */
let offsetMs = loadOffset();
/** The pad whose sound the Sound block shows. */
let selectedPad: string | null = null;
/** Drums or piano: what the keys and the play area play. */
let mode: Mode = "drums";
/** The instrument the piano plays, and the octave of its lowest C for each instrument. */
let instrument: InstrumentId = "lead";
const octaves = Object.fromEntries(
  INSTRUMENT_IDS.map((id) => [id, SYNTH_SOUNDS[instruments[id].sound].octaves.start]),
) as Record<InstrumentId, number>;
/** The piano's root note and scale: the open block's. */
let musicalKey = project.blocks[project.open].key;
/** The player's own beats, kept in this browser. */
let myBeats = loadMyBeats();
/** Chord help: the white piano keys play whole chords of the key. Remembered in this browser. */
let chords = loadChords();
/** Follow the chord guide: every chord key plays the chord that is now (only with a progression). */
let follow = false;
/** Synth notes held down now, by key or finger: one, or a whole chord (whose notes it marks on the piano). */
const held = new Map<string, { playing: PlayingNote[]; offset: number; tones: number[] }>();

const view = new View(
  document.querySelector<HTMLElement>("#app")!,
  PAD_ROWS,
  {
    action: dispatch,
    bars: (bars) => {
      looper.setBars(bars);
      refresh();
    },
    quantize: () => {
      looper.quantize = !looper.quantize;
      refresh();
    },
    offset: (ms) => {
      offsetMs = clampOffset(ms);
      saveOffset(offsetMs);
    },
    start: boot,
    layer: {
      mute: (id) => edit(() => looper.toggleMute(id)),
      solo: (id) => edit(() => looper.toggleSolo(id)),
      remove: (id) => edit(() => looper.deleteLayer(id)),
      useSoundsNow: (id) => edit(() => looper.useSoundsNow(id)),
      findChords: findChordsFor,
      export: () => void exportWav(),
    },
    addLayer: () => edit(() => looper.addLayer()),
    editor: {
      toggle: (id, pad, step) => edit(() => looper.toggleStep(id, pad, step)),
      preview,
      velocity: (id, pad, step, delta) => edit(() => looper.changeVelocity(id, pad, step, delta)),
      placeNote: (id, sound, note, step, steps) => edit(() => looper.placeNote(id, sound, note, step, steps)),
      removeNote: (id, sound, note, step) => edit(() => looper.removeNote(id, sound, note, step)),
      noteLength: (id, sound, note, step, steps) => edit(() => looper.setNoteLength(id, sound, note, step, steps)),
      noteVelocity: (id, sound, note, step, delta) => edit(() => looper.changeNoteVelocity(id, sound, note, step, delta)),
      previewNote,
      endEdit: () => looper.endEdit(),
    },
    select: (padId) => dispatch({ type: "select", padId }),
    sound: {
      choose: (padId, sampleId) => changeSound(padId, { sample: sampleId }, true),
      set: (padId, param: Param, value) => changeSound(padId, { [param]: value }, false),
      reset: () => {
        if (!confirm("Put every pad back to its default sound?")) return;
        kit = copyKit(DEFAULT_KIT);
        void loadKitSamples();
        kitChanged();
      },
      close: deselect,
    },
    instrument: {
      choose: chooseSound,
      set: (id, param: SynthParam, value) => changeInstrument(id, { ...instruments[id], [param]: value }),
      reset: (id) => changeInstrument(id, { ...DEFAULT_INSTRUMENTS[id] }),
    },
    mode: (next) => {
      setSongView(false);
      setMode(next);
    },
    songView: setSongView,
    song: {
      place: (block, track, bar) => {
        const b = project.blocks.find((x) => x.id === block);
        if (b) songEdit(() => place(project.song, block, track, bar, b.loop.bars) !== null);
      },
      move: (id, track, bar, copying) =>
        songEdit(() => (copying ? copyPlacement(project.song, id, track, bar) !== null : movePlacement(project.song, id, track, bar))),
      resize: (id, bars) => songEdit(() => resizePlacement(project.song, id, bars)),
      select: (id) => {
        selectedPlacement = id;
        if (id !== null) songRange = null;
        showSong();
      },
      open: openPlaced,
      range: (range) => {
        songRange = range;
        selectedPlacement = null;
        showSong();
      },
      playFrom: (bar) => playSong(bar),
      mute: (track) => songEdit(() => (toggleTrackMute(project.song, track), true), false),
      solo: (track) => songEdit(() => (toggleTrackSolo(project.song, track), true), false),
      export: () => void exportSong(),
    },
    placement: {
      // One drag of a slider, or ▼ ▲ pressed in a row, is one undo step.
      set: (id, change) => songEdit(() => setPlacement(project.song, id, change), true, `${id}:${Object.keys(change).join()}`),
      reset: (id) => songEdit(() => setPlacement(project.song, id, DEFAULT_SETTINGS)),
      close: () => {
        selectedPlacement = null;
        showSong();
      },
    },
    piano: {
      press: noteOn,
      release: noteOff,
      octave: changeOctave,
      instrument: setInstrument,
      key: (key) => {
        looper.endEdit(); // a new transpose after picking a key is its own undo step
        setKey(key);
      },
      transpose,
      chords: toggleChords,
    },
    guide: {
      pick: (name) => {
        const preset = PRESETS.find((p) => p.name === name);
        edit(() => looper.setProgression(preset ? fromPreset(preset) : null));
      },
      change: (index, degree) => {
        const progression = looper.progression;
        if (progression) edit(() => looper.setProgression(withSlot(progression, looper.loopBeats, index, degree)));
      },
      follow: toggleFollow,
    },
    beats: {
      pick: (beat) => loadBeat(beatLoop(beat), beat.key, beat.effects),
      pickMine: (beat) => loadBeat(beat.loop, beat.key),
      save: saveBeat,
      remove: deleteBeat,
    },
    project: {
      openProject,
      newProject: startProject,
      renameProject: (i) => renameEntry(store.projects, i, "project"),
      removeProject: deleteProject,
      openBlock,
      addBlock: newBlock,
      renameBlock: (i) => renameEntry(project.blocks, i, "block"),
      removeBlock: deleteBlock,
    },
  },
  () => view.updateLayers(looper),
);
view.updateLayers(looper);
view.piano.showTranspose(looper.canTranspose(-1), looper.canTranspose(1));
view.showMyBeats(myBeats);
view.showProjects(store);
view.showKit(kit, selectedPad);
view.setMode(mode);
view.showInstruments(instruments);
showPiano();
view.piano.showKey(musicalKey);
view.piano.setChords(chords);
showGuide();
showPianoInGrid();

// Saving: the open project (kit, sounds, tempo, the open block) is saved shortly after each change, and when the page goes away.

let saveTimer: number | undefined;

function scheduleSave(): void {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, SAVE_DELAY_MS);
}

function saveNow(): void {
  clearTimeout(saveTimer);
  capture();
  saveProjects(store);
}

/** Writes what's being played and edited into the open project and its open block. */
function capture(): void {
  project.kit = kit;
  project.instruments = instruments;
  project.bpm = looper.bpm;
  const block = project.blocks[project.open];
  block.loop = looper.exportLoop();
  block.key = { ...musicalKey };
}

window.addEventListener("pagehide", saveNow);

// Audio

/** Audio may only start after a key press or click, so the first one starts it. */
function boot(): void {
  if (engine) return;
  const audio = new AudioEngine(`${import.meta.env.BASE_URL}samples/808/`);
  engine = audio;
  view.showOverlay("Loading sounds…");

  void loadKitSamples().then(() => {
    view.hideOverlay();
    scheduler = new Scheduler(
      looper,
      () => audio.ctx.currentTime,
      (event, time) => {
        playEvent(audio, event, time);
        const delayMs = (time - audio.ctx.currentTime) * 1000;
        if (event.kind === "pad") view.flash(event.pad, delayMs);
        if (event.kind === "note" && event.sound === instrument) {
          view.flashNote(event.note, delayMs, ((event.length * 60) / looper.bpm) * 1000);
        }
      },
    );
    scheduler.start();
    songScheduler = new Scheduler(
      songPlayer,
      () => audio.ctx.currentTime,
      (event, time) => {
        playEvent(audio, event, time);
        const delayMs = (time - audio.ctx.currentTime) * 1000;
        if (event.kind === "pad") view.flash(event.pad, delayMs);
        if (event.kind === "note" && event.sound === instrument) {
          view.flashNote(event.note, delayMs, ((event.length * 60) / looper.bpm) * 1000);
        }
      },
    );
    songScheduler.start();
    requestAnimationFrame(frame);
  });
}

/** Plays one of the loop's sounds at `time`, on the speakers or into an export. */
function playEvent(out: AudioEngine | Mixer, event: LoopEvent, time: number): void {
  if (event.kind === "click") {
    out.click(event.accent, time);
  } else if (event.kind === "note") {
    out.playNote(withFx(instrumentPatch(event.settings), event.fx), event.note, time, (event.length * 60) / looper.bpm, event.velocity, event.ramp);
  } else {
    const pad = PAD_BY_ID.get(event.pad);
    if (pad) out.playPad(pad, withFx(kit[pad.id], event.fx), { time, velocity: event.velocity });
  }
}

/**
 * A sound with a placed block's effects added to its own (each at most full),
 * and, for a pad, its pitch moved; notes come with their pitch already moved.
 */
function withFx<T extends { pitch?: number; drive?: number; reverb?: number; delay?: number }>(sound: T, fx?: SoundFx): T {
  if (!fx) return sound;
  const add = (own: number | undefined, more: number) => Math.min(1, (own ?? 0) + more);
  return {
    ...sound,
    ...(sound.pitch !== undefined ? { pitch: sound.pitch + fx.pitch } : {}),
    drive: add(sound.drive, fx.drive),
    reverb: add(sound.reverb, fx.reverb),
    delay: add(sound.delay, fx.delay),
  };
}

/**
 * Saves one pass of the loop as it sounds now (muted layers stay silent, no
 * metronome) as a WAV file. Sounds ringing past the end are folded back onto
 * the start, so the file loops without a seam.
 */
async function exportWav(): Promise<void> {
  const audio = engine;
  if (!audio || looper.layerCount === 0) return;
  const seconds = (looper.loopBeats * 60) / looper.bpm;
  const name = `keyjam-${looper.bpm}bpm-${looper.bars}bar${looper.bars > 1 ? "s" : ""}.wav`;
  view.setExporting(true, looper);
  try {
    const rendered = await audio.render(seconds + EXPORT_TAIL + delayTailSeconds(looper.bpm), looper.bpm, (mixer) => {
      for (const event of looper.loopEvents()) playEvent(mixer, event, (event.beat * 60) / looper.bpm);
    });
    const frames = Math.round(seconds * rendered.sampleRate);
    const channels = [0, 1].map((c) => foldTail(rendered.getChannelData(c), frames));
    download(new Blob([encodeWav(channels, rendered.sampleRate)], { type: "audio/wav" }), name);
  } catch (error) {
    console.error("Couldn't export the loop", error);
    alert("Sorry, the loop couldn't be saved as a WAV file.");
  } finally {
    view.setExporting(false, looper);
  }
}

/**
 * Saves the whole song as a WAV file, as you hear it (muted tracks and layers
 * stay silent, no metronome), from bar 1 to the end of its last block and on
 * until its last sound has rung out.
 */
async function exportSong(): Promise<void> {
  const audio = engine;
  const bars = songBars(project.song);
  if (!audio || bars === 0) return;
  const bpm = looper.bpm;
  const seconds = (bars * 4 * 60) / bpm;
  const safe = project.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "song";
  const name = `keyjam-${safe}-${bpm}bpm-${bars}bar${bars > 1 ? "s" : ""}.wav`;
  const events = currentSongEvents();
  view.setSongExporting(true);
  try {
    const rendered = await audio.render(seconds + EXPORT_TAIL + delayTailSeconds(bpm), bpm, (mixer) => {
      for (const event of events) playEvent(mixer, event, (event.beat * 60) / bpm);
    });
    const all = [0, 1].map((c) => rendered.getChannelData(c));
    const frames = ringOutLength(all, Math.round(seconds * rendered.sampleRate));
    const channels = all.map((c) => c.slice(0, frames));
    download(new Blob([encodeWav(channels, rendered.sampleRate)], { type: "audio/wav" }), name);
  } catch (error) {
    console.error("Couldn't export the song", error);
    alert("Sorry, the song couldn't be saved as a WAV file.");
  } finally {
    view.setSongExporting(false);
  }
}

/** Loads the samples the kit uses; pads whose sample fails are greyed out. */
async function loadKitSamples(): Promise<void> {
  const audio = engine;
  if (!audio) return;
  await Promise.all(PADS.map((pad) => audio.load(kit[pad.id].sample)));
  view.markUnavailable(PADS.filter((pad) => audio.failed(kit[pad.id].sample)).map((pad) => pad.id));
}

function frame(): void {
  if (engine) {
    engine.setTempo(looper.bpm);
    // A recording in the song ends when the looper stops, however it stopped.
    if (songRecording !== null && !looper.running) endSongRecording();
    view.render(looper, engine.ctx.currentTime);
    view.renderSong(songPlayer.songBeat(engine.ctx.currentTime));
    renderGuide(engine.ctx.currentTime);
    view.renderAudio(engine.latency, offsetMs);
  }
  requestAnimationFrame(frame);
}

/** Plays a pad without recording it: for picking and shaping sounds. */
function preview(padId: string): void {
  const pad = PAD_BY_ID.get(padId);
  if (!engine || !pad) return;
  engine.playPad(pad, kit[padId], { live: true });
  view.flash(padId);
}

/** Changes part of a pad's sound. A new sample loads first, then plays. */
function changeSound(padId: string, change: Partial<Kit[string]>, play: boolean): void {
  const next = cleanSettings({ ...kit[padId], ...change });
  if (!next) return;
  kit = { ...kit, [padId]: next };
  kitChanged();
  if (!engine || !play) return;
  void engine.load(next.sample).then(() => {
    view.markUnavailable(PADS.filter((pad) => engine!.failed(kit[pad.id].sample)).map((pad) => pad.id));
    preview(padId);
  });
}

function deselect(): void {
  selectedPad = null;
  view.showKit(kit, selectedPad);
}

function kitChanged(): void {
  view.showKit(kit, selectedPad);
  scheduleSave();
}

// Piano

function setMode(next: Mode): void {
  releaseAllNotes();
  mode = next;
  view.setMode(mode);
}

function showPiano(): void {
  const { octaves: range, role } = SYNTH_SOUNDS[instruments[instrument].sound];
  view.piano.show({ instrument, octave: octaves[instrument], octaves: range, role });
  view.showInstrument(instrument, instruments[instrument]);
  showPianoInGrid();
}

/** The grid's piano rows follow the piano: its instrument, octave and key. */
function showPianoInGrid(): void {
  view.showPianoInEditor({ instrument, lowest: cOf(octaves[instrument]), key: musicalKey });
}

/** Plays a note drawn in the grid once, at full volume, `steps` 1/16 notes long. */
function previewNote(id: InstrumentId, note: number, steps: number): void {
  if (!engine) return;
  const seconds = (steps / STEPS_PER_BEAT) * (60 / looper.bpm);
  engine.playNote(patchFor(id), note, engine.ctx.currentTime, seconds, 1);
}

/** An instrument's sound, as the player set it up. */
function patchFor(id: InstrumentId): Patch {
  return instrumentPatch(instruments[id]);
}

/**
 * Changes how an instrument sounds, from the next note it plays; layers
 * already recorded keep the sound they have. With another sound, the instrument's octave moves only if the
 * new sound doesn't go there.
 */
function changeInstrument(id: InstrumentId, settings: SynthSettings): void {
  const next = cleanSynthSettings(id, settings);
  const newSound = next.sound !== instruments[id].sound;
  instruments = { ...instruments, [id]: next };
  if (newSound) {
    octaves[id] = fitOctave(octaves[id], next.sound);
    view.showInstruments(instruments);
  }
  if (id === instrument && newSound) showPiano();
  else if (id === instrument) view.showInstrument(id, next);
  scheduleSave();
}

/** Picks the sound an instrument plays, and plays the scale's root on it to hear it. */
function chooseSound(id: InstrumentId, sound: SynthSoundId): void {
  changeInstrument(id, withSound(instruments[id], sound));
  if (!engine) return;
  void engine.ctx.resume();
  engine.playNote(patchFor(id), cOf(octaves[id]) + musicalKey.root, engine.ctx.currentTime, PICK_NOTE_SECONDS, 1);
}

/** Picks the instrument the piano plays. Held notes keep their own sound until let go. */
function setInstrument(id: InstrumentId): void {
  instrument = id;
  showPiano();
}

/** Sets the piano's root note and scale, and remembers them. */
function setKey(key: MusicalKey): void {
  musicalKey = key;
  saveKey(key);
  view.piano.showKey(key);
  showPianoInGrid();
  showGuide();
}

/**
 * Moves every synth note in the loop, and the root with it, `semitones` up or
 * down. Refused while recording or when a note would leave the MIDI range.
 */
function transpose(semitones: number): void {
  const key = edit(() => looper.transpose(semitones, musicalKey));
  if (key) setKey(key);
}

function changeOctave(delta: number): void {
  const { min, max } = SYNTH_SOUNDS[instruments[instrument].sound].octaves;
  octaves[instrument] = Math.min(max, Math.max(min, octaves[instrument] + delta));
  showPiano();
}

/** Turns chord help on or off, and remembers it. Held notes keep sounding until let go. */
function toggleChords(): void {
  chords = !chords;
  saveChords(chords);
  view.piano.setChords(chords);
}

/** Follows the chord guide, or stops following it. Following turns chord help on. */
function toggleFollow(): void {
  if (!looper.progression) return;
  follow = !follow;
  if (follow && !chords) toggleChords();
  showGuide();
}

/** The open block's progression laid over its loop (none: empty). */
function guideSlots(): Slot[] {
  const progression = looper.progression;
  return progression ? layOut(progression, looper.loopBeats) : [];
}

/**
 * The chord of the guide at audio time `time`: stopped or counting in, the
 * first. `ahead` beats are added, so a chord played just before a change
 * already gets the next one.
 */
function slotIndexAt(time: number, ahead = 0): number {
  const slots = guideSlots();
  if (slots.length === 0) return -1;
  const position = looper.position(time);
  return position?.kind === "loop" ? slotAt(slots, position.beat + ahead, looper.loopBeats) : 0;
}

/**
 * Finds chords for a layer's notes, from the block's key: they become the
 * block's progression (one undo step), shown in the guide above the piano.
 */
function findChordsFor(id: number): void {
  const layer = looper.layer(id);
  const progression = layer && findChords(layer.notes, musicalKey, looper.loopBeats);
  if (!progression || !edit(() => looper.setProgression(progression))) return;
  if (songView) setSongView(false);
  if (mode !== "piano") setMode("piano");
}

/** Shows the open block's progression in the guide. */
function showGuide(): void {
  view.guide.show({
    progression: looper.progression,
    slots: guideSlots(),
    loopBeats: looper.loopBeats,
    key: musicalKey,
    follow,
    locked: looper.recording,
  });
}

/** Moves the guide along with the loop: the chord that is now, and the next one in the last beat before it. */
function renderGuide(now: number): void {
  const slots = guideSlots();
  if (slots.length === 0) {
    view.guide.render(-1, -1, null);
    view.piano.setGuide(null, null);
    return;
  }
  const position = looper.position(now);
  let index = 0;
  let next = -1;
  let fraction: number | null = null;
  if (position?.kind === "loop") {
    index = slotAt(slots, position.beat, looper.loopBeats);
    fraction = position.beat / looper.loopBeats;
    const slot = slots[index];
    const left = slot.start + slot.beats - position.beat;
    if (slots.length > 1 && left <= Math.min(1, slot.beats / 2)) next = (index + 1) % slots.length;
  }
  view.guide.render(index, next, fraction);
  const nextDegree = next >= 0 && slots[next].degree !== slots[index].degree ? slots[next].degree : null;
  view.piano.setGuide(slots[index].degree, nextDegree);
}

/** How far ahead a chord played in Follow looks, in beats: a press just before a change gets the new chord. */
const FOLLOW_AHEAD_BEATS = 0.125;

/**
 * The notes a piano key plays, in semitones above the lowest C: its own, or
 * with chord help its chord (none on a black key). Following the guide, every
 * chord key plays the chord heard at `heard` (K L ; an octave up).
 */
function offsetsFor(offset: number, shift: boolean, heard: number): number[] {
  if (!view.piano.chordsActive) return [offset];
  const degree = degreeAt(offset);
  if (degree === null) return [];
  const slots = guideSlots();
  if (follow && slots.length > 0) {
    const slot = slots[slotIndexAt(heard, FOLLOW_AHEAD_BEATS)];
    return chordFor(musicalKey, slot.degree + (degree >= 7 ? 7 : 0), shift || slot.seventh).notes;
  }
  return chordFor(musicalKey, degree, shift).notes;
}

/** Marks the pressed key, and with chord help the notes of its chord. */
function showHeld(offset: number, tones: number[], on: boolean): void {
  view.piano.setDown(offset, on);
  for (const o of tones) view.piano.setTone(o, on);
}

/**
 * A piano key went down: `offset` semitones above the lowest C, held by `id`
 * (a key or a finger). With chord help it plays the key's chord, a seventh
 * chord with `shift`; each note is recorded as a note of its own.
 */
function noteOn(id: string, offset: number, pressedAt: number, shift = false): void {
  if (!engine || held.has(id)) return;
  const heard = heardAt(pressedAt);
  const offsets = offsetsFor(offset, shift, heard);
  if (offsets.length === 0) return;
  void engine.ctx.resume();
  const time = engine.liveTime(pressedAt);
  const playing = offsets.map((o, i) => {
    const note = cOf(octaves[instrument]) + o;
    looper.noteOn(`${id}#${i}`, instrument, note, heard);
    return engine!.startNote(patchFor(instrument), note, { time, live: true });
  });
  const tones = view.piano.chordsActive ? offsets : [];
  held.set(id, { playing, offset, tones });
  showHeld(offset, tones, true);
}

function noteOff(id: string, releasedAt: number): void {
  const key = held.get(id);
  if (!engine || !key) return;
  held.delete(id);
  const time = engine.liveTime(releasedAt);
  const heard = heardAt(releasedAt);
  key.playing.forEach((playing, i) => {
    playing.release(time);
    looper.noteOff(`${id}#${i}`, heard);
  });
  showHeld(key.offset, key.tones, false);
  if (looper.recording) view.updateLayers(looper);
}

/** Lets go of every note, so none keeps sounding when keys or fingers get lost. */
function releaseAllNotes(): void {
  const now = performance.now();
  view.piano.releaseAll(now);
  for (const id of [...held.keys()]) noteOff(id, now);
}

// Looper

/** After the loop changes, drop what was booked ahead and book it again. */
function resync(): void {
  if (!engine || !scheduler) return;
  engine.cancelAfter(engine.ctx.currentTime);
  view.cancelFlashes();
  // Cancelling drops everything booked, so both the loop and the song book again.
  scheduler.resync();
  songScheduler?.resync();
}

/** Redraws everything that depends on the looper, and saves. */
function refresh(): void {
  view.updateLayers(looper);
  showGuide();
  view.piano.showTranspose(looper.canTranspose(-1), looper.canTranspose(1));
  if (engine) view.render(looper, engine.ctx.currentTime);
  scheduleSave();
}

/** Applies a change to the layers, so the loop and the screen follow it at once. */
function edit<T>(change: () => T): T {
  const result = change();
  resync();
  refresh();
  return result;
}

/**
 * Picks a beat, built-in or the player's own: it replaces the loop, sets the
 * piano's key and any effects the beat needs. A playing loop switches in time;
 * a stopped one starts at once. Ctrl+Z goes back, effects included.
 */
function loadBeat(loop: SavedLoop, key: MusicalKey, effects?: BeatEffects): void {
  if (!engine || !scheduler || looper.recording) return;
  void engine.ctx.resume();
  const before = effects && currentSends(kit, instruments, effects);
  // The beat's layers keep the sounds it sets up, effects included.
  const sounds = effects ? withSends(kit, instruments, effects).instruments : instruments;
  looper.replaceLoop(withLayerSounds(loop, sounds), engine.ctx.currentTime, musicalKey, before && (() => setSends(before)));
  setKey(key);
  if (effects) setSends(effects);
  edit(() => {});
}

/** Sets Reverb and Delay on pads and instruments, as a beat asks. */
function setSends(effects: BeatEffects): void {
  ({ kit, instruments } = withSends(kit, instruments, effects));
  view.showKit(kit, selectedPad);
  view.showInstrument(instrument, instruments[instrument]);
  scheduleSave();
}

/** Saves the loop as it is now, with the piano's key, as one of the player's own beats. */
function saveBeat(name: string): boolean {
  const clean = cleanName(name);
  if (!clean || looper.recording || looper.layers.every(isEmpty)) return false;
  const existing = findBeat(myBeats, clean);
  if (existing && !confirm(`Replace your beat “${existing.name}” with this loop?`)) return false;
  const next = withBeat(myBeats, { name: clean, loop: looper.exportLoop(), key: { ...musicalKey } });
  if (!saveMyBeats(next)) {
    alert("Sorry, this browser wouldn't keep the beat.");
    return false;
  }
  myBeats = next;
  view.showMyBeats(myBeats);
  return true;
}

function deleteBeat(name: string): void {
  if (!confirm(`Delete your beat “${name}”?`)) return;
  const next = withoutBeat(myBeats, name);
  if (!saveMyBeats(next)) return;
  myBeats = next;
  view.showMyBeats(myBeats);
}

// Projects and blocks. Nothing opens while recording; the loop stops when another block opens.

/** Puts the open project's open block in the looper: stopped, at the project's tempo, in the block's key. */
function showBlock(): void {
  releaseAllNotes();
  const block = project.blocks[project.open];
  const quantize = looper.quantize;
  looper.importLoop(block.loop);
  looper.bpm = project.bpm;
  looper.quantize = quantize;
  if (view.editorOpen) view.closeEditor();
  setKey(block.key);
  view.showProjects(store);
  showSong();
  edit(() => {});
}

/** Shows the open project: its kit and instrument sounds, then its open block. */
function showProject(): void {
  project = store.projects[store.current];
  kit = project.kit;
  instruments = project.instruments;
  for (const id of INSTRUMENT_IDS) octaves[id] = fitOctave(octaves[id], instruments[id].sound);
  view.showKit(kit, selectedPad);
  view.showInstruments(instruments);
  showPiano();
  void loadKitSamples();
  showBlock();
}

function openBlock(index: number): void {
  if (looper.recording || index === project.open || !project.blocks[index]) return;
  capture();
  project.open = index;
  showBlock();
}

function newBlock(): void {
  if (looper.recording) return;
  capture();
  addBlock(project);
  showBlock();
}

function deleteBlock(index: number): void {
  const block = project.blocks[index];
  if (looper.recording || !block || !confirm(`Delete the block “${block.name}”?`)) return;
  const wasOpen = index === project.open;
  if (!wasOpen) capture();
  songHistory.push(copySong(project.song));
  if (!removeBlock(project, index)) return;
  refreshSongPlayer();
  if (wasOpen) return showBlock();
  view.showProjects(store);
  showSong();
  scheduleSave();
}

function openProject(index: number): void {
  if (looper.recording || index === store.current || !store.projects[index]) return;
  capture();
  stopSong();
  songHistory = [];
  selectedPlacement = null;
  songRange = null;
  store.current = index;
  showProject();
}

function startProject(): void {
  if (looper.recording) return;
  const name = prompt("Name for the new project", freeName("Project", store.projects));
  if (name === null) return;
  if (!nameFree(store.projects, name)) {
    alert("That name is empty or another project has it already.");
    return;
  }
  capture();
  store.projects.push(newProject(name));
  store.current = store.projects.length - 1;
  showProject();
}

function deleteProject(index: number): void {
  const doomed = store.projects[index];
  if (looper.recording || !doomed || !confirm(`Delete the project “${doomed.name}” with all its blocks?`)) return;
  const wasOpen = index === store.current;
  if (!wasOpen) capture();
  if (wasOpen) stopSong();
  if (!removeProject(store, index)) return;
  if (wasOpen) {
    songHistory = [];
    selectedPlacement = null;
    songRange = null;
    return showProject();
  }
  view.showProjects(store);
  scheduleSave();
}

/** Asks for a new name for a project or block; refused when empty or taken. */
function renameEntry(list: { name: string }[], index: number, what: "project" | "block"): void {
  const entry = list[index];
  if (looper.recording || !entry) return;
  const name = prompt(`New name for the ${what} “${entry.name}”`, entry.name);
  if (name === null) return;
  if (!rename(list, index, name)) {
    alert(`That name is empty or another ${what} has it already.`);
    return;
  }
  view.showProjects(store);
  showSong();
  scheduleSave();
}

// The song: blocks placed on the timeline, played in the Song view.

function setSongView(on: boolean): void {
  if (on === songView) return;
  songView = on;
  // The song stops when leaving its view, unless a recording in it goes on.
  if (!on && songRecording === null) stopSong();
  view.setSongView(on);
  showSong();
}

function showSong(): void {
  view.showSong({
    song: project.song,
    blocks: project.blocks.map((b) => ({ id: b.id, name: b.name, bars: b.loop.bars, root: b.key.root })),
    selected: selectedPlacement,
    range: songRange,
    recording: songRecording,
  });
  const p = songView && selectedPlacement !== null ? placement(project.song, selectedPlacement) : undefined;
  const block = p && project.blocks.find((b) => b.id === p.block);
  view.showPlacement(p && block ? { placement: p, blockName: block.name, key: block.key } : null);
}

/** The last song edit's merge key: edits with the same key in a row share one undo step. */
let lastSongEdit: string | null = null;

/**
 * Changes the song: `change` returns false when refused (doesn't fit), and the
 * song is drawn as it is either way. With `undoable`, Ctrl+Z in the Song view
 * takes it back; edits in a row with the same `mergeKey` are one step.
 */
function songEdit(change: () => boolean, undoable = true, mergeKey: string | null = null): void {
  if (songRecording !== null) return showSong();
  const before = copySong(project.song);
  const merging = mergeKey !== null && mergeKey === lastSongEdit;
  lastSongEdit = mergeKey;
  if (change()) {
    if (undoable && !merging) songHistory.push(before);
    refreshSongPlayer();
    scheduleSave();
  }
  showSong();
}

/** The song's sounds as they are now: the open block as it's being edited, the rest as saved. */
function currentSongEvents(exclude?: number) {
  capture();
  return songEvents(project.song, project.blocks, instruments, exclude);
}

/** After a change, a playing song plays the new version from where it is (or stops when it's empty). */
function refreshSongPlayer(): void {
  if (!songPlayer.running || songRecording !== null) return;
  const bars = songBars(project.song);
  if (bars === 0) return stopSong();
  songPlayer.setEvents(currentSongEvents(), bars * 4);
  resyncSong();
}

function resyncSong(): void {
  resync();
}

function stopSong(): void {
  if (!songPlayer.running) return;
  songPlayer.stop();
  resyncSong();
}

/** Plays the song from `bar` (0-based) to its end, over and over. Stops the loop first. */
function playSong(bar = 0): void {
  if (!engine || songRecording !== null || looper.recording) return;
  const bars = songBars(project.song);
  if (bars === 0) return;
  void engine.ctx.resume();
  const now = engine.ctx.currentTime;
  if (looper.running) {
    looper.togglePlay(now);
    edit(() => {});
  }
  songPlayer.bpm = looper.bpm;
  songPlayer.metronome = looper.metronome;
  songPlayer.playSong(currentSongEvents(), bars, now, Math.min(bar, bars - 1) * 4);
  resyncSong();
}

/**
 * Space in the Song view, with bars chosen on a track: a new block of that
 * length goes there and opens, and the looper records into it with a count-in
 * while the song plays the same bars around it, in time.
 */
function recordInSong(range: SongRange): void {
  if (!engine || !scheduler) return;
  const bars = range.bars as SavedLoop["bars"];
  if (![1, 2, 4, 8, 16].includes(bars)) return;
  void engine.ctx.resume();
  const now = engine.ctx.currentTime;
  stopSong();
  if (looper.running) looper.togglePlay(now);
  capture();
  const before = copySong(project.song);
  const block = addBlock(project, bars);
  const placed = place(project.song, block.id, range.track, range.bar, bars);
  if (!placed) {
    removeBlock(project, project.blocks.length - 1);
    showBlock();
    return;
  }
  songHistory.push(before);
  songRange = null;
  selectedPlacement = null;
  songRecording = placed.id;
  showBlock();
  looper.toggleRecord(now);
  songPlayer.bpm = looper.bpm;
  songPlayer.metronome = false; // the looper clicks, count-in included
  songPlayer.play(songEvents(project.song, project.blocks, instruments, placed.id), range.bar * 4, bars * 4, looper.timeAt(0));
  resyncSong();
  edit(() => {});
}

function endSongRecording(): void {
  songRecording = null;
  stopSong();
  showSong();
}

/** Double-click on a placed block: open it in Drums or Piano. */
function openPlaced(id: number): void {
  const p = placement(project.song, id);
  const index = p ? project.blocks.findIndex((b) => b.id === p.block) : -1;
  if (index < 0 || looper.recording) return;
  setSongView(false);
  if (index !== project.open) openBlock(index);
}

/** Keys in the Song view; true when handled here. */
function songAction(action: Action, now: number): boolean {
  switch (action.type) {
    case "play":
      // Stops whatever plays (a recording in the song too); otherwise plays the song.
      if (looper.running) {
        looper.togglePlay(now);
        if (songRecording !== null) endSongRecording();
        edit(() => {});
      } else if (songPlayer.running) stopSong();
      else playSong();
      return true;
    case "record":
      if (songRecording !== null) return false; // keeps the take, as in the loop
      if (looper.recording) return false;
      if (songRange) recordInSong(songRange);
      return true;
    case "delete":
    case "dropLast":
      if (looper.recording) return action.type === "delete";
      if (selectedPlacement !== null) {
        const id = selectedPlacement;
        selectedPlacement = null;
        songEdit(() => removePlacement(project.song, id));
      }
      return true;
    case "undo": {
      if (looper.recording) return true;
      const before = songHistory.pop();
      if (before) {
        project.song = before;
        lastSongEdit = null;
        if (selectedPlacement !== null && !placement(before, selectedPlacement)) selectedPlacement = null;
        refreshSongPlayer();
        scheduleSave();
        showSong();
      }
      return true;
    }
    case "clear":
      // Esc lets go of the selection first; it never clears the open block from the Song view.
      if (songRange || selectedPlacement !== null) {
        songRange = null;
        selectedPlacement = null;
        showSong();
        return true;
      }
      if (view.projectOpen) view.showProject(false);
      else if (view.beatsOpen) view.showBeats(false);
      else if (selectedPad !== null) deselect();
      return true;
    case "transpose":
      return true;
    default:
      return false;
  }
}

/** The audio-clock time the player was hearing at `pressedAt` (an event's timestamp), for recording. */
function heardAt(pressedAt?: number): number {
  const audio = engine!;
  const now = audio.ctx.currentTime;
  const handlerDelay = pressedAt === undefined ? 0 : (performance.now() - pressedAt) / 1000;
  return heardTime({ now, handlerDelay, latency: audio.latency, offsetMs });
}

/** `pressedAt` is the key event's timestamp (performance.now() clock), if known. */
function dispatch(action: Action, pressedAt?: number): void {
  // Switching what the keys play needs no sound, so it works while sounds load.
  if (action.type === "mode") return setMode(mode === "drums" ? "piano" : "drums");
  if (action.type === "octave") return changeOctave(action.delta);
  if (action.type === "instrument") return setInstrument(action.instrument);
  if (action.type === "chords") return toggleChords();
  if (action.type === "follow") return toggleFollow();
  if (action.type === "beats") return view.showBeats(!view.beatsOpen);
  // Transposes back to back are one undo step; anything else in between starts a new one.
  if (action.type !== "transpose") looper.endEdit();
  if (action.type === "transpose" && !songView) return transpose(action.semitones);
  if (!engine || !scheduler) return;
  void engine.ctx.resume();
  const now = engine.ctx.currentTime;
  if (songView && songAction(action, now)) return;

  switch (action.type) {
    case "pad": {
      const pad = PAD_BY_ID.get(action.padId);
      if (!pad) return;
      engine.playPad(pad, kit[pad.id], { time: engine.liveTime(pressedAt), live: true });
      // Record the hit where the player meant it: at what they were hearing.
      looper.hit(pad.id, heardAt(pressedAt));
      view.flash(pad.id);
      if (looper.recording) view.updateLayers(looper);
      return;
    }
    case "note":
      // Played from the keyboard listener, which also sees the key go up.
      return;
    case "select":
      selectedPad = action.padId;
      view.showKit(kit, selectedPad);
      preview(action.padId);
      return;
    case "record":
      looper.toggleRecord(now);
      break;
    case "play":
      looper.togglePlay(now);
      break;
    case "dropLast":
      looper.dropLast();
      break;
    case "undo": {
      // Undoing a picked beat also brings back the piano's key from before.
      const key = looper.undo(now);
      if (key) setKey(key);
      break;
    }
    case "clear":
      // Esc closes what's open first (editor, Sound, then Beats), so it never clears the loop by surprise.
      if (view.editorOpen) {
        view.closeEditor();
        return;
      }
      if (selectedPad !== null) {
        deselect();
        return;
      }
      if (view.beatsOpen) {
        view.showBeats(false);
        return;
      }
      if (view.projectOpen) {
        view.showProject(false);
        return;
      }
      looper.clear();
      break;
    case "metronome":
      looper.metronome = !looper.metronome;
      if (songPlayer.running && songRecording === null) {
        songPlayer.metronome = looper.metronome;
        resyncSong();
      }
      break;
    case "tempo":
      looper.setBpm(looper.bpm + action.delta, now);
      songPlayer.setBpm(looper.bpm, now);
      if (songPlayer.running) resyncSong();
      break;
  }
  edit(() => {});
}

window.addEventListener("keydown", (event) => {
  // Typing a beat's name plays nothing.
  if (event.target instanceof HTMLInputElement && event.target.type === "text") return;
  if (!engine) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.key === "Shift") return;
    event.preventDefault();
    boot();
    return;
  }
  const action = actionForKey(event, (code) => PAD_BY_CODE.get(code)?.id, mode);
  if (!action) return;
  event.preventDefault();
  if (action.type === "note") noteOn(`key:${event.code}`, action.offset, event.timeStamp, event.shiftKey);
  else dispatch(action, event.timeStamp);
});

window.addEventListener("keyup", (event) => noteOff(`key:${event.code}`, event.timeStamp));
// Key-ups are lost when the window loses focus, so let go of everything then.
window.addEventListener("blur", releaseAllNotes);

// On a touch screen only the end of a tap allows sound to start, and a phone
// may pause it while another app is in front. So try again then.
function resumeAudio(): void {
  if (engine && engine.ctx.state !== "running") void engine.ctx.resume();
}
window.addEventListener("pointerup", resumeAudio);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) releaseAllNotes();
  else resumeAudio();
});
