import type { Pair } from './domain.ts'

/** Where in each part a sum looks at the function. */
export type SampleRule = 'left' | 'midpoint' | 'right'

/** Cut the interval from a to b into n equal parts. Neighbors share an edge
 * exactly. If b < a, the parts run backward and have negative width. */
export function partition([a, b]: Pair, n: number): Pair[] {
  if (!(Number.isSafeInteger(n) && n > 0))
    throw new RangeError(`Expected a positive number of parts, received ${n}`)
  if (!Number.isFinite(n * (Math.abs(a) + Math.abs(b))))
    throw new RangeError(`Expected a bounded interval, received ${a} to ${b}`)
  // Dividing last keeps an edge that should be a whole number exactly whole, so
  // a function that jumps there is read on the correct side. An interval centered
  // at 0 gets edges centered at 0, and a midpoint that should be 0 is exactly 0.
  function edge(i: number) {
    if (i === 0) return a
    if (i === n) return b
    return (a * (n - i) + b * i) / n
  }
  return Array.from({ length: n }, (_, i): Pair => [edge(i), edge(i + 1)])
}

/** The point of a part at which the rule looks. */
export function samplePoint([left, right]: Pair, rule: SampleRule = 'midpoint') {
  switch (rule) {
    case 'left':
      return left
    case 'midpoint':
      return (left + right) / 2
    case 'right':
      return right
  }
}

/** The sum of f(sample point)·width over the parts, which need not be equal.
 * If f is NaN or infinite at a sample point, so is the sum. */
export function riemannSum(
  f: (x: number) => number,
  parts: readonly Pair[],
  rule: SampleRule = 'midpoint',
) {
  return parts.reduce((sum, part) => sum + f(samplePoint(part, rule)) * (part[1] - part[0]), 0)
}
