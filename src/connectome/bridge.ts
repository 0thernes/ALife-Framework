import { ENTITY_INT, randomUint32 } from '../core/philox.ts';
import { POOL, EnergyLedger } from '../biology/ledger.ts';
import type { Unit } from '../biology/adapter.ts';
import { PackedSynapses } from './packed.ts';
import type { PackedFormat } from './packed.ts';
import { decodeFloat16, encodeFloat16 } from './float16.ts';
import { integer } from './common.ts';

export const BRIDGE_VERSION = 1;
export const MAX_BRIDGE_VALUES = 1_048_576;
const SHUFFLE_ATTEMPTS = 32;
const POW3 = [1, 3, 9, 27, 81] as const;
const UNITS = new Set<Unit>(['kJ', 'kJ/s', 's', 'm', 'mM', 'mol', 'mol/m3', 'K', 'V', '1']);
export type BridgeControl = 'intact' | 'sham' | 'lesion' | 'shuffle';
export interface BridgeKey {
  readonly seed: number; readonly entity: number; readonly organ: number; readonly tick: number;
  /** Caller reserves this ID per bridge within entity/organ; maps to two separate Philox purposes. */
  readonly streamId: number;
}
export interface BridgeConfig {
  readonly rows: number; readonly columns: number;
  readonly inputUnit: Unit; readonly outputUnit: '1';
  readonly axis: 'row-active'; readonly epsilon: number;
  readonly format: PackedFormat; readonly scale: number; readonly clip: number;
  readonly baseAtpKj: number; readonly perActiveValueAtpKj: number;
  readonly targetRing: 1 | 2;
}
interface InputMasks { readonly structural: Uint8Array; readonly lesion: Uint8Array }
export type BridgeInput =
  | ({ readonly format: 'fp16'; readonly values: Uint16Array; readonly unit: Unit } & InputMasks)
  | ({ readonly format: 'fp32'; readonly values: Float32Array; readonly unit: Unit } & InputMasks)
  | { readonly format: 'packed'; readonly values: PackedSynapses; readonly unit: Unit };
export interface BridgeFrame {
  readonly version: number; readonly unit: '1'; readonly rows: number; readonly columns: number;
  readonly control: BridgeControl; readonly key: Readonly<BridgeKey>; readonly packed: PackedSynapses;
  readonly eligibleInputValues: number; readonly clippedValues: number;
  readonly chargedAtpKj: number; readonly maxQuantizationError: number;
  readonly retainedOutputBytes: number; readonly temporaryArrayBytes: number;
}

function keyCheck(key: BridgeKey): void {
  integer(key.seed, 0, 0xffffffff, 'bridge seed'); integer(key.entity, 0, 0xffffffff, 'bridge entity');
  integer(key.organ, 0, 65535, 'bridge organ'); integer(key.tick, 0, 0xffffffff, 'bridge tick');
  integer(key.streamId, 0, 0x7fffffff, 'bridge stream ID');
}
function overlaps(a: ArrayBufferView, b: ArrayBufferView): boolean {
  return a.buffer === b.buffer && a.byteOffset < b.byteOffset + b.byteLength && b.byteOffset < a.byteOffset + a.byteLength;
}
function fixed(view: ArrayBufferView): void {
  if (!(view.buffer instanceof ArrayBuffer) || (view.buffer as ArrayBuffer & { resizable?: boolean }).resizable) {
    throw new TypeError('Bridge inputs must use fixed, nonshared ArrayBuffers');
  }
}
function sourceViews(input: BridgeInput): ArrayBufferView[] {
  if (input.format === 'packed') {
    if (!(input.values instanceof PackedSynapses)) throw new TypeError('Expected packed input');
    const p = input.values;
    return [new Uint8Array(p.buffer), new Uint8Array(p.metadataBuffer), ...(p.delayBuffer ? [new Uint8Array(p.delayBuffer)] : [])];
  }
  if ((input.format === 'fp16' && !(input.values instanceof Uint16Array)) ||
      (input.format === 'fp32' && !(input.values instanceof Float32Array)) ||
      (input.format !== 'fp16' && input.format !== 'fp32') ||
      !(input.structural instanceof Uint8Array) || !(input.lesion instanceof Uint8Array)) throw new TypeError('Unsupported typed bridge input');
  return [input.values, input.structural, input.lesion];
}

/** Original bounded row-normalizing signal bridge. Allocating, outside-tick foundation utility. */
export class TypedBridge {
  readonly #config: Readonly<BridgeConfig>;
  #current: Readonly<BridgeFrame> | null = null;
  constructor(config: BridgeConfig) {
    config = { ...config };
    integer(config.rows, 1, MAX_BRIDGE_VALUES, 'bridge rows'); integer(config.columns, 1, MAX_BRIDGE_VALUES, 'bridge columns');
    integer(config.rows * config.columns, 1, MAX_BRIDGE_VALUES, 'bridge value count');
    if (!UNITS.has(config.inputUnit) || config.outputUnit !== '1') throw new TypeError('LayerNorm bridge requires an explicit known input unit and dimensionless output');
    if (config.axis !== 'row-active') throw new RangeError('Only row-active normalization is implemented');
    if (!Number.isFinite(config.epsilon) || config.epsilon <= 0) throw new RangeError('LayerNorm epsilon must be positive in input-unit squared');
    if (config.format !== 'int8' && config.format !== 'int4' && config.format !== 'ternary') throw new RangeError('Unsupported bridge output format');
    if (!Number.isFinite(config.scale) || config.scale <= 0 || decodeFloat16(encodeFloat16(config.scale)) !== config.scale) {
      throw new RangeError('Bridge scale must be positive and exactly representable in FP16');
    }
    const qmax = config.format === 'int8' ? 127 : config.format === 'int4' ? 7 : 1;
    if (!Number.isFinite(config.clip) || config.clip <= 0 || config.clip > qmax * config.scale || !Number.isInteger(config.clip / config.scale)) {
      throw new RangeError('Clipping must fit the declared signed range and lie on its quantization grid');
    }
    if (!Number.isFinite(config.baseAtpKj) || config.baseAtpKj < 0 || !Number.isFinite(config.perActiveValueAtpKj) || config.perActiveValueAtpKj <= 0) {
      throw new RangeError('Declare nonnegative base and strictly positive per-active-value ATP costs');
    }
    if (config.targetRing !== 1 && config.targetRing !== 2) throw new Error('Bridge output writes are restricted to Ring-1/2');
    this.#config = Object.freeze({ ...config });
  }
  get config(): Readonly<BridgeConfig> { return this.#config; }
  get current(): Readonly<BridgeFrame> | null { return this.#current; }
  transmit(input: BridgeInput, key: BridgeKey, ledger: EnergyLedger): Readonly<BridgeFrame> { return this.execute(input, key, ledger, 'intact'); }
  shamLesion(input: BridgeInput, key: BridgeKey, ledger: EnergyLedger): Readonly<BridgeFrame> { return this.execute(input, key, ledger, 'sham'); }
  lesion(input: BridgeInput, key: BridgeKey, ledger: EnergyLedger): Readonly<BridgeFrame> { return this.execute(input, key, ledger, 'lesion'); }
  shuffle(input: BridgeInput, key: BridgeKey, ledger: EnergyLedger): Readonly<BridgeFrame> { return this.execute(input, key, ledger, 'shuffle'); }

  private shuffleWord(key: BridgeKey, channel: number, bound: number): number {
    const limit = 0x100000000 - (0x100000000 % bound);
    for (let attempt = 0; attempt < SHUFFLE_ATTEMPTS; attempt++) {
      const word = randomUint32(key.seed, ENTITY_INT, key.entity, key.organ, key.tick, key.streamId * 2 + 1, channel * SHUFFLE_ATTEMPTS + attempt);
      if (word < limit) return word % bound;
    }
    throw new Error('Bounded unbiased shuffle draw exhausted');
  }

  private execute(input: BridgeInput, key: BridgeKey, ledger: EnergyLedger, control: BridgeControl): Readonly<BridgeFrame> {
    const c = this.config, count = c.rows * c.columns;
    key = { seed: key.seed, entity: key.entity, organ: key.organ, tick: key.tick, streamId: key.streamId };
    keyCheck(key);
    if (input.unit !== c.inputUnit) throw new TypeError('Bridge input unit mismatch');
    const views = sourceViews(input), ledgerViews = [ledger.pools, ledger.compensation, ledger.state];
    for (let i = 0; i < ledgerViews.length; i++) {
      fixed(ledgerViews[i]);
      for (let j = 0; j < i; j++) if (overlaps(ledgerViews[i], ledgerViews[j])) throw new RangeError('Energy-ledger ranges must be independent and nonoverlapping');
    }
    for (let i = 0; i < views.length; i++) {
      fixed(views[i]);
      for (let j = 0; j < i; j++) if (overlaps(views[i], views[j])) throw new RangeError('Input value and independent mask ranges may not overlap');
      for (const target of ledgerViews) if (overlaps(views[i], target)) throw new RangeError('Input may not alias energy-ledger storage');
    }
    if (input.format === 'packed') {
      if (input.values.edgeCount !== count) throw new RangeError('Packed input shape mismatch');
      input.values.validate();
    } else if (input.values.length !== count || input.structural.length !== count || input.lesion.length !== count) throw new RangeError('Dense input/mask shape mismatch');
    ledger.assertValid();

    const values = new Float64Array(count), structural = new Uint8Array(count), lesion = new Uint8Array(count);
    const codes = new Int16Array(count), activeIndices = new Uint32Array(c.columns);
    let eligible = 0;
    const packedBytes = input.format === 'packed' ? new Uint8Array(input.values.buffer) : undefined;
    for (let channel = 0; channel < count; channel++) {
      if (input.format === 'packed') {
        const p = input.values, lane = channel % 32;
        const offset = Math.floor(channel / 32) * p.bytesPerBlock + p.weightBytes + 4;
        structural[channel] = (packedBytes![offset + (lane >>> 3)] >>> (lane & 7)) & 1;
        lesion[channel] = (packedBytes![offset + 4 + (lane >>> 3)] >>> (lane & 7)) & 1;
        values[channel] = p.weightAt(channel);
      } else {
        integer(input.structural[channel], 0, 1, 'structural mask bit'); integer(input.lesion[channel], 0, 1, 'lesion availability bit');
        structural[channel] = input.structural[channel]; lesion[channel] = input.lesion[channel];
        values[channel] = input.format === 'fp16' ? decodeFloat16(input.values[channel]) : input.values[channel];
      }
      if (!Number.isFinite(values[channel])) throw new RangeError('Nonfinite bridge input, including masked lanes');
      if (structural[channel] && lesion[channel]) eligible++;
    }
    const cost = eligible === 0 ? 0 : c.baseAtpKj + eligible * c.perActiveValueAtpKj;
    if (!Number.isFinite(cost) || (eligible > 0 && cost <= 0)) throw new RangeError('Bridge cost overflows or underflows');
    if (ledger.value(POOL.ATP) < cost) throw new Error('Insufficient ATP for complete bridge transmission');

    let clipped = 0;
    for (let row = 0; row < c.rows; row++) {
      const start = row * c.columns, stop = start + c.columns;
      let n = 0, sum = 0, correction = 0;
      for (let channel = start; channel < stop; channel++) {
        if (!structural[channel] || !lesion[channel]) { values[channel] = 0; continue; }
        activeIndices[n++] = channel;
        const x = values[channel], next = sum + x;
        correction += Math.abs(sum) >= Math.abs(x) ? (sum - next) + x : (x - next) + sum;
        sum = next;
      }
      if (n === 0) continue;
      const mean = (sum + correction) / n;
      let squared = 0, squaredCorrection = 0;
      for (let i = 0; i < n; i++) {
        const delta = values[activeIndices[i]] - mean, term = delta * delta, next = squared + term;
        squaredCorrection += Math.abs(squared) >= term ? (squared - next) + term : (term - next) + squared;
        squared = next;
      }
      const variance = (squared + squaredCorrection) / n, denominator = Math.sqrt(variance + c.epsilon);
      if (!Number.isFinite(mean) || !Number.isFinite(variance) || variance < 0 || !Number.isFinite(denominator) || denominator <= 0) throw new RangeError('Invalid LayerNorm intermediate');
      for (let i = 0; i < n; i++) {
        const channel = activeIndices[i], normalized = (values[channel] - mean) / denominator;
        if (!Number.isFinite(normalized)) throw new RangeError('Nonfinite normalized bridge output');
        if (Math.abs(normalized) > c.clip) clipped++;
        values[channel] = Math.max(-c.clip, Math.min(c.clip, normalized));
      }
      if (control === 'shuffle') {
        for (let i = n - 1; i > 0; i--) {
          const a = activeIndices[i], b = activeIndices[this.shuffleWord(key, a, i + 1)], value = values[a];
          values[a] = values[b]; values[b] = value;
        }
      }
    }
    let maxError = 0;
    for (let channel = 0; channel < count; channel++) {
      if (!structural[channel] || !lesion[channel]) continue;
      const scaled = values[channel] / c.scale, lower = Math.floor(scaled), fraction = scaled - lower;
      const threshold = Math.floor(fraction * 0x100000000);
      const word = randomUint32(key.seed, ENTITY_INT, key.entity, key.organ, key.tick, key.streamId * 2, channel);
      codes[channel] = lower + (word < threshold ? 1 : 0);
      maxError = Math.max(maxError, Math.abs(codes[channel] * c.scale - values[channel]));
    }
    // Matched-cost coupling lesion occurs AFTER identical transform and keyed quantization.
    if (control === 'lesion') lesion.fill(0);
    values.fill(0);
    const blocks = Math.ceil(count / 32), tiles = new Uint16Array(blocks), delays = new Uint16Array(blocks);
    const packed = new PackedSynapses({ format: c.format, weights: values, tiles, delays, structural, lesion });
    const bytes = new Uint8Array(packed.buffer), data = new DataView(packed.buffer), scaleBits = encodeFloat16(c.scale);
    for (let block = 0; block < blocks; block++) {
      const base = block * packed.bytesPerBlock;
      data.setUint16(base + packed.weightBytes, scaleBits, true);
      for (let lane = 0; lane < 32 && block * 32 + lane < count; lane++) {
        const q = codes[block * 32 + lane];
        if (c.format === 'int8') data.setInt8(base + lane, q);
        else if (c.format === 'int4') bytes[base + (lane >>> 1)] |= (q & 15) << ((lane & 1) * 4);
        else bytes[base + Math.floor(lane / 5)] += q * POW3[lane % 5];
      }
    }
    packed.validate();
    const frame: Readonly<BridgeFrame> = Object.freeze({ version: BRIDGE_VERSION, unit: '1', rows: c.rows, columns: c.columns,
      control, key: Object.freeze({ ...key }), packed, eligibleInputValues: eligible, clippedValues: clipped, chargedAtpKj: cost,
      maxQuantizationError: maxError, retainedOutputBytes: packed.receipt().allocatedBytes,
      temporaryArrayBytes: values.byteLength + structural.byteLength + lesion.byteLength + codes.byteLength + activeIndices.byteLength + tiles.byteLength + delays.byteLength });

    // Commit only after all transform/codec validation and allocation have succeeded.
    // Validator methods are assumed read-only; this is a cooperative numerical API.
    const atp = ledger.pools[POOL.ATP], atpComp = ledger.compensation[POOL.ATP];
    const heat = ledger.pools[POOL.HEAT], heatComp = ledger.compensation[POOL.HEAT], heatHistory = ledger.state[5];
    try {
      if (ledger.transfer(POOL.ATP, POOL.HEAT, cost) !== cost) throw new Error('Partial bridge funding rejected');
      ledger.assertValid();
    } catch (error) {
      ledger.pools[POOL.ATP] = atp; ledger.compensation[POOL.ATP] = atpComp;
      ledger.pools[POOL.HEAT] = heat; ledger.compensation[POOL.HEAT] = heatComp; ledger.state[5] = heatHistory;
      throw error;
    }
    this.#current = frame;
    return frame;
  }
}
