import test from 'node:test'
import assert from 'node:assert/strict'
import { prepare, step, defaults, coord, dx, n, dt } from '../../demos/schrodinger/model.ts'
function measure(psi, x0 = -Infinity) {
  let mass = 0,
    mean = 0
  for (let j = 0; j < psi.length; j += 2) {
    const x = coord((j / 2) % n)
    if (x < x0) continue
    const p = (psi[j] ** 2 + psi[j + 1] ** 2) * dx ** 2
    mass += p
    mean += p * x
  }
  return { mass, mean }
}
test('closed stencil propagation preserves probability and moves at the discrete group velocity', () => {
  const { psi, kick } = prepare({ ...defaults, scene: 'Free', absorbing: false })
  for (let j = 0; j < 100; j++) step(psi, kick)
  const { mass, mean } = measure(psi)
  assert.ok(Math.abs(mass - 1) < 1e-5, mass)
  assert.ok(Math.abs(mean + 30 - (dt * 100 * Math.sin(defaults.k * dx)) / dx) < 0.2, mean)
})
test('a higher finite barrier reduces transmission', () => {
  const right = []
  for (const height of [0.5, 1.6]) {
    const { psi, kick } = prepare({ ...defaults, scene: 'Tunnel', height })
    for (let j = 0; j < 340; j++) step(psi, kick)
    right.push(measure(psi, -6).mass)
  }
  assert.ok(right[0] > 0.55 && right[1] > 0 && right[1] < 0.3, right)
})
