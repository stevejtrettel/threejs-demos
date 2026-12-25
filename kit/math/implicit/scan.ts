import type { Vector } from '../continuation/rows.ts'
import { distance, type Equations } from './equations.ts'
import type { Range } from '../domain.ts'
import { asInterval, EvaluationError } from '../domain.ts'

/** Points of F = 0 in a box, found without following the surface: evaluate F on
 * a grid and refine every sign change along a grid edge. A piece that fits
 * between grid lines, or that F touches without changing sign, is missed. */
export function signChanges(F: Equations, box: readonly Range[], cells: number): Vector[] {
  if (!(Number.isSafeInteger(cells) && cells > 0)) throw new RangeError('Expected a positive number of cells')
  const sides = box.map(asInterval)
  const value = (p: Vector) => {
    try {
      return F(p)[0]!.value
    } catch (error) {
      if (error instanceof EvaluationError) return NaN
      throw error
    }
  }
  const at = (index: readonly number[]): Vector =>
    Float64Array.from(sides, ({ a, b }, axis) => a + ((b - a) * index[axis]!) / cells)

  const size = cells + 1
  const total = size ** sides.length
  const digits = (i: number) => sides.map((_, axis) => Math.floor(i / size ** axis) % size)
  const values = Float64Array.from({ length: total }, (_, i) => value(at(digits(i))))

  const found: Vector[] = []
  for (let i = 0; i < total; i++) {
    const index = digits(i)
    if (values[i] === 0) found.push(at(index))
    sides.forEach((_, axis) => {
      if (index[axis] === cells) return
      const other = values[i + size ** axis]!
      if (!(values[i]! * other < 0)) return
      const end = index.map((x, k) => (k === axis ? x + 1 : x))
      const root = bisect(value, at(index), at(end), values[i]!)
      if (root) found.push(root)
    })
  }
  return found
}

function bisect(value: (p: Vector) => number, a: Vector, b: Vector, valueAtA: number): Vector | undefined {
  const length = distance(a, b)
  let last = Math.abs(valueAtA)
  for (let i = 0; i < 40; i++) {
    const middle = a.map((x, k) => (x + b[k]!) / 2)
    const v = value(middle)
    if (Number.isNaN(v)) return undefined
    if (v === 0) return middle
    if (v < 0 === valueAtA < 0) a = middle
    else b = middle
    last = Math.abs(v)
  }
  // The sign also changes across a pole, where F grows instead of vanishing.
  return distance(a, b) < 1e-9 * length && last < Math.abs(valueAtA) ? a : undefined
}
