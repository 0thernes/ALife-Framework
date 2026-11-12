import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildScopeIndex, bindScope, leafPointers } from '../src/spec/scope.ts';
import type { Json } from '../src/spec/scope.ts';

test('full source index includes every literal leaf exactly once and preserves all named catalogues', () => {
  const source = JSON.parse(readFileSync(new URL('../spec/ALife-Framework-v3.0-Master-Spec.json', import.meta.url), 'utf8')) as Json;
  const records = buildScopeIndex(source);
  assert.deepEqual(records.flatMap(r => r.leafPointers).sort(), leafPointers(source).sort());
  assert.equal(records.filter(r => r.group === 'executable_checks_825').length, 825);
  assert.equal(records.filter(r => r.group === 'milestones_dag_100').length, 100);
  assert.equal(records.filter(r => r.group === 'release_gates_13').length, 13);
  assert.equal(records.filter(r => r.group === 'hybrid_cube_10x10x10' && r.sourceId?.match(/^X\dY\dZ\d$/)).length, 1000);
  assert.equal(records.filter(r => r.group === 'master_center_tabs_19').length, 19);
});

test('unknown bindings fail and implementation evidence cannot silently set accepted status', () => {
  const source = { data: [{ id: 'X', title: 'x', prereqs: [], criterion: 'hard criterion' }] };
  const index = buildScopeIndex(source);
  assert.throws(() => bindScope(index, [{ sourceKey: '/bad', implementation: ['x.ts'], tests: ['x.test.ts'], status: 'implemented', limits: ['local only'] }]));
  const result = bindScope(index, [{ sourceKey: '/data/0', implementation: ['x.ts'], tests: ['x.test.ts'], status: 'implemented', limits: ['local only'] }]);
  assert.equal(result[0].acceptance, 'unverified');
  assert.equal(result[0].source && typeof result[0].source === 'object' && !Array.isArray(result[0].source) ? result[0].source.criterion : '', 'hard criterion');
});
