export const n = 128
export function initial(kind: number) {
  const data = new Float32Array(n * n * 4)
  const tau = Math.PI * 2
  // A vertex stream function gives exactly cancelling differences on faces.
  function psi(x: number, y: number) {
    const a = (tau * x) / n,
      b = (tau * y) / n
    const vortex = (c: number, d: number) => Math.exp(6 * (Math.cos(a - c) + Math.cos(b - d) - 2))
    if (kind === 1) return 4 * Math.log(Math.cosh(6 * Math.sin(b))) + 1.3 * Math.sin(5 * a)
    if (kind === 2) return 13 * Math.sin(2 * a) * Math.sin(2 * b)
    return 28 * (vortex(2, 2.36) - vortex(2, 3.92) - vortex(4.4, 2.15) + vortex(4.4, 3.74))
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + 0.5)) / n,
        b = (tau * (j + 0.5)) / n
      const z = kind === 1 ? Math.cos(b) : Math.sin(a + 0.4 * Math.sin(3 * b))
      data.set(
        [
          psi(i + 1, j + 1) - psi(i + 1, j),
          psi(i, j + 1) - psi(i + 1, j + 1),
          (0.5 + 0.5 * Math.tanh(10 * z)) * (0.72 + 0.28 * Math.cos(12 * b)),
          0.5 + 0.5 * Math.cos(15 * a + 2 * Math.sin(b)),
        ],
        4 * (j * n + i),
      )
    }
  return data
}
export function divergence(u: Float32Array) {
  return Float32Array.from(
    { length: n * n },
    (_, i) =>
      u[4 * i]! -
      u[4 * (i % n ? i - 1 : i + n - 1)]! +
      u[4 * i + 1]! -
      u[4 * ((i + n * n - n) % (n * n)) + 1]!,
  )
}
export const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length)
