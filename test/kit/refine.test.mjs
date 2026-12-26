import test from 'node:test'
import assert from 'node:assert/strict'
import { curve, interval, refine } from 'kit/math'

test('a spiral receives more samples on its outer turns and keeps every evaluation', () => {
  const spiral = curve([0, 1], t => [
    t * Math.cos(12 * Math.PI * t),
    t * Math.sin(12 * Math.PI * t),
  ])
  const calls = []
  const score = (p, q, a, b) => Math.max(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.05, (b - a) * 48)
  const { samples, kind } = refine(
    interval(0, 1),
    t => {
      calls.push(t)
      return spiral.evaluate(t)
    },
    { intervals: 8, maxSamples: 1024, score },
  )
  assert.equal(kind, 'complete')
  assert.deepEqual(
    samples.map(s => s.parameter),
    calls.sort((a, b) => a - b),
  )
  assert.equal(new Set(calls).size, samples.length)
  assert.ok(calls.filter(t => t > 0.5).length > 2 * calls.filter(t => t < 0.5).length)
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i]
    assert.ok(score(a.value, b.value, a.parameter, b.parameter) <= 1)
  }
})

test('allocate the last evaluation to the worst gap and report the rest', () => {
  const result = refine([0, 1], t => t * t, {
    intervals: 2,
    maxSamples: 4,
    score: (x, y) => (y - x) * 8,
  })
  assert.deepEqual(
    result.samples.map(s => s.parameter),
    [0, 0.5, 0.75, 1],
  )
  assert.deepEqual(
    result.unresolved.map(g => [g.a, g.b, g.reason]),
    [
      [0, 0.5, 'budget'],
      [0.5, 0.75, 'budget'],
      [0.75, 1, 'budget'],
    ],
  )
  assert.equal(result.kind, 'partial')
})

test('periodic seam reuses the first value and can be bisected to a width limit', () => {
  const result = refine([2, 6], t => t, {
    periodic: true,
    intervals: 4,
    maxSamples: 20,
    minWidth: 0.25,
    score: (x, y, a, b) => {
      assert.equal(x, a)
      assert.equal(y, b === 6 ? 2 : b)
      return y === 2 ? Infinity : 1
    },
  })
  assert.deepEqual(
    result.samples.map(s => s.parameter),
    [2, 3, 4, 5, 5.5, 5.75],
  )
  assert.deepEqual(result.unresolved, [{ a: 5.75, b: 6, priority: Infinity, reason: 'width' }])
})

test('invalid setup and scores fail loudly, adjacent doubles stop cleanly', () => {
  const run = opts =>
    refine([1, 1 + Number.EPSILON], t => t, {
      intervals: 1,
      maxSamples: 3,
      score: () => 2,
      ...opts,
    })
  assert.equal(run({}).unresolved[0].reason, 'width')
  for (const opts of [
    { intervals: 2 },
    { periodic: true },
    { maxSamples: 1 },
    { minWidth: -1 },
    { score: () => NaN },
    { score: () => -1 },
    { score: () => null },
  ])
    assert.throws(() => run(opts), RangeError)
})
