import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../../demos/torus-lattice/examples.ts'
import { periods, reducePeriod } from '../../demos/torus-lattice/periods.ts'
import { sphere } from '../../demos/ddg/mesh.ts'
import { triangleMesh } from 'kit/mesh-fields'
import { Topology } from '../../demos/half-edge/topology.ts'
const gap = ([x, y], [u, v]) => Math.hypot(x - u, y - v)
test('Harmonic lattice converges to revolution and independent Hopf moduli', () => {
  for (const id of [0, 1, 2]) {
    let old = Infinity
    for (const n of [16, 32, 64]) {
      const { mesh, reference } = example(id, n)
      const { tau, areaFactor, closure, defect, flips } = periods(mesh)
      const error = gap(tau, reference)
      assert.ok(error < 0.31 * old && error < 7 / (n * n))
      old = error
      assert.ok(closure < 1e-10 && defect < 1e-8)
      assert.ok(areaFactor >= 1 - 1e-10 && areaFactor - 1 < 4 / (n * n))
      assert.equal(flips, 0)
    }
  }
})
test('The implicit mesh needs no supplied seam. Neighboring lifts differ by integer translations', () => {
  const { mesh } = example(3, 16)
  const { x, faces } = mesh.geometry()
  const { coords, tau } = periods(mesh),
    top = new Topology(x.length / 3, faces)
  assert.ok(tau[1] > 2 && Math.abs(tau[0]) > 0.1)
  let area = 0
  for (let f = 0; f < top.F; f++) {
    const [u, v, a, b, c, d] = coords.subarray(6 * f, 6 * f + 6)
    area += 0.5 * ((a - u) * (d - v) - (b - v) * (c - u))
    let h = top.first[f]
    for (let i = 0; i < 3; i++, h = top.next[h]) {
      const g = top.face[h ^ 1]
      let j = 0
      while (faces[3 * g + j] !== top.head(h)) j++
      for (let k = 0; k < 2; k++) {
        const p = coords[6 * f + 2 * i + k] - coords[6 * g + 2 * ((j + 1) % 3) + k]
        const q = coords[6 * f + 2 * ((i + 1) % 3) + k] - coords[6 * g + 2 * j + k]
        assert.ok(Math.abs(p - q) < 1e-9 && Math.abs(p - Math.round(p)) < 1e-9)
      }
    }
  }
  assert.ok(Math.abs(area - 1) < 1e-9)
})
test('The modular representative survives reindexing, scaling and alternate generator choices', () => {
  const { mesh } = example(2, 16),
    n = mesh.vertices,
    old = mesh.geometry()
  const x = old.x.map((_, i) => old.x[3 * (n - 1 - Math.floor(i / 3)) + (i % 3)] * 3.7)
  const faces = old.faces.map((_, i) => n - 1 - old.faces[(i + 39) % old.faces.length])
  const { tau } = periods(mesh)
  assert.ok(gap(tau, periods(triangleMesh({ x, faces })).tau) < 1e-9)
  const [a, b] = tau,
    r = a * a + b * b
  const reduced = reducePeriod([3 - a / r, b / r])
  assert.equal(reduced.a * reduced.d - reduced.b * reduced.c, 1)
  assert.ok(gap(tau, reduced.tau) < 1e-10)
  assert.throws(() => periods(triangleMesh(sphere(1))), /genus/)
})
