import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three-study/webgpu'
import { arrows } from 'kit/three'
import { arrows as flatArrows, makeWindow, render, resolve } from 'kit/figure'

const near = (a, b, tolerance = 1e-6) =>
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= tolerance, `${a} is not ${b}`))

/** Where the parts of arrow k are, from their matrices. */
function read(drawing, k) {
  const [shaft, head, ball] = drawing.children.map(mesh => {
    const m = new T.Matrix4()
    mesh.getMatrixAt(k, m)
    return m
  })
  const at = (m, y) => new T.Vector3(0, y, 0).applyMatrix4(m).toArray()
  const width = m => new T.Vector3().setFromMatrixColumn(m, 0).length()
  return {
    tail: at(shaft, 0),
    neck: at(shaft, 1),
    base: at(head, 0),
    tip: at(head, 1),
    ball: at(ball, 0),
    shaft: width(shaft),
    head: width(head),
    dot: width(ball),
  }
}
const vectors = [
  [1, 0, 0],
  [0, 2, 0],
  [0, -3, 0],
  [1, -2, 2],
  [0, 0, -0.5],
]
const list = vectors.map((v, k) => [[k, 2 * k, -k], v])

test('an arrow starts at its point and its tip is exactly at the end of the vector', () => {
  const drawing = arrows(list)
  assert.equal(drawing.children.length, 3)
  list.forEach(([p, v], k) => {
    const seen = read(drawing, k)
    near(seen.tail, p)
    near(seen.ball, p)
    near(seen.neck, seen.base)
    near(
      seen.tip,
      p.map((x, i) => x + v[i]),
    )
    near([seen.shaft, seen.dot], [0.02, 0.02])
  })
})

test('an arrow that points almost straight down is not turned to point exactly down', () => {
  for (const x of [1e-3, 1e-4, 1e-5, 1e-8, 0]) {
    const seen = read(
      arrows([
        [
          [0, 0, 0],
          [1000 * x, -1000, 0],
        ],
      ]),
      0,
    )
    near(seen.neck, seen.base, 1e-4)
    near(seen.tip, [1000 * x, -1000, 0], 1e-4)
  }
})

test('equal lengths keep the direction, whatever the size of the vector', () => {
  const sizes = [1e-200, 1e-9, 1, 1e200]
  const drawing = arrows(
    sizes.map(s => [
      [1, 1, 1],
      [3 * s, 0, -4 * s],
    ]),
    { length: 0.5 },
  )
  sizes.forEach((_, k) => near(read(drawing, k).tip, [1.3, 1, 0.6]))
})

test('the middle of an arrow can sit at its point', () => {
  for (const [length, half] of [
    [undefined, 1],
    [0.6, 0.3],
  ]) {
    const { tail, tip } = read(
      arrows(
        [
          [
            [0, 0, 1],
            [0, 2, 0],
          ],
        ],
        { anchor: 'middle', ...(length && { length }) },
      ),
      0,
    )
    near(tail, [0, -half, 1])
    near(tip, [0, half, 1])
  }
})

test('a short arrow is a small arrow, and shrinks continuously', () => {
  const size = L =>
    read(
      arrows(
        [
          [
            [0, 0, 0],
            [L, 0, 0],
          ],
        ],
        { radius: 0.02 },
      ),
      0,
    )
  // 0.21 is the shortest arrow with a full head.
  near([size(0.21).shaft, size(0.2101).shaft, size(5).head], [0.02, 0.02, 0.05])
  near([size(0.105).shaft, size(0.105).head], [0.01, 0.025])
  for (const L of [0.001, 0.1, 0.21, 0.3]) near(size(L).tip, [L, 0, 0])
})

test('a zero vector is a dot, in true and in equal lengths', () => {
  for (const options of [{}, { length: 1 }, { length: 1, anchor: 'middle' }]) {
    const seen = read(
      arrows(
        [
          [
            [1, 2, 3],
            [0, 0, 0],
          ],
        ],
        { radius: 0.05, ...options },
      ),
      0,
    )
    near(seen.ball, [1, 2, 3])
    near([seen.dot, seen.shaft, seen.head], [0.1, 0, 0])
    near(seen.tip, [1, 2, 3])
  }
})

test('a vector that is NaN throws, and the drawing stays as it was', () => {
  const drawing = arrows(list)
  const [shaft] = drawing.children
  assert.throws(
    () =>
      drawing.update([
        list[0],
        [
          [0, 0, 0],
          [NaN, 0, 0],
        ],
      ]),
    /Arrow 1 cannot be drawn: 0,0,0,NaN,0,0/,
  )
  assert.throws(
    () =>
      drawing.update([
        [
          [0, 0, 0],
          [Infinity, 0, 0],
        ],
      ]),
    /Arrow 0/,
  )
  assert.throws(
    () =>
      drawing.update([
        [
          [0, NaN, 0],
          [0, 0, 0],
        ],
      ]),
    /Arrow 0/,
  )
  assert.throws(
    () =>
      arrows(
        [
          [
            [0, 0, 0],
            [NaN, 0, 0],
          ],
        ],
        { length: 1 },
      ),
    /Arrow 0/,
  )
  assert.equal(shaft.count, list.length)
  near(read(drawing, 0).tip, [1, 0, 0])
  drawing.update(list.map(([p, [x, y, z]]) => [p, [y, z, x]]))
  assert.equal(drawing.children[0], shaft)
  near(read(drawing, 0).tip, [0, 0, 1])
  assert.throws(() => arrows(list, { length: 0 }), RangeError)
  assert.throws(() => arrows(list, { radius: 0 }), RangeError)
})

// In the plane

const window = makeWindow({ x: [0, 10], y: [0, 50] }, 500, 250) // 50 and 5 pixels per unit
const marks = (list, options) => resolve(flatArrows(list, options), window)
const pixels = stroke => stroke.map(window.toPixel)

test('flat arrows end at the point plus the vector, on axes of any scale', () => {
  const [{ strokes }] = marks([
    [
      [2, 10],
      [4, 20],
    ],
  ])
  near(strokes[0].flat(), [2, 10, 6, 30], 1e-9)
  const [left, tip, right] = pixels(strokes[1])
  near(tip, window.toPixel([6, 30]), 1e-9)
  // The head is symmetric on the screen, behind the tip.
  const back = [left, right].map(([u, v]) => [u - tip[0], v - tip[1]])
  back.forEach(b => near([Math.hypot(...b)], [10]))
  const along = [200 / Math.hypot(200, 100), -100 / Math.hypot(200, 100)]
  back.forEach(b => near([b[0] * along[0] + b[1] * along[1]], [-10 * Math.cos(0.4)]))
  const across = back.map(b => b[0] * along[1] - b[1] * along[0])
  near([across[0] + across[1], Math.abs(across[0])], [0, 10 * Math.sin(0.4)])
})

test('the head of a short flat arrow is a part of its length', () => {
  const [{ strokes }] = marks([
    [
      [5, 25],
      [0.2, 0],
    ],
  ]) // 10 pixels
  const [side, tip] = pixels(strokes[1])
  near([Math.hypot(side[0] - tip[0], side[1] - tip[1])], [4])
})

test('flat arrows of equal length are equal in pixels and point the way the vector does', () => {
  const [{ strokes }] = marks(
    [
      [
        [5, 25],
        [1e-9, 0],
      ],
      [
        [5, 25],
        [0, -8],
      ],
      [
        [5, 25],
        [1, 10],
      ],
    ],
    { length: 20, anchor: 'middle' },
  )
  const ends = [0, 2, 4].map(i => pixels(strokes[i]).flat())
  near(ends[0], [240, 125, 260, 125])
  near(ends[1], [250, 115, 250, 135])
  const h = 10 * Math.SQRT1_2
  near(ends[2], [250 - h, 125 + h, 250 + h, 125 - h])
})

test('a flat zero vector is a dot, and a missing one is reported', () => {
  const [, dots] = marks(
    [
      [
        [1, 1],
        [1, 1],
      ],
      [
        [3, 4],
        [0, 0],
      ],
    ],
    { length: 20, color: 'red' },
  )
  assert.deepEqual([dots.mark, dots.points, dots.color], ['points', [[3, 4]], 'red'])
  const view = { x: [0, 10], y: [0, 10] }
  assert.deepEqual(
    render(
      flatArrows([
        [
          [1, 1],
          [0, 0],
        ],
        [
          [2, 2],
          [1, 0],
        ],
      ]),
      view,
    ).problems,
    [],
  )
  const { problems } = render(
    flatArrows([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [2, 3],
        [NaN, 1],
      ],
    ]),
    view,
  )
  assert.deepEqual(problems, ['There is no arrow at (2, 3) for the vector (NaN, 1)'])
  assert.throws(() => render(flatArrows([]), { x: [1, 10], y: [1, 10], log: 'x' }), /not straight/)
  assert.throws(() => flatArrows([], { length: -1 }), RangeError)
})
