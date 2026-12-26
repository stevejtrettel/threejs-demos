/** Joints and straight bars, in the plane or in space. Bars that cross are not joined there. */
export interface Graph {
  /** Where the joints are. Without lengths, this pose also gives every bar its length. */
  points: readonly (readonly number[])[]
  /** Joints that cannot move. */
  pins: readonly number[]
  /** Pairs of joints. */
  bars: readonly (readonly [number, number])[]
  /** With lengths, the points are only a first guess. */
  lengths?: readonly number[] | undefined
}

export interface Bar {
  a: number
  b: number
  length: number
  /** Its place in the list the author gave. */
  index: number
}

/** Check a graph and measure its bars. A bar between two pins is left out,
 * since there is nothing to solve for. */
export function readGraph({ points, pins, bars, lengths }: Graph) {
  const dimension = points[0]?.length ?? 0
  if (dimension !== 2 && dimension !== 3)
    throw new RangeError('Expected joints in the plane or in space')
  if (!points.every(p => p.length === dimension && p.every(Number.isFinite))) {
    throw new RangeError(`Expected ${dimension} finite coordinates for every joint`)
  }
  if (lengths && lengths.length !== bars.length)
    throw new RangeError('Expected one length for each bar')

  function joint(i: number) {
    if (!points[i]) throw new RangeError(`There is no joint ${i}`)
    return i
  }
  const pinned = points.map(() => false)
  for (const i of pins) pinned[joint(i)] = true
  if (pinned.every(Boolean)) throw new RangeError('Every joint is pinned')

  const measured = bars.map(([a, b], index): Bar => {
    if (joint(a) === joint(b)) throw new RangeError(`Bar ${index} joins joint ${a} to itself`)
    const distance = Math.hypot(...points[a]!.map((x, k) => x - points[b]![k]!))
    const length = lengths?.[index] ?? distance
    if (!(length > 0 && Number.isFinite(length)))
      throw new RangeError(`Bar ${index} needs a positive length`)
    if (pinned[a] && pinned[b] && Math.abs(distance - length) > 1e-9 * length) {
      throw new RangeError(`Bar ${index} does not fit between its two pins`)
    }
    return { a, b, length, index }
  })
  const moving = measured.filter(({ a, b }) => !(pinned[a] && pinned[b]))
  if (moving.length === 0) throw new RangeError('Expected a bar with a joint that can move')
  return {
    dimension,
    joints: points.length,
    pinned,
    bars: moving,
    lengths: measured.map(bar => bar.length),
  }
}

export type Skeleton = ReturnType<typeof readGraph>
