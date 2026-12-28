// Allow brief pauses between words while ending completed commands promptly.
// 16 kHz PCM. Keep quiet/short commands and preserve consonants before onset.
export const END_SILENCE_MS = 700;
export class Segmenter {
  constructor() { this.noiseFloor = 0.001; this.reset(); }
  reset() { this.frames = []; this.pre = []; this.preSamples = 0; this.samples = 0; this.voiced = 0; this.silence = 0; }
  push(frame) {
    const rms = Math.sqrt(frame.reduce((sum, x) => sum + x * x, 0) / frame.length);
    const threshold = Math.max(0.004, Math.min(0.018, this.noiseFloor * 3));
    const speech = rms > threshold;
    if (!this.frames.length && !speech) {
      this.noiseFloor = this.noiseFloor * 0.98 + rms * 0.02;
      this.pre.push(frame); this.preSamples += frame.length;
      while (this.preSamples > 3200 && this.pre.length > 1) this.preSamples -= this.pre.shift().length;
      return null;
    }
    if (!this.frames.length) { this.frames = this.pre; this.samples = this.preSamples; this.pre = []; this.preSamples = 0; }
    this.frames.push(frame); this.samples += frame.length;
    if (speech) { this.voiced += frame.length; this.silence = 0; } else this.silence += frame.length;
    if (this.silence < END_SILENCE_MS * 16 && this.samples < 112000) return null;
    let audio = null;
    if (this.voiced >= 1280) {
      const length = this.samples - Math.max(0, this.silence - 3840);
      audio = new Float32Array(length); let offset = 0;
      for (const part of this.frames) {
        const size = Math.min(part.length, length - offset);
        if (size <= 0) break;
        audio.set(part.subarray(0, size), offset); offset += size;
      }
    }
    this.reset(); return audio;
  }
}
