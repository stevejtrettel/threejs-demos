// Predators and prey, after World/worlds/ode/vectorField2DPlotter.
import {
  Dop853,
  partition,
  record,
  refine,
  samplePoint,
  type Pair,
  requireComplete,
} from 'kit/math'
import type { Arrow } from 'kit/figure'

/**
 * x' = ax - bxy   the prey grow, and are eaten
 * y' = dxy - cy   the predators eat, and die
 */
export interface Rates {
  a: number
  b: number
  c: number
  d: number
}

export const velocity = ({ a, b, c, d }: Rates, [x, y]: Pair): Pair => [
  a * x - b * x * y,
  d * x * y - c * y,
]

/** The point in the open quadrant where nothing changes. */
export const equilibrium = ({ a, b, c, d }: Rates): Pair => [c / d, a / b]

/** H = dx - c ln x + by - a ln y never changes along a solution. Its only
 * critical point is a minimum, at the equilibrium, so the solutions are closed curves. */
export const conserved = ({ a, b, c, d }: Rates, [x, y]: Pair) =>
  d * x - c * Math.log(x) + b * y - a * Math.log(y)

/**
 * The solution through a point, once around. It is solved for u = ln x and
 * v = ln y, so that x and y stay positive however small they get.
 */
export function orbit(rates: Rates, start: Pair) {
  const { a, b, c, d } = rates
  const [u0, v0] = [Math.log(start[0]), Math.log(start[1])]
  const [x, y] = equilibrium(rates)
  const [du, dv] = [u0 - Math.log(x), v0 - Math.log(y)]
  if (Math.hypot(du, dv) < 1e-6) {
    // Nearby solutions take this long.
    return { period: (2 * Math.PI) / Math.sqrt(a * c), at: (): Pair => start }
  }
  const solver = new Dop853(
    {
      dimension: 2,
      rhs(_t, w, out) {
        out[0] = a - b * Math.exp(w[1]!)
        out[1] = d * Math.exp(w[0]!) - c
      },
    },
    { rtol: 1e-12, atol: 1e-12 },
  )
  // H is convex in u and v, so each ray from the equilibrium meets the curve
  // once. Solutions run counterclockwise, and come back across their own ray
  // from its right side to its left.
  const side = (u: number, v: number) => du * (v - v0) - dv * (u - u0)
  const run = record(solver, [u0, v0], {
    from: 0,
    to: 1000,
    events: [
      { name: 'once around', g: (_t, w) => side(w[0]!, w[1]!), direction: 1, terminal: true },
    ],
  })
  const { trajectory, t, endedBy } = requireComplete(run)
  if (!endedBy) throw new Error('The solution did not close')
  return {
    period: t,
    at(time: number): Pair {
      const w = trajectory.evaluate(time - t * Math.floor(time / t))
      return [Math.exp(w[0]!), Math.exp(w[1]!)]
    },
  }
}

export type Orbit = ReturnType<typeof orbit>

/** Points of the closed curve, with more of them where the solution is fast. */
export function outline({ at, period }: Orbit) {
  return refine([0, period], at, {
    intervals: 100,
    maxSamples: 10_000,
    score: (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.05,
  }).samples.map(({ value }) => value)
}

/** The time average of a solution over one period. */
export function average({ at, period }: Orbit, n = 4000): Pair {
  let [x, y] = [0, 0]
  for (let k = 0; k < n; k++) {
    const point = at((period * k) / n)
    x += point[0] / n
    y += point[1] / n
  }
  return [x, y]
}

/** The velocity at the middle of each of n × n cells in [0, size]². */
export function fieldOn(rates: Rates, size: number, n: number): Arrow[] {
  const middles = partition([0, size], n).map(part => samplePoint(part))
  return middles.flatMap(y => middles.map((x): Arrow => [[x, y], velocity(rates, [x, y])]))
}

/** Shrink all vectors by one factor, so that the longest has the given length. */
export function fitted(field: readonly Arrow[], longest: number): Arrow[] {
  const scale = longest / Math.max(...field.map(([, v]) => Math.hypot(...v)))
  return field.map(([p, v]) => [p, [scale * v[0], scale * v[1]]])
}
