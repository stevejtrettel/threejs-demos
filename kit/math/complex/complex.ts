import { EvaluationError } from '../domain.ts'

/** Anywhere a complex number is expected, a real number will do. */
export type Scalar = Complex | number

/**
 * The operations shared by numbers, `Complex`, and by formulas, `ComplexExpr`.
 * A function written for any `Z extends Arithmetic<Z>` works on both.
 */
export interface Arithmetic<Z> {
  add(w: Z | Scalar): Z
  sub(w: Z | Scalar): Z
  mul(w: Z | Scalar): Z
  div(w: Z | Scalar): Z
  pow(n: number): Z
  neg(): Z
}

/**
 * A finite complex number re + i im. Values are immutable.
 *
 * Zero has no sign here. IEEE arithmetic distinguishes −1 + 0i from −1 − 0i,
 * and Math.atan2 sends them to opposite sides of a branch cut. Dropping the
 * sign makes every function depend only on the number, not on how it was found.
 *
 * Division by zero and overflow throw an EvaluationError, which the kit's
 * sampled surfaces turn into a hole.
 */
export class Complex implements Arithmetic<Complex> {
  readonly re: number
  readonly im: number

  constructor(re: number, im: number) {
    if (!Number.isFinite(re) || !Number.isFinite(im)) {
      throw new EvaluationError('nonfinite', 'complex', re, im)
    }
    // −0 + 0 is +0, and every other number is unchanged.
    this.re = re + 0
    this.im = im + 0
  }

  add(w: Scalar) {
    const { re, im } = asComplex(w)
    return new Complex(this.re + re, this.im + im)
  }

  sub(w: Scalar) {
    const { re, im } = asComplex(w)
    return new Complex(this.re - re, this.im - im)
  }

  mul(w: Scalar) {
    const { re, im } = asComplex(w)
    return new Complex(this.re * re - this.im * im, this.re * im + this.im * re)
  }

  // Smith, Algorithm 116, Comm. ACM 5 (1962). Dividing through by the larger
  // part of w avoids squaring it, so |w|² can neither overflow nor vanish.
  div(w: Scalar): Complex {
    const { re, im } = asComplex(w)
    if (re === 0 && im === 0) throw new EvaluationError('outside', 'division', re, im)
    // The sums below can double their terms. Dividing both numbers by 4 leaves
    // room for that and does not change the quotient.
    if (Math.max(Math.abs(this.re), Math.abs(this.im), Math.abs(re), Math.abs(im)) > 2 ** 1022) {
      return this.mul(0.25).div(complex(re / 4, im / 4))
    }
    if (Math.abs(re) >= Math.abs(im)) {
      const ratio = im / re
      const scale = re + im * ratio
      return new Complex((this.re + this.im * ratio) / scale, (this.im - this.re * ratio) / scale)
    }
    const ratio = re / im
    const scale = re * ratio + im
    return new Complex((this.re * ratio + this.im) / scale, (this.im * ratio - this.re) / scale)
  }

  /** z^n for an integer n, with z^0 = 1. For other powers use pow(z, w). */
  pow(n: number) {
    if (!Number.isSafeInteger(n))
      throw new RangeError('Expected an integer power. Use pow(z, w) for others')
    let square: Complex = n < 0 ? new Complex(1, 0).div(this) : this
    let result = new Complex(1, 0)
    for (let k = Math.abs(n); k > 0; k = Math.floor(k / 2)) {
      if (k % 2 === 1) result = result.mul(square)
      if (k > 1) square = square.mul(square)
    }
    return result
  }

  neg() {
    return new Complex(-this.re, -this.im)
  }

  conj() {
    return new Complex(this.re, -this.im)
  }

  /** The modulus |z|. */
  abs() {
    return Math.hypot(this.re, this.im)
  }

  /** The argument in (−π, π], with arg 0 = 0. */
  arg() {
    return Math.atan2(this.im, this.re)
  }
}

/** The number re + i im. */
export function complex(re: number, im = 0) {
  return new Complex(re, im)
}

export function asComplex(z: Scalar) {
  if (z instanceof Complex) return z
  // Any other argument is a mistake in the program. Reading its missing parts would
  // give an EvaluationError, which a sampled surface shows as a hole.
  if (typeof z !== 'number') throw new TypeError('Expected a Complex or a number')
  return new Complex(z, 0)
}

/** The imaginary unit. */
export const I = complex(0, 1)
