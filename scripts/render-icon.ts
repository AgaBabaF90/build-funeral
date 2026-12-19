import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { hexToRgb } from '../src/core/scene.ts';
import { priestTheme as t } from '../src/core/themes/priest.ts';
// 16x16 icon: night sky, tombstone, grass. Scaled to 128.
const N = 16, S = 8; const px: string[] = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px.push(y >= 13 ? (y === 13 ? 'g' : 'd') : y < 5 ? '2' : '3');
const stone = t.sprites.tombstone; const ox = 4, oy = 13 - stone.length;
stone.forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') px[(oy + y) * N + ox + x] = k; }));
[[2, 2], [12, 1], [13, 5]].forEach(([x, y]) => (px[y * N + x] = '*'));
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (ty: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const W = N * S; const raw = Buffer.alloc((W * 3 + 1) * W);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const [r, g, b] = hexToRgb(t.palette[px[Math.floor(y / S) * N + Math.floor(x / S)]]); const o = y * (W * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(W, 4); ih[8] = 8; ih[9] = 2;
writeFileSync('media/icon.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
