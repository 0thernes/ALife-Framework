import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { atan2Det, cosDet, expDet, logDet, sigmoidDet, sinDet, tanhDet } from '../core/math.ts';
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

const OCP_E2M1_POS = new Float64Array([0.0, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0]);

function quantizeOcpE2M1(value: number): number {
  if (value === 0) return 0;
  const sign = value < 0 ? -1 : 1;
  const absV = Math.abs(value);
  let best = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < OCP_E2M1_POS.length; i++) {
    const d = Math.abs(absV - OCP_E2M1_POS[i]!);
    if (d < bestDiff) {
      bestDiff = d;
      best = OCP_E2M1_POS[i]!;
    }
  }
  return best === 0 ? 0 : sign * best;
}

function quantizeFp8Mantissa(value: number, mantissaSteps: number, maxMag: number, minNormal: number): number {
  if (value === 0) return 0;
  const sign = value < 0 ? -1 : 1;
  const absV = Math.min(maxMag, Math.abs(value));
  if (absV < minNormal) {
    const qSub = (Math.round((absV / minNormal) * mantissaSteps) / mantissaSteps) * minNormal;
    return qSub === 0 ? 0 : sign * qSub;
  }
  let pow2e = 1.0;
  while (pow2e * 2.0 <= absV) pow2e *= 2.0;
  while (pow2e > absV && pow2e > minNormal) pow2e *= 0.5;
  const frac = absV / pow2e - 1.0;
  const qMant = Math.round(frac * mantissaSteps) / mantissaSteps;
  return sign * Math.min(maxMag, pow2e * (1.0 + qMant));
}

/** Deterministic codec executing any of the 25 precision substrates PM01–PM25 on a weight/signal scalar. */
export function applyPrecisionSubstrate(pmId: string, value: number, stochasticUniform = 0.5): number {
  if (!Number.isFinite(value)) throw new RangeError('Nonfinite value in precision codec');
  const idx = Number(pmId.slice(2));
  if (!pmId.startsWith('PM') || !Number.isInteger(idx) || idx < 1 || idx > 25) {
    throw new RangeError(`Unknown precision substrate: ${pmId}`);
  }
  switch (idx) {
    case 1: return value >= 0.32 ? 0.625 : value <= -0.32 ? -0.625 : 0.0; // PM01: Sub-1-bit VQ 3-centroid LUT
    case 2: return value >= 0 ? 1.0 : -1.0; // PM02: Binary +-1
    case 3: return value > 0.25 ? 1.0 : value < -0.25 ? -1.0 : 0.0; // PM03: Ternary BitNet b1.58
    case 4: return Math.max(-3, Math.min(3, Math.round(value * 3))) / 3; // PM04: int2/int3 group-scaled
    case 5: return Math.max(-7, Math.min(7, Math.round(value * 7))) / 7; // PM05: int4 symmetric
    case 6: { // PM06: NF4 16-level NormalFloat quantile LUT
      const clamped = Math.max(-1, Math.min(1, value));
      let best = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < 16; i++) {
        const d = Math.abs(clamped - NF4_LUT[i]!);
        if (d < bestDiff) { bestDiff = d; best = NF4_LUT[i]!; }
      }
      return best;
    }
    case 7: return quantizeOcpE2M1(value); // PM07: FP4 OCP E2M1 8-magnitude LUT
    case 8: return 0.25 * quantizeOcpE2M1(value * 4.0); // PM08: MXFP4 E2M1 + E8M0 shared exponent (2^-2 block scale)
    case 9: return Math.max(-31, Math.min(31, Math.round(value * 24))) / 24; // PM09: int6 / FP6 E3M2
    case 10: return Math.max(-127, Math.min(127, Math.round(value * 127))) / 127; // PM10: int8 Q0.7 symmetric
    case 11: return quantizeFp8Mantissa(value, 8, 448, 0.015625); // PM11: FP8 E4M3 (3-bit mantissa, bias 7)
    case 12: return quantizeFp8Mantissa(value, 4, 57344, 0.00006103515625); // PM12: FP8 E5M2 (2-bit mantissa, bias 15)
    case 13: return 0.5 * quantizeFp8Mantissa(value * 1.5, 8, 448, 0.015625); // PM13: MXFP8 E4M3 + microscaled block gain
    case 14: return decodeFloat16(encodeFloat16(value)); // PM14: IEEE-754 binary16 (FP16)
    case 15: { // PM15: BF16 top-16 bits of IEEE-754 binary32
      const buf = new ArrayBuffer(4);
      const dv = new DataView(buf);
      dv.setFloat32(0, Math.fround(value), true);
      dv.setUint16(0, 0, true);
      return dv.getFloat32(0, true);
    }
    case 16: { // PM16: TF32 19-bit TensorCore mode (8-bit exp + 10-bit mantissa; mask low 13 bits of binary32)
      const buf = new ArrayBuffer(4);
      const dv = new DataView(buf);
      dv.setFloat32(0, Math.fround(value), true);
      dv.setUint32(0, (dv.getUint32(0, true) & 0xffffe000) >>> 0, true);
      return dv.getFloat32(0, true);
    }
    case 17: return Math.fround(value); // PM17: IEEE-754 binary32 (FP32)
    case 18: return value; // PM18: IEEE-754 binary64 (FP64)
    case 19: return Math.round(tanhDet(value) * 128) / 102.4; // PM19: Tapered Posit8 regime grid
    case 20: return value === 0 ? 0 : (value > 0 ? 1 : -1) * expDet(Math.round(logDet(Math.abs(value)) * 8) / 8); // PM20: LNS
    case 21: { // PM21: Keyed stochastic rounding to 1/16 grid
      const scaled = value * 16;
      const fl = Math.floor(scaled);
      const frac = scaled - fl;
      return (fl + (stochasticUniform < frac ? 1 : 0)) / 16;
    }
    case 22: return Math.round(value * 32) / 32; // PM22: Block Floating Point BFP-8/4
    case 23: return value * 0.992 + (stochasticUniform - 0.5) * 0.02; // PM23: Noisy analog conductance drift channel
    case 24: return Math.abs(value) >= 0.5 ? (value > 0 ? 1 : -1) : 0; // PM24: Sparse AER spike event
    case 25: { // PM25: Heterogeneous Multi-Precision policy (salient >=0.6 -> FP16, sub-salient -> Q0.6 integer)
      return Math.abs(value) >= 0.60
        ? decodeFloat16(encodeFloat16(value))
        : Math.max(-63, Math.min(63, Math.round(value * 63))) / 63;
    }
  }
  throw new RangeError(`Unhandled precision substrate: ${pmId}`);
}

/** Deterministic single-step operator executing any of the 25 model families MF01–MF25 (or EX01–EX25). */
export function stepModelSubstrate(mfOrExId: string, state: number, input: number, dt = 0.01): number {
  const prefix = mfOrExId.slice(0, 2);
  const idx = Number(mfOrExId.slice(2));
  if ((prefix !== 'MF' && prefix !== 'EX') || !Number.isInteger(idx) || idx < 1 || idx > 25) {
    throw new RangeError(`Unknown model substrate: ${mfOrExId}`);
  }
  switch (idx) {
    case 1: { const v = state * expDet(-dt / 0.02) + input; return v >= 1.0 ? 0.0 : v; } // MF01: LIF / AdEx SNN
    case 2: return state + dt * (-(1 + Math.abs(input)) * state + tanhDet(input)); // MF02: LTC ODE
    case 3: { const gate = sigmoidDet(input); return state * (1 - gate) + tanhDet(input) * gate; } // MF03: CfC closed-form
    case 4: { const tau = 0.005 + 0.095 * sigmoidDet(input); return state * expDet(-dt / tau) + 0.4 * input; } // MF04: sLTC
    case 5: return 0.88 * state + 0.35 * tanhDet(input); // MF05: LSM / Echo-State
    case 6: return expDet(-0.5 * dt) * state + dt * input; // MF06: S4 diagonal linear SSM
    case 7: { const delta = dt * (0.2 + sigmoidDet(input)); return expDet(-delta) * state + delta * input; } // MF07: Mamba selective SSM
    case 8: return 0.75 * state + 0.25 * tanhDet(state + input); // MF08: RSSM / JEPA latent predictor
    case 9: return tanhDet(4.0 * (0.5 * state + input)); // MF09: Modern Hopfield beta-settling
    case 10: return 0.5 * sinDet(input) + 0.5 * tanhDet(state + input); // MF10: KAN basis spline/LUT
    case 11: return state + dt * tanhDet(-state + input); // MF11: Neural ODE
    case 12: return cosDet(2.0 * input + state) * expDet(-0.2 * input * input); // MF12: CPPN coordinate kernel
    case 13: return Math.abs(input) > 0.2 ? tanhDet(1.5 * input) : 0.95 * state; // MF13: Sparse Top-k MoE
    case 14: return Math.max(0, Math.min(1, state + dt * (input * (1 - state) - 0.1 * state))); // MF14: NCA / Chemoton
    case 15: return state - 0.4 * (state - input); // MF15: Predictive coding error step
    case 16: { const s = sigmoidDet(2.5 * input); return 0.8 * state + 4.0 * s * (1 - s); } // MF16: dCaAP window XOR kernel
    case 17: return state + 0.15 * sigmoidDet(input - 0.5) * (1 - state); // MF17: BTSP plateau trace
    case 18: { const f = sigmoidDet(-input); return f * state + (1 - f) * tanhDet(input); } // MF18: xLSTM / RWKV-lite
    case 19: return atanNorm(state, input); // MF19: Pose capsule rotor norm
    case 20: return 0.6 * state + 0.4 * tanhDet(input); // MF20: Morphology GNN message step
    case 21: return tanhDet(state + input); // MF21: Ising / equilibrium energy step
    case 22: return state + 0.5 * (input - state); // MF22: 2-step flow-matching consistency
    case 23: return (state >= 0 ? 1 : -1) * (input >= 0 ? 1 : -1); // MF23: Bipolar VSA bind
    case 24: { // MF24: Event-Driven Address-Event (AER) asynchronous delta-sigma coder
      const delta = input - state;
      return Math.abs(delta) >= 0.15 ? state + 0.68 * delta : state * expDet(-dt / 0.05);
    }
    case 25: return 0.5 * stepModelSubstrate('MF03', state, input, dt) + 0.5 * stepModelSubstrate('MF04', state, input, dt);
  }
  throw new RangeError(`Unhandled model substrate: ${mfOrExId}`);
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
    case 1: { // GW01: Typed Metric Vector Space (anisotropic Mahalanobis metric scaling + L2 normalization)
      let gSq = 0;
      for (let i = 0; i < n; i++) {
        const g = 1.0 + 0.15 * ((i % 4) + 1);
        out[i] = vec[i]! * Math.sqrt(g);
        gSq += out[i]! * out[i]!;
      }
      const gNorm = Math.max(1.0, Math.sqrt(gSq));
      for (let i = 0; i < n; i++) out[i] /= gNorm;
      return out;
    }
    case 2: { // GW02: Bilateral / Radial Z2 Group-Symmetric Decomposition (even symmetric + weighted odd difference)
      for (let i = 0; i < n; i++) {
        const mirror = vec[n - 1 - i]!;
        out[i] = 0.70 * 0.5 * (vec[i]! + mirror) + 0.30 * 0.5 * (vec[i]! - mirror);
      }
      return out;
    }
    case 3: { // GW03: Clifford Cl(2,0) Bivector Rotor (sandwich rotation on adjacent 2-blades)
      const c = cosDet(0.42);
      const s = sinDet(0.42);
      for (let i = 0; i < n; i += 2) {
        const a = vec[i]!;
        const b = i + 1 < n ? vec[i + 1]! : 0;
        out[i] = c * a - s * b;
        if (i + 1 < n) out[i + 1] = s * a + c * b;
      }
      return out;
    }
    case 4: { // GW04: Hyperbolic Poincare Ball Exponential Map exp_0(v) = tanh(||v|| / 2) * v / ||v|| (||y|| < 1)
      const scale = norm > 1e-12 ? tanhDet(0.5 * norm) / norm : 0.5;
      for (let i = 0; i < n; i++) out[i] = vec[i]! * scale;
      return out;
    }
    case 5: { // GW05: Toroidal Phase Manifold wrap [-pi, pi)
      const twoPi = 6.283185307179586;
      for (let i = 0; i < n; i++) {
        out[i] = vec[i]! - Math.floor((vec[i]! + 3.141592653589793) / twoPi) * twoPi;
      }
      return out;
    }
    case 6: { // GW06: Contractive Induced-Norm Ball (||x||_2 <= 0.99)
      const scale = norm > 0.99 ? 0.99 / norm : 1.0;
      for (let i = 0; i < n; i++) out[i] = vec[i]! * scale;
      return out;
    }
    case 7: { // GW07: 3D Distance-Delay Tissue Wiring (exponential axonal conduction cable attenuation)
      for (let i = 0; i < n; i++) {
        let acc = 0;
        let wSum = 0;
        for (let j = 0; j < n; j++) {
          const w = expDet(-0.75 * Math.abs(i - j));
          acc += w * vec[j]!;
          wSum += w;
        }
        out[i] = acc / Math.max(1e-12, wSum);
      }
      return out;
    }
    case 8: { // GW08: Watts-Strogatz Small-World Connectome (local ring lattice + antipodal small-world shortcut)
      const half = Math.max(1, Math.floor(n / 2));
      for (let i = 0; i < n; i++) {
        const left = vec[(i + n - 1) % n]!;
        const right = vec[(i + 1) % n]!;
        const shortcut = vec[(i + half) % n]!;
        out[i] = 0.50 * vec[i]! + 0.18 * (left + right) + 0.14 * shortcut;
      }
      return out;
    }
    case 9: { // GW09: Scale-Free Rich-Club Hub Network (power-law degree hub broadcast + peripheral residual)
      let hubSum = 0;
      let degSum = 0;
      for (let j = 0; j < n; j++) {
        const deg = 1.0 / (1.0 + j);
        hubSum += deg * vec[j]!;
        degSum += deg;
      }
      const richClub = hubSum / Math.max(1e-12, degSum);
      for (let i = 0; i < n; i++) {
        const hubWeight = 0.55 / (1.0 + 0.5 * i);
        out[i] = (1.0 - hubWeight) * vec[i]! + hubWeight * richClub;
      }
      return out;
    }
    case 10: { // GW10: Hub-and-Sphere Modular Bottleneck (global workspace compression + nonlinear broadcast)
      let mean = 0;
      for (let i = 0; i < n; i++) mean += vec[i]! / n;
      const bottleneck = tanhDet(1.8 * mean);
      for (let i = 0; i < n; i++) out[i] = 0.62 * vec[i]! + 0.38 * bottleneck;
      return out;
    }
    case 11: { // GW11: Recursive L-System Dyadic Vascular & Axonal Tree (2-level Haar multiscale tree cascade)
      let root = 0;
      for (let i = 0; i < n; i++) root += vec[i]! / n;
      for (let i = 0; i < n; i++) {
        const pairBase = i - (i % 2);
        const sibling = pairBase + 1 < n ? vec[pairBase + 1]! : vec[pairBase]!;
        const branchAvg = 0.5 * (vec[pairBase]! + sibling);
        out[i] = 0.50 * vec[i]! + 0.30 * branchAvg + 0.20 * root;
      }
      return out;
    }
    case 12: { // GW12: Persistent Homology 1D Sublevel Filtration Prominence (signed Betti-0/1 persistence)
      for (let i = 0; i < n; i++) {
        const left = vec[(i + n - 1) % n]!;
        const right = vec[(i + 1) % n]!;
        const minNbr = Math.min(left, right);
        const maxNbr = Math.max(left, right);
        const mid = 0.5 * (minNbr + maxNbr);
        const persistence = Math.abs(vec[i]! - mid);
        out[i] = (vec[i]! >= mid ? 1 : -1) * persistence;
      }
      return out;
    }
    case 13: { // GW13: SE(2) Equivariant Steerable Circular Harmonic Filter (m=0 isotropic + m=1 steerable)
      const twoPi = 6.283185307179586;
      let c1 = 0;
      let s1 = 0;
      let m0 = 0;
      for (let j = 0; j < n; j++) {
        const th = (twoPi * j) / n;
        m0 += vec[j]! / n;
        c1 += (vec[j]! * cosDet(th)) / n;
        s1 += (vec[j]! * sinDet(th)) / n;
      }
      for (let i = 0; i < n; i++) {
        const th = (twoPi * i) / n;
        out[i] = m0 + 1.5 * (c1 * cosDet(th) + s1 * sinDet(th));
      }
      return out;
    }
    case 14: { // GW14: Cellular Sheaf Consensus Step (stalk transport twist coboundary diffusion x - alpha * L_F x)
      const twist = 0.85;
      for (let i = 0; i < n; i++) {
        const left = vec[(i + n - 1) % n]!;
        const right = vec[(i + 1) % n]!;
        const coboundary = (vec[i]! - twist * left) + (twist * vec[i]! - right) * twist;
        out[i] = vec[i]! - 0.28 * coboundary;
      }
      return out;
    }
    case 15: { // GW15: Sinkhorn-Knopp Entropic Optimal-Transport Somatotopy
      const K = new Float64Array(n * n);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const distSq = (i - j) * (i - j) / Math.max(1, n * n);
          K[i * n + j] = expDet(-4.0 * distSq + 0.35 * (vec[i]! - vec[j]!));
        }
      }
      const u = new Float64Array(n).fill(1.0);
      const v = new Float64Array(n).fill(1.0);
      for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < n; i++) {
          let s = 0;
          for (let j = 0; j < n; j++) s += K[i * n + j]! * v[j]!;
          u[i] = 1.0 / Math.max(1e-12, s);
        }
        for (let j = 0; j < n; j++) {
          let s = 0;
          for (let i = 0; i < n; i++) s += K[i * n + j]! * u[i]!;
          v[j] = 1.0 / Math.max(1e-12, s);
        }
      }
      for (let i = 0; i < n; i++) {
        let transported = 0;
        for (let j = 0; j < n; j++) {
          transported += u[i]! * K[i * n + j]! * v[j]! * vec[j]!;
        }
        out[i] = transported;
      }
      return out;
    }
    case 16: { // GW16: Corecursive Stream Coalgebra Unfold (causal state-machine stream observation)
      let s = 0;
      for (let i = 0; i < n; i++) {
        s = 0.58 * s + 0.42 * vec[i]!;
        out[i] = s;
      }
      return out;
    }
    case 17: { // GW17: Decursive Self-Deduplication (DSD novelty gate suppressing near-duplicate predecessors)
      out[0] = vec[0]!;
      for (let i = 1; i < n; i++) {
        const diff = Math.abs(vec[i]! - vec[i - 1]!);
        const novelty = diff / (0.25 + diff);
        out[i] = vec[i]! * novelty;
      }
      return out;
    }
    case 18: { // GW18: Juvenile Overproduction & Sleep Pruning (magnitude threshold + SHY norm conservation)
      const rms = norm / Math.sqrt(n);
      const thresh = 0.45 * rms;
      let keptNormSq = 0;
      for (let i = 0; i < n; i++) {
        out[i] = Math.abs(vec[i]!) >= thresh ? vec[i]! : 0;
        keptNormSq += out[i]! * out[i]!;
      }
      const rescale = keptNormSq > 1e-12 ? norm / Math.sqrt(keptNormSq) : 1.0;
      for (let i = 0; i < n; i++) out[i] *= rescale * 0.92;
      return out;
    }
    case 19: { // GW19: Amari Mexican-Hat Neural & Morphogen Field (narrow excitation minus wide surround inhibition)
      for (let i = 0; i < n; i++) {
        const l1 = vec[(i + n - 1) % n]!;
        const r1 = vec[(i + 1) % n]!;
        const l2 = vec[(i + n - 2) % n]!;
        const r2 = vec[(i + 2) % n]!;
        out[i] = 1.15 * vec[i]! + 0.25 * (l1 + r1) - 0.35 * (l2 + r2);
      }
      return out;
    }
    case 20: { // GW20: Holographic Reduced Representation (HRR circular binding with canonical phase key)
      for (let i = 0; i < n; i++) {
        let conv = 0;
        for (let j = 0; j < n; j++) {
          const kIdx = (i - j + n) % n;
          const keyVal = cosDet((6.283185307179586 * (kIdx + 1)) / (n + 1));
          conv += vec[j]! * keyVal;
        }
        out[i] = conv / Math.sqrt(n);
      }
      return out;
    }
    case 21: { // GW21: Continuous Ring Attractor Bump Sheet (von Mises bump centered at population-vector heading)
      const twoPi = 6.283185307179586;
      let vx = 0;
      let vy = 0;
      for (let j = 0; j < n; j++) {
        const th = (twoPi * j) / n;
        vx += vec[j]! * cosDet(th);
        vy += vec[j]! * sinDet(th);
      }
      const centerAngle = atan2Det(vy, vx);
      const amp = Math.sqrt(vx * vx + vy * vy) / n;
      for (let i = 0; i < n; i++) {
        const th = (twoPi * i) / n;
        out[i] = (0.25 + amp) * expDet(1.6 * (cosDet(th - centerAngle) - 1.0));
      }
      return out;
    }
    case 22: { // GW22: k-WTA 2% (at least 1 winner on small vectors) sparse SDR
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
    case 23: { // GW23: Ramon-y-Cajal Wiring-Volume Minimization (proximal L1 soft-threshold shrinkage)
      const lambda = 0.22 * (norm / Math.sqrt(n));
      for (let i = 0; i < n; i++) {
        const v = vec[i]!;
        const mag = Math.max(0, Math.abs(v) - lambda);
        out[i] = v >= 0 ? mag : -mag;
      }
      return out;
    }
    case 24: { // GW24: Simplicial / Hypergraph Triadic Coupling (2-simplex 3-way product interaction)
      for (let i = 0; i < n; i++) {
        const b = vec[(i + 1) % n]!;
        const c = vec[(i + 2) % n]!;
        out[i] = 0.65 * vec[i]! + 0.35 * tanhDet(vec[i]! * b + b * c);
      }
      return out;
    }
    case 25: { // GW25: Nested Brains-Within-Brains + Typed S2S LayerNorm-Quantized Bridge
      let mean = 0;
      for (let i = 0; i < n; i++) mean += vec[i]! / n;
      let varSum = 0;
      for (let i = 0; i < n; i++) {
        const d = vec[i]! - mean;
        varSum += (d * d) / n;
      }
      const invStd = 1.0 / Math.sqrt(varSum + 1e-6);
      for (let i = 0; i < n; i++) {
        const normed = (vec[i]! - mean) * invStd;
        const s2sQuant = Math.round(normed * 16) / 16;
        out[i] = 0.75 * s2sQuant + 0.25 * tanhDet(mean);
      }
      return out;
    }
  }
  throw new RangeError(`Unhandled geometry substrate: ${gwOrGmId}`);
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
