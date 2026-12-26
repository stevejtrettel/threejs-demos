import { complex } from '../complex/complex.ts'
import { sinhSquared, type SL2C } from './sl2c.ts'
import { sinc } from './triple.ts'

/** The rows of a real 2×2 matrix. */
export type Matrix2 = readonly [readonly [a: number, b: number], readonly [c: number, d: number]]

/** A real 2×2 matrix of determinant 1. */
export type SL2R = Matrix2

/** Throws unless det g = 1, up to the rounding expected from entries this large. */
export function checkSL2R([[a, b], [c, d]]: SL2R): void {
  const det = a * d - b * c
  if (!(Math.abs(det - 1) <= 1e-9 * (1 + Math.abs(a * d) + Math.abs(b * c)))) {
    throw new RangeError(`Expected determinant 1, received ${det}`)
  }
}

function mul([[a, b], [c, d]]: Matrix2, [[p, q], [r, s]]: Matrix2): Matrix2 {
  return [
    [a * p + b * r, a * q + b * s],
    [c * p + d * r, c * q + d * s],
  ]
}

function inverse([[a, b], [c, d]]: SL2R): SL2R {
  return [
    [d, -b],
    [-c, a],
  ]
}

/** Since tr X = 0, X² = -det(X) and exp(X) = cosh(λ) + (sinh(λ)/λ) X with λ² = -det X.
 * For λ² < 0 these are the cosine and sine of |λ|. */
function exp(X: Matrix2, t = 1): SL2R {
  const [[a, b], [c, d]] = X
  if (!(Math.abs(a + d) <= 1e-9 * (Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d)))) {
    throw new RangeError(`Expected a matrix of trace zero, received trace ${a + d}`)
  }
  const square = t * t * (a * a + b * c)
  const size = Math.sqrt(Math.abs(square))
  const cosine = square < 0 ? Math.cos(size) : Math.cosh(size)
  const sine = t * (square < 0 ? sinc(size) : sinhc(size))
  if (!Number.isFinite(cosine * sine)) throw new RangeError('Overflow in the exponential')
  const upper = sine * b
  const lower = sine * c
  const first = cosine + sine * a
  const last = cosine - sine * a
  // When the exponential is large, one of these is a small difference of large
  // numbers. The determinant gives it accurately from the other.
  const larger = Math.abs(first) > Math.abs(last) ? first : last
  if (Math.abs(larger) <= 1)
    return [
      [first, upper],
      [lower, last],
    ]
  const smaller = (1 + upper * lower) / larger
  return larger === first
    ? [
        [first, upper],
        [lower, smaller],
      ]
    : [
        [smaller, upper],
        [lower, last],
      ]
}

function sinhc(x: number): number {
  return x === 0 ? 1 : Math.sinh(x) / x
}

/** The logarithm with eigenvalues ±λ, where λ is real or of size less than π.
 * A matrix of trace at most -2, up to rounding, has none, except -1, which has
 * many. If g is only wanted as an isometry of the hyperbolic plane, use -g
 * instead. */
function log(g: SL2R): Matrix2 {
  checkSL2R(g)
  const [[a, b], [c, d]] = g
  const cosine = (a + d) / 2
  const {
    value: { re: square },
    rounding,
  } = sinhSquared(toSL2C(g))
  if (cosine < 0 && square >= -rounding) {
    throw new RangeError(`A matrix of trace ${a + d} has no preferred logarithm in SL(2,R)`)
  }
  const sine = Math.sqrt(Math.abs(square))
  const lambda = square < 0 ? Math.atan2(sine, cosine) : Math.asinh(sine)
  const s = sine === 0 ? 1 : lambda / sine
  return [
    [(s * (a - d)) / 2, s * b],
    [s * c, (s * (d - a)) / 2],
  ]
}

function Ad(g: SL2R, X: Matrix2): Matrix2 {
  return mul(mul(g, X), inverse(g))
}

/** The same matrix with complex entries. */
function toSL2C([[a, b], [c, d]]: SL2R): SL2C {
  return [
    [complex(a), complex(b)],
    [complex(c), complex(d)],
  ]
}

const identity: SL2R = [
  [1, 0],
  [0, 1],
]

/** Real 2×2 matrices of determinant 1. The Lie algebra is the matrices of trace 0. */
export const SL2R = { identity, mul, inverse, exp, log, Ad, toSL2C }
