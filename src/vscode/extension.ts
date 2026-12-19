import * as vscode from 'vscode';
import { FuneralController, type LastWordsMode, type SceneRequest } from '../core/controller.ts';
import { StreakTracker } from '../core/streaks.ts';
import { getTheme, listThemes } from '../core/themes/priest.ts';
import { installPack, loadInstalledPacks } from '../cli/pack.ts';
import { DEFAULT_WATCH, matchWatched } from '../cli/store.ts';
import { FuneralPanel, type PlayReport } from './panel.ts';

const WATCHED = 'buildFuneral.watchedTasks';
const WELCOMED = 'buildFuneral.welcomed';

/** Stable identity: workspace folder + task source + task name. */
export function taskKey(task: vscode.Task): string {
  const scope = task.scope;
  const folder = typeof scope === 'object' && scope && 'uri' in scope ? scope.uri.toString()
    : scope === vscode.TaskScope.Global ? 'global' : 'workspace';
  return `${folder}|${task.source}|${task.name}`;
}

function folderLabel(task: vscode.Task): string {
  const scope = task.scope;
  return typeof scope === 'object' && scope && 'name' in scope ? scope.name : scope === vscode.TaskScope.Global ? 'User' : 'Workspace';
}

const config = () => vscode.workspace.getConfiguration('buildFuneral');

export interface BuildFuneralApi {
  controller: FuneralController;
  taskKey: typeof taskKey;
  getWatched(): string[];
  setWatched(keys: string[]): Thenable<void>;
  readonly scenes: SceneRequest[];
  readonly reports: PlayReport[];
  readonly cues: string[];
  panelVisible(): boolean;
}

export function activate(context: vscode.ExtensionContext): BuildFuneralApi {
  const getWatched = () => context.workspaceState.get<string[]>(WATCHED, []);
  const setWatched = (keys: string[]) => context.workspaceState.update(WATCHED, [...new Set(keys)]);
  const scenes: SceneRequest[] = [];
  loadInstalledPacks();

  const panel = new FuneralPanel(context.extensionUri, () => ({
    theme: config().get<string>('theme', 'priest'),
    mute: config().get<boolean>('mute', false),
    voice: config().get<boolean>('voice', false),
    reducedMotion: resolveReducedMotion(),
  }));
  context.subscriptions.push(panel);

  const tracker = new StreakTracker(config().get<number>('threshold', 3));
  const controller = new FuneralController(
    tracker,
    { show: (s) => { scenes.push(s); panel.show(s); } },
    (key) => key.startsWith('terminal|') || getWatched().includes(key),
    {
      theme: getTheme(config().get<string>('theme')),
      lastWords: () => config().get<LastWordsMode>('lastWords', 'exitCode'),
    },
  );

  let lastTaskEnd = 0;
  context.subscriptions.push(
    vscode.tasks.onDidEndTaskProcess((e) => {
      lastTaskEnd = Date.now();
      const task = e.execution.task;
      controller.onTaskEnded({ key: taskKey(task), name: task.name }, e.exitCode);
    }),
  );

  // Commands typed into the integrated terminal, including the ones AI agents
  // (Copilot agent mode, Cursor, Cline, Claude Code in a VS Code terminal…) run there.
  const onShellEnd = (vscode.window as { onDidEndTerminalShellExecution?: typeof vscode.window.onDidEndTerminalShellExecution })
    .onDidEndTerminalShellExecution;
  if (onShellEnd) {
    context.subscriptions.push(
      onShellEnd((e) => {
        if (!config().get<boolean>('watchTerminalCommands', true)) return;
        if (Date.now() - lastTaskEnd < 1500) return; // that was a task's own terminal: already counted
        const line = e.execution.commandLine.value;
        const match = matchWatched(line, config().get<string[]>('terminalCommands', DEFAULT_WATCH));
        if (!match) return;
        const cwd = e.execution.cwd?.toString() ?? e.shellIntegration.cwd?.toString() ?? 'unknown';
        const code = match.piped && e.exitCode === 0 ? undefined : e.exitCode;
        controller.onTaskEnded({ key: `terminal|${cwd}|${match.pattern}`, name: match.segment }, code);
      }),
    );
  }

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('buildFuneral.threshold')) tracker.threshold = config().get<number>('threshold', 3);
    }),

    vscode.commands.registerCommand('buildFuneral.chooseTasks', async () => {
      const tasks = await vscode.tasks.fetchTasks();
      if (!tasks.length) {
        vscode.window.showInformationMessage('Build Funeral: no tasks found in this workspace. Add one to .vscode/tasks.json first.');
        return;
      }
      const watched = new Set(getWatched());
      const seen = new Set<string>();
      const items = tasks.flatMap((task) => {
        const key = taskKey(task);
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ label: task.name, description: `${folderLabel(task)} · ${task.source}`, picked: watched.has(key), key }];
      });
      const picked = await vscode.window.showQuickPick(items, {
        canPickMany: true,
        title: 'Build Funeral: which tasks deserve a funeral?',
        placeHolder: 'Pick one or more tasks to watch in this workspace',
      });
      if (!picked) return;
      await setWatched(picked.map((p) => p.key));
      vscode.window.setStatusBarMessage(`Build Funeral: watching ${picked.length} task${picked.length === 1 ? '' : 's'}`, 3000);
    }),

    vscode.commands.registerCommand('buildFuneral.previewFuneral', () => controller.preview('funeral')),
    vscode.commands.registerCommand('buildFuneral.previewResurrection', () => controller.preview('resurrection')),

    vscode.commands.registerCommand('buildFuneral.toggleMute', async () => {
      const next = !config().get<boolean>('mute', false);
      await config().update('mute', next, vscode.ConfigurationTarget.Global);
      vscode.window.setStatusBarMessage(next ? 'Build Funeral: muted (captions still show)' : 'Build Funeral: sound on', 3000);
    }),

    vscode.commands.registerCommand('buildFuneral.chooseTheme', async () => {
      loadInstalledPacks();
      const current = config().get<string>('theme', 'priest');
      const items = listThemes().map((t) => ({ label: t.name, description: t.id === current ? 'current' : t.id, id: t.id }));
      items.push({ label: '$(add) Install a theme pack…', description: '.bfpack file', id: '__install' });
      const pick = await vscode.window.showQuickPick(items, { title: 'Build Funeral: choose a theme' });
      if (!pick) return;
      if (pick.id === '__install') return vscode.commands.executeCommand('buildFuneral.installThemePack');
      await config().update('theme', pick.id, vscode.ConfigurationTarget.Global);
      controller.preview('funeral');
    }),

    vscode.commands.registerCommand('buildFuneral.installThemePack', async () => {
      const files = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { 'Build Funeral theme pack': ['bfpack'] }, title: 'Install a Build Funeral theme pack' });
      if (!files?.length) return;
      try {
        const pack = installPack(files[0].fsPath);
        await config().update('theme', pack.themes[0].id, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`Build Funeral: installed ${pack.name}. Now using ${pack.themes[0].name}.`);
        controller.preview('funeral');
      } catch (e) {
        vscode.window.showErrorMessage(`Build Funeral: ${(e as Error).message}`);
      }
    }),

    vscode.commands.registerCommand('buildFuneral.resetCounters', () => {
      tracker.reset();
      vscode.window.setStatusBarMessage('Build Funeral: counters reset', 3000);
    }),
  );

  if (!context.globalState.get<boolean>(WELCOMED) && getWatched().length === 0 && !process.env.BUILD_FUNERAL_TEST) {
    void context.globalState.update(WELCOMED, true);
    void vscode.window
      .showInformationMessage('Build Funeral: pick a build task. Three failures in a row and it gets a funeral.', 'Choose Task', 'Preview')
      .then((choice) => {
        if (choice === 'Choose Task') void vscode.commands.executeCommand('buildFuneral.chooseTasks');
        if (choice === 'Preview') controller.preview('funeral');
      });
  }

  return { controller, taskKey, getWatched, setWatched, scenes, reports: panel.reports, cues: panel.cues, panelVisible: () => panel.visible };
}

function resolveReducedMotion(): 'on' | 'off' | 'auto' {
  const own = config().get<'auto' | 'on' | 'off'>('reducedMotion', 'auto');
  if (own !== 'auto') return own;
  const wb = vscode.workspace.getConfiguration('workbench').get<string>('reduceMotion', 'auto');
  return wb === 'on' ? 'on' : wb === 'off' ? 'off' : 'auto';
}

export function deactivate() {}
