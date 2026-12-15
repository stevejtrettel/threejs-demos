import test from 'node:test'
import assert from 'node:assert/strict'
import { split, locate, derivative, position, bary } from '../../demos/chart-atlas/transition.ts'
import { chart } from '../../demos/chart-atlas/model.ts'
import { sphere } from '../../demos/ddg/mesh.ts'
import { Topology } from '../../demos/half-edge/topology.ts'
const near = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9)
const square = new Map([
  [
    4,
    [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  ],
  [
    2,
    [
      [1, 1],
      [0, 1],
      [0, 0],
    ],
  ],
])
test('Stroke clipping keeps parent face order, clips outside and handles a shared edge once', () => {
  const parts = split(square, [-1, 0.5], [2, 0.5])
  assert.deepEqual(
    parts.map((p) => p.face),
    [2, 4],
  )
  const [a, b] = parts
  near(position(square.get(2), a.a), [0, 0.5])
  near(position(square.get(2), a.b), position(square.get(4), b.a))
  near(position(square.get(4), b.b), [1, 0.5])
  assert.equal(split(square, [0, 0], [1, 1]).length, 1)
  assert.equal(locate(square, [2, 0]), undefined)
})
test('A gap in the source chart never creates a stroke across empty space', () => {
  const s = new Map([
    [
      1,
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    ],
    [
      7,
      [
        [2, 0],
        [3, 0],
        [2, 1],
      ],
    ],
  ])
  const [a, b] = split(s, [0, 0.25], [3, 0.25])
  near(position(s.get(1), a.b), [0.75, 0.25])
  near(position(s.get(7), b.a), [2, 0.25])
})
test('Overlapping surface charts preserve barycentric points and invert tangent vectors', () => {
  const m = sphere(2),
    top = new Topology(m.x.length / 3, m.faces)
  const a = chart(m, top, 0, 1.1, false).sheet,
    b = chart(m, top, top.head(top.outgoing[0]), 1.1, true).sheet
  let count = 0
  for (const [f, t] of a) {
    const q = b.get(f)
    if (!q) continue
    count++
    const w = [0.21, 0.42],
      x = position(t, w),
      y = position(q, w)
    near(bary(q, y), w)
    assert.equal(locate(a, x).face, f)
    assert.equal(locate(b, y).face, f)
    const act = (d, v) => d.map((row) => row[0] * v[0] + row[1] * v[1])
    const dx = t[0].map((c, i) => c - x[i]),
      dy = q[0].map((c, i) => c - y[i])
    near(act(derivative(t, q), dx), dy)
    near(act(derivative(q, t), dy), dx)
  }
  assert.ok(count > 10 && count < a.size && count < b.size)
})

test('Coordinate changes preserve surface lengths in skew bases', async () => {
  const { metric, speed } = await import('../../demos/chart-atlas/transition.ts')
  const p = [
    [1, 2, 0],
    [3, 2, 1],
    [1, 5, 2],
  ]
  const a = [
      [1, 1],
      [2, 1],
      [1, 2],
    ],
    b = [
      [-1, 1],
      [1, 2],
      [2, 6],
    ]
  const j = derivative(a, b)
  for (const [x, y] of [
    [1, 0],
    [0, 1],
    [-0.3, 0.8],
  ]) {
    const v = j.map((row) => row[0] * x + row[1] * y)
    const expected = Math.hypot(2 * x, 3 * y, x + 2 * y)
    assert.ok(Math.abs(speed(metric(a, p), [x, y]) - expected) < 1e-12)
    assert.ok(Math.abs(speed(metric(b, p), v) - expected) < 1e-12)
  }
})
