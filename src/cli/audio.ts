import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { synthBell, synthPop, toWav } from '../core/sound.ts';
import type { Theme } from '../core/themes/theme.ts';
import { paths } from './store.ts';

function which(cmd: string): string | undefined {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    const p = join(dir, cmd);
    if (dir && existsSync(p)) return p;
  }
  return undefined;
}

function wavFile(name: 'bell' | 'pop'): string {
  const file = join(paths().cacheDir, `${name}-v1.wav`);
  if (!existsSync(file)) {
    mkdirSync(paths().cacheDir, { recursive: true });
    writeFileSync(file, toWav(name === 'bell' ? synthBell() : synthPop()));
  }
  return file;
}

function fire(cmd: string, args: string[]) {
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

function playWav(file: string): boolean {
  if (process.platform === 'darwin') return fire('afplay', [file]);
  if (process.platform === 'win32') {
    return fire('powershell', ['-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`]);
  }
  for (const player of ['paplay', 'pw-play', 'aplay']) {
    const p = which(player);
    if (p) return fire(p, player === 'aplay' ? ['-q', file] : [file]);
  }
  return false;
}

function speak(text: string): boolean {
  const t = text.replace(/[’‘]/g, "'");
  if (process.platform === 'darwin') return fire('say', [t]);
  if (process.platform === 'win32') {
    return fire('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak('${t.replace(/'/g, "''")}')`]);
  }
  for (const tts of ['espeak-ng', 'espeak', 'spd-say']) {
    const p = which(tts);
    if (p) return fire(p, [t]);
  }
  return false;
}

/** Plays a cue; falls back to the terminal bell when no player exists. */
export function playCue(cue: 'bell' | 'pop' | 'voice', theme: Theme, out: NodeJS.WriteStream) {
  try {
    const ok = cue === 'voice' ? speak(theme.captions.resurrectionLine) : playWav(wavFile(cue));
    if (!ok && cue === 'bell') out.write('\x07');
  } catch {
    if (cue === 'bell') out.write('\x07');
  }
}
