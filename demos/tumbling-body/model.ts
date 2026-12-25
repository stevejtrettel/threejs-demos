import { rigidBody, SO3, type RigidBodyState } from 'kit/math/lie'

export type Vec = readonly [number, number, number]

/** Principal moments of a solid box of unit mass with these half sides. */
export function boxInertia([a, b, c]: Vec): Vec {
  return [(b * b + c * c) / 3, (a * a + c * c) / 3, (a * a + b * b) / 3]
}

/** Unit angular momentum along one principal axis, tilted toward the next one. */
export function start(axis: number, tilt: number): RigidBodyState {
  const L: [number, number, number] = [0, 0, 0]
  L[axis] = Math.cos(tilt)
  L[(axis + 2) % 3] = Math.sin(tilt)
  return { R: SO3.identity, L }
}

export const H = 0.02

export function tumbler(sides: Vec, axis: number, tilt: number) {
  const body = rigidBody(boxInertia(sides))
  let state = start(axis, tilt)
  const energy = body.kineticEnergy(state.L)
  const momentum = state.L
  return {
    get state() {
      return state
    },
    step() {
      state = body.step(state, H)
    },
    /** Relative change in energy and change in the angular momentum in space. */
    errors() {
      const now = SO3.act(state.R, state.L)
      return {
        energy: Math.abs(body.kineticEnergy(state.L) / energy - 1),
        momentum: Math.hypot(now[0] - momentum[0], now[1] - momentum[1], now[2] - momentum[2]),
      }
    },
  }
}
