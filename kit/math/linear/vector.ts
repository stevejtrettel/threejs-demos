// Contiguous views follow kit/math/values.ts and math-lib@f865b37.
import type { View } from '../values.ts'

export type VectorInput = ArrayLike<number> | View

export function size(n: number) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError('Expected a positive dimension')
  return n
}

export function index(i: number, n: number) {
  if (!Number.isInteger(i) || i < 0 || i >= n) throw new RangeError('Index outside dimension')
  return i
}

export function slice(buffer: Float64Array, offset: number, n: number) {
  if (
    !(buffer instanceof Float64Array) ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset + size(n) > buffer.length
  )
    throw new RangeError('Invalid Float64 view')
  return buffer.subarray(offset, offset + n)
}

export function entries(v: VectorInput, n?: number) {
  const a =
    'length' in v ? v : v instanceof Vector ? v.data : slice(v.buffer, v.offset, v.dimension)
  if (n !== undefined && a.length !== n) throw new RangeError('Vector dimension mismatch')
  return a
}

export function finite(x: number) {
  if (!Number.isFinite(x)) throw new RangeError('Nonfinite linear algebra input or result')
  return x
}

// Scaling avoids squaring large or tiny entries directly. The optional start
// index lets QR reuse this operation on a trailing column without allocating.
export function scaledNorm(x: Float64Array, start = 0) {
  let scale = 0,
    sum = 0
  for (let i = start; i < x.length; i++) {
    const a = Math.abs(finite(x[i]!))
    if (a > scale) {
      sum = 1 + sum * (scale / a) ** 2
      scale = a
    } else if (a > 0) sum += (a / scale) ** 2
  }
  return scale * Math.sqrt(sum)
}

export class Vector implements View {
  readonly buffer: Float64Array
  readonly offset: number
  readonly data: Float64Array

  constructor(dimension: number) {
    this.buffer = this.data = new Float64Array(size(dimension))
    this.offset = 0
  }

  static view(buffer: Float64Array, offset = 0, dimension = buffer.length - offset): Vector {
    const data = slice(buffer, offset, dimension)
    return Object.assign(Object.create(Vector.prototype), { buffer, offset, data })
  }

  static from(values: VectorInput) {
    const a = entries(values)
    const out = new Vector(a.length)
    out.data.set(a)
    return out
  }

  get dimension() {
    return this.data.length
  }
  get(i: number) {
    return this.data[index(i, this.dimension)]!
  }
  set(i: number, value: number) {
    this.data[index(i, this.dimension)] = value
    return this
  }
  [Symbol.iterator]() {
    return this.data.values()
  }

  add(v: VectorInput) {
    return this.combine(v, 1)
  }
  sub(v: VectorInput) {
    return this.combine(v, -1)
  }
  private combine(v: VectorInput, sign: number) {
    const b = entries(v, this.dimension)
    const result = new Vector(this.dimension)
    for (let i = 0; i < b.length; i++) result.data[i] = this.data[i]! + sign * b[i]!
    return result
  }

  scale(s: number) {
    const out = new Vector(this.dimension)
    for (let i = 0; i < this.dimension; i++) out.data[i] = s * this.data[i]!
    return out
  }

  dot(v: VectorInput) {
    const b = entries(v, this.dimension)
    let sum = 0
    for (let i = 0; i < b.length; i++) sum += this.data[i]! * b[i]!
    return sum
  }

  norm() {
    return scaledNorm(this.data)
  }
}

export function vector(...values: number[]) {
  return Vector.from(values)
}
