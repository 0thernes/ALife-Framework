import { DEFAULT_POOLS, EnergyLedger, POOL } from '../biology/ledger.ts';
import {
  computeStefanBoltzmannDomeFluxWm2,
  Cryptochrome4RadicalPairOrgan,
  evaluateCega18AndKcbsWitnesses,
  evaluateHoggar64ContextualityWitness,
  evaluateXenomimicNoSignalingBellTwins,
  FmoVibronicEnaqtFloraOrgan,
  PBitIsingMycelialNetwork,
} from '../biology/quantum-contextuality-2026.ts';
import { atan2Det, cosDet, expDet, logDet, sinDet, tanhDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import {
  GlitchlingPurkinjeCerebellarAdapter,
  HeptarchCouncilBrain,
  ReedSolomonGf16Neuralese,
} from '../neural/heptarch-council.ts';
import {
  applyPrecisionSubstrate,
  evaluateGeometrySubstrate,
  stepModelSubstrate,
} from '../substrates/catalogue-cube.ts';
import {
  NESTOR_23_RUNG_LADDER,
  NestorPrecisionAndBssGovernor,
  poincareMobiusAdd,
  TitansNeuralMemory,
} from '../wse/frontier-tensor-2026.ts';

/**
 * 25-Species Unified Lineage Ledger & Coupled 3-Stratum Omni-Dome Biosphere Engine:
 * Unifies Terrestrial Geodesic Biodome (`z in [0, +12m]`), Abyssal Aquatics Trench (`z in [-18m, 0m]`),
 * and Sub-Orbital Space Exosphere (`z in [+12m, +36m]`) with Materials Rheology, Sensory Infotaxis,
 * Levin `V_mem` Morphogenetic Regeneration, Game-Theoretic Treaties, C/N Stoichiometry, and First-Law Closure.
 *
 * Strictly cross-OS IEEE-754 deterministic (zero host libm calls, zero `**`, zero banned globals).
 */

export type BiomeStratum = 'Terrestrial' | 'Aquatics' | 'Exosphere';

export type TrophicRole =
  | 'Autotroph'
  | 'Chemotroph'
  | 'Herbivore'
  | 'Omnivore'
  | 'ApexPredator'
  | 'Symbiont'
  | 'Decomposer';

export type DomeWeatherState =
  | 'TemperateClear'
  | 'HydrothermalMist'
  | 'SolarNoon'
  | 'GeomagneticAurora'
  | 'CryoFrost'
  | 'AcidicSquall';

export type SurfaceMaterialKind =
  | 'Granite'
  | 'WetBiofilm'
  | 'SilicaSand'
  | 'HydrogelMud'
  | 'GeodesicGlass';

export type TreatyPosture = 'truce' | 'alliance' | 'war';

export interface LineageSpeciesSpec {
  readonly index: number;
  readonly id: string;
  readonly commonName: string;
  readonly cladeOrigin: 'Genesis' | 'Asmodensius' | 'Glitchling' | 'CQM_Living' | 'LAYA_Embodied';
  readonly stratum: BiomeStratum;
  readonly trophicRole: TrophicRole;
  readonly precisionRung: number;
  readonly precisionSubstrateId: string;
  readonly modelSubstrateId: string;
  readonly geometrySubstrateId: string;
  readonly symmetryOrder: number;
  readonly bodySegments: number;
  readonly pigmentHueDeg: number;
  readonly bioluminescence: number;
  readonly baseMassKg: number;
  readonly signatureMechanism: string;
}

export const LINEAGE_SPECIES_25: readonly LineageSpeciesSpec[] = Object.freeze([
  {
    index: 1, id: 'SP01_GENESIS_HYDROSTAT', commonName: 'Genesis Soft-Body Navigator', cladeOrigin: 'Genesis',
    stratum: 'Terrestrial', trophicRole: 'Herbivore', precisionRung: 18, precisionSubstrateId: 'PM17', modelSubstrateId: 'MF05', geometrySubstrateId: 'GW06',
    symmetryOrder: 2, bodySegments: 6, pigmentHueDeg: 168, bioluminescence: 0.25, baseMassKg: 0.85,
    signatureMechanism: 'XPBD incompressible hydrostat + crevice squeeze posture reflex',
  },
  {
    index: 2, id: 'SP02_ASMODENSIUS_001', commonName: 'Asmodensius Lithic Architect', cladeOrigin: 'Asmodensius',
    stratum: 'Terrestrial', trophicRole: 'Omnivore', precisionRung: 16, precisionSubstrateId: 'PM20', modelSubstrateId: 'MF08', geometrySubstrateId: 'GW09',
    symmetryOrder: 4, bodySegments: 7, pigmentHueDeg: 38, bioluminescence: 0.35, baseMassKg: 1.35,
    signatureMechanism: 'DomeStone caching + stigmergic trail pheromone architecture',
  },
  {
    index: 3, id: 'SP03_GLITCHLING_CORE', commonName: 'Glitchling Purkinje Survivor', cladeOrigin: 'Glitchling',
    stratum: 'Terrestrial', trophicRole: 'Omnivore', precisionRung: 11, precisionSubstrateId: 'PM11', modelSubstrateId: 'MF11', geometrySubstrateId: 'GW12',
    symmetryOrder: 2, bodySegments: 5, pigmentHueDeg: 292, bioluminescence: 0.62, baseMassKg: 0.72,
    signatureMechanism: 'Online Purkinje cerebellar inversion of scramble/leaky/backwards/misfire',
  },
  {
    index: 4, id: 'SP04_GLITCHLING_V2_APEX', commonName: 'Glitchling Area-100 Seeker', cladeOrigin: 'Glitchling',
    stratum: 'Terrestrial', trophicRole: 'Omnivore', precisionRung: 17, precisionSubstrateId: 'PM16', modelSubstrateId: 'MF14', geometrySubstrateId: 'GW15',
    symmetryOrder: 3, bodySegments: 8, pigmentHueDeg: 318, bioluminescence: 0.78, baseMassKg: 1.05,
    signatureMechanism: 'Contextuality-invariant internal vs external reality-seam discriminator',
  },
  {
    index: 5, id: 'SP05_CASTE5_EUSOCIAL', commonName: 'Pentacaste Eusocial Weaver', cladeOrigin: 'Glitchling',
    stratum: 'Terrestrial', trophicRole: 'Herbivore', precisionRung: 9, precisionSubstrateId: 'PM09', modelSubstrateId: 'MF03', geometrySubstrateId: 'GW08',
    symmetryOrder: 6, bodySegments: 5, pigmentHueDeg: 52, bioluminescence: 0.30, baseMassKg: 0.48,
    signatureMechanism: 'Hamilton rB > C kin altruism + RS[15,11] burst-proof colony Neuralese',
  },
  {
    index: 6, id: 'SP06_LAYA_HUMUNCULUS', commonName: 'LAYA Cortical Somatomorph', cladeOrigin: 'LAYA_Embodied',
    stratum: 'Terrestrial', trophicRole: 'Omnivore', precisionRung: 14, precisionSubstrateId: 'PM14', modelSubstrateId: 'MF19', geometrySubstrateId: 'GW17',
    symmetryOrder: 2, bodySegments: 9, pigmentHueDeg: 196, bioluminescence: 0.48, baseMassKg: 1.18,
    signatureMechanism: 'High-acuity foveal/tactile somatotopic homunculus + Titans surprise memory',
  },
  {
    index: 7, id: 'SP07_LAYA_ORGANELLE_HYBRID', commonName: 'LAYA Endosymbiotic Chimera', cladeOrigin: 'LAYA_Embodied',
    stratum: 'Aquatics', trophicRole: 'Symbiont', precisionRung: 15, precisionSubstrateId: 'PM15', modelSubstrateId: 'MF20', geometrySubstrateId: 'GW21',
    symmetryOrder: 5, bodySegments: 6, pigmentHueDeg: 142, bioluminescence: 0.70, baseMassKg: 0.66,
    signatureMechanism: 'Dual plastid-mitochondrial ATP coupling + Gated DeltaNet fast weights',
  },
  {
    index: 8, id: 'SP08_XYLOS_POINCARE_GLIDER', commonName: 'Xylos Hyperbolic Canopy Ray', cladeOrigin: 'CQM_Living',
    stratum: 'Exosphere', trophicRole: 'Herbivore', precisionRung: 19, precisionSubstrateId: 'PM20', modelSubstrateId: 'MF22', geometrySubstrateId: 'GW16',
    symmetryOrder: 2, bodySegments: 7, pigmentHueDeg: 215, bioluminescence: 0.66, baseMassKg: 0.54,
    signatureMechanism: 'Poincaré Möbius gyrovector navigation + Cryptochrome-4 inclination compass',
  },
  {
    index: 9, id: 'SP09_XENOMIMIC_BELL_TWINS', commonName: 'Xenomimic Entangled Cuttle-Pair', cladeOrigin: 'CQM_Living',
    stratum: 'Aquatics', trophicRole: 'Omnivore', precisionRung: 21, precisionSubstrateId: 'PM18', modelSubstrateId: 'MF24', geometrySubstrateId: 'GW22',
    symmetryOrder: 2, bodySegments: 8, pigmentHueDeg: 184, bioluminescence: 0.92, baseMassKg: 0.94,
    signatureMechanism: 'No-signaling Bell-pair CHSH flanking + KCBS 5-band chromatophore crypsis',
  },
  {
    index: 10, id: 'SP10_GEODESIC_IPD_TITAN', commonName: 'Geodesic Treaty Titan', cladeOrigin: 'CQM_Living',
    stratum: 'Terrestrial', trophicRole: 'Omnivore', precisionRung: 20, precisionSubstrateId: 'PM18', modelSubstrateId: 'MF16', geometrySubstrateId: 'GW14',
    symmetryOrder: 4, bodySegments: 10, pigmentHueDeg: 24, bioluminescence: 0.22, baseMassKg: 3.40,
    signatureMechanism: 'Iterated Prisoner Dilemma truce/alliance/war treaties + osteoderm armor',
  },
  {
    index: 11, id: 'SP11_COLD_STRIKE_SHOGGOTH', commonName: 'Cold-Strike Pelagic Shoggoth', cladeOrigin: 'CQM_Living',
    stratum: 'Aquatics', trophicRole: 'ApexPredator', precisionRung: 12, precisionSubstrateId: 'PM12', modelSubstrateId: 'MF13', geometrySubstrateId: 'GW05',
    symmetryOrder: 7, bodySegments: 9, pigmentHueDeg: 344, bioluminescence: 0.55, baseMassKg: 2.30,
    signatureMechanism: '6-Phase Cold Strike stealth coil + discounted deceptive lure signaling',
  },
  {
    index: 12, id: 'SP12_ABYSSAL_LEVIATHAN', commonName: 'Abyssal Lateral-Line Leviathan', cladeOrigin: 'CQM_Living',
    stratum: 'Aquatics', trophicRole: 'ApexPredator', precisionRung: 23, precisionSubstrateId: 'PM25', modelSubstrateId: 'MF25', geometrySubstrateId: 'GW25',
    symmetryOrder: 2, bodySegments: 12, pigmentHueDeg: 256, bioluminescence: 0.88, baseMassKg: 4.20,
    signatureMechanism: 'Clifford Cl(3,0) SE(3) wake tracking + Strouhal reverse von Kármán propulsion',
  },
  {
    index: 13, id: 'SP13_BIG_TREE_SANCTUARY', commonName: 'Magneto-Canopy World-Tree', cladeOrigin: 'CQM_Living',
    stratum: 'Terrestrial', trophicRole: 'Autotroph', precisionRung: 1, precisionSubstrateId: 'PM23', modelSubstrateId: 'MF01', geometrySubstrateId: 'GW07',
    symmetryOrder: 8, bodySegments: 11, pigmentHueDeg: 126, bioluminescence: 0.42, baseMassKg: 6.50,
    signatureMechanism: 'Faraday-magnetic Aurora shelter + root exudate carbohydrate sharing',
  },
  {
    index: 14, id: 'SP14_FMO_ENAQT_FLORA', commonName: 'Vibronic ENAQT Blossom', cladeOrigin: 'CQM_Living',
    stratum: 'Terrestrial', trophicRole: 'Autotroph', precisionRung: 13, precisionSubstrateId: 'PM19', modelSubstrateId: 'MF07', geometrySubstrateId: 'GW03',
    symmetryOrder: 5, bodySegments: 5, pigmentHueDeg: 104, bioluminescence: 0.60, baseMassKg: 1.10,
    signatureMechanism: '4-chromophore Lindblad ENAQT bell-curve photosynthesis',
  },
  {
    index: 15, id: 'SP15_PBIT_ISING_MYCELIA', commonName: 'Spintronic p-Bit Mycelium', cladeOrigin: 'CQM_Living',
    stratum: 'Terrestrial', trophicRole: 'Symbiont', precisionRung: 3, precisionSubstrateId: 'PM22', modelSubstrateId: 'MF02', geometrySubstrateId: 'GW10',
    symmetryOrder: 6, bodySegments: 8, pigmentHueDeg: 78, bioluminescence: 0.52, baseMassKg: 0.90,
    signatureMechanism: 'Cahan-Datta stochastic p-bit Ising soil C/N nutrient arbitration',
  },
  {
    index: 16, id: 'SP16_FLOW_LENIA_SOUP', commonName: 'Hydrothermal Flow-Lenia Mat', cladeOrigin: 'Genesis',
    stratum: 'Aquatics', trophicRole: 'Chemotroph', precisionRung: 10, precisionSubstrateId: 'PM10', modelSubstrateId: 'MF09', geometrySubstrateId: 'GW02',
    symmetryOrder: 9, bodySegments: 4, pigmentHueDeg: 158, bioluminescence: 0.74, baseMassKg: 1.25,
    signatureMechanism: 'H2S hydrothermal vent chemosynthesis + mass-conserving continuum kernel',
  },
  {
    index: 17, id: 'SP17_ORDINARY_SWARM_SHOAL', commonName: 'Pelagic Morphotype Shoal', cladeOrigin: 'CQM_Living',
    stratum: 'Aquatics', trophicRole: 'Herbivore', precisionRung: 7, precisionSubstrateId: 'PM05', modelSubstrateId: 'MF04', geometrySubstrateId: 'GW04',
    symmetryOrder: 2, bodySegments: 5, pigmentHueDeg: 190, bioluminescence: 0.45, baseMassKg: 0.52,
    signatureMechanism: 'Hydrodynamic diamond-lattice schooling + dipole lateral-line evasion',
  },
  {
    index: 18, id: 'SP18_NHI_REGRET_MATCHER', commonName: 'Orbital Regret-Matching Sentinel', cladeOrigin: 'CQM_Living',
    stratum: 'Exosphere', trophicRole: 'Omnivore', precisionRung: 22, precisionSubstrateId: 'PM24', modelSubstrateId: 'MF18', geometrySubstrateId: 'GW20',
    symmetryOrder: 3, bodySegments: 6, pigmentHueDeg: 274, bioluminescence: 0.80, baseMassKg: 0.78,
    signatureMechanism: 'Blackwell counterfactual regret minimization + Keyed SR Kahan updates',
  },
  {
    index: 19, id: 'SP19_HEPTARCH_ARCHON', commonName: 'Heptarch Council Archon', cladeOrigin: 'Glitchling',
    stratum: 'Terrestrial', trophicRole: 'Omnivore', precisionRung: 8, precisionSubstrateId: 'PM08', modelSubstrateId: 'MF17', geometrySubstrateId: 'GW19',
    symmetryOrder: 7, bodySegments: 7, pigmentHueDeg: 44, bioluminescence: 0.85, baseMassKg: 1.55,
    signatureMechanism: '7-seat capped-simplex council (pi_max <= 0.48) + DSD Exuvia cycle escape',
  },
  {
    index: 20, id: 'SP20_STIGMERGIC_LIGHT_ARCHON', commonName: 'Polarized Aurora Helion', cladeOrigin: 'CQM_Living',
    stratum: 'Exosphere', trophicRole: 'Autotroph', precisionRung: 5, precisionSubstrateId: 'PM02', modelSubstrateId: 'MF15', geometrySubstrateId: 'GW23',
    symmetryOrder: 6, bodySegments: 6, pigmentHueDeg: 62, bioluminescence: 0.96, baseMassKg: 0.60,
    signatureMechanism: 'BitNet b1.58 ternary photonic sail + <= 3 Hz safe bioluminescent beacons',
  },
  {
    index: 21, id: 'SP21_BIOMITE_SYMBIONT', commonName: 'Cleaner Ectosymbiont Bio-Mite', cladeOrigin: 'CQM_Living',
    stratum: 'Aquatics', trophicRole: 'Symbiont', precisionRung: 4, precisionSubstrateId: 'PM01', modelSubstrateId: 'MF06', geometrySubstrateId: 'GW01',
    symmetryOrder: 2, bodySegments: 4, pigmentHueDeg: 132, bioluminescence: 0.40, baseMassKg: 0.28,
    signatureMechanism: 'Mutualistic parasite/necrotic-tissue grooming on Titans & Leviathans',
  },
  {
    index: 22, id: 'SP22_PHYSARUM_APEX_HYDRA', commonName: 'Bioelectric Regenerating Hydra', cladeOrigin: 'Asmodensius',
    stratum: 'Aquatics', trophicRole: 'Omnivore', precisionRung: 6, precisionSubstrateId: 'PM03', modelSubstrateId: 'MF10', geometrySubstrateId: 'GW11',
    symmetryOrder: 5, bodySegments: 8, pigmentHueDeg: 174, bioluminescence: 0.68, baseMassKg: 1.12,
    signatureMechanism: 'Levin V_mem bioelectric target-morphology memory + full limb regrowth',
  },
  {
    index: 23, id: 'SP23_MECHALOGODROM_SHELL', commonName: 'Piezoelectric Ammonoid Nautilus', cladeOrigin: 'CQM_Living',
    stratum: 'Aquatics', trophicRole: 'Herbivore', precisionRung: 2, precisionSubstrateId: 'PM21', modelSubstrateId: 'MF12', geometrySubstrateId: 'GW18',
    symmetryOrder: 1, bodySegments: 9, pigmentHueDeg: 28, bioluminescence: 0.36, baseMassKg: 1.48,
    signatureMechanism: 'Equiangular logarithmic buoyancy chambers + Purcell jet/hinge swimming',
  },
  {
    index: 24, id: 'SP24_SAPROTROPHIC_DETRITIVORE', commonName: 'Stoichiometric Carapace Isopod', cladeOrigin: 'Genesis',
    stratum: 'Terrestrial', trophicRole: 'Decomposer', precisionRung: 10, precisionSubstrateId: 'PM06', modelSubstrateId: 'MF21', geometrySubstrateId: 'GW13',
    symmetryOrder: 2, bodySegments: 7, pigmentHueDeg: 92, bioluminescence: 0.20, baseMassKg: 0.64,
    signatureMechanism: 'Closed C/N detritus mineralization back into bioavailable soil nitrates',
  },
  {
    index: 25, id: 'SP25_EXOSPHERE_TARDIGRADE', commonName: 'Cryptobiotic Vacuum Tardigrade', cladeOrigin: 'CQM_Living',
    stratum: 'Exosphere', trophicRole: 'Herbivore', precisionRung: 13, precisionSubstrateId: 'PM07', modelSubstrateId: 'MF23', geometrySubstrateId: 'GW24',
    symmetryOrder: 2, bodySegments: 8, pigmentHueDeg: 306, bioluminescence: 0.50, baseMassKg: 0.35,
    signatureMechanism: 'Trehalose bioglass vitrification (<2% burn in vacuum/UV) + rehydration revival',
  },
]);

export interface LandmarkMonolith {
  readonly id: string;
  readonly name: string;
  readonly kind: 'BigTreeSanctuary' | 'CrystalMonolith' | 'DomeStone' | 'HydrothermalVent' | 'RealityGlitchSeam';
  readonly pos3d: readonly [number, number, number];
  readonly radiusMeters: number;
  readonly shieldsAurora: boolean;
}

export const OMNI_DOME_LANDMARKS: readonly LandmarkMonolith[] = Object.freeze([
  { id: 'LM_TREE_NORTH', name: 'Boreal Magneto-Canopy Big-Tree', kind: 'BigTreeSanctuary', pos3d: [0.0, 9.5, 0.0], radiusMeters: 4.6, shieldsAurora: true },
  { id: 'LM_TREE_SOUTH', name: 'Austral Root-Exudate Big-Tree', kind: 'BigTreeSanctuary', pos3d: [-4.5, -8.5, 0.0], radiusMeters: 4.4, shieldsAurora: true },
  { id: 'LM_KS_CONWAY31', name: 'Monolith I · Conway-Kochen 31-Ray Cube', kind: 'CrystalMonolith', pos3d: [8.5, 3.0, 0.5], radiusMeters: 2.8, shieldsAurora: true },
  { id: 'LM_KS_CABELLO33', name: 'Monolith II · Cabello 33-Ray Hex-Prism', kind: 'CrystalMonolith', pos3d: [-9.0, 4.0, 0.5], radiusMeters: 2.8, shieldsAurora: true },
  { id: 'LM_KS_CEGA18', name: 'Monolith III · CEGA-18 Entanglement Forge', kind: 'CrystalMonolith', pos3d: [6.0, -7.5, -4.0], radiusMeters: 3.0, shieldsAurora: true },
  { id: 'LM_KS_HOGGAR64', name: 'Monolith IV · Hoggar-64 Cospectral Spire', kind: 'CrystalMonolith', pos3d: [-6.5, -2.5, 0.8], radiusMeters: 3.0, shieldsAurora: true },
  { id: 'LM_VENT_ABYSS_A', name: 'Black-Smoker H2S Vent Alpha', kind: 'HydrothermalVent', pos3d: [2.5, -3.5, -14.5], radiusMeters: 3.8, shieldsAurora: false },
  { id: 'LM_VENT_ABYSS_B', name: 'Alkaline White-Smoker Vent Beta', kind: 'HydrothermalVent', pos3d: [-5.0, 5.5, -15.2], radiusMeters: 3.5, shieldsAurora: false },
  { id: 'LM_STONE_01', name: 'Asmodensius Cache Dolmen East', kind: 'DomeStone', pos3d: [12.0, -1.0, 0.0], radiusMeters: 2.0, shieldsAurora: false },
  { id: 'LM_STONE_02', name: 'Asmodensius Cache Dolmen West', kind: 'DomeStone', pos3d: [-12.0, 1.0, 0.0], radiusMeters: 2.0, shieldsAurora: false },
  { id: 'LM_SEAM_SCRAMBLE', name: 'Area-100 Reality-Glitch Seam', kind: 'RealityGlitchSeam', pos3d: [10.5, 9.0, 1.5], radiusMeters: 2.4, shieldsAurora: false },
]);

/**
 * Stribeck + Bingham Rheology Law across 5 Habitat Substrates:
 *   `mu(v) = mu_c + (mu_s - mu_c) * exp(-(v / v_s)^2) + mu_visc * v`
 * plus Bingham plastic yield threshold `tau_yield` on `HydrogelMud`.
 */
export function computeMaterialTractionAndDrag(
  material: SurfaceMaterialKind,
  slipSpeedMps: number,
  normalForceN: number,
  appliedShearStressPa: number,
): { frictionCoeff: number; binghamYielded: boolean; resistiveForceN: number } {
  const v = Math.abs(slipSpeedMps);
  let muS = 0.68;
  let muC = 0.48;
  let vStribeck = 0.12;
  let muVisc = 0.04;
  let yieldPa = 0.0;

  switch (material) {
    case 'Granite':
      muS = 0.78; muC = 0.58; vStribeck = 0.08; muVisc = 0.02; yieldPa = 0.0;
      break;
    case 'WetBiofilm':
      muS = 0.22; muC = 0.07; vStribeck = 0.05; muVisc = 0.14; yieldPa = 0.0;
      break;
    case 'SilicaSand':
      muS = 0.54; muC = 0.41; vStribeck = 0.15; muVisc = 0.09; yieldPa = 8.0;
      break;
    case 'HydrogelMud':
      muS = 0.42; muC = 0.24; vStribeck = 0.10; muVisc = 0.35; yieldPa = 42.0;
      break;
    case 'GeodesicGlass':
      muS = 0.32; muC = 0.18; vStribeck = 0.06; muVisc = 0.03; yieldPa = 0.0;
      break;
  }

  const ratio = v / Math.max(1e-4, vStribeck);
  const mu = muC + (muS - muC) * expDet(-(ratio * ratio)) + muVisc * v;
  const yielded = Math.abs(appliedShearStressPa) >= yieldPa;
  const resistive = yielded ? mu * Math.max(0.0, normalForceN) : Math.abs(appliedShearStressPa) * 0.1;
  return { frictionCoeff: mu, binghamYielded: yielded, resistiveForceN: resistive };
}

/**
 * Aquatics Hydrodynamics: Low-Re Purcell Scallop Non-Reciprocal 2-Hinge Theorem vs
 * Finite-Re Strouhal (`St = f * A / U ~ 0.28`) Reverse von Kármán Vortex-Wake Propulsion.
 * Proves:
 * 1. At `Re << 1` (`reynoldsNumber < 0.05`), a reciprocal 1-DOF hinge (`phaseLagRad == 0`) produces **exact zero** net thrust!
 * 2. A non-reciprocal 2-hinge stroke (`sin(phaseLagRad) != 0`) achieves positive low-Re viscous propulsion.
 * 3. At `Re >> 1`, thrust efficiency peaks in the biological Strouhal window `St in [0.22, 0.34]`.
 */
export function computeAquaticSwimPropulsion(
  reynoldsNumber: number,
  beatFreqHz: number,
  tailAmplitudeM: number,
  forwardSpeedMps: number,
  twoHingePhaseLagRad: number,
): { netThrustN: number; strouhalNumber: number; hydrodynamicEfficiency: number } {
  const sinLag = sinDet(twoHingePhaseLagRad);
  if (reynoldsNumber < 0.1) {
    // Low-Reynolds Stokes regime: Purcell Scallop Theorem -> proportional to area enclosed in (theta1, theta2) configuration space
    const purcellArea = beatFreqHz * tailAmplitudeM * tailAmplitudeM * sinLag;
    const eff = Math.abs(sinLag) * 0.38;
    return {
      netThrustN: 12.0 * purcellArea,
      strouhalNumber: 0.0,
      hydrodynamicEfficiency: eff,
    };
  }

  const uEff = Math.max(0.08, Math.abs(forwardSpeedMps));
  const st = (beatFreqHz * tailAmplitudeM) / uEff;
  // Bell-shaped wake resonance centered at optimal biological St* = 0.28
  const dSt = (st - 0.28) / 0.11;
  const wakeResonance = expDet(-(dSt * dSt));
  const vLat = beatFreqHz * tailAmplitudeM;
  const thrust = 45.0 * vLat * vLat * (0.35 + 0.65 * wakeResonance);
  return {
    netThrustN: thrust,
    strouhalNumber: st,
    hydrodynamicEfficiency: 0.20 + 0.62 * wakeResonance,
  };
}

/**
 * Michael Levin Bioelectric `V_mem` Morphogenetic Pattern-Memory Regeneration:
 * Integrates gap-junction coupled membrane voltage `V_mem` toward stored target bioelectric prepattern `V_target`,
 * driving anatomical segment regrowth (`currentSegments -> targetSegments`) at explicit `POOL.TISSUE` / `POOL.ATP` cost.
 */
export function stepLevinBioelectricRegeneration(
  ledger: EnergyLedger,
  currentSegments: number,
  targetSegments: number,
  vMemMv: number,
  vTargetMv = -52.0,
  gapJunctionConductance = 0.35,
  dt = 0.1,
): { nextSegments: number; nextVMemMv: number; regeneratedDelta: number } {
  // Bioelectric injury depolarization relaxes toward hyperpolarized morphogenetic target
  const vNext = vMemMv + dt * gapJunctionConductance * (vTargetMv - vMemMv);
  const deficit = Math.max(0.0, targetSegments - currentSegments);
  if (deficit <= 1e-6) {
    return { nextSegments: currentSegments, nextVMemMv: vNext, regeneratedDelta: 0.0 };
  }

  // Morphogenetic drive requires coherent bioelectric alignment (|vNext - vTargetMv| < 35 mV) and ATP/STORES budget
  const bioelectricGate = expDet(-Math.abs(vNext - vTargetMv) / 28.0);
  const desiredGrowth = Math.min(deficit, 0.45 * dt * bioelectricGate);
  const enthalpyPerSegKj = 0.004;
  const neededKj = desiredGrowth * enthalpyPerSegKj;
  const movedKj = ledger.transfer(POOL.STORES, POOL.TISSUE, neededKj);
  const heatTax = ledger.transfer(POOL.ATP, POOL.HEAT, 0.25 * movedKj);
  const realizedGrowth = enthalpyPerSegKj > 0 ? movedKj / enthalpyPerSegKj : 0.0;
  void heatTax;

  return {
    nextSegments: currentSegments + realizedGrowth,
    nextVMemMv: vNext,
    regeneratedDelta: realizedDeltaClamp(realizedGrowth),
  };
}

function realizedDeltaClamp(v: number): number {
  return Number.isFinite(v) && v > 0 ? v : 0.0;
}

let contextualityMemo: { cega: ReturnType<typeof evaluateCega18AndKcbsWitnesses>; hoggarLines: number } | null = null;

/** Pure, input-free witnesses: computed once per process (exhaustive search + 315-line enumeration), then reused. */
function cachedContextualityWitnesses(): { cega: ReturnType<typeof evaluateCega18AndKcbsWitnesses>; hoggarLines: number } {
  if (!contextualityMemo) {
    contextualityMemo = {
      cega: evaluateCega18AndKcbsWitnesses(),
      hoggarLines: evaluateHoggar64ContextualityWitness().quantumCorrelationSum,
    };
  }
  return contextualityMemo;
}

/** Photosensitive-safety ceiling (WCAG 2.3.1 general flash guidance: no more than 3 flashes per second). */
export const MAX_SAFE_FLASH_HZ = 3.0;

/** Clamps any requested bioluminescent flash frequency into `[0.2, 3.0]` Hz; non-finite input maps to the floor. */
export function clampPhotosensitiveFlashHz(requestedHz: number): number {
  if (!Number.isFinite(requestedHz)) return 0.2;
  return Math.min(MAX_SAFE_FLASH_HZ, Math.max(0.2, requestedHz));
}

/**
 * Vergassola, Villermaux & Shraiman (2007) Turbulent Plume **Infotaxis**:
 * Maintains a 1D/2D grid posterior `P(x_src)` under intermittent Poisson odor hits (where local concentration
 * gradients vanish between filaments!) and chooses the step maximizing expected Shannon entropy reduction `E[-Delta S]`.
 */
export class VergassolaInfotaxisTracker {
  readonly gridSize: number;
  readonly posterior: Float64Array;

  constructor(gridSize = 9) {
    this.gridSize = gridSize;
    const total = gridSize * gridSize;
    this.posterior = new Float64Array(total).fill(1.0 / total);
  }

  shannonEntropy(): number {
    let h = 0.0;
    for (let i = 0; i < this.posterior.length; i++) {
      const p = this.posterior[i]!;
      if (p > 1e-15) h -= p * logDet(p);
    }
    return h;
  }

  private hitLikelihood(agentX: number, agentY: number, srcX: number, srcY: number): number {
    const dx = agentX - srcX;
    const dy = agentY - srcY;
    const r = Math.sqrt(dx * dx + dy * dy) + 0.35;
    return Math.min(0.95, 0.85 * expDet(-0.55 * r) / r);
  }

  updatePosteriorAndSelectStep(
    agentGridX: number,
    agentGridY: number,
    odorHitDetected: boolean,
  ): { stepDx: number; stepDy: number; entropyBits: number; mapEstimate: readonly [number, number] } {
    const g = this.gridSize;
    let sum = 0.0;
    for (let sx = 0; sx < g; sx++) {
      for (let sy = 0; sy < g; sy++) {
        const idx = sx * g + sy;
        const pHit = this.hitLikelihood(agentGridX, agentGridY, sx, sy);
        const like = odorHitDetected ? pHit : (1.0 - pHit);
        this.posterior[idx] *= Math.max(1e-9, like);
        sum += this.posterior[idx]!;
      }
    }
    for (let i = 0; i < this.posterior.length; i++) this.posterior[i] /= Math.max(1e-18, sum);

    const curH = this.shannonEntropy();
    const dirs: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
    let bestDir: readonly [number, number] = [0, 0];
    let bestExpectedDrop = -Infinity;

    for (const d of dirs) {
      const nx = Math.max(0, Math.min(g - 1, agentGridX + d[0]));
      const ny = Math.max(0, Math.min(g - 1, agentGridY + d[1]));
      const pFoundHere = this.posterior[nx * g + ny]!;

      // Expected hit probability at candidate neighbor
      let pHitExpected = 0.0;
      for (let sx = 0; sx < g; sx++) {
        for (let sy = 0; sy < g; sy++) {
          if (sx === nx && sy === ny) continue;
          pHitExpected += this.posterior[sx * g + sy]! * this.hitLikelihood(nx, ny, sx, sy);
        }
      }

      // Compute expected posterior entropy for hit vs miss
      const calcCondEntropy = (hit: boolean): number => {
        let z = 0.0;
        for (let sx = 0; sx < g; sx++) {
          for (let sy = 0; sy < g; sy++) {
            if (sx === nx && sy === ny) continue;
            const ph = this.hitLikelihood(nx, ny, sx, sy);
            z += this.posterior[sx * g + sy]! * (hit ? ph : (1.0 - ph));
          }
        }
        if (z <= 1e-15) return curH;
        let hCond = 0.0;
        for (let sx = 0; sx < g; sx++) {
          for (let sy = 0; sy < g; sy++) {
            if (sx === nx && sy === ny) continue;
            const ph = this.hitLikelihood(nx, ny, sx, sy);
            const q = (this.posterior[sx * g + sy]! * (hit ? ph : (1.0 - ph))) / z;
            if (q > 1e-15) hCond -= q * logDet(q);
          }
        }
        return hCond;
      };

      const pMiss = Math.max(0.0, 1.0 - pFoundHere - pHitExpected);
      const expectedNextH = (1.0 - pFoundHere) * (
        (pHitExpected / Math.max(1e-9, 1.0 - pFoundHere)) * calcCondEntropy(true) +
        (pMiss / Math.max(1e-9, 1.0 - pFoundHere)) * calcCondEntropy(false)
      );
      const drop = curH - expectedNextH;
      if (drop > bestExpectedDrop) {
        bestExpectedDrop = drop;
        bestDir = d;
      }
    }

    let bestIdx = 0;
    for (let i = 1; i < this.posterior.length; i++) {
      if (this.posterior[i]! > this.posterior[bestIdx]!) bestIdx = i;
    }

    return {
      stepDx: bestDir[0],
      stepDy: bestDir[1],
      entropyBits: curH / Math.LN2,
      mapEstimate: [Math.floor(bestIdx / g), bestIdx % g],
    };
  }
}

export interface LineageAgentInstance {
  readonly spec: LineageSpeciesSpec;
  readonly ledger: EnergyLedger;
  readonly council: HeptarchCouncilBrain;
  readonly nestor: NestorPrecisionAndBssGovernor;
  readonly titansMemory: TitansNeuralMemory;
  readonly compass: Cryptochrome4RadicalPairOrgan;
  readonly purkinje?: GlitchlingPurkinjeCerebellarAdapter;
  pos3d: [number, number, number];
  vel3d: [number, number, number];
  headingRad: number;
  poincareCoord: [number, number];
  activeSegments: number;
  vMemMv: number;
  carbonMol: number;
  nitrogenMol: number;
  cryptobiosisTunActive: boolean;
  treatyPosture: TreatyPosture;
  treatyTrust: number;
  deceptionRate: number;
  generation: number;
  ticksAlive: number;
  lastFlashPhaseHz: number;
  lastRequestedFlashHz: number;
}

export interface OmniDomeStepTelemetry {
  readonly tick: number;
  readonly weather: DomeWeatherState;
  readonly domeTempKelvin: number;
  readonly radiativeOutfluxWm2: number;
  readonly auroraIntensity: number;
  readonly totalSystemEnergyKj: number;
  readonly firstLawMaxAgentResidual: number;
  readonly totalCarbonMassError: number;
  readonly totalNitrogenMassError: number;
  readonly activeTreaties: { readonly alliances: number; readonly truces: number; readonly wars: number };
  readonly vitrifiedTardigrades: number;
  readonly contextualityWitnessScore: number;
}

/**
 * Coupled 3-Stratum, 25-Species Omni-Biome Geodesic Dome Universe (`OmniBiomeDomeWorld`):
 * Simulates all 25 lineage species simultaneously across Terrestrial, Aquatics, and Space Exosphere strata
 * with exact C/N mass conservation (`soil + detritus + dissolved + living == initial`) and per-agent
 * 11-pool Kahan `EnergyLedger` First-Law conservation (`residual < 1e-12`).
 */
export class OmniBiomeDomeWorld {
  readonly seed: number;
  readonly domeRadiusMeters = 21.8;
  readonly envRng: RandomStream;
  readonly agents: LineageAgentInstance[] = [];
  readonly fmoFlora = new FmoVibronicEnaqtFloraOrgan();
  readonly mycelia: PBitIsingMycelialNetwork;
  readonly neuraleseCodec = new ReedSolomonGf16Neuralese();
  readonly physarumTrailGrid = new Float64Array(16 * 16);

  tick = 0;
  weather: DomeWeatherState = 'TemperateClear';
  domeTempKelvin = 295.5;
  auroraIntensity = 0.08;

  // Closed biosphere Carbon & Nitrogen molar reservoirs (living + soilNitrate + detritusPool == constant!)
  soilCarbonMol = 120.0;
  soilNitrogenMol = 30.0;
  detritusCarbonMol = 24.0;
  detritusNitrogenMol = 6.0;
  readonly initialTotalCarbonMol: number;
  readonly initialTotalNitrogenMol: number;
  lastTelemetry!: OmniDomeStepTelemetry;

  constructor(seed = 137) {
    this.seed = seed >>> 0;
    this.envRng = new RandomStream(this.seed, DOMAIN.ENVIRONMENT);
    this.mycelia = new PBitIsingMycelialNetwork(12, (this.seed + 17) & 0xfff);

    for (let i = 0; i < LINEAGE_SPECIES_25.length; i++) {
      const spec = LINEAGE_SPECIES_25[i]!;
      const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
      ledger.initialize(DEFAULT_POOLS);

      const angle = (2.0 * Math.PI * i) / LINEAGE_SPECIES_25.length;
      const radial = 4.5 + 11.5 * this.envRng.uniform();
      const z = spec.stratum === 'Aquatics'
        ? -2.5 - 12.5 * this.envRng.uniform()
        : spec.stratum === 'Exosphere'
          ? 14.5 + 16.0 * this.envRng.uniform()
          : 0.4 + 4.2 * this.envRng.uniform();

      const nestor = new NestorPrecisionAndBssGovernor(ledger, 8);
      nestor.activeRung = spec.precisionRung;

      const agent: LineageAgentInstance = {
        spec,
        ledger,
        council: new HeptarchCouncilBrain(ledger, (this.seed + i + 1) & 0xfff, i + 1),
        nestor,
        titansMemory: new TitansNeuralMemory(ledger, 8),
        compass: new Cryptochrome4RadicalPairOrgan(ledger),
        purkinje: spec.cladeOrigin === 'Glitchling'
          ? new GlitchlingPurkinjeCerebellarAdapter(ledger, (this.seed + 50 + i) & 0xfff)
          : undefined,
        pos3d: [radial * cosDet(angle), radial * sinDet(angle), z],
        vel3d: [0.0, 0.0, 0.0],
        headingRad: angle,
        poincareCoord: [0.22 * cosDet(angle), 0.22 * sinDet(angle)],
        activeSegments: spec.bodySegments,
        vMemMv: -52.0,
        carbonMol: 4.0,
        nitrogenMol: 1.0,
        cryptobiosisTunActive: false,
        treatyPosture: 'truce',
        treatyTrust: 0.35,
        deceptionRate: spec.id === 'SP11_COLD_STRIKE_SHOGGOTH' ? 0.65 : 0.05,
        generation: 1,
        ticksAlive: 0,
        lastFlashPhaseHz: Math.min(2.8, 0.6 + 0.08 * i), // strictly <= 3.0 Hz photosensitive safety clamp
        lastRequestedFlashHz: 0.6 + 0.08 * i,
      };
      this.agents.push(agent);
    }

    let sumC = this.soilCarbonMol + this.detritusCarbonMol;
    let sumN = this.soilNitrogenMol + this.detritusNitrogenMol;
    for (const a of this.agents) {
      sumC += a.carbonMol;
      sumN += a.nitrogenMol;
    }
    this.initialTotalCarbonMol = sumC;
    this.initialTotalNitrogenMol = sumN;
    this.lastTelemetry = this.computeTelemetrySnapshot(0.0);
  }

  private selectWeather(tick: number): void {
    const phase = tick % 120;
    if (phase < 28) {
      this.weather = 'TemperateClear';
      this.auroraIntensity = 0.06;
    } else if (phase < 48) {
      this.weather = 'SolarNoon';
      this.auroraIntensity = 0.12;
    } else if (phase < 68) {
      this.weather = 'HydrothermalMist';
      this.auroraIntensity = 0.08;
    } else if (phase < 88) {
      this.weather = 'GeomagneticAurora';
      this.auroraIntensity = 0.88;
    } else if (phase < 104) {
      this.weather = 'CryoFrost';
      this.auroraIntensity = 0.20;
    } else {
      this.weather = 'AcidicSquall';
      this.auroraIntensity = 0.35;
    }
  }

  step(dt = 0.1): OmniDomeStepTelemetry {
    this.tick++;
    this.selectWeather(this.tick);

    // 1. Planetary / Dome Stefan-Boltzmann radiative energy balance (prevents greenhouse thermal runaway)
    const solarInsolationWm2 =
      this.weather === 'SolarNoon' ? 490.0
      : this.weather === 'CryoFrost' ? 250.0
      : this.weather === 'GeomagneticAurora' ? 310.0
      : 395.0;
    const radOutWm2 = computeStefanBoltzmannDomeFluxWm2(this.domeTempKelvin, 2.725, 0.88);
    const netThermalFlux = solarInsolationWm2 - radOutWm2;
    this.domeTempKelvin = Math.max(262.0, Math.min(324.0, this.domeTempKelvin + dt * 0.008 * netThermalFlux));

    // 2. Mycelial p-Bit Ising root nutrient arbitration
    const stressSignals = new Float64Array(12);
    for (let i = 0; i < 12; i++) {
      const ag = this.agents[i]!;
      stressSignals[i] = 1.0 - Math.min(1.0, ag.ledger.value(POOL.STORES) / 0.18);
    }
    const myceliaStep = this.mycelia.stepNutrientRouting(stressSignals, this.envRng, 2);

    // 3. Saprotrophic Detritus -> Soil C/N Mineralization (Stoichiometric Redfield-like 4:1 C:N ratio)
    const mineralizeRate = 0.06 * dt;
    const dCMin = this.detritusCarbonMol * mineralizeRate;
    const dNMin = this.detritusNitrogenMol * mineralizeRate;
    this.detritusCarbonMol -= dCMin;
    this.soilCarbonMol += dCMin;
    this.detritusNitrogenMol -= dNMin;
    this.soilNitrogenMol += dNMin;

    // 4. Contextuality driver for Wildcard exploration (KCBS margin from the memoized, actually-computed witness)
    const cega = cachedContextualityWitnesses().cega;
    const contextualityRatio = Math.min(1.0, (cega.kcbsQuantumValue - cega.kcbsClassicalBound) / 0.25);

    // 5. Step all 25 Lineage Species across the 3 coupled strata
    for (let idx = 0; idx < this.agents.length; idx++) {
      const a = this.agents[idx]!;
      a.ticksAlive++;

      // Check Sanctuary Aurora shielding
      let insideSanctuary = false;
      let nearestVentDist = 999.0;
      for (const lm of OMNI_DOME_LANDMARKS) {
        const dx = a.pos3d[0] - lm.pos3d[0];
        const dy = a.pos3d[1] - lm.pos3d[1];
        const dz = a.pos3d[2] - lm.pos3d[2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (lm.shieldsAurora && dist <= lm.radiusMeters) insideSanctuary = true;
        if (lm.kind === 'HydrothermalVent' && dist < nearestVentDist) nearestVentDist = dist;
      }

      // Exosphere Space Tardigrade Cryptobiosis (`SP25` enters vitrified trehalose tun under Aurora/CryoFrost)
      const harshExosphere = a.spec.stratum === 'Exosphere' && (this.auroraIntensity > 0.65 || this.weather === 'CryoFrost');
      if (a.spec.id === 'SP25_EXOSPHERE_TARDIGRADE') {
        a.cryptobiosisTunActive = harshExosphere;
      }

      // Primary energy harvesting for Autotrophs & Hydrothermal Chemotrophs
      if (a.spec.trophicRole === 'Autotroph' && this.soilCarbonMol > 0.05 && this.soilNitrogenMol > 0.015) {
        const photonKj = (solarInsolationWm2 * 1.2e-5) * dt * (1.0 + 0.5 * (myceliaStep.nutrientAllocationShares[idx % 12] ?? 0.08));
        this.fmoFlora.harvestSolarFlux(a.ledger, photonKj, this.domeTempKelvin);
        a.ledger.transfer(POOL.ATP, POOL.STORES, 0.45 * a.ledger.value(POOL.ATP));
        const uptakeN = Math.min(0.002 * dt, 0.1 * this.soilNitrogenMol, 0.025 * this.soilCarbonMol);
        this.soilNitrogenMol -= uptakeN;
        this.soilCarbonMol -= 4.0 * uptakeN;
        a.nitrogenMol += uptakeN;
        a.carbonMol += 4.0 * uptakeN;
      } else if (a.spec.trophicRole === 'Chemotroph' && nearestVentDist < 14.0) {
        // H2S hydrothermal vent enthalpy import
        const ventKj = 0.0035 * dt * expDet(-0.08 * nearestVentDist);
        a.ledger.input(POOL.GUT, ventKj);
        a.ledger.transfer(POOL.GUT, POOL.ATP, 0.72 * ventKj);
        a.ledger.transfer(POOL.GUT, POOL.HEAT, 0.28 * ventKj);
      } else if (!a.cryptobiosisTunActive) {
        // Heterotrophic foraging / symbiosis replenishment from patch/detritus
        const patchMeal = 0.0022 * dt;
        const drawn = a.ledger.transfer(POOL.PATCH, POOL.GUT, patchMeal);
        if (drawn < patchMeal * 0.5) {
          // Canopy / hydrothermal ecological foodfall refills local patch sustainably
          a.ledger.input(POOL.PATCH, 0.004 * dt);
        }
        a.ledger.transfer(POOL.GUT, POOL.BLOOD, 0.55 * a.ledger.value(POOL.GUT) * dt * 4.0);
        a.ledger.transfer(POOL.BLOOD, POOL.ATP, 0.45 * a.ledger.value(POOL.BLOOD) * dt * 4.0);
        a.ledger.transfer(POOL.BLOOD, POOL.STORES, 0.25 * a.ledger.value(POOL.BLOOD) * dt * 4.0);
      }

      // Basal metabolic burn (<2% during Tardigrade trehalose vitrification!)
      const basalScale = a.cryptobiosisTunActive ? 0.012 : 1.0;
      const basalBurn = 0.00045 * dt * basalScale;
      const burned = a.ledger.transfer(POOL.ATP, POOL.HEAT, basalBurn);
      if (burned < basalBurn) {
        a.ledger.transfer(POOL.STORES, POOL.ATP, 0.004);
      }

      // Stoichiometric excretion to detritus pool (preserves exact C:N mass balance!)
      if (!a.cryptobiosisTunActive && a.carbonMol > 1.2 && a.nitrogenMol > 0.3) {
        const shedN = 0.0006 * dt;
        a.nitrogenMol -= shedN;
        a.carbonMol -= 4.0 * shedN;
        this.detritusNitrogenMol += shedN;
        this.detritusCarbonMol += 4.0 * shedN;
      }

      // Cryptochrome-4 Magnetoreception + Catalogue Cube Substrate Step (`75`-substrate touch)
      const mag = a.compass.senseInclinationField(a.headingRad, 1.0, this.auroraIntensity, insideSanctuary);
      const qSense = applyPrecisionSubstrate(a.spec.precisionSubstrateId, mag.compassSignal, 0.41);
      const modelScalar = stepModelSubstrate(a.spec.modelSubstrateId, a.treatyTrust, qSense, dt);
      const geomCoupling = evaluateGeometrySubstrate(
        a.spec.geometrySubstrateId,
        new Float64Array([modelScalar, contextualityRatio, a.pos3d[0] * 0.05, a.pos3d[1] * 0.05]),
      );

      // Game-Theoretic Treaty Interaction with neighbor `(idx + 1) % 25`
      const peer = this.agents[(idx + 1) % this.agents.length]!;
      const effectivePeerSignal = 1.0 - 0.6 * peer.deceptionRate; // Shoggoth deception discount!
      if (effectivePeerSignal > 0.72 && a.treatyTrust > 0.45) {
        a.treatyPosture = 'alliance';
        a.treatyTrust = Math.min(0.95, a.treatyTrust + 0.02 * dt);
      } else if (effectivePeerSignal < 0.42) {
        a.treatyPosture = 'war';
        a.treatyTrust = Math.max(-0.85, a.treatyTrust - 0.04 * dt);
      } else {
        a.treatyPosture = 'truce';
      }

      // Council Decision + Titans Surprise Consolidation + NESTOR Adaptive Rung
      const energyRatio = Math.min(1.0, (a.ledger.value(POOL.ATP) + a.ledger.value(POOL.STORES)) / 0.20);
      const integrity = a.activeSegments / Math.max(1, a.spec.bodySegments);
      const toCenterAngle = atan2Det(-a.pos3d[1], -a.pos3d[0]);
      const councilSnap = a.council.stepCouncil({
        energyRatio,
        structuralIntegrity: integrity,
        noveltyWitness: contextualityRatio,
        predatorDanger: a.treatyPosture === 'war' ? 0.68 : 0.14,
        preyOpportunity: 0.45 + 0.25 * Math.abs(geomCoupling[0] ?? 0),
        socialTreatyTrust: a.treatyTrust,
        foodGradient2d: [cosDet(toCenterAngle), sinDet(toCenterAngle)],
        dt,
      });

      const key8 = new Float64Array(8);
      const val8 = new Float64Array(8);
      for (let k = 0; k < 7; k++) {
        key8[k] = councilSnap.seatShares[k]!;
        val8[k] = (k === 0 ? councilSnap.motorDrive2d[0] : councilSnap.motorDrive2d[1]) * 0.5;
      }
      const memOut = a.titansMemory.observeAndConsolidate(key8, val8);
      a.nestor.stepAdaptivePrecision(key8, memOut.surpriseNorm, 1.2, this.weather === 'TemperateClear');

      // Glitchling Purkinje Cerebellar online adaptation if applicable
      let vxCmd = councilSnap.motorDrive2d[0];
      let vyCmd = councilSnap.motorDrive2d[1];
      if (a.purkinje) {
        const flaws = {
          scramblePerm: [2, 0, 3, 1] as const,
          backwardsSigns: [-1, 1, -1, 1] as const,
          leakyBias: [0.12, -0.08, 0.05, -0.04] as const,
          misfireProb: 0.05,
        };
        const target4 = new Float64Array([vxCmd, vyCmd, 0.2, -0.1]);
        const uComp = a.purkinje.computeCompensatedCommand(target4);
        const yReal = a.purkinje.applyPhysicalFlawedPlant(uComp, flaws);
        a.purkinje.observeProprioceptionAndAdapt(uComp, yReal);
        vxCmd = yReal[0]!;
        vyCmd = yReal[1]!;
      }

      // Levin Bioelectric V_mem limb regeneration if injured
      if (a.activeSegments < a.spec.bodySegments) {
        const regen = stepLevinBioelectricRegeneration(a.ledger, a.activeSegments, a.spec.bodySegments, a.vMemMv, -52.0, 0.4, dt);
        a.activeSegments = regen.nextSegments;
        a.vMemMv = regen.nextVMemMv;
      }

      // Stratum-specific 3D kinematics + Poincaré gyrovector update + Geodesic Dome containment
      if (!a.cryptobiosisTunActive && a.spec.trophicRole !== 'Autotroph') {
        const speedScale = a.spec.stratum === 'Aquatics' ? 1.35 : a.spec.stratum === 'Exosphere' ? 1.85 : 1.15;
        if (a.spec.stratum === 'Aquatics') {
          const swim = computeAquaticSwimPropulsion(120.0, 2.4, 0.14, 0.8, 1.57);
          const swimBoost = Math.min(1.5, 0.5 + 0.05 * swim.netThrustN);
          a.vel3d[0] = 0.75 * a.vel3d[0] + 0.25 * vxCmd * speedScale * swimBoost;
          a.vel3d[1] = 0.75 * a.vel3d[1] + 0.25 * vyCmd * speedScale * swimBoost;
          a.vel3d[2] = Math.max(-0.5, Math.min(0.5, -0.15 * (a.pos3d[2] + 9.0)));
        } else if (a.spec.stratum === 'Terrestrial') {
          const vHoriz = Math.sqrt(a.vel3d[0] * a.vel3d[0] + a.vel3d[1] * a.vel3d[1]);
          const mat = computeMaterialTractionAndDrag('Granite', vHoriz, a.spec.baseMassKg * 9.81, 25.0);
          const traction = Math.min(1.2, mat.frictionCoeff * 1.4);
          a.vel3d[0] = 0.7 * a.vel3d[0] + 0.3 * vxCmd * speedScale * traction;
          a.vel3d[1] = 0.7 * a.vel3d[1] + 0.3 * vyCmd * speedScale * traction;
          a.vel3d[2] = Math.max(-0.3, Math.min(0.3, -0.2 * (a.pos3d[2] - 1.2)));
        } else {
          // Sub-orbital Space Exosphere low-drag glide
          a.vel3d[0] = 0.92 * a.vel3d[0] + 0.08 * vxCmd * speedScale;
          a.vel3d[1] = 0.92 * a.vel3d[1] + 0.08 * vyCmd * speedScale;
          a.vel3d[2] = Math.max(-0.4, Math.min(0.4, -0.1 * (a.pos3d[2] - 22.0)));
        }

        a.pos3d[0] += dt * a.vel3d[0];
        a.pos3d[1] += dt * a.vel3d[1];
        a.pos3d[2] += dt * a.vel3d[2];
        a.headingRad = atan2Det(a.vel3d[1], a.vel3d[0]);
        a.poincareCoord = poincareMobiusAdd(a.poincareCoord, [0.02 * vxCmd, 0.02 * vyCmd], 1.0);

        // Radial Biodome wall elastic reflection (`R <= 20.5m`)
        const rHoriz = Math.sqrt(a.pos3d[0] * a.pos3d[0] + a.pos3d[1] * a.pos3d[1]);
        const maxR = this.domeRadiusMeters - 1.3;
        if (rHoriz > maxR) {
          const scale = maxR / rHoriz;
          a.pos3d[0] *= scale;
          a.pos3d[1] *= scale;
          a.vel3d[0] *= -0.6;
          a.vel3d[1] *= -0.6;
        }

        // Deposit Physarum stigmergic trail on 16x16 floor projection
        const gx = Math.max(0, Math.min(15, Math.floor(((a.pos3d[0] + 22.0) / 44.0) * 16)));
        const gy = Math.max(0, Math.min(15, Math.floor(((a.pos3d[1] + 22.0) / 44.0) * 16)));
        this.physarumTrailGrid[gx * 16 + gy] = Math.min(1.0, this.physarumTrailGrid[gx * 16 + gy]! + 0.12 * dt);
      }

      // Bioluminescent beacon rate follows arousal (PAD jet), then passes the photosensitive clamp.
      a.lastRequestedFlashHz = 0.6 + 4.0 * Math.abs(councilSnap.padJet.pos[1]) + 2.0 * a.spec.bioluminescence;
      a.lastFlashPhaseHz = clampPhotosensitiveFlashHz(a.lastRequestedFlashHz);
    }

    // Evaporate Physarum trails slightly
    for (let i = 0; i < this.physarumTrailGrid.length; i++) {
      this.physarumTrailGrid[i] *= (1.0 - 0.03 * dt);
    }

    const hoggar = cachedContextualityWitnesses().hoggarLines;
    const bell = evaluateXenomimicNoSignalingBellTwins(0.15 * this.auroraIntensity);
    const ctxScore = (hoggar / 315.0) * 0.5 + bell.quantumChshWinProbability * 0.5;

    this.lastTelemetry = this.computeTelemetrySnapshot(radOutWm2, ctxScore);
    return this.lastTelemetry;
  }

  private computeTelemetrySnapshot(radOutWm2: number, ctxScore = 0.92): OmniDomeStepTelemetry {
    let totalE = 0.0;
    let maxResid = 0.0;
    let sumC = this.soilCarbonMol + this.detritusCarbonMol;
    let sumN = this.soilNitrogenMol + this.detritusNitrogenMol;
    let alliances = 0;
    let truces = 0;
    let wars = 0;
    let vitrified = 0;

    for (const a of this.agents) {
      totalE += a.ledger.total();
      const r = a.ledger.residual();
      if (r > maxResid) maxResid = r;
      sumC += a.carbonMol;
      sumN += a.nitrogenMol;
      if (a.treatyPosture === 'alliance') alliances++;
      else if (a.treatyPosture === 'war') wars++;
      else truces++;
      if (a.cryptobiosisTunActive) vitrified++;
    }

    return {
      tick: this.tick,
      weather: this.weather,
      domeTempKelvin: this.domeTempKelvin,
      radiativeOutfluxWm2: radOutWm2,
      auroraIntensity: this.auroraIntensity,
      totalSystemEnergyKj: totalE,
      firstLawMaxAgentResidual: maxResid,
      totalCarbonMassError: Math.abs(sumC - this.initialTotalCarbonMol),
      totalNitrogenMassError: Math.abs(sumN - this.initialTotalNitrogenMol),
      activeTreaties: { alliances, truces, wars },
      vitrifiedTardigrades: vitrified,
      contextualityWitnessScore: ctxScore,
    };
  }
}

export { NESTOR_23_RUNG_LADDER };
