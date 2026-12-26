import type { Pair } from '../domain.ts'
import { cap } from './cap.ts'
import { lengthFromTrace } from './curves.ts'
import { fan } from './fan.ts'
import type { ClosedCurve, MarkedTorus } from './torus.ts'

export interface Polygon {
  /** Vertices in counterclockwise order. */
  readonly points: readonly Pair[]
  readonly area: number
}

export interface NormBall {
  /** The curves used, one from each opposite pair, counterclockwise. */
  readonly curves: readonly ClosedCurve[]
  /** The convex hull of ±v/ℓ(v) over these curves. It lies inside the unit ball. */
  readonly inner: Polygon
  /** The intersection of the half-planes bounded by the two support lines at each
   * vertex of the inner polygon. It contains the unit ball. */
  readonly outer: Polygon | undefined
  /** Area between the polygons, accurate even when it is far below the rounding
   * error of either area. */
  readonly excess: number | undefined
  /** Neighbouring slopes whose support lines Float64 cannot separate. If there are
   * any, no outer polygon is reported. */
  readonly unresolved: readonly (readonly [Pair, Pair])[]
}

/**
 * Polygons inside and outside the unit ball of the stable norm on H₁(torus; ℝ).
 *
 * The curves are the classes m a + n b with m² − mn + n² ≤ cutoff², where a and b
 * are the two shortest curves. A change of marking therefore moves both polygons
 * by the same integer matrix as the ball and leaves their areas alone.
 *
 * The inclusions are theorems about the exact polygons. These coordinates and
 * areas are rounded, so they are estimates. The relative error is near 1e-15, and
 * near the cusp about 1e-16/(t − 2) where t is the shortest trace.
 */
export function normBall(torus: MarkedTorus, cutoff: number): NormBall {
  const { classes, insertions, gaps } = fan(cutoff)
  const [a, b, sum] = torus.shortest
  const traces = [a.trace, b.trace, sum.trace]
  for (const { left, right, opposite } of insertions) {
    traces.push(traces[left]! * traces[right]! - traces[opposite]!)
  }
  if (!traces.every(Number.isFinite)) throw new RangeError(`Traces overflow at cutoff ${cutoff}`)

  const curves = gaps.map(({ left }): ClosedCurve => {
    const [m, n] = classes[left]!
    return { slope: combine(m, a.slope, n, b.slope), trace: traces[left]! }
  })
  const corners: Pair[] = []
  const outline: Pair[] = []
  const unresolved: [Pair, Pair][] = []
  let area = 0
  let excess = 0
  gaps.forEach(({ left, right, opposite }, i) => {
    const u = curves[i]!.slope
    const v = curves[i + 1]?.slope ?? negative(a.slope)
    const tu = traces[left]!
    const tv = traces[right]!
    const length = lengthFromTrace(tu)
    const corner: Pair = [u[0] / length, u[1] / length]
    corners.push(corner)
    outline.push(corner)
    // Each gap stands for itself and its opposite.
    area += 1 / (length * lengthFromTrace(tv))

    const difference = traces[opposite]!
    const top = cap(tu, tv, tu * tv - difference, difference)
    if (top) {
      outline.push(combine(top.tip[0], u, top.tip[1], v))
      excess += 2 * top.area
    } else {
      unresolved.push([u, v])
    }
  })

  const resolved = unresolved.length === 0
  return {
    curves,
    inner: { points: symmetric(corners), area },
    outer: resolved ? { points: symmetric(outline), area: area + excess } : undefined,
    excess: resolved ? excess : undefined,
    unresolved,
  }
}

function combine(m: number, u: Pair, n: number, v: Pair): Pair {
  return [m * u[0] + n * v[0], m * u[1] + n * v[1]]
}

function negative([p, q]: Pair): Pair {
  return [0 - p, 0 - q] // unlike -p, never -0
}

function symmetric(half: readonly Pair[]) {
  return [...half, ...half.map(negative)]
}
