import { experiment } from './author.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { square, one, zero, medium } from './elliptic.ts'
import { compose, operator, scalar } from './operator.ts'
import { sine } from '../../../demos/laplacian/sine.ts'
import { space, scalar as formula, prepare } from 'kit/math/functions'

const close = (x, y, t = 1e-11) => assert.ok(Math.abs(x - y) < t, x + ' vs ' + y)
const probes = [
  { x: 0.312, y: 0.46, weight: 0.7 },
  { x: 0.578, y: 0.793, weight: 0.3 },
]
const m = { k: (x, y) => 1 + x * y, f: (x, y) => 1 + 0.3 * x - 0.4 * y }
const d = { k: (x, y) => 0.4 + Math.cos(2 * x + y), f: (x, y) => 0.5 - x * y }
function move(a) {
  return { k: (x, y) => m.k(x, y) + a * d.k(x, y), f: (x, y) => m.f(x, y) + a * d.f(x, y) }
}

test('a field returned by one solve survives workspace reuse and 10000 probes', () => {
  const grid = square(32)
  let evaluations = 0
  const u = grid.solve({
    k: one,
    f: (x, y) => {
      evaluations++
      return x * y
    },
  })
  const snapshot = u(0.31, 0.7)
  for (let i = 0; i < 10000; i++) assert.ok(Number.isFinite(u(i / 10000, 0.48)))
  assert.equal(grid.stats().solves, 1)
  assert.equal(evaluations, 31 ** 2)
  grid.solve(m)
  assert.equal(u(0.31, 0.7), snapshot)
  assert.equal(u(1, 0.8), 0)
  assert.throws(() => u(-1, 0.2), RangeError)
  assert.throws(() => square(32).observe(probes)(u), TypeError)
})

test('weighting and adjoint with different source and conductivity perturbations', () => {
  const grid = square(32)
  const L = grid.response(probes).linearize(m)
  assert.equal(grid.stats().solves, 1)
  const c = L.pull(1)
  assert.equal(grid.stats().solves, 2)
  const rate = medium.pair(c, d)
  assert.equal(grid.stats().solves, 2)
  close(c.k(d.k), L.push({ k: d.k, f: zero }))
  close(c.f(d.f), L.push({ k: zero, f: d.f }))
  close(rate, L.push(d))
  close(c.k(m.k), -L.value)
  close(c.f(m.f), L.value)
  close(L.pull(-3).k(d.k), -3 * c.k(d.k))
  const J = grid.response(probes)
  const errors = [0.04, 0.02, 0.01, 0.005, 0.0025].map((h) => Math.abs(J(move(h)) - L.value - h * rate))
  for (let i = 1; i < errors.length; i++) assert.ok(errors[i - 1] / errors[i] > 3.8)
  const eps = 1e-5
  close(rate, (J(move(eps)) - J(move(-eps))) / (2 * eps), 1e-9)
})

test('analytic parameter → functions → PDE → scalar uses one adjoint', () => {
  const family = operator(scalar, medium, move, (a) => ({
    value: move(a),
    push: (b) => ({ k: (x, y) => b * d.k(x, y), f: (x, y) => b * d.f(x, y) }),
    pull: (c) => medium.pair(c, d),
  }))
  const grid = square(32)
  const J = compose(grid.response(probes), family)
  const L = J.linearize(0.1)
  const derivative = L.pull(1)
  assert.equal(grid.stats().solves, 2)
  close(derivative, L.push(1))
  close(derivative, (J(0.10001) - J(0.09999)) / 0.00002, 1e-9)
})

test('two inverse operators compose with no resampling, including the dual maps', () => {
  const grid = square(32)
  const A = grid.inverse(m.k),
    B = grid.inverse((x, y) => 1.4 - x / 2)
  const u = grid.project(m.f),
    v = grid.project(d.f)
  const before = grid.stats()
  const J = compose(grid.observe(probes), compose(B, A))
  const L = J.linearize(u)
  assert.equal(grid.stats().solves, 2)
  const load = L.pull(1)
  assert.equal(grid.stats().solves, 4)
  assert.equal(before.samples, grid.stats().samples)
  close(load(v), L.push(v))
  close(load(v), grid.integral(grid.density(load), v))
  close(L.value, J(u))
  assert.throws(() => compose(A, square(32).inverse(one)), /spaces/)
})

test('analytic formula as load, exact discrete eigenmode and continuum refinement', () => {
  const D = space('square', 2)
  const mode = formula(D, (x, y) => x.mul(Math.PI).sin().mul(y.mul(Math.PI).sin()))
  const run = prepare(mode),
    inout = new Float64Array(2),
    out = new Float64Array(1)
  const f = (x, y) => {
    inout.set([x, y])
    run(inout, out)
    return out[0]
  }
  let previous
  for (const n of [8, 16, 32, 64]) {
    const grid = square(n)
    const u = grid.solve({ k: one, f })
    const w = n + 1,
      load = new Float64Array(w * w)
    for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) load[j * w + i] = f(i / n, j / n) / n ** 2
    const exact = new Float64Array(w * w)
    sine(n).apply(load, exact)
    close(u(0.5, 0.5), exact[((w + 1) * n) / 2])
    close(u(0.5, 0.5), 1 / (8 * n * n * Math.sin(Math.PI / (2 * n)) ** 2))
    const error = Math.abs(u(0.5, 0.5) - 1 / (2 * Math.PI ** 2))
    if (previous) assert.ok(previous / error > 3.99)
    previous = error
  }
})

test('snapshot captures parameters, failed solves remain distinguishable', () => {
  let scale = 1
  const grid = square(16)
  const L = grid.response(probes).linearize({ k: () => scale, f: one })
  scale = 2
  close(L.value, -L.pull(1).k(one))
  assert.throws(() => grid.solve({ k: zero, f: one }), RangeError)
  assert.throws(() => square(16, { limit: 0 }).solve(m), /Unresolved/)
  assert.throws(() => grid.solve.linearize(m).pull(() => 1), /load/)
  assert.equal(grid.solve({ k: one, f: zero })(0.5, 0.5), 0)
})

test('formula family becomes a field and composes with material, PDE and sensor', () => {
  const { grid, conductivity, temperature, response, sensor } = experiment(32)
  const p = 0.4
  const K = conductivity.linearize(p)
  close(K.value(0.2, 0.3), Math.exp(0.06 * p))
  close(K.push(1)(0.2, 0.3), 0.06 * Math.exp(0.06 * p))
  const T = temperature.linearize(p)
  const read = sensor.linearize(T.value)
  const fromPull = T.pull(read.pull(1))
  const du = T.push(1)
  close(du(0.312, 0.46) * 0.7 + du(0.578, 0.793) * 0.3, fromPull)
  const before = grid.stats().solves
  const L = response.linearize(p)
  close(L.pull(1), fromPull)
  assert.equal(grid.stats().solves - before, 2)
  const h = 1e-5
  close(fromPull, (response(p + h) - response(p - h)) / (2 * h), 1e-9)
})

test('a moving probe needs both the field variation and the spatial derivative', () => {
  const { temperature, grid } = experiment(32)
  const p = 0.4,
    L = temperature.linearize(p)
  const x = (a) => 0.17 + a * 0.2,
    y = (a) => 0.57 - a * 0.17
  const [ux, uy] = grid.spatial(L.value, x(p) + 0.003, y(p))
  const rate = L.push(1)(x(p) + 0.003, y(p)) + 0.2 * ux - 0.17 * uy
  const read = (a) => temperature(a)(x(a) + 0.003, y(a))
  const h = 1e-5
  close(rate, (read(p + h) - read(p - h)) / (2 * h), 1e-8)
  assert.throws(() => grid.spatial(L.value, 0.25, 0.3), /open cell/)
})
