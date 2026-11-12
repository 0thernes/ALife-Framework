/** Exact unit tags: kJ is an explicitly declared SI-derived energy unit. */
export type Unit = 'kJ' | 'kJ/s' | 's' | 'm' | 'mM' | 'mol' | 'mol/m3' | 'K' | 'V' | '1';
export interface ScalarPort {
  readonly name: string;
  readonly unit: Unit;
  readonly values: Float64Array;
  readonly index: number;
  readonly readonly?: boolean;
  readonly min?: number;
  readonly max?: number;
}
export interface Coupling {
  readonly from: string;
  readonly to: string;
  readonly unit: Unit;
}
export interface TypedValue { readonly value: number; readonly unit: Unit; }
const UNITS = new Set<Unit>(['kJ', 'kJ/s', 's', 'm', 'mM', 'mol', 'mol/m3', 'K', 'V', '1']);

/** Small scalar-port contract; authoritative values/masks remain in caller arenas.
 * Setup and observer methods may allocate. This is not a hardware isolation boundary.
 */
export class OrganAdapter {
  readonly id: string;
  private readonly ports: readonly ScalarPort[];
  private readonly links: readonly Coupling[];
  readonly structuralMask: Uint8Array;
  readonly lesionMask: Uint8Array;

  constructor(id: string, ports: readonly ScalarPort[], structuralMask: Uint8Array,
    lesionMask: Uint8Array, couplings: readonly Coupling[] = []) {
    if (!id || structuralMask.length !== lesionMask.length) throw new Error('Organ identity and equal mask sizes are required');
    const names = new Set<string>();
    for (const port of ports) {
      if (!port.name || names.has(port.name) || !UNITS.has(port.unit) ||
          !Number.isInteger(port.index) || port.index < 0 || port.index >= port.values.length) {
        throw new Error('Invalid or duplicate typed organ port');
      }
      if ((port.min !== undefined && !Number.isFinite(port.min)) ||
          (port.max !== undefined && !Number.isFinite(port.max)) ||
          (port.min !== undefined && port.max !== undefined && port.min > port.max)) {
        throw new Error('Invalid typed port bounds');
      }
      names.add(port.name);
      this.validateValue(port, port.values[port.index], port.unit);
    }
    for (const link of couplings) {
      const from = ports.find(port => port.name === link.from);
      const to = ports.find(port => port.name === link.to);
      if (!from || !to || from.unit !== link.unit || to.unit !== link.unit) throw new Error('Coupling unit mismatch');
    }
    for (let i = 0; i < structuralMask.length; i++) {
      if (structuralMask[i] > 1 || lesionMask[i] > 1) throw new Error('Masks must be binary');
    }
    this.id = id;
    this.ports = Object.freeze(ports.map(port => Object.freeze({ ...port })));
    this.links = Object.freeze(couplings.map(link => Object.freeze({ ...link })));
    this.structuralMask = structuralMask;
    this.lesionMask = lesionMask;
  }

  private port(name: string): ScalarPort {
    const port = this.ports.find(entry => entry.name === name);
    if (!port) throw new RangeError('Unknown organ port');
    return port;
  }

  private validateValue(port: ScalarPort, value: number, unit: Unit): void {
    if (unit !== port.unit) throw new TypeError('Organ port unit mismatch');
    if (!Number.isFinite(value)) throw new RangeError('Organ port rejects nonfinite state');
    if ((port.min !== undefined && value < port.min) || (port.max !== undefined && value > port.max)) {
      throw new RangeError('Organ state outside declared bounds');
    }
  }

  parts(): readonly string[] { return this.ports.map(port => port.name); }
  couplings(): readonly Coupling[] { return this.links; }
  readState(name: string): TypedValue {
    const port = this.port(name);
    const value = port.values[port.index];
    this.validateValue(port, value, port.unit);
    return { value, unit: port.unit };
  }
  writeState(name: string, value: number, unit: Unit): void {
    const port = this.port(name);
    if (port.readonly) throw new Error('Read-only organ port');
    this.validateValue(port, value, unit);
    port.values[port.index] = value;
  }
  stimulate(name: string, delta: number, unit: Unit): void {
    const port = this.port(name);
    this.validateValue(port, port.values[port.index], unit);
    if (!Number.isFinite(delta)) throw new RangeError('Nonfinite stimulus');
    this.writeState(name, port.values[port.index] + delta, unit);
  }
  lesion(index: number, enabled = true): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.lesionMask.length || typeof enabled !== 'boolean') {
      throw new RangeError('Invalid lesion selection');
    }
    this.lesionMask[index] = enabled ? 0 : 1;
  }
  /** Handling-only sham. A matched anatomical control requires an assay-specific target map. */
  shamLesion(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.lesionMask.length) throw new RangeError('Invalid sham selection');
  }
  effectiveMask(index: number): number {
    if (!Number.isInteger(index) || index < 0 || index >= this.lesionMask.length) throw new RangeError('Invalid mask index');
    return this.structuralMask[index] & this.lesionMask[index];
  }
  metrics(): { declaredPorts: number; activeConnections: number } {
    let activeConnections = 0;
    for (let i = 0; i < this.structuralMask.length; i++) activeConnections += this.effectiveMask(i);
    return { declaredPorts: this.ports.length, activeConnections };
  }
}
