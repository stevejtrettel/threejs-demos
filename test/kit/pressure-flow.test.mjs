import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, divergence, rms } from '../../demos/pressure-flow/model.ts'
test('periodic stream functions give incompressible face velocities', () => {
  for (let i = 0; i < 3; i++) assert.ok(rms(divergence(initial(i))) < 1e-6)
})
