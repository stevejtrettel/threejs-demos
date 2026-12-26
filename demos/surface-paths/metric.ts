// A chart supplies (E,F,G) followed by their two partial derivatives.
type Triple = [number, number, number]
export type Metric = (u: number, v: number) => [Triple, Triple, Triple]
export const torusMetric: Metric = (_, v) => {
  const a = 0.9 + 0.38 * Math.cos(v)
  return [
    [a * a, 0, 0.38 ** 2],
    [0, 0, 0],
    [-0.76 * a * Math.sin(v), 0, 0],
  ]
}
export function torusPoint(u: number, v: number) {
  const a = 0.9 + 0.38 * Math.cos(v)
  return [a * Math.cos(u), a * Math.sin(u), 0.38 * Math.sin(v)]
}
type State = [number, number, number, number]
// Euler-Lagrange for 1/2 g(v,v). No ambient surface is required.
export function metricRay(metric: Metric, start: State, length: number, maxStep = 0.01) {
  function slope([u, v, x, y]: State): State {
    const [[a, b, c], [au, bu, cu], [av, bv, cv]] = metric(u, v)
    const det = a * c - b * b
    if (!(a > 0 && det > 0)) throw Error('Metric must be positive definite')
    const p = (-au * x * x) / 2 - av * x * y + (cu / 2 - bv) * y * y
    const q = (av / 2 - bu) * x * x - cu * x * y - (cv * y * y) / 2
    return [x, y, (c * p - b * q) / det, (a * q - b * p) / det]
  }
  const n = Math.ceil(length / maxStep),
    h = length / n
  if (!(length > 0 && maxStep > 0 && Number.isFinite(n)))
    throw Error('Invalid integration interval')
  const step = (a: State, b: State, t: number) => a.map((x, i) => x + t * b[i]!) as State
  const path = [start]
  for (let i = 0; i < n; i++) {
    const z = path[i]!,
      a = slope(z),
      b = slope(step(z, a, h / 2)),
      c = slope(step(z, b, h / 2)),
      d = slope(step(z, c, h))
    path.push(z.map((x, j) => x + (h * (a[j]! + 2 * b[j]! + 2 * c[j]! + d[j]!)) / 6) as State)
  }
  return path
}
