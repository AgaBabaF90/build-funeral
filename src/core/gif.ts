/**
 * Minimal animated-GIF encoder (GIF89a, global palette, LZW). No dependencies,
 * so the CLI can export a shareable funeral without touching the network.
 */
export interface GifFrame {
  /** Palette indices, row-major, width*height. */
  indices: Uint8Array;
  /** Delay in milliseconds (rounded to 10 ms). */
  delayMs: number;
}

class ByteWriter {
  private chunks: number[] = [];
  byte(b: number) { this.chunks.push(b & 255); }
  word(w: number) { this.byte(w); this.byte(w >> 8); }
  bytes(bs: ArrayLike<number>) { for (let i = 0; i < bs.length; i++) this.chunks.push(bs[i]); }
  str(s: string) { for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); }
  result() { return Uint8Array.from(this.chunks); }
}

/** LZW as GIF wants it: variable code width, LSB-first packing. */
export function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const out: number[] = [];
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let maxCode = (1 << codeSize) - 1;
  let next = eoi + 1;
  let clearFlag = false;
  let acc = 0;
  let bits = 0;
  const dict = new Map<number, number>();

  const emit = (code: number) => {
    acc |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(acc & 255);
      acc >>>= 8;
      bits -= 8;
    }
    if (next > maxCode || clearFlag) {
      if (clearFlag) {
        codeSize = minCodeSize + 1;
        maxCode = (1 << codeSize) - 1;
        clearFlag = false;
      } else {
        codeSize++;
        maxCode = codeSize === 12 ? 4096 : (1 << codeSize) - 1;
      }
    }
  };

  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    prefix = k;
    if (next < 4096) {
      dict.set(key, next++);
    } else {
      dict.clear();
      next = eoi + 1;
      clearFlag = true;
      emit(clear);
    }
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) out.push(acc & 255);
  return Uint8Array.from(out);
}

export function encodeGif(width: number, height: number, palette: ReadonlyArray<[number, number, number]>, frames: GifFrame[]): Uint8Array {
  let sizeBits = 1;
  while (1 << (sizeBits + 1) < palette.length) sizeBits++;
  const tableSize = 1 << (sizeBits + 1);
  const minCodeSize = Math.max(2, sizeBits + 1);
  const w = new ByteWriter();
  w.str('GIF89a');
  w.word(width);
  w.word(height);
  w.byte(0x80 | (7 << 4) | sizeBits);
  w.byte(0);
  w.byte(0);
  for (let i = 0; i < tableSize; i++) w.bytes(palette[i] ?? [0, 0, 0]);
  // Loop forever.
  w.bytes([0x21, 0xff, 0x0b]);
  w.str('NETSCAPE2.0');
  w.bytes([0x03, 0x01, 0x00, 0x00, 0x00]);
  for (const f of frames) {
    w.bytes([0x21, 0xf9, 0x04, 0x04]);
    w.word(Math.max(2, Math.round(f.delayMs / 10)));
    w.bytes([0x00, 0x00]);
    w.byte(0x2c);
    w.word(0);
    w.word(0);
    w.word(width);
    w.word(height);
    w.byte(0);
    w.byte(minCodeSize);
    const data = lzwEncode(f.indices, minCodeSize);
    for (let i = 0; i < data.length; i += 255) {
      const n = Math.min(255, data.length - i);
      w.byte(n);
      w.bytes(data.subarray(i, i + n));
    }
    w.byte(0);
  }
  w.byte(0x3b);
  return w.result();
}
