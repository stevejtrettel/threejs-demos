// Integer matrices acting on the torus R²/Z², after World/worlds/maps/torusMCG
// and torus-mcg-custom.
import type { Pair } from 'kit/math'
import type { Matrix2 } from 'kit/math/lie'

export const examples = {
  Twist: [
    [1, 1],
    [0, 1],
  ],
  'Cat map': [
    [2, 1],
    [1, 1],
  ],
  'Order six': [
    [1, -1],
    [1, 0],
  ],
  Swap: [
    [0, 1],
    [1, 0],
  ],
} satisfies Record<string, Matrix2>

export const identity: Matrix2 = [
  [1, 0],
  [0, 1],
]

export function times([[a, b], [c, d]]: Matrix2, [[p, q], [r, s]]: Matrix2): Matrix2 {
  return [
    [a * p + b * r, a * q + b * s],
    [c * p + d * r, c * q + d * s],
  ]
}

export function power(A: Matrix2, n: number): Matrix2 {
  let result = identity
  for (let k = 0; k < n; k++) result = times(A, result)
  return result
}

export function determinant([[a, b], [c, d]]: Matrix2) {
  return a * d - b * c
}

/** An integer matrix has an integer inverse, and so gives an invertible map
 * of the torus, exactly when its determinant is 1 or -1. */
export function isInvertible(A: Matrix2) {
  return Math.abs(determinant(A)) === 1
}

export function inverse(A: Matrix2): Matrix2 {
  const [[a, b], [c, d]] = A
  const det = determinant(A)
  return [
    [d / det, -b / det],
    [-c / det, a / det],
  ]
}

/** Lengths on the flat torus of the images of the two loops, x and y from 0 to 1. */
export function loopLengths([[a, b], [c, d]]: Matrix2): Pair {
  return [Math.hypot(a, c), Math.hypot(b, d)]
}

export type Kind =
  | { type: 'finite'; order: number }
  | { type: 'shear' }
  | { type: 'stretch'; factor: number; along: Pair; across: Pair }

/** What happens to the torus when A, of determinant ±1, is repeated. */
export function kind(A: Matrix2): Kind {
  for (let order = 1; order <= 6; order++) {
    if (String(power(A, order)) === String(identity)) return { type: 'finite', order }
  }
  const trace = A[0][0] + A[1][1]
  const discriminant = trace * trace - 4 * determinant(A)
  if (discriminant === 0) return { type: 'shear' }
  // The product of the eigenvalues is ±1, so one stretches and the other shrinks.
  const large = (trace + Math.sign(trace) * Math.sqrt(discriminant)) / 2
  return {
    type: 'stretch',
    factor: Math.abs(large),
    along: eigenvector(A, large),
    across: eigenvector(A, determinant(A) / large),
  }
}

function eigenvector([[a, b], [c, d]]: Matrix2, value: number): Pair {
  return b !== 0 ? [b, value - a] : [value - d, c]
}
