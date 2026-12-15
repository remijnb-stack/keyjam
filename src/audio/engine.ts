// Plays the kit, the synth and the metronome through Web Audio. Every sound
// can be scheduled at an exact time on the audio clock, which keeps loops tight.
// A Mixer plays into one audio context: the speakers, or an offline render
// when a loop is exported.

import type { Patch } from "../instruments";
import type { Pad } from "../kit";
import { SAMPLE_BY_ID } from "../library";
import { cutoffHz, lengthEnvelope, playbackRate, type SoundSettings } from "../sound";
import { DELAY_CUTOFF, DELAY_FEEDBACK, delaySeconds, driveCurve, MAX_DELAY_SECONDS, reverbImpulse, effectSend } from "./effects";
import { LiveTiming } from "./liveTiming";
import { softClipCurve } from "./softClip";
import { releaseSynth, startSynth } from "./synth";

const MASTER_VOLUME = 0.8;
/** The clipper handles peaks up to this many times full scale. */
const CLIP_RANGE = 2;

interface Voice {
  sources: AudioScheduledSourceNode[];
  /** Every node, disconnected once the sound has ended. */
  nodes: AudioNode[];
  /** The sound's volume, for choking. */
  gain: GainNode;
  start: number;
  choke?: string;
  /** Played with a key or tap: never cancelled along with the loop's booked sounds. */
  live: boolean;
}

export interface PlayOptions {
  /** Audio-clock time to start; now when left out. */
  time?: number;
  /** 0..1 of the sound's volume. */
  velocity?: number;
  /** Played with a key or tap, not booked by the loop. */
  live?: boolean;
  /** Where a synth note goes instead of the mix (a fade's gain, which goes on to the mix). */
  out?: AudioNode;
}

/** A synth note that sounds until it is released. */
export interface PlayingNote {
  release(at: number): void;
}

/** Decoded samples by library id; null when loading failed. */
type Buffers = Map<string, AudioBuffer | null>;

/** The reverb's impulse response by sample rate, made once. */
const impulses = new Map<number, ReturnType<typeof reverbImpulse>>();

/** Plays sounds into one audio context, through a soft clipper. Sounds can send some of themselves to a shared reverb and delay. */
export class Mixer {
  private readonly out: AudioNode;
  private readonly voices = new Set<Voice>();
  /** Drive curves by amount in whole percent. */
  private readonly curves = new Map<number, Float32Array<ArrayBuffer>>();
  /** The reverb's input; made when a sound first sends to it. */
  private reverbIn?: AudioNode;
  /** The delay, made when a sound first sends to it; its echo time follows the tempo. */
  private delayLine?: DelayNode;
  private bpm = 90;

  constructor(
    readonly ctx: BaseAudioContext,
    private readonly buffers: Buffers,
    /** Called for a sample that isn't loaded yet. */
    private readonly missing: (sampleId: string) => void = () => {},
  ) {
    // Stacked layers can peak above full scale. A soft clipper rounds those
    // peaks off without the ~6 ms look-ahead delay a compressor adds.
    const master = ctx.createGain();
    master.gain.value = MASTER_VOLUME / CLIP_RANGE;
    const clipper = ctx.createWaveShaper();
    clipper.curve = softClipCurve(2048, CLIP_RANGE);
    clipper.oversample = "none";
    master.connect(clipper).connect(ctx.destination);
    this.out = master;
  }

  /**
   * Plays a pad's sound now, or at `time` on the audio clock. A sample that
   * isn't loaded yet is skipped (and reported as missing).
   */
  playPad(pad: Pad, sound: SoundSettings, { time = this.ctx.currentTime, velocity = 1, live = false }: PlayOptions = {}): void {
    const buffer = this.buffers.get(sound.sample);
    if (!buffer) {
      if (buffer === undefined) this.missing(sound.sample);
      return;
    }
    if (pad.choke) this.choke(pad.choke, time);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const rate = playbackRate(sound.pitch);
    source.playbackRate.value = rate;

    const gain = this.ctx.createGain();
    const volume = sound.volume * velocity;
    gain.gain.value = volume;
    const envelope = lengthEnvelope(buffer.duration, rate, sound.length);
    if (envelope) {
      gain.gain.setValueAtTime(volume, time + envelope.fadeAt);
      gain.gain.linearRampToValueAtTime(0, time + envelope.stopAt);
    }

    // sample -> tone filter -> drive -> volume -> out, and to the reverb.
    const nodes: AudioNode[] = [source, gain];
    let chain: AudioNode = source;
    if (sound.tone < 1) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = cutoffHz(sound.tone);
      chain = chain.connect(filter);
      nodes.push(filter);
    }
    const shaper = this.shaper(sound.drive);
    if (shaper) {
      chain = chain.connect(shaper);
      nodes.push(shaper);
    }
    chain.connect(gain).connect(this.out);
    this.send(gain, sound.reverb, () => this.reverb(), nodes);
    this.send(gain, sound.delay, () => this.delay(), nodes);
    source.start(time);
    if (envelope) source.stop(time + envelope.stopAt + 0.01);
    this.track({ sources: [source], nodes, gain, start: time, choke: pad.choke, live });
  }

  /** Starts a synth note with `patch` (an instrument as the player shaped it); it sounds until it is released. */
  startNote(patch: Patch, note: number, { time = this.ctx.currentTime, velocity = 1, live = false, out }: PlayOptions = {}): PlayingNote {
    const shaper = this.shaper(patch.drive ?? 0);
    const nodes = startSynth(this.ctx, out ?? this.out, patch, note, time, velocity, shaper);
    if (out) nodes.all.push(out);
    this.send(nodes.envelope, patch.reverb ?? 0, () => this.reverb(), nodes.all);
    this.send(nodes.envelope, patch.delay ?? 0, () => this.delay(), nodes.all);
    this.track({ sources: nodes.sources, nodes: nodes.all, gain: nodes.envelope, start: time, live });
    let released = false;
    return {
      release: (at) => {
        if (released) return;
        released = true;
        releaseSynth(nodes, patch, Math.max(at, time));
      },
    };
  }

  /**
   * A synth note of a known length (seconds), as the loop plays it. With a
   * `ramp` its volume moves from `from` to `to` (times velocity) over its
   * length, for a fade in the song; it stays at `to` while it rings out.
   */
  playNote(patch: Patch, note: number, time: number, duration: number, velocity = 1, ramp?: { from: number; to: number }): void {
    let out: GainNode | undefined;
    if (ramp) {
      out = this.ctx.createGain();
      out.gain.setValueAtTime(ramp.from, time);
      out.gain.linearRampToValueAtTime(ramp.to, time + duration);
      out.connect(this.out);
    }
    this.startNote(patch, note, { time, velocity, out }).release(time + duration);
  }

  /** A short metronome blip; higher on the first beat of a bar. */
  click(accent: boolean, time: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.value = accent ? 1760 : 1320;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(accent ? 0.35 : 0.22, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(gain).connect(this.out);
    osc.start(time);
    osc.stop(time + 0.06);
    this.track({ sources: [osc], nodes: [osc, gain], gain, start: time, live: false });
  }

  /** Cancels the loop's sounds booked after `time` that haven't started yet. */
  cancelAfter(time: number): void {
    for (const voice of this.voices) {
      if (voice.start > time && !voice.live) {
        for (const source of voice.sources) source.stop();
        this.voices.delete(voice);
      }
    }
  }

  /** A drive stage for `amount` (0..1), or none at 0. */
  private shaper(amount: number): WaveShaperNode | undefined {
    const percent = Math.round(amount * 100);
    if (percent <= 0) return undefined;
    let curve = this.curves.get(percent);
    if (!curve) {
      curve = driveCurve(percent / 100);
      this.curves.set(percent, curve);
    }
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = curve;
    // Less of the harsh aliasing that hard drive adds to high notes.
    shaper.oversample = "2x";
    return shaper;
  }

  /** The tempo the delay's echoes follow. */
  setTempo(bpm: number): void {
    if (bpm === this.bpm) return;
    this.bpm = bpm;
    // A short glide, so the echoes don't click when the tempo changes.
    this.delayLine?.delayTime.setTargetAtTime(delaySeconds(bpm), this.ctx.currentTime, 0.05);
  }

  /** Sends `amount` (0..1) of a sound to an effect; the send joins `nodes`, to disconnect with the sound. */
  private send(from: AudioNode, amount: number, effect: () => AudioNode, nodes: AudioNode[]): void {
    if (amount <= 0) return;
    const send = this.ctx.createGain();
    send.gain.value = effectSend(amount);
    from.connect(send).connect(effect());
    nodes.push(send);
  }

  /** The shared delay: a delay line feeding back through a low-pass, so each echo is quieter and duller. */
  private delay(): AudioNode {
    if (this.delayLine) return this.delayLine;
    const line = this.ctx.createDelay(MAX_DELAY_SECONDS);
    line.delayTime.value = delaySeconds(this.bpm);
    const dull = this.ctx.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = DELAY_CUTOFF;
    const feedback = this.ctx.createGain();
    feedback.gain.value = DELAY_FEEDBACK;
    line.connect(dull).connect(feedback).connect(line);
    dull.connect(this.out);
    this.delayLine = line;
    return line;
  }

  /** The shared reverb: a convolver with a made-up room, into the master. Made the first time it's needed. */
  private reverb(): AudioNode {
    if (this.reverbIn) return this.reverbIn;
    const rate = this.ctx.sampleRate;
    let impulse = impulses.get(rate);
    if (!impulse) {
      impulse = reverbImpulse(rate);
      impulses.set(rate, impulse);
    }
    const buffer = this.ctx.createBuffer(2, impulse[0].length, rate);
    buffer.copyToChannel(impulse[0], 0);
    buffer.copyToChannel(impulse[1], 1);
    const convolver = this.ctx.createConvolver();
    convolver.buffer = buffer;
    convolver.connect(this.out);
    this.reverbIn = convolver;
    return convolver;
  }

  /** Keeps a started sound until it ends, then disconnects it. */
  private track(voice: Voice): void {
    voice.sources[0].onended = () => {
      for (const node of voice.nodes) node.disconnect();
      this.voices.delete(voice);
    };
    this.voices.add(voice);
  }

  /** Fades out earlier sounds in the group at `time`. */
  private choke(group: string, time: number): void {
    for (const voice of this.voices) {
      if (voice.choke !== group || voice.start >= time) continue;
      voice.gain.gain.cancelScheduledValues(time);
      voice.gain.gain.setTargetAtTime(0, time, 0.008);
      for (const source of voice.sources) source.stop(time + 0.05);
    }
  }
}

/** The speakers: loads samples, plays through a Mixer, and renders loops offline. */
export class AudioEngine {
  readonly ctx: AudioContext;
  private readonly buffers: Buffers = new Map();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();
  private readonly mixer: Mixer;
  private readonly live = new LiveTiming();

  /** `baseUrl` is where the sample files are, ending in a slash. */
  constructor(private readonly baseUrl: string) {
    // 0 asks for the smallest audio buffer the device allows.
    this.ctx = new AudioContext({ latencyHint: 0 });
    // A sample that isn't loaded yet starts loading and plays from the next hit.
    this.mixer = new Mixer(this.ctx, this.buffers, (sampleId) => void this.load(sampleId));
  }

  /** Seconds between playing a sound and hearing it, as far as the browser knows. */
  get latency(): number {
    return (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0);
  }

  /**
   * Audio-clock time to play a key press or tap made at `pressedAt`
   * (performance.now() clock): a steady time after it, see LiveTiming.
   */
  liveTime(pressedAt?: number): number {
    const now = this.ctx.currentTime;
    if (pressedAt === undefined || typeof this.ctx.getOutputTimestamp !== "function") return now;
    const { contextTime = 0, performanceTime = 0 } = this.ctx.getOutputTimestamp();
    return this.live.timeFor(pressedAt, now, { contextTime, performanceTime }, this.latency);
  }

  /** Loads a sample once and keeps it. Resolves to null if it can't be loaded. */
  load(sampleId: string): Promise<AudioBuffer | null> {
    const cached = this.loading.get(sampleId);
    if (cached) return cached;
    const sample = SAMPLE_BY_ID.get(sampleId);
    const promise = (async () => {
      try {
        if (!sample) throw new Error("unknown sample");
        const response = await fetch(`${this.baseUrl}${sample.file}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
        this.buffers.set(sampleId, buffer);
        return buffer;
      } catch (error) {
        console.warn(`Couldn't load sample ${sampleId}`, error);
        this.buffers.set(sampleId, null);
        return null;
      }
    })();
    this.loading.set(sampleId, promise);
    return promise;
  }

  /** True when a sample was tried and couldn't be loaded. */
  failed(sampleId: string): boolean {
    return this.buffers.get(sampleId) === null;
  }

  playPad(pad: Pad, sound: SoundSettings, options?: PlayOptions): void {
    this.mixer.playPad(pad, sound, options);
  }

  startNote(patch: Patch, note: number, options?: PlayOptions): PlayingNote {
    return this.mixer.startNote(patch, note, options);
  }

  playNote(patch: Patch, note: number, time: number, duration: number, velocity?: number, ramp?: { from: number; to: number }): void {
    this.mixer.playNote(patch, note, time, duration, velocity, ramp);
  }

  click(accent: boolean, time: number): void {
    this.mixer.click(accent, time);
  }

  cancelAfter(time: number): void {
    this.mixer.cancelAfter(time);
  }

  /** The tempo the delay's echoes follow. */
  setTempo(bpm: number): void {
    this.mixer.setTempo(bpm);
  }

  /**
   * Renders `seconds` of stereo sound offline, with the samples loaded so
   * far, at `bpm` for the delay. `book` schedules the sounds on a Mixer of
   * its own, from time 0.
   */
  render(seconds: number, bpm: number, book: (mixer: Mixer) => void): Promise<AudioBuffer> {
    const rate = this.ctx.sampleRate;
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
    const mixer = new Mixer(ctx, this.buffers);
    mixer.setTempo(bpm);
    book(mixer);
    return ctx.startRendering();
  }
}
