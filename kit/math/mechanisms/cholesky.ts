// Sparse Cholesky factorization of a symmetric positive definite matrix whose
// pattern of nonzeros is known in advance. Two bars interact only when they
// share a joint, so a large mechanism has a matrix that is mostly zeros.
//
// See Davis, Direct Methods for Sparse Linear Systems, chapters 4 and 7.

type Entry = (i: number, j: number) => number

/** The part of a factorization that depends only on the pattern. */
interface Structure {
  /** order[k] is the original index of the kth unknown to be eliminated. */
  order: readonly number[]
  /** Column k of L has its entries below the diagonal in rows[start[k]] … rows[start[k+1] − 1]. */
  start: Int32Array
  rows: Int32Array
}

export interface Cholesky {
  solve(b: ArrayLike<number>): Float64Array
  /** The trace of A⁻¹B, for symmetric B with no nonzeros outside the pattern of A. */
  traceOfInverseTimes(B: Entry): number
}

/** Prepare to factor symmetric n × n matrices whose entry (i, j) can be nonzero
 * only where linked(i, j). The result returns undefined for a matrix that is
 * not positive definite to working precision. */
export function sparseCholesky(n: number, linked: (i: number, j: number) => boolean) {
  const structure = eliminate(n, linked)
  return (A: Entry) => factor(structure, A)
}

/** Eliminate next an unknown with the fewest neighbors. Its neighbors then all
 * become linked to each other, and they are the rows of its column of L. */
function eliminate(n: number, linked: (i: number, j: number) => boolean): Structure {
  const indices = Array.from({ length: n }, (_, i) => i)
  const neighbors = indices.map(i => new Set(indices.filter(j => j !== i && linked(i, j))))
  const remaining = new Set(indices)
  const order: number[] = []
  const columns: number[][] = []
  while (remaining.size > 0) {
    let next = -1
    for (const i of remaining) {
      if (next < 0 || neighbors[i]!.size < neighbors[next]!.size) next = i
    }
    remaining.delete(next)
    order.push(next)
    const column = [...neighbors[next]!]
    columns.push(column)
    for (const i of column) {
      neighbors[i]!.delete(next)
      for (const j of column) if (i !== j) neighbors[i]!.add(j)
    }
  }
  const place = new Int32Array(n)
  order.forEach((i, k) => {
    place[i] = k
  })
  const start = new Int32Array(n + 1)
  columns.forEach((column, k) => {
    start[k + 1] = start[k]! + column.length
  })
  const rows = Int32Array.from(
    columns.flatMap(column => column.map(i => place[i]!).sort((a, b) => a - b)),
  )
  return { order, start, rows }
}

/** A = L D Lᵀ, where L has ones on its diagonal. */
function factor({ order, start, rows }: Structure, A: Entry): Cholesky | undefined {
  const n = order.length
  const D = Float64Array.from(order, i => A(i, i))
  const original = D.slice()
  const L = new Float64Array(rows.length)
  for (let k = 0; k < n; k++) {
    for (let p = start[k]!; p < start[k + 1]!; p++) L[p] = A(order[rows[p]!]!, order[k]!)
  }

  // Eliminate one unknown at a time, subtracting its column from the later ones.
  const column = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    const pivot = D[k]!
    if (!(pivot > 1e-15 * original[k]!)) return undefined
    const from = start[k]!
    const to = start[k + 1]!
    for (let p = from; p < to; p++) column[rows[p]!] = L[p]!
    for (let p = from; p < to; p++) {
      const j = rows[p]!
      const multiple = L[p]! / pivot
      D[j]! -= multiple * column[j]!
      for (let q = start[j]!; q < start[j + 1]!; q++) L[q]! -= multiple * column[rows[q]!]!
    }
    for (let p = from; p < to; p++) {
      column[rows[p]!] = 0
      L[p]! /= pivot
    }
  }

  /** The entries of Z = A⁻¹ in the pattern of L, from Takahashi's equations
   *
   *     Zᵢₖ = −Σⱼ Zᵢⱼ Lⱼₖ  for i > k,   Zₖₖ = 1/Dₖ − Σⱼ Lⱼₖ Zⱼₖ,   j > k.
   *
   * Starting from the last column, every entry they need is already known. */
  function selectedInverse() {
    const diagonal = new Float64Array(n)
    const below = new Float64Array(rows.length)
    const sum = new Float64Array(n)
    const inColumn = new Int32Array(n).fill(-1)
    for (let k = n - 1; k >= 0; k--) {
      const from = start[k]!
      const to = start[k + 1]!
      for (let p = from; p < to; p++) {
        column[rows[p]!] = L[p]!
        inColumn[rows[p]!] = k
      }
      for (let p = from; p < to; p++) {
        const j = rows[p]!
        sum[j]! += diagonal[j]! * L[p]!
        for (let q = start[j]!; q < start[j + 1]!; q++) {
          const i = rows[q]!
          if (inColumn[i] !== k) continue
          sum[j]! += below[q]! * column[i]!
          sum[i]! += below[q]! * L[p]!
        }
      }
      diagonal[k] = 1 / D[k]!
      for (let p = from; p < to; p++) {
        const i = rows[p]!
        below[p] = -sum[i]!
        diagonal[k]! += L[p]! * sum[i]!
        sum[i] = 0
        column[i] = 0
      }
    }
    return { diagonal, below }
  }
  let inverse: ReturnType<typeof selectedInverse> | undefined

  return {
    solve(b) {
      const x = new Float64Array(n)
      for (let k = 0; k < n; k++) x[k] = b[order[k]!]!
      for (let k = 0; k < n; k++) {
        for (let p = start[k]!; p < start[k + 1]!; p++) x[rows[p]!]! -= L[p]! * x[k]!
      }
      for (let k = n - 1; k >= 0; k--) {
        x[k]! /= D[k]!
        for (let p = start[k]!; p < start[k + 1]!; p++) x[k]! -= L[p]! * x[rows[p]!]!
      }
      const out = new Float64Array(n)
      for (let k = 0; k < n; k++) out[order[k]!] = x[k]!
      return out
    },

    traceOfInverseTimes(B) {
      inverse ??= selectedInverse()
      let sum = 0
      for (let k = 0; k < n; k++) {
        sum += inverse.diagonal[k]! * B(order[k]!, order[k]!)
        for (let p = start[k]!; p < start[k + 1]!; p++) {
          sum += 2 * inverse.below[p]! * B(order[rows[p]!]!, order[k]!)
        }
      }
      return sum
    },
  }
}
