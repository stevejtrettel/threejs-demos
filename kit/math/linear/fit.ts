import { complete, failed } from '../results.ts'
import { Matrix } from './matrix.ts'
import { system, type SystemEvaluation } from './system.ts'
import { finite, Vector, type VectorInput } from './vector.ts'

export interface FitOptions {
  method?: 'levenberg-marquardt' | 'gauss-newton'
  /** Absolute Euclidean norm of Jᵀr. */
  gradientTolerance?: number
  /** Absolute residual norm for an exact fit. */
  tolerance?: number
  maxIterations?: number
  /** Initial LM penalty relative to the largest squared column norm. */
  damping?: number
  /** Additional trials allowed per accepted iterate. */
  maxRetries?: number
}

// Minimize ||r + Jp||² + mu² ||p||² using a stacked QR solve.
// The augmented rows regularize all directions, even if J loses rank.
function regularized(J: Matrix, r: Vector, mu: number) {
  const m = J.rows,
    n = J.cols
  const A = new Matrix(m + n, n),
    b = new Vector(m + n)
  A.data.set(J.data)
  b.data.set(r.data)
  for (let i = 0; i < n; i++) A.set(m + i, i, mu)
  return A.qr({ rtol: 0 }).solve(b).scale(-1)
}

// Compute (||r||² - ||s||²) / ||r||² without squaring large residuals.
function reduction(r: Vector, s: Vector, norm: number) {
  let sum = 0
  for (let i = 0; i < r.dimension; i++) {
    const a = r.data[i]!,
      b = s.data[i]!
    sum += ((a - b) / norm) * (a / norm + b / norm)
  }
  return sum
}

/** Locally minimize ½||r||² for a square or tall residual map.
 * A complete fit is `exact` if the residual vanished, and otherwise a point where
 * the gradient does. Stationarity alone does not establish a minimum. All coordinates use
 * Euclidean units. Each evaluation should own its result buffers. */
export function nonlinearLeastSquares<T extends SystemEvaluation>(
  evaluate: (x: Float64Array) => T,
  initial: VectorInput,
  {
    method = 'levenberg-marquardt',
    gradientTolerance = 1e-10,
    tolerance = 1e-10,
    maxIterations = 64,
    damping = 1e-3,
    maxRetries = 24,
  }: FitOptions = {},
) {
  if (
    ![gradientTolerance, tolerance, damping].every(x => x > 0 && Number.isFinite(x)) ||
    ![maxIterations, maxRetries].every(x => Number.isSafeInteger(x) && x >= 0) ||
    !(method === 'levenberg-marquardt' || method === 'gauss-newton')
  ) {
    throw new RangeError('Invalid nonlinear least squares options')
  }
  const lm = method === 'levenberg-marquardt'
  const x0 = Vector.from(initial)
  const model = system(evaluate, x0.dimension, 'fit')
  let current = model.at(x0),
    rejected = 0
  let mu: number | undefined
  for (let iterations = 0; ; iterations++) {
    const { x, evaluation, residual, error } = current
    const J = evaluation.jacobian
    const factor = J.qr()
    const gradientNorm = finite(J.transpose().mul(residual).norm())
    const result = () => ({
      ...current,
      iterations,
      gradientNorm,
      rank: factor.rank,
      rejected,
      ...model.counts(),
    })
    if (error <= tolerance) return { ...result(), ...complete, exact: true }
    if (gradientNorm <= gradientTolerance) return { ...result(), ...complete, exact: false }
    if (iterations === maxIterations) return { ...result(), ...failed('limit') }

    if (!lm) {
      const next = x.sub(factor.solve(residual))
      if (next.data.every((v, i) => v === x.data[i])) return { ...result(), ...failed('stalled') }
      current = model.at(next)
      continue
    }

    mu ??= Math.sqrt(damping) * Math.abs(factor.diagonal[0]!)
    for (let i = 0; ; i++) {
      const step = regularized(J, residual, finite(mu))
      const next = x.add(step)
      if (next.data.every((v, j) => v === x.data[j])) return { ...result(), ...failed('stalled') }
      const change = J.mul(step)
      // Predicted reduction is ||Jp||² + 2 mu² ||p||² by the LM normal equation.
      const predicted = (change.norm() / error) ** 2 + 2 * ((mu * step.norm()) / error) ** 2
      const trial = model.trial(next)
      if (trial && trial.error <= error && predicted > 0) {
        const gain = reduction(residual, trial.residual, error) / predicted
        if (gain > 1e-4) {
          current = trial
          if (gain > 0.75) mu *= 0.5
          else if (gain < 0.25) mu *= 2
          break
        }
      }
      rejected++
      if (i === maxRetries) return { ...result(), ...failed('no-progress') }
      mu *= 2
    }
  }
}
