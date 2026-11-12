/** Offline orchestration only: never imported by a creature or a browser worker. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import type { FamilyPlan, ItemObservation } from '../src/assays/family-evaluation.ts';
import type { AttemptOutcome, SeedRegistry } from '../src/assays/seed-registry.ts';
import type { RegisteredChildRequest } from './registered-family-child.ts';
import { byteDigest, changedCapturedInputs, retainedFile } from './registered-family-capture.ts';
import type { FamilyCapture } from './registered-family-capture.ts';
import { storeEvidence } from './evidence-store.ts';

export interface RegisteredFamilyOptions {
  registry: SeedRegistry;
  planBytes: Uint8Array; configurationBytes: Uint8Array; preregistrationBytes: Uint8Array;
  powerArtifacts: readonly Uint8Array[]; timeoutMs?: number; signal?: AbortSignal;
}
export interface PowerArtifact {
  schema: 'alife-power-declaration/v1'; itemId: string; method: string; assumptions: string;
  pairs: number; familySize: number; perContrastAlpha: number; powerLowerBound: number; targetPower: number;
  /** Retained supporting method/results; numerical validity still needs external review. */
  evidence: unknown;
}
interface Execution {
  exitCode: number | null; signal: string | null; timedOut: boolean; aborted: boolean;
  outputOverflow: boolean; error: string | null; stdout: string; stderr: string;
}
const MAX_OUTPUT = 16 * 1024 * 1024;

async function execute(capture: FamilyCapture, request: RegisteredChildRequest, timeoutMs: number, abort?: AbortSignal): Promise<Execution> {
  const input = JSON.stringify(request);
  if (Buffer.byteLength(input) > 64 * 1024 * 1024) throw new Error('Child request exceeds64 MiB');
  return new Promise(done => {
    const chunks: Buffer[][] = [[], []], sizes = [0, 0];
    let timedOut = false, aborted = false, outputOverflow = false, error: string | null = null;
    // Do not inherit NODE_OPTIONS/NODE_PATH hooks from an unrelated host session.
    const env = { ...process.env }; delete env.NODE_OPTIONS; delete env.NODE_PATH;
    const child = spawn(process.execPath, [join(capture.snapshot, 'scripts/registered-family-child.ts')],
      { cwd: capture.snapshot, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const cancel = () => { aborted = true; child.kill(); };
    abort?.addEventListener('abort', cancel, { once: true });
    if (abort?.aborted) cancel();
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    function append(index: number, chunk: Buffer): void {
      const room = MAX_OUTPUT - sizes[index];
      if (room > 0) { chunks[index].push(chunk.subarray(0, room)); sizes[index] += Math.min(room, chunk.length); }
      if (chunk.length > room) { outputOverflow = true; child.kill(); }
    }
    child.stdout.on('data', (chunk: Buffer) => append(0, chunk));
    child.stderr.on('data', (chunk: Buffer) => append(1, chunk));
    child.stdin.on('error', e => { error = e.message; });
    child.on('error', e => { error = e.message; });
    child.on('close', (exitCode, signal) => {
      clearTimeout(timer); abort?.removeEventListener('abort', cancel);
      done({ exitCode, signal, timedOut, aborted, outputOverflow, error,
        stdout: Buffer.concat(chunks[0]).toString('utf8'), stderr: Buffer.concat(chunks[1]).toString('utf8') });
    });
    child.stdin.end(input);
  });
}
function successful(execution: Execution): boolean {
  return execution.exitCode === 0 && !execution.error && !execution.timedOut && !execution.aborted && !execution.outputOverflow;
}
const message = (error: unknown): string => error instanceof Error ? error.message : String(error);

/**
 * All artifacts are retained before exposure. All consumed blocks retire if the
 * complete family is failed/inconclusive, even if an individual item passed.
 * Registry ownership/close remains with the caller. No automatic retry/resume.
 */
export async function runRegisteredFamily(sourceCapture: FamilyCapture, options: RegisteredFamilyOptions) {
  // Snapshot caller bytes synchronously before the first await.
  const capture = JSON.parse(JSON.stringify(sourceCapture)) as FamilyCapture;
  const planBytes = Buffer.from(options.planBytes), configurationBytes = Buffer.from(options.configurationBytes);
  const preregistrationBytes = Buffer.from(options.preregistrationBytes), powerBytes = options.powerArtifacts.map(b => Buffer.from(b));
  const timeoutMs = options.timeoutMs ?? 300000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 3600000) throw new RangeError('Timeout must be100–3600000ms');
  const directory = capture.directory;
  const records: { itemId: string; blockId: string; attemptId: string; execution: Execution | null; error: string | null; observation: ItemObservation | null }[] = [];
  const retained: { path: string; sha256: string }[] = [];
  let stage = 'preparation';
  try {
    const captureBytes = await readFile(join(directory, 'capture.json'));
    if (capture.schema !== 'alife-registered-source/v1' ||
        byteDigest(JSON.stringify({ inputs: capture.inputs, directories: capture.directories })) !== capture.sourceDigest ||
        JSON.stringify(JSON.parse(captureBytes.toString('utf8'))) !== JSON.stringify(capture)) throw new Error('Invalid source capture receipt');
    // Preserve and continuously verify the exact manifest bytes, including any
    // representation changes that would leave its parsed JSON value unchanged.
    retained.push({ path: 'capture.json', sha256: byteDigest(captureBytes) });
    await retainedFile(join(directory, 'run.lock'), JSON.stringify({ schema: 1, pid: process.pid, startedAt: new Date().toISOString() }) + '\n');
    async function retain(name: string, bytes: Uint8Array): Promise<void> {
      await retainedFile(join(directory, 'registration', name), bytes);
      retained.push({ path: `registration/${name}`, sha256: byteDigest(bytes) });
    }
    await retain('capture.json', captureBytes); await retain('plan.json', planBytes);
    await retain('configuration.json', configurationBytes); await retain('preregistration.bin', preregistrationBytes);
    const plan = JSON.parse(planBytes.toString('utf8')) as FamilyPlan;
    const configuration: unknown = JSON.parse(configurationBytes.toString('utf8'));
    if (plan.configurationSha256 !== byteDigest(configurationBytes) || plan.preregistrationSha256 !== byteDigest(preregistrationBytes)) throw new Error('Declared configuration or preregistration digest differs from retained bytes');
    const power = new Map<string, PowerArtifact>();
    for (const bytes of powerBytes) {
      const hash = byteDigest(bytes);
      if (power.has(hash)) throw new Error('Duplicate power artifact');
      await retain(`power-${hash}.json`, bytes); power.set(hash, JSON.parse(bytes.toString('utf8')) as PowerArtifact);
    }
    const usedPower = new Set<string>();
    for (const item of plan.items) {
      if (item.id.length > 128 || item.primary.metric.length > 512 || item.primary.units.length > 128) throw new Error('Primary declaration exceeds seed registry bounds');
      if (item.power.powerLowerBound < item.power.targetPower) throw new Error('A declared underpowered plan cannot expose protected seeds');
      const artifact = power.get(item.power.receiptSha256);
      if (!artifact || artifact.schema !== 'alife-power-declaration/v1' || artifact.itemId !== item.id || !Object.hasOwn(artifact, 'evidence')) throw new Error('Missing or mismatched power artifact');
      for (const field of ['method', 'assumptions', 'pairs', 'familySize', 'perContrastAlpha', 'powerLowerBound', 'targetPower'] as const) {
        if (artifact[field] !== item.power[field]) throw new Error(`Power artifact design mismatch: ${field}`);
      }
      usedPower.add(item.power.receiptSha256);
    }
    if (usedPower.size !== power.size) throw new Error('Unreferenced power artifact');
    async function integrity(): Promise<string[]> {
      const changes = await changedCapturedInputs(capture);
      for (const file of retained) {
        try { if (byteDigest(await readFile(join(directory, file.path))) !== file.sha256) changes.push(file.path); }
        catch { changes.push(file.path); }
      }
      for (const hash of new Set(capture.inputs.map(i => i.sha256))) {
        try { if (byteDigest(await readFile(join(directory, 'blobs', hash))) !== hash) changes.push(`blobs/${hash}`); }
        catch { changes.push(`blobs/${hash}`); }
      }
      return [...new Set(changes)].sort();
    }
    const before = await integrity(); if (before.length) throw new Error(`Captured or registered inputs changed: ${before.join(', ')}`);
    const request: RegisteredChildRequest = { schema: 'alife-registered-child/v1', mode: 'preflight', entrypoint: capture.entrypoint,
      sourceDigest: capture.sourceDigest, inputs: capture.inputs, plan, configuration };
    const preflight = await execute(capture, request, timeoutMs, options.signal);
    await storeEvidence(directory, 'registered-preflight', preflight);
    if (!successful(preflight)) throw new Error(`Captured preflight failed: ${preflight.stderr || preflight.error || preflight.exitCode}`);
    const preflightResult = JSON.parse(preflight.stdout);
    if (preflightResult.schema !== 'alife-family-preflight/v1') throw new Error('Malformed captured preflight result');
    const afterPreflight = await integrity(); if (afterPreflight.length) throw new Error('Inputs changed during preflight');
    const registration = await storeEvidence(directory, 'registered-family-plan', { schema: 'alife-family-registration/v1',
      captureId: capture.id, sourceDigest: capture.sourceDigest, entrypoint: capture.entrypoint, retained,
      definition: preflightResult.definition, plan, registeredAt: new Date().toISOString(),
      environment: { node: process.version, platform: process.platform, architecture: process.arch },
      powerValidity: 'externally-unverified', qualificationGranted: false });
    retained.push({ path: 'history/registered-family-plan/' + registration.sha256 + '.json', sha256: registration.sha256 });
    stage = 'reservation';
    const reservations = plan.items.map((item, index) => ({ itemId: item.id,
      block: options.registry.reserveBlock(item.pairs, `family ${capture.id} item ${index + 1}`) }));
    await storeEvidence(directory, 'registered-reservations', { registration, reservations, head: options.registry.receipt() });
    const observations: ItemObservation[] = []; let invalidated = false, stopped = false;
    for (const reservation of reservations) {
      const changes = await integrity();
      if (changes.length || options.signal?.aborted) {
        invalidated = changes.length > 0; stopped = true;
        await storeEvidence(directory, 'registered-stop', { beforeItem: reservation.itemId, changes, aborted: options.signal?.aborted ?? false }); break;
      }
      const item = plan.items.find(i => i.id === reservation.itemId)!;
      stage = `item:${item.id}`;
      const begun = options.registry.beginAttempt(reservation.block.id, {
        preregistrationHash: registration.sha256, sourceHash: capture.sourceDigest, configHash: plan.configurationSha256,
        contrast: { id: item.id, metric: item.primary.metric, units: item.primary.units,
          alternative: item.primary.alternative === 'two-sided' ? 'two-sided' : item.primary.benefitSign === 1 ? 'greater' : 'less' },
      });
      const record = { itemId: item.id, blockId: reservation.block.id, attemptId: begun.attemptId,
        execution: null as Execution | null, error: null as string | null, observation: null as ItemObservation | null };
      records.push(record);
      const assignments = item.pairIds.map((pairId, i) => ({ pairId, seed: begun.seeds[i] }));
      await storeEvidence(directory, 'registered-begin', { itemId: item.id, attemptId: begun.attemptId, blockId: reservation.block.id,
        receipt: begun.receipt, registration, assignments });
      try {
        record.execution = await execute(capture, { ...request, mode: 'item',
          itemRequest: { schema: 'alife-registered-item/v1', familyId: plan.id, item, assignments, configuration } }, timeoutMs, options.signal);
        if (!successful(record.execution)) throw new Error('Captured child did not complete successfully');
        const result = JSON.parse(record.execution.stdout);
        if (result.schema !== 'alife-registered-item-result/v1' || result.observation?.id !== item.id) throw new Error('Malformed registered item result');
        record.observation = result.observation as ItemObservation;
      } catch (error) { record.error = message(error); }
      const changesAfter = await integrity();
      if (changesAfter.length) { invalidated = true; stopped = true; record.error = 'Captured or registered inputs changed'; record.observation = null; }
      if (record.observation) observations.push(record.observation);
      await storeEvidence(directory, 'registered-item', { ...record, changesAfter, generatedAt: new Date().toISOString() });
      if (invalidated || options.signal?.aborted) { stopped = true; break; }
    }
    stage = 'family-evaluation';
    let evaluation: { status: 'criteria-met' | 'criteria-not-met' | 'inconclusive'; items: { id: string; status: string }[]; qualificationGranted: false } | null = null;
    let evaluationExecution: Execution | null = null;
    if (!invalidated) {
      evaluationExecution = await execute(capture, { ...request, mode: 'evaluate', observations }, timeoutMs);
      if (successful(evaluationExecution)) {
        const result = JSON.parse(evaluationExecution.stdout);
        if (!['criteria-met', 'criteria-not-met', 'inconclusive'].includes(result.status) || result.qualificationGranted !== false || result.familySize !== plan.items.length) throw new Error('Malformed family evaluation');
        evaluation = result;
      }
    }
    const finalChanges = await integrity(); if (finalChanges.length) { invalidated = true; evaluation = null; }
    const familyStatus = invalidated || stopped || !evaluation ? 'inconclusive' : evaluation.status;
    // Archive the entire family decision before the first acceptance/retirement.
    const familyReceipt = await storeEvidence(directory, 'registered-family-result', {
      schema: 'alife-registered-family-result/v1', registration, sourceDigest: capture.sourceDigest,
      reservations, records, observations, evaluation, evaluationExecution, familyStatus, stopped, invalidated, finalChanges,
      registryHeadBeforeFinalization: options.registry.receipt(), powerValidity: 'externally-unverified', qualificationGranted: false,
    });
    stage = 'finalization';
    const outcome: AttemptOutcome = familyStatus === 'criteria-met' ? 'pass' : familyStatus === 'criteria-not-met' ? 'fail' : 'inconclusive';
    const finalized = records.map(record => options.registry.finalizeAttempt(record.attemptId, outcome, familyReceipt.sha256,
      `Complete family ${familyStatus}; item results retained separately. Statistical status only; no scientific qualification.`));
    const finalReceipt = await storeEvidence(directory, 'registered-family-finalization', { familyReceipt, finalized,
      head: options.registry.receipt(), unbegunReservations: reservations.filter(r => !records.some(a => a.blockId === r.block.id)), qualificationGranted: false });
    return { directory, registration, familyReceipt, finalReceipt, familyStatus, evaluation, finalized, qualificationGranted: false as const };
  } catch (error) {
    // Deliberately do not finalize without a complete archived family receipt.
    // Existing registry recovery retires every begun but unfinished attempt.
    await storeEvidence(directory, 'registered-family-failure', { stage, error: message(error), records,
      explanation: 'No retry. Any unfinished exposed blocks retire when the registry is reopened.', qualificationGranted: false });
    throw error;
  }
}
