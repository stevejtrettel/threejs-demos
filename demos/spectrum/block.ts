import type { Apply, Vector } from '../laplacian/grid.ts'
import { dot } from '../laplacian/solve.ts'

function axpy(y: Vector, x: Vector, a: number) {
  for (let i = 0; i < y.length; i++) y[i] = y[i]! + a * x[i]!
}
// Modified Gram–Schmidt with a second pass after substantial cancellation.
function append(basis: Vector[], v: Vector) {
  const initial = Math.sqrt(dot(v, v))
  if (!Number.isFinite(initial)) throw Error('Nonfinite direction')
  for (let pass = 0; pass < 2; pass++) {
    for (const u of basis) axpy(v, u, -dot(v, u))
    const len = Math.sqrt(dot(v, v))
    if (len < 0.7 * initial && !pass) continue
    if (len <= 1e-11 * initial) return false
    for (let i = 0; i < v.length; i++) v[i] = v[i]! / len
    basis.push(v)
    return true
  }
  return false
}

// Cyclic Jacobi on the small projected matrix. Rotate its eigenvectors
// here, then apply only the selected columns to the large basis.
function eig(a: Vector[]) {
  const n = a.length
  const v = a.map((_, i) => Float64Array.from({ length: n }, (_, j) => Number(j === i)))
  for (let sweep = 0; sweep < 50; sweep++) {
    let changed = false
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        const p = a[i]!,
          q = a[j]!,
          b = p[j]!
        if (Math.abs(b) <= 1e-15 * Math.sqrt(Math.abs(p[i]! * q[j]!))) continue
        changed = true
        const tau = (q[j]! - p[i]!) / (2 * b)
        const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.hypot(tau, 1))
        const c = 1 / Math.hypot(1, t),
          s = t * c
        p[i] = p[i]! - t * b
        q[j] = q[j]! + t * b
        p[j] = q[i] = 0
        for (let k = 0; k < n; k++) {
          if (k !== i && k !== j) {
            const x = p[k]!,
              y = q[k]!
            a[k]![i] = p[k] = c * x - s * y
            a[k]![j] = q[k] = s * x + c * y
          }
          const x = v[i]![k]!,
            y = v[j]![k]!
          v[i]![k] = c * x - s * y
          v[j]![k] = s * x + c * y
        }
      }
    if (!changed)
      return v.map((coeff, i) => ({ coeff, value: a[i]![i]! })).sort((x, y) => x.value - y.value)
  }
  throw Error('Projected diagonalization stalled')
}

export type Step = { iteration: number; errors: number[]; values: number[] }
export type Settings = {
  count: number
  tolerance: number
  limit: number
  progress?: (s: Step) => void
  measure?: (r: Vector, v: Vector) => number
}
// Locally optimal block preconditioned conjugate gradients. The trial
// space contains Ritz vectors, corrected residuals and previous directions.
export function lowest(A: Apply, B: Apply, initial: Vector[], opts: Settings) {
  const { count, tolerance, limit } = opts
  const size = initial.length,
    n = initial[0]?.length ?? 0
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > size ||
    !(tolerance > 0) ||
    !Number.isInteger(limit) ||
    limit < 0
  )
    throw Error('Invalid block settings')
  let basis: Vector[] = []
  for (const x of initial)
    if (x.length !== n || !append(basis, x.slice())) throw Error('Dependent initial block')
  const work = new Float64Array(n)
  const history: Step[] = []
  let corrections = 0,
    products = 0
  for (let iteration = 0; ; iteration++) {
    const small = basis.map(() => new Float64Array(basis.length))
    basis.forEach((v, i) => {
      A(v, work)
      products++
      for (let j = 0; j <= i; j++) small[i]![j] = small[j]![i] = dot(work, basis[j]!)
    })
    const pairs = eig(small).slice(0, size)
    const X: Vector[] = [],
      P: Vector[] = [],
      W: Vector[] = [],
      errors: number[] = []
    // Undo the split between old X and its complement in the trial basis.
    for (const { coeff, value } of pairs) {
      const direction = new Float64Array(n)
      for (let i = size; i < basis.length; i++) axpy(direction, basis[i]!, coeff[i]!)
      if (iteration) P.push(direction)
      const x = direction.slice()
      for (let i = 0; i < size; i++) axpy(x, basis[i]!, coeff[i]!)
      if (!append(X, x)) throw Error('Lost Ritz rank')
      A(x, work)
      products++
      axpy(work, x, -value)
      const error = (opts.measure ? opts.measure(work, x) : Math.sqrt(dot(work, work))) / Math.abs(value)
      errors.push(error)
      if (errors.length === count && errors.every((e) => e <= tolerance)) break
      if (error > tolerance * 0.05 && iteration < limit) {
        const w = new Float64Array(n)
        B(work, w)
        corrections++
        W.push(w)
      }
    }
    const step = {
      iteration,
      errors: errors.slice(0, count),
      values: pairs.slice(0, count).map((p) => p.value),
    }
    history.push(step)
    opts.progress?.(step)
    const converged = step.errors.every((e) => e <= tolerance)
    if (converged || iteration === limit || !W.length)
      return { vectors: X.slice(0, count), history, corrections, products, converged }
    basis = X
    for (const w of W) append(basis, w)
    for (const p of P) append(basis, p)
  }
}
