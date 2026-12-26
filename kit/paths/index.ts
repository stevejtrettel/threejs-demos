import { frozenPoint, increasing, isLoop, pathSamples } from './samples.ts'
import type { PathSamples, Point } from './samples.ts'

export { extend, jump, type Trail, type TrailOptions } from './trail.ts'
export type { PathSamples }

type Pair = readonly [number, number]

interface SamplingOptions {
  /** How many equal steps to take. */
  segments?: number
  /** More parameters to sample, such as the times of events. */
  pins?: readonly number[]
  /** Use the first point again at the end, without evaluating there. Only you
   * can know that the curve closes up. */
  closed?: boolean
  /** Whether to draw a line between two consecutive samples. */
  connect?: (a: number, b: number) => boolean
}

/** Sample a curve for t from a to b. It can return null where it has no point. */
export function samplePath<const P extends Point>(
  [a, b]: Pair,
  evaluate: (t: number) => P | null,
  { segments = 128, pins = [], closed = false, connect }: SamplingOptions = {},
) {
  const validInterval = a < b && Number.isFinite(b - a)
  const validSegments = Number.isSafeInteger(segments) && segments >= (closed ? 3 : 1)
  if (!validInterval || !validSegments || !pins.every(t => t >= a && t <= b))
    throw new RangeError('Invalid sampling interval, pins or segment count')
  const times = Array.from({ length: segments + 1 }, (_, i) =>
    i === segments ? b : a + (b - a) * (i / segments),
  )
  if (!increasing(times)) throw new RangeError('Sampling interval below parameter precision')

  const parameters = [...new Set([...times, ...pins])].sort((s, t) => s - t)
  const points: (P | null)[] = []
  const breaks: number[] = []
  for (const [i, t] of parameters.entries()) {
    const p = closed && t === b ? points[0]! : evaluate(t)
    points.push(p === null ? null : frozenPoint(p))
    if (i > 0 && connect && !connect(parameters[i - 1]!, t)) breaks.push(i)
  }
  return pathSamples(parameters, points, breaks, closed)
}

/** Check a path that comes from a file or another program, and copy it. */
export function readPath(input: unknown, dimension: 2): PathSamples<Pair>
export function readPath(
  input: unknown,
  dimension: 3,
): PathSamples<readonly [number, number, number]>
export function readPath(input: unknown, dimension?: number): PathSamples
export function readPath(input: unknown, dimension?: number): PathSamples {
  if (dimension !== undefined && (!Number.isSafeInteger(dimension) || dimension < 1))
    throw new RangeError('Invalid path dimension')
  const data = input as Partial<PathSamples> | null
  if (
    data?.version !== 1 ||
    !Array.isArray(data.parameters) ||
    !Array.isArray(data.points) ||
    !Array.isArray(data.breaks) ||
    typeof data.closed !== 'boolean'
  )
    throw new TypeError('Expected sampled path version 1')
  const points = Array.from(data.points, p => (p === null ? null : frozenPoint<Point>(p)))
  if (dimension !== undefined && points.some(p => p && p.length !== dimension))
    throw new RangeError('Unexpected path dimension')
  return pathSamples([...data.parameters], points, [...data.breaks], data.closed)
}

/** Apply a map to the points of a path, and keep its gaps. The map can return null
 * to leave out a point.
 *
 * A curve can pass through infinity between two samples that are both finite.
 * `connect` can look for this, by the sign of a denominator for instance, and
 * return false to break the path there. */
export function mapPath<P extends Point, const Q extends Point>(
  path: PathSamples<P>,
  project: (p: P, t: number) => Q | null,
  connect?: (p: P, q: P, a: number, b: number) => boolean,
) {
  const { parameters, points } = path
  const breaks = new Set(path.breaks)
  const mapped = points.map((p, i) => {
    if (!p) return null
    const last = points[i - 1]
    if (last && connect && !breaks.has(i) && !connect(last, p, parameters[i - 1]!, parameters[i]!))
      breaks.add(i)
    const q = project(p, parameters[i]!)
    return q === null ? null : frozenPoint(q)
  })
  return pathSamples(
    [...parameters],
    mapped,
    [...breaks].sort((i, j) => i - j),
    path.closed && isLoop(mapped, breaks.size),
  )
}

/** The unbroken runs of a path, as pairs of first and last index. A run can be a
 * single point, which has no line but can still be marked. */
export function* runs(path: PathSamples): Generator<Pair> {
  const breaks = new Set(path.breaks)
  let start: number | undefined
  for (let i = 0; i < path.points.length; i++) {
    const missing = path.points[i] === null
    if (start !== undefined && (missing || breaks.has(i))) {
      yield [start, i - 1]
      start = undefined
    }
    if (!missing) start ??= i
  }
  if (start !== undefined) yield [start, path.points.length - 1]
}

/** The point at parameter t on the straight line between two samples. In a gap, or
 * outside the path, there is none. */
export function interpolate(path: PathSamples, t: number): Point | undefined {
  const { parameters, points } = path
  if (!(t >= parameters[0]! && t <= parameters.at(-1)!)) return undefined
  // The first sample at t or later.
  let lo = 0
  let hi = parameters.length - 1
  while (lo < hi) {
    const middle = Math.floor((lo + hi) / 2)
    if (parameters[middle]! < t) lo = middle + 1
    else hi = middle
  }
  const q = points[lo]
  const b = parameters[lo]!
  if (t === b) return q ?? undefined
  const p = points[lo - 1]
  const a = parameters[lo - 1]!
  if (!p || !q || path.breaks.includes(lo)) return undefined
  const s = (t - a) / (b - a)
  return p.map((x, i) => (1 - s) * x + s * q[i]!)
}

/** The `d` of an SVG path. `project` gives the coordinates in the drawing. */
export function svgPath<P extends Point>(path: PathSamples<P>, project: (p: P, t: number) => Pair) {
  const commands: string[] = []
  for (const [first, last] of runs(path)) {
    for (let i = first; i <= last; i++) {
      const [x, y] = project(path.points[i]!, path.parameters[i]!)
      if (!Number.isFinite(x) || !Number.isFinite(y))
        throw new RangeError('Nonfinite SVG coordinate')
      commands.push(`${i === first ? 'M' : 'L'}${x},${y}`)
    }
    if (path.closed) commands.push('Z')
  }
  return commands.join('')
}
