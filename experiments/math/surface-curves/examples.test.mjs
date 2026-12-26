import assert from 'node:assert/strict'
import test from 'node:test'
import { chart, lift } from 'kit/math'
import { chartPath, coordinates, immersion, induced, metric, patch, surface } from './designs.ts'
import { I, bounds, cylinder, latitude, owned, shared, sphere, tau, unbound } from './examples.ts'

function close(actual, expected, tol = 1e-10) {
  assert.ok(Math.abs(actual - expected) < tol, `${actual} vs ${expected}`)
}

for (const run of [unbound, owned, shared]) {
  test(run.name + ' — latitude, parallel transport, meridian, cylinder', () => {
    const { trace, k, length, turn, ray, second } = run()
    const r = Math.sqrt(15)/4
    const p = trace.evaluate(Math.PI/2)
    close(p[0], 0)
    close(p[1], r)
    close(p[2], 1/4)
    close(k, 1/Math.sqrt(15))
    close(length, tau*r)
    close(turn, -Math.PI/2)
    close(k*length + turn, 0)
    // The transported east vector points south. A unit speed meridian
    // at distance s has latitude v0-s and transverse Jacobi field sin(s).
    for (const s of [0, 0.17, 0.5]) {
      const [u, v, angle, j] = ray.trajectory.evaluate(s)
      close(u, tau)
      close(v, Math.asin(1/4)-s)
      close(angle, -Math.PI/2)
      close(j, Math.sin(s))
    }
    close(second.length, tau)
    close(second.turn, 0)
  })
}

// Same image and same bounds, but increasing v now means going south.
const reversed = (u, v) => sphere(u, v.mul(-1))

test('A accepts the same numbers in another convention', () => {
  const c = coordinates(I, latitude)
  const X = patch(bounds, sphere)
  const Y = patch(bounds, reversed)
  close(lift(X, c).evaluate(0)[2], 1/4)
  close(lift(Y, c).evaluate(0)[2], -1/4)
  close(induced(X).transport(c).length, induced(Y).transport(c).length)
})

test('B requires rebinding even for an intended change of metric', () => {
  const c = surface(bounds, sphere).curve(I, latitude)
  for (const rule of [cylinder, reversed, sphere]) {
    const T = surface(bounds, rule)
    assert.throws(() => T.transport(c), /Wrong coordinate domain/)
    assert.throws(() => T.lift(c), /Wrong coordinate domain/)
  }
})

test('C catches a different declared chart, but cannot infer a convention from a formula', () => {
  const D = chart(...bounds)
  const c = chartPath(D, I, latitude)
  const Y = immersion(chart(...bounds), reversed)
  assert.throws(() => metric(Y).transport(c), /Wrong coordinate domain/)
  assert.throws(() => lift(Y, c), /different charts/)
  close(lift(immersion(D, reversed), c).evaluate(0)[2], -1/4)
})
