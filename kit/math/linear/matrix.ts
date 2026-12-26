import { entries, finite, index, size, slice, Vector, type VectorInput } from './vector.ts'
import { svd, type SVDOptions } from './svd.ts'
import { lu } from './lu.ts'
import { qr, type RankOptions } from './qr.ts'

/** Dense row-major storage, including the output of kit/math/functions.jacobian. */
export class Matrix {
  readonly rows: number
  readonly cols: number
  readonly data: Float64Array

  constructor(rows: number, cols: number) {
    this.rows = size(rows)
    this.cols = size(cols)
    this.data = new Float64Array(size(rows * cols))
  }

  static view(buffer: Float64Array, rows: number, cols: number, offset = 0): Matrix {
    const data = slice(buffer, offset, size(rows) * size(cols))
    return Object.assign(Object.create(Matrix.prototype), { rows, cols, data })
  }

  static identity(n: number) {
    const A = new Matrix(n, n)
    for (let i = 0; i < n; i++) A.data[i * n + i] = 1
    return A
  }

  get(i: number, j: number) {
    return this.data[index(i, this.rows) * this.cols + index(j, this.cols)]!
  }
  set(i: number, j: number, x: number) {
    this.data[index(i, this.rows) * this.cols + index(j, this.cols)] = x
    return this
  }
  row(i: number) {
    return Vector.view(this.data, index(i, this.rows) * this.cols, this.cols)
  }

  transpose() {
    const out = new Matrix(this.cols, this.rows)
    for (let i = 0; i < this.rows; i++)
      for (let j = 0; j < this.cols; j++)
        out.data[j * this.rows + i] = this.data[i * this.cols + j]!
    return out
  }

  scale(s: number) {
    const out = new Matrix(this.rows, this.cols)
    for (let i = 0; i < this.data.length; i++) out.data[i] = s * this.data[i]!
    return out
  }

  add(B: Matrix) {
    return this.combine(B, 1)
  }
  sub(B: Matrix) {
    return this.combine(B, -1)
  }
  private combine(B: Matrix, sign: number) {
    if (this.rows !== B.rows || this.cols !== B.cols) throw new RangeError('Matrix shape mismatch')
    const out = new Matrix(this.rows, this.cols)
    for (let i = 0; i < this.data.length; i++) out.data[i] = this.data[i]! + sign * B.data[i]!
    return out
  }

  mul(B: Matrix): Matrix
  mul(x: VectorInput): Vector
  mul(x: Matrix | VectorInput) {
    if (x instanceof Matrix) {
      if (this.cols !== x.rows) throw new RangeError('Matrix product dimension mismatch')
      const out = new Matrix(this.rows, x.cols)
      for (let i = 0; i < this.rows; i++) {
        for (let k = 0; k < this.cols; k++) {
          const a = this.data[i * this.cols + k]!
          for (let j = 0; j < x.cols; j++) {
            const p = i * x.cols + j
            out.data[p] = out.data[p]! + a * x.data[k * x.cols + j]!
          }
        }
      }
      return out
    }
    const result = new Vector(this.rows)
    this.mulInto(result.data, x)
    return result
  }

  mulInto(out: Float64Array, x: VectorInput) {
    if (out.length !== this.rows) throw new RangeError('Output dimension mismatch')
    const v = entries(x, this.cols)
    const dest =
      out.buffer === this.data.buffer || (ArrayBuffer.isView(v) && out.buffer === v.buffer)
        ? new Float64Array(this.rows)
        : out
    for (let i = 0; i < this.rows; i++) {
      let sum = 0
      for (let j = 0; j < this.cols; j++) sum += this.data[i * this.cols + j]! * v[j]!
      dest[i] = sum
    }
    if (dest !== out) out.set(dest)
    return out
  }

  svd(options?: SVDOptions) {
    return svd(this, options)
  }
  pseudoinverse(options?: SVDOptions) {
    return this.svd(options).pseudoinverse()
  }

  qr(options?: RankOptions) {
    return qr(this, options)
  }
  rank(options?: RankOptions) {
    return this.qr(options).rank
  }
  kernel(options?: RankOptions) {
    return this.qr(options).kernel()
  }
  leastSquares(b: VectorInput, options?: RankOptions) {
    return this.qr(options).leastSquares(b)
  }

  lu() {
    return lu(this)
  }
  det() {
    return this.lu().det()
  }
  solve(b: VectorInput) {
    return this.lu().solve(b)
  }

  /** max_i |b-Ax|_i / (|A||x| + |b|)_i, evaluated in working precision. */
  backwardError(x: VectorInput, b: VectorInput) {
    const v = entries(x, this.cols),
      rhs = entries(b, this.rows)
    let worst = 0
    for (let i = 0; i < this.rows; i++) {
      let r = finite(rhs[i]!),
        denom = Math.abs(r)
      for (let j = 0; j < this.cols; j++) {
        const y = this.data[i * this.cols + j]! * v[j]!
        r -= y
        denom += Math.abs(y)
      }
      if (finite(denom) > 0) worst = Math.max(worst, Math.abs(r) / denom)
    }
    return worst
  }
}

export function matrix(rows: readonly VectorInput[]) {
  if (!rows.length) throw new RangeError('Expected nonempty rows')
  const A = new Matrix(rows.length, entries(rows[0]!).length)
  rows.forEach((r, i) => A.data.set(entries(r, A.cols), i * A.cols))
  return A
}
