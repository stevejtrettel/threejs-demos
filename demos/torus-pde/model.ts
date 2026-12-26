export const n = 256,
  m = 96,
  R = 2,
  r = 0.8
const tau = 2 * Math.PI,
  du = tau / n,
  dv = tau / m,
  h = (R - r) * du
// Each row packs the two equal longitudinal weights, upper and lower
// face coefficients and the area density. All weights include h².
export function metric(flat = false) {
  const a = (j: number) => R + (flat ? 0 : r * Math.cos(j * dv))
  const rows = new Float32Array(4 * m)
  for (let j = 0; j < m; j++) {
    const w = (h / (r * dv)) ** 2 / a(j)
    rows.set([(h / (du * a(j))) ** 2, w * a(j + 0.5), w * a(j - 0.5), a(j) * r], 4 * j)
  }
  return rows
}
export function initial(kind: number) {
  const data = new Float32Array(n * m * 2)
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const u = i * du,
        v = j * dv,
        k = 2 * (i + j * n)
      const pulse = Math.exp(36 * (Math.cos(2 * u + 1) - 1) + 10 * (Math.cos(2 * v) - 1))
      if (kind === 2) {
        const patch =
          Math.cos(7 * u + Math.sin(3 * v)) + Math.cos(3 * v + 0.6 * Math.sin(4 * u)) > 1.6
        data.set(patch ? [0.5, 0.27 + 0.02 * Math.sin(i * j)] : [1, 0], k)
      } else data.set([pulse, pulse], k)
    }
  return data
}
export function step(src: Float32Array, rows: Float32Array, kind: number) {
  const dst = new Float32Array(src.length)
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const k = 2 * (j * n + i),
        u = src[k]!,
        v = src[k + 1]!
      function lap(c: number) {
        const at = (x: number, y: number) =>
          src[2 * (((j + y + m) % m) * n + ((i + x + n) % n)) + c]! - src[k + c]!
        return (
          rows[4 * j]! * (at(1, 0) + at(-1, 0)) +
          rows[4 * j + 1]! * at(0, 1) +
          rows[4 * j + 2]! * at(0, -1)
        )
      }
      if (kind === 0) dst.set([u + 0.2 * lap(0), v], k)
      if (kind === 1) dst.set([u + 0.999 * (u - v) + 0.36 * lap(0), u], k)
      if (kind === 2)
        dst.set(
          [
            u + 0.16 * lap(0) - u * v * v + 0.029 * (1 - u),
            v + 0.08 * lap(1) + u * v * v - 0.086 * v,
          ],
          k,
        )
    }
  return dst
}
