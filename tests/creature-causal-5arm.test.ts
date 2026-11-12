import assert from 'node:assert/strict';
import test from 'node:test';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';

test('Tranche 13: Causal 5-arm neural perturbations & real-time >=300s GI Garcia delay (zero puppeteering, zero clock warps)', () => {
  const intactWorld = new HeadlessSimulatedWorld(442, 'practice', { arm: 'intact' });
  intactWorld.advanceFrames(320);
  const intact = intactWorld.creatures[0]!;
  assert.equal(intact.alive, true, 'Intact creature survives cliff approach');
  assert.ok(intact.crevicesSqueezed > 0, 'Intact creature squeezes 0.55m crevice');
  assert.ok(intact.position().x > 3.5 && intact.position().x < 5.15, 'Intact creature halts before cliffX=5.2');

  // Arm 2: Passive 0-brain body (neural readouts zeroed -> hydrostat remains near spawn x=-0.85)
  const passiveWorld = new HeadlessSimulatedWorld(442, 'practice', { arm: 'passive_0_brain' });
  passiveWorld.advanceFrames(320);
  const passive = passiveWorld.creatures[0]!;
  assert.equal(passive.crevicesSqueezed, 0, 'Passive 0-brain cannot coordinate catch-release');
  assert.ok(passive.position().x < -0.5, `Passive 0-brain does not locomote (x=${passive.position().x})`);

  // Arm 3a: Targeted CSR lesion of ganglionic crevice catch-release synapses -> physically blocked by 0.55m rock wall
  const catchLesionWorld = new HeadlessSimulatedWorld(442, 'practice', {
    arm: 'targeted_lesion',
    lesionTarget: 'ganglion_crevice_catch',
  });
  catchLesionWorld.advanceFrames(320);
  const catchLesion = catchLesionWorld.creatures[0]!;
  assert.equal(catchLesion.crevicesSqueezed, 0, 'Catch-lesioned creature cannot release dorsal catch tone');
  assert.ok(catchLesion.position().x <= -0.05, `Catch-lesioned creature blocked at crevice (x=${catchLesion.position().x})`);

  // Arm 3b: Targeted CSR lesion of STN hyperdirect brake -> fails to halt before lethal cliff at x=5.2
  const stnLesionWorld = new HeadlessSimulatedWorld(442, 'practice', {
    arm: 'targeted_lesion',
    lesionTarget: 'stn_cliff_veto',
  });
  stnLesionWorld.advanceFrames(320);
  const stnLesion = stnLesionWorld.creatures[0]!;
  assert.equal(stnLesion.alive, false, 'STN-lesioned creature plunges off lethal cliff at x=5.2');
  assert.equal(stnLesion.cliffVetoes, 0, 'STN-lesioned creature produces zero hyperdirect vetoes');

  // Arm 4: Size-matched sham lesion (ablates 48 reserve CSR synapses; arena state diverges, competence preserved)
  const shamWorld = new HeadlessSimulatedWorld(442, 'practice', { arm: 'size_matched_sham' });
  shamWorld.advanceFrames(320);
  const sham = shamWorld.creatures[0]!;
  assert.notEqual(
    sham.stateHash(),
    intact.stateHash(),
    'Size-matched sham alters underlying CSR lesion bitmask stateHash',
  );
  assert.equal(sham.alive, true, 'Size-matched sham survives cliff approach');
  assert.ok(sham.crevicesSqueezed > 0, 'Size-matched sham squeezes crevice normally');

  // Real-time >= 300s GI delay check: at 30s (600 frames) toxin is still in slow lumen transit;
  // after >= 330s (6,600 real 0.05s frames), visceral toxin matures and pairs with Flavor 1!
  const longWorld = new HeadlessSimulatedWorld(442, 'practice', { arm: 'intact' });
  longWorld.advanceFrames(600);
  const longCreature = longWorld.creatures[0]!;
  assert.ok(
    longCreature.garcia.acceptance(1) > 0.9,
    'Before 300s GI transit delay elapses, Flavor 1 acceptance remains high (no clock warp)',
  );
  longWorld.advanceFrames(6200); // total 6,800 frames = 340.0 simulated seconds at strict dt=0.05s
  assert.ok(
    longCreature.garcia.acceptance(1) < 0.25,
    `After 340s real simulated time, delayed visceral malaise drives Flavor 1 aversion (${longCreature.garcia.acceptance(1)})`,
  );
  assert.ok(longWorld.maxRelativeEnergyResidual() < 1e-12, 'First-Law residual < 1e-12 across 340s (680,000 base ticks)');
});
