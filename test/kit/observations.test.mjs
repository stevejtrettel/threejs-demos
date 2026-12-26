import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three-study/webgpu'
import { grid, sample, snapshotSurface, openSurfaceSnapshot, surface } from 'kit/math'
import { sheetFromSnapshot } from 'kit/three'
import { square } from '../../experiments/math/operators/elliptic.ts'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b)
const hitAt = (mesh, x, y) =>
  new Raycaster(new Vector3(x, y, 4), new Vector3(0, 0, -1)).intersectObject(mesh)[0]

test('one pick preserves a triangle hit and a different bilinear field reading after transfer', () => {
  const field = square(4).project((x, y) => Number(x === 0.5 && y === 0.5))
  let calls = 0
  const X = surface([0, 1], [0, 1], (x, y) => {
    calls++
    return [x, y, field(x, y)]
  })
  const samples = sample(X, grid(X.domain, { samples: [5, 5] }))
  const saved = snapshotSurface(samples, {
    source: 'nodal hat',
    revision: 3,
    reconstruction: 'bilinear',
  })
  const payload = structuredClone(saved, { transfer: [saved.values.buffer, saved.valid.buffer] })
  samples.values.fill(0)
  const observed = openSurfaceSnapshot(payload)
  near(observed.bilinear(1, 1, 0.4, 0.4)[2], 0.16)
  const mesh = sheetFromSnapshot(payload)
  const triangles = sheetFromSnapshot({ ...payload, reconstruction: 'none' })
  try {
    payload.values.fill(0)
    const hit = hitAt(mesh, 0.35, 0.35)
    const reading = mesh.readHit(hit)
    assert.equal(reading.source, 'nodal hat')
    assert.equal(reading.revision, 3)
    assert.equal(reading.faceIndex, hit.faceIndex)
    assert.deepEqual(reading.cell, [1, 1])
    near(
      reading.weights.reduce((a, b) => a + b, 0),
      1,
    )
    near(reading.coordinates[0], 0.35)
    near(reading.coordinates[1], 0.35)
    near(reading.worldPoint[2], 0)
    near(reading.reconstructed[2], field(0.35, 0.35))
    near(reading.reconstructed[2], 0.16)
    assert.equal(triangles.readHit(hitAt(triangles, 0.35, 0.35)).reconstructed, undefined)
    assert.throws(() => triangles.readHit(hit), /sheet/)
    mesh.position.z = 1
    mesh.updateMatrixWorld()
    const moved = mesh.readHit(hitAt(mesh, 0.35, 0.35))
    near(moved.worldPoint[2], 1)
    near(moved.reconstructed[2], 0.16)
    mesh.dispose()
    assert.ok(hitAt(triangles, 0.35, 0.35))
    assert.equal(calls, 25)
  } finally {
    mesh.dispose()
    triangles.dispose()
  }
})

test('saved grids preserve holes, non-unit chart axes and the support of the second triangle', () => {
  const X = surface([-2, 2], [2, 5], (u, v) => [u, v, u === -2 ? NaN : 0])
  const s = sample(X, grid(X.domain, { samples: [5, 4] }))
  const data = snapshotSurface(s, { source: 'cut', revision: 1, reconstruction: 'bilinear' })
  const read = openSurfaceSnapshot(data)
  assert.throws(() => read.bilinear(0, 0, 0.5, 0.5), /invalid/i)
  assert.throws(() => read.bilinear(4, 0, 0, 0), /cell/)
  assert.throws(() => openSurfaceSnapshot({ ...data, valid: new Uint8Array(1) }), /snapshot/)
  const mesh = sheetFromSnapshot(data)
  try {
    assert.equal(hitAt(mesh, -1.5, 2.3), undefined)
    const picked = mesh.readHit(hitAt(mesh, 0.75, 3.8))
    assert.deepEqual(picked.cell, [2, 1])
    near(picked.coordinates[0], 0.75)
    near(picked.coordinates[1], 3.8)
    near(picked.reconstructed[0], 0.75)
    near(picked.reconstructed[1], 3.8)
    assert.equal(mesh.issues.size, 4)
  } finally {
    mesh.dispose()
  }
})
