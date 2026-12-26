import type { Curve, CurveStyle } from './marks.ts'
import type { Pair, Window } from './window.ts'

/** The line x = c from the bottom of the window to the top. */
export function vertical(c: number, style: CurveStyle = {}) {
  return ({ y }: Window): Curve => ({
    ...style,
    mark: 'curve',
    strokes: [
      [
        [c, y[0]],
        [c, y[1]],
      ],
    ],
  })
}

/** The line y = c from one side of the window to the other. */
export function horizontal(c: number, style: CurveStyle = {}) {
  return ({ x }: Window): Curve => ({
    ...style,
    mark: 'curve',
    strokes: [
      [
        [x[0], c],
        [x[1], c],
      ],
    ],
  })
}

/** The whole line through a point in a direction, as far as the window shows it.
 * The tangent to a graph at p is line(p, [1, slope]). */
export function line(point: Pair, direction: Pair, style: CurveStyle = {}) {
  if (direction[0] === 0 && direction[1] === 0)
    throw new RangeError('A line needs a nonzero direction')
  return (window: Window): Curve => {
    if (window.log.x || window.log.y)
      throw new RangeError('On logarithmic axes a line is not straight. Use graph.')
    if (![...point, ...direction].every(Number.isFinite)) {
      return {
        ...style,
        mark: 'curve',
        strokes: [],
        note: `A line cannot be drawn through (${point.join(', ')}) in the direction (${direction.join(', ')})`,
      }
    }
    // Keep the t for which point + t·direction lies in the window, one coordinate at a time.
    let from = -Infinity
    let to = Infinity
    for (const [p, d, [low, high]] of [
      [point[0], direction[0], window.x],
      [point[1], direction[1], window.y],
    ] as const) {
      if (d === 0 && (p < low || p > high)) to = -Infinity
      if (d === 0) continue
      from = Math.max(from, Math.min((low - p) / d, (high - p) / d))
      to = Math.min(to, Math.max((low - p) / d, (high - p) / d))
    }
    const at = (t: number): Pair => [point[0] + t * direction[0], point[1] + t * direction[1]]
    return { ...style, mark: 'curve', strokes: from < to ? [[at(from), at(to)]] : [] }
  }
}
