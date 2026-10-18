import { SECONDS_PER_DAY, nowJdTT } from './time';

export type ClockState = {
  /** Simulation seconds advanced per real second. Negative runs time backwards. */
  rate: number;
  paused: boolean;
};

type Listener = (state: ClockState) => void;

/**
 * Simulation clock in Julian Date (TT), decoupled from the render loop.
 *
 * Instead of adding `delta` every frame (which drifts with frame rate and makes
 * pause/reverse fiddly), the clock stores an anchor (jd, wall time) and derives
 * the current JD from elapsed wall time × rate. Every change of rate or pause
 * state re-anchors, so time is exact no matter how often — or whether — anyone
 * renders. The renderer simply reads `clock.jd` when it draws.
 */
export class SimClock {
  private anchorJd: number;
  private anchorWallMs: number;
  private _rate: number;
  private _paused: boolean;
  private readonly now: () => number;
  private listeners = new Set<Listener>();

  constructor(opts: { jd?: number; rate?: number; paused?: boolean; now?: () => number } = {}) {
    this.now = opts.now ?? (() => performance.now());
    this.anchorJd = opts.jd ?? nowJdTT();
    this.anchorWallMs = this.now();
    this._rate = opts.rate ?? 1;
    this._paused = opts.paused ?? false;
  }

  /** Current simulation time, JD(TT). */
  get jd(): number {
    if (this._paused) return this.anchorJd;
    const elapsedSec = (this.now() - this.anchorWallMs) / 1000;
    return this.anchorJd + (elapsedSec * this._rate) / SECONDS_PER_DAY;
  }

  get rate(): number {
    return this._rate;
  }

  get paused(): boolean {
    return this._paused;
  }

  get state(): ClockState {
    return { rate: this._rate, paused: this._paused };
  }

  private reanchor(): void {
    this.anchorJd = this.jd;
    this.anchorWallMs = this.now();
  }

  setJd(jd: number): void {
    this.anchorJd = jd;
    this.anchorWallMs = this.now();
    this.emit();
  }

  setRate(rate: number): void {
    this.reanchor();
    this._rate = rate;
    this.emit();
  }

  play(): void {
    if (!this._paused) return;
    this.anchorWallMs = this.now();
    this._paused = false;
    this.emit();
  }

  pause(): void {
    if (this._paused) return;
    this.reanchor();
    this._paused = true;
    this.emit();
  }

  togglePause(): void {
    if (this._paused) this.play();
    else this.pause();
  }

  reverse(): void {
    this.setRate(-this._rate);
  }

  /** Jump to the current real-world instant at real-time speed. */
  today(): void {
    this.reanchor();
    this.anchorJd = nowJdTT();
    this._rate = 1;
    this.emit();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const s = this.state;
    this.listeners.forEach((fn) => fn(s));
  }
}
