import type { Range } from '../domain.ts'
import { differential, type Formula } from '../functions/index.ts'
import type { Vector } from '../continuation/rows.ts'
import { correct, distance, equations } from './equations.ts'
import { growCharts, onSheet, type Chart, type Growth } from './grow.ts'
import { joinCharts, type Face } from './join.ts'
import { reportOn, type Report } from './report.ts'
import { traceRim } from './rim.ts'
import { signChanges } from './scan.ts'
import { checkSpacing, spacingFor, type Local, type Spacing } from './spacing.ts'
import { curvatureOf, tangentFrame, type Curvature } from './tangent.ts'

export type Point = readonly number[] | Vector

export interface GrowOptions extends Spacing {
  /** Most charts to place before giving up. Default 100 000. */
  readonly limit?: number
}

export interface SurfaceMesh {
  /** Vertex coordinates in order, as many per vertex as the formula has inputs. */
  readonly x: Float64Array
  readonly faces: Uint32Array
  readonly report: Report
}

export interface Atlas {
  readonly charts: readonly Chart[]
  readonly stops: Growth['stops']
  readonly limited: boolean
  /** Those of the given surface points that no chart covers. */
  missed(points: readonly Vector[]): Vector[]
  /** Join neighbouring charts into triangles. */
  mesh(): SurfaceMesh
}

export interface ImplicitSurface {
  /** Find points of the surface in a box by sampling the formula on a grid. */
  scan(box: readonly Range[], cells: number): Vector[]
  /** The nearby surface point reached by shortest Newton steps. */
  project(p: Point): Vector
  /** Curvature at a point of the surface. */
  curvature(p: Point): Curvature
  /** Cover everything that can be reached from the seeds. */
  grow(seeds: readonly Point[], options: GrowOptions): Atlas
}

/** The surface F = 0, for a formula with two fewer outputs than inputs. With
 * `inside`, only the part where that scalar formula is negative. Triangles wind
 * counterclockwise seen from the side where F is positive. */
export function implicitSurface(F: Formula, { inside }: { inside?: Formula } = {}): ImplicitSurface {
  const n = F.source.size
  if (F.target.size !== n - 2) throw new TypeError('A surface needs two fewer equations than unknowns')
  if (inside && inside.source !== F.source) throw new TypeError('The region uses different coordinates')
  if (inside && inside.target.size !== 1) throw new TypeError('Expected one function for the region')

  const rows = equations(F)
  const bend = curvatureOf(F)
  const local: Local = {
    F: rows,
    region: inside && equations(inside),
    frame: (p) => tangentFrame(rows(p)),
    curvature: (p, frame) => bend(p, rows(p), frame),
  }
  const gradient = F.target.size === 1 ? equations(differential(F)) : undefined
  const isInside = (p: Vector) => !local.region || local.region(p)[0]!.value < 0

  function project(p: Point) {
    const guess = Float64Array.from(p)
    if (guess.length !== n || !guess.every(Number.isFinite)) throw new RangeError(`Expected ${n} finite coordinates`)
    const point = correct(guess, 1, rows)
    if (!point) throw new RangeError(`No surface point found near (${guess.join(', ')})`)
    return point
  }

  function regularFrame(point: Vector) {
    const frame = local.frame(point)
    if (!frame) throw new RangeError(`The surface is singular at (${point.join(', ')})`)
    return frame
  }

  function seedChart(p: Point, sizes: Required<Spacing>): Chart {
    const point = project(p)
    if (!isInside(point)) throw new RangeError(`Seed (${point.join(', ')}) is outside the region`)
    const frame = regularFrame(point)
    const spacing = spacingFor(local.curvature(point, frame).largest, sizes)
    if (!spacing) throw new RangeError(`The surface bends too fast for the finest spacing at (${point.join(', ')})`)
    return { point, frame, spacing, rim: false }
  }

  return {
    project,

    scan(box, cells) {
      if (F.target.size !== 1) throw new TypeError('Scanning needs a single equation')
      if (box.length !== n) throw new RangeError(`Expected ${n} intervals`)
      return signChanges(rows, box, cells).filter(isInside)
    },

    curvature(p) {
      const point = project(p)
      return local.curvature(point, regularFrame(point))
    },

    grow(seeds, options) {
      const sizes = checkSpacing(options)
      const { limit = 100_000 } = options
      if (!(Number.isSafeInteger(limit) && limit > 0)) throw new RangeError('Expected a positive chart limit')
      const starts = seeds.map((seed) => seedChart(seed, sizes))
      if (!starts.length) throw new RangeError('Expected at least one seed')
      return atlas(growToRims(local, starts, sizes, limit))
    },
  }

  function atlas(growth: Growth): Atlas {
    const { charts, stops, limited } = growth
    return {
      charts,
      stops,
      limited,
      missed: (points) =>
        points.filter((q) => !charts.some((c) => distance(c.point, q) < 1.2 * c.spacing && onSheet(c, q))),
      mesh() {
        const faces = joinCharts(rows, charts)
        const x = new Float64Array(n * charts.length)
        charts.forEach(({ point }, i) => x.set(point, n * i))
        return { x, faces: Uint32Array.from(faces.flat()), report: reportOn(rows, gradient, growth, faces) }
      },
    }
  }
}

export type { Face }

/** Growth has to start from the edge of the region for triangles to end there
 * neatly, but the edge is only discovered by growing. So grow, trace each new
 * loop that was crossed, and start again from the loops. */
function growToRims(local: Local, seeds: readonly Chart[], sizes: Required<Spacing>, limit: number): Growth {
  const { region } = local
  const rims: Chart[][] = []
  const untraced: Vector[] = []
  for (;;) {
    const growth = growCharts(local, [...rims.flat(), ...seeds], sizes, limit)
    if (!region) return growth
    const known = rims.length
    for (const exit of growth.exits) {
      const start = correct(exit, sizes.spacing, local.F, region)
      if (!start || isNear(start, rims.flat())) continue
      if (untraced.some((p) => distance(p, start) < sizes.spacing)) continue
      const loop = traceRim(local, region, start, sizes)
      if (loop) rims.push(loop)
      else untraced.push(start)
    }
    if (rims.length === known || growth.limited) {
      const lost = untraced.map((point) => ({ reason: 'rim' as const, point }))
      return { ...growth, stops: [...growth.stops, ...lost] }
    }
  }
}

function isNear(p: Vector, charts: readonly Chart[]) {
  return charts.some((chart) => distance(chart.point, p) < 0.75 * chart.spacing)
}
