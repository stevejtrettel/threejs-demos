import type { Pair } from '../domain.ts'
import type { MarkedTorus } from './torus.ts'

/** The determinant of two integer classes, exact while the result is below 2^53. */
export function det([p, q]: Pair, [r, s]: Pair) {
  const forward = p * s
  const backward = q * r
  if (Number.isSafeInteger(forward) && Number.isSafeInteger(backward)) {
    return forward - backward + 0 // adding 0 turns -0 into 0
  }
  // The products round, and a small difference between them would be lost.
  return Number(BigInt(p) * BigInt(s) - BigInt(q) * BigInt(r))
}

export function gcd(p: number, q: number): number {
  return q === 0 ? Math.abs(p) : gcd(q, p % q)
}

export function lengthFromTrace(trace: number) {
  return 2 * Math.acosh(trace / 2)
}

/** The trace of the simple closed curve in a primitive homology class. */
export function traceOf(torus: MarkedTorus, slope: Pair) {
  if (!slope.every(Number.isSafeInteger) || gcd(...slope) !== 1) {
    throw new RangeError(`Expected a primitive integer class, received (${slope})`)
  }
  const [a, b, sum] = torus.shortest
  const m = det(slope, b.slope)
  const n = det(a.slope, slope)
  if (n === 0) return a.trace
  if (m === 0) return b.trace

  // Now slope = m a + n b. Its trace is that of |m| a + |n| (±b), so walk the
  // Farey tree between a and ±b by t(u + v) = t(u) t(v) − t(u − v).
  let left = a.trace
  let right = b.trace
  let opposite = m * n > 0 ? left * right - sum.trace : sum.trace
  let i = Math.abs(m)
  let j = Math.abs(n)
  while (true) {
    const mediant = left * right - opposite
    if (!Number.isFinite(mediant)) throw new RangeError(`The trace of (${slope}) overflows`)
    if (i === j) return mediant
    if (i > j) {
      opposite = right
      right = mediant
      i -= j
    } else {
      opposite = left
      left = mediant
      j -= i
    }
  }
}

/** The stable norm of an integer class. On a primitive class it is the length
 * of the simple closed curve, and on k times that class it is k times as long. */
export function stableNorm(torus: MarkedTorus, [p, q]: Pair) {
  if (!Number.isSafeInteger(p) || !Number.isSafeInteger(q)) {
    throw new RangeError(`Expected an integer class, received (${p},${q})`)
  }
  const k = gcd(p, q)
  return k === 0 ? 0 : k * lengthFromTrace(traceOf(torus, [p / k, q / k]))
}
