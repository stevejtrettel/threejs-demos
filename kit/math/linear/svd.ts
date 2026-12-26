import { Matrix } from './matrix.ts'
import { entries, finite, index, scaledNorm, Vector, type VectorInput } from './vector.ts'
import { rankThreshold, type RankOptions } from './qr.ts'

export interface SVDOptions extends RankOptions {
  /** Default 128, including the final sweep checking column orthogonality. */
  maxSweeps?: number
}

function rotate(x: Float64Array, y: Float64Array, c: number, s: number) {
  for (let i = 0; i < x.length; i++) {
    const a = x[i]!,
      b = y[i]!
    x[i] = c * a - s * b
    y[i] = s * a + c * b
  }
}

// One-sided cyclic Jacobi on a tall matrix. Maintain B = A V, with
// contiguous columns. No global Gram matrix or squared column lengths.
function jacobi(B: Float64Array[], maxSweeps: number) {
  const m = B[0]!.length,
    n = B.length
  const V = Array.from({ length: n }, (_, j) => {
    const v = new Float64Array(n)
    v[j] = 1
    return v
  })
  const lengths = B.map(x => finite(scaledNorm(x)))
  const initial = lengths.slice()
  // Below this magnitude rounding to subnormal entries can prevent even
  // normalized inner products from reaching the requested accuracy.
  const floor = Number.MIN_VALUE / Number.EPSILON / Number.EPSILON
  const tolerance = Math.max(2, Math.sqrt(m)) * Number.EPSILON
  for (let sweep = 1; sweep <= maxSweeps; sweep++) {
    let changed = false
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        const a = lengths[p]!,
          b = lengths[q]!
        if (a === 0 || b === 0) continue
        const x = B[p]!,
          y = B[q]!
        let rho = 0
        for (let i = 0; i < m; i++) rho += (x[i]! / a) * (y[i]! / b)
        if (Math.abs(rho) <= tolerance) continue

        // Solve for |tan θ| ≤ 1, dividing the 2×2 Gram entries by max(a,b)².
        const r = Math.min(a, b) / Math.max(a, b)
        const delta = (b >= a ? 1 : -1) * (1 - r) * (1 + r)
        const off = 2 * r * rho
        const t = off / (delta + (delta >= 0 ? 1 : -1) * Math.hypot(delta, off))
        const c = 1 / Math.hypot(1, t),
          s = t * c
        if (r < floor) {
          // The sine can underflow even when the change to the smaller
          // column is representable. Compute that projection in its own units.
          const small = a < b ? x : y,
            large = a < b ? y : x
          const lo = Math.min(a, b),
            hi = Math.max(a, b)
          for (let i = 0; i < m; i++) small[i] = small[i]! - lo * (rho * (large[i]! / hi))
        } else {
          rotate(x, y, c, s)
        }
        rotate(V[p]!, V[q]!, c, s)
        for (const k of [p, q]) {
          const norm = finite(scaledNorm(B[k]!))
          // Only deflate underflow remnants after severe cancellation relative
          // to this column. The user's rank threshold never controls rotations.
          lengths[k] = norm < floor && norm < initial[k]! * Number.EPSILON ? 0 : norm
        }
        changed = true
      }
    if (!changed) return { V, lengths, sweeps: sweep }
  }
  throw new RangeError('Jacobi SVD did not converge in ' + maxSweeps + ' sweeps')
}

// Supply missing singular vectors lazily, both for exact zeros and for the
// longer side of a rectangular matrix. Q's trailing columns span the complement.
function basis(dimension: number, known: Float64Array[]) {
  const count = known.length
  let completion: ReturnType<Matrix['qr']> | undefined
  function column(i: number) {
    index(i, dimension)
    if (i < count) return known[i]!
    const e = new Vector(dimension).set(i, 1)
    if (!count) return e.data
    completion ??= columns(known).qr()
    return completion.applyQ(e).data
  }
  return column
}

function columns(vectors: Float64Array[]) {
  const out = new Matrix(vectors[0]!.length, vectors.length)
  for (let j = 0; j < out.cols; j++) {
    for (let i = 0; i < out.rows; i++) out.data[i * out.cols + j] = vectors[j]![i]!
  }
  return out
}

/** Thin real SVD A = U S Vᵀ. Truncation affects inverse operations and
 * numerical kernels only. Changing tolerances reuses all singular triplets. */
export function svd(A: Matrix, options: SVDOptions = {}) {
  const { maxSweeps = 128 } = options
  if (!Number.isSafeInteger(maxSweeps) || maxSweeps < 1) throw new RangeError('Invalid sweep limit')
  const m = A.rows,
    n = A.cols,
    d = Math.min(m, n),
    h = Math.max(m, n)
  const original = Matrix.view(new Float64Array(A.data), m, n)
  let largest = 0
  for (const x of original.data) largest = Math.max(largest, Math.abs(finite(x)))
  // Lift uniformly tiny input out of the subnormal range before rotating.
  const scale = largest < 1e-100 ? 2 ** 512 : 1
  const B = Array.from({ length: d }, (_, j) =>
    Float64Array.from(
      { length: h },
      (_, i) => scale * (m >= n ? original.get(i, j) : original.get(j, i)),
    ),
  )
  const { V, lengths, sweeps } = jacobi(B, maxSweeps)
  const order = lengths.map((_, i) => i).sort((i, j) => lengths[j]! - lengths[i]!)
  const values = Object.freeze(order.map(i => lengths[i]! / scale))
  const tall = basis(
    h,
    order
      .filter(i => lengths[i]! > 0)
      .map(i => {
        const u = B[i]!
        for (let k = 0; k < h; k++) u[k] = u[k]! / lengths[i]!
        return u
      }),
  )
  const short = basis(
    d,
    order.map(i => V[i]!),
  )
  const left = m >= n ? tall : short
  const right = m >= n ? short : tall

  function atTolerance(cutoff: RankOptions) {
    const threshold = rankThreshold(m, n, values[0]!, cutoff)
    const rank = values.filter(s => s > threshold).length

    function solve(b: VectorInput) {
      const rhs = entries(b, m)
      const x = new Vector(n)
      for (let i = 0; i < m; i++) finite(rhs[i]!)
      for (let k = 0; k < rank; k++) {
        const u = left(k),
          v = right(k)
        let dot = 0
        for (let i = 0; i < m; i++) dot += rhs[i]! * u[i]!
        const a = finite(dot / values[k]!)
        for (let j = 0; j < n; j++) x.data[j] = finite(x.data[j]! + a * v[j]!)
      }
      return x
    }

    return {
      values,
      rank,
      threshold,
      sweeps,
      solve,
      atTolerance,
      U: (): Matrix => columns(Array.from({ length: d }, (_, i) => left(i))),
      V: (): Matrix => columns(Array.from({ length: d }, (_, i) => right(i))),
      S(): Matrix {
        const out = new Matrix(d, d)
        values.forEach((s, i) => out.set(i, i, s))
        return out
      },
      left: (i: number) => Vector.from(left(i)),
      right: (i: number) => Vector.from(right(i)),
      kernel: () => Array.from({ length: n - rank }, (_, i) => Vector.from(right(rank + i))),
      leftKernel: () => Array.from({ length: m - rank }, (_, i) => Vector.from(left(rank + i))),
      leastSquares(b: VectorInput) {
        const x = solve(b)
        const residual = original.mul(x).sub(b)
        return { x, rank, residual, residualNorm: residual.norm() }
      },
      pseudoinverse(): Matrix {
        const out = new Matrix(n, m)
        for (let k = 0; k < rank; k++) {
          const u = left(k),
            v = right(k)
          for (let j = 0; j < n; j++) {
            const a = v[j]! / values[k]!
            for (let i = 0; i < m; i++)
              out.data[j * m + i] = finite(out.data[j * m + i]! + a * u[i]!)
          }
        }
        return out
      },
    }
  }
  return atTolerance(options)
}

export type SVD = ReturnType<typeof svd>
