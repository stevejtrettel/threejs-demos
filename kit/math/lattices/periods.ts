import { EvaluationError } from '../domain.ts'
import { asComplex, complex, I, type Complex, type Scalar } from '../complex/complex.ts'
import { pow, sqrt } from '../complex/elementary.ts'
import { carlsonRF } from './carlson.ts'
import { lattice, type Lattice } from './lattice.ts'

type Triangle = readonly [Complex, Complex, Complex]

/**
 * The lattice whose curve is y² = 4x³ − g₂x − g₃, with a reduced basis and
 * Re ω₁ ≥ 0. Throws an EvaluationError where the cubic has a double root.
 *
 * Number the roots so that e₁ and e₂ are farthest apart and let
 * λ = (e₃ − e₂)/(e₁ − e₂). Then 2K(λ)/√(e₁ − e₂) and 2iK(1 − λ)/√(e₁ − e₂) are a basis, for K
 * a complete elliptic integral of parameter λ, DLMF 23.6.17 and §19.2(ii). Both |λ| and
 * |1 − λ| are at most 1, which stays off the branch cuts of K.
 */
export function periodLattice(g2: Scalar, g3: Scalar): Lattice {
  const [e1, e2, e3] = longestSideFirst(cubicRoots(asComplex(g2), asComplex(g3)))
  const side = e1.sub(e2)
  const one = complex(1)
  const zero = complex(0)
  const K = carlsonRF(zero, e1.sub(e3).div(side), one)
  const other = carlsonRF(zero, e3.sub(e2).div(side), one)
  const scale = complex(2).div(sqrt(side))
  const [w1, w2] = lattice(K.mul(scale), other.mul(scale).mul(I)).reduced.periods
  return w1.re < 0 ? lattice(w1.neg(), w2.neg()) : lattice(w1, w2)
}

/** The roots of 4x³ − g₂x − g₃, by Cardano's formula x = u + v with uv = g₂/12. */
function cubicRoots(g2: Complex, g3: Complex): Triangle {
  const discriminant = g2.pow(3).sub(g3.pow(2).mul(27))
  const size = g2.abs() ** 3 + 27 * g3.abs() ** 2
  // Rounding could hide a double root. Below 10⁻²⁹⁰ these numbers lose digits to underflow.
  if (size < 1e-290 || discriminant.abs() <= 1e-14 * size) {
    throw new EvaluationError('outside', 'periodLattice', g2.re, g2.im, g3.re, g3.im)
  }
  const root = sqrt(discriminant.div(-27))
  const plus = g3.add(root)
  const minus = g3.sub(root)
  const u = pow((plus.abs() > minus.abs() ? plus : minus).div(8), 1 / 3)
  const v = g2.div(u.mul(12))
  const turn = complex(-0.5, Math.sqrt(3) / 2)
  return [
    u.add(v),
    u.mul(turn).add(v.mul(turn.conj())),
    u.mul(turn.conj()).add(v.mul(turn)),
  ]
}

/** The same three numbers, with the two that are farthest apart in front. */
function longestSideFirst([a, b, c]: Triangle): Triangle {
  const [ab, bc, ca] = [a.sub(b).abs(), b.sub(c).abs(), c.sub(a).abs()]
  if (ab >= bc && ab >= ca) return [a, b, c]
  return bc >= ca ? [b, c, a] : [c, a, b]
}
