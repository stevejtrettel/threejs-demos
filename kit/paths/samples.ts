export type Point = readonly number[]

/** A sampled curve that can have gaps. It is plain data, so it can be saved as
 * JSON and drawn again without the calculation that made it. */
export interface PathSamples<P extends Point = Point> {
  readonly version: 1
  readonly parameters: readonly number[]
  readonly points: readonly (P | null)[]
  /** Indices at which a new stroke starts even though both endpoints exist. */
  readonly breaks: readonly number[]
  /** A closed path includes the repeated endpoint at the upper parameter. */
  readonly closed: boolean
}

/** A copy of a point that nobody can change. */
export function frozenPoint<P extends Point>(p: P): P {
  // Array.from fills in the holes of a sparse list, which `every` would skip.
  if (!Array.isArray(p) || !p.length || !Array.from(p).every(Number.isFinite))
    throw new RangeError('Expected finite path coordinates or null for a missing point')
  return Object.freeze([...p]) as unknown as P
}

/** Check the parts of a path and put them together. The path keeps these lists. */
export function pathSamples<P extends Point>(
  parameters: number[],
  points: (P | null)[],
  breaks: number[],
  closed: boolean,
): PathSamples<P> {
  const finite = parameters.every(Number.isFinite)
  if (
    !finite ||
    !increasing(parameters) ||
    points.length < 2 ||
    points.length !== parameters.length
  )
    throw new RangeError('Expected strictly increasing finite path parameters')
  const dimension = points.find(p => p !== null)?.length
  if (points.some(p => p !== null && p.length !== dimension))
    throw new RangeError('Path dimension changed')
  const inside = (i: number) => Number.isInteger(i) && i > 0 && i < points.length
  if (!breaks.every(inside) || !increasing(breaks)) throw new RangeError('Invalid path breaks')
  if (closed && (points.length < 4 || !isLoop(points, breaks.length)))
    throw new RangeError('Closed path needs one continuous run with matching endpoints')
  return Object.freeze({
    version: 1,
    parameters: Object.freeze(parameters),
    points: Object.freeze(points),
    breaks: Object.freeze(breaks),
    closed,
  })
}

/** Whether the points are one run that ends where it starts. */
export function isLoop(points: readonly (Point | null)[], breaks: number) {
  if (breaks > 0 || points.includes(null)) return false
  return points[0]!.every((x, i) => x === points.at(-1)![i])
}

export function increasing(list: readonly number[]) {
  for (let i = 1; i < list.length; i++) if (!(list[i]! > list[i - 1]!)) return false
  return true
}
