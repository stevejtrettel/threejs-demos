import { complete, failed } from '../results.ts'
import type { Apply, Vector } from './grid.ts'
import { dot } from './iteration.ts'

function addMultiple(y: Vector, x: Vector, a: number) {
  for (let i = 0; i < y.length; i++) y[i] = y[i]! + a * x[i]!
}

/** Make v orthonormal to the basis and append it. Returns false if v depends
 * on the basis. A second pass repairs what cancellation spoils in the first. */
function append(basis: Vector[], v: Vector, project?: (v: Vector) => void) {
  const initial = Math.sqrt(dot(v, v))
  if (!Number.isFinite(initial)) throw new RangeError('Nonfinite direction')
  for (let pass = 0; pass < 2; pass++) {
    project?.(v)
    for (const u of basis) addMultiple(v, u, -dot(v, u))
    const length = Math.sqrt(dot(v, v))
    if (length < 0.7 * initial && pass === 0) continue
    if (length <= 1e-11 * initial) return false
    for (let i = 0; i < v.length; i++) v[i] = v[i]! / length
    basis.push(v)
    return true
  }
  return false
}

interface Pair {
  coeff: Vector
  value: number
}

/** Eigenpairs of a small symmetric matrix by cyclic Jacobi rotations, lowest
 * first. Overwrites the matrix. Undefined if 50 sweeps are not enough. */
function smallEigenpairs(a: Vector[]): Pair[] | undefined {
  const n = a.length
  const vectors = a.map((_, i) => Float64Array.from({ length: n }, (_, j) => Number(j === i)))
  for (let sweep = 0; sweep < 50; sweep++) {
    let changed = false
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        const p = a[i]!
        const q = a[j]!
        const b = p[j]!
        if (Math.abs(b) <= 1e-15 * Math.sqrt(Math.abs(p[i]! * q[j]!))) continue
        changed = true
        const tau = (q[j]! - p[i]!) / (2 * b)
        const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.hypot(tau, 1))
        const c = 1 / Math.hypot(1, t)
        const s = t * c
        p[i] = p[i]! - t * b
        q[j] = q[j]! + t * b
        p[j] = q[i] = 0
        for (let k = 0; k < n; k++) {
          if (k !== i && k !== j) {
            const x = p[k]!
            const y = q[k]!
            a[k]![i] = p[k] = c * x - s * y
            a[k]![j] = q[k] = s * x + c * y
          }
          const x = vectors[i]![k]!
          const y = vectors[j]![k]!
          vectors[i]![k] = c * x - s * y
          vectors[j]![k] = s * x + c * y
        }
      }
    }
    if (!changed)
      return vectors
        .map((coeff, i) => ({ coeff, value: a[i]![i]! }))
        .sort((x, y) => x.value - y.value)
  }
  return undefined
}

/** Errors and values of the requested pairs after one iteration. */
export interface BlockStep {
  iteration: number
  errors: number[]
  values: number[]
}

export interface BlockSettings {
  /** How many of the lowest eigenpairs to find. The starting block should hold
   * a few more vectors than this. */
  count: number
  /** Largest residual ‖Av − λv‖ / ‖λv‖ to accept. */
  tolerance: number
  limit: number
  progress?: (step: BlockStep) => void
  /** Replace ‖r‖ / ‖v‖ by another norm of the residual r of a unit vector v. */
  measure?: (r: Vector, v: Vector) => number
  /** Search only a subspace, by projecting each vector onto it in place. A
   * must map the subspace to itself. */
  project?: (v: Vector) => void
}

/** Find the lowest eigenpairs of a symmetric positive operator A.
 *
 * Locally optimal block preconditioned conjugate gradients, after Knyazev
 * (2001). Each step looks for the best approximations in the span of the
 * current vectors, their corrected residuals and the previous directions. The
 * correction should be close to A⁻¹, up to a scale.
 *
 * Vectors for a repeated eigenvalue are some orthonormal basis of its space.
 * Small residuals check the pairs returned. They cannot show that no lower
 * one was missed. */
export function lowest(A: Apply, correct: Apply, initial: Vector[], settings: BlockSettings) {
  const { count, tolerance, limit, progress, measure, project } = settings
  const size = initial.length
  const n = initial[0]?.length ?? 0
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > size ||
    !(tolerance > 0) ||
    !Number.isInteger(limit) ||
    limit < 0
  )
    throw new RangeError('Invalid block settings')
  let basis: Vector[] = []
  for (const x of initial) {
    if (x.length !== n || !append(basis, x.slice(), project))
      throw new RangeError('Dependent initial block')
  }
  const residual = new Float64Array(n)
  const history: BlockStep[] = []
  let current = basis
  let next: number | undefined
  let corrections = 0
  let products = 0
  function result(stop?: 'limit' | 'breakdown') {
    return {
      ...(stop ? failed(stop) : complete),
      vectors: current.slice(0, count),
      history,
      corrections,
      products,
      next,
    }
  }

  for (let iteration = 0; ; iteration++) {
    const projected = basis.map(() => new Float64Array(basis.length))
    for (const [i, v] of basis.entries()) {
      A(v, residual)
      products++
      for (let j = 0; j <= i; j++) projected[i]![j] = projected[j]![i] = dot(residual, basis[j]!)
    }
    const pairs = smallEigenpairs(projected)?.slice(0, size)
    if (!pairs) return result('breakdown')

    const vectors: Vector[] = []
    const directions: Vector[] = []
    const corrected: Vector[] = []
    const errors: number[] = []
    for (const { coeff, value } of pairs) {
      // Keep the part outside the old vectors, as a direction for the next step.
      const direction = new Float64Array(n)
      for (let i = size; i < basis.length; i++) addMultiple(direction, basis[i]!, coeff[i]!)
      if (iteration) directions.push(direction)
      const v = direction.slice()
      for (let i = 0; i < size; i++) addMultiple(v, basis[i]!, coeff[i]!)
      if (!append(vectors, v, project)) return result('breakdown')
      A(v, residual)
      products++
      addMultiple(residual, v, -value)
      const error =
        (measure ? measure(residual, v) : Math.sqrt(dot(residual, residual))) / Math.abs(value)
      errors.push(error)
      if (errors.length === count && errors.every(e => e <= tolerance)) break
      if (error > tolerance * 0.05 && iteration < limit) {
        const w = new Float64Array(n)
        correct(residual, w)
        corrections++
        corrected.push(w)
      }
    }
    current = vectors
    next = pairs[count]?.value
    const step = {
      iteration,
      errors: errors.slice(0, count),
      values: pairs.slice(0, count).map(p => p.value),
    }
    history.push(step)
    progress?.(step)
    if (step.errors.every(e => e <= tolerance)) return result()
    if (iteration === limit || !corrected.length) return result('limit')
    basis = vectors
    for (const v of [...corrected, ...directions]) append(basis, v, project)
  }
}
