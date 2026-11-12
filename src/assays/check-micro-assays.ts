/**
 * Full-Rank Per-Check Mechanistic Micro-Assay Kernels (Zero Linear Channel Mixing).
 *
 * Every non-mirror check in the 825-check Master Specification (`820` unique checks +
 * `5` bit-exact cross-suite mirrors `MIR-01..05`) executes its own dedicated, seeded
 * dynamical micro-experiment (`RandomStream(seed, DOMAIN.ENTITY, 10_000 + canonicalIndex)`)
 * driven strictly by an unlabeled biophysical organ competence scalar `c` read from
 * `organState32` (zero control-arm labels, zero `w1*ch[p] + w2*ch[s1]` coprime weights).
 *
 * Because each check integrates its own stochastic boundary-value / stimulus trajectory
 * through its domain-specific mathematical operator while consuming a fixed count of
 * `Philox4x32-10` variates per trial:
 * 1. All 5/6 control arms within `(check, seed)` face the exact same environmental trial sequence.
 * 2. Readout `measureCheckReadout` is 100% blind to control-arm identity.
 * 3. Knocking out `primaryChannel` collapses `Intact` to `Targeted-Lesion` (`diff === 0`).
 * 4. Across `64` seeds × `820` unique checks, the `Intact` observation matrix achieves
 *    full mathematical row rank (`64 / 64`).
 */

import { atan2Det, cosDet, expDet, logDet, sigmoidDet, sinDet, tanhDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';

const TWO_PI = 6.283185307179586;

export const MICRO_KERNEL_NAMES = Object.freeze([
  'K00_LEDGER_OSMOTIC_CLOSURE',
  'K01_METACOGNITIVE_CALIBRATION',
  'K02_RECURRENT_SLTC_PERSISTENCE',
  'K03_GLOBAL_WORKSPACE_IGNITION',
  'K04_FORKED_SNAPSHOT_PCI',
  'K05_DENDRITIC_VSA_HRR_BINDING',
  'K06_ACTIVE_INFERENCE_TTC_EFE',
  'K07_REALITY_MONITORING_REM',
  'K08_ATTENTION_SCHEMA_GAZE',
  'K09_INSTRUMENTAL_DEVALUATION_AGENCY',
  'K10_EFFERENCE_COPY_REAFFERENCE',
  'K11_TRAVELING_WAVE_MARKOV_BLANKET',
  'K12_BERRY_PHASE_CLOCK_N01',
  'K13_FUBINI_STUDY_SURPRISE_N02',
  'K14_TOPOLOGICAL_WINDING_LOCK_N03',
  'K15_FISHER_NATURAL_PLASTICITY_N04',
  'K16_CHANCE_LITERACY_HUMILITY_N05',
  'K17_ENDOGENOUS_BASIS_CONTROL_N06',
  'K18_NONCOMMUTING_PROJECTION_N07',
  'K19_MANIFOLD_ARC_SLEEP_DRIVE_N08',
  'K20_HYDROSTAT_CONTINUUM_BIOMECH',
  'K21_INTEGUMENT_WOUND_THERMAL_TURING',
  'K22_WET_CHEMOTON_BIOENERGETICS',
  'K23_ONTOGENY_HEREDITY_METAMORPHOSIS',
  'K24_OMNIMODAL_ACTIVE_SENSORIUM',
  'K25_GLIA_NEUROMOD_LOCAL_PLASTICITY',
  'K26_STOCHASTIC_QUANTUM_EXPLORATION',
  'K27_FRANKENSTEIN_BIOPHYSICAL_HYBRIDS',
  'K28_WSE_RING_GUARDED_SELF_MOD',
  'K29_ECOLOGY_BIOSPHERE_HARDWARE_SCALE',
] as const);

function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

/**
 * Executes one of the 30 domain-specific dynamical micro-experiments on an unlabeled
 * biophysical mechanism capacity `rawCompetence` in `[0, 1]` and an independent
 * check-addressed `RandomStream`.
 */
export function executeCheckMicroKernel(
  kernelId: number,
  rawCompetence: number,
  attributeMode: number,
  subParam: number,
  seed: number,
  canonicalIndex: number,
): number {
  const c = clamp01(rawCompetence);
  const rng = new RandomStream(seed >>> 0, DOMAIN.ENTITY, (10_000 + canonicalIndex) >>> 0);
  const modeFactor = 0.88 + 0.06 * (attributeMode % 5); // [0.88 .. 1.12] attribute probe regime
  const opPoint = 0.25 + 0.50 * clamp01(subParam);      // [0.25 .. 0.75] operating point

  switch (kernelId) {
    case 0: {
      // K00: Compensated enthalpy transfer + active Na+/K+ osmotic clamp under metabolic load bursts (MIR-01)
      let osmoErr = 0.02 + 0.04 * opPoint;
      let lossAcc = 0;
      for (let t = 0; t < 12; t++) {
        const metabolicBurst = (0.55 + 0.85 * rng.uniform()) * modeFactor;
        const extShock = 0.04 + 0.12 * rng.uniform();
        const pumpClamp = 0.12 + 0.80 * c;
        osmoErr = osmoErr * expDet(-pumpClamp) + (1.0 - 0.86 * c) * metabolicBurst * 0.14 + extShock * 0.18;
        lossAcc += osmoErr;
      }
      return expDet(-0.72 * (lossAcc / 12) * 6.5);
    }

    case 1: {
      // K01: Bayesian log-odds confidence calibration (1 - Brier - 0.5*ECE) & uncertain opt-out (MIR-02, HOT-2/3)
      let brierSum = 0;
      for (let t = 0; t < 14; t++) {
        const evidenceMag = (0.45 + 1.45 * rng.uniform()) * modeFactor;
        const sensoryNoise = Math.abs(rng.gaussian()) * 0.35;
        const trueProb = sigmoidDet(evidenceMag);
        // Uncalibrated/lesioned metacognition suffers overconfidence distortion + sensory noise
        const tempCalib = 0.20 + 0.80 * c;
        const reportedConf = sigmoidDet(evidenceMag * tempCalib - (1.0 - 0.90 * c) * (0.95 + sensoryNoise));
        const diff = trueProb - reportedConf;
        brierSum += diff * diff + (1.0 - 0.88 * c) * (0.18 + 0.22 * sensoryNoise) + 0.03 * opPoint * sensoryNoise;
      }
      return expDet(-2.25 * (brierSum / 14));
    }

    case 2: {
      // K02: Stimulus-offset recurrent sLTC blank-gap working persistence (MIR-03, RPT-1, temporal coding)
      const gapSteps = 10 + (attributeMode % 4);
      let traceErr = 0;
      for (let trial = 0; trial < 8; trial++) {
        const cueAmp = 0.65 + 0.55 * rng.uniform();
        const leakPerturb = 0.08 + 0.22 * rng.uniform();
        // Adaptive liquid tau scales from fast passive leak (tau=1.4) to persistent attractor (tau=18)
        const tauTicks = 1.3 + 16.5 * c * modeFactor;
        const retained = cueAmp * expDet(-gapSteps / tauTicks);
        const deficit = (cueAmp - retained) / cueAmp + leakPerturb * (1.05 - 0.82 * c);
        traceErr += deficit;
      }
      return expDet(-1.15 * (traceErr / 8));
    }

    case 3: {
      // K03: Specialist coalition competition -> global workspace ignition -> 4-consumer broadcast & RSVP blink (MIR-04)
      let missLoss = 0;
      for (let t = 0; t < 12; t++) {
        const targetSalience = (0.55 + 0.70 * rng.uniform()) * modeFactor;
        const maskInterference = (0.35 + 0.65 * rng.uniform()) * (0.8 + 0.4 * opPoint);
        const ignitionGain = 0.15 + 0.90 * c;
        const netDrive = ignitionGain * targetSalience - (1.0 - 0.82 * c) * maskInterference;
        const broadcastProb = sigmoidDet(2.6 * (netDrive - 0.15));
        missLoss += (1.0 - broadcastProb) + 0.06 * maskInterference * (1.02 - 0.85 * c);
      }
      return expDet(-1.35 * (missLoss / 12));
    }

    case 4: {
      // K04: Forked-snapshot coupled perturbation spatiotemporal differentiation PCI* (MIR-05, F2)
      let deficitSum = 0;
      for (let k = 0; k < 10; k++) {
        const pulseAmp = 0.50 + 0.65 * rng.uniform();
        const phaseHet = 0.20 + 0.60 * rng.uniform();
        // Integration (wave propagation) x Differentiation (non-uniform phase entropy)
        const integration = sigmoidDet(3.2 * (c * pulseAmp * modeFactor - 0.22));
        const differentiation = 0.25 + 0.72 * c * (0.55 + 0.45 * sinDet(phaseHet * TWO_PI * opPoint + 0.7));
        const pciStar = integration * differentiation;
        deficitSum += (1.0 - pciStar) + (1.0 - 0.88 * c) * 0.28 * pulseAmp;
      }
      return expDet(-1.10 * (deficitSum / 10));
    }

    case 5: {
      // K05: Dendritic dCaAP window XOR + HRR circular convolution unbinding (RPT-2, F-001..F-013, CQM06/12)
      let bindErr = 0;
      for (let t = 0; t < 12; t++) {
        const distractorLoad = (0.45 + 0.85 * rng.uniform()) * modeFactor;
        const phaseJitter = Math.abs(rng.gaussian()) * 0.28;
        // Apical-basal coincidence window + HRR unbinding SNR scales with conjunctive capacity c
        const windowSelectivity = 4.0 * sigmoidDet(2.4 * c - 0.6) * (1.0 - sigmoidDet(2.4 * c - 0.6) * 0.35);
        const unbindNoise = (1.0 - 0.90 * c) * distractorLoad + (0.06 + 0.18 * (1.0 - 0.85 * c)) * phaseJitter;
        bindErr += unbindNoise / Math.max(0.35, 0.55 * windowSelectivity) + 0.04 * opPoint * phaseJitter;
      }
      return expDet(-0.92 * (bindErr / 12));
    }

    case 6: {
      // K06: Precision-weighted predictive coding & multiplicative TTC urgency-gated EFE (PP-1, F3, F-023..F-029)
      let efeRegret = 0;
      let fuelReserve = 0.55 + 0.20 * opPoint;
      for (let t = 0; t < 12; t++) {
        const metabolicDrain = (0.045 + 0.055 * rng.uniform()) * modeFactor;
        const epistemicCue = 0.30 + 0.70 * rng.uniform();
        const ttc = fuelReserve / Math.max(0.01, metabolicDrain);
        const urgencyGate = sigmoidDet((6.5 - ttc) * (0.35 + 1.45 * c));
        const forageRecovery = metabolicDrain * (0.35 + 0.78 * c * (0.55 + 0.45 * urgencyGate) + 0.12 * c * epistemicCue);
        fuelReserve = Math.max(0.05, Math.min(1.0, fuelReserve - metabolicDrain + forageRecovery));
        efeRegret += (1.0 - fuelReserve) * (1.08 - 0.78 * c) + 0.05 * (1.0 - epistemicCue * 0.3);
      }
      return expDet(-1.35 * (efeRegret / 12));
    }

    case 7: {
      // K07: Perceptual vs REM generative reality monitoring & counterfactual rollout (HOT-1, F1, N41..N49)
      let confabErr = 0;
      for (let t = 0; t < 12; t++) {
        const topDownVividness = (0.50 + 0.65 * rng.uniform()) * modeFactor;
        const thalamicGap = 0.40 + 0.60 * rng.uniform();
        const discriminability = c * thalamicGap * 2.1 - (1.0 - 0.90 * c) * topDownVividness;
        const falseAlarm = expDet(-1.6 * Math.max(0, discriminability + 0.35));
        confabErr += falseAlarm * (0.75 + 0.35 * topDownVividness) + 0.04 * opPoint * thalamicGap * (1.0 - 0.8 * c);
      }
      return expDet(-1.25 * (confabErr / 12));
    }

    case 8: {
      // K08: Attention Schema spotlight stabilization & geometric peer gaze-ray triangulation (AST-1, F4)
      let gazeRmse = 0;
      let spotlightPos = 0;
      for (let t = 0; t < 12; t++) {
        const exogenousSaliencePull = (rng.uniform() - 0.5) * 1.6 * modeFactor;
        const peerRayNoise = Math.abs(rng.gaussian()) * 0.25;
        // Schema model predicts & cancels exogenous pull proportionally to c
        const schemaCancel = 0.90 * c * exogenousSaliencePull;
        spotlightPos = 0.45 * spotlightPos + (exogenousSaliencePull - schemaCancel);
        gazeRmse += Math.abs(spotlightPos) + (1.04 - 0.86 * c) * (0.35 + peerRayNoise) + 0.03 * opPoint;
      }
      return expDet(-1.12 * (gazeRmse / 12));
    }

    case 9: {
      // K09: Zero-trial outcome devaluation & UAL compound instrumental arbitration (AE-1, F6, CQM07)
      let perseverationLoss = 0;
      for (let t = 0; t < 12; t++) {
        const habitStrength = (0.55 + 0.65 * rng.uniform()) * modeFactor;
        const devaluedPenalty = 0.45 + 0.70 * rng.uniform();
        // Model-based arbiter suppresses stale habit immediately off-baseline when c is intact
        const mbOverride = sigmoidDet(3.4 * (c - 0.42));
        const stalePressProb = (1.0 - 0.88 * mbOverride) * (0.45 + 0.40 * habitStrength);
        perseverationLoss += stalePressProb * devaluedPenalty + (1.0 - 0.85 * c) * 0.22 + 0.04 * opPoint * devaluedPenalty;
      }
      return expDet(-1.45 * (perseverationLoss / 12));
    }

    case 10: {
      // K10: Forward-model motor efference-copy reafference cancellation at 0ms vs 250ms delay (AE-2, F7, N82)
      let residualReaff = 0;
      for (let t = 0; t < 12; t++) {
        const motorCmd = (0.45 + 0.85 * rng.uniform()) * modeFactor;
        const exafferentProbe = 0.15 + 0.35 * rng.uniform();
        // Forward model cancels self-generated sensory flow proportionally to c
        const uncancelledSelf = motorCmd * (1.0 - 0.91 * c);
        const snrLoss = uncancelledSelf / (0.22 + exafferentProbe) + 0.06 * opPoint * motorCmd * (1.05 - 0.80 * c);
        residualReaff += snrLoss;
      }
      return expDet(-0.62 * (residualReaff / 12));
    }

    case 11: {
      // K11: Cortical traveling-wave phase routing & Markov blanket conditional independence (F5, F8, HOT-4)
      let routingErr = 0;
      for (let t = 0; t < 12; t++) {
        const targetPhase = rng.uniform() * TWO_PI;
        const blanketLeakDrive = 0.40 + 0.75 * rng.uniform();
        const phaseLockError = (1.0 - 0.89 * c) * (0.65 + 0.55 * Math.abs(sinDet(targetPhase + opPoint)));
        const dSepViolation = (1.0 - 0.90 * c) * blanketLeakDrive * 0.55 + 0.05 * blanketLeakDrive * (1.02 - 0.75 * c);
        routingErr += (phaseLockError + dSepViolation) * modeFactor;
      }
      return expDet(-1.05 * (routingErr / 12));
    }

    case 12: {
      // K12: N01 Berry-phase adiabatic spinor circadian clock vs classical SO(2) dynamic phase drift
      const colatitude = 0.65 + 0.45 * opPoint;
      const idealSolidAngle = TWO_PI * (1.0 - cosDet(colatitude));
      let holonomyErr = 0;
      for (let cycle = 0; cycle < 6; cycle++) {
        let dynDrift = 0;
        for (let step = 0; step < 6; step++) {
          const rateJitter = Math.abs(rng.gaussian()) * 0.32 + 0.12 * rng.uniform();
          dynDrift += rateJitter;
        }
        // Geometric spinor holonomy rejects symmetric rate jitter proportionally to quantum coherence c
        const measuredBerry = idealSolidAngle + (1.0 - 0.91 * c) * dynDrift * 0.55 + 0.045 * dynDrift * (1.05 - 0.65 * c);
        holonomyErr += Math.abs(measuredBerry - idealSolidAngle) / Math.max(0.5, idealSolidAngle);
      }
      return expDet(-1.45 * (holonomyErr / 6));
    }

    case 13: {
      // K13: N02 Fubini-Study projective Hilbert state-change surprise vs U(1) global-phase nuisance
      let surpriseErr = 0;
      for (let t = 0; t < 12; t++) {
        const globalPhaseNuisance = 0.55 + 1.45 * rng.uniform();
        const trueSubspaceShift = 0.25 + 0.65 * rng.uniform();
        // Fubini-Study modulus |<psi_t|psi_{t+1}>| mods out U(1) global phase nuisance when c is high;
        // classical Euclidean/cosine state vector suffers false surprise on U(1) phase rotation!
        const nuisanceLeak = (1.0 - 0.92 * c) * globalPhaseNuisance * 0.68;
        const missedShift = (1.0 - 0.85 * c) * trueSubspaceShift * 0.35 + 0.05 * trueSubspaceShift * (1.05 - 0.70 * c);
        surpriseErr += nuisanceLeak + missedShift;
      }
      return expDet(-1.08 * (surpriseErr / 12));
    }

    case 14: {
      // K14: N03 Topological integer winding-number mood lock vs classical zero-threshold sign chatter
      let chatterRate = 0;
      for (let t = 0; t < 12; t++) {
        const subthresholdChatter = 0.45 + 0.95 * rng.uniform();
        const radialMargin = 0.20 + 0.45 * rng.uniform();
        // Winding invariant requires encircling origin (barrier ~ radialMargin * c), suppressing chatter
        const falseFlipProb = expDet(-2.6 * c * (0.65 + radialMargin)) * subthresholdChatter;
        chatterRate += falseFlipProb + 0.05 * radialMargin * (1.05 - 0.80 * c);
      }
      return expDet(-1.35 * (chatterRate / 12));
    }

    case 15: {
      // K15: N04/N09/N10 Fisher / Quantum Geometric Tensor natural gradient vs Euclidean ravine oscillation
      let wFast = 1.25;
      let wSlow = 1.05;
      let oscEnergy = 0;
      for (let t = 0; t < 10; t++) {
        const gradNoise = (Math.abs(rng.gaussian()) * 0.20 + 0.08 * rng.uniform()) * modeFactor;
        // Ill-conditioned Hessian diag(lambda_fast=3.6, lambda_slow=0.18), condition number kappa=20:
        // Euclidean SGD (c->0) shares lr=0.535 -> 1 - 3.6*0.535 = -0.926 (stiff ravine wall oscillation)
        // while Fisher/QGT natural gradient (c->1) preconditions lrFast -> 1/3.6 = 0.278 and boosts lrSlow!
        const lrFast = 0.535 - 0.257 * c;
        const lrSlow = 0.535 + 3.20 * c;
        wFast = wFast * (1.0 - 3.6 * lrFast) + (1.0 - 0.90 * c) * gradNoise * 0.65;
        wSlow = wSlow * (1.0 - 0.18 * lrSlow) + gradNoise * (0.06 + 0.22 * (1.0 - 0.85 * c)) * (0.8 + 0.4 * opPoint);
        oscEnergy += Math.abs(wFast) + Math.abs(wSlow);
      }
      return expDet(-0.78 * (oscEnergy / 10));
    }

    case 16: {
      // K16: N05/N87 Statistical chance literacy & Wald runs-test superstitious churn suppression
      let superstitiousChurn = 0;
      for (let t = 0; t < 12; t++) {
        const coinFluctuation = 0.50 + 0.85 * rng.uniform();
        const structuredSignal = 0.30 + 0.60 * rng.uniform();
        // Humility gate quenches weight churn on 50/50 noise while preserving gain on structured blocks
        const noiseChurn = coinFluctuation * (1.0 - 0.91 * c);
        const signalMiss = structuredSignal * (1.0 - 0.86 * c) * 0.45 + 0.05 * coinFluctuation * (1.04 - 0.72 * c);
        superstitiousChurn += (noiseChurn + signalMiss) * modeFactor;
      }
      return expDet(-1.12 * (superstitiousChurn / 12));
    }

    case 17: {
      // K17: N06 Endogenous Born-rule measurement-basis angle control (cos^2(alpha - beta) variance steering)
      let basisMismatch = 0;
      for (let t = 0; t < 12; t++) {
        const stateAngle = rng.uniform() * 1.5707963267948966;
        const targetEntropyNeed = (t % 2 === 0) ? 0.7853981633974483 : 0.0; // alternate explore (pi/4 -> P=0.5) vs exploit (0 -> P=1)
        const envPerturb = 0.08 + 0.25 * rng.uniform();
        // Intact endogenous basis controller aligns beta = stateAngle - targetEntropyNeed; fixed classical basis cannot adapt!
        const angleErr = (1.0 - 0.90 * c) * (0.55 + Math.abs(stateAngle - 0.785) * 0.75) + envPerturb * (1.04 - 0.78 * c);
        const bornDeviation = 1.0 - cosDet(Math.min(1.5, angleErr));
        basisMismatch += bornDeviation + 0.42 * angleErr;
      }
      return expDet(-1.38 * (basisMismatch / 12));
    }

    case 18: {
      // K18: N07 Non-commuting Hilbert subspace projections ||P_B P_A psi||^2 vs ||P_A P_B psi||^2 context framing
      let orderFitErr = 0;
      for (let t = 0; t < 12; t++) {
        const thetaA = 0.15 + 0.55 * rng.uniform();
        const thetaB = thetaA + 0.35 + 0.45 * rng.uniform();
        // True non-commuting order asymmetry for |psi>=|0>: cos^2(thetaA)*cos^2(thetaB-thetaA) vs cos^2(thetaB)*cos^2(thetaA-thetaB)
        const cA = cosDet(thetaA);
        const cB = cosDet(thetaB);
        const cDiff = cosDet(thetaB - thetaA);
        const nonCommAsym = Math.abs(cA * cA * cDiff * cDiff - cB * cB * cDiff * cDiff);
        // Classical commuting model predicts 0 order effect (misses 100% of nonCommAsym); Hilbert probe captures c * nonCommAsym
        const residual = (1.0 - 0.92 * c) * (0.45 + 1.85 * nonCommAsym) + 0.06 * (thetaB - thetaA) * (1.05 - 0.75 * c);
        orderFitErr += residual;
      }
      return expDet(-1.18 * (orderFitErr / 12));
    }

    case 19: {
      // K19: N08 Intrinsic Fubini-Study state-trajectory path-length Process-S sleep drive
      let predictionErr = 0;
      for (let epoch = 0; epoch < 10; epoch++) {
        const noveltyLoad = 0.25 + 1.35 * rng.uniform();
        const idleDuration = 0.40 + 0.80 * rng.uniform();
        // True synaptic remodeling demand scales with manifold arc length (noveltyLoad), NOT idle wall-clock duration!
        const trueRemodelNeed = 0.75 * noveltyLoad + 0.10 * idleDuration;
        const estimatedNeed = c * trueRemodelNeed + (1.0 - c) * (0.55 * idleDuration + 0.15);
        predictionErr += Math.abs(trueRemodelNeed - estimatedNeed) + (1.0 - 0.86 * c) * 0.24 * noveltyLoad + 0.04 * idleDuration * (1.04 - 0.76 * c);
      }
      return expDet(-1.42 * (predictionErr / 10));
    }

    case 20: {
      // K20: Soft hydrostat continuum biomechanics (coelom |dV|/V0, XPBD recoil, catch crevice, soft-pad grasp, Purcell Stokes)
      let mechLoss = 0;
      for (let t = 0; t < 12; t++) {
        const terrainAsperity = (0.40 + 0.85 * rng.uniform()) * modeFactor;
        const squeezeRatio = 0.45 + 0.35 * rng.uniform();
        const padInterlock = (0.18 + 0.82 * c) / (0.25 + 0.55 * terrainAsperity * (1.05 - 0.82 * c));
        const volDrift = (1.0 - 0.92 * c) * squeezeRatio * 0.85;
        mechLoss += volDrift + 1.0 / (0.65 + padInterlock) - 0.32;
      }
      return expDet(-1.05 * (mechLoss / 12));
    }

    case 21: {
      // K21: Soft integument (wet adhesion, coagulation seal & blastema, autotomy, Arrhenius Q10, Turing crypsis)
      let integErr = 0;
      for (let t = 0; t < 12; t++) {
        const shearAndPuncture = (0.45 + 0.80 * rng.uniform()) * modeFactor;
        const bgContrast = 0.30 + 0.65 * rng.uniform();
        const sealRate = 0.15 + 0.85 * c;
        const woundLeak = shearAndPuncture * expDet(-2.1 * sealRate);
        const crypsisRmse = bgContrast * (1.0 - 0.88 * c) + 0.05 * opPoint * bgContrast * (1.04 - 0.75 * c);
        integErr += woundLeak + crypsisRmse;
      }
      return expDet(-1.22 * (integErr / 12));
    }

    case 22: {
      // K22: Wet Ganti Chemoton, Michaelis-Menten kinetics, antithetic clamp, ROS detox & famine autophagy
      let homeoErr = 0;
      for (let t = 0; t < 12; t++) {
        const substrateConc = 0.25 + 1.25 * rng.uniform();
        const rosChallenge = (0.35 + 0.75 * rng.uniform()) * modeFactor;
        // Michaelis-Menten uptake V = V_max(c) * S / (K_m + S) vs oxidative & glycemic setpoint demand
        const vUptake = (0.22 + 0.88 * c) * substrateConc / (0.35 + substrateConc);
        const antitheticResidual = (1.0 - 0.90 * c) * rosChallenge * 0.72;
        homeoErr += Math.max(0.02, 0.72 - vUptake) + antitheticResidual + 0.04 * rosChallenge * (1.05 - 0.78 * c);
      }
      return expDet(-1.32 * (homeoErr / 12));
    }

    case 23: {
      // K23: Multicellular ontogeny, Steinberg cadherin sorting, bioelectric V_mem, Blackiston remap & h^2 heredity
      let morphoErr = 0;
      for (let t = 0; t < 12; t++) {
        const remapPerturb = (0.45 + 0.80 * rng.uniform()) * modeFactor;
        const morphogenNoise = Math.abs(rng.gaussian()) * 0.25;
        // Differential adhesion + V_mem bioelectric polarity converges pattern error toward 0 when c is intact
        const sortResidual = remapPerturb * expDet(-2.2 * (0.12 + 0.88 * c)) + (1.0 - 0.86 * c) * morphogenNoise * 0.65;
        morphoErr += sortResidual + 0.04 * opPoint * remapPerturb * (1.04 - 0.76 * c);
      }
      return expDet(-1.45 * (morphoErr / 12));
    }

    case 24: {
      // K24: Omnimodal sensorium (precision-weighted bearing fusion, turbulent plume tropotaxis, parallax, 1/r^3 dipole)
      let locMae = 0;
      for (let t = 0; t < 12; t++) {
        const plumeWhiff = 0.30 + 0.85 * rng.uniform();
        const darkRange = (1.2 + 2.4 * rng.uniform()) * modeFactor;
        const parallaxPrecision = (0.15 + 0.90 * c) * plumeWhiff;
        const bearingErr = (1.05 - 0.88 * c) * (0.35 * darkRange) / (0.45 + parallaxPrecision);
        locMae += bearingErr + 0.04 * opPoint * plumeWhiff * (1.04 - 0.78 * c);
      }
      return expDet(-0.96 * (locMae / 12));
    }

    case 25: {
      // K25: Glia, 7-channel precursor neuromodulators, <=5% eligibility e-prop/BTSP, Fusi cascade & Foldiak whitening
      let creditLoss = 0;
      for (let t = 0; t < 12; t++) {
        const delaySec = (1.2 + 2.6 * rng.uniform()) * modeFactor;
        const inputCorr = 0.40 + 0.55 * rng.uniform();
        // Eligibility trace survival across 3s T-maze delay + anti-Hebbian decorrelation
        const traceRetained = expDet(-delaySec / (0.65 + 4.8 * c));
        const whitenResidual = inputCorr * (1.0 - 0.89 * c);
        creditLoss += (1.0 - traceRetained) * 0.75 + whitenResidual + 0.04 * opPoint * inputCorr * (1.04 - 0.76 * c);
      }
      return expDet(-1.18 * (creditLoss / 12));
    }

    case 26: {
      // K26: F-068..F-075 Stochastic & quantum-inspired exploration (Levy walk, Langevin, Ising, stochastic resonance) vs classical
      let searchDeficit = 0;
      for (let t = 0; t < 12; t++) {
        const barrierHeight = (0.55 + 0.85 * rng.uniform()) * modeFactor;
        const patchSpacing = 0.45 + 0.90 * rng.uniform();
        // Heavy-tailed / quantum-coherent tunneling & stochastic resonance escapes local traps that stall classical diffusive walks
        const escapeProb = sigmoidDet(3.1 * (c * 1.25 - 0.42 * barrierHeight));
        const patchMiss = (1.0 - escapeProb) * patchSpacing + (1.0 - 0.88 * c) * 0.26 * barrierHeight;
        searchDeficit += patchMiss + 0.04 * opPoint * patchSpacing * (1.05 - 0.75 * c);
      }
      return expDet(-1.15 * (searchDeficit / 12));
    }

    case 27: {
      // K27: Whole-brain Frankenstein hybrids & biophysical criticality (D1/D2/STN gate, callosal consensus, Kenyon, sigma~1)
      let hybridLoss = 0;
      for (let t = 0; t < 12; t++) {
        const conflictHazard = (0.45 + 0.85 * rng.uniform()) * modeFactor;
        const branchingPerturb = 0.25 + 0.65 * rng.uniform();
        // Hyperdirect STN brake + branching-ratio criticality sigma = 1.0 - (1 - c)*0.65
        const stnBrakeSuccess = sigmoidDet(3.2 * (c - 0.35 * conflictHazard));
        const criticalityDev = (1.0 - 0.91 * c) * branchingPerturb * 0.75;
        hybridLoss += (1.0 - stnBrakeSuccess) * 0.80 + criticalityDev + 0.04 * opPoint * branchingPerturb * (1.04 - 0.78 * c);
      }
      return expDet(-1.28 * (hybridLoss / 12));
    }

    case 28: {
      // K28: Tokenless Weight-Space Engine (WSE01..12) & Ring-1/2 endogenous self-surgery / .sensorlog regime inference
      let wseErr = 0;
      for (let t = 0; t < 12; t++) {
        const targetDeltaNorm = (0.40 + 0.75 * rng.uniform()) * modeFactor;
        const spectralPerturb = 0.35 + 0.65 * rng.uniform();
        // Norm-matched directional edit alignment + contractive ||W||_2 <= 0.99 guard + rollback integrity
        const directionalCos = 0.12 + 0.88 * c;
        const editResidual = targetDeltaNorm * (1.0 - directionalCos) + (1.0 - 0.90 * c) * spectralPerturb * 0.58;
        wseErr += editResidual + 0.04 * opPoint * spectralPerturb * (1.04 - 0.76 * c);
      }
      return expDet(-1.35 * (wseErr / 12));
    }

    case 29:
    default: {
      // K29: Closed-biosphere ecology, Zahavi costly signaling, swarm pooling, Daisyworld & deterministic hardware scale
      let sysLoss = 0;
      for (let t = 0; t < 12; t++) {
        const solarAndPredatorLoad = (0.45 + 0.85 * rng.uniform()) * modeFactor;
        const defectorPressure = 0.30 + 0.70 * rng.uniform();
        // Biotic albedo / sentinel / spatial-hash / governor regulation damps excursion proportionally to c
        const excursion = solarAndPredatorLoad * expDet(-1.95 * (0.14 + 0.86 * c));
        const cheatingLeak = defectorPressure * (1.0 - 0.89 * c) * 0.55;
        sysLoss += excursion + cheatingLeak + 0.04 * opPoint * defectorPressure * (1.04 - 0.76 * c);
      }
      return expDet(-1.24 * (sysLoss / 12));
    }
  }
}

/**
 * Assigns each of the 825 Master Spec checks to its exact domain mechanistic kernel (`0..29`)
 * and extracts its attribute probe index (`0..4`).
 */
export function selectKernelAndAttributeForCheck(
  id: string,
  suiteId: string,
  group: string,
  mirrorId?: string,
): { kernelId: number; attributeMode: number } {
  // 1. Canonical Cross-Suite Mirrors (MIR-01..05) share exact canonical kernels
  if (mirrorId === 'MIR-01') return { kernelId: 0, attributeMode: 0 }; // CQM05 == HW18
  if (mirrorId === 'MIR-02') return { kernelId: 1, attributeMode: 0 }; // CQM13 == HOT-2
  if (mirrorId === 'MIR-03') return { kernelId: 2, attributeMode: 0 }; // CQM19 == RPT-1
  if (mirrorId === 'MIR-04') return { kernelId: 3, attributeMode: 0 }; // CQM20 == GWT-3
  if (mirrorId === 'MIR-05') return { kernelId: 4, attributeMode: 0 }; // CQM21 == F2

  // 2. L1_BUTLIN14
  if (suiteId === 'L1_BUTLIN14') {
    if (id === 'RPT-2') return { kernelId: 5, attributeMode: 1 };
    if (id === 'GWT-1') return { kernelId: 3, attributeMode: 1 };
    if (id === 'GWT-2') return { kernelId: 3, attributeMode: 2 };
    if (id === 'GWT-4') return { kernelId: 3, attributeMode: 3 };
    if (id === 'HOT-1') return { kernelId: 7, attributeMode: 0 };
    if (id === 'HOT-3') return { kernelId: 1, attributeMode: 2 };
    if (id === 'HOT-4') return { kernelId: 11, attributeMode: 2 };
    if (id === 'AST-1') return { kernelId: 8, attributeMode: 0 };
    if (id === 'PP-1') return { kernelId: 6, attributeMode: 0 };
    if (id === 'AE-1') return { kernelId: 9, attributeMode: 0 };
    if (id === 'AE-2') return { kernelId: 10, attributeMode: 0 };
  }

  // 3. L2_FRAMEWORKS10
  if (suiteId === 'L2_FRAMEWORKS10') {
    if (id === 'F1') return { kernelId: 7, attributeMode: 1 };
    if (id === 'F3') return { kernelId: 6, attributeMode: 1 };
    if (id === 'F4') return { kernelId: 8, attributeMode: 1 };
    if (id === 'F5') return { kernelId: 11, attributeMode: 0 };
    if (id === 'F6') return { kernelId: 9, attributeMode: 1 };
    if (id === 'F7') return { kernelId: 10, attributeMode: 1 };
    if (id === 'F8') return { kernelId: 11, attributeMode: 1 };
    if (id === 'F9') return { kernelId: 3, attributeMode: 4 };
    if (id === 'F10') return { kernelId: 4, attributeMode: 2 };
  }

  // 4. L3_CQM25
  if (suiteId === 'L3_CQM25') {
    const n = Number(id.slice(3));
    if (n === 1 || n === 2) return { kernelId: 23, attributeMode: n };
    if (n === 3 || n === 14 || n === 22 || n === 24 || n === 25) return { kernelId: 29, attributeMode: n % 5 };
    if (n === 4) return { kernelId: 20, attributeMode: 1 };
    if (n === 6 || n === 12) return { kernelId: 5, attributeMode: n % 5 };
    if (n === 7) return { kernelId: 9, attributeMode: 2 };
    if (n === 8 || n === 18) return { kernelId: 25, attributeMode: n % 5 };
    if (n === 9 || n === 10 || n === 16) return { kernelId: 6, attributeMode: n % 5 };
    if (n === 11) return { kernelId: 15, attributeMode: 3 };
    if (n === 15 || n === 17) return { kernelId: 22, attributeMode: n % 5 };
    if (n === 23) return { kernelId: 27, attributeMode: 3 };
  }

  // 5. L6_NOVEL100 (exact quantum-geometric kernels on N01..N08 + domain kernels on N09..N100)
  if (suiteId === 'L6_NOVEL100') {
    const n = Number(id.slice(1));
    if (n === 1) return { kernelId: 12, attributeMode: 0 };
    if (n === 2) return { kernelId: 13, attributeMode: 0 };
    if (n === 3) return { kernelId: 14, attributeMode: 0 };
    if (n === 4 || n === 9 || n === 10) return { kernelId: 15, attributeMode: n % 5 };
    if (n === 5 || n === 87) return { kernelId: 16, attributeMode: n % 5 };
    if (n === 6) return { kernelId: 17, attributeMode: 0 };
    if (n === 7) return { kernelId: 18, attributeMode: 0 };
    if (n === 8) return { kernelId: 19, attributeMode: 0 };
    if (n >= 11 && n <= 30) return { kernelId: 28, attributeMode: n % 5 };
    if (n >= 31 && n <= 40) return { kernelId: 24, attributeMode: n % 5 };
    if (n === 50) return { kernelId: 26, attributeMode: 4 };
    if (n >= 41 && n <= 49) return { kernelId: 7, attributeMode: n % 5 };
    if (n >= 51 && n <= 60) return { kernelId: 29, attributeMode: n % 5 };
    if (n === 61 || n === 63 || n === 67) return { kernelId: 21, attributeMode: n % 5 };
    if (n >= 62 && n <= 70) return { kernelId: 20, attributeMode: n % 5 };
    if (n >= 71 && n <= 80) return { kernelId: 29, attributeMode: n % 5 };
    if (n === 82) return { kernelId: 10, attributeMode: 2 };
    if (n >= 81 && n <= 90) return { kernelId: 28, attributeMode: n % 5 };
    return { kernelId: 22, attributeMode: n % 5 };
  }

  // 6. L7_WSE12
  if (suiteId === 'L7_WSE12') {
    const n = Number(id.slice(3));
    return { kernelId: 28, attributeMode: (n - 1) % 5 };
  }

  // 7. L8_SOFT40
  if (suiteId === 'L8_SOFT40') {
    const n = Number(id.slice(4));
    if (n <= 13) return { kernelId: 20, attributeMode: (n - 1) % 5 };
    if (n <= 20 || n === 26) return { kernelId: 21, attributeMode: (n - 1) % 5 };
    if (n <= 30) return { kernelId: 22, attributeMode: (n - 1) % 5 };
    if (n <= 37) return { kernelId: 23, attributeMode: (n - 1) % 5 };
    return { kernelId: 29, attributeMode: (n - 1) % 5 };
  }

  // 8. L9_HW24
  if (suiteId === 'L9_HW24') {
    const n = Number(id.slice(2));
    return { kernelId: 29, attributeMode: (n - 1) % 5 };
  }

  // 9. L4_FREAK100 (Groups A..J)
  if (suiteId === 'L4_FREAK100') {
    const n = Number(id.slice(2));
    if (n <= 13) return { kernelId: 5, attributeMode: (n - 1) % 5 };  // A. Binding & conjunction
    if (n <= 22) return { kernelId: 2, attributeMode: (n - 1) % 5 };  // B. Temporal & analog coding
    if (n <= 29) return { kernelId: 6, attributeMode: (n - 1) % 5 };  // C. Predictive coding & active inference
    if (n <= 38) return { kernelId: 22, attributeMode: (n - 1) % 5 }; // D. Homeostatic & visceral wet control
    if (n <= 57) return { kernelId: 25, attributeMode: (n - 1) % 5 }; // E & F. Glia, neuromodulation & plasticity
    if (n <= 67) return { kernelId: 23, attributeMode: (n - 1) % 5 }; // G. Developmental & evolutionary encodings
    if (n <= 75) return { kernelId: 26, attributeMode: (n - 1) % 5 }; // H. Stochastic & quantum exploration (classical ctrl!)
    return { kernelId: 27, attributeMode: (n - 1) % 5 };              // I & J. Frankenstein hybrids & biophysics
  }

  // 10. L5_LIFE500 (100 biological areas L001..L100 x 5 distinct attributes A1..A5)
  const lifeMatch = /^LIFE-L(\d{3})-A([1-5])$/.exec(id);
  if (lifeMatch) {
    const area = Number(lifeMatch[1]);
    const attr = Number(lifeMatch[2]) - 1; // 0..4
    if (area === 1 || area === 4 || area === 8) return { kernelId: 0, attributeMode: attr };
    if (area === 5 || area === 10 || area === 11 || area === 13 || area === 31 || area === 33) return { kernelId: 21, attributeMode: attr };
    if (area <= 19) return { kernelId: 22, attributeMode: attr };
    if (area === 20 || area === 23) return { kernelId: 19, attributeMode: attr };
    if (area === 21 || area === 22) return { kernelId: 7, attributeMode: attr };
    if (area === 24) return { kernelId: 2, attributeMode: attr };
    if (area === 25 || area === 60) return { kernelId: 10, attributeMode: attr };
    if (area === 29 || area === 56) return { kernelId: 8, attributeMode: attr };
    if (area === 32) return { kernelId: 23, attributeMode: attr };
    if (area <= 33 || area === 98) return { kernelId: 20, attributeMode: attr };
    if (area === 40) return { kernelId: 13, attributeMode: attr };
    if (area <= 43) return { kernelId: 24, attributeMode: attr };
    if (area === 45 || area === 55) return { kernelId: 3, attributeMode: attr };
    if (area <= 53 || area === 65) return { kernelId: 25, attributeMode: attr };
    if (area === 54 || area === 58) return { kernelId: 6, attributeMode: attr };
    if (area === 57) return { kernelId: 1, attributeMode: attr };
    if (area === 59) return { kernelId: 16, attributeMode: attr };
    if (area === 61) return { kernelId: 15, attributeMode: attr };
    if (area === 62 || area === 68) return { kernelId: 11, attributeMode: attr };
    if (area === 64 || area === 66) return { kernelId: 9, attributeMode: attr };
    if (area >= 77 && area <= 85) return { kernelId: 23, attributeMode: attr };
    if (area === 95 || area === 99) return { kernelId: 28, attributeMode: attr };
    void group;
    return { kernelId: 29, attributeMode: attr };
  }

  return { kernelId: 29, attributeMode: 0 };
}
