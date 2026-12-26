import type { Pair, Triple } from '../domain.ts'
import { det, traceOf } from './curves.ts'

/** A simple closed curve. Its slope is a primitive class in H₁ = ℤ², and the
 * opposite class is the same curve traversed backwards. */
export interface ClosedCurve {
  readonly slope: Pair
  readonly trace: number
}

/** A complete hyperbolic once-punctured torus with a basis of its homology. */
export interface MarkedTorus {
  /** Traces of the curves (1,0), (0,1) and (1,1). */
  readonly traces: Triple
  /** The three shortest curves. Their slopes are a, b and a + b, with det(a,b) = 1.
   * The marking is held here as integers, so changing it costs no accuracy. */
  readonly shortest: readonly [ClosedCurve, ClosedCurve, ClosedCurve]
}

/** The torus with traces x, y, z on the curves (1,0), (0,1), (1,1), which must
 * satisfy x² + y² + z² = xyz. */
export function markedTorus(traces: Triple): MarkedTorus {
  const [x, y, z] = traces
  // Dividing by xyz makes the test independent of how long the curves are.
  const residual = x / (y * z) + y / (x * z) + z / (x * y) - 1
  if (!(Math.min(x, y, z) > 0 && Math.abs(residual) < 1e-12)) {
    throw new RangeError(`Traces (${traces}) must be positive and satisfy x² + y² + z² = xyz`)
  }
  const shortest = shortestCurves([
    { slope: [1, 0], trace: x },
    { slope: [0, 1], trace: y },
    { slope: [1, 1], trace: z },
  ])
  // Exact solutions exceed 2. Rounding can lose this near the cusp.
  if (!shortest.every(curve => curve.trace > 2)) {
    throw new RangeError(`Traces (${traces}) are too close to the cusp for Float64`)
  }
  return { traces: [x, y, z], shortest }
}

/** The same torus with the classes a and b, written in the old basis, as the
 * new (1,0) and (0,1). A curve p a + q b of the old torus is now called (p,q). */
export function remark(torus: MarkedTorus, a: Pair, b: Pair): MarkedTorus {
  const orientation = det(a, b)
  if (![...a, ...b].every(Number.isSafeInteger) || Math.abs(orientation) !== 1) {
    throw new RangeError(`Classes (${a}) and (${b}) are not a basis of ℤ²`)
  }
  const renamed = torus.shortest.map(({ slope, trace }): ClosedCurve => ({
    slope: orientation > 0 ? [det(slope, b), det(a, slope)] : [det(b, slope), det(slope, a)],
    trace,
  }))
  return {
    traces: [traceOf(torus, a), traceOf(torus, b), traceOf(torus, [a[0] + b[0], a[1] + b[1]])],
    shortest: positivelyOriented(renamed as [ClosedCurve, ClosedCurve, ClosedCurve]),
  }
}

/** Markoff's descent. Given curves a, b and a ± b, the traces of a + b and a − b
 * are the two roots of t² − t(a)t(b) t + t(a)² + t(b)² = 0. While the longest of
 * the three curves is the larger root, replace it by the smaller one. */
function shortestCurves(curves: ClosedCurve[]) {
  while (true) {
    const [a, b, longest] = [...curves].sort((u, v) => u.trace - v.trace) as [
      ClosedCurve,
      ClosedCurve,
      ClosedCurve,
    ]
    const sum: Pair = [a.slope[0] + b.slope[0], a.slope[1] + b.slope[1]]
    const difference: Pair = [a.slope[0] - b.slope[0], a.slope[1] - b.slope[1]]
    const longestIsSum = det(sum, longest.slope) === 0
    // The product of the roots. Subtracting from their sum would cancel digits.
    const trace = (a.trace ** 2 + b.trace ** 2) / longest.trace
    if (!Number.isFinite(trace)) {
      throw new RangeError(
        `Traces ${a.trace}, ${b.trace} and ${longest.trace} are too long: their squares overflow`,
      )
    }
    if (!(trace < longest.trace)) {
      const c: ClosedCurve = longestIsSum
        ? b
        : { slope: [0 - b.slope[0], 0 - b.slope[1]], trace: b.trace }
      return positivelyOriented([
        a,
        c,
        { slope: longestIsSum ? sum : difference, trace: longest.trace },
      ])
    }
    curves = [a, b, { slope: longestIsSum ? difference : sum, trace }]
  }
}

function positivelyOriented([a, b, sum]: [ClosedCurve, ClosedCurve, ClosedCurve]): [
  ClosedCurve,
  ClosedCurve,
  ClosedCurve,
] {
  return det(a.slope, b.slope) > 0 ? [a, b, sum] : [b, a, sum]
}
