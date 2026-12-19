import assert from 'node:assert/strict'
import test from 'node:test'
import { correct, shoot, torusMetric } from './closed.ts'
import { branch, D } from './study.ts'

function close(a, b, tol) {
  assert.ok(Math.abs(a-b) < tol, `${a} vs ${b}`)
}

test('inner equator — linearized system is v′ = θ, θ′ = v', () => {
  const x = shoot(torusMetric(D, 0), [0, 0])
  const T = 2*Math.PI
  const C = Math.cosh(T), S = Math.sinh(T)
  close(x.length, T, 1e-12)
  close(x.error, 0, 1e-12)
  x.derivative.forEach((entry, i) => close(entry, [C,S,S,C][i], 1e-9))
})

test('first variation of the closed curve — w″ − w = cos(3u)', () => {
  const eps = 1e-4
  const x = correct(torusMetric(D, eps), [0, 0])
  for (const u of [0, 0.4, 1, 3, 5]) {
    const [v, theta] = x.trajectory.evaluate(u)
    close(v/eps, -Math.cos(3*u)/10, 1e-7)
    close(theta/eps, 3*Math.sin(3*u)/10, 1e-7)
  }
})

test('reintegrate each fixed point with tighter tolerances and check section area', () => {
  const orbits = branch()
  assert.equal(orbits.length, 31)
  assert.ok(shoot(orbits[1].metric, orbits[0].initial).error > 0.38)
  for (const x of orbits) {
    const refined = shoot(x.metric, x.initial, 1e-14)
    assert.ok(refined.error < 1e-10)
    close(refined.length, x.length, 1e-10)
    // The preserved section area is dv ∧ d(sin θ). At a fixed point det DP = 1.
    const [a,b,c,d] = x.derivative
    close(a*d-b*c, 1, 1e-8)
  }
})
