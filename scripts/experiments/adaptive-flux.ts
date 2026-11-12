/** Bounded refinement at active positivity/event constraints, experimental only. */
import { ExtrapolatedFluxMetabolism } from './extrapolated-flux.ts';
import { EXPERIMENTAL_MAX_MICROSTEP } from './flux-metabolism.ts';
import { REACTIONS } from '../../src/biology/chemistry.ts';

export const EXPERIMENTAL_MAX_REFINEMENT_SUBSTEPS = 32;

/**
 * The smooth map keeps its outer step. If its common conservation limiter is
 * active or a physical branch changes, replay that interval with2,4,8,16,32
 * equal substeps. This refines physical kinks instead of widening a metric.
 * At most63 accepted-map attempts before event-search overhead; no recursion.
 * All accepted flux quantities aggregate only the final replay. Scratch and
 * iteration diagnostics never affect subsequent interval decisions.
 */
export class AdaptiveFluxMetabolism extends ExtrapolatedFluxMetabolism {
  private readonly outerStart = new Float64Array(94);
  private readonly fluxSum = new Float64Array(8);
  private readonly transferSum = new Float64Array(121);
  private readonly reactionSum = new Float64Array(REACTIONS.length);
  private readonly deactivationSum = new Float64Array(20);
  lastAdaptiveSubsteps = 1;
  lastMapAttempts = 0;
  lastExhaustedRefinement = false;

  private saveOuter(): void {
    for (let i = 0; i < 11; i++) { this.outerStart[i] = this.ledger.pools[i]; this.outerStart[11 + i] = this.ledger.compensation[i]; }
    for (let i = 0; i < 64; i++) this.outerStart[22 + i] = this.bio[i];
    for (let i = 0; i < 8; i++) this.outerStart[86 + i] = this.ledger.state[i];
  }
  private restoreOuter(): void {
    for (let i = 0; i < 11; i++) { this.ledger.pools[i] = this.outerStart[i]; this.ledger.compensation[i] = this.outerStart[11 + i]; }
    for (let i = 0; i < 64; i++) this.bio[i] = this.outerStart[22 + i];
    for (let i = 0; i < 8; i++) this.ledger.state[i] = this.outerStart[86 + i];
  }

  override stepWithFlux(dt: number, food: boolean, drain: number): number {
    if (!Number.isFinite(dt) || dt <= 0 || dt > EXPERIMENTAL_MAX_MICROSTEP || typeof food !== 'boolean' ||
        !Number.isFinite(drain) || drain < 0 || drain > 0.1) throw new RangeError('Invalid bounded adaptive flux step');
    this.lastAdaptiveSubsteps = 1; this.lastMapAttempts = 0; this.lastExhaustedRefinement = false;
    if (!this.alive) {
      this.lastAcceptedFluxes.fill(0); this.lastAcceptedTransfers.fill(0); this.lastAcceptedReactionExtents.fill(0); this.lastDeactivatedSpecies.fill(0);
      this.lastEventIterations = 0; this.lastExtentLimited = false; return 0;
    }
    this.saveOuter();
    try {
      for (let count = 1; count <= EXPERIMENTAL_MAX_REFINEMENT_SUBSTEPS; count *= 2) {
        if (count > 1) this.restoreOuter();
        this.fluxSum.fill(0);
        this.transferSum.fill(0); this.reactionSum.fill(0); this.deactivationSum.fill(0);
        let elapsed = 0, minimumTheta = 1, eventIterations = 0, crossedBranch = false, extentLimited = false;
        for (let step = 0; step < count && this.alive; step++) {
          const branchBefore = this.constraintBranchCode();
          elapsed += super.stepWithFlux(dt / count, food, drain);
          crossedBranch ||= branchBefore !== this.constraintBranchCode();
          this.lastMapAttempts++;
          minimumTheta = Math.min(minimumTheta, this.lastLimiterTheta);
          eventIterations = Math.max(eventIterations, this.lastEventIterations);
          extentLimited ||= this.lastExtentLimited;
          for (let i = 0; i < 8; i++) this.fluxSum[i] += this.lastAcceptedFluxes[i];
          if (this.auditFluxExtents) {
            for (let i = 0; i < 121; i++) this.transferSum[i] += this.lastAcceptedTransfers[i];
            for (let i = 0; i < REACTIONS.length; i++) this.reactionSum[i] += this.lastAcceptedReactionExtents[i];
            for (let i = 0; i < 20; i++) this.deactivationSum[i] += this.lastDeactivatedSpecies[i];
          }
        }
        if ((minimumTheta === 1 && !crossedBranch) || count === EXPERIMENTAL_MAX_REFINEMENT_SUBSTEPS) {
          this.lastAcceptedFluxes.set(this.fluxSum);
          this.lastAcceptedTransfers.set(this.transferSum); this.lastAcceptedReactionExtents.set(this.reactionSum); this.lastDeactivatedSpecies.set(this.deactivationSum);
          this.lastExtentLimited = extentLimited;
          this.lastLimiterTheta = minimumTheta; this.lastEventIterations = eventIterations;
          this.lastAdaptiveSubsteps = count;
          this.lastExhaustedRefinement = minimumTheta < 1 || crossedBranch;
          return elapsed;
        }
      }
      throw new Error('Unreachable bounded refinement state');
    } catch (error) {
      this.restoreOuter(); this.lastAcceptedFluxes.fill(0); this.lastAcceptedTransfers.fill(0);
      this.lastAcceptedReactionExtents.fill(0); this.lastDeactivatedSpecies.fill(0); throw error;
    }
  }
}
