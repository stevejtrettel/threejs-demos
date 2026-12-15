import { linkage, type Edge, type Graph } from './graph.ts'

// K_{2,2,2}. Vertices i and i+3 are opposite. Pin one triangular face.
const octahedron: Edge[] = []
for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (j !== i + 3) octahedron.push([i, j])

export function octa(kind: 'bricard' | 'locked' | 'generic' = 'bricard'): Graph {
  const face = [
    [1, 0.2, 0.3],
    [-0.3, 1.3, 0.8],
    [0.4, -0.7, 1.6],
  ]
  const opposite = face.map(([x, y, z]) => [-x!, -y!, z!])
  if (kind === 'generic') opposite[0]![0]! += 0.013
  const points =
    kind === 'locked'
      ? [
          [1, 0.1, 0],
          [-0.1, 1, 0],
          [0.2, 0.2, 1],
          [-1, -0.1, 0],
          [0.3, -1, 0],
          [0.1, -0.2, 0],
        ]
      : [...face, ...opposite]
  return { points, pins: [0, 1, 2], bars: octahedron }
}

// Six independently measured legs suspend a rigid octahedral frame.
// The leg lengths are inputs. Only the twelve frame edges are fixed.
export function platform() {
  const top = [
    [1, 0, 2],
    [0, 1, 2],
    [0, 0, 2.6],
    [-1, 0, 2],
    [0, -1, 2],
    [0, 0, 1.4],
  ]
  const anchors = [
    [1.6, 0.9, 0],
    [-0.8, 1.8, 0],
    [-1.6, 0.5, 0],
    [-1.3, -1.3, 0],
    [1.2, -1.5, 0],
    [1.8, -0.6, 0],
  ]
  const legs: Edge[] = anchors.map((_, i) => [i, i + 6])
  const graph = { points: [...top, ...anchors], pins: [6, 7, 8, 9, 10, 11], bars: octahedron }
  const model = linkage(graph)
  const drivers = model.distances(legs)
  return { graph, legs, model, drivers }
}

// Ring of triangles sharing hinges, braced between nonadjacent tips.
// Deliberately perturb positions to break regular-polygon coincidences.
export function web(n = 16): Graph {
  if (!Number.isInteger(n) || n < 8 || n % 2) throw new RangeError('Expected even ring size >= 8')
  const points: number[][] = [],
    bars: Edge[] = []
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n,
      r = 1 + 0.12 * Math.sin(5.2 * i)
    points.push([r * Math.cos(a), r * Math.sin(a)])
    const j = (i + 1) % n
    bars.push([i, j], [i, n + i], [j, n + i])
  }
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * (i + 0.4)) / n,
      r = 1.6 + 0.15 * Math.cos(7.1 * i)
    points.push([r * Math.cos(a), r * Math.sin(a)])
    if (i < n - 6) bars.push([n + i, n + ((i + Math.floor(n / 3)) % n)])
  }
  return { points, pins: [0, n / 2], bars }
}

// Identify the moving face of each Bricard cell with the first face of the
// next. A half turn about a different line creates each opposite triangle.
// Long braces couple non-neighbouring faces. No cell motion is prescribed.
export function coupled(count = 8): Graph {
  if (!Number.isInteger(count) || count < 3) throw new RangeError('Expected at least three cells')
  const points: number[][] = [
    [1, 0.2, 0.3],
    [-0.3, 1.3, 0.8],
    [0.4, -0.7, 1.6],
  ]
  const bars: Edge[] = []
  for (let i = 0; i < count; i++) {
    const base = 3 * i
    const axis = [0.3 * Math.cos(1.5 * i), 0.4 * Math.sin(1.5 * i), 1]
    const unit = axis.map((x) => x / Math.hypot(...axis))
    const center = [1.1 * (i + 0.5), 0.24 * Math.sin(i * 2), 0.8]
    for (let j = 0; j < 3; j++) {
      const p = points[base + j]!
      const t = unit.reduce((s, u, k) => s + u * (p[k]! - center[k]!), 0)
      points.push(p.map((x, k) => 2 * (center[k]! + t * unit[k]!) - x))
    }
    for (const [a, b] of octahedron) if (!i || b >= 3) bars.push([base + a, base + b])
    if (i >= 2) bars.push([base - 6 + (i % 3), base + 3 + ((i + 1) % 3)])
  }
  return { points, pins: [0, 1, 2], bars }
}
