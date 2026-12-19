/**
 * Renders a scene, card included, to an animated GIF you can drop in Slack,
 * Discord or an issue. Same choreography as every other renderer.
 */
import { failureLine, type SceneRequest } from './controller.ts';
import { GLYPH_H, GLYPH_W, glyph, textWidth } from './font.ts';
import { encodeGif, type GifFrame } from './gif.ts';
import { composeFrame, hexToRgb, STAGE_H, STAGE_W, timeline } from './scene.ts';
import type { Theme } from './themes/theme.ts';

const SCALE = 6;
const PAD = 8;
const TEXT_H = 124;
const STEP_MS = 80;
const EXTRA = { __bg: '#07060f', __card: '#13111f', __ink: '#f5f1e6', __gold: '#e8c547', __muted: '#9a98b8' };

export function renderShareGif(theme: Theme, scenes: SceneRequest[], holdMs = 2200): Uint8Array {
  const colors = { ...theme.palette, ...EXTRA };
  const keys = Object.keys(colors);
  const index = new Map(keys.map((k, i) => [k, i] as const));
  const palette = keys.map((k) => hexToRgb(colors[k as keyof typeof colors]));
  const W = STAGE_W * SCALE;
  const H = STAGE_H * SCALE + TEXT_H;
  const frames: GifFrame[] = [];

  for (const scene of scenes) {
    const tl = timeline(scene.kind, theme);
    for (let t = 0; t <= tl.durationMs; t += STEP_MS) {
      const buf = new Uint8Array(W * H).fill(index.get('__bg')!);
      const f = composeFrame(theme, scene.kind, t);
      for (let y = 0; y < STAGE_H * SCALE; y++) {
        const row = Math.floor(y / SCALE) * STAGE_W;
        for (let x = 0; x < W; x++) buf[y * W + x] = index.get(f.pixels[row + Math.floor(x / SCALE)])!;
      }
      const caption = tl.captions.find((c) => t >= c.from && t < c.to)?.text;
      if (t >= tl.cardAt) drawCard(buf, W, STAGE_H * SCALE, scene, theme, index);
      else if (caption) drawLines(buf, W, STAGE_H * SCALE + 46, [[caption.replace(/[[\]]/g, '').trim(), 2, '__muted']], index);
      const last = t + STEP_MS > tl.durationMs;
      frames.push({ indices: buf, delayMs: last ? holdMs : STEP_MS });
    }
  }
  return encodeGif(W, H, palette, frames);
}

type Line = [text: string, scale: number, color: string];

function fit(text: string, scale: number, maxW: number): Line[0] {
  const maxChars = Math.floor((maxW + scale) / ((GLYPH_W + 1) * scale));
  return text.length > maxChars ? text.slice(0, Math.max(1, maxChars - 1)) + '.' : text;
}

/** 3x when it fits, else 2x (then truncated by fit()). */
function bigScale(text: string, maxW: number): number {
  return textWidth(text) * 3 <= maxW ? 3 : 2;
}

function drawCard(buf: Uint8Array, W: number, top: number, scene: SceneRequest, theme: Theme, index: Map<string, number>) {
  const card = index.get('__card')!;
  for (let y = top + 8; y < top + TEXT_H - 6; y++) for (let x = PAD; x < W - PAD; x++) buf[y * W + x] = card;
  const name = scene.taskName.toUpperCase();
  const maxW = W - PAD * 3;
  const nameScale = bigScale(name, maxW);
  const lines: Line[] = scene.kind === 'funeral'
    ? [
      [theme.captions.funeralTitle, 2, '__gold'],
      [fit(name, nameScale, maxW), nameScale, '__ink'],
      [fit(failureLine(scene.failures), 2, maxW), 2, '__ink'],
      [fit(scene.lastWords, 2, maxW), 2, '__muted'],
    ]
    : [
      [fit(theme.captions.resurrectionLine, bigScale(theme.captions.resurrectionLine, maxW), maxW), bigScale(theme.captions.resurrectionLine, maxW), '__gold'],
      [fit(`${scene.taskName} passed`, 2, maxW), 2, '__ink'],
    ];
  drawLines(buf, W, top + 18, lines, index);
}

function drawLines(buf: Uint8Array, W: number, top: number, lines: Line[], index: Map<string, number>) {
  let y = top;
  for (const [text, s, color] of lines) {
    const c = index.get(color)!;
    let x = Math.floor((W - textWidth(text) * s) / 2);
    for (const ch of text) {
      const g = glyph(ch);
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let gx = 0; gx < GLYPH_W; gx++) {
          if (g[gy][gx] !== '1') continue;
          for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
            const px = x + gx * s + dx;
            const py = y + gy * s + dy;
            if (px >= 0 && px < W && py >= 0) buf[py * W + px] = c;
          }
        }
      }
      x += (GLYPH_W + 1) * s;
    }
    y += GLYPH_H * s + 7;
  }
}
