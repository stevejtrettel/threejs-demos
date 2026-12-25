import { dot, type Vector } from '../continuation/rows.ts'
import { along, correct, distance, plane, type Equations } from './equations.ts'
import type { Chart } from './grow.ts'
import { neighbors } from './neighbors.ts'

export type Face = readonly [number, number, number]

// Farthest neighbour a triangle may use, in units of the spacing.
const reach = 2.4

/** Join charts by the restricted Delaunay rule: three charts span a triangle
 * when some ball centred on the surface touches them and contains no other.
 * [Edelsbrunner and Shah, Triangulating topological spaces, 1997] */
export function joinCharts(F: Equations, charts: readonly Chart[]): Face[] {
  const widest = charts.reduce((max, chart) => Math.max(max, chart.spacing), 0)
  const nearby = neighbors(reach * widest)
  charts.forEach(({ point }, i) => nearby.insert(point, i))
  const faces: Face[] = []

  charts.forEach((chart, i) => {
    const p = chart.point
    const radius = reach * chart.spacing
    const near = nearby
      .near(p)
      .filter((j) => j !== i)
      .map((j) => ({ index: j, offset: along(charts[j]!.point, p, -1) }))
      .map((other) => ({ ...other, length: Math.sqrt(dot(other.offset, other.offset)) }))
      .filter(({ length }) => length < radius)
      .sort((a, b) => a.length - b.length)
    // Find each triangle once, from its corner with the largest spacing. A
    // finer corner might not see far enough to reach the other two.
    const later = near.filter(({ index }) => {
      const spacing = charts[index]!.spacing
      return spacing < chart.spacing || (spacing === chart.spacing && index > i)
    })
    const offsets = near.map(({ offset }) => offset)

    later.forEach(({ index: j, offset: u }, first) => {
      for (const { index: k, offset: v } of later.slice(first + 1)) {
        if (!touchesEmptyBall(F, p, u, v, offsets, radius / 2)) continue
        const { e, f } = chart.frame
        const area = dot(u, e) * dot(v, f) - dot(u, f) * dot(v, e)
        faces.push(area > 0 ? [i, j, k] : [i, k, j])
      }
    })
  })
  return faces
}

/** Whether a ball centred on the surface passes through p, p + u and p + v and
 * contains none of the points p + offset. */
function touchesEmptyBall(F: Equations, p: Vector, u: Vector, v: Vector, offsets: Vector[], largest: number) {
  // The circumcentre of the triangle is p + c with c = s u + t v.
  const uu = dot(u, u)
  const uv = dot(u, v)
  const vv = dot(v, v)
  const det = uu * vv - uv * uv
  if (!(det > 1e-6 * uu * vv)) return false
  const s = (vv * (uu - uv)) / (2 * det)
  const t = (uu * (vv - uv)) / (2 * det)
  const c = along(u.map((x) => s * x), v, t)
  const radius = Math.sqrt(dot(c, c))
  if (radius > largest) return false

  // Every point equidistant from the corners is p + c + w with w perpendicular
  // to u and v. Near a well sampled surface w is short, so most triples can be
  // discarded before solving for it: p + d lies inside all balls with |w| ≤ rise
  // when |d|² − 2 c·d < −2 rise |d⊥|, where d⊥ is the part of d perpendicular
  // to the triangle.
  const rise = 0.5 * radius
  for (const d of offsets) {
    const gap = dot(d, d) - 2 * dot(c, d)
    if (gap >= 0) continue
    const du = dot(d, u)
    const dv = dot(d, v)
    const flat = (vv * du * du - 2 * uv * du * dv + uu * dv * dv) / det
    if (gap < -2 * rise * Math.sqrt(Math.max(0, dot(d, d) - flat)) - 1e-9 * uu) return false
  }

  const middle = along(p, c, 1)
  const center = correct(middle, radius, F, plane(middle, u), plane(middle, v))
  if (!center || distance(center, middle) > rise) return false
  const toCenter = along(center, p, -1)
  return offsets.every((d) => dot(d, d) - 2 * dot(toCenter, d) > -1e-9 * uu)
}
