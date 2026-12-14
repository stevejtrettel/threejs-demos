import test from 'node:test'
import assert from 'node:assert/strict'
import { trace, differences, correct } from '../../demos/_shared/equations/branch.ts'
import { dot, shift } from '../../demos/_shared/equations/rows.ts'
import { run, bratu } from '../../demos/continuation/models.ts'
import { family, replay, shoot, initial, families } from '../../demos/periodic-orbits/model.ts'

test('a central difference Jacobian follows four reversals of λ', () => {
  const { nodes, folds } = run(1, true, 2)
  assert.equal(folds.length, 4)
  for (const {
    x: [u, l],
  } of folds) {
    assert.ok(Math.abs(Math.cos(u) + 0.18) < 1e-6)
    assert.ok(Math.abs(Math.sin(u) + 0.18 * u - l) < 1e-9)
  }
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1],
      b = nodes[i]
    assert.ok(dot(a.tangent, b.tangent) > 0.85)
    assert.ok(Math.abs(dot(a.tangent, shift(b.x, b.prediction, -1))) < 1e-9)
  }
})
test('Bratu turns around in 32 dimensions and the mesh fold converges', () => {
  const fine = run(0),
    fd = run(0, true, 2)
  const coarse = trace(bratu(15), Array(16).fill(0), [...Array(15).fill(0), 1], {
    step: 0.14,
    limit: 60,
  })
  const peak = fine.folds[0].x.at(-1)
  // Continuous solutions u = 2 log(cosh(a)/cosh(a(2x-1))) peak at a tanh a = 1.
  let a = 1
  for (let j = 0; j < 10; j++) a -= (a * Math.tanh(a) - 1) / (Math.tanh(a) + a / Math.cosh(a) ** 2)
  const exact = (8 * a * a) / Math.cosh(a) ** 2
  assert.ok(Math.abs(peak - exact) < 0.002)
  assert.ok(Math.abs(peak - exact) < 0.3 * Math.abs(coarse.folds[0].x.at(-1) - exact))
  assert.ok(Math.abs(peak - fd.folds[0].x.at(-1)) < 1e-7)
  assert.ok(fine.nodes.at(-1).x.at(-1) < 1)
  for (const b of fine.nodes)
    for (const [v, r] of bratu(31)(b.x)) {
      assert.ok(Math.abs(v) < 1e-9)
      assert.ok(Math.abs(dot(b.tangent, r)) < 1e-8)
    }
})
test('rank loss on the trivial branch is distinct from a fold', () => {
  const p = run(2)
  assert.equal(p.reason, 'possible rank loss')
  assert.equal(p.folds.length, 0)
  assert.ok(p.nodes.at(-1).x[1] > 0.9999)
  assert.ok(p.nodes.every((b) => b.x[1] < 1))
  assert.equal(correct(p.system, [0, 1], [0, 1]), null)
})
test('step reduction handles curvature and rejected domains', () => {
  const circle = ([x, y]) => (x < 0 ? null : [[x * x + y * y - 1, [2 * x, 2 * y]]])
  const p = trace(circle, [1, 0], [0, 1], { step: 2, limit: 60 })
  assert.ok(p.nodes[1].retries > 0)
  assert.equal(p.reason, 'correction stalled')
  assert.ok(p.nodes.at(-1).x[1] > 0.999)
  assert.throws(() => trace(circle, [1, 0], [0, 1], { step: 0, limit: 60 }))
})
test('shooting rejects forbidden initial conditions', () => {
  assert.equal(initial([0, 1, 0.05]), null)
  assert.equal(shoot([0, 1, 0.05]), null)
})
families.forEach(({ name }, i) =>
  test('Hénon–Heiles · ' + name, () => {
    const branch = family(i)
    assert.ok(branch.length >= 75)
    assert.ok(branch[0].z[2] < 0.02 && branch.at(-1).z[2] > 0.16)
    assert.equal(branch.filter((v, j) => j && v.disc * branch[j - 1].disc < 0).length, [1, 0, 2][i])
    if (i === 2) {
      assert.equal(branch.at(-1).stop, 'possible rank loss')
      assert.ok(Math.abs(branch.at(-1).tr - 2) < 0.001)
    }
    for (const orbit of branch) {
      assert.ok(Math.abs(orbit.det - 1) < 1e-8)
      assert.ok(replay(orbit).closure < 1e-9)
    }
    // Finite differences recompute the return event at every perturbation.
    const numerical = differences((x) => shoot(x, false, 1e-13).rows.map((r) => r[0]), 1e-6)
    for (const k of [15, 45, 65]) {
      const z = branch[k].z,
        fd = numerical(z)
      shoot(z).rows.forEach(([, row], j) =>
        row.forEach((v, l) => assert.ok(Math.abs(v - fd[j][1][l]) < 1e-7)),
      )
    }
  }),
)
