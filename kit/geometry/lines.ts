import { readPath } from 'kit/paths'
import type { MeshPoint, TriangleMesh } from 'kit/mesh-fields'
import type { Pair, Triple } from '../math/domain.ts'

export interface Segment {
  readonly a: number
  readonly b: number
  readonly start: MeshPoint
  readonly end: MeshPoint
}

/** Cancel the two orientations of an interior edge, including level edges. */
export function edges() {
  const pending = new Map<string, Segment>()
  function add(s: Segment) {
    const { a, b } = s
    if (pending.delete(b + ':' + a)) return
    const key = a + ':' + b
    if (pending.has(key)) throw new RangeError('Inconsistent edge orientation')
    pending.set(key, s)
  }
  return { add, segments: () => [...pending.values()] }
}

function line(segments: Segment[], position: (i: number) => Triple) {
  const ids = [segments[0]!.a, ...segments.map(s => s.b)]
  const closed = ids[0] === ids.at(-1)
  const points = ids.map(position)
  const parameters = points.map((_, i) => i)
  const path = readPath({ version: 1, closed, points, parameters, breaks: [] }, 3)
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const [x, y, z] = points[i - 1]!,
      [u, v, w] = points[i]!
    length += Math.hypot(x - u, y - v, z - w)
  }
  // A single mesh vertex may have different coordinates on neighboring faces.
  // Duplicate the point and break the chart stroke at each such seam.
  function inChart(coordinates: (p: MeshPoint) => Pair) {
    const uv: Pair[] = [],
      breaks: number[] = []
    for (const edge of segments) {
      const start = coordinates(edge.start),
        last = uv.at(-1)
      if (!last || last[0] !== start[0] || last[1] !== start[1]) {
        if (last) breaks.push(uv.length)
        uv.push(start)
      }
      uv.push(coordinates(edge.end))
    }
    const loop =
      closed && !breaks.length && uv[0]![0] === uv.at(-1)![0] && uv[0]![1] === uv.at(-1)![1]
    return readPath(
      { version: 1, closed: loop, points: uv, parameters: uv.map((_, i) => i), breaks },
      2,
    )
  }
  return { path, length, inChart, segments }
}

/** Join by incidence only. Stop at a branch instead of choosing a continuation. */
export function join(segments: Segment[], position: (i: number) => Triple) {
  const outgoing = new Map<number, Segment[]>(),
    incoming = new Map<number, number>()
  for (const edge of segments) {
    const out = outgoing.get(edge.a) ?? []
    out.push(edge)
    outgoing.set(edge.a, out)
    incoming.set(edge.b, (incoming.get(edge.b) ?? 0) + 1)
  }
  const regular = (i: number) => incoming.get(i) === 1 && outgoing.get(i)?.length === 1
  const remaining = new Set(segments)
  const lines: ReturnType<typeof line>[] = []
  function walk(edge: Segment) {
    const chain: Segment[] = []
    while (remaining.delete(edge)) {
      chain.push(edge)
      if (!regular(edge.b)) break
      edge = outgoing.get(edge.b)![0]!
    }
    if (chain.length) lines.push(line(chain, position))
  }
  for (const edge of segments) if (!regular(edge.a)) walk(edge)
  for (const edge of remaining) walk(edge)
  return lines
}

export const unit: readonly Triple[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

/** All oriented boundary components of a consistently wound triangle mesh. */
export function boundary(mesh: TriangleMesh) {
  const { x, faces } = mesh.geometry(),
    border = edges()
  for (let f = 0; f < mesh.triangles; f++) {
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3
      border.add({
        a: faces[3 * f + j]!,
        b: faces[3 * f + k]!,
        start: mesh.point(f, unit[j]!),
        end: mesh.point(f, unit[k]!),
      })
    }
  }
  return join(border.segments(), i => [x[3 * i]!, x[3 * i + 1]!, x[3 * i + 2]!])
}
