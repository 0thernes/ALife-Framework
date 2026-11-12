/** Experimental continuous donor closure. Never imported by production biology. */
import { Metabolism, BIO, DIGESTION_KM, DIGESTION_VMAX, michaelisRemaining } from '../../src/biology/metabolism.ts';
import { EnergyLedger, POOL } from '../../src/biology/ledger.ts';
import { MidpointChemistry } from './midpoint-chemistry.ts';
import { CHEM, REACTIONS } from '../../src/biology/chemistry.ts';
import { solveContinuousDonor, durationBelow, advanceThresholdDamage } from './continuous-donor.ts';
import { expDet, expm1Det } from '../../src/core/math.ts';

export const EXPERIMENTAL_MAX_MICROSTEP = 0.01;
export const EXPERIMENTAL_MAX_EVENT_ITERATIONS = 24;
export const EXPERIMENTAL_EVENT_TIME_TOLERANCE = 1e-9;
export const EXPERIMENTAL_FLUX_SLOTS = [BIO.INTAKE_RATE, BIO.UPTAKE_RATE, BIO.BASAL_RATE, BIO.PROTEOLYSIS_RATE,
  CHEM.TRANSPORT_RATE, CHEM.AUTOCATALYSIS_RATE, CHEM.LIPID_RATE, CHEM.POLYMER_RATE] as const;

/**
 * Declared model closure: once blood is exhausted, incoming supply funds ATP
 * synthesis, storage, then the external drain. While blood is positive, all
 * requested fluxes operate. This priority is a model choice, not independently
 * validated physiology. Rate/energy units are inherited from the synthetic model.
 * Scratch buffers are transient; every accepted evolving quantity stays in the
 * existing arena. Boundary root trials restore every affected arena view.
 */
export class ContinuousFluxMetabolism extends Metabolism {
  protected readonly chemistryBeforeBody: boolean = false;
  private readonly savedBio = new Float64Array(64);
  private readonly savedPools = new Float64Array(11);
  private readonly savedCorrections = new Float64Array(11);
  private readonly savedLedger = new Float64Array(8);
  private readonly demands = new Float64Array(3);
  private readonly booked = new Float64Array(3);
  private readonly donor = { finalInventory: 0, depletionSeconds: null as number | null, netRateBeforeDepletion: 0 };
  private readonly damageResult = { damage: 0, hitSeconds: null as number | null };
  lastEventIterations = 0; // diagnostic only; never read by the dynamics
  readonly lastAcceptedFluxes = new Float64Array(8); // diagnostic booked quantities, not future state
  protected get auditFluxExtents(): boolean { return false; }
  protected readonly mapTransfers = new Float64Array(121);
  protected readonly mapReactionExtents = new Float64Array(REACTIONS.length);
  /** Accepted irreversible directed transfers indexed from*11+to, including death. */
  readonly lastAcceptedTransfers = new Float64Array(121);
  readonly lastAcceptedReactionExtents = new Float64Array(REACTIONS.length);
  /** Death-only conversion: quantities removed from S..P8 into moiety-weighted waste. */
  readonly lastDeactivatedSpecies = new Float64Array(20);
  private recordingDeath = false;

  constructor(ledger: EnergyLedger, bio: Float64Array) {
    super(ledger, bio);
    Object.defineProperty(this, 'chemistry', { value: new MidpointChemistry(ledger, bio) });
    // Experimental exclusive ledger owner. Calling the prototype avoids nesting
    // wrappers when a fresh solver is constructed over restored arena bytes.
    ledger.transfer = (from, to, requested) => {
      const amount = EnergyLedger.prototype.transfer.call(ledger, from, to, requested);
      if (this.auditFluxExtents) (this.recordingDeath ? this.lastAcceptedTransfers : this.mapTransfers)[from * 11 + to] += amount;
      return amount;
    };
  }

  private save(): void {
    this.savedBio.set(this.bio); this.savedPools.set(this.ledger.pools);
    this.savedCorrections.set(this.ledger.compensation); this.savedLedger.set(this.ledger.state);
  }
  private restoreTrial(): void {
    this.bio.set(this.savedBio); this.ledger.pools.set(this.savedPools);
    this.ledger.compensation.set(this.savedCorrections); this.ledger.state.set(this.savedLedger);
  }
  private lesionOn(bit: number): boolean { return (this.bio[BIO.LESION_BITS] & (1 << bit)) !== 0; }

  /** Physical branch indicators for bounded event refinement, not error metrics. */
  constraintBranchCode(): number {
    const b = this.bio, blood = this.ledger.value(POOL.BLOOD), stores = this.ledger.value(POOL.STORES);
    const command = 0.1 * (b[BIO.BLOOD_SETPOINT] - blood) + (this.lesionOn(5) ? 0 : 0.2 * (b[BIO.Z1] - b[BIO.Z2]));
    const access = b[BIO.GLYCOGEN] > 1e-6 ? 1 : this.lesionOn(4) ? 0.15 : 0.3 + 0.7 * b[BIO.KETONES];
    return Number(command > 0) | Number(command > 0.002) << 1 | Number(command > 0.0015 * access) << 2 |
      Number(b[BIO.GLYCOGEN] > 1e-6) << 3 | Number(stores > 5e-4) << 4 | Number(stores > 0) << 5 |
      Number(blood > 0) << 6 | Number(blood >= 0.00005) << 7 | Number(blood >= 0.008) << 8 |
      Number(this.ledger.value(POOL.ATP) >= 1e-6) << 9 | Number(this.ledger.value(POOL.TISSUE) >= 0.031) << 10 |
      Number(this.chemistry.viable) << 11 | Number(b[BIO.FASTING] < 5) << 12 |
      Number(b[BIO.TTC] < 30) << 13 | Number(b[BIO.FORAGING] >= 1) << 14 |
      Number(b[BIO.FORAGING] > 0) << 15 | Number(this.chemistry.ready) << 16;
  }

  override step(dt: number, food: boolean): void { this.stepWithFlux(dt, food, 0); }

  /** Advance at most 10ms; return actual living time, truncated at localized death.
   * A caller partitions longer outer intervals with ceil(dt/0.01) equal steps.
   * At most 1 initial +24 bracket trials +1 accepted replay per call.
   */
  stepWithFlux(dt: number, food: boolean, drainKjPerSecond: number): number {
    if (!Number.isFinite(dt) || dt <= 0 || dt > EXPERIMENTAL_MAX_MICROSTEP || typeof food !== 'boolean' ||
        !Number.isFinite(drainKjPerSecond) || drainKjPerSecond < 0 || drainKjPerSecond > 0.1) throw new RangeError('Invalid bounded experimental flux step');
    this.lastEventIterations = 0;
    this.lastAcceptedFluxes.fill(0);
    this.lastAcceptedTransfers.fill(0); this.lastAcceptedReactionExtents.fill(0); this.lastDeactivatedSpecies.fill(0);
    if (!this.alive) return 0;
    if (this.bio[BIO.DAMAGE] >= 15) { this.terminate(); return 0; }
    this.save();
    try {
      this.advanceMap(dt, food, drainKjPerSecond);
      if (this.bio[BIO.DAMAGE] < 15) { this.recordAcceptedFluxes(dt); return dt; }
      let lower = 0, upper = dt;
      for (let attempt = 0; attempt < EXPERIMENTAL_MAX_EVENT_ITERATIONS && upper - lower > EXPERIMENTAL_EVENT_TIME_TOLERANCE; attempt++) {
        const middle = (lower + upper) * 0.5;
        this.restoreTrial(); this.advanceMap(middle, food, drainKjPerSecond);
        if (this.bio[BIO.DAMAGE] >= 15) upper = middle; else lower = middle;
        this.lastEventIterations++;
      }
      this.restoreTrial(); this.advanceMap(upper, food, drainKjPerSecond);
      this.bio[BIO.DAMAGE] = 15; // localized threshold, within the declared time bracket
      this.recordAcceptedFluxes(upper);
      this.terminate();
      return upper;
    } catch (error) {
      this.restoreTrial(); this.lastAcceptedFluxes.fill(0); this.lastAcceptedTransfers.fill(0);
      this.lastAcceptedReactionExtents.fill(0); this.lastDeactivatedSpecies.fill(0); throw error;
    }
  }

  private recordAcceptedFluxes(seconds: number): void {
    for (let i = 0; i < EXPERIMENTAL_FLUX_SLOTS.length; i++) this.lastAcceptedFluxes[i] = this.bio[EXPERIMENTAL_FLUX_SLOTS[i]] * seconds;
    if (this.auditFluxExtents) { this.lastAcceptedTransfers.set(this.mapTransfers); this.lastAcceptedReactionExtents.set(this.mapReactionExtents); }
  }

  protected advanceMap(dt: number, food: boolean, drain: number): void { this.advanceContinuous(dt, food, drain); }

  protected advanceContinuous(dt: number, food: boolean, drain: number): void {
    this.mapTransfers.fill(0); this.mapReactionExtents.fill(0);
    const b = this.bio, ledger = this.ledger;
    const bloodStart = ledger.value(POOL.BLOOD), damageStart = b[BIO.DAMAGE];
    const initialAtp = ledger.value(POOL.ATP), initialGut = ledger.value(POOL.GUT);
    b[BIO.ELAPSED] += dt;
    b[BIO.STRETCH] += dt / (0.3 + dt) * (ledger.value(POOL.GUT) / (DIGESTION_KM + ledger.value(POOL.GUT)) - b[BIO.STRETCH]);
    const uptakeSignal = this.chemistryBeforeBody ? (this.lesionOn(0) ? 0 : DIGESTION_VMAX / (1 + initialAtp / 0.03) * initialGut / (DIGESTION_KM + initialGut)) : b[BIO.UPTAKE_RATE];
    b[BIO.CCK] += dt / (10 + dt) * (uptakeSignal / DIGESTION_VMAX - b[BIO.CCK]);
    b[BIO.LEPTIN] += dt / (60 + dt) * (Math.min(1, ledger.value(POOL.STORES) / 0.15) - b[BIO.LEPTIN]);
    b[BIO.TTC] = b[BIO.BLOOD_SLOPE] < -1e-12 ? Math.min(1e6, Math.max(0, (bloodStart - 0.008) / -b[BIO.BLOOD_SLOPE])) : 1e6;
    const satiety = this.lesionOn(7) ? 0 : 0.55 * b[BIO.STRETCH] + 0.25 * b[BIO.CCK] + 0.2 * b[BIO.LEPTIN];
    const anticipation = !this.lesionOn(6) && b[BIO.TTC] < 30 ? 0.3 * (1 - b[BIO.TTC] / 30) : 0;
    const hunger = Math.min(1, Math.max(0, 1 - satiety + anticipation));
    b[BIO.FORAGING] = hunger;
    const intake = food ? ledger.transfer(POOL.PATCH, POOL.GUT, 0.0015 * hunger * dt) : 0;
    b[BIO.INTAKE_RATE] = intake / dt;
    b[BIO.FASTING] = intake > 1e-12 ? 0 : b[BIO.FASTING] + dt;
    if (this.chemistryBeforeBody) this.chemistry.step(dt, intake > 0);
    const gut = ledger.value(POOL.GUT), vmax = this.lesionOn(0) ? 0 : DIGESTION_VMAX / (1 + (this.chemistryBeforeBody ? initialAtp : ledger.value(POOL.ATP)) / 0.03);
    const uptake = Math.min(vmax * dt, gut - michaelisRemaining(gut, dt, vmax, DIGESTION_KM));
    b[BIO.UPTAKE_RATE] = ledger.transfer(POOL.GUT, POOL.BLOOD, uptake) / dt;

    const setpoint = b[BIO.BLOOD_SETPOINT];
    b[BIO.PHASE] = b[BIO.FASTING] < 5 ? 0 : b[BIO.GLYCOGEN] > 1e-6 ? 1 : ledger.value(POOL.STORES) > 5e-4 ? 2 : 3;
    const ketogenic = !this.lesionOn(4) && b[BIO.PHASE] === 2;
    b[BIO.KETONES] += -expm1Det(-dt / 20) * ((ketogenic ? 1 : 0) - b[BIO.KETONES]);
    const basalDemand = 0.0003 * b[BIO.BASAL_MULTIPLIER];
    const fuelDemand = Math.min(0.002, Math.max(0, (0.02 - ledger.value(POOL.ATP)) / (0.65 * dt) + basalDemand / 0.65));
    const initialCommand = 0.1 * (setpoint - bloodStart) + (this.lesionOn(5) ? 0 : 0.2 * (b[BIO.Z1] - b[BIO.Z2]));
    const predictedSupply = b[BIO.UPTAKE_RATE] + Math.min(0.002, Math.max(0, initialCommand));
    const predictedDemand = fuelDemand + Math.min(0.002, Math.max(0, -initialCommand)) + drain;
    const bloodMidpoint = Math.max(0, bloodStart + 0.5 * dt * (predictedSupply - predictedDemand));
    if (!this.lesionOn(5)) {
      // Exact annihilation between symmetric constant-input half steps; positive
      // and preserves the z1-z2 balance for the declared midpoint blood signal.
      const x = b[BIO.Z1] + dt * setpoint / 2, y = b[BIO.Z2] + dt * bloodMidpoint / 2;
      const difference = Math.abs(x - y), low = Math.min(x, y);
      const decay = expDet(-2 * difference * dt);
      const kernel = difference === 0 ? 2 * dt : -expm1Det(-2 * difference * dt) / difference;
      const nextLow = low * decay / (1 + low * kernel), nextHigh = nextLow + difference;
      b[BIO.Z1] = (x >= y ? nextHigh : nextLow) + dt * setpoint / 2;
      b[BIO.Z2] = (x >= y ? nextLow : nextHigh) + dt * bloodMidpoint / 2;
    }
    const command = 0.1 * (setpoint - bloodMidpoint) + (this.lesionOn(5) ? 0 : 0.2 * (b[BIO.Z1] - b[BIO.Z2]));
    let mobilized = 0, protein = 0;
    if (command > 0) {
      const desired = Math.min(0.002, command) * dt;
      const access = b[BIO.GLYCOGEN] > 1e-6 ? 1 : this.lesionOn(4) ? 0.15 : 0.3 + 0.7 * b[BIO.KETONES];
      mobilized = ledger.transfer(POOL.STORES, POOL.BLOOD, Math.min(desired, 0.0015 * access * dt));
      b[BIO.GLYCOGEN] = Math.max(0, b[BIO.GLYCOGEN] - mobilized);
      const availableProtein = Math.max(0, ledger.value(POOL.TISSUE) - b[BIO.A] - b[BIO.T] - b[BIO.V]);
      protein = ledger.transfer(POOL.TISSUE, POOL.BLOOD, Math.min(availableProtein, Math.max(0, desired - mobilized)));
    }
    b[BIO.PROTEOLYSIS_RATE] = protein / dt;
    this.demands[0] = fuelDemand; this.demands[1] = Math.min(0.002, Math.max(0, -command)); this.demands[2] = drain;
    solveContinuousDonor(bloodStart, (uptake + mobilized + protein) / dt, this.demands, dt, this.booked, this.donor);
    ledger.transfer(POOL.BLOOD, POOL.ATP, this.booked[0] * 0.65);
    ledger.transfer(POOL.BLOOD, POOL.HEAT, this.booked[0] * 0.35);
    const stored = ledger.transfer(POOL.BLOOD, POOL.STORES, this.booked[1]);
    b[BIO.GLYCOGEN] += Math.min(stored, Math.max(0, 0.03 - b[BIO.GLYCOGEN]));
    ledger.transfer(POOL.BLOOD, POOL.HEAT, this.booked[2]);
    // When depletion is analytically exact, book any positive arithmetic residue
    // to the last-priority sink. No energy is created or discarded by clamping.
    if (this.donor.finalInventory === 0 && drain > 0) ledger.transfer(POOL.BLOOD, POOL.HEAT, ledger.value(POOL.BLOOD));
    b[BIO.BASAL_RATE] = ledger.transfer(POOL.ATP, POOL.HEAT, basalDemand * dt) / dt;
    const flowing = this.donor.depletionSeconds ?? dt;
    b[BIO.BLOOD_SLOPE] += -expm1Det(-flowing / 2) * (this.donor.netRateBeforeDepletion - b[BIO.BLOOD_SLOPE]);
    b[BIO.BLOOD_SLOPE] *= expDet(-(dt - flowing) / 2);
    b[BIO.LAST_BLOOD] = bloodStart;
    if (!this.chemistryBeforeBody) this.chemistry.step(dt, intake > 0);
    else this.bio[CHEM.READY] = this.chemistry.ready ? 1 : 0;
    if (this.auditFluxExtents) this.mapReactionExtents.set((this.chemistry as MidpointChemistry).lastReactionExtents);

    b[BIO.HYPOGLYCEMIA_TIME] += durationBelow(bloodStart, this.donor.netRateBeforeDepletion, dt, 0.008);
    const otherDamage = ledger.value(POOL.ATP) < 1e-6 || !this.chemistry.viable || ledger.value(POOL.TISSUE) < 0.031;
    if (otherDamage) b[BIO.DAMAGE] = damageStart + dt;
    else {
      advanceThresholdDamage(bloodStart, this.donor.netRateBeforeDepletion, dt, 0.00005, damageStart, 15, 0.1, this.damageResult);
      b[BIO.DAMAGE] = this.damageResult.damage;
    }
  }

  private terminate(): void {
    this.recordingDeath = true;
    const b = this.bio;
    b[BIO.ALIVE] = 0;
    b[BIO.INTAKE_RATE] = b[BIO.UPTAKE_RATE] = b[BIO.FORAGING] = b[BIO.BASAL_RATE] = b[BIO.PROTEOLYSIS_RATE] = 0;
    try {
      if (this.auditFluxExtents) for (let slot = CHEM.S; slot <= CHEM.P8; slot++) this.lastDeactivatedSpecies[slot - CHEM.EXTERNAL] = b[slot];
      this.chemistry.deactivate();
      for (let pool = POOL.GUT; pool <= POOL.ELASTIC; pool++) this.ledger.transfer(pool, POOL.DETRITUS, this.ledger.value(pool));
      b[BIO.A] = b[BIO.T] = b[BIO.V] = b[BIO.GLYCOGEN] = 0;
    } finally { this.recordingDeath = false; }
  }
}
