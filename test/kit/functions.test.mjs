import test from 'node:test'
import assert from 'node:assert/strict'
import { chart, grid, sample, surfaceGeometry, EvaluationError } from 'kit/math'
import {
  real,
  space,
  formula,
  scalar,
  compose,
  stack,
  evaluate,
  linearize,
  numerical,
  partial,
  differential,
  hessianAction,
  jacobian,
  jet,
  composeJets,
  taylor,
  surfaceFromFormula,
  elementSum,
  emitElementSum,
  emit,
  valueAndGradient,
} from 'kit/math/functions'

const plane = space('chart', 2),
  xyz = space('position', 3)
const saddle = formula(plane, xyz, (u, v) => [u, v, u.mul(v)])
const path = formula(real, plane, t => [t, t.square()])
const height = scalar(xyz, (_x, _y, z) => z)
const lifted = compose(saddle, path)
const close = (a, b) =>
  assert.ok(Math.abs(a - b) < 1e-12 * Math.max(1, Math.abs(b)), a + ' vs ' + b)
const load = async text =>
  (await import('data:text/javascript,' + encodeURIComponent(text))).default

test('one definition supplies a point, push, pull and higher derivatives', () => {
  const L = linearize(saddle, [2, 4])
  assert.deepEqual([...L.value], [2, 4, 8])
  const out = new Float64Array(3)
  assert.equal(L.push([1, 4], out), out)
  assert.deepEqual([...out], [1, 4, 12])
  assert.deepEqual([...L.pull([0, 0, 1])], [4, 2])
  assert.throws(() => L.pull([1, 2]), RangeError)
  const h = compose(height, saddle)
  assert.deepEqual([...evaluate(differential(h), [2, 4])], [4, 2])
  assert.deepEqual([...evaluate(hessianAction(h), [2, 4, 1, 3])], [3, 1])
  assert.deepEqual([...evaluate(partial(lifted, 0), [2])], [1, 4, 12])
  assert.deepEqual([...evaluate(jacobian(saddle, 'pull'), [2, 4])], [1, 0, 0, 1, 4, 2])
})

test('checked differential actions reject overlapping views before writing', () => {
  const square = scalar(real, x => x.square())
  const pair = formula(plane, plane, (x, y) => [x.square(), x.mul(y)])
  for (const asMap of [f => f, numerical]) {
    const L = linearize(partial(asMap(square), 0), [3])
    const seed = Float64Array.of(1)
    assert.deepEqual([...L.push(seed)], [2])
    assert.throws(() => L.push(seed, seed), /overlap/)
    assert.deepEqual([...seed], [1])

    const D = linearize(partial(asMap(pair), 0), [3, 5])
    for (const act of [D.push, D.pull]) {
      const data = Float64Array.of(1, 2, 3, 4)
      const first = data.subarray(0, 2)
      const middle = data.subarray(1, 3)
      const last = data.subarray(2)
      assert.throws(() => act(first, middle), /overlap/)
      assert.throws(() => act(middle, first), /overlap/)
      assert.deepEqual([...data], [1, 2, 3, 4])
      assert.equal(act(first, last), last)
      assert.deepEqual([...data], [1, 2, 2, 2])
    }
  }
})

test('stack shares a source, and repeated terms add in the pull', () => {
  const a = scalar(plane, (x, y) => x.mul(y))
  const f = stack(
    a,
    a,
    scalar(plane, (x, y) => x.add(y)),
  )
  const L = linearize(f, [2, 3])
  assert.deepEqual([...L.value], [6, 6, 5])
  assert.deepEqual([...L.pull([1, 2, 3])], [12, 9])
  assert.throws(() => stack(a, height), TypeError)
})

test('jets have owned centers and coefficients, and compose through nonlinear chart changes', () => {
  const change = formula(plane, plane, (s, t) => [s, t.add(s.square())])
  const p = [2, 3],
    inner = jet(change, p, 5)
  const outer = jet(saddle, inner.value, 3)
  const expected = jet(compose(saddle, change), p, 3)
  p[0] = 888
  inner.value[0] = 999
  const j = composeJets(outer, inner)
  assert.equal(j.order, 3)
  assert.deepEqual(j.point, [2, 3])
  for (let a = 0; a <= 3; a++)
    for (let b = 0; b <= 3 - a; b++) assert.deepEqual(j.partial(a, b), expected.partial(a, b))
  assert.deepEqual([...j.coefficient(2, 0)], [0, 1, 6])
  assert.deepEqual([...j.partial(2, 0)], [0, 2, 12])
  assert.deepEqual(j.atOffset([1, -1]), evaluate(compose(saddle, change), [3, 2]))
  assert.throws(() => j.partial(0, 4), RangeError)
  assert.throws(() => composeJets(jet(saddle, [2, 3], 3), inner), /centers/)
  assert.throws(() => composeJets(inner, outer), /spaces/)
  assert.deepEqual(composeJets(jet(saddle, inner.value, 0), inner).value, j.value)
})

test('path coefficients and full jets agree under substitution', () => {
  const f = scalar(plane, (x, y) => x.mul(y).exp())
  const input = [1, 2, 0.4, 0, 0, 0.2, -1, 0.1, 0.3, 0]
  const arc = taylor(
    formula(plane, plane, (x, y) => [x, y]),
    4,
    'path',
  ).at(input)
  const viaJets = composeJets(jet(f, [1, 0.2], 4), arc)
  const direct = taylor(f, 4, 'path').at(input)
  for (let i = 0; i <= 4; i++) close(viaJets.partial(i)[0], direct.partial(i)[0])
  assert.throws(() => taylor(f, 2, 'unknown'), TypeError)
})

test('formula surfaces share charts with sampling, and give true second partials', () => {
  const D = chart([-1, 1], [-1, 1])
  const patch = surfaceFromFormula(D, saddle)
  assert.equal(patch.domain, D)
  close(surfaceGeometry(patch.partials(0.5, 0.25)).K, -1 / (1 + 0.5 ** 2 + 0.25 ** 2) ** 2)
  const bowl = surfaceFromFormula(
    D,
    formula(plane, xyz, (u, v) => [u, v, u.square().add(v.square())]),
  )
  close(surfaceGeometry(bowl.partials(0, 0)).K, 4)
  assert.throws(() => patch.partials(2, 0), EvaluationError)
  const root = surfaceFromFormula(
    D,
    formula(plane, xyz, (u, v) => [u, v, u.sqrt()]),
  )
  const samples = sample(root, grid(D, { samples: [3, 3] }))
  assert.equal(samples.issues.size, 3)
  assert.ok([...samples.issues.values()].every(e => e.kind === 'nonfinite'))
  assert.throws(() => root.partials(0, 0), RangeError)
  assert.throws(() => surfaceFromFormula(D, path), TypeError)
})

test('mixed composition preserves custom rules and reports missing capabilities', () => {
  const timesTwo = {
    source: real,
    target: real,
    run(x, out) {
      out[0] = 2 * x[0]
    },
    linearize(x) {
      const push = this.run
      return { value: Float64Array.of(2 * x[0]), push, pull: push }
    },
  }
  const f = compose(timesTwo, compose(height, compose(lifted, timesTwo)))
  assert.deepEqual([...evaluate(f, [1])], [16])
  assert.deepEqual([...linearize(f, [1]).pull([1])], [48])
  const opaque = compose({ source: real, target: real, run: timesTwo.run }, f)
  assert.deepEqual([...evaluate(opaque, [1])], [32])
  assert.throws(() => linearize(opaque, [1]), /unavailable/)
})

test('indexed kernel failures identify the local element coordinates', async () => {
  const edge = scalar(plane, (a, b) => a.sub(b).log())
  const indices = Uint32Array.of(1, 0, 0, 2)
  for (const bind of [elementSum(edge, 1), await load(emitElementSum(edge, 1))]) {
    const run = bind(3, indices)
    assert.throws(
      () => run(Float64Array.of(2, 4, 3), new Float64Array(3)),
      error => {
        assert.ok(error instanceof EvaluationError)
        assert.deepEqual(error.problem, {
          kind: 'nonfinite',
          operation: 'log',
          coordinates: [2, 3],
        })
        return true
      },
    )
  }
})

test('indexed sums agree in portable and emitted kernels, including shared indices', async () => {
  const edge = scalar(plane, (a, b) => a.sub(b).square().mul(0.5))
  const indices = Uint32Array.of(0, 1, 1, 2, 1, 1)
  const x = Float64Array.of(1, 3, 6),
    g = new Float64Array(3)
  for (const bind of [elementSum(edge, 1), await load(emitElementSum(edge, 1))]) {
    const run = bind(3, indices)
    assert.equal(run(x, g), 6.5)
    assert.deepEqual([...g], [-2, -1, 3])
    assert.throws(() => run(x, x), RangeError)
    assert.throws(() => bind(2, indices), RangeError)
  }
  const run = await load(emit(valueAndGradient(edge)))
  run(x.slice(0, 2), g)
  assert.deepEqual([...g], [2, -2, 2])
})
