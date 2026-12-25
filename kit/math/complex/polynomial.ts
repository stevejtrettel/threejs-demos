import { asComplex, complex, type Complex, type Scalar } from './complex.ts'

/** The function c₀ + c₁z + … + cₙzⁿ, from its coefficients [c₀, c₁, …, cₙ]. */
export function polynomial(coefficients: readonly Scalar[]) {
  const c = readCoefficients(coefficients)
  return (z: Scalar) => horner(c, asComplex(z))
}

/**
 * The function p(z)/q(z), from the coefficients of p and q, constant term first.
 * Throws at a zero of q, including one it shares with p.
 */
export function rational(numerator: readonly Scalar[], denominator: readonly Scalar[]) {
  const p = readCoefficients(numerator)
  const q = readCoefficients(denominator)
  const pReversed = [...p].reverse()
  const qReversed = [...q].reverse()
  const degree = p.length - q.length

  return (z: Scalar) => {
    const w = asComplex(z)
    if (w.abs() <= 1) return horner(p, w).div(horner(q, w))
    // p(z) = zⁿ (cₙ + cₙ₋₁/z + … + c₀/zⁿ) keeps large powers out of the quotient.
    const inverse = complex(1).div(w)
    const quotient = horner(pReversed, inverse).div(horner(qReversed, inverse))
    return quotient.mul(w.pow(degree))
  }
}

function readCoefficients(coefficients: readonly Scalar[]) {
  if (coefficients.length === 0) throw new RangeError('Expected at least one coefficient')
  return coefficients.map(asComplex)
}

function horner(coefficients: readonly Complex[], z: Complex) {
  return coefficients.reduceRight((sum, c) => sum.mul(z).add(c), complex(0))
}
