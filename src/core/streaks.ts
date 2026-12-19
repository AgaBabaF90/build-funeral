/**
 * Streak rules, shared by every frontend (VS Code, terminal, editor plugins).
 * Pure logic: no I/O, no editor APIs.
 */

export type Outcome = 'none' | 'funeral' | 'resurrection';

export interface StreakState {
  /** Consecutive failures in the current streak. */
  failures: number;
  /** True once this streak has had its funeral. */
  buried: boolean;
}

export interface RecordResult {
  outcome: Outcome;
  failures: number;
}

export class StreakTracker {
  private streaks = new Map<string, StreakState>();
  private thresholdValue: number;

  constructor(threshold = 3, initial?: Record<string, StreakState>) {
    this.thresholdValue = clampThreshold(threshold);
    if (initial) {
      for (const [key, s] of Object.entries(initial)) {
        if (s && Number.isFinite(s.failures) && s.failures > 0) {
          this.streaks.set(key, { failures: Math.floor(s.failures), buried: !!s.buried });
        }
      }
    }
  }

  get threshold(): number {
    return this.thresholdValue;
  }

  set threshold(value: number) {
    this.thresholdValue = clampThreshold(value);
  }

  /**
   * Record one finished run.
   * - exit code 0 clears the streak; resurrection only if it had a funeral.
   * - nonzero adds a failure; funeral exactly once when the threshold is reached.
   * - undefined/null (killed, unknown) leaves the streak untouched.
   */
  record(key: string, exitCode: number | undefined | null): RecordResult {
    const current = this.streaks.get(key) ?? { failures: 0, buried: false };

    if (exitCode === undefined || exitCode === null || !Number.isFinite(exitCode)) {
      return { outcome: 'none', failures: current.failures };
    }

    if (exitCode === 0) {
      this.streaks.delete(key);
      return { outcome: current.buried ? 'resurrection' : 'none', failures: 0 };
    }

    const next: StreakState = { failures: current.failures + 1, buried: current.buried };
    let outcome: Outcome = 'none';
    if (!next.buried && next.failures >= this.thresholdValue) {
      next.buried = true;
      outcome = 'funeral';
    }
    this.streaks.set(key, next);
    return { outcome, failures: next.failures };
  }

  get(key: string): StreakState {
    const s = this.streaks.get(key);
    return s ? { ...s } : { failures: 0, buried: false };
  }

  /** Clear all streaks, or only those whose key passes the filter. */
  reset(filter?: (key: string) => boolean): void {
    if (!filter) {
      this.streaks.clear();
      return;
    }
    for (const key of [...this.streaks.keys()]) {
      if (filter(key)) this.streaks.delete(key);
    }
  }

  hasActiveStreaks(): boolean {
    return this.streaks.size > 0;
  }

  toJSON(): Record<string, StreakState> {
    return Object.fromEntries([...this.streaks].map(([k, v]) => [k, { ...v }]));
  }
}

export function clampThreshold(value: number): number {
  if (!Number.isFinite(value)) return 3;
  return Math.max(1, Math.floor(value));
}
