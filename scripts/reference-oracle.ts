/**
 * Independent Exact BigInt & Algebraic Reference Oracle (Build Standard v1.2.0 B12).
 * Shares ZERO code with `src/` — used by `tests/verification-ladder-b10-b14.test.ts`
 * for differential testing (B11) of the 11-pool ledger, 4:1 C/N stoichiometry,
 * Philox4x32-10 bit-exact uint32 word output, and HEPTARCH simplex constraints.
 */

export const ORACLE_SCALE = 1_000_000_000n; // 1e9 nano-kJ exact integer unit

export interface OracleLedgerState {
  pools: bigint[];
  initialTotal: bigint;
  importsTotal: bigint;
  exportsTotal: bigint;
}

export function createOracleLedger(initialPoolsKj: readonly number[]): OracleLedgerState {
  const pools = initialPoolsKj.map(v => BigInt(Math.round(v * Number(ORACLE_SCALE))));
  const initialTotal = pools.reduce((a, b) => a + b, 0n);
  return { pools, initialTotal, importsTotal: 0n, exportsTotal: 0n };
}

export function oracleTransfer(state: OracleLedgerState, from: number, to: number, reqKj: number): bigint {
  if (from >= 9) throw new Error('Oracle: Second-law sink cannot donate');
  const req = BigInt(Math.round(reqKj * Number(ORACLE_SCALE)));
  const amt = state.pools[from]! < req ? state.pools[from]! : req;
  state.pools[from] = state.pools[from]! - amt;
  state.pools[to] = state.pools[to]! + amt;
  return amt;
}

export function oracleLedgerResidual(state: OracleLedgerState): bigint {
  const total = state.pools.reduce((a, b) => a + b, 0n);
  return total - (state.initialTotal + state.importsTotal - state.exportsTotal);
}

/**
 * Independent BigInt Philox4x32-10 reference implementation straight from
 * Salmon et al. (SC'11) Constants: M0=0xD2511F53, M1=0xCD9E8D57, W0=0x9E3779B9, W1=0xBB67AE85.
 */
export function oraclePhilox4x32Word0(
  c0In: number,
  c1In: number,
  c2In: number,
  c3In: number,
  k0In: number,
  k1In: number,
): number {
  const MASK32 = 0xffff_ffffn;
  let c0 = BigInt(c0In >>> 0);
  let c1 = BigInt(c1In >>> 0);
  let c2 = BigInt(c2In >>> 0);
  let c3 = BigInt(c3In >>> 0);
  let k0 = BigInt(k0In >>> 0);
  let k1 = BigInt(k1In >>> 0);
  const M0 = 0xd2511f53n;
  const M1 = 0xcd9e8d57n;
  const W0 = 0x9e3779b9n;
  const W1 = 0xbb67ae85n;

  for (let r = 0; r < 10; r++) {
    const p0 = M0 * c0;
    const p1 = M1 * c2;
    const hi0 = (p0 >> 32n) & MASK32;
    const lo0 = p0 & MASK32;
    const hi1 = (p1 >> 32n) & MASK32;
    const lo1 = p1 & MASK32;
    c0 = (hi1 ^ c1 ^ k0) & MASK32;
    c1 = lo1;
    c2 = (hi0 ^ c3 ^ k1) & MASK32;
    c3 = lo0;
    k0 = (k0 + W0) & MASK32;
    k1 = (k1 + W1) & MASK32;
  }
  return Number(c0);
}
