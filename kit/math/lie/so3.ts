import type { Triple } from '../domain.ts'
import { SU2 } from './su2.ts'
import { dot } from '../points.ts'

/** The rows of a rotation matrix. */
export type SO3 = readonly [Triple, Triple, Triple]

function transpose([p, q, r]: SO3): SO3 {
  return [
    [p[0], q[0], r[0]],
    [p[1], q[1], r[1]],
    [p[2], q[2], r[2]],
  ]
}

function act([p, q, r]: SO3, v: Triple): Triple {
  return [dot(p, v), dot(q, v), dot(r, v)]
}

function mul(A: SO3, B: SO3): SO3 {
  const [x, y, z] = transpose(B)
  return transpose([act(A, x), act(A, y), act(A, z)])
}

/** Rotation by the angle t|ω| about ω, counterclockwise seen from its tip. */
function exp(omega: Triple, t = 1): SO3 {
  return SU2.toSO3(SU2.exp(omega, t))
}

/** The rotation vector of length at most π. It jumps at the half turns, where
 * both πn and -πn are logarithms. */
function log(R: SO3): Triple {
  return SU2.log(toSU2(R))
}

/** The quaternion covering R with w ≥ 0. The other one is its negative.
 * Dividing by the largest component is stable at every angle.
 * S. W. Shepperd, Quaternion from rotation matrix, J. Guidance Control 1 (1978). */
function toSU2(R: SO3): SU2 {
  const [[a, b, c], [d, e, f], [g, h, i]] = R
  // Each row is 4 q_k q for one component q_k of q.
  const multiples: SU2[] = [
    [1 + a + e + i, h - f, c - g, d - b],
    [h - f, 1 + a - e - i, b + d, c + g],
    [c - g, b + d, 1 - a + e - i, f + h],
    [d - b, c + g, f + h, 1 - a - e + i],
  ]
  const squares = multiples.map((row, k) => row[k]!)
  const row = multiples[squares.indexOf(Math.max(...squares))]
  if (!row) throw new RangeError('Expected a finite rotation matrix')
  const size = Math.hypot(...row) * (row[0] < 0 ? -1 : 1)
  const q: SU2 = [row[0] / size, row[1] / size, row[2] / size, row[3] / size]
  const error = Math.max(
    ...SU2.toSO3(q).flatMap((p, j) => p.map((x, k) => Math.abs(x - R[j]![k]!))),
  )
  // Loose enough for a matrix that has been through single precision.
  if (!(error < 1e-5)) throw new RangeError('Expected a rotation matrix')
  return q
}

const identity: SO3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

/** Rotations of space. The Lie algebra is R³: ω stands for v ↦ ω × v. */
export const SO3 = {
  identity,
  mul,
  exp,
  log,
  act,
  toSU2,
  inverse: transpose,
  Ad: act,
}
