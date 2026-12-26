import { grid, type Grid, type Vector, type Apply } from '../laplacian/grid.ts'
import { plan, dot } from '../laplacian/solve.ts'
import { hierarchy } from '../laplacian/multigrid.ts'
import { kernels } from 'kit/math/discrete'

export type Step = kernels.BlockStep
export const methods = ['One V-cycle', 'Inverse solve', 'Unpreconditioned'] as const
export type Options = {
  n: number
  hole: boolean
  weighted: boolean
  strength?: number
  count: number
  method: (typeof methods)[number]
  limit?: number
  tolerance?: number
}

export function exact(n: number, count: number) {
  const a = []
  for (let j = 1; j <= Math.min(n - 1, count); j++)
    for (let i = 1; i <= Math.min(n - 1, count); i++) {
      const value =
        4 *
        n *
        n *
        (Math.sin((Math.PI * i) / (2 * n)) ** 2 + Math.sin((Math.PI * j) / (2 * n)) ** 2)
      a.push({ i, j, value })
    }
  return a.sort((x, y) => x.value - y.value).slice(0, count)
}
export function mass(g: Grid, weighted: boolean, strength = 1) {
  if (!Number.isFinite(strength) || strength < 0) throw Error('Invalid patch strength')
  const m = new Float64Array(g.length).fill(1)
  if (weighted)
    for (let j = 1; j < g.n; j++)
      for (let i = 1; i < g.n; i++) {
        m[j * g.w + i] = 1 + strength * patch(i / g.n, j / g.n)
      }
  return m
}
export function spectrum(opts: Options, progress?: (s: Step) => void, g = grid(opts.n, opts.hole)) {
  const { n, count, weighted, method, tolerance = 1e-6, limit = 60 } = opts
  if (n !== g.n || count + 2 > g.active) throw Error('Grid too small or incompatible')
  const m = mass(g, weighted, opts.strength),
    scale = m.map(x => Math.sqrt(x)),
    tmp = new Float64Array(g.length)
  // K u = λ M u becomes a symmetric problem for v = sqrt(M) u.
  const A: Apply = (v, out) => {
    for (let i = 0; i < v.length; i++) tmp[i] = v[i]! / scale[i]!
    g.apply(tmp, out)
    for (let i = 0; i < v.length; i++) out[i] = (n * n * out[i]!) / scale[i]!
  }
  let inner = 0
  const cycle = method === 'One V-cycle' ? hierarchy(n, g.excluded) : null
  const solver =
    method === 'Inverse solve'
      ? plan(g, g.excluded.length ? 'Masked V-cycle CG' : 'Sine inverse')
      : null
  const B: Apply = (r, out) => {
    if (!solver && !cycle) {
      out.set(r)
      return
    }
    for (let i = 0; i < r.length; i++) tmp[i] = scale[i]! * r[i]!
    if (cycle) cycle.apply(tmp, out)
    else {
      const result = solver!.solve(tmp, 1e-8)
      if (result.status !== 'converged') throw Error('Inner solve failed')
      inner += result.iterations
      out.set(result.x)
    }
    for (let i = 0; i < r.length; i++) out[i] = scale[i]! * out[i]!
  }
  let seed = 73
  const initial = Array.from({ length: count + 2 }, () => {
    const x = new Float64Array(g.length)
    for (let j = 1; j < n; j++)
      for (let i = 1; i < n; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        x[j * g.w + i] = seed / 4294967296 - 0.5
      }
    g.project(x)
    return x
  })
  // sqrt(M) maps the transformed residual back to physical coordinates.
  function measure(r: Vector, v: Vector) {
    let a = 0,
      b = 0
    for (let i = 0; i < r.length; i++) {
      a += m[i]! * r[i]! ** 2
      b += m[i]! * v[i]! ** 2
    }
    return Math.sqrt(a / b)
  }
  const { vectors, ...result } = kernels.lowest(A, B, initial, {
    count,
    limit,
    tolerance,
    ...(weighted ? { measure } : {}),
    ...(progress ? { progress } : {}),
  })
  const modes = vectors.map(v => {
    const field = v.map((x, i) => x / scale[i]!)
    g.apply(field, tmp)
    const lambda = n * n * dot(field, tmp)
    let rr = 0,
      den = 0
    for (let i = 0; i < field.length; i++) {
      const b = lambda * m[i]! * field[i]!
      rr += (n * n * tmp[i]! - b) ** 2
      den += b * b
    }
    return { field, lambda, error: Math.sqrt(rr / den) }
  })
  return {
    ...result,
    converged: result.converged && modes.every(m => m.error <= tolerance),
    inner,
    modes,
    active: g.active,
  }
}

function patch(x: number, y: number) {
  return 6 * Math.exp(-60 * ((x - 0.28) ** 2 + (y - 0.6) ** 2))
}
// For an isolated double eigenvalue with M-orthonormal eigenvectors,
// diagonalize -λ Uᵀ M' U. The larger added mass gives the lower branch.
export function splitting(n: number, lambda: number, u: Vector, v: Vector) {
  let a = 0,
    b = 0,
    d = 0
  for (let j = 1; j < n; j++)
    for (let i = 1; i < n; i++) {
      const k = j * (n + 1) + i,
        rho = patch(i / n, j / n)
      a += rho * u[k]! ** 2
      b += rho * u[k]! * v[k]!
      d += rho * v[k]! ** 2
    }
  const gap = Math.hypot(a - d, 2 * b)
  return {
    angle: Math.atan2(2 * b, a - d) / 2,
    slopes: [(-lambda * (a + d + gap)) / 2, (-lambda * (a + d - gap)) / 2],
  }
}
