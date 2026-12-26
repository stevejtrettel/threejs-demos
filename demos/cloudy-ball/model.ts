// Light wandering in a cloudy ball, after
// World/worlds/raytrace/onebounce-sss-multiple.
import type { Triple } from 'kit/math'
import { absorb, ball, box, clear, ray, seeded, trace } from 'kit/math/rays'

export const COUNT = 50
export const center: Triple = [0, -0.5, 0]
export const radius = 2
const room = { shape: box([-5, -5, -5], [5, 5, 5]), surface: absorb }

const incoming = ray([4.7, 0.5, 0], [-1, -0.1, 0])

/** COUNT random walks of the same ray. A path is the start, the point of entry,
 * each scattering, the point of exit, and a point on a wall. */
export function walks(meanFreePath: number, forward: number, seed: number) {
  const cloud = { shape: ball(center, radius), surface: clear, medium: { meanFreePath, forward } }
  return Array.from(
    { length: COUNT },
    (_, k) =>
      trace([room, cloud], incoming, { bounces: 100_000, random: seeded(COUNT * seed + k) }).points,
  )
}

export function summary(paths: readonly (readonly Triple[])[]) {
  const scatterings = paths.reduce((sum, path) => sum + path.length - 4, 0) / paths.length
  const fromCenter = (p: Triple) => p.map((x, i) => x - center[i]!)
  const entry = fromCenter(paths[0]![1]!)
  const returned = paths.filter(path => {
    const exit = fromCenter(path.at(-2)!)
    return exit.reduce((sum, x, i) => sum + x * entry[i]!, 0) > 0
  })
  return { scatterings, returned: returned.length / paths.length }
}
