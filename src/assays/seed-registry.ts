/** Node-only held-out assay runner infrastructure. Do not import from creature code. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { validateSeed } from '../core/seeds.ts';
import type { Alternative } from './statistics.ts';

export type AttemptOutcome = 'pass' | 'fail' | 'inconclusive';
export interface AttemptDeclaration {
  preregistrationHash: string;
  sourceHash: string;
  configHash: string;
  contrast: { id: string; metric: string; units: string; alternative: Alternative };
}
export interface HeadReceipt { registryId: string; sequence: number; hash: string }
export interface BlockReceipt { id: string; label: string; count: number; status: 'reserved' | 'in-progress' | 'accepted' | 'retired' }
export interface AttemptSummary {
  id: string; blockId: string; outcome: 'in-progress' | AttemptOutcome;
  declaration: AttemptDeclaration; evidenceHash: string | null; reason: string | null;
}
export interface RegistryOptions {
  /** Recover only a writer PID proven dead on this host. Unknown/live hosts fail closed. */
  recoverDeadWriter?: boolean;
  /** Independently retained prefix receipt; detects rollback or rewriting through this point. */
  expectedAnchor?: HeadReceipt;
}

type Manifest = { schema: 1; registryId: string; createdAt: string };
type LockRecord = { schema: 1; pid: number; host: string; token: string; createdAt: string };
type Block = BlockReceipt & { start: number; attemptId: string | null };
type EventBody = { schema: 1; sequence: number; previousHash: string; timestamp: string; type: 'reserve' | 'begin' | 'finalize' | 'interrupt'; payload: Record<string, unknown> };
type EventRecord = EventBody & { hash: string };
type State = { nextSeed: number; blocks: Map<string, Block>; attempts: Map<string, AttemptSummary> };
type Loaded = { state: State; head: HeadReceipt; hashes: string[] };
const HASH = /^[0-9a-f]{64}$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class RegistryLockedError extends Error { constructor(message: string) { super(message); this.name = 'RegistryLockedError'; } }
export class RegistryIntegrityError extends Error { constructor(message: string) { super(message); this.name = 'RegistryIntegrityError'; } }

function canonical(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`;
  throw new TypeError('Registry data must be finite JSON.');
}
function digest(value: unknown): string { return createHash('sha256').update(canonical(value)).digest('hex'); }
function textField(value: unknown, label: string, max = 512): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new TypeError(`${label} must be a nonempty string of at most ${max} characters.`);
}
function hashField(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !HASH.test(value)) throw new TypeError('A lowercase SHA-256 digest is required.');
}
function idField(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !ID.test(value)) throw new TypeError('Invalid registry identifier.');
}
function declarationChecked(value: unknown): AttemptDeclaration {
  if (!value || typeof value !== 'object') throw new TypeError('An attempt declaration is required.');
  const d = value as AttemptDeclaration;
  hashField(d.preregistrationHash); hashField(d.sourceHash); hashField(d.configHash);
  if (!d.contrast || typeof d.contrast !== 'object') throw new TypeError('Declare exactly one primary contrast.');
  textField(d.contrast.id, 'Contrast ID', 128); textField(d.contrast.metric, 'Metric', 512); textField(d.contrast.units, 'Units', 128);
  if (!['less', 'greater', 'two-sided'].includes(d.contrast.alternative)) throw new TypeError('Invalid contrast direction.');
  // Copy only the declared schema; callers cannot mutate stored preregistration.
  return { preregistrationHash: d.preregistrationHash, sourceHash: d.sourceHash, configHash: d.configHash,
    contrast: { id: d.contrast.id, metric: d.contrast.metric, units: d.contrast.units, alternative: d.contrast.alternative } };
}
function readRegularJSON(file: string): unknown {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new RegistryIntegrityError(`Not a regular registry file: ${path.basename(file)}`);
  if (stat.size > 1024 * 1024) throw new RegistryIntegrityError('Registry event exceeds the 1 MiB bound.');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new RegistryIntegrityError(`Malformed registry JSON: ${path.basename(file)}`); }
}
function codeOf(error: unknown): string | undefined { return (error as NodeJS.ErrnoException)?.code; }
function validateReceipt(receipt: HeadReceipt): void {
  idField(receipt.registryId); hashField(receipt.hash);
  if (!Number.isSafeInteger(receipt.sequence) || receipt.sequence < 0) throw new TypeError('Invalid receipt sequence.');
}
function applyEvent(state: State, event: EventBody): void {
  const p = event.payload;
  if (!p || typeof p !== 'object' || Array.isArray(p)) throw new RegistryIntegrityError('Invalid event payload.');
  if (event.type === 'reserve') {
    idField(p.blockId); textField(p.label, 'Block label', 256);
    if (!Number.isInteger(p.count) || (p.count as number) < 1 || (p.count as number) > 120) throw new RegistryIntegrityError('Block size must be 1–120.');
    if (p.start !== state.nextSeed) throw new RegistryIntegrityError('Noncontiguous or overlapping seed reservation.');
    const start = validateSeed(p.start as number, 'test');
    const count = p.count as number; validateSeed(start + count - 1, 'test');
    if (state.blocks.has(p.blockId)) throw new RegistryIntegrityError('Duplicate block ID.');
    state.blocks.set(p.blockId, { id: p.blockId, label: p.label, start, count, status: 'reserved', attemptId: null });
    state.nextSeed = start + count;
  } else if (event.type === 'begin') {
    idField(p.blockId); idField(p.attemptId);
    const block = state.blocks.get(p.blockId);
    if (!block || block.status !== 'reserved' || state.attempts.has(p.attemptId)) throw new RegistryIntegrityError('Block cannot begin another attempt.');
    const declaration = declarationChecked(p.declaration);
    state.attempts.set(p.attemptId, { id: p.attemptId, blockId: p.blockId, declaration, outcome: 'in-progress', evidenceHash: null, reason: null });
    block.status = 'in-progress'; block.attemptId = p.attemptId;
  } else if (event.type === 'finalize' || event.type === 'interrupt') {
    idField(p.attemptId);
    const attempt = state.attempts.get(p.attemptId);
    if (!attempt || attempt.outcome !== 'in-progress') throw new RegistryIntegrityError('Attempt cannot be finalized again.');
    textField(p.reason, 'Outcome reason', 2048);
    const outcome = event.type === 'interrupt' ? 'inconclusive' : p.outcome;
    if (!['pass', 'fail', 'inconclusive'].includes(outcome as string)) throw new RegistryIntegrityError('Invalid outcome.');
    if (event.type === 'finalize') hashField(p.evidenceHash);
    attempt.outcome = outcome as AttemptOutcome;
    attempt.evidenceHash = event.type === 'finalize' ? p.evidenceHash as string : null;
    attempt.reason = p.reason;
    state.blocks.get(attempt.blockId)!.status = outcome === 'pass' ? 'accepted' : 'retired';
  } else throw new RegistryIntegrityError('Unknown event type.');
}

/**
 * Exclusive, append-only held-out runner registry. Allocating and synchronous.
 * Only beginAttempt exposes seed values, after its durable event is committed.
 * It is not a security boundary against an administrator reading runner files.
 */
export class SeedRegistry {
  readonly directory: string;
  readonly registryId: string;
  #manifest: Manifest;
  #token: string;
  #closed = false;
  #poisoned = false;
  #directorySync = true;
  #state: State;
  #head: HeadReceipt;

  constructor(directory: string, options: RegistryOptions = {}) {
    this.directory = path.resolve(directory);
    fs.mkdirSync(this.directory, { recursive: true });
    const stat = fs.lstatSync(this.directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new RegistryIntegrityError('Registry root must be a real directory.');
    this.#token = randomUUID();
    this.#acquire(options.recoverDeadWriter === true);
    try {
      const manifestPath = this.#file('manifest.json');
      if (!fs.existsSync(manifestPath)) {
        if (options.expectedAnchor || fs.existsSync(this.#file('head.json')) || fs.existsSync(this.#file('events'))) {
          throw new RegistryIntegrityError('Missing manifest in an existing or anchored registry.');
        }
        this.#manifest = { schema: 1, registryId: randomUUID(), createdAt: new Date().toISOString() };
        this.#atomicWrite(manifestPath, this.#manifest);
        fs.mkdirSync(this.#file('events'));
        this.#syncDirectory(this.directory);
        this.#atomicWrite(this.#file('head.json'), { registryId: this.#manifest.registryId, sequence: 0, hash: digest(this.#manifest) });
      } else {
        const manifest = readRegularJSON(manifestPath) as Manifest;
        if (manifest?.schema !== 1) throw new RegistryIntegrityError('Unknown registry schema.');
        idField(manifest.registryId); textField(manifest.createdAt, 'Creation timestamp');
        this.#manifest = manifest;
      }
      this.registryId = this.#manifest.registryId;
      const loaded = this.#load(options.expectedAnchor);
      this.#state = loaded.state; this.#head = loaded.head;
      // A fully renamed event may precede an interrupted head replacement. Adopt
      // the valid suffix conservatively, so a consumed seed can never be reused.
      this.#atomicWrite(this.#file('head.json'), this.#head);
      for (const attempt of [...this.#state.attempts.values()]) if (attempt.outcome === 'in-progress') {
        this.#append('interrupt', { attemptId: attempt.id, reason: 'Unfinished attempt found on runner restart; seed block permanently retired.' });
      }
    } catch (error) {
      this.#releaseWriter();
      throw error;
    }
  }

  #file(name: string): string { return path.join(this.directory, name); }
  #syncDirectory(directory: string): void {
    let fd: number | undefined;
    try { fd = fs.openSync(directory, 'r'); fs.fsyncSync(fd); }
    catch (error) {
      if (['EPERM', 'EACCES', 'EINVAL', 'ENOTSUP', 'EISDIR'].includes(codeOf(error) ?? '')) this.#directorySync = false;
      else throw error;
    } finally { if (fd !== undefined) fs.closeSync(fd); }
  }
  #atomicWrite(destination: string, value: unknown): void {
    const temp = path.join(path.dirname(destination), `.tmp-${randomUUID()}`);
    let fd: number | undefined;
    try {
      fd = fs.openSync(temp, 'wx', 0o600);
      fs.writeFileSync(fd, `${canonical(value)}\n`, 'utf8'); fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
      fs.renameSync(temp, destination); this.#syncDirectory(path.dirname(destination));
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
      // The unique temporary file cannot name another writer's data.
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
  }
  #writeLock(file: string, record: LockRecord): void {
    const fd = fs.openSync(file, 'wx', 0o600);
    try { fs.writeFileSync(fd, `${canonical(record)}\n`, 'utf8'); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    this.#syncDirectory(this.directory);
  }
  #readLock(file: string): LockRecord {
    const record = readRegularJSON(file) as LockRecord;
    if (record?.schema !== 1 || !Number.isInteger(record.pid) || record.pid <= 0 || typeof record.host !== 'string' || !ID.test(record.token)) {
      throw new RegistryLockedError('Malformed writer lock; explicit operator recovery required.');
    }
    return record;
  }
  #acquire(recover: boolean): void {
    const gate = this.#file('.acquire.lock');
    const writer = this.#file('.writer.lock');
    const owner: LockRecord = { schema: 1, pid: process.pid, host: hostname(), token: this.#token, createdAt: new Date().toISOString() };
    try { this.#writeLock(gate, owner); }
    catch (error) {
      if (codeOf(error) === 'EEXIST') throw new RegistryLockedError('Registry acquisition gate is occupied; retry later. A crashed acquisition gate needs explicit operator recovery.');
      throw error;
    }
    try {
      if (fs.existsSync(writer)) {
        const previous = this.#readLock(writer);
        if (!recover || previous.host !== hostname()) throw new RegistryLockedError('Registry already has a writer.');
        let dead = false;
        try { process.kill(previous.pid, 0); }
        catch (error) { if (codeOf(error) === 'ESRCH') dead = true; }
        if (!dead) throw new RegistryLockedError('Writer PID is live or cannot be proven dead.');
        // All legitimate acquisition/recovery takes the same short-lived gate.
        fs.renameSync(writer, this.#file(`dead-writer-${randomUUID()}.json`));
        this.#syncDirectory(this.directory);
      }
      this.#writeLock(writer, owner);
    } finally {
      const gateOwner = this.#readLock(gate);
      if (gateOwner.token !== this.#token) throw new RegistryIntegrityError('Acquisition gate owner changed.');
      fs.unlinkSync(gate); this.#syncDirectory(this.directory);
    }
  }
  #releaseWriter(): void {
    const file = this.#file('.writer.lock');
    if (fs.existsSync(file)) {
      if (this.#readLock(file).token !== this.#token) throw new RegistryIntegrityError('Writer lock ownership changed.');
      fs.unlinkSync(file); this.#syncDirectory(this.directory);
    }
    this.#closed = true;
  }
  #assertOpen(): void {
    if (this.#closed) throw new Error('Registry is closed.');
    if (this.#poisoned) throw new RegistryIntegrityError('A write was interrupted; close and reopen the registry before continuing.');
    if (this.#readLock(this.#file('.writer.lock')).token !== this.#token) throw new RegistryIntegrityError('Writer lock ownership changed.');
  }
  #load(expected?: HeadReceipt): Loaded {
    if (digest(readRegularJSON(this.#file('manifest.json'))) !== digest(this.#manifest)) {
      throw new RegistryIntegrityError('Registry manifest changed.');
    }
    const eventsDirectory = this.#file('events');
    const stat = fs.lstatSync(eventsDirectory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new RegistryIntegrityError('Invalid event directory.');
    const filenames = fs.readdirSync(eventsDirectory).filter(name => !name.startsWith('.tmp-')).sort();
    const rootHash = digest(this.#manifest);
    const hashes = [rootHash];
    const state: State = { nextSeed: 5000, blocks: new Map(), attempts: new Map() };
    for (let i = 0; i < filenames.length; i++) {
      const expectedName = `${String(i + 1).padStart(12, '0')}.json`;
      if (filenames[i] !== expectedName) throw new RegistryIntegrityError('Journal sequence gap, deletion or unexpected file.');
      const event = readRegularJSON(path.join(eventsDirectory, filenames[i])) as EventRecord;
      if (!event || typeof event !== 'object') throw new RegistryIntegrityError('Malformed event.');
      const { hash, ...body } = event;
      hashField(hash);
      if (body.schema !== 1 || body.sequence !== i + 1 || body.previousHash !== hashes[i] || digest(body) !== hash) {
        throw new RegistryIntegrityError('Journal hash chain failed.');
      }
      textField(body.timestamp, 'Event timestamp');
      try { applyEvent(state, body); }
      catch (error) { throw new RegistryIntegrityError(`Invalid journal transition: ${error instanceof Error ? error.message : String(error)}`); }
      hashes.push(hash);
    }
    const diskHead = readRegularJSON(this.#file('head.json')) as HeadReceipt;
    validateReceipt(diskHead);
    if (diskHead.registryId !== this.#manifest.registryId || diskHead.sequence >= hashes.length || hashes[diskHead.sequence] !== diskHead.hash) {
      throw new RegistryIntegrityError('Committed head is missing, truncated or altered.');
    }
    if (expected) {
      validateReceipt(expected);
      if (expected.registryId !== this.#manifest.registryId || expected.sequence >= hashes.length || hashes[expected.sequence] !== expected.hash) {
        throw new RegistryIntegrityError('Trusted receipt does not match: rollback or rewriting detected.');
      }
    }
    return { state, hashes, head: { registryId: this.#manifest.registryId, sequence: filenames.length, hash: hashes[hashes.length - 1] } };
  }
  #append(type: EventBody['type'], payload: Record<string, unknown>): void {
    this.#assertOpen(); this.verifyIntegrity();
    const body: EventBody = { schema: 1, sequence: this.#head.sequence + 1, previousHash: this.#head.hash,
      timestamp: new Date().toISOString(), type, payload };
    const hash = digest(body);
    const nextHead: HeadReceipt = { registryId: this.registryId, sequence: body.sequence, hash };
    try {
      this.#atomicWrite(this.#file(`events/${String(body.sequence).padStart(12, '0')}.json`), { ...body, hash });
      this.#atomicWrite(this.#file('head.json'), nextHead);
      applyEvent(this.#state, body); this.#head = nextHead;
    } catch (error) { this.#poisoned = true; throw error; }
  }

  /** Durability acknowledges hosts where directory fsync is unsupported. */
  get durability(): 'file-and-directory-fsync' | 'file-fsync-only' {
    return this.#directorySync ? 'file-and-directory-fsync' : 'file-fsync-only';
  }
  receipt(): HeadReceipt { this.#assertOpen(); return { ...this.#head }; }

  verifyIntegrity(expectedAnchor?: HeadReceipt): HeadReceipt {
    this.#assertOpen();
    const loaded = this.#load(expectedAnchor);
    if (loaded.head.sequence !== this.#head.sequence || loaded.head.hash !== this.#head.hash) {
      throw new RegistryIntegrityError('Journal changed outside the exclusive writer.');
    }
    return { ...loaded.head };
  }

  reserveBlock(count: number, label: string): BlockReceipt {
    this.#assertOpen(); textField(label, 'Block label', 256);
    if (!Number.isInteger(count) || count < 1 || count > 120) throw new RangeError('Reserve 1–120 seeds.');
    validateSeed(this.#state.nextSeed, 'test'); validateSeed(this.#state.nextSeed + count - 1, 'test');
    const id = randomUUID();
    this.#append('reserve', { blockId: id, label, count, start: this.#state.nextSeed });
    return { id, label, count, status: 'reserved' };
  }

  /** Runner-only: the durable begin record burns exclusivity BEFORE returning seeds. */
  beginAttempt(blockId: string, declaration: AttemptDeclaration): { attemptId: string; seeds: readonly number[]; receipt: HeadReceipt } {
    this.#assertOpen(); idField(blockId);
    const checked = declarationChecked(declaration);
    const block = this.#state.blocks.get(blockId);
    if (!block || block.status !== 'reserved') throw new Error('Seed block is unavailable or already consumed.');
    const attemptId = randomUUID();
    this.#append('begin', { attemptId, blockId, declaration: checked });
    return { attemptId, seeds: Object.freeze(Array.from({ length: block.count }, (_, i) => block.start + i)), receipt: this.receipt() };
  }

  finalizeAttempt(attemptId: string, outcome: AttemptOutcome, evidenceHash: string, reason: string): AttemptSummary {
    this.#assertOpen(); idField(attemptId); hashField(evidenceHash); textField(reason, 'Outcome reason', 2048);
    if (!['pass', 'fail', 'inconclusive'].includes(outcome)) throw new RangeError('Invalid attempt outcome.');
    const attempt = this.#state.attempts.get(attemptId);
    if (!attempt || attempt.outcome !== 'in-progress') throw new Error('Attempt is not in progress.');
    this.#append('finalize', { attemptId, outcome, evidenceHash, reason });
    return structuredClone(this.#state.attempts.get(attemptId)!);
  }

  /** Summary deliberately excludes seed values/ranges. It is not a creature API. */
  inspect(): { head: HeadReceipt; blocks: BlockReceipt[]; attempts: AttemptSummary[] } {
    this.#assertOpen();
    return { head: this.receipt(), blocks: [...this.#state.blocks.values()].map(({ id, label, count, status }) => ({ id, label, count, status })),
      attempts: structuredClone([...this.#state.attempts.values()]) };
  }

  /** Unfinished attempts remain consumed and are retired on the next open. */
  close(): void { if (!this.#closed) this.#releaseWriter(); }
}
