import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshPhysicalNodeMaterial, Vector3 } from 'three-study/webgpu'
import { curve, surface } from 'kit/math'
import { sheet, tube } from 'kit/three'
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
