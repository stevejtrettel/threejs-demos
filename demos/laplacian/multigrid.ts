import type { Apply, Vector } from './grid.ts'

// Symmetric geometric V-cycle on the enclosing square. Each level uses the
// unscaled stencil, so restriction is 4 times full weighting = Pᵀ.
export function hierarchy(n: number, excluded?: Int32Array): { apply: Apply; bytes: number } {
  if (n === 2)
    return {
      apply: (b, x) => {
        x[4] = excluded?.length ? 0 : b[4]! / 4
      },
      bytes: 0,
    }
  const w = n + 1,
    m = n / 2,
    c = m + 1
  // Coarse vertices coincide with even-even fine vertices. Project after
  // smoothing and interpolation so restriction remains its adjoint.
  const coarse = excluded
    ?.filter(k => (k % w) % 2 === 0 && Math.floor(k / w) % 2 === 0)
    .map(k => (Math.floor(k / w) / 2) * c + (k % w) / 2)
  const next = hierarchy(m, coarse)
  function project(x: Vector) {
    if (excluded) for (let i = 0; i < excluded.length; i++) x[excluded[i]!] = 0
  }
  const tmp = new Float64Array(w * w),
    rhs = new Float64Array(c * c),
    error = new Float64Array(c * c)
  // Two Jacobi sweeps with ω = 2/3, or form the residual in the same pass.
  function sweep(b: Vector, x: Vector, y: Vector, residual = false) {
    for (let j = 1; j < n; j++)
      for (let k = j * w + 1, end = j * w + n; k < end; k++) {
        const r = b[k]! - 4 * x[k]! + x[k - 1]! + x[k + 1]! + x[k - w]! + x[k + w]!
        y[k] = residual ? r : x[k]! + r / 6
      }
    project(y)
  }
  const apply: Apply = (b, x) => {
    x.fill(0)
    sweep(b, x, tmp)
    sweep(b, tmp, x)
    sweep(b, x, tmp, true)
    for (let j = 1; j < m; j++)
      for (let i = 1; i < m; i++) {
        const k = 2 * (j * w + i)
        rhs[j * c + i] =
          tmp[k]! +
          0.5 * (tmp[k - 1]! + tmp[k + 1]! + tmp[k - w]! + tmp[k + w]!) +
          0.25 * (tmp[k - w - 1]! + tmp[k - w + 1]! + tmp[k + w - 1]! + tmp[k + w + 1]!)
      }
    next.apply(rhs, error)
    // Scatter the bilinear hat at each coarse vertex.
    for (let j = 1; j < m; j++)
      for (let i = 1; i < m; i++) {
        const k = 2 * (j * w + i),
          v = error[j * c + i]!
        x[k] = x[k]! + v
        x[k - 1] = x[k - 1]! + 0.5 * v
        x[k + 1] = x[k + 1]! + 0.5 * v
        x[k - w] = x[k - w]! + 0.5 * v
        x[k + w] = x[k + w]! + 0.5 * v
        x[k - w - 1] = x[k - w - 1]! + 0.25 * v
        x[k - w + 1] = x[k - w + 1]! + 0.25 * v
        x[k + w - 1] = x[k + w - 1]! + 0.25 * v
        x[k + w + 1] = x[k + w + 1]! + 0.25 * v
      }
    project(x)
    sweep(b, x, tmp)
    sweep(b, tmp, x)
  }
  return {
    apply,
    bytes:
      next.bytes + (coarse?.byteLength ?? 0) + tmp.byteLength + rhs.byteLength + error.byteLength,
  }
}
