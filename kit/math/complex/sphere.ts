import { EvaluationError } from '../domain.ts'
import { asComplex, complex, type Complex, type Scalar } from './complex.ts'

/** The point ∞ of the Riemann sphere. It is not a number, so it has no arithmetic. */
export const infinity = '∞'

/** A point of the Riemann sphere. Compare with `infinity` before using it as a number. */
export type SpherePoint = Complex | typeof infinity

/** The same point as a number. Throws an EvaluationError at ∞. */
export function finite(p: SpherePoint): Complex {
  if (p === infinity) throw new EvaluationError('outside', 'finite', Infinity)
  return p
}

/** Numbers w and z with p = w/z, the homogeneous coordinates [w : z] of p. Both
 * have size at most about 1 when p is large, so linear maps do not overflow. */
export function homogeneous(p: SpherePoint): readonly [w: Complex, z: Complex] {
  if (p === infinity) return [complex(1), complex(0)]
  const size = Math.max(Math.abs(p.re), Math.abs(p.im))
  // A power of 2 scales exactly.
  const scale = size > 1 ? 2 ** -Math.floor(Math.log2(size)) : 1
  return [p.mul(scale), complex(scale)]
}

/** The point w/z, for w and z not both 0. It is ∞ when z = 0, and also when
 * |w/z| is above the largest number, 1.8 × 10³⁰⁸. */
export function ratio(w: Scalar, z: Scalar): SpherePoint {
  const top = asComplex(w)
  const bottom = asComplex(z)
  if (bottom.re === 0 && bottom.im === 0) {
    if (top.re === 0 && top.im === 0) throw new EvaluationError('outside', 'ratio', 0, 0)
    return infinity
  }
  // |z| can overflow when the parts of z do not. Halving both leaves room for it.
  if (top.abs() === Infinity || bottom.abs() === Infinity) return ratio(top.mul(0.5), bottom.mul(0.5))
  return Number.isFinite(top.abs() / bottom.abs()) ? top.div(bottom) : infinity
}
