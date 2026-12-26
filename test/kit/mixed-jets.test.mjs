import test from 'node:test'
import assert from 'node:assert/strict'
import {
  real,
  space,
  formula,
  scalar,
  compose,
  evaluate,
  linearize,
  jet,
  pushJet,
  makeJet,
  series,
  numerical,
  elementEnergy,
  emit,
  partial,
} from 'kit/math/functions'
import { implicitFamily } from 'kit/math/continuation'

function near(x, y, tol = 1e-10) {
  assert.ok(Math.abs(x - y) <= tol * Math.max(1, Math.abs(y)), x + ' vs ' + y)
}
const plane = space('two variables', 2)
const square = scalar(real, x => x.square())
const sqrt = implicitFamily(
  real,
  real,
  scalar(plane, (x, y) => x.square().sub(y)),
).branch([1], [1])

test('nonlinear parameter jets pass through implicit maps away from the seed', () => {
  const input = scalar(plane, (u, v) => u.mul(v).exp().add(u.square()))
  const outer = scalar(real, x => x.sin().mul(2))
  const f = compose(outer, compose(sqrt.lift, input))
  const reference = compose(
    outer,
    compose(
      scalar(real, x => x.sqrt()),
      input,
    ),
  )
  const p = [0.13, -0.27]
  const J = jet(f, p, 6),
    K = jet(reference, p, 6)
  const g = pushJet(outer, pushJet(sqrt.lift, jet(input, p, 6)))
  assert.deepEqual(J.point, p)
  assert.equal(J.source, plane)
  for (let i = 0; i <= 6; i++)
    for (let j = 0; i + j <= 6; j++) {
      near(J.partial(i, j)[0], K.partial(i, j)[0], 2e-8)
      near(g.partial(i, j)[0], K.partial(i, j)[0], 2e-8)
    }
  near(J.atOffset([0.001, -0.002])[0], evaluate(f, [0.131, -0.272])[0])
  near(
    series(f, p, [0.4, -0.7], 5).partial(5)[0],
    series(reference, p, [0.4, -0.7], 5).partial(5)[0],
    2e-8,
  )
  near(jet(compose(square, sqrt.lift), [1], 5).partial(5)[0], 0)
})

test('custom rule receives all nonlinear input terms at a nonzero center', () => {
  const twice = {
    source: real,
    target: real,
    run: (x, out) => {
      out[0] = 2 * x[0]
    },
    pushJet(input) {
      return makeJet(input.source, real, input.point, input.order, (...a) => [
        2 * input.coefficient(...a)[0],
      ])
    },
  }
  const f = compose(square, compose(twice, numerical(square)))
  const r = jet(f, [2], 4)
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(i => r.coefficient(i)[0]),
    [64, 128, 96, 32, 4],
  )
  assert.throws(() => linearize(f, [2]), /unavailable/)
  assert.throws(() => jet({ ...twice, pushJet: () => jet(square, [0], 4) }, [1], 4), /center/)
  assert.throws(
    () =>
      pushJet(
        square,
        jet(
          formula(plane, plane, (u, v) => [u, v]),
          [1, 1],
          1,
        ),
      ),
    /spaces/,
  )
  assert.throws(() => makeJet(real, real, [0], 1, () => [NaN]), /Nonfinite/)
})

test('a solver with one differential supplies a first jet only, and reuses its linearization', () => {
  let calls = 0
  const onlyValue = {
    source: real,
    target: real,
    run(x, out) {
      out[0] = Math.sin(x[0])
    },
  }
  const first = {
    ...onlyValue,
    linearize(x) {
      calls++
      const scale = (v, out) => {
        out[0] = Math.cos(x[0]) * v[0]
      }
      return { value: Float64Array.of(Math.sin(x[0])), push: scale, pull: scale }
    },
  }
  const f = compose(
    first,
    scalar(plane, (x, y) => x.mul(y)),
  )
  near(jet(onlyValue, [1], 0).value[0], Math.sin(1))
  assert.throws(() => jet(onlyValue, [1], 1), /unavailable/)
  const J = jet(f, [1, 2], 1)
  near(J.partial(1, 0)[0], 2 * Math.cos(2))
  near(J.partial(0, 1)[0], Math.cos(2))
  assert.equal(calls, 1)
  assert.throws(() => series(f, [1, 2], [0, 1], 2), /unavailable/)
  assert.throws(() => series(f, [1, 2], [0], 2), /dimension/)
})

test('log has the same domain and coefficient rule in emitted, symbolic, forward and reverse modes', async () => {
  const f = scalar(plane, (x, y) => x.mul(y).add(1).log())
  const run = (await import('data:text/javascript,' + encodeURIComponent(emit(f)))).default
  const out = new Float64Array(1)
  run([2, 3], out)
  near(out[0], Math.log(7))
  near(evaluate(partial(f, 1), [2, 3])[0], 2 / 7)
  near(linearize(f, [2, 3]).pull([1])[0], 3 / 7)
  const J = jet(f, [0, 0], 6)
  near(J.coefficient(2, 2)[0], -0.5)
  near(J.coefficient(3, 3)[0], 1 / 3)
  assert.throws(() => run([-1, 1], out))
  assert.throws(() => jet(f, [-2, 1], 2))
})

test('indexed energy carries nonlinear jets without a full ambient tensor', () => {
  const source = space('mesh', 5000)
  const faces = Uint32Array.of(0, 1, 1, 2, 1, 1)
  const energy = elementEnergy(
    scalar(plane, (x, y) => x.sub(y).square()),
    1,
    source,
    faces,
  )
  faces.fill(0)
  const x = new Float64Array(source.size)
  x.set([1, 2, 4])
  const v = x.map(u => u * u)
  const L = linearize(energy, x),
    J = series(energy, x, v, 4)
  near(evaluate(energy, x)[0], 5)
  near(J.partial(1)[0], L.push(v)[0])
  near(J.coefficient(2)[0], 153)
  near(L.pull([1])[1], -2)
  const bend = makeJet(real, source, [0], 4, k =>
    k === 0 || k === 2 ? x : new Float64Array(source.size),
  )
  near(pushJet(energy, bend).coefficient(4)[0], 5)
  const force = partial(energy, 1)
  near(evaluate(force, x)[0], -2)
  near(series(force, x, v, 1).partial(1)[0], -18)
  near(series(force, x, v, 3).partial(3)[0], 0)
  assert.throws(() => jet(energy, x, 2), /path/)
})

test('partial of a numerical vector map preserves mixed derivatives, pushes and pulls', () => {
  const f = formula(plane, plane, (x, y) => [x.mul(y).exp(), x.square().mul(y.sin())])
  const g = partial(numerical(f), 1)
  const ref = partial(f, 1)
  const p = [0.3, -0.1]
  const L = linearize(g, p)
  const R = linearize(ref, p)
  for (const i of [0, 1]) {
    near(L.value[i], R.value[i])
    near(L.push([2, 3])[i], R.push([2, 3])[i])
    near(L.pull([4, -2])[i], R.pull([4, -2])[i])
    near(evaluate(partial(g, 0), p)[i], evaluate(partial(ref, 0), p)[i])
  }
  const path = formula(plane, plane, (u, v) => [u.square().sub(v), v.mul(u)])
  const J = jet(compose(g, path), p, 4)
  const K = jet(compose(ref, path), p, 4)
  for (let a = 0; a <= 4; a++)
    for (let b = 0; a + b <= 4; b++)
      for (const i of [0, 1]) near(J.partial(a, b)[i], K.partial(a, b)[i])
})

test('partial respects numerical capabilities and axis bounds', () => {
  const { source, target, run, linearize: at, pushJet: propagate } = numerical(square)
  const first = partial({ source, target, run, linearize: at }, 0)
  near(evaluate(first, [3])[0], 6)
  assert.throws(() => linearize(first, [3]), /unavailable/)
  assert.throws(() => partial(first, 0), /unavailable/)
  assert.throws(() => partial({ source, target, run }, 0), /unavailable/)
  assert.throws(() => partial(numerical(square), 1), /axis/)
  const fromJet = partial({ source, target, run, pushJet: propagate }, 0)
  near(evaluate(fromJet, [3])[0], 6)
  near(linearize(fromJet, [3]).pull([3])[0], 6)
})
