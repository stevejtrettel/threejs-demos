// Continue the inner equator of a torus. Both coordinates have period 2π.
// g = a(u,v)^2 du^2 + dv^2. Only the zero-v-winding branch near v=0.
// Use u as the clock where the geodesic has positive longitudinal velocity.
import { chartPath, metric, Dop853, record, Matrix, newton, type Chart, type Pair, type Trajectory } from 'kit/math'

const { sin, cos, tan, PI } = Math
const period = 2*PI

export function torusMetric(D: Chart, epsilon: number) {
  if (!(Math.abs(epsilon) < 1)) throw new RangeError('Expected |epsilon| < 1')
  if (D.u.a !== 0 || D.u.b !== period) throw new RangeError('Expected a full longitude period')
  function coefficients(u: number, v: number) {
    const h = epsilon*cos(3*u)
    return {
      a: 2 - cos(v) + h*sin(v),
      av: sin(v) + h*cos(v),
      avv: cos(v) - h*sin(v),
    }
  }
  const g = metric(D, (u, v) => {
    const { a, av, avv } = coefficients(u, v)
    return { A: a, B: 0, C: 1, omegaU: -av, omegaV: 0, K: -avv/a }
  })
  return { ...g, epsilon, coefficients }
}

type Metric = ReturnType<typeof torusMetric>

// Interpret a recorded solution exactly once as a path in the parameter strip.
// theta belongs to the original orthonormal frame, even when another metric
// will be used to measure the curve. Return the ODE velocity along the record.
function baseCurve(g: Metric, trajectory: Trajectory) {
  return chartPath(trajectory.domain, g.chart, u => {
    const state = trajectory.evaluate(u)
    const v = state[0]!
    const dv = g.coefficients(u, v).a*tan(state[1]!)
    return { point: [u, v], velocity: [1, dv] }
  })
}

// Section coordinates are v and angle to the unit longitude direction,
// measured in the orthonormal frame of the supplied metric.
// State: v, angle, accumulated length, row-major 2x2 section derivative.
export function segment(g: Metric, initial: Pair, from: number, to: number, tol = 1e-13) {
  const stepper = new Dop853({
    dimension: 7,
    rhs(u, y, out) {
      const theta = y[1]!
      if (!(Math.abs(theta) < PI/2)) throw new RangeError('Lost longitude as clock')
      const { a, av, avv } = g.coefficients(u, y[0]!)
      out[0] = a*tan(theta)
      out[1] = av
      out[2] = a/cos(theta)
      for (const i of [3, 4]) {
        out[i] = av*tan(theta)*y[i]! + a/cos(theta)**2*y[i+2]!
        out[i+2] = avv*y[i]!
      }
    },
  }, { rtol: tol, atol: tol })
  const run = record(stepper, [...initial, 0, 1, 0, 0, 1], { from, to })
  if (run.kind !== 'complete' || !run.trajectory) throw new Error(run.reason)
  const end: Pair = [run.y[0]!, run.y[1]!]
  return { end, derivative: run.y.slice(3), length: run.y[2]!, trajectory: run.trajectory }
}

export function shoot(g: Metric, initial: Pair, tol = 1e-13) {
  const arc = segment(g, initial, 0, period, tol)
  const residual: Pair = [arc.end[0] - initial[0], arc.end[1] - initial[1]]
  return { ...arc, metric: g, initial, residual, error: Math.hypot(...residual) }
}

// Local Newton corrector. The section removes time translation, and using
// angle removes speed scaling. Solve (DP - I) δ = -(P(z) - z).
export function correct(g: Metric, guess: Pair) {
  const identity = Matrix.identity(2)
  const result = newton(z => {
    const shot = shoot(g, [z[0]!, z[1]!])
    const jacobian = Matrix.view(shot.derivative, 2, 2).sub(identity)
    return { residual: shot.residual, jacobian, shot }
  }, guess, { maxIterations: 8, minRcond: 1e-12 })
  if (result.kind !== 'complete') throw new Error('Shooting correction: ' + result.reason)
  const { shot } = result.evaluation
  return { ...shot, curve: baseCurve(g, shot.trajectory), iterations: result.iterations }
}
