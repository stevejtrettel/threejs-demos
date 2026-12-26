import { add, cross, curve, Dop853, dot, normalize, record, requireComplete, scale } from 'kit/math'
import type { Curve, Trajectory, Triple } from 'kit/math'

/** The ellipsoid (x/a)² + (y/b)² + (z/c)² = 1. */
export const axes: Triple = [1.2, 1, 0.85]
export const directions = 360
/** Long enough that every geodesic has passed its first conjugate point. */
export const reach = 4.4

/** The nearest of the four points where both principal curvatures agree. */
export function umbilicNear([x, , z]: Triple): Triple {
  const [a, b, c] = [axes[0] ** 2, axes[1] ** 2, axes[2] ** 2]
  const along = Math.sqrt((a * (a - b)) / (a - c))
  const up = Math.sqrt((c * (b - c)) / (a - c))
  return [x < 0 ? -along : along, 0, z < 0 ? -up : up]
}

export interface Ray {
  /** Distances to the first conjugate point and to the cut point. */
  readonly conjugate: number
  readonly cut: number
  at(r: number): Triple
  /** How the point at distance r moves as the angle grows: the Jacobi field, tangent to the front. */
  spread(r: number): Triple
}

export interface Spray {
  readonly start: Triple
  /** The principal directions at the start, the less curved one first. */
  readonly frame: readonly [Triple, Triple]
  /** Ray k leaves at the angle 2πk/n from the first principal direction. */
  readonly rays: readonly Ray[]
}

export function onEllipsoid(x: ArrayLike<number>): Triple {
  const size = Math.hypot(x[0]! / axes[0], x[1]! / axes[1], x[2]! / axes[2])
  return [x[0]! / size, x[1]! / size, x[2]! / size]
}

/** Half the gradient of the equation: a vector along the outward normal. */
export function gradient(x: ArrayLike<number>): Triple {
  return [x[0]! / axes[0] ** 2, x[1]! / axes[1] ** 2, x[2]! / axes[2] ** 2]
}

/**
 * A unit speed geodesic in space together with its Jacobi field j, in the order x, x', j, j'.
 * Coordinates of space have no poles, and geodesics from one point go through every chart's edge.
 */
const jacobi = {
  dimension: 8,
  rhs(_t: number, y: Float64Array, out: Float64Array) {
    let bend = 0
    let steepness = 0
    for (let i = 0; i < 3; i++) {
      const w = 1 / axes[i]! ** 2
      bend += w * y[3 + i]! ** 2
      steepness += (w * y[i]!) ** 2
    }
    for (let i = 0; i < 3; i++) {
      out[i] = y[3 + i]!
      out[3 + i] = (-bend / steepness) * (y[i]! / axes[i]! ** 2)
    }
    const curvature = 1 / (axes[0] * axes[1] * axes[2] * steepness) ** 2
    out[6] = y[7]!
    out[7] = -curvature * y[6]!
  },
}

export function spray(start: Triple, count = directions): Spray {
  const frame = principalDirections(start)
  const solver = new Dop853(jacobi, { rtol: 1e-9, atol: 1e-9 })
  const shots = Array.from({ length: count }, (_, k) => {
    const angle = (2 * Math.PI * k) / count
    const direction = add(scale(Math.cos(angle), frame[0]), scale(Math.sin(angle), frame[1]))
    return shoot(solver, start, direction)
  })
  const rays = shots.map((shot, k) => ({
    conjugate: shot.conjugate,
    cut: meeting(shot, shots[(count - k) % count]!),
    at: (r: number) => position(shot.path.evaluate(r)),
    spread: (r: number) => spread(shot.path.evaluate(r)),
  }))
  return { start, frame, rays }
}

interface Shot {
  readonly path: Trajectory
  readonly conjugate: number
}

function shoot(solver: Dop853, start: Triple, direction: ArrayLike<number>): Shot {
  const run = requireComplete(
    record(solver, [...start, direction[0]!, direction[1]!, direction[2]!, 0, 1], {
      from: 0,
      to: reach,
      events: [{ name: 'conjugate', g: (_t, y) => y[6]!, slope: (_t, y) => y[7]! }],
    }),
  )
  const first = run.events[0]
  if (!first) throw new RangeError('a geodesic ended before its conjugate point')
  return { path: run.trajectory, conjugate: first.t }
}

/**
 * The equations of a geodesic separate on an ellipsoid. So two geodesics that leave as mirror
 * images in the first principal direction meet again at equal distances, and Itoh and Kiyohara
 * proved that this is the cut point. The two on the axis itself are cut where they are conjugate.
 */
function meeting(shot: Shot, mirror: Shot): number {
  if (shot === mirror) return shot.conjugate
  const closing = (r: number) => {
    const p = shot.path.evaluate(r)
    const q = mirror.path.evaluate(r)
    let rate = 0
    for (let i = 0; i < 3; i++) rate += (p[i]! - q[i]!) * (p[3 + i]! - q[3 + i]!)
    return rate
  }
  let far = Math.min(shot.conjugate, mirror.conjugate)
  let near = 0.6 * far
  for (let i = 0; i < 30; i++) {
    const middle = (near + far) / 2
    if (closing(middle) < 0) near = middle
    else far = middle
  }
  return far
}

export function principalDirections(p: Triple): [Triple, Triple] {
  const normal = normalize(gradient(p))
  const away: Triple = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = normalize(cross(away, normal))
  const v = cross(normal, u)
  const twist = dot(gradient(u), v)
  const angle = Math.atan2(-2 * twist, dot(gradient(v), v) - dot(gradient(u), u)) / 2
  const first = add(scale(Math.cos(angle), u), scale(Math.sin(angle), v)) as Triple
  return [first, cross(normal, first)]
}

/** The front at distance r, by the angle at the start. Both its points and its tangents are known. */
export function front(from: Spray, r: number): Curve<Triple> {
  const n = from.rays.length
  const step = (2 * Math.PI) / n
  const points = from.rays.map(ray => ray.at(r))
  const tangents = from.rays.map(ray => ray.spread(r))
  return curve([0, 2 * Math.PI], angle => {
    const k = Math.floor(angle / step)
    const t = angle / step - k
    const [here, next] = [k % n, (k + 1) % n]
    const [p, q, dp, dq] = [points[here]!, points[next]!, tangents[here]!, tangents[next]!]
    const rise = t * t * (3 - 2 * t)
    const leave = t * (1 - t) ** 2 * step
    const arrive = t * t * (t - 1) * step
    const at = (i: 0 | 1 | 2) => (1 - rise) * p[i] + rise * q[i] + leave * dp[i] + arrive * dq[i]
    return [at(0), at(1), at(2)]
  })
}

/** The intervals of angles whose geodesics are still shortest at distance r. */
export function shortest(from: Spray, r: number): [number, number][] {
  const n = from.rays.length
  const step = (2 * Math.PI) / n
  const left = (k: number) => from.rays[k % n]!.cut - r
  const intervals: [number, number][] = []
  let begin = left(0) > 0 ? 0 : null
  for (let k = 0; k < n; k++) {
    const [here, next] = [left(k), left(k + 1)]
    if (here > 0 === next > 0) continue
    const crossing = step * (k + here / (here - next))
    if (begin === null) begin = crossing
    else {
      intervals.push([begin, crossing])
      begin = null
    }
  }
  if (begin !== null) intervals.push([begin, 2 * Math.PI])
  return intervals
}

/** The first conjugate point on every geodesic. It closes up. */
export function conjugateLocus(from: Spray): Triple[] {
  const points = from.rays.map(ray => ray.at(ray.conjugate))
  return [...points, points[0]!]
}

/** The cut points. Mirror images share theirs, so half of the angles give all of them. */
export function cutLocus(from: Spray): Triple[] {
  return from.rays.slice(0, from.rays.length / 2 + 1).map(ray => ray.at(ray.cut))
}

/** Cusps of the front: the Jacobi field changes sign between neighboring geodesics. */
export function countCusps(from: Spray, r: number): number {
  const turned = from.rays.map(ray => r > ray.conjugate)
  return turned.filter((side, k) => side !== turned[(k + 1) % turned.length]).length
}

function spread(y: ArrayLike<number>): Triple {
  const outward = normalize(gradient(y))
  return scale(y[6]!, cross(outward, [y[3]!, y[4]!, y[5]!])) as Triple
}

function position(y: ArrayLike<number>): Triple {
  return [y[0]!, y[1]!, y[2]!]
}
