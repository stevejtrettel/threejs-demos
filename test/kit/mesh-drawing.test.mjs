import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { sample } from 'kit/mesh'
import { edgeInk, fieldColor, fieldSheet, meshDrawing } from 'kit/three'
import { sphere } from '../../demos/ddg/mesh.ts'

const material = new T.MeshStandardNodeMaterial()
const { x, faces } = sphere(2)
const mesh = triangleMesh({ x, faces })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b)
const values = (drawing, name) => [...drawing.geometry.getAttribute(name).array]

test('a hit gives a point of the mesh, even far from the origin', () => {
  const far = triangleMesh({ x: x.map((v, i) => (i % 3 ? v : v + 1e7)), faces })
  const drawing = meshDrawing(far, { material }),
    other = meshDrawing(far, { material })
  drawing.updateMatrixWorld()
  const ray = new T.Raycaster(new T.Vector3(1e7 + 0.31, 0.17, 5), new T.Vector3(0, 0, -1))
  const [hit] = ray.intersectObject(drawing, false)
  const p = drawing.readHit(hit)
  assert.equal(p.mesh, far)
  const [a, b, c] = far.position(p)
  assert.ok(Math.hypot(a - 1e7 - 0.31, b - 0.17) < 1e-6 && c > 0.9)
  assert.throws(() => other.readHit(hit), /hit/)
})

test('after a new mesh, hits land on it at its own place', () => {
  const drawing = meshDrawing(mesh, { material })
  const next = triangleMesh({
    x: sphere(1).x.map((v, i) => (i % 3 ? v : v + 100)),
    faces: sphere(1).faces,
  })
  drawing.update(next)
  drawing.updateMatrixWorld()
  const down = new T.Vector3(0, 0, -1)
  assert.equal(
    new T.Raycaster(new T.Vector3(0.3, 0.2, 5), down).intersectObject(drawing, false).length,
    0,
  )
  const [hit] = new T.Raycaster(new T.Vector3(100.3, 0.2, 5), down).intersectObject(drawing, false)
  const p = drawing.readHit(hit)
  assert.equal(p.mesh, next)
  near(next.position(p)[0], 100.3)
})

test('vertex values take fields and arrays, and corner values may jump', () => {
  const u = sample(mesh, x => x)
  const chart = Float64Array.from({ length: 2 * faces.length }, (_, k) => k)
  const drawing = meshDrawing(mesh, { material, vertex: { u, place: x }, corner: { chart } })
  assert.deepEqual(
    values(drawing, 'u'),
    [...faces].map(i => Math.fround(x[3 * i])),
  )
  assert.deepEqual(
    values(drawing, 'place').slice(0, 3),
    [0, 1, 2].map(k => Math.fround(x[3 * faces[0] + k])),
  )
  assert.deepEqual(values(drawing, 'chart'), [...chart])
  assert.equal(drawing.geometry.getAttribute('chart').itemSize, 2)
  assert.equal(drawing.material, material)
})

test('triangle values are the same at all three corners', () => {
  const paint = Float64Array.from({ length: 2 * mesh.triangles }, (_, k) => k)
  const drawing = meshDrawing(mesh, { material, triangle: { paint } })
  const attribute = drawing.geometry.getAttribute('paint')
  for (let k = 0; k < faces.length; k++) {
    const f = Math.floor(k / 3)
    assert.deepEqual([attribute.getX(k), attribute.getY(k)], [2 * f, 2 * f + 1])
  }
  assert.throws(
    () => drawing.update(mesh, { triangle: { paint: new Float64Array(faces.length + 1) } }),
    /1 to 4/,
  )
})

test('new values reuse the surface, and a new mesh replaces it', () => {
  const u = sample(mesh, x => x)
  const drawing = meshDrawing(mesh, { material, vertex: { u, v: u } })
  const { geometry } = drawing,
    attribute = geometry.getAttribute('u')
  let freed = 0
  geometry.addEventListener('dispose', () => freed++)
  drawing.update(mesh, { vertex: { u: sample(mesh, () => 2) } })
  assert.equal(drawing.geometry.getAttribute('u'), attribute)
  assert.ok(values(drawing, 'u').every(v => v === 2))
  assert.equal(attribute.version, 1)
  assert.deepEqual(
    values(drawing, 'v'),
    [...faces].map(i => Math.fround(x[3 * i])),
  )
  drawing.update(triangleMesh(sphere(1)))
  assert.equal(freed, 1)
  assert.equal(drawing.geometry.getAttribute('u'), undefined)
  let freedNext = 0
  drawing.geometry.addEventListener('dispose', () => freedNext++)
  drawing.dispose()
  drawing.dispose()
  assert.equal(freedNext, 1)
})

test('values of a new size free the old buffer', () => {
  const drawing = meshDrawing(mesh, { material, vertex: { place: x } })
  let freed = 0
  drawing.geometry.addEventListener('dispose', () => freed++)
  drawing.update(mesh, { vertex: { place: x } })
  assert.equal(freed, 0)
  const position = values(drawing, 'position')
  drawing.update(mesh, { vertex: { place: sample(mesh, x => x) } })
  assert.equal(drawing.geometry.getAttribute('place').itemSize, 1)
  assert.equal(freed, 1)
  assert.deepEqual(values(drawing, 'position'), position)
})

test('a mistake leaves the drawing as it was', () => {
  const u = sample(mesh, x => x),
    next = triangleMesh(sphere(1))
  const drawing = meshDrawing(mesh, { material, vertex: { u } })
  const { geometry } = drawing,
    before = values(drawing, 'u')
  assert.throws(() => drawing.update(next, { vertex: { u } }), /another mesh/)
  const twos = sample(mesh, () => 2)
  assert.throws(
    () => drawing.update(mesh, { vertex: { u: twos }, corner: { bad: new Float64Array(5) } }),
    /1 to 4/,
  )
  assert.throws(() => drawing.update(mesh, { vertex: { normal: x } }), /already belongs/)
  assert.throws(
    () => drawing.update(mesh, { vertex: { w: u }, corner: { w: new Float64Array(faces.length) } }),
    /Two values/,
  )
  assert.throws(() => drawing.update(mesh, { vertex: { u: x.map(() => 1e300) } }), /Float32/)
  assert.equal(drawing.geometry, geometry)
  assert.deepEqual(values(drawing, 'u'), before)
})

test('normals are shared across triangles', () => {
  const normal = meshDrawing(mesh, { material }).geometry.getAttribute('normal')
  const seen = new Map()
  for (let k = 0; k < faces.length; k++) {
    const i = faces[k],
      n = [normal.getX(k), normal.getY(k), normal.getZ(k)]
    assert.deepEqual(n, seen.get(i) ?? n)
    seen.set(i, n)
    assert.ok(n[0] * x[3 * i] + n[1] * x[3 * i + 1] + n[2] * x[3 * i + 2] > 0.999)
  }
})

test('field colors and edges go into any node material, and a field sheet owns its own', () => {
  const colors = {
    range: [-1, 1],
    palette: [
      [0, 0, 0],
      [255, 255, 255],
    ],
  }
  assert.ok(fieldColor('u', colors).isNode && edgeInk(2).isNode)
  assert.throws(() => fieldColor('u', { ...colors, range: [1, 1] }), /Invalid field colors/)
  const sheet = fieldSheet(
    sample(mesh, x => x),
    colors,
  )
  // An unlit surface needs no normals.
  assert.deepEqual(Object.keys(sheet.geometry.attributes).sort(), ['fieldValue', 'position'])
  sheet.update(sample(mesh, () => 0.5))
  assert.ok(values(sheet, 'fieldValue').every(v => v === 0.5))
  const small = triangleMesh(sphere(1))
  sheet.update(sample(small, () => 0.25))
  assert.deepEqual(values(sheet, 'fieldValue'), Array(3 * small.triangles).fill(0.25))
  let freed = false
  sheet.material.addEventListener('dispose', () => {
    freed = true
  })
  sheet.dispose()
  assert.ok(freed)
})
