/** Captured child bootstrap. Cooperative import containment, NOT an OS sandbox. */
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isBuiltin, registerHooks } from 'node:module';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { FamilyPlan, ItemObservation, ItemPlan } from '../src/assays/family-evaluation.ts';
import type { CapturedInput } from './registered-family-capture.ts';

export interface RegisteredItemRequest {
  schema: 'alife-registered-item/v1'; familyId: string; item: ItemPlan;
  assignments: readonly { pairId: string; seed: number }[]; configuration: unknown;
}
export interface RegisteredChildRequest {
  schema: 'alife-registered-child/v1'; mode: 'preflight' | 'item' | 'evaluate';
  entrypoint: string; sourceDigest: string; inputs: readonly CapturedInput[];
  plan: FamilyPlan; configuration: unknown; itemRequest?: RegisteredItemRequest; observations?: ItemObservation[];
}
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

async function main(): Promise<void> {
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length; if (size > 64 * 1024 * 1024) throw new Error('Child request exceeds64 MiB'); chunks.push(chunk);
  }
  const request = JSON.parse(Buffer.concat(chunks).toString('utf8')) as RegisteredChildRequest;
  if (request.schema !== 'alife-registered-child/v1' || !['preflight', 'item', 'evaluate'].includes(request.mode)) throw new Error('Invalid registered child protocol');
  const root = resolve(import.meta.dirname, '..'), inventory = new Map(request.inputs.map(i => [i.path, i]));
  function verifiedFile(url: string): void {
    const parsed = new URL(url);
    if (parsed.protocol !== 'file:' || parsed.search || parsed.hash) throw new Error('Only captured file modules and Node builtins are permitted');
    const file = fileURLToPath(parsed), rel = relative(root, file).replaceAll('\\', '/');
    if (rel === '..' || rel.startsWith('../') || !inventory.has(rel)) throw new Error(`Uncaptured module import: ${rel}`);
    const realFile = resolve(realpathSync(file)), requestedFile = resolve(file);
    const samePath = process.platform === 'win32' ? realFile.toLowerCase() === requestedFile.toLowerCase() : realFile === requestedFile;
    if (lstatSync(file).isSymbolicLink() || !samePath) throw new Error('Module symlink is not permitted');
    if (sha(readFileSync(file)) !== inventory.get(rel)!.sha256) throw new Error(`Captured module changed: ${rel}`);
  }
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      if (!isBuiltin(result.url)) verifiedFile(result.url);
      return result;
    },
    load(url, context, nextLoad) {
      if (!isBuiltin(url)) verifiedFile(url);
      return nextLoad(url, context);
    },
  });
  const { evaluateFamily, familyDefinitionFromSource, validateFamilyPlan } = await import('../src/assays/family-evaluation.ts');
  const sourceBytes = readFileSync(join(root, 'spec/ALife-Framework-v3.0-Master-Spec.json'));
  const sourceHash = sha(sourceBytes), source = JSON.parse(sourceBytes.toString('utf8'));
  const manifest = JSON.parse(readFileSync(join(root, 'spec/source-manifest.json'), 'utf8'));
  if (manifest.files.find((f: { name: string }) => f.name === 'ALife-Framework-v3.0-Master-Spec.json')?.sha256 !== sourceHash) throw new Error('Pinned source manifest mismatch');
  const definition = familyDefinitionFromSource(source.executable_checks_825, sourceHash, request.plan.id);
  validateFamilyPlan(definition, request.plan);
  if (request.plan.executableSourceSha256 !== request.sourceDigest) throw new Error('Plan executable digest differs from captured source');
  if (request.mode === 'preflight') {
    process.stdout.write(JSON.stringify({ schema: 'alife-family-preflight/v1', definition, qualificationGranted: false })); return;
  }
  if (request.mode === 'evaluate') {
    process.stdout.write(JSON.stringify(evaluateFamily(definition, request.plan, request.observations ?? []))); return;
  }
  const itemRequest = request.itemRequest;
  if (!itemRequest || itemRequest.schema !== 'alife-registered-item/v1' || !request.plan.items.some(i => i.id === itemRequest.item.id)) throw new Error('Invalid item request');
  const item = request.plan.items.find(i => i.id === itemRequest.item.id)!;
  if (JSON.stringify(item) !== JSON.stringify(itemRequest.item) || itemRequest.assignments.length !== item.pairs ||
      itemRequest.assignments.some((a, i) => a.pairId !== item.pairIds[i] || !Number.isInteger(a.seed) || a.seed < 5000 || a.seed > 0xffffffff)) throw new Error('Item assignments differ from locked plan');
  const entrypoint = resolve(root, request.entrypoint);
  if (!entrypoint.startsWith(root + sep)) throw new Error('Entrypoint escaped source capture');
  const assay = await import(pathToFileURL(entrypoint).href);
  if (typeof assay.runRegisteredItem !== 'function') throw new Error('Captured assay must export runRegisteredItem(request)');
  const observation = await assay.runRegisteredItem(itemRequest) as ItemObservation;
  if (!observation || observation.id !== item.id) throw new Error('Item output identity differs from its attempt');
  // Full-plan validation rejects duplicate/unknown rows and arms; no subset salvage.
  evaluateFamily(definition, request.plan, [observation]);
  process.stdout.write(JSON.stringify({ schema: 'alife-registered-item-result/v1', observation }));
}

main().catch(error => { process.stderr.write(String(error?.stack ?? error) + '\n'); process.exitCode = 1; });
