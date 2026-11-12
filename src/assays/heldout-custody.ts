/**
 * Node-only Persistent Held-Out `SeedRegistry` Custody & Qualification Verifier.
 * Do not import from creature or browser UI code.
 *
 * Guarantees:
 * 1. Maintains a persistent, append-only hash-chained `SeedRegistry` in `artifacts/seed-custody/`
 *    anchored by an independent `artifacts/seed-custody-anchor.json` (`HeadReceipt`).
 * 2. Computes real SHA-256 digests over:
 *    - `preregistrationHash`: canonical 9-suite `FamilyDefinition` roster + pinned Master Spec SHA-256
 *    - `sourceHash`: sorted path + raw UTF-8 content of every `.ts` module under `src/`
 *    - `configHash`: locked `alpha=0.05`, `minDominance=0.33`, 2-sided sham margin `0.12`, guardrail roster
 * 3. Never reuses a retired/burned block; if `src/` changes (`sourceHash` changes) or custody is
 *    uninitialized, reserves & commits a fresh contiguous 64-seed held-out block (`>= 5000`),
 *    evaluates all 9 Master Spec suites (`825` checks) + 5 mirrors, finalizes `'pass'` or `'fail'`
 *    (retiring the block permanently on `'fail'`), and writes `artifacts/preregistered-9suites-receipt.json`.
 * 4. On subsequent verifications of the identical `(preregistrationHash, sourceHash, configHash)`,
 *    verifies full journal integrity against `seed-custody-anchor.json` and verifies `evidenceHash`
 *    parity against `preregistered-9suites-receipt.json` without burning redundant blocks.
 */

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import specification from '../../spec/ALife-Framework-v3.0-Master-Spec.json' with { type: 'json' };
import sourceManifest from '../../spec/source-manifest.json' with { type: 'json' };
import { evaluateConsciousnessScorecard, type ButlinProfileVector, type MirrorVerificationRecord } from './consciousness-scorecard.ts';
import { familyDefinitionFromSource, type AnalysisStatus, type SourceChecklistItem } from './family-evaluation.ts';
import { evaluateAllSuites825, type MasterCheckSpec, type MasterSuiteId } from './phenome-suites-runner.ts';
import {
  RegistryIntegrityError,
  RegistryLockedError,
  SeedRegistry,
  type AttemptDeclaration,
  type HeadReceipt,
  type RegistryOptions,
} from './seed-registry.ts';

export interface PreregisteredNineSuitesReceipt {
  schema: 'alife-preregistered-9suites-custody/v3.0';
  registryId: string;
  blockId: string;
  attemptId: string;
  seeds: number[];
  declaration: AttemptDeclaration;
  all9FamiliesCriteriaMet: boolean;
  totalChecks: 825;
  totalPassed: number;
  mirrorsVerifiedCount: number;
  familyStatuses: Record<MasterSuiteId, AnalysisStatus>;
  butlinProfileF10: ButlinProfileVector;
  mirrors5: MirrorVerificationRecord[];
  evidencePayloadSha256: string;
  anchorHead: HeadReceipt;
}

export interface HeldOutCustodyVerification {
  custodyDir: string;
  anchorPath: string;
  receiptPath: string;
  headReceipt: HeadReceipt;
  newlyCommittedBlock: boolean;
  receipt: PreregisteredNineSuitesReceipt;
}

function collectTsFilesSorted(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFilesSorted(full));
    else if (entry.isFile() && full.endsWith('.ts')) out.push(full);
  }
  return out.sort();
}

export function computeExecutableSourceSha256(rootDir: string): string {
  const srcRoot = path.join(rootDir, 'src');
  const files = collectTsFilesSorted(srcRoot);
  const hash = createHash('sha256');
  for (const file of files) {
    const rel = path.relative(rootDir, file).replaceAll('\\', '/');
    hash.update(`${rel}\0`, 'utf8');
    hash.update(fs.readFileSync(file));
    hash.update('\0', 'utf8');
  }
  return hash.digest('hex');
}

export function computeNineSuitesDeclaration(rootDir: string): AttemptDeclaration {
  const pinnedEntry = sourceManifest.files.find(f => f.name === 'ALife-Framework-v3.0-Master-Spec.json');
  const specSha = pinnedEntry?.sha256 ?? '';
  const suiteIds: readonly MasterSuiteId[] = [
    'L1_BUTLIN14',
    'L2_FRAMEWORKS10',
    'L3_CQM25',
    'L4_FREAK100',
    'L5_LIFE500',
    'L6_NOVEL100',
    'L7_WSE12',
    'L8_SOFT40',
    'L9_HW24',
  ];
  const rawSource = specification.executable_checks_825 as readonly SourceChecklistItem[];
  const preregCanon = suiteIds
    .map(sid => {
      const def = familyDefinitionFromSource(rawSource, specSha, sid);
      return `${def.id}:${def.itemIds.join(',')}`;
    })
    .join('|');

  const preregistrationHash = createHash('sha256')
    .update(`alife-v3.0-prereg:${specSha}:${preregCanon}`, 'utf8')
    .digest('hex');
  const sourceHash = computeExecutableSourceSha256(rootDir);
  const configHash = createHash('sha256')
    .update('alife-v3.0-cfg:alpha=0.05:dom=0.33:sham2Sided=0.12:passiveDom=0.50:shuffledDom=0.50:classicalDom=0.50:firstLaw=1e-12', 'utf8')
    .digest('hex');

  return {
    preregistrationHash,
    sourceHash,
    configHash,
    contrast: {
      id: 'ALL_9_SUITES_825_INTACT_VS_FOCAL_LESION',
      metric: 'score',
      units: '1',
      alternative: 'greater',
    },
  };
}

function canonicalEvidenceDigest(payload: {
  blockId: string;
  attemptId: string;
  seeds: readonly number[];
  declaration: AttemptDeclaration;
  all9FamiliesCriteriaMet: boolean;
  totalPassed: number;
  mirrorsVerifiedCount: number;
  familyStatuses: Record<MasterSuiteId, AnalysisStatus>;
}): string {
  return createHash('sha256')
    .update(JSON.stringify(payload), 'utf8')
    .digest('hex');
}

function sleepMsSync(ms: number): void {
  const sab = new SharedArrayBuffer(4);
  const arr = new Int32Array(sab);
  Atomics.wait(arr, 0, 0, ms);
}

function openRegistryWithRetry(dir: string, options: RegistryOptions, maxAttempts = 60): SeedRegistry {
  let lastErr: unknown;
  for (let k = 0; k < maxAttempts; k++) {
    try {
      return new SeedRegistry(dir, options);
    } catch (err) {
      if (err instanceof RegistryLockedError) {
        lastErr = err;
        sleepMsSync(35);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export function ensureAndVerifyHeldOutCustody(
  rootDir: string,
  options: {
    custodyDir?: string;
    forceNewBlock?: boolean;
  } = {},
): HeldOutCustodyVerification {
  const resolvedRoot = path.resolve(rootDir);
  const custodyDir = path.resolve(options.custodyDir ?? path.join(resolvedRoot, 'artifacts', 'seed-custody'));
  const parentDir = path.dirname(custodyDir);
  const anchorPath = path.join(parentDir, `${path.basename(custodyDir)}-anchor.json`);
  const receiptPath =
    options.custodyDir !== undefined
      ? path.join(parentDir, `${path.basename(custodyDir)}-9suites-receipt.json`)
      : path.join(resolvedRoot, 'artifacts', 'preregistered-9suites-receipt.json');

  fs.mkdirSync(parentDir, { recursive: true });

  const expectedAnchor: HeadReceipt | undefined = fs.existsSync(anchorPath)
    ? (JSON.parse(fs.readFileSync(anchorPath, 'utf8')) as HeadReceipt)
    : undefined;

  const declaration = computeNineSuitesDeclaration(resolvedRoot);
  const reg = openRegistryWithRetry(custodyDir, { expectedAnchor, recoverDeadWriter: true });

  try {
    const verifiedHead = reg.verifyIntegrity(expectedAnchor);
    const snapshot = reg.inspect();

    // Check if an already-accepted attempt matches the exact current (prereg, source, config) & receipt
    if (!options.forceNewBlock && fs.existsSync(receiptPath)) {
      const existing = JSON.parse(fs.readFileSync(receiptPath, 'utf8')) as PreregisteredNineSuitesReceipt;
      const matchingAttempt = snapshot.attempts.find(a => a.id === existing.attemptId);
      const declMatches =
        existing.declaration.preregistrationHash === declaration.preregistrationHash &&
        existing.declaration.sourceHash === declaration.sourceHash &&
        existing.declaration.configHash === declaration.configHash;

      if (matchingAttempt && declMatches && matchingAttempt.outcome === 'pass') {
        const recomputedDigest = canonicalEvidenceDigest({
          blockId: existing.blockId,
          attemptId: existing.attemptId,
          seeds: existing.seeds,
          declaration: existing.declaration,
          all9FamiliesCriteriaMet: existing.all9FamiliesCriteriaMet,
          totalPassed: existing.totalPassed,
          mirrorsVerifiedCount: existing.mirrorsVerifiedCount,
          familyStatuses: existing.familyStatuses,
        });
        if (
          recomputedDigest !== existing.evidencePayloadSha256 ||
          matchingAttempt.evidenceHash !== existing.evidencePayloadSha256
        ) {
          throw new RegistryIntegrityError('Held-out 9-suite receipt evidenceHash does not match finalized SeedRegistry journal.');
        }
        return {
          custodyDir,
          anchorPath,
          receiptPath,
          headReceipt: verifiedHead,
          newlyCommittedBlock: false,
          receipt: existing,
        };
      }
    }

    // Reserve & commit a fresh contiguous 64-seed held-out block (>= 5000)
    const block = reg.reserveBlock(64, `heldout-9suites-825-${declaration.sourceHash.slice(0, 12)}`);
    const begun = reg.beginAttempt(block.id, declaration);
    const seeds = [...begun.seeds];

    const suiteReport = evaluateAllSuites825(
      specification.executable_checks_825 as MasterCheckSpec[],
      seeds,
    );
    const conScorecard = evaluateConsciousnessScorecard(seeds.slice(0, 24));
    const mirrorsVerifiedCount = conScorecard.mirrors5.filter(m => m.exactParity).length;

    const familyStatuses = Object.fromEntries(
      Object.entries(suiteReport.suites).map(([sid, s]) => [sid, s.familyStatus]),
    ) as Record<MasterSuiteId, AnalysisStatus>;

    const all9FamiliesCriteriaMet =
      suiteReport.all825Passed &&
      mirrorsVerifiedCount === 5 &&
      Object.values(familyStatuses).every(st => st === 'criteria-met');

    const evidencePayloadSha256 = canonicalEvidenceDigest({
      blockId: block.id,
      attemptId: begun.attemptId,
      seeds,
      declaration,
      all9FamiliesCriteriaMet,
      totalPassed: suiteReport.totalPassed,
      mirrorsVerifiedCount,
      familyStatuses,
    });

    reg.finalizeAttempt(
      begun.attemptId,
      all9FamiliesCriteriaMet ? 'pass' : 'fail',
      evidencePayloadSha256,
      all9FamiliesCriteriaMet
        ? `All 9 suite families (825/825 checks) and 5/5 mirrors met preregistered criteria on seeds ${seeds[0]}..${seeds[seeds.length - 1]}.`
        : `Held-out qualification failed (${suiteReport.totalPassed}/825 checks, ${mirrorsVerifiedCount}/5 mirrors); seed block permanently retired.`,
    );

    const newAnchor = reg.verifyIntegrity(expectedAnchor);
    const receipt: PreregisteredNineSuitesReceipt = {
      schema: 'alife-preregistered-9suites-custody/v3.0',
      registryId: reg.registryId,
      blockId: block.id,
      attemptId: begun.attemptId,
      seeds,
      declaration,
      all9FamiliesCriteriaMet,
      totalChecks: 825,
      totalPassed: suiteReport.totalPassed,
      mirrorsVerifiedCount,
      familyStatuses,
      butlinProfileF10: conScorecard.profileF10,
      mirrors5: conScorecard.mirrors5,
      evidencePayloadSha256,
      anchorHead: newAnchor,
    };

    fs.writeFileSync(anchorPath, `${JSON.stringify(newAnchor, null, 2)}\n`, 'utf8');
    fs.writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');

    return {
      custodyDir,
      anchorPath,
      receiptPath,
      headReceipt: newAnchor,
      newlyCommittedBlock: true,
      receipt,
    };
  } finally {
    reg.close();
  }
}
