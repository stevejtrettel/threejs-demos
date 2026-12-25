import { solve } from '../clebsch/model.ts'
import { connectivity, type MeshConnectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { point, type Mesh } from '../ddg/mesh.ts'
import { surfaces, distance } from '../surface-paths/geometry.ts'
import { distortion, harmonic } from '../harmonic-map/model.ts'
import { conformal, logarithm, normalize, tangent, rimCrossings } from './maps.ts'
import { neighborhood } from './patch.ts'

export type Request = { center: number; radius: number; method: number }
export type Base = { mesh: Mesh; center: number }
let C: MeshConnectivity, id: number
function load(index: number): Base {
  id = index
  const { x, faces } = id === 3 ? solve(4, 0.04) : solve(5, 0.05)
  C = connectivity(triangleMesh({ x, faces }))
  const target = id === 3 ? [0.25, -0.38, 0.38] : [0.41, -0.63, 0.64]
  let center = 0,
    best = Infinity
  for (let i = 0; i < C.vertices; i++) {
    const d = distance(point(x, i), target)
    if (d < best) {
      best = d
      center = i
    }
  }
  return { mesh: { x, faces }, center }
}
function calculate({ center, radius, method }: Request) {
  const { patch, vertices, skipped } = neighborhood(C, center, radius)
  const s = surfaces[id]!
  const raw =
    method === 0
      ? tangent(patch, s)
      : method === 1
        ? logarithm(patch, s, radius)
        : method === 2
          ? harmonic(patch)
          : conformal(patch)
  const chart = normalize(raw)
  const total = patch.faces.length / 3
  if ('valid' in raw) {
    const valid = raw.valid as Uint8Array
    const keep: number[] = []
    for (let k = 0; k < patch.faces.length; k += 3) {
      const tri = patch.faces.subarray(k, k + 3)
      if (tri.every((i) => valid[i])) keep.push(...tri)
    }
    if (!keep.length) throw Error('No complete inverse shots. Reduce the radius.')
    patch.faces = Uint32Array.from(keep)
  }
  const metrics = distortion(patch, chart)
  const x = patch.x.slice()
  const origin = point(x, 0)
  for (let i = 0; i < x.length; i++) x[i] = (x[i]! - origin[i % 3]!) / radius
  return {
    mesh: { x, faces: patch.faces },
    metrics,
    chart,
    vertices,
    skipped,
    total,
    method,
    radius,
    center,
    crossings: total === patch.faces.length / 3 ? rimCrossings(patch, chart) : null,
    gap: 'gap' in raw ? Number(raw.gap) : null,
    residual: 'residual' in raw ? Number(raw.residual) : null,
  }
}
export type Result = ReturnType<typeof calculate>
self.onmessage = ({ data }: MessageEvent<{ id: number } | Request>) => {
  try {
    self.postMessage('id' in data ? load(data.id) : calculate(data))
  } catch (e) {
    self.postMessage(String(e))
  }
}
