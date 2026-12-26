import type { Pair, Triple } from '../domain.ts'
import { formula, scalar, space } from '../functions/index.ts'
import { fan } from './fan.ts'

/** Traces of the curves (1,0), (0,1) and (1,1). */
export const traceSpace = space('traces', 3)

/** Penner's simplex coordinates α and β. The third is γ = 1 − α − β. */
export const simplex = space('simplex coordinates', 2)

/**
 * Dividing x² + y² + z² = xyz by xyz leaves α + β + γ = 1 with
 *
 *   α = x/yz,   β = y/xz,   γ = z/xy,   x² = 1/βγ,   y² = 1/αγ,   z² = 1/αβ.
 *
 * So Teichmüller space is the open triangle α, β, γ > 0. The curves (1,0), (0,1)
 * and (1,1) are the three shortest exactly when all three are at most 1/2.
 */
export const tracesFromSimplex = formula(simplex, traceSpace, (alpha, beta) => {
  const gamma = alpha.add(beta).mul(-1).add(1)
  return [
    beta.mul(gamma).sqrt().reciprocal(),
    alpha.mul(gamma).sqrt().reciprocal(),
    alpha.mul(beta).sqrt().reciprocal(),
  ]
})

/** The coordinates (α, β) of a trace triple. */
export function simplexCoordinates([x, y, z]: Triple): Pair {
  return [x / (y * z), y / (x * z)]
}

/**
 * The area of an inner polygon as a function of the traces (x, y, z), to be
 * composed with coordinates on Teichmüller space and differentiated.
 *
 * Its vertices are the classes (m,n) with m² − mn + n² ≤ cutoff², whatever the
 * traces. The value agrees with normBall where (1,0), (0,1) and (1,1) are the
 * three shortest curves, and elsewhere is a poorer lower bound. Derivatives are
 * those of this polygon's area and bound nothing about the ball's.
 */
export function innerArea(cutoff: number) {
  const { insertions, gaps } = fan(cutoff)
  return scalar(traceSpace, (x, y, z) => {
    const traces = [x, y, z]
    for (const { left, right, opposite } of insertions) {
      traces.push(traces[left]!.mul(traces[right]!).sub(traces[opposite]!))
    }
    const lengths = traces.map(t =>
      t
        .add(t.sub(2).mul(t.add(2)).sqrt())
        .div(2)
        .log()
        .mul(2),
    )
    return gaps
      .map(({ left, right }) => lengths[left]!.mul(lengths[right]!).reciprocal())
      .reduce((sum, term) => sum.add(term))
  })
}

/**
 * The symmetric picture of Teichmüller space: project the surface
 * x² + y² + z² = xyz along (1,1,1) to the plane, with orthonormal coordinates
 * a = (x − y)/√2 and b = (x + y − 2z)/√6. The torus (3,3,3) sits at the origin.
 *
 * Every point of the plane has exactly one torus above it. Along a line parallel
 * to (1,1,1), xyz − x² − y² − z² is negative where the smallest coordinate is 2,
 * increases from there, and is eventually positive.
 */
export function tracesAbove([a, b]: Pair): Triple {
  if (!Number.isFinite(a) || !Number.isFinite(b))
    throw new RangeError(`Expected a point of the plane, received (${a}, ${b})`)
  // Newton's start is about √|(a,b)|, and from 1e29 its rounding error swamps e.
  if (Math.max(Math.abs(a), Math.abs(b)) > 1e25)
    throw new RangeError(`The point (${a}, ${b}) is too far out for Float64`)
  // The traces are these numbers plus a common height.
  const x0 = a / Math.SQRT2 + b / Math.sqrt(6)
  const y0 = -a / Math.SQRT2 + b / Math.sqrt(6)
  const z0 = (-2 * b) / Math.sqrt(6)
  const [low, middle, high] = [x0, y0, z0].sort((s, t) => s - t) as [number, number, number]

  // Write the smallest trace as 2 + e and the others as 2 + e + p and 2 + e + q.
  // The equation becomes f(e) = e(2+e+p)(2+e+q) − (p−q)² − (2+e)² = 0. Solving for
  // e keeps its digits near the cusp, where it is tiny. Since f is increasing and
  // convex and this start is beyond the root, Newton's method descends to it.
  const p = middle - low
  const q = high - low
  let e = 1 + Math.sqrt(q - p)
  while (true) {
    const s = 2 + e + p
    const t = 2 + e + q
    const value = e * s * t - (p - q) ** 2 - (2 + e) ** 2
    const slope = s * t + e * (s + t) - 2 * (2 + e)
    const next = e - value / slope
    if (!(next < e)) break
    e = next
  }
  return [2 + e + (x0 - low), 2 + e + (y0 - low), 2 + e + (z0 - low)]
}

/** The point of the plane beneath a trace triple. Inverse to tracesAbove. */
export function projectTraces([x, y, z]: Triple): Pair {
  return [(x - y) / Math.SQRT2, (x + y - 2 * z) / Math.sqrt(6)]
}
