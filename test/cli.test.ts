import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matchWatched, normalizeCommand, DEFAULT_WATCH } from '../src/cli/store.ts';
import { parseAgentPayload } from '../src/cli/agent.ts';
import { hookScript } from '../src/cli/hooks.ts';
import { plain } from '../src/cli/render.ts';

const BIN = join(import.meta.dirname, '..', 'cli', 'dist', 'funeral.js');

function home(cfg: object = { mute: true }) {
  const dir = mkdtempSync(join(tmpdir(), 'bf-'));
  writeFileSync(join(dir, 'config.json'), JSON.stringify(cfg));
  return dir;
}
function run(dir: string, args: string[], input?: string) {
  return spawnSync(process.execPath, [BIN, ...args], {
    input, encoding: 'utf8', cwd: dir,
    env: { ...process.env, BUILD_FUNERAL_HOME: dir, BUILD_FUNERAL_NO_OPEN: '1', NO_COLOR: '1' },
  });
}

test('matches build commands the way AI agents write them', () => {
  const m = matchWatched('cd web && CI=1 npm run build 2>&1 | tail -20', DEFAULT_WATCH)!;
  assert.equal(m.pattern, 'npm run build');
  assert.equal(m.segment, 'npm run build');
  assert.equal(m.piped, true);
  assert.equal(matchWatched('npx vitest run src/a.test.ts', DEFAULT_WATCH)?.pattern, 'npx vitest');
  assert.equal(matchWatched('ls -la', DEFAULT_WATCH), undefined);
  assert.equal(matchWatched('makefile-lint', DEFAULT_WATCH), undefined, 'prefix must end at a word boundary');
  assert.equal(matchWatched('make test > out.log', DEFAULT_WATCH)?.piped, false);
  assert.equal(normalizeCommand('  time  FOO="a b"   cargo   test '), 'cargo test');
});

test('Claude Code payloads: failure has an exit code, PostToolUse means success', () => {
  const fail = parseAgentPayload('claude', JSON.stringify({
    hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', cwd: '/p',
    tool_input: { command: 'npm test' }, error: 'Exit code 2\nError: nope', is_interrupt: false,
  }));
  assert.deepEqual(fail, { command: 'npm test', exitCode: 2, cwd: '/p' });
  const ok = parseAgentPayload('claude', JSON.stringify({
    hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_response: { stdout: 'ok', interrupted: false },
  }));
  assert.equal(ok?.exitCode, 0);
  const interrupted = parseAgentPayload('claude', JSON.stringify({
    hook_event_name: 'PostToolUseFailure', tool_input: { command: 'npm test' }, error: 'Exit code 130', is_interrupt: true,
  }));
  assert.equal(interrupted?.exitCode, undefined);
});

test('undocumented agents never invent a success', () => {
  const codex = parseAgentPayload('codex', JSON.stringify({ hook_event_name: 'PostToolUse', tool_input: { command: 'npm test' }, tool_response: {} }));
  assert.equal(codex?.exitCode, undefined);
  const explicit = parseAgentPayload('cursor', JSON.stringify({ command: 'npm test', exit_code: 1 }));
  assert.equal(explicit?.exitCode, 1);
  const gemini = parseAgentPayload('gemini', JSON.stringify({ hook_event_name: 'AfterTool', tool_input: { command: 'make' }, tool_response: { llmContent: 'Exit Code: 0', error: 'boom' } }));
  assert.equal(gemini?.exitCode, 1);
  assert.equal(parseAgentPayload('codex', 'not json'), undefined);
});

test('control characters are stripped from names shown in the terminal', () => {
  assert.equal(plain('npm\x1b[31m run\x07 build'), 'npm[31m run build');
});

test('wrapper: passes exit codes through and holds one funeral on failure three', () => {
  const dir = home();
  const fail = ['--', process.execPath, '-e', 'process.exit(3)'];
  assert.equal(run(dir, fail).status, 3);
  assert.equal(run(dir, fail).status, 3);
  const third = run(dir, fail);
  assert.equal(third.status, 3);
  assert.match(third.stderr, /RIP .*-e process\.exit\(3\)/);
  assert.match(third.stderr, /3 consecutive failures/);
  assert.match(third.stderr, /exit code 3/);
  assert.doesNotMatch(run(dir, fail).stderr, /RIP/, 'no second funeral for the same streak');
  const pass = run(dir, ['--', process.execPath, '-e', 'process.exit(3 - 3)']);
  assert.equal(pass.status, 0);
  assert.doesNotMatch(pass.stderr, /alive/, 'a different command is a different streak');
});

test('wrapper: resurrection when the same command passes again', () => {
  const dir = home();
  const flag = join(dir, 'mode');
  writeFileSync(flag, 'fail');
  const cmd = ['--', process.execPath, '-e', `process.exit(require('fs').readFileSync(${JSON.stringify(flag)},'utf8')==='fail'?1:0)`];
  for (let i = 0; i < 3; i++) run(dir, cmd);
  writeFileSync(flag, 'pass');
  const res = run(dir, cmd);
  assert.equal(res.status, 0);
  assert.match(res.stderr, /Oh shit, it’s alive\./);
  assert.equal(existsSync(join(dir, 'active')), false, 'marker removed once nothing is open');
});

test('Claude Code hook end to end: three failures → window page + systemMessage, then resurrection', () => {
  const dir = home();
  const payload = (event: string, extra: object) => JSON.stringify({
    hook_event_name: event, tool_name: 'Bash', cwd: dir, tool_input: { command: 'cd app && npm run build' }, ...extra,
  });
  for (let i = 0; i < 2; i++) {
    const r = run(dir, ['agent', 'claude'], payload('PostToolUseFailure', { error: 'Exit code 1\nbad' }));
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
  const third = run(dir, ['agent', 'claude'], payload('PostToolUseFailure', { error: 'Exit code 1\nbad' }));
  assert.equal(third.status, 0);
  assert.match(JSON.parse(third.stdout).systemMessage, /RIP npm run build · 3 consecutive failures/);
  const page = readFileSync(join(dir, 'stage-funeral.html'), 'utf8');
  assert.match(page, /"taskName":"npm run build"/);
  // Unrelated successes don't matter; a piped "success" proves nothing.
  run(dir, ['agent', 'claude'], payload('PostToolUse', { tool_input: { command: 'ls' } }));
  const piped = run(dir, ['agent', 'claude'], payload('PostToolUse', { tool_input: { command: 'npm run build | tail -5' } }));
  assert.equal(piped.stdout, '');
  const alive = run(dir, ['agent', 'claude'], payload('PostToolUse', { tool_response: { stdout: 'built' } }));
  assert.match(JSON.parse(alive.stdout).systemMessage, /it’s alive/);
  assert.ok(existsSync(join(dir, 'stage-resurrection.html')));
});

test('agent hook never fails, even on garbage', () => {
  const dir = home();
  const r = run(dir, ['agent', 'claude'], '{{{');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});

test('window page treats the task name as data, not markup', () => {
  const dir = home({ mute: true, threshold: 1 });
  const evil = 'npm run build --x=</script><img/src=x/onerror=alert(1)>';
  run(dir, ['agent', 'claude'], JSON.stringify({ hook_event_name: 'PostToolUseFailure', tool_input: { command: evil }, error: 'Exit code 1' }));
  const page = readFileSync(join(dir, 'stage-funeral.html'), 'utf8');
  const data = /<script type="application\/json" id="scene-data">(.*?)<\/script>/s.exec(page)![1];
  assert.doesNotMatch(data, /</, 'no raw < inside the embedded JSON');
  assert.equal(JSON.parse(data).scene.taskName, evil);
});

test('shell hooks parse in zsh and bash', () => {
  for (const shell of ['zsh', 'bash']) {
    const script = hookScript(shell, ['/usr/bin/node', "/path with 'quote'/funeral.js"], '/tmp/x/active');
    const f = join(mkdtempSync(join(tmpdir(), 'bfh-')), `hook.${shell}`);
    writeFileSync(f, script);
    execFileSync(`/bin/${shell}`, ['-n', f]);
  }
});

test('shell hook end to end in zsh: watched failures trigger the funeral', () => {
  const dir = home({ mute: true, watch: ['false-build'] });
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin', 'false-build'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const hook = hookScript('zsh', [process.execPath, BIN], join(dir, 'active'));
  const script = `${hook}\nfor i in 1 2 3; do __bf_preexec "false-build --prod"; false-build; __bf_precmd; done`;
  const r = spawnSync('/bin/zsh', ['-f', '-c', script], {
    encoding: 'utf8', cwd: dir, env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, BUILD_FUNERAL_HOME: dir, NO_COLOR: '1' },
  });
  assert.match(r.stderr, /RIP false-build --prod/);
  assert.equal((r.stderr.match(/RIP/g) ?? []).length, 1);
});
