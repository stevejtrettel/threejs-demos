import assert from 'node:assert/strict'
import test from 'node:test'
import { distance } from 'kit/math'
import { DoubleSide, MeshBasicNodeMaterial, Raycaster, Vector3 } from 'three-study/webgpu'
import { movingSheet, drawing } from '../../demos/unwind/drawing.ts'
import { thread, family, angleAt, phaseAt } from '../../demos/unwind/model.ts'
import { extent, limit, normal } from '../../demos/associate-family/model.ts'

test('unwinding preserves the cut, analytic normals and the identity of the GPU buffers', () => {
  const material = new MeshBasicNodeMaterial()
  const { patch, update } = movingSheet(material)
  const { position, normal: normals } = patch.geometry.attributes
  const index = patch.geometry.index
  const [nu, nv] = patch.plan.samples
  const at = i => new Vector3().fromBufferAttribute(position, i)
  for (const theta of [0, 0.001, 0.43, limit / 2, limit, 0]) {
    update(theta)
    assert.equal(patch.geometry.attributes.position, position)
    assert.equal(patch.geometry.attributes.normal, normals)
    assert.equal(patch.geometry.index, index)
    assert.equal(index.count, 6 * (nu - 1) * (nv - 1))
    const start = (nu * (nv - 1)) / 2
    assert.ok(
      Math.abs(at(start).distanceTo(at(start + nu - 1)) - 2 * Math.PI * Math.sin(theta)) < 1e-6,
    )
    const X = family(theta)
    for (let k = 0; k < position.count; k += 53) {
      const [u, v] = patch.plan.coordinate(k % nu, Math.floor(k / nu))
      const p = X.evaluate(u, v)
      assert.ok(at(k).distanceTo(new Vector3(...p)) < 1e-6)
      assert.ok(patch.geometry.boundingSphere.containsPoint(at(k)))
      assert.ok(
        new Vector3().fromBufferAttribute(normals, k).distanceTo(new Vector3(...normal(u, v))) <
          1e-6,
      )
    }
  }
  patch.dispose()
  material.dispose()
})

test('a host-cached bounding box cannot hide a hit after the sheet bends', () => {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  const { patch, update } = movingSheet(material)
  const a = 2.64
  const ray = new Raycaster(
    new Vector3(4 * Math.cos(a), 4 * Math.sin(a), a),
    new Vector3(-Math.cos(a), -Math.sin(a), 0),
  )
  const hits = () => ray.intersectObject(patch).map(hit => hit.distance)
  try {
    patch.geometry.computeBoundingBox()
    update(limit)
    const actual = hits()
    patch.geometry.computeBoundingBox()
    const fresh = hits()
    assert.ok(fresh.length > 0)
    assert.deepEqual(actual, fresh)
  } finally {
    patch.dispose()
    material.dispose()
  }
})

test('the displayed waist has unit speed and the motion is reversible from any scrub position', () => {
  for (const theta of [0, 0.17, limit / 2, 1.34, limit]) {
    assert.ok(Math.abs(angleAt(phaseAt(theta)) - theta) < 1e-12)
    const c = thread(theta)
    const h = 1e-5
    for (const u of [-3, -1.2, 0, 1.4, 3]) {
      const speed = distance(c.evaluate(u + h), c.evaluate(u - h)) / (2 * h)
      assert.ok(Math.abs(speed - 1) < 1e-9)
    }
  }
})

test('an off-grid probe stays at its coordinates as the sheet moves', () => {
  const art = drawing()
  const u = 1.315,
    v = -0.7 * extent
  art.probe(u, v)
  for (const theta of [0, limit / 2, limit]) {
    art.update(theta)
    const point = family(theta).evaluate(u, v)
    assert.deepEqual(art.pin.position.toArray(), point)
    const direction = new Vector3(0, 1, 0).applyQuaternion(art.arrow.quaternion)
    assert.ok(direction.distanceTo(new Vector3(...normal(u, v))) < 1e-12)
    const version = art.patch.geometry.attributes.position.version
    art.update(theta)
    assert.equal(art.patch.geometry.attributes.position.version, version)
  }
  art.dispose()
})
