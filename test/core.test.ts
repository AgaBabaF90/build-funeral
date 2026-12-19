import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StreakTracker } from '../src/core/streaks.ts';
import { FuneralController, type SceneRequest } from '../src/core/controller.ts';
import { priestTheme } from '../src/core/themes/priest.ts';
import { composeFrame, timeline, STAGE_W, STAGE_H } from '../src/core/scene.ts';

function setup(threshold = 3, watched: (k: string) => boolean = () => true) {
  const shown: SceneRequest[] = [];
  const tracker = new StreakTracker(threshold);
  const c = new FuneralController(tracker, { show: (s) => shown.push(s) }, watched, { theme: priestTheme });
  const build = { key: 'file:///a|shell|build', name: 'npm run build' };
  return { c, tracker, shown, build };
}

test('fail → fail → success is silent and resets the streak', () => {
  const { c, tracker, shown, build } = setup();
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 0);
  assert.equal(shown.length, 0);
  assert.equal(tracker.get(build.key).failures, 0);
});

test('funeral on exactly the third failure, with the real name and exit code', () => {
  const { c, shown, build } = setup();
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 1);
  assert.equal(shown.length, 0);
  c.onTaskEnded(build, 2);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].kind, 'funeral');
  assert.equal(shown[0].taskName, 'npm run build');
  assert.equal(shown[0].failures, 3);
  assert.equal(shown[0].lastWords, 'Last words — exit code 2');
  assert.equal(shown[0].preview, false);
});

test('no duplicate funeral while the streak keeps failing, but failures keep counting', () => {
  const { c, tracker, shown, build } = setup();
  for (let i = 0; i < 6; i++) c.onTaskEnded(build, 1);
  assert.equal(shown.filter((s) => s.kind === 'funeral').length, 1);
  assert.equal(tracker.get(build.key).failures, 6);
});

test('resurrection only after a funeral, exactly once', () => {
  const { c, shown, build } = setup();
  for (let i = 0; i < 4; i++) c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 0);
  c.onTaskEnded(build, 0);
  assert.deepEqual(shown.map((s) => s.kind), ['funeral', 'resurrection']);
});

test('success clears the streak so a new streak needs the full threshold again', () => {
  const { c, shown, build } = setup();
  for (let i = 0; i < 3; i++) c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 0);
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 1);
  assert.equal(shown.length, 2);
  c.onTaskEnded(build, 1);
  assert.deepEqual(shown.map((s) => s.kind), ['funeral', 'resurrection', 'funeral']);
});

test('another task succeeding does not affect the dead one', () => {
  const { c, tracker, shown, build } = setup();
  const other = { key: 'file:///a|shell|lint', name: 'lint' };
  for (let i = 0; i < 3; i++) c.onTaskEnded(build, 1);
  c.onTaskEnded(other, 0);
  assert.deepEqual(shown.map((s) => s.kind), ['funeral']);
  assert.equal(tracker.get(build.key).buried, true);
});

test('same task name in two workspace folders counts separately', () => {
  const { c, shown } = setup();
  const a = { key: 'file:///a|shell|build', name: 'build' };
  const b = { key: 'file:///b|shell|build', name: 'build' };
  c.onTaskEnded(a, 1);
  c.onTaskEnded(b, 1);
  c.onTaskEnded(a, 1);
  c.onTaskEnded(b, 1);
  assert.equal(shown.length, 0);
  c.onTaskEnded(a, 1);
  assert.equal(shown.length, 1);
  c.onTaskEnded(b, 0);
  assert.equal(shown.length, 1, 'b was never buried, so no resurrection');
});

test('undefined or null exit codes leave the streak alone', () => {
  const { c, tracker, shown, build } = setup();
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, undefined);
  c.onTaskEnded(build, null);
  assert.equal(tracker.get(build.key).failures, 2);
  c.onTaskEnded(build, 1);
  assert.equal(shown.length, 1);
  c.onTaskEnded(build, undefined);
  assert.equal(tracker.get(build.key).buried, true, 'unknown does not resurrect');
});

test('previews never touch the counters', () => {
  const { c, tracker, shown, build } = setup();
  c.onTaskEnded(build, 1);
  const before = JSON.stringify(tracker.toJSON());
  c.preview('funeral');
  c.preview('resurrection');
  assert.equal(JSON.stringify(tracker.toJSON()), before);
  assert.deepEqual(shown.map((s) => [s.kind, s.preview]), [['funeral', true], ['resurrection', true]]);
  c.onTaskEnded(build, 1);
  c.onTaskEnded(build, 1);
  assert.equal(shown.filter((s) => !s.preview).length, 1);
});

test('unwatched tasks are ignored entirely', () => {
  const { c, tracker, shown, build } = setup(3, () => false);
  for (let i = 0; i < 5; i++) c.onTaskEnded(build, 1);
  assert.equal(shown.length, 0);
  assert.equal(tracker.get(build.key).failures, 0);
});

test('threshold is configurable with a minimum of one', () => {
  const t = new StreakTracker(0);
  assert.equal(t.threshold, 1);
  assert.equal(t.record('k', 1).outcome, 'funeral');
  t.threshold = -5;
  assert.equal(t.threshold, 1);
  assert.equal(new StreakTracker(NaN).threshold, 3);
});

test('reset clears streaks, optionally filtered', () => {
  const t = new StreakTracker(3);
  t.record('a|x', 1);
  t.record('b|x', 1);
  t.reset((k) => k.startsWith('a|'));
  assert.equal(t.get('a|x').failures, 0);
  assert.equal(t.get('b|x').failures, 1);
  t.reset();
  assert.equal(t.hasActiveStreaks(), false);
});

test('state round-trips through JSON (terminal frontend persists it)', () => {
  const t = new StreakTracker(3);
  for (let i = 0; i < 3; i++) t.record('k', 1);
  const restored = new StreakTracker(3, JSON.parse(JSON.stringify(t.toJSON())));
  assert.equal(restored.record('k', 0).outcome, 'resurrection');
});

test('fictional last words are obviously quoted fiction', () => {
  const shown: SceneRequest[] = [];
  const c = new FuneralController(new StreakTracker(1), { show: (s) => shown.push(s) }, () => true, {
    theme: priestTheme,
    lastWords: () => 'fictional',
    random: () => 0,
  });
  c.onTaskEnded({ key: 'k', name: 'b' }, 1);
  assert.equal(shown[0].lastWords, 'Last words — “works on my machine”');
});

test('every frame of both scenes uses only palette colors', () => {
  for (const kind of ['funeral', 'resurrection'] as const) {
    const { durationMs } = timeline(kind, priestTheme);
    for (let t = 0; t <= durationMs; t += 50) {
      const f = composeFrame(priestTheme, kind, t);
      assert.equal(f.pixels.length, STAGE_W * STAGE_H);
      for (const k of f.pixels) assert.ok(priestTheme.palette[k], `${kind}@${t} has unknown key ${k}`);
    }
  }
});
