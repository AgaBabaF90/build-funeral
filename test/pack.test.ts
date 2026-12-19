import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPack, signPack } from '../src/cli/pack.ts';
import { priestTheme } from '../src/core/themes/priest.ts';
import { validateTheme } from '../src/core/themes/validate.ts';

const keys = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { priv: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, pub: publicKey.export({ type: 'spki', format: 'pem' }) as string };
};
const theme = (id: string) => ({ ...JSON.parse(JSON.stringify(priestTheme)), id, name: `Test ${id}` });
const BIN = join(import.meta.dirname, '..', 'cli', 'dist', 'funeral.js');
const run = (dir: string, args: string[]) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env: { ...process.env, BUILD_FUNERAL_HOME: dir, NO_COLOR: '1' } });

test('a correctly signed pack loads and its themes validate', () => {
  const k = keys();
  const pack = readPack(signPack({ id: 'p', name: 'P', version: '1', themes: [theme('alpha')] }, k.priv), k.pub);
  assert.equal(pack.themes[0].id, 'alpha');
});

test('tampered packs are rejected', () => {
  const k = keys();
  const file = JSON.parse(signPack({ id: 'p', name: 'P', version: '1', themes: [theme('alpha')] }, k.priv));
  file.payload = file.payload.replace('Test alpha', 'Free alpha');
  assert.throws(() => readPack(JSON.stringify(file), k.pub), /not an official/);
});

test('packs signed by anyone else are rejected by the official key', () => {
  const k = keys();
  assert.throws(() => readPack(signPack({ id: 'p', name: 'P', version: '1', themes: [theme('alpha')] }, k.priv)), /not an official/);
  assert.throws(() => readPack('{"hello":1}'), /not a Build Funeral theme pack/);
});

test('theme validation rejects bad data', () => {
  assert.throws(() => validateTheme({ ...theme('x'), id: 'Bad Id!' }), /id/);
  const t = theme('x');
  t.sprites.moon = ['?????'];
  assert.throws(() => validateTheme(t), /unknown color/);
  assert.throws(() => validateTheme({ ...theme('x'), palette: { a: 'red' } }), /palette/);
});

test('CLI refuses a home-made pack', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bfp-'));
  const f = join(dir, 'fake.bfpack');
  writeFileSync(f, signPack({ id: 'fake', name: 'Fake', version: '1', themes: [theme('fake')] }, keys().priv));
  const r = run(dir, ['theme', 'add', f]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not an official Build Funeral pack/);
  assert.match(run(dir, ['theme']).stdout, /● priest/);
});

const official = join(homedir(), 'BuildFuneral-Private', 'dist', 'grim-reaper-pack.bfpack');
test('official Grim Reaper pack installs and plays (maintainer machine only)', { skip: !existsSync(official) && 'no private pack here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'bfo-'));
  writeFileSync(join(dir, 'config.json'), '{"mute":true}');
  assert.equal(run(dir, ['theme', 'add', official]).status, 0);
  assert.match(run(dir, ['theme']).stdout, /reaper-intern/);
  assert.equal(run(dir, ['theme', 'use', 'reaper']).status, 0);
  const r = run(dir, ['preview', 'resurrection']);
  assert.match(r.stderr, /Fine\. Keep your build\./);
  assert.equal(run(dir, ['gif', '--theme', 'reaper-neon', '-o', join(dir, 'n.gif')]).status, 0);
  assert.equal(readFileSync(join(dir, 'n.gif')).subarray(0, 3).toString(), 'GIF');
  assert.equal(run(dir, ['theme', 'remove', 'grim-reaper-pack']).status, 0);
  assert.match(run(dir, ['theme']).stdout, /● priest/);
});
