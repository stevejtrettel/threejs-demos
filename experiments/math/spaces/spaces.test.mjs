import test from 'node:test'
import assert from 'node:assert/strict'
import {
  action,
  apply,
  differential,
  emit,
  evaluate,
  formula,
  jet,
  linearize,
  scalar,
  space,
} from 'kit/math/functions'
import { compose as chain } from '../operators/operator.ts'
import { chart, field, map, pairing } from './chart.ts'
import { induced, metric, symmetric } from './metric.ts'
import { heightStudy, pendulum, sphere } from './examples.ts'

function near(a, b, tol = 2e-12) {
  assert.ok(Math.abs(a - b) <= tol * (1 + Math.abs(b)), a + ' vs ' + b)
}
function same(a, b, tol) {
  assert.equal(a.length, b.length)
  a.forEach((x, i) => near(x, b[i], tol))
}

test('the checked map and the fused formula agree on a nonorthogonal overlap', () => {
  const { U, W, transition, height, bentHeight, round, bentRound } = sphere()
  const p = W.point(0.41, -0.12),
    v = p.tangent(-0.43, 0.71)
  const L = transition.linearize(p),
    q = L.value,
    w = L.push(v)
  same(w.xy, [-0.43, 0.71 - 2 * 0.41 * 0.43])
  const f = field(U, height)
  const measured = chain(f, transition)
  const df = measured.linearize(p),
    a = f.linearize(q).pull(1)
  near(measured(p), Math.sin(-0.12 + 0.41 ** 2))
  near(df.push(v), pairing(a, w))
  const alpha = df.pull(1)
  same(alpha.xy, linearize(bentHeight, p.xy).pull([1]))
  same(alpha.xy, L.pull(a).xy)
  const g = bentRound.at(p),
    h = round.at(q)
  same(g.lower(g.raise(alpha)).xy, alpha.xy)
  same(g.raise(g.lower(v)).xy, v.xy)
  same(L.push(g.raise(alpha)).xy, h.raise(a).xy)
  same(L.pull(h.lower(w)).xy, g.lower(v).xy)
  const H = bentRound.hessian(bentHeight)(p)
  same(H(v).xy, L.pull(round.hessian(height)(q)(w)).xy)
  const z = p.tangent(0.32, 1.4)
  near(pairing(H(v), z), pairing(H(z), v))
  near(pairing(H(v), z), -df.value * pairing(g.lower(v), z))
})

test('charts, points, domains and variance are checked independently', () => {
  const { U, W, transition, height, round, bentHeight } = sphere()
  const p = W.point(0.1, 0),
    L = transition.linearize(p),
    q = L.value
  const a = q.covector(1, 2),
    v = p.tangent(0.5, 1)
  assert.throws(() => L.push(q.tangent(0, 1)), /base point/)
  assert.throws(() => L.pull(p.covector(1, 2)), /base point/)
  assert.throws(() => L.push(W.point(0.1, Number.EPSILON).tangent(0.5, 1)), /base point/)
  assert.throws(() => L.push(p.covector(0, 1)), /tangent/)
  assert.throws(() => L.pull(L.push(v)), /covector/)
  assert.throws(() => pairing(a, v), /base point/)
  assert.throws(() => round.at(p), /chart/)
  assert.throws(() => round.at(q).raise(v), /covector/)
  assert.throws(() => field(U, bentHeight), /spaces/)
  assert.throws(() => field(U, height).linearize(q).push(v), /base point/)
  assert.throws(() => U.point(0, Math.PI / 2), /Outside/)
  assert.throws(() => W.point(2, 0), /Outside/)
  assert.throws(() => p.tangent(Infinity, 0), /finite/)
  assert.throws(() => {
    p.xy[0] = 12
  }, TypeError)
  // Equal points constructed separately in the same local sheet are accepted.
  same(L.pull(transition(p).covector(1, 2)).xy, [1.4, 2])
  const V = chart('unrestricted')
  const toU = map(
    V,
    U,
    formula(V.coords, U.coords, (x, y) => [x, y]),
  )
  assert.throws(() => chain(field(U, height), toU).linearize(V.point(0, 2)), /Outside/)
})

test('the same height and point admit different metrics without changing dh', () => {
  const { U, round, flat } = sphere()
  const p = U.point(0.3, Math.PI / 3),
    v = p.tangent(1, 1)
  const f = scalar(U.coords, (x, y) => x.add(y))
  const df = field(U, f).linearize(p)
  const a = df.pull(1)
  same(a.xy, [1, 1])
  same(flat.at(p).raise(a).xy, [1, 1])
  same(round.at(p).raise(a).xy, [4, 1])
  near(df.push(v), 2)
  near(pairing(flat.hessian(f)(p)(v), v), 0)
})

test('straight coordinate lines give opposite signs while both geodesics give -7/8', () => {
  const { W, transition, height, bentHeight, round, bentRound } = sphere()
  const p = W.point(0, Math.PI / 6),
    v = p.tangent(1, 1)
  const L = transition.linearize(p),
    w = L.push(v)
  function second(f, x) {
    const j = jet(f, x, 2)
    return j.partial(2, 0)[0] + 2 * j.partial(1, 1)[0] + j.partial(0, 2)[0]
  }
  near(second(height, L.value.xy), -0.5)
  near(second(bentHeight, p.xy), Math.sqrt(3) - 0.5)
  for (const [g, f, t] of [
    [round, height, w],
    [bentRound, bentHeight, v],
  ]) {
    near(pairing(g.hessian(f)(t.at)(t), t), -7 / 8)
    near(g.series(2)(t).observe(f).partial(2)[0], -7 / 8)
  }
  near(heightStudy().second, -7 / 8)
})

test('two sixth-order series against great circles, including zero speed', () => {
  const { W, transition, height, bentHeight, X, bent, round, bentRound } = sphere()
  const ordinary = round.series(6),
    warped = bentRound.series(6)
  for (const [a, b, x, y] of [
    [0, Math.PI / 6, 1, 1],
    [0.31, -0.4, -0.7, 0.25],
    [-0.6, 0.25, 0.2, 0.3],
    [0.1, 0, 0, 0],
  ]) {
    const p = W.point(a, b),
      v = p.tangent(x, y)
    const L = transition.linearize(p),
      w = L.push(v)
    const A = ordinary(w),
      B = warped(v)
    const init = linearize(X, L.value.xy)
    const velocity = init.push(w.xy)
    const omega2 = velocity.reduce((r, u) => r + u * u, 0)
    const results = [A.observe(X), B.observe(bent), A.observe(height), B.observe(bentHeight)]
    for (let i = 0; i <= 6; i++) {
      const expected = (i % 2 ? velocity : init.value).map((z) => z * (-omega2) ** Math.floor(i / 2))
      same(results[0].partial(i), expected, 2e-10)
      same(results[1].partial(i), expected, 2e-10)
      near(results[2].partial(i)[0], expected[2], 2e-10)
      near(results[3].partial(i)[0], expected[2], 2e-10)
    }
    assert.throws(() => B.observe(height), /chart/)
    near(bentRound.series(1)(v).observe(bentHeight).partial(1)[0], velocity[2])
  }
})

test('the derivative of the tangent map transports both velocity and acceleration', () => {
  const { round, bentRound, change } = sphere()
  const lift = action(change, 'push', true)
  const x = [0.3, 0.2, -0.6, 0.8]
  const L = linearize(lift, x)
  const a = evaluate(bentRound.flow(), x)
  const b = evaluate(round.flow(), L.value)
  same(L.push(a), b)
  // Applying the point Jacobian to acceleration misses the quadratic term.
  const naive = linearize(change, x.slice(0, 2)).push(a.slice(2))
  near(b[3] - naive[1], 2 * x[2] ** 2)
})

test('a singular metric can fail while the function still has a differential', () => {
  const U = chart('fold')
  const X = formula(U.coords, space('plane', 2), (x, y) => [x, y.square()])
  const g = induced(U, X)
  const p = U.point(0, 0)
  const f = scalar(U.coords, (_x, y) => y)
  near(field(U, f).linearize(p).push(p.tangent(0, 1)), 1)
  assert.throws(() => g.at(p), /Singular/)
  assert.throws(() => g.hessian(f)(p), /Singular/)
  assert.throws(() => g.series(3)(p.tangent(0, 1)), /Singular/)
  assert.throws(
    () =>
      metric(
        U,
        formula(U.coords, symmetric, () => [1, 2, 1]),
      ).at(p),
    /indefinite/,
  )
  assert.throws(() => g.at(U.point(0, 1e-14)), /poorly scaled/)
  assert.throws(() => g.series(0), /positive order/)
})

// Independent CPU transcription of demos/double-pendulum/flow.ts.
function reference([a, b, u, v]) {
  const c = Math.cos(a - b),
    s = Math.sin(a - b)
  const f = -2 * Math.sin(a) - s * v * v,
    g = s * u * u - Math.sin(b)
  return [u, v, (f - c * g) / (2 - c * c), (2 * g - c * f) / (2 - c * c)]
}

test('bob positions and potential reproduce the demo field and the compiled kernel', async () => {
  const { dynamics, kinetic, potential, U } = pendulum()
  const { default: run } = await import('data:text/javascript,' + encodeURIComponent(emit(dynamics)))
  const out = new Float64Array(4)
  const series = kinetic.series(4, potential)
  const angles = formula(U.coords, U.coords, (a, b) => [a, b])
  for (let i = 0; i < 128; i++) {
    const state = Float64Array.of(0.17 * i, -0.34 * i, Math.cos(2 * i), Math.sin(i))
    const exact = reference(state)
    same(evaluate(dynamics, state), exact)
    run(state, out)
    same(out, exact)
    const v = U.point(state[0], state[1]).tangent(state[2], state[3])
    const j = series(v).observe(angles)
    same(j.partial(2), exact.slice(2))
    same(j.partial(3), linearize(dynamics, state).push(exact).slice(2))
  }
})

test('energy differential annihilates the dynamics even with unequal masses', () => {
  for (const [m, n] of [
    [1, 1],
    [0.3, 2.7],
    [5, 0.2],
  ]) {
    const { dynamics, kinetic, potential, U } = pendulum(m, n)
    const energy = scalar(dynamics.source, (a, b, u, v) => {
      const [E, F, G] = apply(kinetic.components, a, b)
      return E.mul(u.square())
        .add(F.mul(u).mul(v).mul(2))
        .add(G.mul(v.square()))
        .mul(0.5)
        .add(apply(potential, a, b)[0])
    })
    const dE = differential(energy)
    for (let i = 0; i < 32; i++) {
      const s = [0.1 * i, 0.5 * i, -0.8, 0.7]
      const rhs = evaluate(dynamics, s)
      near(
        evaluate(dE, s).reduce((r, x, j) => r + x * rhs[j], 0),
        0,
      )
      const p = U.point(s[0], s[1])
      const a = field(U, potential).linearize(p).pull(1)
      const force = kinetic
        .at(p)
        .raise(a)
        .xy.map((x) => -x)
      same(evaluate(dynamics, [...p.xy, 0, 0]).slice(2), force)
    }
  }
})
