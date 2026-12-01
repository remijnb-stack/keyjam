// The Beats block in the side bar: ready-made beats to start from, a row per
// genre with its three variants, and below them the player's own beats with
// Save as beat. Picking one replaces the loop; Ctrl+Z brings the old one back.
// Opened with B or the Beats button, closed with ✕ or Esc.

import { type Beat, BEATS, beatTitle } from "../beats";
import { MAX_NAME_LENGTH, type MyBeat } from "../myBeats";
import { button, h, keysOrTouch } from "./dom";

export interface BeatsHandlers {
  pick(beat: Beat): void;
  pickMine(beat: MyBeat): void;
  /** Saves the loop as it is now under `name`; true when it was saved. */
  save(name: string): boolean;
  remove(name: string): void;
  /** Closes the block. */
  close(): void;
}

export class BeatsPanel {
  readonly el: HTMLElement;
  private readonly picks: HTMLButtonElement[] = [];
  private readonly mine: HTMLElement;
  private readonly name: HTMLInputElement;
  private readonly saveButton: HTMLButtonElement;
  private mineButtons: HTMLButtonElement[] = [];
  private recording = false;
  private empty = true;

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

    this.mine = h("div", { class: "my-beats" });
    this.name = h("input", {
      type: "text",
      class: "beat-name",
      placeholder: "Name",
      maxlength: String(MAX_NAME_LENGTH),
      "aria-label": "Name for the beat",
      autocomplete: "off",
    });
    this.saveButton = h("button", { type: "submit", class: "save-beat", title: "Save the loop as it is now" }, "Save as beat");
    // Like the other buttons, it never keeps focus, so Space and Enter stay the looper's.
    this.saveButton.tabIndex = -1;
    this.saveButton.addEventListener("mousedown", (e) => e.preventDefault());
    const form = h("form", { class: "save-form" }, this.name, this.saveButton);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (this.handlers.save(this.name.value)) {
        this.name.value = "";
        this.name.blur();
      }
      this.updateSave();
    });
    this.name.addEventListener("input", () => this.updateSave());
    // Typing a name doesn't play pads; Esc leaves the field.
    this.name.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.name.blur();
    });

    this.el = h(
      "section",
      { class: "beats-panel", "aria-label": "Beats" },
      h("div", { class: "beats-head" }, h("h2", {}, "Beats"), button("✕", "Close (Esc)", () => handlers.close(), "small")),
      grid,
      h("h3", { class: "my-beats-head" }, "My beats"),
      this.mine,
      form,
      h(
        "p",
        { class: "beats-hint" },
        ...keysOrTouch("A beat replaces your loop; Ctrl+Z brings it back.", "A beat replaces your loop; Undo brings it back."),
      ),
    );
    this.el.hidden = true;
    this.showMine([]);
    this.updateSave();
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(open: boolean): void {
    this.el.hidden = !open;
  }

  /** Lists the player's own beats, in the order they were saved. */
  showMine(beats: readonly MyBeat[]): void {
    this.mineButtons = [];
    const rows = beats.map((beat) => {
      const pick = button(beat.name, `Play “${beat.name}”`, () => this.handlers.pickMine(beat), "my-beat");
      this.mineButtons.push(pick);
      return h(
        "div",
        { class: "my-beat-row" },
        pick,
        button("✕", `Delete “${beat.name}”`, () => this.handlers.remove(beat.name), "small"),
      );
    });
    if (rows.length === 0) rows.push(h("p", { class: "beats-hint" }, "No beats of your own yet. Name your loop and save it."));
    this.mine.replaceChildren(...rows);
    this.updatePicks();
  }

  /** Beats can't be picked or saved while recording, and an empty loop can't be saved. */
  setState(recording: boolean, empty: boolean): void {
    if (recording === this.recording && empty === this.empty) return;
    const recordingChanged = recording !== this.recording;
    this.recording = recording;
    this.empty = empty;
    if (recordingChanged) this.updatePicks();
    this.updateSave();
  }

  private updatePicks(): void {
    this.picks.forEach((pick, i) => {
      pick.disabled = this.recording;
      pick.title = this.recording ? "Stop recording to pick a beat" : beatTitle(BEATS[i]);
    });
    for (const pick of this.mineButtons) pick.disabled = this.recording;
  }

  private updateSave(): void {
    this.saveButton.disabled = this.recording || this.empty || this.name.value.trim() === "";
    const why = this.recording ? "Stop recording to save" : this.empty ? "Record something first" : "Save the loop as it is now";
    this.saveButton.title = why;
  }
}
