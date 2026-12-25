import { EvaluationError } from '../domain.ts'
import { checkOrder, finite } from './orders.ts'

/** The Legendre polynomial P_l(x), by Bonnet's recurrence, DLMF 14.10.3. */
export function legendre(l: number, x: number) {
  checkOrder('degree', l, 0)
  let previous = 0
  let current = 1
  for (let k = 0; k < l; k++) {
    const next = ((2 * k + 1) * x * current - k * previous) / (k + 1)
    previous = current
    current = next
  }
  return finite(current, 'legendre', l, x)
}

/**
 * The associated Legendre function on [−1, 1], with the Condon–Shortley sign:
 * P_l^m(x) = (−1)^m (1 − x²)^(m/2) dᵐP_l/dxᵐ, DLMF 14.7.8, for |m| ≤ l.
 *
 * Its largest values pass 10³⁰⁷ at l = 150, where the degree stops. For higher
 * degrees use normalizedLegendre.
 */
export function associatedLegendre(l: number, m: number, x: number): number {
  checkOrder('degree', l, 0, 150)
  checkOrder('order', m, -l, l)
  if (!(Math.abs(x) <= 1)) throw new EvaluationError('outside', 'associatedLegendre', l, m, x)
  if (m < 0) return associatedLegendre(l, -m, x) * reflection(l, -m)

  // Start from P_m^m = (−1)^m (2m − 1)!! (1 − x²)^(m/2) and raise the degree.
  const s = Math.sqrt((1 - x) * (1 + x))
  let previous = 0
  let current = 1
  for (let k = 1; k <= m; k++) current *= -(2 * k - 1) * s
  for (let k = m; k < l; k++) {
    const next = ((2 * k + 1) * x * current - (k + m) * previous) / (k + 1 - m)
    previous = current
    current = next
  }
  return current
}

// P_l^{−m} = (−1)^m (l − m)!/(l + m)! P_l^m, DLMF 14.9.3.
function reflection(l: number, m: number) {
  let ratio = m % 2 === 0 ? 1 : -1
  for (let k = l - m + 1; k <= l + m; k++) ratio /= k
  return ratio
}

/**
 * The polar factor of a spherical harmonic: Y_l^m = normalizedLegendre(l, m, θ) e^{imφ}.
 *
 * It is P_l^m(cos θ) scaled so that its square integrates to 1 over the sphere.
 * The recurrence carries the scale along, so nothing overflows (Holmes and
 * Featherstone, J. Geodesy 76, 2002, eq. 11). Its start sin^m θ would vanish
 * before the values it leads to once l passes about 1900, where the degree stops.
 */
export function normalizedLegendre(l: number, m: number, theta: number): number {
  checkOrder('degree', l, 0, 1900)
  checkOrder('order', m, -l, l)
  finite(theta, 'normalizedLegendre', l, m, theta)
  if (m < 0) return (m % 2 === 0 ? 1 : -1) * normalizedLegendre(l, -m, theta)

  const x = Math.cos(theta)
  const s = Math.sin(theta)
  let previous = 0
  let current = Math.sqrt(1 / (4 * Math.PI))
  for (let k = 1; k <= m; k++) current *= -s * Math.sqrt((2 * k + 1) / (2 * k))
  let lastScale = 1
  for (let k = m + 1; k <= l; k++) {
    const scale = Math.sqrt((2 * k - 1) * (2 * k + 1) / ((k - m) * (k + m)))
    const next = scale * (x * current - previous / lastScale)
    previous = current
    current = next
    lastScale = scale
  }
  return current
}
