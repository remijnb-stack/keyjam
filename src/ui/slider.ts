// A labelled slider for a sound setting, as in the Sound block: the label,
// the range input and the value. It never keeps keyboard focus, so the keys
// keep playing, and a double-click resets it.

import { h, setText } from "./dom";

export const percent = (v: number) => `${Math.round(v * 100)}%`;

export interface SliderOptions {
  label: string;
  /** Slider positions: whole steps from `min` to `max`. */
  min: number;
  max: number;
  /** Slider position → setting, and back. */
  toSetting(position: number): number;
  toPosition(setting: number): number;
  format(setting: number): string;
  /** The player moved the slider to `setting`. */
  change(setting: number): void;
  /** Double-click: back to the default. */
  reset(): void;
}

export interface Slider {
  /** The whole row, to put in the page. */
  el: HTMLElement;
  /** Shows a setting, without moving the slider while the player holds it. */
  show(setting: number): void;
}

export function slider(options: SliderOptions): Slider {
  const { label, min, max, toSetting, toPosition, format } = options;
  const input = h("input", { type: "range", min: String(min), max: String(max), step: "1", "aria-label": label });
  // Keep keyboard focus off the slider, so the keys keep playing.
  input.tabIndex = -1;
  const value = h("output", { class: "slider-value" });
  const el = h("label", { class: "slider", title: "Double-click to reset" }, h("span", { class: "slider-label" }, label), input, value);
  input.addEventListener("input", () => options.change(toSetting(Number(input.value))));
  input.addEventListener("change", () => input.blur());
  input.addEventListener("dblclick", () => {
    input.blur();
    options.reset();
  });
  return {
    el,
    show(setting) {
      if (document.activeElement !== input) input.value = String(toPosition(setting));
      setText(value, format(setting));
    },
  };
}
