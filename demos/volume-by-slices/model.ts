export type PlaneFunction = (x: number, y: number) => number
export type Interval = readonly [number, number]
export type Name = 'x' | 'y'

export interface Region {
  readonly x: Interval
  readonly y: Interval
}

/** The same function, except that it says where it has no value. */
export function defined(f: PlaneFunction): PlaneFunction {
  return (x, y) => {
    const z = f(x, y)
    if (Number.isFinite(z)) return z
    throw new RangeError(`f(x, y) has no value at (${+x.toFixed(3)}, ${+y.toFixed(3)})`)
  }
}

/** The other variable. */
export const other = (name: Name): Name => (name === 'x' ? 'y' : 'x')

/** The point (x, y) where one variable is `held` and the other is t. */
export const pointAt = (name: Name, held: number, t: number) =>
  name === 'x' ? ([held, t] as const) : ([t, held] as const)

/** Simpson's rule on an even number of cells. */
export function simpson(g: (t: number) => number, [a, b]: Interval, cells = 120): number {
  const h = (b - a) / cells
  let sum = g(a) + g(b)
  for (let i = 1; i < cells; i++) sum += (i % 2 ? 4 : 2) * g(a + i * h)
  return (sum * h) / 3
}

/** Area of the slice on which one variable is held. */
export function sliceArea(
  f: PlaneFunction,
  region: Region,
  name: Name,
  held: number,
  cells?: number,
): number {
  return simpson(t => f(...pointAt(name, held, t)), region[other(name)], cells)
}

/** The volume, as the integral of the areas of its slices. */
export function volume(f: PlaneFunction, region: Region, name: Name, cells?: number): number {
  return simpson(held => sliceArea(f, region, name, held, cells), region[name], cells)
}

/** A slice as a wall of triangles from the plane z = 0 to the graph. */
export function wall(f: PlaneFunction, region: Region, name: Name, held: number, columns = 80) {
  const [a, b] = region[other(name)]
  const corners: number[] = []
  const faces: number[] = []
  for (let i = 0; i <= columns; i++) {
    const [x, y] = pointAt(name, held, a + ((b - a) * i) / columns)
    corners.push(x, y, 0, x, y, f(x, y))
    if (i === columns) continue
    const k = 2 * i
    faces.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  return { corners, faces }
}
