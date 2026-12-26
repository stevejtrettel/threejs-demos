import assert from 'node:assert/strict'
import test from 'node:test'
import { example, field, Intrinsic, transfer } from '../../demos/intrinsic-mesh/model.ts'
import { length } from '../../demos/ddg/mesh.ts'

test('isometric folding changes only the chord, and flipping twice recovers the original metric', () => {
  for (const angle of [0, 0.31, 0.89]) {
    const mesh = example(0, angle),
      m = new Intrinsic(mesh)
    assert.throws(() => m.flip(m.key(0, 2)), /Boundary/)
    const e = m.flip(m.key(0, 1))
    assert.ok(Math.abs(e.cross - 1) < 1e-12)
    assert.ok(Math.abs(m.edge(2, 3) - 1.16) < 1e-12)
    assert.ok(Math.abs(length(mesh.x, 2, 3) - 1.16 * Math.cos(angle)) < 1e-12)
    const affine = new Float64Array([0, 2, 1.58, 0.42])
    assert.ok(transfer(m, affine).compare(affine).error < 1e-12)
    m.flip(m.key(2, 3))
    assert.ok(Math.abs(m.edge(0, 1) - 2) < 1e-12)
    assert.ok(transfer(m, field(mesh)).compare(field(mesh)).error < 1e-12)
  }
})

for (const [i, name] of ['fold', 'torus', 'ellipsoid'].entries()) {
  test(name + ' · Delaunay flips preserve intrinsic area, angle sums and coverage', () => {
    const mesh = example(i),
      m = new Intrinsic(mesh),
      v = field(mesh)
    const before = m.stats(v),
      edges = m.lengths.size
    assert.ok(m.delaunay() > 0)
    const after = m.stats(v)
    assert.equal(m.delaunay(), 0)
    assert.equal(after.negative, 0)
    assert.equal(m.lengths.size, edges)
    assert.ok(after.minAngle > before.minAngle)
    assert.ok(after.energy < before.energy)
    assert.ok(Math.abs(after.area - before.area) < 1e-11)
    assert.ok(after.angles.every((a, j) => Math.abs(a - before.angles[j]) < 1e-11))
    const areas = new Map(m.source.map(ids => [ids, 0]))
    for (const { area, corners, source } of m.overlay()) {
      areas.set(source, areas.get(source) + area)
      for (const p of corners)
        for (const w of [p.old, p.now]) {
          assert.ok(Math.abs(w[0] + w[1] + w[2] - 1) < 1e-12)
          assert.ok(Math.min(...w) > -1e-12)
        }
    }
    const original = new Intrinsic(mesh)
    for (const [ids, area] of areas)
      assert.ok(Math.abs(original.triangle(...ids).area - area) < 1e-12)
  })
  test(name + ' · projection preserves the integral and minimizes field mismatch', () => {
    const mesh = example(i),
      m = new Intrinsic(mesh),
      v = field(mesh)
    m.delaunay()
    const { projected, compare } = transfer(m, v)
    const best = compare(projected)
    assert.ok(best.error < compare(v).error)
    assert.ok(Math.abs(best.drift) < 1e-11)
    const one = new Float64Array(m.n).fill(1)
    assert.ok(transfer(m, one).projected.every(a => Math.abs(a - 1) < 1e-10))
    // Every coordinate derivative of the squared mismatch must vanish.
    for (let j = 0; j < m.n; j++) {
      const z = projected.slice()
      z[j] += 0.01
      const plus = compare(z).error
      z[j] -= 0.02
      assert.ok(Math.abs(plus - compare(z).error) < 1e-11)
    }
  })
}

test('refuse a flip when the opposite edge already exists', () => {
  const m = new Intrinsic({
    x: new Float64Array([1, 1, 1, -1, -1, 1, -1, 1, -1, 1, -1, -1]),
    faces: new Uint32Array([0, 1, 2, 1, 0, 3, 2, 1, 3, 0, 2, 3]),
  })
  assert.throws(() => m.flip(m.key(0, 1)), /duplicate/)
})
