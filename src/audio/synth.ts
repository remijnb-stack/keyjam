// One synth note in Web Audio: oscillators -> low-pass filter -> (drive) -> envelope.
// It sounds until it is released; then it fades out over the release time.

import { envelopeAt, frequency, type Patch } from "../instruments";

export interface SynthNodes {
  /** The oscillators, and the vibrato's, to stop once the note has faded. */
  sources: OscillatorNode[];
  filter: BiquadFilterNode;
  envelope: GainNode;
  /** Every node, to disconnect once the note has ended. */
  all: AudioNode[];
  /** When the note started, and its peak volume: to release it smoothly from wherever the envelope is. */
  start: number;
  peak: number;
}

/** Starts a note at `time` (audio clock) and connects it to `out`, through `drive` if given. */
export function startSynth(
  ctx: BaseAudioContext,
  out: AudioNode,
  patch: Patch,
  note: number,
  time: number,
  velocity: number,
  drive?: WaveShaperNode,
): SynthNodes {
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
    osc.frequency.value = frequency(note) * o.ratio;
    osc.detune.value = o.detune;
    const level = ctx.createGain();
    level.gain.setValueAtTime(o.level, time);
    if (o.decay) level.gain.setTargetAtTime(0, time, o.decay / 3);
    osc.connect(level).connect(filter);
    osc.start(time);
    all.push(osc, level);
    return osc;
  });

  if (patch.vibrato) {
    // One slow oscillator moves the pitch of all the others, in cents.
    const { rate, depth, delay } = patch.vibrato;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amount = ctx.createGain();
    amount.gain.setValueAtTime(delay > 0 ? 0 : depth, time);
    if (delay > 0) amount.gain.linearRampToValueAtTime(depth, time + delay);
    lfo.connect(amount);
    for (const osc of sources) amount.connect(osc.detune);
    lfo.start(time);
    all.push(lfo, amount);
    sources.push(lfo);
  }

  if (drive) {
    filter.connect(drive).connect(envelope);
    all.push(drive);
  } else {
    filter.connect(envelope);
  }
  envelope.connect(out);
  return { sources, filter, envelope, all, start: time, peak };
}

/** Lets go of a note at `at`: it fades out over the release time and then stops. */
export function releaseSynth(nodes: SynthNodes, patch: Patch, at: number): void {
  const gain = nodes.envelope.gain;
  // Drops what was still planned after `at`, and holds the volume the note has
  // reached then, so a note let go during a slow attack fades from there
  // instead of staying silent.
  gain.cancelScheduledValues(at);
  gain.setValueAtTime(nodes.peak * envelopeAt(patch, at - nodes.start), at);
  gain.setTargetAtTime(0, at, patch.release / 4);
  for (const source of nodes.sources) source.stop(at + patch.release * 1.5);
}
