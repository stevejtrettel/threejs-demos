import {
  hopfLift,
  interpolate,
  matrix4,
  rigidBody,
  SE3,
  SL2C,
  SL2R,
  SO3,
  SU2,
  type Group,
} from 'kit/math/lie'

// Every group fits the shared interface.
export function middle(t: number) {
  const twist = { omega: [0, 0, 1], v: [1, 0, 0.5] } as const
  return [
    interpolate(SO3, SO3.identity, SO3.exp([0, 0, 1]))(t),
    interpolate(SU2, SU2.identity, SU2.exp([0, 0, 1]))(t),
    interpolate(SE3, SE3.identity, SE3.exp(twist))(t),
    interpolate(SL2R, SL2R.identity, [
      [1, 1],
      [0, 1],
    ])(t),
    interpolate(SL2C, SL2C.identity, SU2.toSL2C(SU2.exp([0, 0, 1])))(t),
  ]
}

export function commutator<G, X>(group: Group<G, X>, g: G, h: G): G {
  return group.mul(group.mul(g, h), group.inverse(group.mul(h, g)))
}

export function wrongElements() {
  const q = hopfLift([0, 0, 1])
  const R = SO3.identity
  matrix4(R)
  rigidBody([1, 2, 3]).step({ R, L: [0, 1, 0] }, 0.1)
  // @ts-expect-error a quaternion is not a rotation matrix
  SO3.act(q, [1, 0, 0])
  // @ts-expect-error a quaternion is not a real 2×2 matrix
  SL2R.mul(q, q)
  // @ts-expect-error a real matrix must be made complex first
  SL2C.mul(SL2R.identity, SL2R.identity)
}
