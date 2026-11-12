import { POOL } from './ledger.ts';
import type { EnergyLedger } from './ledger.ts';
import { BIO, LESION_NAMES } from './metabolism.ts';
import type { Metabolism, LesionName } from './metabolism.ts';
import { CHEM } from './chemistry.ts';
import type { Unit, TypedValue, Coupling } from './adapter.ts';

/** Lab-side command/inspection surface, outside tick. Both reference and compiled
 * runtimes satisfy this interface without exposing world observations to an organ. */
export interface MetabolicRuntime {
  readonly ledger: EnergyLedger; readonly metabolism: Metabolism; readonly lesion: string;
  /** Authoritative setter must be atomic; validate must be read-only. */
  setLesion(name: string): void; validate(): void;
}
interface RuntimePort {
  name: string; unit: Unit; read(): number; bioIndex?: number; min?: number; max?: number;
}

export class RuntimeOrganAdapter {
  readonly id: LesionName;
  private readonly runtime: MetabolicRuntime;
  private readonly ports: readonly RuntimePort[];
  private readonly links: readonly Coupling[];

  constructor(runtime: MetabolicRuntime, id: LesionName) {
    if (!LESION_NAMES.includes(id)) throw new Error('Unknown implemented organ');
    runtime.validate(); this.runtime = runtime; this.id = id;
    const bio = runtime.metabolism.bio;
    const energy = (name: string, pool: number): RuntimePort => ({ name, unit: 'kJ', read: () => runtime.ledger.value(pool) });
    const state = (name: string, index: number, unit: Unit = '1'): RuntimePort => ({ name, unit, read: () => bio[index] });
    const ports: RuntimePort[] = [energy('atp', POOL.ATP)];
    const links: Coupling[] = [];
    if (id === 'digestion') {
      ports.push(energy('gut', POOL.GUT), energy('blood', POOL.BLOOD), state('uptake', BIO.UPTAKE_RATE, 'kJ/s'));
      links.push({ from: 'gut', to: 'blood', unit: 'kJ' });
    } else if (id === 'chemotonA') {
      ports.push(state('substrateAmount', CHEM.S), state('autocatalystAmount', CHEM.A), energy('tissue', POOL.TISSUE));
      links.push({ from: 'substrateAmount', to: 'autocatalystAmount', unit: '1' });
    } else if (id === 'chemotonT') {
      ports.push(state('lipidPrecursorAmount', CHEM.T_PRECURSOR), state('membraneAmount', CHEM.T), energy('tissue', POOL.TISSUE));
      links.push({ from: 'lipidPrecursorAmount', to: 'membraneAmount', unit: '1' });
    } else if (id === 'chemotonV') {
      ports.push(state('monomerAmount', CHEM.V), state('templateCopies', CHEM.P8), energy('tissue', POOL.TISSUE));
      links.push({ from: 'monomerAmount', to: 'templateCopies', unit: '1' });
    } else if (id === 'ketogenesis') {
      ports.push(energy('stores', POOL.STORES), energy('blood', POOL.BLOOD), state('ketoneFraction', BIO.KETONES), state('fastingTime', BIO.FASTING, 's'));
      links.push({ from: 'stores', to: 'blood', unit: 'kJ' });
    } else if (id === 'controller') {
      ports.push(energy('blood', POOL.BLOOD), energy('stores', POOL.STORES), energy('tissue', POOL.TISSUE),
        { ...state('bloodSetpoint', BIO.BLOOD_SETPOINT, 'kJ'), bioIndex: BIO.BLOOD_SETPOINT, min: 0.005, max: 0.08 },
        { ...state('basalMultiplier', BIO.BASAL_MULTIPLIER), bioIndex: BIO.BASAL_MULTIPLIER, min: 0.1, max: 10 });
      links.push({ from: 'stores', to: 'blood', unit: 'kJ' }, { from: 'tissue', to: 'blood', unit: 'kJ' });
    } else if (id === 'ttc') {
      ports.push(energy('blood', POOL.BLOOD), state('bloodSlope', BIO.BLOOD_SLOPE, 'kJ/s'), state('timeToDeficit', BIO.TTC, 's'), state('foragingDrive', BIO.FORAGING));
    } else {
      ports.push(state('stretch', BIO.STRETCH), state('cck', BIO.CCK), state('leptin', BIO.LEPTIN), state('foragingDrive', BIO.FORAGING));
    }
    this.ports = Object.freeze(ports.map(port => Object.freeze(port)));
    this.links = Object.freeze(links.map(link => Object.freeze(link)));
  }

  private port(name: string): RuntimePort {
    const port = this.ports.find(port => port.name === name);
    if (!port) throw new RangeError('Unknown organ port');
    return port;
  }
  private target(index: number): void { if (index !== 0) throw new RangeError('Foundation organ has one lesion target'); }
  parts(): readonly string[] { return this.ports.map(port => port.name); }
  couplings(): readonly Coupling[] { return this.links; }
  readState(name: string): TypedValue {
    const port = this.port(name), value = port.read();
    if (!Number.isFinite(value)) throw new Error('Nonfinite organ observation');
    return { value, unit: port.unit };
  }
  writeState(name: string, value: number, unit: Unit): void {
    const port = this.port(name);
    if (unit !== port.unit) throw new TypeError('Organ port unit mismatch');
    if (port.bioIndex === undefined) throw new Error('Read-only physiological port');
    if (!Number.isFinite(value) || value < port.min! || value > port.max!) throw new RangeError('Organ command outside declared bounds');
    this.runtime.validate();
    const state = this.runtime.metabolism.bio, previous = state[port.bioIndex];
    state[port.bioIndex] = value;
    try { this.runtime.validate(); } catch (error) { state[port.bioIndex] = previous; throw error; }
  }
  /** A positive gut stimulus moves actual existing patch energy, never mints it.
   * Other writable commands use a bounded additive change in their declared unit. */
  stimulate(name: string, delta: number, unit: Unit): number {
    const port = this.port(name);
    if (unit !== port.unit) throw new TypeError('Organ port unit mismatch');
    if (!Number.isFinite(delta)) throw new RangeError('Nonfinite organ stimulus');
    this.runtime.validate();
    if (this.id === 'digestion' && name === 'gut') {
      if (delta < 0) throw new RangeError('A nutrient bolus must be nonnegative');
      if (delta > 0 && !this.runtime.metabolism.alive) throw new Error('Nutrient stimulation requires living physiology');
      const ledger = this.runtime.ledger;
      const patch = ledger.pools[POOL.PATCH], gut = ledger.pools[POOL.GUT];
      const patchCorrection = ledger.compensation[POOL.PATCH], gutCorrection = ledger.compensation[POOL.GUT];
      try {
        const actual = ledger.transfer(POOL.PATCH, POOL.GUT, delta);
        this.runtime.validate(); return actual;
      } catch (error) {
        ledger.pools[POOL.PATCH] = patch; ledger.pools[POOL.GUT] = gut;
        ledger.compensation[POOL.PATCH] = patchCorrection; ledger.compensation[POOL.GUT] = gutCorrection;
        throw error;
      }
    }
    this.writeState(name, port.read() + delta, unit); return delta;
  }
  lesion(index: number, enabled = true): void {
    this.target(index);
    if (typeof enabled !== 'boolean') throw new TypeError('Lesion switch must be boolean');
    this.runtime.validate();
    if (enabled) this.runtime.setLesion(this.id);
    else if (this.runtime.lesion === this.id) this.runtime.setLesion('none');
  }
  shamLesion(index: number): void { this.target(index); this.runtime.validate(); }
  metrics() {
    return { declaredPorts: this.ports.length, lesionApplied: this.runtime.lesion === this.id,
      alive: this.runtime.metabolism.alive, relativeEnergyDrift: this.runtime.ledger.residual(),
      relativeMoietyDrift: this.runtime.metabolism.chemistry.massResidual() };
  }
}

export function createFoundationOrgans(runtime: MetabolicRuntime): ReadonlyMap<LesionName, RuntimeOrganAdapter> {
  return new Map(LESION_NAMES.map(id => [id, new RuntimeOrganAdapter(runtime, id)]));
}
