import test from 'node:test'
import assert from 'node:assert/strict'
import { disk, harmonic, distortion } from '../../demos/harmonic-map/model.ts'
import { torus } from '../../demos/ddg/mesh.ts'

test('Linear precision and signed Jacobians on a planar disk', () => {
  const mesh = disk('plane', 10),
    c = harmonic(mesh)
  c.u.forEach((u, i) => assert.ok(Math.hypot(u - mesh.x[i * 3], c.v[i] - mesh.x[i * 3 + 1]) < 1e-9))
  const d = distortion(mesh, c)
  assert.ok(Math.abs(d.energy - d.total) < 1e-9)
  assert.equal(d.flips, 0)
  assert.equal(distortion(mesh, { u: c.v, v: c.u }).flips, d.area.length)
  assert.equal(distortion(mesh, { u: c.u, v: c.u }).collapsed, d.area.length)
})
test('Hemisphere approaches stereographic projection with refinement', () => {
  let prev = Infinity
  for (const n of [8, 16, 32]) {
    const m = disk('cap', n),
      c = harmonic(m),
      d = distortion(m, c)
    const err = Math.max(
      ...c.u.map((u, i) =>
        Math.hypot(
          u - m.x[i * 3] / (1 + m.x[i * 3 + 2]),
          c.v[i] - m.x[i * 3 + 1] / (1 + m.x[i * 3 + 2]),
        ),
      ),
    )
    assert.ok(err < prev * 0.3 && err < 0.08 / (n * n))
    assert.equal(d.flips, 0)
    assert.ok(Math.abs(d.mapped - 3 * n * Math.sin(Math.PI / (3 * n))) < 1e-10)
    prev = err
  }
})
test('Warped rim stays fixed across solves and cotangent weights minimize metric energy', () => {
  const mesh = disk('waves', 12)
  const a = harmonic(mesh, false, 0.45),
    b = harmonic(mesh, true, 0.45)
  for (let i = a.u.length - 72; i < a.u.length; i++) {
    assert.ok(Math.abs(Math.hypot(a.u[i], a.v[i]) - 1) < 1e-12)
    assert.equal(a.u[i], b.u[i])
    assert.equal(a.v[i], b.v[i])
  }
  assert.ok(distortion(mesh, a).energy < distortion(mesh, b).energy)
  assert.equal(distortion(mesh, b).flips, 0)
  assert.throws(() => harmonic(mesh, false, 1), /speed/)
  assert.throws(() => harmonic(torus(8)), /disk/)
})

test('Uniform coordinates average actual neighbors and retain the six-sector bias on refinement', () => {
  for (const n of [8, 16, 32]) {
    const mesh = disk('plane', n),
      { u, v } = harmonic(mesh, true)
    // Independent adjacency from triangle indices, without half-edge traversal.
    const adj = Array.from({ length: u.length }, () => new Set())
    mesh.faces.forEach((i, k) => {
      const j = mesh.faces[k % 3 === 2 ? k - 2 : k + 1]
      adj[i].add(j)
      adj[j].add(i)
    })
    for (let i = 0; i < u.length - 6 * n; i++)
      for (const x of [u, v]) {
        const sum = [...adj[i]].reduce((s, j) => s + x[j], 0)
        assert.ok(Math.abs(x[i] - sum / adj[i].size) < 1e-10)
      }
    const k = n / 2
    for (let sector = 0; sector < 6; sector++) {
      const i = 1 + 3 * k * (k - 1) + sector * k
      assert.ok(Math.abs(Math.hypot(u[i], v[i]) - 0.5537) < 0.0002)
    }
    assert.equal(distortion(mesh, { u, v }).flips, 0)
  }
})
