/**
 * The cutscene, as a pure function of time. Every renderer (webview canvas,
 * terminal half-blocks, PNG export) calls composeFrame() and just paints the
 * palette keys it gets back, so the joke looks the same everywhere.
 */
import type { SceneKind } from './controller.ts';
import type { Sprite, Theme } from './themes/theme.ts';

export const STAGE_W = 64;
export const STAGE_H = 36;
const GROUND = 27;
const HOLE_X0 = 24;
const HOLE_X1 = 41;
const COFFIN_X = 25;
const COFFIN_TOP_UP = 20;
const COFFIN_TOP_DOWN = 28;
const OFFICIANT_X = 9;
const TOMB_X = 45;

export interface SoundCue {
  at: number;
  sound: 'bell' | 'pop' | 'voice';
}

export interface CaptionCue {
  from: number;
  to: number;
  text: string;
}

export interface Timeline {
  durationMs: number;
  cardAt: number;
  sounds: readonly SoundCue[];
  captions: readonly CaptionCue[];
}

export function timeline(kind: SceneKind, theme: Theme): Timeline {
  if (kind === 'funeral') {
    return {
      durationMs: 4200,
      cardAt: 3000,
      sounds: [{ at: 1400, sound: 'bell' }],
      captions: [{ from: 1400, to: 2700, text: theme.captions.bellCaption }],
    };
  }
  return {
    durationMs: 2200,
    cardAt: 900,
    sounds: [
      { at: 700, sound: 'pop' },
      { at: 950, sound: 'voice' },
    ],
    captions: [{ from: 700, to: 1400, text: theme.captions.popCaption }],
  };
}

export interface Frame {
  width: number;
  height: number;
  /** Palette keys, row-major. Always opaque. */
  pixels: string[];
}

const STARS: ReadonlyArray<readonly [number, number]> = [
  [14, 2], [21, 6], [30, 3], [38, 8], [44, 2], [49, 11], [3, 12], [26, 12], [35, 15], [61, 7], [17, 17], [8, 20],
];

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const progress = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const ease = (p: number) => p * p * (3 - 2 * p);

export function composeFrame(theme: Theme, kind: SceneKind, tMs: number): Frame {
  const px: string[] = new Array(STAGE_W * STAGE_H);
  const set = (x: number, y: number, k: string) => {
    if (x >= 0 && y >= 0 && x < STAGE_W && y < STAGE_H && k !== '.') px[y * STAGE_W + x] = k;
  };
  const blit = (s: Sprite, x0: number, y0: number, maxY = STAGE_H) => {
    for (let y = 0; y < s.length; y++) {
      if (y0 + y >= maxY) break;
      const row = s[y];
      for (let x = 0; x < row.length; x++) set(Math.round(x0) + x, Math.round(y0) + y, row[x]);
    }
  };
  const sp = theme.sprites;
  const t = Math.max(0, tMs);

  // --- Sky: night, with a flash and dawn once the build comes back.
  const flash = kind === 'resurrection' && t >= 700 && t < 820;
  const dawn = kind === 'resurrection' && t >= 820;
  const bands = dawn ? theme.skyDawn : theme.skyNight;
  for (let y = 0; y < GROUND; y++) {
    const band = bands[Math.min(bands.length - 1, Math.floor((y / GROUND) * bands.length))];
    for (let x = 0; x < STAGE_W; x++) px[y * STAGE_W + x] = flash ? 'L' : band;
  }
  if (!dawn && !flash) {
    for (const [x, y] of STARS) {
      const twinkle = Math.floor(t / 400 + x) % 5 !== 0;
      if (twinkle) set(x, y, '*');
    }
    blit(sp.moon, 4, 3);
  }

  // --- Ground with an open grave (cross-section view).
  for (let y = GROUND; y < STAGE_H; y++) {
    for (let x = 0; x < STAGE_W; x++) {
      let k = y === GROUND ? 'g' : y === GROUND + 1 ? 'G' : (x * 7 + y * 3) % 5 === 0 ? 'D' : 'd';
      if (x >= HOLE_X0 && x <= HOLE_X1 && y < STAGE_H - 1) k = x === HOLE_X0 || x === HOLE_X1 ? 'D' : 'h';
      px[y * STAGE_W + x] = k;
    }
  }
  // Dirt mound beside the grave.
  for (let i = 0; i < 6; i++) {
    for (let y = GROUND - Math.min(i, 5 - i) - 1; y < GROUND; y++) set(17 + i, y, i % 2 ? 'd' : 'D');
  }

  // --- Bell post.
  for (let y = 2; y < GROUND; y++) set(60, y, 'W');
  for (let x = 51; x <= 60; x++) set(x, 2, 'W');
  const tolling = kind === 'funeral' && t >= 1400 && t < 2300 && Math.floor((t - 1400) / 130) % 2 === 0;
  blit(tolling ? sp.bellSwing : sp.bell, 52, 3);

  // --- Tombstone rises after the coffin goes down.
  if (kind === 'funeral') {
    const p = ease(progress(t, 2700, 3300));
    if (p > 0) blit(sp.tombstone, TOMB_X, lerp(GROUND, GROUND - sp.tombstone.length, p), GROUND);
  } else {
    blit(sp.tombstone, TOMB_X, GROUND - sp.tombstone.length);
  }

  // --- Coffin.
  const lidH = sp.coffinLid.length;
  if (kind === 'funeral') {
    const top = lerp(COFFIN_TOP_UP, COFFIN_TOP_DOWN, ease(progress(t, 1700, 2900)));
    blit(sp.coffinLid, COFFIN_X, top);
    blit(sp.coffinBody, COFFIN_X, top + lidH);
  } else {
    const shaking = t < 700;
    const dx = shaking ? (Math.floor(t / 50) % 2 ? 1 : -1) * (t > 150 ? 1 : 0) : 0;
    const dy = shaking && t > 400 ? -(Math.floor(t / 70) % 2) : 0;
    // Light rays out of the open coffin.
    if (t >= 700 && t < 1300) {
      const len = Math.round(lerp(2, 9, progress(t, 700, 1000)));
      const cx = COFFIN_X + 8;
      const cy = COFFIN_TOP_DOWN + lidH;
      for (let i = 1; i <= len; i++) {
        set(cx, cy - i, 'L');
        set(cx - i, cy - i, 'L');
        set(cx + i, cy - i, 'L');
        set(cx - i * 2, cy - i, 'L');
        set(cx + i * 2, cy - i, 'L');
      }
    }
    // Whatever was in there waves hello.
    if (t >= 750) {
      const ry = lerp(COFFIN_TOP_DOWN + lidH, COFFIN_TOP_DOWN - 3, ease(progress(t, 750, 1000)));
      const wave = t > 1000 && Math.floor(t / 180) % 2 === 0 ? 1 : 0;
      blit(sp.riser, COFFIN_X + 6 + wave, ry);
    }
    blit(sp.coffinBody, COFFIN_X + dx, COFFIN_TOP_DOWN + lidH + dy);
    if (t < 700) {
      blit(sp.coffinLid, COFFIN_X + dx, COFFIN_TOP_DOWN + dy * 2);
    } else {
      const p = progress(t, 700, 1250);
      const arc = Math.sin(p * Math.PI) * 6;
      blit(sp.coffinLid, COFFIN_X + p * 46, COFFIN_TOP_DOWN - p * 40 - arc);
    }
  }

  // --- Officiant.
  const feetTop = GROUND - sp.officiantStand.length;
  if (kind === 'funeral') {
    const walking = t < 1300;
    const x = walking ? lerp(-11, OFFICIANT_X, progress(t, 0, 1300)) : OFFICIANT_X;
    const bob = walking && Math.floor(t / 160) % 2 === 0;
    const s = walking ? (bob ? sp.officiantWalkA : sp.officiantWalkB) : sp.officiantStand;
    blit(s, x, feetTop + (walking && bob ? -1 : 0));
  } else {
    const startled = t >= 700 && t < 950;
    const talking = t >= 950;
    blit(talking ? sp.officiantTalk : sp.officiantStand, OFFICIANT_X + (startled ? -2 : 0), feetTop - (startled ? 2 : 0));
  }

  return { width: STAGE_W, height: STAGE_H, pixels: px };
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
