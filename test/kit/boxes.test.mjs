import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three-study/webgpu'
import { boxes, disks } from 'kit/three'

const near = (a, b, tolerance = 1e-6) =>
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= tolerance, `${a} is not ${b}`))

/** Corners [low, high] of copy k, from the vertices that are really drawn. */
function extent(drawing, k) {
  const mesh = drawing.children[0]
  const m = new T.Matrix4()
  mesh.getMatrixAt(k, m)
  const box = new T.Box3().setFromObject(new T.Mesh(mesh.geometry.clone().applyMatrix4(m)))
  return [...box.min.toArray(), ...box.max.toArray()]
}
function colors(drawing) {
  const c = new T.Color()
  return Array.from({ length: drawing.children[0].count }, (_, k) => {
    drawing.children[0].getColorAt(k, c)
    return c.getHexString()
  })
}
const bars = n =>
  Array.from({ length: n }, (_, k) => [
    [k, 0, 0],
    [k + 1, 0, k - 2],
  ])

test('a box fills the space between its corners, in either order', () => {
  const drawing = boxes([
    [
      [0, 1, 2],
      [3, 5, 7],
    ],
    [
      [3, 0, 0],
      [1, -1, -4],
    ],
  ])
  assert.equal(drawing.children.length, 1)
  near(extent(drawing, 0), [0, 1, 2, 3, 5, 7])
  near(extent(drawing, 1), [1, -1, -4, 3, 0, 0])
})

test('a flat box keeps finite normals', () => {
  const drawing = boxes([
    [
      [0, 0, 0],
      [1, 1, 0],
    ],
  ])
  const m = new T.Matrix4()
  drawing.children[0].getMatrixAt(0, m)
  assert.ok(m.determinant() > 0)
  near(extent(drawing, 0), [0, 0, 0, 1, 1, 0])
})

test('a disk runs from face to face, in any direction', () => {
  const drawing = disks([
    [[1, 0, 0], [2, 0, 0], 3],
    [[0, 0, 5], [0, 0, 1], 2],
    [[0, -1, 0], [0, 1, 0], 0],
  ])
  near(extent(drawing, 0), [1, -3, -3, 2, 3, 3], 1e-5)
  near(extent(drawing, 1), [-2, -2, 1, 2, 2, 5], 1e-5)
  near(extent(drawing, 2), [0, -1, 0, 0, 1, 0], 1e-5)
  // A slanted disk: its rim is at the given distance from the axis.
  const p = [1, 2, 3],
    q = [2, 4, 5]
  const slanted = disks([[p, q, 0.7]]).children[0]
  const m = new T.Matrix4()
  slanted.getMatrixAt(0, m)
  const axis = new T.Line3(new T.Vector3(...p), new T.Vector3(...q))
  const rim = new T.Vector3(1, 0.5, 0).applyMatrix4(m)
  const foot = axis.closestPointToPoint(rim, false, new T.Vector3())
  near([rim.distanceTo(foot)], [0.7])
  near(foot.toArray(), q)
})

test('update follows the number of pieces and keeps its buffers when they fit', () => {
  const drawing = boxes(bars(6))
  const [mesh] = drawing.children
  mesh.castShadow = mesh.receiveShadow = true
  const { instanceMatrix, instanceColor } = mesh
  drawing.update(bars(6).reverse())
  drawing.update(bars(2))
  assert.equal(mesh.count, 2)
  drawing.update(bars(6))
  assert.equal(drawing.children[0], mesh)
  assert.equal(mesh.instanceMatrix, instanceMatrix)
  assert.equal(mesh.instanceColor, instanceColor)

  drawing.update(bars(7))
  const [larger] = drawing.children
  assert.notEqual(larger, mesh)
  assert.equal(drawing.children.length, 1)
  assert.equal(larger.count, 7)
  assert.deepEqual([larger.castShadow, larger.receiveShadow], [true, true])
  near(extent(drawing, 6), [6, 0, 0, 7, 0, 4])
  // It grew by more than it needed, so the next few are free.
  drawing.update(bars(14))
  assert.equal(drawing.children[0], larger)
  drawing.update([])
  assert.equal(larger.count, 0)
})

test('colors are read again at each update', () => {
  let heights = [1, -1, 2]
  const bar = h => [
    [0, 0, 0],
    [1, 1, h],
  ]
  const drawing = boxes(heights.map(bar), { color: k => (heights[k] < 0 ? '#ff0000' : '#00ff00') })
  assert.deepEqual(colors(drawing), ['00ff00', 'ff0000', '00ff00'])
  heights = [-1, 5]
  drawing.update(heights.map(bar))
  assert.deepEqual(colors(drawing), ['ff0000', '00ff00'])
  assert.deepEqual(colors(boxes(heights.map(bar), { color: 'white' })), ['ffffff', 'ffffff'])
})

test('a piece that cannot be drawn throws, and the drawing stays as it was', () => {
  let value = 0
  const drawing = boxes(bars(3), { color: () => value })
  const before = Array.from(drawing.children[0].instanceMatrix.array)
  const broken = bars(3)
  broken[2] = [
    [0, 0, 0],
    [1, 1, NaN],
  ]
  assert.throws(() => drawing.update(broken), /Box 2 cannot be drawn: 0,0,0,1,1,NaN/)
  broken[2] = [
    [0, 0, 0],
    [1, 1, 1e300],
  ]
  assert.throws(() => drawing.update(broken), /Box 2/)
  assert.throws(() => drawing.update([...bars(20), broken[2]]), /Box 20/)
  value = NaN
  assert.throws(() => drawing.update(bars(2)), /Box 0 has no color/)
  assert.equal(drawing.children[0].count, 3)
  assert.deepEqual(Array.from(drawing.children[0].instanceMatrix.array), before)
  value = 0
  drawing.update(bars(2))
  assert.equal(drawing.children[0].count, 2)

  assert.throws(() => boxes(broken), /Box 2/)
  const disk = [[0, 0, 0], [1, 0, 0], 1]
  assert.throws(() => disks([disk, [[0, 0, 0], [0, 0, 0], 1]]), /Disk 1 needs two different faces/)
  assert.throws(
    () => disks([disk, [[0, 0, 0], [1, 0, 0], -1]]),
    /Disk 1 needs a radius that is not negative/,
  )
  assert.throws(() => disks([[[0, 0, 0], [1, 0, 0], NaN]]), /Disk 0/)
})

test('a color that is missing or misspelled throws, and never repeats the color before it', () => {
  const palettes = [
    ['red', undefined],
    ['red', 'no such color'],
    ['red', new T.Color(NaN, 0, 0)],
  ]
  for (const palette of palettes) {
    assert.throws(() => boxes(bars(2), { color: k => palette[k] }), /Box 1 has no color/)
  }
})

test('picking names the piece, and bounds follow an update', () => {
  const drawing = boxes(bars(6))
  const moved = bars(6).map(([p, q]) => [
    [p[0] + 100, 0, 0],
    [q[0] + 100, 1, q[2]],
  ])
  // Three.js keeps bounds once it has been asked for them.
  new T.Box3().setFromObject(drawing)
  new T.Raycaster(new T.Vector3(0, 0, 50), new T.Vector3(0, 0, -1)).intersectObject(drawing)
  const { instanceMatrix, instanceColor } = drawing.children[0]
  const versions = [instanceMatrix.version, instanceColor.version]
  drawing.update(moved)
  assert.ok(
    instanceMatrix.version > versions[0] && instanceColor.version > versions[1],
    'sent to the GPU',
  )
  const caster = new T.Raycaster(new T.Vector3(104.5, 0.5, 50), new T.Vector3(0, 0, -1))
  assert.equal(caster.intersectObject(drawing)[0].instanceId, 4)
  const bounds = new T.Box3().setFromObject(drawing)
  near([...bounds.min.toArray(), ...bounds.max.toArray()], [100, 0, -2, 106, 1, 3], 1e-4)
})

test('disposal is final and leaves your material alone', () => {
  let freed = 0
  const material = new T.MeshStandardNodeMaterial()
  material.addEventListener('dispose', () => freed++)
  const drawing = boxes(bars(2), { material })
  new T.Scene().add(drawing)
  let shapes = 0
  drawing.children[0].geometry.addEventListener('dispose', () => shapes++)
  drawing.dispose()
  drawing.dispose()
  assert.equal(drawing.parent, null)
  assert.deepEqual([freed, shapes], [0, 1])
  assert.throws(() => drawing.update(bars(2)), /disposed/)

  const own = boxes(bars(2))
  own.children[0].material.addEventListener('dispose', () => freed++)
  own.dispose()
  assert.equal(freed, 1)
})

test('the renderer is told to free every buffer, when a list outgrows it and at the end', () => {
  // A renderer frees the matrices and colors of a mesh when the mesh says it is disposed.
  const drawing = boxes(bars(2))
  const freed = []
  const watch = name => drawing.children[0].addEventListener('dispose', () => freed.push(name))
  watch('first')
  drawing.update(bars(1))
  assert.deepEqual(freed, [])
  drawing.update(bars(5))
  assert.deepEqual(freed, ['first'])
  watch('second')
  drawing.dispose()
  assert.deepEqual(freed, ['first', 'second'])
})
