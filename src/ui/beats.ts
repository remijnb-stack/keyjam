// The Beats block in the side bar: ready-made beats to start from, a row per
// genre with its three variants, and below them the player's own beats with
// Save as beat. Picking one replaces the loop; Ctrl+Z brings the old one
// back. Opened with B or the Beats button, closed with ✕ or Esc.

import { type Beat, BEATS, beatTitle } from "../beats";
import type { MyBeat } from "../myBeats";
import { button, h, keysOrTouch } from "./dom";

export interface BeatsHandlers {
  pick(beat: Beat): void;
  /** Loads one of the player's own beats. */
  pickMine(beat: MyBeat): void;
  /** Saves the loop as it is now as an own beat, under a name the player gives. */
  save(): void;
  /** Deletes an own beat, after asking. */
  remove(beat: MyBeat): void;
  /** Closes the block. */
  close(): void;
}

export class BeatsPanel {
  readonly el: HTMLElement;
  private readonly picks: HTMLButtonElement[] = [];
  private readonly mine: HTMLElement;
  private readonly saveButton: HTMLButtonElement;
  private minePicks: HTMLButtonElement[] = [];
  private recording = false;
  private hasLoop = false;

  constructor(private readonly handlers: BeatsHandlers) {
    const grid = h("div", { class: "beat-grid" });
    let genre = "";
    for (const beat of BEATS) {
      if (beat.genre !== genre) {
        genre = beat.genre;
        grid.append(h("span", { class: "beat-genre" }, genre));
      }
      const pick = button(String(beat.variant), beatTitle(beat), () => handlers.pick(beat), "beat-pick");
      this.picks.push(pick);
      grid.append(pick);
    }

    this.saveButton = button("Save as beat", "", () => handlers.save(), "small-text");
    this.mine = h("div", { class: "my-beats" });
    this.el = h(
      "section",
      { class: "beats-panel", "aria-label": "Beats" },
      h("div", { class: "beats-head" }, h("h2", {}, "Beats"), button("✕", "Close (Esc)", () => handlers.close(), "small")),
      grid,
      h("div", { class: "my-beats-head" }, h("h3", {}, "My beats"), this.saveButton),
      this.mine,
      h(
        "p",
        { class: "beats-hint" },
        ...keysOrTouch("A beat replaces your loop; Ctrl+Z brings it back.", "A beat replaces your loop; Undo brings it back."),
      ),
    );
    this.el.hidden = true;
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(open: boolean): void {
    this.el.hidden = !open;
  }

  /** Lists the player's own beats, in the order they were first saved. */
  showMine(beats: readonly MyBeat[]): void {
    this.minePicks = [];
    const rows = beats.map((beat) => {
      const pick = button(beat.name, "", () => this.handlers.pickMine(beat), "beat-pick my-beat-pick");
      this.minePicks.push(pick);
      return h("div", { class: "my-beat" }, pick, button("✕", `Delete "${beat.name}"`, () => this.handlers.remove(beat), "small"));
    });
    if (rows.length === 0) rows.push(h("p", { class: "beats-hint" }, "Beats you save show up here."));
    this.mine.replaceChildren(...rows);
    this.paint();
  }

  /** Beats can't be picked while recording; saving needs a loop with layers. */
  setLoop(recording: boolean, hasLoop: boolean): void {
    if (recording === this.recording && hasLoop === this.hasLoop) return;
    this.recording = recording;
    this.hasLoop = hasLoop;
    this.paint();
  }

  private paint(): void {
    const recording = this.recording;
    this.picks.forEach((pick, i) => {
      pick.disabled = recording;
      pick.title = recording ? "Stop recording to pick a beat" : beatTitle(BEATS[i]);
    });
    for (const pick of this.minePicks) {
      pick.disabled = recording;
      pick.title = recording ? "Stop recording to pick a beat" : `Load "${pick.textContent}"`;
    }
    this.saveButton.disabled = recording || !this.hasLoop;
    this.saveButton.title = recording
      ? "Stop recording to save a beat"
      : this.hasLoop
        ? "Save the loop as it is now under a name"
        : "Record or add a layer first";
  }
}
