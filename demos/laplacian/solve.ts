import { sparse, type Grid, type Vector, type Apply } from './grid.ts'
import { hierarchy } from './multigrid.ts'
import { sine } from './sine.ts'
export const methods = [
  'Stencil CG',
  'CSR CG',
  'V-cycle CG',
  'Masked V-cycle CG',
  'Sine inverse',
  'Sine CG',
] as const
export type Method = (typeof methods)[number]

export function dot(a: Vector, b: Vector) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!
  return s
}
export function relative(x: Vector, y: Vector) {
  let delta = 0
  for (let i = 0; i < x.length; i++) delta += (x[i]! - y[i]!) ** 2
  return Math.sqrt(delta / (dot(y, y) || 1))
}

// Buffers belong to a plan. Reuse them across solves, copying the returned
// solution if it needs to survive the next call.
export function plan(g: Grid, method: Method) {
  const { length, n } = g
  const direct = method === 'Sine inverse'
  if (direct && g.excluded.length) throw Error('The direct sine inverse requires the complete square')
  const csr = method === 'CSR CG' ? sparse(g) : null
  const A = csr?.apply ?? g.apply
  const inverse =
    method === 'Masked V-cycle CG'
      ? hierarchy(n, g.excluded)
      : method === 'V-cycle CG'
        ? hierarchy(n)
        : direct || method === 'Sine CG'
          ? sine(n)
          : null
  const x = new Float64Array(length),
    q = new Float64Array(length)
  const r = new Float64Array(direct ? 0 : length),
    p = new Float64Array(r.length)
  const z = inverse ? new Float64Array(r.length) : r
  // Restrict B to the active subspace by zero extension and projection.
  const precondition: Apply = (v, out) => {
    if (inverse) {
      inverse.apply(v, out)
      g.project(out)
    }
  }
  function solve(b: Vector, tol = 1e-8, limit = 5 * n) {
    if (b.length !== length || b === x || !(tol > 0) || !Number.isSafeInteger(limit) || limit < 0)
      throw Error('Invalid solve input')
    for (let i = 0; i < g.w; i++)
      if (b[i] !== 0 || b[length - 1 - i] !== 0 || b[i * g.w] !== 0 || b[i * g.w + n] !== 0)
        throw Error('Load outside grid')
    for (const i of g.excluded) if (b[i] !== 0) throw Error('Load inside excluded region')
    x.fill(0)
    const norm = dot(b, b)
    if (!Number.isFinite(norm)) throw Error('Nonfinite load')
    let iterations = 0,
      status = 'limit'
    if (direct) inverse!.apply(b, x)
    else if (norm > 0) {
      r.set(b)
      let rho = 0
      while (iterations < limit) {
        precondition(r, z)
        const next = dot(r, z)
        if (!(next > 0)) {
          status = 'breakdown'
          break
        }
        if (!rho) p.set(z)
        else {
          const beta = next / rho
          for (let i = 0; i < length; i++) p[i] = z[i]! + beta * p[i]!
        }
        rho = next
        A(p, q)
        const denom = dot(p, q)
        if (!(denom > 0)) {
          status = 'breakdown'
          break
        }
        const alpha = rho / denom
        let rr = 0
        for (let i = 0; i < length; i++) {
          x[i] = x[i]! + alpha * p[i]!
          const v = r[i]! - alpha * q[i]!
          r[i] = v
          rr += v * v
        }
        iterations++
        if (rr <= norm * tol * tol) {
          // Recursive residuals may drift. Restart from the true one if necessary.
          g.apply(x, q)
          if (relative(q, b) <= tol) break
          for (let i = 0; i < length; i++) r[i] = b[i]! - q[i]!
          rho = 0
        }
      }
    }
    g.apply(x, q)
    const residual = relative(q, b)
    if (residual <= tol) status = 'converged'
    else if (direct) status = 'precision'
    return { x, residual, iterations, status }
  }
  const bytes =
    x.byteLength +
    q.byteLength +
    r.byteLength +
    p.byteLength +
    (z === r ? 0 : z.byteLength) +
    (csr?.bytes ?? 0) +
    (inverse?.bytes ?? 0)
  return { bytes, solve }
}
