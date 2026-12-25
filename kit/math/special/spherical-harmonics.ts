import { complex } from '../complex/index.ts'
import { normalizedLegendre } from './legendre.ts'
import { finite } from './orders.ts'

/**
 * The spherical harmonic Y_l^m(θ, φ), with θ measured from the north pole and
 * φ around the axis. Orthonormal on the unit sphere, with the Condon–Shortley
 * sign: Y_1^1 = −√(3/8π) sin θ e^{iφ}. This is DLMF 14.30.1.
 */
export function sphericalHarmonic(l: number, m: number, theta: number, phi: number) {
  const size = normalizedLegendre(l, m, theta)
  return complex(size * Math.cos(m * phi), size * Math.sin(m * phi))
}

/**
 * The real spherical harmonic: √2 (−1)^m times Re Y_l^m for m > 0 and
 * Im Y_l^|m| for m < 0, and Y_l^0 itself. Orthonormal, with no
 * Condon–Shortley sign: orders 1, −1 and 0 of degree 1 are √(3/4π) times x, y and z.
 */
export function realSphericalHarmonic(l: number, m: number, theta: number, phi: number) {
  finite(phi, 'realSphericalHarmonic', l, m, theta, phi)
  const size = normalizedLegendre(l, Math.abs(m), theta)
  if (m === 0) return size
  const sign = m % 2 === 0 ? 1 : -1
  return Math.SQRT2 * sign * size * (m > 0 ? Math.cos(m * phi) : Math.sin(-m * phi))
}
