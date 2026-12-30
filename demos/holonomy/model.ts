// An arrow is carried around a loop on a surface without being turned. Gauss and Bonnet:
// it comes back turned by the total curvature inside the loop.
import {
  add,
  chart,
  chartPath,
  cross,
  inducedMetric,
  normalize,
  scale,
  through,
  type ChartPath,
  type Pair,
  type Triple,
} from 'kit/math'
import { formula, space, surfaceFromFormula, type Expr } from 'kit/math/functions'

const plane = space('chart of the surface', 2)
const ambient = space('space', 3)
const REACH = 6

/** A surface over a disk of the plane. */
export interface Ground {
  X: ReturnType<typeof surfaceFromFormula>
  g: ReturnType<typeof inducedMetric>
  /** The coordinates of a point of the surface. */
  coordinates(p: Triple): Pair
  /** Loops stay within this distance of the middle of the chart. */
  room: number
  /** The largest |K|, for the colors. */
  strongest: number
  /** The loop to begin with. */
  start: Loop
}

function ground(
  rule: (x: Expr, y: Expr) => readonly [Expr, Expr, Expr],
  rest: Pick<Ground, 'coordinates' | 'room' | 'strongest' | 'start'>,
): Ground {
  const domain = chart([-REACH, REACH], [-REACH, REACH])
  const X = surfaceFromFormula(domain, formula(plane, ambient, rule))
  return { X, g: inducedMetric(X), ...rest }
}

const height = 0.62
const wave = 1.35
export const SIZE = 3.4

export const grounds = {
  'Hills and saddles': ground(
    (x, y) => [x, y, x.mul(wave).sin().mul(y.mul(wave).sin()).mul(height)],
    {
      coordinates: ([x, y]) => [x, y],
      room: SIZE - 0.08,
      strongest: (height * wave ** 2) ** 2, // at the top of a hill
      start: { center: [-0.95, -0.85], radius: 1.2 },
    },
  ),
  // The unit sphere seen from its south pole, which is not on the chart.
  Sphere: ground(
    (x, y) => {
      const q = x.square().add(y.square()).add(1).reciprocal()
      return [x.mul(2).mul(q), y.mul(2).mul(q), q.mul(2).sub(1)]
    },
    {
      coordinates: ([x, y, z]) => scale(1 / Math.max(1 + z, 1e-3), [x, y]),
      room: 4,
      strongest: 1,
      start: { center: [0.05, -0.32], radius: 0.42 },
    },
  ),
} satisfies Record<string, Ground>
export type GroundName = keyof typeof grounds

/** A circle in the chart, or points drawn by hand. Both run counterclockwise or not, as drawn. */
export type Loop = { center: Pair; radius: number } | { points: readonly Pair[] }

/** The loop as a path for t from 0 to 1. */
export function pathOf(loop: Loop, { X }: Ground): ChartPath {
  if ('center' in loop) {
    const { center, radius } = loop
    const turn = 2 * Math.PI
    // Begin at the side toward the first view.
    const angle = (t: number) => turn * t - 1.2
    return chartPath([0, 1], X.domain, t => ({
      point: [center[0] + radius * Math.cos(angle(t)), center[1] + radius * Math.sin(angle(t))],
      velocity: [-turn * radius * Math.sin(angle(t)), turn * radius * Math.cos(angle(t))],
    }))
  }
  const curve = through(loop.points, { closed: true })
  const length = curve.domain.b
  const h = 1e-4 * length
  const at = (s: number) => curve.evaluate(((s % length) + length) % length) as Pair
  return chartPath([0, 1], X.domain, t => {
    const s = t * length
    const [before, after] = [at(s - h), at(s + h)]
    return {
      point: at(s),
      velocity: scale(length / (2 * h), [after[0] - before[0], after[1] - before[1]]),
    }
  })
}

/** The arrow on its way. */
export interface Journey {
  /** Where the arrow is at t, which way it points, and the direction out of the surface. */
  at(t: number): { point: Triple; arrow: Triple; normal: Triple }
  /** How far it has turned at the end, in radians. */
  turn: number
  length: number
}

export function carry({ X, g }: Ground, path: ChartPath): Journey {
  // The angle of the arrow against the first coordinate direction, all along the loop.
  const { trajectory } = g.transportAlong(path, { tolerance: 1e-9 })
  const [length, turn] = trajectory.evaluate(1) as unknown as Pair
  return {
    turn,
    length,
    at(t) {
      const [u, v] = path.at(t).point
      const { u: Xu, v: Xv } = X.partials(u, v)
      const normal = normalize(cross(Xu, Xv))
      const e1 = normalize(Xu)
      const e2 = cross(normal, e1)
      const angle = trajectory.evaluate(t)[1]!
      const arrow = add(scale(Math.cos(angle), e1), scale(Math.sin(angle), e2))
      return { point: X.evaluate(u, v), arrow, normal }
    },
  }
}

/** The integral of K dA over what the loop goes around, by adding up thin triangles from a
 * point in the middle. Where the loop crosses itself, each part counts as often as the loop
 * goes around it. Nothing here knows of the arrow. */
export function curvatureInside({ g }: Ground, path: ChartPath, pieces = 240): number {
  const points = Array.from({ length: pieces }, (_, i) => path.at(i / pieces))
  const middle = scale(
    1 / pieces,
    points.reduce((sum, { point }) => add(sum, point), [0, 0] as Pair),
  )
  let total = 0
  for (const { point, velocity } of points) {
    const [x, y] = [point[0] - middle[0], point[1] - middle[1]]
    const sweep = x * velocity[1] - y * velocity[0]
    for (const [s, weight] of gauss) {
      const { A, C, K } = g.frame(middle[0] + s * x, middle[1] + s * y)
      total += (weight * s * sweep * K * A * C) / pieces
    }
  }
  return total
}

/** Eight points and weights of Gauss on [0, 1]. */
const gauss = [
  [0.0198550717512319, 0.0506142681451881],
  [0.1016667612931866, 0.1111905172266872],
  [0.2372337950418355, 0.1568533229389436],
  [0.4082826787521751, 0.181341891689181],
  [0.5917173212478249, 0.181341891689181],
  [0.7627662049581645, 0.1568533229389436],
  [0.8983332387068134, 0.1111905172266872],
  [0.9801449282487681, 0.0506142681451881],
] as const

/** How often the loop goes around a point of the chart. */
export function windings(path: ChartPath, [x, y]: Pair): number {
  let total = 0
  let before = path.at(0).point
  for (let i = 1; i <= 200; i++) {
    const now = path.at(i / 200).point
    const [a, b, c, d] = [before[0] - x, before[1] - y, now[0] - x, now[1] - y]
    total += Math.atan2(a * d - b * c, a * c + b * d)
    before = now
  }
  return Math.round(total / (2 * Math.PI))
}

/** The loop moved, but kept in the room there is. */
export function moved(loop: Loop, [x, y]: Pair, room: number): Loop {
  if ('center' in loop) {
    const { center, radius } = loop
    return { radius, center: within([center[0] + x, center[1] + y], room - radius) }
  }
  const next = loop.points.map((p): Pair => [p[0] + x, p[1] + y])
  return next.every(p => Math.hypot(...p) <= room) ? { points: next } : loop
}

export function within(p: Pair, room: number): Pair {
  const r = Math.hypot(...p)
  return r > room ? scale(room / r, p) : p
}

/** The curvature at each point of a square of the chart, in rows from below, and 0 off the chart. */
export function curvatureMap({ g }: Ground, reach: number, count: number): Float32Array {
  const at = (i: number) => (2 * (i + 0.5) * reach) / count - reach
  return Float32Array.from({ length: count * count }, (_, k) => {
    return g.frame(at(k % count), at(Math.floor(k / count))).K
  })
}
