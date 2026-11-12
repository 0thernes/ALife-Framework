import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL_ROLES, evaluateFamily, validateFamilyPlan, familyDefinitionFromSource } from '../src/assays/family-evaluation.ts';
import source from '../spec/ALife-Framework-v3.0-Master-Spec.json' with { type: 'json' };
import type { FamilyDefinition, FamilyPlan, ItemPlan, ItemObservation } from '../src/assays/family-evaluation.ts';

const H = 'a'.repeat(64), S = 'b'.repeat(64);
function fixture(count = 2): { definition: FamilyDefinition; plan: FamilyPlan; data: ItemObservation[] } {
  const ids = Array.from({ length: count }, (_, i) => `item-${i}`);
  const definition: FamilyDefinition = { id: 'synthetic', sourceSha256: H, itemIds: ids };
  const items: ItemPlan[] = ids.map(id => ({
    id, pairs: 24, pairIds: Array.from({ length: 24 }, (_, i) => `pair-${i}`),
    primary: { metric: 'fitness', units: '1', control: 'lesion', benefitSign: 1, alternative: 'greater', minDominance: .33 },
    controls: CONTROL_ROLES.map(role => role === 'targeted-lesion' ? { role, arm: 'lesion', guardrailIds: [] }
      : role === 'sham-lesion' ? { role, arm: 'sham', guardrailIds: ['sham-equal'] }
      : { role, notApplicable: 'Synthetic unit fixture only; no creature applicability claim.' }),
    guardrails: [
      { id: 'sham-equal', kind: 'median-noninferiority', metric: 'fitness', units: '1', control: 'sham', benefitSign: 1, margin: .01, alpha: .05 },
      { id: 'prior-floor', kind: 'median-noninferiority', metric: 'retained', units: 'kJ', control: 'anchor', benefitSign: 1, margin: .01, alpha: .05 },
      { id: 'energy', kind: 'all-pairs-range', arm: 'intact', metric: 'energy', units: 'kJ', min: 0, max: 1 },
    ],
    anchors: [{ arm: 'anchor', executableSourceSha256: S, configurationSha256: H }],
    power: { receiptSha256: S, method: 'Synthetic metadata, no real power qualification', assumptions: 'Not a live experiment', pairs: 24, familySize: count,
      perContrastAlpha: .05 / count, powerLowerBound: .9, targetPower: .85 },
    measurementRule: 'Use supplied exact fixture values without rounding.',
  }));
  const plan: FamilyPlan = { schema: 1, id: 'synthetic', sourceSha256: H, preregistrationSha256: S,
    executableSourceSha256: S, configurationSha256: H, alpha: .05, items };
  const data: ItemObservation[] = items.map(item => ({ id: item.id, pairs: item.pairIds.map(pairId => ({ pairId,
    arms: { intact: { fitness: 2, retained: .5, energy: 1 }, lesion: { fitness: 1 }, sham: { fitness: 2 }, anchor: { retained: .5 } },
  })) }));
  return { definition, plan, data };
}

test('complete declared family reports exact primary, all guards, and no qualification', () => {
  const { definition, plan, data } = fixture();
  const before = JSON.stringify({ plan, data });
  const result = evaluateFamily(definition, plan, data);
  assert.equal(result.status, 'criteria-met');
  assert.equal(result.qualificationGranted, false);
  assert.equal(result.familySize, 2);
  for (const item of result.items) {
    assert.equal(item.primary.test?.exactP.denominator, '16777216');
    assert.equal(item.primary.test?.exactP.numerator, '1');
    assert.equal(item.holmP, 2 / 16777216);
    assert.equal(item.guardrails.length, 3);
    assert.equal(item.primary.dominance, 1);
  }
  assert.equal(JSON.stringify({ plan, data }), before);
});

test('incomplete family stays in Holm m and cannot be selected down to successes', () => {
  const { definition, plan, data } = fixture();
  const result = evaluateFamily(definition, plan, data.slice(0, 1));
  assert.equal(result.status, 'inconclusive');
  assert.equal(result.familySize, 2);
  assert.equal(result.items[0].holmP, 2 / 16777216);
  assert.equal(result.items[1].conservativeMissingPrimaryP, true);
  assert.equal(result.items[1].holmP, 1);
  assert.throws(() => validateFamilyPlan(definition, { ...plan, items: plan.items.slice(0, 1) }), /roster/);
});

test('underpowered item is inconclusive even when every observed difference wins', () => {
  const { definition, plan, data } = fixture();
  plan.items[0].power.powerLowerBound = .2;
  const result = evaluateFamily(definition, plan, data);
  assert.equal(result.items[0].status, 'inconclusive');
  assert.equal(result.items[0].primary.dominance, 1);
  assert.equal(result.status, 'inconclusive');
});

test('one failed mandatory control defeats a significant primary contrast', () => {
  const { definition, plan, data } = fixture();
  const mutated = structuredClone(data);
  for (const row of mutated[0].pairs) (row.arms.sham as Record<string, number>).fitness = 3;
  const result = evaluateFamily(definition, plan, mutated);
  assert.equal(result.items[0].status, 'criteria-not-met');
  assert.equal(result.items[0].guardrails[0].status, 'criteria-not-met');
  assert.ok(result.items[0].primaryHolmP < .05);
  assert.equal(result.items[0].holmP, 1);
});

test('NI equality at -margin fails, while bounded endpoint equality is inclusive', () => {
  const { definition, plan, data } = fixture();
  const mutated = structuredClone(data);
  for (const row of mutated[0].pairs) {
    (row.arms.intact as Record<string, number>).retained = 0;
    (row.arms.anchor as Record<string, number>).retained = .01;
  }
  const result = evaluateFamily(definition, plan, mutated);
  assert.equal(result.items[0].guardrails[1].status, 'criteria-not-met');
  assert.equal(result.items[0].guardrails[2].status, 'criteria-met');
});

test('pair order cannot change results; missing pairs and null controls are inconclusive', () => {
  const { definition, plan, data } = fixture();
  const reversed = data.map(item => ({ ...item, pairs: [...item.pairs].reverse() }));
  assert.deepEqual(evaluateFamily(definition, plan, reversed), evaluateFamily(definition, plan, data));
  const missing = [{ ...data[0], pairs: data[0].pairs.slice(1) }, data[1]];
  assert.equal(evaluateFamily(definition, plan, missing).items[0].status, 'inconclusive');
  const nulled = structuredClone(data);
  (nulled[0].pairs[0].arms.sham as Record<string, number | null>).fitness = null;
  assert.equal(evaluateFamily(definition, plan, nulled).items[0].status, 'inconclusive');
});

test('negative benefit cannot pass a significant two-sided test; lower-is-better is explicit', () => {
  const { definition, plan, data } = fixture();
  plan.items[0].primary.alternative = 'two-sided';
  plan.items[0].primary.benefitSign = -1;
  assert.equal(evaluateFamily(definition, plan, data).items[0].status, 'criteria-not-met');
  const reversed = structuredClone(data);
  for (const row of reversed[0].pairs) (row.arms.lesion as Record<string, number>).fitness = 3;
  assert.equal(evaluateFamily(definition, plan, reversed).items[0].status, 'criteria-met');
});

test('duplicate, unknown and surplus pair/arm/item data reject instead of being ignored', () => {
  const { definition, plan, data } = fixture();
  assert.throws(() => evaluateFamily(definition, plan, [...data, data[0]]), /Duplicate/);
  assert.throws(() => evaluateFamily(definition, plan, [{ ...data[0], id: 'unknown' }]), /outside/);
  assert.throws(() => evaluateFamily(definition, plan, [{ ...data[0], pairs: [...data[0].pairs, data[0].pairs[0]] }]), /Duplicate/);
  assert.throws(() => evaluateFamily(definition, plan, [{ ...data[0], pairs: [{ pairId: 'alien', arms: {} }] }]), /unregistered/);
  assert.throws(() => evaluateFamily(definition, plan, [{ ...data[0], pairs: [{ pairId: 'pair-0', arms: { secret: {} } }] }]), /arm/);
});

test('nonfinite metrics and overflowed finite differences reject', () => {
  const { definition, plan, data } = fixture();
  const mutated = structuredClone(data);
  (mutated[0].pairs[0].arms.intact as Record<string, number>).fitness = NaN;
  assert.throws(() => evaluateFamily(definition, plan, mutated), /finite/);
  (mutated[0].pairs[0].arms.intact as Record<string, number>).fitness = Number.MAX_VALUE;
  (mutated[0].pairs[0].arms.lesion as Record<string, number>).fitness = -Number.MAX_VALUE;
  assert.throws(() => evaluateFamily(definition, plan, mutated), /finite/);
});

test('source, power design, arm aliases and unenforced controls fail preflight', () => {
  const { definition, plan } = fixture();
  assert.throws(() => validateFamilyPlan(definition, { ...plan, sourceSha256: S }), /source family/);
  const changedPower = structuredClone(plan); changedPower.items[0].power.familySize = 1;
  assert.throws(() => validateFamilyPlan(definition, changedPower), /locked family design/);
  const aliased = structuredClone(plan); aliased.items[0].anchors[0].arm = 'intact';
  assert.throws(() => validateFamilyPlan(definition, aliased), /Duplicate/);
  const noGuard = structuredClone(plan);
  const sham = noGuard.items[0].controls.find(c => c.role === 'sham-lesion')!;
  if ('guardrailIds' in sham) sham.guardrailIds = [];
  assert.throws(() => validateFamilyPlan(definition, noGuard), /no conjunctive guardrail/);
});

test('all nine source families retain825 checks and their mandatory arms and sample minima', () => {
  const checks = source.executable_checks_825;
  const suiteIds = [...new Set(checks.map(c => c.suite_id))];
  const families = suiteIds.map(id => familyDefinitionFromSource(checks, H, id));
  assert.equal(families.length, 9);
  assert.equal(families.reduce((n, f) => n + f.itemIds.length, 0), 825);
  assert.equal(families.find(f => f.id === 'L5_LIFE500')!.itemIds.length, 500);
  for (const family of families) for (const c of family.constraints!) {
    assert.ok(c.minimumPairs >= 24);
    assert.deepEqual(c.requiredControls, ['passive-body', 'shuffled', 'targeted-lesion', 'sham-lesion']);
  }
  assert.throws(() => familyDefinitionFromSource(checks.slice(1), H, 'L1_BUTLIN14'), /family size/);
  assert.throws(() => familyDefinitionFromSource([{ ...checks[0], fwer_family_size: 1, control_arms: 'Intact | Invented' }], H, 'L1_BUTLIN14'), /Unrecognized/);
});

test('source-required controls cannot be waived and a metric cannot change units by arm', () => {
  const { definition, plan } = fixture();
  const constrained = { ...definition, constraints: definition.itemIds.map(id => ({ id, minimumPairs: 24, requiredControls: ['passive-body'] as const })) };
  assert.throws(() => validateFamilyPlan(constrained, plan), /Mandatory source control/);
  const wrongUnits = structuredClone(plan); wrongUnits.items[0].guardrails[0].units = 'kJ';
  assert.throws(() => validateFamilyPlan(definition, wrongUnits), /inconsistent units/);
});

test('composite guardrails receive family protection even when primaries are overwhelming', () => {
  const { definition, plan, data } = fixture();
  const guards = structuredClone(plan), observations = structuredClone(data);
  for (let i = 0; i < guards.items.length; i++) {
    const item = guards.items[i];
    item.guardrails = [...item.guardrails, { id: 'secondary', kind: 'paired-superiority', metric: 'secondary', units: '1', control: 'sham', benefitSign: 1, alpha: .05, minDominance: .33 }];
    observations[i].pairs.forEach((row, k) => {
      (row.arms.intact as Record<string, number>).secondary = k < 17 ? 1 : -1;
      (row.arms.sham as Record<string, number>).secondary = 0;
    });
  }
  const result = evaluateFamily(definition, guards, observations);
  for (const item of result.items) {
    assert.ok(item.primaryHolmP < .000001);
    assert.equal(item.guardrails[3].status, 'criteria-met');
    assert.ok(Math.abs(item.guardrails[3].conjunctiveP - .03195732831954956) < 1e-15);
    assert.ok(item.holmP > .05);
    assert.equal(item.status, 'criteria-not-met');
  }
});
