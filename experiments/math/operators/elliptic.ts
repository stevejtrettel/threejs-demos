import { grid, type Apply } from '../../../demos/laplacian/grid.ts'
import { plan, dot } from '../../../demos/laplacian/solve.ts'
import { operator, space, scalar, compose } from './operator.ts'

export type Field = (x: number, y: number) => number
// A field and a load are both callable. Only the latter pairs with a
// perturbation of a discrete field. Runtime ownership checks distinguish grids.
export interface GridField extends Field {
  readonly intervals: number
}
export interface Load {
  (u: GridField): number
  readonly intervals: number
}
export interface Medium {
  k: Field
  f: Field
}
export type Functional = (test: Field) => number
export interface Sensitivity {
  k: Functional
  f: Functional
}
export interface Sensor {
  x: number
  y: number
  weight: number
}

export const zero: Field = () => 0
export const one: Field = () => 1
export const medium = space<Medium, Medium, Sensitivity>(
  'conductivity and source',
  (c, v) => c.k(v.k) + c.f(v.f),
)

// On the unit square use a conservative weighted graph Laplacian
// A = Bᵀ diag(k at edge midpoints) B, b = h² f on the interior.
export function square(n: number, options: { tolerance?: number; limit?: number } = {}) {
  const g = grid(n)
  const { w, length } = g,
    h = 1 / n,
    h2 = h * h
  const tolerance = options.tolerance ?? 1e-12,
    limit = options.limit
  const edgeCount = 2 * n * (n - 1)
  const starts = new Int32Array(edgeCount),
    ends = new Int32Array(edgeCount)
  let cursor = 0
  for (let j = 1; j < n; j++)
    for (let i = 0; i < n; i++) {
      starts[cursor] = j * w + i
      ends[cursor++] = j * w + i + 1
      starts[cursor] = i * w + j
      ends[cursor++] = (i + 1) * w + j
    }
  let solves = 0,
    samples = 0,
    iterations = 0,
    worstResidual = 0
  const data = new WeakMap<Field, Float64Array>()
  function nodes(f: Field) {
    const known = data.get(f)
    if (known) return known
    const values = new Float64Array(length)
    for (let j = 1; j < n; j++)
      for (let i = 1; i < n; i++) {
        const a = f(i * h, j * h)
        if (!Number.isFinite(a)) throw new RangeError('Nonfinite nodal sample')
        values[j * w + i] = a
      }
    samples += g.active
    return values
  }
  function edges(k: Field, positive = false) {
    const values = new Float64Array(edgeCount)
    for (let e = 0; e < edgeCount; e++) {
      const i = starts[e]!,
        j = ends[e]!
      const a = k((((i % w) + (j % w)) * h) / 2, ((Math.floor(i / w) + Math.floor(j / w)) * h) / 2)
      if (!Number.isFinite(a) || (positive && !(a > 0))) throw new RangeError('Invalid edge conductivity')
      values[e] = a
    }
    samples += edgeCount
    return values
  }
  function stencil(weights: Float64Array): Apply {
    return (x, out) => {
      out.fill(0)
      for (let e = 0; e < edgeCount; e++) {
        const i = starts[e]!,
          j = ends[e]!,
          a = weights[e]! * (x[i]! - x[j]!)
        out[i] = out[i]! + a
        out[j] = out[j]! - a
      }
      for (let i = 0; i < w; i++) out[i] = out[n * w + i] = out[i * w] = out[i * w + n] = 0
    }
  }
  // The same interpolation weights scatter a point observation back to nodes.
  function cell(x: number, y: number) {
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new RangeError('Outside square')
    const i = Math.min(n - 1, Math.floor(n * x)),
      j = Math.min(n - 1, Math.floor(n * y))
    return { index: j * w + i, a: n * x - i, b: n * y - j }
  }
  function field(values: Float64Array): GridField {
    const u = (x: number, y: number) => {
      const { index: i, a, b } = cell(x, y)
      return (
        (1 - b) * ((1 - a) * values[i]! + a * values[i + 1]!) +
        b * ((1 - a) * values[i + w]! + a * values[i + w + 1]!)
      )
    }
    data.set(u, values)
    return Object.freeze(Object.assign(u, { intervals: n }))
  }
  // Distinct grid sizes and even equal-sized but independent grids have
  // distinct coefficient spaces. No accidental implicit interpolation.
  function requireField(u: GridField) {
    const values = data.get(u)
    if (!values) throw new TypeError('Expected a solution on this grid')
    return values
  }
  // Derivative of the bilinear interpolant inside a cell. No convention
  // is implied for the normal derivative across a grid edge.
  function spatial(u: GridField, x: number, y: number): readonly [number, number] {
    const z = requireField(u)
    const { index: i, a, b } = cell(x, y)
    if (a === 0 || a === 1 || b === 0 || b === 1)
      throw new RangeError('Choose an open cell for a spatial derivative')
    return [
      n * ((1 - b) * (z[i + 1]! - z[i]!) + b * (z[i + w + 1]! - z[i + w]!)),
      n * ((1 - a) * (z[i + w]! - z[i]!) + a * (z[i + w + 1]! - z[i + 1]!)),
    ]
  }
  const loads = new WeakMap<Load, Float64Array>()
  function load(c: Float64Array): Load {
    const pair = Object.freeze(Object.assign((u: GridField) => dot(c, requireField(u)), { intervals: n }))
    loads.set(pair, c)
    return pair
  }
  const fields = space<GridField, GridField, Load>('bilinear zero-rim fields', (c, u) => c(u), requireField)
  function prepare(k: Field) {
    const apply = stencil(edges(k, true))
    const solver = plan({ ...g, apply }, 'Sine CG')
    return (b: Float64Array) => {
      solves++
      const result = solver.solve(b, tolerance, limit)
      iterations += result.iterations
      worstResidual = Math.max(result.residual, worstResidual)
      if (result.status !== 'converged') throw new Error('Unresolved elliptic solve: ' + result.status)
      // The CG workspace is borrowed. Every returned field owns its coefficients.
      return result.x.slice()
    }
  }
  function rhs(f: Field) {
    return nodes(f).map((v) => h2 * v)
  }
  function adjoint(solve: ReturnType<typeof prepare>, c: Load) {
    const coefficients = loads.get(c)
    if (!coefficients) throw new TypeError('Expected a load on this grid')
    return solve(coefficients) // symmetric operator
  }
  const solve = operator(
    medium,
    fields,
    ({ k, f }) => field(prepare(k)(rhs(f))),
    ({ k, f }) => {
      const inverse = prepare(k)
      const u = inverse(rhs(f))
      return {
        value: field(u),
        push(d: Medium) {
          const b = rhs(d.f),
            change = new Float64Array(length)
          stencil(edges(d.k))(u, change)
          for (let i = 0; i < length; i++) b[i] = b[i]! - change[i]!
          return field(inverse(b))
        },
        pull(c: Load): Sensitivity {
          const lambda = adjoint(inverse, c)
          const weights = new Float64Array(edgeCount)
          for (let e = 0; e < edgeCount; e++) {
            const i = starts[e]!,
              j = ends[e]!
            weights[e] = -(lambda[i]! - lambda[j]!) * (u[i]! - u[j]!)
          }
          return { k: (dk) => dot(weights, edges(dk)), f: (df) => h2 * dot(lambda, nodes(df)) }
        },
      }
    },
  )
  // A single edge visit produces all coefficients of k(p+t). Reuse
  // A0 for each solve in A0 u_j = -sum_{i=1..j} A_i u_{j-i}.
  function solveSeries(
    order: number,
    series: (x: number, y: number, out: Float64Array) => void,
    source: Field,
  ) {
    if (!Number.isSafeInteger(order) || order < 0) throw new RangeError('Invalid series order')
    const weights = Array.from({ length: order }, () => new Float64Array(edgeCount))
    const terms = new Float64Array(order + 1)
    let e = 0
    const inverse = prepare((x, y) => {
      series(x, y, terms)
      if (!terms.every(Number.isFinite)) throw new RangeError('Nonfinite conductivity coefficient')
      for (let j = 1; j <= order; j++) weights[j - 1]![e] = terms[j]!
      e++
      return terms[0]!
    })
    const changes = weights.map(stencil)
    const u = [inverse(rhs(source))]
    const b = new Float64Array(length),
      work = new Float64Array(length)
    for (let j = 1; j <= order; j++) {
      b.fill(0)
      for (let i = 1; i <= j; i++) {
        changes[i - 1]!(u[j - i]!, work)
        for (let k = 0; k < length; k++) b[k] = b[k]! - work[k]!
      }
      u.push(inverse(b))
    }
    return u.map(field)
  }
  // Freeze k for many right-hand sides. Both the inputs and outputs are
  // bilinear fields, so the inverse can be composed with itself.
  function inverse(k: Field) {
    const solve = prepare(k)
    const apply = (f: GridField) => field(solve(requireField(f).map((v) => h2 * v)))
    return operator(fields, fields, apply, (x) => ({
      value: apply(x),
      push: apply,
      pull: (c) => load(adjoint(solve, c).map((v) => v * h2)),
    }))
  }
  function observe(sensors: readonly Sensor[]) {
    const c = new Float64Array(length)
    for (const { x, y, weight } of sensors) {
      if (!Number.isFinite(weight)) throw new RangeError('Nonfinite sensor weight')
      const { index: i, a, b } = cell(x, y)
      for (const [p, q] of [
        [i, (1 - a) * (1 - b)],
        [i + 1, a * (1 - b)],
        [i + w, (1 - a) * b],
        [i + w + 1, a * b],
      ] as const)
        if (p > w && p < n * w && p % w !== 0 && p % w !== n) c[p] = c[p]! + weight * q
    }
    const dual = load(c)
    return operator(fields, scalar, dual, (u) => ({
      value: dual(u),
      push: dual,
      pull: (s) => (s === 1 ? dual : load(c.map((v) => s * v))),
    }))
  }
  function project(f: Field) {
    return field(nodes(f))
  }
  // The discrete L² pairing uses h² on each interior node. Converting a
  // coordinate covector to a density requires undoing this weighting.
  function density(c: Load) {
    const coefficients = loads.get(c)
    if (!coefficients) throw new TypeError('Expected a load on this grid')
    return field(coefficients.map((v) => v / h2))
  }
  function integral(u: GridField, v: GridField) {
    return h2 * dot(requireField(u), requireField(v))
  }
  function response(sensors: readonly Sensor[]) {
    return compose(observe(sensors), solve)
  }
  return {
    solve,
    solveSeries,
    fields,
    inverse,
    project,
    observe,
    response,
    density,
    integral,
    spatial,
    stats: () => ({ solves, samples, iterations, worstResidual }),
  }
}
