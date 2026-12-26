/** A ball rolls on the unit sphere without slipping, and without spinning about the normal.
 *
 * With n the unit normal at the contact and r the radius of the ball, its center is (1 + r) n. Not
 * slipping means that its angular velocity is ω = k n × n′, with k = (1 + r)/r. */
import { SO3, SU2 } from 'kit/math/lie'
import { extend, type Trail } from '../_shared/page/core/trail.ts'

export type Point3 = readonly [number, number, number]

export interface Trip {
  /** Where the ball touches the sphere. */
  readonly contact: Point3
  /** The rotation from its first position. */
  readonly turn: SU2
  /** Where it set out. */
  readonly home: Point3
  /** The contacts since then. The path decides the rotation, so it is part of the answer. */
  readonly path: Trail<Point3>
}

const GAP = 0.02

export function setOut(contact: Point3): Trip {
  return { contact, turn: SU2.identity, home: contact, path: [contact] }
}

/** Roll along the shortest great circle to another contact. The axis of ω stays fixed, so this is
 * exact: the ball turns k times as far as the contact. */
export function rollTo(trip: Trip, to: Point3, radius: number): Trip {
  const { contact, turn, path } = trip
  const axis = cross(contact, to)
  const sine = Math.hypot(...axis)
  if (sine < 1e-12) return trip
  const angle = Math.atan2(sine, dot(contact, to))
  const direction = scaled(axis, 1 / sine)
  return {
    ...trip,
    contact: to,
    turn: SU2.mul(SU2.exp(direction, (angle * (1 + radius)) / radius), turn),
    path: extend(path, to, {
      gap: GAP,
      along: t => SU2.act(SU2.exp(direction, t * angle), contact),
    }),
  }
}

/** Roll along the circle of latitude through some longitude φ. In axes that turn with the contact,
 * ω is constant, so this is exact too. */
export function rollAround(trip: Trip, longitude: number, radius: number): Trip {
  const { contact, turn, path } = trip
  const [x, y, z] = contact
  const k = (1 + radius) / radius
  const omega: Point3 = [-k * z * x, -k * z * y, k * (x * x + y * y)] // k n × (e₃ × n), for dφ/dt = 1
  const about = (angle: number) => SU2.exp([0, 0, 1], angle)
  const seenTurning = SU2.exp([omega[0], omega[1], omega[2] - 1], longitude)
  const to = unit(SU2.act(about(longitude), contact))
  return {
    ...trip,
    contact: to,
    turn: SU2.mul(about(longitude), SU2.mul(seenTurning, turn)),
    path: extend(path, to, { gap: GAP, along: t => SU2.act(about(t * longitude), contact) }),
  }
}

/** The angle in [0, π] between where the ball is turned now and where it began. */
export const turned = ({ turn }: Trip) => Math.hypot(...SO3.log(SU2.toSO3(turn)))

/** Distance along the sphere. */
export const distance = (a: Point3, b: Point3) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b))

export const scaled = (a: Point3, s: number): Point3 => [s * a[0], s * a[1], s * a[2]]
export const unit = (a: Point3): Point3 => scaled(a, 1 / Math.hypot(...a))
const dot = (a: Point3, b: Point3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Point3, b: Point3): Point3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
