import { Matrix } from '../linear/matrix.ts'
import type { Vector } from './equations.ts'
import type { Skeleton } from './graph.ts'

export interface Masses {
  /** A point mass at each joint, or one number for all. Default 1. */
  jointMass?: number | readonly number[]
  /** The mass of each bar, spread evenly along it. Default 0. */
  barMass?: number | readonly number[]
}

/** The kinetic metric W, for which ½⟨v, v⟩ is the kinetic energy.
 *
 * A uniform bar of mass m whose ends move at a and b has energy
 * m(|a|² + a·b + |b|²)/6. So W is constant, and mixes joints only when bars
 * have mass. Pins do not move, so their rows of W are left at zero. A pin counts
 * as infinitely heavy, so its row of W⁻¹ is zero too. */
export function kineticMetric(
  { dimension, joints, pinned, bars, lengths }: Skeleton,
  masses: Masses,
) {
  const jointMass = massList(masses.jointMass ?? 1, joints, 'joint')
  const allBars = massList(masses.barMass ?? 0, lengths.length, 'bar')

  // Half of a bar's weight rests on each end.
  const weights = jointMass.slice()
  const W = new Matrix(joints, joints)
  function put(i: number, j: number, mass: number) {
    if (!pinned[i] && !pinned[j]) W.data[joints * i + j]! += mass
  }
  for (const [i, mass] of jointMass.entries()) put(i, i, mass)
  for (const { a, b, index } of bars) {
    const mass = allBars[index]!
    weights[a]! += mass / 2
    weights[b]! += mass / 2
    put(a, a, mass / 3)
    put(b, b, mass / 3)
    put(a, b, mass / 6)
    put(b, a, mass / 6)
  }
  const inverse = invertFree(W, pinned)

  return {
    weights,
    /** Entry (i, j) of W⁻¹. */
    inverse: (i: number, j: number) => inverse.data[joints * i + j]!,
    /** The covector ⟨v, ·⟩, which is the momentum of v. */
    lower: perJoint(W, dimension),
    /** The velocity with a given momentum. Also the acceleration due to a force. */
    raise: perJoint(inverse, dimension),
  }
}

export type KineticMetric = ReturnType<typeof kineticMetric>

function massList(mass: number | readonly number[], count: number, kind: string) {
  const list = typeof mass === 'number' ? Array<number>(count).fill(mass) : [...mass]
  if (list.length !== count || !list.every(m => m >= 0 && Number.isFinite(m))) {
    throw new RangeError(`Expected a finite mass, zero or more, for each ${kind}`)
  }
  return list
}

/** The inverse on the free joints, and zero at the pins. */
function invertFree(W: Matrix, pinned: readonly boolean[]) {
  const n = W.rows
  const free = pinned.flatMap((pin, i) => (pin ? [] : [i]))
  for (const i of free) {
    if (!(W.get(i, i) > 0)) throw new RangeError(`Joint ${i} can move but has no mass`)
  }
  const block = new Matrix(free.length, free.length)
  free.forEach((i, p) => free.forEach((j, q) => block.set(p, q, W.get(i, j))))
  const factors = block.lu()
  const inverse = new Matrix(n, n)
  free.forEach((j, q) => {
    const column = factors.solve(free.map((_, p) => Number(p === q)))
    free.forEach((i, p) => inverse.set(i, j, column.get(p)))
  })
  return inverse
}

/** Apply a matrix indexed by joints to each coordinate, skipping its zeros. */
function perJoint(A: Matrix, dimension: number) {
  const nonzero = Array.from(A.data.keys()).filter(p => A.data[p] !== 0)
  const rows = Int32Array.from(nonzero, p => dimension * Math.floor(p / A.cols))
  const cols = Int32Array.from(nonzero, p => dimension * (p % A.cols))
  const values = Float64Array.from(nonzero, p => A.data[p]!)
  return (x: Vector): Vector => {
    const y = new Float64Array(x.length)
    for (let p = 0; p < values.length; p++) {
      for (let k = 0; k < dimension; k++) y[rows[p]! + k]! += values[p]! * x[cols[p]! + k]!
    }
    return y
  }
}
