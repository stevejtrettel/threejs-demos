import test from 'node:test'
import assert from 'node:assert/strict'
import { coordinateView } from '../../demos/double-pendulum/coordinate-view.ts'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + ' vs ' + b)
function same(a, b) {
  a.forEach((value, i) => close(value, b[i]))
}
const line = { limit: 4 }
test('an angular pair closes exactly in each direction on the torus', () => {
  const torus = coordinateView('angle', 'angle')
  assert.equal(torus.shape, 'torus')
  for (const u of [-Math.PI, -1, 0.5, 1, Math.PI]) {
    same(torus.project(-Math.PI, u), torus.project(Math.PI, u))
    same(torus.project(u, -Math.PI), torus.project(u, Math.PI))
    const [x, y, z] = torus.project(0.4, u)
    close(Math.hypot(Math.hypot(x, z) - 0.66, y), 0.3)
    same([x, y, z], torus.patch.evaluate(0.4, u))
  }
})
test('cylinder wraps only the angle and is linear along its axis', () => {
  const cylinder = coordinateView('angle', line)
  const reversed = coordinateView(line, 'angle')
  assert.equal(cylinder.shape, 'cylinder')
  for (const t of [-6, -1, 0, 4, 5]) {
    const xyz = cylinder.project(0.24, t)
    same(xyz, reversed.project(t, 0.24))
    same(xyz, cylinder.project(0.24 + 2 * Math.PI, t))
    close(Math.hypot(xyz[0], xyz[2]), 0.63)
    close(xyz[1], (0.73 * t) / 4)
  }
})
test('flat charts keep their boundaries and velocity scales', () => {
  const chart = coordinateView('angle', line, false)
  same(chart.project(-Math.PI, 2), [-1, 0.5, 0])
  same(chart.project(Math.PI, 2), [1, 0.5, 0])
  const plane = coordinateView(line, { limit: 5 })
  assert.equal(plane.shape, 'plane')
  same(plane.project(2, -5), [0.5, -1, 0])
  assert.throws(() => coordinateView(line, { limit: 0 }), RangeError)
})
