// Run with: node examples/quickstart-demo.ts
// Minimal self-contained quickstart demonstrating deterministic ALife v3.0.0 execution (A43).

import { DEFAULT_POOLS, EnergyLedger, POOL } from '../src/biology/ledger.ts';
import { OmniBiomeDomeWorld } from '../src/ecology/lineage-25-omni-dome.ts';
import {
  evaluateCega18AndKcbsWitnesses,
  evaluateHoggar64ContextualityWitness,
} from '../src/biology/quantum-contextuality-2026.ts';
import { cappedSoftmaxSimplex, ReedSolomonGf16Neuralese } from '../src/neural/heptarch-council.ts';

// 1. 11-Pool Kahan-Neumaier First-Law Ledger
const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
ledger.initialize(DEFAULT_POOLS);
ledger.transfer(POOL.PATCH, POOL.ATP, 0.05);
ledger.transfer(POOL.ATP, POOL.HEAT, 0.01);

// 2. 25-Species 3-Stratum Omni-Dome Biosphere (10 deterministic ticks)
const dome = new OmniBiomeDomeWorld(2026);
for (let step = 0; step < 10; step++) dome.step(0.1);
const tel = dome.lastTelemetry;

// 3. HEPTARCH Law 1 Capped Simplex + RS[15,11] 32-bit Burst Recovery
const weights = cappedSoftmaxSimplex([100, 10, 1, 0, -2, -5, -10], 0.48);
const rs = new ReedSolomonGf16Neuralese();
const encoded = rs.encodeInterleavedVector11([0.5, -0.4, 0.3, -0.2, 0.1, 0, -0.1, 0.2, -0.3, 0.4, -0.5]);
const burst = new Uint8Array(encoded);
for (let i = 8; i < 16; i++) burst[i]! ^= 0x0f;
const decoded = rs.decodeInterleavedVector11(burst);

// 4. Finite Contextuality Witnesses
const hoggar = evaluateHoggar64ContextualityWitness();
const cega = evaluateCega18AndKcbsWitnesses();

console.log(JSON.stringify({
  example: 'alife-framework-v3.0.0-quickstart',
  ledgerFirstLawResidual: ledger.residual(),
  omniDomeTotalEnergyKj: Number(tel.totalSystemEnergyKj.toFixed(6)),
  omniDomeMaxAgentFirstLawResidual: tel.firstLawMaxAgentResidual,
  omniDomeCarbonMassError: tel.totalCarbonMassError,
  omniDomeNitrogenMassError: tel.totalNitrogenMassError,
  heptarchMaxSeatWeight: Number(Math.max(...weights).toFixed(4)),
  rs32BitBurstUncorrectableBlocks: decoded.uncorrectableBlocks,
  hoggarContextualityGap: `${hoggar.quantumCorrelationSum} > ${hoggar.hoggarNchvSignedScore}`,
  cega18Bases: `${cega.cegaQuantumSatisfiedBases} quantum vs ${cega.cegaMaxClassicalSatisfiedBases} classical max`,
}, null, 2));
