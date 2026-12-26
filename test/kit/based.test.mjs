import assert from 'node:assert/strict'
import test from 'node:test'
import { chart, chartPath, inducedMetric, lift, metric, surface } from 'kit/math'
import {
  action,
  chartOn,
  chartPathFromFormula,
  compose,
  covector,
  evaluate,
  evaluateAt,
  formula,
  linearizeAt,
  metricAt,
  metricFromFormula,
  pair,
  point,
  real,
  scalar,
  space,
  surfaceFromFormula,
  tangent,
  velocityAt,
} from 'kit/math/functions'

const uv = space('u,v', 2),
  xyz = space('ambient', 3)
const D = chartOn(uv, [-2, 2], [-2, 2])
const X = formula(uv, xyz, (u, v) => [u, v, u.mul(v)])
const saddle = surfaceFromFormula(D, X)
const g = inducedMetric(saddle)
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' vs ' + y)

test('a saddle differential and its dual share their exact base points', () => {
  const p = D.point([1, 2])
  const v = tangent(p, [3, -1])
  const L = linearizeAt(X, p)
  const dz = covector(L.value, [0, 0, 1])
  const w = L.push(v),
    dh = L.pull(dz)
  assert.equal(w.at, L.value)
  assert.equal(dh.at, p)
  assert.deepEqual(L.value.coordinates, [1, 2, 2])
  assert.deepEqual(w.components, [3, -1, 5])
  assert.deepEqual(dh.components, [2, 1])
  near(pair(dz, w), pair(dh, v))
  const height = scalar(xyz, (_x, _y, z) => z)
  const H = linearizeAt(height, L.value)
  const h = linearizeAt(compose(height, X), p)
  near(H.push(w).components[0], h.push(v).components[0])
  near(pair(h.pull(covector(h.value, [1])), v), 5)
  const M = metricAt(g, p)
  near(pair(M.lower(v), v), 35)
  const gradient = M.raise(dh)
  near(gradient.components[0], 2 / 6)
  near(gradient.components[1], 1 / 6)
  near(pair(M.lower(gradient), v), 5)
})

test('point identity survives neither a fresh construction nor a coincident image', () => {
  const p = D.point([1, 0]),
    q = D.point([1, 0])
  const L = linearizeAt(X, p)
  const a = covector(p, [2, 1]),
    v = tangent(p, [1, 2])
  assert.throws(() => L.push(a), /tangent/)
  assert.throws(() => L.pull(tangent(L.value, [0, 0, 1])), /covector/)
  assert.throws(() => pair(v, a), /covector/)
  assert.throws(() => pair(a, tangent(q, [1, 2])), /base point/)
  assert.throws(() => metricAt(g, p).raise(covector(q, [2, 1])), /base point/)
  assert.throws(() => L.push(tangent(q, [1, 2])), /base point/)
  assert.throws(() => linearizeAt(X, a), /point/)
  assert.throws(() => evaluateAt(X, point(space('u,v', 2), [1, 0])), /space/)
  const fold = formula(uv, uv, (u, v) => [u.square(), v])
  const left = linearizeAt(fold, D.point([-1, 0])),
    right = linearizeAt(fold, p)
  assert.deepEqual(left.value.coordinates, right.value.coordinates)
  assert.throws(() => left.pull(covector(right.value, [1, 0])), /base point/)
})

test('a chart restriction checks bounds independently of the coordinate convention', () => {
  const smaller = chartOn(uv, [0, 0.5], [0, 0.5])
  const vu = space('v,u', 2)
  const wrong = chartOn(vu, D.u, D.v)
  assert.throws(() => smaller.point([1, 0]), /outside/)
  assert.throws(() => surfaceFromFormula(wrong, X), /coordinate spaces/)
  assert.throws(
    () =>
      chartPathFromFormula(
        [0, 1],
        wrong,
        formula(real, uv, t => [t, 0]),
      ),
    /coordinate spaces/,
  )
  assert.throws(
    () =>
      metricFromFormula(
        wrong,
        formula(uv, xyz, () => [1, 0, 1]),
      ),
    /coordinate spaces/,
  )
  assert.throws(() => metricAt(g, wrong.point([0, 0])), /space/)
  assert.throws(
    () => metricAt(inducedMetric(surfaceFromFormula(smaller, X)), D.point([1, 0])),
    /outside/,
  )
  const p = smaller.point([0.25, 0.25])
  near(evaluateAt(X, p).coordinates[2], 0.0625)
  near(pair(metricAt(g, p).lower(tangent(p, [1, 0])), tangent(p, [1, 0])), 1.0625)
  assert.throws(() => chartOn(real, [0, 1], [0, 1]), /two/)
})

test('a chart path and a retained ray supply velocities to the immersion', () => {
  const diagonal = chartPath([0, 1], D, t => ({ point: [t, t], velocity: [1, 1] }))
  const v = velocityAt(diagonal, 0.5)
  assert.throws(() => velocityAt(diagonal, 2), /outside/)
  assert.deepEqual(linearizeAt(X, v.at).push(v).components, [1, 1, 1])
  const ray = g.geodesic([0, 0], Math.PI / 4, 0.5)
  const w = velocityAt(ray.curve, 0.2)
  near(pair(metricAt(g, w.at).lower(w), w), 1)
  const plane = surface(D, (u, v) => [u, v, 0])
  near(lift(plane, ray.curve).evaluate(0.2)[0], w.at.coordinates[0])
  const unbound = chartPath([0, 1], chart(D.u, D.v), diagonal.at)
  assert.throws(() => velocityAt(unbound, 0.5), /coordinate space/)
  assert.throws(() => metricAt(metric(unbound.chart, g.frame), v.at), /coordinate space/)
})

test('points and components own finite snapshots and a value alone supplies no differential', () => {
  const data = Float64Array.of(1, 2)
  const p = point(uv, data),
    v = tangent(p, data)
  data.fill(8)
  assert.deepEqual(p.coordinates, [1, 2])
  assert.deepEqual(v.components, [1, 2])
  assert.throws(() => {
    v.components[0] = 0
  }, TypeError)
  assert.throws(() => tangent(p, [1]), RangeError)
  assert.throws(() => covector(p, [0, Infinity]), RangeError)
  const kink = {
    source: uv,
    target: real,
    run(x, out) {
      out[0] = Math.abs(x[0] - 1)
    },
  }
  near(evaluateAt(kink, p).coordinates[0], 0)
  assert.throws(() => linearizeAt(kink, p), /unavailable/)
})

test('raw derivative components cannot compose as points by accident', () => {
  const f = scalar(uv, (x, y) => x.square().add(y))
  const observable = scalar(uv, (x, y) => x.mul(y))
  const pull = action(f, 'pull')
  assert.deepEqual([...evaluate(pull, [3, 2, 1])], [6, 1])
  assert.throws(() => compose(observable, pull), /spaces/i)
  assert.throws(
    () =>
      compose(
        observable,
        action(
          formula(uv, uv, (x, y) => [x, y]),
          'push',
        ),
      ),
    /spaces/i,
  )
})

test('a nonlinear coordinate change preserves dual pairing and the saddle metric', () => {
  // (s,t) ↦ (u,v) = (s,t+s²). Compare Jᵀ g J with the reparametrized immersion.
  const st = space('s,t', 2)
  const W = chartOn(st, [-1, 1], [-1, 1])
  const change = formula(st, uv, (s, t) => [s, t.add(s.square())])
  const Y = surfaceFromFormula(W, compose(X, change))
  const p = W.point([0.5, 0.25])
  const J = linearizeAt(change, p)
  const A = metricAt(inducedMetric(Y), p)
  const B = metricAt(g, J.value)
  for (const components of [
    [1, 0],
    [0, 1],
    [-0.7, 0.4],
  ]) {
    const v = tangent(p, components)
    const w = J.push(v)
    const a = A.lower(v)
    const pulled = J.pull(B.lower(w))
    near(pulled.components[0], a.components[0])
    near(pulled.components[1], a.components[1])
    near(pair(pulled, v), pair(B.lower(w), w))
    const recovered = A.raise(pulled)
    near(recovered.components[0], components[0])
    near(recovered.components[1], components[1])
  }
})

test('lowering and raising need only a metric factor, read once per base', () => {
  let calls = 0
  const p = D.point([0, 0])
  const M = metricAt(
    {
      chart: D,
      frame() {
        calls++
        return { A: 2, B: 1, C: 3 }
      },
    },
    p,
  )
  const a = M.lower(tangent(p, [1, -1]))
  assert.deepEqual(a.components, [2, -8])
  assert.deepEqual(M.raise(a).components, [1, -1])
  assert.equal(calls, 1)
  assert.throws(() => metricAt({ chart: D, frame: () => ({ A: 2, B: 0, C: 0 }) }, p), /metric/)
})
