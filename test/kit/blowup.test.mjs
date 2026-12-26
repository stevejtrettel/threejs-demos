import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, field, examples } from '../../demos/find-curve/field.ts'
import { correct, distance } from '../../demos/find-curve/search.ts'
import { resolve, strictTransform, follow, project } from '../../demos/find-curve/blowup.ts'

const view = { x: 0, y: 0, h: 2 }
test('the nodal loop continues through both distinct points over the origin', () => {
  const expr = parse('y^2-x^2*(x+a)')
  for (const a of [0.15, 1, 1.65]) {
    const l = resolve(expr, a)
    assert.equal(l.k, 1)
    const trace = follow(l, { x: -a, y: 0 }, view, 0.1)
    for (const [sign, side] of [
      [-1, trace.left],
      [1, trace.right],
    ]) {
      assert.equal(side.status, 'edge')
      const i = side.points.findIndex(p => p.x === 0)
      assert.ok(i > 0 && i < side.points.length - 1)
      assert.equal(side.points[i].y, sign * Math.sqrt(a))
      const before = project(side.points[i - 1], l),
        after = project(side.points[i + 1], l)
      assert.ok(before.x < 0 && after.x > 0 && before.y * after.y < 0)
    }
  }
})
test('higher contact follows the same Taylor coefficient rather than the same side', () => {
  for (const k of [2, 3, 4])
    for (const sign of [-1, 1]) {
      const l = resolve(parse('y^2-a*x^' + 2 * k), 1)
      assert.equal(l.k, k)
      const start = { x: -0.75, y: sign * (-0.75) ** k }
      const { right } = follow(l, start, view, 0.14)
      assert.equal(right.status, 'edge')
      const origin = right.points.find(p => p.x === 0)
      for (let j = 0; j < k; j++) assert.equal(Math.abs(project(origin, l, j).y), 0)
      assert.equal(project(origin, l, k).y, sign)
      for (const p of right.points) assert.equal(project(p, l).y, sign * p.x ** k)
      assert.equal(Math.sign(start.y * project(right.points.at(-1), l).y), (-1) ** k)
    }
})
test('a regular lifted cusp reverses x and has zero projected velocity', () => {
  const l = resolve(parse('y^2-x^3'), 1)
  const path = follow(l, { x: 1, y: 1 }, view, 0.1).left.points
  const i = path.findIndex(p => p.x === 0)
  assert.ok(path[i - 1].y > 0 && path[i + 1].y < 0)
  assert.ok(path.every(p => p.x >= 0))
  const g = field(strictTransform(l, 1), 1).gradient(path[i])
  assert.ok(Math.abs(g.x + 1) < 1e-8)
  const h = 1e-5
  assert.ok(
    distance(project({ x: h * h, y: h }, l), project({ x: h * h, y: -h }, l)) / (2 * h) < 1e-8,
  )
})
test('every chart satisfies its own equation with a shared sample order', () => {
  for (const e of examples) {
    const expr = parse(e.formula),
      l = resolve(expr, e.a)
    if (!l) continue
    const f = field(expr, e.a),
      start = correct(f, e, 1).p
    const t = follow(l, start, view, 0.14)
    for (let j = 0; j <= l.k; j++) {
      const chart = j === 0 ? f : field(strictTransform(l, j), e.a)
      for (const s of [t.left, t.right])
        for (const p of s.points) {
          assert.ok(Math.abs(chart.at(project(p, l, j))) < 1e-9)
        }
    }
  }
})
test('do not guess a branch from a singular seed or an unsupported chart', () => {
  for (const text of ['x^2-y^4', 'y^2+x^2', 'x*y', 'sin(x)-y', 'y^2-x^2-x^4', 'x^2+y^2-1'])
    assert.equal(resolve(parse(text), 1), null)
  assert.equal(follow(resolve(parse('y^2-x^4'), 1), { x: 0, y: 0 }, view, 0.1), null)
})
