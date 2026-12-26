export type Vector = Float64Array

export function dot(x: Vector, y: Vector) {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i]! * y[i]!
  return sum
}

/** The largest absolute value of an entry. */
export function max(x: Vector) {
  let largest = 0
  for (const t of x) largest = Math.max(largest, Math.abs(t))
  return largest
}

export function sub(x: Vector, y: Vector) {
  return x.map((t, i) => t - y[i]!)
}

/** The point x + t(y − x). */
export function mix(x: Vector, y: Vector, t: number) {
  return x.map((a, i) => a + t * (y[i]! - a))
}

/** Returns x, if it has n finite entries. */
export function check(x: Vector, n: number) {
  if (x.length !== n || !x.every(Number.isFinite))
    throw new RangeError('Wrong size or nonfinite data')
  return x
}

/**
 * A factorization of the m × n matrix A with these rows, by Householder
 * reflections. It handles linear equations Ax = b that may depend on each other.
 *
 * Reflections of the unknowns make the matrix lower triangular, AQ = L, taking
 * the equations in a new order: at each step comes the one whose row has the
 * most left beyond the diagonal. When nothing is left the rank r is known, and
 * the first r equations, called `active`, are independent and imply the others.
 */
export function factor(rows: readonly Vector[], rankTolerance = 1e-10) {
  const m = rows.length
  const n = rows[0]?.length ?? 0
  if (!n || !(rankTolerance > 0 && rankTolerance < 1))
    throw new RangeError('Expected equations and a rank tolerance')
  const L = rows.map(row => check(row, n).slice())
  const order = rows.map((_, i) => i)
  const mirrors: Vector[] = []

  let scale = 0
  for (let k = 0; k < Math.min(n, m); k++) {
    const { row: pivot, size } = largestRow(L, k)
    if (k === 0) {
      scale = size
      if (scale === 0 && L.some(row => row.some(x => x !== 0)))
        throw new RangeError('Rescale the equations') // their squares underflow
    }
    if (size <= scale * rankTolerance) break
    swap(L, k, pivot)
    swap(order, k, pivot)
    const mirror = mirrorToAxis(L[k]!, k, size)
    for (let j = k; j < m; j++) reflect(mirror, L[j]!, k)
    mirrors.push(mirror)
  }
  const rank = mirrors.length

  /** Replace y by Qy. */
  function applyQ(y: Vector) {
    for (let k = rank - 1; k >= 0; k--) reflect(mirrors[k]!, y, k)
    return check(y, n)
  }

  /** The shortest solution of the active equations of Ax = b: solve Ly = b
   * downward, then x = Qy. The caller must check the other equations. */
  function solve(b: Vector) {
    check(b, m)
    const y = new Float64Array(n)
    for (let i = 0; i < rank; i++) {
      let left = b[order[i]!]!
      for (let j = 0; j < i; j++) left -= L[i]![j]! * y[j]!
      y[i] = left / L[i]![i]!
    }
    return applyQ(y)
  }

  /** The transpose of `solve`: Lᵀy = Qᵀc solved upward, with y zero on the
   * equations that are not active. */
  function transpose(c: Vector) {
    const x = check(c, n).slice()
    for (let k = 0; k < rank; k++) reflect(mirrors[k]!, x, k)
    const y = new Float64Array(m)
    for (let i = rank - 1; i >= 0; i--) {
      let left = x[i]!
      for (let j = i + 1; j < rank; j++) left -= L[j]![i]! * y[order[j]!]!
      y[order[i]!] = left / L[i]![i]!
    }
    return check(y, m)
  }

  /** An orthonormal basis of the solutions of Ax = 0: the last n − r columns of Q. */
  function kernel() {
    return Array.from({ length: n - rank }, (_, i) => {
      const axis = new Float64Array(n)
      axis[rank + i] = 1
      return applyQ(axis)
    })
  }

  return { rank, active: order.slice(0, rank), kernel, solve, transpose }
}

export type Factorization = ReturnType<typeof factor>

/** Among the rows from k on, the longest beyond column k. */
function largestRow(rows: readonly Vector[], k: number) {
  let row = k
  let largest = 0
  for (let j = k; j < rows.length; j++) {
    const x = rows[j]!
    let square = 0
    for (let i = k; i < x.length; i++) square += x[i]! ** 2
    if (!Number.isFinite(square)) throw new RangeError('Rescale the equations')
    if (square > largest) {
      largest = square
      row = j
    }
  }
  return { row, size: Math.sqrt(largest) }
}

/** The unit normal of a mirror that takes the part of x from entry k on, of
 * this length, to the kth axis. Of the two, choose the one without cancellation. */
function mirrorToAxis(x: Vector, k: number, length: number) {
  const normal = x.slice()
  normal[k]! += normal[k]! >= 0 ? length : -length
  const size = Math.hypot(...normal.subarray(k))
  for (let i = k; i < x.length; i++) normal[i]! /= size
  return normal
}

/** Reflect x in the hyperplane with this unit normal, whose entries before k
 * are to be ignored. */
function reflect(normal: Vector, x: Vector, k: number) {
  let height = 0
  for (let i = k; i < x.length; i++) height += normal[i]! * x[i]!
  for (let i = k; i < x.length; i++) x[i]! -= 2 * height * normal[i]!
}

function swap<T>(list: T[], i: number, j: number) {
  const item = list[i]!
  list[i] = list[j]!
  list[j] = item
}
