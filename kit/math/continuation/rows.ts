// Dense study. Pivot columns of A^T (equations of A), retaining Householder
// reflectors for the nullspace, direct solves and their exact transpose.
export type Vector = Float64Array
export function dot(x: Vector, y: Vector) {
  let a = 0
  for (let i = 0; i < x.length; i++) a += x[i]! * y[i]!
  return a
}
export function check(x: Vector, n: number) {
  if (x.length !== n || !x.every(Number.isFinite)) throw new RangeError('Wrong size or nonfinite data')
  return x
}
export function max(x: Vector) {
  let a = 0
  for (const t of x) a = Math.max(a, Math.abs(t))
  return a
}

export function factor(rows: readonly Vector[], rtol = 1e-10) {
  const n = rows[0]?.length ?? 0,
    m = rows.length
  if (!n || !(rtol > 0 && rtol < 1)) throw new RangeError('Expected equations and a rank tolerance')
  const R = rows.map((r) => check(r, n).slice())
  const order = rows.map((_, i) => i),
    vectors: Vector[] = []
  function reflect(v: Vector, x: Vector, k: number) {
    let t = 0
    for (let i = k; i < n; i++) t += v[i]! * x[i]!
    for (let i = k; i < n; i++) x[i] = x[i]! - 2 * t * v[i]!
  }
  let scale = 0
  for (let k = 0; k < Math.min(n, m); k++) {
    let p = k,
      best = 0
    for (let j = k; j < m; j++) {
      const row = R[j]!
      let q = 0
      for (let i = k; i < n; i++) q += row[i]! ** 2
      if (!Number.isFinite(q)) throw new RangeError('Rescale the equations')
      if (q > best) {
        best = q
        p = j
      }
    }
    const norm = Math.sqrt(best)
    if (k === 0) {
      scale = norm
      if (scale === 0 && R.some((row) => row.some((v) => v !== 0)))
        throw new RangeError('Rescale the equations')
    }
    if (norm <= scale * rtol) break
    ;[R[k], R[p]] = [R[p]!, R[k]!]
    ;[order[k], order[p]] = [order[p]!, order[k]!]
    const v = R[k]!.slice()
    v[k] = v[k]! + (v[k]! >= 0 ? norm : -norm)
    const len = Math.hypot(...v.subarray(k))
    for (let i = k; i < n; i++) v[i] = v[i]! / len
    for (let j = k; j < m; j++) reflect(v, R[j]!, k)
    vectors.push(v)
  }
  const rank = vectors.length
  function applyQ(x: Vector) {
    for (let i = rank - 1; i >= 0; i--) reflect(vectors[i]!, x, i)
    return check(x, n)
  }
  // Solve just the independent equations with minimum Euclidean norm.
  // The caller must test compatibility with all original equations.
  function solve(b: Vector) {
    check(b, m)
    const x = new Float64Array(n)
    for (let i = 0; i < rank; i++) {
      let s = b[order[i]!]!
      for (let j = 0; j < i; j++) s -= R[i]![j]! * x[j]!
      x[i] = s / R[i]![i]!
    }
    return applyQ(x)
  }
  function transpose(b: Vector) {
    const x = check(b, n).slice(),
      y = new Float64Array(m)
    for (let i = 0; i < rank; i++) reflect(vectors[i]!, x, i)
    for (let i = rank - 1; i >= 0; i--) {
      let s = x[i]!
      for (let j = i + 1; j < rank; j++) s -= R[j]![i]! * y[order[j]!]!
      y[order[i]!] = s / R[i]![i]!
    }
    return check(y, m)
  }
  function kernel() {
    return Array.from({ length: n - rank }, (_, i) => {
      const e = new Float64Array(n)
      e[i + rank] = 1
      return applyQ(e)
    })
  }
  return { rank, active: order.slice(0, rank), kernel, solve, transpose }
}
