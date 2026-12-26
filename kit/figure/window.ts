export type Pair = readonly [number, number]
export type AxisNames = 'x' | 'y' | 'xy'

/** Room around the window, in pixels. */
export interface Margin {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}
/** With room for the numbers on the axes, and without. */
export const WIDE: Margin = { left: 40, top: 10, right: 14, bottom: 26 }
export const NARROW: Margin = { left: 10, top: 10, right: 10, bottom: 10 }

/** The rectangle of the plane that is visible. */
export interface View {
  readonly x: Pair
  readonly y: Pair
}

/** A view drawn at a definite size. Pixels are measured from the top left corner, with v downward. */
export interface Window extends View {
  readonly width: number
  readonly height: number
  readonly margin: Margin
  readonly log: { readonly x: boolean; readonly y: boolean }
  /** On a logarithmic axis a value ≤ 0 has no place, and its pixel is NaN or infinite. */
  toPixel(point: Pair): Pair
  fromPixel(pixel: Pair): Pair
}

export interface WindowOptions {
  /** Keep circles round, by showing more of one axis than the view asks for. */
  equal?: boolean
  /** Which axes are logarithmic. */
  log?: AxisNames
}

export function makeWindow(
  view: View,
  width: number,
  height: number,
  options: WindowOptions = {},
  margin: Margin = WIDE,
): Window {
  const { equal = false, log = '' } = options
  if (!(width > 0 && height > 0))
    throw new RangeError(`A window cannot measure ${width} × ${height} pixels`)
  if (equal && log) throw new RangeError('Equal axes need two linear scales')
  const { x, y } = equal ? widened(view, width, height) : view
  const across = scale(x, width, log.includes('x'))
  const up = scale(y, height, log.includes('y'))
  return Object.freeze({
    x,
    y,
    width,
    height,
    margin,
    log: { x: log.includes('x'), y: log.includes('y') },
    toPixel: ([a, b]: Pair): Pair => [across.toPixel(a), height - up.toPixel(b)],
    fromPixel: ([u, v]: Pair): Pair => [across.fromPixel(u), up.fromPixel(height - v)],
  })
}

/** Whether neighboring pixels of an interval have different coordinates, on a screen of any
 * usual size. Beyond this the numbers on an axis would repeat. */
export function resolvable([a, b]: Pair, log = false): boolean {
  return (
    Number.isFinite(b - a) && (!log || a > 0) && b - a > 1e-11 * Math.max(Math.abs(a), Math.abs(b))
  )
}

/** An increasing map from an interval to [0, length]. */
function scale([a, b]: Pair, length: number, log: boolean) {
  if (!resolvable([a, b], log)) {
    throw new RangeError(
      `Expected an increasing ${log ? 'positive ' : ''}interval, wider than rounding error, received [${a}, ${b}]`,
    )
  }
  const start = log ? Math.log10(a) : a
  const span = (log ? Math.log10(b) : b) - start
  return {
    toPixel: (t: number) => (((log ? Math.log10(t) : t) - start) / span) * length,
    fromPixel(s: number) {
      const t = start + (s / length) * span
      return log ? 10 ** t : t
    },
  }
}

function widened({ x, y }: View, width: number, height: number): View {
  const unit = Math.max((x[1] - x[0]) / width, (y[1] - y[0]) / height)
  function about([a, b]: Pair, length: number): Pair {
    const center = (a + b) / 2
    return [center - (unit * length) / 2, center + (unit * length) / 2]
  }
  return { x: about(x, width), y: about(y, height) }
}

/** The view that magnifies by a factor and leaves the point under one pixel where it is. */
export function zoomed(window: Window, [u, v]: Pair, factor: number): View {
  const { width, height } = window
  return viewOf(
    window,
    [u - u / factor, v - v / factor],
    [u + (width - u) / factor, v + (height - v) / factor],
  )
}

/** The view after the picture has been pushed by (du, dv) pixels. */
export function panned(window: Window, [du, dv]: Pair): View {
  return viewOf(window, [-du, -dv], [window.width - du, window.height - dv])
}

function viewOf(window: Window, topLeft: Pair, bottomRight: Pair): View {
  const [x0, y1] = window.fromPixel(topLeft)
  const [x1, y0] = window.fromPixel(bottomRight)
  return { x: [x0, x1], y: [y0, y1] }
}

// Figures do not load the mathematics, so know its error by the tag that it carries.
const noValue = Symbol.for('kit/math/EvaluationError/v1')

/** The value of a function, or something else where it says that it has none, as
 * functions from kit/math do with an EvaluationError. Any other error is a mistake. */
export function valueOr<T, U>(otherwise: U, f: () => T): T | U {
  try {
    return f()
  } catch (error) {
    if (error instanceof RangeError && (error.name === 'EvaluationError' || noValue in error)) {
      return otherwise
    }
    throw error
  }
}
