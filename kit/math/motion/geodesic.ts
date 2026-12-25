import { Dop853 } from '../integrate/dop853.ts'
import type { OdeEvent } from '../integrate/events.ts'
import { record } from '../integrate/solve.ts'
import type { MetricField } from './metric.ts'
import type { HamiltonianSystem } from './system.ts'

export interface GeodesicOptions {
  /** Relative and absolute error allowed per step. Default 1e-10. */
  tolerance?: number
  /** Largest step in the parameter. Default unlimited. */
  maxStep?: number
  /** Number of steps to try before giving up. Steps shrink without end near a
   * singularity of the coordinates. Default 10,000. */
  maxSteps?: number
  /** Events see the state [q¹ … qⁿ, p₁ … pₙ], where p = g(v, ·). */
  events?: readonly OdeEvent[]
}

/** The geodesic with a given starting point and velocity, for affine parameter
 * 0 ≤ s ≤ to. A negative end follows it backward. g(v, v) is constant along the
 * curve, so a unit vector gives arc length and a null vector gives a light ray.
 *
 * It can end early, at a terminal event or where the coordinates break down.
 * Check status, and t for the parameter reached.
 *
 * The flow is the Hamiltonian system of g without a potential. */
export function geodesic(
  g: MetricField, flow: HamiltonianSystem, point: ArrayLike<number>, velocity: ArrayLike<number>, to: number,
  options: GeodesicOptions = {},
) {
  const { tolerance = 1e-10, maxStep = Infinity, maxSteps = 10_000, events = [] } = options
  if (to === 0 || !Number.isFinite(to)) throw new RangeError('Expected a finite nonzero parameter')
  const n = g.space.size
  const start = Float64Array.of(...Array.from(point), ...g.at(point).lower(velocity))
  flow.energy(start) // Throws where the metric is degenerate.
  const solver = new Dop853(flow, { rtol: tolerance, atol: tolerance, hmax: maxStep })
  const run = record(solver, start, { from: 0, to, events, maxSteps })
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
