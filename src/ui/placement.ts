// The Placed block block in the side bar, in the Song view: the key, volume,
// fades, pitch and effects of the block clicked on the timeline. The block itself doesn't
// change, so the same block can sound different in another spot.

import { BEATS_PER_BAR } from "../looper/looper";
import { ROOTS, SCALE_BY_ID, type ScaleId } from "../scales";
import { MAX_VOLUME, type Placement, type PlacementSettings, TRANSPOSE_RANGE } from "../song";
import { button, h, setText } from "./dom";
import { percent, type Slider, slider } from "./slider";

export interface PlacementHandlers {
  set(id: number, change: Partial<PlacementSettings>): void;
  reset(id: number): void;
  /** Lets go of the block, which closes this one. */
  close(): void;
}

export interface PlacementView {
  placement: Placement;
  blockName: string;
  /** The block's own key. */
  key: { root: number; scale: ScaleId };
}

/** "3 beats", "1 bar", "2 bars 1 beat"; "off" for 0. */
export function beatsLabel(beats: number): string {
  if (beats === 0) return "off";
  const bars = Math.floor(beats / BEATS_PER_BAR);
  const rest = beats % BEATS_PER_BAR;
  const parts = [];
  if (bars) parts.push(`${bars} bar${bars > 1 ? "s" : ""}`);
  if (rest) parts.push(`${rest} beat${rest > 1 ? "s" : ""}`);
  return parts.join(" ");
}

/** "A minor", or "A minor → D minor" when moved. */
export function keyLabel(key: { root: number; scale: ScaleId }, transpose: number): string {
  const scale = SCALE_BY_ID.get(key.scale)?.name.toLowerCase() ?? "";
  const own = `${ROOTS[key.root]} ${scale}`;
  if (transpose === 0) return own;
  const moved = (((key.root + transpose) % 12) + 12) % 12;
  return `${own} → ${ROOTS[moved]} ${scale}`;
}

export class PlacementPanel {
  readonly el: HTMLElement;
  private readonly title: HTMLElement;
  private readonly key: HTMLElement;
  private readonly semitones: HTMLElement;
  private readonly down: HTMLButtonElement;
  private readonly up: HTMLButtonElement;
  private readonly volume: Slider;
  private fadeIn: Slider;
  private fadeOut: Slider;
  private readonly more: { param: "pitch" | "drive" | "reverb" | "delay"; slider: Slider }[];
  private shown: PlacementView | null = null;

  constructor(private readonly handlers: PlacementHandlers) {
    const id = () => this.shown?.placement.id;
    const set = (change: Partial<PlacementSettings>) => {
      const placed = id();
      if (placed !== undefined) handlers.set(placed, change);
    };
    this.title = h("span", { class: "sound-pad" });
    this.key = h("span", { class: "placement-key" });
    this.semitones = h("span", { class: "placement-semitones" });
    this.down = button("▼", "A semitone down (notes only; drums stay)", () => set({ transpose: (this.shown?.placement.transpose ?? 0) - 1 }), "small");
    this.up = button("▲", "A semitone up (notes only; drums stay)", () => set({ transpose: (this.shown?.placement.transpose ?? 0) + 1 }), "small");
    this.volume = slider({
      label: "Volume",
      min: 0,
      max: MAX_VOLUME * 100,
      toSetting: (p) => p / 100,
      toPosition: (s) => s * 100,
      format: percent,
      change: (volume) => set({ volume }),
      reset: () => set({ volume: 1 }),
    });
    // The fades' sliders go up to the block's length in beats; rebuilt when it changes.
    this.fadeIn = this.fadeSlider("Fade in", "fadeIn", 4);
    this.fadeOut = this.fadeSlider("Fade out", "fadeOut", 4);
    const share = (param: "drive" | "reverb" | "delay", label: string) => ({
      param,
      slider: slider({
        label,
        min: 0,
        max: 100,
        toSetting: (p) => p / 100,
        toPosition: (s) => s * 100,
        format: (s) => (s === 0 ? "off" : `+${percent(s)}`),
        change: (value) => set({ [param]: value }),
        reset: () => set({ [param]: 0 }),
      }),
    });
    this.more = [
      {
        param: "pitch",
        slider: slider({
          label: "Pitch",
          min: -TRANSPOSE_RANGE,
          max: TRANSPOSE_RANGE,
          toSetting: (p) => p,
          toPosition: (s) => s,
          format: (s) => `${s > 0 ? "+" : ""}${s} st`,
          change: (pitch) => set({ pitch }),
          reset: () => set({ pitch: 0 }),
        }),
      },
      share("drive", "Drive"),
      share("reverb", "Reverb"),
      share("delay", "Delay"),
    ];
    const sliders = h("div", { class: "sliders" }, this.volume.el, this.fadeIn.el, this.fadeOut.el, ...this.more.map((m) => m.slider.el));

    this.el = h(
      "section",
      { class: "beats-panel placement-panel", "aria-label": "Placed block" },
      h(
        "div",
        { class: "beats-head" },
        h("h2", {}, "Placed block"),
        this.title,
        button("Reset", "Back to its own key and pitch, full volume, no fades or effects", () => {
          const placed = id();
          if (placed !== undefined) handlers.reset(placed);
        }, "small-text"),
        button("✕", "Close (Esc)", () => handlers.close(), "small"),
      ),
      h("div", { class: "placement-key-row" }, h("span", { class: "slider-label" }, "Key"), this.down, this.key, this.up, this.semitones),
      sliders,
      h(
        "p",
        { class: "beats-hint" },
        "Only this spot on the timeline changes; the block stays as it is. Pitch moves drums too, without changing the timing. Drive, Reverb and Delay add to each sound's own.",
      ),
    );
    this.el.hidden = true;
  }

  /** Shows a placed block's settings, or hides the block with null. */
  show(view: PlacementView | null): void {
    const before = this.shown;
    this.shown = view;
    this.el.hidden = view === null;
    if (!view) return;
    const p = view.placement;
    const beats = p.bars * BEATS_PER_BAR;
    if (!before || before.placement.bars !== p.bars) {
      const fadeIn = this.fadeSlider("Fade in", "fadeIn", beats);
      const fadeOut = this.fadeSlider("Fade out", "fadeOut", beats);
      this.fadeIn.el.replaceWith(fadeIn.el);
      this.fadeOut.el.replaceWith(fadeOut.el);
      this.fadeIn = fadeIn;
      this.fadeOut = fadeOut;
    }
    setText(this.title, `${view.blockName} · bars ${p.bar + 1}–${p.bar + p.bars}`);
    setText(this.key, keyLabel(view.key, p.transpose));
    setText(this.semitones, p.transpose === 0 ? "" : `${p.transpose > 0 ? "+" : ""}${p.transpose} st`);
    this.down.disabled = p.transpose <= -TRANSPOSE_RANGE;
    this.up.disabled = p.transpose >= TRANSPOSE_RANGE;
    this.volume.show(p.volume);
    this.fadeIn.show(p.fadeIn);
    this.fadeOut.show(p.fadeOut);
    for (const { param, slider: s } of this.more) s.show(p[param]);
  }

  private fadeSlider(label: string, which: "fadeIn" | "fadeOut", beats: number): Slider {
    return slider({
      label,
      min: 0,
      max: beats,
      toSetting: (p) => p,
      toPosition: (s) => s,
      format: beatsLabel,
      change: (value) => {
        const placed = this.shown?.placement.id;
        if (placed !== undefined) this.handlers.set(placed, { [which]: value });
      },
      reset: () => {
        const placed = this.shown?.placement.id;
        if (placed !== undefined) this.handlers.set(placed, { [which]: 0 });
      },
    });
  }
}
