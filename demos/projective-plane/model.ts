// Boy's surface, after World/worlds/topology/boysSurface. The parametrization
// is due to Robert Bryant and Robert Kusner.
import { chart, curve, type Pair } from 'kit/math'
import { complexExpr, parts, type ComplexExpr } from 'kit/math/complex'
import { formula, space, surfaceFromFormula } from 'kit/math/functions'

const polar = space('radius and angle', 2)
const xyz = space('space', 3)
const turn = [0, 2 * Math.PI] as const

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
  const z = complexExpr(r.mul(angle.cos()), r.mul(angle.sin()))
  const [a, b] = parts(
    z
      .pow(6)
      .add(z.pow(3).mul(Math.sqrt(5)))
      .sub(1),
  )
  const length2 = a.square().add(b.square())

  // Multiply everything by |D|², so that only the last step divides. Then w/D
  // becomes w times the conjugate of D, and the zeros of D cause no trouble.
  function overD(w: ComplexExpr) {
    const [x, y] = parts(w)
    return { re: x.mul(a).add(y.mul(b)), im: y.mul(a).sub(x.mul(b)) }
  }
  const g1 = overD(z.sub(z.pow(5))).im.mul(-1.5)
  const g2 = overD(z.add(z.pow(5))).re.mul(-1.5)
  const g3 = overD(z.pow(6).add(1)).im.sub(length2.mul(0.5))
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
  const inside = -Math.max(2 - r, 0) / r
  return [inside * x, inside * y]
}

export function place([x, y]: Pair) {
  const angle = Math.atan2(y, x)
  return surface.evaluate(Math.hypot(x, y), angle < 0 ? angle + 2 * Math.PI : angle)
}
