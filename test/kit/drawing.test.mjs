import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, Matrix4, MeshPhysicalNodeMaterial, Raycaster, Vector3 } from 'three-study/webgpu'
import { curve, surface } from 'kit/math'
import { ball, balls, itemAt, rods, sheet, tube } from 'kit/three'
import { disk, radius, section } from '../../demos/saddle/model.ts'

const at = (attr, i) => new Vector3().fromBufferAttribute(attr, i)
const plane = surface([-1, 1], [0, 1], (x, y) => [x, y, 0])
const line = curve([-1, 1], t => [t, 0, 0])

test('a sheet preserves the sampling order, orientation and normalized chart coordinates', () => {
  const patch = sheet(plane, { samples: [3, 2], grid: [6, 4] })
  const { position, normal, uv } = patch.geometry.attributes
  assert.ok(patch.material.isMeshPhysicalNodeMaterial && patch.material.colorNode)
  assert.deepEqual([...patch.geometry.index.array], [0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5])
  assert.deepEqual([...uv.array], [0, 0, 0.5, 0, 1, 0, 0, 1, 0.5, 1, 1, 1])
  assert.equal(patch.issues.size, 0)
  patch.plan.forEach((x, y, k) => {
    assert.deepEqual(at(position, k).toArray(), [x, y, 0])
    assert.equal(normal.getZ(k), 1)
  })
  patch.dispose()
})

test('a failed sample removes every incident quad and preserves the others', () => {
  const hole = surface([0, 3], [0, 2], (x, y) => [x, y, x === 1 && y === 1 ? NaN : 0])
  const patch = sheet(hole, { samples: [4, 3] })
  assert.deepEqual([...patch.issues.keys()], [5])
  assert.deepEqual([...patch.geometry.index.array], [2, 3, 6, 6, 3, 7, 6, 7, 10, 10, 7, 11])
  assert.ok(Number.isFinite(patch.geometry.boundingSphere.radius))
  patch.dispose()
})

test('the moving tube keeps its buffers, radius and orientation through a straight section', () => {
  const mesh = tube(section(Math.PI / 4), { segments: 16, sides: 8, radius: 0.04 })
  const { geometry } = mesh
  const { position, normal, uv } = geometry.attributes
  const indices = geometry.index
  geometry.computeBoundingBox()
  for (const theta of [0, Math.PI / 2, (3 * Math.PI) / 4, Math.PI]) {
    mesh.update(section(theta))
    assert.equal(mesh.geometry, geometry)
    assert.equal(geometry.index, indices)
    assert.equal(geometry.attributes.position, position)
    assert.equal(geometry.attributes.normal, normal)
    assert.equal(geometry.attributes.uv, uv)
    for (let i = 0; i <= 16; i++) {
      const t = radius * (i / 8 - 1)
      const center = new Vector3(
        t * Math.cos(theta),
        t * Math.sin(theta),
        0.5 * Math.sin(2 * theta) * t * t,
      )
      for (let j = 0; j <= 8; j++) {
        const p = at(position, 9 * i + j),
          n = at(normal, 9 * i + j)
        assert.ok(geometry.boundingBox.containsPoint(p))
        assert.ok(Math.abs(n.length() - 1) < 1e-6)
        assert.ok(p.sub(center).distanceTo(n.multiplyScalar(0.04)) < 1e-6)
      }
    }
    const a = at(position, 0),
      b = at(position, 1),
      c = at(position, 9)
    assert.ok(b.sub(a).cross(c.sub(a)).dot(at(normal, 0)) > 0)
  }
  mesh.dispose()
  assert.throws(() => mesh.update(line), /disposed/)
})

test('a nonplanar loop closes the transported frame across both texture seams', () => {
  const loop = curve([0, 2 * Math.PI], t => [
    Math.cos(t),
    Math.sin(t),
    0.3 * Math.sin(2 * t) + 0.2 * Math.cos(3 * t),
  ])
  const mesh = tube(loop, { closed: true, segments: 64, sides: 8 })
  const { position, normal, uv } = mesh.geometry.attributes
  for (let j = 0; j <= 8; j++) {
    const k = 64 * 9 + j
    assert.equal(uv.getX(j), 0)
    assert.equal(uv.getX(k), 1)
    assert.equal(uv.getY(j), uv.getY(k))
    for (const attr of [position, normal]) assert.ok(at(attr, j).distanceTo(at(attr, k)) < 1e-6)
  }
  for (let i = 0; i <= 64; i++) {
    const k = 9 * i
    assert.equal(uv.getY(k), 0)
    assert.equal(uv.getY(k + 8), 1)
    assert.equal(uv.getX(k), uv.getX(k + 8))
    for (const attr of [position, normal]) assert.ok(at(attr, k).distanceTo(at(attr, k + 8)) < 1e-6)
  }
  mesh.dispose()
})

test('an invalid tube update leaves the last valid mesh intact', () => {
  assert.throws(() => tube(line, { closed: true }), /coincident/)
  assert.throws(() => tube(line, { sides: 2 }), RangeError)
  const mesh = tube(line, { segments: 8 })
  const data = mesh.geometry.attributes.position.array
  const original = data.slice()
  assert.throws(() => mesh.update(curve([0, 1], () => [0, 0, 0])), /regular/)
  assert.throws(() => mesh.update(curve([0, 1], t => [t, 0, 1e40])), /float32/)
  assert.deepEqual(data, original)
  mesh.dispose()
})

test('drawings release owned resources once and leave shared materials alone', () => {
  for (const create of [
    material => tube(line, { material }),
    material => sheet(disk, { material, samples: [9, 9] }),
  ]) {
    for (const borrowed of [undefined, new MeshPhysicalNodeMaterial()]) {
      const mesh = create(borrowed)
      let buffers = 0,
        materials = 0
      mesh.geometry.addEventListener('dispose', () => ++buffers)
      mesh.material.addEventListener('dispose', () => ++materials)
      mesh.dispose()
      mesh.dispose()
      assert.equal(buffers, 1)
      assert.equal(materials, borrowed ? 0 : 1)
      borrowed?.dispose()
    }
  }
})

test('a tube leaves a gap where its curve has no value, and closes it again', () => {
  const hole = width => curve([-1, 1], t => (Math.abs(t) < width ? [NaN, 0, 0] : [t, t * t, 0]))
  const mesh = tube(hole(0.25), { segments: 20, sides: 6, radius: 0.05 })
  /** Pieces of the tube, each with two triangles for each side. */
  const drawn = () => {
    const { array } = mesh.geometry.index
    let triangles = 0
    for (let i = 0; i < array.length; i += 3) triangles += Number(array[i] !== array[i + 1])
    return triangles / 12
  }
  // Samples at -0.2 … 0.2 are missing, so 14 of the 20 pieces remain.
  assert.equal(mesh.issues.size, 5)
  assert.equal(drawn(), 14)
  const index = mesh.geometry.index
  mesh.update(hole(0))
  assert.deepEqual([mesh.issues.size, drawn()], [0, 20])
  assert.equal(mesh.geometry.index, index)
  assert.ok(mesh.geometry.getAttribute('position').array.every(Number.isFinite))
  mesh.update(hole(2))
  assert.deepEqual([mesh.issues.size, drawn()], [21, 0])
  mesh.dispose()
  const mistake = curve([0, 1], () => {
    throw new TypeError('a bug')
  })
  assert.throws(() => tube(mistake), /a bug/)
})

test('every drawing changes color by update and names what a hit is on', () => {
  const red = new Color('red').getHex()
  const line = curve([0, 1], t => [t, 0, 0])
  const flat = surface([0, 1], [0, 1], (u, v) => [u, v, 0])
  for (const [make, data] of [
    [tube, line],
    [sheet, flat],
    [ball, [0, 0, 0]],
  ]) {
    const mesh = make(data, { color: 'blue' })
    mesh.update(data, { color: 'red' })
    assert.equal(mesh.material.color.getHex(), red)
    mesh.dispose()
  }
  const row = balls([[0, 0, 0], null, [1, 0, 0]], { radius: 0.2, color: 'blue' })
  row.update([[0, 0, 0], null, [1, 0, 0]], { color: k => (k === 2 ? 'red' : 'blue') })
  const color = new Color()
  row.children[0].getColorAt(1, color)
  assert.equal(color.getHex(), red)
  const at = x => new Raycaster(new Vector3(x, 0, 5), new Vector3(0, 0, -1))
  assert.equal(itemAt(at(1).intersectObject(row)[0]), 2)
  const lines = rods([
    [[0, 0, 0], null, [0, 1, 0], [1, 1, 0]],
    [
      [0, 2, 0],
      [1, 2, 0],
    ],
  ])
  assert.equal(at(0.5).intersectObject(lines).length, 0)
  assert.equal(
    itemAt(new Raycaster(new Vector3(0.5, 2, 5), new Vector3(0, 0, -1)).intersectObject(lines)[0]),
    1,
  )
  assert.throws(() => ball([0, 0, 0], { turn: [1, 1, 0, 0] }), /unit quaternion/)
})

test('a rod that is nearly vertical reaches both of its joints', () => {
  for (const tilt of [1e-3, 1e-5, 1e-7]) {
    for (const height of [-100, 100]) {
      const end = [100 * tilt, height, 0]
      const drawing = rods([[[0, 0, 0], end]], { radius: 0.01 })
      const matrix = new Matrix4()
      drawing.children[0].getMatrixAt(0, matrix)
      const tip = new Vector3(0, 0.5, 0).applyMatrix4(matrix)
      assert.ok(tip.distanceTo(new Vector3(...end)) < 2e-5, `${tilt} ${height} ${tip.toArray()}`)
    }
  }
})
