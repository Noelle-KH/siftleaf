export interface ReadingIdleTimerOptions {
  idleThresholdMs?: number;
  initialNowMs?: number;
}

/**
 * Tracks active foreground reading duration.
 * Automatically pauses when the browser tab is hidden or idle time exceeds idleThresholdMs (default 120s).
 */
export class ReadingIdleTimer {
  private readonly idleThresholdMs: number;
  private isVisible = true;
  private lastTickMs: number;
  private lastActivityMs: number;
  private activeMs = 0;

  constructor(options: ReadingIdleTimerOptions = {}) {
    this.idleThresholdMs = options.idleThresholdMs ?? 120_000;
    const now = options.initialNowMs ?? Date.now();
    this.lastTickMs = now;
    this.lastActivityMs = now;
  }

  tick(nowMs: number): void {
    if (nowMs <= this.lastTickMs) return;

    if (this.isVisible) {
      const idleCutoffMs = this.lastActivityMs + this.idleThresholdMs;
      const effectiveEndMs = Math.min(nowMs, idleCutoffMs);
      if (effectiveEndMs > this.lastTickMs) {
        this.activeMs += effectiveEndMs - this.lastTickMs;
      }
    }

    this.lastTickMs = nowMs;
  }

  recordActivity(nowMs: number): void {
    this.tick(nowMs);
    this.lastActivityMs = nowMs;
  }

  setVisible(visible: boolean, nowMs: number): void {
    this.tick(nowMs);
    this.isVisible = visible;
    if (visible) {
      this.lastActivityMs = nowMs;
    }
  }

  getActiveSeconds(): number {
    return Math.floor(this.activeMs / 1000);
  }

  flush(nowMs: number): number {
    this.tick(nowMs);
    const seconds = this.getActiveSeconds();
    this.activeMs = 0;
    return seconds;
  }
}
