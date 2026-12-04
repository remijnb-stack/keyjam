// The piano in piano mode: keys to play with the mouse or fingers (several
// at once, and sliding from key to key), the octave and the synth sound.
// On a computer it is one row from C to the E an octave up, with the key
// letters to play it; on a phone two rows of one octave, the low one below.
// Keys in the chosen scale are bright, its root has its own color, and the
// other keys are dimmed but still play.

import { cOf, isBlack, noteName, OCTAVES, soundRole, SYNTH_SOUNDS, type SynthSound } from "../instruments";
import { PIANO_KEYS, SOUND_KEYS } from "../input/keyboard";
import { placeInKey, ROOTS, SCALES, type ScaleId } from "../scales";
import type { MusicalKey } from "../settings";
import { button, h, setText } from "./dom";

export interface PianoHandlers {
  /** A key went down. `id` names the finger or mouse; `at` is the event's time (performance.now() clock). */
  press(id: string, offset: number, at: number): void;
  release(id: string, at: number): void;
  octave(delta: number): void;
  sound(sound: SynthSound): void;
  key(key: MusicalKey): void;
  /** Moves every note in the loop, and the root, `semitones` up or down. */
  transpose(semitones: number): void;
}

/** Rows of keys, top row first, as [first, last] semitones above the lowest C. */
const DESKTOP_ROWS: [number, number][] = [[0, 16]];
const PHONE_ROWS: [number, number][] = [
  [12, 24],
  [0, 12],
];

const LABEL_BY_OFFSET = new Map(PIANO_KEYS.map((k) => [k.offset, k.label]));

export class Piano {
  readonly el: HTMLElement;
  private readonly keyArea: HTMLElement;
  private readonly range: HTMLElement;
  private readonly octaveDown: HTMLButtonElement;
  private readonly octaveUp: HTMLButtonElement;
  private readonly soundSelect: HTMLSelectElement;
  /** Key elements by semitone above the lowest C; the top C shows twice on a phone. */
  private keys = new Map<number, HTMLElement[]>();
  private rows = DESKTOP_ROWS;
  /** The key each finger or mouse is on (null: off the keys), by pointer id. */
  private readonly pointers = new Map<number, number | null>();
  /** How many hands hold each key (by offset), and how many loop notes light each note. */
  private readonly down = new Map<number, number>();
  private readonly lit = new Map<number, number>();
  private lowest = cOf(OCTAVES.lead.start);
  private sound: SynthSound = "lead";
  private octave = OCTAVES.lead.start;
  private readonly rootSelect: HTMLSelectElement;
  private readonly scaleSelect: HTMLSelectElement;
  private readonly transposeDown: HTMLButtonElement;
  private readonly transposeUp: HTMLButtonElement;
  private key: MusicalKey = { root: 0, scale: "major" };

  constructor(private readonly handlers: PianoHandlers) {
    this.range = h("span", { class: "piano-range" });
    this.octaveDown = button("◀", "Octave down (Z)", () => handlers.octave(-1), "small");
    this.octaveUp = button("▶", "Octave up (X)", () => handlers.octave(1), "small");
    // Keyboard players see the number key that picks each instrument; a menu can't hide it with the style sheet.
    const touchOnly = matchMedia("(hover: none) and (pointer: coarse)").matches;
    const keyFor = new Map(SOUND_KEYS.map((k) => [k.sound, k.label]));
    const sounds = SYNTH_SOUNDS.map(({ id, name }) => {
      const key = keyFor.get(id);
      return h("option", { value: id }, key && !touchOnly ? `${key} · ${name}` : name);
    });
    this.soundSelect = h("select", { class: "sound-pick", "aria-label": "Instrument", title: "Instrument (keys 1–9, 0)" }, ...sounds);
    const roots = ROOTS.map((name, i) => h("option", { value: String(i) }, name));
    this.rootSelect = h("select", { "aria-label": "Root note", title: "Root note" }, ...roots);
    const scales = SCALES.map((scale) => h("option", { value: scale.id }, scale.name));
    this.scaleSelect = h("select", { "aria-label": "Scale", title: "Scale" }, ...scales);
    this.transposeDown = button("▼", "Transpose the loop down a semitone (←, Shift+← for an octave)", () => handlers.transpose(-1), "small");
    this.transposeUp = button("▲", "Transpose the loop up a semitone (→, Shift+→ for an octave)", () => handlers.transpose(1), "small");
    this.soundSelect.tabIndex = -1;
    this.soundSelect.addEventListener("change", () => {
      handlers.sound(this.soundSelect.value as SynthSound);
      this.soundSelect.blur();
    });
    for (const select of [this.rootSelect, this.scaleSelect]) {
      // Keep keyboard focus off the menus, so Space and the arrows keep their looper meaning.
      select.tabIndex = -1;
      select.addEventListener("change", () => {
        handlers.key({ root: Number(this.rootSelect.value), scale: this.scaleSelect.value as ScaleId });
        select.blur();
      });
    }
    this.keyArea = h("div", { class: "piano-keys" });
    this.el = h(
      "section",
      { class: "piano", "aria-label": "Piano" },
      h(
        "div",
        { class: "piano-bar" },
        h("div", { class: "group" }, this.octaveDown, this.range, this.octaveUp),
        this.soundSelect,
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
  }

  /** Shows the synth sound and the octave of the lowest C. */
  show(sound: SynthSound, octave: number): void {
    this.sound = sound;
    this.octave = octave;
    this.lowest = cOf(octave);
    this.soundSelect.value = sound;
    this.el.dataset.role = soundRole(sound);
    const top = this.rows.reduce((max, [, last]) => Math.max(max, last), 0);
    setText(this.range, `${noteName(this.lowest)}–${noteName(this.lowest + top)}`);
    this.octaveDown.disabled = octave <= OCTAVES[sound].min;
    this.octaveUp.disabled = octave >= OCTAVES[sound].max;
    for (const [offset, els] of this.keys) {
      const name = this.lowest + offset;
      for (const el of els) {
        const label = el.querySelector<HTMLElement>(".note");
        if (label) setText(label, name % 12 === 0 ? noteName(name) : "");
      }
    }
    this.paint();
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
    this.paint();
  }

  /** A key is held (by a hand, the mouse or a computer key), or let go. */
  setDown(offset: number, down: boolean): void {
    this.count(this.down, offset, down);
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
    this.show(this.sound, this.octave);
  }

  private paint(): void {
    for (const [offset, els] of this.keys) {
      const down = (this.down.get(offset) ?? 0) > 0;
      const lit = (this.lit.get(this.lowest + offset) ?? 0) > 0;
      const place = placeInKey(this.lowest + offset, this.key.root, this.key.scale);
      for (const el of els) {
        el.classList.toggle("down", down);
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
    this.enter(e.pointerId, Number(key.dataset.offset), e.timeStamp);
  }

  private onMove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    const offset = this.offsetAt(e.clientX, e.clientY);
    if (offset === this.pointers.get(e.pointerId)) return;
    // Sliding onto another key plays it.
    this.leave(e.pointerId, e.timeStamp);
    if (offset !== null) this.enter(e.pointerId, offset, e.timeStamp);
    else this.pointers.set(e.pointerId, null);
  }

  private onUp(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.leave(e.pointerId, e.timeStamp);
    this.pointers.delete(e.pointerId);
  }

  private enter(pointerId: number, offset: number, at: number): void {
    this.pointers.set(pointerId, offset);
    this.handlers.press(`pointer:${pointerId}`, offset, at);
  }

  private leave(pointerId: number, at: number): void {
    if (this.pointers.get(pointerId) == null) return;
    this.pointers.set(pointerId, null);
    this.handlers.release(`pointer:${pointerId}`, at);
  }
}
