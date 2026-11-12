import { resolve } from 'node:path';
import { runOsmoticFixtures } from '../src/assays/osmotic.ts';
import { evidenceRun } from './evidence-run.ts';
const report=await evidenceRun(resolve(import.meta.dirname,'..'),'osmotic-component',runOsmoticFixtures);
console.log(JSON.stringify({outcome:report.outcome,error:report.error,summary:report.result?.summary,pumps:report.result?.pumps,acceptance:report.result?.acceptance},null,2));
