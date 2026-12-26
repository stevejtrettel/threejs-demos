import { EvaluationError } from '../domain.ts'
import { laguerre } from './laguerre.ts'
import { checkOrder } from './orders.ts'
import { sphericalHarmonic } from './spherical-harmonics.ts'

/**
 * The radial function R_{nl}(r) of the hydrogen atom, with r in Bohr radii,
 * normalized so that ∫ R² r² dr = 1 and positive near the nucleus:
 *
 *   R_{nl}(r) = (2/n²) √((n−l−1)!/(n+l)!) e^{−ρ/2} ρ^l L_{n−l−1}^{(2l+1)}(ρ),  ρ = 2r/n,
 *
 * DLMF 18.39.37 with Z = 1.
 */
export function hydrogenRadial(n: number, l: number, r: number) {
  checkOrder('n', n, 1, 100)
  checkOrder('l', l, 0, n - 1)
  if (!(r >= 0 && r < Infinity)) throw new EvaluationError('outside', 'hydrogenRadial', n, l, r)
  const rho = (2 * r) / n
  const decay = Math.exp(-rho / 2)
  // Out here R is below 10⁻¹⁵⁰ and the polynomial may overflow.
  if (decay === 0) return 0

  // (n+l)!/(n−l−1)! = n ∏ (n² − k²) for k = 1, …, l. Pairing each factor with
  // one power of ρ keeps the product in range.
  let size = 2 / (n * n * Math.sqrt(n))
  for (let k = 1; k <= l; k++) size *= rho / Math.sqrt((n - k) * (n + k))
  return size * decay * laguerre(n - l - 1, 2 * l + 1, rho)
}

/**
 * The bound state ψ_{nlm} = R_{nl}(r) Y_l^m(θ, φ), normalized over space. Its
 * energy is −1/2n² hartree. The angles are those of sphericalHarmonic.
 */
export function hydrogenOrbital(
  n: number,
  l: number,
  m: number,
  r: number,
  theta: number,
  phi: number,
) {
  return sphericalHarmonic(l, m, theta, phi).mul(hydrogenRadial(n, l, r))
}
