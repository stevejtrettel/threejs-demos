import type { MeshPoint, TriangleMesh } from 'kit/mesh-fields'
import { readPath } from 'kit/paths'
import type { Pair, Triple } from '../math/domain.ts'

/** An edge from vertex a to vertex b, and its ends as points of a face. */
export interface Segment {
  readonly a: number
  readonly b: number
  readonly start: MeshPoint
  readonly end: MeshPoint
}

/** The weights of the corners of a face. */
export const unit: readonly Triple[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

/** A sum of oriented edges. Two faces go along a common edge in opposite
 * directions and these cancel, which leaves the boundary of the faces. */
export function boundaryChain() {
  const edges = new Map<string, Segment>()
  function add(edge: Segment) {
    const { a, b } = edge
    if (edges.delete(b + ':' + a)) return
    const key = a + ':' + b
    if (edges.has(key)) throw new RangeError('Inconsistent edge orientation')
    edges.set(key, edge)
  }
  return { add, segments: () => [...edges.values()] }
}

/** The boundary curves of a mesh whose faces are consistently oriented. */
export function boundary(mesh: TriangleMesh) {
  const { x, faces } = mesh.geometry()
  const border = boundaryChain()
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

/** Join edges end to end into lines. Only shared vertices count. Two sheets can
 * pass through the same point of space without being connected there. Where more
 * than two edges meet, the lines end, since there is no right way to go on. */
export function join(segments: readonly Segment[], position: (i: number) => Triple) {
  const outgoing = new Map<number, Segment[]>()
  const incoming = new Map<number, number>()
  for (const edge of segments) {
    const others = outgoing.get(edge.a)
    if (others) others.push(edge)
    else outgoing.set(edge.a, [edge])
    incoming.set(edge.b, (incoming.get(edge.b) ?? 0) + 1)
  }
  const passesThrough = (i: number) => incoming.get(i) === 1 && outgoing.get(i)?.length === 1

  const remaining = new Set(segments)
  const lines: ReturnType<typeof line>[] = []
  function follow(edge: Segment) {
    const chain: Segment[] = []
    while (remaining.delete(edge)) {
      chain.push(edge)
      if (!passesThrough(edge.b)) break
      edge = outgoing.get(edge.b)![0]!
    }
    if (chain.length) lines.push(line(chain, position))
  }
  for (const edge of segments) if (!passesThrough(edge.a)) follow(edge)
  // Only loops are left.
  for (const edge of remaining) follow(edge)
  return lines
}

function line(segments: Segment[], position: (i: number) => Triple) {
  const vertices = [segments[0]!.a, ...segments.map(edge => edge.b)]
  const closed = vertices[0] === vertices.at(-1)
  const points = vertices.map(position)
  const path = readPath(numbered(points, closed), 3)
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const [x, y, z] = points[i - 1]!
    const [u, v, w] = points[i]!
    length += Math.hypot(x - u, y - v, z - w)
  }
  const inChart = (coordinates: (p: MeshPoint) => Pair) => chartPath(segments, closed, coordinates)
  return { path, length, inChart, segments }
}

/** The line in a coordinate chart. At a seam of the chart one vertex has different
 * coordinates on the two faces that meet there. Then the path has both points,
 * with a break between them. */
function chartPath(
  segments: readonly Segment[],
  closed: boolean,
  coordinates: (p: MeshPoint) => Pair,
) {
  const points: Pair[] = []
  const breaks: number[] = []
  for (const { start, end } of segments) {
    const p = coordinates(start)
    const last = points.at(-1)
    if (!last) points.push(p)
    else if (!equal(last, p)) breaks.push(points.push(p) - 1)
    points.push(coordinates(end))
  }
  const stillClosed = closed && !breaks.length && equal(points[0]!, points.at(-1)!)
  return readPath(numbered(points, stillClosed, breaks), 2)
}

function equal(p: Pair, q: Pair) {
  return p[0] === q[0] && p[1] === q[1]
}

/** A path whose parameter is the number of the point. */
function numbered(points: readonly (Pair | Triple)[], closed: boolean, breaks: number[] = []) {
  return { version: 1, closed, points, parameters: points.map((_, i) => i), breaks }
}
