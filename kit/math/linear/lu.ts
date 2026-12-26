import type { Matrix } from './matrix.ts'
import { entries, finite, Vector, type VectorInput } from './vector.ts'

/** Factor a snapshot with partial pivoting. Applying swaps in order gives PA = LU. */
export function lu(A: Matrix) {
  const n = A.rows
  if (A.cols !== n) throw new RangeError('LU requires a square matrix')
  const a = new Float64Array(A.data)
  const swaps = new Uint32Array(n)
  let scale = 0,
    sign = 1,
    logAbs = 0
  for (const v of a) scale = Math.max(scale, Math.abs(finite(v)))
  // Normalize the norms, not the matrix. Uniformly tiny pivots can be valid.
  let norm = 0
  if (scale > 0)
    for (let j = 0; j < n; j++) {
      let sum = 0
      for (let i = 0; i < n; i++) sum += Math.abs(a[i * n + j]!) / scale
      norm = Math.max(norm, sum)
    }

  let zeroPivot: number | undefined
  for (let k = 0; k < n; k++) {
    let p = k
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i * n + k]!) > Math.abs(a[p * n + k]!)) p = i
    if (a[p * n + k] === 0) {
      zeroPivot = k
      sign = 0
      logAbs = -Infinity
      break
    }
    swaps[k] = p
    if (p !== k) {
      for (let j = 0; j < n; j++) {
        const tmp = a[k * n + j]!
        a[k * n + j] = a[p * n + j]!
        a[p * n + j] = tmp
      }
      sign = -sign
    }
    const pivot = a[k * n + k]!
    sign *= Math.sign(pivot)
    logAbs += Math.log(Math.abs(pivot))
    for (let i = k + 1; i < n; i++) {
      const m = a[i * n + k]! / pivot
      a[i * n + k] = m
      for (let j = k + 1; j < n; j++) a[i * n + j] = finite(a[i * n + j]! - m * a[k * n + j]!)
    }
  }

  function swap(x: Float64Array, i: number) {
    const j = swaps[i]!,
      tmp = x[i]!
    x[i] = x[j]!
    x[j] = tmp
  }

  function substitute(x: Float64Array, transpose: boolean) {
    if (zeroPivot !== undefined) throw new RangeError('Singular matrix at pivot ' + zeroPivot)
    if (!transpose) {
      for (let i = 0; i < n; i++) swap(x, i)
      for (let i = 0; i < n; i++) {
        let y = x[i]!
        for (let j = 0; j < i; j++) y -= a[i * n + j]! * x[j]!
        x[i] = y
      }
      for (let i = n - 1; i >= 0; i--) {
        let y = x[i]!
        for (let j = i + 1; j < n; j++) y -= a[i * n + j]! * x[j]!
        x[i] = finite(y / a[i * n + i]!)
      }
    } else {
      // Uᵀ Lᵀ P x = b. Undo the interchanges last, in reverse order.
      for (let i = 0; i < n; i++) {
        let y = x[i]!
        for (let j = 0; j < i; j++) y -= a[j * n + i]! * x[j]!
        x[i] = finite(y / a[i * n + i]!)
      }
      for (let i = n - 1; i >= 0; i--) {
        let y = x[i]!
        for (let j = i + 1; j < n; j++) y -= a[j * n + i]! * x[j]!
        x[i] = finite(y)
      }
      for (let i = n - 1; i >= 0; i--) swap(x, i)
    }
    return x
  }

  function solveInto(out: Float64Array, b: VectorInput, transpose = false) {
    if (out.length !== n) throw new RangeError('Output dimension mismatch')
    out.set(entries(b, n))
    return substitute(out, transpose)
  }

  // For small dense systems compute the inverse 1-norm column by column.
  // This costs n more triangular solves, once, only when requested.
  let reciprocal: number | undefined
  function rcond1() {
    if (zeroPivot !== undefined) return 0
    if (reciprocal !== undefined) return reciprocal
    const x = new Float64Array(n)
    let inverseNorm = 0
    for (let i = 0; i < n; i++) {
      x.fill(0)
      x[i] = scale
      substitute(x, false)
      let sum = 0
      for (const v of x) sum += Math.abs(v)
      inverseNorm = Math.max(inverseNorm, sum)
    }
    reciprocal = Math.min(1, 1 / norm / inverseNorm)
    return reciprocal
  }

  return {
    zeroPivot,
    sign,
    logAbs,
    rcond1,
    det() {
      if (!sign) return 0
      let d = sign
      for (let i = 0; i < n; i++) d *= Math.abs(a[i * n + i]!)
      return Number.isFinite(d) && d !== 0 ? d : sign * Math.exp(logAbs)
    },
    solveInto,
    solve(b: VectorInput) {
      return Vector.view(solveInto(new Float64Array(n), b))
    },
    solveTranspose(b: VectorInput) {
      return Vector.view(solveInto(new Float64Array(n), b, true))
    },
  }
}

export type LU = ReturnType<typeof lu>
