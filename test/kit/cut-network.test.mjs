import test from 'node:test'
import assert from 'node:assert/strict'
import { surfaces, distance } from '../../demos/surface-paths/geometry.ts'
import { network } from '../../demos/surface-paths/network.ts'
import { shooter } from '../../demos/surface-paths/maxwell.ts'

test('Clebsch switches pairs automatically and retains exactly one arm per pair', () => {
  const s = surfaces[3],
    p = [0.11999098648735348, -0.13237980025679863, 0.5372433941143956]
  const g = network(s, p, 2)
  assert.equal(g.children, 2)
  assert.deepEqual(g.degrees, [3])
  assert.equal(g.remaining, 0)
  // The common time turns sharply near 0.8292. A coarse minimum
  // step stranded one arm deep inside the surface at radius 0.386.
  assert.equal(g.ends, 7)
  const h = g.hits[0]
  for (const arc of g.arcs)
    for (const q of [arc[0], arc.at(-1)]) {
      if (q !== h.p) assert.ok(Math.abs(Math.hypot(...q) - 1.2) < 0.001)
    }
  const endsAtHit = (paths) => paths.filter((path) => path[0] === h.p || path.at(-1) === h.p)
  assert.equal(endsAtHit(g.arcs).length, 3)
  assert.equal(endsAtHit(g.rejected).length, 3)
  const shoot = shooter(s, p)
  for (const a of h.x.slice(0, 3)) assert.ok(distance(shoot(a, h.x[3]).p, h.p) < 1e-7)
})
test('Gyroid prioritizes both children even with a three-trace budget', () => {
  const g = network(
    surfaces[4],
    [0.3885642445876828, -0.5991024719974223, 0.5124833435986078],
    1.1,
    96,
    3,
  )
  assert.equal(g.children, 2)
  assert.ok(g.remaining > 0)
  assert.ok(Math.abs(g.hits[0].x[3] - 0.61718) < 1e-4)
  assert.equal(g.degrees[0], 3)
})
test('Ellipsoid coalesces repeated seeds across the angular seam', () => {
  const g = network(surfaces[2], [0.5220069625160253, -0.7280958761210697, 0.29975859808362787], 4)
  assert.ok(g.seeds > 40)
  assert.equal(g.traces, 1)
  assert.equal(g.arcs.length, 1)
  assert.equal(g.ends, 2)
})
