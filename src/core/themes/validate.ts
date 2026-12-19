/**
 * Strict shape check for themes that arrive as data (theme packs, webview
 * messages). Anything unexpected is rejected rather than half-loaded.
 */
import type { Theme, ThemeSprites } from './theme.ts';

const SPRITES: (keyof ThemeSprites)[] = [
  'officiantWalkA', 'officiantWalkB', 'officiantStand', 'officiantTalk',
  'coffinBody', 'coffinLid', 'riser', 'bell', 'bellSwing', 'tombstone', 'moon',
];
const HEX = /^#[0-9a-fA-F]{6}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;

function fail(msg: string): never {
  throw new Error(`invalid theme: ${msg}`);
}

const shortText = (v: unknown, what: string, max = 80): string =>
  typeof v === 'string' && v.length > 0 && v.length <= max && !/[\u0000-\u001f]/.test(v) ? v : fail(what);

export function validateTheme(raw: unknown): Theme {
  const t = raw as Partial<Theme> | null;
  if (!t || typeof t !== 'object') fail('not an object');
  const id = typeof t.id === 'string' && ID.test(t.id) ? t.id : fail('id');
  const palette = t.palette && typeof t.palette === 'object' ? t.palette : fail('palette');
  const keys = Object.keys(palette);
  if (keys.length === 0 || keys.length > 64) fail('palette size');
  for (const k of keys) if (k.length !== 1 || k === '.' || !HEX.test((palette as Record<string, string>)[k])) fail(`palette entry ${k}`);
  const sky = (v: unknown, what: string) => {
    if (!Array.isArray(v) || v.length < 1 || v.length > 27 || v.some((k) => !keys.includes(k))) fail(what);
    return v as string[];
  };
  const spritesIn = (t.sprites ?? fail("sprites")) as unknown as Record<string, unknown>;
  const sprites = {} as Record<keyof ThemeSprites, string[]>;
  for (const name of SPRITES) {
    const s = spritesIn[name];
    if (!Array.isArray(s) || s.length < 1 || s.length > 24) fail(`sprite ${name}`);
    for (const row of s) {
      if (typeof row !== 'string' || row.length < 1 || row.length > 24) fail(`sprite ${name} row`);
      for (const ch of row) if (ch !== '.' && !keys.includes(ch)) fail(`sprite ${name} uses unknown color ${ch}`);
    }
    sprites[name] = [...s];
  }
  const c = (t.captions ?? fail('captions')) as unknown as Record<string, unknown>;
  const fictional = Array.isArray(c.fictionalLastWords) && c.fictionalLastWords.length <= 50
    ? c.fictionalLastWords.map((w) => shortText(w, 'fictional last words'))
    : fail('fictionalLastWords');
  return {
    id,
    name: shortText(t.name, 'name', 60),
    free: t.free === true,
    palette: { ...(palette as Record<string, string>) },
    skyNight: sky(t.skyNight, 'skyNight'),
    skyDawn: sky(t.skyDawn, 'skyDawn'),
    sprites,
    captions: {
      funeralTitle: shortText(c.funeralTitle, 'funeralTitle', 12),
      resurrectionLine: shortText(c.resurrectionLine, 'resurrectionLine', 40),
      bellCaption: shortText(c.bellCaption, 'bellCaption', 40),
      popCaption: shortText(c.popCaption, 'popCaption', 40),
      fictionalLastWords: fictional,
    },
  };
}
