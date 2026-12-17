// The Layers side bar: a card per layer with a mini timeline of its hits and
// notes, and mute, solo and delete buttons (and ♫, find chords, on a layer with notes). A layer with notes
// names the sounds it keeps, with ↻ to take the instruments' sounds of now. Clicking a card opens it in the
// editor. + Layer adds an empty layer to fill in the editor; the WAV button
// exports the loop.

import type { InstrumentId, SoundRole } from "../instruments";
import { PAD_BY_ID, type PadRow } from "../kit";
import type { Layer, Looper, Recording } from "../looper/looper";
import { DEFAULT_INSTRUMENTS, instrumentRoles } from "../synthSettings";
import { SYNTH_SOUNDS } from "../synthSounds";
import { button, h, keysOrTouch } from "./dom";

export interface LayerHandlers {
  mute(id: number): void;
  solo(id: number): void;
  remove(id: number): void;
  /** Give the layer the sounds its instruments have now. */
  useSoundsNow(id: number): void;
  /** Find chords for the layer's notes: they become the block's chord guide. */
  findChords(id: number): void;
  open(id: number): void;
  /** Add an empty layer and open it in the editor. */
  add(): void;
  /** Export the loop as a WAV file. */
  export(): void;
}

/** Lanes in the mini timeline, top to bottom, matching the pad rows. */
const LANES: PadRow[] = ["fx", "hats", "toms", "core"];

/** The parts of a note inside the loop: one, or two when it runs past the end and wraps around. */
function segments(beat: number, length: number, loopBeats: number): [number, number][] {
  const end = beat + length;
  return end <= loopBeats ? [[beat, length]] : [[beat, loopBeats - beat], [0, end - loopBeats]];
}

function miniTimeline(
  { hits, notes }: Readonly<Recording>,
  loopBeats: number,
  roles: Record<InstrumentId, SoundRole>,
): { el: HTMLElement; playhead: HTMLElement } {
  const playhead = h("span", { class: "mini-playhead" });
  const el = h("div", { class: "mini", "aria-hidden": "true" });
  // Notes as bars, higher notes higher up.
  const low = Math.min(...notes.map((n) => n.note));
  const high = Math.max(...notes.map((n) => n.note));
  for (const n of notes) {
    const top = high === low ? 0.5 : 0.85 - (0.7 * (n.note - low)) / (high - low);
    for (const [from, length] of segments(n.beat, n.length, loopBeats)) {
      const bar = h("span", { class: `bar role-${roles[n.sound]}` });
      bar.style.left = `${(from / loopBeats) * 100}%`;
      bar.style.width = `${(length / loopBeats) * 100}%`;
      bar.style.top = `${top * 100}%`;
      bar.style.opacity = String(0.35 + 0.65 * n.velocity);
      el.append(bar);
    }
  }
  for (const hit of hits) {
    const pad = PAD_BY_ID.get(hit.pad);
    if (!pad) continue;
    const dot = h("span", { class: `dot row-${pad.row}` });
    dot.style.left = `${(hit.beat / loopBeats) * 100}%`;
    dot.style.top = `${((LANES.indexOf(pad.row) + 0.5) / LANES.length) * 100}%`;
    dot.style.opacity = String(0.35 + 0.65 * hit.velocity);
    el.append(dot);
  }
  el.append(playhead);
  return { el, playhead };
}

/** The roles of a layer's own sounds, to color its notes; `fallback` for an instrument it has no sound for. */
function layerRoles(layer: Layer, fallback: Record<InstrumentId, SoundRole>): Record<InstrumentId, SoundRole> {
  const roles = { ...fallback };
  for (const [id, settings] of Object.entries(layer.sounds)) if (settings) roles[id as InstrumentId] = SYNTH_SOUNDS[settings.sound].role;
  return roles;
}

/** The sounds a layer with notes keeps, and ↻ when its instruments sound different now. */
function soundLine(layer: Layer, changed: boolean, useNow: () => void): HTMLElement[] {
  const names = [...new Set(Object.values(layer.sounds).flatMap((s) => (s ? [SYNTH_SOUNDS[s.sound].name] : [])))];
  if (names.length === 0) return [];
  return [
    h(
      "div",
      { class: "layer-sounds" },
      h("span", { class: "layer-sound-names", title: "The sounds this layer keeps, whatever the instruments play now" }, names.join(" · ")),
      ...(changed
        ? [button("↻", "Use the sounds the instruments have now in this layer (Ctrl+Z goes back)", useNow, "small use-sounds-now")]
        : []),
    ),
  ];
}

export class LayersPanel {
  readonly el: HTMLElement;
  private readonly list: HTMLElement;
  private readonly count: HTMLElement;
  private readonly exportButton: HTMLButtonElement;
  private readonly addButton: HTMLButtonElement;
  private exporting = false;
  private playheads: HTMLElement[] = [];
  /** What each instrument's sound is for, to color its notes; the cards follow at the next update. */
  roles = instrumentRoles(DEFAULT_INSTRUMENTS);

  constructor(private readonly handlers: LayerHandlers) {
    this.count = h("span", { class: "count" });
    this.list = h("div", { class: "layer-list" });
    this.exportButton = button("⤓ WAV", "Save one pass of the loop as a WAV file", () => handlers.export(), "small-text");
    this.addButton = button("+ Layer", "Add an empty layer to fill in the editor", () => handlers.add(), "small-text");
    this.el = h(
      "aside",
      { class: "layers-panel", "aria-label": "Layers" },
      h(
        "div",
        { class: "layers-head" },
        h("h2", {}, "Layers ", this.count),
        h("span", { class: "layers-actions" }, this.addButton, this.exportButton),
      ),
      this.list,
    );
  }

  /** Rebuilds the cards. Call after anything about the layers changed. */
  update(looper: Looper, editingId: number | null): void {
    const cards: HTMLElement[] = [];
    this.playheads = [];

    for (const layer of looper.layers) {
      const { el: mini, playhead } = miniTimeline(layer, looper.loopBeats, layerRoles(layer, this.roles));
      this.playheads.push(playhead);
      const audible = looper.audible(layer);
      const card = h(
        "div",
        {
          class: `layer-card${layer.id === editingId ? " editing" : ""}${audible ? "" : " silent"}`,
          role: "button",
          title: "Edit this layer",
        },
        h(
          "div",
          { class: "layer-top" },
          h("span", { class: "layer-name" }, layer.name),
          h(
            "span",
            { class: "layer-buttons" },
            ...(layer.notes.length > 0
              ? [button("♫", "Find chords for this riff: they become the block's chord guide", () => this.handlers.findChords(layer.id), "small find-chords")]
              : []),
            button("M", "Mute", () => this.handlers.mute(layer.id), `small mute${layer.muted ? " on" : ""}`),
            button("S", "Solo", () => this.handlers.solo(layer.id), `small solo${layer.soloed ? " on" : ""}`),
            button("✕", "Delete layer (Ctrl+Z brings it back)", () => this.handlers.remove(layer.id), "small"),
          ),
        ),
        ...soundLine(layer, looper.soundsChanged(layer), () => this.handlers.useSoundsNow(layer.id)),
        mini,
      );
      card.addEventListener("click", () => this.handlers.open(layer.id));
      cards.push(card);
    }

    const take = looper.takeRecording;
    if (take !== null) {
      const { el: mini, playhead } = miniTimeline(take, looper.loopBeats, this.roles);
      this.playheads.push(playhead);
      cards.push(
        h(
          "div",
          { class: "layer-card take" },
          h("div", { class: "layer-top" }, h("span", { class: "layer-name" }, "● Recording")),
          mini,
        ),
      );
    }

    if (cards.length === 0) {
      const hint = keysOrTouch("No layers yet. Press Space to record one.", "No layers yet. Tap Rec to record one.");
      cards.push(h("p", { class: "empty" }, ...hint));
    }
    this.count.textContent = looper.layerCount > 0 ? String(looper.layerCount) : "";
    this.exportButton.disabled = this.exporting || looper.layerCount === 0;
    this.addButton.disabled = looper.recording;
    this.list.replaceChildren(...cards);
  }

  /** Shows that an export is being made; the button is off meanwhile. */
  setExporting(busy: boolean, looper: Looper): void {
    this.exporting = busy;
    this.exportButton.textContent = busy ? "Saving…" : "⤓ WAV";
    this.exportButton.disabled = busy || looper.layerCount === 0;
  }

  /** Moves the playheads; `fraction` is the position in the loop (0..1), or null when stopped. */
  renderPlayhead(fraction: number | null): void {
    for (const playhead of this.playheads) {
      playhead.hidden = fraction === null;
      if (fraction !== null) playhead.style.left = `${fraction * 100}%`;
    }
  }
}
