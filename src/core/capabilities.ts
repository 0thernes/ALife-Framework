export interface BackendCapabilities {
  webAssembly: boolean; crossOriginIsolated: boolean; sharedArrayBufferAvailable: boolean;
  sharedTransportEligible: boolean; selectedTransport: 'unselected' | 'shared-seqlock' | 'double-buffer-transfer';
  webGpu: 'supported' | 'unavailable' | 'probe-failed'; shaderF16: boolean;
  note: string;
}
interface GpuProbe { requestAdapter(): Promise<{ features: { has(name: string): boolean } } | null> }
export interface CapabilityEnvironment {
  webAssembly: boolean; crossOriginIsolated: boolean; sharedArrayBufferAvailable: boolean; gpu?: GpuProbe;
}

/** Availability probe, never a claim that a GPU simulation backend was qualified.
 * https://www.w3.org/TR/webgpu/#dom-gpu-requestadapter
 */
export async function probeCapabilities(environment: CapabilityEnvironment, timeoutMs = 1500): Promise<BackendCapabilities> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 10000) throw new RangeError('Invalid capability probe timeout');
  const result: BackendCapabilities = {
    webAssembly: environment.webAssembly === true,
    crossOriginIsolated: environment.crossOriginIsolated === true,
    sharedArrayBufferAvailable: environment.sharedArrayBufferAvailable === true,
    sharedTransportEligible: environment.crossOriginIsolated === true && environment.sharedArrayBufferAvailable === true,
    selectedTransport: 'unselected', webGpu: 'unavailable', shaderF16: false,
    note: 'Adapter features describe availability, not implemented numerical backends. The worker reports the selected transport after initialization.',
  };
  if (!environment.gpu) return result;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const adapter = await Promise.race([
      environment.gpu.requestAdapter(),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Adapter probe timed out')), timeoutMs); }),
    ]);
    if (adapter) { result.webGpu = 'supported'; result.shaderF16 = adapter.features.has('shader-f16'); }
  } catch { result.webGpu = 'probe-failed'; }
  finally { if (timeout !== undefined) clearTimeout(timeout); }
  return result;
}

export function probeBrowserCapabilities(): Promise<BackendCapabilities> {
  const browserNavigator = typeof navigator === 'undefined' ? undefined : navigator as Navigator & { gpu?: GpuProbe };
  return probeCapabilities({ webAssembly: typeof WebAssembly === 'object',
    crossOriginIsolated: globalThis.crossOriginIsolated === true,
    sharedArrayBufferAvailable: typeof SharedArrayBuffer !== 'undefined', gpu: browserNavigator?.gpu });
}
