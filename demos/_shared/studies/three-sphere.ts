// Turn the unit 3-sphere and project it to space, as formulas.
import type { Expr } from 'kit/math/functions'

export type Point4 = readonly [Expr, Expr, Expr, Expr]

function rotate(a: Expr, b: Expr, angle: number) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [a.mul(c).add(b.mul(s)), b.mul(c).sub(a.mul(s))] as const
}

/** World's rotation of R⁴. Three turns, each through one angle in two
 * perpendicular planes: xw and yz, then xz and yw, then xy and zw. */
export function turn([x, y, z, w]: Point4, first: number, second: number, third: number): Point4 {
  const [x1, w1] = rotate(x, w, first)
  const [y1, z1] = rotate(y, z, first)
  const [x2, z2] = rotate(x1, z1, second)
  const [y2, w2] = rotate(y1, w1, second)
  const [x3, y3] = rotate(x2, y2, third)
  const [z3, w3] = rotate(z2, w2, third)
  return [x3, y3, z3, w3]
}

/** Stereographic projection of (pole, p) from the point where pole = -1, which
 * goes to infinity. Points that land farther than reach are left out: since
 * 1 + pole = 2/(1 + |image|²), they are where the square root below fails. */
export function project(pole: Expr, p: readonly [Expr, Expr, Expr], reach: number) {
  const least = 2 / (1 + reach * reach)
  const above = pole.add(1).sub(least).sqrt()
  const height = above.square().add(least)
  return [p[0].div(height), p[1].div(height), p[2].div(height)] as const
}
