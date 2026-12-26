export { extend, jump, type Trail, type TrailOptions } from './trail.ts'

type Point = readonly number[]
type Pair = readonly [number, number]
export interface PathSamples<P extends Point = Point> {
  readonly version: 1
  readonly parameters: readonly number[]
  readonly points: readonly (P | null)[]
  /** Indices at which a new stroke starts even though both endpoints exist. */
  readonly breaks: readonly number[]
  /** A closed path includes the repeated endpoint at the upper parameter. */
  readonly closed: boolean
}

function copy<P extends Point>(p: P): P {
  if (!Array.isArray(p) || !p.length || !Array.from(p).every(Number.isFinite))
    throw new RangeError('Expected finite path coordinates or null for a missing point')
  return Object.freeze([...p]) as unknown as P
}

function finish<P extends Point>(
  parameters: number[],
  points: (P | null)[],
  breaks: number[],
  closed: boolean,
): PathSamples<P> {
  if (
    parameters.length < 2 ||
    parameters.length !== points.length ||
    !parameters.every((t, i) => Number.isFinite(t) && (!i || t > parameters[i - 1]!))
  )
    throw new RangeError('Expected strictly increasing finite path parameters')
  const dimension = points.find(p => p !== null)?.length
  if (points.some(p => p !== null && p.length !== dimension))
    throw new RangeError('Path dimension changed')
  if (
    !breaks.every(
      (i, j) => Number.isInteger(i) && i > 0 && i < points.length && (!j || i > breaks[j - 1]!),
    )
  )
    throw new RangeError('Invalid path breaks')
  if (
    closed &&
    (points.length < 4 ||
      breaks.length ||
      points.includes(null) ||
      points[0]!.some((v, j) => v !== points.at(-1)![j]))
  )
    throw new RangeError('Closed path needs one continuous run with matching endpoints')
  return Object.freeze({
    version: 1,
    parameters: Object.freeze(parameters),
    points: Object.freeze(points),
    breaks: Object.freeze(breaks),
    closed,
  })
}

/** Sample an increasing interval. Pins add exact parameter values to the grid.
 * Closed sampling reuses the first point at b. Explicit breaks cut edges. */
export function samplePath<const P extends Point>(
  [a, b]: Pair,
  evaluate: (t: number) => P | null,
  {
    segments = 128,
    pins = [],
    closed = false,
    connect,
  }: {
    segments?: number
    pins?: readonly number[]
    closed?: boolean
    connect?: (a: number, b: number) => boolean
  } = {},
) {
  if (
    !(a < b) ||
    !Number.isFinite(b - a) ||
    !Number.isSafeInteger(segments) ||
    segments < (closed ? 3 : 1) ||
    !pins.every(t => t >= a && t <= b)
  )
    throw new RangeError('Invalid sampling interval, pins or segment count')
  const times = Array.from({ length: segments + 1 }, (_, i) =>
    i === segments ? b : a + (b - a) * (i / segments),
  )
  if (times.some((t, i) => i > 0 && t <= times[i - 1]!))
    throw new RangeError('Sampling interval below parameter precision')
  const parameters = [...new Set([...times, ...pins])].sort((x, y) => x - y)
  const points: (P | null)[] = [],
    breaks: number[] = []
  for (const [i, t] of parameters.entries()) {
    const p = closed && t === b ? points[0]! : evaluate(t)
    points.push(p === null ? null : copy(p))
    if (i && connect && !connect(parameters[i - 1]!, t)) breaks.push(i)
  }
  return finish(parameters, points, breaks, closed)
}

/** Validate a JSON or structured-clone round trip and take an independent copy. */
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
  const points = Array.from(data.points, p => (p === null ? null : copy<Point>(p)))
  if (dimension !== undefined && points.some(p => p && p.length !== dimension))
    throw new RangeError('Unexpected path dimension')
  return finish([...data.parameters], points, [...data.breaks], data.closed)
}

/** Preserve existing cuts. A projection can remove points or reject additional
 * edges, for instance when a denominator changes sign between finite samples. */
export function mapPath<P extends Point, const Q extends Point>(
  path: PathSamples<P>,
  project: (p: P, t: number) => Q | null,
  connect?: (p: P, q: P, a: number, b: number) => boolean,
) {
  const { parameters, points } = path
  const cuts = new Set(path.breaks)
  const mapped = points.map((p, i) => {
    if (!p) return null
    const prev = points[i - 1]
    if (prev && connect && !cuts.has(i) && !connect(prev, p, parameters[i - 1]!, parameters[i]!))
      cuts.add(i)
    const q = project(p, parameters[i]!)
    return q === null ? null : copy(q)
  })
  const closed =
    path.closed &&
    !cuts.size &&
    !mapped.includes(null) &&
    mapped[0]!.every((v, j) => v === mapped.at(-1)![j])
  return finish(
    [...parameters],
    mapped,
    [...cuts].sort((a, b) => a - b),
    closed,
  )
}

/** Inclusive index ranges. An isolated point remains available for a marker. */
export function* runs(path: PathSamples): Generator<Pair> {
  const cuts = new Set(path.breaks)
  let start = -1
  for (let i = 0; i < path.points.length; i++) {
    if (start >= 0 && (!path.points[i] || cuts.has(i))) {
      yield [start, i - 1]
      start = -1
    }
    if (start < 0 && path.points[i]) start = i
  }
  if (start >= 0) yield [start, path.points.length - 1]
}

/** Linear interpolation only. Missing points, cuts and uncovered times return undefined. */
export function interpolate(path: PathSamples, t: number): Point | undefined {
  const { parameters: s, points } = path
  if (!(t >= s[0]! && t <= s.at(-1)!)) return
  let lo = 0,
    hi = s.length - 1
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (s[mid]! < t) lo = mid + 1
    else hi = mid
  }
  const q = points[lo],
    p = points[lo - 1]
  if (s[lo] === t) return q ?? undefined
  if (!p || !q || path.breaks.includes(lo)) return
  const f = (t - s[lo - 1]!) / (s[lo]! - s[lo - 1]!)
  return p.map((v, j) => (1 - f) * v + f * q[j]!)
}

/** SVG path data in the caller's coordinates. */
export function svgPath<P extends Point>(path: PathSamples<P>, project: (p: P, t: number) => Pair) {
  const commands: string[] = []
  for (const [a, b] of runs(path)) {
    for (let i = a; i <= b; i++) {
      const [x, y] = project(path.points[i]!, path.parameters[i]!)
      if (!Number.isFinite(x) || !Number.isFinite(y))
        throw new RangeError('Nonfinite SVG coordinate')
      commands.push((i === a ? 'M' : 'L') + x + ',' + y)
    }
    if (path.closed) commands.push('Z')
  }
  return commands.join('')
}
