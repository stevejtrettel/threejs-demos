import { dynamics, mechanism, motions } from 'kit/math/mechanisms'

// Four unit rods in a chain between pins at distance L. For 2 < L < 4 the poses
// form a sphere, and free motion follows its geodesics in the kinetic metric.

export const bars = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
] as const
export type Point = readonly [number, number, number]

export function rods(L: number) {
  const arm = mechanism({ points: pointsAt([0.94, 0.3, 0.1], L), pins: [0, 4], bars })
  return { L, arm, law: dynamics(arm, { step: 0.01 }) }
}
export type Rods = ReturnType<typeof rods>

/** Start a geodesic of unit speed. Without a velocity to follow, choose one. */
export function launch({ arm, law }: Rods, pose: Float64Array, velocity?: Float64Array) {
  if (velocity) {
    const allowed = arm.at(pose).project(velocity)
    if (arm.inner(allowed, allowed) > 1e-4) return law.launch(pose, allowed, 1)
  }
  const [v, w] = motions(arm, pose)
  return law.launch(
    pose,
    v!.map((x, i) => x + w![i]! / 2),
    1,
  )
}

// The sphere, as coordinates (x, y, z) for drawing. The last rod can turn by an
// angle θ from the axis, up to a largest angle α, and z = θ/α. That leaves three
// rods between the first pin and joint 3, at distance d. In the same way joint 2
// swings by θ′ between ±α′, and y = √(1 − z²) θ′/α′. Then joint 1 has two
// places, which meet where θ′ = ±α′. They are the two signs of x.

/** The angle at the end of a unit rod, when the rest of the chain has length r
 * and reaches across a distance d. */
const swing = (d: number, r: number) =>
  Math.acos(Math.max(-1, Math.min(1, (d * d + 1 - r * r) / (2 * d))))

export function pointsAt([x, y, z]: Point, L: number) {
  const level = Math.sqrt(Math.max(0, 1 - z * z))
  const theta = swing(L, 3) * z
  const joint3 = [L - Math.cos(theta), Math.sin(theta)] as const
  const d = Math.hypot(...joint3)
  const across = Math.atan2(joint3[1], joint3[0])
  const turn = across - swing(d, 2) * (level > 0 ? Math.max(-1, Math.min(1, y / level)) : 0)
  const joint2 = [joint3[0] - Math.cos(turn), joint3[1] - Math.sin(turn)] as const
  const half = Math.hypot(...joint2) / 2
  const out = (Math.sign(x || 1) * Math.sqrt(Math.max(0, 1 - half * half))) / (2 * half)
  const joint1 = [joint2[0] / 2 - out * joint2[1], joint2[1] / 2 + out * joint2[0]]
  return [[0, 0], joint1, joint2, joint3, [L, 0]]
}

export function sphereAt(points: readonly (readonly number[])[], L: number): Point {
  const [, joint1, joint2, joint3] = points as [Pair, Pair, Pair, Pair, Pair]
  const theta = Math.atan2(joint3[1], L - joint3[0])
  const z = clamp(theta / swing(L, 3))
  const d = Math.hypot(...joint3)
  const turn = Math.atan2(joint3[1] - joint2[1], joint3[0] - joint2[0])
  const s = clamp((Math.atan2(joint3[1], joint3[0]) - turn) / swing(d, 2))
  const side = Math.sign(joint2[0] * joint1[1] - joint2[1] * joint1[0])
  const level = Math.sqrt(1 - z * z)
  return [side * level * Math.sqrt(1 - s * s), level * s, z]
}
type Pair = readonly [number, number]
const clamp = (x: number) => Math.max(-1, Math.min(1, x || 0))
