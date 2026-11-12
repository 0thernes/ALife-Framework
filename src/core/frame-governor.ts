/** Observer-only rendering policy. No simulation, clocks, timers, I/O, or pacing capabilities. */
export const FRAME_GOVERNOR_VERSION = 1;
export const DOWN_EMA_SPAN = 5;
export const UP_EMA_SPAN = 30;
export const EXIT_DWELL_FRAMES = 30;
export const RECOVERY_MARGIN = 0.05;
const DOWN_ALPHA = 2 / (DOWN_EMA_SPAN + 1);
const UP_ALPHA = 2 / (UP_EMA_SPAN + 1);
const UPPER = [0.70, 0.90, 1, Infinity] as const;
const EXIT_BELOW = [0, 0.65, 0.85, 0.95] as const;

export type GovernorBand = 0 | 1 | 2 | 3;
export type SceneMode = 'full' | 'wireframe' | 'none';
export type GovernorTransition = 'initialize' | 'degrade' | 'recover' | 'hold' | 'missing';
export interface GovernorStatus {
  readonly initialized: boolean;
  readonly band: GovernorBand;
  readonly fastEmaMs: number | null;
  readonly slowEmaMs: number | null;
  readonly exitDwellFrames: number;
  readonly validFrames: number;
  readonly missingFrames: number;
  readonly lastTimestampMs: number | null;
}
export interface RenderDecision extends GovernorStatus {
  readonly transition: GovernorTransition;
  readonly chartsHz: 60 | 15 | 5;
  readonly sceneHz: 60 | 5 | 0;
  readonly sceneMode: SceneMode;
  readonly drawCharts: boolean;
  readonly drawScene: boolean;
  readonly cullOffscreenParticles: boolean;
  readonly deferNonUrgentUiIo: boolean;
}

function validateBudget(budgetMs: number): void {
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new RangeError('Frame budget must be finite and positive');
}
function validateFrame(frameMs: number): void {
  if (!Number.isFinite(frameMs) || frameMs < 0) throw new RangeError('Observer frame work must be finite and nonnegative');
}

/** Raw bands partition finite nonnegative measurements. Stateful hysteresis may retain a neighboring band. */
export function classifyFrameBand(frameMs: number, budgetMs: number): GovernorBand {
  validateFrame(frameMs); validateBudget(budgetMs);
  if (frameMs < 0.70 * budgetMs) return 0;
  if (frameMs < 0.90 * budgetMs) return 1;
  if (frameMs <= budgetMs) return 2;
  return 3;
}

export class FrameGovernor {
  readonly #budgetMs: number;
  #initialized = false;
  #band: GovernorBand = 0;
  #fast = 0;
  #slow = 0;
  #exitDwell = 0;
  #validFrames = 0;
  #missingFrames = 0;
  #lastTimestamp: number | null = null;
  #lastCharts: number | null = null;
  #lastScene: number | null = null;

  constructor(options: { budgetMs: number }) {
    validateBudget(options.budgetMs);
    this.#budgetMs = options.budgetMs;
  }
  get budgetMs(): number { return this.#budgetMs; }

  /** Fresh observer session, retaining its configured budget. No authoritative state is accepted or changed. */
  reset(): void {
    this.#initialized = false; this.#band = 0; this.#fast = 0; this.#slow = 0;
    this.#exitDwell = 0; this.#validFrames = 0; this.#missingFrames = 0;
    this.#lastTimestamp = null; this.#lastCharts = null; this.#lastScene = null;
  }
  inspect(): Readonly<GovernorStatus> {
    return Object.freeze({ initialized: this.#initialized, band: this.#band,
      fastEmaMs: this.#initialized ? this.#fast : null, slowEmaMs: this.#initialized ? this.#slow : null,
      exitDwellFrames: this.#exitDwell, validFrames: this.#validFrames, missingFrames: this.#missingFrames,
      lastTimestampMs: this.#lastTimestamp });
  }

  /**
   * Supply measured observer work (not RAF waiting time) and a caller-owned monotonic timestamp.
   * null explicitly marks a missing frame: hold filters/band, break recovery dwell, emit no work.
   * Decisions apply to subsequent observer work; callers must never gate simulation advancement on them.
   */
  observe(frameMs: number | null, nowMs: number): Readonly<RenderDecision> {
    if (!Number.isFinite(nowMs) || nowMs < 0 || (this.#lastTimestamp !== null && nowMs < this.#lastTimestamp)) {
      throw new RangeError('Observer timestamp must be finite, nonnegative, and monotonic');
    }
    if (frameMs !== null) validateFrame(frameMs);
    // Validate the complete input before changing observer state.
    this.#lastTimestamp = nowMs;
    let transition: GovernorTransition = 'hold';
    if (frameMs === null) {
      this.#missingFrames = Math.min(Number.MAX_SAFE_INTEGER, this.#missingFrames + 1);
      this.#exitDwell = 0;
      return this.decision('missing', false, false);
    }
    this.#validFrames = Math.min(Number.MAX_SAFE_INTEGER, this.#validFrames + 1);
    if (!this.#initialized) {
      this.#fast = frameMs; this.#slow = frameMs; this.#initialized = true;
      this.#band = classifyFrameBand(frameMs, this.#budgetMs);
      transition = 'initialize';
    } else {
      this.#fast += DOWN_ALPHA * (frameMs - this.#fast);
      this.#slow += UP_ALPHA * (frameMs - this.#slow);
      if (this.#band < 3 && this.#fast > UPPER[this.#band] * this.#budgetMs) {
        this.#band = (this.#band + 1) as GovernorBand;
        this.#exitDwell = 0;
        transition = 'degrade';
      } else if (this.#band > 0 && this.#slow < EXIT_BELOW[this.#band] * this.#budgetMs) {
        this.#exitDwell++;
        if (this.#exitDwell === EXIT_DWELL_FRAMES) {
          this.#band = (this.#band - 1) as GovernorBand;
          this.#exitDwell = 0;
          transition = 'recover';
        }
      } else this.#exitDwell = 0;
    }
    const chartsHz = this.#band === 0 ? 60 : this.#band === 1 ? 15 : 5;
    const sceneHz = this.#band === 3 ? 0 : this.#band === 2 ? 5 : 60;
    const drawCharts = this.#lastCharts === null || nowMs - this.#lastCharts >= 1000 / chartsHz;
    const drawScene = sceneHz !== 0 && (this.#lastScene === null || nowMs - this.#lastScene >= 1000 / sceneHz);
    // At most one opportunity per call; no queued backlog or catch-up loop after a pause.
    if (drawCharts) this.#lastCharts = nowMs;
    if (drawScene) this.#lastScene = nowMs;
    return this.decision(transition, drawCharts, drawScene);
  }
  private decision(transition: GovernorTransition, drawCharts: boolean, drawScene: boolean): Readonly<RenderDecision> {
    return Object.freeze({ ...this.inspect(), transition,
      chartsHz: this.#band === 0 ? 60 : this.#band === 1 ? 15 : 5,
      sceneHz: this.#band === 3 ? 0 : this.#band === 2 ? 5 : 60,
      sceneMode: this.#band === 3 ? 'none' : this.#band === 2 ? 'wireframe' : 'full',
      drawCharts, drawScene, cullOffscreenParticles: this.#band >= 1, deferNonUrgentUiIo: this.#band === 3 });
  }
}
