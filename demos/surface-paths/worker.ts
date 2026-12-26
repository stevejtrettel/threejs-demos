import { sphere, torus, type Mesh } from '../ddg/mesh.ts'
import { connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { solve } from '../clebsch/model.ts'
import { surfaces, radii, shape, distance, type V } from './geometry.ts'
import { study, type Options } from './study.ts'
let data: ReturnType<typeof prepare>
export function prepare(id: number) {
  const s = surfaces[id]!
  const mesh: Mesh =
    id === 0 ? torus(48) : id < 3 ? sphere(4) : id === 3 ? solve(4, 0.04) : solve(5, 0.05)
  const { x, faces } = mesh
  if (id === 2) for (let i = 0; i < x.length; i++) x[i] = x[i]! * radii[i % 3]!
  const C = connectivity(triangleMesh({ x, faces }))
  const scalar = new Float64Array(C.vertices)
  for (let i = 0; i < C.vertices; i++) {
    const K = shape(s, Array.from(x.subarray(3 * i, 3 * i + 3))).K
    scalar[i] = 0.37 + 0.23 * Math.tanh(K / [2, 2, 2, 6, 35][id]!)
  }
  function closest(target: V, negative = false) {
    let best = Infinity,
      face = 0
    for (let i = 0; i < C.triangles; i++) {
      const a = faces[3 * i]!,
        p = Array.from(x.subarray(a * 3, a * 3 + 3))
      const d = distance(p, target)
      if (d < best && (!negative || scalar[a]! < 0.34)) {
        best = d
        face = i
      }
    }
    return face
  }
  const target = [
    [0.5, -0.94, 0.35],
    [0.4, -0.75, 0.52],
    [0.58, -0.71, 0.31],
    [0.25, -0.38, 0.38],
    [0.41, -0.63, 0.64],
  ][id]!
  return {
    s,
    C,
    mesh: { x, faces },
    scalar,
    face: closest(target),
    negative: closest(id === 0 ? [-0.32, 0.55, 0.25] : target, true),
  }
}
self.onmessage = ({ data: request }: MessageEvent<{ id: number } | Options>) => {
  try {
    if ('id' in request) {
      data = prepare(request.id)
      const { mesh, scalar, face, negative } = data
      self.postMessage({ mesh, scalar, face, negative })
    } else self.postMessage(study(data.s, data.mesh, data.C, request))
  } catch (e) {
    self.postMessage(String(e))
  }
}
