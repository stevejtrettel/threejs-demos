import { point, type Mesh } from '../ddg/mesh.ts'
import { Topology } from '../half-edge/topology.ts'
import { neighborhood } from '../surface-charts/patch.ts'
import { normalize, conformal, rimCrossings } from '../surface-charts/maps.ts'
import { harmonic, distortion } from '../harmonic-map/model.ts'
import type { Tri, Sheet } from './transition.ts'
export function chart(mesh: Mesh, top: Topology, center: number, radius: number, disk: boolean) {
  const { patch, faces } = neighborhood(mesh, top, center, radius)
  for (const method of disk ? ['Harmonic', 'Uniform'] : ['Conformal', 'Harmonic', 'Uniform']) {
    const coords = normalize(
      method === 'Conformal' ? conformal(patch) : harmonic(patch, method === 'Uniform'),
    )
    const d = distortion(patch, coords)
    if (d.flips || d.collapsed || rimCrossings(patch, coords)) continue
    const sheet: Sheet = new Map()
    faces.forEach((f, k) =>
      sheet.set(
        f,
        [0, 1, 2].map((j) => {
          const i = patch.faces[3 * k + j]!
          return [coords.u[i]!, coords.v[i]!]
        }) as Tri,
      ),
    )
    return { sheet, method }
  }
  throw Error('No regular map found. Try a smaller radius.')
}
export function defaults(mesh: Mesh, top: Topology, gyroid: boolean) {
  const target = gyroid ? [0.41, -0.63, 0.64] : [0.25, -0.38, 0.38]
  let first = 0,
    best = Infinity
  for (let i = 0; i < top.V; i++) {
    const p = point(mesh.x, i)
    const d = Math.hypot(...p.map((x, j) => x - target[j]!))
    if (d < best) {
      first = i
      best = d
    }
  }
  const radius = gyroid ? 0.37 : 0.44
  const { vertices } = neighborhood(mesh, top, first, radius)
  const second = vertices[Math.floor(vertices.length * (gyroid ? 0.42 : 0.47))]!
  return { centers: [first, second] as [number, number], radius }
}
