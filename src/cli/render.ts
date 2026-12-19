/**
 * Terminal renderer: paints the shared scene with half-block characters
 * (two pixels per cell) on stderr, so piped stdout is never touched.
 */
import { composeFrame, hexToRgb, STAGE_H, STAGE_W, timeline } from '../core/scene.ts';
import { failureLine, type SceneRequest } from '../core/controller.ts';
import type { Theme } from '../core/themes/theme.ts';
import { playCue } from './audio.ts';

export interface RenderOptions {
  out: NodeJS.WriteStream;
  theme: Theme;
  mute: boolean;
  voice: boolean;
  reducedMotion: boolean;
  /** Paint even when out is not a TTY (tests, recordings). */
  force?: boolean;
}

const ESC = '\x1b[';
const FPS = 15;

/** Strip control characters, so a task name can never inject escape codes. */
export function plain(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
}

type ColorMode = 'truecolor' | '256' | 'none';

export function colorMode(out: NodeJS.WriteStream, env = process.env, force = false): ColorMode {
  if ('NO_COLOR' in env || env.TERM === 'dumb') return 'none';
  if (!out.isTTY && !force) return 'none';
  const ct = (env.COLORTERM ?? '').toLowerCase();
  const tp = env.TERM_PROGRAM ?? '';
  if (ct === 'truecolor' || ct === '24bit' || /iTerm|WezTerm|vscode|ghostty|Hyper|WarpTerminal|kitty|zed/i.test(tp) || env.WT_SESSION) return 'truecolor';
  return '256';
}

function rgbTo256([r, g, b]: [number, number, number]): number {
  if (r === g && g === b) return r < 8 ? 16 : r > 248 ? 231 : Math.round(((r - 8) / 247) * 24) + 232;
  const q = (v: number) => Math.round((v / 255) * 5);
  return 16 + 36 * q(r) + 6 * q(g) + q(b);
}

function sgr(mode: ColorMode, layer: 38 | 48, hex: string): string {
  const rgb = hexToRgb(hex);
  return mode === 'truecolor' ? `${ESC}${layer};2;${rgb[0]};${rgb[1]};${rgb[2]}m` : `${ESC}${layer};5;${rgbTo256(rgb)}m`;
}

export function frameToAnsi(theme: Theme, pixels: string[], mode: ColorMode, indent = '  '): string[] {
  const lines: string[] = [];
  for (let y = 0; y < STAGE_H; y += 2) {
    let line = indent;
    let lastFg = '';
    let lastBg = '';
    for (let x = 0; x < STAGE_W; x++) {
      const top = theme.palette[pixels[y * STAGE_W + x]];
      const bottom = theme.palette[pixels[(y + 1) * STAGE_W + x]] ?? top;
      if (top !== lastFg) { line += sgr(mode, 38, top); lastFg = top; }
      if (bottom !== lastBg) { line += sgr(mode, 48, bottom); lastBg = bottom; }
      line += '▀';
    }
    lines.push(line + `${ESC}0m`);
  }
  return lines;
}

export function cardLines(scene: SceneRequest, theme: Theme, maxWidth: number): string[] {
  const name = plain(scene.taskName);
  const rows = scene.kind === 'funeral'
    ? [`${theme.captions.funeralTitle}  ${name}`, failureLine(scene.failures), plain(scene.lastWords)]
    : [theme.captions.resurrectionLine, `${name} passed`];
  const inner = Math.min(Math.max(...rows.map((r) => r.length)) + 4, Math.max(20, maxWidth - 6));
  const fit = (r: string) => (r.length > inner - 4 ? r.slice(0, inner - 5) + '…' : r).padEnd(inner - 4);
  return [
    `  ╭${'─'.repeat(inner)}╮`,
    ...rows.map((r, i) => `  │  ${i === 0 ? `${ESC}1m${fit(r)}${ESC}22m` : fit(r)}  │`),
    `  ╰${'─'.repeat(inner)}╯`,
  ];
}

function plainCard(scene: SceneRequest, theme: Theme): string {
  const name = plain(scene.taskName);
  return scene.kind === 'funeral'
    ? `\n  ⚰  ${theme.captions.funeralTitle} ${name}\n     ${failureLine(scene.failures)}\n     ${plain(scene.lastWords)}\n\n`
    : `\n  ✝  ${theme.captions.resurrectionLine}\n     ${name} passed\n\n`;
}

export async function renderScene(scene: SceneRequest, o: RenderOptions): Promise<void> {
  const { out, theme } = o;
  const mode = colorMode(out, process.env, o.force);
  const tl = timeline(scene.kind, theme);
  const cols = out.columns ?? 80;

  const sounds = tl.sounds.filter((c) => (c.sound === 'voice' ? o.voice && !o.mute : !o.mute));
  const timers = sounds.map((c) => setTimeout(() => playCue(c.sound, theme, out), o.reducedMotion || mode === 'none' ? 0 : c.at));

  if (mode === 'none' || cols < STAGE_W + 4) {
    out.write(plainCard(scene, theme));
    if (!o.mute && mode === 'none') out.write('\x07');
    await new Promise((r) => setTimeout(r, sounds.length ? 300 : 0));
    timers.forEach(clearTimeout);
    return;
  }

  const height = STAGE_H / 2 + 1; // frame + caption line
  const paint = (t: number, first: boolean) => {
    const frame = composeFrame(theme, scene.kind, t);
    const caption = tl.captions.find((c) => t >= c.from && t < c.to)?.text ?? '';
    const lines = frameToAnsi(theme, frame.pixels, mode);
    lines.push(`  ${ESC}2m${caption.padEnd(STAGE_W)}${ESC}0m`);
    out.write((first ? '' : `${ESC}${height}A\r`) + lines.map((l) => `${l}${ESC}K`).join('\n') + '\n');
  };

  const restore = () => out.write(`${ESC}?25h${ESC}0m`);
  const onSig = () => { restore(); process.exit(130); };
  process.once('SIGINT', onSig);
  out.write('\n' + `${ESC}?25l`);

  try {
    if (o.reducedMotion) {
      paint(tl.durationMs, true);
    } else {
      const start = Date.now();
      paint(0, true);
      await new Promise<void>((resolve) => {
        const iv = setInterval(() => {
          const t = Date.now() - start;
          paint(Math.min(t, tl.durationMs), false);
          if (t >= tl.durationMs) { clearInterval(iv); resolve(); }
        }, 1000 / FPS);
      });
    }
    out.write(cardLines(scene, theme, cols).join('\n') + '\n');
    if (scene.kind === 'funeral' && !scene.preview) out.write(`  ${ESC}2mshare it: funeral gif --name "${plain(scene.taskName).replace(/"/g, '')}"${ESC}0m\n`);
    out.write('\n');
  } finally {
    restore();
    process.removeListener('SIGINT', onSig);
  }
}
