import { critical } from '../../demos/singular-surfaces/quartic.ts'
import { add } from '../../demos/intersection/trace.ts'
// u_i=(x_i²−1)² maps each monotone octant patch to a clipped simplex.
// On an inner branch u_i ≤ 1. The outer branch has no upper bound.
function polygon(a, inner) {
  let poly = [
    [a, 0, 0],
    [0, a, 0],
    [0, 0, a],
  ]
  for (const i of [0, 1, 2]) {
    if (!(inner & (1 << i))) continue
    const cut = []
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length]
      if (p[i] <= 1) cut.push(p)
      if ((p[i] - 1) * (q[i] - 1) < 0) {
        const x = add(p, add(q, p, -1), (1 - p[i]) / (q[i] - p[i]))
        x[i] = 1
        cut.push(x)
      }
    })
    poly = cut
  }
  return poly
}
export function level(a, n = 8) {
  const points = [],
    faces = []
  const seen = new Map()
  function site(p) {
    const key = p.map((x) => Math.round(x * 1e8)).join(',')
    const old = seen.get(key)
    if (old !== undefined) return old
    const i = points.push(p) - 1
    seen.set(key, i)
    return i
  }
  if (a === 0 || a === 3) critical(a).forEach(site)
  if (a === 0) return { points, faces }
  for (let inner = 0; inner < 8; inner++) {
    const poly = polygon(a, inner)
    if (poly.length < 3) continue
    const center = poly.reduce((p, v) => add(p, v, 1 / poly.length), [0, 0, 0])
    for (let signs = 0; signs < 8; signs++) {
      const bit = (i) => (signs & (1 << i) ? -1 : 1)
      const inverse = (s, i) => {
        const u = Math.abs(s - 1) < 1e-13 ? 1 : Math.max(0, s)
        return bit(i) * Math.sqrt(Math.max(0, 1 + (inner & (1 << i) ? -1 : 1) * Math.sqrt(u)))
      }
      const flip =
        bit(0) * bit(1) * bit(2) * (-1) ** ((inner & 1) + ((inner >> 1) & 1) + (inner >> 2)) < 0
      const face = (i, j, k) => faces.push(flip ? [i, k, j] : [i, j, k])
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length]
        let prev = []
        for (let i = 0; i <= n; i++) {
          const row = []
          for (let j = 0; j <= n - i; j++) {
            // Cluster samples near seams where the inverse has square roots.
            const b = i * i,
              c = j * j,
              d = (n - i - j) ** 2,
              sum = b + c + d
            const sample = (l) => inverse((center[l] * d + p[l] * b + q[l] * c) / sum, l)
            const id = site([sample(0), sample(1), sample(2)])
            row.push(id)
            if (i) {
              face(prev[j], id, prev[j + 1])
              if (j) face(prev[j], row[j - 1], id)
            }
          }
          prev = row
        }
      })
    }
  }
  return { points, faces }
}
