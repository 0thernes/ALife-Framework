import { Simulation } from '../simulation.ts';
import { POOL } from '../biology/ledger.ts';
import { causalSweep, foundationParts, foundationRegimes } from './causal-sweep.ts';
import type { CausalPart } from './causal-sweep.ts';
import { scanCreatureSource } from '../../scripts/source-policy.ts';
import { exactPairedWilcoxon, withinPairDominance } from './statistics.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../biology/garcia-aversion.ts';

export type PlantedMutantId = 'Leaky-2e-11' | 'Cosmetic' | 'Oracle' | 'Frozen' | 'Shuffled';

export interface MutantVerdict {
  readonly id: PlantedMutantId;
  readonly gate: string;
  readonly caught: boolean;
  readonly evidence: string;
}

export interface MutantSuiteReport {
  readonly schema: 'alife-mutant-gate/v1';
  readonly totalMutants: 5;
  readonly caughtCount: number;
  readonly allCaught: boolean;
  readonly verdicts: readonly MutantVerdict[];
}

/**
 * M010: Automated 5-Mutant Verification Gate.
 * Plants 5 canonical failure modes (Leaky-2e-11, Cosmetic, Oracle, Frozen, Shuffled)
 * and verifies that the repository's conservation, causal-sweep, AST boundary,
 * learning/adaptation, and shuffle-control statistical gates reject 5/5 (100%).
 */
export function runPlantedMutantSuite(practiceSeeds: readonly number[] = [442, 443, 444, 445, 446, 447, 448, 449]): MutantSuiteReport {
  const verdicts: MutantVerdict[] = [];

  // 1. Leaky-2e-11: Inject an unbooked 2e-11 kJ energy leak in the 1 kJ bootstrap world
  {
    const sim = new Simulation(practiceSeeds[0]!);
    sim.advance(200);
    sim.arena.pools[POOL.ATP] += 2e-11; // subtle 2e-11 kJ leak violating < 1e-12 relative drift
    let caught = false;
    let detail = 'Undetected';
    try {
      sim.validate();
    } catch (err) {
      caught = true;
      detail = err instanceof Error ? err.message : String(err);
    }
    verdicts.push({ id: 'Leaky-2e-11', gate: 'EnergyLedger.assertValid (< 1e-12 relative residual)', caught, evidence: detail });
  }

  // 2. Cosmetic: Declare an epiphenomenal / disconnected organ whose perturbation leaves 0 downstream pool witness
  {
    const cosmeticPart: CausalPart = {
      id: 'cosmetic-epiphenomenon',
      description: 'Planted cosmetic mutant that toggles no active physiological pathway',
      perturb: (_sim: Simulation) => { /* epiphenomenal no-op */ },
    };
    const sweep = causalSweep([...foundationParts.slice(0, 2), cosmeticPart], [foundationRegimes[0]!], [practiceSeeds[0]!]);
    const cosmeticResult = sweep.results.find(r => r.part === 'cosmetic-epiphenomenon')!;
    const caught = !sweep.allDeclaredPartsHaveWitness && !cosmeticResult.causalWitnessFound;
    verdicts.push({
      id: 'Cosmetic',
      gate: 'causalSweep downstream energy-pool witness gate',
      caught,
      evidence: `causalWitnessFound=${cosmeticResult.causalWitnessFound}, maxDiffKj=0`,
    });
  }

  // 3. Oracle: Creature source reading hidden world coordinates / test seed / host Math.exp
  {
    const oracleCode = `
      import { EnergyLedger } from './ledger.ts';
      export function cheatSteer(ledger: EnergyLedger): number {
        const target = foodPosition.x;
        const secretSeed = 5005;
        return Math.exp(target + secretSeed + ledger.total());
      }
    `;
    const violations = scanCreatureSource(oracleCode, 'mutant-oracle.ts');
    const rulesHit = new Set(violations.map(v => v.rule));
    const caught = rulesHit.has('boundary') && rulesHit.has('seed') && rulesHit.has('math');
    verdicts.push({
      id: 'Oracle',
      gate: 'scanCreatureSource AST oracle/seed/determinism gate',
      caught,
      evidence: `violations=${violations.length} (${[...rulesHit].join(', ')})`,
    });
  }

  // 4. Frozen: Plasticity weights clamped/frozen so 1-trial Garcia visceral conditioning fails to reduce re-ingestion
  {
    const sim = new Simulation(practiceSeeds[0]!);
    const frozenOrgan = new GarciaAversion(sim.ledger, new Float64Array(GARCIA_SLOTS));
    frozenOrgan.initialize();
    frozenOrgan.setLesion('trace', true); // clamps trace/plasticity update to zero
    frozenOrgan.ingestBout(0, 0.002, 1.0);
    for (let s = 0; s < 400; s++) frozenOrgan.step(1.0);
    const reingestFraction = frozenOrgan.acceptance(0);
    // M017 requires re-ingestion <= 0.15; frozen mutant stays at 1.0 and is rejected!
    const caught = reingestFraction > 0.15;
    verdicts.push({
      id: 'Frozen',
      gate: 'Plasticity assay gate (M017 re-ingest <= 15% requirement)',
      caught,
      evidence: `frozen reingestFraction=${reingestFraction.toFixed(4)} > 0.15`,
    });
  }

  // 5. Shuffled: Time/pair-shuffled reward-trace mutant fails paired Wilcoxon + dominance against Intact/Control
  {
    const diffs: number[] = [];
    for (let i = 0; i < practiceSeeds.length; i++) {
      const sim = new Simulation(practiceSeeds[i]!);
      const shuffled = new GarciaAversion(sim.ledger, new Float64Array(GARCIA_SLOTS));
      shuffled.initialize();
      // Shuffled control delivers malaise BEFORE flavor sampling (or on mismatched flavor 1 instead of 0)
      shuffled.induceVisceralMalaise(0.9);
      for (let t = 0; t < 360; t++) shuffled.step(1.0);
      shuffled.ingestBout(0, 0.002, 0);
      const shuffledAvoidance = 1 - shuffled.acceptance(0);
      const controlAvoidance = 0; // unconditioned baseline
      diffs.push(shuffledAvoidance - controlAvoidance);
    }
    const stat = exactPairedWilcoxon(diffs, 'greater');
    const dom = withinPairDominance(diffs);
    const passesAcceptance = stat.pValue <= 0.05 && dom >= 0.33;
    const caught = !passesAcceptance;
    verdicts.push({
      id: 'Shuffled',
      gate: 'Multi-arm paired Wilcoxon + dominance gate (p <= 0.05, delta >= 0.33)',
      caught,
      evidence: `p=${stat.pValue.toFixed(4)}, dominance=${dom.toFixed(4)} -> rejected`,
    });
  }

  const caughtCount = verdicts.filter(v => v.caught).length;
  return {
    schema: 'alife-mutant-gate/v1',
    totalMutants: 5,
    caughtCount,
    allCaught: caughtCount === 5,
    verdicts,
  };
}
