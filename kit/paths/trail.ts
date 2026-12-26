/** A path that a state keeps. null marks a place where the pen was lifted. */
export type Trail<P> = readonly (P | null)[]

export interface TrailOptions<P> {
  /** Leave out a point closer than this to the last one. */
  gap: number
  /** The way from the last point to the new one, for t from 0 to 1. Without it, a straight line. */
  along?: (t: number) => P
  /** The most points to keep. The oldest go first. */
  limit?: number
}

/** The trail with one more point, and enough points on the way to it that no step exceeds the gap
 * by much. It belongs in the state, where undo rewinds it with the rest. */
export function extend<P extends readonly number[]>(
  trail: Trail<P>,
  to: P,
  { gap, along, limit = 4000 }: TrailOptions<P>,
): Trail<P> {
  const last = trail.at(-1)
  if (!last) return [...trail, to]
  const way = along ?? (t => last.map((x, i) => x + t * (to[i]! - x)) as unknown as P)
  // Eight chords measure a curved way to about one per cent, even one that returns to its start.
  const length = [1, 2, 3, 4, 5, 6, 7, 8].reduce(
    (sum, k) => sum + distance(way((k - 1) / 8), way(k / 8)),
    0,
  )
  if (length < gap) return trail
  const steps = Math.ceil(length / gap)
  const added = Array.from({ length: steps }, (_, i) =>
    i + 1 === steps ? to : way((i + 1) / steps),
  )
  return [...trail, ...added].slice(-limit)
}

/** Lift the pen, so that a jump is not drawn as a line. A point that nothing was drawn from is
 * dropped, so that many jumps in a row do not pile up. */
export function jump<P>(trail: Trail<P>, to: P): Trail<P> {
  if (trail.length < 2) return [to]
  const alone = trail.at(-2) === null
  return alone ? [...trail.slice(0, -1), to] : [...trail, null, to]
}

function distance(a: readonly number[], b: readonly number[]) {
  return Math.hypot(...a.map((x, i) => x - b[i]!))
}
