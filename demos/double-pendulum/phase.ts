import * as T from 'three-study/webgpu'
import { uniform, vec3 } from 'three-study/tsl'
import { coordinateView, type Axis } from './coordinate-view.ts'
import { coordinateGrid, coordinateNode } from './coordinate-grid.ts'

const coordinates = [
  { label: 'θ₁', axis: 'angle' },
  { label: 'θ₂', axis: 'angle' },
  { label: 'ω₁', axis: { limit: 4 } },
  { label: 'ω₂', axis: { limit: 5 } },
] as const satisfies readonly { label: string; axis: Axis }[]
export const pairs = (
  [
    [0, 2],
    [1, 3],
    [0, 1],
    [2, 3],
  ] as const
).map(([i, j]) => {
  const x = coordinates[i],
    y = coordinates[j]
  return {
    i,
    j,
    x: x.label,
    y: y.label,
    flat: coordinateView(x.axis, y.axis, false),
    wrapped: coordinateView(x.axis, y.axis),
  }
})

export function phaseView(group: T.Group) {
  const cylinder = coordinateGrid(pairs[0]!.wrapped),
    torus = coordinateGrid(pairs[2]!.wrapped)
  group.add(cylinder.mesh, torus.mesh)
  const index = uniform(0),
    wrapped = uniform(1),
    rotation = uniform(new T.Matrix3())
  const angles = { cylinder: [0.34, -0.85], torus: [0.84, -0.32] }
  function current() {
    const pair = pairs[index.value]!
    return { pair, view: wrapped.value ? pair.wrapped : pair.flat }
  }
  function reset() {
    angles.cylinder = [0.34, -0.85]
    angles.torus = [0.84, -0.32]
    wrapped.value = 1
    index.value = 0
  }
  function orient(dx = 0, dy = 0) {
    const { shape } = current().view
    cylinder.mesh.visible = shape === 'cylinder'
    torus.mesh.visible = shape === 'torus'
    if (shape === 'plane') {
      rotation.value.identity()
      return
    }
    const pose = angles[shape]
    pose[0] = T.MathUtils.clamp(pose[0]! + dy * 0.009, -Math.PI / 2, Math.PI / 2)
    pose[1] = pose[1]! + dx * 0.009
    const mesh = shape === 'torus' ? torus.mesh : cylinder.mesh
    mesh.rotation.set(pose[0]!, pose[1]!, 0)
    rotation.value.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(mesh.rotation))
  }
  function project(p: T.Node<'vec4'>) {
    const values = [p.x, p.y, p.z, p.w] as const
    let out: T.Node<'vec3'> = vec3(0, 0, 0)
    pairs.forEach((pair, i) => {
      const s = values[pair.i],
        t = values[pair.j]
      const flat = coordinateNode(pair.flat, s, t)
      const pos =
        pair.wrapped.shape === 'plane'
          ? flat
          : wrapped.equal(1).select(coordinateNode(pair.wrapped, s, t), flat)
      out = index.equal(i).select(pos, out)
    })
    return rotation.mul(out)
  }
  function pick(data: Float32Array, start: number) {
    const { pair, view } = current()
    return new T.Vector3(
      ...view.project(data[start + pair.i]!, data[start + pair.j]!),
    ).applyMatrix3(rotation.value)
  }
  return {
    index,
    wrapped,
    current,
    reset,
    orient,
    project,
    pick,
    paint(dark: boolean) {
      for (const grid of [cylinder, torus])
        grid.paint(dark ? '#286b91' : '#64aaca', dark ? '#8cdded' : '#11597a')
    },
    dispose() {
      cylinder.dispose()
      torus.dispose()
    },
  }
}
