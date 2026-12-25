import { EvaluationError } from '../domain.ts'
import { lu } from '../linear/lu.ts'
import type { Matrix } from '../linear/matrix.ts'

/** Factor the metric G at the point q, to solve G v = a. Pivots allow any
 * signature. A singular matrix or an overflow is an EvaluationError, which a
 * run reports as a status. */
export function factorMetric(G: Matrix, q: ArrayLike<number>) {
  const factors = attempt(q, () => lu(G))
  return {
    solveInto(out: Float64Array, a: Float64Array) {
      return attempt(q, () => factors.solveInto(out, a))
    },
  }
}

function attempt<T>(q: ArrayLike<number>, compute: () => T) {
  try {
    return compute()
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    throw new EvaluationError('nonfinite', 'inverse metric', ...Array.from(q))
  }
}
