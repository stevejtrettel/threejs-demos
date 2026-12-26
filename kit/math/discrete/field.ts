import { grid, type Grid } from './grid.ts'
import type { Pair } from '../domain.ts'

export type ScalarField = (x: number, y: number) => number

/** The grid identity includes its mask. A changed mask creates a new grid. */
export interface SquareGrid {
  readonly intervals: number
  readonly active: number
  sample(f: ScalarField): GridField
}

export interface GridField {
  readonly grid: SquareGrid
  at(i: number, j: number): number
  /** Owned row-major copy, including the zero rim and excluded nodes. */
  coefficients(): Float64Array
}

const layouts = new WeakMap<SquareGrid, Grid>()
const fields = new WeakMap<GridField, Float64Array>()

export function layout(space: SquareGrid) {
  const g = layouts.get(space)
  if (!g) throw new TypeError('Expected a square grid')
  return g
}

export function values(space: SquareGrid, field: GridField) {
  const data = fields.get(field)
  if (!data || field.grid !== space) throw new TypeError('Expected a field on this grid')
  return data
}

export function own(space: SquareGrid, data: Float64Array): GridField {
  const { n, w } = layout(space)
  const field = Object.freeze({
    grid: space,
    at(i: number, j: number) {
      if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || i > n || j < 0 || j > n)
        throw new RangeError('Outside grid')
      return data[j * w + i]!
    },
    coefficients: () => data.slice(),
  })
  fields.set(field, data)
  return field
}

export function sampleNodes(g: Grid, f: ScalarField, scale = 1) {
  const { n, w, excluded } = g
  const data = new Float64Array(g.length)
  let skip = 0
  for (let j = 1; j < n; j++)
    for (let i = 1; i < n; i++) {
      const p = j * w + i
      if (excluded[skip] === p) {
        skip++
        continue
      }
      const v = f(i / n, j / n)
      if (!Number.isFinite(v) || (v !== 0 && scale * v === 0))
        throw new RangeError('Unrepresentable nodal sample')
      data[p] = scale * v
    }
  return data
}

export function squareGrid(options: {
  intervals: number
  exclude?: (i: number, j: number) => boolean
}): SquareGrid {
  const g = grid(options.intervals, options.exclude)
  const space: SquareGrid = Object.freeze({
    intervals: g.n,
    active: g.active,
    sample: (f: ScalarField) => own(space, sampleNodes(g, f)),
  })
  layouts.set(space, g)
  return space
}

// The four shape functions serve both reconstruction and transpose scatter.
export function cell(g: Grid, [x, y]: Pair) {
  if (!(Number.isFinite(x) && x >= 0 && x <= 1 && Number.isFinite(y) && y >= 0 && y <= 1))
    throw new RangeError('Outside unit square')
  const i = Math.min(Math.floor(x * g.n), g.n - 1),
    j = Math.min(Math.floor(y * g.n), g.n - 1)
  return { p: j * g.w + i, a: x * g.n - i, b: y * g.n - j }
}

export function bilinear() {
  return {
    reconstruct(field: GridField) {
      const g = layout(field.grid),
        { n, w } = g
      const u = values(field.grid, field)
      function interpolate(p: number, a: number, b: number) {
        return (
          (1 - b) * ((1 - a) * u[p]! + a * u[p + 1]!) +
          b * ((1 - a) * u[p + w]! + a * u[p + w + 1]!)
        )
      }
      function evaluate(point: Pair) {
        const { p, a, b } = cell(g, point)
        return interpolate(p, a, b)
      }
      function probe(point: Pair) {
        const { p, a, b } = cell(g, point)
        // No side is selected for a derivative normal to a grid line.
        const dx =
          a === 0 || a === 1
            ? undefined
            : n * ((1 - b) * (u[p + 1]! - u[p]!) + b * (u[p + w + 1]! - u[p + w]!))
        const dy =
          b === 0 || b === 1
            ? undefined
            : n * ((1 - a) * (u[p + w]! - u[p]!) + a * (u[p + w + 1]! - u[p + 1]!))
        return { value: interpolate(p, a, b), dx, dy }
      }
      return { evaluate, probe }
    },
  }
}

export function reconstruct<F, R>(field: F, method: { reconstruct(field: F): R }): R {
  return method.reconstruct(field)
}
