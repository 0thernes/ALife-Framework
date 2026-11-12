import { EnergyLedger, POOL, DEFAULT_POOLS } from '../biology/ledger.ts';
import { Metabolism, BIO } from '../biology/metabolism.ts';
import { PhysiologyIntegrator } from '../biology/integrator.ts';
import { randomUnit, WORLD_EXOG } from '../core/philox.ts';
import { validateSeed } from '../core/seeds.ts';
import { FORAGING_WORLD_PARAMETERS, assertForagingChallenge } from './foraging-budget.ts';
import type { ForagingChallenge } from './foraging-budget.ts';
export { FORAGING_WORLD_PARAMETERS } from './foraging-budget.ts';
export type ForagingPartition = 'practice' | 'tuning';

export const FORAGING_ARMS = Object.freeze(['intact', 'ttc-lesion', 'sham', 'simple'] as const);
export type ForagingArm = typeof FORAGING_ARMS[number];
export const FORAGING_REGIMES = Object.freeze(['distributed', 'scarcity', 'scarcity-load'] as const);
export type ForagingRegime = typeof FORAGING_REGIMES[number];
export const FORAGING_WORLD_VERSION = 3;
export const FORAGING_WORLD_SLOTS = 64;
export const FORAGE = Object.freeze({
  POSITION: 0, HEADING: 1, SEARCHING: 2, FIRST_SEARCH: 3, FIRST_TTC_SEARCH: 4,
  CONTACT_SECONDS: 5, DISTANCE: 6, TRAVEL_ENERGY: 7, CONSUMED: 8, STEPS: 9,
  TTC_STARTS: 10, REACTIVE_STARTS: 11, SIMPLE_STARTS: 12, FIRST_CONTACT: 13,
  SENSOR_LEFT: 14, SENSOR_RIGHT: 15, MIN_TTC: 16, INITIAL_PATCH: 17,
  SEED: 18, ARM: 19, REGIME: 20, BASAL: 21, FIRST_SEARCH_BLOOD: 22,
  TIME: 23, CONTACT_INDEX: 24, SENSOR_ENERGY: 25, PULSE_PHASE: 26,
  FIRST_TTC_BLOOD: 27, ACTIVE_PATCHES: 28, MODEL_VERSION: 29,
  PARTITION: 30, CHALLENGE: 31, CIRCUMFERENCE: 56, PULSE_FACTOR: 57,
  PULSE_PERIOD: 58, PULSE_DURATION: 59, HORIZON: 60, PATCH_ENDOWMENT: 61, ATP_RESERVE: 62,
});
const P = FORAGING_WORLD_PARAMETERS;

/** Abstract 1D ring, not a soft-body implementation. Every mutable value is in
 * the caller-owned 64-float view (32 state + 8 position + 8 energy + 8 correction + 8 configuration).
 * Only a short-range signed cue and food contact are exposed to the controller.
 */
export class LocalForagingWorld {
  readonly ledger: EnergyLedger;
  readonly metabolism: Metabolism;
  readonly integrator: PhysiologyIntegrator;
  readonly state: Float64Array;
  readonly positions: Float64Array;
  readonly energy: Float64Array;
  readonly correction: Float64Array;

  constructor(ledger: EnergyLedger, metabolism: Metabolism, state: Float64Array) {
    if (state.length !== FORAGING_WORLD_SLOTS || metabolism.ledger !== ledger) throw new Error('Invalid foraging views or physiology owner');
    for (const view of [ledger.pools, ledger.compensation, ledger.state, metabolism.bio]) {
      if (view.buffer === state.buffer && state.byteOffset < view.byteOffset + view.byteLength && view.byteOffset < state.byteOffset + state.byteLength) throw new Error('Foraging view overlaps physiological state');
    }
    this.ledger = ledger; this.metabolism = metabolism; this.state = state;
    this.positions = state.subarray(32, 40); this.energy = state.subarray(40, 48); this.correction = state.subarray(48, 56);
    this.integrator = new PhysiologyIntegrator(metabolism);
  }

  initialize(seed: number, arm: ForagingArm, regime: ForagingRegime, partition: ForagingPartition = 'practice', challenge?: ForagingChallenge): void {
    if (partition !== 'practice' && partition !== 'tuning') throw new Error('Foraging is restricted to explicit Practice or Tuning modes');
    validateSeed(seed, partition);
    if (challenge) {
      if (partition !== 'tuning' || regime !== 'scarcity-load') throw new Error('Prospective challenge requires explicit Tuning scarcity-load mode');
      assertForagingChallenge(challenge);
      if (this.ledger.value(POOL.PATCH) !== challenge.patchEnergyKj) throw new Error('Challenge patch endowment does not match ledger');
      for (let pool = POOL.GUT; pool <= POOL.DISS; pool++) {
        if (this.ledger.value(pool) !== DEFAULT_POOLS[pool]) throw new Error('Prospective budget requires its declared initial energy state');
      }
    }
    const armIndex = FORAGING_ARMS.indexOf(arm), regimeIndex = FORAGING_REGIMES.indexOf(regime);
    if (armIndex < 0 || regimeIndex < 0) throw new Error('Unknown foraging arm or regime');
    const s = this.state; s.fill(0);
    s[FORAGE.HEADING] = randomUnit(seed, WORLD_EXOG, 0, 0, 0, 502, 0) < 0.5 ? -1 : 1;
    s[FORAGE.SEED] = seed; s[FORAGE.ARM] = armIndex; s[FORAGE.REGIME] = regimeIndex;
    s[FORAGE.BASAL] = 0.9 + 0.2 * randomUnit(seed, WORLD_EXOG, 0, 0, 0, 2, 0);
    s[FORAGE.PULSE_PHASE] = 10 + 10 * randomUnit(seed, WORLD_EXOG, 0, 0, 0, 503, 0);
    s[FORAGE.MODEL_VERSION] = FORAGING_WORLD_VERSION;
    s[FORAGE.PARTITION] = partition === 'practice' ? 0 : 1; s[FORAGE.CHALLENGE] = challenge ? 1 : 0;
    s[FORAGE.CIRCUMFERENCE] = challenge?.circumference ?? P.circumference;
    s[FORAGE.PULSE_FACTOR] = challenge?.pulseFactor ?? P.pulseFactor;
    s[FORAGE.PULSE_PERIOD] = challenge?.pulsePeriod ?? P.pulsePeriod;
    s[FORAGE.PULSE_DURATION] = challenge?.pulseDuration ?? P.pulseDuration;
    s[FORAGE.HORIZON] = challenge?.seconds ?? 0;
    s[FORAGE.PATCH_ENDOWMENT] = this.ledger.value(POOL.PATCH);
    s[FORAGE.ATP_RESERVE] = challenge?.atpReserveKj ?? 0;
    s[FORAGE.FIRST_SEARCH] = s[FORAGE.FIRST_TTC_SEARCH] = s[FORAGE.FIRST_CONTACT] = -1;
    s[FORAGE.CONTACT_INDEX] = -1; s[FORAGE.MIN_TTC] = 1e6;
    s[FORAGE.INITIAL_PATCH] = this.ledger.value(POOL.PATCH);
    s[FORAGE.ACTIVE_PATCHES] = challenge?.patches ?? (regime === 'distributed' ? 8 : 2);
    let remaining = s[FORAGE.INITIAL_PATCH];
    for (let i = 0; i < s[FORAGE.ACTIVE_PATCHES]; i++) {
      const spacing = s[FORAGE.CIRCUMFERENCE] / s[FORAGE.ACTIVE_PATCHES];
      this.positions[i] = (i + 0.5) * spacing + (randomUnit(seed, WORLD_EXOG, 0, 0, 0, 501, i) - 0.5) * spacing * 0.25;
      this.energy[i] = i === s[FORAGE.ACTIVE_PATCHES] - 1 ? remaining : s[FORAGE.INITIAL_PATCH] / s[FORAGE.ACTIVE_PATCHES];
      remaining -= this.energy[i];
    }
    // The simple baseline must be independent of TTC in intake as well as search.
    this.metabolism.setLesion('ttc', arm === 'ttc-lesion' || arm === 'simple');
    this.assertValid();
  }

  patchValue(index: number): number { return this.energy[index] + this.correction[index]; }

  private debitPatch(index: number, amount: number): void {
    const old = this.energy[index], delta = -amount, next = old + delta;
    this.correction[index] += Math.abs(old) >= amount ? (old - next) + delta : (delta - next) + old;
    this.energy[index] = next;
  }

  private displacement(position: number): number {
    const circumference = this.state[FORAGE.CIRCUMFERENCE];
    const delta = position - this.state[FORAGE.POSITION];
    return delta - circumference * Math.floor((delta + circumference * 0.5) / circumference);
  }

  /** Samples only within sensorRange. Distant inventories cannot steer action. */
  private sense(): number {
    const s = this.state; let left = 0, right = 0, contact = -1;
    // A whole outer interval may consume at most 0.0015*dt. Smaller crumbs
    // remain conserved in place instead of allowing an aggregate-pool overdraft.
    for (let i = 0; i < s[FORAGE.ACTIVE_PATCHES]; i++) {
      const value = this.patchValue(i);
      if (value < 0.0015 * P.dt) continue;
      const displacement = this.displacement(this.positions[i]), distance = Math.abs(displacement);
      if (distance <= P.contactRadius && contact < 0) contact = i;
      if (distance < P.sensorRange) {
        const signal = value * (1 - distance / P.sensorRange);
        if (displacement < 0) left += signal; else right += signal;
      }
    }
    s[FORAGE.SENSOR_LEFT] = left; s[FORAGE.SENSOR_RIGHT] = right;
    return contact;
  }

  step(): void {
    const s = this.state, b = this.metabolism.bio;
    if (s[FORAGE.HORIZON] > 0 && s[FORAGE.TIME] >= s[FORAGE.HORIZON]) throw new Error('Declared challenge horizon exhausted');
    s[FORAGE.STEPS]++; s[FORAGE.TIME] = s[FORAGE.STEPS] * P.dt;
    if (!this.metabolism.alive) return;
    const sensorPaid = this.ledger.transfer(POOL.ATP, POOL.HEAT, P.sensorKjPerSecond * P.dt);
    s[FORAGE.SENSOR_ENERGY] += sensorPaid;
    let contact = this.sense();
    s[FORAGE.MIN_TTC] = Math.min(s[FORAGE.MIN_TTC], b[BIO.TTC]);
    if (contact < 0 && s[FORAGE.SEARCHING] === 0) {
      const blood = this.ledger.value(POOL.BLOOD);
      const reactive = blood < P.reactiveBlood || (this.ledger.value(POOL.GUT) < P.reactiveGut && this.ledger.value(POOL.STORES) < P.reactiveStores);
      const anticipation = s[FORAGE.ARM] !== 1 && s[FORAGE.ARM] !== 3 && b[BIO.TTC] < P.ttcHorizon;
      const simple = s[FORAGE.ARM] === 3 && (blood < P.simpleBlood || this.ledger.value(POOL.GUT) < P.simpleGut);
      if (reactive || anticipation || simple) {
        s[FORAGE.SEARCHING] = 1;
        if (s[FORAGE.FIRST_SEARCH] < 0) { s[FORAGE.FIRST_SEARCH] = s[FORAGE.TIME] - P.dt; s[FORAGE.FIRST_SEARCH_BLOOD] = blood; }
        // Count TTC-specific initiation only when the shared reactive trigger is absent.
        if (anticipation && !reactive) {
          s[FORAGE.TTC_STARTS]++;
          if (s[FORAGE.FIRST_TTC_SEARCH] < 0) { s[FORAGE.FIRST_TTC_SEARCH] = s[FORAGE.TIME] - P.dt; s[FORAGE.FIRST_TTC_BLOOD] = blood; }
        } else if (reactive) s[FORAGE.REACTIVE_STARTS]++; else s[FORAGE.SIMPLE_STARTS]++;
      }
    }
    if (contact < 0 && s[FORAGE.SEARCHING] === 1) {
      if (sensorPaid > 0 && s[FORAGE.SENSOR_LEFT] !== s[FORAGE.SENSOR_RIGHT]) s[FORAGE.HEADING] = s[FORAGE.SENSOR_LEFT] > s[FORAGE.SENSOR_RIGHT] ? -1 : 1;
      const requested = P.travelKjPerSecond * P.dt;
      const paid = this.ledger.transfer(POOL.ATP, POOL.KINETIC, requested);
      const distance = P.speed * P.dt * paid / requested;
      const next = s[FORAGE.POSITION] + s[FORAGE.HEADING] * distance;
      s[FORAGE.POSITION] = next - s[FORAGE.CIRCUMFERENCE] * Math.floor(next / s[FORAGE.CIRCUMFERENCE]);
      s[FORAGE.DISTANCE] += distance; s[FORAGE.TRAVEL_ENERGY] += paid;
      this.ledger.transfer(POOL.KINETIC, POOL.HEAT, paid);
      contact = this.sense();
    }
    if (contact >= 0) {
      s[FORAGE.SEARCHING] = 0; s[FORAGE.CONTACT_SECONDS] += P.dt;
      if (s[FORAGE.FIRST_CONTACT] < 0) s[FORAGE.FIRST_CONTACT] = s[FORAGE.TIME];
    }
    s[FORAGE.CONTACT_INDEX] = contact;
    const phase = (s[FORAGE.TIME] + s[FORAGE.PULSE_PHASE]) % s[FORAGE.PULSE_PERIOD];
    b[BIO.BASAL_MULTIPLIER] = s[FORAGE.BASAL] * (s[FORAGE.REGIME] === 2 && phase < s[FORAGE.PULSE_DURATION] ? s[FORAGE.PULSE_FACTOR] : 1);
    const before = this.ledger.value(POOL.PATCH);
    this.integrator.step(P.dt, contact >= 0);
    const consumed = before - this.ledger.value(POOL.PATCH);
    if (consumed > 0) {
      if (contact < 0 || consumed > this.patchValue(contact) + 1e-14) throw new Error('Food harvested without local available inventory');
      this.debitPatch(contact, consumed); s[FORAGE.CONSUMED] += consumed;
    }
  }

  assertValid(): void {
    this.ledger.assertValid(); this.metabolism.assertValid();
    const s = this.state;
    for (let i = 0; i < s.length; i++) if (!Number.isFinite(s[i])) throw new Error('Nonfinite foraging state');
    for (let i = 0; i < 32; i++) {
      if (i === FORAGE.HEADING || i === FORAGE.FIRST_SEARCH || i === FORAGE.FIRST_TTC_SEARCH || i === FORAGE.FIRST_CONTACT || i === FORAGE.CONTACT_INDEX) continue;
      if (s[i] < 0) throw new Error('Negative foraging counter or signal');
    }
    if (s[FORAGE.MODEL_VERSION] !== FORAGING_WORLD_VERSION || !Number.isInteger(s[FORAGE.ARM]) || s[FORAGE.ARM] < 0 || s[FORAGE.ARM] >= 4 ||
        !Number.isInteger(s[FORAGE.REGIME]) || s[FORAGE.REGIME] < 0 || s[FORAGE.REGIME] >= 3 ||
        s[FORAGE.POSITION] < 0 || s[FORAGE.POSITION] >= s[FORAGE.CIRCUMFERENCE] || ![-1, 1].includes(s[FORAGE.HEADING]) ||
        (s[FORAGE.SEARCHING] !== 0 && s[FORAGE.SEARCHING] !== 1) || !Number.isInteger(s[FORAGE.STEPS]) || s[FORAGE.STEPS] < 0 ||
        s[FORAGE.TIME] !== s[FORAGE.STEPS] * P.dt || !Number.isInteger(s[FORAGE.ACTIVE_PATCHES]) || s[FORAGE.ACTIVE_PATCHES] < 2 || s[FORAGE.ACTIVE_PATCHES] > 8 ||
        s[FORAGE.MIN_TTC] > 1e6 || s[FORAGE.BASAL] < 0.9 || s[FORAGE.BASAL] > 1.1 ||
        s[FORAGE.PULSE_PHASE] < 10 || s[FORAGE.PULSE_PHASE] >= 20 ||
        !Number.isInteger(s[FORAGE.CONTACT_INDEX]) || s[FORAGE.CONTACT_INDEX] < -1 || s[FORAGE.CONTACT_INDEX] >= s[FORAGE.ACTIVE_PATCHES]) throw new Error('Invalid foraging discrete state');
    for (const slot of [FORAGE.FIRST_SEARCH, FORAGE.FIRST_TTC_SEARCH, FORAGE.FIRST_CONTACT]) {
      if (s[slot] !== -1 && (s[slot] < 0 || s[slot] > s[FORAGE.TIME])) throw new Error('Invalid foraging event time');
    }
    for (const slot of [FORAGE.TTC_STARTS, FORAGE.REACTIVE_STARTS, FORAGE.SIMPLE_STARTS]) if (!Number.isInteger(s[slot])) throw new Error('Invalid foraging event count');
    if (![0, 1].includes(s[FORAGE.PARTITION]) || ![0, 1].includes(s[FORAGE.CHALLENGE])) throw new Error('Invalid foraging mode');
    validateSeed(s[FORAGE.SEED], s[FORAGE.PARTITION] === 0 ? 'practice' : 'tuning');
    if (s[FORAGE.CHALLENGE] === 1) {
      if (s[FORAGE.PARTITION] !== 1 || s[FORAGE.REGIME] !== 2 || s[FORAGE.TIME] > s[FORAGE.HORIZON]) throw new Error('Invalid challenge mode or time');
      if (s[FORAGE.PATCH_ENDOWMENT] !== s[FORAGE.INITIAL_PATCH] ||
          Math.abs(this.ledger.state[0] - s[FORAGE.PATCH_ENDOWMENT] - 0.5) > 1e-12) throw new Error('Challenge budget endowment disagrees with initial energy');
      assertForagingChallenge({ id: 'restored-explicit-configuration', seconds: s[FORAGE.HORIZON], circumference: s[FORAGE.CIRCUMFERENCE],
        patches: s[FORAGE.ACTIVE_PATCHES], patchEnergyKj: s[FORAGE.PATCH_ENDOWMENT], pulseFactor: s[FORAGE.PULSE_FACTOR],
        pulsePeriod: s[FORAGE.PULSE_PERIOD], pulseDuration: s[FORAGE.PULSE_DURATION], atpReserveKj: s[FORAGE.ATP_RESERVE] });
    } else if (s[FORAGE.CIRCUMFERENCE] !== P.circumference || s[FORAGE.PULSE_FACTOR] !== P.pulseFactor ||
        s[FORAGE.PULSE_PERIOD] !== P.pulsePeriod || s[FORAGE.PULSE_DURATION] !== P.pulseDuration || s[FORAGE.HORIZON] !== 0 ||
        s[FORAGE.ATP_RESERVE] !== 0 || s[FORAGE.ACTIVE_PATCHES] !== (s[FORAGE.REGIME] === 0 ? 8 : 2)) throw new Error('Legacy regime configuration changed');
    if (((this.metabolism.bio[BIO.LESION_BITS] & 64) !== 0) !== (s[FORAGE.ARM] === 1 || s[FORAGE.ARM] === 3)) throw new Error('Foraging/physiology TTC intervention mismatch');
    let remaining = 0;
    for (let i = 0; i < 8; i++) {
      if (this.patchValue(i) < 0 || this.positions[i] < 0 || this.positions[i] >= s[FORAGE.CIRCUMFERENCE]) throw new Error('Invalid spatial patch inventory');
      remaining += this.patchValue(i);
    }
    if (Math.abs(remaining - this.ledger.value(POOL.PATCH)) > 1e-12 ||
        Math.abs(remaining + s[FORAGE.CONSUMED] - s[FORAGE.INITIAL_PATCH]) > 1e-12) throw new Error('Spatial food inventory does not reconcile with energy ledger');
    if (Math.abs(s[FORAGE.DISTANCE] * P.travelKjPerSecond / P.speed - s[FORAGE.TRAVEL_ENERGY]) > 1e-12) throw new Error('Travel was not funded at the declared energetic price');
  }
}
