import { EvaluationError } from '../domain.ts'
import type { Matrix } from './matrix.ts'
import { entries, finite, Vector, type VectorInput } from './vector.ts'

export interface SystemEvaluation {
  residual: VectorInput
  jacobian: Matrix
}

// A callback may carry expensive data such as a trajectory. Retain exactly
// the accepted evaluation. Only classified domain errors can reject a trial.
export function system<T extends SystemEvaluation>(
  evaluate: (x: Float64Array) => T,
  n: number,
  shape: 'square' | 'constraints' | 'fit',
) {
  let evaluations = 0,
    invalidTrials = 0
  let rows: number | undefined
  function at(x: Vector) {
    for (const v of x) finite(v)
    evaluations++
    const evaluation = evaluate(x.data)
    const J = evaluation.jacobian
    if (shape === 'square' && (J.rows !== n || J.cols !== n)) {
      throw new RangeError('Expected a square Jacobian matching the initial point')
    }
    if (shape === 'constraints' && J.rows > n)
      throw new RangeError('Expected at most as many constraints as variables')
    if (shape === 'fit' && J.rows < n)
      throw new RangeError('Expected at least as many residuals as variables')
    rows ??= J.rows
    if (J.cols !== n || J.rows !== rows) throw new RangeError('Unexpected Jacobian shape')
    for (const v of J.data) finite(v)
    const residual = Vector.from(entries(evaluation.residual, rows))
    return { x, evaluation, residual, error: finite(residual.norm()) }
  }

  function trial(x: Vector) {
    try {
      if (x.data.every(Number.isFinite)) return at(x)
    } catch (e) {
      if (!(e instanceof EvaluationError)) throw e
    }
    invalidTrials++
    return undefined
  }

  return { at, trial, counts: () => ({ evaluations, invalidTrials }) }
}
