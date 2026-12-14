import test from 'node:test'
import assert from 'node:assert/strict'
import { polynomial } from '../../demos/blow-ups/polynomial.ts'
import { examples, resolve, nodes, transverse } from '../../demos/blow-ups/tree.ts'
import {
  graph,
  intersection,
  series,
  substitute,
  multiplicities,
} from '../../demos/blow-ups/embedded.ts'
const embedded = (text) => graph(resolve(polynomial(text), 16, true))

test('the ordinary cusp requires a tangency and then a corner blow-up', () => {
  const curve = polynomial('y^2-x^3')
  assert.equal(nodes(resolve(curve)).length, 2)
  const { branches, divisors } = graph(resolve(curve, 16, true))
  const [a, b, c] = divisors.values()
  assert.equal(divisors.size, 3)
  assert.deepEqual(
    [a, b, c].map((d) => [d.weight, d.total]),
    [
      [-3, 2],
      [-2, 3],
      [-1, 6],
    ],
  )
  assert.deepEqual([...a.neighbors], [c])
  assert.deepEqual([...b.neighbors], [c])
  assert.equal(branches[0].parent, c.center)
  assert.deepEqual([...multiplicities(branches[0]).values()].sort(), [1, 1, 2])
})
test('branch contacts sum products of multiplicities at common infinitely near points', () => {
  for (const [text, expected] of [
    ['y^2-x^2', 1],
    ['y^2-x^4', 2],
    ['(y-x)^2-x^6', 3],
    ['(y^2-x^3)*(y^2-2*x^3)', 6],
    ['(y^2-x^3)^2-x^7', 7],
  ]) {
    const { branches } = embedded(text)
    assert.equal(branches.length, 2)
    assert.equal(intersection(...branches), expected)
  }
})
test('series pulled back from the strict transform solve every preset through degree twelve', () => {
  for (const [, text] of examples) {
    const p = polynomial(text)
    const tree = resolve(p, 16, true)
    assert.ok(nodes(tree).every((n) => !n.limited))
    const { branches, divisors } = graph(tree)
    for (const d of divisors.values()) {
      const adjacent = [...d.neighbors].reduce((sum, n) => sum + n.total, 0)
      const contacts = branches.filter((b) => b.parent === d.center).length
      if (contacts || adjacent) assert.equal(d.weight * d.total + adjacent + contacts, 0, text)
    }
    for (const b of branches) {
      assert.ok(transverse(b))
      const { center, x, y } = series(b)
      x[0] += center.x
      y[0] += center.y
      const residual = substitute(p, x, y, 12)
      assert.ok(
        residual.every((v) => Math.abs(v) < 1e-8),
        text + ' ' + residual,
      )
    }
  }
})
test('Puiseux normalization selects the correct longitudinal coordinate and sheet', () => {
  const [vertical] = embedded('(x-.5)^2-(y+.25)^3').branches
  const v = series(vertical)
  assert.equal(v.primary, 'y')
  assert.equal(v.y[2], 1)
  assert.equal(v.x[3], 1)
  const pair = embedded('(y^2-x^3)^2-x^7').branches.map((n) => series(n))
  assert.deepEqual(
    pair.map((s) => s.m),
    [2, 2],
  )
  assert.deepEqual(pair.map((s) => s.y[4]).sort(), [-0.5, 0.5])
  const [ramified] = embedded('y^3-x^5').branches
  const s = series(ramified)
  assert.equal(s.x[3], 1)
  assert.equal(s.y[5], 1)
})
