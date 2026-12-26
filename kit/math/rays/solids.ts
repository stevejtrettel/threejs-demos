import type { Triple } from '../domain.ts'
import { add, dot, scale } from '../lie/triple.ts'
import { checkUnit, unit, type Ray } from './ray.ts'

export interface Meeting {
  readonly distance: number
  /** The unit normal pointing out of the solid. */
  readonly normal: Triple
  /** Whether the ray is on its way into the solid. */
  readonly entering: boolean
}

/** A solid, seen by its boundary. */
export interface Shape {
  /** Whether a ray sets out inside. If it starts on the surface, up to rounding,
   * this asks which way it heads. */
  startsInside(ray: Ray): boolean
  /** The first place a ray crosses the surface. A ray that only touches it does
   * not cross.
   *
   * Rounding can leave a point of the surface slightly on either side. To go on
   * from such a point, say which side the ray is on. The surface then stays in
   * front of the ray or behind it, and no step off the surface is needed. */
  meet(ray: Ray, inside?: boolean): Meeting | undefined
}

export interface Solid extends Shape {
  /** Distance to the surface, negative inside. */
  distance(p: Triple): number
}

const subtract = (p: Triple, q: Triple): Triple => add(p, scale(-1, q))

/** Points this close to a surface, relative to the coordinates in play, are on it. */
const touching = 1e-12

function sideOf(distance: number, size: number, outward: number) {
  return Math.abs(distance) <= touching * size ? outward < 0 : distance < 0
}

export function ball(center: Triple, radius: number): Solid {
  if (!(radius > 0 && Number.isFinite(radius)) || !center.every(Number.isFinite)) {
    throw new RangeError('A ball needs a finite center and a positive radius')
  }
  const distance = (p: Triple) => Math.hypot(...subtract(p, center)) - radius

  function startsInside({ point, direction }: Ray) {
    const size = Math.hypot(...point) + Math.hypot(...center) + radius
    return sideOf(distance(point), size, dot(subtract(point, center), direction))
  }

  function meet(ray: Ray, inside = startsInside(ray)): Meeting | undefined {
    checkUnit(ray.direction)
    const from = subtract(ray.point, center)
    // The line passes closest to the center at t = -along, and crosses the
    // sphere half a chord before and after that.
    const along = dot(from, ray.direction)
    const closest = Math.hypot(...subtract(from, scale(along, ray.direction)))
    let halfChord = Math.sqrt(Math.max(0, (radius - closest) * (radius + closest)))
    // A point inside is on the chord. Rounding can lose this when the ray skims
    // the sphere, and the light would then slip out.
    if (inside) halfChord = Math.max(halfChord, Math.abs(along))
    if (!inside && (along >= 0 || halfChord === 0)) return undefined
    const t = Math.max(0, inside ? -along + halfChord : -along - halfChord)
    return { distance: t, normal: unit(add(from, scale(t, ray.direction))), entering: !inside }
  }
  return { distance, startsInside, meet }
}

/** Everything behind a plane. The normal points to the open side. */
export function wall(point: Triple, normal: Triple): Solid {
  if (!point.every(Number.isFinite)) throw new RangeError('A wall needs a finite point')
  const n = unit(normal)
  const distance = (p: Triple) => dot(subtract(p, point), n)

  function startsInside(ray: Ray) {
    const size = Math.hypot(...ray.point) + Math.hypot(...point)
    return sideOf(distance(ray.point), size, dot(n, ray.direction))
  }

  function meet(ray: Ray, inside = startsInside(ray)): Meeting | undefined {
    checkUnit(ray.direction)
    const side = inside ? -1 : 1
    const approach = -side * dot(n, ray.direction)
    if (approach <= 0) return undefined
    const t = Math.max(0, side * distance(ray.point)) / approach
    return { distance: t, normal: n, entering: !inside }
  }
  return { distance, startsInside, meet }
}

/** The box between two opposite corners, with sides along the axes. From inside
 * it is a room. */
export function box(low: Triple, high: Triple): Solid {
  if (![0, 1, 2].every(i => Number.isFinite(high[i]! - low[i]!) && low[i]! < high[i]!)) {
    throw new RangeError('A box needs finite corners with low < high in each coordinate')
  }

  function distance(p: Triple) {
    const beyond = p.map((x, i) => Math.max(low[i]! - x, x - high[i]!))
    const outside = Math.hypot(...beyond.map(x => Math.max(0, x)))
    return outside + Math.min(0, Math.max(...beyond))
  }

  /** Where the line enters and leaves the box. It is between the two faces of
   * every pair after the last entry and before the first exit. */
  function crossings({ point, direction }: Ray): { enter: Meeting; leave: Meeting } | undefined {
    let enter: Meeting | undefined
    let leave: Meeting | undefined
    for (const i of [0, 1, 2] as const) {
      const speed = direction[i]
      if (speed === 0) {
        if (point[i] < low[i] || point[i] > high[i]) return undefined
        continue
      }
      const [near, far] = speed > 0 ? [low[i], high[i]] : [high[i], low[i]]
      const first = (near - point[i]) / speed
      const last = (far - point[i]) / speed
      const ahead = Math.sign(speed)
      if (!enter || first > enter.distance)
        enter = { distance: first, normal: axis(i, -ahead), entering: true }
      if (!leave || last < leave.distance)
        leave = { distance: last, normal: axis(i, ahead), entering: false }
    }
    return enter && leave && { enter, leave }
  }

  /** The way out for a ray inside. Rounding may have put its point just outside. */
  function wayOut({ point, direction }: Ray): Meeting {
    const clamp = (i: 0 | 1 | 2) => Math.min(high[i], Math.max(low[i], point[i]))
    return crossings({ point: [clamp(0), clamp(1), clamp(2)], direction })!.leave
  }

  function startsInside(ray: Ray) {
    const size = Math.hypot(...ray.point) + Math.hypot(...low) + Math.hypot(...high)
    const near = touching * size
    // From a point of the surface, a ray heads inside if it has room ahead.
    return Math.abs(distance(ray.point)) <= near
      ? wayOut(ray).distance > near
      : distance(ray.point) < 0
  }

  function meet(ray: Ray, inside = startsInside(ray)): Meeting | undefined {
    checkUnit(ray.direction)
    if (inside) return wayOut(ray)
    const { point, direction } = ray
    const alongFace = direction.some(
      (speed, i) => speed === 0 && (point[i] === low[i] || point[i] === high[i]),
    )
    const found = crossings(ray)
    if (!found || alongFace) return undefined
    const { enter, leave } = found
    if (leave.distance <= Math.max(0, enter.distance)) return undefined
    // Rounding can put an outside point just within the box. It belongs to the
    // nearer face, so if that is the way out, the box is behind.
    const depth = ({ distance, normal }: Meeting) => Math.abs(distance * dot(normal, direction))
    if (enter.distance < 0 && depth(enter) >= depth(leave)) return undefined
    return { ...enter, distance: Math.max(0, enter.distance) }
  }
  return { distance, startsInside, meet }
}

function axis(i: 0 | 1 | 2, sign: number): Triple {
  return [i === 0 ? sign : 0, i === 1 ? sign : 0, i === 2 ? sign : 0]
}
