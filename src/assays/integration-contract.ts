import { POOL_NAMES } from '../biology/ledger.ts';
import { BIO } from '../biology/metabolism.ts';
import { CHEM } from '../biology/chemistry.ts';
import type { NumericalNormContract, ObservableRule } from './convergence.ts';

/**
 * Fixed before the next practice benchmark; an engineering proposal, not an
 * accepted interpretation of M005. See docs/INTEGRATION.md for units, derivation,
 * limitations, and the distinction between prospective and post-hoc evidence.
 * Deliberately conservative trace-species budgets may still fail.
 */
export function foundationNumericalContract(): NumericalNormContract {
  const rules: Record<string, ObservableRule> = Object.create(null) as Record<string, ObservableRule>;
  const continuous = (unit: string, absoluteTolerance: number): ObservableRule => ({ kind: 'continuous', unit, absoluteTolerance, relativeTolerance: 0.01 });
  for (const name of POOL_NAMES) rules[name] = continuous('kJ', 1e-8);
  const energy = new Set(['A', 'T', 'V', 'LAST_BLOOD', 'GLYCOGEN']);
  const seconds = new Set(['ELAPSED', 'FASTING', 'HYPOGLYCEMIA_TIME', 'DAMAGE']);
  const energyRates = new Set(['INTAKE_RATE', 'UPTAKE_RATE', 'BASAL_RATE', 'PROTEOLYSIS_RATE']);
  for (const name of Object.keys(BIO)) {
    let rule: ObservableRule;
    if (name === 'ALIVE' || name === 'PHASE') rule = { kind: 'event', unit: name === 'ALIVE' ? 'boolean' : 'phase code', maxTimeErrorSeconds: 0.05 };
    else if (name === 'LESION_BITS') rule = { kind: 'exact', unit: 'bitmask' };
    else if (name === 'BLOOD_SETPOINT' || name === 'INITIAL_TISSUE') rule = { kind: 'exact', unit: 'kJ' };
    else if (name === 'BASAL_MULTIPLIER') rule = { kind: 'exact', unit: 'dimensionless' };
    else if (name === 'TTC') rule = { kind: 'horizon', unit: 's', horizonSeconds: 30, absoluteToleranceSeconds: 0.3 };
    else if (name === 'BLOOD_SLOPE') rule = continuous('kJ/s', 0.01 * 0.04 / 30);
    else if (energy.has(name)) rule = continuous('kJ', 1e-8);
    else if (seconds.has(name)) rule = continuous('s', 0.0005);
    else if (energyRates.has(name)) rule = continuous('kJ/s', 1e-9);
    else if (name === 'Z1' || name === 'Z2') rule = continuous('kJ s (synthetic controller rail)', 1e-8);
    else rule = continuous('dimensionless', 1e-6);
    rules[`bio.${name}`] = rule;
  }
  for (const name of Object.keys(CHEM)) {
    let rule: ObservableRule;
    if (name === 'MODEL_VERSION') rule = { kind: 'exact', unit: 'version' };
    else if (name === 'READY') rule = { kind: 'event', unit: 'boolean', maxTimeErrorSeconds: 0.05 };
    else if (name === 'MASS_INITIAL') rule = { kind: 'exact', unit: 'conserved moiety units' };
    else if (name === 'MASS_IMPORTS' || name === 'MASS_EXPORTS') rule = continuous('conserved moiety units', 1e-9);
    else if (name.endsWith('_RATE')) rule = continuous('reaction extent units/s', 1e-9);
    else rule = continuous('abstract species quantity', 1e-9);
    rules[`chem.${name}`] = rule;
  }
  return { id: 'foundation-component-units-proposal/v1', baseTickSeconds: 0.0005, rules };
}
