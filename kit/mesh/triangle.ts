import { cross, dot, norm, sub, type Triple } from 'kit/math'
import type { Vector } from 'kit/math/discrete'

export const point = (x: Vector, i: number): Triple => [x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!]

export function area(x: Vector, i: number, j: number, k: number) {
  const p = point(x, i)
  return norm(cross(sub(point(x, j), p), sub(point(x, k), p))) / 2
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
  const pq = sub(q, p),
    qr = sub(r, q),
    rp = sub(p, r)
  const normal = cross(qr, rp)
  const sides: [Triple, Triple, Triple] = [qr, rp, pq]
  const dots: Triple = [-dot(rp, pq), -dot(pq, qr), -dot(qr, rp)]
  return { corners, normal, twiceArea: norm(normal), sides, dots }
}
