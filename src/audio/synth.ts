// One synth note in Web Audio: oscillators -> low-pass filter -> envelope.
// It sounds until it is released; then it fades out over the release time.

import { frequency, type Patch } from "../instruments";

export interface SynthNodes {
  sources: OscillatorNode[];
  filter: BiquadFilterNode;
  envelope: GainNode;
  /** Every node, to disconnect once the note has ended. */
  all: AudioNode[];
}

/** Starts a note at `time` (audio clock) and connects it to `out`. */
export function startSynth(ctx: BaseAudioContext, out: AudioNode, patch: Patch, note: number, time: number, velocity: number): SynthNodes {
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = patch.filter.q;
  filter.frequency.setValueAtTime(patch.filter.from, time);
  filter.frequency.setTargetAtTime(patch.filter.to, time, patch.filter.time / 3);

  const peak = patch.level * velocity;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(peak, time + patch.attack);
  envelope.gain.setTargetAtTime(peak * patch.sustain, time + patch.attack, patch.decay / 3);

  const all: AudioNode[] = [filter, envelope];
  const sources = patch.oscillators.map((o) => {
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.value = frequency(note) * 2 ** o.octave;
    osc.detune.value = o.detune;
    const level = ctx.createGain();
    level.gain.value = o.level;
    osc.connect(level).connect(filter);
    osc.start(time);
    all.push(osc, level);
    return osc;
  });
  filter.connect(envelope).connect(out);
  return { sources, filter, envelope, all };
}

/** Lets go of a note at `at`: it fades out over the release time and then stops. */
export function releaseSynth(nodes: SynthNodes, patch: Patch, at: number): void {
  const gain = nodes.envelope.gain;
  // Drops what was still planned after `at` (the attack, if the note was very short).
  gain.cancelScheduledValues(at);
  gain.setTargetAtTime(0, at, patch.release / 4);
  for (const source of nodes.sources) source.stop(at + patch.release * 1.5);
}
