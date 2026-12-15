// The Song view: the open project's timeline. Four tracks of 16 bars under a
// bar ruler, with the project's blocks above to drag onto them.
//
// - Drag a block from the list onto a track to place it.
// - Drag a placed block to move it (Alt: a copy), drag its right edge to repeat
//   it, click to select it (Delete removes it), double-click to open it.
// - Drag over empty bars of a track to choose where to record (Space).
// - Click the ruler to play from that bar.

import { BEATS_PER_BAR } from "../looper/looper";
import { ROOTS } from "../scales";
import { recordLength, SONG_BARS, type Song, TRACK_COUNT } from "../song";
import { button, h, keysOrTouch, setText } from "./dom";

export interface SongRange {
  track: number;
  bar: number;
  bars: number;
}

export interface SongHandlers {
  place(block: number, track: number, bar: number): void;
  move(id: number, track: number, bar: number, copy: boolean): void;
  resize(id: number, bars: number): void;
  select(id: number | null): void;
  /** Double-click: open the placed block in Drums or Piano. */
  open(id: number): void;
  range(range: SongRange | null): void;
  playFrom(bar: number): void;
  mute(track: number): void;
  solo(track: number): void;
  /** ⤓ WAV: the whole song as one file. */
  export(): void;
}

export interface SongState {
  song: Song;
  blocks: readonly { id: number; name: string; bars: number; root: number }[];
  selected: number | null;
  range: SongRange | null;
  /** The placement being recorded into, if any. */
  recording: number | null;
}

type Drag =
  | { kind: "move"; id: number; grabBar: number; el: HTMLElement; track: number; bar: number; moved: boolean }
  | { kind: "resize"; id: number; el: HTMLElement; startBar: number; bars: number }
  | { kind: "range"; track: number; bar: number; el: HTMLElement; range: SongRange };

const percent = (bars: number) => `${(bars / SONG_BARS) * 100}%`;

export class SongPanel {
  readonly el: HTMLElement;
  private readonly palette: HTMLElement;
  private readonly labels: HTMLElement;
  private readonly lanes: HTMLElement[] = [];
  private readonly area: HTMLElement;
  private readonly playhead: HTMLElement;
  private readonly info: HTMLElement;
  private readonly exportButton: HTMLButtonElement;
  private exporting = false;
  private state: SongState | null = null;
  private drag: Drag | null = null;

  constructor(private readonly handlers: SongHandlers) {
    this.palette = h("div", { class: "song-palette" });
    this.info = h("span", { class: "song-info" });
    this.exportButton = button("⤓ WAV", "Save the whole song as a WAV file", () => handlers.export(), "small-text song-export");

    const ruler = h("div", { class: "song-ruler" });
    for (let bar = 0; bar < SONG_BARS; bar++) {
      const cell = h("button", { type: "button", class: "song-bar", title: `Play from bar ${bar + 1}` }, String(bar + 1));
      cell.tabIndex = -1;
      cell.addEventListener("mousedown", (e) => e.preventDefault());
      cell.addEventListener("click", () => handlers.playFrom(bar));
      ruler.append(cell);
    }

    this.labels = h("div", { class: "song-labels" }, h("div", { class: "song-label-ruler" }));
    for (let track = 0; track < TRACK_COUNT; track++) {
      const lane = h("div", { class: "song-lane" });
      lane.dataset.track = String(track);
      this.lanes.push(lane);
    }
    this.playhead = h("div", { class: "song-playhead" });
    this.playhead.hidden = true;
    this.area = h("div", { class: "song-area" }, ruler, ...this.lanes, this.playhead);
    this.area.addEventListener("pointerdown", (e) => this.down(e));
    this.area.addEventListener("pointermove", (e) => this.moveTo(e));
    this.area.addEventListener("pointerup", (e) => this.up(e));
    this.area.addEventListener("pointercancel", () => this.cancel());
    this.area.addEventListener("dblclick", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>(".song-block");
      if (el) handlers.open(Number(el.dataset.id));
    });
    // Blocks dragged in from the list.
    this.area.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types.includes("application/x-keyjam-block")) e.preventDefault();
    });
    this.area.addEventListener("drop", (e) => {
      const block = Number(e.dataTransfer?.getData("application/x-keyjam-block"));
      const spot = this.spotAt(e.clientX, e.clientY);
      if (!block || !spot) return;
      e.preventDefault();
      handlers.place(block, spot.track, spot.bar);
    });

    this.el = h(
      "section",
      { class: "song-panel", "aria-label": "Song" },
      h("div", { class: "song-head" }, h("h2", {}, "Song"), this.info, this.exportButton),
      this.palette,
      h("div", { class: "song-body" }, this.labels, h("div", { class: "song-scroll" }, this.area)),
      h(
        "p",
        { class: "song-hint" },
        ...keysOrTouch(
          "Drag a block onto a track · drag to move, Alt+drag to copy, its right edge to repeat · Delete removes · double-click opens · drag over empty bars and press Space to record there · click a bar number to play from it",
          "The song is made with a mouse on a computer.",
        ),
      ),
    );
  }

  /** Draws the song again: blocks to drag, track buttons and the placed blocks. */
  show(state: SongState): void {
    this.state = state;
    this.drag = null;
    const { song, blocks } = state;
    const length = Math.max(0, ...song.placements.map((p) => p.bar + p.bars));
    setText(this.info, length === 0 ? "Drag a block onto a track to start" : `${length} bar${length > 1 ? "s" : ""}`);
    this.empty = length === 0;
    this.updateExport();

    this.palette.replaceChildren(
      h("span", { class: "song-palette-label" }, "Blocks"),
      ...blocks.map((block) => {
        const chip = h("span", { class: "song-chip", draggable: "true", title: `Drag “${block.name}” onto a track` }, block.name, h("small", {}, ` ${block.bars}`));
        chip.addEventListener("dragstart", (e) => {
          e.dataTransfer?.setData("application/x-keyjam-block", String(block.id));
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
        });
        return chip;
      }),
    );

    this.labels.replaceChildren(
      h("div", { class: "song-label-ruler" }),
      ...song.tracks.map((track, i) => {
        const mute = button("M", "Mute this track", () => this.handlers.mute(i), `small mute${track.muted ? " on" : ""}`);
        const solo = button("S", "Solo this track", () => this.handlers.solo(i), `small solo${track.soloed ? " on" : ""}`);
        return h("div", { class: "song-label" }, h("span", {}, `Track ${i + 1}`), mute, solo);
      }),
    );

    this.lanes.forEach((lane, track) => {
      const items: HTMLElement[] = [];
      for (const p of song.placements.filter((x) => x.track === track)) {
        const block = blocks.find((b) => b.id === p.block);
        const blockBars = block?.bars ?? p.bars;
        const name = block?.name ?? "?";
        const repeats = p.bars / blockBars;
        const el = h(
          "div",
          {
            class: `song-block${p.id === state.selected ? " selected" : ""}${p.id === state.recording ? " recording" : ""}`,
            title: `${name}: bars ${p.bar + 1}–${p.bar + p.bars}`,
          },
          h("span", { class: "song-block-name" }, name),
          h("span", { class: "song-block-repeats" }, repeats > 1 ? `×${Number.isInteger(repeats) ? repeats : repeats.toFixed(1)}` : ""),
          h("span", { class: "song-block-key" }, p.transpose && block ? `${ROOTS[block.root]}→${ROOTS[(((block.root + p.transpose) % 12) + 12) % 12]}` : ""),
          h("span", { class: "song-fade in" }),
          h("span", { class: "song-fade out" }),
          h("span", { class: "song-block-edge", title: "Drag to repeat" }),
        );
        el.dataset.id = String(p.id);
        el.style.left = percent(p.bar);
        el.style.width = percent(p.bars);
        // A line where each repeat starts.
        el.style.setProperty("--repeat", `${(blockBars / p.bars) * 100}%`);
        el.style.setProperty("--fade-in", `${(p.fadeIn / (p.bars * BEATS_PER_BAR)) * 100}%`);
        el.style.setProperty("--fade-out", `${(p.fadeOut / (p.bars * BEATS_PER_BAR)) * 100}%`);
        if (p.volume !== 1) el.title += ` · volume ${Math.round(p.volume * 100)}%`;
        items.push(el);
      }
      if (state.range?.track === track) items.push(this.rangeEl(state.range));
      lane.replaceChildren(...items);
    });
  }

  /** While a WAV is being made, ⤓ WAV says so and can't be pressed again. */
  setExporting(busy: boolean): void {
    this.exporting = busy;
    this.updateExport();
  }

  private empty = true;

  private updateExport(): void {
    this.exportButton.disabled = this.exporting || this.empty;
    setText(this.exportButton, this.exporting ? "Saving…" : "⤓ WAV");
  }

  /** Moves the playhead to `beat` (song beats), or hides it. */
  renderPlayhead(beat: number | null): void {
    this.playhead.hidden = beat === null;
    if (beat !== null) this.playhead.style.left = percent(beat / BEATS_PER_BAR);
  }

  private rangeEl(range: SongRange): HTMLElement {
    const el = h("div", { class: "song-range" }, `● ${range.bars} bar${range.bars > 1 ? "s" : ""}`);
    el.style.left = percent(range.bar);
    el.style.width = percent(range.bars);
    return el;
  }

  /** The track and bar under a point, or null outside the tracks. */
  private spotAt(x: number, y: number): { track: number; bar: number } | null {
    const track = this.lanes.findIndex((lane) => {
      const r = lane.getBoundingClientRect();
      return y >= r.top && y < r.bottom;
    });
    if (track < 0) return null;
    return { track, bar: this.barAt(x) };
  }

  private barAt(x: number): number {
    const r = this.lanes[0].getBoundingClientRect();
    return Math.min(SONG_BARS - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * SONG_BARS)));
  }

  private down(e: PointerEvent): void {
    if (!this.state || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const spot = this.spotAt(e.clientX, e.clientY);
    const blockEl = target.closest<HTMLElement>(".song-block");
    if (blockEl) {
      const id = Number(blockEl.dataset.id);
      const p = this.state.song.placements.find((x) => x.id === id);
      if (!p) return;
      e.preventDefault();
      this.area.setPointerCapture(e.pointerId);
      if (target.classList.contains("song-block-edge")) {
        this.drag = { kind: "resize", id, el: blockEl, startBar: p.bar, bars: p.bars };
      } else {
        const bar = this.barAt(e.clientX);
        this.drag = { kind: "move", id, grabBar: bar - p.bar, el: blockEl, track: p.track, bar: p.bar, moved: false };
      }
      return;
    }
    if (!spot) return;
    e.preventDefault();
    this.area.setPointerCapture(e.pointerId);
    this.handlers.select(null);
    const range = { track: spot.track, bar: spot.bar, bars: recordLength(spot.bar, 1) };
    const el = this.rangeEl(range);
    this.lanes[spot.track].querySelector(".song-range")?.remove();
    this.lanes[spot.track].append(el);
    this.drag = { kind: "range", track: spot.track, bar: spot.bar, el, range };
  }

  private moveTo(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag) return;
    const bar = this.barAt(e.clientX);
    if (drag.kind === "resize") {
      drag.bars = Math.max(1, Math.min(SONG_BARS - drag.startBar, bar - drag.startBar + 1));
      drag.el.style.width = percent(drag.bars);
    } else if (drag.kind === "move") {
      const spot = this.spotAt(e.clientX, e.clientY);
      const p = this.state?.song.placements.find((x) => x.id === drag.id);
      if (!spot || !p) return;
      const next = Math.min(SONG_BARS - p.bars, Math.max(0, bar - drag.grabBar));
      if (next === drag.bar && spot.track === drag.track) return;
      drag.bar = next;
      drag.track = spot.track;
      drag.moved = true;
      drag.el.classList.add("dragging");
      drag.el.style.left = percent(next);
      this.lanes[spot.track].append(drag.el);
    } else {
      const from = Math.min(drag.bar, bar);
      const dragged = Math.abs(bar - drag.bar) + 1;
      drag.range = { track: drag.track, bar: from, bars: recordLength(from, dragged) };
      drag.el.style.left = percent(from);
      drag.el.style.width = percent(drag.range.bars);
      drag.el.textContent = `● ${drag.range.bars} bar${drag.range.bars > 1 ? "s" : ""}`;
    }
  }

  private up(e: PointerEvent): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    if (drag.kind === "resize") this.handlers.resize(drag.id, drag.bars);
    else if (drag.kind === "move") {
      if (drag.moved) this.handlers.move(drag.id, drag.track, drag.bar, e.altKey);
      else this.handlers.select(drag.id);
    } else this.handlers.range(drag.range);
  }

  /** A drag that was cut off: draw the song as it is. */
  private cancel(): void {
    this.drag = null;
    if (this.state) this.show(this.state);
  }
}
