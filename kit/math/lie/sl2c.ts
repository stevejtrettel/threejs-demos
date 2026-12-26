import { complex, type Complex } from '../complex/complex.ts'
import { cosh, sinh, sqrt } from '../complex/elementary.ts'

const zero = complex(0)
const one = complex(1)

/** The rows of a complex 2×2 matrix. */
export type ComplexMatrix2 = readonly [
  readonly [a: Complex, b: Complex],
  readonly [c: Complex, d: Complex],
]

/** A complex 2×2 matrix of determinant 1. */
export type SL2C = ComplexMatrix2

/** Throws unless det g = 1, up to the rounding expected from entries this large. */
export function checkSL2C([[a, b], [c, d]]: SL2C): void {
  const ad = a.mul(d)
  const bc = b.mul(c)
  const det = ad.sub(bc)
  if (!(det.sub(1).abs() <= 1e-9 * (1 + ad.abs() + bc.abs()))) {
    throw new RangeError(`Expected determinant 1, received ${det.re} + ${det.im}i`)
  }
}

function mul([[a, b], [c, d]]: ComplexMatrix2, [[p, q], [r, s]]: ComplexMatrix2): ComplexMatrix2 {
  return [
    [a.mul(p).add(b.mul(r)), a.mul(q).add(b.mul(s))],
    [c.mul(p).add(d.mul(r)), c.mul(q).add(d.mul(s))],
  ]
}

function inverse([[a, b], [c, d]]: SL2C): SL2C {
  return [
    [d, b.neg()],
    [c.neg(), a],
  ]
}

/** exp(X) = cosh(λ) + (sinh(λ)/λ) X with λ² = -det X, as in SL(2,R). */
function exp(X: ComplexMatrix2, t = 1): SL2C {
  const [[a, b], [c, d]] = X
  if (!(a.add(d).abs() <= 1e-9 * (a.abs() + b.abs() + c.abs() + d.abs()))) {
    throw new RangeError('Expected a matrix of trace zero')
  }
  const lambda = sqrt(a.mul(a).add(b.mul(c))).mul(t)
  const cosine = cosh(lambda)
  const sine = lambda.abs() === 0 ? complex(t) : sinh(lambda).div(lambda).mul(t)
  const upper = sine.mul(b)
  const lower = sine.mul(c)
  const first = cosine.add(sine.mul(a))
  const last = cosine.sub(sine.mul(a))
  // As in SL(2,R), the determinant gives the smaller entry accurately.
  const larger = first.abs() > last.abs() ? first : last
  if (larger.abs() <= 1)
    return [
      [first, upper],
      [lower, last],
    ]
  const smaller = upper.mul(lower).add(1).div(larger)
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

/** sinh(λ)² for g with eigenvalues e^λ and e^-λ, and a bound for its rounding
 * error. It is zero when g is parabolic or ±1. Since det g = 1 it is both
 * ((a - d)/2)² + bc, which keeps its digits near ±1, and (tr/2 - 1)(tr/2 + 1),
 * which keeps them when the entries are much larger than the trace. */
export function sinhSquared([[a, b], [c, d]]: SL2C) {
  const half = a.sub(d).mul(0.5)
  const cosine = a.add(d).mul(0.5)
  const diagonal = Math.max(a.abs(), d.abs())
  const entries = Math.max(diagonal, b.abs(), c.abs())
  const fromEntries = 1e-13 * entries * (half.abs() + b.abs() + c.abs())
  const fromTrace = 1e-13 * (1 + diagonal * cosine.abs())
  return fromEntries <= fromTrace
    ? { value: half.mul(half).add(b.mul(c)), rounding: fromEntries }
    : { value: cosine.sub(1).mul(cosine.add(1)), rounding: fromTrace }
}

/** The logarithm with eigenvalues ±λ, where |Im λ| ≤ π. It jumps where the trace
 * is real and less than -2. At trace -2, up to rounding, there is no logarithm,
 * except for -1, which has many. If g is only wanted as a Möbius map, use -g
 * instead. */
function log(g: SL2C): ComplexMatrix2 {
  checkSL2C(g)
  const [[a, b], [c, d]] = g
  const cosine = a.add(d).mul(0.5)
  const half = a.sub(d).mul(0.5)
  const { value: square, rounding } = sinhSquared(g)
  if (cosine.re < 0 && square.abs() <= rounding) {
    throw new RangeError('A matrix of trace -2 has no preferred logarithm in SL(2,C)')
  }
  // Either root gives the same logarithm. This one does not cancel the cosine.
  const root = sqrt(square)
  const sine = root.re * cosine.re + root.im * cosine.im < 0 ? root.neg() : root
  // λ = log(cosine + sine) = log(1 + u), with cosine - 1 = sine² / (cosine + 1).
  const above = cosine.re > 0 ? square.div(cosine.add(1)) : cosine.sub(1)
  const { re: x, im: y } = sine.add(above)
  const lambda = complex(Math.log1p(2 * x + x * x + y * y) / 2, Math.atan2(y, 1 + x))
  const s = sine.abs() === 0 ? one : lambda.div(sine)
  return [
    [s.mul(half), s.mul(b)],
    [s.mul(c), s.mul(half.neg())],
  ]
}

function Ad(g: SL2C, X: ComplexMatrix2): ComplexMatrix2 {
  return mul(mul(g, X), inverse(g))
}

const identity: SL2C = [
  [one, zero],
  [zero, one],
]

/** Complex 2×2 matrices of determinant 1. The Lie algebra is the matrices of trace 0. */
export const SL2C = { identity, mul, inverse, exp, log, Ad }
