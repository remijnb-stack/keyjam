// The Beats block in the side bar: ready-made beats to start from, a row per
// genre with its three variants. Picking one replaces the loop; Ctrl+Z brings
// the old one back. Opened with B or the Beats button, closed with ✕ or Esc.

import { type Beat, BEATS, beatTitle } from "../beats";
import { button, h, keysOrTouch } from "./dom";

export interface BeatsHandlers {
  pick(beat: Beat): void;
  /** Closes the block. */
  close(): void;
}

export class BeatsPanel {
  readonly el: HTMLElement;
  private readonly picks: HTMLButtonElement[] = [];
  private recording = false;

  constructor(handlers: BeatsHandlers) {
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

    this.el = h(
      "section",
      { class: "beats-panel", "aria-label": "Beats" },
      h("div", { class: "beats-head" }, h("h2", {}, "Beats"), button("✕", "Close (Esc)", () => handlers.close(), "small")),
      grid,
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

  /** Beats can't be picked while recording. */
  setRecording(recording: boolean): void {
    if (recording === this.recording) return;
    this.recording = recording;
    this.picks.forEach((pick, i) => {
      pick.disabled = recording;
      pick.title = recording ? "Stop recording to pick a beat" : beatTitle(BEATS[i]);
    });
  }
}
