// Renders key frames of both scenes to PNG (docs + visual checks). Run: npm run frames
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { composeFrame, hexToRgb, STAGE_W, STAGE_H } from '../src/core/scene.ts';
import { priestTheme } from '../src/core/themes/priest.ts';

const SCALE = 8;
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };

function png(pixels: string[]): Buffer {
  const w = STAGE_W * SCALE, h = STAGE_H * SCALE;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = hexToRgb(priestTheme.palette[pixels[Math.floor(y / SCALE) * STAGE_W + Math.floor(x / SCALE)]] ?? '#ff00ff');
      const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const out = process.argv[2] ?? 'docs/frames';
mkdirSync(out, { recursive: true });
const shots: Array<['funeral' | 'resurrection', number]> = [
  ['funeral', 600], ['funeral', 1500], ['funeral', 2400], ['funeral', 4200],
  ['resurrection', 400], ['resurrection', 760], ['resurrection', 1000], ['resurrection', 2200],
];
for (const [kind, t] of shots) {
  const f = composeFrame(priestTheme, kind, t);
  const missing = f.pixels.findIndex((k) => !priestTheme.palette[k]);
  if (missing >= 0) throw new Error(`${kind}@${t}: unknown palette key "${f.pixels[missing]}" at ${missing}`);
  writeFileSync(`${out}/${kind}-${t}.png`, png(f.pixels));
}
console.log(`wrote ${shots.length} frames to ${out}`);
