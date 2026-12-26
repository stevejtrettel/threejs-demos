// The torus of revolution with ring radius 1 and tube radius r. The angle u goes
// around the axis and v around the tube, with v = 0 on the outermost circle.

import { extend, lift, type Trail } from '../_shared/page/core/trail.ts'
import type { Point3 } from '../_shared/page/web/marks.ts'

export type Angles = readonly [u: number, v: number]

/** Where the point is and where it has been, all in the square [0, 2π]². */
export type Path = {
  readonly at: Angles
  readonly trail: Trail<Angles>
}

const turn = 2 * Math.PI

export function torus(r: number) {
  if (r >= 1) {
    throw new RangeError(
      `a tube of radius ${r} meets itself, because the ring has radius 1. Choose r below 1`,
    )
  }

  function point(u: number, v: number): Point3 {
    const fromAxis = 1 + r * Math.cos(v)
    return [fromAxis * Math.cos(u), fromAxis * Math.sin(u), r * Math.sin(v)]
  }

  function curvature(v: number): number {
    return Math.cos(v) / (r * (1 + r * Math.cos(v)))
  }

  return { point, curvature }
}

export function wrap([u, v]: Angles): Angles {
  return [u - turn * Math.floor(u / turn), v - turn * Math.floor(v / turn)]
}

export function start(at: Angles): Path {
  return { at, trail: [at] }
}

/** Puts the point somewhere else, without drawing the way there. */
export function jump(path: Path, to: Angles): Path {
  const at = wrap(to)
  return { at, trail: lift(path.trail, at) }
}

/** Moves the point along a straight line, which leaves the square on one side and returns on the other. */
export function travel(path: Path, [du, dv]: Angles): Path {
  const [u, v] = path.at
  const timeU = timeToSide(u, du)
  const timeV = timeToSide(v, dv)
  const time = Math.min(timeU, timeV)
  if (time > 1) {
    const at: Angles = [u + du, v + dv]
    return { at, trail: extend(path.trail, at, { gap: 0.05 }) }
  }

  const leaves: Angles = [
    timeU === time ? side(du) : u + time * du,
    timeV === time ? side(dv) : v + time * dv,
  ]
  const returns: Angles = [
    timeU === time ? turn - side(du) : leaves[0],
    timeV === time ? turn - side(dv) : leaves[1],
  ]
  const trail = lift(extend(path.trail, leaves, { gap: 0.05 }), returns)
  return travel({ at: returns, trail }, [(1 - time) * du, (1 - time) * dv])
}

function side(velocity: number): number {
  return velocity > 0 ? turn : 0
}

function timeToSide(angle: number, velocity: number): number {
  return velocity === 0 ? Infinity : (side(velocity) - angle) / velocity
}
