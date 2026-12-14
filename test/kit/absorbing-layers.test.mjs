import test from 'node:test'
import assert from 'node:assert/strict'
import { experiment } from '../../demos/absorbing-layers/model.ts'
test('vanishing damping recovers the wall', () => {
  const [wall, sponge, pml] = experiment(30, 36, 0).results
  assert.ok(wall.peak > 0.9)
  assert.ok(Math.abs(wall.peak - pml.peak) < 1e-10)
  assert.equal(wall.peak, sponge.peak)
})
test('matched strip suppresses normal and oblique echoes', () => {
  for (const angle of [0, 30, 60]) {
    const [wall, sponge, pml] = experiment(angle, 48, 0.42).results
    assert.ok(pml.peak < sponge.peak && pml.peak < 0.013 && sponge.peak < wall.peak)
  }
})
import { packet } from '../../demos/absorbing-layers/quantum.ts'
test('complex absorption has zero-damping wall limit and a smoother ramp reduces echo', () => {
  const raw = packet(45, 36, 0, 3).results
  assert.equal(raw[0].peak, raw[2].peak)
  const [wall, step, ramp] = packet(45, 36, 0.45, 3).results
  assert.ok(wall.peak > 0.9 && step.peak < wall.peak && ramp.peak < 0.002)
})
