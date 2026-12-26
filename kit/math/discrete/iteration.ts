import { complete, failed } from '../results.ts'
import type { Apply, Vector } from './grid.ts'

export function dot(a: Vector, b: Vector) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!
  return s
}
// Sum squares relative to the largest magnitude seen. Keep the two
// scales separate so a zero recursive residual can't hide a tiny load.
export function relative(x: Vector, y: Vector) {
  if (x.length !== y.length) throw new RangeError('Different vector sizes')
  let a = 0,
    b = 0,
    da = 0,
    db = 0
  for (let i = 0; i < x.length; i++) {
    const d = Math.abs(x[i]! - y[i]!),
      v = Math.abs(y[i]!)
    if (!Number.isFinite(d) || !Number.isFinite(v)) return Infinity
    if (d > a) {
      da = 1 + da * (a / d) ** 2
      a = d
    } else if (d) da += (d / a) ** 2
    if (v > b) {
      db = 1 + db * (b / v) ** 2
      b = v
    } else if (v) db += (v / b) ** 2
  }
  return b === 0 ? a * Math.sqrt(da) : (a / b) * Math.sqrt(da / db)
}

// Buffers belong to a plan. Reuse them across solves, copying the returned
// solution if it needs to survive the next call.
export function iteration(
  length: number,
  A: Apply,
  inverse: { apply: Apply; bytes: number } | null,
  options: {
    verify: Apply
    direct?: boolean
    project?: (x: Vector) => void
    check?: (b: Vector) => void
  },
) {
  const { direct, verify, project, check } = options
  if (direct && !inverse) throw new TypeError('Expected an inverse')
  const x = new Float64Array(length),
    q = new Float64Array(length)
  const r = new Float64Array(direct ? 0 : length),
    p = new Float64Array(r.length)
  const z = inverse ? new Float64Array(r.length) : r
  // Restrict B to the active subspace by zero extension and projection.
  const precondition: Apply = (v, out) => {
    if (inverse) {
      inverse.apply(v, out)
      project?.(out)
    }
  }
  function solve(load: Vector, tol = 1e-8, limit = 5 * length) {
    if (
      load.buffer === x.buffer &&
      load.byteOffset < x.byteOffset + x.byteLength &&
      x.byteOffset < load.byteOffset + load.byteLength
    )
      throw new RangeError('Load and solver workspace overlap')
    if (
      load.length !== length ||
      !(tol > 0 && Number.isFinite(tol)) ||
      !Number.isSafeInteger(limit) ||
      limit < 0
    )
      throw Error('Invalid solve input')
    let magnitude = 0
    for (let i = 0; i < length; i++) magnitude = Math.max(magnitude, Math.abs(load[i]!))
    if (!Number.isFinite(magnitude)) throw new RangeError('Nonfinite load')
    // Avoid squaring a tiny or huge right-hand side in CG. Leave typical
    // loads in place, and verify the rescaled answer against the original.
    const scale = magnitude && (magnitude < 1e-100 || magnitude > 1e100) ? magnitude : 1
    const b = scale === 1 ? load : load.map(v => v / scale)
    check?.(b)
    x.fill(0)
    const norm = dot(b, b)
    let iterations = 0,
      reason: 'limit' | 'breakdown' | 'precision' = 'limit'
    if (direct) inverse!.apply(b, x)
    else if (norm > 0) {
      r.set(b)
      let rho = 0
      while (iterations < limit) {
        precondition(r, z)
        const next = dot(r, z)
        if (!(next > 0 && Number.isFinite(next))) {
          reason = 'breakdown'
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
        if (!(denom > 0 && Number.isFinite(denom))) {
          reason = 'breakdown'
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
          verify(x, q)
          if (relative(q, b) <= tol) break
          for (let i = 0; i < length; i++) r[i] = b[i]! - q[i]!
          rho = 0
        }
      }
    }
    if (scale !== 1) for (let i = 0; i < length; i++) x[i] = x[i]! * scale
    verify(x, q)
    const residual = relative(q, load)
    if (residual <= tol) return { x, residual, iterations, ...complete }
    if (!Number.isFinite(residual)) reason = 'breakdown'
    else if (direct || (reason === 'limit' && iterations < limit)) reason = 'precision'
    return { x, residual, iterations, ...failed(reason) }
  }
  const bytes =
    x.byteLength +
    q.byteLength +
    r.byteLength +
    p.byteLength +
    (z === r ? 0 : z.byteLength) +
    (inverse?.bytes ?? 0)
  return { bytes, solve }
}
