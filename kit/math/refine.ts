import { asInterval, type Range } from './domain.ts'
import { complete, type Outcome } from './results.ts'

// Worst-first refinement adapted from lightfall@59a6d4b, src/lightcone/adaptive.ts.
// Each point is generated once and kept. The score only reads the two ends.
export interface RefinementOptions<T> {
  /** Number of intervals to seed, including the wrap interval if periodic. */
  intervals: number
  periodic?: boolean
  maxSamples: number
  /** Never split if either child would be narrower than this. */
  minWidth?: number
  /** Dimensionless priority. A gap is acceptable at ≤ 1. Infinity requests first priority. */
  score(left: T, right: T, a: number, b: number): number
}

interface Gap<T> {
  a: number
  b: number
  left: T
  right: T
  priority: number
}

class GapHeap<T> {
  private readonly h: Gap<T>[] = []
  get size(): number {
    return this.h.length
  }
  push(g: Gap<T>): void {
    const h = this.h
    h.push(g)
    let i = h.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (h[p]!.priority >= h[i]!.priority) break
      ;[h[p], h[i]] = [h[i]!, h[p]!]
      i = p
    }
  }
  pop(): Gap<T> {
    const h = this.h
    const top = h[0]!
    const last = h.pop()!
    if (h.length > 0) {
      h[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < h.length && h[l]!.priority > h[m]!.priority) m = l
        if (r < h.length && h[r]!.priority > h[m]!.priority) m = r
        if (m === i) break
        ;[h[m], h[i]] = [h[i]!, h[m]!]
        i = m
      }
    }
    return top
  }
}

export function refine<T>(
  range: Range,
  generate: (parameter: number) => T,
  options: RefinementOptions<T>,
) {
  const { a, b } = asInterval(range)
  const { intervals: n, maxSamples, minWidth = 0, periodic = false, score } = options
  const count = periodic ? n : n + 1
  if (
    !Number.isSafeInteger(n) ||
    n < (periodic ? 3 : 1) ||
    !Number.isSafeInteger(maxSamples) ||
    maxSamples < count ||
    !Number.isFinite(minWidth) ||
    minWidth < 0 ||
    !Number.isFinite(b - a)
  )
    throw new RangeError('Invalid refinement settings')

  const heap = new GapHeap<T>()
  const samples: { parameter: number; value: T }[] = []
  const unresolved: { a: number; b: number; priority: number; reason: 'width' | 'budget' }[] = []
  function queue(a: number, left: T, b: number, right: T) {
    const priority = score(left, right, a, b)
    if (typeof priority !== 'number' || !(priority >= 0))
      throw new RangeError('Expected a nonnegative refinement score')
    if (priority <= 1) return
    const m = a + (b - a) / 2
    if (m === a || m === b || Math.min(m - a, b - m) < minWidth) {
      unresolved.push({ a, b, priority, reason: 'width' })
    } else heap.push({ a, b, left, right, priority })
  }
  for (let i = 0; i < count; ++i) {
    const parameter = i === n ? b : a + (b - a) * (i / n)
    if ((i && parameter <= samples[i - 1]!.parameter) || (i < n && parameter >= b))
      throw new RangeError('Seed parameters indistinguishable at this precision')
    samples.push({ parameter, value: generate(parameter) })
  }
  for (let i = 0; i < n; i++) {
    const lo = samples[i]!,
      hi = samples[(i + 1) % count]!
    // Keep b unwrapped so both scoring and bisection see the true gap width.
    queue(lo.parameter, lo.value, i + 1 === n ? b : hi.parameter, hi.value)
  }
  while (heap.size && samples.length < maxSamples) {
    const { a, b, left, right } = heap.pop()
    const parameter = a + (b - a) / 2
    const value = generate(parameter)
    samples.push({ parameter, value })
    queue(a, left, parameter, value)
    queue(parameter, value, b, right)
  }
  while (heap.size) {
    const { a, b, priority } = heap.pop()
    unresolved.push({ a, b, priority, reason: 'budget' })
  }
  samples.sort((p, q) => p.parameter - q.parameter)
  unresolved.sort((p, q) => p.a - q.a)
  const outcome: Outcome<'unresolved'> = unresolved.length
    ? { kind: 'partial', reason: 'unresolved' }
    : complete
  return { ...outcome, samples, unresolved }
}
