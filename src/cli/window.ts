/**
 * Pops the cutscene up in its own small window, for places with no terminal
 * to draw in: AI-agent hooks (Claude Code, Codex, Cursor…), GUI editors, CI-less
 * desktops. The page is self-contained (inline JS/CSS, no network) and the
 * sound is played natively, because browsers block audio in unprompted tabs.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { SceneRequest } from '../core/controller.ts';
import { timeline } from '../core/scene.ts';
import type { Theme } from '../core/themes/theme.ts';
import { paths } from './store.ts';

declare const __STAGE_JS__: string;
declare const __STAGE_CSS__: string;

/** Escape for embedding inside an inline <script>. */
const scriptSafe = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

export function stageHtml(scene: SceneRequest, theme: Theme, reducedMotion: boolean): string {
  const data = JSON.stringify({
    type: 'play', scene, theme: theme.id, themeData: theme, mute: true, voice: false, reducedMotion: reducedMotion ? 'on' : 'auto',
  }).replace(/</g, '\\u003c');
  const title = scene.kind === 'funeral' ? 'Build Funeral — RIP' : 'Build Funeral — it’s alive';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${__STAGE_CSS__}</style></head>
<body>
<button id="dismiss" type="button" title="Close (Esc)">close ✕</button>
<canvas id="stage" role="img" aria-label="Pixel-art funeral scene"></canvas>
<div id="caption" class="caption" aria-live="polite"></div>
<section id="card" class="card" aria-live="polite">
  <div id="title" class="title"></div><div id="name" class="name"></div>
  <div id="line1" class="line"></div><div id="line2" class="line"></div>
  <div id="preview" class="preview" hidden>PREVIEW</div>
</section>
<script type="application/json" id="scene-data">${data}</script>
<script>${scriptSafe(__STAGE_JS__)}</script>
</body></html>`;
}

const APP_BROWSERS: Record<string, string[]> = {
  darwin: ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium', 'Arc'],
  linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'],
};

function detached(cmd: string, args: string[]) {
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
}

function onPath(cmd: string) {
  return (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':').some((d) => d && existsSync(join(d, cmd)));
}

/** Opens a chromeless app window when a Chromium browser exists, else the default browser. */
export function openWindow(file: string) {
  const url = pathToFileURL(file).href;
  const size = '--window-size=900,780';
  if (process.platform === 'darwin') {
    const app = APP_BROWSERS.darwin.find((a) => existsSync(`/Applications/${a}.app`));
    if (app) detached('open', ['-na', app, '--args', `--app=${url}`, size]);
    else detached('open', [file]);
  } else if (process.platform === 'win32') {
    detached('cmd', ['/c', 'start', '""', `"${file}"`]);
  } else {
    const bin = APP_BROWSERS.linux.find(onPath);
    if (bin) detached(bin, [`--app=${url}`, size]);
    else detached('xdg-open', [file]);
  }
}

/** Write the page and pop it up; schedule native sound cues in a detached helper. */
export function showWindow(
  scene: SceneRequest, theme: Theme, o: { mute: boolean; voice: boolean; reducedMotion: boolean; selfInvoke: string[]; open?: boolean },
): string {
  mkdirSync(paths().cacheDir, { recursive: true });
  const file = join(paths().cacheDir, `stage-${scene.kind}.html`);
  writeFileSync(file, stageHtml(scene, theme, o.reducedMotion));
  if (o.open !== false) openWindow(file);
  if (!o.mute) {
    // The window takes a moment to appear; nudge the cues later to stay in sync.
    const lag = 700;
    for (const cue of timeline(scene.kind, theme).sounds) {
      if (cue.sound === 'voice' && !o.voice) continue;
      detached(o.selfInvoke[0], [...o.selfInvoke.slice(1), '_sfx', cue.sound, String(o.reducedMotion ? lag : cue.at + lag)]);
    }
  }
  return file;
}
