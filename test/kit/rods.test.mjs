import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three-study/webgpu'
import { rods } from 'kit/three'

const paths = [
  [
    [0, 0, 0],
    [2, 0, 0],
    [2, 3, 0],
    [2, 3, 1],
  ],
  [[5, 5, 5]],
  [
    [0, 0, 9],
    [0, 0, 5],
  ],
  [],
]
const near = (p, q) =>
  assert.ok(new T.Vector3(...p).distanceTo(new T.Vector3(...q)) < 1e-6, `${p} is not ${q}`)

/** The drawn rods as pairs of endpoints, and the drawn balls. */
function read(drawing) {
  const [bars, balls] = drawing.children
  const m = new T.Matrix4()
  const end = (k, y) => {
    bars.getMatrixAt(k, m)
    return new T.Vector3(0, y, 0).applyMatrix4(m).toArray()
  }
  return {
    rods: Array.from({ length: bars.count }, (_, k) => [end(k, -0.5), end(k, 0.5)]),
    balls: Array.from({ length: balls.count }, (_, k) => {
      balls.getMatrixAt(k, m)
      return new T.Vector3().setFromMatrixPosition(m).toArray()
    }),
  }
}

test('every segment becomes a rod and every point a ball, in two draws', () => {
  const drawing = rods(paths)
  assert.equal(drawing.children.length, 2)
  const seen = read(drawing)
  const expected = [
    [paths[0][0], paths[0][1]],
    [paths[2][0], paths[2][1]],
    [paths[0][1], paths[0][2]],
    [paths[0][2], paths[0][3]],
  ]
  assert.equal(seen.rods.length, 4)
  expected.forEach(([p, q], k) => {
    near(seen.rods[k][0], p)
    near(seen.rods[k][1], q)
  })
  assert.equal(seen.balls.length, 7)
  drawing.dispose()
})

test('show draws the first part of each path and grows the last rod', () => {
  const drawing = rods(paths)
  drawing.showFirst(0)
  assert.deepEqual([read(drawing).rods.length, read(drawing).balls.length], [0, 3])
  drawing.showFirst(1.5)
  const seen = read(drawing)
  assert.equal(seen.rods.length, 3)
  near(seen.rods[2][0], [2, 0, 0])
  near(seen.rods[2][1], [2, 1.5, 0])
  near(seen.balls.at(-1), [2, 1.5, 0])
  drawing.showFirst(2.25)
  near(read(drawing).rods[2][1], [2, 3, 0])
  near(read(drawing).rods[3][1], [2, 3, 0.25])
  drawing.showFirst(Infinity)
  assert.deepEqual(read(drawing), read(rods(paths)))
  assert.throws(() => drawing.showFirst(-1), RangeError)
  assert.throws(() => drawing.showFirst(NaN), RangeError)
})

test('update takes more paths or fewer and keeps what is shown', () => {
  const drawing = rods([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
  ])
  drawing.children[0].castShadow = true
  drawing.showFirst(1)
  drawing.update(paths)
  assert.equal(drawing.children[0].castShadow, true)
  assert.equal(read(drawing).rods.length, 2)
  drawing.showFirst(Infinity)
  assert.deepEqual(read(drawing), read(rods(paths)))
  const [bars] = drawing.children
  drawing.update([
    [
      [0, 0, 0],
      [0, 7, 0],
    ],
  ])
  assert.equal(drawing.children[0], bars, 'a smaller drawing reuses its buffers')
  assert.equal(read(drawing).rods.length, 1)
  near(read(drawing).rods[0][1], [0, 7, 0])
})

test('repeated points, no paths and a color for each path', () => {
  const still = rods([
    [
      [1, 1, 1],
      [1, 1, 1],
      [2, 1, 1],
    ],
  ])
  assert.ok(still.children[0].instanceMatrix.array.every(Number.isFinite))
  assert.equal(read(rods([])).balls.length, 0)
  const drawing = rods(paths, { color: k => ['#ff0000', '#00ff00', '#0000ff', '#ffffff'][k] })
  const color = new T.Color()
  const seen = [0, 1, 2, 3].map(k => {
    drawing.children[0].getColorAt(k, color)
    return color.getHexString()
  })
  assert.deepEqual(seen, ['ff0000', '0000ff', 'ff0000', 'ff0000'])
  assert.throws(() => rods([[[0, 0, NaN]]]), RangeError)
  assert.throws(() => rods(paths, { radius: 0 }), RangeError)
})

test('the box around a drawing follows its update', () => {
  const drawing = rods(
    [
      [
        [0, 0, 0],
        [1, 0, 0],
      ],
    ],
    { radius: 0.1 },
  )
  const right = () => new T.Box3().setFromObject(drawing).max.x
  assert.ok(Math.abs(right() - 1.1) < 1e-6)
  drawing.update([
    [
      [100, 0, 0],
      [101, 0, 0],
    ],
  ])
  assert.ok(Math.abs(right() - 101.1) < 1e-6)
})

test('picking finds a rod far from where it was first drawn, and disposal is final', () => {
  const drawing = rods([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
  ])
  drawing.update([
    [
      [100, 0, 0],
      [101, 0, 0],
    ],
  ])
  const caster = new T.Raycaster(new T.Vector3(100.5, 0, 5), new T.Vector3(0, 0, -1))
  assert.equal(caster.intersectObject(drawing).length > 0, true)
  let freed = 0
  const material = new T.MeshStandardNodeMaterial()
  material.addEventListener('dispose', () => freed++)
  const mine = rods(paths, { material })
  mine.dispose()
  mine.dispose()
  assert.equal(freed, 0)
  assert.throws(() => mine.update(paths), /disposed/)
})
