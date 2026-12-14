// Check against the kit with tsc -p docs/library/trajectory.
import {
  chartCurve, curve, lift, planarThreeBody, record, solve,
  type Curve, type RecordingStepper, type SolveOptions, type Stepper,
  type Surface, type Trajectory, type Vec3,
} from 'kit/math'

// A single solve, two ordinary curves, and one measurement along the solution.
export function choreography(stepper: RecordingStepper, initial: Float64Array, period: number) {
  const run = record(stepper, initial, {
    from: 0, to: period,
    events: [planarThreeBody([1, 1, 1]).syzygy],
  })
  const path = run.trajectory
  if (run.status !== 'ok' || !path) throw new Error('Incomplete orbit at '+run.t)
  const body = (i: 0 | 1 | 2) => curve(path.domain, t => {
    const y = path.evaluate(t)
    return [y[2*i]!, y[2*i+1]!, 0]
  })
  const first: Curve<Vec3> = body(0)
  const second: Curve<Vec3> = body(1)
  const separation = (t: number) => {
    const y = path.evaluate(t)
    return Math.hypot(y[2]!-y[0]!, y[3]!-y[1]!)
  }
  return { first, second, separation, crossings: run.events }
}

// A single MP ray can be inspected in the spatial plane and in spacetime.
// The projection retains the original time. Changing the height costs no solve.
export function ray(path: Trajectory, heightScale: number) {
  return curve(path.domain, t => {
    const y = path.evaluate(t)
    return [y[0]!, y[1]!, heightScale*t]
  })
}

// A chart belongs to the selected coordinates. A chart transition would
// require several such pieces or one projection to the ambient surface.
export function onSurface(path: Trajectory, X: Surface) {
  const uv = chartCurve(path.domain, X.domain, t => {
    const y = path.evaluate(t)
    return [y[0]!, y[1]!]
  })
  return lift(X, uv)
}

export function limits(stepper: Stepper, initial: Float64Array, options: SolveOptions) {
  const samples = solve(stepper, initial, options)
  // @ts-expect-error A sampled solution has no retained trajectory.
  samples.trajectory.evaluate(0)
  // @ts-expect-error A last-step interpolator cannot promise an owned history.
  record(stepper, initial, options)
}
