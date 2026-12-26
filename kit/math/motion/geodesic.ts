import { EvaluationError } from '../domain.ts'
import { Dop853 } from '../integrate/dop853.ts'
import type { OdeEvent } from '../integrate/events.ts'
import { record } from '../integrate/integrate.ts'
import type { Point } from '../points.ts'
import type { StepStatus } from '../integrate/types.ts'
import type { MechanicalSystem } from './mechanical.ts'
import type { MetricField } from './metric.ts'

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

/** Interpolating a step evaluates the metric at places that the step itself did
 * not. Where that fails, take the step again at half its length. */
class RecordableDop853 extends Dop853 {
  override step(limit?: number): StepStatus {
    for (let end = limit; ;) {
      const status = super.step(end)
      if (status !== 'ok') return status
      try {
        this.captureStep()
        return 'ok'
      } catch (error) {
        if (!(error instanceof EvaluationError)) throw error
      }
      const { t } = this
      this.rewind()
      const half = (t - this.t) / 2
      if (0.1 * Math.abs(half) <= Math.abs(t) * Number.EPSILON) return 'stepTooSmall'
      end = this.t + half
    }
  }
}

/** The geodesic with a given starting point and velocity, as a curve in the
 * affine parameter 0 ≤ s ≤ to. A negative end follows it backward. g(v, v) is constant along the
 * curve, so a unit vector gives arc length and a null vector gives a light ray.
 *
 * It can end early, at a terminal event or where the coordinates break down.
 * Check kind and endedBy, and t for the parameter reached.
 *
 * The flow is the Hamiltonian system of g without a potential. */
export function geodesic(
  g: MetricField,
  flow: MechanicalSystem,
  point: ArrayLike<number>,
  velocity: ArrayLike<number>,
  to: number,
  options: GeodesicOptions = {},
) {
  const { tolerance = 1e-10, maxStep = Infinity, maxSteps = 10_000, events = [] } = options
  if (to === 0 || !Number.isFinite(to)) throw new RangeError('Expected a finite nonzero parameter')
  const n = g.space.size
  const start = flow.state(point, velocity)
  const solver = new RecordableDop853(flow, { rtol: tolerance, atol: tolerance, hmax: maxStep })
  const run = record(solver, start, { from: 0, to, events, maxSteps })
  const { trajectory } = run
  if (!trajectory) throw new Error('Geodesic could not start: ' + run.reason)
  const evaluate = (s: number): Point => Array.from(trajectory.evaluate(s).subarray(0, n))
  return {
    ...run,
    trajectory,
    domain: trajectory.domain,
    coordinateSpace: g.space as object,
    evaluate,
    at(s: number) {
      const point = evaluate(s)
      const momentum = trajectory.evaluate(s).subarray(n)
      return { point, velocity: Array.from(g.at(point).raise(momentum)) as Point }
    },
  }
}

export type Geodesic = ReturnType<typeof geodesic>
