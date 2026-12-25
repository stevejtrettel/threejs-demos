import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three-study/webgpu'
import { triangleMesh } from 'kit/mesh-fields'
import { sphere, hemisphere } from '../common/shapes.ts'
import * as A from '../a/index.ts'
import * as drawA from '../a/drawing.ts'
import * as drawB from '../b/drawing.ts'

const material = new T.MeshStandardNodeMaterial()
const { x, faces } = sphere(2)
const far = x.map((v, i) => v + (i % 3 === 0 ? 1e7 : 0))
const ray = new T.Raycaster(new T.Vector3(1e7 + 0.31, 0.17, 5), new T.Vector3(0, 0, -1))

function pick(drawing) {
  drawing.updateMatrixWorld()
  return drawing.readHit(ray.intersectObject(drawing, false)[0])
}

test('both drawings read the same point, far from the origin', () => {
  const mesh = triangleMesh({ x: far, faces })
  const a = drawA.meshDrawing(mesh, { material, edges: 'black' })
  const b = drawB.meshDrawing({ x: far, faces }, { material })
  const p = pick(a), q = pick(b)
  assert.equal(p.face, q.face)
  assert.ok(p.weights.every((w, i) => Math.abs(w - q.weights[i]) < 1e-5))
  const [px, py] = mesh.position(p)
  assert.ok(Math.hypot(px - 1e7 - 0.31, py - 0.17) < 1e-6)
  assert.equal(a.material, material)
  assert.equal(b.material, material)
})

test('new values reuse the surface and new surfaces replace it', () => {
  const mesh = triangleMesh({ x, faces }), u = A.sample(mesh, x => x)
  const a = drawA.meshDrawing(mesh, { material, fields: { u }, edges: 'black' })
  assert.equal(a.lines.geometry.index.count, 2 * 480)
  const { geometry } = a
  a.show(mesh, { u: A.sample(mesh, () => 2) })
  assert.equal(a.geometry, geometry)
  assert.ok(geometry.getAttribute('u').array.every(v => v === 2))
  const other = triangleMesh(sphere(1))
  assert.throws(() => a.show(other, { u }), /another mesh/)
  a.show(other)
  assert.notEqual(a.geometry, geometry)

  const b = drawB.meshDrawing({ x, faces }, { material, vertex: { u: u.coefficients() } })
  assert.deepEqual([...b.geometry.getAttribute('u').array], [...faces].map(i => Math.fround(x[3 * i])))
  const corners = Float64Array.from({ length: 2 * faces.length }, (_, k) => k)
  b.recolor({ corner: { chart: corners } })
  assert.deepEqual([...b.geometry.getAttribute('chart').array], [...corners])
  assert.throws(() => b.recolor({ vertex: { u: new Float64Array(5) } }), /1 to 4/)
  assert.throws(() => b.recolor({ vertex: { normal: x } }), /already belongs/)
  b.show(hemisphere(3))
  assert.equal(b.geometry.getAttribute('u'), undefined)
})

test('normals are shared across triangles in both drawings', () => {
  const a = drawA.meshDrawing(triangleMesh({ x, faces }), { material })
  const b = drawB.meshDrawing({ x, faces }, { material })
  const na = a.geometry.getAttribute('normal'), nb = b.geometry.getAttribute('normal')
  for (let k = 0; k < faces.length; k++) {
    for (const c of ['getX', 'getY', 'getZ']) assert.equal(nb[c](k), na[c](faces[k]))
    const i = faces[k]
    assert.ok(na.getX(i) * x[3 * i] + na.getY(i) * x[3 * i + 1] + na.getZ(i) * x[3 * i + 2] > 0.999)
  }
})
