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
  const degree = p.length - q.length

  return (z: Scalar) => {
    const w = asComplex(z)
    // Write z = sζ with s a power of 2 and 1 ≤ |ζ| < 2 when z is large. Then
    // p(z) = sⁿ (cₙζⁿ + cₙ₋₁ζⁿ⁻¹/s + … + c₀/sⁿ) keeps large powers out of the
    // quotient. Scaling by s is exact, so an exact zero of p or q stays one.
    const exponent = Math.max(0, Math.floor(Math.log2(w.abs())))
    const zeta = w.mul(2 ** -exponent)
    const quotient = horner(scaled(p, exponent), zeta).div(horner(scaled(q, exponent), zeta))
    return quotient.mul(2 ** (exponent * degree))
  }
}

// The coefficients of p(sζ)/sⁿ, where s = 2^exponent and n is the degree of p.
function scaled(coefficients: readonly Complex[], exponent: number) {
  const n = coefficients.length - 1
  return coefficients.map((c, k) => c.mul(2 ** (exponent * (k - n))))
}

function readCoefficients(coefficients: readonly Scalar[]) {
  if (coefficients.length === 0) throw new RangeError('Expected at least one coefficient')
  return coefficients.map(asComplex)
}

function horner(coefficients: readonly Complex[], z: Complex) {
  return coefficients.reduceRight((sum, c) => sum.mul(z).add(c), complex(0))
}
