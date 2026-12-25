// Boy's surface, after World/worlds/topology/boysSurface. The parametrization
// is due to Robert Bryant and Robert Kusner.
import { chart, curve, type Pair } from 'kit/math'
import { formula, space, surfaceFromFormula, type Expr } from 'kit/math/functions'

const polar = space('radius and angle', 2)
const xyz = space('space', 3)
const turn = [0, 2*Math.PI] as const

type Complex = readonly [Expr, Expr]
const plus = ([a, b]: Complex, [c, d]: Complex): Complex => [a.add(c), b.add(d)]
const times = ([a, b]: Complex, k: number): Complex => [a.mul(k), b.mul(k)]

/**
 * The projective plane is the disk |z| ≤ 1 with z and -z joined when |z| = 1.
 * With D = z⁶ + √5 z³ - 1, put
 *
 *   g₁ = -3/2 Im z(1 - z⁴)/D,   g₂ = -3/2 Re z(1 + z⁴)/D,
 *   g₃ = Im (1 + z⁶)/D - 1/2,
 *
 * and invert: X = g/|g|². The three zeros of D in the disk all go to X = 0,
 * the triple point. The surface is turned to stand on its axis of symmetry.
 */
const boy = formula(polar, xyz, (r, angle) => {
  const power = (n: number): Complex => {
    let size = r
    for (let k = 1; k < n; k++) size = size.mul(r)
    return [size.mul(angle.mul(n).cos()), size.mul(angle.mul(n).sin())]
  }
  const one: Complex = [r.constant(1), r.constant(0)]
  const [z, z3, z5, z6] = [power(1), power(3), power(5), power(6)]
  const [a, b] = plus(plus(z6, times(z3, Math.sqrt(5))), times(one, -1))
  const length2 = a.square().add(b.square())

  // Multiply everything by |D|², so that only the last step divides.
  const real = ([x, y]: Complex) => x.mul(a).add(y.mul(b))
  const imaginary = ([x, y]: Complex) => y.mul(a).sub(x.mul(b))
  const g1 = imaginary(plus(z, times(z5, -1))).mul(-1.5)
  const g2 = real(plus(z, z5)).mul(-1.5)
  const g3 = imaginary(plus(one, z6)).sub(length2.mul(0.5))
  const scale = length2.div(g1.square().add(g2.square()).add(g3.square()))
  return [g1.mul(scale), g3.mul(scale).mul(-1), g2.mul(scale)]
})

export const surface = surfaceFromFormula(chart([0, 1], turn), boy)

/** The part with |z| ≤ cut, which is a disk. */
export function disk(cut: number) {
  return surfaceFromFormula(chart([0, cut], turn), boy)
}

/** The part with |z| ≥ cut. It looks like a ring, but its outer edge is joined
 * to itself half a turn away, which makes it a Möbius strip. */
export function strip(cut: number) {
  return surfaceFromFormula(chart([cut, 1], turn), boy)
}

/** The edge that the two parts share. */
export function rim(cut: number) {
  return curve(turn, angle => {
    const { x, y, z } = surface.evaluate(cut, angle)
    return [x, y, z]
  })
}

/** Where a point of the plane is in the disk. Going out through the edge
 * brings you in at the opposite point. */
export function enter([x, y]: Pair): Pair {
  const r = Math.hypot(x, y)
  if (r <= 1) return [x, y]
  const inside = -Math.max(2 - r, 0)/r
  return [inside*x, inside*y]
}

export function place([x, y]: Pair) {
  const angle = Math.atan2(y, x)
  return surface.evaluate(Math.hypot(x, y), angle < 0 ? angle + 2*Math.PI : angle)
}
