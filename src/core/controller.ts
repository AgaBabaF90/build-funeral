import type { StreakTracker } from './streaks.ts';
import type { Theme } from './themes/theme.ts';

export type SceneKind = 'funeral' | 'resurrection';

export interface SceneRequest {
  kind: SceneKind;
  /** Plain text. Renderers must never treat it as markup. */
  taskName: string;
  failures: number;
  exitCode?: number;
  /** The "Last words — …" line. */
  lastWords: string;
  preview: boolean;
}

export interface ScenePresenter {
  show(scene: SceneRequest): void;
}

export interface TaskIdentity {
  /** Unique per task and workspace folder, e.g. "file:///a|shell|build". */
  key: string;
  /** What the epitaph shows. */
  name: string;
}

export type LastWordsMode = 'exitCode' | 'fictional';

export interface ControllerOptions {
  theme: Theme;
  lastWords?: () => LastWordsMode;
  random?: () => number;
}

export class FuneralController {
  readonly tracker: StreakTracker;
  private readonly presenter: ScenePresenter;
  private readonly isWatched: (key: string) => boolean;
  private readonly options: ControllerOptions;

  constructor(
    tracker: StreakTracker,
    presenter: ScenePresenter,
    isWatched: (key: string) => boolean,
    options: ControllerOptions,
  ) {
    this.tracker = tracker;
    this.presenter = presenter;
    this.isWatched = isWatched;
    this.options = options;
  }

  /** Feed a real finished task. Returns the scene that was shown, if any. */
  onTaskEnded(task: TaskIdentity, exitCode: number | undefined | null): SceneRequest | undefined {
    if (!this.isWatched(task.key)) return undefined;
    const result = this.tracker.record(task.key, exitCode);
    if (result.outcome === 'none') return undefined;
    const scene: SceneRequest = {
      kind: result.outcome,
      taskName: task.name,
      failures: result.failures,
      exitCode: exitCode ?? undefined,
      lastWords: this.lastWordsFor(exitCode ?? undefined),
      preview: false,
    };
    this.presenter.show(scene);
    return scene;
  }

  /** Demo scenes. Never touch the tracker. */
  preview(kind: SceneKind): SceneRequest {
    const scene: SceneRequest = {
      kind,
      taskName: 'npm run build',
      failures: kind === 'funeral' ? this.tracker.threshold : 0,
      exitCode: kind === 'funeral' ? 1 : 0,
      lastWords: this.lastWordsFor(1),
      preview: true,
    };
    this.presenter.show(scene);
    return scene;
  }

  private lastWordsFor(exitCode: number | undefined): string {
    const mode = this.options.lastWords?.() ?? 'exitCode';
    const captions = this.options.theme.captions.fictionalLastWords;
    if (mode === 'fictional' && captions.length > 0) {
      const r = this.options.random?.() ?? Math.random();
      return `Last words — “${captions[Math.floor(r * captions.length) % captions.length]}”`;
    }
    return exitCode === undefined ? 'Last words — none recorded' : `Last words — exit code ${exitCode}`;
  }
}

export function failureLine(failures: number): string {
  return `${failures} consecutive failure${failures === 1 ? '' : 's'}`;
}
