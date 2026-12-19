/**
 * Sounds are synthesized, not sampled, so there are no third-party assets.
 * The webview plays these partials through WebAudio; the terminal renders
 * them to a WAV file and hands it to the OS player.
 */
export interface Partial { ratio: number; gain: number; decay: number }

/** A church-ish bell: inharmonic partials with long decays. */
export const BELL = {
  base: 196, // G3
  seconds: 3.2,
  partials: [
    { ratio: 0.5, gain: 0.35, decay: 2.8 }, // hum
    { ratio: 1.0, gain: 0.6, decay: 2.2 }, // prime
    { ratio: 1.19, gain: 0.35, decay: 1.6 }, // minor third: the "sad" one
    { ratio: 1.5, gain: 0.25, decay: 1.3 },
    { ratio: 2.0, gain: 0.3, decay: 1.0 },
    { ratio: 2.74, gain: 0.15, decay: 0.6 },
    { ratio: 3.76, gain: 0.08, decay: 0.35 },
  ] as readonly Partial[],
};

/** Lid pop: short noise burst plus a rising chirp. */
export const POP = { seconds: 0.5, from: 220, to: 880 };

export function synthBell(sampleRate = 22050): Float32Array {
  const n = Math.floor(BELL.seconds * sampleRate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.004);
    let v = 0;
    for (const p of BELL.partials) v += p.gain * Math.exp(-t / (p.decay / 3)) * Math.sin(2 * Math.PI * BELL.base * p.ratio * t);
    out[i] = v * attack * 0.6;
  }
  return out;
}

export function synthPop(sampleRate = 22050): Float32Array {
  const n = Math.floor(POP.seconds * sampleRate);
  const out = new Float32Array(n);
  let seed = 7;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const noise = (seed / 0x7fffffff) * 2 - 1;
    const f = POP.from * Math.pow(POP.to / POP.from, Math.min(1, t / 0.35));
    phase += (2 * Math.PI * f) / sampleRate;
    out[i] = noise * Math.exp(-t / 0.02) * 0.7 + Math.sin(phase) * Math.exp(-t / 0.18) * 0.35;
  }
  return out;
}

export function toWav(samples: Float32Array, sampleRate = 22050): Uint8Array {
  const data = samples.length * 2;
  const buf = new ArrayBuffer(44 + data);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + data, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, data, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(buf);
}
