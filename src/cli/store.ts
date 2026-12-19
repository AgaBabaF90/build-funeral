import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { StreakState } from '../core/streaks.ts';

export interface CliConfig {
  threshold: number;
  mute: boolean;
  voice: boolean;
  reducedMotion: boolean;
  lastWords: 'exitCode' | 'fictional';
  theme: string;
  /** Command prefixes the shell hook watches. `funeral -- cmd` is always watched. */
  watch: string[];
}

export const DEFAULT_WATCH = [
  'npm run build', 'npm test', 'npm run test', 'pnpm build', 'pnpm test', 'yarn build', 'yarn test', 'bun run build', 'bun test',
  'make', 'cargo build', 'cargo test', 'go build', 'go test', 'tsc', 'npx tsc', 'pytest', 'mvn', 'gradle', './gradlew',
  'pnpm run build', 'pnpm run test', 'yarn run build', 'yarn run test', 'npm run lint', 'npm run typecheck',
  'npx vitest', 'npx jest', 'npx next build', 'npx vite build', 'npx playwright test',
  'python -m pytest', 'python3 -m pytest', 'uv run pytest', 'poetry run pytest', 'dotnet build', 'dotnet test', 'swift build', 'xcodebuild', 'cmake --build', 'mix test', 'zig build',
];

export const DEFAULT_CONFIG: CliConfig = {
  threshold: 3, mute: false, voice: false, reducedMotion: false, lastWords: 'exitCode', theme: 'priest', watch: DEFAULT_WATCH,
};

export function paths() {
  const override = process.env.BUILD_FUNERAL_HOME;
  const home = homedir();
  const config = override ?? (process.platform === 'win32'
    ? join(process.env.APPDATA ?? join(home, 'AppData', 'Roaming'), 'build-funeral')
    : join(process.env.XDG_CONFIG_HOME ?? join(home, '.config'), 'build-funeral'));
  const state = override ?? (process.platform === 'win32'
    ? join(process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'build-funeral')
    : join(process.env.XDG_STATE_HOME ?? join(home, '.local', 'state'), 'build-funeral'));
  return {
    configFile: join(config, 'config.json'),
    stateFile: join(state, 'state.json'),
    /** Exists while any streak is open; lets the shell hook skip Node on ordinary successes. */
    marker: join(state, 'active'),
    cacheDir: state,
  };
}

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

function writeJsonAtomic(file: string, value: unknown) {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  renameSync(tmp, file);
}

export function loadConfig(): CliConfig {
  const raw = readJson<Partial<CliConfig>>(paths().configFile) ?? {};
  return { ...DEFAULT_CONFIG, ...raw, watch: Array.isArray(raw.watch) ? raw.watch : DEFAULT_WATCH };
}

export function saveConfig(cfg: CliConfig) {
  writeJsonAtomic(paths().configFile, cfg);
}

export function loadStreaks(): Record<string, StreakState> {
  return readJson<{ streaks?: Record<string, StreakState> }>(paths().stateFile)?.streaks ?? {};
}

export function saveStreaks(streaks: Record<string, StreakState>) {
  const p = paths();
  writeJsonAtomic(p.stateFile, { version: 1, streaks });
  if (Object.keys(streaks).length > 0) writeFileSync(p.marker, '');
  else if (existsSync(p.marker)) rmSync(p.marker);
}

/** Normalize a shell command line for matching and as part of the streak key. */
export function normalizeCommand(cmd: string): string {
  let s = cmd.trim().replace(/\s+/g, ' ');
  // Drop leading env assignments and `time`, so `CI=1 npm test` is still `npm test`.
  for (;;) {
    const m = /^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*)|time|command|noglob)\s+/.exec(s);
    if (!m) break;
    s = s.slice(m[0].length);
  }
  return s;
}

export interface WatchMatch {
  /** The watched prefix that matched; it is the streak's identity, so small arg changes don't split streaks. */
  pattern: string;
  /** The matching command segment, for display. */
  segment: string;
  /** True when the segment's output was piped onward: the shell then reports the pipe's last exit code. */
  piped: boolean;
}

/**
 * Find the watched build/test command inside a shell line, the way AI agents
 * write them: `cd app && CI=1 npm run build 2>&1 | tail -20`.
 */
export function matchWatched(cmd: string, patterns: readonly string[]): WatchMatch | undefined {
  const normalized = patterns.map(normalizeCommand).filter((p) => p.length > 0).sort((a, b) => b.length - a.length);
  for (const chain of cmd.split(/&&|\|\||;|\n/)) {
    const stages = chain.split(/(?<!\|)\|(?!\|)/);
    for (let i = 0; i < stages.length; i++) {
      const seg = normalizeCommand(stages[i].replace(/\s\d?>&\d|\s\d?>>?\s*\S+|\s<\s*\S+/g, ' '));
      const hit = normalized.find((q) => seg === q || seg.startsWith(q + ' '));
      if (hit) return { pattern: hit, segment: seg, piped: i < stages.length - 1 };
    }
  }
  return undefined;
}

export function isWatchedCommand(cmd: string, patterns: readonly string[]): boolean {
  return matchWatched(cmd, patterns) !== undefined;
}

export function streakKey(cwd: string, cmd: string): string {
  return `${cwd}|${normalizeCommand(cmd)}`;
}
