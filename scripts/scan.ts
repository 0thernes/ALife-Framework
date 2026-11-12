import { readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { scanCreatureSource } from './source-policy.ts';

const root = resolve(import.meta.dirname, '../src/biology');
const paths = (await readdir(root)).filter(name => name.endsWith('.ts'));
const findings = (await Promise.all(paths.map(async name => scanCreatureSource(await readFile(join(root, name), 'utf8'), `src/biology/${name}`)))).flat();
console.log(JSON.stringify({ scope: paths.map(p => `src/biology/${p}`), findings, interpretation: 'AST lint only; does not prove host isolation or source originality.' }, null, 2));
if (findings.length) process.exitCode = 1;
