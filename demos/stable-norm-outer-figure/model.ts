import { convexHull, polygonArea, type Vec2 } from '@/math/geometry'
import { generateCurves, modularTorus } from '../_shared/markoff'
import { boundaryDirections, gapSupports, normBallUpperPolygon } from '../_shared/stableNormUpper'

export interface Sample {
  readonly point: Vec2
  /** Length of the slope (p, q). */
  readonly radius: number
}

/** Points ±(p, q)/ℓ on the boundary of the unit ball of the modular torus. */
export const cloud: readonly Sample[] = generateCurves(modularTorus, 70).flatMap(
  ({ slope: { p, q }, length }) => {
    const radius = Math.hypot(p, q)
    return [
      { point: [p / length, q / length], radius },
      { point: [-p / length, -q / length], radius },
    ]
  },
)

export const cloudArea = polygonArea(convexHull(cloud.map(({ point }) => point)))

/** The inner polygon's corners: the samples with slope radius at most R. */
export function contactPoints(R: number): Vec2[] {
  return cloud.filter(({ radius }) => radius <= R).map(({ point }) => point)
}

/** The outer polygon whose sides are both one-sided support lines at each contact point. */
export function extremalPolygon(R: number): Vec2[] {
  return normBallUpperPolygon(modularTorus, R)
}

/** The outer polygon with one support line at each contact point, the mean of the two extremal ones. */
export function middlePolygon(R: number): Vec2[] {
  const directions = boundaryDirections(modularTorus, R)
  const n = directions.length
  const gaps = directions.map((u, i) => gapSupports(u, directions[(i + 1) % n]!))
  const supports = gaps.map((gap, i): Vec2 => {
    const before = gaps[(i + n - 1) % n]
    if (!gap || !before) throw new RangeError('This torus has no support line in one direction')
    return [(gap.atU[0] + before.atV[0]) / 2, (gap.atU[1] + before.atV[1]) / 2]
  })
  return polar(convexHull(supports))
}

/** The polygon {v : ⟨v, w⟩ ≤ 1 for each corner w}. Its corners solve ⟨v, a⟩ = ⟨v, b⟩ = 1 for neighbors a, b. */
function polar(corners: readonly Vec2[]): Vec2[] {
  return corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    const determinant = a[0] * b[1] - b[0] * a[1]
    return [(b[1] - a[1]) / determinant, (a[0] - b[0]) / determinant]
  })
}
