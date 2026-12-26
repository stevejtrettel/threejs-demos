import type { Curve, CurveStyle, Region, RegionStyle } from './marks.ts'
import { valueOrNaN, type Pair, type Window } from './window.ts'

export type RealFunction = (x: number) => number

export interface GraphOptions {
  /** Ends of the interval to draw, in either order. The window's edges by default. */
  from?: number
  to?: number
  /** Places to sample exactly. A feature narrower than two pixels can be missed without one. */
  pins?: readonly number[]
}

/** The graph of f, sampled until it is smooth at this magnification.
 * The pen lifts at a pole, at a jump and where f is not finite. A value that is NaN, or has no
 * place on a logarithmic axis, is reported as well. */
export function graph(f: RealFunction, options: GraphOptions & CurveStyle = {}) {
  const { from, to, pins, ...style } = options
  return (window: Window): Curve => {
    const { strokes, missing } = sampleGraph(f, window, options)
    return { ...style, mark: 'curve', strokes, ...noteAbout('A graph', missing) }
  }
}

/** The area between the graph of f and a base, which is a height or another function. */
export function area(
  f: RealFunction,
  options: GraphOptions & RegionStyle & { base?: number | RealFunction } = {},
) {
  const { from, to, pins, base = 0, ...style } = options
  const g = typeof base === 'number' ? () => base : base
  return (window: Window): Region => {
    const top = sampleGraph(f, window, options)
    const bottom = sampleGraph(g, window, options)
    const loops = top.strokes.flatMap(upper =>
      bottom.strokes.flatMap(lower => between(upper, lower)),
    )
    return {
      ...style,
      mark: 'region',
      loops,
      ...noteAbout('An area', top.missing ?? bottom.missing),
    }
  }
}

function noteAbout(subject: string, missing: number | undefined) {
  return missing === undefined
    ? {}
    : { note: `${subject} cannot be drawn at x = ${+missing.toPrecision(4)}` }
}

/** One loop over the interval where both strokes exist, or none. */
function between(upper: readonly Pair[], lower: readonly Pair[]): Pair[][] {
  const from = Math.max(upper[0]![0], lower[0]![0])
  const to = Math.min(upper.at(-1)![0], lower.at(-1)![0])
  if (!(from < to)) return []
  return [[...portion(upper, from, to), ...portion(lower, from, to).reverse()]]
}

function portion(stroke: readonly Pair[], from: number, to: number): Pair[] {
  const inside = stroke.filter(([x]) => from < x && x < to)
  return [[from, heightAt(stroke, from)], ...inside, [to, heightAt(stroke, to)]]
}

function heightAt(stroke: readonly Pair[], x: number): number {
  const i = Math.max(
    1,
    stroke.findIndex(point => point[0] >= x),
  )
  const [x0, y0] = stroke[i - 1]!
  const [x1, y1] = stroke[i]!
  const t = (x - x0) / (x1 - x0)
  return (1 - t) * y0 + t * y1
}

interface Sample {
  readonly point: Pair
  readonly finite: boolean
  /** Pixels. The height is cut off far outside the window, where its exact value does not show. */
  readonly u: number
  readonly v: number
}

const SPACING = 2 // pixels between the first samples
const FLAT = 0.1 // pixels between a chord and the graph, where it is checked
const STEEP = 24 // rise over run that must be sampled more closely
const BUDGET = 500 // evaluations in one first interval, so that sin(1/x) ends

/** Where an interval is checked and split. At exactly one half, a function that repeats a whole
 * number of times in each half would look flat. This is irrational, 2√5 − 4. */
const SPLIT = 2 * Math.sqrt(5) - 4

/** Split each interval until its chord is close to the graph. A jump never gets closer. When
 * the interval has shrunk to rounding error and the values still differ, the pen lifts, so a
 * steep stroke in the picture means that values in between were found. */
export function sampleGraph(f: RealFunction, window: Window, options: GraphOptions = {}) {
  const ends = [options.from ?? -Infinity, options.to ?? Infinity] as const
  if (ends.some(Number.isNaN))
    throw new RangeError(`A graph cannot have the ends ${ends.join(' and ')}`)
  const from = Math.max(Math.min(...ends), window.x[0])
  const to = Math.min(Math.max(...ends), window.x[1])
  const strokes: Pair[][] = []
  let stroke: Pair[] = []
  let missing: number | undefined
  let budget = 0

  function sample(x: number): Sample {
    const y = valueOrNaN(() => f(x))
    const [u, v] = window.toPixel([x, y])
    // An infinite value is a pole, and one too large to have a pixel is as good as a pole.
    if (Number.isNaN(y) || (window.log.y && y <= 0)) missing ??= x
    const far = 40 * window.height
    return {
      point: [x, y],
      finite: Number.isFinite(y) && Number.isFinite(v),
      u,
      v: Math.max(-far, Math.min(far, v)),
    }
  }
  function lift() {
    if (stroke.length > 1) strokes.push(stroke)
    stroke = []
  }
  /** Continue the stroke from s, already drawn, to t. */
  function join(s: Sample, t: Sample) {
    if (!s.finite && !t.finite) return
    if (s.finite && t.finite && outside(s, t, window.height)) {
      stroke.push(t.point)
      return
    }
    const x = s.point[0] + SPLIT * (t.point[0] - s.point[0])
    const exhausted = budget <= 0
    if (exhausted || t.point[0] - s.point[0] < resolution) {
      const jump = Math.abs(t.v - s.v) > (exhausted ? window.height : 1)
      if (!s.finite || !t.finite || jump) lift()
      if (t.finite) stroke.push(t.point)
      return
    }
    budget--
    const middle = sample(x)
    if (s.finite && t.finite && middle.finite && smooth(s, middle, t)) {
      stroke.push(middle.point, t.point)
      return
    }
    join(s, middle)
    join(middle, t)
  }

  if (!(from < to)) return { strokes, missing }
  const resolution = 2 ** -50 * Math.max(Math.abs(from), Math.abs(to), to - from)
  const [first, ...rest] = startingPoints(from, to, window, options.pins ?? []).map(sample)
  if (first!.finite) stroke.push(first!.point)
  let previous = first!
  for (const next of rest) {
    budget = BUDGET
    join(previous, next)
    previous = next
  }
  lift()
  return { strokes, missing }
}

function outside(s: Sample, t: Sample, height: number) {
  return (s.v < -height && t.v < -height) || (s.v > 2 * height && t.v > 2 * height)
}

function smooth(s: Sample, middle: Sample, t: Sample) {
  const run = t.u - s.u
  const rise = Math.abs(t.v - s.v)
  const bend = Math.abs(middle.v - s.v - SPLIT * (t.v - s.v))
  return bend < FLAT && (rise < STEEP * (run + 0.5) || rise < 0.5)
}

function startingPoints(
  from: number,
  to: number,
  window: Window,
  pins: readonly number[],
): number[] {
  const y = window.y[1]
  const start = window.toPixel([from, y])[0]
  const end = window.toPixel([to, y])[0]
  const count = Math.max(16, Math.ceil((end - start) / SPACING))
  const inner = Array.from(
    { length: count - 1 },
    (_, i) => window.fromPixel([start + ((i + 1) / count) * (end - start), 0])[0],
  )
  const chosen = [...inner, ...pins].filter(x => from < x && x < to)
  return [...new Set([from, ...chosen, to])].sort((a, b) => a - b)
}
