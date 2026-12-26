import test from 'node:test'
import assert from 'node:assert/strict'
import { compute, equation, surface } from '../../demos/genus-two/model.ts'
test('implicit gradient includes the metric-changing shear', () => {
  const F = equation(0.55)
  for (const p of [
    [0.44, 0.37, 0.15],
    [-0.91, -0.25, -0.1],
    [1.35, 0, 0],
  ]) {
    const [, g] = F(p)[0]
    for (let i = 0; i < 3; i++) {
      const sample = t => F(p.map((v, j) => (j === i ? v + t : v)))[0][0]
      assert.ok(Math.abs(g[i] - (sample(1e-6) - sample(-1e-6)) / 2e-6) < 1e-8)
    }
  }
})
function solve(h, bend) {
  const mesh = surface(h, bend)
  const { faces } = mesh.geometry()
  const r = compute(mesh, bend)
  assert.equal(r.chi, -2)
  assert.equal(r.genus, 2)
  assert.ok(r.residual < 1e-9 && r.closure < 1e-12)
  const { X, Y, H, pairing: J } = r
  for (const A of [X, Y]) assert.ok(Math.abs(A[0][1] - A[1][0]) < 1e-11)
  assert.ok(Y[0][0] > 0 && Y[0][0] * Y[1][1] > Y[0][1] ** 2)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const v = H[i].reduce(
        (sum, x, k) => sum + x * J[k].reduce((s, y, l) => s + y * H[l][j], 0),
        0,
      )
      assert.ok(Math.abs(v - J[i][j]) < 1e-11)
    }
  // A shared edge has the same integer translation at both ends.
  const edges = new Map()
  for (let i = 0; i < faces.length; i++) {
    const j = i % 3 === 2 ? i - 2 : i + 1
    const a = faces[i],
      b = faces[j]
    const other = edges.get(b + ',' + a)
    if (!other) {
      edges.set(a + ',' + b, [i, j])
      continue
    }
    edges.delete(b + ',' + a)
    for (let k = 0; k < 4; k++) {
      const q = i => r.coords[i * 4 + k]
      const shift = q(i) - q(other[1])
      assert.ok(
        Math.abs(shift - Math.round(shift)) < 1e-11 && Math.abs(shift - q(j) + q(other[0])) < 1e-11,
      )
    }
  }
  assert.equal(edges.size, 0)
  return r
}
test('refining the symmetric double reduces Hodge defect and preserves handle exchange', () => {
  const coarse = solve(0.095, 0),
    fine = solve(0.05, 0)
  assert.ok(fine.defect < 0.4 * coarse.defect)
  assert.ok(fine.X.flat().every(x => Math.abs(x) < 0.0002))
  assert.ok(Math.abs(fine.Y[0][0] - fine.Y[1][1]) < 0.0004)
  assert.ok(Math.abs(fine.Y[0][1] - 0.0515) < 0.0005)
})
test('shear gives persistent real coupling in the same marking', () => {
  const a = solve(0.07, 0.55),
    b = solve(0.035, 0.55)
  assert.ok(b.defect < a.defect * 0.4)
  assert.ok(b.X[0][1] > 0.012 && Math.abs(a.X[0][1] - b.X[0][1]) < 0.0005)
})
