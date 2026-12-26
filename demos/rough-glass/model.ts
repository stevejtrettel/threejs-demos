// One ray at a glass ball, many times over, after
// World/worlds/raytrace/onebounce-glass-multiple.
import type { Triple } from 'kit/math'
import { absorb, ball, box, firstHit, fresnel, glass, ray, seeded, trace } from 'kit/math/rays'

export const COUNT = 200
export const center: Triple = [1, -0.5, 0]
export const radius = 1.6

const start: Triple = [4.7, 0, 0]
const shape = ball(center, radius)
const room = { shape: box([-5, -5, -5], [5, 5, 5]), surface: absorb }

/** COUNT random outcomes for one ray, which crosses the room from right to
 * left and climbs by aim per unit. Outcome k always uses the same random
 * numbers, so the paths move smoothly as the settings change. */
export function outcomes(aim: number, index: number, roughness: number) {
  const incoming = ray(start, [-1, aim, 0])
  const scene = [room, { shape, surface: glass(index, roughness) }]
  const paths = Array.from(
    { length: COUNT },
    (_, k) => trace(scene, incoming, { bounces: 100, random: seeded(k) }).points,
  )
  // Smooth glass would reflect this share.
  const hit = firstHit([{ shape }], incoming)
  const share = hit ? fresnel(incoming.direction, hit.normal, 1, index) : 0
  return { paths, share }
}

/** Light reflected at the front goes straight on to a wall. */
export function reflectedAtFront(path: readonly Triple[]) {
  return path.length === 3
}
