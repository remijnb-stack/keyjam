// The chord guide above the piano (v3.5b): the open block's progression, a
// chord per bar (or half bar) with a playhead. Pick a progression that fits
// the key, remove it, or change one chord by clicking it. *Follow* (V) makes
// every chord key play the chord that is now.

import { chordFor } from "../chords";
import { chordNames, OWN, type Progression, presetsFor, roman, type Slot } from "../progressions";
import type { MusicalKey } from "../settings";
import { button, h } from "./dom";

export interface GuideHandlers {
  /** Picks a built-in progression by name, or removes it (null). */
  pick(name: string | null): void;
  /** Changes the chord of one slot. */
  change(index: number, degree: number): void;
  follow(): void;
}

/** What the guide shows: the open block's progression laid over its loop, in its key. */
export interface GuideState {
  progression: Progression | null;
  slots: Slot[];
  loopBeats: number;
  key: MusicalKey;
  follow: boolean;
  /** Recording: the progression can't change. */
  locked: boolean;
}

const NONE = "";

export class Guide {
  readonly el: HTMLElement;
  private readonly picker: HTMLSelectElement;
  private readonly followButton: HTMLButtonElement;
  private readonly track: HTMLElement;
  private readonly playhead: HTMLElement;
  private cells: HTMLSelectElement[] = [];
  private now = -1;
  private next = -1;

  constructor(private readonly handlers: GuideHandlers) {
    this.picker = h("select", { class: "guide-pick", "aria-label": "Chord progression", title: "Chord progression for this block" });
    this.picker.tabIndex = -1;
    this.picker.addEventListener("change", () => {
      handlers.pick(this.picker.value === NONE ? null : this.picker.value);
      this.picker.blur();
    });
    this.followButton = button("Follow", "Follow: every chord key plays the chord that is now, you play the rhythm (V)", () => handlers.follow());
    this.followButton.classList.add("guide-follow");
    this.playhead = h("div", { class: "guide-playhead" });
    this.track = h("div", { class: "guide-track" });
    this.el = h(
      "div",
      { class: "guide", "aria-label": "Chord guide" },
      h("div", { class: "group" }, h("span", { class: "guide-label" }, "Chords"), this.picker, this.followButton),
      this.track,
    );
  }

  show(state: GuideState): void {
    const { progression, slots, loopBeats, key, follow, locked } = state;
    const options = [h("option", { value: NONE }, "No progression")];
    const presets = presetsFor(key);
    for (const p of presets) {
      const names = chordNames({ chords: p.degrees.map((degree) => ({ degree, seventh: p.seventh ?? false, beats: 4 })) }, key);
      options.push(h("option", { value: p.name }, `${p.name} · ${names}`));
    }
    // A progression that isn't one of this key's presets (the player's own, or one from another key family) keeps its name.
    if (progression && !presets.some((p) => p.name === progression.name)) {
      options.push(h("option", { value: progression.name, disabled: "" }, `${progression.name === OWN ? "Own" : progression.name} · ${chordNames(progression, key)}`));
    }
    this.picker.replaceChildren(...options);
    this.picker.value = progression?.name ?? NONE;
    this.picker.disabled = locked;
    this.followButton.disabled = progression === null;
    this.followButton.classList.toggle("on", follow && progression !== null);
    this.el.classList.toggle("empty", progression === null);

    this.cells = slots.map((slot, i) => {
      const cell = h("select", {
        class: "guide-chord",
        "aria-label": `Chord ${i + 1}`,
        title: "Click to change this chord",
      });
      for (let degree = 0; degree < 7; degree++) {
        const name = chordFor(key, degree, slot.seventh).name;
        cell.append(h("option", { value: String(degree) }, `${name}  ${roman(key, degree)}`));
      }
      cell.value = String(slot.degree);
      cell.disabled = locked;
      cell.tabIndex = -1;
      cell.style.left = `${(slot.start / loopBeats) * 100}%`;
      cell.style.width = `${(slot.beats / loopBeats) * 100}%`;
      cell.addEventListener("change", () => {
        this.handlers.change(i, Number(cell.value));
        cell.blur();
      });
      return cell;
    });
    this.track.replaceChildren(...this.cells, this.playhead);
    this.now = -1;
    this.next = -1;
  }

  /** Marks the chord that is now and, just before a change, the next one; `fraction` places the playhead (null: stopped). */
  render(now: number, next: number, fraction: number | null): void {
    if (now !== this.now || next !== this.next) {
      this.cells.forEach((cell, i) => {
        cell.classList.toggle("now", i === now);
        cell.classList.toggle("next", i === next);
      });
      this.now = now;
      this.next = next;
    }
    this.playhead.hidden = fraction === null;
    if (fraction !== null) this.playhead.style.left = `${fraction * 100}%`;
  }
}
