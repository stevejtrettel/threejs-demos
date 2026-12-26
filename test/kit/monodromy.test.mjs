import assert from 'node:assert/strict'
import test from 'node:test'
import { compose, composeJets, evaluate, formula, jet, linearize, space } from 'kit/math/functions'
import { complexExpr, complexFormula, I, parts } from 'kit/math/complex'
import { complexFamily, implicitFamily, monodromy } from 'kit/math/continuation'
const z = space('z', 2),
  w = space('w', 2)
const square = complexFormula(z, w, x => x.pow(2))
const F = complexFamily(z, w, (x, y) => x.pow(2).sub(y))
const seed = F.branch([1, 0], [1, 0])
const diamond = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
]
function same(a, b, tol = 1e-9) {
  assert.equal(a.length, b.length)
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < tol, x + ' vs ' + b[i]))
}
test('transport of a local inverse along open paths owns centers and preserves spaces', () => {
  const vertices = diamond.slice(0, 3).map(p => p.slice())
  const a = seed.transport(vertices)
  assert.ok(a.complete)
  vertices[1][0] = 20
  same(a.at(1).input, [0, 1])
  same(a.arrival.value, [0, 1])
  same(a.arrival.base, [-1, 0])
  const b = a.arrival.transport(diamond.slice(2))
  same(b.arrival.value, [-1, 0])
  same(b.arrival.jet(3).partial(0, 1), [0, -0.5])
  const back = b.arrival.transport(diamond.slice().reverse())
  same(back.arrival.value, [1, 0])
  const middle = linearize(compose(square, a.lifted), [1.3])
  same(middle.value, [-0.3, 0.7])
  same(middle.pull([2, 5]), [-7])
  assert.throws(() => linearize(a.lifted, [1]), /interior/)
  a.arrival.value.fill(50)
  a.samples[1].point.fill(50)
  same(a.arrival.value, [0, 1])
  same(seed.value, [1, 0])
  same(evaluate(seed.lift, [1, 0]), [1, 0])
})
test('real pullback uses conjugation and a holomorphic jet reconstructs every mixed partial', () => {
  const b = seed.transport(diamond.slice(0, 3)).arrival
  const D = linearize(b.lift, [-1, 0])
  same(D.push([2, 3]), [1.5, -1])
  same(D.pull([2, 3]), [-1.5, 1])
  same(b.jet(0).value, b.value)
  const h = b.jet(7),
    r = composeJets(jet(square, h.value, 7), h)
  for (let k = 1; k <= 7; k++)
    for (let i = 0; i <= k; i++) {
      same(r.partial(i, k - i), k === 1 ? [i, 1 - i] : [0, 0], 1e-8)
      same(
        h.coefficient(i, k - i),
        h.partial(i, k - i).map(x => x / (factorial(i) * factorial(k - i))),
      )
    }
  const direct = b.series([0.1, -0.2], 7)
  same(h.atOffset([0.01, -0.02]), direct.atOffset([0.1]))
  same(h.atOffset([0.01, -0.02]), evaluate(b.lift, [-0.99, -0.02]))
  assert.throws(() => h.partial(1), RangeError)
  assert.throws(() => h.coefficient(6, 2), RangeError)
  function factorial(k) {
    return k ? k * factorial(k - 1) : 1
  }
})
test('a singular projection returns a prefix, never an invented permutation', () => {
  const partial = seed.transport([
    [1, 0],
    [0, 0],
  ])
  assert.ok(!partial.complete && partial.end.t < 1)
  assert.equal(partial.arrival, undefined)
  assert.throws(() => partial.at(1), RangeError)
  assert.throws(() => F.branch([0, 0], [0, 0]), /Singular/)
  assert.throws(() => F.branch([1, 0], [2, 0]), /off/)
  assert.throws(
    () =>
      seed.transport([
        [0, 0],
        [1, 0],
      ]),
    /start/,
  )
  assert.throws(
    () =>
      monodromy(seed, [
        [
          [1, 0],
          [0, 0],
          [1, 0],
        ],
      ]),
    /Incomplete/,
  )
  assert.throws(() => monodromy(seed, [diamond.slice(0, 2)]), /loops/)
  assert.throws(() => monodromy(seed, [diamond], { maxSheets: 1 }), /Sheet budget/)
  assert.throws(() => monodromy(seed, [diamond]).group(1), /Group budget/)
  assert.throws(() => monodromy(seed, [diamond]).route([1]), /Unknown loop/)
})
test('a parameter in a lower coefficient and a complex constant', () => {
  // z² + wz − i = 0 at z=1 and w=i−1
  const f = complexFamily(z, w, (z, w) => z.pow(2).add(w.mul(z)).sub(I))
  const b = f.branch([1, 0], [-1, 1])
  same(b.jet(3).partial(1, 0), [-0.5, 0.5])
  same(linearize(b.lift, [-1, 1]).push([0, 1]), [-0.5, -0.5])
  assert.throws(() => complexFormula(z, w, z => z.pow(0.5)), RangeError)
})
test('a residual that uses the parts of z is refused', () => {
  // The root of z + z̄² = w is not holomorphic in w, so its jet would be wrong.
  function conjugate(z) {
    const [x, y] = parts(z)
    return complexExpr(x, y.mul(-1))
  }
  assert.throws(
    () => complexFamily(z, w, (z, w) => z.add(conjugate(z).pow(2)).sub(w)),
    /holomorphic/,
  )
  assert.throws(() => complexFamily(z, w, (z, w) => conjugate(z.mul(w).neg())), /holomorphic/)
  same(evaluate(complexFormula(z, w, conjugate), [1, 2]), [1, -2])
})
test('coupled equations x²=y and y²=w give a four-cycle and inverse on the reversed path', () => {
  const xy = space('x and y', 4)
  const equations = formula(space('x,y,w', 6), xy, (a, b, c, d, u, v) => [
    a.square().sub(b.square()).sub(c),
    a.mul(b).mul(2).sub(d),
    c.square().sub(d.square()).sub(u),
    c.mul(d).mul(2).sub(v),
  ])
  const family = implicitFamily(xy, w, equations)
  const start = family.branch([1, 0, 1, 0], [1, 0])
  const orbit = monodromy(start, [diamond, diamond.slice().reverse()])
  assert.equal(orbit.roots.length, 4)
  assert.equal(orbit.group().length, 4)
  const first = orbit.route([0])
  same(first.arrival(0).value, [0, 1, -1, 0])
  same(first.arrival(0).series([1, 0], 3).partial(1), [0, 0.25, -0.5, 0])
  same(orbit.route([1]).arrival(0).value, [0, -1, -1, 0])
  assert.deepEqual(orbit.route([0, 1]).permutation, [0, 1, 2, 3])
  assert.deepEqual(orbit.route([0, 0, 0, 0]).permutation, [0, 1, 2, 3])
  assert.throws(() => implicitFamily(w, xy, equations), RangeError)
})
