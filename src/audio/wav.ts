// Turning a rendered loop into a WAV file that loops without a seam.

/**
 * One loop of `frames` samples from a render that ran on past the loop's
 * end. The sound that rings on past the end (a cymbal, a long note) is added
 * to the start, where it would ring when the loop plays again.
 */
export function foldTail(samples: Float32Array, frames: number): Float32Array {
  const loop = samples.slice(0, frames);
  for (let i = frames; i < samples.length; i++) loop[i % frames] += samples[i];
  return loop;
}

/**
 * How many frames to keep of a render that ran on past the song's end
 * (`frames`): up to where the last channel falls silent (below `threshold`),
 * never less than `frames`. So a song's file ends when its last sound has
 * rung out, without seconds of silence after it.
 */
export function ringOutLength(channels: Float32Array[], frames: number, threshold = 1e-4): number {
  let last = frames;
  for (const channel of channels) {
    for (let i = channel.length - 1; i >= last; i--) {
      if (Math.abs(channel[i]) > threshold) {
        last = i + 1;
        break;
      }
    }
  }
  return Math.min(last, Math.max(...channels.map((c) => c.length)));
}

/** A 16-bit PCM WAV file of one or more channels of equal length (-1..1, clipped beyond). */
export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const frames = channels[0]?.length ?? 0;
  const blockAlign = channels.length * 2;
  const dataSize = frames * blockAlign;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));

  text(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // size of the format block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  view.setUint32(40, dataSize, true);

  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const channel of channels) {
      const v = Math.max(-1, Math.min(1, channel[i]));
      view.setInt16(at, Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), true);
      at += 2;
    }
  }
  return view.buffer;
}
