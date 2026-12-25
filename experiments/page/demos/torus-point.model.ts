// The torus of revolution with ring radius 1 and tube radius r. The angle u goes
// around the axis and v around the tube, with v = 0 on the outermost circle.

import { extend, lift } from '../core/trail.ts'
import type { Point3 } from '../web/marks.ts'

export type Angles = readonly [u: number, v: number]

/** Where the point is and where it has been, all in the square [0, 2π]². */
export type Path = {
  readonly at: Angles
  readonly trail: readonly (Angles | null)[]
}

const turn = 2*Math.PI

export function torus(r: number) {
  if (r >= 1) {
    throw new RangeError(`a tube of radius ${r} meets itself, because the ring has radius 1. Choose r below 1`)
  }

  function point(u: number, v: number): Point3 {
    const fromAxis = 1 + r*Math.cos(v)
    return [fromAxis*Math.cos(u), fromAxis*Math.sin(u), r*Math.sin(v)]
  }

  function curvature(v: number): number {
    return Math.cos(v)/(r*(1 + r*Math.cos(v)))
  }

  /** The angles of the point of the torus nearest to a point of space. */
  function nearest([x, y, z]: Point3): Angles {
    return wrap([Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y) - 1)])
  }

  /** Negative inside the tube. */
  function distance([x, y, z]: Point3): number {
    return Math.hypot(Math.hypot(x, y) - 1, z) - r
  }

  /** Where a ray first meets the torus, or the place it passes closest to. */
  function under(origin: Point3, direction: Point3): Angles {
    let best = origin
    let t = 0
    for (let i = 0; i < 200; i++) {
      const here: Point3 = [
        origin[0] + t*direction[0],
        origin[1] + t*direction[1],
        origin[2] + t*direction[2],
      ]
      const step = distance(here)
      if (step < distance(best)) best = here
      if (step < 1e-6) break
      // The torus is at least this far away, so the ray cannot step over it.
      t += step
    }
    return nearest(best)
  }

  return { point, curvature, under }
}

export function wrap([u, v]: Angles): Angles {
  return [u - turn*Math.floor(u/turn), v - turn*Math.floor(v/turn)]
}

export function start(at: Angles): Path {
  return { at, trail: [at] }
}

/** Puts the point somewhere else, without drawing the way there. */
export function jump(path: Path, to: Angles): Path {
  const at = wrap(to)
  const leavesALine = path.trail.at(-2) != null
  const trail = leavesALine ? path.trail : path.trail.slice(0, -2)
  return { at, trail: lift(trail, at) }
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
    timeU === time ? side(du) : u + time*du,
    timeV === time ? side(dv) : v + time*dv,
  ]
  const returns: Angles = [
    timeU === time ? turn - side(du) : leaves[0],
    timeV === time ? turn - side(dv) : leaves[1],
  ]
  const trail = lift(extend(path.trail, leaves, { gap: 0.05 }), returns)
  return travel({ at: returns, trail }, [(1 - time)*du, (1 - time)*dv])
}

function side(velocity: number): number {
  return velocity > 0 ? turn : 0
}

function timeToSide(angle: number, velocity: number): number {
  return velocity === 0 ? Infinity : (side(velocity) - angle)/velocity
}
