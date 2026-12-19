/**
 * Official theme packs: a JSON payload signed with the publisher's Ed25519
 * key. Only packs that verify against OFFICIAL_KEY load, so packs can't be
 * edited or home-made. (The code is open source; this protects the official
 * packs, it isn't DRM.)
 */
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { registerTheme } from '../core/themes/priest.ts';
import type { Theme } from '../core/themes/theme.ts';
import { validateTheme } from '../core/themes/validate.ts';
import { paths } from './store.ts';

export const OFFICIAL_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAaYhFkvGX4G2KkX7uANjNq8CfgvnQhGOkg+QoxkoRdyw=
-----END PUBLIC KEY-----`;

const FORMAT = 'build-funeral-pack';

export interface Pack {
  id: string;
  name: string;
  version: string;
  themes: Theme[];
}

interface PackFile {
  format: string;
  version: number;
  payload: string;
  signature: string;
}

export function signPack(pack: { id: string; name: string; version: string; themes: unknown[] }, privateKeyPem: string): string {
  const payload = JSON.stringify(pack);
  const signature = sign(null, Buffer.from(payload), createPrivateKey(privateKeyPem)).toString('base64');
  return JSON.stringify({ format: FORMAT, version: 1, payload, signature } satisfies PackFile) + '\n';
}

export function readPack(text: string, publicKeyPem = OFFICIAL_KEY): Pack {
  let file: PackFile;
  try {
    file = JSON.parse(text) as PackFile;
  } catch {
    throw new Error('not a Build Funeral theme pack');
  }
  if (file?.format !== FORMAT || file.version !== 1 || typeof file.payload !== 'string' || typeof file.signature !== 'string') {
    throw new Error('not a Build Funeral theme pack');
  }
  const ok = verify(null, Buffer.from(file.payload), createPublicKey(publicKeyPem), Buffer.from(file.signature, 'base64'));
  if (!ok) throw new Error('this pack is not an official Build Funeral pack (signature check failed)');
  const p = JSON.parse(file.payload) as Partial<Pack>;
  if (typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.themes) || p.themes.length === 0) {
    throw new Error('pack is empty or malformed');
  }
  return { id: p.id, name: p.name, version: String(p.version ?? '1'), themes: p.themes.map(validateTheme) };
}

export function themesDir(): string {
  return join(paths().configFile, '..', 'themes');
}

/** Verifies, then copies the pack into the shared themes folder (used by the CLI, the plugin and VS Code). */
export function installPack(file: string): Pack {
  const pack = readPack(readFileSync(file, 'utf8'));
  mkdirSync(themesDir(), { recursive: true });
  copyFileSync(file, join(themesDir(), `${pack.id}.bfpack`));
  pack.themes.forEach(registerTheme);
  return pack;
}

export function removePack(id: string): boolean {
  const f = join(themesDir(), `${basename(id)}.bfpack`);
  if (!existsSync(f)) return false;
  rmSync(f);
  return true;
}

/** Load every installed pack; broken or unofficial files are skipped, never fatal. */
export function loadInstalledPacks(): Pack[] {
  const dir = themesDir();
  if (!existsSync(dir)) return [];
  const packs: Pack[] = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.bfpack')) continue;
    try {
      const pack = readPack(readFileSync(join(dir, f), 'utf8'));
      pack.themes.forEach(registerTheme);
      packs.push(pack);
    } catch {
      /* skip */
    }
  }
  return packs;
}
