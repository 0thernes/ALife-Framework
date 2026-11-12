/** Standalone reproducible retained-backing-store measurement; run with Node25. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Fp32Csr, TiledFp16Csr } from '../src/connectome/csr.ts';
import { PackedSynapses } from '../src/connectome/packed.ts';
import { BlockGraph } from '../src/connectome/block-graph.ts';
import { NormWorkspace } from '../src/connectome/norm-guard.ts';
import type { StorageReceipt } from '../src/connectome/common.ts';

const sourceNames = ['common.ts', 'float16.ts', 'csr.ts', 'packed.ts', 'block-graph.ts', 'norm-guard.ts'];
async function hashes(): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const name of sourceNames) result[`src/connectome/${name}`] = createHash('sha256').update(await readFile(new URL(`../src/connectome/${name}`, import.meta.url))).digest('hex');
  result['tests/connectome-memory-receipt.ts'] = createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex');
  return result;
}
const before = await hashes();
const unitCount = 8192, edgeCount = 500_000, blockCount = edgeCount / 32;
const blockRows = new Uint32Array(unitCount + 1), rows = new Uint32Array(unitCount + 1);
for (let source = 0; source <= unitCount; source++) {
  blockRows[source] = Math.floor(source * blockCount / unitCount); rows[source] = blockRows[source] * 32;
}
const bases = Uint32Array.from({ length: 256 }, (_, i) => i * 32);
const tiles = Uint16Array.from({ length: blockCount }, (_, i) => (i * 37) % 256);
const blockDelays = Uint16Array.from({ length: blockCount }, (_, i) => i % 32);
const targets = new Uint32Array(edgeCount), delays = new Uint8Array(edgeCount);
const weights = Float64Array.from({ length: edgeCount }, (_, i) => (i % 255 - 127) / 127);
for (let edge = 0; edge < edgeCount; edge++) {
  targets[edge] = bases[tiles[Math.floor(edge / 32)]] + edge % 32;
  delays[edge] = blockDelays[Math.floor(edge / 32)];
}
interface Measurement {
  sourceBudgetId: string; receipt: StorageReceipt; actualUniqueBufferBytes: number;
  bufferByteLengths: number[]; sourcePayloadBytes: number; maxAbsoluteWeightError: number;
  allTargetsDelaysAndMasksMatch: boolean;
  normWorkspace: StorageReceipt; graphPlusNormWorkspaceBytes: number; conservativeNormBound: number;
}
const measurements: Measurement[] = [];
const normWorkspace = new NormWorkspace(unitCount);
function measure(id: string, graph: Fp32Csr | TiledFp16Csr | BlockGraph, buffers: ArrayBuffer[], payload: number): void {
  graph.validate();
  const unique = [...new Set(buffers)], sizes = unique.map(buffer => buffer.byteLength);
  const actual = sizes.reduce((a, b) => a + b, 0), report = graph.receipt();
  if (actual !== report.allocatedBytes) throw new Error('Receipt omits or double-counts a backing buffer');
  let maxError = 0;
  for (let edge = 0; edge < edgeCount; edge++) {
    if (graph.targetAt(edge) !== targets[edge] || graph.delayAt(edge) !== delays[edge] || !graph.isEnabled(edge)) throw new Error('Graph representation mismatch');
    maxError = Math.max(maxError, Math.abs(graph.weightAt(edge) - weights[edge]));
  }
  measurements.push({ sourceBudgetId: id, receipt: report, actualUniqueBufferBytes: actual, bufferByteLengths: sizes,
    sourcePayloadBytes: payload, maxAbsoluteWeightError: maxError, allTargetsDelaysAndMasksMatch: true,
    normWorkspace: normWorkspace.receipt(), graphPlusNormWorkspaceBytes: actual + normWorkspace.buffer.byteLength,
    conservativeNormBound: normWorkspace.measure(graph) });
}
const input = { unitCount, rowPointers: rows, targets, weights, delays };
const fp32 = new Fp32Csr(input);
measure('MEM-3', fp32, [fp32.buffer], 9.25 * edgeCount);
const fp16 = new TiledFp16Csr(input);
measure('MEM-4', fp16, [fp16.buffer], 5.25 * edgeCount);
for (const format of ['int8', 'int4', 'ternary'] as const) {
  const packed = new PackedSynapses({ format, weights, tiles, delays: blockDelays });
  const graph = new BlockGraph({ unitCount, rowPointers: blockRows, targetBases: bases, packed });
  measure({ int8: 'MEM-5', int4: 'MEM-6', ternary: 'MEM-7' }[format], graph,
    [packed.buffer, packed.metadataBuffer, graph.topologyBuffer, ...(packed.delayBuffer ? [packed.delayBuffer] : [])], packed.buffer.byteLength);
}
const after = await hashes();
if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Sources changed during memory receipt');
const report = {
  schemaVersion: 1, generatedAt: new Date().toISOString(), node: process.version, platform: process.platform, arch: process.arch,
  fixture: { units: unitCount, storedEdges: edgeCount, blocks: blockCount, density: edgeCount / unitCount ** 2,
    topology: 'source-row CSR of 32 contiguous targets, no disabled padding; same endpoints and delays in all five formats' },
  scope: 'Actual unique retained ArrayBuffer.byteLength sums, not estimates from process heap or theoretical ratios',
  excluded: ['JavaScript object/view headers and module code', 'caller-owned input arrays', 'temporary construction workspace and peak RSS', 'GPU allocation', 'event queues', 'eligibility ring', 'structural overlay', 'organ state'],
  sharedCodecScratchBytes: 8,
  declaredUnimplementedBudgets: { eligibilityRingMaxBytes: 0.40 * edgeCount, structuralOverlayMaxBytes: 16_000_000 },
  sourceHashes: before, sourcesStable: true, measurements,
};
const output = new URL('../docs/connectome-memory-receipt.json', import.meta.url);
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ output: fileURLToPath(output), sourcesStable: true, measurements: measurements.map(x => ({ format: x.receipt.format, actualBytes: x.actualUniqueBufferBytes, bytesPerEdge: x.receipt.bytesPerStoredEdge, payloadBytes: x.sourcePayloadBytes })) }, null, 2));
