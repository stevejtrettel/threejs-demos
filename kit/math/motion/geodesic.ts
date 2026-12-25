import { Dop853 } from '../integrate/dop853.ts'
import type { OdeEvent } from '../integrate/events.ts'
import { record } from '../integrate/solve.ts'
import { mechanicalSystem } from './mechanical.ts'
import type { MetricField } from './metric.ts'

export interface GeodesicOptions {
  /** Relative and absolute error allowed per step. Default 1e-10. */
  tolerance?: number
  maxStep?: number
  /** Events see the state [q¹ … qⁿ, p₁ … pₙ], where p = g(v, ·). */
  events?: readonly OdeEvent[]
}

/** The geodesic with a given starting point and velocity, for affine parameter
 * 0 ≤ s ≤ to. A negative end follows it backward. g(v, v) is constant along the
 * curve, so a unit vector gives arc length and a null vector gives a light ray.
 *
 * It can end early, at a terminal event or where the coordinates break down.
 * Check status, and t for the parameter reached. */
export function geodesic(
  g: MetricField, point: ArrayLike<number>, velocity: ArrayLike<number>, to: number,
  { tolerance = 1e-10, maxStep = Infinity, events = [] }: GeodesicOptions = {},
) {
  if (to === 0 || !Number.isFinite(to)) throw new RangeError('Expected a finite nonzero parameter')
  const n = g.space.size
  const start = Float64Array.of(...Array.from(point), ...g.at(point).lower(velocity))
  const system = mechanicalSystem(g)
  system.energy(start) // Throws where the metric is degenerate.
  const solver = new Dop853(system, { rtol: tolerance, atol: tolerance, hmax: maxStep })
  const run = record(solver, start, { from: 0, to, events })
  const { trajectory } = run
  if (!trajectory) throw new Error('Geodesic could not start: ' + run.status)
  return {
    ...run,
    trajectory,
    at(s: number) {
      const state = trajectory.evaluate(s)
      const q = state.slice(0, n)
      return { point: q, velocity: g.at(q).raise(state.subarray(n)) }
    },
  }
}

export type Geodesic = ReturnType<typeof geodesic>
