/** Eleven enthalpy accounts, in kJ. This is an energy ledger, not a mass ledger. */
export const POOL = Object.freeze({
  PATCH: 0, GUT: 1, BLOOD: 2, STORES: 3, ATP: 4, TISSUE: 5,
  KINETIC: 6, ELASTIC: 7, DETRITUS: 8, HEAT: 9, DISS: 10,
});
export const POOL_NAMES = Object.freeze([
  'E_patch', 'E_gut', 'E_blood', 'E_stores', 'E_atp', 'E_tissue',
  'E_kinetic', 'E_elastic', 'E_detritus', 'E_heat_phys', 'E_diss_num',
]);
export const DEFAULT_POOLS: readonly number[] = Object.freeze([
  0.5, 0.04, 0.04, 0.15, 0.02, 0.25, 0, 0, 0, 0, 0,
]);
export const LEDGER_TOLERANCE = 1e-12;

// State layout: baseline, imports sum/correction, exports sum/correction,
// recorded heat/damping high-water marks, initialization marker.
export class EnergyLedger {
  readonly pools: Float64Array;
  readonly compensation: Float64Array;
  readonly state: Float64Array;

  constructor(pools: Float64Array, compensation: Float64Array, state: Float64Array) {
    if (pools.length !== 11 || compensation.length !== 11 || state.length !== 8) {
      throw new RangeError('EnergyLedger requires 11 pools, 11 corrections, and 8 state slots');
    }
    this.pools = pools;
    this.compensation = compensation;
    this.state = state;
  }

  initialize(values: readonly number[]): void {
    if (values.length !== 11) throw new RangeError('Exactly eleven initial pools are required');
    let initialTotal = 0;
    for (let i = 0; i < 11; i++) {
      if (!Number.isFinite(values[i]) || values[i] < 0) throw new RangeError('Initial energy must be finite and nonnegative');
      initialTotal += values[i];
    }
    if (!Number.isFinite(initialTotal)) throw new RangeError('Initial total energy overflows');
    this.pools.set(values);
    this.compensation.fill(0);
    this.state.fill(0);
    this.state[0] = this.total();
    this.state[5] = this.value(POOL.HEAT);
    this.state[6] = this.value(POOL.DISS);
    this.state[7] = 1;
  }

  private checkPool(pool: number): void {
    if (!Number.isInteger(pool) || pool < 0 || pool >= 11) throw new RangeError('Unknown energy pool');
  }

  private checkAmount(amount: number): void {
    if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Energy amount must be finite and nonnegative');
  }

  private add(pool: number, delta: number): void {
    const previous = this.pools[pool];
    const sum = previous + delta;
    this.compensation[pool] += Math.abs(previous) >= Math.abs(delta)
      ? (previous - sum) + delta : (delta - sum) + previous;
    this.pools[pool] = sum;
    // Record legitimate sink credits here; validation itself stays read-only.
    if (pool === POOL.HEAT) this.state[5] = Math.max(this.state[5], this.value(pool));
    else if (pool === POOL.DISS) this.state[6] = Math.max(this.state[6], this.value(pool));
  }

  private addExternal(slot: number, amount: number): void {
    const previous = this.state[slot];
    const sum = previous + amount;
    this.state[slot + 1] += Math.abs(previous) >= Math.abs(amount)
      ? (previous - sum) + amount : (amount - sum) + previous;
    this.state[slot] = sum;
  }

  value(pool: number): number {
    this.checkPool(pool);
    return this.pools[pool] + this.compensation[pool];
  }

  /** A paired, internally conservative transfer. Heat/damping cannot be donors. */
  transfer(from: number, to: number, requested: number): number {
    this.checkPool(from);
    this.checkPool(to);
    this.checkAmount(requested);
    if (from >= POOL.HEAT && requested > 0) throw new Error('Second-law sink cannot supply energy');
    if (from === to || requested === 0) return 0;
    const available = this.value(from);
    if (!Number.isFinite(available) || available < 0) throw new Error('Invalid donor balance');
    const amount = Math.min(available, requested);
    if (!Number.isFinite(this.value(to) + amount)) throw new RangeError('Energy transfer overflows recipient');
    if (amount === available) {
      this.pools[from] = 0;
      this.compensation[from] = 0;
    } else {
      this.add(from, -amount);
    }
    this.add(to, amount);
    return amount;
  }

  /** Explicit import. Incoming energy is included in the closure denominator. */
  input(to: number, amount: number): void {
    this.checkPool(to);
    this.checkAmount(amount);
    if (!Number.isFinite(this.value(to) + amount)) throw new RangeError('Energy input overflows account');
    if (!Number.isFinite(this.state[1] + this.state[2] + amount)) throw new RangeError('Cumulative energy imports overflow');
    this.add(to, amount);
    this.addExternal(1, amount);
  }

  output(from: number, requested: number): number {
    this.checkPool(from);
    this.checkAmount(requested);
    if (from >= POOL.HEAT && requested > 0) throw new Error('Second-law sink cannot supply energy');
    const available = this.value(from);
    if (!Number.isFinite(available) || available < 0) throw new Error('Invalid donor balance');
    const amount = Math.min(available, requested);
    if (!Number.isFinite(this.state[3] + this.state[4] + amount)) throw new RangeError('Cumulative energy exports overflow');
    if (amount === available) {
      this.pools[from] = 0;
      this.compensation[from] = 0;
    } else this.add(from, -amount);
    this.addExternal(3, amount);
    return amount;
  }

  total(): number {
    let sum = 0;
    let correction = 0;
    for (let i = 0; i < 11; i++) {
      const value = this.pools[i] + this.compensation[i];
      const next = sum + value;
      correction += Math.abs(sum) >= Math.abs(value) ? (sum - next) + value : (value - next) + sum;
      sum = next;
    }
    return sum + correction;
  }

  residual(): number {
    const baseline = this.state[0];
    const imports = this.state[1] + this.state[2];
    const exports = this.state[3] + this.state[4];
    const expected = baseline + imports;
    const actual = this.total() + exports;
    if (!Number.isFinite(baseline) || baseline < 0 || !Number.isFinite(imports) || imports < 0 ||
        !Number.isFinite(exports) || exports < 0 || !Number.isFinite(expected) || expected < 0 ||
        !Number.isFinite(actual) || actual < 0) return Number.POSITIVE_INFINITY;
    if (expected === 0) return actual === 0 ? 0 : Number.POSITIVE_INFINITY;
    return Math.abs(actual - expected) / expected;
  }

  assertValid(): void {
    if (this.state[7] !== 1) throw new Error('Ledger is not initialized');
    for (let i = 0; i < 8; i++) {
      if (!Number.isFinite(this.state[i])) throw new Error('Nonfinite ledger metadata');
    }
    const imports = this.state[1] + this.state[2];
    const exports = this.state[3] + this.state[4];
    const expected = this.state[0] + imports;
    if (this.state[0] < 0 || !Number.isFinite(imports) || imports < 0 ||
        !Number.isFinite(exports) || exports < 0 || this.state[5] < 0 || this.state[6] < 0 ||
        !Number.isFinite(expected) || expected < 0) {
      throw new Error('Ledger baseline, external totals and sink history must be finite and nonnegative');
    }
    for (let i = 0; i < 11; i++) {
      if (!Number.isFinite(this.pools[i]) || !Number.isFinite(this.compensation[i]) ||
          !Number.isFinite(this.value(i)) || this.value(i) < 0) {
        throw new Error('Energy pool must stay finite and nonnegative');
      }
    }
    const heat = this.value(POOL.HEAT);
    const damping = this.value(POOL.DISS);
    if (heat < this.state[5] || damping < this.state[6] - 1e-15) throw new Error('Second-law sink decreased');
    if (!(this.residual() < LEDGER_TOLERANCE)) throw new Error('First-law energy closure failed');
  }
}
