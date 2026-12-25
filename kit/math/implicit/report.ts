import { dot, type Vector } from '../continuation/rows.ts'
import { along, correct, distance, type Equations } from './equations.ts'
import type { Chart, Growth, Stop, StopReason } from './grow.ts'
import type { Face } from './join.ts'
import { topology } from './topology.ts'
import { agreement } from './tangent.ts'

/** A boundary loop that is not the edge of the region. */
export interface Hole {
  /** Vertices around it. */
  readonly loop: number[]
  /** Reasons growth stopped there. Empty if charts exist but did not join. */
  readonly reasons: StopReason[]
  /** The isolated singular point it surrounds, if one was found. */
  readonly singular: Vector | undefined
}

export interface Report {
  /** No hole, bad edge, pinched vertex, unused chart, reversed face or limit.
   * This says nothing about pieces of the surface the seeds did not reach. */
  readonly clean: boolean
  readonly components: number
  readonly euler: number
  /** Loops along the edge of the region. */
  readonly rims: number[][]
  readonly holes: Hole[]
  readonly badEdges: [number, number][]
  readonly pinched: number[]
  /** Charts in no triangle. */
  readonly unused: number[]
  /** Faces whose corners disagree about which side is up. */
  readonly reversed: number[]
  /** Whether growth ran out of charts. */
  readonly limited: boolean
  /** Largest |F|/|∇F| at edge midpoints and face centres: an estimate, to first
   * order, of the distance from the flat triangles to the surface. */
  readonly error: number
}

export function reportOn(
  F: Equations,
  gradient: Equations | undefined,
  { charts, stops, limited }: Growth,
  faces: readonly Face[],
): Report {
  const { boundary, ...counts } = topology(charts.length, faces)
  const isRim = (loop: number[]) => loop.every((i) => charts[i]!.rim)
  const holes = boundary
    .filter((loop) => !isRim(loop))
    .map((loop) => explain(loop.map((i) => charts[i]!), loop, stops, F, gradient))
  const reversed = faces.flatMap((face, i) => (facesUp(face, charts) ? [] : [i]))
  const defects = [holes, reversed, counts.badEdges, counts.pinched, counts.unused]
  return {
    clean: !limited && charts.length > 0 && defects.every((list) => list.length === 0),
    ...counts,
    rims: boundary.filter(isRim),
    holes,
    reversed,
    limited,
    error: largestError(F, charts, faces),
  }
}

function facesUp([i, j, k]: Face, charts: readonly Chart[]) {
  const p = charts[i]!.point
  const u = along(charts[j]!.point, p, -1)
  const v = along(charts[k]!.point, p, -1)
  return [i, j, k].every((corner) => agreement({ e: u, f: v }, charts[corner]!.frame) > 0)
}

function explain(rim: Chart[], loop: number[], stops: readonly Stop[], F: Equations, gradient: Equations | undefined): Hole {
  const atHole = stops.filter(({ point }) => rim.some((c) => distance(c.point, point) < 1.2 * c.spacing))
  const reasons = [...new Set(atHole.map(({ reason }) => reason))]
  return { loop, reasons, singular: gradient && singularPoint(rim, F, gradient) }
}

/** Solve ∇F = 0 from the middle of a hole. The answer counts only if it lies
 * inside the hole and on the surface. */
function singularPoint(rim: readonly Chart[], F: Equations, gradient: Equations) {
  let middle: Vector = new Float64Array(rim[0]!.point.length)
  for (const { point } of rim) middle = along(middle, point, 1 / rim.length)
  const radius = Math.max(...rim.map(({ point }) => distance(point, middle)))
  const point = correct(middle, radius, gradient)
  if (!point || distance(point, middle) > 2 * radius) return undefined
  // At a nondegenerate critical point, F = ½ D²F(d,d) at distance |d|. The value
  // must be far below what one hole radius would produce.
  const bend = Math.max(...gradient(point).map((row) => Math.sqrt(dot(row.gradient, row.gradient))))
  return Math.abs(F(point)[0]!.value) < 1e-8 * bend * radius ** 2 ? point : undefined
}

function largestError(F: Equations, charts: readonly Chart[], faces: readonly Face[]) {
  let largest = 0
  function check(...corners: number[]) {
    let middle: Vector = new Float64Array(charts[0]!.point.length)
    for (const i of corners) middle = along(middle, charts[i]!.point, 1 / corners.length)
    for (const { value, gradient } of F(middle)) {
      largest = Math.max(largest, Math.abs(value) / Math.sqrt(dot(gradient, gradient)))
    }
  }
  for (const [i, j, k] of faces) {
    check(i, j, k)
    check(i, j)
    check(j, k)
    check(k, i)
  }
  return largest
}
