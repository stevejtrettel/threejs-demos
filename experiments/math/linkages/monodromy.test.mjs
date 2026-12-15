import test from 'node:test'
import assert from 'node:assert/strict'
import { compose, evaluate, formula, linearize, space } from 'kit/math/functions'
import { liftPath } from './transport.ts'
import { platformLoop } from './platform.ts'
import { squareLoop } from './monodromy.ts'
import { certifyLoop, certifyTransport } from './certificate.ts'

function near(a, b, tol = 1e-9) {
  assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
}
const z = space('complex plane', 2)
const square = formula(z, z, (x, y) => [x.square().sub(y.square()), x.mul(y).mul(2)])
const one = Float64Array.of(1, 0),
  minus = Float64Array.of(-1, 0)
const diamond = [one, Float64Array.of(0, 1), minus, Float64Array.of(0, -1), one]

test('complex square has a permutation of both sheets and order two', () => {
  for (const seed of [one, minus]) {
    const L = liftPath(square, seed, diamond, { steps: 1 })
    assert.ok(L.complete)
    assert.ok(L.samples.length > 5)
    near(L.end.point[0], -seed[0])
    near(L.end.point[1], 0)
    const twice = liftPath(square, seed, [...diamond, ...diamond.slice(1)])
    near(twice.end.point[0], seed[0])
    const original = compose(square, L.lifted)
    const d = linearize(original, [1.35])
    near(d.value[0], -0.35)
    near(d.value[1], 0.65)
    near(d.pull([2, 3])[0], -5)
  }
})
test('a path through zero stops, invalid seeds and budgets fail explicitly', () => {
  const L = liftPath(square, one, [one, minus])
  assert.ok(!L.complete && L.end.t < 0.5)
  assert.throws(() => L.at(0.5), RangeError)
  assert.throws(() => liftPath(square, one, [minus, one]), /regular seed/)
  assert.throws(() => liftPath(square, one, diamond, { steps: 0 }), RangeError)
  assert.throws(() => liftPath(square, one, diamond, { refinements: -1 }), RangeError)
})

const P = platformLoop()
const A = P.matches[0].point,
  C = P.matches[2].point
const forward = squareLoop(P)
test('exact square, regular A to C tube and matching endpoints in both directions', () => {
  const reverse = squareLoop(P, { start: 2, reverse: true })
  assert.equal(forward.arrival, 2)
  assert.equal(reverse.arrival, 0)
  assert.equal(forward.samples.length, 257)
  const x = [0, 0, 2, 2, 0],
    y = [0, -2, -2, 0, 0]
  for (const [k, s] of forward.samples.entries()) {
    const j = Math.min(3, Math.floor(k / 64)),
      u = k / 64 - j
    assert.equal(s.t, k / 64)
    assert.ok(s.input.slice(0, 16).every((t) => t === 0))
    assert.equal(s.input[16], x[j] * (1 - u) + x[j + 1] * u)
    assert.equal(s.input[17], y[j] * (1 - u) + y[j + 1] * u)
    const back = reverse.samples[256 - k]
    assert.deepEqual(s.input, back.input)
    s.point.forEach((v, i) => near(v, back.point[i]))
  }
  for (const proof of [certifyLoop(forward.samples, A, C), certifyLoop(reverse.samples, C, A)]) {
    assert.ok(proof.valid && proof.changed)
    assert.ok(1000n * proof.Q < 490n * proof.scale ** 2n)
    assert.ok(1000000n * proof.B < 163n * proof.scale ** 3n)
    assert.ok(100n * proof.low > 89n * proof.scale)
  }
})
test('a smaller square has four verified returns', () => {
  for (const [i, m] of P.matches.entries()) {
    const loop = squareLoop(P, { start: i, side: 0.125 })
    assert.equal(loop.arrival, i)
    const proof = certifyLoop(loop.samples, m.point, m.point)
    assert.ok(proof.valid && !proof.changed)
  }
})
test('the lift composes with height, with pushes and pulls inside each edge', () => {
  const h = compose(P.height, forward.lifted)
  for (const t of [0.2, 1.5, 2.94, 3.1]) {
    const L = linearize(h, [t])
    const fd = (evaluate(h, [t + 1e-5])[0] - evaluate(h, [t - 1e-5])[0]) / 2e-5
    near(L.push([3])[0], 3 * fd, 1e-6)
    near(L.pull([2])[0], 2 * fd, 1e-6)
  }
  for (let i = 0; i <= 4; i++) assert.throws(() => linearize(h, [i]), /interior/)
  near(evaluate(h, [4])[0], P.matches[2].height)
  const arrival = forward.branch
  near(linearize(compose(P.height, arrival.lift), P.lengths).pull([1])[4], P.matches[2].gradient[4])
  assert.ok(P.matches[0].gradient[4] < 0 && P.matches[2].gradient[4] > 0)
})
test('a full lap transports the local Taylor expansion to C', () => {
  const v = Float64Array.of(0, 0, 0, 0, 1, 0)
  const series = (branch) => branch.series(v, 4).observe(P.height)
  const before = series(P.matches[0].branch),
    after = series(forward.branch),
    control = series(P.matches[2].branch)
  for (let k = 0; k <= 4; k++) near(after.coefficient(k)[0], control.coefficient(k)[0])
  near(before.coefficient(2)[0], -12.637394745)
  near(after.coefficient(2)[0], 0.045806721)
  near(after.coefficient(4)[0], 0.083199053)
})
test('B and C approach the same numerical fold on edge one', () => {
  const folds = [1, 2].map((i) => {
    const p = squareLoop(P, { start: i })
    assert.equal(p.complete, false)
    assert.equal(p.arrival, -1)
    assert.equal(p.branch, undefined)
    assert.throws(() => p.at(1), RangeError)
    const c = platformLoop(5, { direction: -1 }, P.matches[i].point)
    const fold = c.turns[0]
    near(fold.value, 1.98916831887)
    near(fold.first, 0)
    assert.ok(fold.second > 0.29)
    near(p.end.input[17], fold.value ** 2 - P.lengths[5] ** 2, 2e-5)
    assert.throws(() => P.model.chart(fold.point, { drivers: P.drivers }), /Singular/)
    return fold
  })
  folds[0].point.forEach((v, i) => near(v, folds[1].point[i]))
})
test('proof rejects wrong branch, open path, unsupported offsets and underresolved tubes', () => {
  assert.equal(certifyLoop(forward.samples, A, A).valid, false)
  assert.throws(() => certifyLoop(forward.samples.slice(0, -1), A, C), /closed loop/)
  const first = forward.samples[0],
    second = forward.samples[1]
  const wrong = second.input.slice()
  wrong[17] = 0.1
  assert.throws(() => certifyTransport([first, { ...second, input: wrong }]), /dyadic/)
  assert.throws(() => certifyTransport([first, { ...second, point: C }]), /Singular candidate/)
  assert.equal(certifyTransport([first, { ...second, point: A }]).valid, false)
  const coarse = squareLoop(P, { steps: 32 })
  assert.equal(coarse.arrival, 2)
  assert.equal(certifyLoop(coarse.samples, A, C).valid, false)
})
