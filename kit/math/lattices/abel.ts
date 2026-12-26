import { asComplex, type Complex } from '../complex/complex.ts'
import { sqrt } from '../complex/elementary.ts'
import { carlsonRF } from './carlson.ts'
import type { Coordinates, CurvePoint, Weierstrass } from './weierstrass.ts'

type Curve = Pick<Weierstrass, 'lattice' | 'g2' | 'g3' | 'roots' | 'point'>

/**
 * The z with ℘(z) = x and ℘′(z) = y. Up to sign it is ∫ dt/√(4t³ − g₂t − g₃) from x
 * to ∞ along the horizontal ray, DLMF 23.6.30. Each factor √(t − e) is a principal root and is
 * continuous on that ray, so ℘′ = −2√(x − e₁)√(x − e₂)√(x − e₃) at the answer. The
 * sign of y chooses between z and −z.
 */
export function parameter(curve: Curve, coordinates: Coordinates): Complex {
  const [X, Y, W] = coordinates.map(asComplex) as [Complex, Complex, Complex]
  checkOnCurve(curve, [X, Y, W])
  const L = curve.lattice
  const size = L.reduced.periods[0].abs()
  // Close to infinity x = z⁻² + O(z²) and y = −2z⁻³ + O(z), so z ≈ −2X/Y and W/Y ≈ −z³/2.
  // X/Y is also small beside x = 0, where W/Y is not.
  if (Y.abs() > 0) {
    const near = X.div(Y).mul(-2)
    if (near.abs() < 1e-5 * size && W.abs() <= Y.abs() * near.abs() ** 3) return near
  }
  const x = X.div(W)
  const y = Y.div(W)
  const [a, b, c] = curve.roots.map(e => x.sub(e)) as [Complex, Complex, Complex]
  const slope = sqrt(a).mul(sqrt(b)).mul(sqrt(c)).mul(-2)
  const z = carlsonRF(a, b, c)
  const start = y.sub(slope).abs() <= y.add(slope).abs() ? z : z.neg()
  return L.shortest(polish(curve, start, x, y))
}

// Next to a root of the cubic, x fixes z only to half the digits and y fixes it
// well. A least squares step uses both. The tangent (℘′, ℘″) is never zero.
function polish({ lattice: L, g2, point }: Curve, z: Complex, x: Complex, y: Complex) {
  // Multiply x by size² and y by size³, to compare them.
  const size = L.reduced.periods[0].abs()
  const tangentX = y.mul(size)
  const tangentY = x.mul(x).mul(6).sub(g2.div(2)).mul(size * size)
  const length = Math.hypot(tangentX.abs(), tangentY.abs())
  const [X, Y, W] = point(z)
  const errorX = x.sub(X.div(W)).div(length)
  const errorY = y.sub(Y.div(W)).div(length).mul(size)
  const step = tangentX.div(length).conj().mul(errorX).add(tangentY.div(length).conj().mul(errorY))
  return z.add(step.mul(size))
}

/** Throws unless the equation holds to about 8 digits. At (0, 0) on y² = 4x³ − 4x every
 * term is 0, so the error is compared with the size of the cubic near its roots too. */
function checkOnCurve({ g2, g3 }: Curve, point: CurvePoint) {
  const largest = Math.max(...point.map(v => v.abs()))
  if (largest === 0) throw new RangeError('Expected a point of the curve, received [0 : 0 : 0]')
  // The factor is free. Cubes of very small or very large coordinates would leave the range.
  const [X, Y, W] = point.map(v => v.div(largest)) as [Complex, Complex, Complex]
  const cubic = X.pow(3).mul(4).sub(g2.mul(X).mul(W.pow(2))).sub(g3.mul(W.pow(3)))
  const error = Y.pow(2).mul(W).sub(cubic).abs()
  const size = 4 * X.abs() ** 3 + Y.abs() ** 2 * W.abs() + (g2.abs() ** 1.5 + g3.abs()) * W.abs() ** 3
  if (error > 1e-8 * size) throw new RangeError('Expected a point of the curve Y²W = 4X³ − g₂XW² − g₃W³')
}
