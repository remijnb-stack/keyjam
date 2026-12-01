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

/** What the block needs to know about the loop. */
export interface LoopState {
  recording: boolean;
  hasLayers: boolean;
}

/** A beat button can't be used while recording; its title says why. */
function lockPick(pick: HTMLButtonElement, title: string, recording: boolean): void {
  pick.disabled = recording;
  pick.title = recording ? "Stop recording to pick a beat" : title;
}

export class BeatsPanel {
  readonly el: HTMLElement;
  private readonly picks: HTMLButtonElement[] = [];
  private readonly mine: HTMLElement;
  private readonly saveButton: HTMLButtonElement;
  private minePicks: { pick: HTMLButtonElement; title: string }[] = [];
  private state: LoopState = { recording: false, hasLayers: false };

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
      this.minePicks.push({ pick, title: `Load "${beat.name}"` });
      return h("div", { class: "my-beat" }, pick, button("✕", `Delete "${beat.name}"`, () => this.handlers.remove(beat), "small"));
    });
    if (rows.length === 0) rows.push(h("p", { class: "beats-hint" }, "Beats you save show up here."));
    this.mine.replaceChildren(...rows);
    this.paint();
  }

  /** Beats can't be picked while recording; saving needs a loop with layers. */
  setLoopState(state: LoopState): void {
    if (state.recording === this.state.recording && state.hasLayers === this.state.hasLayers) return;
    this.state = { ...state };
    this.paint();
  }

  /** Turns the buttons on or off for the loop's state. */
  private paint(): void {
    const { recording, hasLayers } = this.state;
    this.picks.forEach((pick, i) => lockPick(pick, beatTitle(BEATS[i]), recording));
    for (const { pick, title } of this.minePicks) lockPick(pick, title, recording);
    this.saveButton.disabled = recording || !hasLayers;
    let title = "Save the loop as it is now under a name";
    if (recording) title = "Stop recording to save a beat";
    else if (!hasLayers) title = "Record or add a layer first";
    this.saveButton.title = title;
  }
}
