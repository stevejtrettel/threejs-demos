import test from 'node:test'
import assert from 'node:assert/strict'
import { examples, parse, field } from '../../demos/find-curve/field.ts'
import { survey, trace, distance, correct } from '../../demos/find-curve/search.ts'
const view = { x: 0, y: 0, h: 2 }
const make = (formula, a = 1) => field(parse(formula), a)
test('expression grammar respects precedence and rejects unsupported syntax', () => {
  assert.equal(make('-x^2+3*y-a', 0.25).at({ x: 2, y: 3 }), 4.75)
  assert.equal(make('cos(0)+sin(0)+x^5').at({ x: -2, y: 1 }), -31)
  for (const text of ['', 'x^0', 'x^2.1', 'sin(x', 'x+alert(1)', '1/0', 'x y', '(y+1)^123'])
    assert.throws(() => parse(text))
})
test('interval enclosures contain sampled values on all examples', () => {
  for (const e of examples) {
    const f = make(e.formula, e.a)
    for (let i = 1; i <= 60; i++) {
      const box = { x: 1.7 * Math.cos(i), y: 1.7 * Math.sin(7 * i), h: 1 / i }
      const { lo, hi } = f.range(box)
      for (let j = -3; j <= 3; j++)
        for (let k = -3; k <= 3; k++) {
          const val = f.at({ x: box.x + (box.h * j) / 3, y: box.y + (box.h * k) / 3 })
          assert.ok(val >= lo && val <= hi, e.name)
        }
    }
  }
})
test('an enclosed tiny ring survives same-sign corners and gains crossings on refinement', () => {
  const f = make(examples[1].formula),
    center = { x: 0.27, y: 0.19 }
  const coarse = survey(f, view, 5),
    fine = survey(f, view, 8)
  assert.equal(coarse.hits.filter(p => distance(p, center) < 0.03).length, 0)
  assert.ok(
    coarse.leaves.some(
      c =>
        c.kind === 'unknown' && Math.abs(c.x - center.x) <= c.h && Math.abs(c.y - center.y) <= c.h,
    ),
  )
  const hits = fine.hits.filter(p => distance(p, center) < 0.03)
  assert.ok(hits.length >= 8)
  assert.ok(hits.every(p => Math.abs(distance(p, center) - 0.02) < 1e-6))
  assert.ok(fine.leaves.length < 4 ** 8 / 6)
})
test('budget exhaustion retains unknown boxes, and empty regions are excluded', () => {
  const s = survey(make('x-x'), view, 9, 101)
  assert.equal(s.limited, true)
  assert.equal(s.unknown, s.leaves.length)
  assert.equal(
    s.leaves.reduce((sum, c) => sum + c.h * c.h, 0),
    4,
  )
  assert.equal(survey(make('x^2+y^2+1'), view, 9).empty, 1)
})
test('both fronts close on the circle and the polygonal length converges', () => {
  const f = make('x^2+y^2-1')
  function error(h) {
    const t = trace(f, { x: 0.9, y: 0.1 }, view, h)
    assert.equal(t.left.status, 'closed')
    const steps = [...t.left.steps, ...t.right.steps]
    assert.ok(steps.every(s => Math.abs(f.at(s.p)) < 1e-9))
    const gap = distance(t.left.steps.at(-1).p, t.right.steps.at(-1).p)
    return Math.abs(2 * Math.PI - gap - steps.reduce((a, s) => a + distance(s.from, s.p), 0))
  }
  assert.ok(error(0.05) < 0.1 * error(0.2))
  assert.equal(correct(f, { x: 0, y: 0 }, 1), null)
})
test('corrected traces stay on the chosen component and stop at singularities', () => {
  for (const e of examples) {
    const f = make(e.formula, e.a),
      t = trace(f, e, view, 0.14)
    assert.ok(t)
    for (const branch of [t.left, t.right]) {
      assert.ok(branch.steps.every(s => Math.abs(f.at(s.p)) < 1e-7))
      if (e.name === 'Tiny rings') {
        assert.equal(branch.status, 'closed')
        assert.ok(
          branch.steps.every(s => Math.abs(distance(s.p, { x: 0.27, y: 0.19 }) - 0.02) < 1e-8),
        )
      }
      if (e.name === 'Nodal cubic') assert.match(branch.status, /singular/)
    }
  }
})
test('an open branch ends at the actual frame in both directions', () => {
  const f = make('y-.2*x^2')
  const t = trace(f, { x: 0, y: 0.1 }, view, 0.17)
  for (const s of [t.left, t.right]) {
    const p = s.steps.at(-1).p
    assert.equal(s.status, 'edge')
    assert.ok(Math.abs(Math.abs(p.x) - 2) < 1e-8)
    assert.ok(Math.abs(f.at(p)) < 1e-9)
  }
})
