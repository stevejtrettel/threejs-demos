export type Pair = readonly [number, number]
export type Triple = readonly [number, number, number]
export type Range = Pair | Interval

export interface Interval {
  readonly a: number
  readonly b: number
  contains(t: number): boolean
}

export function interval(a: number, b: number): Interval {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) {
    throw new RangeError(`Expected finite a < b, received [${a}, ${b}]`)
  }
  return Object.freeze({ a, b, contains: (t: number) => Number.isFinite(t) && a <= t && t <= b })
}

export function asInterval(range: Range): Interval {
  if ('contains' in range) return range
  if (range.length !== 2) throw new RangeError('Expected two interval endpoints')
  return interval(range[0], range[1])
}

export interface Chart {
  readonly u: Interval
  readonly v: Interval
  contains(u: number, v: number): boolean
}

export function chart(u: Range, v: Range): Chart {
  if (arguments.length > 2) throw new TypeError('Only bounded rectangular charts are supported')
  const U = asInterval(u)
  const V = asInterval(v)
  return Object.freeze({
    u: U, v: V,
    contains: (x: number, y: number) => U.contains(x) && V.contains(y),
  })
}

// Only classified mathematical failures may become holes in sampled data.
export interface Problem {
  readonly kind: 'outside' | 'nonfinite'
  readonly operation: string
  readonly coordinates: readonly number[]
}

export class EvaluationError extends RangeError {
  readonly problem: Problem

  constructor(kind: Problem['kind'], operation: string, ...coordinates: number[]) {
    super(`${operation}: ${kind} at (${coordinates.join(', ')})`)
    this.name = 'EvaluationError'
    this.problem = { kind, operation, coordinates }
  }
}
