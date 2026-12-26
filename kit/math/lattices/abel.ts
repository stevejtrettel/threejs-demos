import { asComplex, complex, type Complex } from '../complex/complex.ts'
import { sqrt } from '../complex/elementary.ts'
import { carlsonRF } from './carlson.ts'
import type { Coordinates, CurvePoint, Weierstrass } from './weierstrass.ts'

type Curve = Pick<Weierstrass, 'lattice' | 'g2' | 'g3' | 'roots' | 'point'>

/**
 * The z with ℘(z) = x and ℘′(z) = y. Up to sign it is ∫ dt/√(4t³ − g₂t − g₃) from x
 * to ∞, DLMF 23.6.30, along the ray in the direction 1/r for a number r with |r| = 1. That
 * is √r R_F(a, b, c) for a = r(x − e₁), b = r(x − e₂) and c = r(x − e₃). Each
 * principal root is continuous on the ray, so ℘′ = −2√a√b√c/√r³ at the answer. The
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
  const differences = curve.roots.map(e => x.sub(e))
  const r = turnFromCut(differences)
  const [a, b, c] = differences.map(v => v.mul(r)) as [Complex, Complex, Complex]
  const slope = sqrt(a).mul(sqrt(b)).mul(sqrt(c)).mul(-2).div(sqrt(r).pow(3))
  const z = carlsonRF(a, b, c).mul(sqrt(r))
  const start = y.sub(slope).abs() <= y.add(slope).abs() ? z : z.neg()
  return L.shortest(polish(curve, start, x, y))
}

/** The r with |r| = 1 that turns the widest gap between three directions onto the
 * negative axis. It leaves all three at least 60° from the cut of √. Beside the cut,
 * rounding would choose the root. */
function turnFromCut(directions: readonly Complex[]) {
  const [p, q, s] = directions.map(v => v.arg()).sort((a, b) => a - b) as [number, number, number]
  const gaps = [
    [p, q],
    [q, s],
    [s, p + 2 * Math.PI],
  ] as const
  const [from, to] = gaps.reduce((widest, gap) =>
    gap[1] - gap[0] > widest[1] - widest[0] ? gap : widest,
  )
  const angle = Math.PI - (from + to) / 2
  return complex(Math.cos(angle), Math.sin(angle))
}

// Next to a root of the cubic, x fixes z only to half the digits and y fixes it
// well. A least squares step uses both. The tangent (℘′, ℘″) is never zero.
function polish({ lattice: L, g2, point }: Curve, z: Complex, x: Complex, y: Complex) {
  // Multiply x by size² and y by size³, to compare them.
  const size = L.reduced.periods[0].abs()
  const tangentX = y.mul(size)
  const tangentY = x
    .mul(x)
    .mul(6)
    .sub(g2.div(2))
    .mul(size * size)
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
  const cubic = X.pow(3)
    .mul(4)
    .sub(g2.mul(X).mul(W.pow(2)))
    .sub(g3.mul(W.pow(3)))
  const error = Y.pow(2).mul(W).sub(cubic).abs()
  const size =
    4 * X.abs() ** 3 + Y.abs() ** 2 * W.abs() + (g2.abs() ** 1.5 + g3.abs()) * W.abs() ** 3
  if (error > 1e-8 * size)
    throw new RangeError('Expected a point of the curve Y²W = 4X³ − g₂XW² − g₃W³')
}
