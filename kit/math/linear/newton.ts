import { system, type SystemEvaluation } from './system.ts'
import { Vector, type VectorInput } from './vector.ts'
import type { RankOptions } from './qr.ts'

interface CorrectionOptions {
  /** Absolute Euclidean residual tolerance. */
  tolerance?: number
  maxIterations?: number
  /** Armijo backtracking. Off by default for newton, on for correctLevelSet. */
  backtracking?: boolean
  /** Number of halvings allowed after a failed full step. */
  maxBacktracks?: number
}

export interface NewtonOptions extends CorrectionOptions {
  /** Optional reciprocal 1-norm condition cutoff on the Jacobian. */
  minRcond?: number
}

export interface LevelSetOptions extends CorrectionOptions, RankOptions {}

/** Solve a square system by Newton with LU. Full steps by default.
 * Give each evaluation its own storage and treat the input as read-only. */
export function newton<T extends SystemEvaluation>(
  evaluate: (x: Float64Array) => T,
  initial: VectorInput,
  options: NewtonOptions = {},
) {
  return correct(evaluate, initial, options, false)
}

/** Find a nearby zero of a regular level set using minimum-norm QR
 * corrections. This does not minimize distance to the initial point. */
export function correctLevelSet<T extends SystemEvaluation>(
  evaluate: (x: Float64Array) => T,
  initial: VectorInput,
  options: LevelSetOptions = {},
) {
  return correct(evaluate, initial, options, true)
}

function correct<T extends SystemEvaluation>(
  evaluate: (x: Float64Array) => T,
  initial: VectorInput,
  options: NewtonOptions & RankOptions,
  levelSet: boolean,
) {
  const {
    tolerance = 1e-10,
    maxIterations = 16,
    minRcond = 0,
    backtracking = levelSet,
    maxBacktracks = 32,
  } = options
  if (
    !(tolerance > 0 && Number.isFinite(tolerance)) ||
    !(Number.isSafeInteger(maxIterations) && maxIterations >= 0) ||
    !(Number.isSafeInteger(maxBacktracks) && maxBacktracks >= 0) ||
    !(minRcond >= 0 && minRcond <= 1)
  )
    throw new RangeError('Invalid Newton options')

  const x0 = Vector.from(initial),
    n = x0.dimension
  const model = system(evaluate, n, levelSet ? 'constraints' : 'square')
  let current = model.at(x0),
    rejected = 0
  for (let iterations = 0; ; iterations++) {
    const { x, evaluation, residual, error } = current
    const J = evaluation.jacobian
    const result = () => ({ ...current, iterations, rejected, ...model.counts() })
    if (error <= tolerance) return { ...result(), status: 'converged' as const }
    if (iterations === maxIterations) return { ...result(), status: 'limit' as const }
    let step: Vector
    if (levelSet) {
      const factor = J.qr(options)
      if (factor.rank < J.rows)
        return { ...result(), status: 'singular' as const, rank: factor.rank }
      step = factor.solve(residual)
    } else {
      const factor = J.lu()
      if (factor.zeroPivot !== undefined) return { ...result(), status: 'singular' as const }
      if (minRcond > 0 && factor.rcond1() < minRcond) {
        return { ...result(), status: 'ill-conditioned' as const, rcond: factor.rcond1() }
      }
      step = factor.solve(residual)
    }
    for (let i = 0; ; i++) {
      const alpha = 2 ** -i
      const next = x.sub(step.scale(alpha))
      if (next.data.every((v, j) => v === x.data[j]))
        return { ...result(), status: 'stalled' as const }
      if (!backtracking) {
        current = model.at(next)
        break
      }
      const trial = model.trial(next)
      // For J step = r the derivative of ½||r||² along -step is -||r||².
      if (trial && trial.error < error && trial.error / error <= Math.sqrt(1 - 2e-4 * alpha)) {
        current = trial
        break
      }
      rejected++
      if (i === maxBacktracks) return { ...result(), status: 'line-search-failed' as const }
    }
  }
}
