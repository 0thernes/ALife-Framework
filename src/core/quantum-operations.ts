/** Optional bounded state-vector mathematics, independent of the creature runtime.
 * Computational basis uses least-significant-bit qubit numbering. Interleaved
 * complex amplitudes use [real0, imag0, real1, imag1, ...]. */
export type QuantumGate = 'H' | 'X' | 'Y' | 'Z';
export const QUANTUM_NORM_TOLERANCE = 1e-10;

function dimension(state: Float64Array, complex: boolean): number {
  if (!(state instanceof Float64Array)) throw new TypeError('A Float64 register is required');
  const width = complex ? 2 : 1;
  if (state.length % width !== 0) throw new RangeError('Register must represent 0–10 qubits');
  const count = state.length / width;
  if (!Number.isInteger(count) || count < 1 || count > 1024 || (count & (count - 1)) !== 0) {
    throw new RangeError('Register must represent 0–10 qubits');
  }
  return 31 - Math.clz32(count);
}
function qubitIndex(index: number, q: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= q) throw new RangeError('Qubit index outside register');
}
function gateName(gate: QuantumGate): void {
  if (gate !== 'H' && gate !== 'X' && gate !== 'Y' && gate !== 'Z') throw new Error('Unsupported quantum gate');
}
export function validateQuantumState(state: Float64Array): number {
  const q = dimension(state, true);
  let sum = 0, compensation = 0;
  for (const amplitude of state) {
    if (!Number.isFinite(amplitude)) throw new Error('Nonfinite quantum amplitude');
    const term = amplitude * amplitude - compensation, next = sum + term;
    compensation = (next - sum) - term; sum = next;
  }
  if (!Number.isFinite(sum) || Math.abs(sum - 1) > QUANTUM_NORM_TOLERANCE) throw new Error('Quantum state is not normalized');
  return q;
}
export function createClassicalControl(q: number): Float64Array {
  if (!Number.isInteger(q) || q < 0 || q > 10) throw new RangeError('Q must be an integer in [0, 10]');
  const state = new Float64Array(1 << q); state[0] = 1; return state;
}
export function validateClassicalControl(state: Float64Array): number {
  const q = dimension(state, false);
  let sum = 0, compensation = 0;
  for (const probability of state) {
    if (!Number.isFinite(probability) || probability < 0) throw new Error('Invalid classical probability');
    const term = probability - compensation, next = sum + term;
    compensation = (next - sum) - term; sum = next;
  }
  if (!Number.isFinite(sum) || Math.abs(sum - 1) > QUANTUM_NORM_TOLERANCE) throw new Error('Classical control is not normalized');
  return q;
}

/** In-place gate with no hidden state. Caller owns the bounded allocation. */
export function quantumGate(state: Float64Array, target: number, gate: QuantumGate): void {
  const q = validateQuantumState(state); qubitIndex(target, q); gateName(gate);
  const stride = 1 << target, count = state.length / 2;
  for (let base = 0; base < count; base += 2 * stride) for (let lane = 0; lane < stride; lane++) {
    const a = 2 * (base + lane), b = 2 * (base + lane + stride);
    const ar = state[a], ai = state[a + 1], br = state[b], bi = state[b + 1];
    if (gate === 'H') {
      state[a] = (ar + br) * Math.SQRT1_2; state[a + 1] = (ai + bi) * Math.SQRT1_2;
      state[b] = (ar - br) * Math.SQRT1_2; state[b + 1] = (ai - bi) * Math.SQRT1_2;
    } else if (gate === 'X') { state[a] = br; state[a + 1] = bi; state[b] = ar; state[b + 1] = ai; }
    else if (gate === 'Y') { state[a] = bi; state[a + 1] = -br; state[b] = -ai; state[b + 1] = ar; }
    else { state[b] = -br; state[b + 1] = -bi; }
  }
}

/** Same basis/gate addresses; discard coherence after every gate. H is the
 * corresponding doubly stochastic mixing, X/Y permutations, Z an identity. */
export function classicalGate(state: Float64Array, target: number, gate: QuantumGate): void {
  const q = validateClassicalControl(state); qubitIndex(target, q); gateName(gate);
  const stride = 1 << target;
  for (let base = 0; base < state.length; base += 2 * stride) for (let lane = 0; lane < stride; lane++) {
    const a = base + lane, b = a + stride, old = state[a];
    if (gate === 'H') state[a] = state[b] = (old + state[b]) * 0.5;
    else if (gate !== 'Z') { state[a] = state[b]; state[b] = old; }
  }
}

export function controlledX(state: Float64Array, control: number, target: number, classical = false): void {
  if (typeof classical !== 'boolean') throw new TypeError('Classical flag must be boolean');
  const q = classical ? validateClassicalControl(state) : validateQuantumState(state);
  qubitIndex(control, q); qubitIndex(target, q);
  if (control === target) throw new Error('Control and target must be distinct');
  const c = 1 << control, t = 1 << target, width = classical ? 1 : 2, count = state.length / width;
  for (let basis = 0; basis < count; basis++) if ((basis & c) !== 0 && (basis & t) === 0) {
    const a = basis * width, b = (basis + t) * width;
    for (let component = 0; component < width; component++) {
      const old = state[a + component]; state[a + component] = state[b + component]; state[b + component] = old;
    }
  }
}

export function quantumProbabilities(state: Float64Array, output: Float64Array): void {
  validateQuantumState(state);
  if (!(output instanceof Float64Array) || output.length !== state.length / 2 || output.buffer === state.buffer) throw new Error('A distinct probability output buffer is required');
  for (let basis = 0; basis < output.length; basis++) {
    const re = state[2 * basis], im = state[2 * basis + 1];
    output[basis] = re * re + im * im;
  }
}

/** Explicit uniform draw allows the caller to supply its addressed Philox value.
 * No ambient randomness and no claim of quantum hardware or advantage. */
export function measureQubit(state: Float64Array, target: number, uniform: number, classical = false): 0 | 1 {
  if (typeof classical !== 'boolean') throw new TypeError('Classical flag must be boolean');
  const q = classical ? validateClassicalControl(state) : validateQuantumState(state);
  qubitIndex(target, q);
  if (!Number.isFinite(uniform) || uniform < 0 || uniform >= 1) throw new RangeError('Uniform draw must be in [0, 1)');
  const stride = 1 << target, width = classical ? 1 : 2, count = state.length / width;
  let zero = 0, one = 0;
  for (let basis = 0; basis < count; basis++) {
    const i = basis * width, probability = classical ? state[i] : state[i] * state[i] + state[i + 1] * state[i + 1];
    if (basis & stride) one += probability; else zero += probability;
  }
  const outcome = uniform < one / (zero + one) ? 1 : 0;
  const mass = outcome === 1 ? one : zero;
  if (!(mass > 0)) throw new Error('Cannot collapse onto a zero-probability outcome');
  const normalization = classical ? mass : Math.sqrt(mass);
  for (let basis = 0; basis < count; basis++) {
    const selected = Number((basis & stride) !== 0) === outcome;
    for (let component = 0; component < width; component++) {
      const i = basis * width + component; state[i] = selected ? state[i] / normalization : 0;
    }
  }
  return outcome;
}
