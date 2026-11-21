import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { runHundredPassForensicCrucible } from '../src/assays/hundred-pass-crucible.ts';
import { OmniBiomeDomeWorld } from '../src/ecology/lineage-25-omni-dome.ts';

const repoRoot = resolve(import.meta.dirname, '..');
const artifactsDir = join(repoRoot, 'artifacts');

const crucible = runHundredPassForensicCrucible(2026);

let passedSeeds = 0;
let maxSeedFirstLawResidual = 0.0;
let maxSeedCarbonMassError = 0.0;
let maxSeedNitrogenMassError = 0.0;

for (let seed = 100; seed <= 199; seed++) {
  const dome = new OmniBiomeDomeWorld(seed);
  for (let t = 0; t < 25; t++) {
    dome.step(0.1);
  }
  const tel = dome.lastTelemetry;
  const ok =
    Number.isFinite(tel.totalSystemEnergyKj) &&
    tel.totalSystemEnergyKj > 0.0 &&
    tel.firstLawMaxAgentResidual < 1e-12 &&
    tel.totalCarbonMassError < 1e-11 &&
    tel.totalNitrogenMassError < 1e-11;
  if (ok) passedSeeds++;
  if (tel.firstLawMaxAgentResidual > maxSeedFirstLawResidual) maxSeedFirstLawResidual = tel.firstLawMaxAgentResidual;
  if (tel.totalCarbonMassError > maxSeedCarbonMassError) maxSeedCarbonMassError = tel.totalCarbonMassError;
  if (tel.totalNitrogenMassError > maxSeedNitrogenMassError) maxSeedNitrogenMassError = tel.totalNitrogenMassError;
}

await mkdir(artifactsDir, { recursive: true });
const outPath = join(artifactsDir, 'hundred-pass-forensic-crucible.json');
const fullPayload = {
  schemaVersion: 'alife-2026-hundred-pass-v1',
  crucibleSummary: {
    totalPasses: crucible.totalPasses,
    passedCount: crucible.passedCount,
    allStrictlyImproved: crucible.allStrictlyImproved,
    maxFirstLawResidual: crucible.maxFirstLawResidual,
    finalChainSha256: crucible.finalChainSha256,
    domainSummaries: crucible.domainSummaries,
  },
  omniDome100SeedSweep: {
    seedRange: '100..199',
    totalSeeds: 100,
    passedSeeds,
    ticksPerSeed: 25,
    speciesPerWorld: 25,
    maxSeedFirstLawResidual,
    maxSeedCarbonMassError,
    maxSeedNitrogenMassError,
  },
  passes: crucible.passes,
};

await writeFile(outPath, JSON.stringify(fullPayload, null, 2) + '\n', 'utf8');

console.log(JSON.stringify({
  crucibleSummary: fullPayload.crucibleSummary,
  omniDome100SeedSweep: fullPayload.omniDome100SeedSweep,
  artifactPath: 'artifacts/hundred-pass-forensic-crucible.json',
}, null, 2));

if (!crucible.allStrictlyImproved || passedSeeds !== 100) {
  const failed = crucible.passes.filter(p => !p.nonRegressionOk);
  console.error('Failed passes:', failed);
  process.exitCode = 1;
}
