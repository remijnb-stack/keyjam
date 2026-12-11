// The Sound block in piano mode: shape the instrument the piano plays with
// Tone, Attack, Release, Volume, Drive, Reverb and Delay. Settings belong to the instrument, so
// notes already recorded follow them. Reset puts this one instrument back
// to how it was made.

import { SYNTH_SOUNDS, type SynthSound } from "../instruments";
import {
  ATTACK_RANGE,
  defaultSynthSettings,
  fromLogPosition,
  RELEASE_RANGE,
  type SynthSettings,
  toLogPosition,
} from "../synthSettings";
import { button, h, setText } from "./dom";
import { percent, type Slider, slider } from "./slider";

export type SynthParam = keyof SynthSettings;

export interface InstrumentHandlers {
  set(sound: SynthSound, param: SynthParam, value: number): void;
  reset(sound: SynthSound): void;
}

const NAME_BY_SOUND = new Map(SYNTH_SOUNDS.map((s) => [s.id, s.name]));

/** "6 ms", "0.35 s" → "350 ms", "1.2 s". */
export function formatSeconds(seconds: number): string {
  return seconds < 1 ? `${Math.round(seconds * 1000)} ms` : `${seconds.toFixed(1)} s`;
}

/** Tone around the instrument as made: "−60%", "0%", "+40%". */
export function formatTone(tone: number): string {
  const amount = Math.round((tone * 2 - 1) * 100);
  return amount > 0 ? `+${amount}%` : amount < 0 ? `−${-amount}%` : "0%";
}

export class InstrumentPanel {
  readonly el: HTMLElement;
  private readonly name: HTMLElement;
  private readonly resetButton: HTMLButtonElement;
  private readonly sliders: { param: SynthParam; slider: Slider }[];
  private sound: SynthSound = "lead";

  constructor(private readonly handlers: InstrumentHandlers) {
    this.name = h("span", { class: "sound-pad" });
    this.resetButton = button("Reset", "", () => this.handlers.reset(this.sound), "small-text");

    // Positions 0..100; attack and release spread evenly in ratio, as they span 2 ms to seconds.
    const log = (min: number, max: number) => ({
      min: 0,
      max: 100,
      toSetting: (p: number) => fromLogPosition(p / 100, min, max),
      toPosition: (s: number) => Math.round(toLogPosition(s, min, max) * 100),
      format: formatSeconds,
    });
    const linear = (format: (s: number) => string) => ({
      min: 0,
      max: 100,
      toSetting: (p: number) => p / 100,
      toPosition: (s: number) => Math.round(s * 100),
      format,
    });
    this.sliders = [
      this.slider("tone", "Tone", linear(formatTone)),
      this.slider("attack", "Attack", log(ATTACK_RANGE.min, ATTACK_RANGE.max)),
      this.slider("release", "Release", log(RELEASE_RANGE.min, RELEASE_RANGE.max)),
      this.slider("volume", "Volume", linear(percent)),
      this.slider("drive", "Drive", linear(percent)),
      this.slider("reverb", "Reverb", linear(percent)),
      this.slider("delay", "Delay", linear(percent)),
    ];

    this.el = h(
      "section",
      { class: "sound-panel instrument", "aria-label": "Instrument sound" },
      h("div", { class: "sound-head" }, h("h2", {}, "Sound"), this.name, this.resetButton),
      h("div", { class: "sliders" }, ...this.sliders.map((s) => s.slider.el)),
    );
  }

  /** Shows the instrument the piano plays, and how it's shaped. */
  update(sound: SynthSound, settings: SynthSettings): void {
    this.sound = sound;
    const name = NAME_BY_SOUND.get(sound) ?? sound;
    setText(this.name, name);
    this.resetButton.title = `Put ${name} back to how it was made`;
    for (const { param, slider } of this.sliders) slider.show(settings[param]);
  }

  private slider(
    param: SynthParam,
    label: string,
    scale: Pick<Parameters<typeof slider>[0], "min" | "max" | "toSetting" | "toPosition" | "format">,
  ): { param: SynthParam; slider: Slider } {
    const control = slider({
      label,
      ...scale,
      change: (setting) => this.handlers.set(this.sound, param, setting),
      reset: () => this.handlers.set(this.sound, param, defaultSynthSettings(this.sound)[param]),
    });
    return { param, slider: control };
  }
}
