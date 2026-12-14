import test from 'node:test'
import assert from 'node:assert/strict'
import { trace, correct, dot, distance, norm, add } from '../../demos/intersection/trace.ts'
import { model, vivianiLift, blowDown } from '../../demos/intersection/models.ts'

function run(index, a, step = 0.08, side = 1) {
  const { pair, seed, sections } = model(index, a, side)
  const path = trace(pair, seed, { step, sections })
  for (const { p, t } of path.samples) check(pair, p, t)
  return path
}
function check(pair, p, t) {
  assert.ok(Math.abs(norm(t) - 1) < 1e-10)
  for (const surface of pair) {
    const [f, n] = surface(p)
    assert.ok(Math.abs(f) < 1e-9)
    assert.ok(Math.abs(dot(n, t)) < 1e-9)
  }
}

test('cubic follows the space curve through both lifts and the cusp transition', () => {
  for (const a of [-0.35, 0, 0.01, 1, 1.2]) {
    const { samples, ends } = run(0, a)
    assert.deepEqual(ends, ['boundary', 'boundary'])
    for (const {
      p: [x, y, z],
    } of samples)
      assert.ok(distance([x, y, z], [z * z - a, z * (z * z - a), z]) < 1e-9)
    for (const s of [samples[0], samples.at(-1)]) assert.ok(Math.abs(s.p[0] - 1) < 1e-9)
    if (a > 0)
      for (const sign of [-1, 1])
        assert.ok(samples.some((s) => distance(s.p, [0, 0, sign * Math.sqrt(a)]) < 1e-9))
    if (!a) assert.ok(samples.some((s) => norm(s.p) < 1e-10 && Math.abs(s.t[2]) > 0.999))
  }
})
test('predictor normal plane is preserved and circle lengths converge', () => {
  const lengths = [0.16, 0.08, 0.04].map((h) => {
    const { samples, ends } = run(1, 0, h)
    assert.deepEqual(ends, ['closed'])
    let length = 0
    for (let i = 1; i < samples.length; i++) {
      const s = samples[i],
        prev = samples[i - 1]
      // Closure uses the initial normal section.
      const normal = i === samples.length - 1 ? samples[0].t : prev.t
      assert.ok(Math.abs(dot(add(s.p, s.prediction, -1), normal)) < 1e-10)
      length += distance(s.p, prev.p)
    }
    return length
  })
  assert.ok(
    lengths[0] < lengths[1] && lengths[1] < lengths[2] && Math.abs(lengths[2] - 2 * Math.PI) < 0.001,
  )
  assert.deepEqual(run(1, 3).ends, ['closed'])
})
test('Viviani transition distinguishes separate loops, tangency and a joined loop', () => {
  for (const h of [0.015, 0.08, 0.2])
    for (const side of [-1, 1]) {
      const upper = run(2, 0.99, h, side)
      assert.deepEqual(upper.ends, ['closed'])
      assert.ok(upper.samples.every((s) => s.p[2] * side > 0))
      const singular = run(2, 1, h, side)
      assert.deepEqual(singular.ends, ['rank loss', 'rank loss'])
      for (const end of [singular.samples[0], singular.samples.at(-1)])
        assert.ok(distance(end.p, [1, 0, 0]) < 1e-5)
      const joined = run(2, 1.01, h, side)
      assert.deepEqual(joined.ends, ['closed'])
      assert.ok(joined.samples.some((s) => s.p[2] * side < -0.98))
    }
})
test('Viviani blow-down visits the same spatial point with orthogonal tangents', () => {
  const m = model(2, 1)
  const { samples, ends } = trace(vivianiLift, m.seed, { step: 0.08, sections: [-2, 0, 2] })
  assert.deepEqual(ends, ['closed'])
  const projected = samples.map(blowDown)
  for (const { p, t } of projected) check(m.pair, p, t)
  const hits = projected.filter((s) => distance(s.p, [1, 0, 0]) < 1e-9)
  assert.equal(hits.length, 2)
  assert.ok(Math.abs(dot(hits[0].t, hits[1].t)) < 1e-9)
})
test('reject singular systems and honor the step budget', () => {
  const { pair, seed } = model(2, 1)
  assert.equal(correct(pair, [1, 0, 0], [0, 1, 0]), null)
  assert.throws(() => trace(pair, [1, 0, 0], { step: 0.1 }), /regular seed/)
  assert.deepEqual(trace(pair, seed, { step: 0.1, budget: 2 }).ends, ['budget', 'budget'])
})
