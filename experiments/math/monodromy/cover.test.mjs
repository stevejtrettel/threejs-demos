import test from 'node:test'
import assert from 'node:assert/strict'
import { composeJets, evaluate, jet } from 'kit/math/functions'
import { monodromy } from 'kit/math/continuation'
import { cover, loops } from './cover.ts'
import { polynomial, ramifiedBranch } from './polynomial.ts'
import { certifyGenerator } from './proof.ts'

function same(a, b, tol = 1e-9) {
  assert.equal(a.length, b.length)
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < tol, x + ' vs ' + b[i]))
}
for (const n of [3, 5]) {
  const C = cover(n)
  test('certified generator lifts exhaust the degree ' + n + ' fiber', () => {
    assert.equal(C.roots.length, n)
    assert.equal(C.elements.length, n === 3 ? 6 : 120)
    assert.equal(new Set(C.elements.map((p) => p.join())).size, C.elements.length)
    for (const [i, g] of C.generators.entries()) {
      assert.deepEqual(C.proofs[i], { valid: true, segments: n * 256 })
      assert.deepEqual(
        g.permutation,
        C.roots.map((_, j) => (j === 0 ? i + 1 : j === i + 1 ? 0 : j)),
      )
      assert.equal(g.lifts.length, n)
      for (const lift of g.lifts) {
        for (const s of lift.samples) same(evaluate(C.map, s.point), s.input)
      }
    }
    for (const [i, z] of C.roots.entries()) {
      const b = C.route([]).arrival(i)
      const J = b.jet(6)
      same(J.value, z)
      const identity = composeJets(jet(C.map, J.value, 6), J)
      for (let k = 0; k <= 6; k++)
        for (let j = 0; j <= k; j++) same(identity.partial(j, k - j), k === 1 ? [j, k - j] : [0, 0], 1e-8)
    }
  })
  test('isolating disks reject wrong endpoint labels and a discarded strand for ' + n, () => {
    const g = C.generators[0]
    const check = (changes) => certifyGenerator(n, C.roots, { ...g, ...changes }).valid
    assert.equal(check({ permutation: C.roots.map((_, i) => i) }), false)
    assert.equal(check({ lifts: g.lifts.slice(1) }), false)
    const lifts = g.lifts.map((l) => ({ samples: l.samples.slice() }))
    lifts[1].samples[40] = lifts[0].samples[40]
    assert.equal(check({ lifts }), false)
    assert.equal(check({ vertices: C.generators[1].vertices }), false)
  })
  test('Puiseux expansion at the double root recovers both colliding branches for ' + n, () => {
    const critical = 1 - n
    assert.throws(() => C.branch([1, 0], [critical, 0]), /Singular/)
    for (const sign of [-1, 1]) {
      const j = ramifiedBranch(n, sign).jet(7)
      same(j.value, [sign * Math.sqrt(2 / (n * (n - 1))), 0])
      same(j.partial(1, 0), [-(n - 2) / (3 * n * (n - 1)), 0], 1e-9)
      for (const [u, v] of [
        [0.02, 0.01],
        [-0.02, 0],
        [0, 0.03],
      ]) {
        const [x, y] = j.atOffset([u, v])
        same(
          evaluate(C.map, [1 + u * x - v * y, u * y + v * x]),
          [critical + u * u - v * v, 2 * u * v],
          1e-12,
        )
      }
    }
  })
}
test('travel order changes the endpoint, even when the first derivative agrees', () => {
  const C = cover(3)
  const left = C.route([0, 1]),
    right = C.route([1, 0])
  assert.deepEqual(left.permutation, [1, 2, 0])
  assert.deepEqual(right.permutation, [2, 0, 1])
  const a = left.arrival(0).jet(4),
    b = right.arrival(0).jet(4)
  same(a.value, [Math.sqrt(3), 0])
  same(b.value, [-Math.sqrt(3), 0])
  same(a.partial(1, 0), [1 / 6, 0])
  same(b.partial(1, 0), [1 / 6, 0])
  same(a.coefficient(2, 0), [-Math.sqrt(3) / 72, 0])
  same(b.coefficient(2, 0), [Math.sqrt(3) / 72, 0])
  for (let t = 0; t <= 2; t += 0.019) {
    const { points, parameter } = left.at(t)
    for (const z of points) same(evaluate(C.map, z), parameter)
  }
  assert.deepEqual(C.route([0, 0]).permutation, C.route([]).permutation)
  assert.notDeepEqual(C.route([0, 0]).at(1).points, C.route([]).at(0).points)
})
test('the seed orbit alone does not establish completeness', () => {
  const F = polynomial(5)
  const orbit = monodromy(F.branch([0, 0], [0, 0]), [loops(5)[0].vertices])
  assert.equal(orbit.roots.length, 2)
  assert.equal(orbit.group().length, 2)
})
