/** Reproducible dependency-free build of the default-shape bootstrap numerical kernel. */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const cargoBin = join(homedir(), '.cargo', 'bin');
if (existsSync(cargoBin) && !(process.env.PATH ?? '').includes(cargoBin)) {
  process.env.PATH = `${cargoBin}${delimiter}${process.env.PATH ?? ''}`;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const crate = join(root, 'kernels/wasm-core');
const output = join(root, 'public/wasm');
const artifact = join(crate, 'target/wasm32-unknown-unknown/release/alife_wasm_core.wasm');
const sourceFiles = ['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', '.cargo/config.toml', 'src/lib.rs', 'src/math.rs', 'src/state.rs'];
const rustc = execFileSync('rustc', ['--version', '--verbose'], { cwd: crate, encoding: 'utf8' }).trim();
if (!rustc.startsWith('rustc 1.94.1 ')) throw new Error('WASM build requires pinned rustc 1.94.1');
const cargo = execFileSync('cargo', ['--version'], { cwd: crate, encoding: 'utf8' }).trim();
execFileSync('cargo', ['build', '--release', '--locked', '--offline'], { cwd: crate, stdio: 'inherit' });
const first = await readFile(artifact);
const firstHash = createHash('sha256').update(first).digest('hex');
// Rebuild into a second target directory to check same-host reproducibility, rather than
// comparing Cargo's cache with itself. Both outputs use the exact pinned source/toolchain.
const secondTarget = await mkdtemp(join(crate, 'target/reproducibility-'));
execFileSync('cargo', ['build', '--release', '--locked', '--offline', '--target-dir', secondTarget], { cwd: crate, stdio: 'inherit' });
const second = await readFile(join(secondTarget, 'wasm32-unknown-unknown/release/alife_wasm_core.wasm'));
const secondHash = createHash('sha256').update(second).digest('hex');
if (firstHash !== secondHash) throw new Error('Independent target-directory WASM builds differ');
if (!WebAssembly.validate(first)) throw new Error('Compiled helper is not valid WebAssembly');
const module = new WebAssembly.Module(first);
if (WebAssembly.Module.imports(module).length !== 0) throw new Error('Stateless helper unexpectedly imports host capabilities');
const sysroot = execFileSync('rustc', ['--print', 'sysroot'], { cwd: crate, encoding: 'utf8' }).trim();
const host = /^host: (.+)$/m.exec(rustc)?.[1];
if (!host) throw new Error('Cannot determine pinned compiler host');
const objdump = join(sysroot, 'lib/rustlib', host, 'bin', `llvm-objdump${process.platform === 'win32' ? '.exe' : ''}`);
const disassembly = execFileSync(objdump, ['--disassemble', '--no-show-raw-insn', artifact], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const functions: { instructions: string[]; calls: number[] }[] = [];
for (const line of disassembly.split(/\r?\n/)) {
  const label = /^[0-9a-f]+ <([^>]*)>:$/.exec(line);
  if (label && label[1] !== 'CODE') { functions.push({ instructions: [], calls: [] }); continue; }
  const instruction = /^\s*[0-9a-f]+:\s+([a-z][\w.]*)(?:\s+(.*))?$/.exec(line);
  if (!instruction) continue;
  const fn = functions.at(-1);
  if (!fn) throw new Error('Unattributed decoded WASM instruction');
  const opcode = instruction[1];
  fn.instructions.push(opcode);
  if (opcode === 'call') {
    const target = Number(/^\d+/.exec(instruction[2] ?? '')?.[0]);
    if (!Number.isInteger(target)) throw new Error('Cannot parse decoded direct call target');
    fn.calls.push(target);
  }
  if (['call_indirect', 'call_ref', 'return_call', 'return_call_indirect', 'return_call_ref'].includes(opcode)) throw new Error('Unbounded or indirect call is outside the reviewed kernel structure');
}
if (functions.length === 0) throw new Error('LLVM disassembler produced no decoded functions');
const instructions = functions.flatMap(fn => fn.instructions);
const growth = instructions.filter(op => op === 'memory.grow' || op === 'table.grow');
const gcAllocations = instructions.filter(op => op.startsWith('array.new') || op.startsWith('struct.new'));
if (growth.length || gcAllocations.length) throw new Error('Compiled kernel contains dynamic memory growth or reference allocation instructions');
const depths = new Map<number, number>();
function depth(index: number, path: Set<number>): number {
  if (path.has(index)) throw new Error('Recursive kernel call graph is outside the fixed-stack contract');
  if (depths.has(index)) return depths.get(index)!;
  const fn = functions[index];
  if (!fn) throw new Error('Decoded call target is outside module functions');
  const next = new Set(path); next.add(index);
  const result = 1 + Math.max(0, ...fn.calls.map(target => depth(target, next)));
  depths.set(index, result); return result;
}
const maxDirectCallDepth = Math.max(...functions.map((_, i) => depth(i, new Set())));
// Parse only standard section framing and the memory limits, rather than looking for
// instruction-looking bytes inside arbitrary data/immediates. LLVM decodes code above.
let cursor = 8;
function uleb(): number {
  let value = 0, shift = 0;
  for (let i = 0; i < 5; i++) {
    if (cursor >= first.length) throw new Error('Truncated WASM section integer');
    const byte = first[cursor++];
    value += (byte & 127) * 2 ** shift;
    if ((byte & 128) === 0) return value;
    shift += 7;
  }
  throw new Error('Oversized WASM section integer');
}
let memoryLimits: { initialPages: number; maximumPages: number } | null = null;
while (cursor < first.length) {
  const section = first[cursor++];
  const length = uleb(), end = cursor + length;
  if (end > first.length) throw new Error('Malformed WASM section');
  if (section === 5) {
    if (uleb() !== 1 || uleb() !== 1) throw new Error('Expected exactly one bounded nonshared wasm32 memory');
    memoryLimits = { initialPages: uleb(), maximumPages: uleb() };
    if (cursor !== end) throw new Error('Unexpected memory-section fields');
  }
  cursor = end;
}
if (!memoryLimits || memoryLimits.initialPages !== 1 || memoryLimits.maximumPages !== 1) throw new Error('Kernel memory must be fixed at 64KiB');
const inspectionInstance = new WebAssembly.Instance(module);
const arenaPtr = (inspectionInstance.exports.alife_arena_ptr as () => number)() >>> 0;
const arenaLen = (inspectionInstance.exports.alife_arena_len as () => number)() >>> 0;
if (arenaPtr % 8 !== 0 || arenaPtr < 32768 || arenaPtr + arenaLen > 65536) throw new Error('Compiler arena overlaps reserved stack or exceeds fixed memory');
const disassemblyPath = join(root, 'artifacts/wasm/alife-core.disassembly.txt');
await mkdir(dirname(disassemblyPath), { recursive: true });
await writeFile(disassemblyPath, disassembly);
const sourceHashes: Record<string, string> = {};
for (const file of sourceFiles) sourceHashes[file] = createHash('sha256').update(await readFile(join(crate, file))).digest('hex');
await mkdir(output, { recursive: true });
await copyFile(artifact, join(output, 'alife-core.wasm'));
const receipt = {
  schemaVersion: 1, scope: 'Default-shape bootstrap simulation: Philox, scheduler, compensated ledger, metabolism and conserved-moiety chemistry; full v3 framework remains incomplete',
  rustc, cargo, target: 'wasm32-unknown-unknown', sourceHashes,
  wasmSha256: firstHash, wasmBytes: first.length, sameHostIndependentBuildsMatch: true,
  imports: WebAssembly.Module.imports(module), exports: WebAssembly.Module.exports(module),
  structuralAudit: {
    disassembler: execFileSync(objdump, ['--version'], { encoding: 'utf8' }).split(/\r?\n/)[0],
    decodedFunctions: functions.length, decodedInstructions: instructions.length,
    memoryGrowInstructions: 0, tableGrowInstructions: 0, wasmGcAllocationInstructions: 0,
    directCallGraphAcyclic: true, maxDirectCallDepth, indirectCalls: 0,
    memoryLimits, reservedStackBytes: 32768, arenaByteOffset: arenaPtr, arenaBytes: arenaLen,
    disassemblySha256: createHash('sha256').update(disassembly).digest('hex'),
    disassemblyArtifact: 'artifacts/wasm/alife-core.disassembly.txt',
    scope: 'No dynamic WASM heap in the decoded import-free kernel. This does not prove zero host JS allocations, or qualify unimplemented full-framework capacity.',
  },
  allocationStructure: 'no_std, no dependencies, no alloc crate, no allocator, fixed static arena and stack; fixed 64KiB module memory',
};
await writeFile(join(output, 'alife-core.build.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify({ artifact: 'public/wasm/alife-core.wasm', sha256: firstHash, bytes: first.length, sameHostIndependentBuildsMatch: true }, null, 2));
