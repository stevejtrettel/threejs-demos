import assert from 'node:assert/strict'
import test from 'node:test'
import { formula } from '../../demos/_shared/page/core/expression.ts'
import { extend, lift, type Trail } from '../../demos/_shared/page/core/trail.ts'

test('Formulas agree with the same formulas in code', () => {
  const cases: [string, (x: number, y: number) => number][] = [
    ['sin(2x) sin(2y) + 1.5', (x, y) => Math.sin(2 * x) * Math.sin(2 * y) + 1.5],
    ['-x^2', x => -(x ** 2)],
    ['2^3^2', () => 512],
    ['1 - 2 - 3', () => -4],
    ['8/4/2', () => 1],
    ['xy + ln(e^x)', (x, y) => x * y + x],
    ['2(x + 1)(y - 1)', (x, y) => 2 * (x + 1) * (y - 1)],
    ['1.5e-3x', x => 1.5e-3 * x],
    ['x^-1', x => 1 / x],
    ['pi*abs(-x)', x => Math.PI * x],
  ]
  for (const [text, exact] of cases) {
    const f = formula(text, ['x', 'y'])
    for (const [x, y] of [
      [0.3, 0.7],
      [1.2, 2.5],
    ] as const) {
      assert.ok(Math.abs(f(x, y) - exact(x, y)) < 1e-12, text)
    }
    assert.equal(f.text, text)
  }
})

test('A formula that cannot be read says why', () => {
  const cases: [string, RegExp][] = [
    ['sin x', /Write sin\(…\) in “sin x”/],
    ['z + 1', /Unknown “z”/],
    ['tan(x)+', /Something is missing/],
    ['(x', /Missing \)/],
    ['x)', /Unexpected “\)”/],
    ['1.2.3', /Unexpected “.3”/],
    ['', /Something is missing/],
    ['alert(1)', /Unknown “alert”/],
    ['constructor(x)', /Unknown “constructor”/],
    ['x $ 2', /Unexpected “\$”/],
  ]
  for (const [text, message] of cases) assert.throws(() => formula(text, ['x', 'y']), message)
})

test('A trail fills in long moves along the way given', () => {
  type P = readonly [number, number]
  const onCircle = (angle: number): P => [Math.cos(angle), Math.sin(angle)]
  let trail: Trail<P> = [onCircle(0)]
  trail = extend(trail, onCircle(0.001), { gap: 0.1 })
  assert.equal(trail.length, 1) // too close to keep
  trail = extend(trail, onCircle(3), { gap: 0.1, along: t => onCircle(3 * t) })
  assert.ok(trail.length >= 30)
  assert.ok(trail.every(p => Math.abs(Math.hypot(...p!) - 1) < 1e-12))
  assert.deepEqual(trail.at(-1), onCircle(3))
  assert.equal(lift(trail, onCircle(5)).at(-2), null)
  assert.equal(lift(lift(trail, onCircle(5)), onCircle(6)).length, trail.length + 2)
  assert.equal(extend(trail, onCircle(4), { gap: 0.1, limit: 10 }).length, 10)
})
