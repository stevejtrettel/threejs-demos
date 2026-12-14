import { choose, type Poly } from '../../blow-ups/polynomial.ts'
type Z = bigint[]
export function integers(p: Poly) {
  let scale = 1
  while (scale < 1e8 && !p.every((t) => Math.abs(t[2] * scale - Math.round(t[2] * scale)) < 1e-7))
    scale *= 10
  const coeff = p.map(([, , c]) => {
    const k = Math.round(c * scale)
    if (!Number.isSafeInteger(k) || Math.abs(k - c * scale) > 1e-6 || !k)
      throw Error('Use smaller coefficients with at most eight decimal places after expansion.')
    return BigInt(k)
  })
  return coeff
}
export function restrict(p: Poly, coeff: Z, n: number, t: number, w: bigint) {
  const f: Z = Array(n + 1).fill(0n)
  p.forEach(([x, y], l) => {
    for (let j = 0; j <= y; j++)
      f[x + j] =
        f[x + j]! + coeff[l]! * BigInt(choose(y, j)) * BigInt(t) ** BigInt(j) * w ** BigInt(y - j)
  })
  return f
}
// Fraction-free determinant of the Sylvester matrix, ascending coefficients.
export function resultant(f: Z, d = f.slice(1).map((v, i) => v * BigInt(i + 1))) {
  const n = f.length - 1,
    m = d.length - 1,
    size = n + m
  const a = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => (i < m ? (f[j - i] ?? 0n) : (d[j - i + m] ?? 0n))),
  )
  let last = 1n,
    sign = 1n
  for (let i = 0; i < size - 1; i++) {
    const k = a.findIndex((row, j) => j >= i && row[i] !== 0n)
    if (k < 0) return 0n
    if (k !== i) {
      const t = a[i]!
      a[i] = a[k]!
      a[k] = t
      sign = -sign
    }
    const row = a[i]!,
      pivot = row[i]!
    for (let l = i + 1; l < size; l++) {
      const other = a[l]!
      for (let j = i + 1; j < size; j++) other[j] = (pivot * other[j]! - other[i]! * row[j]!) / last
    }
    last = pivot
  }
  return sign * a[size - 1]![size - 1]!
}

// A shear with full degree in z rules out factors independent of z.
// The resultant in the remaining variable has degree at most nm.
export function sharedComponent(a: Poly, b: Poly, n: number, m: number) {
  const A = integers(a),
    B = integers(b)
  for (let t = 0; t <= n + m; t++) {
    const f = (w: number) => restrict(a, A, n, t, BigInt(w))
    const g = (w: number) => restrict(b, B, m, t, BigInt(w))
    if (!f(0)[n] || !g(0)[m]) continue
    for (let w = 0; w <= n * m; w++) if (resultant(f(w), g(w)) !== 0n) return false
    return true
  }
  throw Error('Could not find a regular projection.')
}
