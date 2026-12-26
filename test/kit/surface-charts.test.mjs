import test from 'node:test'
import assert from 'node:assert/strict'
import { sphere, torus, point } from '../../demos/ddg/mesh.ts'
import { Topology } from '../../demos/half-edge/topology.ts'
import { connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { disk, distortion, harmonic } from '../../demos/harmonic-map/model.ts'
import { surfaces, dot } from '../../demos/surface-paths/geometry.ts'
import { neighborhood } from '../../demos/surface-charts/patch.ts'
import {
  tangent,
  logarithm,
  conformal,
  normalize,
  rimCrossings,
} from '../../demos/surface-charts/maps.ts'

test('Disk growth preserves connectivity and local indices when a ball reaches around a torus', () => {
  const m = torus(12),
    top = connectivity(triangleMesh(m))
  const { patch, vertices, faces, skipped } = neighborhood(top, 0, 2)
  const disk = new Topology(vertices.length, patch.faces)
  assert.equal(disk.chi, 1)
  assert.equal(disk.boundary.length, 1)
  assert.equal(vertices[0], 0)
  assert.ok(skipped > 0)
  patch.faces.forEach((i, k) =>
    assert.equal(vertices[i], m.faces[3 * faces[Math.floor(k / 3)] + (k % 3)]),
  )
  assert.throws(() => neighborhood(top, 0, 0.001), /radius/)
})
test('Free-boundary least squares recovers a planar similarity', () => {
  const m = disk('plane', 10)
  const c = conformal(m)
  const d = distortion(m, normalize(c))
  assert.ok(c.residual < 1e-9)
  assert.ok(d.rms < 1e-7)
  assert.equal(d.flips, 0)
  assert.equal(c.u[c.pins[0]], -1)
  assert.equal(c.u[c.pins[1]], 1)
})
test('A hemisphere can turn past the tangent plane while the spherical log remains regular', () => {
  const m = sphere(2),
    t = connectivity(triangleMesh(m))
  const { patch } = neighborhood(t, 0, 2.1)
  const p = point(patch.x, 0)
  const projected = tangent(patch, surfaces[1])
  assert.ok(distortion(patch, projected).flips > 0)
  const log = logarithm(patch, surfaces[1], 2.1)
  assert.ok(log.valid.every(Boolean))
  for (let i = 1; i < log.u.length; i++)
    assert.ok(
      Math.abs(Math.hypot(log.u[i], log.v[i]) - Math.acos(dot(p, point(patch.x, i)))) < 3e-7,
    )
  assert.equal(distortion(patch, log).flips, 0)
  assert.equal(distortion(patch, harmonic(patch)).flips, 0)
  const clipped = logarithm(patch, { ...surfaces[1], inside: q => dot(q, p) > 0.9 }, 2.1)
  assert.ok(clipped.valid.some(v => !v))
})

test('A crossed rim is detected separately from face orientation', () => {
  const mesh = { x: new Float64Array(12), faces: Uint32Array.of(0, 1, 2, 0, 2, 3) }
  const u = Float64Array.of(0, 1, 1, 0)
  assert.equal(rimCrossings(mesh, { u, v: Float64Array.of(0, 0, 1, 1) }), 0)
  assert.equal(rimCrossings(mesh, { u, v: Float64Array.of(0, 1, 0, 1) }), 1)
})
