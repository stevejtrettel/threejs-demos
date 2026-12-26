import { surface } from 'kit/math'

export const ends = [-2, 2] as const
export const knots = [-2, -1, 0, 1, 2]
export const profiles = {
  Cylinder: [1, 1, 1, 1, 1],
  Vase: [0.7, 1.4, 1.1, 0.5, 0.9],
}
export type Name = keyof typeof profiles

/** A profile r(z) with its first two derivatives. */
export interface Profile {
  r(z: number): number
  slope(z: number): number
  bend(z: number): number
}

/** The natural cubic spline through the five radii. The knots are one apart. */
export function spline(radii: readonly number[]): Profile {
  const bends = naturalBends(radii)
  const piece = (z: number) => {
    const i = Math.min(Math.max(Math.floor(z - knots[0]!), 0), knots.length - 2)
    const t = z - knots[i]!
    return { t, s: 1 - t, a: radii[i], b: radii[i + 1], A: bends[i], B: bends[i + 1] }
  }
  return {
    r(z) {
      const { t, s, a, b, A, B } = piece(z)
      return s * a! + t * b! + ((s ** 3 - s) * A! + (t ** 3 - t) * B!) / 6
    },
    slope(z) {
      const { t, s, a, b, A, B } = piece(z)
      return b! - a! + ((1 - 3 * s * s) * A! + (3 * t * t - 1) * B!) / 6
    },
    bend(z) {
      const { t, s, A, B } = piece(z)
      return s * A! + t * B!
    },
  }
}

/** Second derivatives M at the knots: M[i-1] + 4 M[i] + M[i+1] = 6 (second difference), zero at the ends. */
function naturalBends(radii: readonly number[]): number[] {
  const last = radii.length - 1
  const ratio = [0]
  const partial = [0]
  for (let i = 1; i < last; i++) {
    const pivot = 4 - ratio[i - 1]!
    const difference = radii[i - 1]! - 2 * radii[i]! + radii[i + 1]!
    ratio.push(1 / pivot)
    partial.push((6 * difference - partial[i - 1]!) / pivot)
  }
  const bends = radii.map(() => 0)
  for (let i = last - 1; i > 0; i--) bends[i] = partial[i]! - ratio[i]! * bends[i + 1]!
  return bends
}

/** The least radius and its height. On each piece r′ is quadratic, so its zeros are known. */
export function narrowest(profile: Profile): { z: number; r: number } {
  const candidates = [...knots]
  for (const z of knots.slice(0, -1)) {
    const c = profile.slope(z)
    const b = profile.bend(z)
    const a = (profile.bend(z + 1) - b) / 2
    const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(b * b - 4 * a * c)) / 2
    for (const t of [q / a, c / q]) if (t > 0 && t < 1) candidates.push(z + t)
  }
  const z = candidates.reduce((best, z) => (profile.r(z) < profile.r(best) ? z : best))
  return { z, r: profile.r(z) }
}

/** π ∫ r² dz. Four Gauss points are exact on each piece, where r² has degree six. */
export function volume({ r }: Profile): number {
  const gauss = [
    [0.3399810435848563, 0.6521451548625461],
    [0.8611363115940526, 0.3478548451374538],
  ]
  let sum = 0
  for (const z of knots.slice(0, -1)) {
    for (const [x, weight] of gauss) {
      sum += (weight! / 2) * (r(z + (1 - x!) / 2) ** 2 + r(z + (1 + x!) / 2) ** 2)
    }
  }
  return Math.PI * sum
}

/** Gaussian curvature −r″ / (r (1 + r′²)²). */
export function curvature({ r, slope, bend }: Profile, z: number): number {
  return -bend(z) / (r(z) * (1 + slope(z) ** 2) ** 2)
}

/** The profile turned about the z axis, with its tangent vectors. */
export function revolve({ r, slope }: Profile) {
  return {
    ...surface([0, 2 * Math.PI], ends, (angle, z) => [
      r(z) * Math.cos(angle),
      r(z) * Math.sin(angle),
      z,
    ]),
    partials: (angle: number, z: number) =>
      ({
        u: [-r(z) * Math.sin(angle), r(z) * Math.cos(angle), 0],
        v: [slope(z) * Math.cos(angle), slope(z) * Math.sin(angle), 1],
      }) as const,
  }
}

export interface Level {
  z: number
  direction: 1 | -1
}

/** Moves up and down between the ends. */
export function travel({ z, direction }: Level, distance: number): Level {
  const next = z + direction * distance
  if (next > ends[1]) return { z: 2 * ends[1] - next, direction: -1 }
  if (next < ends[0]) return { z: 2 * ends[0] - next, direction: 1 }
  return { z: next, direction }
}
