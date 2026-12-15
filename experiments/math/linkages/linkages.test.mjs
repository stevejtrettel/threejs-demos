import test from 'node:test'
import assert from 'node:assert/strict'
import { compose, evaluate, formula, linearize, scalar, space } from 'kit/math/functions'
import { linkage } from './graph.ts'
import { levelSet } from './implicit.ts'
import { coupled, octa, platform, web } from './examples.ts'
import { dot, factor, max } from './rows.ts'

const near = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) <= tol * (1 + Math.abs(b)), a + ' vs ' + b)
function same(x, y, tol) {
  assert.equal(x.length, y.length)
  x.forEach((a, i) => near(a, y[i], tol))
}
const add = (x, v, h = 1) => x.map((z, i) => z + h * v[i])
const direction = (n) => Float64Array.from({ length: n }, (_, i) => Math.sin(i + 1))
function lengths(graph, points) {
  return graph.bars.map(([a, b]) => Math.hypot(...points[a].map((x, i) => x - points[b][i])))
}
function verify(graph, M, x) {
  const points = M.unpack(x)
  for (const p of graph.pins) assert.deepEqual(points[p], graph.points[p])
  same(lengths(graph, points), lengths(graph, graph.points), 2e-11)
}

test('pivoted row solve, kernel and transpose with dependent, scaled and reordered equations', () => {
  const rows = [
    [1, 0, 2, 1],
    [5, 0, 10, 5],
    [0, -2, 1, 0],
  ].map((x) => Float64Array.from(x))
  const A = factor(rows)
  assert.equal(A.rank, 2)
  assert.equal(A.active[0], 1)
  const [u, v] = A.kernel()
  near(dot(u, v), 0)
  near(dot(v, v), 1)
  for (const row of rows) near(dot(row, v), 0)
  const b = Float64Array.of(1, 5, -0.3),
    x = A.solve(b),
    y = direction(4)
  same(
    rows.map((r) => dot(r, x)),
    b,
  )
  near(dot(u, x), 0)
  near(dot(y, x), dot(A.transpose(y), b))
  const tiny = [Float64Array.of(1, 0), Float64Array.of(1, 1e-12)]
  assert.equal(factor(tiny).rank, 1)
  assert.equal(factor(tiny, 1e-14).rank, 2)
})

test('same graph and same nullity, different obstruction, plus a symmetry-breaking perturbation', () => {
  const F = linkage(octa()),
    B = linkage(octa('locked')),
    G = linkage(octa('generic'))
  for (const M of [F, B]) {
    const A = M.inspect(M.seed)
    assert.equal(A.rank, 8)
    assert.equal(A.basis.length, 1)
    assert.throws(() => M.chart(M.seed), /Dependent/)
    const { stress, work, gap } = A.second(A.basis[0])
    const J = linearize(M.constraints, M.seed)
    near(max(J.pull(stress)), 0)
    near(Math.abs(work), gap)
    if (M === B) {
      assert.ok(gap > 4)
      assert.throws(() => M.chart(M.seed, { probeDependencies: true }), /Second-order/)
    } else near(gap, 0)
  }
  assert.equal(G.inspect(G.seed).rank, 9)
  assert.throws(() => G.chart(G.seed), /No infinitesimal/)
})

test('Bricard flex preserves the omitted bar and a sixth-order path predicts a fresh solve', () => {
  const graph = octa(),
    M = linkage(graph)
  const C = M.chart(M.seed, { probeDependencies: true })
  const path = C.series(Float64Array.of(1), 6)
  const J = path.observe(M.constraints)
  for (let i = 0; i <= 6; i++) near(max(J.partial(i)), 0, 1e-9)
  for (let i = -10; i <= 10; i++) verify(graph, M, evaluate(C.lift, [i / 20]))
  const probe = M.distances([[0, 3]])
  const y = path.observe(probe)
  assert.ok(Math.abs(y.partial(1)[0]) > 0.1)
  const actual = evaluate(compose(probe, C.lift), [0.1])
  same(y.atOffset([0.1]), actual, 1e-8)
})

test('eight coupled spatial cells have eight dependent equations and two working parameters', () => {
  const graph = coupled(),
    M = linkage(graph)
  const C = M.chart(M.seed, { probeDependencies: true })
  assert.equal(C.dependent, 8)
  assert.equal(C.origin.length, 2)
  const path = C.series(direction(2), 5)
  const J = path.observe(M.constraints)
  for (let i = 0; i <= 5; i++) near(max(J.coefficient(i)), 0)
  for (const u of [
    [0.1, 0.3],
    [-0.3, 0.1],
    [0.5, -0.4],
    [-0.5, -0.4],
  ])
    verify(graph, M, evaluate(C.lift, u))
  const q = Float64Array.of(0.25, -0.15)
  const x = evaluate(C.lift, q)
  const D = M.chart(x, { probeDependencies: true })
  // Two implicit charts and the explicit change between them.
  const change = compose(D.drivers, C.lift)
  const sameMap = compose(D.lift, change)
  const a = linearize(C.lift, q),
    b = linearize(sameMap, q)
  same(a.value, b.value)
  same(a.push(direction(2)), b.push(direction(2)), 1e-9)
  same(a.pull(direction(x.length)), b.pull(direction(x.length)), 1e-9)
})

test('the six leg lengths recover a known rigid motion and its infinitesimal rotation', () => {
  const { model: M, drivers, graph } = platform()
  const C = M.chart(M.seed, { drivers })
  const L = linearize(C.lift, C.origin)
  const theta = 0.035,
    c = Math.cos(theta),
    s = Math.sin(theta)
  const x = M.seed.slice(),
    v = M.seed.slice()
  for (let j = 0; j < x.length; j += 3) {
    const [a, b] = x.slice(j, j + 2)
    x[j] = c * a - s * b + 0.01
    x[j + 1] = s * a + c * b - 0.023
    x[j + 2] += 0.035
    v[j] = -b
    v[j + 1] = a
    v[j + 2] = 0
  }
  const u = evaluate(drivers, x)
  const actual = evaluate(C.lift, u)
  verify(graph, M, actual)
  same(x, actual, 1e-9)
  same(L.push(linearize(drivers, M.seed).push(v)), v)
  const d = direction(6),
    path = C.series(d, 4)
  same(path.observe(drivers).partial(1), d)
  for (let k = 2; k <= 4; k++) near(max(path.observe(drivers).coefficient(k)), 0, 1e-9)
  const wrong = M.distances([
    [0, 6],
    [0, 6],
    [2, 8],
    [3, 9],
    [4, 10],
    [5, 11],
  ])
  assert.throws(() => M.chart(M.seed, { drivers: wrong }), /Singular local coordinates/)
})

test('composed observation, forward, transpose and finite differences at a moved platform pose', () => {
  const { model: M, drivers } = platform()
  const C = M.chart(M.seed, { drivers })
  const sensor = compose(
    scalar(M.position(2).target, (x, y, z) => z.add(x.mul(y))),
    M.position(2),
  )
  const f = compose(sensor, C.lift)
  const u = add(C.origin, direction(6), 0.01)
  const L = linearize(f, u),
    a = L.pull([1]),
    d = direction(6)
  near(dot(a, d), L.push(d)[0])
  for (let i = 0; i < 6; i++) {
    const e = new Float64Array(6)
    e[i] = 1
    const sample = (h) => evaluate(f, add(u, e, h))[0]
    near(a[i], (sample(1e-6) - sample(-1e-6)) / 2e-6, 1e-7)
  }
  same(a, L.pull([1]))
})

test('braced planar networks, through 252 free coordinates', () => {
  for (const n of [8, 16, 32, 64]) {
    const graph = web(n),
      M = linkage(graph)
    const C = M.chart(M.seed)
    assert.equal(C.origin.length, 2)
    const v = direction(2),
      x = evaluate(C.lift, add(C.origin, v, 0.004))
    verify(graph, M, x)
    const A = linearize(C.lift, C.origin),
      a = direction(M.seed.length)
    near(dot(A.push(v), a), dot(A.pull(a), v))
  }
})

test('a regular circle at a bad coordinate, unresolved request, and a non-bar higher-order obstruction', () => {
  const xy = space('xy', 2)
  const circle = levelSet(scalar(xy, (x, y) => x.square().add(y.square()).sub(1)))
  const x = Float64Array.of(1, 0)
  assert.throws(() => circle.chart(x, { drivers: scalar(xy, (u) => u) }), /Singular local coordinates/)
  const C = circle.chart(x, { drivers: scalar(xy, (_u, v) => v) })
  same(evaluate(C.lift, [0.6]), [0.8, 0.6])
  assert.throws(() => evaluate(C.lift, [1.5]), RangeError)
  // y=x^3 and y=0 agree through degree two and split at degree three.
  const tangent = levelSet(formula(xy, space('two curves', 2), (u, v) => [v, v.sub(u.square().mul(u))]))
  const zero = new Float64Array(2)
  const probe = tangent.chart(zero, { probeDependencies: true })
  assert.throws(() => probe.series(Float64Array.of(1), 3), /Incompatible/)
  assert.throws(() => evaluate(probe.lift, [0.2]), RangeError)
})

test('bad graph, bad pose and incompatible fixed bars fail early', () => {
  const graph = octa()
  assert.throws(() => linkage({ ...graph, bars: [[1, 12]] }), /joint/)
  assert.throws(() => linkage({ ...graph, bars: [[1, 1]] }), /loop/)
  assert.throws(() => linkage({ ...graph, lengths: graph.bars.map(() => 1) }), /fixed bar/)
  const M = linkage(graph)
  assert.throws(() => M.inspect(add(M.seed, direction(9), 0.1)), /off the constraint/)
  assert.throws(() => M.inspect(M.seed).second(direction(9)), /linearized/)
})

test('the solid poses preserve every fixed bar at sampled slider positions', async () => {
  const { cases, study } = await import('../../../demos/linkage-flex/model.ts')
  for (const key of Object.keys(cases)) {
    const { limits, sample, blocked } = study(key)
    assert.equal(blocked, key === 'locked')
    for (let i = 0; i < limits.length; i++) {
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        const { actual, linear } = sample(i, t)
        assert.ok(actual < 2e-11)
        if (t === 0) near(linear, 0)
        else assert.ok(linear > 1e-8)
      }
    }
  }
})
