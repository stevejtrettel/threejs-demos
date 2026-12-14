export type V = number[]
export const dot = (a: V, b: V) => a.reduce((sum, x, i) => sum + x * b[i]!, 0)
export const shift = (a: V, b: V, h = 1) => a.map((x, i) => x + h * b[i]!)
// Orthogonalize equations and their right hand sides together.
export function orthogonal(rows: [number, V][]) {
  const basis: [number, V][] = []
  for (let [f, v] of rows) {
    const scale = Math.sqrt(dot(v, v))
    for (const [g, w] of basis) {
      const d = dot(v, w)
      v = shift(v, w, -d)
      f -= d * g
    }
    const n = Math.sqrt(dot(v, v))
    if (!(n > 1e-9 * scale)) return null
    basis.push([f / n, v.map((x) => x / n)])
  }
  return basis
}
