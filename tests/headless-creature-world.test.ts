import test from 'node:test';
import assert from 'node:assert/strict';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';

test('Unified Embodied Creature Being lives, senses, squeezes crevices, learns, heals, adapts & conserves energy (<1e-12) in Headless World (Zero 3D)', () => {
  const worldA = new HeadlessSimulatedWorld(442);
  const worldB = new HeadlessSimulatedWorld(442);

  // Advance 500 frames (25 simulated seconds = 50,000 base 0.5ms ticks)
  worldA.advanceFrames(500);
  worldB.advanceFrames(500);

  // 1. Bit-exact deterministic replay across coupled world + all embodied organs
  assert.equal(worldA.worldStateHash(), worldB.worldStateHash());

  // 2. Strict First-Law thermodynamic closure (< 1e-12) & XPBD hydrostat volume conservation (< 1%)
  assert.ok(worldA.maxRelativeEnergyResidual() < 1e-12, `Expected residual < 1e-12, got ${worldA.maxRelativeEnergyResidual()}`);
  const focal = worldA.creatures[0]!;
  assert.equal(focal.alive, true);
  assert.ok(focal.hydrostat.relativeVolumeError < 0.01, `Expected |dV|/V0 < 1%, got ${focal.hydrostat.relativeVolumeError}`);

  // 3. Embodied progression: squeezed through narrow 0.56m crevice & traversed bumpy terrain forward
  assert.ok(focal.crevicesSqueezed > 0, 'Creature must release catch-state stiffness and squeeze through narrow rock crevice');
  assert.ok(focal.position().x > 0.6, `Expected forward progression past crevice (x > 0.6), got ${focal.position().x}`);

  // 4. Online sensorium, hippocampal memory & safe Ring-0-guarded WSE self-adaptation
  assert.ok(focal.sensorLog.frameCount > 0, 'Lossless .sensorlog ring must record live OmnimodalBus frames');
  assert.ok(focal.episodesStored > 0, 'Hippocampal Hopfield-VSA CA3 must store foraging episodes');
  assert.ok(focal.wseAdaptations > 0, 'Weight-Space Engine must execute safe online Ring-1 adaptations');
  assert.equal(focal.wse.ring0TrapCount, 0, 'Autonomous policy must never violate Ring-0 survival spine');
});
