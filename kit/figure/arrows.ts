import type { Curve, CurveStyle, Drawing } from './marks.ts'
import { points } from './marks.ts'
import type { Pair, Window } from './window.ts'

/** A point and the vector to draw there. */
export type Arrow = readonly [point: Pair, vector: Pair]

export interface ArrowsOptions extends CurveStyle {
  /** Draw every arrow this many pixels long. By default each is as long as its vector. */
  length?: number
  /** What sits at the point: the tail, by default, or the middle of the arrow. */
  anchor?: 'tail' | 'middle'
}

const HEAD = 7 // pixels along each side of the head
const SHARE = 0.4 // but at most this part of the arrow
const ANGLE = 0.45 // radians between the shaft and each side of the head

/** A list of arrows. A zero vector has no direction, and is drawn as a dot. */
export function arrows(list: readonly Arrow[], options: ArrowsOptions = {}) {
  const { length, anchor = 'tail', ...style } = options
  if (length !== undefined && !(length > 0)) throw new RangeError('Arrows need a positive length')

  return (window: Window): Drawing => {
    if (window.log.x || window.log.y)
      throw new RangeError('On logarithmic axes an arrow is not straight')
    const strokes: Pair[][] = []
    const zeros: Pair[] = []
    let missing: Arrow | undefined
    for (const arrow of list) {
      const [point, vector] = arrow
      if (![...point, ...vector].every(Number.isFinite)) missing ??= arrow
      else if (vector[0] === 0 && vector[1] === 0) zeros.push(point)
      else strokes.push(...arrowStrokes(arrow, window, length, anchor))
    }
    const shafts: Curve = {
      ...style,
      mark: 'curve',
      strokes,
      ...(missing && {
        note: `There is no arrow at (${missing[0].join(', ')}) for the vector (${missing[1].join(', ')})`,
      }),
    }
    const dots = points(zeros, {
      ...style,
      role: style.role ?? 'curve',
      size: 2.5 * (style.width ?? 2),
    })
    return zeros.length ? [shafts, dots] : shafts
  }
}

/** The shaft and the head, worked out in pixels so that the head keeps its shape on unequal axes. */
function arrowStrokes(
  [point, vector]: Arrow,
  window: Window,
  length: number | undefined,
  anchor: string,
): Pair[][] {
  const { x, y, width, height, toPixel, fromPixel } = window
  const du = (vector[0] * width) / (x[1] - x[0])
  const dv = (-vector[1] * height) / (y[1] - y[0])
  const natural = Math.hypot(du, dv)
  const drawn = length ?? natural
  const [u, v] = toPixel(point)
  const from = anchor === 'middle' ? -drawn / 2 : 0

  /** `along` pixels from the point, in a direction turned by an angle from the vector. */
  function step([u, v]: Pair, along: number, angle = 0): Pair {
    const [c, s] = [Math.cos(angle) / natural, Math.sin(angle) / natural]
    return [u + along * (c * du - s * dv), v + along * (s * du + c * dv)]
  }
  const tail = step([u, v], from)
  const tip = step([u, v], from + drawn)
  const side = Math.min(HEAD, SHARE * drawn)
  return [
    [tail, tip],
    [step(tip, -side, ANGLE), tip, step(tip, -side, -ANGLE)],
  ].map(stroke => stroke.map(fromPixel))
}
