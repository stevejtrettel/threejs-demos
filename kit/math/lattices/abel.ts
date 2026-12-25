import { sqrt, type Complex } from '../complex/index.ts'
import { carlsonRF } from './carlson.ts'
import type { CurvePoint, Weierstrass } from './weierstrass.ts'

type Curve = Pick<Weierstrass, 'lattice' | 'g2' | 'g3' | 'roots' | 'point'>

/**
 * The z with ℘(z) = x and ℘′(z) = y. Up to sign it is ∫ dt/√(4t³ − g₂t − g₃) from x
 * to ∞ along the horizontal ray, DLMF 23.6.30. Each factor √(t − e) is a principal root and is
 * continuous on that ray, so ℘′ = −2√(x − e₁)√(x − e₂)√(x − e₃) at the answer. The
 * sign of y chooses between z and −z.
 */
export function parameter(curve: Curve, [X, Y, W]: CurvePoint): Complex {
  checkOnCurve(curve, [X, Y, W])
  const L = curve.lattice
  const size = L.reduced.periods[0].abs()
  // Close to infinity x = z⁻² + O(z²) and y = −2z⁻³ + O(z).
  if (Y.abs() > 0) {
    const near = X.div(Y).mul(-2)
    if (near.abs() < 1e-5 * size && W.abs() <= Y.abs() * size ** -3) return near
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
// well. Two least squares steps use both. The tangent (℘′, ℘″) is never zero.
function polish({ lattice: L, g2, point }: Curve, z: Complex, x: Complex, y: Complex) {
  const size = L.reduced.periods[0].abs()
  const tangent = [y.mul(size), x.mul(x).mul(6).sub(g2.div(2)).mul(size * size)] as const
  const length = Math.hypot(tangent[0].abs(), tangent[1].abs())
  const [dx, dy] = tangent.map(v => v.div(length)) as [Complex, Complex]
  for (let step = 0; step < 2; step++) {
    const [X, Y, W] = point(z)
    const errorX = x.sub(X.div(W)).div(length)
    const errorY = y.sub(Y.div(W)).mul(size).div(length)
    z = z.add(dx.conj().mul(errorX).add(dy.conj().mul(errorY)).mul(size))
  }
  return z
}

function checkOnCurve({ g2, g3 }: Curve, [X, Y, W]: CurvePoint) {
  const terms = [
    Y.mul(Y).mul(W),
    X.pow(3).mul(-4),
    g2.mul(X).mul(W).mul(W),
    g3.mul(W.pow(3)),
  ]
  const sum = terms.reduce((s, t) => s.add(t))
  const scale = Math.max(...terms.map(t => t.abs()))
  const zero = X.abs() === 0 && Y.abs() === 0 && W.abs() === 0
  if (zero || sum.abs() > 1e-8 * scale) {
    throw new RangeError('Expected a point of the curve Y²W = 4X³ − g₂XW² − g₃W³')
  }
}
