// The layer editor: a grid with a column per 1/16 note and the beat numbers
// above it. It follows the Drums | Piano mode.
//
// Drums: a row per pad. Click an empty cell to add a hit (and hear it), click
// a hit to remove it, and drag up or down (or scroll) on a hit for its volume.
//
// Piano: a row per piano key on screen (17 semitones, highest at the top,
// moving with the octave). Notes of the chosen instrument are bars: press on
// an empty cell and drag right to draw one (a click uses the last length),
// click a bar to remove it, drag up or down (or scroll) on it for volume, and
// drag its right edge for length. Notes of other instruments show faint.

import { type InstrumentId, isBlack, noteName, type SoundRole } from "../instruments";
import { type Mode, PIANO_KEYS } from "../input/keyboard";
import type { Pad } from "../kit";
import { BEATS_PER_BAR, type Layer, type Looper, noteSteps, offGrid, STEPS_PER_BEAT, stepOf } from "../looper/looper";
import { placeInKey } from "../scales";
import type { MusicalKey } from "../settings";
import { DEFAULT_INSTRUMENTS, instrumentRoles } from "../synthSettings";
import { button, h, keysOrTouch, setText } from "./dom";

export interface EditorHandlers {
  toggle(layerId: number, pad: string, step: number): void;
  /** Plays a pad once, to hear a hit being added. */
  preview(pad: string): void;
  velocity(layerId: number, pad: string, step: number, delta: number): void;
  /** Draws a note; returns its length in steps, or null if none was placed. */
  placeNote(layerId: number, instrument: InstrumentId, note: number, step: number, steps: number): number | null;
  removeNote(layerId: number, instrument: InstrumentId, note: number, step: number): void;
  /** Sets the length of the note covering `step`; returns its new length in steps. */
  noteLength(layerId: number, instrument: InstrumentId, note: number, step: number, steps: number): number | null;
  noteVelocity(layerId: number, instrument: InstrumentId, note: number, step: number, delta: number): void;
  /** Plays a note once, `steps` long, to hear it being placed. */
  previewNote(instrument: InstrumentId, note: number, steps: number): void;
  endEdit(): void;
  close(): void;
}

/** What the piano plays: the grid's piano rows follow it. */
export interface PianoContext {
  instrument: InstrumentId;
  /** MIDI note of the lowest key on screen. */
  lowest: number;
  key: MusicalKey;
}

/** Pixels of vertical drag for the full volume range. */
const DRAG_RANGE = 120;
/** Movement below this many pixels is a click, not a drag. */
const DRAG_THRESHOLD = 4;
/** Volume change per wheel notch (deltaY 100). */
const WHEEL_STEP = 0.1;
/** Piano rows: as many semitones as the piano on a computer, C up to the E an octave higher. */
const PIANO_ROWS = 17;
/** Length of a note placed with a plain click, before any note was drawn: one beat. */
const FIRST_NOTE_STEPS = STEPS_PER_BEAT;

const LABEL_BY_OFFSET = new Map(PIANO_KEYS.map((k) => [k.offset, k.label]));

type Drag =
  | { kind: "hit"; pad: string; step: number; lastY: number; moved: number }
  | { kind: "volume"; note: number; step: number; lastY: number; moved: number }
  | { kind: "draw"; note: number; start: number; steps: number; drawn: boolean }
  | { kind: "length"; note: number; start: number };

export class Editor {
  readonly el: HTMLElement;
  private readonly title: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly labels: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly playhead: HTMLElement;
  private readonly above: HTMLElement;
  private readonly below: HTMLElement;
  private cells = new Map<string, HTMLElement>();
  private bars: HTMLElement[] = [];
  private names = new Map<string, string>();
  private readonly nameEls = new Map<string, HTMLElement>();
  /** What the grid was last built for; it is rebuilt when this changes. */
  private built = "";
  private steps = 0;
  private drag: Drag | null = null;
  private mode: Mode = "drums";
  private piano: PianoContext = { instrument: "lead", lowest: 60, key: { root: 0, scale: "major" } };
  private roles = instrumentRoles(DEFAULT_INSTRUMENTS);
  /** Length of the last note placed, for the next click; kept until the page reloads. */
  private lastSteps = FIRST_NOTE_STEPS;
  private looper: Looper | null = null;
  layerId: number | null = null;

  constructor(
    private readonly pads: Pad[],
    private readonly handlers: EditorHandlers,
  ) {
    this.title = h("h2", {});
    this.hint = h("span", { class: "hint" });
    this.labels = h("div", { class: "editor-labels" });
    this.playhead = h("span", { class: "editor-playhead" });
    this.grid = h("div", { class: "editor-grid" });
    this.above = h("span", { class: "editor-outside" });
    this.below = h("span", { class: "editor-outside" });
    this.el = h(
      "section",
      { class: "editor", "aria-label": "Layer editor" },
      h(
        "div",
        { class: "editor-head" },
        this.title,
        this.hint,
        button("✕", "Close the editor (Esc)", () => this.handlers.close(), "small"),
      ),
      h("div", { class: "editor-body" }, this.labels, h("div", { class: "editor-scroll" }, this.grid)),
    );
    this.el.hidden = true;

    this.grid.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.grid.addEventListener("pointermove", (e) => this.onPointerMove(e));
    this.grid.addEventListener("pointerup", () => this.onPointerUp());
    this.grid.addEventListener("pointercancel", () => this.onPointerUp());
    this.grid.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
  }

  /** Row labels in drum mode: each pad's current sound name. */
  setNames(names: Map<string, string>): void {
    this.names = names;
    for (const [padId, el] of this.nameEls) setText(el, names.get(padId) ?? "");
  }

  /** Drums or piano: which rows the grid shows. */
  setMode(mode: Mode): void {
    this.mode = mode;
    this.endDrag();
    this.redraw();
  }

  /** What each instrument's sound is for, to color its notes. */
  setRoles(roles: Record<InstrumentId, SoundRole>): void {
    this.roles = roles;
    this.redraw();
  }

  /** The instrument, octave and key the piano rows follow. */
  setPiano(piano: PianoContext): void {
    if (piano.instrument !== this.piano.instrument) this.endDrag();
    this.piano = piano;
    this.redraw();
  }

  get open(): boolean {
    return this.layerId !== null;
  }

  show(layerId: number): void {
    this.layerId = layerId;
    this.el.hidden = false;
  }

  hide(): void {
    this.endDrag();
    this.layerId = null;
    this.el.hidden = true;
  }

  /** Redraws the open layer. Closes the editor if the layer is gone. */
  update(looper: Looper): void {
    this.looper = looper;
    if (this.layerId === null) return;
    const layer = looper.layer(this.layerId);
    if (!layer) {
      this.hide();
      return;
    }
    const piano = this.mode === "piano";
    const shape = piano ? `piano:${this.piano.lowest}:${this.piano.key.root}:${this.piano.key.scale}` : "drums";
    if (this.built !== `${shape}:${looper.loopSteps}`) this.build(shape, looper.loopSteps);
    setText(this.title, layer.name);
    if (piano) this.drawNotes(layer);
    else this.drawHits(layer);
  }

  /** Moves the playhead; `fraction` is the position in the loop (0..1), or null when stopped. */
  renderPlayhead(fraction: number | null): void {
    this.playhead.hidden = fraction === null;
    if (fraction !== null) this.playhead.style.left = `${fraction * 100}%`;
  }

  /** Stops a drag that can't go on (the rows changed), so the next one gets its own undo step. */
  private endDrag(): void {
    if (this.drag === null) return;
    this.drag = null;
    this.handlers.endEdit();
  }

  /** Draws the open layer again, after the rows it needs changed. */
  private redraw(): void {
    if (this.looper) this.update(this.looper);
  }

  /** Piano rows from the top: their MIDI notes, highest first. */
  private pianoNotes(): number[] {
    return Array.from({ length: PIANO_ROWS }, (_, i) => this.piano.lowest + PIANO_ROWS - 1 - i);
  }

  /** Builds the beat numbers, row labels and cells for drum or piano rows. */
  private build(shape: string, steps: number): void {
    this.built = `${shape}:${steps}`;
    this.steps = steps;
    this.cells.clear();
    this.nameEls.clear();
    this.grid.style.setProperty("--steps", String(steps));
    const piano = this.mode === "piano";
    this.hint.replaceChildren(
      ...(piano
        ? keysOrTouch(
            "Click or drag right to draw a note · click a note to remove it · drag up/down or scroll for volume · drag its right edge for length",
            "Tap or drag right to draw a note · tap a note to remove it · drag up or down for volume, its right edge for length",
          )
        : keysOrTouch(
            "Click to add or remove a hit · drag up/down or scroll on a hit for volume",
            "Tap to add or remove a hit · drag up or down on a hit for volume",
          )),
    );

    // Rows: an id, a label and a class for the row's cells.
    const rows = piano
      ? this.pianoNotes().map((note) => {
          const place = placeInKey(note, this.piano.key.root, this.piano.key.scale);
          const tone = `${place === "in" ? "" : ` ${place}`}${isBlack(note) ? " black" : ""}`;
          const letter = LABEL_BY_OFFSET.get(note - this.piano.lowest) ?? "";
          const label = h(
            "div",
            { class: `editor-label note-label${tone}` },
            h("kbd", { class: "keys-only" }, letter),
            h("span", {}, noteName(note)),
          );
          return { id: String(note), label, tone: ` note-row${tone}` };
        })
      : this.pads.map((pad) => {
          const name = h("span", {}, this.names.get(pad.id) ?? "");
          this.nameEls.set(pad.id, name);
          const label = h("div", { class: `editor-label row-${pad.row}` }, h("kbd", { class: "keys-only" }, pad.label), name);
          return { id: pad.id, label, tone: ` row-${pad.row}` };
        });

    // Every item is placed by hand, so note bars can lie over the cells.
    const place = (el: HTMLElement, row: number, column: number) => {
      el.style.gridRow = String(row);
      el.style.gridColumn = String(column);
      return el;
    };
    const stepsPerBar = BEATS_PER_BAR * STEPS_PER_BEAT;
    const items: HTMLElement[] = [];
    // Beat numbers 1 2 3 4 per bar, on the first cell of each beat.
    for (let step = 0; step < steps; step++) {
      const beat = step % STEPS_PER_BEAT === 0 ? String(((step / STEPS_PER_BEAT) % BEATS_PER_BAR) + 1) : "";
      items.push(place(h("span", { class: `beat-number${step % stepsPerBar === 0 ? " bar" : ""}` }, beat), 1, step + 1));
    }
    rows.forEach((row, i) => {
      for (let step = 0; step < steps; step++) {
        let edge = "";
        if (step % stepsPerBar === 0) edge = " bar";
        else if (step % STEPS_PER_BEAT === 0) edge = " beat";
        const odd = Math.floor(step / STEPS_PER_BEAT) % 2 === 1 ? " odd" : "";
        const cell = place(h("span", { class: `cell${row.tone}${edge}${odd}` }), i + 2, step + 1);
        cell.dataset.row = row.id;
        cell.dataset.step = String(step);
        this.cells.set(`${row.id}:${step}`, cell);
        items.push(cell);
      }
    });
    this.bars = [];
    this.grid.replaceChildren(...items, this.playhead);

    const head = h("div", { class: "editor-label-spacer" });
    if (piano) head.append(this.above);
    const foot = piano ? [h("div", { class: "editor-label-foot" }, this.below)] : [];
    this.labels.replaceChildren(head, ...rows.map((row) => row.label), ...foot);
  }

  /** Drum mode: fills the cells that hold hits, with their volume and off-grid tick. */
  private drawHits(layer: Layer): void {
    const filled = new Map<string, { velocity: number; off: number }>();
    for (const hit of layer.hits) {
      const key = `${hit.pad}:${stepOf(hit.beat, this.steps)}`;
      const current = filled.get(key);
      if (!current || hit.velocity > current.velocity) {
        filled.set(key, { velocity: hit.velocity, off: offGrid(hit.beat) });
      }
    }
    for (const [key, cell] of this.cells) {
      const hit = filled.get(key);
      cell.classList.toggle("on", hit !== undefined);
      cell.classList.toggle("off-grid", hit !== undefined && hit.off !== 0);
      if (hit) {
        cell.style.setProperty("--v", hit.velocity.toFixed(2));
        cell.style.setProperty("--off", `${(hit.off * 100).toFixed(0)}%`);
        cell.title = `${Math.round(hit.velocity * 100)}%`;
      } else {
        cell.removeAttribute("title");
      }
    }
  }

  /** Notes as bars over the cells: the chosen instrument's on top, the others faint below. */
  private drawNotes(layer: Layer): void {
    for (const bar of this.bars) bar.remove();
    this.bars = [];
    const notes = this.pianoNotes();
    const top = notes[0];
    const bottom = notes[notes.length - 1];
    let above = 0;
    let below = 0;
    // Other instruments first, so the chosen one's notes lie on top.
    const ordered = [...layer.notes].sort((a, b) => Number(a.sound === this.piano.instrument) - Number(b.sound === this.piano.instrument));
    for (const n of ordered) {
      if (n.note > top) above++;
      else if (n.note < bottom) below++;
      if (n.note > top || n.note < bottom) continue;
      const own = n.sound === this.piano.instrument;
      const { start, steps } = noteSteps(n, this.steps);
      const wraps = start + steps > this.steps;
      const pieces: [number, number][] = wraps ? [[start, this.steps - start], [0, start + steps - this.steps]] : [[start, steps]];
      pieces.forEach(([from, span], i) => {
        const bar = h("span", { class: `note-bar role-${this.roles[n.sound]}${own ? "" : " other"}` });
        bar.style.gridRow = String(top - n.note + 2);
        bar.style.gridColumn = `${from + 1} / span ${span}`;
        bar.style.setProperty("--v", n.velocity.toFixed(2));
        if (own) {
          bar.dataset.note = String(n.note);
          bar.dataset.step = String(from);
          bar.title = `${noteName(n.note)} · ${Math.round(n.velocity * 100)}%`;
          const off = offGrid(n.beat);
          if (i === 0 && off !== 0) {
            const tick = h("span", { class: "note-off" });
            tick.style.left = `${((off + 0.5) / span) * 100}%`;
            bar.append(tick);
          }
          // Only a note that ends inside the loop can be lengthened from its edge.
          if (!wraps) bar.append(h("span", { class: "note-edge", title: "Drag for length" }));
        }
        this.bars.push(bar);
      });
    }
    this.grid.append(...this.bars);
    this.outside(this.above, "▲", above, "above");
    this.outside(this.below, "▼", below, "below");
  }

  /** Shows how many notes lie above or below the rows (the grid doesn't jump to them). */
  private outside(el: HTMLElement, arrow: string, count: number, where: string): void {
    el.hidden = count === 0;
    setText(el, `${arrow} ${count}`);
    el.title = `${count} note${count === 1 ? "" : "s"} ${where} these rows: change the octave to see ${count === 1 ? "it" : "them"}`;
  }

  /** The grid step under a pointer's x, within the loop. */
  private stepAtX(x: number): number {
    const rect = this.grid.getBoundingClientRect();
    const step = Math.floor(((x - rect.left) / rect.width) * this.steps);
    return Math.min(this.steps - 1, Math.max(0, step));
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.layerId === null) return;
    const target = e.target as HTMLElement;
    if (this.mode === "piano") return this.onPianoDown(e, target, this.layerId);
    const cell = target.closest<HTMLElement>(".cell");
    if (!cell?.dataset.row || cell.dataset.step === undefined) return;
    e.preventDefault();
    const pad = cell.dataset.row;
    const step = Number(cell.dataset.step);
    if (!cell.classList.contains("on")) {
      this.handlers.toggle(this.layerId, pad, step);
      this.handlers.preview(pad);
      return;
    }
    this.drag = { kind: "hit", pad, step, lastY: e.clientY, moved: 0 };
    this.grid.setPointerCapture(e.pointerId);
  }

  /** Piano mode: a press on a note starts a volume or length drag; on an empty cell it draws a note. */
  private onPianoDown(e: PointerEvent, target: HTMLElement, layerId: number): void {
    const { instrument } = this.piano;
    const bar = target.closest<HTMLElement>(".note-bar");
    if (bar?.dataset.note) {
      e.preventDefault();
      const note = Number(bar.dataset.note);
      const step = Number(bar.dataset.step);
      this.drag = target.classList.contains("note-edge")
        ? { kind: "length", note, start: step }
        : { kind: "volume", note, step, lastY: e.clientY, moved: 0 };
      this.grid.setPointerCapture(e.pointerId);
      return;
    }
    const cell = target.closest<HTMLElement>(".cell");
    if (!cell?.dataset.row || cell.dataset.step === undefined) return;
    e.preventDefault();
    const note = Number(cell.dataset.row);
    const start = Number(cell.dataset.step);
    const steps = this.handlers.placeNote(layerId, instrument, note, start, this.lastSteps);
    if (steps === null) return;
    this.handlers.previewNote(instrument, note, steps);
    this.drag = { kind: "draw", note, start, steps, drawn: false };
    this.grid.setPointerCapture(e.pointerId);
  }

  private onPointerMove(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag || this.layerId === null) return;
    if (drag.kind === "draw" || drag.kind === "length") {
      // The note runs from its start to the cell under the pointer.
      const steps = this.stepAtX(e.clientX) - drag.start + 1;
      if (drag.kind === "draw") {
        if (!drag.drawn && steps === 1 && this.stepAtX(e.clientX) === drag.start) return;
        drag.drawn = true;
      }
      const fitted = this.handlers.noteLength(this.layerId, this.piano.instrument, drag.note, drag.start, steps);
      if (drag.kind === "draw" && fitted !== null) drag.steps = fitted;
      return;
    }
    const dy = drag.lastY - e.clientY;
    drag.moved += Math.abs(dy);
    drag.lastY = e.clientY;
    if (drag.moved < DRAG_THRESHOLD || dy === 0) return;
    if (drag.kind === "hit") this.handlers.velocity(this.layerId, drag.pad, drag.step, dy / DRAG_RANGE);
    else this.handlers.noteVelocity(this.layerId, this.piano.instrument, drag.note, drag.step, dy / DRAG_RANGE);
  }

  private onPointerUp(): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag || this.layerId === null) return;
    if (drag.kind === "hit" && drag.moved < DRAG_THRESHOLD) this.handlers.toggle(this.layerId, drag.pad, drag.step);
    if (drag.kind === "volume" && drag.moved < DRAG_THRESHOLD) {
      this.handlers.removeNote(this.layerId, this.piano.instrument, drag.note, drag.step);
    }
    if (drag.kind === "draw") this.lastSteps = drag.steps;
    this.handlers.endEdit();
  }

  private onWheel(e: WheelEvent): void {
    if (this.layerId === null) return;
    const notches = Math.max(-3, Math.min(3, -e.deltaY / 100));
    const target = e.target as HTMLElement;
    if (this.mode === "piano") {
      const bar = target.closest<HTMLElement>(".note-bar");
      if (!bar?.dataset.note) return;
      e.preventDefault();
      this.handlers.noteVelocity(this.layerId, this.piano.instrument, Number(bar.dataset.note), Number(bar.dataset.step), notches * WHEEL_STEP);
      return;
    }
    const cell = target.closest<HTMLElement>(".cell.on");
    if (!cell?.dataset.row || cell.dataset.step === undefined) return;
    e.preventDefault();
    this.handlers.velocity(this.layerId, cell.dataset.row, Number(cell.dataset.step), notches * WHEEL_STEP);
  }
}
