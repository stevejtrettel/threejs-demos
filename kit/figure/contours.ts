import type { Curve, CurveStyle } from './marks.ts'
import { valueOr, type Pair, type Window } from './window.ts'

export type PlaneFunction = (x: number, y: number) => number

/** The curves f = c for each given value, traced on a grid of `every` pixels.
 * The curve stops at the grid cell where f stops being finite. A loop smaller than a cell can be missed.
 * So is a place where f touches c without passing it, such as x² = 0. */
export function contours(
  f: PlaneFunction,
  values: readonly number[],
  options: CurveStyle & { every?: number } = {},
) {
  const { every = 4, ...style } = options
  if (!(every > 0)) throw new RangeError('Expected a positive grid spacing')
  if (!values.every(Number.isFinite))
    throw new RangeError(`Every contour needs a finite value, received ${values.join(', ')}`)
  return (window: Window): Curve => {
    const grid = sampleGrid(f, window, every)
    const strokes = values.flatMap(value => trace(f, value, grid))
    const missing = grid.missing && `(${grid.missing.map(t => +t.toPrecision(4)).join(', ')})`
    return {
      ...style,
      mark: 'curve',
      strokes,
      ...(missing && { note: `A contour plot has no value at ${missing}` }),
    }
  }
}

interface Grid {
  readonly columns: number
  readonly rows: number
  /** Points and values, one row after another. */
  readonly points: readonly Pair[]
  readonly heights: Float64Array
  /** The first point where f is NaN. */
  readonly missing: Pair | undefined
}

function sampleGrid(f: PlaneFunction, window: Window, every: number): Grid {
  const { width, height } = window
  const columns = Math.max(2, Math.ceil(width / every)) + 1
  const rows = Math.max(2, Math.ceil(height / every)) + 1
  const points = Array.from({ length: columns * rows }, (_, k) => {
    const i = k % columns
    const j = Math.floor(k / columns)
    return window.fromPixel([(i / (columns - 1)) * width, (j / (rows - 1)) * height])
  })
  const heights = Float64Array.from(points, ([x, y]) => valueOr(NaN, () => f(x, y)))
  return { columns, rows, points, heights, missing: points[heights.findIndex(Number.isNaN)] }
}

/** Marching squares. A crossing belongs to a grid edge, so neighboring cells share it exactly. */
function trace(
  f: PlaneFunction,
  value: number,
  { columns, rows, points, heights }: Grid,
): Pair[][] {
  const crossings = new Map<string, Pair | null>()
  const neighbors = new Map<string, string[]>()

  /** The name of the crossing between two adjacent grid points, if there is one. */
  function crossing(a: number, b: number): string | undefined {
    if (heights[a]! >= value === heights[b]! >= value) return
    const name = a + ' ' + b
    if (!crossings.has(name)) {
      crossings.set(name, locate(f, value, points[a]!, points[b]!, heights[a]!, heights[b]!))
    }
    return crossings.get(name) ? name : undefined
  }
  function connect(a: string | undefined, b: string | undefined) {
    if (!a || !b) return
    neighbors.set(a, [...(neighbors.get(a) ?? []), b])
    neighbors.set(b, [...(neighbors.get(b) ?? []), a])
  }

  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < columns - 1; i++) {
      const a = j * columns + i,
        b = a + 1,
        c = a + columns,
        d = c + 1
      const corners = [heights[a]!, heights[b]!, heights[c]!, heights[d]!]
      if (!corners.every(Number.isFinite)) continue
      const above = heights[a]! >= value
      const saddle =
        above === heights[d]! >= value &&
        above !== heights[b]! >= value &&
        above !== heights[c]! >= value
      const top = crossing(a, b),
        left = crossing(a, c),
        right = crossing(b, d),
        bottom = crossing(c, d)
      if (!saddle) {
        const [first, second] = [top, left, right, bottom].filter(name => name !== undefined)
        connect(first, second)
        continue
      }
      // Two strands. The value in the middle says which pair of corners is connected.
      const joined = corners.reduce((sum, z) => sum + z) / 4 >= value === above
      connect(top, joined ? right : left)
      connect(bottom, joined ? left : right)
    }
  }
  return chains(neighbors).map(chain => chain.map(name => crossings.get(name)!))
}

/** Bisect toward the crossing. Across a pole or a jump the two values never approach each other,
 * and the answer is null. */
function locate(
  f: PlaneFunction,
  value: number,
  a: Pair,
  b: Pair,
  fa: number,
  fb: number,
): Pair | null {
  const gap = Math.abs(fb - fa)
  for (let step = 0; step < 50; step++) {
    if (step >= 5 && Math.abs(fb - fa) <= gap / 4) {
      const t = (value - fa) / (fb - fa)
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
    }
    const middle: Pair = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const height = valueOr(NaN, () => f(...middle))
    if (!Number.isFinite(height)) return null
    if (height >= value === fa >= value) {
      a = middle
      fa = height
    } else {
      b = middle
      fb = height
    }
  }
  return null
}

/** Every crossing has one or two neighbors. Start at the ends, then take the closed loops. */
function chains(neighbors: Map<string, string[]>): string[][] {
  const visited = new Set<string>()
  const result: string[][] = []
  function follow(start: string, closed: boolean) {
    if (visited.has(start)) return
    const chain: string[] = []
    let next: string | undefined = start
    while (next !== undefined) {
      visited.add(next)
      chain.push(next)
      next = neighbors.get(next)!.find(name => !visited.has(name))
    }
    if (closed) chain.push(start)
    result.push(chain)
  }
  for (const [name, near] of neighbors) if (near.length === 1) follow(name, false)
  for (const name of neighbors.keys()) follow(name, true)
  return result
}
