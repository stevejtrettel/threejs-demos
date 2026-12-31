// The surface, colored by the sign of its curvature, with circles and rays from the origin and the
// inside of the triangle.
import * as T from 'three-study/webgpu'
import {
  color,
  float,
  fwidth,
  materialColor,
  mix,
  positionLocal,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three-study/tsl'
import { surface, type Triple } from 'kit/math'
import type { Plane } from 'kit/math/spaces'
import { material, palette } from 'kit/page'
import { gridInk } from 'kit/three'
import { MOST, standing, turning, type Corners } from './model'

export const RING = 0.4
export const RAYS = 12

export function sheetOf(X: Plane) {
  const { reach, to, partials } = standing(X)
  return {
    ...surface([0, reach], [0, 2 * Math.PI], (r, angle) =>
      to(X.point([r * Math.cos(angle), r * Math.sin(angle)])),
    ),
    partials,
  }
}

/** How strongly the curvature is colored, from −1 to 1. */
export const tint = (K: number) => Math.sign(K) * Math.sqrt(Math.abs(K) / MOST)

export function paintSurface() {
  const strength = uniform(0)
  const rings = uniform(1)
  const root = uniform(0)
  const shift = uniform(0)
  const walls = [0, 1, 2].map(() => uniform(new T.Vector3()))

  // Inside is the positive side of three lines. In these coordinates a line is a linear equation.
  const { x, y, z } = positionLocal
  const point = vec3(z.sub(shift).mul(root).add(1), x, y)
  const inside = walls
    .map(wall => point.dot(wall))
    .map(side => smoothstep(0, fwidth(side), side))
    .reduce((all, side) => all.mul(side), float(1))

  const signed = strength.greaterThan(0).select(color(palette.plus), color(palette.minus))
  const ground = mix(materialColor, signed, strength.abs().mul(0.6))
  const filled = mix(ground, color(palette.accent), inside.mul(0.55))
  const lines = gridInk(uv().mul(vec2(rings, RAYS)))
  const painted = material('surface')
  painted.colorNode = mix(filled, color(palette.ink), lines.mul(0.4))

  return {
    material: painted,
    show(X: Plane, corners: Corners) {
      const stand = standing(X)
      strength.value = tint(X.curvature)
      rings.value = stand.reach / RING
      root.value = Math.sqrt(Math.abs(X.curvature))
      shift.value = stand.shift
      const way = turning(corners)
      corners.forEach((p, i) => {
        const wall: Triple = X.line(p, corners[(i + 1) % 3]!)
        walls[i]!.value.set(...wall).multiplyScalar(way)
      })
    },
  }
}
