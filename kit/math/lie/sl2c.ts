import { abs, add, type Complex, divide, mul as times, neg, one, scale, sqrt, sub, zero } from './complex.ts'

/** The rows of a complex 2×2 matrix. */
export type ComplexMatrix2 = readonly [
  readonly [a: Complex, b: Complex],
  readonly [c: Complex, d: Complex],
]

/** A complex 2×2 matrix of determinant 1. */
export type SL2C = ComplexMatrix2

/** Throws unless det g = 1, up to the rounding expected from entries this large. */
export function checkSL2C([[a, b], [c, d]]: SL2C): void {
  const ad = times(a, d)
  const bc = times(b, c)
  const det = sub(ad, bc)
  if (!(abs(sub(det, one)) <= 1e-9 * (1 + abs(ad) + abs(bc)))) {
    throw new RangeError(`Expected determinant 1, received ${det[0]} + ${det[1]}i`)
  }
}

function mul([[a, b], [c, d]]: ComplexMatrix2, [[p, q], [r, s]]: ComplexMatrix2): ComplexMatrix2 {
  return [
    [add(times(a, p), times(b, r)), add(times(a, q), times(b, s))],
    [add(times(c, p), times(d, r)), add(times(c, q), times(d, s))],
  ]
}

function inverse([[a, b], [c, d]]: SL2C): SL2C {
  return [[d, neg(b)], [neg(c), a]]
}

/** exp(X) = cosh(λ) + (sinh(λ)/λ) X with λ² = -det X, as in SL(2,R). */
function exp(X: ComplexMatrix2, t = 1): SL2C {
  const [[a, b], [c, d]] = X
  if (!(abs(add(a, d)) <= 1e-9 * (abs(a) + abs(b) + abs(c) + abs(d)))) {
    throw new RangeError('Expected a matrix of trace zero')
  }
  const lambda = scale(t, sqrt(add(times(a, a), times(b, c))))
  const cosine = cosh(lambda)
  const sine = scale(t, abs(lambda) === 0 ? one : divide(sinh(lambda), lambda))
  if (!Number.isFinite(abs(cosine) * abs(sine))) throw new RangeError('Overflow in the exponential')
  const upper = times(sine, b)
  const lower = times(sine, c)
  const first = add(cosine, times(sine, a))
  const last = sub(cosine, times(sine, a))
  // As in SL(2,R), the determinant gives the smaller entry accurately.
  const larger = abs(first) > abs(last) ? first : last
  if (abs(larger) <= 1) return [[first, upper], [lower, last]]
  const smaller = divide(add(one, times(upper, lower)), larger)
  return larger === first ? [[first, upper], [lower, smaller]] : [[smaller, upper], [lower, last]]
}

function cosh([x, y]: Complex): Complex {
  return [Math.cosh(x) * Math.cos(y), Math.sinh(x) * Math.sin(y)]
}

function sinh([x, y]: Complex): Complex {
  return [Math.sinh(x) * Math.cos(y), Math.cosh(x) * Math.sin(y)]
}

/** sinh(λ)² for g with eigenvalues e^λ and e^-λ, and a bound for its rounding
 * error. It is zero when g is parabolic or ±1. Since det g = 1 it is both
 * ((a - d)/2)² + bc, which keeps its digits near ±1, and (tr/2 - 1)(tr/2 + 1),
 * which keeps them when the entries are much larger than the trace. */
export function sinhSquared([[a, b], [c, d]]: SL2C) {
  const half = scale(0.5, sub(a, d))
  const cosine = scale(0.5, add(a, d))
  const diagonal = Math.max(abs(a), abs(d))
  const entries = Math.max(diagonal, abs(b), abs(c))
  const fromEntries = 1e-13 * entries * (abs(half) + abs(b) + abs(c))
  const fromTrace = 1e-13 * (1 + diagonal * abs(cosine))
  return fromEntries <= fromTrace
    ? { value: add(times(half, half), times(b, c)), rounding: fromEntries }
    : { value: times(sub(cosine, one), add(cosine, one)), rounding: fromTrace }
}

/** The logarithm with eigenvalues ±λ, where |Im λ| ≤ π. It jumps where the trace
 * is real and less than -2. At trace -2, up to rounding, there is no logarithm,
 * except for -1, which has many. If g is only wanted as a Möbius map, use -g
 * instead. */
function log(g: SL2C): ComplexMatrix2 {
  checkSL2C(g)
  const [[a, b], [c, d]] = g
  const cosine = scale(0.5, add(a, d))
  const half = scale(0.5, sub(a, d))
  const { value: square, rounding } = sinhSquared(g)
  if (cosine[0] < 0 && abs(square) <= rounding) {
    throw new RangeError('A matrix of trace -2 has no preferred logarithm in SL(2,C)')
  }
  // Either root gives the same logarithm. This one does not cancel the cosine.
  const root = sqrt(square)
  const sine = root[0] * cosine[0] + root[1] * cosine[1] < 0 ? neg(root) : root
  // λ = log(cosine + sine) = log(1 + u), with cosine - 1 = sine² / (cosine + 1).
  const above = cosine[0] > 0 ? divide(square, add(cosine, one)) : sub(cosine, one)
  const [x, y] = add(sine, above)
  const lambda: Complex = [Math.log1p(2 * x + x * x + y * y) / 2, Math.atan2(y, 1 + x)]
  const s = abs(sine) === 0 ? one : divide(lambda, sine)
  return [
    [times(s, half), times(s, b)],
    [times(s, c), times(s, neg(half))],
  ]
}

function Ad(g: SL2C, X: ComplexMatrix2): ComplexMatrix2 {
  return mul(mul(g, X), inverse(g))
}

const identity: SL2C = [[one, zero], [zero, one]]

/** Complex 2×2 matrices of determinant 1. The Lie algebra is the matrices of trace 0. */
export const SL2C = { identity, mul, inverse, exp, log, Ad }
