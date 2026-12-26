import type { Range } from '../domain.ts'
import { differential, type Formula } from '../functions/index.ts'
import type { Vector } from '../continuation/rows.ts'
import { correct, distance, equations, whereDefined } from './equations.ts'
import { onSheet, type LocalChart, type Growth, type Stop } from './grow.ts'
import { joinCharts } from './join.ts'
import { reportOn, type Report } from './report.ts'
import { growToRims } from './rim.ts'
import { signChanges } from './scan.ts'
import { checkSpacing, spacingAt, type Local, type Spacing } from './spacing.ts'
import { curvatureOf, tangentFrame, type Curvature } from './tangent.ts'

export type Point = readonly number[] | Vector

export interface GrowOptions extends Spacing {
  /** Stop after placing this many charts. Default 100 000. */
  readonly limit?: number
}

export interface SurfaceMesh {
  /** Vertex coordinates in order, as many per vertex as the formula has inputs. */
  readonly x: Float64Array
  readonly faces: Uint32Array
  readonly report: Report
}

export interface Atlas {
  readonly charts: readonly LocalChart[]
  /** Places growth could not continue past, even at the finest spacing. */
  readonly stops: readonly Stop[]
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
export function implicitSurface(
  F: Formula,
  { inside }: { inside?: Formula } = {},
): ImplicitSurface {
  const n = F.source.size
  if (F.target.size !== n - 2)
    throw new TypeError('A surface needs two fewer equations than unknowns')
  if (inside && inside.source !== F.source)
    throw new TypeError('The region uses different coordinates')
  if (inside && inside.target.size !== 1)
    throw new TypeError('Expected one function for the region')

  const rows = equations(F)
  const bend = curvatureOf(F)
  const local: Local = {
    F: rows,
    region: inside && equations(inside),
    frame: p => tangentFrame(rows(p)),
    curvature: (p, frame) => bend(p, rows(p), frame),
    gradient: F.target.size === 1 ? equations(differential(F)) : undefined,
  }
  const isInside = (p: Vector) => !local.region || local.region(p)[0]!.value < 0

  function coordinates(p: Point) {
    if (p.length !== n || !p.every(Number.isFinite))
      throw new RangeError(`Expected ${n} finite coordinates`)
    return Float64Array.from(p)
  }

  function project(p: Point) {
    const point = correct(coordinates(p), 1, rows)
    if (!point) throw new RangeError(`No surface point found near (${p.join(', ')})`)
    return point
  }

  /** A chart at a seed, or the reason there cannot be one. */
  function seedChart(p: Point, sizes: Required<Spacing>): LocalChart | Stop {
    const seed = coordinates(p)
    const point = correct(seed, sizes.spacing, rows)
    if (!point) return { reason: 'lost', point: seed }
    if (!isInside(point)) throw new RangeError(`Seed (${point.join(', ')}) is outside the region`)
    const frame = local.frame(point)
    const spacing = frame && spacingAt(local, point, frame, sizes)
    return spacing ? { point, frame, spacing, rim: false } : { reason: 'sharp', point }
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
      const frame = local.frame(point)
      if (!frame) throw new RangeError(`The surface is singular at (${point.join(', ')})`)
      return local.curvature(point, frame)
    },

    grow(seeds, options) {
      const sizes = checkSpacing(options)
      const { limit = 100_000 } = options
      if (!(Number.isSafeInteger(limit) && limit > 0))
        throw new RangeError('Expected a positive chart limit')
      const starts: LocalChart[] = []
      const failed: Stop[] = []
      for (const seed of seeds) {
        const start = seedChart(seed, sizes)
        if ('frame' in start) starts.push(start)
        else failed.push(start)
      }
      if (!starts.length) {
        const reasons = failed.map(({ reason, point }) => `${reason} at (${point.join(', ')})`)
        throw new RangeError(`No usable seed. ${reasons.join(', ')}`)
      }
      const growth = growToRims(local, starts, sizes, limit)
      return atlas({ ...growth, stops: [...growth.stops, ...failed] })
    },
  }

  function atlas(growth: Growth): Atlas {
    const { charts, stops, limited } = growth
    return {
      charts,
      stops,
      limited,
      missed: points =>
        points.filter(q => {
          const frame = whereDefined(() => local.frame(q))
          return (
            !frame ||
            !charts.some(c => distance(c.point, q) < 1.2 * c.spacing && onSheet(c, q, frame))
          )
        }),
      mesh() {
        const faces = joinCharts(rows, charts)
        const x = new Float64Array(n * charts.length)
        charts.forEach(({ point }, i) => x.set(point, n * i))
        return {
          x,
          faces: Uint32Array.from(faces.flat()),
          report: reportOn(rows, local.gradient, growth, faces),
        }
      },
    }
  }
}
