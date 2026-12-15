import test from 'node:test'
import assert from 'node:assert/strict'
import { jet, composeJets } from './jets.mjs'

const chart = ({ mul, add }, [s, t]) => [s, add(t, mul(s, s))]
const saddle = ({ mul }, [u, v]) => [u, v, mul(u, v)]
const height = (_, [x, y, z]) => [z]
const compose = (g, f) => (ops, x) => g(ops, f(ops, x))

test('nonlinear chart, shifted center, mixed partials and dual actions', () => {
  const a = jet(chart, [2, 3], 4)
  const b = jet(saddle, a.value, 3)
  const c = composeJets(b, a)
  assert.deepEqual(c.rows, jet(compose(saddle, chart), [2, 3], 3).rows)
  assert.deepEqual(c.value, [2, 7, 14])
  assert.deepEqual(c.push([1, 2]), [1, 6, 19])
  assert.deepEqual(c.pull([0, 0, 1]), [15, 2])
  assert.deepEqual(c.pull([2, 3, 4]), a.pull(b.pull([2, 3, 4])))
  assert.deepEqual(c.coefficient(2, 0), [0, 1, 6])
  assert.deepEqual(c.partial(2, 0), [0, 2, 12])
  assert.deepEqual(c.partial(1, 1), [0, 0, 1])
  assert.deepEqual(c.partial(3, 0), [0, 0, 6])
  assert.throws(() => c.partial(4, 0), RangeError)
  const h = jet(height, c.value, 3)
  assert.deepEqual(composeJets(h, c).rows, composeJets(composeJets(h, b), a).rows)
})

test('a stationary inner map can still transmit higher orders', () => {
  const square = ({ mul }, [t]) => [mul(t, t)]
  const f = jet(square, [0], 4)
  const g = composeJets(f, f)
  assert.deepEqual(g.partial(1), [0])
  assert.deepEqual(g.partial(4), [24])
})

test('exp(xy) mixed coefficients through total degree 12', () => {
  const product = ({ mul }, [x, y]) => [mul(x, y)]
  const exponential = ({ exp }, [t]) => [exp(t)]
  const f = jet(product, [0, 0], 12)
  const g = composeJets(jet(exponential, f.value, 12), f)
  assert.deepEqual(g.rows, jet(compose(exponential, product), [0, 0], 12).rows)
  let factorial = 1
  for (let i = 0; i <= 12; i++) {
    factorial *= i || 1
    for (let j = 0; j <= 12 - i; j++)
      assert.ok(Math.abs(g.partial(i, j)[0] - (i === j ? factorial : 0)) < 1e-10)
  }
})

test('order zero, missing orders and mismatched centers', () => {
  const a = jet(chart, [2, 3], 0)
  assert.deepEqual(composeJets(jet(saddle, a.value, 2), a).value, [2, 7, 14])
  assert.throws(() => a.push([1, 0]), RangeError)
  assert.throws(() => composeJets(jet(saddle, [2, 3], 2), a), RangeError)
})

test('restriction to a curved path retains acceleration of the path', () => {
  const path = ({ mul, add, constant }, [t]) => [add(constant(2), t), add(constant(3), mul(t, t))]
  const p = jet(path, [0], 3)
  const f = jet(compose(saddle, chart), p.value, 3)
  const along = composeJets(f, p)
  assert.deepEqual(along.rows, jet(compose(compose(saddle, chart), path), [0], 3).rows)
  assert.deepEqual(along.partial(2), [0, 4, 16])
})
