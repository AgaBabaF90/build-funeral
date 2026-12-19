import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import { FuneralController, type SceneKind, type SceneRequest } from '../core/controller.ts';
import { StreakTracker } from '../core/streaks.ts';
import { getTheme } from '../core/themes/priest.ts';
import { hookScript } from './hooks.ts';
import { renderScene } from './render.ts';
import { playCue } from './audio.ts';
import { AGENTS, installAgent, parseAgentPayload, readStdin } from './agent.ts';
import { showWindow } from './window.ts';
import { installPack, loadInstalledPacks, removePack } from './pack.ts';
import { listThemes } from '../core/themes/priest.ts';
import { renderShareGif } from '../core/sharegif.ts';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  matchWatched, loadConfig, loadStreaks, normalizeCommand, paths, saveConfig, saveStreaks, streakKey, type CliConfig, type WatchMatch,
} from './store.ts';

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

const HELP = `Build Funeral ${VERSION}: a tiny funeral when your build fails ${'3'} times in a row.

  funeral -- <command…>        run a command and watch it (any editor, any terminal)
  funeral install <agent>      watch an AI agent's commands: ${AGENTS.join(', ')}
  funeral agent <agent>        (used by agent hooks) read a hook payload on stdin
  funeral init <zsh|bash|fish> print a shell hook that watches build commands automatically
  funeral setup                show how to install the hook for your shell
  funeral preview [funeral|resurrection] [--window]
  funeral gif [funeral|resurrection] [--name "npm test"] [-o out.gif]
                               export a shareable GIF (both scenes by default)
  funeral theme                list themes (official packs show up here once added)
  funeral theme add <file.bfpack> | use <id> | remove <pack-id>
  funeral watch <prefix>       watch commands starting with <prefix> (hook mode)
  funeral unwatch <prefix>
  funeral list                 watched prefixes and open streaks
  funeral threshold <n>        failures before the funeral (default 3, min 1)
  funeral mute | unmute
  funeral voice <on|off>       let the priest say his line with the system voice
  funeral motion <on|off>      off = reduced motion (final frame only)
  funeral reset                clear streaks

Exit codes pass through unchanged. Ctrl-C (130) and SIGTERM (143) don't count.
Enjoying it? Buy the priest a coffee: https://ko-fi.com/agababa`;

/** Exit codes that mean "the user stopped it", not "the build failed". */
const INTERRUPTED = new Set([130, 143]);

const selfInvoke = () => [process.execPath, process.argv[1]];

async function present(scene: SceneRequest, cfg: CliConfig, display: 'terminal' | 'window' = 'terminal') {
  const forced = process.env.BUILD_FUNERAL_DISPLAY;
  if ((forced ?? display) === 'window') {
    showWindow(scene, getTheme(cfg.theme), {
      mute: cfg.mute, voice: cfg.voice, reducedMotion: cfg.reducedMotion, selfInvoke: selfInvoke(),
      open: process.env.BUILD_FUNERAL_NO_OPEN !== '1',
    });
    return;
  }
  await renderScene(scene, {
    out: process.stderr,
    theme: getTheme(cfg.theme),
    mute: cfg.mute,
    voice: cfg.voice,
    reducedMotion: cfg.reducedMotion || process.env.BUILD_FUNERAL_REDUCED_MOTION === '1',
    force: process.env.BUILD_FUNERAL_FORCE_TTY === '1',
  });
}

/** Record one outcome against persisted state; returns the scene to play, if any. */
export function recordOutcome(
  cmd: string, exitCode: number | null | undefined, cfg = loadConfig(), cwd = process.cwd(), match?: WatchMatch,
) {
  const tracker = new StreakTracker(cfg.threshold, loadStreaks());
  let scene: SceneRequest | undefined;
  const controller = new FuneralController(tracker, { show: (s) => { scene = s; } }, () => true, {
    theme: getTheme(cfg.theme),
    lastWords: () => cfg.lastWords,
  });
  let code = exitCode != null && INTERRUPTED.has(exitCode) ? undefined : exitCode;
  // `npm test | tail` exits 0 even when the tests failed: a piped success proves nothing.
  if (match?.piped && code === 0) code = undefined;
  const identity = match
    ? { key: streakKey(cwd, match.pattern), name: match.segment }
    : { key: streakKey(cwd, cmd), name: normalizeCommand(cmd) };
  controller.onTaskEnded(identity, code);
  saveStreaks(tracker.toJSON());
  return scene as SceneRequest | undefined;
}

function runWrapped(argv: string[]): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
  const useShell = argv.length === 1 && /\s/.test(argv[0]);
  const child = useShell
    ? spawn(argv[0], { stdio: 'inherit', shell: true })
    : spawn(argv[0], argv.slice(1), { stdio: 'inherit', shell: process.platform === 'win32' });
  // The child gets Ctrl-C from the terminal itself; we just wait for it.
  const ignore = () => {};
  process.on('SIGINT', ignore);
  return new Promise((resolve) => {
    child.on('error', (err) => {
      process.stderr.write(`funeral: ${err.message}\n`);
      resolve({ code: 127, signal: null });
    });
    child.on('exit', (code, signal) => {
      process.removeListener('SIGINT', ignore);
      resolve({ code, signal });
    });
  });
}

const SIGNALS: Record<string, number> = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGKILL: 9, SIGTERM: 15 };

export async function main(args: string[]): Promise<number> {
  const [cmd, ...rest] = args;
  loadInstalledPacks();
  const cfg = loadConfig();
  const themeFlag = rest.indexOf('--theme');
  if (themeFlag >= 0 && rest[themeFlag + 1]) cfg.theme = rest[themeFlag + 1];
  const save = (patch: Partial<CliConfig>, msg: string) => { saveConfig({ ...cfg, ...patch }); console.log(msg); return 0; };

  switch (cmd) {
    case undefined:
    case '-h':
    case '--help':
    case 'help':
      console.log(HELP);
      return 0;
    case '-v':
    case '--version':
      console.log(VERSION);
      return 0;
    case 'init': {
      const shell = rest[0] ?? basename(process.env.SHELL ?? 'zsh');
      process.stdout.write(hookScript(shell, [process.execPath, process.argv[1]], paths().marker));
      return 0;
    }
    case 'setup': {
      const shell = basename(process.env.SHELL ?? 'zsh');
      const rc = shell === 'fish' ? '~/.config/fish/config.fish' : shell === 'bash' ? '~/.bashrc' : '~/.zshrc';
      const line = shell === 'fish' ? 'funeral init fish | source' : `eval "$(funeral init ${shell})"`;
      console.log(`Add this line to ${rc}, then open a new terminal:\n\n  ${line}\n\nWatched prefixes: funeral list. Try it now: funeral preview`);
      return 0;
    }
    case 'hook': {
      const [codeArg, ...words] = rest;
      const line = words.join(' ');
      const match = line ? matchWatched(line, cfg.watch) : undefined;
      if (!match) return 0;
      const n = Number(codeArg);
      const scene = recordOutcome(line, Number.isInteger(n) ? n : undefined, cfg, process.cwd(), match);
      if (scene) await present(scene, cfg);
      return 0;
    }
    case 'preview': {
      const kind: SceneKind = rest.includes('resurrection') || rest.includes('res') ? 'resurrection' : 'funeral';
      const c = new FuneralController(new StreakTracker(cfg.threshold), { show: () => {} }, () => true, { theme: getTheme(cfg.theme), lastWords: () => cfg.lastWords });
      await present(c.preview(kind), cfg, rest.includes('--window') ? 'window' : 'terminal');
      return 0;
    }
    case 'gif': {
      const flag = (f: string) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : undefined; };
      const name = flag('--name') ?? 'npm run build';
      const out = resolve(flag('-o') ?? flag('--out') ?? 'build-funeral.gif');
      const theme = getTheme(cfg.theme);
      const c = new FuneralController(new StreakTracker(cfg.threshold), { show: () => {} }, () => true, { theme, lastWords: () => cfg.lastWords });
      const pick = (k: SceneKind) => ({ ...c.preview(k), taskName: name, preview: false });
      const kinds: SceneKind[] = rest.includes('funeral') ? ['funeral'] : rest.includes('resurrection') ? ['resurrection'] : ['funeral', 'resurrection'];
      writeFileSync(out, renderShareGif(theme, kinds.map(pick)));
      console.log(`Saved ${out}`);
      return 0;
    }
    case 'agent': {
      // Never break the agent: always exit 0, stay quiet unless a scene is due.
      const agent = rest[0] ?? 'claude';
      try {
        const raw = await readStdin();
        if (rest.includes('--log') || process.env.BUILD_FUNERAL_LOG === '1') {
          mkdirSync(paths().cacheDir, { recursive: true });
          appendFileSync(join(paths().cacheDir, `agent-${agent}.log`), raw.trim() + '\n');
        }
        const ev = parseAgentPayload(agent, raw);
        const match = ev ? matchWatched(ev.command, cfg.watch) : undefined;
        if (!ev || !match) return 0;
        const scene = recordOutcome(ev.command, ev.exitCode, cfg, ev.cwd ?? process.cwd(), match);
        if (!scene) return 0;
        await present(scene, cfg, 'window');
        if (agent === 'claude') {
          const theme = getTheme(cfg.theme);
          const msg = scene.kind === 'funeral'
            ? `⚰️  ${theme.captions.funeralTitle} ${scene.taskName} · ${scene.failures} consecutive failures · ${scene.lastWords}`
            : `✝️  ${theme.captions.resurrectionLine} ${scene.taskName} passed.`;
          process.stdout.write(JSON.stringify({ systemMessage: msg }) + '\n');
        }
      } catch {
        /* swallow: a joke must never break a build agent */
      }
      return 0;
    }
    case 'install': {
      if (!rest[0]) { console.error(`usage: funeral install <${AGENTS.join('|')}>`); return 2; }
      const { file, note } = installAgent(rest[0], selfInvoke());
      console.log(`Hooked ${rest[0]} → ${file}\n${note}\nTry it: funeral preview --window`);
      return 0;
    }
    case '_sfx': {
      const cue = rest[0] === 'pop' ? 'pop' : rest[0] === 'voice' ? 'voice' : 'bell';
      await new Promise((r) => setTimeout(r, Math.max(0, Number(rest[1]) || 0)));
      playCue(cue, getTheme(cfg.theme), process.stderr);
      return 0;
    }
    case 'theme':
    case 'themes': {
      const [sub, arg] = rest;
      if (sub === 'add' || sub === 'install') {
        if (!arg) { console.error('usage: funeral theme add <file.bfpack>'); return 2; }
        try {
          const pack = installPack(arg);
          console.log(`Installed ${pack.name}: ${pack.themes.map((t) => t.id).join(', ')}\nUse one: funeral theme use ${pack.themes[0].id}`);
          return 0;
        } catch (e) {
          console.error(`funeral: ${(e as Error).message}`);
          return 1;
        }
      }
      if (sub === 'use') {
        const t = listThemes().find((x) => x.id === arg);
        if (!t) { console.error(`No theme "${arg}". Installed: ${listThemes().map((x) => x.id).join(', ')}`); return 1; }
        return save({ theme: t.id }, `Now using ${t.name}. Try: funeral preview`);
      }
      if (sub === 'remove') {
        if (!arg || !removePack(arg)) { console.error(`No installed pack "${arg}".`); return 1; }
        if (!listThemes().some((t) => t.id === cfg.theme)) saveConfig({ ...cfg, theme: 'priest' });
        console.log(`Removed ${arg}.`);
        return 0;
      }
      for (const t of listThemes()) console.log(`${t.id === getTheme(cfg.theme).id ? '●' : '○'} ${t.id.padEnd(18)} ${t.name}`);
      return 0;
    }
    case 'watch':
      if (!rest.length) { console.error('usage: funeral watch <command prefix>'); return 2; }
      return save({ watch: [...new Set([...cfg.watch, rest.join(' ')])] }, `Watching: ${rest.join(' ')}`);
    case 'unwatch':
      return save({ watch: cfg.watch.filter((w) => w !== rest.join(' ')) }, `Stopped watching: ${rest.join(' ')}`);
    case 'list': {
      console.log(`Threshold ${cfg.threshold} · ${cfg.mute ? 'muted' : 'sound on'} · voice ${cfg.voice ? 'on' : 'off'}`);
      console.log(`\nWatched by the shell hook:\n  ${cfg.watch.join('\n  ')}`);
      const open = Object.entries(loadStreaks());
      console.log(open.length ? `\nOpen streaks:\n${open.map(([k, s]) => `  ${s.buried ? '⚰ ' : '  '}${s.failures}× ${k}`).join('\n')}` : '\nNo open streaks. Everything is alive.');
      return 0;
    }
    case 'threshold': {
      const n = Math.floor(Number(rest[0]));
      if (!Number.isFinite(n) || n < 1) { console.error('threshold must be a whole number ≥ 1'); return 2; }
      return save({ threshold: n }, `Funeral after ${n} consecutive failure${n === 1 ? '' : 's'}.`);
    }
    case 'mute':
      return save({ mute: true }, 'Muted. Captions still show.');
    case 'unmute':
      return save({ mute: false }, 'Sound on.');
    case 'voice':
      return save({ voice: rest[0] !== 'off' }, `Voice ${rest[0] !== 'off' ? 'on' : 'off'}.`);
    case 'motion':
      return save({ reducedMotion: rest[0] === 'off' }, `Motion ${rest[0] === 'off' ? 'reduced' : 'on'}.`);
    case 'reset':
      saveStreaks({});
      console.log('All streaks cleared.');
      return 0;
    default: {
      const argv = cmd === '--' ? rest : args;
      if (!argv.length) { console.error('usage: funeral -- <command…>'); return 2; }
      const { code, signal } = await runWrapped(argv);
      const scene = recordOutcome(argv.join(' '), signal ? undefined : code, cfg);
      if (scene) await present(scene, cfg);
      return code ?? 128 + (signal ? SIGNALS[signal] ?? 1 : 1);
    }
  }
}
