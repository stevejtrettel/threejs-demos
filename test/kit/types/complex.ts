import {
  complex,
  complexFormula,
  exp,
  finite,
  I,
  infinity,
  ratio,
  type Arithmetic,
  type Complex,
  type ComplexExpr,
  type SpherePoint,
} from 'kit/math/complex'
import { complexFamily } from 'kit/math/continuation'
import { space } from 'kit/math/functions'
import { halfPlane, riemannSphere, SL2C, SL2R } from 'kit/math/lie'

// One function serves numbers and formulas, and returns the kind it was given.
function newton<Z extends Arithmetic<Z>>(z: Z): Z {
  return z.sub(z.pow(3).sub(1).div(z.pow(2).mul(3)))
}
export const step: Complex = newton(complex(1, 2))
export const symbolic = complexFormula(space('z', 2), space('w', 2), newton)
complexFamily(space('z', 2), space('w', 2), (z, w) => newton(z).sub(w))

export function invert(p: SpherePoint): SpherePoint {
  // @ts-expect-error infinity has no arithmetic
  p.mul(2)
  // @ts-expect-error a point of the sphere may not be a number
  exp(p)
  // @ts-expect-error a point of the sphere may not be a number
  I.add(p)
  finite(p).mul(2)
  return p === infinity ? complex(0) : ratio(1, p.mul(1))
}

export function wrongNumbers(z: ComplexExpr) {
  // @ts-expect-error a pair is not a complex number
  I.mul([1, 2])
  // @ts-expect-error a pair is not a complex number
  z.mul([1, 2])
  // @ts-expect-error a pair is not a point of the sphere
  riemannSphere.act(SL2C.identity, [0, 1])
  // @ts-expect-error a pair is not a point of the half-plane
  halfPlane.act(SL2R.identity, [0, 1])
  // @ts-expect-error a formula has no conjugate, which is not holomorphic
  z.conj()
  // @ts-expect-error a number cannot multiply a formula from the left
  I.mul(z)
}
