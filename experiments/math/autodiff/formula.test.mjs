import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formula,
  space,
  compose,
  action,
  partial,
  jacobian,
  compile,
  evaluate,
  emit,
  compileLinearization,
  taylor,
} from 'kit/math/functions'
import { planarThreeBody } from '../../../kit/subjects/three-body/planar.ts'
import { jet } from './jets.mjs'
import { orbit, kepler } from './examples.ts'
import { Dop853 } from '../../../kit/math/integrate/dop853.ts'
import { integrate } from '../../../kit/math/integrate/integrate.ts'
import {
  real,
  time,
  chart,
  saddle,
  torus,
  geometry,
  gravity,
  objective,
  lifted,
  threeBody,
  surfaceExpansion,
  hessianAction,
  differential,
} from './examples.ts'

const vec = (...values) => Float64Array.from(values)
function near(a, b, tol = 1e-12) {
  assert.equal(a.length, b.length)
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= tol * Math.max(1, Math.abs(b[i])), x + ' vs ' + b[i]))
}
function call(run, x, size) {
  const out = new Float64Array(size)
  run(Float64Array.from(x), out)
  return out
}
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)

test('composition, intermediate chart identity, coercion and build-only work', () => {
  let builds = 0
  const f = formula(time, real, (x) => {
    builds++
    return [x.sin().add(x.sin())]
  })
  assert.equal(f.nodes.length, 3)
  near(evaluate(f, [0.5]), [2 * Math.sin(0.5)])
  near(evaluate(f, [0.6]), [2 * Math.sin(0.6)])
  assert.equal(builds, 1)
  near(evaluate(lifted, [2]), [2, 4, 8])
  near(evaluate(partial(partial(lifted, 0), 0), [2]), [0, 2, 12])
  assert.throws(() => compose(f, f), TypeError)
  assert.throws(() => formula(time, real, (x) => [x * x]), TypeError)
  assert.throws(() => formula(time, real, (x) => [x, x]), RangeError)
})

test('reverse accumulation with duplicate outputs, inactive input and constant', () => {
  const dup = formula(chart, space('outputs', 3), (x, y) => [x, x, 3])
  const point = [2, 3],
    w = [3, -1, 7]
  near(evaluate(action(dup, 'pull'), [...point, ...w]), [2, 0])
  near(call(compileLinearization(dup)(vec(...point)).pull, w, 2), [2, 0])
  near(evaluate(jacobian(dup, 'push'), point), [1, 0, 1, 0, 0, 0])
  near(evaluate(jacobian(dup, 'pull'), point), [1, 0, 1, 0, 0, 0])
})

test('gravity value, push and pull, durable snapshots, emitted modules', async () => {
  const x = vec(3, 4, 2),
    v = vec(0.3, -0.7, 0.6),
    w = vec(2, 1)
  const at = compileLinearization(gravity)
  const L = at(x)
  x.fill(1)
  at(x)
  x.set([3, 4, 2])
  const dv = call(L.push, v, 2),
    dw = call(L.pull, w, 3)
  near(L.value, [6 / 125, 8 / 125])
  near([dot(w, dv)], [dot(v, dw)])
  const J = evaluate(jacobian(gravity, 'push'), x)
  near(J, evaluate(jacobian(gravity, 'pull'), x))
  near(dv, [dot(J.slice(0, 3), v), dot(J.slice(3), v)])
  near(
    dw,
    [0, 1, 2].map((i) => 2 * J[i] + J[i + 3]),
  )
  for (const [mode, seed, result] of [
    ['push', v, dv],
    ['pull', w, dw],
  ]) {
    const f = action(gravity, mode, true)
    const input = [...x, ...seed]
    const run = (await import('data:text/javascript,' + encodeURIComponent(emit(f)))).default
    near(call(run, input, f.target.size), [...L.value, ...result])
    near(evaluate(f, input), [...L.value, ...result])
  }
})

test('Hessian times a direction agrees with the analytic objective m²/(2 r⁴)', () => {
  const x = [1.3, -2, 3],
    v = [0.7, -0.3, 2]
  const [a, b, m] = x,
    r2 = a * a + b * b,
    q = a * v[0] + b * v[1]
  const expected = [a, b].map(
    (t, i) => (-2 * m * m * v[i]) / r2 ** 3 + (12 * m * m * t * q) / r2 ** 4 - (4 * m * v[2] * t) / r2 ** 3,
  )
  expected.push(v[2] / r2 ** 2 - (4 * m * q) / r2 ** 3)
  near(evaluate(hessianAction, [...x, ...v]), expected)
  const j = taylor(objective, 2).at(x)
  near(j.partial(1, 1, 0), [evaluate(partial(differential(objective), 1), x)[0]])
  const along = taylor(objective, 2, 'path').at(x.flatMap((t, i) => [t, v[i], 0]))
  near(along.partial(2), [dot(v, expected)])
})

test('two independent second-order evaluations agree and feed kit geometry', () => {
  const plan = taylor(torus, 2),
    expansion = surfaceExpansion(torus)
  for (const p of [
    [0.4, 0.7],
    [1.3, 2],
    [0, 0],
  ]) {
    near(call(plan.run, p, 18), evaluate(expansion, p))
    const c = Math.cos(p[1])
    near([geometry(torus)(...p).K], [c / (2 + c)])
    near([geometry(saddle)(...p).K], [-1 / (1 + p[0] ** 2 + p[1] ** 2) ** 2])
  }
})

test('degree twelve mixed Taylor recurrence agrees with sparse substitution', () => {
  const f = formula(chart, real, (x, y) => [x.mul(y).exp()])
  const point = [0.1, 0.2],
    j = taylor(f, 12).at(point)
  const ref = jet(({ exp, mul }, [x, y]) => [exp(mul(x, y))], point, 12)
  for (let i = 0; i <= 12; i++) for (let k = 0; k <= 12 - i; k++) near(j.partial(i, k), ref.partial(i, k))
  assert.throws(() => j.partial(7, 6), RangeError)
  assert.throws(() => taylor(f, 10000), RangeError)
})

test('high order curved path through rational, radical and trig operations', () => {
  const f = formula(time, space('three', 3), (x) => [
    x.add(2).square().sqrt(),
    x.add(2).reciprocal().mul(x.add(2)),
    x.sin().square().add(x.cos().square()),
  ])
  const plan = taylor(f, 10, 'path')
  const x = [0.1, 0.2, -0.3, 0, 0, 0.1, 0, 0, 0, 0, 0]
  const j = plan.at(x)
  near(j.coefficient(0), [2.1, 1, 1])
  for (let i = 1; i <= 10; i++) near(j.coefficient(i), [x[i], 0, 0])
})

test('planetary field matches original implementation, translations and step sweep', () => {
  const masses = [3, 4, 5],
    f = threeBody(masses),
    field = planarThreeBody(masses).system
  const x = vec(1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0)
  const rhs = (y) => call((p, out) => field.rhs(0, p, out), y, 12)
  const at = compileLinearization(f)(x)
  near(at.value, rhs(x))
  near(call(at.push, [1, 2, 1, 2, 1, 2, 0, 0, 0, 0, 0, 0], 12), new Float64Array(12))
  const v = x.map((_, i) => Math.sin(i)),
    w = x.map((_, i) => Math.cos(i))
  const dv = call(at.push, v, 12)
  near([dot(w, dv)], [dot(v, call(at.pull, w, 12))])
  near(evaluate(action(f, 'push'), [...x, ...v]), dv)
  const errors = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8].map((h) => {
    const a = rhs(x.map((t, i) => t + h * v[i])),
      b = rhs(x.map((t, i) => t - h * v[i]))
    return Math.max(...dv.map((t, i) => Math.abs(t - (a[i] - b[i]) / (2 * h))))
  })
  assert.ok(Math.min(...errors) < 1e-9)
})

test('value domain and derivative domain can differ', () => {
  const root = formula(time, real, (x) => [x.sqrt()])
  near(evaluate(root, [0]), [0])
  assert.throws(() => compileLinearization(root)(vec(0)), RangeError)
  assert.throws(() => taylor(root, 2).at([0]), RangeError)
  assert.throws(() => evaluate(gravity, [0, 0, 1]), RangeError)
  assert.throws(() => compile(gravity)(vec(1), vec(0, 0)), RangeError)
})

test('Kepler solve with custom implicit rule and formula after it', () => {
  for (const e of [0, 0.6, 0.89]) {
    const x = vec(0.42, e),
      v = vec(0.1, -0.2),
      w = vec(2, 1)
    const L = orbit.linearize(x)
    near(L.value, call(orbit.run, x, 2))
    const dv = call(L.push, v, 2),
      dw = call(L.pull, w, 2)
    near([dot(w, dv)], [dot(v, dw)])
    const shift = (h) =>
      call(
        orbit.run,
        x.map((a, i) => a + h * v[i]),
        2,
      )
    const a = shift(1e-5),
      b = shift(-1e-5)
    near(
      dv,
      a.map((t, i) => (t - b[i]) / 2e-5),
      1e-9,
    )
  }
  assert.throws(() => orbit.linearize(vec(0, 1)), RangeError)
  const id = { source: kepler.target, target: kepler.target, run: (x, out) => out.set(x) }
  assert.equal(compose(id, kepler).linearize, undefined)
})

test('projection and differentiation preserve constituent value domains', () => {
  const f = formula(chart, chart, (x, y) => [x, y.sqrt()])
  const first = formula(chart, real, (x, y) => [x])
  assert.throws(() => evaluate(compose(first, f), [2, -1]), RangeError)
  assert.throws(() => evaluate(partial(f, 0), [2, -1]), RangeError)
})

test('full gravity matrix and both products against analytic blocks and finite differences', () => {
  const x = [0.4, -0.7, 1.1],
    v = [0.7, -0.4, 0.1],
    w = [0.1, 0.8]
  const [a, b, m] = x,
    r = Math.hypot(a, b),
    p = [a, b]
  const J = p.flatMap((u, i) => [
    ...p.map((t, j) => m * ((i === j ? 1 : 0) / r ** 3 - (3 * u * t) / r ** 5)),
    u / r ** 3,
  ])
  near(evaluate(jacobian(gravity), x), J)
  const L = compileLinearization(gravity)(vec(...x))
  const push = call(L.push, v, 2),
    pull = call(L.pull, w, 3)
  near(push, [dot(J.slice(0, 3), v), dot(J.slice(3), v)])
  near(
    pull,
    v.map((_, i) => w[0] * J[i] + w[1] * J[i + 3]),
  )
  function difference(v, h) {
    const shift = (s) =>
      evaluate(
        gravity,
        x.map((u, i) => u + s * v[i]),
      )
    const A = shift(h),
      B = shift(-h)
    return A.map((t, i) => (t - B[i]) / (2 * h))
  }
  const errors = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8].map((h) => {
    const cols = x.map((_, i) =>
      difference(
        x.map((_, j) => Number(i === j)),
        h,
      ),
    )
    const dense = [0, 1].flatMap((i) => cols.map((col) => col[i]))
    const results = [...dense, ...difference(v, h), ...cols.map((c) => dot(w, c))]
    const expected = [...J, ...push, ...pull]
    return Math.max(...results.map((u, i) => Math.abs(u - expected[i])))
  })
  assert.ok(Math.min(...errors) < 1e-8)
})

test('integrate state and one variation with a fused emitted field, check fresh solves', async () => {
  const masses = [3, 4, 5],
    f = threeBody(masses)
  const fused = action(f, 'push', true)
  const run = (await import('data:text/javascript,' + encodeURIComponent(emit(fused)))).default
  const initial = [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0],
    v = initial.map((_, i) => Math.sin(i))
  function end(system, x) {
    const s = integrate(new Dop853(system, { atol: 1e-12, rtol: 1e-12 }), x, { from: 0, to: 1 })
    assert.equal(s.kind, 'complete')
    return s.y
  }
  const final = end({ dimension: 24, rhs: (_, x, out) => run(x, out) }, [...initial, ...v])
  const original = planarThreeBody(masses).system
  near(final.slice(0, 12), end(original, initial), 1e-10)
  const h = 1e-5
  const shift = (s) =>
    end(
      original,
      initial.map((a, i) => a + s * v[i]),
    )
  const a = shift(h),
    b = shift(-h)
  near(
    final.slice(12),
    a.map((t, i) => (t - b[i]) / (2 * h)),
    1e-8,
  )
})
