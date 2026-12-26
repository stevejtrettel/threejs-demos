import type { Pair, Triple } from './domain.ts'
import { curve, surface, type Curve, type Path, type Surface } from './maps.ts'
import { add, cross, distance, normalize, scale, type Coordinates, type Point } from './points.ts'
import { root } from './root.ts'

const turn = [0, 2 * Math.PI] as const

/** The circle with this center and radius, counterclockwise from 0 to 2π. In
 * space it turns about a normal, which is the z axis if you give none. */
export function circle(center: Pair, radius: number): Curve<Pair>
export function circle(center: Triple, radius: number, normal?: Triple): Curve<Triple>
export function circle(center: Pair | Triple, radius: number, normal: Triple = [0, 0, 1]): Curve {
  if (!(radius >= 0)) throw new RangeError(`Expected a radius ≥ 0, received ${radius}`)
  if (center.length === 2) {
    const [x, y] = center
    return curve(turn, t => [x + radius * Math.cos(t), y + radius * Math.sin(t)])
  }
  const [e1, e2] = perpendicular(normal)
  return curve(turn, t =>
    add(center, add(scale(radius * Math.cos(t), e1), scale(radius * Math.sin(t), e2))),
  )
}

/** Two unit vectors that make a right-handed frame with the normal: x and y for z. */
function perpendicular(normal: Triple): [Triple, Triple] {
  const n = normalize(normal)
  // Start from the axis x, unless the normal is close to it.
  const e2 = normalize(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]))
  return [cross(e2, n), e2]
}

/** The surface swept out when a profile t ↦ [radius, height] turns about the z
 * axis. Its coordinates are the angle and t. */
export function revolve(profile: Path<Pair>): Surface {
  return surface(turn, profile.domain, (angle, t) => {
    const [radius, height] = profile.evaluate(t)
    return [radius * Math.cos(angle), radius * Math.sin(angle), height]
  })
}

/** A smooth curve through points in order, in any dimension. With `closed` it
 * also returns from the last to the first, so do not repeat the first.
 *
 * It is the cubic spline whose curvature is continuous. The parameter runs from
 * 0, and grows between neighbors by the root of their distance, which keeps
 * uneven points from making loops.
 */
export function through<P extends Point>(
  points: readonly P[],
  { closed = false }: { closed?: boolean } = {},
): Curve<Coordinates<P>> {
  const count = points.length
  if (count < (closed ? 3 : 2)) {
    throw new RangeError(`Expected at least ${closed ? 3 : 2} points, received ${count}`)
  }
  const pieces = closed ? count : count - 1
  const knots = [0]
  const steps: number[] = []
  for (let i = 0; i < pieces; i++) {
    const step = Math.sqrt(distance(points[i]!, points[(i + 1) % count]!))
    if (!(step > 0 && Number.isFinite(step))) {
      throw new RangeError(`Points ${i} and ${(i + 1) % count} must be finite and different`)
    }
    steps.push(step)
    knots.push(knots[i]! + step)
  }
  const bends = points[0]!.map((_, axis) =>
    secondDerivatives(
      points.map(p => p[axis]!),
      steps,
      closed,
    ),
  )

  function evaluate(t: number) {
    const i = pieceAt(knots, t)
    const j = (i + 1) % count
    const h = steps[i]!
    const u = (t - knots[i]!) / h
    const v = 1 - u
    return points[i]!.map((x, axis) => {
      const bend = (v ** 3 - v) * bends[axis]![i]! + (u ** 3 - u) * bends[axis]![j]!
      return v * x + u * points[j]![axis]! + (h * h * bend) / 6
    })
  }
  return curve([0, knots[pieces]!], evaluate) as unknown as Curve<Coordinates<P>>
}

/** The second derivatives at the knots of the spline with these values. They are
 * 0 at the ends of an open one. */
function secondDerivatives(values: number[], steps: number[], closed: boolean): number[] {
  const count = values.length
  const bends = values.map(() => 0)
  const first = closed ? 0 : 1
  // The slopes agree at each knot, which gives 2(h + k) M = d - h L - k N for the
  // unknown M there and its neighbors L and N. The error of M is at most half of
  // theirs, so 60 rounds leave only rounding.
  for (let round = 0; round < 60; round++) {
    for (let i = first; i < count - first; i++) {
      const before = (i + count - 1) % count
      const after = (i + 1) % count
      const h = steps[before]!
      const k = steps[i]!
      const d = 6 * ((values[after]! - values[i]!) / k - (values[i]! - values[before]!) / h)
      bends[i] = (d - h * bends[before]! - k * bends[after]!) / (2 * (h + k))
    }
  }
  return bends
}

/** The i with knots[i] ≤ t < knots[i + 1], or the last piece at the end. */
function pieceAt(knots: readonly number[], t: number): number {
  let low = 0
  let high = knots.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (knots[middle]! <= t) low = middle
    else high = middle
  }
  return low
}

/** The same curve run through at speed 1, from 0 to its length, which is
 * `domain.b`. Equal steps of the parameter are then equal steps along the curve.
 *
 *     const even = atUnitSpeed(c)
 *     const length = even.domain.b
 *     const dots = Array.from({ length: 10 }, (_, i) => even.evaluate((i * length) / 10))
 */
export function atUnitSpeed<P extends Point>(path: Path<P>): Curve<P> {
  const pieces = measure(path)
  const last = pieces[pieces.length - 1]!
  const total = last.start + last.length
  const starts = [...pieces.map(piece => piece.start), total]
  return curve([0, total], s => {
    const { from, to, start, length } = pieces[pieceAt(starts, s)]!
    const rest = Math.min(s - start, length)
    return path.evaluate(root(t => pieceLength(path, from, t) - rest, [from, to]))
  }) as Curve<P>
}

interface Piece {
  from: number
  to: number
  /** The distance along the path to the beginning of this piece. */
  start: number
  length: number
}

/** Cut a path into pieces so short that `pieceLength` is accurate on each. Those
 * where it stands still are left out. */
function measure(path: Path<Point>): Piece[] {
  const { a, b } = path.domain
  const pieces: Piece[] = []
  let total = 0
  function append(from: number, to: number, length: number) {
    if (length === 0) return
    pieces.push({ from, to, start: total, length })
    total += length
  }

  const parts = 32
  const at = (i: number) => (i === parts ? b : a + (i * (b - a)) / parts)
  let size = 0
  for (let i = 0; i < parts; i++) size += pieceLength(path, at(i), at(i + 1))

  function follow(from: number, to: number, depth: number) {
    const middle = from + (to - from) / 2
    const first = pieceLength(path, from, middle)
    const second = pieceLength(path, middle, to)
    const error = Math.abs(first + second - pieceLength(path, from, to))
    // A corner never becomes smooth, but its error halves with each cut.
    if (depth > 0 && error > 1e-11 * size) {
      follow(from, middle, depth - 1)
      follow(middle, to, depth - 1)
    } else {
      append(from, middle, first)
      append(middle, to, second)
    }
  }
  for (let i = 0; i < parts; i++) follow(at(i), at(i + 1), 30)
  if (!pieces.length) throw new RangeError('The curve does not move')
  return pieces
}

/** The length of a short piece, from chords of a half and of the whole. The
 * error of a chord goes with the cube of the step, so this removes most of it. */
function pieceLength(path: Path<Point>, from: number, to: number): number {
  const p = path.evaluate(from)
  const q = path.evaluate(from + (to - from) / 2)
  const r = path.evaluate(to)
  return (4 * (distance(p, q) + distance(q, r)) - distance(p, r)) / 3
}
