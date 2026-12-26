import { EvaluationError } from './domain.ts'
import type { Chart, Interval, Pair, Problem } from './domain.ts'
import type { Patch } from './maps.ts'
import type { View } from './values.ts'

function axis({ a, b }: Interval, count: number): Float64Array {
  if (!Number.isSafeInteger(count) || count < 2)
    throw new RangeError('Expected at least two samples per axis')
  const points = new Float64Array(count)
  points[0] = a
  points[count - 1] = b
  const span = b - a
  for (let i = 1; i < count - 1; i++) {
    const t = i / (count - 1)
    // Opposite endpoints can be finite even when their difference overflows.
    const x = Number.isFinite(span) ? a + t * span : (1 - t) * a + t * b
    if (!(x > points[i - 1]! && x < b)) throw new RangeError('Grid coordinates are not distinct')
    points[i] = x
  }
  return points
}

class GridPlan {
  readonly domain: Chart
  readonly samples: Pair
  readonly #u: Float64Array
  readonly #v: Float64Array

  constructor(domain: Chart, samples: Pair) {
    this.domain = domain
    this.samples = Object.freeze([samples[0], samples[1]])
    this.#u = axis(domain.u, samples[0])
    this.#v = axis(domain.v, samples[1])
  }

  coordinate(i: number, j: number): Pair {
    const u = this.#u[i],
      v = this.#v[j]
    if (u === undefined || v === undefined) throw new RangeError('Grid index out of range')
    return [u, v]
  }

  forEach(visit: (u: number, v: number, index: number) => void): void {
    let k = 0
    for (const v of this.#v) {
      for (const u of this.#u) visit(u, v, k++)
    }
  }
}
export type { GridPlan }

export function grid(domain: Chart, options: { samples: Pair }): GridPlan {
  if ('periodic' in options) throw new TypeError('Only unjoined grids are supported')
  if (options.samples.length !== 2) throw new RangeError('Expected two sample counts')
  return new GridPlan(domain, options.samples)
}

type Storage = Float32Array | Float64Array
export interface Samples<B extends Storage = Float64Array> {
  readonly plan: GridPlan
  readonly dimension: number
  readonly values: B
  readonly valid: Uint8Array
  readonly issues: ReadonlyMap<number, Problem>
}

export function sample<V extends View>(X: Patch<V>, plan: GridPlan): Samples {
  const count = plan.samples[0] * plan.samples[1]
  return sampleInto(X, plan, new Float64Array(count * X.codomain.dimension), new Uint8Array(count))
}

export function sampleInto<V extends View, B extends Storage>(
  X: Patch<V>,
  plan: GridPlan,
  values: B,
  valid: Uint8Array,
): Samples<B> {
  const count = plan.samples[0] * plan.samples[1]
  const dimension = X.codomain.dimension
  if (plan.domain !== X.domain) throw new RangeError('Grid and patch use different charts')
  if (
    !(values instanceof Float32Array || values instanceof Float64Array) ||
    !(valid instanceof Uint8Array)
  ) {
    throw new TypeError('Expected float values and a Uint8Array validity mask')
  }
  if (valid.length !== count || values.length !== count * dimension) {
    throw new RangeError('Output length does not match grid and patch')
  }
  if (
    values.buffer === valid.buffer &&
    values.byteOffset < valid.byteOffset + valid.byteLength &&
    valid.byteOffset < values.byteOffset + values.byteLength
  ) {
    throw new RangeError('Values and validity mask overlap')
  }

  const issues = new Map<number, Problem>()
  const point = X.codomain.create()
  plan.forEach((u, v, k) => {
    const base = dimension * k
    try {
      X.evaluateInto(point, u, v)
      for (let i = 0; i < dimension; i++) {
        values[base + i] = point.buffer[point.offset + i]!
        if (!Number.isFinite(values[base + i])) {
          throw new EvaluationError('nonfinite', 'sampleInto', u, v)
        }
      }
      valid[k] = 1
    } catch (error) {
      if (!(error instanceof EvaluationError)) throw error
      valid[k] = 0
      values.fill(0, base, base + dimension)
      issues.set(k, error.problem)
    }
  })
  return { plan, dimension, values, valid, issues }
}
