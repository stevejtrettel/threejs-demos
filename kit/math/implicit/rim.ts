import { dot, type Vector } from '../continuation/rows.ts'
import { along, correct, distance, plane, whereDefined, type Equations } from './equations.ts'
import { growCharts, type LocalChart, type Growth } from './grow.ts'
import { spacingAt, type Local, type Spacing } from './spacing.ts'
import type { Frame } from './tangent.ts'

interface Station {
  readonly point: Vector
  readonly tangent: Vector
  readonly frame: Frame
  /** Spacing wanted here, not counting the bending of the curve. */
  readonly spacing: number
}

/** Follow the curve F = 0, G = 0 once around from a point on it and place
 * charts evenly along it. The region G < 0 lies to the left. Undefined if the
 * curve does not close, touches the surface tangentially, or bends too fast. */
function traceRim(
  local: Local,
  G: Equations,
  start: Vector,
  sizes: Required<Spacing>,
): LocalChart[] | undefined {
  function station(point: Vector): Station | undefined {
    const frame = local.frame(point)
    if (!frame) return undefined
    const { gradient } = G(point)[0]!
    const a = dot(gradient, frame.e)
    const b = dot(gradient, frame.f)
    const slope = Math.hypot(a, b)
    // The surface is tangent to G = 0, so the curve has no direction.
    if (slope < 1e-6 * Math.sqrt(dot(gradient, gradient))) return undefined
    const spacing = spacingAt(local, point, frame, sizes)
    if (!spacing) return undefined
    const tangent = along(
      frame.e.map(x => (-b / slope) * x),
      frame.f,
      a / slope,
    )
    return { point, tangent, frame, spacing }
  }

  function step(from: Station, length: number) {
    const guess = along(from.point, from.tangent, length)
    const point = correct(guess, length, local.F, G, plane(guess, from.tangent))
    const next = point && station(point)
    if (
      !next ||
      distance(next.point, guess) > 0.15 * length ||
      dot(next.tangent, from.tangent) < 0.98
    )
      return undefined
    return next
  }

  const first = station(start)
  if (!first) return undefined
  const path = [first]
  // Position along the curve, counted in chart spacings.
  const count = [0]
  function append(next: Station) {
    const last = path.at(-1)!
    const length = distance(last.point, next.point)
    const bend = distance(last.tangent, next.tangent) / length
    const spacing = Math.min(last.spacing, next.spacing, sizes.turn / bend)
    path.push(next)
    count.push(count.at(-1)! + length / spacing)
    return spacing >= sizes.finest
  }

  let length = first.spacing / 5
  for (let i = 0; i < 100_000; i++) {
    const last = path.at(-1)!
    const home = along(first.point, last.point, -1)
    const ahead = dot(home, last.tangent)
    const closing =
      i > 3 &&
      ahead > 0 &&
      Math.sqrt(dot(home, home)) <= length &&
      dot(last.tangent, first.tangent) > 0.9
    if (closing) return append(first) ? place() : undefined

    const next = step(last, length)
    if (!next) {
      length /= 2
      if (length < 1e-4 * sizes.finest) return undefined
      continue
    }
    if (!append(next)) return undefined
    length = Math.min(next.spacing / 5, 1.3 * length)
  }
  return undefined

  function place(): LocalChart[] | undefined {
    const total = count.at(-1)!
    const n = Math.ceil(total)
    if (n < 6) return undefined
    const charts: LocalChart[] = []
    let j = 0
    for (let i = 0; i < n; i++) {
      const target = (i * total) / n
      while (count[j + 1]! <= target) j++
      const a = path[j]!
      const b = path[j + 1]!
      const t = (target - count[j]!) / (count[j + 1]! - count[j]!)
      const guess = along(a.point, along(b.point, a.point, -1), t)
      const point = correct(guess, a.spacing, local.F, G)
      const at = point && station(point)
      if (!at) return undefined
      const spacing = distance(a.point, b.point) / (count[j + 1]! - count[j]!)
      charts.push({
        point: at.point,
        frame: at.frame,
        spacing: Math.min(sizes.spacing, spacing),
        rim: true,
      })
    }
    return charts
  }
}

/** Growth has to start from the edge of the region for triangles to end there
 * neatly, but the edge is only discovered by growing. So grow, trace each new
 * loop that was crossed, and start again from the loops. */
export function growToRims(
  local: Local,
  seeds: readonly LocalChart[],
  sizes: Required<Spacing>,
  limit: number,
): Growth {
  const { region } = local
  const rims: LocalChart[][] = []
  const untraced: Vector[] = []
  for (;;) {
    const growth = growCharts(local, [...rims.flat(), ...seeds], sizes, limit)
    if (!region) return growth
    const known = rims.length
    for (const exit of growth.exits) {
      const start = correct(exit, sizes.spacing, local.F, region)
      if (!start || isNear(start, rims.flat())) continue
      if (untraced.some(p => distance(p, start) < sizes.spacing)) continue
      const loop = whereDefined(() => traceRim(local, region, start, sizes))
      if (loop) rims.push(loop)
      else untraced.push(start)
    }
    if (rims.length === known || growth.limited) {
      const lost = untraced.map(point => ({ reason: 'rim' as const, point }))
      return { ...growth, stops: [...growth.stops, ...lost] }
    }
  }
}

function isNear(p: Vector, charts: readonly LocalChart[]) {
  return charts.some(chart => distance(chart.point, p) < 0.75 * chart.spacing)
}
