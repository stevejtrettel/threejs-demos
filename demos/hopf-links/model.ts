import { distance, type Triple } from 'kit/math'
import { hopfCircle } from 'kit/math/lie'

export const tau = 2 * Math.PI
// The clearance calculation in test/kit/hopf.test.mjs uses these same limits.
export const limits = {
  latitudeDegrees: 36,
  count: 36,
  width: 0.091,
  fraction: 0.178,
  segments: 144,
}
export const presets = {
  Pair: { count: 2, ripple: 0 },
  Ring: { count: 20, ripple: 0 },
  Wave: { count: 24, ripple: 0.29 },
}
export type Pattern = keyof typeof presets

export function basePoint(longitude: number, latitude: number): Triple {
  const r = Math.abs(latitude) === Math.PI / 2 ? 0 : Math.cos(latitude)
  return [r * Math.cos(longitude), r * Math.sin(longitude), Math.sin(latitude)]
}

// A turn about the polar axis lifts to an ordinary y rotation of all the
// projected circles. Only the other edits require a new family.
export function family(count: number, latitude: number, ripple: number) {
  // Keep the wave below the Nyquist frequency, even with just a few dots.
  const waves = Math.min(3, Math.floor((count - 1) / 2))
  const points = Array.from({ length: count }, (_, i) => {
    const lon = (tau * i) / count
    const lat = latitude + ripple * Math.sin(waves * lon)
    const base = basePoint(lon, lat)
    return { lon, lat, base, circle: hopfCircle(base) }
  })
  return points.map(p => {
    // The angular distance between two fibers in S³ is half their separation
    // on the unit base sphere. Leave a gap after thickening both fibers.
    let separation = Math.PI
    for (const q of points) {
      if (p === q) continue
      const chord = distance(p.base, q.base)
      separation = Math.min(separation, 2 * Math.asin(Math.min(1, chord / 2)))
    }
    const width = Math.min(limits.width, limits.fraction * separation)
    return { ...p, width, radiusAt: (u: number) => width * p.circle.magnification(u) }
  })
}
export type Fiber = ReturnType<typeof family>[number]
