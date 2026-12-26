import { chart, surface, type Pair, type Triple } from 'kit/math'
import { markedTorus, normBall, tracesAbove } from 'kit/subjects/stable-norm'

export const radius = 3
export const cutoff = 6
export const height = 2.6

const ballOver = (point: Pair) => normBall(markedTorus(tracesAbove(point)), cutoff)

/** The least area is that of the hexagonal torus, at the origin. */
export const lowest = ballOver([0, 0]).inner.area

// The disk's rim is highest in the three directions where a curve is pinched.
export const highest = ballOver([0, radius]).inner.area

/** The gap between the polygons is widest on the rim, in the same directions. */
export const widest = ballOver([0, radius]).excess!

/** Height of the graph. The power spreads out the shallow basin near the bottom. */
export const relief = 0.7

export function lift([a, b]: Pair): Triple {
  const area = ballOver([a, b]).inner.area
  const level = Math.max(0, (area - lowest) / (highest - lowest))
  return [a, height * level ** relief, -b]
}

/** The area of the inner polygon, graphed over a disk in the plane. */
export const landscape = surface(chart([0, radius], [0, 2 * Math.PI]), (r, angle) =>
  lift([r * Math.cos(angle), r * Math.sin(angle)]),
)
