import type { Surface } from './mesh.ts'
import { dot } from '../laplacian/solve.ts'
import type { Vector, Apply } from '../laplacian/grid.ts'
import { kernels } from 'kit/math/discrete'

// Diagonal preconditioning. Check convergence against a fresh matrix product.
export function cg(A: Apply, diag: Vector, b: Vector, tol = 1e-11, limit = 1000, resolveTail = false) {
  const x = new Float64Array(b.length),
    r = b.slice(),
    p = new Float64Array(b.length),
    q = new Float64Array(b.length)
  let rho = 0,
    steps = 0
  const norm = dot(b, b)
  if (!norm) return { x, steps, error: 0 }
  let tailResolved = !resolveTail
  while (steps < limit) {
    let d = 0
    for (let i = 0; i < b.length; i++) d += r[i]! ** 2 / diag[i]!
    const beta = rho ? d / rho : 0
    for (let i = 0; i < b.length; i++) p[i] = r[i]! / diag[i]! + beta * p[i]!
    A(p, q)
    const alpha = d / dot(p, q)
    if (!(alpha > 0 && Number.isFinite(alpha))) throw Error('Invalid CG curvature')
    let rr = 0
    for (let i = 0; i < b.length; i++) {
      x[i] = x[i]! + alpha * p[i]!
      r[i] = r[i]! - alpha * q[i]!
      rr += r[i]! ** 2
    }
    steps++
    rho = d
    if (rr <= tol * tol * norm) {
      if (!resolveTail) break
      // Distance normalizes even exponentially small gradients. A global
      // residual alone can accept a solution with entire rings of zeros.
      if (steps % 8 !== 0 && rr !== 0 && steps < limit) continue
      A(x, q)
      tailResolved = true
      for (let i = 0; i < x.length; i++) {
        const scale = Math.abs(diag[i]! * x[i]!)
        if (!scale || Math.abs(q[i]! - b[i]!) > 1e-8 * scale) {
          tailResolved = false
          break
        }
      }
      if (tailResolved || !rr) break
    }
  }
  if (!tailResolved) throw Error('Unresolved heat tail')
  A(x, q)
  let err = 0
  for (let i = 0; i < b.length; i++) err += (q[i]! - b[i]!) ** 2
  return { x, steps, error: Math.sqrt(err / norm) }
}
export function impulse(s: Surface, source: number) {
  if (!Number.isInteger(source) || source < 0 || source >= s.n) throw Error('Invalid source')
  const b = new Float64Array(s.n)
  b[source] = 1
  return b
}
export function diffuse(s: Surface, load: Vector, time: number, steps = 1, consistent = false, resolveTail = false) {
  if (!(time > 0) || !Number.isInteger(steps) || steps < 1) throw Error('Invalid diffusion time')
  const dt = time / steps,
    m = new Float64Array(s.n)
  function multiply(x: Vector) {
    if (consistent) s.consistent(x, m)
    else for (let i = 0; i < s.n; i++) m[i] = x[i]! * s.mass[i]!
  }
  const diag = s.diagonal.map((d, i) => dt * d + (consistent ? 0.5 : 1) * s.mass[i]!)
  const A: Apply = (x, y) => {
    s.stiffness(x, y)
    multiply(x)
    for (let i = 0; i < s.n; i++) y[i] = dt * y[i]! + m[i]!
  }
  let b = load,
    u: Vector = new Float64Array(s.n),
    error = 0
  for (let j = 0; j < steps; j++) {
    const result = cg(A, diag, b, 1e-13, 1000, resolveTail)
    error = Math.max(error, result.error)
    u = result.x
    multiply(u)
    b = m.slice()
  }
  return { u, error, integral: dot(u, s.mass) }
}
export function distance(s: Surface, source: number, scale = 2) {
  const heat = diffuse(s, impulse(s, source), scale * s.h ** 2, 1, false, true)
  const X = s.gradient(heat.u)
  for (let k = 0; k < X.length; k += 3) {
    const d = Math.hypot(X[k]!, X[k + 1]!, X[k + 2]!)
    if (d) for (let j = k; j < k + 3; j++) X[j] = -X[j]! / d
  }
  // Lift the single constant null mode by a mass-weighted rank-one term.
  const A: Apply = (x, y) => {
    s.stiffness(x, y)
    const avg = dot(x, s.mass) / s.area
    for (let i = 0; i < s.n; i++) y[i] = y[i]! + avg * s.mass[i]!
  }
  const result = cg(A, s.diagonal, s.adjoint(X))
  const offset = result.x[source]!
  return { u: result.x.map((x) => x - offset), error: Math.max(result.error, heat.error) }
}

export function harmonics(s: Surface, count = 8) {
  const d = s.mass.map(Math.sqrt),
    tmp = new Float64Array(s.n)
  function project(x: Vector) {
    const mean = dot(x, d) / s.area
    for (let i = 0; i < s.n; i++) x[i] = x[i]! - mean * d[i]!
  }
  const A: Apply = (x, y) => {
    for (let i = 0; i < s.n; i++) tmp[i] = x[i]! / d[i]!
    s.stiffness(tmp, y)
    for (let i = 0; i < s.n; i++) y[i] = y[i]! / d[i]!
    project(y)
  }
  const shift: Apply = (x, y) => {
    s.stiffness(x, y)
    for (let i = 0; i < s.n; i++) y[i] = y[i]! + s.mass[i]! * x[i]!
  }
  const diag = s.diagonal.map((v, i) => v + s.mass[i]!)
  const B: Apply = (x, y) => {
    for (let i = 0; i < s.n; i++) tmp[i] = x[i]! * d[i]!
    const z = cg(shift, diag, tmp, 0.01).x
    for (let i = 0; i < s.n; i++) y[i] = z[i]! * d[i]!
    project(y)
  }
  let seed = 173
  const init = Array.from({ length: count + 3 }, () => {
    const x = Float64Array.from(
      d,
      () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5,
    )
    project(x)
    return x
  })
  const result = kernels.lowest(A, B, init, { count, tolerance: 1e-7, limit: 60 })
  return result.vectors.map((v) => {
    const u = v.map((x, i) => x / d[i]!)
    s.stiffness(u, tmp)
    const lambda = dot(u, tmp)
    const b = u.map((x, i) => lambda * x * s.mass[i]!)
    const r = tmp.map((v, i) => v - b[i]!)
    return { u, lambda, error: Math.sqrt(dot(r, r) / dot(b, b)) }
  })
}

// Filter the three embedding coordinates in the intrinsic mass inner product.
export function reconstruct(s: Surface, modes: ReturnType<typeof harmonics>, count: number) {
  const y = new Float64Array(s.mesh.x.length)
  for (let j = 0; j < 3; j++) {
    const mx = s.mass.map((m, i) => m * s.mesh.x[3 * i + j]!)
    const center = mx.reduce((a, b) => a + b) / s.area
    for (let i = 0; i < s.n; i++) y[3 * i + j] = center
    for (const { u } of modes.slice(0, count)) {
      const c = dot(mx, u)
      for (let i = 0; i < s.n; i++) y[3 * i + j] = y[3 * i + j]! + c * u[i]!
    }
  }
  return y
}
