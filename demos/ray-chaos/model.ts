// Two rays among mirrors, after World/worlds/raytrace/single-pixel-two-paths.
import type { Triple } from 'kit/math'
import { SO3 } from 'kit/math/lie'
import { absorb, ball, box, mirror, ray, trace, type Body } from 'kit/math/rays'

export interface Ball {
  center: Triple
  radius: number
  color: string
}

export const mirrors: readonly Ball[] = [
  { center: [-1, -4, 3], radius: 1, color: '#95b888' },
  { center: [3, -3.5, 0], radius: 1.5, color: '#d18324' },
  { center: [-2, -3, -2], radius: 2, color: '#eb4034' },
]
export const lamps: readonly Triple[] = [
  [0, 4, 2],
  [2, 4, 0],
  [-2, 4, 0],
]
export const lampRadius = 0.5

const scene: Body[] = [
  { shape: box([-5, -5, -5], [5, 5, 5]), surface: mirror() },
  ...mirrors.map(({ center, radius }) => ({ shape: ball(center, radius), surface: mirror() })),
  ...lamps.map(center => ({ shape: ball(center, lampRadius), surface: absorb })),
]

const degrees = Math.PI / 180
const start: Triple = [0, 0, 4.8]
const forward: Triple = [-0.03, -0.1, -0.4]

/** Two paths from one point. Angles are in degrees: aim turns both rays to the
 * side, and apart raises the second one. */
export function twoPaths(aim: number, apart: number) {
  return [0, apart].map(angle => {
    const raised = SO3.act(SO3.exp([1, 0, 0], angle * degrees), forward)
    const direction = SO3.act(SO3.exp([0, -1, 0], aim * degrees), raised)
    return trace(scene, ray(start, direction), { bounces: 500 })
  })
}

/** How far apart the two paths land each time, while both go on. */
export function separations([one, two]: readonly (readonly Triple[])[]) {
  const count = Math.min(one!.length, two!.length)
  return Array.from({ length: count }, (_, i) => {
    const p = one![i]!
    const q = two![i]!
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
  })
}
