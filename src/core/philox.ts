import { cosDet, logDet } from './math.ts';

/** Philox4x32-10, independently implemented from the published Salmon et al. algorithm. */
export const RNG_VERSION = 1;
export const WORLD_EXOG = 0;
export const ENTITY_INT = 1;
export const DOMAIN = Object.freeze({
  ENVIRONMENT: WORLD_EXOG,
  ENTITY: ENTITY_INT,
});
const M0 = 0xd2511f53;
const M1 = 0xcd9e8d57;
const W0 = 0x9e3779b9;
const W1 = 0xbb67ae85;

/** Exact high half of a 32-bit unsigned product using 16-bit limbs (no BigInt). */
export function multiplyHigh(a: number, b: number): number {
  const a0 = a & 0xffff;
  const a1 = a >>> 16;
  const b0 = b & 0xffff;
  const b1 = b >>> 16;
  const carry = Math.floor((a0 * b1 + a1 * b0 + Math.floor(a0 * b0 / 65536)) / 65536);
  return (a1 * b1 + carry) >>> 0;
}

function word(c0: number, c1: number, c2: number, c3: number, k0: number, k1: number, lane: number): number {
  for (let round = 0; round < 10; round++) {
    const h0 = multiplyHigh(M0, c0);
    const h1 = multiplyHigh(M1, c2);
    const l0 = Math.imul(M0, c0) >>> 0;
    const l1 = Math.imul(M1, c2) >>> 0;
    c0 = (h1 ^ c1 ^ k0) >>> 0;
    c1 = l1;
    c2 = (h0 ^ c3 ^ k1) >>> 0;
    c3 = l0;
    k0 = (k0 + W0) >>> 0;
    k1 = (k1 + W1) >>> 0;
  }
  return lane === 0 ? c0 : lane === 1 ? c1 : lane === 2 ? c2 : c3;
}

function u32(value: number): boolean { return Number.isInteger(value) && value >= 0 && value <= 0xffffffff; }

/** Low-level reference API, writes all four lanes into caller-owned memory. */
export function philox4x32(c0: number, c1: number, c2: number, c3: number, k0: number, k1: number, output: Uint32Array): void {
  if (!u32(c0) || !u32(c1) || !u32(c2) || !u32(c3) || !u32(k0) || !u32(k1) || output.length < 4) {
    throw new RangeError('Philox words must be uint32 and output must contain four lanes');
  }
  for (let lane = 0; lane < 4; lane++) output[lane] = word(c0, c1, c2, c3, k0, k1, lane);
}

/**
 * Version 1 address packing is injective over its declared domain:
 * key = [seed:u32, version:u8 | domain:u8 | organ:u16],
 * counter = [tick:u32, entity:u32, purpose:u32, drawIndex:u32].
 * World draws require entity=organ=0. Deleting entities cannot advance world or sibling draws.
 * Output words may coincide by chance; collision-free ADDRESS packing is not unique random output.
 */
export function randomUint32(seed: number, domain: number, entity: number, organ: number,
  tick: number, purpose: number, drawIndex: number): number {
  if (!u32(seed) || !u32(entity) || !u32(tick) || !u32(purpose) || !u32(drawIndex) ||
      !Number.isInteger(domain) || domain < 0 || domain > 255 ||
      !Number.isInteger(organ) || organ < 0 || organ > 65535) throw new RangeError('Random address outside version-1 bounds');
  if (domain === WORLD_EXOG && (entity !== 0 || organ !== 0)) throw new RangeError('World random address must not include an entity or organ');
  return word(tick, entity, purpose, drawIndex, seed, (RNG_VERSION * 0x1000000 + domain * 65536 + organ) >>> 0, 0);
}

export function randomUnit(seed: number, domain: number, entity: number, organ: number,
  tick: number, purpose: number, drawIndex: number): number {
  return randomUint32(seed, domain, entity, organ, tick, purpose, drawIndex) / 4294967296;
}

/**
 * Addressed deterministic Philox stream helper using deterministic Box-Muller (`logDet`/`cosDet`).
 * Automatically enforces `entity = 0, organ = 0` when `domain === WORLD_EXOG`.
 */
export class RandomStream {
  readonly seed: number;
  readonly domain: number;
  readonly entity: number;
  readonly organ: number;
  readonly purpose: number;
  private drawIndex = 0;

  constructor(seed: number, domain: number = ENTITY_INT, purpose = 0, entity = 1, organ = 1) {
    this.seed = seed >>> 0;
    this.domain = domain;
    this.purpose = purpose >>> 0;
    this.entity = domain === WORLD_EXOG ? 0 : (entity >>> 0);
    this.organ = domain === WORLD_EXOG ? 0 : (organ & 0xffff);
  }

  uniform(tick = 0): number {
    const u = randomUnit(this.seed, this.domain, this.entity, this.organ, tick >>> 0, this.purpose, this.drawIndex);
    this.drawIndex = (this.drawIndex + 1) >>> 0;
    return u;
  }

  gaussian(tick = 0): number {
    const u1 = Math.max(1e-12, this.uniform(tick));
    const u2 = this.uniform(tick);
    return Math.sqrt(-2.0 * logDet(u1)) * cosDet(6.283185307179586 * u2);
  }
}
