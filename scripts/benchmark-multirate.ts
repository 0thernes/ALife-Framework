import { resolve, join } from 'node:path';
import { cpus } from 'node:os';
import { runSchedule, compareSchedule, scheduleTrace } from '../src/assays/multirate.ts';
import { evaluateConvergence } from '../src/assays/convergence.ts';
import { foundationNumericalContract } from '../src/assays/integration-contract.ts';
import { PHYSIOLOGY_INTEGRATOR_VERSION } from '../src/biology/integrator.ts';
import { evidenceRun } from './evidence-run.ts';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const ticks = 120000;
const normContract = foundationNumericalContract();
const protocol = { id: 'M005-foundation-schedule/v3', seeds: [442, 443, 444, 445, 446, 447, 448], partition: 'practice',
  ticks, durationSeconds: 60, coarseSeconds: 0.05, halvedSeconds: 0.025, singleRateSeconds: 0.0005,
  integratorVersion: PHYSIOLOGY_INTEGRATOR_VERSION, coarseMicrosteps: 5, halvedMicrosteps: 3,
  coarseMicrostepSeconds: 0.01, halvedMicrostepSeconds: 0.025 / 3,
  speedMinimum: 5, maxRelativeError: 0.01, errorFloor: 1e-12,
  stress: { seeds: [442, 446], durationSeconds: 90, startSeconds: 10, bloodToHeatRateKjPerSecond: 0.003,
    food: 'Held false from 10s; before each microstep transfer the declared rate from blood to heat, donor-limited.' },
  normContract,
  registrationStatus: 'Archived before this practice measurement, but selected after earlier exploratory diagnosis; requires independent scientific review and locked prospective evaluation before acceptance.',
  timing: 'Uninstrumented actual integrator, matching common scheduler work and one-second telemetry. Alternate fine/coarse order by seed. Full microstep transition logging and stress are separate untimed diagnostic trials.',
  scope: 'Current coupled metabolic foundation. All named pools, BIO and CHEM states; one-second samples and full-resolution alive/phase/ready transitions. Future body/brain systems require additional measurements.' };
// Preserve the exact proposed tolerances before measuring. Older failed receipts
// remain immutable and this contract is never adjusted to make this run pass.
const registration = await storeEvidence(join(root, 'artifacts'), 'multirate-protocol', protocol);
const receipt = await evidenceRun(root, 'multirate-benchmark', () => {
runSchedule(441, ticks, 1); runSchedule(441, ticks, 100); runSchedule(441, ticks, 50);
const trials = protocol.seeds.map((seed, index) => {
  const first = runSchedule(seed, ticks, index % 2 ? 100 : 1);
  const second = runSchedule(seed, ticks, index % 2 ? 1 : 100);
  const single = first.chemistryDivisor === 1 ? first : second;
  const coarse = first.chemistryDivisor === 100 ? first : second;
  const half = runSchedule(seed, ticks, 50);
  if (![single, coarse, half].every(run => run.timingEligible)) throw new Error('Instrumented runs cannot support the speed gate');
  return { single, coarse, half, singleComparison: compareSchedule(single, coarse), stepHalving: compareSchedule(half, coarse) };
});
const numericalTrials = (['fed', 'blood-drain'] as const).flatMap(scenario => {
  const seeds = scenario === 'fed' ? protocol.seeds : protocol.stress.seeds;
  const runTicks = scenario === 'fed' ? ticks : protocol.stress.durationSeconds * 2000;
  return seeds.map(seed => {
    const options = { scenario, captureTransitions: true };
    const single = runSchedule(seed, runTicks, 1, options);
    const coarse = runSchedule(seed, runTicks, 100, options);
    const half = runSchedule(seed, runTicks, 50, options);
    return { seed, scenario, single, coarse, half,
      singleComparison: evaluateConvergence(scheduleTrace(single), scheduleTrace(coarse), normContract),
      stepHalving: evaluateConvergence(scheduleTrace(half), scheduleTrace(coarse), normContract),
      strictSingleComparison: compareSchedule(single, coarse), strictStepHalving: compareSchedule(half, coarse) };
  });
});
const sortedRatios = trials.map(t => t.singleComparison.speedRatio).sort((a, b) => a - b);
const medianSpeedRatio = sortedRatios[Math.floor(sortedRatios.length / 2)];
const maxHalvingError = Math.max(...trials.map(t => t.stepHalving.maxRelativeError));
const maxSingleError = Math.max(...trials.map(t => t.singleComparison.maxRelativeError));
const regimesMatch = numericalTrials.every(t => t.single.alive === t.coarse.alive && t.half.alive === t.coarse.alive && t.single.phase === t.coarse.phase && t.half.phase === t.coarse.phase);
const componentBudgetsMet = numericalTrials.every(t => t.singleComparison.withinRegisteredNumericalBudget && t.stepHalving.withinRegisteredNumericalBudget);
const report = { schema: 'alife-multirate-receipt/v2', generatedAt: new Date().toISOString(), environment: { node: process.version, cpu: cpus()[0]?.model },
  protocol, registration, summary: { medianSpeedRatio, maxHalvingError, maxSingleError, regimesMatch, componentBudgetsMet,
    strictRelativeDiagnosticMet: medianSpeedRatio >= 5 && maxHalvingError < 0.01 && maxSingleError < 0.01 && regimesMatch,
    proposedNumericalAndSpeedBudgetsMet: medianSpeedRatio >= 5 && componentBudgetsMet && regimesMatch,
    localTargetMet: false, milestoneQualified: false },
  qualification: 'Practice engineering measurement only. The proposed units contract is not independent acceptance; raw relative failures are retained. M005 remains open until full coupled scope, prospective justified norms, invariants and source-required acceptance evidence are established.', trials, numericalTrials };
return report;
});
console.log(JSON.stringify({ outcome: receipt.outcome, error: receipt.error, summary: receipt.result?.summary,
  failedComponents: receipt.result?.numericalTrials.flatMap(trial => (['singleComparison', 'stepHalving'] as const).flatMap(comparison => trial[comparison].comparisons.filter(row => !row.withinBudget).map(row => ({ seed: trial.seed, scenario: trial.scenario, comparison, name: row.name, maximumBudgetRatio: row.maximumBudgetRatio })))) }, null, 2));
