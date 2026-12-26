import { cut } from 'kit/geometry'
import { harmonicExtension, meshMetric, sample } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { requireComplete } from 'kit/math/problems'
import { sphere } from '../ddg/mesh.ts'

/** Cut the part of a unit sphere above a height, and map it to the unit disk
 * by two harmonic functions u and v. The rim point at angle θ goes to
 * θ + w sin 2θ on the circle, for a warp w below 1/2. (With sin θ in place of
 * sin 2θ the rim would move almost as under a Möbius map, which is conformal.) */
export function capChart(level: number, height: number, warp: number) {
  const { mesh } = cut(triangleMesh(sphere(level)), (_x, y) => height - y)
  const g = meshMetric(mesh)
  function extend(f: (angle: number) => number) {
    const rim = sample(mesh, (x, _y, z) => {
      const angle = Math.atan2(z, x)
      return f(angle + warp * Math.sin(2 * angle))
    })
    return requireComplete(harmonicExtension(g, rim))
  }
  const u = extend(Math.cos)
  const v = extend(Math.sin)
  // At least the area π of the disk, with equality only for a conformal map.
  const energy = (g.dirichlet(u, u) + g.dirichlet(v, v)) / 2
  return { mesh, u, v, energy }
}

export type CapChart = ReturnType<typeof capChart>

/** Without warp, u and v approach stereographic projection from the south
 * pole, scaled to the unit disk. Return the largest gap at a vertex. */
export function stereographicGap({ mesh, u, v }: CapChart, height: number) {
  const scale = Math.sqrt((1 + height) / (1 - height))
  const gap = sample(mesh, (x, y, z) => {
    const r = Math.hypot(x, y, z)
    return Math.hypot(x, z) && (scale * r) / (r + y)
  })
  const { x } = mesh.geometry()
  let largest = 0
  for (let i = 0; i < mesh.vertices; i++) {
    const r = Math.hypot(x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!)
    const k = gap.at(i) / r
    largest = Math.max(largest, Math.hypot(u.at(i) - k * x[3 * i]!, v.at(i) - k * x[3 * i + 2]!))
  }
  return largest
}

/** Move every vertex a fraction t of the way to its place (u, v) in the disk. */
export function flatten({ mesh, u, v }: CapChart, t: number) {
  const { x, faces } = mesh.geometry()
  const target = (i: number) => [u.at(Math.floor(i / 3)), 0, v.at(Math.floor(i / 3))][i % 3]!
  return triangleMesh({ x: x.map((p, i) => (1 - t) * p + t * target(i)), faces })
}
