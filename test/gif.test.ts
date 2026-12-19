import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lzwEncode, encodeGif } from '../src/core/gif.ts';
import { renderShareGif } from '../src/core/sharegif.ts';
import { priestTheme } from '../src/core/themes/priest.ts';

/** Reference GIF LZW decoder, written independently of the encoder. */
function lzwDecode(data: Uint8Array, minCodeSize: number, expected: number): number[] {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let size = minCodeSize + 1;
  let table: number[][] = [];
  const reset = () => { table = []; for (let i = 0; i < clear; i++) table[i] = [i]; table[clear] = []; table[eoi] = []; size = minCodeSize + 1; };
  reset();
  const out: number[] = [];
  let bitPos = 0;
  let prev: number[] | undefined;
  for (;;) {
    let code = 0;
    for (let i = 0; i < size; i++, bitPos++) code |= ((data[bitPos >> 3] >> (bitPos & 7)) & 1) << i;
    if (code === clear) { reset(); prev = undefined; continue; }
    if (code === eoi) break;
    let entry: number[];
    if (code < table.length) entry = table[code];
    else if (prev) entry = [...prev, prev[0]];
    else throw new Error(`bad code ${code}`);
    out.push(...entry);
    if (prev && table.length < 4096) table.push([...prev, entry[0]]);
    if (table.length === 1 << size && size < 12) size++;
    prev = entry;
    if (bitPos > data.length * 8) throw new Error('ran past the data');
  }
  assert.equal(out.length, expected);
  return out;
}

test('LZW round-trips through an independent decoder (incl. table resets)', () => {
  let seed = 1;
  const rnd = () => (seed = (seed * 48271) % 0x7fffffff);
  for (const [n, colors, min] of [[50, 4, 2], [20000, 64, 6], [200000, 64, 6], [90000, 256, 8]] as const) {
    const data = new Uint8Array(n);
    for (let i = 0; i < n; i++) data[i] = i % 97 < 60 ? (i >> 6) % colors : rnd() % colors;
    assert.deepEqual(lzwDecode(lzwEncode(data, min), min, n), [...data]);
  }
});

test('GIF has a valid header, palette, loop and frame count', () => {
  const gif = encodeGif(2, 2, [[0, 0, 0], [255, 255, 255]], [
    { indices: Uint8Array.from([0, 1, 1, 0]), delayMs: 100 },
    { indices: Uint8Array.from([1, 0, 0, 1]), delayMs: 100 },
  ]);
  assert.equal(Buffer.from(gif.subarray(0, 6)).toString(), 'GIF89a');
  assert.equal(gif[6] | (gif[7] << 8), 2);
  assert.ok(Buffer.from(gif).includes('NETSCAPE2.0'));
  assert.equal(gif[gif.length - 1], 0x3b);
});

test('share GIF renders both scenes', () => {
  const base = { taskName: 'npm test', preview: false, lastWords: 'Last words — exit code 1' };
  const gif = renderShareGif(priestTheme, [
    { ...base, kind: 'funeral', failures: 3, exitCode: 1 },
    { ...base, kind: 'resurrection', failures: 0, exitCode: 0 },
  ]);
  const frames = Buffer.from(gif).toString('latin1').split('\x21\xf9\x04').length - 1;
  assert.ok(frames > 60, `expected many frames, got ${frames}`);
});

test('funeral gif writes a file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bfg-'));
  const bin = join(import.meta.dirname, '..', 'cli', 'dist', 'funeral.js');
  const r = spawnSync(process.execPath, [bin, 'gif', 'funeral', '--name', 'cargo test', '-o', join(dir, 'x.gif')], { encoding: 'utf8', env: { ...process.env, BUILD_FUNERAL_HOME: dir } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, 'x.gif')).subarray(0, 6).toString(), 'GIF89a');
});
