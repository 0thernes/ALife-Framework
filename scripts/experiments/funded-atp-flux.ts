import { AdaptiveFluxMetabolism } from './adaptive-flux.ts';

/**
 * Experimental ATP boundary closure: book chemical demand before simultaneous
 * ATP refill/basal expenditure. Digestion allostery samples the physical start
 * inventory, not the transient debit inside an operator split. When supply is
 * sufficient the completed map remains on ATP=0.02 instead of producing a
 * chemistry-cost*dt deficit that perturbs the next step's kinetics.
 * CCK consumes instantaneous digestion kinetics from the same start state;
 * stored booked-rate averages remain diagnostics with their original units.
 * This is a declared model/closure refinement, not independently validated
 * biological priority at ATP exhaustion. Production remains unchanged.
 */
export class FundedAtpFluxMetabolism extends AdaptiveFluxMetabolism {
  protected override readonly chemistryBeforeBody = true;
}
