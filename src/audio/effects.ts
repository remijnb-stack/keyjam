// Drive, reverb and delay. Pure, so the curves and the room can be tested; the
// Mixer turns them into Web Audio nodes.

/** Seconds the reverb rings on: the room's size. */
export const REVERB_SECONDS = 2.4;

/**
 * Curve for a WaveShaperNode that saturates a sound by `amount` (0..1): a
 * tanh that pushes harder as the amount rises. Peaks stay at full scale, and
 * the louder, squashed sound is turned down a little to make up for it.
 */
export function driveCurve(amount: number, size = 1024): Float32Array<ArrayBuffer> {
  const push = 1 + 24 * amount * amount;
  const makeup = driveMakeup(amount) / Math.tanh(push);
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(push * x) * makeup;
  }
  return curve;
}

/** How far a driven sound is turned down: none at 0, to 40% at full drive. */
export function driveMakeup(amount: number): number {
  return 1 / (1 + 1.5 * amount);
}

/** Gain into the reverb or the delay for a send of `amount` (0..1). */
export function effectSend(amount: number): number {
  return amount;
}

/** The delay's echo comes this many beats after the sound: a dotted eighth, which bounces across the beat. */
export const DELAY_BEATS = 0.75;
/** Each echo is this much of the one before. */
export const DELAY_FEEDBACK = 0.45;
/** Each echo is a little duller than the one before: a low-pass in the loop, in Hz. */
export const DELAY_CUTOFF = 3500;
/** The longest echo time the delay allows, in seconds (a dotted eighth at 22 BPM). */
export const MAX_DELAY_SECONDS = 2;

/** Seconds between echoes at `bpm`. */
export function delaySeconds(bpm: number): number {
  return Math.min(MAX_DELAY_SECONDS, (DELAY_BEATS * 60) / bpm);
}

/** Seconds until the echoes have died away (to -60 dB) at `bpm`. */
export function delayTailSeconds(bpm: number): number {
  const echoes = Math.log(0.001) / Math.log(DELAY_FEEDBACK);
  return Math.ceil(echoes) * delaySeconds(bpm);
}

/**
 * A room's impulse response, one per channel: noise that dies away over
 * REVERB_SECONDS, after a short gap, and gets duller as it fades, like a real
 * room. Seeded, so every render (speakers or export) sounds the same.
 */
export function reverbImpulse(sampleRate: number, seconds = REVERB_SECONDS): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const length = Math.round(seconds * sampleRate);
  const preDelay = Math.round(0.012 * sampleRate);
  const channels: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(length), new Float32Array(length)];
  channels.forEach((data, channel) => {
    const random = seeded(0x5eed + channel);
    let smooth = 0;
    for (let i = preDelay; i < length; i++) {
      const t = (i - preDelay) / sampleRate;
      // -60 dB at the end of the tail.
      const level = Math.exp((-6.9 * t) / seconds);
      // A one-pole low-pass that closes as the tail goes on.
      const bright = 0.85 - 0.75 * (t / seconds);
      smooth += bright * (random() * 2 - 1 - smooth);
      data[i] = smooth * level;
    }
  });
  return channels;
}

/** A small, fast generator of numbers 0..1 (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
