// Runs inside a real VS Code (Extension Development Host). No mocha: throws on failure.
const vscode = require('vscode');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(50); }
  throw new Error('timed out waiting');
}
function runTask(task) {
  return new Promise(async (resolve) => {
    const sub = vscode.tasks.onDidEndTaskProcess((e) => {
      if (e.execution.task.name === task.name) { sub.dispose(); setTimeout(() => resolve(e.exitCode), 100); }
    });
    await vscode.tasks.executeTask(task);
  });
}

exports.run = async function () {
  const log = [];
  const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
  const mode = (m) => fs.writeFileSync(path.join(root, 'build-mode.txt'), m + '\n');
  const ext = vscode.extensions.getExtension('build-funeral.build-funeral');
  const api = await ext.activate();
  await vscode.workspace.getConfiguration('buildFuneral').update('mute', false, vscode.ConfigurationTarget.Global);

  const doc = await vscode.workspace.openTextDocument(path.join(root, 'build.js'));
  await vscode.window.showTextDocument(doc);

  const tasks = await vscode.tasks.fetchTasks();
  const demo = tasks.find((t) => t.name === 'Demo Build');
  const passes = tasks.find((t) => t.name === 'Always Passes');
  assert.ok(demo && passes, 'demo tasks found');
  await api.setWatched([api.taskKey(demo)]);

  mode('fail');
  assert.equal(await runTask(demo), 1);
  assert.equal(await runTask(demo), 1);
  assert.equal(api.scenes.length, 0, 'silent before threshold');
  await runTask(demo);
  assert.equal(api.scenes.length, 1);
  assert.equal(api.scenes[0].kind, 'funeral');
  assert.equal(api.scenes[0].taskName, 'Demo Build');
  assert.equal(api.scenes[0].lastWords, 'Last words — exit code 1');
  const report = await until(() => api.reports[0]);
  await until(() => api.cues.includes('bell'), 4000);
  log.push(`funeral played, native bell fired, reduced=${report.reduced}`);
  assert.ok(api.panelVisible(), 'panel visible');

  const active = vscode.window.tabGroups.activeTabGroup.activeTab;
  assert.ok(active.input instanceof vscode.TabInputText, 'focus stayed on the text editor tab');
  assert.equal(active.input.uri.fsPath, doc.uri.fsPath);
  assert.equal(vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.uri.fsPath, doc.uri.fsPath);
  log.push('editor focus preserved');

  await runTask(demo);
  assert.equal(api.scenes.length, 1, 'no duplicate funeral on failure four');
  await runTask(passes);
  assert.equal(api.scenes.length, 1, 'other task success has no effect');

  const before = JSON.stringify(api.controller.tracker.toJSON());
  await vscode.commands.executeCommand('buildFuneral.toggleMute');
  assert.equal(vscode.workspace.getConfiguration('buildFuneral').get('mute'), true);
  await vscode.commands.executeCommand('buildFuneral.previewFuneral');
  await until(() => api.reports[1]);
  const cuesBefore = api.cues.length;
  await sleep(2000);
  assert.equal(api.cues.length, cuesBefore, 'muted: no sound cues fired');
  assert.equal(JSON.stringify(api.controller.tracker.toJSON()), before, 'preview left counters alone');
  await vscode.commands.executeCommand('buildFuneral.toggleMute');
  assert.equal(vscode.workspace.getConfiguration('buildFuneral').get('mute'), false);
  log.push('mute toggles, persists, and reaches the webview');

  mode('pass');
  assert.equal(await runTask(demo), 0);
  assert.deepEqual(api.scenes.map((s) => s.kind + (s.preview ? '*' : '')), ['funeral', 'funeral*', 'resurrection']);
  await until(() => api.reports[2]);
  assert.equal(api.reports[2].kind, 'resurrection');
  await until(() => api.cues.includes('pop'), 3000);
  log.push('resurrection played');

  await runTask(demo);
  assert.equal(api.scenes.length, 3, 'no second resurrection');
  mode('fail');
  await sleep(1500); // let the last scene play out for anyone watching
  console.log('BUILD FUNERAL E2E OK\n  ' + log.join('\n  '));
};
