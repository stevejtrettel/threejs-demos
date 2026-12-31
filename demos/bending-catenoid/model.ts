// The surfaces between a catenoid and a helicoid. With C the catenoid and H the helicoid,
//
//   X = cos θ C + sin θ H,   C_u = −H_v,   C_v = H_u,
//
// so that a change of θ turns the two tangents in their plane. Lengths, angles, the curvature and
// the normal all stay as they were.
import { distance, surface, type Pair, type Triple } from 'kit/math'

const { PI, cos, sin, cosh, sinh, tanh } = Math

/** The sheet is cut along a meridian, where u is −π and π. */
export const CUT = PI
export const WIDTH = 1.5

/** The axis lies along the first direction, across the window. */
const lying = ([x, y, z]: Triple): Triple => [z, x, y]

export function family(angle: number) {
  const [a, b] = [cos(angle), sin(angle)]
  return {
    ...surface([-CUT, CUT], [-WIDTH, WIDTH], (u, v) =>
      lying([
        a * cosh(v) * cos(u) + b * sinh(v) * sin(u),
        a * cosh(v) * sin(u) - b * sinh(v) * cos(u),
        a * v + b * u,
      ]),
    ),
    partials(u: number, v: number) {
      const catenoid: Triple = [-cosh(v) * sin(u), cosh(v) * cos(u), 0]
      const helicoid: Triple = [sinh(v) * cos(u), sinh(v) * sin(u), 1]
      const mix = (s: number, t: number) =>
        lying(catenoid.map((x, i) => s * x + t * helicoid[i]!) as unknown as Triple)
      return { u: mix(a, b), v: mix(-b, a) }
    },
  }
}
export type Sheet = ReturnType<typeof family>

/** The unit normal. The angle does not matter. */
export const normal = ([u, v]: Pair): Triple =>
  lying([cos(u) / cosh(v), sin(u) / cosh(v), -tanh(v)])

/** The Gaussian curvature, which does not depend on the angle either. */
export const curvature = (v: number) => -1 / cosh(v) ** 4

/** The length of the waist, measured on the sheet as it is now. */
export function waistLength(X: Sheet) {
  const pieces = 4000
  let sum = 0
  for (let i = 0; i < pieces; i++) {
    const at = (k: number) => X.evaluate(-CUT + (2 * CUT * k) / pieces, 0)
    sum += distance(at(i), at(i + 1))
  }
  return sum
}

/** How far apart the two ends of the waist are. */
export const gap = (X: Sheet) => distance(X.evaluate(-CUT, 0), X.evaluate(CUT, 0))

export const shapes = {
  Catenoid: 0,
  Helicoid: 90,
  'Inside out': 180,
  'Left-handed': 270,
} as const

/** A shape to stop at, in degrees, and the way there: 1 is forward and −1 is back. */
export interface Goal {
  readonly at: number
  readonly way: 1 | -1
}

const around = (degrees: number) => ((degrees % 360) + 360) % 360

/** The short way from one angle to another. */
export const toward = (from: number, at: number): Goal => ({
  at,
  way: around(at - from) <= 180 ? 1 : -1,
})

/** Go on around the family, slowly near the four shapes with names, and no farther than the goal.
 * From the goal itself it goes all the way around. */
export function onward(degrees: number, dt: number, goal: Goal | null) {
  const way = goal?.way ?? 1
  const step = dt * (5 + 32 * sin((2 * PI * degrees) / 180) ** 2)
  const left = goal ? around(way * (goal.at - degrees)) : 0
  return left > 0 && left <= step ? goal!.at : around(degrees + way * step)
}
