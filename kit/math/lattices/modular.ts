// Modular forms for τ in the fundamental domain, where |q| ≤ e^{−π√3} < 0.0044.
// DLMF §23.8 and §27.14. Here q = e^{2πiτ}. The DLMF uses e^{iπτ}.
import { EvaluationError } from '../domain.ts'
import { complex, exp, I, type Complex } from '../complex/index.ts'
import { reduceBasis } from './reduce.ts'

/** Enough for n⁵qⁿ to fall below rounding. */
const TERMS = 10

/** e^{2πiz}. */
export function circle(z: Complex) {
  return exp(z.mul(I).mul(2 * Math.PI))
}

/**
 * The Eisenstein series E₂, E₄ and E₆, scaled to begin with 1, and Ramanujan's
 * Δ = q ∏(1 − qⁿ)²⁴. That Δ is also (E₄³ − E₆²)/1728, but the difference has no
 * correct digits left when Im τ passes 6.
 */
export function modularForms(tau: Complex) {
  const q = circle(tau)
  let sum1 = complex(0)
  let sum3 = complex(0)
  let sum5 = complex(0)
  let product = complex(1)
  let power = complex(1)
  for (let n = 1; n <= TERMS; n++) {
    power = power.mul(q)
    const rest = complex(1).sub(power)
    const term = power.div(rest)
    sum1 = sum1.add(term.mul(n))
    sum3 = sum3.add(term.mul(n ** 3))
    sum5 = sum5.add(term.mul(n ** 5))
    product = product.mul(rest)
  }
  return {
    E2: sum1.mul(-24).add(1),
    E4: sum3.mul(240).add(1),
    E6: sum5.mul(-504).add(1),
    Delta: product.pow(24).mul(q),
  }
}

/** Klein's invariant j(τ), equal to 1728 at i and 0 at e^{2πi/3}. It is the
 * same for every basis of a lattice. It grows like e^{2π Im τ} for reduced τ
 * and overflows when that passes 10³⁰⁸, at Im τ ≈ 113. */
export function kleinJ(tau: Complex) {
  // Closer to the real axis than this the reduction has no digits left, as in `lattice`.
  if (!(tau.im > 1e-12 * tau.abs())) throw new EvaluationError('outside', 'kleinJ', tau.re, tau.im)
  const { E4, Delta } = modularForms(reduceBasis([complex(1), tau]).tau)
  if (Delta.abs() < 1e-307) throw new EvaluationError('nonfinite', 'kleinJ', tau.re, tau.im)
  return E4.pow(3).div(Delta)
}
