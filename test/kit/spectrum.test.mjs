import test from 'node:test'
import assert from 'node:assert/strict'
import { grid } from '../../demos/laplacian/grid.ts'
import { dot } from '../../demos/laplacian/solve.ts'
import { kernels } from 'kit/math/discrete'
import { mass, exact, spectrum, splitting } from '../../demos/spectrum/model.ts'
import { modes, shape, n as oldN } from '../../demos/drum-modes/model.ts'
const options = { n: 32, count: 6, method: 'One V-cycle', hole: false, weighted: false }
test('recover discrete square eigenvalues including both doublets and compare their whole spans', () => {
  const { n, count } = options
  const target = exact(n, count)
  for (const method of ['One V-cycle', 'Inverse solve']) {
    const r = spectrum({ ...options, method })
    assert.ok(r.converged)
    for (const [k, { i, j, value }] of target.entries()) {
      assert.ok(Math.abs(r.modes[k].lambda / value - 1) < 1e-10)
      const v = new Float64Array((n + 1) ** 2)
      for (let y = 1; y < n; y++)
        for (let x = 1; x < n; x++)
          v[y * (n + 1) + x] =
            (2 / n) * Math.sin((Math.PI * i * x) / n) * Math.sin((Math.PI * j * y) / n)
      let projection = 0
      for (let l = 0; l < count; l++)
        if (Math.abs(value - target[l].value) < 1e-10) projection += dot(v, r.modes[l].field) ** 2
      assert.ok(Math.abs(projection - 1) < 1e-10)
    }
  }
})
test('compare identical active sites with the banded Cholesky drum', () => {
  const mask = shape(3),
    reference = modes(mask)
  const g = grid(
    64,
    (i, j) => i < 4 || j < 4 || i >= 4 + oldN || j >= 4 + oldN || !mask[(j - 4) * oldN + i - 4],
  )
  const r = spectrum({ ...options, n: 64, hole: true }, undefined, g)
  assert.ok(r.converged)
  assert.equal(
    g.active,
    mask.reduce((a, b) => a + b),
  )
  r.modes.forEach(({ lambda, field }, i) => {
    assert.ok(Math.abs(lambda * ((oldN + 1) / 64) ** 2 - reference[i].lambda) < 1e-7)
    const compact = Float64Array.from(
      mask,
      (_, k) => field[(4 + Math.floor(k / oldN)) * 65 + 4 + (k % oldN)],
    )
    assert.ok(Math.abs(dot(compact, reference[i].field)) > 0.999999)
  })
})
test('variable density modes satisfy the original generalized problem in the mass inner product', () => {
  const g = grid(32, true),
    m = mass(g, true)
  const light = spectrum({ ...options, hole: true })
  const heavy = spectrum({ ...options, hole: true, weighted: true })
  const inverse = spectrum({ ...options, hole: true, weighted: true, method: 'Inverse solve' })
  assert.ok(heavy.converged && inverse.converged && inverse.inner > 0)
  heavy.modes.forEach(({ field, lambda }, i) => {
    assert.ok(lambda < light.modes[i].lambda)
    assert.ok(Math.abs(lambda - inverse.modes[i].lambda) < 1e-7)
    const Mu = field.map((x, j) => x * m[j])
    heavy.modes.forEach(({ field: v }, j) =>
      assert.ok(Math.abs(dot(Mu, v) - Number(i === j)) < 1e-11),
    )
    const Au = new Float64Array(g.length)
    g.apply(field, Au)
    const r = Au.map((x, k) => g.n ** 2 * x - lambda * Mu[k])
    assert.ok(Math.sqrt(dot(r, r) / dot(Mu, Mu)) / lambda <= 1e-6)
    for (const j of g.excluded) assert.equal(field[j], 0)
  })
})
test('uniform disconnected components preserve the duplicated fundamental eigenvalue', () => {
  const g = grid(32, i => i === 16)
  const r = spectrum({ ...options, hole: true, count: 3 }, undefined, g)
  const expected = 4 * 32 ** 2 * (Math.sin(Math.PI / 32) ** 2 + Math.sin(Math.PI / 64) ** 2)
  assert.ok(r.converged)
  for (const m of r.modes.slice(0, 2)) assert.ok(Math.abs(m.lambda - expected) < 1e-7)
})
test('iteration limits and dependent initial vectors are visible', () => {
  const r = spectrum({ ...options, limit: 1 })
  assert.equal(r.converged, false)
  assert.equal(r.history.length, 2)
  const apply = (v, y) => y.set(v),
    x = Float64Array.of(1, 0)
  assert.throws(
    () => kernels.lowest(apply, apply, [x, x], { count: 1, tolerance: 1e-7, limit: 5 }),
    /Dependent/,
  )
})
test('the derivative of a doublet is basis independent and predicts the split modes', () => {
  const opts = { ...options, tolerance: 1e-9 }
  const [, a, b] = spectrum(opts).modes
  const p = splitting(opts.n, a.lambda, a.field, b.field)
  const c = Math.cos(0.37),
    s = Math.sin(0.37)
  const x = a.field.map((u, i) => c * u + s * b.field[i])
  const y = b.field.map((v, i) => c * v - s * a.field[i])
  const q = splitting(opts.n, a.lambda, x, y)
  const strength = 1e-5
  const r = spectrum({ ...opts, weighted: true, strength })
  assert.ok(r.converged)
  for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(p.slopes[i] - q.slopes[i]) < 1e-10)
    const slope = (r.modes[i + 1].lambda - a.lambda) / strength
    assert.ok(Math.abs(slope - p.slopes[i]) < 0.001)
  }
  const lower = a.field.map((u, i) => Math.cos(p.angle) * u + Math.sin(p.angle) * b.field[i])
  const v = r.modes[1].field
  assert.ok(Math.abs(dot(lower, v)) / Math.sqrt(dot(v, v)) > 1 - 1e-7)
})
