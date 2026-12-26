import type { Formula } from '../functions/index.ts'
import { equations } from './jacobian.ts'
import { check, dot, factor, max, sub, type Vector } from './rows.ts'

export interface Tolerances {
  /** The largest residual and the largest Newton correction to accept. */
  readonly tolerance: number
  readonly rankTolerance: number
}

/**
 * The system F(x) = 0, G(x) = u, for the point x of a level set that has the
 * coordinates u.
 *
 * The derivative of F may have dependent rows. The ones in `active` determine
 * the others, and with the rows of G they make a square matrix. Everywhere here
 * a right side lists all m equations of F first, then the d equations of G.
 */
export function borderedSystem(
  F: Formula,
  G: Formula,
  active: readonly number[],
  { tolerance, rankTolerance }: Tolerances,
) {
  const f = equations(F)
  const g = equations(G)
  const n = F.source.size
  const m = F.target.size
  const d = G.target.size
  const rank = active.length
  /** The numbers of the n independent equations. */
  const chosen = [...active, ...Array.from({ length: d }, (_, i) => m + i)]

  function independent(rhs: Vector) {
    const selected = new Float64Array(n)
    for (let j = 0; j < n; j++) selected[j] = rhs[chosen[j]!]!
    return selected
  }

  /** The largest residual at x. */
  function residual(x: Vector, u: Vector) {
    return Math.max(max(f.value(x)), max(sub(u, g.value(x))))
  }

  /** The system linearized at x, factored once for many right sides. */
  function at(x: Vector) {
    const constraints = f.jacobian(x)
    const drivers = g.jacobian(x)

    function requireRank() {
      if (factor(constraints.rows, rankTolerance).rank !== rank)
        throw new RangeError('Constraint rank changed')
    }

    const rows = [...constraints.rows, ...drivers.rows]
    const square = factor(
      chosen.map(i => rows[i]!),
      rankTolerance,
    )
    if (square.rank !== n) {
      requireRank()
      throw new RangeError('Singular local coordinates, try different drivers or recenter')
    }

    /** The Newton step toward the solution. Off the level set the dependent
     * equations of F can disagree, so this does not look at them. */
    function newton(u: Vector) {
      const rhs = new Float64Array(m + d)
      for (let i = 0; i < m; i++) rhs[i] = -constraints.value[i]!
      for (let i = 0; i < d; i++) rhs[m + i] = u[i]! - drivers.value[i]!
      return { step: square.solve(independent(rhs)), residual: max(rhs) }
    }

    /** Solve the linearized equations, all of them. */
    function solve(rhs: Vector) {
      const z = square.solve(independent(check(rhs, m + d)))
      const limit = 50 * tolerance * (1 + max(rhs))
      for (let i = 0; i < m + d; i++) {
        if (Math.abs(dot(rows[i]!, z) - rhs[i]!) > limit)
          throw new RangeError(
            i < m ? 'Incompatible differentiated constraints' : 'Inaccurate driver derivative',
          )
      }
      return z
    }

    /** The derivative of ⟨w, x⟩ with respect to u, for a solution x. */
    function pull(w: Vector) {
      return square.transpose(w).subarray(rank)
    }

    return { requireRank, newton, solve, pull }
  }

  return { coordinates: g.value, residual, at }
}

export type BorderedSystem = ReturnType<typeof borderedSystem>
