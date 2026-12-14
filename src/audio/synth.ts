// One synth note in Web Audio: oscillators, a plucked string and noise are
// mixed, driven into the sound's own distortion if it has one, and go through
// a low-pass filter, the player's Drive (if given), a tremolo (if the sound
// has one) and a volume envelope. It
// sounds until it is released; then it fades out over the release time.

import { envelopeAt, frequency, tremoloGain, type Patch } from "../instruments";
import { driveCurve } from "./effects";
import { pluckedString } from "./string";

export interface SynthNodes {
  /** What makes the sound, and the vibrato, wobble and tremolo: to stop once the note has faded. The first one ends last. */
  sources: AudioScheduledSourceNode[];
  filter: BiquadFilterNode;
  envelope: GainNode;
  /** Every node, to disconnect once the note has ended. */
  all: AudioNode[];
  /** When the note started, and its peak volume: to release it smoothly from wherever the envelope is. */
  start: number;
  peak: number;
}

/** Plucked strings worked out so far, by sample rate, note and string; the least recently played go first. */
const strings = new Map<string, AudioBuffer>();
const STRINGS_KEPT = 32;

function stringBuffer(ctx: BaseAudioContext, note: number, string: NonNullable<Patch["string"]>): AudioBuffer {
  const key = `${ctx.sampleRate}:${note}:${string.decay}:${string.brightness}`;
  const kept = strings.get(key);
  strings.delete(key);
  const buffer = kept ?? toBuffer(ctx, pluckedString(ctx.sampleRate, frequency(note), string.decay, string));
  strings.set(key, buffer);
  if (strings.size > STRINGS_KEPT) strings.delete(strings.keys().next().value!);
  return buffer;
}

/** A second of white noise per sample rate, played on a loop. */
const noises = new Map<number, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(ctx.sampleRate);
  if (!buffer) {
    const data = new Float32Array(ctx.sampleRate);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    buffer = toBuffer(ctx, data);
    noises.set(ctx.sampleRate, buffer);
  }
  return buffer;
}

/** Distortion curves by amount, made once each. */
const distortions = new Map<number, Float32Array<ArrayBuffer>>();

function distortionCurve(amount: number): Float32Array<ArrayBuffer> {
  let curve = distortions.get(amount);
  if (!curve) {
    curve = driveCurve(amount);
    distortions.set(amount, curve);
  }
  return curve;
}

function toBuffer(ctx: BaseAudioContext, data: Float32Array<ArrayBuffer>): AudioBuffer {
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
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
  // Everything that sounds goes into the mix: the filter, or the distortion in front of it.
  let mix: AudioNode = filter;
  if (patch.distortion) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = distortionCurve(patch.distortion);
    shaper.oversample = "2x";
    shaper.connect(filter);
    all.push(shaper);
    mix = shaper;
  }

  const sources: AudioScheduledSourceNode[] = [];
  /** The pitch of every source, in cents, for the vibrato and the pitch drop to move. */
  const pitches: { cents: AudioParam; base: number }[] = [];
  const play = (source: AudioScheduledSourceNode, level: number, decay?: number) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, time);
    if (decay) gain.gain.setTargetAtTime(0, time, decay / 3);
    source.connect(gain).connect(mix);
    source.start(time);
    sources.push(source);
    all.push(source, gain);
  };

  // Oscillators and noise sound until the note is let go, so one of them comes
  // first when there is one: a string can end on its own while the note is held.
  for (const o of patch.oscillators) {
    const osc = ctx.createOscillator();
    osc.type = o.type;
    osc.frequency.value = frequency(note) * o.ratio;
    osc.detune.value = o.detune;
    pitches.push({ cents: osc.detune, base: o.detune });
    play(osc, o.level, o.decay);
  }
  if (patch.noise) {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer(ctx);
    noise.loop = true;
    play(noise, patch.noise.level, patch.noise.decay);
  }
  if (patch.string) {
    const string = ctx.createBufferSource();
    string.buffer = stringBuffer(ctx, note, patch.string);
    pitches.push({ cents: string.detune, base: 0 });
    play(string, patch.string.level);
  }

  if (patch.pitchDrop) {
    const { semitones, time: drop } = patch.pitchDrop;
    for (const { cents, base } of pitches) {
      cents.setValueAtTime(base + semitones * 100, time);
      cents.setTargetAtTime(base, time, drop / 3);
    }
  }

  if (patch.vibrato) {
    // One slow oscillator moves the pitch of all the others, in cents.
    const { rate, depth, delay } = patch.vibrato;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amount = ctx.createGain();
    amount.gain.setValueAtTime(delay > 0 ? 0 : depth, time);
    if (delay > 0) amount.gain.linearRampToValueAtTime(depth, time + delay);
    lfo.connect(amount);
    for (const { cents } of pitches) amount.connect(cents);
    lfo.start(time);
    all.push(lfo, amount);
    sources.push(lfo);
  }

  if (patch.wobble) {
    // A slow oscillator moves the filter's cutoff, in cents: 1200 is an octave.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = patch.wobble.rate;
    const amount = ctx.createGain();
    amount.gain.value = patch.wobble.depth * 1200;
    lfo.connect(amount).connect(filter.detune);
    lfo.start(time);
    all.push(lfo, amount);
    sources.push(lfo);
  }

  let chain: AudioNode = filter;
  if (drive) {
    chain = chain.connect(drive);
    all.push(drive);
  }
  if (patch.tremolo) {
    // A slow oscillator moves a gain just in front of the envelope.
    const { base, swing } = tremoloGain(patch.tremolo.depth);
    const tremolo = ctx.createGain();
    tremolo.gain.value = base;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = patch.tremolo.rate;
    const amount = ctx.createGain();
    amount.gain.value = swing;
    lfo.connect(amount).connect(tremolo.gain);
    lfo.start(time);
    chain = chain.connect(tremolo);
    all.push(lfo, amount, tremolo);
    sources.push(lfo);
  }
  chain.connect(envelope);
  envelope.connect(out);
  return { sources, filter, envelope, all, start: time, peak };
}

/** Lets go of a note at `at`: it fades out over the release time and then stops. */
export function releaseSynth(nodes: SynthNodes, patch: Patch, at: number): void {
  const gain = nodes.envelope.gain;
  // Drops what was still planned after `at`, and holds the volume the note has
  // reached then, so a note let go during a slow attack fades from there
  // instead of staying silent. Cancelling also drops an attack that ends after
  // `at`, so it is put back up to `at`: a note the loop books ahead, shorter
  // than its attack, still swells in instead of waiting silently for `at`.
  const reached = nodes.peak * envelopeAt(patch, at - nodes.start);
  gain.cancelScheduledValues(at);
  if (at < nodes.start + patch.attack) gain.linearRampToValueAtTime(reached, at);
  else gain.setValueAtTime(reached, at);
  gain.setTargetAtTime(0, at, patch.release / 4);
  for (const source of nodes.sources) source.stop(at + patch.release * 1.5);
}
