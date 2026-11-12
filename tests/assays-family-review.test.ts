import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL_ROLES, evaluateFamily } from '../src/assays/family-evaluation.ts';
import type { FamilyDefinition, FamilyPlan, ItemObservation } from '../src/assays/family-evaluation.ts';
import { medianNonInferiority } from '../src/assays/statistics.ts';

function fixture(n: number, m: number, successes: number, sign: 1 | -1 = -1) {
  const hash = 'c'.repeat(64), ids = Array.from({ length: m }, (_, i) => `review-${i}`);
  const definition: FamilyDefinition = { id: 'review-synthetic', sourceSha256: hash, itemIds: ids };
  const plan: FamilyPlan = { schema: 1, id: definition.id, sourceSha256: hash, preregistrationSha256: hash,
    executableSourceSha256: hash, configurationSha256: hash, alpha: .05,
    items: ids.map(id => ({ id, pairs: n, pairIds: Array.from({ length: n }, (_, i) => `pair-${i}`),
      primary: { metric: 'fitness', units: '1', control: 'lesion', benefitSign: 1, alternative: 'greater', minDominance: .33 },
      controls: CONTROL_ROLES.map(role => role === 'targeted-lesion' ? { role, arm: 'lesion', guardrailIds: [] }
        : role === 'sham-lesion' ? { role, arm: 'sham', guardrailIds: ['retention'] }
        : { role, notApplicable: 'Synthetic review fixture, no biological qualification.' }),
      guardrails: [{ id: 'retention', kind: 'median-noninferiority', metric: 'cost', units: 'kJ', control: 'sham', benefitSign: sign, margin: .25, alpha: .05 }],
      anchors: [], measurementRule: 'Exact synthetic values without rounding.',
      power: { receiptSha256: hash, method: 'Synthetic external metadata', assumptions: 'Not a power qualification', pairs: n, familySize: m,
        perContrastAlpha: .05 / m, powerLowerBound: .9, targetPower: .85 },
    })) };
  const data: ItemObservation[] = plan.items.map(item => ({ id: item.id, pairs: item.pairIds.map((pairId, i) => ({ pairId,
    arms: { intact: { fitness: 1, cost: sign === -1 && i >= successes ? .25 : 0 }, lesion: { fitness: 0 },
      sham: { cost: sign === 1 && i >= successes ? .25 : 0 } },
  })) }));
  return { definition, plan, data };
}

test('exact NI guard p agrees with strict order-statistic confidence bounds including boundary ties and both benefit signs', () => {
  for (const n of [24, 60, 120]) for (const successes of [0, Math.floor(n / 2), Math.ceil(n * .7), n - 1, n]) for (const sign of [1, -1] as const) {
    const { definition, plan, data } = fixture(n, 1, successes, sign);
    const guard = evaluateFamily(definition, plan, data).items[0].guardrails[0];
    const differences = Array.from({ length: n }, (_, i) => i < successes ? 0 : -.25);
    const interval = medianNonInferiority(differences, .25, .05);
    assert.equal(guard.status === 'criteria-met', interval.nonInferior);
    assert.equal(guard.conjunctiveP <= .05, interval.nonInferior);
    const details = guard.details;
    assert.ok(details && 'thresholdTest' in details);
    if (details && 'thresholdTest' in details) {
      assert.equal(details.thresholdTest.successes, successes);
      assert.equal(details.thresholdTest.exactP.denominator, (1n << BigInt(n)).toString());
    }
  }
});

test('noninferiority claims receive composite-family correction even with overwhelmingly significant primaries', () => {
  const { definition, plan, data } = fixture(24, 2, 17);
  const result = evaluateFamily(definition, plan, data);
  assert.equal(result.status, 'criteria-not-met');
  for (const item of result.items) {
    assert.ok(item.primaryHolmP < 1e-6);
    assert.equal(item.guardrails[0].status, 'criteria-met', 'pointwise 95% interval alone is insufficient for the family');
    assert.equal(item.rawPForFamily, 0.03195732831954956);
    assert.equal(item.holmP, 0.06391465663909912);
    assert.equal(item.status, 'criteria-not-met');
  }
  assert.equal(result.qualificationGranted, false);
});

test('missing secondary control remains in full family as p1 and cannot shrink correction or become a zero', () => {
  const { definition, plan, data } = fixture(24, 2, 17);
  const incomplete = structuredClone(data);
  delete (incomplete[0].pairs[0].arms as Record<string, unknown>).sham;
  const result = evaluateFamily(definition, plan, incomplete);
  assert.equal(result.familySize, 2); assert.equal(result.status, 'inconclusive');
  assert.equal(result.items[0].rawPForFamily, 1); assert.equal(result.items[0].status, 'inconclusive');
  assert.equal(result.items[1].holmP, 0.06391465663909912);
  assert.equal(result.items[1].status, 'criteria-not-met');
  const underpowered = fixture(24, 1, 24);
  underpowered.plan.items[0].power.powerLowerBound = .1;
  const lowPower = evaluateFamily(underpowered.definition, underpowered.plan, underpowered.data);
  assert.equal(lowPower.status, 'inconclusive'); assert.equal(lowPower.qualificationGranted, false);
});
