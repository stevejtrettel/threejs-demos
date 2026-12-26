import { trace, type Pair, type V as Point } from '../intersection/trace.ts'
import {
  growFrom,
  shift,
  dist2,
  type Sizing,
  type Chart,
  type V,
  type System,
} from '../atlas/solve.ts'
import { triangulate } from '../atlas/mesh.ts'
import { orthogonal } from '../_shared/equations/rows.ts'
import { connectivity } from 'kit/mesh'
import { triangleMesh } from 'kit/mesh-fields'
import { cross } from './grid.ts'
import type { Raw } from './cubic.ts'

export function project(pair: Pair, p: V, rim = true) {
  for (let k = 0; k < 12; k++) {
    const rows = orthogonal(rim ? pair.map(f => f(p as Point)) : [pair[0](p as Point)])
    if (!rows) break
    if (rows.every(([f]) => Math.abs(f) < 1e-13)) return p
    for (const [f, w] of rows) p = shift(p, w, -f)
  }
  throw Error('Constraint correction failed')
}
const unit = (v: V) => v.map(x => x / Math.hypot(...v))
export function sampleLoop(pair: Pair, seed: Point, h: number) {
  const { samples, ends } = trace(pair, seed, { step: h / 5, budget: 30000 })
  if (ends[0] !== 'closed') throw Error('Expected one closed intersection')
  const s = [0]
  for (let i = 1; i < samples.length; i++)
    s.push(s[i - 1]! + Math.sqrt(dist2(samples[i - 1]!.p, samples[i]!.p)))
  const length = s.at(-1)!,
    count = Math.round(length / h)
  if (count < 8) throw Error('Loop underresolved')
  let j = 0
  return Array.from({ length: count }, (_, i) => {
    const t = (length * i) / count
    while (s[j + 1]! < t) j++
    const a = samples[j]!.p,
      b = samples[j + 1]!.p
    return project(pair, shift(a, shift(b, a, -1), (t - s[j]!) / (s[j + 1]! - s[j]!)))
  })
}
export function boundaryFirst(pair: Pair, seed: Point, h: number, sizing?: Sizing): Raw {
  const loop = sampleLoop(pair, seed, h)
  const initial: Chart[] = loop.map(p => {
    const n = pair[0](p as Point)[1],
      m = pair[1](p as Point)[1]
    // n × (n × m) points toward decreasing G within the tangent plane.
    const tangent = unit(cross(n, m))
    return { p, frame: [tangent, unit(cross(n, tangent))], parent: -1 }
  })
  const system: System = p => [pair[0](p as Point)]
  const { charts, limited, spacing } = growFrom(
    system,
    initial,
    h,
    90000,
    p => pair[1](p as Point)[0] < 0,
    sizing,
  )
  if (limited) throw Error('Chart budget exhausted')
  const { faces } = triangulate(system, charts, h, sizing ? spacing : undefined)
  const C = connectivity(
    triangleMesh({
      x: Float64Array.from(charts.flatMap(c => c.p)),
      faces: new Uint32Array(faces.flat()),
    }),
  )
  const rims = C.loops()
  if (rims.length !== 1 || rims[0]!.length !== loop.length) throw Error('Unexpected loop')
  // The exterior halfedges run opposite to the traced direction.
  for (let i = 0; i < loop.length; i++) {
    const k = C.find((i + 1) % loop.length, i)
    if (k === undefined || C.face(k) !== undefined) throw Error('Lost rim edge')
  }
  return { points: charts.map(c => c.p), faces }
}
