/** Experimental order improvement of the declared continuous donor map. */
import { ContinuousFluxMetabolism, EXPERIMENTAL_FLUX_SLOTS } from './flux-metabolism.ts';
import { BIO } from '../../src/biology/metabolism.ts';
import { CHEM, MOIETY_ENERGY, REACTIONS } from '../../src/biology/chemistry.ts';
import { POOL } from '../../src/biology/ledger.ts';

const DISCRETE = new Set<number>([BIO.ALIVE, BIO.PHASE, BIO.LESION_BITS, CHEM.READY, CHEM.MODEL_VERSION]);
const UNIT_INTERVAL = [BIO.STRETCH, BIO.CCK, BIO.LEPTIN, BIO.KETONES, BIO.FORAGING] as const;

/**
 * For a consistent first-order map S, F=S(h/2)S(h/2) and C=S(h) have leading
 * errors canceled by 2F-C in smooth regions. A SINGLE theta in [0,1] constrains
 * F+theta(F-C) to nonnegative inventories, signal bounds and monotone sinks.
 * An active bound selects theta=0 (the fine positive map); otherwise theta=1.
 * Using one theta preserves linear moiety/energy identities; it may reduce
 * order near active constraints, and that loss is reported rather than hidden.
 * The root-localized event wrapper is inherited. Scratch is not future state.
 */
export class ExtrapolatedFluxMetabolism extends ContinuousFluxMetabolism {
  private readonly stageStart = new Float64Array(94);
  private readonly coarse = new Float64Array(94);
  private readonly halfFluxRates = new Float64Array(8);
  private readonly coarseTransfers = new Float64Array(121);
  private readonly halfTransfers = new Float64Array(121);
  private readonly coarseReactions = new Float64Array(REACTIONS.length);
  private readonly halfReactions = new Float64Array(REACTIONS.length);
  private readonly proposedPool = new Float64Array(22);
  private readonly proposedSpecies = new Float64Array(20);
  lastLimiterTheta = 1;
  lastExtentLimited = false;
  lastPreStepBlood = 0; // raw differently-timed history, diagnostic only

  private capture(output: Float64Array): void {
    for (let i = 0; i < 11; i++) { output[i] = this.ledger.pools[i]; output[11 + i] = this.ledger.compensation[i]; }
    for (let i = 0; i < 64; i++) output[22 + i] = this.bio[i];
    for (let i = 0; i < 8; i++) output[86 + i] = this.ledger.state[i];
  }
  private restoreStage(): void {
    for (let i = 0; i < 11; i++) { this.ledger.pools[i] = this.stageStart[i]; this.ledger.compensation[i] = this.stageStart[11 + i]; }
    for (let i = 0; i < 64; i++) this.bio[i] = this.stageStart[22 + i];
    for (let i = 0; i < 8; i++) this.ledger.state[i] = this.stageStart[86 + i];
  }

  protected override advanceMap(dt: number, food: boolean, drain: number): void {
    this.capture(this.stageStart);
    super.advanceContinuous(dt, food, drain); this.capture(this.coarse);
    if (this.auditFluxExtents) { this.coarseTransfers.set(this.mapTransfers); this.coarseReactions.set(this.mapReactionExtents); }
    this.restoreStage();
    super.advanceContinuous(dt / 2, food, drain);
    if (this.auditFluxExtents) { this.halfTransfers.set(this.mapTransfers); this.halfReactions.set(this.mapReactionExtents); }
    for (let i = 0; i < 8; i++) this.halfFluxRates[i] = this.bio[EXPERIMENTAL_FLUX_SLOTS[i]];
    super.advanceContinuous(dt / 2, food, drain);
    if (this.auditFluxExtents) {
      for (let i = 0; i < 121; i++) this.mapTransfers[i] += this.halfTransfers[i];
      for (let i = 0; i < REACTIONS.length; i++) this.mapReactionExtents[i] += this.halfReactions[i];
    }
    for (let i = 0; i < 8; i++) this.bio[EXPERIMENTAL_FLUX_SLOTS[i]] = (this.halfFluxRates[i] + this.bio[EXPERIMENTAL_FLUX_SLOTS[i]]) / 2;
    this.lastPreStepBlood = this.stageStart[POOL.BLOOD] + this.stageStart[11 + POOL.BLOOD];
    let theta = 1;
    this.lastExtentLimited = false;
    const lowerBound = (fine: number, coarse: number, lower = 0): void => {
      const delta = fine - coarse;
      if (delta < 0) theta = Math.min(theta, Math.max(0, (fine - lower) / -delta));
    };
    for (let i = 0; i < 11; i++) lowerBound(this.ledger.value(i), this.coarse[i] + this.coarse[11 + i]);
    for (let i = 0; i < 64; i++) if (i !== BIO.BLOOD_SLOPE && i !== BIO.TTC && i !== BIO.LAST_BLOOD && !DISCRETE.has(i)) lowerBound(this.bio[i], this.coarse[22 + i]);
    for (const slot of UNIT_INTERVAL) lowerBound(1 - this.bio[slot], 1 - this.coarse[22 + slot]);
    lowerBound(this.ledger.value(POOL.STORES) - this.bio[BIO.GLYCOGEN], this.coarse[POOL.STORES] + this.coarse[11 + POOL.STORES] - this.coarse[22 + BIO.GLYCOGEN]);
    lowerBound(this.ledger.value(POOL.TISSUE) - this.bio[BIO.A] - this.bio[BIO.T] - this.bio[BIO.V],
      this.coarse[POOL.TISSUE] + this.coarse[11 + POOL.TISSUE] - this.coarse[22 + BIO.A] - this.coarse[22 + BIO.T] - this.coarse[22 + BIO.V]);
    for (const slot of [BIO.HYPOGLYCEMIA_TIME, BIO.FASTING, BIO.DAMAGE]) lowerBound(this.bio[BIO.ELAPSED] - this.bio[slot], this.coarse[22 + BIO.ELAPSED] - this.coarse[22 + slot]);
    for (const pool of [POOL.HEAT, POOL.DISS]) lowerBound(this.ledger.value(pool), this.coarse[pool] + this.coarse[11 + pool], this.stageStart[pool] + this.stageStart[11 + pool]);
    for (const slot of [CHEM.WASTE, CHEM.COMPLETED_COPIES, CHEM.MASS_IMPORTS, CHEM.MASS_EXPORTS]) lowerBound(this.bio[slot], this.coarse[22 + slot], this.stageStart[22 + slot]);
    if (this.bio[BIO.PHASE] !== this.coarse[22 + BIO.PHASE] || this.bio[CHEM.READY] !== this.coarse[22 + CHEM.READY]) theta = 0;
    if (this.auditFluxExtents) {
      // No irreversible reaction or directed energy transfer may be reversed
      // by Richardson cancellation, even if its endpoint remained positive.
      for (let i = 0; i < 121; i++) if (2 * this.mapTransfers[i] - this.coarseTransfers[i] < 0) { theta = 0; this.lastExtentLimited = true; }
      for (let i = 0; i < REACTIONS.length; i++) if (2 * this.mapReactionExtents[i] - this.coarseReactions[i] < 0) { theta = 0; this.lastExtentLimited = true; }
      if (theta === 1 && !this.proposeStocksFromExtents()) { theta = 0; this.lastExtentLimited = true; }
    }
    // A bounded refinement wrapper can resolve active kinks. Selecting the
    // complete fine map here also avoids fractional extrapolation coefficients
    // weakening compensated first-law accounting over millions of intervals.
    if (theta < 1) theta = 0;
    this.lastLimiterTheta = theta;
    for (let i = 0; i < 11; i++) {
      if (theta === 0) continue;
      if (this.auditFluxExtents) { this.ledger.pools[i] = this.proposedPool[i]; this.ledger.compensation[i] = this.proposedPool[11 + i]; continue; }
      const twiceFine = 2 * this.ledger.pools[i], negativeCoarse = -this.coarse[i];
      const sum = twiceFine + negativeCoarse, virtualCoarse = sum - twiceFine;
      const rounding = (twiceFine - (sum - virtualCoarse)) + (negativeCoarse - virtualCoarse);
      this.ledger.pools[i] = sum;
      this.ledger.compensation[i] = 2 * this.ledger.compensation[i] - this.coarse[11 + i] + rounding;
    }
    const fineHypo = this.bio[BIO.HYPOGLYCEMIA_TIME];
    for (let i = 0; i < 64; i++) if (!DISCRETE.has(i) && i !== BIO.TTC && i !== BIO.LAST_BLOOD) this.bio[i] += theta * (this.bio[i] - this.coarse[22 + i]);
    if (this.auditFluxExtents) {
      for (let i = 0; i < 121; i++) this.mapTransfers[i] += theta * (this.mapTransfers[i] - this.coarseTransfers[i]);
      for (let i = 0; i < REACTIONS.length; i++) this.mapReactionExtents[i] += theta * (this.mapReactionExtents[i] - this.coarseReactions[i]);
      if (theta === 1) for (let i = 0; i < 20; i++) this.bio[CHEM.EXTERNAL + i] = this.proposedSpecies[i];
      this.bio[CHEM.COMPLETED_COPIES] = this.stageStart[22 + CHEM.COMPLETED_COPIES] + this.mapReactionExtents[14];
      this.bio[CHEM.TRANSPORT_RATE] = this.mapReactionExtents[0] / dt;
      this.bio[CHEM.AUTOCATALYSIS_RATE] = this.mapReactionExtents[5] / dt;
      this.bio[CHEM.LIPID_RATE] = this.mapReactionExtents[6] / dt;
      let polymer = 0; for (let i = 7; i <= 14; i++) polymer += this.mapReactionExtents[i];
      this.bio[CHEM.POLYMER_RATE] = polymer / dt;
    }
    this.bio[BIO.ELAPSED] = this.stageStart[22 + BIO.ELAPSED] + dt;
    const startHypo = this.stageStart[22 + BIO.HYPOGLYCEMIA_TIME];
    const coarseHypo = this.coarse[22 + BIO.HYPOGLYCEMIA_TIME];
    const rawHypoDelta = (fineHypo - startHypo) + theta * (fineHypo - coarseHypo);
    this.bio[BIO.HYPOGLYCEMIA_TIME] = Math.min(this.bio[BIO.ELAPSED], startHypo + Math.min(dt, Math.max(0, rawHypoDelta)));
    this.bio[BIO.FASTING] = this.bio[BIO.INTAKE_RATE] * dt > 1e-12 ? 0 : this.stageStart[22 + BIO.FASTING] + dt;
    this.bio[BIO.LAST_BLOOD] = this.ledger.value(POOL.BLOOD); // current-state cache; analytical slope no longer consumes a lagged sample
    this.bio[BIO.TTC] = this.bio[BIO.BLOOD_SLOPE] < -1e-12 ? Math.min(1e6, Math.max(0, (this.ledger.value(POOL.BLOOD) - 0.008) / -this.bio[BIO.BLOOD_SLOPE])) : 1e6;
    this.bio[BIO.A] = MOIETY_ENERGY * this.chemistry.autocatalyticMoieties();
    this.bio[BIO.T] = MOIETY_ENERGY * this.chemistry.membraneMoieties();
    this.bio[BIO.V] = MOIETY_ENERGY * this.chemistry.templateMoieties();
    this.bio[CHEM.READY] = this.chemistry.ready ? 1 : 0;
    this.ledger.state[5] = this.ledger.value(POOL.HEAT); this.ledger.state[6] = this.ledger.value(POOL.DISS);
  }

  /** Reconstruct candidate stocks from accepted irreversible extents. A failed
   * floating-point feasibility check selects the complete positive fine map.
   * No state is clamped or independently projected to make it admissible.
   */
  private proposeStocksFromExtents(): boolean {
    for (let i = 0; i < 22; i++) this.proposedPool[i] = this.stageStart[i];
    const add = (index: number, delta: number) => {
      const old = this.proposedPool[index], sum = old + delta;
      this.proposedPool[11 + index] += Math.abs(old) >= Math.abs(delta) ? (old - sum) + delta : (delta - sum) + old;
      this.proposedPool[index] = sum;
    };
    for (let from = 0; from < 11; from++) for (let to = 0; to < 11; to++) {
      const i = from * 11 + to, amount = 2 * this.mapTransfers[i] - this.coarseTransfers[i];
      if (amount !== 0) { add(from, -amount); add(to, amount); }
    }
    for (let i = 0; i < 11; i++) if (this.proposedPool[i] + this.proposedPool[11 + i] < 0) return false;
    for (let i = 0; i < 20; i++) {
      let value = this.stageStart[22 + CHEM.EXTERNAL + i], correction = 0;
      for (let r = 0; r < REACTIONS.length; r++) {
        const delta = REACTIONS[r].stoichiometry[i] * (2 * this.mapReactionExtents[r] - this.coarseReactions[r]);
        const sum = value + delta;
        correction += Math.abs(value) >= Math.abs(delta) ? (value - sum) + delta : (delta - sum) + value;
        value = sum;
      }
      this.proposedSpecies[i] = value + correction;
      if (this.proposedSpecies[i] < 0) return false;
    }
    return true;
  }
}
