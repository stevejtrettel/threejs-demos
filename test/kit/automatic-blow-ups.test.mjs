import test from 'node:test'
import assert from 'node:assert/strict'
import { polynomial, value, down, field } from '../../demos/blow-ups/polynomial.ts'
import { singularities } from '../../demos/blow-ups/eliminate.ts'
import { examples, nodes, resolve, branch, project } from '../../demos/blow-ups/tree.ts'
const near = (a, b, tol = 1e-8) =>
  assert.ok(Math.abs(a - b) < tol * (1 + Math.abs(b)), a + ' vs ' + b)

test('elimination separates singular fibers from smooth extrema and high-order near misses', () => {
  for (const text of ['x+y', 'x^2+y^2-1', 'y^2-x^3-.000001', 'x^2*(x-1)-y']) {
    assert.deepEqual(singularities(polynomial(text)), [])
  }
  assert.deepEqual(singularities(polynomial('(y-x)^9-x^8')), [{ x: 0, y: 0 }])
  const points = singularities(polynomial('y^2-(x^2-2)^2'))
  assert.equal(points.length, 2)
  near(points[0].x, -Math.SQRT2)
  near(points[1].x, Math.SQRT2)
  const [p] = singularities(polynomial('(y-.25)^2-(x+.4)^6'))
  near(p.x, -0.4)
  near(p.y, 0.25)
})
test('both strict transforms satisfy the substitution identity at every center', () => {
  for (const [, text] of examples) {
    for (const node of nodes(resolve(polynomial(text)))) {
      if (!node.charts) continue
      for (const axis of ['x', 'y'])
        for (const x of [-0.67, 0.13, 0.8])
          for (const y of [-0.45, 0.74]) {
            const p = { x, y }
            near(
              value(node.p, down(p, node.center, axis)),
              x ** node.m * value(node.charts[axis], p),
            )
          }
    }
  }
})
test('a diagonal direction belongs to one chart and a vertical tangent uses the reciprocal chart', () => {
  const [triple] = resolve(polynomial('x*y*(y-x)'))
  assert.deepEqual(
    triple.children.map(n => [n.axis, n.center.y]),
    [
      ['x', 0],
      ['x', 1],
      ['y', 0],
    ],
  )
  const [shifted] = resolve(polynomial('(x-.5)^2-(y+.25)^3'))
  assert.equal(shifted.children.length, 1)
  assert.equal(shifted.children[0].axis, 'y')
  const diagonal = nodes(resolve(polynomial('(y-x)^2-x^6')))
  assert.deepEqual(
    diagonal.map(n => n.m),
    [2, 2, 2, 1, 1],
  )
})
test('successive charts resolve nested contact without assuming a branch parametrization', () => {
  const p = polynomial('(y^2-x^3)^2-x^7')
  const tree = nodes(resolve(p))
  assert.deepEqual(
    tree.map(n => n.m),
    [4, 2, 2, 2, 1, 1],
  )
  assert.deepEqual(
    tree.slice(1).map(n => n.axis),
    ['x', 'y', 'x', 'x', 'x'],
  )
  assert.ok(nodes(resolve(p, 2)).at(-1).limited)
  assert.equal(resolve(polynomial('x^2+y^2'))[0].children.length, 0)
})
test('continuation at smooth lifts satisfies every ancestor equation', () => {
  let count = 0
  for (const [, text] of examples)
    for (const leaf of nodes(resolve(polynomial(text))).filter(n => n.m === 1)) {
      const g = field(leaf.p).gradient(leaf.center)
      assert.ok(Math.hypot(g.x, g.y) > 1e-8)
      const path = branch(leaf)
      assert.ok(path.before.length && path.after.length)
      for (let ancestor = leaf; ancestor; ancestor = ancestor.parent) {
        for (const p of [...path.before, leaf.center, ...path.after])
          near(value(ancestor.p, project(p, leaf, ancestor)), 0, 1e-7)
      }
      count++
    }
  assert.equal(count, 20)
})
test('reject repeated factors, unsupported functions and unbounded expansion', () => {
  assert.throws(() => resolve(polynomial('(y-x^2)^2')), /Repeated/)
  assert.throws(() => polynomial('sin(x)+y'), /polynomials/)
  assert.throws(() => polynomial('x^10-y'), /degree/)
})
