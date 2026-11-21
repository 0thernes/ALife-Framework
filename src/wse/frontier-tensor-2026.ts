import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { atan2Det, cosDet, expDet, logDet, sigmoidDet, sinDet, tanhDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import { sha256Hex } from '../core/sha256.ts';
import { applyPrecisionSubstrate } from '../substrates/catalogue-cube.ts';

/**
 * 2026 Frontier Tensor, Weight-Space, NESTOR 23-Rung Precision, Poincaré Gyrovector,
 * Combinatorial Hodge & Certified MPS Truncation Engine.
 *
 * Strictly cross-OS IEEE-754 deterministic (zero host libm Math.sin/cos/exp/log/pow/random,
 * zero ** operator, zero wall-clock calls) and strictly First-Law closed on `EnergyLedger`.
 */

export interface NestorRungSpec {
  readonly rung: number;
  readonly code: string;
  readonly bitsPerParam: number;
  readonly mappedSubstrateId: string;
  readonly canonicalOrganRole: string;
}

export const NESTOR_23_RUNG_LADDER: readonly NestorRungSpec[] = Object.freeze([
  { rung: 1, code: 'ANALOG_COND', bitsPerParam: 1.0, mappedSubstrateId: 'PM23', canonicalOrganRole: 'Passive RC dendritic cable conductance' },
  { rung: 2, code: 'SPIKE_EVENT', bitsPerParam: 1.0, mappedSubstrateId: 'PM21', canonicalOrganRole: 'Sparse CSR axonal spike-timing event code' },
  { rung: 3, code: 'STOCH_BITSTREAM', bitsPerParam: 1.0, mappedSubstrateId: 'PM22', canonicalOrganRole: 'Thermocore p-bit Ising & Cryptochrome spin yield' },
  { rung: 4, code: 'BINARY_B1', bitsPerParam: 1.0, mappedSubstrateId: 'PM01', canonicalOrganRole: 'Fast collateral sign reflex & BSC hypervectors' },
  { rung: 5, code: 'TERNARY_B158', bitsPerParam: 1.58, mappedSubstrateId: 'PM02', canonicalOrganRole: 'BitNet b1.58 Spindle shadow weights {-1,0,+1}' },
  { rung: 6, code: 'INT2_DSD', bitsPerParam: 2.0, mappedSubstrateId: 'PM03', canonicalOrganRole: 'Post-DSD deduplicated micro-motif dictionary' },
  { rung: 7, code: 'INT4_NF4', bitsPerParam: 4.0, mappedSubstrateId: 'PM05', canonicalOrganRole: 'Segmental sLTC/CfC peripheral limb ganglia' },
  { rung: 8, code: 'FP4_E2M1_MXFP4', bitsPerParam: 4.25, mappedSubstrateId: 'PM08', canonicalOrganRole: 'ChronoBlock-4 micro-scaled associative blocks' },
  { rung: 9, code: 'MXFP6_E3M2', bitsPerParam: 6.25, mappedSubstrateId: 'PM09', canonicalOrganRole: 'Mesoscopic striatal/thalamic routing gates' },
  { rung: 10, code: 'INT8_Q8', bitsPerParam: 8.0, mappedSubstrateId: 'PM10', canonicalOrganRole: 'Dense CSR cortical wave sheets' },
  { rung: 11, code: 'FP8_E4M3', bitsPerParam: 8.0, mappedSubstrateId: 'PM11', canonicalOrganRole: 'Forward S2S residual bus activations' },
  { rung: 12, code: 'FP8_E5M2', bitsPerParam: 8.0, mappedSubstrateId: 'PM12', canonicalOrganRole: 'Wide-exponent surprise & eligibility gradients' },
  { rung: 13, code: 'POSIT8_LNS8', bitsPerParam: 8.0, mappedSubstrateId: 'PM19', canonicalOrganRole: 'Log-gain neuromodulator & tapered-accuracy priors' },
  { rung: 14, code: 'IEEE_FP16', bitsPerParam: 16.0, mappedSubstrateId: 'PM14', canonicalOrganRole: 'Foveal V1-V4 retinotopic & tactile strain maps' },
  { rung: 15, code: 'BFLOAT16', bitsPerParam: 16.0, mappedSubstrateId: 'PM15', canonicalOrganRole: 'Titans / Gated-DeltaNet / RWKV-7 fast weights' },
  { rung: 16, code: 'POSIT16_QUIRE', bitsPerParam: 16.0, mappedSubstrateId: 'PM20', canonicalOrganRole: 'Exact quire dot-product associative recall' },
  { rung: 17, code: 'TF32_19BIT', bitsPerParam: 19.0, mappedSubstrateId: 'PM16', canonicalOrganRole: 'HEPTARCH 7-seat council workspace' },
  { rung: 18, code: 'IEEE_FP32', bitsPerParam: 32.0, mappedSubstrateId: 'PM17', canonicalOrganRole: 'XPBD continuum hydrostat & selective SSM master state' },
  { rung: 19, code: 'POSIT32', bitsPerParam: 32.0, mappedSubstrateId: 'PM20', canonicalOrganRole: 'High-dynamic-range geodesic curvature solver' },
  { rung: 20, code: 'IEEE_FP64', bitsPerParam: 64.0, mappedSubstrateId: 'PM18', canonicalOrganRole: 'Ring-0 allostatic setpoints, circadian & Kahan ledger' },
  { rung: 21, code: 'DD_FP128_REF', bitsPerParam: 128.0, mappedSubstrateId: 'PM18', canonicalOrganRole: 'Double-double reference & long-horizon chaos audit' },
  { rung: 22, code: 'KEYED_SR_KAHAN', bitsPerParam: 16.0, mappedSubstrateId: 'PM24', canonicalOrganRole: 'Unbiased stochastic-rounded plasticity + Kahan accumulator' },
  { rung: 23, code: 'CLIFFORD_CL30', bitsPerParam: 32.0, mappedSubstrateId: 'PM25', canonicalOrganRole: 'Per-grade scalar/vector/bivector SE(2)/SE(3) equivariant pose' },
]);

export interface SingularSpectrumSummary {
  readonly singularValues: Float64Array;
  readonly sigmaMax: number;
  readonly sigmaMinNonZero: number;
  readonly conditionNumber: number;
  readonly frobeniusNorm: number;
}

/**
 * Exact deterministic Two-Sided / One-Sided Jacobi Singular Value Decomposition
 * on a dense `rows x cols` row-major Float64Array (`A = U * diag(sigma) * V^T`),
 * sorted in descending singular-value order.
 */
export function jacobiSvdDense(
  matrix: Float64Array,
  rows: number,
  cols: number,
  maxSweeps = 24,
): {
  u: Float64Array;
  s: Float64Array;
  vt: Float64Array;
  summary: SingularSpectrumSummary;
} {
  // Compute A^T A (cols x cols) or A A^T (rows x rows) depending on smaller dimension;
  // for full U, S, V^T use one-sided Hestenes-Jacobi orthogonalization on columns of W = A (or A^T).
  const transposed = rows < cols;
  const m = transposed ? cols : rows;
  const n = transposed ? rows : cols;

  const w = new Float64Array(m * n);
  if (transposed) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        w[c * n + r] = matrix[r * cols + c]!;
      }
    }
  } else {
    w.set(matrix);
  }

  const v = new Float64Array(n * n);
  for (let i = 0; i < n; i++) v[i * n + i] = 1.0;

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        let app = 0;
        let aqq = 0;
        let apq = 0;
        for (let i = 0; i < m; i++) {
          const wp = w[i * n + p]!;
          const wq = w[i * n + q]!;
          app += wp * wp;
          aqq += wq * wq;
          apq += wp * wq;
        }
        const denom = Math.sqrt(app * aqq);
        if (denom > 1e-15) {
          const rel = Math.abs(apq) / denom;
          if (rel > maxOff) maxOff = rel;
        }
        if (Math.abs(apq) <= 1e-14 * Math.max(1e-15, denom)) continue;

        const tau = (aqq - app) / (2.0 * apq);
        const t = tau >= 0
          ? 1.0 / (tau + Math.sqrt(1.0 + tau * tau))
          : -1.0 / (-tau + Math.sqrt(1.0 + tau * tau));
        const c = 1.0 / Math.sqrt(1.0 + t * t);
        const s = t * c;

        for (let i = 0; i < m; i++) {
          const wp = w[i * n + p]!;
          const wq = w[i * n + q]!;
          w[i * n + p] = c * wp - s * wq;
          w[i * n + q] = s * wp + c * wq;
        }
        for (let i = 0; i < n; i++) {
          const vp = v[i * n + p]!;
          const vq = v[i * n + q]!;
          v[i * n + p] = c * vp - s * vq;
          v[i * n + q] = s * vp + c * vq;
        }
      }
    }
    if (maxOff < 1e-12) break;
  }

  const sing = new Float64Array(n);
  const order = Array.from({ length: n }, (_, j) => j);
  for (let j = 0; j < n; j++) {
    let normSq = 0;
    for (let i = 0; i < m; i++) {
      const val = w[i * n + j]!;
      normSq += val * val;
    }
    sing[j] = Math.sqrt(normSq);
  }
  order.sort((a, b) => sing[b]! - sing[a]!);

  const sSorted = new Float64Array(n);
  const uRaw = new Float64Array(m * n);
  const vRaw = new Float64Array(n * n);

  for (let colOut = 0; colOut < n; colOut++) {
    const src = order[colOut]!;
    const sv = sing[src]!;
    sSorted[colOut] = sv;
    if (sv > 1e-14) {
      for (let i = 0; i < m; i++) {
        uRaw[i * n + colOut] = w[i * n + src]! / sv;
      }
    } else {
      uRaw[colOut * n + colOut] = 1.0;
    }
    for (let i = 0; i < n; i++) {
      vRaw[i * n + colOut] = v[i * n + src]!;
    }
  }

  let uOut: Float64Array;
  let vtOut: Float64Array;
  if (!transposed) {
    uOut = uRaw; // rows x cols (m x n)
    vtOut = new Float64Array(n * n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        vtOut[r * n + c] = vRaw[c * n + r]!;
      }
    }
  } else {
    // Original A = (W V^T)^T = V U_raw^T -> U_out is V_raw (rows x rows), V^T_out is U_raw^T (rows x cols)
    uOut = vRaw; // n x n = rows x rows
    vtOut = new Float64Array(n * m); // rows x cols
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < m; c++) {
        vtOut[r * m + c] = uRaw[c * n + r]!;
      }
    }
  }

  let frobSq = 0;
  let minNz = sSorted[0] ?? 0;
  for (let i = 0; i < n; i++) {
    const sv = sSorted[i]!;
    frobSq += sv * sv;
    if (sv > 1e-10 && sv < minNz) minNz = sv;
  }
  const sigmaMax = sSorted[0] ?? 0;
  const cond = minNz > 1e-12 ? sigmaMax / minNz : Infinity;

  return {
    u: uOut,
    s: sSorted,
    vt: vtOut,
    summary: {
      singularValues: sSorted,
      sigmaMax,
      sigmaMinNonZero: minNz,
      conditionNumber: cond,
      frobeniusNorm: Math.sqrt(frobSq),
    },
  };
}

/**
 * Muon Quintic Newton-Schulz Matrix Orthogonalizer (2025/2026 Weight-Space Conditioning).
 * Drives all nonzero singular values of gradient/update `G` (`rows x cols`) toward `~1` in `steps = 5`
 * matrix-multiply iterations without host SVD, preventing top singular modes from drowning rare features.
 */
export function muonNewtonSchulzOrthogonalize(
  gradMatrix: Float64Array,
  rows: number,
  cols: number,
  steps = 5,
  ledger?: EnergyLedger,
): {
  orthogonalized: Float64Array;
  preConditionNumber: number;
  postConditionNumber: number;
} {
  const preSvd = jacobiSvdDense(gradMatrix, rows, cols, 14);
  let frobSq = 0;
  for (let i = 0; i < gradMatrix.length; i++) frobSq += gradMatrix[i]! * gradMatrix[i]!;
  const norm = Math.sqrt(frobSq) + 1e-12;

  let x = new Float64Array(rows * cols);
  for (let i = 0; i < gradMatrix.length; i++) x[i] = gradMatrix[i]! / norm;

  const a = 3.4445;
  const b = -4.7750;
  const c = 2.0315;

  for (let k = 0; k < steps; k++) {
    if (rows <= cols) {
      // A = X X^T (rows x rows)
      const aa = new Float64Array(rows * rows);
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < rows; j++) {
          let sum = 0;
          for (let p = 0; p < cols; p++) sum += x[i * cols + p]! * x[j * cols + p]!;
          aa[i * rows + j] = sum;
        }
      }
      // B = b*A + c*A^2 (rows x rows)
      const bb = new Float64Array(rows * rows);
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < rows; j++) {
          let a2 = 0;
          for (let p = 0; p < rows; p++) a2 += aa[i * rows + p]! * aa[p * rows + j]!;
          bb[i * rows + j] = b * aa[i * rows + j]! + c * a2;
        }
      }
      // X_next = a*X + B*X
      const next = new Float64Array(rows * cols);
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          let bx = 0;
          for (let p = 0; p < rows; p++) bx += bb[i * rows + p]! * x[p * cols + j]!;
          next[i * cols + j] = a * x[i * cols + j]! + bx;
        }
      }
      x = next;
    } else {
      // A = X^T X (cols x cols)
      const aa = new Float64Array(cols * cols);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < cols; j++) {
          let sum = 0;
          for (let p = 0; p < rows; p++) sum += x[p * cols + i]! * x[p * cols + j]!;
          aa[i * cols + j] = sum;
        }
      }
      const bb = new Float64Array(cols * cols);
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < cols; j++) {
          let a2 = 0;
          for (let p = 0; p < cols; p++) a2 += aa[i * cols + p]! * aa[p * cols + j]!;
          bb[i * cols + j] = b * aa[i * cols + j]! + c * a2;
        }
      }
      const next = new Float64Array(rows * cols);
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          let xb = 0;
          for (let p = 0; p < cols; p++) xb += x[i * cols + p]! * bb[p * cols + j]!;
          next[i * cols + j] = a * x[i * cols + j]! + xb;
        }
      }
      x = next;
    }
  }

  if (ledger) {
    const cost = Math.min(1e-7 * steps * rows * cols, 0.005 * ledger.value(POOL.ATP));
    if (cost > 0) ledger.transfer(POOL.ATP, POOL.HEAT, cost);
  }

  const postSvd = jacobiSvdDense(x, rows, cols, 14);
  return {
    orthogonalized: x,
    preConditionNumber: preSvd.summary.conditionNumber,
    postConditionNumber: postSvd.summary.conditionNumber,
  };
}

/**
 * Verstraete-Cirac Certified MPS / Tensor-Train Truncation (`ERR-74` Cure).
 * Truncates `matrix` (`rows x cols`) to bond rank `chi` and returns both the discarded
 * Schmidt tail weight `delta` and the exact certified Euclidean state bound:
 *   `certifiedBound = sqrt(2 * delta / (1 + sqrt(1 - delta)))`
 * guaranteeing `||M - M_chi||_F / ||M||_F <= certifiedBound` without `sum(delta) > 1` bugs.
 */
export function certifiedMpsTruncateRank2(
  matrix: Float64Array,
  rows: number,
  cols: number,
  chi: number,
): {
  reconstructed: Float64Array;
  leftCore: Float64Array;
  rightCore: Float64Array;
  retainedSchmidt: Float64Array;
  discardedTailDelta: number;
  certifiedL2ErrorBound: number;
  actualRelativeFrobeniusError: number;
} {
  const { u, s, vt } = jacobiSvdDense(matrix, rows, cols, 24);
  const rank = s.length;
  const keep = Math.max(1, Math.min(chi, rank));

  let totalSq = 0;
  let discardedSq = 0;
  for (let k = 0; k < rank; k++) {
    const w = s[k]! * s[k]!;
    totalSq += w;
    if (k >= keep) discardedSq += w;
  }
  const delta = totalSq > 1e-24 ? Math.min(1.0, discardedSq / totalSq) : 0.0;
  const certifiedBound = Math.sqrt((2.0 * delta) / (1.0 + Math.sqrt(Math.max(0.0, 1.0 - delta))));

  const leftCore = new Float64Array(rows * keep);
  const rightCore = new Float64Array(keep * cols);
  const retainedSchmidt = new Float64Array(keep);
  const uCols = rows < cols ? rows : cols;

  for (let k = 0; k < keep; k++) {
    const rootS = Math.sqrt(s[k]!);
    retainedSchmidt[k] = s[k]!;
    for (let r = 0; r < rows; r++) {
      leftCore[r * keep + k] = u[r * uCols + k]! * rootS;
    }
    for (let c = 0; c < cols; c++) {
      rightCore[k * cols + c] = rootS * vt[k * cols + c]!;
    }
  }

  const reconstructed = new Float64Array(rows * cols);
  let diffSq = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let k = 0; k < keep; k++) {
        sum += leftCore[r * keep + k]! * rightCore[k * cols + c]!;
      }
      reconstructed[r * cols + c] = sum;
      const err = matrix[r * cols + c]! - sum;
      diffSq += err * err;
    }
  }
  const actualRelErr = totalSq > 1e-24 ? Math.sqrt(diffSq / totalSq) : 0.0;

  return {
    reconstructed,
    leftCore,
    rightCore,
    retainedSchmidt,
    discardedTailDelta: delta,
    certifiedL2ErrorBound: certifiedBound,
    actualRelativeFrobeniusError: actualRelErr,
  };
}

/**
 * Titans Surprise-Momentum Neural Long-Term Memory (Behrouz et al. 2025/2026):
 *   `S_t = eta_t * S_{t-1} - theta_t * grad_M ||M_{t-1} k_t - v_t||_2^2`
 *   `M_t = (1 - alpha_t) * M_{t-1} + S_t`
 * Surprise magnitude gates retention so unexpected causal events persist across long horizons.
 */
export class TitansNeuralMemory {
  readonly dim: number;
  readonly ledger: EnergyLedger;
  readonly memory: Float64Array;
  readonly surpriseMomentum: Float64Array;
  lastSurpriseNorm = 0;

  constructor(ledger: EnergyLedger, dim = 16) {
    this.ledger = ledger;
    this.dim = dim;
    this.memory = new Float64Array(dim * dim);
    this.surpriseMomentum = new Float64Array(dim * dim);
  }

  observeAndConsolidate(
    key: ArrayLike<number>,
    value: ArrayLike<number>,
    etaMomentum = 0.65,
    thetaLr = 0.42,
    baseForget = 0.04,
  ): { predicted: Float64Array; surpriseNorm: number } {
    const d = this.dim;
    let kNormSq = 0;
    for (let j = 0; j < d; j++) kNormSq += key[j]! * key[j]!;
    const kScale = 1.0 / Math.sqrt(Math.max(1e-12, kNormSq));

    const kHat = new Float64Array(d);
    for (let j = 0; j < d; j++) kHat[j] = key[j]! * kScale;

    const predicted = new Float64Array(d);
    let errSq = 0;
    for (let i = 0; i < d; i++) {
      let sum = 0;
      for (let j = 0; j < d; j++) sum += this.memory[i * d + j]! * kHat[j]!;
      predicted[i] = sum;
      const diff = sum - value[i]!;
      errSq += diff * diff;
    }

    const surprise = Math.sqrt(errSq);
    this.lastSurpriseNorm = surprise;
    // High surprise suppresses forgetting of the incoming momentum update
    const alphaForget = baseForget * expDet(-0.85 * surprise);

    for (let i = 0; i < d; i++) {
      const residual = predicted[i]! - value[i]!;
      for (let j = 0; j < d; j++) {
        const idx = i * d + j;
        const grad = 2.0 * residual * kHat[j]!;
        const sNext = etaMomentum * this.surpriseMomentum[idx]! - thetaLr * grad;
        this.surpriseMomentum[idx] = sNext;
        this.memory[idx] = (1.0 - alphaForget) * this.memory[idx]! + sNext;
      }
    }

    const cost = Math.min(2e-7 * d, 0.002 * this.ledger.value(POOL.ATP));
    if (cost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
    return { predicted, surpriseNorm: surprise };
  }

  query(key: ArrayLike<number>): Float64Array {
    const d = this.dim;
    let kNormSq = 0;
    for (let j = 0; j < d; j++) kNormSq += key[j]! * key[j]!;
    const kScale = 1.0 / Math.sqrt(Math.max(1e-12, kNormSq));
    const out = new Float64Array(d);
    for (let i = 0; i < d; i++) {
      let sum = 0;
      for (let j = 0; j < d; j++) sum += this.memory[i * d + j]! * (key[j]! * kScale);
      out[i] = sum;
    }
    return out;
  }
}

/**
 * Gated DeltaNet Householder Erasure-Write Fast-Weight Memory (2025/2026):
 *   `W_t = alpha_t * W_{t-1} * (I - beta_t * k_hat * k_hat^T) + beta_t * v_t * k_hat^T`
 * Performs exact rank-1 erasure along key `k_hat` before writing `v_t`, eliminating
 * catastrophic key-overwrite interference that plagues additive linear attention.
 */
export class GatedDeltaNetMemory {
  readonly dim: number;
  readonly ledger: EnergyLedger;
  readonly weights: Float64Array;

  constructor(ledger: EnergyLedger, dim = 16) {
    this.ledger = ledger;
    this.dim = dim;
    this.weights = new Float64Array(dim * dim);
  }

  write(key: ArrayLike<number>, value: ArrayLike<number>, alphaDecay = 0.995, betaGate = 1.0): void {
    const d = this.dim;
    let kNormSq = 0;
    for (let j = 0; j < d; j++) kNormSq += key[j]! * key[j]!;
    const invNorm = 1.0 / Math.sqrt(Math.max(1e-12, kNormSq));
    const kHat = new Float64Array(d);
    for (let j = 0; j < d; j++) kHat[j] = key[j]! * invNorm;

    // Compute u = W_{t-1} * kHat
    const wk = new Float64Array(d);
    for (let i = 0; i < d; i++) {
      let sum = 0;
      for (let j = 0; j < d; j++) sum += this.weights[i * d + j]! * kHat[j]!;
      wk[i] = sum;
    }

    for (let i = 0; i < d; i++) {
      const erasePlusWrite = betaGate * value[i]! - alphaDecay * betaGate * wk[i]!;
      for (let j = 0; j < d; j++) {
        const idx = i * d + j;
        this.weights[idx] = alphaDecay * this.weights[idx]! + erasePlusWrite * kHat[j]!;
      }
    }

    const cost = Math.min(1.5e-7 * d, 0.002 * this.ledger.value(POOL.ATP));
    if (cost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
  }

  read(key: ArrayLike<number>): Float64Array {
    const d = this.dim;
    let kNormSq = 0;
    for (let j = 0; j < d; j++) kNormSq += key[j]! * key[j]!;
    const invNorm = 1.0 / Math.sqrt(Math.max(1e-12, kNormSq));
    const out = new Float64Array(d);
    for (let i = 0; i < d; i++) {
      let sum = 0;
      for (let j = 0; j < d; j++) sum += this.weights[i * d + j]! * (key[j]! * invNorm);
      out[i] = sum;
    }
    return out;
  }
}

/**
 * RWKV-7 "Goose" Generalized Non-Diagonal Vector-State Cell (2025/2026):
 *   `S_t = S_{t-1} * (diag(w_t) - kappa_hat * (a_t .* kappa_hat)^T) + v_t * k_t^T`
 * Capable of exact `S_5` non-commutative group / permutation state tracking beyond `TC^0` diagonal SSMs!
 */
export class Rwkv7GooseStateCell {
  readonly dim: number;
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;

  constructor(ledger: EnergyLedger, dim = 5) {
    this.ledger = ledger;
    this.dim = dim;
    this.state = new Float64Array(dim * dim);
    for (let i = 0; i < dim; i++) this.state[i * dim + i] = 1.0;
  }

  /**
   * Advances state with decay vector `wDecay`, removal direction `kappa`, in-context learning rate `aGate`,
   * and outer-product injection `v * k^T`. Setting `wDecay = 1, aGate = 2, v = 0` executes an exact
   * Householder reflection `I - 2 * kappa_hat * kappa_hat^T`, generating full `S_n` transpositions!
   */
  step(
    wDecay: ArrayLike<number>,
    kappa: ArrayLike<number>,
    aGate: ArrayLike<number>,
    vVec: ArrayLike<number>,
    kVec: ArrayLike<number>,
  ): Float64Array {
    const d = this.dim;
    let kapSq = 0;
    for (let j = 0; j < d; j++) kapSq += kappa[j]! * kappa[j]!;
    const kapInv = kapSq > 1e-14 ? 1.0 / Math.sqrt(kapSq) : 0.0;
    const kapHat = new Float64Array(d);
    for (let j = 0; j < d; j++) kapHat[j] = kappa[j]! * kapInv;

    const next = new Float64Array(d * d);
    for (let i = 0; i < d; i++) {
      let sDotKap = 0;
      for (let m = 0; m < d; m++) sDotKap += this.state[i * d + m]! * kapHat[m]!;
      for (let j = 0; j < d; j++) {
        const diagPart = this.state[i * d + j]! * wDecay[j]!;
        const rank1Removal = sDotKap * (aGate[j]! * kapHat[j]!);
        next[i * d + j] = diagPart - rank1Removal + vVec[i]! * kVec[j]!;
      }
    }
    this.state.set(next);
    const cost = Math.min(1e-7 * d * d, 0.002 * this.ledger.value(POOL.ATP));
    if (cost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
    return next;
  }

  /** Composes an exact transposition `(idxA <-> idxB)` via RWKV-7 Householder state transition. */
  applyTransposition(idxA: number, idxB: number): void {
    if (idxA === idxB) return;
    const d = this.dim;
    const w = new Float64Array(d).fill(1.0);
    const kap = new Float64Array(d);
    kap[idxA] = 1.0;
    kap[idxB] = -1.0;
    const a = new Float64Array(d).fill(2.0);
    const zero = new Float64Array(d);
    this.step(w, kap, a, zero, zero);
  }
}

/**
 * Monarch Structured Block-Butterfly Layer (`M = P * L * P^T * R`, `dim = p * p`):
 * Replaces dense `N^2` matrices (`O(N^2)`) with two block-diagonal matrices interleaved with
 * stride permutations (`2 * N^(3/2)` parameters & FLOPs!).
 */
export class MonarchButterflyLayer {
  readonly blockSize: number;
  readonly dim: number;
  readonly leftBlocks: Float64Array;  // p blocks of (p x p) -> p^3 params
  readonly rightBlocks: Float64Array; // p blocks of (p x p) -> p^3 params

  constructor(blockSize = 4, seed = 314) {
    this.blockSize = blockSize;
    this.dim = blockSize * blockSize;
    const p3 = blockSize * blockSize * blockSize;
    this.leftBlocks = new Float64Array(p3);
    this.rightBlocks = new Float64Array(p3);
    const rng = new RandomStream(seed, DOMAIN.ENTITY, 41);
    const scale = 1.0 / Math.sqrt(blockSize);
    for (let i = 0; i < p3; i++) {
      this.leftBlocks[i] = (rng.uniform() * 2.0 - 1.0) * scale;
      this.rightBlocks[i] = (rng.uniform() * 2.0 - 1.0) * scale;
    }
  }

  get parameterCount(): number {
    return this.leftBlocks.length + this.rightBlocks.length;
  }

  get denseEquivalentParameterCount(): number {
    return this.dim * this.dim;
  }

  forward(x: ArrayLike<number>): Float64Array {
    const p = this.blockSize;
    const u1 = new Float64Array(this.dim);
    // 1. Block-diagonal R
    for (let b = 0; b < p; b++) {
      const bOff = b * p * p;
      const vOff = b * p;
      for (let r = 0; r < p; r++) {
        let sum = 0;
        for (let c = 0; c < p; c++) sum += this.rightBlocks[bOff + r * p + c]! * x[vOff + c]!;
        u1[vOff + r] = sum;
      }
    }
    // 2. Stride permutation P^T: (b, r) -> (r, b)
    const u2 = new Float64Array(this.dim);
    for (let b = 0; b < p; b++) {
      for (let r = 0; r < p; r++) {
        u2[r * p + b] = u1[b * p + r]!;
      }
    }
    // 3. Block-diagonal L
    const u3 = new Float64Array(this.dim);
    for (let b = 0; b < p; b++) {
      const bOff = b * p * p;
      const vOff = b * p;
      for (let r = 0; r < p; r++) {
        let sum = 0;
        for (let c = 0; c < p; c++) sum += this.leftBlocks[bOff + r * p + c]! * u2[vOff + c]!;
        u3[vOff + r] = sum;
      }
    }
    // 4. Inverse stride permutation P
    const out = new Float64Array(this.dim);
    for (let b = 0; b < p; b++) {
      for (let r = 0; r < p; r++) {
        out[b * p + r] = u3[r * p + b]!;
      }
    }
    return out;
  }
}

/** Unbiased Keyed Stochastic Rounding into `Int8` `[-127, 127]` preventing sub-LSB plasticity freeze. */
export function keyedStochasticRoundInt8(xScaled: number, rng: RandomStream): number {
  const clamped = Math.max(-127, Math.min(127, xScaled));
  const fl = Math.floor(clamped);
  const frac = clamped - fl;
  const rounded = rng.uniform() < frac ? fl + 1 : fl;
  return Math.max(-127, Math.min(127, rounded));
}

/** Hyperbolic Poincaré-Disk Möbius Gyrovector Addition `x (+) y` for curvature `-c` (`c > 0`). */
export function poincareMobiusAdd(
  x: readonly [number, number],
  y: readonly [number, number],
  curvatureC = 1.0,
): [number, number] {
  const x2 = x[0] * x[0] + x[1] * x[1];
  const y2 = y[0] * y[0] + y[1] * y[1];
  const xy = x[0] * y[0] + x[1] * y[1];
  const denom = Math.max(1e-12, 1.0 + 2.0 * curvatureC * xy + curvatureC * curvatureC * x2 * y2);
  const coefX = 1.0 + 2.0 * curvatureC * xy + curvatureC * y2;
  const coefY = 1.0 - curvatureC * x2;
  let rx = (coefX * x[0] + coefY * y[0]) / denom;
  let ry = (coefX * x[1] + coefY * y[1]) / denom;
  const maxR = (1.0 - 1e-6) / Math.sqrt(curvatureC);
  const r = Math.sqrt(rx * rx + ry * ry);
  if (r > maxR) {
    rx = (rx / r) * maxR;
    ry = (ry / r) * maxR;
  }
  return [rx, ry];
}

/** Exact Poincaré-Disk Hyperbolic Geodesic Distance `d_D(x, y)`. */
export function poincareGeodesicDistance(
  x: readonly [number, number],
  y: readonly [number, number],
  curvatureC = 1.0,
): number {
  const dx = x[0] - y[0];
  const dy = x[1] - y[1];
  const sqDiff = dx * dx + dy * dy;
  const x2 = x[0] * x[0] + x[1] * x[1];
  const y2 = y[0] * y[0] + y[1] * y[1];
  const denom = Math.max(1e-12, (1.0 - curvatureC * x2) * (1.0 - curvatureC * y2));
  const arg = 1.0 + (2.0 * curvatureC * sqDiff) / denom;
  // arcosh(u) = ln(u + sqrt(u^2 - 1))
  const u = Math.max(1.0, arg);
  return logDet(u + Math.sqrt(Math.max(0.0, u * u - 1.0))) / Math.sqrt(curvatureC);
}

/**
 * Combinatorial Hodge-Helmholtz Decomposition on a Complete Directed Edge Flow `flow` (`n x n` skew-symmetric):
 * Decomposes `flow_{ij} = grad_{ij} + curl_{ij}` where `grad_{ij} = phi_j - phi_i` is conservative
 * (acyclic potential) and `curl_{ij}` is pure cyclic circulation (detecting non-transitive / limit-cycle traps!).
 */
export function combinatorialHodgeDecompose(
  skewEdgeFlow: Float64Array,
  nodeCount: number,
): {
  nodePotential: Float64Array;
  gradientComponent: Float64Array;
  curlComponent: Float64Array;
  curlEnergyRatio: number;
} {
  // For unweighted K_n, L_0^+ div(f): phi_j = (1 / n) * sum_i flow_{ij} (with sum_j phi_j = 0)
  const phi = new Float64Array(nodeCount);
  for (let j = 0; j < nodeCount; j++) {
    let incoming = 0;
    for (let i = 0; i < nodeCount; i++) {
      incoming += skewEdgeFlow[i * nodeCount + j]!;
    }
    phi[j] = incoming / Math.max(1, nodeCount);
  }

  const grad = new Float64Array(nodeCount * nodeCount);
  const curl = new Float64Array(nodeCount * nodeCount);
  let totalSq = 0;
  let curlSq = 0;

  for (let i = 0; i < nodeCount; i++) {
    for (let j = 0; j < nodeCount; j++) {
      const idx = i * nodeCount + j;
      const f = skewEdgeFlow[idx]!;
      const g = phi[j]! - phi[i]!;
      const c = f - g;
      grad[idx] = g;
      curl[idx] = c;
      totalSq += f * f;
      curlSq += c * c;
    }
  }

  return {
    nodePotential: phi,
    gradientComponent: grad,
    curlComponent: curl,
    curlEnergyRatio: totalSq > 1e-18 ? curlSq / totalSq : 0.0,
  };
}

export interface ExuviaArtifact {
  readonly shedIndex: number;
  readonly simHashHex: string;
  readonly curlRatioAtShed: number;
  readonly escapeDirection: Float64Array;
  readonly position2d: readonly [number, number];
}

/**
 * NESTOR 23-Rung Adaptive Precision + Bicursive Self Sync (`BSS`: `RSR` + `DSD`) +
 * `DSD-24` Modified Gram-Schmidt Nullspace Escape & `Exuvia` Shedding Governor.
 */
export class NestorPrecisionAndBssGovernor {
  readonly ledger: EnergyLedger;
  readonly stateDim: number;
  activeRung = 10; // starts at INT8_Q8
  activeMotifCount = 8.0;
  lastShadowDivergence = 0;
  lastPrecisionDemand = 0;
  private readonly banishedSubspace: Float64Array[] = [];
  private readonly recentSimHashes: string[] = [];
  readonly shedExuvia: ExuviaArtifact[] = [];

  constructor(ledger: EnergyLedger, stateDim = 8) {
    this.ledger = ledger;
    this.stateDim = stateDim;
  }

  /**
   * Evaluates NESTOR Precision Demand `D(theta)` & Shadow Divergence `||Phi_hi - Phi_lo||_2`,
   * promoting up the 23-rung ladder on surprise/divergence spikes and demoting under NREM/Zenkai consolidation.
   */
  stepAdaptivePrecision(
    tensorSlice: ArrayLike<number>,
    gradNorm: number,
    lifetimeOverWashout: number,
    consolidatingSleep: boolean,
  ): NestorRungSpec {
    const curSpec = NESTOR_23_RUNG_LADDER[this.activeRung - 1]!;
    const hiSpec = NESTOR_23_RUNG_LADDER[Math.min(22, this.activeRung + 3)]!;

    let shadowSq = 0;
    const len = tensorSlice.length;
    for (let i = 0; i < len; i++) {
      const v = tensorSlice[i]!;
      const qLo = applyPrecisionSubstrate(curSpec.mappedSubstrateId, v, 0.37);
      const qHi = applyPrecisionSubstrate(hiSpec.mappedSubstrateId, v, 0.37);
      const diff = qHi - qLo;
      shadowSq += diff * diff;
    }
    const sigmaQ = Math.sqrt(shadowSq / Math.max(1, len));
    this.lastShadowDivergence = sigmaQ;
    const demand = gradNorm * (0.05 + sigmaQ) * Math.max(0.25, lifetimeOverWashout);
    this.lastPrecisionDemand = demand;

    if (demand > 0.14 && this.activeRung < 20) {
      const jump = demand > 0.45 ? 3 : 1;
      this.activeRung = Math.min(20, this.activeRung + jump);
    } else if (consolidatingSleep && demand < 0.04 && this.activeRung > 5) {
      this.activeRung = Math.max(5, this.activeRung - 1);
    }

    const activeSpec = NESTOR_23_RUNG_LADDER[this.activeRung - 1]!;
    const bitAtpCost = Math.min(1e-8 * activeSpec.bitsPerParam * len, 0.001 * this.ledger.value(POOL.ATP));
    if (bitAtpCost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, bitAtpCost);
    return activeSpec;
  }

  /**
   * Integrates the Bicursive Self Sync (`BSS`, `Eqs. 22-23`) motif population ODE:
   *   `dN/dt = r_+ - r_-`
   * balancing Recursive Self Replication (`RSR`) on high surprise against Decursive Self Deduplication (`DSD`) on redundancy.
   */
  stepBicursiveSelfSync(
    dt: number,
    behavioralDiversity: number,
    worldModelSurprise: number,
    instabilityRate: number,
    motifRedundancy: number,
    budgetUtilization: number,
  ): { activeMotifs: number; rPlusBirth: number; rMinusMerge: number } {
    const targetDiversity = 0.65;
    const targetRedundancy = 0.22;
    const uClamped = Math.max(0, Math.min(1.2, budgetUtilization));
    const headroom = Math.max(0, 1.0 - uClamped);

    const drivePlus = Math.max(0, 1.1 * (targetDiversity - behavioralDiversity) + 0.9 * worldModelSurprise - 0.7 * instabilityRate);
    const rPlus = 1.4 * drivePlus * headroom;

    const driveMinus = Math.max(0, 1.5 * (motifRedundancy - targetRedundancy) + 0.85 * uClamped * uClamped);
    const rMinus = 1.3 * driveMinus;

    this.activeMotifCount = Math.max(2.0, Math.min(32.0, this.activeMotifCount + dt * (rPlus - rMinus)));
    return { activeMotifs: this.activeMotifCount, rPlusBirth: rPlus, rMinusMerge: rMinus };
  }

  /**
   * Detects behavioral limit-cycle stalls via SimHash-64 + Hodge curl ratio and computes an
   * orthogonal Modified Gram-Schmidt escape vector in `U_ban^perp`, shedding a physical `Exuvia` shell!
   */
  detectCycleAndEscape(
    stateVec: ArrayLike<number>,
    skewTransitionFlow: Float64Array,
    flowNodes: number,
    pos2d: readonly [number, number],
    rng: RandomStream,
  ): { trapped: boolean; escapeVector: Float64Array; exuviaShed?: ExuviaArtifact } {
    // Compute deterministic SimHash-16 signature of current normalized state
    let bits = 0;
    const n = Math.min(this.stateDim, stateVec.length);
    for (let i = 0; i < n; i++) {
      const proj = stateVec[i]! + 0.35 * stateVec[(i + 1) % n]!;
      if (proj >= 0) bits |= (1 << (i & 15));
    }
    const hashHex = (bits >>> 0).toString(16).padStart(4, '0');
    const repeatHits = this.recentSimHashes.filter(h => h === hashHex).length;
    this.recentSimHashes.push(hashHex);
    if (this.recentSimHashes.length > 16) this.recentSimHashes.shift();

    const hodge = combinatorialHodgeDecompose(skewTransitionFlow, flowNodes);
    const trapped = repeatHits >= 2 || hodge.curlEnergyRatio > 0.62;

    if (!trapped) {
      return { trapped: false, escapeVector: new Float64Array(this.stateDim) };
    }

    // Add current state direction to banished subspace (bounded ring of 4 vectors)
    const curDir = new Float64Array(this.stateDim);
    let curNormSq = 0;
    for (let i = 0; i < this.stateDim; i++) {
      const v = i < stateVec.length ? stateVec[i]! : 0;
      curDir[i] = v;
      curNormSq += v * v;
    }
    if (curNormSq > 1e-14) {
      const inv = 1.0 / Math.sqrt(curNormSq);
      for (let i = 0; i < this.stateDim; i++) curDir[i] *= inv;
      this.banishedSubspace.push(curDir);
      if (this.banishedSubspace.length > Math.max(1, this.stateDim - 2)) {
        this.banishedSubspace.shift();
      }
    }

    // Generate candidate probe and project into U_ban^perp via two-pass Modified Gram-Schmidt
    const esc = new Float64Array(this.stateDim);
    for (let i = 0; i < this.stateDim; i++) esc[i] = rng.uniform() * 2.0 - 1.0;
    for (let pass = 0; pass < 2; pass++) {
      for (const bVec of this.banishedSubspace) {
        let dot = 0;
        for (let i = 0; i < this.stateDim; i++) dot += esc[i]! * bVec[i]!;
        for (let i = 0; i < this.stateDim; i++) esc[i] -= dot * bVec[i]!;
      }
    }
    let escNormSq = 0;
    for (let i = 0; i < this.stateDim; i++) escNormSq += esc[i]! * esc[i]!;
    const escInv = escNormSq > 1e-14 ? 1.0 / Math.sqrt(escNormSq) : 1.0;
    for (let i = 0; i < this.stateDim; i++) esc[i] = escNormSq > 1e-14 ? esc[i]! * escInv : (i === 0 ? 1.0 : 0.0);

    const exuvia: ExuviaArtifact = {
      shedIndex: this.shedExuvia.length + 1,
      simHashHex: hashHex,
      curlRatioAtShed: hodge.curlEnergyRatio,
      escapeDirection: esc,
      position2d: [pos2d[0], pos2d[1]],
    };
    this.shedExuvia.push(exuvia);
    return { trapped: true, escapeVector: esc, exuviaShed: exuvia };
  }
}

export interface WorkbenchCheckpoint {
  readonly sha256: string;
  readonly weights: Float64Array;
  readonly biases: Float64Array;
  readonly embeddingsPoincare: Float64Array;
  readonly activeRung: number;
}

/**
 * Direct Live Weight-Space, Bias, Precision, Tensor & Poincaré Embedding Workbench:
 * Enables direct programmatic & interactive surgical manipulation of weights, biases,
 * task vectors, Muon orthogonalization, MPS compression, and Poincaré embeddings with
 * strict `||W||_2 <= 0.99` spectral safety and 0-bit SHA-256 rollback!
 */
export class WeightSpaceTensorWorkbench {
  readonly ledger: EnergyLedger;
  readonly dim: number;
  readonly weights: Float64Array;
  readonly biases: Float64Array;
  readonly embeddingsPoincare: Float64Array; // dim pairs (x, y) in unit disk
  activePrecisionRung = 15; // BFLOAT16
  private readonly history: WorkbenchCheckpoint[] = [];

  constructor(ledger: EnergyLedger, dim = 8, seed = 206) {
    this.ledger = ledger;
    this.dim = dim;
    this.weights = new Float64Array(dim * dim);
    this.biases = new Float64Array(dim);
    this.embeddingsPoincare = new Float64Array(dim * 2);

    const rng = new RandomStream(seed, DOMAIN.ENTITY, 55);
    for (let i = 0; i < dim; i++) {
      this.biases[i] = (rng.uniform() - 0.5) * 0.12;
      const angle = (6.283185307179586 * i) / dim;
      const rad = 0.25 + 0.35 * rng.uniform();
      this.embeddingsPoincare[i * 2] = rad * cosDet(angle);
      this.embeddingsPoincare[i * 2 + 1] = rad * sinDet(angle);
      for (let j = 0; j < dim; j++) {
        this.weights[i * dim + j] = (rng.uniform() * 2.0 - 1.0) * (0.45 / Math.sqrt(dim));
      }
    }
    this.clampSpectralNorm(0.99);
    this.saveCheckpoint();
  }

  stateSha256(): string {
    const buf = new Float64Array(this.weights.length + this.biases.length + this.embeddingsPoincare.length + 1);
    let off = 0;
    buf.set(this.weights, off); off += this.weights.length;
    buf.set(this.biases, off); off += this.biases.length;
    buf.set(this.embeddingsPoincare, off); off += this.embeddingsPoincare.length;
    buf[off] = this.activePrecisionRung;
    return sha256Hex(new Uint8Array(buf.buffer));
  }

  saveCheckpoint(): WorkbenchCheckpoint {
    const cp: WorkbenchCheckpoint = {
      sha256: this.stateSha256(),
      weights: new Float64Array(this.weights),
      biases: new Float64Array(this.biases),
      embeddingsPoincare: new Float64Array(this.embeddingsPoincare),
      activeRung: this.activePrecisionRung,
    };
    this.history.push(cp);
    if (this.history.length > 16) this.history.shift();
    return cp;
  }

  rollbackToCheckpoint(indexFromEnd = 0): string {
    const targetIdx = Math.max(0, this.history.length - 1 - indexFromEnd);
    const cp = this.history[targetIdx]!;
    this.weights.set(cp.weights);
    this.biases.set(cp.biases);
    this.embeddingsPoincare.set(cp.embeddingsPoincare);
    this.activePrecisionRung = cp.activeRung;
    return this.stateSha256();
  }

  spectralNorm(): number {
    return jacobiSvdDense(this.weights, this.dim, this.dim, 16).summary.sigmaMax;
  }

  clampSpectralNorm(maxSigma = 0.99): number {
    const svd = jacobiSvdDense(this.weights, this.dim, this.dim, 16);
    if (svd.summary.sigmaMax > maxSigma && svd.summary.sigmaMax > 1e-12) {
      const scale = maxSigma / svd.summary.sigmaMax;
      for (let i = 0; i < this.weights.length; i++) this.weights[i] *= scale;
      return maxSigma;
    }
    return svd.summary.sigmaMax;
  }

  /** Applies Orthogonalized Task-Vector Arithmetic (`W <- W + alpha * orth(tau_pos) - beta * orth(tau_neg)`). */
  applyOrthogonalTaskVectors(
    positiveTaskVec: Float64Array,
    negativeTaskVec: Float64Array,
    alphaGain = 0.25,
    betaSuppress = 0.20,
  ): { postSpectralNorm: number; orthogonalityCosine: number } {
    // Gram-Schmidt project positiveTaskVec orthogonal to negativeTaskVec so subtracting negative doesn't erase positive!
    let negNormSq = 0;
    let dot = 0;
    for (let i = 0; i < this.weights.length; i++) {
      negNormSq += negativeTaskVec[i]! * negativeTaskVec[i]!;
      dot += positiveTaskVec[i]! * negativeTaskVec[i]!;
    }
    const cleanPos = new Float64Array(this.weights.length);
    const projScale = negNormSq > 1e-14 ? dot / negNormSq : 0.0;
    let cleanNormSq = 0;
    let residDot = 0;
    for (let i = 0; i < this.weights.length; i++) {
      cleanPos[i] = positiveTaskVec[i]! - projScale * negativeTaskVec[i]!;
      cleanNormSq += cleanPos[i]! * cleanPos[i]!;
      residDot += cleanPos[i]! * negativeTaskVec[i]!;
    }
    const orthCos = (cleanNormSq > 1e-16 && negNormSq > 1e-16)
      ? Math.abs(residDot) / Math.sqrt(cleanNormSq * negNormSq)
      : 0.0;

    for (let i = 0; i < this.weights.length; i++) {
      this.weights[i] += alphaGain * cleanPos[i]! - betaSuppress * negativeTaskVec[i]!;
    }
    const postSigma = this.clampSpectralNorm(0.99);
    const cost = Math.min(2e-7 * this.weights.length, 0.002 * this.ledger.value(POOL.ATP));
    if (cost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
    return { postSpectralNorm: postSigma, orthogonalityCosine: orthCos };
  }

  /** Evaluates forward activation `tanh(Q_rung(W) * x + b)` and shifts Poincaré focus via Möbius gyrovector step. */
  forwardWithPrecision(input: ArrayLike<number>): Float64Array {
    const spec = NESTOR_23_RUNG_LADDER[Math.max(0, Math.min(22, this.activePrecisionRung - 1))]!;
    const out = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) {
      let sum = applyPrecisionSubstrate(spec.mappedSubstrateId, this.biases[i]!, 0.5);
      for (let j = 0; j < this.dim; j++) {
        const qw = applyPrecisionSubstrate(spec.mappedSubstrateId, this.weights[i * this.dim + j]!, 0.31);
        sum += qw * (j < input.length ? input[j]! : 0);
      }
      out[i] = tanhDet(sum);
    }
    // Coupled hyperbolic focus drift on neuron 0..1
    if (this.dim >= 2) {
      const moved = poincareMobiusAdd(
        [this.embeddingsPoincare[0]!, this.embeddingsPoincare[1]!],
        [0.03 * out[0]!, 0.03 * out[1]!],
        1.0,
      );
      this.embeddingsPoincare[0] = moved[0];
      this.embeddingsPoincare[1] = moved[1];
    }
    const angle0 = atan2Det(this.embeddingsPoincare[1]!, this.embeddingsPoincare[0]!);
    out[0] = tanhDet(out[0]! + 0.05 * sigmoidDet(angle0));
    return out;
  }
}
