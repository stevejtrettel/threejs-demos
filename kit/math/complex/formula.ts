import { formula, type Expr, type Space } from '../functions/index.ts'
import { Complex, type Arithmetic } from './complex.ts'

type Plane = Space<2>
type Arg = ComplexExpr | Complex | number

/** A complex number inside a formula, with the notation of `Complex`. It has only
 * holomorphic operations, so a map built from it has a complex derivative. */
export interface ComplexExpr extends Arithmetic<ComplexExpr> {}

class PairOfExpressions implements ComplexExpr {
  readonly re: Expr
  readonly im: Expr

  constructor(re: Expr, im: Expr) {
    this.re = re
    this.im = im
  }

  [Symbol.toPrimitive](): never {
    throw new TypeError('Use the methods of a complex expression')
  }

  add(w: Arg) {
    const { re, im } = this.lift(w)
    return new PairOfExpressions(this.re.add(re), this.im.add(im))
  }

  sub(w: Arg) {
    const { re, im } = this.lift(w)
    return new PairOfExpressions(this.re.sub(re), this.im.sub(im))
  }

  mul(w: Arg) {
    const { re, im } = this.lift(w)
    return new PairOfExpressions(
      this.re.mul(re).sub(this.im.mul(im)),
      this.re.mul(im).add(this.im.mul(re)),
    )
  }

  // z/w = z w̄ / |w|². Unlike `Complex`, this overflows when |w|² does.
  div(w: Arg) {
    const { re, im } = this.lift(w)
    const size = re.square().add(im.square())
    return new PairOfExpressions(
      this.re.mul(re).add(this.im.mul(im)).div(size),
      this.im.mul(re).sub(this.re.mul(im)).div(size),
    )
  }

  pow(n: number): PairOfExpressions {
    if (!Number.isSafeInteger(n)) throw new RangeError('Expected an integer power')
    if (n < 0) return this.lift(1).div(this.pow(-n))
    if (n === 0) return this.lift(1)
    if (n === 1) return this
    const half = this.pow(Math.floor(n / 2))
    const square = half.mul(half)
    return n % 2 === 1 ? this.mul(square) : square
  }

  neg() {
    return new PairOfExpressions(this.re.mul(-1), this.im.mul(-1))
  }

  /** The argument as an expression in the same formula. */
  private lift(w: Arg): PairOfExpressions {
    if (w instanceof PairOfExpressions) return w
    if (typeof w === 'number') return this.lift(new Complex(w, 0))
    if (!(w instanceof Complex)) throw new TypeError('Expected a complex expression, a Complex or a number')
    return new PairOfExpressions(this.re.constant(w.re), this.re.constant(w.im))
  }
}

/** The expression x + iy, from two real expressions. */
export function complexExpr(x: Expr, y: Expr): ComplexExpr {
  return new PairOfExpressions(x, y)
}

/** The real and imaginary parts, to use in an ordinary formula. */
export function parts(w: ComplexExpr): readonly [re: Expr, im: Expr] {
  if (!(w instanceof PairOfExpressions)) throw new TypeError('Expected a complex expression')
  return [w.re, w.im]
}

/** A holomorphic map of the plane as an ordinary formula, with exact derivatives. */
export function complexFormula(source: Plane, target: Plane, build: (z: ComplexExpr) => ComplexExpr) {
  return formula(source, target, (x, y) => parts(build(complexExpr(x, y))))
}
