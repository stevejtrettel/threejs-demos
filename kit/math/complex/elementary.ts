// Principal branches, cut as in DLMF §4.2 and §4.23. The DLMF gives two values
// on each cut. One is chosen here, by approaching the cut counterclockwise
// around its finite endpoint, as Mathematica and Common Lisp do.
import { EvaluationError } from '../domain.ts'
import { asComplex, complex, type Complex, type Scalar } from './complex.ts'

/** e^z. */
export function exp(z: Scalar) {
  const { re, im } = asComplex(z)
  const size = Math.exp(re)
  return complex(size * Math.cos(im), size * Math.sin(im))
}

/** log|z| + i arg z, cut along (−∞, 0). On the cut the imaginary part is +π. Throws at 0. */
export function log(z: Scalar) {
  const w = asComplex(z)
  const size = w.abs()
  if (size === 0) throw new EvaluationError('outside', 'log', 0, 0)
  return complex(size > 0.5 && size < 2 ? logNearUnitCircle(w) : Math.log(size), w.arg())
}

// Rounding |z| first would lose the digits of log|z| when |z| is close to 1.
function logNearUnitCircle(z: Complex) {
  const x = Math.max(Math.abs(z.re), Math.abs(z.im))
  const y = Math.min(Math.abs(z.re), Math.abs(z.im))
  return Math.log1p((x - 1) * (x + 1) + y * y) / 2
}

/** The root with Re √z ≥ 0, cut along (−∞, 0). On the cut it is +i√|z|. */
export function sqrt(z: Scalar) {
  const w = asComplex(z)
  if (w.re === 0 && w.im === 0) return w
  // The larger part of the root is a sum of positive terms. The other follows
  // from 2 Re√z Im√z = Im z without cancellation.
  const size = w.abs()
  const larger = Math.sqrt(size) * Math.sqrt((1 + Math.abs(w.re) / size) / 2)
  const smaller = Math.abs(w.im) / (2 * larger)
  const sign = w.im < 0 ? -1 : 1
  return w.re >= 0 ? complex(larger, sign * smaller) : complex(smaller, sign * larger)
}

/**
 * z^w. An integer power is a product, with no cut and z^0 = 1. Any other
 * power is exp(w log z), cut along (−∞, 0), and 0^w is 0 when Re w > 0.
 */
export function pow(z: Scalar, w: Scalar) {
  const base = asComplex(z)
  const power = asComplex(w)
  if (power.im === 0 && Number.isSafeInteger(power.re)) return base.pow(power.re)
  if (base.re === 0 && base.im === 0 && power.re > 0) return base
  return exp(power.mul(log(base)))
}

export function sin(z: Scalar) {
  const { re, im } = asComplex(z)
  return complex(Math.sin(re) * Math.cosh(im), Math.cos(re) * Math.sinh(im))
}

export function cos(z: Scalar) {
  const { re, im } = asComplex(z)
  return complex(Math.cos(re) * Math.cosh(im), -Math.sin(re) * Math.sinh(im))
}

/** Poles at π/2 + kπ. */
export function tan(z: Scalar) {
  const { re, im } = asComplex(z)
  const s = Math.sin(re)
  const c = Math.cos(re)
  // Far from the real axis tan z → ±i, but sinh and cosh would overflow.
  if (Math.abs(im) > 20) return complex(4 * s * c * Math.exp(-2 * Math.abs(im)), Math.sign(im))
  const sh = Math.sinh(im)
  const size = c * c + sh * sh
  return complex((s * c) / size, (sh * Math.cosh(im)) / size)
}

export function sinh(z: Scalar) {
  const { re, im } = asComplex(z)
  return complex(Math.sinh(re) * Math.cos(im), Math.cosh(re) * Math.sin(im))
}

export function cosh(z: Scalar) {
  const { re, im } = asComplex(z)
  return complex(Math.cosh(re) * Math.cos(im), Math.sinh(re) * Math.sin(im))
}

/** −i tan(iz), with poles at (π/2 + kπ)i. */
export function tanh(z: Scalar) {
  const { re, im } = asComplex(z)
  const w = tan(complex(-im, re))
  return complex(w.im, -w.re)
}

// The two inverses below follow Kahan, "Branch cuts for complex elementary
// functions", in The State of the Art in Numerical Analysis (1987). Unlike the
// logarithmic formulas, they lose no digits near 0, near ±1 or far away.

/** Cut along (−∞, −1), continuous from above, and (1, ∞), continuous from below. */
export function asin(z: Scalar) {
  const w = asComplex(z)
  const minus = sqrt(complex(1).sub(w))
  const plus = sqrt(complex(1).add(w))
  return complex(Math.atan2(w.re, minus.mul(plus).re), Math.asinh(minus.conj().mul(plus).im))
}

/** π/2 − asin z, with the same cuts. */
export function acos(z: Scalar) {
  const w = asComplex(z)
  const minus = sqrt(complex(1).sub(w))
  const plus = sqrt(complex(1).add(w))
  return complex(2 * Math.atan2(minus.re, plus.re), Math.asinh(plus.conj().mul(minus).im))
}

/** Cut along (i, i∞), continuous from the right, and (−i∞, −i), continuous from the left. */
export function atan(z: Scalar): Complex {
  const w = asComplex(z)
  if (w.im < 0) return atan(w.neg()).neg()
  const { re: x, im: y } = w
  if (x === 0 && y === 1) throw new EvaluationError('outside', 'atan', x, y)
  const real = Math.atan2(x, ((1 - y) * (1 + y) - x * x) / 2) / 2
  return complex(real, logRatio(x, y) / 2)
}

// log(|z + i| / |z − i|) for z = x + iy with y ≥ 0. Near the pole the logarithms
// can be subtracted, and the quotient could overflow. Elsewhere it is close to 1 and log1p keeps its digits.
function logRatio(x: number, y: number) {
  const far = Math.hypot(x, 1 + y)
  const near = Math.hypot(x, 1 - y)
  if (far > 2 * near) return Math.log(far) - Math.log(near)
  return Math.log1p((4 * (y / near)) / near) / 2
}
