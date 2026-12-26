import { lengthFromTrace } from './curves.ts'

/** The triangle between a chord of the unit ball and its two support lines. */
export interface Cap {
  /** The support lines meet at tip[0] u + tip[1] v. */
  readonly tip: readonly [number, number]
  readonly area: number
}

/**
 * Let det(u,v) = 1. The ball has a corner at u/ℓ(u), and its support line there on
 * the side of v is λ = 1, where λ(u) = ℓ(u) and
 *
 *   λ(v) = lim ℓ(nu + v) − nℓ(u) = 2 log A,   A = (t(u+v) − t(v)/ρ) / (ρ − 1/ρ),
 *
 * with ρ = exp(ℓ(u)/2). (Doan, Li and Nguyen, McShane–Rivin norm balls, §3.) The
 * other support line exchanges u and v. Both hold for either order of the traces
 * t(u+v) and t(u−v). The arithmetic below requires t(u+v) ≥ t(u−v).
 *
 * Only the deficits ℓ(v) − λ(v) and ℓ(u) − μ(u) matter, and they are
 * exponentially small. With σ = exp(ℓ(v)/2) and
 *
 *   m = t(u+v) − ρ/σ − σ/ρ,   (ρσ + 1/ρσ − t(u+v)) m = 4,
 *
 * they become 2 log(1 + 4/(m(m + (ρ−1/ρ)/σ))) and its mirror image, in which
 * nothing cancels.
 *
 * Returns undefined when a deficit is too small for a Float64.
 */
export function cap(tu: number, tv: number, sum: number, difference: number): Cap | undefined {
  const lu = lengthFromTrace(tu)
  const lv = lengthFromTrace(tv)
  const su = Math.sqrt((tu - 2) * (tu + 2)) // ρ − 1/ρ
  const sv = Math.sqrt((tv - 2) * (tv + 2)) // σ − 1/σ
  const rho = (tu + su) / 2
  const sigma = (tv + sv) / 2
  const m = (su * sv + sum - difference) / 2
  const du = 2 * Math.log1p(4 / m / (m + su / sigma))
  const dv = 2 * Math.log1p(4 / m / (m + sv / rho))

  // Here du ≤ ℓ(v), because t(u+v) ≥ t(u−v). Every term is therefore positive.
  const determinant = lu * du + dv * (lv - du)
  const tip = [du / determinant, dv / determinant] as const
  const area = (du * tip[1]) / (2 * lu * lv)
  return du > 0 && dv > 0 && area > 0 ? { tip, area } : undefined
}
