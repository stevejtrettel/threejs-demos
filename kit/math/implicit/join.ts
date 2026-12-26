import { dot, type Vector } from '../continuation/rows.ts'
import { along, correct, distance, plane, type Equations } from './equations.ts'
import type { LocalChart } from './grow.ts'
import { neighbors } from './neighbors.ts'

export type Face = readonly [number, number, number]

/** A chart near the corner p being worked on. */
interface Neighbor {
  readonly index: number
  /** Its position minus p. */
  readonly offset: Vector
  readonly length: number
  /** Its tie-breaking weight minus that of p. */
  readonly weight: number
}

// Farthest neighbour a triangle may use, in units of the spacing.
const reach = 2.4

/** Four charts on one empty ball would allow both diagonals. Tiny weights that
 * depend only on the chart decide every such tie the same way from all sides.
 * Squaring the index matters: on a grid, opposite corners have equal index
 * sums, and weights linear in the index would cancel. */
function weight(chart: LocalChart, index: number) {
  const scrambled = (index ** 2 * 0.6180339887498949) % 1
  return 1e-6 * scrambled * chart.spacing ** 2
}

/** Join charts by the restricted Delaunay rule: three charts span a triangle
 * when some ball centred on the surface touches them and contains no other.
 * [Edelsbrunner and Shah, Triangulating topological spaces, 1997] */
export function joinCharts(F: Equations, charts: readonly LocalChart[]): Face[] {
  const widest = charts.reduce((max, chart) => Math.max(max, chart.spacing), 0)
  const nearby = neighbors(reach * widest)
  charts.forEach(({ point }, i) => nearby.insert(point, i))

  function neighborsOf(i: number): Neighbor[] {
    const chart = charts[i]!
    const result: Neighbor[] = []
    for (const index of nearby.near(chart.point)) {
      const other = charts[index]!
      const length = distance(other.point, chart.point)
      if (index === i || length >= reach * chart.spacing) continue
      const offset = along(other.point, chart.point, -1)
      result.push({ index, offset, length, weight: weight(other, index) - weight(chart, i) })
    }
    return result.sort((a, b) => a.length - b.length)
  }

  const faces: Face[] = []
  charts.forEach((chart, i) => {
    const near = neighborsOf(i)
    // Find each triangle once, from its corner with the largest spacing. A
    // finer corner might not see far enough to reach the other two.
    const later = near.filter(({ index }) => {
      const { spacing } = charts[index]!
      return spacing < chart.spacing || (spacing === chart.spacing && index > i)
    })
    later.forEach((a, first) => {
      for (const b of later.slice(first + 1)) {
        if (!touchesEmptyBall(F, chart, a, b, near)) continue
        const { e, f } = chart.frame
        const area = dot(a.offset, e) * dot(b.offset, f) - dot(a.offset, f) * dot(b.offset, e)
        faces.push(area > 0 ? [i, a.index, b.index] : [i, b.index, a.index])
      }
    })
  })
  return faces
}

/** Whether a ball centred on the surface passes through the chart, a and b and
 * contains no other neighbour. */
function touchesEmptyBall(
  F: Equations,
  { point: p, spacing }: LocalChart,
  a: Neighbor,
  b: Neighbor,
  near: readonly Neighbor[],
) {
  const u = a.offset
  const v = b.offset
  const uu = dot(u, u)
  const uv = dot(u, v)
  const vv = dot(v, v)
  const det = uu * vv - uv * uv
  if (!(det > 1e-6 * uu * vv)) return false

  /** Coefficients of the projection of a vector on the plane of u and v. */
  function coefficients(du: number, dv: number) {
    return [(vv * du - uv * dv) / det, (uu * dv - uv * du) / det] as const
  }
  // The circumcentre is p + c, where 2 c·u = |u|² and 2 c·v = |v|². Each squared
  // distance from a centre is reduced by the weight of the chart.
  const [cu, cv] = coefficients((uu - a.weight) / 2, (vv - b.weight) / 2)
  const c = along(
    u.map(x => cu * x),
    v,
    cv,
  )
  const radius = Math.sqrt(dot(c, c))
  if (radius > (reach / 2) * spacing) return false

  // Points equidistant from the three corners are p + c + w, with w
  // perpendicular to u and v. Near a well sampled surface w is short.
  const rise = 0.5 * radius
  const others: (Neighbor & { gap: number })[] = []
  for (const other of near) {
    if (other === a || other === b) continue
    const d = other.offset
    const du = dot(d, u)
    const dv = dot(d, v)
    const [s, t] = coefficients(du, dv)
    // p + d is outside the ball around p + c + w when gap > 2 w·d. If gap is
    // very negative it is inside for every short w, and most triples end here.
    const gap = dot(d, d) - other.weight - 2 * dot(c, d)
    const across = Math.sqrt(Math.max(0, dot(d, d) - s * du - t * dv))
    if (gap < -2 * rise * across) return false
    others.push({ ...other, gap })
  }

  const middle = along(p, c, 1)
  const center = correct(middle, radius, F, plane(middle, u), plane(middle, v))
  if (!center || distance(center, middle) > rise) return false
  const w = along(center, middle, -1)
  return others.every(({ offset, gap }) => gap > 2 * dot(w, offset))
}
