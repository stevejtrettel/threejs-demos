import { valueOr, type Pair, type Window } from './window.ts'

/** A curve in the plane, such as one from `curve` in kit/math. */
export interface PlaneCurve {
  readonly domain: { readonly a: number; readonly b: number }
  evaluate(t: number): ArrayLike<number>
}

interface Sample {
  readonly t: number
  /** The point, or null where the curve has no value. */
  readonly point: Pair | null
  readonly pixel: Pair
}

const PIECES = 400 // equal steps of the parameter to start from
const FLAT = 0.1 // pixels between a chord and the curve, where it is checked
const BUDGET = 400 // evaluations in one piece, so that a curve like (t, sin 1/t) ends
/** Where a step is checked and split. At exactly one half a loop could look flat. */
const SPLIT = 2 * Math.sqrt(5) - 4

/** Follow a curve through a window, splitting each step until its chord is close to
 * the curve. Where neighbors never come close, the curve jumps and the pen lifts. */
export function follow({ domain: { a, b }, evaluate }: PlaneCurve, window: Window) {
  const strokes: Pair[][] = []
  let stroke: Pair[] = []
  let missing: number | undefined
  let budget = 0
  const finest = 2 ** -48 * Math.max(Math.abs(a), Math.abs(b), b - a)

  function sample(t: number): Sample {
    const value = valueOr(null, () => evaluate(t))
    if (value && value.length !== 2)
      throw new TypeError(`Expected a curve in the plane, received ${value.length} coordinates`)
    const point: Pair | null = value && [value[0]!, value[1]!]
    const pixel = point ? window.toPixel(point) : ([NaN, NaN] as const)
    if (pixel.every(Number.isFinite)) return { t, point, pixel }
    missing ??= t
    return { t, point: null, pixel }
  }
  function lift() {
    if (stroke.length > 1) strokes.push(stroke)
    stroke = []
  }
  /** Continue the stroke from s, already drawn, to e. */
  function join(s: Sample, e: Sample) {
    if (!s.point && !e.point) return
    if (s.point && e.point && farOutside(s.pixel, e.pixel, window)) {
      stroke.push(e.point)
      return
    }
    if (budget <= 0 || e.t - s.t < finest) {
      if (!s.point || !e.point || distance(s.pixel, e.pixel) > 1) lift()
      if (e.point) stroke.push(e.point)
      return
    }
    budget--
    const middle = sample(s.t + SPLIT * (e.t - s.t))
    if (s.point && e.point && middle.point && flat(s.pixel, middle.pixel, e.pixel)) {
      stroke.push(middle.point, e.point)
      return
    }
    join(s, middle)
    join(middle, e)
  }

  let previous = sample(a)
  if (previous.point) stroke.push(previous.point)
  for (let i = 1; i <= PIECES; i++) {
    const next = sample(i === PIECES ? b : a + ((b - a) * i) / PIECES)
    budget = BUDGET
    join(previous, next)
    previous = next
  }
  lift()
  return { strokes, missing }
}

const distance = ([u, v]: Pair, [x, y]: Pair) => Math.hypot(u - x, v - y)

/** Whether the middle is close to the chord and well between its ends. Beside a jump
 * it is on the chord too, but at one end of it. */
function flat(s: Pair, m: Pair, e: Pair) {
  const length = distance(s, e)
  const detour = distance(s, m) + distance(m, e) - length
  if (length < 1) return detour < 1
  const part = distance(s, m) / length
  if (part < 0.02 || part > 0.98) return false
  const height = Math.abs((e[0] - s[0]) * (m[1] - s[1]) - (e[1] - s[1]) * (m[0] - s[0])) / length
  return height < FLAT && detour < 1
}

/** Both on the same side of the window and more than its size away from it. */
function farOutside(p: Pair, q: Pair, { width, height }: Window) {
  return (
    (p[0] < -width && q[0] < -width) ||
    (p[0] > 2 * width && q[0] > 2 * width) ||
    (p[1] < -height && q[1] < -height) ||
    (p[1] > 2 * height && q[1] > 2 * height)
  )
}
