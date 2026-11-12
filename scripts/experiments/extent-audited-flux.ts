import { FundedAtpFluxMetabolism } from './funded-atp-flux.ts';

/** Same declared continuous donor/ATP model, stronger numerical admissibility.
 * Every irreversible reaction extent and directed ledger transfer must remain
 * nonnegative under the common Richardson limiter. Accepted extrapolated stocks
 * are reconstructed from those extents, not accepted from endpoint cancellation.
 * The complete donor-limited fine map is retained when reconstruction is unsafe.
 * Death conversion is separately accounted. This is experimental, not qualified.
 */
export class ExtentAuditedFluxMetabolism extends FundedAtpFluxMetabolism {
  protected override get auditFluxExtents(): boolean { return true; }
}
