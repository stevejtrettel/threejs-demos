import * as T from 'three-study/webgpu'
import { attribute } from 'three-study/tsl'
import { triangleMesh } from 'kit/mesh-fields'
import { dot, meshView, nearestVertex } from '../_shared/studies/mesh-view.ts'
import type { Mesh } from '../ddg/mesh.ts'
import type { Anchor, Segment, XY } from './transition.ts'
import type { Pair } from './worker.ts'
import { colors } from './plane.ts'
export async function surface(canvas: HTMLCanvasElement, pick: (i: number) => void) {
  const viewer = await meshView(canvas, (p) => pick(nearestVertex(p)))
  const paint = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.65 })
  paint.colorNode = attribute<'vec3'>('region', 'vec3')
  viewer.mesh.material = paint
  const pin = dot(0.035, '#ff366d')
  viewer.world.add(pin)
  pin.visible = false
  const ink = new T.MeshBasicMaterial({ color: '#ff2860' }),
    tube = new T.CylinderGeometry(1, 1, 1, 8)
  const up = new T.Vector3(0, 1, 0),
    temp = new T.Object3D()
  let marks = new T.InstancedMesh(tube, ink, 128)
  marks.frustumCulled = false
  marks.count = 0
  viewer.world.add(marks)
  let shown = new Set<number>()
  let mesh: Mesh,
    scale = 1,
    offset = new T.Vector3()
  const vertex = (i: number) => new T.Vector3().fromArray(mesh.x, i * 3)
  function point(f: number, [u, v]: XY) {
    const j = 3 * f
    return vertex(mesh.faces[j]!)
      .multiplyScalar(1 - u - v)
      .addScaledVector(vertex(mesh.faces[j + 1]!), u)
      .addScaledVector(vertex(mesh.faces[j + 2]!), v)
      .sub(offset)
      .multiplyScalar(scale)
  }
  function show(source: Mesh, pair: Pair, whole: boolean, orient: boolean) {
    mesh = source
    const [a, b] = pair.map((c) => c.sheet) as [Pair[0]['sheet'], Pair[1]['sheet']]
    const ids = whole
      ? Array.from({ length: mesh.faces.length / 3 }, (_, i) => i)
      : [...new Set([...a.keys(), ...b.keys()])]
    shown = new Set(ids)
    const faces = new Uint32Array(3 * ids.length)
    const rgb = new Float64Array(3 * ids.length)
    const palette = ['#384b6a', ...colors].map((c) => new T.Color(c))
    const box = new T.Box3()
    const normal = new T.Vector3()
    ids.forEach((f, j) => {
      const region = Number(a.has(f)) + 2 * Number(b.has(f))
      palette[region]!.toArray(rgb, 3 * j)
      for (let k = 0; k < 3; k++) {
        const i = mesh.faces[3 * f + k]!
        faces[3 * j + k] = i
        box.expandByPoint(vertex(i))
      }
      if (region === 3) {
        const p = vertex(faces[3 * j]!)
        normal.add(
          vertex(faces[3 * j + 1]!)
            .sub(p)
            .cross(vertex(faces[3 * j + 2]!).sub(p)),
        )
      }
    })
    offset = box.getCenter(new T.Vector3())
    let r = 0
    for (const i of faces) r = Math.max(r, vertex(i).distanceTo(offset))
    scale = 1.29 / r
    const x = mesh.x.map((v, i) => (v - offset.getComponent(i % 3)) * scale)
    viewer.show(triangleMesh({ x, faces }), { triangle: { region: rgb } })
    if (orient && !whole && normal.lengthSq() > 1e-10) {
      viewer.camera.position.copy(
        normal
          .normalize()
          .add(new T.Vector3(0.25, -0.26, 0.12))
          .normalize()
          .multiplyScalar(6),
      )
      viewer.camera.lookAt(0, 0, 0)
    }
  }
  function render(strokes: Segment[][], cursor?: Anchor) {
    pin.visible = !!cursor
    if (cursor) pin.position.copy(point(cursor.face, cursor.w))
    const count = strokes.reduce((n, s) => n + s.length, 0)
    if (count > marks.instanceMatrix.count) {
      viewer.world.remove(marks)
      marks.dispose()
      marks = new T.InstancedMesh(tube, ink, count * 2)
      marks.frustumCulled = false
      viewer.world.add(marks)
    }
    let i = 0
    for (const stroke of strokes)
      for (const part of stroke) {
        if (!shown.has(part.face)) continue
        const a = point(part.face, part.a),
          b = point(part.face, part.b),
          d = b.clone().sub(a)
        if (d.lengthSq() < 1e-18) continue
        temp.position.copy(a).lerp(b, 0.5)
        temp.scale.set(0.014, d.length() + 0.006, 0.014)
        temp.quaternion.setFromUnitVectors(up, d.normalize())
        temp.updateMatrix()
        marks.setMatrixAt(i++, temp.matrix)
      }
    marks.count = i
    marks.instanceMatrix.needsUpdate = true
    viewer.render()
  }
  return { show, render }
}
