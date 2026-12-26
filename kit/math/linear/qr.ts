import { Matrix } from './matrix.ts'
import { entries, finite, scaledNorm, Vector, type VectorInput } from './vector.ts'

export interface RankOptions {
  /** Relative to the largest column norm (QR) or singular value (SVD). Default max(m,n)·ε. */
  rtol?: number
  /** In the same units as the entries of A. Default zero. */
  atol?: number
}

export function rankThreshold(m: number, n: number, scale: number, options: RankOptions) {
  const { rtol = Math.max(m, n) * Number.EPSILON, atol = 0 } = options
  if (!(rtol >= 0 && rtol < 1 && atol >= 0 && Number.isFinite(atol))) {
    throw new RangeError('Invalid rank tolerance')
  }
  return Math.max(atol, rtol * scale)
}

// Column k holds the diagonal and R above it, and the tail of v below it.
// v[k] = 1. Scale before forming v to avoid overflow in x[k] ± ||x||.
function reflector(x: Float64Array, k: number) {
  let scale = 0
  for (let i = k + 1; i < x.length; i++) scale = Math.max(scale, Math.abs(x[i]!))
  if (scale === 0) return 0
  scale = Math.max(scale, Math.abs(x[k]!))
  for (let i = k; i < x.length; i++) x[i] = x[i]! / scale
  const alpha = x[k]!,
    beta = alpha < 0 ? scaledNorm(x, k) : -scaledNorm(x, k)
  for (let i = k + 1; i < x.length; i++) x[i] = x[i]! / (alpha - beta)
  x[k] = finite(beta * scale)
  return 1 - alpha / beta
}

function factor(columns: Float64Array[], pivot: boolean) {
  const m = columns[0]!.length,
    n = columns.length
  const tau = new Float64Array(Math.min(m, n))
  const order = columns.map((_, i) => i)

  function reflect(k: number, x: Float64Array) {
    if (tau[k] === 0) return
    const v = columns[k]!
    let scale = 0
    for (let i = k; i < m; i++) scale = Math.max(scale, Math.abs(x[i]!))
    if (scale === 0) return
    let dot = x[k]! / scale
    for (let i = k + 1; i < m; i++) dot += v[i]! * (x[i]! / scale)
    const t = tau[k]! * dot
    x[k] = finite((x[k]! / scale - t) * scale)
    for (let i = k + 1; i < m; i++) x[i] = finite((x[i]! / scale - t * v[i]!) * scale)
  }

  for (let k = 0; k < tau.length; k++) {
    // Recompute trailing norms. Subtracting successive squared leading
    // entries from a running norm can erase small independent directions.
    if (pivot) {
      let best = -1,
        p = k
      for (let j = k; j < n; j++) {
        const d = finite(scaledNorm(columns[j]!, k))
        if (d > best) {
          p = j
          best = d
        }
      }
      ;[columns[k], columns[p]] = [columns[p]!, columns[k]!]
      ;[order[k], order[p]] = [order[p]!, order[k]!]
    }
    tau[k] = reflector(columns[k]!, k)
    for (let j = k + 1; j < n; j++) reflect(k, columns[j]!)
  }
  function apply(x: Float64Array, transpose: boolean) {
    if (transpose) {
      for (let k = 0; k < tau.length; k++) reflect(k, x)
    } else {
      for (let k = tau.length - 1; k >= 0; k--) reflect(k, x)
    }
  }
  return { columns, order, apply }
}

/** Column-pivoted Householder QR of a snapshot, A[:,permutation] = Q R.
 * The numerical rank truncates solves and kernel extraction only. */
export function qr(A: Matrix, options: RankOptions = {}) {
  const m = A.rows,
    n = A.cols,
    d = Math.min(m, n)
  const original = Matrix.view(new Float64Array(A.data), m, n)
  const cols = Array.from({ length: n }, (_, j) =>
    Float64Array.from({ length: m }, (_, i) => finite(original.data[i * n + j]!)),
  )
  const left = factor(cols, true)
  const diagonal = Object.freeze(Array.from({ length: d }, (_, j) => cols[j]![j]!))
  const threshold = rankThreshold(m, n, Math.abs(diagonal[0]!), options)
  let rank = 0
  while (rank < d && Math.abs(diagonal[rank]!) > threshold) rank++

  // Complete the orthogonal factorization only if needed. For B = R[:rank,:],
  // factor Bᵀ = Z [T; 0] without further permutation. This keeps the coupling
  // to the nonpivot variables. Setting them to zero would give a basic solution.
  let right: ReturnType<typeof factor> | undefined
  function complete() {
    if (!right) {
      const rows = Array.from({ length: rank }, (_, i) =>
        Float64Array.from({ length: n }, (_, j) => (j < i ? 0 : cols[j]![i]!)),
      )
      right = factor(rows, false)
    }
    return right
  }

  function transform(b: VectorInput, transpose: boolean) {
    const y = Vector.from(entries(b, m))
    for (const v of y) finite(v)
    left.apply(y.data, transpose)
    return y
  }
  function restore(z: Float64Array) {
    const x = new Vector(n)
    for (let i = 0; i < n; i++) x.data[left.order[i]!] = z[i]!
    return x
  }
  function solve(b: VectorInput) {
    const y = transform(b, true).data
    const z = new Float64Array(n)
    if (rank === n) {
      for (let i = n - 1; i >= 0; i--) {
        let t = y[i]!
        for (let j = i + 1; j < n; j++) t -= cols[j]![i]! * z[j]!
        z[i] = finite(t / diagonal[i]!)
      }
    } else if (rank > 0) {
      const Z = complete()
      for (let i = 0; i < rank; i++) {
        const col = Z.columns[i]!
        let t = y[i]!
        for (let j = 0; j < i; j++) t -= col[j]! * z[j]!
        z[i] = finite(t / col[i]!)
      }
      Z.apply(z, false)
    }
    return restore(z)
  }

  // In exact arithmetic σ_r(A) ≥ 1/||R11⁻¹||_F and σ_{r+1}(A) ≤ ||R22||_F.
  // An optional O(r³) check, evaluated in ordinary floating point. Failing it
  // is inconclusive. Do not silently change the truncation used for solves.
  function rankDiagnostics() {
    let discardedUpper = 0
    for (let j = rank; j < n; j++) {
      for (let i = rank; i <= j && i < m; i++) {
        discardedUpper = Math.hypot(discardedUpper, cols[j]![i]!)
      }
    }
    const scale = Math.abs(diagonal[0]!)
    const x = new Float64Array(rank)
    let inverseNorm = 0
    for (let j = 0; j < rank && Number.isFinite(inverseNorm); j++) {
      // Solve (R11/scale) x = e_j. Entries below j are identically zero.
      for (let i = j; i >= 0; i--) {
        let t = i === j ? 1 : 0
        for (let k = i + 1; k <= j; k++) t -= (cols[k]![i]! / scale) * x[k]!
        x[i] = t / (diagonal[i]! / scale)
        inverseNorm = Math.hypot(inverseNorm, x[i]!)
      }
    }
    const retainedLower = rank === 0 ? Infinity : scale / inverseNorm
    return {
      retainedLower,
      discardedUpper,
      separated: retainedLower > threshold && discardedUpper <= threshold,
    }
  }

  return {
    rank,
    threshold,
    rankDiagnostics,
    diagonal,
    permutation: Object.freeze(left.order),
    applyQ: (x: VectorInput) => transform(x, false),
    applyQT: (x: VectorInput) => transform(x, true),
    Q(): Matrix {
      const qt = Matrix.identity(m)
      for (let i = 0; i < m; i++) left.apply(qt.row(i).data, false)
      return qt.transpose()
    },
    R(): Matrix {
      const r = new Matrix(m, n)
      for (let j = 0; j < n; j++) {
        for (let i = 0; i <= j && i < m; i++) r.data[i * n + j] = cols[j]![i]!
      }
      return r
    },
    solve,
    leastSquares(b: VectorInput) {
      const x = solve(b)
      const residual = original.mul(x).sub(b)
      return { x, rank, residual, residualNorm: residual.norm() }
    },
    kernel() {
      return Array.from({ length: n - rank }, (_, j) => {
        const z = new Float64Array(n)
        z[rank + j] = 1
        if (rank) complete().apply(z, false)
        return restore(z)
      })
    },
  }
}

export type QR = ReturnType<typeof qr>
