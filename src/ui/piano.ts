// The piano in piano mode: keys to play with the mouse or fingers (several
// at once, and sliding from key to key), the octave and the instrument.
// On a computer it is one row from C to the E an octave up, with the key
// letters to play it; on a phone two rows of one octave, the low one below.
// Keys in the chosen scale are bright, its root has its own color, and the
// other keys are dimmed but still play. With chord help on (on a computer)
// the white keys are named after the chord they play and the black keys rest.

import { CHORD_OFFSETS, chordFor, degreeAt } from "../chords";
import { cOf, INSTRUMENT_IDS, type InstrumentId, isBlack, noteName, type SoundRole } from "../instruments";
import { INSTRUMENT_KEYS, PIANO_KEYS } from "../input/keyboard";
import { placeInKey, ROOTS, SCALES, type ScaleId } from "../scales";
import type { MusicalKey } from "../settings";
import { button, h, setText } from "./dom";

export interface PianoHandlers {
  /**
   * A key went down. `id` names the finger or mouse; `at` is the event's time
   * (performance.now() clock); `shift` is whether Shift was held (a seventh chord).
   */
  press(id: string, offset: number, at: number, shift: boolean): void;
  release(id: string, at: number): void;
  octave(delta: number): void;
  instrument(instrument: InstrumentId): void;
  key(key: MusicalKey): void;
  /** Moves every note in the loop, and the root, `semitones` up or down. */
  transpose(semitones: number): void;
  /** Turns chord help on or off. */
  chords(): void;
}

/** Rows of keys, top row first, as [first, last] semitones above the lowest C. */
const DESKTOP_ROWS: [number, number][] = [[0, 16]];
const PHONE_ROWS: [number, number][] = [
  [12, 24],
  [0, 12],
];

const LABEL_BY_OFFSET = new Map(PIANO_KEYS.map((k) => [k.offset, k.label]));

/** What the piano plays: the instrument, the octave of its lowest C and how far that can move, and its color. */
export interface PianoInstrument {
  instrument: InstrumentId;
  octave: number;
  octaves: { min: number; max: number };
  role: SoundRole;
}

export class Piano {
  readonly el: HTMLElement;
  private readonly keyArea: HTMLElement;
  private readonly range: HTMLElement;
  private readonly octaveDown: HTMLButtonElement;
  private readonly octaveUp: HTMLButtonElement;
  private readonly instrumentSelect: HTMLSelectElement;
  private readonly options = new Map<InstrumentId, HTMLOptionElement>();
  /** Key elements by semitone above the lowest C; the top C shows twice on a phone. */
  private keys = new Map<number, HTMLElement[]>();
  private rows = DESKTOP_ROWS;
  /** The key each finger or mouse is on (null: off the keys), by pointer id. */
  private readonly pointers = new Map<number, number | null>();
  /** How many hands hold each key (by offset), and how many loop notes light each note. */
  private readonly down = new Map<number, number>();
  private readonly lit = new Map<number, number>();
  /** With chord help: how many held chords play each key's note. */
  private readonly tones = new Map<number, number>();
  /** With a chord guide: the degree of the chord that is now, and of the next one just before it comes. */
  private guideNow: number | null = null;
  private guideNext: number | null = null;
  private playing: PianoInstrument = { instrument: "lead", octave: 4, octaves: { min: 3, max: 6 }, role: "lead" };
  private lowest = cOf(4);
  private readonly rootSelect: HTMLSelectElement;
  private readonly scaleSelect: HTMLSelectElement;
  private readonly transposeDown: HTMLButtonElement;
  private readonly transposeUp: HTMLButtonElement;
  private key: MusicalKey = { root: 0, scale: "major" };
  private readonly chordsButton: HTMLButtonElement;
  private chords = false;

  constructor(private readonly handlers: PianoHandlers) {
    this.range = h("span", { class: "piano-range" });
    this.octaveDown = button("◀", "Octave down (Z)", () => handlers.octave(-1), "small");
    this.octaveUp = button("▶", "Octave up (X)", () => handlers.octave(1), "small");
    for (const id of INSTRUMENT_IDS) this.options.set(id, h("option", { value: id }));
    this.instrumentSelect = h(
      "select",
      { class: "sound-pick", "aria-label": "Instrument", title: "Instrument (keys 1–9, 0)" },
      ...this.options.values(),
    );
    const roots = ROOTS.map((name, i) => h("option", { value: String(i) }, name));
    this.rootSelect = h("select", { "aria-label": "Root note", title: "Root note" }, ...roots);
    const scales = SCALES.map((scale) => h("option", { value: scale.id }, scale.name));
    this.scaleSelect = h("select", { "aria-label": "Scale", title: "Scale" }, ...scales);
    this.transposeDown = button("▼", "Transpose the loop down a semitone (←, Shift+← for an octave)", () => handlers.transpose(-1), "small");
    this.transposeUp = button("▲", "Transpose the loop up a semitone (→, Shift+→ for an octave)", () => handlers.transpose(1), "small");
    this.instrumentSelect.tabIndex = -1;
    this.instrumentSelect.addEventListener("change", () => {
      handlers.instrument(this.instrumentSelect.value as InstrumentId);
      this.instrumentSelect.blur();
    });
    for (const select of [this.rootSelect, this.scaleSelect]) {
      // Keep keyboard focus off the menus, so Space and the arrows keep their looper meaning.
      select.tabIndex = -1;
      select.addEventListener("change", () => {
        handlers.key({ root: Number(this.rootSelect.value), scale: this.scaleSelect.value as ScaleId });
        select.blur();
      });
    }
    this.chordsButton = button("Chords", "Chord help: each white key plays a chord of the key, Shift for a seventh chord (C)", () => handlers.chords());
    this.chordsButton.classList.add("chords-toggle");
    this.keyArea = h("div", { class: "piano-keys" });
    this.el = h(
      "section",
      { class: "piano", "aria-label": "Piano" },
      h(
        "div",
        { class: "piano-bar" },
        h("div", { class: "group" }, this.octaveDown, this.range, this.octaveUp),
        h("div", { class: "group" }, this.instrumentSelect, this.chordsButton),
        h("div", { class: "group scale-pick" }, this.transposeDown, this.rootSelect, this.transposeUp, this.scaleSelect),
      ),
      this.keyArea,
    );

    this.keyArea.addEventListener("pointerdown", (e) => this.onDown(e));
    this.keyArea.addEventListener("pointermove", (e) => this.onMove(e));
    this.keyArea.addEventListener("pointerup", (e) => this.onUp(e));
    this.keyArea.addEventListener("pointercancel", (e) => this.onUp(e));
    this.keyArea.addEventListener("contextmenu", (e) => e.preventDefault());
    this.build();
  }

  /** One row on a computer, two on a phone. */
  layout(phone: boolean): void {
    const rows = phone ? PHONE_ROWS : DESKTOP_ROWS;
    if (rows === this.rows) return;
    this.releaseAll(performance.now());
    this.rows = rows;
    this.build();
    this.setChords(this.chords);
  }

  /** Names each instrument in the menu after the sound it plays. */
  showNames(names: Record<InstrumentId, string>): void {
    // Keyboard players see the number key that picks each instrument; a menu can't hide it with the style sheet.
    const touchOnly = matchMedia("(hover: none) and (pointer: coarse)").matches;
    for (const { label, instrument } of INSTRUMENT_KEYS) {
      const option = this.options.get(instrument);
      if (option) setText(option, touchOnly ? names[instrument] : `${label} · ${names[instrument]}`);
    }
  }

  /** Shows the instrument the piano plays and the octave of the lowest C. */
  show(playing: PianoInstrument): void {
    this.playing = playing;
    const { instrument, octave, octaves, role } = playing;
    this.lowest = cOf(octave);
    this.instrumentSelect.value = instrument;
    this.el.dataset.role = role;
    const top = this.rows.reduce((max, [, last]) => Math.max(max, last), 0);
    setText(this.range, `${noteName(this.lowest)}–${noteName(this.lowest + top)}`);
    this.octaveDown.disabled = octave <= octaves.min;
    this.octaveUp.disabled = octave >= octaves.max;
    this.label();
    this.paint();
  }

  /** Chord help works on a computer only: there the white keys play chords. */
  get chordsActive(): boolean {
    return this.chords && this.rows === DESKTOP_ROWS;
  }

  /** Turns chord help on or off. */
  setChords(on: boolean): void {
    this.chords = on;
    this.chordsButton.classList.toggle("on", on);
    this.el.classList.toggle("chords", this.chordsActive);
    this.label();
    this.paint();
  }

  /** Names the C keys after their note, or with chord help each white key after its chord. */
  private label(): void {
    for (const [offset, els] of this.keys) {
      const name = this.lowest + offset;
      const degree = this.chordsActive ? degreeAt(offset) : null;
      const text = this.chordsActive ? (degree === null ? "" : chordFor(this.key, degree).name) : name % 12 === 0 ? noteName(name) : "";
      for (const el of els) {
        const label = el.querySelector<HTMLElement>(".note");
        if (label) setText(label, text);
      }
    }
  }

  /** Greys out a transpose button when that way isn't possible now (recording, or a note out of range). */
  showTranspose(down: boolean, up: boolean): void {
    this.transposeDown.disabled = !down;
    this.transposeUp.disabled = !up;
  }

  /** Shows which keys are in the scale, and the root. */
  showKey(key: MusicalKey): void {
    this.key = key;
    this.rootSelect.value = String(key.root);
    this.scaleSelect.value = key.scale;
    this.label();
    this.paint();
  }

  /** A key is held (by a hand, the mouse or a computer key), or let go. */
  setDown(offset: number, down: boolean): void {
    this.count(this.down, offset, down);
    this.paint();
  }

  /** Marks a note of a held chord (with chord help), apart from the key pressed for it. */
  setTone(offset: number, on: boolean): void {
    this.count(this.tones, offset, on);
    this.paint();
  }

  /** Puts a strip (the chord guide) between the piano's bar and its keys. */
  addAboveKeys(el: HTMLElement): void {
    this.el.insertBefore(el, this.keyArea);
  }

  /** With chord help: lights the key of the chord that is now, and blinks the next one (degrees, or null). */
  setGuide(now: number | null, next: number | null): void {
    if (now === this.guideNow && next === this.guideNext) return;
    this.guideNow = now;
    this.guideNext = next;
    this.paint();
  }

  /** Lights a note while the loop plays it. */
  light(note: number, on: boolean): void {
    this.count(this.lit, note, on);
    this.paint();
  }

  clearLights(): void {
    this.lit.clear();
    this.paint();
  }

  /** Lets go of every key held with the mouse or fingers. */
  releaseAll(at: number): void {
    for (const id of this.pointers.keys()) this.leave(id, at);
    this.pointers.clear();
  }

  private build(): void {
    this.keys.clear();
    const rows = this.rows.map(([first, last]) => {
      const row = h("div", { class: "piano-row" });
      const whites = [];
      for (let offset = first; offset <= last; offset++) if (!isBlack(offset)) whites.push(offset);
      row.style.setProperty("--whites", String(whites.length));
      for (let offset = first; offset <= last; offset++) {
        const black = isBlack(offset);
        const key = h(
          "div",
          { class: black ? "piano-key black" : "piano-key white" },
          h("span", { class: "note" }),
          h("span", { class: "letter keys-only" }, LABEL_BY_OFFSET.get(offset) ?? ""),
        );
        key.dataset.offset = String(offset);
        // A black key sits on the line between the white keys left and right of it.
        if (black) key.style.setProperty("--at", String(whites.filter((w) => w < offset).length));
        row.append(key);
        this.keys.set(offset, [...(this.keys.get(offset) ?? []), key]);
      }
      return row;
    });
    this.keyArea.replaceChildren(...rows);
    this.show(this.playing);
  }

  private paint(): void {
    for (const [offset, els] of this.keys) {
      const down = (this.down.get(offset) ?? 0) > 0;
      const lit = (this.lit.get(this.lowest + offset) ?? 0) > 0;
      // With chord help the white keys are chords (I has the root's color) and the black keys rest.
      const degree = degreeAt(offset);
      const place = !this.chordsActive
        ? placeInKey(this.lowest + offset, this.key.root, this.key.scale)
        : degree === null ? "out" : degree % 7 === 0 ? "root" : "in";
      for (const el of els) {
        el.classList.toggle("down", down);
        el.classList.toggle("tone", (this.tones.get(offset) ?? 0) > 0);
        el.classList.toggle("guide-now", this.chordsActive && this.guideNow !== null && offset === CHORD_OFFSETS[this.guideNow]);
        el.classList.toggle("guide-next", this.chordsActive && this.guideNext !== null && offset === CHORD_OFFSETS[this.guideNext]);
        el.classList.toggle("lit", lit);
        el.classList.toggle("root", place === "root");
        el.classList.toggle("out", place === "out");
      }
    }
  }

  private count(map: Map<number, number>, key: number, on: boolean): void {
    const n = Math.max(0, (map.get(key) ?? 0) + (on ? 1 : -1));
    if (n === 0) map.delete(key);
    else map.set(key, n);
  }

  private offsetAt(x: number, y: number): number | null {
    const key = document.elementFromPoint(x, y)?.closest<HTMLElement>(".piano-key");
    if (!key || !this.keyArea.contains(key)) return null;
    return Number(key.dataset.offset);
  }

  private onDown(e: PointerEvent): void {
    const key = (e.target as HTMLElement).closest<HTMLElement>(".piano-key");
    if (!key) return;
    e.preventDefault();
    // Keep getting this pointer's moves and release, even outside the keys.
    this.keyArea.setPointerCapture(e.pointerId);
    this.enter(e.pointerId, Number(key.dataset.offset), e.timeStamp, e.shiftKey);
  }

  private onMove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    const offset = this.offsetAt(e.clientX, e.clientY);
    if (offset === this.pointers.get(e.pointerId)) return;
    // Sliding onto another key plays it.
    this.leave(e.pointerId, e.timeStamp);
    if (offset !== null) this.enter(e.pointerId, offset, e.timeStamp, e.shiftKey);
    else this.pointers.set(e.pointerId, null);
  }

  private onUp(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.leave(e.pointerId, e.timeStamp);
    this.pointers.delete(e.pointerId);
  }

  private enter(pointerId: number, offset: number, at: number, shift: boolean): void {
    this.pointers.set(pointerId, offset);
    this.handlers.press(`pointer:${pointerId}`, offset, at, shift);
  }

  private leave(pointerId: number, at: number): void {
    if (this.pointers.get(pointerId) == null) return;
    this.pointers.set(pointerId, null);
    this.handlers.release(`pointer:${pointerId}`, at);
  }
}
