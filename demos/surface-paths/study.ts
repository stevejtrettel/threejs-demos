import { radius as clipRadius } from '../clebsch/cubic.ts'
import { network } from './network.ts'
import { arrivals } from './arrivals.ts'
import {
  type V,
  type Surface,
  shape,
  turn,
  cross,
  dot,
  shift,
  sub,
  distance,
  tau,
  project,
  line,
  ellipsoidUmbilics,
  lineIndex,
} from './geometry.ts'
import { fan, at, disk, transport, through, ray } from './flow.ts'
import { unfold, crossings } from './front.ts'
import { metricRay, torusMetric, torusPoint } from './metric.ts'
import type { MeshConnectivity } from 'kit/mesh'
import type { Mesh } from '../ddg/mesh.ts'

export type Options = {
  mode: number
  face: number
  length: number
  angle: number
  count: number
  compare: boolean
  anchors?: number[]
  seed?: number
  position?: number
  junction?: number
  showHit?: boolean
  child?: number
}
export const colors = ['#ffb448', '#73f5fd', '#ff6385', '#fbf8dc', '#cc89ff']
export type Drawing = {
  arrival?: { seeds: number[]; index: number; hits: number }
  paths: { points: V[]; color: number; width: number }[]
  dots: { p: V; color: number; size: number }[]
  stats: Record<string, string>
  note: string
}
const fmt = (x: number) => x.toFixed(4)
const deg = (a: number) => ((a * 360) / tau).toFixed(2) + '°'
let cachedNetwork:
  | { s: Surface; p: V; length: number; count: number; result: ReturnType<typeof network> }
  | undefined
export function study(s: Surface, mesh: Mesh, C: MeshConnectivity, o: Options): Drawing {
  const { mode, face, length, angle, count, compare } = o
  const d: Drawing = { paths: [], dots: [], stats: {}, note: '' }
  const path = (points: V[], color = 0, width = 0.005) => {
    if (points.length > 1) d.paths.push({ points, color, width })
  }
  const dotAt = (p: V, color = 0, size = 0.018) => d.dots.push({ p, color, size })
  const center = (f: number) => {
    const ids = mesh.faces.subarray(3 * f, 3 * f + 3)
    return project(
      s,
      [0, 1, 2].map(j => ids.reduce((sum, i) => sum + mesh.x[3 * i + j]! / 3, 0)),
    )
  }
  const p = center(face),
    q = shape(s, p)
  dotAt(p, 3, 0.024)
  d.stats = { 'Gaussian K': fmt(q.K), 'Principal κ': fmt(q.lo) + ' / ' + fmt(q.hi) }
  if (mode === 6) {
    if (s.name === 'Sphere') {
      if (length >= Math.PI)
        dotAt(
          p.map(x => -x),
          4,
          0.033,
        )
      d.note = 'All headings meet at the antipode at length π. The cut locus is a single point.'
      return d
    }
    if (
      !cachedNetwork ||
      cachedNetwork.s !== s ||
      distance(cachedNetwork.p, p) > 1e-12 ||
      length !== cachedNetwork.length ||
      count !== cachedNetwork.count
    )
      cachedNetwork = { s, p, length, count, result: network(s, p, length, count) }
    const g = cachedNetwork.result
    let rim = 0
    if (compare) for (const points of g.rejected) path(points, 2, 0.003)
    for (const points of g.arcs) {
      path(points, 1, 0.008)
      for (const z of [points[0]!, points.at(-1)!])
        if (!g.hits.some(h => h.p === z)) {
          if (s.name === 'Clebsch cubic' && Math.abs(Math.hypot(...z) - clipRadius) < 0.001) rim++
          dotAt(z, 0, 0.012)
        }
    }
    for (const h of g.hits) dotAt(h.p, 4, 0.023)
    d.stats = {
      'Seeds / traces': g.seeds + ' / ' + g.traces,
      'From junctions': String(g.children),
      'Three arms found': g.degrees.filter(n => n === 3).length + ' / ' + g.hits.length,
      'Arcs / open ends': g.arcs.length + ' / ' + g.ends,
      ...(s.name === 'Clebsch cubic'
        ? { 'Rim / interior ends': rim + ' / ' + (g.ends - rim) }
        : {}),
      'Failed / queued': g.failed + ' / ' + g.remaining,
    }
    d.note =
      (s.name === 'Clebsch cubic'
        ? 'Coverage warning. The default search misses a rim-to-rim candidate even with zero interior ends. '
        : '') +
      (g.remaining ? 'Work limit reached. ' : '') +
      (g.arcs.length
        ? 'Cyan marks candidate cuts, violet marks meetings and gold marks open ends. Try See through.'
        : 'Try more samples or a longer search.') +
      ' Sampled tests can miss branches and shorter paths.'
    return d
  }
  if (mode === 5) return arrivals(s, p, o, d)
  if (mode === 0) {
    const rays = fan(s, p, length, count, angle)
    const heading = turn(q.e, q.f, angle)
    const main = rays[0]!
    for (const [i, r] of rays.entries())
      path(
        r.states.map(z => z.p),
        i ? 0 : 3,
        i ? 0.004 : 0.009,
      )
    d.stats['Reached length'] = rays.filter(r => !r.clipped).length + ' / ' + count
    d.note = 'Gold rays follow the smooth equation. White marks the selected heading.'
    if (compare) {
      const poly = unfold(C, face, heading, length)
      path(poly.path, 2, 0.006)
      dotAt(poly.path.at(-1)!, 2)
      dotAt(main.states.at(-1)!.p, 3)
      d.stats['Mesh stop'] = poly.reason
      if (poly.reason === 'length' && !main.clipped)
        d.stats['Endpoint gap'] = distance(main.states.at(-1)!.p, poly.path.at(-1)!).toExponential(
          2,
        )
      d.note += ' Pink unfolds the triangles from the selected face center.'
      if (s.name === 'Torus') {
        const [x, y, z] = p as [number, number, number],
          r = Math.hypot(x, y)
        const u = Math.atan2(y, x),
          v = Math.atan2(z, r - 0.9)
        const intrinsic = metricRay(
          torusMetric,
          [
            u,
            v,
            dot(heading, [-Math.sin(u), Math.cos(u), 0]) / r,
            dot(heading, [-Math.sin(v) * Math.cos(u), -Math.sin(v) * Math.sin(u), Math.cos(v)]) /
              0.38,
          ],
          length,
        )
        const last = intrinsic.at(-1)!
        d.stats['Metric vs smooth'] = distance(
          torusPoint(last[0], last[1]),
          main.states.at(-1)!.p,
        ).toExponential(2)
      }
    }
  } else if (mode === 1 || mode === 2) {
    const asym = mode === 2
    if (s.name === 'Sphere' || (asym && s.name === 'Ellipsoid')) {
      d.note = asym
        ? 'Positive curvature everywhere. No real asymptotic lines.'
        : 'Every point is umbilic. Neither principal axis is distinguished.'
      return d
    }
    const chosen: V[] = [p]
    // Far apart samples keep the line field legible, even on folded surfaces.
    for (let i = 0; i < 500 && chosen.length < count; i++) {
      const a = center(Math.floor(((i * 0.61803398875 + 0.43) % 1) * C.triangles))
      if (asym && shape(s, a).K >= 0) continue
      if (chosen.every(b => distance(a, b) > 0.22)) chosen.push(a)
    }
    for (const [i, a] of chosen.entries())
      for (const branch of [1, -1]) {
        if (branch === -1 && !compare) continue
        path(line(s, a, asym, branch, length), branch === 1 ? 0 : 1, i ? 0.004 : 0.009)
      }
    if (!asym && s.name === 'Ellipsoid') {
      const poles = ellipsoidUmbilics()
      for (const a of poles) dotAt(a, 2, 0.032)
      d.stats['Umbilics'] = String(poles.length)
      d.stats['Line indices'] = poles.map(a => lineIndex(s, a)?.toFixed(1)).join(' · ')
    }
    d.stats['Traces'] = String(d.paths.length)
    d.note = asym
      ? (q.K >= 0 ? 'No real pair here. Pick the negative-curvature side. ' : '') +
        'Gold and cyan solve II(v,v) = 0. Traces stop at a loss of direction.'
      : 'Gold follows the larger eigenvalue, cyan the smaller. On the ellipsoid pink marks the four umbilics.'
  } else if (mode === 3) {
    const custom = o.anchors
    if (custom && custom.length < 2) {
      d.note = 'Click nearby faces in sequence. Close the path to measure the return angle.'
      return d
    }
    const picked = custom ? through(s, custom.map(center)) : null
    const result = picked
      ? { loop: picked, integral: null, ...transport(s, picked, q.e) }
      : disk(s, p, length, 128, compare ? 1 : 0)
    if (!result) {
      d.note =
        'The loop hit a boundary or passed a conjugate point. Reduce the radius or choose a new center.'
      return d
    }
    const { loop, vectors, integral } = result
    path(loop, 0, 0.007)
    const size = custom ? Math.min(s.step * 10, 0.13) : Math.min(length * 0.36, 0.14)
    const stride = Math.max(1, Math.ceil((loop.length - 1) / 16))
    for (let i = 0; i < loop.length; i++) {
      if (i % stride !== 0 && i !== loop.length - 1) continue
      const a = loop[i]!,
        w = vectors[i]!,
        n = shape(s, a).n
      const b = shift(a, w, size),
        c = shift(b, w, -size * 0.3)
      const color = i === 0 ? 3 : i === loop.length - 1 ? 2 : 1
      path([a, b], color, 0.005)
      const side = cross(n, w)
      path([shift(c, side, size * 0.15), b, shift(c, side, -size * 0.15)], color, 0.005)
    }
    if (integral === null && custom) {
      const closed = custom[0] === custom.at(-1)
      for (const f of custom) dotAt(center(f), 0, 0.012)
      d.stats = {
        Waypoints: String(custom.length),
        'Return angle': closed ? deg(result.angle) : 'open',
      }
      d.note =
        'Click nearby faces to extend the projected path. White starts the path, pink ends it.'
      return d
    }
    if (integral === null) return d
    const residual = result.angle - integral
    d.stats = {
      Transport: deg(result.angle),
      '∫ K dA': deg(integral),
      'Gap mod 360°': deg(Math.abs(Math.atan2(Math.sin(residual), Math.cos(residual)))),
    }
    d.note =
      'Cyan arrows follow the loop. White starts the circuit, pink returns. The integral counts the signed polar disk with multiplicity.'
  } else {
    const rays = fan(s, p, length, count, angle)
    const cuts = compare ? crossings(rays) : []
    let focused = 0,
      gaps = 0,
      budget = 240
    // Resolve rapidly diverging neighbors before connecting the front.
    // Leave a gap rather than drawing a chord through another sheet.
    function join(
      a: (typeof rays)[number],
      b: (typeof rays)[number],
      theta: number,
      span: number,
      depth: number,
    ) {
      if (a.clipped || b.clipped) return
      const x = a.states.at(-1)!,
        y = b.states.at(-1)!
      const width = span * Math.max(Math.abs(x.j), Math.abs(y.j))
      const chord = distance(x.p, y.p)
      const nx = shape(s, x.p).n,
        ny = shape(s, y.p).n
      if (chord < 20 * s.step && width < 24 * s.step && dot(nx, ny) > 0.8) {
        // The angular derivative of exp is J (n × velocity). Use it to
        // interpolate a short front, then project back to the equation.
        const dx = cross(nx, x.v),
          dy = cross(ny, y.v)
        const steps = Math.max(1, Math.ceil(Math.max(width, chord) / (2 * s.step)))
        const points = [x.p]
        for (let j = 1; j < steps; j++) {
          const t = j / steps
          const lerp = shift(x.p, sub(y.p, x.p), t * t * (3 - 2 * t))
          const z = project(
            s,
            shift(shift(lerp, dx, span * x.j * t * (1 - t) ** 2), dy, span * y.j * t * t * (t - 1)),
          )
          if (s.inside && !s.inside(z)) return
          points.push(z)
        }
        path([...points, y.p], 0, 0.009)
      } else if (depth < 8 && budget > 0) {
        budget--
        const mid = ray(s, p, turn(q.e, q.f, theta + span / 2), length)
        join(a, mid, theta, span / 2, depth + 1)
        join(mid, b, theta + span / 2, span / 2, depth + 1)
      } else gaps++
    }
    for (const [i, r] of rays.entries()) {
      const next = rays[(i + 1) % count]!
      if (i % 4 === 0)
        path(
          r.states.map(z => z.p),
          3,
          0.0024,
        )
      join(r, next, angle + (tau * i) / count, tau / count, 0)
      if (r.focus !== null) {
        dotAt(at(r, r.focus), 2, 0.016)
        focused++
      }
      const cut = cuts[i]
      if (cut && !cut.focus) dotAt(cut.p, 1, 0.014)
    }
    d.stats = {
      'First conjugates': focused + ' / ' + count,
      'Front crossings': compare ? String(cuts.filter(c => c && !c.focus).length) : 'off',
      'Unresolved spans': String(gaps),
      'Jacobi J at ray 1': rays[0]!.clipped ? 'rim' : fmt(rays[0]!.states.at(-1)!.j),
    }
    d.note =
      'Gold is the exponential image of a tangent circle. Pink marks the first zeros of J. Cyan marks candidate cuts from intersections at equal travel times.'
  }
  return d
}
