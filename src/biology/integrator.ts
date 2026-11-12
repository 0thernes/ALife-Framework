import type { Metabolism } from './metabolism.ts';

export const PHYSIOLOGY_INTEGRATOR_VERSION = 1;
export const PHYSIOLOGY_TIME_QUANTUM_SECONDS = 0.0005;
export const MAX_PHYSIOLOGY_OUTER_TICKS = 2000;
export const MAX_PHYSIOLOGY_SUBSTEP_TICKS = 20;
export const MAX_PHYSIOLOGY_SUBSTEPS = 100;

/**
 * Stateless bounded subcycling of the existing coupled physiology model.
 * All mutable state remains in Metabolism's existing arena. The external input
 * is held throughout the caller's outer step. There is no wall clock, adaptive
 * history, accumulator or hidden integration state to omit from checkpoints.
 *
 * n=ceil(outerTicks/20), h=outerTicks*0.0005/n. Thus 50ms uses 5x10ms,
 * whereas 25ms uses 3x8.333...ms; a halving comparison genuinely changes the
 * microgrid. Never round h to a quantum or leave a residual time unadvanced.
 * This reduces first-order splitting error but does not change method order.
 */
export class PhysiologyIntegrator {
  readonly metabolism: Metabolism;
  constructor(metabolism: Metabolism) { this.metabolism = metabolism; }

  /** Returns the bounded microstep count; no allocations on the successful path. */
  stepTicks(outerTicks: number, foodAvailable: boolean): number {
    if (!Number.isInteger(outerTicks) || outerTicks < 1 || outerTicks > MAX_PHYSIOLOGY_OUTER_TICKS) {
      throw new RangeError('Physiology outer interval must be 1–2000 base ticks (0.5ms–1s).');
    }
    if (typeof foodAvailable !== 'boolean') throw new TypeError('Food availability must be boolean.');
    const count = Math.ceil(outerTicks / MAX_PHYSIOLOGY_SUBSTEP_TICKS);
    const dt = outerTicks * PHYSIOLOGY_TIME_QUANTUM_SECONDS / count;
    for (let i = 0; i < count; i++) this.metabolism.step(dt, foodAvailable);
    return count;
  }

  /** Seconds convenience API; accepts only an integer number of base ticks. */
  step(seconds: number, foodAvailable: boolean): number {
    if (!Number.isFinite(seconds)) throw new RangeError('Physiology time must be finite.');
    const ticks = Math.round(seconds / PHYSIOLOGY_TIME_QUANTUM_SECONDS);
    if (Math.abs(seconds - ticks * PHYSIOLOGY_TIME_QUANTUM_SECONDS) > 8 * Number.EPSILON * Math.max(1, Math.abs(seconds))) {
      throw new RangeError('Physiology outer interval must lie on the 0.5ms base clock.');
    }
    return this.stepTicks(ticks, foodAvailable);
  }
}
