import { dot, type Vector } from '../continuation/rows.ts'
import { along, correct, distance, plane, whereDefined } from './equations.ts'
import { neighbors } from './neighbors.ts'
import { spacingFor, type Local, type Spacing } from './spacing.ts'
import { agreement, type Frame } from './tangent.ts'

/** A point of the surface with a tangent frame, standing for the disk around it. */
export interface Chart {
  readonly point: Vector
  readonly frame: Frame
  /** Distance wanted to the neighbouring charts. */
  readonly spacing: number
  /** Whether it lies on the edge of the region. */
  readonly rim: boolean
}

/** Why growth could not continue past a point.
 * - `sharp`: the surface bends too fast for the finest spacing
 * - `turned`: the tangent plane jumped, as when crossing onto another sheet
 * - `crowded`: another sheet is closer than the spacing
 * - `lost`: no nearby solution was found, or the formula is undefined there
 * - `rim`: the edge of the region could not be followed */
export type StopReason = 'sharp' | 'turned' | 'crowded' | 'lost' | 'rim'

export interface Stop {
  readonly reason: StopReason
  readonly point: Vector
}

export interface Growth {
  readonly charts: Chart[]
  readonly stops: Stop[]
  /** Surface points just outside the region, where growth crossed its edge. */
  readonly exits: Vector[]
  readonly limited: boolean
}

// Accepted charts keep this fraction of the spacing between them. A step has
// length one spacing, so hexagonal neighbours fit and nothing much closer does.
const separation = 0.87
const directions = 12
// Spacings differ by at most this fraction of the distance between charts.
// Otherwise a wide chart beside a sharp bend would hide it.
const grading = 0.5

/** Whether the surface point q, with its own frame, is on the piece of surface
 * seen by the chart. A point on another sheet rises steeply from the tangent
 * plane or, on the next sheet of F = 0, has its normal reversed. */
export function onSheet({ point, frame, spacing }: Chart, q: Vector, frameAtQ: Frame) {
  if (agreement(frame, frameAtQ) <= 0) return false
  const d = along(q, point, -1)
  const square = dot(d, d)
  const height = Math.sqrt(Math.max(0, square - dot(d, frame.e) ** 2 - dot(d, frame.f) ** 2))
  // Closer than this, the direction of d is only rounding error.
  return height <= 0.5 * Math.sqrt(square) + 1e-6 * spacing
}

/** Advance from every chart in turn, in a fan of tangent directions, until no
 * step finds uncovered surface. */
export function growCharts(local: Local, seeds: readonly Chart[], sizes: Required<Spacing>, limit: number): Growth {
  const charts: Chart[] = []
  const exits: Vector[] = []
  const stops = new Map<number, Stop[]>()
  const nearby = neighbors(sizes.spacing)
  let limited = false
  // Charts whose fans are still to be tried, in order.
  const waiting = new Set<number>()

  function add(chart: Chart) {
    nearby.insert(chart.point, charts.length)
    waiting.add(charts.length)
    charts.push(chart)
  }

  function shrink(index: number, spacing: number) {
    charts[index] = { ...charts[index]!, spacing }
    waiting.add(index)
  }

  /** Whether an existing chart leaves no room for one at q. */
  function occupied(q: Vector, frame: Frame, spacing: number) {
    let crowded = false
    for (const index of nearby.near(q)) {
      const chart = charts[index]!
      if (distance(chart.point, q) >= (separation * (spacing + chart.spacing)) / 2) continue
      if (onSheet(chart, q, frame)) return 'covered'
      crowded = true
    }
    return crowded ? 'crowded' : undefined
  }

  /** Limit the spacing at q by that of its neighbours, and theirs by the
   * spacing wanted at q. A neighbour made smaller gets another turn. */
  function grade(q: Vector, wanted: number) {
    let spacing = wanted
    for (const index of nearby.near(q)) {
      const chart = charts[index]!
      const slack = grading * distance(chart.point, q)
      spacing = Math.min(spacing, chart.spacing + slack)
      if (chart.spacing > 1.05 * (wanted + slack)) shrink(index, wanted + slack)
    }
    return spacing
  }

  /** A quick test that saves most corrections. */
  function alreadyCovered(guess: Vector, frame: Frame) {
    return nearby.near(guess).some((index) => {
      const chart = charts[index]!
      return distance(chart.point, guess) < 0.4 * chart.spacing && agreement(chart.frame, frame) > 0
    })
  }

  function step(parent: Chart, direction: Vector, length: number): StopReason | undefined {
    const guess = along(parent.point, direction, length)
    if (alreadyCovered(guess, parent.frame)) return undefined
    const { e, f } = parent.frame
    const point = correct(guess, length, local.F, plane(guess, e), plane(guess, f))
    if (!point || distance(point, guess) > 0.4 * length) return 'lost'
    const frame = local.frame(point)
    if (!frame || agreement(frame, parent.frame) < Math.cos(2 * sizes.turn)) return 'turned'
    if (local.region && local.region(point)[0]!.value >= 0) {
      exits.push(point)
      return undefined
    }
    const wanted = spacingFor(local.curvature(point, frame).largest, sizes)
    if (!wanted) return 'sharp'
    const spacing = grade(point, wanted)
    const state = occupied(point, frame, spacing)
    if (state === 'crowded') return 'crowded'
    if (state === 'covered') return undefined
    limited = charts.length >= limit
    if (!limited) add({ point, frame, spacing, rim: false })
    return undefined
  }

  function attempt(parent: Chart, direction: Vector, length: number) {
    const result = whereDefined(() => ({ reason: step(parent, direction, length) }))
    return result ? result.reason : 'lost'
  }

  /** Step in every direction. The curvature at a chart does not foresee a sharp
   * bend just ahead, so a chart whose steps fail becomes smaller and gets
   * another turn, down to the finest spacing. */
  function advance(index: number) {
    const chart = charts[index]!
    const { point, frame, spacing } = chart
    function direction(turn: number) {
      const angle = 2 * Math.PI * turn
      return along(frame.e.map((x) => x * Math.cos(angle)), frame.f, Math.sin(angle))
    }

    const failed: Stop[] = []
    // Turning each fan a little avoids symmetric four-way ties when joining.
    const tilt = 0.014 * Math.sin(7 * index)
    for (let k = 0; k < directions; k++) {
      const v = direction(k / directions + tilt)
      const reason = attempt(chart, v, spacing)
      if (reason) failed.push({ reason, point: along(point, v, spacing) })
    }
    // Steps of one length can leave a small gap between three charts. Look for
    // bare spots a little farther out.
    for (let k = 0; k < 2 * directions; k++) {
      const v = direction(k / (2 * directions) + tilt)
      const spot = along(point, v, 1.25 * spacing)
      if (!occupied(spot, frame, spacing)) attempt(chart, v, 1.25 * spacing)
    }

    const smaller = charts[index]!.spacing / 1.5
    if (failed.length && smaller >= sizes.finest) shrink(index, smaller)
    else stops.set(index, failed)
  }

  // Rim charts come first and are all kept. Other seeds may be covered already.
  const blocked: Stop[] = []
  for (const seed of seeds) {
    const state = seed.rim ? undefined : occupied(seed.point, seed.frame, seed.spacing)
    if (!state) add(seed)
    if (state === 'crowded') blocked.push({ reason: 'crowded', point: seed.point })
  }
  for (const index of waiting) {
    if (limited) break
    waiting.delete(index)
    advance(index)
  }
  return { charts, stops: [...blocked, ...[...stops.values()].flat()], exits, limited }
}
