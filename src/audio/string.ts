// A plucked string, worked out sample by sample (Karplus–Strong): a short
// burst of noise runs round a loop one period long, and every time round a
// little filter takes off some of its highs and some of its volume. What's
// left rings at the note's pitch and dies away as a real string does, the
// highs first. Pure, so its tuning can be tested; the synth plays the result
// as a buffer.

export interface StringOptions {
  /** Seconds until it has died away to a thousandth (−60 dB). */
  decay: number;
  /** How sharp the pluck is, 0..1: a thumb at 0, a pick at 1. */
  brightness: number;
}

/** A fixed burst of noise, so a note sounds the same every time and tests repeat. */
function noise(length: number): Float32Array {
  const out = new Float32Array(length);
  let seed = 0x2545f491;
  for (let i = 0; i < length; i++) {
    // xorshift32
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    out[i] = (seed >>> 0) / 0xffffffff - 0.5;
  }
  return out;
}

/** The pluck: noise one period long, duller for a lower brightness, centred on zero. */
function excitation(length: number, brightness: number): Float32Array {
  const burst = noise(length);
  // A one-pole low-pass, run twice round so the loop starts without a jump.
  const keep = 1 - (0.05 + 0.95 * Math.min(1, Math.max(0, brightness)));
  let last = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < length; i++) {
      last = (1 - keep) * burst[i] + keep * last;
      if (pass === 1) burst[i] = last;
    }
  }
  const mean = burst.reduce((sum, x) => sum + x, 0) / length;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    burst[i] -= mean;
    peak = Math.max(peak, Math.abs(burst[i]));
  }
  if (peak > 0) for (let i = 0; i < length; i++) burst[i] /= peak;
  return burst;
}

/**
 * `seconds` of a string plucked at `frequency` Hz, at `sampleRate`. It starts
 * at full scale and fades out over its last few milliseconds, so it never
 * stops with a click.
 */
export function pluckedString(
  sampleRate: number,
  frequency: number,
  seconds: number,
  { decay, brightness }: StringOptions,
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.max(1, Math.round(seconds * sampleRate)));
  // One period, in samples. The loop is a delay line of whole samples, the
  // averaging filter (half a sample) and an all-pass filter that makes up the
  // fraction (between 0.1 and 1.1 samples, where it stays accurate).
  const period = sampleRate / frequency;
  const whole = Math.max(2, Math.floor(period - 0.6));
  const fraction = period - 0.5 - whole;
  const allpass = (1 - fraction) / (1 + fraction);
  // How much is left after one time round, to reach −60 dB after `decay` seconds.
  const loss = 10 ** (-3 / (Math.max(0.01, decay) * frequency));

  const line = excitation(whole, brightness);
  let index = 0;
  let previous = 0;
  let allpassIn = 0;
  let allpassOut = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[index];
    out[i] = x;
    const averaged = 0.5 * (x + previous);
    previous = x;
    allpassOut = allpass * averaged + allpassIn - allpass * allpassOut;
    allpassIn = averaged;
    line[index] = allpassOut * loss;
    index = index + 1 === whole ? 0 : index + 1;
  }

  const fade = Math.min(out.length, Math.round(0.01 * sampleRate));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}
