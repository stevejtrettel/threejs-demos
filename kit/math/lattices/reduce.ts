import type { Complex } from '../complex/index.ts'
import type { Matrix2 } from '../lie/index.ts'

/** Two periods ω₁ and ω₂ with ω₂/ω₁ in the upper half-plane. */
export type Periods = readonly [Complex, Complex]

/** A basis of short vectors for the same lattice. */
export interface ReducedBasis {
  readonly periods: Periods
  /** The ratio of the reduced periods, with |τ| ≥ 1 and −1/2 ≤ Re τ < 1/2, up to rounding. */
  readonly tau: Complex
  /** Integers a, b, c, d with ad − bc = 1. The new periods are cω₂ + dω₁ and
   * aω₂ + bω₁, so the matrix takes the old τ to the new one. */
  readonly matrix: Matrix2
}

/**
 * Gauss's reduction. Move ω₂ by a multiple of ω₁ to shorten it. If it is then
 * the shorter one, exchange the two and repeat. On τ these are the maps τ ↦ τ − n
 * and τ ↦ −1/τ. The list of n is returned for the theta functions, whose
 * transformation law has a factor for each step.
 */
export function reduceBasis([w1, w2]: Periods): ReducedBasis & {
  readonly shifts: readonly number[]
} {
  let [a, b, c, d] = [1, 0, 0, 1]
  let first = w1
  let second = w2
  const shifts: number[] = []
  // Each exchange makes the first period strictly shorter, so the loop ends.
  for (;;) {
    const n = Math.round(second.div(first).re)
    shifts.push(n)
    a -= n * c
    b -= n * d
    // From the integers, so that rounding does not build up.
    second = w2.mul(a).add(w1.mul(b))
    if (second.abs() >= first.abs()) break
    ;[a, b, c, d] = [0 - c, 0 - d, a, b]
    ;[first, second] = [second, first.neg()]
  }
  return {
    periods: [first, second],
    tau: second.div(first),
    matrix: [
      [a, b],
      [c, d],
    ],
    shifts,
  }
}
