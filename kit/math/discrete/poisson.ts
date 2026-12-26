import { complete, failed } from '../results.ts'
import { dot, iterationPlan, sine } from './kernels.ts'
import type { Grid, Apply } from './grid.ts'
import {
  cell,
  layout,
  own,
  sampleNodes,
  values,
  type GridField,
  type ScalarField,
  type SquareGrid,
} from './field.ts'
import type { Pair } from '../domain.ts'

export interface Load {
  readonly operator: PoissonOperator
  pair(field: GridField): number
}

export interface Perturbation {
  source?: ScalarField
  conductivity?: ScalarField
}

export interface PoissonOperator {
  readonly grid: SquareGrid
  /** Sample a continuum density with the cell area factor h². */
  load(source: ScalarField): Load
  /** Manufacture a discrete load by stencil action. */
  apply(field: GridField): Load
  /** Bilinear point evaluation as a discrete covector, with no area factor. */
  sensor(point: Pair): Load
  /** δb − (δA)u at a solution of this operator. */
  variation(u: GridField, change: Perturbation): Load
}

const loads = new WeakMap<Load, Float64Array>()
const operators = new WeakMap<PoissonOperator, Grid>()
const solvedBy = new WeakMap<GridField, PoissonOperator>()

// Horizontal then vertical edges, including edges to prescribed zero nodes.
// Omit edges between two prescribed nodes. The samples are owned by A.
function weighted(g: Grid, k: ScalarField, positive: boolean): Apply {
  const { n, w } = g
  const weights = new Float64Array(2 * n * (n - 1))
  const live = new Uint8Array(g.length)
  for (let j = 1; j < n; j++) live.fill(1, j * w + 1, j * w + n)
  for (const p of g.excluded) live[p] = 0
  function sample(p: number, q: number, x: number, y: number) {
    if (!live[p] && !live[q]) return 0
    const v = k(x, y)
    if (!Number.isFinite(v) || (positive && v <= 0))
      throw new RangeError('Invalid edge conductivity')
    return v
  }
  let e = 0
  for (let j = 1; j < n; j++)
    for (let i = 0; i < n; i++) {
      const p = j * w + i,
        q = i * w + j
      weights[e++] = sample(p, p + 1, (i + 0.5) / n, j / n)
      weights[e++] = sample(q, q + w, j / n, (i + 0.5) / n)
    }
  return (u, out) => {
    out.fill(0)
    let e = 0
    for (let j = 1; j < n; j++)
      for (let i = 0; i < n; i++) {
        const p = j * w + i,
          q = i * w + j
        const x = weights[e++]! * (u[p]! - u[p + 1]!)
        const y = weights[e++]! * (u[q]! - u[q + w]!)
        out[p] = out[p]! + x
        out[p + 1] = out[p + 1]! - x
        out[q] = out[q]! + y
        out[q + w] = out[q + w]! - y
      }
    for (let i = 0; i < w; i++) out[i] = out[n * w + i] = out[i * w] = out[i * w + n] = 0
    g.project(out)
  }
}

/** Conservative five-point scheme for −div(k grad u) on the unit square. */
export function poisson(grid: SquareGrid, conductivity?: ScalarField): PoissonOperator {
  const base = layout(grid),
    { n, w, length } = base
  const g = conductivity ? { ...base, apply: weighted(base, conductivity, true) } : base
  function load(data: Float64Array) {
    if (!data.every(Number.isFinite)) throw new RangeError('Nonfinite discrete load')
    const b = Object.freeze({
      operator: A,
      pair: (field: GridField) => dot(data, values(grid, field)),
    })
    loads.set(b, data)
    return b
  }
  const A: PoissonOperator = Object.freeze({
    grid,
    load: (source: ScalarField) => load(sampleNodes(g, source, 1 / (n * n))),
    apply(field: GridField) {
      const b = new Float64Array(length)
      g.apply(values(grid, field), b)
      return load(b)
    },
    sensor(point: Pair) {
      const { p, a, b } = cell(g, point)
      const c = new Float64Array(length)
      c[p] = (1 - a) * (1 - b)
      c[p + 1] = a * (1 - b)
      c[p + w] = (1 - a) * b
      c[p + w + 1] = a * b
      for (let i = 0; i < w; i++) c[i] = c[n * w + i] = c[i * w] = c[i * w + n] = 0
      g.project(c)
      return load(c)
    },
    variation(u: GridField, change: Perturbation) {
      if (solvedBy.get(u) !== A) throw new TypeError('Expected a solution of this operator')
      const b = change.source
        ? sampleNodes(g, change.source, 1 / (n * n))
        : new Float64Array(length)
      if (change.conductivity) {
        const changeAu = new Float64Array(length)
        weighted(g, change.conductivity, false)(values(grid, u), changeAu)
        for (let i = 0; i < length; i++) b[i] = b[i]! - changeAu[i]!
      }
      return load(b)
    },
  })
  operators.set(A, g)
  return A
}

type Method = 'sine' | 'cg' | 'sine-cg'
interface Settings {
  tolerance?: number
  limit?: number
}
function method(name: Method, settings: Settings) {
  const { tolerance = 1e-11, limit } = settings
  return {
    prepare(operator: PoissonOperator) {
      const g = operators.get(operator)
      if (!g) throw new TypeError('Expected a Poisson operator')
      if (name === 'sine' && (g !== layout(operator.grid) || g.excluded.length))
        throw new RangeError('Direct sine inversion needs the complete unit-conductivity square')
      const solver = iterationPlan(g, g.apply, name === 'cg' ? null : sine(g.n), name === 'sine')
      let solves = 0
      function solve(b: Load) {
        const data = loads.get(b)
        if (!data || b.operator !== operator)
          throw new TypeError('Load and preparation have different operators')
        solves++
        const run = solver.solve(data, tolerance, limit)
        const { x, residual, iterations } = run
        const report = { method: name, tolerance, iterations, residual }
        if (run.kind === 'failed') return { ...failed(run.reason), report }
        const solution = own(operator.grid, x.slice())
        solvedBy.set(solution, operator)
        return { ...complete, solution, report }
      }
      return {
        operator,
        solve,
        workspaceBytes: solver.bytes,
        get solves() {
          return solves
        },
      }
    },
  }
}

export function sineTransform(options: Pick<Settings, 'tolerance'> = {}) {
  return method('sine', options)
}

export function conjugateGradient(options: Settings & { preconditioner?: 'sine' } = {}) {
  return method(options.preconditioner === 'sine' ? 'sine-cg' : 'cg', options)
}
