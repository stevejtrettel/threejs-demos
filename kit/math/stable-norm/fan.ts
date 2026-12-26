import type { Pair } from '../domain.ts'

/** Two neighbouring curves u, v with det(u,v) = 1, and the curve u − v, given as
 * indices into a list of curves. They determine t(u + v) = t(u) t(v) − t(u − v). */
export interface Neighbours {
  readonly left: number
  readonly right: number
  readonly opposite: number
}

/** The primitive classes m a + n b with m² − mn + n² ≤ N², up to sign.
 * This form treats a, b and a + b alike, as the three shortest curves deserve. */
export interface Fan {
  /** Coordinates (m,n). The first three are a, b and a + b. */
  readonly classes: readonly Pair[]
  /** Class 3 + i is the sum left + right of insertions[i]. */
  readonly insertions: readonly Neighbours[]
  /** Consecutive classes in angular order from a around to −a. The last gap ends
   * at −a, which is the curve a again and so has index 0. */
  readonly gaps: readonly Neighbours[]
}

export function fan(cutoff: number): Fan {
  if (!Number.isSafeInteger(cutoff) || cutoff < 1) {
    throw new RangeError(`Expected a positive integer cutoff, received ${cutoff}`)
  }
  const classes: Pair[] = [
    [1, 0],
    [0, 1],
    [1, 1],
  ]
  const insertions: Neighbours[] = []
  const gaps: Neighbours[] = []

  // Consecutive classes have determinant one, so the first class to appear
  // between u and v is u + v. It is also the shortest there in the form above.
  function fill(u: Pair, v: Pair, gap: Neighbours) {
    const m = u[0] + v[0]
    const n = u[1] + v[1]
    if (m * m - m * n + n * n > cutoff * cutoff) {
      gaps.push(gap)
      return
    }
    const middle = classes.push([m, n]) - 1
    insertions.push(gap)
    fill(u, [m, n], { left: gap.left, right: middle, opposite: gap.right })
    fill([m, n], v, { left: middle, right: gap.right, opposite: gap.left })
  }
  fill([1, 0], [1, 1], { left: 0, right: 2, opposite: 1 })
  fill([1, 1], [0, 1], { left: 2, right: 1, opposite: 0 })
  fill([0, 1], [-1, 0], { left: 1, right: 0, opposite: 2 })
  return { classes, insertions, gaps }
}
