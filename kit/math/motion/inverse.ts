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

/** Throw if G is singular up to rounding.
 *
 * The test is how much cancels in 1 = Σⱼ gⁱʲ gⱼᵢ. Rescaling a coordinate does not
 * change it, so diag(1, 1e-40) passes. Rounding hides exact degeneracy at a size
 * near 1e15. Past 1e13 a raised index has at most three correct digits. */
export function checkInvertible(G: Matrix, q: ArrayLike<number>) {
  const n = G.rows
  const factors = factorMetric(G, q)
  const column = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    column.fill(0)
    column[i] = 1
    factors.solveInto(column, column)
    const size = column.reduce((sum, x, j) => sum + Math.abs(x * G.data[i * n + j]!), 0)
    if (size > 1e13) throw new EvaluationError('nonfinite', 'inverse metric', ...Array.from(q))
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
