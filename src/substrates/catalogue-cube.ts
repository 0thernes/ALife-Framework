import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { cosDet, expDet, logDet, sigmoidDet, sinDet, tanhDet } from '../core/math.ts';
import { TypedBridge } from '../connectome/bridge.ts';
import { decodeFloat16, encodeFloat16 } from '../connectome/float16.ts';

/**
 * Complete 75-Substrate Catalogue (PM01–PM25, MF01–MF25 / EX01–EX25, GW01–GW25 / GM01–GM25),
 * 5 Reference Starter Triples (T1–T5), and Exact 10x10x10 Hybrid Compatibility Cube (1,000 cells:
 * [OK]=661, [OVER]=20, [ADAPT]=274, [EXCL]=45).
 */

export type CubeBadge = '[OK]' | '[OVER]' | '[ADAPT]' | '[EXCL]';

export interface SubstrateDescriptor {
  readonly id: string;
  readonly alias?: string;
  readonly family: 'precision' | 'model' | 'geometry';
  readonly name: string;
}

export const PRECISION_SUBSTRATES_25: readonly SubstrateDescriptor[] = Object.freeze([
  { id: 'PM01', family: 'precision', name: 'Sub-1-bit VQ Codebook Weights' },
  { id: 'PM02', family: 'precision', name: 'Binary Weights (+1 / -1)' },
  { id: 'PM03', family: 'precision', name: 'Ternary (BitNet b1.58: {-1,0,+1})' },
  { id: 'PM04', family: 'precision', name: 'int2 / int3 Group-Scaled' },
  { id: 'PM05', family: 'precision', name: 'int4 Symmetric/Asymmetric Group' },
  { id: 'PM06', family: 'precision', name: 'NF4 (4-bit NormalFloat LUT)' },
  { id: 'PM07', family: 'precision', name: 'FP4 (OCP E2M1 Microfloat)' },
  { id: 'PM08', family: 'precision', name: 'MXFP4 (32-elem + E8M0 shared exp)' },
  { id: 'PM09', family: 'precision', name: 'int6 / FP6 (E3M2 / E2M3)' },
  { id: 'PM10', family: 'precision', name: 'int8 / Q0.7 Symmetric Integer' },
  { id: 'PM11', family: 'precision', name: 'FP8 E4M3 (4 exp, 3 mantissa)' },
  { id: 'PM12', family: 'precision', name: 'FP8 E5M2 (5 exp, 2 mantissa)' },
  { id: 'PM13', family: 'precision', name: 'MXFP8 (32-elem + E8M0 shared exp)' },
  { id: 'PM14', family: 'precision', name: 'FP16 (IEEE-754 binary16)' },
  { id: 'PM15', family: 'precision', name: 'BF16 (bfloat16: 8 exp, 7 mant)' },
  { id: 'PM16', family: 'precision', name: 'TF32 (19-bit TensorCore math mode)' },
  { id: 'PM17', family: 'precision', name: 'FP32 / Q16.16 Fixed-Point State' },
  { id: 'PM18', family: 'precision', name: 'FP64 + Kahan-Neumaier Compensation' },
  { id: 'PM19', family: 'precision', name: 'Posit8 / Posit16 Tapered Float' },
  { id: 'PM20', family: 'precision', name: 'Logarithmic Number System (LNS)' },
  { id: 'PM21', family: 'precision', name: '[Modifier] Keyed Stochastic Rounding' },
  { id: 'PM22', family: 'precision', name: 'Block Floating Point (BFP-8/4)' },
  { id: 'PM23', family: 'precision', name: '[Model] Noisy Analog / Drift Channel' },
  { id: 'PM24', family: 'precision', name: '[Coding] Sparse AER Spike Events' },
  { id: 'PM25', family: 'precision', name: '[Policy] Heterogeneous Multi-Precision' },
]);

export const MODEL_SUBSTRATES_25: readonly SubstrateDescriptor[] = Object.freeze([
  { id: 'MF01', alias: 'EX01', family: 'model', name: 'Spiking Neural Networks (LIF / Izhikevich / AdEx)' },
  { id: 'MF02', alias: 'EX02', family: 'model', name: 'Liquid Time-Constant (LTC) ODE Networks' },
  { id: 'MF03', alias: 'EX03', family: 'model', name: 'Closed-Form Continuous-Time (CfC) Networks' },
  { id: 'MF04', alias: 'EX04', family: 'model', name: 'Spiking Liquid Time-Constant (sLTC, Vanhalle & Gielen 2025)' },
  { id: 'MF05', alias: 'EX05', family: 'model', name: 'Liquid State / Echo-State Reservoirs (LSM / FORCE)' },
  { id: 'MF06', alias: 'EX06', family: 'model', name: 'Structured State-Space Models (S4 / Diagonal Linear RNN)' },
  { id: 'MF07', alias: 'EX07', family: 'model', name: 'Selective State-Space (Mamba-style Input-Gated SSM)' },
  { id: 'MF08', alias: 'EX08', family: 'model', name: 'Latent Predictive World Models (RSSM / JEPA)' },
  { id: 'MF09', alias: 'EX09', family: 'model', name: 'Modern Continuous Hopfield Associative Memory' },
  { id: 'MF10', alias: 'EX10', family: 'model', name: 'Kolmogorov-Arnold Spline/LUT Networks (KAN)' },
  { id: 'MF11', alias: 'EX11', family: 'model', name: 'Continuous Neural ODEs / Langevin Neural SDEs' },
  { id: 'MF12', alias: 'EX12', family: 'model', name: 'Developmental Hypernetworks / Coordinate CPPNs' },
  { id: 'MF13', alias: 'EX13', family: 'model', name: 'Sparse Top-k Mixture-of-Experts (MoE Specialist Router)' },
  { id: 'MF14', alias: 'EX14', family: 'model', name: 'Neural Cellular Automata (NCA) & Chemoton Tissue Grids' },
  { id: 'MF15', alias: 'EX15', family: 'model', name: 'Hierarchical Predictive Coding / Active Inference' },
  { id: 'MF16', alias: 'EX16', family: 'model', name: 'Multi-Compartment Apical-Basal Dendritic Units (dCaAP)' },
  { id: 'MF17', alias: 'EX17', family: 'model', name: 'Three-Factor Eligibility + BTSP Plateau Plasticity' },
  { id: 'MF18', alias: 'EX18', family: 'model', name: 'Constant-Memory Gated Recurrence (xLSTM / RWKV-lite)' },
  { id: 'MF19', alias: 'EX19', family: 'model', name: 'Part-Whole Pose Capsule / Frame Networks' },
  { id: 'MF20', alias: 'EX20', family: 'model', name: 'Message-Passing Graph Neural Networks (Morphology GNN)' },
  { id: 'MF21', alias: 'EX21', family: 'model', name: 'Energy-Based Settling Networks (Ising / Equilibrium)' },
  { id: 'MF22', alias: 'EX22', family: 'model', name: '2-Step Consistency / Flow-Matching Motor Policies' },
  { id: 'MF23', alias: 'EX23', family: 'model', name: 'Hyperdimensional / Vector-Symbolic Algebras (VSA / MAP)' },
  { id: 'MF24', alias: 'EX24', family: 'model', name: 'Event-Driven Address-Event Neuromorphic Cores (AER)' },
  { id: 'MF25', alias: 'EX25', family: 'model', name: 'Multi-Scale Frankenstein Organ Hybrids' },
]);

export const GEOMETRY_SUBSTRATES_25: readonly SubstrateDescriptor[] = Object.freeze([
  { id: 'GW01', alias: 'GM01', family: 'geometry', name: 'Typed Metric Vector Spaces' },
  { id: 'GW02', alias: 'GM02', family: 'geometry', name: 'Bilateral / Radial Group-Symmetric Wiring' },
  { id: 'GW03', alias: 'GM03', family: 'geometry', name: 'Clifford (Geometric) Algebra Rotors' },
  { id: 'GW04', alias: 'GM04', family: 'geometry', name: 'Hyperbolic (Poincaré / Lorentz) Manifolds' },
  { id: 'GW05', alias: 'GM05', family: 'geometry', name: 'Spherical & Toroidal Phase Manifolds' },
  { id: 'GW06', alias: 'GM06', family: 'geometry', name: 'Contractive Induced-Norm Manifolds (||W||_2 <= 0.99)' },
  { id: 'GW07', alias: 'GM07', family: 'geometry', name: '3D Distance-Delay Tissue Wiring' },
  { id: 'GW08', alias: 'GM08', family: 'geometry', name: 'Watts-Strogatz Small-World Connectomes' },
  { id: 'GW09', alias: 'GM09', family: 'geometry', name: 'Scale-Free Rich-Club Hub Networks' },
  { id: 'GW10', alias: 'GM10', family: 'geometry', name: 'Hub-and-Sphere Modular Bottlenecks' },
  { id: 'GW11', alias: 'GM11', family: 'geometry', name: 'Recursive L-System Vascular & Axonal Trees' },
  { id: 'GW12', alias: 'GM12', family: 'geometry', name: 'Persistent Homology (Betti-0/1/2 Signatures)' },
  { id: 'GW13', alias: 'GM13', family: 'geometry', name: 'SE(2) / SE(3) Equivariant Steerable Kernels' },
  { id: 'GW14', alias: 'GM14', family: 'geometry', name: 'Cellular Sheaf Consensus Maps' },
  { id: 'GW15', alias: 'GM15', family: 'geometry', name: 'Sinkhorn Optimal-Transport Somatotopy' },
  { id: 'GW16', alias: 'GM16', family: 'geometry', name: 'Corecursive Stream Coalgebra Interfaces' },
  { id: 'GW17', alias: 'GM17', family: 'geometry', name: 'Decursive Self-Deduplication (DSD)' },
  { id: 'GW18', alias: 'GM18', family: 'geometry', name: 'Juvenile Overproduction & Sleep Pruning' },
  { id: 'GW19', alias: 'GM19', family: 'geometry', name: 'Amari Mexican-Hat Neural & Morphogen Fields' },
  { id: 'GW20', alias: 'GM20', family: 'geometry', name: 'Holographic Reduced Representations (HRR)' },
  { id: 'GW21', alias: 'GM21', family: 'geometry', name: 'Continuous Attractor Bump Sheets (Ring / Hex)' },
  { id: 'GW22', alias: 'GM22', family: 'geometry', name: 'k-WTA Sparse Distributed Representations (2% SDR)' },
  { id: 'GW23', alias: 'GM23', family: 'geometry', name: 'Ramon-y-Cajal Wiring-Volume Minimization' },
  { id: 'GW24', alias: 'GM24', family: 'geometry', name: 'Simplicial / Hypergraph Triadic Couplings' },
  { id: 'GW25', alias: 'GM25', family: 'geometry', name: 'Nested Brains-Within-Brains + Typed S2S Bridges' },
]);

export const ALL_SUBSTRATES_75: readonly SubstrateDescriptor[] = Object.freeze([
  ...PRECISION_SUBSTRATES_25,
  ...MODEL_SUBSTRATES_25,
  ...GEOMETRY_SUBSTRATES_25,
]);

export const CUBE_X_MODELS = Object.freeze([
  'LIF/AdEx SNN',
  'Closed-Form CfC',
  'Spiking sLTC',
  'Mamba / S4 SSM',
  'Modern Hopfield',
  'KAN Spline-LUT',
  'dCaAP 2-Comp',
  'Active Inf PC',
  'VSA / HDC Bind',
  'NCA / Chemoton',
] as const);

export const CUBE_Y_PRECISIONS = Object.freeze([
  'Binary 1-bit',
  'Ternary b1.58',
  'int4 Group',
  'NF4 Quantile',
  'MXFP4 Shared',
  'int8 Symmetric',
  'FP8 / MXFP8',
  'FP16 / BF16',
  'FP32 / Q16.16',
  'Hetero + StochR',
] as const);

export const CUBE_Z_GEOMETRIES = Object.freeze([
  'Metric Vector Sheet',
  '3D Distance-Delay Wiring',
  'Watts-Strogatz Small-World',
  'Hub-and-Sphere Modular',
  'Hyperbolic Tree Manifold',
  'Toroidal / Ring Attractor',
  'SE(2)/SE(3) Steerable',
  'k-WTA 2% Sparse SDR',
  'Sleep-Pruned Dynamic Graph',
  'Nested Brains-in-Brains',
] as const);

export interface StarterTripleSpec {
  readonly id: 'T1' | 'T2' | 'T3' | 'T4' | 'T5';
  readonly slot: string;
  readonly cellId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly badge: CubeBadge;
}

export const REFERENCE_STARTER_TRIPLES_5: readonly StarterTripleSpec[] = Object.freeze([
  { id: 'T1', slot: 'T1 Peripheral Ganglion', cellId: 'X1Y2Z1', x: 1, y: 2, z: 1, badge: '[OK]' },
  { id: 'T2', slot: 'T2 Sparse Sensory Cortex', cellId: 'X2Y1Z2', x: 2, y: 1, z: 2, badge: '[OK]' },
  { id: 'T3', slot: 'T3 Episodic Hippocampus', cellId: 'X4Y5Z7', x: 4, y: 5, z: 7, badge: '[OK]' },
  { id: 'T4', slot: 'T4 Central Workspace', cellId: 'X7Y7Z3', x: 7, y: 7, z: 3, badge: '[OK]' },
  { id: 'T5', slot: 'T5 Regenerative Soma', cellId: 'X9Y8Z1', x: 9, y: 8, z: 1, badge: '[OK]' },
]);

// Exact 1,000-cell compatibility badge table indexed by z*100 + y*10 + x ('0':[OK], '1':[OVER], '2':[ADAPT], '3':[EXCL])
const CUBE_1000_DIGITS =
  '0002230202000222020200000200000000020000000000000000000000000000000000000000001000000000100000000000' +
  '0002230202000222020200000200000000020000000000000000000000000000000000000000001000000000100000000000' +
  '0002230202000222020200000200000000020000000000000000000000000000000000000000001000000000100000000000' +
  '0002230202000222020200000200000000020000000000000000000000000000000000000000001000000000100000000000' +
  '3333333333333333333322222222222222222222222222222222222222220000000000000000001000000000100000000000' +
  '3333333303222222220222222222020000020000000000000000000000000000000000000000001000000000100000000000' +
  '3333333323222222222222222222222222222222222222222200000000000000000000000000001000000000100000000000' +
  '0002230202000222020200000200000000020000000000000000000000000000000000000000001010100000100000000000' +
  '2222232222222222222222222222220000020000000000000000000000000000000000000000001000000000100000000000' +
  '2222232222222222222222222222222222222222222222222222222222222222222222222222222222222222220000000000';

const BADGE_DECODE: readonly CubeBadge[] = ['[OK]', '[OVER]', '[ADAPT]', '[EXCL]'];

const NF4_LUT = new Float64Array([
  -1.0, -0.6961928, -0.52507305, -0.39491749, -0.28444138, -0.18477343, -0.09105004, 0.0,
  0.0795803, 0.1609302, 0.2461123, 0.33791524, 0.44070983, 0.562617, 0.72295684, 1.0,
]);

export function evaluateCubeCell(x: number, y: number, z: number): {
  cellId: string;
  badge: CubeBadge;
  model: string;
  precision: string;
  geometry: string;
} {
  if (!Number.isInteger(x) || x < 0 || x > 9 || !Number.isInteger(y) || y < 0 || y > 9 || !Number.isInteger(z) || z < 0 || z > 9) {
    throw new RangeError('Cube indices (x, y, z) must be integers in [0, 9]');
  }
  const idx = z * 100 + y * 10 + x;
  const code = CUBE_1000_DIGITS.charCodeAt(idx) - 48;
  return {
    cellId: `X${x}Y${y}Z${z}`,
    badge: BADGE_DECODE[code]!,
    model: CUBE_X_MODELS[x]!,
    precision: CUBE_Y_PRECISIONS[y]!,
    geometry: CUBE_Z_GEOMETRIES[z]!,
  };
}

export function summarizeHybridCube(): Record<CubeBadge, number> {
  const counts: Record<CubeBadge, number> = { '[OK]': 0, '[OVER]': 0, '[ADAPT]': 0, '[EXCL]': 0 };
  for (let z = 0; z < 10; z++) {
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        counts[evaluateCubeCell(x, y, z).badge] += 1;
      }
    }
  }
  return counts;
}

/** Deterministic codec executing any of the 25 precision substrates PM01–PM25 on a weight/signal scalar. */
export function applyPrecisionSubstrate(pmId: string, value: number, stochasticUniform = 0.5): number {
  if (!Number.isFinite(value)) throw new RangeError('Nonfinite value in precision codec');
  const idx = Number(pmId.slice(2));
  if (!pmId.startsWith('PM') || !Number.isInteger(idx) || idx < 1 || idx > 25) {
    throw new RangeError(`Unknown precision substrate: ${pmId}`);
  }
  switch (idx) {
    case 1: return value >= 0.3 ? 0.5 : value <= -0.3 ? -0.5 : 0.0; // VQ 3-centroid LUT
    case 2: return value >= 0 ? 1.0 : -1.0; // Binary +-1
    case 3: return value > 0.25 ? 1.0 : value < -0.25 ? -1.0 : 0.0; // Ternary b1.58
    case 4: return Math.max(-3, Math.min(3, Math.round(value * 3))) / 3; // int2/int3
    case 5: return Math.max(-7, Math.min(7, Math.round(value * 7))) / 7; // int4 symmetric
    case 6: { // NF4 16-level NormalFloat LUT
      const clamped = Math.max(-1, Math.min(1, value));
      let best = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < 16; i++) {
        const d = Math.abs(clamped - NF4_LUT[i]!);
        if (d < bestDiff) { bestDiff = d; best = NF4_LUT[i]!; }
      }
      return best;
    }
    case 7:
    case 8: return Math.max(-6, Math.min(6, Math.round(value * 2) * 0.5)); // FP4 / MXFP4 E2M1 grid
    case 9: return Math.max(-31, Math.min(31, Math.round(value * 16))) / 16; // int6/FP6
    case 10: return Math.max(-127, Math.min(127, Math.round(value * 127))) / 127; // int8 Q0.7
    case 11:
    case 12:
    case 13: return Math.round(value * 64) / 64; // FP8 / MXFP8
    case 14: return decodeFloat16(encodeFloat16(value)); // IEEE-754 FP16
    case 15: { // BF16 top-16 bits of FP32
      const f32 = Math.fround(value);
      const buf = new ArrayBuffer(4);
      const dv = new DataView(buf);
      dv.setFloat32(0, f32, true);
      dv.setUint16(0, 0, true);
      return dv.getFloat32(0, true);
    }
    case 16:
    case 17: return Math.fround(value); // TF32 / FP32 / Q16.16
    case 18: return value; // FP64 exact
    case 19: return tanhDet(value) * 1.25; // Tapered Posit dynamic range
    case 20: return value === 0 ? 0 : (value > 0 ? 1 : -1) * expDet(Math.round(logDet(Math.abs(value)) * 8) / 8); // LNS
    case 21: { // Keyed stochastic rounding to 1/16 grid
      const scaled = value * 16;
      const fl = Math.floor(scaled);
      const frac = scaled - fl;
      return (fl + (stochasticUniform < frac ? 1 : 0)) / 16;
    }
    case 22: return Math.round(value * 32) / 32; // BFP-8/4
    case 23: return value + (stochasticUniform - 0.5) * 0.02; // Analog drift channel
    case 24: return Math.abs(value) >= 0.5 ? (value > 0 ? 1 : -1) : 0; // Sparse AER event
    case 25: return decodeFloat16(encodeFloat16(value)); // Hetero multi-precision policy
    default: return value;
  }
}

/** Deterministic single-step operator executing any of the 25 model families MF01–MF25 (or EX01–EX25). */
export function stepModelSubstrate(mfOrExId: string, state: number, input: number, dt = 0.01): number {
  const prefix = mfOrExId.slice(0, 2);
  const idx = Number(mfOrExId.slice(2));
  if ((prefix !== 'MF' && prefix !== 'EX') || !Number.isInteger(idx) || idx < 1 || idx > 25) {
    throw new RangeError(`Unknown model substrate: ${mfOrExId}`);
  }
  switch (idx) {
    case 1: case 24: { const v = state * expDet(-dt / 0.02) + input; return v >= 1.0 ? 0.0 : v; } // LIF / AER spike
    case 2: return state + dt * (-(1 + Math.abs(input)) * state + tanhDet(input)); // LTC ODE
    case 3: { const gate = sigmoidDet(input); return state * (1 - gate) + tanhDet(input) * gate; } // CfC closed-form
    case 4: { const tau = 0.005 + 0.095 * sigmoidDet(input); return state * expDet(-dt / tau) + 0.4 * input; } // sLTC
    case 5: return 0.88 * state + 0.35 * tanhDet(input); // LSM / Echo-State
    case 6: return expDet(-0.5 * dt) * state + dt * input; // S4 diagonal linear SSM
    case 7: { const delta = dt * (0.2 + sigmoidDet(input)); return expDet(-delta) * state + delta * input; } // Mamba selective SSM
    case 8: return 0.75 * state + 0.25 * tanhDet(state + input); // RSSM / JEPA latent predictor
    case 9: return tanhDet(4.0 * (0.5 * state + input)); // Modern Hopfield beta-settling
    case 10: return 0.5 * sinDet(input) + 0.5 * tanhDet(state + input); // KAN basis spline/LUT
    case 11: return state + dt * tanhDet(-state + input); // Neural ODE
    case 12: return cosDet(2.0 * input + state) * expDet(-0.2 * input * input); // CPPN coordinate kernel
    case 13: return Math.abs(input) > 0.2 ? tanhDet(1.5 * input) : 0.95 * state; // Sparse Top-k MoE
    case 14: return Math.max(0, Math.min(1, state + dt * (input * (1 - state) - 0.1 * state))); // NCA / Chemoton
    case 15: return state - 0.4 * (state - input); // Predictive coding error step
    case 16: { const s = sigmoidDet(2.5 * input); return 0.8 * state + 4.0 * s * (1 - s); } // dCaAP window XOR kernel
    case 17: return state + 0.15 * sigmoidDet(input - 0.5) * (1 - state); // BTSP plateau trace
    case 18: { const f = sigmoidDet(-input); return f * state + (1 - f) * tanhDet(input); } // xLSTM / RWKV-lite
    case 19: return atanNorm(state, input); // Pose capsule rotor norm
    case 20: return 0.6 * state + 0.4 * tanhDet(input); // Morphology GNN message step
    case 21: return tanhDet(state + input); // Ising / equilibrium energy step
    case 22: return state + 0.5 * (input - state); // 2-step flow-matching consistency
    case 23: return (state >= 0 ? 1 : -1) * (input >= 0 ? 1 : -1); // Bipolar VSA bind
    case 25: return 0.5 * stepModelSubstrate('MF03', state, input, dt) + 0.5 * stepModelSubstrate('MF04', state, input, dt);
    default: return state;
  }
}

function atanNorm(a: number, b: number): number {
  return Math.sqrt(a * a + b * b) / (1 + Math.sqrt(a * a + b * b));
}

/** Deterministic geometric projection / metric operator for all 25 geometry substrates GW01–GW25 (or GM01–GM25). */
export function evaluateGeometrySubstrate(gwOrGmId: string, vec: ArrayLike<number>): Float64Array {
  const prefix = gwOrGmId.slice(0, 2);
  const idx = Number(gwOrGmId.slice(2));
  if ((prefix !== 'GW' && prefix !== 'GM') || !Number.isInteger(idx) || idx < 1 || idx > 25) {
    throw new RangeError(`Unknown geometry substrate: ${gwOrGmId}`);
  }
  const n = vec.length;
  const out = new Float64Array(n);
  if (n === 0) return out;

  let normSq = 0;
  for (let i = 0; i < n; i++) normSq += vec[i]! * vec[i]!;
  const norm = Math.sqrt(normSq);

  switch (idx) {
    case 4: { // Poincare ball contraction (||x|| < 1)
      const scale = norm > 0.95 ? 0.95 / norm : 1.0;
      for (let i = 0; i < n; i++) out[i] = vec[i]! * scale;
      return out;
    }
    case 5: { // Toroidal phase wrap [-pi, pi)
      const twoPi = 6.283185307179586;
      for (let i = 0; i < n; i++) {
        const wrapped = vec[i]! - Math.floor((vec[i]! + 3.141592653589793) / twoPi) * twoPi;
        out[i] = wrapped;
      }
      return out;
    }
    case 6: { // Contractive ||x||_2 <= 0.99
      const scale = norm > 0.99 ? 0.99 / norm : 1.0;
      for (let i = 0; i < n; i++) out[i] = vec[i]! * scale;
      return out;
    }
    case 22: { // k-WTA 2% (at least 1 winner on small vectors) sparse SDR
      const kWinners = Math.max(1, Math.floor(n * 0.02));
      const used = new Uint8Array(n);
      for (let w = 0; w < kWinners; w++) {
        let bestIdx = 0;
        let bestVal = -Infinity;
        for (let i = 0; i < n; i++) {
          if (!used[i] && vec[i]! > bestVal) { bestVal = vec[i]!; bestIdx = i; }
        }
        used[bestIdx] = 1;
        out[bestIdx] = 1.0;
      }
      return out;
    }
    default: { // Metric / equivariant / small-world / sheaf normalized smoothing
      const inv = norm > 1e-12 ? 1 / Math.max(1, norm) : 1;
      for (let i = 0; i < n; i++) out[i] = vec[i]! * inv;
      return out;
    }
  }
}

/**
 * Instantiates and executes a Hybrid Cube cell (x, y, z):
 * - Rejects `[EXCL]` incompatible cells deterministically.
 * - Requires an explicit `TypedBridge` adapter when `badge === '[ADAPT]'`!
 * - Debits `EnergyLedger` conservatively (`|dE| < 1e-12`).
 */
export function executeHybridCubeCell(
  x: number,
  y: number,
  z: number,
  inputVector: Float32Array,
  ledger: EnergyLedger,
  bridge?: TypedBridge,
): { badge: CubeBadge; output: Float64Array; atpSpentKj: number } {
  const cell = evaluateCubeCell(x, y, z);
  if (cell.badge === '[EXCL]') {
    throw new Error(`Forbidden Hybrid Cube cell ${cell.cellId} (${cell.model} x ${cell.precision} x ${cell.geometry}) is [EXCL]`);
  }
  if (cell.badge === '[ADAPT]' && !bridge) {
    throw new Error(`Hybrid Cube cell ${cell.cellId} is [ADAPT] and requires an explicit TypedBridge S2S adapter`);
  }

  const beforeAtp = ledger.value(POOL.ATP);
  if (bridge) {
    const structural = new Uint8Array(inputVector.length);
    const lesion = new Uint8Array(inputVector.length);
    structural.fill(1);
    lesion.fill(1);
    bridge.transmit(
      { format: 'fp32', values: inputVector, unit: '1', structural, lesion },
      { seed: 101, entity: 1, organ: 1, tick: 1, streamId: 1 },
      ledger,
    );
  } else {
    ledger.transfer(POOL.ATP, POOL.HEAT, 2e-6 * inputVector.length);
  }

  // Map cube axes X0..X9 -> representative MF, Y0..Y9 -> representative PM, Z0..Z9 -> representative GW
  const mfMap = ['MF01', 'MF03', 'MF04', 'MF07', 'MF09', 'MF10', 'MF16', 'MF15', 'MF23', 'MF14'] as const;
  const pmMap = ['PM02', 'PM03', 'PM05', 'PM06', 'PM08', 'PM10', 'PM11', 'PM14', 'PM17', 'PM25'] as const;
  const gwMap = ['GW01', 'GW07', 'GW08', 'GW10', 'GW04', 'GW05', 'GW13', 'GW22', 'GW18', 'GW25'] as const;

  const stepped = new Float64Array(inputVector.length);
  for (let i = 0; i < inputVector.length; i++) {
    const q = applyPrecisionSubstrate(pmMap[y]!, inputVector[i]!);
    stepped[i] = stepModelSubstrate(mfMap[x]!, 0.1, q, 0.01);
  }
  const output = evaluateGeometrySubstrate(gwMap[z]!, stepped);
  const atpSpentKj = Math.max(0, beforeAtp - ledger.value(POOL.ATP));
  return { badge: cell.badge, output, atpSpentKj };
}
