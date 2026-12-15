import { grow, dot, type System, type V } from '../atlas/solve.ts'
import { triangulate, type Face } from '../atlas/mesh.ts'

export const radius = 1.2
export function field(x: number, y: number, z: number) {
  const s = x + y + z,
    q = x * x + y * y + z * z
  return (
    270 * (x * x * x + y * y * y + z * z * z) -
    (189 * s + 72) * q +
    54 * x * y * z +
    (63 * s - 9) * s +
    1
  )
}
export function gradient(x: number, y: number, z: number): [number, number, number] {
  const s = x + y + z,
    b = 378 * s + 144,
    c = 126 * s - 9 - 189 * (x * x + y * y + z * z)
  return [
    x * (810 * x - b) + 54 * y * z + c,
    y * (810 * y - b) + 54 * z * x + c,
    z * (810 * z - b) + 54 * x * y + c,
  ]
}
export const equation: System = ([x = 0, y = 0, z = 0]) => [[field(x, y, z), gradient(x, y, z)]]
export const seed = [0, 0, -1 / 3]
export type Raw = { points: V[]; faces: Face[] }
export function atlas(h: number): Raw {
  const limit = radius + 2.6 * h
  const { charts, limited } = grow(equation, seed, h, 90000, (p) => dot(p, p) < limit * limit)
  if (limited) throw Error('Chart budget exhausted')
  const { faces } = triangulate(equation, charts, h)
  return { points: charts.map((c) => c.p), faces }
}
