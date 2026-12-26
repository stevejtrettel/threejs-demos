import { fixedStepper, type FixedStepOptions } from './fixed-step.ts'
import type { HamiltonianSystem } from './system.ts'

/** The Störmer–Verlet method, for H(q, p) = T(p) + V(q). Second order and explicit.
 *
 *     p½ = p − (h/2) V′(q)
 *     q₁ = q + h T′(p½)
 *     p₁ = p½ − (h/2) V′(q₁)
 *
 * Each line is a shear that preserves the symplectic form, provided the two
 * parts of H separate. For any other Hamiltonian use midpoint() or gauss4(). */
export function verlet(system: HamiltonianSystem, options: FixedStepOptions) {
  if (!system.separable) {
    throw new TypeError(
      'verlet() needs H = T(p) + V(q). Use midpoint() or gauss4() for this system.',
    )
  }
  const n = system.dimension / 2
  const rate = new Float64Array(2 * n)
  return fixedStepper(system, options, rhs => (t, y, slope, h, out) => {
    out.set(y)
    for (let i = n; i < 2 * n; i++) out[i] = out[i]! + (h / 2) * slope[i]!
    rhs(t, out, rate)
    for (let i = 0; i < n; i++) out[i] = out[i]! + h * rate[i]!
    rhs(t + h, out, rate)
    for (let i = n; i < 2 * n; i++) out[i] = out[i]! + (h / 2) * rate[i]!
    return true
  })
}
