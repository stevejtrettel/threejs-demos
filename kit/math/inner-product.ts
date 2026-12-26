import { factorMetric, checkInvertible } from './linear/inverse.ts'
import type { Matrix } from './linear/matrix.ts'

type Vector = ArrayLike<number>

/** A metric at one point. Vectors and covectors are lists of components. */
export interface InnerProduct {
  readonly matrix: Matrix
  inner(u: Vector, v: Vector): number
  /** The covector g(v, ·). */
  lower(v: Vector): Float64Array
  /** The vector v with g(v, ·) = a. */
  raise(a: Vector): Float64Array
}

/** The inner product with this matrix. The point is for error messages. */
export function innerProduct(matrix: Matrix, point: Vector): InnerProduct {
  const n = matrix.rows

  function vector(x: Vector) {
    const copy = Float64Array.from(x)
    if (copy.length !== n || !copy.every(Number.isFinite)) {
      throw new RangeError(`Expected ${n} finite components`)
    }
    return copy
  }
  function lower(v: Vector) {
    return matrix.mulInto(new Float64Array(n), vector(v))
  }
  return {
    matrix,
    lower,
    raise(a) {
      checkInvertible(matrix, point)
      return factorMetric(matrix, point).solveInto(new Float64Array(n), vector(a))
    },
    inner(u, v) {
      const a = lower(v)
      return vector(u).reduce((sum, x, i) => sum + x * a[i]!, 0)
    },
  }
}
