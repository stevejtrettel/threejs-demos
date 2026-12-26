import assert from 'node:assert/strict'
import test from 'node:test'
import {
  squareGrid,
  poisson,
  sineTransform,
  conjugateGradient,
  reconstruct,
  bilinear,
} from 'kit/math/discrete'
import { solve, prepare, requireComplete } from 'kit/math/problems'
import { mode, source, medium, amplitude } from '../../demos/field-sensor/model.ts'

const near = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
const cg = () => conjugateGradient({ preconditioner: 'sine', tolerance: 1e-12 })
const one = () => 1

test('the exact discrete amplitude and second-order continuum convergence are different checks', () => {
  let last
  for (const n of [8, 16, 32, 64, 128]) {
    const { A, field } = medium(n, 0)
    const { u, report } = field(1)
    const iterative = requireComplete(solve(A.load(source), prepare(A, conjugateGradient())))
    assert.ok(report.residual < 1e-11)
    const error = u.at(n / 2, n / 2) - 1
    near(1 + error, amplitude(n), 1e-13)
    if (last) near(last / error, 4, 0.03)
    last = error
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        near(u.at(i, j), amplitude(n) * mode(i / n, j / n), 1e-13)
        near(iterative.at(i, j), u.at(i, j), 1e-11)
      }
  }
})

test('operator snapshot, manufactured discrete load, independent stencil and retained field', () => {
  const n = 32,
    grid = squareGrid({ intervals: n })
  let contrast = 2,
    samples = 0
  const A = poisson(grid, (x, y) => {
    samples++
    return 1 + contrast * x + y
  })
  assert.equal(samples, 2 * n * (n - 1))
  contrast = -100
  const inverse = prepare(A, cg())
  const known = grid.sample((x, y) => x * (1 - x) * y * (1 - y) * (1 + Math.sin(11 * x * y)))
  const b = A.apply(known)
  const impulse = grid.sample((x, y) => Number(x === 0.25 && y === 0.5))
  const i = 8,
    j = 16,
    k = 2
  let actual = 0
  for (const [a, d] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    actual += (k + (2 * a + d) / (2 * n)) * (known.at(i, j) - known.at(i + a, j + d))
  near(b.pair(impulse), actual, 1e-14)
  near(A.load(one).pair(impulse), 1 / n ** 2, 1e-16)
  const recovered = requireComplete(solve(b, inverse))
  const saved = recovered.coefficients()
  requireComplete(solve(A.load(one), inverse))
  recovered.coefficients().fill(99)
  assert.deepEqual(recovered.coefficients(), saved)
  assert.equal(samples, 2 * n * (n - 1))
  assert.equal(inverse.solves, 2)
  const exact = known.coefficients()
  saved.forEach((v, l) => near(v, exact[l], 1e-11))
})

test('one base solve serves 10,000 probes, with a separate solve per new load or derivative', () => {
  const { inverse, field } = medium(64, 2)
  const base = field(1)
  let sum = 0
  for (let j = 0; j < 100; j++)
    for (let i = 0; i < 100; i++) sum += base.read.evaluate([(i + 0.5) / 100, (j + 0.5) / 100])
  assert.ok(sum > 0)
  assert.equal(inverse.solves, 1)
  const point = [0.33, 0.72]
  near(field(2).read.evaluate(point), 2 * base.read.evaluate(point))
  assert.equal(inverse.solves, 2)
  const { forward, adjoint } = base.sensitivity(point)
  assert.equal(inverse.solves, 4)
  near(forward, adjoint, 1e-11)
  const read = c => medium(64, c).field(1).read.evaluate(point)
  near(forward, (read(2.0001) - read(1.9999)) / 0.0002, 1e-9)
})

test('joint material, forcing and sensor motion against fresh perturbed solves', () => {
  const grid = squareGrid({ intervals: 32 })
  const dk = (x, y) => x - y,
    df = (x, y) => Math.cos(x + 2 * y)
  const material = t => poisson(grid, (x, y) => 1 + x + t * dk(x, y))
  const A = material(0),
    inverse = prepare(A, cg())
  const u = requireComplete(solve(A.load(source), inverse))
  const point = [0.33, 0.72],
    velocity = [0.13, -0.17]
  const sensor = A.sensor(point)
  const rhs = A.variation(u, { source: df, conductivity: dk })
  const forward = sensor.pair(requireComplete(solve(rhs, inverse)))
  const adjoint = rhs.pair(requireComplete(solve(sensor, inverse)))
  near(forward, adjoint, 1e-11)
  const { value, dx, dy } = reconstruct(u, bilinear()).probe(point)
  near(value, sensor.pair(u), 1e-14)
  const motion = dx * velocity[0] + dy * velocity[1]
  assert.ok(Math.abs(motion) > 0.1)
  function observe(t) {
    const B = material(t)
    const b = B.load((x, y) => source(x, y) + t * df(x, y))
    const v = requireComplete(solve(b, prepare(B, cg())))
    return reconstruct(v, bilinear()).evaluate(point.map((x, i) => x + t * velocity[i]))
  }
  const h = 1e-5
  near(forward + motion, (observe(h) - observe(-h)) / (2 * h), 1e-8)
})

test('values and tangential partials survive cell boundaries, normal partials are unspecified', () => {
  const { A, field } = medium(16, 0)
  const { read, u } = field(1)
  const edge = read.probe([0.5, 0.35])
  near(edge.value, A.sensor([0.5, 0.35]).pair(u))
  assert.equal(edge.dx, undefined)
  assert.ok(Number.isFinite(edge.dy))
  assert.ok(read.probe([0.5 - 1e-8, 0.35]).dx > 0)
  assert.ok(read.probe([0.5 + 1e-8, 0.35]).dx < 0)
  assert.equal(read.probe([0.5, 0.5]).dy, undefined)
  assert.equal(A.sensor([1, 0.35]).pair(u), 0)
  assert.equal(read.evaluate([0, 0.35]), 0)
  assert.throws(() => read.evaluate([-0.01, 0]), /Outside/)
  assert.throws(() => u.at(0.35, 4), /Outside/)
})

test('reject stale preparations, foreign fields, masked sine inversion and unsafe inputs', () => {
  const grid = squareGrid({ intervals: 16 })
  const A = poisson(grid),
    B = poisson(grid, () => 2)
  const inverse = prepare(A, sineTransform())
  const u = requireComplete(solve(A.load(one), inverse))
  assert.throws(() => solve(B.load(one), inverse), /different operators/)
  assert.throws(() => B.variation(u, { source: one }), /solution/)
  const other = squareGrid({ intervals: 16 })
  assert.throws(() => A.apply(other.sample(one)), /this grid/)
  const cut = squareGrid({ intervals: 16, exclude: (i, j) => i === 8 && j === 8 })
  const C = poisson(cut)
  assert.throws(() => prepare(C, sineTransform()), /complete/)
  assert.throws(() => prepare(B, sineTransform()), /unit-conductivity/)
  assert.throws(() => solve(C.load(one), inverse), /different operators/)
  const v = requireComplete(solve(C.load(one), prepare(C, cg())))
  assert.equal(v.at(8, 8), 0)
  assert.ok(v.at(7, 8) > 0)
  assert.throws(() => A.sensor([0.3, 0.2]).pair(v), /this grid/)
  assert.throws(() => poisson(grid, () => 0), /conductivity/)
  assert.throws(() => A.load(() => Number.MIN_VALUE), /Unrepresentable/)
  const failed = solve(B.load(one), prepare(B, conjugateGradient({ limit: 0 })))
  assert.equal(failed.kind, 'failed')
  assert.equal(failed.report.residual, 1)
  assert.throws(() => requireComplete(failed), /limit/)
})

test('loose stopping tolerance can defeat duality even when each solve converges', () => {
  const A = poisson(squareGrid({ intervals: 16 }), x => 1 + 10 * x)
  const b = A.load(one),
    c = A.sensor([0.33, 0.72])
  for (const tolerance of [0.1, 1e-11]) {
    const P = prepare(A, conjugateGradient({ preconditioner: 'sine', tolerance }))
    const p = c.pair(requireComplete(solve(b, P))),
      q = b.pair(requireComplete(solve(c, P)))
    const defect = Math.abs((p - q) / p)
    if (tolerance === 0.1) assert.ok(defect > 0.08)
    else assert.ok(defect < 1e-10)
  }
})
