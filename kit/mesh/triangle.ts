import type { Vector } from 'kit/math/discrete'

export type Triple = [number, number, number]

export const point = (x: Vector, i: number): Triple => [x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!]
export const subtract = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const inner = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export function area(x: Vector, i: number, j: number, k: number) {
  const p = point(x, i)
  return Math.hypot(...cross(subtract(point(x, j), p), subtract(point(x, k), p))) / 2
}

/** Measure triangle f. At corner k, dots[k] / twiceArea is the cotangent of
 * the angle and sides[k] is the side across from it, in the direction of the
 * triangle. */
export function measure(x: Vector, faces: Uint32Array, f: number) {
  const corners: Triple = [faces[3 * f]!, faces[3 * f + 1]!, faces[3 * f + 2]!]
  const [i, j, k] = corners
  const p = point(x, i),
    q = point(x, j),
    r = point(x, k)
  const pq = subtract(q, p),
    qr = subtract(r, q),
    rp = subtract(p, r)
  const normal = cross(qr, rp)
  const sides: [Triple, Triple, Triple] = [qr, rp, pq]
  const dots: Triple = [-inner(rp, pq), -inner(pq, qr), -inner(qr, rp)]
  return { corners, normal, twiceArea: Math.hypot(...normal), sides, dots }
}
