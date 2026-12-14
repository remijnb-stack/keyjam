// The Sound block in piano mode: pick the sound the chosen instrument plays,
// grouped by kind, and shape it with Tone, Attack, Release, Volume, Drive,
// Reverb and Delay. Settings belong to the instrument, so notes already
// recorded follow them. Reset puts the instrument back to the sound it's
// named after, as made.

import type { InstrumentId } from "../instruments";
import {
  ATTACK_RANGE,
  defaultSynthSettings,
  fromLogPosition,
  RELEASE_RANGE,
  type SynthSettings,
  toLogPosition,
} from "../synthSettings";
import { madeSound, SOUND_GROUPS, type SoundGroup, SYNTH_SOUND_LIST, SYNTH_SOUNDS, type SynthSoundId } from "../synthSounds";
import { button, h, setText } from "./dom";
import { percent, type Slider, slider } from "./slider";

export type SynthParam = Exclude<keyof SynthSettings, "sound">;

export interface InstrumentHandlers {
  /** Picks the sound an instrument plays (and plays a note of it). */
  choose(instrument: InstrumentId, sound: SynthSoundId): void;
  set(instrument: InstrumentId, param: SynthParam, value: number): void;
  reset(instrument: InstrumentId): void;
}

/** "6 ms", "0.35 s" → "350 ms", "1.2 s". */
export function formatSeconds(seconds: number): string {
  return seconds < 1 ? `${Math.round(seconds * 1000)} ms` : `${seconds.toFixed(1)} s`;
}

/** Tone around the sound as made: "−60%", "0%", "+40%". */
export function formatTone(tone: number): string {
  const amount = Math.round((tone * 2 - 1) * 100);
  return amount > 0 ? `+${amount}%` : amount < 0 ? `−${-amount}%` : "0%";
}

export class InstrumentPanel {
  readonly el: HTMLElement;
  private readonly name: HTMLElement;
  private readonly resetButton: HTMLButtonElement;
  private readonly chips = new Map<SoundGroup, HTMLButtonElement>();
  private readonly soundButtons = new Map<SynthSoundId, HTMLButtonElement>();
  private readonly sounds: HTMLElement;
  private readonly sliders: { param: SynthParam; slider: Slider }[];
  private instrument: InstrumentId = "lead";
  private sound: SynthSoundId = "lead";

  constructor(private readonly handlers: InstrumentHandlers) {
    this.name = h("span", { class: "sound-pad" });
    this.resetButton = button("Reset", "", () => this.handlers.reset(this.instrument), "small-text");

    const chipRow = h("div", { class: "chips" });
    for (const group of SOUND_GROUPS) {
      const chip = button(group.name, `${group.name} sounds`, () => this.showGroup(group.id), "chip");
      this.chips.set(group.id, chip);
      chipRow.append(chip);
    }
    for (const { id, name, role } of SYNTH_SOUND_LIST) {
      const el = button(name, `Play ${name} on this instrument`, () => this.handlers.choose(this.instrument, id), `variant synth-sound role-${role}`);
      this.soundButtons.set(id, el);
    }
    this.sounds = h("div", { class: "synth-sounds" });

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
      chipRow,
      this.sounds,
      h("div", { class: "sliders" }, ...this.sliders.map((s) => s.slider.el)),
    );
    this.showGroup(SYNTH_SOUNDS[this.sound].group);
  }

  /** Shows the instrument the piano plays: its sound, and how it's shaped. */
  update(instrument: InstrumentId, settings: SynthSettings): void {
    // Another instrument, or a sound picked elsewhere (Reset): show the group the sound is in.
    if (instrument !== this.instrument || settings.sound !== this.sound) this.showGroup(SYNTH_SOUNDS[settings.sound].group);
    this.instrument = instrument;
    this.sound = settings.sound;
    setText(this.name, SYNTH_SOUNDS[settings.sound].name);
    this.resetButton.title = `Put this instrument back to ${SYNTH_SOUNDS[madeSound(instrument)].name}, as made`;
    for (const [id, el] of this.soundButtons) el.classList.toggle("on", id === settings.sound);
    for (const { param, slider } of this.sliders) slider.show(settings[param]);
  }

  private showGroup(group: SoundGroup): void {
    for (const [id, chip] of this.chips) chip.classList.toggle("on", id === group);
    this.sounds.replaceChildren(...SYNTH_SOUND_LIST.filter((s) => s.group === group).map((s) => this.soundButtons.get(s.id)!));
  }

  private slider(
    param: SynthParam,
    label: string,
    scale: Pick<Parameters<typeof slider>[0], "min" | "max" | "toSetting" | "toPosition" | "format">,
  ): { param: SynthParam; slider: Slider } {
    const control = slider({
      label,
      ...scale,
      change: (setting) => this.handlers.set(this.instrument, param, setting),
      // Double-click: back to the instrument's sound as made.
      reset: () => this.handlers.set(this.instrument, param, defaultSynthSettings(this.sound)[param]),
    });
    return { param, slider: control };
  }
}
