// A surface point is a parent face and barycentric coordinates. Both patches
// inherit the parent triangle's corner order even when local indices differ.
export type XY = [number, number]
export type Tri = [XY, XY, XY]
export type Anchor = { face: number; w: XY }
export type Segment = { face: number; a: XY; b: XY }
export type Sheet = Map<number, Tri>
const delta = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]]
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0]
export function bary([p, q, r]: Tri, x: XY): XY {
  const u = delta(q, p),
    v = delta(r, p),
    d = delta(x, p),
    det = cross(u, v)
  return [cross(d, v) / det, cross(u, d) / det]
}
export function position([p, q, r]: Tri, [u, v]: XY): XY {
  return [0, 1].map((i) => p[i]! * (1 - u - v) + q[i]! * u + r[i]! * v) as XY
}
export function derivative(src: Tri, dst: Tri) {
  const u = delta(src[1], src[0]),
    v = delta(src[2], src[0]),
    det = cross(u, v)
  const a = delta(dst[1], dst[0]),
    b = delta(dst[2], dst[0])
  return [0, 1].map(
    (i) => [(a[i]! * v[1] - b[i]! * u[1]) / det, (b[i]! * u[0] - a[i]! * v[0]) / det] as XY,
  ) as [XY, XY]
}
export function locate(sheet: Sheet, x: XY): Anchor | undefined {
  for (const [face, t] of sheet) {
    const w = bary(t, x)
    if (w[0] >= -1e-10 && w[1] >= -1e-10 && w[0] + w[1] <= 1 + 1e-10) return { face, w }
  }
}
// Clip the entire linear pointer segment to every intersected face.
// Independent intervals avoid bridges across holes and exits from overlap.
export function split(sheet: Sheet, x: XY, y: XY): Segment[] {
  const hits: { face: number; lo: number; hi: number; start: XY; end: XY }[] = []
  for (const [face, t] of sheet) {
    const start = bary(t, x),
      end = bary(t, y)
    let lo = 0,
      hi = 1
    for (let i = 0; i < 3; i++) {
      const a = i === 2 ? 1 - start[0] - start[1] : start[i]!
      const b = i === 2 ? 1 - end[0] - end[1] : end[i]!
      if (a < 0 && b < 0) {
        hi = -1
        break
      }
      if (a < 0) lo = Math.max(lo, a / (a - b))
      if (b < 0) hi = Math.min(hi, a / (a - b))
    }
    if (hi - lo > 1e-10) hits.push({ face, lo, hi, start, end })
  }
  const result: Segment[] = []
  let last = 0
  for (const { face, lo, hi, start, end } of hits.sort((a, b) => a.lo - b.lo)) {
    const left = Math.max(last, lo)
    if (hi - left <= 1e-10) continue
    const at = (t: number): XY => [
      start[0] + t * (end[0] - start[0]),
      start[1] + t * (end[1] - start[1]),
    ]
    result.push({ face, a: at(left), b: at(hi) })
    last = hi
  }
  return result
}

// The surface lift is affine on a triangle. Its two columns are the
// coordinate tangent vectors, whose Gram matrix is the local metric.
export function metric(t: Tri, corners: number[][]): [XY, XY] {
  const inverse = derivative(t, [
    [0, 0],
    [1, 0],
    [0, 1],
  ])
  const g: [XY, XY] = [
    [0, 0],
    [0, 0],
  ]
  for (let i = 0; i < 3; i++) {
    const a = corners[1]![i]! - corners[0]![i]!,
      b = corners[2]![i]! - corners[0]![i]!
    const x = a * inverse[0][0] + b * inverse[1][0],
      y = a * inverse[0][1] + b * inverse[1][1]
    g[0][0] += x * x
    g[0][1] += x * y
    g[1][1] += y * y
  }
  g[1][0] = g[0][1]
  return g
}
export function speed(g: [XY, XY], [x, y]: XY) {
  return Math.sqrt(g[0][0] * x * x + 2 * g[0][1] * x * y + g[1][1] * y * y)
}
