import type { Triple } from '../domain.ts'
import { SO3 } from './so3.ts'
import { add, cross, dot, scale } from '../points.ts'
import { polar, sinc } from './triple.ts'

/** The rigid motion p ↦ rotation · p + translation. */
export interface SE3 {
  readonly rotation: SO3
  readonly translation: Triple
}

/** The velocity field p ↦ ω × p + v. */
export interface Twist {
  readonly omega: Triple
  readonly v: Triple
}

function act(g: SE3, p: Triple): Triple {
  return add(SO3.act(g.rotation, p), g.translation)
}

function mul(g: SE3, h: SE3): SE3 {
  return { rotation: SO3.mul(g.rotation, h.rotation), translation: act(g, h.translation) }
}

function inverse(g: SE3): SE3 {
  const rotation = SO3.inverse(g.rotation)
  return { rotation, translation: scale(-1, SO3.act(rotation, g.translation)) }
}

// Integrating the velocity along exp(tX) multiplies v by the average of the
// rotations by 0 to θ about n. That fixes the part of v along n. On the plane
// across n it is a turn by the half angle h = θ/2 and a scaling by sin(h)/h.

function exp({ omega, v }: Twist, t = 1): SE3 {
  const { length: angle, direction: n } = polar(scale(t, omega))
  const h = angle / 2
  const along = scale(dot(n, v), n)
  const across = add(v, scale(-1, along))
  const turned = add(scale(Math.cos(h), across), scale(Math.sin(h), cross(n, v)))
  return {
    rotation: SO3.exp(omega, t),
    translation: scale(t, add(along, scale(sinc(h), turned))),
  }
}

/** The screw motion turning by at most π. Like SO3.log it jumps at the half turns. */
function log(g: SE3): Twist {
  const omega = SO3.log(g.rotation)
  const { length: angle, direction: n } = polar(omega)
  const h = angle / 2
  const along = scale(dot(n, g.translation), n)
  const across = add(g.translation, scale(-1, along))
  const unturned = add(scale(Math.cos(h), across), scale(-Math.sin(h), cross(n, g.translation)))
  return { omega, v: add(along, scale(1 / sinc(h), unturned)) }
}

/** The same motion seen from the frame moved by g. */
function Ad(g: SE3, { omega, v }: Twist): Twist {
  const turned = SO3.act(g.rotation, omega)
  return { omega: turned, v: add(SO3.act(g.rotation, v), cross(g.translation, turned)) }
}

const identity: SE3 = { rotation: SO3.identity, translation: [0, 0, 0] }

/** Rigid motions of space. */
export const SE3 = { identity, mul, inverse, exp, log, Ad, act }

/** The 4×4 matrix of a rigid motion down its columns, the order three.js and
 * WebGPU store. In three.js, object.matrix.fromArray(matrix4(R, p)). */
export function matrix4([p, q, r]: SO3, [x, y, z]: Triple = [0, 0, 0]): number[] {
  return [p[0], q[0], r[0], 0, p[1], q[1], r[1], 0, p[2], q[2], r[2], 0, x, y, z, 1]
}
