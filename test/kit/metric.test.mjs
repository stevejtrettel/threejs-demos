import assert from 'node:assert/strict'
import test from 'node:test'
import { chart, chartPath, inducedMetric, interval, lift, metric, graphFrame } from 'kit/math'
import {
  chartPathFromFormula,
  compose,
  formula,
  metricFromFormula,
  real,
  space,
  surfaceFromFormula,
} from 'kit/math/functions'
import { c, g, guide, position, ray, sphere, state, trace } from './types/latitude.ts'

function near(a, b, tolerance = 1e-10) {
  assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`)
}
const uv = sphere.formula.source
const forms = space('E,F,G', 3)
const D = sphere.domain
const tau = 2 * Math.PI

test('a latitude transports the east vector south, producing a drawable unit speed meridian', () => {
  const v = Math.asin(1 / 4)
  near(g.frame(1, v).K, 1)
  near(guide.length, tau * Math.cos(v))
  near(guide.turn, -Math.PI / 2)
  near(g.arcLength(c), guide.length)
  near(guide.atDistance(guide.length / 2).t, Math.PI)
  near(state[1], v - 0.25)
  near(position[2], Math.sin(v - 0.25))
  near(g.arcLength(ray.curve), 0.5)
  near(ray.curve.at(0.25).velocity[1], -1)
  near(trace.evaluate(0.5)[2], Math.sin(v - 0.5))
  const cylinder = metricFromFormula(
    D,
    formula(uv, forms, () => [1, 0, 1]),
  )
  near(cylinder.arcLength(c), tau)
  near(cylinder.transport(c).turn, 0)
})

test('a common chart rectangle does not identify reversed formula coordinates', () => {
  const vu = space('latitude, longitude', 2)
  const line = formula(real, vu, t => [t, 0])
  const path = chartPathFromFormula([0, 1], D, line)
  const flat = metricFromFormula(
    D,
    formula(vu, forms, () => [1, 0, 1]),
  )
  assert.throws(() => lift(sphere, path), /coordinate spaces/)
  assert.throws(() => g.arcLength(path), /coordinate spaces/)
  assert.throws(() => flat.transport(c), /coordinate spaces/)
  assert.throws(() => lift(sphere, flat.geodesic([0, 0], 0, 0.5).curve), /coordinate spaces/)
  assert.throws(() => flat.arcLength(ray.curve), /coordinate spaces/)

  const swap = formula(vu, uv, (v, u) => [u, v])
  const corrected = chartPathFromFormula([0, 1], D, compose(swap, line))
  near(lift(sphere, corrected).evaluate(0.5)[2], Math.sin(0.5))
})

test('nonorthogonal graph metric matches the immersion, including connection and curvature', () => {
  const X = surfaceFromFormula(
    D,
    formula(uv, space('ambient', 3), (u, v) => [
      u,
      v,
      u.square().mul(0.5).add(u.mul(v)).sub(v.square()),
    ]),
  )
  const h = inducedMetric(X)
  const intrinsic = metricFromFormula(
    D,
    formula(uv, forms, (u, v) => {
      const p = u.add(v),
        q = u.sub(v.mul(2))
      return [p.square().add(1), p.mul(q), q.square().add(1)]
    }),
  )
  for (const [u, v] of [
    [0, 0],
    [0.7, -0.4],
    [-0.1, 0.55],
  ]) {
    const a = h.frame(u, v),
      b = intrinsic.frame(u, v)
    for (const key of ['A', 'B', 'C', 'omegaU', 'omegaV', 'K']) near(a[key], b[key])
    near(b.K, -3 / (1 + (u + v) ** 2 + (u - 2 * v) ** 2) ** 2)
  }
  const p = chartPathFromFormula(
    [0, 1],
    D,
    formula(real, uv, t => [t, t.square().mul(0.4)]),
  )
  near(h.transport(p).turn, intrinsic.transport(p).turn)
  const q = intrinsic.geodesic([0, 0], 0.4, 0.7)
  near(h.arcLength(q.curve), 0.7)
})

test('plain paths work with a frame field, including stationary points for length', () => {
  const flat = metric(D, () => graphFrame(0, 0, 0, 0, 0))
  const path = {
    chart: D,
    domain: interval(0, 1),
    at(t) {
      return { point: [t * t, 0], velocity: [2 * t, 0] }
    },
  }
  near(flat.arcLength(path), 1)
  assert.throws(() => flat.transport(path), /regular/)
  const stopped = chartPath([0, 1], D, () => ({ point: [1, 0], velocity: [0, 0] }))
  near(flat.arcLength(stopped), 0)
  const ray = flat.geodesic([0, 0], 0, 2, { bounds: chart([-0.2, 1], [-0.5, 0.5]) })
  near(ray.length, 1)
  near(ray.curve.domain.b, ray.length)
  near(ray.curve.evaluate(ray.length)[0], 1)
})

test('wrong charts, domain exits and invalid geometry fail explicitly', () => {
  const foreign = chartPath([0, 1], chart(D.u, D.v), t => ({ point: [t, 0], velocity: [1, 0] }))
  assert.throws(() => g.arcLength(foreign), /Different coordinate charts/)
  assert.throws(() => g.transport(foreign), /Different coordinate charts/)
  assert.throws(() => lift(sphere, foreign), /different charts/)
  assert.throws(() => c.at(-1), /outside/)
  assert.throws(() => ray.curve.evaluate(1), /outside/)
  assert.throws(() => g.frame(0, 2), /outside/)
  const bad = chartPath([0, 1], D, t => ({ point: [t, 0], velocity: [NaN, 0] }))
  assert.throws(() => g.arcLength(bad), /nonfinite/)
  const escaped = chartPath([0, 1], D, t => ({ point: [t, 2], velocity: [1, 0] }))
  assert.throws(() => escaped.at(0.5), /outside/)
  for (const F of [1, 2]) {
    const singular = metricFromFormula(
      D,
      formula(uv, forms, () => [1, F, 1]),
    )
    assert.throws(() => singular.frame(0, 0), /nonfinite|Invalid surface frame/)
  }
  assert.throws(
    () =>
      metricFromFormula(
        D,
        formula(real, uv, t => [t, t]),
      ),
    /Expected/,
  )
  assert.throws(() => chartPathFromFormula([0, 1], D, sphere.formula), /Expected/)
})

test('a metric built from a fixed input preserves an earlier ray across edits', () => {
  function stretched(A) {
    return metric(D, () => ({ A, B: 0, C: 1, omegaU: 0, omegaV: 0, K: 0 }), uv)
  }
  const input = { scale: 1 }
  const before = stretched(input.scale).geodesic([0, 0], 0, 1)
  input.scale = 2
  const after = stretched(input.scale).geodesic([0, 0], 0, 1)
  for (const [ray, speed] of [
    [after, 0.5],
    [before, 1],
  ]) {
    near(ray.curve.evaluate(0.5)[0], 0.5 * speed)
    near(ray.curve.at(0.5).velocity[0], speed)
  }
})

test('drawing a recorded geodesic needs no further metric evaluations', async () => {
  const { tube } = await import('kit/three')
  let evaluations = 0
  const flat = metric(D, () => {
    evaluations++
    return graphFrame(0, 0, 0, 0, 0)
  })
  const { curve } = flat.geodesic([0, 0], 0, 1)
  const before = evaluations
  const drawing = tube(lift(sphere, curve), { segments: 32 })
  try {
    assert.ok(drawing.geometry.attributes.position.array.every(Number.isFinite))
    assert.equal(evaluations, before)
  } finally {
    drawing.dispose()
  }
})
