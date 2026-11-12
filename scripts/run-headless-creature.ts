import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { exportLosslessShardedDataset } from '../src/export/sharded-exporter.ts';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'artifacts');
const frames = Number(process.argv[2] ?? 1600); // Default 1600 frames = 80s (160,000 base 0.5ms ticks, full GI & enthalpy audit trace)
const seed = Number(process.argv[3] ?? 442);

const t0 = performance.now();
const world = new HeadlessSimulatedWorld(seed);
world.advanceFrames(frames);
const elapsedMs = performance.now() - t0;

// Deterministic replay check on same seed
const replayWorld = new HeadlessSimulatedWorld(seed);
replayWorld.advanceFrames(frames);
const worldHash = world.worldStateHash();
const replayExact = worldHash === replayWorld.worldStateHash();

const focal = world.creatures[0]!;
const rows = world.trajectory;
const parquetBundle = exportLosslessShardedDataset(
  'headless-creature-trajectory',
  'parquet',
  ['time_s', 'pop', 'x', 'y', 'atp_kj', 'blood_kj', 'stores_kj', 'tissue_kj', 'residual', 'garcia_toxic_acc', 'decoy_pref'],
  [
    Float64Array.from(rows.map(r => r.timeSeconds)),
    Float64Array.from(rows.map(r => r.populationCount)),
    Float64Array.from(rows.map(r => r.focalX)),
    Float64Array.from(rows.map(r => r.focalY)),
    Float64Array.from(rows.map(r => r.focalAtpKj)),
    Float64Array.from(rows.map(r => r.focalBloodKj)),
    Float64Array.from(rows.map(r => r.focalStoresKj)),
    Float64Array.from(rows.map(r => r.focalTissueKj)),
    Float64Array.from(rows.map(r => r.maxRelativeResidual)),
    Float64Array.from(rows.map(r => r.garciaToxicAcceptance)),
    Float64Array.from(rows.map(r => r.sweetDecoyPreference)),
  ],
);

const sensorLogBytes = focal.sensorLog.exportBinary();

const summary = {
  schema: 'alife-headless-creature-world/v3.0',
  generatedAt: new Date().toISOString(),
  mode: 'headless-2d-embodied-creature-world (zero 3D)',
  seed,
  frames,
  baseTicksSimulated: frames * 100,
  simulatedSeconds: world.timeSeconds,
  wallMs: Number(elapsedMs.toFixed(2)),
  replayBitExact: replayExact,
  worldStateSha256: worldHash,
  maxRelativeEnergyResidual: world.maxRelativeEnergyResidual(),
  populationAlive: world.creatures.filter(c => c.alive).length,
  totalEntitiesBorn: world.creatures.length,
  focalCreature: {
    alive: focal.alive,
    position: focal.position(),
    hydrostatVolumeError: focal.hydrostat.relativeVolumeError,
    crevicesSqueezed: focal.crevicesSqueezed,
    cliffVetoes: focal.cliffVetoes,
    episodesStored: focal.episodesStored,
    sleepBoutsCompleted: focal.sleepBoutsCompleted,
    wseAdaptations: focal.wseAdaptations,
    herbMedications: focal.herbMedications,
    garciaToxicBerryAcceptance: focal.garcia.acceptance(1),
    sweetDecoyPreference: focal.enthalpyAudit.preferenceProbability(1, 0),
    sensorLogFrames: focal.sensorLog.frameCount,
    sensorLogBytes: sensorLogBytes.byteLength,
  },
  parquetArtifact: {
    filename: parquetBundle.shards[0]!.filename,
    bytes: parquetBundle.shards[0]!.bytes.byteLength,
    sha256: parquetBundle.shards[0]!.sha256,
  },
  lifeEvents: world.events,
};

await mkdir(outDir, { recursive: true });
await storeEvidence(outDir, 'headless-creature-world', summary);
await writeFile(join(outDir, 'headless-creature-trajectory.parquet'), parquetBundle.shards[0]!.bytes);
await writeFile(join(outDir, 'headless-creature.sensorlog'), sensorLogBytes);

console.log(JSON.stringify(summary, null, 2));
if (!replayExact || summary.maxRelativeEnergyResidual >= 1e-12 || !focal.alive) {
  process.exitCode = 1;
}
