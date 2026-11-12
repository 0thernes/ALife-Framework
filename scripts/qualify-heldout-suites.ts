import { join, resolve } from 'node:path';
import { ensureAndVerifyHeldOutCustody } from '../src/assays/heldout-custody.ts';
import { storeEvidence } from './evidence-store.ts';

const rootDir = resolve(import.meta.dirname, '..');
const forceNewBlock = process.argv.slice(2).includes('--new-block');

const result = ensureAndVerifyHeldOutCustody(rootDir, { forceNewBlock });

await storeEvidence(join(rootDir, 'artifacts'), 'preregistered-9suites-custody', {
  headReceipt: result.headReceipt,
  newlyCommittedBlock: result.newlyCommittedBlock,
  receipt: result.receipt,
});

console.log(
  JSON.stringify(
    {
      schema: result.receipt.schema,
      custodyDir: result.custodyDir,
      anchorPath: result.anchorPath,
      receiptPath: result.receiptPath,
      newlyCommittedBlock: result.newlyCommittedBlock,
      headReceipt: result.headReceipt,
      blockId: result.receipt.blockId,
      attemptId: result.receipt.attemptId,
      seedRange: [result.receipt.seeds[0], result.receipt.seeds[result.receipt.seeds.length - 1]],
      declaration: result.receipt.declaration,
      all9FamiliesCriteriaMet: result.receipt.all9FamiliesCriteriaMet,
      totalPassed: result.receipt.totalPassed,
      mirrorsVerifiedCount: result.receipt.mirrorsVerifiedCount,
      familyStatuses: result.receipt.familyStatuses,
    },
    null,
    2,
  ),
);

if (!result.receipt.all9FamiliesCriteriaMet) {
  process.exitCode = 1;
}
