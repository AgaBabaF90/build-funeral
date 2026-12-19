/**
 * Reads AI coding agents' post-command hook payloads.
 *
 * Verified: Claude Code (PostToolUse = success, PostToolUseFailure carries
 * "Exit code N" in `error`). Experimental: Codex, Gemini CLI, Cursor, Copilot,
 * Windsurf, Cline: their exit-code fields aren't documented, so we only count
 * what is explicit and treat everything else as unknown (no effect on streaks).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export interface AgentEvent {
  command: string;
  exitCode: number | undefined;
  cwd?: string;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);

const CODE_KEYS = ['exit_code', 'exitCode', 'exit_status', 'exitStatus', 'returncode', 'returnCode', 'status_code'];

function explicitCode(...sources: Array<Json | undefined>): number | undefined {
  for (const s of sources) {
    if (!s) continue;
    for (const k of CODE_KEYS) {
      const v = s[k];
      if (typeof v === 'number' && Number.isInteger(v)) return v;
      if (typeof v === 'string' && /^-?\d+$/.test(v)) return Number(v);
    }
  }
  return undefined;
}

function codeInText(...texts: Array<string | undefined>): number | undefined {
  for (const t of texts) {
    const m = t && /(?:^|\n)\s*(?:Exit code|exit code|Exit status|exited with code)[:\s]+(-?\d+)/.exec(t);
    if (m) return Number(m[1]);
  }
  return undefined;
}

export function parseAgentPayload(agent: string, raw: string): AgentEvent | undefined {
  let p: Json;
  try {
    p = obj(JSON.parse(raw)) ?? {};
  } catch {
    return undefined;
  }
  const event = str(p.hook_event_name) ?? str(p.hookEventName) ?? str(p.event) ?? '';
  const toolInput = obj(p.tool_input) ?? obj(p.toolInput) ?? obj(p.toolArgs) ?? obj(p.input);
  const toolArgs = typeof p.toolArgs === 'string' ? (() => { try { return obj(JSON.parse(p.toolArgs as string)); } catch { return undefined; } })() : undefined;
  const response = obj(p.tool_response) ?? obj(p.toolResponse) ?? obj(p.toolResult) ?? obj(p.result) ?? obj(p.output);
  const command = str(toolInput?.command) ?? str(toolArgs?.command) ?? str(toolInput?.cmd) ?? str(p.command) ?? str(p.command_line);
  if (!command) return undefined;
  const cwd = str(p.cwd) ?? str(toolInput?.cwd) ?? str(p.working_directory);
  const errorText = str(p.error) ?? str(response?.error) ?? str(obj(p.error)?.message);
  const interrupted = p.is_interrupt === true || response?.interrupted === true;
  if (interrupted) return { command, exitCode: undefined, cwd };

  const explicit = explicitCode(p, response);
  if (explicit !== undefined) return { command, exitCode: explicit, cwd };

  const fromText = codeInText(errorText, str(response?.llmContent), str(response?.textResultForLlm), str(response?.output));
  const failureEvent = /failure|error|failed/i.test(event);
  if (failureEvent) return { command, exitCode: fromText ?? 1, cwd };
  if (fromText !== undefined) return { command, exitCode: fromText, cwd };
  if (errorText) return { command, exitCode: 1, cwd };

  // Only agents that document "this event means success" may count a success.
  const successEvent = /^posttooluse$/i.test(event) && (agent === 'claude' || agent === 'copilot');
  return { command, exitCode: successEvent ? 0 : undefined, cwd };
}

export function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve('');
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (data += c));
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
  });
}

/* ------------------------------------------------------------------ install */

export const AGENTS = ['claude', 'codex', 'gemini', 'cursor', 'copilot', 'windsurf'] as const;

function mergeJsonFile(file: string, mutate: (j: Json) => void): string {
  let j: Json = {};
  if (existsSync(file)) {
    const text = readFileSync(file, 'utf8');
    try {
      j = obj(JSON.parse(text)) ?? {};
    } catch {
      throw new Error(`${file} is not plain JSON, so it was left alone. Add the hook by hand (see README).`);
    }
    copyFileSync(file, `${file}.bak-build-funeral`);
  }
  mutate(j);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(j, null, 2) + '\n');
  return file;
}

/** Appends our hook to an event's list unless an identical one is there. */
function addHook(list: unknown, entry: Json): unknown[] {
  const arr = Array.isArray(list) ? list : [];
  const key = JSON.stringify(entry);
  return arr.some((e) => JSON.stringify(e) === key) ? arr : [...arr, entry];
}

export function installAgent(agent: string, invoke: string[]): { file: string; note: string } {
  const q = (s: string) => (/^[\w./-]+$/.test(s) ? s : `"${s.replace(/(["\\$`])/g, '\\$1')}"`);
  const cmd = (name: string) => [...invoke.map(q), 'agent', name].join(' ');
  const home = homedir();
  switch (agent) {
    case 'claude': {
      const file = mergeJsonFile(join(home, '.claude', 'settings.json'), (j) => {
        const hooks = obj(j.hooks) ?? {};
        const h = { matcher: 'Bash', hooks: [{ type: 'command', command: cmd('claude'), timeout: 10 }] };
        hooks.PostToolUse = addHook(hooks.PostToolUse, h);
        hooks.PostToolUseFailure = addHook(hooks.PostToolUseFailure, h);
        j.hooks = hooks;
      });
      return { file, note: 'Easier: install the Claude Code plugin instead (see README). Restart Claude Code to load hooks.' };
    }
    case 'codex': {
      const file = mergeJsonFile(join(process.env.CODEX_HOME ?? join(home, '.codex'), 'hooks.json'), (j) => {
        const hooks = obj(j.hooks) ?? {};
        hooks.PostToolUse = addHook(hooks.PostToolUse, { matcher: 'Bash', hooks: [{ type: 'command', command: cmd('codex') }] });
        j.hooks = hooks;
      });
      return { file, note: 'Experimental. In Codex, run /hooks and trust the new hook.' };
    }
    case 'gemini': {
      const file = mergeJsonFile(join(home, '.gemini', 'settings.json'), (j) => {
        const hooks = obj(j.hooks) ?? {};
        hooks.AfterTool = addHook(hooks.AfterTool, { matcher: 'run_shell_command', hooks: [{ type: 'command', command: cmd('gemini') }] });
        j.hooks = hooks;
      });
      return { file, note: 'Experimental.' };
    }
    case 'cursor': {
      const file = mergeJsonFile(join(home, '.cursor', 'hooks.json'), (j) => {
        j.version ??= 1;
        const hooks = obj(j.hooks) ?? {};
        hooks.afterShellExecution = addHook(hooks.afterShellExecution, { command: cmd('cursor') });
        j.hooks = hooks;
      });
      return { file, note: 'Experimental. The Build Funeral VS Code extension also works in Cursor.' };
    }
    case 'copilot': {
      const file = mergeJsonFile(join(home, '.copilot', 'hooks', 'build-funeral.json'), (j) => {
        j.version ??= 1;
        const hooks = obj(j.hooks) ?? {};
        const h = { type: 'command', matcher: 'bash', bash: cmd('copilot') };
        hooks.postToolUse = addHook(hooks.postToolUse, h);
        hooks.postToolUseFailure = addHook(hooks.postToolUseFailure, h);
        j.hooks = hooks;
      });
      return { file, note: 'Experimental (Copilot CLI).' };
    }
    case 'windsurf': {
      const file = mergeJsonFile(join(home, '.codeium', 'windsurf', 'hooks.json'), (j) => {
        const hooks = obj(j.hooks) ?? {};
        hooks.post_run_command = addHook(hooks.post_run_command, { command: cmd('windsurf') });
        j.hooks = hooks;
      });
      return { file, note: 'Experimental. Check the path against Windsurf’s hooks docs.' };
    }
    default:
      throw new Error(`Unknown agent "${agent}". Supported: ${AGENTS.join(', ')}`);
  }
}
