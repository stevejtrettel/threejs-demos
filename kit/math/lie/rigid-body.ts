import type { Triple } from '../domain.ts'
import { SO3 } from './so3.ts'
import { add, scale } from '../points.ts'

/** R takes the body's principal axes to space. L is the angular momentum in body
 * axes, so R L is the angular momentum in space. */
export interface RigidBodyState {
  readonly R: SO3
  readonly L: Triple
}

const axes: readonly [Triple, Triple, Triple] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

/**
 * A rigid body with principal moments of inertia I₁, I₂, I₃, turning about its
 * center of mass or a fixed pivot. The motion solves
 *
 *   dL/dt = L × Ω + τ(R),   dR/dt = R [Ω×],   Ω = (L₁/I₁, L₂/I₂, L₃/I₃),
 *
 * where the optional torque τ is also in body axes and may depend only on R.
 *
 * Write m for the middle moment. The kinetic energy is |L|²/2m plus terms
 * (1/Iᵢ - 1/m) Lᵢ²/2 for the other two axes. Each piece alone gives a rotation
 * about a fixed axis, so a step is a product of rotations. The pieces are arranged
 * symmetrically, which makes the method second order and reversible. It is also
 * symplectic if the torque comes from a potential.
 * Without torque, R L is constant up to rounding and the energy error stays
 * bounded. A body with two equal moments then moves exactly, for any step size.
 *
 * A. Dullweber, B. Leimkuhler, R. McLachlan, Symplectic splitting methods for
 * rigid body molecular dynamics, J. Chem. Phys. 107 (1997).
 */
export function rigidBody(inertia: Triple, torque?: (R: SO3) => Triple) {
  if (!inertia.every(I => I > 0 && Number.isFinite(I))) {
    throw new RangeError(`Expected positive moments of inertia, received (${inertia})`)
  }
  const [low, middle, high] = [0, 1, 2].sort((i, j) => inertia[i]! - inertia[j]!) as [
    number,
    number,
    number,
  ]

  /** The motion for the energy (1/Iᵢ - 1/m) Lᵢ²/2. */
  function turn({ R, L }: RigidBodyState, i: number, h: number): RigidBodyState {
    const rate = (1 / inertia[i]! - 1 / inertia[middle]!) * L[i]!
    const rotation = SO3.exp(axes[i]!, rate * h)
    return { R: SO3.mul(R, rotation), L: SO3.act(SO3.inverse(rotation), L) }
  }

  function free(state: RigidBodyState, h: number): RigidBodyState {
    let next = turn(state, low, h / 2)
    next = turn(next, high, h)
    next = turn(next, low, h / 2)
    // The energy |L|²/2m turns the body about L and leaves L alone.
    return { R: SO3.mul(next.R, SO3.exp(next.L, h / inertia[middle]!)), L: next.L }
  }

  function kick({ R, L }: RigidBodyState, h: number): RigidBodyState {
    return torque ? { R, L: add(L, scale(h, torque(R))) } : { R, L }
  }

  return {
    /** The state a time h later. h may be negative. */
    step(state: RigidBodyState, h: number): RigidBodyState {
      return kick(free(kick(state, h / 2), h), h / 2)
    },
    /** Ω in body axes. */
    angularVelocity(L: Triple): Triple {
      return [L[0] / inertia[0], L[1] / inertia[1], L[2] / inertia[2]]
    },
    kineticEnergy(L: Triple): number {
      return (L[0] ** 2 / inertia[0] + L[1] ** 2 / inertia[1] + L[2] ** 2 / inertia[2]) / 2
    },
  }
}
