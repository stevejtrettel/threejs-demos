import { besselJ, startingOrder } from './bessel.ts'
import { checkOrder } from './orders.ts'

/**
 * The k-th positive zero j_{n,k} of J_n, counting from k = 1.
 *
 * Counting the zeros below x tells us which zero a bracket holds, so no
 * starting guess is involved and no zero can be skipped. The work grows like
 * the size of the zero.
 */
export function besselZero(n: number, k: number) {
  checkOrder('Bessel order', n, 0)
  checkOrder('zero index', k, 1)
  let low = n
  let high = n + Math.PI * k
  while (zerosBelow(n, high) < k) {
    low = high
    high *= 1.5
  }
  while (high - low > 1e-5) {
    const middle = (low + high) / 2
    if (zerosBelow(n, middle) < k) low = middle
    else high = middle
  }
  // At a zero J_n″ = −J_n′/x, so a Newton step squares the error and divides by 2x.
  let x = (low + high) / 2
  for (let step = 0; step < 2; step++) {
    const slope = (besselJ(n - 1, x) - besselJ(n + 1, x)) / 2
    x -= besselJ(n, x) / slope
  }
  return x
}

/**
 * How many zeros J_n has in (0, x).
 *
 * If J_n(x) = 0, the recurrence says that √k J_k(x) for k > n is an eigenvector
 * of the symmetric tridiagonal matrix with zero diagonal and off-diagonal
 * entries 1/√(k(k+1)), with eigenvalue 2/x (Ikebe, Kikuchi and Fujishiro,
 * J. Comput. Appl. Math. 38, 1991). So we count eigenvalues above 2/x. By
 * Sylvester's law of inertia these are the negative pivots of 2/x minus the
 * matrix, eliminated from the far corner where the entries are small.
 */
function zerosBelow(n: number, x: number) {
  const eigenvalue = 2 / x
  let count = 0
  let pivot = Infinity
  for (let k = startingOrder(Math.max(n, x)); k > n; k--) {
    pivot = eigenvalue - 1 / (k * (k + 1) * pivot)
    if (pivot < 0) count++
  }
  return count
}
