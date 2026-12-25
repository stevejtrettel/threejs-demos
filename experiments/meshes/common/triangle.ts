import { kernels, type Vector } from 'kit/math/discrete'

export type Triple = [number, number, number]
export const { point } = kernels

export const subtract = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const inner = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export function triangleArea(x: Vector, i: number, j: number, k: number) {
  const p = point(x, i)
  return Math.hypot(...cross(subtract(point(x, j), p), subtract(point(x, k), p))) / 2
}
