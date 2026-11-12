export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export interface ScopeRecord {
  key: string; group: string; sourceId: string | null; title: string;
  source: Json; leafPointers: string[];
}
const identityKeys = ['id', 'gate_id', 'cell_id', 'tab_id', 'pool_id', 'op_id'];
const escape = (key: string) => key.replaceAll('~', '~0').replaceAll('/', '~1');

export function leafPointers(value: Json, pointer = ''): string[] {
  if (value === null || typeof value !== 'object') return [pointer];
  const entries = Object.entries(value);
  if (!entries.length) return [pointer];
  return entries.flatMap(([key, child]) => leafPointers(child, `${pointer}/${escape(key)}`));
}

/** Preserve every source leaf exactly once; no source item is dropped for being unimplemented. */
export function buildScopeIndex(specification: Json): ScopeRecord[] {
  const records: ScopeRecord[] = [];
  function record(value: Json, pointer: string, group: string, sourceId: string | null, leaves?: string[]) {
    const obj = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const title = String(obj.title ?? obj.name ?? obj.pool_id ?? sourceId ?? pointer);
    records.push({ key: pointer, group, sourceId, title, source: value, leafPointers: leaves ?? leafPointers(value, pointer) });
  }
  function visit(value: Json, pointer: string, group: string): void {
    if (value === null || typeof value !== 'object') { record(value, pointer, group, null); return; }
    if (Array.isArray(value)) {
      if (!value.length) record(value, pointer, group, null);
      else value.forEach((item, index) => visit(item, `${pointer}/${index}`, group));
      return;
    }
    const identity = identityKeys.map(key => value[key]).find(item => typeof item === 'string');
    if (typeof identity === 'string') { record(value, pointer, group, identity); return; }
    const primitives: Record<string, Json> = Object.create(null);
    const leaves: string[] = [];
    const entries = Object.entries(value);
    if (!entries.length) { record(value, pointer, group, null); return; }
    for (const [key, child] of entries) {
      const path = `${pointer}/${escape(key)}`;
      if (child === null || typeof child !== 'object') { primitives[key] = child; leaves.push(path); }
      else visit(child, path, group || key);
    }
    if (leaves.length) record(primitives, pointer, group, null, leaves);
  }
  if (!specification || Array.isArray(specification) || typeof specification !== 'object') throw new TypeError('Specification root must be an object');
  for (const [group, value] of Object.entries(specification)) visit(value, `/${escape(group)}`, group);
  const expected = leafPointers(specification).sort();
  const actual = records.flatMap(row => row.leafPointers).sort();
  if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error('Source scope coverage lost or duplicated a leaf');
  if (new Set(records.map(row => row.key)).size !== records.length) throw new Error('Duplicate source record keys');
  return records.sort((a, b) => a.key.localeCompare(b.key, 'en'));
}

export interface EvidenceBinding { sourceKey: string; implementation: string[]; tests: string[]; status: 'partial' | 'implemented'; limits: string[] }
export function bindScope(records: ScopeRecord[], bindings: EvidenceBinding[]) {
  const lookup = new Map(records.map(row => [row.key, row]));
  const mapped = new Map<string, EvidenceBinding>();
  for (const binding of bindings) {
    if (!lookup.has(binding.sourceKey) || mapped.has(binding.sourceKey)) throw new Error(`Unknown or duplicate evidence binding ${binding.sourceKey}`);
    if (!binding.implementation.length || !binding.tests.length || !binding.limits.length) throw new Error('Bindings require implementation, tests and explicit evidence limits');
    mapped.set(binding.sourceKey, binding);
  }
  return records.map(row => ({ ...row, implementation: mapped.get(row.key) ?? null, acceptance: 'unverified' as const }));
}
